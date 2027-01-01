/**
 * ห้องดวล (Room Match / Team Battle): สมาชิก โต๊ะ พร้อม แชต · ตรรกะล้วน ไม่รู้จัก Cloudflare
 * ทุกคนในห้องเห็น DuelRoom รูปเดียวกับที่หน้าเว็บใช้อยู่แล้ว · รหัสเด็คของแต่ละคนเก็บแยก ไม่ส่งให้ใคร
 */
import { CHAT_KEEP, CHAT_MAX, DUEL_MAX, gameSeatOf, seatOf, tableIds, tablePlayers, tableSeats, vacate, type ChatMsg } from '../../web/src/online/duelRoom';
import { CLOCK_CHOICES, clockConfig, type DuelMember, type DuelRoom, type LobbyEntry, type TableSeat } from '../../web/src/online/transport';
import type { WatchEntry } from '../../web/src/online/watchList';
import { ENGINE_VERSION } from './engine-version';
import type { DuelClientMsg, DuelServerMsg, RoomInit, SeatInit } from './protocol';
import { readDeck, RoomError, serverDb } from './room';

/** หลุดนานเท่านี้ = ออกจากห้อง (มือถือสลับไปแอปอื่นส่งรหัสห้องให้เพื่อนแล้วกลับมาต้องยังอยู่) */
export const AWAY_MS = 5 * 60_000;
/** อยู่ในเกมที่ยังไม่จบ: รอนานกว่า (Team Battle ไม่มีตัวจับหลุด) */
export const AWAY_GAME_MS = 15 * 60_000;
const VERSION = `+r${ENGINE_VERSION}`;

export interface Person {
  uid: string;
  name: string;
  avatar?: string;
  level?: number;
}
export interface DuelData {
  code: string;
  room: DuelRoom;
  decks: Record<string, string>;
  /** หลุดตั้งแต่เมื่อไร */
  away: Record<string, number>;
  /** เกมของโต๊ะที่จบแล้ว */
  over: string[];
  chat: ChatMsg[];
}
/** สิ่งที่ต้องทำต่อหลังข้อความหนึ่งครั้ง (ตัวห่อ Durable Object เป็นคนทำ) */
export interface DuelResult {
  /** ห้องเปลี่ยน: ส่งห้องให้ทุกคน */
  changed?: boolean;
  chat?: ChatMsg;
  error?: string;
  /** โต๊ะนี้พร้อมครบ: สร้างเกม */
  start?: string;
  /** ยุบห้อง */
  closed?: boolean;
}

const text = (v: unknown, max: number): string => (typeof v === 'string' ? [...v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim()].slice(0, max).join('') : '');
const int = (v: unknown, lo: number, hi: number, dflt: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : dflt);

export class DuelLobby {
  constructor(readonly data: DuelData) {}

  static create(code: string, host: Person, meta: Record<string, unknown>, deck: unknown, now: number): DuelLobby {
    const team = meta.team === true;
    const max = team ? int(meta.max, 4, 8, 4) : int(meta.max, 2, DUEL_MAX, 6);
    const clock = !team && (CLOCK_CHOICES as readonly unknown[]).includes(meta.clock) ? (meta.clock as number) : 0;
    const room: DuelRoom = {
      kind: 'duel',
      host: host.uid,
      meta: {
        name: text(meta.name, 24) || `ห้องของ ${host.name}`,
        comment: text(meta.comment, 40),
        listed: meta.listed === true,
        createdAt: now,
        max,
        tables: team ? Math.floor(max / 4) : Math.ceil(max / 2),
        version: VERSION,
        ...(team ? { team: true } : {}),
        ...(clock ? { clock } : {}),
        ...(meta.noBanlist === true ? { noBanlist: true as const } : {}),
        ...(meta.owned === true ? { owned: true as const } : {}),
        // ชมการดวล: เฉพาะ Room Match (Team Battle ยังไม่ใช้)
        ...(meta.watch === true && !team ? { watch: true as const } : {}),
      },
      members: {},
      tables: {},
    };
    const lobby = new DuelLobby({ code, room, decks: {}, away: {}, over: [], chat: [] });
    lobby.join(host, deck, now);
    return lobby;
  }

  private get members(): Record<string, DuelMember> {
    return (this.data.room.members ??= {});
  }
  isMember(uid: string): boolean {
    return !!this.members[uid];
  }

  /** เข้าห้อง (กลับเข้ามาใหม่ = ที่นั่งเดิมยังอยู่) · เด็คที่ผิดกติกาของห้องยังเข้าได้ แค่กดพร้อมไม่ได้ */
  join(p: Person, deck: unknown, now: number): void {
    const d = this.data;
    const old = this.members[p.uid];
    if (!old && Object.keys(this.members).length >= d.room.meta.max) throw new RoomError('FULL', 'ห้องนี้เต็มแล้ว');
    this.members[p.uid] = {
      name: p.name,
      deck: '',
      version: VERSION,
      joinedAt: old?.joinedAt ?? now,
      ...(p.avatar ? { avatar: p.avatar } : {}),
      ...(p.level ? { level: p.level } : {}),
      away: true,
    };
    // จนกว่าจะต่อ WebSocket ถือว่ายังไม่อยู่
    d.away[p.uid] ??= now;
    if (!this.lockedDeck(p.uid)) d.decks[p.uid] = typeof deck === 'string' && deck.length < 20_000 ? deck : 'sd01';
  }

  /** เปลี่ยนเด็คไม่ได้: กดพร้อมแล้ว / กำลังดวล */
  private lockedDeck(uid: string): boolean {
    const s = seatOf(this.data.room, uid);
    const tb = s && this.data.room.tables?.[s.t];
    return !!tb && (!!tb.game || !!tb.ready?.[s!.seat]);
  }

  connected(uid: string): void {
    delete this.data.away[uid];
    delete this.members[uid]?.away;
  }
  disconnected(uid: string, now: number): void {
    const m = this.members[uid];
    if (!m) return;
    this.data.away[uid] = now;
    m.away = true;
    // ไม่อยู่หน้าจอ = ไม่พร้อม (ไม่งั้นเกมเริ่มทั้งที่เขาไม่อยู่)
    const s = seatOf(this.data.room, uid);
    const tb = s && this.data.room.tables?.[s.t];
    if (tb && !tb.game && tb.ready) delete tb.ready[s!.seat];
  }

  /** ออกจากห้อง · คืน true = ห้องต้องปิด (เจ้าของยุบ / ไม่เหลือใคร) */
  leave(uid: string, byHost: boolean): boolean {
    const d = this.data;
    const s = seatOf(d.room, uid);
    const tb = s && d.room.tables?.[s.t];
    vacate(d.room, uid);
    if (tb?.game) this.clearTable(s!.t);
    delete this.members[uid];
    delete d.decks[uid];
    delete d.away[uid];
    return (byHost && uid === d.room.host) || Object.keys(this.members).length === 0;
  }

  private clearTable(t: string): void {
    const tb = this.data.room.tables?.[t];
    if (!tb) return;
    this.data.over = this.data.over.filter((g) => g !== tb.game);
    delete tb.game;
    tb.ready = {};
  }

  handle(uid: string, m: DuelClientMsg, now: number): DuelResult {
    const { room, decks, chat } = this.data;
    const s = seatOf(room, uid);
    const tb = s ? room.tables![s.t]! : null;
    switch (m.t) {
      case 'sit': {
        if (typeof m.table !== 'string' || !tableIds(room).includes(m.table) || !tableSeats(room).includes(m.seat)) return { error: 'BAD_MESSAGE' };
        const target = room.tables?.[m.table];
        const taken = target?.seats?.[m.seat];
        if ((taken && taken !== uid && this.members[taken]) || target?.game || tb?.game) return { error: 'SEAT_TAKEN' };
        vacate(room, uid);
        const cur = ((room.tables ??= {})[m.table] ??= {});
        (cur.seats ??= {})[m.seat] = uid;
        (cur.ready ??= {})[m.seat] = false;
        return { changed: true };
      }
      case 'stand':
        if (!s || tb!.game) return {};
        vacate(room, uid);
        return { changed: true };
      case 'ready': {
        if (!s || tb!.game) return {};
        if (m.on) {
          try {
            readDeck(serverDb(), decks[uid]!, !!room.meta.noBanlist);
          } catch (e) {
            if (e instanceof RoomError) return { error: e.code };
            throw e;
          }
        }
        (tb!.ready ??= {})[s.seat] = !!m.on;
        const players = tablePlayers(room, s.t);
        return { changed: true, ...(players?.every((k) => tb!.ready?.[k]) ? { start: s.t } : {}) };
      }
      case 'deck':
        if (typeof m.deck !== 'string' || m.deck.length >= 20_000) return { error: 'BAD_DECK' };
        if (this.lockedDeck(uid)) return { error: 'DECK_LOCKED' };
        decks[uid] = m.deck;
        return {};
      case 'chat': {
        const body = text(m.text, CHAT_MAX);
        if (!body) return {};
        // 5 ข้อความใน 5 วิ = พิมพ์รัวเกินไป
        if (chat.filter((c) => c.uid === uid && now - c.at < 5000).length >= 5) return { error: 'TOO_FAST' };
        const who = this.members[uid]!;
        const msg: ChatMsg = { uid, name: who.name, text: body, at: now, ...(who.avatar ? { avatar: who.avatar } : {}) };
        chat.push(msg);
        chat.splice(0, chat.length - CHAT_KEEP);
        return { chat: msg };
      }
      case 'left':
        if (!s || !tb!.game || tb!.game !== m.game) return {};
        this.clearTable(s.t);
        return { changed: true };
      case 'leave':
        return this.leave(uid, true) ? { closed: true } : { changed: true };
      default:
        return { error: 'BAD_MESSAGE' };
    }
  }

  /** ข้อมูลสร้างเกมของโต๊ะ (ที่นั่งในเกมตาม gameSeatOf) */
  gameInit(t: string, game: string): RoomInit {
    const { room, decks, code } = this.data;
    const seats: Partial<Record<TableSeat, SeatInit>> = {};
    for (const k of tablePlayers(room, t) ?? []) {
      const uid = room.tables![t]!.seats![k]!;
      const m = this.members[uid]!;
      seats[gameSeatOf(room, t, k)] = { uid, name: m.name, deck: decks[uid]!, ...(m.avatar ? { avatar: m.avatar } : {}), ...(m.level ? { level: m.level } : {}) };
    }
    const clock = room.meta.team ? undefined : clockConfig(room.meta.clock);
    return { code: game, kind: 'duel', seats, room: code, ...(clock ? { clock } : {}), ...(room.meta.noBanlist ? { noBanlist: true } : {}), ...(room.meta.watch ? { watch: true } : {}) };
  }
  started(t: string, game: string): void {
    this.data.room.tables![t]!.game = game;
  }
  /** สร้างเกมไม่ได้: ให้กดพร้อมใหม่ */
  startFailed(t: string): void {
    const tb = this.data.room.tables?.[t];
    if (tb) tb.ready = {};
  }
  /** เกมจบแล้ว (ผู้เล่นยังดูหน้าผลอยู่ได้ โต๊ะว่างเมื่อมีคนกดออก) */
  gameOver(game: string): boolean {
    if (this.data.over.includes(game) || !this.games().some((g) => g.game === game)) return false;
    this.data.over.push(game);
    return true;
  }

  private awayLimit(uid: string): number {
    const s = seatOf(this.data.room, uid);
    const game = s && this.data.room.tables?.[s.t]?.game;
    return game && !this.data.over.includes(game) ? AWAY_GAME_MS : AWAY_MS;
  }
  nextDeadline(): number | null {
    const at = Object.entries(this.data.away).map(([u, t]) => t + this.awayLimit(u));
    return at.length ? Math.min(...at) : null;
  }
  /** เอาคนที่หลุดนานออก */
  tick(now: number): DuelResult {
    let changed = false;
    for (const [u, t] of Object.entries(this.data.away)) {
      if (now < t + this.awayLimit(u)) continue;
      changed = true;
      if (this.leave(u, false)) return { closed: true };
    }
    return { changed };
  }

  // ---------------------------------------------------------------- ข้อมูลสำหรับรายการห้อง

  view(): DuelServerMsg {
    return { t: 'room', room: this.data.room, engine: ENGINE_VERSION };
  }
  entry(): LobbyEntry {
    const { meta, host } = this.data.room;
    return {
      code: this.data.code,
      name: meta.name,
      comment: meta.comment,
      host: this.members[host]?.name ?? '?',
      createdAt: meta.createdAt,
      version: VERSION,
      count: Object.keys(this.members).length,
      max: meta.max,
      ...(meta.team ? { team: true } : {}),
      ...(meta.clock ? { clock: meta.clock } : {}),
      ...(meta.noBanlist ? { noBanlist: true as const } : {}),
      ...(meta.owned ? { owned: true as const } : {}),
      ...(meta.watch ? { watch: true as const } : {}),
    };
  }
  /** โต๊ะที่กำลังดวล (หน้า "ชมการดวล" · เทิร์น/ผู้ชม = เติมจาก live_games) */
  games(): Omit<WatchEntry, 'turn' | 'watchers'>[] {
    const { room, code, over } = this.data;
    const side = (uid: string | undefined) => {
      const m = uid ? this.members[uid] : undefined;
      return { name: m?.name ?? '?', ...(m?.avatar ? { avatar: m.avatar } : {}), ...(m?.level ? { level: m.level } : {}) };
    };
    return Object.entries(room.tables ?? {}).flatMap(([table, tb]) =>
      tb.game && !over.includes(tb.game)
        ? [{ room: code, game: tb.game, roomName: room.meta.name, table, p1: side(tb.seats?.p1), p2: side(tb.seats?.p2), ...(room.meta.clock ? { clock: room.meta.clock } : {}), ...(room.meta.noBanlist ? { noBanlist: true as const } : {}), ...(room.meta.owned ? { owned: true as const } : {}) }]
        : [],
    );
  }
}

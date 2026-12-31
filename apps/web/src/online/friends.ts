/**
 * ระบบเพื่อน + ชวนเพื่อนเข้าห้องดวล (Room Match / Team Battle · ไม่ใช่ Casual Match)
 *
 * โครงสร้างบน Realtime Database (กฎอยู่ใน database.rules.json):
 *   ids/<Player ID>          uid ของ Player ID นั้น (เจ้าของเขียนเองตอนเปิดแอป · ใช้ค้นหาตอนเพิ่มเพื่อนด้วย ID)
 *                            ตรวจซ้ำในเครื่องว่า playerId(uid) ตรงกับ ID ที่ค้น (กันคนจอง ID ของคนอื่นไว้ก่อน)
 *   friends/<uid>/<เพื่อน>   { at, name?, avatar? } รายชื่อเพื่อนของ uid (ชื่อ/รูป ณ ตอนเป็นเพื่อน = ค่าสำรอง · ปกติอ่านจาก profiles) (อ่านได้แค่เจ้าของ) · รับคำขอ = เขียนทั้งสองฝั่ง (กฎยอมให้ผู้รับเขียนฝั่งผู้ขอเมื่อมีคำขอค้างอยู่)
 *   friendReq/<ผู้รับ>/<ผู้ขอ> { name, avatar?, at } คำขอเป็นเพื่อน (ผู้ขอเขียน/ยกเลิก · ผู้รับอ่าน/ลบ)
 *   invites/<ผู้รับ>/<ผู้ชวน> { name, avatar?, room, roomName, team?, at } คำชวนเข้าห้องดวล (ชวนได้เฉพาะคนที่มีเราในรายชื่อเพื่อน)
 *   presence/<uid>           { state: online | room | game, at } สถานะ (ลบเองเมื่อหลุด: onDisconnect) · ไม่เก็บรหัสห้อง (ห้องที่ไม่แสดงในรายการเป็นความลับ)
 *
 * เครื่องที่ล็อกอินอยู่ฟัง friends / friendReq / invites ของตัวเองค้างไว้ตลอด (เจ้าของโปรเจกต์เลือก: เห็นคำชวนทุกหน้านอกเกม)
 * สถานะเพื่อนอ่านเฉพาะตอนเปิดรายชื่อเพื่อน (useFriendPresence)
 */
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { playerId, useAccount } from '../account/account';
import { duelJoin, duelLeave, firebaseOnline, onlineTransport, playableDecks, storedAvatar, useGame, type DeckId } from '../store';
import { t } from '../i18n';

export type PresenceState = 'online' | 'room' | 'game';
export interface Presence {
  state: PresenceState;
  at: number;
}
export interface FriendRequest {
  name: string;
  avatar?: string;
  at: number;
}
export interface RoomInvite {
  name: string;
  avatar?: string;
  room: string;
  roomName: string;
  team?: boolean;
  at: number;
}
export interface FriendEntry {
  at: number;
  /** ชื่อ/รูปตอนเป็นเพื่อนกัน (ใช้เมื่ออ่าน profiles ไม่ได้) */
  name?: string;
  avatar?: string;
}
export interface FriendProfile {
  name: string;
  avatar: string;
}

/** คำชวนเก่ากว่านี้ไม่แสดง (ลบทิ้งตอนเห็น) */
export const INVITE_TTL = 10 * 60_000;
/** จำนวนเพื่อนสูงสุด */
export const MAX_FRIENDS = 100;

export interface FriendsState {
  /** uid ของเครื่องนี้ (null = ยังไม่เริ่ม / ไม่ได้ล็อกอิน) */
  uid: string | null;
  friends: Record<string, FriendEntry>;
  requests: Record<string, FriendRequest>;
  invites: Record<string, RoomInvite>;
  /** ชื่อ/รูปของเพื่อน (อ่านจาก profiles/<uid>) */
  profiles: Record<string, FriendProfile>;
  /** คำชวนที่กด "ไม่" ไปแล้ว (ซ่อนจากป้าย) · คีย์ = ผู้ชวน + เวลา */
  dismissed: string[];
}

export const useFriends = create<FriendsState>(() => ({ uid: null, friends: {}, requests: {}, invites: {}, profiles: {}, dismissed: [] }));

const tp = () => onlineTransport();
const myName = () => useGame.getState().playerName;
const withAvatar = <T extends object>(o: T): T & { avatar?: string } => {
  const avatar = storedAvatar();
  return avatar ? { ...o, avatar } : o;
};

/** ทำให้ข้อความที่ผู้เล่นพิมพ์เป็นรูป Player ID (123-456-789) · ไม่ครบ 9 หลัก = null */
export function normalizePlayerId(raw: string): string | null {
  const d = raw.replace(/\D/g, '');
  return d.length === 9 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : null;
}

// ---------------------------------------------------------------- เริ่ม / หยุด (ตามสถานะล็อกอิน)

let stops: (() => void)[] = [];
let presenceNow: PresenceState | null = null;
const loadingProfiles = new Set<string>();

function currentPresence(): PresenceState {
  const g = useGame.getState();
  if (g.screen === 'game' && g.online && !g.online.spectator) return 'game';
  if (g.duel) return 'room';
  return 'online';
}

async function writePresence(uid: string, force = false) {
  const state = currentPresence();
  if (!force && state === presenceNow) return;
  presenceNow = state;
  await tp().setPath(`presence/${uid}`, { state, at: Date.now() } satisfies Presence).catch(() => {});
}

/** อ่านชื่อ/รูปของเพื่อนที่ยังไม่รู้ */
function loadProfiles(uids: string[]) {
  const known = useFriends.getState().profiles;
  for (const u of uids) {
    if (known[u] || loadingProfiles.has(u)) continue;
    loadingProfiles.add(u);
    void tp()
      .readPath(`profiles/${u}`)
      .then((v) => {
        const p = v as Partial<FriendProfile> | null;
        if (p?.name) useFriends.setState((s) => ({ profiles: { ...s.profiles, [u]: { name: p.name!, avatar: p.avatar ?? '' } } }));
      })
      .catch(() => {})
      .finally(() => loadingProfiles.delete(u));
  }
}

async function start() {
  stop();
  const tr = tp();
  const uid = await tr.signIn();
  const myStops: (() => void)[] = [];
  stops = myStops;
  useFriends.setState({ uid });
  // ดัชนี Player ID → uid (เขียนเมื่อยังไม่มี/ไม่ตรง)
  const pid = playerId(uid);
  void tr
    .readPath(`ids/${pid}`)
    .then((v) => (v === uid ? undefined : tr.setPath(`ids/${pid}`, uid)))
    .catch(() => {});
  myStops.push(
    tr.watchPath(`friends/${uid}`, (v) => {
      const friends = (v ?? {}) as Record<string, FriendEntry>;
      useFriends.setState({ friends });
      loadProfiles(Object.keys(friends));
    }),
  );
  myStops.push(
    tr.watchPath(`friendReq/${uid}`, (v) => {
      const requests = (v ?? {}) as Record<string, FriendRequest>;
      // อีกฝ่ายรับเราเป็นเพื่อนแล้ว (หรือเราเพิ่งรับ): คำขอที่ค้างไม่ต้องแสดง
      const friends = useFriends.getState().friends;
      for (const from of Object.keys(requests)) if (friends[from]) void tr.removePath(`friendReq/${uid}/${from}`).catch(() => {});
      useFriends.setState({ requests: Object.fromEntries(Object.entries(requests).filter(([from]) => !friends[from])) });
    }),
  );
  myStops.push(
    tr.watchPath(`invites/${uid}`, (v) => {
      const all = (v ?? {}) as Record<string, RoomInvite>;
      const fresh: Record<string, RoomInvite> = {};
      for (const [from, inv] of Object.entries(all)) {
        if (!inv || typeof inv.room !== 'string' || Date.now() - inv.at > INVITE_TTL) void tr.removePath(`invites/${uid}/${from}`).catch(() => {});
        else fresh[from] = inv;
      }
      useFriends.setState({ invites: fresh });
    }),
  );
  // สถานะ: เขียนใหม่ทุกครั้งที่ต่อเซิร์ฟเวอร์ได้ (onDisconnect ใช้ได้ครั้งเดียว ต่อใหม่ต้องลงใหม่)
  if (tr.watchConnected) {
    myStops.push(
      tr.watchConnected((c) => {
        if (!c || stops !== myStops) return;
        void tr.removeOnDisconnect(`presence/${uid}`).catch(() => {});
        void writePresence(uid, true);
      }),
    );
  }
  void writePresence(uid, true);
  myStops.push(useGame.subscribe(() => void writePresence(uid)));
  const bye = () => void tr.removePath(`presence/${uid}`).catch(() => {});
  window.addEventListener('pagehide', bye);
  myStops.push(() => window.removeEventListener('pagehide', bye));
}

function stop() {
  const uid = useFriends.getState().uid;
  for (const s of stops) s();
  stops = [];
  presenceNow = null;
  if (uid) void tp().removePath(`presence/${uid}`).catch(() => {});
  useFriends.setState({ uid: null, friends: {}, requests: {}, invites: {} });
}

/** เรียกครั้งเดียวตอนเปิดแอป: เริ่มเมื่อล็อกอิน หยุดเมื่อออกจากระบบ */
export function installFriends() {
  // เซิร์ฟเวอร์ใหม่: ระบบเพื่อนยังไม่ย้าย (docs/plans/cloudflare-realtime ขั้น 4)
  if (!firebaseOnline) return;
  let last: string | null = null;
  const apply = () => {
    const u = useAccount.getState().user?.uid ?? null;
    if (u === last) return;
    last = u;
    if (u) void start().catch(() => {});
    else stop();
  };
  useAccount.subscribe(apply);
  apply();
}

// ---------------------------------------------------------------- คำขอเป็นเพื่อน

/** ผลของการกระทำ (ข้อความไทยสำหรับแสดง) */
export type FriendResult = { ok: boolean; message: string };

function me(): string {
  const uid = useFriends.getState().uid;
  if (!uid) throw new Error(t('ยังไม่ได้เชื่อมต่อระบบเพื่อน ลองใหม่อีกครั้ง'));
  return uid;
}

/** ส่งคำขอเป็นเพื่อนถึง uid (อีกฝ่ายขอเรามาก่อน = รับเลย) */
export async function sendFriendRequest(to: string, toName?: string): Promise<FriendResult> {
  try {
    const uid = me();
    const st = useFriends.getState();
    if (to === uid) return { ok: false, message: t('นี่คือ ID ของคุณเอง') };
    if (st.friends[to]) return { ok: false, message: t('{name} เป็นเพื่อนอยู่แล้ว', { name: toName ?? t('ผู้เล่นนี้') }) };
    if (st.requests[to]) return acceptFriend(to);
    if (Object.keys(st.friends).length >= MAX_FRIENDS) return { ok: false, message: t('มีเพื่อนครบ {n} คนแล้ว', { n: MAX_FRIENDS }) };
    await tp().setPath(`friendReq/${to}/${uid}`, withAvatar({ name: myName(), at: Date.now() }) satisfies FriendRequest);
    return { ok: true, message: t('ส่งคำขอเป็นเพื่อนถึง {name} แล้ว', { name: toName ?? t('ผู้เล่นนี้') }) };
  } catch (e) {
    return { ok: false, message: t('ส่งคำขอไม่สำเร็จ: {error}', { error: (e as Error).message }) };
  }
}

/** เพิ่มเพื่อนด้วย Player ID */
export async function addFriendById(raw: string): Promise<FriendResult> {
  const pid = normalizePlayerId(raw);
  if (!pid) return { ok: false, message: t('Player ID ต้องเป็นตัวเลข 9 หลัก เช่น 123-456-789') };
  try {
    const v = await tp().readPath(`ids/${pid}`);
    // ตรวจว่า uid นี้เป็นเจ้าของ ID จริง (กันคนเขียน ID ของคนอื่นไว้)
    if (typeof v !== 'string' || playerId(v) !== pid) return { ok: false, message: t('ไม่พบ Player ID นี้ (เพื่อนต้องเปิดเกมเวอร์ชันล่าสุดอย่างน้อย 1 ครั้ง)') };
    const prof = (await tp().readPath(`profiles/${v}`).catch(() => null)) as Partial<FriendProfile> | null;
    return sendFriendRequest(v, prof?.name);
  } catch (e) {
    return { ok: false, message: t('ค้นหาไม่สำเร็จ: {error}', { error: (e as Error).message }) };
  }
}

export async function acceptFriend(from: string): Promise<FriendResult> {
  try {
    const uid = me();
    const req = useFriends.getState().requests[from];
    const at = Date.now();
    // ฝั่งผู้ขอก่อน (กฎตรวจว่ายังมีคำขอค้างอยู่) แล้วฝั่งเรา แล้วลบคำขอ
    await tp().setPath(`friends/${from}/${uid}`, withAvatar({ at, name: myName() }) satisfies FriendEntry);
    await tp().setPath(`friends/${uid}/${from}`, { at, ...(req ? { name: req.name, ...(req.avatar ? { avatar: req.avatar } : {}) } : {}) } satisfies FriendEntry);
    await tp().removePath(`friendReq/${uid}/${from}`);
    return { ok: true, message: t('{name} เป็นเพื่อนกับคุณแล้ว', { name: req?.name ?? t('ผู้เล่นนี้') }) };
  } catch (e) {
    return { ok: false, message: t('รับคำขอไม่สำเร็จ: {error}', { error: (e as Error).message }) };
  }
}

export async function declineFriend(from: string): Promise<void> {
  const uid = useFriends.getState().uid;
  if (uid) await tp().removePath(`friendReq/${uid}/${from}`).catch(() => {});
}

export async function removeFriend(other: string): Promise<void> {
  const uid = useFriends.getState().uid;
  if (!uid) return;
  await tp().removePath(`friends/${uid}/${other}`).catch(() => {});
  await tp().removePath(`friends/${other}/${uid}`).catch(() => {});
  await tp().removePath(`invites/${other}/${uid}`).catch(() => {});
}

// ---------------------------------------------------------------- ชวนเข้าห้องดวล

/** ชวนเพื่อนเข้าห้องดวลที่เราอยู่ */
export async function inviteFriend(to: string): Promise<FriendResult> {
  try {
    const uid = me();
    const duel = useGame.getState().duel;
    if (!duel?.room) return { ok: false, message: t('ต้องอยู่ในห้องดวลก่อนถึงจะชวนเพื่อนได้') };
    const inv: RoomInvite = withAvatar({ name: myName(), room: duel.code, roomName: duel.room.meta.name, at: Date.now(), ...(duel.room.meta.team ? { team: true } : {}) });
    await tp().setPath(`invites/${to}/${uid}`, inv);
    return { ok: true, message: t('ส่งคำชวนแล้ว') };
  } catch (e) {
    return { ok: false, message: t('ชวนไม่สำเร็จ: {error}', { error: (e as Error).message }) };
  }
}

/** เด็คที่ใช้ตอนเข้าห้องจากคำชวน = เด็คที่เลือกล่าสุดในหน้า DUEL (เหมือน useLobbyDeck ใน Lobby.tsx) */
function lobbyDeck(): DeckId {
  const ids = playableDecks();
  let saved: string | null = null;
  try {
    saved = localStorage.getItem('bs-lobby-deck');
  } catch {
    /* อ่านไม่ได้ */
  }
  return saved && ids.includes(saved) ? saved : (ids[0] ?? 'sd01');
}

/** รับคำชวน: ออกจากห้องเดิม (ถ้ามี) แล้วเข้าห้องของเพื่อน */
export async function acceptInvite(from: string): Promise<void> {
  const st = useFriends.getState();
  const inv = st.invites[from];
  if (!inv || !st.uid) return;
  void tp().removePath(`invites/${st.uid}/${from}`).catch(() => {});
  const g = useGame.getState();
  if (g.duel?.code === inv.room) return g.setScreen('lobby');
  if (g.duel) await duelLeave();
  if (useGame.getState().casual) {
    useGame.setState({ error: t('กำลังหาคู่ Casual Match อยู่ · ยกเลิกการหาคู่ก่อนเข้าห้องของเพื่อน') });
    return;
  }
  useGame.getState().setScreen('lobby');
  await duelJoin(inv.room, lobbyDeck());
}

export function dismissInvite(from: string) {
  const st = useFriends.getState();
  const inv = st.invites[from];
  if (!inv || !st.uid) return;
  void tp().removePath(`invites/${st.uid}/${from}`).catch(() => {});
  useFriends.setState((s) => ({ dismissed: [...s.dismissed, `${from}:${inv.at}`] }));
}

// ---------------------------------------------------------------- สถานะเพื่อน (อ่านเฉพาะตอนเปิดรายชื่อ)

/** ฟังสถานะของเพื่อนทุกคนระหว่างที่หน้ารายชื่อเพื่อนเปิดอยู่ · undefined = กำลังโหลด, null = ออฟไลน์ */
export function useFriendPresence(uids: string[]): Record<string, Presence | null | undefined> {
  const [map, setMap] = useState<Record<string, Presence | null>>({});
  const key = [...uids].sort().join(',');
  useEffect(() => {
    const tr = tp();
    const unsubs = uids.map((u) =>
      tr.watchPath(`presence/${u}`, (v) => {
        const p = v as Presence | null;
        setMap((m) => ({ ...m, [u]: p && typeof p.state === 'string' ? p : null }));
      }),
    );
    return () => unsubs.forEach((f) => f());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return map;
}

/** ชื่อ/รูปของเพื่อนที่แสดง: profiles ก่อน · ไม่มี = ที่จดไว้ตอนเป็นเพื่อน */
export function friendFace(s: FriendsState, uid: string): FriendProfile | null {
  const p = s.profiles[uid];
  if (p) return p;
  const f = s.friends[uid];
  return f?.name ? { name: f.name, avatar: f.avatar ?? '' } : null;
}

export const presenceLabel = (p: Presence | null | undefined): string => (p === undefined ? '…' : !p ? t('ออฟไลน์') : p.state === 'game' ? t('กำลังดวล') : p.state === 'room' ? t('อยู่ในห้องดวล') : t('ออนไลน์'));

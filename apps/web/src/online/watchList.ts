import type { DuelRoom, DuelTable, LobbyEntry, TableSeat, Transport } from './transport';

/**
 * ชมการดวล (Room Match): รายการโต๊ะที่กำลังดวลอยู่ ให้คนที่ไม่ได้อยู่ในห้องเข้าชมได้
 * อ่านจากห้องจริงทุกครั้งที่เปิดหน้า (ไม่มีรายการแยกให้ค้าง) · เฉพาะห้องที่เจ้าของเปิด "ให้คนนอกเข้าชม" (meta.watch)
 * ห้องจากเวอร์ชันก่อนหน้าไม่มีค่านี้ = ถือว่าไม่ได้อนุญาต
 */

/** ผู้ชมต่อโต๊ะสูงสุดสำหรับคนนอกห้อง (ผู้ชมแต่ละคนดาวน์โหลด action ทั้งเกม) */
export const MAX_WATCHERS = 10;

/** สถานะย่อของเกม (rooms/<ห้องเกม>/live) เครื่องของ p1 เขียนเมื่อเทิร์นเปลี่ยน / จบเกม */
export interface LiveInfo {
  round: number;
  turn: number;
  over?: true;
}

export interface WatchSide {
  name: string;
  avatar?: string;
  level?: number;
}
export interface WatchEntry {
  /** ห้องดวล / ห้องเกมของโต๊ะ */
  room: string;
  game: string;
  roomName: string;
  table: string;
  p1: WatchSide;
  p2: WatchSide;
  turn: number;
  watchers: number;
  clock?: number;
  noBanlist?: true;
  owned?: true;
}

type RoomFacts = Pick<LobbyEntry, 'code' | 'name' | 'clock' | 'noBanlist'>;
type Reader = Pick<Transport, 'readPath'>;

const count = (v: unknown) => (v && typeof v === 'object' ? Object.keys(v).length : 0);

/** โต๊ะที่กำลังดวลของห้องหนึ่ง (ตัดเกมที่จบแล้ว / ไม่มีผู้เล่นต่ออยู่) */
export async function liveTables(tr: Reader, room: RoomFacts): Promise<WatchEntry[]> {
  const tables = ((await tr.readPath(`rooms/${room.code}/tables`)) ?? {}) as Record<string, DuelTable | null>;
  const list = await Promise.all(
    Object.entries(tables).map(async ([table, tb]): Promise<WatchEntry | null> => {
      const game = tb?.game;
      if (!game) return null;
      const [names, avatars, levels, pings, watchers, live] = await Promise.all(['names', 'avatars', 'levels', 'pings', 'watchers', 'live'].map((k) => tr.readPath(`rooms/${game}/${k}`)));
      // ปิงลบเองเมื่อหลุด: ไม่เหลือเลย = ไม่มีใครเล่นอยู่
      if (!names || !count(pings) || (live as LiveInfo | null)?.over) return null;
      const side = (k: TableSeat): WatchSide => {
        const pick = <T,>(v: unknown) => (v as Partial<Record<TableSeat, T>> | null)?.[k];
        const avatar = pick<string>(avatars);
        const level = pick<number>(levels);
        return { name: pick<string>(names) ?? '?', ...(avatar ? { avatar } : {}), ...(level ? { level } : {}) };
      };
      return {
        room: room.code,
        game,
        roomName: room.name,
        table,
        p1: side('p1'),
        p2: side('p2'),
        turn: (live as LiveInfo | null)?.turn ?? 1,
        watchers: count(watchers),
        ...(room.clock ? { clock: room.clock } : {}),
        ...(room.noBanlist ? { noBanlist: true as const } : {}),
      };
    }),
  );
  return list.filter((x): x is WatchEntry => !!x);
}

/** ทุกโต๊ะที่กำลังดวลจากรายการห้อง · ห้องที่อ่านไม่ได้ = ข้าม */
export async function watchEntries(tr: Reader, rooms: LobbyEntry[], compatible: (version: string) => boolean): Promise<WatchEntry[]> {
  const open = rooms.filter((r) => r.watch && !r.team && compatible(r.version));
  return (await Promise.all(open.map((r) => liveTables(tr, r).catch(() => [])))).flat();
}

/** ห้องนี้ให้คนนอกเข้าชมไหม (อ่านจากห้องจริง) */
export const watchAllowed = (meta: DuelRoom['meta'] | null | undefined): boolean => !!meta?.watch && !meta.team;

/** จองที่ผู้ชม (ฟังก์ชันของทรานแซกชันที่ rooms/<ห้องเกม>/watchers) · เต็ม = undefined */
export function addWatcher(cur: Record<string, string> | null, uid: string, name: string): Record<string, string> | undefined {
  if (cur && !(uid in cur) && Object.keys(cur).length >= MAX_WATCHERS) return undefined;
  return { ...(cur ?? {}), [uid]: name };
}

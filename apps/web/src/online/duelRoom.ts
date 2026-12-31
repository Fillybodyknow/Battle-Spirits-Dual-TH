/**
 * กติกาของห้องดวล (โต๊ะ / ที่นั่ง) ฟังก์ชันล้วน: หน้าเว็บและเซิร์ฟเวอร์ห้องดวล (apps/server/src/duel.ts) ใช้ร่วมกัน
 */
import type { PlayerId } from '@bs/engine';
import { keySeat, keySide, TEAM_SEATS, type DuelRoom, type TableSeat } from './transport';

/** คนในห้องดวลสูงสุด (โต๊ะละ 2 คน = 10 โต๊ะ · ผู้เล่นขอไว้จัดแข่ง · เจ้าของโปรเจกต์ 2026-12-29) */
export const DUEL_MAX = 20;
/** ความยาวข้อความแชตสูงสุด */
export const CHAT_MAX = 200;
/** แชตที่เก็บไว้ (ข้อความล่าสุด) */
export const CHAT_KEEP = 100;

export interface ChatMsg {
  uid: string;
  name: string;
  text: string;
  at: number;
  avatar?: string;
}

/** สมาชิกที่ยังอยู่ในห้อง (คนที่หลุดถูกลบออกจาก members แล้ว ที่นั่งของเขาถือว่าว่าง) */
export function seatUid(room: DuelRoom, t: string, seat: TableSeat): string | undefined {
  const uid = room.tables?.[t]?.seats?.[seat];
  return uid && room.members?.[uid] ? uid : undefined;
}
export const tableIds = (room: DuelRoom) => Array.from({ length: room.meta.tables }, (_, i) => String(i + 1));
/** ที่นั่งของโต๊ะในห้องนี้: Team Battle = 4 ที่นั่ง (ทีม p1: p1/p1b · ทีม p2: p2/p2b) */
export const tableSeats = (room: DuelRoom): readonly TableSeat[] => (room.meta.team ? TEAM_SEATS : ['p1', 'p2']);
/**
 * ที่นั่งที่จะเข้าเกมของโต๊ะนี้ · null = ยังเริ่มไม่ได้
 * 1VS1 = ครบ 2 ที่นั่ง · Team Battle = p1 + p2 ต้องมีคน และคนที่สองอย่างน้อยหนึ่งฝั่ง (ครบ 4 = 2VS2, 3 คน = 1VS2: ฝั่งที่ไม่มีคนที่สองเล่นคนเดียว)
 */
export function tablePlayers(room: DuelRoom, t: string): TableSeat[] | null {
  const keys = tableSeats(room).filter((k) => !!seatUid(room, t, k));
  if (!room.meta.team) return keys.length === 2 ? keys : null;
  // ทีมละอย่างน้อย 1 คน (นั่งช่องไหนก็ได้) รวมอย่างน้อย 3 คน
  const has = (side: PlayerId) => keys.some((k) => keySide(k) === side);
  return has('p1') && has('p2') && keys.length >= 3 ? keys : null;
}
/** ที่นั่งในเกมของที่นั่งโต๊ะนี้: ฝั่งที่มีคนเดียวแต่นั่งช่องที่สอง = ผู้เล่นหลักของฝั่ง (p1/p2) */
export function gameSeatOf(room: DuelRoom, t: string, seat: TableSeat): TableSeat {
  if (!room.meta.team || keySeat(seat) === 0) return seat;
  const side = keySide(seat);
  return seatUid(room, t, side) ? seat : side;
}
/** ที่นั่งของ uid ในห้อง */
export function seatOf(room: DuelRoom, uid: string): { t: string; seat: TableSeat } | null {
  for (const t of tableIds(room)) for (const seat of tableSeats(room)) if (seatUid(room, t, seat) === uid) return { t, seat };
  return null;
}
/** ลุกจากทุกที่นั่งของ uid (ในห้องที่แก้อยู่) */
export function vacate(room: DuelRoom, uid: string) {
  for (const t of Object.keys(room.tables ?? {})) {
    const tb = room.tables![t]!;
    for (const seat of TEAM_SEATS) {
      if (tb.seats?.[seat] === uid) {
        delete tb.seats[seat];
        if (tb.ready) delete tb.ready[seat];
      }
    }
  }
}

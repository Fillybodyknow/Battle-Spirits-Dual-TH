/** ข้อความระหว่างหน้าเว็บกับเซิร์ฟเวอร์ห้องเกม (WebSocket · JSON) */
import type { Action, GameEvent, GameState, PlayerId } from '@bs/engine';
import type { ClockConfig, DuelRoom, TableSeat } from '../../web/src/online/transport';
import type { ChatMsg } from '../../web/src/online/duelRoom';
import type { ClockTally } from '../../web/src/online/clock';
import type { RankRecord } from '../../web/src/ranked/rank';

/** ผู้เล่นหนึ่งที่นั่งตอนสร้างห้อง */
export interface SeatInit {
  uid: string;
  name: string;
  /** รหัสเด็ค: sd01–sd04 หรือ "c:…" */
  deck: string;
  avatar?: string;
  level?: number;
  /** แรงก์: RP ก่อนเกมนี้ */
  pts?: number;
}
/** ข้อมูลที่นั่งที่ทุกคนเห็นได้ (ไม่มีรายการเด็ค) */
export interface SeatInfo {
  uid: string;
  name: string;
  avatar?: string;
  level?: number;
  /** แรงก์: RP ก่อนเกมนี้ */
  pts?: number;
  /** ธีมสนามของเด็คที่ใช้ (ไม่บอกอย่างอื่นของเด็ค) */
  field?: string;
  /** แพลตฟอร์มของเครื่อง (platform.ts) */
  pf?: string;
  /** จุดของ Cloudflare ที่เครื่องนั้นเข้ามา (รหัสสนามบิน เช่น BKK / SIN): ไกล = ปิงสูงเพราะเส้นทางของค่ายเน็ต */
  colo?: string;
  /** ต่ออยู่ตอนนี้ */
  online: boolean;
  /** ขอเล่นอีกรอบแล้ว */
  rematch?: true;
}
export type RoomKind = 'casual' | 'ranked' | 'duel';
export type RoomStatus = 'choosing' | 'playing' | 'over' | /** ไม่นับผล (คู่แข่งหลุดก่อนได้เล่น) */ 'void';

export interface RoomInit {
  code: string;
  kind: RoomKind;
  seats: Partial<Record<TableSeat, SeatInit>>;
  clock?: ClockConfig;
  noBanlist?: boolean;
  /** ให้คนนอกเข้าชม */
  watch?: boolean;
  /** ห้องดวลที่สร้างเกมนี้ (สมาชิกห้องเข้าชมได้เสมอ · จบเกมแล้วบอกห้อง) */
  room?: string;
  /** แรงก์: ซีซันของเกมนี้ */
  season?: number;
}
/** ผลแรงก์ของเกมนี้ (RP ก่อน → หลัง) */
export interface RankChange {
  before: RankRecord;
  after: RankRecord;
}
/** ข้อมูลเล่นซ้ำของเกมที่จบแล้ว (เด็ค = รายการการ์ดที่เซิร์ฟเวอร์สับไว้) */
export interface ReplaySource {
  seed: number;
  date: number;
  lists: { p1: string[]; p2: string[] };
  first: PlayerId;
  actions: Action[];
}

/**
 * 2VS2: จังหวะการต่อสู้ตอนนี้ · เพื่อนร่วมทีมกดพร้อมกันแล้วเกมเดินไปจังหวะอื่นก่อนที่ข้อความของเราจะถึง
 * = ไม่ใช้กับจังหวะใหม่ (ไม่กลายเป็นผ่านแฟลชถัดไปโดยไม่ตั้งใจ) และไม่ขึ้นข้อผิดพลาด
 */
export const pressSpot = (s: GameState): string => JSON.stringify([s.turn, s.battle?.attackerId, s.battle?.step, s.battle?.flash?.priority, s.battle?.flash?.consecutivePasses, !!s.choice]);
export type ClientMsg =
  /** ทำ action (ตามลำดับ · อันไหนไม่ผ่าน = หยุดตรงนั้น) · spent = เวลาที่ใช้คิดไม่รวมแอนิเมชัน (ms) · choiceNo = คำถามที่กำลังตอบ */
  | { t: 'act'; id: number; actions: Action[]; spent?: number; choiceNo?: number; /** 2VS2: จังหวะที่เห็นตอนกดผ่านแฟลช / ไม่ป้องกัน (pressSpot) */ at?: string }
  /** ผู้ชนะการเสี่ยงเลือกผู้เริ่มก่อน */
  | { t: 'first'; first: PlayerId }
  /** ยังอยู่หน้าจอ (แตะ/ขยับเมาส์) · ms = ปิงของเรา */
  | { t: 'active'; ms?: number }
  /** เวลาของเราหมด */
  | { t: 'timeout' }
  | { t: 'rematch' }
  /** ออกจากเกม (กำลังเล่น = ยอมแพ้) */
  | { t: 'leave' }
  /** ขอสถานะทั้งหมดใหม่ */
  | { t: 'sync' };

export type ServerMsg =
  /** สถานะทั้งหมด (ตอนต่อเข้า / เริ่มรอบใหม่ / ขอ sync) */
  | {
      t: 'snap';
      you: TableSeat | null;
      kind: RoomKind;
      status: RoomStatus;
      round: number;
      seq: number;
      choiceNo: number;
      seats: Partial<Record<TableSeat, SeatInfo>>;
      /** ผู้ชนะการเสี่ยง */
      coin: PlayerId;
      first: PlayerId | null;
      /** เลขกติกาของเซิร์ฟเวอร์ (หน้าเว็บคนละเลข = ต้องอัปเดต) */
      engine: number;
      /** ที่นั่งที่เคยทำ action แล้วในรอบนี้ */
      acted: TableSeat[];
      decks: Partial<Record<TableSeat, string>>;
      state: GameState | null;
      log: GameEvent[];
      clock?: { config: ClockConfig; tally: ClockTally };
      season?: number;
      /** จบเกม Casual / Ranked แล้ว (เฉพาะผู้เล่น) */
      replay?: ReplaySource;
      rank?: RankChange;
    }
  /** ผลของ action หนึ่งครั้ง (รวมที่กดผ่านให้อัตโนมัติ) · log ใหม่ต่อท้ายจาก logFrom */
  | { t: 'upd'; seq: number; choiceNo: number; status: RoomStatus; action: Action; state: GameState; events: GameEvent[]; log: GameEvent[]; logFrom: number; clock?: ClockTally; /** จบเกมแล้ว: เด็คของทุกคน */ decks?: Partial<Record<TableSeat, string>>; replay?: ReplaySource }
  /** นับผลแรงก์แล้ว */
  | { t: 'ranked'; rank: RankChange }
  /** เหรียญที่ได้จากเกมนี้ (got) · ตอนนี้มี (coins) */
  | { t: 'coins'; got: number; coins: number }
  /** ที่นั่งนี้ยังอยู่หน้าจอ */
  | { t: 'alive'; seat: TableSeat; ms?: number }
  /** ชื่อผู้ชมตอนนี้ */
  | { t: 'watchers'; names: string[] }
  | { t: 'seats'; seats: Partial<Record<TableSeat, SeatInfo>> }
  /** สถานะห้องเปลี่ยนโดยไม่มี action (ไม่นับผล) */
  | { t: 'status'; status: RoomStatus }
  | { t: 'ok'; id: number; seq: number }
  | { t: 'err'; id?: number; code: string; message: string };

// ---------------------------------------------------------------- ห้องดวล (duel.ts)

export type DuelClientMsg =
  | { t: 'sit'; table: string; seat: TableSeat }
  | { t: 'stand' }
  | { t: 'ready'; on: boolean }
  | { t: 'deck'; deck: string }
  | { t: 'chat'; text: string }
  /** ออกจากเกมของโต๊ะแล้ว: โต๊ะกลับไปรอพร้อมใหม่ */
  | { t: 'left'; game: string }
  /** ออกจากห้อง (เจ้าของ = ยุบห้อง) */
  | { t: 'leave' };
export type DuelServerMsg =
  | { t: 'room'; room: DuelRoom; engine: number }
  | { t: 'chat'; list: ChatMsg[]; /** true = แทนที่ทั้งหมด */ all?: true }
  | { t: 'closed' }
  | { t: 'err'; code: string };

// ---------------------------------------------------------------- คิวจับคู่ (queue.ts)

export type QueueClientMsg = { t: 'join'; deck: string; engine: number; level?: number };
export type QueueServerMsg = { t: 'found'; game: string; uid: string } | { t: 'err'; code: string };

// ---------------------------------------------------------------- เพื่อน / สถานะ (friends.ts)

export type LiveClientMsg = { t: 'state'; state: 'online' | 'room' | 'game' };
/** รายการเพื่อน / คำขอ / คำชวนเปลี่ยน: โหลดใหม่ */
export type LiveServerMsg = { t: 'friends' };

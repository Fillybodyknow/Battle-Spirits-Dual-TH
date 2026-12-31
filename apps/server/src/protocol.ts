/** ข้อความระหว่างหน้าเว็บกับเซิร์ฟเวอร์ห้องเกม (WebSocket · JSON) */
import type { Action, GameEvent, GameState, PlayerId } from '@bs/engine';
import type { ClockConfig, TableSeat } from '../../web/src/online/transport';
import type { ClockTally } from '../../web/src/online/clock';

/** ผู้เล่นหนึ่งที่นั่งตอนสร้างห้อง */
export interface SeatInit {
  uid: string;
  name: string;
  /** รหัสเด็ค: sd01–sd04 หรือ "c:…" */
  deck: string;
  avatar?: string;
  level?: number;
}
/** ข้อมูลที่นั่งที่ทุกคนเห็นได้ (ไม่มีรายการเด็ค) */
export interface SeatInfo {
  name: string;
  avatar?: string;
  level?: number;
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
}

export type ClientMsg =
  /** ทำ action (ตามลำดับ · อันไหนไม่ผ่าน = หยุดตรงนั้น) · spent = เวลาที่ใช้คิดไม่รวมแอนิเมชัน (ms) · choiceNo = คำถามที่กำลังตอบ */
  | { t: 'act'; id: number; actions: Action[]; spent?: number; choiceNo?: number }
  /** ผู้ชนะการเสี่ยงเลือกผู้เริ่มก่อน */
  | { t: 'first'; first: PlayerId }
  /** ยังอยู่หน้าจอ (แตะ/ขยับเมาส์) */
  | { t: 'active' }
  /** เวลาของเราหมด */
  | { t: 'timeout' }
  | { t: 'rematch' }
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
      state: GameState | null;
      log: GameEvent[];
      clock?: { config: ClockConfig; tally: ClockTally };
    }
  /** ผลของ action หนึ่งครั้ง (รวมที่กดผ่านให้อัตโนมัติ) · log ใหม่ต่อท้ายจาก logFrom */
  | { t: 'upd'; seq: number; choiceNo: number; status: RoomStatus; action: Action; state: GameState; events: GameEvent[]; log: GameEvent[]; logFrom: number; clock?: ClockTally }
  | { t: 'seats'; seats: Partial<Record<TableSeat, SeatInfo>> }
  /** สถานะห้องเปลี่ยนโดยไม่มี action (ไม่นับผล) */
  | { t: 'status'; status: RoomStatus }
  | { t: 'ok'; id: number; seq: number }
  | { t: 'err'; id?: number; code: string; message: string };

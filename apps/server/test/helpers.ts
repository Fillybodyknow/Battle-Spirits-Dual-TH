import { botAction, actorOf, actorSeats, CLONE, type Action, type GameState, type PlayerId } from './engine';
import { GameRoom, serverDb, type Out, type RoomDeps } from '../src/room';
import type { RoomInit, ServerMsg } from '../src/protocol';
import type { TableSeat } from '../../web/src/online/transport';

export { CLONE };
export const db = serverDb();
export function deps(seed = 1): RoomDeps {
  let x = seed >>> 0;
  return { db, random: () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) ^ (x >>> 13)) >>> 0 };
}
export const ALL = new Set<TableSeat>(['p1', 'p1b', 'p2', 'p2b']);
export const seat = (uid: string, deck: string) => ({ uid, name: uid, deck });
export const init = (o: Partial<RoomInit> = {}): RoomInit => ({ code: 'TEST1', kind: 'duel', seats: { p1: seat('a', 'sd01'), p2: seat('b', 'sd03') }, ...o });
export const msgs = <T extends ServerMsg['t']>(out: Out[], to: Out['to'], t: T) => out.filter((o) => o.to === to && o.msg.t === t).map((o) => o.msg as Extract<ServerMsg, { t: T }>);

export const KEYS: Record<PlayerId, TableSeat[]> = { p1: ['p1', 'p1b'], p2: ['p2', 'p2b'] };
/** ให้บอทเดินหนึ่งท่าผ่านห้อง (คืนข้อความขาออก) */
export function step(room: GameRoom, now: number, level = 2): Out[] {
  const s = room.data.state!;
  const who = actorOf(s)!;
  const seatNo = actorSeats(s)[0]!;
  const key = KEYS[who][seatNo]!;
  const send = (a: Action) => room.handle(key, { t: 'act', id: 1, actions: [a], choiceNo: room.data.choiceNo, spent: 100 }, now, ALL);
  const a = botAction(s, db, who, { level, ...(s.mode === '2v2' ? { seat: seatNo } : {}) });
  let out = a ? send(a) : [];
  if (a && !out.some((o) => o.msg.t === 'err')) return out;
  out = send(fallback(s, who));
  const e = out.find((o) => o.msg.t === 'err');
  if (e) throw new Error(JSON.stringify([a, e.msg, s.choice]));
  return out;
}
function fallback(s: GameState, who: PlayerId): Action {
  if (s.choice) return { type: 'choose', player: who, pick: null };
  if (s.battle?.flash) return { type: 'passFlash', player: who };
  if (s.battle?.step === 'declareBlock') return { type: 'noBlock', player: who };
  return s.phase === 'main' ? { type: 'endMain', player: who } : { type: 'endAttackStep', player: who };
}

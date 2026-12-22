/**
 * ความเสียหายของสนาม (เจ้าของโปรเจกต์ 2026-12-21): เสียไลฟ์ 1 ดวง = สนามพังเพิ่ม 1 จุด และ **คงอยู่ตลอดเกม** แม้ได้ไลฟ์คืน
 * ยิ่งไลฟ์เหลือน้อยตอนโดน จุดนั้นยิ่งพังแรง · อ่านจาก log ของเกมล้วน ๆ (รีเพลย์ / เข้าห้องใหม่ / ย้อน ได้ภาพเดิมเสมอ)
 * รูปแบบการพังของแต่ละธีม = newgen/arenaDamage.ts · แอนิเมชันตอนโดน = newgen/fieldBreak.ts · Legacy = Cracks.tsx
 */
import { SOLO_LIFE, type GameState, type PlayerId } from '@bs/engine';

export interface FieldHit {
  /** ตำแหน่งบนครึ่งสนามของผู้เล่น: x -1..1 (ซ้าย-ขวา) · y 0..1 (เส้นกลาง → ขอบนอก) */
  x: number;
  y: number;
  /** ความแรง 0..1 (ไลฟ์ที่เหลือหลังโดนยิ่งน้อยยิ่งแรง) */
  sev: number;
  seed: number;
}

export const MAX_HITS = 12;

/** จุดกระแทกตามลำดับ (กระจายทั่วสนาม · สองจุดติดกันไม่ใกล้กัน) */
const SPOTS: readonly (readonly [number, number])[] = [
  [0.12, 0.56],
  [-0.5, 0.34],
  [0.6, 0.68],
  [-0.64, 0.82],
  [0.44, 0.2],
  [-0.14, 0.9],
  [0.86, 0.34],
  [-0.86, 0.5],
  [-0.22, 0.16],
  [0.32, 0.9],
  [0.78, 0.92],
  [-0.38, 0.62],
];

const memo = new WeakMap<GameState, Partial<Record<PlayerId, FieldHit[]>>>();

/** ความเสียหายสะสมของสนามผู้เล่นคนนี้ (เรียงตามเวลา) */
export function fieldHits(state: GameState, player: PlayerId): FieldHit[] {
  let m = memo.get(state);
  if (!m) memo.set(state, (m = {}));
  return (m[player] ??= compute(state, player));
}

function compute(state: GameState, player: PlayerId): FieldHit[] {
  const start = Math.max(1, state.solo === player ? SOLO_LIFE : state.config.initialLife);
  /** ไลฟ์ที่เหลือหลังโดนแต่ละครั้ง */
  const after: number[] = [];
  let life = start;
  for (const e of state.log) {
    if (e.type === 'lifeLost' && e.player === player) for (let i = 0; i < e.amount; i++) after.push((life = Math.max(0, life - 1)));
    else if (e.type === 'lifeGained' && e.player === player) life += e.amount;
  }
  // ไลฟ์ที่หายไปโดยไม่มีใน log (สถานะที่จัดไว้ก่อน เช่น บทเรียน) = นับเป็นความเสียหายด้วย
  const missing = start - state.players[player].life.length - after.length;
  if (after.length === 0) for (let i = 0; i < missing; i++) after.push(start - 1 - i);
  const out: FieldHit[] = [];
  after.forEach((left, i) => {
    const k = i % MAX_HITS;
    const [x, y] = SPOTS[k]!;
    const r = (n: number) => {
      const v = Math.sin((i + 1) * 12.9898 * n + (player === 'p1' ? 4.1 : 9.7)) * 43758.5453;
      return v - Math.floor(v);
    };
    const lost = Math.min(1, Math.max(0, (start - left) / start));
    const sev = 0.2 + 0.8 * Math.pow(lost, 1.25);
    // โดนเกินจำนวนจุด (ได้ไลฟ์คืนหลายรอบ) = จุดเดิมพังหนักขึ้น
    const old = out[k];
    out[k] = old ? { ...old, sev: Math.min(1, Math.max(old.sev, sev) + 0.12) } : { x: x + (r(1) - 0.5) * 0.12, y: y + (r(2) - 0.5) * 0.08, sev, seed: Math.round(r(3) * 900) / 10 };
  });
  // แพ้ = สนามถูกทำลาย: พังครบทุกจุดแรงสุด (แทนเส้นร้าวตอนแพ้ของสนามธีม · เจ้าของโปรเจกต์ 2026-12-22)
  if (state.winner && state.winner !== player) {
    for (let k = 0; k < MAX_HITS; k++) {
      const [x, y] = SPOTS[k]!;
      out[k] = out[k] ? { ...out[k]!, sev: 1 } : { x, y, sev: 1, seed: 50 + k * 7.3 };
    }
  }
  return out;
}

/** จำนวนครั้งที่โดนทั้งหมด (มากกว่าจำนวนจุดได้) */
export function hitCount(state: GameState, player: PlayerId): number {
  let n = 0;
  for (const e of state.log) if (e.type === 'lifeLost' && e.player === player) n += e.amount;
  return n || fieldHits(state, player).length;
}

export const hitSig = (hits: readonly FieldHit[]) => hits.map((h) => `${h.x.toFixed(3)},${h.y.toFixed(3)},${h.sev.toFixed(2)}`).join(';');

/** ไลฟ์ที่แสดงยังไม่ลด (รอจังหวะระเบิดดาเมจ) = ความเสียหายก็ยังไม่ขึ้น · Cracks.tsx ตั้งค่า ฉาก NewGen อ่านทุกเฟรม */
export const damagePending: Record<PlayerId, boolean> = { p1: false, p2: false };

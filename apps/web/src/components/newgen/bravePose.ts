/**
 * ท่าเคลื่อนไหวของเบรฟ / อิมาจินเบรฟ (เจ้าของโปรเจกต์ 2026-12-20: "NewGen · ไม่แข็งเกินไป ไม่ดูตลกเกินไป")
 * - ไม่ยืด/หด/กระโดด/หมุนควง · รอบแรก (ความเร็วนุ่มเท่ากันทั้งเที่ยว ~1.1 วิ) = "เอื่อย ไม่มีแรง" → จังหวะมีแรง: พุ่งออกเร็ว → ง้างตึงแวบเดียว → กระชากเข้าชน (ราว 0.1 วิ) หยุดกึก → แรงสะท้อน
 * - NewGen (BraveLink3D) ใช้ครบทั้งความสูง z + เอนตามทิศที่เคลื่อน · Legacy (Fx.tsx) ใช้ท่าเดียวกันแบบ 2 มิติ
 * ไฟล์ล้วน ไม่แตะ DOM / three (store ใช้ค่าเวลาได้)
 *
 * equip  = สวมเบรฟ (อัญเชิญรวมร่างโดยตรง / รวมร่างจากสนาม): ลอยไปรอข้างผู้รวมร่าง → ลดระดับ → สอดเข้าใต้ผู้รวมร่าง
 * detach = ถอดเบรฟ: เลื่อนออกจากใต้การ์ด → ลอยขึ้น → ร่อนลงที่ใหม่
 * link   = ผู้รวมร่างร่อนเข้าข้างอิมาจิน · unlink = ร่อนออก · glide = ย้ายที่เฉย ๆ (อิมาจินเองลงที่กลางกลุ่ม / กลับเป็นสปิริต)
 */
export type BraveMotion = 'equip' | 'detach' | 'link' | 'unlink' | 'glide';
type Box = { x: number; y: number; w: number; h: number };

/** เวลารวมของแต่ละท่า (ms) */
export const BRAVE_MS: Record<BraveMotion, number> = { equip: 860, detach: 780, link: 820, unlink: 740, glide: 560 };
/** จังหวะเข้าที่ (สัดส่วนของเวลารวม): คลื่นแสง / เสียง / ป้าย BRAVE! */
export const BRAVE_DOCK: Record<BraveMotion, number> = { equip: 0.75, detach: 0.8, link: 0.75, unlink: 0.8, glide: 0.8 };
/** จังหวะเส้นพลังขาด (ถอด) */
export const BRAVE_SNAP = 0.18;
/** เวลาที่เหลือหลังเข้าที่ (ms) */
export const braveSettle = (m: BraveMotion) => Math.round(BRAVE_MS[m] * (1 - BRAVE_DOCK[m]));

/** x, y = กลางการ์ด (px หน้าเว็บ) · z = สูงจากสนาม (px · ติดลบ = ใต้ผู้รวมร่าง) · s = ขนาดเทียบปลายทาง · r = องศาในระนาบ (ตามเข็ม) */
export type BravePose = { x: number; y: number; z: number; s: number; r: number };

/** ความลึกตอนสอดอยู่ใต้ผู้รวมร่าง */
export const UNDER = -7;

/** เส้นโค้งผ่านจุด: monotone cubic (Fritsch–Carlson) ปลายสองข้างความเร็ว 0 */
function track(us: number[], vs: number[], kick: number[]): (u: number) => number {
  const n = us.length;
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((vs[i + 1]! - vs[i]!) / (us[i + 1]! - us[i]!));
  const m = us.map((_, i) => {
    if (i === 0 || i === n - 1) return 0;
    const a = d[i - 1]!;
    const b = d[i]!;
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  // ความเร็วเข้า/ออกแยกกันที่จุดพุ่ง (bit 1) และจุดชน (bit 2) · ไม่เกิน 3 เท่าของความชัน = ไม่เลยเป้า
  const mOut = m.map((v, i) => (i < n - 1 && kick[i]! & 1 ? d[i]! * 2.6 : kick[i]! & 2 ? 0 : v));
  const mIn = m.map((v, i) => (i > 0 && kick[i]! & 2 ? d[i - 1]! * 2.7 : v));
  return (u) => {
    if (u <= us[0]!) return vs[0]!;
    if (u >= us[n - 1]!) return vs[n - 1]!;
    let i = 0;
    while (u > us[i + 1]!) i++;
    const h = us[i + 1]! - us[i]!;
    const t = (u - us[i]!) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * vs[i]! + (t3 - 2 * t2 + t) * h * mOut[i]! + (-2 * t3 + 3 * t2) * vs[i + 1]! + (t3 - t2) * h * mIn[i + 1]!;
  };
}

/** กรอบแนวนอน (การ์ดเสื่อมสภาพ) → กรอบตั้งตรงขนาดเดิม + มุม 90 */
export function upright(b: Box, rot?: number): { box: Box; rot: number } {
  if (b.w <= b.h) return { box: b, rot: rot ?? 0 };
  return { box: { x: b.x + b.w / 2 - b.h / 2, y: b.y + b.h / 2 - b.w / 2, w: b.h, h: b.w }, rot: rot || 90 };
}

const cx = (b: Box) => b.x + b.w / 2;
const cy = (b: Box) => b.y + b.h / 2;

export function braveMotion(kind: BraveMotion, o: { from: Box; to: Box; fromRot?: number; toRot?: number; /** ผู้รวมร่าง (equip / detach) หรืออิมาจิน (link / unlink) */ anchor?: Box | null }): { at: (u: number) => BravePose; w: number; h: number } {
  const f = upright(o.from, o.fromRot);
  const t = upright(o.to, o.toRot);
  const A = { x: cx(f.box), y: cy(f.box) };
  const B = { x: cx(t.box), y: cy(t.box) };
  const s0 = f.box.w / t.box.w;
  const { w, h } = t.box;
  // ทิศ "ออกจากตัวที่เกาะ" ของปลายทาง (equip/link) หรือต้นทาง (detach/unlink)
  const out = (p: { x: number; y: number }) => {
    if (!o.anchor) return { x: 1, y: 0 };
    const x = p.x - cx(o.anchor);
    const y = p.y - cy(o.anchor);
    return { x: Math.abs(x) < 4 ? 1 : Math.sign(x), y: Math.abs(y) < 4 ? 0 : Math.sign(y) };
  };
  // ความกว้างที่เห็นบนจอ (การ์ดนอน = กว้างขึ้น): ต้องเลื่อนพ้นตัวที่เกาะ
  const span = (rot: number) => (Math.abs(rot % 180) === 90 ? h : w);
  // burst = พุ่งออกจากจุดนี้ทันที (เร็วก่อนแล้วผ่อน) · hit = ถึงจุดนี้ด้วยความเร็ว (เร่งเข้าชนแล้วหยุดกึก)
  let keys: { u: number; x: number; y: number; z: number; s: number; r: number; burst?: boolean; hit?: boolean }[];
  const dock = BRAVE_DOCK[kind];
  if (kind === 'equip') {
    const d = out(B);
    const gap = { x: B.x + d.x * span(t.rot) * 0.72, y: B.y + d.y * h * 0.14 };
    keys = [
      { u: 0, ...A, z: 0, s: s0, r: f.rot },
      { u: 0.1, x: A.x, y: A.y - 8, z: 26, s: s0 * 1.05, r: f.rot, burst: true },
      { u: 0.44, ...gap, z: 52, s: 1.1, r: t.rot },
      // ง้าง: เส้นพลังตึง ถอยออกนิดพร้อมลดระดับลงใต้ผู้รวมร่าง
      { u: 0.62, x: gap.x + d.x * w * 0.16, y: gap.y + d.y * h * 0.04, z: UNDER, s: 1.02, r: t.rot },
      { u: dock, ...B, z: UNDER, s: 1, r: t.rot, hit: true },
      // แรงสะท้อนหลังชน
      { u: dock + 0.07, x: B.x + d.x * 5, y: B.y + d.y * 3, z: UNDER, s: 1, r: t.rot },
      { u: 1, ...B, z: UNDER, s: 1, r: t.rot },
    ];
  } else if (kind === 'detach') {
    const d = out(A);
    const gap = { x: A.x + d.x * span(f.rot) * 0.7, y: A.y + d.y * h * 0.06 };
    keys = [
      { u: 0, ...A, z: UNDER, s: s0, r: f.rot },
      // ดึงตึง → เส้นขาด → ดีดออก
      { u: BRAVE_SNAP, x: A.x + d.x * w * 0.1, y: A.y, z: UNDER, s: s0, r: f.rot, burst: true },
      { u: 0.38, ...gap, z: UNDER, s: s0, r: f.rot },
      { u: 0.62, x: gap.x + (B.x - gap.x) * 0.86, y: gap.y + (B.y - gap.y) * 0.86 - h * 0.12, z: 60, s: 1.08, r: t.rot },
      { u: dock, ...B, z: 1, s: 1, r: t.rot, hit: true },
      { u: 1, ...B, z: 1, s: 1, r: t.rot },
    ];
  } else if (kind === 'link') {
    const d = out(B);
    keys = [
      { u: 0, ...A, z: 1, s: s0, r: f.rot },
      { u: 0.1, x: A.x, y: A.y - h * 0.04, z: 28, s: s0 * 1.04, r: f.rot, burst: true },
      { u: 0.46, x: B.x + d.x * w * 0.4, y: B.y - h * 0.06, z: 46, s: 1.08, r: t.rot },
      { u: 0.62, x: B.x + d.x * w * 0.54, y: B.y - h * 0.08, z: 50, s: 1.09, r: t.rot },
      { u: dock, ...B, z: 2, s: 1, r: t.rot, hit: true },
      { u: dock + 0.07, x: B.x + d.x * 5, y: B.y, z: 2, s: 1, r: t.rot },
      { u: 1, ...B, z: 2, s: 1, r: t.rot },
    ];
  } else if (kind === 'unlink') {
    const d = out(A);
    keys = [
      { u: 0, ...A, z: 2, s: s0, r: f.rot },
      { u: BRAVE_SNAP, x: A.x + d.x * w * 0.08, y: A.y - h * 0.02, z: 8, s: s0, r: f.rot, burst: true },
      { u: 0.58, x: A.x + (B.x - A.x) * 0.92 + d.x * w * 0.1, y: B.y - h * 0.12, z: 50, s: 1.07, r: t.rot },
      { u: dock, ...B, z: 1, s: 1, r: t.rot, hit: true },
      { u: 1, ...B, z: 1, s: 1, r: t.rot },
    ];
  } else {
    keys = [
      { u: 0, ...A, z: 1, s: s0, r: f.rot, burst: true },
      { u: 0.56, x: A.x + (B.x - A.x) * 0.94, y: A.y + (B.y - A.y) * 0.94 - h * 0.12, z: 46, s: 1.07, r: t.rot },
      { u: dock, ...B, z: 1, s: 1, r: t.rot, hit: true },
      { u: 1, ...B, z: 1, s: 1, r: t.rot },
    ];
  }
  const us = keys.map((k) => k.u);
  const ks = keys.map((k) => (k.burst ? 1 : 0) + (k.hit ? 2 : 0));
  const X = track(us, keys.map((k) => k.x), ks);
  const Y = track(us, keys.map((k) => k.y), ks);
  const Z = track(us, keys.map((k) => k.z), ks);
  const S = track(us, keys.map((k) => k.s), ks);
  const R = track(us, keys.map((k) => k.r), ks);
  return { at: (u) => ({ x: X(u), y: Y(u), z: Z(u), s: S(u), r: R(u) }), w, h };
}

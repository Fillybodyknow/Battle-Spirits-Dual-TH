/**
 * นาฬิกาของฉากในเกม: เดินเร็วขึ้นตามตั้งค่า "ความเร็วแอนิเมชัน" (prefs.animSpeed) โดยไทม์ไลน์ (ms) ในโค้ดเขียนที่ความเร็วปกติเสมอ
 * - ไฟล์ฉาก import { performance, setTimeout } จากที่นี่ทับของเบราว์เซอร์ = ตัวจับเวลา/วาดเองทุกเฟรม เร็วตามเอง (ฉากใหม่ต้องทำแบบเดียวกัน)
 * - แอนิเมชันของเบราว์เซอร์ (CSS / el.animate) = paceAnimations ตั้ง playbackRate ให้ (เรียกจาก FxPace ใน Fx.tsx)
 * - ความเร็วเปลี่ยนเฉพาะตอนเริ่มฉากชุดใหม่ (store dispatch → setFxRate) · ฉากเปิดเกม / ท่าปิดเกม / หน้าผล = ความเร็วปกติเสมอ
 * คนละตัวกับ slowClock.ts (สโลว์ของ FINAL BLOW)
 */
export const FAST = 1.6;

let rate = 1;
let real0 = 0;
let virtual0 = 0;

export const fxRate = (): number => rate;
/** เวลาของฉาก (ms) */
export const fxNow = (now = globalThis.performance.now()): number => virtual0 + (now - real0) * rate;
export function setFxRate(next: number, now = globalThis.performance.now()): void {
  if (next === rate) return;
  virtual0 = fxNow(now);
  real0 = now;
  rate = next;
}

export const performance = { now: () => fxNow() };
export const setTimeout = (cb: () => void, ms = 0) => globalThis.setTimeout(cb, ms / rate);

/** แอนิเมชันที่เริ่มไปแล้วไม่เกินเท่านี้ตอนตรวจเจอ = เลื่อนให้ทันเหมือนเร็วมาตั้งแต่ต้น (นานกว่านี้ = ของที่เล่นอยู่ก่อนชุดนี้) */
const CATCH_UP_MS = 150;
/** ตั้งความเร็วให้แอนิเมชันที่เพิ่งเริ่ม (แบบวนไม่จบ = ของประดับ ไม่ยุ่ง) */
export function paceAnimations(): void {
  if (rate === 1) return;
  for (const a of document.getAnimations()) {
    if (a.playbackRate !== 1 || a.playState === 'finished' || a.effect?.getComputedTiming().endTime === Infinity) continue;
    const at = Number(a.currentTime ?? 0);
    if (at > 0 && at < CATCH_UP_MS) a.currentTime = at * rate;
    a.playbackRate = rate;
  }
}

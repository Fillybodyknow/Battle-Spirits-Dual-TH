/**
 * นาฬิกาของฉากที่ไม่ได้เดินด้วยแอนิเมชันของเบราว์เซอร์ (เศษสนามแตก / พื้นไล่เป็นพัง / ร่องแตก): ช้าลงตามสโลว์โมชันของ FINAL BLOW
 * (FinalBlow ใน Fx.tsx ตั้ง playbackRate ให้แอนิเมชันทั้งหน้า + setSfxTimeScale ให้เสียง + setSlowRate ให้ของพวกนี้)
 */
let rate = 1;
let real0 = 0;
let slow0 = 0;

export const slowNow = (now = performance.now()): number => slow0 + (now - real0) * rate;

export function setSlowRate(next: number, now = performance.now()): void {
  if (next === rate) return;
  slow0 = slowNow(now);
  real0 = now;
  rate = next;
}

/** setTimeout ที่ยืดตามสโลว์ */
export function slowTimeout(cb: () => void, ms: number): () => void {
  const end = slowNow() + ms;
  let id: ReturnType<typeof setTimeout>;
  const wait = () => {
    const left = end - slowNow();
    if (left <= 0) cb();
    else id = setTimeout(wait, Math.max(16, left));
  };
  id = setTimeout(wait, ms);
  return () => clearTimeout(id);
}

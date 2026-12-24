/** หิมะหยุดเองเมื่อเครื่องวาดได้ต่ำกว่านี้ติดต่อกัน SLOW_SECONDS วินาที */
export const SLOW_FPS = 40;
export const SLOW_SECONDS = 3;

/**
 * เฝ้าดู FPS ระหว่างหิมะตก: ป้อนระยะห่างของแต่ละเฟรม (ms) · คืน true = ช้าต่อเนื่อง ให้หยุดหิมะ
 * นับเป็นช่วงละ 1 วินาที ช่วงไหนไม่ช้า = เริ่มนับใหม่ · เฟรมห่างเกิน 1 วินาที (สลับแท็บ / กำลังโหลดหน้า) = ไม่นับ เริ่มใหม่
 */
export function snowGuard(): (gapMs: number) => boolean {
  let time = 0;
  let frames = 0;
  let slow = 0;
  return (gap) => {
    if (gap > 1000) {
      time = frames = slow = 0;
      return false;
    }
    time += gap;
    frames++;
    if (time < 1000) return false;
    slow = (frames * 1000) / time < SLOW_FPS ? slow + 1 : 0;
    time = frames = 0;
    return slow >= SLOW_SECONDS;
  };
}

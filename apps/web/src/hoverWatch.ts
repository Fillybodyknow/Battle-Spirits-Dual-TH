/**
 * แผงรายละเอียดการ์ดค้างทั้งที่เมาส์ไม่ได้ชี้การ์ดแล้ว (เจ้าของโปรเจกต์แจ้ง 2026-12-27)
 * การ์ดที่ชี้อยู่หายไปหรือย้ายที่ (ลงสนาม / ลงแทรช / พัดปิด) = เบราว์เซอร์ไม่ส่ง mouseleave ให้ element ที่ถูกถอด → hovered ไม่ถูกล้าง
 * ทุกจุดที่ onMouseEnter เรียก hover(id) ต้องใส่ data-hover={id} ด้วย: เมาส์ขยับแล้วไม่ได้อยู่บน element ของใบนั้น = ปิดให้เอง
 */
import { lastInputWasTouch } from './touch';
import { useGame } from './store';

/** ขยับไม่ถึงระยะนี้ = ยังไม่ปิด (การ์ดเพิ่งออกจากเวทีขณะกำลังอ่าน มือสั่นนิดเดียวแผงไม่หาย) */
const STALE_MOVE = 24;

export function installHoverWatch(): void {
  let from: { x: number; y: number; id: string } | null = null;
  window.addEventListener(
    'mousemove',
    (e) => {
      const id = useGame.getState().hovered;
      const at = e.target as Element | null;
      // ฉากคลุมจอที่มองทะลุได้ (รอกดจั่ว) จัดการการชี้เอง
      if (!id || lastInputWasTouch() || at?.closest?.(`[data-hover="${CSS.escape(id)}"],[data-see-through]`)) {
        from = null;
        return;
      }
      if (from?.id !== id) from = { x: e.clientX, y: e.clientY, id };
      if (Math.hypot(e.clientX - from.x, e.clientY - from.y) < STALE_MOVE) return;
      from = null;
      useGame.getState().hover(null);
    },
    true,
  );
}

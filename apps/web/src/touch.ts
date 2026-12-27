/**
 * การเล่นด้วยนิ้ว (มือถือ / iPad)
 *  - <html class="touch-ui"> เมื่ออุปกรณ์ใช้นิ้วเป็นหลัก (CSS: ไม่ซูมเมื่อแตะสองครั้ง, ไม่เลือกข้อความ, ไม่มีเมนูกดค้างของระบบ)
 *  - กดค้างการ์ด (สนาม / มือ / Brave) = เปิดรายละเอียดการ์ดค้างไว้ (แทนการเอาเมาส์ชี้) และไม่นับเป็นการแตะ
 *  - จำว่าการกดล่าสุดมาจากนิ้วหรือเมาส์ (แผงรายละเอียดไม่ตามการ "ชี้" ที่เบราว์เซอร์จำลองจากการแตะ)
 */
import { useEffect, useLayoutEffect, useState, type CSSProperties, type RefObject } from 'react';
import type { PlayerId } from '@bs/engine';
import { hiddenFrom, peekShown, useGame } from './store';

const LONG_PRESS_MS = 350;
/** นิ้วขยับเกินนี้ (พิกเซลบนจอจริง) = ไม่ใช่กดค้าง · เท่ากับระยะเริ่มลากการ์ด (TOUCH_DRAG_PX ใน DragGhost) */
const MOVE_TOLERANCE = 10;
/** พิกเซลบนจอจริง → พิกเซลของหน้าเว็บ (index.html ย่อกระดานด้วย viewport: ระหว่างดวลย่อ ~0.4–0.6 เท่า เดิม 10px ของหน้าเว็บเหลือแค่ ~5px บนจอ นิ้วสั่นนิดเดียวก็ยกเลิก) */
const screenPx = (px: number) => px / (window.visualViewport?.scale || 1);
const CARD_SELECTOR = '[data-field-card],[data-hand-card],[data-brave-card],[data-spell-card],[data-cast-slot],[data-pick-card],[data-reveal-card],[data-song-card],[data-burst-card]';

let lastWasTouch = false;
/** การกดล่าสุดมาจากนิ้ว (ไม่ใช่ hook: ใช้ในตัวจัดการ event) */
export const lastInputWasTouch = () => lastWasTouch;
const listeners = new Set<(touch: boolean) => void>();

/** การ์ดที่กดค้างเปิดดูอยู่ (ใช้นิ้ว) แยกจากการปักการ์ดด้วยการคลิกบนคอม */
let inspected: string | null = null;
const inspectListeners = new Set<(id: string | null) => void>();
export function setTouchInspected(id: string | null): void {
  inspected = id;
  inspectListeners.forEach((fn) => fn(id));
}
export function useTouchInspected(): string | null {
  const [id, setId] = useState(inspected);
  useEffect(() => {
    inspectListeners.add(setId);
    return () => void inspectListeners.delete(setId);
  }, []);
  return id;
}

/** การกดล่าสุดมาจากนิ้ว */
export function useLastInputTouch(): boolean {
  const [touch, setTouch] = useState(lastWasTouch);
  useEffect(() => {
    listeners.add(setTouch);
    return () => void listeners.delete(setTouch);
  }, []);
  return touch;
}

/** อุปกรณ์ใช้นิ้วเป็นหลัก (มือถือ / แท็บเล็ต) */
export const isCoarsePointer = () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

/** ถือแนวตั้งบนมือถือ (จอด้านสั้นน้อยกว่า 700) · tablet = นับแท็บเล็ต/iPad ด้วย (หน้าเล่นเกม: กระดานออกแบบแนวนอน แนวตั้งแล้วการ์ดในมือตกขอบล่าง) */
export function usePortraitPhone(tablet = false): boolean {
  const check = () =>
    isCoarsePointer() && window.matchMedia('(orientation: portrait)').matches && (tablet || Math.min(screen.width, screen.height) < 700);
  const [portrait, setPortrait] = useState(check);
  useEffect(() => {
    const update = () => setPortrait(check());
    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tablet]);
  return portrait;
}

/** การ์ดที่กดค้างเปิดดูได้ (การ์ดบนมือคู่แข่งที่คว่ำอยู่ = ไม่ได้) */
function inspectable(el: Element): string | null {
  // ช่อง Burst (ค่าของ attribute = ผู้เล่น): ดูได้เฉพาะเบิร์สที่มองเห็น (ของตัวเอง) · ของคู่แข่งคว่ำอยู่ = ดูไม่ได้
  const burstOf = el.getAttribute('data-burst-card');
  if (burstOf) {
    const st = useGame.getState();
    const p = burstOf as PlayerId;
    const b = st.state.players[p]?.burst;
    return b && !hiddenFrom(st, p) ? b : null;
  }
  const id =
    el.getAttribute('data-field-card') ?? el.getAttribute('data-hand-card') ?? el.getAttribute('data-brave-card') ?? el.getAttribute('data-spell-card') ?? el.getAttribute('data-cast-slot') ?? el.getAttribute('data-pick-card') ?? el.getAttribute('data-reveal-card') ?? el.getAttribute('data-song-card');
  if (!id) return null;
  const s = useGame.getState();
  const card = s.state.cards[id];
  if (!card) return null;
  // การ์ดในมือที่คว่ำอยู่ดูไม่ได้ ยกเว้นใบที่วางแสดงนอกมือ (ทั้งสองฝ่ายเห็น)
  if (s.state.players[card.owner].hand.includes(id) && hiddenFrom(s, card.owner) && !(s.state.shownCards ?? []).includes(id) && !peekShown(s, id)) return null;
  return id;
}

/** การ์ดที่อยู่ใต้ฉากคลุมจอ (ฉากที่ใส่ data-see-through เช่น รอกดจั่ว): ยังชี้/กดค้างอ่านการ์ดบนกระดานได้ */
export function cardUnder(x: number, y: number): string | null {
  for (const el of document.elementsFromPoint(x, y)) {
    if (el.closest('[data-see-through]')) continue;
    const card = el.closest(CARD_SELECTOR);
    return card ? inspectable(card) : null;
  }
  return null;
}

/**
 * ขนาดปุ่มบนจอสัมผัส (ผู้เล่นขอ + เจ้าของโปรเจกต์เห็นด้วย 2026-12-20): หน้าเกมถูกย่อทั้งหน้าให้พอดีจอ (มือถือ ~0.45 · iPad ~0.9)
 * ปุ่มขนาดคงที่จึงเหลือไม่กี่มิลลิเมตร → คูณกลับด้วยอัตราย่อจริงของเครื่องนั้น · คอม (เมาส์) = 1 ไม่เปลี่ยน
 * ตัวแปร CSS บน <html>: --tap (px ของหน้าเว็บที่เท่ากับ ~44px บนจอจริง) · --corner / --icon (ปุ่มมุมจอ) · กฎอยู่ใน index.css หัวข้อ "ปุ่มบนจอสัมผัส"
 */
let zoomNow = 1;
const zoomListeners = new Set<() => void>();
const clampN = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
function measureTouch(): void {
  const el = document.documentElement;
  if (!isCoarsePointer()) return;
  const vv = window.visualViewport;
  // ความกว้างจอจริง ÷ ความกว้างหน้าเว็บ (width × scale คงที่แม้ถ่างนิ้วซูม) · เครื่องที่ใช้ zoom สำรอง (index.html) innerWidth แปลงเป็นหน้าเว็บให้แล้ว
  const real = vv ? vv.width * vv.scale : window.innerWidth;
  const k = clampN(Math.min(real, Math.max(screen.width, screen.height)) / Math.max(1, window.innerWidth), 0.3, 1);
  el.style.setProperty('--tap', `${Math.round(clampN(44 / k, 46, 100))}px`);
  el.style.setProperty('--corner', `${Math.round(clampN(40 / k, 48, 88))}px`);
  el.style.setProperty('--icon', `${Math.round(clampN(33 / k, 42, 72))}px`);
  const z = Math.round(clampN(0.95 / k, 1.2, 2.1) * 100) / 100;
  if (z === zoomNow) return;
  zoomNow = z;
  zoomListeners.forEach((fn) => fn());
}
/** อัตราขยายเมนู/แผงตัวเลือกบนจอสัมผัส (คอม = 1) */
export function useTouchZoom(): number {
  const [z, setZ] = useState(zoomNow);
  useEffect(() => {
    const fn = () => setZ(zoomNow);
    fn();
    zoomListeners.add(fn);
    return () => void zoomListeners.delete(fn);
  }, []);
  return z;
}

/**
 * เมนูลอยที่เกาะการ์ด (มือ / เบรฟ / Flash บนสนาม): ขยายตาม useTouchZoom แล้วกันไม่ให้ล้นขอบจอทั้งสี่ด้าน
 * width = ความกว้างก่อนขยาย (px) · below = เมนูอยู่ใต้การ์ด
 */
export function useCardMenuStyle(ref: RefObject<HTMLElement | null>, rect: DOMRect | null, width: number, below: boolean, gap = 10): CSSProperties {
  const z = useTouchZoom();
  const [h, setH] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    // ความสูงเต็มของเนื้อหา (ไม่ใช่ความสูงหลังถูก maxHeight จำกัด): วัดหลังจำกัด = ค่าลดลง → เลิกจำกัด → สูงเกินอีก วนไม่จบ (React error #185 · ผู้เล่นรายงาน 86.15.2)
    const n = el ? (el.scrollHeight + el.offsetHeight - el.clientHeight) * z : 0;
    if (Math.abs(n - h) > 1) setH(n);
  });
  if (!rect) return {};
  const w = width * z;
  const left = clampN(rect.left + rect.width / 2 - w / 2, 8, Math.max(8, window.innerWidth - w - 8));
  const top = clampN(below ? rect.bottom + gap : rect.top - gap - h, 8, Math.max(8, window.innerHeight - h - 8));
  // ความยาวในกล่องที่มี zoom ถูกคูณ zoom: หารกลับ
  return { left: left / z, top: top / z, width, ...(h > window.innerHeight - 16 ? { maxHeight: (window.innerHeight - 16) / z, overflowY: 'auto' as const } : {}), ...(z !== 1 ? { zoom: z } : {}) };
}

/** ติดตั้งครั้งเดียวตอนเปิดแอป */
export function installTouch(): void {
  if (typeof window === 'undefined') return;
  if (isCoarsePointer()) document.documentElement.classList.add('touch-ui');
  measureTouch();
  window.addEventListener('resize', measureTouch);
  window.visualViewport?.addEventListener('resize', measureTouch);

  // เปิดแบบแอป (ติดตั้งแล้ว): ล็อกจอแนวนอน (Android รองรับ, iOS ไม่รองรับ = ใช้ป้ายให้หมุนจอแทน)
  const lockLandscape = () => {
    const standalone = window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
    const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    if (standalone && orientation?.lock) orientation.lock('landscape').catch(() => {});
  };
  lockLandscape();
  window.addEventListener('pointerdown', lockLandscape, { once: true });

  // Android เปิดในแท็บ Chrome / ทางลัดหน้าจอหลัก (ไม่ใช่แอปที่ติดตั้ง): แตะครั้งแรก = เต็มจอ + ล็อกแนวนอน
  // (Xiaomi บางรุ่นเปิดแอปที่ติดตั้งไม่ได้ ผู้เล่นใช้ทางลัดแทน แถบเบราว์เซอร์กินพื้นที่กระดาน) · ปัดออกจากเต็มจอได้ตามปกติ แตะอีกครั้ง = กลับเต็มจอ
  const android = /android/i.test(navigator.userAgent);
  const goFullscreen = () => {
    const standalone = window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
    if (!android || standalone || document.fullscreenElement || !document.documentElement.requestFullscreen) return;
    document.documentElement
      .requestFullscreen({ navigationUI: 'hide' })
      .then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> })?.lock?.('landscape').catch(() => {}))
      .catch(() => {});
  };
  if (android && isCoarsePointer()) window.addEventListener('pointerup', goFullscreen);

  let timer: ReturnType<typeof setTimeout> | null = null;
  let start: { x: number; y: number } | null = null;
  let suppressClick = false;
  const cancel = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    start = null;
  };

  window.addEventListener(
    'pointerdown',
    (e) => {
      const touch = e.pointerType === 'touch' || e.pointerType === 'pen';
      if (touch !== lastWasTouch) {
        lastWasTouch = touch;
        listeners.forEach((fn) => fn(touch));
      }
      cancel();
      suppressClick = false;
      if (!touch) return;
      const veil = (e.target as Element | null)?.closest('[data-see-through]');
      // แผงรายละเอียดเปิดอยู่: แตะฉากคลุมจอ = ปิดแผงอย่างเดียว ไม่นับเป็นการกดฉาก (เช่น จั่วการ์ด)
      if (veil && inspected) {
        suppressClick = true;
        setTouchInspected(null);
      }
      const el = (e.target as Element | null)?.closest(CARD_SELECTOR);
      const id = veil ? cardUnder(e.clientX, e.clientY) : el ? inspectable(el) : null;
      if (!id) return;
      start = { x: e.clientX, y: e.clientY };
      timer = setTimeout(() => {
        timer = null;
        setTouchInspected(id);
        suppressClick = true;
        navigator.vibrate?.(15);
      }, LONG_PRESS_MS);
    },
    { capture: true },
  );
  window.addEventListener(
    'pointermove',
    (e) => {
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > screenPx(MOVE_TOLERANCE)) cancel();
    },
    { capture: true },
  );
  window.addEventListener('pointerup', cancel, { capture: true });
  window.addEventListener('pointercancel', cancel, { capture: true });
  // กดค้างเปิดรายละเอียดแล้ว: ไม่นับเป็นการแตะ (ไม่เล่นการ์ด/ไม่เลือก)
  window.addEventListener(
    'click',
    (e) => {
      if (!suppressClick) return;
      suppressClick = false;
      e.preventDefault();
      e.stopPropagation();
    },
    { capture: true },
  );
  // เมนูกดค้างของระบบ (Android/iOS) บนกระดาน
  window.addEventListener('contextmenu', (e) => {
    if (lastWasTouch) e.preventDefault();
  });
}

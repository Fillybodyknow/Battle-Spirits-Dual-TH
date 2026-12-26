/**
 * ภาพระเบิดตอนเสียไลฟ์จากการโจมตี (ลูกระเบิด · วงแหวน · เส้นแสงรอบด้าน) วาดเก็บไว้ครั้งเดียวต่อชุดสี
 * เดิมเป็น CSS (conic-gradient + mask + box-shadow ใหญ่กว่า 1,000px ที่ขยายด้วย scale) = เบราว์เซอร์วาดใหม่ทั้งแผ่นตอนเริ่ม ภาพค้าง ~0.35 วิตรงจังหวะชน
 * → การ์ดจอแค่ขยายภาพที่วาดไว้แล้ว · เรียก warmBlast ก่อนถึงจังหวะชน
 */
import { useLayoutEffect, useRef, type CSSProperties } from 'react';

type Part = 'sphere' | 'ring' | 'rays';
const SIZE: Record<Part, number> = { sphere: 384, ring: 640, rays: 768 };

/** โทนระเบิด: ปกติ / ทอง (ซาจิตโต้) / ม่วง (แม็กนาไมเซอร์) */
export type BlastTone = 'normal' | 'gold' | 'violet';
type Stops = [number, string][];
const SPHERE: Stops = [[0, '#fff'], [0.16, '#fff'], [0.28, 'rgba(255,228,230,0.95)'], [0.44, 'rgba(251,113,133,0.85)'], [0.58, 'rgba(225,29,72,0.7)'], [0.68, 'rgba(136,19,55,0.35)'], [0.74, 'rgba(136,19,55,0)']];
/** ท่าปิดเกมเฉพาะใบ (ศรทอง): ระเบิดแบบปกติ แต่แกนเป็นแสงทอง */
const SPHERE_GOLD: Stops = [[0, '#fff'], [0.12, '#fffbeb'], [0.24, 'rgba(253,224,71,0.95)'], [0.36, 'rgba(251,146,60,0.88)'], [0.48, 'rgba(244,63,94,0.8)'], [0.59, 'rgba(225,29,72,0.65)'], [0.68, 'rgba(136,19,55,0.32)'], [0.74, 'rgba(136,19,55,0)']];

const SPHERE_VIOLET: Stops = [[0, '#fff'], [0.12, '#fffbeb'], [0.22, 'rgba(253,230,138,0.95)'], [0.33, 'rgba(232,121,249,0.88)'], [0.46, 'rgba(168,85,247,0.8)'], [0.58, 'rgba(109,40,217,0.62)'], [0.68, 'rgba(59,7,100,0.32)'], [0.74, 'rgba(59,7,100,0)']];
const SPHERES: Record<BlastTone, Stops> = { normal: SPHERE, gold: SPHERE_GOLD, violet: SPHERE_VIOLET };
/** เส้นแสงรอบด้าน: เส้นบางสว่าง / เส้นหนา */
const RAYS: Record<BlastTone, [string, string]> = {
  normal: ['rgba(254,226,226,0.95)', 'rgba(225,29,72,0.8)'],
  gold: ['rgba(254,243,199,0.95)', 'rgba(249,115,22,0.75)'],
  violet: ['rgba(254,243,199,0.95)', 'rgba(147,51,234,0.8)'],
};

/** รัศมีวงแหวนในภาพ (ที่เหลือ = เผื่อแสงฟุ้งรอบวง) */
const RING_R = 0.88;
/** ภาพวงแหวนใหญ่กว่าตัววงเท่าไร */
export const RING_SCALE = 1 / RING_R;

const cache = new Map<string, HTMLCanvasElement>();
function sprite(part: Part, tone: BlastTone): HTMLCanvasElement {
  const key = `${part}${part !== 'ring' ? `:${tone}` : ''}`;
  const had = cache.get(key);
  if (had) return had;
  const n = SIZE[part];
  const h = n / 2;
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const c = cv.getContext('2d')!;
  const radial = (stops: Stops, r: number) => {
    const g = c.createRadialGradient(h, h, 0, h, h, r);
    for (const [k, col] of stops) g.addColorStop(k, col);
    c.fillStyle = g;
    c.fillRect(0, 0, n, n);
  };
  if (part === 'sphere') {
    // radial-gradient(circle) ของ CSS วัดถึงมุมกล่อง (√2) แล้วตัดด้วย rounded-full
    c.beginPath();
    c.arc(h, h, h, 0, Math.PI * 2);
    c.clip();
    radial(SPHERES[tone], h * Math.SQRT2);
  } else if (part === 'ring') {
    // แสงฟุ้งแดงด้านนอก + ขาวด้านใน แล้วเส้นวงทับ
    const a = RING_R;
    radial([[0, 'rgba(255,255,255,0)'], [a - 0.07, 'rgba(255,255,255,0)'], [a - 0.012, 'rgba(255,255,255,0.32)'], [a - 0.01, 'rgba(244,63,94,0.55)'], [a + 0.03, 'rgba(244,63,94,0.2)'], [a + 0.075, 'rgba(244,63,94,0)'], [1, 'rgba(244,63,94,0)']], h);
    c.strokeStyle = 'rgba(244,63,94,0.9)';
    c.lineWidth = 0.012 * h;
    c.beginPath();
    c.arc(h, h, h * (a - 0.006), 0, Math.PI * 2);
    c.stroke();
  } else {
    const wedge = (a0: number, a1: number, col: string) => {
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(h, h);
      c.arc(h, h, h, ((a0 - 90) * Math.PI) / 180, ((a1 - 90) * Math.PI) / 180);
      c.closePath();
      c.fill();
    };
    for (let d = 0; d < 360; d += 13) {
      wedge(d, Math.min(360, d + 2.5), RAYS[tone][0]);
      if (d + 2.5 < 360) wedge(d + 2.5, Math.min(360, d + 6), RAYS[tone][1]);
    }
    // หน้ากากวงกลม: โปร่งตรงกลาง → ทึบ → จางออก
    c.globalCompositeOperation = 'destination-in';
    radial([[0, 'rgba(0,0,0,0)'], [0.12, 'rgba(0,0,0,0)'], [0.22, '#000'], [0.62, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0)']], h * Math.SQRT2);
  }
  cache.set(key, cv);
  return cv;
}

/** วาดภาพเก็บไว้ก่อนใช้ */
export function warmBlast(tone: BlastTone) {
  for (const p of ['sphere', 'ring', 'rays'] as const) sprite(p, tone);
}

/** แผ่นภาพระเบิด 1 ชิ้น (ขยาย/จางด้วย animation ใน style) */
export function BlastSprite({ part, tone = 'normal', style }: { part: Part; tone?: BlastTone; style: CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    cv.width = cv.height = SIZE[part];
    cv.getContext('2d')!.drawImage(sprite(part, tone), 0, 0);
  }, [part, tone]);
  return <canvas ref={ref} className="absolute max-w-none" style={{ willChange: 'transform, opacity', ...style }} />;
}

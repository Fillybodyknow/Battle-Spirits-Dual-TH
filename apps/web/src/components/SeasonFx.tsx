import { useEffect, useRef, useState } from 'react';
import { lightFx, useGfx } from '../gfx';
import { snowGuard } from '../season/snowGuard';

/**
 * ธีมเทศกาล (เจ้าของโปรเจกต์ 2026-12-24: ต้อนรับปีใหม่ · หิมะ + พื้นหลังฤดูหนาว)
 * เปิดตลอดจนกว่าเจ้าของโปรเจกต์สั่งปิด = เปลี่ยน SEASON เป็น null แล้วขึ้นเว็บ
 * ใช้กับหน้าเมนู (ไตเติล / หน้าหลัก / DUEL / SOLO / จัดเด็ค …) + ฉากเปิดการดวล + หน้าผลการดวล · กระดานระหว่างเล่นไม่เปลี่ยน
 * ของลอยทั้งหมด pointer-events: none (ไม่บังการกด) · canvas ไม่ใช้ shadowBlur (กฎประสิทธิภาพใน CLAUDE.md)
 */
export const SEASON: 'winter' | null = 'winter';
// พื้นหลังหน้าเมนู/ไตเติล = CSS ใต้คลาสนี้ (index.css "ธีมเทศกาล: ฤดูหนาว")
if (SEASON && typeof document !== 'undefined') document.documentElement.classList.add(`season-${SEASON}`);

const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** เครื่องนี้วาดไม่ทัน (snowGuard): ไม่มีหิมะอีกจนกว่าจะโหลดหน้าใหม่ */
let snowTooSlow = false;

/** หิมะตก · กราฟิกต่ำ (รวมอัตโนมัติที่ได้ต่ำ) / เครื่องวาดไม่ทัน = ไม่มีหิมะ เหลือพื้นหลังนิ่ง (เจ้าของโปรเจกต์ 2026-12-24) */
export function SnowLayer(props: { z?: number; /** คูณจำนวนเกล็ด */ density?: number }) {
  useGfx(); // เปลี่ยนคุณภาพกราฟิกในตั้งค่า = มีผลทันที
  const [slow, setSlow] = useState(snowTooSlow);
  if (!SEASON || slow || lightFx()) return null;
  return (
    <Snow
      {...props}
      onSlow={() => {
        snowTooSlow = true;
        setSlow(true);
      }}
    />
  );
}

/** ตัววาดหิมะ (canvas เต็มจอ · 30 เฟรม/วิ · ความละเอียดไม่เกิน 1x · พื้นหลังแท็บ = หยุด) */
function Snow({ z = 5, density = 1, onSlow }: { z?: number; density?: number; onSlow: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const slowRef = useRef(onSlow);
  slowRef.current = onSlow;
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const still = reducedMotion();
    let w = 0;
    let h = 0;
    type Flake = { x: number; y: number; r: number; vy: number; vx: number; ph: number; a: number };
    let flakes: Flake[] = [];
    const make = (top: boolean): Flake => {
      const r = Math.random() < 0.15 ? 2.2 + Math.random() * 1.8 : 0.8 + Math.random() * 1.6;
      return { x: Math.random() * w, y: top ? -10 - Math.random() * 40 : Math.random() * h, r, vy: 18 + r * 14 + Math.random() * 10, vx: -6 + Math.random() * 12, ph: Math.random() * Math.PI * 2, a: 0.45 + Math.random() * 0.5 };
    };
    const resize = () => {
      w = cv.clientWidth;
      h = cv.clientHeight;
      cv.width = Math.max(1, Math.round(w));
      cv.height = Math.max(1, Math.round(h));
      const n = Math.round(((w * h) / 16000) * density);
      flakes = Array.from({ length: Math.min(160, Math.max(12, n)) }, () => make(false));
      if (still) draw(0);
    };
    const draw = (dt: number) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#ffffff';
      for (const f of flakes) {
        if (dt) {
          f.ph += dt * 1.3;
          f.y += f.vy * dt;
          f.x += (f.vx + Math.sin(f.ph) * 10) * dt;
          if (f.y > h + 8 || f.x < -10 || f.x > w + 10) Object.assign(f, make(true));
        }
        ctx.globalAlpha = f.a;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(cv);
    if (still) return () => ro.disconnect();
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    const tooSlow = snowGuard();
    const tick = (now: number) => {
      if (tooSlow(now - last)) return slowRef.current();
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      acc += dt;
      if (acc < 1 / 30 || document.hidden) return;
      draw(acc);
      acc = 0;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [density]);
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 h-full w-full" style={{ zIndex: z }} />;
}

/** ไล่สีเย็นที่ขอบจอ (ภาพนิ่ง · ภูเขาหิมะ/พื้นหิมะอยู่ในพื้นหลัง index.css) */
export function SnowDrift({ z = 4 }: { z?: number }) {
  if (!SEASON) return null;
  return (
    <>
      <div aria-hidden className="pointer-events-none fixed inset-0" style={{ zIndex: z, background: 'radial-gradient(ellipse at 50% 40%, transparent 55%, rgba(125,211,252,0.10) 85%, rgba(186,230,253,0.18) 100%)' }} />
    </>
  );
}

/** ฉากหน้าเมนู: หิมะ + ไล่สีเย็นที่ขอบ (ไฟประดับ / ป้าย Happy New Year เอาออกแล้ว · เจ้าของโปรเจกต์ 2026-12-24) */
export function SeasonLayer() {
  if (!SEASON) return null;
  return (
    <>
      <SnowDrift z={4} />
      <SnowLayer z={5} />
    </>
  );
}

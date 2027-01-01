/**
 * เอฟเฟกต์ถูกทำให้ไร้ผล (เจ้าของโปรเจกต์กำหนดแบบ: เหมือนฉากเอฟเฟกต์ทำงานปกติ แต่แทนแสงวาบที่ขอบการ์ด
 * ด้วยแสงวาบภายในการ์ดเหมือนโดนไฟช็อต แล้วการ์ดกลายเป็นสีเทา · เล่นตำแหน่งเดียวกับตอนเอฟเฟกต์ทำงาน)
 *  - การ์ดบนสนามสูญเสียเอฟเฟกต์: fx `cardActivate` + `negated` (CardActivate ใน Fx.tsx ใช้ ShockOverlay แทนวงเรืองแสง)
 *  - เมจิค/เบิร์สไร้ผล: fx `negate` → NegateFxView ช็อตบนการ์ดที่เวที (ตำแหน่งเดียวกับตอนใช้) แล้วการ์ดเป็นสีเทา
 *  - NegatedTint / NegatedBadge: ป้ายค้างบนการ์ดที่ตอนนี้ไม่มีเอฟเฟกต์ (effectsNegated)
 * keyframes `neg-*` ใน index.css · เวลาใน NEGATE_MS (store.ts)
 */
import { setTimeout } from '../fxClock';
import { t } from '../i18n';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { effectsNegated } from '@bs/engine';
import { db, foilOf, useGame, type Fx, type Rect } from '../store';
import { flashScale } from '../gfx';
import { CardFace } from './CardFace';

const VIOLET = '#a855f7';

/** สุ่มแบบคงที่ (เลขเดิมได้ค่าเดิม) */
const rnd = (i: number) => {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/** สายฟ้าหยัก ๆ จากขอบการ์ดเข้าหากลาง (พิกัด 0–100) */
function bolt(seed: number): string {
  const side = Math.floor(rnd(seed) * 4);
  const p = (k: number) => 8 + rnd(seed + k) * 84;
  const [x0, y0] = side === 0 ? [p(1), 0] : side === 1 ? [100, p(1)] : side === 2 ? [p(1), 100] : [0, p(1)];
  const [x1, y1] = [30 + rnd(seed + 2) * 40, 30 + rnd(seed + 3) * 40];
  const n = 6;
  let d = `M${x0.toFixed(1)},${y0.toFixed(1)}`;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const j = i === n ? 0 : (rnd(seed * 3 + i) - 0.5) * 22;
    const x = x0 + (x1 - x0) * t + j;
    const y = y0 + (y1 - y0) * t + (rnd(seed * 5 + i) - 0.5) * 14;
    d += ` L${x.toFixed(1)},${y.toFixed(1)}`;
  }
  return d;
}

/**
 * ไฟช็อตภายในการ์ด: สายฟ้าแลบเป็นช่วง ๆ + แสงวาบภายในการ์ดกะพริบ (วางในกล่องขนาดการ์ด)
 * from / to = ช่วงเวลาที่ช็อต (ms นับจากต้นฉาก)
 */
export function ShockOverlay({ from, to, seed = 1 }: { from: number; to: number; seed?: number }) {
  const span = Math.max(200, to - from);
  const fl = flashScale();
  // ไฟช็อตเร็ว: สายฟ้า 14 เส้น แลบสั้น ๆ เส้นละ ~110ms ไล่กันถี่ ๆ ตลอดช่วง
  const BOLTS = 14;
  const zap = 110;
  const bolts = Array.from({ length: BOLTS }, (_, i) => ({ d: bolt(seed * 17 + i * 7), at: from + (i / BOLTS) * Math.max(0, span - zap), w: 1.6 + rnd(seed + i) * 1.6 }));
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-lg">
      {/* แสงวาบภายในการ์ด (กะพริบไม่สม่ำเสมอ) */}
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(circle at 50% 50%, rgba(255,255,255,${0.95 * fl}) 0%, rgba(255,255,255,${0.85 * fl}) 45%, rgba(233,213,255,${0.7 * fl}) 78%, rgba(167,139,250,${0.45 * fl}) 100%)`,
          opacity: 0,
          // กะพริบถี่: รูปแบบเดิมเล่นซ้ำ 3 รอบในช่วงเวลาเท่าเดิม
          animation: `neg-zap-flash ${Math.round(span / 3)}ms ${from}ms linear 3 both`,
        }}
      />
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" style={{ overflow: 'visible' }}>
        {bolts.map((b, i) => (
          <g key={i} style={{ opacity: 0, animation: `neg-zap ${zap}ms ${Math.round(b.at)}ms steps(1, end) both` }}>
            <path d={b.d} fill="none" stroke={VIOLET} strokeWidth={b.w * 3.2} strokeLinejoin="round" opacity="0.55" vectorEffect="non-scaling-stroke" />
            <path d={b.d} fill="none" stroke="#fff" strokeWidth={b.w} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </g>
        ))}
      </svg>
    </div>
  );
}

/** หาการ์ดเมจิค/เบิร์สบนเวที (ตำแหน่งเดียวกับตอนใช้) */
function locateSpell(cardId: string): { rect: Rect; el: HTMLElement } | null {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-spell-card="${cardId}"]`)) {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    if (r.width > 4 && r.height > 4 && cs.visibility !== 'hidden' && cs.opacity !== '0') return { rect: { x: r.left, y: r.top, w: r.width, h: r.height }, el };
  }
  return null;
}

/**
 * เมจิค/เบิร์สไร้ผล: ท่าเดียวกับเอฟเฟกต์ทำงาน (จอสลัว + การ์ดยกขึ้นที่เวที ตำแหน่งเดียวกับตอนใช้)
 * แต่ไฟช็อตภายในการ์ดแทนแสงที่ขอบ แล้วการ์ดเป็นสีเทา · การ์ดจริงที่เวทีเทาค้างจนลง Trash
 */
export function NegateFxView({ fx, onDone }: { fx: Extract<Fx, { kind: 'negate' }>; onDone: () => void }) {
  const cardNo = useGame((s) => s.state.cards[fx.cardId]?.cardNo);
  const [spot, setSpot] = useState<{ rect: Rect; el: HTMLElement } | null>(null);
  const cloneRef = useRef<HTMLDivElement>(null);
  const faceRef = useRef<HTMLDivElement>(null);
  const D = fx.duration;
  const GRAY = 'grayscale(1) brightness(0.82) contrast(1.05)';
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    timers.push(
      setTimeout(() => {
        const sp = locateSpell(fx.cardId);
        if (!sp) return onDone();
        setSpot(sp);
        // การ์ดจริงซ่อนระหว่างฉาก (ภาพที่ยกขึ้นแทน) · จบฉาก = โผล่กลับมาเป็นสีเทาค้างจนลง Trash
        sp.el.style.visibility = 'hidden';
        timers.push(
          setTimeout(() => {
            sp.el.style.filter = GRAY;
            sp.el.style.visibility = '';
            onDone();
          }, D),
        );
      }, fx.delay),
    );
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useLayoutEffect(() => {
    if (!spot) return;
    const timing = { duration: D, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards' } as const;
    const lift = -24;
    const k = 1.16;
    const a1 = cloneRef.current?.animate(
      [
        { transform: 'translateY(0) scale(1)' },
        { transform: `translateY(${lift}px) scale(${k})`, offset: LIFT_AT },
        { transform: `translateY(${lift}px) scale(${k * 1.02})`, offset: 0.5 },
        { transform: `translateY(${lift}px) scale(${k})`, offset: 0.82 },
        { transform: 'translateY(0) scale(1)' },
      ],
      timing,
    );
    const a2 = faceRef.current?.animate([{ filter: 'none' }, { filter: 'none', offset: GRAY_FROM }, { filter: GRAY, offset: 0.62 }, { filter: GRAY }], { ...timing, easing: 'linear' });
    return () => {
      a1?.cancel();
      a2?.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spot]);
  if (!spot || !cardNo) return null;
  const { rect } = spot;
  return (
    <>
      {/* ทั้งจอสลัว (เหมือนตอนเอฟเฟกต์ทำงาน) */}
      <div className="pointer-events-none fixed inset-0 z-[45] bg-slate-950/75" style={{ animation: `fx-spot ${D}ms ease-out both` }} />
      <div className="pointer-events-none fixed z-[47]" data-negate-fx={fx.cardId} style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}>
        <div ref={cloneRef} className="relative h-full w-full rounded-lg">
          <div ref={faceRef} className="h-full w-full overflow-hidden rounded-lg">
            <CardFace def={db.get(cardNo)} size={rect.w > 130 ? 'md' : 'sm'} foil={foilOf(fx.cardId)} />
          </div>
          <ShockOverlay from={D * SHOCK_FROM} to={D * SHOCK_TO} seed={fx.id} />
          <div
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-md border border-violet-300/70 bg-slate-950/90 px-2 py-0.5 text-[12px] font-black whitespace-nowrap text-violet-100 shadow"
            style={{ opacity: 0, animation: `neg-tag ${Math.round(D * 0.55)}ms ${Math.round(D * 0.45)}ms ease-out both` }}
          >
            {t('ไร้ผล')}
          </div>
        </div>
      </div>
    </>
  );
}

/** เวลาที่ช็อตในฉากเอฟเฟกต์ทำงาน (สัดส่วนของ duration): ตอนการ์ดยกขึ้นสุด → ก่อนวางกลับ */
export const SHOCK_FROM = 0.04;
/** การ์ดยกขึ้นสุด (เท่าฉากเอฟเฟกต์ทำงานปกติ) · เริ่มเป็นสีเทา */
export const LIFT_AT = 0.1;
export const GRAY_FROM = 0.28;
export const SHOCK_TO = 0.78;

/**
 * การ์ดนี้ตอนนี้ไม่มีเอฟเฟกต์ (ถูกทำให้สูญเสียเอฟเฟกต์ / ถูกปิดด้วยความสามารถถาวรของคู่แข่ง) → ป้ายค้าง
 * การ์ดที่ไม่มีข้อความเอฟเฟกต์เลยไม่แสดง · ระหว่างฉากไร้ผลของการ์ดนี้ยังเล่นอยู่ = ยังไม่แสดง (ให้ฉากเล่นก่อน)
 */
export function useNegated(cardId: string): boolean {
  return useGame((s) => {
    const card = s.state.cards[cardId];
    if (!card) return false;
    const def = db.get(card.cardNo);
    if (def.abilities.length === 0 && def.effects.length === 0) return false;
    if (s.fx.some((f) => f.kind === 'cardActivate' && f.negated && f.cardId === cardId)) return false;
    return effectsNegated(s.state, db, cardId);
  });
}

/** สีเทาทับหน้าการ์ด (อยู่ในกล่องที่หมุนตามการ์ด) */
export function NegatedTint() {
  return <div className="pointer-events-none absolute inset-0 z-[2] rounded-lg" style={{ backdropFilter: 'grayscale(1) brightness(0.8) contrast(1.05)', background: 'rgba(30,10,40,0.12)' }} />;
}

/** ป้าย "ไร้เอฟเฟกต์" บนการ์ด (ไม่หมุนตามการเสื่อมสภาพ) */
export function NegatedBadge({ flip, compact }: { flip?: boolean; compact?: boolean }) {
  return (
    <div
      data-arrow-avoid
      className={`pointer-events-none absolute left-1/2 z-[4] flex -translate-x-1/2 items-center gap-0.5 rounded-md border border-violet-300/70 bg-slate-950/90 font-black whitespace-nowrap text-violet-200 shadow-[0_0_8px_rgba(168,85,247,0.6)] ${
        compact ? 'px-1 py-px text-[9px]' : 'px-1.5 py-0.5 text-[10px]'
      } ${compact ? (flip ? 'top-1 rotate-180' : 'bottom-1') : flip ? 'top-8 rotate-180' : 'bottom-8'}`}
      title={t('การ์ดนี้ไม่มีเอฟเฟกต์ในตอนนี้')}
    >
      <svg width={compact ? 9 : 11} height={compact ? 9 : 11} viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <circle cx="6" cy="6" r="4.6" />
        <line x1="2.8" y1="9.2" x2="9.2" y2="2.8" />
      </svg>
      {t('ไร้เอฟเฟกต์')}
    </div>
  );
}

/**
 * หน้าจอบทเรียนบนกระดาน: ไฟส่องจุดที่ต้องกด + คอร์นำทาง (Guide: คอร์ลอยไปหาจุดนั้น มีมือแตะให้ดู) + กล่องข้อความสั้นเกาะใกล้จุด
 * ขั้นที่อธิบายอย่างเดียว = แตะตรงไหนก็ได้เพื่อไปต่อ · ขั้นที่ให้ทำ = กดได้เฉพาะจุดที่ส่องไฟ
 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { portalRoot } from '../portal';
import { createPortal } from 'react-dom';
import { useGame } from '../store';
import { IMG } from '../assets';
import { sfx } from '../sfx';
import { useTouchZoom } from '../touch';
import { BTN } from '../components/Modal';
import { LESSONS } from './lessons';
import { Rich } from './Rich';
import { SceneView } from './Scenes';
import { currentStep, endTutorial, nextStep, startTutorial, tutorialRun, useTutorial } from './tutorial';
import { t } from '../i18n';

type Box = { x: number; y: number; w: number; h: number };
const PAD = 8;

const boxOf = (el: Element): Box | null => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
};
const grow = (r: Box, n: number): Box => ({ x: r.x - n, y: r.y - n, w: r.w + n * 2, h: r.h + n * 2 });
const boxesOf = (selectors: string[]): Box[] => selectors.flatMap((q) => [...document.querySelectorAll(q)].map(boxOf).filter((r): r is Box => !!r).map((r) => grow(r, PAD)));
const near = (a: Box | null, b: Box | null) => a === b || (!!a && !!b && Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1 && Math.abs(a.w - b.w) < 1 && Math.abs(a.h - b.h) < 1);
const same = (a: Box[], b: Box[]) => a.length === b.length && a.every((r, i) => near(r, b[i]!));

/** จุดที่ต้องกดตอนนี้ (สิ่งที่เปิดตามมาทีหลังมาก่อน: แผงยืนยัน > เมนูการ์ด > สเต็ป > ปุ่มดาบ > การ์ด/ป้าย) */
const TAPS: { sel: string; hint: () => string }[] = [
  { sel: '[data-tutorial="play-panel"] [data-panel-actions] > button:last-child:not(:disabled)', hint: () => t('กดยืนยัน') },
  { sel: '[data-tutorial="hand-menu"] button:not(:disabled)', hint: () => t('เลือกคำสั่ง') },
  { sel: '[data-tutorial^="step-"]:not(:disabled)', hint: () => t('เลือกสเต็ป') },
  { sel: '[data-tutorial="attack-btn"]', hint: () => t('กดปุ่มดาบ') },
];
const HINTS: [string, () => string][] = [
  ['[data-hand-card]', () => t('แตะการ์ด')],
  ['[data-field-card]', () => t('แตะสปิริต')],
  ['[data-tutorial="turn-badge"]', () => t('แตะป้ายกลางจอ')],
  ['[data-draw-prompt]', () => t('แตะเพื่อจั่ว')],
  ['button', () => t('กดปุ่มนี้')],
];
type Tap = { box: Box; hint: string; x: number; y: number };
/** จุดที่นิ้วแตะ: ต้องอยู่ในจอและกดโดนของจริง (การ์ดในมือซ้อนกัน / โผล่จากขอบจอแค่บางส่วน) */
function tapPoint(el: Element, hint: string): Tap | null {
  const b = boxOf(el);
  if (!b) return null;
  const x = Math.max(0, b.x);
  const y = Math.max(0, b.y);
  const box = { x, y, w: Math.min(window.innerWidth, b.x + b.w) - x, h: Math.min(window.innerHeight, b.y + b.h) - y };
  if (box.w <= 0 || box.h <= 0) return null;
  // การ์ดในมือที่โผล่จากขอบล่าง: ชี้ค่อนบน ไม่ให้รูปมือตกขอบจอ
  const cut = b.y + b.h > window.innerHeight + 4;
  const spots = (cut ? [[0.5, 0.3], [0.3, 0.35], [0.2, 0.5]] : box.h < 90 ? [[0.5, 0.8], [0.5, 0.5]] : [[0.5, 0.6], [0.35, 0.5], [0.22, 0.4], [0.5, 0.3]]).map(([fx, fy]) => ({ x: box.x + box.w * fx!, y: box.y + box.h * fy! }));
  const hit = spots.find((p) => document.elementsFromPoint(p.x, p.y).find((e) => !e.closest('[data-tutorial-ui]')) && el.contains(document.elementsFromPoint(p.x, p.y).find((e) => !e.closest('[data-tutorial-ui]'))!));
  return { box, hint, ...(hit ?? spots[0]!) };
}
const inMenu = '[data-tutorial="hand-menu"] button';
function tapTarget(selectors: string[], menu?: string): Tap | null {
  const areas = selectors.flatMap((q) => [...document.querySelectorAll(q)]);
  for (const { sel, hint } of TAPS) {
    const el = [...document.querySelectorAll(sel)].find((x) => areas.some((a) => a.contains(x)) && boxOf(x) && (!menu || !x.matches(inMenu) || x.textContent!.includes(menu)));
    if (el) return tapPoint(el, hint());
  }
  const el = areas.find((x) => boxOf(x));
  if (!el) return null;
  return tapPoint(el, (HINTS.find(([q]) => el.matches(q))?.[1] ?? (() => t('แตะตรงนี้')))());
}

const BLOCKED = ['pointerdown', 'mousedown', 'mouseup', 'click', 'dblclick', 'touchstart', 'dragstart', 'contextmenu', 'keydown'] as const;
/** ขั้นเพิ่งขึ้น: ไม่นับการแตะค้างจากขั้นก่อนเป็น "ไปต่อ" */
const SKIP_GUARD_MS = 350;

/** ระหว่างบทเรียน: การกดที่ไม่ได้อยู่ในจุดที่ขั้นนั้นให้ทำ ถูกกันไว้ (capture ก่อนถึงตัวเกม) · ขั้นอธิบาย = แตะที่ไหนก็ไปต่อ */
function useInputLock(active: boolean, shownAt: { current: number }) {
  useEffect(() => {
    if (!active) return;
    const handler = (e: Event) => {
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest('[data-tutorial-ui]')) return;
      const tut = useTutorial.getState();
      const st = currentStep(tut);
      // เล่นอิสระ: กดได้ทุกที่ ยกเว้นปุ่มมุมซ้ายบน (หน้าหลัก/ตั้งค่า: ทำให้บทเรียนเพี้ยน)
      if (st?.free && tut.phase !== 'done') {
        if (!target?.closest('[data-tutorial-lock]')) return;
      } else if (e.type !== 'keydown' && tut.phase === 'show' && st?.expect && target) {
        const sels = [...(st.focus?.(tut.ids) ?? []), ...(st.allow?.(tut.ids) ?? [])];
        const option = target.closest(inMenu);
        const wrong = !!st.menu && !!option && !option.textContent!.includes(st.menu);
        if (!wrong && sels.some((q) => [...document.querySelectorAll(q)].some((el) => el.contains(target)))) return;
      }
      e.stopPropagation();
      e.preventDefault();
      const key = e instanceof KeyboardEvent && !e.repeat && (e.key === ' ' || e.key === 'Enter');
      if ((e.type === 'click' || key) && tut.phase === 'show' && st && !st.expect && !st.free && performance.now() - shownAt.current > SKIP_GUARD_MS) {
        sfx('click');
        nextStep();
      }
    };
    for (const type of BLOCKED) document.addEventListener(type, handler, true);
    return () => {
      for (const type of BLOCKED) document.removeEventListener(type, handler, true);
    };
  }, [active, shownAt]);
}

/** คอร์นำทาง: ลอยไปหาเป้า · tap = มือแตะให้ดู + วงคลื่น */
function Guide({ x, y, tap, k }: { x: number; y: number; tap: boolean; k: number }) {
  // ตอนชี้ให้แตะ: คอร์เล็กลงที่ปลายนิ้ว ไม่บังปุ่ม
  const orb = (tap ? 20 : 34) * k;
  return (
    <div data-tutorial-ui className="pointer-events-none fixed top-0 left-0 z-[82]" style={{ transform: `translate(${x}px, ${y}px)`, transition: 'transform 0.5s cubic-bezier(.3,.9,.3,1)' }}>
      {tap && <span className="tut-ripple absolute rounded-full border-[3px] border-amber-300" style={{ width: 64 * k, height: 64 * k, left: -32 * k, top: -32 * k }} />}
      <div className={tap ? 'tut-tap' : 'tut-float'}>
        <img src={IMG.core} alt="" draggable={false} className="absolute max-w-none drop-shadow-[0_0_10px_rgba(125,211,252,1)]" style={{ width: orb, height: orb, left: -orb / 2, top: -orb / 2 }} />
        {tap && (
          <svg viewBox="0 0 32 40" className="absolute max-w-none drop-shadow-[0_3px_5px_rgba(0,0,0,0.7)]" style={{ width: 40 * k, height: 50 * k, left: -13 * k, top: 2 * k }} aria-hidden>
            <path
              d="M10.5 3.2c1.7 0 3 1.3 3 3v10.3l1-.1c.9-.1 1.8.3 2.3 1 .6-.5 1.3-.7 2.1-.6.9.1 1.6.6 2 1.3.5-.3 1.1-.4 1.8-.3 1.6.3 2.7 1.7 2.6 3.3l-.4 6.2c-.3 5.3-4 9.5-9.4 9.5-3.8 0-6.3-1.7-8.2-4.7L2.6 25c-.9-1.4-.4-3.2 1-4 1.3-.7 2.8-.4 3.7.7l.3.3V6.2c0-1.7 1.3-3 2.9-3Z"
              fill="#fff"
              stroke="#0f172a"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </div>
    </div>
  );
}

/** กล่องข้อความ: วางข้างจุดที่ส่องไฟ (ล่าง / บน / ขวา / ซ้าย) ด้านที่ไม่ล้นจอและทับจุดอื่นน้อยที่สุด */
function placeBubble(size: { w: number; h: number }, target: Box | null, holes: Box[], top: number): { x: number; y: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (!target) return { x: (vw - size.w) / 2, y: Math.max(top, (vh - size.h) / 2) };
  const gap = 26;
  const cx = target.x + target.w / 2 - size.w / 2;
  const cy = target.y + target.h / 2 - size.h / 2;
  const clampX = (x: number) => Math.max(12, Math.min(vw - size.w - 12, x));
  const clampY = (y: number) => Math.max(top, Math.min(vh - size.h - 12, y));
  const spots = [
    { x: cx, y: target.y - gap - size.h },
    { x: target.x + target.w + gap, y: cy },
    { x: target.x - gap - size.w, y: cy },
    { x: cx, y: target.y + target.h + gap * 2.4 },
    // ปุ่มอยู่ในแผงใหญ่ (แผงเล่นการ์ด): วางนอกแผงทั้งแผง
    ...holes
      .filter((h) => h.x <= target.x && h.y <= target.y && h.x + h.w >= target.x + target.w && h.y + h.h >= target.y + target.h)
      .flatMap((h) => [
        { x: h.x + h.w + 12, y: cy },
        { x: h.x - 12 - size.w, y: cy },
        { x: cx, y: h.y - 12 - size.h },
      ]),
  ].map((p) => ({ x: clampX(p.x), y: clampY(p.y) }));
  const over = (r: Box, p: { x: number; y: number }) => Math.max(0, Math.min(r.x + r.w, p.x + size.w) - Math.max(r.x, p.x)) * Math.max(0, Math.min(r.y + r.h, p.y + size.h) - Math.max(r.y, p.y));
  // ทับปุ่มที่ต้องกด = แย่ที่สุด
  const cover = (p: { x: number; y: number }) => holes.reduce((n, h) => n + over(h, p), over(grow(target, 12), p) * 100);
  return spots.reduce((a, b) => (cover(b) < cover(a) - 1 ? b : a));
}

export function TutorialOverlay() {
  const tut = useTutorial();
  const state = useGame((s) => s.state);
  const st = currentStep(tut);
  const zoom = useTouchZoom();
  const k = zoom > 1 ? zoom * 0.85 : 1;
  const [holes, setHoles] = useState<Box[]>([]);
  const [tap, setTap] = useState<Tap | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const box = useRef<HTMLDivElement>(null);
  const shownAt = useRef(0);
  useInputLock(!!tut.lesson, shownAt);
  useLayoutEffect(() => {
    shownAt.current = performance.now();
  }, [tut.lesson, tut.step, tut.phase]);
  // ขึ้นขั้นใหม่: ปิดแผงรายละเอียดการ์ดที่ค้างจากขั้นก่อน
  useEffect(() => {
    if (tut.lesson) useGame.setState({ pinned: null, hovered: null });
  }, [tut.lesson, tut.step]);

  // ตำแหน่งจุดที่ส่องไฟ + ขนาดกล่อง: ตามทุกเฟรม (การ์ดขยับ / แผงเปิดตามมา)
  useEffect(() => {
    if (!tut.lesson) return;
    let raf = 0;
    const loop = () => {
      const tt = useTutorial.getState();
      const s = currentStep(tt);
      const on = tt.phase === 'show' && !s?.free && s?.focus;
      const sels = on ? [...s.focus!(tt.ids), ...(s.allow?.(tt.ids) ?? [])] : [];
      // หน้าต่างเลือกสเต็ปเปิดแล้ว: ไม่ส่องป้ายกลางจอที่อยู่ข้างหลัง
      const picking = !!document.querySelector('[data-tutorial^="step-"]');
      const next = boxesOf(picking ? sels.filter((q) => !q.includes('turn-badge')) : sels);
      setHoles((prev) => (same(prev, next) ? prev : next));
      const target = on && s.expect ? tapTarget(sels, s.menu) : null;
      setTap((prev) => (near(prev?.box ?? null, target?.box ?? null) && prev?.hint === target?.hint && prev?.x === target?.x ? prev : target));
      const el = box.current;
      if (el) setSize((prev) => (Math.abs(prev.w - el.offsetWidth) < 1 && Math.abs(prev.h - el.offsetHeight) < 1 ? prev : { w: el.offsetWidth, h: el.offsetHeight }));
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [tut.lesson]);

  if (!tut.lesson) return null;
  const lesson = tut.lesson;
  const idx = LESSONS.findIndex((l) => l.id === lesson.id);
  // บทเรียนของด่าน Story: ไม่มีบทถัดไป · ปุ่มหลัก = กลับไปที่ด่าน
  const story = idx < 0;
  const exit = tutorialRun().exit;
  const nextLesson = story ? undefined : LESSONS[idx + 1];
  const done = tut.phase === 'done';
  const free = !!st?.free && !done;
  const text = st ? (typeof st.text === 'function' ? st.text(state, tut.ids) : st.text) : '';
  // ทำแล้วรอผล: ซ่อนกล่อง ให้เห็นกระดานเต็มตา (ยกเว้นขั้นที่บอกให้ดู)
  const bubble = !done && !free && !!st && (tut.phase === 'show' || !st.expect);
  const watching = bubble && tut.phase === 'wait';
  const dim = tut.phase === 'show' && !free;
  const font = { fontSize: 16 * k } satisfies CSSProperties;

  const target = tap?.box ?? (st?.expect ? null : (holes[0] ?? null));
  const pos = watching ? { x: (window.innerWidth - size.w) / 2, y: 14 } : placeBubble(size, target, holes, 12);
  // คอร์นำทาง: จุดที่ต้องกด = ปลายนิ้วค่อนไปด้านล่างของเป้า · ชี้ให้ดู = มุมขวาบนของจุด · ไม่มีจุด = ขอบบนของกล่อง
  const guide = tap
    ? { x: tap.x, y: tap.y }
    : target
      ? { x: target.x + target.w - 4, y: target.y + 4 }
      : { x: pos.x + size.w / 2, y: pos.y };

  const main = `${BTN.primary} !rounded-[0.6em] !px-[1.6em] !py-[0.55em] !text-[1.05em]`;
  return createPortal(
    <>
      {/* จอมืด + ช่องส่องไฟ */}
      {(dim || done) && (
        <svg className="pointer-events-none fixed inset-0 z-[70] h-full w-full" style={{ animation: 'fx-fade-in 0.2s ease-out both' }}>
          <defs>
            <mask id="tutorial-holes">
              <rect width="100%" height="100%" fill="white" />
              {!done && holes.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} rx={12} fill="black" />)}
            </mask>
          </defs>
          <rect width="100%" height="100%" fill={done || (st?.scene && !holes.length) ? 'rgba(2,6,23,0.86)' : 'rgba(2,6,23,0.62)'} mask="url(#tutorial-holes)" />
          {!done && holes.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} rx={12} fill="none" stroke="#fcd34d" strokeWidth={3} style={{ animation: 'tutorial-pulse 1.4s ease-in-out infinite' }} />)}
        </svg>
      )}
      {/* ชื่อของแต่ละจุดที่ส่องไฟ */}
      {dim &&
        st?.labels?.map(
          (label, i) =>
            holes[i] && (
              <span key={label} className="pointer-events-none fixed z-[81] -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-300 px-[0.9em] py-[0.2em] font-black whitespace-nowrap text-slate-950 shadow-lg" style={{ ...font, left: holes[i].x + holes[i].w / 2, top: holes[i].y + holes[i].h / 2 }}>
                {label}
              </span>
            ),
        )}

      {/* แถบมุมซ้ายบน: บท + จุดความคืบหน้า + ออก (ทับปุ่มมุมจอที่กดไม่ได้ระหว่างเรียน · ไม่บังแผงเล่นการ์ดกลางจอ) */}
      {!done && (
        <div data-tutorial-ui data-tutorial-bar className="fixed top-2 left-2 z-[80] flex items-center gap-[0.8em] rounded-full bg-slate-950/90 py-[0.3em] pr-[0.35em] pl-[1em] text-white shadow-lg ring-1 ring-white/15" style={font}>
          <span className="text-[0.9em] font-black whitespace-nowrap">{lesson.title}</span>
          {free ? (
            <span className="text-[0.9em] font-bold whitespace-nowrap text-amber-200">
              <Rich text={text} />
            </span>
          ) : (
            <span className="flex items-center gap-[0.3em]">
              {lesson.steps.map((_, i) => (
                <span key={i} className={`h-[0.5em] rounded-full transition-[width,background-color] duration-300 ${i === tut.step ? 'w-[1.5em] bg-amber-300' : i < tut.step ? 'w-[0.5em] bg-amber-300/60' : 'w-[0.5em] bg-white/20'}`} />
              ))}
            </span>
          )}
          <button type="button" aria-label={t('ออกจากบทเรียน')} title={exit ? t('ออก ({label})', { label: exit.label }) : t('ออกจากบทเรียน')} className="flex h-[2em] w-[2em] items-center justify-center rounded-full bg-white/10 hover:bg-white/25" onClick={() => endTutorial()}>
            <svg viewBox="0 0 24 24" className="h-[1.1em] w-[1.1em]" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden>
              <path d="M6 6 18 18 M18 6 6 18" />
            </svg>
          </button>
        </div>
      )}

      {/* กล่องข้อความ */}
      {bubble && (
        <div
          ref={box}
          data-tutorial-ui
          data-tutorial-bubble
          role="status"
          onClick={() => !st.expect && !watching && performance.now() - shownAt.current > SKIP_GUARD_MS && (sfx('click'), nextStep())}
          className={`fixed top-0 left-0 z-[80] flex w-max flex-col items-center gap-[0.7em] rounded-[1em] bg-slate-900/95 text-center text-white shadow-[0_12px_40px_rgba(0,0,0,0.7)] ring-1 ring-white/20 ${st.expect || watching ? 'px-[1.1em] py-[0.8em]' : 'cursor-pointer px-[1.5em] pt-[1.2em] pb-[0.9em]'}`}
          style={{ ...font, maxWidth: `min(30em, 92vw)`, transform: `translate(${pos.x}px, ${pos.y}px)`, opacity: size.w ? 1 : 0, transition: 'opacity 0.2s' }}
        >
          {st.scene && (
            <div key={tut.step} className="py-[0.4em]">
              <SceneView scene={st.scene()} />
            </div>
          )}
          <p className={`leading-[1.55] font-bold text-balance whitespace-pre-line ${st.scene ? 'text-[1.25em]' : 'text-[1.1em]'}`}>
            <Rich text={text} />
          </p>
          {st.expect && tap && (
            <span key={tap.hint} className="tut-hint rounded-full bg-amber-300 px-[1em] text-[1em] leading-[1.9] font-black text-slate-950">{tap.hint}</span>
          )}
          {!st.expect && !watching && <span className="tut-blink text-[0.85em] font-bold text-amber-200">{t('แตะเพื่อไปต่อ')} ▸</span>}
        </div>
      )}
      {dim && !done && (tap || !st?.expect) && size.w > 0 && <Guide x={guide.x} y={guide.y} tap={!!tap} k={k} />}

      {/* จบบท */}
      {done && (
        <div data-tutorial-ui className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <div className="tut-pop flex w-[min(28em,92vw)] flex-col items-center gap-[1em] rounded-[1.2em] bg-slate-900/95 px-[1.6em] py-[1.6em] text-center text-white shadow-[0_12px_50px_rgba(0,0,0,0.8)] ring-1 ring-white/20" style={font}>
            <span className={`flex h-[4em] w-[4em] items-center justify-center rounded-full ${tut.failed ? 'bg-slate-600' : 'bg-amber-300 text-slate-950'}`}>
              <svg viewBox="0 0 24 24" className="h-[2.4em] w-[2.4em]" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path className="tut-draw" d={tut.failed ? 'M19 12a7 7 0 1 1-2.1-5 M17 3v4.5h-4.5' : 'M5 12.5 10 17.5 19.5 7'} pathLength={1} />
              </svg>
            </span>
            <div>
              <div className="text-[1.6em] leading-tight font-black">{tut.failed ? t('เกือบแล้ว!') : t('ผ่านแล้ว!')}</div>
              <div className="text-[0.95em] font-bold text-slate-300">{tut.failed ? t('ไลฟ์ของเราหมดก่อน ลองใหม่ได้เลย') : lesson.title}</div>
            </div>
            {!tut.failed && !!lesson.recap?.length && (
              <ul className="flex w-full flex-col gap-[0.45em]">
                {lesson.recap.map((r, i) => (
                  <li key={r} className="tut-rise rounded-[0.6em] bg-white/10 px-[0.9em] py-[0.45em] text-[1em] font-bold" style={{ animationDelay: `${250 + i * 130}ms` }}>
                    <Rich text={r} />
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap items-center justify-center gap-[0.7em]">
              <button type="button" className={`${BTN.secondary} !rounded-[0.6em] !px-[1.1em] !py-[0.55em] !text-[1em]`} onClick={() => (story && !tut.failed ? startTutorial(lesson.id, tutorialRun()) : endTutorial())}>
                {story && !tut.failed ? t('เล่นอีกครั้ง') : (exit?.label ?? t('กลับหน้าหลัก'))}
              </button>
              {tut.failed ? (
                <button type="button" className={main} onClick={() => startTutorial(lesson.id, tutorialRun())}>
                  {t('ลองอีกครั้ง ▸')}
                </button>
              ) : story && exit ? (
                <button type="button" className={main} onClick={() => endTutorial()}>
                  {exit.label} ▸
                </button>
              ) : nextLesson ? (
                <button type="button" className={main} onClick={() => startTutorial(nextLesson.id)}>
                  {nextLesson.title} ▸
                </button>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </>,
    portalRoot(),
  );
}

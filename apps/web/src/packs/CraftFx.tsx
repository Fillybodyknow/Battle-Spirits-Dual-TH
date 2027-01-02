/**
 * แอนิเมชันสร้าง / ย่อยการ์ด (เจ้าของโปรเจกต์ 2027-01-02: เล่นบนการ์ดในแผงแทนหน้าต่างเด้ง · ไม่บังและไม่ล็อกปุ่ม กดรัวได้)
 *  - สร้าง: Dust ลอยจากแถบ Dust เข้าหาการ์ด → การ์ดวาบ +1 → ได้ฟอย = การ์ดพลิกเป็นใบฟอย + ป้าย (รู้เมื่อเซิร์ฟเวอร์ตอบ)
 *  - ย่อย: การ์ดสลายจากล่างขึ้นบน → Dust ลอยเข้าแถบ Dust แล้วขึ้น +จำนวน
 *  - สร้างทีเดียวหลายใบ (เด็คที่ขาดการ์ด) = CraftParade แถวการ์ดกลางจอ หายเอง
 */
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { create } from 'zustand';
import { lightFx } from '../gfx';
import { t } from '../i18n';
import { portalRoot } from '../portal';
import { CardArt } from '../screens/shared';
import { sfx } from '../sfx';
import type { Finish, Level } from './economy';

/** สีละอองวิญญาณตามระดับ [เปลว, แกนสว่าง] (โทนเดียวกับป้ายระดับการ์ด) */
export const DUST_TONE: Record<Level, [string, string]> = {
  C: ['#94a3b8', '#f1f5f9'],
  U: ['#10b981', '#bbf7d0'],
  R: ['#0ea5e9', '#cdeefe'],
  M: ['#f59e0b', '#fef3c7'],
  X: ['#f43f5e', '#ffe0e4'],
  XX: ['#9333ea', '#f3e0ff'],
};
export const FLAME = 'M11.5 0C12 4 19 7 19 13.6 19 18.5 15 22 10 22S1 18.5 1 13.6C1 10 3.2 8 4 5c1.2 1 1.9 1.8 2.6 2.8C7 4.6 8.8 2 11.5 0Z';

/** Dust ถึงการ์ด = การ์ดวาบ */
const GATHER_MS = 520;
const CRAFT_MS = 1150;
const FOIL_MS = 2100;
const SCRAP_MS = 950;

type Made = { cardNo: string; finish: Finish };
interface Show {
  id: number;
  kind: 'craft' | 'scrap';
  cardNo: string;
  level: Level;
  /** ย่อย: แบบของใบที่ย่อย · สร้าง: แบบที่ได้ (null = ยังไม่รู้) */
  finish: Finish | null;
  n: number;
  gain: number;
}
const useShows = create<{ list: Show[]; /** การ์ดที่แผงกำลังแสดง */ stage: string | null; parade: { id: number; made: Made[] } | null }>(() => ({ list: [], stage: null, parade: null }));
let nextId = 1;
const end = (id: number) => useShows.setState((s) => ({ list: s.list.filter((x) => x.id !== id) }));
const begin = (x: Omit<Show, 'id'>): number => {
  const id = nextId++;
  // กดรัว = เหลือเฉพาะ 3 อันล่าสุด
  useShows.setState((s) => ({ list: [...s.list.slice(-2), { ...x, id }] }));
  return id;
};

export const isFoil = (m: Made): boolean => m.finish !== 'plain';
/** สร้าง 1 ใบ: เล่นทันทีตั้งแต่กด แล้วเผยฟอยเมื่อ job ตอบ (ทำไม่ได้ = หยุดฉาก แล้วโยนต่อ) */
export async function showCraft(cardNo: string, level: Level, job: Promise<{ made: Made[] }>): Promise<void> {
  const at = Date.now();
  const id = begin({ kind: 'craft', cardNo, level, finish: null, n: 1, gain: 0 });
  sfx('activate');
  let made: Made[];
  try {
    ({ made } = await job);
  } catch (e) {
    end(id);
    throw e;
  }
  const foil = made.find(isFoil);
  if (!foil) return void setTimeout(() => end(id), Math.max(0, at + CRAFT_MS - Date.now()));
  setTimeout(() => {
    // เปลี่ยนไปดูใบอื่นแล้ว / ฉากถูกใบใหม่แทน = บอกด้วยแถวการ์ดแทน
    const s = useShows.getState();
    if (s.stage !== cardNo || !s.list.some((x) => x.id === id)) {
      end(id);
      return showParade([foil]);
    }
    sfx('burst');
    useShows.setState({ list: s.list.map((x) => (x.id === id ? { ...x, finish: foil.finish } : x)) });
    setTimeout(() => end(id), FOIL_MS);
  }, Math.max(0, at + GATHER_MS + 180 - Date.now()));
}
export function showScrap(cardNo: string, level: Level, finish: Finish, n: number, gain: number): void {
  const id = begin({ kind: 'scrap', cardNo, level, finish, n, gain });
  sfx('fade');
  setTimeout(() => end(id), SCRAP_MS);
}
/** การ์ดที่ได้จากการสร้างทีเดียวหลายใบ (ฟอยขึ้นก่อน) */
export function showParade(made: readonly Made[]): void {
  if (!made.length) return;
  const id = nextId++;
  const rank = { rainbow: 0, white: 1, plain: 2 };
  sfx(made.some(isFoil) ? 'burst' : 'buff');
  useShows.setState({ parade: { id, made: [...made].sort((a, b) => rank[a.finish] - rank[b.finish]) } });
  setTimeout(() => useShows.getState().parade?.id === id && useShows.setState({ parade: null }), 2900);
}

/** ดวง Dust ของระดับนี้ที่อยู่บนสุดบนจอ (แถบหัวหน้าจัดเด็ค / หน้าต่าง Dust) */
const gemOf = (level: Level): Element | undefined => [...document.querySelectorAll(`[data-dust-gem="${level}"]`)].at(-1);
const center = (el: Element): [number, number] => {
  const r = el.getBoundingClientRect();
  return [r.left + r.width / 2, r.top + r.height / 2];
};
function floating(html: string, css: string): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText = `position:fixed;left:0;top:0;z-index:70;pointer-events:none;${css}`;
  el.innerHTML = html;
  portalRoot().append(el);
  return el;
}
/** ดวงวิญญาณลอยโค้งจากจุดหนึ่งไปอีกจุด (spread = กระจายรอบจุดเริ่ม) */
function flyWisps(level: Level, from: [number, number], to: [number, number], count: number, delay: number, spread: [number, number]): void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const [flame, core] = DUST_TONE[level];
  const n = lightFx() ? Math.ceil(count / 3) : count;
  for (let i = 0; i < n; i++) {
    const size = 11 + Math.random() * 9;
    const at = (x: number, y: number, s: number) => `translate3d(${x - size / 2}px, ${y - size / 2}px, 0) scale(${s})`;
    const [x, y] = [from[0] + (Math.random() - 0.5) * spread[0], from[1] + (Math.random() - 0.5) * spread[1]];
    const [dx, dy] = [to[0] - x, to[1] - y];
    const bend = (Math.random() - 0.5) * 0.7;
    const el = floating(`<svg viewBox="0 0 20 22" width="${size}" height="${size * 1.1}"><path fill="${flame}" d="${FLAME}"/><ellipse cx="10" cy="15" rx="4" ry="4.4" fill="${core}"/></svg>`, 'opacity:0;will-change:transform');
    el.animate(
      [
        { transform: at(x, y, 0.3), opacity: 0 },
        { transform: at(x + dx * 0.12 - dy * bend * 0.3, y + dy * 0.12 + dx * bend * 0.3, 1.15), opacity: 1, offset: 0.25 },
        { transform: at(x + dx * 0.6 - dy * bend * 0.32, y + dy * 0.6 + dx * bend * 0.32, 1), opacity: 1, offset: 0.7 },
        { transform: at(to[0], to[1], 0.45), opacity: 0.2 },
      ],
      { duration: 400 + Math.random() * 60, delay: delay + (i / n) * 130, easing: 'ease-in' },
    ).finished.then(() => el.remove(), () => el.remove());
  }
}
/** ดวง Dust เด้ง + ตัวเลขที่ได้ลอยขึ้นมา */
export function popDust(level: Level, gain: number, delay = 0): void {
  setTimeout(() => {
    const gem = gemOf(level);
    if (!gem) return;
    sfx('core');
    gem.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.6)', offset: 0.3 }, { transform: 'scale(1)' }], { duration: 380, easing: 'ease-out' });
    const [x, y] = center(gem);
    const el = floating(`+${gain.toLocaleString()}`, `font-weight:900;font-size:20px;white-space:nowrap;color:${DUST_TONE[level][1]};text-shadow:0 0 3px #000,0 2px 4px #000`);
    const at = (dy: number) => `translate3d(${x - 10}px, ${y + dy}px, 0)`;
    el.animate([{ transform: at(10), opacity: 0 }, { transform: at(20), opacity: 1, offset: 0.2 }, { transform: at(24), opacity: 1, offset: 0.7 }, { transform: at(30), opacity: 0 }], { duration: 1100, easing: 'ease-out' }).finished.then(
      () => el.remove(),
      () => el.remove(),
    );
  }, delay);
}

const foilText = (f: Finish): string => (f === 'rainbow' ? t('ฟอยรุ้ง') : t('ฟอยขาว'));
const FOIL_CHIP = 'rounded-full px-2.5 py-0.5 text-[13px] font-black whitespace-nowrap text-slate-900 shadow-lg';
const chipTone = (f: Finish) => (f === 'rainbow' ? 'bg-gradient-to-r from-fuchsia-300 via-amber-200 to-cyan-300' : 'bg-slate-100');

/** ชั้นแอนิเมชันบนภาพการ์ดในแผง (วางในกล่อง relative ที่มีภาพการ์ด) */
export function CraftStage({ cardNo }: { cardNo: string }) {
  const list = useShows((s) => s.list);
  useEffect(() => {
    useShows.setState({ stage: cardNo });
    return () => useShows.setState({ stage: null });
  }, [cardNo]);
  return list.filter((x) => x.cardNo === cardNo).map((x) => <StageShow key={x.id} show={x} />);
}
function StageShow({ show: x }: { show: Show }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [flame, core] = DUST_TONE[x.level];
  useEffect(() => {
    const box = ref.current?.getBoundingClientRect();
    const gem = gemOf(x.level);
    if (!box || !gem) return;
    const card = center(ref.current!);
    if (x.kind === 'craft') return flyWisps(x.level, center(gem), card, 12, 0, [16, 10]);
    flyWisps(x.level, card, center(gem), Math.min(20, 8 + x.n * 2), 140, [box.width * 0.9, box.height * 0.9]);
    popDust(x.level, x.gain, 640);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const foil = x.finish && x.finish !== 'plain' ? x.finish : null;
  return (
    <span ref={ref} data-craft-fx={x.kind} aria-hidden className="pointer-events-none absolute inset-0 z-10">
      {x.kind === 'scrap' ? (
        <>
          <span className="craft-plate absolute inset-0 rounded-xl bg-slate-950" />
          <span className="craft-dissolve absolute inset-0">
            <CardArt cardNo={x.cardNo} foil={foil} className="h-full w-full" />
          </span>
          <span className="craft-burnline absolute inset-0 overflow-hidden rounded-xl">
            <span className="absolute inset-x-0 bottom-0 h-3" style={{ background: `linear-gradient(to top, transparent, ${flame}, ${core})` }} />
          </span>
          <span className="craft-count absolute inset-x-0 top-1/3 text-center text-3xl font-black text-white [text-shadow:0_0_4px_#000,0_2px_6px_#000]">−{x.n}</span>
        </>
      ) : foil ? (
        <span className="craft-foil absolute inset-0">
          <CardArt cardNo={x.cardNo} foil={foil} className="h-full w-full" />
          <span className="craft-flash absolute inset-0 rounded-xl bg-white" style={{ animationDelay: '0s' }} />
          <span className="absolute inset-x-0 top-2 flex justify-center">
            <span className={`${FOIL_CHIP} ${chipTone(foil)}`}>{foilText(foil)}!</span>
          </span>
        </span>
      ) : (
        <>
          <span className="craft-flash absolute inset-0 rounded-xl" style={{ background: core }} />
          <span className="craft-ring absolute inset-0 rounded-xl border-4" style={{ borderColor: flame }} />
          <span className="craft-count craft-late absolute inset-x-0 top-1/3 text-center text-3xl font-black text-white [text-shadow:0_0_4px_#000,0_2px_6px_#000]">+1</span>
        </>
      )}
    </span>
  );
}

const PARADE_MAX = 8;
/** แถวการ์ดที่เพิ่งสร้าง: ลอยกลางจอแล้วหายเอง (ไม่บังการกด) */
export function CraftParade() {
  const p = useShows((s) => s.parade);
  if (!p) return null;
  const more = p.made.length - PARADE_MAX;
  return createPortal(
    <div key={p.id} data-craft-parade role="status" className="craft-parade pointer-events-none fixed inset-x-0 top-1/2 z-[70] -mt-32 flex h-64 items-center justify-center gap-3 bg-gradient-to-r from-transparent via-black/80 to-transparent">
      {p.made.slice(0, PARADE_MAX).map((m, i) => (
        <div key={i} className="craft-foil relative w-32" style={{ animationDelay: `${i * 60}ms` }}>
          <CardArt cardNo={m.cardNo} foil={m.finish === 'plain' ? null : m.finish} className="aspect-[0.686] w-full shadow-xl" />
          {isFoil(m) && (
            <span className="absolute inset-x-0 -top-3 flex justify-center">
              <span className={`${FOIL_CHIP} ${chipTone(m.finish)}`}>{foilText(m.finish)}!</span>
            </span>
          )}
        </div>
      ))}
      {more > 0 && <span className="text-3xl font-black text-white">+{more}</span>}
    </div>,
    portalRoot(),
  );
}

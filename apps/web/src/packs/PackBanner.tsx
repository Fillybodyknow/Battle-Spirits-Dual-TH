/** ภาพใหญ่ของชุด: 3 ช่องเฉียง ภาพลอยช้า ๆ + สลับทีละช่องจนครบทุกใบ (X-Rare ขึ้นไป) · แถวการ์ด X ขึ้นไปครบทุกใบ */
import { useEffect, useRef, useState } from 'react';
import { cardArt, cardThumb } from '../assets';
import { lightFx } from '../gfx';
import { t } from '../i18n';
import { cardName } from '../i18n/cards';
import { db } from '../store';
import { packRarity, type PackPool, type PackRarity } from './packLogic';

/** เวลาระหว่างการสลับแต่ละช่อง */
const SWAP_MS = 2600;
const src = (no: string) => cardArt(no) ?? cardThumb(no);

/** การ์ดที่โชว์ของชุด: XX แล้ว X ครบทุกใบ · ชุดที่ไม่มี X = ระดับถัดลงมา */
export function highCards(pool: PackPool): string[] {
  const top = [...pool.byRarity.XX, ...pool.byRarity.X];
  if (top.length) return top;
  return pool.byRarity.M.length ? [...pool.byRarity.M] : pool.byRarity.R.slice(0, 12);
}

type Slot = { no: string; prev?: string; n: number };

/** onCard = แตะภาพเพื่อดูการ์ด (ไม่ใส่ = ภาพอย่างเดียว ใช้ในปุ่มได้) */
export function PackBanner({ cards, onCard, className = '' }: { cards: string[]; onCard?: (cardNo: string) => void; className?: string }) {
  const [slots, setSlots] = useState<Slot[]>(() => cards.slice(0, 3).map((no) => ({ no, n: 0 })));
  const calm = lightFx();
  useEffect(() => {
    if (cards.length <= 3) return;
    let alive = true;
    let next = 3;
    let slot = 0;
    let busy = false;
    const timer = setInterval(() => {
      if (busy || document.hidden) return;
      const no = cards[next % cards.length]!;
      // โหลดภาพให้เสร็จก่อนค่อยสลับ (ไม่เห็นช่องว่าง)
      busy = true;
      const im = new Image();
      im.src = src(no) ?? '';
      void im
        .decode()
        .then(() => {
          if (!alive) return;
          const at = slot;
          setSlots((s) => s.map((x, i) => (i === at ? { no, prev: x.no, n: x.n + 1 } : x)));
        })
        .catch(() => {})
        .finally(() => {
          busy = false;
          next++;
          slot = (slot + 1) % 3;
        });
    }, SWAP_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [cards]);

  const n = slots.length;
  const w = 100 / n;
  const sk = n > 1 ? 7 : 0;
  const art = (no: string, i: number) => (
    <img src={src(no)} alt="" draggable={false} className={`absolute max-w-none object-cover ${calm ? '' : 'pk-drift'}`} style={{ left: `${i * w + w / 2}%`, transform: 'translateX(-50%)', top: '-26%', height: '235%', width: 'auto', minWidth: `${w + 16}%`, objectPosition: '50% 20%', animationDelay: `${-i * 3.7}s` }} />
  );
  return (
    <div data-pack-banner className={`relative overflow-hidden bg-black/40 ${className}`}>
      {slots.map((s, i) => {
        const x0 = i * w;
        const x1 = x0 + w;
        const last = i === n - 1;
        const def = db.find(s.no);
        const r = packRarity(def?.rarity);
        return (
          <div key={i} className={`absolute inset-0 ${onCard ? 'cursor-pointer' : ''}`} style={{ clipPath: `polygon(${i ? x0 + sk : 0}% 0, ${last ? 100 : x1 + sk}% 0, ${last ? 100 : x1 - sk}% 100%, ${i ? x0 - sk : 0}% 100%)` }} onClick={onCard && (() => onCard(s.no))} title={onCard && def ? cardName(def) : undefined}>
            {s.prev && <div className="absolute inset-0">{art(s.prev, i)}</div>}
            <div key={s.n} className={`absolute inset-0 ${s.prev ? (calm ? 'pk-fade' : i % 2 ? 'pk-rise' : 'pk-drop') : ''}`}>
              {art(s.no, i)}
              <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/75 to-transparent" />
              {def && (
                <div className="absolute bottom-2.5 flex items-center justify-center gap-1.5 text-sm font-bold text-white" style={{ left: `${(i ? x0 - sk : 0) + 1.5}%`, width: `${(last ? 100 : x1 - sk) - (i ? x0 - sk : 0) - 3}%`, textShadow: '0 1px 4px #000' }}>
                  {r && <span className={`shrink-0 rounded px-1 text-[10px] font-black ${BADGE[r]}`}>{r}</span>}
                  <span className="truncate">{cardName(def)}</span>
                </div>
              )}
              {s.prev && !calm && <div className="pk-flash pointer-events-none absolute inset-0 bg-white" />}
            </div>
          </div>
        );
      })}
      {/* เส้นคั่น: พิกัดเดียวกับรอยตัดภาพ · SVG ยืดตามกล่อง = ตรงกันทุกสัดส่วนจอ */}
      {n > 1 && (
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
          {slots.slice(1).map((_, i) => {
            const x = (i + 1) * w;
            return [9, 3].map((sw) => <line key={`${i}-${sw}`} x1={x + sk} y1={0} x2={x - sk} y2={100} stroke="white" strokeOpacity={sw === 9 ? 0.35 : 0.9} strokeWidth={sw} vectorEffect="non-scaling-stroke" />);
          })}
        </svg>
      )}
      {!calm && <div className="pk-sheen pointer-events-none absolute inset-y-0 left-0 w-1/4" />}
    </div>
  );
}

const BADGE: Record<PackRarity, string> = {
  C: 'bg-slate-600 text-slate-100',
  U: 'bg-emerald-700 text-emerald-50',
  R: 'bg-sky-600 text-white',
  M: 'bg-amber-500 text-amber-950',
  X: 'bg-gradient-to-r from-rose-500 via-amber-400 to-sky-400 text-slate-950',
  XX: 'bg-gradient-to-r from-fuchsia-500 via-yellow-300 to-cyan-400 text-slate-950',
};

/** แถวการ์ดระดับสูงครบทุกใบ: ล้อเมาส์ / ปัด / ปุ่มลูกศร */
export function HighRow({ cards, onCard, className = '' }: { cards: string[]; onCard: (cardNo: string) => void; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ l: false, r: false });
  const check = () => {
    const el = box.current;
    if (el) setEdge({ l: el.scrollLeft > 4, r: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  };
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, [cards]);
  const go = (d: number) => box.current?.scrollBy({ left: d * box.current.clientWidth * 0.8, behavior: 'smooth' });
  const arrow = (d: -1 | 1) => (
    <button className={`absolute inset-y-0 z-10 flex w-14 items-center justify-center font-black hover:brightness-110 ${d < 0 ? 'left-0 rounded-l-xl bg-gradient-to-r' : 'right-0 rounded-r-xl bg-gradient-to-l'} from-slate-950/95 to-transparent`} onClick={() => go(d)} title={d < 0 ? t('ใบก่อนหน้า') : t('ใบถัดไป')}>
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-lime-300 pb-1 text-2xl leading-none text-slate-900 shadow-lg">{d < 0 ? '‹' : '›'}</span>
    </button>
  );
  return (
    <div data-high-row className={`relative rounded-xl bg-black/30 ring-1 ring-white/10 ${className}`}>
      <div ref={box} className="h-full overflow-x-auto overflow-y-hidden p-3 [scrollbar-width:none]" onScroll={check} onWheel={(e) => { if (box.current && !e.deltaX) box.current.scrollLeft += e.deltaY; }}>
        <div className="mx-auto flex h-full w-max gap-3">
          {cards.map((no) => {
            const def = db.find(no);
            const r = packRarity(def?.rarity) ?? 'C';
            return (
              <button key={no} className="relative aspect-[63/88] h-full shrink-0 transition hover:-translate-y-1" onClick={() => onCard(no)} title={def ? cardName(def) : no}>
                <img src={cardThumb(no)} alt="" draggable={false} className="h-full w-full rounded object-cover" loading="lazy" />
                <span className={`absolute top-1 right-1 rounded px-1 text-[10px] font-black ${BADGE[r]}`}>{r}</span>
              </button>
            );
          })}
        </div>
      </div>
      {edge.l && arrow(-1)}
      {edge.r && arrow(1)}
    </div>
  );
}

import { t } from '../i18n';
import { cardName, familyName } from '../i18n/cards';
import type { CardDef, Foil, SymbolColor } from '@bs/cards';
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CARD_THUMB_W, IMG, cardArt, cardThumb, retryImage } from '../assets';
import { COLOR_BG, COLOR_BORDER, TYPE_LABEL } from '../format';

function Gems({ map, shape }: { map: CardDef['symbols']; shape: 'diamond' | 'dot' }) {
  const entries = Object.entries(map) as [SymbolColor, number][];
  return (
    <span className="flex items-center gap-0.5">
      {entries.flatMap(([color, n]) =>
        Array.from({ length: n }, (_, i) => (
          <span
            key={`${color}${i}`}
            className={`${shape === 'diamond' ? 'h-2.5 w-2.5 rotate-45 border border-black/30' : 'h-2.5 w-2.5 rounded-full border-2 border-white/90'} ${COLOR_BG[color]}`}
          />
        )),
      )}
    </span>
  );
}

const textOn = (c: SymbolColor) => (c === 'white' || c === 'yellow' ? 'text-slate-900' : 'text-white');

interface CardFaceProps {
  def: CardDef;
  /** เลเวลปัจจุบัน (บนสนาม) เพื่อไฮไลต์แถวเลเวล */
  level?: number;
  /** md = บนสนาม/มือ, sm = การ์ดเล็ก, xs = การ์ดจิ๋ว (มือฝ่ายตรงข้าม: ชี้เพื่อดูรายละเอียด) */
  size?: 'xs' | 'sm' | 'md';
  /** คอสต์ที่ต้องจ่ายจริงหลังลด (แสดงถ้าต่างจากคอสต์บนการ์ด) */
  payCost?: number;
  /** BS10 Bunshin: การ์ดจริงที่คว่ำอยู่ (เฉพาะฝั่งที่มองเห็น) = หน้าการ์ดจางสลับกับหลังการ์ด แบบเบิร์สที่เซ็ท */
  real?: CardDef;
  /** ใบนี้เป็นฟอย (CardInstance.foil) */
  foil?: Foil | undefined;
}

/**
 * ภาพการ์ดเต็มใบ (มีกรอบ/ข้อความในภาพแล้ว): แสดงภาพตรง ๆ แล้วซ้อนเฉพาะข้อมูลที่เปลี่ยนระหว่างเกม
 */
/**
 * ภาพการ์ดที่เลือกความละเอียดตามขนาดที่แสดงจริง: เล็กกว่าภาพย่อ (บนกระดาน/มือ/พัด) = ภาพย่อ, ใหญ่กว่า = ภาพเต็ม
 * (ขนาดจริงบนจอ = กรอบที่เห็น × ความละเอียดจอ × การย่อหน้าบนมือถือ) · สลับเป็นภาพเต็มแล้วไม่กลับ (กันภาพกระพริบ)
 */
function ArtImg({ def, art }: { def: CardDef; art: string }) {
  const thumb = cardThumb(def.cardNo) ?? art;
  const ref = useRef<HTMLImageElement>(null);
  const [full, setFull] = useState(thumb === art);
  useEffect(() => {
    const el = ref.current;
    if (!el || full) return;
    const check = () => {
      const w = el.getBoundingClientRect().width * (window.devicePixelRatio || 1) * (window.visualViewport?.scale ?? 1);
      if (w > CARD_THUMB_W * 1.05) setFull(true);
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [full]);
  // data-ng-img: NewGen วาดภาพนี้ในฉาก WebGL แทน (เฉพาะการ์ดบนแผ่นสนาม [data-mat])
  return <img ref={ref} data-ng-img src={full ? art : thumb} alt={cardName(def)} draggable={false} decoding="async" onError={retryImage} className="h-full w-full object-cover" />;
}

function CardArt({ def, art, level, payCost, foil, still }: { def: CardDef; art: string; level?: number; payCost?: number; foil?: Foil | undefined; /** ใบจิ๋ว (Log / รายการ): ฟอยไม่เคลื่อนไหว */ still?: boolean }) {
  const reduced = payCost !== undefined && payCost < def.cost;
  return (
    <div data-ng-face data-ng-foil={foil} className="relative h-full w-full overflow-hidden rounded-lg bg-black shadow-md">
      <ArtImg def={def} art={art} />
      {/* NewGen วาดฟอยในฉากแทน (newgen/foilShader.ts) ชั้นนี้ถูกซ่อน */}
      {foil && <div className={`gfoil gfoil-${foil}${still ? ' gfoil-still' : ''}`} />}
      {reduced && (
        <span
          className="absolute top-0.5 left-0.5 flex h-6 min-w-6 items-center justify-center gap-0.5 rounded-full bg-emerald-400 px-1 text-sm font-black text-slate-900 shadow"
          title={t('ลดคอสต์จาก {from} เหลือ {to}', { from: def.cost, to: payCost })}
        >
          {payCost}
          <span className="text-[9px] line-through opacity-60">{def.cost}</span>
        </span>
      )}
      {level !== undefined && level > 0 && def.levels.length > 1 && (
        <span className="absolute bottom-0.5 left-0.5 rounded bg-yellow-300 px-1.5 text-xs font-black text-slate-900 shadow">Lv{level}</span>
      )}
    </div>
  );
}

/**
 * หลังการ์ดที่จางลงเป็นจังหวะให้แอบเห็นหน้าการ์ดข้างใต้ (เบิร์สที่เซ็ท / สปิริตร่างแยก)
 * ทุกใบใช้นาฬิกากลางเดียวกัน (startTime = 0 ของ document.timeline) = จางพร้อมกันทุกใบ ไม่ว่าจะขึ้นจอตอนไหน (เจ้าของโปรเจกต์กำหนด)
 * หลังการ์ดเป็นหลัก แล้วจางลงครึ่งเดียว (ไม่หายหมด: กันเข้าใจผิดว่าการ์ดหงาย)
 */
export function PeekBack() {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el?.animate) return;
    const e = 'ease-in-out';
    const a = el.animate(
      [
        { opacity: 1, offset: 0, easing: e },
        { opacity: 1, offset: 0.5, easing: e },
        { opacity: 0.45, offset: 0.65, easing: e },
        { opacity: 0.45, offset: 0.85, easing: e },
        { opacity: 1, offset: 1 },
      ],
      { duration: 6000, iterations: Infinity },
    );
    a.startTime = 0;
    return () => a.cancel();
  }, []);
  return (
    <div ref={ref} className="pointer-events-none absolute inset-0">
      <CardBack />
    </div>
  );
}

/** หน้าการ์ด: ใช้ภาพการ์ดถ้ามี (assets/images/cards) ไม่งั้นแสดงแบบข้อความ */
function CardFaceImpl({ def, level, size = 'md', payCost, real, foil }: CardFaceProps) {
  // BS10 Bunshin: สปิริตร่างแยก = การ์ดคว่ำ + ป้าย "ร่างแยก"
  if (def.cardNo === 'SMP-BUNSHIN') {
    return (
      <div className="relative h-full w-full">
        {real ? (
          <>
            <CardFace def={real} size={size} foil={foil} />
            <PeekBack />
          </>
        ) : (
          <CardBack />
        )}
        <span className="absolute inset-x-0 bottom-1 mx-auto w-fit rounded bg-emerald-700/90 px-1.5 text-[10px] font-black text-white ring-1 ring-emerald-300/70">
          {t('ร่างแยก')}
        </span>
      </div>
    );
  }
  const art = cardArt(def.cardNo);
  if (art) return <CardArt def={def} art={art} level={level} payCost={payCost} foil={foil} still={size === 'xs'} />;
  if (size === 'xs') return <CardChip def={def} />;
  const main = def.colors[0] ?? 'white';
  const sm = size === 'sm';
  const reduced = payCost !== undefined && payCost < def.cost;
  return (
    <div className={`relative isolate flex h-full w-full flex-col overflow-hidden rounded-lg border-2 bg-slate-900 shadow-md ${COLOR_BORDER[main]}`}>
      <div className={`flex items-center gap-1 px-1.5 py-1 ${COLOR_BG[main]} ${textOn(main)}`}>
        <span
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-sm font-black ${reduced ? 'bg-emerald-400 text-slate-900' : 'bg-black/35 text-white'}`}
          title={reduced ? t('ลดคอสต์จาก {from} เหลือ {to}', { from: def.cost, to: payCost }) : t('คอสต์')}
        >
          {reduced ? payCost : def.cost}
        </span>
        {reduced && <span className="text-[10px] font-bold line-through opacity-75">{def.cost}</span>}
        <span className="ml-auto">
          <Gems map={def.reduction} shape="dot" />
        </span>
      </div>
      <div className={`line-clamp-2 shrink-0 px-1.5 pt-1 font-bold leading-snug text-white ${sm ? 'text-[11px]' : 'text-[13px]'}`}>{cardName(def)}</div>
      <div className="flex shrink-0 items-center justify-between px-1.5 text-[10px] text-slate-400">
        <span>{TYPE_LABEL[def.type]}</span>
        <span className="flex gap-0.5">
          {def.effects.length > 0 && <span className="rounded bg-slate-700 px-1 text-slate-200">✦{def.effects.length}</span>}
          {def.burst && <span className="rounded bg-orange-500 px-1 font-bold text-white">B</span>}
        </span>
      </div>
      {!sm && def.family.length > 0 &&<div className="shrink-0 truncate px-1.5 text-[10px] text-slate-500">{def.family.map((x) => familyName(x)).join(' · ')}</div>}
      <div className="mt-auto min-h-0 space-y-px overflow-hidden px-1 pb-1">
        {def.levels.map((lv) => (
          <div
            key={lv.level}
            className={`flex justify-between rounded px-1 ${sm ? 'text-[10px]' : 'text-[11px]'} ${
              lv.level === level ? 'bg-yellow-300 font-bold text-slate-900' : 'text-slate-300'
            }`}
          >
            <span>
              Lv{lv.level} <span className="opacity-70">●{lv.cores}</span>
            </span>
            {lv.bp !== undefined && <span>{lv.bp.toLocaleString()}</span>}
          </div>
        ))}
        <div className="flex justify-end pt-0.5">
          <Gems map={def.symbols} shape="diamond" />
        </div>
      </div>
    </div>
  );
}
/** memo: การ์ดบนสนาม render ใหม่บ่อย (สถานะแอนิเมชัน) แต่ภาพการ์ดเปลี่ยนเฉพาะเมื่อการ์ด/เลเวลเปลี่ยน */
export const CardFace = memo(CardFaceImpl);

/** การ์ดจิ๋ว: คอสต์ + ชื่อ */
function CardChip({ def }: { def: CardDef }) {
  const main = def.colors[0] ?? 'white';
  return (
    <div className={`flex h-full w-full flex-col overflow-hidden rounded-md border-2 bg-slate-900 ${COLOR_BORDER[main]}`}>
      <div className={`px-1 text-xs font-black ${COLOR_BG[main]} ${textOn(main)}`}>{def.cost}</div>
      <div className="line-clamp-3 px-1 pt-0.5 text-[10px] leading-tight font-semibold text-white">{cardName(def)}</div>
    </div>
  );
}

export function CardBack({ label }: { label?: string }) {
  return (
    <div data-ng-face className="relative h-full w-full overflow-hidden rounded-lg border border-black/50 shadow-md">
      <img data-ng-img src={IMG.cardBack} alt={t('หลังการ์ด')} draggable={false} className="h-full w-full object-cover" />
      {label && (
        <span className="absolute inset-x-0 bottom-1 mx-auto w-fit rounded bg-black/70 px-1.5 text-[10px] font-bold text-orange-300">{label}</span>
      )}
    </div>
  );
}

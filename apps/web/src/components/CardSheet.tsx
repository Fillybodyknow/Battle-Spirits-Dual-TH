import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { BAN_LABEL, BANLIST, deckName, rarityOf, type CardDef, type Foil } from '@bs/cards';
import { t } from '../i18n';
import { cardName, familyName } from '../i18n/cards';
import { cardArt, GEM_IMG, LEVEL_BADGE_IMG, REDUCE_IMG, retryImage } from '../assets';
import { CardFace } from './CardFace';
import { COLOR_LABEL, TYPE_LABEL } from '../format';
import { portalRoot } from '../portal';
import { FoilLayer } from '../screens/shared';
import { braveBps, CardEffectList } from './CardDetail';

/**
 * หน้าขยายการ์ด (เจ้าของโปรเจกต์ส่งภาพอ้างอิงแบบเว็บการ์ดทางการ 86.10.3): ซ้าย = ภาพการ์ดใบใหญ่ (แตะ = ภาพเต็มใบ) ·
 * ขวา = รหัส | ระดับ · ชื่อ · กล่อง ประเภท / สี / คอสต์ / ลดคอสต์ · เผ่า / เจ็ม · BP/คอร์ (แถบตามเลเวล) · เอฟเฟกต์
 * ใช้ทั้งหน้าจัดเด็ค/ดูเด็ค (CardDetail ปุ่ม "ขยาย") และในเกม (แผงรายละเอียดการ์ด / กดค้างบนจอสัมผัส)
 * level = เลเวลตอนนี้ของการ์ดบนสนาม (ไฮไลต์แถบ) · status = แถวสถานะในเกม · extra = กล่องเพิ่มท้ายสุด (เช่น ได้รับจากเบรฟ)
 */
export function CardSheet({ def, foil, level, status, extra, onClose }: { def: CardDef; /** ใบฟอย = ภาพมีประกายฟอยด้วย */ foil?: Foil | null; level?: number | null; status?: ReactNode; extra?: ReactNode; onClose: () => void }) {
  const [full, setFull] = useState(false);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [onClose]);
  const r = rarityOf(def.rarity);
  const ban = BANLIST.cards[deckName(def.name)];
  const reduce = Object.entries(def.reduction) as [string, number][];
  const gems = Object.entries(def.symbols) as [string, number][];
  const cond = (def.summonCondition as { text?: string } | undefined)?.text;
  return createPortal(
    <div
      data-card-sheet={def.cardNo}
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/85 p-5 backdrop-blur-[2px]"
      style={{ animation: 'fx-fade-in 0.12s ease-out both' }}
      onClick={onClose}
    >
      {full ? (
        <div className="flex flex-1 cursor-zoom-out items-center justify-center" onClick={(e) => (e.stopPropagation(), setFull(false))}>
          <div className="flex aspect-[63/88] h-[min(92vh,calc(92vw*88/63))] items-center justify-center">
            <SheetArt def={def} foil={foil} />
          </div>
        </div>
      ) : (
        // จัดกลางจอ (เจ้าของโปรเจกต์ขอ): ภาพ + แผงข้อมูลกว้างรวมไม่เกิน 1500px · แผงสูงตามเนื้อหา (ยาว = เลื่อนในแผง)
        <div className="flex h-full w-full max-w-[1500px] items-center justify-center">
          {/* แถวเดียว สูงเท่าภาพการ์ด: แผงข้อมูลเริ่มที่ขอบบนเดียวกับการ์ด (เจ้าของโปรเจกต์ขอ) ยาวเกิน = เลื่อนในแผง */}
          <div className="flex w-full items-stretch justify-center gap-6">
            <button
              type="button"
              data-card-sheet-art
              // ขนาดกรอบตามสัดส่วนการ์ด (63:88) ให้พอดีทั้งความสูงจอและไม่เกิน 45% ของความกว้าง = เห็นการ์ดเต็มใบเสมอ ไม่ถูกตัดขอบ
              className="relative flex aspect-[63/88] w-[min(45%,calc((var(--app-h,100vh)-2.5rem)*63/88))] shrink-0 cursor-zoom-in items-center justify-center self-center"
              onClick={(e) => (e.stopPropagation(), setFull(true))}
              title={t('ดูภาพการ์ดเต็มใบ')}
            >
              <SheetArt def={def} foil={foil} />
            </button>
            <div className="relative min-w-0 max-w-[900px] flex-1">
              <div className="absolute inset-0 overflow-y-auto pr-1 select-text" onClick={(e) => e.stopPropagation()}>
                <div className="flex flex-col gap-2.5">
                  {/* รหัส | ระดับ · ชื่อ */}
                  <div className="pt-1">
                    <div className="flex flex-wrap items-center gap-2 text-base font-black text-slate-300">
                      <span>{def.cardNo}</span>
                      {r && (
                        <>
                          <span className="text-slate-500">|</span>
                          <span>{r.code}</span>
                        </>
                      )}
                      {ban !== undefined && <span className="rounded bg-red-600 px-1.5 text-xs text-white">Banlist · {BAN_LABEL[ban]}</span>}
                    </div>
                    <h2 className="mt-1 text-4xl leading-tight font-black text-white">{cardName(def)}</h2>
                    {status && <div className="mt-1.5 text-base text-slate-300">{status}</div>}
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    <Box label={t('ประเภท')} center>
                      {TYPE_LABEL[def.type]}
                    </Box>
                    {/* เทสีเต็มช่อง · หลายสี = แบ่งช่องด้วยเส้นเฉียง (เจ้าของโปรเจกต์ขอ · ไม่ใช้ไอคอนเจ็ม: ซ้ำกับช่องลดคอสต์) */}
                    <Box label={t('สี')} center bodyStyle={colorFill(def.colors)}>
                      <span
                        className={`text-lg font-black ${def.colors.length > 1 ? 'rounded-md bg-black/60 px-2 py-0.5 text-base text-white' : def.colors.every((c) => c === 'white' || c === 'yellow') ? 'text-slate-900' : 'text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.9)]'}`}
                      >
                        {def.colors.map((c) => COLOR_LABEL[c]).join(' / ')}
                      </span>
                    </Box>
                    <Box label={t('คอสต์')} center>
                      {def.cost}
                    </Box>
                    <Box label={t('ลดคอสต์')} center>
                      {reduce.length === 0 ? (
                        '-'
                      ) : (
                        <span className="flex flex-wrap items-center gap-1">{reduce.flatMap(([c, n]) => Array.from({ length: n }, (_, i) => <SymbolIcon key={`${c}${i}`} color={c} />))}</span>
                      )}
                    </Box>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    <Box label={t('เผ่า')} className="col-span-3">
                      {def.family.length ? def.family.map((x) => familyName(x)).join(' / ') : '-'}
                    </Box>
                    <Box label={t('เจ็ม')}>
                      {gems.length === 0 ? (
                        '-'
                      ) : (
                        <span className="flex flex-wrap items-center gap-1">
                          {gems.flatMap(([c, n]) =>
                            Array.from({ length: n }, (_, i) =>
                              GEM_IMG[c] ? <img key={`${c}${i}`} src={GEM_IMG[c]} alt="" className="h-6 w-6 object-contain" draggable={false} /> : <SymbolIcon key={`${c}${i}`} color={c} />,
                            ),
                          )}
                        </span>
                      )}
                    </Box>
                  </div>
                  {cond && <Box label={t('เงื่อนไขอัญเชิญ')}>{familyName(cond)}</Box>}
                  {(def.levels.length > 0 || braveBps(def).length > 0) && (
                    <Box label="BP / Core">
                      <div className="grid grid-cols-4 gap-2">
                        {def.levels.map((l) => (
                          <LevelBadge key={l.level} level={l.level} cores={l.cores} bp={l.bp} active={level === l.level} />
                        ))}
                        {braveBps(def).map((b) => (
                          <BraveBpBadge key={b.label} label={b.label} bp={b.bp} />
                        ))}
                      </div>
                    </Box>
                  )}
                  <Box label={t('เอฟเฟกต์')} plain>
                    {/* ขยายทั้งกล่องเอฟเฟกต์ (ข้อความ + ป้ายเลเวล/จังหวะ) ตามสัดส่วนเดิม · เจ้าของโปรเจกต์ขอตัวหนังสือใหญ่ขึ้น */}
                    <div className="[&_p]:text-[16px]" style={{ zoom: 1.3 }}>
                      <CardEffectList def={def} wide />
                    </div>
                  </Box>
                  {extra}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      <button
        type="button"
        onClick={(e) => (e.stopPropagation(), onClose())}
        className="absolute top-3 right-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-800 text-xl text-slate-200 ring-2 ring-white/30 hover:bg-slate-700"
        title={t('แตะเพื่อปิด')}
      >
        ✕
      </button>
    </div>,
    portalRoot(),
  );
}

/** กล่องหัวข้อ + เนื้อหา แบบตารางข้อมูลการ์ด (หัวแถบเข้ม ตัวหนังสือเล็ก · เนื้อหาตัวหนา) */
function Box({
  label,
  children,
  className = '',
  plain,
  center,
  bodyStyle,
}: {
  label: string;
  /** พื้นของช่องเนื้อหา (ช่องสี = เทสี) */
  bodyStyle?: CSSProperties;
  children: ReactNode;
  className?: string;
  plain?: boolean;
  /** เนื้อหาอยู่กลางกล่อง (แถวบน ประเภท/สี/คอสต์/ลดคอสต์ · เจ้าของโปรเจกต์ขอ) */ center?: boolean;
}) {
  return (
    <div className={`flex flex-col overflow-hidden rounded-md bg-white/[0.06] ring-1 ring-white/10 ${className}`}>
      <div className="bg-white/[0.08] px-3 py-1.5 text-sm font-bold text-slate-300">{label}</div>
      <div className={`flex-1 px-3 py-2.5 ${plain ? '' : 'text-xl font-black text-white'} ${center ? 'flex items-center justify-center text-center [&>span]:justify-center' : ''}`} style={bodyStyle}>{children}</div>
    </div>
  );
}

/** สัญลักษณ์สี (ลดคอสต์ / สีของการ์ด) · ไม่มีภาพของสีนั้น = จุดสี */
function SymbolIcon({ color }: { color: string }) {
  const src = REDUCE_IMG[color] ?? GEM_IMG[color];
  return src ? <img src={src} alt="" className="h-7 w-7 object-contain" draggable={false} /> : <span className="inline-block h-6 w-6 rounded-full bg-slate-400" />;
}

/** แถบ BP/คอร์ ของเลเวล: ภาพแถบตามเลเวล (หกเหลี่ยมซ้าย = จำนวนคอร์ · ครึ่งขวา = BP) */
function LevelBadge({ level, cores, bp, active }: { level: number; cores: number; bp?: number; active: boolean }) {
  const img = LEVEL_BADGE_IMG[level];
  return (
    <div data-level-badge={level} className={`relative aspect-[290/60] w-full overflow-hidden rounded ${active ? 'ring-3 ring-yellow-300 shadow-[0_0_14px_rgba(253,224,71,0.6)]' : 'ring-1 ring-white/35'}`}>
      {img ? (
        <img src={img} alt="" className="absolute inset-0 h-full w-full" draggable={false} />
      ) : (
        <div className="absolute inset-0 flex items-center bg-slate-700 pl-14 text-sm font-black text-white">Lv{level}</div>
      )}
      {/* ครึ่ง BP: พื้นภาพเทาเข้มกลืนกับแผง = สว่างขึ้นนิดให้เห็นเป็นแถบเดียวกับป้ายเลเวล (เจ้าของโปรเจกต์ทัก) */}
      <span className="absolute top-0 right-0 bottom-0 left-[44.5%] bg-white/[0.10]" />
      {/* จำนวนคอร์ในหกเหลี่ยม (ตำแหน่งตามภาพ 290×60: x 10–48) */}
      <span className="absolute top-0 bottom-0 left-[3.4%] flex w-[13.2%] items-center justify-center text-base font-black text-slate-900">{cores}</span>
      <span className="absolute top-0 right-3 bottom-0 left-[46%] flex items-center justify-end text-xl font-black text-white">{bp !== undefined ? bp.toLocaleString() : '-'}</span>
    </div>
  );
}

/** ป้าย "รวมร่าง +BP" แบบ 【0 合体 / +5000】 บนการ์ดจริง: ขนาดเท่า LevelBadge · ครึ่งซ้ายแดง + หกเหลี่ยมคอร์ 0 (รวมร่างอยู่ไม่ต้องมีคอร์) */
function BraveBpBadge({ label, bp }: { label: string; bp: number }) {
  return (
    <div data-brave-bp className="relative aspect-[290/60] w-full overflow-hidden rounded bg-slate-700/60 ring-1 ring-white/35">
      <div className="absolute inset-y-0 left-0 flex w-[60%] items-center bg-[linear-gradient(100deg,#7f1d1d_0%,#dc2626_55%,#991b1b_100%)]" style={{ clipPath: 'polygon(0 0, 100% 0, 92% 100%, 0 100%)' }}>
        <span className="absolute top-[13%] bottom-[13%] left-[4.5%] flex w-[24%] items-center justify-center bg-white text-base font-black text-slate-900" style={{ clipPath: 'polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%)' }}>
          0
        </span>
        <span className="absolute inset-y-0 right-[9%] left-[31%] flex items-center justify-center text-sm font-black whitespace-nowrap text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.8)]">{label}</span>
      </div>
      <span className="absolute top-0 right-3 bottom-0 left-[58%] flex items-center justify-end text-xl font-black text-white">+{bp.toLocaleString()}</span>
    </div>
  );
}

/**
 * ภาพการ์ดในหน้าขยาย (ใช้ทั้งหน้ารายละเอียดและภาพเต็มใบ · ใบธรรมดา/ฟอย = กรอบเดียวกัน เจ้าของโปรเจกต์ทัก 2027-01-01)
 * กล่องตามสัดส่วนภาพจริง = เห็นทั้งใบ ไม่ถูกตัดขอบ และแสงฟอยไม่ล้นออกนอกภาพ · มุมโค้งตามสัดส่วนการ์ดจริง
 */
function SheetArt({ def, foil }: { def: CardDef; foil?: Foil | null }) {
  const art = cardArt(def.cardNo);
  const [ratio, setRatio] = useState(63 / 88);
  return (
    <span
      data-sheet-art
      className={`foil-large relative block overflow-hidden shadow-[0_10px_40px_rgba(0,0,0,0.8)] ${ratio < 63 / 88 ? 'h-full' : 'w-full'}`}
      style={{ aspectRatio: ratio, borderRadius: '4.6% / 3.3%' }}
    >
      {art ? (
        <img
          src={art}
          alt={cardName(def)}
          draggable={false}
          onError={retryImage}
          onLoad={(e) => e.currentTarget.naturalHeight && setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)}
          className="block h-full w-full"
        />
      ) : (
        <CardFace def={def} />
      )}
      {foil && <FoilLayer foil={foil} />}
    </span>
  );
}

/** สีพื้นของช่อง "สี" (โทนเข้มพอให้ตัวหนังสือขาวอ่านได้ · ขาว/เหลืองใช้ตัวหนังสือเข้ม) */
const FILL_HEX: Record<string, string> = { red: '#dc2626', purple: '#9333ea', green: '#16a34a', white: '#e2e8f0', yellow: '#eab308', blue: '#0ea5e9' };
/** เทสีเต็มช่อง · หลายสี = แถบเท่ากันคั่นด้วยเส้นเฉียง (ขอบคม + เส้นเข้มบาง ๆ ตรงรอยต่อ) */
function colorFill(colors: string[]): CSSProperties {
  const hex = colors.map((c) => FILL_HEX[c] ?? '#64748b');
  if (hex.length <= 1) return { background: hex[0] ?? 'transparent' };
  const step = 100 / hex.length;
  const stops = hex.flatMap((h, i) => {
    const a = i * step;
    const b = (i + 1) * step;
    const seam = i < hex.length - 1 ? [`${h} ${b - 0.4}%`, `rgba(0,0,0,0.55) ${b - 0.4}%`, `rgba(0,0,0,0.55) ${b + 0.4}%`] : [`${h} ${b}%`];
    return [`${h} ${i === 0 ? a : a + 0.4}%`, ...seam];
  });
  return { background: `linear-gradient(115deg, ${stops.join(', ')})` };
}

/** ชิ้นส่วน UI ของระบบซอง/คอลเลกชัน: กระเป๋า · สร้าง/ย่อยการ์ด · การ์ดที่ขาดของเด็ค · เหรียญหลังจบเกม */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { deckName, type DeckEntry } from '@bs/cards';
import { askConfirm, notice } from '../components/ConfirmDialog';
import { Icon } from '../components/Icon';
import { t } from '../i18n';
import { cardName } from '../i18n/cards';
import { portalRoot } from '../portal';
import { sfx } from '../sfx';
import { db } from '../store';
import { isCoarsePointer } from '../touch';
import { craftCards, dustCards, dustExtras, loadCollection, ownedOf, packsOn, upgradeDust, useCollection, useMissing } from './collection';
import { BACK, CRAFT, dustKey, extras, LEVELS, MAX_COPIES, nextLevel, noDust, ownedFinish, UPGRADE, type Finish, type Level } from './economy';
import { CraftParade, DUST_TONE, FLAME, popDust, showCraft, showParade, showScrap } from './CraftFx';
import { locked } from './locked';
import { sourceOf } from './source';

/** ละอองวิญญาณ: ดวงวิญญาณทรงเปลว + ตัวอักษรระดับ (letter = false: ไม่มีตัวอักษร) */
export function DustGem({ level, letter = true, className = 'h-[22px] w-5' }: { level: Level; letter?: boolean; className?: string }) {
  const [flame, core] = DUST_TONE[level];
  return (
    <svg viewBox="0 0 20 22" className={`inline-block shrink-0 ${className}`} aria-hidden={!letter}>
      <path fill={flame} d={FLAME} />
      <ellipse cx="10" cy={letter ? 14 : 15.5} rx={letter ? 7.2 : 3.6} ry={letter ? 6.4 : 3.8} fill={core} />
      {letter && (
        <text x="10" y="17.4" textAnchor="middle" fontSize={level.length > 1 ? 8 : 9.5} fontWeight="900" fill="#0f172a">
          {level}
        </text>
      )}
    </svg>
  );
}
/** เหรียญเอเทอร์นัล = เหรียญทองฝังคอร์หกเหลี่ยม · ตั๋วผนึก = ตั๋วปรุขอบมีผนึก */
export function Coin({ kind = 'coins', className = kind === 'coins' ? 'h-4 w-4' : 'h-4 w-[22px]' }: { kind?: 'coins' | 'tickets'; className?: string }) {
  return kind === 'coins' ? (
    <svg viewBox="0 0 20 20" className={`inline-block shrink-0 ${className}`} aria-hidden>
      <circle cx="10" cy="10" r="10" fill="#b45309" />
      <circle cx="10" cy="10" r="8.6" fill="#fcd34d" />
      <circle cx="10" cy="10" r="6.8" fill="#f59e0b" />
      <path d="M10 4.6 14.7 7.300v5.4L10 15.4 5.300 12.7V7.300Z" fill="#fffbeb" />
      <path d="M10 4.6 14.7 7.300 10 10 5.300 7.300Z" fill="#fde68a" />
    </svg>
  ) : (
    <svg viewBox="0 0 22 16" className={`inline-block shrink-0 ${className}`} aria-hidden>
      <path d="M1 1h20v4.5a2.5 2.5 0 0 0 0 5V15H1v-4.5a2.5 2.5 0 0 0 0-5Z" fill="#c026d3" />
      <path d="M15.5 2.5v11" stroke="#f5d0fe" strokeWidth="1.2" strokeDasharray="1.8 1.5" />
      <path d="M8 3.6 11.8 5.8v4.4L8 12.4 4.2 10.2V5.8Z" fill="#fae8ff" />
    </svg>
  );
}

/** เหรียญเอเทอร์นัล / ละอองวิญญาณ / ตั๋วผนึก ที่มี */
export function WalletBar({ className = '' }: { className?: string }) {
  const { wallet, error } = useCollection();
  const [dustOpen, setDustOpen] = useState(false);
  if (!packsOn) return null;
  if (!wallet)
    return error ? (
      <button type="button" className={`rounded-full bg-rose-950/80 px-4 py-1.5 text-sm font-bold text-rose-200 ring-1 ring-rose-400/50 ${className}`} onClick={() => void loadCollection()}>
        {error} · {t('ลองใหม่')}
      </button>
    ) : (
      <span className={`text-sm text-slate-400 ${className}`}>{t('กำลังโหลด…')}</span>
    );
  const item = (kind: 'coins' | 'tickets', label: string, full: string) => (
    <span className="flex items-center gap-1.5" title={full} aria-label={full}>
      <Coin kind={kind} />
      <b className="tabular-nums">{wallet[kind].toLocaleString()}</b>
      <span className="text-xs text-slate-400">{label}</span>
    </span>
  );
  return (
    <span data-wallet className={`flex items-center gap-4 rounded-full bg-black/60 px-4 py-1.5 text-sm text-white ring-1 ring-white/15 ${className}`}>
      {item('coins', 'Coin', 'Eternal Coin')}
      <button type="button" data-dust-open title={'Spirit Dust'} className="-my-1 flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 font-bold hover:bg-white/20" onClick={() => setDustOpen(true)}>
        <span className="flex -space-x-1">
          {LEVELS.map((l) => (
            <DustGem key={l} level={l} letter={false} className="h-4 w-3.5" />
          ))}
        </span>
        {'Dust'} ▾
      </button>
      {wallet.tickets > 0 && item('tickets', 'Ticket', t('Seal Ticket · 1 ใบเปิดได้ 1 ซอง'))}
      {dustOpen && <DustDialog onClose={() => setDustOpen(false)} />}
    </span>
  );
}

/** ผงทุกระดับ + อัปเกรดขึ้นระดับถัดไป */
export function DustDialog({ onClose }: { onClose: () => void }) {
  const dust = useCollection((s) => s.wallet?.dust);
  const cards = useCollection((s) => s.cards);
  if (!dust) return null;
  const extra = extras(cards);
  const extraN = extra.reduce((n, x) => n + x.n, 0);
  const gain = noDust();
  for (const x of extra) gain[levelOf(x.cardNo)] += x.n * BACK.plain;
  const scrapExtras = async () => {
    const got = LEVELS.filter((l) => gain[l]).map((l) => `${l} +${gain[l].toLocaleString()}`).join(' · ');
    if (!(await askConfirm(t('ย่อยใบธรรมดาที่เกิน {k} ใบ ทั้งหมด {n} ใบ ได้ Spirit Dust {got}? (ใบฟอยไม่ถูกย่อย)', { k: MAX_COPIES, n: extraN.toLocaleString(), got }), { confirm: t('ย่อย'), danger: true }))) return;
    sfx('fade');
    for (const l of LEVELS) if (gain[l]) popDust(l, gain[l]);
    dustExtras(extra, levelOf).catch(tell);
  };
  const up = async (from: Level, n: number, ask: boolean) => {
    const to = nextLevel(from)!;
    if (ask && !(await askConfirm(t('อัปเกรด Spirit Dust {from} {cost} เป็น Spirit Dust {to} {n}?', { from, cost: (n * UPGRADE).toLocaleString(), to, n: n.toLocaleString() }), { confirm: t('อัปเกรด') }))) return;
    sfx('activate');
    popDust(to, n);
    upgradeDust(from, n).catch(tell);
  };
  const btn = 'flex h-10 items-center justify-center gap-1.5 rounded-lg bg-cyan-400 px-3 text-sm font-black whitespace-nowrap text-slate-950 enabled:hover:bg-cyan-300 disabled:bg-white/10 disabled:text-slate-400';
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-6" onClick={onClose}>
      <div data-dust-dialog className="flex max-h-full w-full max-w-2xl flex-col gap-3 overflow-y-auto rounded-xl bg-slate-900 p-5 text-white ring-1 ring-white/20" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-3">
          <div className="flex-1">
            <h2 className="text-xl font-black">{t('Spirit Dust ของฉัน')}</h2>
            <p className="mt-1 text-sm leading-snug text-slate-300">{t('สร้างการ์ด 1 ใบใช้ Dust ระดับเดียวกัน {n} · Dust ระดับล่าง {k} อัปเกรดเป็นระดับถัดไปได้ 1', { n: CRAFT, k: UPGRADE })}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded bg-white/10 px-3 py-1.5 text-sm hover:bg-white/20">
            {t('ปิด')}
          </button>
        </div>
        {LEVELS.map((l) => {
          const to = nextLevel(l);
          const all = Math.floor(dust[l] / UPGRADE);
          const step = 100;
          return (
            <div key={l} data-dust={l} className="flex h-14 shrink-0 items-center gap-3 rounded-lg bg-white/5 px-3 ring-1 ring-white/10">
              <span data-dust-gem={l} className="flex">
                <DustGem level={l} className="h-10 w-9" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-lg leading-tight font-black tabular-nums">{dust[l].toLocaleString()}</div>
                <div className="text-xs text-slate-400">{t('สร้างได้ {n} ใบ', { n: Math.floor(dust[l] / CRAFT) })}</div>
              </div>
              {to && (
                <>
                  <button type="button" disabled={all < step} onClick={() => void up(l, step, false)} className={btn}>
                    {(step * UPGRADE).toLocaleString()} → {step} <DustGem level={to} />
                  </button>
                  <button type="button" disabled={all < 1} onClick={() => void up(l, all, true)} className={`${btn} min-w-32`}>
                    {t('ทั้งหมด')} → {all.toLocaleString()} <DustGem level={to} />
                  </button>
                </>
              )}
            </div>
          );
        })}
        <div className="flex shrink-0 items-center gap-3 border-t border-white/10 pt-3">
          <span className="flex-1 text-sm leading-snug text-slate-300">{extraN ? t('มีใบธรรมดาที่เกิน {k} ใบอยู่ {n} ใบ', { k: MAX_COPIES, n: extraN.toLocaleString() }) : t('ไม่มีใบธรรมดาที่เกิน {k} ใบ', { k: MAX_COPIES })}</span>
          <button type="button" data-scrap-extras disabled={!extraN} onClick={() => void scrapExtras()} className="h-10 rounded-lg bg-rose-700 px-4 text-sm font-black whitespace-nowrap enabled:hover:brightness-125 disabled:opacity-35">
            {t('ย่อยใบที่เกินทั้งหมด')}
          </button>
        </div>
      </div>
    </div>,
    portalRoot(),
  );
}

const levelOf = (cardNo: string): Level => dustKey(db.find(cardNo)?.rarity);
const finishText = (f: Finish): string => ({ plain: t('ใบธรรมดา'), white: t('ฟอยขาว'), rainbow: t('ฟอยรุ้ง') })[f];
const tell = (e: unknown) => void notice((e as Error).message);
/** การ์ดใบนี้ในคอลเลกชัน + สร้าง / ย่อย (หน้าจัดเด็ค · null = ไม่ได้ต่อระบบซอง) */
export function useOwn(cardNo: string, pick: Finish, setPick: (f: Finish) => void) {
  const { wallet, cards } = useCollection();
  if (!packsOn || !wallet) return null;
  const own = ownedOf(cards, cardNo);
  const level = levelOf(cardNo);
  return {
    own,
    level,
    pick,
    setPick,
    dust: wallet.dust[level],
    /** ย่อยได้อีกกี่ใบ (ของ Starter / Structure Deck ต้องเก็บไว้) */
    spare: Math.max(0, own[0] - locked(wallet.bought, cardNo)),
    craft: () => void showCraft(cardNo, level, craftCards([{ cardNo, n: 1 }], levelOf)).catch(tell),
    scrap: (n: number) => {
      showScrap(cardNo, level, pick, n, n * BACK[pick]);
      dustCards([{ cardNo, n, ...(pick === 'plain' ? {} : { foil: pick }) }], levelOf).catch(tell);
    },
  };
}
type Own = ReturnType<typeof useOwn>;

/** จำนวนที่มีแยกแบบ (แตะ = เลือกแบบที่จะใส่เด็ค / ย่อย) */
export function OwnCounts({ own: o }: { own: Own }) {
  if (!o) return null;
  return (
    <div data-own-panel className="mt-auto flex flex-col gap-1 text-xs">
      <div className="flex items-center justify-between text-slate-300">
        <span>
          {t('มีอยู่')} <b className={`text-sm ${o.own[0] ? 'text-lime-300' : 'text-rose-300'}`}>{o.own[0]}</b>
        </span>
        <span title={o.spare ? undefined : t('ย่อยไม่ได้: การ์ดจาก Starter Deck / Structure Deck ต้องเก็บไว้')}>
          {t('ย่อยได้')} <b className="text-sm text-white">{o.spare}</b>
        </span>
      </div>
      <div className="grid grid-cols-3 gap-1">
        {(['plain', 'white', 'rainbow'] as const).map((f) => {
          const n = ownedFinish(o.own, f);
          return (
            <button
              key={f}
              type="button"
              data-finish={f}
              disabled={!n && f !== 'plain'}
              title={finishText(f)}
              aria-pressed={o.pick === f}
              onClick={() => o.setPick(f)}
              className={`flex h-9 flex-col items-center justify-center rounded leading-none font-black disabled:opacity-35 ${f === 'plain' ? 'bg-slate-700 text-white' : f === 'white' ? 'bg-slate-200 text-slate-900' : 'bg-gradient-to-r from-fuchsia-300 via-amber-200 to-cyan-300 text-slate-900'} ${o.pick === f ? 'ring-2 ring-lime-300' : ''}`}
            >
              <span className="text-sm tabular-nums">{n}</span>
              <span className="text-[9px] font-bold">{{ plain: t('ธรรมดา'), white: t('ขาว'), rainbow: t('รุ้ง') }[f]}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** เลือกจำนวนที่จะย่อย (พิมพ์เองได้) แทนที่แถวปุ่มในแผงการ์ด ไม่เด้งหน้าต่าง (เจ้าของโปรเจกต์ 2027-01-02) · เห็น Dust ที่จะได้และใบที่เหลือก่อนกด */
function ScrapPicker({ own: o, max, onClose }: { own: NonNullable<Own>; max: number; onClose: () => void }) {
  const [text, setText] = useState('1');
  const n = Math.min(max, Math.max(0, Number(text) || 0));
  const left = o.own[0] - n;
  const set = (v: number) => setText(String(Math.min(max, Math.max(1, v))));
  const step = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white/10 text-2xl font-black enabled:hover:bg-white/20 disabled:opacity-35';
  return (
    <form
      data-scrap-picker
      className="pk-fade flex flex-col gap-2 text-white"
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
      onSubmit={(e) => {
        e.preventDefault();
        if (!n) return;
        onClose();
        o.scrap(n);
      }}
    >
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <b className="truncate">
          {t('ย่อยการ์ดกี่ใบ?')} · {finishText(o.pick)}
        </b>
        <span className={`shrink-0 ${left < MAX_COPIES ? 'font-bold text-amber-300' : 'text-slate-300'}`}>{t('เหลือการ์ดนี้ {n} ใบ', { n: left })}</span>
      </div>
      <div className="flex items-center gap-1.5">
        <button type="button" aria-label={t('ลดจำนวน')} disabled={n <= 1} onClick={() => set(n - 1)} className={step}>
          −
        </button>
        <input
          data-scrap-n
          aria-label={t('จำนวนที่จะย่อย')}
          inputMode="numeric"
          autoComplete="off"
          // จอสัมผัส: ไม่เปิดคีย์บอร์ดเองจนกว่าจะแตะช่อง
          autoFocus={!isCoarsePointer()}
          value={text}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, '').slice(0, 4);
            setText(v && Number(v) > max ? String(max) : v);
          }}
          onBlur={() => !n && setText('1')}
          className="h-11 min-w-0 flex-1 rounded-lg bg-black/50 text-center text-xl font-black tabular-nums ring-1 ring-white/25 outline-none focus:ring-2 focus:ring-lime-300"
        />
        <button type="button" aria-label={t('เพิ่มจำนวน')} disabled={n >= max} onClick={() => set(n + 1)} className={step}>
          +
        </button>
        <button type="button" data-scrap-max disabled={n >= max} onClick={() => set(max)} className="h-11 shrink-0 rounded-lg bg-white/10 px-2.5 text-xs font-black whitespace-nowrap enabled:hover:bg-white/20 disabled:opacity-35">
          {t('ทั้งหมด')} {max}
        </button>
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={onClose} className="h-12 w-24 shrink-0 rounded-lg bg-white/10 text-sm font-bold hover:bg-white/20">
          {t('ยกเลิก')}
        </button>
        <button type="submit" data-scrap-go disabled={!n} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-lg bg-rose-700 text-sm font-black whitespace-nowrap enabled:hover:brightness-125 disabled:opacity-35">
          {t('ย่อย {n} ใบ', { n })}
          <span className="flex items-center gap-1 tabular-nums">
            <DustGem level={o.level} className="h-4 w-[15px]" /> +{(n * BACK[o.pick]).toLocaleString()}
          </span>
        </button>
      </div>
    </form>
  );
}

/** ปุ่ม ย่อย / สร้าง ของการ์ดที่เลือก + ทางลัดไปซอง (หรือ Structure Deck) ที่มีการ์ดใบนี้ */
export function CraftButtons({ own: o, cardNo, onFind }: { own: Own; cardNo: string; onFind?: (cardNo: string) => void }) {
  const [asking, setAsking] = useState(false);
  if (!o) return null;
  const max = Math.min(o.spare, ownedFinish(o.own, o.pick));
  if (asking && max > 0) return <ScrapPicker own={o} max={max} onClose={() => setAsking(false)} />;
  const btn = 'flex h-12 flex-1 flex-col items-center justify-center rounded-lg text-sm leading-tight font-black whitespace-nowrap text-white transition enabled:hover:brightness-125 enabled:active:scale-95 disabled:opacity-35';
  return (
    <div className="flex gap-2">
      <button type="button" data-scrap={o.pick} disabled={!max} onClick={() => setAsking(true)} className={`${btn} bg-rose-700`}>
        {t('ย่อย')}
        <span className="flex items-center gap-1 tabular-nums">
          <DustGem level={o.level} className="h-4 w-[15px]" /> +{BACK[o.pick]}
        </span>
      </button>
      <button type="button" data-craft disabled={o.own[0] >= MAX_COPIES || o.dust < CRAFT} onClick={o.craft} className={`${btn} bg-cyan-700`}>
        {t('สร้าง')}
        <span className="flex items-center gap-1 tabular-nums">
          <DustGem level={o.level} className="h-4 w-[15px]" /> −{CRAFT}
        </span>
      </button>
      {onFind && <FindButton cardNo={cardNo} onFind={onFind} className={btn} />}
    </div>
  );
}

function FindButton({ cardNo, onFind, className }: { cardNo: string; onFind: (cardNo: string) => void; className: string }) {
  const src = sourceOf(cardNo);
  const to = src.kind === 'box' ? src.set : src.kind === 'deck' ? src.id : null;
  // ไม่มีหน้าซองให้ไป = กดแล้วบอกว่าหาได้ทางไหน
  const go = () =>
    to
      ? onFind(cardNo)
      : void notice(src.kind === 'any' ? t('การ์ดใบนี้ไม่มีซองของตัวเอง: ออกได้จากส่วน "ทุกชุด" ของทุกซอง หรือสร้างด้วย Spirit Dust') : t('การ์ดใบนี้ไม่มีในซอง: สร้างด้วย Spirit Dust ได้'));
  return (
    <button type="button" data-find={to ?? src.kind} onClick={go} title={to ? t('ไปหน้าร้านที่มีการ์ดใบนี้ ({to})', { to }) : undefined} className={`${className} ${to ? 'bg-violet-700' : 'bg-slate-700 text-slate-300'}`}>
      {src.kind === 'deck' ? t('หาในเด็ค') : to ? t('หาในซอง') : t('ไม่มีซอง')}
      <span className="tabular-nums">{to ? `${to} ›` : '?'}</span>
    </button>
  );
}

/** Spirit Dust ทุกระดับที่มี (หน้าจัดเด็ค) · แตะ = อัปเกรด */
export function DustBar({ className = '' }: { className?: string }) {
  const dust = useCollection((s) => s.wallet?.dust);
  const [open, setOpen] = useState(false);
  if (!packsOn) return null;
  if (!dust) return <WalletBar className={className} />;
  return (
    <>
      <button type="button" data-dust-open title={t('Spirit Dust ของฉัน')} onClick={() => setOpen(true)} className={`flex h-10 items-center gap-3 rounded-lg bg-black/55 px-3 text-sm font-bold text-white tabular-nums ring-1 ring-white/15 hover:bg-black/80 ${className}`}>
        {LEVELS.map((l) => (
          <span key={l} className="flex items-center gap-1">
            <span data-dust-gem={l} className="flex">
              <DustGem level={l} />
            </span>
            {dust[l].toLocaleString()}
          </span>
        ))}
      </button>
      {open && <DustDialog onClose={() => setOpen(false)} />}
    </>
  );
}

/** การ์ดที่ขาดของเด็ค + ปุ่มสร้างทั้งหมดด้วยละอองวิญญาณ (ไม่ขาด = ไม่แสดง) */
export function MissingCards(props: Parameters<typeof MissingBar>[0]) {
  return (
    <>
      <MissingBar {...props} />
      {/* อยู่นอกแถบ: สร้างครบแล้วแถบหายไป แต่การ์ดที่ได้ยังต้องแสดง */}
      <CraftParade />
    </>
  );
}
function MissingBar({ entries, note, className = '' }: { entries: readonly DeckEntry[]; note?: string; className?: string }) {
  const lack = useMissing(entries);
  const dust = useCollection((s) => s.wallet?.dust);
  const [dustOpen, setDustOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!lack.length || !dust) return null;
  const n = lack.reduce((a, x) => a + x.n, 0);
  const cost = noDust();
  for (const x of lack) cost[levelOf(x.cardNo)] += x.n * CRAFT;
  const used = LEVELS.filter((l) => cost[l]);
  const short = used.some((l) => dust[l] < cost[l]);
  const names = [...new Set(lack.map((x) => deckName(cardName(db.get(x.cardNo)))))];
  const craft = async () => {
    if (!(await askConfirm(t('สร้างการ์ดที่ขาด {n} ใบ ใช้ Spirit Dust {cost}?', { n, cost: used.map((l) => `${l} ${cost[l].toLocaleString()}`).join(' · ') }), { confirm: t('สร้าง') }))) return;
    setBusy(true);
    try {
      sfx('activate');
      showParade((await craftCards(lack, levelOf)).made);
    } catch (e) {
      void notice((e as Error).message);
    }
    setBusy(false);
  };
  return (
    <div data-missing className={`flex items-center gap-3 rounded-lg bg-[#33260c]/95 px-3 py-2 text-xs leading-snug text-amber-100 ring-1 ring-amber-400/40 ${className}`}>
      <span className="min-w-0 flex-1" title={names.join(', ')}>
        <b>{t('ยังไม่มีการ์ด {n} ใบในเด็คนี้', { n })}</b> · {names.slice(0, 2).join(', ')}
        {names.length > 2 && ` +${names.length - 2}`}
        {note && <span className="block text-amber-200/80">{note}</span>}
        <span className="mt-1 flex flex-wrap gap-x-2.5 gap-y-1">
          {used.map((l) => (
            <span key={l} className={`flex items-center gap-1 font-bold tabular-nums ${dust[l] < cost[l] ? 'text-rose-300' : 'text-white'}`}>
              <DustGem level={l} /> {dust[l].toLocaleString()}/{cost[l].toLocaleString()}
            </span>
          ))}
        </span>
      </span>
      <button type="button" disabled={busy} onClick={() => (short ? setDustOpen(true) : void craft())} className={`flex h-9 shrink-0 items-center rounded-lg px-3 font-black whitespace-nowrap disabled:opacity-40 ${short ? 'bg-white/15 text-white hover:bg-white/25' : 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'}`}>
        {short ? t('อัปเกรด Dust') : t('สร้างทั้งหมด')}
      </button>
      {dustOpen && <DustDialog onClose={() => setDustOpen(false)} />}
    </div>
  );
}

/** เหรียญที่ได้จากเกมนี้ (หน้าผลการดวล) */
export function CoinGain({ game }: { game: string }) {
  const gain = useCollection((s) => s.gain);
  if (!packsOn || gain?.game !== game) return null;
  return (
    <div data-coin-gain className="flex items-center gap-2 text-sm font-bold text-slate-200" style={{ animation: 'fx-slide-up 0.4s ease-out both' }}>
      <Coin className="h-6 w-6" />
      {gain.got > 0 ? <span className="text-xl font-black text-amber-300 tabular-nums">+{gain.got} {'Eternal Coin'}</span> : <span className="text-slate-400">{t('วันนี้ได้ Eternal Coin จากโหมดนี้ครบแล้ว')}</span>}
    </div>
  );
}

/** โหลดคอลเลกชันตอนเปิดหน้า */
export const useLoadCollection = () => useEffect(() => void loadCollection(), []);

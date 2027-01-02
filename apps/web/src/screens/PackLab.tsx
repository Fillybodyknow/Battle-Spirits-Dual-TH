/**
 * หน้าร้าน + เปิดซอง (screen 'packs') · สองโหมด:
 *  - มีเซิร์ฟเวอร์ใหม่ (packsOn) = ของจริง: เหรียญ/ซองฟรี/คอลเลกชัน สุ่มที่เซิร์ฟเวอร์ (packs/collection.ts)
 *  - ไม่มี = หน้าทดลองเดิม (screen 'packs' · เจ้าของโปรเจกต์ 2026-12-19: ใช้ทดสอบเท่านั้น · เห็นเฉพาะ dev server + ลิงก์ซ่อน `?packs=1`)
 * ไม่มีเหรียญ / คอลเลกชัน / ไม่บันทึกขึ้นบัญชี · ไม่กระทบเด็คและออนไลน์ · ผลอยู่แค่ในหน้านี้ (ปิดหน้า = หาย)
 * ลำดับ (เจ้าของโปรเจกต์ส่งภาพอ้างอิงลำดับฉาก 2026-12-19 · หน้าตาออกแบบเอง):
 *  หน้าร้าน PackShop (แท็บ แนะนำ / ซอง / Structure Deck) → หน้าชุด (แบนเนอร์การ์ดเด่น 3 ใบ · การ์ดเด่นของชุด · คำอธิบาย · อัตราออก / การ์ดในชุด · 1 ซอง / 10 ซอง · ลูกศรเปลี่ยนชุด)
 *  → หลายซอง = ซองลอยเป็นวงรอบแท่นผนึก (newgen/PackLineup3D: คอร์เหนือซองบอกระดับที่เห็น · ปัดหมุนวง · แตะซอง/ปุ่มปลดผนึก)
 *  → เปิดทีละซอง (newgen/PackOpen3D · ตัวนับ n/N · ข้าม) → สรุป (แยกหมวด ชุดที่เลือก / ทุกชุด)
 */
import { useMemo, useRef, useState } from 'react';
import { notice } from '../components/ConfirmDialog';
import { buyPacks, packsOn, useCollection } from '../packs/collection';
import { PACK_PRICE } from '../packs/economy';
import { PackResults } from '../packs/PackResults';
import { Coin, useLoadCollection, WalletBar } from '../packs/PackUi';
import { HIDDEN_SETS, type CardDef, type Foil } from '@bs/cards';
import { cardArt, cardThumb, cutinArt, IMG } from '../assets';
import { CardSheet } from '../components/CardSheet';
import { PackLineup3D } from '../components/newgen/PackLineup3D';
import { TIER_RANK } from '../components/newgen/packMesh';
import { PackOpen3D, type PackCard, type PackPhase } from '../components/newgen/PackOpen3D';
import { t } from '../i18n';
import { cardName } from '../i18n/cards';
import { ALL_SETS, buildPools, cryptoRand, DEFAULT_RATES, type MixedCard, openMixedPack, rateUp, xxLeft, PACK_RARITIES, type PackShow, planShows, type PackPool, packRarity, type PackRarity, type PackRates, type PityState, rarityRank, realOdds } from '../packs/packLogic';
import { db, useGame } from '../store';
import { sourceOf } from '../packs/source';
import { HighRow, highCards, PackBanner } from '../packs/PackBanner';
import { CardListDialog } from './Home';
import { newShopAt, PackShop } from './PackShop';

const COLOR_HEX: Record<string, [string, string]> = {
  red: ['#f05252', '#5b0a12'],
  purple: ['#b06cf5', '#2a0b4a'],
  green: ['#34d27a', '#06341b'],
  white: ['#dbe6f5', '#2b3a52'],
  yellow: ['#f7cf3a', '#4d3404'],
  blue: ['#46b8f5', '#062a4d'],
};
const ALL_COLORS: [string, string] = ['#9d6bff', '#160833'];

const RARITY_STYLE: Record<PackRarity, string> = {
  C: 'bg-slate-600 text-slate-100',
  U: 'bg-emerald-700 text-emerald-50',
  R: 'bg-sky-600 text-white',
  M: 'bg-amber-500 text-amber-950',
  X: 'bg-gradient-to-r from-rose-500 via-amber-400 to-sky-400 text-slate-950',
  XX: 'bg-gradient-to-r from-fuchsia-500 via-yellow-300 to-cyan-400 text-slate-950',
};
const RARITY_LABEL: Record<PackRarity, string> = { C: 'Common', U: 'Uncommon', R: 'Rare', M: 'Master Rare', X: 'X-Rare', XX: 'XX-Rare' };
const RANK: Record<PackRarity, number> = { C: 0, U: 1, R: 2, M: 3, X: 4, XX: 5 };

const HEX_CLIP = 'polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%)';
/** สีคอร์ตามระดับดีสุดของซอง (ธรรมดา / M / X ขึ้นไป) */
const CORE_FILL = ['linear-gradient(160deg,#bfdbfe,#3b82f6)', 'linear-gradient(160deg,#fef3c7,#f59e0b)', 'linear-gradient(135deg,#fb7185,#fbbf24 35%,#34d399 65%,#60a5fa)'];
type Opened = { set: string; cards: (MixedCard & { fresh?: boolean; })[]; /** บทลุ้นก่อนเปิด (ซ่อนระดับ / เสาพลัง / ฉากแทรก) */ show: PackShow; /** การ์ดเด่นของชุดในฉากแทรก */ cutNo?: string };
/** ธีม Cut-in ตามสีหลัก (เหมือน Fx.tsx CUTIN_THEME) · เผ่าดีว่า = idol */
const CUTIN_THEME: Partial<Record<string, string>> = { red: 'fire', blue: 'water', purple: 'dark', green: 'wind', white: 'ice', yellow: 'holy' };
const themeOf = (cardNo: string): string | undefined => {
  const d = db.find(cardNo);
  if (!d) return undefined;
  return d.family.includes('ดีว่า') ? 'idol' : CUTIN_THEME[d.colors[0] ?? ''];
};
type Stats = { packs: number; /** จำนวนช่องหายาก (2 ต่อซอง) */ tops: number; top: Record<PackRarity, number>; all: Record<PackRarity, number>; white: number; rainbow: number };
const zero = (): Record<PackRarity, number> => ({ C: 0, U: 0, R: 0, M: 0, X: 0, XX: 0 });
const newStats = (): Stats => ({ packs: 0, tops: 0, top: zero(), all: zero(), white: 0, rainbow: 0 });

function packColors(pool: PackPool): [string, string] {
  if (pool.set === ALL_SETS) return ALL_COLORS;
  const c = pool.cover ? db.find(pool.cover)?.colors[0] : undefined;
  return (c && COLOR_HEX[c]) || ALL_COLORS;
}

/** การ์ดเด่นของชุด (XX → X → M · กระจายทั่วรายการ) */
function featuredOf(pool: PackPool, n: number): string[] {
  const list = [...pool.byRarity.XX, ...pool.byRarity.X, ...pool.byRarity.M, ...pool.byRarity.R];
  if (list.length <= n) return list;
  return Array.from({ length: n }, (_, k) => list[Math.floor((k * list.length) / n)]!);
}

type View = 'home' | 'shop' | 'lineup' | 'open' | 'summary';

/** want / onExit: เปิดทับหน้าจัดเด็คเพื่อหาการ์ดใบนี้ (ไปหน้ากล่องหรือ Structure Deck ที่มีใบนั้นเลย · กลับ = ปิด เด็คที่จัดค้างอยู่ไม่หาย) */
export function PackLab({ want, onExit }: { want?: string; onExit?: () => void } = {}) {
  const setScreen = useGame((s) => s.setScreen);
  // ของจริง: เฉพาะการ์ดที่เปิดให้เล่นแล้ว (เซิร์ฟเวอร์ไม่มีชุดที่ซ่อน)
  const pools = useMemo(() => buildPools(packsOn ? db.all().filter((c) => !HIDDEN_SETS.includes(c.set ?? '')) : db.all()), []);
  useLoadCollection();
  const wallet = useCollection((s) => s.wallet);
  const owned = useCollection((s) => s.cards);
  const [busy, setBusy] = useState(false);
  const sold = packsOn ? pools.slice(1) : pools;
  const [wantSrc] = useState(() => (want ? sourceOf(want) : null));
  const wantDef = want ? db.find(want) : undefined;
  const [setId, setSetId] = useState(wantSrc?.kind === 'box' ? wantSrc.set : packsOn ? (pools.at(-1)?.set ?? ALL_SETS) : ALL_SETS);
  const poolIdx = Math.max(0, pools.findIndex((p) => p.set === setId));
  const pool = pools[poolIdx]!;
  const [rates, setRates] = useState<PackRates>(DEFAULT_RATES);
  const pity = useRef<PityState>({});
  const [stats, setStats] = useState<Stats>(newStats);
  const [view, setView] = useState<View>(wantSrc?.kind === 'box' ? 'shop' : 'home');
  const [shopAt] = useState(newShopAt);
  /** ซองที่เปิดในรอบนี้ + ลำดับที่จะเปิด (เลือกจากฉากเรียงซอง) */
  const [batch, setBatch] = useState<Opened[]>([]);
  const [order, setOrder] = useState<number[]>([]);
  const [step, setStep] = useState(0);
  const [serial, setSerial] = useState(0);
  const [lineupOpen, setLineupOpen] = useState(0);
  const [phase, setPhase] = useState<PackPhase>('pack');
  const [flipAll, setFlipAll] = useState(0);
  /** เก็บการ์ดเข้าสมุด (ฉากบินไปซ้าย) แล้วค่อยทำ afterCollect */
  const [collect, setCollect] = useState(0);
  const afterCollect = useRef<(() => void) | null>(null);
  const [banner, setBanner] = useState<{ rarity: PackRarity; name: string; key: number } | null>(null);
  const [sheet, setSheetState] = useState<{ def: CardDef; foil?: Foil } | null>(null);
  const setSheet = (def: CardDef | null, foil?: Foil) => setSheetState(def && { def, foil });
  const [drawer, setDrawer] = useState<'rates' | 'album' | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [noGl, setNoGl] = useState(false);
  /** การ์ดที่ได้ทั้งหมดในหน้านี้ (สมุดย่อ) */
  const [album, setAlbum] = useState<Map<string, { n: number; foil: number }>>(new Map());
  const collectThen = (fn: () => void) => {
    if (noGl) return fn();
    afterCollect.current = fn;
    setCollect((n) => n + 1);
  };

  const showsOf = (packs: readonly (readonly Pick<MixedCard, 'rarity' | 'src' | 'pity'>[])[]): Pick<Opened, 'show' | 'cutNo'>[] => {
    // dev: กำหนดบทเองเพื่อทดสอบ (window.__packShow · array = ซองละบท)
    const dev = import.meta.env.DEV ? (window as unknown as { __packShow?: Partial<PackShow> | Partial<PackShow>[] }).__packShow : undefined;
    const heroes = featuredOf(pool, 5);
    return planShows(packs, rates, cryptoRand).map((show, i) => ({ show: { ...show, ...(Array.isArray(dev) ? dev[i] : dev) }, cutNo: heroes[Math.floor(cryptoRand() * heroes.length)] }));
  };
  const play = (out: Opened[]) => {
    setBatch(out);
    setStep(0);
    setBanner(null);
    setPhase('show');
    if (noGl) return setView('summary');
    if (out.length > 1) {
      setOrder([]);
      setView('lineup');
    } else {
      setOrder([0]);
      setSerial((s) => s + 1);
      setView('open');
    }
  };
  /** ของจริง: เซิร์ฟเวอร์สุ่มและบันทึกก่อน แล้วค่อยเล่นฉาก */
  const buy = async (count: number) => {
    setBusy(true);
    try {
      const packs = await buyPacks(pool.set, count);
      const shows = showsOf(packs);
      play(packs.map((cards, i) => ({ set: pool.set, cards: cards.map(({ isNew, ...c }) => ({ ...c, ...(isNew ? { fresh: true } : {}) })), ...shows[i]! })));
    } catch (e) {
      void notice((e as Error).message);
    }
    setBusy(false);
  };
  const open = (count: number) => {
    if (packsOn) return void buy(count);
    const packs: Opened['cards'][] = [];
    const st = { ...stats, top: { ...stats.top }, all: { ...stats.all } };
    const alb = new Map(album);
    for (let i = 0; i < count; i++) {
      const cards: Opened['cards'] = openMixedPack(pool, pools[0]!, rates, cryptoRand, pity.current, (no) => alb.has(no));
      packs.push(cards);
      st.packs++;
      for (const c of cards) {
        st.all[c.rarity]++;
        if (c.slot === 'top') {
          st.top[c.rarity]++;
          st.tops++;
        }
        if (c.foil === 'white') st.white++;
        if (c.foil === 'rainbow') st.rainbow++;
        if (!alb.has(c.cardNo)) c.fresh = true;
        const a = alb.get(c.cardNo) ?? { n: 0, foil: 0 };
        alb.set(c.cardNo, { n: a.n + 1, foil: a.foil + (c.foil ? 1 : 0) });
      }
    }
    setStats(st);
    setAlbum(alb);
    const shows = showsOf(packs);
    play(packs.map((cards, i) => ({ set: pool.set, cards, ...shows[i]! })));
  };
  const pickFromLineup = (i: number) => {
    setOrder([i, ...batch.map((_, k) => k).filter((k) => k !== i)]);
    setStep(0);
    setSerial((s) => s + 1);
    setPhase('show');
    setView('open');
  };
  const nextPack = () => {
    setStep((s) => s + 1);
    setSerial((s) => s + 1);
    setPhase('show');
    setBanner(null);
  };
  const toShop = () => {
    setView('shop');
    setBatch([]);
    setOrder([]);
  };

  const cur = order[step] ?? -1;
  const opened = view === 'open' && cur >= 0 ? batch[cur] : undefined;
  const pc: PackCard[] = useMemo(
    () => (opened ? opened.cards.map((c) => ({ ...c, thumb: cardThumb(c.cardNo), art: cardArt(c.cardNo), theme: themeOf(c.cardNo), group: c.src === 'all' ? 1 : 0 })) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [serial],
  );
  const openedPool = pools.find((p) => p.set === (batch[0]?.set ?? pool.set)) ?? pool;
  const [c1, c2] = packColors(openedPool);
  const last = step >= batch.length - 1;
  const setLabel = (set: string) => (set === ALL_SETS ? t('ทุกชุดรวมกัน') : `${set} · ${t('ชุดที่เลือก')}`);
  const setTitle = (p: PackPool) => (p.set === ALL_SETS ? t('ทุกชุดรวมกัน') : p.set);
  const high = useMemo(() => highCards(pool), [pool]);
  const [shopC1] = packColors(pool);
  const pityLeft = rates.pity > 0 ? Math.max(1, rates.pity - ((packsOn ? wallet?.pity : pity.current)?.[pool.set] ?? 0)) : null;
  const xxLeftNow = xxLeft(pool, rates, packsOn ? wallet?.pity : pity.current);
  // การ์ดที่มี: ของจริง = ทั้งคอลเลกชัน · ทดลอง = ที่เปิดได้ในหน้านี้
  const shownAlbum: [string, { n: number; foil: number }][] = packsOn ? Object.entries(owned).map(([no, [n, w, r]]) => [no, { n, foil: w + r }]) : [...album.entries()];
  const soldIdx = Math.max(0, sold.findIndex((p) => p.set === pool.set));
  const price = (n: number) => {
    const free = Math.min(wallet?.tickets ?? 0, n);
    return { free, coins: (n - free) * PACK_PRICE };
  };
  const canBuy = (n: number) => !packsOn || (!!wallet && !busy && wallet.coins >= price(n).coins);
  const PriceTag = ({ n }: { n: number }) =>
    packsOn ? (
      <span className="flex items-center gap-1.5 text-sm font-bold">
        {price(n).free > 0 && t('Seal Ticket {n}', { n: price(n).free })}
        {price(n).coins > 0 && <><Coin /> {price(n).coins.toLocaleString()}</>}
      </span>
    ) : (
      <span className="text-sm font-bold">{t('{n} ใบ', { n: rates.size * 2 * n })}</span>
    );
  const inScene = view === 'lineup' || view === 'open';

  return (
    <div className="relative h-screen w-full min-w-[1000px] overflow-hidden bg-[#070a1c] text-slate-100">
      {/* ---------------------------------------------------------------- ร้านค้า (แท็บ) */}
      {view === 'home' && (
        <PackShop
          at={shopAt}
          pools={sold}
          packSize={rates.size * 2}
          onPickPool={(set) => {
            setSetId(set);
            setView('shop');
          }}
          onBack={onExit ?? (() => setScreen('home'))}
          openDeck={wantSrc?.kind === 'deck' ? wantSrc.id : undefined}
          onAlbum={() => setDrawer('album')}
          albumCount={shownAlbum.length}
          onSheet={(no) => setSheet(db.find(no) ?? null)}
        />
      )}

      {/* ---------------------------------------------------------------- หน้าชุด */}
      {view === 'shop' && (
        <div className="absolute inset-0 flex flex-col" style={{ background: `radial-gradient(ellipse at 30% 20%, ${shopC1}33, transparent 55%), linear-gradient(135deg, #0b1030 0%, #141a4a 45%, #0a0c24 100%)` }}>
          {/* ลายเส้นเฉียงจาง ๆ */}
          <div className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'repeating-linear-gradient(120deg, #fff 0 1px, transparent 1px 46px)' }} />
          <header className="relative z-10 flex items-center gap-3 border-b border-white/10 px-6 py-3">
            <button className="flex h-9 w-9 items-center justify-center rounded-full bg-lime-300 text-lg font-black text-slate-900 hover:bg-lime-200" onClick={onExit ?? (() => setView('home'))} title={onExit ? t('กลับไปจัดเด็ค') : t('กลับ')}>
              ‹
            </button>
            <div className="text-lg font-bold">
              {packsOn ? t('เปิดซอง') : t('ทดลองเปิดซอง')} <span className="mx-2 text-white/30">|</span>
              <span className="text-white/90">{setTitle(pool)}</span>
            </div>
            {!packsOn && <span className="rounded bg-amber-500/90 px-1.5 text-[10px] font-bold text-amber-950">{t('ทดสอบ')}</span>}
            <select className="ml-4 rounded bg-white/10 px-2 py-1 text-sm text-white" value={setId} onChange={(e) => setSetId(e.target.value)}>
              {sold.map((p) => (
                <option key={p.set} value={p.set} className="bg-slate-900">
                  {setTitle(p)} ({p.total})
                </option>
              ))}
            </select>
            <div className="ml-auto flex items-center gap-3">
              <WalletBar />
              <button className="rounded-lg bg-white/10 px-3 py-1.5 text-sm hover:bg-white/20" onClick={() => setDrawer('album')}>
                {packsOn ? t('การ์ดที่มี ({n})', { n: shownAlbum.length }) : t('การ์ดที่ได้ ({n})', { n: album.size })}
              </button>
            </div>
          </header>

          <div className="relative z-10 flex min-h-0 flex-1 items-stretch gap-6 px-24 py-5">
            {/* ลูกศรเปลี่ยนชุด */}
            <button className="absolute top-1/2 left-6 -translate-y-1/2 text-5xl font-black text-white/50 hover:text-white" onClick={() => setSetId(sold[(soldIdx - 1 + sold.length) % sold.length]!.set)} title={t('ชุดก่อนหน้า')}>
              ‹
            </button>
            <button className="absolute top-1/2 right-6 -translate-y-1/2 text-5xl font-black text-white/50 hover:text-white" onClick={() => setSetId(sold[(soldIdx + 1) % sold.length]!.set)} title={t('ชุดถัดไป')}>
              ›
            </button>

            {/* แบนเนอร์ + การ์ดเด่น */}
            <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
              <div className="relative min-h-0 w-full flex-1">
                <PackBanner key={pool.set} cards={high} onCard={(no) => setSheet(db.find(no) ?? null)} className="h-full rounded-xl shadow-[0_10px_40px_rgba(0,0,0,0.5)] ring-1 ring-white/10" />
                <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2 text-sm font-bold">
                  <span className="rounded bg-black/60 px-2 py-0.5 text-amber-300">BOOSTER PACK</span>
                  <span className="rounded bg-black/60 px-2 py-0.5">
                    {setTitle(pool)} · {t('{n} ใบ', { n: pool.total })}
                  </span>
                </div>
              </div>
              <HighRow key={pool.set} cards={high} onCard={(no) => setSheet(db.find(no) ?? null)} className="h-[34%] shrink-0" />
            </div>

            {/* คำอธิบาย + ปุ่ม */}
            <div className="flex w-[340px] shrink-0 flex-col justify-center gap-3">
              <div className="max-h-44 overflow-y-auto rounded-lg bg-black/30 p-3 text-sm leading-relaxed text-slate-200 ring-1 ring-white/10">
                {pool.set === ALL_SETS
                  ? t('รวมการ์ดจากทุกชุดในเกม {n} ใบ · X-Rare {x} ใบ · XX {xx} ใบ', { n: pool.total, x: pool.byRarity.X.length, xx: pool.byRarity.XX.length })
                  : t('บูสเตอร์ชุด {set} รวมการ์ด {n} ใบ · X-Rare {x} ใบ · XX {xx} ใบ · Master Rare {m} ใบ', { set: pool.set, n: pool.total, x: pool.byRarity.X.length, xx: pool.byRarity.XX.length, m: pool.byRarity.M.length })}
                <div className="mt-2 text-amber-200/90">{t('ซองละ {n} ใบ: {k} ใบจากชุดที่เลือก + {k} ใบจากการ์ดทุกใบในเกม', { n: rates.size * 2, k: rates.size })}</div>
                <RateUpNote pool={pool} all={pools[0]!} rates={rates} className="mt-2" />
                <div className="mt-2 text-[11px] text-slate-400">{packsOn ? t('ใบที่ไม่ใช้ย่อยเป็น Spirit Dust ได้ในหน้าจัดเด็ค แล้วใช้สร้างการ์ดที่ต้องการ') : t('ใช้ทดสอบเท่านั้น: ไม่มีเหรียญ ไม่บันทึกการ์ด ไม่กระทบเด็คและออนไลน์ ปิดหน้า = ผลหาย')}</div>
              </div>
              <button className="flex items-center justify-between bg-black/70 px-4 py-2.5 text-left font-bold ring-1 ring-white/20 hover:bg-black/90" onClick={() => setDrawer('rates')}>
                {t('อัตราออก')} <span>›</span>
              </button>
              <button className="flex items-center justify-between bg-black/70 px-4 py-2.5 text-left font-bold ring-1 ring-white/20 hover:bg-black/90" onClick={() => setListOpen(true)}>
                {t('การ์ดในชุด')} <span>›</span>
              </button>
              {wantDef && pool.byRarity[packRarityOf(wantDef.cardNo)].includes(wantDef.cardNo) && (
                <button data-want={wantDef.cardNo} className="flex items-center gap-3 rounded-md bg-violet-950/80 p-2 text-left ring-1 ring-violet-400/60 hover:bg-violet-900" onClick={() => setSheet(wantDef)}>
                  <img src={cardThumb(wantDef.cardNo)} alt="" className="h-16 w-11 shrink-0 rounded object-cover" />
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block text-xs font-bold text-violet-200">{t('การ์ดที่ตามหา')}</span>
                    <span className="line-clamp-2 text-sm font-bold">{cardName(wantDef)}</span>
                  </span>
                  <span className="shrink-0 text-right text-xs text-slate-300">
                    <span className={`inline-block rounded px-1.5 font-black ${RARITY_STYLE[packRarityOf(wantDef.cardNo)]}`}>{packRarityOf(wantDef.cardNo)}</span>
                    <span className="block">{t('มี {n} ใบ', { n: owned[wantDef.cardNo]?.[0] ?? 0 })}</span>
                  </span>
                </button>
              )}
              <button className="mt-3 flex items-center justify-between rounded-md bg-gradient-to-r from-cyan-400 to-sky-500 px-6 py-3 text-lg font-black text-slate-900 shadow-[0_0_20px_rgba(56,189,248,0.5)] hover:brightness-110 disabled:opacity-40 disabled:shadow-none" data-buy="1" disabled={!canBuy(1)} onClick={() => open(1)}>
                <span>{t('1 ซอง')}</span>
                <PriceTag n={1} />
              </button>
              <button className="flex items-center justify-between rounded-md bg-gradient-to-r from-yellow-300 to-lime-300 px-6 py-3 text-lg font-black text-slate-900 shadow-[0_0_20px_rgba(250,204,21,0.5)] hover:brightness-110 disabled:opacity-40 disabled:shadow-none" data-buy="10" disabled={!canBuy(10)} onClick={() => open(10)}>
                <span>{t('10 ซอง')}</span>
                <PriceTag n={10} />
              </button>
              {pityLeft != null && <div className="text-center text-sm font-bold text-lime-300">{t('ประกัน X-Rare ขึ้นไปของชุดนี้ภายใน {n} ซอง', { n: pityLeft })}</div>}
              {xxLeftNow != null && <div data-xx-left className="-mt-2 text-center text-sm font-bold text-fuchsia-300">{t('ประกัน XX-Rare ของชุดนี้ภายใน {n} ซอง', { n: xxLeftNow })}</div>}
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------- ฉาก 3 มิติ */}
      {view === 'lineup' && !noGl && (
        <PackLineup3D
          packs={batch.map((b) => TIER_RANK[b.show.shown])}
          set={openedPool.set}
          cover={openedPool.cover ? cardArt(openedPool.cover) : undefined}
          color={c1}
          color2={c2}
          cardCount={rates.size * 2}
          open={lineupOpen}
          onPick={pickFromLineup}
          onFail={() => {
            setNoGl(true);
            setView('summary');
          }}
        />
      )}
      {opened && !noGl && (
        <PackOpen3D
          key={serial}
          cards={pc}
          show={opened.show}
          cutArt={opened.cutNo ? (cutinArt(opened.cutNo) ? { url: cutinArt(opened.cutNo)!, cut: true } : cardArt(opened.cutNo) ? { url: cardArt(opened.cutNo)!, cut: false } : undefined) : undefined}
          slideIn={step > 0}
          groupLabels={[setLabel(opened.set), t('ทุกชุดรวมกัน')]}
          fromLineup={batch.length > 1 && step === 0}
          set={opened.set}
          cover={openedPool.cover ? cardArt(openedPool.cover) : undefined}
          color={c1}
          color2={c2}
          back={IMG.cardBack}
          flipAll={flipAll}
          onPhase={setPhase}
          onReveal={(_, c) => {
            if (c.rarity === 'X' || c.rarity === 'XX') setBanner({ rarity: c.rarity, name: db.find(c.cardNo)?.name ?? c.cardNo, key: Date.now() });
          }}
          onInspect={(c) => setSheet(db.find(c.cardNo) ?? null, c.foil)}
          collect={collect}
          onCollected={() => {
            const fn = afterCollect.current;
            afterCollect.current = null;
            fn?.();
          }}
          onFail={() => {
            setNoGl(true);
            setView('summary');
          }}
        />
      )}

      {inScene && (
        <>
          {/* ตัวนับ + ข้าม */}
          {batch.length > 1 && view === 'open' && (
            <div data-pack-count className="pointer-events-none absolute top-4 left-5 flex items-center gap-1.5 rounded-full bg-slate-950/60 px-4 py-1.5 ring-1 ring-sky-300/25">
              {order.map((b, i) => {
                // คอร์ต่อซอง: เปิดแล้ว = สีตามระดับที่ได้ · ซองนี้ = ใหญ่ขึ้น · ยังไม่เปิด = ว่าง
                const seen = i < step || (i === step && (phase === 'done' || phase === 'collect'));
                const tier = batch[b]?.show.tier ?? 0;
                return (
                  <span
                    key={b}
                    className={`block transition-all duration-300 ${i === step ? 'h-7 w-6' : 'h-5 w-[18px]'}`}
                    style={{ clipPath: HEX_CLIP, background: seen ? CORE_FILL[tier] : i === step ? 'linear-gradient(160deg,#e2e8f0,#64748b)' : 'rgba(148,163,184,0.25)' }}
                  />
                );
              })}
              <span className="ml-2 text-sm font-bold text-slate-200">{`${step + 1}/${batch.length}`}</span>
            </div>
          )}
          <button className="absolute right-6 bottom-6 z-20 flex items-center gap-3 rounded-md bg-black/70 px-5 py-2 font-bold ring-1 ring-white/40 hover:bg-black/90" onClick={() => setView('summary')}>
            {t('ข้าม')} <span className="text-white/60">»</span>
          </button>
        </>
      )}

      {/* ฉากเรียงซอง: OPEN */}
      {view === 'lineup' && (
        <div className="pointer-events-none absolute inset-x-0 bottom-6 flex flex-col items-center gap-2 [&>*]:pointer-events-auto">
          <span className="rounded bg-black/50 px-3 py-0.5 text-sm text-slate-200">{t('ปัดเพื่อหมุนวงซอง · แตะซองที่จะเปิดก่อน')}</span>
          <button
            className="bg-[linear-gradient(100deg,#0c4a6e,#38bdf8_45%,#0ea5e9_60%,#0c4a6e)] px-16 py-3 text-2xl font-black text-white drop-shadow-[0_0_14px_rgba(56,189,248,0.6)] [text-shadow:0_1px_4px_rgba(0,0,0,0.7)] hover:brightness-125"
            style={{ clipPath: 'polygon(24px 0, calc(100% - 24px) 0, 100% 50%, calc(100% - 24px) 100%, 24px 100%, 0 50%)' }}
            onClick={() => setLineupOpen((n) => n + 1)}
          >
            {t('ปลดผนึกซองนี้')}
          </button>
        </div>
      )}

      {/* ป้าย X-Rare */}
      {banner && view === 'open' && (
        <div key={banner.key} className="pointer-events-none absolute inset-x-0 top-[9%] flex animate-[packBanner_1.9s_ease-out_forwards] flex-col items-center">
          <div className={`rounded-md px-5 py-1 text-3xl font-black tracking-wider drop-shadow-[0_0_18px_rgba(255,255,255,0.6)] ${RARITY_STYLE[banner.rarity]}`}>{banner.rarity === 'XX' ? 'XX-RARE!!' : 'X-RARE!'}</div>
          <div className="mt-1 rounded bg-black/60 px-3 py-0.5 text-base font-bold text-white">{banner.name}</div>
        </div>
      )}

      {/* ปุ่มระหว่างเปิดซอง */}
      {view === 'open' && (
        <div className="pointer-events-none absolute inset-x-0 bottom-6 flex items-center justify-center gap-2 [&>*]:pointer-events-auto">
          {phase === 'show' && <span className="rounded bg-black/60 px-3 py-1 text-sm text-slate-200">{t('แตะเพื่อข้าม')}</span>}
          {phase === 'pack' && <span className="rounded bg-black/60 px-3 py-1 text-sm text-slate-200">{t('ลากหรือแตะซองเพื่อปลดผนึก')}</span>}
          {phase === 'fan' && <span className="rounded bg-black/60 px-3 py-1 text-sm text-slate-200">{t('แตะหรือรูดผ่านการ์ดเพื่อหงาย')}</span>}
          {phase === 'fan' && (
            <button className="rounded-lg bg-white/90 px-4 py-2 font-bold text-slate-900 hover:bg-white" onClick={() => setFlipAll((n) => n + 1)}>
              {t('หงายทั้งหมด')}
            </button>
          )}
          {phase === 'done' && (
            <>
              {!last && (
                <button className="rounded-lg bg-amber-500 px-4 py-2 font-bold text-amber-950 hover:bg-amber-400" onClick={() => collectThen(nextPack)}>
                  {t('ซองถัดไป')}
                </button>
              )}
              {last && (
                <button className="rounded-lg bg-white/90 px-4 py-2 font-bold text-slate-900 hover:bg-white" onClick={() => collectThen(() => setView('summary'))}>
                  {t('สรุป')}
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* ---------------------------------------------------------------- สรุป */}
      {view === 'summary' && (
        <PackResults
          key={batch[0]?.cards[0]?.cardNo}
          cards={batch.flatMap((b) => b.cards)}
          packs={batch.length}
          set={setTitle(openedPool)}
          setLabel={setLabel(openedPool.set)}
          color={c1}
          note={noGl ? t('เครื่องนี้ใช้ฉาก 3 มิติไม่ได้: แสดงผลแบบรายการ') : undefined}
          pityLeft={pityLeft}
          xxLeft={xxLeftNow}
          again={{ price: <PriceTag n={batch.length} />, disabled: !canBuy(batch.length), run: () => open(batch.length) }}
          onSheet={(no, foil) => setSheet(db.find(no) ?? null, foil)}
          onDone={toShop}
        />
      )}

      {/* ---------------------------------------------------------------- แผงเลื่อน: อัตราออก + สถิติ / การ์ดที่ได้ */}
      {drawer && (
        <div className="absolute inset-0 z-30 bg-black/50" onClick={() => setDrawer(null)}>
          <aside className={`absolute inset-y-0 flex max-w-full ${drawer === 'rates' && packsOn ? 'w-[560px]' : 'w-[340px]'} flex-col gap-3 overflow-y-auto bg-slate-900/95 p-4 text-sm shadow-2xl ${drawer === 'rates' ? 'right-0' : 'left-0'}`} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center">
              <h3 className="text-base font-bold">{drawer === 'rates' ? (packsOn ? t('อัตราออก') : t('อัตราออก (ปรับได้)')) : packsOn ? t('การ์ดที่มี ({n})', { n: shownAlbum.length }) : t('การ์ดที่ได้ในหน้านี้ ({n} ใบไม่ซ้ำ)', { n: album.size })}</h3>
              <button className="ml-auto rounded bg-white/10 px-2 py-0.5 hover:bg-white/20" onClick={() => setDrawer(null)}>
                {t('ปิด')}
              </button>
            </div>
            {drawer === 'rates' ? (
              packsOn ? <RatesInfo pool={pool} all={pools[0]!} rates={DEFAULT_RATES} /> : <RatesPanel rates={rates} setRates={setRates} stats={stats} />
            ) : (
              <>
                {!packsOn && album.size > 0 && (
                  <button
                    className="self-start text-xs text-slate-400 underline hover:text-white"
                    onClick={() => {
                      setAlbum(new Map());
                      setStats(newStats());
                      pity.current = {};
                    }}
                  >
                    {t('ล้าง')}
                  </button>
                )}
                <div className="grid auto-rows-min grid-cols-4 gap-1.5">
                  {[...shownAlbum]
                    .sort((a, b) => rarityRank(packRarityOf(b[0])) - rarityRank(packRarityOf(a[0])))
                    .map(([no, a]) => (
                      <button key={no} className="relative" onClick={() => setSheet(db.find(no) ?? null)} title={db.find(no)?.name}>
                        <img src={cardThumb(no)} className="w-full rounded-sm" loading="lazy" alt="" />
                        <span className="absolute right-0 bottom-0 rounded-tl bg-black/80 px-1 text-[9px]">×{a.n}</span>
                        {a.foil > 0 && <span className="absolute top-0 left-0 rounded-br bg-gradient-to-r from-pink-400 to-cyan-300 px-0.5 text-[8px] font-bold text-slate-900">F</span>}
                      </button>
                    ))}
                </div>
              </>
            )}
          </aside>
        </div>
      )}

      {listOpen && <CardListDialog title={setTitle(pool)} cardNos={PACK_RARITIES.flatMap((r) => pool.byRarity[r])} onClose={() => setListOpen(false)} />}
      {sheet && <CardSheet def={sheet.def} foil={sheet.foil} onClose={() => setSheet(null)} />}
    </div>
  );
}

/** ป้าย RATE UP: X ขึ้นไปของชุดนี้ออกบ่อยกว่าใบจากทุกชุดกี่เท่า (คิดจากอัตราที่ใช้สุ่มจริง) */
function RateUpNote({ pool, all, rates, className = '' }: { pool: PackPool; all: PackPool; rates: PackRates; className?: string }) {
  const x = rateUp(pool, all, rates);
  if (x < 1.05) return null;
  return (
    <div data-rate-up className={`flex items-center gap-2 text-sm font-bold text-amber-200 ${className}`}>
      <span className="shrink-0 rounded bg-gradient-to-r from-rose-500 to-amber-400 px-1.5 py-0.5 text-[11px] font-black whitespace-nowrap text-slate-950">RATE UP</span>
      <span>{t('X-Rare ขึ้นไปของชุดนี้ ออกบ่อยกว่านอกชุด {n} เท่า', { n: Number(x.toFixed(1)) })}</span>
    </div>
  );
}

/** อัตราออกที่ใช้จริง (แก้ไม่ได้) */
function RatesInfo({ rates, pool, all }: { rates: PackRates; pool: PackPool; all: PackPool }) {
  const pct = (n: number, d = 2) => `${Number(n.toFixed(d))}%`;
  const head = (title: string, note?: string) => (
    <div className="mb-1.5 rounded-l border-l-4 border-amber-300 bg-slate-950/80 px-3 py-2">
      <h4 className="font-bold">{title}</h4>
      {note && <p className="text-xs leading-snug text-slate-400">{note}</p>}
    </div>
  );
  const th = 'bg-white/10 px-2 py-1.5 text-left text-xs font-semibold text-slate-200';
  const td = 'border-t border-white/10 px-2 py-1.5 tabular-nums';
  const table = (from: PackPool, odds: Partial<Record<PackRarity, number>>, min?: PackRarity) => (
    <table className="w-full border border-white/10 text-sm">
      <thead>
        <tr>
          <th className={th}>{t('ระดับ')}</th>
          <th className={th}>{t('โอกาสต่อใบ')}</th>
          <th className={th}>{t('จำนวนแบบ (โอกาสต่อแบบ)')}</th>
        </tr>
      </thead>
      <tbody>
        {realOdds(from, odds, min)
          .reverse()
          .map((o) => (
            <tr key={o.rarity}>
              <td className={td}>{RARITY_LABEL[o.rarity]}</td>
              <td className={`${td} font-bold`}>{pct(o.pct)}</td>
              <td className={`${td} text-slate-300`}>
                {t('{n} แบบ', { n: from.byRarity[o.rarity].length })} ({pct(o.pct / from.byRarity[o.rarity].length, 3)})
              </td>
            </tr>
          ))}
      </tbody>
    </table>
  );
  const foils: [string, number][] = [
    [t('ฟอยรุ้ง'), rates.foilRainbow],
    [t('ฟอยขาว'), rates.foilWhite],
    [t('ธรรมดา'), 100 - rates.foilRainbow - rates.foilWhite],
  ];
  const k = rates.size;
  return (
    <div data-rates className="flex flex-col gap-4">
      <p className="leading-relaxed text-slate-300">{t('ซองละ {n} ใบ: {k} ใบจากชุดที่เลือก + {k} ใบจากการ์ดทุกใบในเกม', { n: k * 2, k })}</p>
      <RateUpNote pool={pool} all={all} rates={rates} />
      <section>
        {head(t('ใบจากชุดนี้ ({n} ใบ)', { n: k - 1 }))}
        {table(pool, rates.base)}
      </section>
      <section>
        {head(t('ใบการันตี Rare ขึ้นไป (1 ใบ)'), t('ได้จากชุดนี้ทุกซอง'))}
        {table(pool, rates.last, 'R')}
      </section>
      <section>
        {head(t('ใบการันตี เมื่อครบประกัน X-Rare'), t('ถ้าไม่ได้ X-Rare ขึ้นไปของชุดนี้ {k} ซองติดกัน ใบการันตีของซองที่ {n} จะเป็น X-Rare ขึ้นไปจากชุดนี้', { k: rates.pity - 1, n: rates.pity }))}
        {table(pool, rates.last, 'X')}
      </section>
      {xxLeft(pool, rates, {}) != null && (
        <section>
          {head(t('ใบการันตี เมื่อครบประกัน XX-Rare'), t('ถ้าไม่ได้ XX-Rare ของชุดนี้ {k} ซองติดกัน ใบการันตีของซองที่ {n} จะเป็น XX-Rare จากชุดนี้', { k: rates.pityXX - 1, n: rates.pityXX }))}
          {table(pool, rates.last, 'XX')}
        </section>
      )}
      <section>
        {head(t('ใบจากทุกชุด ({n} ใบ)', { n: k }), t('สุ่มจากการ์ดทุกใบในเกม รวม Structure Deck และโปรโม'))}
        {table(all, rates.outside)}
      </section>
      <section>
        {head(t('แบบของใบ (ทุกใบ ทุกระดับ)'))}
        <table className="w-full border border-white/10 text-sm">
          <thead>
            <tr>
              <th className={th}>{t('แบบ')}</th>
              <th className={th}>{t('โอกาสต่อใบ')}</th>
            </tr>
          </thead>
          <tbody>
            {foils.map(([name, n]) => (
              <tr key={name}>
                <td className={td}>{name}</td>
                <td className={`${td} font-bold`}>{pct(n)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <ul className="flex flex-col gap-1 text-xs leading-relaxed text-slate-400">
        <li>* {t('ทุกใบสุ่มระดับแยกกัน ซองเดียวจึงได้ X-Rare ขึ้นไปหลายใบได้')}</li>
        <li>* {t('ในซองเดียวกันไม่ได้ใบเดิมซ้ำ แต่คนละซองซ้ำได้')}</li>
        <li>* {t('ประกันนับแยกแต่ละชุด และเริ่มนับใหม่เมื่อได้ X-Rare ขึ้นไปของชุดนั้น (X-Rare จากส่วนทุกชุดไม่นับ)')}</li>
        {xxLeft(pool, rates, {}) != null && <li>* {t('ประกัน XX-Rare นับแยกจากประกัน X-Rare และเริ่มนับใหม่เมื่อได้ XX-Rare ของชุดนี้')}</li>}
        {packsOn && <li>* {t('ในระดับเดียวกัน การ์ดที่ยังไม่มีออกบ่อยกว่าใบที่มีแล้ว {n} เท่า', { n: rates.newBoost })}</li>}
        <li>* {t('ตัวเลขปัดเศษ ผลรวมอาจไม่เท่ากับ 100% พอดี')}</li>
        <li>* {t('Eternal Coin ได้จากการเล่นเท่านั้น ไม่มีการขายด้วยเงินจริง')}</li>
      </ul>
    </div>
  );
}

function RatesPanel({ rates, setRates, stats }: { rates: PackRates; setRates: (r: PackRates) => void; stats: Stats }) {
  const topSum = rates.last.R + rates.last.M + rates.last.X + rates.last.XX || 1;
  const num = (v: string, min = 0, max = 100) => Math.max(min, Math.min(max, Number(v) || 0));
  return (
    <div className="flex flex-col gap-4 text-xs">
      <section>
        <div className="grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1.5">
          <span>{t('ใบต่อส่วน (ชุด / ทุกชุด)')}</span>
          <input type="number" className="w-16 rounded bg-slate-800 px-1" value={rates.size} min={1} max={10} onChange={(e) => setRates({ ...rates, size: num(e.target.value, 1, 10) })} />
          {PACK_RARITIES.map((k) => (
            <RateRow key={k} label={`${t('ใบทั่วไป')} ${k} %`} value={rates.base[k]} onChange={(v) => setRates({ ...rates, base: { ...rates.base, [k]: num(v) } })} />
          ))}
          {PACK_RARITIES.map((k) => (
            <RateRow key={`out-${k}`} label={`${t('ใบจากทุกชุด')} ${k} %`} value={rates.outside[k]} onChange={(v) => setRates({ ...rates, outside: { ...rates.outside, [k]: num(v) } })} />
          ))}
          {(['R', 'M', 'X', 'XX'] as const).map((k) => (
            <RateRow key={`last-${k}`} label={`${t('ใบการันตี')} ${k} %`} value={rates.last[k]} onChange={(v) => setRates({ ...rates, last: { ...rates.last, [k]: num(v) } })} />
          ))}
          <span>{t('ฟอยขาว %')}</span>
          <input type="number" className="w-16 rounded bg-slate-800 px-1" value={rates.foilWhite} step={0.5} onChange={(e) => setRates({ ...rates, foilWhite: num(e.target.value) })} />
          <span>{t('ฟอยรุ้ง %')}</span>
          <input type="number" className="w-16 rounded bg-slate-800 px-1" value={rates.foilRainbow} step={0.5} onChange={(e) => setRates({ ...rates, foilRainbow: num(e.target.value) })} />
          <span>{t('ประกันทุก (ซอง · 0 = ปิด)')}</span>
          <input type="number" className="w-16 rounded bg-slate-800 px-1" value={rates.pity} min={0} max={100} onChange={(e) => setRates({ ...rates, pity: num(e.target.value, 0, 100) })} />
          <span>{t('ประกัน XX ทุก (ซอง · 0 = ปิด)')}</span>
          <input type="number" className="w-16 rounded bg-slate-800 px-1" value={rates.pityXX} min={0} max={200} onChange={(e) => setRates({ ...rates, pityXX: num(e.target.value, 0, 200) })} />
        </div>
        <button className="mt-2 text-[11px] text-slate-400 underline hover:text-white" onClick={() => setRates(DEFAULT_RATES)}>
          {t('คืนค่าเริ่มต้น')}
        </button>
      </section>
      <section>
        <h4 className="mb-1 font-bold text-slate-200">{t('สถิติ ({n} ซอง)', { n: stats.packs })}</h4>
        <table className="w-full">
          <thead className="text-slate-400">
            <tr>
              <th className="text-left font-normal">{t('ระดับ')}</th>
              <th className="text-right font-normal">{t('ใบการันตี')}</th>
              <th className="text-right font-normal">{t('ตั้งไว้')}</th>
              <th className="text-right font-normal">{t('ทั้งหมด')}</th>
            </tr>
          </thead>
          <tbody>
            {PACK_RARITIES.map((k) => (
              <tr key={k}>
                <td>
                  <span className={`rounded px-1 text-[10px] font-bold ${RARITY_STYLE[k]}`} title={RARITY_LABEL[k]}>
                    {k}
                  </span>
                </td>
                <td className="text-right">{k === 'C' || k === 'U' ? '-' : stats.tops ? `${((stats.top[k] / stats.tops) * 100).toFixed(1)}%` : '-'}</td>
                <td className="text-right text-slate-400">{k === 'C' || k === 'U' ? '-' : `${((rates.last[k] / topSum) * 100).toFixed(1)}%`}</td>
                <td className="text-right">{stats.all[k]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-1 text-slate-400">{t('ฟอยขาว {w} · ฟอยรุ้ง {r}', { w: stats.white, r: stats.rainbow })}</div>
        <p className="mt-1 text-[10px] leading-snug text-slate-500">{t('ชุดที่ไม่มีระดับนั้น จะได้ระดับใกล้สุดแทน (สถิติจริงจึงต่างจากที่ตั้งได้)')}</p>
      </section>
    </div>
  );
}

function RateRow({ label, value, onChange }: { label: string; value: number; onChange: (v: string) => void }) {
  return (
    <>
      <span>{label}</span>
      <input type="number" className="w-16 rounded bg-slate-800 px-1" value={value} step={0.5} onChange={(e) => onChange(e.target.value)} />
    </>
  );
}

const packRarityOf = (cardNo: string): PackRarity => packRarity(db.find(cardNo)?.rarity) ?? 'C';

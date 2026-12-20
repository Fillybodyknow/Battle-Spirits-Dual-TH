/**
 * หน้าทดลองเปิดซองการ์ด (screen 'packs' · เจ้าของโปรเจกต์ 2026-12-19: ใช้ทดสอบเท่านั้น · เห็นเฉพาะ dev server + ลิงก์ซ่อน `?packs=1`)
 * ไม่มีเหรียญ / คอลเลกชัน / ไม่บันทึกขึ้นบัญชี · ไม่กระทบเด็คและออนไลน์ · ผลอยู่แค่ในหน้านี้ (ปิดหน้า = หาย)
 * ลำดับ (เจ้าของโปรเจกต์ส่งภาพอ้างอิงลำดับฉาก 2026-12-19 · หน้าตาออกแบบเอง):
 *  หน้าร้าน PackShop (แท็บ แนะนำ / ซอง / Structure Deck) → หน้าชุด (แบนเนอร์การ์ดเด่น 3 ใบ · การ์ดเด่นของชุด · คำอธิบาย · อัตราออก / การ์ดในชุด · 1 ซอง / 10 ซอง · ลูกศรเปลี่ยนชุด)
 *  → หลายซอง = ซองลอยเป็นวงรอบแท่นผนึก (newgen/PackLineup3D: คอร์เหนือซองบอกระดับที่เห็น · ปัดหมุนวง · แตะซอง/ปุ่มปลดผนึก)
 *  → เปิดทีละซอง (newgen/PackOpen3D · ตัวนับ n/N · ข้าม) → สรุป (แยกหมวด ชุดที่เลือก / ทุกชุด)
 */
import { useMemo, useRef, useState } from 'react';
import type { CardDef } from '@bs/cards';
import { cardArt, cardThumb, cutinArt, IMG } from '../assets';
import { CardSheet } from '../components/CardSheet';
import { PackLineup3D } from '../components/newgen/PackLineup3D';
import { TIER_RANK } from '../components/newgen/packMesh';
import { PackOpen3D, type PackCard, type PackPhase } from '../components/newgen/PackOpen3D';
import { t } from '../i18n';
import { cardName } from '../i18n/cards';
import { ALL_SETS, buildPools, cryptoRand, DEFAULT_RATES, type MixedCard, openMixedPack, PACK_RARITIES, type PackShow, planPackShow, type PackPool, packRarity, type PackRarity, type PackRates, type PityState, rarityRank } from '../packs/packLogic';
import { db, useGame } from '../store';
import { CardListDialog } from './Home';
import { PackShop } from './PackShop';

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
type Opened = { set: string; cards: (MixedCard & { fresh?: boolean })[]; /** บทลุ้นก่อนเปิด (ซ่อนระดับ / เสาพลัง / ฉากแทรก) */ show: PackShow; /** การ์ดเด่นของชุดในฉากแทรก */ cutNo?: string };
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

export function PackLab() {
  const setScreen = useGame((s) => s.setScreen);
  const pools = useMemo(() => buildPools(db.all()), []);
  const [setId, setSetId] = useState(ALL_SETS);
  const poolIdx = Math.max(0, pools.findIndex((p) => p.set === setId));
  const pool = pools[poolIdx]!;
  const [rates, setRates] = useState<PackRates>(DEFAULT_RATES);
  const pity = useRef<PityState>({});
  const [stats, setStats] = useState<Stats>(newStats);
  const [view, setView] = useState<View>('home');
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
  const [sheet, setSheet] = useState<CardDef | null>(null);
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

  const open = (count: number) => {
    const out: Opened[] = [];
    const st = { ...stats, top: { ...stats.top }, all: { ...stats.all } };
    const alb = new Map(album);
    for (let i = 0; i < count; i++) {
      const cards: Opened['cards'] = openMixedPack(pool, pools[0]!, rates, cryptoRand, pity.current);
      const best = cards.reduce<PackRarity>((m, c) => (rarityRank(c.rarity) > rarityRank(m) ? c.rarity : m), 'C');
      // dev: กำหนดบทเองเพื่อทดสอบ (window.__packShow)
      const forced = import.meta.env.DEV ? (window as unknown as { __packShow?: Partial<PackShow> }).__packShow : undefined;
      const heroes = featuredOf(pool, 5);
      out.push({ set: pool.set, cards, show: { ...planPackShow(best, cryptoRand), ...forced }, cutNo: heroes[Math.floor(cryptoRand() * heroes.length)] });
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
    setBatch(out);
    setStep(0);
    setBanner(null);
    setPhase('show');
    if (noGl) {
      setView('summary');
      return;
    }
    if (count > 1) {
      setOrder([]);
      setView('lineup');
    } else {
      setOrder([0]);
      setSerial((s) => s + 1);
      setView('open');
    }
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
  const byRarity = (a: Opened['cards'][number], b: Opened['cards'][number]) => rarityRank(b.rarity) - rarityRank(a.rarity) || (b.foil ? 1 : 0) - (a.foil ? 1 : 0);
  const sections = (['set', 'all'] as const).map((src) => ({ src, cards: batch.flatMap((b) => b.cards).filter((c) => c.src === src).sort(byRarity) }));
  const setLabel = (set: string) => (set === ALL_SETS ? t('ทุกชุดรวมกัน') : `${set} · ${t('ชุดที่เลือก')}`);
  const setTitle = (p: PackPool) => (p.set === ALL_SETS ? t('ทุกชุดรวมกัน') : p.set);
  const featured = featuredOf(pool, 5);
  const bannerCards = featured.slice(0, 3);
  const [shopC1] = packColors(pool);
  const pityLeft = rates.pity > 0 ? Math.max(1, rates.pity - (pity.current[pool.set] ?? 0)) : null;
  const inScene = view === 'lineup' || view === 'open';

  return (
    <div className="relative h-screen w-full min-w-[1000px] overflow-hidden bg-[#070a1c] text-slate-100">
      {/* ---------------------------------------------------------------- ร้านค้า (แท็บ) */}
      {view === 'home' && (
        <PackShop
          pools={pools}
          packSize={rates.size * 2}
          onPickPool={(set) => {
            setSetId(set);
            setView('shop');
          }}
          onBack={() => setScreen('home')}
          onAlbum={() => setDrawer('album')}
          albumCount={album.size}
          onSheet={(no) => setSheet(db.find(no) ?? null)}
        />
      )}

      {/* ---------------------------------------------------------------- หน้าชุด */}
      {view === 'shop' && (
        <div className="absolute inset-0 flex flex-col" style={{ background: `radial-gradient(ellipse at 30% 20%, ${shopC1}33, transparent 55%), linear-gradient(135deg, #0b1030 0%, #141a4a 45%, #0a0c24 100%)` }}>
          {/* ลายเส้นเฉียงจาง ๆ */}
          <div className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'repeating-linear-gradient(120deg, #fff 0 1px, transparent 1px 46px)' }} />
          <header className="relative z-10 flex items-center gap-3 border-b border-white/10 px-6 py-3">
            <button className="flex h-9 w-9 items-center justify-center rounded-full bg-lime-300 text-lg font-black text-slate-900 hover:bg-lime-200" onClick={() => setView('home')} title={t('กลับ')}>
              ‹
            </button>
            <div className="text-lg font-bold">
              {t('ทดลองเปิดซอง')} <span className="mx-2 text-white/30">|</span>
              <span className="text-white/90">{setTitle(pool)}</span>
            </div>
            <span className="rounded bg-amber-500/90 px-1.5 text-[10px] font-bold text-amber-950">{t('ทดสอบ')}</span>
            <select className="ml-4 rounded bg-white/10 px-2 py-1 text-sm text-white" value={setId} onChange={(e) => setSetId(e.target.value)}>
              {pools.map((p) => (
                <option key={p.set} value={p.set} className="bg-slate-900">
                  {setTitle(p)} ({p.total})
                </option>
              ))}
            </select>
            <div className="ml-auto flex gap-2">
              <button className="rounded-lg bg-white/10 px-3 py-1.5 text-sm hover:bg-white/20" onClick={() => setDrawer('album')}>
                {t('การ์ดที่ได้ ({n})', { n: album.size })}
              </button>
            </div>
          </header>

          <div className="relative z-10 flex min-h-0 flex-1 items-stretch gap-6 px-24 py-5">
            {/* ลูกศรเปลี่ยนชุด */}
            <button className="absolute top-1/2 left-6 -translate-y-1/2 text-5xl font-black text-white/50 hover:text-white" onClick={() => setSetId(pools[(poolIdx - 1 + pools.length) % pools.length]!.set)} title={t('ชุดก่อนหน้า')}>
              ‹
            </button>
            <button className="absolute top-1/2 right-6 -translate-y-1/2 text-5xl font-black text-white/50 hover:text-white" onClick={() => setSetId(pools[(poolIdx + 1) % pools.length]!.set)} title={t('ชุดถัดไป')}>
              ›
            </button>

            {/* แบนเนอร์ + การ์ดเด่น */}
            <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
              <div className="relative min-h-0 w-full flex-1 overflow-hidden rounded-xl bg-black/40 shadow-[0_10px_40px_rgba(0,0,0,0.5)] ring-1 ring-white/10">
                {bannerCards.map((no, i) => {
                  const n = bannerCards.length;
                  const w = 100 / n;
                  const sk = n > 1 ? 7 : 0;
                  const x0 = i * w;
                  const x1 = (i + 1) * w;
                  const clip = `polygon(${i === 0 ? 0 : x0 + sk}% 0, ${i === n - 1 ? 100 : x1 + sk}% 0, ${i === n - 1 ? 100 : x1 - sk}% 100%, ${i === 0 ? 0 : x0 - sk}% 100%)`;
                  return (
                    <div key={no} className="absolute inset-0" style={{ clipPath: clip }}>
                      <img src={cardArt(no) ?? cardThumb(no)} alt="" className="absolute max-w-none object-cover" style={{ left: `${x0 + w / 2}%`, transform: 'translateX(-50%)', top: '-26%', height: '235%', width: 'auto', minWidth: `${w + 14}%`, objectPosition: '50% 20%' }} />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
                    </div>
                  );
                })}
                {/* เส้นคั่น: พิกัดเดียวกับรอยตัดภาพ (x ± 7% บน/ล่าง) · วาดใน SVG ยืดตามกล่อง = ตรงกันทุกสัดส่วนจอ */}
                {bannerCards.length > 1 && (
                  <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
                    {bannerCards.slice(1).map((_, i) => {
                      const x = ((i + 1) * 100) / bannerCards.length;
                      return (
                        <g key={i}>
                          <line x1={x + 7} y1={0} x2={x - 7} y2={100} stroke="white" strokeOpacity={0.35} strokeWidth={9} vectorEffect="non-scaling-stroke" />
                          <line x1={x + 7} y1={0} x2={x - 7} y2={100} stroke="white" strokeOpacity={0.9} strokeWidth={3} vectorEffect="non-scaling-stroke" />
                        </g>
                      );
                    })}
                  </svg>
                )}
                <div className="absolute top-3 left-3 rounded bg-black/60 px-2 py-0.5 text-sm font-bold text-amber-300">BOOSTER PACK</div>
                <div className="absolute bottom-3 left-3 rounded bg-black/60 px-2 py-1 text-sm font-bold">
                  {setTitle(pool)} · {t('{n} ใบ', { n: pool.total })}
                </div>
              </div>
              <div className="flex h-[34%] shrink-0 justify-center gap-3 rounded-xl bg-black/30 p-3 ring-1 ring-white/10">
                {featured.map((no) => {
                  const r = packRarity(db.find(no)?.rarity) ?? 'C';
                  return (
                    <button key={no} className="relative h-full shrink-0 transition hover:-translate-y-1" onClick={() => setSheet(db.find(no) ?? null)} title={db.find(no) ? cardName(db.find(no)!) : no}>
                      <img src={cardThumb(no)} alt="" className="h-full w-auto rounded" loading="lazy" />
                      <span className={`absolute top-1 right-1 rounded px-1 text-[10px] font-black ${RARITY_STYLE[r]}`}>{r}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* คำอธิบาย + ปุ่ม */}
            <div className="flex w-[340px] shrink-0 flex-col justify-center gap-3">
              <div className="max-h-44 overflow-y-auto rounded-lg bg-black/30 p-3 text-sm leading-relaxed text-slate-200 ring-1 ring-white/10">
                {pool.set === ALL_SETS
                  ? t('รวมการ์ดจากทุกชุดในเกม {n} ใบ · X-Rare {x} ใบ · XX {xx} ใบ', { n: pool.total, x: pool.byRarity.X.length, xx: pool.byRarity.XX.length })
                  : t('บูสเตอร์ชุด {set} รวมการ์ด {n} ใบ · X-Rare {x} ใบ · XX {xx} ใบ · Master Rare {m} ใบ', { set: pool.set, n: pool.total, x: pool.byRarity.X.length, xx: pool.byRarity.XX.length, m: pool.byRarity.M.length })}
                <div className="mt-2 text-amber-200/90">{t('ซองละ {n} ใบ: {k} ใบจากชุดที่เลือก (แถวบน) + {k} ใบจากทุกชุด (แถวล่าง)', { n: rates.size * 2, k: rates.size })}</div>
                <div className="mt-2 text-[11px] text-slate-400">{t('ใช้ทดสอบเท่านั้น: ไม่มีเหรียญ ไม่บันทึกการ์ด ไม่กระทบเด็คและออนไลน์ ปิดหน้า = ผลหาย')}</div>
              </div>
              <button className="flex items-center justify-between bg-black/70 px-4 py-2.5 text-left font-bold ring-1 ring-white/20 hover:bg-black/90" onClick={() => setDrawer('rates')}>
                {t('อัตราออก')} <span>›</span>
              </button>
              <button className="flex items-center justify-between bg-black/70 px-4 py-2.5 text-left font-bold ring-1 ring-white/20 hover:bg-black/90" onClick={() => setListOpen(true)}>
                {t('การ์ดในชุด')} <span>›</span>
              </button>
              <button className="mt-3 flex items-center justify-between rounded-md bg-gradient-to-r from-cyan-400 to-sky-500 px-6 py-3 text-lg font-black text-slate-900 shadow-[0_0_20px_rgba(56,189,248,0.5)] hover:brightness-110" onClick={() => open(1)}>
                <span>{t('1 ซอง')}</span>
                <span className="text-sm font-bold">{t('{n} ใบ', { n: rates.size * 2 })}</span>
              </button>
              <button className="flex items-center justify-between rounded-md bg-gradient-to-r from-yellow-300 to-lime-300 px-6 py-3 text-lg font-black text-slate-900 shadow-[0_0_20px_rgba(250,204,21,0.5)] hover:brightness-110" onClick={() => open(10)}>
                <span>{t('10 ซอง')}</span>
                <span className="text-sm font-bold">{t('{n} ใบ', { n: rates.size * 20 })}</span>
              </button>
              {pityLeft != null && <div className="text-center text-sm font-bold text-lime-300">{t('ประกัน X-Rare ขึ้นไปภายใน {n} ซอง', { n: pityLeft })}</div>}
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
          onInspect={(c) => setSheet(db.find(c.cardNo) ?? null)}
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
          <button className="absolute right-6 bottom-6 z-20 flex items-center gap-3 rounded-md bg-black/70 px-5 py-2 font-bold ring-1 ring-white/40 hover:bg-black/90" onClick={() => (batch.length > 1 ? setView('summary') : toShop())}>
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
                <button className="rounded-lg bg-white/90 px-4 py-2 font-bold text-slate-900 hover:bg-white" onClick={() => collectThen(() => (batch.length > 1 ? setView('summary') : toShop()))}>
                  {batch.length > 1 ? t('สรุป') : t('เสร็จ')}
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* ---------------------------------------------------------------- สรุป */}
      {view === 'summary' && (
        <div className="absolute inset-0 flex flex-col bg-slate-950/95 p-5">
          <div className="mb-3 flex items-center gap-3">
            <h2 className="text-lg font-bold">{t('สรุป {n} ซอง', { n: batch.length })}</h2>
            {noGl && <span className="text-xs text-amber-300">{t('เครื่องนี้ใช้ฉาก 3 มิติไม่ได้: แสดงผลแบบรายการ')}</span>}
            <button className="ml-auto rounded-lg bg-white/90 px-4 py-1.5 font-bold text-slate-900 hover:bg-white" onClick={toShop}>
              {t('เสร็จ')}
            </button>
          </div>
          <div className="flex min-h-0 flex-col gap-4 overflow-y-auto pr-1">
            {sections.map((sec) => (
              <section key={sec.src}>
                <h3 className="mb-2 flex items-center gap-2 text-sm font-bold">
                  <span className={`h-4 w-1.5 rounded ${sec.src === 'set' ? 'bg-amber-400' : 'bg-violet-300'}`} />
                  {sec.src === 'set' ? setLabel(batch[0]?.set ?? pool.set) : t('ทุกชุดรวมกัน')}
                  <span className="font-normal text-slate-400">({sec.cards.length})</span>
                </h3>
                <div className="grid auto-rows-min grid-cols-5 gap-3 xl:grid-cols-10">
                  {sec.cards.map((c, i) => (
                    <button key={i} className="relative transition hover:-translate-y-1" onClick={() => setSheet(db.find(c.cardNo) ?? null)}>
                      <img src={cardThumb(c.cardNo)} className={`w-full rounded ${c.foil === 'rainbow' ? 'ring-2 ring-fuchsia-300' : c.foil === 'white' ? 'ring-2 ring-slate-200' : ''}`} alt="" loading="lazy" />
                      <span className={`absolute top-1 left-1 rounded px-1 text-[10px] font-bold ${RARITY_STYLE[c.rarity]}`}>{c.rarity}</span>
                      {c.foil && <span className="absolute top-1 right-1 rounded bg-black/70 px-1 text-[9px]">{c.foil === 'rainbow' ? t('ฟอยรุ้ง') : t('ฟอยขาว')}</span>}
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------- แผงเลื่อน: อัตราออก + สถิติ / การ์ดที่ได้ */}
      {drawer && (
        <div className="absolute inset-0 z-30 bg-black/50" onClick={() => setDrawer(null)}>
          <aside className={`absolute inset-y-0 flex w-[340px] flex-col gap-3 overflow-y-auto bg-slate-900/95 p-4 text-sm shadow-2xl ${drawer === 'rates' ? 'right-0' : 'left-0'}`} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center">
              <h3 className="text-base font-bold">{drawer === 'rates' ? t('อัตราออก (ปรับได้)') : t('การ์ดที่ได้ในหน้านี้ ({n} ใบไม่ซ้ำ)', { n: album.size })}</h3>
              <button className="ml-auto rounded bg-white/10 px-2 py-0.5 hover:bg-white/20" onClick={() => setDrawer(null)}>
                {t('ปิด')}
              </button>
            </div>
            {drawer === 'rates' ? (
              <RatesPanel rates={rates} setRates={setRates} stats={stats} />
            ) : (
              <>
                {album.size > 0 && (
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
                  {[...album.entries()]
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
      {sheet && <CardSheet def={sheet} onClose={() => setSheet(null)} />}
    </div>
  );
}

function RatesPanel({ rates, setRates, stats }: { rates: PackRates; setRates: (r: PackRates) => void; stats: Stats }) {
  const topSum = rates.top.R + rates.top.M + rates.top.X + rates.top.XX || 1;
  const num = (v: string, min = 0, max = 100) => Math.max(min, Math.min(max, Number(v) || 0));
  return (
    <div className="flex flex-col gap-4 text-xs">
      <section>
        <div className="grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1.5">
          <span>{t('ใบต่อส่วน (ชุด / ทุกชุด)')}</span>
          <input type="number" className="w-16 rounded bg-slate-800 px-1" value={rates.size} min={1} max={10} onChange={(e) => setRates({ ...rates, size: num(e.target.value, 1, 10) })} />
          <span>{t('ช่อง U')}</span>
          <input type="number" className="w-16 rounded bg-slate-800 px-1" value={rates.uncommons} min={0} max={rates.size - 1} onChange={(e) => setRates({ ...rates, uncommons: num(e.target.value, 0, rates.size - 1) })} />
          {(['R', 'M', 'X', 'XX'] as const).map((k) => (
            <RateRow key={k} label={`${t('ช่องหายาก')} ${k} %`} value={rates.top[k]} onChange={(v) => setRates({ ...rates, top: { ...rates.top, [k]: num(v) } })} />
          ))}
          <span>{t('ฟอยขาว %')}</span>
          <input type="number" className="w-16 rounded bg-slate-800 px-1" value={rates.foilWhite} step={0.5} onChange={(e) => setRates({ ...rates, foilWhite: num(e.target.value) })} />
          <span>{t('ฟอยรุ้ง %')}</span>
          <input type="number" className="w-16 rounded bg-slate-800 px-1" value={rates.foilRainbow} step={0.5} onChange={(e) => setRates({ ...rates, foilRainbow: num(e.target.value) })} />
          <span>{t('ประกันทุก (ซอง · 0 = ปิด)')}</span>
          <input type="number" className="w-16 rounded bg-slate-800 px-1" value={rates.pity} min={0} max={100} onChange={(e) => setRates({ ...rates, pity: num(e.target.value, 0, 100) })} />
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
              <th className="text-right font-normal">{t('ช่องหายาก')}</th>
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
                <td className="text-right text-slate-400">{k === 'C' || k === 'U' ? '-' : `${((rates.top[k] / topSum) * 100).toFixed(1)}%`}</td>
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

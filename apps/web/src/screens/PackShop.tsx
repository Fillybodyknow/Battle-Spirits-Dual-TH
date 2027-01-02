/**
 * หน้าร้านของหน้าทดลองเปิดซอง (PackLab view 'home' · เจ้าของโปรเจกต์ 2026-12-19 ส่งภาพอ้างอิงหน้าร้าน · หน้าตาออกแบบเอง)
 * แท็บ: แนะนำ (สินค้าใหม่) · ซอง (กล่องบูสเตอร์ / คอลเลกชัน / ทุกชุดรวมกัน) · Structure Deck (แค่โชว์รายการเด็ค · เจ้าของโปรเจกต์กำหนด)
 * Structure Deck = Starter Deck 01–04 + กล่อง SD อื่น (เด็ค 40 ใบที่ Claude จัดให้: packs/structureDecks.ts · การ์ดของกล่องมีป้าย)
 * เรียงกล่องใหม่ล่าสุดขึ้นก่อน (เจ้าของโปรเจกต์ 2026-12-19)
 */
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { cardArt, cardThumb } from '../assets';
import { CardArt } from './shared';
import { askConfirm, notice } from '../components/ConfirmDialog';
import { newDeckId, saveMyDeck, STARTER_DECKS } from '../decks';
import { buyStructure, packsOn, useCollection } from '../packs/collection';
import { PACK_PRICE } from '../packs/economy';
import { MissionStrip } from '../packs/MissionUi';
import { Coin, WalletBar } from '../packs/PackUi';
import { sfx } from '../sfx';
import { t } from '../i18n';
import { cardName } from '../i18n/cards';
import { ALL_SETS, packRarity, type PackPool, type PackRarity, rarityRank } from '../packs/packLogic';
import { highCards, PackBanner } from '../packs/PackBanner';
import { STRUCTURE_DECKS, structureAce, structureCards, structurePrice } from '../packs/structureDecks';
import { db } from '../store';

const RARITY_STYLE: Record<PackRarity, string> = {
  C: 'bg-slate-600 text-slate-100',
  U: 'bg-emerald-700 text-emerald-50',
  R: 'bg-sky-600 text-white',
  M: 'bg-amber-500 text-amber-950',
  X: 'bg-gradient-to-r from-rose-500 via-amber-400 to-sky-400 text-slate-950',
  XX: 'bg-gradient-to-r from-fuchsia-500 via-yellow-300 to-cyan-400 text-slate-950',
};
const rankOf = (cardNo: string) => rarityRank(packRarity(db.find(cardNo)?.rarity) ?? 'C');
/** การ์ดเด่น n ใบ (ระดับสูงก่อน · กระจายทั่วรายการ) */
function topCards(cardNos: string[], n: number): string[] {
  const list = [...new Set(cardNos)].sort((a, b) => rankOf(b) - rankOf(a));
  const best = list.filter((c) => rankOf(c) >= rankOf(list[Math.min(list.length - 1, n * 3)] ?? list[0]!));
  if (best.length <= n) return list.slice(0, n);
  return Array.from({ length: n }, (_, k) => best[Math.floor((k * best.length) / n)]!);
}

/** ภาพการ์ด 3 ใบเฉียงต่อกัน + เส้นคั่นตรงรอยตัด (SVG ยืดตามกล่อง) */
export function ArtStrip({ cards, className = '' }: { cards: string[]; className?: string }) {
  const n = cards.length;
  return (
    <div className={`relative overflow-hidden bg-black/40 ${className}`}>
      {cards.map((no, i) => {
        const w = 100 / n;
        const x0 = i * w;
        const x1 = (i + 1) * w;
        const sk = n > 1 ? 7 : 0;
        const clip = `polygon(${i === 0 ? 0 : x0 + sk}% 0, ${i === n - 1 ? 100 : x1 + sk}% 0, ${i === n - 1 ? 100 : x1 - sk}% 100%, ${i === 0 ? 0 : x0 - sk}% 100%)`;
        return (
          <div key={no + i} className="absolute inset-0" style={{ clipPath: clip }}>
            <img src={cardArt(no) ?? cardThumb(no)} alt="" className="absolute max-w-none object-cover" style={{ left: `${x0 + w / 2}%`, transform: 'translateX(-50%)', top: '-26%', height: '235%', width: 'auto', minWidth: `${w + 14}%`, objectPosition: '50% 20%' }} />
          </div>
        );
      })}
      {n > 1 && (
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
          {cards.slice(1).map((_, i) => {
            const x = ((i + 1) * 100) / n;
            return <line key={i} x1={x + 7} y1={0} x2={x - 7} y2={100} stroke="white" strokeOpacity={0.85} strokeWidth={2.5} vectorEffect="non-scaling-stroke" />;
          })}
        </svg>
      )}
    </div>
  );
}

type DeckItem = { id: string; title: string; price?: number; ace?: string; kind: 'starter' | 'box'; entries: { cardNo: string; count: number; own?: true }[] };

function structureDecks(): DeckItem[] {
  const out: DeckItem[] = Object.entries(STARTER_DECKS).map(([id, d]) => ({ id, title: d.label, kind: 'starter', entries: d.entries.map((e) => ({ cardNo: e.cardNo, count: e.count })) }));
  // กล่อง SD อื่น: เด็ค 40 ใบที่จัดให้ (ใหม่ล่าสุดก่อน) · Starter Deck 01–04 ต่อท้าย
  // กล่องที่การ์ดยังไม่เปิดให้เล่น (HIDDEN_SETS: ไม่อยู่ใน db ของเว็บจริง) = ไม่แสดง
  const boxes: DeckItem[] = STRUCTURE_DECKS.filter((d) => d.entries.every((e) => db.find(e.cardNo))).sort((a, b) => Number(b.id.slice(2)) - Number(a.id.slice(2))).map((d) => ({ id: d.id, title: d.title, price: d.price, ace: d.ace, kind: 'box', entries: d.entries }));
  return [...boxes, ...out.reverse()];
}

type Tab = 'rec' | 'pack' | 'deck';
type PackFilter = 'bs' | 'bsc' | 'all';
/** ตำแหน่งในร้านที่ดูค้างไว้: ออกจากหน้ากล่องแล้วกลับมาที่แท็บ / เมนูย่อย / จุดเลื่อนเดิม (เจ้าของโปรเจกต์ 2027-01-02) */
export interface ShopAt {
  tab: Tab;
  filter: PackFilter;
  /** จุดเลื่อนของแต่ละรายการ */
  scroll: Record<string, number>;
}
export const newShopAt = (): ShopAt => ({ tab: 'rec', filter: 'bs', scroll: {} });

export function PackShop({ pools, packSize, onPickPool, onBack, onAlbum, albumCount, onSheet, openDeck, at }: {
  /** จำไว้ที่หน้าแม่ (PackShop ถูกถอดตอนเข้าหน้ากล่อง) */
  at: ShopAt;
  /** เปิดมาที่ Structure Deck นี้เลย */
  openDeck?: string;
  pools: PackPool[];
  /** ใบต่อซอง */
  packSize: number;
  onPickPool: (set: string) => void;
  onBack: () => void;
  onAlbum: () => void;
  albumCount: number;
  onSheet: (cardNo: string) => void;
}) {
  const [tab, setTab] = useState<Tab>(openDeck ? 'deck' : at.tab);
  const [packFilter, setPackFilter] = useState<PackFilter>(at.filter);
  const list = useRef<HTMLElement>(null);
  const listKey = tab === 'pack' ? `pack-${packFilter}` : tab;
  useLayoutEffect(() => {
    at.tab = tab;
    at.filter = packFilter;
    if (list.current) list.current.scrollTop = at.scroll[listKey] ?? 0;
  }, [at, tab, packFilter, listKey]);
  const decks = useMemo(structureDecks, []);
  const [deck, setDeck] = useState<DeckItem | null>(() => decks.find((d) => d.id === openDeck) ?? null);
  const wallet = useCollection((s) => s.wallet);
  const [busy, setBusy] = useState(false);
  const ace = packsOn && deck?.kind === 'box' ? structureAce(deck) : null;
  const has = (d: DeckItem) => d.kind === 'starter' || !!wallet?.bought.includes(d.id);
  /** ซื้อ Structure Deck: การ์ดเข้าคอลเลกชัน + เด็คเข้า "เด็คของฉัน" */
  const buy = async (d: DeckItem) => {
    if (!(await askConfirm(t('ซื้อ {title} ราคา {n} Eternal Coin?', { title: d.title, n: structurePrice(d) }), { confirm: t('ซื้อ') }))) return;
    setBusy(true);
    try {
      await buyStructure(d.id);
      saveMyDeck({ id: newDeckId(), name: d.title, entries: structureCards(d), updated: Date.now() });
      sfx('activate');
      void notice(t('ได้ {title} แล้ว · เด็คอยู่ใน "เด็คของฉัน"', { title: d.title }));
    } catch (e) {
      void notice((e as Error).message);
    }
    setBusy(false);
  };
  const boxes = pools.filter((p) => p.set !== ALL_SETS);
  const newest = [...boxes].filter((p) => /^BS\d+$/.test(p.set)).at(-1) ?? boxes.at(-1) ?? pools[0]!;
  const newestDeck = decks[0];
  const poolCards = (p: PackPool) => (['XX', 'X', 'M', 'R'] as const).flatMap((r) => p.byRarity[r]);
  const poolTitle = (p: PackPool) => (p.set === ALL_SETS ? t('ทุกชุดรวมกัน') : p.set);
  const poolDesc = (p: PackPool) =>
    p.set === ALL_SETS
      ? t('รวมการ์ดจากทุกชุดในเกม {n} ใบ · X-Rare {x} ใบ · XX {xx} ใบ', { n: p.total, x: p.byRarity.X.length, xx: p.byRarity.XX.length })
      : t('บูสเตอร์ชุด {set} รวมการ์ด {n} ใบ · X-Rare {x} ใบ · XX {xx} ใบ · Master Rare {m} ใบ', { set: p.set, n: p.total, x: p.byRarity.X.length, xx: p.byRarity.XX.length, m: p.byRarity.M.length });
  const shownPools = !packsOn && packFilter === 'all' ? pools.filter((p) => p.set === ALL_SETS) : boxes.filter((p) => (packFilter === 'bsc' ? p.set.startsWith('BSC') : !p.set.startsWith('BSC'))).reverse();

  const PackTile = ({ p, big }: { p: PackPool; big?: boolean }) => (
    <button className="group flex flex-col overflow-hidden rounded-md bg-black/55 text-left ring-1 ring-white/15 transition hover:-translate-y-0.5 hover:ring-lime-300" onClick={() => onPickPool(p.set)}>
      <div className={`px-4 py-2 font-bold ${big ? 'bg-gradient-to-r from-fuchsia-700 to-violet-700 text-xl' : 'text-lg'}`}>{poolTitle(p)}</div>
      <div className="relative">
        {big ? <PackBanner cards={highCards(p)} className="h-[min(38vh,340px)]" /> : <ArtStrip cards={topCards(poolCards(p), 3)} className="h-32" />}
        <span className="absolute top-1.5 left-2 rounded bg-black/60 px-1.5 text-xs font-bold text-amber-300">BOOSTER PACK</span>
        {big && <span className="absolute top-3 right-3 rounded bg-black/70 px-3 py-1 text-lg font-black text-lime-300">{t('1 ซอง')} · {packsOn ? `${PACK_PRICE} ${'Coin'}` : t('{n} ใบ', { n: packSize })}</span>}
      </div>
      {!big && (
        <>
          <div className="line-clamp-2 min-h-[2.5rem] px-4 pt-2 text-xs leading-snug text-slate-300">{poolDesc(p)}</div>
          <div className="flex justify-center py-2.5">
            <span className="rounded bg-white/10 px-4 py-1 text-sm font-bold group-hover:bg-lime-300 group-hover:text-slate-900">
              {t('1 ซอง')} · {packsOn ? `${PACK_PRICE} ${'Coin'}` : t('{n} ใบ', { n: packSize })}
            </span>
          </div>
        </>
      )}
    </button>
  );
  const DeckTile = ({ d }: { d: DeckItem }) => {
    const total = d.entries.reduce((s, e) => s + e.count, 0);
    const top = topCards(
      d.entries.map((e) => e.cardNo),
      3,
    );
    const lead = top[0] ? db.find(top[0]) : undefined;
    return (
      <button className="group flex flex-col overflow-hidden rounded-md bg-black/55 text-left ring-1 ring-white/15 transition hover:-translate-y-0.5 hover:ring-lime-300" onClick={() => setDeck(d)}>
        <div className="px-4 py-2 text-lg font-bold">{d.title}</div>
        <div className="relative">
          <ArtStrip cards={top} className="h-32" />
          <span className="absolute top-1.5 left-2 rounded bg-black/60 px-1.5 text-xs font-bold text-sky-300">STRUCTURE DECK</span>
        </div>
        <div className="line-clamp-2 min-h-[2.5rem] px-4 pt-2 text-xs leading-snug text-slate-300">
          {t('เด็คสำเร็จรูป {n} ใบ พร้อมเล่นได้ทันที', { n: total })}
          {lead && ` · ${cardName(lead)}`}
        </div>
        <div className="flex justify-center py-2.5">
          <span className="rounded bg-white/10 px-4 py-1 text-sm font-bold group-hover:bg-lime-300 group-hover:text-slate-900">{!packsOn ? t('ดูรายการเด็ค') : has(d) ? t('มีแล้ว') : `${structurePrice(d)} ${'Coin'}`}</span>
        </div>
      </button>
    );
  };

  const side: { key: string; label: string; on: boolean; go: () => void }[] =
    tab === 'rec'
      ? [{ key: 'new', label: t('สินค้าใหม่'), on: true, go: () => {} }]
      : tab === 'pack'
        ? [
            { key: 'bs', label: t('บูสเตอร์'), on: packFilter === 'bs', go: () => setPackFilter('bs') },
            { key: 'bsc', label: t('คอลเลกชัน'), on: packFilter === 'bsc', go: () => setPackFilter('bsc') },
            ...(packsOn ? [] : [{ key: 'all', label: t('ทุกชุดรวมกัน'), on: packFilter === 'all', go: () => setPackFilter('all') }]),
          ]
        : [{ key: 'deck', label: 'Structure Deck', on: true, go: () => {} }];

  return (
    <div className="absolute inset-0 flex flex-col" style={{ background: 'linear-gradient(135deg, #0b1030 0%, #19205a 45%, #0a0c24 100%)' }}>
      <div className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'repeating-linear-gradient(120deg, #fff 0 1px, transparent 1px 46px)' }} />
      <header className="relative z-10 flex items-center gap-3 border-b border-white/10 px-6 py-3">
        <button className="flex h-9 w-9 items-center justify-center rounded-full bg-lime-300 text-lg font-black text-slate-900 hover:bg-lime-200" onClick={onBack} title={t('กลับ')}>
          ‹
        </button>
        <div className="text-xl font-bold">{t('ร้านค้า')}</div>
        {!packsOn && (
          <>
            <span className="rounded bg-amber-500/90 px-1.5 text-[10px] font-bold text-amber-950">{t('ทดสอบ')}</span>
            <span className="text-xs text-slate-400">{t('ใช้ทดสอบเท่านั้น: ไม่มีเหรียญ ไม่บันทึกการ์ด ไม่กระทบเด็คและออนไลน์ ปิดหน้า = ผลหาย')}</span>
          </>
        )}
        <WalletBar className="ml-auto" />
        <button className={`${packsOn ? '' : 'ml-auto'} rounded-lg bg-white/10 px-3 py-1.5 text-sm hover:bg-white/20`} onClick={onAlbum}>
          {packsOn ? t('การ์ดที่มี ({n})', { n: albumCount }) : t('การ์ดที่ได้ ({n})', { n: albumCount })}
        </button>
      </header>
      {/* แท็บ */}
      <nav className="relative z-10 flex gap-4 px-24 pt-5">
        {(
          [
            ['rec', t('แนะนำ')],
            ['pack', t('ซอง')],
            ['deck', 'Structure Deck'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            className={`flex-1 border-b-4 py-2.5 text-lg font-bold transition [clip-path:polygon(4%_0,100%_0,100%_100%,0_100%,0_18%)] ${tab === k ? 'border-lime-200 bg-lime-300 text-slate-900' : 'border-lime-300/70 bg-slate-800/80 text-white hover:bg-slate-700'}`}
            onClick={() => setTab(k)}
          >
            {label}
          </button>
        ))}
      </nav>
      <div className="relative z-10 flex min-h-0 flex-1 gap-8 px-24 py-5">
        {/* เมนูย่อย */}
        <aside className="flex w-56 shrink-0 flex-col gap-2">
          {side.map((s) => (
            <button key={s.key} className={`px-4 py-3 text-left font-bold ${s.on ? 'bg-lime-300 text-slate-900 ring-2 ring-lime-200' : 'bg-slate-800/80 text-white hover:bg-slate-700'}`} onClick={s.go}>
              {s.label}
            </button>
          ))}
        </aside>
        {/* รายการสินค้า */}
        <main ref={list} data-shop-list className="min-h-0 flex-1 overflow-y-auto pr-2" onScroll={(e) => (at.scroll[listKey] = e.currentTarget.scrollTop)}>
          {tab === 'rec' && (
            <div className="flex flex-col gap-4">
              <MissionStrip />
              <h2 className="border-l-4 border-white/40 pl-2 text-lg font-bold">{t('สินค้าใหม่')}</h2>
              <PackTile p={newest} big />
              <div className="grid grid-cols-2 gap-4">
                {packsOn ? decks[1] && <DeckTile d={decks[1]} /> : <PackTile p={pools[0]!} />}
                {newestDeck && <DeckTile d={newestDeck} />}
              </div>
            </div>
          )}
          {tab === 'pack' && (
            <div className="flex flex-col gap-3">
              <h2 className="border-l-4 border-white/40 pl-2 text-lg font-bold">{side.find((s) => s.on)?.label}</h2>
              <div className="grid grid-cols-3 gap-4">
                {shownPools.map((p) => (
                  <PackTile key={p.set} p={p} />
                ))}
              </div>
            </div>
          )}
          {tab === 'deck' && (
            <div className="flex flex-col gap-3">
              <h2 className="border-l-4 border-white/40 pl-2 text-lg font-bold">Structure Deck</h2>
              <div className="grid grid-cols-3 gap-4">
                {decks.map((d) => (
                  <DeckTile key={d.id} d={d} />
                ))}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* รายการเด็ค */}
      {deck && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/70 p-8" onClick={() => setDeck(null)}>
          <div className="flex max-h-full w-full max-w-[1100px] flex-col overflow-hidden rounded-xl bg-slate-900 ring-1 ring-white/15" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3 border-b border-white/10 px-5 py-3">
              <div className="text-lg font-black">{deck.title}</div>
              <div className="text-sm text-slate-400">
                {t('เด็คสำเร็จรูป {n} ใบ พร้อมเล่นได้ทันที', { n: deck.entries.reduce((s, e) => s + e.count, 0) })}
                {ace && <span className="ml-2 font-bold text-fuchsia-200">{t('มีฟอยรุ้ง 1 ใบ')}</span>}
                {deck.kind === 'box' && <span className="ml-2 text-amber-300/90">{t('ป้าย {box} = การ์ดของกล่องนี้ · ที่เหลือจัดเติมจากชุดอื่น', { box: deck.id })}</span>}
              </div>
              {packsOn && (
                <button
                  data-buy-deck
                  className="ml-auto flex h-10 shrink-0 items-center gap-2 rounded-md whitespace-nowrap bg-lime-300 px-5 font-black text-slate-900 hover:bg-lime-200 disabled:bg-white/10 disabled:text-slate-300"
                  disabled={busy || !wallet || has(deck) || wallet.coins < structurePrice(deck)}
                  onClick={() => void buy(deck)}
                >
                  {has(deck) ? t('มีแล้ว') : <>{t('ซื้อ')} <Coin /> {structurePrice(deck)}</>}
                </button>
              )}
              <button className={`${packsOn ? '' : 'ml-auto'} rounded bg-white/10 px-3 py-1 text-sm hover:bg-white/20`} onClick={() => setDeck(null)}>
                {t('ปิด')}
              </button>
            </div>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] content-start gap-2 overflow-y-auto p-4">
              {[...deck.entries]
                .sort((a, b) => {
                  const da = db.find(a.cardNo);
                  const dbb = db.find(b.cardNo);
                  return (da?.cost ?? 0) - (dbb?.cost ?? 0) || rankOf(b.cardNo) - rankOf(a.cardNo);
                })
                .map((e) => {
                  const r = packRarity(db.find(e.cardNo)?.rarity);
                  return (
                    <button key={e.cardNo} className="relative transition hover:-translate-y-0.5" onClick={() => onSheet(e.cardNo)} title={db.find(e.cardNo) ? cardName(db.find(e.cardNo)!) : e.cardNo}>
                      <CardArt thumb cardNo={e.cardNo} foil={e.cardNo === ace ? 'rainbow' : null} className="aspect-[0.686] w-full rounded" />
                      {e.cardNo === ace && <span className="absolute inset-x-1 bottom-7 rounded bg-black/80 text-center text-[11px] font-black text-fuchsia-200">{t('ฟอยรุ้ง')} ×1</span>}
                      {r && <span className={`absolute top-1 right-1 rounded px-1 text-[10px] font-black ${RARITY_STYLE[r]}`}>{r}</span>}
                      {e.count > 1 && <span className="absolute bottom-1 left-1 rounded bg-black/80 px-1.5 text-sm font-black">×{e.count}</span>}
                      {e.own && <span className="absolute top-1 left-1 rounded bg-sky-500 px-1 text-[10px] font-black text-white">{deck.id}</span>}
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

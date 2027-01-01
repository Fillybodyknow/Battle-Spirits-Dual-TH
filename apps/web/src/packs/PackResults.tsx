/** หน้าสรุปหลังเปิดซอง: การ์ดที่ได้ (ซ้าย · ใบซ้ำรวมเป็น ×N) + สรุปรอบนี้และปุ่ม (ขวา) */
import { useState, type ReactNode } from 'react';
import type { Foil } from '@bs/cards';
import { cardThumb } from '../assets';
import { RARITY_BADGE } from '../format';
import { lightFx } from '../gfx';
import { t } from '../i18n';
import { cardName } from '../i18n/cards';
import { db } from '../store';
import { ownedOf, packsOn, useCollection } from './collection';
import { PACK_RARITIES, rarityRank, type MixedCard, type PackRarity } from './packLogic';

type Pulled = MixedCard & { fresh?: boolean };
type Group = Pulled & { n: number };
const LABEL: Record<PackRarity, string> = { C: 'Common', U: 'Uncommon', R: 'Rare', M: 'Master Rare', X: 'X-Rare', XX: 'XX-Rare' };
/** แสงรอบการ์ดหายาก */
const GLOW: Partial<Record<PackRarity, string>> = { M: '0 0 10px rgba(232,121,249,0.55)', X: '0 0 0 2px #fbbf24, 0 0 16px rgba(251,146,60,0.8)', XX: '0 0 0 2px #f0abfc, 0 0 22px rgba(217,70,239,0.95)' };
const Badge = ({ r }: { r: PackRarity }) => <span className={`rounded px-1.5 text-xs leading-[18px] font-black ${RARITY_BADGE[rarityRank(r) + 1]}`}>{r}</span>;

/** ใบเดียวกันแบบเดียวกันในกลุ่มเดียวกัน = ช่องเดียว · เรียงหายากก่อน แล้วฟอย */
function group(cards: readonly Pulled[]): Group[] {
  const by = new Map<string, Group>();
  for (const c of cards) {
    const k = `${c.cardNo}|${c.foil ?? ''}`;
    const g = by.get(k);
    if (!g) by.set(k, { ...c, n: 1 });
    else {
      g.n++;
      g.fresh ||= c.fresh;
    }
  }
  const foil = (c: Pulled) => (c.foil === 'rainbow' ? 2 : c.foil ? 1 : 0);
  return [...by.values()].sort((a, b) => rarityRank(b.rarity) - rarityRank(a.rarity) || foil(b) - foil(a) || Number(!!b.fresh) - Number(!!a.fresh));
}

export function PackResults({ cards, packs, set, setLabel, color, note, pityLeft, xxLeft, again, onSheet, onDone }: {
  cards: readonly Pulled[];
  packs: number;
  set: string;
  setLabel: string;
  color: string;
  note?: string;
  /** อีกกี่ซองถึงประกัน X */
  pityLeft: number | null;
  /** อีกกี่ซองถึงประกัน XX (ชุดไม่มี XX = null) */
  xxLeft: number | null;
  /** ปุ่มเปิดอีกเท่าเดิม */
  again: { price: ReactNode; disabled: boolean; run: () => void };
  onSheet: (cardNo: string, foil?: Foil) => void;
  onDone: () => void;
}) {
  const owned = useCollection((s) => s.cards);
  const [showOwned, setShowOwned] = useState(false);
  const fresh = new Set(cards.filter((c) => c.fresh).map((c) => c.cardNo)).size;
  const count = (r: PackRarity) => cards.filter((c) => c.rarity === r).length;
  const foils = (f: string) => cards.filter((c) => c.foil === f).length;
  const still = lightFx();
  let idx = 0;
  const row = (label: ReactNode, v: ReactNode) => (
    <div className="flex items-center justify-between border-b border-white/10 py-1.5">
      <span className="flex items-center gap-2">{label}</span>
      <b className="text-base tabular-nums">{v}</b>
    </div>
  );
  return (
    <div data-pack-results className="absolute inset-0 flex flex-col" style={{ background: `radial-gradient(ellipse at 20% 0%, ${color}40, transparent 55%), linear-gradient(135deg, #0b1030 0%, #131843 45%, #080a1e 100%)` }}>
      <header className="flex items-center gap-4 border-b border-white/10 px-6 py-3">
        <div>
          <div className="text-[11px] leading-none font-bold tracking-[0.35em] text-lime-300">PACK RESULTS</div>
          <h2 className="mt-1 text-2xl leading-tight font-black">{t('ผลการเปิดซอง')}</h2>
        </div>
        {note && <span className="text-xs text-amber-300">{note}</span>}
        {packsOn && (
          <button
            type="button"
            data-show-owned
            aria-pressed={showOwned}
            onClick={() => setShowOwned(!showOwned)}
            className={`ml-auto h-11 rounded-full px-5 text-sm font-bold ring-1 transition ${showOwned ? 'bg-lime-300 text-slate-950 ring-lime-300' : 'bg-black/40 text-white ring-white/40 hover:bg-white/15'}`}
          >
            {t('แสดงจำนวนที่มี')}
          </button>
        )}
      </header>
      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-4">
          {(['set', 'all'] as const).map((src) => {
            const list = group(cards.filter((c) => c.src === src));
            return (
              <section key={src}>
                <h3 className="mb-2 flex items-center gap-2 text-sm font-bold">
                  <span className={`h-4 w-1.5 rounded ${src === 'set' ? 'bg-amber-400' : 'bg-violet-300'}`} />
                  {src === 'set' ? setLabel : t('ทุกชุดรวมกัน')}
                  <span className="font-normal text-slate-400">({cards.filter((c) => c.src === src).length})</span>
                </h3>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-x-4 gap-y-3">
                  {list.map((c) => {
                    const def = db.find(c.cardNo);
                    const have = ownedOf(owned, c.cardNo)[0];
                    return (
                      <button
                        key={`${c.cardNo}${c.foil ?? ''}`}
                        type="button"
                        title={def && cardName(def)}
                        onClick={() => onSheet(c.cardNo, c.foil)}
                        className="text-left transition-transform hover:-translate-y-1"
                        style={still ? undefined : { animation: `pk-pop 0.32s ease-out ${Math.min(idx++, 24) * 28}ms both` }}
                      >
                        <span className="mb-1 flex h-[18px] items-center justify-between">
                          <span className="text-[13px] leading-none font-black text-lime-300">{packsOn && c.fresh ? 'NEW' : ''}</span>
                          <Badge r={c.rarity} />
                        </span>
                        <span className="relative block rounded-md" style={{ boxShadow: GLOW[c.rarity] }}>
                          <img src={cardThumb(c.cardNo)} className="block aspect-[0.686] w-full rounded-md object-cover" alt="" loading="lazy" decoding="async" />
                          {c.foil && <span className={`foil foil-${c.foil} pointer-events-none absolute inset-0 rounded-md`} />}
                          {c.foil && <span className={`absolute top-1 left-1 rounded px-1 text-[11px] font-black text-slate-950 ${c.foil === 'rainbow' ? 'bg-gradient-to-r from-fuchsia-300 via-amber-200 to-cyan-300' : 'bg-slate-100'}`}>{c.foil === 'rainbow' ? t('ฟอยรุ้ง') : t('ฟอยขาว')}</span>}
                          {c.n > 1 && <span className="absolute right-1 bottom-1 rounded bg-slate-950/90 px-1.5 text-sm font-black text-white">×{c.n}</span>}
                          {showOwned && (
                            <span className="absolute inset-x-0 top-1/2 -translate-y-1/2 bg-slate-950/90 py-1 text-center text-sm font-bold text-white">
                              {t('มี')} <b className="text-lime-300">{have}</b>
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
        <aside className="flex w-[290px] shrink-0 flex-col border-l border-white/10 bg-black/35">
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-5 text-sm">
            <div>
              <div className="text-xl font-black">{set}</div>
              <div className="text-slate-300">{t('{p} ซอง · {n} ใบ', { p: packs, n: cards.length })}</div>
            </div>
            {packsOn && <div data-new-count className="rounded-md bg-lime-300 px-3 py-1.5 text-base font-black text-slate-950">{t('การ์ดใหม่ {n} แบบ', { n: fresh })}</div>}
            <div>
              {[...PACK_RARITIES].reverse().filter(count).map((r) => (
                <div key={r}>{row(<><Badge r={r} /> {LABEL[r]}</>, count(r))}</div>
              ))}
              {foils('rainbow') > 0 && row(t('ฟอยรุ้ง'), foils('rainbow'))}
              {foils('white') > 0 && row(t('ฟอยขาว'), foils('white'))}
            </div>
            {pityLeft != null && <div className="text-sm font-bold text-lime-300">{t('ประกัน X-Rare ขึ้นไปของชุดนี้ภายใน {n} ซอง', { n: pityLeft })}</div>}
            {xxLeft != null && <div className="text-sm font-bold text-fuchsia-300">{t('ประกัน XX-Rare ของชุดนี้ภายใน {n} ซอง', { n: xxLeft })}</div>}
          </div>
          <div className="flex flex-col gap-2 border-t border-white/10 p-4">
            <button type="button" data-again disabled={again.disabled} onClick={again.run} className="flex h-14 flex-col items-center justify-center rounded-lg bg-white/10 font-black text-white ring-1 ring-white/30 enabled:hover:bg-white/20 disabled:opacity-40">
              {t('เปิดอีก {n} ซอง', { n: packs })}
              {again.price}
            </button>
            <button type="button" data-results-done onClick={onDone} className="h-12 rounded-lg bg-lime-300 text-lg font-black text-slate-950 hover:bg-lime-200">
              {t('เสร็จ')}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}

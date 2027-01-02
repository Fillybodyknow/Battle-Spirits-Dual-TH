/**
 * แผงการ์ดในหน้าจัดเด็ค (เจ้าของโปรเจกต์ส่งแนวการจัดวาง 2027-01-01): หัวสีการ์ด + ภาพเล็ก + ข้อมูลข้าง ๆ → ข้อความเอฟเฟกต์ได้ที่เต็ม → ปุ่มล่าง
 * ปุ่ม +1 / −1 เด็ค และ ย่อย / สร้าง (ระบบคอลเลกชัน) อยู่ล่างสุดเสมอ ไม่เลื่อนตามข้อความ
 */
import { useState, type ReactNode } from 'react';
import { BAN_LABEL, BANLIST, deckName, rarityOf } from '@bs/cards';
import { GEM_IMG, REDUCE_IMG } from '../assets';
import { COLOR_LABEL, RARITY_BADGE, TYPE_LABEL } from '../format';
import { t, tr } from '../i18n';
import { cardName, familyName } from '../i18n/cards';
import { CraftParade, CraftStage } from '../packs/CraftFx';
import { CraftButtons, OwnCounts, useOwn } from '../packs/PackUi';
import type { Finish } from '../packs/economy';
import { CardArt } from '../screens/shared';
import { db } from '../store';
import { braveBps, CardEffectList } from './CardDetail';
import { CardSheet } from './CardSheet';

const BAND: Record<string, string> = { red: '#b91c1c', purple: '#7e22ce', green: '#15803d', white: '#64748b', yellow: '#a16207', blue: '#0369a1' };

export function CardBrief({ cardNo, finish, onFinish, onFind, deckButtons, className = '' }: { cardNo: string; /** ไปหน้าซองที่มีการ์ดใบนี้ */ onFind?: (cardNo: string) => void; finish: Finish; onFinish: (f: Finish) => void; deckButtons: ReactNode; className?: string }) {
  const def = db.get(cardNo);
  const own = useOwn(cardNo, finish, onFinish);
  const [zoom, setZoom] = useState(false);
  const r = rarityOf(def.rarity);
  const ban = BANLIST.cards[deckName(def.name)];
  const reduce = Object.entries(def.reduction) as [string, number][];
  const gems = (Object.entries(def.symbols) as [string, number][]).filter(([, n]) => n > 0);
  const cond = (def.summonCondition as { text?: string } | undefined)?.text;
  const [c1, c2] = [BAND[def.colors[0] ?? 'white']!, BAND[def.colors[1] ?? def.colors[0] ?? 'white']!];
  return (
    <aside data-card-brief={cardNo} className={`hud-panel flex flex-col overflow-hidden rounded-xl ${className}`}>
      <h2 className="flex min-h-11 items-center px-3 py-1.5 text-[17px] leading-tight font-black text-white select-text [text-shadow:0_1px_3px_rgba(0,0,0,0.7)]" style={{ background: `linear-gradient(100deg, ${c1}, ${c2} 62%, transparent)` }}>
        {cardName(def)}
      </h2>
      <div className="flex gap-3 p-3">
        <button type="button" onClick={() => setZoom(true)} title={t('แตะเพื่อดูการ์ดเต็มใบ')} className="group relative w-[116px] shrink-0 cursor-zoom-in self-start rounded-lg">
          <CardArt cardNo={cardNo} foil={finish === 'plain' ? null : finish} className="aspect-[0.686] w-full shadow-xl" />
          <CraftStage cardNo={cardNo} />
          <span className="pointer-events-none absolute right-1 bottom-1 rounded-full bg-black/75 px-2 py-0.5 text-[11px] font-bold text-white ring-1 ring-white/30">{t('ขยาย')}</span>
        </button>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {r && <span className={`rounded px-1.5 text-xs font-black ${RARITY_BADGE[r.rank]}`}>{r.code}</span>}
            <span className="text-sm font-bold text-white">{TYPE_LABEL[def.type]}</span>
            {ban !== undefined && <span className="rounded bg-red-600 px-1.5 text-xs font-black text-white">{tr(BAN_LABEL[ban])}</span>}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-2xl leading-none font-black text-white tabular-nums" title={t('คอสต์ {n}', { n: def.cost })}>{def.cost}</span>
            <span className="flex flex-wrap gap-0.5">
              {reduce.flatMap(([c, n]) => Array.from({ length: n }, (_, i) => (REDUCE_IMG[c] ?? GEM_IMG[c]) && <img key={`${c}${i}`} src={REDUCE_IMG[c] ?? GEM_IMG[c]} alt="" className="h-4 w-4 object-contain" draggable={false} />))}
            </span>
          </div>
          <div className="text-xs text-slate-300">{def.colors.map((c) => COLOR_LABEL[c]).join(' / ')}</div>
          <div data-card-gems className="flex items-center gap-1.5 text-xs text-slate-300">
            {t('เจ็ม')}
            <span className="flex flex-wrap items-center gap-0.5">
              {gems.length ? gems.flatMap(([c, n]) => Array.from({ length: n }, (_, i) => <img key={`${c}${i}`} src={GEM_IMG[c]} alt={COLOR_LABEL[c as keyof typeof COLOR_LABEL] ?? c} className="h-[18px] w-[18px] object-contain" draggable={false} />)) : '-'}
            </span>
          </div>
          <OwnCounts own={own} />
        </div>
      </div>
      {/* หลายเผ่า = ขึ้นบรรทัดใหม่ ไม่ตัดท้าย (จอสัมผัสชี้ดูข้อความเต็มไม่ได้) · ไม่ตัดกลางชื่อเผ่า */}
      <div data-card-family className="shrink-0 border-y border-white/10 bg-black/30 px-3 py-1 text-xs leading-relaxed font-bold text-slate-200">
        {def.cardNo}
        {def.family.map((x, i) => (
          <span key={x}>
            {i ? ' / ' : ' · '}
            <span className="inline-block">{familyName(x)}</span>
          </span>
        ))}
      </div>
      <div key={cardNo} className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3 select-text">
        {cond && <p className="rounded bg-amber-900/40 px-2 py-1 text-sm leading-relaxed text-amber-100">{t('เงื่อนไขอัญเชิญ')}: {familyName(cond)}</p>}
        {(def.levels.length > 0 || braveBps(def).length > 0) && (
          <div className="flex flex-wrap gap-1 text-xs tabular-nums">
            {def.levels.map((l) => (
              <span key={l.level} className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-200">
                <b className="text-yellow-300">Lv{l.level}</b> Core {l.cores}
                {l.bp !== undefined && <> · {l.bp.toLocaleString()}</>}
              </span>
            ))}
            {braveBps(def).map((b) => (
              <span key={b.label} className="rounded bg-red-800 px-1.5 py-0.5 text-white">
                {b.label} +{b.bp.toLocaleString()}
              </span>
            ))}
          </div>
        )}
        <CardEffectList def={def} />
      </div>
      <div className="flex flex-col gap-2 border-t border-white/10 bg-black/30 p-3">
        {deckButtons}
        <CraftButtons key={cardNo + finish} own={own} cardNo={cardNo} onFind={onFind} />
      </div>
      <CraftParade />
      {zoom && <CardSheet def={def} foil={finish === 'plain' ? null : finish} onClose={() => setZoom(false)} />}
    </aside>
  );
}

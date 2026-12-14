import { t } from '../i18n';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { portalRoot } from '../portal';
import { BAN_LABEL, BANLIST, deckName, rarityOf, type TextEffect } from '@bs/cards';
import { COLOR_LABEL, RARITY_BADGE, TYPE_LABEL } from '../format';
import { db } from '../store';
import { CardArt } from '../screens/shared';
import { AbilityText, AccelHeader, accelSplit, AdventHeader, adventSplit, BraveSection, braveSectionAt, BurstText, FlashKeywordBadge, hasTypeChips, MagicTypeChip, shownEffect, splitBurst } from './CardInspector';
import { cardName, familyName } from '../i18n/cards';

/** ดูการ์ดเต็มใบ: ภาพใหญ่เต็มความสูงจอ แตะที่ไหนก็ได้ / Esc = ปิด (ผู้เล่นขอในหน้าจัดเด็ค) */
function CardZoom({ cardNo, onClose }: { cardNo: string; onClose: () => void }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[200] flex cursor-zoom-out items-center justify-center bg-black/80 p-4 backdrop-blur-sm" onClick={onClose}>
      <CardArt cardNo={cardNo} className="h-[min(92vh,calc(92vw*88/63))] w-auto max-w-[92vw] shadow-[0_0_60px_rgba(0,0,0,0.8)]" />
      <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-3 py-1 text-xs text-slate-200">{t('แตะเพื่อปิด')}</div>
    </div>,
    portalRoot(),
  );
}

/** แผงรายละเอียดการ์ด (ภาพ, ระดับ, ประเภท/สี/คอสต์, เลเวล, เอฟเฟกต์) ใช้ในหน้าดูเด็คและหน้าจัดเด็ค */
export function CardDetail({ cardNo, className = 'w-[360px]' }: { cardNo: string; className?: string }) {
  const def = db.get(cardNo);
  const focus = cardNo;
  const [zoom, setZoom] = useState(false);
  return (
    // select-text: ก๊อปชื่อ/ข้อความการ์ดได้ (ไว้ค้นหาการ์ด · ผู้เล่นขอ)
    <aside className={`hud-panel flex ${className} shrink-0 select-text flex-col gap-3 overflow-y-auto rounded-xl p-4`}>
      <button
        type="button"
        onClick={() => setZoom(true)}
        title={t('แตะเพื่อดูการ์ดเต็มใบ')}
        className="group relative mx-auto block cursor-zoom-in rounded-xl focus-visible:outline-2 focus-visible:outline-cyan-300"
      >
        <CardArt cardNo={focus} className="w-60 shadow-2xl" />
        <span className="pointer-events-none absolute right-1.5 bottom-1.5 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-bold text-white opacity-80 ring-1 ring-white/30 transition-opacity group-hover:opacity-100">
          {t('ขยาย')}
        </span>
      </button>
      {zoom && <CardZoom cardNo={focus} onClose={() => setZoom(false)} />}
      <div>
        <div className="text-xl font-black text-white">{cardName(def)}</div>
        {(() => {
          const r = rarityOf(def.rarity);
          return r ? <span className={`my-1 inline-block rounded px-1.5 text-xs font-black ${RARITY_BADGE[r.rank]}`}>{r.code} · {r.label}</span> : null;
        })()}
        {BANLIST.cards[deckName(def.name)] !== undefined && (
          <span className={`my-1 ml-1 inline-block rounded px-1.5 text-xs font-black bg-red-600 text-white`}>
            Banlist · {BAN_LABEL[BANLIST.cards[deckName(def.name)]!]}
          </span>
        )}
        <div className="text-xs text-slate-400">
          {TYPE_LABEL[def.type]} · {def.colors.map((c) => COLOR_LABEL[c]).join('/')} · {t('คอสต์ {n}', { n: def.cost })}
          {def.family.length > 0 && <> · {def.family.map((x) => familyName(x)).join(' / ')}</>}
        </div>
      </div>
      {/* อัลติเมท: 《เงื่อนไขอัญเชิญ: ...》 */}
      {(def.summonCondition as { text?: string } | undefined)?.text && (
        <div className="rounded-lg bg-amber-900/30 px-3 py-2 ring-1 ring-amber-400/30">
          <div className="mb-0.5 text-[11px] font-bold text-amber-300">{t('เงื่อนไขอัญเชิญ')}</div>
          <p className="text-[15px] leading-relaxed text-amber-100">{familyName((def.summonCondition as { text: string }).text)}</p>
        </div>
      )}
      {def.levels.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {def.levels.map((l) => (
            <span key={l.level} className="rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-200">
              Lv{l.level} · Core {l.cores}
              {l.bp !== undefined && <> · BP {l.bp.toLocaleString()}</>}
            </span>
          ))}
        </div>
      )}
      <div className="flex flex-col gap-2">
        {hasTypeChips(def) && (
          <div>
            <MagicTypeChip def={def} />
          </div>
        )}
        {/* ป้ายเลเวล/จังหวะ + เน้นคำสำคัญ แบบเดียวกับหน้าดูการ์ดในเกม (CardInspector) */}
        {(def.effects as TextEffect[]).map((raw, i, _all, e = shownEffect(def, raw, i), accel = accelSplit(e), advent = adventSplit(e)) => [
          i === braveSectionAt(def) && <BraveSection key="brave" def={def} />,
          <div key={i} className="rounded-lg bg-black/30 p-2">
            {(e.levels || e.timing || e.keyword || e.flash || e.granted || e.hand || e.whileBraved) && (
              <div className="mb-1 flex flex-wrap items-center gap-1">
                {e.levels?.map((l) => (
                  <span key={l} className="rounded bg-yellow-300 px-1 text-[10px] font-bold text-slate-900">
                    Lv{l}
                  </span>
                ))}
                {e.timing && (e.timing !== 'burst' || !splitBurst(e.text)) && (
                  <span className={`rounded px-1 text-[10px] font-bold text-white ${e.timing === 'burst' ? 'bg-orange-600' : 'bg-indigo-600'}`}>
                    {e.timing === 'burst' ? 'Burst' : e.timing === 'main' ? 'Main' : 'Flash'}
                  </span>
                )}
                {!e.timing && !accel && !advent && (e.keyword || e.flash) && <FlashKeywordBadge keyword={e.keyword} />}
                {accel && <AccelHeader a={accel} />}
                {/* BS30 Advent: แถบหัวแบบบนการ์ดจริง (เหมือนแผงรายละเอียดการ์ดในเกม) */}
                {advent && <AdventHeader a={advent} />}
                {e.granted && <span className="rounded bg-teal-600 px-1 text-[10px] font-bold text-white">{t('ผู้รวมร่างได้รับ')}</span>}
                {e.hand && <span className="rounded bg-sky-700 px-1 text-[10px] font-bold text-white">{t('บนมือ')}</span>}
                {e.whileBraved && <span className="rounded bg-teal-600 px-1 text-[10px] font-bold text-white">{t('ขณะรวมร่าง')}</span>}
              </div>
            )}
            <p className="text-[15px] leading-relaxed text-sky-200">
              {e.timing === 'burst' ? <BurstText text={e.text} /> : <AbilityText text={accel ? accel.body : advent ? advent.body : e.text} />}
            </p>
          </div>,
        ])}
        {braveSectionAt(def) === def.effects.length && <BraveSection def={def} />}
      </div>
    </aside>
  );
}

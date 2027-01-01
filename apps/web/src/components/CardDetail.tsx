import { t } from '../i18n';
import { useState } from 'react';
import { CardSheet } from './CardSheet';
import { BAN_LABEL, BANLIST, deckName, rarityOf, type CardDef, type Foil, type TextEffect } from '@bs/cards';
import { COLOR_LABEL, RARITY_BADGE, TYPE_LABEL } from '../format';
import { db } from '../store';
import { CardArt } from '../screens/shared';
import { timingSplit, TimingChips, ultOf, UltBadge, sameHeadAsPrev, AbilityText, AccelHeader, accelSplit, AdventHeader, adventSplit, BraveBanner, BraveSection, braveSectionAt, BurstText, FlashKeywordBadge, hasTypeChips, MagicTypeChip, shownEffect, splitBurst } from './CardInspector';
import { cardName, familyName } from '../i18n/cards';

/** แผงรายละเอียดการ์ด (ภาพ, ระดับ, ประเภท/สี/คอสต์, เลเวล, เอฟเฟกต์) ใช้ในหน้าดูเด็คและหน้าจัดเด็ค */
export function CardDetail({ cardNo, foil, className = 'w-[360px]' }: { cardNo: string; foil?: Foil | null; className?: string }) {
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
        <CardArt cardNo={focus} foil={foil} className="aspect-[63/88] w-60 shadow-2xl" />
        <span className="pointer-events-none absolute right-1.5 bottom-1.5 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-bold text-white opacity-80 ring-1 ring-white/30 transition-opacity group-hover:opacity-100">
          {t('ขยาย')}
        </span>
      </button>
      {/* หน้าขยายการ์ด: ภาพใหญ่ + ข้อมูลแบบตาราง (CardSheet · แทนภาพเต็มใบอย่างเดียว) */}
      {zoom && <CardSheet def={def} foil={foil} onClose={() => setZoom(false)} />}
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
          {braveBps(def).map((b) => (
            <span key={b.label} className="rounded bg-red-800 px-2 py-0.5 text-xs text-white">
              {b.label} · BP +{b.bp.toLocaleString()}
            </span>
          ))}
        </div>
      )}
      <CardEffectList def={def} />
    </aside>
  );
}

/** BP ที่ให้ผู้รวมร่าง (ป้าย "合体 +5000" ใต้ Lv1 บนการ์ดจริง) · อิมาจินที่ซ้าย/ขวาให้ไม่เท่ากัน = สองป้าย */
export function braveBps(def: CardDef): { label: string; bp: number }[] {
  const bc = def.braveCondition;
  if (!bc) return [];
  const left = bc.imagine ? (bc.left?.bp ?? bc.bp) : bc.bp;
  const out = left === bc.bp ? [{ label: t('รวมร่าง'), bp: bc.bp }] : [{ label: t('รวมร่างขวา'), bp: bc.bp }, { label: t('รวมร่างซ้าย'), bp: left }];
  return out.flatMap((x) => (x.bp ? [{ label: x.label, bp: x.bp }] : []));
}

/**
 * ป้ายเงื่อนไขรวมร่างที่อยู่ก่อนบรรทัดที่ i (i = จำนวนบรรทัด → ท้ายสุด)
 * อิมาจิน = แบบการ์ดจริง: ป้ายขวา → เอฟเฟกต์ [รวมร่างขวา] → ป้ายซ้าย → เอฟเฟกต์ [รวมร่างซ้าย] (เจ้าของโปรเจกต์ขอ 2026-12-20)
 */
function BraveHeads({ def, i, wide }: { def: CardDef; i: number; wide?: boolean }) {
  const bc = def.braveCondition;
  if (!bc?.imagine) return i === braveSectionAt(def) ? <>{bc?.bp ? <BraveBanner def={def} /> : <BraveSection def={def} />}</> : null;
  const effects = def.effects as TextEffect[];
  const at = (side: 'right' | 'left') => {
    const k = effects.findIndex((e) => e.side === side);
    return k < 0 ? effects.length : k;
  };
  return (
    <>
      {at('right') === i && <BraveBanner def={def} side="right" wide={wide} />}
      {bc.left && at('left') === i && <BraveBanner def={def} side="left" wide={wide} />}
    </>
  );
}

/** "[รวมร่างขวา]" ทั้งคำ = ป้ายกรอบขาวแบบ 右合体時 บนการ์ดจริง (แทนป้าย "ผู้รวมร่างได้รับ" + คำซ้ำ) */
const braveChipOf = (e: TextEffect, keyword?: string) => (e.granted && /^\[[^[\]]+\]$/.test(keyword ?? '') ? keyword!.slice(1, -1) : null);

/** รายการเอฟเฟกต์ของการ์ด (ป้ายเลเวล/จังหวะ + เน้นคำสำคัญ) · ใช้ในแผงรายละเอียด (CardDetail) และหน้าขยายการ์ด (CardSheet) */
export function CardEffectList({ def, wide }: { def: CardDef; wide?: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      {hasTypeChips(def) && (
        <div>
          <MagicTypeChip def={def} />
        </div>
      )}
      {/* ป้ายเลเวล/จังหวะ + เน้นคำสำคัญ แบบเดียวกับหน้าดูการ์ดในเกม (CardInspector) */}
      {(def.effects as TextEffect[]).map((raw, i, _all, e = shownEffect(def, raw, i), accel = accelSplit(e), advent = adventSplit(e), ts = !e.timing && !accel && !advent ? timingSplit(e.text) : null, ult = ultOf(ts), chip = braveChipOf(e, ts?.keyword), cont = sameHeadAsPrev(def, i), next = sameHeadAsPrev(def, i + 1)) => [
        <BraveHeads key={`brave${i}`} def={def} i={i} wide={wide} />,
        // หัวเหมือนบรรทัดก่อนหน้า = กล่องเดียวกัน หัวครั้งเดียว (แบบการ์ดจริง)
        <div key={i} className={`bg-black/30 px-2 ${cont ? '-mt-2 pt-1' : 'rounded-t-lg pt-2'} ${next ? 'pb-1' : 'rounded-b-lg pb-2'}`}>
          {!cont && ((e.levels && !def.braveCondition?.imagine) || e.timing || e.keyword || e.flash || e.granted || e.hand || e.whileBraved || ts) && (
            <div className="mb-1 flex flex-wrap items-center gap-1 [&>span.rounded]:px-1.5 [&>span.rounded]:py-px [&>span.rounded]:text-[15px] [&>span.rounded]:leading-snug [&>span.rounded]:font-black">
              {/* [รวมร่าง] / ขณะรวมร่าง อยู่หน้าเลเวลแบบบนการ์ดจริง (【合体時】/【合体中】Lv2・Lv3 · เจ้าของโปรเจกต์ขอ) */}
              {chip && <span data-brave-chip className="mr-0.5 rounded-[3px] border-2 border-white bg-black px-1.5 text-[14px] leading-snug font-black text-white">{chip}</span>}
              {e.granted && !chip && <span className="rounded bg-teal-600 px-1 text-[10px] font-bold text-white">{t('ผู้รวมร่างได้รับ')}</span>}
              {e.whileBraved && <span className="rounded bg-teal-600 px-1 text-[10px] font-bold text-white">{t('ขณะรวมร่าง')}</span>}
              {/* U Trigger = ป้ายแบบการ์ดจริงหน้าเลเวล (UltBadge) */}
              {ult && <UltBadge u={ult} />}
              {/* อิมาจิน: ข้อความกฎบรรทัดแรกไม่มีป้ายเลเวลบนการ์ดจริง */}
              {!def.braveCondition?.imagine && e.levels?.map((l) => (
                <span key={l} className="rounded bg-yellow-300 px-1 text-[10px] font-bold text-slate-900">
                  Lv{l}
                </span>
              ))}
              {/* จังหวะของเอฟเฟกต์ = ป้าย [ ] ถัดจากเลเวล (timingSplit) */}
              {ts && <TimingChips ts={ult || chip ? { ...ts, keyword: '' } : ts} flashShown={!!(e.keyword || e.flash)} />}
              {e.timing && (e.timing !== 'burst' || !splitBurst(e.text)) && (
                <span className={`rounded px-1 text-[10px] font-bold text-white ${e.timing === 'burst' ? 'bg-orange-600' : 'bg-indigo-600'}`}>
                  {e.timing === 'burst' ? 'Burst' : e.timing === 'main' ? 'Main' : 'Flash'}
                </span>
              )}
              {!e.timing && !accel && !advent && (e.keyword || e.flash) && <FlashKeywordBadge keyword={e.keyword} />}
              {accel && <AccelHeader a={accel} />}
              {/* BS30 Advent: แถบหัวแบบบนการ์ดจริง (เหมือนแผงรายละเอียดการ์ดในเกม) */}
              {advent && <AdventHeader a={advent} />}
              {e.hand && <span className="rounded bg-sky-700 px-1 text-[10px] font-bold text-white">{t('บนมือ')}</span>}
            </div>
          )}
          <p className="text-[15px] leading-relaxed text-sky-200">
            {e.timing === 'burst' ? <BurstText text={e.text} /> : <AbilityText text={accel ? accel.body : advent ? advent.body : ts ? ts.body : e.text} />}
          </p>
        </div>,
      ])}
      <BraveHeads def={def} i={def.effects.length} wide={wide} />
    </div>
  );
}

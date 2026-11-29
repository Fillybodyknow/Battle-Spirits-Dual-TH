import { rarityOf, type CardDef, type SymbolColor, type TextEffect } from '@bs/cards';
import { baseCost, bpOf, cardLevel, currentBp, payableCost, type GameState } from '@bs/engine';
import { cardArt, GEM_IMG } from '../assets';
import { braveText, COLOR_BG, COLOR_LABEL, RARITY_BADGE, TYPE_LABEL, playerLabel } from '../format';
import { useEffect, useRef } from 'react';
import { actingPlayer, db, useGame, hiddenFrom, resolvingEffect } from '../store';
import { CardBack, CardFace } from './CardFace';
import { CoreRow } from './Core';
import { useLastInputTouch, useTouchInspected } from '../touch';

type Place = 'hand' | 'field' | 'trash' | 'burst' | 'deck' | 'other';

function whereIs(s: GameState, cardId: string): Place {
  const p = s.players[s.cards[cardId]!.owner];
  if (p.hand.includes(cardId)) return 'hand';
  if (p.field.includes(cardId)) return 'field';
  if (p.trashCards.includes(cardId)) return 'trash';
  if (p.burst === cardId) return 'burst';
  if (p.deck.includes(cardId)) return 'deck';
  return 'other';
}

const PLACE_LABEL: Record<Place, string> = {
  hand: 'บนมือ',
  field: 'บนสนาม',
  trash: 'ใน Trash',
  burst: 'เซ็ทเป็น Burst',
  deck: 'แสดงจากเด็ค',
  other: 'กำลังประมวลผล',
};

const TYPE_ICON: Record<CardDef['type'], string> = { spirit: 'S', ultimate: 'U', brave: 'B', nexus: 'N', magic: 'M' };
const TIMING_LABEL = { main: 'Main', flash: 'Flash', burst: 'Burst' } as const;

const GEM_TH: Record<string, string> = { แดง: 'red', ม่วง: 'purple', เขียว: 'green', ขาว: 'white', เหลือง: 'yellow', ฟ้า: 'blue' };
/** รูปเจ็มในบรรทัดข้อความ (สูงเท่าตัวอักษร) */
function InlineGem({ color }: { color: string }) {
  const src = GEM_IMG[color];
  return src ? <img src={src} alt={`เจ็ม${color}`} draggable={false} className="mx-px inline-block h-[1.15em] w-auto -translate-y-px align-middle" /> : null;
}

/**
 * เน้นคำสำคัญในข้อความเอฟเฟกต์: [คีย์เวิร์ด], (โซลคอร์), Rush
 * เจ็มในข้อความ = รูปเจ็ม: "<เจ็มม่วง>" (เงื่อนไข Rush) · "(เจ็มขาว 2 เม็ด)" = (เจ็ม×2)
 */
export function EffectText({ text }: { text: string }) {
  const parts = text.split(/(\[[^\]]+\]|\(โซลคอร์\)|โซลคอร์|<เจ็ม[^>]*>|\(เจ็ม(?:แดง|ม่วง|เขียว|ขาว|เหลือง|ฟ้า)(?: \d+ เม็ด)?\)|\bRush\b)/g);
  return (
    <>
      {parts.map((part, i) => {
        // <เจ็มม่วง>
        const single = /^<เจ็ม(แดง|ม่วง|เขียว|ขาว|เหลือง|ฟ้า)>$/.exec(part);
        if (single)
          return (
            <span key={i} className="whitespace-nowrap">
              &lt;
              <InlineGem color={GEM_TH[single[1]!]!} />
              &gt;
            </span>
          );
        // (เจ็มขาว 2 เม็ด) / (เจ็มขาว)
        const count = /^\(เจ็ม(แดง|ม่วง|เขียว|ขาว|เหลือง|ฟ้า)(?: (\d+) เม็ด)?\)$/.exec(part);
        if (count)
          return (
            <span key={i} className="whitespace-nowrap font-semibold text-orange-200">
              (
              {Array.from({ length: Number(count[2] ?? 1) }, (_, k) => (
                <InlineGem key={k} color={GEM_TH[count[1]!]!} />
              ))}
              )
            </span>
          );
        // <เจ็ม N สี> / Rush
        if (/^<เจ็ม.*>$/.test(part) || part === 'Rush')
          return (
            <span key={i} className="font-semibold text-orange-300">
              {part}
            </span>
          );
        return /^\[.+\]$/.test(part) ? (
          <span key={i} className="font-semibold text-orange-300">
            {part}
          </span>
        ) : /โซลคอร์/.test(part) ? (
          <span key={i} className="font-semibold text-rose-300">
            {part}
          </span>
        ) : (
          part
        );
      })}
    </>
  );
}

function Gem({ color }: { color: SymbolColor }) {
  // ภาพเจ็มเดียวกับบนกระดาน (assets/images/app/gem_symbol · รวมเจ็มอัลติเมท) · ไม่มีภาพ = จุดสี
  const src = GEM_IMG[color];
  if (src) return <img src={src} alt="" draggable={false} className="inline-block h-4 w-4 object-contain" style={{ filter: 'drop-shadow(0 0 1px rgba(0,0,0,0.9))' }} />;
  return <span className={`inline-block h-3 w-3 rounded-full border border-white/70 ${COLOR_BG[color]}`} />;
}

function SymbolLine({ map }: { map: CardDef['symbols'] }) {
  const entries = Object.entries(map) as [SymbolColor, number][];
  if (entries.length === 0) return <span className="text-slate-500">—</span>;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {entries.map(([c, n]) => (
        <span key={c} className="flex items-center gap-1" title={COLOR_LABEL[c]}>
          <Gem color={c} />×{n}
        </span>
      ))}
    </span>
  );
}

/** แถวค่าสถานะ: ไอคอนกลม + ค่า (แบบแผงข้อมูลการ์ดในเกม) */
function Stat({ icon, iconClass, children, title }: { icon: string; iconClass: string; children: React.ReactNode; title: string }) {
  return (
    <div className="flex items-center gap-2" title={title}>
      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-black shadow-inner ${iconClass}`}>{icon}</span>
      <span className="min-w-0 text-lg leading-none font-bold text-white">{children}</span>
    </div>
  );
}

/** แผงรายละเอียดการ์ด: ชี้การ์ดเพื่อดู คลิกเพื่อปักไว้ */
export function CardInspector() {
  const state = useGame((s) => s.state);
  const hovered = useGame((s) => s.hovered);
  const pinned = useGame((s) => s.pinned);
  // ใช้นิ้ว: แสดงการ์ดที่กดค้าง (ไม่ตามการ "ชี้" ที่เบราว์เซอร์จำลองจากการแตะ)
  const touch = useLastInputTouch();
  const touchInspected = useTouchInspected();
  const cardId = touch ? touchInspected : (hovered ?? pinned);
  const card = cardId ? state.cards[cardId] : undefined;
  // บรรทัดเอฟเฟกต์ที่กำลังทำงาน: ไฮไลต์สีทอง + เลื่อนให้เห็น
  const resolving = resolvingEffect(state);
  const firing = card && resolving?.cardId === card.id ? resolving.lines : [];
  const firingKey = firing.join(',');
  const firingRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (firingKey) firingRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [firingKey, cardId]);

  if (!card) {
    return (
      <div className="m-2 flex flex-1 flex-col items-center justify-center gap-4 rounded-xl border border-dashed border-sky-400/20 p-6 text-center text-sm text-slate-400">
        <div className="relative h-40 w-28 rotate-[-6deg] opacity-60">
          <div className="absolute inset-0 translate-x-3 rotate-[10deg]">
            <CardBack />
          </div>
          <div className="absolute inset-0">
            <CardBack />
          </div>
        </div>
        <div>
          <div className="font-bold text-slate-200">รายละเอียดการ์ด</div>
          ชี้เมาส์ที่การ์ดเพื่อดู · คลิกเพื่อปักไว้
        </div>
      </div>
    );
  }

  const place = whereIs(state, card.id);
  // ซ่อนมือ/Burst ของฝ่ายที่ไม่ได้ตัดสินใจ (กันการ์ดที่ปักไว้ตั้งแต่เทิร์นก่อนโผล่ให้อีกฝ่ายเห็น)
  // การ์ดที่วางแสดงนอกมือ = ทั้งสองฝ่ายเห็น
  const shownOut = (state.shownCards ?? []).includes(card.id);
  if ((place === 'hand' || place === 'burst') && !shownOut && hiddenFrom(useGame.getState(), card.owner)) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-slate-500">
        <span className="text-3xl">🂠</span>
        การ์ดคว่ำของ{playerLabel(card.owner)}
      </div>
    );
  }
  const def = db.get(card.cardNo);
  const onField = place === 'field';
  const level = onField ? cardLevel(state, db, card.id) : null;
  const main = def.colors[0] ?? 'white';
  const pay = place === 'hand' ? payableCost(state, db, card.owner, def, baseCost(state, db, card.id)) : null;
  const spirit = def.type !== 'nexus' && def.type !== 'magic';
  const bpNow = onField && spirit ? currentBp(state, db, card.id) : null;
  const bpBase = onField ? bpOf(def, card.cores.length) : 0;
  const art = cardArt(def.cardNo);
  const scripted = new Set(def.abilities.map((a) => a.source));
  const effects = def.effects as TextEffect[];
  const rarity = rarityOf(def.rarity);
  const typeLine = [TYPE_LABEL[def.type], ...def.family].join(' / ');

  return (
    <div className="m-2 flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-sky-400/40 bg-gradient-to-b from-slate-800 to-slate-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
      {/* แถบชื่อ */}
      <div className="flex items-center gap-2 border-b border-sky-400/30 bg-gradient-to-r from-slate-700 via-slate-800 to-slate-700 px-3 py-2">
        <h2 className="min-w-0 flex-1 truncate text-lg font-bold text-white [text-shadow:0_1px_2px_#000]">
          {def.name}
          {/* Bunshin: เจ้าของดูการ์ดที่คว่ำอยู่ได้ (กติกา 14 Bunshin ข้อ 3) */}
          {card.realCardNo && !hiddenFrom(useGame.getState(), card.owner) && (
            <span className="block truncate text-xs font-normal text-emerald-300">การ์ดที่คว่ำอยู่: {db.get(card.realCardNo).name}</span>
          )}
        </h2>
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-white/60 text-sm font-black shadow ${COLOR_BG[main]} ${
            main === 'white' || main === 'yellow' ? 'text-slate-900' : 'text-white'
          }`}
          title={TYPE_LABEL[def.type]}
        >
          {TYPE_ICON[def.type]}
        </span>
      </div>

      {/* ภาพ + ค่าสถานะ */}
      <div className="flex gap-3 p-3">
        <div className="w-32 shrink-0">
          {art ? (
            <img src={art} alt={def.name} className="w-full rounded-md shadow-lg" draggable={false} />
          ) : (
            <div className="h-44">
              <CardFace def={def} level={level ?? undefined} />
            </div>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {rarity && (
            <span className={`w-fit rounded px-1.5 text-xs font-black ${RARITY_BADGE[rarity.rank]}`} title={`ระดับความหายาก: ${rarity.label}`}>
              {rarity.code} · {rarity.label}
            </span>
          )}
          <Stat icon="C" iconClass="bg-gradient-to-b from-amber-300 to-amber-600 text-slate-900" title="คอสต์">
            {pay !== null && pay < def.cost ? (
              <>
                <span className="text-emerald-300">{pay}</span> <span className="text-sm text-slate-500 line-through">{def.cost}</span>
              </>
            ) : (
              def.cost
            )}
          </Stat>
          {spirit && (
            <Stat icon="BP" iconClass="bg-gradient-to-b from-sky-300 to-sky-700 text-white" title="BP">
              {bpNow !== null ? (
                <span className={bpNow > bpBase ? 'text-yellow-300' : ''}>{bpNow.toLocaleString()}</span>
              ) : (
                <span className="text-base">{def.levels.map((l) => (l.bp ?? 0) / 1000).join(' / ')}K</span>
              )}
            </Stat>
          )}
          {onField && (
            <Stat icon={`L${level}`} iconClass="bg-gradient-to-b from-yellow-200 to-yellow-500 text-slate-900" title="เลเวลปัจจุบัน">
              <span className="flex items-center gap-1.5 text-sm font-normal">
                <CoreRow cores={card.cores} size="sm" noFlip />
              </span>
            </Stat>
          )}
          <div className="mt-auto flex flex-col gap-1 text-xs text-slate-400">
            <div className="flex items-center gap-2">
              <span className="w-12 shrink-0">ลดคอสต์</span>
              <SymbolLine map={def.reduction} />
            </div>
            <div className="flex items-center gap-2">
              <span className="w-12 shrink-0">Gem</span>
              <SymbolLine map={def.symbols} />
            </div>
          </div>
        </div>
      </div>

      {/* แถบประเภท/เผ่า */}
      <div className="border-y border-sky-400/20 bg-slate-700/70 px-3 py-1 text-sm font-semibold text-slate-100">
        [{typeLine}]
        {/* BS07: ทีม / ไทป์ของเมจิค */}
        {def.teams.length > 0 && <span className="ml-2 rounded bg-pink-500/80 px-1.5 text-xs font-black text-white">ทีม: {def.teams.join(' / ')}</span>}
        {def.magicTypes.length > 0 && <span className="ml-2 rounded bg-fuchsia-600/80 px-1.5 text-xs font-black text-white">ไทป์: {def.magicTypes.join(' / ')}</span>}
      </div>
      {/* BS08: เงื่อนไขอัญเชิญของอัลติเมท */}
      {(def.summonCondition as { text?: string } | undefined)?.text && (
        <div className="border-b border-amber-400/30 bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-200">
          《เงื่อนไขอัญเชิญ: {(def.summonCondition as { text: string }).text}》
        </div>
      )}

      {/* สถานะ + ตารางเลเวล */}
      <div className="flex flex-col gap-1.5 px-3 pt-2 text-xs">
        <div className="flex items-center justify-between text-slate-400">
          <span>
            {playerLabel(card.owner)} · {PLACE_LABEL[place]}
            {pinned === card.id && hovered !== card.id && ' · 📌'}
          </span>
          {onField && <span>{card.state === 'exhausted' ? 'เสื่อมสภาพ' : 'ฟื้นสภาพ'}</span>}
        </div>
        {bpNow !== null && bpNow !== bpBase && (
          <div className="text-slate-400">
            BP ตามเลเวล {bpBase.toLocaleString()}
            {card.turnBp > 0 && <> · ในเทิร์นนี้ +{card.turnBp.toLocaleString()}</>}
            {bpNow - bpBase - card.turnBp > 0 && <> · ถาวร +{(bpNow - bpBase - card.turnBp).toLocaleString()}</>}
          </div>
        )}
        {def.levels.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {def.levels.map((lv) => (
              <span
                key={lv.level}
                className={`rounded px-1.5 py-0.5 ${lv.level === level ? 'bg-yellow-300 font-bold text-slate-900' : 'bg-slate-800 text-slate-300'}`}
              >
                Lv{lv.level} ●{lv.cores}
                {lv.bp !== undefined && <> · {lv.bp.toLocaleString()}</>}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* เอฟเฟกต์ (เลื่อนอ่านได้) */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
        {(() => {
          const bt = braveText(def.braveCondition);
          if (!bt) return null;
          return (
            <div className="mb-2.5 rounded-lg bg-teal-900/30 px-2 py-1.5 ring-1 ring-teal-400/30">
              <div className="mb-0.5 flex items-center gap-1">
                <span className="rounded bg-teal-600 px-1 text-[10px] font-bold text-white">Brave</span>
                <span className="text-[11px] font-bold text-teal-200">เงื่อนไขร่วมร่าง</span>
              </div>
              <p className="text-[15px] leading-relaxed text-teal-100">{bt.cond}</p>
              {bt.bonus && <p className="text-[15px] leading-relaxed text-sky-200">เอฟเฟกต์ติดตัวที่ให้ผู้ร่วมร่าง: {bt.bonus}</p>}
            </div>
          );
        })()}
        {effects.length === 0 ? (
          def.braveCondition ? null : 
          <p className="text-sm text-slate-500">ไม่มีเอฟเฟกต์</p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {effects.map((e, i) => {
              const active = level === null || !e.levels || e.levels.includes(level);
              const auto = scripted.has(i);
              const hot = firing.includes(i);
              return (
                <div
                  key={i}
                  ref={hot && firing[0] === i ? firingRef : undefined}
                  className={hot ? 'effect-firing -mx-1.5 rounded-lg px-1.5 py-1' : active ? '' : 'opacity-45'}
                >
                  <div className="mb-0.5 flex flex-wrap items-center gap-1">
                    {e.levels?.map((l) => (
                      <span key={l} className={`rounded px-1 text-[10px] font-bold ${level === l ? 'bg-yellow-300 text-slate-900' : 'bg-slate-700 text-slate-200'}`}>
                        Lv{l}
                      </span>
                    ))}
                    {e.timing && (
                      <span className={`rounded px-1 text-[10px] font-bold text-white ${e.timing === 'burst' ? 'bg-orange-600' : 'bg-indigo-600'}`}>
                        {TIMING_LABEL[e.timing]}
                      </span>
                    )}
                    {e.granted && <span className="rounded bg-teal-600 px-1 text-[10px] font-bold text-white">ผู้ร่วมร่างได้รับ</span>}
                    {e.hand && <span className="rounded bg-sky-700 px-1 text-[10px] font-bold text-white">บนมือ</span>}
                    {e.whileBraved && <span className="rounded bg-teal-600 px-1 text-[10px] font-bold text-white">ขณะร่วมร่าง</span>}
                    {hot && <span className="rounded bg-amber-400 px-1 text-[10px] font-black text-slate-900">กำลังทำงาน</span>}
                    <span
                      className={`ml-auto rounded px-1 text-[10px] ${auto ? 'text-emerald-300' : 'text-amber-300'}`}
                      title={auto ? 'engine ประมวลผลให้อัตโนมัติ' : 'engine ยังไม่รองรับ ผู้เล่นต้องจัดการเอง'}
                    >
                      {auto ? '● อัตโนมัติ' : '● ทำเอง'}
                    </span>
                  </div>
                  <p className={`text-[15px] leading-relaxed ${hot ? 'font-semibold text-amber-200' : active ? 'text-sky-200' : 'text-slate-300'}`}>
                    <EffectText text={e.text} />
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

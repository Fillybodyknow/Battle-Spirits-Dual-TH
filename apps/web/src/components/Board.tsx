import { isEn, t, tr } from '../i18n';
import { cardName } from '../i18n/cards';
import { Icon, type IconName } from './Icon';
import type { TextEffect } from '@bs/cards';
import { autoRenderer, markNewgenTipSeen, setRenderer, useGfx } from '../gfx';
import { fieldThemeOf } from './newgen/fieldThemes';
import { type CSSProperties, createContext, memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import { lastInputWasTouch, useCardMenuStyle } from '../touch';
import { portalRoot } from '../portal';
import { LevelMenu } from './LevelMenu';
import { createPortal } from 'react-dom';
import { nexusSpiritOf, accelCostDef, accelFreeSource, accelUsable, exhaustPaySources, millCostReduceAb, oppReservePaySource, isImagine, imagineOptions, imagineSide, burstReplaceLocked, burstSetDone, quickAbility, fieldCost, activatableOptions, blockForced, nexusExhaustPayMax, fullReductionExhaustSources, onStageAbilities, baseCost, braveToSwap, canAttackWith, cardColors, cardGems, cardLevel, currentBp, isSpiritLike, magicBanned, payableCost, summonConditionOk, trashSummonRule, type CoreTarget, type GameState, type PlayerId, adventUsable, adventTargets, quickSummonExhaust, summonDestroyReduce } from '@bs/engine';
import { COLOR_LABEL, playerLabel } from '../format';
import { GEM_IMG, IMG } from '../assets';
import type { Fx } from '../store';
import { blockCandidates, braveExtent, braveSlot, controls, hiddenFrom, mine, braveHostOf, braveHosts, canDropBurst, canQuickSummon, handFieldActions, separatePlacement, viewPlayer, mySeat, partnerName } from '../store';
import { setPrefs, usePrefs, type HandLayout } from '../prefs';
import { castHandSlots, lessonRunning, sortHand, canSelectCore, togglePinned } from '../store';
import { CastRestCard, pickingCores } from './Fx';
import { useCardSheet } from './CardInspector';
import { allocOf, isDistributeCandidate, isMultiCardCandidate, pickedOf } from '../store';
import { actingPlayer, burstUseChoice, burstUsePicked, canEvolve, db, foilOf, isMultiHostCandidate, flashPlayer, inMain, isChoiceCandidate, isFxBlocking, handMagicTimings, kagemushaChoice, responseOptions, simulateEvolve, simulateMove, useGame } from '../store';
import { useFlashUsable } from './Controls';
import { useHeld, useShownLife } from './useHeld';
import { CardBack, CardFace, PeekBack } from './CardFace';
import { FieldCracks } from './Cracks';
import { Note, RuneRing } from './IdolFx';
import { Core, CoreHeap, CoreTray } from './Core';
import { CorePicker } from './CorePicker';
import { beginCardDrag } from './DragGhost';
import { BurstSeal } from './BurstSeal';
import { NegatedBadge, NegatedTint, useNegated } from './NegateFx';
import { BurstMuteBadge } from './QuickDecline';

/** การ์ดนี้มีแอนิเมชันกำลังบินมาที่ตำแหน่งของมัน (ซ่อนตัวจริงไว้ก่อน) */
/** เผื่อที่รอบการ์ดสำหรับเบรฟที่ยื่นออกไป (ตามกรอบที่เห็นบนจอ) */
function braveMargins(n: number, exhausted: boolean): CSSProperties | undefined {
  if (n === 0) return undefined;
  const e = braveExtent(n, exhausted);
  const r = (v: number) => (v > 0 ? `${v + 0.2}rem` : undefined);
  // ด้านล่างมีถาดคอร์ (สูง ~2.2rem) รองอยู่แล้ว
  return { marginLeft: r(e.left), marginRight: r(e.right), marginTop: r(e.top), marginBottom: r(Math.max(0, e.bottom - 2.2)) };
}

function useFlying(cardId: string): boolean {
  // ภาพวิ่งชน (charge) ซ่อนการ์ดตัวจริงเองตอนเริ่มวิ่ง
  return useGame((s) => s.fx.some((f) => f.kind === 'fly' && f.hideTarget && f.cardId === cardId));
}

/** BS28 Accel: การ์ดในมือ/นอกมือที่กำลังเล่นฉากบนเวที (ยังอยู่ในมือตลอด) = ซ่อนตัวจริงไว้ */
function useCasting(cardId: string): boolean {
  return useGame((s) => s.fx.some((f) => f.kind === 'spell' && f.cardId === cardId));
}

// ---------------------------------------------------------------- drag & drop

/** ผลของการวาง Core ที่กำลังลากลงบนปลายทาง: ใช้แสดงตัวอย่างก่อนปล่อย */
/** Core ที่กำลังจะย้าย: ที่ลากอยู่ หรือที่คลิกเลือกไว้ (เลือกด้วยการคลิกก็เห็นผล Lv/BP ก่อนวาง · ผู้เล่นรายงาน 86.6.2) */
function useMovingCores(): string[] | null {
  const dragging = useGame((s) => s.dragging);
  const selected = useGame((s) => s.selectedCores);
  return dragging ?? (selected.length > 0 ? selected : null);
}

function useDropPreview(to: CoreTarget | null) {
  const state = useGame((s) => s.state);
  const moving = useMovingCores();
  return useMemo(() => (moving && to ? simulateMove(state, moving, to) : null), [state, moving, to && ('cardId' in to ? to.cardId : 'r')]);
}

/** การ์ดที่จะสูญสลายถ้าย้าย Core ที่กำลังลากออกไป */
function useDepletingWhileDragging(): Set<string> {
  const state = useGame((s) => s.state);
  const dragging = useGame((s) => s.dragging);
  return useMemo(() => {
    if (!dragging) return new Set();
    const after = simulateMove(state, dragging, { area: 'reserve' });
    if (!after) return new Set();
    return new Set(state.players[state.turnPlayer].field.filter((id) => !after.players[state.turnPlayer].field.includes(id)));
  }, [state, dragging]);
}

function dropHandlers(active: boolean, onDrop: () => void, setOver: (v: boolean) => void) {
  if (!active) return {};
  return {
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      setOver(true);
    },
    onDragLeave: () => setOver(false),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setOver(false);
      onDrop();
    },
  };
}

// ---------------------------------------------------------------- field

/**
 * เมนู Brave ใน Main Step: รวมร่าง / ย้ายผู้รวมร่าง / แยกร่าง
 * เปิดเป็นแผงลอยเหนือกระดาน (portal ตามตำแหน่งการ์ด แบบ FlashMenu): เดิมวางในกล่องการ์ด
 * แล้วถูกแถบกลางกระดาน/ฝั่งคู่แข่งบังปุ่ม "ย้ายไปรวมร่างกับ…" จนกดไม่ได้
 */
function BraveMenu({ braveId, anchor, onClose, fromHost }: { braveId: string; anchor: React.RefObject<HTMLDivElement | null>; onClose: () => void; /** อิมาจินเบรฟ: เปิดจากเบรฟที่อยู่บนผู้รวมร่างตัวนี้ */ fromHost?: string }) {
  const state = useGame((s) => s.state);
  const menuRef = useRef<HTMLDivElement>(null);
  const [rect, setRect] = useState<DOMRect | null>(() => anchor.current?.getBoundingClientRect() ?? null);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const r = anchor.current?.getBoundingClientRect();
      if (r) setRect((p) => (p && Math.abs(p.left - r.left) < 0.5 && Math.abs(p.top - r.top) < 0.5 && Math.abs(p.width - r.width) < 0.5 ? p : r));
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [anchor]);
  // คลิกที่อื่น (นอกเมนูและนอกการ์ด) = ปิด
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      if (menuRef.current?.contains(t) || anchor.current?.contains(t)) return;
      onClose();
    };
    document.addEventListener('pointerdown', down, true);
    return () => document.removeEventListener('pointerdown', down, true);
  }, [anchor, onClose]);
  const dispatch = useGame((s) => s.dispatch);
  const card = state.cards[braveId]!;
  const attached = !state.players[card.owner].field.includes(braveId);
  const hosts = braveHosts(state, braveId);
  const placement = attached ? separatePlacement(state, braveId) : null;
  const run = (hostId: string | null) => {
    onClose();
    dispatch({ type: 'brave', player: card.owner, braveId, hostId, ...(hostId === null && placement ? { placement } : {}) });
  };
  // อิมาจินเบรฟ (กติกา 17): รวมร่างได้ฝั่งขวา/ซ้าย · แยกร่างจากผู้รวมร่างตัวที่เปิดเมนู
  const imagine = isImagine(db.get(card.cardNo));
  const sideTh = (x: 'right' | 'left') => (x === 'right' ? t('ขวา') : t('ซ้าย'));
  const imOpts = imagine ? imagineOptions(state, db, braveId) : [];
  const menuStyle = useCardMenuStyle(menuRef, rect, 240, !!rect && rect.top + rect.height / 2 < window.innerHeight / 2);
  const runImagine = (hostId: string | null, side?: 'right' | 'left') => {
    onClose();
    const last = hostId === null && !!card.imagine && !(card.imagine.right && card.imagine.left);
    dispatch({ type: 'brave', player: card.owner, braveId, hostId, ...(side ? { side } : {}), ...(hostId === null && fromHost ? { from: fromHost } : {}), ...(last && placement ? { placement } : {}) });
  };
  if (!rect) return null;
  return createPortal(
    <div
      ref={menuRef}
      data-brave-menu={braveId}
      data-touch-menu
      className="fixed z-[65] flex flex-col gap-1 rounded-lg border border-emerald-300/60 bg-slate-900/95 p-1.5 shadow-[0_10px_30px_rgba(0,0,0,0.7)]"
      style={{ ...menuStyle, animation: 'fx-fade-in 0.15s ease-out both' }}
      onClick={(e) => e.stopPropagation()}
    >
      <span className="px-1 text-[11px] font-bold text-emerald-300">{cardName(db.get(card.cardNo))}</span>
      {imagine && (
        <>
          {imOpts.map((o) => (
            <button key={o.hostId + o.side} type="button" className="rounded bg-emerald-500/20 px-2 py-1 text-left text-xs text-emerald-100 hover:bg-emerald-500/40" onClick={() => runImagine(o.hostId, o.side)}>
              {t('รวมร่าง{side}กับ {name}', { side: sideTh(o.side), name: cardName(db.get(state.cards[o.hostId]!.cardNo)) })}
              {card.imagine?.[o.side] ? ` ${t('(ย้ายจาก {name})', { name: cardName(db.get(state.cards[card.imagine[o.side]!]!.cardNo)) })}` : ''}
            </button>
          ))}
          {fromHost && imagineSide(state, braveId, fromHost) && (
            <button type="button" className="rounded bg-sky-500/20 px-2 py-1 text-left text-xs text-sky-100 hover:bg-sky-500/40" onClick={() => runImagine(null)}>
              {t('แยกร่าง{side}ออกจาก {name}', { side: sideTh(imagineSide(state, braveId, fromHost)!), name: cardName(db.get(state.cards[fromHost]!.cardNo)) })}
            </button>
          )}
          {imOpts.length === 0 && !fromHost && <span className="px-1 text-xs text-slate-400">{t('ไม่มีสปิริตที่รวมร่างได้')}</span>}
        </>
      )}
      {!imagine && hosts.map((h) => (
        <button key={h} type="button" className="rounded bg-emerald-500/20 px-2 py-1 text-left text-xs text-emerald-100 hover:bg-emerald-500/40" onClick={() => run(h)}>
          {braveToSwap(state, db, h, braveId)
            ? t('สลับกับ {name} (บน {host})', { name: cardName(db.get(state.cards[braveToSwap(state, db, h, braveId)!]!.cardNo)), host: cardName(db.get(state.cards[h]!.cardNo)) })
            : attached
              ? t('ย้ายไปรวมร่างกับ {name}', { name: cardName(db.get(state.cards[h]!.cardNo)) })
              : t('รวมร่างกับ {name}', { name: cardName(db.get(state.cards[h]!.cardNo)) })}
        </button>
      ))}
      {attached && !imagine && (
        <button
          type="button"
          disabled={!placement}
          className="rounded bg-sky-500/20 px-2 py-1 text-left text-xs text-sky-100 hover:bg-sky-500/40 disabled:opacity-40"
          onClick={() => run(null)}
          title={placement ? t('วาง Core จากรีเสิร์ฟบนเบรฟ (ย้าย Core เพิ่มได้ภายหลัง)') : t('Core ในรีเสิร์ฟไม่พอวางบนเบรฟ')}
        >
          {t('แยกร่าง (วาง Core {n} ดวงจากรีเสิร์ฟ)', { n: placement?.length ?? 0 })}
        </button>
      )}
      {!imagine && hosts.length === 0 && !attached && <span className="px-1 text-xs text-slate-400">{t('ไม่มีสปิริตที่รวมร่างได้ (คอสต์ 4+)')}</span>}
      <button type="button" className="rounded px-2 py-0.5 text-xs text-slate-400 hover:text-white" onClick={onClose}>
        {t('ปิด')}
      </button>
    </div>,
    portalRoot(),
  );
}

/** การ์ดอยู่บนแผ่นฝั่งตรงข้ามที่หมุน 180° (ป้ายที่ต้องอ่านได้ หมุนกลับ) */
const MatTopCtx = createContext(false);

/** สายฟ้า (สัญลักษณ์ Flash) เป็น SVG: อีโมจิเป็นกล่องว่างบน Windows 7 */
function Bolt({ className = 'h-3 w-3' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} aria-hidden>
      <path d="M13.5 2 4 13.5h6.5L9 22l11-12.5h-6.8L13.5 2Z" fill="currentColor" />
    </svg>
  );
}

/**
 * เมนูเอฟเฟกต์ Flash ของการ์ดบนสนาม: ลอยเหนือการ์ด (portal ไป body: ไม่ถูกกรอบสนามตัด / มือไม่บัง)
 * แยกแถวตามการ์ดเจ้าของเอฟเฟกต์ (ตัวเอง / Brave ที่รวมร่าง) พร้อมข้อความย่อ · ชี้แถว = แผงข้อมูลของการ์ดใบนั้น
 * การ์ดอยู่ครึ่งบนของจอ (ฝั่งที่หมุนกลับ): เปิดลงด้านล่างแทน
 */
function FlashMenu({ cardId, anchor, onClose }: { cardId: string; anchor: React.RefObject<HTMLDivElement | null>; onClose: () => void }) {
  const state = useGame((s) => s.state);
  const hover = useGame((s) => s.hover);
  const card = state.cards[cardId]!;
  const opts = activatableOptions(state, db, card.owner, cardId);
  const evo = canEvolve(state, cardId);
  const count = opts.length + (evo ? 1 : 0);
  const menuRef = useRef<HTMLDivElement>(null);
  const [rect, setRect] = useState<DOMRect | null>(() => anchor.current?.getBoundingClientRect() ?? null);

  // ตามตำแหน่งการ์ด (เสื่อมสภาพ/ขยับ/ย่อหน้าจอ)
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const r = anchor.current?.getBoundingClientRect();
      if (r) setRect((p) => (p && Math.abs(p.left - r.left) < 0.5 && Math.abs(p.top - r.top) < 0.5 && Math.abs(p.width - r.width) < 0.5 ? p : r));
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [anchor]);

  // คลิกที่อื่น (นอกเมนูและนอกการ์ด) = ปิด
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      if (menuRef.current?.contains(t) || anchor.current?.contains(t)) return;
      onClose();
    };
    document.addEventListener('pointerdown', down, true);
    return () => document.removeEventListener('pointerdown', down, true);
  }, [anchor, onClose]);

  const menuStyle = useCardMenuStyle(menuRef, rect, 272, !!rect && rect.top + rect.height / 2 < window.innerHeight / 2);
  if (!rect) return null;
  const run = (source: number, from: string) => {
    onClose();
    hover(null);
    useGame.getState().dispatch({ type: 'activate', player: card.owner, cardId, source, ...(from !== cardId ? { from } : {}) });
  };

  return createPortal(
    <div
      ref={menuRef}
      data-flash-menu={cardId}
      data-touch-menu
      className="fixed z-[65] flex flex-col gap-1 rounded-xl border border-cyan-300/70 bg-slate-900/95 p-1.5 shadow-[0_10px_30px_rgba(0,0,0,0.7)]"
      style={{ ...menuStyle, animation: 'fx-fade-in 0.15s ease-out both' }}
    >
      <div className="flex items-center gap-1 px-1 text-[11px] font-black text-cyan-300">
        <Bolt />
        {flashPlayer(state) ? t('เลือกเอฟเฟกต์ Flash') : t('เลือกเอฟเฟกต์')}
        {count > 1 ? ` (${count})` : ''}
      </div>
      <div className="flex max-h-[16rem] flex-col gap-1 overflow-y-auto">
        {evo && (
          <button
            type="button"
            onClick={() => {
              onClose();
              hover(null);
              useGame.getState().openEvolve(cardId);
            }}
            data-hover={cardId} onMouseEnter={() => hover(cardId)}
            onMouseLeave={() => hover(null)}
            className="flex items-start gap-1.5 rounded-lg bg-emerald-400 p-1 pr-1.5 text-left text-slate-900 shadow hover:bg-emerald-200"
          >
            <div className="h-10 w-7 shrink-0 overflow-hidden rounded">
              <CardFace def={db.get(card.cardNo)} size="xs" foil={card.foil} />
            </div>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="flex min-w-0 items-center gap-1 text-xs font-black">
                <span className="truncate">{cardName(db.get(card.cardNo))}</span>
                <span className="shrink-0 rounded bg-emerald-800 px-1 text-[9px] text-white">Evolution</span>
              </span>
              <span className="line-clamp-2 text-[10px] leading-tight font-semibold text-slate-800">{t('ดึง Core จากสปิริตอื่นของเรามาวางบนสปิริตนี้ (เลือก Core บนกระดาน)')}</span>
            </span>
          </button>
        )}
        {opts.map(({ ability: ab, from }) => {
          const def = db.get(state.cards[from]!.cardNo);
          const text = tr(ab.label.startsWith('[') ? ab.label.slice(ab.label.indexOf(']') + 1).trim() : ab.label);
          return (
            <button
              key={`${from}-${ab.source}`}
              type="button"
              onClick={() => run(ab.source, from)}
              data-hover={from} onMouseEnter={() => hover(from)}
              onMouseLeave={() => hover(null)}
              title={ab.label}
              className="flex items-start gap-1.5 rounded-lg bg-cyan-300 p-1 pr-1.5 text-left text-slate-900 shadow hover:bg-cyan-100"
            >
              <div className="h-10 w-7 shrink-0 overflow-hidden rounded">
                <CardFace def={def} size="xs" foil={foilOf(from)} />
              </div>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="flex min-w-0 items-center gap-1 text-xs font-black">
                  <span className="truncate">{cardName(def)}</span>
                  {from !== cardId && <span className="shrink-0 rounded bg-emerald-700 px-1 text-[9px] text-white">Brave</span>}
                </span>
                <span className="line-clamp-2 text-[10px] leading-tight font-semibold text-slate-800">{text}</span>
              </span>
            </button>
          );
        })}
      </div>
      {/* หัวลูกศรชี้ไปที่การ์ด */}
      <span
        className={`absolute h-3 w-3 -translate-x-1/2 rotate-45 bg-slate-900 ${rect.top + rect.height / 2 < window.innerHeight / 2 ? '-top-[7px] border-t border-l' : '-bottom-[7px] border-r border-b'} border-cyan-300/70`}
        style={{ left: `${(rect.left + rect.width / 2) / Number(menuStyle.zoom ?? 1) - Number(menuStyle.left ?? 0)}px` }}
      />
    </div>,
    portalRoot(),
  );
}

/** สีเจ็มสำหรับแสงเรือง / เจ็มที่ไม่มีภาพ (อัลติเมท) */
const GEM_HEX: Record<string, string> = { red: '#ef4444', purple: '#a855f7', green: '#22c55e', white: '#e2e8f0', yellow: '#facc15', blue: '#38bdf8', ultimate: '#fbbf24' };

/** ภาพเจ็มสีเดียว (ไม่มีภาพ = ข้าวหลามตัดสีนั้น) */
function GemIcon({ color, className }: { color: string; className: string }) {
  return GEM_IMG[color] ? (
    <img src={GEM_IMG[color]} alt="" draggable={false} className={`${className} object-contain`} style={{ filter: 'drop-shadow(0 0 1px rgba(0,0,0,0.9))' }} />
  ) : (
    <span className={`${className} flex items-center justify-center`}>
      <span className="h-[62%] w-[62%] rotate-45 rounded-[2px] border border-white/80" style={{ background: GEM_HEX[color] ?? '#facc15' }} />
    </span>
  );
}

/**
 * ป้ายคอสต์ ณ ตอนนี้ของการ์ดบนสนาม (มุมซ้ายบน ทับเลขคอสต์ที่พิมพ์บนการ์ด)
 * อยู่ในขอบการ์ด (เดิม -top/-left ยื่นออกนอกการ์ด = ชนป้าย BP ของการ์ดใบข้าง ๆ / ใบถัดไปวาดทับ · ผู้เล่นแจ้ง 2026-12-23)
 */
function CostBadgeImpl({ cardId, top, compact }: { cardId: string; top?: boolean; compact?: boolean }) {
  const cost = useGame((s) => (s.state.cards[cardId] && s.state.players[s.state.cards[cardId]!.owner].field.includes(cardId) ? fieldCost(s.state, db, cardId) : null));
  const printed = useGame((s) => (s.state.cards[cardId] ? db.get(s.state.cards[cardId]!.cardNo).cost : 0));
  if (cost === null) return null;
  const changed = cost !== printed;
  return (
    <div
      data-arrow-avoid
      data-cost={cardId}
      title={changed ? t('คอสต์ตอนนี้ {n} (บนการ์ด {printed})', { n: cost, printed }) : t('คอสต์ {n}', { n: cost })}
      className={`pointer-events-auto absolute z-[6] flex items-center justify-center rounded-full font-black shadow ring-2 ${top ? 'rotate-180' : ''} ${
        compact ? 'top-0.5 left-0.5 h-5 min-w-5 px-1 text-[11px]' : 'top-0.5 left-0.5 h-7 min-w-7 px-1.5 text-sm'
      } ${changed ? 'bg-yellow-300 text-slate-900 ring-yellow-100' : 'bg-black/85 text-white ring-white/40'}`}
    >
      {cost}
    </div>
  );
}
const CostBadge = memo(CostBadgeImpl);

/**
 * ป้ายเจ็มของการ์ดบนสนามทุกใบที่มีเจ็ม (สปิริต/อัลติเมท/เบรฟ/เน็กซัส · มุมขวาล่าง คู่กับป้าย Lv มุมซ้ายล่าง · ป้าย BP อยู่มุมขวาบน)
 * · เจ็มทีละเม็ดตามสี (มากกว่า 3 เม็ด = ภาพ + ×จำนวน) รวมเจ็มจากเบรฟที่รวมร่าง / เอฟเฟกต์
 * · "เจ็มถือว่าเป็นสี X ด้วย" (ทุกเจ็มของการ์ด รวมจากเบรฟ/เอฟเฟกต์): เจ็มเม็ดนั้นตัดแบ่งแนวเฉียงเป็นสีเดิม/สี X (หลายสี = แถบเฉียง) + ขอบป้ายไล่สีทุกสีที่นับได้
 * · "สีถือว่าเป็นสี X ด้วย" (ไม่ได้รวมเจ็ม) และสีจากเบรฟ: จุดสีหลังเส้นคั่น
 * · เจ็มถูกทำให้เป็น 0 ในเทิร์นนี้: เจ็มจาง + ขีดฆ่า "0"
 */
function GemBadgeImpl({ cardId, compact }: { cardId: string; compact?: boolean }) {
  const state = useGame((s) => s.state);
  const card = state.cards[cardId]!;
  const def = db.get(card.cardNo);
  const { gems, zeroed } = cardGems(state, db, cardId);
  const gemAlso = new Set(gems.flatMap((g) => [g.color, ...g.also]));
  const extraColors = cardColors(state, db, cardId).filter((c) => !def.colors.includes(c) && !gemAlso.has(c));
  const total = gems.reduce((n, g) => n + g.count, 0);
  if (total === 0 && !zeroed && extraColors.length === 0) return null;
  const many = total > 3;
  const multi = gems.some((g) => g.also.length > 0);
  const rainbow = [...new Set(gems.flatMap((g) => [g.color, ...g.also]))].map((c) => GEM_HEX[c] ?? '#fff');
  const title = [
    zeroed ? t('เจ็ม 0 (ในเทิร์นนี้)') : t('เจ็ม {n} เม็ด', { n: total }),
    ...gems.map(
      (g) =>
        `${COLOR_LABEL[g.color]} ${g.count}${g.added ? ` ${t('(จากเบรฟ/เอฟเฟกต์)')}` : ''}${g.also.length ? ` · ${t('ถือว่าเป็นสี{colors}ด้วย', { colors: g.also.map((c) => COLOR_LABEL[c]).join('/') })}` : ''}`,
    ),
    ...(extraColors.length ? [t('สีการ์ดถือว่าเป็นสี{colors}ด้วย', { colors: extraColors.map((c) => COLOR_LABEL[c]).join('/') })] : []),
  ].join('\n');
  // "ถือว่าเป็นสี X ด้วย" = เจ็มเม็ดเดียวตัดแบ่งแนวเฉียง: ซ้ายบนสีเดิม → ขวาล่างสีที่ถือว่าเป็นด้วย (หลายสี = แถบเฉียงเท่า ๆ กัน)
  const icon = (color: string, also: string[], key: number | string) => {
    const parts = [color, ...also];
    return (
      <span key={key} className="relative h-[26px] w-[26px] shrink-0">
        {parts.map((c, i) => {
          if (i === 0) return <GemIcon key={c} color={c} className="absolute inset-0 h-full w-full" />;
          const from = (i / parts.length) * 100;
          const to = ((i + 1) / parts.length) * 100;
          const mask = `linear-gradient(135deg, transparent ${from}%, #000 ${from}%, #000 ${to}%, transparent ${to}%)`;
          return (
            <span key={c} className="absolute inset-0" style={{ maskImage: mask, WebkitMaskImage: mask }}>
              <GemIcon color={c} className="h-full w-full" />
            </span>
          );
        })}
      </span>
    );
  };
  return (
    <div
      data-gems={cardId}
      title={title}
      className={`pointer-events-auto absolute z-[6] origin-bottom-right rounded-md p-px shadow ${compact ? '-right-1.5 -bottom-1 scale-[0.8]' : '-right-2.5 bottom-1'}`}
      // ขอบไล่สี = เจ็มนับได้หลายสี
      style={{ background: multi ? `linear-gradient(135deg, ${rainbow.join(', ')})` : 'rgba(255,255,255,0.15)' }}
    >
      {/* 3 เม็ดขึ้นไป: เจ็มซ้อนกันเล็กน้อย ป้ายไม่ยาวไปชนป้าย Lv */}
      <div className={`flex items-center rounded-[5px] bg-black/85 py-0.5 pr-1 pl-1 ${total >= 3 && !many ? '-space-x-1.5' : 'gap-0.5'}`}>
        {zeroed ? (
          <>
            <span className="flex opacity-60 grayscale">{icon(Object.keys(def.symbols)[0] ?? 'white', [], 'z')}</span>
            <span className="text-sm font-black text-rose-300 line-through decoration-2">0</span>
          </>
        ) : many ? (
          gems.map((g, i) => (
            <span key={i} className="flex items-center gap-px">
              {icon(g.color, g.also, i)}
              <span className="text-sm font-black text-white">×{g.count}</span>
            </span>
          ))
        ) : (
          gems.flatMap((g, i) => Array.from({ length: g.count }, (_, k) => icon(g.color, g.also, `${i}-${k}`)))
        )}
        {extraColors.length > 0 && (
          <span className="ml-0.5 flex items-center gap-0.5 border-l border-white/25 pl-1">
            {extraColors.map((c) => (
              <span key={c} className="h-2.5 w-2.5 rounded-full ring-1 ring-white/60" style={{ background: GEM_HEX[c] }} />
            ))}
          </span>
        )}
      </div>
    </div>
  );
}
const GemBadge = memo(GemBadgeImpl);

/** 2VS2: ป้ายเจ้าของการ์ดบนสนามรวม (เรา / เพื่อน / คู่แข่ง 1 / คู่แข่ง 2) */
function OwnerTag({ cardId, top }: { cardId: string; top: boolean }) {
  const card = useGame((s) => s.state.cards[cardId]);
  const me = useGame((s) => viewPlayer(s));
  const names = useGame((s) => s.teamNames);
  // 1VS2: ฝั่งที่เล่นคนเดียวไม่ต้องบอกเจ้าของ
  const team = useGame((s) => !!card && !!s.state.players[card.owner].partner);
  if (!card || !team) return null;
  const seat = card.seat ?? 0;
  const ours = card.owner === me;
  // การ์ดของเครื่องนี้ = ที่นั่งของเรา (Team Battle: คนที่สองของทีมก็เห็นการ์ดตัวเองเป็น "เรา")
  const own = ours && seat === mySeat();
  const label = ours ? (own ? t('เรา') : t('เพื่อน')) : seat ? t('คู่แข่ง 2') : t('คู่แข่ง 1');
  const cls = ours ? (own ? 'bg-sky-400 text-slate-950' : 'bg-violet-500 text-white') : seat ? 'bg-orange-500 text-white' : 'bg-rose-500 text-white';
  const title = ours ? (own ? t('การ์ดของเรา') : (names?.[card.owner] ?? t('เพื่อนร่วมทีม'))) : seat ? (names?.[card.owner] ?? t('คู่แข่งคนที่ 2')) : t('คู่แข่งคนที่ 1');
  return (
    <div
      title={title}
      className={`pointer-events-none absolute -left-2 z-[6] rounded px-1.5 text-[10px] leading-4 font-black shadow ring-1 ring-black/40 ${cls} ${top ? 'bottom-1 rotate-180' : '-top-2'}`}
    >
      {label}
    </div>
  );
}

/**
 * การ์ดที่วางคว่ำใต้การ์ดบนสนาม (ออร์แกนปีกทองคำ: ใต้เน็กซัส · BS27 Poison Blade: ใต้สปิริต/อัลติเมท)
 * กองการ์ดคว่ำเหลื่อมลงมุมซ้ายล่าง + ป้ายจำนวน · data-under = ปลายทางแอนิเมชันบินเข้า/ออก
 */
function UnderStack({ nexusId, count, big, lying }: { nexusId: string; count: number; /** ขนาดสปิริต (h-40 w-28) */ big?: boolean; /** การ์ดบนเสื่อมสภาพ: กองนอนตาม */ lying?: boolean }) {
  const shown = Math.min(count, 3);
  const size = big ? 'h-40 w-28' : 'h-24 w-[4.2rem]';
  return (
    <div data-under={nexusId} className={`pointer-events-none absolute top-1/2 left-1/2 ${size} -translate-x-1/2 -translate-y-1/2 transition-[rotate] duration-300 ${lying ? 'rotate-90' : ''}`} title={t('การ์ดที่อยู่ใต้การ์ดนี้ {n} ใบ', { n: count })}>
      {Array.from({ length: shown }, (_, i) => (
        <div
          key={i}
          className={`absolute ${size} overflow-hidden rounded shadow-[0_2px_6px_rgba(0,0,0,0.6)] ring-1 ring-black/40`}
          style={{ transform: `translate(${-5 - i * 4}px, ${5 + i * 4}px) rotate(${-4 - i * 3}deg)`, zIndex: 0 }}
        >
          <CardBack />
        </div>
      ))}
    </div>
  );
}

/** ป้ายจำนวนการ์ดใต้ (วาดหลังการ์ด: อยู่ใน UnderStack แล้วถูกการ์ดทับ · รายงานผู้เล่น 83.0.0 Poison Blade) */
function UnderCount({ count, flip }: { count: number; /** ฝั่งคู่แข่ง (กระดานหมุน 180°): หมุนกลับให้อ่านได้ */ flip?: boolean }) {
  return (
    <span className={`pointer-events-none absolute -bottom-1.5 -left-2 z-[5] ${flip ? 'rotate-180' : ''} rounded-full bg-slate-900/95 px-1.5 text-[10px] font-black whitespace-nowrap text-amber-200 shadow ring-1 ring-amber-300/70`}>
      {t('ใต้ ×{n}', { n: count })}
    </span>
  );
}

/** การ์ดที่รอ (待機状態) ของผู้เล่น แยกสปิริต/เน็กซัส · เบรฟที่ถูกทำลายขณะรวมร่าง (detached) ไม่แสดง */
function useWaiting(player: PlayerId): { spirits: string[]; nexus: string[] } {
  const key = useGame((s) =>
    (s.state.depleting ?? [])
      .filter((id) => {
        const c = s.state.cards[id];
        return c?.waiting && !c.waiting.detached && c.owner === player;
      })
      .join(','),
  );
  return useMemo(() => {
    const ids = key ? key.split(',') : [];
    const isNexus = (id: string) => db.get(useGame.getState().state.cards[id]!.cardNo).type === 'nexus';
    return { spirits: ids.filter((id) => !isNexus(id)), nexus: ids.filter(isNexus) };
  }, [key]);
}

const WAIT_LABEL = { trash: t('รอลงแทรช'), hand: t('รอขึ้นมือ'), deckTop: t('รอกลับเด็ค'), deckBottom: t('รอกลับเด็ค') } as const;

/**
 * การ์ดในสถานะรอ (กฎทางการ Ver.17.0): ออกจากสนามแล้ว เอฟเฟกต์ใหม่เลือกไม่ได้ แต่ยังนับเจ็ม/จำนวนสปิริต และคอร์/เบรฟยังอยู่บนการ์ด
 * แสดงจาง + ป้ายปลายทาง · กดไม่ได้ (ชี้ = ดูรายละเอียด) · ย้ายจริงแล้วคอร์บินกลับรีเสิร์ฟจากตรงนี้
 */
function WaitingCard({ cardId }: { cardId: string }) {
  const card = useGame((s) => s.state.cards[cardId]);
  /** เบรฟที่ยังรวมร่างอยู่ (ร่างต้นรอ = เบรฟยังให้ผล) */
  const braveNo = useGame((s) => (card?.braves[0] ? s.state.cards[card.braves[0]]?.cardNo : undefined));
  const hover = useGame((s) => s.hover);
  const matTop = useContext(MatTopCtx);
  /** คอร์บนการ์ดที่รอเลือกจ่าย/วางได้ (engine: locateCore) = ไม่จาง ให้เห็นแสงเรือง */
  const pickable = useGame((s) => !!card?.waiting && card.cores.some((id) => canSelectCore(s.state, s.evolveCard, id, s.multi)));
  /** เป้าของเอฟเฟกต์ที่เกี่ยวกับการออกจากสนาม (Q31511 · โซเนีย "วางคอร์…บนสปิริตทีม ทไวไลท์โกธิค") = คลิกเลือกบนกระดาน (isInlineChoice นับการ์ดที่รอ) */
  const candidate = useGame((s) => isChoiceCandidate(s.state, cardId) && !isFxBlocking(s.fx));
  if (!card?.waiting) return null;
  const def = db.get(card.cardNo);
  const label = WAIT_LABEL[card.waiting.to ?? 'trash'];
  return (
    <div
      data-waiting-card={cardId}
      className="relative flex shrink-0 items-center gap-1 select-none"
      title={`${cardName(def)} · ${label}: ${t('ออกจากสนามแล้ว ย้ายจริงเมื่อเอฟเฟกต์ที่เกี่ยวข้องจบ (ยังนับเจ็มและจำนวนสปิริต)')}`}
      data-hover={cardId} onMouseEnter={() => hover(cardId)}
      onMouseLeave={() => hover(null)}
    >
      <div
        data-waiting-face
        className={`relative h-24 w-[4.2rem] shrink-0 rounded ${candidate ? 'cursor-pointer ring-4 ring-fuchsia-400' : 'opacity-45 grayscale-[60%]'}`}
        style={candidate ? { animation: 'fx-choice-glow 1.4s ease-in-out infinite' } : undefined}
        onClick={candidate ? () => useGame.getState().clickFieldCard(cardId) : undefined}
      >
        <CardFace def={def} size="xs" level={card.waiting.level} foil={card.foil} />
        {candidate && (
          <div className={`absolute inset-x-0.5 z-[2] rounded py-px text-center text-[10px] leading-tight font-bold text-white shadow bg-fuchsia-500 ${matTop ? 'top-1/2 -translate-y-1/2 rotate-180' : 'bottom-0.5'}`}>
            {t('คลิกเพื่อเลือก')}
          </div>
        )}
        {braveNo && (
          <div className="absolute -right-2 -bottom-2 h-12 w-[2.1rem] opacity-90">
            <CardFace def={db.get(braveNo)} size="xs" foil={foilOf(card.braves[0])} />
          </div>
        )}
      </div>
      <div className={`flex h-24 w-8 flex-col items-center justify-center rounded bg-black/40 py-1 ring-1 ring-white/10 ${pickable ? '' : 'opacity-70'}`}>
        {card.cores.map((id, i) => (
          <div key={id} className="relative" style={{ marginTop: i === 0 ? 0 : card.cores.length > 3 ? -Math.ceil((24 * card.cores.length - 84) / (card.cores.length - 1)) : 2 }}>
            <Core coreId={id} size="md" board />
          </div>
        ))}
      </div>
      <span
        className={`absolute left-[2.1rem] -translate-x-1/2 rounded-full bg-slate-900/90 px-1.5 text-[10px] leading-4 font-bold whitespace-nowrap text-amber-200 ring-1 ring-amber-300/60 ${matTop ? 'bottom-full mb-0.5 rotate-180' : 'top-full mt-0.5'}`}
      >
        {label}
      </span>
    </div>
  );
}

function FieldCardImpl({ cardId, depleting, trayAside, aura, nexusCompact }: { cardId: string; depleting: boolean; /** เน็กซัสในโซนของธีมแยกโซน: Core คาดบนการ์ด (ไม่มีช่องข้าง) = แคบลง ~1/3 การ์ดใหญ่ขึ้นเมื่อมีหลายใบ */ nexusCompact?: boolean; /** อิมาจินเบรฟ: ถาดคอร์ตั้งข้างการ์ดด้านนี้ (ใต้การ์ดเป็นปุ่มแยกร่าง) */ trayAside?: 'left' | 'right'; /** แสงพลังรอบการ์ด (สีอิมาจินที่ส่งพลังให้ระหว่างโจมตี) */ aura?: string }) {
  const state = useGame((s) => s.state);
  const coreOnCard = usePrefs((p) => p.coreOnCard);
  const dragging = useGame((s) => s.dragging);
  const hasSelection = useGame((s) => s.selectedCores.length > 0);
  const pinned = useGame((s) => s.pinned === cardId);
  /** เป็นตัวเลือกของเอฟเฟกต์ที่รออยู่ (คลิกเพื่อเลือก) · อัญเชิญหลายใบ: ผู้รวมร่างของ Brave ที่กำลังจัด */
  /** BS30 คราวน์-เครน: เลือกสปิริตของคู่แข่งที่จะเสื่อมสภาพก่อนเปิดแผงอัญเชิญ */
  const qxCand = useGame((s) => {
    const q = s.quickExhaustPick;
    const owner = q ? s.state.cards[q.cardId]?.owner : undefined;
    if (!q || !owner || q.picked.includes(cardId)) return false;
    return q.mode === 'destroy' ? !!summonDestroyReduce(s.state, db, owner, q.cardId)?.candidates.includes(cardId) : !!quickSummonExhaust(s.state, db, owner, q.cardId)?.candidates.includes(cardId);
  });
  /** BS30 พิทาย่า: ตัวที่เลือกทำลายเพื่อลดคอสต์ (ไม่ใช่เสื่อมสภาพ) */
  const qxDestroy = useGame((s) => (s.quickExhaustPick?.mode === 'destroy' && s.quickExhaustPick.picked.includes(cardId)) || !!s.play?.destroyForReduction?.includes(cardId));
  /** BS30 คราวน์-เครน: ตัวที่เลือกเสื่อมสภาพไว้แล้ว (แผงอัญเชิญเปิดอยู่) */
  const qxChosen = useGame((s) => !!s.quickExhaustPick?.picked.includes(cardId) || !!s.play?.quickExhaust?.includes(cardId) || !!s.play?.destroyForReduction?.includes(cardId));
  const candidate = useGame((s) => (isChoiceCandidate(s.state, cardId) || isMultiHostCandidate(s, cardId) || isDistributeCandidate(s.state, cardId) || isMultiCardCandidate(s.state, cardId)) && !isFxBlocking(s.fx)) || qxCand;
  /** กำลังถาม Kagemusha: สปิริตตัวนี้คือตัวที่ถูกเล็ง */
  const kageTarget = useGame((s) => {
    const k = kagemushaChoice(s.state);
    // คู่แข่งกำลังเลือก = ไม่ขึ้นป้าย (บอกว่าเขามี Kagemusha ในมือ)
    return k?.target === cardId && !hiddenFrom(s, k.player) && !isFxBlocking(s.fx);
  });
  /** เลือกหลายใบทีเดียว: ตัวนี้ถูกเลือกไว้ */
  const picked = useGame((s) => pickedOf(s).includes(cardId)) || qxChosen;
  /** BS12 คาเมะมิสึ: เน็กซัสนี้คลิกเลือกเสื่อมสภาพแทนคอสต์ได้ / เลือกไว้แล้ว */
  const nexusPayPick = useGame((s) => !!s.playCores?.nexus?.pickable.includes(cardId));
  const nexusPayPicked = useGame((s) => !!s.playCores?.nexus?.picked.includes(cardId));
  /** แบ่งคอร์ที่จะส่งออก: จำนวนที่เลือกจากการ์ดนี้ */
  const allocN = useGame((s) => allocOf(s)[cardId] ?? 0);
  // เทนเซย์: แบ่งคอร์วอยด์ไปวาง (ไม่ใช่ส่งออก)
  const allocPlace = useGame((s) => s.state.choice?.kind === 'distribute' && s.state.choice.to === 'place');
  const matTop = useContext(MatTopCtx);
  /** กำลังเลือก Core สำหรับ [Evolution] ของการ์ดนี้ */
  const evolving = useGame((s) => s.evolveCard === cardId);
  const evolveMode = useGame((s) => !!s.evolveCard);
  const selectedCores = useGame((s) => s.selectedCores);
  const flying = useFlying(cardId);
  /** BS30 พัดการ์ดใต้ Advent (แตะป้ายบนการ์ด / ปุ่มในแผงรายละเอียด) */
  const advFan = useGame((s) => s.adventFanHost === cardId);
  const closeAdvFan = useCallback(() => useGame.setState((s) => (s.adventFanHost === cardId ? { adventFanHost: null } : {})), [cardId]);
  /** BS30 ฉาก Advent กำลังเล่น: ซ่อนหน้าการ์ดจริง (ฉากวาดร่างต้น → แสง → การ์ดใหม่วางลงเอง) */
  const adventHide = useGame((s) => s.fx.some((f) => f.kind === 'advent' && f.cardId === cardId));
  /** เบรฟที่กำลังบินมารวมร่าง: ช่องเบรฟซ่อนไว้จนบินถึง */
  const flyingBraves = useGame((s) => s.fx.filter((f) => f.kind === 'fly' && f.hideTarget).map((f) => (f.kind === 'fly' ? f.cardId : '')).join(','));
  const { clickFieldCard, moveCoresTo, openEvolve, closeEvolve, hover, openPlay } = useGame.getState();
  const [over, setOver] = useState(false);
  /** กำลังลาก Brave จากมือ และสปิริตนี้รวมร่างได้ */
  const braveDrop = useGame((s) => !!s.handDrag && braveHosts(s.state, s.handDrag).includes(cardId));
  /** กำลังลาก Brave บนสนาม และสปิริตนี้รับรวมร่างได้ */
  const fieldBraveDrop = useGame((s) => !!s.braveDrag && braveHosts(s.state, s.braveDrag).includes(cardId));
  const draggingThis = useGame((s) => s.braveDrag === cardId);
  /** อิมาจินเบรฟ: กำลังเลือกสปิริตมารวมร่างฝั่งที่แตะไว้ และตัวนี้เลือกได้ */
  const linkCand = useGame((s) => !!s.imagineLink && imagineOptions(s.state, db, s.imagineLink.imagine).some((o) => o.hostId === cardId && o.side === s.imagineLink!.side));
  /** BS30 Advent: ร่างต้นที่เลือกไว้ (ขึ้นปุ่ม ADVENT) */
  const adventChosen = useGame((s) => !!s.adventPick && s.adventTarget === cardId);
  /** BS30 Advent: กำลังเลือกร่างต้นให้การ์ดในมือซ้อน และตัวนี้ตรงเงื่อนไข */
  const adventCand = useGame((s) => {
    const ap = s.adventPick;
    const owner = ap ? s.state.cards[ap]?.owner : undefined;
    return !!ap && !!owner && adventUsable(s.state, db, owner, ap) && adventTargets(s.state, db, owner, ap).includes(cardId);
  });
  const fxBlocking = useGame((s) => isFxBlocking(s.fx));
  /** Flash Timing: การ์ดนี้มีเอฟเฟกต์ Flash / [Evolution] ที่กดใช้ได้ตอนนี้ */
  const flashReady = useGame((s) => {
    const fp = flashPlayer(s.state);
    if (!fp || !mine(fp) || isFxBlocking(s.fx)) return false;
    const o = responseOptions(s.state, fp);
    return o.activate.includes(cardId) || o.evolve.includes(cardId);
  });
  /** เมนู Brave ที่เปิดอยู่ (Brave เดี่ยวตัวนี้ หรือ Brave ที่รวมร่างกับตัวนี้) */
  const [braveMenu, setBraveMenu] = useState<string | null>(null);
  /** เมนูเอฟเฟกต์ Flash ที่กดใช้เอง (เปิดเมื่อคลิกการ์ด) */
  const [flashOpen, setFlashOpen] = useState(false);
  /** เมนูปรับ Lv (จอสัมผัส · เมนสเต็ปของเรา) */
  const [levelOpen, setLevelOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  /** ตอนนี้การ์ดนี้ไม่มีเอฟเฟกต์ (ถูกทำให้สูญเสียเอฟเฟกต์): ป้ายค้าง กันผู้เล่นสงสัยว่าทำไมไม่ทำงาน */
  const negatedRaw = useNegated(cardId);

  const card = state.cards[cardId]!;
  const def = db.get(card.cardNo);
  const corePick = useCardCorePicker(cardId);
  const corePicker = corePick.open ? <CorePicker cores={card.cores} anchor={corePick.open} title={cardName(def)} onClose={corePick.close} /> : null;
  // BS10 Bunshin: ฝั่งที่มองเห็นการ์ดจริงที่คว่ำอยู่ = หน้าการ์ดจางสลับกับหลังการ์ด (เหมือนเบิร์สที่เซ็ท)
  const realHidden = useGame((s) => hiddenFrom(s, card.owner));
  const bunshinReal = card.realCardNo && !realHidden ? db.get(card.realCardNo) : undefined;
  // ระหว่างแอนิเมชันเอฟเฟกต์: แสดง BP/Lv เดิมไว้ก่อน จนกว่าจะเล่นถึงจังหวะที่ค่าเปลี่ยน
  const held = useHeld(cardId);
  const level = held?.level ?? cardLevel(state, db, cardId);
  const bp = held?.bp ?? currentBp(state, db, cardId);
  // แพนเจีย: เน็กซัสที่ถือว่าเป็นสปิริต = แสดง/โจมตี/ป้องกันแบบสปิริต · "ไม่มีเอฟเฟกต์" เป็นสถานะปกติของมัน (ไม่ขึ้นป้าย/สีเทาไร้เอฟเฟกต์)
  const nexusSpirit = def.type === 'nexus' && !!nexusSpiritOf(state, db, cardId);
  const spirit = isSpiritLike(def) || nexusSpirit;
  const negated = negatedRaw && !nexusSpirit;
  const exhausted = card.state === 'exhausted' || !!held?.exhausted;
  const battle = state.battle;
  const isAttacker = battle?.attackerId === cardId;
  const isBlocker = battle?.blockers.includes(cardId) ?? false;

  // ออนไลน์: จับต้องได้เฉพาะการ์ดของที่นั่งเรา · 2VS2: การ์ดของเพื่อนร่วมทีมโจมตี/ป้องกัน/จัดคอร์/ใช้เอฟเฟกต์ไม่ได้
  // (state อยู่ในมุมของที่นั่งเรา: ที่นั่งที่อยู่ที่ players[เจ้าของ] = ที่นั่งของเครื่องนี้)
  const own = mine(card.owner) && (state.mode !== '2v2' || (card.seat ?? 0) === (state.players[card.owner].active ?? 0));
  const ready = own && spirit && !exhausted && !state.winner && !state.choice;
  // BS29 Double Drive: โจมตีต่อได้แม้เสื่อมสภาพ (canAttackWith ตรวจ attackAgain)
  const canAttack = (ready || (own && spirit && !state.winner && !state.choice && state.attackAgain?.cardId === cardId)) && state.phase === 'attack' && !battle && card.owner === state.turnPlayer && canAttackWith(state, db, cardId);
  const confirming = useGame((s) => s.attackConfirm === cardId);
  const blockConfirming = useGame((s) => s.blockConfirm === cardId);
  /** On Stage (BS07) ที่ทำได้ตอนนี้: ทางเลือกแทนการโจมตี */
  const stageAbs = own && mine(card.owner) ? onStageAbilities(state, db, card.owner, cardId) : [];
  // ป้องกัน: ใช้รายชื่อจาก engine (รวมตัวที่ป้องกันได้แม้เสื่อมสภาพ / กฎป้องกันพิเศษ)
  const canBlock = own && !state.winner && !state.choice && battle?.step === 'declareBlock' && card.owner !== state.turnPlayer && blockCandidates(state).includes(cardId);
  const ownTurnMain = own && inMain(state) && card.owner === state.turnPlayer;
  /** เบรฟที่รวมร่างบนการ์ดนี้: เจ้าของเบรฟสั่งแยกร่าง/ย้ายได้ในเมนสเต็ป (2VS2: ดูที่นั่งของเบรฟ ไม่ใช่ของร่างหลัก) */
  const braveOwnMain = (b: string) =>
    mine(card.owner) && (state.mode !== '2v2' || (state.cards[b]?.seat ?? 0) === (state.players[card.owner].active ?? 0)) && inMain(state) && card.owner === state.turnPlayer;
  const flashOpts = own && !evolveMode && !fxBlocking ? activatableOptions(state, db, card.owner, cardId) : [];
  /** [Evolution] ใช้ได้ตอนนี้ (Main Step ของเรา / Flash timing): อยู่ในเมนูเดียวกับเอฟเฟกต์ Flash */
  const evo = own && !evolveMode && !fxBlocking && canEvolve(state, cardId);
  const menuCount = flashOpts.length + (evo ? 1 : 0);
  // ใช้ได้หมด / หมดจังหวะ: ปิดเมนู
  useEffect(() => {
    if (flashOpen && (menuCount === 0 || adventCand)) setFlashOpen(false);
  }, [flashOpen, menuCount, adventCand]);
  const dropTarget = ownTurnMain && (!!dragging || hasSelection);
  // เมนูปรับ Lv: ปิดเองเมื่อพ้นเมนสเต็ป / มีเรื่องอื่นให้ทำบนกระดาน (จ่ายคอสต์ เลือกเป้า ลากคอร์)
  const levelBusy = useGame((s) => !!(s.state.choice || s.play || s.playCores || s.multi || s.dragging || s.evolveCard || s.imagineLink || s.adventPick || s.quickExhaustPick || s.selectedHandCard));
  const levelUsable = ownTurnMain && !levelBusy && !fxBlocking && !state.winner;
  useEffect(() => {
    if (levelOpen && !levelUsable) setLevelOpen(false);
  }, [levelOpen, levelUsable]);
  const closeLevel = useCallback(() => setLevelOpen(false), []);
  /** แตะการ์ดด้วยนิ้วในเมนสเต็ป = เมนูปรับ Lv (มีทางไปเมนู Flash / รวมร่างเดิม) · คืน true = จัดการแล้ว */
  const tapLevel = (): boolean => {
    if (!levelUsable || hasSelection || !lastInputWasTouch() || lessonRunning()) return false;
    setFlashOpen(false);
    setBraveMenu(null);
    setLevelOpen(!levelOpen);
    return true;
  };
  const levelMenu = levelOpen && levelUsable && (
    <LevelMenu
      cardId={cardId}
      anchor={boxRef}
      onClose={closeLevel}
      extra={[
        ...(menuCount > 0 ? [{ key: 'flash', label: evo && flashOpts.length === 0 ? 'Evolution' : t('ใช้เอฟเฟกต์ของการ์ดนี้'), onClick: () => (setLevelOpen(false), evo && flashOpts.length === 0 ? useGame.getState().openEvolve(cardId) : setFlashOpen(true)) }] : []),
        ...(def.type === 'brave' ? [{ key: 'brave', label: t('รวมร่าง'), onClick: () => (setLevelOpen(false), setBraveMenu(cardId)) }] : []),
      ]}
    />
  );

  const target = useMemo<CoreTarget>(() => ({ cardId }), [cardId]);
  const preview = useDropPreview((dragging || hasSelection) && ownTurnMain && !evolveMode ? target : null);
  const previewText = (() => {
    if (evolving) {
      const after = simulateEvolve(state, cardId, selectedCores);
      return after ? `→ Lv${cardLevel(after, db, cardId)} · BP ${currentBp(after, db, cardId).toLocaleString()}` : null;
    }
    if (!preview) return null;
    if (!preview.players[card.owner].field.includes(cardId)) return 'สูญสลาย!';
    const lv = cardLevel(preview, db, cardId);
    return def.type === 'nexus' ? `→ Lv${lv}` : `→ Lv${lv} · BP ${currentBp(preview, db, cardId).toLocaleString()}`;
  })();

  // กรอบการ์ด: สถานะแรกที่เป็นจริงตามลำดับความสำคัญ
  const ring =
    (
      [
        [picked, 'ring-4 ring-yellow-300 cursor-pointer'],
        [candidate, 'ring-4 ring-fuchsia-400 cursor-pointer'],
        [linkCand, 'ring-4 ring-emerald-300 cursor-pointer'],
        [adventChosen, 'ring-4 ring-amber-200 cursor-pointer -translate-y-1'],
        [adventCand, 'cursor-pointer'],
        [flashReady, 'ring-4 ring-cyan-300'],
        [evolving || over, 'ring-4 ring-emerald-400'],
        [canAttack && confirming, 'ring-4 ring-rose-500 cursor-pointer -translate-y-1'],
        [canAttack, 'ring-4 ring-amber-400 cursor-pointer'],
        [canBlock, 'ring-4 ring-sky-400 cursor-pointer'],
        [dropTarget, 'ring-2 ring-emerald-400/60 cursor-pointer'],
        [isAttacker || isBlocker, 'ring-4 ring-rose-500'],
        [pinned, 'ring-2 ring-slate-300'],
      ] as const
    ).find(([on]) => on)?.[1] ?? '';

  if (def.type === 'nexus' && !nexusSpiritOf(state, db, cardId)) {
    return (
      <div
        ref={boxRef}
        data-field-card={cardId}
        onClickCapture={corePick.onClickCapture}
        data-nexus-pay={nexusPayPick ? (nexusPayPicked ? 'picked' : 'pickable') : undefined}
        className={`relative flex shrink-0 items-center gap-1 rounded-lg bg-black/40 p-1 transition ${flying ? 'invisible' : ''} ${
          nexusPayPicked
            ? 'cursor-pointer ring-4 ring-sky-300'
            : nexusPayPick
              ? 'cursor-pointer ring-4 ring-sky-400/50'
              : candidate
            ? 'cursor-pointer ring-4 ring-fuchsia-400'
            : flashReady
              ? 'cursor-pointer ring-4 ring-cyan-300'
              : over
              ? 'ring-4 ring-emerald-400'
              : dropTarget
                ? 'ring-2 ring-emerald-400/60'
                : pinned
                  ? 'ring-2 ring-slate-300'
                  : 'ring-1 ring-white/10'
        }`}
        data-hover={cardId} onMouseEnter={() => hover(cardId)}
        onMouseLeave={() => hover(null)}
        onClick={() => {
          // กำลังจ่ายคอสต์ (คาเมะมิสึ): คลิกเน็กซัส = เลือก/ยกเลิกเสื่อมสภาพแทน 1 คอสต์
          if (nexusPayPick) {
            useGame.getState().togglePlayNexus(cardId);
            return;
          }
          // เน็กซัสที่มีเอฟเฟกต์ Flash กดใช้ได้ (BSC02 งานขอบคุณแฟนคลับ): เปิด/ปิดเมนู Flash เหมือนสปิริต
          if (tapLevel()) return;
          const st = useGame.getState();
          if (menuCount > 0 && !st.state.choice && !isChoiceCandidate(st.state, cardId) && st.selectedCores.length === 0) {
            togglePinned(cardId);
            setFlashOpen(!flashOpen);
            return;
          }
          clickFieldCard(cardId);
        }}
        {...dropHandlers(dropTarget, () => moveCoresTo(target), setOver)}
      >
        {menuCount > 0 && !flashOpen && (
          <div data-arrow-avoid className="flash-tap pointer-events-none absolute -top-3 left-1/2 z-[6] -translate-x-1/2">
            <div
              className="flex items-center gap-0.5 rounded-md bg-cyan-300 px-2 py-1 text-xs font-black whitespace-nowrap text-slate-900 shadow"
              style={{ animation: 'fx-flash-glow 1.2s ease-in-out infinite' }}
            >
              <Bolt />
              {`Flash${menuCount > 1 ? ` ×${menuCount}` : ''} · ${t('แตะเพื่อใช้')}`}
            </div>
          </div>
        )}
        {flashOpen && menuCount > 0 && <FlashMenu cardId={cardId} anchor={boxRef} onClose={() => setFlashOpen(false)} />}
      {levelMenu}
        {/* จ่ายคอสต์ด้วยการเสื่อมสภาพเน็กซัส (คาเมะมิสึ) */}
        {nexusPayPick && (
          <div
            data-arrow-avoid
            className={`pointer-events-none absolute -top-2 left-1/2 z-[6] -translate-x-1/2 rounded-md px-1.5 py-0.5 text-[10px] font-black whitespace-nowrap shadow ${nexusPayPicked ? 'bg-sky-300 text-slate-900' : 'bg-slate-800 text-sky-200 ring-1 ring-sky-400/60'}`}
          >
            {nexusPayPicked ? t('เสื่อมสภาพ · จ่าย 1') : t('คลิกจ่าย 1')}
          </div>
        )}
        {/* เสื่อมสภาพ: หมุน 90° เหมือนสปิริต (กรอบขยายตามให้ไม่ทับช่อง Core) */}
        <div
          className={`relative flex shrink-0 cursor-pointer items-center justify-center transition-[height,width] duration-300 ${exhausted ? 'h-[4.2rem] w-24' : 'h-24 w-[4.2rem]'}`}
        >
          {/* BS17 ออร์แกนปีกทองคำ: การ์ดที่วางคว่ำใต้เน็กซัสนี้ (โผล่มุมซ้ายล่าง + จำนวนใบ) */}
          {card.under && card.under.length > 0 && <UnderStack nexusId={cardId} count={card.under.length} />}
          <div className={`relative z-[1] h-24 w-[4.2rem] shrink-0 transition-transform duration-300 ${exhausted ? 'rotate-90 brightness-75' : ''}`}>
            <CardFace def={def} size="xs" level={level} foil={card.foil} {...(bunshinReal ? { real: bunshinReal } : {})} />
            {negated && <NegatedTint />}
          </div>
          {card.under && card.under.length > 0 && <UnderCount count={card.under.length} flip={matTop} />}
          <CostBadge cardId={cardId} top={matTop} compact />
          {/* เจ็มของเน็กซัสนี้ */}
          <GemBadge cardId={cardId} compact />
          {negated && <NegatedBadge flip={matTop} compact />}
          {nexusCompact && card.cores.length > 0 && (
            <div data-core-on-card className="tray-well absolute inset-x-0 bottom-[22px] z-[4] flex h-[22px] items-center justify-center rounded border border-sky-300/40 bg-slate-950/75 hover:z-20">
              <CoreTray cores={card.cores} width={exhausted ? 90 : 62} size="sm" />
            </div>
          )}
        </div>
        {nexusCompact ? null : <>
        {/* ช่อง Core แคบ ๆ ข้างการ์ด เรียงแนวตั้ง (หลายดวงซ้อนกันให้พอดีช่อง) · ชื่อ/รายละเอียดดูจากแผงรายละเอียดการ์ด */}
        <div className="flex h-24 w-8 flex-col items-center justify-center rounded bg-black/50 py-1 ring-1 ring-white/10">
          {card.cores.length > 0 ? (
            card.cores.map((id, i) => (
              <div
                key={id}
                className="relative"
                style={{ marginTop: i === 0 ? 0 : card.cores.length > 3 ? -Math.ceil((24 * card.cores.length - 84) / (card.cores.length - 1)) : 2, zIndex: card.cores.length - i }}
              >
                <Core coreId={id} size="md" board />
              </div>
            ))
          ) : (
            // ช่องว่าง: placeholder รูป Core เส้นประ
            <div className="flex flex-col items-center gap-1 select-none">
              <svg viewBox="0 0 24 24" className="h-5 w-5 text-sky-300/30">
                <polygon points="12,2 21,7 21,17 12,22 3,17 3,7" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 2" />
              </svg>
              <span className="text-[8px] text-slate-500">CORE</span>
            </div>
          )}
        </div>
        </>}
        {previewText && (
          <span data-arrow-avoid className="absolute top-full left-1/2 z-10 mt-0.5 -translate-x-1/2 rounded bg-emerald-400 px-1 text-center text-[10px] font-bold whitespace-nowrap text-slate-900">
            {previewText === 'สูญสลาย!' ? t('สูญสลาย!') : previewText}
          </span>
        )}
        {corePicker}
      </div>
    );
  }

  /** เบรฟที่แสดงหลังการ์ด: อิมาจินแสดงแยกตรงกลางกลุ่ม (ImagineGroup) */
  const shownBraves = card.braves.filter((b) => !isImagine(db.get(state.cards[b]!.cardNo)));
  /** เบรฟที่รวมร่าง: การ์ดเกือบเต็มใบอยู่หลังผู้รวมร่าง โผล่ด้านบน (ตำแหน่งจาก braveSlot) */
  const braveCard = (b: string, bi: number) => {
          // เป็นเป้าหมายให้เลือก (เช่น ทำลายเบรฟที่รวมร่างอยู่)
          const braveCandidate = !fxBlocking && isChoiceCandidate(state, b);
          const slot = braveSlot(bi, shownBraves.length);
          const rot = exhausted ? 90 : 0;
          // ขนาดการ์ดเบรฟ (rem) ตามแนวที่วาง: เสื่อมสภาพ = นอนที่ตำแหน่งเดิม
          const bw = slot.scale * 7;
          const bh = slot.scale * 10;
          // แยกร่าง/ย้ายเบรฟ = เจ้าของเบรฟ (2VS2: เบรฟของเราที่รวมร่างกับสปิริตของเพื่อน ดึงกลับได้ · ของเพื่อนบนสปิริตเรา ไม่ได้)
          const braveMain = braveOwnMain(b);
          return (
          <div
            key={b}
            data-brave-card={b}
            data-brave-rot={rot}
            className={`absolute rounded-lg ${exhausted ? 'brightness-75' : ''} ${flyingBraves.split(',').includes(b) ? 'invisible' : ''} shadow-[0_4px_14px_rgba(0,0,0,0.75)] ${
              braveCandidate ? 'cursor-pointer ring-4 ring-fuchsia-400' : 'ring-2 ring-emerald-300'
            }`}
            title={`Brave: ${cardName(db.get(state.cards[b]!.cardNo))}${braveMain ? ` · ${t('คลิกเพื่อแยกร่าง/ย้าย')}` : ''}`}
            data-hover={b}
            onMouseEnter={(e) => {
              e.stopPropagation();
              hover(b);
            }}
            onClick={(e) => {
              if (braveCandidate) {
                e.stopPropagation();
                useGame.getState().choose(b);
                return;
              }
              e.stopPropagation();
              // คลิกเบรฟ = เปิดรายละเอียดของเบรฟ (ไม่ใช่ผู้รวมร่าง) · เทิร์นเราใน Main Step เปิดเมนูแยกร่าง/ย้ายด้วย
              togglePinned(b);
              if (!braveMain || state.choice) return;
              setBraveMenu(braveMenu ? null : b);
            }}
            draggable={braveMain && !fxBlocking && !state.choice}
            onDragStart={(e) => {
              e.stopPropagation();
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', 'brave:' + b);
              beginCardDrag(e);
              setBraveMenu(null);
              useGame.getState().startBraveDrag(b);
            }}
            onDragEnd={() => useGame.getState().endBraveDrag()}
            style={{ width: `${bw}rem`, height: `${bh}rem`, left: `calc(${slot.ax}% - ${bw / 2}rem)`, top: `calc(${slot.ay}% - ${bh / 2}rem)`, zIndex: slot.z, transform: `rotate(${rot}deg)`, transition: 'transform 0.3s', ...(braveCandidate ? { animation: 'fx-choice-glow 1.4s ease-in-out infinite' } : braveMain ? { cursor: 'pointer' } : {}) }}
          >
            <CardFace def={db.get(state.cards[b]!.cardNo)} size="sm" foil={state.cards[b]!.foil} />
            {/* อิมาจินเบรฟ: ป้ายฝั่งที่รวมร่าง */}
            {imagineSide(state, b, cardId) && (
              <span className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-emerald-600 px-1 text-[9px] font-bold text-white shadow">
                {imagineSide(state, b, cardId) === 'right' ? t('รวมร่างขวา') : t('รวมร่างซ้าย')}
              </span>
            )}
          </div>
          );
  };

  return (
    <div
      data-field-card={cardId}
      onClickCapture={corePick.onClickCapture}
      className={`flex shrink-0 flex-col items-center gap-1 transition-[width,margin] duration-300 ${exhausted ? 'w-40' : 'w-28'} ${flying ? 'invisible' : ''}`}
      // เบรฟที่รวมร่างโผล่ด้านบน (เสื่อมสภาพ = โผล่ด้านขวา): เผื่อที่ไว้ไม่ให้ทับการ์ดใบอื่น
      style={braveMargins(shownBraves.length, exhausted)}
      data-hover={cardId} onMouseEnter={() => hover(cardId)}
      onMouseLeave={() => hover(null)}
      {...(braveDrop
        ? dropHandlers(true, () => {
            const brave = useGame.getState().handDrag;
            useGame.getState().endHandDrag();
            if (brave) openPlay(brave, 'summon', undefined, cardId);
          }, setOver)
        : fieldBraveDrop
          ? dropHandlers(true, () => useGame.getState().dropBrave(cardId), setOver)
          : dropHandlers(dropTarget, () => moveCoresTo(target), setOver))}
    >
      {/* กล่องนอกมีขนาดเท่าการ์ดที่เห็นจริง (เสื่อมสภาพ = นอน 90°) ป้ายทั้งหมดอยู่ในกล่องนี้ จึงไม่หมุนตาม */}
      <div
        onClick={() => {
          if (tapLevel()) return;
          // Brave เดี่ยวของเราใน Main Step: เปิดเมนูรวมร่าง
          const st = useGame.getState();
          if (def.type === 'brave' && ownTurnMain && st.selectedCores.length === 0 && !st.state.choice && !isChoiceCandidate(st.state, cardId)) {
            // ปักแผงรายละเอียดด้วย (เหมือนการ์ดใบอื่น · เจ้าของโปรเจกต์ทัก 2026-12-21: เบรฟยืนเดี่ยวปักไม่ได้)
            togglePinned(cardId);
            setBraveMenu(braveMenu ? null : cardId);
            return;
          }
          // มีเอฟเฟกต์ Flash / [Evolution] ที่กดใช้ได้: เปิด/ปิดเมนูเหนือการ์ด (เลือก Core ไว้ = ย้าย Core มาวางตามปกติ)
          // ระหว่างเลือกร่างต้น Advent และตัวนี้เป็นร่างต้นได้ = แตะเพื่อเลือก Advent ก่อน (ผู้เล่นแจ้ง 86.9.1: Flash บนสปิริตกับ Advent ชนกัน)
          if (menuCount > 0 && !adventCand && !st.state.choice && !isChoiceCandidate(st.state, cardId) && st.selectedCores.length === 0) {
            // แตะการ์ด = ปักแผงรายละเอียดการ์ดด้วย (เหมือนการ์ดใบอื่น) พร้อมเปิดเมนู
            togglePinned(cardId);
            setFlashOpen(!flashOpen);
            return;
          }
          clickFieldCard(cardId);
        }}
        ref={boxRef}
        className={`card-lift relative isolate flex items-center justify-center ${coreOnCard ? 'hover:z-10' : ''} ${exhausted ? 'h-28 w-40' : 'h-40 w-28'} ${draggingThis ? 'opacity-40' : ''} ${adventHide ? 'invisible' : ''}`}
        draggable={def.type === 'brave' && ownTurnMain && !fxBlocking && !state.choice}
        onDragStart={(e) => {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', 'brave:' + cardId);
          beginCardDrag(e);
          setBraveMenu(null);
          useGame.getState().startBraveDrag(cardId);
        }}
        onDragEnd={() => useGame.getState().endBraveDrag()}
      >
        {/* อิมาจินเบรฟส่งพลังให้: แสงรอบการ์ดเต้นช้า ๆ จนจบการต่อสู้ (กล่องนี้ขนาดเท่าการ์ดที่เห็นจริง = ตามท่านอน) */}
        {aura && <div className="imagine-aura pointer-events-none absolute inset-0 -z-10 rounded-lg" style={{ boxShadow: `0 0 22px 7px ${aura}` }} />}
        {/* BS27 Poison Blade: การ์ดที่วางคว่ำใต้สปิริต/อัลติเมทนี้ */}
        {card.under && card.under.length > 0 && <UnderStack nexusId={cardId} count={card.under.length} big lying={exhausted} />}
        {/* การ์ด + เบรฟที่รวมร่างหมุนไปด้วยกันตอนเสื่อมสภาพ */}
        {/* เบรฟ (z-0) อยู่หลังการ์ด (z-1) · ป้าย BP / คอสต์ อยู่บนสุด · กล่องนี้ isolate = ไม่ซ้อนข้ามการ์ดใบอื่น */}
        {shownBraves.map((b, bi) => braveCard(b, bi))}
        <div className={`relative z-[1] h-40 w-28 shrink-0 transition-transform duration-300 ${exhausted ? 'rotate-90' : ''}`}>
        <div
          data-card-face
          className={`relative z-[1] h-40 w-28 shrink-0 rounded-lg ${exhausted ? 'brightness-75' : ''} ${ring}`}
          style={
            candidate
              ? { animation: 'fx-choice-glow 1.4s ease-in-out infinite' }
              : flashReady
                ? { animation: 'fx-flash-glow 1.2s ease-in-out infinite' }
                : undefined
          }
        >
          <CardFace def={def} level={level} foil={card.foil} {...(bunshinReal ? { real: bunshinReal } : {})} />
          {negated && <NegatedTint />}
          {kageTarget && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-lg ring-4 ring-rose-500" style={{ animation: 'fx-choice-glow 1.4s ease-in-out infinite' }}>
              <span className="rounded bg-rose-600 px-1.5 py-0.5 text-xs font-black text-white shadow">{t('ถูกเล็ง')}</span>
            </div>
          )}
        </div>
        </div>
        {card.under && card.under.length > 0 && <UnderCount count={card.under.length} flip={matTop} />}
        {spirit && (
          <div data-arrow-avoid
            className={`absolute top-0.5 right-0.5 z-[3] rounded-md px-1.5 py-0.5 text-sm font-black shadow ${matTop ? 'rotate-180' : ''} ${
              card.turnBp > 0 || bp > (def.levels.find((l) => l.level === level)?.bp ?? 0) ? 'bg-yellow-300 text-slate-900' : 'bg-black/85 text-yellow-300'
            }`}
          >
            {bp.toLocaleString()}
          </div>
        )}
        {/* คอสต์ ณ ตอนนี้ (รวมเบรฟที่รวมร่าง / เอฟเฟกต์เปลี่ยนคอสต์) · ต่างจากคอสต์บนการ์ด = สีเหลือง */}
        <CostBadge cardId={cardId} top={matTop} />
        <ImagineBadges cardId={cardId} flip={matTop} />
        {/* เจ็มของการ์ดนี้ (ทุกการ์ดที่มีเจ็ม) */}
        <GemBadge cardId={cardId} />
        {negated && <NegatedBadge flip={matTop} />}
        <LockCountBadge cardId={cardId} flip={matTop} />
        <AdventBadge cardId={cardId} flip={matTop} onToggle={() => useGame.setState((s) => ({ adventFanHost: s.adventFanHost === cardId ? null : cardId }))} />
        {advFan && <AdventFan hostId={cardId} anchor={boxRef} onClose={closeAdvFan} />}
        {/* 2VS2: เจ้าของการ์ด (สนามรวมของทีม: จัดคอร์/โจมตีได้เฉพาะของตัวเอง) */}
        {state.mode === '2v2' && <OwnerTag cardId={cardId} top={matTop} />}
        {/* แบ่งคอร์ที่จะส่งออก: จำนวนที่เลือกจากตัวนี้ + ปุ่มลด */}
        {allocN > 0 && (
          <div className={`absolute inset-x-0 z-[7] flex items-center justify-center gap-1 ${matTop ? 'top-2 rotate-180' : 'bottom-2'}`}>
            <button
              type="button"
              aria-label={t('ลด 1 เม็ด')}
              onClick={(e) => {
                e.stopPropagation();
                useGame.getState().allocAdd(cardId, -1);
              }}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/90 text-lg font-black text-white shadow ring-2 ring-fuchsia-300 hover:bg-slate-700"
            >
              −
            </button>
            <span className="rounded-md bg-fuchsia-500 px-2 py-0.5 text-sm font-black whitespace-nowrap text-white shadow-lg">{allocPlace ? t('วาง {n}', { n: allocN }) : t('ส่ง {n}', { n: allocN })}</span>
          </div>
        )}
        {/* มีเอฟเฟกต์ Flash / [Evolution] ที่กดใช้ได้: ป้ายบอกให้คลิกการ์ด (Main Step มีแค่ Evolution = ป้าย Evolution สีเขียว) · ระหว่างเลือกร่างต้น Advent ซ่อน (ปุ่ม ADVENT อยู่ตรงนี้) */}
        {/* สิทธิ์ Flash ของเรา: ป้ายใหญ่ขึ้น + "แตะเพื่อใช้" + เด้งเบา ๆ (ผู้เล่นรายงาน 86.10.2 สามครั้ง: ไม่รู้ว่า Thunder Soar ของเกล-ฟีนิกซ์ Z ต้องแตะการ์ดใช้เอง) */}
        {menuCount > 0 && !flashOpen && !adventCand && (
          <div data-arrow-avoid className={`pointer-events-none absolute top-6 left-1/2 z-[6] -translate-x-1/2 ${flashPlayer(state) ? 'flash-tap' : ''}`}>
            <div
              className={`flex items-center gap-0.5 rounded-md font-black whitespace-nowrap text-slate-900 shadow ${flashPlayer(state) ? 'bg-cyan-300 px-2 py-1 text-xs' : 'bg-emerald-400 px-1.5 py-0.5 text-[10px]'}`}
              style={flashPlayer(state) ? { animation: 'fx-flash-glow 1.2s ease-in-out infinite' } : undefined}
            >
              <Bolt />
              {flashPlayer(state) ? `Flash${menuCount > 1 ? ` ×${menuCount}` : ''} · ${t('แตะเพื่อใช้')}` : 'Evolution'}
            </div>
          </div>
        )}
        {braveMenu && (braveMenu === cardId ? ownTurnMain : braveOwnMain(braveMenu)) && <BraveMenu braveId={braveMenu} anchor={boxRef} onClose={() => setBraveMenu(null)} {...(braveMenu !== cardId ? { fromHost: cardId } : {})} />}
        {/* BS30 Advent: ร่างต้นที่ตรงเงื่อนไข = ขอบทองเรืองแสง + แสงพุ่งขึ้นเป็นระยะ · เลือกแล้ว = ปุ่ม ADVENT ลอยเหนือการ์ด */}
        {adventCand && <AdventAura chosen={adventChosen} />}
        {qxChosen && (
          <div className={`pointer-events-none absolute -top-3 left-1/2 z-[5] -translate-x-1/2 rounded-full bg-yellow-300 px-2 py-0.5 text-[10px] font-black whitespace-nowrap text-slate-950 shadow ${matTop ? 'rotate-180' : ''}`}>
            {qxDestroy ? t('ทำลายเพื่อลดคอสต์') : t('เสื่อมสภาพ · คอสต์ −{n}', { n: fieldCost(state, db, cardId) })}
          </div>
        )}
        {adventCand && !adventChosen && (
          <div data-arrow-avoid className="pointer-events-none absolute inset-x-1 bottom-1 z-10 rounded bg-amber-300/95 py-0.5 text-center text-[11px] font-black text-slate-900 shadow">
            {t('แตะเพื่อเลือก')}
          </div>
        )}
        {adventChosen && (
          <button
            data-arrow-avoid
            data-advent-confirm
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              useGame.getState().confirmAdvent();
            }}
            className="absolute -top-7 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center"
            style={{ animation: 'attack-btn-in 0.25s cubic-bezier(.2,1.4,.4,1) both' }}
            title="Advent"
          >
            <span className="relative flex h-14 w-14 items-center justify-center rounded-full border-2 border-amber-50 bg-gradient-to-b from-amber-300 to-orange-600 text-white shadow-[0_0_20px_rgba(251,191,36,0.95),inset_0_2px_6px_rgba(255,255,255,0.5)] transition hover:scale-110">
              <span className="absolute inset-0 rounded-full border-2 border-amber-100/80" style={{ animation: 'login-ring 1.6s ease-out infinite' }} />
              {/* แสงพุ่งขึ้น (ลูกศร + ประกาย) */}
              <svg viewBox="0 0 24 24" className="h-7 w-7 drop-shadow" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M12 21V8" />
                <path d="m6.5 12.5 5.5-5.5 5.5 5.5" />
                <path d="M12 2.5v1.5M5 4.5l1 1M19 4.5l-1 1" />
              </svg>
            </span>
            <span className="-mt-1 rounded bg-black/60 px-1.5 text-sm font-black text-amber-100 [text-shadow:0_0_6px_rgba(251,191,36,0.95)]">ADVENT</span>
          </button>
        )}
        {(braveDrop || fieldBraveDrop) && (
          <div data-arrow-avoid className="absolute inset-x-1 bottom-1 z-10 rounded bg-emerald-400 py-0.5 text-center text-xs font-bold text-slate-900 shadow">
            {over ? t('ปล่อยเพื่อรวมร่าง') : t('รวมร่างได้')}
          </div>
        )}
        {!isBlocker && battle?.chosenBlockers.includes(cardId) && (
          <div data-arrow-avoid className="absolute -top-2.5 left-1/2 z-10 -translate-x-1/2 rounded bg-fuchsia-500 px-1.5 text-[11px] font-black whitespace-nowrap text-white shadow">
            🎯 {t('ถูกเลือกให้ป้องกัน')}
          </div>
        )}
        {(isAttacker || isBlocker) && (
          <div data-arrow-avoid className={`absolute -top-2.5 -left-2 rounded px-1.5 text-xs font-black text-white shadow ${isAttacker ? 'bg-rose-600' : 'bg-sky-600'}`}>
            {isAttacker ? t('โจมตี') : t('ป้องกัน')}
          </div>
        )}
        {candidate && allocN === 0 && (
          <div data-arrow-avoid
            className={`absolute inset-x-1 rounded py-0.5 text-center text-xs font-bold shadow ${matTop ? 'top-1/2 -translate-y-1/2 rotate-180' : 'bottom-1'} ${picked ? 'bg-yellow-300 text-slate-900' : 'bg-fuchsia-500 text-white'}`}
          >
            {picked ? t('เลือกแล้ว ✓') : t('คลิกเพื่อเลือก')}
          </div>
        )}
        {canAttack && !confirming && (
          <div data-arrow-avoid className="absolute inset-x-1 bottom-1 rounded bg-amber-400 py-0.5 text-center text-xs font-bold text-slate-900">{t('คลิกเพื่อโจมตี')}</div>
        )}
        {/* On Stage (BS07): ทำได้แทนการโจมตี · ก่อนกด = ป้ายบนการ์ด · กดการ์ดแล้ว = ปุ่มข้างปุ่มดาบ */}
        {canAttack && stageAbs.length > 0 && !confirming && (
          <div data-arrow-avoid className="pointer-events-none absolute top-6 left-1/2 z-[6] -translate-x-1/2 rounded-md bg-pink-400 px-1.5 py-0.5 text-[10px] font-black whitespace-nowrap text-slate-900 shadow">On Stage</div>
        )}
        {/* On Stage: ปุ่มวงกลมแบบเดียวกับปุ่มดาบ วางคู่กัน (ดาบซ้าย · On Stage ขวา) */}
        {canAttack &&
          confirming &&
          stageAbs.map((ab, i) => (
            <button data-arrow-avoid
              key={ab.source}
              type="button"
              title={ab.label}
              onClick={(e) => {
                e.stopPropagation();
                useGame.setState({ attackConfirm: null });
                useGame.getState().dispatch({ type: 'onStage', player: card.owner, cardId, source: ab.source });
              }}
              className="absolute -top-7 z-20 flex -translate-x-1/2 flex-col items-center"
              style={{ left: `calc(50% + ${38 + i * 76}px)`, animation: 'attack-btn-in 0.25s 0.05s cubic-bezier(.2,1.4,.4,1) both' }}
            >
              <span className="relative flex h-14 w-14 items-center justify-center rounded-full border-2 border-pink-100 bg-gradient-to-b from-pink-400 to-fuchsia-700 text-white shadow-[0_0_18px_rgba(244,114,182,0.9),inset_0_2px_6px_rgba(255,255,255,0.45)] transition hover:scale-110">
                <span className="absolute inset-0 rounded-full border-2 border-pink-200/70" style={{ animation: 'login-ring 1.6s ease-out infinite' }} />
                {/* ไมโครโฟน (ธีมไอดอลของ On Stage) */}
                <svg viewBox="0 0 24 24" className="h-7 w-7 drop-shadow" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <rect x="9" y="2" width="6" height="12" rx="3" />
                  <path d="M5 10a7 7 0 0 0 14 0" />
                  <path d="M12 17v5" />
                  <path d="M8 22h8" />
                </svg>
              </span>
              <span className="-mt-1 rounded bg-black/60 px-1.5 text-sm font-black whitespace-nowrap text-white [text-shadow:0_0_6px_rgba(244,114,182,0.9)]">
                {ab.keyword ? 'On Stage' : t('กลับใต้เด็ค')}
              </span>
            </button>
          ))}
        {/* ยืนยันโจมตี: ปุ่มวงกลมรูปดาบลอยเหนือการ์ด (กดปุ่ม หรือคลิกการ์ดซ้ำ = โจมตี) */}
        {canAttack && confirming && (
          <button data-arrow-avoid data-tutorial="attack-btn"
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              useGame.getState().confirmAttack(true);
            }}
            className="absolute -top-7 z-20 flex -translate-x-1/2 flex-col items-center"
            // มีปุ่ม On Stage: ดาบขยับไปซ้าย วางคู่กัน
            style={{ left: stageAbs.length > 0 ? 'calc(50% - 38px)' : '50%', animation: 'attack-btn-in 0.25s cubic-bezier(.2,1.4,.4,1) both' }}
            title={t('โจมตี')}
          >
            <span className="relative flex h-14 w-14 items-center justify-center rounded-full border-2 border-sky-100 bg-gradient-to-b from-sky-400 to-blue-700 text-white shadow-[0_0_18px_rgba(56,189,248,0.9),inset_0_2px_6px_rgba(255,255,255,0.45)] transition hover:scale-110">
              <span className="absolute inset-0 rounded-full border-2 border-sky-200/70" style={{ animation: 'login-ring 1.6s ease-out infinite' }} />
              <svg viewBox="0 0 24 24" className="h-7 w-7 drop-shadow" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M14.5 17.5 3 6V3h3l11.5 11.5" />
                <path d="m13 19 6-6" />
                <path d="m16 16 4 4" />
                <path d="m19 21 2-2" />
              </svg>
            </span>
            <span className="-mt-1 rounded bg-black/60 px-1.5 text-sm font-black text-white [text-shadow:0_0_6px_rgba(56,189,248,0.9)]">Attack</span>
          </button>
        )}
        {canBlock && !blockConfirming && (
          <div data-arrow-avoid className="absolute inset-x-1 bottom-1 rounded bg-sky-400 py-0.5 text-center text-xs font-bold text-slate-900">{t('คลิกเพื่อป้องกัน')}</div>
        )}
        {/* ยืนยันป้องกัน: ปุ่มวงกลมรูปโล่ลอยเหนือการ์ด (กดปุ่ม = ป้องกัน · คลิกการ์ดซ้ำ = พับปุ่ม) */}
        {canBlock && blockConfirming && (
          <button data-arrow-avoid
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              useGame.getState().confirmBlock(true);
            }}
            // แผ่นสนามฝั่งบน (หมุน 180°): วางไว้ขอบล่างของการ์ด = ด้านบนบนจอ และหมุนกลับให้อ่านตรง
            className={`absolute left-1/2 z-20 flex -translate-x-1/2 flex-col items-center ${matTop ? '-bottom-7 rotate-180' : '-top-7'}`}
            style={{ animation: 'attack-btn-in 0.25s cubic-bezier(.2,1.4,.4,1) both' }}
            title={t('ป้องกัน')}
          >
            <span className="relative flex h-14 w-14 items-center justify-center rounded-full border-2 border-emerald-100 bg-gradient-to-b from-emerald-400 to-teal-700 text-white shadow-[0_0_18px_rgba(52,211,153,0.9),inset_0_2px_6px_rgba(255,255,255,0.45)] transition hover:scale-110">
              <span className="absolute inset-0 rounded-full border-2 border-emerald-200/70" style={{ animation: 'login-ring 1.6s ease-out infinite' }} />
              <svg viewBox="0 0 24 24" className="h-7 w-7 drop-shadow" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </span>
            <span className="-mt-1 rounded bg-black/60 px-1.5 text-sm font-black text-white [text-shadow:0_0_6px_rgba(52,211,153,0.9)]">Block</span>
          </button>
        )}
        {previewText && (
          <div data-arrow-avoid
            className={`pointer-events-none absolute inset-x-1 bottom-1 z-[5] rounded py-1 text-center text-sm font-bold shadow-lg ${
              previewText === 'สูญสลาย!' ? 'bg-rose-600 text-white' : 'bg-emerald-400 text-slate-900'
            }`}
          >
            {previewText === 'สูญสลาย!' ? t('สูญสลาย!') : previewText}
          </div>
        )}
        {spirit && level === 0 && !previewText && (
          <div data-arrow-avoid className="pointer-events-none absolute inset-x-1 top-1/3 z-[5] rounded bg-rose-700/90 py-1 text-center text-xs font-bold text-white shadow-lg">
            {t('Core ไม่พอ')}
            <br />
            <span className="font-normal">{t('สูญสลายเมื่อยืนยัน')}</span>
          </div>
        )}
        {depleting && !previewText && level > 0 && (
          <div data-arrow-avoid className="pointer-events-none absolute inset-x-1 bottom-1 z-[5] rounded bg-rose-600 py-1 text-center text-sm font-bold text-white shadow-lg">{t('จะสูญสลาย!')}</div>
        )}
        {/* ตั้งค่า "ตำแหน่ง Core = บนการ์ด": แถบคอร์คาดเหนือป้าย Lv/เจ็ม (แถวเตี้ยลง = การ์ดใหญ่ขึ้น) · อยู่ในกล่องการ์ด = คลิกพื้นที่ว่างของแถบ = คลิกการ์ด · ไม่หมุนตอนเสื่อมสภาพ */}
        {coreOnCard && card.cores.length > 0 && (
          <div
            data-core-on-card
            className={`tray-well absolute inset-x-[3px] bottom-[42px] z-[4] hover:z-20 flex h-[27px] items-center justify-center rounded-md border px-0.5 ${over ? 'border-emerald-400 bg-emerald-700/70' : 'border-sky-300/40 bg-slate-950/75'}`}
          >
            <CoreTray cores={card.cores} width={exhausted ? 148 : 100} />
          </div>
        )}
      </div>

      {/* ถาด Core: ลากออกไปได้ วางเข้ามาได้ */}
      {!coreOnCard && <div
        onClick={() => clickFieldCard(cardId)}
        className={`tray-well z-[2] flex h-8 items-center justify-center rounded-md border px-1 py-0.5 ${
          trayAside ? `absolute top-[5rem] w-[6.5rem] -translate-y-1/2 rotate-90 ${trayAside === 'left' ? '-left-[4.5rem]' : exhausted ? 'left-[8rem]' : 'left-[5rem]'}` : 'relative w-full'
        } ${
          over ? 'border-emerald-400 bg-emerald-400/20' : 'border-white/10 bg-black/40'
        }`}
      >
        {card.cores.length > 0 ? (
          <CoreTray cores={card.cores} width={exhausted ? 148 : 100} />
        ) : (
          <span className="text-[11px] text-slate-500">{t('ไม่มี Core')}</span>
        )}
      </div>}
      {evolving && (
        <button type="button" onClick={closeEvolve} className="w-full rounded-md bg-slate-700 py-1 text-xs font-bold text-emerald-300 shadow">
          {t('กำลังเลือก Core… (ยกเลิก)')}
        </button>
      )}
      {/* เอฟเฟกต์ Flash ที่กดใช้เอง (โซอุม / โอกุมะ / Assault / ที่ Brave ให้) + [Evolution]: คลิกการ์ด → เมนูลอยเหนือการ์ด */}
      {flashOpen && menuCount > 0 && <FlashMenu cardId={cardId} anchor={boxRef} onClose={() => setFlashOpen(false)} />}
      {levelMenu}
      {corePicker}
    </div>
  );
}
/**
 * การ์ดบนสนาม: memo = แผ่นสนาม (PlayerMat) render ใหม่ทุกครั้งที่แอนิเมชันเริ่ม/จบ แต่ props ของการ์ดไม่เปลี่ยน → ไม่ต้องวาดการ์ดทุกใบ + คอร์ทุกเม็ดใหม่
 * (การ์ดยังอัปเดตเองตาม selector ของตัวเองใน store · วัดแล้วเป็นต้นเหตุเฟรมค้างบนมือถือ)
 */
const FieldCard = memo(FieldCardImpl);

// ---------------------------------------------------------------- playmat

/** ช่องบนแผ่นรองเล่น: กรอบขอบโลหะ ชื่อช่องตัวสลัก + คำอ่านภาษาไทย */
/**
 * มุโดว / เฮล-สคัล: คอร์ในรีเสิร์ฟ/แทรชของคู่แข่งเป็นตัวเลือกหนึ่งในหน้าแบ่งคอร์ (choice distribute)
 * คลิกช่อง = +1 เม็ด · ปุ่ม − = ลด
 */
export function PileAlloc({ pileId, label }: { pileId: string; label: string }) {
  const candidate = useGame((s) => isDistributeCandidate(s.state, pileId) && !isFxBlocking(s.fx));
  const n = useGame((s) => allocOf(s)[pileId] ?? 0);
  // BS28 เซย์ริวบิ: แบ่งคอร์ในแทรชมาวางที่รีเสิร์ฟของเรา = "วาง"
  const place = useGame((s) => s.state.choice?.kind === 'distribute' && s.state.choice.to === 'place');
  // ฝั่งคู่แข่งหมุน 180°: หมุนป้ายกลับให้อ่านได้
  const matTop = useContext(MatTopCtx);
  if (!candidate) return null;
  return (
    <div
      className={`absolute inset-0 z-20 flex cursor-pointer items-center justify-center rounded-lg ring-4 ring-fuchsia-400 ${matTop ? 'rotate-180' : ''}`}
      style={{ animation: 'fx-choice-glow 1.4s ease-in-out infinite' }}
      onClick={(e) => {
        e.stopPropagation();
        useGame.getState().allocAdd(pileId, 1);
      }}
      title={t('คลิกเพื่อส่งคอร์จาก{label} 1 เม็ด', { label })}
    >
      {n > 0 ? (
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label={t('ลด 1 เม็ด')}
            onClick={(e) => {
              e.stopPropagation();
              useGame.getState().allocAdd(pileId, -1);
            }}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/90 text-lg font-black text-white shadow ring-2 ring-fuchsia-300 hover:bg-slate-700"
          >
            −
          </button>
          <span className="rounded-md bg-fuchsia-500 px-2 py-0.5 text-sm font-black whitespace-nowrap text-white shadow-lg">{place ? t('วาง {n}', { n }) : t('ส่ง {n}', { n })}</span>
        </div>
      ) : (
        <span className="rounded bg-fuchsia-500 px-1.5 py-0.5 text-[11px] font-bold text-white shadow">{t('คลิก: คอร์จาก{label}', { label })}</span>
      )}
    </div>
  );
}

function MatSlot({
  label,
  sub,
  count,
  children,
  className = '',
  ...rest
}: {
  label: string;
  sub: string;
  count?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
} & React.HTMLAttributes<HTMLDivElement>) {
  // สนามคู่แข่ง (หมุน 180°): ชื่อช่องและตัวเลขหันมาทางเรา (ผู้เล่นขอ: อ่านง่าย)
  const matTop = useContext(MatTopCtx);
  return (
    <div
      className={`slot-frame relative flex flex-col gap-1 rounded-lg p-1.5 ${className}`}
      {...rest}
    >
      <div className={`flex items-baseline justify-between gap-1 leading-none ${matTop ? 'rotate-180' : ''}`}>
        <span className="font-serif text-[15px] font-bold tracking-wider text-slate-100 [text-shadow:0_1px_0_#000,0_0_8px_rgba(255,255,255,0.3)]">
          {label}
          <span className="ml-1 font-sans text-[10px] font-normal tracking-normal text-slate-400 [text-shadow:none]">{sub}</span>
        </span>
        {count !== undefined && <span className="text-xs font-semibold text-slate-300">{count}</span>}
      </div>
      {children}
    </div>
  );
}

/**
 * 2VS2: ช่องของคนที่สองของทีม (partner) = โซนที่ players[p].partner (state อยู่ในมุมของที่นั่งเรา: คนหลัก = ที่นั่งที่แสดงอยู่)
 * ช่องของคนที่สองดูได้อย่างเดียว (จัดคอร์/เซ็ทเบิร์ส/อัญเชิญจากแทรช = เจ้าของทำจากเครื่องตัวเอง)
 */
function zoneOf(state: GameState, player: PlayerId, partner?: boolean) {
  return partner ? state.players[player].partner! : state.players[player];
}
/** id กองคอร์ของคนนี้ในหน้าแบ่งคอร์ (pile:<กอง>:<ฝั่ง>[:1] ตามที่นั่งจริง) */
function pileId(state: GameState, kind: 'reserve' | 'trash', player: PlayerId, partner?: boolean): string {
  const active = state.players[player].active ?? 0;
  const seat = partner ? (active ? 0 : 1) : active;
  return `pile:${kind}:${player}${seat ? ':1' : ''}`;
}

function LifeSlot({ player, partner }: { player: PlayerId; partner?: boolean }) {
  const state = useGame((s) => s.state);
  const blocking = useGame((s) => isFxBlocking(s.fx));
  const dispatch = useGame((s) => s.dispatch);
  const life = zoneOf(state, player, partner).life;
  const heldLife = useShownLife(player);
  const shownLife = partner ? life.length : heldLife;
  const slots = Math.max(state.config.initialLife, life.length, state.solo === player ? 10 : 6);
  const dense = slots > 6;
  // ช่วงประกาศป้องกัน: คลิกแผง Life ของฝ่ายป้องกัน = ไม่ป้องกัน (รับการโจมตีด้วย Life)
  const battle = state.battle;
  const canTake =
    !partner &&
    !blocking &&
    mine(player) &&
    !state.choice &&
    !state.winner &&
    battle?.step === 'declareBlock' &&
    player !== state.turnPlayer &&
    !(blockForced(state, db) && blockCandidates(state).length > 0);
  const more = (battle?.blockers.length ?? 0) > 0;
  /** กติกา 16 ระหว่าง Seal: โซลคอร์อยู่ในไลฟ์ (แสดงเมื่อฉาก Seal ผนึกลงแล้ว = ไลฟ์ที่แสดงครบ) */
  const sealSoul = life.find((c) => state.cores[c]?.isSoul);
  const sealShown = !!sealSoul && shownLife >= life.length;
  return (
    <MatSlot
      data-life={partner ? undefined : player}
      label="Life"
      sub={isEn ? '' : 'ไลฟ์'}
      count={shownLife}
      className={
        canTake
          ? 'cursor-pointer ring-4 ring-rose-400 shadow-[0_0_20px_rgba(251,113,133,0.6)] transition hover:brightness-125'
          : sealShown
            ? 'ring-2 ring-amber-300/70 shadow-[0_0_14px_rgba(252,211,77,0.45)]'
            : ''
      }
      style={canTake ? { animation: 'fx-choice-glow 1.4s ease-in-out infinite' } : undefined}
      onClick={canTake ? () => dispatch({ type: 'noBlock', player }) : undefined}
      title={canTake ? (more ? t('ไม่ป้องกันเพิ่ม') : t('ไม่ป้องกัน: รับการโจมตีด้วย Life')) : undefined}
    >
      {canTake && (
        <span className="pointer-events-none absolute inset-x-1 -bottom-2.5 z-10 rounded bg-rose-500 py-0.5 text-center text-[10px] font-black whitespace-nowrap text-white shadow">
          {more ? t('คลิก: ไม่ป้องกันเพิ่ม') : t('คลิก: รับด้วย Life')}
        </span>
      )}
      {/* กติกา 16: โซลคอร์อยู่ในไลฟ์ = ระหว่าง Seal */}
      {!canTake && sealShown && (
        <span className="pointer-events-none absolute -top-2 right-1 z-10 rounded bg-amber-400 px-1.5 py-px text-[9px] font-black whitespace-nowrap text-slate-950 shadow">{t('ระหว่าง Seal')}</span>
      )}
      {/* 1VS2: ไลฟ์ 10 เม็ด = ช่องเล็กลง 4 คอลัมน์ (ช่องไม่สูงจนดัน Reserve ตกขอบ) */}
      <div className={`grid self-center ${dense ? 'grid-cols-4 gap-1' : 'grid-cols-3 gap-x-1.5 gap-y-1'}`}>
        {Array.from({ length: slots }, (_, i) => (
          <div
            key={i}
            className={`life-socket relative flex items-center justify-center rounded-full ${dense ? 'h-5 w-5' : 'h-6 w-6'}`}
          >
            {/* key = รหัสคอร์: โซลคอร์จาก Seal แทรกหน้าสุด = สร้างใหม่ (ซ่อนแล้วโผล่ตามจังหวะฉาก) ไม่ใช่ยึดคอร์เดิมของช่อง */}
            {life[i] && <Core key={life[i]} coreId={life[i]!} size={dense ? 'sm' : 'md'} />}
            {/* ระหว่าง Seal: วงอักขระทองหมุนช้ารอบโซลคอร์ */}
            {sealShown && life[i] === sealSoul && (
              <span className="pointer-events-none absolute flex items-center justify-center" style={{ animation: 'seal-idle-spin 9s linear infinite' }}>
                <RuneRing size={dense ? 30 : 36} glow={false} style={{ opacity: 0.85 }} />
              </span>
            )}
          </div>
        ))}
      </div>
    </MatSlot>
  );
}

/**
 * จอสัมผัส: ระหว่างจ่ายคอสต์/วางคอร์ แตะการ์ดบนสนามที่มีคอร์เลือกได้ = กางแผงคอร์เม็ดใหญ่ของการ์ดใบนั้น (แบบเดียวกับช่อง Reserve)
 * คอร์บนการ์ดกว้างแค่ ~11px บนมือถือและซ้อนกัน แตะเม็ดหนึ่งโดนอีกเม็ด (ผู้เล่นรายงาน 2026-12-28: กดจ่ายคอสต์ในมือถือไม่ได้)
 */
function useCardCorePicker(cardId: string) {
  const usable = useGame((s) => {
    if (!s.playCores && s.state.choice?.kind !== 'payCost' && s.state.choice?.kind !== 'placeCores') return false;
    if (s.playCores?.nexus?.pickable.includes(cardId)) return false;
    return !!s.state.cards[cardId]?.cores.some((c) => (s.playCores ? s.playCores.pool.includes(c) : canSelectCore(s.state, s.evolveCard, c, s.multi)));
  });
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const close = useCallback(() => setAnchor(null), []);
  useEffect(() => {
    if (!usable) setAnchor(null);
  }, [usable]);
  const onClickCapture = (e: React.MouseEvent<HTMLElement>) => {
    // แผงเป็น portal: การแตะในแผงขึ้นมาถึงตรงนี้ด้วย (React) = ปล่อยผ่าน
    if (!usable || lessonRunning() || !lastInputWasTouch() || !e.currentTarget.contains(e.target as Node)) return;
    e.stopPropagation();
    const el = e.currentTarget;
    setAnchor((x) => (x ? null : el));
  };
  return { onClickCapture, open: usable ? anchor : null, close };
}

function ReserveSlot({ player, partner }: { player: PlayerId; partner?: boolean }) {
  const state = useGame((s) => s.state);
  const dragging = useGame((s) => s.dragging);
  const hasSelection = useGame((s) => s.selectedCores.length > 0);
  const moveCoresTo = useGame((s) => s.moveCoresTo);
  const [over, setOver] = useState(false);
  const p = zoneOf(state, player, partner);
  const active = !partner && mine(player) && inMain(state) && player === state.turnPlayer && (!!dragging || hasSelection);
  const target = useMemo<CoreTarget>(() => ({ area: 'reserve' }), []);
  // จอสัมผัส หรือ Core เยอะจนซ้อนกัน (เมาส์ก็กดยาก): กดช่องนี้ = กางแผง Core เม็ดใหญ่ (มี Core ที่เลือก/ลากได้ตอนนี้) · เลือก Core จากการ์ดไว้แล้ว = แตะช่องนี้เพื่อย้ายมา
  const usable = useGame((s) => !partner && s.state.choice?.kind !== 'distribute' && p.reserve.some((c) => s.playCores?.pool.includes(c) || canSelectCore(s.state, s.evolveCard, c, s.multi)));
  const [picker, setPicker] = useState<HTMLElement | null>(null);
  const closePicker = useCallback(() => setPicker(null), []);
  const onTap = (e: React.MouseEvent<HTMLElement>) => {
    if (lessonRunning() || !(lastInputWasTouch() || e.currentTarget.querySelector('[data-crowded]'))) return;
    if (active && useGame.getState().selectedCores.some((c) => !p.reserve.includes(c))) {
      e.stopPropagation();
      moveCoresTo(target);
    } else if (usable) {
      e.stopPropagation();
      const el = e.currentTarget;
      setPicker((x) => (x ? null : el));
    }
  };

  return (
    <>
    <MatSlot
      onClickCapture={onTap}
      data-reserve={partner ? undefined : player}
      label="Reserve"
      sub={isEn ? '' : 'รีเสิร์ฟ'}
      count={p.reserve.length}
      className={`min-h-14 flex-1 ${usable ? 'cursor-pointer hover:border-sky-300/70' : ''} ${over ? 'border-emerald-400 bg-emerald-400/25' : active ? 'cursor-pointer border-dashed border-emerald-400/80' : ''}`}
      onClick={active ? () => moveCoresTo(target) : undefined}
      {...dropHandlers(active, () => moveCoresTo(target), setOver)}
    >
      {p.reserve.length === 0 && <span className="upright absolute top-7 left-2 text-[11px] text-slate-500">{t('ว่าง')}</span>}
      {/* 3 แถวเสมอ: ความสูงของแผ่นสนามไม่ขึ้นกับจำนวนคอร์ */}
      <CoreHeap cores={p.reserve} size="md" board rows={3} />
      <PileAlloc pileId={pileId(state, 'reserve', player, partner)} label={t('รีเสิร์ฟ')} />
    </MatSlot>
    {picker && usable && <CorePicker cores={p.reserve} anchor={picker} onClose={closePicker} />}
    </>
  );
}

function BurstSlot({ player, partner }: { player: PlayerId; partner?: boolean }) {
  const state = useGame((s) => s.state);
  const hiddenBurst = useGame((s) => hiddenFrom(s, player));
  const { hover, pin } = useGame.getState();
  const setBurst = zoneOf(state, player, partner).burst;
  // ที่นั่งของช่องนี้ (2VS2: ช่องของคนที่สองแยกจากช่องหลัก) → แอนิเมชันเบิร์สเริ่ม/จบที่ช่องของเจ้าของใบ
  const active = state.players[player].active ?? 0;
  const slotSeat = partner ? (active ? 0 : 1) : active;
  // ใบที่กำลังบินมาเซ็ท: ช่องยังว่างจนบินถึง
  const flyingIn = useFlying(setBurst ?? '');
  const burst = flyingIn ? null : setBurst;
  const visible = !!burst && !hiddenBurst;
  const dropOk = useGame((s) => !partner && !!s.handDrag && s.state.cards[s.handDrag]!.owner === player && canDropBurst(s.state, s.handDrag));
  const dropHand = useGame((s) => s.dropHand);
  const dispatch = useGame((s) => s.dispatch);
  const fxBlocking = useGame((s) => isFxBlocking(s.fx));
  const [over, setOver] = useState(false);
  const myMain = useGame((s) => controls(s, player)) && !partner && inMain(state) && state.turnPlayer === player && !fxBlocking;
  // ทิ้ง Burst ที่เซ็ทอยู่เองไม่ได้ (คู่มือกติกาทางการ: ทิ้งได้เฉพาะตอนเซ็ทใบใหม่ทับ) = ไม่มีปุ่มทิ้ง / ลากไปแทรช
  // BS28 U Hand: กำลังเลือกระหว่างเบิร์สที่เซ็ทกับการ์ดในมือ = คลิกช่องนี้เพื่อเลือกเบิร์สที่เซ็ท
  const burstPickable = useGame((s) => {
    const b = burstUseChoice(s.state);
    return !partner && !!b && b.player === player && !!b.set && mine(player) && !isFxBlocking(s.fx);
  });
  const burstPicked = useGame((s) => burstPickable && burstUsePicked(s)?.fromHand === false);
  // เบิร์สที่เซ็ทไว้: หน้าการ์ดจางสลับกับหลังการ์ดตลอด (เฉพาะฝั่งที่มองเห็นเบิร์สใบนี้ · เจ้าของโปรเจกต์กำหนด: เดิมเฉพาะตอนถามสั่งใช้)
  const peek = !!burst && visible && mine(player);
  return (
    <MatSlot
      label="Burst"
      sub={isEn ? '' : 'เบิร์สต์'}
      className={`${burst ? 'border-orange-400/90 bg-orange-500/15' : ''} ${dropOk ? (over ? 'border-orange-300 bg-orange-400/35' : 'border-dashed border-orange-300') : ''}`}
      style={burst || dropOk ? { animation: 'fx-burst-glow 2s ease-in-out infinite' } : undefined}
      {...dropHandlers(dropOk, () => dropHand('burst'), setOver)}
    >
      {dropOk && (
        <div className="pointer-events-none absolute inset-x-1 -bottom-2 z-10 rounded bg-orange-500 py-0.5 text-center text-[11px] font-bold text-white shadow">
          {burst ? t('ปล่อยเพื่อเซ็ท Burst (แทนใบเดิม)') : t('ปล่อยเพื่อเซ็ท Burst')}
        </div>
      )}
      {/* การ์ด Burst กลางช่อง: ว่าง = กรอบเส้นประมีคำว่า "ว่าง" · เซ็ทแล้ว = หลังการ์ด + ป้าย + ปุ่มทิ้ง (มุมขวาบนของการ์ด) */}
      <div className="flex flex-1 items-center justify-center">
        <div
          data-burst-card={partner ? undefined : player}
          data-burst-seat={`${player}:${slotSeat}`}
          className={`relative h-24 w-[4.2rem] shrink-0 ${burst ? 'rounded-lg ring-2 ring-orange-400' : ''} ${visible ? 'cursor-pointer' : ''}`}
          data-hover={visible ? burst ?? undefined : undefined} onMouseEnter={() => visible && hover(burst)}
          onMouseLeave={() => hover(null)}
          onClick={() => {
            if (burstPickable) {
              useGame.setState({ burstPick: null });
              return;
            }
            if (visible) pin(burst);
          }}
        >
          {burstPickable && (
            <div className={`pointer-events-none absolute inset-x-0 -bottom-2 z-10 rounded py-0.5 text-center text-[9px] font-black shadow ${burstPicked ? 'bg-yellow-300 text-slate-900' : 'bg-orange-500 text-white'}`}>
              {burstPicked ? t('เลือกอยู่ ✓') : t('คลิกเลือก')}
            </div>
          )}
          {burst ? (
            peek ? (
              // หน้าการ์ดอยู่ด้านล่าง · หลังการ์ดทับด้านบนแล้วค่อย ๆ จาง
              <>
                <CardFace def={db.get(state.cards[burst]!.cardNo)} size="sm" foil={state.cards[burst]!.foil} />
                <PeekBack />
              </>
            ) : (
              <CardBack />
            )
          ) : (
            <div className="flex h-full w-full items-center justify-center rounded-lg border border-dashed border-slate-400/30 text-[11px] text-slate-500"><span className="upright">{t('ว่าง')}</span></div>
          )}
          {burst && (
            <span className="pointer-events-none absolute inset-x-1 bottom-1 rounded bg-orange-500/95 py-px text-center text-[10px] font-black whitespace-nowrap text-white shadow">{t('เซ็ทอยู่!')}</span>
          )}
          {/* ปฏิเสธเร็ว: เบิร์สใบนี้ตอบ "ไม่เปิด" ให้เองจนจบเทิร์น */}
          {burst && !partner && <BurstMuteBadge player={player} />}
          {/* ถูกห้ามสั่งใช้เบิร์ส: โซ่ผนึกช่อง */}
          <BurstSeal player={player} empty={!burst} />
        </div>
      </div>
      {myMain && burstSetDone(state, player) && <span className="absolute top-1 right-1 rounded bg-black/60 px-1 text-[9px] text-orange-200">{t('เซ็ทแล้วเทิร์นนี้')}</span>}
    </MatSlot>
  );
}

/** ความหนาของกองการ์ด (px): ยิ่งมากยิ่งหนา สูงสุด 6 */
function pileDepth(count: number): number {
  return count <= 0 ? 0 : Math.min(6, Math.ceil(count / 7));
}

/** ขอบกองการ์ดซ้อนกันตามความหนา (แสงจากด้านบน: ขอบล่างของกองเห็นเป็นชั้น ๆ) · face = กองหงาย (แทรช) */
function PileEdge({ count, face }: { count: number; face?: boolean }) {
  const n = pileDepth(count);
  return (
    // data-ng-pile: NewGen ซ่อนแผ่นซ้อนเหล่านี้แล้ววาดความหนาของกองในฉาก WebGL (components/newgen/Board.tsx)
    <div data-ng-pile={n} data-ng-pile-face={face ? '1' : undefined} className="absolute inset-0">
      <div className="absolute inset-0 rounded-lg" style={{ boxShadow: '0 calc(var(--ly) * 6px) 8px rgba(0,0,0,0.55)' }} />
      {Array.from({ length: n }, (_, i) => (
        <div
          key={i}
          className={`absolute inset-0 rounded-lg ${face ? 'bg-slate-800 ring-1 ring-white/10' : 'bg-slate-900 ring-1 ring-slate-400/25'}`}
          style={{ translate: `0 calc(var(--ly) * ${-i}px)` }}
        />
      ))}
    </div>
  );
}

/** BS29 แคสซิโอเปียซีล: คอร์ข้างเด็ค (ไปรีเสิร์ฟเอนด์สเต็ปละ 1 เม็ด · ใช้ทำอย่างอื่นไม่ได้) */
function SideCores({ player }: { player: PlayerId }) {
  const side = useGame((s) => s.state.players[player].sideCores);
  const matTop = useContext(MatTopCtx);
  if (!side?.length) return null;
  return (
    <div
      data-side-cores={player}
      data-arrow-avoid
      className="absolute top-1/2 -left-11 z-[3] grid -translate-y-1/2 grid-cols-2 place-items-center gap-0.5 rounded-md bg-black/70 p-1 ring-1 ring-emerald-300/50"
      title={t('คอร์ข้างเด็ค {n} เม็ด: เอนด์สเต็ปของเจ้าของ ย้ายไปรีเสิร์ฟครั้งละ 1 เม็ด (ใช้ทำอย่างอื่นไม่ได้)', { n: side.length })}
    >
      {side.map((id) => (
        <Core key={id} coreId={id} size="sm" />
      ))}
      <span className={`h-4 w-4 text-center text-[10px] leading-4 font-black text-emerald-200 ${matTop ? 'rotate-180' : ''}`}>{side.length}</span>
    </div>
  );
}

function DeckSlot({ player, partner }: { player: PlayerId; partner?: boolean }) {
  const count = useGame((s) => zoneOf(s.state, player, partner).deck.length);
  return (
    <MatSlot label="Deck" sub={isEn ? '' : 'เด็ค'} count={count}>
      <div data-deck={partner ? undefined : player} className="relative mx-auto h-16 w-11">
        {!partner && <SideCores player={player} />}
        {count > 0 ? (
          <>
            <PileEdge count={count} />
            <div className="absolute inset-0" style={{ translate: `0 calc(var(--ly) * ${-pileDepth(count)}px)` }}>
              <CardBack />
            </div>
          </>
        ) : (
          <div className="h-full w-full rounded-lg border border-dashed border-rose-500/60" />
        )}
      </div>
    </MatSlot>
  );
}

function TrashSlot({ player, partner }: { player: PlayerId; partner?: boolean }) {
  const matTop = useContext(MatTopCtx);
  const p = useGame((s) => zoneOf(s.state, player, partner));
  const state = useGame((s) => s.state);
  const openTrash = useGame((s) => s.openTrash);
  // การ์ดที่ภาพ "ถูกทิ้ง" (จากเด็ค/มือ) หรือภาพแตกจากสนามยังเล่นอยู่: ยังไม่โชว์ใน Trash
  const fxList = useGame((s) => s.fx);
  // เมจิก/เบิร์สที่ยังค้างบนเวที (Spell Stage) ก็ยังไม่โชว์ใน Trash จนกว่าจะลงจากเวที
  const milling = fxList.flatMap((f) =>
    f.kind === 'mill' && f.owner === player ? f.cardIds : (f.kind === 'ghost' || f.kind === 'spell') && f.owner === player ? [f.cardId] : [],
  );
  const shown = milling.length > 0 ? p.trashCards.filter((id) => !milling.includes(id)) : p.trashCards;
  const top = shown.at(-1);
  const hover = useGame((s) => s.hover);
  /** การ์ดใน Trash ที่อัญเชิญได้ตอนนี้ (Flash Timing หรือ Main Step) */
  const summonable = useGame((s) =>
    partner || !mine(player) || isFxBlocking(s.fx) || s.state.choice || s.state.winner
      ? 0
      : s.state.players[player].trashCards.filter((id) => trashSummonRule(s.state, db, player, id) !== null).length,
  );
  const inFlash = !!state.battle?.flash;
  return (
    <MatSlot
      data-trash={partner ? undefined : player}
      style={summonable > 0 ? { animation: `${inFlash ? 'fx-flash-glow 1.2s' : 'fx-choice-glow 1.4s'} ease-in-out infinite` } : undefined}
      label="Trash"
      sub={isEn ? '' : 'แทรช'}
      className={`min-h-20 flex-1 cursor-pointer hover:border-slate-200/50 ${
        summonable > 0 ? (inFlash ? 'border-cyan-300 bg-cyan-400/10' : 'border-yellow-300 bg-yellow-300/10') : ''
      }`}
      // มีใบที่อัญเชิญได้: เปิดพัดการ์ดบนกระดาน (เฉพาะใบที่อัญเชิญได้) · ไม่มี = ดูทั้งกอง
      onClick={() => {
        useGame.setState({ trashViewPartner: !!partner });
        if (summonable > 0) useGame.setState({ trashFan: player });
        else {
          // แผงเปิดอยู่ (ใบเดิม) = ปิด
          const st = useGame.getState();
          openTrash(st.trashView === player && st.trashViewPartner === !!partner ? null : player);
        }
      }}
      title={summonable > 0 ? t('อัญเชิญจาก Trash ได้ {n} ใบ · คลิกเพื่อเลือก', { n: summonable }) : t('คลิกดูการ์ดใน Trash')}
    >
      <PileAlloc pileId={pileId(state, 'trash', player, partner)} label={t('แทรช')} />
      {summonable > 0 && (
        <div
          className={`pointer-events-none absolute inset-x-1 -top-2.5 z-10 rounded py-0.5 text-center text-[11px] font-black text-slate-950 shadow ${inFlash ? 'bg-cyan-300' : 'bg-yellow-300'}`}
        >
          {inFlash ? 'FLASH · ' : ''}{t('อัญเชิญได้ {n} ใบ · คลิก', { n: summonable })}
        </div>
      )}
      {/* การ์ดใบล่าสุดใน Trash (หงายหน้า) */}
      <div className="flex items-center gap-2 border-b border-slate-500/40 pb-1.5">
        <div
          className="relative h-16 w-11 shrink-0"
          data-trash-top={partner ? undefined : player}
          data-hover={top ? top ?? undefined : undefined} onMouseEnter={() => top && hover(top)}
          onMouseLeave={() => hover(null)}
        >
          {top ? (
            <>
              {p.trashCards.length > 1 && <PileEdge count={p.trashCards.length - 1} face />}
              <div className="relative h-full w-full" key={top} style={{ animation: 'fx-chain-pop 0.35s ease-out both', translate: `0 calc(var(--ly) * ${-pileDepth(p.trashCards.length - 1)}px)` }}>
                <CardFace def={db.get(state.cards[top]!.cardNo)} size="xs" foil={state.cards[top]!.foil} />
              </div>
            </>
          ) : (
            <div className="h-full w-full rounded border border-dashed border-slate-400/30" />
          )}
        </div>
        <div className={`flex min-w-0 flex-col gap-0.5 text-[11px] ${matTop ? 'rotate-180' : ''}`}>
          <span className="text-slate-400">Card · {t('{n} ใบ', { n: shown.length })}</span>
          <span className="line-clamp-2 text-slate-200">{top ? cardName(db.get(state.cards[top]!.cardNo)) : '—'}</span>
        </div>
      </div>
      <div className={`flex flex-1 flex-col gap-0.5 text-[11px] ${matTop ? 'rotate-180' : ''}`}>
        <span className="text-slate-400">Core · {p.trashCores.length}</span>
        {p.trashCores.length > 0 && <CoreHeap cores={p.trashCores} size="sm" />}
      </div>
    </MatSlot>
  );
}

/**
 * เมจิคไทป์ [เพลง] ที่วางบนฟิลด์ (BS07 กติกา 14 ไทป์:เพลง): วางแสดงไว้เฉย ๆ ใช้งานไม่ได้ (ไม่ใช่นอกมือ)
 * การ์ดซ้อนกันเป็นแถว ชี้/แตะค้างดูรายละเอียดได้
 */
const NO_SONGS: string[] = [];
/** BS19 เมจิคที่วางบนฟิลด์และมีผลต่อเนื่อง (เฟลมฟิลด์ ฯลฯ · players[p].fieldMagics): แสดงแบบเดียวกับโซนเพลง ป้ายสีอำพัน */
function FieldMagicZone({ player, partner, zoned, busy }: { player: PlayerId; partner?: boolean; zoned?: boolean; busy: string[] }) {
  const cards = useGame((s) => zoneOf(s.state, player, partner).fieldMagics) ?? NO_SONGS;
  const hover = useGame((s) => s.hover);
  if (cards.length === 0) return null;
  return (
    <div data-field-magic-zone={player} className={`flex flex-col gap-0.5 ${zoned ? 'items-center' : 'items-end'}`} title={t('เมจิคที่วางบนฟิลด์ (มีผลต่อเนื่องจนกว่าจะเข้าเงื่อนไขบนการ์ด)')}>
      <span className="rounded bg-amber-600/85 px-1.5 text-[10px] font-black tracking-wide text-white shadow">{t('เมจิคบนฟิลด์ {n}', { n: cards.length })}</span>
      <div className="flex">
        {cards.map((id, i) => (
          <div
            key={id}
            data-song-card={id}
            className={`${zoned ? 'h-20 w-14' : 'h-14 w-10'} shrink-0 cursor-pointer rounded shadow-[0_2px_8px_rgba(0,0,0,0.6)] ring-1 ring-amber-300/70 transition hover:-translate-y-1 ${busy.includes(id) ? 'invisible' : ''}`}
            style={{ marginLeft: i === 0 ? 0 : -18, zIndex: i }}
            data-hover={id}
            onMouseEnter={() => hover(id)}
            onMouseLeave={() => hover(null)}
            onClick={() => useCardSheet.setState({ id })}
          >
            <CardFace def={db.get(useGame.getState().state.cards[id]!.cardNo)} size="xs" foil={foilOf(id)} />
          </div>
        ))}
      </div>
    </div>
  );
}
function SongZone({ player, partner, compact, zoned }: { player: PlayerId; partner?: boolean; compact?: boolean; /** ธีมที่แยกโซน: เฉพาะเพลง การ์ดใหญ่เท่าโซนนอกมือ */ zoned?: boolean }) {
  const songs = useGame((s) => zoneOf(s.state, player, partner).songs) ?? NO_SONGS;
  const hover = useGame((s) => s.hover);
  // การ์ดที่ยังเล่นแอนิเมชันอยู่ (บินจากเวที/มือ): ซ่อนตัวจริงไว้จนภาพมาถึง
  const busy = useGame((s) => s.fx.flatMap((f) => ((f.kind === 'spell' && f.exit === 'song') || (f.kind === 'fly' && f.hideTarget) ? [f.cardId] : [])).join('|')).split('|');
  return (
    <div className={`flex shrink-0 flex-col gap-1 ${zoned ? 'items-center' : 'items-end'} ${compact || zoned ? "" : "w-36"}`}>
      {/* นอกมือ (กติกา 14) อยู่เหนือโซนเพลง · กำหนดโซนแยกกันชัดเจน */}
      {!zoned && <OutsideZone player={player} partner={partner} />}
      <FieldMagicZone player={player} partner={partner} zoned={zoned} busy={busy} />
      {songs.length > 0 && (
        <div data-song-zone={player} className={`flex flex-col gap-0.5 ${zoned ? 'items-center' : 'items-end'}`} title={t('เมจิคไทป์ [เพลง] บนฟิลด์ (วางแสดง ใช้งานไม่ได้)')}>
          <span className="relative flex items-center gap-1 rounded bg-fuchsia-600/80 px-1.5 text-[10px] font-black tracking-wide text-white shadow">
            {/* โน้ตลอยขึ้นเบา ๆ ตลอดที่มีเพลงบนฟิลด์ */}
            <Note size={12} color="#fde047" style={{ position: 'absolute', left: -10, top: -6, animation: 'idol-note-float 2.4s ease-in-out infinite' }} />
            <Note size={10} color="#f9a8d4" double style={{ position: 'absolute', right: -8, top: -4, animation: 'idol-note-float 2.4s 1.2s ease-in-out infinite' }} />
            {t('เพลง {n}', { n: songs.length })}
          </span>
          <div className="flex">
            {songs.map((id, i) => (
              <div
                key={id}
                data-song-card={id}
                className={`${zoned ? 'h-20 w-14' : 'h-14 w-10'} shrink-0 cursor-pointer rounded shadow-[0_2px_8px_rgba(0,0,0,0.6)] transition hover:-translate-y-1 ${busy.includes(id) ? 'invisible' : ''}`}
                style={{ marginLeft: i === 0 ? 0 : songs.length > 3 ? -28 : -18, zIndex: i }}
                data-hover={id} onMouseEnter={() => hover(id)}
                onMouseLeave={() => hover(null)}
                // แตะ = หน้าขยายการ์ด (เดิมปักไว้ที่แผงข้าง = จอสัมผัสไม่เห็นอะไร · ผู้เล่นรายงาน)
                onClick={() => useCardSheet.setState({ id })}
              >
                <CardFace def={db.get(useGame.getState().state.cards[id]!.cardNo)} size="xs" foil={foilOf(id)} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** ป้ายหกเหลี่ยม "Turn N · สเต็ป" บนสนามของผู้ถือเทิร์น */
/** เส้นแสงลอยบนพื้น Field ของฝั่งที่ถือเทิร์น (ตำแหน่ง/ความสูง/จังหวะคงที่) */
const FIELD_STREAKS = Array.from({ length: 16 }, (_, i) => ({ left: (i * 6.3 + (i % 3) * 5 + 2) % 98, delay: (i * 0.41) % 3, dur: 2 + (i % 4) * 0.45, h: 36 + ((i * 17) % 50) }));

/** แถวเดียวที่ย่อให้พอดีโซน (เน็กซัสของธีมที่แยกโซน) · data-field-scale ให้แอนิเมชันวัดขนาดการ์ดที่ย่อแล้วได้ถูก */
/**
 * เน็กซัสในโซน: ไม่ซ้อนกัน (ซ้อน = จัด Core ยาก · เจ้าของโปรเจกต์ 2026-12-21) · ยาวเกินโซน = ขึ้นแถวใหม่ (1–3 แถว เลือกแบบที่การ์ดใหญ่สุด)
 */
function FitRow({ children, max = 1 }: { children: React.ReactNode; /** ขยายเกินขนาดจริงได้ถึงเท่านี้เมื่อโซนมีที่ว่าง */ max?: number }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ scale: 1, cols: 0 });
  useLayoutEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const measure = () => {
      const kids = [...i.children].map((k) => [(k as HTMLElement).offsetWidth, (k as HTMLElement).offsetHeight] as const);
      const n = kids.length;
      const gap = 8;
      const maxH = Math.max(1, ...kids.map((k) => k[1]));
      let best = { scale: 0, cols: 0 };
      for (let rows = 1; rows <= Math.min(3, Math.max(1, n)); rows++) {
        const cols = Math.ceil(n / rows);
        // คอลัมน์ในกริดกว้างเท่าใบที่กว้างสุดของคอลัมน์นั้น
        const w = Array.from({ length: cols }, (_, x) => Math.max(0, ...Array.from({ length: rows }, (_, y) => kids[y * cols + x]?.[0] ?? 0))).reduce((a, v) => a + v, 0) + gap * (cols - 1);
        const h = maxH * rows + 6 * (rows - 1);
        const sc = Math.min(max, o.clientWidth / Math.max(1, w), o.clientHeight / h);
        if (sc > best.scale * 1.03) best = { scale: sc, cols: rows > 1 ? cols : 0 };
      }
      setFit((f) => (Math.abs(f.scale - best.scale) < 0.005 && f.cols === best.cols ? f : best));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(o);
    for (const k of i.children) ro.observe(k);
    return () => ro.disconnect();
  }, [children, max]);
  return (
    <div ref={outer} className="absolute inset-x-6 inset-y-3">
      <div
        ref={inner}
        data-field-scale={fit.scale}
        // ชิดขอบบนของโซน (ฝั่งกลางกระดาน): ขอบล่างของสนามโดนพัดการ์ดในมือบัง
        className={`absolute top-0 left-1/2 w-max items-center gap-x-2 gap-y-1.5 ${fit.cols ? 'grid justify-items-center' : 'flex'}`}
        style={{ transform: `translate(-50%, 0) scale(${fit.scale})`, transformOrigin: '50% 0', ...(fit.cols ? { gridTemplateColumns: `repeat(${fit.cols}, auto)` } : {}) }}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * แผ่นรองเล่นของผู้เล่น
 *  ซ้าย: Burst / Life / Reserve · กลาง: Field · ขวา: Deck / Trash
 *  ฝั่งตรงข้าม (top) หมุนทั้งแผ่น 180° (รวมตัวหนังสือ) เหมือนนั่งคนละฝั่งโต๊ะ
 */
export function PlayerMat({ player, top }: { player: PlayerId; top?: boolean }) {
  const state = useGame((s) => s.state);
  const p = state.players[player];
  const acting = actingPlayer(state) === player;
  const myTurn = state.turnPlayer === player;
  const fxBlocking = useGame((s) => isFxBlocking(s.fx));
  const depleting = useDepletingWhileDragging();
  const col = 'flex-col';
  const { newgen } = useGfx();
  /** ธีมที่แยกโซน (สปิริต / เน็กซัส / นอกมือ / เพลง): ทุกโซนขนาดคงที่ พื้นใต้โซนวาดใน newgen/arena.ts · 2VS2 ใช้ผังเดิม */
  // อ่านค่าตั้งค่า "สนามแบบใหม่" ด้วย: สลับกลางเกม = ผังเปลี่ยนทันที
  const zonedPref = usePrefs((p) => p.zonedField);
  const zoned = newgen && zonedPref && !!fieldThemeOf(top ? 'top' : 'bottom', state.mode === '2v2').zones;
  const handDrag = useGame((s) => s.handDrag);
  const handActions = handDrag && state.cards[handDrag]!.owner === player ? handFieldActions(state, handDrag) : [];
  const handAction = handActions[0] ?? null;
  /** ปล่อยได้หลายแบบ (อัญเชิญ / ใช้ Accel): สนามแบ่งเป็นช่องซ้าย-ขวา ปล่อยที่ช่องไหน = ทำอย่างนั้น */
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const dropHand = useGame((s) => s.dropHand);
  const [fieldOver, setFieldOver] = useState(false);
  const separating = useGame((s) => !!s.braveDrag && s.state.cards[s.braveDrag]!.owner === player && !!braveHostOf(s.state, s.braveDrag));
  const fieldDrop = handAction ? { label: tr(handAction.label) } : separating ? { label: t('ปล่อยที่ว่างเพื่อแยกร่าง') } : null;
  // แพนเจีย: เน็กซัสที่ถือว่าเป็นสปิริต (แอทแท็คสเต็ป) อยู่แถวสปิริต = โจมตี/ป้องกัน/BP แบบสปิริต
  const nexus = p.field.filter((id) => db.get(state.cards[id]!.cardNo).type === 'nexus' && !nexusSpiritOf(state, db, id));
  // เน็กซัสเกิน 7 ใบ = สนามฝั่งนี้สูงขึ้น (ฝั่งอื่นเท่าเดิม · การ์ดในโซนสปิริตขนาดเท่าเดิม · เจ้าของโปรเจกต์ 2026-12-21)
  const tallNexus = nexus.length > 7;
  /** ความสูงโซนสปิริตตอนโซนเน็กซัสปกติ: โซนเน็กซัสยืด = โซนสปิริตสูงเท่าเดิม (การ์ดสปิริตไม่เล็กลง · แผ่นสนามสูงขึ้นแทน) */
  const keepSpiritH = useRef(0);
  const nexusRow = useRef<HTMLDivElement>(null);
  const keepNexusH = useRef(0);
  const spirits = p.field.filter((id) => !nexus.includes(id));
  // การ์ดที่เพิ่งออกจากสนามและภาพแตกยังเล่นอยู่: เว้นช่องเดิมไว้ การ์ดอื่นจะได้ไม่เลื่อนมาทับ
  const leaving = useGame(useShallow((s) => s.fx.filter((f): f is Extract<Fx, { kind: 'ghost' }> => f.kind === 'ghost' && f.owner === player && f.slot >= 0))).filter((f) => !p.field.includes(f.cardId));
  const slots0: FieldSlot[] = spirits.map((id) => ({ id }));
  [...leaving].sort((a, b) => a.slot - b.slot).forEach((g) => slots0.splice(Math.min(g.slot, slots0.length), 0, { gap: g }));
  // สถานะรอ (待機状態): การ์ดที่ออกจากสนามแล้วแต่ยังไม่ย้าย (เอฟเฟกต์ที่เกี่ยวข้องยังไม่จบ) · แสดงต่อท้ายแถวเมื่อภาพแตก/บินจบแล้ว
  const waiting = useWaiting(player);
  for (const id of waiting.spirits) if (!leaving.some((g) => g.cardId === id)) slots0.push({ id, waiting: true });
  const slots = groupImagine(state, slots0);

  // แถว Spirit เป็นแถวเดียวเสมอ: ถ้ากว้างหรือสูงเกินสนาม ย่อทั้งแถวให้พอดี (กระดานจึงสูงคงที่ ไม่ต้องเลื่อนจอ)
  // ต้องดูความสูงด้วย: จอที่เตี้ยกว่า (iPad) หรือมีปุ่ม [Evolution]/Flash ใต้การ์ด แถวจะยาวลงจนถาด Core/ปุ่มล้นขอบล่างถูกตัด กดไม่ได้
  const rowOuter = useRef<HTMLDivElement>(null);
  const rowInner = useRef<HTMLDivElement>(null);
  const [fieldScale, setFieldScale] = useState(1);
  /** ย่อตามความสูงได้ถึงแค่นี้ เกินกว่านั้นให้แผ่นสนามสูงขึ้น (เลื่อนจอดูได้) แทนการย่อจนเล็กเกิน/ตัดปุ่มทิ้ง */
  // Core บนการ์ด: แถวเตี้ยลง ~12% → เก็บความสูงช่องเดิมไว้ให้การ์ดใหญ่ขึ้นแทนการหดช่อง (กลุ่มอิมาจิน)
  const coreOnCardPref = usePrefs((p) => p.coreOnCard);
  const MIN_HEIGHT_SCALE = coreOnCardPref ? 0.8 : 0.7;
  /** ความสูงจริงของแถว (ก่อนย่อ): ใช้จองความสูงขั้นต่ำ = แถวที่ย่อถึง MIN_HEIGHT_SCALE (ไม่ขึ้นกับพื้นที่ จึงไม่วนแก้กันไปมา) */
  const [rowNeedH, setRowNeedH] = useState(0);
  useLayoutEffect(() => {
    const outer = rowOuter.current;
    const inner = rowInner.current;
    if (!outer || !inner) return;
    // offsetWidth/Height ไม่นับ transform จึงวัดขนาดจริงของแถวได้แม้กำลังย่ออยู่ (+เผื่อป้าย BP / ป้ายโจมตีที่ยื่นออกขอบ)
    const fit = () => {
      const needH = inner.offsetHeight + 28;
      setRowNeedH(needH);
      // พื้นที่ไม่เคยเตี้ยกว่า needH * MIN_HEIGHT_SCALE (จองไว้ด้วย minHeight) จึงย่อตามความสูงได้ไม่ต่ำกว่าขั้นต่ำเอง
      setFieldScale(Math.min(1, outer.clientWidth / (inner.offsetWidth + 16), outer.clientHeight / needH));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(outer);
    ro.observe(inner);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(() => {
    if (!tallNexus && rowOuter.current) keepSpiritH.current = rowOuter.current.offsetHeight;
    if (!tallNexus && nexusRow.current) keepNexusH.current = nexusRow.current.offsetHeight;
  });

  const renderSlot = (slot: FieldSlot) =>
    'id' in slot ? (
      slot.group ? (
        <ImagineGroup key={`im-${slot.id}`} imagine={slot.id} left={slot.group.left} right={slot.group.right} linkedLeft={!!slot.group.linkedLeft} wrapRight={!!slot.group.wrapRight} depleting={depleting} />
      ) : slot.waiting ? (
        <WaitingCard key={`wait-${slot.id}`} cardId={slot.id} />
      ) : (
        <FieldCard key={slot.id} cardId={slot.id} depleting={depleting.has(slot.id)} />
      )
    ) : (
      // ช่องว่างของการ์ดที่กำลังแตก: rect วัดจากจอ (ย่อแล้ว) จึงหารกลับเป็นขนาดก่อนย่อ
      <div key={`gap-${slot.gap.id}`} className="shrink-0" style={{ width: slot.gap.rect.w / fieldScale, height: slot.gap.rect.h / fieldScale + 32 }} />
    );

  return (
    <MatTopCtx.Provider value={!!top}>
    <section
      data-mat={player}
      // NewGen (components/newgen/Floor.tsx) วาดพื้นสนามเองจากค่าเหล่านี้
      data-acting={acting ? '1' : undefined}
      data-aura={acting && !fxBlocking && !state.winner ? '1' : undefined}
      className={`mat-sheen mat-slab relative isolate flex min-h-fit flex-1 gap-2 overflow-hidden rounded-xl border-2 p-2 flex-row ${top ? 'mat-top rotate-180' : ''} ${
        acting ? 'mat-active border-transparent' : 'border-slate-500/30'
      }`}
      style={{ '--ly': top ? -1 : 1 } as React.CSSProperties}
    >
      {/* กรอบเรืองแสงวิ่งรอบ (ตาของผู้เล่นนี้): ชั้นไล่สีหมุนด้วย transform ใต้ mask เส้นขอบ */}
      {acting && (
        <div className="mat-ring" aria-hidden="true">
          <div className="mat-ring-spin" />
        </div>
      )}
      {/* พื้นแผ่นรองเล่น: ภาพของผู้ใช้ (ถ้ามี) หรือท้องฟ้า-ผืนทรายโทนเทา · NewGen ซ่อน (mat-bg) แล้ววาดบน WebGL แทน */}
      <div className="mat-bg absolute inset-0 -z-10">
        {IMG.playmat ? (
          <>
            <img src={IMG.playmat} alt="" className="h-full w-full object-cover" draggable={false} />
            <div className="absolute inset-0 bg-black/45" />
          </>
        ) : (
          <div
            className={`relative h-full w-full ${
              top
                ? 'bg-[radial-gradient(ellipse_at_50%_60%,#3b1d3a_0%,#241629_45%,#110b18_100%)]'
                : 'bg-[radial-gradient(ellipse_at_50%_40%,#17345a_0%,#14223d_45%,#0a1020_100%)]'
            }`}
          >
            <div className="absolute inset-0 bg-[repeating-linear-gradient(60deg,rgba(255,255,255,0.025)_0_1px,transparent_1px_26px),repeating-linear-gradient(-60deg,rgba(255,255,255,0.025)_0_1px,transparent_1px_26px)]" />
            <div
              className={`absolute top-1/2 left-1/2 h-[26rem] w-[26rem] -translate-x-1/2 -translate-y-1/2 rounded-full border ${top ? 'border-rose-300/10' : 'border-sky-300/10'}`}
              style={{ boxShadow: top ? '0 0 80px rgba(244,63,94,0.12) inset' : '0 0 80px rgba(56,189,248,0.14) inset' }}
            />
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(0,0,0,0.55)_100%)]" />
          </div>
        )}
        {/* มิติ: แสงจากกลางกระดาน (ขอบบนของแผ่นในพิกัดตัวเอง = ด้านกลางกระดานทั้งสองฝั่ง) · ขอบไกลมืดลง */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_80%_at_50%_0%,rgba(255,255,255,0.15),rgba(255,255,255,0.04)_45%,transparent_75%)]" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_35%,rgba(0,0,0,0.55))]" />
        {/* แสงฝั่งที่ต้องตัดสินใจ (สีเดียวกับออร่าขอบจอ) ฉายจากขอบนอกเข้ามาบนพื้นสนาม: อยู่ใต้การ์ดทุกอย่าง */}
        {acting && !fxBlocking && !state.winner && (
          <div
            className="aura-pulse-el absolute inset-0"
            style={{
              background: `linear-gradient(0deg, rgba(${top ? '244,63,94' : '56,189,248'},0.38), rgba(${top ? '244,63,94' : '56,189,248'},0.14) 45%, transparent 80%)`,
              mixBlendMode: 'screen',
              animation: 'aura-pulse 2.6s ease-in-out infinite',
            }}
          />
        )}
      </div>
      {/* รอยร้าวตาม Life ที่เสีย */}
      <FieldCracks player={player} top={top} />

      {p.partner ? (
        // 2VS2: ช่องทั้งหมดของคนที่แสดงอยู่ (เรา / คู่แข่ง 1) อยู่ติดกันทางซ้าย · Field ตรงกลาง · ช่องของคนที่สองทางขวา
        <SeatZones player={player} />
      ) : (
        <div className={`flex w-32 shrink-0 gap-2 ${col}`}>
          <BurstSlot player={player} />
          <LifeSlot player={player} />
          <ReserveSlot player={player} />
        </div>
      )}

      {/* Field */}
      <div
        className={`field-well relative flex min-w-0 flex-1 gap-2 rounded-md border bg-black/15 p-2 transition ${col} ${
          fieldDrop ? (fieldOver ? 'border-yellow-300 bg-yellow-300/15' : 'border-dashed border-yellow-300/80') : 'border-slate-300/15'
        }`}
        {...(handAction && handActions.length === 1
          ? dropHandlers(true, () => dropHand('field'), setFieldOver)
          : handActions.length > 1
          ? {}
          : dropHandlers(separating, () => useGame.getState().dropBrave('field'), setFieldOver))}
      >
        {handActions.length > 1 && (
          <div className="absolute inset-0 z-20 flex gap-2 p-1.5" data-field-drops={player}>
            {handActions.map((a, i) => (
              <div
                key={a.kind}
                data-field-drop={a.kind}
                className={`flex flex-1 items-center justify-center rounded-md border-2 transition ${
                  overIndex === i
                    ? a.kind === 'accel'
                      ? 'border-orange-300 bg-orange-400/25'
                      : 'border-yellow-300 bg-yellow-300/20'
                    : a.kind === 'accel'
                      ? 'border-dashed border-orange-300/80 bg-black/30'
                      : 'border-dashed border-yellow-300/80 bg-black/30'
                }`}
                {...dropHandlers(true, () => (setOverIndex(null), dropHand('field', i)), (v) => setOverIndex((o) => (v ? i : o === i ? null : o)))}
              >
                <span
                  className={`pointer-events-none rounded-full px-4 py-1.5 text-sm font-bold shadow-lg ${
                    overIndex === i ? (a.kind === 'accel' ? 'bg-orange-300 text-slate-900' : 'bg-yellow-300 text-slate-900') : a.kind === 'accel' ? 'bg-black/70 text-orange-200' : 'bg-black/70 text-yellow-200'
                  }`}
                >
                  {tr(a.label)}
                </span>
              </div>
            ))}
          </div>
        )}
        {fieldDrop && handActions.length <= 1 && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
            <span className={`rounded-full px-4 py-1.5 text-sm font-bold shadow-lg ${fieldOver ? 'bg-yellow-300 text-slate-900' : 'bg-black/70 text-yellow-200'}`}>
              {fieldDrop.label}
            </span>
          </div>
        )}
        {/* แสงฝั่งที่ต้องตัดสินใจฉายลงพื้น Field ของเจ้าของด้วย (จากขอบนอกเข้ามา) · ชั้นล่างสุดของช่อง: อยู่ใต้ตัวหนังสือ การ์ด และคอร์ */}
        {acting && !fxBlocking && !state.winner && (
          // ng-field-aura: NewGen วาดแสงนี้ใน shader ของแอ่ง Field (components/newgen/Board.tsx) ใต้การ์ด
          <div className="ng-field-aura pointer-events-none absolute inset-0 overflow-hidden rounded-md">
            {/* เส้นแสงลอยจากขอบนอกเข้ากลางกระดาน (แบบเดียวกับออร่าขอบจอ · พิกัดของแผ่น: ล่าง = ขอบนอกทั้งสองฝั่ง) */}
            {FIELD_STREAKS.map((s, i) => (
              <span
                key={i}
                className="aura-streak absolute bottom-0 w-[2px] rounded-full"
                style={{
                  left: `${s.left}%`,
                  height: s.h,
                  background: `linear-gradient(0deg, transparent, rgba(${top ? '244,63,94' : '56,189,248'},0.9), transparent)`,
                  boxShadow: `0 0 8px rgba(${top ? '244,63,94' : '56,189,248'},0.9)`,
                  animation: `aura-rise-up ${s.dur}s ${s.delay}s ease-in infinite`,
                }}
              />
            ))}
          <div
            className="aura-pulse-el absolute inset-0 rounded-md"
            style={{
              background: `linear-gradient(0deg, rgba(${top ? '244,63,94' : '56,189,248'},0.55), rgba(${top ? '244,63,94' : '56,189,248'},0.24) 45%, rgba(${top ? '244,63,94' : '56,189,248'},0.08) 75%, transparent 98%)`,
              // ขอบนอกสว่างเป็นเส้นแสง + เรืองรอบขอบช่อง
              boxShadow: `inset 0 -3px 0 rgba(${top ? '244,63,94' : '56,189,248'},0.85), inset 0 -26px 40px -18px rgba(${top ? '244,63,94' : '56,189,248'},0.75), inset 0 0 22px rgba(${top ? '244,63,94' : '56,189,248'},0.35)`,
              mixBlendMode: 'screen',
              animation: 'aura-pulse 2.6s ease-in-out infinite',
            }}
          />
          </div>
        )}
        {/* ng-field-mark: NewGen วาดตัวหนังสือนี้ในฉากใต้การ์ด */}
        {!zoned && <div className="ng-field-mark pointer-events-none absolute inset-0 flex flex-col items-center justify-center select-none">
          <span className="text-[11px] tracking-[0.4em] text-white/15">{t('สนาม')}</span>
          <span className="font-serif text-6xl font-bold tracking-wide text-white/10 [text-shadow:0_2px_0_rgba(0,0,0,0.3)]">Field</span>
        </div>}
        {/* แถวล่างของสนาม (ฝั่งขอบนอก · order-last: สปิริต/อัลติเมทอยู่บน ใกล้กลางกระดาน): ป้ายผู้เล่น (ซ้าย) + ช่อง Nexus (กลาง) + นอกมือ/เพลง (ขวา)
            นอกมือ/เพลงลอยอยู่มุมขวา (absolute): ความสูงของแถว = ช่อง Nexus เสมอ ไม่ดันแผ่นสนามลงไปใต้การ์ดในมือ
            เน็กซัสเกิน 7 ใบ = โซนเน็กซัสฝั่งนั้นสูงขึ้น แผ่นสนามยืดออก (แถวสปิริตขนาดเท่าเดิม · เจ้าของโปรเจกต์เลือก 2026-12-21) · พื้นสนามวาดใหม่ครั้งเดียวตอนผ่านจุดนี้ */}
        <div ref={nexusRow} data-fit-extra={tallNexus && keepNexusH.current ? keepNexusH.current : undefined} className={`relative order-last flex shrink-0 gap-2 ${zoned ? (tallNexus ? 'h-[13.5rem] items-stretch' : 'h-[39%] items-stretch') : 'items-end'}`}>
          {zoned && (
            <div data-ng-zone="outside" className="relative flex w-[17%] shrink-0 items-start justify-center pt-2">
              <OutsideZone player={player} />
            </div>
          )}
          <div className={`upright flex flex-wrap items-center gap-1.5 ${zoned ? 'absolute bottom-0 left-0 z-10' : 'w-36 shrink-0'}`}>
            <span className={`rounded px-2 py-0.5 text-xs font-black ${acting ? 'player-tag-active' : 'player-tag text-slate-200'}`}>
              {playerLabel(player)}
            </span>
            {myTurn && <span className="text-[11px] font-semibold text-yellow-300 [text-shadow:0_1px_2px_#000]">● {t('เทิร์นนี้')}</span>}
            {p.burst && (
              <span
                className="rounded bg-orange-500 px-1.5 py-0.5 text-[11px] font-black text-white shadow"
                style={{ animation: 'fx-burst-glow 2s ease-in-out infinite' }}
                title={t('ผู้เล่นนี้เซ็ท Burst ไว้')}
              >
                💥 Burst
              </span>
            )}
          </div>
          {p.partner ? (
            // 2VS2: Nexus / นอกมือ / เพลง แบ่งตามเจ้าของ (คนที่แสดงอยู่ = ซ้าย · คนที่สองของทีม = ขวา)
            // ช่องว่างทางขวากว้างเท่าป้ายผู้เล่นทางซ้าย: กรอบ Nexus อยู่กึ่งกลางสนามตรงกับกลุ่มสปิริต
            <>
              <TeamNexusRow player={player} top={!!top} nexus={nexus} depleting={depleting} />
              <div className="w-36 shrink-0" aria-hidden="true" />
            </>
          ) : zoned ? (
            <>
              <div data-ng-zone="nexus" className="relative min-w-0 flex-1">
                <FitRow max={1.3}>
                  {nexus.map((id) => <FieldCard key={id} cardId={id} depleting={depleting.has(id)} nexusCompact />)}
                  {waiting.nexus.map((id) => <WaitingCard key={`wait-${id}`} cardId={id} />)}
                </FitRow>
              </div>
              <div data-ng-zone="song" className="relative flex w-[17%] shrink-0 items-center justify-center">
                <SongZone player={player} zoned />
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-1 justify-center">
                <div className="flex flex-wrap items-center justify-center gap-2 rounded-md border border-dashed border-white/15 bg-black/15 p-1">
                  {nexus.length + waiting.nexus.length > 0 ? (
                    <>
                      {nexus.map((id) => <FieldCard key={id} cardId={id} depleting={depleting.has(id)} />)}
                      {waiting.nexus.map((id) => <WaitingCard key={`wait-${id}`} cardId={id} />)}
                    </>
                  ) : (
                    <span className="upright px-6 py-0.5 text-[10px] tracking-[0.3em] text-white/25 select-none">NEXUS</span>
                  )}
                </div>
              </div>
              {/* ขวา: ช่องว่างถ่วงให้ Nexus อยู่กลางสนาม · การ์ดนอกมือ + เมจิคไทป์ [เพลง] (BS07) ลอยชิดมุมขวาล่าง */}
              <div className="relative w-36 shrink-0 self-stretch">
                <div className="absolute right-0 bottom-0 z-10">
                  <SongZone player={player} />
                </div>
              </div>
            </>
          )}
        </div>

        {/* แถว Spirit / Ultimate: แถวเดียว ย่อตามจำนวนตัว (data-field-scale ให้แอนิเมชันวัดขนาดการ์ดที่ย่อแล้วได้ถูก) */}
        {/* แถวลอยกลางพื้นที่ (absolute): ความสูงของแถวไม่ดันแผ่นสนามให้สูงขึ้น ย่อให้พอดีพื้นที่แทน */}
        <div ref={rowOuter} data-ng-zone={zoned ? 'spirit' : undefined} className="relative min-h-0 min-w-0 flex-1" style={rowNeedH || (tallNexus && keepSpiritH.current) ? { minHeight: Math.max(rowNeedH ? Math.ceil(rowNeedH * MIN_HEIGHT_SCALE) : 0, tallNexus ? keepSpiritH.current : 0) } : undefined}>
          <div
            ref={rowInner}
            data-field-scale={fieldScale}
            className="absolute top-1/2 left-1/2 flex w-max items-start gap-3 transition-transform duration-300"
            style={{ transform: `translate(-50%, -50%) scale(${fieldScale})` }}
          >
            {p.partner ? (
              // 2VS2: แบ่งสนามเป็นสองกลุ่มตามเจ้าของ (คนที่แสดงอยู่ = ซ้าย · คนที่สองของทีม = ขวา) มีกรอบและป้ายกำกับ
              <TeamFieldGroups player={player} top={!!top} slots={slots} render={renderSlot} />
            ) : (
              slots.map(renderSlot)
            )}
          </div>
        </div>
      </div>

      {p.partner ? (
        /* 2VS2: ช่องทั้งหมดของคนที่สองของทีม (เพื่อนร่วมทีม / คู่แข่งคนที่ 2) */
        <SeatZones player={player} partner />
      ) : (
        <div className={`flex w-32 shrink-0 gap-2 ${col}`}>
          <DeckSlot player={player} />
          <TrashSlot player={player} />
        </div>
      )}
    </section>
    </MatTopCtx.Provider>
  );
}

/**
 * อิมาจินเบรฟ (กติกา 17): รวมอิมาจิน + ผู้รวมร่างซ้าย/ขวาเป็นกลุ่มเดียว (วางแทนตำแหน่งของสมาชิกตัวแรกในแถว)
 * อิมาจินที่รวมร่างอยู่ไม่อยู่ใน field จึงหาจาก braves ของผู้รวมร่าง
 */
function groupImagine(state: GameState, slots: FieldSlot[]): FieldSlot[] {
  const out: FieldSlot[] = [];
  const used = new Set<string>();
  for (const slot of slots) {
    if (!('id' in slot) || slot.waiting) {
      out.push(slot);
      continue;
    }
    if (used.has(slot.id)) continue;
    const card = state.cards[slot.id]!;
    const im = isImagine(db.get(card.cardNo)) ? slot.id : card.braves.find((b) => isImagine(db.get(state.cards[b]!.cardNo)));
    if (!im) {
      out.push(slot);
      continue;
    }
    // BS29 ซาจิตโต้ REVIVAL: ผู้รวมร่างที่มีอิมาจิน 2 ใบ (ขวาของใบหนึ่ง + ซ้ายของอีกใบ) = กลุ่มต่อกันเป็นสาย [ซ้าย][อิมาจิน A][ผู้รวมร่าง][อิมาจิน B][ขวา]
    const imOf = (host: string | undefined, side: 'left' | 'right', not: string) =>
      host ? state.cards[host]?.braves.find((b) => b !== not && state.cards[b]?.imagine?.[side] === host) : undefined;
    let head = im;
    for (let i = 0; i < 4; i++) {
      const prev = imOf(state.cards[head]!.imagine?.left, 'right', head);
      if (!prev || used.has(prev) || prev === im) break;
      head = prev;
    }
    let cur: string | undefined = head;
    let linked = false;
    for (let i = 0; cur && i < 4 && !used.has(cur); i++) {
      const sides = state.cards[cur]!.imagine ?? {};
      // วงปิด (ซาจิตโต้ 2 ใบ × อิมาจิน 2 ใบ ไขว้กัน): ผู้รวมร่างขวาถูกวาดไว้แล้วต้นแถว = ไม่วาดซ้ำ (ผู้เล่นรายงาน 86.10.3: เห็นซาจิตโต้ 3 ใบ)
      const wrapRight = !!sides.right && used.has(sides.right);
      for (const x of [cur, sides.left, sides.right]) if (x) used.add(x);
      out.push({ id: cur, group: { ...(sides.left && !linked ? { left: sides.left } : {}), ...(sides.right ? { right: sides.right } : {}), ...(linked ? { linkedLeft: true as const } : {}), ...(wrapRight ? { wrapRight: true as const } : {}) } });
      const next = imOf(sides.right, 'left', cur);
      linked = !!next;
      cur = next;
    }
  }
  return out;
}

const SIDE_TH = { right: t('ขวา'), left: t('ซ้าย') } as const;
/**
 * ลูกศรของป้ายฝั่งอิมาจิน: ชี้ไปทางผู้รวมร่างฝั่งนั้นตามที่เห็นบนจอ (ข้าง = ฝั่งที่ลูกศรอยู่ในป้าย)
 * ฝั่งคู่แข่ง (แผ่นหมุน 180° · ป้ายหมุนกลับให้อ่านได้) = ทิศบนจอสลับกัน: ผู้รวมร่างซ้ายของคู่แข่งอยู่ทางขวาของเรา (ผู้เล่นรายงาน 86.10.2: ลูกศรซ้าย/ขวามั่ว)
 * คำว่า ซ้าย/ขวา ยังนับจากมุมของเจ้าของการ์ด (กติกา 17)
 */
const sideArrow = (side: 'left' | 'right', flip: boolean): { glyph: string; before: boolean } => {
  const onScreenLeft = (side === 'left') !== flip;
  return { glyph: onScreenLeft ? '◀' : '▶', before: onScreenLeft };
};

/** เจ้าของอิมาจินจัดการรวมร่าง/แยกร่างได้ตอนนี้ (เมนสเต็ปของเรา ไม่มีคำถามค้าง) */
function useImagineMain(imagine: string): boolean {
  return useGame((s) => {
    const card = s.state.cards[imagine];
    return !!card && mine(card.owner) && controls(s, card.owner) && inMain(s.state) && s.state.turnPlayer === card.owner && !s.state.choice && !isFxBlocking(s.fx);
  });
}

/** กลุ่มอิมาจิน: [ผู้รวมร่างซ้าย | ช่องว่าง] [อิมาจิน] [ผู้รวมร่างขวา | ช่องว่าง] */
/**
 * ผู้รวมร่างของอิมาจินเบรฟ: ป้ายฝั่ง (ขวา เขียว / ซ้าย ม่วง แบบเดียวกับแผงรายละเอียด) + ไอคอนความสามารถที่ได้จากฝั่งนั้น
 * ดาบ = เมื่อโจมตี · โล่ = เมื่อป้องกัน · โล่ติ๊ก = ไม่รับผลเอฟเฟกต์ · ดาว = อื่น ๆ (ชี้ = ข้อความเต็ม · แตะการ์ด = แผงรายละเอียดมีกล่อง "ได้รับจากเบรฟ")
 * (เจ้าของโปรเจกต์เลือกแบบ 86.10.0: ผู้เล่นไม่รู้ว่าตัวไหนได้ BP+5000 ตอนโจมตี)
 */
function ImagineBadges({ cardId, flip }: { cardId: string; flip: boolean }) {
  const state = useGame((s) => s.state);
  const card = state.cards[cardId];
  if (!card || card.braves.length === 0) return null;
  const items = card.braves.flatMap((b) => {
    const bdef = db.get(state.cards[b]!.cardNo);
    if (!isImagine(bdef)) return [];
    const side = imagineSide(state, b, cardId);
    if (!side) return [];
    const icons: IconName[] = [];
    for (const a of bdef.abilities) {
      if (!('granted' in a) || !a.granted || ('side' in a && a.side && a.side !== side)) continue;
      const on = a.kind === 'trigger' ? (Array.isArray(a.on) ? a.on : [a.on]) : [];
      const icon: IconName = on.includes('attack') ? 'sword' : on.includes('block') ? 'shield' : a.kind === 'effectImmune' ? 'armor' : 'star';
      if (!icons.includes(icon)) icons.push(icon);
    }
    const text = (bdef.effects as TextEffect[]).filter((e) => e.granted && (!e.side || e.side === side)).map((e) => e.text).join('\n');
    return [{ b, side, icons, text: `${cardName(bdef)} (${side === 'right' ? t('รวมร่างขวา') : t('รวมร่างซ้าย')})${text ? '\n' + text : ''}` }];
  });
  if (items.length === 0) return null;
  return (
    // กลางการ์ด (เดิมกลางขอบบน = ทับป้ายคอสต์/BP ของผู้รวมร่าง · เจ้าของโปรเจกต์แจ้ง 2026-12-23)
    <div className={`pointer-events-auto absolute top-1/2 left-1/2 z-[3] flex -translate-x-1/2 -translate-y-1/2 gap-1 ${flip ? 'rotate-180' : ''}`}>
      {items.map((it) => (
        <span
          key={it.b}
          data-imagine-badge={it.side}
          title={it.text}
          className={`flex items-center gap-0.5 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-black text-white shadow ring-1 ring-white/40 ${it.side === 'right' ? 'bg-emerald-600' : 'bg-violet-600'}`}
        >
          {sideArrow(it.side, flip).before && <span>{sideArrow(it.side, flip).glyph}</span>}
          {/* ฝั่งนี้ไม่มีความสามารถให้ (ได้แค่ BP+) = บอกเป็นคำ ไม่ใช่ลูกศรเปล่า ๆ (เจ้าของโปรเจกต์ทัก 86.10.0: ฟีนิกซ์-แคนนอน REVIVAL) */}
          {it.icons.length === 0 && <span>{it.side === 'left' ? t('ซ้าย') : t('ขวา')}</span>}
          {it.icons.map((ic) => (
            <Icon key={ic} name={ic} className="text-[13px]" />
          ))}
          {!sideArrow(it.side, flip).before && <span>{sideArrow(it.side, flip).glyph}</span>}
        </span>
      ))}
    </div>
  );
}

function ImagineGroup({ imagine, left, right, depleting, linkedLeft, wrapRight }: { imagine: string; left?: string; right?: string; depleting: Set<string>; linkedLeft?: boolean; /** ผู้รวมร่างขวา = การ์ดใบแรกของแถว (วงปิด) */ wrapRight?: boolean }) {
  return (
    // แบบการ์ดจริง: อิมาจินอยู่ตรงกลางต่ำลงมา ผู้รวมร่างซ้าย/ขวาซ้อนทับมุมบนของอิมาจิน (ข้อความด้านล่างของอิมาจินยังเห็น)
    <div data-imagine-group={imagine} className="relative flex shrink-0 items-start">
      {/* ผู้รวมร่างฝั่งซ้ายอยู่ในกลุ่มก่อนหน้า (อิมาจิน 2 ใบ): ชิดกลุ่มนั้นแทนการวาดซ้ำ */}
      {linkedLeft ? <div className="w-7 shrink-0" /> : <div className={`relative ${left ? 'z-[2]' : 'z-0'}`}>{left ? <ImagineHost imagine={imagine} host={left} side="left" depleting={depleting} /> : <ImagineSlot imagine={imagine} side="left" />}</div>}
      <div className="relative z-[1] -mx-7 mt-[4.5rem]">
        <ImagineCenter imagine={imagine} left={left} right={right} depleting={depleting} />
      </div>
      {wrapRight ? (
        <div data-imagine-wrap className="relative z-[2] mt-[5.5rem] ml-8 flex w-12 flex-col items-center gap-0.5 rounded-md bg-slate-950/80 px-1 py-1.5 text-center text-[10px] leading-tight font-black text-emerald-300 ring-1 ring-emerald-300/50" title={t('ผู้รวมร่างฝั่งขวาของอิมาจินนี้คือการ์ดใบแรกของแถว')}>
          <span className="text-base leading-none">↩</span>
          {t('ขวา = ใบแรก')}
        </div>
      ) : (
        <div className={`relative ${right ? 'z-[2]' : 'z-0'}`}>{right ? <ImagineHost imagine={imagine} host={right} side="right" depleting={depleting} /> : <ImagineSlot imagine={imagine} side="right" />}</div>
      )}
      <ImagineLink imagine={imagine} host={left} />
      <ImagineLink imagine={imagine} host={right} />
    </div>
  );
}

/** จุดกลางของ element ในพิกัดของกล่องกลุ่ม (นับ offset จึงไม่ขึ้นกับการย่อกระดาน / ฝั่งคู่แข่งที่หมุน 180°) */
function localCenter(el: HTMLElement, root: HTMLElement): { x: number; y: number } | null {
  let x = el.offsetWidth / 2;
  let y = el.offsetHeight / 2;
  let n: HTMLElement | null = el;
  while (n && n !== root) {
    x += n.offsetLeft;
    y += n.offsetTop;
    n = n.offsetParent as HTMLElement | null;
  }
  return n === root ? { x, y } : null;
}

/**
 * เส้น Link พลังงานระหว่างการโจมตี: อิมาจิน → ผู้รวมร่างที่โจมตี (หลังฉากส่งพลัง จนจบการต่อสู้ · ซ่อนตอนวิ่งชน)
 * เส้นเรืองแสงเต้น + ลูกแสงไหลจากอิมาจินไปหาผู้โจมตี (transform / opacity อย่างเดียว)
 */
function ImagineLink({ imagine, host }: { imagine: string; host?: string }) {
  const powered = useImaginePowered(host);
  const tone = useGame((s) => GEM_HEX[db.get(s.state.cards[imagine]?.cardNo ?? '').colors?.[0] ?? 'yellow'] ?? '#facc15');
  const ref = useRef<HTMLDivElement>(null);
  const [line, setLine] = useState<{ x: number; y: number; len: number; ang: number } | null>(null);
  useLayoutEffect(() => {
    if (!powered) return setLine(null);
    const root = ref.current?.parentElement;
    if (!root) return;
    const measure = () => {
      const a = root.querySelector<HTMLElement>(`[data-imagine-center="${imagine}"]`);
      const b = root.querySelector<HTMLElement>(`[data-field-card="${host}"] .card-lift`) ?? root.querySelector<HTMLElement>(`[data-field-card="${host}"]`);
      const p = a && localCenter(a, root);
      const q = b && localCenter(b, root);
      if (!p || !q) return setLine(null);
      setLine({ x: p.x, y: p.y, len: Math.hypot(q.x - p.x, q.y - p.y), ang: (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI });
    };
    measure();
    // การ์ดนอนลง (ความกว้างเปลี่ยน) / ย้ายตำแหน่ง: วัดใหม่
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    return () => ro.disconnect();
  }, [powered, imagine, host]);
  return (
    <div ref={ref} className="pointer-events-none absolute left-0 top-0 z-[3]">
      {powered && line && (
        <div className="absolute h-0" style={{ left: line.x, top: line.y, width: line.len, transform: `rotate(${line.ang}deg)`, transformOrigin: '0 0' }}>
          {/* เส้นพลัง (ขอบสีอิมาจิน แกนขาว) */}
          <div className="imagine-link-beam absolute left-0 top-0 h-[7px] w-full -translate-y-1/2 rounded-full" style={{ background: `linear-gradient(90deg, ${tone}, #fff 50%, ${tone})`, boxShadow: `0 0 12px 3px ${tone}` }} />
          {/* ลูกแสงไหลไปหาผู้โจมตี */}
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="imagine-link-flow absolute left-0 top-0 w-full" style={{ animationDelay: `${i * 0.3}s` }}>
              <div className="absolute -left-[7px] -top-[7px] h-3.5 w-3.5 rounded-full" style={{ background: `radial-gradient(circle, #fff 0%, ${tone} 60%, transparent 80%)`, boxShadow: `0 0 10px 3px ${tone}` }} />
            </div>
          ))}
          {/* จุดต้นทาง / ปลายทาง */}
          <div className="imagine-link-node absolute -left-3 -top-3 h-6 w-6 rounded-full" style={{ background: `radial-gradient(circle, #fff 0%, ${tone} 50%, transparent 75%)` }} />
          <div className="imagine-link-node absolute -right-3 -top-3 h-6 w-6 rounded-full" style={{ background: `radial-gradient(circle, #fff 0%, ${tone} 50%, transparent 75%)`, animationDelay: '0.6s' }} />
        </div>
      )}
    </div>
  );
}

/** แยกผู้รวมร่างตัวนี้ออกจากอิมาจิน (ตัวสุดท้าย = อิมาจินกลับไปอยู่บนสนาม วางคอร์ Lv1 จากรีเสิร์ฟ) */
function separateImagine(imagine: string, host: string): void {
  const { state, dispatch } = useGame.getState();
  const card = state.cards[imagine]!;
  const im = card.imagine ?? {};
  const last = !(im.left && im.right);
  const placement = last ? separatePlacement(state, imagine) : [];
  dispatch({ type: 'brave', player: card.owner, braveId: imagine, hostId: null, from: host, ...(last && placement ? { placement } : {}) });
}

/** ผู้รวมร่างในกลุ่มอิมาจิน: ปุ่ม ✕ ที่มุมบนด้านนอก = แยกร่าง · ลากออกไปที่ว่าง = แยกร่าง / ไปวางบนสปิริตอีกตัว = ย้ายฝั่งนี้ */
/** ผู้รวมร่างอิมาจินที่กำลังโจมตี และรับพลังจากอิมาจินแล้ว (ฉากส่งพลังเล่นจบ · ไม่ใช่ระหว่างวิ่งชน) */
function useImaginePowered(host?: string): boolean {
  return useGame(
    (s) =>
      !!host &&
      s.state.battle?.attackerId === host &&
      !s.fx.some((f) => (f.kind === 'imaginePower' || f.kind === 'charge') && (f.kind === 'imaginePower' ? f.hostId : f.cardId) === host),
  );
}

function ImagineHost({ imagine, host, side, depleting }: { imagine: string; host: string; side: 'left' | 'right'; depleting: Set<string> }) {
  const main = useImagineMain(imagine);
  const powered = useImaginePowered(host);
  const tone = useGame((s) => GEM_HEX[db.get(s.state.cards[imagine]?.cardNo ?? '').colors?.[0] ?? 'yellow'] ?? '#facc15');
  /** เสื่อมสภาพ = การ์ดนอน (เตี้ยลง 3rem): เลื่อนลงครึ่งหนึ่งให้กึ่งกลางอยู่ที่เดิม ไม่ลอยขึ้นไปชิดขอบบน (เจ้าของโปรเจกต์ขอ) */
  const lying = useGame((s) => s.state.cards[host]?.state === 'exhausted');
  const coreOnCard = usePrefs((p) => p.coreOnCard);
  return (
    <div
      // เผื่อที่ด้านนอกให้ถาดคอร์ที่ตั้งข้างการ์ด
      className={`relative transition-[margin] duration-300 ${coreOnCard ? '' : side === 'left' ? 'ml-11' : 'mr-11'} ${lying ? 'mt-6' : 'mt-0'}`}
      draggable={main}
      onDragStart={(e) => {
        // ลากคอร์ / เบรฟอื่นบนการ์ด = ของเดิม (ตัวที่เริ่มลากไม่ใช่กล่องนี้)
        if (e.target !== e.currentTarget) return;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', 'brave:' + imagine);
        beginCardDrag(e);
        useGame.getState().startBraveDrag(imagine, host);
      }}
      onDragEnd={() => useGame.getState().endBraveDrag()}
    >
      <FieldCard cardId={host} depleting={depleting.has(host)} trayAside={side} {...(powered ? { aura: tone } : {})} />
      {/* ใต้การ์ด (ที่เดิมของถาดคอร์): ปุ่มแยกร่าง (เล็กลงตามที่เจ้าของโปรเจกต์ขอ · ยังกดบนมือถือได้) */}
      {main ? (
        <button
          type="button"
          data-imagine-unlink={host}
          title={t('แยกออกจากอิมาจิน (รวมร่าง{side})', { side: SIDE_TH[side] })}
          className="relative z-[5] mx-auto mt-1 flex h-6 items-center justify-center gap-1 rounded-md border border-white/50 bg-rose-600 px-2.5 text-[11px] font-bold text-white shadow-[0_2px_6px_rgba(0,0,0,0.6)] hover:bg-rose-500 active:scale-95"
          onClick={(e) => {
            e.stopPropagation();
            separateImagine(imagine, host);
          }}
        >
          <span className="text-xs leading-none">✕</span> {t('แยกร่าง')}
        </button>
      ) : (
        <div className="mt-1 h-6" />
      )}
    </div>
  );
}

/** อิมาจินตรงกลางกลุ่ม: ป้ายฝั่ง (บอกว่าฝั่งไหนมีผู้รวมร่าง · แยกร่าง = ปุ่มแดงใต้การ์ดผู้รวมร่าง) + การ์ด (รวมร่างอยู่ = การ์ดเบรฟ · ไม่รวมร่าง = การ์ดบนสนามในรูปแบบสปิริต) */
function ImagineCenter({ imagine, left, right, depleting }: { imagine: string; left?: string; right?: string; depleting: Set<string> }) {
  const state = useGame((s) => s.state);
  const card = state.cards[imagine]!;
  const onField = state.players[card.owner].field.includes(imagine);
  const candidate = useGame((s) => isChoiceCandidate(s.state, imagine) && !isFxBlocking(s.fx));
  const { hover } = useGame.getState();
  const poweredL = useImaginePowered(left);
  const poweredR = useImaginePowered(right);
  // ฝั่งคู่แข่ง: ป้ายแต่ละอันหมุนกลับให้อ่านได้ (ตำแหน่งยังอยู่เหนือผู้รวมร่างฝั่งนั้น) + ลูกศรชี้ตามทิศบนจอ
  const matTop = useContext(MatTopCtx);
  const tag = (side: 'left' | 'right', host?: string) => (
    <span
      className={`flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-bold ${matTop ? 'rotate-180 ' : ''}${(side === 'left' ? poweredL : poweredR) ? 'bg-amber-400 text-slate-900 shadow-[0_0_10px_rgba(251,191,36,0.9)]' : host ? (side === 'left' ? 'bg-violet-600 text-white' : 'bg-emerald-600 text-white') : 'bg-slate-700/70 text-slate-300'}`}
    >
      {/* ปุ่มแยกร่างอยู่ใต้การ์ดผู้รวมร่าง (ปุ่มแดงใหญ่) ไม่ซ้ำในป้ายนี้ · เจ้าของโปรเจกต์ยืนยัน */}
      {sideArrow(side, matTop).before && sideArrow(side, matTop).glyph} {t('รวมร่าง{side}', { side: SIDE_TH[side] })} {!sideArrow(side, matTop).before && sideArrow(side, matTop).glyph}
    </span>
  );
  return (
    <div className="relative flex shrink-0 flex-col items-center pb-9">
      {onField ? (
        <FieldCard cardId={imagine} depleting={depleting.has(imagine)} />
      ) : (
        <div
          data-brave-card={imagine}
          data-imagine-center={imagine}
          className={`relative h-40 w-28 shrink-0 rounded-lg shadow-[0_4px_14px_rgba(0,0,0,0.75)] ${candidate ? 'cursor-pointer ring-4 ring-fuchsia-400' : 'ring-2 ring-emerald-300'}`}
          style={candidate ? { animation: 'fx-choice-glow 1.4s ease-in-out infinite' } : undefined}
          data-hover={imagine} onMouseEnter={() => hover(imagine)}
          onMouseLeave={() => hover(null)}
          onClick={() => {
            if (candidate) useGame.getState().choose(imagine);
            else togglePinned(imagine);
          }}
        >
          <CardFace def={db.get(card.cardNo)} size="md" foil={card.foil} />
        </div>
      )}
      {/* ป้ายฝั่งใต้อิมาจิน (ด้านบนถูกผู้รวมร่างทับ) · absolute = ไม่ดันความกว้างกลุ่ม */}
      <div className="absolute bottom-0 left-1/2 z-[3] flex -translate-x-1/2 gap-1 whitespace-nowrap">
        {tag('left', left)}
        {tag('right', right)}
      </div>
    </div>
  );
}

/** ช่องว่างข้างอิมาจิน: แตะ = เลือกสปิริตที่จะมารวมร่างฝั่งนี้ (สปิริตที่รวมร่างได้เรืองแสง → แตะสปิริต) */
function ImagineSlot({ imagine, side }: { imagine: string; side: 'left' | 'right' }) {
  const main = useImagineMain(imagine);
  // คืนเป็นข้อความ (selector ที่คืน array ใหม่ทุกครั้ง = render วนไม่จบ)
  const hostKey = useGame((s) => (main ? imagineOptions(s.state, db, imagine).filter((o) => o.side === side).map((o) => o.hostId).join(',') : ''));
  const active = useGame((s) => s.imagineLink?.imagine === imagine && s.imagineLink.side === side);
  const can = main && hostKey !== '';
  useEffect(() => {
    if (!active) return;
    // แตะสปิริตที่เรืองแสง = รวมร่าง · แตะที่อื่น = ยกเลิก (ช่องนี้จัดการคลิกของตัวเอง)
    const down = (e: PointerEvent) => {
      const t = e.target as Element;
      if (t.closest?.(`[data-imagine-slot="${imagine}:${side}"]`)) return;
      const host = t.closest?.('[data-field-card]')?.getAttribute('data-field-card');
      const st = useGame.getState();
      st.state.cards[imagine] && useGame.setState({ imagineLink: null });
      if (!host || !hostKey.split(',').includes(host)) return;
      e.preventDefault();
      e.stopPropagation();
      // กลืนคลิกที่ตามมา (ไม่ให้ไปเลือก/ย้ายคอร์ของการ์ดนั้น)
      // (เฉพาะคลิกที่ตามมาทันที: บางครั้งคลิกไม่เกิดหลัง preventDefault ห้ามค้างไปกลืนคลิกครั้งถัดไป)
      const swallow = (ev: MouseEvent) => ev.stopPropagation();
      window.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 350);
      st.dispatch({ type: 'brave', player: st.state.cards[imagine]!.owner, braveId: imagine, hostId: host, side });
    };
    document.addEventListener('pointerdown', down, true);
    return () => document.removeEventListener('pointerdown', down, true);
  }, [active, imagine, side, hostKey]);
  useEffect(() => {
    if (active && !can) useGame.setState({ imagineLink: null });
  }, [active, can]);
  return (
    <button
      type="button"
      data-imagine-slot={`${imagine}:${side}`}
      disabled={!can}
      onClick={() => useGame.setState({ imagineLink: active ? null : { imagine, side } })}
      className={`flex h-40 w-28 shrink-0 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed bg-slate-900/85 text-center transition-colors ${
        active ? 'border-emerald-300 bg-emerald-400/20 text-emerald-100' : can ? 'cursor-pointer border-emerald-300/60 text-emerald-200 hover:bg-emerald-400/10' : 'border-white/15 text-white/30'
      }`}
    >
      <span className="text-2xl leading-none">{active ? '…' : '+'}</span>
      <span className="text-[11px] font-bold">{t('รวมร่าง{side}', { side: SIDE_TH[side] })}</span>
      <span className="px-1 text-[9px] leading-tight">{active ? t('แตะสปิริตที่เรืองแสง') : can ? t('แตะเพื่อเลือกสปิริต') : t('ว่าง')}</span>
    </button>
  );
}

type FieldSlot = { id: string; waiting?: true; /** อิมาจินเบรฟ (id = อิมาจิน): กลุ่ม ผู้รวมร่างซ้าย / อิมาจิน / ผู้รวมร่างขวา */ group?: { left?: string; right?: string; linkedLeft?: true; wrapRight?: true } } | { gap: Extract<Fx, { kind: 'ghost' }> };

/** สีของกลุ่มตามเจ้าของ (2VS2) */
function teamTone(mineSide: boolean, partner: boolean): { box: string; chip: string } {
  if (mineSide) return partner ? { box: 'border-violet-300/50 bg-violet-400/[0.08]', chip: 'bg-violet-500 text-white' } : { box: 'border-sky-300/50 bg-sky-400/[0.07]', chip: 'bg-sky-400 text-slate-950' };
  return partner ? { box: 'border-orange-300/50 bg-orange-400/[0.08]', chip: 'bg-orange-500 text-white' } : { box: 'border-rose-300/50 bg-rose-400/[0.07]', chip: 'bg-rose-500 text-white' };
}

/** 2VS2: แถว Nexus แบ่งสองกรอบตามเจ้าของ · แต่ละกรอบมีนอกมือ/เพลงของเจ้าของคนนั้นด้วย */
function TeamNexusRow({ player, top, nexus, depleting }: { player: PlayerId; top: boolean; nexus: string[]; depleting: Set<string> }) {
  const state = useGame((s) => s.state);
  const me = useGame((s) => viewPlayer(s));
  const active = state.players[player].active ?? 0;
  const mineSide = player === me;
  return (
    <div className="flex flex-1 items-start justify-center gap-3">
      {[false, true].map((partner) => {
        const ids = nexus.filter((id) => ((state.cards[id]?.seat ?? 0) === active) === !partner);
        const tone = teamTone(mineSide, partner);
        return (
          <div key={String(partner)} className={`relative flex items-start gap-2 rounded-md border border-dashed px-2 pt-5 pb-1 ${tone.box}`}>
            <span className={`absolute left-1.5 rounded px-1 text-[10px] leading-4 font-black ${top ? 'bottom-0.5 rotate-180' : 'top-0.5'} ${tone.chip}`}>
              NEXUS · {partner ? (mineSide ? t('เพื่อน') : t('คู่แข่ง 2')) : mineSide ? t('เรา') : t('คู่แข่ง 1')}
            </span>
            <div className="flex min-w-20 flex-wrap items-center justify-center gap-2">
              {ids.length > 0 ? ids.map((id) => <FieldCard key={id} cardId={id} depleting={depleting.has(id)} />) : <span className="m-auto py-2 text-[10px] text-white/30">{t('ว่าง')}</span>}
            </div>
            <SongZone player={player} partner={partner} compact />
          </div>
        );
      })}
    </div>
  );
}

/**
 * 2VS2: แถวสปิริตของสนามรวม แบ่งเป็นสองกลุ่มตามเจ้าของ (กรอบสี + ป้ายชื่อ) ให้เห็นชัดว่าตัวไหนของใคร
 * กลุ่มซ้าย = คนที่แสดงอยู่ที่ players[p] (ฝั่งเรา = เครื่องนี้) · กลุ่มขวา = คนที่สองของทีม
 */
function TeamFieldGroups({ player, top, slots, render }: { player: PlayerId; top: boolean; slots: FieldSlot[]; render: (s: FieldSlot) => React.ReactNode }) {
  const state = useGame((s) => s.state);
  const me = useGame((s) => viewPlayer(s));
  useGame((s) => s.teamNames);
  const active = state.players[player].active ?? 0;
  const mineSide = player === me;
  const ofMain = (slot: FieldSlot) => ('id' in slot ? (state.cards[slot.id]?.seat ?? 0) === active : true);
  const groups = [
    { key: 'main', slots: slots.filter(ofMain), label: mineSide ? t('เรา') : t('คู่แข่ง 1'), tone: mineSide ? 'sky' : 'rose' },
    { key: 'partner', slots: slots.filter((s) => !ofMain(s)), label: mineSide ? `${t('เพื่อน')} · ${partnerName(player, true)}` : `${t('คู่แข่ง 2')} · ${partnerName(player, false)}`, tone: mineSide ? 'violet' : 'orange' },
  ];
  const ring: Record<string, string> = {
    sky: 'border-sky-300/50 bg-sky-400/[0.07]',
    violet: 'border-violet-300/50 bg-violet-400/[0.08]',
    rose: 'border-rose-300/50 bg-rose-400/[0.07]',
    orange: 'border-orange-300/50 bg-orange-400/[0.08]',
  };
  const chip: Record<string, string> = { sky: 'bg-sky-400 text-slate-950', violet: 'bg-violet-500 text-white', rose: 'bg-rose-500 text-white', orange: 'bg-orange-500 text-white' };
  return (
    <>
      {groups.map((g) => (
        <div key={g.key} className={`relative flex min-h-[12rem] min-w-[8.5rem] items-start gap-3 rounded-xl border-2 border-dashed px-3 pt-6 pb-2 ${ring[g.tone]}`}>
          <span className={`absolute left-2 max-w-[90%] truncate rounded px-1.5 text-[11px] leading-4 font-black ${top ? 'bottom-1 rotate-180' : 'top-1'} ${chip[g.tone]}`}>{g.label}</span>
          {g.slots.length > 0 ? g.slots.map(render) : <span className="m-auto text-xs text-white/30">{t('ยังไม่มีสปิริต')}</span>}
        </div>
      ))}
    </>
  );
}

/**
 * 2VS2: ช่องทั้งหมดของผู้เล่นหนึ่งคน (Burst / Life / Reserve · Deck / Trash) อยู่ติดกันเป็นชุด มีชื่อกำกับ
 * คนที่แสดงอยู่ (เรา / คู่แข่ง 1) = ซ้ายของ Field · คนที่สองของทีม = ขวาของ Field (เรียงกลับด้าน: Deck/Trash ติด Field เหมือนกัน)
 */
function SeatZones({ player, partner }: { player: PlayerId; partner?: boolean }) {
  const me = useGame((s) => viewPlayer(s));
  useGame((s) => s.online?.names);
  useGame((s) => s.teamNames);
  const mineSide = player === me;
  const label = partner ? (mineSide ? `${t('เพื่อน')} · ${partnerName(player, true)}` : `${t('คู่แข่ง 2')} · ${partnerName(player, false)}`) : mineSide ? t('เรา') : t('คู่แข่ง 1');
  const tone = partner ? (mineSide ? 'bg-violet-500/85 text-white' : 'bg-orange-500/85 text-white') : mineSide ? 'bg-sky-400/90 text-slate-950' : 'bg-rose-500/85 text-white';
  const front = (
    <div key="front" className="flex w-28 shrink-0 flex-col gap-2">
      <BurstSlot player={player} partner={partner} />
      <LifeSlot player={player} partner={partner} />
      <ReserveSlot player={player} partner={partner} />
    </div>
  );
  const back = (
    <div key="back" className="flex w-28 shrink-0 flex-col gap-2">
      <DeckSlot player={player} partner={partner} />
      <TrashSlot player={player} partner={partner} />
    </div>
  );
  return (
    <div className="flex shrink-0 flex-col gap-1">
      <div className={`truncate rounded px-1.5 py-0.5 text-center text-[11px] font-black ${tone}`} title={label}>
        {label}
      </div>
      <div className="flex min-h-0 flex-1 gap-2">{partner ? [back, front] : [front, back]}</div>
    </div>
  );
}

// ---------------------------------------------------------------- hand

/**
 * ตำแหน่งในพัด: off = ห่างจากกลางส่วนที่มองเห็นกี่ใบ (ติดลบ = ซ้าย) · spread = จำนวนใบที่เห็นพร้อมกัน
 * มือยาวเกินจอ (เลื่อนได้): ความโค้งคิดจากกลางหน้าต่าง ใบที่อยู่ในจอจึงไม่จมลึก
 */
/** squeeze = ซ้อนเพิ่ม (px) ให้การ์ดทุกใบพอดีหน้าต่าง: ใช้ตอนถูกถามให้เลือกการ์ดจากมือ (ผู้เล่นขอ 86.8.4: ช่องเลือกโดนดันเลยขอบ) */
type FanPos = { index: number; off: number; spread: number; top?: boolean; layout?: HandLayout; squeeze?: number };

/** ท่าของการ์ดในพัด: เอียงตามตำแหน่ง ใบริมจมลึกกว่า ชี้/เลือกแล้วยกขึ้นตั้งตรง */
function fanStyle(fan: FanPos, raised: boolean, lift = false): React.CSSProperties {
  // ใบที่เลยขอบหน้าต่างไปแล้ว (ถูกตัดไม่ให้เห็น): ไม่ต้องเอียง/จมเพิ่ม เวลาเลื่อนเข้ามาจะได้ไม่โผล่ขึ้นจากใต้จอ
  const edge = fan.spread / 2 + 0.5;
  // แถวตรง / กางไม่ซ้อน: ไม่เอียง ไม่จมตามตำแหน่ง
  const flat = fan.layout === 'row' || fan.layout === 'spread';
  const off = flat ? 0 : Math.max(-edge, Math.min(edge, fan.off));
  const angle = off * Math.min(6, 36 / Math.max(fan.spread, 1));
  const overlapTop = fan.layout === 'spread' ? '0.3rem' : '-1.6rem';
  const overlap = fan.layout === 'spread' ? '0.35rem' : fan.layout === 'row' ? '-1.6rem' : '-2.25rem';
  if (fan.top) {
    // มือคู่แข่ง: พัดกลับหัวที่ขอบบน (เหมือนนั่งถือการ์ดอยู่ฝั่งตรงข้าม) จมเหนือขอบจอ
    return {
      transform: raised ? 'translateY(8%) rotate(0deg) scale(1.1)' : `translateY(calc(${lift ? -32 : -50}% - ${off * off * 2}px)) rotate(${-angle}deg)`,
      transformOrigin: '50% 0%',
      zIndex: raised ? 50 : lift ? 40 + fan.index : fan.index + 1,
      marginLeft: fan.index === 0 ? 0 : fan.squeeze ? `calc(${overlapTop} - ${fan.squeeze}px)` : overlapTop,
      transition: 'transform 160ms ease-out',
    };
  }
  return {
    transform: raised ? 'translateY(-8%) rotate(0deg) scale(1.1)' : `translateY(calc(${lift ? 26 : 42}% + ${off * off * 2.5}px)) rotate(${angle}deg)`,
    transformOrigin: '50% 100%',
    zIndex: raised ? 50 : lift ? 40 + fan.index : fan.index + 1,
    marginLeft: fan.index === 0 ? 0 : fan.squeeze ? `calc(${overlap} - ${fan.squeeze}px)` : overlap,
    transition: 'transform 160ms ease-out',
  };
}

/** ลำดับการ์ดในมือที่แสดง: เรียงตามที่ตั้งค่า (มือที่คว่ำอยู่ไม่เรียง ไม่ให้ตำแหน่งบอกว่าเป็นการ์ดอะไร) */
function useShownHand(player: PlayerId, hidden: boolean, partner = false): string[] {
  const state = useGame((s) => s.state);
  const manualRaw = useGame((s) => s.handOrder[player]);
  const manual = partner ? undefined : manualRaw;
  const sort = usePrefs((p) => p.handSort);
  const all = partner ? (state.players[player].partner?.hand ?? []) : state.players[player].hand;
  // การ์ดที่วางแสดงนอกมืออยู่ในโซน "นอกมือ" บนสนาม (OutsideZone) ไม่อยู่ในพัดการ์ดในมือ
  const shownKey = (state.shownCards ?? []).join(',');
  const hand = useMemo(() => (shownKey ? all.filter((id) => !shownKey.split(',').includes(id)) : all), [all, shownKey]);
  return useMemo(() => (hidden ? hand : sortHand(state, hand, sort, manual)), [state, hand, sort, manual, hidden]);
}

/** ทางเล่นการ์ดใบนี้ตอนนี้ (การ์ดในมือ / การ์ดที่วางแสดงนอกมือ ที่ใช้ได้เสมือนอยู่ในมือ) */
export function playOptions(state: GameState, cardId: string): { label: string; run: () => void }[] {
  const { openPlay, dispatch } = useGame.getState();
  const card = state.cards[cardId]!;
  const def = db.get(card.cardNo);
  const main = mine(card.owner) && inMain(state) && card.owner === state.turnPlayer;
  const flash = mine(card.owner) && flashPlayer(state) === card.owner;
  const timings = handMagicTimings(state, cardId);
  const quick = canQuickSummon(state, cardId);
  /** วางแสดงนอกมือ: เซ็ทเป็น Burst ไม่ได้ (กติกา 06 Q5) */
  const shownOut = (state.shownCards ?? []).includes(cardId);
  const options: { label: string; run: () => void }[] = [];
  // อัลติเมท: แสดงเมื่อครบเงื่อนไขอัญเชิญ (เช่น ไลฟ์เราไม่เกิน 3)
  if (main && (def.type === 'spirit' || def.type === 'brave' || (def.type === 'ultimate' && summonConditionOk(state, db, cardId)))) {
    options.push({ label: t('อัญเชิญ'), run: () => openPlay(cardId, 'summon') });
  }
  for (const host of braveHosts(state, cardId)) {
    options.push({ label: t('รวมร่างกับ {name}', { name: cardName(db.get(state.cards[host]!.cardNo)) }), run: () => openPlay(cardId, 'summon', undefined, host) });
  }
  if (quick) options.push({ label: t('อัญเชิญ [Quick]'), run: () => openPlay(cardId, 'summon') });
  if (main && def.type === 'nexus') options.push({ label: t('วาง Nexus'), run: () => openPlay(cardId, 'deployNexus') });
  // วัดอรุณ: ในเทิร์นนี้ใช้งานการ์ดเมจิคไม่ได้ (รวมสปิริตที่ใช้เป็นเมจิค)
  // BS12 เมียวโอบัวม่วง / อาบิส-อโพคาลิพส์: ห้ามเมจิคตามคอสต์/สีของการ์ดใบนี้
  const noMagic = magicBanned(state, card.owner, db, def, !(state.shownCards ?? []).includes(card.id));
  if (noMagic) {
    // ไม่แสดงตัวเลือกใช้เมจิค
  } else if (def.type === 'magic') {
    if (main && timings.length === 0) options.push({ label: t('ใช้ Magic'), run: () => openPlay(cardId, 'useMagic') });
    if (main && timings.includes('main')) options.push({ label: t('ใช้ [Main]'), run: () => openPlay(cardId, 'useMagic', 'main') });
    if ((main || flash) && timings.includes('flash')) options.push({ label: t('ใช้ [Flash]'), run: () => openPlay(cardId, 'useMagic', 'flash') });
  } else if ((main || flash) && timings.includes('flash')) {
    // การ์ดสปิริตที่ใช้เป็นเมจิคได้ (ยูคิเกิร์ล / ได้รับจากคาฉะเนโกะ-อิคุสะ)
    options.push({ label: t('ใช้เป็นเมจิค [Flash]'), run: () => openPlay(cardId, 'useMagic', 'flash') });
  }
  if (main && def.burst && !burstReplaceLocked(state, db, card.owner) && !shownOut) options.push({ label: t('เซ็ทเป็น Burst'), run: () => dispatch({ type: 'setBurst', player: card.owner, cardId }) });
  // BS28 Accel: ใช้จากในมือเท่านั้น (นอกมือใช้ไม่ได้ · accelUsable ตรวจจังหวะ/นอกมือ)
  if (mine(card.owner) && accelUsable(state, db, card.owner, cardId)) {
    const ab = def.abilities.find((a) => a.kind === 'accel');
    options.push({ label: t('ใช้ Accel [{timing}]', { timing: ab?.kind === 'accel' && ab.timing === 'flash' ? 'Flash' : 'Main' }), run: () => openPlay(cardId, 'accel') });
    // BS28 ฮะนุมาริน: ใช้ Accel โดยไม่จ่ายคอสต์ แล้วอัญเชิญการ์ดนี้แทนการวางนอกมือ
    const free = accelFreeSource(state, db, card.owner);
    if (free) options.push({ label: t('ใช้ Accel ฟรี แล้วอัญเชิญ ({name})', { name: cardName(db.get(state.cards[free.cardId]!.cardNo)) }), run: () => dispatch({ type: 'accel', player: card.owner, cardId, payment: [], free: true }) });
  }
  // BS30 Advent (煌臨): ซ้อนบนสปิริตของเรา (จังหวะ Flash ของแอทแท็คสเต็ป · โซลคอร์ของเราไปแทรช)
  if (mine(card.owner) && adventUsable(state, db, card.owner, cardId)) {
    const n = adventTargets(state, db, card.owner, cardId).length;
    options.push({ label: n === 1 ? t('Advent: ซ้อนบน {name}', { name: cardName(db.get(state.cards[adventTargets(state, db, card.owner, cardId)[0]!]!.cardNo)) }) : t('Advent: เลือกร่างต้น'), run: () => useGame.getState().startAdvent(cardId) });
  }
  // BS35 ก็อด-เซคส์ -รูปแบบจุดจบ-: Flash ที่ใช้จากการ์ดในมือ
  if (mine(card.owner) && state.players[card.owner].hand.includes(cardId)) {
    for (const o of activatableOptions(state, db, card.owner, cardId)) {
      options.push({ label: t('ใช้ Flash: {label}', { label: tr(o.ability.label) }), run: () => dispatch({ type: 'activate', player: card.owner, cardId, source: o.ability.source }) });
    }
  }
  return options;
}

/**
 * โซน "นอกมือ" (กติกา 14 ข้อ 1): การ์ดที่วางแสดงนอกมือ อยู่ข้างสนาม ทั้งสองฝ่ายเห็น ไม่อยู่ในพัดการ์ดในมือ
 * แตะตรงไหนของโซนก็ได้ = กางเป็นพัดใหญ่กลางกระดาน (ShownFan ใน Controls) แล้วเลือกใช้จากพัด
 * มีใบที่ใช้ได้ตอนนี้ = โซนเรืองแสง (ฟ้า = Flash / เหลือง = Main / ชมพู = เป็นตัวเลือกของเอฟเฟกต์)
 */
function OutsideZone({ player, partner }: { player: PlayerId; partner?: boolean }) {
  const state = useGame((s) => s.state);
  const hover = useGame((s) => s.hover);
  const blocking = useGame((s) => isFxBlocking(s.fx));
  const flying = useGame((s) => s.fx.filter((f) => (f.kind === 'fly' && f.hideTarget) || f.kind === 'spell').map((f) => (f.kind === 'fly' || f.kind === 'spell' ? f.cardId : '')).join('|'));
  const ids = (state.shownCards ?? []).filter((id) => zoneOf(state, player, partner).hand.includes(id));
  if (ids.length === 0) return null;
  // 2VS2: นอกมือของคนที่สองของทีม = ดูได้อย่างเดียว (ชี้ดูรายละเอียดได้)
  const candidate = !partner && !blocking && ids.some((id) => isChoiceCandidate(state, id) || isMultiCardCandidate(state, id));
  const usable = !partner && !blocking && !candidate && ids.some((id) => playOptions(state, id).length > 0);
  const tone = candidate ? 'fuchsia' : usable ? (flashPlayer(state) ? 'cyan' : 'yellow') : null;
  return (
    <button
      type="button"
      data-outside-zone={player}
      onClick={() => !partner && useGame.setState({ shownFan: player })}
      title={t('นอกมือ: การ์ดที่วางแสดง ใช้งานได้เสมือนอยู่ในมือ (ทั้งสองฝ่ายเห็น) · แตะเพื่อกางดู/ใช้')}
      className={`flex cursor-pointer flex-col items-end gap-0.5 rounded-lg p-1 transition hover:bg-amber-300/15 ${
        tone === 'cyan' ? 'ring-2 ring-cyan-300 bg-cyan-400/10' : tone === 'yellow' ? 'ring-2 ring-yellow-300 bg-yellow-300/10' : tone === 'fuchsia' ? 'ring-2 ring-fuchsia-400 bg-fuchsia-400/10' : ''
      }`}
      style={tone === 'cyan' ? { animation: 'fx-flash-glow 1.2s ease-in-out infinite' } : tone ? { animation: 'fx-choice-glow 1.4s ease-in-out infinite' } : undefined}
    >
      <span className="rounded bg-amber-400 px-1.5 text-[10px] font-black tracking-wide whitespace-nowrap text-slate-900 shadow">
        {t('นอกมือ {n}', { n: ids.length })}
        {tone ? ` · ${t('แตะเพื่อใช้')}` : ''}
      </span>
      <span className="flex">
        {ids.map((id, i) => (
          <span
            key={id}
            data-hand-card={id}
            className={`block h-20 w-14 shrink-0 rounded shadow-[0_2px_8px_rgba(0,0,0,0.6)] ring-1 ring-amber-300/70 ${flying.split('|').includes(id) ? 'invisible' : ''}`}
            style={{ marginLeft: i === 0 ? 0 : ids.length > 3 ? -36 : -20, zIndex: i }}
            data-hover={id} onMouseEnter={() => hover(id)}
            onMouseLeave={() => hover(null)}
          >
            <CardFace def={db.get(state.cards[id]!.cardNo)} size="xs" foil={state.cards[id]!.foil} />
          </span>
        ))}
      </span>
    </button>
  );
}


function HandCard({ cardId, hidden, small, fan, shown: order, dimUnusable }: { cardId: string; hidden: boolean; small?: boolean; fan?: FanPos; shown?: string[]; /** มือมุมขวาล่าง (Flash): ใบที่มี Flash แต่ตอนนี้ใช้ไม่ได้ = แสดงจาง */ dimUnusable?: boolean }) {
  // 2VS2: การ์ดในมือของเพื่อนร่วมทีม (ที่นั่งของการ์ดไม่ใช่ที่นั่งที่แสดงอยู่) = ดูได้อย่างเดียว
  const readOnly = useGame((s) => s.state.mode === '2v2' && (s.state.cards[cardId]?.seat ?? 0) !== (s.state.players[s.state.cards[cardId]?.owner ?? 'p1'].active ?? 0));
  const state = useGame((s) => s.state);
  const selected = useGame((s) => s.selectedHandCard === cardId);
  const { clickHandCard, openPlay, dispatch, hover } = useGame.getState();
  const [hovering, setHovering] = useState(false);
  const candidate = useGame((s) => (isChoiceCandidate(s.state, cardId) || isMultiCardCandidate(s.state, cardId)) && !isFxBlocking(s.fx));
  /** เลือกหลายใบทีเดียว: ใบนี้ถูกเลือกไว้ */
  const picked = useGame((s) => pickedOf(s).includes(cardId));
  /** ถาม Kagemusha: ใช้ได้ 2 แบบ (จ่ายคอสต์ / ฟรี) = เมนูเล็กบนการ์ด */
  // เก็บคำถาม (choice) ที่เปิดเมนูไว้: คำถามเปลี่ยน/ตอบไปแล้ว = เมนูปิดเอง ไม่ค้างไปถึงครั้งหน้า
  const [kageMenu, setKageMenu] = useState<GameState['choice'] | null>(null);
  const flashUsable = useFlashUsable(cardId);
  /** BS30 Advent: ใช้ Advent ได้ตอนนี้ (ป้าย ADVENT แทน FLASH) */
  const adventOk = useGame((s) => !!s.state.cards[cardId] && mine(s.state.cards[cardId]!.owner) && adventUsable(s.state, db, s.state.cards[cardId]!.owner, cardId));
  const flyingCard = useFlying(cardId);
  const casting = useCasting(cardId);
  const flying = flyingCard || casting;
  const dragged = useGame((s) => s.handDrag === cardId);
  const fxBlocking = useGame((s) => isFxBlocking(s.fx));
  const { startHandDrag, endHandDrag } = useGame.getState();
  const scroller = useContext(HandScrollCtx);
  /** ตัวการ์ด (ตำแหน่งให้เมนูที่ portal ไปชั้นบนสุด) */
  const cardRef = useRef<HTMLDivElement>(null);
  const card = state.cards[cardId]!;
  const def = db.get(card.cardNo);
  /** วางแสดงนอกมือ (อันโกะ): หงายให้ทั้งสองฝ่ายเห็น */
  const shown = (state.shownCards ?? []).includes(cardId);
  const size = small ? 'h-16 w-11' : fan?.top ? 'h-32 w-[5.75rem]' : fan ? 'h-48 w-34' : 'h-36 w-26';
  const playMode = usePrefs((p) => p.playMode);
  // ลากได้เสมอเมื่อเป็นมือของเรา: ลากไปสนาม = เล่น, ลากไปวางบนการ์ดใบอื่นในมือ = สลับตำแหน่ง
  const draggable = !readOnly && !hidden && !fxBlocking && mine(card.owner);
  /** การ์ดใบอื่นในมือเดียวกันกำลังถูกลากมาวาง (สลับตำแหน่ง) */
  const reorderOver = useGame((s) => !!order && !!s.handDrag && s.handDrag !== cardId && order.includes(s.handDrag));
  const [dropSide, setDropSide] = useState<'l' | 'r' | null>(null);
  const style = fan ? fanStyle(fan, hovering || selected, (flashUsable || !!dimUnusable) && !hidden) : undefined;
  // BS28 U Hand: การ์ดในมือที่สั่งใช้เบิร์สได้ = เรืองแสง คลิกเพื่อเลือก (สลับกับเบิร์สที่เซ็ท)
  // hook ทุกตัวต้องอยู่ก่อน return ของการ์ดคว่ำ: ไม่งั้นการ์ดที่คว่ำ → หงาย (Replay กด "เปิดไพ่") = React พัง จอดำ (ผู้เล่นรายงาน 86.7.0)
  const uHandOk = useGame((s) => {
    const b = burstUseChoice(s.state);
    return !readOnly && !isFxBlocking(s.fx) && !!b && mine(b.player) && cardId in b.hand;
  });
  const uHandPicked = useGame((s) => uHandOk && burstUsePicked(s)?.cardId === cardId);

  if (hidden && !shown) {
    // ใส่ data-hand-card ด้วย: แอนิเมชันจั่ว/ลงการ์ด/กลับขึ้นมือของมือที่คว่ำไว้ (มือคู่แข่ง) ต้องใช้ตำแหน่งนี้
    return (
      <div data-hand-card={cardId} className={`${size} shrink-0 ${flying ? 'invisible' : ''}`} style={style}>
        <div className={`h-full w-full ${fan?.top ? 'rotate-180' : ''}`}>
          <CardBack />
        </div>
      </div>
    );
  }

  const main = !readOnly && mine(card.owner) && inMain(state) && card.owner === state.turnPlayer;
  const flash = !readOnly && mine(card.owner) && flashPlayer(state) === card.owner;
  const timings = handMagicTimings(state, cardId);
  // ลดคอสต์ที่เลือกได้ตอนเล่น (สิงโตควันม่วง: ทิ้งเด็ค · คาเมะมิสึ: เสื่อมสภาพเน็กซัส) = นับเต็มที่ตอนเช็กว่าจ่ายไหว (แผงเล่นการ์ดเลือกเองอีกที)
  const millAb = millCostReduceAb(state, def, cardId);
  const millCut = millAb ? Math.min(millAb.max, state.players[card.owner].deck.length) : 0;
  // BS27 ห้าปราชญ์จักรพรรดิมังกร: อัญเชิญในฐานะคอสต์ N ได้ = นับคอสต์ที่ถูกกว่า
  const asCostAb = def.abilities.find((a) => a.kind === 'summonAsCost');
  const handBase = Math.max(0, Math.min(baseCost(state, db, cardId), asCostAb?.kind === 'summonAsCost' ? asCostAb.cost : Infinity) - millCut);
  const nexusCut =
    (state.players[card.owner].hand.includes(cardId) ? nexusExhaustPayMax(state, db, card.owner, cardId, handBase).max : 0) +
    // BS28 เนโร-ดรากดิอุส: เสื่อมสภาพ = จ่ายคอสต์แล้วสูงสุด N
    (exhaustPaySources(state, db, card.owner, cardId)[0]?.amount ?? 0);
  // SD27 เอริดานัส: เสื่อมสภาพได้ = ลดคอสต์ครบทุกช่อง
  const fullRed = state.players[card.owner].hand.includes(cardId) && fullReductionExhaustSources(state, db, card.owner, cardId).length > 0;
  const redTotal = Object.values(def.reduction).reduce<number>((n, v) => n + (v ?? 0), 0);
  const pay = fullRed
    ? Math.min(payableCost(state, db, card.owner, def, Math.max(0, handBase - nexusCut)), payableCost(state, db, card.owner, { ...def, reduction: {} }, Math.max(0, handBase - nexusCut - redTotal)))
    : payableCost(state, db, card.owner, def, Math.max(0, handBase - nexusCut));
  // BS27 ไวท์ไรเดอร์: นับคอร์ในรีเสิร์ฟของคู่แข่งด้วย (ไม่ใช่โซลคอร์)
  const oppReserve = oppReservePaySource(state, db, card.owner, cardId) ? state.players[card.owner === 'p1' ? 'p2' : 'p1'].reserve.filter((c) => !state.cores[c]!.isSoul).length : 0;
  const affordable = pay <= state.players[card.owner].reserve.length + oppReserve + state.players[card.owner].field.reduce((n, id) => n + state.cards[id]!.cores.length, 0);
  const quick = canQuickSummon(state, cardId);
  // คอสต์ Accel ที่ต้องจ่ายจริง (หลังลดคอสต์) แสดงใต้วงคอสต์ปกติ (ผู้เล่นขอใน Forum 2026-12-21)
  const accelDef = accelCostDef(def);
  const accelPay = accelDef !== def ? payableCost(state, db, card.owner, accelDef) : null;
  // BS28 Accel: จ่ายคอสต์ Accel ไหว (จังหวะ/นอกมือ ตรวจใน accelUsable)
  const accelOk =
    !readOnly &&
    mine(card.owner) &&
    accelUsable(state, db, card.owner, cardId) &&
    (payableCost(state, db, card.owner, accelCostDef(def)) <= state.players[card.owner].reserve.length + state.players[card.owner].field.reduce((n, id) => n + state.cards[id]!.cores.length, 0) ||
      !!accelFreeSource(state, db, card.owner));
  const playable = ((main || (flash && timings.includes('flash'))) && affordable) || quick || accelOk;

  const options = playOptions(state, cardId);
  // ถาม Kagemusha: การ์ดในมือที่ใช้ได้ = เรืองแสง คลิกใช้ได้เลย
  const kageChoice = kagemushaChoice(state);
  const kage = !readOnly && !fxBlocking && kageChoice && mine(kageChoice.player) ? (kageChoice.byCard[cardId] ?? null) : null;
  const glow = candidate || !!kage || uHandOk;
  // ป้ายบนการ์ดในมือ (เลือก / KAGEMUSHA / FLASH): หลบวงคอสต์มุมซ้ายบน · มือที่หมุนกลับหัว (คู่แข่งด้านบน) วงคอสต์อยู่ขวาล่าง = ป้ายไปซ้ายล่าง
  const rotated = !!fan?.top && !(hovering || selected);
  const tagPos = rotated ? 'bottom-1 left-1 right-[32%]' : 'top-1 left-[32%] right-1';

  return (
    <div
      ref={cardRef}
      data-hand-card={cardId}
      className={`relative ${size} pointer-events-auto shrink-0 ${flying ? 'invisible' : ''}`}
      style={style}
      data-hover={cardId}
      onMouseEnter={() => {
        hover(cardId);
        setHovering(true);
      }}
      onMouseLeave={() => {
        hover(null);
        setHovering(false);
      }}
    >
      {reorderOver && dropSide && (
        <div className={`pointer-events-none absolute inset-y-2 z-30 w-1.5 rounded-full bg-yellow-300 shadow-[0_0_12px_rgba(253,224,71,0.9)] ${dropSide === 'l' ? '-left-1' : '-right-1'}`} />
      )}
      <div
        onClick={() => {
          // มือของเพื่อน: คลิก = ปักแผงรายละเอียดเท่านั้น
          if (readOnly) {
            togglePinned(cardId);
            return;
          }
          // U Hand: คลิก = เลือกใบนี้เป็นเบิร์สที่จะสั่งใช้ (กดสั่งใช้ที่แผงคำสั่ง)
          if (uHandOk) {
            useGame.setState({ burstPick: cardId, pinned: cardId });
            return;
          }
          // Kagemusha: คลิกการ์ด = ใช้ใบนี้ (ใช้ได้ 2 แบบ = เปิดเมนูเลือก จ่ายคอสต์ / ฟรี)
          if (kage) {
            useGame.setState({ pinned: cardId });
            if (kage.length === 1) useGame.getState().choose(kage[0]!.index);
            else setKageMenu((v) => (v === state.choice ? null : state.choice));
            return;
          }
          // คลิกเดียวเล่นเลย (ตั้งค่า): มีทางเล่นทางเดียว = เปิดแผงเล่นการ์ดทันที
          // BS30 Advent: ทางเล่นทางเดียวคือ Advent = เริ่มเลือกสปิริตทันที (ไม่ต้องผ่านเมนู)
          if ((playMode === 'direct' || adventOk) && !candidate && !state.choice && options.length === 1) {
            useGame.setState({ pinned: cardId });
            options[0]!.run();
            return;
          }
          clickHandCard(cardId);
        }}
        onDragOver={(e) => {
          if (!reorderOver) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          const r = e.currentTarget.getBoundingClientRect();
          setDropSide(e.clientX < r.left + r.width / 2 ? 'l' : 'r');
        }}
        onDragLeave={() => setDropSide(null)}
        onDrop={(e) => {
          const from = useGame.getState().handDrag;
          setDropSide(null);
          if (!reorderOver || !from || !order) return;
          e.preventDefault();
          e.stopPropagation();
          const r = e.currentTarget.getBoundingClientRect();
          const rest = order.filter((id) => id !== from);
          const at = rest.indexOf(cardId) + (e.clientX < r.left + r.width / 2 ? 0 : 1);
          useGame.getState().reorderHand(card.owner, order, from, at);
        }}
        draggable={draggable}
        onDragStart={(e) => {
          // ลากไปทางซ้าย/ขวาบนมือที่ยาวเกินจอ = เลื่อนมือ ไม่ใช่หยิบการ์ดไปเล่น
          if (scroller?.claimDrag()) {
            e.preventDefault();
            return;
          }
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', 'hand:' + cardId);
          beginCardDrag(e);
          startHandDrag(cardId);
          setHovering(false);
        }}
        onDragEnd={endHandDrag}
        title={draggable ? t('ลากไปที่สนามเพื่อเล่น / ช่อง Burst เพื่อเซ็ท / การ์ดใบอื่นในมือเพื่อสลับตำแหน่ง · คลิกเพื่อเปิดเมนู') : undefined}
        className={`h-full w-full rounded-lg shadow-[0_6px_18px_rgba(0,0,0,0.6)] transition ${dragged ? 'opacity-40' : ''} ${draggable ? 'active:cursor-grabbing' : ''} ${
          flashUsable
            ? `cursor-pointer ring-4 ring-cyan-300 ${fan ? '' : 'hover:-translate-y-2'}`
            : playable
              ? `cursor-pointer ring-2 ring-yellow-300/70 ${fan ? '' : 'hover:-translate-y-2'}`
              : flash
                ? 'brightness-50 saturate-50'
                : main
                  ? 'brightness-75'
                  : ''
        } ${selected || picked ? `ring-4 ring-yellow-300 ${fan ? '' : '-translate-y-3'}` : ''} ${glow && !picked ? 'cursor-pointer ring-4 ring-fuchsia-400' : ''}`}
        style={glow ? { animation: 'fx-choice-glow 1.4s ease-in-out infinite' } : flashUsable ? { animation: 'fx-flash-glow 1.2s ease-in-out infinite' } : undefined}
      >
        <div className={`h-full w-full ${fan?.top && !(hovering || selected) ? 'rotate-180' : ''}`}>
          <CardFace def={def} size={small || fan?.top ? 'xs' : 'md'} payCost={pay} foil={card.foil} />
        </div>
        {accelPay !== null && !rotated && (
          <div
            data-accel-cost
            title={accelPay < accelDef.cost ? t('คอสต์ Accel: ลดจาก {from} เหลือ {to}', { from: accelDef.cost, to: accelPay }) : t('คอสต์ Accel {n}', { n: accelDef.cost })}
            className="pointer-events-none absolute top-7 left-0.5 flex h-5 items-center gap-0.5 rounded-full bg-orange-400 pr-1.5 pl-1 text-[11px] leading-none font-black text-slate-950 shadow ring-1 ring-orange-200/80"
          >
            <span className="text-[8px] tracking-tight">ACCEL</span>
            {accelPay}
            {accelPay < accelDef.cost && <span className="text-[8px] line-through opacity-60">{accelDef.cost}</span>}
          </div>
        )}
        {candidate && (
          <div className={`absolute ${tagPos} truncate rounded py-0.5 text-center text-[11px] font-bold whitespace-nowrap shadow ${picked ? 'bg-yellow-300 text-slate-900' : 'bg-fuchsia-500 text-white'}`}>{picked ? t('เลือกแล้ว ✓') : t('คลิกเลือก')}</div>
        )}
        {uHandOk && !candidate && (
          <div className={`pointer-events-none absolute ${tagPos} truncate rounded py-0.5 text-center text-[9px] font-black tracking-tight whitespace-nowrap shadow ${uHandPicked ? 'bg-yellow-300 text-slate-900' : 'bg-rose-500 text-white'}`}>
            {uHandPicked ? `✓ ${t('เลือกอยู่')}` : 'U HAND'}
          </div>
        )}
        {kage && !candidate && (
          <div className={`pointer-events-none absolute ${tagPos} truncate rounded bg-fuchsia-500 py-0.5 text-center text-[9px] font-black tracking-tight whitespace-nowrap text-white shadow`}>KAGEMUSHA</div>
        )}
        {shown && !candidate && (
          <div
            title={t('วางแสดงนอกมือ: ทั้งสองฝ่ายเห็น ใช้งานได้เหมือนอยู่ในมือ')}
            className={`pointer-events-none absolute inset-x-1 rounded bg-amber-300 py-0.5 text-center text-[10px] font-black text-slate-950 shadow ${fan?.top && !(hovering || selected) ? 'top-1' : 'bottom-1'}`}
          >
            {t('วางแสดง')}
          </div>
        )}
        {/* ป้าย FLASH บนส่วนที่โผล่พ้นขอบจอ (มือคู่แข่งกลับหัว: ส่วนที่เห็นคือขอบล่าง) */}
        {adventOk && !candidate && (
          <div
            title={t('Advent ได้: คลิกแล้วเลือก Advent หรือลากการ์ดไปวางบนสปิริตกรอบสีทอง')}
            className={`pointer-events-none absolute ${tagPos} rounded bg-amber-300 py-0.5 text-center text-xs font-black tracking-[0.15em] text-slate-950 shadow`}
            style={{ animation: 'fx-flash-glow 1.2s ease-in-out infinite' }}
          >
            ADVENT
          </div>
        )}
        {flashUsable && !adventOk && !candidate && (
          <div
            title={t('ใช้ได้ใน Flash Timing นี้ · คลิกเพื่อใช้')}
            className={`pointer-events-none absolute ${tagPos} rounded bg-cyan-300 py-0.5 text-center text-xs font-black tracking-[0.15em] text-slate-950 shadow`}
          >
            FLASH
          </div>
        )}
        {dimUnusable && !flashUsable && !candidate && (
          <div
            title={t('มีเอฟเฟกต์ Flash แต่ตอนนี้ใช้ไม่ได้ (เช่น คอร์ไม่พอ)')}
            className={`pointer-events-none absolute ${tagPos} rounded bg-slate-600 py-0.5 text-center text-[11px] font-black text-slate-100 shadow ring-1 ring-slate-400/60`}
          >
            {t('ใช้ไม่ได้')}
          </div>
        )}
      </div>
      {kage && kageMenu && kageMenu === state.choice && (
        <HandMenuPortal anchor={cardRef} below={!!fan?.top} onClose={() => setKageMenu(null)}>
          {kage.map((o) => (
            <button
              key={o.index}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setKageMenu(null);
                useGame.getState().choose(o.index);
              }}
              className="rounded bg-yellow-300 px-2 py-1 text-left text-sm font-semibold text-slate-900 hover:bg-yellow-200"
            >
              {o.free
                ? tr(o.label.replace(/^Kagemusha:\s*/, ''))
                : /จ่ายคอสต์ \d+/.test(o.label)
                  ? t('อัญเชิญ (จ่ายคอสต์ {n})', { n: o.label.match(/จ่ายคอสต์ (\d+)/)![1]! })
                  : t('อัญเชิญ (จ่ายคอสต์)')}
            </button>
          ))}
        </HandMenuPortal>
      )}
      {selected && (
        <HandMenuPortal
          anchor={cardRef}
          below={!!fan?.top}
          onClose={() => useGame.setState((g) => (g.selectedHandCard === cardId ? { selectedHandCard: null, ...(g.pinned === cardId ? { pinned: null } : {}) } : {}))}
        >
          {options.length === 0 && <span className="px-1 text-xs text-slate-400">{t('ใช้ตอนนี้ไม่ได้')}</span>}
          {options.map((o) => (
            <button
              key={o.label}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                o.run();
              }}
              // [Flash] = ฟ้า (สีเดียวกับ Flash ทั้งเกม) แยกจาก [Main] = เหลือง กันกดสลับ (ผู้เล่นรายงาน 2026-12-20)
              className={`rounded px-2 py-1 text-sm font-semibold text-slate-900 ${o.label.includes('Flash') ? 'bg-cyan-300 hover:bg-cyan-200' : 'bg-yellow-300 hover:bg-yellow-200'}`}
            >
              {o.label}
            </button>
          ))}
        </HandMenuPortal>
      )}
    </div>
  );
}

/**
 * เมนูของการ์ดในมือ: วาดบนชั้นบนสุดของหน้า (portal) เพราะพัดการ์ดในมืออยู่ชั้นต่ำกว่าแถบคำสั่งกลางกระดาน
 * (เดิมเมนูที่เด้งขึ้นไปโดนแถบทับ ปุ่มบนสุดกดไม่ได้) · ตามตำแหน่งการ์ดทุกเฟรม (การ์ดยกขึ้น/พัดเลื่อน)
 */
function HandMenuPortal({ anchor, below, onClose, children }: { anchor: React.RefObject<HTMLDivElement | null>; below: boolean; onClose: () => void; children: React.ReactNode }) {
  const [rect, setRect] = useState<DOMRect | null>(() => anchor.current?.getBoundingClientRect() ?? null);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const r = anchor.current?.getBoundingClientRect();
      if (r) setRect((p) => (p && Math.abs(p.left - r.left) < 0.5 && Math.abs(p.top - r.top) < 0.5 && Math.abs(p.width - r.width) < 0.5 && Math.abs(p.bottom - r.bottom) < 0.5 ? p : r));
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [anchor]);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuStyle = useCardMenuStyle(menuRef, rect, Math.max(rect?.width ?? 0, 136), below, 16);
  // กดนอกเมนู = ปิด (ไม่มีปุ่มยกเลิก · เจ้าของโปรเจกต์ 2026-12-25) · การกดนั้นยังทำงานต่อ · กดการ์ดใบเดิม = ปิดด้วย click ของการ์ดเอง · บทเรียนไม่ปิด (ขั้นตอนรอปุ่มในเมนู)
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const el = e.target as Node | null;
      if (!el || lessonRunning() || menuRef.current?.contains(el) || anchor.current?.contains(el)) return;
      close.current();
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [anchor]);
  if (!rect) return null;
  return createPortal(
    <div
      ref={menuRef}
      data-tutorial="hand-menu"
      data-touch-menu
      onClick={(e) => e.stopPropagation()}
      className="fixed z-[66] flex flex-col gap-1 rounded-lg border border-yellow-300/60 bg-slate-900 p-1.5 shadow-xl"
      style={menuStyle}
    >
      {children}
    </div>,
    portalRoot(),
  );
}

/**
 * ช่องในพัดมือของเมจิกที่ยังร่ายไม่จบ (รอเลือก): การ์ดพักยกขึ้นจากแนวมือเล็กน้อย (ตำแหน่งเดียวกับ restRect ใน Fx)
 * อยู่ในพัด จึงซ้อนกับใบข้าง ๆ ตามลำดับ · ชี้แล้วยกขึ้นและเปิดรายละเอียดได้เหมือนการ์ดในมือ (คลิกเล่นไม่ได้)
 */
function CastSlot({ cardId, top, fan }: { cardId: string; top?: boolean; fan: FanPos }) {
  const [hovering, setHovering] = useState(false);
  const hover = useGame((s) => s.hover);
  // กำลังเลือก Core บนกระดาน: ไม่ยกขึ้นจากแนวมือ (ไม่บัง Core ของสปิริตแถวล่าง) และโปร่งลง
  const picking = useGame(pickingCores);
  return (
    <div
      data-cast-slot={cardId}
      className={`${top ? 'h-32 w-[5.75rem]' : 'h-48 w-34'} pointer-events-auto shrink-0`}
      style={fanStyle(fan, hovering, false)}
      data-hover={cardId}
      onMouseEnter={() => {
        hover(cardId);
        setHovering(true);
      }}
      onMouseLeave={() => {
        hover(null);
        setHovering(false);
      }}
    >
      <div className={`h-full w-full transition-[transform,opacity] ${picking ? 'opacity-50' : ''}`} style={{ transform: `translateY(${picking ? 0 : top ? 22 : -22}%)` }}>
        <CastRestCard cardId={cardId} />
      </div>
    </div>
  );
}

/** การ์ดบนมือขอใช้การลากนี้เป็นการเลื่อนมือ (คืน true = ห้ามเริ่มลากการ์ดไปเล่น) */
const HandScrollCtx = createContext<{ claimDrag: () => boolean } | null>(null);

/** เว้นขอบซ้าย/ขวาของหน้าต่างมือ ไม่ให้ทับป้ายผู้เล่นและปุ่มมุมจอ · หน้าต่างแคบสุดเท่านี้ (จอเล็กยอมทับมุมเล็กน้อย) */
const HAND_SIDE = 290;
/** จอสัมผัส: ปุ่มมุมขวาล่างใหญ่ขึ้น (--corner) = เว้นกว้างขึ้นตาม */
const handSide = () => Math.max(HAND_SIDE, (parseFloat(document.documentElement.style.getPropertyValue('--corner')) || 0) * 4 + 44);
/**
 * 2VS2: พัดมือแบ่งครึ่งจอ เว้นที่ป้ายผู้เล่น/ปุ่มมุมจอ
 * ล่าง: เรา = ซ้าย (เว้นป้ายผู้เล่นมุมซ้ายล่าง) · เพื่อน = ขวา (เว้นปุ่มมุมขวาล่าง) · บน: คู่แข่ง 2 = ซ้าย (เว้นปุ่มมุมซ้ายบน) · คู่แข่ง 1 = ขวา (เว้นป้ายคู่แข่ง)
 */
const SPLIT_FAN = {
  bottom: { main: 'left-[300px] right-1/2', partner: 'left-1/2 right-[250px]' },
  top: { main: 'left-1/2 right-[300px]', partner: 'left-[110px] right-1/2' },
} as const;
const HAND_MIN_WINDOW = 760;
/** ระยะจากขอบหน้าต่างที่เอาเมาส์ไปค้างแล้วมือเลื่อนเอง และความเร็วสูงสุด (px ต่อเฟรม) */
const EDGE_ZONE = 110;
const EDGE_SPEED = 14;
/** ลากเกินระยะนี้ถึงนับเป็นการเลื่อน (น้อยกว่านี้ = คลิก) */
const DRAG_START = 6;

/**
 * มือแบบพัด ลอยทับขอบล่าง (มือคู่แข่ง = ขอบบน) และจมลงใต้ขอบเล็กน้อย
 * การ์ดขนาดเดิมเสมอ ถ้ามือยาวเกินหน้าต่าง: เลื่อนซ้าย/ขวาได้ด้วย เอาเมาส์ค้างที่ขอบ, กดลาก (เมาส์/นิ้ว), ลูกศรที่ขอบ, ลูกล้อเมาส์
 */
export function HandFan({
  player,
  top,
  partner = false,
  only,
  noTarget,
  sink,
  dimUnusable,
  peek,
}: {
  player: PlayerId;
  top?: boolean;
  partner?: boolean;
  /** มือมุมขวาล่าง: แสดงกลางจอเฉพาะใบเหล่านี้ (ถูกถาม) */
  only?: string[];
  /** ไม่ใส่ data-player-target (แผงมือที่มุมเป็นเป้าแทน) */
  noTarget?: boolean;
  /** จมลงชั่วคราว (วางคอร์ / เลือกเป้าบนสนาม) ไม่บังสนาม */
  sink?: boolean;
  /** Flash: ใบที่ใช้ไม่ได้ตอนนี้แสดงจาง */
  dimUnusable?: boolean;
  /** มือคู่แข่ง (บน): เลื่อนขึ้นพ้นจอบางส่วน เห็นแค่ขอบล่างของการ์ด · กระดานได้ที่เพิ่ม */
  peek?: boolean;
}) {
  const hidden = useGame((s) => hiddenFrom(s, player));
  /**
   * 2VS2: มือของแต่ละทีมแยกสองฝั่ง ตรงกับช่องของเจ้าของบนแผ่นสนาม
   * ล่าง: เรา = ครึ่งซ้าย · เพื่อนร่วมทีม = ครึ่งขวา (หงายหน้า ดูได้อย่างเดียว) · บน (หมุน 180°): คู่แข่ง 1 = ครึ่งขวา · คู่แข่ง 2 = ครึ่งซ้าย
   */
  // ซ่อนมือเพื่อนแล้ว: มือเรา (ล่าง) กางเต็มความกว้างเหมือนปกติ
  const split = useGame((s) => !!s.state.players[player].partner && !(!top && s.partnerHandHidden));
  const shownAll = useShownHand(player, hidden, partner);
  const onlyKey = only?.join(',');
  const hand = useMemo(() => (onlyKey === undefined ? shownAll : shownAll.filter((id) => onlyKey.split(',').includes(id))), [shownAll, onlyKey]);
  // เมจิกที่ยังร่ายไม่จบ: เว้นช่องเดิมในพัดไว้ (การ์ดพักลอยเหนือช่องระหว่างรอเลือก)
  // 2VS2: ช่องพักของเมจิกที่ร่ายอยู่ = พัดมือของเจ้าของการ์ด (ไม่ใช่ทุกใบของฝั่งนี้)
  const slotKey = useGame((s) => {
    const all = castHandSlots(s.state, player);
    if (!s.state.players[player].partner || !all) return all;
    const active = s.state.players[player].active ?? 0;
    return all
      .split(',')
      .filter((x) => ((s.state.cards[x.split(':')[0]!]?.seat ?? 0) === active) !== partner)
      .join(',');
  });
  const items = useMemo(() => {
    const out: { id: string; slot?: true }[] = hand.map((id) => ({ id }));
    const slots = slotKey
      ? slotKey.split(',').map((x) => {
          const [id, i] = x.split(':');
          return { id: id!, index: Number(i) };
        })
      : [];
    for (const sl of slots.sort((a, b) => a.index - b.index)) out.splice(Math.min(sl.index, out.length), 0, { id: sl.id, slot: true });
    return out;
  }, [hand, slotKey]);
  const layout = usePrefs((p) => p.handLayout);
  const selected = useGame((s) => s.selectedHandCard);
  const outerRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  /** ขนาดที่วัดจาก layout: หน้าต่าง / ทั้งแถว / การ์ดหนึ่งใบ / ระยะระหว่างใบ */
  const [geo, setGeo] = useState({ win: 0, row: 0, card: 0, step: 1 });
  /** ถูกถามให้เลือกการ์ดจากมือ (only): ซ้อนการ์ดเพิ่มให้ทุกใบพอดีหน้าต่าง แทนการเลื่อน */
  const [squeeze, setSqueeze] = useState(0);
  const squeezeRef = useRef(0);
  // ถูกถามให้เลือกการ์ดจากมือ (choice card / multiCard ของผู้เล่นนี้ที่ตัวเลือกอยู่ในมือ) = ซ้อนให้พอดีด้วย
  const askHand = useGame((s) => {
    const c = s.state.choice;
    if (!c || c.player !== player || (c.kind !== 'card' && c.kind !== 'multiCard')) return false;
    const h = s.state.players[player].hand;
    return c.candidates.some((id) => h.includes(id));
  });
  const fit = onlyKey !== undefined || askHand;
  const overflow = geo.row > geo.win + 1;
  const maxOffset = overflow ? geo.row - geo.win : 0;
  const [offset, setOffsetState] = useState(0);
  const offsetRef = useRef(0);
  const maxRef = useRef(0);
  maxRef.current = maxOffset;
  const scrollTo = (v: number) => {
    const next = Math.max(0, Math.min(maxRef.current, v));
    offsetRef.current = next;
    setOffsetState(next);
  };

  // วัดขนาดใหม่เมื่อจำนวนใบ/ขนาดจอเปลี่ยน (offsetLeft ไม่นับ transform ของพัด)
  const prevLen = useRef(hand.length);
  useLayoutEffect(() => {
    const measure = () => {
      const outer = outerRef.current;
      const kids = rowRef.current?.children;
      if (!outer || !kids || kids.length === 0) return setGeo({ win: 0, row: 0, card: 0, step: 1 });
      const first = kids[0] as HTMLElement;
      const last = kids[kids.length - 1] as HTMLElement;
      const card = first.offsetWidth;
      const step = kids.length > 1 ? (kids[1] as HTMLElement).offsetLeft - first.offsetLeft : card;
      // 2VS2: พัดกินครึ่งจอ เว้นขอบแค่นิดเดียว
      const win = split ? outer.clientWidth - 40 : Math.min(outer.clientWidth, Math.max(HAND_MIN_WINDOW, outer.clientWidth - handSide() * 2));
      const row = last.offsetLeft + last.offsetWidth - first.offsetLeft;
      // โหมดเลือกการ์ด: คำนวณการซ้อนเพิ่มจากความยาวแถวแบบไม่ซ้อนเพิ่ม · การ์ดยังเห็นอย่างน้อย 40px ต่อใบ (เกินนั้นค่อยเลื่อน)
      if (fit && kids.length > 1) {
        const natural = row + squeezeRef.current * (kids.length - 1);
        const naturalStep = step + squeezeRef.current;
        const want = Math.max(0, Math.min(naturalStep - 40, (natural - win) / (kids.length - 1)));
        if (Math.abs(want - squeezeRef.current) > 0.5) {
          squeezeRef.current = want;
          setSqueeze(want);
          return; // วัดใหม่หลังซ้อนแล้ว (effect ด้านล่าง)
        }
      } else if (squeezeRef.current !== 0) {
        squeezeRef.current = 0;
        setSqueeze(0);
        return;
      }
      maxRef.current = row > win + 1 ? row - win : 0;
      setGeo({ win, row, card, step });
      // จั่ว/ได้การ์ดขึ้นมือ (ใบใหม่ต่อท้าย): เลื่อนไปให้เห็นใบใหม่ · มือลดลง: ไม่ให้เลื่อนเลยขอบ
      scrollTo(hand.length > prevLen.current ? maxRef.current : offsetRef.current);
      prevLen.current = hand.length;
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items.length, split, squeeze, fit]);

  // เลือกการ์ดที่อยู่ชิดขอบ: เลื่อนให้เห็นทั้งใบ (เมนูเล่นการ์ดจะได้ไม่ถูกตัด)
  const showCard = (i: number) => {
    if (i < 0 || !overflow) return;
    const left = i * geo.step;
    if (left < offsetRef.current) scrollTo(left);
    else if (left + geo.card > offsetRef.current + geo.win) scrollTo(left + geo.card - geo.win);
  };
  useEffect(() => {
    showCard(selected ? hand.indexOf(selected) : -1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);
  // Flash Timing ของผู้เล่นนี้: เลื่อนให้เห็นการ์ดใบแรกที่ใช้ได้ (ถ้าไม่มีใบไหนอยู่ในจอ)
  const flashCards = useGame((s) => {
    // มือที่คว่ำไว้ (ออนไลน์ = มือคู่แข่ง) ห้ามเลื่อนตาม ไม่งั้นตำแหน่งที่เลื่อนไปจะบอกว่าการ์ด Flash อยู่ใบไหน
    if (isFxBlocking(s.fx) || hiddenFrom(s, player)) return '';
    // ถาม Kagemusha: เลื่อนให้เห็นการ์ด Kagemusha ที่ใช้ได้
    const k = kagemushaChoice(s.state);
    if (k && k.player === player) return sortHand(s.state, s.state.players[player].hand, usePrefs.getState().handSort, s.handOrder[player]).filter((id) => id in k.byCard).join(',');
    if (flashPlayer(s.state) !== player) return '';
    const o = responseOptions(s.state, player);
    return sortHand(s.state, s.state.players[player].hand, usePrefs.getState().handSort, s.handOrder[player]).filter((id) => o.magic.includes(id) || o.quick.includes(id)).join(',');
  });
  useEffect(() => {
    if (!flashCards || !overflow) return;
    const idx = flashCards.split(',').map((id) => hand.indexOf(id));
    const visible = idx.some((i) => i * geo.step >= offsetRef.current - 1 && i * geo.step + geo.card <= offsetRef.current + geo.win + 1);
    if (!visible) showCard(idx[0]!);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flashCards]);

  // เลื่อนเองต่อเนื่องตอนเมาส์ค้างที่ขอบ (ความเร็ว: ติดลบ = ไปซ้าย)
  const vel = useRef(0);
  const raf = useRef(0);
  const setVel = (v: number) => {
    vel.current = v;
    if (!v || raf.current) return;
    const tick = () => {
      if (!vel.current) {
        raf.current = 0;
        return;
      }
      scrollTo(offsetRef.current + vel.current);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  // กดลากเลื่อน: เริ่มนับเมื่อขยับแนวนอนเกิน DRAG_START · ลากแล้วปล่อย = ไม่นับเป็นคลิก
  const drag = useRef<{ x: number; y: number; start: number; moved: boolean; lastX: number; lastY: number } | null>(null);
  const suppressClick = useRef(false);
  const startDrag = (e: React.PointerEvent) => {
    if (!overflow || e.button !== 0) return;
    drag.current = { x: e.clientX, y: e.clientY, start: offsetRef.current, moved: false, lastX: e.clientX, lastY: e.clientY };
    const move = (ev: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      d.lastX = ev.clientX;
      d.lastY = ev.clientY;
      const dx = ev.clientX - d.x;
      if (!d.moved && Math.abs(dx) > DRAG_START && Math.abs(dx) > Math.abs(ev.clientY - d.y) * 2) {
        d.moved = true;
        setVel(0);
      }
      if (d.moved) scrollTo(d.start - dx);
    };
    const end = () => {
      if (drag.current?.moved) {
        suppressClick.current = true;
        setTimeout(() => (suppressClick.current = false), 0);
      }
      drag.current = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };
  const scrollCtx = useMemo(
    () => ({
      // เบราว์เซอร์เริ่มลากการ์ด (HTML5 drag) หลังขยับไม่กี่ px: ถ้าลากไปทางข้างบนมือที่เลื่อนได้ ให้เป็นการเลื่อนมือแทน
      claimDrag: () => {
        const d = drag.current;
        setVel(0);
        if (!d) return false;
        const dx = Math.abs(d.lastX - d.x);
        const dy = Math.abs(d.lastY - d.y);
        // เลื่อนมือเฉพาะเมื่อลากแนวนอนชัดเจน: ลากเฉียงขึ้น / ขยับนิดเดียว = หยิบการ์ดไปเล่น (เดิมเฉียงนิดเดียวก็กลายเป็นเลื่อนมือ)
        if (d.moved || (dx > DRAG_START && dx > dy * 2)) {
          d.moved = true;
          return true;
        }
        drag.current = null; // ลากขึ้น/ลง = หยิบการ์ดไปเล่นตามปกติ
        return false;
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // ตำแหน่งกลางของส่วนที่มองเห็น (หน่วย: ใบ) ใช้คิดความโค้งของพัด
  const center = overflow ? (offset + geo.win / 2 - geo.card / 2) / geo.step : (items.length - 1) / 2;
  const spread = overflow ? geo.win / geo.step : items.length;
  const arrow = (dir: -1 | 1) => (
    <button
      type="button"
      aria-label={dir < 0 ? t('เลื่อนมือไปทางซ้าย') : t('เลื่อนมือไปทางขวา')}
      className={`pointer-events-auto absolute z-[60] flex h-14 w-9 items-center justify-center rounded-full bg-slate-950/80 text-yellow-200 shadow-lg ring-1 ring-yellow-300/50 hover:bg-slate-900 ${
        dir < 0 ? 'left-1' : 'right-1'
      } ${top ? 'top-12' : 'bottom-12'}`}
      onPointerDown={(e) => e.stopPropagation()}
      onPointerEnter={(e) => e.pointerType === 'mouse' && setVel(dir * EDGE_SPEED)}
      onPointerLeave={() => setVel(0)}
      onClick={() => scrollTo(offsetRef.current + dir * geo.win * 0.6)}
    >
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <polyline points={dir < 0 ? '15 5 8 12 15 19' : '9 5 16 12 9 19'} />
      </svg>
    </button>
  );

  return (
    <div
      ref={outerRef}
      data-player-target={split || noTarget ? undefined : player}
      data-setup={partner ? undefined : top ? 'hand-top' : 'hand-bottom'}
      data-hand-fan={partner ? undefined : true}
      className={`pointer-events-none fixed z-20 flex h-0 justify-center ${!split ? 'left-0 right-[var(--sidebar)]' : SPLIT_FAN[top ? 'top' : 'bottom'][partner ? 'partner' : 'main']} ${top ? `${peek ? 'top-[-34px]' : 'top-0'} items-start` : 'bottom-0 items-end'}`}
      style={{ transform: sink ? 'translateY(150px)' : undefined, transition: 'transform 220ms ease-out' }}
    >
      {/* 2VS2: เป้าของการโจมตีตรง = กลางจอระหว่างทั้งสองคนของทีม (ไลฟ์ลดทั้งคู่) ไม่ใช่พัดมือของคนแรก */}
      {split && !partner && <div data-player-target={player} aria-hidden="true" className={`pointer-events-none fixed left-1/2 h-28 w-24 -translate-x-1/2 ${top ? 'top-0' : 'bottom-0'}`} />}
      {/* หน้าต่างของมือ: มือยาวเกิน = ตัดส่วนที่เลยซ้าย/ขวา (ด้านบน/ล่างยังยื่นได้ ให้ใบที่ยกขึ้นและเมนูการ์ดแสดงครบ) */}
      <div
        className={`relative flex shrink-0 ${top ? 'items-start' : 'items-end'}`}
        style={
          overflow
            ? { width: geo.win, clipPath: top ? 'inset(-60px 0 -800px 0)' : 'inset(-800px 0 -60px 0)', touchAction: 'none' }
            : undefined
        }
        onPointerDown={startDrag}
        onPointerMove={(e) => {
          if (!overflow || e.pointerType !== 'mouse' || drag.current?.moved) return;
          const r = e.currentTarget.getBoundingClientRect();
          const x = e.clientX - r.left;
          setVel(x < EDGE_ZONE ? -(1 - x / EDGE_ZONE) * EDGE_SPEED : x > r.width - EDGE_ZONE ? (1 - (r.width - x) / EDGE_ZONE) * EDGE_SPEED : 0);
        }}
        onPointerLeave={() => setVel(0)}
        onWheel={(e) => overflow && scrollTo(offsetRef.current + (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY))}
        onClickCapture={(e) => {
          if (!suppressClick.current) return;
          suppressClick.current = false;
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        <HandScrollCtx.Provider value={scrollCtx}>
          <div ref={rowRef} className={`flex shrink-0 ${top ? 'items-start' : 'items-end'}`} style={overflow ? { transform: `translateX(${-offset}px)` } : undefined}>
            {items.map((it, index) =>
              it.slot ? (
                // ช่องของเมจิกที่ยังร่ายไม่จบ: การ์ดพักในช่องเดิม ยกขึ้นเล็กน้อย ซ้อนกับใบข้าง ๆ ตามลำดับเหมือนการ์ดในมือ
                <CastSlot key={`slot-${it.id}`} cardId={it.id} top={top} fan={{ index, off: index - center, spread, top, layout, squeeze }} />
              ) : (
                <HandCard key={it.id} cardId={it.id} hidden={hidden} shown={hidden ? undefined : hand} fan={{ index, off: index - center, spread, top, layout, squeeze }} dimUnusable={dimUnusable} />
              ),
            )}
          </div>
        </HandScrollCtx.Provider>
        {overflow && offset > 0.5 && arrow(-1)}
        {overflow && offset < maxOffset - 0.5 && arrow(1)}
      </div>
    </div>
  );
}

/** มือมุมขวาล่าง: เปิดมือกลางจออยู่ (กดแผงที่มุม) · กลับมุมเมื่อกดเก็บ / เปลี่ยนสเต็ป / เปลี่ยนเทิร์น */
export const useHandDock = create<{ centered: boolean }>(() => ({ centered: false }));

/** ขนาดการ์ดย่อในแผงมุม */
const DOCK_CARD_W = 60;
const DOCK_MAX_W = 250;

/** แผงการ์ดในมือที่มุมขวาล่าง: การ์ดย่อซ้อนกัน แตะ = เปิดมือกลางจอ · data-hand-card ใส่ทุกใบ (แอนิเมชันจั่ว/ลง/กลับขึ้นมือใช้ตำแหน่งนี้) */
function HandDock({ player, exclude }: { player: PlayerId; exclude?: string[] }) {
  const hidden = useGame((s) => hiddenFrom(s, player));
  const state = useGame((s) => s.state);
  const all = useShownHand(player, hidden);
  const ex = exclude?.join(',') ?? '';
  const ids = ex ? all.filter((id) => !ex.split(',').includes(id)) : all;
  const n = ids.length;
  const step = n > 1 ? Math.min(30, (DOCK_MAX_W - DOCK_CARD_W) / (n - 1)) : 0;
  const width = DOCK_CARD_W + step * Math.max(0, n - 1);
  return (
    <button
      type="button"
      data-hand-dock
      title={ex ? t('การ์ดในมือที่เหลือ: แตะเพื่อเปิดทั้งหมด') : t('แตะเพื่อเปิดการ์ดในมือ')}
      onClick={() => useHandDock.setState({ centered: true })}
      className="group pointer-events-auto fixed right-[calc(var(--sidebar)+14px)] bottom-2 z-20 flex flex-col items-center gap-1 rounded-2xl px-2 pt-2 pb-1 transition hover:-translate-y-1"
    >
      <div className="relative h-[86px]" style={{ width }}>
        {ids.map((id, i) => {
          const def = db.get(state.cards[id]!.cardNo);
          const off = i - (n - 1) / 2;
          return (
            <div
              key={id}
              data-hand-card={id}
              className="absolute bottom-0 h-[84px] overflow-hidden rounded-md shadow-[0_4px_10px_rgba(0,0,0,0.6)] ring-1 ring-black/40"
              style={{ left: i * step, width: DOCK_CARD_W, transform: `rotate(${off * Math.min(4, 24 / Math.max(n, 1))}deg)`, transformOrigin: '50% 120%' }}
            >
              {hidden ? <CardBack /> : <CardFace def={def} size="xs" foil={state.cards[id]!.foil} />}
            </div>
          );
        })}
      </div>
      <span className="rounded-full border border-sky-300/50 bg-slate-950/90 px-2.5 py-0.5 text-[11px] font-black whitespace-nowrap text-sky-100 shadow group-hover:border-sky-200 group-hover:text-white">
        {t('มือ {n}', { n: all.length })} {ex ? `· ${t('อีก {n} ใบ', { n })}` : `· ${t('แตะเพื่อเปิด')}`}
      </span>
    </button>
  );
}

/** เป้าของการโจมตีตรง (แอนิเมชันพุ่งโจมตี / ไลฟ์ลด) = กลางขอบล่างจอ · มือเก็บที่มุมแล้วไม่ใช่เป้า (เดิมพุ่งไปที่มุม · เจ้าของโปรเจกต์รายงาน) */
function PlayerTarget({ player }: { player: PlayerId }) {
  return <div data-player-target={player} aria-hidden="true" className="pointer-events-none fixed bottom-0 left-[calc((100%-var(--sidebar))/2)] h-28 w-24 -translate-x-1/2" />;
}

/** ตำแหน่งการ์ดในมือของผู้เล่นนี้ที่แสดงอยู่ด้านล่าง (พัดกลางจอ / แผงมุม) */
function handCardRects(player: PlayerId): Map<string, DOMRect> {
  const hand = new Set(useGame.getState().state.players[player].hand);
  const out = new Map<string, DOMRect>();
  for (const el of document.querySelectorAll<HTMLElement>('[data-hand-fan] [data-hand-card], [data-hand-dock] [data-hand-card]')) {
    const id = el.dataset.handCard!;
    if (hand.has(id) && !out.has(id)) out.set(id, el.getBoundingClientRect());
  }
  return out;
}

/** FLIP: การ์ดที่ย้ายที่ (มุม ⇄ กลางจอ) เลื่อนจากตำแหน่งเดิมมาตำแหน่งใหม่ · ใช้ translate/scale (ซ้อนบน transform เอียงของพัด) · ไล่ทีละใบสั้น ๆ */
function flyHandCards(player: PlayerId, before: Map<string, DOMRect>) {
  const hand = new Set(useGame.getState().state.players[player].hand);
  let k = 0;
  for (const el of document.querySelectorAll<HTMLElement>('[data-hand-fan] [data-hand-card], [data-hand-dock] [data-hand-card]')) {
    const id = el.dataset.handCard!;
    const a = before.get(id);
    if (!hand.has(id) || !a || !el.animate) continue;
    const b = el.getBoundingClientRect();
    if (b.width === 0) continue;
    const dx = a.left + a.width / 2 - (b.left + b.width / 2);
    const dy = a.top + a.height / 2 - (b.top + b.height / 2);
    if (Math.abs(dx) < 3 && Math.abs(dy) < 3) continue;
    el.animate([{ translate: `${dx}px ${dy}px`, scale: String(a.width / b.width) }, { translate: '0px 0px', scale: '1' }], {
      duration: 300,
      delay: Math.min(k++, 12) * 18,
      easing: 'cubic-bezier(.2,.8,.25,1)',
      fill: 'backwards',
    });
  }
}

/**
 * มือของผู้เล่นด้านล่าง
 * - ตั้งค่า "มือมุมขวาล่าง" (ค่าเริ่มต้น): ปกติเก็บที่มุม (ไม่บังสนาม) · กดแผงมุม = เปิดพัดกลางจอ + ปุ่มเก็บมือ
 *   ถูกถาม (Flash ที่มีการ์ดในมือใช้ได้ / เลือกการ์ดจากมือ / Kagemusha) = เด้งเฉพาะใบที่ใช้ได้มากลางจอ ใบอื่นอยู่ที่มุม
 *   วางคอร์ / จ่ายคอสต์ / เลือกเป้าบนสนาม = พัดกลางจอจมลงชั่วคราว
 * - ปิด / 2VS2 (พัดแบ่งครึ่งจอ) / บทเรียน: พัดกลางขอบล่างแบบเดิม
 */
/**
 * ป้ายแนะนำมือมุมขวาล่าง (ฟีเจอร์ทดลอง ค่าเริ่มต้นปิด · เจ้าของโปรเจกต์กำหนด): ขึ้นครั้งเดียวในเกมแรกที่เห็น
 * ลองเลย = เปิดทันที · ไว้ทีหลัง = ไม่ขึ้นอีก (จำใน prefs.handDockTipSeen ซิงก์ตามบัญชี) · ไม่ขึ้นตอนผู้ชม / ดู Replay / ระหว่างแอนิเมชันเปิดเกม
 */
function HandDockTip() {
  const seen = usePrefs((p) => p.handDockTipSeen);
  const watching = useGame((s) => !!s.replay || !!s.online?.spectator);
  const ready = useGame((s) => (!s.pregame || s.pregame.chosen != null) && !isFxBlocking(s.fx) && s.state.turn >= 1 && !s.state.winner);
  if (seen || watching || !ready) return null;
  return (
    <div
      data-hand-dock-tip
      className="pointer-events-auto fixed right-[calc(var(--sidebar)+16px)] bottom-[132px] z-[45] w-72 rounded-xl border border-emerald-300/60 bg-slate-950/95 p-3 text-sm text-slate-100 shadow-[0_8px_30px_rgba(0,0,0,0.6)]"
      style={{ animation: 'fx-fade-in 0.3s ease-out both' }}
    >
      <div className="mb-1 flex items-center gap-1.5 font-black text-emerald-200">
        <span className="rounded bg-emerald-400 px-1.5 text-[10px] text-slate-900">{t('ใหม่')}</span>
        {t('เก็บการ์ดในมือไว้มุมขวาล่าง')}
      </div>
      <p className="text-xs leading-snug text-slate-300">{t('การ์ดในมือไม่บังสนาม แตะแผงที่มุมเพื่อเปิดดูกลางจอ · ตอนใช้ Flash การ์ดที่ใช้ได้จะเด้งขึ้นมาเอง · เปลี่ยนกลับได้ที่ ตั้งค่า → การเล่น')}</p>
      <div className="mt-2 flex justify-end gap-2">
        <button type="button" onClick={() => setPrefs({ handDockTipSeen: true })} className="rounded-full px-3 py-1 text-xs font-bold text-slate-400 hover:text-white">
          {t('ไว้ทีหลัง')}
        </button>
        <button
          type="button"
          onClick={() => setPrefs({ handDock: true, handDockTipSeen: true })}
          className="rounded-full bg-emerald-400 px-3 py-1 text-xs font-black text-slate-900 hover:bg-emerald-300"
        >
          {t('ลองเลย')}
        </button>
      </div>
    </div>
  );
}

/**
 * ชวนลองโหมดแสดงผล NewGen (ขึ้นครั้งเดียวต่อเครื่อง): เฉพาะเครื่องที่ค่าอัตโนมัติเป็น Legacy (จอสัมผัส) และยังไม่เคยเลือกเอง · รอป้ายมือมุมขวาล่างขึ้นก่อน (ไม่ซ้อนกัน)
 * (เจ้าของโปรเจกต์สั่ง 86.10.0: คอม = NewGen เป็นค่าเริ่มต้น · มือถือ/แท็บเล็ต = เลือกเปิดเอง + ป้ายชวนลอง)
 */
function NewGenTip() {
  const g = useGfx();
  const dockTipDone = usePrefs((p) => p.handDockTipSeen || p.handDock);
  const watching = useGame((s) => !!s.replay || !!s.online?.spectator);
  const ready = useGame((s) => (!s.pregame || s.pregame.chosen != null) && !isFxBlocking(s.fx) && s.state.turn >= 1 && !s.state.winner);
  if (g.rendererChosen || g.newgenTipSeen || g.newgen || g.newgenUnavailable || autoRenderer() === 'newgen' || !dockTipDone || watching || !ready) return null;
  return (
    <div
      data-newgen-tip
      className="pointer-events-auto fixed right-[calc(var(--sidebar)+16px)] bottom-[132px] z-[45] w-72 rounded-xl border border-sky-300/60 bg-slate-950/95 p-3 text-sm text-slate-100 shadow-[0_8px_30px_rgba(0,0,0,0.6)]"
      style={{ animation: 'fx-fade-in 0.3s ease-out both' }}
    >
      <div className="mb-1 flex items-center gap-1.5 font-black text-sky-200">
        <span className="rounded bg-sky-400 px-1.5 text-[10px] text-slate-900">{t('ใหม่')}</span>
        {t('ลองโหมดแสดงผล NewGen')}
      </div>
      <p className="text-xs leading-snug text-slate-300">{t('สนามและการ์ดวาดด้วยการ์ดจอ ลื่นขึ้นและช่วยแก้อาการกระพริบบนมือถือบางรุ่น · การ์ดเป็นแผ่น 3 มิติ ระเบิดแบบใหม่ · เปลี่ยนกลับได้ที่ ตั้งค่า → กราฟิก → โหมดแสดงผล')}</p>
      <div className="mt-2 flex justify-end gap-2">
        <button type="button" onClick={() => markNewgenTipSeen()} className="rounded-full px-3 py-1 text-xs font-bold text-slate-400 hover:text-white">
          {t('ไว้ทีหลัง')}
        </button>
        <button
          type="button"
          onClick={() => {
            markNewgenTipSeen();
            setRenderer('newgen');
          }}
          className="rounded-full bg-sky-400 px-3 py-1 text-xs font-black text-slate-900 hover:bg-sky-300"
        >
          {t('ลองเลย')}
        </button>
      </div>
    </div>
  );
}

export function BottomHand({ player }: { player: PlayerId }) {
  const dockPref = usePrefs((p) => p.handDock);
  // 2VS2: มุมขวาล่างเป็นป้ายเพื่อนร่วมทีม = พัดแบบเดิม
  const split = useGame((s) => !!s.state.players[player].partner);
  const tutorial = lessonRunning();
  const centered = useHandDock((s) => s.centered);
  const stepKey = useGame((s) => `${s.state.turn}|${s.state.phase}`);
  // เปลี่ยนสเต็ป/เทิร์น = กลับไปเก็บที่มุม
  useEffect(() => {
    useHandDock.setState({ centered: false });
  }, [stepKey]);
  // ใบที่ถูกถาม: Kagemusha / เลือกการ์ดจากมือ / Flash Timing ที่มีการ์ดในมือใช้ได้
  const asked = useGame((s) => {
    const hand = s.state.players[player].hand;
    const k = kagemushaChoice(s.state);
    if (k && k.player === player) return hand.filter((id) => id in k.byCard).join(',');
    const c = s.state.choice;
    if (c && c.player === player && (c.kind === 'card' || c.kind === 'multiCard')) {
      const ids = hand.filter((id) => c.candidates.includes(id));
      if (ids.length > 0) return ids.join(',');
    }
    // Trigger Counter / U Hand: ถามเป็นตัวเลือกที่มีชื่อการ์ดในมือ ("ใช้ Trigger Counter: X" / "U Hand (จากมือ): X")
    if (c && c.player === player && c.kind === 'option') {
      const labels = c.options.filter((o) => o.includes('Trigger Counter:') || o.startsWith('U Hand'));
      const ids = labels.length ? hand.filter((id) => labels.some((o) => o.endsWith(db.get(s.state.cards[id]!.cardNo).name) || o.includes(`: ${db.get(s.state.cards[id]!.cardNo).name} (`))) : [];
      if (ids.length > 0) return ids.join(',');
    }
    if (isFxBlocking(s.fx) || hiddenFrom(s, player) || flashPlayer(s.state) !== player) return '';
    // Flash Timing: ทุกใบที่มีเอฟเฟกต์ Flash / Quick (ใช้ได้ = เรืองแสง · ใช้ไม่ได้ตอนนี้ = แสดงจาง · เจ้าของโปรเจกต์กำหนด)
    const o = responseOptions(s.state, player);
    return hand
      .filter((id) => !(s.state.shownCards ?? []).includes(id))
      .filter((id) => o.magic.includes(id) || o.quick.includes(id) || o.activate.includes(id) || handMagicTimings(s.state, id).includes('flash') || !!quickAbility(s.state, db, id))
      .join(',');
  });
  // พัดกลางจอที่ผู้เล่นเรียกเอง: แตะตรงไหนก็ได้นอกพัด = เก็บกลับมุม (เจ้าของโปรเจกต์กำหนด) · คลิกนั้นยังทำงานตามปกติ (ไม่กันเหตุการณ์)
  // ยกเว้น: การ์ดในมือ / ปุ่มทุกชนิด / แผงเล่นการ์ด·เมนูการ์ด / ระหว่างเล่นการ์ด·วางคอร์·ลาก·เลือกคอร์ / ถูกถามเลือก
  useEffect(() => {
    if (!centered) return;
    const onClick = (e: MouseEvent) => {
      const t = e.target as Element | null;
      if (!t?.closest || t.closest('[data-hand-card], [data-hand-collapse], [data-tutorial="hand-menu"], [data-tutorial="play-panel"], button, a, input, select, textarea, [role="dialog"]')) return;
      const g = useGame.getState();
      if (g.play || g.playCores || g.multi || g.dragging || g.evolveCard || g.selectedCores.length > 0 || g.state.choice) return;
      useHandDock.setState({ centered: false });
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [centered]);
  const flashTime = useGame((s) => flashPlayer(s.state) === player);
  // วางคอร์ / จ่ายคอสต์ / เลือกเป้าบนสนาม: พัดกลางจอจมลง
  const sink = useGame((s) => {
    if (s.playCores || s.multi) return true;
    const c = s.state.choice;
    if (!c) return false;
    if (c.kind === 'placeCores' || c.kind === 'payCost' || c.kind === 'distribute') return true;
    if (c.kind === 'card' || c.kind === 'multiCard') {
      const onField = (id: string) => s.state.players.p1.field.includes(id) || s.state.players.p2.field.includes(id);
      return c.candidates.some(onField) && !c.candidates.some((id) => s.state.players[player].hand.includes(id));
    }
    return false;
  });
  // แอนิเมชันสลับมุม ⇄ กลางจอ: จำตำแหน่งการ์ดก่อนสลับ (ตอน render ยังเป็นหน้าจอเดิม) แล้วเลื่อนจากที่เดิมไปที่ใหม่หลังวาง
  const active = dockPref && !split && !tutorial;
  const mode = !active ? 'off' : centered ? 'center' : asked ? `asked:${asked}` : 'dock';
  const prevMode = useRef(mode);
  const snap = useRef<Map<string, DOMRect> | null>(null);
  if (prevMode.current !== mode && !snap.current && prevMode.current !== 'off' && mode !== 'off') snap.current = handCardRects(player);
  useLayoutEffect(() => {
    const before = snap.current;
    snap.current = null;
    prevMode.current = mode;
    if (before) flyHandCards(player, before);
  }, [mode, player]);
  if (!active) {
    return (
      <>
        <HandFan player={player} />
        {!dockPref && !split && !tutorial && <HandDockTip />}
        {!tutorial && <NewGenTip />}
      </>
    );
  }
  if (centered) {
    return (
      <>
        <HandFan player={player} sink={sink} />
        <button
          type="button"
          data-hand-collapse
          onClick={() => useHandDock.setState({ centered: false })}
          className="pointer-events-auto fixed right-[calc(var(--sidebar)+18px)] bottom-4 z-20 flex items-center gap-1.5 rounded-full border border-sky-300/60 bg-slate-950/90 px-3 py-1.5 text-xs font-black text-sky-100 shadow-lg transition hover:border-sky-200 hover:text-white"
          title={t('เก็บการ์ดในมือไปที่มุมขวาล่าง')}
        >
          {t('เก็บมือ')}
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9 5 16 12 9 19" />
          </svg>
        </button>
      </>
    );
  }
  if (asked) {
    const ids = asked.split(',');
    return (
      <>
        <HandFan player={player} only={ids} noTarget sink={sink} dimUnusable={flashTime} />
        <HandDock player={player} exclude={ids} />
        <PlayerTarget player={player} />
      </>
    );
  }
  return (
    <>
      <HandDock player={player} />
      <PlayerTarget player={player} />
    </>
  );
}

export function Hand({ player, small }: { player: PlayerId; small?: boolean }) {
  const state = useGame((s) => s.state);
  const hand = state.players[player].hand;
  const hidden = useGame((s) => hiddenFrom(s, player));
  return (
    <div data-player-target={player} className="flex items-end justify-center gap-2 px-2">
      {hand.map((id) => (
        <HandCard key={id} cardId={id} hidden={hidden} small={small} />
      ))}
    </div>
  );
}

/** BS29 แคสซิโอเปียซีล: ฟื้นสภาพไม่ได้อีก N เอนด์สเต็ปของผู้ใช้เอฟเฟกต์ (นับลงตอนจบเทิร์นของผู้ใช้) */
function LockCountBadgeImpl({ cardId, flip }: { cardId: string; flip?: boolean }) {
  // selector คืนค่าแบบ primitive (ออบเจกต์ใหม่ทุกครั้ง = render วนไม่จบ)
  const key = useGame((s) => {
    const ls = (s.state.refreshLocksGame ?? []).filter((l) => l.cardId === cardId && l.endSteps);
    if (ls.length === 0) return '';
    const top = ls.reduce((a, b) => ((b.endSteps ?? 0) > (a.endSteps ?? 0) ? b : a));
    return `${top.endSteps}:${top.player}`;
  });
  const lock = key ? { n: Number(key.split(':')[0]), by: key.split(':')[1] } : null;
  const owner = useGame((s) => s.state.cards[cardId]?.owner);
  if (!lock) return null;
  // ฝั่งล่าง = เรา: ผู้ใช้เอฟเฟกต์อยู่ฝั่งเดียวกับเจ้าของการ์ดหรือไม่
  const ownLock = lock.by === owner ? !flip : !!flip;
  return (
    <div
      data-arrow-avoid
      className={`pointer-events-auto absolute top-1/2 -left-3 z-[4] flex -translate-y-1/2 flex-col items-center rounded-md border border-emerald-300/80 bg-slate-950/90 px-1 py-0.5 leading-none text-emerald-200 shadow-[0_0_8px_rgba(52,211,153,0.6)] ${flip ? 'rotate-180' : ''}`}
      title={ownLock ? t('ฟื้นสภาพไม่ได้ จนกว่าเอนด์สเต็ปของเราจะผ่านไปอีก {n} ครั้ง', { n: lock.n }) : t('ฟื้นสภาพไม่ได้ จนกว่าเอนด์สเต็ปของคู่แข่งจะผ่านไปอีก {n} ครั้ง', { n: lock.n })}
    >
      <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
        <rect x="2.2" y="5.3" width="7.6" height="5.2" rx="1" />
        <path d="M3.9 5.3V3.8a2.1 2.1 0 0 1 4.2 0v1.5" />
      </svg>
      <span className="text-[13px] font-black">{lock.n}</span>
    </div>
  );
}
const LockCountBadge = memo(LockCountBadgeImpl);

/** BS30 Advent: ตำแหน่งแสงที่พุ่งขึ้นจากขอบบนของร่างต้น (x %, หน่วงเวลา s) · ไม่พร้อมกันทั้งหมด = เป็นระยะ */
const ADVENT_RISE = [
  [10, 0],
  [30, 0.85],
  [50, 0.35],
  [70, 1.2],
  [90, 0.6],
  [20, 1.55],
  [80, 1.9],
] as const;

/** BS30 Advent: ขอบทองเรืองแสงรอบร่างต้นที่ตรงเงื่อนไข + เส้นแสงพุ่งขึ้นจากขอบบนเป็นระยะ (เล่นวน · transform/opacity เท่านั้น) */
function AdventAura({ chosen }: { chosen: boolean }) {
  return (
    <div data-advent-aura className="pointer-events-none absolute inset-0 z-[5]">
      <div className="absolute -inset-[3px] rounded-lg border-2 border-amber-200 shadow-[0_0_10px_2px_rgba(251,191,36,0.85)]" />
      <div className="absolute -inset-[3px] rounded-lg shadow-[0_0_22px_8px_rgba(253,224,71,0.75)]" style={{ animation: `adv-edge ${chosen ? 0.9 : 1.6}s ease-in-out infinite alternate` }} />
      {ADVENT_RISE.map(([x, d], i) => (
        <span
          key={i}
          className="absolute bottom-[calc(100%-14px)] h-9 w-[3px] rounded-full"
          style={{
            left: `${x}%`,
            background: 'linear-gradient(to top, rgba(253,224,71,0), rgba(253,224,71,0.95) 45%, rgba(255,251,235,1))',
            boxShadow: '0 0 6px 1px rgba(251,191,36,0.9)',
            opacity: 0,
            animation: `adv-rise 2.2s ease-out ${d}s infinite`,
          }}
        />
      ))}
    </div>
  );
}

/** BS30 Advent: พัดการ์ดต้นทางเหนือการ์ดบนสนาม (เปิดจากป้าย ADV) · ชี้/แตะ = ดูรายละเอียดใบนั้น · แตะที่อื่น = ปิด */
function AdventFan({ hostId, anchor, onClose }: { hostId: string; anchor: React.RefObject<HTMLDivElement | null>; onClose: () => void }) {
  const idsKey = useGame((s) => (s.state.cards[hostId]?.advented ?? []).join('|'));
  const ids = idsKey ? idsKey.split('|') : [];
  const cards = useGame((s) => s.state.cards);
  const fanRef = useRef<HTMLDivElement>(null);
  const [rect, setRect] = useState<DOMRect | null>(() => anchor.current?.getBoundingClientRect() ?? null);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const r = anchor.current?.getBoundingClientRect();
      if (r) setRect((p) => (p && Math.abs(p.left - r.left) < 0.5 && Math.abs(p.top - r.top) < 0.5 && Math.abs(p.width - r.width) < 0.5 ? p : r));
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [anchor]);
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      if (fanRef.current?.contains(t) || anchor.current?.contains(t) || (t as Element).closest?.('[data-advent-under]')) return;
      onClose();
    };
    document.addEventListener('pointerdown', down, true);
    return () => document.removeEventListener('pointerdown', down, true);
  }, [anchor, onClose]);
  // ไม่มีการ์ดต้นแล้ว (ถูกทิ้งหมด / การ์ดออกจากสนาม) = ปิด
  useEffect(() => {
    if (ids.length === 0) onClose();
  }, [ids.length, onClose]);
  if (!rect || ids.length === 0) return null;
  const w = ids.length * 104 + 24;
  const cx = Math.min(Math.max(rect.left + rect.width / 2, w / 2 + 8), window.innerWidth - w / 2 - 8);
  const below = rect.top + rect.height / 2 < window.innerHeight / 2;
  const pos: React.CSSProperties = below ? { top: rect.bottom + 10 } : { bottom: window.innerHeight - rect.top + 10 };
  const { hover } = useGame.getState();
  return createPortal(
    <div
      ref={fanRef}
      data-advent-fan={hostId}
      className="fixed z-[65] -translate-x-1/2 rounded-xl border border-amber-300/70 bg-slate-950/92 px-3 pt-2 pb-3 shadow-[0_10px_30px_rgba(0,0,0,0.7),0_0_16px_rgba(251,191,36,0.35)]"
      style={{ left: cx, ...pos, animation: 'fx-fade-in 0.15s ease-out both' }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-amber-200">
        <span className="rounded bg-amber-300 px-1 text-[10px] font-black text-slate-950">ADVENT</span>
        {t('การ์ดใต้ {n} ใบ · 1 = ล่างสุด', { n: ids.length })}
      </div>
      <div className="flex gap-2">
        {ids.map((id, i) => (
          <button
            key={id}
            type="button"
            data-advent-source={id}
            className="relative h-[8.4rem] w-24 rounded-lg ring-1 ring-amber-300/40 transition hover:-translate-y-1 hover:ring-2 hover:ring-amber-300"
            data-hover={id} onMouseEnter={() => hover(id)}
            onMouseLeave={() => hover(null)}
            onClick={() => useGame.setState({ pinned: id, hovered: null })}
          >
            <CardFace def={db.get(cards[id]!.cardNo)} size="sm" foil={cards[id]!.foil} />
            <span className="absolute -top-1.5 -left-1.5 rounded-full bg-slate-950 px-1.5 text-[10px] font-black leading-4 text-amber-200 ring-1 ring-amber-300/70">{i + 1}</span>
          </button>
        ))}
      </div>
    </div>,
    portalRoot(),
  );
}

/** BS30 Advent (煌臨): จำนวนการ์ดต้นทางที่ซ้อนอยู่ใต้การ์ดนี้ · ชี้ค้าง = ชื่อการ์ด · แตะ = พัดการ์ดต้นทาง */
function AdventBadge({ cardId, flip, onToggle }: { cardId: string; flip?: boolean; onToggle: () => void }) {
  const names = useGame((s) => (s.state.cards[cardId]?.advented ?? []).map((id) => cardName(db.get(s.state.cards[id]!.cardNo))).join(' / '));
  if (!names) return null;
  const n = names.split(' / ').length;
  return (
    <div
      data-arrow-avoid
      className={`group/adv pointer-events-auto absolute top-1/2 -right-3 z-[4] flex -translate-y-1/2 cursor-pointer items-center gap-1 rounded-full border border-amber-300/90 bg-slate-950/90 py-0.5 pr-1.5 pl-1 leading-none text-amber-100 shadow-[0_0_8px_rgba(251,191,36,0.6)] transition hover:bg-amber-300 hover:text-slate-950 ${flip ? 'rotate-180' : ''}`}
      data-advent-badge={cardId}
      title={t('การ์ดที่ซ้อนอยู่ใต้การ์ดนี้ (Advent): {names} · แตะเพื่อดู', { names })}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
    >
      {/* ไอคอนการ์ดซ้อนกัน */}
      <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden>
        <rect x="7" y="2.5" width="9" height="12" rx="1.5" />
        <path d="M4 6v10.5A1.5 1.5 0 0 0 5.5 18H12" />
      </svg>
      <span className="text-[11px] font-black whitespace-nowrap">{t('ใต้ ×{n}', { n })}</span>
      <span className="hidden text-[11px] font-black whitespace-nowrap group-hover/adv:inline">· {t('ดู')}</span>
    </div>
  );
}

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { portalRoot } from '../portal';
import { createPortal } from 'react-dom';
import { activatableOptions, baseCost, blockForced, bpOf, cardLevel, currentBp, effectSummonTax, isSpiritLike, levelOf, minCores, onStageAbilities, opponentOf, PLAYERS, levelBoostSources, summonLevelCostBoost, summonMinCores, trashSummonRule, quickSummonExhaust, summonDestroyReduce, type GameState, type PlayerId } from '@bs/engine';
import { cardName, formatEvent, playerLabel } from '../format';
import {
  actingPlayer,
  isChoiceCandidate,
  kagemushaChoice,
  burstUseChoice,
  burstUsePicked,
  isMultiCardCandidate,
  allocOf,
  pickedOf,
  blockCandidates,
  controls,
  db,
  draftDepleting,
  EMPTY_MULTI,
  layoutRect,
  flashPlayer,
  isFxBlocking,
  isInlineChoice,
  multiNeedsHost,
  multiTax,
  responseOptions,
  simulateEvolve,
  useGame,
  viewPlayer,
  partnerTurn,
  lessonRunning,
} from '../store';
import { CardFace } from './CardFace';
import { playOptions } from './Board';
import { useHeld } from './useHeld';
import { ChainTracker, FAN_ZONE, fanZoneOf, RevealFan, type FanZone } from './Fx';
import { burstDeclineIndex, useQuickDecline } from './QuickDecline';
import { useLastInputTouch } from '../touch';
import { BTN, Modal } from './Modal';
import { usePrefs } from '../prefs';
import { panelStyle } from './PlayDialog';
import { TurnBadge } from './StepSelect';

/** ประเภทของสิ่งที่ผู้เล่นต้องทำ: สีเดียวกับกรอบของการ์ดที่ต้องคลิก ใช้เหมือนกันทั้งเกม */
type PromptTag = 'flash' | 'target' | 'block' | 'attack' | 'core' | 'option';
const TAGS: Record<PromptTag, { label: string; chip: string; ring: string; border: string; glow: string; icon: React.ReactNode }> = {
  flash: {
    label: 'FLASH',
    chip: 'bg-cyan-300 text-slate-950',
    ring: 'ring-2 ring-cyan-300',
    border: 'border-cyan-300',
    glow: 'rgba(103, 232, 249, 0.9)',
    icon: <path d="M13.5 2 4 13.5h6.5L9 22l11-12.5h-6.8L13.5 2Z" fill="currentColor" />,
  },
  target: {
    label: 'เลือก',
    chip: 'bg-fuchsia-400 text-slate-950',
    ring: 'ring-2 ring-fuchsia-400',
    border: 'border-fuchsia-400',
    glow: 'rgba(232, 121, 249, 0.85)',
    icon: (
      <g fill="none" stroke="currentColor" strokeWidth="2.6">
        <circle cx="12" cy="12" r="8" />
        <circle cx="12" cy="12" r="3" fill="currentColor" />
      </g>
    ),
  },
  block: {
    label: 'ป้องกัน',
    chip: 'bg-sky-400 text-slate-950',
    ring: 'ring-2 ring-sky-400',
    border: 'border-sky-400',
    glow: 'rgba(56, 189, 248, 0.85)',
    icon: <path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3Z" fill="currentColor" />,
  },
  attack: {
    label: 'โจมตี',
    chip: 'bg-amber-400 text-slate-950',
    ring: 'ring-2 ring-amber-400',
    border: 'border-amber-400',
    glow: 'rgba(251, 191, 36, 0.85)',
    icon: <path d="M20 2h2v2L10.5 15.5l2 2-1.5 1.5-2-2-3.5 3.5-2-2L7 15l-2-2 1.5-1.5 2 2L20 2Z" fill="currentColor" />,
  },
  core: {
    label: 'Core',
    chip: 'bg-emerald-400 text-slate-950',
    ring: 'ring-2 ring-emerald-400',
    border: 'border-emerald-400',
    glow: 'rgba(52, 211, 153, 0.85)',
    icon: <polygon points="12,2 21,7 21,17 12,22 3,17 3,7" fill="currentColor" />,
  },
  option: {
    label: 'ตัวเลือก',
    chip: 'bg-violet-400 text-slate-950',
    ring: 'ring-2 ring-violet-400',
    border: 'border-violet-400',
    glow: 'rgba(167, 139, 250, 0.85)',
    icon: (
      <g fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
        <path d="M9 9a3 3 0 1 1 4.2 2.8c-.8.4-1.2 1-1.2 1.9V15" />
        <circle cx="12" cy="19" r="0.6" fill="currentColor" />
      </g>
    ),
  },
};

function TagChip({ tag }: { tag: PromptTag }) {
  const t = TAGS[tag];
  return (
    <span className={`flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-xs font-black tracking-wider shadow ${t.chip}`}>
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" aria-hidden="true">
        {t.icon}
      </svg>
      {t.label}
    </span>
  );
}

/** เส้นคั่นแนวตั้งระหว่างปุ่มบนแถบกับป้ายเทิร์นกลางแถบ: เส้นแสงจางหัวท้าย + จุดกลาง */
function BarDivider() {
  return (
    <span aria-hidden className="relative flex h-7 w-px shrink-0 items-center justify-center bg-gradient-to-b from-transparent via-sky-300/70 to-transparent">
      <span className="absolute h-1.5 w-1.5 rotate-45 bg-sky-300 shadow-[0_0_6px_rgba(125,211,252,0.9)]" />
    </span>
  );
}

/** hint = ยังกดไม่ได้เพราะรอให้ทำอะไรก่อน: แสดงเป็นคำแนะนำแทนปุ่มทึบ (ปุ่มทึบดูเหมือนเสีย/กดไม่ได้ตลอด) */
type PromptAction = {
  key: string;
  label: string;
  onClick: () => void;
  kind: keyof typeof BTN;
  disabled: boolean;
  /** ปุ่มนี้กดได้ด้วยคลิกขวา / Space (QuickDecline) */
  shortcut?: true;
  hint?: string;
  /** ตัวเลือกที่พูดถึงการ์ดในมือ (เช่น Kagemusha): แสดงเป็นแผ่นมีภาพการ์ด */
  cardNo?: string;
  /** ตัวเลือกข้อความเดียวกันซ้ำ (การ์ดชื่อเดียวกันหลายใบ) รวมเป็นปุ่มเดียว */
  count?: number;
};

/** ตัวเลือกที่ "ไม่ทำ" (ไม่ใช้ / ไม่อัญเชิญ / ข้าม / ยกเลิก): ปุ่มสีเทาแยกไว้ท้าย ไม่ให้เด่นเท่าตัวเลือกที่ทำอะไรจริง */
const DECLINE = /^(ไม่|ข้าม|ยกเลิก)/;

/** การ์ดในมือของผู้เลือกที่ชื่ออยู่ในข้อความตัวเลือก (ชื่อยาวสุดก่อน: กันชื่อสั้นที่เป็นส่วนหนึ่งของชื่ออื่น) */
function cardInLabel(state: GameState, player: PlayerId, label: string): string | undefined {
  let best: { no: string; len: number } | undefined;
  // BS28 U Hand: ตัวเลือก "เปิด Burst ที่เซ็ทไว้: ชื่อ" = ภาพเบิร์สที่เซ็ท
  const burst = state.players[player].burst;
  for (const id of [...state.players[player].hand, ...(burst ? [burst] : [])]) {
    const no = state.cards[id]?.cardNo;
    if (!no) continue;
    const name = db.get(no).name;
    if (name.length >= 2 && label.includes(name) && (!best || name.length > best.len)) best = { no, len: name.length };
  }
  return best?.no;
}

/** การ์ดที่ตัวเลือกนั้นทำด้วยโดยตรง (ไม่ได้อยู่ในมือ): แยกเบรฟใบไหน (เบรฟเกินจำนวน) = ภาพเบรฟใบนั้น */
function optionCard(state: GameState, step: unknown, i: number): string | undefined {
  const first = (step as { do?: string; options?: { steps?: { do?: string; braveId?: string }[] }[] } | undefined)?.options?.[i]?.steps?.[0];
  if (first?.do === 'separateBraveId' && first.braveId) return state.cards[first.braveId]?.cardNo;
  return undefined;
}

/**
 * แถบกลางกระดาน: ที่เดียวของทุกการตัดสินใจ
 *  - แถบ: บรรทัดเดียวเสมอ = ใครต้องทำ · ป้ายประเภท (สี) · คำถามสั้น · ปุ่มไม่เกิน 2 + ปุ่มหลักของสเต็ป
 *  - แผงกางออกจากแถบ (ลอยทับ ไม่ดันกระดาน) ไปทางฝั่งของคนที่ต้องตัดสินใจ: คำถามเต็ม + การ์ดต้นเหตุ + ตัวเลือกเรียงแนวตั้ง
 *    กางเองเมื่อเป็นคำถามแบบตัวเลือก หรือมีปุ่มตั้งแต่ 3 ปุ่ม · ข้อความยาวจนถูกตัด = กดที่คำถามเพื่อกางอ่าน · กด "ซ่อน" เพื่อดูกระดาน
 * การตัดสินใจที่เกี่ยวกับการ์ดบนกระดาน (เลือกเป้าหมาย, ป้องกัน, Evolution, จ่ายคอสต์) ยังคลิกบนกระดานโดยตรง
 */
export function PromptBar() {
  const state = useGame((s) => s.state);
  const selectedCores = useGame((s) => s.selectedCores);
  const evolveCard = useGame((s) => s.evolveCard);
  const burstPick = useGame((s) => s.burstPick);
  const blocking = useGame((s) => isFxBlocking(s.fx));
  const truth = useGame((s) => s.truth);
  const bottom = useGame(viewPlayer);
  const multi = useGame((s) => s.multi);
  const attackConfirm = useGame((s) => s.attackConfirm);
  const alloc = useGame(allocOf);
  const picked = useGame(pickedOf);
  const { confirmAttack, confirmBlock } = useGame.getState();
  const blockConfirm = useGame((s) => s.blockConfirm);
  const adventPick = useGame((s) => s.adventPick);
  const adventTarget = useGame((s) => s.adventTarget);
  /** BS30 คราวน์-เครน: เลือกสปิริตของคู่แข่งที่จะเสื่อมสภาพบนกระดาน */
  const qxPick = useGame((s) => s.quickExhaustPick);
  const qxInfo = qxPick && qxPick.mode === 'exhaust' && state.cards[qxPick.cardId] ? quickSummonExhaust(state, db, state.cards[qxPick.cardId]!.owner, qxPick.cardId) : null;
  /** BS30 พิทาย่า: เลือกสปิริตของเราที่จะทำลายเพื่อลดคอสต์ */
  const sdrInfo = qxPick && qxPick.mode === 'destroy' && state.cards[qxPick.cardId] ? summonDestroyReduce(state, db, state.cards[qxPick.cardId]!.owner, qxPick.cardId) : null;
  // จังหวะเปลี่ยน (Flash จบ / การ์ดออกจากมือ / ไม่มีตัวให้เลือก) = ยกเลิกเอง
  const qxStale = !!qxPick && (qxPick.mode === 'destroy' ? !sdrInfo || !state.players[state.cards[qxPick.cardId]!.owner].hand.includes(qxPick.cardId) : !qxInfo || qxInfo.need === 0 || !flashPlayer(state));
  useEffect(() => {
    if (qxStale) useGame.getState().cancelQuickExhaust();
  }, [qxStale]);
  const { dispatch, clearCores, choose, confirmEvolve, closeEvolve, confirmCores, cancelCores, multiNext, multiBack, multiAsSpirit } = useGame.getState();
  const actor = actingPlayer(state);
  const { battle, choice } = state;

  let title: React.ReactNode = '';
  let detail: React.ReactNode = null;
  /** ต้องตัดสินใจ: แถบมีกรอบเรืองแสงสีของประเภท */
  let highlight = false;
  let tag: PromptTag | null = null;
  /** การ์ดต้นเหตุของคำถาม (แสดงในแผงกาง) */
  let source: string | null = null;
  const actions: PromptAction[] = [];
  /** ปุ่มหลักของ Phase (จบ Main / จบ Attack / Pass Flash): ปุ่มกลมใหญ่ที่ปลายขวาของเส้นกลางกระดาน */
  let phaseBtn: { label: string; sub: string; onClick: () => void; shortcut?: true } | null = null;
  /** คลิกขวา / Space = ตัวเลือกปฏิเสธของคำถามนี้ (ไม่เปิดเบิร์ส / PASS แฟลช / ไม่ใช้…) · ไม่ใช้กับการป้องกัน */
  let quick: (() => void) | null = null;
  const { setAutoDecline } = useGame.getState();
  const add = (key: string, label: string, onClick: () => void, kind: keyof typeof BTN = 'primary', disabled = false, hint?: string) =>
    actions.push({ key, label, onClick, kind, disabled, ...(hint ? { hint } : {}) });

  const online = useGame((s) => s.online);
  const mine = controls({ online }, actor);
  if (online && online.status !== 'playing') {
    title = 'รอคู่แข่งเข้าห้อง…';
    detail = `ส่งรหัสห้อง ${online.code} ให้เพื่อน`;
  } else if (state.winner && !blocking) {
    title = <span className="text-yellow-300">🏆 {playerLabel(state.winner)} ชนะ!</span>;
  } else if (blocking) {
    // แอนิเมชันเอฟเฟกต์กำลังเล่น: ยังไม่ให้ตัดสินใจ
    title = 'กำลังแสดงเอฟเฟกต์…';
    detail = 'คลิกกระดานเพื่อข้าม';
  } else if (state.awaitingDraw) {
    title = 'Draw Step';
    detail = mine ? 'กดการ์ดที่ลอยขึ้นมาเพื่อจั่ว' : partnerTurn(state, actor) ? 'รอเพื่อนร่วมทีมกดจั่ว (ทั้งทีมจั่วพร้อมกัน)…' : 'รอคู่แข่งจั่วการ์ด…';
  } else if (!mine && partnerTurn(state, actor)) {
    // 2VS2: ตาของเพื่อนร่วมทีม (เรากดพร้อม/ผ่าน/โหวตไปแล้ว หรือเป็นตัวเลือกของเอฟเฟกต์ของเพื่อน)
    title = `รอ${useGame.getState().teamNames?.[actor!] ?? 'เพื่อนร่วมทีม'}…`;
    detail = choice
      ? `เพื่อนกำลังเลือก: ${choice.prompt}`
      : battle?.flash
        ? 'คุณผ่าน Flash แล้ว · รอเพื่อนกดผ่าน'
        : battle?.step === 'declareBlock'
          ? 'คุณโหวตไม่ป้องกันแล้ว · รอเพื่อนตัดสินใจ (ป้องกันด้วยสปิริตของเพื่อน หรือโหวตไม่ป้องกัน)'
          : state.phase === 'main'
            ? 'คุณกดจบเมนสเต็ปแล้ว · รอเพื่อนเล่นให้เสร็จ'
            : 'คุณกดจบแอทแท็คสเต็ปแล้ว · รอเพื่อนโจมตีให้เสร็จ';
  } else if (!mine) {
    // ออนไลน์: ตาของคู่แข่ง
    title = `รอ${actor ? playerLabel(actor) : 'คู่แข่ง'}…`;
    detail = choice ? `กำลังเลือก: ${choice.prompt}` : battle?.flash ? 'Flash Timing ของคู่แข่ง' : battle?.step === 'declareBlock' ? 'คู่แข่งกำลังเลือกการป้องกัน' : 'ตาของคู่แข่ง';
  } else if (attackConfirm && state.phase === 'attack' && !battle) {
    // ยืนยันก่อนโจมตี (ปิดได้ในตั้งค่า > การเล่น)
    highlight = true;
    tag = 'attack';
    source = attackConfirm;
    title = `โจมตีด้วย ${cardName(state, attackConfirm)}?`;
    detail = `BP ${currentBp(state, db, attackConfirm).toLocaleString()} · กดปุ่ม "โจมตี" เพื่อยืนยัน · คลิกสปิริตตัวเดิมอีกครั้งเพื่อยกเลิก`;
    add('cancel', 'ยกเลิก', () => confirmAttack(false), 'secondary');
    // On Stage (BS07): ทางเลือกแทนการโจมตี
    for (const ab of onStageAbilities(state, db, state.cards[attackConfirm]!.owner, attackConfirm)) {
      add(`stage${ab.source}`, ab.keyword ? 'On Stage' : 'กลับใต้เด็คแทนโจมตี', () => {
        useGame.setState({ attackConfirm: null });
        dispatch({ type: 'onStage', player: state.cards[attackConfirm]!.owner, cardId: attackConfirm, source: ab.source });
      }, 'secondary');
    }
    add('attack', 'โจมตี', () => confirmAttack(true), 'primary');
  } else if (blockConfirm && battle?.step === 'declareBlock') {
    // ยืนยันก่อนป้องกัน (ตั้งค่าเดียวกับยืนยันโจมตี)
    highlight = true;
    tag = 'block';
    source = blockConfirm;
    title = `ป้องกันด้วย ${cardName(state, blockConfirm)}?`;
    detail = `BP ${currentBp(state, db, blockConfirm).toLocaleString()} · กดปุ่ม "ป้องกัน" เพื่อยืนยัน · คลิกสปิริตตัวเดิมอีกครั้งเพื่อยกเลิก`;
    add('cancel', 'ยกเลิก', () => confirmBlock(false), 'secondary');
    add('block', 'ป้องกัน', () => confirmBlock(true), 'primary');
  } else if (qxPick && sdrInfo) {
    // BS30 พิทาย่า: แตะสปิริตของเราที่เรืองแสงเพื่อเลือกทำลาย (แตะซ้ำ = เอาออก) แล้วกด "ต่อไป"
    highlight = true;
    tag = 'target';
    source = qxPick.cardId;
    title = `${cardName(state, qxPick.cardId)}: เลือกสปิริตของเราที่จะทำลายเพื่อลดคอสต์`;
    detail = `แตะสปิริตที่เรืองแสง (ไม่เกิน ${sdrInfo.max} ตัว · ตัวละคอสต์ −${sdrInfo.per} · ไม่ทำลายก็ได้) · เลือกแล้ว ${qxPick.picked.length} ตัว = คอสต์ −${qxPick.picked.length * sdrInfo.per}`;
    add('cancel', 'ยกเลิก', () => useGame.getState().cancelQuickExhaust(), 'secondary');
    add('ok', qxPick.picked.length > 0 ? `ต่อไป (ทำลาย ${qxPick.picked.length} ตัว)` : 'ต่อไป (ไม่ทำลาย)', () => useGame.getState().confirmPrePick(), 'primary');
    quick = () => useGame.getState().cancelQuickExhaust();
  } else if (qxPick && qxInfo && qxInfo.need > 0) {
    // BS30 คราวน์-เครน: แตะสปิริตของคู่แข่งที่เรืองแสง → เปิดแผงอัญเชิญ (คอสต์ลดแล้ว)
    highlight = true;
    tag = 'target';
    source = qxInfo.sources[0]!.cardId;
    title = `${cardName(state, qxInfo.sources[0]!.cardId)}: เลือกสปิริตของคู่แข่งที่จะเสื่อมสภาพ`;
    detail = `อัญเชิญ ${cardName(state, qxPick.cardId)} · แตะสปิริตของคู่แข่งที่เรืองแสง${qxInfo.need > 1 ? ` (${qxPick.picked.length}/${qxInfo.need} ตัว)` : ''} · คอสต์ที่อัญเชิญลดลงเท่าคอสต์ของตัวที่เลือก`;
    add('cancel', 'ยกเลิก', () => useGame.getState().cancelQuickExhaust(), 'secondary');
    quick = () => useGame.getState().cancelQuickExhaust();
  } else if (adventPick && state.cards[adventPick]) {
    // BS30 Advent: เลือกร่างต้นบนสนาม (ร่างต้นที่ตรงเงื่อนไขเรืองแสงทอง) → ปุ่ม ADVENT บนการ์ด / ในแถบนี้ = ยืนยัน
    highlight = true;
    tag = 'target';
    source = adventPick;
    title = `Advent: ${cardName(state, adventPick)}`;
    detail = adventTarget
      ? `ซ้อนบน ${cardName(state, adventTarget)} · กดปุ่ม "Advent" เพื่อยืนยัน · แตะร่างต้นตัวอื่นเพื่อเปลี่ยน`
      : 'แตะร่างต้นที่เรืองแสงสีทองบนสนาม เพื่อเลือกตัวที่จะซ้อน';
    add('cancel', 'ยกเลิก', () => useGame.getState().cancelAdvent(), 'secondary');
    if (adventTarget) add('advent', 'Advent', () => useGame.getState().confirmAdvent(), 'primary');
    quick = () => useGame.getState().cancelAdvent();
  } else if (evolveCard) {
    // [Evolution]: เลือก Core บนสปิริตอื่นของเรา
    const after = simulateEvolve(state, evolveCard, selectedCores);
    highlight = true;
    tag = 'core';
    source = evolveCard;
    title = `[Evolution] ${cardName(state, evolveCard)}`;
    detail = after
      ? `ย้าย Core ${selectedCores.length} ดวง → Lv${cardLevel(after, db, evolveCard)} · BP ${currentBp(after, db, evolveCard).toLocaleString()}`
      : 'คลิก Core บนสปิริตอื่นของเราที่จะย้ายมาวางบนสปิริตนี้';
    add('cancel', 'ยกเลิก', closeEvolve, 'secondary');
    add('ok', `ย้าย ${selectedCores.length} ดวง`, confirmEvolve, 'primary', !after);
  } else if (choice) {
    highlight = true;
    title = choice.prompt;
    // กติกา 16 ข้อ 3: คำถามปลด Seal มาจากกติกา ไม่ใช่เอฟเฟกต์ของการ์ด (การ์ดที่ Seal อาจออกจากสนามไปแล้ว) = ไม่แสดงการ์ดต้นเหตุ
    const unsealAsk = choice.kind === 'option' && choice.step.do === 'chooseOne' && choice.step.options.some((o) => o.steps.some((st) => st.do === 'unsealSwap'));
    source = unsealAsk ? null : choice.sourceId;
    const src = unsealAsk ? 'กติกา Seal · ดวงที่เสียจะเป็นโซลคอร์ (ปลด Seal) หรือคอร์ปกติก็ได้ · จำนวนไลฟ์ที่ลดเท่าเดิม' : `เอฟเฟกต์ของ ${cardName(state, choice.sourceId)}`;
    if (choice.kind === 'order') {
      tag = 'option';
      detail = `${playerLabel(choice.player)} · เอฟเฟกต์ ${choice.effects.length} อันเกิดพร้อมกัน แตะเรียงลำดับแล้วยืนยัน (หรือ "ตามลำดับที่แสดง")`;
    } else if (choice.kind === 'option' && burstUseChoice(state)) {
      // BS28 U Hand: เลือกแบบ Selected (ค่าเริ่มต้น = เบิร์สที่เซ็ท) · การ์ด U Hand ในมือเรืองแสง คลิกเพื่อสลับ
      const b = burstUseChoice(state)!;
      const picked = burstUsePicked({ state, burstPick });
      tag = 'option';
      if (picked) source = picked.cardId;
      title = picked ? `สั่งใช้เบิร์ส: ${cardName(state, picked.cardId)}${picked.fromHand ? ' (U Hand จากมือ)' : ' (ที่เซ็ทไว้)'}` : choice.prompt;
      // ข้อความเบิร์สของใบที่เลือก (ทำอะไรได้)
      const burstLine = picked ? (db.get(state.cards[picked.cardId]!.cardNo).effects as { timing?: string; text?: string }[]).find((e) => e.timing === 'burst')?.text : undefined;
      detail = mine
        ? `${burstLine ? `Burst: ${burstLine}\n` : ''}เลือกได้ 1 ใบ · คลิกการ์ดที่เรืองแสงในมือ (U Hand)${b.set ? ' หรือช่อง Burst' : ''} เพื่อสลับ · U Hand ใช้ได้เทิร์นละ 1 ครั้ง`
        : `${playerLabel(b.player)} กำลังเลือกว่าจะสั่งใช้เบิร์สไหม`;
      if (b.decline >= 0) {
        add('decline', choice.options[b.decline]!, () => choose(b.decline), 'secondary');
        actions[actions.length - 1]!.shortcut = true;
        quick = () => choose(b.decline);
      }
      if (picked) add('useBurst', 'สั่งใช้เบิร์ส', () => choose(picked.index), 'primary');
    } else if (choice.kind === 'option' && kagemushaChoice(state)) {
      // Kagemusha: เลือกจากการ์ดที่เรืองแสงในมือโดยตรง (ไม่เปิดแผงบังมือ) · แถบมีแค่ปุ่ม "ไม่ใช้"
      const k = kagemushaChoice(state)!;
      tag = 'target';
      title = 'Kagemusha: สปิริตของเรากำลังถูกเล็ง';
      detail = mine
        ? `คลิกการ์ด Kagemusha ที่เรืองแสงในมือเพื่ออัญเชิญ แล้วเอฟเฟกต์ต้องเล็งการ์ดใบนั้นแทน${k.target ? ` (ถูกเล็ง: ${cardName(state, k.target)})` : ''}`
        : `${playerLabel(k.player)} กำลังเลือกว่าจะใช้ Kagemusha ไหม`;
      if (k.decline >= 0) {
        add(`opt${k.decline}`, choice.options[k.decline]!, () => choose(k.decline), 'secondary');
        actions[actions.length - 1]!.shortcut = true;
        quick = () => choose(k.decline);
      }
    } else if (choice.kind === 'option') {
      tag = 'option';
      // BS28 U Hand: เบิร์สที่เซ็ทกับการ์ดในมือเข้าเงื่อนไขพร้อมกัน = บอกกติกาแทนชื่อการ์ดต้นเหตุ
      const uHandChoice = choice.prompt.startsWith('เงื่อนไขเบิร์สเกิดขึ้น');
      detail = uHandChoice ? 'เลือกเบิร์สที่เซ็ทไว้ หรือการ์ดในมือด้วย U Hand ได้อย่างใดอย่างหนึ่ง · U Hand ใช้ได้เทิร์นละ 1 ครั้ง' : src;
      // ข้อความเดียวกันซ้ำ (เช่น Kagemusha ชื่อเดียวกัน 3 ใบ) = ปุ่มเดียว + ×N · "ไม่ใช้/ข้าม" = ปุ่มเทาไว้ท้าย
      const byLabel = new Map<string, PromptAction>();
      const declines: PromptAction[] = [];
      choice.options.forEach((label, i) => {
        const same = byLabel.get(label);
        if (same) {
          same.count = (same.count ?? 1) + 1;
          return;
        }
        const decline = DECLINE.test(label.trim());
        const cardNo = decline ? undefined : (optionCard(state, choice.step, i) ?? cardInLabel(state, choice.player, label));
        const a: PromptAction = { key: `opt${i}`, label, onClick: () => choose(i), kind: decline ? 'secondary' : 'primary', disabled: false, ...(cardNo ? { cardNo } : {}) };
        byLabel.set(label, a);
        (decline ? declines : actions).push(a);
      });
      // ปฏิเสธเร็ว: ตัวเลือกปฏิเสธอันแรก (คำถามเปิดเบิร์ส = "ไม่เปิด")
      const bd = burstDeclineIndex(state);
      const first = bd >= 0 ? declines.find((d) => d.key === `opt${bd}`) : declines[0];
      if (first) {
        first.shortcut = true;
        quick = first.onClick;
      }
      actions.push(...declines);
      // จำการปฏิเสธเบิร์สใบนี้จนจบเทิร์น
      if (bd >= 0 && mine) {
        const burstId = state.players[choice.player].burst!;
        const who = choice.player;
        add('declineTurn', 'ไม่เปิด (ทั้งเทิร์นนี้)', () => {
          setAutoDecline('burst', { player: who, cardId: burstId, turn: state.turn });
          choose(bd);
        }, 'secondary');
      }
    } else if (choice.kind === 'payCost') {
      tag = 'core';
      // อัญเชิญด้วยเอฟเฟกต์ (จ่ายคอสต์): ขั้นที่ 1 จ่าย → ขั้นที่ 2 วาง Core กำหนด Lv
      const summonId = choice.step.do === 'payForSummon' ? choice.step.cardId : null;
      if (summonId) {
        source = summonId;
        title = `อัญเชิญ: จ่ายคอสต์ ${choice.cost}`;
      }
      detail = `${src} · คลิก Core ใน Reserve หรือบนการ์ดเพื่อจ่าย (เลือกแล้ว ${selectedCores.length}/${choice.cost})${summonId ? ' · ถัดไป: วาง Core กำหนด Lv' : ''}`;
      add('skip', 'ไม่จ่าย', () => choose(null), 'secondary');
      add(
        'pay',
        `จ่าย ${choice.cost}`,
        () => choose({ pay: selectedCores }),
        'primary',
        selectedCores.length !== choice.cost,
        selectedCores.length < choice.cost ? `เลือก Core อีก ${choice.cost - selectedCores.length} ดวง` : `เลือกเกิน ${selectedCores.length - choice.cost} ดวง`,
      );
    } else if (choice.kind === 'multiSummon') {
      // อัญเชิญหลายใบจากที่แสดง: เลือกการ์ดจากพัด → วาง Core ทีละใบบนกระดาน → ลงสนามพร้อมกัน
      const m = multi ?? EMPTY_MULTI;
      if (m.phase === 'pick') {
        tag = 'target';
        title = `เลือกการ์ดที่จะอัญเชิญไม่จ่ายคอสต์ (${m.picks.filter((id) => !choice.extra?.includes(id)).length}${choice.max !== null ? `/${choice.max}` : ''} ใบ${m.picks.some((id) => choice.extra?.includes(id)) ? ` + อัญเชิญเพิ่ม ${m.picks.filter((id) => choice.extra?.includes(id)).length}` : ''})`;
        detail = `${src} · คลิกการ์ดที่แสดงเพื่อเลือก/ยกเลิก · ลงสนามพร้อมกัน`;
        add('skip', 'ไม่อัญเชิญ', () => choose({ summons: [] }), 'secondary');
        add('next', 'ถัดไป: วาง Core', multiNext, 'primary', m.picks.length === 0, 'คลิกการ์ดที่จะอัญเชิญ');
      } else {
        const cur = m.picks[m.index]!;
        source = cur;
        const last = m.index + 1 >= m.picks.length;
        const step = `ใบที่ ${m.index + 1}/${m.picks.length}`;
        add('back', 'ย้อนกลับ', multiBack, 'secondary');
        if (multiNeedsHost(state, m)) {
          tag = 'target';
          title = `${cardName(state, cur)}: คลิกสปิริตที่จะรวมร่าง (${step})`;
          detail = `${src} · หรือกด "ลงเป็นสปิริต" เพื่อวาง Core เอง`;
          add('spirit', 'ลงเป็นสปิริต', multiAsSpirit, 'primary');
        } else {
          const tax = multiTax(state, cur);
          const min = summonMinCores(state, db, cur) + tax;
          tag = 'core';
          title = tax > 0 ? `อัญเชิญ: จ่ายเพิ่ม ${tax} + วาง Core (${step})` : `อัญเชิญ: วาง Core (${step})`;
          detail = tax > 0
            ? `${src} · เลือก ${selectedCores.length} ดวง: ${tax} ดวงแรกจ่ายคอสต์เพิ่ม (ลงแทรช) ที่เหลือวางบนการ์ด (ขั้นต่ำ ${min}) · ไม่อยากจ่าย = ย้อนกลับไปเอาการ์ดนี้ออก`
            : `${src} · เลือก ${selectedCores.length} ดวง (ขั้นต่ำ ${min}) · ปรับ Lv ได้ที่แผงมุมสนาม`;
          add('next', last ? `ลงสนาม ${m.picks.length} ใบ` : 'ถัดไป', multiNext, 'primary', selectedCores.length < min, `เลือก Core อีก ${min - selectedCores.length} ดวง`);
        }
      }
    } else if (choice.kind === 'placeCores') {
      tag = 'core';
      source = choice.cardId;
      title = 'อัญเชิญ: วาง Core กำหนด Lv';
      detail = `${src} · เลือก ${selectedCores.length} ดวง (ขั้นต่ำ ${choice.min}) · ปรับ Lv ได้ที่แผงมุมสนาม`;
      add('place', `วาง ${selectedCores.length} ดวง`, () => choose({ pay: selectedCores }), 'primary', selectedCores.length < choice.min, `เลือก Core อีก ${choice.min - selectedCores.length} ดวง`);
    } else if (choice.kind === 'arrange') {
      tag = 'target';
      detail = `${src} · คลิกการ์ดตามลำดับ แล้วกดยืนยัน`;
    } else if (choice.kind === 'multiCard') {
      // เลือกหลายใบทีเดียว: คลิกการ์ด = เลือก/ยกเลิก · ครบแล้วยืนยัน ผลเกิดกับทุกใบพร้อมกัน
      tag = 'target';
      if (choice.budget) {
        // ฟง-นีด: เลือกกี่ตัวก็ได้ ค่ารวมไม่เกินงบ แล้วยืนยันทีเดียว
        const sum = picked.reduce((n, id) => n + (choice.budget!.values[id] ?? 0), 0);
        detail = `${src} · คลิกการ์ดที่เรืองแสงสีชมพูเพื่อเลือก/ยกเลิก · ${choice.budget.label} รวม ${sum.toLocaleString()}/${choice.budget.max.toLocaleString()}`;
        add('reset', 'ล้าง', () => useGame.getState().clearPicks(), 'secondary', picked.length === 0);
        const need = (choice.budget.min ?? 0) - picked.length;
        add('ok', picked.length === 0 ? 'ไม่เลือก' : `ยืนยัน ${picked.length} ตัว`, () => choose({ cards: picked }), 'primary', sum > choice.budget.max || need > 0, need > 0 ? `เลือกอีก ${need} ตัว` : undefined);
      } else {
      detail = `${src} · คลิกการ์ดที่เรืองแสงสีชมพูเพื่อเลือก/ยกเลิก · เลือกแล้ว ${picked.length}/${choice.count}`;
      add('reset', 'ล้าง', () => useGame.getState().clearPicks(), 'secondary', picked.length === 0);
      add('ok', `ยืนยัน ${picked.length}/${choice.count}`, () => choose({ cards: picked }), 'primary', picked.length !== choice.count, `เลือกอีก ${choice.count - picked.length} ใบ`);
      }
    } else if (choice.kind === 'distribute') {
      // แบ่งคอร์ที่จะส่งออก: คลิกการ์ด = +1 เม็ด · ปุ่ม − บนการ์ด = ลด · ครบแล้วยืนยันทีเดียว
      tag = 'target';
      const sum = Object.values(alloc).reduce((a, b) => a + b, 0);
      // กองคอร์ (แทรช/รีเสิร์ฟ) ที่เลือกได้ด้วย: บอกให้ชัดว่าต้องคลิกที่ช่องนั้น (ผู้เล่นรายงาน 86.7.4: เลือกบนสนามครบแล้วไม่รู้ว่าเม็ดที่เหลือมาจากแทรช)
      const piles = [
        ...new Set(
          choice.candidates
            .filter((id) => id.startsWith('pile:'))
            .map((id) => {
              const [, kind, owner] = id.split(':');
              return `ช่อง${kind === 'trash' ? 'แทรช' : 'รีเสิร์ฟ'}${owner === choice.player ? 'ของเรา' : 'คู่แข่ง'}`;
            }),
        ),
      ];
      const pileHint = piles.length > 0 ? `คลิก${piles.join(' / ')}ได้` : '';
      detail = `${src} · คลิกการ์ด${pileHint ? `หรือ${piles.join(' / ')}` : ''}ที่เรืองแสงสีชมพู 1 ครั้ง = 1 เม็ด (กด − เพื่อลด) · เลือกแล้ว ${sum}/${choice.total}`;
      add('reset', 'ล้าง', () => useGame.getState().allocClear(), 'secondary', sum === 0);
      add('ok', `ยืนยัน ${sum}/${choice.total}`, () => choose({ alloc }), 'primary', sum !== choice.total, `เลือกอีก ${choice.total - sum} เม็ด${pileHint ? ` · ${pileHint}` : ''}`);
    } else if (isInlineChoice(state) && choice.kind === 'card') {
      tag = 'target';
      detail = `${src} · คลิกการ์ดที่เรืองแสงสีชมพู`;
      if (choice.optional) add('skip', choice.skipLabel ?? 'ไม่เลือก', () => choose(null), 'secondary');
    } else if (choice.kind === 'card') {
      tag = 'target';
      detail = choice.revealed ? `${src} · คลิกการ์ดที่เรืองแสงจากที่แสดง` : `${src} · เลือกในหน้าต่าง`;
    }
  } else if (battle?.flash) {
    const fp = battle.flash.priority;
    const o = responseOptions(state, fp);
    highlight = o.magic.length + o.evolve.length + o.quick.length + o.activate.length + o.trash.length > 0;
    tag = 'flash';
    source = battle.attackerId;
    title =
      battle.step === 'flashBeforeBlock'
        ? fp === state.turnPlayer
          ? 'ก่อนคู่แข่งประกาศป้องกัน ใช้การ์ดหรือเอฟเฟกต์ไหม?'
          : 'ถูกโจมตี! ใช้การ์ดหรือเอฟเฟกต์ไหม?'
        : 'ก่อนตัดสินการต่อสู้ ใช้การ์ดหรือเอฟเฟกต์ไหม?';
    const parts = [
      o.magic.length > 0 && `Magic [Flash] บนมือ ${o.magic.length} ใบ`,
      o.quick.length > 0 && `[Quick] บนมือ ${o.quick.length} ใบ`,
      o.evolve.length > 0 && `Evolution บนสนาม ${o.evolve.length} ตัว`,
      // ระบุชื่อการ์ด (เอฟเฟกต์ที่เบรฟให้ = ชื่อเบรฟ) + บอกวิธีใช้: เอฟเฟกต์ Flash บนสนามต้องกดใช้เอง ผู้เล่นมักนึกว่าทำงานเอง
      o.activate.length > 0 && `เอฟเฟกต์ Flash: ${flashFieldNames(state, fp, o.activate)} (แตะการ์ดนั้นเพื่อใช้)`,
      o.trash.length > 0 && `อัญเชิญจากแทรช ${o.trash.length} ใบ`,
    ].filter(Boolean);
    detail = parts.length > 0 ? `ใช้ได้: ${parts.join(' · ')} (การ์ดที่ใช้ได้มีกรอบสีฟ้า) · ไม่ใช้ = กด PASS` : 'ไม่มีการ์ดที่ใช้ได้';
    phaseBtn = { label: 'PASS', sub: 'ไม่ใช้', onClick: () => dispatch({ type: 'passFlash', player: fp }), shortcut: true };
    quick = phaseBtn.onClick;
    // จำ: PASS ให้เองจนจบแอทแท็คสเต็ปนี้
    if (mine && state.phase === 'attack') {
      add('passAll', 'ผ่านจนจบแอทแท็คสเต็ปนี้', () => {
        setAutoDecline('flash', { player: fp, turn: state.turn });
        dispatch({ type: 'passFlash', player: fp });
      }, 'secondary');
    }
  } else if (battle?.step === 'declareBlock') {
    const candidates = blockCandidates(state);
    highlight = true;
    tag = 'block';
    source = battle.attackerId;
    const lvSum = battle.blockers.reduce((n, id) => n + cardLevel(state, db, id), 0);
    title = battle.levelBlock
      ? battle.blockers.length > 0
        ? `ป้องกันเพิ่ม: Lv รวม ${lvSum}/${battle.levelBlock}`
        : `ถูกโจมตี! ต้องป้องกันด้วย Lv รวมตั้งแต่ ${battle.levelBlock}`
      : battle.blockers.length > 0
        ? 'ป้องกันตัวที่ 2 ด้วยสปิริตตัวไหน?'
        : 'ถูกโจมตี! จะป้องกันด้วยสปิริตตัวไหน?';
    detail = battle.levelBlock
      ? 'ใช้สปิริต/อัลติเมทกี่ตัวก็ได้ที่ Lv รวมถึงเกณฑ์ แล้วผู้โจมตีเลือกสู้ 1 ตัว · คลิกสปิริตที่มีกรอบสีฟ้า'
      : battle.consecutiveBlade
      ? '[Consecutive Blade] ต้องป้องกัน 2 ตัวถ้าทำได้ · คลิกสปิริตที่มีกรอบสีฟ้า'
      : battle.mustBlock
        ? '[True-Rage] ต้องป้องกันถ้าทำได้ · คลิกสปิริตที่มีกรอบสีฟ้า'
        : 'คลิกสปิริตที่มีกรอบสีฟ้าบนสนามเพื่อป้องกัน';
    // ไม่ป้องกัน = คลิกแผง Life ของฝ่ายป้องกัน (ไม่มีปุ่มแล้ว)
    if (!(blockForced(state, db) && candidates.length > 0) && !(battle.levelBlock && battle.blockers.length > 0)) {
      detail += battle.blockers.length > 0 ? ' · คลิกแผง Life = ไม่ป้องกันเพิ่ม' : ' · คลิกแผง Life = ไม่ป้องกัน (รับด้วย Life)';
    }
  } else if (truth && state.phase === 'main') {
    // กำลังจัด Core: ยังไม่สูญสลายจนกว่าจะยืนยัน
    const dying = draftDepleting(truth, state);
    highlight = true;
    tag = 'core';
    title = 'กำลังจัด Core';
    detail =
      dying.length > 0
        ? `ถ้ายืนยันตอนนี้ จะสูญสลาย: ${dying.map((id) => cardName(state, id)).join(', ')} · ย้าย Core กลับมาเพิ่มได้ก่อนยืนยัน`
        : 'ลากย้าย Core ได้อิสระ ยังไม่มีการ์ดสูญสลายจนกว่าจะกดยืนยัน (ทำ action อื่นต่อ = ยืนยันอัตโนมัติ)';
    if (selectedCores.length > 0) add('clear', 'ยกเลิกเลือก Core', clearCores, 'secondary');
    add('cancel', 'ยกเลิกการจัด', cancelCores, 'secondary');
    add('ok', dying.length > 0 ? `ยืนยัน (สูญสลาย ${dying.length})` : 'ยืนยันการจัด Core', confirmCores);
  } else if (state.phase === 'main') {
    title = 'Main Step';
    detail =
      selectedCores.length > 0
        ? `เลือก Core ไว้ ${selectedCores.length} ดวง: ลากไปวาง หรือคลิกการ์ด/Reserve ปลายทาง`
        : 'คลิกการ์ดบนมือเพื่อเล่น · ลาก Core ไปวางบนการ์ดหรือ Reserve (คลิก Core เพื่อเลือกหลายดวง)';
    if (selectedCores.length > 0) add('clear', 'ยกเลิกเลือก Core', clearCores, 'secondary');
  } else if (state.phase === 'attack') {
    tag = 'attack';
    title = 'Attack Step';
    detail = 'คลิกสปิริตที่มีกรอบสีเหลืองเพื่อโจมตี';
  }

  useQuickDecline(mine && !blocking ? quick : null);

  // ---- แผงกาง: ตัวเลือกแบบปุ่ม / ปุ่มเยอะ = กางเอง · ข้อความถูกตัด = กดที่คำถามเพื่อกาง
  const titleRef = useRef<HTMLSpanElement>(null);
  const detailRef = useRef<HTMLSpanElement>(null);
  const [truncated, setTruncated] = useState(false);
  const panelKey = `${tag}|${typeof title === 'string' ? title : ''}|${source}|${actions.map((a) => a.key).join(',')}`;
  // วัดว่าข้อความถูกตัดไหม เฉพาะตอนข้อความ / ชุดปุ่ม / ความกว้างจอเปลี่ยน และวัดหลังจอวาดเสร็จ (setTimeout)
  // เดิมวัดใน useLayoutEffect ทุกครั้งที่วาดใหม่: อ่าน scrollWidth ทันทีหลังแก้ DOM = บังคับคำนวณ layout ทั้งหน้า → กระตุกระหว่างแอนิเมชัน
  // (textContent อ่านได้โดยไม่บังคับ layout · หลังวาดเสร็จ layout คำนวณไว้แล้ว อ่านได้แทบฟรี)
  const measuredKey = useRef('');
  useEffect(() => {
    const key = `${titleRef.current?.textContent ?? ''}${detailRef.current?.textContent ?? ''}${panelKey}${window.innerWidth}`;
    if (key === measuredKey.current) return;
    const t = setTimeout(() => {
      measuredKey.current = key;
      const cut = (el: HTMLElement | null) => !!el && el.scrollWidth > el.clientWidth + 1;
      setTruncated(cut(titleRef.current) || cut(detailRef.current));
    }, 0);
    return () => clearTimeout(t);
  });
  const actionsInPanel = mine && (tag === 'option' || actions.length >= 3) && actions.length > 0;
  const [hiddenKey, setHiddenKey] = useState<string | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const canExpand = mine && !blocking && (actionsInPanel || truncated);
  const panelOpen = canExpand && (actionsInPanel ? hiddenKey !== panelKey : openKey === panelKey);
  const togglePanel = () => {
    if (!canExpand) return;
    if (panelOpen) {
      setHiddenKey(panelKey);
      setOpenKey(null);
    } else {
      setHiddenKey(null);
      setOpenKey(panelKey);
    }
  };
  // ทิศที่กาง: ห้ามทับการ์ดที่ต้องคลิก
  //  ตัวเลือกแบบปุ่ม (ไม่ต้องคลิกกระดาน) / เลือกเป้าหมายที่อยู่ฝั่งคู่แข่งทั้งหมด = กางไปฝั่งคนตัดสินใจ (ใกล้มือ)
  //  อย่างอื่น (ป้องกัน, Flash, จ่าย/วาง Core, เป้าหมายฝั่งเรา) = การ์ดที่ต้องคลิกอยู่ฝั่งเรา จึงกางไปฝั่งคู่แข่ง
  const targetsAllOpp =
    tag === 'target' && choice?.kind === 'card' && choice.candidates.every((id) => state.cards[id] && state.cards[id]!.owner !== actor);
  const towardActor = tag === 'option' || targetsAllOpp;
  const actorBelow = actor ? actor === bottom : true;
  const dropDown = towardActor ? actorBelow : !actorBelow;
  const t = tag ? TAGS[tag] : null;

  /** แถบ: ปุ่มรอง (เทา) อยู่ซ้ายป้ายเทิร์น · ปุ่มหลัก/คำแนะนำอยู่ขวาป้ายเทิร์น */
  const sideActions = actions.filter((a) => a.kind !== 'primary');
  const mainActions = actions.filter((a) => a.kind === 'primary');
  const renderBtn = (a: PromptAction, wide = false) =>
    a.disabled && a.hint ? (
      // รอให้ทำอะไรก่อน: บอกสิ่งที่ต้องทำ (กรอบประ สว่าง) แทนปุ่มทึบ
      <span
        key={a.key}
        title={`${a.label} · ${a.hint}`}
        className={`inline-flex items-center rounded-lg border-2 border-dashed border-yellow-300/80 bg-yellow-300/10 px-3 py-1.5 text-sm font-bold text-yellow-200 ${wide ? 'w-full' : 'max-w-full min-w-0 truncate'}`}
        style={{ animation: 'fx-hint-pulse 1.6s ease-in-out infinite' }}
      >
        {a.hint}
      </span>
    ) : (
      <button
        key={a.key}
        type="button"
        data-tutorial={`prompt-${a.key}`}
        title={a.label}
        className={`${BTN[a.kind]} ${wide ? 'w-full text-left whitespace-normal' : 'max-w-full min-w-0 truncate'}`}
        onClick={a.onClick}
        disabled={a.disabled}
      >
        {a.label}
        {a.shortcut && <ShortcutTag />}
      </button>
    );

  const fighter = (id: string) => <Fighter key={id} id={id} />;
  const lifePerBlocker = battle ? battle.lifeOnBlockerDestroyed + (battle.consecutiveBlade ? battle.lifeOnBlockerDestroyedByBlade : 0) : 0;
  const sourceDef = source && state.cards[source] ? db.get(state.cards[source]!.cardNo) : null;

  return (
    <div className="relative">
      {/* แถบบางบรรทัดเดียวบนเส้นกลางกระดาน */}
      <div
        className={`hud-panel flex flex-col gap-1 rounded-xl py-1 pr-1.5 pl-3 ${highlight && t ? t.ring : ''}`}
        style={highlight && t ? ({ animation: 'fx-tag-glow 1.8s ease-in-out infinite', '--tag-glow': t.glow } as React.CSSProperties) : undefined}
      >
        {battle && (
          <div className="flex items-center gap-2.5 text-xs whitespace-nowrap">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <span className="shrink-0 rounded bg-rose-600 px-2 text-[10px] font-black tracking-wide">BATTLE</span>
              {fighter(battle.attackerId)}
              <span className="shrink-0 text-slate-500">vs</span>
              {battle.blockers.length === 0 ? <span className="min-w-0 truncate text-slate-500">ยังไม่มีผู้ป้องกัน</span> : battle.blockers.map(fighter)}
            </div>
            <div className="w-[76px] shrink-0" />
            <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
              {battle.consecutiveBlade && <span className="shrink-0 rounded bg-orange-600 px-1.5 font-bold">Consecutive Blade</span>}
              {battle.mustBlock && !battle.consecutiveBlade && <span className="shrink-0 rounded bg-orange-600 px-1.5 font-bold">True-Rage</span>}
              {battle.endAttackStepAfter && <span title="จบ Attack Step หลังการต่อสู้นี้" className="min-w-0 truncate rounded bg-slate-600 px-1.5">จบ Attack Step หลังการต่อสู้นี้</span>}
              {lifePerBlocker > 0 && <span title={`ผู้ป้องกันถูกทำลาย → ไลฟ์ −${lifePerBlocker}/ตัว`} className="min-w-0 truncate rounded bg-slate-600 px-1.5">ผู้ป้องกันถูกทำลาย → ไลฟ์ −{lifePerBlocker}/ตัว</span>}
            </div>
          </div>
        )}
        {/* ซ้าย: ใคร/ทำอะไร · กลาง: ป้ายเทิร์น (เว้นช่องไว้) · ขวา: ปุ่ม */}
        <div className="relative flex min-h-8 items-center gap-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            {actor && <span className="player-tag-active shrink-0 rounded-md px-2 py-0.5 text-xs font-black">ตาของ {playerLabel(actor)}</span>}
            <ChainTracker side="self" />
            {tag && mine && <TagChip tag={tag} />}
            {/* คำถาม: ข้อความยาวจนถูกตัด = ทั้งกล่องเป็นปุ่มกาง/ซ่อน (กรอบครอบทั้งข้อความ + ลูกศรท้ายกล่อง) */}
            <div
              role={canExpand ? 'button' : undefined}
              tabIndex={canExpand ? 0 : undefined}
              className={`flex min-w-0 flex-1 items-center gap-2 ${
                canExpand ? `-my-0.5 cursor-pointer rounded-md py-0.5 pr-1 pl-2 ring-1 ring-white/25 transition hover:bg-white/10 ${panelOpen ? 'bg-white/5' : ''}` : ''
              }`}
              title={
                canExpand
                  ? panelOpen
                    ? 'กดเพื่อซ่อน (ดูกระดาน)'
                    : 'กดเพื่ออ่านทั้งหมด'
                  : [typeof title === 'string' ? title : '', typeof detail === 'string' ? detail : ''].filter(Boolean).join(' · ') || undefined
              }
              onClick={togglePanel}
              onKeyDown={canExpand ? (e) => (e.key === 'Enter' || e.key === ' ') && togglePanel() : undefined}
            >
              <span className="flex min-w-0 flex-1 items-baseline gap-2">
                <span ref={titleRef} className="min-w-0 truncate text-sm font-black tracking-wide text-white [text-shadow:0_1px_0_#000,0_0_12px_rgba(56,189,248,0.35)]">
                  {title}
                </span>
                {detail && (
                  <span ref={detailRef} className={`min-w-0 flex-1 truncate text-xs ${highlight ? 'font-semibold text-slate-200' : 'text-slate-400'}`}>
                    {detail}
                  </span>
                )}
              </span>
              {canExpand && (
                <span className={`shrink-0 rounded px-1.5 text-xs font-bold ${panelOpen ? 'text-slate-300' : 'text-white'}`}>
                  {panelOpen ? 'ซ่อน ' : actionsInPanel ? `ตัวเลือก ${actions.length} ` : ''}
                  {panelOpen === dropDown ? '▴' : '▾'}
                </span>
              )}
            </div>
            {/* ปุ่มรอง (ไม่ใช้ / ยกเลิก / ย้อนกลับ) ชิดป้ายเทิร์นด้านซ้าย */}
            {!actionsInPanel && sideActions.length > 0 && <div className="btn-row flex shrink-0 gap-1.5">{sideActions.map((a) => renderBtn(a))}</div>}
          </div>
          {/* ช่องของป้ายเทิร์น (ป้ายวางทับกึ่งกลาง): เส้นคั่นที่ขอบซ้าย/ขวาของช่อง ระยะเท่ากันทั้งสองข้าง */}
          {/* กว้าง 106 + px 6: ปุ่ม→เส้น = เส้น→ป้าย = 16px (ป้ายตาเรา 60px) */}
          <div className="flex w-[106px] shrink-0 items-center justify-between px-1.5">
            {!actionsInPanel && sideActions.length > 0 ? <BarDivider /> : <span />}
            {!actionsInPanel && mainActions.length > 0 ? <BarDivider /> : <span />}
          </div>
          {/* ปุ่มหลักชิดป้ายเทิร์นด้านขวา (สายตาอยู่กลางจอ) · Chain ของคู่แข่ง / ปุ่มจบสเต็ปอยู่ขวาสุด */}
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            {!actionsInPanel && mainActions.length > 0 && <div className="btn-row flex min-w-0 gap-1.5">{mainActions.map((a) => renderBtn(a))}</div>}
            <span className="flex-1" />
            <ChainTracker side="opp" />
            <AutoPill />
            <PhaseButton btn={phaseBtn} />
          </div>
          <TurnBadge />
        </div>
      </div>

      {/* แผงกาง: ลอยทับกระดาน ไปทางฝั่งของคนที่ต้องตัดสินใจ */}
      {panelOpen && (
        <div
          className={`absolute left-1/2 z-40 w-[min(600px,92%)] -translate-x-1/2 rounded-xl border-2 bg-slate-950/95 p-3 shadow-[0_12px_40px_rgba(0,0,0,0.7)] ${
            t ? t.border : 'border-slate-500'
          } ${dropDown ? 'top-full mt-1.5' : 'bottom-full mb-1.5'}`}
          style={{ animation: 'fx-chain-pop 0.2s ease-out both' }}
        >
          <div className="flex gap-3">
            {sourceDef && (
              <div className="h-28 w-20 shrink-0">
                <CardFace def={sourceDef} size="xs" />
              </div>
            )}
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex items-center gap-2">
                {tag && <TagChip tag={tag} />}
                <span className="min-w-0 truncate text-xs text-slate-400">
                  {actor ? `ตาของ ${playerLabel(actor)}` : ''}
                  {sourceDef ? ` · ${sourceDef.name}` : ''}
                </span>
                <button type="button" onClick={togglePanel} className="ml-auto shrink-0 rounded px-2 py-0.5 text-xs text-slate-400 ring-1 ring-white/15 hover:bg-white/10 hover:text-white">
                  ซ่อน {dropDown ? '▴' : '▾'}
                </button>
              </div>
              <div className="text-base leading-snug font-black text-white">{title}</div>
              {detail && <div className="text-xs leading-relaxed whitespace-pre-line text-slate-300">{detail}</div>}
            </div>
          </div>
          {actionsInPanel && <OptionList actions={actions} renderBtn={renderBtn} />}
        </div>
      )}
    </div>
  );
}

/**
 * ตัวเลือกในแผงกาง: ตัวเลือกที่ทำอะไรจริง (ทอง) อยู่บน · ตัวเลือกที่พูดถึงการ์ดในมือ = แผ่นมีภาพการ์ดเรียงเป็นตาราง
 * "ไม่ใช้ / ข้าม" (เทา) แยกไว้มุมขวาล่าง · ไม่มีปุ่มเต้น (เดิมปุ่มสุดท้ายเต้น = "ไม่ใช้" ดูเหมือนตัวเลือกที่แนะนำ)
 */
function OptionList({ actions, renderBtn }: { actions: PromptAction[]; renderBtn: (a: PromptAction, wide?: boolean) => React.ReactNode }) {
  const main = actions.filter((a) => a.kind === 'primary');
  const rest = actions.filter((a) => a.kind !== 'primary');
  const tiles = main.filter((a) => a.cardNo);
  const plain = main.filter((a) => !a.cardNo);
  // ตัวเลือกที่มีภาพการ์ดหลายแผ่น (U Hand หลายใบ ฯลฯ): แผ่นเล็กลง 4 คอลัมน์ + เลื่อนดูได้ในกรอบ ไม่ให้แผงยาวลงไปชนพัดมือ
  const compact = tiles.length > 4;
  return (
    <div className="mt-3 flex flex-col gap-2">
      {/* หลายแผ่น: ปุ่ม "ไม่..." ไว้ด้านบน (แผงสูง = ด้านล่างอาจโดนพัดมือบัง) */}
      {compact && rest.length > 0 && <div className="flex flex-wrap justify-end gap-1.5">{rest.map((a) => renderBtn(a))}</div>}
      {tiles.length > 0 && (
        <div
          className={`grid gap-2 ${compact ? 'max-h-[7.8rem] grid-cols-4 overflow-y-auto pr-1' : tiles.length === 1 ? 'grid-cols-1' : tiles.length === 2 || tiles.length === 4 ? 'grid-cols-2' : 'grid-cols-3'}`}
        >
          {tiles.map((a) => (
            <button
              key={a.key}
              type="button"
              data-tutorial={`prompt-${a.key}`}
              title={a.label}
              onClick={a.onClick}
              disabled={a.disabled}
              className="group relative flex items-center gap-2 rounded-lg border-2 border-yellow-300/70 bg-gradient-to-b from-yellow-300/15 to-amber-600/10 p-1.5 text-left transition hover:border-yellow-200 hover:from-yellow-300/30 disabled:opacity-40"
            >
              <div className={`relative shrink-0 ${compact ? 'h-[3rem] w-[2.15rem]' : 'h-[4.2rem] w-12'}`}>
                <CardFace def={db.get(a.cardNo!)} size="xs" />
              </div>
              <span className={`min-w-0 leading-snug font-bold text-yellow-50 ${compact ? 'line-clamp-3 text-[10px]' : 'text-xs'}`}>{a.label.replace(/^Kagemusha:s*/, '')}</span>
              {(a.count ?? 1) > 1 && (
                <span className="absolute -top-2 -right-2 rounded-full bg-yellow-300 px-1.5 text-[11px] leading-5 font-black text-slate-900 shadow">×{a.count}</span>
              )}
            </button>
          ))}
        </div>
      )}
      {plain.length > 0 && (
        <div className="flex flex-col gap-1.5">
          {plain.map((a) => (
            <div key={a.key} className="relative">
              {renderBtn(a, true)}
              {(a.count ?? 1) > 1 && <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded-full bg-slate-900/80 px-1.5 text-[11px] font-black text-yellow-200">×{a.count}</span>}
            </div>
          ))}
        </div>
      )}
      {!compact && rest.length > 0 && <div className="flex flex-wrap justify-end gap-1.5">{rest.map((a) => renderBtn(a))}</div>}
    </div>
  );
}

/** สายฟ้า (SVG: อีโมจิเป็นกล่องว่างบน Windows 7) */
function Bolt({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M13.5 2 4 13.5h6.5L9 22l11-12.5h-6.8L13.5 2Z" />
    </svg>
  );
}

/** ชื่อการ์ดที่มีเอฟเฟกต์ Flash บนสนามใช้ได้ตอนนี้ (เอฟเฟกต์ที่เบรฟให้ผู้รวมร่าง = "ร่าง (เบรฟ)") */
function flashFieldNames(state: GameState, player: PlayerId, ids: string[]): string {
  return ids
    .map((id) => {
      const froms = [...new Set(activatableOptions(state, db, player, id).map((x) => x.from))];
      const host = cardName(state, id);
      const others = froms.filter((f) => f !== id).map((f) => cardName(state, f));
      return others.length > 0 ? `${host} (${others.join(', ')})` : host;
    })
    .join(', ');
}

/**
 * ป้าย "FLASH TIMING" กลางจอชั่วครู่ เมื่อสิทธิ์ใช้ Flash มาถึงผู้เล่นที่มีการ์ดใช้ได้ (ไม่บังการคลิก)
 * แสดงครั้งเดียวต่อช่วง (สเต็ปของการต่อสู้ + ผู้ถือสิทธิ์) ถึงจะสลับสิทธิ์ไปมาก็ไม่ขึ้นซ้ำ
 */
export function FlashCue() {
  const cue = useGame((s) => {
    const fp = flashPlayer(s.state);
    const b = s.state.battle;
    if (!fp || !b || isFxBlocking(s.fx) || !controls(s, fp)) return null;
    const o = responseOptions(s.state, fp);
    const n = o.magic.length + o.evolve.length + o.quick.length + o.activate.length + o.trash.length;
    if (n === 0) return null;
    // ชื่อการ์ดที่มีเอฟเฟกต์ Flash บนสนาม (ใส่ท้ายสุด ไม่อยู่ใน key ของช่วง)
    const names = o.activate.length > 0 ? flashFieldNames(s.state, fp, o.activate).split('|').join(' ') : '';
    return `${s.state.turn}|${b.attackerId}|${b.step}|${b.blockers.join(',')}|${fp}|${n}|${names}`;
  });
  const [shown, setShown] = useState<string | null>(null);
  const seen = useRef(new Set<string>());
  useEffect(() => {
    if (!cue) return;
    const key = cue.split('|').slice(0, 5).join('|');
    if (seen.current.has(key)) return;
    seen.current.add(key);
    setShown(cue);
    const t = setTimeout(() => setShown((c) => (c === cue ? null : c)), 1700);
    return () => clearTimeout(t);
  }, [cue]);
  if (!shown) return null;
  // ช่วงนั้นจบแล้ว (ผ่าน/ประกาศป้องกัน/มีแอนิเมชันเล่นต่อ): เก็บป้ายทันที ไม่ให้ค้างทับแอนิเมชันถัดไป
  const key = (c: string) => c.split('|').slice(0, 5).join('|');
  if (!cue || key(cue) !== key(shown)) return null;
  const [, , step, , fp, n, names] = shown.split('|');
  return (
    <div
      key={shown}
      className="pointer-events-none fixed top-1/2 left-1/2 z-[70] flex flex-col items-center gap-1 rounded-2xl border-2 border-cyan-300 bg-slate-950/85 px-10 py-4 text-center shadow-[0_0_60px_rgba(103,232,249,0.55)]"
      style={{ animation: 'flash-cue 1.7s ease-out both' }}
    >
      <div className="flex items-center gap-2 text-4xl font-black tracking-[0.2em] text-cyan-200 [text-shadow:0_0_18px_rgba(103,232,249,0.9)]">
        <Bolt className="h-9 w-9" />
        FLASH TIMING
      </div>
      <div className="text-sm font-semibold text-white">
        {playerLabel(fp as PlayerId)} {step === 'flashBeforeBlock' ? 'ก่อนประกาศป้องกัน' : 'ก่อนตัดสินการต่อสู้'} · มีการ์ด/เอฟเฟกต์ที่ใช้ได้ {n} อย่าง
      </div>
      {names && <div className="text-xs font-bold text-cyan-200">เอฟเฟกต์ Flash: {names} · แตะการ์ดนั้นเพื่อใช้</div>}
      <div className="text-xs text-cyan-100">การ์ดที่ใช้ได้มีกรอบสีฟ้า · ไม่ใช้ = กด PASS</div>
    </div>
  );
}

/** ปุ่มจบ Step / Pass ทรงแคปซูล อยู่ปลายขวาในแถบกลาง (ไม่ทับช่องบนกระดาน) — ไม่มีอะไรให้กดก็ไม่แสดง */
/** ป้ายเล็กบนปุ่มที่กดด้วยคลิกขวา / Space ได้ (ซ่อนบนจอสัมผัส: ไม่มีคลิกขวา) */
function ShortcutTag() {
  const touch = useLastInputTouch();
  if (touch) return null;
  return (
    <span title="คลิกขวาที่ไหนก็ได้ หรือกด Space" className="ml-1.5 rounded bg-slate-950/60 px-1 py-px align-middle text-[9px] font-bold text-slate-300 ring-1 ring-white/20">
      คลิกขวา
    </span>
  );
}

/** มือมุมขวาล่าง: ปุ่ม AUTO ย้ายจากมุมขวาล่างมาอยู่ข้างปุ่ม PASS (2VS2 / บทเรียน = ปุ่มมุมเดิม) */
function AutoPill() {
  const dock = usePrefs((p) => p.handDock);
  const online = useGame((s) => s.online);
  const autoPass = useGame((s) => s.autoPass);
  const team = useGame((s) => !!s.state.players[viewPlayer(s)].partner);
  if (!dock || team || lessonRunning()) return null;
  const auto = !!online || autoPass;
  return (
    <button
      type="button"
      disabled={!!online}
      onClick={() => useGame.getState().toggleAutoPass()}
      className={`h-7 shrink-0 rounded-full border-2 px-2.5 text-[11px] font-black transition disabled:cursor-default ${auto ? 'border-sky-300 bg-sky-900/60 text-sky-100' : 'border-slate-600 bg-slate-900/70 text-slate-500 hover:text-slate-300'}`}
      title={online ? 'Auto Pass (ออนไลน์เปิดตลอด)' : 'Auto Pass: Pass/ไม่ป้องกันให้เองเมื่อไม่มีอะไรใช้ได้'}
    >
      AUTO
    </button>
  );
}

function PhaseButton({ btn }: { btn: { label: string; sub: string; onClick: () => void; shortcut?: true } | null }) {
  if (!btn) return null;
  return (
    <button
      type="button"
      data-tutorial="phase-btn"
      onClick={btn.onClick}
      className="flex h-8 shrink-0 items-center gap-2 rounded-full border border-amber-200/80 bg-gradient-to-b from-amber-300 via-amber-500 to-orange-600 pr-4 pl-1.5 font-black text-slate-950 shadow-[0_0_14px_rgba(251,191,36,0.45),inset_0_1px_0_rgba(255,255,255,0.5)] transition hover:brightness-110 active:scale-95"
      style={{ animation: 'phase-btn-pulse 2s ease-in-out infinite' }}
    >
      <span className="rounded-full bg-slate-950/85 px-2 py-0.5 text-[10px] leading-none tracking-wider text-amber-200">{btn.label}</span>
      <span className="text-sm leading-none">{btn.sub}</span>
      <span className="text-xs leading-none">▶</span>
      {btn.shortcut && <ShortcutTag />}
    </button>
  );
}

/** Magic [Flash] บนมือของผู้เล่นนี้ที่ใช้ได้ตอนนี้ (ให้การ์ดเรืองแสง) */
export function useFlashUsable(cardId: string): boolean {
  return useGame((s) => {
    const fp = flashPlayer(s.state);
    if (!fp) return false;
    const o = responseOptions(s.state, fp);
    return o.magic.includes(cardId) || o.quick.includes(cardId) || o.activate.includes(cardId);
  });
}

/** สีและไอคอนของบรรทัด Log ตามเนื้อหา */
export function ErrorToast() {
  const error = useGame((s) => s.error);
  const clearError = useGame((s) => s.clearError);
  if (!error) return null;
  return (
    <div className="fixed bottom-6 left-[calc((var(--app-w,100vw)-var(--sidebar))/2)] z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg bg-rose-700 px-4 py-2.5 text-sm shadow-xl">
      <span>⚠ {error}</span>
      <button type="button" onClick={clearError} className="text-rose-200 hover:text-white">
        ✕
      </button>
    </div>
  );
}

/** การ์ดในรายการเลือก: ชี้เพื่อดูรายละเอียดในแผงด้านขวา */
/** กรอบกลุ่มตามโซนในแผงเลือกการ์ด (สีเดียวกับป้ายโซน FAN_ZONE) */
const PICK_ZONE_FRAME: Record<FanZone, string> = {
  hand: 'border-sky-400/60',
  outside: 'border-cyan-300/60',
  trash: 'border-rose-400/60',
  deck: 'border-slate-300/50',
  field: 'border-emerald-400/60',
  burst: 'border-amber-400/60',
};

function PickCard({ cardId, disabled, onPick, note }: { cardId: string; disabled?: boolean; onPick?: () => void; note?: React.ReactNode }) {
  const state = useGame((s) => s.state);
  const hover = useGame((s) => s.hover);
  const c = state.cards[cardId]!;
  return (
    // ไม่ใช้ disabled: ปุ่มที่ disabled ไม่ส่ง mouse event ทำให้ชี้ดูรายละเอียดการ์ดไม่ได้ (เช่นการ์ดใน Trash)
    <button
      type="button"
      aria-disabled={disabled || !onPick}
      data-pick-card={cardId}
      // เลือกไม่ได้ (เช่นดูการ์ดใน Trash): คลิก = ปักรายละเอียดการ์ดไว้
      onClick={() => (!disabled && onPick ? onPick() : useGame.setState({ pinned: cardId }))}
      onMouseEnter={() => hover(cardId)}
      onMouseLeave={() => hover(null)}
      className={`flex flex-col items-center gap-1 rounded-lg p-1.5 transition ${onPick && !disabled ? 'hover:bg-yellow-300/20' : 'cursor-default'} ${disabled ? 'opacity-35' : ''}`}
    >
      <div className="h-44 w-32">
        <CardFace def={db.get(c.cardNo)} />
      </div>
      {note && <span className="text-xs text-slate-300">{note}</span>}
    </button>
  );
}

/** เลือกหลายใบจากแทรชทีเดียว (choice multiCard): คลิกสลับเลือก · ยืนยันที่แถบคำสั่ง (เหมือนเลือกหลายตัวบนสนาม) */
function MultiTrashFan({ owner }: { owner: PlayerId }) {
  const choice = useGame((s) => s.state.choice);
  const picked = useGame(pickedOf);
  if (choice?.kind !== 'multiCard') return null;
  return (
    <RevealFan
      owner={choice.player}
      cardIds={choice.candidates}
      candidates={choice.candidates}
      chosenIds={picked}
      chosenLabel="เลือกแล้ว ✓"
      onPick={(id) => useGame.getState().togglePick(id)}
      title={`${choice.prompt} · จากแทรช${owner === choice.player ? '' : `ของ${playerLabel(owner)}`} · เลือกแล้ว ${picked.length} ใบ`}
    />
  );
}

/** หัวพัดการ์ดที่แสดง (ต่อท้ายด้วยข้อความเลือก): ปกติ = "แสดงการ์ดจากเด็ค" · BS30 การ์ด Advent ต้นทาง (ใต้การ์ดบนสนาม) = ข้อความเลือกบอกอยู่แล้ว */
function revealFrom(player: PlayerId, step: string): string {
  return step === 'discardAdventSource' ? 'ใต้การ์ดบนสนาม · ' : `${playerLabel(player)} แสดงการ์ดจากเด็ค · `;
}

/** หน้าต่างเลือกการ์ดที่ไม่ได้อยู่บนกระดาน (การ์ดที่เปิดจากเด็ค / ใน Trash) */
export function ChoiceDialog() {
  const state = useGame((s) => s.state);
  const choose = useGame((s) => s.choose);
  const blocking = useGame((s) => isFxBlocking(s.fx));
  const choice = state.choice;
  const mine = useGame((s) => controls(s, s.state.choice?.player));
  if (!mine) {
    // อีกฝ่ายกำลังเลือกจากการ์ดที่แสดงจากเด็ค (ข้อมูลเปิดเผย): ให้เห็นค้างไว้จนกว่าจะเลือกเสร็จ
    if (blocking || !choice) return null;
    // การ์ดในมือที่เลือกอัญเชิญ (เลยา-ควาโทร): ไม่เปิดให้อีกฝ่ายเห็น
    const shown = choice.kind === 'card' ? choice.revealed : choice.kind === 'multiSummon' && choice.step.do !== 'summonFromHandFree' ? choice.revealed : undefined;
    if (!shown?.length) return null;
    return <RevealFan owner={choice.player} cardIds={shown} title={`${revealFrom(choice.player, 'step' in choice ? choice.step.do : '')}กำลังเลือก…`} />;
  }
  if (!blocking && choice?.kind === 'order') return <OrderPanel />;
  if (!blocking && choice?.kind === 'multiSummon') return <MultiPickFan />;
  if (!blocking && choice?.kind === 'arrange') return <ArrangeFan key={choice.cardIds.join('|')} />;
  // เลือกหลายใบจากแทรช (BS25 ดาร์คแมทเทอร์): พัดการ์ด คลิกเพื่อเลือก/เลิกเลือก แล้วยืนยันที่แถบคำสั่ง
  if (!blocking && choice?.kind === 'multiCard') {
    const owner = PLAYERS.find((p) => choice.candidates.length > 0 && choice.candidates.every((id) => state.players[p].trashCards.includes(id)));
    if (owner) return <MultiTrashFan owner={owner} />;
    return null;
  }
  if (blocking || !choice || choice.kind !== 'card') return null;
  // ทิ้งการ์ดในมือคู่แข่งแบบสุ่ม: พัดการ์ดคว่ำหน้า (สับลำดับแล้ว) ให้เราเลือก 1 ใบ
  if (choice.blind) {
    const owner = state.cards[choice.candidates[0]!]!.owner;
    return (
      <RevealFan
        owner={owner}
        cardIds={choice.candidates}
        candidates={choice.candidates}
        onPick={(id) => choose(id)}
        faceDown
        title={`${choice.prompt} · มือของ${playerLabel(owner)}`}
      />
    );
  }
  if (isInlineChoice(state)) return null;
  // การ์ดที่เปิดจากเด็ค: เรียงเป็นพัดบนกระดาน (ทั้งสองฝ่ายเห็น)
  if (choice.revealed) {
    return (
      <RevealFan
        owner={choice.player}
        cardIds={choice.revealed}
        candidates={choice.candidates}
        onPick={(id) => choose(id)}
        title={`${revealFrom(choice.player, choice.step.do)}${choice.step.do === 'revealPickRestTrash' ? 'เลือก 1 ใบขึ้นมือ ที่เหลือลง Trash' : choice.prompt}`}
        onSkip={choice.optional ? () => choose(null) : undefined}
      />
    );
  }

  // การ์ดในแทรช: เรียงเป็นพัดบนกระดานเหมือนการ์ดที่เปิดจากเด็ค (ไม่บังกระดานด้วยหน้าต่าง)
  const trashOwner = PLAYERS.find((p) => choice.candidates.length > 0 && choice.candidates.every((id) => state.players[p].trashCards.includes(id)));
  // เมจิคไทป์ [เพลง] บนฟิลด์ (และในแทรช): เรียงเป็นพัดเหมือนกัน
  const songOwner = PLAYERS.find(
    (p) => choice.candidates.length > 0 && choice.candidates.every((id) => state.players[p].trashCards.includes(id) || (state.players[p].songs ?? []).includes(id)),
  );
  if (!trashOwner && songOwner) {
    return (
      <RevealFan
        owner={choice.player}
        cardIds={choice.candidates}
        candidates={choice.candidates}
        onPick={(id) => choose(id)}
        title={`${choice.prompt}${songOwner === choice.player ? '' : ` (ของ${playerLabel(songOwner)})`}`}
        onSkip={choice.optional ? () => choose(null) : undefined}
      />
    );
  }
  if (trashOwner) {
    return (
      <RevealFan
        owner={choice.player}
        cardIds={choice.candidates}
        candidates={choice.candidates}
        onPick={(id) => choose(id)}
        title={`${choice.prompt} · จากแทรช${trashOwner === choice.player ? '' : `ของ${playerLabel(trashOwner)}`}`}
        onSkip={choice.optional ? () => choose(null) : undefined}
      />
    );
  }

  // การ์ดมาจากหลายโซน (เช่น "ในมือ/แทรช"): แยกเป็นกลุ่มมีหัวข้อตามโซน เห็นทุกใบพร้อมกัน (ผู้เล่นเสนอ · เจ้าของโปรเจกต์เลือกแบบกลุ่ม ไม่ใช้แท็บ)
  const pickIds = choice.revealed ?? choice.candidates;
  const pickGroups = new Map<FanZone, string[]>();
  for (const id of pickIds) {
    const z = fanZoneOf(state, id) ?? 'deck';
    pickGroups.set(z, [...(pickGroups.get(z) ?? []), id]);
  }
  const pickCard = (id: string, ownerNote: boolean) => {
    const owner = state.cards[id]!.owner;
    return (
      <PickCard
        key={id}
        cardId={id}
        disabled={!choice.candidates.includes(id)}
        onPick={() => choose(id)}
        note={ownerNote ? playerLabel(owner) : owner === choice.player ? undefined : playerLabel(owner)}
      />
    );
  };
  return (
    <Modal title={choice.prompt} subtitle={`${playerLabel(choice.player)} · เอฟเฟกต์ของ ${cardName(state, choice.sourceId)}`} wide>
      {pickGroups.size > 1 ? (
        <div className="flex flex-wrap items-start gap-2">
          {[...pickGroups.entries()]
            .sort((a, b) => FAN_ZONE[a[0]].order - FAN_ZONE[b[0]].order)
            .map(([z, ids]) => (
              <section key={z} data-pick-zone={z} className={`rounded-xl border bg-slate-950/40 p-1.5 ${PICK_ZONE_FRAME[z]}`}>
                <header className="flex items-center gap-1.5 px-1.5 pb-1 pt-0.5">
                  <span className={`rounded px-1.5 py-0.5 text-xs font-bold ${FAN_ZONE[z].cls}`}>{FAN_ZONE[z].label}</span>
                  <span className="text-xs text-slate-400">{ids.filter((id) => choice.candidates.includes(id)).length} ใบ</span>
                </header>
                <div className="flex flex-wrap gap-1">{ids.map((id) => pickCard(id, false))}</div>
              </section>
            ))}
        </div>
      ) : (
        <div className="flex flex-wrap gap-1">{pickIds.map((id) => pickCard(id, true))}</div>
      )}
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-slate-400">
          {choice.revealed ? 'การ์ดที่ไม่ได้เลือกจะลง Trash · ' : ''}ชี้การ์ดเพื่ออ่านรายละเอียดในแผงด้านขวา
        </span>
        {choice.optional && (
          <button type="button" className={BTN.secondary} onClick={() => choose(null)}>
            ไม่เลือก
          </button>
        )}
      </div>
    </Modal>
  );
}

/**
 * "นำกลับไปไว้บนสุด/ใต้สุดเด็คโดยเรียงลำดับได้": คลิกการ์ดตามลำดับ 1..N (คลิกซ้ำ = ถอดออก) แล้วกดยืนยันทีเดียว
 */
function ArrangeFan() {
  const state = useGame((s) => s.state);
  const choose = useGame((s) => s.choose);
  const [order, setOrder] = useState<string[]>([]);
  const choice = state.choice;
  if (choice?.kind !== 'arrange') return null;
  const n = choice.cardIds.length;
  const labels = Object.fromEntries(
    order.map((id, i) => [id, choice.where === 'top' ? (i === 0 ? '1 · บนสุด' : `${i + 1}`) : i === n - 1 ? `${i + 1} · ล่างสุด` : `${i + 1}`]),
  );
  const toggle = (id: string) =>
    setOrder((o) => {
      if (o.includes(id)) return o.filter((x) => x !== id);
      const next = [...o, id];
      // เหลือใบเดียวที่ยังไม่มีเลข = ใส่ให้เอง
      const rest = choice.cardIds.filter((x) => !next.includes(x));
      return rest.length === 1 ? [...next, rest[0]!] : next;
    });
  return (
    <RevealFan
      owner={choice.player}
      cardIds={choice.cardIds}
      onSkip={() => choose({ order: choice.cardIds })}
      skipLabel="ตามลำดับที่แสดง"
      candidates={choice.cardIds}
      chosenIds={order}
      chosenLabels={labels}
      flatChosen
      onPick={toggle}
      title={`${choice.where === 'top' ? 'เรียงการ์ดกลับบนสุดเด็ค' : 'เรียงการ์ดไปใต้สุดเด็ค'}: คลิกตามลำดับ 1-${n} (${choice.where === 'top' ? '1 = บนสุด' : `${n} = ล่างสุด`}) · ${order.length}/${n}`}
      onConfirm={{ label: 'ยืนยัน', disabled: order.length !== n, run: () => choose({ order }) }}
    />
  );
}

/** อัญเชิญหลายใบจากที่แสดง ขั้นเลือกการ์ด: พัดการ์ดบนกระดาน (คลิกเพื่อเลือก/ยกเลิก) */
function MultiPickFan() {
  const state = useGame((s) => s.state);
  const multi = useGame((s) => s.multi);
  const multiToggle = useGame((s) => s.multiToggle);
  const choice = state.choice;
  if (choice?.kind !== 'multiSummon') return null;
  const m = multi ?? EMPTY_MULTI;
  if (m.phase !== 'pick') return null;
  // คอสต์รวมไม่เกินงบ (ไชนิ่ง-ริวแมน / ยาคุโมะ / อิชู-บารัม): ใบที่เลือกเพิ่มแล้วเกินงบ = ไม่เป็นตัวเลือก
  const budget = choice.costBudget;
  const costOf = (id: string) => (choice.zoneCost ? baseCost(state, db, id) : db.get(state.cards[id]!.cardNo).cost);
  const used = m.picks.reduce((n, id) => n + costOf(id), 0);
  const candidates = budget === undefined ? choice.candidates : choice.candidates.filter((id) => m.picks.includes(id) || used + costOf(id) <= budget);
  const budgetText = budget === undefined ? '' : ` · คอสต์รวม ${used}/${budget}`;
  return (
    <RevealFan
      owner={choice.player}
      cardIds={choice.revealed}
      candidates={candidates}
      chosenIds={m.picks}
      chosenLabel="เลือก ✓ อัญเชิญ"
      onPick={multiToggle}
      title={
        choice.step.do === 'summonFromTrashBudget'
          ? `เลือกการ์ดในแทรชที่จะอัญเชิญพร้อมกัน${budgetText}`
          : choice.step.do === 'summonFromHandFree'
          ? `เลือกการ์ดในมือที่จะอัญเชิญพร้อมกัน${budget === undefined ? ` (สูงสุด ${choice.max} ใบ)` : budgetText}`
          : `${playerLabel(choice.player)} แสดงการ์ดจากเด็ค · ${choice.max === null ? 'เลือกอัญเชิญได้กี่ใบก็ได้' : `เลือกอัญเชิญได้สูงสุด ${choice.max} ใบ${choice.extra?.length ? ` (+ ${choice.extra.map((id) => db.get(state.cards[id]!.cardNo).name).join(', ')})` : ''}`} · ที่เหลือไว้ใต้สุดเด็ค`
      }
    />
  );
}

/**
 * แผงอัญเชิญที่มุมสนามของผู้เลือก (มาตรฐานเดียวกันทุกการอัญเชิญด้วยเอฟเฟกต์: เบิร์ส / มือ / เด็ค / แทรช)
 * ไม่บังกระดาน: เลือก Core บนกระดานโดยตรง แผงนี้แสดงการ์ดที่จะลงสนาม · ปุ่มเลือก Lv · ผลที่จะได้ · คำเตือนสูญสลาย
 */
export function SummonPanel() {
  const state = useGame((s) => s.state);
  const multi = useGame((s) => s.multi);
  const selected = useGame((s) => s.selectedCores);
  const blocking = useGame((s) => isFxBlocking(s.fx));
  const mine = useGame((s) => controls(s, s.state.choice?.player));
  // หาตำแหน่งใหม่เมื่อแอนิเมชันเปลี่ยน: การ์ดที่รอลงแทรชโผล่ในแถวหลังภาพแตกจบ (ไม่งั้นแผงที่วางไว้ก่อนจะบังการ์ดนั้น)
  useGame((s) => s.fx.length);
  const c = state.choice;
  if (!c || blocking || !mine) return null;
  let cardId: string | null = null;
  let min = 0;
  let pay: number | null = null;
  let tax = 0;
  if (c.kind === 'placeCores') {
    cardId = c.cardId;
    min = c.min;
  } else if (c.kind === 'payCost' && c.step.do === 'payForSummon') {
    cardId = c.step.cardId;
    pay = c.cost;
  } else if (c.kind === 'multiSummon' && multi?.phase === 'place' && !multiNeedsHost(state, multi)) {
    cardId = multi.picks[multi.index] ?? null;
    if (cardId) {
      tax = multiTax(state, cardId);
      min = summonMinCores(state, db, cardId) + tax;
    }
  }
  if (!cardId) return null;
  // มุมขวาของสนามผู้เลือก (ตำแหน่งเดียวกับแผงลงการ์ดจากมือ): ไม่บังแถบกลาง และไม่โดนหน้าต่างรายละเอียดการ์ดมุมซ้ายบัง
  const style = panelStyle(c.player, 288, 150);
  return (
    <div className="pointer-events-none fixed inset-y-0 left-0 right-[var(--sidebar)] z-[38]">
      <div className="hud-panel pointer-events-auto absolute flex w-72 gap-2.5 rounded-xl p-2.5" style={style}>
        <SummonCoreDetail state={state} cardId={cardId} selected={selected} min={min} pay={pay} tax={tax} />
      </div>
    </div>
  );
}

function SummonCoreDetail({ state, cardId, selected, min, pay, tax = 0 }: { state: GameState; cardId: string; selected: string[]; min: number; pay: number | null; /** สิงโตควันม่วง: Core ที่เลือก tax ดวงแรกจ่ายคอสต์เพิ่ม */ tax?: number }) {
  const autoSelectCores = useGame((s) => s.autoSelectCores);
  const hover = useGame((s) => s.hover);
  const def = db.get(state.cards[cardId]!.cardNo);
  const owner = state.cards[cardId]!.owner;
  // "Lv คอสต์ +N" จากเอฟเฟกต์คู่แข่ง (อาเมะโอชิโนะมิโคโตะ): ต้องวาง Core เพิ่มต่อเลเวล ไม่งั้นลงมาแล้วสูญสลาย
  const boost = summonLevelCostBoost(state, db, cardId);
  const needLv1 = minCores(def) + boost;
  const lv = levelOf(def, selected.length - tax - boost);
  const bp = bpOf(def, selected.length - tax - boost);
  // Core ที่ดึงจากการ์ดบนสนาม: การ์ดที่ Core เหลือไม่ถึง Lv1 จะสูญสลาย
  const depleting = state.players[owner].field.filter((id) => {
    const c = state.cards[id]!;
    const d = db.get(c.cardNo);
    if (!isSpiritLike(d) || !c.cores.some((x) => selected.includes(x))) return false;
    return levelOf(d, c.cores.filter((x) => !selected.includes(x)).length - summonLevelCostBoost(state, db, id)) === 0;
  });
  return (
    <>
      <div className="h-28 w-20 shrink-0" onMouseEnter={() => hover(cardId)} onMouseLeave={() => hover(null)}>
        <CardFace def={def} level={pay === null && lv > 0 ? lv : undefined} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 text-xs text-slate-200">
        <div className="text-[11px] font-bold text-emerald-300">อัญเชิญ</div>
        <div className="truncate text-sm font-black text-white">{def.name}</div>
        {pay !== null ? (
          <div>
            จ่ายคอสต์ <b className="text-amber-300">{pay}</b> · เลือกแล้ว {selected.length}/{pay}
            <div className="text-slate-400">คลิก Core ใน Reserve หรือบนการ์ดในสนาม · ถัดไป: วาง Core กำหนด Lv</div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-1">
              {def.levels.map((l) => (
                <button
                  key={l.level}
                  type="button"
                  onClick={() => autoSelectCores(l.cores + boost + tax)}
                  className={`rounded px-1.5 py-0.5 text-[11px] font-black ${lv === l.level ? 'bg-emerald-400 text-slate-950' : 'bg-slate-700 text-slate-200 hover:bg-slate-600'}`}
                  title={tax > 0 ? `จ่ายเพิ่ม ${tax} + วาง Core ${l.cores + boost} ดวงจาก Reserve` : `วาง Core ${l.cores + boost} ดวงจาก Reserve`}
                >
                  Lv{l.level} · {l.cores + boost + tax}
                </button>
              ))}
            </div>
            {tax > 0 && (
              <div className="font-bold text-amber-300">
                จ่ายคอสต์เพิ่ม {tax} ({[...new Set(effectSummonTax(state, db, cardId).sources.map((x) => cardName(state, x.cardId)))].join(', ')}) · Core {Math.min(selected.length, tax)}/{tax} ดวงแรกลงแทรช
              </div>
            )}
            {boost > 0 && (
              <div className="font-bold text-amber-300">
                Lv คอสต์ +{boost} ({[...new Set(levelBoostSources(state, db, cardId).map((x) => cardName(state, x.cardId)))].join(', ')}): Lv1 ต้องวาง {needLv1} ดวง
              </div>
            )}
            <div>
              เลือก <b>{selected.length}</b> ดวง{tax > 0 ? ` (วางบนการ์ด ${Math.max(0, selected.length - tax)})` : ''} (ขั้นต่ำ {min})
              {lv > 0 ? (
                <b className="text-emerald-300">
                  {' '}
                  → Lv{lv}
                  {bp ? ` · BP ${bp.toLocaleString()}` : ''}
                </b>
              ) : (
                <b className="text-rose-300"> · ยังไม่ถึง Lv1{boost > 0 && selected.length >= min ? ' (จะสูญสลายทันที)' : ''}</b>
              )}
            </div>
            {depleting.length > 0 && <div className="font-bold text-rose-300">{depleting.map((id) => cardName(state, id)).join(', ')} จะสูญสลาย</div>}
            <div className="text-slate-400">คลิก Core ใน Reserve หรือบนการ์ดในสนามเพื่อปรับ</div>
          </>
        )}
      </div>
    </>
  );
}

/**
 * เอฟเฟกต์หลายอันเกิดพร้อมกัน: เรียงลำดับทั้งหมดทีเดียว (แตะการ์ดตามลำดับ = ขึ้นเลข 1, 2, 3… แล้วยืนยัน)
 * เอฟเฟกต์ที่ผลเหมือนกัน (key เดียวกัน) รวมเป็นแผ่นเดียว ×N และทำงานติดกัน · "ตามลำดับที่แสดง" = ยืนยันลำดับจากซ้ายไปขวา
 * ส่ง pick = { order: [index…] } (engine จัดคิวตามนั้นและไม่ถามซ้ำ)
 */
function OrderPanel() {
  const state = useGame((s) => s.state);
  const choose = useGame((s) => s.choose);
  const hover = useGame((s) => s.hover);
  const choice = state.choice;
  const [seq, setSeq] = useState<number[]>([]);
  const effKey = choice?.kind === 'order' ? choice.effects.map((e) => e.key ?? `${e.sourceId}|${e.source}`).join(',') : '';
  // ตัวเลือกชุดใหม่ = เริ่มเรียงใหม่
  useEffect(() => setSeq([]), [effKey]);
  if (choice?.kind !== 'order') return null;
  const keyOf = (x: (typeof choice.effects)[number]) => x.key ?? `${x.sourceId}|${x.source}`;
  // แผ่นละกลุ่ม: index ทั้งหมดที่ผลเหมือนกัน
  const entries: { eff: (typeof choice.effects)[number]; indices: number[] }[] = [];
  choice.effects.forEach((eff, index) => {
    const same = entries.find((e) => keyOf(e.eff) === keyOf(eff));
    if (same) same.indices.push(index);
    else entries.push({ eff, indices: [index] });
  });
  const submit = (order: number[]) => choose({ order: order.flatMap((k) => entries[k]!.indices).map(String) });
  const tap = (k: number) => {
    const at = seq.indexOf(k);
    // แตะใบที่มีเลขแล้ว = ยกเลิกตั้งแต่ใบนั้นเป็นต้นไป
    if (at >= 0) return setSeq(seq.slice(0, at));
    const next = [...seq, k];
    // เหลือใบเดียวที่ยังไม่มีเลข = ใส่ให้เอง
    const rest = entries.map((_, i) => i).filter((i) => !next.includes(i));
    setSeq(rest.length === 1 ? [...next, rest[0]!] : next);
  };
  const done = seq.length === entries.length;
  return (
    <div className="pointer-events-none fixed inset-y-0 left-0 right-[var(--sidebar)] z-40 flex items-center justify-center bg-black/55">
      <div className="hud-panel pointer-events-auto flex max-w-4xl flex-col gap-3 rounded-xl p-4">
        <div>
          <div className="text-xs text-slate-400">{playerLabel(choice.player)} · เอฟเฟกต์ {choice.effects.length} อันเกิดพร้อมกัน</div>
          <div className="text-lg font-black text-white">เรียงลำดับเอฟเฟกต์</div>
          <div className="text-xs text-slate-400">แตะการ์ดตามลำดับที่จะให้ทำงาน (1 → {entries.length}) แตะซ้ำเพื่อแก้ แล้วกดยืนยัน</div>
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          {entries.map(({ eff, indices }, k) => {
            const card = state.cards[eff.sourceId]!;
            const def = db.get(card.cardNo);
            const text = eff.source === null ? '' : ((def.effects as { text: string }[])[eff.source]?.text ?? '');
            const no = seq.indexOf(k);
            return (
              <button
                key={k}
                type="button"
                data-tutorial={`order-${k}`}
                onClick={() => tap(k)}
                onMouseEnter={() => hover(eff.sourceId)}
                onMouseLeave={() => hover(null)}
                className={`group relative flex w-64 cursor-pointer gap-2 rounded-lg bg-slate-900/90 p-2 text-left ring-2 transition hover:-translate-y-1 ${
                  no >= 0 ? 'ring-amber-300 shadow-[0_0_18px_rgba(252,211,77,0.45)]' : 'ring-fuchsia-400/60 hover:ring-fuchsia-300 hover:shadow-[0_0_20px_rgba(232,121,249,0.5)]'
                }`}
              >
                {no >= 0 && (
                  <span className="absolute -top-3 -left-3 z-10 grid size-8 place-items-center rounded-full bg-amber-300 text-base font-black text-slate-900 shadow-lg ring-2 ring-slate-900">{no + 1}</span>
                )}
                <div className="h-24 w-[4.3rem] shrink-0">
                  <CardFace def={def} size="xs" />
                </div>
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-bold text-white">{def.name}</span>
                    {indices.length > 1 && (
                      <span className="shrink-0 rounded-full bg-amber-400 px-1.5 text-[11px] font-black text-slate-900" title={`เกิดขึ้น ${indices.length} ครั้ง (ผลเหมือนกัน ทำงานต่อกัน)`}>
                        ×{indices.length}
                      </span>
                    )}
                  </span>
                  <span className="line-clamp-4 text-xs text-slate-300">{text}</span>
                  <span className={`mt-auto rounded px-1.5 py-0.5 text-center text-xs font-black ${no >= 0 ? 'bg-amber-300 text-slate-900' : 'bg-fuchsia-500 text-white group-hover:bg-fuchsia-400'}`}>
                    {no >= 0 ? `ลำดับที่ ${no + 1}` : `เลือกเป็นลำดับที่ ${seq.length + 1}`}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
        <div className="flex justify-center gap-2">
          <button type="button" className={BTN.secondary} data-tutorial="order-default" onClick={() => submit(entries.map((_, i) => i))}>
            ตามลำดับที่แสดง
          </button>
          <button
            type="button"
            disabled={!done}
            data-tutorial="order-confirm"
            className={`${BTN.primary} ${done ? '' : 'cursor-not-allowed opacity-50'}`}
            onClick={() => done && submit(seq)}
          >
            ยืนยันลำดับ{done ? '' : ` (${seq.length}/${entries.length})`}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * การ์ดนอกมือ: แตะโซนนอกมือบนสนาม → กางเป็นพัดใหญ่กลางกระดาน
 *  - ของเรา: แตะใบที่ใช้ได้ = ทางเล่นทางเดียวเปิดแผงเลย / หลายทาง = เมนูใต้การ์ด · เป็นตัวเลือกของเอฟเฟกต์ = แตะเพื่อเลือก
 *  - ของคู่แข่ง / ใช้ไม่ได้ตอนนี้: ดูอย่างเดียว (ชี้ = แผงข้อมูลการ์ด)
 */
export function ShownFan() {
  const player = useGame((s) => s.shownFan);
  const state = useGame((s) => s.state);
  const busy = useGame((s) => isFxBlocking(s.fx) || !!s.play);
  const picked = useGame(pickedOf);
  const [menu, setMenu] = useState<string | null>(null);
  const ids = player ? (state.shownCards ?? []).filter((id) => state.players[player].hand.includes(id)) : [];
  const close = () => {
    setMenu(null);
    useGame.setState({ shownFan: null });
  };
  useEffect(() => {
    if (player && ids.length === 0) close();
  });
  if (!player || busy || ids.length === 0) return null;
  const choiceIds = ids.filter((id) => isChoiceCandidate(state, id) || isMultiCardCandidate(state, id));
  const opts = Object.fromEntries(ids.map((id) => [id, choiceIds.length ? [] : playOptions(state, id)]));
  const candidates = choiceIds.length ? choiceIds : ids.filter((id) => opts[id]!.length > 0);
  const menuRect = menu ? document.querySelector(`[data-reveal-card="${menu}"]`)?.getBoundingClientRect() : null;
  return (
    <>
      <RevealFan
        owner={player}
        cardIds={ids}
        candidates={candidates}
        chosenIds={state.choice?.kind === 'multiCard' ? picked : undefined}
        chosen={menu}
        flatChosen
        chosenLabel="เลือกวิธีใช้ ▾"
        onPick={(id) => {
          if (choiceIds.includes(id)) {
            useGame.getState().clickHandCard(id);
            if (state.choice?.kind !== 'multiCard') close();
            return;
          }
          const o = opts[id]!;
          if (o.length === 1) {
            close();
            o[0]!.run();
          } else setMenu(menu === id ? null : id);
        }}
        pickLabel={choiceIds.length ? 'คลิกเพื่อเลือก' : 'แตะเพื่อใช้'}
        title={`นอกมือ${controls(useGame.getState(), player) ? '' : `ของ${playerLabel(player)}`} ${ids.length} ใบ${candidates.length ? '' : ' · ตอนนี้ยังใช้ไม่ได้'}`}
        onSkip={close}
        skipLabel="ปิด"
      />
      {/* หลายทางเล่น: เมนูใต้การ์ดที่เลือก */}
      {menu && menuRect && (opts[menu]?.length ?? 0) > 1 &&
        createPortal(
          <div
            data-tutorial="hand-menu"
            className="fixed z-[66] flex w-44 -translate-x-1/2 flex-col gap-1 rounded-lg border border-yellow-300/60 bg-slate-900 p-1.5 shadow-xl"
            style={{ left: menuRect.left + menuRect.width / 2, top: menuRect.bottom + 18, animation: 'fx-fade-in 0.15s ease-out both' }}
          >
            {opts[menu]!.map((o) => (
              <button
                key={o.label}
                type="button"
                className="rounded bg-yellow-300/90 px-2 py-1 text-left text-xs font-bold text-slate-900 hover:bg-yellow-200"
                onClick={() => {
                  close();
                  o.run();
                }}
              >
                {o.label}
              </button>
            ))}
          </div>,
          portalRoot(),
        )}
    </>
  );
}

/**
 * อัญเชิญจาก Trash (ร็อคแฮนด์ / มุเมอิ ฯลฯ): แตะช่อง Trash ตอนมีใบที่อัญเชิญได้ → พัดการ์ดบนกระดานเฉพาะใบนั้น (ไม่ใช้ Modal)
 * แตะใบ = แผงอัญเชิญที่มุมสนาม · "ดูทั้งกอง" = หน้าต่าง Trash เดิม
 */
export function TrashSummonFan() {
  const player = useGame((s) => s.trashFan);
  const state = useGame((s) => s.state);
  const busy = useGame((s) => !!s.state.choice || isFxBlocking(s.fx) || !!s.play);
  const ids = player ? state.players[player].trashCards.filter((id) => !!trashSummonRule(state, db, player, id)) : [];
  const close = () => useGame.setState({ trashFan: null });
  useEffect(() => {
    // ใช้ได้หมด / หมดจังหวะ: ปิดเอง
    if (player && (ids.length === 0 || state.winner)) close();
  });
  if (!player || busy || ids.length === 0) return null;
  return (
    <RevealFan
      owner={player}
      cardIds={[...ids].reverse()}
      candidates={ids}
      onPick={(id) => {
        close();
        useGame.getState().openPlay(id, 'summon');
      }}
      pickLabel="แตะเพื่ออัญเชิญ"
      title={`อัญเชิญจาก Trash ได้ ${ids.length} ใบ`}
      onSkip={close}
      skipLabel="ปิด"
      onConfirm={{
        label: 'ดูทั้งกอง',
        disabled: false,
        run: () => {
          close();
          useGame.getState().openTrash(player);
        },
      }}
    />
  );
}

/** ดูการ์ดใน Trash */
export function TrashDialog() {
  const state = useGame((s) => s.state);
  const player = useGame((s) => s.trashView);
  /** 2VS2: ดูแทรชของคนที่สองของทีม (ช่องแทรชของเพื่อน / คู่แข่งคนที่ 2) */
  const partner = useGame((s) => s.trashViewPartner);
  const openTrash = useGame((s) => s.openTrash);
  const openPlay = useGame((s) => s.openPlay);
  const mine = useGame((s) => !!player && controls(s, player) && !s.trashViewPartner);
  const busy = useGame((s) => !!s.state.choice || isFxBlocking(s.fx));
  if (!player) return null;
  const cards = (partner ? (state.players[player].partner ?? state.players[player]) : state.players[player]).trashCards;
  // อัญเชิญจากแทรชได้ (ร็อคแฮนด์ / มุเมอิ)
  const summonable = (id: string) => mine && !busy && !state.winner && !!trashSummonRule(state, db, player, id);
  return (
    <Modal title={`Trash ของ${partner ? 'คนที่สองของทีม' : playerLabel(player)}`} subtitle={`${cards.length} ใบ · ชี้การ์ดเพื่อดูรายละเอียด`} onClose={() => openTrash(null)} wide>
      {cards.length === 0 ? (
        <p className="text-sm text-slate-500">ยังไม่มีการ์ดใน Trash</p>
      ) : (
        <div className="flex flex-wrap gap-1">
          {[...cards].reverse().map((id) =>
            summonable(id) ? (
              <PickCard
                key={id}
                cardId={id}
                onPick={() => {
                  openTrash(null);
                  openPlay(id, 'summon');
                }}
                note={<span className="font-bold text-purple-300">แตะเพื่ออัญเชิญ</span>}
              />
            ) : (
              <PickCard key={id} cardId={id} />
            ),
          )}
        </div>
      )}
    </Modal>
  );
}

/** ผู้ต่อสู้ในแถบ BATTLE: BP ตามจังหวะแอนิเมชัน (ค่าที่หน่วงไว้แบบเดียวกับป้าย BP บนการ์ด) */
function Fighter({ id }: { id: string }) {
  const state = useGame((s) => s.state);
  const held = useHeld(id);
  const bp = held?.bp ?? currentBp(state, db, id);
  return (
    <span title={cardName(state, id)} className="flex min-w-0 items-baseline gap-1 rounded bg-black/40 px-2 py-0.5">
      <span className="min-w-0 truncate">{cardName(state, id)}</span>
      <b className="shrink-0 text-yellow-300">{bp.toLocaleString()}</b>
    </span>
  );
}

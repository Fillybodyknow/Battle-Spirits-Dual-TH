import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { portalRoot } from '../portal';
import { createPortal } from 'react-dom';
import { activatableOptions, baseCost, blockForced, bpOf, cardLevel, currentBp, effectSummonTax, isSpiritLike, levelOf, minCores, onStageAbilities, opponentOf, PLAYERS, levelBoostSources, levelDef, summonLevelCostBoost, summonMinCores, trashSummonRule, quickSummonExhaust, summonDestroyReduce, teamTrash, type GameState, type PlayerId } from '@bs/engine';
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
  db, foilOf,
  draftDepleting,
  EMPTY_MULTI,
  layoutRect,
  flashPlayer,
  isFxBlocking,
  isInlineChoice,
  autoCores,
  canSelectCore,
  multiAssigned,
  multiNeedsHost,
  multiTax,
  responseOptions,
  simulateEvolve,
  useGame,
  viewPlayer,
  partnerTurn,
  lessonRunning,
  hiddenFrom,
} from '../store';
import { useCardSheet } from './CardInspector';
import { CardBack, CardFace } from './CardFace';
import { playOptions } from './Board';
import { CardInfoButton, FAN_ZONE, fanZoneOf, RevealFan, type FanZone } from './Fx';
import { burstDeclineIndex, useQuickDecline } from './QuickDecline';
import { isCoarsePointer, useCardMenuStyle, useLastInputTouch, useTouchZoom } from '../touch';
import { BTN, Modal } from './Modal';
import { usePrefs } from '../prefs';
import { fitPanel, LevelTile, SoulBox, SoulSlot, usePanelHeight, usePanelStyle, usePanelWidth, type SoulUse } from './PlayDialog';
import { TurnBadge } from './StepSelect';
import { t, tr } from '../i18n';
import { cardName as shownName, effectText } from '../i18n/cards';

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
    label: t('เลือก'),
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
    label: t('ป้องกัน'),
    chip: 'bg-sky-400 text-slate-950',
    ring: 'ring-2 ring-sky-400',
    border: 'border-sky-400',
    glow: 'rgba(56, 189, 248, 0.85)',
    icon: <path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3Z" fill="currentColor" />,
  },
  attack: {
    label: t('โจมตี'),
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
    label: t('ตัวเลือก'),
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
  /** ตัวเลือกที่ต่างกันแค่จำนวนใบจากบนสุดเด็ค (ชีรุ / โซดิแอค / Bunshin): แสดงเป็นตัวนับ (NumberPick) */
  num?: number;
};

/** ตัวเลือกทุกอันเหมือนกันหมดยกเว้นจำนวนใบ ("แสดงใบบนสุดเด็ค N ใบ (…)") = จำนวนของแต่ละอัน · ไม่ใช่ = null */
function deckCounts(labels: string[]): number[] | null {
  const parts = labels.map((l) => /^(.*?เด็ค\S*\s+)(\d+)(\s+ใบ.*)$/s.exec(l));
  const first = parts[0];
  if (parts.length < 2 || !first || !parts.every((p) => p && p[1] === first[1] && p[3] === first[3])) return null;
  return parts.map((p) => +p![2]!);
}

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

/** การ์ดคว่ำที่ผู้ชมจอนี้ไม่ควรเห็น: ในมือ (ยกเว้นนอกมือ) · เบิร์สที่เซ็ท · เด็ค */
function faceDownToMe(state: GameState, id: string): boolean {
  const c = state.cards[id];
  if (!c || !hiddenFrom(useGame.getState(), c.owner) || (state.shownCards ?? []).includes(id)) return false;
  const p = state.players[c.owner];
  return [p, ...(p.partner ? [p.partner] : [])].some((z) => z.hand.includes(id) || z.burst === id || z.deck.includes(id));
}
/** คำถามของคู่แข่งที่บอกข้อความแล้วเท่ากับเปิดเผยการ์ดในมือ/เบิร์สของเขา (ผู้เล่นเสนอ 2026-12-26) */
function secretChoice(state: GameState): boolean {
  const c = state.choice;
  if (!c || !hiddenFrom(useGame.getState(), c.player)) return false;
  if (faceDownToMe(state, c.sourceId) || kagemushaChoice(state) || burstUseChoice(state)) return true;
  // คำถามจากการ์ดที่เปิดอยู่ แต่ข้อความมีชื่อการ์ดคว่ำของเขา ("จ่ายคอสต์ N เพื่ออัญเชิญ X?") · เอฟเฟกต์ที่รอเรียงลำดับมีการ์ดในมืออยู่ด้วย
  if (c.kind === 'order' && c.effects.some((e) => faceDownToMe(state, e.sourceId))) return true;
  const pl = state.players[c.player];
  const zones = [pl, ...(pl.partner ? [pl.partner] : [])];
  if (zones.some((z) => [...z.hand, ...(z.burst ? [z.burst] : [])].some((id) => faceDownToMe(state, id) && c.prompt.includes(db.get(state.cards[id]!.cardNo).name)))) return true;
  return c.kind === 'option' && c.step.do === 'chooseOne' && c.step.options.some((o) => o.steps.some((st) => st.do === 'triggerCounterUse'));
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
  /** พัดการ์ด: ใบที่แตะเลือกค้าง = ปุ่มยืนยันที่แถบนี้ */
  const fanArmed = useGame((s) => s.fanArmed);
  /** กำลังเล่นการ์ด (แผงจ่ายคอสต์/วางคอร์เปิดอยู่) = ไม่มีปุ่ม PASS ให้กดพลาด (ผู้เล่นรายงาน 86.9.1: กำลังเลือกคอร์จ่าย Accel แล้วแฟลชถูกผ่าน) */
  const playing = useGame((s) => !!s.play);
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
  /** รอคู่แข่ง: การ์ดต้นเหตุของเอฟเฟกต์ที่กำลังทำงาน */
  let waitSource: string | null = null;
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
    title = t('รอคู่แข่งเข้าห้อง…');
    detail = t('ส่งรหัสห้อง {code} ให้เพื่อน', { code: online.code });
  } else if (state.winner && !blocking) {
    title = <span className="text-yellow-300">🏆 {t('{name} ชนะ!', { name: playerLabel(state.winner) })}</span>;
  } else if (blocking) {
    // แอนิเมชันเอฟเฟกต์กำลังเล่น: ยังไม่ให้ตัดสินใจ
    title = t('กำลังแสดงเอฟเฟกต์…');
    detail = t('คลิกกระดานเพื่อข้าม');
  } else if (state.mulligan?.length) {
    // รีมือก่อนเริ่มเกม: ตาเรา = MulliganPrompt กลางจอ
    title = t('รีมือ');
    detail = mine ? t('เลือก "ใช้มือนี้" หรือ "รีมือ" (ได้ 1 ครั้ง)') : t('รอ{name}ตัดสินใจรีมือ…', { name: actor ? playerLabel(actor) : t('คู่แข่ง') });
  } else if (state.awaitingDraw) {
    title = 'Draw Step';
    detail = mine ? t('กดการ์ดที่ลอยขึ้นมาเพื่อจั่ว') : partnerTurn(state, actor) ? t('รอเพื่อนร่วมทีมกดจั่ว (ทั้งทีมจั่วพร้อมกัน)…') : t('รอคู่แข่งจั่วการ์ด…');
  } else if (!mine && partnerTurn(state, actor)) {
    // 2VS2: ตาของเพื่อนร่วมทีม (เรากดพร้อม/ผ่าน/โหวตไปแล้ว หรือเป็นตัวเลือกของเอฟเฟกต์ของเพื่อน)
    title = t('รอ{name}…', { name: useGame.getState().teamNames?.[actor!] ?? t('เพื่อนร่วมทีม') });
    detail = choice
      ? t('เพื่อนกำลังเลือก: {prompt}', { prompt: tr(choice.prompt) })
      : battle?.flash
        ? t('คุณผ่าน Flash แล้ว · รอเพื่อนกดผ่าน')
        : battle?.step === 'declareBlock'
          ? t('คุณโหวตไม่ป้องกันแล้ว · รอเพื่อนตัดสินใจ (ป้องกันด้วยสปิริตของเพื่อน หรือโหวตไม่ป้องกัน)')
          : state.phase === 'main'
            ? t('คุณกดจบเมนสเต็ปแล้ว · รอเพื่อนเล่นให้เสร็จ')
            : t('คุณกดจบแอทแท็คสเต็ปแล้ว · รอเพื่อนโจมตีให้เสร็จ');
  } else if (!mine) {
    // ออนไลน์: ตาของคู่แข่ง
    title = t('รอ{name}…', { name: actor ? playerLabel(actor) : t('คู่แข่ง') });
    // คำถามที่มาจากการ์ดคว่ำ (ในมือ / เบิร์สที่เซ็ท / Trigger Counter / Kagemusha) = ไม่บอกข้อความ (มีชื่อการ์ด) จนกว่าจะเลือกใช้
    detail = choice ? (secretChoice(state) ? t('กำลังเลือก…') : t('กำลังเลือก: {prompt}', { prompt: tr(choice.prompt) })) : battle?.flash ? t('Flash Timing ของคู่แข่ง') : battle?.step === 'declareBlock' ? t('คู่แข่งกำลังเลือกการป้องกัน') : t('ตาของคู่แข่ง');
    // การ์ดของเอฟเฟกต์ที่คู่แข่งกำลังทำ = ภาพเล็กในแถบ แตะอ่านได้ (ผู้เล่นเสนอ 86.11.1: อีกฝ่ายใช้เอฟเฟกต์ค้างอยู่ไม่รู้ว่าเกิดอะไรขึ้น)
    waitSource = choice?.sourceId ?? state.queue[0]?.sourceId ?? null;
  } else if (attackConfirm && state.phase === 'attack' && !battle) {
    // ยืนยันก่อนโจมตี (ปิดได้ในตั้งค่า > การเล่น)
    highlight = true;
    tag = 'attack';
    source = attackConfirm;
    title = t('โจมตีด้วย {card}?', { card: cardName(state, attackConfirm) });
    detail = t('BP {bp} · กดปุ่ม "โจมตี" เพื่อยืนยัน · คลิกสปิริตตัวเดิมอีกครั้งเพื่อยกเลิก', { bp: currentBp(state, db, attackConfirm).toLocaleString() });
    add('cancel', t('ยกเลิก'), () => confirmAttack(false), 'secondary');
    // On Stage (BS07): ทางเลือกแทนการโจมตี
    for (const ab of onStageAbilities(state, db, state.cards[attackConfirm]!.owner, attackConfirm)) {
      add(`stage${ab.source}`, ab.keyword ? 'On Stage' : t('กลับใต้เด็คแทนโจมตี'), () => {
        useGame.setState({ attackConfirm: null });
        dispatch({ type: 'onStage', player: state.cards[attackConfirm]!.owner, cardId: attackConfirm, source: ab.source });
      }, 'secondary');
    }
    add('attack', t('โจมตี'), () => confirmAttack(true), 'primary');
  } else if (blockConfirm && battle?.step === 'declareBlock') {
    // ยืนยันก่อนป้องกัน (ตั้งค่าเดียวกับยืนยันโจมตี)
    highlight = true;
    tag = 'block';
    source = blockConfirm;
    title = t('ป้องกันด้วย {card}?', { card: cardName(state, blockConfirm) });
    detail = t('BP {bp} · กดปุ่ม "ป้องกัน" เพื่อยืนยัน · คลิกสปิริตตัวเดิมอีกครั้งเพื่อยกเลิก', { bp: currentBp(state, db, blockConfirm).toLocaleString() });
    add('cancel', t('ยกเลิก'), () => confirmBlock(false), 'secondary');
    add('block', t('ป้องกัน'), () => confirmBlock(true), 'primary');
  } else if (qxPick && sdrInfo) {
    // BS30 พิทาย่า: แตะสปิริตของเราที่เรืองแสงเพื่อเลือกทำลาย (แตะซ้ำ = เอาออก) แล้วกด "ต่อไป"
    highlight = true;
    tag = 'target';
    source = qxPick.cardId;
    title = t('{card}: เลือกสปิริตของเราที่จะทำลายเพื่อลดคอสต์', { card: cardName(state, qxPick.cardId) });
    detail = t('แตะสปิริตที่เรืองแสง (ไม่เกิน {max} ตัว · ตัวละคอสต์ −{per} · ไม่ทำลายก็ได้) · เลือกแล้ว {n} ตัว = คอสต์ −{cut}', { max: sdrInfo.max, per: sdrInfo.per, n: qxPick.picked.length, cut: qxPick.picked.length * sdrInfo.per });
    add('cancel', t('ยกเลิก'), () => useGame.getState().cancelQuickExhaust(), 'secondary');
    add('ok', qxPick.picked.length > 0 ? t('ต่อไป (ทำลาย {n} ตัว)', { n: qxPick.picked.length }) : t('ต่อไป (ไม่ทำลาย)'), () => useGame.getState().confirmPrePick(), 'primary');
    quick = () => useGame.getState().cancelQuickExhaust();
  } else if (qxPick && qxInfo && qxInfo.need > 0) {
    // BS30 คราวน์-เครน: แตะสปิริตของคู่แข่งที่เรืองแสง → เปิดแผงอัญเชิญ (คอสต์ลดแล้ว)
    highlight = true;
    tag = 'target';
    source = qxInfo.sources[0]!.cardId;
    title = t('{card}: เลือกสปิริตของคู่แข่งที่จะเสื่อมสภาพ', { card: cardName(state, qxInfo.sources[0]!.cardId) });
    detail =
      t('อัญเชิญ {card} · แตะสปิริตของคู่แข่งที่เรืองแสง', { card: cardName(state, qxPick.cardId) }) +
      (qxInfo.need > 1 ? ' ' + t('({n}/{need} ตัว)', { n: qxPick.picked.length, need: qxInfo.need }) : '') +
      ' · ' +
      t('คอสต์ที่อัญเชิญลดลงเท่าคอสต์ของตัวที่เลือก');
    add('cancel', t('ยกเลิก'), () => useGame.getState().cancelQuickExhaust(), 'secondary');
    quick = () => useGame.getState().cancelQuickExhaust();
  } else if (adventPick && state.cards[adventPick]) {
    // BS30 Advent: เลือกร่างต้นบนสนาม (ร่างต้นที่ตรงเงื่อนไขเรืองแสงทอง) → ปุ่ม ADVENT บนการ์ด / ในแถบนี้ = ยืนยัน
    highlight = true;
    tag = 'target';
    source = adventPick;
    title = `Advent: ${cardName(state, adventPick)}`;
    detail = adventTarget
      ? t('ซ้อนบน {card} · กดปุ่ม "Advent" เพื่อยืนยัน · แตะร่างต้นตัวอื่นเพื่อเปลี่ยน', { card: cardName(state, adventTarget) })
      : t('แตะร่างต้นที่เรืองแสงสีทองบนสนาม เพื่อเลือกตัวที่จะซ้อน');
    add('cancel', t('ยกเลิก'), () => useGame.getState().cancelAdvent(), 'secondary');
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
      ? t('ย้าย Core {n} ดวง → Lv{lv} · BP {bp}', { n: selectedCores.length, lv: cardLevel(after, db, evolveCard), bp: currentBp(after, db, evolveCard).toLocaleString() })
      : t('คลิก Core บนสปิริตอื่นของเราที่จะย้ายมาวางบนสปิริตนี้');
    add('cancel', t('ยกเลิก'), closeEvolve, 'secondary');
    add('ok', t('ย้าย {n} ดวง', { n: selectedCores.length }), confirmEvolve, 'primary', !after);
  } else if (choice) {
    highlight = true;
    title = tr(choice.prompt);
    // กติกา 16 ข้อ 3: คำถามปลด Seal มาจากกติกา ไม่ใช่เอฟเฟกต์ของการ์ด (การ์ดที่ Seal อาจออกจากสนามไปแล้ว) = ไม่แสดงการ์ดต้นเหตุ
    const unsealAsk = choice.kind === 'option' && choice.step.do === 'chooseOne' && choice.step.options.some((o) => o.steps.some((st) => st.do === 'unsealSwap'));
    source = unsealAsk ? null : choice.sourceId;
    const src = unsealAsk ? t('กติกา Seal · ดวงที่เสียจะเป็นโซลคอร์ (ปลด Seal) หรือคอร์ปกติก็ได้ · จำนวนไลฟ์ที่ลดเท่าเดิม') : t('เอฟเฟกต์ของ {card}', { card: cardName(state, choice.sourceId) });
    if (choice.kind === 'order') {
      tag = 'option';
      detail = t('{player} · เอฟเฟกต์ {n} อันเกิดพร้อมกัน แตะเรียงลำดับแล้วยืนยัน (หรือ "ตามลำดับที่แสดง")', { player: playerLabel(choice.player), n: choice.effects.length });
    } else if (choice.kind === 'option' && burstUseChoice(state)) {
      // BS28 U Hand: เลือกแบบ Selected (ค่าเริ่มต้น = เบิร์สที่เซ็ท) · การ์ด U Hand ในมือเรืองแสง คลิกเพื่อสลับ
      const b = burstUseChoice(state)!;
      const picked = burstUsePicked({ state, burstPick });
      tag = 'option';
      if (picked) source = picked.cardId;
      title = picked ? t('สั่งใช้เบิร์ส: {card}', { card: cardName(state, picked.cardId) }) + ' ' + (picked.fromHand ? t('(U Hand จากมือ)') : t('(ที่เซ็ทไว้)')) : tr(choice.prompt);
      // ข้อความเบิร์สของใบที่เลือก (ทำอะไรได้)
      const burstDef = picked ? db.get(state.cards[picked.cardId]!.cardNo) : undefined;
      const burstAt = burstDef ? (burstDef.effects as { timing?: string; text?: string }[]).findIndex((e) => e.timing === 'burst') : -1;
      const burstLine = burstDef && burstAt >= 0 ? effectText(burstDef, burstAt, (burstDef.effects as { text?: string }[])[burstAt]!.text ?? '') || undefined : undefined;
      detail = mine
        ? `${burstLine ? `Burst: ${burstLine}\n` : ''}` +
          (b.set
            ? t('เลือกได้ 1 ใบ · คลิกการ์ดที่เรืองแสงในมือ (U Hand) หรือช่อง Burst เพื่อสลับ · U Hand ใช้ได้เทิร์นละ 1 ครั้ง')
            : t('เลือกได้ 1 ใบ · คลิกการ์ดที่เรืองแสงในมือ (U Hand) เพื่อสลับ · U Hand ใช้ได้เทิร์นละ 1 ครั้ง'))
        : t('{player} กำลังเลือกว่าจะสั่งใช้เบิร์สไหม', { player: playerLabel(b.player) });
      if (b.decline >= 0) {
        add('decline', tr(choice.options[b.decline]!), () => choose(b.decline), 'secondary');
        actions[actions.length - 1]!.shortcut = true;
        quick = () => choose(b.decline);
      }
      if (picked) add('useBurst', t('สั่งใช้เบิร์ส'), () => choose(picked.index), 'primary');
    } else if (choice.kind === 'option' && kagemushaChoice(state)) {
      // Kagemusha: เลือกจากการ์ดที่เรืองแสงในมือโดยตรง (ไม่เปิดแผงบังมือ) · แถบมีแค่ปุ่ม "ไม่ใช้"
      const k = kagemushaChoice(state)!;
      tag = 'target';
      title = t('Kagemusha: สปิริตของเรากำลังถูกเล็ง');
      detail = mine
        ? t('คลิกการ์ด Kagemusha ที่เรืองแสงในมือเพื่ออัญเชิญ แล้วเอฟเฟกต์ต้องเล็งการ์ดใบนั้นแทน') + (k.target ? ' ' + t('(ถูกเล็ง: {card})', { card: cardName(state, k.target) }) : '')
        : t('{player} กำลังเลือกว่าจะใช้ Kagemusha ไหม', { player: playerLabel(k.player) });
      if (k.decline >= 0) {
        add(`opt${k.decline}`, tr(choice.options[k.decline]!), () => choose(k.decline), 'secondary');
        actions[actions.length - 1]!.shortcut = true;
        quick = () => choose(k.decline);
      }
    } else if (choice.kind === 'option') {
      tag = 'option';
      // BS28 U Hand: เบิร์สที่เซ็ทกับการ์ดในมือเข้าเงื่อนไขพร้อมกัน = บอกกติกาแทนชื่อการ์ดต้นเหตุ
      const uHandChoice = choice.prompt.startsWith('เงื่อนไขเบิร์สเกิดขึ้น');
      detail = uHandChoice ? t('เลือกเบิร์สที่เซ็ทไว้ หรือการ์ดในมือด้วย U Hand ได้อย่างใดอย่างหนึ่ง · U Hand ใช้ได้เทิร์นละ 1 ครั้ง') : src;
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
        const a: PromptAction = { key: `opt${i}`, label: tr(label), onClick: () => choose(i), kind: decline ? 'secondary' : 'primary', disabled: false, ...(cardNo ? { cardNo } : {}) };
        byLabel.set(label, a);
        (decline ? declines : actions).push(a);
      });
      const nums = deckCounts([...byLabel].filter(([, a]) => a.kind === 'primary').map(([label]) => label));
      if (nums) {
        actions.forEach((a, i) => (a.num = nums[i]));
        title = t('เลือกจำนวนใบ');
      }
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
        add('declineTurn', t('ไม่เปิด (ทั้งเทิร์นนี้)'), () => {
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
        title = t('อัญเชิญ: จ่ายคอสต์ {n}', { n: choice.cost });
      }
      detail = `${src} · ${t('คลิก Core ใน Reserve หรือบนการ์ดเพื่อจ่าย (เลือกแล้ว {n}/{cost})', { n: selectedCores.length, cost: choice.cost })}${summonId ? ` · ${t('ถัดไป: วาง Core กำหนด Lv')}` : ''}`;
      // อัญเชิญ: ปุ่มอยู่ในแผงอัญเชิญที่เดียว (SummonPanel · เหมือนเล่นการ์ดจากมือ) ไม่ซ้ำสองที่คนละชื่อ
      if (!summonId || lessonRunning()) add('skip', t('ไม่จ่าย'), () => choose(null), 'secondary');
      if (!summonId || lessonRunning()) add(
        'pay',
        t('จ่าย {n}', { n: choice.cost }),
        () => choose({ pay: selectedCores }),
        'primary',
        selectedCores.length !== choice.cost,
        selectedCores.length < choice.cost ? t('เลือก Core อีก {n} ดวง', { n: choice.cost - selectedCores.length }) : t('เลือกเกิน {n} ดวง', { n: selectedCores.length - choice.cost }),
      );
    } else if (choice.kind === 'multiSummon') {
      // อัญเชิญหลายใบจากที่แสดง: เลือกการ์ดจากพัด → วาง Core ทีละใบบนกระดาน → ลงสนามพร้อมกัน
      const m = multi ?? EMPTY_MULTI;
      if (m.phase === 'pick') {
        tag = 'target';
        title = t('เลือกการ์ดที่จะอัญเชิญไม่จ่ายคอสต์ ({n} ใบ{extra})', {
          n: `${m.picks.filter((id) => !choice.extra?.includes(id)).length}${choice.max !== null ? `/${choice.max}` : ''}`,
          extra: m.picks.some((id) => choice.extra?.includes(id)) ? ' + ' + t('อัญเชิญเพิ่ม {n}', { n: m.picks.filter((id) => choice.extra?.includes(id)).length }) : '',
        });
        detail = `${src} · ${t('คลิกการ์ดที่แสดงเพื่อเลือก/ยกเลิก · ลงสนามพร้อมกัน')}`;
        add('skip', t('ไม่อัญเชิญ'), () => choose({ summons: [] }), 'secondary');
        add('next', t('ถัดไป: วาง Core'), multiNext, 'primary', m.picks.length === 0, t('คลิกการ์ดที่จะอัญเชิญ'));
      } else {
        const cur = m.picks[m.index]!;
        source = cur;
        const last = m.index + 1 >= m.picks.length;
        const step = t('ใบที่ {n}/{total}', { n: m.index + 1, total: m.picks.length });
        if (multiNeedsHost(state, m)) {
          add('back', t('ย้อนกลับ'), multiBack, 'secondary');
          tag = 'target';
          title = t('{card}: คลิกสปิริตที่จะรวมร่าง ({step})', { card: cardName(state, cur), step });
          detail = `${src} · ${t('หรือกด "ลงเป็นสปิริต" เพื่อวาง Core เอง')}`;
          add('spirit', t('ลงเป็นสปิริต'), multiAsSpirit, 'primary');
        } else {
          const tax = multiTax(state, cur);
          const min = summonMinCores(state, db, cur) + tax;
          tag = 'core';
          title = tax > 0 ? t('อัญเชิญ: จ่ายเพิ่ม {tax} + วาง Core ({step})', { tax, step }) : t('อัญเชิญ: วาง Core ({step})', { step });
          detail = tax > 0
            ? `${src} · ${t('เลือก {n} ดวง: {tax} ดวงแรกจ่ายคอสต์เพิ่ม (ลงแทรช) ที่เหลือวางบนการ์ด (ขั้นต่ำ {min}) · ไม่อยากจ่าย = ย้อนกลับไปเอาการ์ดนี้ออก', { n: selectedCores.length, tax, min })}`
            : `${src} · ${t('เลือก {n} ดวง (ขั้นต่ำ {min}) · ปรับ Lv ได้ที่แผงมุมสนาม', { n: selectedCores.length, min })}`;
          if (lessonRunning()) add('next', last ? t('ลงสนาม {n} ใบ', { n: m.picks.length }) : t('ถัดไป'), multiNext, 'primary', selectedCores.length < min, t('เลือก Core อีก {n} ดวง', { n: min - selectedCores.length }));
        }
      }
    } else if (choice.kind === 'placeCores') {
      tag = 'core';
      source = choice.cardId;
      title = t('อัญเชิญ: วาง Core กำหนด Lv');
      detail = `${src} · ${t('เลือก {n} ดวง (ขั้นต่ำ {min}) · ปรับ Lv ได้ที่แผงมุมสนาม', { n: selectedCores.length, min: choice.min })}`;
      if (lessonRunning()) add('place', t('วาง {n} ดวง', { n: selectedCores.length }), () => choose({ pay: selectedCores }), 'primary', selectedCores.length < choice.min, t('เลือก Core อีก {n} ดวง', { n: choice.min - selectedCores.length }));
    } else if (choice.kind === 'arrange') {
      tag = 'target';
      detail = `${src} · ${t('คลิกการ์ดตามลำดับ แล้วกดยืนยัน')}`;
    } else if (choice.kind === 'multiCard') {
      // เลือกหลายใบทีเดียว: คลิกการ์ด = เลือก/ยกเลิก · ครบแล้วยืนยัน ผลเกิดกับทุกใบพร้อมกัน
      tag = 'target';
      if (choice.budget) {
        // ฟง-นีด: เลือกกี่ตัวก็ได้ ค่ารวมไม่เกินงบ แล้วยืนยันทีเดียว
        const sum = picked.reduce((n, id) => n + (choice.budget!.values[id] ?? 0), 0);
        detail = `${src} · ${t('คลิกการ์ดที่เรืองแสงสีชมพูเพื่อเลือก/ยกเลิก · {label} รวม {sum}/{max}', { label: tr(choice.budget.label), sum: sum.toLocaleString(), max: choice.budget.max.toLocaleString() })}`;
        add('reset', t('ล้าง'), () => useGame.getState().clearPicks(), 'secondary', picked.length === 0);
        const need = (choice.budget.min ?? 0) - picked.length;
        add('ok', picked.length === 0 ? t('ไม่เลือก') : t('ยืนยัน {n} ตัว', { n: picked.length }), () => choose({ cards: picked }), 'primary', sum > choice.budget.max || need > 0, need > 0 ? t('เลือกอีก {n} ตัว', { n: need }) : undefined);
      } else {
      detail = `${src} · ${t('คลิกการ์ดที่เรืองแสงสีชมพูเพื่อเลือก/ยกเลิก · เลือกแล้ว {n}/{count}', { n: picked.length, count: choice.count })}`;
      add('reset', t('ล้าง'), () => useGame.getState().clearPicks(), 'secondary', picked.length === 0);
      add('ok', t('ยืนยัน {n}/{count}', { n: picked.length, count: choice.count }), () => choose({ cards: picked }), 'primary', picked.length !== choice.count, t('เลือกอีก {n} ใบ', { n: choice.count - picked.length }));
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
              return kind === 'trash' ? (owner === choice.player ? t('ช่องแทรชของเรา') : t('ช่องแทรชคู่แข่ง')) : owner === choice.player ? t('ช่องรีเสิร์ฟของเรา') : t('ช่องรีเสิร์ฟคู่แข่ง');
            }),
        ),
      ];
      const pileHint = piles.length > 0 ? t('คลิก{piles}ได้', { piles: piles.join(' / ') }) : '';
      detail = `${src} · ${t('คลิกการ์ด{piles}ที่เรืองแสงสีชมพู 1 ครั้ง = 1 เม็ด (กด − เพื่อลด) · เลือกแล้ว {sum}/{total}', { piles: pileHint ? t('หรือ{piles}', { piles: piles.join(' / ') }) : '', sum, total: choice.total })}`;
      add('reset', t('ล้าง'), () => useGame.getState().allocClear(), 'secondary', sum === 0);
      add('ok', t('ยืนยัน {n}/{count}', { n: sum, count: choice.total }), () => choose({ alloc }), 'primary', sum !== choice.total, `${t('เลือกอีก {n} เม็ด', { n: choice.total - sum })}${pileHint ? ` · ${pileHint}` : ''}`);
    } else if (isInlineChoice(state) && choice.kind === 'card') {
      tag = 'target';
      detail = `${src} · ${t('คลิกการ์ดที่เรืองแสงสีชมพู')}`;
      if (choice.optional) add('skip', choice.skipLabel ? tr(choice.skipLabel) : t('ไม่เลือก'), () => choose(null), 'secondary');
    } else if (choice.kind === 'card') {
      tag = 'target';
      detail = `${src} · ${t('แตะการ์ดในพัด แล้วกดยืนยัน')}`;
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
          ? t('ก่อนคู่แข่งประกาศป้องกัน ใช้การ์ดหรือเอฟเฟกต์ไหม?')
          : t('ถูกโจมตี! ใช้การ์ดหรือเอฟเฟกต์ไหม?')
        : t('ก่อนตัดสินการต่อสู้ ใช้การ์ดหรือเอฟเฟกต์ไหม?');
    const parts = [
      // เอฟเฟกต์ Flash บนสนามต้องกดใช้เอง ผู้เล่นมักนึกว่าทำงานเอง: วิธีใช้ขึ้นก่อน + อยู่ต้นรายการ (บนมือถือข้อความท้าย ๆ ถูกตัด · ผู้เล่นรายงาน 86.10.2)
      o.activate.length > 0 && t('แตะการ์ดที่มีป้าย Flash เพื่อใช้ ({names})', { names: flashFieldNames(state, fp, o.activate) }),
      o.magic.length > 0 && t('Magic [Flash] บนมือ {n} ใบ', { n: o.magic.length }),
      o.quick.length > 0 && t('[Quick] บนมือ {n} ใบ', { n: o.quick.length }),
      o.evolve.length > 0 && t('Evolution บนสนาม {n} ตัว', { n: o.evolve.length }),
      o.trash.length > 0 && t('อัญเชิญจากแทรช {n} ใบ', { n: o.trash.length }),
    ].filter(Boolean);
    detail = parts.length > 0 ? t('ใช้ได้: {list} (การ์ดที่ใช้ได้มีกรอบสีฟ้า) · ไม่ใช้ = กด PASS', { list: parts.join(' · ') }) : t('ไม่มีการ์ดที่ใช้ได้');
    if (!playing) {
      phaseBtn = { label: 'PASS', sub: t('ไม่ใช้'), onClick: () => dispatch({ type: 'passFlash', player: fp }), shortcut: true };
      quick = phaseBtn.onClick;
    }
    // จำ: PASS ให้เองจนจบแอทแท็คสเต็ปนี้
    if (mine && state.phase === 'attack' && !playing) {
      add('passAll', t('ผ่านทั้งสเต็ป'), () => {
        setAutoDecline('flash', { player: fp, turn: state.turn });
        dispatch({ type: 'passFlash', player: fp });
      }, 'secondary');
    }
  } else if (battle?.step === 'declareBlock') {
    const candidates = blockCandidates(state);
    highlight = true;
    tag = 'block';
    source = battle.attackerId;
    // ป้องกันไปแล้ว 1 ตัว และตัวถัดไปไม่บังคับ ([Consecutive Blade] ที่ตัวที่เหลือมีชีลด์) = ถามว่าจะป้องกันเพิ่มไหม + ปุ่ม (ผู้เล่นเข้าใจว่าถูกบังคับ 2026-12-25)
    const optionalMore = battle.blockers.length > 0 && !battle.levelBlock && !(blockForced(state, db) && candidates.length > 0);
    const lvSum = battle.blockers.reduce((n, id) => n + cardLevel(state, db, id), 0);
    title = battle.levelBlock
      ? battle.blockers.length > 0
        ? t('ป้องกันเพิ่ม: Lv รวม {sum}/{need}', { sum: lvSum, need: battle.levelBlock })
        : t('ถูกโจมตี! ต้องป้องกันด้วย Lv รวมตั้งแต่ {n}', { n: battle.levelBlock })
      : battle.blockers.length > 0
        ? optionalMore
          ? t('จะป้องกันตัวที่ 2 ด้วยไหม?')
          : t('ป้องกันตัวที่ 2 ด้วยสปิริตตัวไหน?')
        : t('ถูกโจมตี! จะป้องกันด้วยสปิริตตัวไหน?');
    detail = battle.levelBlock
      ? t('ใช้สปิริต/อัลติเมทกี่ตัวก็ได้ที่ Lv รวมถึงเกณฑ์ แล้วผู้โจมตีเลือกสู้ 1 ตัว · คลิกสปิริตที่มีกรอบสีฟ้า')
      : optionalMore
      ? t('ไม่บังคับ · คลิกสปิริตที่มีกรอบสีฟ้าเพื่อป้องกันเพิ่ม')
      : battle.consecutiveBlade
      ? t('[Consecutive Blade] ต้องป้องกัน 2 ตัวถ้าทำได้ · คลิกสปิริตที่มีกรอบสีฟ้า')
      : battle.mustBlock
        ? t('[True-Rage] ต้องป้องกันถ้าทำได้ · คลิกสปิริตที่มีกรอบสีฟ้า')
        : t('คลิกสปิริตที่มีกรอบสีฟ้าบนสนามเพื่อป้องกัน');
    // ไม่ป้องกัน = คลิกแผง Life ของฝ่ายป้องกัน (ไม่มีปุ่ม ยกเว้นตัวที่ 2 ที่ไม่บังคับ)
    if (optionalMore && mine) add('noMoreBlock', t('ไม่ป้องกันเพิ่ม'), () => dispatch({ type: 'noBlock', player: opponentOf(state.turnPlayer) }));
    if (!(blockForced(state, db) && candidates.length > 0) && !(battle.levelBlock && battle.blockers.length > 0)) {
      detail += ' · ' + (battle.blockers.length > 0 ? t('คลิกแผง Life = ไม่ป้องกันเพิ่ม') : t('คลิกแผง Life = ไม่ป้องกัน (รับด้วย Life)'));
    }
  } else if (truth && state.phase === 'main') {
    // กำลังจัด Core: ยังไม่สูญสลายจนกว่าจะยืนยัน
    const dying = draftDepleting(truth, state);
    highlight = true;
    tag = 'core';
    title = t('กำลังจัด Core');
    detail =
      dying.length > 0
        ? t('ถ้ายืนยันตอนนี้ จะสูญสลาย: {cards} · ย้าย Core กลับมาเพิ่มได้ก่อนยืนยัน', { cards: dying.map((id) => cardName(state, id)).join(', ') })
        : t('ลากย้าย Core ได้อิสระ ยังไม่มีการ์ดสูญสลายจนกว่าจะกดยืนยัน (ทำ action อื่นต่อ = ยืนยันอัตโนมัติ)');
    // ปุ่มรองทีละปุ่ม: ครบ 3 ปุ่ม = แถบย้ายปุ่มทั้งหมดขึ้นแผงกาง ปุ่มยืนยันกระโดดที่ทุกครั้งที่เลือก Core (เจ้าของโปรเจกต์ทัก 2026-12-21)
    if (selectedCores.length > 0) add('clear', t('ยกเลิกเลือก Core'), clearCores, 'secondary');
    else add('cancel', t('ยกเลิกการจัด'), cancelCores, 'secondary');
    add('ok', dying.length > 0 ? t('ยืนยัน (สูญสลาย {n})', { n: dying.length }) : t('ยืนยันการจัด Core'), confirmCores);
  } else if (state.phase === 'main') {
    title = 'Main Step';
    detail =
      selectedCores.length > 0
        ? t('เลือก Core ไว้ {n} ดวง: ลากไปวาง หรือคลิกการ์ด/Reserve ปลายทาง', { n: selectedCores.length })
        : t('คลิกการ์ดบนมือเพื่อเล่น · ลาก Core ไปวางบนการ์ดหรือ Reserve (คลิก Core เพื่อเลือกหลายดวง)');
    if (selectedCores.length > 0) add('clear', t('ยกเลิกเลือก Core'), clearCores, 'secondary');
  } else if (state.phase === 'attack') {
    tag = 'attack';
    title = 'Attack Step';
    detail = t('คลิกสปิริตที่มีกรอบสีเหลืองเพื่อโจมตี');
  }

  // พัดการ์ด (RevealFan): แตะการ์ด = เลือกค้าง → ยืนยันที่ปุ่มนี้ (กันมือลั่น · อ่านการ์ดก่อนได้)
  // อยู่ในแถบเสมอ ขวาป้ายเทิร์น (ไม่นับรวม actions = ไม่ถูกย้ายเข้าแผงกาง · เจ้าของโปรเจกต์ 2026-12-19)
  //  ปุ่ม = แค่คำสั่ง (ยืนยัน / อัญเชิญ …) · ใบที่เลือกอยู่ขึ้นที่บรรทัดรองของปีกซ้าย (ปุ่มไม่ถูกตัด · เจ้าของโปรเจกต์ 2026-12-24)
  if (fanArmed && !blocking) {
    const armedName = fanArmed.blindIndex !== undefined ? t('ใบที่ {n}', { n: fanArmed.blindIndex }) : cardName(state, fanArmed.cardId);
    detail = `${t('เลือกอยู่: {card}', { card: armedName })}${typeof detail === 'string' && detail ? ` · ${detail}` : ''}`;
  }
  const fanBtn: PromptAction | null = fanArmed && !blocking ? { key: 'fanConfirm', label: fanArmed.label, onClick: () => fanArmed.run(), kind: 'primary', disabled: false } : null;

  useQuickDecline(mine && !blocking ? quick : null);

  // ---- แผงกาง: ตัวเลือกแบบปุ่ม / ปุ่มเยอะ = กางเอง · ข้อความถูกตัด = กดที่คำถามเพื่อกาง
  // จอสัมผัส: ปุ่มของแถบไปอยู่ข้างจอเมื่อมีที่ว่าง (TouchDock)
  const barRef = useRef<HTMLDivElement>(null);
  const dockW = useTouchDock(barRef);
  const docked = dockW > 0;
  const touchZoom = useTouchZoom();
  const panelRef = useRef<HTMLDivElement>(null);
  const [barRect, setBarRect] = useState<DOMRect | null>(null);
  /** จอสัมผัส: แผงกางลอยเหนือการ์ดในมือ (ในกระดานโดนพัดมือบัง + ถูกย่อซ้ำ) */
  const inTouchLayer = (panel: React.ReactElement) => (touchZoom > 1 ? createPortal(panel, portalRoot()) : panel);
  const titleRef = useRef<HTMLSpanElement>(null);
  const detailRef = useRef<HTMLSpanElement>(null);
  const [truncated, setTruncated] = useState(false);
  /** ปุ่มในปีกขวา: มีปุ่มที่ชื่อถูกตัด = ย้ายปุ่มชุดนี้เข้าแผงกาง (แบบเดียวกับตอนมี 3 ปุ่ม) · จำตาม panelKey (อยู่ในแผงแล้ววัดไม่ได้) */
  const btnRowRef = useRef<HTMLDivElement>(null);
  const [overflowKey, setOverflowKey] = useState<string | null>(null);
  const panelKey = `${tag}|${typeof title === 'string' ? title : ''}|${source}|${actions.map((a) => a.key).join(',')}`;
  // วัดว่าข้อความถูกตัดไหม เฉพาะตอนข้อความ / ชุดปุ่ม / ความกว้างจอเปลี่ยน และวัดหลังจอวาดเสร็จ (setTimeout)
  // เดิมวัดใน useLayoutEffect ทุกครั้งที่วาดใหม่: อ่าน scrollWidth ทันทีหลังแก้ DOM = บังคับคำนวณ layout ทั้งหน้า → กระตุกระหว่างแอนิเมชัน
  // (textContent อ่านได้โดยไม่บังคับ layout · หลังวาดเสร็จ layout คำนวณไว้แล้ว อ่านได้แทบฟรี)
  const measuredKey = useRef('');
  useEffect(() => {
    const key = `${titleRef.current?.textContent ?? ''}${detailRef.current?.textContent ?? ''}${btnRowRef.current?.textContent ?? ''}${panelKey}${window.innerWidth}`;
    if (key === measuredKey.current) return;
    const t = setTimeout(() => {
      measuredKey.current = key;
      const cut = (el: HTMLElement | null) => !!el && el.scrollWidth > el.clientWidth + 1;
      setTruncated(cut(titleRef.current) || cut(detailRef.current));
      const row = btnRowRef.current;
      if (row && [...row.children].some((c) => cut(c as HTMLElement))) setOverflowKey(panelKey);
    }, 0);
    return () => clearTimeout(t);
  });
  const [hiddenPanelKey, setHiddenKey] = useState<string | null>(null);
  const actionsInPanel = mine && (tag === 'option' || actions.length >= 3 || (overflowKey === panelKey && !lessonRunning())) && actions.length > 0;
  // ปีกขวาแคบไป (PASS + ตัวเลือก + AUTO พร้อมกัน): ย่อของรองทีละขั้น ปุ่มทองต้องเห็นเต็มเสมอ
  //  1 = ซ่อนป้าย "คลิกขวา" · 2 = AUTO ย่อ · 3 = ซ่อนคำรองใต้ PASS · วัดเฉพาะตอนของในปีกเปลี่ยน
  const wingRef = useRef<HTMLDivElement>(null);
  const fitKey = [phaseBtn?.label, phaseBtn?.sub, !!phaseBtn?.shortcut, fanBtn?.label, panelKey, actionsInPanel, hiddenPanelKey, docked, !!state.battle].join('|');
  const [fit, setFit] = useState({ key: '', level: 0 });
  const tight = fit.key === fitKey ? fit.level : 0;
  useLayoutEffect(() => {
    const el = wingRef.current;
    if (!el || tight >= 3) return;
    // ชื่อปุ่มถูกตัด = ย่อของรองให้ก่อน (ยังไม่พอค่อยย้ายเข้าแผง "ตัวเลือก": overflowKey)
    const cut = [...(btnRowRef.current?.children ?? [])].some((c) => c.scrollWidth > c.clientWidth + 1);
    if (cut || el.scrollWidth > el.clientWidth + 1) setFit({ key: fitKey, level: tight + 1 });
  }, [fitKey, tight]);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const canExpand = mine && !blocking && (actionsInPanel || truncated);
  /** กางแผงเอง: คำถามแบบตัวเลือก / ปุ่มตั้งแต่ 3 ปุ่ม · ย้ายเข้าแผงเพราะชื่อปุ่มยาว (เช่น Flash ภาษาอังกฤษ) = ไม่กางเอง (ปุ่ม "ตัวเลือก N") ไม่ให้บังสนามทุกครั้ง */
  const autoOpen = tag === 'option' || actions.length >= 3;
  const panelOpen = canExpand && (actionsInPanel && autoOpen ? hiddenPanelKey !== panelKey : openKey === panelKey);
  useLayoutEffect(() => {
    if (panelOpen && touchZoom > 1) setBarRect(barRef.current?.getBoundingClientRect() ?? null);
  }, [panelOpen, panelKey, touchZoom]);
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
  // คอม: แผงสูงได้ไม่เกินขอบจอ (ตัวเลือกเยอะ = เลื่อนในแผง · ปุ่ม "ไม่ใช้" อยู่ล่างเสมอ) · จอสัมผัสจำกัดด้วย touchPanel แล้ว
  const [panelMax, setPanelMax] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (!panelOpen || touchZoom > 1) return;
    const measure = () => {
      const bar = barRef.current;
      if (!bar) return;
      const r = bar.getBoundingClientRect();
      // กระดานถูกย่อทั้งแผ่น: แปลงพิกเซลจอกลับเป็นพิกเซลในกระดาน
      const scale = r.width / bar.offsetWidth || 1;
      setPanelMax(Math.max(200, ((dropDown ? window.innerHeight - r.bottom : r.top) - 36) / scale));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [panelOpen, panelKey, touchZoom, dropDown]);
  const tagStyle = tag ? TAGS[tag] : null;
  const touchPanel = useCardMenuStyle(panelRef, barRect, Math.min(600, Math.min(DOCK_BAR, barRect?.width ?? 600) / touchZoom), dropDown, 6);

  /** แถบ: ปุ่มหลัก (ทอง) ชิดป้ายเทิร์น · ปุ่มรอง (เทา) ถัดไปทางขวา */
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

  const sourceDef = source && state.cards[source] ? db.get(state.cards[source]!.cardNo) : null;
  // การ์ดที่คว่ำอยู่ = ไม่แสดง: ในมือ (ยกเว้นนอกมือ) · เบิร์สที่เซ็ทไว้ · เด็ค
  // (ผู้เล่นแจ้ง 86.13.4: คู่แข่งกำลังเลือกเปิดเบิร์ส = sourceId คือเบิร์สที่เซ็ท → แถบรอโชว์ภาพ/ชื่อเบิร์สของคู่แข่ง)
  const waitCard = waitSource && state.cards[waitSource] ? state.cards[waitSource]! : null;
  const waitVisible = !!waitCard && !faceDownToMe(state, waitSource!) && !secretChoice(state);

  // แบบ A (เจ้าของโปรเจกต์ 2026-12-24): ขนาดคงที่ ไม่ยืดหดตามข้อความ · ปีกซ้าย = ใคร/อะไร · ป้ายเทิร์นตัวจริงตรงกลาง · ปีกขวา = ปุ่ม + ปุ่ม ?
  //  คำแนะนำยาว ๆ ของจังหวะปกติ (Main / Attack Step) อยู่ในปุ่ม ? · แถว BATTLE ตัดทิ้ง (อ่านใน Log)
  const oursTurn = state.turnPlayer === bottom;
  const tipColor = oursTurn ? 'bg-sky-300 shadow-[0_0_10px_rgba(125,211,252,0.95)]' : 'bg-rose-400 shadow-[0_0_10px_rgba(251,113,133,0.95)]';
  /** จังหวะปกติของเรา (ไม่มีอะไรต้องตัดสินใจ): บรรทัดคำแนะนำไปอยู่ในปุ่ม ? */
  const idleHint = mine && !highlight && !choice && !blocking;
  const showDetail = !!detail && !idleHint;
  const helpText = [typeof title === 'string' ? title : '', typeof detail === 'string' ? detail : ''].filter(Boolean).join('\n');
  const wingGlow = highlight && tagStyle ? ({ animation: 'fx-tag-glow 1.8s ease-in-out infinite', '--tag-glow': tagStyle.glow } as React.CSSProperties) : undefined;
  const wing = `bar-wing relative flex h-[46px] min-w-0 flex-1 basis-0 items-center gap-2 border border-slate-400/35 bg-gradient-to-b from-slate-800/95 to-slate-950/95 shadow-[0_4px_18px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.08)] ${highlight && tagStyle ? tagStyle.ring : ''}`;
  /** ป้ายจังหวะ (กว้างคงที่): ประเภทที่ต้องทำ (ของเรา) หรือ ตาของใคร */
  const whoChip =
    tag && mine ? (
      <TagChip tag={tag} />
    ) : actor ? (
      <span className={`block w-full truncate rounded-md px-2 py-0.5 text-center text-xs font-black ${actor === bottom ? 'player-tag-active' : 'bg-rose-500 text-white shadow'}`}>{t('ตาของ {player}', { player: playerLabel(actor) })}</span>
    ) : null;

  return (
    <div ref={barRef} data-prompt-bar data-docked={docked || undefined} className="relative w-full">
      {docked && <TouchDock width={dockW} phase={phaseBtn} actions={[...(actionsInPanel ? (panelOpen ? [] : [{ key: 'openPanel', label: t('ดูตัวเลือก'), onClick: togglePanel, kind: 'primary', disabled: false } as PromptAction]) : [...sideActions, ...mainActions]), ...(fanBtn ? [fanBtn] : [])]} renderBtn={renderBtn} />}
      <div className="relative flex items-center">
        {/* ปีกซ้าย: ป้ายจังหวะ · การ์ดที่คู่แข่งกำลังใช้ · คำถาม/สเต็ป */}
        <div className={`${wing} rounded-l-[10px] rounded-r-sm pr-7 pl-3`} style={wingGlow}>
          <span aria-hidden className={`pointer-events-none absolute top-1.5 right-2.5 bottom-1.5 w-[3px] rounded-full ${tipColor}`} />
          <div className="flex w-[104px] shrink-0 justify-center [&>*]:w-full [&>*]:justify-center">{whoChip}</div>
          {waitVisible && waitCard && (
            <button
              type="button"
              data-wait-source={waitSource!}
              title={t('การ์ดที่กำลังทำงาน · แตะเพื่ออ่าน')}
              onClick={() => useCardSheet.setState({ id: waitSource })}
              data-hover={waitSource} onMouseEnter={() => useGame.getState().hover(waitSource)}
              onMouseLeave={() => useGame.getState().hover(null)}
              className="-my-1 h-9 w-[26px] shrink-0 cursor-zoom-in overflow-hidden rounded ring-1 ring-amber-300/80 transition hover:ring-2 hover:ring-amber-200"
            >
              <CardFace def={db.get(waitCard.cardNo)} size="xs" foil={waitCard.foil} />
            </button>
          )}
          {/* คำถาม: ข้อความยาวจนถูกตัด = ทั้งกล่องเป็นปุ่มกาง/ซ่อน */}
          <div
            role={canExpand ? 'button' : undefined}
            tabIndex={canExpand ? 0 : undefined}
            className={`flex min-w-0 flex-1 flex-col justify-center leading-tight ${canExpand ? 'cursor-pointer rounded-md px-1 hover:bg-white/10' : ''}`}
            title={canExpand ? (panelOpen ? t('กดเพื่อซ่อน (ดูกระดาน)') : t('กดเพื่ออ่านทั้งหมด')) : helpText || undefined}
            onClick={togglePanel}
            onKeyDown={canExpand ? (e) => (e.key === 'Enter' || e.key === ' ') && togglePanel() : undefined}
          >
            <span ref={titleRef} className={`min-w-0 truncate font-black tracking-wide text-white [text-shadow:0_1px_0_#000,0_0_12px_rgba(56,189,248,0.35)] ${showDetail ? 'text-sm' : 'text-base'}`}>
              {title}
            </span>
            {showDetail && (
              <span ref={detailRef} className={`min-w-0 truncate text-[11px] ${highlight ? 'font-semibold text-slate-200' : 'text-slate-400'}`}>
                {detail}
              </span>
            )}
          </div>
        </div>
        {/* ช่องของป้ายเทิร์น (ป้ายวางทับกึ่งกลาง) */}
        <div className="w-[76px] shrink-0" />
        {/* ปีกขวา: PASS (ปุ่มทองชิดป้ายเทิร์น = ตำแหน่งที่ผู้เล่นชิน · เจ้าของโปรเจกต์ 2026-12-24) · ปุ่ม (ไม่เกิน 2 · 3 ขึ้นไป = แผงกาง) · Chain ของคู่แข่ง · ปุ่ม ? */}
        <div ref={wingRef} data-tight={tight || undefined} className={`${wing} rounded-l-sm rounded-r-[10px] pr-2.5 pl-7`} style={wingGlow}>
          <span aria-hidden className={`pointer-events-none absolute top-1.5 bottom-1.5 left-2.5 w-[3px] rounded-full ${tipColor}`} />
          {!docked && <PhaseButton btn={tight && phaseBtn ? { ...phaseBtn, shortcut: undefined, sub: tight >= 3 && phaseBtn.label ? '' : phaseBtn.sub } : phaseBtn} />}
          {/* ปุ่มทองชิดป้ายเทิร์นเสมอ แล้วค่อยปุ่มเทา (เจ้าของโปรเจกต์ 2026-12-25) */}
          {!docked && fanBtn && <div className="btn-row flex min-w-0">{renderBtn(fanBtn)}</div>}
          {!docked && !actionsInPanel && (sideActions.length > 0 || mainActions.length > 0) && (
            <div ref={btnRowRef} className="btn-row flex min-w-0 gap-1.5">
              {mainActions.map((a) => renderBtn(a))}
              {sideActions.map((a) => renderBtn(a))}
            </div>
          )}
          {!docked && actionsInPanel && (
            <button type="button" onClick={togglePanel} className={`shrink-0 rounded-lg px-3 py-1.5 text-sm font-black ring-1 transition ${panelOpen ? 'bg-slate-700/80 text-slate-200 ring-white/20 hover:bg-slate-600' : 'bg-yellow-400 text-slate-950 ring-yellow-200 hover:bg-yellow-300'}`}>
              {panelOpen ? `${t('ซ่อน')} ${dropDown ? '▴' : '▾'}` : `${actions.length === 1 ? t('ตัวเลือก') : t('ตัวเลือก {n}', { n: actions.length })} ${dropDown ? '▾' : '▴'}`}
            </button>
          )}
          <span className="flex-1" />
          <AutoPill compact={tight >= 2} />
          {helpText && <HelpButton text={helpText} down={dropDown} />}
        </div>
        <TurnBadge />
      </div>

      {/* แผงกาง: ลอยทับกระดาน ไปทางฝั่งของคนที่ต้องตัดสินใจ */}
      {panelOpen && inTouchLayer(
        <div
          ref={panelRef}
          data-touch-panel
          className={`${touchZoom > 1 ? 'fixed z-[46]' : 'absolute left-1/2 z-40 flex w-[min(600px,92%)] -translate-x-1/2 flex-col overflow-y-auto'} rounded-xl border-2 bg-slate-950/95 p-3 shadow-[0_12px_40px_rgba(0,0,0,0.7)] ${
            tagStyle ? tagStyle.border : 'border-slate-500'
          } ${touchZoom > 1 ? '' : dropDown ? 'top-full mt-1.5' : 'bottom-full mb-1.5'}`}
          style={{ animation: 'fx-chain-pop 0.2s ease-out both', ...(touchZoom > 1 ? touchPanel : panelMax ? { maxHeight: panelMax } : {}) }}
        >
          <div className="flex shrink-0 gap-3">
            {/* มือถือ: ไม่แสดงภาพการ์ดในแผง = แผงเตี้ยลง เห็นสนามมากขึ้น (ชื่อการ์ดอยู่บรรทัดบน) */}
            {sourceDef && !docked && (
              <div className="h-28 w-20 shrink-0">
                <CardFace def={sourceDef} size="xs" foil={foilOf(source)} />
              </div>
            )}
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex items-center gap-2">
                {tag && <TagChip tag={tag} />}
                <span className="min-w-0 truncate text-xs text-slate-400">
                  {actor ? t('ตาของ {player}', { player: playerLabel(actor) }) : ''}
                  {sourceDef ? ` · ${shownName(sourceDef)}` : ''}
                </span>
                <button type="button" onClick={togglePanel} className="ml-auto shrink-0 rounded px-2 py-0.5 text-xs text-slate-400 ring-1 ring-white/15 hover:bg-white/10 hover:text-white">
                  {t('ซ่อน')} {dropDown ? '▴' : '▾'}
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
  const nums = main.filter((a) => a.num !== undefined).sort((a, b) => a.num! - b.num!);
  const tiles = main.filter((a) => a.cardNo && a.num === undefined);
  const plain = main.filter((a) => !a.cardNo && a.num === undefined);
  // ตัวเลือกที่มีภาพการ์ดหลายแผ่น (U Hand หลายใบ ฯลฯ): แผ่นเล็กลง 4 คอลัมน์ + เลื่อนดูได้ในกรอบ ไม่ให้แผงยาวลงไปชนพัดมือ
  const compact = tiles.length > 4;
  return (
    <div className="mt-3 flex min-h-0 flex-col gap-2">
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
      {nums.length > 0 && <NumberPick key={nums.map((a) => a.key).join() + nums[0]!.label} actions={nums} decline={rest.map((a) => renderBtn(a))} />}
      {plain.length > 0 && (
        <div className={`flex flex-col gap-1.5 ${plain.length > 3 ? 'min-h-[7rem] overflow-y-auto pr-1' : 'shrink-0'}`}>
          {plain.map((a) => (
            <div key={a.key} className="relative shrink-0">
              {renderBtn(a, true)}
              {(a.count ?? 1) > 1 && <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded-full bg-slate-900/80 px-1.5 text-[11px] font-black text-yellow-200">×{a.count}</span>}
            </div>
          ))}
        </div>
      )}
      {!compact && nums.length === 0 && rest.length > 0 && <div className="flex shrink-0 flex-wrap justify-end gap-1.5">{rest.map((a) => renderBtn(a))}</div>}
    </div>
  );
}

/** เลือกจำนวนใบจากบนสุดเด็ค: ตัวนับ − N + (เริ่มที่มากสุด) แล้วกดยืนยัน · ข้อความเอฟเฟกต์เปลี่ยนตามตัวเลข */
function NumberPick({ actions, decline }: { actions: PromptAction[]; decline: React.ReactNode }) {
  const [i, setI] = useState(actions.length - 1);
  const end = actions.length - 1;
  const a = actions[Math.min(i, end)]!;
  const at = a.label.indexOf(String(a.num));
  const btn = 'flex h-12 items-center justify-center rounded-lg border-2 border-slate-400/50 bg-slate-800/90 font-black text-white transition hover:border-slate-200 hover:bg-slate-700 active:scale-95 disabled:opacity-30';
  return (
    <div data-number-pick className="flex shrink-0 flex-col gap-2.5">
      <p className="text-[13px] leading-relaxed font-bold text-slate-100">
        {at < 0 ? a.label : (
          <>
            {a.label.slice(0, at)}
            <span className="mx-0.5 font-black text-yellow-300">{a.num}</span>
            {a.label.slice(at + String(a.num).length)}
          </>
        )}
      </p>
      <div className="flex items-center justify-center gap-2">
        {actions.length > 3 && (
          <button type="button" className={`${btn} px-3 text-xs`} disabled={i <= 0} onClick={() => setI(0)}>{t('น้อยสุด')}</button>
        )}
        <button type="button" aria-label={t('ลดจำนวน')} className={`${btn} w-14 text-2xl`} disabled={i <= 0} onClick={() => setI(i - 1)}>−</button>
        <span aria-live="polite" className="w-20 text-center text-4xl leading-none font-black text-yellow-200 tabular-nums [text-shadow:0_2px_0_#000]">{a.num}</span>
        <button type="button" aria-label={t('เพิ่มจำนวน')} className={`${btn} w-14 text-2xl`} disabled={i >= end} onClick={() => setI(i + 1)}>+</button>
        {actions.length > 3 && (
          <button type="button" className={`${btn} px-3 text-xs`} disabled={i >= end} onClick={() => setI(end)}>{t('มากสุด')}</button>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {decline}
        <button
          type="button"
          data-tutorial={`prompt-${a.key}`}
          onClick={a.onClick}
          disabled={a.disabled}
          className="rounded-lg bg-gradient-to-b from-yellow-300 to-amber-500 px-5 py-2 text-sm font-black text-slate-950 shadow transition hover:brightness-110 active:scale-95 disabled:opacity-40"
        >
          {t('ยืนยัน {n} ใบ', { n: a.num! })}
        </button>
      </div>
    </div>
  );
}

/** ปุ่ม ? ท้ายแถบกลาง: แตะ = คำแนะนำ/ข้อความเต็มของจังหวะนี้ (แทนข้อความยาวในแถบเดิม) · แตะที่อื่น = ปิด */
function HelpButton({ text, down }: { text: string; /** กางลง: ทิศเดียวกับแผงกางของแถบ (ไม่บังการ์ดที่ต้องคลิก) */ down: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close, true);
    return () => document.removeEventListener('pointerdown', close, true);
  }, [open]);
  // ข้อความเปลี่ยน (จังหวะใหม่) = ปิดเอง
  useEffect(() => setOpen(false), [text]);
  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        data-prompt-help
        onClick={() => setOpen(!open)}
        title={t('คำแนะนำ')}
        className={`flex h-8 w-8 items-center justify-center rounded-full border-[1.5px] text-[15px] font-black transition ${open ? 'border-amber-300 text-amber-300' : 'border-slate-500 text-slate-300 hover:border-slate-300 hover:text-white'}`}
      >
        ?
      </button>
      {open && (
        <div
          className={`absolute right-0 z-40 w-[380px] max-w-[80vw] rounded-xl border-[1.5px] border-slate-400/45 bg-slate-950/97 px-3 py-2.5 text-[12.5px] leading-relaxed whitespace-pre-line text-slate-200 shadow-[0_8px_24px_rgba(0,0,0,0.6)] ${down ? 'top-full mt-2' : 'bottom-full mb-2'}`}
          style={{ animation: 'fx-chain-pop 0.2s ease-out both' }}
        >
          {text}
        </div>
      )}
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
        {playerLabel(fp as PlayerId)} {step === 'flashBeforeBlock' ? t('ก่อนประกาศป้องกัน') : t('ก่อนตัดสินการต่อสู้')} · {t('มีการ์ด/เอฟเฟกต์ที่ใช้ได้ {n} อย่าง', { n: n ?? '' })}
      </div>
      {names && <div className="text-xs font-bold text-cyan-200">{t('เอฟเฟกต์ Flash: {names} · แตะการ์ดนั้นเพื่อใช้', { names })}</div>}
      <div className="text-xs text-cyan-100">{t('การ์ดที่ใช้ได้มีกรอบสีฟ้า · ไม่ใช้ = กด PASS')}</div>
    </div>
  );
}

/** ปุ่มจบ Step / Pass ทรงแคปซูล อยู่ปลายขวาในแถบกลาง (ไม่ทับช่องบนกระดาน) — ไม่มีอะไรให้กดก็ไม่แสดง */
/** ป้ายเล็กบนปุ่มที่กดด้วยคลิกขวา / Space ได้ (ซ่อนบนจอสัมผัส: ไม่มีคลิกขวา) */
function ShortcutTag() {
  const touch = useLastInputTouch();
  if (touch) return null;
  return (
    <span title={t('คลิกขวาที่ไหนก็ได้ หรือกด Space')} className="ml-1.5 rounded bg-slate-950/60 px-1 py-px align-middle text-[9px] font-bold text-slate-300 ring-1 ring-white/20">
      {t('คลิกขวา')}
    </span>
  );
}

/** มือมุมขวาล่าง: ปุ่ม AUTO ย้ายจากมุมขวาล่างมาอยู่ข้างปุ่ม PASS (2VS2 / บทเรียน = ปุ่มมุมเดิม) */
function AutoPill({ compact }: { compact?: boolean }) {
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
      aria-label="AUTO"
      className={`h-7 shrink-0 rounded-full border-2 ${compact ? 'w-7 px-0' : 'px-2.5'} text-[11px] font-black transition disabled:cursor-default ${auto ? 'border-sky-300 bg-sky-900/60 text-sky-100' : 'border-slate-600 bg-slate-900/70 text-slate-500 hover:text-slate-300'}`}
      title={online ? t('Auto Pass (ออนไลน์เปิดตลอด)') : t('Auto Pass: Pass/ไม่ป้องกันให้เองเมื่อไม่มีอะไรใช้ได้')}
    >
      {compact ? 'A' : 'AUTO'}
    </button>
  );
}

/**
 * จอสัมผัสที่มีที่ว่างข้างกระดาน (มือถือแนวนอน): ปุ่มของแถบกลาง (PASS / ยืนยัน / ไม่ใช้ …) ย้ายมาเป็นปุ่มใหญ่ข้างขวาใต้นิ้วโป้ง
 * (ผู้เล่นรายงาน 2026-12-20: ปุ่มเล็ก กดผิด · วัดจริง PASS บนมือถือสูงแค่ ~12px) · ไม่มีที่ว่าง (iPad) = ปุ่มในแถบเดิมสูงขึ้น (index.css)
 * PASS / จบสเต็ป อยู่ล่างสุด เว้นห่างจากปุ่มอื่น = ไม่กดพลาด
 */
const DOCK_MIN = 230;
/** ความกว้างช่วงกลางแถบที่ใช้คิดขนาดปุ่มข้างจอ / แผงกางบนจอสัมผัส */
const DOCK_BAR = 856;
function useTouchDock(bar: React.RefObject<HTMLDivElement | null>): number {
  const zoom = useTouchZoom();
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el || zoom <= 1) return setW(0);
    const measure = () => {
      // แถบยาวเท่ากระดาน แต่ปุ่มข้างจอล้ำขอบกระดานได้: คิดจากช่วงกลางแถบ (DOCK_BAR) ไม่ใช่ขอบแถบ
      const r = el.getBoundingClientRect();
      const half = (Math.min(DOCK_BAR, el.offsetWidth) / 2) * (r.width / el.offsetWidth || 1);
      const free = window.innerWidth - (r.left + r.width / 2 + half) - 24;
      setW(free >= DOCK_MIN ? Math.round(Math.min(free, 340)) : 0);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [bar, zoom]);
  return w;
}
function TouchDock({ width, phase, actions, renderBtn }: { width: number; phase: PhaseBtn; actions: PromptAction[]; renderBtn: (a: PromptAction, wide?: boolean) => React.ReactNode }) {
  const zoom = useTouchZoom();
  if (!phase && actions.length === 0) return null;
  return createPortal(
    <div data-touch-dock className="fixed z-[44] flex flex-col gap-2.5" style={{ zoom, width: width / zoom, right: 12 / zoom, bottom: `calc((var(--corner, 48px) + 34px) / ${zoom})` }}>
      {actions.map((a) => renderBtn(a, true))}
      {phase && actions.length > 0 && <span className="h-1.5" />}
      <PhaseButton btn={phase} />
    </div>,
    portalRoot(),
  );
}

type PhaseBtn = { label: string; sub: string; onClick: () => void; shortcut?: true } | null;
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
      {btn.sub && <span className="text-sm leading-none">{btn.sub}</span>}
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
      <span>⚠ {tr(error)}</span>
      <button type="button" onClick={clearError} className="text-rose-200 hover:text-white">
        ✕
      </button>
    </div>
  );
}

/** การ์ดในรายการเลือก (หน้าต่าง Trash): ชี้เพื่อดูรายละเอียด · แตะ = หน้าขยายการ์ด / อัญเชิญ */
function PickCard({ cardId, disabled, onPick, note, fill }: { cardId: string; disabled?: boolean; onPick?: () => void; note?: React.ReactNode; /** กว้างเต็มช่อง (ตารางในแผง Trash) */ fill?: boolean }) {
  const state = useGame((s) => s.state);
  const hover = useGame((s) => s.hover);
  const c = state.cards[cardId]!;
  return (
    // ไม่ใช้ disabled: ปุ่มที่ disabled ไม่ส่ง mouse event ทำให้ชี้ดูรายละเอียดการ์ดไม่ได้ (เช่นการ์ดใน Trash)
    <button
      type="button"
      aria-disabled={disabled || !onPick}
      data-pick-card={cardId}
      // เลือกไม่ได้ (เช่นดูการ์ดใน Trash): แตะ = หน้าขยายการ์ด (เดิมปักไว้ที่แผงข้าง = จอสัมผัสไม่เห็นอะไร · ผู้เล่นรายงาน)
      onClick={() => (!disabled && onPick ? onPick() : useCardSheet.setState({ id: cardId }))}
      data-hover={cardId} onMouseEnter={() => hover(cardId)}
      onMouseLeave={() => hover(null)}
      className={`relative flex flex-col items-center gap-1 rounded-lg transition ${fill ? 'w-full p-1' : 'p-1.5'} ${onPick && !disabled ? 'hover:bg-yellow-300/20' : `cursor-zoom-in ${fill ? 'hover:bg-white/10' : ''}`} ${disabled ? 'opacity-35' : ''}`}
    >
      <div className={fill ? 'aspect-[5/7] w-full' : 'h-44 w-32'}>
        <CardFace def={db.get(c.cardNo)} foil={c.foil} />
      </div>
      {onPick && !disabled && <CardInfoButton cardId={cardId} className="top-0 right-0" />}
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
      chosenLabel={t('เลือกแล้ว ✓')}
      onPick={(id) => useGame.getState().togglePick(id)}
      title={`${tr(choice.prompt)} · ${owner === choice.player ? t('จากแทรช') : t('จากแทรชของ{player}', { player: playerLabel(owner) })} · ${t('เลือกแล้ว {n} ใบ', { n: picked.length })}`}
    />
  );
}

/** หัวพัดการ์ดที่แสดง (ต่อท้ายด้วยข้อความเลือก): ปกติ = "แสดงการ์ดจากเด็ค" · BS30 การ์ด Advent ต้นทาง (ใต้การ์ดบนสนาม) = ข้อความเลือกบอกอยู่แล้ว */
function revealFrom(player: PlayerId, step: string): string {
  if (step === 'discardAdventSource') return `${t('ใต้การ์ดบนสนาม')} · `;
  // ดูมือคู่แข่งแล้วเลือกทิ้ง (เทพมารคำราม / ฟีนิกซ์โกเล็ม ฯลฯ): การ์ดมาจากมือ ไม่ใช่เด็ค
  if (step === 'peekHandDiscard') return `${t('การ์ดในมือของ{player}', { player: playerLabel(opponentOf(player)) })} · `;
  return `${t('{player} แสดงการ์ดจากเด็ค', { player: playerLabel(player) })} · `;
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
    return <RevealFan owner={choice.player} cardIds={shown} title={`${revealFrom(choice.player, 'step' in choice ? choice.step.do : '')}${t('กำลังเลือก…')}`} />;
  }
  if (!blocking && choice?.kind === 'order') return <OrderPanel />;
  if (!blocking && choice?.kind === 'multiSummon') return <MultiPickFan />;
  if (!blocking && choice?.kind === 'arrange') return <ArrangeFan key={choice.cardIds.join('|')} />;
  // เลือกหลายใบจากแทรช (BS25 ดาร์คแมทเทอร์): พัดการ์ด คลิกเพื่อเลือก/เลิกเลือก แล้วยืนยันที่แถบคำสั่ง
  if (!blocking && choice?.kind === 'multiCard') {
    const owner = PLAYERS.find((p) => choice.candidates.length > 0 && choice.candidates.every((id) => teamTrash(state, p).includes(id)));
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
        title={`${tr(choice.prompt)} · ${t('มือของ{player}', { player: playerLabel(owner) })}`}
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
        title={`${revealFrom(choice.player, choice.step.do)}${choice.step.do === 'revealPickRestTrash' ? t('เลือก 1 ใบขึ้นมือ ที่เหลือลง Trash') : tr(choice.prompt)}`}
        onSkip={choice.optional ? () => choose(null) : undefined}
      />
    );
  }

  // การ์ดในแทรช: เรียงเป็นพัดบนกระดานเหมือนการ์ดที่เปิดจากเด็ค (ไม่บังกระดานด้วยหน้าต่าง)
  const trashOwner = PLAYERS.find((p) => choice.candidates.length > 0 && choice.candidates.every((id) => teamTrash(state, p).includes(id)));
  // เมจิคไทป์ [เพลง] บนฟิลด์ (และในแทรช): เรียงเป็นพัดเหมือนกัน
  const songOwner = PLAYERS.find(
    (p) => choice.candidates.length > 0 && choice.candidates.every((id) => teamTrash(state, p).includes(id) || (state.players[p].songs ?? []).includes(id)),
  );
  if (!trashOwner && songOwner) {
    return (
      <RevealFan
        owner={choice.player}
        cardIds={choice.candidates}
        candidates={choice.candidates}
        onPick={(id) => choose(id)}
        title={`${tr(choice.prompt)}${songOwner === choice.player ? '' : ` ${t('(ของ{player})', { player: playerLabel(songOwner) })}`}`}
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
        title={`${tr(choice.prompt)} · ${trashOwner === choice.player ? t('จากแทรช') : t('จากแทรชของ{player}', { player: playerLabel(trashOwner) })}`}
        onSkip={choice.optional ? () => choose(null) : undefined}
      />
    );
  }

  // การ์ดมาจากหลายโซน (เช่น "ในมือ/แทรช") / โซนอื่น ๆ: พัดบนกระดานเหมือนพัดอื่น (เจ้าของโปรเจกต์ 2026-12-19 เลือกแบบ 1 · เดิมหน้าต่างแบ่งกรอบตามโซน แตะ = เลือกทันที)
  // พัดเรียงตามโซน + ป้ายโซนบนการ์ด + เว้นช่องระหว่างโซน (RevealFan) · แตะ = เลือกค้าง → ยืนยันที่แถบกลาง
  const pickIds = choice.revealed ?? choice.candidates;
  const zoneNames = [...new Set(pickIds.map((id) => fanZoneOf(state, id)).filter(Boolean) as FanZone[])].sort((a, b) => FAN_ZONE[a].order - FAN_ZONE[b].order);
  return (
    <RevealFan
      owner={choice.player}
      cardIds={pickIds}
      candidates={choice.candidates}
      onPick={(id) => choose(id)}
      title={`${tr(choice.prompt)}${zoneNames.length > 1 ? ` · ${zoneNames.map((z) => FAN_ZONE[z].label).join(' / ')}` : ''}${choice.revealed ? ` · ${t('การ์ดที่ไม่ได้เลือกจะลง Trash')}` : ''}`}
      onSkip={choice.optional ? () => choose(null) : undefined}
      skipLabel={choice.skipLabel ? tr(choice.skipLabel) : undefined}
    />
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
    order.map((id, i) => [id, choice.where === 'top' ? (i === 0 ? t('1 · บนสุด') : `${i + 1}`) : i === n - 1 ? t('{n} · ล่างสุด', { n: i + 1 }) : `${i + 1}`]),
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
      skipLabel={t('ตามลำดับที่แสดง')}
      candidates={choice.cardIds}
      chosenIds={order}
      chosenLabels={labels}
      flatChosen
      onPick={toggle}
      title={`${choice.where === 'top' ? t('เรียงการ์ดกลับบนสุดเด็ค') : t('เรียงการ์ดไปใต้สุดเด็ค')}: ${t('คลิกตามลำดับ 1-{n}', { n })} (${choice.where === 'top' ? t('1 = บนสุด') : t('{n} = ล่างสุด', { n })}) · ${order.length}/${n}`}
      onConfirm={{ label: t('ยืนยัน'), disabled: order.length !== n, run: () => choose({ order }) }}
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
  const budgetText = budget === undefined ? '' : ` · ${t('คอสต์รวม {used}/{budget}', { used, budget })}`;
  return (
    <RevealFan
      owner={choice.player}
      cardIds={choice.revealed}
      candidates={candidates}
      chosenIds={m.picks}
      chosenLabel={t('เลือก ✓ อัญเชิญ')}
      onPick={multiToggle}
      title={
        choice.step.do === 'summonFromTrashBudget'
          ? `${t('เลือกการ์ดในแทรชที่จะอัญเชิญพร้อมกัน')}${budgetText}`
          : choice.step.do === 'summonFromHandFree'
          ? `${t('เลือกการ์ดในมือที่จะอัญเชิญพร้อมกัน')}${budget === undefined ? ` ${t('(สูงสุด {n} ใบ)', { n: String(choice.max) })}` : budgetText}`
          : `${t('{player} แสดงการ์ดจากเด็ค', { player: playerLabel(choice.player) })} · ${choice.max === null ? t('เลือกอัญเชิญได้กี่ใบก็ได้') : `${t('เลือกอัญเชิญได้สูงสุด {n} ใบ', { n: choice.max })}${choice.extra?.length ? ` (+ ${choice.extra.map((id) => shownName(db.get(state.cards[id]!.cardNo))).join(', ')})` : ''}`} · ${t('ที่เหลือไว้ใต้สุดเด็ค')}`
      }
    />
  );
}

/**
 * แผงอัญเชิญที่มุมสนามของผู้เลือก (มาตรฐานเดียวกันทุกการอัญเชิญด้วยเอฟเฟกต์: เบิร์ส / มือ / เด็ค / แทรช)
 * หน้าตาและปุ่มแบบเดียวกับแผงเล่นการ์ดจากมือ (PlayDialog.tsx · เจ้าของโปรเจกต์ 2026-12-25): ช่อง Lv · ช่องโซลคอร์ · ปุ่มทองท้ายแผง
 * คลิก Core บนกระดานปรับเองได้ตลอด · ปุ่มยืนยัน/ไม่จ่าย/ย้อนกลับอยู่ในแผงนี้ที่เดียว (แถบกลางมีแค่ข้อความ ยกเว้นในบทเรียน)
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
  return <SummonPanelBox player={c.player} state={state} cardId={cardId} selected={selected} min={min} pay={pay} tax={tax} />;
}

function SummonPanelBox({ player, state, cardId, selected, min, pay, tax }: { player: PlayerId; state: GameState; cardId: string; selected: string[]; min: number; pay: number | null; /** สิงโตควันม่วง: Core ที่เลือก tax ดวงแรกจ่ายคอสต์เพิ่ม */ tax: number }) {
  const { choose, multiNext, multiBack, hover } = useGame.getState();
  const multi = useGame((s) => s.multi);
  const ref = useRef<HTMLDivElement>(null);
  const h = usePanelHeight(ref, 210);
  const w = usePanelWidth();
  const style = fitPanel(usePanelStyle(player, w, h), h);

  const choice = state.choice!;
  const def = levelDef(state, db, cardId);
  const p = state.players[player];
  // "Lv คอสต์ +N" จากเอฟเฟกต์คู่แข่ง (อาเมะโอชิโนะมิโคโตะ): ต้องวาง Core เพิ่มต่อเลเวล ไม่งั้นลงมาแล้วสูญสลาย
  const boost = summonLevelCostBoost(state, db, cardId);
  const placed = Math.max(0, selected.length - tax);
  const lv = levelOf(def, placed - boost);
  // Core ที่ดึงจากการ์ดบนสนาม: การ์ดที่ Core เหลือไม่ถึง Lv1 จะสูญสลาย
  const depleting = p.field.filter((id) => {
    const c = state.cards[id]!;
    const d = db.get(c.cardNo);
    if (!isSpiritLike(d) || !c.cores.some((x) => selected.includes(x))) return false;
    return levelOf(levelDef(state, db, id), c.cores.filter((x) => !selected.includes(x)).length - summonLevelCostBoost(state, db, id)) === 0;
  });
  const reserveUsed = p.reserve.filter((id) => selected.includes(id)).length;

  // โซลคอร์: อยู่ในกองที่เลือกให้อัตโนมัติได้ (รีเสิร์ฟ) หรือผู้เล่นคลิกมาจากการ์ดบนสนามแล้ว
  const free = autoCores(state, player, Infinity, multiAssigned(state, multi)).filter((id) => canSelectCore(state, null, id, multi));
  const isSoul = (id: string) => state.cores[id]!.isSoul;
  const soul = selected.find(isSoul) ?? free.find(isSoul);
  const at = soul ? selected.indexOf(soul) : -1;
  // tax ดวงแรกของที่เลือก = จ่าย · ที่เหลือ = วางบนการ์ด
  const soulUse: SoulUse = at < 0 ? 'keep' : pay !== null || at < tax ? 'pay' : 'place';
  /** จัดโซลคอร์ในชุดที่เลือก โดยจำนวนเท่าเดิม (เก็บไว้ = ใช้ Core ธรรมดาในรีเสิร์ฟแทน) · ทำไม่ได้ = null */
  const withSoul = (list: string[], use: SoulUse): string[] | null => {
    if (!soul) return null;
    const normal = list.filter((id) => id !== soul);
    for (const id of free) if (normal.length < list.length && id !== soul && !normal.includes(id)) normal.push(id);
    if (use === 'keep') return normal.length === list.length ? normal : null;
    const rest = normal.slice(0, Math.max(0, list.length - 1));
    if (use === 'pay') return [soul, ...rest];
    return rest.length >= tax ? [...rest, soul] : null;
  };
  const size = Math.max(selected.length, pay ?? min);
  const base = selected.length === size ? selected : [...selected, ...free.filter((id) => !selected.includes(id))].slice(0, size);
  const soulOptions = (
    [
      { id: 'keep', label: t('เก็บไว้'), show: true },
      { id: 'pay', label: t('จ่ายคอสต์'), show: (pay ?? tax) > 0 },
      { id: 'place', label: t('วางบนการ์ด'), show: pay === null },
    ] as { id: SoulUse; label: string; show: boolean }[]
  )
    .filter((o) => o.show)
    .map((o) => ({ ...o, cores: withSoul(base, o.id) }));
  const setCores = (cores: string[]) => useGame.setState({ selectedCores: cores });
  /** เลือก Lv: ใช้ Core ในรีเสิร์ฟให้พอดี · โซลคอร์ยังอยู่ช่องเดิม */
  const pickLevel = (need: number) => {
    const auto = free.slice(0, need + tax);
    setCores((soulUse === 'keep' ? null : withSoul(auto, soulUse)) ?? auto);
  };

  const sources = (list: { cardId: string }[]) => [...new Set(list.map((x) => cardName(state, x.cardId)))].join(', ');
  const last = choice.kind === 'multiSummon' && multi ? multi.index + 1 >= multi.picks.length : true;
  const stay = choice.kind === 'placeCores' && choice.step.do === 'placeCores' && !!(choice.step.noSummon || choice.step.clone);
  const missing = (pay ?? min) - selected.length;
  const ok = pay !== null ? missing === 0 : missing <= 0;
  const confirm = () => (choice.kind === 'multiSummon' ? multiNext() : choose({ pay: selected }));
  const confirmLabel =
    missing > 0
      ? t('เลือก Core อีก {n} ดวง', { n: missing })
      : pay !== null
        ? missing < 0
          ? t('เลือกเกิน {n} ดวง', { n: -missing })
          : t('จ่าย {n}', { n: pay })
        : choice.kind === 'multiSummon' && multi
          ? last
            ? t('ลงสนาม {n} ใบ', { n: multi.picks.length })
            : t('ถัดไป')
          : stay
            ? t('วาง {n} ดวง', { n: selected.length })
            : t('อัญเชิญ');
  const notes = [
    // Reserve ไม่พอ = ปุ่ม Lv กดไม่ได้ทั้งแถว: บอกให้ชัดว่าต้องคลิก Core บนการ์ดของเรา (ผู้เล่นรายงาน 86.16.7 "เลือกคอร์ไม่ได้")
    !stay && missing > 0 && free.length < (pay ?? min) && t('Core ใน Reserve ไม่พอ: คลิก Core ที่เรืองแสงบนการ์ดของเราในสนาม'),
    tax > 0 && t('จ่ายคอสต์เพิ่ม {tax} ({sources}) · Core {n}/{tax} ดวงแรกลงแทรช', { tax, sources: sources(effectSummonTax(state, db, cardId).sources), n: Math.min(selected.length, tax) }),
    pay === null && boost > 0 && t('Lv คอสต์ +{boost} ({sources}): Lv1 ต้องวาง {n} ดวง', { boost, sources: sources(levelBoostSources(state, db, cardId)), n: minCores(def) + boost }),
  ].filter((x): x is string => !!x);

  return (
    <div className="pointer-events-none fixed inset-y-0 left-0 right-[var(--sidebar)] z-[38]">
      <div ref={ref} data-summon-panel className="hud-panel pointer-events-auto absolute flex gap-3 rounded-xl p-3" style={{ ...style, width: w }}>
        <div className="h-34 w-24 shrink-0" data-hover={cardId} onMouseEnter={() => hover(cardId)} onMouseLeave={() => hover(null)}>
          <CardFace def={def} level={pay === null && lv > 0 ? lv : undefined} foil={foilOf(cardId)} />
        </div>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 text-[13px] text-slate-200">
          <div data-panel-body className="flex min-h-0 flex-col gap-2 overflow-y-auto p-px pb-0.5">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-emerald-300">
                  {playerLabel(player)} · {stay ? t('วางบนการ์ด') : t('อัญเชิญ')}
                  {choice.kind === 'multiSummon' && multi && <span className="ml-1 text-yellow-300">[{t('ใบที่ {n}/{total}', { n: multi.index + 1, total: multi.picks.length })}]</span>}
                </div>
                <div className="truncate text-lg leading-snug font-black text-white" title={shownName(def)}>{shownName(def)}</div>
              </div>
              {(pay ?? tax) > 0 && (
                <div className="flex shrink-0 flex-col items-center rounded-lg bg-slate-950/70 px-3 py-1 ring-1 ring-rose-300/40">
                  <span className="text-[11px] leading-none font-bold text-slate-300">{t('คอสต์')}</span>
                  <b className="text-2xl leading-none text-rose-300">{pay ?? tax}</b>
                </div>
              )}
            </div>
            <div className="text-sm">
              <span className="text-slate-300">{t('Reserve {n} ดวง', { n: p.reserve.length })}</span>
              {reserveUsed > 0 && <b className="text-white"> → {t('เหลือ {n}', { n: p.reserve.length - reserveUsed })}</b>}
              {pay !== null && !(choice.kind === 'payCost' && choice.step.do === 'payForSummon' && choice.step.braveOnto) && <span className="text-slate-400"> · {t('ถัดไป: วาง Core')}</span>}
              {isCoarsePointer() && <span className="text-xs text-slate-400"> · {t('ปรับเอง: คลิก Core บนกระดาน')}</span>}
            </div>
            {pay === null && (
              <div className="flex gap-1.5">
                {def.levels.map((l) => {
                  const need = l.cores + boost;
                  return <LevelTile key={l.level} level={l.level} need={need} bp={bpOf(def, l.cores)} on={lv === l.level} disabled={lv !== l.level && free.length < need + tax} onClick={() => pickLevel(need)} />;
                })}
              </div>
            )}
            {soul && (
              <SoulBox>
                {soulOptions.map((o) => (
                  <SoulSlot key={o.id} use={o.id} label={o.label} on={soulUse === o.id} disabled={soulUse !== o.id && !o.cores} cost={pay ?? tax} def={def} onClick={() => soulUse !== o.id && o.cores && setCores(o.cores)} />
                ))}
              </SoulBox>
            )}
            {pay === null && lv === 0 && (
              <div className="font-bold text-rose-300">
                {t('ยังไม่ถึง Lv1')}
                {boost > 0 && selected.length >= min ? ` ${t('(จะสูญสลายทันที)')}` : ''}
              </div>
            )}
            {notes.map((n) => (
              <div key={n} className="font-bold text-amber-300">
                {n}
              </div>
            ))}
            {depleting.length > 0 && <div className="font-bold text-rose-300">{t('{cards} จะสูญสลาย', { cards: depleting.map((id) => cardName(state, id)).join(', ') })}</div>}
            {/* จอสัมผัส: อยู่ท้ายบรรทัด Reserve แทน (แผงสูงจนทับแถบกลาง · เหมือนแผงเล่นการ์ด) */}
            <div className="text-xs text-slate-400" hidden={isCoarsePointer()}>
              {t('ปรับเอง: คลิก Core บนกระดาน')}
            </div>
          </div>
          <div data-panel-actions className="mt-auto flex shrink-0 items-stretch gap-2">
            {pay !== null && (
              <button type="button" onClick={() => choose(null)} className={`${BTN.secondary} min-h-10 shrink-0 !px-4 !py-1 text-sm`}>
                {t('ไม่จ่าย')}
              </button>
            )}
            {choice.kind === 'multiSummon' && (
              <button type="button" onClick={multiBack} className={`${BTN.secondary} min-h-10 shrink-0 !px-4 !py-1 text-sm`}>
                {t('ย้อนกลับ')}
              </button>
            )}
            <button type="button" data-summon-confirm disabled={!ok} onClick={confirm} className={`${BTN.primary} min-h-10 min-w-0 flex-1 !px-3 !py-1 text-base`}>
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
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
          <div className="text-xs text-slate-400">{t('{player} · เอฟเฟกต์ {n} อันเกิดพร้อมกัน', { player: playerLabel(choice.player), n: choice.effects.length })}</div>
          <div className="text-lg font-black text-white">{t('เรียงลำดับเอฟเฟกต์')}</div>
          <div className="text-xs text-slate-400">{t('แตะการ์ดตามลำดับที่จะให้ทำงาน (1 → {n}) แตะซ้ำเพื่อแก้ แล้วกดยืนยัน', { n: entries.length })}</div>
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          {entries.map(({ eff, indices }, k) => {
            const card = state.cards[eff.sourceId]!;
            const def = db.get(card.cardNo);
            // การ์ดในมือ/เบิร์สของอีกฝ่าย: เจ้าของเทิร์นเรียงลำดับได้ แต่ไม่เห็นว่าเป็นใบไหน (ผู้เล่นรายงาน 86.16.7: มาจิกโรป)
            const secret = faceDownToMe(state, eff.sourceId);
            const text = secret ? t('เอฟเฟกต์จากการ์ดที่ยังไม่เปิดเผย') : eff.source === null ? '' : effectText(def, eff.source, (def.effects as { text: string }[])[eff.source]?.text ?? '');
            const no = seq.indexOf(k);
            return (
              <button
                key={k}
                type="button"
                data-tutorial={`order-${k}`}
                onClick={() => tap(k)}
                data-hover={secret ? undefined : eff.sourceId} onMouseEnter={() => !secret && hover(eff.sourceId)}
                onMouseLeave={() => hover(null)}
                className={`group relative flex w-64 cursor-pointer gap-2 rounded-lg bg-slate-900/90 p-2 text-left ring-2 transition hover:-translate-y-1 ${
                  no >= 0 ? 'ring-amber-300 shadow-[0_0_18px_rgba(252,211,77,0.45)]' : 'ring-fuchsia-400/60 hover:ring-fuchsia-300 hover:shadow-[0_0_20px_rgba(232,121,249,0.5)]'
                }`}
              >
                {no >= 0 && (
                  <span className="absolute -top-3 -left-3 z-10 grid size-8 place-items-center rounded-full bg-amber-300 text-base font-black text-slate-900 shadow-lg ring-2 ring-slate-900">{no + 1}</span>
                )}
                <div className="h-24 w-[4.3rem] shrink-0">
                  {secret ? <CardBack /> : <CardFace def={def} size="xs" foil={foilOf(eff.sourceId)} />}
                </div>
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-bold text-white">{secret ? t('การ์ดของ{player}', { player: playerLabel(card.owner) }) : shownName(def)}</span>
                    {indices.length > 1 && (
                      <span className="shrink-0 rounded-full bg-amber-400 px-1.5 text-[11px] font-black text-slate-900" title={t('เกิดขึ้น {n} ครั้ง (ผลเหมือนกัน ทำงานต่อกัน)', { n: indices.length })}>
                        ×{indices.length}
                      </span>
                    )}
                  </span>
                  <span className="line-clamp-4 text-xs text-slate-300">{text}</span>
                  <span className={`mt-auto rounded px-1.5 py-0.5 text-center text-xs font-black ${no >= 0 ? 'bg-amber-300 text-slate-900' : 'bg-fuchsia-500 text-white group-hover:bg-fuchsia-400'}`}>
                    {no >= 0 ? t('ลำดับที่ {n}', { n: no + 1 }) : t('เลือกเป็นลำดับที่ {n}', { n: seq.length + 1 })}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
        <div className="flex justify-center gap-2">
          <button type="button" className={BTN.secondary} data-tutorial="order-default" onClick={() => submit(entries.map((_, i) => i))}>
            {t('ตามลำดับที่แสดง')}
          </button>
          <button
            type="button"
            disabled={!done}
            data-tutorial="order-confirm"
            className={`${BTN.primary} ${done ? '' : 'cursor-not-allowed opacity-50'}`}
            onClick={() => done && submit(seq)}
          >
            {t('ยืนยันลำดับ')}
            {done ? '' : ` (${seq.length}/${entries.length})`}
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
  const viewer = useGame(viewPlayer);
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
  if (!player || ids.length === 0) return null;
  // ระหว่างแอนิเมชัน / กำลังเล่นการ์ด = พัดดูอย่างเดียว (อ่านการ์ดได้ · ใช้ไม่ได้) · เดิมพัดหายทั้งหมด = แตะโซนนอกมือช่วงการต่อสู้แล้วไม่ขึ้นอะไร (ผู้เล่นรายงาน)
  const choiceIds = busy ? [] : ids.filter((id) => isChoiceCandidate(state, id) || isMultiCardCandidate(state, id));
  const opts = Object.fromEntries(ids.map((id) => [id, busy || choiceIds.length ? [] : playOptions(state, id)]));
  const candidates = choiceIds.length ? choiceIds : ids.filter((id) => opts[id]!.length > 0);
  const menuRect = menu ? document.querySelector(`[data-reveal-card="${menu}"]`)?.getBoundingClientRect() : null;
  return (
    <>
      <RevealFan
        // ดูอย่างเดียว (นอกมือของคู่แข่ง): กางฝั่งเรา = อยู่ในจอเสมอ อ่านง่าย
        owner={candidates.length ? player : viewer}
        cardIds={ids}
        candidates={candidates}
        chosenIds={state.choice?.kind === 'multiCard' ? picked : undefined}
        chosen={menu}
        flatChosen
        chosenLabel={t('เลือกวิธีใช้ ▾')}
        // ใช้ไม่ได้สักใบ (ของคู่แข่ง / ยังไม่ถึงจังหวะ) = พัดดูอย่างเดียว: การ์ดไม่หรี่ · แตะ = เปิดรายละเอียด
        onPick={candidates.length === 0 ? undefined : (id) => {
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
        pickLabel={choiceIds.length ? t('คลิกเพื่อเลือก') : t('แตะเพื่อใช้')}
        title={`${controls(useGame.getState(), player) ? t('นอกมือ') : t('นอกมือของ{player}', { player: playerLabel(player) })} ${t('{n} ใบ', { n: ids.length })}${candidates.length ? '' : ` · ${t('ตอนนี้ยังใช้ไม่ได้')}`}`}
        onSkip={close}
        skipLabel={t('ปิด')}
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
      pickLabel={t('แตะเพื่ออัญเชิญ')}
      title={t('อัญเชิญจาก Trash ได้ {n} ใบ', { n: ids.length })}
      onSkip={close}
      skipLabel={t('ปิด')}
      onConfirm={{
        label: t('ดูทั้งกอง'),
        disabled: false,
        run: () => {
          close();
          useGame.getState().openTrash(player);
        },
      }}
    />
  );
}

/**
 * ดูการ์ดใน Trash: แผงแถบข้างจอ (เจ้าของโปรเจกต์ 2026-12-24 · เดิมหน้าต่างกลางจอบังสนาม)
 *  ของเรา = ขอบขวา (แผงรายละเอียดการ์ดอยู่ซ้ายบนตามเดิม) · คู่แข่ง = ขอบซ้าย (แผงรายละเอียดย้ายไปขวา: SideInspector)
 *  กว้างตามที่ว่างข้างกระดาน (240–320) · ตาราง 2 คอลัมน์ ใหม่สุดอยู่บน · กดนอกแผง = ปิด (การกดนั้นทำงานต่อตามปกติ)
 */
export function TrashDialog() {
  const state = useGame((s) => s.state);
  const player = useGame((s) => s.trashView);
  /** 2VS2: ดูแทรชของคนที่สองของทีม (ช่องแทรชของเพื่อน / คู่แข่งคนที่ 2) */
  const partner = useGame((s) => s.trashViewPartner);
  const openTrash = useGame((s) => s.openTrash);
  const openPlay = useGame((s) => s.openPlay);
  const mine = useGame((s) => !!player && controls(s, player) && !s.trashViewPartner);
  const busy = useGame((s) => !!s.state.choice || isFxBlocking(s.fx));
  const bottom = useGame(viewPlayer);
  const left = !!player && player !== bottom;
  const panelRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(300);
  useLayoutEffect(() => {
    if (!player) return;
    const measure = () => {
      const mats = [...document.querySelectorAll('[data-mat]')].map((e) => e.getBoundingClientRect());
      if (mats.length === 0) return setWidth(300);
      const gap = left ? Math.min(...mats.map((r) => r.left)) : window.innerWidth - Math.max(...mats.map((r) => r.right));
      setWidth(Math.round(Math.max(240, Math.min(320, gap - 16))));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [player, left]);
  useEffect(() => {
    if (!player) return;
    const onDown = (e: PointerEvent) => {
      const el = e.target as Element | null;
      if (!el || panelRef.current?.contains(el)) return;
      // ช่อง Trash ใบเดิม: ให้การคลิกของช่องสลับเปิด/ปิดเอง
      if (el.closest(`[data-trash="${player}"]`)) return;
      // หน้าขยายการ์ดที่เปิดจากแผงนี้ (แตะการ์ด) ไม่ปิดแผง
      if (useCardSheet.getState().id) return;
      useGame.getState().openTrash(null);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [player]);
  if (!player) return null;
  const cards = (partner ? (state.players[player].partner ?? state.players[player]) : state.players[player]).trashCards;
  // อัญเชิญจากแทรชได้ (ร็อคแฮนด์ / มุเมอิ)
  const summonable = (id: string) => mine && !busy && !state.winner && !!trashSummonRule(state, db, player, id);
  const ownerName = partner ? t('คนที่สองของทีม') : playerLabel(player);
  return (
    <div
      ref={panelRef}
      data-trash-panel={player}
      className={`fixed top-[84px] z-[45] flex flex-col rounded-2xl border-[1.5px] border-slate-400/45 bg-slate-950/92 shadow-[0_10px_40px_rgba(0,0,0,0.7)] ${left ? 'bottom-[112px] left-2.5' : 'right-2.5 bottom-[76px]'}`}
      style={{ width, animation: `${left ? 'lobby-in-left' : 'lobby-in-right'} 0.25s ease-out both` }}
    >
      <div className="flex items-center gap-2 border-b border-slate-700/80 px-3 pt-2.5 pb-2">
        <b className="text-[15px] font-black tracking-wide text-white">TRASH</b>
        <span title={t('Trash ของ{player}', { player: ownerName })} className={`min-w-0 truncate rounded-md px-2 py-px text-[11px] font-black ${left ? 'bg-rose-500 text-white' : 'bg-sky-400 text-slate-950'}`}>
          {ownerName}
        </span>
        <span className="ml-auto shrink-0 text-xs font-bold text-slate-400">{t('{n} ใบ', { n: cards.length })}</span>
        <button
          type="button"
          data-touch-close
          onClick={() => openTrash(null)}
          title={t('ปิด')}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-800 font-black text-slate-300 hover:bg-rose-600 hover:text-white"
        >
          ✕
        </button>
      </div>
      <div className="px-3 pt-1.5 text-[11px] text-slate-400">{left ? t('ใหม่สุดอยู่บน · ชี้การ์ด = ดูรายละเอียดทางขวา') : t('ใหม่สุดอยู่บน · ชี้การ์ด = ดูรายละเอียดทางซ้าย')}</div>
      {cards.length === 0 ? (
        <p className="p-3 text-sm text-slate-500">{t('ยังไม่มีการ์ดใน Trash')}</p>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-2 content-start gap-1 overflow-y-auto overscroll-contain px-2 pt-1.5 pb-2">
          {[...cards].reverse().map((id) =>
            summonable(id) ? (
              <PickCard
                key={id}
                cardId={id}
                fill
                onPick={() => {
                  openTrash(null);
                  openPlay(id, 'summon');
                }}
                note={<span className="font-bold text-purple-300">{t('แตะเพื่ออัญเชิญ')}</span>}
              />
            ) : (
              <PickCard key={id} cardId={id} fill />
            ),
          )}
        </div>
      )}
    </div>
  );
}


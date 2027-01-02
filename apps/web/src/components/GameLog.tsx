import { t } from '../i18n';
import { cardName, effectText } from '../i18n/cards';
import { useEffect, type ReactNode } from 'react';
import type { TextEffect } from '@bs/cards';
import type { GameEvent, GameState, PlayerId } from '@bs/engine';
import { formatEvent, playerLabel } from '../format';
import { db, isFxBlocking, useGame } from '../store';
import { setTouchInspected, useLastInputTouch } from '../touch';
import { facedCard, facesOf, type Faces } from '../logFaces';
import { CardBack, CardFace } from './CardFace';

/**
 * Log แบบบัตรเหตุการณ์ (เจ้าของโปรเจกต์ขอ: แสดงแบบ Chain)
 * อ่าน `state.log` แล้วจัดกลุ่ม: เอฟเฟกต์ที่ทำงาน (effectResolving) = บัตร 1 ใบ + ผลที่เกิดตามมา (ทำลาย / เด้ง / BP / ทิ้งเด็ค ฯลฯ)
 * การต่อสู้ = บัตรโจมตี → ป้องกัน → ผล · การกระทำทั่วไป (อัญเชิญ / วางเน็กซัส) = บัตรเล็ก · ที่เหลือ = บรรทัดเล็ก
 * ผลที่ตามมาหลังเอฟเฟกต์เริ่มทำงาน = ของเอฟเฟกต์นั้น (จนกว่าจะมีเอฟเฟกต์ใหม่ / ผ่าน Flash / เปลี่ยนสเต็ป)
 */

type Tone = 'bad' | 'good' | 'info' | 'mute';
/** ผลหนึ่งบรรทัดใต้บัตร: ข้อความ + การ์ดที่เกี่ยวข้อง (null = การ์ดคว่ำ) */
interface Item {
  key: string;
  label: string;
  tone: Tone;
  cards: (string | null)[];
  after?: string;
}
interface Card {
  kind: 'card';
  id: number;
  cardId: string;
  player: PlayerId;
  tag: string;
  tagTone: 'effect' | 'magic' | 'burst' | 'attack' | 'block' | 'summon' | 'nexus';
  lines: number[];
  items: Item[];
  /** การ์ดที่เปิดให้เห็นในกลุ่มนี้ (หยิบขึ้นมือแล้วแสดงหน้าได้) */
  revealed: Set<string>;
  /** หน้าการ์ดตอนเกิดเหตุการณ์ (ออนไลน์: ตอนนี้อาจถูกปิดแล้ว) */
  faces: Faces;
}
type Row = Card | { kind: 'turn'; id: number; text: string } | { kind: 'line'; id: number; text: string; cards?: (string | null)[]; faces?: Faces };

/** การ์ดของ owner ที่คนดูจอนี้ไม่ควรเห็น (มือ/จั่ว): ออนไลน์ / บอท / รีเพลย์ · เล่นเครื่องเดียว = เห็นหมด */
function secretFor(st: ReturnType<typeof useGame.getState>, owner: PlayerId): boolean {
  if (st.replay) return !st.replay.reveal && owner !== st.replay.me;
  if (st.online) return !!st.online.spectator || owner !== st.online.me;
  if (st.botSeat) return owner === st.botSeat;
  return false;
}

/** บรรทัดเอฟเฟกต์ของเหตุการณ์ (source null = เมจิค/เบิร์ส: ดูจากเหตุการณ์ก่อนหน้า) */
function effectLines(log: GameEvent[], at: number, cardId: string, source: number | null): number[] {
  if (source !== null) return [source];
  const card = facedCard(useGame.getState().state, cardId, facesOf(log[at]!));
  if (!card) return [];
  const effects = db.get(card.cardNo).effects as TextEffect[];
  const idx = (pred: (e: TextEffect) => boolean) => effects.map((e, i) => (pred(e) ? i : -1)).filter((i) => i >= 0);
  for (let i = at; i >= Math.max(0, at - 12); i--) {
    const e = log[i]!;
    if (e.type === 'burstActivated' && e.cardId === cardId) return idx((x) => x.timing === 'burst');
    if (e.type === 'accelUsed' && e.cardId === cardId) return idx((x) => /Accel/.test(x.keyword ?? ''));
    if (e.type === 'magicUsed' && e.cardId === cardId) {
      const t = idx((x) => x.timing === e.timing);
      return t.length ? t : idx((x) => x.timing !== 'burst');
    }
  }
  return idx((x) => x.timing !== 'burst');
}

const bp = (n: number) => (n > 0 ? `BP +${n.toLocaleString()}` : `BP ${n.toLocaleString().replace('-', '−')}`);

export function buildRows(state: GameState, secret: (owner: PlayerId) => boolean, hideEnd: boolean): Row[] {
  const log = state.log;
  const rows: Row[] = [];
  let cur: Card | null = null;
  let battle: Card | null = null;
  let id = 0;
  const owner = (cid: string) => state.cards[cid]?.owner ?? 'p1';
  /** หน้าการ์ดของเหตุการณ์ที่กำลังอ่าน */
  let now: Faces = {};
  const newCard = (c: Omit<Card, 'kind' | 'id' | 'items' | 'revealed' | 'lines' | 'faces'> & { lines?: number[] }): Card => {
    const card: Card = { kind: 'card', id: id++, items: [], revealed: new Set(), lines: [], faces: { ...now }, ...c };
    rows.push(card);
    return card;
  };
  /** ผลใต้บัตร: ผลเดียวกันติดกัน = รวมการ์ดไว้บรรทัดเดียว */
  const add = (into: Card | null, label: string, tone: Tone, cards: (string | null)[], after?: string) => {
    const target = into ?? cur ?? battle;
    if (!target) {
      // ไม่มีบัตรรองรับ: บรรทัดเล็ก
      rows.push({ kind: 'line', id: id++, text: label + (after ? ` ${after}` : ''), ...(cards.length ? { cards: [...cards], faces: now } : {}) });
      return;
    }
    Object.assign(target.faces, now);
    const last = target.items[target.items.length - 1];
    if (last && last.label === label && last.after === after && last.tone === tone) {
      last.cards.push(...cards);
      return;
    }
    target.items.push({ key: `${target.id}-${target.items.length}`, label, tone, cards: [...cards], ...(after ? { after } : {}) });
  };
  const fresh = () => !!cur && cur.items.length === 0;

  for (let i = 0; i < log.length; i++) {
    const e = log[i]!;
    now = facesOf(e) ?? {};
    switch (e.type) {
      case 'turnStarted':
        cur = null;
        battle = null;
        rows.push({ kind: 'turn', id: id++, text: t('เทิร์น {n}: {player}', { n: e.turn, player: playerLabel(e.player) }) });
        break;
      case 'gameRestarted':
        cur = null;
        battle = null;
        rows.push({ kind: 'line', id: id++, text: t('เริ่มเกมใหม่ตั้งแต่เทิร์น 1: {player} เริ่มก่อน', { player: playerLabel(e.firstPlayer) }), cards: [e.cardId] });
        break;
      case 'gameStarted':
        rows.push({ kind: 'line', id: id++, text: t('เริ่มเกม: {player} เริ่มก่อน', { player: playerLabel(e.firstPlayer) }) });
        break;
      case 'phaseChanged':
      case 'battleEnded':
      case 'noBlock':
        cur = null;
        if (e.type === 'noBlock' && battle) add(battle, t('ไม่ป้องกัน'), 'mute', []);
        if (e.type === 'battleEnded' || e.type === 'phaseChanged') battle = null;
        break;
      case 'flashPassed':
        cur = null;
        break;
      case 'effectResolving': {
        // Accel: บัตร Accel มีแค่บรรทัดจ่ายคอสต์ = เอฟเฟกต์ของมันเอง ไม่แยกอีกบัตร
        if ((fresh() || log[i - 1]?.type === 'accelUsed') && cur!.cardId === e.cardId) {
          cur!.lines = effectLines(log, i, e.cardId, e.source);
          break;
        }
        cur = newCard({ cardId: e.cardId, player: e.player, tag: t('เอฟเฟกต์'), tagTone: 'effect', lines: effectLines(log, i, e.cardId, e.source) });
        break;
      }
      case 'activated':
        cur = newCard({ cardId: e.from ?? e.cardId, player: e.player, tag: 'Flash', tagTone: 'effect', lines: [e.source] });
        break;
      case 'magicUsed':
        if (fresh() && cur!.cardId === e.cardId) {
          cur!.tag = e.timing === 'flash' ? 'Magic · Flash' : 'Magic';
          cur!.tagTone = 'magic';
          add(cur, t('ใช้ Magic (จ่าย {n})', { n: e.paid }), 'mute', []);
          break;
        }
        cur = newCard({ cardId: e.cardId, player: e.player, tag: e.timing === 'flash' ? 'Magic · Flash' : 'Magic', tagTone: 'magic', lines: effectLines(log, i, e.cardId, null) });
        add(cur, t('ใช้ Magic (จ่าย {n})', { n: e.paid }), 'mute', []);
        break;
      case 'accelUsed':
        cur = newCard({ cardId: e.cardId, player: e.player, tag: 'Accel', tagTone: 'magic', lines: effectLines(log, i, e.cardId, null) });
        add(cur, t('จ่ายคอสต์ {n}', { n: e.paid }), 'mute', []);
        break;
      case 'burstActivated':
        cur = newCard({ cardId: e.cardId, player: e.player, tag: 'Burst', tagTone: 'burst', lines: effectLines(log, i, e.cardId, null) });
        break;
      case 'summoned':
        if (e.from || cur) {
          add(null, e.from === 'burst' ? t('อัญเชิญ (จากเบิร์ส)') : t('อัญเชิญ'), 'good', [e.cardId]);
        } else {
          battle = null;
          const c = newCard({ cardId: e.cardId, player: e.player, tag: e.quick ? t('อัญเชิญ · Quick') : t('อัญเชิญ'), tagTone: 'summon' });
          add(c, t('จ่ายคอสต์ {n}', { n: e.paid }), 'mute', []);
          cur = null;
        }
        break;
      case 'nexusDeployed': {
        const c = newCard({ cardId: e.cardId, player: e.player, tag: t('วาง Nexus'), tagTone: 'nexus' });
        add(c, t('จ่ายคอสต์ {n}', { n: e.paid }), 'mute', []);
        cur = null;
        break;
      }
      case 'attackDeclared':
        cur = null;
        battle = newCard({ cardId: e.attackerId, player: owner(e.attackerId), tag: t('โจมตี'), tagTone: 'attack' });
        // ภาษีโจมตี (No.26 แคพิทัลแคพิทัล ฯลฯ): engine จดเป็น staticApplied → coresMoved → attackDeclared ติดกัน
        {
          const paid = log[i - 1];
          const src = log[i - 2];
          if (paid?.type === 'coresMoved' && src?.type === 'staticApplied') {
            add(battle, t('{player} ส่งคอร์รีเสิร์ฟ {n} เม็ดลงแทรชเพื่อโจมตี', { player: playerLabel(paid.player), n: paid.count }), 'info', [src.cardId]);
          }
        }
        break;
      case 'blockDeclared':
        cur = null;
        if (battle) add(battle, t('ถูกป้องกันโดย'), 'info', [e.blockerId]);
        else rows.push({ kind: 'line', id: id++, text: formatEvent(e, state) ?? '' });
        break;
      case 'lifeLost':
        if (e.attack && battle) add(battle, t('{player} เสียไลฟ์ {n}', { player: playerLabel(e.player), n: e.amount }), 'bad', []);
        else add(null, t('{player} เสียไลฟ์ {n}', { player: playerLabel(e.player), n: e.amount }), 'bad', []);
        break;
      case 'lifeGained':
        add(null, t('{player} ได้ไลฟ์ {n}', { player: playerLabel(e.player), n: e.amount }), 'good', []);
        break;
      case 'destroyed': {
        const verb = e.stays ? t('ถูกทำลายแต่คงอยู่') : t('ถูกทำลาย');
        // ผลการต่อสู้: ผู้ชนะเป็นต้นเหตุ (ไม่มีเอฟเฟกต์ที่กำลังทำงาน)
        if (!cur && battle && e.bySource && e.bySource !== e.cardId) {
          add(battle, t('ชนะการต่อสู้'), 'good', [e.bySource]);
          add(battle, t('ถูกทำลาย'), 'bad', [e.cardId]);
          break;
        }
        add(null, verb, 'bad', [e.cardId]);
        break;
      }
      case 'depleted':
        add(null, t('สูญสลาย'), 'bad', [e.cardId]);
        break;
      case 'bounced':
        add(null, t('กลับขึ้นมือ'), 'info', [e.cardId]);
        break;
      case 'returnedToDeck':
        add(null, e.where === 'top' ? t('กลับบนสุดเด็ค') : t('กลับใต้สุดเด็ค'), 'info', [e.cardId]);
        break;
      case 'cardsToDeckBottom':
        add(null, t('ไปใต้สุดเด็ค'), 'info', e.cardIds);
        break;
      case 'bpBuffed':
        add(null, bp(e.amount), e.amount >= 0 ? 'good' : 'bad', [e.cardId]);
        break;
      case 'exhausted':
        add(null, t('เสื่อมสภาพ'), 'info', [e.cardId]);
        break;
      case 'cardRefreshed':
        add(null, t('ฟื้นสภาพ'), 'good', [e.cardId]);
        break;
      case 'coresRemoved':
        add(null, e.to === 'reserve' ? t('ถอดคอร์ {n} เม็ด (ไปรีเสิร์ฟ)', { n: e.count }) : e.to === 'trash' ? t('ถอดคอร์ {n} เม็ด (ไปแทรช)', { n: e.count }) : t('ถอดคอร์ {n} เม็ด (ไปวอยด์)', { n: e.count }), 'bad', [e.cardId]);
        break;
      case 'coresToTrash':
        add(null, t('คอร์ {n} เม็ดลงแทรช', { n: e.count }), 'bad', [e.cardId]);
        break;
      case 'voidCore':
        add(null, e.cardId ? t('{player} ได้คอร์ {n} เม็ด', { player: playerLabel(e.player), n: e.count }) : t('{player} ได้คอร์ {n} เม็ด (รีเสิร์ฟ)', { player: playerLabel(e.player), n: e.count }), 'good', e.cardId ? [e.cardId] : []);
        break;
      case 'milled':
        add(null, t('ทิ้งเด็ค{player} {n} ใบ', { player: playerLabel(e.player), n: e.cardIds.length }), 'bad', e.cardIds);
        break;
      case 'cardsRevealed':
        for (const c of e.cardIds) cur?.revealed.add(c);
        add(null, t('เปิด'), 'info', e.cardIds);
        break;
      case 'cardToHand': {
        const seen = !secret(e.player) || e.from === 'trash' || !!cur?.revealed.has(e.cardId);
        add(null, e.from === 'trash' ? t('จากแทรชขึ้นมือ') : t('ขึ้นมือ'), 'good', [seen ? e.cardId : null]);
        break;
      }
      case 'cardDrawn':
        if (!cur) break; // ดรอว์สเต็ป / มือเริ่ม: ไม่ต้องแสดง
        add(null, t('{player} จั่ว', { player: playerLabel(e.player) }), 'good', [secret(e.player) ? null : e.cardId]);
        break;
      case 'discarded':
        add(null, t('ทิ้งจากมือ'), 'bad', [e.cardId]);
        break;
      case 'cardLocked':
        add(null, e.negated === 'only' ? t('สูญเสียเอฟเฟกต์') : e.negated === 'locked' ? t('สูญเสียเอฟเฟกต์ · โจมตี/ป้องกันไม่ได้') : t('โจมตี/ป้องกันไม่ได้ในเทิร์นนี้'), 'bad', [e.cardId]);
        break;
      case 'braved':
        add(null, t('รวมร่างกับ'), 'good', [e.cardId, e.hostId]);
        break;
      case 'braveSeparated':
        add(null, e.stays ? t('เบรฟแยกร่าง อยู่บนสนามต่อ') : e.to === 'hand' ? t('เบรฟกลับขึ้นมือพร้อมผู้รวมร่าง') : e.to ? t('เบรฟกลับเด็คพร้อมผู้รวมร่าง') : t('เบรฟลงแทรชพร้อมผู้รวมร่าง'), 'info', [e.cardId]);
        break;
      case 'uTrigger':
        cur?.revealed.add(e.revealedId);
        add(null, t('U Trigger คอสต์ {n}', { n: e.cost }), e.hit ? 'good' : 'mute', [e.revealedId], e.hit ? 'HIT' : 'Guard');
        break;
      case 'uTriggerBonus':
        add(null, e.bonus === 'critical' ? 'Critical Hit' : 'Double Hit', 'good', []);
        break;
      case 'showdown':
        add(null, `Showdown ${e.bp.toLocaleString()} vs ${e.targetBp.toLocaleString()}`, 'info', [e.cardId, e.targetId]);
        break;
      case 'soulDrive':
        add(null, 'Soul Drive', 'info', [e.cardId]);
        break;
      case 'burstDiscarded':
        add(null, t('เบิร์สถูกทิ้ง'), 'bad', [e.cardId]);
        break;
      case 'magicNegated':
        add(null, t('เอฟเฟกต์ไร้ผล'), 'bad', [e.cardId]);
        break;
      case 'effectsLostAll':
        add(null, t('การ์ดบนสนามทั้งหมดสูญเสียเอฟเฟกต์ในเทิร์นนี้'), 'bad', [e.bySource]);
        break;
      case 'evolved':
        add(null, e.soul ? t('Evolution (คอร์ {n} + โซลคอร์)', { n: e.count }) : t('Evolution (คอร์ {n})', { n: e.count }), 'good', [e.cardId]);
        break;
      case 'mustBlock':
        add(null, t('ต้องป้องกัน'), 'info', [e.cardId]);
        break;
      case 'soulToTrash':
        add(null, t('โซลคอร์ลงแทรช'), 'mute', [e.cardId]);
        break;
      case 'cardShown':
        add(null, t('วางนอกมือ'), 'info', [e.cardId]);
        break;
      case 'songPlaced':
        add(null, e.fieldMagic ? t('วางเมจิคบนฟิลด์') : t('วางเพลงบนฟิลด์'), 'good', [e.cardId]);
        break;
      case 'songRemoved':
        add(null, e.fieldMagic ? t('เมจิคบนฟิลด์หมดผล ลงแทรช') : e.to === 'hand' ? t('เพลงกลับขึ้นมือ') : t('เพลงลงแทรช'), 'info', [e.cardId]);
        break;
      case 'onStage':
        add(null, e.exhaustedInstead ? t('On Stage (เสื่อมสภาพแทน)') : 'On Stage', 'info', [e.cardId]);
        break;
      case 'catalyze':
        add(null, t('สั่งใช้เบิร์ส'), 'info', [e.burstId]);
        break;
      case 'gameOver':
        if (hideEnd) break;
        cur = null;
        rows.push({ kind: 'line', id: id++, text: formatEvent(e, state) ?? '' });
        break;
      // ไม่ต้องแสดง (ซ้ำกับบัตร / จุกจิก)
      case 'abilityTriggered':
      case 'staticApplied':
      case 'costPaid':
      case 'spellResolved':
      case 'coresMoved':
      case 'coreGained':
      case 'refreshed':
      case 'optionChosen':
      case 'seatReady':
      case 'kagemushaChance':
      case 'blockerChosen':
        break;
      default: {
        const text = formatEvent(e, Object.keys(now).length ? { ...state, cards: { ...state.cards, ...Object.fromEntries(Object.keys(now).flatMap((k) => { const c = facedCard(state, k, now); return c ? [[k, c]] : []; })) } } : state);
        if (text) add(null, text, 'mute', []);
      }
    }
  }
  return rows;
}

const TAG: Record<Card['tagTone'], string> = {
  effect: 'bg-amber-400/90 text-slate-900',
  magic: 'bg-violet-400 text-slate-900',
  burst: 'bg-rose-500 text-white',
  attack: 'bg-orange-500 text-white',
  block: 'bg-sky-400 text-slate-900',
  summon: 'bg-emerald-400 text-slate-900',
  nexus: 'bg-teal-300 text-slate-900',
};
const TONE: Record<Tone, string> = {
  bad: 'text-rose-200',
  good: 'text-emerald-200',
  info: 'text-sky-100',
  mute: 'text-slate-400',
};

/** ดูการ์ดจาก Log: ปักแผงรายละเอียด + ไฮไลต์บรรทัดเอฟเฟกต์ */
function inspect(cardId: string, lines: number[], touch: boolean, faces?: Faces): void {
  useGame.setState({ pinned: cardId, inspectLines: lines.length || faces?.[cardId] ? { cardId, lines, faces } : null });
  if (touch) setTouchInspected(cardId);
}

function Thumb({ cardId, lines = [], big, faces }: { cardId: string | null; lines?: number[]; big?: boolean; faces?: Faces }) {
  const state = useGame((s) => s.state);
  const card = cardId ? facedCard(state, cardId, faces) : undefined;
  const touch = useLastInputTouch();
  const size = big ? 'h-[4.4rem] w-[3.2rem]' : 'h-11 w-8';
  if (!cardId || !card) {
    return (
      <span className={`${size} inline-block shrink-0`} title={t('การ์ดคว่ำ')}>
        <CardBack />
      </span>
    );
  }
  const def = db.get(card.cardNo);
  return (
    <button
      type="button"
      data-log-card={cardId}
      data-hover={cardId}
      title={cardName(def)}
      className={`${size} shrink-0 rounded-md transition hover:-translate-y-0.5 hover:ring-2 hover:ring-yellow-300/80`}
      onClick={() => inspect(cardId, lines, touch, faces)}
      onMouseEnter={() => {
        useGame.setState({ inspectLines: lines.length || faces?.[cardId] ? { cardId, lines, faces } : null });
        useGame.getState().hover(cardId);
      }}
      onMouseLeave={() => {
        useGame.getState().hover(null);
        const s = useGame.getState();
        if (s.pinned !== cardId || !(lines.length || faces?.[cardId])) useGame.setState({ inspectLines: s.pinned && s.inspectLines?.cardId === s.pinned ? s.inspectLines : null });
      }}
    >
      <CardFace def={def} size="xs" foil={card.foil} />
    </button>
  );
}

function EventCard({ row }: { row: Card }) {
  const state = useGame((s) => s.state);
  const card = facedCard(state, row.cardId, row.faces);
  const def = card && db.get(card.cardNo);
  const effects = (def?.effects ?? []) as TextEffect[];
  const text = !def ? '' : row.lines.map((i) => { const x = effects[i]; return x && effectText(def, i, x.text); }).filter(Boolean).join(' / ');
  return (
    <li className={`rounded-lg bg-black/40 p-2 ring-1 ${row.player === 'p1' ? 'ring-sky-400/20' : 'ring-rose-400/20'}`}>
      <div className="flex gap-2">
        <Thumb cardId={row.cardId} lines={row.lines} faces={row.faces} big />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className={`shrink-0 rounded px-1.5 text-[10px] leading-4 font-black ${TAG[row.tagTone]}`}>{row.tag}</span>
            <span className="truncate text-[11px] text-slate-400">{playerLabel(row.player)}</span>
          </div>
          <div className="truncate text-sm font-bold text-white">{def ? cardName(def) : t('การ์ดคว่ำ')}</div>
          {text && <div className="line-clamp-3 text-[11px] leading-snug text-slate-300">{text}</div>}
        </div>
      </div>
      {row.items.length > 0 && (
        <ul className="mt-1.5 flex flex-col gap-1 border-t border-white/10 pt-1.5">
          {row.items.map((it) => (
            <li key={it.key} className="flex items-center gap-1.5">
              <span className="w-1 shrink-0 self-stretch rounded-full bg-white/15" />
              <span className={`${it.cards.length > 0 ? 'max-w-[60%] shrink-0' : 'min-w-0'} text-xs font-semibold ${TONE[it.tone]}`}>{it.label}</span>
              {it.cards.length > 0 && (
                <span className="flex min-w-0 flex-wrap gap-1">
                  {it.cards.slice(0, 8).map((c, k) => (
                    <Thumb key={k} cardId={c} faces={row.faces} />
                  ))}
                  {it.cards.length > 8 && <span className="self-center text-xs text-slate-400">+{it.cards.length - 8}</span>}
                </span>
              )}
              {it.after && <span className={`shrink-0 rounded px-1 text-[10px] font-black ${it.after === 'HIT' ? 'bg-emerald-400 text-slate-900' : 'bg-slate-600 text-white'}`}>{it.after}</span>}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

export function GameLog() {
  const state = useGame((s) => s.state);
  const blocking = useGame((s) => isFxBlocking(s.fx));
  // ไม่ต้องคำนวณใหม่ตอน hover: deps คือ log ของ state
  const st = useGame.getState();
  const rows = buildRows(state, (o) => secretFor(st, o), blocking);
  // ปิดแผง = เลิกไฮไลต์
  useEffect(() => () => useGame.setState({ inspectLines: null }), []);
  const list: ReactNode[] = [];
  for (let i = rows.length - 1; i >= 0; i--) {
    const r = rows[i]!;
    if (r.kind === 'turn')
      list.push(
        <li key={r.id} className="mt-1 flex items-center gap-2 text-xs font-bold text-yellow-300">
          <span className="h-px flex-1 bg-yellow-400/30" />
          {r.text}
          <span className="h-px flex-1 bg-yellow-400/30" />
        </li>,
      );
    else if (r.kind === 'line')
      list.push(
        <li key={r.id} className="flex flex-wrap items-center gap-1 px-1 text-xs text-slate-400">
          <span>· {r.text}</span>
          {r.cards?.slice(0, 8).map((c, k) => (
            <Thumb key={k} cardId={c} faces={r.faces} />
          ))}
        </li>,
      );
    else list.push(<EventCard key={r.id} row={r} />);
  }
  return <ol className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto px-2.5 py-2">{list}</ol>;
}

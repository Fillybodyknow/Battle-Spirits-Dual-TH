import { t, tr } from './i18n';
import { cardName as shownName, familyName } from './i18n/cards';
import type { CardDef, SymbolColor } from '@bs/cards';
import type { GameEvent, GameState, Phase, PlayerId } from '@bs/engine';
import { db } from './store';

export const COLOR_BG: Record<SymbolColor, string> = {
  red: 'bg-red-600',
  purple: 'bg-purple-600',
  green: 'bg-green-600',
  white: 'bg-slate-200',
  yellow: 'bg-yellow-400',
  blue: 'bg-sky-500',
  ultimate: 'bg-gradient-to-br from-amber-300 via-rose-400 to-indigo-500',
};

export const COLOR_BORDER: Record<SymbolColor, string> = {
  red: 'border-red-500',
  purple: 'border-purple-500',
  green: 'border-green-500',
  white: 'border-slate-300',
  yellow: 'border-yellow-400',
  blue: 'border-sky-400',
  ultimate: 'border-amber-300',
};

export const COLOR_LABEL: Record<SymbolColor, string> = {
  red: t('แดง'),
  purple: t('ม่วง'),
  green: t('เขียว'),
  white: t('ขาว'),
  yellow: t('เหลือง'),
  blue: t('ฟ้า'),
  ultimate: 'Ultimate',
};

export const TYPE_LABEL: Record<CardDef['type'], string> = {
  spirit: 'Spirit',
  ultimate: 'Ultimate',
  brave: 'Brave',
  nexus: 'Nexus',
  magic: 'Magic',
};

export const PHASES: { id: Phase; label: string }[] = [
  { id: 'start', label: 'Start' },
  { id: 'core', label: 'Core' },
  { id: 'draw', label: 'Draw' },
  { id: 'refresh', label: 'Refresh' },
  { id: 'main', label: 'Main' },
  { id: 'attack', label: 'Attack' },
  { id: 'end', label: 'End' },
];

/** ชื่อที่นั่งแทน "ผู้เล่น 1/2" (ดวลกับบอท: ชื่อเรา / ชื่อคู่แข่ง · ตั้งใน bot/vsBot.ts) */
let seatNames: Partial<Record<PlayerId, string>> | null = null;
export function setSeatNames(names: Partial<Record<PlayerId, string>> | null) {
  seatNames = names;
}
export const playerLabel = (p: PlayerId) => seatNames?.[p] ?? (p === 'p1' ? t('ผู้เล่น 1') : t('ผู้เล่น 2'));

const END_REASON = { lifeZero: t('Life เป็น 0'), deckOut: t('เด็คหมด'), concede: t('ยอมแพ้'), timeout: t('หมดเวลา / ไม่ตอบสนองเกินเวลา'), effectWin: t('ชนะด้วยเอฟเฟกต์การ์ด') } as const;

export function cardName(state: GameState, cardId: string): string {
  const card = state.cards[cardId];
  return card ? shownName(db.get(card.cardNo)) : cardId;
}

/** แปลง event เป็นข้อความใน log (null = ไม่แสดง) */
export function formatEvent(e: GameEvent, s: GameState): string | null {
  const name = (id: string) => cardName(s, id);
  switch (e.type) {
    case 'gameStarted':
      return t('เริ่มเกม: {player} เริ่มก่อน', { player: playerLabel(e.firstPlayer) });
    case 'gameRestarted':
      return t('{name}: เริ่มเกมใหม่ตั้งแต่เทิร์น 1 ({player} เริ่มก่อน)', { name: name(e.cardId), player: playerLabel(e.firstPlayer) });
    case 'mulliganDecided':
      return e.redraw ? t('{player} รีมือ', { player: playerLabel(e.player) }) : t('{player} ใช้มือเริ่มต้น', { player: playerLabel(e.player) });
    case 'turnStarted':
      return t('── เทิร์น {n}: {player} ──', { n: e.turn, player: playerLabel(e.player) });
    case 'phaseChanged':
    case 'cardDrawn':
    case 'refreshed':
      return null;
    case 'coreGained':
      return t('{player} ได้ Core 1 ดวง', { player: playerLabel(e.player) });
    case 'summoned':
      if (e.fromTrash) return t('{player} อัญเชิญ {name} จากแทรช (จ่าย {n})', { player: playerLabel(e.player), name: name(e.cardId), n: e.paid });
      if (e.from === 'trash') return t('{player} อัญเชิญ {name} จากแทรช', { player: playerLabel(e.player), name: name(e.cardId) });
      if (e.from) return t('{player} อัญเชิญ {name} โดยไม่จ่ายคอสต์', { player: playerLabel(e.player), name: name(e.cardId) });
      return t('{player} อัญเชิญ {name} (จ่าย {n})', { player: playerLabel(e.player), name: name(e.cardId) + (e.quick ? ' [Quick]' : ''), n: e.paid });
    case 'nexusDeployed':
      return t('{player} วาง Nexus {name} (จ่าย {n})', { player: playerLabel(e.player), name: name(e.cardId), n: e.paid });
    case 'magicUsed':
      return t('{player} ใช้ Magic {name} [{timing}] (จ่าย {n})', { player: playerLabel(e.player), name: name(e.cardId), timing: e.timing === 'main' ? 'Main' : 'Flash', n: e.paid });
    case 'coresMoved':
      return t('{player} ย้าย Core {n} ดวง', { player: playerLabel(e.player), n: e.count });
    case 'bunshin':
      return t('{player} Bunshin: นำใบบนสุดเด็ค {n} ใบมาเป็นสปิริตร่างแยก', { player: playerLabel(e.player), n: e.cardIds.length });
    case 'bunshinPlaced':
      return t('{player} สปิริตร่างแยกลงสนาม (จาก {name})', { player: playerLabel(e.player), name: name(e.sourceId) });
    case 'uTriggerBonus':
      return `${name(e.cardId)} ${e.bonus === 'double' ? 'Double Hit' : 'Critical Hit'}!`;
    case 'deckToUnder':
      return t('{player} นำใบบนสุดเด็ค {n} ใบไปวางคว่ำใต้ {name}', { player: playerLabel(e.player), n: e.cardIds.length, name: name(e.cardId) });
    case 'underDiscarded':
      return t('{player} ทิ้ง {name} จากใต้ {host}', { player: playerLabel(e.player), name: name(e.cardId), host: name(e.nexusId) });
    case 'cloneDiscarded':
      return t('สปิริตร่างแยกของ{player}ถูกทิ้ง ({name})', { player: playerLabel(e.player), name: name(e.cardId) });
    case 'burstSet':
      return e.replacedCardId ? t('{player} เซ็ท Burst (ใบเก่าลง Trash)', { player: playerLabel(e.player) }) : t('{player} เซ็ท Burst', { player: playerLabel(e.player) });
    case 'burstToHand':
      return t('Burst ของ{player}กลับขึ้นมือ', { player: playerLabel(e.player) });
    case 'burstDiscarded':
      return t('{player} ทิ้ง Burst ({name}) ลง Trash', { player: playerLabel(e.player), name: name(e.cardId) });
    case 'depleted':
      return e.braveBan ? t('{name} ลง Trash (อยู่ในรูปแบบสปิริตไม่ได้)', { name: name(e.cardId) }) : t('{name} สูญสลาย', { name: name(e.cardId) });
    case 'attackDeclared':
      return t('{name} ประกาศโจมตี', { name: name(e.attackerId) });
    case 'blockDeclared':
      return t('{name} บล็อก', { name: name(e.blockerId) });
    case 'noBlock':
      return t('ไม่บล็อก');
    case 'flashPassed':
      return t('{player} pass Flash', { player: playerLabel(e.player) });
    case 'seatReady':
      return e.what === 'flash'
        ? t('{player} (คนที่ {n}) pass Flash รอเพื่อนร่วมทีม', { player: playerLabel(e.player), n: e.seat + 1 })
        : t('{player} (คนที่ {n}) พร้อม รอเพื่อนร่วมทีม', { player: playerLabel(e.player), n: e.seat + 1 });
    case 'lifeLost':
      return t('{player} เสีย Life {n}', { player: playerLabel(e.player), n: e.amount });
    case 'destroyed':
      return e.stays ? t('{name} ถูกทำลาย แต่ยังอยู่บนสนามแบบเสื่อมสภาพ', { name: name(e.cardId) }) : t('{name} ถูกทำลาย', { name: name(e.cardId) });
    case 'battleEnded':
      return null;
    case 'effectResolving':
      return null;
    case 'abilityTriggered':
      return t('✦ เอฟเฟกต์ของ {name} ทำงาน', { name: name(e.cardId) });
    case 'staticApplied':
      return t('✦ เอฟเฟกต์ถาวรของ {name} ทำงาน', { name: name(e.cardId) });
    case 'bpBuffed':
      return t('{name} BP+{n} ในเทิร์นนี้', { name: name(e.cardId), n: e.amount });
    case 'mustBlock':
      return t('[True-Rage] {name}: คู่แข่งต้องป้องกันถ้าทำได้', { name: name(e.cardId) });
    case 'cardsRevealed':
      return t('{player} แสดงการ์ด: {names}', { player: playerLabel(e.player), names: e.cardIds.map(name).join(', ') });
    case 'cardToHand':
      if (e.from === 'used') return t('{name} กลับขึ้นมือ {player}', { player: playerLabel(e.player), name: name(e.cardId) });
      return e.from === 'deck'
        ? t('{player} นำ {name} จากเด็คขึ้นมือ', { player: playerLabel(e.player), name: name(e.cardId) })
        : t('{player} นำ {name} จากแทรชขึ้นมือ', { player: playerLabel(e.player), name: name(e.cardId) });
    case 'milled':
      return t('{player} ทิ้ง {n} ใบจากเด็คลง Trash', { player: playerLabel(e.player), n: e.cardIds.length });
    case 'cardUnshown':
      return t('{player} นำ {name} จากนอกมือขึ้นมือ', { player: playerLabel(e.player), name: name(e.cardId) });
    case 'accelUsed':
      return t('{player} ใช้ Accel ของ {name}', { player: playerLabel(e.player), name: name(e.cardId) });
    case 'cardsExiled':
      return t('การ์ดในแทรชของ{player} {n} ใบถูกนำออกจากเกม: {names}', { player: playerLabel(e.player), n: e.cardIds.length, names: e.cardIds.map(name).join(', ') });
    case 'optionChosen':
      return t('{player} เลือก: {option}', { player: playerLabel(e.player), option: tr(e.option) });
    case 'evolved':
      return e.soul
        ? t('[Evolution] ย้าย Core {n} ดวงมาวางบน {name} (มี Soul Core)', { n: e.count, name: name(e.cardId) })
        : t('[Evolution] ย้าย Core {n} ดวงมาวางบน {name}', { n: e.count, name: name(e.cardId) });
    case 'cardRefreshed':
      return t('{name} ฟื้นสภาพ', { name: name(e.cardId) });
    case 'discarded':
      return t('{player} ทิ้ง {name} จากมือ', { player: playerLabel(e.player), name: name(e.cardId) });
    case 'cardLocked':
      if (e.negated === 'only') return t('{name} สูญเสียเอฟเฟกต์ทั้งหมด', { name: name(e.cardId) });
      if (e.negated === 'locked') return t('{name} สูญเสียเอฟเฟกต์ทั้งหมด และโจมตี/ป้องกันไม่ได้ในเทิร์นนี้', { name: name(e.cardId) });
      return t('{name} โจมตี/ป้องกันไม่ได้ในเทิร์นนี้', { name: name(e.cardId) });
    case 'coresPaidToBlock':
      return t('{player} ส่งคอร์รีเสิร์ฟ {n} เม็ดลงแทรชเพื่อป้องกัน', { player: playerLabel(e.player), n: e.count });
    case 'burstActivated':
      return t('💥 {player} เปิด Burst: {name}', { player: playerLabel(e.player), name: name(e.cardId) });
    case 'spellResolved':
      return null;
    case 'soulFromTrash':
      return t('นำ Soul Core จากแทรชวางบน {name}', { name: name(e.cardId) });
    case 'lifeShield':
      // ข้อความต้องบอกเงื่อนไขจริงของการ์ด (มัสเซิลวอลล์: เฉพาะตัวที่ฟื้นสภาพอยู่ · เดิมเขียน "คอสต์ 0 ขึ้นไป" = ผู้เล่นเข้าใจว่ากันทุกตัว)
      if (e.refreshedOnly) return t('ในเทิร์นนี้ ไลฟ์ของ{player}ไม่ลดจากการโจมตีของสปิริตที่ฟื้นสภาพอยู่ (ตัวที่เสื่อมสภาพยังทำให้ไลฟ์ลด)', { player: playerLabel(e.player) });
      if (e.braved) return t('ในเทิร์นนี้ ไลฟ์ของ{player}ไม่ลดจากการโจมตีของตัวที่รวมร่างกับเบรฟ', { player: playerLabel(e.player) });
      if (e.costs) return t('ในเทิร์นนี้ ไลฟ์ของ{player}ไม่ลดจากการโจมตีของสปิริตคอสต์ {n}', { player: playerLabel(e.player), n: e.costs.join('/') });
      if (e.maxAttackerCores !== undefined) return t('ในเทิร์นนี้ ไลฟ์ของ{player}ไม่ลดจากการโจมตีของตัวที่มีคอร์ไม่เกิน {n} เม็ด', { player: playerLabel(e.player), n: e.maxAttackerCores });
      if (e.all) return t('ในเทิร์นนี้ ไลฟ์ของ{player}ไม่ลดจากการโจมตี', { player: playerLabel(e.player) });
      return e.maxCost !== undefined
        ? t('ในเทิร์นนี้ ไลฟ์ของ{player}ไม่ลดลงจากการโจมตีของสปิริตคอสต์ไม่เกิน {n}', { player: playerLabel(e.player), n: e.maxCost })
        : t('ในเทิร์นนี้ ไลฟ์ของ{player}ไม่ได้รับความเสียหายจากการโจมตีของสปิริตคอสต์ {n} ขึ้นไป', { player: playerLabel(e.player), n: String(e.minCost) });
    case 'forcedAttack':
      return e.holderId ? t('{name} ต้องโจมตีมาที่ {host} เป็นใบแรก', { name: name(e.cardId), host: name(e.holderId) }) : t('{name} ต้องโจมตีในเทิร์นนี้', { name: name(e.cardId) });
    case 'kagemushaChance':
      return t('{name} ตกเป็นเป้า: {player} ใช้ Kagemusha ได้', { name: name(e.targetId), player: playerLabel(e.player) });
    case 'lifeGained':
      return t('{player} ได้ไลฟ์ +{n}', { player: playerLabel(e.player), n: e.amount });
    case 'battleCancelled':
      return t('การต่อสู้จบโดยไม่เทียบ BP');
    case 'noSummonTargets':
      return t('{name} เปิดการ์ด {n} ใบ: ไม่มีการ์ดที่ตรงเงื่อนไขให้อัญเชิญ', { name: name(e.cardId), n: e.count });
    case 'costPaid':
      return t('{player} จ่ายคอสต์ {n} ให้ {name}', { player: playerLabel(e.player), n: e.paid, name: name(e.cardId) });
    case 'soulToTrash':
      return t('{name} ส่ง Soul Core ลงแทรช', { name: name(e.cardId) });
    case 'consecutiveBlade':
      return t('[Consecutive Blade] {name}: คู่แข่งต้องป้องกัน 2 ตัวถ้าทำได้', { name: name(e.cardId) });
    case 'blockerChosen':
      return t('ฝ่ายโจมตีเลือก {name} เป็นผู้ป้องกัน', { name: name(e.cardId) });
    case 'exhausted':
      return t('{name} เสื่อมสภาพ', { name: name(e.cardId) });
    case 'bounced':
      return t('{name} กลับขึ้นมือ{player}', { name: name(e.cardId), player: playerLabel(e.player) });
    case 'cardShown':
      return t('{player} วางแสดง {name} นอกมือ (ใช้งานได้เหมือนอยู่ในมือ)', { player: playerLabel(e.player), name: name(e.cardId) });
    case 'returnedToDeck':
      return e.where === 'top'
        ? t('{name} กลับไปไว้บนสุดเด็ค{player}', { name: name(e.cardId), player: playerLabel(e.player) })
        : t('{name} กลับไปไว้ใต้สุดเด็ค{player}', { name: name(e.cardId), player: playerLabel(e.player) });
    case 'voidCore':
      return e.cardId
        ? t('นำคอร์วอยด์ {n} ดวงวางบน {name}', { n: e.count, name: name(e.cardId) })
        : e.trash
          ? t('นำคอร์วอยด์ {n} ดวงวางที่แทรช{player}', { n: e.count, player: playerLabel(e.player) })
          : t('นำคอร์วอยด์ {n} ดวงวางที่รีเสิร์ฟ{player}', { n: e.count, player: playerLabel(e.player) });
    case 'soulToReserve':
      return t('{name} ส่ง Soul Core ไปรีเสิร์ฟ', { name: name(e.cardId) });
    case 'coresToTrash':
      return t('{name} ส่ง Core {n} ดวงลงแทรช', { name: name(e.cardId), n: e.count });
    case 'cardsToDeckBottom':
      return t('{player} วาง {names} ไว้ใต้สุดเด็ค', { player: playerLabel(e.player), names: e.cardIds.map(name).join(', ') });
    case 'braved':
      return t('[Brave] {name} รวมร่างกับ {host}', { name: name(e.cardId), host: name(e.hostId) });
    case 'cardSwapped':
      return t('{player} สลับ {name} บนสนามกับ {other} จากมือ ({name} ขึ้นมือ)', { player: playerLabel(e.player), name: name(e.handId), other: name(e.fieldId) });
    case 'advented':
      return t('{player} Advent {name} ซ้อนบน {host}', { player: playerLabel(e.player), name: name(e.cardId), host: name(e.sourceId) });
    case 'adventSourceDiscarded':
      return t('{player} ทิ้งการ์ด Advent ต้นทาง {name} ของ {host}', { player: playerLabel(e.player), name: name(e.sourceId), host: name(e.cardId) });
    case 'braveSeparated':
      if (e.stays) return t('{name} แยกร่างและอยู่บนสนามต่อ', { name: name(e.cardId) });
      if (e.to === 'hand') return t('{name} กลับขึ้นมือพร้อมผู้รวมร่าง', { name: name(e.cardId) });
      if (e.to === 'deckTop') return t('{name} กลับบนสุดเด็คพร้อมผู้รวมร่าง', { name: name(e.cardId) });
      if (e.to === 'deckBottom') return t('{name} กลับใต้สุดเด็คพร้อมผู้รวมร่าง', { name: name(e.cardId) });
      return t('{name} ลง Trash พร้อมผู้รวมร่าง', { name: name(e.cardId) });
    case 'catalyze':
      return e.plain
        ? t('{name} สั่งใช้เบิร์ส: {burst} (ไม่สนเงื่อนไขเบิร์ส)', { name: name(e.cardId), burst: name(e.burstId) })
        : t('[Catalyze] {name} สั่งใช้ Soul Burst: {burst}', { name: name(e.cardId), burst: name(e.burstId) });
    case 'attackBanned':
      return t('ในเทิร์นนี้ สปิริตของ{player}โจมตีไม่ได้', { player: playerLabel(e.player) });
    case 'activated': {
      // เอฟเฟกต์ที่ Brave ให้: ข้อความอยู่ที่การ์ด Brave (from)
      const owner = e.from ?? e.cardId;
      const ab = db.get(s.cards[owner]!.cardNo).abilities.find((a) => (a.kind === 'activated' || a.kind === 'onStage') && a.source === e.source);
      if (ab?.kind === 'onStage') return t('{player} ใช้ {name}: {label}', { player: playerLabel(e.player), name: name(e.cardId), label: tr(ab.label) });
      return (
        t('{player} ใช้เอฟเฟกต์ [Flash] ของ {name}', { player: playerLabel(e.player), name: name(e.cardId) }) +
        (owner !== e.cardId ? ` ${t('(จาก {name})', { name: name(owner) })}` : '') +
        (ab?.kind === 'activated' ? `: ${tr(ab.label)}` : '')
      );
    }
    case 'coresRemoved':
      return e.to === 'trash'
        ? t('{name} ถูกส่งคอร์ {n} เม็ดไปแทรช', { name: name(e.cardId), n: e.count })
        : e.to === 'void'
          ? t('{name} ถูกส่งคอร์ {n} เม็ดไปวอยด์', { name: name(e.cardId), n: e.count })
          : t('{name} ถูกส่งคอร์ {n} เม็ดไปรีเสิร์ฟ', { name: name(e.cardId), n: e.count });
    case 'songPlaced':
      if (e.fieldMagic) return t('{player} วาง {name} ไว้บนฟิลด์ (มีผลต่อเนื่อง)', { player: playerLabel(e.player), name: name(e.cardId) });
      return t('{player} วาง {name} (เพลง) บนฟิลด์', { player: playerLabel(e.player), name: name(e.cardId) });
    case 'songRemoved':
      if (e.fieldMagic) return t('{name} หมดผล ออกจากฟิลด์ไปแทรช', { name: name(e.cardId) });
      return e.to === 'trash' ? t('{name} (เพลง) ออกจากฟิลด์ไปแทรช', { name: name(e.cardId) }) : t('{name} (เพลง) ออกจากฟิลด์ไปมือ', { name: name(e.cardId) });
    case 'onStage':
      return e.exhaustedInstead ? t('[On Stage] {name} เสื่อมสภาพแทนกลับใต้เด็ค', { name: name(e.cardId) }) : t('[On Stage] {name} กลับไปใต้สุดเด็ค', { name: name(e.cardId) });
    case 'myUnit':
      return t('[My Unit] {names} มาวางชิด {name}', { names: e.cardIds.map(name).join(', '), name: name(e.attackerId) });
    case 'magicNegated':
      return t('เอฟเฟกต์ของ {name} ไร้ผล ({by})', { name: name(e.cardId), by: name(e.bySource) });
    case 'effectsLostAll':
      return t('ในเทิร์นนี้ การ์ดบนสนามของ{player}ทั้งหมดสูญเสียเอฟเฟกต์ ({by})', { player: playerLabel(e.player), by: name(e.bySource) });
    case 'extraStep':
      return t('{name}: {player} เข้า{step}อีกครั้ง', { name: name(e.cardId), player: playerLabel(e.player), step: e.step === 'refresh' ? t('รีเฟรชสเต็ป') : e.step === 'draw' ? t('ดรอว์สเต็ป') : t('แอทแท็คสเต็ป') });
    case 'cleansed':
      return t('เอฟเฟกต์ของคู่แข่งบน {name} ไร้ผล', { name: name(e.cardId) });
    case 'showdown':
      return `[Showdown] ${name(e.cardId)} (BP ${e.bp.toLocaleString()}) vs ${name(e.targetId)} (BP ${e.targetBp.toLocaleString()})`;
    case 'soulDrive':
      return t('[Soul Drive] {name} นำโซลคอร์ออกจากเกม', { name: name(e.cardId) });
    case 'sealed':
      return t('[Seal] {name} นำโซลคอร์ไปวางที่ไลฟ์ (ระหว่าง Seal)', { name: name(e.cardId) });
    case 'unsealed':
      return t('{player} ปลด Seal: เอาโซลคอร์ออกจากไลฟ์แทนคอร์ปกติ', { player: playerLabel(e.player) });
    case 'uTrigger':
      return t('[U Trigger] {name} เปิด {revealed} (คอสต์ {n}) → {result}', { name: name(e.cardId), revealed: name(e.revealedId), n: e.cost, result: e.hit ? t('ฮิต!') : 'Guard' });
    case 'extraTurn':
      return t('{player} จะได้เล่นอีก 1 เทิร์น ({name})', { player: playerLabel(e.player), name: name(e.cardId) });
    case 'gameOver':
      return t('🏆 {player} ชนะ ({reason})', { player: playerLabel(e.winner), reason: END_REASON[e.reason] });
  }
}

/** สีป้ายระดับความหายาก (อันดับ 1 = C … 6 = ระดับพิเศษ) */
export const RARITY_BADGE: Record<number, string> = {
  1: 'bg-slate-500 text-white',
  2: 'bg-emerald-500 text-slate-950',
  3: 'bg-sky-400 text-slate-950',
  4: 'bg-gradient-to-r from-violet-400 to-fuchsia-500 text-white',
  5: 'bg-gradient-to-r from-amber-300 to-rose-400 text-slate-950',
  6: 'bg-gradient-to-r from-yellow-200 via-amber-400 to-fuchsia-500 text-slate-950',
};

/** คอสต์ในเงื่อนไขรวมร่าง: ตรง N / ตั้งแต่ N ขึ้นไป / ไม่เกิน N (BS36 เทพมารภูต ฯลฯ · ผู้เล่นแจ้ง 86.8.6: เดิมไม่แสดง "ไม่เกิน") */
function braveCostText(b: { minCost?: number; maxCost?: number; exactCost?: number }): string | null {
  if (b.exactCost !== undefined) return t('คอสต์ {n}', { n: b.exactCost });
  if (b.minCost !== undefined && b.maxCost !== undefined) return t('คอสต์ {min}–{max}', { min: b.minCost, max: b.maxCost });
  if (b.minCost !== undefined) return t('คอสต์ตั้งแต่ {n} ขึ้นไป', { n: b.minCost });
  if (b.maxCost !== undefined) return t('คอสต์ไม่เกิน {n}', { n: b.maxCost });
  return null;
}

/**
 * ป้ายเงื่อนไขรวมร่างแบบบนการ์ดจริง: "เงื่อนไขรวมร่าง : <text>" (ผู้รวมร่างเป็นสปิริตธรรมดา = ไม่เขียน "สปิริต")
 * ultimate = รวมร่างกับอัลติเมทได้ → การ์ดจริงพิมพ์ตัวหนังสือสีทอง
 */
export function braveBanner(
  b: { minCost?: number; maxCost?: number; exactCost?: number; family?: string; families?: string[]; orMinCost?: boolean; ultimate?: boolean; ultimateOnly?: boolean; orUltimateMinCost?: boolean } | undefined,
): { text: string; ultimate: boolean } | null {
  if (!b) return null;
  const fam = b.families?.length ? b.families.map((x) => `[${familyName(x)}]`).join('/') : b.family ? familyName(b.family) : null;
  const cost = braveCostText(b);
  const ultimate = !!(b.ultimate || b.ultimateOnly || b.orUltimateMinCost);
  if (b.orUltimateMinCost) return { text: t('สปิริตเผ่า {fam} หรืออัลติเมท{cost}', { fam: fam ?? '', cost: cost ?? '' }).trim(), ultimate };
  const who = b.ultimateOnly ? t('อัลติเมท') : b.ultimate ? t('สปิริต/อัลติเมท') : '';
  const famText = fam ? (who ? t('{who}เผ่า {fam}', { who, fam }) : t('เผ่า {fam}', { fam })) : null;
  const text = famText
    ? cost
      ? b.orMinCost
        ? t('{a} หรือ{cost}', { a: famText, cost })
        : t('{a} และ{cost}', { a: famText, cost })
      : famText
    : cost
      ? who
        ? t('{who}{cost}', { who, cost })
        : cost
      : who || t('สปิริต');
  return { text, ultimate };
}

/** ข้อความเงื่อนไขรวมร่างของ Brave */
export function braveText(
  b:
    | { minCost?: number; maxCost?: number; exactCost?: number; bp?: number; maxSpirits?: number; family?: string; families?: string[]; orMinCost?: boolean; ultimate?: boolean; ultimateOnly?: boolean; orUltimateMinCost?: boolean }
    | undefined,
): { cond: string; bonus: string | null } | null {
  if (!b) return null;
  // ผู้รวมร่าง: สปิริต / สปิริต/อัลติเมท / อัลติเมท (BS12 โอคุริดาระ, SD26 โซลคาลิเบอร์)
  const who = b.ultimateOnly ? t('อัลติเมท') : b.ultimate && !b.orUltimateMinCost ? t('สปิริต/อัลติเมท') : t('สปิริต');
  const fam = b.families?.length ? b.families.map((x) => `[${familyName(x)}]`).join('/') : b.family ? familyName(b.family) : null;
  const cost = braveCostText(b);
  return {
    cond: b.orUltimateMinCost
      ? t('รวมร่างกับสปิริตเผ่า {fam} หรืออัลติเมท{cost}', { fam: fam ?? '', cost: cost ?? '' }).trim()
      : fam
        ? cost
          ? b.orMinCost
            ? t('รวมร่างกับ{who}เผ่า {fam} หรือ{cost}', { who, fam, cost })
            : t('รวมร่างกับ{who}เผ่า {fam} และ{cost}', { who, fam, cost })
          : t('รวมร่างกับ{who}เผ่า {fam}', { who, fam })
        : cost
          ? t('รวมร่างกับ{who}{cost}', { who, cost })
          : t('รวมร่างกับ{who}ได้', { who }),
    bonus: b.bp ? t('ผู้รวมร่าง BP +{bp}', { bp: b.bp.toLocaleString() }) : null,
  };
}

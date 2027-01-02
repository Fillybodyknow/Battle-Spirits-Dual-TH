import { createPortal } from 'react-dom';
import { Icon } from '../components/Icon';
import { BTN } from '../components/Modal';
import { portalRoot } from '../portal';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BANLIST, deckName, rarityOf, type CardDef } from '@bs/cards';
import { COLOR_LABEL, TYPE_LABEL } from '../format';
import { NEW_CARDS } from '../newCards';
import type { Collection } from '../packs/economy';
import { isEn, t, tr } from '../i18n';
import { cardName, effectText, familyName } from '../i18n/cards';

/** ตัวกรอง + เรียงคลังการ์ดในหน้าจัดเด็ค */

type CardType = CardDef['type'];
type Color = CardDef['colors'][number];

export const TYPE_ORDER: CardType[] = ['spirit', 'ultimate', 'brave', 'nexus', 'magic'];
const COLORS: { id: Color; swatch: string }[] = [
  { id: 'red', swatch: 'bg-red-500' },
  { id: 'purple', swatch: 'bg-purple-500' },
  { id: 'green', swatch: 'bg-green-500' },
  { id: 'white', swatch: 'bg-slate-100' },
  { id: 'yellow', swatch: 'bg-yellow-400' },
  { id: 'blue', swatch: 'bg-sky-500' },
];

/** แถบเลื่อนช่วงตัวเลข: [ต่ำสุด, สูงสุด] · ค่า max ของแถบ = "ขึ้นไป" */
const RANGES = {
  cost: { min: 0, max: 10, step: 1, label: t('คอสต์'), fmt: (v: number) => (v >= 10 ? '10+' : String(v)) },
  bp: { min: 0, max: 30000, step: 1000, label: 'BP', fmt: (v: number) => (v >= 30000 ? '30000+' : v.toLocaleString()) },
  cores: { min: 0, max: 6, step: 1, label: t('คอร์ขั้นต่ำ'), fmt: (v: number) => (v >= 6 ? '6+' : String(v)) },
} as const;
type RangeKey = keyof typeof RANGES;
/** ค่าที่ใช้เทียบของแต่ละแถบ (BP = เลเวลสูงสุด · คอร์ขั้นต่ำ = คอร์ของเลเวลแรก) */
const rangeValue: Record<RangeKey, (c: CardDef) => number | null> = {
  cost: (c) => c.cost,
  bp: (c) => (c.levels.some((l) => l.bp) ? maxBp(c) : null),
  cores: (c) => (c.levels.length ? (c.levels[0]?.cores ?? 0) : null),
};
const inRange = (k: RangeKey, r: number[], c: CardDef) => {
  if (r.length !== 2) return true;
  const v = rangeValue[k](c);
  if (v === null) return false;
  const top = RANGES[k].max;
  return v >= r[0]! && (r[1]! >= top || v <= r[1]!);
};

/** ชุด: ชุดในเกม (BS01…) หรือต้นรหัสที่พิมพ์บนการ์ด (BS31, P14 …) */
const setOf = (c: CardDef) => (c as { set?: string }).set ?? '';
const prefixOf = (c: CardDef) => c.cardNo.split('-')[0] ?? '';
const NEW_SET = new Set(NEW_CARDS.cardNos);
const NEW_SETS = new Set(NEW_CARDS.sets);
/** การ์ดใหม่ของอัปเดตล่าสุด: ใบที่ระบุ หรืออยู่ในชุดที่เพิ่งเปิดให้เล่น */
const isNewCard = (c: { cardNo: string; set?: string }) => NEW_SET.has(c.cardNo) || NEW_SETS.has(c.set ?? '');

/** หมวดผลเอฟเฟกต์: อ่านจากสคริปต์ของการ์ด (ชื่อ step / ชนิดความสามารถ / opponentTotalBp:action) */
const EFFECTS: { id: string; label: string; keys: string[] }[] = [
  { id: 'destroy', label: t('ทำลาย'), keys: ['destroyChosenOpponent', 'destroyAllOpponent', 'destroyAllBoth', 'destroyHighestCostOpponent', 'destroyOpponentBrave', 'destroyAllOpponentBraves', 'opponentDestroysOwn', 'opponentDestroysOwnLowest', 'peekOneHandDestroy', 'opponentTotalBp:destroy'] },
  { id: 'bounce', label: t('กลับมือ/เด็ค'), keys: ['bounceOpponent', 'bounceAllOpponent', 'bounceOpponentBrave', 'opponentBottomsOwn', 'opponentTotalBp:bounce', 'opponentTotalBp:deckBottom'] },
  { id: 'exhaust', label: t('เสื่อมสภาพ'), keys: ['exhaustOpponent', 'exhaustAllOpponent', 'opponentExhaustsOwn', 'opponentTotalBp:exhaust'] },
  { id: 'cores', label: t('ถอดคอร์คู่แข่ง'), keys: ['removeOpponentCores', 'coresOffEverySpirit', 'coresOffEveryOpponent', 'opponentCoresDownToOne', 'opponentAllCoresToTrash', 'opponentReserveToTrash', 'opponentNexusCoresToTrash'] },
  { id: 'debuff', label: t('BP คู่แข่ง −'), keys: ['debuffChosenOpponent', 'debuffAllOpponent'] },
  { id: 'life', label: t('ลดไลฟ์คู่แข่ง'), keys: ['opponentLifeToReserve', 'lifeOnBlockerDestroyed', 'battleLifeIfBlocked'] },
  { id: 'mill', label: t('ทิ้งเด็คคู่แข่ง'), keys: ['mill', 'millPerDestroyedCost'] },
  { id: 'hand', label: t('ทิ้งมือ/เบิร์สคู่แข่ง'), keys: ['opponentDiscards', 'opponentRandomDiscard', 'opponentDiscardTo', 'opponentDiscardHandDraw', 'discardOpponentBurst', 'peekHandDiscard'] },
  { id: 'draw', label: t('จั่วการ์ด'), keys: ['draw', 'addDrawStepDraw', 'discardHandDrawOpponentCount'] },
  { id: 'search', label: t('หยิบการ์ดขึ้นมือ'), keys: ['returnFromTrash', 'returnAllFromTrash', 'revealPickRestTrash', 'revealPickEach', 'revealTakeAll', 'revealTopToShown', 'selfFromTrashToHand', 'subjectToHand'] },
  { id: 'core', label: t('เพิ่มคอร์'), keys: ['voidCore', 'voidCoresSpread', 'trashCoreToReserve', 'trashCoresToSelf'] },
  { id: 'gainLife', label: t('เพิ่มไลฟ์'), keys: ['gainLifeFromVoid', 'lifeUpTo', 'reserveToLife', 'trashCoreToLife', 'allyCoreToLife'] },
  { id: 'buff', label: 'BP +', keys: ['buffSelf', 'buffChosen', 'buffAllies', 'buffSubject', 'kind:staticBp'] },
  { id: 'refresh', label: t('ฟื้นสภาพ'), keys: ['refreshSelf', 'refreshChosenAlly', 'refreshAllAllies', 'refreshSubject', 'refreshChosen', 'unexhaustSelf'] },
  // "นอนบล็อก": ป้องกันได้แม้อยู่ในรูปแบบเสื่อมสภาพ (ถาวร / ในเทิร์นนี้ / ในการต่อสู้นี้ เช่น Soar) · ผู้เล่นขอ 86.7.4
  { id: 'exBlock', label: t('ป้องกันขณะเสื่อมสภาพ'), keys: ['kind:blockWhileExhausted', 'blockExhaustedThisTurn', 'battleAllowExhaustedBlock'] },
  { id: 'summon', label: t('อัญเชิญเพิ่ม'), keys: ['summonFromHandFree', 'summonFromTrashFree', 'summonFromTrash', 'revealSummon', 'summonCardFree', 'summonFreeHandOrTrash', 'eachRevealSummon', 'braveFromHandOnto', 'useMagicFromHandFree'] },
  { id: 'unblock', label: t('ตีระบุ/ไม่ถูกป้องกัน'), keys: ['chooseBlockers', 'battleUnblockable', 'unblockableThisTurn', 'unblockableSelfThisTurn', 'battleUnblockableLevel', 'battleUnblockableLowerLevel', 'kind:unblockableByCost', 'kind:unblockableByExhausted'] },
  { id: 'immune', label: t('ไม่รับผล/ไม่ถูกทำลาย'), keys: ['kind:effectImmune', 'kind:handImmune', 'kind:indestructible', 'kind:bounceImmuneAllies', 'battleImmune', 'immuneAlliesThisTurn', 'kind:replaceDestroy', 'kind:depletionSave'] },
  { id: 'lock', label: t('ห้ามโจมตี/ป้องกัน'), keys: ['opponentCannotAttack', 'disableChosenOpponent', 'kind:opponentAttackBan', 'restrictBlockers'] },
  // การ์ดคู่แข่งประเภทเน็กซัส: step ที่เล็งคู่แข่งและตัวกรองมีเน็กซัส (scriptKeys ใส่ 'hitNexus')
  { id: 'nexus', label: t('จัดการเน็กซัสคู่แข่ง'), keys: ['hitNexus', 'opponentNexusCoresToTrash', 'kind:negateOpponentNexus', 'kind:assaultTrashNexus', 'negateOpponentsThisTurn'] },
  { id: 'noRefresh', label: t('ห้ามฟื้นสภาพ'), keys: ['kind:opponentNoRefresh', 'kind:noEffectRefresh', 'lockRefreshOpponent', 'lockRefresh', 'kind:refreshStepLimit'] },
  {
    id: 'lifeGuard',
    label: t('กันไลฟ์ลด'),
    keys: ['lifeShieldThisTurn', 'battleLifeShield', 'noLifeDamageChosen', 'lifeCapOneThisTurn', 'lifePerAttackCapThisTurn', 'kind:levelLifeShield', 'kind:lifeDamageCap', 'kind:lifeImmuneFromAttacker', 'kind:lifeImmuneLowCost', 'kind:lifePerAttackCapAll', 'kind:lowBpLifeShield', 'kind:symbolLifeShield', 'kind:ultEffectLifeCap', 'kind:lifeLossMillGuard'],
  },
  { id: 'ban', label: t('ห้ามเมจิค/เบิร์ส'), keys: ['opponentNoBurstThisTurn', 'opponentNoMagicThisTurn', 'battleNoBurst', 'battleNoFlash', 'battleNoHandFlash', 'opponentMagicBanThisBattle', 'kind:blockOpponentBurst'] },
];
/** ตัวกรองของ step รวมการ์ดประเภทเน็กซัส (รวม anyOf) */
function filterHasNexus(f: unknown): boolean {
  if (!f || typeof f !== 'object') return false;
  const o = f as { types?: string[]; anyOf?: unknown[] };
  return !!o.types?.includes('nexus') || !!o.anyOf?.some(filterHasNexus);
}
/** ชื่อ step / ชนิดความสามารถทั้งหมดในสคริปต์ของการ์ด (ไล่ทุกชั้น: chooseOne / when / then ฯลฯ) */
function scriptKeys(c: CardDef): Set<string> {
  const out = new Set<string>();
  const walk = (v: unknown) => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (!v || typeof v !== 'object') return;
    const o = v as Record<string, unknown>;
    if (typeof o.do === 'string') {
      out.add(o.do);
      if (o.do === 'opponentTotalBp' && typeof o.action === 'string') out.add('opponentTotalBp:' + o.action);
      // เล็งการ์ดคู่แข่งที่เป็นเน็กซัส (ทำลาย / กลับมือ / เสื่อมสภาพ ฯลฯ)
      if (/Opponent|^bounce|^levelCostBoost/.test(o.do) && filterHasNexus(o.filter)) out.add('hitNexus');
      // ล็อกฟื้นสภาพหลังเสื่อมสภาพ (exhaustOpponent.lockRefresh / .lockGame)
      if (o.lockRefresh || o.lockGame) out.add('lockRefresh');
    }
    if (typeof o.kind === 'string') {
      out.add('kind:' + o.kind);
      // เน็กซัสคู่แข่ง Lv คอสต์ +N (ราโชว)
      if (o.kind === 'levelCostBoost' && filterHasNexus(o.filter)) out.add('hitNexus');
    }
    for (const x of Object.values(o)) walk(x);
  };
  walk(c.abilities);
  return out;
}
/** ระดับความหายาก (X = X-Rare ขึ้นไป · P = โปรโมที่ไม่มีระดับ) */
const RARITIES = ['C', 'U', 'R', 'M', 'X', 'P'];
const rarityCode = (c: CardDef) => {
  const r = rarityOf(c.rarity);
  return !r ? '' : r.rank >= 5 ? 'X' : r.code;
};
function maxBp(c: CardDef) {
  return Math.max(0, ...c.levels.map((l) => l.bp ?? 0));
}
/** จำนวนสัญลักษณ์ (2 = 2 ขึ้นไป) */
const SYMBOLS = [0, 1, 2];
/** สีของสัญลักษณ์ลดคอสต์ (ช่องลดคอสต์ที่พิมพ์บนการ์ด) */
const reductionColors = (c: CardDef) => Object.keys(c.reduction as Record<string, number | undefined>).filter((k) => ((c.reduction as Record<string, number | undefined>)[k] ?? 0) > 0);
const symbolCount = (c: CardDef) => Math.min(2, Object.values(c.symbols as Record<string, number | undefined>).reduce<number>((n, v) => n + (v ?? 0), 0));

/** ความสามารถ/คำสำคัญ (ค้นจากข้อความการ์ด) · ตัวที่ไม่มีการ์ดเลยจะไม่แสดง */
const has = (word: string) => (_c: CardDef, t: string) => t.includes(word);
const hasRe = (re: RegExp) => (_c: CardDef, t: string) => re.test(t);
const KEYWORDS: { id: string; label: string; test: (c: CardDef, text: string) => boolean }[] = [
  { id: 'burst', label: 'Burst', test: (c) => !!c.burst },
  { id: 'soul', label: 'Soul Burst', test: has('Soul Burst') },
  { id: 'flash', label: 'Flash', test: has('Flash') },
  { id: 'quick', label: 'Quick', test: has('Quick') },
  { id: 'evolution', label: 'Evolution', test: has('Evolution') },
  { id: 'catalyze', label: 'Catalyze', test: has('Catalyze') },
  { id: 'kagemusha', label: 'Kagemusha', test: has('Kagemusha') },
  { id: 'shield', label: 'Shield', test: has('Shield') },
  { id: 'rage', label: 'True-Rage', test: has('True-Rage') },
  { id: 'charge', label: 'Charge', test: has('Charge') },
  { id: 'showdown', label: 'Showdown', test: has('Showdown') },
  { id: 'consecutive', label: 'Consecutive Blade', test: has('Consecutive Blade') },
  { id: 'infinite', label: 'Infinite Blade', test: has('Infinite Blade') },
  { id: 'spiritsoul', label: 'Spirit Soul', test: has('Spirit Soul') },
  { id: 'souldrive', label: 'Soul Drive', test: has('Soul Drive') },
  { id: 'rush', label: 'Rush', test: has('Rush') },
  { id: 'windstorm', label: 'Windstorm', test: has('Windstorm') },
  { id: 'bolt', label: 'Summon Bolt', test: has('Summon Bolt') },
  { id: 'onstage', label: 'On Stage', test: has('On Stage') },
  { id: 'solo', label: 'Solo Part', test: has('Solo Part') },
  { id: 'unit', label: 'My Unit', test: has('My Unit') },
  { id: 'utrigger', label: 'U Trigger', test: has('U Trigger') },
  { id: 'crush', label: 'Crush', test: has('Crush') },
  { id: 'assault', label: 'Assault', test: has('Assault') },
  { id: 'bunshin', label: 'Bunshin', test: has('Bunshin') },
  { id: 'poison', label: 'Poison Blade', test: has('Poison Blade') },
  { id: 'drawblade', label: 'Draw Blade', test: has('Draw Blade') },
  { id: 'dispersion', label: 'Dispersion', test: has('Dispersion') },
  { id: 'seal', label: 'Seal', test: has('Seal') },
  { id: 'mealtiply', label: 'Mealtiply', test: has('Mealtiply') },
  { id: 'accel', label: 'Accel', test: (c) => c.abilities.some((a) => a.kind === 'accel') },
  { id: 'outside', label: t('นอกมือ'), test: has('นอกมือ') },
  { id: 'advent', label: 'Advent', test: (c) => c.abilities.some((a) => a.kind === 'advent') },
  { id: 'doubledrive', label: 'Double Drive', test: has('Double Drive') },
  { id: 'friend', label: 'Friend', test: has('Friend') },
  { id: 'uhand', label: 'U Hand', test: has('U Hand') },
  { id: 'tcounter', label: 'Trigger Counter', test: has('Trigger Counter') },
  { id: 'immortality', label: 'Immortality', test: has('Immortality') },
  { id: 'bombard', label: 'Bombardment', test: has('Bombardment') },
  { id: 'leap', label: 'Leap', test: has('Leap') },
  { id: 'stampede', label: 'Stampede', test: has('Stampede') },
  { id: 'plunder', label: 'Plunder', test: has('Plunder') },
  { id: 'soar', label: 'Soar', test: has('Soar') },
  { id: 'rtd', label: 'Run The Distance', test: has('Run The Distance') },
  // เพิ่ม 2026-12-29 (เจ้าของโปรเจกต์ขอ): ชื่อความสามารถที่มีป้ายในหน้ารายละเอียด (KEYWORDS ใน CardInspector) แต่ยังกรองไม่ได้
  { id: 'ultrashield', label: 'Ultra Shield', test: has('Ultra Shield') },
  { id: 'heavyshield', label: 'Heavy Shield', test: has('Heavy Shield') },
  { id: 'plainrage', label: 'Rage', test: hasRe(/(?<!True-)\bRage\b/) },
  { id: 'guard', label: 'Guard', test: hasRe(/\bGuard\b/) },
  { id: 'critical', label: 'Critical Hit', test: has('Critical Hit') },
  { id: 'doublehit', label: 'Double Hit', test: has('Double Hit') },
  { id: 'triplehit', label: 'Triple Hit', test: has('Triple Hit') },
  { id: 'xutrigger', label: 'XU Trigger', test: has('XU Trigger') },
  { id: 'curse', label: 'Curse', test: hasRe(/(?<!Destructive )\bCurse\b(?! (?:Bind|Song))/) },
  { id: 'destcurse', label: 'Destructive Curse', test: has('Destructive Curse') },
  { id: 'cursebind', label: 'Curse Bind', test: has('Curse Bind') },
  { id: 'cursesong', label: 'Curse Song', test: has('Curse Song') },
  { id: 'holylife', label: 'Holy Life', test: has('Holy Life') },
  { id: 'brilliant', label: 'Brilliant', test: hasRe(/\bBrillian(?:t|ce)\b/) },
  { id: 'constseal', label: 'Constellation Seal', test: has('Constellation Seal') },
  { id: 'superseal', label: 'Super Seal', test: has('Super Seal') },
  { id: 'burstseal', label: 'Burst Seal', test: has('Burst Seal') },
  { id: 'sixheaven', label: 'Six Heaven Rush', test: has('Six Heaven Rush') },
  { id: 'ultenergy', label: 'Ultimate Energy', test: has('Ultimate Energy') },
  { id: 'fortress', label: 'Fortress', test: has('Fortress') },
  { id: 'divinestrike', label: 'Divine Strike', test: has('Divine Strike') },
  { id: 'godarmy', label: 'God Army', test: has('God Army') },
  { id: 'imagine', label: t('อิมาจินเบรฟ'), test: (c) => !!(c.braveCondition as { imagine?: unknown } | undefined)?.imagine },
  { id: 'soulcore', label: t('ใช้ Soul Core'), test: (_c, t) => t.includes('โซลคอร์') || t.includes('Soul Core') },
  { id: 'song', label: t('เพลง'), test: (c) => c.magicTypes.includes('เพลง') },
  { id: 'braved', label: t('เอฟเฟกต์รวมร่าง'), test: (c) => (c.effects as { whileBraved?: boolean }[]).some((e) => e.whileBraved) },
  { id: 'summoncond', label: t('เงื่อนไขอัญเชิญ'), test: (c) => !!c.summonCondition && (c.summonCondition as { text?: string }).text !== 'ไม่มี' },
  // ไม่มีข้อความเอฟเฟกต์ (นับแบบเดียวกับ engine ตัวกรอง noEffectText · ผู้เล่นขอ 86.10.4: หาสปิริตไม่มีเอฟเฟกต์)
  { id: 'noeffect', label: t('ไม่มีเอฟเฟกต์'), test: (c) => (c.effects as { text?: string }[]).every((e) => !(e.text ?? '').trim()) },
];
/** เรียงชื่ออังกฤษ A–Z ให้ไล่หาง่าย แล้วต่อด้วยหมวดภาษาไทยตามลำดับเดิม */
const LATIN = /^[A-Z]/;
KEYWORDS.sort((a, b) => (LATIN.test(a.label) && LATIN.test(b.label) ? a.label.localeCompare(b.label, 'en') : Number(LATIN.test(b.label)) - Number(LATIN.test(a.label))));
/** เทียบคำค้นชื่อความสามารถ: ไม่สนตัวเล็กใหญ่ / เว้นวรรค / ขีด ("truerage" เจอ True-Rage) */
const plain = (s: string) => s.toLowerCase().replace(/[\s-]+/g, '');
const cardText = (c: CardDef) => (c.effects as { text?: string }[]).map((e) => e.text ?? '').join(' ');
/** EN: ข้อความอังกฤษของการ์ด (ค้นหาในข้อความเพิ่มจากไทย · ตัวกรองคีย์เวิร์ดยังใช้ข้อความไทย) */
const cardTextEn = (c: CardDef) => (c.effects as { text?: string }[]).map((e, i) => effectText(c, i, e.text ?? '')).join(' ');

/** เรียงการ์ด: ประเภท → คอสต์ → รหัส */
export const byTypeCost = (a: CardDef, b: CardDef) =>
  TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) || a.cost - b.cost || a.cardNo.localeCompare(b.cardNo);

type SortKey = 'type' | 'cost' | 'bp' | 'name' | 'no';
const SORTS: { id: SortKey; label: string; cmp: (a: CardDef, b: CardDef) => number }[] = [
  { id: 'type', label: t('ประเภท'), cmp: byTypeCost },
  { id: 'cost', label: t('คอสต์'), cmp: (a, b) => a.cost - b.cost || byTypeCost(a, b) },
  { id: 'bp', label: 'BP', cmp: (a, b) => maxBp(a) - maxBp(b) || byTypeCost(a, b) },
  { id: 'name', label: t('ชื่อ'), cmp: (a, b) => cardName(a).localeCompare(cardName(b), isEn ? 'en' : 'th') || a.cardNo.localeCompare(b.cardNo) },
  { id: 'no', label: t('รหัสการ์ด'), cmp: (a, b) => a.cardNo.localeCompare(b.cardNo) },
];

type Owned = 'all' | 'inDeck' | 'notInDeck' | 'notFull';
const OWNED: { id: Owned; label: string }[] = [
  { id: 'all', label: t('ทั้งหมด') },
  { id: 'inDeck', label: t('อยู่ในเด็ค') },
  { id: 'notInDeck', label: t('ไม่อยู่ในเด็ค') },
  { id: 'notFull', label: t('ยังใส่เพิ่มได้') },
];

interface Filters {
  query: string;
  /** ค้นในข้อความเอฟเฟกต์ด้วย */
  inText: boolean;
  /** แสดงการ์ดที่ยังไม่มีด้วย (ปุ่มข้างช่องค้นหา · false = เฉพาะการ์ดที่มี · ไม่ใช่ตัวกรอง: ปุ่มล้างไม่แตะ) */
  showAll: boolean;
  colors: Color[];
  /** สีของสัญลักษณ์ลดคอสต์ */
  reductions: Color[];
  types: CardType[];
  /** "set:BS13" = ชุดในเกม · "no:P14" = ต้นรหัสบนการ์ด (เลือกหลายอัน = อันใดอันหนึ่ง) */
  sets: string[];
  /** แถบเลื่อน [ต่ำสุด, สูงสุด] · [] = ไม่กรอง */
  cost: number[];
  bp: number[];
  cores: number[];
  /** new = การ์ดใหม่ของอัปเดตล่าสุด · banlist = การ์ดใน Banlist */
  flags: string[];
  /** หมวดผลเอฟเฟกต์ (เลือกหลายอัน = ต้องมีครบ) */
  effects: string[];
  symbols: number[];
  rarities: string[];
  families: string[];
  teams: string[];
  keywords: string[];
  owned: Owned;
  sort: SortKey;
  desc: boolean;
}
const EMPTY: Filters = {
  query: '',
  inText: false,
  showAll: false,
  colors: [],
  reductions: [],
  types: [],
  sets: [],
  cost: [],
  bp: [],
  cores: [],
  flags: [],
  effects: [],
  symbols: [],
  rarities: [],
  families: [],
  teams: [],
  keywords: [],
  owned: 'all',
  sort: 'type',
  desc: false,
};
/** กลุ่มที่ใช้กรอง (กลุ่มเดียวกันเลือกหลายค่า = "หรือ" ยกเว้นความสามารถ = "และ") */
const GROUPS = ['query', 'colors', 'reductions', 'types', 'sets', 'cost', 'bp', 'cores', 'flags', 'effects', 'symbols', 'rarities', 'families', 'teams', 'keywords', 'owned'] as const;
type Group = (typeof GROUPS)[number];

/** จำตัวกรองไว้ในเครื่อง (ไม่ซิงก์บัญชี) · คำค้นไม่จำ */
const STORE_KEY = 'bs-deck-filters';
function loadSaved(): { f: Filters; open: boolean; before?: Filters } {
  const f = { ...EMPTY };
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null') as Record<string, unknown> | null;
    if (raw && typeof raw === 'object') {
      for (const k of Object.keys(EMPTY) as (keyof Filters)[]) {
        const v = raw[k];
        if (k !== 'query' && v !== undefined && Array.isArray(v) === Array.isArray(EMPTY[k]) && typeof v === typeof EMPTY[k]) (f as Record<string, unknown>)[k] = v;
      }
    }
    // 86.3.1 เอาตัวกรอง "ชุดในเกม" ออก: ค่าเก่า set:… ที่ค้างในเครื่องไม่มีปุ่มให้เห็น = ทิ้ง (ไม่งั้นกรองการ์ดหายโดยไม่รู้ตัว)
    f.sets = f.sets.filter((x) => x.startsWith('no:'));
    // "มีแล้ว" ย้ายไปเป็นปุ่ม showAll
    f.flags = f.flags.filter((x) => x !== 'have' && (x !== 'lack' || f.showAll));
  } catch {
    // อ่านไม่ได้ = เริ่มใหม่
  }
  return { f, open: false };
}

/** สถานะตัวกรอง + ผลกรอง · nameCounts = จำนวนในเด็คตามชื่อการ์ด */
export function useCardFilters(cards: CardDef[], nameCounts: Map<string, number>, limitOf: (name: string) => number, collection?: Collection) {
  const [state, setState] = useState(loadSaved);
  const f = state.f;
  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ ...state.f, query: '' }));
    } catch {
      // เก็บไม่ได้ก็ไม่เป็นไร
    }
  }, [state.f]);

  const texts = useMemo(() => new Map(cards.map((c) => [c.cardNo, cardText(c)])), [cards]);
  const enTexts = useMemo(() => (isEn ? new Map(cards.map((c) => [c.cardNo, cardTextEn(c).toLowerCase()])) : null), [cards]);
  const names = useMemo(() => new Map(cards.map((c) => [c.cardNo, [c.name, ...(isEn ? [cardName(c), ...c.family.map((x) => familyName(x)), ...c.teams.map((x) => familyName(x))] : []), ...c.family, ...c.teams, c.cardNo].join(' ').toLowerCase()])), [cards]);
  const families = useMemo(() => [...new Set(cards.flatMap((c) => c.family))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'th')), [cards]);
  const teams = useMemo(() => [...new Set(cards.flatMap((c) => c.teams))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'th')), [cards]);
  const keywords = useMemo(() => KEYWORDS.filter((k) => cards.some((c) => k.test(c, texts.get(c.cardNo) ?? ''))), [cards, texts]);
  const scripts = useMemo(() => new Map(cards.map((c) => [c.cardNo, scriptKeys(c)])), [cards]);
  const effects = useMemo(() => EFFECTS.filter((e) => cards.some((c) => e.keys.some((k) => scripts.get(c.cardNo)!.has(k)))), [cards, scripts]);
  /** รายชื่อชุดในเกม / ต้นรหัส (เรียงตามตัวอักษร+เลข) */
  const setList = useMemo(() => {
    const sort = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true });
    return { set: [...new Set(cards.map(setOf))].filter(Boolean).sort(sort), no: [...new Set(cards.map(prefixOf))].filter(Boolean).sort(sort) };
  }, [cards]);
  const hasEffect = (c: CardDef, id: string) => EFFECTS.find((e) => e.id === id)?.keys.some((k) => scripts.get(c.cardNo)?.has(k)) ?? false;

  const tests = useMemo(() => {
    const terms = f.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const inDeck = (c: CardDef) => nameCounts.get(deckName(c.name)) ?? 0;
    const t: Record<Group, (c: CardDef) => boolean> = {
      query: (c) => terms.every((w) => names.get(c.cardNo)!.includes(w) || (f.inText && (texts.get(c.cardNo)!.toLowerCase().includes(w) || !!enTexts?.get(c.cardNo)?.includes(w)))),
      colors: (c) => !f.colors.length || c.colors.some((x) => f.colors.includes(x)),
      reductions: (c) => !f.reductions.length || reductionColors(c).some((x) => f.reductions.includes(x as Color)),
      types: (c) => !f.types.length || f.types.includes(c.type),
      sets: (c) => !f.sets.length || f.sets.some((x) => (x.startsWith('set:') ? setOf(c) === x.slice(4) : x.startsWith('no:') ? prefixOf(c) === x.slice(3) : true)),
      cost: (c) => inRange('cost', f.cost, c),
      bp: (c) => inRange('bp', f.bp, c),
      cores: (c) => inRange('cores', f.cores, c),
      flags: (c) => f.flags.every((x) => (x === 'new' ? isNewCard(c) : x === 'banlist' ? BANLIST.cards[deckName(c.name)] !== undefined : x === 'lack' ? !collection || !collection[c.cardNo] : true)),
      effects: (c) => f.effects.every((x) => hasEffect(c, x)),
      symbols: (c) => !f.symbols.length || f.symbols.includes(symbolCount(c)),
      rarities: (c) => !f.rarities.length || f.rarities.includes(rarityCode(c)),
      families: (c) => !f.families.length || c.family.some((x) => f.families.includes(x)),
      teams: (c) => !f.teams.length || c.teams.some((x) => f.teams.includes(x)),
      keywords: (c) => f.keywords.every((k) => KEYWORDS.find((x) => x.id === k)?.test(c, texts.get(c.cardNo) ?? '') ?? true),
      owned: (c) => (f.owned === 'inDeck' ? inDeck(c) > 0 : f.owned === 'notInDeck' ? inDeck(c) === 0 : f.owned === 'notFull' ? inDeck(c) < limitOf(c.name) : true),
    };
    return t;
  }, [f, names, texts, enTexts, nameCounts, limitOf, scripts, collection]);

  // แต่ละใบตกกลุ่มไหนบ้าง (นับตัวเลขข้างตัวเลือก = ถ้าเลือกตัวนี้จะเหลือกี่ใบ)
  const { pool, near } = useMemo(() => {
    const pool: CardDef[] = [];
    const near = new Map<Group, CardDef[]>(GROUPS.map((g) => [g, []]));
    for (const c of cards) {
      if (collection && !f.showAll && !collection[c.cardNo]) continue;
      const fails = GROUPS.filter((g) => !tests[g](c));
      if (fails.length === 0) pool.push(c);
      else if (fails.length === 1) near.get(fails[0]!)!.push(c);
    }
    const cmp = SORTS.find((s) => s.id === f.sort)?.cmp ?? byTypeCost;
    pool.sort((a, b) => (f.desc ? -cmp(a, b) : cmp(a, b)));
    return { pool, near };
  }, [cards, tests, f.sort, f.desc, f.showAll, collection]);

  /** จำนวนใบถ้าเลือกตัวเลือกนี้ในกลุ่ม g (ความสามารถ = เพิ่มเงื่อนไข "และ") */
  const count = (g: Group, test: (c: CardDef) => boolean) =>
    g === 'keywords' || g === 'effects' || g === 'flags' ? pool.filter(test).length : pool.filter(test).length + near.get(g)!.filter(test).length;

  const update = (patch: Partial<Filters>) => setState((s) => ({ ...s, f: { ...s.f, ...patch } }));
  const clear = () => setState((s) => ({ ...s, f: { ...EMPTY, sort: s.f.sort, desc: s.f.desc, showAll: s.f.showAll } }));
  /** สลับ เฉพาะการ์ดที่มี ⇄ รวมที่ยังไม่มี */
  const toggleAll = () => setState((s) => ({ ...s, f: { ...s.f, showAll: !s.f.showAll, flags: s.f.flags.filter((x) => x !== 'lack') } }));
  /** เปิดหน้าต่างตัวกรอง (จำค่าเดิมไว้) · ปิดแบบยกเลิก = คืนค่าก่อนเปิด */
  const openMenu = () => setState((s) => ({ ...s, open: true, before: s.f }));
  const closeMenu = (cancel: boolean) => setState((s) => ({ f: cancel && s.before ? { ...s.before, query: s.f.query } : s.f, open: false }));

  return { f, open: state.open, openMenu, closeMenu, toggleAll, update, clear, pool, count, families, teams, keywords, texts, effects, setList, hasEffect, collection };
}

type FilterState = ReturnType<typeof useCardFilters>;

const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

/** ปุ่มตัวเลือก + ตัวเลขจำนวนใบ (เต็มช่องของตาราง) · เลือกแล้ว = พื้นเหลืองทองเหมือนกันทุกหัวข้อ */
function Chip({ on, n, onClick, children, title }: { on: boolean; n?: number; onClick: () => void; children: React.ReactNode; title?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      title={title}
      className={`flex h-11 min-w-0 items-center justify-center gap-2 rounded-md px-2 text-sm font-bold ring-1 transition ${
        on ? 'bg-yellow-300 text-slate-950 ring-yellow-100' : `bg-slate-950/70 text-white ring-white/30 hover:bg-slate-800 hover:ring-white/60 ${n === 0 ? 'opacity-35' : ''}`
      }`}
    >
      <span className="truncate">{children}</span>
      {n !== undefined && <span className={`shrink-0 text-[11px] font-normal tabular-nums ${on ? 'text-slate-800' : 'text-slate-400'}`}>{n}</span>}
    </button>
  );
}

/** แถวของหัวข้อ: ชื่อหัวข้อซ้าย · ตัวเลือกขวา (เจ้าของโปรเจกต์ส่งแนวการจัดวาง 2027-01-01) */
function Section({ title, hint, picked, onClear, children }: { title: string; hint?: string; picked: number; onClear: () => void; children: React.ReactNode }) {
  return (
    <section className="grid grid-cols-[210px_1fr] gap-5 border-b border-white/20 py-4 last:border-b-0">
      <div className="flex flex-col items-start gap-1">
        <h3 className="text-base font-black text-white">{title}</h3>
        {hint && <span className="text-xs leading-snug text-slate-400">{hint}</span>}
        {picked > 0 && (
          <button type="button" onClick={onClear} className="mt-1 h-8 rounded-md bg-white/10 px-3 text-xs font-bold text-yellow-200 hover:bg-rose-600 hover:text-white">
            {t('ล้าง ({n})', { n: picked })}
          </button>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-2">{children}</div>
    </section>
  );
}

/** เรียงลำดับ: ปุ่ม → รายการเลือก */
function SortMenu({ fl }: { fl: FilterState }) {
  const { f, update } = fl;
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" data-sort onClick={() => setOpen(true)} className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-950/80 text-sm font-bold text-white ring-1 ring-white/35 hover:bg-slate-800">
        <Icon name="sort" className={`h-5 w-5 ${f.desc ? '' : '-scale-y-100'}`} />
        {SORTS.find((x) => x.id === f.sort)?.label}
      </button>
      {open &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-6" onClick={() => setOpen(false)}>
            <div data-sort-menu className="hud-panel flex w-full max-w-xl flex-col gap-4 rounded-xl p-5" onClick={(e) => e.stopPropagation()}>
              <h2 className="text-lg font-black text-white">{t('เรียงการ์ดตาม')}</h2>
              <Grid cols={3}>
                {SORTS.map((x) => (
                  <Chip key={x.id} on={f.sort === x.id} onClick={() => update({ sort: x.id })}>
                    {x.label}
                  </Chip>
                ))}
              </Grid>
              <Grid cols={2}>
                <Chip on={!f.desc} onClick={() => update({ desc: false })}>{t('↑ น้อย→มาก')}</Chip>
                <Chip on={f.desc} onClick={() => update({ desc: true })}>{t('↓ มาก→น้อย')}</Chip>
              </Grid>
              <button type="button" onClick={() => setOpen(false)} className={`${BTN.primary} self-end px-8`}>{t('ตกลง')}</button>
            </div>
          </div>,
          portalRoot(),
        )}
    </>
  );
}

/** แถบตัวกรองคลังการ์ด */
export function FilterBar({ fl }: { fl: FilterState }) {
  const { f, update } = fl;
  const search = useRef<HTMLInputElement>(null);

  // "/" = ไปช่องค้นหา
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.key !== '/' || fl.open || el?.closest('input, textarea, select')) return;
      e.preventDefault();
      search.current?.focus();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [fl.open]);

  // ตัวกรองที่ใช้อยู่ (ป้ายกดลบทีละอัน)
  const active: { key: string; label: string; off: () => void }[] = [];
  if (f.query.trim()) active.push({ key: 'q', label: f.inText ? t('ค้นหา "{q}" (รวมเอฟเฟกต์)', { q: f.query.trim() }) : t('ค้นหา "{q}"', { q: f.query.trim() }), off: () => update({ query: '' }) });
  f.colors.forEach((x) => active.push({ key: `c${x}`, label: t('สี{color}', { color: tr(COLOR_LABEL[x]) }), off: () => update({ colors: toggle(f.colors, x) }) }));
  f.reductions.forEach((x) => active.push({ key: `d${x}`, label: t('ลดคอสต์สี{color}', { color: tr(COLOR_LABEL[x]) }), off: () => update({ reductions: toggle(f.reductions, x) }) }));
  f.types.forEach((x) => active.push({ key: `t${x}`, label: TYPE_LABEL[x], off: () => update({ types: toggle(f.types, x) }) }));
  (Object.keys(RANGES) as RangeKey[]).forEach((k) => {
    const r = f[k];
    if (r.length === 2) active.push({ key: `r-${k}`, label: `${RANGES[k].label} ${RANGES[k].fmt(r[0]!)}–${RANGES[k].fmt(r[1]!)}`, off: () => update({ [k]: [] }) });
  });
  f.sets.forEach((x) => active.push({ key: `s${x}`, label: x.startsWith('set:') ? t('ชุด {set}', { set: x.slice(4) }) : t('รหัส {no}', { no: x.slice(3) }), off: () => update({ sets: toggle(f.sets, x) }) }));
  f.flags.forEach((x) => active.push({ key: `g${x}`, label: x === 'new' ? t('การ์ดใหม่ ({version})', { version: NEW_CARDS.version }) : x === 'lack' ? t('ยังไม่มี') : 'Banlist', off: () => update({ flags: toggle(f.flags, x) }) }));
  f.effects.forEach((x) => active.push({ key: `e${x}`, label: t('ผล: {effect}', { effect: EFFECTS.find((e) => e.id === x)?.label ?? x }), off: () => update({ effects: toggle(f.effects, x) }) }));
  f.symbols.forEach((x) => active.push({ key: `y${x}`, label: t('สัญลักษณ์ {n}', { n: x === 2 ? '2+' : x }), off: () => update({ symbols: toggle(f.symbols, x) }) }));
  f.rarities.forEach((x) => active.push({ key: `r${x}`, label: t('ระดับ {r}', { r: x === 'X' ? t('X ขึ้นไป') : x }), off: () => update({ rarities: toggle(f.rarities, x) }) }));
  f.families.forEach((x) => active.push({ key: `f${x}`, label: t('เผ่า {family}', { family: familyName(x) }), off: () => update({ families: toggle(f.families, x) }) }));
  f.teams.forEach((x) => active.push({ key: `m${x}`, label: t('ทีม {team}', { team: familyName(x) }), off: () => update({ teams: toggle(f.teams, x) }) }));
  f.keywords.forEach((x) => active.push({ key: `w${x}`, label: KEYWORDS.find((k) => k.id === x)?.label ?? x, off: () => update({ keywords: toggle(f.keywords, x) }) }));
  if (f.owned !== 'all') active.push({ key: 'o', label: OWNED.find((o) => o.id === f.owned)!.label, off: () => update({ owned: 'all' }) });
  const menuCount = active.length - (f.query.trim() ? 1 : 0);

  return (
    <div className="flex flex-col gap-1.5">
      {/* ค้นหา */}
      <div className="flex items-center gap-1.5">
        <div className="relative min-w-0 flex-1">
          <input
            ref={search}
            value={f.query}
            onChange={(e) => update({ query: e.target.value })}
            onKeyDown={(e) => e.key === 'Escape' && (update({ query: '' }), e.currentTarget.blur())}
            placeholder={f.inText ? t('ค้นหาชื่อ / เผ่า / รหัส / ข้อความเอฟเฟกต์') : t('ค้นหาชื่อ / เผ่า / ทีม / รหัส  (กด / )')}
            className="h-10 w-full rounded-lg bg-slate-900 pr-[7.25rem] pl-3 text-sm text-white ring-1 ring-slate-600 focus:ring-sky-300 focus:outline-none"
          />
          {f.query && (
            <button
              type="button"
              onClick={() => (update({ query: '' }), search.current?.focus())}
              className="absolute top-1/2 right-[5.25rem] h-7 w-7 -translate-y-1/2 rounded-full text-slate-400 hover:bg-slate-700 hover:text-white"
              title={t('ล้างคำค้น')}
            >
              ×
            </button>
          )}
          <button
            type="button"
            aria-pressed={f.inText}
            onClick={() => update({ inText: !f.inText })}
            className={`absolute top-1 right-1 h-8 rounded-md px-2 text-xs font-bold transition ${f.inText ? 'bg-yellow-300 text-slate-950' : 'bg-white/10 text-slate-200 hover:bg-white/20'}`}
            title={t('ค้นในข้อความเอฟเฟกต์ด้วย (เช่น จั่ว, ทำลาย, BP+)')}
          >
            {t('ในเอฟเฟกต์')}
          </button>
        </div>
        {fl.collection && (
          <button
            type="button"
            data-show-all
            aria-pressed={f.showAll}
            onClick={fl.toggleAll}
            title={f.showAll ? t('แสดงทุกใบ (ใบที่ยังไม่มี = มืด) · แตะเพื่อดูเฉพาะการ์ดที่มี') : t('แสดงเฉพาะการ์ดที่มี · แตะเพื่อดูใบที่ยังไม่มีด้วย')}
            aria-label={t('แสดงการ์ดที่ยังไม่มีด้วย')}
            className={`flex h-10 w-[6.5rem] shrink-0 items-center justify-center gap-1.5 rounded-lg text-sm font-bold ring-1 transition ${f.showAll ? 'bg-yellow-300 text-slate-950 ring-yellow-100 hover:bg-yellow-200' : 'bg-slate-950/80 text-white ring-white/35 hover:bg-slate-800'}`}
          >
            <Icon name={f.showAll ? 'card-all' : 'card-one'} className="h-6 w-6 shrink-0" />
            {f.showAll ? t('ทุกใบ') : t('ที่มี')}
          </button>
        )}
      </div>

      {/* ตัวกรอง (หน้าต่างใหญ่) · เรียง · ล้าง */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          data-filter-open
          onClick={fl.openMenu}
          className={`flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg text-sm font-bold ring-1 transition ${menuCount > 0 ? 'bg-yellow-300 text-slate-950 ring-yellow-100 hover:bg-yellow-200' : 'bg-slate-950/80 text-white ring-white/35 hover:bg-slate-800'}`}
        >
          <Icon name="filter" className="h-5 w-5" />
          {menuCount > 0 ? t('ตัวกรอง ({n})', { n: menuCount }) : t('ตัวกรอง')}
        </button>
        <SortMenu fl={fl} />
        <button type="button" onClick={fl.clear} disabled={!active.length} title={t('ล้างตัวกรองทั้งหมด')} aria-label={t('ล้างตัวกรองทั้งหมด')} className="flex h-10 w-14 items-center justify-center rounded-lg bg-slate-950/80 text-white ring-1 ring-white/35 enabled:hover:bg-rose-700 disabled:opacity-35">
          <Icon name="trash" className="h-5 w-5" />
        </button>
      </div>

      {/* ตัวกรองที่ใช้อยู่ */}
      {active.length > 0 && (
        <div className="flex items-center gap-1 overflow-x-auto pb-1 text-[11px] whitespace-nowrap">
          {active.map((a) => (
            <button key={a.key} type="button" onClick={a.off} className="shrink-0 rounded-full bg-sky-900/70 py-1 pr-2 pl-2.5 text-sky-100 ring-1 ring-sky-400/40 hover:bg-rose-700" title={t('เอาตัวกรองนี้ออก')}>
              {a.label} <span className="font-bold">×</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const COLS: Record<number, string> = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4', 5: 'grid-cols-5', 6: 'grid-cols-6' };
const Grid = ({ cols, children }: { cols: number; children: React.ReactNode }) => <div className={`grid gap-2 ${COLS[cols]}`}>{children}</div>;

/** ช่องพิมพ์หาตัวเลือกในหัวข้อ (เผ่า / ความสามารถ) */
function FindBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative">
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full h-10 rounded-md bg-slate-950 pr-7 pl-3 text-sm text-white ring-1 ring-slate-700 focus:ring-sky-300 focus:outline-none"
      />
      {value && (
        <button type="button" onClick={() => onChange('')} className="absolute top-1/2 right-1 h-5 w-5 -translate-y-1/2 rounded-full text-slate-400 hover:bg-slate-700 hover:text-white">
          ×
        </button>
      )}
    </div>
  );
}

/** หน้าต่างตัวกรอง: หัวข้อซ้าย ตัวเลือกขวา · ผลในคลังเปลี่ยนทันที · ยกเลิก / Esc = คืนค่าก่อนเปิด */
export function FilterMenu({ fl }: { fl: FilterState }) {
  const { f, update, count } = fl;
  const [familyQuery, setFamilyQuery] = useState('');
  const familyList = fl.families.filter((x) => !familyQuery.trim() || x.includes(familyQuery.trim()) || (isEn && familyName(x).toLowerCase().includes(familyQuery.trim().toLowerCase())));
  const [keywordQuery, setKeywordQuery] = useState('');
  // ตัวที่เลือกไว้แสดงเสมอ (ไม่งั้นพิมพ์หาอันอื่นแล้วเอาออกไม่ได้)
  const keywordShown = fl.keywords.filter((k) => plain(k.label).includes(plain(keywordQuery)) || f.keywords.includes(k.id));
  const familyShown = [...new Set([...f.families, ...familyList])];

  const close = useRef(fl.closeMenu);
  close.current = fl.closeMenu;
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close.current(true);
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-8 py-4">
    <div data-filter-menu role="dialog" aria-label={t('ตัวกรองการ์ด')} className="hud-panel flex h-full max-h-[900px] w-full max-w-[1240px] flex-col overflow-hidden rounded-xl">
      <div className="flex items-baseline justify-center gap-3 border-b-2 border-sky-400/70 bg-slate-900 py-3">
        <h2 className="text-xl font-black text-white">{t('ตัวกรองการ์ด')}</h2>
        <span className="text-sm text-slate-300 tabular-nums">{t('พบ {n} ใบ', { n: fl.pool.length })}</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-8">
        <Section title={t('สี')} hint={t('เลือกหลายสี = มีสีใดสีหนึ่ง')} picked={f.colors.length} onClear={() => update({ colors: [] })}>
          <Grid cols={6}>
            {COLORS.map((c) => (
              <Chip key={c.id} on={f.colors.includes(c.id)} n={count('colors', (x) => x.colors.includes(c.id))} onClick={() => update({ colors: toggle(f.colors, c.id) })}>
                <span className="flex items-center gap-1.5">
                  <span className={`h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-black/40 ${c.swatch}`} />
                  {tr(COLOR_LABEL[c.id])}
                </span>
              </Chip>
            ))}
          </Grid>
        </Section>
        <Section title={t('ประเภทการ์ด')} picked={f.types.length} onClear={() => update({ types: [] })}>
          <Grid cols={5}>
            {TYPE_ORDER.map((x) => (
              <Chip key={x} on={f.types.includes(x)} n={count('types', (c) => c.type === x)} onClick={() => update({ types: toggle(f.types, x) })}>
                {TYPE_LABEL[x]}
              </Chip>
            ))}
          </Grid>
        </Section>
        <Section title={t('ระดับ')} picked={f.rarities.length} onClear={() => update({ rarities: [] })}>
          <Grid cols={6}>
            {RARITIES.map((r) => (
              <Chip key={r} on={f.rarities.includes(r)} n={count('rarities', (x) => rarityCode(x) === r)} title={r === 'X' ? t('X-Rare ขึ้นไป') : undefined} onClick={() => update({ rarities: toggle(f.rarities, r) })}>
                {r === 'X' ? 'X+' : r}
              </Chip>
            ))}
          </Grid>
        </Section>
        <Section title={fl.collection ? t('การ์ดใหม่ / Banlist / ยังไม่มี') : t('การ์ดใหม่ / Banlist')} picked={f.flags.length} onClear={() => update({ flags: [] })}>
          <Grid cols={3}>
            <Chip on={f.flags.includes('new')} n={count('flags', (x) => isNewCard(x))} onClick={() => update({ flags: toggle(f.flags, 'new') })}>
              {t('การ์ดใหม่ ({version})', { version: NEW_CARDS.version })}
            </Chip>
            <Chip on={f.flags.includes('banlist')} n={count('flags', (x) => BANLIST.cards[deckName(x.name)] !== undefined)} onClick={() => update({ flags: toggle(f.flags, 'banlist') })}>
              {t('อยู่ใน Banlist')}
            </Chip>
            {fl.collection && <Chip on={f.flags.includes('lack')} n={f.showAll ? count('flags', (x) => !fl.collection![x.cardNo]) : undefined} onClick={() => update({ showAll: true, flags: toggle(f.flags, 'lack') })}>
                {t('เฉพาะใบที่ยังไม่มี')}
              </Chip>}
          </Grid>
        </Section>

        {(Object.keys(RANGES) as RangeKey[]).map((k) => (
          <Section key={k} title={RANGES[k].label} hint={k === 'bp' ? t('ดูที่เลเวลสูงสุด') : k === 'cores' ? t('คอร์ที่ต้องวางให้ถึงเลเวลแรก') : undefined} picked={f[k].length ? 1 : 0} onClear={() => update({ [k]: [] })}>
            <RangeSlider k={k} value={f[k]} onChange={(v) => update({ [k]: v })} />
          </Section>
        ))}

        <Section title={t('ผลของเอฟเฟกต์')} hint={t('อ่านจากเอฟเฟกต์ที่การ์ดทำได้ · เลือกหลายอัน = ต้องมีครบทุกอัน')} picked={f.effects.length} onClear={() => update({ effects: [] })}>
          <Grid cols={4}>
            {fl.effects.map((e) => (
              <Chip key={e.id} on={f.effects.includes(e.id)} n={count('effects', (x) => fl.hasEffect(x, e.id))} title={e.label} onClick={() => update({ effects: toggle(f.effects, e.id) })}>
                {e.label}
              </Chip>
            ))}
          </Grid>
        </Section>

        <SetSection fl={fl} />

        <Section title={t('สัญลักษณ์ลดคอสต์')} hint={t('สีของช่องลดคอสต์ · เลือกหลายสี = มีสีใดสีหนึ่ง')} picked={f.reductions.length} onClear={() => update({ reductions: [] })}>
          <Grid cols={6}>
            {COLORS.map((c) => (
              <Chip key={c.id} on={f.reductions.includes(c.id)} n={count('reductions', (x) => reductionColors(x).includes(c.id))} onClick={() => update({ reductions: toggle(f.reductions, c.id) })}>
                <span className="flex items-center gap-1.5">
                  <span className={`h-3 w-3 shrink-0 rounded-full ${c.swatch}`} />
                  {tr(COLOR_LABEL[c.id])}
                </span>
              </Chip>
            ))}
          </Grid>
        </Section>

          <Section title={t('สัญลักษณ์')} picked={f.symbols.length} onClear={() => update({ symbols: [] })}>
            <Grid cols={4}>
              {SYMBOLS.map((y) => (
                <Chip key={y} on={f.symbols.includes(y)} n={count('symbols', (x) => symbolCount(x) === y)} onClick={() => update({ symbols: toggle(f.symbols, y) })}>
                  {y === 2 ? '2+' : y}
                </Chip>
              ))}
            </Grid>
          </Section>

        <Section title={t('ความสามารถ')} hint={t('เลือกหลายอัน = ต้องมีครบทุกอัน')} picked={f.keywords.length} onClear={() => update({ keywords: [] })}>
          <FindBox value={keywordQuery} onChange={setKeywordQuery} placeholder={t('พิมพ์ชื่อความสามารถเพื่อหา')} />
          <div data-keyword-list className="max-h-64 overflow-y-auto p-0.5">
            <Grid cols={4}>
              {keywordShown.map((k) => (
                <Chip
                  key={k.id}
                  on={f.keywords.includes(k.id)}
                  n={count('keywords', (x) => k.test(x, fl.texts.get(x.cardNo) ?? ''))}
                 
                  title={k.label}
                  onClick={() => update({ keywords: toggle(f.keywords, k.id) })}
                >
                  {k.label}
                </Chip>
              ))}
            </Grid>
            {keywordShown.length === 0 && <div className="py-2 text-center text-xs text-slate-500">{t('ไม่พบความสามารถนี้')}</div>}
          </div>
        </Section>

        <Section title={t('เผ่า')} picked={f.families.length} onClear={() => update({ families: [] })}>
          <FindBox value={familyQuery} onChange={setFamilyQuery} placeholder={t('พิมพ์ชื่อเผ่าเพื่อหา')} />
          <div className="max-h-64 overflow-y-auto p-0.5">
            <Grid cols={4}>
              {familyShown.map((x) => (
                <Chip key={x} on={f.families.includes(x)} n={count('families', (c) => c.family.includes(x))} title={familyName(x)} onClick={() => update({ families: toggle(f.families, x) })}>
                  {familyName(x)}
                </Chip>
              ))}
            </Grid>
            {familyShown.length === 0 && <div className="py-2 text-center text-xs text-slate-500">{t('ไม่พบเผ่านี้')}</div>}
          </div>
        </Section>

        {fl.teams.length > 0 && (
          <Section title={t('ทีม')} picked={f.teams.length} onClear={() => update({ teams: [] })}>
            <Grid cols={2}>
              {fl.teams.map((x) => (
                <Chip key={x} on={f.teams.includes(x)} n={count('teams', (c) => c.teams.includes(x))} title={familyName(x)} onClick={() => update({ teams: toggle(f.teams, x) })}>
                  {familyName(x)}
                </Chip>
              ))}
            </Grid>
          </Section>
        )}

        <Section title={t('การ์ดในเด็ค')} picked={f.owned === 'all' ? 0 : 1} onClear={() => update({ owned: 'all' })}>
          <Grid cols={4}>
            {OWNED.map((o) => (
              <Chip key={o.id} on={f.owned === o.id} onClick={() => update({ owned: o.id })}>
                {o.label}
              </Chip>
            ))}
          </Grid>
        </Section>
      </div>

      <div className="flex items-center gap-4 border-t border-white/20 bg-slate-900 px-8 py-3">
        <button type="button" onClick={() => update({ ...EMPTY, query: f.query, inText: f.inText, showAll: f.showAll, sort: f.sort, desc: f.desc })} className="flex h-12 items-center gap-2 rounded-lg bg-slate-950 px-5 text-sm font-bold text-white ring-1 ring-white/35 hover:bg-rose-700">
          <Icon name="trash" className="h-5 w-5" />
          {t('ล้างทั้งหมด')}
        </button>
        <button type="button" data-filter-cancel onClick={() => fl.closeMenu(true)} className="ml-auto h-12 w-48 rounded-lg bg-slate-950 text-base font-black text-white ring-1 ring-white/35 hover:bg-slate-800">
          {t('ยกเลิก')}
        </button>
        <button type="button" data-filter-ok onClick={() => fl.closeMenu(false)} className={`${BTN.primary} h-12 w-60 text-base`}>
          {t('ดูการ์ด {n} ใบ', { n: fl.pool.length })}
        </button>
      </div>
    </div>
    </div>,
    portalRoot(),
  );
}

/** แถบเลื่อนสองหัว (ต่ำสุด–สูงสุด) · ค่าเต็มแถบ = ไม่กรอง */
function RangeSlider({ k, value, onChange }: { k: RangeKey; value: number[]; onChange: (v: number[]) => void }) {
  const r = RANGES[k];
  const lo = value.length === 2 ? value[0]! : r.min;
  const hi = value.length === 2 ? value[1]! : r.max;
  const set = (a: number, b: number) => onChange(a <= r.min && b >= r.max ? [] : [a, b]);
  const pct = (v: number) => ((v - r.min) / (r.max - r.min)) * 100;
  return (
    <div className="flex items-center gap-3 text-xs">
      <span className="w-14 shrink-0 text-right font-bold text-sky-200 tabular-nums">{r.fmt(lo)}</span>
      <div className="dual-range relative h-6 flex-1">
        <div className="absolute top-1/2 h-1.5 w-full -translate-y-1/2 rounded-full bg-slate-700" />
        <div className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-sky-400" style={{ left: `${pct(lo)}%`, right: `${100 - pct(hi)}%` }} />
        <input type="range" min={r.min} max={r.max} step={r.step} value={lo} aria-label={t('{label} ต่ำสุด', { label: r.label })} onChange={(e) => set(Math.min(Number(e.target.value), hi), hi)} />
        <input type="range" min={r.min} max={r.max} step={r.step} value={hi} aria-label={t('{label} สูงสุด', { label: r.label })} onChange={(e) => set(lo, Math.max(Number(e.target.value), lo))} />
      </div>
      <span className="w-14 shrink-0 font-bold text-sky-200 tabular-nums">{r.fmt(hi)}</span>
    </div>
  );
}

/** ชุด: ต้นรหัสที่พิมพ์บนการ์ด (BS31, P14 …) · เอาตัวเลือก "ชุดในเกม" ออกแล้ว (เจ้าของโปรเจกต์กำหนด 86.3.1) */
function SetSection({ fl }: { fl: FilterState }) {
  const { f, update, count } = fl;
  const list = fl.setList.no;
  const test = (id: string) => (c: CardDef) => prefixOf(c) === id;
  return (
    <Section title={t('ชุด (รหัสบนการ์ด)')} hint={t('เลือกหลายชุด = ชุดใดชุดหนึ่ง')} picked={f.sets.length} onClear={() => update({ sets: [] })}>
      <div className="max-h-64 overflow-y-auto p-0.5">
        <Grid cols={4}>
          {list.map((id) => {
            const key = `no:${id}`;
            return (
              <Chip key={key} on={f.sets.includes(key)} n={count('sets', test(id))} onClick={() => update({ sets: toggle(f.sets, key) })}>
                {id}
              </Chip>
            );
          })}
        </Grid>
      </div>
    </Section>
  );
}

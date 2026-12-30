/**
 * สคริปต์เอฟเฟกต์ของชุด SD15 (属性開眼デッキ【トパーズ】 · "ชุด: SD15") · ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';

type ShieldColor = 'red' | 'purple' | 'green' | 'white' | 'yellow' | 'blue';

const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const L2 = [2];
const L3 = [3];
const L23 = [2, 3];
const NO = { label: 'ไม่ใช้', steps: [] as Step[] };
const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', options: [{ label, steps, ...(cond ? { if: cond } : {}) }, NO] });
const when = (cond: Condition, steps: Step[]): Step => ({ do: 'when', if: cond, steps });
const rushOf = (color: ShieldColor, steps: Step[]): Step => when({ rush: { color, count: 1 } }, steps);
const has = (word: string): CardFilter => ({ textIncludes: [word], textAtLevel: true });
const onAttack = (levels: number[], steps: Step[]) => ({ kind: 'trigger' as const, on: 'attack' as const, levels, steps });
const onBlock = (levels: number[], steps: Step[]) => ({ kind: 'trigger' as const, on: 'block' as const, levels, steps });
const onSummon = (levels: number[], steps: Step[]) => ({ kind: 'trigger' as const, on: 'summon' as const, levels, steps });
const OWN_ATTACK_STEP = { ownTurnOnly: true as const, attackStepOnly: true as const };
const OPP_ATTACK_STEP = { oppTurnOnly: true as const, attackStepOnly: true as const };
const IN_OPP_ATTACK_STEP: Condition = { all: [{ oppTurn: true }, { attackStep: true }] };
const destroy = (maxBp: number, count = 1): Step => ({ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxBp }, ...(count > 1 ? { count } : {}) }) as Step;
const DESTROY_NEXUS: Step = { do: 'destroyChosenOpponent', filter: { types: ['nexus'] } };
const VOID_SELF: Step = { do: 'voidCore', to: 'self', count: 1 };
const EXHAUST: Step = { do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } };
const OPP_LIFE: Step = { do: 'opponentLifeToReserve', count: 1 };
const DRAW: Step = { do: 'draw', count: 1 };
const HEAVY_TYPES = ['spirit', 'brave', 'nexus', 'magic'] as ('spirit' | 'brave' | 'nexus' | 'magic')[];
const heavy = (levels: number[], ...colors: ShieldColor[]) => ({ kind: 'effectImmune' as const, levels, scope: 'self' as const, colors, types: HEAVY_TYPES });
/** "เมื่อทำลายเฉพาะสปิริตของคู่แข่งจากการต่อสู้เทียบ BP, …" (ในการต่อสู้นี้) */
const onWin = (steps: Step[]): Step => ({ do: 'onBattleWin', steps: [when({ battleDestroyedOnly: { types: SPIRIT } }, steps)] });
/** สีและเจ็มเป็นสีเขียวด้วย */
const alsoGreen = (levels: number[]) => [
  { kind: 'colorAlso' as const, levels, color: 'green' as const },
  { kind: 'symbolAlsoColor' as const, levels, color: 'green' as const },
];
void [L3, rushOf, NO, may, has, onAttack, onBlock, OWN_ATTACK_STEP, OPP_ATTACK_STEP, IN_OPP_ATTACK_STEP, destroy, DESTROY_NEXUS, VOID_SELF, EXHAUST, OPP_LIFE, DRAW, heavy, onWin, alsoGreen, ALL3, L23];
/** 天霊 */
const ANGEL = 'วิญญาณเทพ';
const CHARGE = (levels: number[]) => ({ kind: 'bpMinusBoost' as const, levels, amount: 1000 });
const debuff = (amount: number): Step => ({ do: 'debuffChosenOpponent', amount, filter: { types: SPIRIT } });

export const SD15_SCRIPTS: Record<string, CardScript> = {
  นางฟ้าพาทิเอล: [CHARGE(ALL2)],
  // กลายเป็น BP0 พร้อมกันหลายตัว = เสื่อมสภาพทุกตัว (Q16638)
  นางฟ้ามาคาเอล: [CHARGE(ALL2), { kind: 'exhaustOppAtZero', levels: L2 }],
  นางฟ้าอาร์เชล: [onAttack(ALL3, [debuff(1000)]), { kind: 'trigger', on: 'destroyed', levels: L23, steps: [{ do: 'opponentCannotAttack', types: ['spirit', 'brave'], filter: { maxCost: 3 } }] }],
  // BP ต่ำกว่าหลังถูกป้องกันก็นับ: ตรวจตอนตัดสินผล (Q16641)
  นางฟ้าแอกเซลา: [onAttack(ALL3, [debuff(2000)]), onAttack(L23, [{ do: 'battleAsUnblocked', belowAttackerBp: true }])],
  นางฟ้าบลาสทิเอล: [
    CHARGE(ALL3),
    { kind: 'lifeImmuneLowCost', levels: L23, maxBp: 4000, ownOnly: true, if: IN_OPP_ATTACK_STEP },
    { kind: 'replaceDestroy', levels: L3, subject: { self: true }, toHand: true, afterDestroy: true, battle: true, auto: true },
  ],
  แองเจลอยด์: [
    // ภาคบังคับ: ต้องอัญเชิญเท่าที่ทำได้ (Q21604)
    onSummon([1], [{ do: 'summonFromTrashFree', filter: { types: ['spirit'], family: ANGEL, maxCost: 3 }, max: 3, mandatory: true }]),
    // ป้องกันไม่ได้ตลอดเทิร์น (Q21605)
    { kind: 'trigger', on: 'attack', granted: true, levels: [], steps: [{ do: 'disableChosenOpponent', filter: { types: SPIRIT }, blockOnly: true }] },
  ],
  // ตัวที่ BP0 อยู่ก่อนไม่เสื่อมสภาพ (Q26547) · มีผลกับ BP- ที่ตามมาในเทิร์นนี้ด้วย (Q26548)
  แอสเซนชันซีโร่: [{ kind: 'magic', timing: 'flash', steps: [{ do: 'exhaustAtZeroThisTurn' }, debuff(2000)] }],
  เมจิคัลดรอว์: [
    { kind: 'magic', timing: 'main', steps: [DRAW, { do: 'revealTakeAll', count: 5, filter: { types: ['spirit'], textIncludes: ['Charge'] }, rest: 'top' }] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: -3000 }] },
  ],
  'นางฟ้านักรบ อิกเซล': [
    // Lv2-3: ตัวที่กลายเป็น BP0 ด้วยเอฟเฟกต์ของสปิริตนี้ถูกทำลาย (บรรทัดที่ 3)
    onAttack(ALL3, [{ do: 'when', if: { selfLevelAtLeast: 2 }, steps: [{ ...debuff(3000), destroyAtZero: true } as Step], else: [debuff(3000)] }]),
    // ถูกทำลายพร้อมกัน 2 ตัว = กลับมือทั้งคู่ จั่ว 1 ใบ (Q16644)
    { kind: 'trigger', on: 'allyDestroyed', subject: { types: SPIRIT, maxCost: 3, byOpponentEffect: true }, levels: ALL3, oncePerBatch: true, steps: [{ do: 'subjectToHand', batch: true }, DRAW] },
    [],
  ],
};

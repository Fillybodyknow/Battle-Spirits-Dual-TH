/**
 * สคริปต์เอฟเฟกต์ของชุด SD14 (属性開眼デッキ【エメラルド】 · "ชุด: SD14") · ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i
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
/** 怪虫 */
const BUG = 'ปรสิต';
const blue = (steps: Step[]) => rushOf('blue', steps);
const destroyCost = (maxCost: number): Step => ({ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxCost } });
const VOID_ALLY: Step = { do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT } };

export const SD14_SCRIPTS: Record<string, CardScript> = {
  'พลหอก แอนต์แมน': [onAttack(L2, [{ do: 'buffSelf', amount: 1000, per: { reserveCores: true }, untilBattleEnd: true }])],
  ทาเคะยันมะ: [{ kind: 'trigger', on: 'destroyed', levels: ALL2, steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, family: BUG }, count: 1 }, blue([destroyCost(2)])] }],
  อิเนโกะบัตตะ: [{ kind: 'quick' }, onAttack(L2, [VOID_ALLY, blue([{ do: 'opponentMagicBanThisBattle', filter: { types: ['magic'], color: 'white' } }])])],
  'ดาร์ก-จิกะวอสป์': [{ kind: 'quick', then: [blue([destroyCost(3)])] }],
  ทารันไซเดอร์: [onSummon(ALL2, [EXHAUST]), { kind: 'voidGainPlus', levels: L2, amount: 1 }],
  'แมลงดาบคู่ โนโคจิราฟา': [
    onSummon(ALL3, [{ do: 'opponentExhaustsOwn', count: 2 }]),
    onAttack(L23, [{ do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT, ...has('Quick') } }, { do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT, ...has('Quick') }, notChosen: true }]),
  ],
  // เบรฟให้ผู้รวมร่างแค่เอฟเฟกต์ [รวมร่าง] (ผู้รวมร่างไม่มี Quick Q21598)
  'ด้วงบิน นิโทคุวากาตะ': [{ kind: 'quick' }, { kind: 'trigger', on: ['attack', 'block'], granted: true, levels: [], steps: [{ do: 'atBattleEnd', steps: [VOID_ALLY] }] }],
  อินเซกต์แอสเซมเบิล: [{ kind: 'magic', timing: 'flash', steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, family: BUG }, count: 3 }, blue([destroyCost(3)])] }],
  'เทพพฤกษาเกราะ เฮราค-ไดนัส': [
    // สปิริตตัวเดียวป้องกันไม่ได้ (Q16628) · เราเลือกตัวที่จะสู้ (Q16629) · Shield กันไม่ได้ (Q16631)
    [
      { kind: 'trigger', on: 'attack', levels: ALL3, ownTurnOnly: true, steps: [{ do: 'pairBlock', ultimateFree: true }] },
      { kind: 'trigger', on: 'allyAttack', levels: ALL3, ownTurnOnly: true, subject: { other: true, types: SPIRIT, card: has('Quick') }, steps: [{ do: 'pairBlock', attacker: 'subject', ultimateFree: true }] },
    ],
    // ตัวนี้เองได้ด้วย (Q16634)
    { kind: 'staticBp', levels: L23, scope: { own: { types: SPIRIT, family: BUG } }, amount: 2000 },
  ],
};

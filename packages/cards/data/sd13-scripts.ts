/**
 * สคริปต์เอฟเฟกต์ของชุด SD13 (属性開眼デッキ【アメジスト】 · "ชุด: SD13") · ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i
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
/** 無魔 */
const UNDEAD = 'ผีอมตะ';
const EXHAUSTED = { types: SPIRIT, state: 'exhausted' as const };
const destroyEx = (extra: CardFilter = {}, count = 1): Step => ({ do: 'destroyChosenOpponent', filter: { ...EXHAUSTED, ...extra }, ...(count > 1 ? { count } : {}) }) as Step;
const yellow = (steps: Step[]) => rushOf('yellow', steps);
void UNDEAD;

export const SD13_SCRIPTS: Record<string, CardScript> = {
  อเมทิสแบต: [{ kind: 'trigger', on: 'destroyed', levels: ALL2, steps: [destroyEx({ maxCost: 3 })] }],
  // ตัวนี้เองถูกทำลายก็ทำงาน (Q16612) · เอฟเฟกต์ [รวมร่าง] = คอร์ของสปิริตรวมร่าง (Q16613) · คอร์หมด = สูญสลาย (Q16614)
  'โบน-แคต': [{ kind: 'trigger', on: 'allyDestroyed', subject: { types: SPIRIT, color: 'purple', maxCost: 3, byOpponentEffect: true, bySpirit: true }, levels: ALL2, steps: [{ do: 'destroyerCoresToTrash' }] }],
  'โบน-ไบซัน': [{ kind: 'trigger', on: 'destroyed', levels: L23, steps: [destroyEx(), yellow([DRAW])] }],
  'ซอมบี้-ฮอว์ก': [onSummon(ALL2, [DRAW, yellow([{ do: 'levelOneChosenThisTurn', filter: { types: SPIRIT } }])])],
  'เคานต์มังกรซาก โดคู-รอน': [
    // Lv เท่ากันหลายตัว = เลือกได้ (Q16619)
    onSummon(ALL2, [DRAW, yellow([{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT, highestLevel: true } }])]),
    onAttack(L2, [destroyEx()]),
  ],
  'ดยุกอสูรมรณะ เดธไลออน': [onAttack(ALL2, [destroyEx({ maxCost: 6 }), yellow([{ do: 'battleUnblockableLevel', level: 2 }, { do: 'battleUnblockableLevel', level: 3 }])])],
  'ชาโดว์-เมเดน': [onSummon([1], [DRAW]), { kind: 'trigger', on: 'attack', granted: true, levels: [], steps: [destroyEx({ noBraves: true })] }],
  โซลลีป: [{ kind: 'magic', timing: 'flash', steps: [destroyEx({ maxCost: 4 }), yellow([{ do: 'colorSetChosenThisTurn', filter: { types: SPIRIT } }])] }],
  'ราชามังกรชั่วร้าย เคิร์สดราก้อน': [
    onSummon(ALL3, [destroyEx({}, 2), { do: 'draw', count: 1, per: { destroyedByThis: true } }]),
    // คนละตัว ตัวละ 1 เม็ด (Charge เพิ่ม = เม็ดที่เกินเลือกตัวใดก็ได้ Q16621)
    onAttack(L23, [{ do: 'removeOpponentCores', count: 2, distinct: true, filter: { types: SPIRIT }, to: 'reserve' }]),
  ],
};

/**
 * สคริปต์เอฟเฟกต์ของชุด PR02 (โปรโมภาค Sword Eyes: LM13 / PX13 … · "ชุด: PR02") · ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i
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
const STAY = (levels: number[]) => ({ kind: 'stayOnReturn' as const, levels });
const SPIRITS_ATTACK_STEP: Condition = { attackStep: true };

export const PR02_SCRIPTS: Record<string, CardScript> = {
  // ผู้รวมร่างไม่ได้ Charge (Q21843) · ตัวที่เสื่อมสภาพก็เลือกระบุได้ (Q21844)
  'ดาบศักดิ์สิทธิ์แห่งแสงและความมืด ไชนิ่ง-ออฟ-ดาร์ก': [
    { kind: 'bpDestroyBoost', levels: [1], amount: 1000 },
    {
      kind: 'trigger',
      on: 'attack',
      granted: true,
      levels: [],
      steps: [destroy(5000), may('เลือกระบุสปิริตของคู่แข่ง 1 ตัวที่จะโจมตี', [{ do: 'chooseBlockers', direct: true, filter: { types: SPIRIT } }], { opponentHas: { types: SPIRIT } })],
    },
  ],
  // อยู่เดี่ยวไม่มี Charge (Q21847) · อัญเชิญแบบรวมร่างโดยตรง = เสื่อมสภาพ 2 ตัว (Q21848)
  'ดาบอาถรรพ์แห่งสายลม อุสึบะ-ฮายาเตะ': [{ kind: 'quick' }, onSummon([1], [EXHAUST]), { kind: 'exhaustCountBoost', levels: [], amount: 1, granted: true }],
  // ผู้รวมร่างไม่ได้ Charge (Q21850) · Rush ไม่ต้องมีเจ็มตามเงื่อนไข (Q21851)
  'ดาบแสงแห่งรัตติกาลสีขาว มิดไนท์-โซลาร์': [
    { kind: 'refreshCountBoost', levels: [1], amount: 1 },
    { kind: 'rushIgnore', granted: true, levels: [] },
    { kind: 'trigger', on: ['attack', 'block'], granted: true, levels: [], steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, noBraves: true }, count: 1 }] },
  ],
  // วางที่ไลฟ์ก็ไม่ได้ (Q18476)
  'สมิงศักดิ์สิทธิ์เพลิง อิกนิส-ทีเกอร์': [{ kind: 'voidGainLock', levels: ALL3, if: { mainStep: true } }, STAY(ALL3), onAttack(L23, [destroy(3000, 2)])],
  'เทพนักรบเขา เนปจูน-ไคชิน': [
    { kind: 'lifeImmuneLowCost', levels: ALL2, if: SPIRITS_ATTACK_STEP, unblockableOnly: true },
    STAY(ALL2),
    onAttack(L2, [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT, maxBp: 10000 } }]),
  ],
  // BP0 ไม่ถูกทำลาย (Q18484)
  'ราชินีแห่งบุปผา คัทลียา': [
    { kind: 'noAttackTriggers', levels: ALL3 },
    STAY(ALL3),
    { kind: 'trigger', on: ['attack', 'block'], levels: L23, steps: [{ do: 'debuffChosenOpponent', amount: 3000, filter: { types: SPIRIT } }] },
  ],
  'ดยุกหมาป่าเงิน ไบ-เรอัน': [{ kind: 'noFreeSpiritSummon', levels: ALL2 }, STAY(ALL2), onAttack(L2, [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxCost: 4 } }])],
  // ตัวนี้เองก็ฟื้นสภาพไม่ได้ แต่การคงอยู่บนฟิลด์ในรูปแบบฟื้นสภาพไม่ใช่การฟื้นสภาพ (Q18491)
  'จักรพรรดิยมโลก ฮาเดอุส': [
    { kind: 'opponentNoRefresh', levels: ALL3, filter: { types: SPIRIT }, if: SPIRITS_ATTACK_STEP, anyRefresh: true, bothSides: true },
    STAY(ALL3),
    onAttack(L23, [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, state: 'exhausted' } }]),
  ],
};

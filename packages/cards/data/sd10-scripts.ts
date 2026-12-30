/**
 * สคริปต์เอฟเฟกต์ของชุด SD10 (ツルギデッキ【シャイニングチャージ】 · "ชุด: SD10")
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i · 強化 = Charge ([เอฟเฟกต์ทำลาย BP] ขอบเขต +1000)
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
const rush = (steps: Step[]): Step => when({ rush: { color: 'green', count: 1 } }, steps);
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
void [L3, may, has, onAttack, onBlock, OWN_ATTACK_STEP, OPP_ATTACK_STEP, IN_OPP_ATTACK_STEP, destroy, DESTROY_NEXUS, VOID_SELF, EXHAUST, OPP_LIFE, DRAW, heavy, onWin, alsoGreen, ALL3, L23];
/** 星竜 */
const STAR = 'มังกรดวงดาว';
const CHARGE = (levels: number[]) => ({ kind: 'bpDestroyBoost' as const, levels, amount: 1000 });

export const SD10_SCRIPTS: Record<string, CardScript> = {
  'ไลท์-เบลดรา': [CHARGE(ALL3)],
  'กลอรี่-การ์ดเลอร์': [onAttack(ALL2, [{ do: 'buffSelf', amount: 2000, untilBattleEnd: true }]), CHARGE(L2)],
  'มิราจ-ไวเวิร์น': [onAttack(L23, [DRAW])],
  'มังกรไอน้ำ ซีสโมกเกอร์': [{ kind: 'trigger', on: 'destroyed', levels: ALL2, steps: [destroy(4000)] }],
  'บรอนซ์-เวิร์ม': [CHARGE(ALL3)],
  'มง-โดซูน': [],
  'มังกรเพลิงหมุน ไฟร์สตอร์ม': [onAttack(ALL3, [destroy(3000)])],
  // ตัวนี้เองที่ Lv2 ได้ด้วย (Q16580)
  'ดราก้อน-แอนนูลาร์': [{ kind: 'staticBp', levels: ALL2, if: { ownAttackStep: true }, scope: { own: { types: SPIRIT, ...has('Charge') } }, amount: 2000 }, CHARGE(L2)],
  'ซันพิลลาร์-ดราก้อน': [onSummon(ALL2, [{ do: 'returnFromTrash', filter: { types: ['spirit', 'brave'], family: STAR } }]), CHARGE(L2)],
  'มังกรฟ้าคะนอง ซูเปอร์เซลล์-ดรากูน': [
    onSummon(ALL3, [destroy(4000, 2)]),
    // จำนวนตัวที่มี Charge เปลี่ยนระหว่างการต่อสู้ = BP เปลี่ยนตาม (Q16583)
    { kind: 'staticBp', levels: L23, if: { selfAttacking: true }, scope: { self: true }, amount: 2000, perAllies: { types: SPIRIT, ...has('Charge') } },
    // ตัวที่เสื่อมสภาพก็เลือกระบุได้ (Q16582)
    onAttack(L3, [may('เลือกระบุสปิริตของคู่แข่ง 1 ตัวที่จะโจมตี', [{ do: 'chooseBlockers', direct: true, filter: { types: SPIRIT } }], { opponentHas: { types: SPIRIT } })]),
  ],
  ดัสต์เวิร์ล: [onSummon([1], [DESTROY_NEXUS]), { kind: 'trigger', on: 'attack', granted: true, levels: [], steps: [destroy(3000)] }],
  นครดาราแห่งแมกมาปะทุ: [
    { kind: 'staticBp', levels: ALL2, if: { ownAttackStep: true }, scope: { own: { types: SPIRIT, family: STAR } }, amount: 2000 },
    // ทำลายพร้อมกันหลายตัว = ครั้งเดียว (Q24164)
    { kind: 'trigger', on: 'oppDestroyed', subject: { types: SPIRIT, byEffect: true }, levels: L2, attackStepOnly: true, oncePerBatch: true, steps: [DRAW] },
  ],
  แท่นยิงมังกรมุ่งสู่ฟ้า: [
    // [เอฟเฟกต์ทำลาย BP]: Charge เพิ่มขอบเขต (Q24168) · Shield แดงกันได้ (Q24165)
    { kind: 'trigger', on: 'lifeLost', levels: ALL2, ...OPP_ATTACK_STEP, steps: [{ do: 'when', if: { lifeLostByOpponentEffect: true }, steps: [], else: [{ do: 'destroyAttacker', filter: { types: SPIRIT }, maxBp: 5000 }] }] },
    // เทียบ BP หรือเอฟเฟกต์ก็ได้ (Q24166) · พร้อมกันหลายตัว = ครั้งเดียว (Q24167)
    { kind: 'trigger', on: 'oppDestroyed', subject: { types: SPIRIT, card: has('Charge') }, levels: L2, ...OWN_ATTACK_STEP, oncePerBatch: true, steps: [DESTROY_NEXUS] },
  ],
  ทวินเฟลม: [{ kind: 'magic', timing: 'flash', steps: [destroy(2000, 2)] }],
  // ตัวที่ถูกทำลายคงอยู่บนสนามด้วยเอฟเฟกต์อื่น = ยังจบแอทแท็คสเต็ป (Q26531)
  ไฟร์วอลล์: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        may('ทำลายสปิริตสีแดงของเรา 1 ตัว: เมื่อจบการต่อสู้นี้ จบแอทแท็คสเต็ป', [{ do: 'destroyOwn', filter: { types: SPIRIT, color: 'red' }, then: [{ do: 'endAttackStepAfterBattle' }] }], {
          all: [IN_OPP_ATTACK_STEP, { allyHas: { types: SPIRIT, color: 'red' } }],
        }),
      ],
    },
  ],
  ชาร์จดรอว์: [
    { kind: 'magic', timing: 'main', steps: [{ do: 'draw', count: 2 }, { do: 'revealTakeAll', count: 2, filter: { types: ['spirit', 'brave'], textIncludes: ['Charge'] }, rest: 'top' }] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 3000 }] },
  ],
  'มังกรเจิดจรัส ไชนิ่ง-ดราก้อน': [
    onSummon(ALL3, [{ do: 'summonFromHandFree', filter: { types: ['brave'], color: 'red' } }]),
    // Charge ของตัวเองที่ Lv3 เพิ่มขอบเขตนี้ด้วย (Q16585)
    onAttack(L23, [destroy(5000)]),
    CHARGE(L3),
  ],
};

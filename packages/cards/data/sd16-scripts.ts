/**
 * สคริปต์เอฟเฟกต์ของชุด SD16 (属性開眼デッキ【サファイア】 · "ชุด: SD16") · ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i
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
/** 闘神 */
const WAR = 'วิญญาณนักรบ';
const CHARGE = (levels: number[]) => ({ kind: 'millBoost' as const, levels, amount: 1 });
const destroyCost = (maxCost: number, count = 1): Step => ({ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxCost }, ...(count > 1 ? { count } : {}) }) as Step;
const FORT = 'ป้อมปราการยักษ์เหล็กไหล';

export const SD16_SCRIPTS: Record<string, CardScript> = {
  // สูญสลายไม่นับ (Q16645) · ตัวนี้เองถูกทำลายก็ทำงาน (Q16646)
  หมู่ทหารยักษ์: [{ kind: 'trigger', on: 'allyDestroyed', subject: { types: SPIRIT, family: WAR, byOpponent: true }, levels: ALL2, steps: [{ do: 'mill', count: 2 }] }],
  โรเจอร์หมัดทรงพลัง: [CHARGE(ALL2), { kind: 'trigger', on: 'destroyed', levels: L2, steps: [destroyCost(4)] }],
  'ยักษ์หอกหนัก แลนซ์': [CHARGE(ALL2), { kind: 'destroyImmune', levels: L2, fromTypes: ['spirit', 'brave', 'nexus', 'magic'], scope: { own: { types: ['nexus'], color: 'blue' } } }],
  กอร์ดอนค้อนศึก: [
    onAttack(ALL3, [{ do: 'mill', count: 'level' }]),
    // 2 ใบ = 2 เม็ด (Q16650) · ไม่ใช่เอฟเฟกต์ที่ลงกับสปิริต Shield กันไม่ได้ (Q16651)
    { kind: 'attackReserveTax', levels: L23, cores: 1, soulBonus: 0, filter: { types: SPIRIT, maxCost: 3 } },
  ],
  เบิร์นฮาร์ดผู้ใช้มังกรสองหัว: [onSummon(ALL2, [destroyCost(3, 2), { do: 'mill', count: 3, per: { destroyedByThis: true } }])],
  // ไม่มีเน็กซัส = ทิ้งเด็คไม่ได้ (Q16653) · เด็คเหลือน้อยกว่า 7 ก็ใช้ได้ (Q16654)
  โคลวิสผู้ใช้ดาบมาร: [
    onSummon(ALL2, [
      may('ทำลายเน็กซัสของคู่แข่ง 1 ใบ: ทิ้งใบบนสุดเด็คคู่แข่ง 7 ใบ', [{ do: 'destroyChosenOpponent', filter: { types: ['nexus'] } }, { do: 'ifDestroyed', filter: { types: ['nexus'], opponent: true }, steps: [{ do: 'mill', count: 7 }] }], {
        // ต้องทิ้งเด็คคู่แข่งได้อย่างน้อย 1 ใบ (Q16654)
        all: [{ opponentHas: { types: ['nexus'] } }, { opponentDeckAtLeast: 1 }],
      }),
    ]),
    { kind: 'attackBanAll', levels: L2, if: { all: [{ selfBraved: true }, IN_OPP_ATTACK_STEP] }, filter: { types: SPIRIT, maxCost: 4 } },
  ],
  'โหลดเดอร์-อาร์มส์': [onSummon([1], [{ do: 'voidCore', to: 'ally', count: 1, filter: { types: ['nexus'] } }]), { kind: 'trigger', on: 'attack', granted: true, levels: [], steps: [destroyCost(3)] }],
  [FORT]: [
    // ใช้กับตัวเองไม่ได้ (Q24170)
    { kind: 'replaceDestroy', levels: ALL2, subject: { types: ['nexus'], color: 'blue', other: true }, exhaustOwn: { types: ['nexus'], nameIncludes: [FORT] }, payOnce: 'one', state: 'exhausted' },
    // ตัวที่มี Crush อยู่แล้วก็ได้เพิ่มอีก (Q24172)
    [
      { kind: 'grantText', levels: L2, filter: { types: SPIRIT, family: WAR }, text: 'Crush' },
      { kind: 'trigger', on: 'allyAttack', levels: L2, subject: { types: SPIRIT, family: WAR }, steps: [{ do: 'mill', count: 'subjectLevel' }] },
    ],
  ],
  'จักรพรรดิยักษ์ อเล็กซานเดอร์ที่ 13': [
    onSummon(ALL3, [destroyCost(5)]),
    onAttack(ALL3, [{ do: 'mill', count: 5 }]),
    onAttack(L23, [
      may('เสื่อมสภาพสปิริตเผ่า [วิญญาณนักรบ] ของเรา 1 ตัว: ฟื้นสภาพสปิริตนี้', [{ do: 'markOnce', key: 'alexander' }, { do: 'exhaustOwn', filter: { types: SPIRIT, family: WAR, state: 'refresh' } }, { do: 'refreshSelf' }], {
        all: [{ usedFewerThan: { key: 'alexander', max: 1 } }, { allyHas: { types: SPIRIT, family: WAR, state: 'refresh' } }],
      }),
    ]),
  ],
};

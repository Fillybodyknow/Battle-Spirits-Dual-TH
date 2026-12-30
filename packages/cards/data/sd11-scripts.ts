/**
 * สคริปต์เอฟเฟกต์ของชุด SD11 (白夜王ヤイバデッキ【ダークラッシュ】 · "ชุด: SD11")
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i · 連鎖 = Rush · 重装甲 = Heavy Shield
 * Rush ทำงานแม้ท่อนหน้าไม่มีเป้า (Q16594 / Q16608 / Q16611 / Q26537)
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
/** 機獣 */
const BEAST = 'สมิงจักรกล';
const BLOCK_BUFF: Step = { do: 'buffSelf', amount: 3000, untilBattleEnd: true };
const bounce = (filter: CardFilter): Step => ({ do: 'bounceOpponent', filter });

export const SD11_SCRIPTS: Record<string, CardScript> = {
  // สีขาวและเขียวพร้อมกัน (Q16587)
  ชไรคุน: [heavy(ALL2, 'red'), alsoGreen(L2)],
  บ็อบแคตส์: [],
  'ดาร์ก-คาริบู': [onBlock(ALL2, [BLOCK_BUFF]), onBlock(L2, [VOID_SELF, rush([EXHAUST])])],
  ไรโนโกลด์: [{ kind: 'blockWhileExhausted', levels: ALL3 }, onBlock(L23, [BLOCK_BUFF])],
  'ดาร์ก-แกดแฟนต์': [onSummon(ALL2, [bounce({ types: SPIRIT, maxBp: 2000 }), rush([VOID_SELF])]), heavy(L2, 'red', 'blue')],
  // ตัวนี้เองได้ด้วย (Q16595)
  'บลัง-ฟอลคอน': [{ kind: 'staticBp', levels: ALL3, if: IN_OPP_ATTACK_STEP, scope: { own: { types: SPIRIT, color: 'white' } }, amount: 2000 }],
  // ไม่บังคับอัญเชิญเพื่อโจมตี (Q16597)
  'แบร์-โพลาร์': [{ kind: 'oppMustAttackOnce', levels: ALL2 }, onBlock(L2, [BLOCK_BUFF, rush([EXHAUST])])],
  // ยังเป็นเอฟเฟกต์ "เมื่อป้องกัน" (Q16598)
  'ไวส์-มังกี้': [{ kind: 'blockTriggersOnAttack', levels: ALL2, if: { ownAttackStep: true }, filter: { types: SPIRIT, family: BEAST } }],
  // Rush ตรวจตอนชนะการเทียบ BP ไม่ใช่ตอนป้องกัน (Q16602)
  'สมิงจักรกลล่าเหยื่อ ซิลเวอร์-แจ็กคัล': [onBlock(ALL3, [onWin([rush([{ do: 'battleNoBurst' }]), OPP_LIFE])])],
  'ดาร์ก-อูรานอส': [
    alsoGreen(L23),
    // ไม่มีตัว BP ตั้งแต่ 7000 = ไม่ฟื้นสภาพ แต่ Rush ยังทำงาน (Q16608)
    {
      kind: 'trigger',
      on: 'attack',
      levels: L23,
      if: { selfBraved: true },
      steps: [
        may('เสื่อมสภาพสปิริต BP ตั้งแต่ 7000 ของคู่แข่ง 1 ตัว: ฟื้นสภาพสปิริตนี้', [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT, minBp: 7000 } }, { do: 'refreshSelf' }], {
          opponentHas: { types: SPIRIT, minBp: 7000, state: 'refresh' },
        }),
        rush([{ do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT } }]),
      ],
    },
  ],
  'เจ็ต-แกนเน็ต': [
    onSummon([1], [bounce({ types: ['nexus'] })]),
    { kind: 'trigger', on: 'oppAttack', granted: true, levels: [], subject: { types: SPIRIT, card: { minBp: 4000 } }, ...OPP_ATTACK_STEP, steps: [{ do: 'refreshSelf' }] },
  ],
  ทะเลสาบใต้พิภพคมน้ำแข็ง: [
    { kind: 'staticBp', levels: ALL2, if: IN_OPP_ATTACK_STEP, scope: { own: { types: SPIRIT, family: BEAST } }, amount: 2000 },
    { kind: 'trigger', on: 'allyBlock', subject: { types: SPIRIT, family: BEAST }, levels: L2, ...OPP_ATTACK_STEP, steps: [{ do: 'voidCore', to: 'subject', count: 1 }] },
  ],
  คริสตัลหลงทาง: [
    { kind: 'trigger', on: 'destroyed', levels: ALL2, steps: [{ do: 'summonFromHandFree', filter: { types: ['spirit'], color: 'white' } }] },
    { kind: 'effectImmune', levels: L2, scope: { own: { types: SPIRIT, family: BEAST } }, colors: ['red'], types: HEAVY_TYPES },
  ],
  // Rush ทำงานตอนจบการต่อสู้ (Q26535)
  วินด์วอลล์: [{ kind: 'magic', timing: 'flash', steps: [{ do: 'atBattleEnd', steps: [rush([EXHAUST])] }, { do: 'endAttackStepAfterBattle' }] }],
  ดรีมฮอไรซัน: [{ kind: 'magic', timing: 'flash', steps: [bounce({ types: SPIRIT }), rush([{ do: 'refreshChosenAlly', filter: { types: SPIRIT, color: 'white' }, count: 1 }])] }],
  // BP รวม 0–5000 เลือกกี่ตัวก็ได้ (Q26538 / Q26539)
  เบิร์สต์เบรก: [
    {
      kind: 'magic',
      timing: 'flash',
      notMain: true,
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'นำสปิริตคู่แข่ง BP รวมไม่เกิน 5000 กลับขึ้นมือ', steps: [{ do: 'opponentTotalBp', maxTotal: 5000, action: 'bounce' }] },
            { label: 'ทิ้งเบิร์สของคู่แข่ง 1 ใบ', steps: [{ do: 'discardOpponentBurst' }] },
          ],
        },
      ],
    },
  ],
  'ราชันแห่งความมืด ไนน์เทล-ดาร์ก': [
    onBlock(ALL3, [onWin([{ do: 'refreshSelf' }, { do: 'buffSelf', amount: 3000 }])]),
    { kind: 'trigger', on: ['attack', 'block'], levels: L3, steps: [bounce({ types: SPIRIT, maxCost: 6 }), rush([EXHAUST])] },
  ],
};

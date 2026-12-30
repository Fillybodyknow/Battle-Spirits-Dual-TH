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

export const PR02_BASE_SCRIPTS: Record<string, CardScript> = {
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

/** Assault: n */
const READY_NEXUS: Condition = { allyHas: { types: ['nexus'], state: 'refresh' } };
const assaultStep = (n: number): Step => ({
  do: 'chooseOne',
  if: { all: [{ usedFewerThan: { key: 'assault', max: n } }, { selfExhausted: true }, READY_NEXUS] },
  options: [{ label: `[Assault: ${n}] เสื่อมสภาพเน็กซัสเรา 1 ใบ: ฟื้นสภาพสปิริตนี้`, steps: [{ do: 'markOnce', key: 'assault' }, { do: 'exhaustOwn', filter: { types: ['nexus'], state: 'refresh' } }, { do: 'refreshSelf' }, { do: 'assaultFired' }] }, NO],
});
const DESIGNATE: Step = { do: 'chooseBlockers', direct: true, filter: { types: SPIRIT } };
const SWORD_MASTER = 'จอมดาบ';
const chargeBp = (granted?: true) => ({ kind: 'staticBp' as const, levels: granted ? [] : [1], if: { ownAttackStep: true } as Condition, scope: { own: { types: SPIRIT, ...has('Charge') } }, amount: 1000, ...(granted ? { granted } : {}) });
const rushBp = (granted?: true) => ({ kind: 'staticBp' as const, levels: granted ? [] : [1], if: { ownAttackStep: true } as Condition, scope: { own: { types: SPIRIT, ...has('Rush') } }, amount: 1000, ...(granted ? { granted } : {}) });

export const PR02_X13_SCRIPTS: Record<string, CardScript> = {
  // ตัวที่เสื่อมสภาพก็เลือกระบุได้ (Q18910)
  'มังกรร้ายสุริยัน อพอลโล-แกนดิโนส': [
    onAttack(ALL3, [destroy(5000), { do: 'ifDestroyed', filter: { opponent: true }, steps: [when({ usedFewerThan: { key: 'apollo', max: 1 } }, [{ do: 'markOnce', key: 'apollo' }, { do: 'refreshSelf' }])] }]),
    onAttack(L23, [may('เลือกระบุสปิริตของคู่แข่ง 1 ตัวที่จะโจมตี', [DESIGNATE], { opponentHas: { types: SPIRIT } })]),
  ],
  // คอร์ไม่พอ Lv1 = สูญสลาย (Q18911)
  'ราชันอสรพิษแห่งความมืด เพนโดครูส': [
    onSummon(ALL2, [{ do: 'coresOffEveryOpponent', downTo: 1 }]),
    onAttack(L2, [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT }, to: 'reserve' }, when({ depletedByThis: { types: SPIRIT } }, [DRAW])]),
  ],
  'จักรพรรดิเทพ มัคโฮโอกะ': [
    { kind: 'quick' },
    onAttack(L23, [EXHAUST]),
    onAttack(L3, [
      may('ส่งคอร์ในรีเสิร์ฟเรา 1 เม็ดไปวอยด์: ฟื้นสภาพสปิริตนี้', [{ do: 'markOnce', key: 'mach' }, { do: 'ownReserveTrashToVoid', count: 1 }, { do: 'refreshSelf' }], { all: [{ usedFewerThan: { key: 'mach', max: 1 } }, { reserveAtLeast: 1 }] }),
    ]),
  ],
  // ฟื้นสภาพตัวนี้เองได้ (Q18914) · BP+ = BP ของตัวที่เสื่อมสภาพตอนนั้น (ทางการ Q18915 = เปลี่ยนตามทีหลังด้วย: ยังไม่รองรับ)
  'เทพเกราะสิงห์จักรกล วัลฮาแลนซ์-เลโอ': [
    heavy(ALL3, 'purple', 'green', 'white', 'yellow'),
    { kind: 'trigger', on: 'oppAttack', levels: ALL3, subject: { types: SPIRIT }, ...OPP_ATTACK_STEP, steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT }, count: 1 }] },
    { kind: 'trigger', on: ['attack', 'block'], levels: L23, steps: [may('เสื่อมสภาพสปิริตสีขาวของเรา 1 ตัว: สปิริตนี้ BP+ เท่า BP ของตัวนั้น', [{ do: 'exhaustOwnForBp', filter: { types: SPIRIT, color: 'white' } }], { allyHas: { types: SPIRIT, color: 'white', state: 'refresh', notSelf: true } })] },
  ],
  // รวมร่างกับเบรฟที่เงื่อนไขไม่ตรงได้ (Q18917)
  'นางฟ้าดารา มิคารีน': [
    onSummon(ALL3, [{ do: 'debuffChosenOpponent', amount: 3000, filter: { types: SPIRIT } }]),
    { kind: 'braveIgnoreCondition', levels: ALL3, filter: { names: ['นางฟ้าดารา มิคารีน'] } },
    onAttack(L3, [{ do: 'revealPickRestTrash', count: 3, filter: { types: ['magic'] }, rest: 'top' }]),
  ],
  // นับเจ็มฟ้าของตัวนี้ด้วย (Q18921)
  'มหาจักรพรรดิเคลื่อนที่ อเล็ก-คาสเซิล': [onAttack(ALL2, [assaultStep(2)]), onAttack(L2, [{ do: 'mill', count: 1, per: { ownSymbols: 'blue' } }])],
  // BP รวม 0–5000 (Q21813 / Q21814)
  'ดาบศักดิ์สิทธิ์แห่งความยุติธรรม จัสติสซอร์ด': [onSummon([1], [{ do: 'opponentTotalBp', maxTotal: 5000, action: 'destroy' }, { do: 'draw', count: 1, per: { destroyedByThis: true } }]), chargeBp(), chargeBp(true)],
  'ดาบดาราแห่งกาแล็กซี กาแล็กซีซอร์ด': [rushBp(), rushBp(true), { kind: 'trigger', on: 'attack', granted: true, levels: [], steps: [assaultStep(1)] }],
  // เมจิคที่กำลังใช้อยู่ยังไม่อยู่ในแทรช (Q18922)
  ทริกสเตอร์แห่งชายหาด: [onSummon(ALL2, [{ do: 'returnFromTrash', filter: { types: ['magic'] } }])],
  // สูญสลายไม่นับ (Q18924)
  'ธิดาแห่งชายหาด เวียร์เจ': [{ kind: 'trigger', on: 'allyDestroyed', subject: { types: SPIRIT, nameIncludes: ['ชายหาด'], byOpponent: true }, levels: ALL3, if: { lifeAtMost: 5 }, steps: [{ do: 'gainLifeFromVoid', count: 1 }] }],
  // เบรฟที่ถูกทำลายไม่ได้ = อยู่ต่อ แล้วเบรฟเกินจำนวนถูกแยก (Q26785 / Q26786) · มี 2 ใบอยู่แล้วก็รวมใบที่ 3 ได้ (Q26787)
  ซอร์ดเดสทินี: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [when({ usedFewerThan: { key: '@swordDestiny', max: 1 } }, [{ do: 'markOnce', key: '@swordDestiny' }, { do: 'braveFromHandOnto', filter: { types: ['brave'] }, host: { family: SWORD_MASTER }, battleHost: true, noTriggers: true, tempBattle: true }])],
    },
  ],
  'ดาบเทพแห่งการพิพากษา รี-เจเนซิส': [{ kind: 'summonDiscardCost', filter: { types: ['spirit'] } }],
  // โจมตีต้องเลือกระบุเสมอ (Q18927) · ไม่มีสปิริตคู่แข่ง = โจมตีตามปกติ
  'ดาร์ก-ไทแรนโนซอเรอร์-โอเวอร์เร็กซ์': [onAttack(ALL3, [DESIGNATE, onWin([rushOf('green', [OPP_LIFE])])])],
  // จั่วไม่ได้ = ทำลายอย่างเดียวไม่ได้ (Q21817)
  บอมเบอร์แฮมเมอร์: [
    {
      kind: 'trigger',
      on: 'attack',
      granted: true,
      levels: [],
      steps: [may('ทำลายสปิริตของเรา 1 ตัว: จั่วการ์ด 1 ใบ', [{ do: 'destroyOwn', filter: { types: SPIRIT }, noEffects: true, then: [DRAW] }], { all: [{ allyHas: { types: SPIRIT } }, { deckAtLeast: 1 }] })],
    },
  ],
  // คู่แข่งวางแล้ว เราเลือกไม่วางก็ได้ (Q21818)
  เมจิคัลแฮมเมอร์: [
    {
      kind: 'trigger',
      on: 'attack',
      granted: true,
      levels: [],
      steps: [
        {
          do: 'chooseOne',
          byOpponent: true,
          options: [
            {
              label: 'นำคอร์ในรีเสิร์ฟ 1 เม็ดมาวางที่ไลฟ์ (คู่แข่งวางได้เช่นกัน)',
              if: { opponentReserveAtLeast: 1 },
              steps: [{ do: 'reserveToLife', count: 1, opponent: true }, may('นำคอร์ในรีเสิร์ฟเรา 1 เม็ดมาวางที่ไลฟ์เรา', [{ do: 'reserveToLife', count: 1 }], { reserveAtLeast: 1 })],
            },
            NO,
          ],
        },
      ],
    },
  ],
  // สปิริตสองสีตัวเดียวก็นับ 2 สี (Q18930)
  'วีรบุรุษ มานากะ': [
    { kind: 'burst', on: 'afterAllyDestroyedByOpponent', steps: [when({ allyColorsAtLeast: 2 }, [{ do: 'summonThisFree' }])] },
    onAttack([1, 2, 3, 4], [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, family: 'ยอดวีรบุรุษ' } }]),
    { kind: 'staticBp', levels: [2, 3, 4], if: { any: [{ opponentHasBurst: true }, { opponentHas: { types: SPIRIT, hasBurst: true } }] }, scope: { self: true }, amount: 10000 },
  ],
  // อัญเชิญไม่จ่ายคอสต์ไม่ได้ (Q18934–18936) · ตัวนี้เองได้ด้วย (Q18937) · นำตัวนี้เองกลับใต้เด็คได้ (Q18943)
  'จักรพรรดิหกโล่ เคย์': [
    { kind: 'minSummonPay', min: 1 },
    { kind: 'effectImmune', levels: ALL3, if: { attackStep: true }, scope: { own: { types: SPIRIT } }, burstOnly: true },
    { kind: 'trigger', on: 'endStep', levels: L3, ownTurnOnly: true, steps: [may('นำสปิริตของเรา 1 ตัวกลับใต้สุดเด็ค: สั่งใช้เบิร์สของเรา', [{ do: 'returnOwnForBurst' }], { ownBurstSet: true })] },
  ],
};

export const PR02_SCRIPTS: Record<string, CardScript> = { ...PR02_BASE_SCRIPTS, ...PR02_X13_SCRIPTS };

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


// ---------- P13 ----------
const RAGE: Step = { do: 'mustBlock', spiritsOnly: true };
const CORE_OFF: Step = { do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT }, to: 'reserve' };
const CHARGED = { types: SPIRIT, ...has('Charge') } as CardFilter;
const debuffP = (amount: number): Step => ({ do: 'debuffChosenOpponent', amount, filter: { types: SPIRIT } });
const EXHAUSTED_LOW: CardFilter = { types: SPIRIT, state: 'exhausted', maxCost: 3 };
const ownAttackBp = (levels: number[], amount: number, own: CardFilter = { types: SPIRIT }) => ({ kind: 'staticBp' as const, levels, if: { ownAttackStep: true } as Condition, scope: { own }, amount });

export const PR02_P13_SCRIPTS: Record<string, CardScript> = {
  'มังกรสายฟ้า ไลท์-ซีคเวิร์ม': [
    onAttack(ALL3, [destroy(4000)]),
    [
      { kind: 'grantText', levels: L23, filter: CHARGED, text: 'Rage' },
      { kind: 'trigger', on: 'allyAttack', levels: L23, subject: { types: SPIRIT, card: has('Charge') }, steps: [{ do: 'mustBlock', spiritsOnly: true, subject: true }] },
    ],
    { kind: 'bpDestroyBoost', levels: L3, amount: 1000 },
  ],
  // ถอดคอร์ไม่ได้ Rush ก็ทำงาน (Q17831)
  'ดาร์ก-ริบรีปเปอร์': [{ kind: 'trigger', on: 'destroyed', levels: L2, steps: [CORE_OFF, rushOf('yellow', [when({ usedFewerThan: { key: 'ribreaper', max: 1 } }, [{ do: 'markOnce', key: 'ribreaper' }, { do: 'staySelfFromWaiting', voidCores: 0 }])])] }],
  // วางคอร์ไม่ได้ Rush ก็ทำงาน (Q17833)
  'ดาร์ก-มิตสึจาราชิ': [onSummon(ALL2, [{ do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT } }, rushOf('blue', [{ do: 'opponentMagicOwnColorsThisTurn' }])])],
  // Rush มีผลตลอดขณะมีเจ็มเขียว (รวมเมนสเต็ป Q17835)
  'ดาร์ก-สโนพาร์ด': [
    [
      { kind: 'lifeImmuneLowCost', levels: ALL2, maxBp: 4000 },
      { kind: 'coreFloor', levels: ALL2, if: { rush: { color: 'green', count: 1 } }, filter: { types: SPIRIT }, min: 'lv1', anyPlayer: true, bothSides: true },
    ],
  ],
  'นางฟ้าแห่งแสง เอนจู-ไลท์': [{ kind: 'bpMinusBoost', levels: ALL3, amount: 1000 }],
  // Charge เพิ่มครั้งเดียว +1 ใบ (Lv3 = 4 ใบ Q17838)
  'ยักษ์แสงระเบิด ไลท์-ดักลาส': [
    onAttack(ALL3, [{ do: 'mill', count: 'level' }, when({ milledByThisMatch: { hasBurst: true } }, [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxCost: 5 } }])]),
    [],
    { kind: 'millBoost', levels: L3, amount: 1 },
  ],
  'นางฟ้าไซเบอร์ เรนา': [{ kind: 'trigger', on: 'destroyedByOpponent', levels: ALL3, steps: [DRAW] }, onAttack(L23, [debuffP(2000)])],
  เฟลมชาร์จ: [
    { kind: 'magic', timing: 'main', steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxBp: 2000 }, per: { allies: CHARGED } } as Step] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 3000 }] },
  ],
  // เบรฟนี้เองคอร์หมดจากเอฟเฟกต์นี้ = Rush ไม่ทำงาน (Q21782)
  // ลงในรูปแบบสปิริตแล้วส่งคอร์ของตัวเองจนเหลือ 0 = สูญสลาย Rush ไม่ทำงาน (Q21782) · รวมร่างอยู่ (ไม่มีคอร์เป็นปกติ) = ทำงาน
  แฮมเมอร์เบรก: [onSummon([1], [{ do: 'ownCoreToVoid' }, when({ any: [{ all: [{ selfOnField: true }, { selfCoresAtLeast: 1 }] }, { not: { selfOnField: true } }] }, [rushOf('blue', [{ do: 'opponentNoBpPlusThisTurn' }])])])],
  // ต้องทำลายได้และจั่วได้ทั้งคู่ (Q17841 / Q17843)
  'เรย์-ไพธอน': [
    onAttack(ALL2, [may('ทำลายสปิริตคอสต์ไม่เกิน 3 ที่เสื่อมสภาพของคู่แข่ง 1 ตัว: จั่วการ์ด 1 ใบ', [{ do: 'destroyChosenOpponent', filter: EXHAUSTED_LOW }, { do: 'ifDestroyed', filter: { opponent: true }, steps: [DRAW] }], { all: [{ opponentHas: EXHAUSTED_LOW }, { deckAtLeast: 1 }] })]),
    { kind: 'trigger', on: 'destroyed', levels: L2, steps: [CORE_OFF] },
  ],
  // บรรทัด 2: นับตัวที่เสื่อมสภาพด้วยเอฟเฟกต์ของเบรฟที่รวมร่างกับตัวนี้ด้วย (Q17844) · ต่อจำนวน = ตัวละ 1 เม็ด
  'วิหคกาขาว ยาตะกรอส': [
    onAttack(ALL3, [{ do: 'opponentExhaustsOwn', count: 1 }]),
    { kind: 'trigger', on: 'oppExhausted', subject: { types: SPIRIT, byThisSpirit: true }, levels: L23, if: { selfAttacking: true }, steps: [{ do: 'voidCore', to: 'self', count: 1 }] },
  ],
  // ฟื้นสภาพตัวที่รวมร่างกับเบรฟนี้เองได้ (Q21783)
  'จักรกลแสง เมียวล์เนียร์': [{ kind: 'trigger', on: 'blocked', granted: true, levels: [], blocker: { types: SPIRIT, maxCost: 4 }, steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, hasBraves: true }, count: 1 }] }],
  // ไม่ทิ้ง Rush ก็ทำงาน (Q21786)
  'สัตว์เทพมาร โคคุทาคุ': [
    {
      kind: 'trigger',
      on: 'attack',
      granted: true,
      levels: [],
      steps: [may('ทิ้งการ์ดในมือเรา 1 ใบ: จั่วการ์ด 1 ใบ', [{ do: 'discard', count: 1 }, DRAW], { all: [{ handAtLeast: 1 }, { deckAtLeast: 1 }] }), rushOf('white', [{ do: 'bounceOpponent', filter: { types: SPIRIT, maxCost: 4 } }])],
    },
  ],
  // ไม่ใช้ Assault Rush ก็ทำงาน (Q17848)
  'ดาร์ก-เคอร์เบโรด': [onAttack(ALL2, [assaultStep(1), rushOf('red', [RAGE])])],
  // เฉพาะ BP0 ที่เกิดจากเอฟเฟกต์นี้ (Q26734)
  เมจิคสวีตส์: [{ kind: 'magic', timing: 'flash', steps: [{ ...debuffP(1000), zeroThen: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT }, count: 1 }] } as Step] }],
  ผืนแผ่นดินแห่งดาบศักดิ์สิทธิ์: [
    // สูญสลายไม่นับ (Q24373) · เบรฟเลือกคงอยู่ตามปกติ
    { kind: 'trigger', on: 'allyDestroyed', subject: { types: SPIRIT, braved: true, byOpponent: true }, levels: ALL2, steps: [may('นำสปิริตที่ถูกทำลายกลับขึ้นมือ', [{ do: 'subjectToHand' }])] },
    // ไม่ซ้อนกัน: 2 ใบก็ทำลาย 1 ตัวต่อการโจมตี (Q24374 / Q24375)
    { kind: 'trigger', on: 'allyAttack', subject: { types: SPIRIT, braved: true }, levels: L2, ...OWN_ATTACK_STEP, steps: [{ do: 'battleOnce', key: 'swordLand', steps: [destroy(4000)] }] },
  ],
  ดาบเทพที่ถูกผนึก: [{ kind: 'trigger', on: 'attack', granted: true, levels: [], steps: [DRAW, destroy(3000)] }],
  // โจมตีครั้งเดียวไลฟ์ลด 2 ก็จั่ว 1 ใบ (Q24376)
  สวรรค์แห่งการละเล่น: [ownAttackBp(ALL2, 2000), { kind: 'trigger', on: 'allyAttackHitLife', subject: { types: SPIRIT }, levels: L2, ...OWN_ATTACK_STEP, steps: [DRAW] }],
  // นับตัวเอง (Q17850)
  'ราชันสีเงิน กลานซ์-เคอนิก': [
    { kind: 'trigger', on: ['attack', 'block'], levels: ALL2, steps: [onWin([{ do: 'bounceOpponent', filter: { types: SPIRIT } }])] },
    { kind: 'staticBp', levels: L2, scope: { self: true }, amount: 1000, perAllies: { types: SPIRIT, family: 'อาวุธ' } },
  ],
  // นับตัวเอง (Q17852)
  'ดาร์ก-บรอนไทรเดนต์': [onAttack(ALL2, [{ do: 'buffSelf', amount: 1000, per: { allies: { types: SPIRIT, ...has('Rush') } }, untilBattleEnd: true }, rushOf('green', [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT, maxBp: 7000 } }])])],
  // นับตัวเอง (Q17853)
  'อัลบิโน-ไซโคลไวน์เดอร์': [
    { kind: 'staticBp', levels: ALL3, if: { attackStep: true }, scope: { self: true }, amount: 1000, perAllies: { types: SPIRIT, color: 'purple' } },
    { kind: 'trigger', on: 'oppDepleted', levels: L23, ...OWN_ATTACK_STEP, steps: [DRAW] },
  ],
  // นับตัวเอง (Q17855)
  ฮาคุบิชามอน: [{ kind: 'exhaustCountBoost', levels: ALL2, amount: 1 }, { kind: 'staticBp', levels: ALL2, scope: { self: true }, amount: 1000, perAllies: CHARGED }],
  'ดาร์ก-ไลโอไรเดอร์ V ทวิน': [onBlock(ALL2, [{ do: 'buffSelf', amount: 3000, untilBattleEnd: true }, rushOf('purple', [DRAW])]), onBlock(L2, [onWin([{ do: 'refreshSelf' }])])],
  'คินกิน-ชีซาร์': [onSummon(ALL3, [{ do: 'summonFromHandFree', filter: { types: ['spirit'], costs: [2] } } as Step, rushOf('red', [destroy(2000, 2)])])],
  ก็อดฟรีย์รุ่นที่สิบสอง: [onSummon(ALL2, [{ do: 'summonFreeHandOrTrash', filter: { types: ['spirit'], color: 'blue', maxCost: 3, textIncludes: ['Charge'] }, max: 99 }]), { kind: 'millBoost', levels: ALL2, amount: 1 }],
  'ยินดีต้อนรับสู่ชมรมแบทสปิ!': [
    { kind: 'trigger', on: 'allySummoned', subject: { types: SPIRIT }, levels: ALL2, ownTurnOnly: true, mainStepOnly: true, steps: [destroy(2000)] },
    ownAttackBp(L2, 2000, { types: SPIRIT, attacking: true }),
  ],
  มังกรวี: [onAttack(ALL3, [RAGE]), onAttack(L23, [DRAW])],
  'ชมรมแบทสปิ กำลังสู้สุดใจ!!': [ownAttackBp(ALL2, 2000), { kind: 'trigger', on: 'allyWonBattle', subject: { types: SPIRIT }, levels: L2, ...OWN_ATTACK_STEP, steps: [DRAW] }],
};


// ---------- SJ13 ----------
const SWORD = 'ดาบกระบี่';
const WEAPON = 'อาวุธ';
const grantedAttack = (steps: Step[]) => ({ kind: 'trigger' as const, on: 'attack' as const, granted: true as const, levels: [] as number[], steps });
const BOUNCE1: Step = { do: 'bounceOpponent', filter: { types: SPIRIT } };
const REFRESH1: Step = { do: 'refreshChosenAlly', filter: { types: SPIRIT }, count: 1 };

export const PR02_SJ13_SCRIPTS: Record<string, CardScript> = {
  'ดาบเพลิงคู่ เบลซ-เอดจ์': [grantedAttack([destroy(3000, 2)])],
  // เบรฟที่อัญเชิญมี Charge = ขอบเขตของการทำลายต่อจากนั้นเพิ่มด้วย (Q18642)
  'เวพอนมาสเตอร์-ดราก้อน': [
    onSummon(ALL3, [
      {
        do: 'chooseOne',
        options: [
          { label: 'อัญเชิญเบรฟเผ่า [ดาบกระบี่] ในมือ ไม่จ่ายคอสต์: ทำลายสปิริต BP ไม่เกิน 7000 ของคู่แข่ง 1 ตัว', if: { handHas: { types: ['brave'], family: SWORD } }, steps: [{ do: 'summonFromHandFree', filter: { types: ['brave'], family: SWORD }, then: [destroy(7000)] }] },
          { label: 'อัญเชิญเบรฟอื่นในมือ ไม่จ่ายคอสต์', if: { handHas: { types: ['brave'], notFamilies: [SWORD] } }, steps: [{ do: 'summonFromHandFree', filter: { types: ['brave'], notFamilies: [SWORD] } }] },
          NO,
        ],
      },
    ]),
    { kind: 'trigger', on: 'attack', levels: L23, if: { selfBraved: true }, steps: [destroy(5000)] },
  ],
  // ไม่ใช่เอฟเฟกต์ที่ลงกับสปิริต: Heavy Shield กันไม่ได้ (Q21820)
  'กรรไกรมารยักษ์ เดธ-ซิสเซอร์': [grantedAttack([{ do: 'battleCoresToTrash' }])],
  'ขวานพายุหมุน เกล-แอกซ์': [grantedAttack([{ do: 'exhaustOpponent', count: 2, filter: { types: SPIRIT, maxLevel: 1 } }])],
  'หอกอัศวินน้ำแข็ง คริสตัล-แลนซ์': [
    [
      { kind: 'trigger', on: 'oppAttack', granted: true, levels: [], subject: { types: SPIRIT, card: { maxCost: 3 } }, ...OPP_ATTACK_STEP, steps: [{ do: 'refreshSelf' }] },
      { kind: 'trigger', on: 'oppAttack', granted: true, levels: [], subject: { types: SPIRIT, card: { minCost: 6 } }, ...OPP_ATTACK_STEP, steps: [{ do: 'buffSelf', amount: 5000, untilBattleEnd: true }] },
    ],
  ],
  // โจมตีรอบใหม่ทำตัวอื่นเป็น BP0 = จั่วอีก (Q21822) · เฉพาะ BP0 จากเอฟเฟกต์นี้ (Q21823)
  'ธนูศักดิ์สิทธิ์สวรรค์ เซเครด-โบว์': [grantedAttack([{ ...debuffP(2000), zeroFirstThen: [DRAW] } as Step])],
  // ทางการ Q21824: เบรฟของผู้ป้องกันถูกทำลายทีหลัง = BP+ หาย (ยังไม่รองรับ: ได้จนจบการต่อสู้)
  // BP+ หายเมื่อเบรฟของผู้ป้องกันถูกทำลายหลังป้องกัน (Q21824) = ผลต่อเนื่องระหว่างถูกสปิริตรวมร่างป้องกัน
  'ค้อนสุดสมุทร เกรทเทสต์-โอเชียน': [{ kind: 'staticBp', levels: [], granted: true, if: { all: [{ battleRole: 'attacker' }, { battleOpponentHas: { types: SPIRIT, hasBraves: true } }] }, scope: { self: true }, amount: 5000 }],
  'หุ่นยนต์มิตรภาพ ไซเคียว-เลออน': [onSummon(ALL2, [BOUNCE1, rushOf('yellow', [{ do: 'returnFromTrash', filter: { types: ['spirit'], costs: [2] } }])])],
  // นับตัวเอง (Q18645)
  'รวมร่างความพยายาม ไซเคียวโอ': [
    { kind: 'refreshCountBoost', levels: ALL2, amount: 1 },
    { kind: 'trigger', on: ['attack', 'block'], levels: L2, steps: [{ do: 'buffSelf', amount: 1000, per: { allies: { types: SPIRIT, family: WEAPON } }, untilBattleEnd: true }] },
  ],
  'เอตตี้-เอเตอร์': [],
  'ซันดา-ไซฟ์': [],
  'เรด-อิตสึคุชิมาร์': [heavy(L2, 'red')],
  'คอนเซิร์ด-แคนนอน': [],
  'ซันไลต์-ชีซาร์': [],
  'มาซามุ-นีออส': [],
  // สีขาวและเหลืองพร้อมกัน (Q18647)
  'ก็อด-เคนชิง': [[{ kind: 'colorAlso', levels: L2, color: 'yellow' }, { kind: 'symbolAlsoColor', levels: L2, color: 'yellow' }]],
  'สกาย-ไซต์': [{ kind: 'trigger', on: 'destroyed', levels: ALL2, steps: [BOUNCE1] }],
  // เอฟเฟกต์ที่ต้องทิ้งเด็คตัวเองเป็นค่าใช้จ่ายก็ใช้ไม่ได้ (Q18650)
  'ทิวบ์-คาสเซิล': [{ kind: 'noMill', levels: ALL2 }],
  'สึเท็น-ไทเกอร์': [],
  // เฉพาะคอสต์ 3 (Q18651) · ตัวนี้ถูกเมจิคนั้นทำลาย = ไม่ทำงาน (Q18652)
  'ฟอร์โมซา-101': [{ kind: 'trigger', on: 'oppMagicUsed', levels: ALL3, attackStepOnly: true, subject: { cost: 3 }, steps: [BOUNCE1] }],
  'มาเจสติก-เกาลูน': [onBlock(ALL2, [onWin([REFRESH1])])],
  // แพ้การเทียบ BP หรือ BP เท่ากันจนถูกทำลายทั้งคู่ (Q18655)
  'จักรพรรดิจักรกลขาว แกนเล็ต-เอจ': [
    { kind: 'refreshCountBoost', levels: ALL3, amount: 1 },
    { kind: 'trigger', on: 'allyDestroyed', subject: { types: SPIRIT, byBattle: true }, levels: L23, ...OWN_ATTACK_STEP, steps: [REFRESH1] },
  ],
  'ดาบวิญญาณสิงห์ เลออนเอกซ์คาลิเบอร์': [
    onSummon([1], [
      {
        do: 'chooseOne',
        options: [
          { label: 'นำสปิริตคอสต์ 4 ของคู่แข่งกลับขึ้นมือ: คอร์จากวอยด์ 1 เม็ดมาวางที่รีเสิร์ฟเรา', if: { opponentHas: { types: SPIRIT, costs: [4] } }, steps: [{ do: 'bounceOpponent', filter: { types: SPIRIT, costs: [4] } }, { do: 'voidCore', to: 'reserve', count: 1 }] },
          { label: 'นำสปิริตคอสต์ไม่เกิน 3 ของคู่แข่งกลับขึ้นมือ', if: { opponentHas: { types: SPIRIT, maxCost: 3 } }, steps: [{ do: 'bounceOpponent', filter: { types: SPIRIT, maxCost: 3 } }] },
        ],
      },
    ]),
  ],
  คุโรสึรุเคียวโซ่: [onAttack(ALL2, [{ do: 'buffSelf', amount: 2000, untilBattleEnd: true }]), onAttack(ALL2, [when({ allyHas: { family: 'ร่างแยก' } }, [{ do: 'opponentExhaustsOwn', count: 1 }])])],
  'วิหคนินจุตสึ จินไร': [onSummon(ALL2, [{ do: 'bunshin', max: 1 }])],
  ฟาราออน: [onSummon(ALL2, [VOID_SELF])],
};


// ---------- PB13 / CP13 ----------
const ANGEL = 'วิญญาณเทพ';
const NOVA = 'มังกรเทพดาราสูงสุด ซีคเวิร์ม-โนวา';
const MINNIES = 'หน่วยจู่โจมมินนี่ส์';

export const PR02_PB13_SCRIPTS: Record<string, CardScript> = {
  'สุนัขมาร ซีโร่': [
    onAttack(ALL2, [{ do: 'atBattleEnd', steps: [{ do: 'curseResolve' }] }]),
    // คอสต์เดิมของเบรฟไม่เกิน 4 (Q18322) · Rush ตรวจตอนไลฟ์ลด
    [
      onAttack(L2, [{ do: 'destroyOpponentBrave', braveMaxCost: 4 }]),
      { kind: 'trigger', on: 'attackHitLife', levels: L2, if: { rush: { color: 'yellow', count: 1 } }, steps: [{ do: 'gainLifeFromVoid', count: 1 }] },
    ],
  ],
  'เทพอัศวินปีกแสง เพกาซีโอเน-คัสตอม': [
    // ทำลายตัวนี้เองได้ (Q18324)
    onSummon(ALL3, [{ do: 'destroyOwnForReturn', filter: {}, each: BOUNCE1 }]),
    // เสื่อมสภาพอยู่ก็ป้องกันได้ทุกครั้ง (Q18325)
    { kind: 'blockWhileExhausted', levels: L23, if: IN_OPP_ATTACK_STEP },
    {
      kind: 'activated',
      levels: L3,
      timing: 'attackFlash',
      label: 'ทำลายสปิริตนี้: ทำลายสปิริตของคู่แข่ง 1 ตัว',
      if: { opponentHas: { types: SPIRIT } },
      steps: [{ do: 'destroySelf' }, { do: 'destroyChosenOpponent', filter: { types: SPIRIT } }],
    },
  ],
  // ไม่มีสปิริตสีเหลืองก็ยังอัญเชิญ (Q18328) · สูญสลายไม่นับ (Q18330)
  'ไข่นางฟ้า โฮชา': [
    { kind: 'burst', on: 'afterLifeLost', steps: [{ do: 'refreshAllAllies', filter: { types: SPIRIT, color: 'yellow' } }, { do: 'summonThisFree' }] },
    { kind: 'trigger', on: ['attack', 'block'], levels: L23, steps: [debuffP(3000)] },
    { kind: 'replaceDestroy', levels: L23, subject: { self: true }, exhaustOwn: { types: SPIRIT, family: ANGEL }, state: 'refresh', battle: true },
  ],
  // สีเหลืองและแดงพร้อมกัน (Q18331) · [ซีคเวิร์ม-โนวา] ยังไม่มีในเกม = ยังไม่มีการ์ดให้อัญเชิญ
  'มิโกะแห่งดวงดาว คุชินะ': [
    {
      kind: 'activated',
      levels: ALL3,
      timing: 'attackFlash',
      label: 'ทำลายสปิริตนี้: อัญเชิญ [มังกรเทพดาราสูงสุด ซีคเวิร์ม-โนวา] ในมือ ไม่จ่ายคอสต์',
      if: { handHas: { names: [NOVA] } },
      steps: [{ do: 'destroySelf' }, { do: 'summonFromHandFree', filter: { names: [NOVA] } }],
    },
    [{ kind: 'colorAlso', levels: L23, color: 'red' }, { kind: 'symbolAlsoColor', levels: L23, color: 'red' }],
  ],
  // วางโดยไม่จ่ายคอสต์ไม่ได้ (Q24447) · ครบเงื่อนไข = ทำงานเสมอ (Q24450) · เกมละครั้งรวมทั้งสองฝ่าย
  'กราวนด์-ออฟ-โรโร': [
    { kind: 'minSummonPay', min: 6 },
    { kind: 'trigger', on: 'endStep', levels: [1], ownTurnOnly: true, if: { all: [{ gameNotRestarted: true }, { ownSpiritOfEachColor: true }] }, steps: [{ do: 'restartGame' }] },
  ],
  // ใส่เด็คได้กี่ใบก็ได้ (Q18244) · นับตัวเอง (Q18247)
  [MINNIES]: [{ kind: 'unlimitedCopies' }, { kind: 'bpDestroyBoost', levels: [1], amount: 1000 }, { kind: 'staticBp', levels: [1], scope: { self: true }, amount: 1000, perAllies: { names: [MINNIES] } }],
};

export const PR02_SCRIPTS: Record<string, CardScript> = { ...PR02_BASE_SCRIPTS, ...PR02_X13_SCRIPTS, ...PR02_P13_SCRIPTS, ...PR02_SJ13_SCRIPTS, ...PR02_PB13_SCRIPTS };

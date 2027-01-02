/**
 * สคริปต์เอฟเฟกต์ของชุด BS34 (การ์ดพิมพ์ BS22 · ภาค Sword Eyes 剣刃編 第4弾 【暗黒刃翼】 · "ชุด: BS34")
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i
 *
 * คำของชุดนี้ (เหมือน BS31–BS33): 連鎖 = Rush · 強化 = Charge · 激突 = Rage · 重装甲 = Heavy Shield · 聖命 = Holy Life · 分身 = Bunshin · 神速 = Quick
 * 大粉砕 = Great Crush (ชื่อตั้งเอง: ทิ้งเด็คคู่แข่ง 5 ใบต่อ Lv แล้วทำลาย 1 ตัวเมื่อมีการ์ดที่มีเอฟเฟกต์เบิร์สถูกทิ้ง)
 * 『このスピリットのバトル時』 = "เมื่อสปิริตนี้โจมตี/ป้องกัน"
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';

const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const NEXUS: CardFilter = { types: ['nexus'] };
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const L2 = [2];
const L3 = [3];
const L23 = [2, 3];
/** 地竜 */
const EARTH_DRAGON = 'มังกรดิน';
/** 爪鳥 */
const CLAW_BIRD = 'กรงเล็บวิหค';
/** 無魔 */
const UNDEAD = 'ผีอมตะ';
/** 闘神 */
const FIGHTER = 'วิญญาณนักรบ';
/** 剣刃 */
const SWORD = 'ดาบกระบี่';
const REKKUMARU = 'หงส์เขี้ยวแสง เร็กคูมารุ';

const NO = { label: 'ไม่ใช้', steps: [] as Step[] };
const braved: Condition = { selfBraved: true };
const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', options: [{ label, steps, ...(cond ? { if: cond } : {}) }, NO] });
const when = (cond: Condition, steps: Step[]): Step => ({ do: 'when', if: cond, steps });
type Gem = 'green' | 'white' | 'red' | 'purple' | 'yellow' | 'blue';
/** Rush : เงื่อนไข <เจ็มสี…> */
const rush = (color: Gem, steps: Step[]): Step => when({ rush: { color, count: 1 } }, steps);
const destroy = (filter: CardFilter, extra: { count?: number } = {}): Step => ({ do: 'destroyChosenOpponent', filter, ...extra });
const draw = (count = 1): Step => ({ do: 'draw', count });
const onAttack = (levels: number[], steps: Step[], cond?: Condition) => ({ kind: 'trigger' as const, on: 'attack' as const, levels, steps, ...(cond ? { if: cond } : {}) });
const onBlock = (levels: number[], steps: Step[], cond?: Condition) => ({ kind: 'trigger' as const, on: 'block' as const, levels, steps, ...(cond ? { if: cond } : {}) });
const onBattle = (levels: number[], steps: Step[], cond?: Condition) => ({ kind: 'trigger' as const, on: ['attack', 'block'] as ('attack' | 'block')[], levels, steps, ...(cond ? { if: cond } : {}) });
const onSummon = (levels: number[], steps: Step[]) => ({ kind: 'trigger' as const, on: 'summon' as const, levels, steps });
const onDestroyed = (levels: number[], steps: Step[]) => ({ kind: 'trigger' as const, on: 'destroyed' as const, levels, steps });
/** [รวมร่าง] เมื่อสปิริตนี้โจมตี (เบรฟให้ผู้รวมร่าง) */
const bravedAttack = (steps: Step[]) => ({ kind: 'trigger' as const, on: 'attack' as const, granted: true as const, levels: [] as number[], steps });
const OWN_ATTACK_STEP = { ownTurnOnly: true as const, attackStepOnly: true as const };
const OPP_ATTACK_STEP = { oppTurnOnly: true as const, attackStepOnly: true as const };
const bounce = (filter: CardFilter, extra: { count?: number } = {}): Step => ({ do: 'bounceOpponent', filter, ...extra });
type ShieldColor = 'red' | 'purple' | 'green' | 'white' | 'yellow' | 'blue';
const HEAVY_TYPES = ['spirit', 'brave', 'nexus', 'magic'] as ('spirit' | 'brave' | 'nexus' | 'magic')[];
/** Heavy Shield: ไม่รับผลเอฟเฟกต์สปิริต/เบรฟ/เน็กซัส/เมจิคสีที่ระบุของคู่แข่ง */
const heavy = (levels: number[], ...colors: ShieldColor[]) => ({ kind: 'effectImmune' as const, levels, scope: 'self' as const, colors, types: HEAVY_TYPES });
/** ให้ Heavy Shield กับสปิริตของเราที่ตรงตัวกรอง */
const heavyAllies = (levels: number[], filter: CardFilter, ...colors: ShieldColor[]) => ({ kind: 'effectImmune' as const, levels, scope: { own: filter }, colors, types: HEAVY_TYPES });
const debuff = (amount: number): Step => ({ do: 'debuffChosenOpponent', amount, filter: { types: SPIRIT } });
const EXHAUST: Step = { do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } };
const OPP_EXHAUSTS_2: Step = { do: 'opponentExhaustsOwn', count: 2 };
/** ส่งคอร์บนสปิริตคู่แข่ง 1 เม็ด ไปที่รีเสิร์ฟคู่แข่ง */
const CORE_OFF: Step = { do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT }, to: 'reserve' };
const has = (word: string): CardFilter => ({ textIncludes: [word], textAtLevel: true });
const VOID_ALLY: Step = { do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT } };
const GAIN_LIFE: Step = { do: 'gainLifeFromVoid', count: 1 };
const OPP_LIFE: Step = { do: 'opponentLifeToReserve', count: 1 };
/** Holy Life */
const holyLife = (levels: number[], extra: Step[] = []) => ({ kind: 'trigger' as const, on: 'attackHitLife' as const, levels, steps: [GAIN_LIFE, ...extra] });
const RAGE: Step = { do: 'mustBlock', spiritsOnly: true };
const EXHAUSTED_SPIRIT: CardFilter = { types: SPIRIT, state: 'exhausted' };
const BRAVED_SPIRIT: CardFilter = { types: SPIRIT, hasBraves: true };
const FLASH = (amount: number) => ({ kind: 'magic' as const, timing: 'flash' as const, steps: [{ do: 'buffChosen', amount } as Step] });
const HAND_SPIRIT_8: CardFilter = { types: ['spirit'], minCost: 8 };
/** ดูเบิร์สคู่แข่ง 1 ใบ */
const peek = (filter: CardFilter, extra: Record<string, unknown> = {}): Step => ({ do: 'peekOpponentBurst', filter, ...extra }) as Step;
/** Great Crush: ทิ้งเด็คคู่แข่ง 5 ใบต่อ Lv · มีการ์ดที่มีเอฟเฟกต์เบิร์สถูกทิ้ง = ทำลายสปิริตคู่แข่ง 1 ตัว (Q4447–Q4449) */
const greatCrush = (count: 'level' | 'subjectLevel'): Step[] => [{ do: 'mill', count, times: 5 } as Step, when({ milledByThisMatch: { hasBurst: true } }, [destroy({ types: SPIRIT })])];
const COLORS: [Gem, string][] = [
  ['red', 'แดง'],
  ['purple', 'ม่วง'],
  ['green', 'เขียว'],
  ['white', 'ขาว'],
  ['yellow', 'เหลือง'],
  ['blue', 'ฟ้า'],
];

export const BS34_SCRIPTS: Record<string, CardScript> = {
  // ---------- แดง ----------
  พิสโตจาซอรัส: [],
  // นับตัวนี้เองด้วย (Q4319)
  อัลฟาร์ตาเซราทอปส์: [onAttack(L2, [RAGE, rush('green', [{ do: 'buffSelf', amount: 1000, per: { allies: { types: SPIRIT, family: EARTH_DRAGON } }, untilBattleEnd: true }])])],
  // เลือกเปิดกี่ใบก็ได้ (Q4323) · ไม่เกินจำนวนที่จั่วได้ (Q4324) · การ์ดที่วางแสดงไม่ใช่มือ (Q4321)
  'โพรเฟต-ดราก้อน': [onSummon(ALL2, [{ do: 'showFromHandAny', filter: HAND_SPIRIT_8, maxDeck: true, then: [{ do: 'draw', count: 1, per: { shownByThis: true } }] } as Step])],
  // อัญเชิญพร้อมกันหลายตัว = ครั้งเดียว (Q4326)
  โคปิชเทอรัส: [{ kind: 'trigger', on: 'allySummoned', subject: { types: ['spirit'], color: 'yellow' }, levels: ALL3, ownTurnOnly: true, mainStepOnly: true, steps: [destroy({ types: SPIRIT, maxBp: 3000 })] }],
  'โฟตอน-ดราก้อน': [onBattle(ALL2, [destroy({ types: SPIRIT, maxBp: 3000 })])],
  // "ที่มี Charge" = มีที่เลเวลตอนนั้น (Q4328)
  'มังกรดาบดำ เร็กซ์บีต-ซอเรอร์': [onSummon(ALL3, [destroy({ types: SPIRIT, ...has('Charge') })]), onAttack(L23, [draw(), rush('green', [EXHAUST])], braved)],
  // นับตัวนี้เองด้วย (Q4330)
  'มังกรเกราะ เอ็ดมอนโต-ซอร์ด': [onAttack(ALL2, [{ ...destroy({ types: SPIRIT, maxBp: 4000 }), per: { allies: { types: SPIRIT, family: EARTH_DRAGON } } } as Step, rush('green', [VOID_ALLY])])],
  'เกรทแอตแทรกเตอร์-ดราก้อน': [onSummon(ALL2, [destroy({ types: SPIRIT, maxBp: 5000 }, { count: 3 })])],
  'ดาวดาบ เมสไซอาห์-ดราก้อน': [
    onAttack(ALL3, [destroy({ types: SPIRIT, maxBp: 7000 })]),
    // ทางการ Q4332: ทำซ้ำเอฟเฟกต์ "เมื่อสปิริตนี้โจมตี" ของเบรฟไม่ได้ · เป้าของบรรทัดนี้คือ "เมื่อโจมตีขณะรวมร่าง" (合体アタック時)
    // ซึ่งกติกาปัจจุบันเปลี่ยนเป็น "เมื่อสปิริตนี้โจมตี" ทั้งหมดแล้ว = ไม่มีเอฟเฟกต์ให้ทำซ้ำ (บรรทัดนี้ไม่มีผล)
    [],
  ],
  // ---------- ม่วง ----------
  'จอมเวทนรก ชาคุส': [onDestroyed(ALL2, [destroy({ ...BRAVED_SPIRIT, state: 'exhausted', maxCost: 12 })])],
  'มารโครงกระดูก อิมป์': [
    { kind: 'noMill', levels: ALL3 },
    // คอสต์บนการ์ด (Q4338) · ห้ามผู้เล่น ไม่ใช่การ์ด (Q4339) · อัญเชิญพร้อมกันหลายใบ = เม็ดเดียว (Q4337)
    { kind: 'summonSurcharge', levels: ALL3, costs: [4, 6, 7], types: ['spirit'], toVoid: true, if: { mainStep: true } },
  ],
  'เซกุโร-สเนค': [],
  'นักมายากล ฮาคุจะ': [
    { kind: 'noMill', levels: ALL3 },
    // เฉพาะเอฟเฟกต์ของ "สปิริต" สีเขียว (เบรฟ/Rush ของสปิริตสีอื่นไม่นับ Q4344 / Q4345) · ไลฟ์จากวอยด์ก็นับ (Q4343)
    { kind: 'voidGainPunish', levels: ALL3, color: 'green' },
    { kind: 'coreRemovalBoost', levels: L3, amount: 1 },
  ],
  // เปิดดูแล้วคว่ำกลับ (Q4348) · ห้ามทั้งเทิร์นแม้เซ็ตใบใหม่ (Q4349)
  'มัมมี่-แฟนท์': [onSummon(ALL2, [draw(), rush('blue', [peek({}, { keep: true, burstOn: 'afterLifeLost', then: [{ do: 'opponentNoBurstThisTurn' }] })])])],
  'ผู้ใช้ดาบมาร พริสซิลลา': [
    onSummon(ALL3, [draw()]),
    // ตัวนี้เองด้วย (Q4350) · ทุกฝ่าย
    { kind: 'noReturnAll', levels: ALL3, filter: { types: SPIRIT, textIncludes: ['เมื่อสปิริตนี้ถูกอัญเชิญ'] } },
    // เบรฟของตัวที่ถูกทำลายลงแทรชไปด้วย (Q4351)
    onAttack(L23, [{ ...destroy(EXHAUSTED_SPIRIT), braveGoes: true } as Step], braved),
  ],
  'โบน-แบร์': [onAttack(L2, [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT }, to: 'trash' }, rush('blue', [peek({ types: ['spirit'] })])])],
  'จอมมาร บาลอร์': [
    // เจ้าของย้ายคอร์เอง (Q4356 / Q4357)
    onSummon(ALL3, [{ do: 'separateAllBraves', host: { types: SPIRIT, maxCost: 13 } } as Step]),
    // ตัวที่รวมร่างอยู่แล้วคอสต์ลดเหลือไม่เกิน 7 = ต้องแยก (Q4358)
    { kind: 'noBraving', levels: ALL3, filter: { types: SPIRIT, maxCost: 7 } },
    // จั่วไม่ได้ = ทำลายไม่ได้ (Q4360)
    onAttack(L23, [may('ทำลายสปิริตที่เสื่อมสภาพของคู่แข่ง 1 ตัว: จั่วการ์ด 2 ใบ', [{ do: 'destroyChosenOpponent', filter: EXHAUSTED_SPIRIT }, draw(2)], { all: [{ opponentHas: EXHAUSTED_SPIRIT }, { deckAtLeast: 1 }] })]),
  ],
  // ---------- เขียว ----------
  'เกะนิน-สุซุเมะ': [onDestroyed(ALL2, [OPP_EXHAUSTS_2])],
  อาไรโกยะ: [
    // ตัวนี้เองด้วย (Q4361)
    { kind: 'coreRemovalImmune', levels: ALL3, filter: { types: SPIRIT, maxCost: 5 } },
    onDestroyed(ALL3, [{ do: 'voidCore', to: 'reserve', count: 1 }]),
  ],
  'จูนิน-สึบาเมะ': [
    { kind: 'coreRemovalImmune', levels: ALL2, filter: {}, self: true },
    { kind: 'exhaustCountBoost', levels: L2, amount: 1 },
  ],
  คาบุโตะเซมิ: [],
  'เมกะ-นิวเรอร์': [{ kind: 'quick' }, onSummon(ALL3, [{ do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT, colorsAny: ['red', 'white'] } }])],
  // "เมื่อถูกทำลายโดยคู่แข่ง" ≠ "เมื่อถูกทำลาย" (Q4366)
  'โจนิน-ทอมบิ': [
    { kind: 'exhaustCountBoost', levels: ALL2, amount: 1 },
    { kind: 'trigger', on: 'destroyedByOpponent', levels: ALL2, steps: [{ do: 'bunshin', max: 1 }] },
  ],
  'ผู้ใช้ดาบวายุ มุรามาสะ': [
    { kind: 'exhaustCountBoost', levels: ALL3, amount: 1 },
    // ตัวนี้เองชนะก็ทำงาน (Q4369)
    { kind: 'trigger', on: 'allyWonBattle', subject: { types: SPIRIT, family: CLAW_BIRD }, levels: L23, if: braved, ...OWN_ATTACK_STEP, steps: [OPP_LIFE] },
  ],
  'โกสต์-แมนทิส': [
    // คอสต์รวม 0–8 เลือกกี่ตัวก็ได้ (Q4372 / Q4373) · Rush เหลือง = ผลเดียวกับ Holy Life แต่ไม่ใช่ Holy Life (Q4371)
    { kind: 'trigger', on: 'attackHitLife', levels: ALL2, steps: [{ do: 'opponentTotalBp', maxTotal: 8, metric: 'cost', action: 'exhaust' }, rush('yellow', [GAIN_LIFE])] },
  ],
  'วิหคเจ้าน้อย ซอนสะฮอว์ก': [
    onSummon(ALL2, [{ do: 'exhaustOpponent', count: 2, filter: { types: SPIRIT, maxCost: 12 } }, { do: 'voidCore', to: 'self', count: 1, per: { exhaustedByThis: true } }]),
    onBattle(L2, [{ do: 'exhaustOpponent', count: 1, filter: BRAVED_SPIRIT }]),
  ],
  // ---------- ขาว ----------
  คาลิบาเรอร์: [{ kind: 'cannotAttack', levels: ALL2 }, { kind: 'effectImmune', levels: L2, scope: 'self', types: ['spirit'] }],
  // "ที่มี Charge" = มีที่เลเวลตอนนั้น (Q4374)
  'ดาร์ก-โดเบล': [onBlock(ALL2, [bounce({ types: SPIRIT, ...has('Charge') })])],
  'เต่าแก้วใส มาตามาตะ': [heavy(ALL2, 'purple'), heavyAllies(L2, { types: SPIRIT, family: 'ร่างประกอบ' }, 'purple')],
  'มังกรคริสตัล ซิลลิมาไนต์': [
    // ทั้งการโจมตีและเอฟเฟกต์ (Q4377) · ตัวละ 1 (Q4378) · เจ็มเม็ดเดียวไม่จำกัด (Q4379)
    { kind: 'lifeDamageCap', levels: ALL3, minSymbols: 2, bothPlayers: true, withEffects: true },
    heavy(ALL3, 'red', 'green', 'white'),
    heavyAllies(L23, { types: SPIRIT, noBraves: true }, 'red', 'green', 'white'),
  ],
  'จักรกลราชองครักษ์ มาริเนอร์หมายเลข 2': [],
  // มือไม่รับผลเอฟเฟกต์ของคู่แข่ง: ไม่ถูกทิ้ง (Q4381) แต่ยังใช้เมจิคได้ (Q4382)
  'จาโค-แคท': [onSummon(ALL2, [bounce({ types: SPIRIT }), rush('purple', [draw()])]), { kind: 'handImmune', levels: L2 }],
  'เทพจักรกลยุทธวิธี โคนัน-บาวล์': [
    heavy(ALL2, 'purple', 'green', 'white'),
    // ฟื้นสภาพตัวนี้เองก็ได้ (Q4384)
    { kind: 'trigger', on: 'oppAttack', subject: { types: SPIRIT }, levels: ALL2, ...OPP_ATTACK_STEP, steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, family: 'อาวุธ' } }] },
    onBlock(L2, [may('นำเบรฟ 1 ใบของสปิริตรวมร่างที่กำลังโจมตีกลับขึ้นมือ', [{ do: 'bounceAttackerBrave' } as Step], { opponentHas: { ...BRAVED_SPIRIT, attacking: true } })]),
  ],
  'ดาร์ก-ไบซัน': [onBlock(ALL2, [{ do: 'buffSelf', amount: 4000, untilBattleEnd: true }, rush('purple', [destroy({ ...EXHAUSTED_SPIRIT, maxCost: 5 })])]), heavy(L2, 'red', 'green', 'white')],
  'ผู้ใช้ดาบน้ำแข็ง มอร์ริแกน': [
    { kind: 'blockWhileExhausted', levels: ALL2 },
    // BP+ หายเมื่อเบรฟของผู้โจมตีถูกทำลายหลังป้องกัน (Q4387) = ผลต่อเนื่องระหว่างป้องกันสปิริตรวมร่าง
    { kind: 'staticBp', levels: ALL2, if: { all: [{ battleRole: 'blocker' }, { battleOpponentHas: BRAVED_SPIRIT }] }, scope: { self: true }, amount: 8000 },
    // ทำงานแล้ว เบิร์สหายทีหลังก็ยังไม่ถูกป้องกัน (Q4388)
    onAttack(L2, [when({ oppBurstSet: true }, [{ do: 'battleUnblockable' }])], braved),
  ],
  // ---------- เหลือง ----------
  คามาวีเซล: [],
  // พร้อมกันหลายตัว = เม็ดเดียว (Q4389) · สูญสลายไม่นับ (Q4391)
  โรลไมไม: [
    {
      kind: 'trigger',
      on: 'allyDestroyed',
      subject: { types: SPIRIT, color: 'green', byOpponent: true },
      levels: ALL3,
      steps: [may('นำคอร์ 1 เม็ดจากสปิริตที่ถูกทำลายมาวางที่ไลฟ์เรา', [{ do: 'subjectCoreToLife' } as Step])],
    },
  ],
  'สัตว์ร้าย เทาเที่ย': [onDestroyed(ALL2, [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, family: 'สัตว์มายา' }, count: 2 }, rush('red', [destroy({ types: SPIRIT, maxBp: 4000 })])])],
  'ผู้เฝ้าสมบัติ ซลาโทร็อก': [
    { kind: 'attackBanAll', levels: ALL3, if: { all: [{ oppTurn: true }, { attackStep: true }] }, filter: { types: SPIRIT, costs: [3, 4] } },
    { kind: 'attackBanAll', levels: L23, if: { all: [{ oppTurn: true }, { attackStep: true }] }, filter: { types: SPIRIT, costs: [7, 8] } },
  ],
  อัลมิราจ: [
    holyLife(ALL3),
    // ตัวนี้เองด้วย (Q4394) · เฉพาะเอฟเฟกต์ (Q4395) · สูญสลายไม่นับ (Q4396)
    { kind: 'effectDestroyStay', levels: L23, allies: { types: SPIRIT, ...has('Holy Life') }, auto: true },
  ],
  ฮาร์ปี้เกิร์ล: [holyLife(ALL3), onAttack(L23, [{ do: 'battleUnblockableLevel', level: 2 }, { do: 'battleUnblockableLevel', level: 3 }, rush('red', [destroy({ types: SPIRIT, maxBp: 3000 })])])],
  'เทวดาศักดิ์สิทธิ์ เอตัวล์': [
    { kind: 'trigger', on: 'allyBlock', subject: { types: SPIRIT, color: 'yellow' }, levels: ALL3, ...OPP_ATTACK_STEP, steps: [{ do: 'destroyAttacker', filter: { types: SPIRIT, state: 'refresh' } } as Step] },
    // BP0 ไม่ถูกทำลาย (Q4399)
    onAttack(L23, [debuff(3000)]),
  ],
  'ผู้ใช้ดาบสวรรค์ คีรีเอล': [
    // เทียบ Lv แทน BP: Lv ต่ำกว่าถูกทำลาย · เท่ากัน = ทั้งคู่ (Q4401) · ไม่ใช่ "ทำลายจากการเทียบ BP" (Q4402)
    { kind: 'trigger', on: 'allyAttack', subject: { types: SPIRIT, family: 'วิญญาณเทพ' }, levels: ALL3, ...OWN_ATTACK_STEP, steps: [{ do: 'battleCompareLevel' }] },
    { kind: 'bpMinusBoost', levels: L23, amount: 1000 },
    onBattle(L23, [{ do: 'onBattleWin', steps: [draw()] }], braved),
  ],
  'แม่มดแห่งกาลอวกาศ แกรนดิส': [onSummon(ALL3, [{ do: 'copyTrashSummonEffect', excludeNames: ['แม่มดแห่งกาลอวกาศ แกรนดิส'] } as Step])],
  // ---------- ฟ้า ----------
  'คนขายยา คาร์ซา': [],
  'อะทรัค-นาชา': [{ kind: 'levelPlus', levels: ALL2, if: { not: { oppTurn: true } }, filter: { types: SPIRIT, family: UNDEAD }, amount: 1 }],
  // Charge ทิ้งหลายใบ: มีการ์ดสปิริตใบเดียวก็ฟื้นสภาพ (Q4404)
  'ยักษ์เลือดร้อน ดีน': [{ kind: 'trigger', on: 'oppAttack', subject: { types: SPIRIT }, levels: ALL3, ...OPP_ATTACK_STEP, steps: [{ do: 'mill', count: 1 }, when({ milledByThisMatch: { types: ['spirit'] } }, [{ do: 'refreshSelf' }])] }],
  'เจ้าชายสมุทร ไอออน': [
    onSummon(ALL2, [
      may('แสดงการ์ดสปิริต/การ์ดเบรฟในมือ 1 ใบ: ทำลายสปิริตของคู่แข่งที่มีคอสต์เท่ากัน 1 ตัว', [{ do: 'revealHandCard', filter: { types: ['spirit', 'brave'] }, then: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT }, costFrom: 'chosen', costExact: true }] } as Step], {
        all: [{ handHas: { types: ['spirit', 'brave'] } }, { opponentHas: { types: SPIRIT } }],
      }),
    ]),
    // ทุกฝ่าย · เบรฟ/การ์ดในมือ-แทรชไม่เกี่ยว (Q4406 / Q4410) · Shield กันได้ (Q4407)
    { kind: 'negateSpiritsAll', levels: L2, costs: [6, 7], excludeNames: ['เจ้าชายสมุทร ไอออน'] },
  ],
  'จักรพรรดิสมุทร ไอแวน': [
    { kind: 'bravesCostZero', levels: ALL3 },
    onBattle(ALL3, [destroy({ types: SPIRIT, costs: [3, 4] })]),
    { kind: 'battleBanAll', levels: L23, if: { attackStep: true }, filter: { types: SPIRIT, costs: [6, 7] } },
  ],
  พูมาอูรอส: [onSummon(ALL2, [{ do: 'destroyAllOpponent', filter: { types: SPIRIT, cost: 4 } }, rush('white', [bounce({ types: SPIRIT })])])],
  'ผู้ใช้ดาบโบราณ ไทกริส': [
    { kind: 'staticBp', levels: ALL3, if: { ownAttackStep: true }, scope: { own: { types: SPIRIT, cost: 5 } }, amount: 4000 },
    onAttack(
      L23,
      [
        destroy({ types: SPIRIT, hasBurst: true }),
        // ผลต่อเนื่องตามเจ็มตอนนั้น (Q4194 / Q4195)
        { do: 'battleRushWhile', color: 'green', effect: 'noBurst' },
        // ทั้งสอง Rush ทำงานได้พร้อมกัน (Q4415)
        rush('white', [
          {
            do: 'chooseOne',
            prompt: 'ระบุสีของเน็กซัส',
            options: [...COLORS.map(([color, th]) => ({ label: `สี${th}: นำเน็กซัสสี${th}ของคู่แข่งทั้งหมดกลับขึ้นมือ`, steps: [{ do: 'bounceAllOpponent', filter: { types: ['nexus'], color } } as Step] })), { label: 'ไม่ระบุสี', steps: [] }],
          },
        ]),
      ],
      braved,
    ),
  ],
  'ขุนพลหายนะ นากูเรียส': [{ kind: 'millBoost', levels: ALL2, amount: 1 }],
  'อิมพีเรียล-ไฮดรา': [
    // คอสต์ไม่รวมเบรฟ (ระหว่างเอฟเฟกต์นี้เท่านั้น Q4418 / Q4419) · ตัวที่ถูกทำลายไม่ทำเอฟเฟกต์ (เมื่อถูกทำลาย)
    onSummon(ALL3, [
      {
        do: 'chooseOne',
        prompt: 'ระบุคอสต์',
        options: [4, 6, 7].map((n) => ({ label: `คอสต์ ${n}: ทำลายสปิริตคอสต์ ${n} ทั้งหมด`, steps: [{ do: 'destroyAllOpponent', filter: { types: SPIRIT, cost: n, ignoreBraveCost: true }, bothSides: true, noEffects: true } as Step] })),
      },
    ]),
    // ตัวนี้เองโจมตีก็ทำงาน (Q4421) · ไม่ถึงคอสต์ 6 = คว่ำกลับ (Q4422)
    { kind: 'trigger', on: 'allyAttack', subject: { types: SPIRIT, anyOf: [{ family: FIGHTER }, { family: 'เจ้าทะเล' }] }, levels: L23, ...OWN_ATTACK_STEP, steps: [peek({ minCost: 6 })] },
  ],
  // ---------- เบรฟ ----------
  // "ผู้รวมร่าง BP+" ของคู่แข่งเป็น 0 ตลอดการโจมตีนี้ (Q20310)
  'มังกรดาวดาบ สตาร์ดัสต์-คาลิเบิร์น': [bravedAttack([{ do: 'oppBraveBpZeroNow', battle: true } as Step, destroy({ types: SPIRIT, maxBp: 4000 })])],
  'มังกรเกราะฟัน รูกอปส์': [bravedAttack([{ do: 'onBattleBlocked', steps: [when({ battleBlockedBy: { types: SPIRIT, maxSymbols: 1, minSymbols: 1 } }, [OPP_LIFE])] }])],
  'ซอว์-สเนค': [
    // รวมร่างในเทิร์นเดียวกันแล้วถอดคอร์ด้วยเอฟเฟกต์ [รวมร่าง] ก็เสื่อมสภาพ (Q20315)
    onSummon([1], [{ do: 'exhaustOnCoreOffThisTurn' } as Step]),
    bravedAttack([CORE_OFF]),
  ],
  ว่าวโอโทกิ: [
    onSummon(
      [1],
      [
        {
          do: 'chooseOne',
          options: [
            { label: 'เสื่อมสภาพสปิริตคอสต์ไม่เกิน 4 ของคู่แข่ง 2 ตัว', steps: [{ do: 'exhaustOpponent', count: 2, filter: { types: SPIRIT, maxCost: 4 } }] },
            { label: 'เสื่อมสภาพสปิริตรวมร่างของคู่แข่ง 1 ตัว', steps: [{ do: 'exhaustOpponent', count: 1, filter: BRAVED_SPIRIT }], if: { opponentHas: { ...BRAVED_SPIRIT, state: 'refresh' } } },
          ],
        },
      ],
    ),
  ],
  // ไลฟ์ลด 2 ก็ได้เม็ดเดียว (Q20319 / Q20320) · เฉพาะการโจมตี (Q20321)
  กระบองเพชรกรรไกร: [{ kind: 'trigger', on: 'attackHitLife', granted: true, levels: [], steps: [{ do: 'voidCore', to: 'reserve', count: 1 }, rush('yellow', [GAIN_LIFE])] }],
  'จักรกลราชองครักษ์ ฮอร์นอตหมายเลข 1': [{ kind: 'handImmune', levels: [], granted: true }],
  // เบรฟของตัวที่กลับขึ้นมือขึ้นมือไปด้วย (Q20324)
  'สมิงระเบิด มานาที-มาโรเดอร์': [onSummon([1], [{ ...bounce({ types: SPIRIT }), braveGoes: true } as Step])],
  // ตัวที่ถูกทำลายพร้อมกันเสื่อมสภาพไม่ได้ (Q20327) · สูญสลายไม่นับ (Q20326)
  เพนตันเบรฟ: [{ kind: 'replaceDestroy', levels: [], granted: true, subject: { self: true }, battle: true, exhaustOwn: { types: SPIRIT, color: 'yellow' } }],
  สวีตส์ไฟเตอร์: [onSummon([1], [debuff(4000)])],
  // BP+10000 เฉพาะระหว่างต่อสู้กับสปิริตรวมร่าง (Q20330)
  'บูล-อาร์มส์': [{ kind: 'staticBp', levels: [], granted: true, if: { battleOpponentHas: BRAVED_SPIRIT }, scope: { self: true }, amount: 10000 }],
  // คอสต์เท่ากันหลายตัว = เราเลือก 1 ตัว (Q20331)
  'คอรัล-จากัวร์': [onSummon([1], [destroy({ types: SPIRIT, lowestCost: true })])],
  // ---------- เน็กซัส ----------
  เทือกเขาดาบศักดิ์สิทธิ์: [
    { kind: 'staticBp', levels: ALL2, if: { ownAttackStep: true }, scope: { own: { types: SPIRIT, braveFamily: SWORD } }, amount: 3000 },
    // ตัวละ 1 ใบ (Q22523) · เฉพาะเอฟเฟกต์ที่เลือกเป้า (เอฟเฟกต์ "ทั้งหมด" ยังไม่ถาม)
    { kind: 'discardShield', levels: L2, if: { ownAttackStep: true }, filter: { types: SPIRIT, hasBraves: true, minCost: 13 }, fromTypes: ['spirit', 'magic'] },
  ],
  สุสานหมื่นมาร: [
    onSummon([1], [{ do: 'separateAllBraves', host: { types: SPIRIT }, braves: { notFamilies: [SWORD] } } as Step]),
    { kind: 'noBraving', levels: [1], filter: { types: SPIRIT, costs: [4, 6, 7] } },
  ],
  หมู่บ้านนินจาเขี้ยวแสง: [
    { kind: 'staticBp', levels: ALL2, if: { attackStep: true }, scope: { own: { types: SPIRIT, anyOf: [{ family: CLAW_BIRD }, { family: 'ร่างแยก' }] } }, amount: 2000 },
    { kind: 'effectImmune', levels: L2, if: { all: [{ attackStep: true }, { allyHas: { family: 'ร่างแยก' } }] }, scope: { own: { types: SPIRIT, family: CLAW_BIRD } }, types: ['spirit', 'nexus'] },
  ],
  สวนกุหลาบย้อมชาด: [
    { kind: 'trigger', on: 'ownLifeGained', levels: ALL2, ...OWN_ATTACK_STEP, steps: [draw()] },
    // สัญลักษณ์ลดคอสต์สีแดงนับเป็นสีเหลืองด้วย (ไม่ได้เปลี่ยนสี Q22534)
    { kind: 'reductionAlso', levels: L2, if: { ownMainStep: true }, filter: { types: ['spirit', 'brave'], color: 'red' }, from: 'red', to: 'yellow', count: 99 },
  ],
  // คอสต์บนการ์ด (Q22538) · ลดคอสต์ส่วนเพิ่มไม่ได้ (Q22535) · สองใบ = บวกกัน (Q22537) · อัญเชิญไม่จ่ายคอสต์ก็ต้องจ่ายส่วนเพิ่ม (Q22536)
  จักรวรรดิสมุทรแอตไลอา: [
    { kind: 'summonSurcharge', levels: ALL2, costs: [0, 3, 4], types: ['spirit', 'brave'], amount: 1, if: { mainStep: true } },
    { kind: 'summonSurcharge', levels: L2, costs: [6, 7], types: ['spirit', 'brave'], amount: 3, opponentOnly: true, if: { all: [{ mainStep: true }, { oppTurn: true }] } },
  ],
  // ---------- เมจิค ----------
  เจเนอเรตไฟร์: [
    {
      kind: 'magic',
      timing: 'main',
      // นับเฉพาะตัวที่ถูกทำลายแล้วลงแทรชจริง (Q25205) · จ่ายส่วนที่เหลือตามปกติ (Q25204)
      steps: [{ do: 'destroyAllOpponent', filter: { types: SPIRIT, maxBp: 3000 } }, { do: 'summonFromHand', filter: { types: ['spirit'] }, prepaidPer: { destroyedToTrashByThis: true } } as Step],
    },
    FLASH(3000),
  ],
  เฟลมดิแซสเตอร์: [{ kind: 'magic', timing: 'flash', steps: [destroy({ types: SPIRIT, maxBp: 5000 }, { count: 2 }), rush('green', [OPP_EXHAUSTS_2])] }],
  โซลริปเปอร์: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        // ทำลายเบรฟไม่ได้ = ไม่จั่ว (Q25208) · จั่วไม่ได้ = ทำลายไม่ได้ (Q25209) · Rush ทำงานแม้ท่อนบนไม่เกิด (Q25210)
        may('ทำลายเบรฟ 1 ใบของสปิริตรวมร่างของคู่แข่ง: จั่วการ์ด 1 ใบ', [{ do: 'destroyOpponentBrave' }, draw()], { all: [{ opponentHas: BRAVED_SPIRIT }, { deckAtLeast: 1 }] }),
        rush('blue', [destroy({ types: SPIRIT, maxCost: 4 })]),
      ],
    },
  ],
  // ทั้งสองฝ่ายต้องมีตั้งแต่ 3 ตัว (Q25212)
  ทริปเปิลเดดลี่: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        may(
          'ส่งคอร์ทั้งหมดบนสปิริตของเรา 3 ตัวไปรีเสิร์ฟ: คู่แข่งทำแบบเดียวกันกับสปิริตตนเอง 3 ตัว',
          [{ do: 'ownSpiritsCoresToReserve', count: 3 } as Step, { do: 'opponentClearsOwnCores', filter: { types: SPIRIT }, count: 3 } as Step],
          { all: [{ alliesMatchAtLeast: { count: 3, filter: { types: SPIRIT } } }, { opponentHas: { types: SPIRIT }, count: 3 }] },
        ),
      ],
    },
  ],
  // Bunshin ที่ทำงานด้วยเอฟเฟกต์นี้ = นับเป็นเอฟเฟกต์ "เมื่อถูกอัญเชิญ" ที่ทำงาน (Q25215)
  ไชนิ่งแชโดว์: [{ kind: 'magic', timing: 'flash', steps: [EXHAUST, { do: 'activateAllyBunshin', names: [REKKUMARU] } as Step] }],
  ไบน์ดิ้งแบรนช์: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [{ do: 'opponentTotalBp', maxTotal: 8, metric: 'cost', action: 'exhaust' }, rush('yellow', [{ do: 'disableChosenOpponent', filter: BRAVED_SPIRIT }])],
    },
  ],
  คริสตัลฟิลด์: [
    // ไลฟ์ลดจากการโจมตีของสปิริตคู่แข่ง = หมดผล แม้ไลฟ์จะเพิ่มกลับ (Q25219)
    [{ kind: 'magic', timing: 'main', steps: [{ do: 'placeThisMagic' }] }, { kind: 'fieldMagic', levels: [], until: 'lifeLostByOppAttack' }, { kind: 'fieldLock', levels: [], handImmune: true, coreFloor: true }],
    FLASH(2000),
  ],
  เฟสเชนจ์: [
    {
      kind: 'magic',
      timing: 'flash',
      // ลดได้จนเหลือ 1 (Q25223) · อัญเชิญจากแทรชจ่ายคอสต์ตามปกติ (Q25224)
      steps: [{ do: 'lifeFloorThisTurn', attackMinCost: 4 }, rush('purple', [{ do: 'summonFromTrash', filter: { types: ['spirit'], minCost: 8 } }])],
    },
  ],
  ดรีมมิ่งบัตเตอร์ฟลาย: [
    {
      kind: 'magic',
      timing: 'flash',
      // เทิร์นละครั้ง นับรวมชื่อเดียวกัน (Q25226)
      steps: [
        when({ usedFewerThan: { key: '@bs22-dreaming', max: 1 } }, [
          { do: 'markOnce', key: '@bs22-dreaming' },
          {
            do: 'chooseOne',
            byOpponent: true,
            prompt: 'เลือกเอฟเฟกต์ที่จะให้ทำงาน',
            options: [
              { label: 'ฟื้นสภาพสปิริตสีม่วง/เหลืองของฝ่ายตรงข้ามทั้งหมด', steps: [{ do: 'refreshAllAllies', filter: { types: SPIRIT, colorsAny: ['purple', 'yellow'] } }] },
              { label: 'ในเทิร์นนี้ สปิริตของเราทั้งหมดโจมตีไม่ได้', steps: [{ do: 'opponentCannotAttack', types: ['spirit', 'brave'] }] },
            ],
          } as Step,
        ]),
      ],
    },
  ],
  ไลฟ์เรโวลูชัน: [
    {
      kind: 'magic',
      timing: 'main',
      // ทั้งเอฟเฟกต์ Main (รวม Rush) เทิร์นละครั้ง (Q25231) · Flash ใช้ได้ไม่จำกัด (Q25230)
      steps: [when({ usedFewerThan: { key: '@bs22-liferev', max: 1 } }, [{ do: 'markOnce', key: '@bs22-liferev' }, GAIN_LIFE, rush('red', [{ do: 'opponentTotalBp', maxTotal: 5000, action: 'destroy' }])])],
    },
    FLASH(3000),
  ],
  // ทั้งเอฟเฟกต์ใช้ในเมนสเต็ปไม่ได้ (Q25233)
  อะบิสเบรก: [{ kind: 'magic', timing: 'flash', notMain: true, steps: [destroy({ types: SPIRIT, maxCost: 4 }), rush('white', [{ do: 'discardOpponentBurst' } as Step])] }],
  // คู่แข่งไม่มีสปิริต = ทำลายของเราไม่ได้ (Q25234)
  เรโซลูชัน: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [may('ทำลายสปิริตของเราที่ไม่ได้รวมร่าง 1 ตัว: ทำลายสปิริตของคู่แข่งที่คอสต์ไม่เกินตัวนั้น 1 ตัว', [{ do: 'destroyOwn', filter: { types: SPIRIT, noBraves: true }, then: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT }, costFrom: 'chosen' }] }], { all: [{ allyHas: { types: SPIRIT, noBraves: true } }, { opponentHas: { types: SPIRIT } }] })],
    },
  ],
  // ---------- X ----------
  'ราชาแห่งบรรพกาล กิกาโน-เร็กซ์': [
    // ตัวนี้เองก็ฟื้นสภาพ (Q4425)
    onAttack(ALL2, [RAGE, rush('green', [when({ usedFewerThan: { key: 'bs22-gigano', max: 1 } }, [{ do: 'markOnce', key: 'bs22-gigano' }, { do: 'refreshAllAllies', filter: { types: SPIRIT, family: EARTH_DRAGON } }])])]),
    // นับตัวนี้เองด้วย (Q4426)
    onAttack(L2, [{ do: 'buffSelf', amount: 5000, per: { allies: { types: SPIRIT, family: EARTH_DRAGON } }, untilBattleEnd: true }]),
  ],
  'สามผู้ยิ่งใหญ่แห่งยมโลก ซานเด-มิลเลียน': [
    // ทำลายตัวอื่นที่ไม่ใช่ตัวป้องกัน (Q4430) · ทำลายไม่ได้ (Heavy Shield) = ป้องกันไม่ได้ (Q4432)
    { kind: 'trigger', on: 'allyAttack', subject: { types: SPIRIT, family: UNDEAD }, levels: ALL3, ...OWN_ATTACK_STEP, steps: [{ do: 'blockTax', reserveToTrash: 0, destroyOwn: true } as Step] },
    // ตัวนี้เองถูกทำลายก็ทำงาน (Q4436) · สูญสลายไม่นับ (Q4435)
    {
      kind: 'trigger',
      on: 'allyDestroyed',
      subject: { types: SPIRIT, family: UNDEAD, byOpponent: true },
      levels: L23,
      ...OWN_ATTACK_STEP,
      steps: [{ do: 'summonFromTrashFree', filter: { types: ['spirit'] }, belowSubjectCost: true, noTriggers: true }],
    },
  ],
  [REKKUMARU]: [
    onSummon(ALL3, [{ do: 'bunshin', max: 2 }]),
    // Charge ของตัวเองบวกให้เอฟเฟกต์ Lv3 ของตัวเองด้วย (Q4439)
    { kind: 'exhaustCountBoost', levels: L23, amount: 1 },
    onAttack(L3, [EXHAUST]),
  ],
  'สมิงจักรกลจักรพรรดิดำ ดาร์กเนส-กริฟฟอน': [
    onSummon(ALL3, [{ do: 'bounceOpponent', filter: { types: SPIRIT }, count: 2 }, rush('purple', [draw(2)])]),
    // ฟื้นสภาพเทิร์นละครั้ง แต่ Rush ทำงานทุกครั้ง (Q4442)
    onBattle(L23, [when({ usedFewerThan: { key: 'bs22-griffon', max: 1 } }, [{ do: 'markOnce', key: 'bs22-griffon' }, { do: 'refreshSelf' }]), rush('purple', [{ do: 'removeOpponentCores', count: 2, filter: { types: SPIRIT }, to: 'trash' }])], braved),
  ],
  'สัตว์เทพร้าย เคออส-เพกาซารอส': [
    // สองใบก็แทนได้ครั้งเดียว (Q4445) · Holy Life ของตัวเองก็ใช้ได้ (Q4446)
    { kind: 'holyLifeReplace', levels: ALL3, if: { ownAttackStep: true } },
    holyLife(L3, [rush('red', [{ do: 'returnFromTrash', filter: { types: ['spirit'] } }])]),
  ],
  'มหาเทพจักรพรรดิสมุทร ดูแรนซัม': [
    onAttack(ALL3, greatCrush('level')),
    // ตัวนี้เองด้วย (Q4451)
    { kind: 'staticBp', levels: ALL3, scope: { own: { types: SPIRIT, family: FIGHTER } }, amount: 5000 },
    [
      { kind: 'grantText', levels: L23, filter: { types: SPIRIT, family: FIGHTER, minCost: 5, noBraves: true }, text: 'Great Crush' },
      { kind: 'trigger', on: 'allyAttack', subject: { types: SPIRIT, family: FIGHTER, minCost: 5, card: { noBraves: true, excludeNames: ['มหาเทพจักรพรรดิสมุทร ดูแรนซัม'] } }, levels: L23, steps: greatCrush('subjectLevel') },
    ],
  ],
};

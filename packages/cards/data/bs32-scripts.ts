/**
 * สคริปต์เอฟเฟกต์ของชุด BS32 (การ์ดพิมพ์ BS20 · ภาค Sword Eyes 剣刃編 第2弾 【乱剣戦記】 · "ชุด: BS32")
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i
 *
 * คำของชุดนี้ (เหมือน BS31): 連鎖 = Rush · 強化 = Charge · 激突 = Rage · 重装甲 = Heavy Shield · 超覚醒 = Ultimate-Evolution
 * "ผู้พิทักษ์โล่…" 6 สี: สปิริตคอสต์ไม่เกิน 3 ของเราถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง = คงอยู่ในรูปแบบเสื่อมสภาพได้
 * "ทำลายเฉพาะสปิริตของคู่แข่งจากการต่อสู้เทียบ BP" (BPを比べ相手のスピリットだけを破壊したとき) = ชนะการเทียบ BP โดยฝ่ายเราไม่ถูกทำลาย
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';

const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const NEXUS: CardFilter = { types: ['nexus'] };
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const ALL4 = [1, 2, 3, 4];
const L2 = [2];
const L23 = [2, 3];
/** 星竜 */
const STAR_DRAGON = 'มังกรดวงดาว';
/** 地竜 */
const EARTH_DRAGON = 'มังกรดิน';
/** 爪鳥 */
const CLAW_BIRD = 'กรงเล็บวิหค';
/** 天霊 */
const DIVINE = 'วิญญาณเทพ';

const NO = { label: 'ไม่ใช้', steps: [] as Step[] };
const braved: Condition = { selfBraved: true };
const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', ...(cond ? { if: cond } : {}), options: [{ label, steps }, NO] });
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
/** [รวมร่าง] เมื่อสปิริตนี้โจมตี (เบรฟให้ผู้รวมร่าง) */
const bravedAttack = (steps: Step[]) => ({ kind: 'trigger' as const, on: 'attack' as const, granted: true as const, levels: [] as number[], steps });
/** "แอทแท็คสเต็ปของเรา: เมื่อ…ของเรา…" */
const OWN_ATTACK_STEP = { ownTurnOnly: true as const, attackStepOnly: true as const };
const OPP_ATTACK_STEP = { oppTurnOnly: true as const, attackStepOnly: true as const };
const bounce = (filter: CardFilter): Step => ({ do: 'bounceOpponent', filter });
type ShieldColor = 'red' | 'purple' | 'green' | 'white' | 'yellow' | 'blue';
/** Heavy Shield: ไม่รับผลเอฟเฟกต์สปิริต/เบรฟ/เน็กซัส/เมจิคสีที่ระบุของคู่แข่ง */
const heavy = (levels: number[], ...colors: ShieldColor[]) => ({ kind: 'effectImmune' as const, levels, scope: 'self' as const, colors, types: ['spirit', 'brave', 'nexus', 'magic'] as ('spirit' | 'brave' | 'nexus' | 'magic')[] });
/** ในเทิร์นนี้ สปิริตคู่แข่ง 1 ตัว BP-N */
const debuff = (amount: number): Step => ({ do: 'debuffChosenOpponent', amount, filter: { types: SPIRIT } });
/** เสื่อมสภาพสปิริตของคู่แข่ง 1 ตัว */
const EXHAUST: Step = { do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } };
/** ส่งคอร์บนสปิริตคู่แข่ง 1 เม็ด ไปที่รีเสิร์ฟคู่แข่ง */
const CORE_OFF: Step = { do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT }, to: 'reserve' };
/** ส่งคอร์บนสปิริตคู่แข่ง 1 ตัวไปรีเสิร์ฟจนเหลือ 1 เม็ด (เหลือไม่ถึง Lv1 = สูญสลาย · Q4122 / Q20260) */
const CORES_TO_ONE: Step = { do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT }, to: 'reserve', untilOne: true };
/** เลือกระบุสปิริตคู่แข่ง 1 ตัวที่จะโจมตี (ตัวที่เสื่อมสภาพก็ได้ · Q4118 / Q4126 / Q20261) */
const DESIGNATE: Step = may('เลือกระบุสปิริตของคู่แข่ง 1 ตัวที่จะโจมตี', [{ do: 'chooseBlockers', direct: true, filter: { types: SPIRIT } }], { opponentHas: { types: SPIRIT } });
/** "ที่มี <คีย์เวิร์ด>" = มีที่เลเวลตอนนั้น (แบบ BS31) */
const has = (word: string): CardFilter => ({ textIncludes: [word], textAtLevel: true });
/** "ผู้พิทักษ์โล่…": ตัวนี้เองก็คงอยู่ได้ (Q4107 / Q4121 / Q4136 / Q4142 / Q4157 / Q4170) */
const guardian = (levels: number[]) => ({ kind: 'replaceDestroy' as const, levels, subject: { card: { types: SPIRIT, maxCost: 3 } }, state: 'exhausted' as const });
/** นำคอร์จากวอยด์ 1 เม็ด มาวางบนสปิริตของเรา */
const VOID_ALLY: Step = { do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT } };
/** สปิริตนี้ถือว่ามีเลเวลสูงขึ้น 1 เลเวล (ไม่บอกระยะเวลา = จนจบการต่อสู้) */
const LEVEL_UP: Step = { do: 'levelPlusThisTurn', target: 'self', amount: 1, untilBattleEnd: true };
/** สปิริตที่มีเอฟเฟกต์ "ไม่ถูกป้องกัน" */
const UNBLOCKABLE: CardFilter = { types: SPIRIT, unblockableEffect: true };
/** Holy Life (แบบ BS31) */
const holyLife = (levels: number[]) => ({ kind: 'trigger' as const, on: 'attackHitLife' as const, levels, steps: [{ do: 'gainLifeFromVoid', count: 1 } as Step] });

export const BS32_SCRIPTS: Record<string, CardScript> = {
  // ---------- แดง ----------
  ชิจิโนมุส: [],
  'ผู้พิทักษ์โล่เพลิง โคโรน่า ดราก้อน': [
    guardian(ALL3),
    // ตัวนี้เองก็ได้ +2000 (Q4108)
    { kind: 'staticBp', levels: L23, if: { ownAttackStep: true }, scope: { own: { types: SPIRIT, family: STAR_DRAGON } }, amount: 2000 },
  ],
  ฮัลพาร์โดนิกซ์: [{ kind: 'cannotBlock', levels: ALL2 }, onAttack(L2, [{ do: 'buffSelf', amount: 3000, untilBattleEnd: true }])],
  // ไม่บอกระยะเวลา = ในการต่อสู้นี้
  'ชินทาล-ซอร์': [onAttack(ALL3, [{ do: 'mustBlock', spiritsOnly: true }, rush('blue', [{ do: 'opponentMagicBanThisBattle', filter: { types: ['magic'], color: 'white' } }])])],
  'ควิกแซนด์ ดราก้อน': [onSummon(ALL2, [destroy({ types: SPIRIT, maxBp: 4000 })])],
  'ผู้ใช้ดาบเพลิงมาร ชูมาลด์': [
    { kind: 'bounceImmuneAllies', levels: ALL3, filter: { types: SPIRIT, color: 'red' }, if: { ownAttackStep: true }, fromTypes: ['magic'] },
    onAttack(L23, [destroy({ types: SPIRIT, maxBp: 6000 })], braved),
  ],
  'สเลฟ ไก-อสุรา': [
    // จ่ายคอสต์ด้วยคอร์บนตัวนี้ก็ไม่ได้ (Q4114) · ผลของคู่แข่งก็ถอดไม่ได้ (Q4113)
    { kind: 'coreRemovalImmune', levels: ALL3, filter: { nameIncludes: ['สเลฟ ไก-อสุรา'] } },
    // Ultimate-Evolution: ย้ายคอร์จากสปิริตของเรามาวางได้กี่เม็ดก็ได้ (กดใช้ทีละเม็ด) · มีคอร์ถูกวาง = ฟื้นสภาพ (Q4111)
    {
      kind: 'activated',
      levels: ALL3,
      timing: 'attackFlash',
      label: 'Ultimate-Evolution: นำคอร์จากสปิริตของเรา 1 เม็ดมาวางบนสปิริตนี้ แล้วฟื้นสภาพ',
      if: { alliesMatchAtLeast: { filter: { types: SPIRIT, minCores: 1, notSelf: true }, count: 1 } },
      steps: [{ do: 'allyCoreToSelf', count: 1 }, { do: 'refreshSelf' }],
    },
  ],
  'เนบิวลา ดราก้อน': [{ kind: 'bpDestroyBoost', levels: ALL2, amount: 1000 }],
  'ไดโนเสาร์ทำลายล้าง ไดโน-เบรกเกอร์': [
    onSummon(ALL3, [destroy({ types: SPIRIT, family: 'ยอดวีรบุรุษ' })]),
    [
      onAttack(ALL3, [DESIGNATE]),
      // Rush ตรวจตอนถูกป้องกัน · Heavy Shield: แดง ไม่โดน (Q4119)
      { kind: 'trigger', on: 'blocked', levels: ALL3, blocker: { types: SPIRIT }, steps: [rush('blue', [{ do: 'negateChosenThisTurn', filter: { types: SPIRIT, inBattle: true }, opponentOnly: true, untilBattleEnd: true }])] },
    ],
  ],
  // ---------- ม่วง ----------
  คีย์ลิซาร์ด: [],
  สม็อกเพ็กเกอร์: [{ kind: 'trigger', on: 'destroyed', levels: ALL2, steps: [draw()] }],
  'โบน-ท็อปส์': [onSummon(ALL2, [draw(), rush('red', [destroy(NEXUS)])])],
  'ผู้พิทักษ์โล่ความมืด นาแกน': [guardian(ALL3), onBlock(L23, [CORES_TO_ONE])],
  // มี Rush ที่เลเวลไหนก็ได้ (การ์ดในแทรชไม่มีเลเวล)
  'ผู้นำทางนรก ฟลาวโร': [onAttack(L23, [{ do: 'returnFromTrash', filter: { types: ['spirit'], textIncludes: ['Rush'] } }])],
  'ไนท์-เฮดเลส': [onAttack(L2, [destroy({ types: SPIRIT, hasBraves: true, state: 'exhausted' }), rush('red', [draw()])])],
  ไวโบน: [onAttack(ALL3, [CORE_OFF, rush('red', [DESIGNATE])])],
  'สิบปรมาจารย์ดาบ คอบราจา': [
    onSummon(ALL3, [{ do: 'returnFromTrash', filter: { types: ['brave'] } }]),
    onAttack(ALL3, [CORE_OFF]),
    // เอฟเฟกต์ของตัวนี้เองก็นับ (Q4128)
    { kind: 'trigger', on: 'oppDepleted', subject: { cause: { types: SPIRIT } }, levels: L23, if: { all: [braved, { selfExhausted: true }] }, ...OWN_ATTACK_STEP, steps: [{ do: 'refreshSelf' }] },
  ],
  // Charge ของตัวเองบวกกับเอฟเฟกต์ Lv2 ของตัวเองด้วย (Q4131)
  'อสรพิษติดปีก อนาคองเกอร์': [{ kind: 'coreRemovalBoost', levels: ALL2, amount: 1 }, onAttack(L2, [CORE_OFF])],
  // ---------- เขียว ----------
  โซมาริน: [],
  เค็นโกคิจิ: [{ kind: 'exhaustCountBoost', levels: L2, amount: 1 }],
  // Rush ทำงานเฉพาะตอนอัญเชิญด้วย Quick (Q4135)
  ยาโกะอิโซบานะ: [{ kind: 'quick', then: [rush('white', [bounce({ types: SPIRIT, maxBp: 3000 })])] }],
  'ผู้พิทักษ์โล่วายุ โทบิมารุ': [guardian(ALL2), onBattle(L2, [{ do: 'opponentExhaustsOwn', count: 1 }])],
  ชินจูเลียส: [
    onAttack(ALL3, [
      {
        do: 'chooseOne',
        options: [
          { label: 'นำคอร์จากวอยด์ 1 เม็ดมาวางที่รีเสิร์ฟของเรา', steps: [{ do: 'voidCore', to: 'reserve', count: 1 }] },
          { label: 'นำคอร์จากวอยด์ 1 เม็ดมาวางบนสปิริตของเรา', steps: [VOID_ALLY] },
        ],
      },
    ]),
  ],
  'เบียกโค-ฮายาโตะ': [onSummon(ALL2, [EXHAUST])],
  'ผู้ใช้ดาบมรกต วาโอโนะชิน': [
    { kind: 'trigger', on: 'oppDrew', levels: ALL3, if: { selfExhausted: true }, steps: [{ do: 'refreshSelf' }] },
    { kind: 'staticBp', levels: L23, if: { all: [braved, { attackStep: true }] }, scope: { own: { types: SPIRIT, inBattle: true } }, amount: 1000, perTargetCores: true },
  ],
  'ชิโนบิ-ชูฮิ': [
    onSummon(ALL2, [
      {
        do: 'chooseOne',
        options: [
          { label: 'เสื่อมสภาพสปิริตของคู่แข่ง 1 ตัว', if: { opponentHas: { types: SPIRIT, state: 'refresh' } }, steps: [EXHAUST] },
          { label: 'นำคอร์จากวอยด์ 1 เม็ดมาวางบนสปิริตของเรา', steps: [VOID_ALLY] },
        ],
      },
    ]),
    // ทำงานตอนจบการต่อสู้ = หลังเบิร์สที่เปิดระหว่างการต่อสู้ (Q4137)
    onBattle(L2, [{ do: 'atBattleEnd', steps: [may('นำสปิริตนี้กลับขึ้นมือ', [{ do: 'returnSelfToHand' }], { selfOnField: true })] }]),
  ],
  // สปิริต BP ไม่เกิน 3000 ทั้งหมด = ของเราด้วย
  'อมารันทัส ไพเพอร์': [onAttack(ALL2, [{ do: 'exhaustAllOpponent', filter: { types: SPIRIT, maxBp: 3000 }, bothSides: true }, rush('white', [bounce({ types: SPIRIT })])])],
  // ---------- ขาว ----------
  'จักรกลราชองครักษ์ โอธ-มี': [],
  แซทเทลแรต: [{ kind: 'noMill', levels: ALL2 }, heavy(L2, 'purple', 'blue')],
  'ผู้พิทักษ์โล่น้ำแข็ง โอชิน': [
    guardian(ALL2),
    // จั่ว 3 ทิ้ง 2 = ทิ้งอีก 3 ใบ (Q4143: นับใบที่เพิ่มเข้ามือ)
    { kind: 'trigger', on: 'oppHandIncreased', levels: ALL2, mainStepOnly: true, oppTurnOnly: true, steps: [{ do: 'opponentDiscards', count: 1, perHandIncrease: true }] },
  ],
  // BP0 ไม่ถูกทำลาย (Q4145)
  มิสไซลิส: [onBlock(ALL2, [{ do: 'buffSelf', amount: 3000, untilBattleEnd: true }, rush('yellow', [debuff(3000)])])],
  'ผู้ใช้ดาบน้ำแข็ง บริกิต': [
    // นับตัวนี้เองด้วย (Q4146)
    { kind: 'staticBp', levels: ALL3, scope: { self: true }, amount: 1000, perAllies: { types: SPIRIT } },
    onBlock(L23, [VOID_ALLY], braved),
  ],
  // เลือกระบุผู้โจมตีตอนป้องกัน = การโจมตีนั้นไม่ถูกยกเลิก (Q4148)
  'เนก้า-เคอร์เบรอส': [onBattle(ALL2, [bounce({ types: SPIRIT, minBp: 8000 }), rush('yellow', [{ do: 'disableChosenOpponent', filter: { types: SPIRIT } }])])],
  'เนก้า-เซเบอร์ไทเกอร์': [
    { kind: 'blockWhileExhausted', levels: ALL3 },
    // นับตัวนี้เองด้วย (Q4150)
    onBlock(L23, [{ do: 'buffSelf', amount: 2000, untilBattleEnd: true, per: { allies: { types: SPIRIT } } }, rush('yellow', [draw()])]),
  ],
  'เนก้า-สปริงเกอร์': [heavy(ALL3, 'purple', 'green', 'white', 'yellow')],
  'อัศวินเกราะหนัก กอล-แม็ค': [
    { kind: 'refreshCountBoost', levels: ALL2, amount: 1 },
    onAttack(L2, [may('เปิดการ์ดจากบนสุดเด็คเรา 4 ใบ', [{ do: 'revealCountThen', count: 4, filter: { types: ['spirit'], family: 'อาวุธ' }, steps: [bounce({ types: SPIRIT })] }], { deckAtLeast: 1 })]),
  ],
  // ---------- เหลือง ----------
  นางฟ้าสปีเอล: [{ kind: 'bpMinusBoost', levels: ALL2, amount: 1000 }],
  ยูมิพิด: [{ kind: 'bpMinusBoost', levels: ALL3, amount: 1000 }],
  'ผู้พิทักษ์โล่แสง อีดิธ': [guardian(ALL3), { kind: 'bpMinusBoost', levels: ALL3, amount: 1000 }],
  บานิแลป: [],
  นางฟ้าพรีมา: [
    {
      kind: 'activated',
      levels: ALL3,
      timing: 'attackFlash',
      label: 'ทิ้งการ์ดในมือเรา 1 ใบ: ในเทิร์นนี้ สปิริตคู่แข่ง 1 ตัว BP-1000',
      if: { all: [{ selfAttacking: true }, { handAtLeast: 1 }, { opponentHas: { types: SPIRIT } }] },
      steps: [{ do: 'discard', count: 1 }, debuff(1000)],
    },
    // เฉพาะตัวที่เพิ่งกลายเป็น BP0 ระหว่างที่เอฟเฟกต์นี้มีผล (Q4160)
    { kind: 'destroyOppAtZero', levels: L23, if: { attackStep: true } },
  ],
  // BP0 ไม่ถูกทำลาย (Q4162)
  'เจ้าหญิงนางฟ้า เอตัวล์': [{ kind: 'noMill', levels: ALL3 }, onAttack(ALL3, [debuff(2000)])],
  // ถูกทำลายพร้อมกันหลายตัว = จั่วใบเดียว (Q4164) · ตัวนี้เองก็นับ (Q4165) · สูญสลายไม่นับ (Q4163)
  'สัตว์ร้าย คิวกิ': [{ kind: 'trigger', on: 'allyDestroyed', subject: { types: SPIRIT, family: 'สัตว์มายา', byOpponent: true }, levels: ALL2, steps: [draw()] }],
  นักดาบเพนตัน: [
    { kind: 'replaceDestroy', levels: ALL3, subject: { self: true }, battle: true, ownToo: true, exhaustOwn: { types: SPIRIT, color: 'yellow', notSelf: true }, state: 'exhausted' },
    onBattle(L23, [debuff(3000)], braved),
  ],
  'จักรพรรดิมังกรมายา ซิลันต์': [
    // ป้องกันได้เฉพาะสปิริตคอสต์ 5/6 (อัลติเมทไม่ใช่สปิริต)
    onAttack(ALL2, [{ do: 'restrictBlockers', filter: { anyOf: [{ types: ['ultimate'] }, { costs: [5, 6] }] } }, rush('purple', [{ do: 'removeOpponentCores', count: 2, filter: { types: SPIRIT }, to: 'trash' }])]),
    holyLife(L2),
  ],
  // ---------- ฟ้า ----------
  แดรตฟิช: [],
  'ผู้พิทักษ์โล่สมุทร ไจลส์': [guardian(ALL2), onBattle(L2, [{ do: 'mill', count: 2 }])],
  'ทัตสึโนะ-ดราโก': [onAttack(ALL3, [LEVEL_UP])],
  คาโมโอเนะ: [onAttack(ALL2, [{ do: 'voidCore', to: 'ally', count: 1, filter: { types: ['nexus'] } }, rush('green', [VOID_ALLY])])],
  เดทัสแห่งตรีศูล: [onAttack(ALL3, [{ do: 'mill', count: 'level' }])],
  'ผู้ใช้ดาบคลื่นคลั่ง อาคาชิ': [
    onSummon(ALL2, [destroy({ types: SPIRIT, maxCost: 4 })]),
    // ตัวนี้เองโจมตีก็ทำงาน (Q4173)
    { kind: 'trigger', on: 'allyAttack', subject: { color: 'blue', types: SPIRIT }, levels: L2, if: braved, ...OWN_ATTACK_STEP, steps: [destroy({ types: SPIRIT, maxCost: 3 })] },
  ],
  'พระนอกรีต ซังโกะโจ': [
    {
      kind: 'activated',
      levels: ALL2,
      timing: 'attackFlash',
      label: 'ส่งคอร์บนฟิลด์เรา 1 เม็ดลงแทรช: ทำลายสปิริตที่มีเอฟเฟกต์ "ไม่ถูกป้องกัน" ของคู่แข่ง 1 ตัว',
      if: { opponentHas: UNBLOCKABLE },
      steps: [{ do: 'fieldCoreToTrash' }, destroy(UNBLOCKABLE)],
    },
  ],
  'สัตว์ทะเลต่างภพ ซีโพลิป': [onAttack(L23, [destroy({ types: SPIRIT, maxCost: 4 }), rush('green', [EXHAUST])])],
  'ขุนพลอัศวินศึก พาโทรคลอส': [
    { kind: 'millBoost', levels: ALL3, amount: 1 },
    onAttack(ALL3, [
      may(
        'เสื่อมสภาพสปิริตที่มี Charge ของเรา 1 ตัว: ฟื้นสภาพสปิริตนี้',
        [{ do: 'exhaustOwn', filter: { types: SPIRIT, state: 'refresh', excludeNames: ['ขุนพลอัศวินศึก พาโทรคลอส'], ...has('Charge') } }, { do: 'refreshSelf' }],
        { all: [{ selfExhausted: true }, { allyHas: { types: SPIRIT, state: 'refresh', excludeNames: ['ขุนพลอัศวินศึก พาโทรคลอส'], ...has('Charge') } }] },
      ),
    ]),
  ],
  // ---------- เบรฟ ----------
  'ทีล็อก-เคฟาเล': [bravedAttack([{ do: 'buffSelf', amount: 4000, untilBattleEnd: true }])],
  'ฮอตจูปิเตอร์ ดราก้อน': [
    // เลือกกี่ตัวก็ได้ รวม BP ไม่เกิน 5000 (Q20256 / Q20257)
    { kind: 'trigger', on: 'summon', levels: [1], steps: [{ do: 'opponentTotalBp', maxTotal: 5000, action: 'destroy' }] },
    bravedAttack([draw()]),
  ],
  สเนคเคิร์ส: [bravedAttack([CORE_OFF])],
  สกัลเพลน: [bravedAttack([CORES_TO_ONE, rush('red', [DESIGNATE])])],
  ซูซูคินเค: [
    bravedAttack([
      may('ส่งคอร์ในรีเสิร์ฟเรา 3 เม็ดลงแทรช: ฟื้นสภาพสปิริตนี้', [{ do: 'markOnce', key: 'bs20-susukinkei' }, { do: 'ownReserveToTrash', count: 3 }, { do: 'refreshSelf' }], {
        all: [{ usedFewerThan: { key: 'bs20-susukinkei', max: 1 } }, { selfExhausted: true }, { reserveAtLeast: 3, normalOnly: true }],
      }),
    ]),
  ],
  คาราคุริบัตตะ: [{ kind: 'trigger', on: 'endStep', granted: true, ownTurnOnly: true, levels: [], if: { selfExhausted: true }, steps: [{ do: 'refreshSelf' }] }],
  'จักรกลราชองครักษ์ เมสเซนเจอร์': [
    // คอสต์เท่ากัน = ไม่ได้ (Q20262)
    bravedAttack([
      when({ usedFewerThan: { key: 'bs20-messenger', max: 1 } }, [{ do: 'markOnce', key: 'bs20-messenger' }, { do: 'refreshChosenAlly', filter: { types: SPIRIT, costBelowSelf: true } }]),
    ]),
  ],
  // BP0 ไม่ถูกทำลาย (Q20264)
  คาตาพาซีล: [{ kind: 'trigger', on: 'summon', levels: [1], steps: [bounce({ types: SPIRIT }), rush('yellow', [debuff(3000)])] }],
  อาแวงเคิล: [bravedAttack([{ do: 'battleUnblockable', by: 'spirits', maxLevel: 1 }, rush('purple', [{ do: 'removeOpponentCores', count: 1, filter: { types: ['spirit', 'brave', 'ultimate', 'nexus'] }, to: 'reserve' }])])],
  // มี Charge ที่เลเวลไหนก็ได้ (ลาลาฟาเอลมีที่ Lv3 อัญเชิญที่ Lv1 ได้ · Q20267)
  แองเจิลเอ้ก: [{ kind: 'trigger', on: 'summon', levels: [1], steps: [{ do: 'summonFromHandFree', filter: { types: ['spirit'], color: 'yellow', textIncludes: ['Charge'] } }] }],
  'ไซโคล-อาร์มส์': [{ kind: 'replaceDestroy', granted: true, levels: [], subject: { self: true }, battle: true, ownToo: true, destroyOwn: { types: ['nexus'] }, state: 'exhausted' }],
  โคโนฮะกานิน: [bravedAttack([LEVEL_UP, rush('green', [VOID_ALLY])])],
  // ---------- เน็กซัส ----------
  โวลคานิกแคนยอน: [
    // ตัวที่ไม่ใช่ [มังกรดิน] ก็ได้ BP+ (Q22495)
    { kind: 'staticBp', levels: ALL2, if: { ownAttackStep: true }, scope: { own: { types: SPIRIT } }, amount: 1000, perAllies: { types: SPIRIT, family: EARTH_DRAGON } },
    { kind: 'trigger', on: 'allyWonBattle', subject: { color: 'red', types: SPIRIT }, levels: L2, ...OWN_ATTACK_STEP, steps: [{ do: 'refreshSubject' }] },
  ],
  มหาน้ำตกกัดกร่อน: [
    { kind: 'staticBp', levels: ALL2, scope: { own: { types: SPIRIT, color: 'purple' } }, amount: 1000 },
    // คู่แข่งเลือกเอง · คอร์เหลือ 0 = สูญสลาย (Q22497)
    { kind: 'trigger', on: 'oppAttack', subject: { types: SPIRIT, card: { maxBp: 6000 } }, levels: L2, ...OPP_ATTACK_STEP, steps: [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT }, to: 'trash', opponentChooses: true }] },
  ],
  เทือกเขาเมฆคิวมูโลนิมบัส: [
    { kind: 'trigger', on: 'allyWonBattle', subject: { color: 'green', types: SPIRIT }, levels: ALL2, ...OPP_ATTACK_STEP, steps: [{ do: 'refreshSubject' }] },
    { kind: 'trigger', on: 'oppExhausted', subject: { byOwnEffect: true, sourceTypes: ['spirit', 'brave'] }, levels: L2, ownTurnOnly: true, steps: [VOID_ALLY] },
  ],
  ทางเข้าสู่โลกกระจก: [
    // การ์ดในมือไม่ถูกทิ้ง (Q22499) · ไม่ได้กันการห้ามใช้เมจิค (Q22500: ลีฟ-ซีดราห้ามผู้เล่น ไม่ใช่การ์ดในมือ… แต่ทางการตอบว่า "ใช้ได้")
    { kind: 'handImmune', levels: ALL2 },
    { kind: 'trigger', on: 'oppAttack', subject: { types: SPIRIT }, levels: L2, ...OPP_ATTACK_STEP, steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT }, maxCostFrom: 'subject' }] },
  ],
  เนินเขาแสงส่อง: [
    // โจมตีครั้งเดียวไลฟ์ลดกี่เม็ดก็จั่วใบเดียว (Q22501)
    { kind: 'trigger', on: 'allyAttackHitLife', subject: { types: SPIRIT, family: DIVINE }, levels: ALL2, ...OWN_ATTACK_STEP, steps: [draw()] },
    // ถูกทำลายโดยคู่แข่ง = เทียบ BP หรือเอฟเฟกต์ (Q22502)
    { kind: 'replaceDestroy', levels: L2, subject: { card: { types: SPIRIT, textIncludes: ['Charge'], textAtLevel: true } }, battle: true, exhaustOwn: { types: ['nexus'], names: ['เนินเขาแสงส่อง'] }, payOnce: 'one', state: 'exhausted' },
  ],
  ปากมหึมาของเจ้าสมุทร: [
    { kind: 'attackBanAll', levels: ALL2, if: { attackStep: true }, filter: { types: SPIRIT, maxCost: 2 } },
    // จ่ายครั้งเดียว เอฟเฟกต์เมื่อโจมตีทำงานได้ทุกอัน (Q22503) · ไม่จ่าย = ไม่ทำงานเลย (Q22504)
    { kind: 'attackEffectTax', levels: L2 },
  ],
  // ---------- เมจิค ----------
  พาวเวอร์บูสต์: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        { do: 'buffChosen', amount: 3000, ally: true, filter: { types: SPIRIT } },
        // ไม่มีสปิริตที่เสื่อมสภาพ = ทำลายเน็กซัสไม่ได้ (Q25151)
        rush('blue', [
          may('ทำลายเน็กซัสของเรา 1 ใบ: ฟื้นสภาพสปิริตของเรา 1 ตัว', [{ do: 'destroyOwn', filter: { types: ['nexus'] }, then: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT } }] }], {
            all: [{ allyHas: { types: ['nexus'] } }, { allyHas: { types: SPIRIT, state: 'exhausted' } }],
          }),
        ]),
      ],
    },
  ],
  ไชนิ่งเฟลม: [{ kind: 'magic', timing: 'flash', steps: [destroy({ types: SPIRIT, maxBp: 10000 })] }],
  สไปรัลเวน: [
    // Rush ตรวจหลังสีหายแล้ว: มีแต่สปิริตแดงคอสต์ 4+ = ไม่ทำงาน (Q25155)
    { kind: 'magic', timing: 'main', steps: [{ do: 'colorlessAlliesThisTurn', filter: { types: SPIRIT, minCost: 4 } }, rush('red', [destroy(NEXUS)])] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 2000 }] },
  ],
  เดธอะคอมพานี: [
    // ถูกทำลายโดยคู่แข่ง = เทียบ BP หรือเอฟเฟกต์ (Q25158) · คอร์เหลือ 0 = สูญสลาย (Q25159)
    { kind: 'magic', timing: 'main', steps: [{ do: 'turnTrigger', on: 'allyDestroyed', byOpponent: true, steps: [{ do: 'removeOpponentCores', count: 2, filter: { types: SPIRIT }, to: 'reserve' }] }] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 3000 }] },
  ],
  วินด์เพรสเชอร์: [
    { kind: 'magic', timing: 'main', steps: [{ do: 'buffAllies', amount: 2000, filter: { types: SPIRIT, family: CLAW_BIRD } }] },
    { kind: 'magic', timing: 'flash', steps: [EXHAUST] },
  ],
  แอบซอร์บพาวเวอร์: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [{ do: 'pickAlly', filter: { types: SPIRIT }, prompt: 'เลือกสปิริตของเรา 1 ตัว: ในเทิร์นนี้ ชนะการเทียบ BP แล้วฟื้นสภาพ' }, { do: 'refreshOnWinChosenThisTurn' }, rush('white', [bounce({ types: SPIRIT })])],
    },
  ],
  // BP0 ไม่ถูกทำลาย (Q25163)
  ดาร์กเนสออร่า: [{ kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 3000, ally: true, filter: { types: SPIRIT } }, rush('yellow', [debuff(3000)])] }],
  // ตัวที่ฟื้นสภาพด้วยเอฟเฟกต์นี้ทั้งหมด (Charge เพิ่มจำนวนตัว)
  เพอร์เฟกต์รีแพร์: [{ kind: 'magic', timing: 'flash', steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT }, thenImmune: ['spirit', 'brave'] }] }],
  // เจ็มเป็น 0 แล้วเพิ่มด้วยเอฟเฟกต์อื่นก็ยัง 0 (Q25164)
  สตีลฮาร์ต: [{ kind: 'magic', timing: 'flash', notMain: true, steps: [{ do: 'symbolsZeroChosen', filter: { types: SPIRIT } }] }],
  // BP0 ไม่ถูกทำลาย (Q25166)
  ไลท์นิ่งแอทแท็ค: [{ kind: 'magic', timing: 'flash', steps: [debuff(3000), rush('purple', [destroy({ types: SPIRIT, maxBp: 5000, state: 'exhausted' })])] }],
  คอลล์ออฟดีพ: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        destroy(UNBLOCKABLE),
        rush('green', [
          {
            do: 'chooseOne',
            options: [
              { label: 'เสื่อมสภาพสปิริตของคู่แข่ง 1 ตัว', steps: [EXHAUST] },
              { label: 'เสื่อมสภาพสปิริตคอสต์ไม่เกิน 4 ของคู่แข่ง 2 ตัว', if: { opponentHas: { types: SPIRIT, maxCost: 4, state: 'refresh' } }, steps: [{ do: 'exhaustOpponent', count: 2, filter: { types: SPIRIT, maxCost: 4 } }] },
            ],
          },
        ]),
      ],
    },
  ],
  ฟินิชโบลว์: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [{ do: 'pickAlly', filter: { types: SPIRIT }, prompt: 'เลือกสปิริตของเรา 1 ตัว: ในการต่อสู้นี้ BP+3000' }, { do: 'buffChosen', amount: 3000, chosen: true, untilBattleEnd: true }, { do: 'winStepsChosenThisTurn', untilBattleEnd: true, steps: [{ do: 'mill', count: 7 }] }],
    },
  ],
  // ---------- X ----------
  'จักรพรรดิมังกรล้างสังหาร ดิเอนด์ ดราโกนิส': [
    // ตัวที่ทำลายด้วยเอฟเฟกต์ Lv3 ของตัวเองก็วางบนตัวนี้ (Q4181)
    { kind: 'destroyedCoresToSelf', levels: ALL4 },
    { kind: 'trigger', on: 'allyBlocked', subject: { types: SPIRIT, other: true, card: { excludeNames: ['จักรพรรดิมังกรล้างสังหาร ดิเอนด์ ดราโกนิส'] } }, blocker: { types: SPIRIT }, levels: [2, 3, 4], if: { selfExhausted: true }, ...OWN_ATTACK_STEP, steps: [{ do: 'refreshSelf' }] },
    {
      kind: 'activated',
      levels: [3, 4],
      timing: 'attackFlash',
      label: 'ทำลายสปิริตของเรา 1 ตัว: ฟื้นสภาพสปิริตนี้',
      maxPerTurn: 3,
      if: { all: [{ selfAttacking: true }, { allyHas: { types: SPIRIT } }] },
      steps: [{ do: 'destroyOwn', filter: { types: SPIRIT }, then: [{ do: 'refreshSelf' }] }],
    },
  ],
  'ราชาซากศพทมิฬ บัลท์อันเดอร์ส': [
    // Rush = แบบ True-Rage (สปิริต/อัลติเมทต้องป้องกัน · Q4184)
    onAttack(ALL3, [destroy({ types: SPIRIT, maxCost: 7, state: 'exhausted' }), rush('red', [{ do: 'mustBlock' }])]),
    // ไม่ดูหน้าการ์ด = สุ่มทิ้ง (Q4185)
    { kind: 'trigger', on: 'destroyed', levels: L23, steps: [{ do: 'opponentRandomDiscard', count: 1 }, when({ discardedByThisMatch: { types: ['spirit'] } }, [{ do: 'staySelfFromWaiting', voidCores: 0 }])] },
  ],
  'เทพนักรบวิหค ชิชิกุย': [
    // ตัวนี้เองโจมตีก็ทำงาน (Q4186)
    { kind: 'trigger', on: 'allyAttack', subject: { families: [CLAW_BIRD], types: SPIRIT }, levels: ALL3, ...OWN_ATTACK_STEP, steps: [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT }, maxBpFrom: 'subject' }] },
    // นับตัวนี้เองด้วย (Q4187)
    { kind: 'staticBp', levels: L23, if: { ownAttackStep: true }, scope: { own: { types: SPIRIT, color: 'green' } }, amount: 1000, perAllies: { types: SPIRIT, family: CLAW_BIRD } },
    // ตัวนี้เองก็ฟื้นสภาพ (Q4188)
    { kind: 'trigger', on: 'endStep', ownTurnOnly: true, levels: [3], steps: [{ do: 'refreshAllAllies', filter: { types: SPIRIT, family: CLAW_BIRD } }] },
  ],
  'จิ้งจอกสวรรค์ทมิฬ เนก้า-ไนน์เทล': [
    // มีในมือกี่ใบก็อัญเชิญได้ทุกใบ (Q4191)
    {
      kind: 'trigger',
      on: 'allyDestroyed',
      zone: 'hand',
      subject: { byOpponent: true, card: { types: SPIRIT, color: 'white', minCost: 6 } },
      levels: [],
      steps: [{ do: 'chooseOne', options: [{ label: 'อัญเชิญการ์ดสปิริตนี้จากมือไม่จ่ายคอสต์', steps: [{ do: 'summonThisFree' }] }, { label: 'ไม่อัญเชิญ', steps: [] }] }],
    },
    // BP รวมไม่เกิน BP ของตัวนี้ (Q4192 / Q4193) · เจ็มเขียวและเหลืองมีทั้งคู่ = ทำงานทั้งคู่ (Q4190)
    onBattle(L23, [{ do: 'opponentTotalBp', maxTotal: 0, maxFrom: 'selfBp', action: 'bounce' }, { do: 'battleRushWhile', color: 'green', effect: 'noBurst' }, { do: 'battleRushWhile', color: 'yellow', effect: 'unblockable', by: 'spirits' }]),
  ],
  'อัครเทวดา ลาลาฟาเอล': [
    // ตัวนี้เองโจมตีก็ทำงาน (Q4197) · BP0 ไม่ถูกทำลาย (Q4198)
    { kind: 'trigger', on: 'allyAttack', subject: { families: [DIVINE], types: SPIRIT }, levels: ALL3, ...OWN_ATTACK_STEP, steps: [debuff(3000)] },
    // เฉพาะตัวที่กลายเป็น BP0 ระหว่างที่ตัวนี้โจมตี (Q4199)
    { kind: 'destroyOppAtZero', levels: L23, if: { selfAttacking: true }, toDeckTop: true },
    { kind: 'bpMinusBoost', levels: [3], amount: 1000 },
  ],
  'มังกรพฤกษาสรรพสิ่ง ลีฟ-ซีดรา': [
    // เบิร์สที่เป็นการ์ดเมจิคก็สั่งใช้ได้ถ้าสีตรง (Q4203)
    { kind: 'burstMagicBan', levels: ALL3, mode: 'gemColor', burstOnly: true },
    // Rush ตรวจตอนชนะการเทียบ BP (Q4205)
    onAttack(L23, [
      { do: 'opponentMagicBanThisBattle', filter: { types: ['magic'] } },
      { do: 'onBattleWin', steps: [when({ battleDestroyedOnly: { types: SPIRIT } }, [rush('green', [{ do: 'opponentLifeToReserve', count: 2 }])])] },
    ]),
  ],
};

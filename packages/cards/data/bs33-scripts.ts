/**
 * สคริปต์เอฟเฟกต์ของชุด BS33 (การ์ดพิมพ์ BS21 · ภาค Sword Eyes 剣刃編 第3弾 【光と闇の邂逅】 · "ชุด: BS33")
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i
 *
 * คำของชุดนี้ (เหมือน BS31 / BS32): 連鎖 = Rush · 強化 = Charge · 激突 = Rage · 重装甲 = Heavy Shield · 呪撃 = Curse · 暴風 = Windstorm · 不死 = Immortality
 * Rush สองสี ("เจ็ม A/B"): แต่ละสีตรวจแยกกัน มีทั้งคู่ = ทำงานทั้งคู่ (Q4211 ฯลฯ)
 * "ทำลายเฉพาะสปิริตของคู่แข่งจากการต่อสู้เทียบ BP" + Rush = ตรวจเจ็มตอนชนะ ไม่ใช่ตอนโจมตี (Q4214 / Q4223)
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';

const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const NEXUS: CardFilter = { types: ['nexus'] };
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const L2 = [2];
const L23 = [2, 3];
/** 星魂 */
const STAR_SOUL = 'วิญญาณดวงดาว';
/** 爪鳥 */
const CLAW_BIRD = 'กรงเล็บวิหค';
/** 天霊 */
const DIVINE = 'วิญญาณเทพ';
/** 想獣 */
const PHANTASM = 'สัตว์มายา';
/** 怪虫 */
const PARASITE = 'ปรสิต';
/** 異合 */
const CHIMERA = 'ร่างประกอบ';
/** 妖蛇 */
const SNAKE = 'ภูตอสรพิษ';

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
const bravedBlock = (steps: Step[]) => ({ kind: 'trigger' as const, on: 'block' as const, granted: true as const, levels: [] as number[], steps });
const OWN_ATTACK_STEP = { ownTurnOnly: true as const, attackStepOnly: true as const };
const OPP_ATTACK_STEP = { oppTurnOnly: true as const, attackStepOnly: true as const };
const bounce = (filter: CardFilter): Step => ({ do: 'bounceOpponent', filter });
type ShieldColor = 'red' | 'purple' | 'green' | 'white' | 'yellow' | 'blue';
const HEAVY_TYPES = ['spirit', 'brave', 'nexus', 'magic'] as ('spirit' | 'brave' | 'nexus' | 'magic')[];
/** Heavy Shield: ไม่รับผลเอฟเฟกต์สปิริต/เบรฟ/เน็กซัส/เมจิคสีที่ระบุของคู่แข่ง */
const heavy = (levels: number[], ...colors: ShieldColor[]) => ({ kind: 'effectImmune' as const, levels, scope: 'self' as const, colors, types: HEAVY_TYPES });
/** ในเทิร์นนี้ สปิริตคู่แข่ง 1 ตัว BP-N */
const debuff = (amount: number): Step => ({ do: 'debuffChosenOpponent', amount, filter: { types: SPIRIT } });
/** เสื่อมสภาพสปิริตของคู่แข่ง 1 ตัว */
const EXHAUST: Step = { do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } };
/** ส่งคอร์บนสปิริตคู่แข่ง 1 เม็ด ไปที่รีเสิร์ฟคู่แข่ง (เหลือ 0 = สูญสลาย) */
const CORE_OFF: Step = { do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT }, to: 'reserve' };
/** ส่งคอร์บนฟิลด์คู่แข่ง 1 เม็ด ไปที่รีเสิร์ฟคู่แข่ง (สปิริต/เน็กซัส) */
const FIELD_CORE_OFF: Step = { do: 'removeOpponentCores', count: 1, filter: { types: ['spirit', 'brave', 'ultimate', 'nexus'] }, to: 'reserve' };
/** เลือกระบุสปิริตคู่แข่ง 1 ตัวที่จะโจมตี (ตัวที่เสื่อมสภาพก็ได้ · Q4221) */
const DESIGNATE: Step = may('เลือกระบุสปิริตของคู่แข่ง 1 ตัวที่จะโจมตี', [{ do: 'chooseBlockers', direct: true, filter: { types: SPIRIT } }], { opponentHas: { types: SPIRIT } });
/** "ที่มี <คีย์เวิร์ด>" = มีที่เลเวลตอนนั้น (แบบ BS31) */
const has = (word: string): CardFilter => ({ textIncludes: [word], textAtLevel: true });
const VOID_ALLY: Step = { do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT } };
const GAIN_LIFE: Step = { do: 'gainLifeFromVoid', count: 1 };
const OPP_LIFE: Step = { do: 'opponentLifeToReserve', count: 1 };
/** "เมื่อทำลายเฉพาะสปิริตของคู่แข่งจากการต่อสู้เทียบ BP, …" (ในการต่อสู้นี้) */
const onWin = (steps: Step[]): Step => ({ do: 'onBattleWin', steps: [when({ battleDestroyedOnly: { types: SPIRIT } }, steps)] });
/** Holy Life */
const holyLife = (levels: number[]) => ({ kind: 'trigger' as const, on: 'attackHitLife' as const, levels, steps: [GAIN_LIFE] });
/** Curse: เมื่อจบการต่อสู้ ทำลายสปิริตคู่แข่งที่ป้องกันอยู่ตอนตัดสินผล 1 ตัว */
const CURSE_STEPS: Step[] = [{ do: 'atBattleEnd', steps: [{ do: 'curseResolve' }] }];
/** Rush เจ็มฟ้าของแซมเบอร์-คอง / ควากะ-ลาบนา: ผลเดียวกับ Assault แต่ไม่ใช่ Assault (นับครั้งแยกกัน · Q4261 / Q4263 / Q4303) */
const READY_NEXUS: Condition = { allyHas: { types: ['nexus'], state: 'refresh' } };
const assaultLike = (key: string): Step =>
  may('เสื่อมสภาพเน็กซัสเรา 1 ใบ: ฟื้นสภาพสปิริตนี้', [{ do: 'markOnce', key }, { do: 'exhaustOwn', filter: { types: ['nexus'], state: 'refresh' } }, { do: 'refreshSelf' }], {
    all: [{ usedFewerThan: { key, max: 1 } }, { selfExhausted: true }, READY_NEXUS],
  });
/** เบรฟ: ระหว่างอยู่ในสถานะสปิริต ได้รับเจ็มเพิ่ม 1 เม็ด (ความสามารถที่ไม่ใช่ granted = มีผลเฉพาะตอนเป็นสปิริต) */
const spiritSymbol = (color: Gem) => ({ kind: 'extraSymbol' as const, levels: [1], color, count: 1 });
const FLASH_3000 = { kind: 'magic' as const, timing: 'flash' as const, steps: [{ do: 'buffChosen', amount: 3000 } as Step] };

export const BS33_SCRIPTS: Record<string, CardScript> = {
  // ---------- แดง ----------
  // สองใบพร้อมกัน = จั่วใบเดียว (Q4207) · ครั้งถัดไปในเทิร์นเดียวกันจั่วได้อีก (Q4208) · สูญสลายไม่นับ (Q4206)
  ยามะบักกะ: [{ kind: 'trigger', on: 'allyDestroyed', subject: { types: SPIRIT, color: 'green', byOpponent: true }, levels: L2, attackStepOnly: true, noStack: true, steps: [draw()] }],
  วูล์ฟดราก้อน: [{ kind: 'bpDestroyBoost', levels: ALL2, amount: 1000 }],
  คอมโบเพลต้า: [
    onAttack(ALL3, [
      { do: 'buffSelf', amount: 3000, untilBattleEnd: true },
      rush('purple', [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT, maxCost: 2 }, to: 'reserve' }]),
      { do: 'onBattleWin', steps: [when({ battleDestroyedOnly: { types: SPIRIT } }, [rush('yellow', [GAIN_LIFE])])] },
    ]),
  ],
  'ฮาร์บิก-ไวเวิร์น': [
    { kind: 'bpDestroyBoost', levels: ALL2, amount: 1000 },
    // เบรฟที่อัญเชิญเป็นสปิริตไม่นับ (Q4217) · สองใบก็จั่วใบเดียว (Q4216: attachScripts นับรวมชื่อให้)
    { kind: 'trigger', on: 'allySummoned', subject: { types: ['spirit'], minCost: 5 }, levels: L2, ownTurnOnly: true, mainStepOnly: true, oncePerTurn: true, steps: [draw()] },
  ],
  'เบลด-เทราส': [],
  'ผู้ใช้ดาบแขนยาว แอสคีน่า': [
    onAttack(ALL2, [draw()]),
    { kind: 'trigger', on: 'allyAttack', subject: { types: SPIRIT, family: 'เจ้าสมิง', other: true }, levels: L2, if: braved, ...OWN_ATTACK_STEP, steps: [draw()] },
  ],
  'มังกรหลากสี พีค็อก-ไวเวิร์น': [
    // นับตัวนี้เองด้วย (Q4218)
    onAttack(ALL2, [{ ...destroy({ types: SPIRIT, maxBp: 3000 }), per: { allies: { types: SPIRIT, family: STAR_SOUL } } } as Step]),
    { kind: 'familyAlso', levels: L2, if: { ownAttackStep: true }, family: STAR_SOUL, allies: { types: SPIRIT, ...has('Charge') } },
  ],
  การ์โนทอรัส: [onAttack(ALL3, [{ do: 'mustBlock', spiritsOnly: true }])],
  'มังกรกระบองศึก เมซโนซอรัส': [
    onAttack(ALL3, [DESIGNATE, { do: 'onBattleWin', steps: [when({ battleDestroyedOnly: { types: SPIRIT } }, [rush('yellow', [GAIN_LIFE])])] }]),
    // ตัวนี้เองก็ได้ +3000 (Q4224)
    { kind: 'staticBp', levels: L23, if: { ownAttackStep: true }, scope: { own: { types: SPIRIT, colorsAny: ['red', 'yellow'] } }, amount: 3000 },
  ],
  // ---------- ม่วง ----------
  มาร์ชบิล: [],
  จังโกเฮบิ: [{ kind: 'trigger', on: 'attack', levels: L23, steps: CURSE_STEPS }],
  'โบน-บอร์': [{ kind: 'trigger', on: 'allySummoned', subject: { types: ['spirit'], color: 'blue' }, levels: L2, ownTurnOnly: true, mainStepOnly: true, oncePerTurn: true, steps: [draw()] }],
  'จอมโจรแบท-บันนี่เกิร์ล': [
    // ห้ามผู้เล่น (Heavy Shield กันไม่ได้ Q4229) · ไลฟ์จากวอยด์ก็ไม่ได้ (Q4228)
    { kind: 'voidGainLock', levels: ALL3, if: { mainStep: true } },
    { kind: 'trashCoreLock', levels: L23, if: { attackStep: true } },
  ],
  'อสรพิษแจ้งมรณะ บูมสเนค': [
    // เฉพาะคอสต์ 3 พอดี (Q4231) · จั่วเฉพาะตัวที่คอร์เหลือ 0 เม็ด (Q4232)
    onSummon(ALL3, [{ do: 'coresOffEveryOpponent', filter: { types: SPIRIT, cost: 3 } }, { do: 'draw', count: 1, per: { depletedByThis: { types: SPIRIT, maxCores: 0 } } }]),
    {
      kind: 'trigger',
      on: 'ownAttackStepStart',
      levels: L23,
      steps: [may('เสื่อมสภาพสปิริตนี้: ในเทิร์นนี้ สปิริตของเรา 1 ตัวถือว่าไร้สี', [{ do: 'exhaustSelf' }, { do: 'pickAlly', filter: { types: SPIRIT }, prompt: 'เลือกสปิริตของเรา 1 ตัว: ในเทิร์นนี้ถือว่าไร้สี' }, { do: 'colorlessAlliesThisTurn', filter: { types: SPIRIT }, chosen: true }], { not: { selfExhausted: true } })],
    },
  ],
  'ผู้ใช้ดาบมรณะ ดูราโบน': [
    onSummon(ALL3, [draw()]),
    onAttack(L23, [destroy({ types: SPIRIT, state: 'exhausted' }), rush('white', [bounce({ types: SPIRIT, maxCost: 5 })]), { do: 'battleRushWhile', color: 'yellow', effect: 'unblockable', by: 'spirits', maxLevel: 2 }], braved),
  ],
  // ตัวนี้เองโจมตีก็ทำงาน (Q4238)
  'เดธ-ไฮดรา': [{ kind: 'trigger', on: 'allyAttack', subject: { types: SPIRIT, family: STAR_SOUL }, levels: ALL3, ...OWN_ATTACK_STEP, steps: [CORE_OFF] }],
  // ถูกทำลายพร้อมกันหลายตัว = จั่วใบเดียว (Q4241)
  'ผู้ลาดตระเวนนรก วัลฟาเรด': [{ kind: 'trigger', on: 'allyDestroyed', subject: { types: SPIRIT, byOpponent: true, card: has('Curse') }, levels: ALL2, attackStepOnly: true, steps: [draw()] }],
  'มาร์ควิสสมิงซาก โบน-คุสโร': [
    { kind: 'trigger', on: 'allyDestroyed', zone: 'trash', attackStepOnly: true, levels: [], subject: { card: { types: SPIRIT, costs: [3, 4] } }, steps: [{ do: 'summonFromTrash', filter: { names: ['มาร์ควิสสมิงซาก โบน-คุสโร'] } }] },
    onSummon(ALL3, [FIELD_CORE_OFF, rush('white', [bounce({ types: SPIRIT })])]),
  ],
  // ---------- เขียว ----------
  'ควิก-มอสกี้': [{ kind: 'quick' }],
  ฮาริโมกุริ: [],
  // ตัวนี้เองโจมตีก็ทำงาน (Q4246)
  'ดาวกระเรียน อัลนาอีร์': [{ kind: 'trigger', on: 'allyAttack', subject: { types: SPIRIT, family: STAR_SOUL }, levels: ALL2, ...OWN_ATTACK_STEP, steps: [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT, maxBp: 4000 } }] }],
  'แมลงน้ำ เก็นกราส': [onAttack(L2, [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT, noBraves: true } }, rush('red', [draw()])])],
  แมนดราโฮรา: [{ kind: 'trigger', on: 'allyAttack', subject: { types: SPIRIT, family: PHANTASM }, levels: L2, ...OWN_ATTACK_STEP, steps: [{ do: 'voidCore', to: 'subject', count: 1 }] }],
  // Windstorm: 2
  คุโรทาเนะฮอว์ก: [{ kind: 'trigger', on: 'blocked', levels: ALL3, steps: [{ do: 'opponentExhaustsOwn', count: 2 }] }],
  'วิหคพฤกษาใหญ่ โซเท็ตสึเนีย-คอนดอร์': [
    { kind: 'coreFloor', levels: ALL2, filter: { types: SPIRIT, family: CLAW_BIRD }, min: 'lv1' },
    { kind: 'trigger', on: 'oppExhausted', subject: { byOwnEffect: true, sourceTypes: ['magic'] }, levels: L2, attackStepOnly: true, if: { selfExhausted: true }, steps: [{ do: 'refreshSelf' }] },
  ],
  'แมลงชาด เบนิคามิคิรัน': [{ kind: 'trigger', on: 'allySummoned', subject: { card: { types: SPIRIT, textIncludes: ['Quick'] } }, levels: L2, attackStepOnly: true, if: { selfExhausted: true }, steps: [{ do: 'refreshSelf' }] }],
  'สิบปรมาจารย์ดาบ โกฮงคาคุ': [onAttack(ALL3, [onWin([{ do: 'refreshChosenAlly', filter: { types: SPIRIT, family: PARASITE }, count: 2 }])]), onAttack(L23, [{ do: 'exhaustOpponent', count: 2, filter: { types: SPIRIT } }], braved)],
  // ---------- ขาว ----------
  'พราวด์-ฟัลคอน': [{ kind: 'refreshCountBoost', levels: [3], amount: 1 }],
  ลิเธียคิริน: [heavy(ALL2, 'red', 'green'), { kind: 'effectImmune', levels: L2, scope: { own: { types: SPIRIT, color: 'purple', ...has('Rush') } }, colors: ['red', 'green'], types: HEAVY_TYPES }],
  'เทพีสีชาด มัคฮา': [{ kind: 'blockWhileExhausted', levels: ALL3 }, heavy(L23, 'red', 'purple')],
  'จักรกลเทพ เกโบลก์': [{ kind: 'refreshCountBoost', levels: L2, amount: 1 }],
  // ฟื้นสภาพตัวนี้เองก็ได้ (Q4254)
  'จักรกลสุนัขล่าเนื้อ แอสเทริโอ-เวเนราหมายเลข 9': [{ kind: 'trigger', on: 'oppAttack', subject: { types: SPIRIT }, levels: ALL3, ...OPP_ATTACK_STEP, steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, family: STAR_SOUL } }] }],
  'จักรกลราชองครักษ์ เจเนชีลด์': [{ kind: 'refreshCountBoost', levels: ALL3, amount: 1 }, onBlock(L23, [onWin([bounce({ types: SPIRIT })])])],
  'เทพจักรกลเนตรสวรรค์ ดีอารีน': [
    { kind: 'trigger', on: 'allyBlock', subject: { types: SPIRIT, color: 'white' }, levels: ALL3, ...OPP_ATTACK_STEP, steps: [{ do: 'buffSubject', amount: 3000, untilBattleEnd: true }] },
    // ลำดับการโจมตีคู่แข่งเลือกเอง (Q4257) · ตัวนี้ออกจากสนาม = ไม่ต้องโจมตีแล้ว (Q4258)
    { kind: 'oppMustAttack', levels: [3], filter: { types: SPIRIT, noBraves: true } },
  ],
  'เนก้า-แคงการู': [onBlock(ALL2, [{ do: 'buffSelf', amount: 5000, untilBattleEnd: true }])],
  'สิบปรมาจารย์ดาบ แซมเบอร์-คอง': [
    onAttack(L23, [bounce(NEXUS), rush('green', [EXHAUST]), rush('blue', [assaultLike('bs21-zanber')])]),
    // ไลฟ์เพิ่มของซีคฟรีดกับไลฟ์ลดนี้เกิดพร้อมกัน (Q4262)
    { kind: 'trigger', on: 'allyWonBattle', subject: { braved: true }, levels: [3], if: braved, ...OPP_ATTACK_STEP, steps: [OPP_LIFE] },
  ],
  // ---------- เหลือง ----------
  คาเมะเมลอนปัง: [{ kind: 'trigger', on: 'destroyed', levels: ALL2, steps: [draw()] }],
  โวเดียนอย: [],
  นางฟ้าริเซล: [
    { kind: 'cannotAttack', levels: ALL2 },
    { kind: 'bpMinusBoost', levels: ALL2, amount: 1000 },
    // ตัวนี้เองก็ได้ +2000 (Q4265)
    { kind: 'staticBp', levels: L2, if: { attackStep: true }, scope: { own: { types: SPIRIT, family: DIVINE } }, amount: 2000 },
  ],
  กาโตเบลปัส: [holyLife(ALL3)],
  'แอดเพนตัน & ชาร์ล': [
    // ครั้งแรกของเทิร์นเท่านั้น (Q4269) · Lv0 ไม่ใช่ BP0 (Q4268)
    { kind: 'trigger', on: 'oppFirstBpZero', levels: ALL3, steps: [draw()] },
    { kind: 'opponentNoRefresh', levels: L23, filter: { types: SPIRIT }, anyRefresh: true, if: { all: [{ oppTurn: true }, { attackStep: true }] } },
  ],
  'สิบปรมาจารย์ดาบ นรสิงห์': [
    onAttack(ALL3, [{ do: 'battleUnblockable', by: 'spirits', maxLevel: 1 }]),
    onAttack(L23, [{ do: 'returnFromTrash', filter: { types: ['spirit'], cost: 2 } }, rush('green', [EXHAUST])], braved),
  ],
  'ดาร์ก-ไอเบอริกซ์': [onAttack(L23, [{ do: 'battleUnblockable', by: 'spirits', maxLevel: 2 }, rush('green', [EXHAUST])])],
  'สัตว์ร้าย โทโคสึ': [onBlock(ALL2, [{ do: 'returnFromTrash', filter: { types: ['magic'], color: 'yellow' } }, rush('green', [{ do: 'voidCore', to: 'self', count: 1 }]), rush('white', [bounce({ types: SPIRIT, maxBp: 4000 })])])],
  'นางฟ้าแห่งความงาม คัฟโอเปีย': [
    onAttack(ALL3, [debuff(3000)]),
    // ตัวนี้เองโจมตีก็ไม่ถูกป้องกันโดยตัว BP0 (Q4275)
    { kind: 'unblockableByCost', levels: L23, if: { ownAttackStep: true }, attacker: { types: SPIRIT, family: STAR_SOUL }, blockerMaxBp: 0 },
  ],
  // ---------- ฟ้า ----------
  ยานะคุราเก: [{ kind: 'attackBanAll', levels: ALL2, if: { all: [{ oppTurn: true }, { attackStep: true }] }, filter: { types: SPIRIT, cost: 0 } }],
  // ตัวนี้เองโจมตีก็ทำงาน (Q4276)
  'ยักษ์จอมพลัง อดอลฟัส': [{ kind: 'trigger', on: 'allyAttack', subject: { types: SPIRIT, family: 'วิญญาณนักรบ' }, levels: ALL2, ...OWN_ATTACK_STEP, steps: [{ do: 'buffSubject', amount: 2000, untilBattleEnd: true }, { do: 'mill', count: 1 }] }],
  ริวกูอุชิ: [onBattle(ALL3, [{ do: 'battleOppNoRefresh' }, rush('purple', [CORE_OFF])])],
  'ประติมากรแห่งท้องทะเล นโปเลโอ': [],
  'เกล-โกรอส': [onSummon(ALL2, [destroy({ types: SPIRIT, cost: 3 }), rush('red', [destroy(NEXUS)]), rush('purple', [draw()])])],
  // เป็นสีฟ้าและแดง · เจ็ม 1 เม็ดลดคอสต์ได้สีเดียว (Q4281 / Q4282)
  'ดาร์ก-สควาโล': [
    [
      { kind: 'colorAlso', levels: L2, color: 'red' },
      { kind: 'symbolAlsoColor', levels: L2, color: 'red' },
    ],
  ],
  'สิบปรมาจารย์ดาบ บูลด์-ไซนอส': [
    // ทำงานตอนประกาศสั่งใช้เบิร์ส (Q4286)
    {
      kind: 'trigger',
      on: 'oppBurstUse',
      levels: ALL3,
      attackStepOnly: true,
      steps: [may('ทำลายสปิริตเผ่า [ร่างประกอบ] ของเรา 1 ตัว: การสั่งใช้เบิร์สนั้นไร้ผลและถูกทิ้ง', [{ do: 'destroyOwn', filter: { types: SPIRIT, family: CHIMERA }, then: [{ do: 'negateSubjectBurst' }] }], { allyHas: { types: SPIRIT, family: CHIMERA } })],
    },
    onBattle(L23, [{ do: 'buffSelf', amount: 2000, untilBattleEnd: true, per: { allies: { types: SPIRIT, family: CHIMERA } } }], braved),
  ],
  'ผู้กลืนดารา ยาชิกานิด': [
    onSummon(ALL2, [destroy({ types: SPIRIT, family: DIVINE }), rush('purple', [destroy({ types: SPIRIT, family: STAR_SOUL })])]),
    // ยังนับเป็นสปิริตที่ "มี Charge" (Q4289)
    { kind: 'oppChargeOff', levels: L2 },
  ],
  'ยักษ์วีรบุรุษ เฮราคลัส': [
    // จั่ว 3 ทิ้ง 2 = ทิ้งเด็ค 3 ใบ (Q4290)
    { kind: 'trigger', on: 'oppHandIncreased', levels: ALL3, steps: [{ do: 'mill', count: 1, per: { handIncrease: true } }] },
    // ตัวนี้เองก็นับ (Q4291)
    { kind: 'trigger', on: 'allyAttackHitLife', subject: { types: SPIRIT, family: STAR_SOUL }, levels: L23, ...OWN_ATTACK_STEP, steps: [{ do: 'mill', count: 'subjectCost' }] },
  ],
  // ---------- เบรฟ ----------
  'กอลนิก-อีเกิล': [{ kind: 'trigger', on: 'summon', levels: [1], steps: [destroy(NEXUS)] }, bravedAttack([{ do: 'buffSelf', amount: 5000, untilBattleEnd: true }])],
  เทราโนสโตน: [{ kind: 'trigger', on: 'summon', levels: [1], steps: [destroy({ types: SPIRIT, maxBp: 3000 }, { count: 2 })] }],
  'อัศวินสมิงนรก ซิทรี': [{ kind: 'trigger', on: 'destroyed', granted: true, levels: [], steps: [{ do: 'exhaustOpponent', count: 2, filter: { types: SPIRIT } }] }],
  // ทิ้งกี่ใบก็ครั้งเดียว (Q20281)
  การ์กอยลัส: [{ kind: 'trigger', on: 'oppDeckMilled', granted: true, levels: [], subject: { self: true }, if: { selfAttacking: true }, steps: [FIELD_CORE_OFF] }],
  // สถานะสปิริต = มีเจ็มเขียว โจมตีลดไลฟ์ได้ (Q20284)
  คาราคุริเพลิแกน: [spiritSymbol('green'), bravedAttack([{ do: 'refreshOnBattleWin' }])],
  // ลดไลฟ์กี่เม็ดก็คอร์เดียว (Q20288) · ไลฟ์ลดด้วยเอฟเฟกต์ไม่นับ (Q20289)
  'พืชกินแมลง โดรเซร่า': [{ kind: 'trigger', on: 'attackHitLife', granted: true, levels: [], steps: [{ do: 'voidCore', to: 'self', count: 1 }] }],
  'จักรกลดาวเทียม ไพโอเนียร์-V': [bravedBlock([{ do: 'buffSelf', amount: 3000, untilBattleEnd: true }])],
  'สมิงหน้าไม้ ครอส-บองโก': [bravedBlock([{ do: 'voidCore', to: 'self', count: 1 }, when({ selfHasSymbol: 'purple' }, [FIELD_CORE_OFF])])],
  // ถูกทำลายโดยคู่แข่ง = เทียบ BP หรือเอฟเฟกต์ (Q20293)
  กุรุมิแพนด้า: [{ kind: 'trigger', on: 'destroyedByOpponent', granted: true, levels: [], steps: [GAIN_LIFE] }],
  // Holy Life ซ้อนกับของผู้รวมร่างได้ (Q20297)
  บุริกิไทเกอร์: [spiritSymbol('yellow'), { kind: 'trigger', on: 'attackHitLife', granted: true, levels: [], steps: [GAIN_LIFE] }],
  'ไดฟ์-อาร์มส์': [spiritSymbol('blue'), bravedAttack([{ do: 'returnFromTrash', filter: { types: ['nexus'] } }])],
  'มังกรทะเลลึก ลาบริส': [{ kind: 'trigger', on: 'summon', levels: [1], steps: [{ do: 'returnAllFromTrash', filter: { types: ['nexus'], colorsAny: ['white', 'blue'] } }] }],
  // ---------- เน็กซัส ----------
  วิหารถ้ำหินอพอลโลเนีย: [
    // ถูกทำลายโดยเอฟเฟกต์ทุกแบบของคู่แข่ง (Q22508)
    { kind: 'trigger', on: 'destroyedByOpponent', levels: ALL2, steps: [destroy({ types: SPIRIT, maxBp: 10000 })] },
    { kind: 'trigger', on: 'allyAttack', subject: { types: SPIRIT, card: { anyOf: [has('Charge'), has('Rush')] } }, levels: L2, ...OWN_ATTACK_STEP, steps: [destroy({ types: SPIRIT, maxBp: 1000 })] },
  ],
  ถ้ำโลงศพมืดมิด: [
    // Curse แบบ "เมื่อป้องกัน": ทำลายผู้โจมตีที่โจมตีอยู่ตอนตัดสินผล
    { kind: 'trigger', on: 'allyBlock', subject: { types: SPIRIT, card: has('Curse') }, levels: ALL2, ...OPP_ATTACK_STEP, steps: [{ do: 'atBattleEnd', steps: [{ do: 'curseResolve', attacker: true }] }] },
    // หลายตัวพร้อมกัน = จั่วใบเดียว (Q22509)
    { kind: 'trigger', on: 'oppDepleted', levels: L2, attackStepOnly: true, oncePerBatch: true, steps: [draw()] },
  ],
  มหาพฤกษาเลือดมังกร: [
    { kind: 'staticBp', levels: ALL2, if: { attackStep: true }, scope: { own: { types: SPIRIT, inBattle: true } }, amount: 2000 },
    // สองใบ = ครั้งเดียว (Q22512) · ครั้งถัดไปในเทิร์นเดียวกันได้อีก (Q22513)
    { kind: 'trigger', on: 'allyWonBattle', subject: { types: SPIRIT, family: PARASITE }, levels: L2, noStack: true, ...OWN_ATTACK_STEP, steps: [OPP_LIFE] },
  ],
  นครเรือบรรทุกฟีอานา: [
    { kind: 'staticBp', levels: ALL2, if: { all: [{ oppTurn: true }, { attackStep: true }] }, scope: { own: { types: SPIRIT, color: 'white' } }, amount: 3000 },
    { kind: 'trigger', on: 'allyWonBattle', subject: { types: SPIRIT, family: 'อาวุธ' }, levels: L2, noStack: true, ...OPP_ATTACK_STEP, steps: [OPP_LIFE] },
  ],
  อาศรมสี่เมฆา: [
    // สองใบก็ใช้ได้ครั้งเดียว (Q22518)
    {
      kind: 'trigger',
      on: 'startStep',
      levels: ALL2,
      oncePerTurn: true,
      steps: [
        may('ทิ้งการ์ดสปิริตเผ่า [สัตว์มายา]/[วิญญาณดวงดาว] ในมือ 1 ใบ: คอร์วอยด์ 1 เม็ดไปรีเสิร์ฟ', [{ do: 'discard', count: 1, filter: { types: ['spirit'], families: [PHANTASM, STAR_SOUL] } }, { do: 'voidCore', to: 'reserve', count: 1 }], {
          handHas: { types: ['spirit'], families: [PHANTASM, STAR_SOUL] },
        }),
      ],
    },
    // เจ็มเหลือง 3 เม็ดตอนอัญเชิญการ์ดสปิริตคอสต์ 7+ (Q22519)
    { kind: 'summonSymbol', levels: L2, if: { ownMainStep: true }, filter: { types: ['spirit'], minCost: 7 }, color: 'yellow', count: 2 },
  ],
  ทะเลป่าปะการัง: [
    { kind: 'trigger', on: 'allyAttack', subject: { types: SPIRIT, color: 'blue', card: has('Rush') }, levels: ALL2, ...OWN_ATTACK_STEP, steps: [may('จั่วการ์ด 1 ใบ แล้วทิ้งการ์ดในมือ 1 ใบ', [draw(), { do: 'discard', count: 1 }], { deckAtLeast: 1 })] },
    // ไลฟ์ที่ลดด้วยเอฟเฟกต์นี้เปิดเบิร์ส "หลังจากเราเสียไลฟ์" ไม่ได้ (Q22522)
    { kind: 'trigger', on: 'ownAttackStepStart', levels: L2, steps: [may('ส่งคอร์จากไลฟ์เรา 1 เม็ดไปรีเสิร์ฟ: ในเทิร์นนี้ ผู้เล่นทุกคนสั่งใช้เบิร์สไม่ได้', [{ do: 'opponentNoBurstThisTurn', both: true }, { do: 'ownLifeToReserve', count: 1 }], { lifeAtLeast: 1 })] },
  ],
  // ---------- เมจิค ----------
  เบิร์นนิ่งฟอร์ซ: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        destroy({ types: SPIRIT, maxBp: 4000 }),
        // จ่ายคอสต์ตามปกติ (Q25175) · อัญเชิญตัวเจ็มเหลืองด้วยท่อนม่วงแล้วท่อนเหลืองทำงานได้ (Q25177)
        rush('purple', [{ do: 'summonFromTrash', filter: { types: ['spirit'], cost: 7 }, noTriggers: true }]),
        rush('yellow', [{ do: 'restrictBlockers', filter: { anyOf: [{ types: ['ultimate'] }, { maxCost: 5 }] } }]),
      ],
    },
  ],
  โวลคานิกเบรก: [{ kind: 'magic', timing: 'main', steps: [{ do: 'destroyAllOpponent', filter: { types: ['nexus'] } }, { do: 'draw', count: 1, per: { destroyedByThis: true } }] }, FLASH_3000],
  เดดลี่เฮกซ์: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        // คู่แข่งไม่มีสปิริต = ทำลายของเราไม่ได้ (Q25180) · ท่อนบนทำไม่ได้ Rush ก็ยังทำงาน (Q25181)
        when({ opponentHas: { types: SPIRIT } }, [{ do: 'destroyOwn', filter: { types: SPIRIT }, then: [{ do: 'opponentDestroysOwn', filter: { types: SPIRIT } }] }]),
        rush('white', [bounce({ types: SPIRIT })]),
        rush('yellow', [{ do: 'levelOneChosenThisTurn', filter: { types: SPIRIT } }]),
      ],
    },
  ],
  // เหลือไม่ถึง Lv1 = สูญสลาย (Q25184)
  โซลสไลด์: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        { do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT, minCores: 2 }, to: 'reserve', untilOne: true },
        { do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT, minCores: 2 }, to: 'reserve', untilOne: true },
      ],
    },
  ],
  // ระหว่างรวมร่าง ผลกลับขึ้นมือไม่ทำงาน (Q25186)
  เวโลติคัลวินด์: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        { do: 'pickAlly', filter: { types: SPIRIT, family: CLAW_BIRD, noBraves: true }, prompt: 'เลือกสปิริตเผ่า [กรงเล็บวิหค] ของเราที่ไม่ได้รวมร่าง 1 ตัว: ในเทิร์นนี้ BP+5000' },
        { do: 'buffChosen', amount: 5000, chosen: true },
        { do: 'turnTrigger', on: 'allyDestroyed', byOpponent: true, chosen: true, filter: { noBraves: true }, steps: [{ do: 'subjectToHand' }] },
      ],
    },
  ],
  ไบน์ดิ้งเว็บ: [{ kind: 'magic', timing: 'flash', steps: [{ do: 'opponentExhaustsOwn', count: 2 }, rush('red', [destroy(NEXUS)]), rush('blue', [{ do: 'returnFromTrash', filter: { types: ['nexus'] } }])] }],
  อีเทอร์นัลดีเฟนส์: [{ kind: 'magic', timing: 'flash', steps: [{ do: 'blockExhaustedThisTurn', filter: { types: SPIRIT } }] }],
  ไวท์เอาต์: [
    {
      kind: 'magic',
      timing: 'main',
      steps: [{ do: 'bounceAllOpponent', filter: { types: ['nexus'] } }, rush('green', [EXHAUST]), rush('blue', [{ do: 'opponentNoBurstThisTurn', on: 'afterLifeLost' }])],
    },
    FLASH_3000,
  ],
  เซอร์ไพรส์สแลป: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        // ตัวที่ฟื้นสภาพตอนโจมตีก็ทำลายได้ (Q25194)
        destroy({ types: SPIRIT, attacking: true, state: 'refresh' }),
        rush('green', [{ do: 'exhaustOpponent', count: 2, filter: { types: SPIRIT, cost: 3 } }]),
        // เฉพาะการโจมตี เอฟเฟกต์ของตัวนั้นยังลดไลฟ์ได้ (Q25195)
        rush('white', [{ do: 'noLifeDamageChosen', count: 1, filter: { types: SPIRIT } }]),
      ],
    },
  ],
  ไลฟ์ดรีม: [
    {
      kind: 'magic',
      timing: 'main',
      steps: [
        {
          do: 'turnTrigger',
          on: 'allyAttack',
          filter: { types: SPIRIT, color: 'yellow' },
          steps: [may('นำคอร์ไลฟ์เรา 1 เม็ดมาวางบนสปิริตนี้: สปิริตนี้ไม่ถูกป้องกัน', [{ do: 'ownLifeToSelf', count: 1 }, { do: 'battleUnblockable' }], { lifeAtLeast: 1 })],
        },
      ],
    },
    // BP0 ไม่ถูกทำลาย (Q25197)
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: -2000 }] },
  ],
  // ไม่มีเน็กซัส = คอสต์ 0 (Q25199)
  แซฟไฟร์อีโรด: [{ kind: 'magic', timing: 'flash', steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxCost: 0 }, costPlusPer: { per: { allies: { types: ['nexus'] } }, amount: 1 } }] }],
  เรจิ้งซี: [
    {
      kind: 'magic',
      timing: 'main',
      steps: [{ do: 'pickAlly', filter: { types: SPIRIT }, prompt: 'เลือกสปิริตของเรา 1 ตัว: ในเทิร์นนี้ถือว่าเป็น Lv สูงสุด' }, { do: 'maxLevelThisTurn', target: 'chosen' }, rush('red', [draw()]), rush('purple', [draw()])],
    },
    FLASH_3000,
  ],
  // ---------- X ----------
  'จักรพรรดิมังกรเจิดจรัส ไชนิ่ง-ดราก้อน-อาร์ค': [
    // ตัวนี้เองได้เมื่อมี Charge (Lv3 · Q4294) · Charge สองอันก็ได้เพิ่มเม็ดเดียว (Q4296)
    { kind: 'extraSymbol', levels: ALL3, if: { ownAttackStep: true }, allies: { types: SPIRIT, color: 'red', ...has('Charge') }, color: 'red', count: 1 },
    // Charge ของตัวเองบวกด้วย (Q4293)
    onAttack(L23, [destroy({ types: SPIRIT, maxBp: 10000 })]),
    { kind: 'bpDestroyBoost', levels: [3], amount: 1000 },
  ],
  'ราชามังกรสองเศียร ไบ-จาโอ': [
    // ตัวนี้เองก็ได้รับ Curse (Q4298)
    // ให้คีย์เวิร์ด Curse (ตัวกรอง "ที่มี Curse" เห็น) + ผลของ Curse สำหรับตัวที่ไม่มีเอง (ตัวที่มีอยู่แล้วไม่ทำงานซ้ำ)
    [
      { kind: 'grantText', levels: ALL3, filter: { types: SPIRIT, family: SNAKE }, text: 'Curse' },
      // ตัวที่มี Curse ของตัวเองอยู่แล้วไม่ทำงานซ้ำ (จังโกเฮบิ / แอสเคลสเนค มีตั้งแต่ Lv2 = Lv1 ได้จากไบ-จาโอ)
      { kind: 'trigger', on: 'allyAttack', subject: { types: SPIRIT, family: SNAKE, card: { anyOf: [{ excludeNames: ['จังโกเฮบิ', 'รูนมาสเตอร์นาคา', 'แอสเคลสเนค'] }, { names: ['จังโกเฮบิ', 'แอสเคลสเนค'], maxLevel: 1 }] } }, levels: ALL3, steps: CURSE_STEPS },
    ],
    { kind: 'replaceDestroy', levels: ALL3, subject: { self: true }, battle: true, ownToo: true, toHand: true, afterDestroy: true, ask: true },
    // ตัวนี้เองก็เลือกระบุได้ (Q4299)
    {
      kind: 'trigger',
      on: 'allyAttack',
      subject: { types: SPIRIT, card: has('Curse') },
      levels: L23,
      ...OWN_ATTACK_STEP,
      steps: [may('เลือกระบุสปิริตที่เสื่อมสภาพของคู่แข่ง 1 ตัวที่จะโจมตี', [{ do: 'chooseBlockers', direct: true, filter: { types: SPIRIT, state: 'exhausted' } }], { opponentHas: { types: SPIRIT, state: 'exhausted' } })],
    },
  ],
  'เทพพฤกษาทมิฬ ควากะ-ลาบนา': [{ kind: 'quick' }, onAttack(L23, [{ do: 'battleNoBurst' }, rush('red', [draw()]), rush('blue', [assaultLike('bs21-kuwaga')])])],
  'เทพจักรกลหอกแสง คูเกล-ฮอร์น': [
    // ตัวนี้เองได้เมื่อมี Charge (Lv2 ขึ้นไป · Q4307)
    { kind: 'effectImmune', levels: ALL3, scope: { own: { types: SPIRIT, ...has('Charge') } }, types: ['spirit'] },
    { kind: 'refreshCountBoost', levels: L23, amount: 1 },
    // คอร์ลดจน Lv ลงก็ยังทำงาน (Q4308)
    { kind: 'trigger', on: 'oppMagicUse', levels: [3], oppTurnOnly: true, steps: [may('ส่งคอร์บนสปิริตนี้ 2 เม็ดลงแทรช: เอฟเฟกต์ของเมจิคนั้นไร้ผล', [{ do: 'selfCoresToTrash', count: 2 }, { do: 'negateSubjectMagic' }], { selfCoresAtLeast: 2 })] },
  ],
  'เทพสมิงแผ่นดิน บีฮีมอธ': [
    { kind: 'oppLevelOne', levels: ALL3, if: { ownAttackStep: true } },
    [
      { kind: 'unblockableByCost', levels: L23, attacker: { names: ['เทพสมิงแผ่นดิน บีฮีมอธ'] }, blockerCores: 1 },
      onAttack(L23, [rush('green', [{ do: 'exhaustAllOpponent', filter: { types: SPIRIT, maxCost: 4 } }])]),
    ],
  ],
  'เทพทะเลต่างภพ ดิสต์-ลักเซียน': [
    onAttack(ALL3, [destroy({ types: SPIRIT, maxCost: 5 }), rush('red', [destroy({ types: SPIRIT, ...has('Charge') })]), rush('purple', [destroy({ types: SPIRIT, hasBraves: true, state: 'exhausted' })])]),
    // เบรฟที่รวมร่างกับตัวคอสต์ไม่ถึง 7 ถูกแยกออก (Q4315)
    { kind: 'oppBraveMinCost', levels: L23, cost: 7 },
  ],
};

/**
 * สคริปต์เอฟเฟกต์ของชุด BS35 (การ์ดพิมพ์ BS23 · ภาค Sword Eyes 剣刃編 第5弾 【剣刃神話】 · "ชุด: BS35")
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i
 *
 * คำของชุดนี้ (เหมือน BS31–BS34): 連鎖 = Rush · 強化 = Charge · 抜刀 = Draw Blade · 分身 = Bunshin · 聖命 = Holy Life · 神速 = Quick
 * 「スピリット状態のブレイヴ」 = "เบรฟที่อยู่ในสถานะสปิริต" (ตัวกรอง types ['brave'] = เบรฟที่อยู่เดี่ยวบนสนาม)
 * Draw Blade [เมื่อสปิริตนี้โจมตี] = ทำเมื่อทำลายเฉพาะสปิริตคู่แข่งจากการเทียบ BP (onBattleWin)
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';

const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const L2 = [2];
const L3 = [3];
const L23 = [2, 3];
/** 剣使 */
const SWORDSMAN = 'จอมดาบ';
/** 剣刃 */
const SWORD = 'ดาบกระบี่';
/** 地竜 */
const EARTH_DRAGON = 'มังกรดิน';
/** 爪鳥 */
const CLAW_BIRD = 'กรงเล็บวิหค';
/** 異合 */
const CHIMERA = 'ร่างประกอบ';
/** 無魔 */
const UNDEAD = 'ผีอมตะ';
const CLONE = 'ร่างแยก';
const CARDINAL = 'ดาบสุริยัน คาร์ดินัล-ซัน';
const SHRINE = 'ศาลเจ้าเวหาแห่งการตักเตือน';
const TIMBER = 'ทิมเบอร์ทอล';
/** ชื่อที่มี 「チャール」 (ไม่รวม เซ็นโงคุฮิเมะ ชาร์ล ซึ่งเป็นคนละคำในภาษาญี่ปุ่น) */
const CHARL = ['เทวดานักผจญภัย ชาร์ล', 'แอดเพนตัน & ชาร์ล'];

const NO = { label: 'ไม่ใช้', steps: [] as Step[] };
const braved: Condition = { selfBraved: true };
const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', options: [{ label, steps, ...(cond ? { if: cond } : {}) }, NO] });
const when = (cond: Condition, steps: Step[]): Step => ({ do: 'when', if: cond, steps });
type Gem = 'green' | 'white' | 'red' | 'purple' | 'yellow' | 'blue';
const rush = (color: Gem, steps: Step[]): Step => when({ rush: { color, count: 1 } }, steps);
const destroy = (filter: CardFilter, extra: { count?: number } = {}): Step => ({ do: 'destroyChosenOpponent', filter, ...extra });
const draw = (count = 1): Step => ({ do: 'draw', count });
const onAttack = (levels: number[], steps: Step[], cond?: Condition) => ({ kind: 'trigger' as const, on: 'attack' as const, levels, steps, ...(cond ? { if: cond } : {}) });
const onBlock = (levels: number[], steps: Step[], cond?: Condition) => ({ kind: 'trigger' as const, on: 'block' as const, levels, steps, ...(cond ? { if: cond } : {}) });
const onBattle = (levels: number[], steps: Step[], cond?: Condition) => ({ kind: 'trigger' as const, on: ['attack', 'block'] as ('attack' | 'block')[], levels, steps, ...(cond ? { if: cond } : {}) });
const onSummon = (levels: number[], steps: Step[]) => ({ kind: 'trigger' as const, on: 'summon' as const, levels, steps });
const onDestroyed = (levels: number[], steps: Step[]) => ({ kind: 'trigger' as const, on: 'destroyed' as const, levels, steps });
const bravedAttack = (steps: Step[]) => ({ kind: 'trigger' as const, on: 'attack' as const, granted: true as const, levels: [] as number[], steps });
const OWN_ATTACK_STEP = { ownTurnOnly: true as const, attackStepOnly: true as const };
const OPP_ATTACK_STEP = { oppTurnOnly: true as const, attackStepOnly: true as const };
const OWN_MAIN = { ownTurnOnly: true as const, mainStepOnly: true as const };
const bounce = (filter: CardFilter): Step => ({ do: 'bounceOpponent', filter });
const debuff = (amount: number, count = 1, extra: Record<string, unknown> = {}): Step => ({ do: 'debuffChosenOpponent', amount, count, filter: { types: SPIRIT }, ...extra }) as Step;
const EXHAUST: Step = { do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } };
const OPP_EXHAUSTS_2: Step = { do: 'opponentExhaustsOwn', count: 2 };
const CORE_OFF: Step = { do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT }, to: 'reserve' };
const FIELD_CORE_OFF: Step = { do: 'removeOpponentCores', count: 1, filter: { types: ['spirit', 'brave', 'ultimate', 'nexus'] }, to: 'reserve' };
const has = (word: string): CardFilter => ({ textIncludes: [word], textAtLevel: true });
const VOID_ALLY: Step = { do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT } };
const VOID_SELF: Step = { do: 'voidCore', to: 'self', count: 1 };
const GAIN_LIFE: Step = { do: 'gainLifeFromVoid', count: 1 };
const OPP_LIFE: Step = { do: 'opponentLifeToReserve', count: 1 };
const EXHAUSTED_SPIRIT: CardFilter = { types: SPIRIT, state: 'exhausted' };
const BRAVED_SPIRIT: CardFilter = { types: SPIRIT, hasBraves: true };
/** เบรฟของเราที่อยู่ในสถานะสปิริต */
const SPIRIT_FORM_BRAVE: CardFilter = { types: ['brave'] };
const FLASH = (amount: number) => ({ kind: 'magic' as const, timing: 'flash' as const, steps: [{ do: 'buffChosen', amount } as Step] });
const chargeBp = (levels: number[]) => ({ kind: 'bpDestroyBoost' as const, levels, amount: 1000 });
const chargeCore = (levels: number[]) => ({ kind: 'coreRemovalBoost' as const, levels, amount: 1 });
const onWin = (steps: Step[]): Step => ({ do: 'onBattleWin', steps: [when({ battleDestroyedOnly: { types: SPIRIT } }, steps)] });
/** Draw Blade: อัญเชิญการ์ดเบรฟเผ่า [ดาบกระบี่] ในมือที่รวมร่างกับการ์ดนี้ได้ 1 ใบ ไม่จ่ายคอสต์ แล้วรวมร่างกับการ์ดนี้ */
const DRAW_BLADE: Step = { do: 'braveFromHandOnto', filter: { types: ['brave'], family: SWORD }, host: {}, ontoSelf: true };
const drawBladeSummon = (levels: number[]) => onSummon(levels, [DRAW_BLADE]);
const drawBladeAttack = (levels: number[]) => onAttack(levels, [onWin([DRAW_BLADE])]);
/** "เมื่อจะอัญเชิญ…, สามารถเสื่อมสภาพสปิริตนี้ เพื่อคอสต์ -2" (แต่ละตัวใช้ได้ = ลดซ้อนกัน Q4460 / Q4470 / Q4534) */
const exhaustMinus2 = (levels: number[], filter: CardFilter) => ({ kind: 'exhaustPaysCost' as const, levels, filter, amount: 2 });
const bunshin = (max: number): Step => ({ do: 'bunshin', max });
const ANY_BUNSHIN: Step = { do: 'activateAllyBunshin' } as Step;
/** ดูเบิร์สคู่แข่ง 1 ใบ */
const peek = (filter: CardFilter, extra: Record<string, unknown> = {}): Step => ({ do: 'peekOpponentBurst', filter, ...extra }) as Step;
/** สปิริตของเราไม่เกิน 3 ตัว (เบรฟในสถานะสปิริตนับด้วย Q20353) */
const AT_MOST_3: Condition = { not: { alliesMatchAtLeast: { count: 4, filter: { types: SPIRIT } } } };
const DRAW_BLADE_CARD: CardFilter = { types: ['spirit'], textIncludes: ['Draw Blade'] };
/** เบรฟ: อัญเชิญการ์ดสปิริตที่มี Draw Blade ในมือ ไม่จ่ายคอสต์ (เอฟเฟกต์เมื่อถูกอัญเชิญไม่ทำงาน) */
const SUMMON_DRAW_BLADE = onSummon([1], [when(AT_MOST_3, [{ do: 'summonFromHandFree', filter: DRAW_BLADE_CARD, noTriggers: true }])]);

export const BS35_SCRIPTS: Record<string, CardScript> = {
  // ---------- แดง ----------
  'มังกรดาบพัด ไดเมทรอน': [onDestroyed(ALL2, [destroy({ types: SPIRIT, maxBp: 4000 }), rush('green', [EXHAUST])])],
  'จอมดาบไดโนเสาร์ ดราโกเร็กซ์': [
    drawBladeAttack(ALL3),
    // ตัวนี้เองโจมตีก็ทำงาน (Q4455)
    { kind: 'trigger', on: 'allyAttack', subject: { types: SPIRIT, anyOf: [{ family: SWORDSMAN }, { family: EARTH_DRAGON }] }, levels: L23, if: braved, ...OWN_ATTACK_STEP, steps: [draw()] },
  ],
  // เลือกการ์ดตอนเอฟเฟกต์ทำงาน (Q4458) · คอสต์ = จำนวนไลฟ์ แล้วยังลดคอสต์ได้ (Q4457)
  'ไชนิ่ง-เบรดรา': [onSummon(ALL3, [{ do: 'chosenHandCostLifeThisTurn', filter: { types: ['spirit'], nameIncludes: ['ไชนิ่ง-ดราก้อน'] } } as Step]), chargeBp(ALL3)],
  'โซเอ็น-ดรากูน': [exhaustMinus2(ALL3, { types: ['spirit'], family: 'มังกรล้างสังหาร', minCost: 9 }), onAttack(ALL3, [{ do: 'onBattleBlocked', steps: [draw()] }])],
  'จอมดาบดาวตก ชูตติ้งสตาร์': [
    // ในแทรชหลายใบ = กลับขึ้นมือทุกใบ (Q4462)
    { kind: 'trigger', on: 'allySummoned', zone: 'trash', subject: { types: ['spirit'], nameIncludes: ['ไชนิ่ง-ดราก้อน'] }, levels: [], steps: [{ do: 'selfFromTrashToHand' }] },
    drawBladeSummon(ALL3),
    onBattle(L23, [destroy({ types: SPIRIT, maxBp: 4000 })], braved),
  ],
  'การ์เดียน-ดราก้อน': [onBattle(ALL3, [destroy({ types: SPIRIT, maxBp: 3000 }), { do: 'ifDestroyed', filter: {}, steps: [when({ all: [{ oppTurn: true }, { attackStep: true }] }, [{ do: 'refreshSelf' }])] }])],
  // Lv2 ขึ้นไปมี Charge สองอัน (Q4464)
  'ซิลเวอร์-เวิร์ม': [chargeBp(ALL3), chargeBp(L23)],
  'มังกรเนบิวลา แอนโดรเมดา-ดราก้อน': [
    // Charge ของตัวเองนับด้วย: ทำลาย BP ไม่เกิน 7000 แล้วจั่วอย่างน้อย 1 (Q4466)
    onSummon(ALL3, [may('ทำลายสปิริต BP ไม่เกิน 6000 ของคู่แข่ง 1 ตัว: จั่วการ์ดต่อจำนวนสปิริตที่มี Charge ของเรา', [destroy({ types: SPIRIT, maxBp: 6000 }), { do: 'draw', count: 1, per: { allies: { types: SPIRIT, ...has('Charge') } } }], { all: [{ opponentHas: { types: SPIRIT } }, { deckAtLeast: 1 }] })]),
    chargeBp(ALL3),
    { kind: 'oppBraveBpZero', levels: L23, if: { not: { oppTurn: true } } },
  ],
  // ทั้งสองบรรทัดทำงานได้พร้อมกัน (Q4468)
  คอเคซัสไทรเซรา: [
    { kind: 'trigger', on: 'allyAttack', subject: { types: SPIRIT, family: 'ปรสิต' }, levels: ALL3, ...OWN_ATTACK_STEP, steps: [destroy({ types: SPIRIT, maxBp: 5000 })] },
    { kind: 'trigger', on: 'allyAttack', subject: { types: SPIRIT, family: EARTH_DRAGON }, levels: L23, ...OWN_ATTACK_STEP, steps: [{ do: 'voidCore', to: 'subject', count: 1 }] },
  ],
  // ---------- ม่วง ----------
  วิงไวน์เดอร์: [exhaustMinus2(ALL2, { types: ['spirit'], nameIncludes: ['อัลเดอุส'] })],
  อเมธิสเนค: [onSummon(ALL2, [draw()]), chargeCore(L2)],
  'อัศวินหมาป่า ลูเกอร์': [onSummon(ALL2, [draw(), rush('white', [bounce({ types: SPIRIT, maxCost: 4 })])])],
  'จอมดาบงูขาว อัลบินาคา': [
    // เบรฟสีม่วงรวมร่างได้ไม่สนเงื่อนไข แต่ยังได้ใบเดียว (Q4474 / Q4475)
    { kind: 'braveIgnoreCondition', levels: ALL2, filter: { names: ['จอมดาบงูขาว อัลบินาคา'] }, brave: { color: 'purple' } },
    onBattle(L2, [CORE_OFF]),
    // ทำลายเบรฟ = จ่ายแล้วเท่าคอสต์เบรฟ ที่เหลือจ่ายตามปกติ (Q4477 / Q4478)
    { kind: 'exhaustPaysCost', levels: L2, filter: { types: ['spirit'], nameIncludes: ['อัลเดอุส'] }, amount: 0, destroyBrave: true },
  ],
  // อัญเชิญจากแทรชจ่ายคอสต์ตามปกติ (Q4480) · เอฟเฟกต์เมื่อถูกอัญเชิญทำงาน (Q4481) · Rush ตรวจหลังอัญเชิญ (Q4482)
  'โบน-เซรัส': [onDestroyed(L23, [{ do: 'summonFromTrash', filter: { types: ['spirit'], family: SWORDSMAN } }, rush('red', [draw()])])],
  'มังกรอัศวินขาว ไวท์-เพนดราก้อน': [chargeCore(ALL3)],
  'จอมดาบยมทูต ดาร์กเนส-แมร์': [
    drawBladeSummon(ALL3),
    // เฉพาะคอสต์ 0/3 (Q4485)
    onAttack(ALL3, [{ do: 'summonFromTrashFree', filter: { types: ['spirit'], color: 'purple', costs: [0, 3] } }]),
    onAttack(L23, [{ do: 'destroyOpponentBrave' }], braved),
  ],
  'แชโดว์-อัลเดอุส': [onSummon(ALL3, [destroy(EXHAUSTED_SPIRIT), { do: 'ifDestroyed', filter: {}, steps: [draw()] }])],
  'จักรพรรดิมังกรกระดูกชั่วร้าย โบน-ไททาน็อกซ์': [
    // ตัวนี้เองชนะก็ทำงาน (Q4488) · การ์ดใต้สปิริตถูกทิ้งเมื่อออกจากสนาม
    { kind: 'trigger', on: 'allyWonBattle', subject: { types: SPIRIT, anyOf: [{ family: UNDEAD }, { family: EARTH_DRAGON }] }, levels: ALL3, attackStepOnly: true, steps: [{ do: 'deckTopToUnder' } as Step] },
    // ครั้งละใบเดียว (Q4491) · คอร์ไปวอยด์ หมด = สูญสลาย (Q4492)
    onAttack(L3, [may('ทิ้งการ์ดใต้สปิริตนี้ 1 ใบ: คู่แข่งส่งคอร์บนสปิริตตนเอง 1 เม็ดไปวอยด์', [{ do: 'underDiscard', then: [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT }, to: 'void', opponentChooses: true }] }], { all: [{ selfUnderAtLeast: 1 }, { opponentHas: { types: SPIRIT } }] })]),
  ],
  // ---------- เขียว ----------
  'นินจาวารี กามอน': [
    // ตัวนี้เองได้ด้วย (Q4494)
    { kind: 'staticBp', levels: ALL3, if: { ownAttackStep: true }, scope: { own: { types: SPIRIT, family: CLAW_BIRD } }, amount: 1000, perAllies: { family: CLONE } },
    { kind: 'trigger', on: 'allyBunshin', levels: L23, oncePerTurn: true, steps: [{ do: 'voidCore', to: 'subject', count: 1 }] },
  ],
  // Rush ทำงานเฉพาะตอนอัญเชิญด้วย Quick (Q4498 / Q4499)
  โยโรอิบัตตะ: [{ kind: 'quick', then: [rush('white', [bounce({ types: SPIRIT, maxCost: 4 })]), rush('blue', [{ do: 'buffSelf', amount: 3000 }])] }],
  มุฉะทานุกิ: [onDestroyed(ALL2, [VOID_SELF, rush('red', [destroy({ types: SPIRIT, maxBp: 4000 })]), rush('white', [bounce({ types: ['nexus'] })])])],
  'นินจาอัคคี ฮาชิบิโร': [
    onSummon(ALL3, [bunshin(1)]),
    // Bunshin ของตัวนี้เองก็ได้ (Q4504)
    { kind: 'trigger', on: 'allySummoned', subject: { types: ['brave'], family: SWORD }, levels: L23, ...OWN_MAIN, steps: [ANY_BUNSHIN] },
  ],
  เกรซแคเทอร์พิลลาร์: [
    // แทนการจั่ว · สองใบก็เปิดใบเดียว (Q4507) · ขึ้นมือไม่ได้ = ถูกทิ้ง (Q4506)
    {
      kind: 'drawStep',
      levels: ALL3,
      extraDraw: [],
      noStack: true,
      before: [may('เปิดใบบนสุดเด็คเรา 1 ใบแทนการจั่ว (ขึ้นมือ · เป็นการ์ดสปิริตคอสต์ 8/9 = คอร์วอยด์ 1 เม็ดบนสปิริตนี้)', [{ do: 'addDrawStepDraw', amount: -1 }, { do: 'openTopToHand', ifMatch: { types: ['spirit'], costs: [8, 9] }, then: [VOID_SELF] } as Step], { deckAtLeast: 1 })],
    },
    onDestroyed(ALL3, [{ do: 'summonFromHandFree', filter: { types: ['spirit'], nameIncludes: ['บัตเตอร์ฟลาย'] } }]),
  ],
  'จอมดาบบัตเตอร์ฟลายราตรี มอร์โฟไนต์': [
    // เสื่อมสภาพหลายตัวในเอฟเฟกต์เดียว = เม็ดเดียว (Q4511)
    { kind: 'trigger', on: 'oppExhausted', subject: { byOwnEffect: true }, levels: ALL2, attackStepOnly: true, steps: [{ do: 'voidCore', to: 'reserve', count: 1 }] },
    drawBladeAttack(ALL2),
    onAttack(L2, [EXHAUST], braved),
  ],
  'วิหคนินจา จูอิจิ': [onSummon(ALL2, [bunshin(1)])],
  'จอมดาบเซียนนินจา จิไรยะ': [drawBladeSummon(ALL3), onSummon(ALL3, [ANY_BUNSHIN]), onAttack(L23, [{ do: 'buffSelf', amount: 3000, per: { allies: { family: CLONE } }, untilBattleEnd: true }], braved)],
  'แมลงป้อมปราการ ฟอร์ตคอเคซัส': [
    { kind: 'trigger', on: 'allyBlock', subject: { types: SPIRIT, textIncludes: ['Rush'] }, levels: ALL2, ...OPP_ATTACK_STEP, steps: [{ do: 'refreshSelf' }] },
    { kind: 'trigger', on: 'allyRushWhite', levels: ALL2, ...OWN_ATTACK_STEP, steps: [EXHAUST] },
    { kind: 'trigger', on: 'allyRushGreen', levels: L2, ...OWN_ATTACK_STEP, steps: [bounce({ types: SPIRIT, noBraves: true })] },
  ],
  // ---------- ขาว ----------
  อะนากุแพนเซอร์: [onBlock(ALL3, [{ do: 'buffSelf', amount: 3000, untilBattleEnd: true }, rush('purple', [draw()]), rush('green', [VOID_SELF])])],
  'จักรกลราชองครักษ์ เรนเจอร์หมายเลข 6': [],
  // นำกลับไม่ได้ = เสื่อมสภาพไม่ได้ (Q4518)
  'อัศวินจักรกลปืนใหญ่ แม็กคลียา': [
    {
      kind: 'activated',
      timing: 'attackFlash',
      levels: L2,
      label: 'เสื่อมสภาพสปิริตนี้: นำสปิริตของคู่แข่งที่กำลังโจมตีและไม่ได้รวมร่าง 1 ตัวกลับขึ้นมือ',
      if: { all: [{ oppTurn: true }, { not: { selfExhausted: true } }, { opponentHas: { types: SPIRIT, attacking: true, noBraves: true } }] },
      steps: [{ do: 'exhaustSelf' }, bounce({ types: SPIRIT, attacking: true, noBraves: true })],
    },
  ],
  'จอมดาบแห่งเวหา ฟินเวล': [
    { kind: 'bravesIndestructible', levels: ALL3, if: { attackStep: true }, braves: { family: SWORD } },
    { kind: 'blockWhileExhausted', levels: L23 },
    // เฉพาะเอฟเฟกต์ "[รวมร่าง] เมื่อสปิริตนี้โจมตี" ของเบรฟ (Q4519)
    { kind: 'lendBraveAttack', levels: L3, if: { all: [{ selfBraved: true }, { ownAttackStep: true }] }, filter: { types: SPIRIT, family: 'อาวุธ', minCost: 5, noBraves: true } },
  ],
  // เลือกสปิริตคู่แข่งไม่ได้ = เสื่อมสภาพไม่ได้ (Q4520) · เอฟเฟกต์ที่ทำไปแล้วก็ไร้ผล (Q4521: ผลต่อเนื่องหยุด)
  'เทพธิดาดำ เนวาน': [
    {
      kind: 'trigger',
      on: 'oppAttackStepStart',
      levels: ALL2,
      steps: [may('เสื่อมสภาพสปิริตเผ่า [เจ้าหญิงหิมะ] ของเรา 1 ตัว: เอฟเฟกต์ "แอทแท็คสเต็ปของเรา" ของสปิริตคู่แข่ง 1 ตัวไร้ผลในเทิร์นนี้', [{ do: 'exhaustOwn', filter: { types: SPIRIT, family: 'เจ้าหญิงหิมะ' } }, { do: 'timingLockChosen', own: true } as Step], { all: [{ allyHas: { types: SPIRIT, family: 'เจ้าหญิงหิมะ', state: 'refresh' } }, { opponentHas: { types: SPIRIT } }] })],
    },
  ],
  'จอมดาบจักรกล มิโนทอรอส': [drawBladeSummon(ALL2), { kind: 'trigger', on: 'ownRushDraw', levels: ALL2, steps: [draw()] }, onAttack(L2, [bounce({ types: SPIRIT, maxBp: 6000 })], braved)],
  'แคร็บแมน-AT': [
    { kind: 'trigger', on: 'oppAttackStepStart', levels: ALL3, steps: [{ do: 'forceAttackChosen', noHolder: true }] },
    // การป้องกันครั้งแรกของเทิร์น (ของสปิริตเราตัวไหนก็ตาม Q4528)
    onBlock(ALL3, [when({ firstBlockOfTurn: true }, [{ do: 'refreshSelf' }])]),
    onBlock(L23, [{ do: 'buffSelf', amount: 5000, untilBattleEnd: true }]),
  ],
  'มหาจักรกลราชองครักษ์ ISS': [
    // นับตัวนี้เองด้วย (Q4531)
    onSummon(ALL3, [{ ...bounce({ types: SPIRIT }), per: { allies: { types: SPIRIT, nameIncludes: ['จักรกลราชองครักษ์'] } } } as Step]),
    { kind: 'refreshCountBoost', levels: ALL3, amount: 1 },
    // BP ของตัวนี้รวม "ผู้รวมร่าง BP+" (Q4532)
    { kind: 'alliesBpAsSelf', levels: L23, filter: { types: SPIRIT, nameIncludes: ['จักรกลราชองครักษ์'], excludeNames: ['มหาจักรกลราชองครักษ์ ISS'] } },
  ],
  // ---------- เหลือง ----------
  // เป็นสีเหลืองและเขียว · เจ็ม 1 เม็ดลดคอสต์ได้สีเดียว (Q4535 / Q4536)
  'แม่มดเริงระบำ มายา': [exhaustMinus2(ALL3, { types: ['spirit'], nameIncludes: ['บีฮีมอธ'] }), [{ kind: 'colorAlso', levels: L23, color: 'green' }, { kind: 'symbolAlsoColor', levels: L23, color: 'green' }]],
  'เทวดานักผจญภัย ชาร์ล': [
    // เทิร์นละครั้ง นับรวมชื่อเดียวกัน (Q4543) · ไม่เกินจำนวนที่จั่วได้ (Q4541)
    onSummon(ALL3, [when({ usedFewerThan: { key: '@bs23-charl', max: 1 } }, [{ do: 'markOnce', key: '@bs23-charl' }, { do: 'showFromHandAny', filter: { types: ['brave'], color: 'yellow' }, max: 3, maxDeck: true, then: [{ do: 'draw', count: 1, per: { shownByThis: true } }] }])]),
    { kind: 'lifeImmuneLowCost', levels: L23, filter: { state: 'refresh' }, ownOnly: true, if: { all: [{ oppTurn: true }, { attackStep: true }] } },
  ],
  'นักผจญภัย แอดเพนตัน': [
    onSummon(ALL2, [
      when({ usedFewerThan: { key: '@bs23-adpentan', max: 1 } }, [
        { do: 'markOnce', key: '@bs23-adpentan' },
        when({ allyHas: { types: SPIRIT, names: CHARL } }, [{ do: 'revealTakeAll', count: 5, filter: { types: ['brave'], family: SWORD } }]),
        when({ not: { allyHas: { types: SPIRIT, names: CHARL } } }, [{ do: 'revealTakeAll', count: 3, filter: { types: ['brave'], family: SWORD } }]),
      ]),
    ]),
  ],
  'เทวดาผู้เชิดหุ่น มาริเอล': [],
  // ครั้งแรกของเทิร์นเท่านั้น (Q4549) · Lv0 ไม่ใช่ BP0 (Q4548)
  'เทวดาแห่งแสง ดาริเอล': [{ kind: 'bpMinusBoost', levels: ALL3, amount: 1000 }, { kind: 'trigger', on: 'oppFirstBpZero', levels: L23, ...OWN_ATTACK_STEP, steps: [GAIN_LIFE] }],
  แคปพรินเมล: [
    // ตัวคอสต์ 2 ของเราแพ้การเทียบ BP ก็ยังทำลายผู้ป้องกัน Lv1 ตอนจบการต่อสู้ (Q4550 / Q4551)
    // ตัวนี้ออกจากสนามก่อนจบการต่อสู้ = ไม่ทำงาน (Q4553)
    { kind: 'trigger', on: 'allyAttack', subject: { types: SPIRIT, cost: 2 }, levels: ALL3, ...OWN_ATTACK_STEP, steps: [{ do: 'atBattleEnd', steps: [when({ selfOnField: true }, [{ do: 'curseResolve', filter: { maxLevel: 1 } } as Step])] }] },
    // สูญสลายไม่นับ (Q4555)
    { kind: 'trigger', on: 'allyDestroyed', subject: { types: SPIRIT, cost: 2, byOpponent: true }, levels: L23, steps: [draw()] },
  ],
  'จอมดาบเงาจันทร์ อมัลเธีย': [
    [
      { kind: 'trigger', on: 'attackHitLife', levels: ALL3, steps: [GAIN_LIFE] },
      { kind: 'grantText', levels: ALL3, filter: { ...SPIRIT_FORM_BRAVE, family: SWORD }, text: 'Holy Life' },
      { kind: 'trigger', on: 'allyAttackHitLife', subject: { types: ['brave'], family: SWORD }, levels: ALL3, steps: [GAIN_LIFE] },
    ],
    { kind: 'trigger', on: 'allyAttack', subject: { types: ['brave'] }, levels: L23, if: braved, ...OWN_ATTACK_STEP, steps: [{ do: 'battleUnblockableLevel', level: 1, subject: true } as Step, { do: 'battleUnblockableLevel', level: 3, subject: true } as Step] },
  ],
  'จอมดาบน้ำแข็งเพลิง สฟีเอล': [
    drawBladeSummon(ALL3),
    { kind: 'staticBp', levels: ALL3, if: { attackStep: true }, scope: { own: SPIRIT_FORM_BRAVE }, amount: 5000 },
    // เฉพาะเอฟเฟกต์ "[รวมร่าง] เมื่อสปิริตนี้โจมตี" ของเบรฟนั้น (Q4559)
    { kind: 'trigger', on: 'allyAttack', subject: { types: ['brave'], family: SWORD }, levels: L23, if: braved, ...OWN_ATTACK_STEP, steps: [{ do: 'runSubjectBraveAttack' } as Step] },
  ],
  // ตัวนี้เองด้วย (Q4562 / Q4563)
  'เทพมังกรวารี การ์กุยออส': [
    { kind: 'trigger', on: 'allyWonBattle', subject: { types: SPIRIT, anyOf: [{ family: 'สัตว์มายา' }, { family: EARTH_DRAGON }] }, levels: ALL3, ...OWN_ATTACK_STEP, steps: [GAIN_LIFE] },
    { kind: 'staticBp', levels: L23, if: { ownAttackStep: true }, scope: { own: { types: SPIRIT, anyOf: [{ family: 'สัตว์มายา' }, { family: EARTH_DRAGON }] } }, amount: 5000 },
  ],
  // ---------- ฟ้า ----------
  // สองใบ = -2 (Q4564)
  แอตไลอาโซลเจอร์: [{ kind: 'handCostDelta', levels: ALL3, filter: { names: ['มหาเทพจักรพรรดิสมุทร ดูแรนซัม'] }, delta: -1, ownMainStepOnly: true }],
  มิโก: [
    { kind: 'trigger', on: 'startStep', levels: ALL2, ownTurnOnly: true, steps: [may('ดูเบิร์สของคู่แข่ง 1 ใบ', [peek({}, { keep: true })], { oppBurstSet: true })] },
    // ทำลายตัวเองตอนอัญเชิญ = ลดคอสต์ครบทุกช่อง (Q4566)
    { kind: 'exhaustFullReduction', levels: L2, filter: { types: ['spirit'], family: CHIMERA, minCost: 8 }, destroy: true },
  ],
  // ผู้โจมตีเหลือเจ็มเม็ดเดียวทีหลัง = BP+7000 หาย (Q4568: ที่นี่ให้ผลจนจบการต่อสู้)
  // BP+ หายเมื่อผู้โจมตีเหลือเจ็ม 1 เม็ดหลังป้องกัน (Q4568) = ผลต่อเนื่องระหว่างป้องกัน
  ฟัลโคแพนเธอร์: [[{ kind: 'staticBp', levels: ALL3, if: { all: [{ battleRole: 'blocker' }, { battleOpponentHas: { minSymbols: 2 } }] }, scope: { self: true }, amount: 7000 }, onBlock(ALL3, [rush('purple', [draw()])])]],
  'มนุษย์หมูป่า โบอาโบอา': [onAttack(ALL3, [{ do: 'levelPlusThisTurn', amount: 1, target: 'self', untilBattleEnd: true }, rush('green', [VOID_SELF])])],
  'จอมดาบทะเลต่างภพ ชุบ-นิกรา': [
    drawBladeAttack(ALL3),
    // ตัวนี้เองโจมตีก็ทำงาน (Q4572)
    { kind: 'trigger', on: 'allyAttack', subject: { types: SPIRIT, anyOf: [{ family: SWORDSMAN }, { family: CHIMERA }] }, levels: L23, if: braved, ...OWN_ATTACK_STEP, steps: [VOID_SELF] },
  ],
  // ต้องจ่ายคอสต์จริง (Q4573) · เทิร์นละครั้ง นับรวมชื่อเดียวกัน (Q4574)
  'ช่างตีเหล็ก เบต้า': [{ kind: 'trigger', on: 'allySummoned', subject: { types: ['brave'], family: SWORD, paid: true }, levels: ALL3, mainStepOnly: true, oncePerTurn: true, steps: [{ do: 'nexusFromHandFree' } as Step] }],
  'แม่ทัพจอมดาบ ฟิแลนเดอร์': [
    drawBladeSummon(ALL3),
    onSummon(ALL3, [draw(2), { do: 'discard', count: 2 }]),
    // เลือกไม่ทำลาย = ไม่ต้องทำลายเบรฟ (Q4576)
    onAttack(L23, [may('ทำลายสปิริตของคู่แข่งที่คอสต์ไม่เกินสปิริตนี้ 1 ตัว (แล้วทำลายเบรฟ 1 ใบของสปิริตนี้)', [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT }, costFrom: 'self' }, { do: 'destroySelfBrave' } as Step], { opponentHas: { types: SPIRIT } })], braved),
  ],
  [TIMBER]: [
    onSummon(ALL2, [{ do: 'destroyAllOpponent', filter: { types: SPIRIT, maxCost: 3 } }, rush('green', [VOID_ALLY])]),
    // [ศาลเจ้าเวหาแห่งการตักเตือน] ถือว่ามีคอร์ 5 เม็ด = ตรวจในเงื่อนไขของศาลเจ้าเอง (Q4578)
    [],
  ],
  'ทหารยักษ์จักรพรรดิสมุทร แอตไลอา-โกเลม': [
    // นับตัวนี้เองด้วย (Q4580)
    onSummon(ALL2, [{ ...destroy({ types: SPIRIT, maxCost: 7 }), per: { allies: { types: SPIRIT, anyOf: [{ family: SWORDSMAN }, { family: 'ทหารสังเคราะห์' }] } } } as Step]),
    { kind: 'battleBanAll', levels: ALL2, if: { attackStep: true }, filter: { types: SPIRIT, costs: [1, 2] }, opponentOnly: true },
  ],
  // ---------- เบรฟ ----------
  // ลงเป็นสปิริต = เอฟเฟกต์ไม่ทำงาน (Q20338)
  [CARDINAL]: [onSummon([1], [when(braved, [destroy({ types: SPIRIT, maxBp: 6000 })])]), bravedAttack([draw(), { do: 'returnFromTrash', filter: { names: ['ดาบจันทร์เพลิง สการ์เล็ต-มูน'] } }])],
  'ดาบจันทร์เพลิง สการ์เล็ต-มูน': [
    // รวมร่างเพิ่มกับตัวที่มี [ดาบสุริยัน คาร์ดินัล-ซัน] ได้อีกใบเดียว ไม่สนเงื่อนไข/จำนวนเบรฟ (Q20339–Q20342)
    { kind: 'extraBraveWith', levels: [], name: CARDINAL },
    bravedAttack([destroy({ types: SPIRIT, maxBp: 5000 }), when({ selfBraveHas: { names: [CARDINAL] } }, [{ do: 'destroyOpponentBrave' }])]),
  ],
  'ซากนา-ออริกซ์': [
    bravedAttack([
      may('เลือกระบุสปิริตที่เสื่อมสภาพของคู่แข่ง 1 ตัวที่จะโจมตี', [{ do: 'chooseBlockers', direct: true, filter: EXHAUSTED_SPIRIT }], { opponentHas: EXHAUSTED_SPIRIT }),
      rush('white', [{ do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT, family: 'สมิงจักรกล' } }]),
    ]),
  ],
  'ดาบมาร เดธไซธ์': [
    // ในแทรช: ไม่รับผลเอฟเฟกต์ใด ๆ (Q20344)
    { kind: 'trashImmune' },
    onSummon([1], [{ do: 'revealUntilTake', filter: { types: ['spirit'], nameIncludes: ['ดาร์กเนส', 'ดาร์คเนส'] }, max: 6 } as Step]),
  ],
  // ไม่ส่งคอร์เลย Rush ก็ยังทำงาน (Q20347)
  ฮันเมียวล์: [bravedAttack([{ do: 'selfCoresToTrashBuff', amount: 3000 } as Step, rush('blue', [destroy({ types: SPIRIT, maxCost: 2 })])])],
  'ดาบสั้นหยก นิจิรินมารุ': [bravedAttack([{ do: 'battleNoBurst' }]), bravedAttack([{ do: 'activateAllyBunshin', host: true } as Step])],
  แฟนทอมเจ็ตเตอร์: [onSummon([1], [{ do: 'immuneAlliesThisTurn', fromTypes: ['magic'], filter: { family: 'อาวุธ' } } as Step]), bravedAttack([{ do: 'buffSelf', amount: 3000, untilBattleEnd: true }])],
  'ดาบแสงเหนือ โซลเบรกเกอร์': [
    SUMMON_DRAW_BLADE,
    // ผู้รวมร่างเป็นเผ่า [จอมดาบ] = นำ BP ตั้งแต่ 10000 กลับแทน (BP ไม่เกิน 5000 ไม่ได้ Q20355)
    bravedAttack([when({ selfFamily: SWORDSMAN }, [bounce({ types: SPIRIT, minBp: 10000 })]), when({ not: { selfFamily: SWORDSMAN } }, [bounce({ types: SPIRIT, maxBp: 5000 })])]),
  ],
  'ดาบวงแสง แองเจิลเฮโล': [SUMMON_DRAW_BLADE],
  'เทวดาล้างผลาญ เนฟิลิม': [
    bravedAttack([
      debuff(5000),
      when({ selfIs: { names: ['อัครเทวดา อัฟรีเอล'] } }, [{ do: 'symbolThisTurn', color: 'yellow', count: 1, untilBattleEnd: true }, { do: 'battleUnblockableLevel', level: 1 }, { do: 'battleUnblockableLevel', level: 2 }]),
    ]),
  ],
  // ไม่ใช่การ์ดเมจิค = คว่ำกลับ ไม่เกิดผล (Q20359) · Quick จากมือยังใช้ได้ (Q20360)
  'ดาบจักรพรรดิสมุทร ไทรเวฟ': [bravedAttack([peek({ types: ['magic'] }, { then: [{ do: 'negateOpponentsThisTurn', battle: true }] })])],
  'ไฮดรา-อาร์มส์': [
    onSummon([1], [{ ...destroy({ types: SPIRIT, maxCost: 3 }), per: { opponentLife: true } } as Step]),
    { kind: 'extraSymbol', levels: [], granted: true, if: { not: { handAtLeast: 4 } }, color: 'blue', count: 1 },
  ],
  // ---------- เน็กซัส ----------
  นครเทพนิรันดร์: [
    onSummon(ALL2, [{ do: 'returnFromTrash', filter: { types: ['spirit'], color: 'red', minCost: 8 }, all: true }]),
    [
      { kind: 'grantText', levels: L2, filter: { types: SPIRIT, minCost: 8 }, text: 'Rage' },
      { kind: 'trigger', on: 'allyAttack', subject: { types: SPIRIT, minCost: 8 }, levels: L2, ...OWN_ATTACK_STEP, steps: [{ do: 'mustBlock', spiritsOnly: true }] },
    ],
  ],
  จักรวรรดิใต้พิภพจอมปลอม: [
    { kind: 'trigger', on: 'endStep', levels: ALL2, ownTurnOnly: true, steps: [may('นำการ์ดสปิริตที่มีชื่อ "อัลเดอุส" ในแทรชเรา 1 ใบกลับขึ้นมือ', [{ do: 'returnFromTrash', filter: { types: ['spirit'], nameIncludes: ['อัลเดอุส'] } }], { trashHas: { types: ['spirit'], nameIncludes: ['อัลเดอุส'] } })] },
    // คอสต์บนการ์ดตั้งแต่ 10 (Q22544) · ลดคอสต์ต่อได้ (Q22542)
    { kind: 'handCostSet', levels: L2, filter: { types: ['spirit'], color: 'purple', minCost: 10 }, cost: 6, if: { ownMainStep: true } },
  ],
  หอคอยบุปผาปีศาจเรียกแมลง: [
    // ไลฟ์ลด 2 ในครั้งเดียวก็ได้ 2 เม็ด (Q22545)
    { kind: 'trigger', on: 'lifeLost', levels: ALL2, ...OPP_ATTACK_STEP, if: { battleAttacker: { types: SPIRIT, maxCost: 7 } }, steps: [{ do: 'voidCore', to: 'reserve', count: 2 }] },
    // สูญสลายไม่นับ (Q22548)
    {
      kind: 'trigger',
      on: 'allyDestroyed',
      subject: { types: SPIRIT, textIncludes: ['Quick'], byOpponent: true },
      levels: L2,
      steps: [may('เสื่อมสภาพเน็กซัสนี้: นำสปิริตที่ถูกทำลายกลับขึ้นมือ และเสื่อมสภาพสปิริตของคู่แข่ง 1 ตัว', [{ do: 'exhaustSelf' }, { do: 'subjectToHand' }, EXHAUST], { not: { selfExhausted: true } })],
    },
  ],
  ร็อกเก็ตซิตี้: [
    // ทุกฝ่าย รวมของเรา (Q22550)
    { kind: 'opponentNoRefresh', levels: ALL2, filter: { types: SPIRIT, noTextIncludes: ['Charge'] }, anyRefresh: true, bothSides: true, if: { attackStep: true } },
    // สปิริตสีขาว (รวมสีจากเบรฟ) ที่มี Charge สีไหนก็ได้ (Q22551)
    { kind: 'trigger', on: 'oppAttack', subject: { types: SPIRIT }, levels: L2, ...OPP_ATTACK_STEP, steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, color: 'white', ...has('Charge') } }] },
  ],
  มหาวิหารเซนต์มิคาฟาร์: [
    // เอฟเฟกต์ของเราเองก็เสื่อมสภาพไม่ได้ (Q22552 / Q22553)
    [{ kind: 'noMill', levels: ALL2 }, { kind: 'noEffectExhaustAll', levels: ALL2 }],
    // สูญสลายไม่นับ (Q22555) · ต้องลงแทรชจริง: คงอยู่บนสนาม/กลับขึ้นมือ = ไม่จั่ว (Q22554)
    { kind: 'trigger', on: 'allyDestroyed', subject: { types: SPIRIT, family: 'วิญญาณเทพ', minCost: 5, byOpponent: true }, levels: L2, attackStepOnly: true, steps: [when({ subjectInOwnTrash: true }, [draw(2)])] },
  ],
  [SHRINE]: [
    // วางคอร์เองไม่ได้ (รวมตอนวาง) · ไม่ถูกทำให้ไร้ผล (Q22558)
    { kind: 'coreLock' },
    // ต้องจ่ายคอสต์จริง (Q22557)
    { kind: 'trigger', on: 'allySummoned', subject: { types: ['brave'], family: SWORD, paid: true }, levels: ALL2, steps: [VOID_SELF] },
    // ทิมเบอร์ทอล Lv2 (เมนสเต็ปของเรา) = ถือว่ามีคอร์ 5 เม็ด (Q4578)
    {
      kind: 'activated',
      timing: 'attackFlash',
      mainOnly: true,
      levels: ALL2,
      maxPerTurn: 1,
      onceByName: true,
      label: 'อัญเชิญการ์ดสปิริตเผ่า [ร่างประกอบ] ในมือ 1 ใบ ไม่จ่ายคอสต์',
      if: { all: [{ any: [{ selfCoresAtLeast: 5 }, { allyHas: { names: [TIMBER], minLevel: 2 } }] }, { handHas: { types: ['spirit'], family: CHIMERA } }] },
      steps: [{ do: 'summonFromHandFree', filter: { types: ['spirit'], family: CHIMERA } }],
    },
  ],
  // ---------- เมจิค ----------
  ไดโนรีบอร์น: [
    { kind: 'magic', timing: 'main', steps: [{ do: 'returnFromTrash', filter: { types: ['spirit'], anyOf: [{ family: SWORDSMAN }, { family: EARTH_DRAGON }] }, count: 2 }, rush('green', [OPP_EXHAUSTS_2])] },
    FLASH(2000),
  ],
  // เปิด 3 ใบ +1 ต่อสปิริตที่มี Draw Blade ของเรา (Q25237)
  ซอร์ดเรด: [
    { kind: 'magic', timing: 'main', steps: [{ do: 'revealTakeAll', count: 3, plusPer: { allies: { types: SPIRIT, ...has('Draw Blade') } }, filter: { anyOf: [{ types: ['spirit'], textIncludes: ['Draw Blade'] }, { types: ['brave'], family: SWORD }] } } as Step] },
    FLASH(3000),
  ],
  // เราเลือกเบรฟก่อน แล้วคู่แข่งเลือก 2 ตัวที่เสื่อมสภาพและคอสต์ไม่เกินเบรฟนั้น (Q25238)
  เดดซอร์ด: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        { do: 'destroyOwnBrave', then: [{ do: 'opponentDestroysOwn', filter: EXHAUSTED_SPIRIT, count: 2, costFrom: 'chosen' }] } as Step,
        when({ allyHas: { types: SPIRIT, family: SWORDSMAN } }, [{ do: 'thisMagicToHand' }]),
      ],
    },
  ],
  // คู่แข่งมีสปิริตสีเขียว = คอร์ที่จะไปรีเสิร์ฟไปวอยด์แทน
  แวนิชชิ่งคอร์: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        when({ opponentHas: { types: SPIRIT, color: 'green' } }, [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT }, to: 'void' }]),
        when({ not: { opponentHas: { types: SPIRIT, color: 'green' } } }, [CORE_OFF]),
        rush('white', [{ do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT, color: 'white' } }]),
      ],
    },
  ],
  // เสื่อมสภาพไม่ได้ก็ยังให้เอฟเฟกต์กับสปิริตเผ่า [จอมดาบ] ได้ (Q25242)
  ควิกลี่ซอร์ด: [{ kind: 'magic', timing: 'flash', steps: [EXHAUST, { do: 'lifeOnWinChosenThisTurn', filter: { types: SPIRIT, family: SWORDSMAN }, toReserve: true } as Step] }],
  // ตัวที่เสื่อมสภาพทางอื่นก็ฟื้นสภาพไม่ได้ (Q25243) · ไม่มีเป้าเสื่อมสภาพก็ยังห้ามฟื้นสภาพ (Q25244)
  กราสไบนด์: [{ kind: 'magic', timing: 'flash', steps: [{ do: 'exhaustOpponent', count: 2, filter: { types: SPIRIT, maxBp: 8000 } }, { do: 'opponentNoRefreshThisTurn' } as Step] }],
  เคาน์เตอร์ซอร์ด: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        { do: 'pickAlly', filter: { types: SPIRIT }, prompt: 'เลือกระบุสปิริตของเรา 1 ตัว: ในเทิร์นนี้ไม่รับผลเอฟเฟกต์สปิริตของคู่แข่ง' },
        { do: 'immuneChosenThisTurn', filter: { types: SPIRIT }, chosen: true, fromTypes: ['spirit'] } as Step,
        when({ chosenIs: { family: SWORDSMAN } }, [{ do: 'blockExhaustedThisTurn', filter: { types: SPIRIT }, target: 'chosen' }]),
      ],
    },
  ],
  // ทั้งสอง Rush ทำงานได้พร้อมกัน (Q25246)
  แบ็กแอทแท็ก: [{ kind: 'magic', timing: 'flash', steps: [bounce({ types: SPIRIT }), rush('purple', [destroy({ ...EXHAUSTED_SPIRIT, maxCost: 7 })]), rush('green', [{ do: 'battleNoBurst' }])] }],
  // ตรวจจำนวนไลฟ์ตอนจบการต่อสู้ (Q25247 / Q25248)
  ธันเดอร์วอลล์: [{ kind: 'magic', timing: 'flash', steps: [{ do: 'endAttackStepIfAfterBattle', if: { lifeAtMost: 2 } }] }],
  แดนซิ่งซอร์ด: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'ฟื้นสภาพเบรฟเผ่า [ดาบกระบี่] ที่อยู่ในสถานะสปิริตทั้งหมด', steps: [{ do: 'refreshAllAllies', filter: { types: ['brave'], family: SWORD } }] },
            { label: 'ฟื้นสภาพสปิริตรวมร่างของเรา 1 ตัวที่รวมร่างกับเบรฟเผ่า [ดาบกระบี่]', steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, braveFamily: SWORD } }], if: { allyHas: { types: SPIRIT, braveFamily: SWORD, state: 'exhausted' } } },
          ],
        },
      ],
    },
  ],
  // คู่แข่งไม่มีเบิร์ส = ไม่ทิ้งเลย (Q25250) · เทิร์นละครั้ง นับรวมชื่อเดียวกัน (Q25252) · Charge บวกแต่ละครั้ง (Q25251)
  สปินนิ่งซอร์ด: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [when({ usedFewerThan: { key: '@bs23-spinning', max: 1 } }, [{ do: 'markOnce', key: '@bs23-spinning' }, peek({}, { millByCost: true, millThen: [when({ allyHas: { types: SPIRIT, family: SWORDSMAN } }, [{ do: 'mill', count: 5, noBoost: true }])] })])],
    },
  ],
  // อัญเชิญได้ใบเดียวต่อการใช้ 1 ครั้ง (Q25255) · จ่ายส่วนที่เหลือด้วยคอร์ได้ (Q25254)
  ดีปซีอิลลูชัน: [{ kind: 'magic', timing: 'main', steps: [{ do: 'nexusExhaustPayThisTurn' } as Step] }, FLASH(1000)],
  // ---------- X ----------
  'เทพมังกรเจิดจรัส ไชนิ่ง-ดราก้อน-โอเวอร์เลย์': [
    // การ์ดนี้ (ในมือ/เด็ค/แทรช) ถือว่ามี Charge: ข้อความมีคำว่า Charge อยู่แล้ว (Q4582)
    [],
    // ตัวนี้เองด้วย (Q4584) · เบรฟ 2 ใบ (Q4585)
    { kind: 'braveSlots', levels: ALL3, count: 2, allies: { types: SPIRIT, family: SWORDSMAN } },
    onAttack(ALL3, [{ ...destroy({ types: SPIRIT, maxBp: 5000 }), per: { selfSymbols: true } } as Step]),
    onAttack(L23, [destroy({ types: SPIRIT, maxBp: 10000 })]),
    [
      { kind: 'grantText', levels: L3, filter: { types: SPIRIT, color: 'red' }, text: 'Charge' },
      { kind: 'bpDestroyBoost', levels: L3, amount: 1000, perAllies: { types: SPIRIT, color: 'red' } },
    ],
  ],
  'จักรพรรดิงูขาว อัลเดอุส-ไวเปอร์': [
    onSummon(ALL3, [{ do: 'removeOpponentCores', count: 3, filter: { types: SPIRIT }, to: 'reserve' }, { do: 'voidCore', to: 'reserve', count: 1, per: { depletedByThis: { types: SPIRIT } } }]),
    onAttack(L23, [FIELD_CORE_OFF]),
    chargeCore(L3),
  ],
  'จักรพรรดินีบัตเตอร์ฟลาย เกรซ-ปาปิยอง': [
    onSummon(ALL2, [
      // ในมือ/นอกมือ (Q4595) · Rush ตรวจหลังอัญเชิญ และนับตัวที่เพิ่งอัญเชิญ (Q4597–Q4599)
      { do: 'summonFromHandFree', filter: { types: ['spirit'], costs: [8, 9], withShown: true }, max: 20, noTriggers: true },
      rush('red', [destroy({ types: SPIRIT, maxBp: 10000 })]),
      rush('white', [{ ...bounce({ types: SPIRIT }), per: { allies: { types: SPIRIT, costs: [8, 9] } } } as Step]),
    ]),
  ],
  'อัครเทวดา อัฟรีเอล': [
    // ส่งคอร์รีเสิร์ฟ 1 เม็ดลงแทรช = อัญเชิญการ์ดเบรฟในมือ/นอกมือไม่จ่ายคอสต์ (เอฟเฟกต์เมื่อเบรฟถูกอัญเชิญไม่ทำงาน · ทุกครั้งที่อัญเชิญ Q4609)
    { kind: 'exhaustPaysCost', levels: ALL3, filter: { types: ['brave'], withShown: true }, amount: 99, reserveTrash: true },
    // ทำลายตัวที่ "กลายเป็น BP0 ระหว่างการต่อสู้นี้" ด้วยเอฟเฟกต์ไหนของเราก็ได้ รวมของเบรฟที่รวมร่าง (Q4610) = ผลต่อเนื่องระหว่างตัวนี้โจมตี
    [
      onAttack(
        L23,
        [
          {
            do: 'chooseOne',
            options: [
              { label: 'ในเทิร์นนี้ สปิริตของคู่แข่ง 1 ตัว BP-5000', steps: [debuff(5000, 1)] },
              { label: 'ในเทิร์นนี้ สปิริตของคู่แข่ง 3 ตัว BP-3000', steps: [debuff(3000, 3)] },
            ],
          },
        ],
        braved,
      ),
      { kind: 'destroyOppAtZero', levels: L23, if: { all: [braved, { selfAttacking: true }] } },
    ],
  ],
  'มังกรคู่ทะเลต่างภพ ฮัสทาร์ก': [
    // ตัวนี้เองด้วย (Q4613) · มือไม่รับผล = ทิ้งไม่ได้ = ป้องกันไม่ได้ (Q4615)
    { kind: 'trigger', on: 'allyAttack', subject: { types: SPIRIT, family: CHIMERA }, levels: ALL3, ...OWN_ATTACK_STEP, steps: [{ do: 'blockTax', reserveToTrash: 0, discard: 1 }] },
    // จ่ายคอสต์ของเบิร์สนั้น (ลดคอสต์ได้ Q4618) · จ่ายไม่ได้ = สั่งใช้ไม่ได้ (Q4619)
    { kind: 'burstCostRequired', levels: ALL3, if: { ownAttackStep: true } },
    { kind: 'symbolOverrideAllies', levels: L23, if: { ownAttackStep: true }, filter: { types: SPIRIT, anyOf: [{ textIncludes: ['Rush'] }, { family: CHIMERA }] }, color: 'blue', count: 2, sameColor: true },
  ],
};

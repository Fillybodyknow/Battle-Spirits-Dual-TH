/**
 * สคริปต์เอฟเฟกต์ของ Booster Set 20 ผูกกับการ์ดด้วยชื่อ (การ์ดจาก BS27 สีแดง / ขาว / ม่วง)
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i, null = ยังไม่รองรับใน engine
 *
 * U Trigger / Trigger Counter: ดูคำอธิบายใน bs18-scripts.ts
 * Rush = when({ rush: { color, count } }) · บรรทัด [รวมร่าง] ของสปิริต = ใส่ if: { selfBraved: true } เอง
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';
import type { Color } from '../src/schema';

/** สปิริต (Brave ที่อยู่เดี่ยวนับเป็นสปิริต) */
const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const SPIRITISH: CardFilter['types'] = ['spirit', 'ultimate', 'brave'];
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const L23 = [2, 3];
const U345 = [3, 4, 5];
const U45 = [4, 5];
const NO = { label: 'ไม่ใช้', steps: [] as Step[] };
const DRAGON_MAN = 'มนุษย์มังกร';
const STAR_GENERAL = 'ขุนพลดวงดาว';
const THREE_DRAGON_GODS = 'สามเทพมังกร';
const ANCIENT_DRAGON = 'มังกรโบราณ';
const VOID_GOD = 'เทพสมิง';
const GALAXY = 'ดาราจักร';
const NEXT_GEN = 'รุ่นใหม่';
const ARMED = 'อาวุธ';
const MOBILE = { nameIncludes: ['โมบิล'] };
const NEXUS: CardFilter = { types: ['nexus'] };
/** Ultra Shield: ไม่รับผลเอฟเฟกต์ของสปิริต/อัลติเมท/เน็กซัส/เมจิค */
const ULTRA: ('spirit' | 'ultimate' | 'nexus' | 'magic')[] = ['spirit', 'ultimate', 'nexus', 'magic'];
const ultraShield = (levels: number[], colors: Color[], granted = false) => ({
  kind: 'effectImmune' as const,
  levels,
  scope: 'self' as const,
  colors,
  types: ULTRA,
  ...(granted ? { granted: true as const } : {}),
});
/** Poison Blade : N เมื่อสปิริตนี้โจมตี/ป้องกัน (กติกา 14) */
const poisonBlade = (levels: number[], n: number) => ({ kind: 'trigger' as const, on: ['attack', 'block'] as ('attack' | 'block')[], levels, steps: [{ do: 'poisonBlade' as const, count: n }] });
/** สปิริต/อัลติเมทของคู่แข่งที่มีการ์ดอยู่ใต้ตั้งแต่ N ใบ */
const under = (n = 1): CardFilter => ({ types: SPIRITISH, minUnder: n });
const HAS_PB: CardFilter = { types: SPIRIT, textIncludes: ['Poison Blade'] };
/** เทิร์นละ 1 ครั้ง: ทำ steps แล้วจดว่าใช้แล้ว */
const oncePerTurn = (key: string, steps: Step[]): Step => when({ usedFewerThan: { key, max: 1 } }, [{ do: 'markOnce', key }, ...steps]);
const draw = (count = 1): Step => ({ do: 'draw', count });
const destroy = (filter: CardFilter, count?: number): Step => ({ do: 'destroyChosenOpponent', filter, ...(count ? { count } : {}) });
const braved: Condition = { selfBraved: true };
const ownAttackStep: Condition = { ownAttackStep: true };
const rush = (color: Color, n = 1): Condition => ({ rush: { color, count: n } });

const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', ...(cond ? { if: cond } : {}), options: [{ label, steps }, NO] });
const when = (cond: Condition, steps: Step[], elseSteps?: Step[]): Step => ({ do: 'when', if: cond, steps, ...(elseSteps ? { else: elseSteps } : {}) });
/** U Trigger เมื่ออัลติเมทนี้โจมตี */
const uTrigger = (levels: number[], then: Step[]) => ({ kind: 'trigger' as const, on: 'attack' as const, levels, steps: [{ do: 'uTrigger' as const, then }] });
/** [รวมร่าง] เมื่อสปิริตนี้โจมตีขณะรวมร่าง */
const bravedAttack = (levels: number[], steps: Step[]) => ({ kind: 'trigger' as const, on: 'attack' as const, levels, if: braved, steps });

export const BS20_SCRIPTS: Record<string, CardScript> = {
  // ---------------------------------------------------------------- แดง (BS27)
  'ริวแมน สกายซอร์ด': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL3,
      steps: [may(`เปิดการ์ด 3 ใบจากบนสุดเด็ค: นำการ์ดอัลติเมทเผ่า [${THREE_DRAGON_GODS}] ขึ้นมือ`, [{ do: 'revealTakeAll', count: 3, filter: { types: ['ultimate'], family: THREE_DRAGON_GODS }, rest: 'bottom' }])],
    },
    { kind: 'summonSymbol', levels: ALL3, filter: { types: ['ultimate'] }, color: 'red', count: 1 },
  ],
  โฮมุระอิทาจิ: [
    { kind: 'coreFloor', levels: ALL2, filter: { types: SPIRIT }, min: 1, self: true, anyPlayer: true },
    { kind: 'extraSymbol', levels: ALL2, if: { ownMainStep: true }, color: 'green', count: 1 },
  ],
  'ริวแมน แลนด์แอ็กซ์': [
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [{ do: 'returnFromTrash', filter: { types: SPIRIT, family: DRAGON_MAN } }] },
    // "ขณะที่อัลติเมทของเรามีแต่อัลติเมทเผ่า [สามเทพมังกร]" = ไม่มีอัลติเมทเผ่าอื่นของเราบนสนาม (ไม่มีอัลติเมทเลย = ไม่มีใครได้ผลอยู่แล้ว)
    {
      kind: 'maxLevelAllies',
      levels: [3],
      filter: { types: ['ultimate'] },
      if: { not: { allyHas: { types: ['ultimate'], notFamilies: [THREE_DRAGON_GODS] } } },
    },
  ],
  'จักรพรรดิคลั่ง ทีสดราก้อน': [
    { kind: 'trigger', on: 'attack', levels: ALL3, steps: [draw(), when(rush('green'), [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }])] },
  ],
  'มังกรปราชญ์ ไครอน': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL2,
      steps: [
        // "ทำลาย…เพื่อให้เราจั่ว" (ไม่มี "สามารถ") = บังคับ · ไม่มีเป้า = ไม่จั่ว
        when({ opponentHas: { types: SPIRIT, maxBp: 5000 } }, [destroy({ types: SPIRIT, maxBp: 5000 }), draw()]),
        when(rush('green'), [{ do: 'voidCore', to: 'self', count: 1 }]),
        when(rush('green', 2), [{ do: 'voidCore', to: 'self', count: 1 }]),
      ],
    },
    bravedAttack([2], [{ do: 'buffSelf', amount: 3000, untilBattleEnd: true }]),
  ],
  'ริวแมน เรย์แลนเซอร์': [
    {
      kind: 'trigger',
      on: 'allySummoned',
      subject: { types: ['ultimate'], family: THREE_DRAGON_GODS },
      ownTurnOnly: true,
      mainStepOnly: true,
      levels: ALL2,
      steps: [
        may(`เปิดการ์ด 5 ใบจากบนสุดเด็ค: อัญเชิญอัลติเมทเผ่า [${THREE_DRAGON_GODS}] 1 ใบโดยไม่จ่ายคอสต์`, [
          { do: 'revealSummon', count: 5, filter: { types: ['ultimate'], family: THREE_DRAGON_GODS, nameNotOnField: true }, max: 1, rest: 'trash' },
        ]),
      ],
    },
  ],
  'แม่ทัพเทพสิงห์ ชีลด์ราก้อน': [
    { kind: 'handCostSet', levels: ALL3, filter: { types: ['ultimate'], family: VOID_GOD }, cost: 5, if: { ownMainStep: true } },
    // ได้รับ True-Rage = เมื่ออัลติเมทของเราโจมตีในแอทแท็คสเต็ปของเรา: คู่แข่งต้องป้องกันตัวที่โจมตี (แบบ อัลติเมท ซีคเวิร์ม)
    { kind: 'trigger', on: 'allyAttack', subject: { card: { types: ['ultimate'] } }, ownTurnOnly: true, levels: L23, steps: [{ do: 'mustBlock', subject: true }] },
  ],
  'ไฮอาดีส ดราก้อน': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL3,
      steps: [may(`เปิดการ์ด 7 ใบจากบนสุดเด็ค: อัญเชิญสปิริตเผ่า [${STAR_GENERAL}] 1 ใบโดยไม่จ่ายคอสต์`, [{ do: 'revealSummon', count: 7, filter: { types: ['spirit'], family: STAR_GENERAL }, max: 1, rest: 'trash' }])],
    },
    { kind: 'staticBp', levels: L23, if: { all: [braved, ownAttackStep] }, scope: { own: { types: SPIRIT, family: STAR_GENERAL } }, amount: 6000 },
  ],
  เฟลมคูการ์: [
    {
      kind: 'trigger',
      on: 'uTriggerGuarded',
      ownTurnOnly: true,
      attackStepOnly: true,
      levels: U345,
      steps: [{ do: 'returnFromTrash', filter: { types: SPIRIT, color: 'red', maxCost: 3 } }],
    },
    uTrigger(U45, [draw(2)]),
  ],
  'อัลติเมท คาทาสโทรฟดราก้อน': [
    { kind: 'trigger', on: 'summon', levels: U345, steps: [{ ...destroy({ types: SPIRIT, maxBp: 10000 }), per: { allies: { types: SPIRITISH, family: ANCIENT_DRAGON } } } as Step] },
    uTrigger(U45, [{ do: 'battleLifeIfBlocked', amount: 1 }]),
  ],
  'เกราะดาวดุร้าย โบลแบร์': [{ kind: 'trigger', on: 'attack', granted: true, levels: [], steps: [draw(), when({ lifeAtMost: 2 }, [draw()])] }],
  บาลิสต้าทะลวงฟ้า: [
    { kind: 'staticBp', levels: ALL2, if: ownAttackStep, scope: { own: { types: SPIRIT, anyOf: [{ color: 'red' }, { color: 'green' }] } }, amount: 2000 },
    {
      kind: 'trigger',
      on: 'allyWonBattle',
      ownTurnOnly: true,
      attackStepOnly: true,
      noStack: true,
      levels: [2],
      subject: { card: { types: SPIRIT, hasBraves: true } },
      if: { battleDestroyedOnly: { types: ['ultimate'] } },
      steps: [{ do: 'opponentLifeToReserve', count: 1 }],
    },
  ],
  บุลเล็ตไฟร์: [
    { kind: 'triggerCounter', levels: [], steps: [{ do: 'uTriggerHitToHand' }, { do: 'guardUTriggerIf', filter: { anyOf: [{ color: 'red' }, { color: 'green' }] } }] },
    {
      kind: 'magic',
      timing: 'flash',
      steps: [{ do: 'opponentTotalBp', maxTotal: 5000, action: 'destroy', filter: { types: SPIRIT } }, when(rush('green', 2), [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRITISH } }])],
    },
  ],
  'จักรพรรดิมังกรศักดิ์สิทธิ์ อัลติเมท เซเบอร์': [
    { kind: 'burst', on: 'afterOpponentAttack', steps: [when({ lifeAtMost: 3 }, [{ do: 'reserveToLife', count: 1 }, { do: 'summonThisFree' }])] },
    {
      kind: 'trigger',
      on: ['attack', 'block'],
      levels: U45,
      steps: [
        {
          do: 'uTrigger',
          then: [may('เซ็ตการ์ดที่มีเอฟเฟกต์เบิร์สจากมือ เพื่อฟื้นสภาพอัลติเมทนี้', [{ do: 'setBurstFromHand', then: [{ do: 'refreshSelf' }] }], { handHas: { hasBurst: true } })],
        },
      ],
    },
  ],
  'เกราะดาวพลธนู เบรฟซาจิทาเรียส': [
    { kind: 'braveSlots', levels: [], count: 2, granted: true, braves: { types: ['brave'], family: GALAXY } },
    {
      kind: 'trigger',
      on: 'attack',
      granted: true,
      levels: [],
      steps: [may('ระบุอัลติเมทของคู่แข่ง 1 ตัว แล้วโจมตีอัลติเมทนั้น', [{ do: 'chooseBlockers', filter: { types: ['ultimate'] }, direct: true }], { opponentHas: { types: ['ultimate'] } })],
    },
  ],
  // ---------------------------------------------------------------- ขาว (BS27)
  บีมอาราชิ: [
    { kind: 'trigger', on: 'uTriggerGuarded', ownTurnOnly: true, attackStepOnly: true, levels: ALL3, steps: [{ do: 'bounceOpponent', filter: { types: SPIRIT, lowestCost: true } }] },
  ],
  'แทงก์โมบิล เชอร์แมน': [
    {
      kind: 'trigger',
      on: 'allyDestroyed',
      subject: { byOpponent: true, nameIncludes: ['โมบิล'], types: SPIRIT },
      attackStepOnly: true,
      levels: [2],
      steps: [may('นำสปิริตที่ถูกทำลายกลับขึ้นมือ', [{ do: 'subjectToHand' }])],
    },
  ],
  เทอร์ควอยซ์ดราก้อน: [
    {
      kind: 'trigger',
      on: 'block',
      levels: ALL2,
      steps: [
        { do: 'voidCore', to: 'self', count: 2 },
        { do: 'buffSelf', amount: 3000, untilBattleEnd: true },
        when(rush('blue'), [oncePerTurn('turquoise', [{ do: 'refreshAllAllies', filter: { types: SPIRIT, minCost: 10 } }])]),
      ],
    },
  ],
  'แทงก์โมบิล M6': [
    { kind: 'staticBp', levels: ALL2, if: { attackStep: true }, scope: { own: { types: SPIRIT, ...MOBILE } }, amount: 2000 },
    { kind: 'bravedAttackOnBlock', levels: [2], if: { all: [{ oppTurn: true }, { attackStep: true }] }, filter: { types: SPIRIT, ...MOBILE } },
  ],
  'จักรพรรดิเครื่องรบ ไรด์เฟนเซอร์': [
    ultraShield(ALL3, ['blue']),
    { kind: 'trigger', on: ['attack', 'block'], levels: L23, if: braved, steps: [{ do: 'bounceOpponent', filter: NEXUS }, { do: 'buffSelf', amount: 5000, untilBattleEnd: true }] },
  ],
  'แม่ทัพเทพเหล็ก ฟอร์ทเอลค์': [
    { kind: 'handCostSet', levels: ALL2, filter: { types: ['ultimate'], family: VOID_GOD }, cost: 5, if: { ownMainStep: true } },
    {
      kind: 'trigger',
      on: 'block',
      levels: [2],
      steps: [{ do: 'buffSelf', amount: 5000, untilBattleEnd: true }, { do: 'onBattleWin', steps: [when({ battleDestroyedOnly: { types: SPIRIT } }, [{ do: 'refreshSelf' }])] }],
    },
  ],
  'เทพธิดาโชคชะตา อูร์ด': [
    {
      kind: 'trigger',
      // "สูญสลาย/ถูกทำลายโดยคู่แข่ง" (กติกา 10)
      on: ['allyDestroyed', 'allyDepletedByOpponent'],
      subject: { byOpponent: true, nameIncludes: ['เทพธิดาโชคชะตา'], types: SPIRIT },
      attackStepOnly: true,
      levels: ALL3,
      steps: [may(`อัญเชิญการ์ดอัลติเมทเผ่า [${ARMED}] จากมือโดยไม่จ่ายคอสต์`, [{ do: 'summonFromHandFree', filter: { types: ['ultimate'], family: ARMED } }], { handHas: { types: ['ultimate'], family: ARMED } })],
    },
    ultraShield(L23, ['yellow', 'blue']),
  ],
  'แทงก์โมบิล ทีเกอร์': [
    { kind: 'braveIgnoreCondition', levels: ALL3, filter: { types: SPIRIT, ...MOBILE } },
    // "ทิ้งเบิร์ส…เพื่อนำอัลติเมท…กลับขึ้นมือ" (ไม่มี "สามารถ") = บังคับ เมื่อทำได้ทั้งสองท่อน
    bravedAttack(L23, [when({ all: [{ opponentHasBurst: true, discardable: true }, { opponentHas: { types: ['ultimate'] } }] }, [{ do: 'discardOpponentBurst' }, { do: 'ifBurstDiscarded', steps: [{ do: 'bounceOpponent', filter: { types: ['ultimate'] } }] }])]),
  ],
  'สาวศึก วาลคิรี่': [
    {
      kind: 'trigger',
      on: 'uTriggerGuarded',
      attackStepOnly: true,
      levels: U345,
      steps: [{ do: 'returnFromTrash', filter: { types: SPIRIT, color: 'white', maxCost: 3 } }],
    },
    uTrigger(U45, [{ do: 'unblockableBySpiritsThisTurn', filter: { types: ['ultimate'], family: NEXT_GEN } }]),
  ],
  'อัลติเมท วอลส์': [
    { kind: 'trigger', on: 'summon', levels: U345, steps: [{ do: 'bounceOpponent', filter: { types: SPIRIT }, to: 'deckBottom' }] },
    { kind: 'trigger', on: 'block', levels: U45, steps: [{ do: 'uTrigger', then: [{ do: 'onBattleWin', steps: [{ do: 'opponentLifeToReserve', count: 1 }] }] }] },
  ],
  'เกราะดาวผู้กล้า เลโอไมเนอร์': [
    { kind: 'triggerCounter', levels: [], steps: [{ do: 'trashCoreToLife', count: 1 }, { do: 'guardUTriggerIf', filter: { color: 'white' } }] },
    { kind: 'trigger', on: 'block', granted: true, levels: [], steps: [oncePerTurn('leo-minor', [{ do: 'refreshSelf' }])] },
  ],
  'เมืองเหมันต์นิรันดร์ ฟิมบูล': [
    {
      kind: 'trigger',
      on: 'allyBlock',
      subject: { color: 'white', types: SPIRIT },
      oppTurnOnly: true,
      levels: ALL2,
      steps: [{ do: 'voidCore', to: 'subject', count: 1 }, { do: 'buffSubject', amount: 3000, untilBattleEnd: true }],
    },
    { kind: 'trigger', on: 'oppAttackStepStart', levels: [2], steps: [may('ระบุสปิริตของคู่แข่ง 1 ตัว: สปิริตนั้นต้องโจมตีถ้าทำได้', [{ do: 'forceAttackChosen', noHolder: true }])] },
  ],
  เซเว่นธ์ฟอร์ซ: [
    { kind: 'magic', timing: 'main', steps: [{ do: 'costSetChosenThisTurn', filter: { types: ['ultimate'], family: NEXT_GEN }, cost: 7 }] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 3000, filter: { types: SPIRITISH } }] },
  ],
  ดรีมบอมบ์: [
    {
      kind: 'burst',
      on: 'afterLifeLost',
      steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT }, count: 3 }, when({ lifeAtMost: 2 }, [{ do: 'trashCoreToLife', count: 1 }]), { do: 'payToUseFlash' }],
    },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'bounceOpponent', filter: { types: ['ultimate'] } }] },
  ],
  'เกราะดาวสิงห์ เลโอเบรฟ': [
    [
      { kind: 'minSummonPay', min: 1 },
      { kind: 'braveNoIgnore' },
    ],
    ultraShield([], ['red', 'green'], true),
    {
      kind: 'trigger',
      on: 'oppExhausted',
      granted: true,
      ownTurnOnly: true,
      attackStepOnly: true,
      levels: [],
      subject: { card: { types: SPIRITISH, maxLevel: 3 } },
      steps: [{ do: 'refreshSelf' }],
    },
  ],
  // ---------------------------------------------------------------- ม่วง (BS27)
  แซนด์ดีมอน: [{ kind: 'opponentCostBoost', levels: ALL2, filter: { types: ['ultimate'], minUnder: 1 }, amount: -1, perUnder: true }],
  'อัศวินตกสวรรค์ แอเรียล': [poisonBlade(ALL2, 1)],
  'อัศวินตกสวรรค์ รามิเอล': [poisonBlade(ALL3, 1), { kind: 'trigger', on: 'attack', levels: L23, steps: [when({ opponentHas: under() }, [draw()])] }],
  'นักบวชเทพอสรพิษ พรีสเนค': [
    { kind: 'bounceImmuneAllies', levels: ALL3, filter: { names: ['นักบวชเทพอสรพิษ พรีสเนค'] } },
    {
      kind: 'trigger',
      on: 'lifeLost',
      oppTurnOnly: true,
      attackStepOnly: true,
      levels: ALL3,
      if: { battleAttacker: { types: SPIRIT, minUnder: 1 } },
      steps: [may('ทำลายสปิริตคู่แข่งที่โจมตี (มีการ์ดอยู่ใต้)', [destroy({ types: SPIRIT, minUnder: 1, inBattle: true })])],
    },
    { kind: 'negateOpponentNexus', levels: L23, unlessNamed: [], fewerCoresThanUnder: true },
  ],
  'อัศวินตกสวรรค์ อาริอค': [
    [
      { kind: 'destroyImmune', levels: ALL3, scope: { self: true } },
      { kind: 'bounceImmuneAllies', levels: ALL3, filter: { names: ['อัศวินตกสวรรค์ อาริอค'] } },
    ],
    { kind: 'underCoreTax', levels: L23 },
  ],
  'แม่ทัพเทพนรก วีเน่': [
    { kind: 'handCostSet', levels: ALL2, filter: { types: ['ultimate'], family: VOID_GOD }, cost: 5, if: { ownMainStep: true } },
    { kind: 'trigger', on: 'attack', levels: [2], steps: [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT } }] },
  ],
  'อัศวินตกสวรรค์ อาซาเซล': [
    poisonBlade(ALL3, 2),
    { kind: 'trigger', on: 'attack', levels: L23, steps: [may('ทำลายสปิริต/อัลติเมทคู่แข่งที่มีการ์ดอยู่ใต้ตั้งแต่ 4 ใบ', [destroy(under(4))], { opponentHas: under(4) })] },
  ],
  เดธคิงสเนค: [
    {
      kind: 'handCostSet',
      levels: [],
      self: true,
      filter: {},
      cost: 4,
      if: { allyHas: { types: SPIRIT, anyOf: [{ family: 'ภูตอสรพิษ' }, { family: 'วิญญาณดวงดาว' }] } },
    },
    bravedAttack([2], [{ do: 'removeOpponentCores', count: 1, oneTarget: true, filter: { types: SPIRIT }, per: { selfSymbols: true } } as Step]),
  ],
  'เจ้าหญิงปีศาจ ไบซัค': [
    {
      kind: 'trigger',
      on: 'uTriggerGuarded',
      ownTurnOnly: true,
      attackStepOnly: true,
      levels: U345,
      steps: [{ do: 'returnFromTrash', filter: { types: SPIRIT, color: 'purple', maxCost: 3 } }],
    },
    uTrigger(U45, [{ do: 'returnFromTrash', filter: { types: ['spirit', 'ultimate'], color: 'purple' } }]),
  ],
  'อัลติเมท บาอารัล': [
    { kind: 'trigger', on: 'summon', levels: U345, steps: [{ do: 'levelCostBoostThisTurn', filter: { types: SPIRIT }, amount: 2 }] },
    uTrigger(U45, [{ do: 'removeOpponentCores', count: 3, perPick: 3, filter: { types: SPIRIT } }]),
  ],
  'เกราะดาวผู้พิทักษ์ เอคเลอุส': [
    { kind: 'triggerCounter', levels: [], steps: [destroy({ types: ['ultimate'], inBattle: true, maxCost: 5 })] },
    { kind: 'poisonBladeBoost', levels: [], amount: 1, granted: true },
  ],
  'เกราะดาวมกร เบรฟแคปริคอร์น': [
    { kind: 'trigger', on: 'oppDepleted', granted: true, levels: [], subject: { types: SPIRITISH }, steps: [draw()] },
    { kind: 'trigger', on: 'attack', granted: true, levels: [], steps: [{ do: 'removeOpponentCores', count: 1, filter: { types: ['ultimate'] } }] },
  ],
  'เมืองโบราณแห่งวิญญาณ จูเดคก้า': [
    [
      { kind: 'battleColorlessAllies', levels: ALL2, if: { attackStep: true }, filter: HAS_PB },
      { kind: 'bpStayExhausted', levels: ALL2, if: { attackStep: true }, filter: HAS_PB },
    ],
    { kind: 'trigger', on: 'oppSelfDepleted', levels: [2], steps: [{ do: 'opponentDiscards', count: 1, per: { underCount: true } } as Step] },
  ],
  ไลท์นิ่งพอยซัน: [
    { kind: 'burst', on: 'afterAllyDestroyedByOpponent', steps: [draw(), { do: 'payToUseFlash' }] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'destroyMoveUnder', filter: under(3) }] },
  ],
  'เทพอัศวินทมิฬ เนเมซิส': [
    poisonBlade(ALL3, 2),
    { kind: 'trigger', on: 'attack', levels: L23, steps: [{ do: 'battleLifeIfBlocked', amount: 1, perOpponentUnder: 3 }] },
  ],
};

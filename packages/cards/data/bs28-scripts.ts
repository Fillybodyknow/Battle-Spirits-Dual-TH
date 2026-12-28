/**
 * สคริปต์เอฟเฟกต์ของชุด BS28 (การ์ดพิมพ์ BS37 · "ชุด: BS28")
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i
 *
 * Accel (アクセル) = ability `accel` (action accel · ใช้ได้จากในมือเท่านั้น ไม่ใช่นอกมือ · จ่ายคอสต์ Accel ลดด้วยเจ็มตามปกติ ·
 *   เป็นเอฟเฟกต์ของสปิริต ไม่ใช่การใช้เมจิค: เอฟเฟกต์ห้ามเมจิคห้ามไม่ได้ · จบแล้วการ์ดไปวางนอกมือ = step ภายใน accelDone · อัญเชิญจากนอกมือภายหลังได้)
 * Bombardment (砲撃 · ชื่อจากเจ้าของโปรเจกต์) = เปิดการ์ดจากบนสุดเด็ค
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';
type Color = 'red' | 'purple' | 'green' | 'white' | 'yellow' | 'blue';

/** สปิริต (Brave ที่อยู่เดี่ยวนับเป็นสปิริต) */
const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const SPIRITISH: CardFilter['types'] = ['spirit', 'ultimate', 'brave'];
/** 神皇 */
const EMPEROR = 'จักรพรรดิเทพ';
/** 十冠 */
const CROWN = 'สิบมงกุฎ';
/** 竜皇 */
const DRAGON_EMPEROR = 'จักรพรรดิมังกร';
const EMPEROR_OR_CROWN: CardFilter = { types: SPIRIT, anyOf: [{ family: EMPEROR }, { family: CROWN }] };
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const L2 = [2];
const L23 = [2, 3];
const L3 = [3];
const NO = { label: 'ไม่ใช้', steps: [] as Step[] };
const sealed: Condition = { sealed: true };
const braved: Condition = { selfBraved: true };
const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', ...(cond ? { if: cond } : {}), options: [{ label, steps }, NO] });
const destroy = (filter: CardFilter, count?: number): Step => ({ do: 'destroyChosenOpponent', filter, ...(count ? { count } : {}) });
const draw = (count = 1): Step => ({ do: 'draw', count });
const onAttack = (levels: number[], steps: Step[], cond?: Condition) => ({ kind: 'trigger' as const, on: 'attack' as const, levels, steps, ...(cond ? { if: cond } : {}) });
const onSummon = (levels: number[], steps: Step[]) => ({ kind: 'trigger' as const, on: 'summon' as const, levels, steps });
/** "สีและเจ็มของ...นี้ถือว่าเป็นสี ... ด้วย" */
const alsoColor = (levels: number[], color: Color) => [
  { kind: 'colorAlso' as const, levels, color },
  { kind: 'symbolAlsoColor' as const, levels, color },
];
/** [Accel] คอสต์ N (ลดคอสต์ ...): steps แล้วการ์ดไปนอกมือ (accelDone ใส่ให้ใน action accel) */
const accel = (timing: 'main' | 'flash', cost: number, reduction: Partial<Record<Color, number>>, steps: Step[]) => ({ kind: 'accel' as const, timing, cost, reduction, steps });
const bp = (max: number, types = SPIRIT): CardFilter => ({ types, maxBp: max });
const once = (key: string): Condition => ({ usedFewerThan: { key, max: 1 } });
const MACHINE_MAN = 'มนุษย์จักรกล';
const WARRIOR_SOUL = 'วิญญาณนักรบ';
const DEATH_DRAGON = 'มังกรมรณะ';
/** การ์ดสปิริตที่มี Accel (คีย์เวิร์ด: textHas ไม่นับคำว่า "ที่มี Accel" กลางประโยค) */
const ACCEL_SPIRIT: CardFilter = { types: ['spirit'], textIncludes: ['Accel'] };
const GLORIOUS_SHEEP = 'กลอเรียส-ชีพ';
const SHIELD_TYPES: NonNullable<CardFilter['types']> = ['spirit', 'ultimate', 'nexus', 'magic']; // Ultra Shield ไม่เขียนเบรฟ = ไม่กันเอฟเฟกต์ของเบรฟ (คู่มือทางการ Q&A เบรฟ Q2 · ผู้เล่นแจ้ง 86.8.9: เทพมารเขียวนำสปิริตที่มี Ultra Shield ขึ้นมือไม่ได้) · "ไม่รับผลเอฟเฟกต์ของคู่แข่ง" ทั้งหมด = ALL_SOURCES
/** Ultra Shield: ไม่รับผลเอฟเฟกต์ สปิริต/อัลติเมท/เน็กซัส/เมจิค สีที่ระบุของคู่แข่ง */
/** 想獣 */
const MAYA = 'สัตว์มายา';
/** 漂精 */
const FRUIT = 'แปรรูป';
/** "เมื่อไลฟ์ของเราจะลดลงโดยเอฟเฟกต์ของคู่แข่ง สามารถทิ้งการ์ดนี้ที่วางอยู่นอกมือ เพื่อไลฟ์ไม่ลด" */
const OUTSIDE_GUARD = { kind: 'lifeLossOutsideGuard' as const, levels: [] as number[] };
/** "ในเทิร์นนี้ สปิริตของคู่แข่ง 1 ตัว BP-N · ทำลายสปิริตที่กลายเป็น BP0 จากเอฟเฟกต์นี้" */
const debuff = (amount: number): Step => ({ do: 'debuffChosenOpponent', amount, filter: { types: SPIRIT }, destroyAtZero: true });
/** Mealtiply คอสต์ไม่เกิน N: เปิด 2 ใบ อัญเชิญสปิริต [แปรรูป] คอสต์ไม่เกิน N 1 ใบ ที่เหลือทิ้ง */
const mealtiply = (maxCost: number): Step =>
  may(`Mealtiply: เปิดการ์ดจากบนสุดเด็ค 2 ใบ (อัญเชิญสปิริตเผ่า [แปรรูป] คอสต์ไม่เกิน ${maxCost} 1 ใบ)`, [{ do: 'revealSummon', count: 2, filter: { types: ['spirit'], family: FRUIT, maxCost }, max: 1, rest: 'trash', mealtiply: true }], { deckAtLeast: 1 });
const ultraShield = (levels: number[], colors: Color[], cond?: Condition) => ({ kind: 'effectImmune' as const, levels, scope: 'self' as const, colors, types: SHIELD_TYPES, ...(cond ? { if: cond } : {}) });

export const BS28_SCRIPTS: Record<string, CardScript> = {
  // ---------- แดง ----------
  // BS37-X01: Seal + Bombard (เปิด 2 ใบ · การ์ดจักรพรรดิเทพ/สิบมงกุฎ = ไลฟ์คู่แข่ง 1 เม็ด) + Bombard พลาด = สีแดงทั้งหมด BP+10000
  'สิบสองจักรพรรดิเทพแห่งปีขาล ริโวล-ทีก้า': [
    onAttack(ALL3, [may('Seal: นำ (โซลคอร์) ของสปิริตนี้ไปวางที่ไลฟ์', [{ do: 'seal', from: 'self' }], { soulOnSelf: true })]),
    onAttack(ALL3, [may('Bombardment: เปิดการ์ด 2 ใบจากบนสุดเด็คเรา', [{ do: 'bombard', count: 2, filter: { types: ['spirit'], anyOf: [{ family: EMPEROR }, { family: CROWN }] } }], { deckAtLeast: 1 })], sealed),
    { kind: 'trigger', on: 'bombardMissed', levels: L23, if: sealed, steps: [{ do: 'buffAllies', amount: 10000, filter: { color: 'red' } }] },
  ],
  // BS37-XX01: จ่ายคอสต์เดิม = ทำลายสปิริต/อัลติเมททั้งหมด (ทั้งสองฝ่าย) ยกเว้นตัวเอง · Lv3 ระหว่าง Seal ไม่รับผลเอฟเฟกต์คู่แข่ง
  'มังกรต้นกำเนิดแห่งเพลิง อามาเทราสึ': [
    onSummon(ALL3, [{ do: 'when', if: { paidOriginalCost: true }, steps: [{ do: 'destroyAllBoth', filter: { types: SPIRITISH, notSelf: true } }] }]),
    { kind: 'effectImmune', levels: L3, scope: 'self', if: sealed },
  ],
  'ฮาคุบิชินโดรน': [alsoColor(ALL2, 'white')],
  // BS37-R002: ไม่แสดงผลซ้ำซ้อน = เนโรหลายใบจั่วครั้งเดียวต่อการอัญเชิญ · บรรทัด 2 = เสื่อมสภาพสปิริตนี้แทนคอสต์จากรีเสิร์ฟสูงสุด 3 (action summon exhaustForPay)
  'ราชามังกรคลั่ง เนโร-ดรากดิอุส': [
    { kind: 'trigger', on: 'allySummoned', subject: { types: ['spirit'], family: DRAGON_EMPEROR, other: true }, ownTurnOnly: true, mainStepOnly: true, noStack: true, levels: ALL3, steps: [draw()] },
    { kind: 'exhaustPaysCost', levels: L23, filter: { types: ['spirit'], family: DRAGON_EMPEROR }, amount: 3 },
  ],
  'สมิงลำดับที่หนึ่ง แคนนอน-พูม่า': [
    alsoColor(ALL3, 'white'),
    { kind: 'trigger', on: ['attack', 'block'], levels: ALL3, steps: [draw()] },
    { kind: 'bombardCount', levels: L23, count: 3, if: { all: [sealed, { ownAttackStep: true }] } },
  ],
  สปิโนสเลกเกอร์: [accel('flash', 4, { red: 2 }, [{ do: 'buffAllies', amount: 5000 }])],
  'สมิงลำดับที่เก้า แอคเซลเอดจ์': [
    accel('flash', 5, { red: 2, white: 2 }, [
      may('ทำลายสปิริต BP ไม่เกิน 6000 ของคู่แข่ง 1 ตัว: จั่วการ์ด 1 ใบ', [destroy(bp(6000)), { do: 'ifDestroyed', filter: { opponent: true }, steps: [draw()] }], { opponentHas: bp(6000) }),
    ]),
    onSummon(ALL3, [destroy({ types: ['nexus'] })]),
  ],
  'อสนีสีคราม เคราวนอส': [
    onAttack(ALL3, [may('เลือกระบุสปิริต/อัลติเมทของคู่แข่ง 1 ตัวที่จะโจมตี', [{ do: 'chooseBlockers', direct: true, filter: { types: SPIRITISH } }], { opponentHas: { types: SPIRITISH } })]),
    onAttack(L23, [{ do: 'atBattleEnd', steps: [{ do: 'opponentLifeToReserve', count: 1 }] }]),
  ],
  // BS37-C007: "ผู้รวมร่าง BP+" ของสปิริตรวมร่างคู่แข่งเป็น 0 (ในเทิร์นนี้ = ตีความจากเอฟเฟกต์ตอนอัญเชิญที่ไม่บอกระยะเวลา · เจ้าของโปรเจกต์ตรวจ)
  'สมิงลำแสง เลเซอร์-เลออน': [
    onSummon(ALL2, [{ do: 'oppBraveBpZeroNow' }, destroy(bp(6000))]),
    { kind: 'oppBraveBpZero', levels: L2, if: { ownAttackStep: true } },
  ],
  'สมิงลำดับที่สาม บลาสต์ไทเกอร์': [],
  'สมิงดำลำดับที่เก้า บลัดดี้เซเบอร์': [
    { kind: 'burst', on: 'afterLifeLost', steps: [destroy(bp(12000)), { do: 'summonThisFree' }] },
    onAttack(L23, [
      may('ทำลายสปิริต BP ไม่เกิน 6000 ของคู่แข่ง 2 ตัว', [destroy(bp(6000), 2), { do: 'symbolThisTurn', color: 'red', count: 1, per: { destroyedByThis: true }, untilBattleEnd: true }], { opponentHas: bp(6000) }),
    ]),
  ],
  'สมิงลำดับที่เจ็ด โกลเด้น-แอคเซล-ไทเกอร์': [
    accel('flash', 4, { red: 3, white: 1 }, [
      may('ทำลายสปิริต BP ไม่เกิน 5000 ของคู่แข่ง 1 ตัว', [destroy(bp(5000)), { do: 'ifDestroyed', filter: { opponent: true }, steps: [{ do: 'refreshChosenAlly', filter: EMPEROR_OR_CROWN }] }], { opponentHas: bp(5000) }),
    ]),
    {
      kind: 'trigger',
      on: ['attack', 'block'],
      levels: L2,
      if: braved,
      steps: [
        may('ทำลายสปิริต BP ไม่เกิน 10000 ของคู่แข่ง 1 ตัว: ฟื้นสภาพสปิริตนี้', [{ do: 'markOnce', key: 'golden' }, destroy(bp(10000)), { do: 'ifDestroyed', filter: { opponent: true }, steps: [{ do: 'refreshSelf' }] }], { all: [once('golden'), { opponentHas: bp(10000) }] }),
      ],
    },
  ],
  'ยาบุซาเมะ-ดราก้อน': [
    onSummon(ALL2, [destroy(bp(12000, SPIRITISH))]),
    onAttack(L2, [may('ส่ง (โซลคอร์) ของสปิริตนี้ลงแทรช: ทำลายสปิริต/อัลติเมท BP ไม่เกิน 20000 ของคู่แข่ง 1 ตัว', [{ do: 'soulToTrash' }, destroy(bp(20000, SPIRITISH))], { all: [{ soulOnSelf: true }, { opponentHas: bp(20000, SPIRITISH) }] })], braved),
  ],
  'มังกรเร่งความเร็วลำดับที่เจ็ด เทอร์บิวเลนซ์': [
    accel('main', 4, { red: 2 }, [draw(2)]),
    onSummon(ALL2, [{ do: 'summonFromHandFree', filter: { types: ['spirit'], withShown: true, shownOnly: true, textIncludes: ['Accel'] }, max: 99 }]),
    onAttack(L2, [destroy(bp(15000))]),
  ],
  'นักรบเร่งความเร็ว ริโวล-เรด': [
    accel('main', 3, { red: 2 }, [
      may('เปิดการ์ด 3 ใบจากบนสุดเด็คเรา: การ์ดที่มี Accel ขึ้นมือ', [{ do: 'revealTakeAll', count: 3, filter: { textIncludes: ['Accel'] }, rest: 'bottom' }], { deckAtLeast: 1 }),
    ]),
    onAttack(L23, [{ do: 'draw', count: 1, per: { alliesDistinctNames: { types: ['spirit'], nameIncludes: ['นักรบเร่งความเร็ว'] } } }]),
  ],
  // BS37-R072 อิมาจินเบรฟ (ไม่เสื่อมสภาพ/โจมตี/ป้องกันไม่ได้ = กติกาใน engine)
  เทพมารหมี: [
    { kind: 'cannotAttack', levels: [1] },
    { kind: 'trigger', on: 'attack', levels: [], steps: [{ do: 'mustBlock' }] },
    { kind: 'trigger', on: 'attack', levels: [], steps: [{ do: 'bounceOpponent', filter: bp(5000) }, { do: 'voidCore', to: 'ally', count: 1 }] },
  ],

  // ---------- ขาว ----------
  คิโนกนาทูส: [accel('flash', 2, { white: 1, red: 1 }, [{ do: 'buffAllies', amount: 3000 }])],
  เอพิการ์อุรุส: [
    { kind: 'extraSymbol', levels: ALL2, if: { ownMainStep: true }, color: 'red', count: 1 },
    ultraShield(L2, ['purple', 'blue'], sealed),
  ],
  'สมิงจักรกลลำดับที่สิบ กรอสโซ-เทริอุมัน': [
    { kind: 'blockWhileExhausted', levels: ALL2, allies: { types: SPIRIT, family: CROWN } },
    // "แอทแท็คสเต็ปของผู้เล่นทุกคน: …ไม่รับผลเอฟเฟกต์เบิร์สของคู่แข่ง" (burstOnly = เอฟเฟกต์ที่กำลังทำงานเป็นเบิร์ส)
    { kind: 'effectImmune', levels: L2, if: { attackStep: true }, scope: { own: { types: SPIRIT, family: CROWN } }, burstOnly: true },
  ],
  'นักรบสมิงจักรกลลำดับที่หก โซลิด-ฟัลโก': [
    accel('main', 4, { white: 2 }, [{ do: 'revealSummon', count: 2, filter: { types: ['spirit', 'ultimate'], family: MACHINE_MAN }, max: 1, rest: 'bottom' }]),
    { kind: 'effectImmune', levels: L2, scope: 'self', types: ['magic'] },
  ],
  'ซามูไรเครื่องกล E-นาโอมาสะ': [accel('flash', 4, { white: 2 }, [{ do: 'endAttackStepAfterBattle' }])],
  'มนุษย์จักรกลลำดับที่หก เชพเพิร์ดดอล': [accel('flash', 5, { white: 2, red: 1 }, [{ do: 'lifeShieldThisTurn', minCost: 4 }])],
  'นักรบสมิงจักรกลลำดับที่หก บล็อกเคด-ไทเกอร์': [
    alsoColor(ALL3, 'red'),
    { kind: 'trigger', on: 'oppAttack', levels: ALL3, subject: { types: SPIRIT }, steps: [may('ฟื้นสภาพสปิริตนี้', [{ do: 'refreshSelf' }])] },
    ultraShield(L23, ['red', 'purple', 'green', 'white']),
  ],
  'ไดโนเสาร์จักรกล บราคิออกซ์': [
    ultraShield(ALL2, ['red', 'purple', 'blue']),
    { kind: 'trigger', on: 'allySummoned', levels: L2, ownTurnOnly: true, mainStepOnly: true, subject: { types: ['spirit'], textIncludes: ['Accel'] }, steps: [{ do: 'voidCore', to: 'self', count: 1 }] },
  ],
  'ไดโนเสาร์จักรกลลำดับที่สี่ ไดโนนิค-วอล์คเกอร์': [
    accel('flash', 5, { white: 3 }, [{ do: 'bounceOpponent', filter: { types: SPIRITISH } }]),
    onSummon(ALL3, [
      may('เปิดการ์ด 5 ใบจากบนสุดเด็คเรา: การ์ดเบรฟ และการ์ดสปิริตเผ่า [จักรพรรดิเทพ] อย่างละ 1 ใบขึ้นมือ', [{ do: 'revealPickEach', count: 5, filters: [{ types: ['brave'] }, { types: ['spirit'], family: EMPEROR }] }], { deckAtLeast: 1 }),
    ]),
  ],
  'ไดโนเสาร์จักรกล ไทรเซร่า-วีเคิล': [
    onAttack(ALL2, [
      may('นำสปิริตของคู่แข่ง 1 ตัวกลับขึ้นมือ (แล้วนำสปิริตที่มี Accel ของเรา 1 ตัวกลับขึ้นมือ)', [
        { do: 'bounceOpponent', filter: { types: SPIRIT } },
        { do: 'ifBounced', steps: [{ do: 'returnOwnToHand', filter: { types: ['spirit'], textIncludes: ['Accel'] } }] },
      ], { opponentHas: { types: SPIRIT } }),
    ]),
    { kind: 'trigger', on: ['attack', 'block'], levels: L2, if: { all: [braved, once('tricera')] }, steps: [{ do: 'markOnce', key: 'tricera' }, { do: 'refreshSelf' }] },
  ],
  'เทพยักษ์จักรกล สไลด์-เกิร์ม': [
    ultraShield(ALL3, ['red', 'purple', 'white', 'blue']),
    { kind: 'blockWhileExhausted', levels: ALL3 },
    { kind: 'trigger', on: ['attack', 'block'], levels: L23, steps: [{ do: 'atBattleEnd', steps: [{ do: 'bounceOpponent', filter: { types: SPIRIT } }] }] },
  ],
  // BS37-R047: การ์ดในมือ · "ถูกทำลาย/กลับขึ้นมือหรือเด็คโดยคู่แข่ง" (ทำลายรวมการเทียบ BP · กลับ = เอฟเฟกต์ของคู่แข่ง)
  'กลอเรียส-ชีพ -โหมดมนุษย์จักรกล-': [
    [
      { kind: 'trigger', zone: 'hand', on: 'allyDestroyed', levels: [], subject: { types: SPIRIT, nameIncludes: [GLORIOUS_SHEEP], byOpponent: true }, steps: [may('อัญเชิญการ์ดนี้ไม่จ่ายคอสต์', [{ do: 'summonCardFree', which: 'self' }])] },
      { kind: 'trigger', zone: 'hand', on: 'allyReturnedByOpponent', levels: [], subject: { types: SPIRIT, nameIncludes: [GLORIOUS_SHEEP] }, steps: [may('อัญเชิญการ์ดนี้ไม่จ่ายคอสต์', [{ do: 'summonCardFree', which: 'self' }])] },
    ],
    [
      { kind: 'blockWhileExhausted', levels: L2 },
      { kind: 'forceAttack', levels: L2, filter: { types: SPIRIT, maxBp: 15000 } },
    ],
  ],
  'ไดโนเสาร์จักรกลลำดับที่แปด เทอร์โบเร็กซ์': [
    accel('flash', 6, { white: 3 }, [
      {
        do: 'chooseOne',
        options: [
          { label: 'นำสปิริต/อัลติเมทของคู่แข่ง 1 ตัวกลับไปไว้บนสุดเด็ค', steps: [{ do: 'bounceOpponent', filter: { types: SPIRITISH }, to: 'deckTop' }] },
          { label: 'นำสปิริต/อัลติเมทของคู่แข่ง 1 ตัวกลับไปไว้ใต้สุดเด็ค', steps: [{ do: 'bounceOpponent', filter: { types: SPIRITISH }, to: 'deckBottom' }] },
        ],
      },
    ]),
    { kind: 'trigger', on: 'allyAttack', levels: L23, ownTurnOnly: true, subject: { types: SPIRIT, families: [EMPEROR, CROWN] }, steps: [{ do: 'bounceOpponent', filter: { types: SPIRIT }, to: 'deckTop' }] },
  ],
  // BS37-R075 อิมาจินเบรฟ: "สามารถ X, เพื่อ Y" = ทำได้ทั้งสองท่อน
  เทพมารโขกหัว: [
    { kind: 'cannotAttack', levels: [1] },
    { kind: 'trigger', on: 'attack', levels: [], steps: [may('ทำลายสปิริต/อัลติเมทคอสต์ไม่เกิน 6 ของคู่แข่ง 1 ตัว: วางคอร์วอยด์ 1 เม็ดบนสปิริตของเรา', [destroy({ types: SPIRITISH, maxCost: 6 }), { do: 'ifDestroyed', filter: { opponent: true }, steps: [{ do: 'voidCore', to: 'ally', count: 1 }] }], { opponentHas: { types: SPIRITISH, maxCost: 6 } })] },
    { kind: 'trigger', on: 'attack', levels: [], steps: [may('นำสปิริต/อัลติเมทคอสต์ตั้งแต่ 7 ของคู่แข่ง 1 ตัวกลับขึ้นมือ: วางคอร์วอยด์ 1 เม็ดบนสปิริตของเรา', [{ do: 'bounceOpponent', filter: { types: SPIRITISH, minCost: 7 } }, { do: 'ifBounced', steps: [{ do: 'voidCore', to: 'ally', count: 1 }] }], { opponentHas: { types: SPIRITISH, minCost: 7 } })] },
  ],

  // ---------- ฟ้า ("นอกมือ" = 手元 · การ์ดสปิริตที่มี Accel = ACCEL_SPIRIT) ----------
  'เจ้าชายยักษ์ ลักษมณะ': [
    { kind: 'outsideSymbol', levels: [] },
    accel('main', 3, { blue: 2 }, [draw(2), { do: 'discard', count: 2 }]),
  ],
  'เจ้าชายยักษ์ ศัตรุฆนะ': [
    { kind: 'outsideSymbol', levels: [] },
    accel('flash', 3, { blue: 2 }, [destroy({ types: SPIRIT, maxCost: 4 })]),
  ],
  'เจ้าหญิงยักษ์ สีดา': [
    onSummon(ALL3, [{ do: 'voidCore', to: 'ally', count: 1, spread: true, per: { outsideCards: ACCEL_SPIRIT, div: 2 } }]),
    { kind: 'blockUnblockable', levels: L23, if: { oppTurn: true }, allies: { types: SPIRIT, family: WARRIOR_SOUL } },
  ],
  'สัตว์ดีเดือดลำดับที่หก โยโรอิไซเดอร์': [accel('main', 4, { blue: 3 }, [draw(3), { do: 'discard', count: 2 }])],
  นามาเคล: [
    { kind: 'millBoost', levels: ALL2, amount: 1, perOutside: ACCEL_SPIRIT, noStack: true, anySource: true },
    { kind: 'trigger', on: 'endStep', levels: L2, steps: [{ do: 'mill', count: 1 }] },
  ],
  'เจ้าชายยักษ์ ภรตะ': [{ kind: 'staticBp', levels: ALL2, scope: { self: true }, amount: 3000, perOutside: ACCEL_SPIRIT }],
  อิโบอิโนะคอง: [
    // "เบรฟที่รวมร่างอยู่ของคู่แข่งถือว่าคอสต์ 0" มีผลระหว่างเอฟเฟกต์นี้ (ทำลายคอสต์ไม่เกิน 4 นับคอสต์แบบไม่รวมเบรฟ)
    onAttack(ALL2, [{ do: 'oppBraveCostZeroNow' }, destroy({ types: SPIRIT, maxCost: 4 })]),
    { kind: 'handCostDelta', levels: L2, filter: { types: ['magic'] }, delta: 1, oppOnly: true, perOutside: ACCEL_SPIRIT, if: { ownAttackStep: true } },
  ],
  'เอเลแฟนต์-เกียร์': [],
  'สัตว์แปลกประหลาดลำดับที่แปด คุโรเฮียวซัน': [
    onSummon(ALL2, [
      may('เปิดการ์ด 5 ใบจากบนสุดเด็คเรา: การ์ดเบรฟ และการ์ดสปิริตเผ่า [จักรพรรดิเทพ] อย่างละ 1 ใบขึ้นมือ', [{ do: 'revealPickEach', count: 5, filters: [{ types: ['brave'] }, { types: ['spirit'], family: EMPEROR }] }], { deckAtLeast: 1 }),
    ]),
    {
      kind: 'trigger',
      on: 'allyAttack',
      levels: L2,
      ownTurnOnly: true,
      if: braved,
      subject: { braved: true },
      steps: [{ do: 'mill', count: 2 }, { do: 'when', if: { milledByThisMatch: { types: ['magic'] } }, steps: [{ do: 'opponentNoMagicThisTurn' }] }],
    },
  ],
  'เจ้าชายยักษ์ รามะ': [
    accel('flash', 6, { blue: 3 }, [destroy({ types: SPIRITISH, highestCost: true })]),
    { kind: 'unblockableByCost', levels: L23, attacker: { types: SPIRIT, family: WARRIOR_SOUL }, maxCost: 4 },
  ],
  'ยักษ์นก ชฏายุ': [
    accel('flash', 5, { blue: 2, yellow: 1 }, [destroy({ types: SPIRIT, maxCost: 5 })]),
    onSummon(ALL2, [{ ...destroy({ types: SPIRIT, maxCost: 6 }), per: { outsideCards: ACCEL_SPIRIT } } as Step]),
  ],
  'ขุนพลสวรรค์ อินทรา': [
    { kind: 'handCostPer', levels: [], self: true, filter: {}, per: ACCEL_SPIRIT, delta: -2, perOutside: true },
    onSummon(ALL2, [{ do: 'opponentTotalBp', maxTotal: 12, action: 'destroy', metric: 'cost', filter: { types: SPIRIT } }]),
    onAttack(L2, [
      may('ทำลายสปิริตของคู่แข่งที่มีคอสต์ไม่เกินคอสต์ของสปิริตนี้ 1 ตัว: ไลฟ์คู่แข่ง 1 เม็ดลงรีเสิร์ฟ', [
        { ...destroy({ types: SPIRIT }), costFrom: 'self' } as Step,
        { do: 'ifDestroyed', filter: { opponent: true }, steps: [{ do: 'opponentLifeToReserve', count: 1 }] },
      ], { opponentHas: { types: SPIRIT } }),
    ]),
  ],
  // BS37-X06: Soul Burst "หลังจาก [เมื่อสปิริตนี้ถูกอัญเชิญ] ของคู่แข่งทำงาน" · ถ้าเป็นเทิร์นของคู่แข่ง เทิร์นนั้นจบ (ไม่มีเอนด์สเต็ป · ตีความไว้)
  'เทพผู้พิทักษ์ วิชูเทน': [
    { kind: 'burst', soul: true, on: 'afterOpponentSummonEffect', spiritsOnly: false, steps: [{ do: 'summonThisFree' }, { do: 'endTurnIfOpponent' }] },
    { kind: 'burstMagicBan', levels: ALL2, mode: 'outsideCost', outsideFilter: ACCEL_SPIRIT, magicOnly: true, bothPlayers: true },
    {
      kind: 'trigger',
      on: ['attack', 'block'],
      levels: L2,
      steps: [may('นำการ์ดสปิริตสีฟ้าที่มี Accel นอกมือของเรา 1 ใบกลับขึ้นมือ: ฟื้นสภาพสปิริตนี้', [{ do: 'outsideToHand', filter: { ...ACCEL_SPIRIT, color: 'blue' } }, { do: 'refreshSelf' }], { outsideHas: { ...ACCEL_SPIRIT, color: 'blue' } })],
    },
  ],
  // BS37-R077 อิมาจินเบรฟ
  เทพมารช้าง: [
    { kind: 'cannotAttack', levels: [1] },
    { kind: 'trigger', on: 'attack', levels: [], steps: [{ ...destroy({ types: SPIRIT, maxCost: 4 }), costPlusPer: { per: { outsideCards: ACCEL_SPIRIT }, amount: 1 } } as Step] },
    // ไม่บอกระยะเวลา = จนจบการต่อสู้นี้ (เจ้าของโปรเจกต์กำหนด)
    { kind: 'trigger', on: 'attack', levels: [], steps: [{ do: 'accelCostDownThisBattle', amount: 1 }] },
  ],

  // ---------- ม่วง ----------
  ครูเซเดอร์ดราก้อน: [accel('flash', 4, { purple: 2 }, [{ do: 'removeOpponentCores', count: 2, oneTarget: true, filter: { types: SPIRIT }, to: 'reserve' }])],
  มิสต์แบท: [
    // "หลังจากเอฟเฟกต์ Accel ของเราทำงาน" (accelDone) · ไม่แสดงผลซ้ำซ้อน
    { kind: 'trigger', on: 'allyAccelResolved', levels: ALL2, noStack: true, steps: [may('นำคอร์ 1 เม็ดจากรีเสิร์ฟไปวางที่ไลฟ์เรา', [{ do: 'reserveToLife', count: 1 }], { reserveAtLeast: 1, normalOnly: true })] },
  ],
  'อสูรงาม อาระ': [accel('flash', 3, { purple: 2 }, [draw(1)]), onSummon(ALL2, [{ do: 'draw', count: 1, per: { outsideCards: ACCEL_SPIRIT } }])],
  'ราชามังกรสิงห์มรณะ ริชาร์ดที่ 1': [
    {
      kind: 'trigger',
      on: 'destroyed',
      levels: ALL3,
      steps: [may('นำคอร์ 1 เม็ดบนสปิริต/รีเสิร์ฟของคู่แข่งไปแทรช: สปิริตนี้คงอยู่บนฟิลด์ (เสื่อมสภาพ)', [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT }, withReserve: true, to: 'trash' }, { do: 'ifCoresRemoved', steps: [{ do: 'staySelfFromWaiting', voidCores: 0, exhausted: true }] }])],
    },
    // "เมื่อสปิริตนี้โจมตี: เมื่อ…ถูกทำลาย/สูญสลายด้วยเอฟเฟกต์ Accel ของเรา" = ระหว่างการโจมตีของสปิริตนี้
    { kind: 'trigger', on: ['oppDestroyed', 'oppDepleted'], levels: L23, ownTurnOnly: true, if: { selfInBattle: true }, subject: { byAccel: true }, steps: [{ do: 'opponentLifeToReserve', count: 1 }] },
  ],
  'มังกรสี่อัศวินลำดับที่ห้า แบล็คไรเดอร์': [
    accel('flash', 5, { purple: 3 }, [{ do: 'summonFromTrashFree', filter: { types: ['spirit'], family: DEATH_DRAGON } }]),
    onSummon(ALL3, [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT }, to: 'reserve' }]),
  ],
  'อสูรสงคราม นาซาโรค': [{ kind: 'trigger', on: 'destroyed', levels: ALL3, steps: [{ do: 'outsideToHand', filter: ACCEL_SPIRIT, orTrash: true }] }],
  มิสต์ไวเวิร์น: [],
  ครูเซเดอร์เจเนรัส: [
    accel('flash', 3, { purple: 2 }, [{ do: 'opponentDestroysOwn', filter: { types: SPIRIT } }, { do: 'destroyOwn', filter: { types: SPIRIT } }]),
    onSummon(ALL2, [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT }, to: 'reserve', per: { outsideCards: ACCEL_SPIRIT } }]),
  ],
  'มังกรอัศวินกางเขน ครูเซดัส': [
    onSummon(ALL2, [
      may('เปิดการ์ด 5 ใบจากบนสุดเด็คเรา: การ์ดเบรฟ และการ์ดสปิริตเผ่า [จักรพรรดิเทพ] อย่างละ 1 ใบขึ้นมือ', [{ do: 'revealPickEach', count: 5, filters: [{ types: ['brave'] }, { types: ['spirit'], family: EMPEROR }] }], { deckAtLeast: 1 }),
    ]),
    {
      kind: 'trigger',
      on: 'destroyedByOpponent',
      levels: L2,
      if: braved,
      steps: [{ do: 'removeOpponentCores', count: 2, oneTarget: true, filter: { types: SPIRIT }, to: 'reserve' }, { do: 'opponentLifeToReserve', count: 1, per: { depletedByThis: { types: SPIRIT } } }],
    },
  ],
  'มังกรเกราะบิน สตีลฮอร์นดราก้อน': [onSummon(ALL3, [{ do: 'coresOffEverySpirit', downTo: 1, to: 'reserve', opponentOnly: true }])],
  'อสูรสงคราม มุลซิเอลา': [
    { kind: 'millCostReduce', max: 3, outsideOnly: true },
    accel('flash', 6, { purple: 3 }, [{ do: 'destroyAllOpponent', filter: { types: SPIRITISH, maxCores: 3 } }]),
  ],
  'จอมเวทหกยมโลก ชามีราม': [
    { kind: 'trigger', on: 'destroyed', levels: ALL3, steps: [may('นำสปิริตนี้กลับขึ้นมือ: ทิ้งการ์ดในมือคู่แข่ง 1 ใบโดยไม่ดู', [{ do: 'selfFromTrashToHand', then: [{ do: 'opponentRandomDiscard', count: 1 }] }])] },
    // ระหว่างที่สปิริตของเราที่รวมร่างกับเบรฟเผ่า [อิมาจิน] โจมตี: ป้องกันได้ต่อเมื่อส่งคอร์ทั้งหมดของสปิริตตัวเอง 1 ตัวลงแทรช
    { kind: 'trigger', on: 'allyAttack', levels: L23, ownTurnOnly: true, if: braved, subject: { bravedFamily: 'อิมาจิน' }, steps: [{ do: 'blockTax', reserveToTrash: 0, spiritAllCores: true }] },
  ],
  'มังกรต้นกำเนิดแห่งสีม่วง อิชู-บารัม': [
    {
      kind: 'trigger',
      on: 'ownAttackStepStart',
      levels: ALL3,
      steps: [{ do: 'summonFromTrashBudget', filter: { types: ['spirit', 'brave'], color: 'purple' }, budget: 6, noTriggers: true }],
    },
    { kind: 'effectImmune', levels: L3, if: sealed, scope: 'self' },
  ],
  // BS37-R073 อิมาจินเบรฟ
  เทพมารมังกรร้าย: [
    { kind: 'cannotAttack', levels: [1] },
    { kind: 'trigger', on: 'attack', levels: [], steps: [may('อัญเชิญไม่จ่ายคอสต์การ์ดสปิริตคอสต์ไม่เกิน 4 ในมือเรา 1 ใบ', [{ do: 'summonFromHandFree', filter: { types: ['spirit'], maxCost: 4 } }], { handHas: { types: ['spirit'], maxCost: 4 } })] },
    { kind: 'trigger', on: 'attack', levels: [], steps: [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT }, to: 'reserve' }, draw(1)] },
  ],

  // ---------- เขียว ----------
  ชาทรันเนอร์: [],
  'มนุษย์ผึ้ง ฮาราอากะ-บี': [{ kind: 'quick' }, { kind: 'staticBp', levels: ALL2, if: sealed, scope: { self: true }, amount: 5000 }],
  // "Flash แอทแท็คสเต็ปของผู้เล่นทุกคน: การ์ดนี้ที่อยู่นอกมือ อัญเชิญด้วยคอร์จากรีเสิร์ฟ" = Quick เฉพาะนอกมือ ในแอทแท็คสเต็ป
  โรดบาซิลี: [
    { kind: 'quick', outsideOnly: true, attackStepOnly: true },
    accel('flash', 3, { green: 2 }, [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }]),
  ],
  ฮิลส์บีเทิล: [
    { kind: 'quick' },
    onSummon(ALL2, [
      {
        do: 'summonFromHandFree',
        filter: { types: ['spirit'], color: 'green', withShown: true, shownOnly: true, textIncludes: ['Accel'] },
        then: [{ do: 'voidCore', to: 'ally', count: 2, spread: true }],
      },
    ]),
  ],
  'มนุษย์ผึ้ง รุริมอน-บี': [
    { kind: 'quick', outsideOnly: true, attackStepOnly: true },
    accel('flash', 2, { green: 1 }, [{ do: 'buffChosen', amount: 5000, ally: true, filter: { types: SPIRIT } }]),
  ],
  'นินจาไฮคาระ บาร์บาริฮอปเปอร์': [
    accel('flash', 3, { green: 2 }, [{ do: 'lifeOnWinChosenThisTurn', filter: { types: SPIRIT } }]),
    { kind: 'trigger', on: ['attack', 'block'], levels: L2, steps: [may('นำสปิริตนี้กลับขึ้นมือ: ฟื้นสภาพสปิริตของเรา 1 ตัว', [{ do: 'returnSelfToHand', then: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT } }] }])] },
  ],
  'วิลลี่-โคโยตี้': [
    onAttack(ALL3, [{ do: 'voidCore', to: 'self', count: 1 }]),
    { kind: 'trigger', on: 'allyAccelResolved', levels: L23, steps: [{ do: 'refreshSelf' }] },
  ],
  // [Quick Seal] แบบเกล-ฟีนิกซ์: ระหว่าง Seal หลังอัญเชิญด้วย Quick อัญเชิญ "เกล-ฟีนิกซ์" จากมือได้
  'อัศวินลำดับที่แปด อาคาโอไนท์': [
    {
      kind: 'quick',
      then: [{ do: 'when', if: sealed, steps: [may('อัญเชิญ "เกล-ฟีนิกซ์" ในมือไม่จ่ายคอสต์', [{ do: 'summonFromHandFree', filter: { types: ['spirit'], nameIncludes: ['เกล-ฟีนิกซ์'] } }], { handHas: { types: ['spirit'], nameIncludes: ['เกล-ฟีนิกซ์'] } })] }],
    },
  ],
  'อัศวินลำดับที่สี่ เฮฟวี่ควิก': [
    {
      kind: 'burst',
      soul: true,
      on: 'afterAllyDestroyedByOpponent',
      steps: [
        { do: 'summonFromHandFree', filter: { types: ['brave'] } },
        { do: 'summonFromHandFree', filter: { types: ['spirit'], family: 'กรงเล็บวิหค' } },
        { do: 'summonThisFree' },
      ],
    },
    { kind: 'trigger', on: ['attack', 'block'], levels: L2, if: braved, steps: [{ do: 'voidCore', to: 'ally', count: 2, spread: true }] },
  ],
  'ราชาผึ้งสีคราม โอเซโบ-เอ': [
    accel('flash', 4, { green: 2 }, [{ do: 'exhaustOpponent', count: 2, filter: { types: SPIRIT } }]),
    onSummon(ALL2, [
      {
        do: 'chooseOne',
        options: [
          { label: 'นำคอร์ 3 เม็ดจากวอยด์ มาวางบนสปิริตของเรา', steps: [{ do: 'voidCore', to: 'ally', count: 3, spread: true }] },
          { label: 'นำสปิริตของคู่แข่งที่เสื่อมสภาพ 3 ตัวกลับขึ้นมือ', if: { opponentHas: { types: SPIRIT, state: 'exhausted' } }, steps: [{ do: 'bounceOpponent', count: 3, filter: { types: SPIRIT, state: 'exhausted' } }] },
        ],
      },
    ]),
    onAttack(L2, [{ do: 'when', if: once('oseibo'), steps: [{ do: 'markOnce', key: 'oseibo' }, { do: 'refreshSelf' }] }]),
  ],
  'วิหคลำดับที่สิบ วาตาริอัลบา': [onSummon(ALL3, [{ do: 'voidCore', to: 'self', count: 3 }, { do: 'when', if: sealed, steps: [{ do: 'voidCore', to: 'self', count: 2 }] }])],
  'อัศวินลำดับที่สอง ฮาร์เปอร์-กอร์นิส': [accel('flash', 5, { green: 3 }, [{ do: 'exhaustOpponent', count: 3, filter: { types: SPIRIT } }])],
  'นักรบเร่งความเร็ว เกล-กรีน': [
    accel('main', 3, { green: 2 }, [
      may('เปิดการ์ด 3 ใบจากบนสุดเด็คเรา: การ์ดที่มี Accel ขึ้นมือ', [{ do: 'revealTakeAll', count: 3, filter: { textIncludes: ['Accel'] }, rest: 'bottom' }], { deckAtLeast: 1 }),
    ]),
    onSummon(ALL2, [{ do: 'voidCore', to: 'self', count: 1, per: { alliesDistinctNames: { types: ['spirit'], nameIncludes: ['นักรบเร่งความเร็ว'] } } }]),
  ],
  // BS37-X03: การ์ดในมือ แอทแท็คสเต็ปของเรา คู่แข่งใช้เมจิค → ก่อนเอฟเฟกต์นั้นทำงาน ใช้ Accel (คอสต์ 5 ลดด้วยเจ็ม) ให้เมจิคนั้นไร้ผล
  'วิหคเร่งความเร็วลำดับที่สิบ แอร์อีเรเซอร์': [
    {
      kind: 'trigger',
      zone: 'hand',
      on: 'oppMagicUse',
      levels: [],
      ownTurnOnly: true,
      attackStepOnly: true,
      steps: [may('ใช้ Accel (คอสต์ 5): เอฟเฟกต์ของเมจิคนั้นไร้ผล', [{ do: 'accelFromHand', cost: 5, reduction: { green: 2, white: 2 }, then: [{ do: 'negateSubjectMagic' }] }])],
    },
    onSummon(ALL2, [{ do: 'exhaustOpponent', count: 2, filter: { types: SPIRITISH } }]),
  ],
  // BS37-R074 อิมาจินเบรฟ
  เทพมารด้วง: [
    { kind: 'cannotAttack', levels: [1] },
    { kind: 'trigger', on: 'attack', levels: [], steps: [{ do: 'buffSelf', amount: 5000, untilBattleEnd: true }, draw(1)] },
    { kind: 'trigger', on: 'attack', levels: [], steps: [{ do: 'opponentNoBurstThisTurn', whileBravedAttacking: true }] },
  ],
  // ---------- เหลือง ----------
  // BS37-C048 ไม่มีเอฟเฟกต์
  'วานรขาว ชาราบะ': [],
  // "เมื่อไลฟ์ของเราจะลดลงโดยเอฟเฟกต์ของคู่แข่ง ทิ้งการ์ดนี้ที่วางอยู่นอกมือ" = lifeLossOutsideGuard (ไม่รวมการโจมตีเข้าไลฟ์)
  เรซซิ่งเพนตัน: [OUTSIDE_GUARD, accel('flash', 4, { yellow: 2 }, [{ do: 'symbolsZeroChosen', filter: { types: SPIRITISH } }])],
  // Accel "ตอนตัดสินผลการต่อสู้" ไม่บอกระยะเวลา = การต่อสู้นี้ (ใช้นอกการต่อสู้ = ไม่มีผล)
  'วานรเพลิงลำดับที่เก้า นีลา': [
    accel('flash', 3, { yellow: 2 }, [{ do: 'battleReverseBp' }]),
    { kind: 'trigger', on: ['attack', 'block'], levels: L23, steps: [debuff(5000)] },
  ],
  'วานรวารีลำดับที่ห้า สุเชนา': [
    onSummon(ALL2, [
      may('เปิดการ์ด 4 ใบจากบนสุดเด็ค: การ์ดสปิริตเผ่า [สัตว์มายา] หรือการ์ดสปิริตที่มี Accel 1 ใบขึ้นมือ', [{ do: 'revealPickRestTrash', count: 4, filter: { types: ['spirit'], anyOf: [{ family: MAYA }, { textIncludes: ['Accel'] }] } }], { deckAtLeast: 1 }),
    ]),
  ],
  // Lv2: "เมื่อ Mealtiply ของเราไม่ได้อัญเชิญสปิริต" (trigger mealtiplyMissed · subject = ตัวที่ใช้ Mealtiply · ครั้งที่ทำซ้ำพลาดอีกไม่ทำงาน) · ไม่แสดงผลซ้ำซ้อน
  'ฟรุตเซล บลูบลูเบอร์รี่': [
    onSummon(ALL2, [mealtiply(4)]),
    { kind: 'trigger', on: 'mealtiplyMissed', levels: L2, noStack: true, steps: [may('ให้ Mealtiply ของสปิริตตัวนั้นทำงานอีก 1 ครั้ง', [{ do: 'activateMealtiply', which: 'subject' }])] },
  ],
  'ภูตแห่งรสเลิศ โรเซตต์': [
    { kind: 'trigger', on: 'allyAccelResolved', levels: ALL3, attackStepOnly: true, steps: [draw(1)] },
    // "ถูกทำลายโดยคู่แข่ง" (เทียบ BP / เอฟเฟกต์) = ถูกทำลายจริง แล้วกลับขึ้นสนามในสภาพเดิม
    { kind: 'trigger', on: 'destroyedByOpponent', levels: L23, steps: [draw(1), { do: 'staySelfFromWaiting', voidCores: 0, sameState: true }] },
  ],
  'เจ้าชายวานรลำดับที่เจ็ด อังคทะ': [
    { kind: 'effectDestroyStay', levels: ALL3, allies: { types: SPIRIT, anyOf: [{ nameIncludes: ['วานร'] }, { nameIncludes: ['วอก'] }] } },
    { kind: 'trigger', on: 'allyAccelResolved', levels: L23, attackStepOnly: true, steps: [debuff(5000)] },
  ],
  'นักพรตวานร อองคอต': [OUTSIDE_GUARD, accel('flash', 8, { yellow: 4 }, [{ do: 'symbolAlliesThisTurn', filter: { types: SPIRIT, color: 'yellow' }, color: 'yellow', count: 1 }])],
  'ภูตแห่งรสเลิศ อามันดีน': [
    accel('flash', 4, { yellow: 2 }, [{ do: 'debuffChosenOpponent', amount: 4000, filter: { types: SPIRIT }, destroyAtZero: true, zeroThen: [draw(1)] }]),
    onSummon(ALL3, [
      may('เปิดการ์ด 5 ใบจากบนสุดเด็ค (นำเบรฟ 1 ใบ และสปิริต [จักรพรรดิเทพ] 1 ใบขึ้นมือ)', [{ do: 'revealPickEach', count: 5, filters: [{ types: ['brave'] }, { types: ['spirit'], family: EMPEROR }] }], { deckAtLeast: 1 }),
    ]),
  ],
  แฟรงเกนแมน: [{ kind: 'burst', soul: true, on: 'afterLifeLost', steps: [{ do: 'gainLifeFromVoid', count: 1 }, { do: 'summonThisFree' }] }],
  // "เมื่อสปิริต [แปรรูป] ของเราเทียบ BP" (แอทแท็คสเต็ปของเรา = ผู้โจมตีถูกป้องกัน) = ก่อนเทียบ BP ตอนตัดสินผล
  'ฟรุตเซล ปาปายัน': [
    {
      kind: 'trigger',
      on: 'battleResolve',
      levels: ALL3,
      ownTurnOnly: true,
      oncePerBatch: true,
      if: { attackerFamily: FRUIT },
      steps: [{ do: 'revealOppTopThen', filter: { types: ['spirit'] }, then: [{ do: 'battleAsUnblocked' }] }],
    },
  ],
  'ราชาวานรลำดับที่หนึ่ง สุครีพ': [
    // "ในเทิร์นนี้ …เมื่อถูกทำลายโดยคู่แข่ง สามารถคงอยู่ในรูปแบบฟื้นสภาพ" (เทียบ BP + เอฟเฟกต์ · ถามเจ้าของการ์ด)
    accel('flash', 3, { yellow: 1, blue: 1 }, [{ do: 'bpStayThisTurn', filter: { types: SPIRIT, anyOf: [{ family: MAYA }, { family: WARRIOR_SOUL }] }, anyWay: true, may: true }]),
    onAttack(
      L23,
      [may('นำคอร์ 1 เม็ดจากวอยด์วางที่ไลฟ์เรา: ฟื้นสภาพสปิริตนี้ (เทิร์นละ 1 ครั้ง)', [{ do: 'markOnce', key: 'sugriva' }, { do: 'gainLifeFromVoid', count: 1 }, { do: 'refreshSelf' }], once('sugriva'))],
      sealed,
    ),
  ],
  // BS37-R076 อิมาจินเบรฟ · [รวมร่างซ้าย] เบรฟของคู่แข่งคอสต์ 0 ระหว่างเอฟเฟกต์นี้ (แบบอิโบอิโนะคอง)
  เทพมารวานร: [
    { kind: 'cannotAttack', levels: [1] },
    { kind: 'trigger', on: 'attack', levels: [], steps: [{ do: 'returnFromTrash', filter: { types: ['spirit'], textIncludes: ['Accel'], anyOf: [{ color: 'green' }, { color: 'yellow' }, { color: 'blue' }] } }] },
    { kind: 'trigger', on: 'attack', levels: [], steps: [{ do: 'oppBraveCostZeroNow' }, destroy({ types: SPIRIT, maxCost: 4 })] },
  ],
  'นักรบเร่งความเร็ว เยลโล่-มาริน': [
    OUTSIDE_GUARD,
    accel('main', 3, { yellow: 2 }, [
      may('เปิดการ์ด 3 ใบจากบนสุดเด็คเรา: การ์ดที่มี Accel ขึ้นมือ', [{ do: 'revealTakeAll', count: 3, filter: { textIncludes: ['Accel'] }, rest: 'bottom' }], { deckAtLeast: 1 }),
    ]),
  ],
  // BS37-X05: Accel ฟรี (แอทแท็คสเต็ป · จังหวะใช้ตามปกติของ Accel นั้น) แล้วอัญเชิญการ์ดนั้นแทนการวางนอกมือ = action accel free
  'สิบสองจักรพรรดิเทพแห่งปีวอก ฮะนุมาริน': [
    onSummon(ALL3, [may('Seal: นำ (โซลคอร์) ในรีเสิร์ฟไปวางที่ไลฟ์', [{ do: 'seal', from: 'reserve' }], { soulInReserve: true })]),
    { kind: 'accelFreeSummon', levels: ALL3 },
    { kind: 'allyAttackLowLevelUnblock', levels: L3, if: { all: [sealed, { ownAttackStep: true }] }, attacker: EMPEROR_OR_CROWN, maxLevel: 2 },
  ],
  // ---------------- โปรโม BSC29 / LM16 (Accel ทั่วไป: เปิด 3 ใบเลือกอิมาจิน+จักรพรรดิเทพ/สิบมงกุฎ · "เมื่ออัญเชิญจากนอกมือ" = summonedFromOutside)
  // BSC29-P001
  'จักรกลปีมะแมลำดับที่สี่ กลอเรียส-แรคคูน': [
    accel('main', 4, { white: 2 }, [
      may('เปิดการ์ดบนสุดเด็ค 3 ใบ: นำเบรฟ [อิมาจิน] 1 ใบ และสปิริต [จักรพรรดิเทพ]/[สิบมงกุฎ] 1 ใบขึ้นมือ (ที่เหลือทิ้ง)', [{ do: 'revealPickEach', count: 3, filters: [{ types: ['brave'], family: 'อิมาจิน' }, EMPEROR_OR_CROWN] }], { deckAtLeast: 1 }),
    ]),
    onSummon(ALL2, [
      { do: 'when', if: { summonedFromOutside: true }, steps: [may('อัญเชิญการ์ดเบรฟ [อิมาจิน] ในมือ 1 ใบไม่จ่ายคอสต์', [{ do: 'summonFromHandFree', filter: { types: ['brave'], family: 'อิมาจิน' } }], { handHas: { types: ['brave'], family: 'อิมาจิน' } })] },
    ]),
  ],
  // BSC29-P002
  'นักบวชปีวอกลำดับที่เจ็ด อนคอต-มาร์ลิน': [
    accel('main', 4, { yellow: 2 }, [
      may('เปิดการ์ดบนสุดเด็ค 3 ใบ: นำเบรฟ [อิมาจิน] 1 ใบ และสปิริต [จักรพรรดิเทพ]/[สิบมงกุฎ] 1 ใบขึ้นมือ (ที่เหลือทิ้ง)', [{ do: 'revealPickEach', count: 3, filters: [{ types: ['brave'], family: 'อิมาจิน' }, EMPEROR_OR_CROWN] }], { deckAtLeast: 1 }),
    ]),
    onSummon(ALL3, [
      { do: 'when', if: { summonedFromOutside: true }, steps: [may('อัญเชิญการ์ดเบรฟ [อิมาจิน] ในมือ 1 ใบไม่จ่ายคอสต์', [{ do: 'summonFromHandFree', filter: { types: ['brave'], family: 'อิมาจิน' } }], { handHas: { types: ['brave'], family: 'อิมาจิน' } })] },
    ]),
  ],
  // BSC29-P003
  'นักพรตปีกุนลำดับที่สิบ คาลามิตี้-อูริ': [
    accel('main', 4, { blue: 2 }, [
      may('เปิดการ์ดบนสุดเด็ค 3 ใบ: นำเบรฟ [อิมาจิน] 1 ใบ และสปิริต [จักรพรรดิเทพ]/[สิบมงกุฎ] 1 ใบขึ้นมือ (ที่เหลือทิ้ง)', [{ do: 'revealPickEach', count: 3, filters: [{ types: ['brave'], family: 'อิมาจิน' }, EMPEROR_OR_CROWN] }], { deckAtLeast: 1 }),
    ]),
    onSummon(ALL2, [
      { do: 'when', if: { summonedFromOutside: true }, steps: [may('อัญเชิญการ์ดเบรฟ [อิมาจิน] ในมือ 1 ใบไม่จ่ายคอสต์', [{ do: 'summonFromHandFree', filter: { types: ['brave'], family: 'อิมาจิน' } }], { handHas: { types: ['brave'], family: 'อิมาจิน' } })] },
    ]),
  ],
  // LM16-P01
  'สมิงปีขาลลำดับที่หนึ่ง ริโวล-โคเลออน': [
    accel('main', 4, { red: 2 }, [
      may('เปิดการ์ดบนสุดเด็ค 3 ใบ: นำเบรฟ [อิมาจิน] 1 ใบ และสปิริต [จักรพรรดิเทพ]/[สิบมงกุฎ] 1 ใบขึ้นมือ (ที่เหลือทิ้ง)', [{ do: 'revealPickEach', count: 3, filters: [{ types: ['brave'], family: 'อิมาจิน' }, EMPEROR_OR_CROWN] }], { deckAtLeast: 1 }),
    ]),
    onSummon(ALL3, [
      { do: 'when', if: { summonedFromOutside: true }, steps: [may('อัญเชิญการ์ดเบรฟ [อิมาจิน] ในมือ 1 ใบไม่จ่ายคอสต์', [{ do: 'summonFromHandFree', filter: { types: ['brave'], family: 'อิมาจิน' } }], { handHas: { types: ['brave'], family: 'อิมาจิน' } })] },
    ]),
  ],
  // LM16-P02
  'มังกรปีมะโรงลำดับที่เก้า อุโรโว-ดรา': [
    accel('main', 4, { purple: 2 }, [
      may('เปิดการ์ดบนสุดเด็ค 3 ใบ: นำเบรฟ [อิมาจิน] 1 ใบ และสปิริต [จักรพรรดิเทพ]/[สิบมงกุฎ] 1 ใบขึ้นมือ (ที่เหลือทิ้ง)', [{ do: 'revealPickEach', count: 3, filters: [{ types: ['brave'], family: 'อิมาจิน' }, EMPEROR_OR_CROWN] }], { deckAtLeast: 1 }),
    ]),
    onSummon(ALL3, [
      { do: 'when', if: { summonedFromOutside: true }, steps: [may('อัญเชิญการ์ดเบรฟ [อิมาจิน] ในมือ 1 ใบไม่จ่ายคอสต์', [{ do: 'summonFromHandFree', filter: { types: ['brave'], family: 'อิมาจิน' } }], { handHas: { types: ['brave'], family: 'อิมาจิน' } })] },
    ]),
  ],
  // LM16-P03
  'วิหคปีระกาลำดับที่แปด เกล-ชิกเก้นไนท์': [
    accel('main', 4, { green: 2 }, [
      may('เปิดการ์ดบนสุดเด็ค 3 ใบ: นำเบรฟ [อิมาจิน] 1 ใบ และสปิริต [จักรพรรดิเทพ]/[สิบมงกุฎ] 1 ใบขึ้นมือ (ที่เหลือทิ้ง)', [{ do: 'revealPickEach', count: 3, filters: [{ types: ['brave'], family: 'อิมาจิน' }, EMPEROR_OR_CROWN] }], { deckAtLeast: 1 }),
    ]),
    onSummon(ALL2, [
      { do: 'when', if: { summonedFromOutside: true }, steps: [may('อัญเชิญการ์ดเบรฟ [อิมาจิน] ในมือ 1 ใบไม่จ่ายคอสต์', [{ do: 'summonFromHandFree', filter: { types: ['brave'], family: 'อิมาจิน' } }], { handHas: { types: ['brave'], family: 'อิมาจิน' } })] },
    ]),
  ],
};

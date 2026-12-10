/**
 * สคริปต์เอฟเฟกต์ของชุด BS29 (การ์ดพิมพ์ BS38 · "ชุด: BS29")
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i
 *
 * Double Drive (ダブルドライブ) = เงื่อนไข `doubleDrive` (อิมาจินเบรฟนี้รวมร่างทั้งขวาและซ้ายกับสปิริตเผ่าที่ระบุ)
 * "หลังจบการต่อสู้ สปิริตนี้โจมตีต่อได้อีก 1 ครั้ง" = step `attackAgainSelf` (โจมตีได้แม้เสื่อมสภาพ · ต้องเป็นการโจมตีครั้งถัดไปทันที)
 * "การ์ดนี้ที่ถูกเปิดโดยเอฟเฟกต์ของ [ริโวล-ทีก้า] อัญเชิญไม่จ่ายคอสต์ได้" = ability `revealedFreeSummon` (Bombardment ถามอัญเชิญก่อนขึ้นมือ)
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';
type Color = 'red' | 'purple' | 'green' | 'white' | 'yellow' | 'blue';

/** สปิริต (Brave ที่อยู่เดี่ยวนับเป็นสปิริต) */
const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const SPIRITISH: CardFilter['types'] = ['spirit', 'ultimate', 'brave'];
const NEXUS: CardFilter = { types: ['nexus'] };
/** 神皇 */
const EMPEROR = 'จักรพรรดิเทพ';
/** 十冠 */
const CROWN = 'สิบมงกุฎ';
/** 光導 */
const GALAXY = 'ดาราจักร';
/** 星魂 */
const STAR_SOUL = 'วิญญาณดวงดาว';
/** 起導者 */
const GUIDE = 'ผู้ชี้นำ';
/** 異魔神 */
const IMAGINE = 'อิมาจิน';
const RIVOL_TIGA = 'สิบสองจักรพรรดิเทพแห่งปีขาล ริโวล-ทีก้า';
const STARS: CardFilter = { types: ['spirit'], anyOf: [{ family: GALAXY }, { family: STAR_SOUL }] };
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const L2 = [2];
const L23 = [2, 3];
const L3 = [3];
const U345 = [3, 4, 5];
const U45 = [4, 5];
const NO = { label: 'ไม่ใช้', steps: [] as Step[] };
const sealed: Condition = { sealed: true };
const braved: Condition = { selfBraved: true };
const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', ...(cond ? { if: cond } : {}), options: [{ label, steps }, NO] });
const when = (cond: Condition, steps: Step[], otherwise?: Step[]): Step => ({ do: 'when', if: cond, steps, ...(otherwise ? { else: otherwise } : {}) });
const destroy = (filter: CardFilter, count?: number): Step => ({ do: 'destroyChosenOpponent', filter, ...(count ? { count } : {}) });
const draw = (count = 1): Step => ({ do: 'draw', count });
const life = (count = 1): Step => ({ do: 'opponentLifeToReserve', count });
const onAttack = (levels: number[], steps: Step[], cond?: Condition) => ({ kind: 'trigger' as const, on: 'attack' as const, levels, steps, ...(cond ? { if: cond } : {}) });
const onSummon = (levels: number[], steps: Step[]) => ({ kind: 'trigger' as const, on: 'summon' as const, levels, steps });
/** "สีและเจ็มของ...นี้ถือว่าเป็นสี ... ด้วย" */
const alsoColor = (levels: number[], color: Color) => [
  { kind: 'colorAlso' as const, levels, color },
  { kind: 'symbolAlsoColor' as const, levels, color },
];
/** [Accel] คอสต์ N (ลดคอสต์ ...): steps แล้วการ์ดไปนอกมือ (accelDone ใส่ให้ใน action accel) */
const accel = (timing: 'main' | 'flash', cost: number, reduction: Partial<Record<Color, number>>, steps: Step[], summonInsteadIf?: Condition) => ({
  kind: 'accel' as const,
  timing,
  cost,
  reduction,
  steps,
  ...(summonInsteadIf ? { summonInsteadIf } : {}),
});
const bp = (max: number, types = SPIRIT): CardFilter => ({ types, maxBp: max });
/** "ทำลายสปิริต BP ไม่เกิน a ของคู่แข่ง 1 ตัว หรืออัลติเมท BP ไม่เกิน b ของคู่แข่ง 1 ตัว" */
const spiritOrUlt = (a: number, b: number): Step => ({
  do: 'chooseOne',
  options: [
    { label: `ทำลายสปิริต BP ไม่เกิน ${a} ของคู่แข่ง 1 ตัว`, steps: [destroy(bp(a))], if: { opponentHas: bp(a) } },
    { label: `ทำลายอัลติเมท BP ไม่เกิน ${b} ของคู่แข่ง 1 ตัว`, steps: [destroy(bp(b, ['ultimate']))], if: { opponentHas: bp(b, ['ultimate']) } },
  ],
});
/** อิมาจินเบรฟ: "เบรฟนี้เสื่อมสภาพไม่ได้, เมื่ออยู่ในรูปแบบสปิริต จะโจมตีและป้องกันไม่ได้" (กติกา 17 ใน engine) */
const IMAGINE_RULE = { kind: 'cannotAttack' as const, levels: [1] };
/** Catalyze: ส่ง (โซลคอร์) ลงแทรช → สั่งใช้โซลเบิร์สสีที่ระบุ (ไม่ระบุ = ทุกสี) */
const catalyze = (colors: Color[] | null, then?: Step[]): Step => ({
  do: 'chooseOne',
  if: colors ? { any: colors.map((c) => ({ catalyzable: c })) } : { catalyzable: 'any' },
  options: [
    {
      label: `ส่ง (โซลคอร์) ลงแทรช: [Catalyze] สั่งใช้โซลเบิร์ส${colors ? 'สี' + colors.map((c) => COLOR_TH[c]).join('/') : ''}`,
      steps: [{ do: 'soulToTrash' }, { do: 'catalyze', ...(colors ? { colors } : {}), ...(then ? { then } : {}) }],
    },
    NO,
  ],
});
const AVALANCHE = 'สิบสองจักรพรรดิเทพแห่งปีฉลู อวาลานช์-ไบซัน';
const EMPEROR_OR_CROWN: CardFilter = { types: SPIRIT, anyOf: [{ family: EMPEROR }, { family: CROWN }] };
const HAS_ULT: Condition = { allyHas: { types: ['ultimate'] } };
const OPP_ATTACK_STEP: Condition = { all: [{ attackStep: true }, { oppTurn: true }] };
const once = (key: string): Condition => ({ usedFewerThan: { key, max: 1 } });
const bounce = (types = SPIRIT, count?: number): Step => ({ do: 'bounceOpponent', filter: { types }, ...(count ? { count } : {}) });
const SHIELD_TYPES: NonNullable<CardFilter['types']> = ['spirit', 'ultimate', 'nexus', 'magic', 'brave'];
/** Ultra Shield: ไม่รับผลเอฟเฟกต์ สปิริต/อัลติเมท/เน็กซัส/เมจิค สีที่ระบุของคู่แข่ง */
const ultraShield = (levels: number[], colors: Color[], cond?: Condition) => ({ kind: 'effectImmune' as const, levels, scope: 'self' as const, colors, types: SHIELD_TYPES, ...(cond ? { if: cond } : {}) });
const COLOR_TH: Record<Color, string> = { red: 'แดง', purple: 'ม่วง', green: 'เขียว', white: 'ขาว', yellow: 'เหลือง', blue: 'ฟ้า' };

export const BS29_SCRIPTS: Record<string, CardScript> = {
  // ---------- แดง ----------
  // BS38-XCP01: Double Drive = หลังจบการต่อสู้ โจมตีต่อได้อีกครั้ง (แม้เสื่อมสภาพ)
  'ซูเปอร์-เทพมารเพลิง': [
    IMAGINE_RULE,
    onSummon([1], [{ do: 'discardOpponentBurst' }]),
    ...(['right', 'left'] as const).map(() =>
      onAttack([], [{ do: 'buffSelf', amount: 5000, untilBattleEnd: true }, when({ doubleDrive: EMPEROR }, [{ do: 'atBattleEnd', steps: [{ do: 'attackAgainSelf' }] }])]),
    ),
  ],
  // BS38-PCP03
  เทพมารระเบิด: [
    IMAGINE_RULE,
    ...(['right', 'left'] as const).map(() => onAttack([], [destroy(bp(5000)), when({ doubleDrive: EMPEROR }, [draw(), { do: 'voidCore', to: 'self', count: 1 }])])),
  ],
  // BS38-RRV022: ทำลาย (สปิริต ≤7000 + เน็กซัส) หรือ อัญเชิญอิมาจินเบรฟสีแดงจากมือฟรี
  'มังกรปืนใหญ่วิหคเพลิง ฟีนิกซ์-แคนนอน (REVIVAL)': [
    IMAGINE_RULE,
    onSummon(
      [1],
      [
        {
          do: 'chooseOne',
          options: [
            { label: 'ทำลายสปิริต BP ไม่เกิน 7000 ของคู่แข่ง 1 ตัว และเน็กซัสของคู่แข่ง 1 ใบ', steps: [destroy(bp(7000)), destroy(NEXUS)] },
            {
              label: 'อัญเชิญการ์ดเบรฟสีแดงเผ่า [อิมาจิน] ในมือ 1 ใบ ไม่จ่ายคอสต์',
              if: { handHas: { types: ['brave'], color: 'red', family: IMAGINE } },
              steps: [{ do: 'summonFromHandFree', filter: { types: ['brave'], color: 'red', family: IMAGINE } }],
            },
          ],
        },
      ],
    ),
  ],
  // BS38-C066
  ริโวลดรอว์: [
    {
      kind: 'magic',
      timing: 'main',
      steps: [{ do: 'chooseOne', options: [{ label: 'จั่วการ์ด 2 ใบ', steps: [draw(2)] }, { label: 'จั่วการ์ด 2 ใบจากใต้สุดเด็ค', steps: [{ do: 'draw', count: 2, fromBottom: true }] }] }],
    },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 3000, filter: { types: SPIRIT } }] },
  ],
  // BS38-R067: เบิร์ส ทำลายสปิริต/อัลติเมทที่มีเจ็ม 1 เม็ด 2 ตัว · แฟลช = BP รวม 5000 (ไม่มีสปิริตของเรา = 10000)
  อีวิลเฟลม: [
    { kind: 'burst', soul: true, on: 'afterLifeLost', steps: [destroy({ types: SPIRITISH, minSymbols: 1, maxSymbols: 1 }, 2), { do: 'payToUseFlash' }] },
    {
      kind: 'magic',
      timing: 'flash',
      steps: [when({ not: { allyHas: { types: SPIRIT } } }, [{ do: 'opponentTotalBp', maxTotal: 10000, action: 'destroy', filter: { types: SPIRIT } }], [{ do: 'opponentTotalBp', maxTotal: 5000, action: 'destroy', filter: { types: SPIRIT } }])],
    },
  ],
  // BS38-RRV036: ระหว่าง Seal = ทำลายเพิ่มอีกครั้ง (สปิริต ≤20000 หรืออัลติเมท ≤30000)
  เซาเทิร์นครอสเฟลม: [{ kind: 'magic', timing: 'flash', steps: [spiritOrUlt(10000, 15000), when(sealed, [spiritOrUlt(20000, 30000)])] }],
  // BS38-C060
  'No.5 ออทัมไรซ์ฟิลด์': [
    {
      kind: 'burst',
      soul: true,
      on: 'afterAllyDestroyedByOpponent',
      alsoDepleted: true,
      steps: [destroy(NEXUS), draw(), when({ catalyzed: true }, [destroy({ types: SPIRIT, minBp: 10000 })]), { do: 'summonThisFree' }],
    },
    { kind: 'trigger', on: 'allyBlocked', levels: [1], ownTurnOnly: true, attackStepOnly: true, subject: { types: ['spirit', 'ultimate', 'brave'], family: GUIDE }, steps: [life()] },
  ],
  // BS38-CRV026: BP ไม่เกิน BP ของสปิริตที่ถูกอัญเชิญ · Lv2 BP+ ตอนรวมร่างของคู่แข่ง = 0
  แท่นบูชาแห่งดวงดาว: [
    { kind: 'trigger', on: 'allySummoned', levels: ALL2, ownTurnOnly: true, mainStepOnly: true, subject: STARS, steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRITISH }, bpFrom: 'subject' }] },
    { kind: 'oppBraveBpZero', levels: L2 },
  ],
  // BS38-CRV027: Seal ด้วยโซลคอร์ของสปิริต [ดาราจักร]/[วิญญาณดวงดาว] ของเรา
  ภูเขาไฟสวมมงกุฎ: [
    onSummon(ALL2, [may('Seal: นำ (โซลคอร์) ของสปิริตเผ่า [ดาราจักร]/[วิญญาณดวงดาว] ของเราไปวางที่ไลฟ์', [{ do: 'seal', from: 'allies', filter: STARS }], { allyHas: { ...STARS, soul: true } })]),
    { kind: 'staticBp', levels: L2, if: { all: [sealed, { ownAttackStep: true }] }, scope: { own: STARS }, amount: 5000 },
  ],
  // BS38-C001: Spirit Soul แดง
  ฮิเคียคุดราก้อน: [
    { kind: 'summonSymbol', levels: ALL2, filter: { types: ['ultimate'] }, color: 'red', count: 1 },
    { kind: 'trigger', on: ['attack', 'destroyed'], levels: L2, steps: [destroy(NEXUS)] },
  ],
  // BS38-C002: ถูกอัญเชิญจากเด็ค (Bombardment ของริโวล-ทีก้า) = ทำลาย ≤10000 สปิริต/อัลติเมทแทน
  'สมิงลำดับที่สาม ริงเทล': [
    { kind: 'revealedFreeSummon', levels: [], by: RIVOL_TIGA },
    onSummon(ALL3, [when({ summonedFromDeck: true }, [destroy(bp(10000, SPIRITISH))], [destroy(bp(3000))])]),
  ],
  // BS38-C003
  มังกรพาลูก: [
    onSummon(ALL2, [{ do: 'revealPickRestTrash', count: 3, filter: { anyOf: [{ types: ['ultimate'] }, { hasBurst: true }] } }]),
    { kind: 'staticBp', levels: L2, if: { ownBurstSet: true }, scope: { self: true }, amount: 5000 },
  ],
  // BS38-C004: True-Rage + Rush (เจ็มเขียว 1)
  นาโนทิลเลอร์: [onAttack(ALL3, [{ do: 'mustBlock' }, when({ rush: { color: 'green', count: 1 } }, [{ do: 'voidCore', to: 'self', count: 1 }])]), alsoColor(L23, 'green')],
  // BS38-C005: เบิร์สที่สั่งใช้ด้วย Catalyze ของเรา เล็งอัลติเมทได้ด้วย
  'มือปืนผู้ชี้นำ ฮิกัน': [
    { kind: 'oppUltimatesTargetable', levels: ALL3, filter: {}, catalyzedOnly: true, anyTurn: true },
    onAttack(L23, [catalyze(['red', 'white', 'blue'])]),
  ],
  // BS38-R006
  'สมิงปีขาลลำดับที่เจ็ด บรอส-ทีก้า': [
    { kind: 'revealedFreeSummon', levels: [], by: RIVOL_TIGA },
    { kind: 'bounceImmuneAllies', levels: ALL3, filter: { types: SPIRIT } },
    [
      { kind: 'trigger', on: 'blocked', levels: L23, ownTurnOnly: true, attackStepOnly: true, steps: [life()] },
      { kind: 'trigger', on: 'allyBlocked', levels: L23, ownTurnOnly: true, attackStepOnly: true, subject: { types: SPIRIT, family: EMPEROR, other: true }, steps: [life()] },
    ],
  ],
  // BS38-M007: ทำลายไม่ได้ = ไลฟ์คู่แข่ง 1 เม็ด · Lv2-3 เลือกระบุเป้าโจมตี
  'มังกรยุทธ์จักรพรรดิดาบ เซ็ตโต-ดราก้อน': [
    {
      kind: 'burst',
      soul: true,
      on: 'afterLifeLost',
      steps: [destroy(bp(15000)), { do: 'ifDestroyed', filter: { types: ['spirit', 'brave'], opponent: true }, steps: [], else: [life()] }, { do: 'summonThisFree' }],
    },
    onAttack(L23, [may('เลือกระบุสปิริต/อัลติเมทของคู่แข่ง 1 ตัวที่จะโจมตี', [{ do: 'chooseBlockers', direct: true, filter: { types: SPIRITISH } }], { opponentHas: { types: SPIRITISH } })]),
  ],
  // BS38-C008
  'บิ๊ก-เดอะ-ไทเกอร์': [onAttack(ALL2, [{ do: 'destroyChosenOpponent', filter: { types: SPIRITISH }, bpFrom: 'self' }])],
  // BS38-X01: Accel (ขณะมีสปิริต [จักรพรรดิเทพ] = อัญเชิญไม่จ่ายคอสต์แทนการวางนอกมือได้) · Lv2-3 Flash ทิ้งมือ 2 ใบ ทำลาย ≤15000
  'จักรพรรดิขาวลำดับที่เจ็ด เอ็กซ์พัลด์': [
    accel('flash', 4, { red: 2, white: 1 }, [destroy({ types: SPIRITISH, minSymbols: 2 }), draw()], { allyHas: { types: SPIRIT, family: EMPEROR } }),
    {
      kind: 'activated',
      levels: L23,
      timing: 'attackFlash',
      label: 'ทิ้งการ์ดในมือ 2 ใบ: ทำลายสปิริต/อัลติเมท BP ไม่เกิน 15000 ของคู่แข่ง 1 ตัว',
      if: { all: [{ handAtLeast: 2 }, { opponentHas: bp(15000, SPIRITISH) }] },
      steps: [{ do: 'discard', count: 2 }, destroy(bp(15000, SPIRITISH))],
    },
  ],
  // BS38-CRV001: อัญเชิญสปิริตคอสต์เดิมตั้งแต่ 7 จากมือ (เมนสเต็ปของเรา) = เจ็มแดง +2 สำหรับลดคอสต์
  คาเมเลโอปุส: [alsoColor(ALL2, 'white'), { kind: 'summonSymbol', levels: ALL2, if: { ownMainStep: true }, filter: { types: ['spirit'], minCost: 7 }, color: 'red', count: 2 }],
  // BS38-CRV002
  'มังกรดาวกางเขน เซาเทิร์นครอส-ดราก้อน': [
    accel('flash', 5, { red: 3 }, [spiritOrUlt(10000, 15000)]),
    { kind: 'extraSymbol', levels: L3, if: sealed, color: 'red', count: 1 },
  ],
  // BS38-CRV003
  ยาชิอุม: [
    accel('main', 3, { red: 1 }, [{ do: 'returnFromTrash', filter: { types: ['spirit'], color: 'red' } }]),
    onSummon(ALL2, [{ do: 'returnFromTrash', filter: { types: ['spirit', 'brave'] } }]),
  ],
  // BS38-XRVX01: อิมาจินเบรฟได้ขวาและซ้ายอย่างละ 1 ใบ
  'เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน (REVIVAL)': [
    { kind: 'twoImagines', levels: ALL3 },
    onAttack(
      L23,
      [may('ทำลายสปิริต/อัลติเมท BP ไม่เกิน 10000 ของคู่แข่ง 1 ตัว เพื่อส่งคอร์ไลฟ์ของคู่แข่ง 1 เม็ดไปที่รีเสิร์ฟ', [destroy(bp(10000, SPIRITISH)), life()], { opponentHas: bp(10000, SPIRITISH) })],
      braved,
    ),
    {
      kind: 'activated',
      levels: L3,
      timing: 'attackFlash',
      label: 'ทิ้งเด็คจากบนสุด 6 ใบ (การ์ดสปิริต [จักรพรรดิเทพ]/[สิบมงกุฎ] ถูกทิ้ง = ฟื้นสภาพ)',
      if: { all: [{ selfAttacking: true }, braved, { deckAtLeast: 1 }] },
      steps: [{ do: 'millSelf', count: 6 }, when({ milledByThisMatch: { types: ['spirit'], anyOf: [{ family: EMPEROR }, { family: CROWN }] } }, [{ do: 'refreshSelf' }])],
    },
  ],
  // BS38-R048: U Hand แดง/ฟ้า · Catalyze ทุกสี
  'สวรรค์เพลิง เฟลมไทเกอร์': [
    [
      { kind: 'uHand', levels: U345, color: 'red' },
      { kind: 'uHand', levels: U345, color: 'blue' },
    ],
    onAttack(U45, [catalyze(null)]),
  ],
  // BS38-R049: Catalyze ทุกสี แล้วเซ็ทเบิร์สจากมือ + ฟื้นสภาพ · Lv4-5 โซลคอร์จากแทรชมาวาง
  'อัลติเมท มุรามาสะ-ดราก้อน': [
    onAttack(U345, [catalyze(null, [{ do: 'setBurstFromHand' }, { do: 'refreshSelf' }])]),
    onAttack(U45, [may('นำโซลคอร์ในแทรชมาวางบนอัลติเมทนี้', [{ do: 'soulFromTrashToSelf' }], { soulInTrash: true })]),
  ],
  // ---------- ขาว ----------
  // BS38-C024: Spirit Soul ขาว · Lv2 ขณะมีอัลติเมทของเรา BP+5000 + ไม่ถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง
  สตาร์เทิล: [
    { kind: 'summonSymbol', levels: ALL2, filter: { types: ['ultimate'] }, color: 'white', count: 1 },
    [
      { kind: 'staticBp', levels: L2, if: HAS_ULT, scope: { self: true }, amount: 5000 },
      { kind: 'destroyImmune', levels: L2, if: HAS_ULT, scope: { self: true } },
    ],
  ],
  // BS38-C025
  'อาร์เจนต์-วิกเซน': [
    { kind: 'trigger', on: ['attack', 'block'], levels: ALL2, if: { ownBurstSet: true }, steps: [{ do: 'voidCore', to: 'self', count: 1 }] },
    { kind: 'trigger', on: 'block', levels: L2, steps: [{ do: 'refreshSelf' }, { do: 'buffSelf', amount: 5000, untilBattleEnd: true }] },
  ],
  // BS38-R026: Lv2-3 แอทแท็คสเต็ปของคู่แข่ง ตัวเอง + อวาลานช์-ไบซัน ป้องกันได้โดยไม่เสื่อมสภาพ
  'เรือรบสมิงลำดับที่แปด การ์ด-อูล': [
    ultraShield(ALL3, ['purple', 'white', 'yellow', 'blue']),
    { kind: 'blockNoExhaust', levels: L23, if: OPP_ATTACK_STEP, allies: { names: ['เรือรบสมิงลำดับที่แปด การ์ด-อูล', AVALANCHE] } },
  ],
  // BS38-C027
  'มนุษย์จักรกลลำดับที่หก กันส์-ฟ็อกซ์': [
    { kind: 'trigger', on: 'endStep', levels: ALL2, ownTurnOnly: true, steps: [{ do: 'refreshAllAllies', filter: { color: 'white', types: SPIRIT } }] },
    { kind: 'trigger', on: ['attack', 'block'], levels: L2, steps: [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT }, per: { allies: EMPEROR_OR_CROWN } }] },
  ],
  // BS38-C028
  'จักรกลรบลำดับที่สี่ เก็นดูล': [
    ultraShield(ALL2, ['purple', 'yellow']),
    { kind: 'staticBp', levels: L2, if: sealed, scope: { own: EMPEROR_OR_CROWN }, amount: 5000 },
  ],
  // BS38-C029: คอสต์รวมไม่เกิน 10
  'เรือรบสมิงลำดับที่สอง ยัค-โด-วอล': [
    onSummon(ALL3, [{ do: 'opponentTotalBp', maxTotal: 10, metric: 'cost', action: 'bounce', filter: { types: SPIRITISH } }]),
    { kind: 'staticBp', levels: L23, if: sealed, scope: { self: true }, amount: 10000 },
  ],
  // BS38-M030: ในมือ หลังจากเบิร์สสีขาวของเราถูกสั่งใช้ = อัญเชิญไม่จ่ายคอสต์ได้
  'เทพจักรกลจู่โจม ไชนิ่ง-กริฟ': [
    { kind: 'trigger', on: 'allyBurstActivated', zone: 'hand', levels: [], subject: { color: 'white' }, steps: [may('อัญเชิญเทพจักรกลจู่โจม ไชนิ่ง-กริฟ จากมือไม่จ่ายคอสต์', [{ do: 'summonThisFree' }])] },
    { kind: 'trigger', on: 'block', levels: L23, steps: [{ do: 'onBattleWin', steps: [when({ battleDestroyedOnly: { types: SPIRIT } }, [life()])] }] },
    { kind: 'trigger', on: 'oppEndStep', levels: L3, if: { noLifeDamageThisTurn: true }, noStack: true, steps: [life()] },
  ],
  // BS38-M031
  'เจ้าหญิงสงครามเพลิงแดง บรุนฮิลเด': [
    { kind: 'burst', soul: true, on: 'afterLifeLost', steps: [{ do: 'bounceAllOpponent', filter: { types: SPIRITISH, noBraves: true } }, { do: 'summonThisFree' }] },
    { kind: 'trigger', on: ['attack', 'block'], levels: L23, if: once('bs29-brunhilde'), steps: [{ do: 'markOnce', key: 'bs29-brunhilde' }, { do: 'refreshSelf' }] },
  ],
  // BS38-R054
  'สวรรค์เหล็กกล้าสูงสุด บัฟฟาแคนนอน': [
    ultraShield([3, 4], ['red', 'green', 'white']),
    [
      { kind: 'uHand', levels: [4], color: 'red' },
      { kind: 'uHand', levels: [4], color: 'white' },
    ],
  ],
  // BS38-R055: U Trigger ตอนอัญเชิญ/ป้องกัน · Critical Hit (การ์ดสปิริต) = นำกลับเพิ่ม 1 ตัว
  'ผู้กล้าจักรกลลำดับที่หก พรองฮอร์น': [
    {
      kind: 'trigger',
      on: ['summon', 'block'],
      levels: [3, 4],
      steps: [{ do: 'uTrigger', then: [bounce(), when({ uTriggerCard: { types: ['spirit'] } }, [bounce()])] }],
    },
    { kind: 'blockWhileExhausted', levels: [4], if: OPP_ATTACK_STEP },
  ],
  // BS38-C063: Lv2 เมนสเต็ปของเรา ขณะมีโซลคอร์บนเน็กซัสนี้ เซ็ทเบิร์ส = คอร์จากวอยด์
  'No.18 กู๊ดลัคเวลล์': [
    { kind: 'trigger', on: 'endStep', levels: ALL2, ownTurnOnly: true, steps: [{ do: 'refreshAllAllies', filter: { color: 'white', types: SPIRIT } }] },
    { kind: 'trigger', on: 'allyBurstSet', levels: L2, ownTurnOnly: true, mainStepOnly: true, if: { soulOnSelf: true }, steps: [{ do: 'voidCore', to: 'self', count: 1 }] },
  ],
  // BS38-C072
  ดรีมรีเวนจ์: [
    { kind: 'magic', timing: 'flash', steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT } }, { do: 'winStepsChosenThisTurn', steps: [bounce(SPIRITISH, 2)] }] },
  ],
  // BS38-R073: ทิ้งจากมือเมื่อไลฟ์จะลดโดยเอฟเฟกต์ของคู่แข่ง = ลดเพียง 1 แล้วจ่ายคอสต์ใช้ Flash ได้
  รีแอคทีฟแบริเออร์: [{ kind: 'lifeLossHandGuard' }, { kind: 'magic', timing: 'flash', steps: [{ do: 'endAttackStepAfterBattle' }] }],
  // BS38-PCP06
  'อวาลานช์-ไบซัน -โหมดป้อมปราการ-': [
    { kind: 'burstAlsoOn', levels: ALL2, events: ['afterOpponentAttack'], color: 'white', if: OPP_ATTACK_STEP, lifeAs: { names: [AVALANCHE], life: 3 } },
    { kind: 'burstOnDiscardAllies', levels: L2, if: { oppTurn: true }, filter: { types: ['spirit'], family: EMPEROR } },
  ],
  // BS38-CRV011: ระหว่าง Seal ได้รับเผ่า [สิบมงกุฎ] (ทั้งบนสนามและการ์ดนอกสนาม)
  'อิกัว-บักกี้': [{ kind: 'familyAlso', levels: ALL2, if: sealed, family: CROWN, anyZone: true }, alsoColor(ALL2, 'red')],
  // BS38-CRV012: นอกมือ = เด็คทุกคนถูกทิ้งด้วยเอฟเฟกต์ไม่เกิน 3 ใบต่อเทิร์น
  'คิกนา-สวอน Mk-II': [
    { kind: 'millCapAll', max: 3 },
    accel('flash', 2, { white: 1 }, [{ do: 'buffAllies', amount: 3000, filter: { types: SPIRIT, anyOf: [{ family: GALAXY }, { family: STAR_SOUL }, { family: EMPEROR }, { family: CROWN }] } }]),
  ],
  // BS38-CRV013: วางคอร์จากวอยด์แล้ว (เทิร์นละครั้ง) ฟื้นสภาพ
  นอร์เทิร์นเบียร์ด: [
    {
      kind: 'trigger',
      on: 'block',
      levels: ALL2,
      steps: [may('นำคอร์จากวอยด์ 1 เม็ดมาวางบนสปิริตนี้', [{ do: 'voidCore', to: 'self', count: 1 }, when(once('bs29-northern'), [{ do: 'markOnce', key: 'bs29-northern' }, { do: 'refreshSelf' }])])],
    },
    ultraShield(L2, ['purple']),
  ],
  // BS38-CRV014
  'ปลาคริสตัล คริสทีล': [accel('flash', 2, { white: 1 }, [{ do: 'bounceOpponentBrave' }])],
  // BS38-RRV015: ระหว่าง Seal ต่อสปิริตที่อัญเชิญด้วยเอฟเฟกต์นี้ 1 ตัว = คอร์จากวอยด์ 1 เม็ด
  'วาฬเรือบรรทุกเวหา โฮเกล': [
    {
      kind: 'burst',
      soul: true,
      on: 'afterLifeLost',
      steps: [
        { do: 'revealSummon', count: 3, filter: { types: ['spirit'], family: CROWN, maxCost: 6 }, max: null, rest: 'trash' },
        when(sealed, [{ do: 'voidCore', to: 'ally', count: 1, per: { summonedByThis: true } }]),
        { do: 'summonThisFree' },
      ],
    },
  ],
  // BS38-RRV031: Constellation Seal · Lv2 ระหว่าง Seal Flash ของคู่แข่ง: ไลฟ์ 1 ลงแทรช → จบการต่อสู้ทันที (เบิร์สไม่เปิด)
  กำแพงยาวแห่งโล่ขาว: [
    onSummon(ALL2, [may('Seal: นำ (โซลคอร์) ของสปิริตเผ่า [ดาราจักร]/[วิญญาณดวงดาว] ของเราไปวางที่ไลฟ์', [{ do: 'seal', from: 'allies', filter: STARS }], { allyHas: { ...STARS, soul: true } })]),
    {
      kind: 'activated',
      levels: L2,
      timing: 'attackFlash',
      label: 'นำคอร์ไลฟ์ของเรา 1 เม็ดไปที่แทรช: จบการต่อสู้ทันที',
      if: { all: [sealed, OPP_ATTACK_STEP, { lifeAtLeast: 2 }] },
      steps: [{ do: 'ownLifeToVoid', count: 1, to: 'trash', noBurst: true }, { do: 'endBattleNow' }],
    },
  ],
  // BS38-RRV038
  เดลต้าแบริเออร์: [
    { kind: 'trashImmune' },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'lifeFloorThisTurn', attackMinCost: 4 }, when({ all: [sealed, OPP_ATTACK_STEP] }, [{ do: 'atBattleEnd', steps: [{ do: 'gainLifeFromVoid', count: 1 }] }])] },
  ],
  // BS38-XRVX04
  'เทพมังกรจักรกลสิงห์ สไตรค์เวิร์ม-เลโอ (REVIVAL)': [
    ultraShield(ALL3, ['purple', 'green', 'white', 'yellow']),
    { kind: 'trigger', on: 'allyExhausted', levels: ALL3, subject: { ...EMPEROR_OR_CROWN, other: true }, steps: [{ do: 'refreshSelf' }] },
    { kind: 'extraSymbol', levels: L3, if: sealed, color: 'white', count: 1, allies: EMPEROR_OR_CROWN },
  ],
  // BS38-X04: Burst Seal (ไลฟ์ไม่เกิน 3 = อัญเชิญตัวเอง แล้ว Seal ได้) · Fortress = ระหว่าง Seal เทิร์นคู่แข่ง สปิริตที่ฟื้นสภาพไม่รับผลเอฟเฟกต์ของคู่แข่ง
  [AVALANCHE]: [
    {
      kind: 'burst',
      on: 'afterLifeLost',
      steps: [
        when({ lifeAtMost: 3 }, [
          { do: 'summonThisFree' },
          may('Seal: นำ (โซลคอร์) ของสปิริตของเราไปวางที่ไลฟ์', [{ do: 'seal', from: 'allies' }], { allyHas: { types: SPIRITISH, soul: true } }),
        ]),
      ],
    },
    onSummon(ALL3, [{ do: 'bounceOpponent', filter: { types: SPIRITISH }, to: 'deckBottom' }]),
    { kind: 'effectImmune', levels: L23, if: { all: [sealed, { oppTurn: true }] }, scope: { own: { ...EMPEROR_OR_CROWN, state: 'refresh' } } },
  ],
};

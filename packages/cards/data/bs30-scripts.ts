/**
 * สคริปต์เอฟเฟกต์ของชุด BS30 (การ์ดพิมพ์ BS39 · "ชุด: BS30")
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i
 *
 * Advent (煌臨 · คู่มือกติกาทางการ "ADVENT") = ability `advent` (การ์ดในมือ · action `advent` วางซ้อนบนสปิริตของเราที่ตรงเงื่อนไข · ไม่ใช่การอัญเชิญ)
 * การ์ดต้นทาง (煌臨元) = `card.advented` · "เมื่อสปิริตนี้ Advent" = trigger `advent` · "มีการ์ด Advent ต้นทาง" = เงื่อนไข `selfAdvented`
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';
type Color = 'red' | 'purple' | 'green' | 'white' | 'yellow' | 'blue';

const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const SPIRITISH: CardFilter['types'] = ['spirit', 'ultimate', 'brave'];
const NEXUS: CardFilter = { types: ['nexus'] };
const ULT: CardFilter = { types: ['ultimate'] };
/** 神皇 */
const EMPEROR = 'จักรพรรดิเทพ';
/** 十冠 */
const CROWN = 'สิบมงกุฎ';
/** 光導 */
const GALAXY = 'ดาราจักร';
/** 星魂 */
const STAR_SOUL = 'วิญญาณดวงดาว';
/** 異魔神 */
const IMAGINE = 'อิมาจิน';
const BRAM = 'สี่ขุนมารแห่งเพลิงนรก บรัม-ซันด์';
/** 爪鳥 */
const CLAW = 'กรงเล็บวิหค';
/** 遊精 */
const SWARM = 'หมู่ภมร';
/** 漂精 */
const PROCESSED = 'แปรรูป';
/** 楽族 */
const MUSE = 'คนธรรพ์';
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const L2 = [2];
const L23 = [2, 3];
const L3 = [3];
const U345 = [3, 4, 5];
const U45 = [4, 5];
const ALL_COLORS: Color[] = ['red', 'purple', 'green', 'white', 'yellow', 'blue'];
const SHIELD_TYPES: NonNullable<CardFilter['types']> = ['spirit', 'ultimate', 'nexus', 'magic']; // Ultra Shield ไม่เขียนเบรฟ = ไม่กันเอฟเฟกต์ของเบรฟ (คู่มือทางการ Q&A เบรฟ Q2 · ผู้เล่นแจ้ง 86.8.9: เทพมารเขียวนำสปิริตที่มี Ultra Shield ขึ้นมือไม่ได้) · "ไม่รับผลเอฟเฟกต์ของคู่แข่ง" ทั้งหมด = ALL_SOURCES
const ALL_SOURCES: NonNullable<CardFilter['types']> = [...SHIELD_TYPES, 'brave'];
const EMPEROR_OR_CROWN: CardFilter = { types: SPIRIT, anyOf: [{ family: EMPEROR }, { family: CROWN }] };
const STARS: CardFilter = { types: SPIRIT, families: [GALAXY, STAR_SOUL] };
const IMAGINE_BRAVE: CardFilter = { types: ['brave'], family: IMAGINE };
const BRAVED: CardFilter = { types: SPIRITISH, hasBraves: true };
const NO = { label: 'ไม่ใช้', steps: [] as Step[] };
const sealed: Condition = { sealed: true };
const braved: Condition = { selfBraved: true };
const OWN_ATTACK_STEP: Condition = { ownAttackStep: true };
const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', ...(cond ? { if: cond } : {}), options: [{ label, steps }, NO] });
const when = (cond: Condition, steps: Step[], otherwise?: Step[]): Step => ({ do: 'when', if: cond, steps, ...(otherwise ? { else: otherwise } : {}) });
const destroy = (filter: CardFilter): Step => ({ do: 'destroyChosenOpponent', filter });
const bp = (max: number, types = SPIRIT): CardFilter => ({ types, maxBp: max });
const draw = (count = 1): Step => ({ do: 'draw', count });
const life = (count = 1): Step => ({ do: 'opponentLifeToReserve', count });
const onAttack = (levels: number[], steps: Step[], cond?: Condition) => ({ kind: 'trigger' as const, on: 'attack' as const, levels, steps, ...(cond ? { if: cond } : {}) });
const onSummon = (levels: number[], steps: Step[]) => ({ kind: 'trigger' as const, on: 'summon' as const, levels, steps });
const IMAGINE_RULE = { kind: 'cannotAttack' as const, levels: [1] };
/** "สามารถระบุสปิริต/อัลติเมทของคู่แข่ง 1 ตัวแล้วโจมตีได้" */
const OPP_ATTACK_STEP: Condition = { all: [{ attackStep: true }, { oppTurn: true }] };
const GLORIOUS_SHEEP = 'สิบสองจักรพรรดิเทพแห่งปีมะแม กลอเรียส-ชีพ';
const BRION = 'ราชาจักรกลลำดับที่หก ไบรออน';
/** Ultra Shield: ไม่รับผลเอฟเฟกต์ สปิริต/อัลติเมท/เน็กซัส/เมจิค สีที่ระบุของคู่แข่ง */
const ultraShield = (levels: number[], colors: Color[], cond?: Condition) => ({ kind: 'effectImmune' as const, levels, scope: 'self' as const, colors, types: [...SHIELD_TYPES], ...(cond ? { if: cond } : {}) });
/** สีและเจ็มของสปิริตนี้ถือว่าเป็นสี ... ด้วย */
const alsoColor = (levels: number[], color: Color) => [
  { kind: 'colorAlso' as const, levels, color },
  { kind: 'symbolAlsoColor' as const, levels, color },
];
/** [Accel] คอสต์ N (ลดคอสต์ ...) */
const accel = (timing: 'main' | 'flash', cost: number, reduction: Partial<Record<Color, number>>, steps: Step[]) => ({ kind: 'accel' as const, timing, cost, reduction, steps });
const DESIGNATE: Step = may('ระบุสปิริต/อัลติเมทของคู่แข่ง 1 ตัวแล้วโจมตี', [{ do: 'chooseBlockers', filter: { types: SPIRITISH }, direct: true }], { opponentHas: { types: SPIRITISH } });
/** "ไม่รับผลเอฟเฟกต์ของคู่แข่ง" (ทุกประเภท รวมเบรฟ) */
const IMMUNE_ALL = (levels: number[], cond?: Condition) => ({ kind: 'effectImmune' as const, levels, scope: 'self' as const, colors: ALL_COLORS, types: [...ALL_SOURCES], ...(cond ? { if: cond } : {}) });

export const BS30_SCRIPTS: Record<string, CardScript> = {
  // ---------- เหลือง ----------
  // BS39-C033
  'ไมน์ดรา & ดิวิค': [alsoColor(ALL2, 'blue'), { kind: 'bounceImmuneAllies', levels: L2, if: sealed, filter: { types: SPIRIT, nameIncludes: ['วานร', 'ปีวอก'] } }],
  // BS39-C034
  โรโบรอฟ: [
    {
      kind: 'trigger',
      on: ['summon', 'attack'],
      levels: ALL2,
      if: sealed,
      steps: [may('สลับ (โซลคอร์) ในไลฟ์กับคอร์บนสปิริตนี้ 1 เม็ด เพื่อจั่วการ์ด 1 ใบ', [{ do: 'swapLifeSoulSelf', then: [draw()] }])],
    },
  ],
  // BS39-C035
  แฮมทัน: [
    { kind: 'coreFloor', levels: ALL3, filter: { types: SPIRITISH }, min: 'lv1' },
    { kind: 'trigger', on: 'oppAttack', levels: ALL3, subject: { card: { types: SPIRITISH, maxCost: 3 } }, steps: [{ do: 'gainLifeFromVoid', count: 1 }] },
  ],
  // BS39-C036
  'ราชินีผลไม้ แมงโกสตินา': [
    accel('flash', 3, { yellow: 2 }, [{ do: 'debuffChosenOpponent', amount: 3000, filter: { types: SPIRIT }, destroyAtZero: true } as Step]),
    { kind: 'trigger', on: 'mealtiplySummoned', levels: ALL3, ownTurnOnly: true, mainStepOnly: true, if: { soulOnSelf: true }, steps: [{ do: 'voidCore', to: 'subject', count: 1 }] },
  ],
  // BS39-M037: ชินชิลล่า "X เพื่อ Y" (ไม่มี "สามารถ") = บังคับเมื่อทำได้
  'ตัวตลกลำดับที่เก้า ชินชิลล่า': [
    onSummon(ALL3, [may('นำสปิริตของคู่แข่ง 1 ตัวกลับไปไว้ใต้สุดเด็ค: อัญเชิญการ์ดสปิริตในแทรชของคู่แข่ง 1 ใบ', [{ do: 'bounceOpponent', filter: { types: SPIRIT }, to: 'deckBottom' }, { do: 'ifBounced', steps: [{ do: 'summonOppTrashFree', filter: {} }] }], { all: [{ opponentHas: { types: SPIRIT } }, { opponentTrashAtLeast: 1 }] })]),
    {
      kind: 'trigger',
      on: ['destroyedByOpponent', 'depletedByOpponent'],
      levels: ALL3,
      steps: [may('ทิ้งการ์ดสปิริตสีเหลืองในมือ 1 ใบ เพื่อนำสปิริตนี้กลับขึ้นมือ', [{ do: 'discard', count: 1, filter: { types: ['spirit'], color: 'yellow' } }, { do: 'returnSelfToHand' }], { handHas: { types: ['spirit'], color: 'yellow' } })],
    },
  ],
  // BS39-C038
  'ภูตอาหารเลิศรส ดอลเช่': [
    { kind: 'trigger', on: ['summon', 'destroyed'], levels: ALL2, steps: [{ do: 'returnFromTrash', filter: { types: ['spirit'], family: PROCESSED } }] },
    {
      kind: 'activated',
      levels: L2,
      timing: 'attackFlash',
      label: 'นำสปิริต [แปรรูป] ของเรากลับขึ้นมือ: นำสปิริตคู่แข่งคอสต์ไม่เกินนั้นกลับขึ้นมือ',
      if: { allyHas: { types: SPIRIT, family: PROCESSED } },
      steps: [{ do: 'returnOwnToHand', filter: { types: SPIRIT, family: PROCESSED } }, { do: 'bounceOpponent', filter: { types: SPIRIT }, costFrom: 'chosen' }],
    },
  ],
  // BS39-R039
  'ราชาวานรลำดับที่เจ็ด วาลิน': [
    accel('flash', 4, { yellow: 3 }, [{ do: 'outsideToHand', filter: { types: ['spirit'] } }, when({ chosenIs: { types: ['spirit'], color: 'yellow' } }, [{ do: 'bounceOpponent', filter: { types: SPIRIT } }])]),
    { kind: 'trigger', on: 'allyAccelResolved', levels: L23, ownTurnOnly: true, attackStepOnly: true, if: sealed, steps: [{ do: 'symbolThisTurn', color: 'yellow', count: 1 }] },
  ],
  // BS39-R040
  'ผลมังกรไฟ พิทาย่า': [
    { kind: 'summonDestroyReduce', levels: [], filter: { types: SPIRIT, family: PROCESSED }, max: 5, per: 2 },
    {
      kind: 'trigger',
      on: ['attack', 'block'],
      levels: L23,
      if: { usedFewerThan: { key: 'bs30-pitaya', max: 1 } },
      steps: [may('นำการ์ดสปิริต [แปรรูป] ในแทรชขึ้นมือ เพื่อให้สปิริตนี้ฟื้นสภาพ', [{ do: 'markOnce', key: 'bs30-pitaya' }, { do: 'returnFromTrash', filter: { types: ['spirit'], family: PROCESSED } }, { do: 'refreshSelf' }], { trashHas: { types: ['spirit'], family: PROCESSED } })],
    },
  ],
  // BS39-C056
  เทพมารมายากล: [
    IMAGINE_RULE,
    onAttack([], [{ do: 'symbolThisTurn', color: 'yellow', count: 1, untilBattleEnd: true }, { do: 'battleBlockOnly', filter: { anyOf: [{ types: SPIRIT, minLevel: 3 }, { types: ['ultimate'], minLevel: 5 }] } }]),
    onAttack([], [may('เสื่อมสภาพสปิริตของคู่แข่ง 1 ตัว เพื่อนำคอร์จากวอยด์ 1 เม็ดวางบนสปิริตของเรา', [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }, { do: 'ifExhaustedAtLeast', n: 1, steps: [{ do: 'voidCore', to: 'ally', count: 1 }] }], { opponentHas: { types: SPIRIT, state: 'refresh' } })]),
  ],
  // BS39-R057
  เทพมารเหลือง: [
    IMAGINE_RULE,
    onSummon([1], [{ do: 'disableChosenOpponent', filter: { types: SPIRIT } } as Step]),
    onAttack([], [{ do: 'returnFromTrash', filter: { types: ['magic'], color: 'yellow' } }]),
    onAttack([], [{ do: 'returnFromTrash', filter: { types: ['magic'], color: 'yellow' } }]),
  ],
  // BS39-C064: บรรทัดแรก = mealtiplyNexusFree (revealSummon ถามวางก่อน แล้วเลือกอัญเชิญจากที่เหลือ · ผู้เล่นรายงาน 86.8.5)
  'No.14 ก็อดแอปเปิลริเวอร์': [
    { kind: 'mealtiplyNexusFree', levels: [] },
    [
      { kind: 'noMill', levels: ALL2 },
      // "เน็กซัสนี้" = self (ownNamed ใช้ได้กับสปิริต/อัลติเมทเท่านั้น · ผู้เล่นรายงาน 86.11.3: บัสเตอร์สเปียร์ทำลายได้ระหว่าง Seal)
      { kind: 'destroyImmune', levels: ALL2, if: sealed, scope: { self: true } },
    ],
    { kind: 'trigger', on: 'allyDestroyed', levels: L2, attackStepOnly: true, subject: { card: { types: SPIRIT, color: 'yellow' } }, steps: [draw()] },
  ],
  // BS39-R074
  สวีทซิมโฟนี: [
    { kind: 'magic', timing: 'flash', steps: [when(sealed, [{ do: 'symbolsZeroChosen', filter: { types: SPIRIT } }]), { do: 'endAttackStepIfAfterBattle', if: { lifeAtMost: 2 } }] },
  ],
  // BS39-C075
  เชียร์ริ่งซัพพอร์ต: [
    { kind: 'magic', timing: 'flash', steps: [{ do: 'refreshAllAllies', filter: { types: SPIRIT, costs: [2] } }, when({ refreshedByThisAtLeast: 3 }, [draw()])] },
  ],
  // BS39-MRV014
  'สัตว์ดวงดาวกิเลน รีน (REVIVAL)': [
    { kind: 'braveIgnoreCondition', levels: ALL3, filter: { names: ['สัตว์ดวงดาวกิเลน รีน (REVIVAL)'] } },
    {
      kind: 'effectDestroyStay',
      levels: L23,
      if: sealed,
      may: true,
      anyWay: true,
      cost: { label: 'นำสปิริต/อัลติเมทของคู่แข่ง 1 ตัวกลับขึ้นมือ', if: { opponentHas: { types: SPIRITISH } }, steps: [{ do: 'bounceOpponent', filter: { types: SPIRITISH } }], gate: 'bounced' },
    },
    onAttack([3], [{ do: 'debuffChosenOpponent', amount: 7000, filter: { types: SPIRIT }, destroyAtZero: true } as Step], braved),
  ],
  // BS39-CRV015
  'ม้าดาว โคลุตโต': [
    { kind: 'trigger', on: 'destroyed', levels: ALL2, steps: [{ do: 'opponentBravesToHand' }] },
    { kind: 'effectImmune', levels: ALL2, if: { not: { selfExhausted: true } }, scope: 'self', colors: ALL_COLORS, types: [...ALL_SOURCES] },
  ],
  // BS39-CRV016
  'นกดาว คูจา': [
    { kind: 'effectDestroyStay', levels: ALL3, allies: { types: SPIRIT, family: CROWN } },
    { kind: 'trigger', on: 'allyDestroyed', levels: L3, subject: { card: { types: SPIRIT, family: CROWN }, byOpponent: true }, steps: [draw(), { do: 'voidCore', to: 'reserve', count: 1 }] },
  ],
  // BS39-RRV017
  'นักบวชภูต แอนโดรเมดา': [
    { kind: 'triggerCounter', levels: [], steps: [{ do: 'guardUTriggerIf', filter: { color: 'yellow' }, then: [{ do: 'returnFromTrash', filter: { color: 'yellow' } }] }] },
    accel('flash', 4, { yellow: 2 }, [{ do: 'returnFromTrash', filter: { color: 'yellow' } }]),
  ],
  // BS39-CRV018
  'เทวดา โคม่า': [
    accel('flash', 7, { yellow: 2 }, [{ do: 'opponentCannotAttack', types: ['spirit', 'ultimate', 'brave'], block: true }]),
    onAttack(L23, [{ do: 'onBattleHitLife', steps: [{ do: 'gainLifeFromVoid', count: 1 }] }]),
  ],
  // BS39-CRV035
  เทือกเขาไม้บรรทัด: [
    { kind: 'trigger', on: 'ownSealed', levels: ALL2, steps: [may('นำการ์ดสปิริตที่วางอยู่นอกมือ 1 ใบกลับขึ้นมือ', [{ do: 'outsideToHand', filter: { types: ['spirit'] } }], { outsideHas: { types: ['spirit'] } })] },
    { kind: 'symbolsNoLife', levels: L2, minSymbols: 2, ownOnly: true },
  ],
  // BS39-XRVX05
  'เทพสงครามกันย์ วิแอร์เจ (REVIVAL)': [
    onSummon(ALL3, [when({ lifeAtMost: 5 }, [{ do: 'gainLifeFromVoid', count: 1 }, { do: 'bounceOpponent', filter: { types: SPIRIT } }])]),
    { kind: 'opponentAttackBan', levels: ALL3, filter: { types: SPIRITISH, costIn: [2, 3, 5, 7, 11, 13] } },
    { kind: 'replaceDestroy', levels: L23, subject: { card: { types: SPIRIT, families: [EMPEROR, MUSE] } }, toHand: true, afterDestroy: true, battle: true, auto: true },
  ],
  // BS39-X05
  'เทพภูตอาหารเลิศรส เอแคลร์-ชิฟฟอน': [
    accel('flash', 8, { yellow: 4 }, [{ do: 'debuffAllOpponent', amount: 13000, filter: { types: SPIRITISH }, destroyAtZero: true }, { do: 'draw', count: 1, per: { destroyedSpiritsByThis: true } } as Step]),
    { kind: 'handMagicAccelFree', levels: L2 },
  ],
  // ---------- เขียว ----------
  // BS39-C017
  ด็อกโครสลีปเปอร์: [
    { kind: 'summonSymbol', levels: ALL2, filter: ULT, color: 'ultimate', count: 1 },
    [
      { kind: 'staticBp', levels: L2, if: { ownSoulGone: true }, scope: { self: true }, amount: 10000 },
      { kind: 'extraSymbol', levels: L2, if: { ownSoulGone: true }, color: 'green', count: 1 },
    ],
  ],
  // BS39-C018
  'กันเนอร์-ฮัสกี้': [
    { kind: 'extraSymbol', levels: ALL2, if: { mainStep: true }, color: 'blue', count: 1 },
    { kind: 'noBurstMagicMainFlash', levels: ALL2 },
    { kind: 'trigger', on: 'destroyedByOpponent', levels: L2, steps: [{ do: 'voidCore', to: 'reserve', count: 2 }] },
  ],
  // BS39-C019
  'สัตว์กระโดดกระสุน อาร์คติกแฮร์': [
    { kind: 'quick' },
    onSummon(ALL2, [{ do: 'voidCore', to: 'reserve', count: 1 }]),
    onAttack(L2, [{ do: 'onBattleHitLife', steps: [life()] }], sealed),
  ],
  // BS39-C020
  'อัศวินลำดับที่สอง รูสเตอร์ไนท์': [
    onSummon(ALL2, [{ do: 'voidCore', to: 'self', count: 1 }, when(sealed, [{ do: 'voidCore', to: 'self', count: 1 }])]),
    { kind: 'staticBp', levels: L2, if: braved, scope: { self: true }, amount: 5000 },
  ],
  // BS39-R021
  'อัศวินลำดับที่สี่ ทราฟ-โอวล์': [
    { kind: 'quick' },
    { kind: 'effectDestroyStay', levels: ALL2, allies: { types: SPIRIT, families: [CLAW, SWARM] }, anyWay: true, payCost: 1 },
  ],
  // BS39-R022
  'ทหารปีจอลำดับที่เจ็ด เพอร์ซูเออร์-บอร์ซอย': [
    onAttack(ALL3, [{ do: 'voidCore', to: 'self', count: 1 }]),
    onAttack(L23, [{ do: 'battleNoBurst' }, when({ rush: { color: 'blue', count: 1 } }, [{ do: 'opponentMagicBanThisBattle', filter: {} }])]),
  ],
  // BS39-R023: เลือกตัวที่จะเสื่อมสภาพตอนอัญเชิญ (action summon.quickExhaust) แล้วลดคอสต์ก่อนจ่าย
  'อัศวินลำดับที่แปด คราวน์-เครน': [
    { kind: 'quickSummonExhaust', levels: ALL3 },
    onAttack(L23, [{ do: 'voidCore', to: 'reserve', count: 2 }]),
  ],
  // BS39-M024
  'อัศวินใหญ่ปีระกาลำดับที่สิบ อีกแลนซ์': [
    onSummon(ALL3, [{ do: 'exhaustOpponent', count: 2, filter: { types: SPIRITISH } }]),
    {
      kind: 'activated',
      levels: L23,
      timing: 'attackFlash',
      label: 'ส่งคอร์ในรีเสิร์ฟ/แทรชเรา 2 เม็ดไปวอยด์: นำสปิริต/อัลติเมทที่เสื่อมสภาพของคู่แข่งกลับไปไว้ใต้สุดเด็ค',
      if: { all: [{ selfAttacking: true }, { opponentHas: { types: SPIRITISH, state: 'exhausted' } }, { reserveTrashCoresAtLeast: 2 }] },
      steps: [{ do: 'ownReserveTrashToVoid', count: 2 }, { do: 'bounceOpponent', filter: { types: SPIRITISH, state: 'exhausted' }, to: 'deckBottom' }],
    },
  ],
  // BS39-R052
  เทพมารเขียว: [
    IMAGINE_RULE,
    onSummon([1], [{ do: 'bounceOpponent', filter: { types: SPIRIT, state: 'exhausted' } }]),
    onAttack([], [{ do: 'voidCore', to: 'self', count: 1 }]),
    onAttack([], [{ do: 'voidCore', to: 'self', count: 1 }]),
  ],
  // BS39-R053: Double Drive = เบรฟนี้รวมร่างทั้งซ้ายและขวากับ [กรงเล็บวิหค]/[หมู่ภมร]
  เทพมารปีก: [
    IMAGINE_RULE,
    onSummon([1], [{ do: 'exhaustOpponent', count: 2, filter: { types: SPIRITISH } }]),
    ...[0, 1].map(() =>
      onAttack([], [
        may('ทำลายสปิริต/อัลติเมทที่เสื่อมสภาพของคู่แข่ง 1 ตัว เพื่อส่งคอร์ไลฟ์คู่แข่ง 1 เม็ดลงรีเสิร์ฟ', [destroy({ types: SPIRITISH, state: 'exhausted' }), when({ destroyedByThisMatch: {} }, [life()])], {
          all: [{ doubleDrive: [CLAW, SWARM] }, { opponentHas: { types: SPIRITISH, state: 'exhausted' } }],
        }),
      ]),
    ),
  ],
  // BS39-C062
  กังหันปีกรวมพลัง: [
    {
      kind: 'trigger',
      on: 'oppAttack',
      levels: ALL2,
      subject: { card: { anyOf: [{ types: SPIRIT, noBraves: true }, { types: ['ultimate'] }] } },
      steps: [{ do: 'voidCore', to: 'self', count: 1 }],
    },
    { kind: 'quickCoresAsReserve', levels: L2 },
  ],
  // BS39-C070
  เชสไรด์: [
    { kind: 'trigger', on: 'endStep', zone: 'trash', ownTurnOnly: true, oncePerTurnByName: true, levels: [], steps: [{ do: 'selfFromTrashToHand' }] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }] },
  ],
  // BS39-C071
  เซเฟอร์วอร์เท็กซ์: [
    { kind: 'burst', on: 'afterOpponentAttack', steps: [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRITISH } }, { do: 'refreshChosenAlly', filter: { types: SPIRIT } }, { do: 'payToUseFlash' }] },
    {
      kind: 'magic',
      timing: 'flash',
      steps: [{ do: 'exhaustOpponent', count: 3, filter: { types: SPIRITISH } }, when({ allyHas: { types: SPIRIT, nameIncludes: ['เกล-ฟีนิกซ์'] } }, [{ do: 'bounceOpponent', filter: { types: SPIRITISH, state: 'exhausted' }, to: 'deckBottom' }])],
    },
  ],
  // BS39-CRV007
  'คอมพาส-มิงโก': [accel('flash', 4, { green: 2 }, [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRITISH } }]), onSummon(ALL2, [{ do: 'voidCore', to: 'reserve', count: 1 }])],
  // BS39-CRV008
  ซิเบลซ่าหอกแรก: [
    { kind: 'symbolsNoLife', levels: ALL2, minSymbols: 2 },
    onAttack(L2, [when({ firstAttackOfTurn: true }, [{ do: 'refreshSelf' }])], OWN_ATTACK_STEP),
    onAttack(L2, [{ do: 'buffSelf', amount: 6000, untilBattleEnd: true }], sealed),
  ],
  // BS39-CRV009
  โกคุราคุโจ: [{ kind: 'quick' }, onSummon(ALL2, [{ do: 'voidCore', to: 'reserve', count: 1 }]), { kind: 'trigger', on: ['attack', 'block'], levels: L2, if: braved, steps: [{ do: 'battleNoBurst' }] }],
  // BS39-CRV010
  'นักรบหนุ่ม อุนเพียวรุ': [
    onAttack(ALL2, [
      {
        do: 'atBattleEnd',
        steps: [
          may('แยกเบรฟ 1 ใบออกจากสปิริตรวมร่างของเรา แล้วรวมร่างกับสปิริตของเรา 1 ตัว', [{ do: 'braveFieldOntoUltimate', filter: { types: ['brave'] }, hostFilter: { types: SPIRIT } }], { allyHas: { types: SPIRITISH, hasBraves: true } }),
        ],
      },
    ]),
    onAttack(L2, [may('อัญเชิญการ์ดสปิริตสีเขียวคอสต์ 4 ในมือ 1 ใบโดยไม่จ่ายคอสต์', [{ do: 'summonFromHandFree', filter: { types: ['spirit'], color: 'green', costs: [4] } }], { handHas: { types: ['spirit'], color: 'green', costs: [4] } })], braved),
  ],
  // BS39-CRV025
  'หมาป่าดาบ เบโอ-วูล์ฟ': [
    IMAGINE_RULE,
    { kind: 'trigger', on: 'allyWonBattle', levels: [], subject: { self: true, attacker: true }, if: { battleDestroyedOnly: { types: ['ultimate'] } }, steps: [life(2)] },
    { kind: 'trigger', on: 'allyWonBattle', levels: [], subject: { self: true, attacker: true }, if: { battleDestroyedOnly: { types: SPIRIT } }, steps: [life(2)] },
  ],
  // BS39-CRV032
  ประตูไม้ยักษ์: [
    { kind: 'trigger', on: 'ownSealed', levels: ALL2, steps: [{ do: 'buffChosen', amount: 10000, ally: true, filter: { types: SPIRIT } }] },
    { kind: 'trigger', on: ['allyDestroyed', 'allyDepletedByOpponent'], levels: L2, subject: { card: EMPEROR_OR_CROWN, byOpponent: true }, steps: [{ do: 'voidCore', to: 'reserve', count: 1 }] },
  ],
  // BS39-RRV040
  ไทรแองเกิลแทรป: [
    { kind: 'triggerCounter', levels: [], steps: [{ do: 'guardUTriggerIf', filter: { color: 'green' } }] },
    {
      kind: 'magic',
      timing: 'flash',
      noDispersion: true,
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'เสื่อมสภาพสปิริต/อัลติเมทของคู่แข่ง 1 ตัว', steps: [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRITISH } }] },
            { label: 'เสื่อมสภาพสปิริต/อัลติเมทคอสต์ไม่เกิน 3 ของคู่แข่ง 3 ตัว', steps: [{ do: 'exhaustOpponent', count: 3, filter: { types: SPIRITISH, maxCost: 3 } }] },
          ],
        },
      ],
    },
  ],
  // BS39-XRVX03
  'เทพพฤกษาแกะขาว เซฟิโร-แอรีส (REVIVAL)': [
    { kind: 'summonExhausted', levels: ALL3, anyStep: true, filter: { types: ['spirit', 'ultimate', 'brave'], notFamilies: [SWARM, CLAW, IMAGINE] } },
    {
      kind: 'trigger',
      on: ['attack', 'block'],
      levels: L23,
      if: { all: [sealed, { usedFewerThan: { key: 'bs30-sephiro', max: 1 } }] },
      steps: [{ do: 'markOnce', key: 'bs30-sephiro' }, { do: 'refreshSelf' }],
    },
    { kind: 'coreRemovalImmune', levels: L3, filter: { types: SPIRITISH }, bothSides: true },
  ],
  // BS39-X03
  'สุดยอด-สิบสองจักรพรรดิเทพ เกล-ฟีนิกซ์ Z': [
    { kind: 'quick', attackStepOnly: true, if: sealed, asCost: 4, anyCores: true },
    { kind: 'trigger', on: ['attack', 'block'], levels: ALL2, steps: [may('Seal: นำ (โซลคอร์) ของสปิริตนี้ไปวางที่ไลฟ์', [{ do: 'seal', from: 'self' }], { soulOnSelf: true })] },
    {
      kind: 'activated',
      levels: L2,
      timing: 'attackFlash',
      // ข้อความไม่มีจำกัดจำนวนครั้ง (ผู้เล่นรายงาน 86.8.5: เคยใส่เทิร์นละ 1)
      label: 'Thunder Soar: จ่ายคอสต์ 1 ฟื้นสภาพ [จักรพรรดิเทพ] 1 ตัว และสปิริตนี้ไม่ถูกป้องกันโดยตัวที่มีคอร์ไม่เกินคอร์บนสปิริตนี้',
      if: { all: [sealed, { selfAttacking: true }] },
      steps: [{ do: 'payBurstTax', cost: 1, label: 'Thunder Soar: จ่ายคอสต์ 1', then: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, family: EMPEROR } }, { do: 'unblockableByCoresAtMostSelf' }] }],
    },
  ],
  // ---------- ม่วง ----------
  // BS39-C010
  เทียร์สเนค: [alsoColor(ALL2, 'green'), { kind: 'trigger', on: 'ownSealed', levels: L2, steps: [{ do: 'buffChosen', amount: 10000, ally: true, filter: { types: SPIRIT, family: EMPEROR } }] }],
  // BS39-C011
  'ช่างซ่อมบำรุงลำดับที่สอง อินฟินิสเนค': [
    [
      { kind: 'bounceImmuneAllies', levels: ALL2, filter: { names: ['ช่างซ่อมบำรุงลำดับที่สอง อินฟินิสเนค'] } },
      { kind: 'handImmune', levels: ALL2 },
    ],
    { kind: 'trigger', on: ['destroyedByOpponent', 'depletedByOpponent'], levels: ALL2, steps: [destroy({ types: SPIRIT, state: 'exhausted' })] },
  ],
  // BS39-R012
  'นักบวชปีมะเส็งลำดับที่สอง แอปส์': [
    onSummon(ALL3, [{ do: 'discardDuel', then: [destroy({ types: SPIRITISH, maxCores: 2 })] }]),
    { kind: 'trigger', on: 'destroyed', levels: L23, if: sealed, steps: [{ do: 'reserveToLife', count: 1 }] },
  ],
  // BS39-C013
  'เอ็กซ์ซี้ด-รีเบิร์ธ': [
    {
      kind: 'trigger',
      on: ['attack', 'block'],
      levels: ALL3,
      steps: [
        may('ทิ้งใบบนสุดเด็คเรา 3 ใบ', [{ do: 'millSelf', count: 3 }, when({ milledByThisMatch: { types: ['spirit'], nameIncludes: ['สิบสองจักรพรรดิเทพ'] } }, [{ do: 'removeOpponentCores', count: 2, filter: { types: SPIRITISH }, to: 'reserve' }])], { deckAtLeast: 1 }),
      ],
    },
    onAttack(L23, [may('ระบุสปิริตของคู่แข่งที่มีคอร์ตั้งแต่ 3 เม็ด 1 ตัวแล้วโจมตี', [{ do: 'chooseBlockers', filter: { types: SPIRIT, minCores: 3 }, direct: true }], { opponentHas: { types: SPIRIT, minCores: 3 } })]),
  ],
  // BS39-R014
  'มังกรดำลำดับที่เก้า ออบซิเดียน-ดราก้อน': [
    onSummon(ALL3, [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRITISH }, to: 'trash', per: { allies: { types: SPIRIT, family: EMPEROR } } } as Step]),
    onAttack(L23, [destroy({ types: SPIRITISH, state: 'exhausted' }), { do: 'symbolThisTurn', color: 'own', count: 1, per: { destroyedSymbolsByThis: true }, untilBattleEnd: true }], braved),
  ],
  // BS39-M015
  'มังกรผลึกลำดับที่เจ็ด อเมทิสต์-ดราก้อน-โซนิค': [
    onSummon(ALL3, [
      draw(2),
      {
        do: 'summonFreeHandOrTrash',
        filter: { types: ['brave'] },
        max: 1,
        then: [when({ chosenIs: IMAGINE_BRAVE }, [{ do: 'removeOpponentCores', count: 1, perPick: 99, filter: ULT, to: 'reserve' } as Step])],
      },
    ]),
    onAttack(L23, [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT }, to: 'reserve', per: { allies: EMPEROR_OR_CROWN } } as Step], braved),
  ],
  // BS39-C016
  'อุโรโวเรียส-รีเบิร์ธ': [
    { kind: 'trigger', on: ['summon', 'destroyed'], levels: ALL3, steps: [{ do: 'removeOpponentCores', count: 3, filter: { types: SPIRITISH }, to: 'trash', opponentChooses: true }] },
    {
      kind: 'trigger',
      on: 'allyDestroyed',
      levels: L23,
      ownTurnOnly: true,
      attackStepOnly: true,
      if: sealed,
      subject: { nameIncludes: ['สิบสองจักรพรรดิเทพ'], byOpponent: true },
      steps: [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRITISH }, to: 'void' }],
    },
  ],
  // BS39-C050
  เทพมารกาลเวลา: [
    IMAGINE_RULE,
    { kind: 'trigger', on: 'allySummoned', zone: 'trash', levels: [], subject: { card: { types: SPIRIT, family: EMPEROR } }, steps: [may('นำการ์ดเบรฟนี้ในแทรชกลับขึ้นมือ', [{ do: 'selfFromTrashToHand' }])] },
  ],
  // BS39-R051
  เทพมารม่วง: [
    IMAGINE_RULE,
    onSummon([1], [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRITISH }, to: 'reserve' }]),
    onAttack([], [destroy({ types: SPIRIT, state: 'exhausted' })]),
    onAttack([], [destroy({ types: SPIRIT, state: 'exhausted' })]),
  ],
  // BS39-C061
  วิหารบูชาจักรพรรดิเทพ: [
    { kind: 'trigger', on: 'oppBraved', levels: ALL2, oppTurnOnly: true, mainStepOnly: true, steps: [{ do: 'exhaustSubject' }] },
    { kind: 'reductionAlsoColors', levels: L2, colors: ['purple'], allies: { types: SPIRIT, family: EMPEROR } },
  ],
  // BS39-C068
  เดดลี่แอช: [
    {
      kind: 'magic',
      timing: 'flash',
      noDispersion: true,
      steps: [{ do: 'opponentDestroysOwn', filter: { types: SPIRITISH } }, { do: 'destroyOwn', filter: { types: SPIRITISH }, stayIf: { types: SPIRIT, family: EMPEROR } }],
    },
  ],
  // BS39-R069
  เฮฟเวนส์เวนเจนซ์: [
    { kind: 'magic', timing: 'flash', steps: [when(sealed, [{ do: 'coresOffEverySpirit', to: 'reserve', opponentOnly: true, filter: { types: SPIRITISH } } as Step], [{ do: 'coresOffEverySpirit', to: 'reserve', opponentOnly: true, filter: { types: SPIRITISH, maxCost: 5 } } as Step])] },
  ],
  // BS39-CRV004: Immortality 3/5/6
  กลาซยาฮาวด์: [
    {
      kind: 'trigger',
      on: 'allyDestroyed',
      zone: 'trash',
      attackStepOnly: true,
      levels: [],
      subject: { card: { types: SPIRIT, costs: [3, 5, 6] } },
      steps: [{ do: 'summonFromTrash', filter: { names: ['กลาซยาฮาวด์'] } }],
    },
    { kind: 'trigger', on: ['summon', 'destroyed'], levels: ALL2, steps: [draw()] },
  ],
  // BS39-CRV005: Immortality 3/5/7
  ไจนากัน: [
    {
      kind: 'trigger',
      on: 'allyDestroyed',
      zone: 'trash',
      attackStepOnly: true,
      levels: [],
      subject: { card: { types: SPIRIT, costs: [3, 5, 7] } },
      steps: [{ do: 'summonFromTrash', filter: { names: ['ไจนากัน'] } }],
    },
    { kind: 'trigger', on: 'destroyed', levels: ALL3, steps: [{ do: 'removeOpponentCores', count: 2, oneTarget: true, filter: { types: SPIRITISH }, to: 'reserve' }] },
  ],
  // BS39-MRV006
  'เทพจักรพรรดิราชันอสรพิษ แอสเคลปิโอซ (REVIVAL)': [
    { kind: 'burst', on: 'afterAllyDestroyedByOpponent', steps: [when({ lifeAtMost: 2 }, [{ do: 'removeOpponentCores', count: 1, perPick: 99, filter: { types: SPIRITISH }, to: 'void' } as Step]), { do: 'summonThisFree' }] },
    { kind: 'burstSelfProtect', levels: [], if: sealed },
    { kind: 'replaceDestroy', levels: L23, subject: { card: { types: SPIRIT, families: [EMPEROR, 'ภูตอสรพิษ'] } }, battle: true, battleOnly: true, state: 'refresh', if: OWN_ATTACK_STEP },
  ],
  // BS39-RRV024
  'ราชาอสรพิษอัศวิน เพนดรากอน (REVIVAL)': [
    IMAGINE_RULE,
    onSummon([1], [{ do: 'removeOpponentCores', count: 2, oneTarget: true, filter: { types: SPIRITISH }, to: 'reserve' }]),
    onAttack([], [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRITISH }, to: 'reserve' }, when({ depletedByThis: { types: SPIRITISH } }, [draw()])]),
    onAttack([], [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRITISH }, to: 'reserve' }, when({ depletedByThis: { types: SPIRITISH } }, [draw()])]),
  ],
  // BS39-CRV030
  คฤหาสน์รูปเคารพ: [
    { kind: 'trigger', on: 'ownSealed', levels: ALL2, steps: [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRITISH }, to: 'reserve' }] },
    { kind: 'trigger', on: 'allySummoned', levels: L2, subject: { card: EMPEROR_OR_CROWN }, steps: [{ do: 'removeOpponentCores', count: 1, untilOne: true, filter: { types: SPIRITISH }, to: 'reserve' }] },
  ],
  // BS39-CRV031
  ผืนผ้าใบวาดวันสิ้นโลก: [
    {
      kind: 'trigger',
      on: 'allyAttack',
      levels: ALL2,
      ownTurnOnly: true,
      attackStepOnly: true,
      subject: { card: EMPEROR_OR_CROWN },
      steps: [may('ระบุสปิริต/อัลติเมทที่เสื่อมสภาพของคู่แข่ง 1 ตัวแล้วโจมตี', [{ do: 'chooseBlockers', filter: { types: SPIRITISH, state: 'exhausted' }, direct: true }], { opponentHas: { types: SPIRITISH, state: 'exhausted' } })],
    },
    {
      kind: 'trigger',
      on: 'allyDestroyed',
      levels: L2,
      ownTurnOnly: true,
      attackStepOnly: true,
      if: sealed,
      // "เอฟเฟกต์นี้ไม่ซ้อนกัน" = ผืนผ้าใบหลายใบทำงานใบเดียวต่อเหตุการณ์
      noStack: true,
      subject: { byBattle: true, card: { types: SPIRIT, family: EMPEROR, anyOf: [{ color: 'purple' }, { color: 'green' }] } },
      steps: [life()],
    },
  ],
  // BS39-CRV039
  บูเทสคอล: [
    { kind: 'triggerCounter', levels: [], steps: [{ do: 'guardUTriggerIf', filter: { color: 'purple' } }] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'summonFromTrash', filter: { types: ['spirit'], color: 'purple', family: CROWN } }] },
  ],
  // BS39-XRVX02
  'เทพโจรมัจฉาคู่ พิสเคกาเลออน (REVIVAL)': [
    onSummon(ALL2, [{ do: 'coresOffEverySpirit', opponentOnly: true, filter: { types: SPIRITISH } } as Step, when(sealed, [{ do: 'summonBanThisTurn', maxCost: 99, types: ['ultimate'], untilOwnStart: true }])]),
    { kind: 'trigger', on: 'allyDestroyed', levels: L2, subject: { card: { types: SPIRIT, families: [EMPEROR, CROWN, STAR_SOUL] } }, steps: [{ do: 'opponentDiscards', count: 1 }] },
  ],
  // BS39-X02
  'สิบสองจักรพรรดิเทพแห่งปีมะเส็ง เทียมาโด': [
    onAttack(ALL3, [may('Seal: นำ (โซลคอร์) ของสปิริตนี้ไปวางที่ไลฟ์', [{ do: 'seal', from: 'self' }], { soulOnSelf: true })]),
    // Divine Strike: ระหว่างที่สปิริต [จักรพรรดิเทพ] ของเราโจมตี คู่แข่งต้องส่งคอร์ไลฟ์ 1 เม็ดไปวอยด์ก่อนป้องกัน
    {
      kind: 'trigger',
      on: 'allyAttack',
      levels: ALL3,
      ownTurnOnly: true,
      attackStepOnly: true,
      if: sealed,
      subject: { card: { types: SPIRIT, family: EMPEROR } },
      steps: [{ do: 'blockTax', reserveToTrash: 0, lifeToReserve: 1, lifeToVoid: true }],
    },
    // God Army
    onAttack(
      L23,
      [
        may('อัญเชิญการ์ดสปิริต [จักรพรรดิเทพ] ในมือ 1 ใบโดยไม่จ่ายคอสต์', [{ do: 'summonFromHandFree', filter: { types: ['spirit'], family: EMPEROR } }], { handHas: { types: ['spirit'], family: EMPEROR } }),
        may('อัญเชิญการ์ดสปิริต [จักรพรรดิเทพ] ในแทรช 1 ใบโดยไม่จ่ายคอสต์', [{ do: 'summonFromTrashFree', filter: { types: ['spirit'], family: EMPEROR } } as Step], { trashHas: { types: ['spirit'], family: EMPEROR } }),
      ],
      sealed,
    ),
  ],
  // ---------- แดง ----------
  เรซซิ่งโอโคโจ: [
    { kind: 'extraSymbol', levels: ALL2, if: { ownMainStep: true }, color: 'white', count: 1 },
    { kind: 'trigger', on: 'ownSealed', levels: L2, steps: [{ do: 'symbolChosenAllyThisTurn', color: 'red', count: 1, filter: { types: SPIRIT, family: EMPEROR } }] },
  ],
  // BS39-C002: ไม่กลับขึ้นมือ/เด็คด้วยเอฟเฟกต์คู่แข่ง (bounceImmuneAllies เฉพาะชื่อนี้) + การ์ดในมือเราไม่รับผลเอฟเฟกต์คู่แข่ง
  'ช่างซ่อมลำดับที่สาม เมนเทนแนนซ์-ดองกี้': [
    { kind: 'trigger', on: ['summon', 'destroyed'], levels: ALL2, steps: [{ do: 'destroyOpponentBrave', anyHost: true }] },
    [
      { kind: 'bounceImmuneAllies', levels: ALL2, filter: { names: ['ช่างซ่อมลำดับที่สาม เมนเทนแนนซ์-ดองกี้'] } },
      { kind: 'handImmune', levels: ALL2 },
    ],
  ],
  'สมิงปีมะเมียลำดับที่เจ็ด ไฮเลออน': [
    onAttack(ALL3, [
      { do: 'buffSelf', amount: 4000, untilBattleEnd: true },
      may('นำ (โซลคอร์) ในไลฟ์ไปวางบนสปิริต [จักรพรรดิเทพ]/[สิบมงกุฎ] ของเรา: สปิริตนี้ได้รับเจ็มแดง +1', [{ do: 'lifeSoulToAlly', filter: EMPEROR_OR_CROWN, then: [{ do: 'symbolThisTurn', color: 'red', count: 1, untilBattleEnd: true }] }], {
        all: [sealed, { allyHas: EMPEROR_OR_CROWN }],
      }),
    ]),
  ],
  // BS39-C004: ระบุอัลติเมท = BP+10000 (chosenIs ของ chooseBlockers)
  ชูตติ้งซีบรา: [
    onAttack(ALL3, [
      may('ระบุสปิริต/อัลติเมทของคู่แข่ง 1 ตัวแล้วโจมตี', [{ do: 'chooseBlockers', filter: { types: SPIRITISH }, direct: true }, when({ chosenIs: ULT }, [{ do: 'buffSelf', amount: 10000, untilBattleEnd: true }])], {
        opponentHas: { types: SPIRITISH },
      }),
    ]),
    onAttack(L23, [draw(2)], braved),
  ],
  'สมิงปีขาลลำดับที่หนึ่ง มัค-ทีก้า': [
    onSummon(ALL3, [
      may('เปิดการ์ด 3 ใบจากบนสุดเด็ค: นำสปิริต [จักรพรรดิเทพ] หรือเบรฟ [อิมาจิน] 1 ใบขึ้นมือ', [{ do: 'revealPickRestTrash', count: 3, filter: { anyOf: [{ types: ['spirit'], family: EMPEROR }, IMAGINE_BRAVE] } }], { deckAtLeast: 1 }),
    ]),
    [
      { kind: 'colorAlso', levels: ALL3, color: 'white' },
      { kind: 'symbolAlsoColor', levels: ALL3, color: 'white' },
    ],
    onAttack(L23, [destroy(bp(6000))]),
  ],
  // BS39-R006: อิมาจินเบรฟถูกอัญเชิญด้วยเอฟเฟกต์นี้ = ทำลายเน็กซัส (chosenIs ของ summonFromHandFree)
  'จิ้งจอกลำดับที่เก้า อิมาจ-ฟ็อกซ์': [
    onSummon(ALL3, [{ do: 'summonFromHandFree', filter: { types: ['brave'] }, then: [when({ chosenIs: IMAGINE_BRAVE }, [destroy(NEXUS)])] }]),
    { kind: 'oppUltimatesTargetable', levels: L23, filter: BRAVED, if: { all: [braved, OWN_ATTACK_STEP] } },
  ],
  'เคานต์เพลิงนรก เดเฟล': [
    { kind: 'trashImmune' },
    onSummon(ALL3, [when({ ownSoulGone: true }, [{ do: 'soulDriveOthers', excludeNames: [], any: true, names: [BRAM] }])]),
    [
      onAttack(L23, [destroy({ types: ['ultimate'], minBp: 10000 })], OWN_ATTACK_STEP),
      { kind: 'trigger', on: 'allyAttack', levels: L23, ownTurnOnly: true, attackStepOnly: true, subject: { types: ['ultimate'] }, steps: [destroy({ types: ['ultimate'], minBp: 10000 })] },
    ],
  ],
  อิมาจินฮอร์ส: [
    { kind: 'staticBp', levels: ALL2, if: braved, scope: { own: BRAVED }, amount: 10000 },
    { kind: 'extraSymbol', levels: L2, if: { all: [braved, OWN_ATTACK_STEP] }, color: 'red', count: 1, allies: BRAVED },
  ],
  // BS39-M009: เบิร์ส = ทำลายสปิริต/เบรฟที่คู่แข่งอัญเชิญด้วยเอฟเฟกต์ (การ์ดต้นเหตุของเบิร์ส)
  'เทพสามอาชาลำดับที่ห้า โกโดลฟิน': [
    { kind: 'burst', on: 'afterOpponentSummonedByEffect', steps: [{ do: 'destroySubject', all: true }, { do: 'summonThisFree' }] },
    { kind: 'extraSymbol', levels: L23, if: OWN_ATTACK_STEP, color: 'red', count: 1, allies: EMPEROR_OR_CROWN },
  ],
  // BS39-C048 อิมาจินเบรฟ: "ทั้งหมดที่มี Shield/Ultra Shield" = ของผู้เล่นทุกคน
  เทพมารสายฟ้า: [
    IMAGINE_RULE,
    onSummon([1], [
      {
        do: 'chooseOne',
        options: [
          { label: 'ทำลายสปิริต/อัลติเมททั้งหมดที่มี Shield/Ultra Shield', if: { any: [{ opponentHas: { types: SPIRITISH, hasShield: true } }, { allyHas: { types: SPIRITISH, hasShield: true } }] }, steps: [{ do: 'destroyAllOpponent', filter: { types: SPIRITISH, hasShield: true }, bothSides: true }] },
          { label: 'ทำลายสปิริต BP ไม่เกิน 5000 ของคู่แข่ง 1 ตัว', if: { opponentHas: bp(5000) }, steps: [destroy(bp(5000))] },
        ],
      },
    ]),
  ],
  เทพมารแดง: [IMAGINE_RULE, onSummon([1], [{ do: 'destroyOpponentBrave', anyHost: true }]), onAttack([], [draw()]), onAttack([], [draw()])],
  สนามแข่งแห่งความหลงใหล: [
    {
      kind: 'trigger',
      on: 'lifeLost',
      levels: ALL2,
      oppTurnOnly: true,
      attackStepOnly: true,
      steps: [
        may('เปิดการ์ดบนสุดเด็ค 1 ใบ (สปิริตสีแดง [จักรพรรดิเทพ]/[สิบมงกุฎ] อัญเชิญไม่จ่ายคอสต์ได้)', [{ do: 'revealSummon', count: 1, filter: { ...EMPEROR_OR_CROWN, types: ['spirit'], color: 'red' }, max: 1, rest: 'trash' }], { deckAtLeast: 1 }),
      ],
    },
    { kind: 'trigger', on: 'allyBlocked', levels: L2, ownTurnOnly: true, attackStepOnly: true, steps: [draw()] },
  ],
  ทเวลฟ์เอนเนอร์จี: [
    { kind: 'magic', timing: 'main', steps: [{ do: 'handCostSetThisTurn', filter: { types: ['spirit'], nameIncludes: ['สิบสองจักรพรรดิเทพ'] }, cost: 'life' }] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 3000, filter: { types: SPIRIT } }] },
  ],
  เอ็กซ์ซี้ดเฟลม: [
    { kind: 'fullReductionIfAlly', name: 'เอ็กซ์ซี้ด', includes: true },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'opponentTotalBp', maxTotal: 15000, action: 'destroy', filter: { types: SPIRITISH } }, { do: 'destroyAllOpponent', filter: NEXUS }] },
  ],
  อควิลาม: [
    onAttack(ALL3, [{ do: 'buffSelf', amount: 5000, untilBattleEnd: true }, when(sealed, [{ do: 'destroyOpponentBrave', anyHost: true }])]),
    onAttack(L23, [DESIGNATE]),
  ],
  // BS39-CRV002: [จักรพรรดิเทพ]/[สิบมงกุฎ] ของเราถูกทำลายโดยคู่แข่ง = อัญเชิญอิมาจินเบรฟจากมือ → ตัวนั้นคงอยู่ (เสื่อมสภาพ)
  'สัตว์เขาดาว ยูนิกอนท์': [
    {
      kind: 'trigger',
      on: 'allyDestroyed',
      levels: ALL3,
      subject: { byOpponent: true, types: SPIRIT, families: [EMPEROR, CROWN] },
      steps: [
        may('อัญเชิญอิมาจินเบรฟในมือ 1 ใบไม่จ่ายคอสต์: สปิริตนั้นคงอยู่บนฟิลด์ (เสื่อมสภาพ)', [{ do: 'summonFromHandFree', filter: IMAGINE_BRAVE, then: [{ do: 'staySelfFromWaiting', subject: true, voidCores: 0, exhausted: true }] }], {
          handHas: IMAGINE_BRAVE,
        }),
      ],
    },
    { kind: 'trigger', on: 'allySummoned', levels: L23, subject: { types: ['brave'], family: IMAGINE, byEffect: true }, steps: [draw()] },
  ],
  'เจ้าชายมังกรสิงห์ เลโอกูลัส': [
    onSummon(ALL2, [when(sealed, [destroy(bp(10000, SPIRITISH))], [destroy(bp(7000, SPIRITISH))]), when({ destroyedByThisMatch: {} }, [draw()])]),
  ],
  เทือกเขาโต๊ะตระหง่าน: [
    { kind: 'trigger', on: 'ownSealed', levels: ALL2, steps: [destroy(bp(6000, SPIRITISH))] },
    { kind: 'bounceImmuneAllies', levels: L2, filter: EMPEROR_OR_CROWN },
  ],
  ถิ่นกำเนิดแห่งดาบ: [
    onSummon(ALL2, [{ do: 'summonFromHandFree', filter: IMAGINE_BRAVE }]),
    { kind: 'trigger', on: 'allySummoned', levels: L2, ownTurnOnly: true, mainStepOnly: true, subject: { types: ['brave'] }, steps: [draw()] },
  ],
  ซาจิตตาเฟลม: [
    { kind: 'triggerCounter', levels: [], steps: [{ do: 'guardUTriggerIf', filter: { colorsAny: ['red', 'white'] } }] },
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'ทำลายสปิริต/อัลติเมทของคู่แข่ง BP รวมไม่เกิน 7000', if: { opponentHas: { types: SPIRITISH, maxBp: 7000 } }, steps: [{ do: 'opponentTotalBp', maxTotal: 7000, action: 'destroy', filter: { types: SPIRITISH } }] },
            { label: 'ทำลายเน็กซัสของคู่แข่ง 1 ใบ', if: { opponentHas: NEXUS }, steps: [destroy(NEXUS)] },
          ],
        },
      ],
    },
  ],
  // BS39-XRVX01: ใบเดิม BS12-X02 เทียบเจ็มเฉพาะผู้ป้องกันที่เป็นสปิริต → ใบนี้รวมอัลติเมท · ไลฟ์ไปแทรช
  'เทพมังกรพฤษภทอง ดราโกนิก-ทอรัส (REVIVAL)': [
    onAttack(ALL3, [{ do: 'mustBlock' }]),
    { kind: 'trigger', on: 'blocked', levels: L23, steps: [{ do: 'symbolCompareLife', to: 'trash' }] },
    onAttack(L3, [{ do: 'symbolThisTurn', color: 'red', count: 1, untilBattleEnd: true, per: { allies: STARS } }], sealed),
  ],
  // BS39-X01: Super Seal = Seal จากสปิริตนี้ แล้วเลเวลสูงสุดในเทิร์นนี้ · Flaming Run The Distance (炎走破)
  // จบการต่อสู้ที่ถูกป้องกันโดยตัวที่เลือกระบุ (blockedByDesignated) = ไลฟ์ต่อสปิริต/อัลติเมทของคู่แข่งที่เราทำลายในการต่อสู้นี้ (battleKills)
  'สุดยอด-สิบสองจักรพรรดิเทพ เอ็กซ์ซี้ด ฟอร์มูล่า': [
    onAttack([1, 2, 3, 4], [may('Super Seal: นำ (โซลคอร์) บนสปิริตนี้ไปวางไลฟ์เรา — ในเทิร์นนี้สปิริตนี้ถือว่าเป็น Lv สูงสุด', [{ do: 'seal', from: 'self' }, { do: 'maxLevelThisTurn', target: 'self' }], { soulOnSelf: true })]),
    onAttack(
      [2, 3, 4],
      [
        // "กี่ตัวก็ได้ แต่ไม่เกินจำนวน [จักรพรรดิเทพ]/[สิบมงกุฎ] ของเรา" = เลือก 0..N (ผู้เล่นรายงาน 86.8.6: เดิมบังคับครบ)
        { do: 'destroyChosenOpponent', filter: { types: SPIRITISH }, bpFrom: 'self', count: 1, upTo: true, per: { allies: EMPEROR_OR_CROWN } } as Step,
        // ผลตอนจบการต่อสู้อยู่ในตัวเลือกระบุ (ไม่ระบุ = ไม่มีฉากเอฟเฟกต์ทำงานตอนจบ · ผู้เล่นรายงาน 86.8.5)
        may(
          'ระบุสปิริต/อัลติเมทของคู่แข่ง 1 ตัวแล้วโจมตี',
          [
            { do: 'chooseBlockers', filter: { types: SPIRITISH }, direct: true },
            { do: 'atBattleEnd', steps: [when({ all: [{ blockedByDesignated: true }, { attackerOnField: true }] }, [{ do: 'opponentLifeToReserve', count: 1, per: { battleKills: true } }])] },
          ],
          { opponentHas: { types: SPIRITISH } },
        ),
      ],
      sealed,
    ),
  ],
  // BS39-XX01 / XX02: Advent (煌臨)
  'มังกรจักรพรรดิเทพต้นกำเนิด ไดออริจิน': [
    { kind: 'advent', target: { types: ['spirit'], family: CROWN, minCost: 5 } },
    { kind: 'trigger', on: 'advent', levels: ALL3, steps: [may('ทำลายอัลติเมทของคู่แข่ง 1 ตัว: ไลฟ์คู่แข่ง 1 เม็ดไปรีเสิร์ฟ', [destroy(ULT), when({ destroyedByThisMatch: {} }, [life()])], { opponentHas: ULT })] },
    {
      kind: 'activated',
      levels: L23,
      timing: 'attackFlash',
      label: 'ทิ้งการ์ด Advent ต้นทาง 1 ใบ: ทำลายสปิริตของคู่แข่ง 1 ตัว',
      if: { all: [{ selfAdvented: true }, { opponentHas: { types: SPIRIT } }] },
      steps: [{ do: 'discardAdventSource', then: [destroy({ types: SPIRIT })] }],
    },
  ],
  'เทพดาราจักร โซดิแอค-ปิโอส': [
    { kind: 'advent', target: { types: ['spirit'], family: GALAXY, minCost: 5 } },
    onAttack(ALL3, [may('ทิ้งการ์ด Advent ต้นทาง 1 ใบ: ฟื้นสภาพสปิริตนี้ และจะไม่ถูกป้องกัน', [{ do: 'discardAdventSource', then: [{ do: 'refreshSelf' }, { do: 'battleUnblockable' }] }], { selfAdvented: true })]),
    IMMUNE_ALL(L23, { selfAdvented: true }),
  ],
  'ราชาเทพผู้ชั่วร้าย เดสเปียร์ส': [
    onSummon(U345, [{ do: 'keepDestroyRest' }]),
    { kind: 'trigger', on: ['attack', 'block'], levels: U345, steps: [{ do: 'opponentLifeSoulToTrash' }] },
    { ...IMMUNE_ALL(U45), types: [...ALL_SOURCES] },
  ],
  // ---------- ขาว ----------
  // BS39-C025: ขณะมีโซลคอร์ = โจมตีไม่ได้ + ไม่รับผลเอฟเฟกต์ของคู่แข่ง · ผู้เล่นทุกคนลดคอสต์การ์ดคอสต์ ≤3 ไม่ได้
  แพนกอน: [
    [IMMUNE_ALL(ALL2, { soulOnSelf: true }), { kind: 'cannotAttack', levels: ALL2, if: { soulOnSelf: true } }],
    { kind: 'opponentNoReduction', levels: ALL2, maxCost: 3, bothSides: true, types: ['spirit', 'ultimate'] },
  ],
  // BS39-C026
  'มนุษย์จักรกลสำรวจ จิราฟ': [
    {
      kind: 'trigger',
      on: ['summon', 'block'],
      levels: ALL2,
      steps: [may('เปิดการ์ดเบรฟในมือ 1 ใบวางนอกมือ เพื่อนำคอร์จากวอยด์ 1 เม็ดมาวางบนสปิริตนี้', [{ do: 'showFromHand', filter: { types: ['brave'] } }, { do: 'voidCore', to: 'self', count: 1 }], { handHas: { types: ['brave'] } })],
    },
    { kind: 'blockWhileExhausted', levels: L2, if: OPP_ATTACK_STEP },
  ],
  // BS39-C027
  อะโครริส: [
    { kind: 'trigger', on: ['summon', 'attack'], levels: ALL2, steps: [may('เปิดการ์ดจากบนสุดเด็ค 2 ใบ (เบรฟ [อิมาจิน] วางนอกมือ)', [{ do: 'revealToShown', count: 2, filter: IMAGINE_BRAVE, rest: 'arrange' }], { deckAtLeast: 1 })] },
    { kind: 'trigger', on: ['attack', 'block'], levels: ALL2, steps: [{ do: 'bounceOpponent', filter: { types: SPIRIT, maxCost: 3 } }] },
  ],
  // BS39-C028
  'ช่างซ่อมบำรุงลำดับที่หก ชีลด์-โพลาร์แบร์': [
    [
      { kind: 'bounceImmuneAllies', levels: ALL3, filter: { names: ['ช่างซ่อมบำรุงลำดับที่หก ชีลด์-โพลาร์แบร์'] } },
      { kind: 'handImmune', levels: ALL3 },
    ],
    {
      kind: 'trigger',
      on: 'oppAttackStepStart',
      levels: ALL3,
      steps: [may('ระบุสปิริตรวมร่างของคู่แข่ง 2 ตัว: ในเทิร์นนี้โจมตีไม่ได้', [{ do: 'disableChosenOpponent', filter: { types: SPIRIT, hasBraves: true }, count: 2 }], { opponentHas: { types: SPIRIT, hasBraves: true } })],
    },
    alsoColor(L3, 'red'),
  ],
  // BS39-C029
  'เรือพิฆาตสมิงลำดับที่สี่ เดสทริกซ์': [
    { kind: 'trigger', on: 'allyBlock', levels: ALL3, oppTurnOnly: true, attackStepOnly: true, subject: { family: 'สมิงจักรกล' }, steps: [{ do: 'refreshSubject' }] },
    ultraShield(L23, ['red', 'green']),
  ],
  // BS39-R030
  'เจ้าหญิงสงครามแห่งชัยชนะ ซิกร์ดรีฟา': [
    onSummon(ALL3, [may('เปิดการ์ดจากบนสุดเด็ค 7 ใบ (ไบรออน / เบรฟ [อิมาจิน] วางนอกมือ ที่เหลือทิ้ง)', [{ do: 'revealToShown', count: 7, filter: { anyOf: [{ names: [BRION] }, IMAGINE_BRAVE] }, rest: 'trash' }], { deckAtLeast: 1 })]),
    { kind: 'trigger', on: 'oppAttack', levels: L23, steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, family: 'มนุษย์จักรกล' } }] },
  ],
  // BS39-R031: ถูกทิ้งจากเด็คโดยเอฟเฟกต์ของกลอเรียส-ชีพ = อัญเชิญไม่จ่ายคอสต์ได้
  'สมิงดาวรุ่งลำดับที่หก แอโร-ชีพ': [
    { kind: 'trigger', on: 'milledAny', zone: 'trash', subject: { names: [GLORIOUS_SHEEP] }, levels: [], steps: [may('อัญเชิญการ์ดนี้โดยไม่จ่ายคอสต์', [{ do: 'summonThisFree' }])] },
    { kind: 'trigger', on: ['summon', 'attack'], levels: ALL3, steps: [{ do: 'bounceOpponent', filter: { types: SPIRIT } }] },
    {
      kind: 'trigger',
      on: 'ownDeckMilled',
      levels: L23,
      oppTurnOnly: true,
      attackStepOnly: true,
      if: sealed,
      steps: [{ do: 'bounceOpponent', filter: { types: SPIRITISH }, count: 1, per: { milledByThis: { types: ['spirit'] }, div: 2 } }],
    },
  ],
  // BS39-M032
  'เรือรบสมิงลำดับที่สิบ คิงอ็อกซ์ที่ 5': [
    { kind: 'firstAttackNoExhaust', levels: ALL3, if: OWN_ATTACK_STEP, filter: EMPEROR_OR_CROWN },
    [
      { kind: 'unblockableBy', levels: L23, if: OWN_ATTACK_STEP, filter: { types: SPIRITISH, minSymbols: 2 }, by: 'ultimate' },
      { kind: 'unblockableBy', levels: L23, if: { all: [OWN_ATTACK_STEP, sealed] }, filter: { types: SPIRITISH, minSymbols: 2 }, by: 'spirit' },
    ],
  ],
  // BS39-C054: [รวมร่างขวา] Ultra Shield เขียว/ขาว/เหลือง · [รวมร่างซ้าย] Ultra Shield แดง/ม่วง/ฟ้า
  เทพมารมายา: [IMAGINE_RULE, ultraShield([], ['green', 'white', 'yellow']), ultraShield([], ['red', 'purple', 'blue'])],
  // BS39-R055
  เทพมารขาว: [
    IMAGINE_RULE,
    onSummon([1], [{ do: 'bounceOpponent', filter: NEXUS, to: 'deckBottom' }]),
    onAttack([], [{ do: 'bounceOpponent', filter: { types: SPIRITISH, noBraves: true } }]),
    onAttack([], [{ do: 'bounceOpponent', filter: { types: SPIRITISH, noBraves: true } }]),
  ],
  // BS39-R063: การโจมตีของคอสต์ ≤4 ทำให้ไลฟ์ลดรวมได้ไม่เกิน 1 ต่อเทิร์น · Lv2 โซลคอร์บนเน็กซัส = เจ็มขาว 3 ตอนอัญเชิญ
  'No.24 ทริปเปิลเฮฟวี่': [
    { kind: 'lifeDamageCap', levels: ALL2, if: OPP_ATTACK_STEP, attacker: { maxCost: 4 }, total: true },
    { kind: 'summonSymbol', levels: L2, if: { all: [{ soulOnSelf: true }, { ownMainStep: true }] }, filter: { types: ['spirit', 'brave'] }, color: 'white', count: 2 },
  ],
  // BS39-C072
  สแครมเบิลบูสเตอร์: [
    { kind: 'magic', timing: 'flash', steps: [{ do: 'battleBlockExhaustedChosen', filter: { types: SPIRITISH }, winSteps: [draw(2)] }] },
  ],
  // BS39-C073: ในแทรช เอนด์สเต็ปของเรา นำกลับขึ้นมือ เพื่อเปิดเบรฟในมือวางนอกมือ
  ไบรบัสเตอร์: [
    {
      kind: 'trigger',
      on: 'endStep',
      zone: 'trash',
      ownTurnOnly: true,
      levels: [],
      steps: [may('นำการ์ดนี้กลับขึ้นมือ เพื่อเปิดการ์ดเบรฟในมือ 1 ใบวางนอกมือ', [{ do: 'selfFromTrashToHand' }, { do: 'showFromHand', filter: { types: ['brave'] } }], { handHas: { types: ['brave'] } })],
    },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'bounceOpponent', filter: { types: SPIRITISH } }] },
  ],
  // BS39-CRV011
  เซลฟิช: [
    { kind: 'effectImmune', levels: ALL2, if: { all: [{ oppTurn: true }, { mainStep: true }] }, scope: { own: EMPEROR_OR_CROWN }, types: ['brave'] },
    { kind: 'effectImmune', levels: L2, scope: 'self', types: ['spirit', 'ultimate'] },
  ],
  // BS39-CRV012
  ดอลฟิง: [
    {
      kind: 'trigger',
      on: 'oppAttackStepStart',
      levels: ALL2,
      steps: [may('ระบุสปิริต/อัลติเมทรวมร่างของคู่แข่ง 1 ตัว: ในเทิร์นนี้โจมตีไม่ได้', [{ do: 'disableChosenOpponent', filter: { types: SPIRITISH, hasBraves: true } }], { opponentHas: { types: SPIRITISH, hasBraves: true } })],
    },
    ultraShield(L2, ['green', 'white']),
  ],
  // BS39-CRV013
  'หุ่นดาวเทียม เทเลสโคด': [{ kind: 'attackOncePerTurn', levels: ALL3, filter: { types: SPIRITISH, minSymbols: 2 } }, ultraShield(L23, ['purple', 'green'])],
  // BS39-RRV026: [รวมร่างขวา] ป้องกันแล้วชนะ = ไลฟ์ 2 · [รวมร่างซ้าย] เริ่มแอทแท็คสเต็ปของคู่แข่ง ระบุตัวที่ต้องโจมตีก่อน
  เซเบอร์ชาร์ค: [
    IMAGINE_RULE,
    { kind: 'trigger', on: 'block', levels: [], steps: [{ do: 'onBattleWin', steps: [when({ battleDestroyedOnly: { types: SPIRITISH } }, [life(2)])] }] },
    { kind: 'trigger', on: 'oppAttackStepStart', levels: [], steps: [{ do: 'forceAttackChosen', noHolder: true }] },
  ],
  // BS39-CRV033: ระหว่าง Seal สปิริตที่มี Shield ไม่รับผลเอฟเฟกต์เบรฟของคู่แข่งสีตาม Shield นั้น
  หอคอยรวมแสงจันทร์: [
    { kind: 'handImmune', levels: ALL2 },
    { kind: 'effectImmune', levels: L2, if: sealed, scope: { own: { types: SPIRITISH } }, types: ['brave'], shieldColorsOfTarget: true },
  ],
  // BS39-CRV034
  ปืนใหญ่ดาวเทียมไกลโพ้น: [
    { kind: 'trigger', on: 'ownSealed', levels: ALL2, steps: [{ do: 'bounceOpponent', filter: { types: SPIRIT } }] },
    {
      kind: 'trigger',
      on: 'oppAttack',
      levels: L2,
      subject: { types: ['ultimate'] },
      steps: [may('ทำลายเน็กซัสนี้ เพื่อนำอัลติเมทที่โจมตีกลับขึ้นมือ', [{ do: 'destroySelf' }, { do: 'bounceOpponent', filter: { types: ['ultimate'], attacking: true } }])],
    },
  ],
  // BS39-RRV041: Trigger Counter (การ์ดที่ฮิตเป็นสีขาว = Guard) · Flash เสียเจ็ม 1 สี (ใช้ในเทิร์นเราไม่ได้)
  แวคคั่มซิมโบล: [
    { kind: 'triggerCounter', levels: [], steps: [{ do: 'guardUTriggerIf', filter: { color: 'white' } }] },
    { kind: 'magic', timing: 'flash', useIf: { oppTurn: true }, steps: [{ do: 'symbolLossThisTurn' }] },
  ],
  // BS39-XRVX04
  'จักรกลเทพคนโท อควา-เอลิซิออน (REVIVAL)': [
    [
      { kind: 'opponentNoRefresh', levels: ALL3, filter: { types: SPIRITISH, noBraves: true } },
      { kind: 'opponentNoRefresh', levels: ALL3, filter: NEXUS },
    ],
    { kind: 'effectImmune', levels: L23, if: braved, scope: { own: { types: SPIRIT, family: EMPEROR } }, colors: ['red', 'purple', 'green', 'blue'], types: [...SHIELD_TYPES] },
    { kind: 'opponentNoRefresh', levels: L3, filter: ULT },
  ],
  // BS39-X04: Ultra Shield เปลี่ยนแปลง (สีของสปิริตนี้) · สีของเบรฟนอกมือ · [รวมร่าง] เมื่อโจมตี: ได้เจ็ม + เอฟเฟกต์ [รวมร่างซ้าย]/[รวมร่างขวา] ของอิมาจินนอกมือ (จนจบการต่อสู้)
  [BRION]: [
    { kind: 'effectImmune', levels: ALL3, scope: 'self', ownColors: true, types: [...SHIELD_TYPES] },
    { kind: 'colorsFromOutside', levels: ALL3, filter: { types: ['brave'] } },
    onAttack(L23, [{ do: 'borrowOutsideImagine', filter: IMAGINE_BRAVE }], braved),
  ],
  // ---------- ฟ้า ----------
  // BS39-C041: ถูกทำลายโดยคู่แข่ง (ทุกทาง) = เสื่อมสภาพสปิริต [สิบมงกุฎ] ของเรา 1 ตัว เพื่อคงอยู่ในสภาพเสื่อมสภาพ
  'ทวินเฮด-บูลเทอร์เรีย': [
    alsoColor(ALL2, 'green'),
    { kind: 'handCostDelta', levels: ALL2, filter: { types: ['magic'] }, delta: 3, bothPlayers: true },
    {
      kind: 'effectDestroyStay',
      levels: L2,
      may: true,
      anyWay: true,
      cost: { label: 'เสื่อมสภาพสปิริต [สิบมงกุฎ] ของเรา 1 ตัว', if: { allyHas: { types: SPIRIT, family: CROWN, state: 'refresh', notSelf: true } }, steps: [{ do: 'exhaustOwn', filter: { types: SPIRIT, family: CROWN, notSelf: true } }] },
    },
  ],
  // BS39-C042
  แฮมเมอร์เฮดแมน: [
    { kind: 'costBoost', levels: ALL3, if: OWN_ATTACK_STEP, filter: {}, amount: 1, selfOnly: true, perAllies: EMPEROR_OR_CROWN },
    onAttack(L23, [{ do: 'unblockableByCostAtMostSelf' }]),
  ],
  // BS39-C043: Rush เขียว 2 = การโจมตีครั้งแรกในเทิร์นของเรา ฟื้นสภาพ
  'ทหารปีจอลำดับที่หนึ่ง ทวินเฮด-คอลลี่': [
    onAttack(ALL3, [
      may('ทำลายสปิริตคอสต์ 2/4 ของคู่แข่ง 1 ตัว เพื่อนำคอร์จากวอยด์ 1 เม็ดมาวางบนสปิริตนี้', [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, costs: [2, 4] } }, { do: 'ifDestroyed', filter: { opponent: true }, steps: [{ do: 'voidCore', to: 'self', count: 1 }] }], { opponentHas: { types: SPIRIT, costs: [2, 4] } }),
      when({ all: [{ rush: { color: 'green', count: 2 } }, { firstAttackOfTurn: true }] }, [{ do: 'refreshSelf' }]),
    ]),
  ],
  // BS39-M044: เอฟเฟกต์ของ [ครามดีเดือด] ของเราทิ้งเด็คคู่แข่ง ต่อ 3 ใบ = คอร์จากวอยด์ 1 เม็ด
  'สมิงปีกุนลำดับที่สิบ ดิซาสเตอร์-โบอา': [
    { kind: 'trigger', on: 'oppDeckMilled', levels: ALL2, ownTurnOnly: true, attackStepOnly: true, subject: { family: 'ครามดีเดือด' }, steps: [{ do: 'voidCore', to: 'ally', count: 1, per: { milledByThis: {}, div: 3 } }] },
    onAttack(L2, [{ do: 'mill', count: 3 }]),
  ],
  // BS39-C045: อัญเชิญอัลติเมทด้วยเอฟเฟกต์ = นำอัลติเมทคอสต์ ≤6 ของตัวเองกลับใต้สุดเด็ค · ถูกทำลายโดยคู่แข่ง = ทิ้งการ์ดสปิริตนอกมือเพื่อคงอยู่
  'ขุนพลสวรรค์ ชุทรา': [
    { kind: 'effectUltSummonTax', levels: ALL2, maxCost: 6 },
    {
      kind: 'effectDestroyStay',
      levels: ALL2,
      may: true,
      anyWay: true,
      cost: { label: 'ทิ้งการ์ดสปิริตที่วางอยู่นอกมือ 1 ใบ', if: { outsideHas: { types: ['spirit'] } }, steps: [{ do: 'discard', count: 1, filter: { types: ['spirit'] }, outside: true }] },
    },
  ],
  // BS39-R046
  'ทหารปีจอลำดับที่เก้า ทวินเฮด-บีเกิล': [
    {
      kind: 'trigger',
      on: ['summon', 'attack'],
      levels: ALL3,
      steps: [
        { do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxCost: 5 } },
        when({ rush: { color: 'green', count: 1 } }, [{ do: 'voidCore', to: 'self', count: 1 }]),
        when({ rush: { color: 'green', count: 2 } }, [{ do: 'bounceOpponent', filter: { types: SPIRIT, state: 'exhausted' }, to: 'deckBottom' }]),
      ],
    },
    alsoColor(L23, 'green'),
  ],
  // BS39-M047: เบิร์ส = เบรฟที่รวมร่างของคู่แข่งคอสต์ 0 แล้วทำลายคอสต์ ≤6 ทั้งหมด · Seal = ขณะ [จักรพรรดิเทพ]/[สิบมงกุฎ] ของเราโจมตี คู่แข่งใช้เมจิคในมือไม่ได้
  'ขุนพลปีจอลำดับที่เจ็ด โดเบิล-ด็อก': [
    { kind: 'burst', soul: true, on: 'afterLifeLost', steps: [{ do: 'oppBraveCostZeroNow' }, { do: 'destroyAllOpponent', filter: { types: SPIRITISH, maxCost: 6 } }, { do: 'summonThisFree' }] },
    { kind: 'trigger', on: 'allyAttack', levels: L23, ownTurnOnly: true, if: sealed, subject: EMPEROR_OR_CROWN, steps: [{ do: 'opponentMagicBanThisBattle', filter: {} }] },
  ],
  // BS39-C058: [ซ้าย/ขวา] เมื่อโจมตี: Lv สูงสุด · ผู้รวมร่างทั้งสองฝั่งเป็น [ร่างประกอบ]/[ศาสตราสมิง] = ดูมือคู่แข่งทิ้งการ์ดสปิริต 1 ใบ
  เทพมารคำราม: [
    IMAGINE_RULE,
    ...(['right', 'left'] as const).map(() =>
      onAttack([], [{ do: 'maxLevelThisTurn', target: 'self', untilBattleEnd: true }, when({ doubleDrive: ['ร่างประกอบ', 'ศาสตราสมิง'] }, [{ do: 'peekHandDiscard', count: 1, filter: { types: ['spirit'] } }])]),
    ),
  ],
  // BS39-R059
  เทพมารฟ้า: [
    IMAGINE_RULE,
    onSummon([1], [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxCost: 3 }, count: 2 }]),
    ...(['right', 'left'] as const).map(() => onAttack([], [draw(2), { do: 'discard', count: 2 }])),
  ],
  // BS39-C065 (ฟ้า/เขียว): Lv2 ระหว่าง Seal แอทแท็คสเต็ป Plunder เลือกการ์ดสปิริตได้ด้วย (ใช้ Accel ฟรี การ์ดอยู่ในแทรช)
  'No.41 ซัพพอร์ตเซเลเบรชั่น': [
    { kind: 'trigger', on: 'oppAttack', levels: ALL2, subject: { types: SPIRITISH, braved: true }, steps: [may('จั่วการ์ด 1 ใบ แล้วทิ้งการ์ดในมือ 1 ใบ', [draw(), { do: 'discard', count: 1 }], { deckAtLeast: 1 })] },
    { kind: 'plunderSpirits', levels: L2, if: { all: [sealed, { attackStep: true }] } },
  ],
  // BS39-C076
  โบอาอัป: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        { do: 'maxLevelThisTurn', target: 'allies', filter: EMPEROR_OR_CROWN },
        when(sealed, [{ do: 'turnTrigger', on: 'allyAttack', filter: { types: SPIRIT, family: 'ครามดีเดือด' }, steps: [{ do: 'mill', count: 'subjectLevel' }] }]),
      ],
    },
  ],
  // BS39-R077
  กรีดรีเจกต์: [
    { kind: 'handCostSet', levels: [], self: true, filter: {}, cost: 4, if: { all: [{ not: { oppTurn: true } }, { battleAttacker: { types: SPIRIT, family: EMPEROR, color: 'blue' } }] } },
    {
      kind: 'magic',
      timing: 'flash',
      steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRITISH, maxCost: 6 } }, when(sealed, [{ do: 'ifDestroyed', filter: { opponent: true }, steps: [{ do: 'opponentDiscards', count: 1 }] }])],
    },
  ],
  // BS39-CRV019: [เมื่อถูกอัญเชิญ]/[เมื่อถูกวาง] ของการ์ดคอสต์ ≤3 ไม่ทำงาน · Lv2 ถูกเลือกเป็นเป้า = เสื่อมสภาพเพื่อไม่รับผล
  'นักล่าแห่งผืนดิน คอนดรัด': [
    { kind: 'noSummonTriggers', levels: ALL2, all: true, maxCost: 3 },
    { kind: 'targetDodge', levels: L2, exhaust: true },
  ],
  // BS39-RRV020: Trigger Counter (อัญเชิญก่อนผลฮิต) การ์ดที่ฮิตสีฟ้า = Guard + ทิ้งเด็คคู่แข่งเท่าคอสต์อัลติเมทที่ใช้ U Trigger
  'เคนทอรอส-โกเลม': [{ kind: 'triggerCounter', levels: [], steps: [{ do: 'guardUTriggerIf', filter: { color: 'blue' }, millPerUltCost: true }] }],
  // BS39-CRV021
  'ยักษ์คนม้า ทรอยเดส': [
    { kind: 'outsideSymbol', levels: [] },
    accel('flash', 5, { blue: 3 }, [{ do: 'destroyChosenOpponent', filter: { types: SPIRITISH, maxCost: 3 }, count: 3 }, { do: 'mill', count: 3, per: { destroyedByThis: true } }]),
  ],
  // BS39-RRV022
  'ทหารพรานยักษ์ โอไรออน': [
    onSummon(ALL2, [{ do: 'mill', count: 12 }]),
    { kind: 'extraSymbol', levels: L2, color: 'blue', count: 1, perOutside: { types: ['spirit'], color: 'blue', textIncludes: ['Accel'] }, perDiv: 2 },
  ],
  // BS39-RRV023: เน็กซัส "เรือรบโบราณ" ครบ 4 ชนิด = ทำลายสปิริต/อัลติเมททั้งหมดของคู่แข่ง
  'เรือรบโบราณ อาร์โก-โกเลม': [
    onSummon(ALL2, [when({ distinctAlliesAtLeast: { filter: { types: ['nexus'], nameIncludes: ['เรือรบโบราณ'] }, n: 4 } }, [{ do: 'destroyAllOpponent', filter: { types: SPIRITISH } }])]),
    {
      kind: 'trigger',
      on: ['attack', 'block'],
      levels: L2,
      steps: [may('เสื่อมสภาพเน็กซัส "เรือรบโบราณ" ของเรา 1 ใบ เพื่อให้สปิริตนี้ฟื้นสภาพ', [{ do: 'exhaustOwn', filter: { types: ['nexus'], nameIncludes: ['เรือรบโบราณ'] } }, { do: 'refreshSelf' }], { allyHas: { types: ['nexus'], nameIncludes: ['เรือรบโบราณ'], state: 'refresh' } })],
    },
  ],
  // BS39-CRV027: [ซ้าย/ขวา] Crush
  'เรติเคิล-อาร์มส์': [
    IMAGINE_RULE,
    onSummon([1], [{ do: 'mill', count: 3 }]),
    onAttack([], [{ do: 'mill', count: 'level' }]),
    onAttack([], [{ do: 'mill', count: 'level' }]),
  ],
  // BS39-CRV036
  'เรือรบโบราณที่ยังไม่สมบูรณ์ : ใบเรือ': [
    { kind: 'attackBanAll', levels: ALL2, if: { attackStep: true }, filter: { types: SPIRITISH, maxCost: 3 } },
    { kind: 'oppSummonLimit', levels: L2, if: { all: [{ oppTurn: true }, { mainStep: true }] }, filter: { types: ['spirit', 'ultimate'], hasEffectText: true }, max: 1 },
  ],
  // BS39-CRV037
  'เรือรบโบราณที่ยังไม่สมบูรณ์ : เข็มทิศ': [
    { kind: 'trigger', on: 'ownSealed', levels: ALL2, steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRITISH, maxCost: 5 } }] },
    { kind: 'levelSetAllies', levels: L2, filter: { types: ['nexus'], nameIncludes: ['เรือรบโบราณ'] }, level: 2 },
  ],
  // BS39-XRVX06: ทิ้งเด็คคู่แข่ง 3 ใบต่อ [จักรพรรดิเทพ] · Lv3 ฟื้นสภาพอยู่ = ไลฟ์คู่แข่งไม่ลด · การ์ดสปิริตถูกทิ้ง = ฟื้นสภาพ [จักรพรรดิเทพ] 1 ตัว
  'เทพสร้างตุลย์ ลิบรา-โกเล็ม (REVIVAL)': [
    onAttack(ALL3, [{ do: 'mill', count: 3, per: { allies: { types: SPIRIT, family: EMPEROR } } }]),
    [
      onAttack(L3, [{ do: 'noLifeDamageWhileRefreshed' }]),
      { kind: 'trigger', on: 'oppDeckMilled', levels: L3, subject: { self: true }, milled: { types: ['spirit'] }, steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, family: EMPEROR } }] },
    ],
  ],
  // BS39-X06: Seal · Plunder (ระหว่าง Seal) · Lv3 มือคู่แข่งลด = ฟื้นสภาพ (เทิร์นละ 3 ครั้ง)
  'สิบสองจักรพรรดิเทพแห่งปีจอ กรีด-ด็อก': [
    onAttack(ALL3, [may('Seal: นำ (โซลคอร์) ของสปิริตนี้ไปวางที่ไลฟ์', [{ do: 'seal', from: 'self' }], { soulOnSelf: true })]),
    { kind: 'trigger', on: ['attack', 'block'], levels: ALL3, if: sealed, steps: [{ do: 'peekHandDiscard', count: 1, filter: { types: ['magic'] }, plunder: true }] },
    {
      kind: 'trigger',
      on: 'oppHandDecreased',
      levels: L3,
      if: { all: [{ attackStep: true }, { usedFewerThan: { key: 'bs30-greed-dog', max: 3 } }] },
      steps: [{ do: 'markOnce', key: 'bs30-greed-dog' }, { do: 'refreshChosenAlly', filter: EMPEROR_OR_CROWN }],
    },
  ],
};

export type { CardFilter, Condition, Step };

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
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const L2 = [2];
const L23 = [2, 3];
const L3 = [3];
const U345 = [3, 4, 5];
const U45 = [4, 5];
const ALL_COLORS: Color[] = ['red', 'purple', 'green', 'white', 'yellow', 'blue'];
const SHIELD_TYPES: NonNullable<CardFilter['types']> = ['spirit', 'ultimate', 'nexus', 'magic', 'brave'];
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
const IMMUNE_ALL = (levels: number[], cond?: Condition) => ({ kind: 'effectImmune' as const, levels, scope: 'self' as const, colors: ALL_COLORS, types: [...SHIELD_TYPES], ...(cond ? { if: cond } : {}) });

export const BS30_SCRIPTS: Record<string, CardScript> = {
  // ---------- แดง ----------
  เรซซิ่งโอโคโจ: [
    { kind: 'extraSymbol', levels: ALL2, if: { ownMainStep: true }, color: 'white', count: 1 },
    { kind: 'trigger', on: 'ownSealed', levels: L2, steps: [{ do: 'symbolChosenAllyThisTurn', color: 'red', count: 1, filter: { types: SPIRIT, family: EMPEROR } }] },
  ],
  // BS39-C002: ไม่กลับขึ้นมือ/เด็คด้วยเอฟเฟกต์คู่แข่ง (bounceImmuneAllies เฉพาะชื่อนี้) + การ์ดในมือเราไม่รับผลเอฟเฟกต์คู่แข่ง
  'ช่างซ่อมลำดับที่สาม เมนเทนแนนซ์-ดองกี้': [
    { kind: 'trigger', on: ['summon', 'destroyed'], levels: ALL2, steps: [{ do: 'destroyOpponentBrave' }] },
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
    { kind: 'burst', on: 'afterOpponentSummonEffect', steps: [{ do: 'destroySubject' }, { do: 'summonThisFree' }] },
    { kind: 'extraSymbol', levels: L23, if: OWN_ATTACK_STEP, color: 'red', count: 1, allies: EMPEROR_OR_CROWN },
  ],
  // BS39-C048 อิมาจินเบรฟ: "ทั้งหมดที่มี Shield/Ultra Shield" = ของผู้เล่นทุกคน
  เทพมารสายฟ้า: [
    IMAGINE_RULE,
    onSummon([1], [
      {
        do: 'chooseOne',
        options: [
          { label: 'ทำลายสปิริต/อัลติเมททั้งหมดที่มี Shield/Ultra Shield', if: { any: [{ opponentHas: { types: SPIRITISH, hasUltraShield: true } }, { allyHas: { types: SPIRITISH, hasUltraShield: true } }] }, steps: [{ do: 'destroyAllOpponent', filter: { types: SPIRITISH, hasUltraShield: true }, bothSides: true }] },
          { label: 'ทำลายสปิริต BP ไม่เกิน 5000 ของคู่แข่ง 1 ตัว', if: { opponentHas: bp(5000) }, steps: [destroy(bp(5000))] },
        ],
      },
    ]),
  ],
  เทพมารแดง: [IMAGINE_RULE, onSummon([1], [{ do: 'destroyOpponentBrave' }]), onAttack([], [draw()]), onAttack([], [draw()])],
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
    onAttack(ALL3, [{ do: 'buffSelf', amount: 5000, untilBattleEnd: true }, when(sealed, [{ do: 'destroyOpponentBrave' }])]),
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
        { do: 'destroyChosenOpponent', filter: { types: SPIRITISH }, bpFrom: 'self', count: 1, per: { allies: EMPEROR_OR_CROWN } } as Step,
        DESIGNATE,
        { do: 'atBattleEnd', steps: [when({ blockedByDesignated: true }, [{ do: 'opponentLifeToReserve', count: 1, per: { battleKills: true } }])] },
      ],
      sealed,
    ),
  ],
  // BS39-XX01 / XX02: Advent (煌臨)
  'มังกรจักรพรรดิเทพต้นกำเนิด ไดออริจิน': [
    { kind: 'advent', target: { types: ['spirit'], family: CROWN, minCost: 5 } },
    { kind: 'trigger', on: 'advent', levels: ALL3, steps: [may('ทำลายอัลติเมทของคู่แข่ง 1 ตัว: ไลฟ์คู่แข่ง 1 เม็ดไปรีเสิร์ฟ', [destroy(ULT), life()], { opponentHas: ULT })] },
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
    { ...IMMUNE_ALL(U45), types: [...SHIELD_TYPES] },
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
      steps: [may('นำการ์ดนี้กลับขึ้นมือ เพื่อเปิดการ์ดเบรฟในมือ 1 ใบวางนอกมือ', [{ do: 'returnSelfToHand' }, { do: 'showFromHand', filter: { types: ['brave'] } }], { handHas: { types: ['brave'] } })],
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
      may('ทำลายสปิริตคอสต์ 2/4 ของคู่แข่ง 1 ตัว เพื่อนำคอร์จากวอยด์ 1 เม็ดมาวางบนสปิริตนี้', [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, costs: [2, 4] } }, { do: 'voidCore', to: 'self', count: 1 }], { opponentHas: { types: SPIRIT, costs: [2, 4] } }),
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

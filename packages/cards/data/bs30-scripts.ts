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
};

export type { CardFilter, Condition, Step };

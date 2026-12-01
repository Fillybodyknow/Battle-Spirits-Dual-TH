/**
 * สคริปต์เอฟเฟกต์ของ Booster Set 23 ผูกกับการ์ดด้วยชื่อ
 * การ์ด X ยุค 12 ราศี (BS10–BS13) + การ์ดปกติบางใบ + P066 + SD06 + CP14 (โปรโมอัลติเมท 2013)
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i, null = ยังไม่รองรับใน engine
 *
 * การ์ดชื่อเดียวกันคนละสี (CP14-X01 / X02 / X14 อย่างละ 6 สี): ใช้สคริปต์ร่วมกัน
 * "สี…ของสปิริตนี้" ในข้อความ = สีของการ์ดใบนั้น (`color: 'own'`) · เงื่อนไขอัญเชิญตามสีอยู่ในข้อมูลการ์ดแต่ละใบ
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';
import type { Color } from '../src/schema';

type ScriptAbility = Exclude<CardScript[number], null | unknown[]>;

/** สปิริต (Brave ที่อยู่เดี่ยวนับเป็นสปิริต) */
const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const SPIRITISH: CardFilter['types'] = ['spirit', 'ultimate', 'brave'];
const ULT: CardFilter['types'] = ['ultimate'];
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const L23 = [2, 3];
const U345 = [3, 4, 5];
const U45 = [4, 5];
const NO = { label: 'ไม่ใช้', steps: [] as Step[] };

const GALAXY = 'ดาราจักร';
const STAR_SOUL = 'วิญญาณดวงดาว';
const STAR_GOD = 'เทพดวงดาว';
const DIVA = 'ดีว่า';
/** เผ่า [ดาราจักร]/[วิญญาณดวงดาว] (ข้อความที่พบบ่อยในชุดนี้) */
const GS: CardFilter = { families: [GALAXY, STAR_SOUL] };
const GGS: CardFilter = { families: [STAR_GOD, GALAXY, STAR_SOUL] };

const draw = (count = 1): Step => ({ do: 'draw', count });
const destroy = (filter: CardFilter, count?: number): Step => ({ do: 'destroyChosenOpponent', filter, ...(count ? { count } : {}) });
const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', ...(cond ? { if: cond } : {}), options: [{ label, steps }, NO] });
const when = (cond: Condition, steps: Step[], elseSteps?: Step[]): Step => ({ do: 'when', if: cond, steps, ...(elseSteps ? { else: elseSteps } : {}) });
const lifeToReserve = (count = 1): Step => ({ do: 'opponentLifeToReserve', count });

/** [ร่วมร่าง] ของเบรฟ: ผู้ร่วมร่างได้รับ trigger นี้ */
const granted = (on: 'attack' | 'block' | 'blocked' | ('attack' | 'block')[], steps: Step[]): ScriptAbility => ({ kind: 'trigger', on, granted: true, levels: [], steps });
/** Rage: คู่แข่งต้องป้องกันด้วยสปิริตถ้าทำได้ (อัลติเมทไม่บังคับ) */
const RAGE: Step = { do: 'mustBlock', spiritsOnly: true };
/** U Trigger เมื่ออัลติเมทนี้โจมตี */
const uTrigger = (levels: number[], then: Step[], on: 'attack' | 'block' = 'attack'): ScriptAbility => ({ kind: 'trigger', on, levels, steps: [{ do: 'uTrigger', then }] });
const doubleUTrigger = (levels: number[], then: Step[], on: 'attack' | 'block' = 'attack'): ScriptAbility => ({ kind: 'trigger', on, levels, steps: [{ do: 'uTrigger', double: true, then }] });

/** สปิริตรุ่นใหม่ CP14 (ฮิโนโกะ/เดวิด/นิกซ์/เทรน/สกาย/แพนเซอร์): เปิด 4 ใบ อัลติเมท 1 ใบขึ้นมือ ที่เหลือใต้สุดเด็ค + Spirit Soul */
const kid = (levels: number[], color: Color): CardScript => [
  {
    kind: 'trigger',
    on: 'summon',
    levels,
    steps: [may('เปิดการ์ด 4 ใบจากบนสุดเด็ค: นำการ์ดอัลติเมท 1 ใบขึ้นมือ', [{ do: 'revealPickRestTrash', count: 4, filter: { types: ULT }, rest: 'bottom' }], { deckAtLeast: 1 })],
  },
  { kind: 'summonSymbol', levels, filter: { types: ULT }, color, count: 1 },
];

/** เบรฟเผ่า [ดาบกระบี่] CP14 (ร่วมร่างกับอัลติเมทได้): อัญเชิญอัลติเมทคอสต์ไม่เกิน 7 ไม่สนเงื่อนไข + [ร่วมร่าง] เจ็มอัลติเมทเป็นสี color */
const ultBlade = (color: Color, attack: ScriptAbility): CardScript => [
  { kind: 'ignoreSummonCondition', levels: [1], filter: { types: ULT, maxCost: 7 }, always: true },
  { kind: 'ultimateSymbolsAlso', levels: [], colors: [color], granted: true },
  attack,
];

export const BS23_SCRIPTS: Record<string, CardScript> = {
  // BS10-R062
  'มังกรปืนใหญ่วิหคเพลิง ฟีนิกซ์-แคนนอน': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: [1],
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'ทำลายสปิริต BP ไม่เกิน 4000 ของคู่แข่ง 2 ตัว', if: { opponentHas: { types: SPIRIT, maxBp: 4000 } }, steps: [destroy({ types: SPIRIT, maxBp: 4000 }, 2)] },
            {
              label: 'ทำลายสปิริต BP ไม่เกิน 4000 ของคู่แข่ง 1 ตัว และเน็กซัส 1 ใบ',
              if: { any: [{ opponentHas: { types: SPIRIT, maxBp: 4000 } }, { opponentHas: { types: ['nexus'] } }] },
              steps: [destroy({ types: SPIRIT, maxBp: 4000 }), destroy({ types: ['nexus'] })],
            },
          ],
        },
      ],
    },
    granted('attack', [RAGE]),
  ],
  // BS10-M066
  'ราชาอสรพิษอัศวิน เพนดรากอน': [
    { kind: 'trigger', on: 'summon', levels: [1], steps: [{ do: 'removeOpponentCores', count: 1, perPick: 2, filter: { types: SPIRITISH } }, { do: 'ifDepleted', steps: [draw()] }] },
    granted('attack', [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT, noBraves: true } }]),
  ],
  // BS10-X03
  'เทพนักรบปูยักษ์ แคนเซิร์ด': [
    { kind: 'trigger', on: 'allyAttack', subject: { families: [GALAXY, STAR_SOUL] }, ownTurnOnly: true, attackStepOnly: true, levels: ALL2, steps: [{ do: 'pairBlock', count: 2, attacker: 'subject' }] },
    { kind: 'trigger', on: 'attackHitLife', levels: [2], if: { allyHas: { types: SPIRIT, hasBraves: true } }, steps: [lifeToReserve()] },
  ],
  // BS10-X02
  'เทพโจรมัจฉาคู่ พิสเคกาเลออน': [
    { kind: 'trigger', on: 'summon', levels: ALL2, steps: [{ do: 'coresOffEverySpirit', to: 'reserve', notSelf: true, drawPerEmptied: true }] },
    // ต่อสปิริต [ดาราจักร]/[วิญญาณดวงดาว] ของเรา 1 ตัว (รวมตัวนี้เอง: นับตอนยังอยู่บนสนาม): เราและคู่แข่งทิ้งการ์ดในมือคนละ 1 ใบ
    {
      kind: 'trigger',
      on: 'destroyed',
      levels: [2],
      steps: [
        { do: 'discard', count: 1, per: { allies: { types: SPIRIT, families: [GALAXY, STAR_SOUL] }, withSelf: true } } as Step,
        { do: 'opponentDiscards', count: 1, per: { allies: { types: SPIRIT, families: [GALAXY, STAR_SOUL] }, withSelf: true } } as Step,
      ],
    },
  ],
  // BS10-X06
  'อัศวินเทพพิจิก สกอร์-สเปียร์': [
    { kind: 'braveSpiritStats', levels: ALL3, cost: 5, families: [GALAXY, 'ร่างประกอบ'], bp: 7000 },
    { kind: 'trigger', on: 'allyAttack', subject: { families: [GALAXY, STAR_SOUL] }, levels: L23, steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, noBraves: true }, costFrom: 'subject' }] },
  ],
  // BS11-X04
  'จักรกลเทพคนโท อควา-เอลิซิออน': [
    { kind: 'refreshStepLimit', levels: ALL3, bothPlayers: true },
    { kind: 'effectImmune', levels: L23, scope: { own: { types: SPIRIT, ...GGS } }, colors: ['red', 'purple', 'blue'], types: ['spirit', 'nexus', 'magic'] },
    // [ร่วมร่าง][Lv3]
    { kind: 'opponentNoRefresh', levels: [3], filter: { types: SPIRIT, hasBraves: true }, if: { selfBraved: true } },
  ],
  // BS11-X05
  'เทพแฝดจอมเวท เจมิไนซ์': [
    {
      kind: 'trigger',
      on: 'allySummoned',
      subject: { families: [STAR_GOD, GALAXY, STAR_SOUL], fromHand: true },
      levels: ALL3,
      steps: [{ do: 'revealTopSummonOrHand', filter: { types: ['spirit', 'brave'] } }],
    },
    {
      kind: 'trigger',
      on: 'allyMagicUsed',
      subject: { paid: true },
      levels: L23,
      if: { usedFewerThan: { key: 'geminize', max: 2 } },
      steps: [may('ใช้การ์ดเมจิคในมือ 1 ใบโดยไม่ต้องจ่ายคอสต์', [{ do: 'markOnce', key: 'geminize' }, { do: 'useMagicFromHandFree', filter: { types: ['magic'] } }], { handHas: { types: ['magic'] } })],
    },
  ],
  // BS11-X06
  'เทพสร้างตุลย์ ลิบรา-โกเล็ม': [
    { kind: 'trigger', on: 'attack', levels: ALL3, steps: [{ do: 'mill', count: 'level' }] },
    [
      { kind: 'trigger', on: 'attack', levels: [3], steps: [{ do: 'noLifeDamageWhileRefreshed' }] },
      // การ์ดสปิริตถูกทิ้งจากเด็คคู่แข่งโดย Crush ของสปิริตนี้ (การทิ้งเด็คของการ์ดนี้มีแค่ Crush)
      { kind: 'trigger', on: 'oppDeckMilled', levels: [3], subject: { self: true }, milled: { types: ['spirit'] }, steps: [{ do: 'refreshSelf' }] },
    ],
  ],
  // BS12-U051
  'เกราะเปลือกกระดูก โบน-โลดเดอร์': [{ kind: 'trigger', on: 'summon', levels: [1], steps: [{ do: 'returnFromTrash', filter: { types: ['spirit'], ...GGS } }] }],
  // BS12-U074
  สตาร์รี่ดรอว์: [
    { kind: 'magic', timing: 'main', steps: [{ do: 'revealTakeAll', count: 3, filter: { types: ['spirit', 'brave'], families: [GALAXY, STAR_SOUL, 'มังกรดวงดาว'] } }] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 2000 }] },
  ],
  // BS12-X01
  'เทพมังกรพฤษภทอง ดราโกนิก-ทอรัส': [
    { kind: 'trigger', on: 'attack', levels: ALL3, steps: [RAGE] },
    { kind: 'trigger', on: 'blocked', levels: L23, if: { battleBlockedBy: { types: SPIRIT } }, steps: [{ do: 'symbolCompareLife', bonus: { allies: { types: SPIRIT, families: [STAR_GOD, GALAXY] } }, bonusLevels: [3] }] },
    // [Lv3] = ตัวคูณเจ็มของบรรทัดข้างบน (ตรวจที่ bonusLevels)
    { kind: 'textOnly', levels: [3] },
  ],
  // BS12-X02
  'เทพชั่วมกรมาร ชไตน์-บอร์ก': [
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [{ do: 'returnFromTrash', filter: { color: 'purple' }, per: { allies: { types: SPIRIT, ...GS } } }] },
    { kind: 'trigger', on: 'allyAttack', subject: { families: [GALAXY, STAR_SOUL] }, ownTurnOnly: true, attackStepOnly: true, levels: ALL3, steps: [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRITISH } }] },
    { kind: 'oppReserveToTrash', levels: L23 },
  ],
  // BS12-X03
  'เทพนักรบตาเดียว แมนติกส์-มาซามุเนะ': [
    { kind: 'coreFloor', levels: ALL2, filter: { types: SPIRIT }, min: 'lv1', bothSides: true, attackStepOnly: true },
    {
      kind: 'trigger',
      on: 'attack',
      levels: ALL2,
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'นำคอร์จากวอยด์ 2 เม็ดวางที่รีเสิร์ฟ', steps: [{ do: 'voidCore', to: 'reserve', count: 2 }] },
            { label: 'นำคอร์จากวอยด์ 2 เม็ดวางบนสปิริตนี้', steps: [{ do: 'voidCore', to: 'self', count: 2 }] },
          ],
        },
      ],
    },
    {
      kind: 'trigger',
      on: 'allyWonBattle',
      subject: { families: ['แมลงอสูร', 'แมลงเปลือกแข็ง', 'มนุษย์แมลง'] },
      ownTurnOnly: true,
      attackStepOnly: true,
      levels: [2],
      // [ร่วมร่าง][Lv2]
      if: { all: [{ selfBraved: true }, { battleDestroyedOnly: { types: SPIRIT } }] },
      steps: [lifeToReserve()],
    },
  ],
  // BS12-X04
  'เทพมังกรแสงจันทร์ ลูนาเทค-สไตรค์เวิร์ม': [
    { kind: 'effectImmune', levels: ALL3, scope: 'self', ownColors: true, types: ['spirit', 'brave', 'nexus', 'magic'] },
    { kind: 'trigger', on: 'oppAttack', levels: ALL3, steps: [{ do: 'refreshSelf' }] },
    { kind: 'trigger', on: ['attack', 'block'], levels: L23, if: { selfBraved: true }, steps: [{ do: 'bounceOpponent', filter: { types: SPIRIT }, bpFrom: 'self' }] },
  ],
  // BS12-X05
  'เทพสงครามกันย์ วิแอร์เจ': [
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [when({ lifeAtMost: 5 }, [{ do: 'gainLifeFromVoid', count: 1 }])] },
    { kind: 'opponentAttackBan', levels: ALL3, filter: { types: SPIRIT, costIn: [2, 3, 5, 7, 11] } },
    { kind: 'replaceDestroy', levels: L23, subject: { card: { types: SPIRIT, families: [GALAXY, 'วิญญาณเทพ'] } }, toHand: true, battle: true, auto: true },
  ],
  // BS12-X06
  'ราชาโจรสลัด เลเวียดัน': [
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [{ do: 'destroyAllOpponent', filter: { types: SPIRIT, costMatchesAlly: { types: SPIRIT, family: 'สมิงหัว' } } }] },
    {
      kind: 'trigger',
      on: 'attack',
      levels: L23,
      steps: [{ do: 'atBattleEnd', steps: [may('ทำลายสปิริตที่ไม่มีข้อความเอฟเฟกต์ของเรา 1 ตัว: ฟื้นสภาพสปิริตนี้', [{ do: 'destroyOwn', filter: { types: SPIRIT, noEffectText: true }, then: [{ do: 'refreshSelf' }] }], { allyHas: { types: SPIRIT, noEffectText: true } })] }],
    },
    { kind: 'noEffectTextAllies', levels: [3] },
  ],
  // BS13-R060
  'ทเรส-เบลูก้า': [
    granted('attack', [
      when({ deckAtLeast: 6 }, [
        { do: 'millSelf', count: 6 },
        { do: 'buffSelf', amount: 6000, untilBattleEnd: true },
        { do: 'refreshSelf', if: { milledByThisMatch: { types: ['spirit'], family: GALAXY } } },
      ]),
    ]),
  ],
  // BS13-U062
  มหาดาราจักรเปล่งประกาย: [
    { kind: 'handCostSet', levels: ALL2, filter: { types: ['spirit'], family: GALAXY }, cost: 5, if: { ownMainStep: true } },
    {
      kind: 'activated',
      levels: [2],
      timing: 'attackFlash',
      label: 'ทิ้งการ์ดสปิริตเผ่า [เทพดวงดาว]/[ดาราจักร] ในมือ 1 ใบ: สปิริตเรา 1 ตัว BP+6000 และ (เจ็มแดง) +1 ในการต่อสู้นี้',
      maxPerTurn: 1,
      if: { all: [{ handHas: { types: ['spirit'], families: [STAR_GOD, GALAXY] } }, { allyHas: { types: SPIRIT } }] },
      steps: [
        { do: 'discard', count: 1, filter: { types: ['spirit'], families: [STAR_GOD, GALAXY] } },
        { do: 'buffChosen', amount: 6000, ally: true, filter: { types: SPIRIT }, untilBattleEnd: true, symbol: 'red' },
      ],
    },
  ],
  // BS13-R074
  โซดิแอคคอนดักต์: [
    { kind: 'magic', timing: 'main', steps: [{ do: 'revealSummon', count: 4, filter: { types: ['spirit'], family: GALAXY }, max: 1, rest: 'trash' }] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 3000 }] },
  ],
  // BS13-X01
  'เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน': [
    { kind: 'braveSlots', levels: ALL3, count: 2 },
    { kind: 'trigger', on: 'allyAttack', subject: { families: [GALAXY, STAR_SOUL] }, levels: ALL3, steps: [may('เลือกโจมตีไปที่สปิริตของคู่แข่ง 1 ตัว', [{ do: 'chooseBlockers', filter: { types: SPIRIT }, direct: true }], { opponentHas: { types: SPIRIT } })] },
    { kind: 'trigger', on: 'attack', levels: [3], if: { selfBraved: true }, steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxBp: 10000 }, per: { selfBraves: true } }] },
  ],
  // BS13-X02
  'เทพจักรพรรดิราชันอสรพิษ แอสเคลปิโอซ': [
    // "X, เพื่อให้ Y" (ไม่มี "สามารถ") = บังคับเมื่อทำได้
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [when({ allyHas: { types: SPIRIT, family: STAR_SOUL } }, [{ do: 'destroyOwn', filter: { types: SPIRIT, family: STAR_SOUL }, then: [draw(3)] }])] },
    { kind: 'replaceDestroy', levels: L23, subject: { card: { types: SPIRIT, families: [GALAXY, 'ภูตอสรพิษ'] } }, battle: true, battleOnly: true, auto: true, state: 'refresh', if: { ownAttackStep: true } },
    { kind: 'trigger', on: 'block', levels: [3], steps: [{ do: 'battleOpponentCoresToVoid' }] },
  ],
  // BS13-X03
  'เทพพฤกษาแกะขาว เซฟิโร-แอรีส': [
    // เมนสเต็ปของผู้เล่นทุกคน (กลไกเดียวกับ BSC04 เซฟี่-แอริส)
    { kind: 'summonExhausted', levels: ALL3, filter: { anyOf: [{ types: ['spirit'], notFamilies: ['หมู่ภมร'] }, { types: ['brave'] }] } },
    { kind: 'trigger', on: 'allyWonBattle', subject: { self: true }, levels: L23, if: { battleDestroyedOnly: { types: SPIRIT } }, steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, ...GS } }] },
    { kind: 'coreRemovalImmune', levels: [3], filter: { types: SPIRITISH }, bothSides: true },
  ],
  // BS13-X04
  'เทพมังกรจักรกลสิงห์ สไตรค์เวิร์ม-เลโอ': [
    { kind: 'effectImmune', levels: ALL3, scope: 'self', colors: ['purple', 'green', 'white', 'yellow'], types: ['spirit', 'brave', 'nexus', 'magic'] },
    { kind: 'trigger', on: 'allyExhausted', subject: { families: [GALAXY, STAR_SOUL], other: true }, levels: ALL3, steps: [{ do: 'refreshSelf' }] },
    // [ร่วมร่าง][Lv3]
    { kind: 'extraSymbol', levels: [3], color: 'white', count: 1, allies: { types: SPIRIT, ...GS }, if: { selfBraved: true } },
  ],
  // BS13-X05
  'สัตว์ดวงดาวกิเลน รีน': [
    { kind: 'braveIgnoreCondition', levels: ALL3, filter: { names: ['สัตว์ดวงดาวกิเลน รีน'] } },
    {
      kind: 'replaceDestroy',
      levels: L23,
      subject: { self: true },
      battle: true,
      ownToo: true,
      state: 'refresh',
      // "เผ่าเดียวกันกับสปิริตนี้" = เผ่าที่พิมพ์บนการ์ด (สัตว์มายา/นักล่า/วิญญาณดวงดาว)
      exhaustOwn: { types: SPIRIT, families: ['สัตว์มายา', 'นักล่า', STAR_SOUL] },
    },
    // [ร่วมร่าง][Lv3]
    { kind: 'familiesFromAllies', levels: [3], braved: true },
  ],
  // BS13-X06
  'ผู้กล้ายักษ์ เพอร์ซิอุส': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL2,
      steps: [
        {
          do: 'chooseOne',
          per: { allies: { types: ['nexus'] } },
          options: [
            { label: 'ทำลายเบรฟในรูปแบบสปิริตของคู่แข่ง 1 ตัว', if: { opponentHas: { types: ['brave'] } }, steps: [destroy({ types: ['brave'] })] },
            { label: 'ทำลายเบรฟของสปิริตร่วมร่างของคู่แข่ง 1 ใบ', if: { opponentHas: { types: SPIRITISH, hasBraves: true } }, steps: [{ do: 'destroyOpponentBrave' }] },
          ],
        },
      ],
    },
    { kind: 'trigger', on: 'attack', levels: ALL2, steps: [destroy({ types: SPIRIT, maxCost: 4 })] },
    {
      kind: 'trigger',
      on: 'attack',
      levels: [2],
      if: { selfBraved: true },
      steps: [
        may(
          '[Assault: 3] เสื่อมสภาพเน็กซัสเรา 1 ใบ: ฟื้นสภาพสปิริตนี้',
          [{ do: 'markOnce', key: 'assault' }, { do: 'exhaustOwn', filter: { types: ['nexus'], state: 'refresh' } }, { do: 'refreshSelf' }, { do: 'assaultFired' }],
          { all: [{ usedFewerThan: { key: 'assault', max: 3 } }, { selfExhausted: true }, { allyHas: { types: ['nexus'], state: 'refresh' } }] },
        ),
      ],
    },
  ],
  // CP14-P02
  'นีโอ เคลเบโรด': [
    granted('attack', [
      may('ระบุอัลติเมทของเรา 1 ตัว: สปิริตนี้ BP+ เท่ากับ BP ของอัลติเมทนั้น', [{ do: 'buffSelfByChosenBp', filter: { types: ULT } }], { allyHas: { types: ULT } }),
      when({ allyHas: { types: ULT } }, [
        may('ทิ้งใบบนสุดเด็คเรา 7 ใบ: ฟื้นสภาพสปิริตนี้', [{ do: 'markOnce', key: 'kerberod' }, { do: 'millSelf', count: 7 }, { do: 'refreshSelf' }], {
          all: [{ usedFewerThan: { key: 'kerberod', max: 1 } }, { deckAtLeast: 7 }, { selfExhausted: true }],
        }),
      ]),
    ]),
  ],
  // CP14-X10
  'เกราะดาวกระทิงทอง เบรฟทอรัส': [granted('attack', [{ do: 'mustBlock' }]), granted('blocked', [{ do: 'symbolCompareLife' }])],
  // CP14-X15
  'กำปั้นเพลิงชาด ฮิโนโกะนัคเคิล': ultBlade('red', granted('attack', [destroy({ types: ULT, maxBp: 5000 })])),
  // CP14-X16
  'ดาบปีศาจ เดวิดซิซเซอร์': ultBlade('purple', granted('attack', [{ do: 'returnFromTrash', filter: { types: ['spirit', 'ultimate'], color: 'purple' } }])),
  // CP14-X17
  'ธนูหงส์มรกต นิกซ์โบว์': ultBlade('green', granted(['attack', 'block'], [{ do: 'opponentExhaustsOwn', count: 1, filter: { types: SPIRIT } }])),
  // CP14-X18
  'หอกเทพสายฟ้า เทรนแลนซ์': ultBlade('white', granted('block', [may('นำอัลติเมท BP ไม่เกิน 7000 ของคู่แข่ง 1 ตัวกลับขึ้นมือ', [{ do: 'bounceOpponent', filter: { types: ULT, maxBp: 7000 } }], { opponentHas: { types: ULT, maxBp: 7000 } })])),
  // CP14-X19
  'คทาสวรรค์ศักดิ์สิทธิ์ สกายร็อด': ultBlade('yellow', granted('attack', [{ do: 'restrictBlockers', filter: { anyOf: [{ types: SPIRIT, maxLevel: 2 }, { types: SPIRIT, minLevel: 4 }, { types: ULT, maxLevel: 4 }, { types: ULT, minLevel: 6 }] } }])),
  // CP14-X20
  'ค้อนสมิงน้ำเงิน แพนเซอร์แฮมเมอร์': ultBlade('blue', granted('attack', [destroy({ types: SPIRIT, maxCost: 3 })])),
  // CP14-X01A … X01T (6 สี)
  'มังกรอมตะ อีเทอร์นัล ดราโกนิส': [
    {
      kind: 'trigger',
      on: 'milledByOpponent',
      zone: 'trash',
      levels: [],
      steps: [may('อัญเชิญการ์ดสปิริตนี้จากแทรชโดยไม่ต้องจ่ายคอสต์', [{ do: 'summonThisFree' }])],
    },
    {
      kind: 'trigger',
      on: 'attack',
      levels: [3],
      steps: [when({ any: [{ allyHas: { types: ULT } }, { opponentHas: { types: ULT } }] }, [{ do: 'symbolThisTurn', color: 'own', count: 1, untilBattleEnd: true }])],
    },
  ],
  // CP14-X03 … X08
  'มังกรไฟน้อย ฮิโนโกะ': kid(ALL3, 'red'),
  'ปีศาจน้อย เดวิด': kid(ALL3, 'purple'),
  'หงส์น้อย นิกซ์': kid(ALL2, 'green'),
  'มนุษย์สายฟ้า เทรน': kid(ALL2, 'white'),
  'ลูกม้าสวรรค์ สกาย': kid(ALL3, 'yellow'),
  'เด็กสมิง แพนเซอร์': kid(ALL2, 'blue'),
  // CP14-X09
  'นักร้องผู้กอบกู้โลก โฮช่า': [
    { kind: 'burst', on: 'afterLifeLost', steps: [{ do: 'refreshAllAllies', filter: { types: SPIRIT, color: 'yellow' } }, { do: 'summonThisFree' }] },
    { kind: 'trigger', on: ['attack', 'block'], levels: L23, steps: [{ do: 'debuffChosenOpponent', amount: 3000, filter: { types: SPIRIT } }] },
    { kind: 'replaceDestroy', levels: L23, subject: { self: true }, battle: true, state: 'refresh', exhaustOwn: { types: SPIRIT, family: DIVA } },
  ],
  // CP14-X21
  'นักร้องดาวคู่ พี่น้องไลรา': [
    { kind: 'countsAsTwo', levels: ALL3 },
    {
      kind: 'trigger',
      on: 'block',
      levels: ALL3,
      steps: [{ do: 'mill', count: 1, per: { allies: { types: SPIRIT, family: DIVA } } }, { do: 'gainLifeFromVoid', count: 1, per: { milledByThis: { types: ['magic'] } } }],
    },
  ],
  // CP14-X22
  'นักร้องดาบปัญญา อาจิลุส': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL3,
      steps: [{ do: 'bounceAllOpponent', filter: { types: SPIRITISH, maxBp: 6000 } }, { do: 'voidCore', to: 'reserve', count: 1, per: { bouncedByThis: true } }],
    },
    { kind: 'effectImmune', levels: L23, scope: { own: { types: SPIRIT } }, types: ['spirit', 'ultimate'], if: { alliesMatchAtLeast: { filter: { types: SPIRIT, family: DIVA }, count: 4 } } },
    { kind: 'burstProtect', levels: [3] },
  ],
  // CP14-P01
  'อัลติเมท ซีคฟรีด เบบี้': [uTrigger([4], [RAGE, { do: 'battleLifeIfBlocked', amount: 1, blocker: { types: SPIRIT } }])],
  // CP14-X02A … X02T (6 สี)
  'จักรพรรดิมังกรมาร อัลติเมท ซีคฟรีด': [
    uTrigger(U345, [{ do: 'battleLifeIfBlocked', amount: 1, blocker: { types: SPIRIT } }]),
    {
      kind: 'trigger',
      on: 'attackHitLife',
      levels: U45,
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'ทำลายสปิริตที่ร่วมร่างอยู่ของคู่แข่ง 1 ตัว', if: { opponentHas: { types: SPIRITISH, hasBraves: true } }, steps: [destroy({ types: SPIRITISH, hasBraves: true })] },
            { label: 'ทำลายเบรฟของสปิริตที่ร่วมร่างอยู่ของคู่แข่ง 1 ใบ', if: { opponentHas: { types: SPIRITISH, hasBraves: true } }, steps: [{ do: 'destroyOpponentBrave' }] },
          ],
        },
      ],
    },
  ],
  // CP14-X11
  'อัลติเมท อพอลโลดราก้อน': [
    { kind: 'trigger', on: 'attack', levels: U345, steps: [may('ระบุสปิริตฟื้นสภาพของคู่แข่ง 1 ตัวแล้วโจมตี', [{ do: 'chooseBlockers', filter: { types: SPIRIT, state: 'refresh' }, direct: true }], { opponentHas: { types: SPIRIT, state: 'refresh' } })] },
    doubleUTrigger(U45, [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxBp: 9000 }, per: { uTriggerHits: true } }, when({ uTriggerHitsAtLeast: 2 }, [lifeToReserve()])]),
  ],
  // CP14-X12
  'อัลติเมท สไตรค์เวิร์ม': [
    { kind: 'trigger', on: 'oppAttack', subject: { types: ULT }, levels: U345, steps: [{ do: 'refreshSelf' }] },
    doubleUTrigger(
      U45,
      [{ do: 'bounceOpponent', filter: { types: SPIRIT, notInBattle: true }, per: { uTriggerHits: true } }, when({ uTriggerHitsAtLeast: 2 }, [{ do: 'discardOpponentBurst' }])],
      'block',
    ),
  ],
  // CP14-X13
  'มังกรจ้าวสูงสุด อัลติเมท ยามาโตะ': [
    { kind: 'burst', on: 'afterLifeLost', steps: [when({ lifeAtMost: 3 }, [destroy({ types: ULT, maxBp: 20000 })]), { do: 'summonThisFree' }] },
    uTrigger([4, 5, 6], [{ do: 'ultBlockedLifeThisTurn' }]),
  ],
  // CP14-X14A … X14T (6 สี)
  'จักรพรรดิมังกรดาบเจิดจรัส ไชนิ่ง-ริวแมน': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: U345,
      steps: [
        may(
          '[U Draw Blade] อัญเชิญการ์ดเบรฟเผ่า [ดาบกระบี่] ในมือ คอสต์รวมไม่เกิน 7 โดยไม่ต้องจ่ายคอสต์',
          [{ do: 'summonFromHandFree', filter: { types: ['brave'], family: 'ดาบกระบี่' }, max: 99, maxTotalCost: 7, then: [draw()] }],
          { handHas: { types: ['brave'], family: 'ดาบกระบี่', maxCost: 7 } },
        ),
      ],
    },
    { kind: 'trigger', on: 'attack', levels: U45, if: { selfBraved: true }, steps: [{ do: 'buffAllies', amount: 3000, filter: { types: ULT, hasBraves: true } }] },
  ],
  // P066
  // "สีและเจ็มของสปิริตนี้ถือว่าเป็นสี...ด้วย" = สีการ์ด (colorAlso) + เจ็ม (symbolAlsoColor) ทุกสี
  พริซมอร์โฟ: [
    (['red', 'purple', 'white', 'yellow', 'blue'] as Color[]).flatMap((color) => [
      { kind: 'colorAlso' as const, levels: ALL2, color },
      { kind: 'symbolAlsoColor' as const, levels: ALL2, color },
    ]),
  ],
  // SD06-C013
  เบิร์สดรอว์: [
    { kind: 'burst', on: 'afterOpponentSummonEffect', steps: [draw(2), { do: 'payToUseFlash', main: true }] },
    { kind: 'magic', timing: 'main', steps: [draw(2)] },
  ],
  // SD06-R014
  เบิร์สครอส: [
    {
      kind: 'burst',
      on: 'afterOpponentSummonEffect',
      steps: [destroy({ types: SPIRIT, maxBp: 6000 }), { do: 'destroyOpponentBrave' }, destroy({ types: ['nexus'] }), { do: 'payToUseFlash', main: true }],
    },
    { kind: 'magic', timing: 'main', steps: [{ do: 'returnFromTrash', filter: { hasBurst: true } }] },
  ],
};

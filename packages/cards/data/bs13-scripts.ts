/**
 * สคริปต์เอฟเฟกต์ของ Booster Set 13 ผูกกับการ์ดด้วยชื่อ
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i, null = ยังไม่รองรับใน engine (แสดงข้อความได้ แต่ไม่ทำงาน)
 *
 * Rush (กติกา 14 Rush): เงื่อนไข <เจ็มสี> นับเจ็มบนฟิลด์เรา · ทำงานต่อจากเอฟเฟกต์ด้านบนเสมอ
 *  "(เจ็ม X 1 เม็ด): A. (เจ็ม X 2 เม็ด): B." = มี 1 เม็ดขึ้นไปได้ A, มี 2 เม็ดขึ้นไปได้ A และ B (สะสม)
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';
import type { Color } from '../src/schema';

type ScriptAbility = Exclude<CardScript[number], null | unknown[]>;

/** สปิริต (Brave ที่อยู่เดี่ยวนับเป็นสปิริต) */
const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
/** สปิริต/อัลติเมท */
const SPIRITISH: CardFilter['types'] = ['spirit', 'ultimate', 'brave'];
const NEXUS: CardFilter = { types: ['nexus'] };
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const L23 = [2, 3];
const soulOnSelf: Condition = { soulOnSelf: true };
const GOD_SECHS = 'จอมมารสวรรค์ ก็อด-เซคส์';
const TENKAFUBU = 'เทพมังกรเซ็นโงคุ เทนคาฟุบุ';
const paidSoul: Condition = { paidWithSoul: true };
const NO = { label: 'ไม่ใช้', steps: [] as Step[] };

/** Shield (กติกา 14): ไม่รับผลเอฟเฟกต์สปิริต/เน็กซัส/เมจิค · Heavy = + เบรฟ · Ultra = + อัลติเมท (ไม่รวมเบรฟ) */
const SHIELD: ('spirit' | 'nexus' | 'magic' | 'brave' | 'ultimate')[] = ['spirit', 'nexus', 'magic'];
const HEAVY: typeof SHIELD = ['spirit', 'brave', 'nexus', 'magic'];
const ULTRA: typeof SHIELD = ['spirit', 'ultimate', 'nexus', 'magic'];

/** "สามารถ ... ได้": ถามก่อนทำ */
const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', ...(cond ? { if: cond } : {}), options: [{ label, steps }, NO] });
/** ถ้าเงื่อนไขจริง ทำ steps */
const when = (cond: Condition, steps: Step[]): Step => ({ do: 'when', if: cond, steps });
/** Rush: เงื่อนไข <เจ็มสี> อย่างน้อย n เม็ด */
const rush = (color: Color, n = 1): Condition => ({ rush: { color, count: n } });
/** "สีและเจ็มของ...นี้ถือว่าเป็นสี ... ด้วย" */
const alsoColor = (levels: number[], ...colors: Color[]): ScriptAbility[] => [
  ...colors.map((color) => ({ kind: 'colorAlso' as const, levels, color })),
  ...colors.map((color) => ({ kind: 'symbolAlsoColor' as const, levels, color })),
];

/** [Assault: N] (แบบ bs12-scripts): เสื่อมสภาพเน็กซัสเรา 1 ใบ ฟื้นสภาพสปิริตนี้ ไม่เกินเทิร์นละ N ครั้ง */
const assault = (levels: number[], n: number): ScriptAbility => ({
  kind: 'trigger',
  on: 'attack',
  levels,
  steps: [
    may(
      `[Assault: ${n}] เสื่อมสภาพเน็กซัสเรา 1 ใบ: ฟื้นสภาพสปิริตนี้`,
      [{ do: 'markOnce', key: 'assault' }, { do: 'exhaustOwn', filter: { types: ['nexus'], state: 'refresh' } }, { do: 'refreshSelf' }, { do: 'assaultFired' }],
      { all: [{ usedFewerThan: { key: 'assault', max: n } }, { selfExhausted: true }, { allyHas: { types: ['nexus'], state: 'refresh' } }] },
    ),
  ],
});
/** "หลังจากนั้น, สามารถนำการ์ดเมจิคนี้ไปวางบนฟิลด์เราได้" (เพลง) */
const song: Step = { do: 'chooseOne', options: [{ label: 'วางการ์ดเมจิคนี้บนฟิลด์ (เพลง)', steps: [{ do: 'placeThisSong' }] }, { label: 'ไม่วาง (ลงแทรช)', steps: [] }] };

export const BS13_SCRIPTS: Record<string, CardScript> = {
  // ---------------------------------------------------------------- Spirit
  ซอร์ดดอล: [alsoColor(ALL2, 'white')],
  'โบน-ไดล์': [{ kind: 'extraSymbol', levels: ALL2, if: { ownMainStep: true }, color: 'white', count: 2 }],
  ชุดเกราะเร่าร้อน: [{ kind: 'trigger', on: 'summon', levels: ALL2, steps: [{ do: 'draw', count: 1 }] }, alsoColor(ALL2, 'white')],
  อิจิบันสเปียร์: [
    alsoColor(ALL2, 'red'),
    { kind: 'handCostSet', levels: ALL2, filter: { names: [GOD_SECHS] }, cost: 6 },
    // Ultra Shield: แดง/ขาว/ฟ้า
    { kind: 'effectImmune', levels: [2], scope: 'self', colors: ['red', 'white', 'blue'], types: ULTRA },
  ],
  'นักรบเครื่องกล จาโด': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL2,
      steps: [
        { do: 'bounceOpponent', filter: { types: SPIRIT } },
        // "นอกจากนี้ เมื่อมีโซลคอร์อยู่บนสปิริตสีแดงของเราที่ไม่ใช่สปิริตนี้": จั่วด้วย (ไม่ขึ้นกับว่ากลับขึ้นมือได้ไหม)
        { do: 'draw', count: 1, if: { alliesMatchAtLeast: { filter: { types: SPIRIT, color: 'red', soul: true, notSelf: true }, count: 1 } } },
      ],
    },
    alsoColor(ALL2, 'red'),
  ],
  'แบทเทิลชิพ-โมอา': [
    { kind: 'noMill', levels: ALL2 },
    {
      kind: 'trigger',
      on: 'attack',
      levels: ALL2,
      steps: [{ do: 'discardOpponentBurst' }, { do: 'bounceOpponent', filter: { types: SPIRIT, maxCost: 3 }, if: { ownBurstSet: true } }],
    },
  ],
  'เนก้า-ไทฟอน': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL3,
      steps: [{ do: 'bounceOpponent', filter: NEXUS, count: 3 }, when(rush('purple'), [{ do: 'draw', count: 1 }])],
    },
    { kind: 'trigger', on: 'oppAttack', levels: ALL3, steps: [{ do: 'voidCore', to: 'ally', count: 1, filter: { color: 'purple' } }, { do: 'refreshChosen' }] },
    alsoColor(L23, 'purple'),
  ],
  'นักรบเครื่องกล อิเทะคาชะ': [
    { kind: 'burst', soul: true, on: 'afterAllyDestroyedByOpponent', alsoDepleted: true, steps: [{ do: 'bounceOpponent', filter: { types: SPIRIT } }, { do: 'summonThisFree' }] },
    alsoColor(ALL3, 'red', 'purple'),
    { kind: 'staticBp', levels: L23, if: soulOnSelf, scope: { own: { types: SPIRIT, minColors: 2 } }, amount: 3000 },
  ],
  'มังกรวีรบุรุษ ซีค-ยามาโตะ-ฟรีด': [
    {
      kind: 'burst',
      on: 'afterLifeLost',
      // Q19304 (แนวเดียวกัน): ไลฟ์เกิน 3 = ท่อนแรกไม่ทำงาน และไม่อัญเชิญ
      steps: [when({ lifeAtMost: 3 }, [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxBp: 15000 } }, { do: 'summonThisFree' }])],
    },
    // ตีระบุ (กติกา 14)
    { kind: 'trigger', on: 'attack', levels: [2, 3, 4], steps: [{ do: 'chooseBlockers', filter: { types: SPIRIT }, direct: true }] },
    { kind: 'trigger', on: 'attack', levels: [3, 4], steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT }, bpFrom: 'self', if: { ownBurstSet: true } }] },
  ],
  'เทพจักรกลปืนคู่ ดิรุม-ไดน่า': [
    // Heavy Shield: แดง/เขียว/ฟ้า
    { kind: 'effectImmune', levels: ALL3, scope: 'self', colors: ['red', 'green', 'blue'], types: HEAVY },
    {
      kind: 'activated',
      levels: ALL3,
      timing: 'attackFlash',
      label: 'เสื่อมสภาพสปิริตเผ่า [อาวุธ] ของเรา 1 ตัว: ทำลายสปิริตที่มีเอฟเฟกต์ "ไม่ถูกป้องกัน" ของคู่แข่ง 1 ตัว',
      if: {
        all: [{ oppTurn: true }, { allyHas: { types: SPIRIT, family: 'อาวุธ', state: 'refresh' } }, { opponentHas: { types: SPIRIT, textIncludes: ['ไม่ถูกป้องกัน'] } }],
      },
      steps: [{ do: 'exhaustOwn', filter: { types: SPIRIT, family: 'อาวุธ', state: 'refresh' } }, { do: 'destroyChosenOpponent', filter: { types: SPIRIT, textIncludes: ['ไม่ถูกป้องกัน'] } }],
    },
    {
      kind: 'trigger',
      on: 'attack',
      levels: L23,
      steps: [
        may('ทิ้งเบิร์สคู่แข่ง 1 ใบ: ฟื้นสภาพสปิริตเรา 1 ตัว', [{ do: 'discardOpponentBurst' }, { do: 'ifBurstDiscarded', steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, state: 'exhausted' } }] }], {
          all: [{ opponentHasBurst: true, discardable: true }, { allyHas: { types: SPIRIT, state: 'exhausted' } }],
        }),
      ],
    },
  ],
  'ขุนศึกจักรพรรดิดำ ดาร์คเนส-กริฟฟอน': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL3,
      steps: [{ do: 'bounceOpponent', filter: { types: SPIRITISH }, per: { gemColors: true }, coresToTrashIf: paidSoul }],
    },
    { kind: 'trigger', on: 'attack', levels: L23, oncePerTurn: true, steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, state: 'exhausted' } }, { do: 'refreshSelf' }] },
  ],
  'จอมมารสวรรค์ ก็อด-เซคส์': [
    [
      { kind: 'effectImmune', levels: ALL3, scope: 'self', types: ['spirit', 'magic'] },
      // Six Heaven's Rush: เงื่อนไข <เจ็ม 3 สี> สปิริต/อัลติเมทของคู่แข่งทั้งหมดฟื้นสภาพไม่ได้ (ทุกทาง ไม่ใช่แค่รีเฟรชสเต็ป)
      { kind: 'opponentNoRefresh', levels: ALL3, filter: { types: SPIRITISH }, if: { ownGemColorsAtLeast: 3 }, anyRefresh: true },
    ],
    {
      kind: 'trigger',
      on: 'allyAttack',
      levels: L23,
      subject: { card: { minColors: 2 } },
      if: { all: [{ ownAttackStep: true }, soulOnSelf] },
      steps: [{ do: 'removeOpponentCores', count: 2, filter: { types: SPIRITISH }, to: 'trash' }],
    },
  ],

  'จอมมารสวรรค์ ก็อด-เซคส์ -รูปแบบทำลายล้าง-': [
    // การ์ดนี้ในมือ/แทรช: เมื่อจบการโจมตีของ "ก็อด-เซคส์" ของเรา สามารถนำก็อด-เซคส์ของเรา 1 ตัวกลับขึ้นมือ เพื่ออัญเชิญการ์ดนี้ไม่จ่ายคอสต์
    (['hand', 'trash'] as const).map((zone) => ({
      kind: 'trigger' as const,
      on: 'allyBattleEnd' as const,
      zone,
      levels: [],
      subject: { attacker: true as const, names: [GOD_SECHS] },
      steps: [
        may(
          'นำ "จอมมารสวรรค์ ก็อด-เซคส์" ของเรา 1 ตัวกลับขึ้นมือ เพื่ออัญเชิญการ์ดนี้ไม่จ่ายคอสต์',
          [{ do: 'returnOwnToHand', filter: { names: [GOD_SECHS] } }, { do: 'summonCardFree', which: 'self' }],
          { allyHas: { names: [GOD_SECHS] } },
        ),
      ],
    })),
    {
      kind: 'trigger',
      on: 'attack',
      levels: ALL3,
      steps: [
        { do: 'discardOpponentBurst' },
        // Six Heaven Rush <เจ็ม 4 สี> + โซลคอร์บนสปิริตนี้: ทำลายสปิริต/อัลติเมทคู่แข่งสีละ 1 ตัว ตามสีเจ็มของเรา
        when({ all: [{ ownGemColorsAtLeast: 4 }, soulOnSelf] }, (['red', 'purple', 'green', 'white', 'yellow', 'blue'] as const).map((color) => ({ do: 'destroyChosenOpponent' as const, filter: { types: SPIRITISH, color }, if: { ownGemColor: color } }))),
      ],
    },
  ],
  // ---------------------------------------------------------------- Ultimate
  'หกขุนศึกเซ็นโงคุ เลออนแลนเซอร์': [
    {
      kind: 'trigger',
      on: 'attack',
      levels: [3, 4, 5],
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'ทำลายสปิริต BP ไม่เกิน 10000 ของคู่แข่ง 1 ตัว', steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxBp: 10000 } }] },
            {
              label: 'Soul Drive: นำโซลคอร์ออกจากเกม เพื่อทำลายสปิริต/อัลติเมท BP ไม่เกิน 20000 ของคู่แข่งทั้งหมดแทน',
              if: soulOnSelf,
              steps: [{ do: 'soulToVoid' }, { do: 'destroyAllOpponent', filter: { types: SPIRITISH, maxBp: 20000 } }],
            },
          ],
        },
      ],
    },
    // "เมื่ออัลติเมทนี้ทำลายสปิริตของคู่แข่งที่มีโซลคอร์วางอยู่" (ทั้งจากเอฟเฟกต์และการต่อสู้ ในแอทแท็คสเต็ปของเรา)
    {
      kind: 'trigger',
      on: 'oppDestroyed',
      subject: { self: true, victimSoul: true },
      levels: [4, 5],
      ownTurnOnly: true,
      attackStepOnly: true,
      steps: [{ do: 'opponentLifeToReserve', count: 1 }],
    },
  ],
  // ---------------------------------------------------------------- Brave
  'สคัล-การูด้า': [{ kind: 'trigger', on: 'summon', levels: [1], steps: [{ do: 'draw', count: 1 }] }],
  โอริงามิฮันเทอร์: [
    {
      kind: 'trigger',
      on: 'attack',
      granted: true,
      levels: [],
      steps: [
        { do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT }, to: 'reserve' },
        { do: 'voidCore', to: 'ally', count: 1, filter: { color: 'white', soul: true } },
      ],
    },
  ],

  // ---------------------------------------------------------------- Magic
  เดรมาซาดาร์: [
    {
      kind: 'magic',
      timing: 'flash',
      notMain: true,
      steps: [
        { do: 'destroyChosenOpponent', filter: { types: SPIRIT, state: 'exhausted' } },
        when(rush('white'), [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, color: 'purple', state: 'exhausted' } }]),
        when(rush('white', 2), [{ do: 'discardOpponentBurst' }]),
      ],
    },
  ],
  ดาบจอมมาร: [
    {
      kind: 'burst',
      soul: true,
      on: 'afterOpponentAttack',
      steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, state: 'exhausted' }, per: { gemColors: true } }, { do: 'payToUseFlash' }],
    },
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        { do: 'bounceOpponent', filter: { types: SPIRIT } },
        { do: 'draw', count: 1, if: { alliesMatchAtLeast: { filter: { types: SPIRIT, soul: true, anyOf: [{ color: 'red' }, { color: 'purple' }] }, count: 1 } } },
      ],
    },
  ],
  ดรีมเนบิวล่า: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        { do: 'bounceOpponent', filter: { types: SPIRIT } },
        when(rush('purple'), [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT }, to: 'reserve' }]),
        when(rush('purple', 2), [{ do: 'draw', count: 1 }]),
      ],
    },
  ],

  // ---------------------------------------------------------------- Nexus
  สถานที่ศักดิ์สิทธิ์ต้องห้าม: [
    // สปิริตคอสต์ตั้งแต่ 8 ของเราได้รับ Shield: ม่วง/เขียว/ขาว/เหลือง/ฟ้า
    { kind: 'effectImmune', levels: ALL2, scope: { own: { types: SPIRIT, minCost: 8 } }, colors: ['purple', 'green', 'white', 'yellow', 'blue'], types: SHIELD },
    { kind: 'millCap', levels: [2], max: 5 },
  ],
  เกาะโรงงานในทะเลปรอท: [
    { kind: 'trigger', on: 'oppHandIncreased', levels: ALL2, oppTurnOnly: true, steps: [{ do: 'opponentDiscards', count: 1, perHandIncrease: true }] },
    // สปิริตสีม่วง/ขาวของเราได้รับ Heavy Shield: ม่วง/ขาว
    { kind: 'effectImmune', levels: [2], scope: { own: { types: SPIRIT, anyOf: [{ color: 'purple' }, { color: 'white' }] } }, colors: ['purple', 'white'], types: HEAVY },
  ],
  ปราสาทหกสวรรค์ที่ถูกย้อมไปด้วยสีแดงฉาน: [alsoColor(ALL2, 'purple'), { kind: 'drawStep', levels: [2], extraDraw: [{ amount: 1 }], after: [{ do: 'discard', count: 1 }] }],

  // ---------------------------------------------------------------- หกเทพพิสุทธิ์ (XX)
  'หกเทพพิสุทธิ์ เดธ-กัล-วาดอส แห่งกิเลส': [
    { kind: 'trigger', on: 'summon', levels: ALL3, if: { trashMatchAtLeast: { filter: { color: 'purple' }, count: 5 } }, steps: [{ do: 'draw', count: 5 }] },
    { kind: 'trigger', on: 'destroyed', levels: [3], if: { handAtLeast: 20 }, steps: [{ do: 'opponentAllCoresToTrash', filter: { types: SPIRITISH } }] },
  ],
  'หกเทพพิสุทธิ์ โครม-ริเซลฟาร์ แห่งปราการเหล็ก': [
    // คอสต์ 8 ขณะมีสปิริตที่ไม่ใช่สีขาวบนฟิลด์เรา (การ์ดในมือ: คอสต์อัญเชิญ)
    // Q5349: สปิริตหลายสีที่มีสีอื่นนอกจากขาว (แดง+ขาว / เนก้า-ไทฟอน Lv2 ขาว+ม่วง) นับด้วย = มีสีใดสีหนึ่งที่ไม่ใช่ขาว (ผู้เล่นรายงาน 86.4.1)
    { kind: 'selfCostIf', cost: 8, if: { allyHas: { types: SPIRIT, colorsAny: ['red', 'purple', 'green', 'yellow', 'blue'] } } },
    // Ultra Shield: แดง/ม่วง/เขียว/ขาว/เหลือง/ฟ้า
    { kind: 'effectImmune', levels: ALL2, scope: 'self', colors: ['red', 'purple', 'green', 'white', 'yellow', 'blue'], types: ULTRA },
    // ไลฟ์เหลือ 1: สปิริตสีขาวทั้งหมดของเราไม่รับผลเอฟเฟกต์ทั้งหมดของคู่แข่ง
    { kind: 'effectImmune', levels: [2], scope: { own: { types: SPIRIT, color: 'white' } }, if: { all: [{ lifeAtMost: 1 }, { not: { lifeAtMost: 0 } }] } },
  ],
  'หกเทพพิสุทธิ์ เจียส แห่งความอุดม': [
    { kind: 'coreStepBonus', levels: ALL3, amount: 3, if: { onlyGemColor: 'green' } },
    // ถาวร: สปิริต/อัลติเมทคู่แข่งที่เสื่อมสภาพโดยเอฟเฟกต์ของเรา (ขณะคอร์รวมครบ 30) ถูกทำลาย
    { kind: 'trigger', on: 'oppExhausted', levels: [3], subject: { byOwnEffect: true, types: SPIRITISH }, if: { totalCoresAtLeast: 30 }, steps: [{ do: 'destroySubject' }] },
  ],
  'หกเทพพิสุทธิ์ เอล-ราฟิล แห่งความเมตตา': [
    { kind: 'noLoseAtZeroLife', levels: ALL3, if: { onlyGemColor: 'yellow' } },
    { kind: 'trigger', on: 'startStep', levels: ALL3, if: { lifeAtMost: 0 }, oncePerTurnByName: true, steps: [{ do: 'millSelf', count: 6 }] },
    { kind: 'opponentBpZero', levels: [3], if: { all: [{ attackStep: true }, { ownGemsAtLeast: { color: 'yellow', count: 10 } }] } },
  ],
  'หกเทพพิสุทธิ์ ดรากุ-แม็กนา แห่งพละกำลัง': [
    { kind: 'trigger', on: 'allyAttack', levels: ALL3, ownTurnOnly: true, subject: { color: 'red', types: SPIRIT }, steps: [{ do: 'buffSelf', amount: 10000 }] },
    { kind: 'trigger', on: 'attack', levels: L23, steps: [{ do: 'buffChosen', amount: 10000, ally: true, filter: { types: SPIRIT, color: 'red' } }] },
    { kind: 'symbolOverrideAllies', levels: [3], if: { ownAttackStep: true }, filter: { types: SPIRIT, minBp: 30000 }, color: 'red', count: 3 },
  ],
  'หกเทพพิสุทธิ์ ชโตรม-ไฮด์ แห่งการผนึก': [
    { kind: 'gainLockExceptColor', levels: ALL2, color: 'blue' },
    {
      kind: 'trigger',
      on: ['destroyedByOpponentEffect', 'depletedByOpponent', 'leftByOpponentEffect'],
      levels: [2],
      if: { opponentTrashAtLeast: 20 },
      steps: [{ do: 'destroyAllBoth', filter: { types: SPIRITISH, notColors: ['blue'] } }],
    },
  ],
  'เทพมังกรเซ็นโงคุ เทนคาฟุบุ': [
    { kind: 'handCostSet', levels: [3, 4, 5], filter: { types: ['ultimate'], nameIncludes: ['หกขุนศึกเซ็นโงคุ'] }, cost: 'life', if: { ownMainStep: true } },
    {
      kind: 'trigger',
      on: 'attack',
      levels: [4, 5],
      steps: [
        may(
          'Soul Drive: นำโซลคอร์ออกจากเกม เพื่อให้อัลติเมทของเราสีละ 1 ตัวแสดงผล Soul Drive',
          [{ do: 'soulToVoid' }, { do: 'soulDriveOthers', excludeNames: [TENKAFUBU] }],
          { all: [soulOnSelf, { otherAllyHas: { types: ['ultimate'], textIncludes: ['Soul Drive'], excludeNames: [TENKAFUBU] } }] },
        ),
      ],
    },
  ],

  // ---------------------------------------------------------------- โปรโม (เพิ่มภายหลัง)
  'สมิงเกราะเขา ควาดรอน': [
    { kind: 'trigger', on: 'summon', levels: [1, 2, 3], steps: [when(paidSoul, [{ do: 'destroyOpponentBrave' }])] },
    { kind: 'trigger', on: 'attack', levels: [2, 3], steps: [{ do: 'mustBlock' }] },
  ],
  'นักรบวิญญาณ ริวกะ': [
    { kind: 'burst', soul: true, on: 'afterLifeLost', steps: [{ do: 'draw', count: 1 }, { do: 'summonThisFree' }] },
    {
      kind: 'trigger',
      on: 'summon',
      levels: [1, 2, 3],
      steps: [{ do: 'revealPickEach', count: 5, filters: [{ hasSoulBurst: true }, { types: ['spirit'], family: 'ผู้ปลุกกระตุ้น' }] }],
    },
  ],


  // ---------------------------------------------------------------- โปรโม/CP (การ์ดตกหล่น รอบ 2)
  ขุนศึกคืนชีพ: [
    {
      kind: 'burst',
      on: 'afterAllyDestroyedByOpponent',
      // ต้นเหตุ = สปิริตที่ถูกทำลายตอนเบิร์สนี้ทำงาน (Catalyze = ไม่มีต้นเหตุ = ข้าม)
      steps: [{ do: 'summonCardFree', which: 'subject', filter: { types: ['spirit'], family: 'มังกรยุทธ์' }, noTriggers: true }, { do: 'payToUseFlash' }],
    },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 5000, ally: true, filter: { types: SPIRIT, family: 'มังกรยุทธ์' } }] },
  ],
  'ราชันน้ำแข็ง มิบร็อค-บารากัน': [
    { kind: 'burst', soul: true, on: 'afterLifeLost', steps: [{ do: 'summonThisFree' }] },
    { kind: 'trigger', on: 'allyBurstActivated', levels: ALL3, steps: [when({ not: { ownBurstSet: true } }, [{ do: 'setBurstFromHand' }])] },
    {
      kind: 'trigger',
      on: 'oppAttackStepStart',
      levels: L23,
      steps: [
        may(
          'นำสปิริตของเรา 1 ตัวกลับขึ้นมือ: นำสปิริตของคู่แข่งคอสต์รวมไม่เกินคอสต์ของตัวนั้นกลับขึ้นมือ',
          [{ do: 'returnOwnToHand', filter: { types: SPIRIT } }, { do: 'opponentTotalBp', maxTotal: 0, maxFrom: 'chosenCost', action: 'bounce', metric: 'cost', filter: { types: SPIRIT } }],
          { all: [{ alliesAtLeast: 1 }, { opponentHas: { types: SPIRIT } }] },
        ),
      ],
    },
  ],
  'นางฟ้าปืนใหญ่ คาน่อน (REVIVAL)': [
    {
      kind: 'burst',
      soul: true,
      on: 'afterLifeLost',
      steps: [when({ lifeAtMost: 3 }, [{ do: 'debuffAllOpponent', amount: 10000, filter: { types: SPIRITISH }, destroyAtZero: true }, { do: 'summonThisFree' }])],
    },
    { kind: 'destroyOppAtZero', levels: L23 },
  ],
  กระสุนปราณแสงคู่: [
    { kind: 'burst', soul: true, on: 'afterAllyDestroyedByOpponent', steps: [{ do: 'draw', count: 2 }, { do: 'payToUseFlash' }] },
    {
      kind: 'magic',
      timing: 'flash',
      noDispersion: true,
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'ทำลายเบรฟของสปิริตรวมร่างของคู่แข่ง 1 ใบ', if: { opponentHas: { hasBraves: true } }, steps: [{ do: 'destroyOpponentBrave' }] },
            { label: 'ทำลายเน็กซัสของคู่แข่ง 1 ใบ', if: { opponentHas: NEXUS }, steps: [{ do: 'destroyChosenOpponent', filter: NEXUS }] },
          ],
        },
      ],
    },
  ],
  'ผู้ปลุกกระตุ้นเพลิงระเบิด อิซานะ': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL2,
      steps: [when(paidSoul, [{ do: 'catalyze', color: 'red', then: [{ do: 'draw', count: 1 }] }])],
    },
    { kind: 'trigger', on: ['attack', 'block'], levels: [2], steps: [{ do: 'setBurstFromHand' }] },
  ],
  'ผู้ปลุกกระตุ้นแห่งสนธยา นาคากามิ': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL3,
      steps: [when(paidSoul, [{ do: 'catalyze', color: 'purple', then: [{ do: 'draw', count: 1 }] }])],
    },
    { kind: 'trigger', on: ['attack', 'block'], levels: L23, steps: [{ do: 'setBurstFromHand' }] },
  ],
  'ผู้ปลุกกระตุ้นเงาเขียว อาโอกิริ': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL3,
      steps: [when(paidSoul, [{ do: 'catalyze', color: 'green', then: [{ do: 'draw', count: 1 }] }])],
    },
    { kind: 'trigger', on: ['attack', 'block'], levels: L23, steps: [{ do: 'setBurstFromHand' }] },
  ],
  'ผู้ปลุกกระตุ้นเครื่องกล กินเรย์': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL2,
      steps: [when(paidSoul, [{ do: 'catalyze', color: 'white', then: [{ do: 'draw', count: 1 }] }])],
    },
    { kind: 'trigger', on: ['attack', 'block'], levels: [2], steps: [{ do: 'setBurstFromHand' }] },
  ],
  'ผู้ปลุกกระตุ้นใต้แสงจันทร์ มิโอะ': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL3,
      steps: [when(paidSoul, [{ do: 'catalyze', color: 'yellow', then: [{ do: 'draw', count: 1 }] }])],
    },
    { kind: 'trigger', on: ['attack', 'block'], levels: L23, steps: [{ do: 'setBurstFromHand' }] },
  ],
  'ผู้ปลุกกระตุ้นใต้สมุทร อุนาโตะ': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL3,
      steps: [when(paidSoul, [{ do: 'catalyze', color: 'blue', then: [{ do: 'draw', count: 1 }] }])],
    },
    { kind: 'trigger', on: ['attack', 'block'], levels: L23, steps: [{ do: 'setBurstFromHand' }] },
  ],
  กุมารหมัดวารี: [
    { kind: 'trigger', on: 'attack', levels: ALL3, steps: [{ do: 'mill', count: 'level' }] },
    { kind: 'staticBp', levels: ALL3, if: soulOnSelf, scope: { ownFamily: 'วิญญาณนักรบ' }, amount: 3000 },
  ],
  กวางควันม่วง: [
    { kind: 'trashCost', cost: 1 },
    { kind: 'trigger', on: 'summon', levels: ALL2, steps: [{ do: 'draw', count: 1, if: { summonedFromTrash: true } }] },
  ],
  สึจิกุโมะคิด: [
    {
      kind: 'trigger',
      on: 'allyDestroyed',
      levels: ALL2,
      ownTurnOnly: true,
      attackStepOnly: true,
      subject: { byOpponent: true, family: 'โยวไค', types: SPIRIT },
      steps: [{ do: 'debuffChosenOpponent', amount: 2000, filter: { types: SPIRIT } }, { do: 'draw', count: 1, if: soulOnSelf }],
    },
  ],
  'สมิงกลไก โครพาร์ด': [
    { kind: 'staticBp', levels: ALL2, if: soulOnSelf, scope: { ownFamily: 'สมิงจักรกล' }, amount: 3000 },
    { kind: 'trigger', on: 'allyWonBattle', levels: [2], oppTurnOnly: true, attackStepOnly: true, subject: { family: 'สมิงจักรกล', types: SPIRIT, spiritVictimsOnly: true }, steps: [{ do: 'opponentLifeToReserve', count: 1 }] },
  ],
  'มังกรฟ้าทมิฬ โฮคุชินดราก้อน': [
    {
      kind: 'trigger',
      on: 'attack',
      levels: ALL3,
      steps: [may('นำการ์ดที่มีเอฟเฟกต์เบิร์สในมือไปเซ็ท: สปิริตนี้ BP+3000', [{ do: 'setBurstFromHand', then: [{ do: 'buffSelf', amount: 3000, untilBattleEnd: true }] }], { handHas: { hasBurst: true } })],
    },
    { kind: 'trigger', on: 'attack', levels: L23, steps: [{ do: 'chooseBlockers', direct: true, filter: { types: SPIRITISH } }] },
  ],
  'ฟูมะ อาคาโอเบิร์ด': [
    { kind: 'trigger', on: 'summon', levels: ALL2, steps: [{ do: 'voidCore', to: 'self', count: 1 }] },
    { kind: 'trigger', on: 'allyBurstActivated', levels: [2], steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, family: 'วายุนินจา' } }] },
  ],
  'มังกรเซ็นโงคุ โซลดราก้อน-เมทสึ': [
    {
      kind: 'trigger',
      on: 'attack',
      levels: ALL3,
      steps: [
        {
          do: 'chooseOne',
          // ตีระบุไปแล้ว: Consecutive Blade ไม่เกิดผล ไม่ต้องถาม (กติกา 14)
          if: { all: [soulOnSelf, { not: { directAttack: true } }] },
          options: [{ label: 'ส่ง Soul Core ลงแทรช: คู่แข่งต้องป้องกัน 2 ตัว', steps: [{ do: 'soulToTrash' }, { do: 'consecutiveBlade' }] }, NO],
        },
      ],
    },
    { kind: 'trigger', on: 'attack', levels: L23, steps: [{ do: 'battleDestroyedCoresToVoid', bladeOnly: true }] },
  ],
  'ฤดูร้อน แตงโม และนักเล่นกล': [
    {
      kind: 'trigger',
      on: 'destroyedByOpponent',
      levels: ALL3,
      steps: [when({ not: soulOnSelf }, [{ do: 'returnFromTrash', filter: { types: ['magic'] } }]), when(soulOnSelf, [{ do: 'returnFromTrash', filter: { types: ['magic'] }, count: 2 }])],
    },
  ],
  'โชกุนนินจาเงา ชิโรฮากาเนะ': [
    {
      kind: 'burst',
      soul: true,
      on: 'afterAllyDestroyedByOpponent',
      alsoDepleted: true,
      steps: [
        { do: 'exhaustOpponent', count: 1, filter: { types: SPIRITISH } },
        when({ catalyzed: true }, [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, notInBattle: true } }]),
        { do: 'summonThisFree' },
      ],
    },
    { kind: 'trigger', on: 'attack', levels: [2], steps: [may('ส่ง Soul Core ลงแทรช: สปิริตนี้ฟื้นสภาพ', [{ do: 'soulToTrash' }, { do: 'unexhaustSelf' }], soulOnSelf)] },
  ],
  เทพราชาคลื่นขาว: [
    { kind: 'burst', soul: true, on: 'afterOpponentHandIncreased', steps: [when({ opponentHandAtLeast: 4 }, [{ do: 'opponentDiscardTo', keep: 3 }]), { do: 'summonThisFree' }] },
    { kind: 'trigger', on: 'attack', levels: L23, steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT }, costFrom: 'self' }] },
  ],


  // ---------------------------------------------------------------- โปรโม (การ์ดตกหล่น รอบ 3: P15 / PX15)
  'ฮาโลวีน ฟูริน': [{ kind: 'alsoMagic' }, { kind: 'magic', timing: 'flash', noDispersion: true, steps: [{ do: 'swapOpponentCores' }] }],
  'จินไรดราก้อน-ชิน': [{ kind: 'trigger', on: 'attack', levels: ALL3, steps: [{ do: 'draw', count: 1 }, when(soulOnSelf, [{ do: 'mustBlock' }])] }],
  'อสูรดาบเสือดาว กาคุ': [
    {
      kind: 'trigger',
      on: 'attack',
      levels: ALL2,
      steps: [
        may(
          'ทิ้งการ์ดสปิริต/อัลติเมทสีม่วงในมือ 1 ใบ: ทำลายสปิริตรูปแบบเสื่อมสภาพของคู่แข่ง 1 ตัว',
          [{ do: 'discard', count: 1, filter: { color: 'purple', types: ['spirit', 'ultimate'] } }, { do: 'destroyChosenOpponent', filter: { types: SPIRIT, state: 'exhausted' } }],
          { all: [{ handHas: { color: 'purple', types: ['spirit', 'ultimate'] } }, { opponentHas: { types: SPIRIT, state: 'exhausted' } }] },
        ),
      ],
    },
    { kind: 'trigger', on: 'destroyedByOpponent', levels: [2], spiritsOnly: false, steps: [{ do: 'returnFromTrash', filter: { color: 'purple', types: ['spirit', 'ultimate'] } }] },
  ],
  'มินีส์ งานกีฬาสี': [
    { kind: 'unlimitedCopies' },
    { kind: 'staticBp', levels: ALL3, scope: { own: { types: SPIRIT } }, amount: 1000, perAllies: { names: ['มินีส์ งานกีฬาสี'] } },
  ],
  เลดี้เคโจโร่: [{ kind: 'alsoMagic' }, { kind: 'magic', timing: 'flash', steps: [{ do: 'battleNoCompare' }] }],
  สปิริตซานต้า: [
    {
      kind: 'trigger',
      on: 'attack',
      levels: ALL3,
      steps: [may('ส่ง Soul Core ลงแทรช: ผู้เล่นแต่ละคนเปิดใบบนสุดเด็ค 1 ใบ (การ์ดสปิริตอัญเชิญไม่จ่ายคอสต์ได้)', [{ do: 'soulToTrash' }, { do: 'eachRevealSummon', filter: { types: ['spirit'] } }], soulOnSelf)],
    },
  ],
  'ผู้ปลุกกระตุ้น เมจิชิ': [
    {
      // ให้สปิริต [วายุนินจา] ของเรา: "Catalyze: เขียว เมื่อสปิริตนี้โจมตี: ส่งโซลคอร์บนสปิริตนี้ลงแทรช สั่งใช้โซลเบิร์สสีเขียวทันที"
      kind: 'trigger',
      on: 'allyAttack',
      levels: ALL2,
      subject: { family: 'วายุนินจา', soul: true },
      // "สามารถส่งโซลคอร์…เพื่อสั่งใช้โซลเบิร์ส" = ต้องทำได้ทั้งสองท่อน: สปิริตที่โจมตียังมีโซลคอร์ (เช่น ยังไม่ได้ส่งไปรีเสิร์ฟด้วยเอฟเฟกต์อื่นก่อน) + มีโซลเบิร์สสีเขียวเซ็ทอยู่
      // (ผู้เล่นรายงาน 86.8.13: คุวากะสเลเยอร์ส่งโซลคอร์ไปรีเสิร์ฟก่อน แล้ว Catalyze ยังสั่งใช้เบิร์สได้โดยไม่ต้องส่งโซลคอร์)
      steps: [may('ส่ง Soul Core ของสปิริตที่โจมตีลงแทรช: [Catalyze] สั่งใช้ Soul Burst สีเขียว', [{ do: 'soulToTrash', from: 'subject' }, { do: 'catalyze', color: 'green' }], { all: [{ subjectIs: { soul: true } }, { catalyzable: 'green' }] })],
    },
    { kind: 'trigger', on: 'attack', levels: [2], steps: [may('นำ Soul Core ในรีเสิร์ฟไปวางบนสปิริตของเรา', [{ do: 'moveAllySoul', fromId: 'reserve' }], { soulInReserve: true })] },
  ],
  ซิสเตอร์สซินโดรม: [
    {
      kind: 'magic',
      timing: 'flash',
      noDispersion: true,
      steps: [
        { do: 'debuffChosenOpponent', amount: 3000, filter: { types: SPIRITISH }, count: 2, destroyAtZero: true },
        when(paidSoul, [
          {
            do: 'chooseOne',
            options: [
              { label: 'ฟื้นสภาพสปิริตทีม ไชนี่ฮาร์ท ของเรา 1 ตัว', if: { allyHas: { types: SPIRIT, team: 'ไชนี่ฮาร์ท', state: 'exhausted' } }, steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, team: 'ไชนี่ฮาร์ท' } }] },
              { label: 'ฟื้นสภาพสปิริตทีม ทไวไลท์โกธิค ของเรา 1 ตัว', if: { allyHas: { types: SPIRIT, team: 'ทไวไลท์โกธิค', state: 'exhausted' } }, steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, team: 'ทไวไลท์โกธิค' } }] },
            ],
          },
        ]),
        song,
      ],
    },
  ],
  'เซ็นโงคุ ซีคเวิร์ม': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL3,
      steps: [
        may('เปิดการ์ดจากบนสุดเด็ค 6 ใบ (อัญเชิญสปิริตคอสต์ 8 [มังกรยุทธ์]/[มังกรดวงดาว] ได้ 1 ใบ)', [
          { do: 'revealSummon', count: 6, filter: { types: ['spirit'], families: ['มังกรยุทธ์', 'มังกรดวงดาว'], minCost: 8, maxCost: 8 }, max: 1, rest: 'bottom' },
        ]),
      ],
    },
    { kind: 'trigger', on: 'allyAttack', levels: L23, subject: { families: ['มังกรยุทธ์', 'มังกรดวงดาว'], types: SPIRIT }, steps: [{ do: 'mustBlock' }] },
  ],
  'นักรบคลื่น โดรุตสึกุ': [
    { kind: 'burst', soul: true, on: 'afterLifeLost', steps: [{ do: 'destroyOpponentBrave' }, { do: 'summonThisFree' }] },
    { kind: 'trigger', on: 'attack', levels: L23, steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxCost: 4 } }] },
  ],
  'จักรพรรดิเขี้ยวปลอม เกลเบโรด': [
    {
      kind: 'trigger',
      on: 'attack',
      granted: true,
      oncePerTurn: true,
      levels: [],
      steps: [may('ส่งคอร์ไลฟ์ของเรา 1 เม็ดลงแทรช: สปิริตนี้ฟื้นสภาพ (เบิร์สของเราเปิดไม่ได้)', [{ do: 'ownLifeToVoid', count: 1, to: 'trash', noBurst: true }, { do: 'unexhaustSelf' }])],
    },
  ],
  'จักรพรรดิเซ็นโงคุ อเล็กซานเดอร์': [
    assault(ALL3, 4),
    {
      kind: 'trigger',
      on: 'allyAssaultNexus',
      levels: L23,
      ownTurnOnly: true,
      attackStepOnly: true,
      subject: { nexusSoul: true },
      steps: [{ do: 'blockTax', reserveToTrash: 3 }],
    },
  ],
  'เทพหอกเซ็นโงคุ คูเกล-ฮอร์น': [
    [
      { kind: 'effectImmune', levels: ALL3, scope: 'self', types: ['spirit', 'ultimate', 'brave'] },
      { kind: 'effectImmune', levels: ALL3, scope: { own: { types: SPIRIT, soul: true } }, types: ['spirit', 'ultimate', 'brave'] },
    ],
    {
      kind: 'trigger',
      on: 'oppMagicUse',
      levels: L23,
      oppTurnOnly: true,
      steps: [may('ส่ง Soul Core บนสปิริตของเราลงแทรช: เอฟเฟกต์ของเมจิคนั้นไร้ผล', [{ do: 'ownSoulToTrash', fieldOnly: true }, { do: 'negateSubjectMagic' }], { anyAllySoul: true })],
    },
  ],
  'นินจาปูยักษ์ แคนซาร์ด': [
    [
      { kind: 'trigger', on: 'attack', levels: ALL2, ownTurnOnly: true, steps: [{ do: 'pairBlock' }] },
      { kind: 'trigger', on: 'allyAttack', levels: ALL2, ownTurnOnly: true, subject: { soul: true, other: true, types: SPIRIT }, steps: [{ do: 'pairBlock', attacker: 'subject' }] },
    ],
    { kind: 'trigger', on: 'attack', levels: [2], steps: [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }] },
  ],
  'ขุนพลมารเซ็นโงคุ เดสโทรด': [
    { kind: 'trigger', on: 'attack', levels: ALL3, steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, minLevel: 2, maxLevel: 2 } }] },
    {
      kind: 'trigger',
      on: 'allyAttack',
      levels: L23,
      ownTurnOnly: true,
      subject: { soul: true },
      steps: [
        may(
          'ส่งคอร์ของสปิริต/อัลติเมทของคู่แข่ง 1 ตัว 2 เม็ดลงแทรช: นำคอร์วอยด์ 2 เม็ดวางรีเสิร์ฟเรา',
          [{ do: 'removeOpponentCores', count: 2, oneTarget: true, to: 'trash', filter: { types: SPIRITISH } }, { do: 'voidCore', to: 'reserve', count: 2 }],
          { opponentHas: { types: SPIRITISH, minCores: 2 } },
        ),
      ],
    },
  ],
  'นางกำนัล มิคาฟาร์': [
    { kind: 'magicSoulPay', levels: ALL3 },
    { kind: 'trigger', on: 'allyExhausted', levels: L23, attackStepOnly: true, subject: { nameIncludes: ['เซ็นโงคุฮิเมะ'], types: SPIRIT }, steps: [{ do: 'draw', count: 1 }] },
  ],
  // ชื่อทางการ 戦国超龍 磁威駆武流無・乃刃 = คันจิ อ่านว่า ซีควูม-โนวา แต่ไม่นับเป็นการ์ดที่มี "ซีคเวิร์ม" ในชื่อ (กติกาทางการ)
  // → ใช้ชื่อการ์ดไทยทางการ "ซีค-วูม-โน-ว่า" (มีขีดคั่น) ตัวกรอง nameIncludes 'ซีคเวิร์ม' จะไม่จับใบนี้ (ผู้เล่นแนะนำ 86.7.5)
  'สุดยอดมังกรเซ็นโงคุ ซีค-วูม-โน-ว่า': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL3,
      steps: [
        {
          do: 'chooseOne',
          options: [
            {
              label: 'ส่งคอร์ทั้งหมดของสปิริต "ซีคเวิร์ม" ของเรา 1 ตัวลงแทรช: ไลฟ์เป็น 5',
              if: { allyHas: { types: SPIRIT, nameIncludes: ['ซีคเวิร์ม'], notSelf: true } },
              steps: [{ do: 'chosenAllyCoresToTrash', filter: { types: SPIRIT, nameIncludes: ['ซีคเวิร์ม'], notSelf: true }, then: [{ do: 'lifeUpTo', max: 5 }] }],
            },
            {
              label: 'ส่งคอร์ทั้งหมดของสปิริต [ผู้เป็นนาย] ของเรา 1 ตัวลงแทรช: ไลฟ์เป็น 5',
              if: { allyHas: { types: SPIRIT, family: 'ผู้เป็นนาย', notSelf: true } },
              steps: [{ do: 'chosenAllyCoresToTrash', filter: { types: SPIRIT, family: 'ผู้เป็นนาย', notSelf: true }, then: [{ do: 'lifeUpTo', max: 5 }] }],
            },
            NO,
          ],
        },
      ],
    },
    { kind: 'trigger', on: 'attack', levels: L23, steps: [{ do: 'opponentTotalBp', maxTotal: 10000, action: 'destroy' }, { do: 'mustBlock' }] },
  ],
  'ราชามังกรสิงห์ ลีออน-ฮาวล์': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL3,
      steps: [
        { do: 'destroyAllBoth', filter: { types: SPIRIT, maxBp: 8000, notSelf: true } },
        { do: 'draw', count: 1, per: { destroyedByThisAll: true } },
        when(paidSoul, [{ do: 'destroyChosenOpponent', filter: { types: SPIRITISH, maxBp: 30000 } }, { do: 'draw', count: 1 }]),
      ],
    },
    { kind: 'trigger', on: 'attack', levels: L23, steps: [{ do: 'buffSelf', amount: 10000, untilBattleEnd: true }] },
  ],
  '[นางรำเซ็นโงคุ] ฟงนีน่า': [
    { kind: 'trigger', on: 'allyAttack', levels: ALL3, ownTurnOnly: true, subject: { family: 'ดีว่า' }, steps: [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }] },
    { kind: 'trigger', on: 'allyAttackHitLife', levels: L23, ownTurnOnly: true, subject: { family: 'ดีว่า' }, steps: [{ do: 'opponentLifeToReserve', count: 1, to: 'trash' }] },
  ],

  'มังกรเซ็นโงคุ โซลดราก้อน-คัตสึ': [
    {
      kind: 'trigger',
      on: 'attack',
      levels: ALL3,
      steps: [
        {
          do: 'chooseOne',
          // ตีระบุไปแล้ว: Consecutive Blade ไม่เกิดผล ไม่ต้องถาม (กติกา 14)
          if: { all: [soulOnSelf, { not: { directAttack: true } }] },
          options: [{ label: 'ส่ง Soul Core ลงแทรช: คู่แข่งต้องป้องกัน 2 ตัว', steps: [{ do: 'soulToTrash' }, { do: 'consecutiveBlade' }] }, NO],
        },
      ],
    },
    { kind: 'trigger', on: 'attack', levels: ALL3, steps: [{ do: 'buffSelf', amount: 3000, untilBattleEnd: true }] },
    { kind: 'trigger', on: 'attack', levels: L23, steps: [{ do: 'draw', count: 1 }] },
  ],
  'อันทาร์ค ใบหน้าที่แท้จริง': [
    { kind: 'staticBp', levels: [3, 4, 5, 6], scope: { ownFamily: 'นักวิจัย' }, amount: 5000 },
    {
      kind: 'trigger',
      on: 'attack',
      levels: [4, 5, 6],
      steps: [
        {
          do: 'chooseOne',
          if: soulOnSelf,
          options: [
            {
              label: 'Soul Drive: นำโซลคอร์ออกจากเกม เพื่อเปิดการ์ด 20 ใบ อัญเชิญสปิริต [นักวิจัย] ไม่จ่ายคอสต์ได้ตามต้องการ',
              steps: [{ do: 'soulToVoid' }, { do: 'revealSummon', count: 20, filter: { types: ['spirit'], family: 'นักวิจัย' }, max: null, rest: 'trash' }],
            },
            NO,
          ],
        },
      ],
    },
  ],
  'เซ็นริวคาคุ-คาเงโทระ': [
    { kind: 'effectImmune', levels: [3, 4, 5], scope: 'self', colors: ['red', 'purple', 'white', 'blue'], types: ULTRA },
    {
      kind: 'trigger',
      on: 'attack',
      levels: [4, 5],
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'นำสปิริต/อัลติเมทคอสต์ไม่เกิน 5 ของคู่แข่ง 1 ตัวกลับขึ้นมือ', steps: [{ do: 'bounceOpponent', filter: { types: SPIRITISH, maxCost: 5 } }] },
            {
              label: 'Soul Drive: นำโซลคอร์ออกจากเกม เพื่อนำสปิริต/อัลติเมทคอสต์ไม่เกิน 5 ของคู่แข่งกลับขึ้นมือ และอัลติเมทนี้ไม่ถูกป้องกัน',
              if: soulOnSelf,
              steps: [{ do: 'soulToVoid' }, { do: 'bounceOpponent', filter: { types: SPIRITISH, maxCost: 5 } }, { do: 'battleUnblockable' }],
            },
          ],
        },
      ],
    },
  ],

};

/**
 * สคริปต์เอฟเฟกต์ของชุด SD36 (Starter Deck เทพผู้ชั่วร้าย · อัลติเมทสีแดง/เขียว · ยุค 十二神皇 2016 · การ์ด "ชุด: SD36" ใน assets/files/cards/SD36/)
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i, null = ยังไม่รองรับใน engine
 *
 * 《เงื่อนไขอัญเชิญ》 ไม่นับเป็นบรรทัดเอฟเฟกต์ (ข้อมูลการ์ด summonCondition)
 * Soul Drive = ตัวเลือกใน chooseOne ที่ขึ้นต้นด้วย soulToVoid (soulDriveOf ใน effects.ts ใช้ให้บรัม-ซันด์สั่งให้ทำงานได้)
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';

const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const SPIRITISH: CardFilter['types'] = ['spirit', 'ultimate', 'brave'];
const ULT: CardFilter['types'] = ['ultimate'];
const U34 = [3, 4];
const U345 = [3, 4, 5];
const NO = { label: 'ไม่ใช้', steps: [] as Step[] };
const soulOnSelf: Condition = { soulOnSelf: true };
const RED_GREEN: CardFilter['anyOf'] = [{ color: 'red' }, { color: 'green' }];

const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', ...(cond ? { if: cond } : {}), options: [{ label, steps }, NO] });
const draw = (count = 1): Step => ({ do: 'draw', count });
/** Soul Drive: "สามารถนำ (โซลคอร์) บนอัลติเมทนี้ออกจากเกม, เพื่อ…" */
const soulDrive = (label: string, steps: Step[]): Step => ({
  do: 'chooseOne',
  if: soulOnSelf,
  options: [{ label: `Soul Drive: นำ (โซลคอร์) ออกจากเกม ${label}`, steps: [{ do: 'soulToVoid' }, ...steps] }, NO],
});

export const SD36_SCRIPTS: Record<string, CardScript> = {
  // SD36-X01
  'จักรพรรดิมังกรมาร อีวิลฟรีด': [
    { kind: 'trigger', on: 'summon', levels: U345, steps: [{ do: 'uTrigger', then: [{ do: 'trashCoresToSelf' }] }] },
    {
      kind: 'trigger',
      on: 'attack',
      levels: [4, 5],
      steps: [
        may('ทำลายสปิริต BP ไม่เกิน BP ของอัลติเมทนี้ของคู่แข่ง 1 ตัว: เราจั่วการ์ด 1 ใบ', [
          { do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxBpSelf: true } },
          { do: 'ifDestroyed', filter: { opponent: true }, steps: [draw()] },
        ], { opponentHas: { types: SPIRIT } }),
      ],
    },
  ],
  // SD36-X02 Lv5 "หลังจากเอฟเฟกต์ Soul Drive ของอัลติเมทนี้ทำงาน" = ต่อท้าย Soul Drive ของบรรทัด 2 (เกมละ 1 ครั้ง · เลือกได้ทุกตัวรวมตัวนี้)
  'สี่ขุนมารแห่งเพลิงนรก บรัม-ซันด์': [
    {
      kind: 'trigger',
      on: 'attack',
      levels: U345,
      steps: [
        soulDrive('เพื่อทำลายสปิริตของคู่แข่งทั้งหมด + คู่แข่งอัญเชิญการ์ดสปิริตไม่ได้จนถึงสตาร์ทสเต็ปของเราครั้งถัดไป', [
          { do: 'destroyAllOpponent', filter: { types: SPIRIT } },
          { do: 'summonBanThisTurn', maxCost: 99, types: ['spirit'], untilOwnStart: true },
          {
            do: 'when',
            if: { all: [{ selfLevelAtLeast: 5 }, { ownAttackStep: true }, { oncePerGameFree: 'sd36-bram' }] },
            steps: [{ do: 'markOncePerGame', key: 'sd36-bram' }, { do: 'soulDriveOthers', excludeNames: [], any: true }],
          },
        ]),
      ],
    },
    // บรรทัด Lv5 อยู่ในขั้นตอนของบรรทัด 2 (ทำงานต่อจาก Soul Drive)
    { kind: 'textOnly', levels: [5] },
  ],
  // SD36-X03
  'เคานต์เปลือกแข็ง เมทาริเฟล': [
    {
      kind: 'burst',
      soul: true,
      on: 'afterOpponentHandIncreased',
      steps: [{ do: 'opponentTotalBp', maxTotal: 20000, action: 'destroy' }, { do: 'summonThisFree' }],
    },
    {
      kind: 'trigger',
      on: 'attack',
      levels: [4, 5],
      steps: [{ do: 'uTrigger', then: [{ do: 'exhaustOpponent', count: 2, filter: { types: SPIRITISH }, lockRefresh: true, designateAny: true }] }],
    },
  ],
  // SD36-C001
  บาร์กอยล์: [
    {
      kind: 'trigger',
      on: 'summon',
      levels: U34,
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'ทำลายสปิริต BP ไม่เกิน 5000 ของคู่แข่ง 1 ตัว', if: { opponentHas: { types: SPIRIT, maxBp: 5000 } }, steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxBp: 5000 } }] },
            { label: 'วางคอร์จากวอยด์ 1 เม็ดบนอัลติเมทนี้', steps: [{ do: 'voidCore', to: 'self', count: 1 }] },
          ],
        },
      ],
    },
  ],
  // SD36-C002
  บีทเทิลกอน: [
    { kind: 'selfAsSpiritForSummon', levels: U34 },
    [
      { kind: 'extraSymbol', levels: [4], if: { ownMainStep: true }, color: 'red', count: 1 },
      { kind: 'extraSymbol', levels: [4], if: { ownMainStep: true }, color: 'green', count: 1 },
    ],
  ],
  // SD36-C003
  'อัศวินมืด ดัสก์ดราก้อน': [
    {
      kind: 'trigger',
      on: 'attack',
      levels: U345,
      steps: [may('เลือกระบุสปิริต/อัลติเมทของคู่แข่ง 1 ตัวที่จะโจมตี', [{ do: 'chooseBlockers', direct: true, filter: { types: SPIRITISH } }], { opponentHas: { types: SPIRITISH } })],
    },
    { kind: 'trigger', on: ['attack', 'block'], levels: U345, steps: [soulDrive('เพื่อฟื้นสภาพอัลติเมทของเราทั้งหมด', [{ do: 'refreshAllAllies', filter: { types: ULT } }])] },
    { kind: 'blockOpponentBurst', levels: [4, 5], if: { battleAttacker: { types: ULT, anyOf: RED_GREEN } } },
  ],
  // SD36-C004
  'นักบวชเทพผู้ชั่วร้าย คริเก็ตส์': [
    { kind: 'trigger', on: 'attack', levels: U34, steps: [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }] },
    { kind: 'summonTriggersOnAttack', levels: [4], filter: { types: SPIRIT, anyOf: RED_GREEN } },
  ],
  // SD36-C005
  อาณาเขตเทพผู้ชั่วร้าย: [
    [
      { kind: 'colorAlso', levels: [1, 2], color: 'green' },
      { kind: 'symbolAlsoColor', levels: [1, 2], color: 'green' },
    ],
    { kind: 'exhaustIgnoreSummonCondition', levels: [2] },
  ],
  // SD36-C006
  อีวิลดรอว์: [
    { kind: 'magic', timing: 'main', steps: [draw(2), { do: 'when', if: { paidWithSoul: true }, steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxBp: 4000 } }] }] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 2000, filter: { types: SPIRITISH } }] },
  ],
};

/**
 * สคริปต์เอฟเฟกต์ของชุด SD33 (Starter Deck สิบสองจักรพรรดิเทพแห่งปีมะเมีย เอ็กซ์ซี้ด · ยุค 十二神皇 2016 · การ์ด "ชุด: SD33" ใน assets/files/cards/SD33/)
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i, null = ยังไม่รองรับใน engine
 *
 * Seal / ระหว่าง Seal = กติกา 16 (docs/rules/16-seal.md): step `seal` · เงื่อนไข `sealed`
 * Run The Distance = ตีระบุ (chooseBlockers.direct) + จบการต่อสู้ที่ถูกป้องกันโดยตัวที่เลือก = คอร์ไลฟ์คู่แข่งลงรีเสิร์ฟ ต่อเจ็มของตัวที่โจมตี
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';

/** สปิริต (Brave ที่อยู่เดี่ยวนับเป็นสปิริต) */
const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const SPIRITISH: CardFilter['types'] = ['spirit', 'ultimate', 'brave'];
const NEXUS: CardFilter = { types: ['nexus'] };
const EMPEROR = 'จักรพรรดิเทพ';
const CROWN = 'สิบมงกุฎ';
const BEAST = 'เจ้าสมิง';
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const ALL4 = [1, 2, 3, 4];
const NO = { label: 'ไม่ใช้', steps: [] as Step[] };
const soulOnSelf: Condition = { soulOnSelf: true };
const sealed: Condition = { sealed: true };

const when = (cond: Condition, steps: Step[], elseSteps?: Step[]): Step => ({ do: 'when', if: cond, steps, ...(elseSteps ? { else: elseSteps } : {}) });
const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', ...(cond ? { if: cond } : {}), options: [{ label, steps }, NO] });
const destroy = (filter: CardFilter): Step => ({ do: 'destroyChosenOpponent', filter });
const draw = (count = 1): Step => ({ do: 'draw', count });
const onAttack = (levels: number[], steps: Step[]) => ({ kind: 'trigger' as const, on: 'attack' as const, levels, steps });
/** เมื่อจบการต่อสู้ที่ถูกป้องกัน: ส่งคอร์ไลฟ์คู่แข่งลงรีเสิร์ฟ (ต่อเจ็มของตัวที่โจมตี = Run The Distance) */
const lifeWhenBlockedAtEnd = (cond: Condition, perAttackerSymbol: boolean): Step => ({
  do: 'atBattleEnd',
  // ผู้โจมตีออกจากสนามก่อนจบการต่อสู้ = ไม่ลดไลฟ์ (Battle Spirits Club Thailand: ข้อควรทราบ 2) · ตัวที่ป้องกันออกจากสนามหลังป้องกัน = ยังลด (ข้อ 3)
  steps: [when({ all: [cond, { attackerOnField: true }] }, [{ do: 'opponentLifeToReserve', count: 1, ...(perAttackerSymbol ? { per: { subjectSymbols: true } } : {}) }])],
});

export const SD33_SCRIPTS: Record<string, CardScript> = {
  // SD33-C001
  โคเลออน: [{ kind: 'handCostDelta', levels: ALL3, filter: { types: SPIRIT, family: EMPEROR }, delta: -1, ownMainStepOnly: true }],
  // SD33-C002
  บีบัน: [onAttack(ALL2, [when(soulOnSelf, [draw()])])],
  // SD33-C003 "ถ้ามี (โซลคอร์) วางอยู่, จั่ว 1 ใบแทน" = แทนการทำลาย
  'จินจู จากัวร์เอดจ์': [onAttack(ALL3, [when(soulOnSelf, [draw()], [destroy({ types: SPIRIT, maxBp: 3000 })])])],
  // SD33-C005
  'โคจู ไซโอ': [
    { kind: 'staticBp', levels: ALL3, if: soulOnSelf, scope: { own: { types: SPIRIT, family: BEAST } }, amount: 5000 },
    { kind: 'staticBp', levels: ALL3, if: sealed, scope: { own: { types: SPIRIT, family: BEAST } }, amount: 10000, noStack: true },
  ],
  // SD33-C006
  'สัตว์ทำลายล้าง เซเบอร์กาย': [onAttack(ALL3, [destroy({ types: SPIRIT, maxBp: 4000 })])],
  // SD33-C007
  'แขนเหล็ก เมาน์เทน': [
    { kind: 'trigger', on: 'summon', levels: ALL2, steps: [{ do: 'destroyAllOpponent', filter: { types: SPIRIT, maxBp: 5000 } }] },
    { kind: 'extraSymbol', levels: [2], if: sealed, color: 'red', count: 1, allies: { types: SPIRIT, family: CROWN } },
  ],
  // SD33-C008
  'วิ่งเต็มกำลัง แดชรันเนอร์': [onAttack(ALL3, [{ do: 'mustBlock' }, lifeWhenBlockedAtEnd({ battleBlocker: {} }, false)])],
  // SD33-M009
  'ราชาเฮจู เบลโซมะ': [
    { kind: 'burst', on: 'afterLifeLost', steps: [when({ lifeAtMost: 3 }, [{ do: 'summonThisFree' }])] },
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [{ do: 'destroyAllOpponent', filter: { types: SPIRIT, maxBp: 10000 } }] },
    onAttack(
      [2, 3],
      [
        may('อัญเชิญไม่จ่ายคอสต์การ์ดสปิริตสีแดงเผ่า [จักรพรรดิเทพ]/[สิบมงกุฎ] ในมือ 1 ใบ', [{ do: 'summonFromHandFree', filter: { types: SPIRIT, color: 'red', families: [EMPEROR, CROWN] } }], {
          handHas: { types: SPIRIT, color: 'red', families: [EMPEROR, CROWN] },
        }),
      ],
    ),
  ],
  // SD33-C010 คอสต์ดั้งเดิมตั้งแต่ 8 (คอสต์บนการ์ด)
  ศาลเจ้าสิบสองจักรพรรดิเทพ: [
    { kind: 'handCostDelta', levels: ALL2, filter: { types: SPIRIT, minCost: 8 }, delta: -1, ownMainStepOnly: true },
    { kind: 'trigger', on: 'lifeLost', levels: [2], oppTurnOnly: true, attackStepOnly: true, steps: [destroy({ types: SPIRIT, maxBp: 7000 })] },
  ],
  // SD33-C011
  หุบเขารอยเล็บราชาสัตว์: [
    { kind: 'drawStep', levels: ALL2, extraDraw: [{ amount: 1 }], after: [{ do: 'discard', count: 1 }] },
    {
      kind: 'trigger',
      on: 'allyDepletedByOpponent',
      subject: { byOpponent: true, types: SPIRIT },
      levels: [2],
      oppTurnOnly: true,
      attackStepOnly: true,
      steps: [may('อัญเชิญไม่จ่ายคอสต์การ์ดสปิริตเผ่า [เจ้าสมิง] ในมือ 1 ใบ', [{ do: 'summonFromHandFree', filter: { types: SPIRIT, family: BEAST } }], { handHas: { types: SPIRIT, family: BEAST } })],
    },
  ],
  // SD33-C012
  โบรเคนแบช: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'ทำลายเน็กซัสของคู่แข่ง 1 ใบ', if: { opponentHas: NEXUS }, steps: [destroy(NEXUS)] },
            { label: 'ทำลายสปิริตที่รวมร่างอยู่ BP ไม่เกิน 9000 ของคู่แข่ง 1 ตัว', if: { opponentHas: { types: SPIRIT, hasBraves: true, maxBp: 9000 } }, steps: [destroy({ types: SPIRIT, hasBraves: true, maxBp: 9000 })] },
          ],
        },
      ],
    },
  ],
  // SD33-R013
  เอ็มเพอเรอร์เฟลม: [{ kind: 'magic', timing: 'flash', steps: [when(sealed, [destroy({ types: SPIRITISH, maxBp: 15000 })], [destroy({ types: SPIRITISH, maxBp: 5000 })])] }],
  // SD33-C014
  ไดนาเบิร์สต์: [
    { kind: 'burst', on: 'afterLifeLost', steps: [destroy({ types: SPIRITISH, maxBp: 10000 }), { do: 'payToUseFlash', main: true }] },
    { kind: 'magic', timing: 'main', steps: [draw(2)] },
  ],
  // SD33-X01
  'สิบสองจักรพรรดิเทพแห่งปีมะเมีย เอ็กซ์ซี้ด': [
    onAttack(ALL4, [may('Seal: นำ (โซลคอร์) ของสปิริตนี้ไปวางที่ไลฟ์', [{ do: 'seal', from: 'self' }], soulOnSelf)]),
    // ระหว่าง Seal: สปิริตเผ่า [จักรพรรดิเทพ]/[สิบมงกุฎ] ของเรา (รวมตัวนี้) ได้รับ Run The Distance
    {
      kind: 'trigger',
      on: 'allyAttack',
      subject: { types: SPIRIT, families: [EMPEROR, CROWN] },
      levels: ALL4,
      if: sealed,
      // ผลตอนจบการต่อสู้อยู่ในตัวเลือกระบุ (ไม่ระบุ = ไม่มีอะไรเกิดตอนจบ) · ตอนจบการต่อสู้ต้องยังได้รับ Run The Distance อยู่:
      // เอ็กซ์ซี้ด (ผู้ให้) ยังอยู่บนสนามและยังอยู่ระหว่าง Seal (ผู้เล่นรายงาน 86.8.5: เอ็กซ์ซี้ดถูกเด้งขึ้นมือแล้วผู้โจมตียังส่งไลฟ์)
      steps: [
        may(
          'Run The Distance: เลือกระบุสปิริต/อัลติเมทของคู่แข่ง 1 ตัวที่จะโจมตี',
          [{ do: 'chooseBlockers', direct: true, filter: { types: SPIRITISH } }, lifeWhenBlockedAtEnd({ all: [{ blockedByDesignated: true }, { selfOnField: true }, sealed] }, true)],
          { opponentHas: { types: SPIRITISH } },
        ),
      ],
    },
    onAttack([2, 3, 4], [may('ทำลายสปิริต BP ไม่เกิน 15000 ของคู่แข่ง 1 ตัว', [destroy({ types: SPIRIT, maxBp: 15000 })], { opponentHas: { types: SPIRIT, maxBp: 15000 } })]),
  ],
};

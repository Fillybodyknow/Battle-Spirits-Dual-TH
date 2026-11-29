/**
 * สคริปต์เอฟเฟกต์ของชุด SD19 (Starter Deck อัลติเมท ซีคฟรีด · การ์ด "ชุด: SD19" ใน assets/files/cards/SD19/)
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i, null = ยังไม่รองรับใน engine
 *
 * U Trigger ของอัลติเมทแดงยุคนี้ = redRageTrigger (เหมือน bs14-scripts): ฮิต = คู่แข่งต้องป้องกันด้วยสปิริตถ้าทำได้ · ถูกสปิริตป้องกัน = ไลฟ์คู่แข่ง 1 เม็ดไปรีเสิร์ฟ
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';

/** สปิริต (Brave ที่อยู่เดี่ยวนับเป็นสปิริต) */
const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const SPIRITISH: CardFilter['types'] = ['spirit', 'ultimate', 'brave'];
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const L23 = [2, 3];
const U34 = [3, 4];
const U345 = [3, 4, 5];
const U45 = [4, 5];
const NO = { label: 'ไม่ใช้', steps: [] as Step[] };
const NEXUS: CardFilter = { types: ['nexus'] };

/** มีอัลติเมทของเราอยู่บนสนาม */
const ownUltimate: Condition = { alliesMatchAtLeast: { filter: { types: ['ultimate'] }, count: 1 } };
const when = (cond: Condition, steps: Step[], elseSteps?: Step[]): Step => ({ do: 'when', if: cond, steps, ...(elseSteps ? { else: elseSteps } : {}) });
const destroy = (filter: CardFilter): Step => ({ do: 'destroyChosenOpponent', filter });
const draw = (count = 1): Step => ({ do: 'draw', count });
/** U Trigger เมื่ออัลติเมทนี้โจมตี */
const uTrigger = (levels: number[], then: Step[]) => ({ kind: 'trigger' as const, on: 'attack' as const, levels, steps: [{ do: 'uTrigger' as const, then }] });
const redRageTrigger = (levels: number[]) => uTrigger(levels, [{ do: 'mustBlock', spiritsOnly: true }, { do: 'battleLifeIfBlocked', amount: 1, blocker: { types: SPIRIT } }]);

export const SD19_SCRIPTS: Record<string, CardScript> = {
  // ---------------- สปิริต
  มุเก็นดรา: [
    [
      { kind: 'colorAlso', levels: ALL3, color: 'white' },
      { kind: 'symbolAlsoColor', levels: ALL3, color: 'white' },
    ],
  ],
  'รุคกี้ ริวแมน': [{ kind: 'trigger', on: 'attack', levels: L23, steps: [draw()] }],
  'บัซ ริวแมน': [{ kind: 'trigger', on: 'destroyed', levels: ALL2, steps: [destroy({ types: SPIRIT, maxBp: 4000 })] }],
  เอดจ์วูล์ฟ: [
    {
      kind: 'trigger',
      on: 'attack',
      levels: ALL3,
      steps: [{ do: 'buffSelf', amount: 3000, untilBattleEnd: true }, when(ownUltimate, [{ do: 'buffSelf', amount: 3000, untilBattleEnd: true }])],
    },
  ],
  ดรากอไนท์: [
    { kind: 'trigger', on: 'summon', levels: ALL2, steps: [when(ownUltimate, [destroy(NEXUS)])] },
    { kind: 'trigger', on: 'attack', levels: ALL2, steps: [draw()] },
  ],
  ไอเซนดราก้อน: [{ kind: 'trigger', on: ['attack', 'block'], levels: ALL3, steps: [destroy({ types: SPIRIT, maxBp: 3000 }), when(ownUltimate, [draw()])] }],

  // ---------------- อัลติเมท
  'อัลติเมท โกราดอน': [redRageTrigger(U45)],
  'ดรากุโนะ ทหารสุดยอด': [redRageTrigger(U34)],
  'อัลติเมท มา-กู': [{ kind: 'trigger', on: 'summon', levels: U34, steps: [destroy({ types: SPIRIT, maxBp: 6000 })] }, redRageTrigger([4])],
  'อัลติเมท ซีคฟรีด': [
    redRageTrigger(U345),
    // Flash True-Evolution: ระหว่างการโจมตีของอัลติเมทนี้ (ใช้ได้ทุกช่วงแฟลชของการต่อสู้นี้) · BP+3000 ไม่บอกระยะเวลา = จนจบการต่อสู้
    {
      kind: 'activated',
      levels: U45,
      timing: 'attackFlash',
      label: 'True-Evolution: นำคอร์บนสปิริตของเรา 1 เม็ดมาวางบนอัลติเมทนี้ เพื่อให้ BP+3000',
      if: { all: [{ selfAttacking: true }, { alliesMatchAtLeast: { filter: { types: SPIRIT, minCores: 1 }, count: 1 } }] },
      steps: [{ do: 'allyCoreToSelf', count: 1 }, { do: 'buffSelf', amount: 3000, untilBattleEnd: true }],
    },
  ],

  // ---------------- เน็กซัส
  หมู่บ้านของนักล่า: [
    { kind: 'staticBp', levels: ALL2, if: { ownAttackStep: true }, scope: { own: { types: SPIRITISH, color: 'red' } }, amount: 2000 },
    {
      kind: 'trigger',
      on: 'lifeLost',
      oppTurnOnly: true,
      attackStepOnly: true,
      levels: [2],
      steps: [when(ownUltimate, [destroy({ types: SPIRIT, maxBp: 5000 })], [destroy({ types: SPIRIT, maxBp: 4000 })])],
    },
  ],
  ท้องฟ้ารุ่งอรุณสีชาด: [
    { kind: 'trigger', on: 'allyAttack', subject: { card: { types: ['ultimate'] }, firstAttackOfTurn: true }, levels: ALL2, steps: [draw()] },
    { kind: 'trigger', on: 'oppSpiritDestroyed', subject: { card: { types: SPIRIT }, byBattle: true }, ownTurnOnly: true, attackStepOnly: true, levels: [2], steps: [destroy(NEXUS)] },
  ],

  // ---------------- เมจิค
  'นีโอ ดับเบิ้ลดรอว์': [
    { kind: 'magic', timing: 'main', steps: [draw(2), when(ownUltimate, [draw()])] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 1000, filter: { types: SPIRITISH } } as Step] },
  ],
  เบลซซิ่งเบิร์ส: [
    { kind: 'burst', on: 'afterLifeLost', steps: [destroy({ types: SPIRIT, maxBp: 5000 }), { do: 'payToUseFlash' }] },
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        {
          do: 'chooseOne',
          if: { alliesMatchAtLeast: { filter: { types: SPIRIT, color: 'red' }, count: 1 } },
          options: [
            {
              label: 'ทำลายสปิริตสีแดงของเรา 1 ตัว: ในเทิร์นนี้ การโจมตีของสปิริตคู่แข่งทำให้ไลฟ์เราลดลงได้ครั้งละ 1',
              steps: [{ do: 'destroyOwn', filter: { types: SPIRIT, color: 'red' }, then: [{ do: 'lifePerAttackCapThisTurn' }] }],
            },
            NO,
          ],
        },
      ],
    },
  ],
  เฟลมสปาร์ค: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        { do: 'opponentTotalBp', maxTotal: 5000, action: 'destroy', filter: { types: SPIRIT } },
        { do: 'ifDestroyed', filter: { opponent: true }, steps: [{ do: 'returnFromTrash', filter: { types: ['spirit'] } }] },
      ],
    },
  ],
  'นีโอ เฟลมเทมเพส': [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'ทำลายสปิริต BP ไม่เกิน 8000 ของคู่แข่ง 1 ตัว', if: { opponentHas: { types: SPIRIT, maxBp: 8000 } }, steps: [destroy({ types: SPIRIT, maxBp: 8000 })] },
            { label: 'ทำลายสปิริต BP ไม่เกิน 4000 ทั้งหมด (ทั้งสองฝ่าย)', steps: [{ do: 'destroyAllBoth', filter: { types: SPIRIT, maxBp: 4000 } }] },
          ],
        },
      ],
    },
  ],
};

/**
 * สคริปต์เอฟเฟกต์ของชุด SD22 (Starter Deck อัลติเมท คิงทอรัส · การ์ด "ชุด: SD22" ใน assets/files/cards/SD22/)
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i, null = ยังไม่รองรับใน engine
 *
 * Quick (神速) = ability quick · "ที่มี Quick" = ตัวกรอง textIncludes Quick
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';

/** สปิริต (Brave ที่อยู่เดี่ยวนับเป็นสปิริต) */
const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const SPIRITISH: CardFilter['types'] = ['spirit', 'ultimate', 'brave'];
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const L23 = [2, 3];
const U345 = [3, 4, 5];
const U45 = [4, 5];
const NO = { label: 'ไม่ใช้', steps: [] as Step[] };
const QUICK = { kind: 'quick' as const };
const HAS_QUICK: CardFilter = { textIncludes: ['Quick'] };
const QUICK_ALLY: CardFilter = { types: SPIRITISH, ...HAS_QUICK };
const REBORN = 'ร่างคืนจุติ';

/** มีอัลติเมทของเราอยู่บนสนาม */
const ownUltimate: Condition = { alliesMatchAtLeast: { filter: { types: ['ultimate'] }, count: 1 } };
const when = (cond: Condition, steps: Step[], elseSteps?: Step[]): Step => ({ do: 'when', if: cond, steps, ...(elseSteps ? { else: elseSteps } : {}) });
const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', ...(cond ? { if: cond } : {}), options: [{ label, steps }, NO] });
const exhaust = (filter: CardFilter, count = 1): Step => ({ do: 'exhaustOpponent', filter, ...(count > 1 ? { count } : {}) } as Step);
const voidToReserve: Step = { do: 'voidCore', to: 'reserve', count: 1 };
/** U Trigger เมื่ออัลติเมทนี้โจมตี (on = ['attack', 'block'] สำหรับ "โจมตี/ป้องกัน") */
const uTrigger = (levels: number[], then: Step[], on: 'attack' | ('attack' | 'block')[] = 'attack') => ({ kind: 'trigger' as const, on, levels, steps: [{ do: 'uTrigger' as const, then }] });
/** U Trigger ของอัลติเมทเขียว: ฮิต = คู่แข่งเลือกเสื่อมสภาพสปิริตของคู่แข่งเอง 2 ตัว */
const greenExhaustTrigger = (levels: number[], extra: Step[] = []) => uTrigger(levels, [{ do: 'opponentExhaustsOwn', count: 2, filter: { types: SPIRIT } }, ...extra]);

export const SD22_SCRIPTS: Record<string, CardScript> = {
  // ---------------- สปิริต
  เลดี้บัด: [QUICK],
  คลอว์ฟ็อกซ์: [
    { kind: 'trigger', on: 'summon', levels: ALL2, steps: [{ do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRITISH, families: [REBORN, 'แมลงดาบ'] } }] },
    { kind: 'trigger', on: 'attack', levels: [2], steps: [voidToReserve] },
  ],
  โนโคกีลคุวากาตะ: [QUICK, { kind: 'trigger', on: 'destroyed', levels: [2], steps: [when(ownUltimate, [voidToReserve])] }],
  'วาลท์ เยเกอร์': [QUICK, { kind: 'trigger', on: 'summon', levels: ALL2, steps: [when({ attackStep: true }, [voidToReserve])] }],
  มุเก็นดราก้อน: [
    [
      { kind: 'colorAlso', levels: [1], color: 'purple' },
      { kind: 'symbolAlsoColor', levels: [1], color: 'purple' },
    ],
    [
      { kind: 'colorAlso', levels: [2], color: 'red' },
      { kind: 'symbolAlsoColor', levels: [2], color: 'red' },
    ],
    [
      { kind: 'colorAlso', levels: [3], color: 'white' },
      { kind: 'symbolAlsoColor', levels: [3], color: 'white' },
    ],
  ],
  กราดิไทเกอร์: [
    { kind: 'staticBp', levels: ALL3, if: { ownAttackStep: true }, scope: { own: QUICK_ALLY }, amount: 3000 },
    {
      kind: 'trigger',
      on: 'attack',
      levels: L23,
      steps: [
        { do: 'voidCore', to: 'ally', count: 1, filter: QUICK_ALLY },
        { do: 'voidCore', to: 'ally', count: 1, filter: QUICK_ALLY, notChosen: true },
      ],
    },
  ],

  // ---------------- อัลติเมท
  'อัลติเมท ทีการ์ด': [
    QUICK,
    // ฮิต = ในการต่อสู้นี้ ทำลายสปิริตของคู่แข่งได้ด้วยการเทียบ BP (เท่านั้น) = อัลติเมทนี้ฟื้นสภาพ
    uTrigger([4], [{ do: 'onBattleWin', steps: [{ do: 'refreshSelf' }] }], ['attack', 'block']),
  ],
  'อัลติเมท โมโนเคอรอส': [
    uTrigger(U345, [
      may('อัญเชิญไม่จ่ายคอสต์การ์ดสปิริต/อัลติเมทที่มี Quick ในมือ 1 ใบ', [{ do: 'summonFromHandFree', filter: { types: ['spirit', 'ultimate'], ...HAS_QUICK } }], {
        handHas: { types: ['spirit', 'ultimate'], ...HAS_QUICK },
      }),
    ]),
  ],
  'อัลติเมท เจน-ฟู': [greenExhaustTrigger(U345), { kind: 'trigger', on: ['attack', 'block'], levels: U45, steps: [{ do: 'battleNoBurst' }] }],
  'อัลติเมท คิงทอรัส': [
    greenExhaustTrigger(U345, [when({ uTriggerCard: { maxCost: 3 } }, [{ do: 'opponentLifeToReserve', count: 1 }])]),
    { kind: 'trigger', on: 'attack', levels: U45, steps: [{ do: 'buffSelf', amount: 1000, untilBattleEnd: true, per: { selfCores: true } } as Step] },
  ],

  // ---------------- เน็กซัส
  ที่ราบสูงคลาวด์เด็ด: [
    { kind: 'trigger', on: 'allySummoned', subject: { card: QUICK_ALLY }, attackStepOnly: true, levels: ALL2, steps: [{ do: 'buffSubject', amount: 4000 }] },
    { kind: 'trigger', on: 'allySummoned', subject: { card: QUICK_ALLY }, attackStepOnly: true, oncePerTurn: true, levels: [2], steps: [{ do: 'voidCore', to: 'subject', count: 1 }] },
  ],
  ต้นไม้ใหญ่บนผืนดินอุดม: [
    // "ไลฟ์ของเราลดลงโดยสปิริต/อัลติเมทของคู่แข่ง" = ต้นเหตุ (ผู้โจมตี หรือการ์ดที่เอฟเฟกต์ทำงาน) เป็นสปิริต/อัลติเมท · เมจิค/เน็กซัสไม่นับ
    { kind: 'trigger', on: 'lifeLost', subject: { card: { types: SPIRITISH } }, oppTurnOnly: true, attackStepOnly: true, levels: ALL2, steps: [{ do: 'draw', count: 1 }] },
    { kind: 'trigger', on: 'allySummoned', subject: { card: { types: ['ultimate'] } }, levels: [2], steps: [exhaust({ types: SPIRIT })] },
  ],

  // ---------------- เมจิค
  ไทรแองเกิลเบิร์ส: [
    {
      kind: 'burst',
      on: 'afterOpponentAttack',
      steps: [{ do: 'summonFromHandFree', filter: { types: ['spirit', 'ultimate'], maxCost: 4 }, noTriggers: true }, { do: 'payToUseFlash' }],
    },
    {
      kind: 'magic',
      timing: 'flash',
      noDispersion: true,
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'เสื่อมสภาพสปิริตของคู่แข่ง 1 ตัว', steps: [exhaust({ types: SPIRIT })] },
            { label: 'เสื่อมสภาพสปิริตคอสต์ไม่เกิน 4 ของคู่แข่ง 3 ตัว', if: { opponentHas: { types: SPIRIT, maxCost: 4 } }, steps: [exhaust({ types: SPIRIT, maxCost: 4 }, 3)] },
          ],
        },
      ],
    },
  ],
  ไฮสแตมปีด: [
    { kind: 'magic', timing: 'main', steps: [{ do: 'buffAllies', amount: 5000, filter: QUICK_ALLY }] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 5000, filter: { types: SPIRITISH } }] },
  ],
  'นีโอ แฮนด์รีเวิร์ส': [
    { kind: 'magic', timing: 'main', steps: [may('ทิ้งการ์ดในมือทั้งหมด เพื่อจั่วการ์ด 3 ใบ', [{ do: 'discardAllHand' }, { do: 'draw', count: 3 }], { handAtLeast: 1 })] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 5000, filter: { types: SPIRITISH } }] },
  ],
  'นีโอ ไบนด์ดิ้งโซน': [
    { kind: 'burst', on: 'afterLifeLost', steps: [exhaust({ types: SPIRIT }), { do: 'payToUseFlash' }] },
    { kind: 'magic', timing: 'flash', steps: [exhaust({ types: SPIRITISH })] },
  ],
};

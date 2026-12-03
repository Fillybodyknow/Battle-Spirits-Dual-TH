/**
 * สคริปต์เอฟเฟกต์ของชุด SD23 (Starter Deck อัลติเมท วาริเอล · การ์ด "ชุด: SD23" ใน assets/files/cards/SD23/)
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i, null = ยังไม่รองรับใน engine
 *
 * "ตอนตัดสินผลการต่อสู้ ถ้าสปิริตของคู่แข่งที่กำลังต่อสู้อยู่มี BP ไม่เกิน N" = trigger battleResolve + subject (ทุกการต่อสู้ในแอทแท็คสเต็ป)
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';
import type { Color } from '../src/schema';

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
const COLORS: [Color, string][] = [
  ['red', 'แดง'],
  ['purple', 'ม่วง'],
  ['green', 'เขียว'],
  ['white', 'ขาว'],
  ['yellow', 'เหลือง'],
  ['blue', 'ฟ้า'],
];

const when = (cond: Condition, steps: Step[], elseSteps?: Step[]): Step => ({ do: 'when', if: cond, steps, ...(elseSteps ? { else: elseSteps } : {}) });
const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', ...(cond ? { if: cond } : {}), options: [{ label, steps }, NO] });
const debuff = (amount: number, extra: Partial<Extract<Step, { do: 'debuffChosenOpponent' }>> = {}, filter: CardFilter = { types: SPIRIT }): Step => ({ do: 'debuffChosenOpponent', amount, filter, ...extra });
/** U Trigger เมื่ออัลติเมทนี้โจมตี */
const uTrigger = (levels: number[], then: Step[]) => ({ kind: 'trigger' as const, on: 'attack' as const, levels, steps: [{ do: 'uTrigger' as const, then }] });
/** "ตอนตัดสินผลการต่อสู้ (แอทแท็คสเต็ปของผู้เล่นทุกคน) ถ้าสปิริตของคู่แข่งที่กำลังต่อสู้อยู่มี BP ไม่เกิน 3000" */
const lowBattler = (levels: number[], steps: Step[]) => ({ kind: 'trigger' as const, on: 'battleResolve' as const, subject: { card: { types: SPIRIT, maxBp: 3000 } }, levels, steps });
const lifeIfBlocked: Step = { do: 'battleLifeIfBlocked', amount: 1, blocker: { types: SPIRIT } };

export const SD23_SCRIPTS: Record<string, CardScript> = {
  // ---------------- สปิริต
  ฮาเนปโป: [
    { kind: 'trigger', on: 'destroyedByOpponent', levels: ALL2, steps: [when({ allyHas: { types: SPIRIT, nameIncludes: ['ภูต'] } }, [{ do: 'draw', count: 2 }])] },
  ],
  ภูตโมนา: [
    lowBattler([2], [may('เปิดการ์ดใบบนสุดเด็ค 1 ใบ: อัลติเมทสีเหลือง = ขึ้นมือ · การ์ดอื่น = ทิ้งลงแทรช', [{ do: 'revealPickRestTrash', count: 1, filter: { types: ['ultimate'], color: 'yellow' } }], { deckAtLeast: 1 })]),
  ],
  เทวดาอีแวร์: [{ kind: 'trigger', on: 'attack', levels: L23, steps: [debuff(3000, { untilBattleEnd: true, zeroFirstThen: [{ do: 'draw', count: 1 }] })] }],
  เทวดาอาเอสต้า: [{ kind: 'trigger', on: 'summon', levels: ALL2, steps: [debuff(3000)] }],
  เทวดาเกร็ต: [{ kind: 'trigger', on: 'attack', levels: ALL3, steps: [debuff(3000, { untilBattleEnd: true, destroyAtZero: true })] }],
  ภูตแอคทิเอ: [
    { kind: 'lowBpLifeShield', levels: ALL2, if: { all: [{ oppTurn: true }, { attackStep: true }] }, maxBp: 3000 },
    lowBattler([2], [{ do: 'voidCore', to: 'reserve', count: 1 }]),
  ],
  เทวดาไรเอล: [
    { kind: 'trigger', on: 'attack', levels: ALL3, steps: [debuff(5000, { untilBattleEnd: true })] },
    lowBattler(L23, [{ do: 'destroySubject' }]),
  ],

  // ---------------- อัลติเมท
  'อัลติเมท เคลโอ': [uTrigger(U345, [debuff(5000, { untilBattleEnd: true }), lifeIfBlocked])],
  'อัลติเมท เวอร์ทู': [
    { kind: 'handCostDelta', levels: U34, filter: { types: ['magic'] }, delta: -1, selfInBattle: true },
    uTrigger(U34, [debuff(10000, { untilBattleEnd: true }), lifeIfBlocked]),
  ],
  'อัลติเมท เอ็กซ์เซีย': [
    uTrigger(U345, [debuff(10000, { untilBattleEnd: true, destroyAtZero: true })]),
    // Brilliance (光芒): จบการต่อสู้ = เมจิคที่เราใช้ในการต่อสู้นี้กลับขึ้นมือ
    { kind: 'trigger', on: 'attack', levels: [5], steps: [{ do: 'atBattleEnd', steps: [{ do: 'returnBattleMagic' }] }] },
  ],
  'อัลติเมท วาริเอล': [
    uTrigger(U345, [
      { do: 'battleUnblockableLowerLevel' },
      // Critical Hit: การ์ดที่ฮิตเป็นเมจิค = เลือกสี 1 สี นำเมจิคสีนั้นทั้งหมดในแทรชขึ้นมือ
      when({ uTriggerCard: { types: ['magic'] } }, [
        {
          do: 'chooseOne',
          options: COLORS.map(([color, th]) => ({
            label: `นำการ์ดเมจิคสี${th}ทั้งหมดในแทรชขึ้นมือ`,
            if: { trashHas: { types: ['magic'], color } } as Condition,
            steps: [{ do: 'returnFromTrash', filter: { types: ['magic'], color }, all: true } as Step],
          })),
        },
      ]),
    ]),
    { kind: 'trigger', on: ['attack', 'block'], levels: U45, steps: [debuff(3000, {}, { types: SPIRITISH })] },
  ],

  // ---------------- เน็กซัส
  ป้อมปราการเหนือเมฆแห่งไอลีน: [
    // "โดยเอฟเฟกต์สปิริต/เมจิคของคู่แข่ง" = การ์ดต้นเหตุเป็นสปิริต (รวมเบรฟ) หรือเมจิค · ทีละตัว = ตัวละ 1 เม็ด
    {
      kind: 'trigger',
      on: 'allyReturnedByOpponent',
      subject: { card: { types: SPIRIT, family: 'วิญญาณเทพ' }, sourceTypes: ['spirit', 'brave', 'magic'] },
      levels: ALL2,
      steps: [{ do: 'gainLifeFromVoid', count: 1 }],
    },
    { kind: 'trigger', on: 'oppBattlerBpZero', attackStepOnly: true, levels: [2], steps: [{ do: 'draw', count: 1 }] },
  ],

  // ---------------- เมจิค
  เยลโล่อะเลิร์ต: [
    { kind: 'magic', timing: 'flash', steps: [debuff(2000), when({ oppTurn: true }, [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, color: 'yellow' } }])] },
  ],
  ซิมโฟนิกเบิร์ส: [
    {
      kind: 'burst',
      on: 'afterAllyDestroyedByOpponent',
      steps: [{ do: 'subjectToHand', if: { subjectIs: { types: ['spirit'], maxCost: 5 } } }, { do: 'payToUseFlash' }],
    },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'atBattleEnd', steps: [when({ lifeAtMost: 2 }, [{ do: 'endAttackStepAfterBattle' }])] }] },
  ],
  เบิร์สสแนป: [
    { kind: 'burst', on: 'afterLifeLost', steps: [{ do: 'lifeShieldThisTurn', spiritsOnly: true, costs: [0, 1, 3, 5, 7, 9, 11] }, { do: 'payToUseFlash' }] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'negateChosenThisTurn', filter: { types: SPIRIT }, opponentOnly: true, lock: true }] },
  ],
  แองเจิลสไตรค์: [{ kind: 'magic', timing: 'flash', steps: [debuff(5000, { destroyAtZero: true }, { types: SPIRITISH })] }],
  รีเวิร์สซอลฟอร์ซ: [{ kind: 'magic', timing: 'flash', useIf: { oppTurn: true }, steps: [{ do: 'reverseAllStates' }] }],
};

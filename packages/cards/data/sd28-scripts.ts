/**
 * สคริปต์เอฟเฟกต์ของชุด SD28 (Starter Deck อัลติเมท อุชิวากะ · การ์ด "ชุด: SD28" ใน assets/files/cards/SD28/)
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i, null = ยังไม่รองรับใน engine
 *
 * XU Trigger (ลาสต์เอ็มเพอเรอร์) = U Trigger อีกครั้งหลัง U Trigger แรก (step uTrigger ซ้ำ) · อัลติเมทเกน = s.uTriggerOff
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';

/** สปิริต (Brave ที่อยู่เดี่ยวนับเป็นสปิริต) */
const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const SPIRITISH: CardFilter['types'] = ['spirit', 'ultimate', 'brave'];
const INSECT = 'มนุษย์แมลง';
const SWORD = 'ดาบกระบี่';
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const L23 = [2, 3];
const U34 = [3, 4];
const U345 = [3, 4, 5];
const U45 = [4, 5];
const NO = { label: 'ไม่ใช้', steps: [] as Step[] };
const braved: Condition = { selfBraved: true };
const QUICK = { kind: 'quick' as const };

const when = (cond: Condition, steps: Step[], elseSteps?: Step[]): Step => ({ do: 'when', if: cond, steps, ...(elseSteps ? { else: elseSteps } : {}) });
const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', ...(cond ? { if: cond } : {}), options: [{ label, steps }, NO] });
const exhaust = (count = 1, filter: CardFilter = { types: SPIRIT }): Step => ({ do: 'exhaustOpponent', count, filter });
/** U Trigger เมื่ออัลติเมทนี้โจมตี */
const uTrigger = (levels: number[], then: Step[], extra: { on?: ('attack' | 'block')[]; if?: Condition } = {}) => ({
  kind: 'trigger' as const,
  on: extra.on ?? ('attack' as const),
  levels,
  ...(extra.if ? { if: extra.if } : {}),
  steps: [{ do: 'uTrigger' as const, then }],
});

export const SD28_SCRIPTS: Record<string, CardScript> = {
  // ---------------- สปิริต
  'จิกันเทีย-คามิคิรี่': [QUICK],
  โคควัน: [
    { kind: 'summonSymbol', levels: ALL2, filter: { types: ['ultimate'] }, color: 'green', count: 1 },
    { kind: 'trigger', on: 'destroyed', levels: ALL2, steps: [exhaust(1, { types: ['ultimate'], noBraves: true })] },
  ],
  อุสึบะอาเงะฮะ: [
    { kind: 'trigger', on: 'summon', levels: ALL2, steps: [{ do: 'voidCore', to: 'reserve', count: 1 }] },
    { kind: 'blockOpponentBurst', levels: [2], anyTurn: true, if: { allyInBattle: { types: ['ultimate'], family: INSECT } } },
  ],
  อะคะกะเนะ: [
    { kind: 'destroyImmune', levels: ALL2, scope: { self: true } },
    {
      kind: 'trigger',
      on: 'allyUTriggeredByOpponent',
      subject: { card: { color: 'green' } },
      attackStepOnly: true,
      levels: [2],
      steps: [may('นำการ์ดสีเขียวที่ถูกวางที่แทรชโดย U Trigger ของคู่แข่งขึ้นมือ', [{ do: 'subjectToHand' }])],
    },
  ],
  โกรอนโกโร: [{ kind: 'staticBp', levels: ALL2, if: { attackStep: true }, scope: { own: { types: SPIRITISH, families: [INSECT, 'แมลงดาบ'] } }, amount: 3000 }],
  'ปรมาจารย์ดาบประกาย ดอร์ซาริส': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL3,
      steps: [
        may('อัญเชิญไม่จ่ายคอสต์การ์ดเบรฟสีเขียวเผ่า [ดาบกระบี่] ในมือ 1 ใบ', [{ do: 'summonFromHandFree', filter: { types: ['brave'], color: 'green', family: SWORD } }], {
          handHas: { types: ['brave'], color: 'green', family: SWORD },
        }),
      ],
    },
    { kind: 'trigger', on: 'attack', levels: L23, steps: [exhaust(1)] },
    // [ร่วมร่าง] แอทแท็คสเต็ปของเรา: เอฟเฟกต์เสื่อมสภาพของการ์ดนี้เลือกอัลติเมทเป็นเป้าแทนได้
    { kind: 'oppUltimatesTargetable', levels: [3], filter: {}, selfOnly: true, steps: ['exhaustOpponent'], if: { all: [braved, { ownAttackStep: true }] } },
  ],

  // ---------------- อัลติเมท
  โคงาเนะฮิเมะ: [
    [
      { kind: 'ignoreSummonCondition', levels: U34, filter: { types: ['ultimate'], color: 'green' }, always: true },
      { kind: 'ultimateSymbolsAlso', levels: U34, colors: ['green'], filter: { types: ['ultimate'], family: INSECT } },
    ],
    uTrigger([4], [exhaust(2)]),
  ],
  'ปรมาจารย์ดาบแกร่ง รูบีท': [
    { kind: 'trigger', on: ['attack', 'block'], levels: U34, steps: [exhaust(1, { types: SPIRIT, maxCost: 5 })] },
    uTrigger([4], [{ do: 'bounceOpponent', filter: { types: SPIRIT, state: 'exhausted' }, to: 'deckTop' }], { if: braved }),
  ],
  'จักรพรรดิเกราะแห่งจุดจบ ลาสต์เอ็มเพอเรอร์': [
    { kind: 'trigger', on: 'summon', levels: U345, steps: [{ do: 'voidCore', to: 'self', count: 2 }] },
    {
      kind: 'trigger',
      on: 'attack',
      levels: U45,
      steps: [
        { do: 'uTrigger', then: [exhaust(2)] },
        // หลัง U Trigger (ฮิตหรือไม่ก็ได้): ไลฟ์เราไม่เกิน 3 = XU Trigger
        when({ lifeAtMost: 3 }, [{ do: 'uTrigger', then: [{ do: 'opponentLifeToReserve', count: 1, to: 'trash' }] }]),
      ],
    },
  ],
  'อัลติเมท อุชิวากะ': [
    {
      kind: 'burst',
      on: 'afterAllyDestroyedByOpponent',
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'เสื่อมสภาพสปิริตของคู่แข่ง 2 ตัว', steps: [exhaust(2)] },
            { label: 'เสื่อมสภาพอัลติเมทของคู่แข่ง 1 ตัว', if: { opponentHas: { types: ['ultimate'] } }, steps: [exhaust(1, { types: ['ultimate'] })] },
          ],
        },
        { do: 'summonThisFree' },
      ],
    },
    uTrigger(
      U45,
      [
        {
          do: 'atBattleEnd',
          steps: [
            may('นำอัลติเมทนี้กลับขึ้นมือ: ฟื้นสภาพอัลติเมทของเรา 1 ตัว', [
              { do: 'returnSelfToHand', then: [{ do: 'refreshChosenAlly', filter: { types: ['ultimate'] } }] },
            ]),
          ],
        },
      ],
      { on: ['attack', 'block'] },
    ),
  ],

  // ---------------- เบรฟ
  'ใบมีดปีก ไกลด์': [QUICK, { kind: 'trigger', on: ['attack', 'block'], granted: true, levels: [], steps: [{ do: 'buffSelf', amount: 5000, untilBattleEnd: true }] }],
  'ดาบสัตว์ดารา โพรไซออน': [
    { kind: 'trigger', on: 'summon', levels: [1], spiritsOnly: false, steps: [{ do: 'voidCore', to: 'ally', count: 1, filter: { types: ['ultimate'] } }] },
    { kind: 'trigger', on: 'attack', granted: true, levels: [], if: { selfIs: { types: SPIRIT } }, steps: [{ do: 'buffSelf', amount: 5000, untilBattleEnd: true }] },
    { kind: 'trigger', on: 'attack', granted: true, levels: [], if: { selfIs: { types: ['ultimate'] } }, steps: [exhaust(1)] },
  ],
  'ดาบเทพพิภพ ไกอาโนะโฮโกะ': [
    {
      kind: 'trigger',
      zone: 'hand',
      on: 'allySummoned',
      subject: { types: ['ultimate'] },
      levels: [],
      steps: [may('อัญเชิญเบรฟนี้ไม่จ่ายคอสต์', [{ do: 'summonCardFree', which: 'self' }])],
    },
    { kind: 'braveCostAs', levels: [], cost: 0, granted: true, unlessHostText: 'XU Trigger' },
    { kind: 'blockOpponentBurst', granted: true, anyTurn: true, levels: [], if: { selfInBattle: true } },
  ],

  // ---------------- เน็กซัส
  เครื่องตรวจจับดาบกระบี่หยก: [
    { kind: 'trigger', on: 'lifeLost', oppTurnOnly: true, attackStepOnly: true, levels: ALL2, steps: [{ do: 'draw', count: 1 }] },
    {
      kind: 'activated',
      levels: [2],
      timing: 'attackFlash',
      label: 'เสื่อมสภาพเน็กซัสนี้: เปิดการ์ด 2 ใบ นำเบรฟสีเขียวเผ่า [ดาบกระบี่] ขึ้นมือ',
      if: { not: { selfExhausted: true } },
      steps: [{ do: 'exhaustSelf' }, { do: 'revealPickRestTrash', count: 2, filter: { types: ['brave'], color: 'green', family: SWORD }, rest: 'bottom' }],
    },
  ],

  // ---------------- เมจิค
  เคาน์เตอร์ไบนด์: [
    { kind: 'triggerCounter', levels: [], steps: [{ do: 'guardUTriggerIf', filter: { color: 'green' } }] },
    { kind: 'magic', timing: 'flash', steps: [exhaust(1)] },
  ],
  เอ็กซอสต์เอนด์: [
    { kind: 'burst', on: 'afterOpponentHandIncreased', steps: [{ do: 'voidCore', to: 'reserve', count: 1, per: { handIncrease: true } }, { do: 'payToUseFlash' }] },
    { kind: 'magic', timing: 'flash', steps: [{ ...exhaust(1), per: { opponentHand: true, div: 2 } } as Step] },
  ],
  อัลติเมทเกน: [{ kind: 'magic', timing: 'flash', steps: [{ do: 'refreshBravedUltimatesNoUTrigger' }] }],
};

void SPIRITISH;

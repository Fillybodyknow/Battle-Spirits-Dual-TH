/**
 * สคริปต์เอฟเฟกต์ของชุด SD24 (Starter Deck อัลติเมท อเล็กซานเดอร์ · การ์ด "ชุด: SD24" ใน assets/files/cards/SD24/)
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i, null = ยังไม่รองรับใน engine
 *
 * Assault (強襲) = trigger "เมื่อ…โจมตี" (ไม่ใช่ Flash) แบบ BS12/BS21 · อเล็กซานโดรา "ได้รับ Assault" = จดอัลติเมทที่เลือก (markChosenAlly)
 * แล้วเน็กซัสถาม Assault ตอนอัลติเมทตัวนั้นโจมตี (allyAttack + subject.marked)
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';
import type { Color } from '../src/schema';

/** สปิริต (Brave ที่อยู่เดี่ยวนับเป็นสปิริต) */
type ScriptAbility = Exclude<CardScript[number], null | unknown[]>;
const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const SPIRITISH: CardFilter['types'] = ['spirit', 'ultimate', 'brave'];
const WARRIOR = 'วิญญาณนักรบ';
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const L23 = [2, 3];
const U34 = [3, 4];
const U345 = [3, 4, 5];
const U45 = [4, 5];
const NO = { label: 'ไม่ใช้', steps: [] as Step[] };
const HAS_ULT: Condition = { allyHas: { types: ['ultimate'] } };
const READY_NEXUS: Condition = { allyHas: { types: ['nexus'], state: 'refresh' } };
const OTHER_COLORS: Color[] = ['purple', 'green', 'white', 'yellow', 'blue'];
const ALL_COLORS: Color[] = ['red', ...OTHER_COLORS];

const when = (cond: Condition, steps: Step[], elseSteps?: Step[]): Step => ({ do: 'when', if: cond, steps, ...(elseSteps ? { else: elseSteps } : {}) });
const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', ...(cond ? { if: cond } : {}), options: [{ label, steps }, NO] });
const draw = (count = 1): Step => ({ do: 'draw', count });
const discard = (count = 1): Step => ({ do: 'discard', count });
const destroy = (filter: CardFilter): Step => ({ do: 'destroyChosenOpponent', filter });
/** U Trigger เมื่ออัลติเมทนี้โจมตี */
const uTrigger = (levels: number[], then: Step[]) => ({ kind: 'trigger' as const, on: 'attack' as const, levels, steps: [{ do: 'uTrigger' as const, then }] });
/** Assault: N "เมื่อสปิริตนี้โจมตี": เทิร์นละไม่เกิน N ครั้ง เสื่อมสภาพเน็กซัสเรา 1 ใบ เพื่อฟื้นสภาพ (แบบ BS21) */
const assault = (levels: number[], n: number): ScriptAbility => ({
  kind: 'trigger',
  on: 'attack',
  levels,
  steps: [
    may(
      `[Assault: ${n}] เสื่อมสภาพเน็กซัสเรา 1 ใบ: ฟื้นสภาพสปิริตนี้`,
      [{ do: 'markOnce', key: 'assault' }, { do: 'exhaustOwn', filter: { types: ['nexus'], state: 'refresh' } }, { do: 'refreshSelf' }, { do: 'assaultFired' }],
      { all: [{ usedFewerThan: { key: 'assault', max: n } }, { selfExhausted: true }, READY_NEXUS] },
    ),
  ],
});
/** "คอสต์รวมไม่เกิน N" ทำลายสปิริตคู่แข่งกี่ตัวก็ได้ */
const destroyTotal = (max: number, ignoreBraveCost = false): Step => ({
  do: 'opponentTotalBp',
  maxTotal: max,
  action: 'destroy',
  metric: 'cost',
  filter: { types: SPIRIT, ...(ignoreBraveCost ? { ignoreBraveCost: true as const } : {}) },
});

export const SD24_SCRIPTS: Record<string, CardScript> = {
  // ---------------- สปิริต
  'ทหารยักษ์ มาคิอุส': [
    {
      kind: 'trigger',
      on: 'destroyedByOpponent',
      levels: ALL3,
      steps: [
        may('เปิดการ์ด 3 ใบจากบนสุดเด็ค: นำการ์ดเน็กซัส 1 ใบขึ้นมือ', [{ do: 'revealPickRestTrash', count: 3, filter: { types: ['nexus'] }, rest: 'top' }], { deckAtLeast: 1 }),
      ],
    },
  ],
  'นักรบทมิฬ เครทอส': [
    { kind: 'trigger', on: 'destroyed', levels: ALL2, steps: [when(HAS_ULT, [destroy({ types: SPIRIT, maxCost: 3 })], [destroy({ types: SPIRIT, maxCost: 2 })])] },
  ],
  'อาจารย์ยักษ์ อริสโตเติล': [
    {
      kind: 'trigger',
      on: 'allySummoned',
      subject: { types: ['ultimate'], family: WARRIOR },
      ownTurnOnly: true,
      mainStepOnly: true,
      levels: ALL2,
      steps: [{ do: 'voidCore', to: 'self', count: 1 }],
    },
  ],
  'ขุนพลทหารม้า ฟิโลตัส': [
    assault(ALL3, 1),
    {
      kind: 'trigger',
      on: 'allyBlocked',
      subject: { card: { types: SPIRIT, textIncludes: ['Assault'] } },
      blocker: { types: ['ultimate'] },
      ownTurnOnly: true,
      attackStepOnly: true,
      levels: L23,
      steps: [{ do: 'buffSubject', amount: 10000, untilBattleEnd: true }],
    },
  ],
  'ม้าศึก บูเซฟาลัส': [
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [draw(1), discard(1)] },
    { kind: 'maxLevelIf', levels: ALL3, if: HAS_ULT },
  ],
  'ขุนพลผู้กล้า คราเทรอส': [{ kind: 'burst', on: 'afterLifeLost', steps: [{ do: 'summonThisFree' }] }, assault(ALL3, 1)],
  'มุเก็นดราก้อน โนวา': [
    { kind: 'reductionAlsoColors', levels: [], colors: OTHER_COLORS },
    OTHER_COLORS.map((color) => ({ kind: 'symbolAlsoColor' as const, levels: ALL3, color })),
    // Spirit Soul : ∞ = เจ็มสีเดียวกับการ์ดอัลติเมทที่อัญเชิญ 2 เม็ด (ใช้ลดคอสต์ตอนอัญเชิญ)
    ALL_COLORS.map((color) => ({ kind: 'summonSymbol' as const, levels: ALL3, filter: { types: ['ultimate' as const], color }, color, count: 2 })),
    { kind: 'trigger', on: ['attack', 'block'], levels: L23, steps: [draw(1), when(HAS_ULT, [{ do: 'buffSelf', amount: 4000, untilBattleEnd: true }])] },
  ],

  // ---------------- อัลติเมท
  'ขุนพลดาบ สติออน': [
    { kind: 'opponentAttackBan', levels: U345, if: { oppTurn: true }, filter: { types: SPIRIT, maxCost: 3 } },
    uTrigger(U45, [draw(2), discard(1)]),
  ],
  'ขุนพลปัญญา ปโตเลไมออส': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: U34,
      steps: [may('เปิดการ์ด 3 ใบจากบนสุดเด็คคู่แข่ง: ทิ้ง 1 ใบลงแทรช ที่เหลือนำกลับบนสุดเด็ค', [{ do: 'opponentDeckDiscardOne', count: 3 }])],
    },
    uTrigger([4], [{ do: 'discardOpponentBurst', ifMagic: [{ do: 'opponentLifeToReserve', count: 1 }] }]),
  ],
  'ขุนพลเพลิง แอนติโกนอส': [{ kind: 'bravesCostZero', levels: U345 }, uTrigger(U45, [destroy({ types: SPIRIT, maxCost: 6 })])],
  'อัลติเมท อเล็กซานเดอร์': [
    uTrigger(U34, [
      { do: 'opponentDestroysOwn', filter: { types: SPIRIT, minCost: 5 } },
      // Critical Hit: การ์ดที่ฮิตเป็นเมจิค = อัลติเมทนี้ฟื้นสภาพ (เทิร์นละ 1 ครั้ง)
      when({ all: [{ uTriggerCard: { types: ['magic'] } }, { usedFewerThan: { key: 'alex-crit', max: 1 } }] }, [{ do: 'markOnce', key: 'alex-crit' }, { do: 'refreshSelf' }]),
    ]),
    { kind: 'effectImmune', levels: [4], if: { ownAttackStep: true }, scope: { own: { types: SPIRITISH, family: WARRIOR } }, types: ['magic'] },
  ],

  // ---------------- เน็กซัส
  เมืองหลวงอเล็กซานโดรา: [
    [
      { kind: 'trigger', on: 'summon', levels: ALL2, steps: [{ do: 'markChosenAlly', key: 'alexandora', filter: { types: ['ultimate'], family: WARRIOR } }] },
      // Assault ที่อัลติเมทนั้นได้รับ (ในเทิร์นนี้): ถามตอนอัลติเมทตัวนั้นโจมตี
      {
        kind: 'trigger',
        on: 'allyAttack',
        subject: { card: { types: ['ultimate'] }, marked: 'alexandora' },
        ownTurnOnly: true,
        levels: ALL2,
        steps: [
          may(
            '[Assault: 1 จากเมืองหลวงอเล็กซานโดรา] เสื่อมสภาพเน็กซัสเรา 1 ใบ: ฟื้นสภาพอัลติเมทที่โจมตี',
            [{ do: 'markOnce', key: 'assault-alexandora', subject: true }, { do: 'exhaustOwn', filter: { types: ['nexus'], state: 'refresh' } }, { do: 'refreshSubject' }, { do: 'assaultFired' }],
            { all: [{ subjectUsedFewerThan: { key: 'assault-alexandora', max: 1 } }, READY_NEXUS] },
          ),
        ],
      },
    ],
    { kind: 'staticBp', levels: [2], if: { ownAttackStep: true }, scope: { own: { types: SPIRITISH, family: WARRIOR } }, amount: 3000 },
  ],
  ประตูเมืองแห่งการ์กันด์: [
    { kind: 'trashImmune' },
    { kind: 'lifePerAttackCapAll', levels: ALL2 },
    {
      kind: 'activated',
      levels: [2],
      timing: 'attackFlash',
      label: 'ทำลายเน็กซัสนี้: อัลติเมทเผ่า [วิญญาณนักรบ] ของเรา 1 ตัว BP+5000 ในเทิร์นนี้',
      if: { allyHas: { types: ['ultimate'], family: WARRIOR } },
      steps: [{ do: 'destroySelf' }, { do: 'buffChosen', amount: 5000, ally: true, filter: { types: ['ultimate'], family: WARRIOR } }],
    },
  ],

  // ---------------- เมจิค
  คิงส์คอมมานด์: [
    { kind: 'burst', on: 'afterOpponentSummonEffect', steps: [draw(3), discard(1), { do: 'payToUseFlash' }] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'opponentCannotAttack', types: SPIRIT, filter: { minCost: 4 } }] },
  ],
  ฟลัดสตรีม: [
    { kind: 'burst', on: 'afterLifeLost', steps: [destroyTotal(5), { do: 'payToUseFlash' }] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 4000, filter: { types: SPIRITISH } }] },
  ],
  มัสเซิลวอลล์: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'ในเทิร์นนี้ ไลฟ์เราไม่ลดจากการโจมตีของสปิริตคู่แข่งที่ฟื้นสภาพอยู่', steps: [{ do: 'lifeShieldThisTurn', spiritsOnly: true, refreshedOnly: true }] },
            { label: 'ทำลายสปิริตคอสต์ไม่เกิน 3 ของคู่แข่ง 1 ตัว', if: { opponentHas: { types: SPIRIT, maxCost: 3 } }, steps: [destroy({ types: SPIRIT, maxCost: 3 })] },
          ],
        },
      ],
    },
  ],
  สปาร์คเบิร์ส: [
    { kind: 'burst', on: 'afterOpponentAttack', spiritsOnly: false, steps: [{ do: 'buffAllies', amount: 3000, filter: { types: SPIRIT } }, { do: 'payToUseFlash' }] },
    { kind: 'magic', timing: 'flash', steps: [destroyTotal(5, true)] },
  ],
};

/**
 * สคริปต์เอฟเฟกต์ของชุด SD27 (Starter Deck อัลติเมท โซดิแอค · การ์ด "ชุด: SD27" ใน assets/files/cards/SD27/)
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i, null = ยังไม่รองรับใน engine
 *
 * 光導 = ดาราจักร · 手元に置く = วางแสดงนอกมือ (showFromHandAny) · เอริดานัส = exhaustFullReduction (action summon exhaustForReduction)
 * ไบเออร์ = oppUltimatesTargetable (execStep ขยายเป้าของ step ใน KAGE_STEPS)
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';
import type { Color } from '../src/schema';

/** สปิริต (Brave ที่อยู่เดี่ยวนับเป็นสปิริต) */
const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const SPIRITISH: CardFilter['types'] = ['spirit', 'ultimate', 'brave'];
const GALAXY = 'ดาราจักร';
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const L23 = [2, 3];
const U345 = [3, 4, 5];
const U45 = [4, 5];
const NO = { label: 'ไม่ใช้', steps: [] as Step[] };
const OTHER_COLORS: Color[] = ['purple', 'green', 'white', 'yellow', 'blue'];

const when = (cond: Condition, steps: Step[], elseSteps?: Step[]): Step => ({ do: 'when', if: cond, steps, ...(elseSteps ? { else: elseSteps } : {}) });
const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', ...(cond ? { if: cond } : {}), options: [{ label, steps }, NO] });
const draw = (count = 1): Step => ({ do: 'draw', count });
/** U Trigger เมื่ออัลติเมทนี้โจมตี */
const uTrigger = (levels: number[], then: Step[]) => ({ kind: 'trigger' as const, on: 'attack' as const, levels, steps: [{ do: 'uTrigger' as const, then }] });

export const SD27_SCRIPTS: Record<string, CardScript> = {
  // ---------------- สปิริต
  พิกซิสลิซาร์ด: [
    { kind: 'summonSymbol', levels: ALL3, filter: { types: ['ultimate'] }, color: 'red', count: 1 },
    { kind: 'handCostSet', levels: L23, if: { ownMainStep: true }, filter: { types: ['spirit'], family: GALAXY, withShown: true }, cost: 5 },
  ],
  'ไวเวิร์น-เบลล่า': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL3,
      steps: [
        {
          do: 'showFromHandAny',
          filter: { anyOf: [{ types: ['spirit'], family: GALAXY }, { types: ['ultimate'], family: 'เทพดวงดาว' }] },
          then: [{ do: 'draw', count: 1, per: { shownByThis: true } }],
        },
      ],
    },
  ],
  'เอริดานัส-ดราก้อน': [
    { kind: 'effectDestroyStay', levels: ALL2, allies: { types: SPIRIT, maxCost: 3 } },
    { kind: 'exhaustFullReduction', levels: [2], filter: { types: ['spirit'], family: GALAXY } },
  ],
  'ผู้เฝ้ามองกาลเวลา โฮโรโร-กิอุม': [
    { kind: 'handCostSet', levels: [], self: true, filter: {}, cost: 'life' },
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL3,
      steps: [
        may('อัญเชิญไม่จ่ายคอสต์การ์ดเบรฟเผ่า [ดาราจักร] ในมือกี่ใบก็ได้', [{ do: 'summonFromHandFree', filter: { types: ['brave'], family: GALAXY }, max: 10 }], {
          handHas: { types: ['brave'], family: GALAXY },
        }),
      ],
    },
    OTHER_COLORS.map((color) => ({ kind: 'symbolAlsoColor' as const, levels: ALL3, color })),
  ],

  // ---------------- อัลติเมท
  'มังกรสร้างดารา ไบเออร์': [
    { kind: 'oppUltimatesTargetable', levels: U345, filter: { types: SPIRIT, family: GALAXY } },
    uTrigger(U45, [{ do: 'returnFromTrash', filter: { types: ['spirit'] } }]),
  ],
  'มังกรสร้างดารา โทเลมี': [
    { kind: 'burst', on: 'afterLifeLost', steps: [{ do: 'summonThisFree' }, when({ lifeAtMost: 3 }, [{ do: 'destroyChosenOpponent', filter: { types: SPIRITISH, maxBp: 12000 } }])] },
    uTrigger(U45, [{ do: 'destroyAllOpponent', filter: { types: ['nexus'] } }, draw(2)]),
  ],
  'ดาราสูงสุด อัลติเมท โซดิแอค': [
    // "เปิดกี่ใบก็ได้ไม่เกิน 12" = เลือกจำนวนก่อนเปิด
    uTrigger(U345, [
      {
        do: 'chooseOne',
        options: [
          ...Array.from({ length: 12 }, (_, i) => 12 - i).map((n) => ({
            label: `เปิดการ์ดจากบนสุดเด็ค ${n} ใบ: อัญเชิญสปิริตเผ่า [ดาราจักร] ไม่จ่ายคอสต์กี่ใบก็ได้ ที่เหลือทิ้งลงแทรช`,
            if: { deckAtLeast: n } as Condition,
            steps: [{ do: 'revealSummon', count: n, filter: { types: ['spirit'], family: GALAXY }, max: null, rest: 'trash' } as Step],
          })),
          { label: 'ไม่เปิด', steps: [] },
        ],
      },
    ]),
    [
      { kind: 'maxLevelAllies', levels: U45, filter: { types: SPIRIT, family: GALAXY } },
      { kind: 'staticBp', levels: U45, scope: { own: { types: SPIRIT, family: GALAXY } }, amount: 5000 },
    ],
  ],

  // ---------------- เบรฟ
  'ดาบดาราจักร โซดิแอคซอร์ด': [
    { kind: 'trigger', on: 'summon', levels: [1], steps: [{ do: 'destroyOpponentBrave' }] },
    {
      kind: 'trigger',
      on: 'attack',
      granted: true,
      levels: [],
      steps: [may('ทิ้งเบิร์สของคู่แข่ง 1 ใบ: นำคอร์จากวอยด์ 2 เม็ดมาวางบนสปิริต/อัลติเมทนี้', [{ do: 'discardOpponentBurst' }, { do: 'ifBurstDiscarded', steps: [{ do: 'voidCore', to: 'self', count: 2 }] }], { opponentHasBurst: true, discardable: true })],
    },
  ],
};

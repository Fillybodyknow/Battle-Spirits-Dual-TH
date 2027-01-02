/**
 * สคริปต์เอฟเฟกต์ของชุด SD25 (Starter Deck อัลติเมท ซาจิตโต้-อพอลโลดราก้อน · การ์ด "ชุด: SD25" ใน assets/files/cards/SD25/)
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i, null = ยังไม่รองรับใน engine
 *
 * Double U Trigger: uTrigger.double · "ต่อ U Trigger ที่ฮิต 1 ครั้ง" = per uTriggerHits · Double Hit = uTriggerHitsAtLeast 2 (แบบ BSC03)
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';
import type { Color } from '../src/schema';

/** สปิริต (Brave ที่อยู่เดี่ยวนับเป็นสปิริต) */
const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const SPIRITISH: CardFilter['types'] = ['spirit', 'ultimate', 'brave'];
const STAR_DRAGON = 'มังกรดวงดาว';
const ALL3 = [1, 2, 3];
const L23 = [2, 3];
const U345 = [3, 4, 5];
const U45 = [4, 5];
const NO = { label: 'ไม่ใช้', steps: [] as Step[] };
const HAS_ULT: Condition = { allyHas: { types: ['ultimate'] } };
const OTHER_COLORS: Color[] = ['red', 'purple', 'green', 'white', 'yellow'];
const ALL_COLORS: Color[] = [...OTHER_COLORS, 'blue'];

const when = (cond: Condition, steps: Step[], elseSteps?: Step[]): Step => ({ do: 'when', if: cond, steps, ...(elseSteps ? { else: elseSteps } : {}) });
const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', ...(cond ? { if: cond } : {}), options: [{ label, steps }, NO] });
/** ซาจิตโต้ Lv4-5: ทำลายสปิริตที่ระบุได้ในการต่อสู้นี้ = ไลฟ์คู่แข่ง 1 เม็ดไปรีเสิร์ฟ */
const LIFE_ON_TARGET: Step = { do: 'lifeOnTargetDestroyed', amount: 1, filter: { types: SPIRIT } };
const draw = (count = 1): Step => ({ do: 'draw', count });
const destroyBp = (maxBp: number): Step => ({ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxBp } });
/** U Trigger เมื่ออัลติเมทนี้โจมตี */
const uTrigger = (levels: number[], then: Step[]) => ({ kind: 'trigger' as const, on: 'attack' as const, levels, steps: [{ do: 'uTrigger' as const, then }] });
const doubleUTrigger = (levels: number[], then: Step[]) => ({ kind: 'trigger' as const, on: 'attack' as const, levels, steps: [{ do: 'uTrigger' as const, double: true as const, then }] });

export const SD25_SCRIPTS: Record<string, CardScript> = {
  // ---------------- สปิริต
  'ลุคบาร์ต-ดราก้อน': [
    { kind: 'summonSymbol', levels: ALL3, filter: { types: ['ultimate'] }, color: 'red', count: 1 },
    { kind: 'staticBp', levels: L23, if: { ownAttackStep: true }, scope: { own: { types: SPIRIT } }, amount: 1000 },
  ],
  'อัสเคลา-ดราก้อน': [
    [
      { kind: 'colorAlso', levels: ALL3, color: 'white' },
      { kind: 'symbolAlsoColor', levels: ALL3, color: 'white' },
    ],
    { kind: 'blockWhileExhausted', levels: ALL3, allies: { types: SPIRIT, family: STAR_DRAGON } },
    { kind: 'destroyImmune', levels: L23, scope: { self: true } },
  ],
  'มังกรธนูดารา คอส-ไวเวิร์น': [
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [destroyBp(3000)] },
    { kind: 'trigger', on: 'attack', levels: L23, steps: [when(HAS_ULT, [destroyBp(5000)])] },
  ],
  เมเทโอไดรแอน: [
    { kind: 'reductionAlsoColors', levels: [], colors: OTHER_COLORS },
    OTHER_COLORS.map((color) => ({ kind: 'symbolAlsoColor' as const, levels: ALL3, color })),
    // Spirit Soul : ∞ = เจ็มสีเดียวกับการ์ดอัลติเมทที่อัญเชิญ 2 เม็ด (ใช้ลดคอสต์ตอนอัญเชิญ)
    ALL_COLORS.map((color) => ({ kind: 'summonSymbol' as const, levels: ALL3, filter: { types: ['ultimate' as const], color }, color, count: 2 })),
    { kind: 'trigger', on: ['attack', 'block'], levels: L23, steps: [draw(1), destroyBp(3000)] },
  ],
  'หกดาวทักษิณ เบลซซิ่ง-ดราก้อน': [
    { kind: 'burst', on: 'afterLifeLost', steps: [when({ lifeAtMost: 3 }, [destroyBp(10000), { do: 'summonThisFree' }])] },
    { kind: 'trigger', on: ['attack', 'block'], levels: L23, steps: [draw(1)] },
    // ตัวนี้เองไม่ใช่เผ่ามังกรดวงดาว (ขุนพลดวงดาว/มังกรโบราณ) = ไม่นับตอนตัวเองโจมตี
    {
      kind: 'trigger',
      on: 'allyAttack',
      subject: { card: { types: SPIRIT, family: STAR_DRAGON } },
      ownTurnOnly: true,
      levels: [3],
      steps: [{ do: 'refreshSelf' }],
    },
  ],

  // ---------------- อัลติเมท
  'อัลติเมท ชูริเค-แรปเตอร์': [
    { kind: 'trigger', on: 'summon', levels: U345, steps: [{ do: 'destroyOpponentBrave' }] },
    uTrigger(U345, [{ do: 'mustBlock' }, { do: 'battleLifeIfBlocked', amount: 1, blocker: { types: SPIRIT } }]),
  ],
  'อัลติเมท ซาจิตโต้-อพอลโลดราก้อน': [
    doubleUTrigger(U345, [
      { ...destroyBp(15000), per: { uTriggerHits: true } } as Step,
      when({ uTriggerHitsAtLeast: 2 }, [{ do: 'symbolThisTurn', color: 'ultimate', count: 1, untilBattleEnd: true }]),
    ]),
    // ดูว่า U Trigger ฮิตแล้วหรือยัง "ตอนเอฟเฟกต์นี้ทำงาน" (ทำก่อน U Trigger = ไม่มีผลลดไลฟ์ Q19710)
    // ฮิตแล้ว: เลือกโจมตี = ตัวนั้นเป็นเป้าลดไลฟ์ด้วย (Q19707) · ไม่เลือกโจมตี = ยังต้องระบุ 1 ตัวเป็นเป้าลดไลฟ์ (Q19705 / Q19708)
    {
      kind: 'trigger',
      on: 'attack',
      levels: U45,
      steps: [
        when(
          { battleUTriggerHit: true },
          [
            {
              do: 'chooseOne',
              if: { opponentHas: { types: SPIRIT } },
              options: [
                { label: 'เลือกโจมตีไปที่สปิริตของคู่แข่ง 1 ตัว', steps: [{ do: 'chooseBlockers', filter: { types: SPIRIT }, direct: true }, LIFE_ON_TARGET] },
                { label: 'ไม่เลือกโจมตี (ระบุสปิริต 1 ตัว: ทำลายได้ = ไลฟ์คู่แข่งลด 1)', steps: [LIFE_ON_TARGET] },
              ],
            },
          ],
          [may('เลือกโจมตีไปที่สปิริตของคู่แข่ง 1 ตัว', [{ do: 'chooseBlockers', filter: { types: SPIRIT }, direct: true }], { opponentHas: { types: SPIRIT } })],
        ),
      ],
    },
  ],

  // ---------------- เมจิค
  เฟลมบลาสต์: [
    { kind: 'burst', on: 'afterAllyDestroyedByOpponent', steps: [draw(2), { do: 'payToUseFlash' }] },
    { kind: 'magic', timing: 'flash', steps: [destroyBp(4000)] },
  ],
  เอนเนอร์จีเบิร์ส: [
    { kind: 'burst', on: 'afterLifeLost', steps: [{ do: 'opponentTotalBp', maxTotal: 7000, action: 'destroy', filter: { types: SPIRIT } }, { do: 'payToUseFlash' }] },
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'ในเทิร์นนี้ สปิริต/อัลติเมท 1 ตัว BP+3000', steps: [{ do: 'buffChosen', amount: 3000, filter: { types: SPIRITISH } }] },
            { label: 'ทำลายเบรฟของสปิริตรวมร่างของคู่แข่ง 1 ใบ', if: { opponentHas: { hasBraves: true } }, steps: [{ do: 'destroyOpponentBrave' }] },
          ],
        },
      ],
    },
  ],
};

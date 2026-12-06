/**
 * สคริปต์เอฟเฟกต์ของชุด SD20 (Starter Deck อัลติเมท โอดิน · การ์ด "ชุด: SD20" ใน assets/files/cards/SD20/)
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i, null = ยังไม่รองรับใน engine
 *
 * U Trigger ของอัลติเมทขาวยุคนี้ = whiteUnblockable (เหมือน bs14-scripts): ฮิต = อัลติเมทนี้ไม่ถูกป้องกันโดยสปิริตของคู่แข่ง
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
/** Heavy Shield: ไม่รับผลเอฟเฟกต์สปิริต/เบรฟ/เน็กซัส/เมจิคของคู่แข่ง */
const HEAVY: ('spirit' | 'nexus' | 'magic' | 'brave' | 'ultimate')[] = ['spirit', 'brave', 'nexus', 'magic'];
const lifeLow: Condition = { lifeAtMost: 3 };
const oppAttackStep: Condition = { all: [{ oppTurn: true }, { attackStep: true }] };

const when = (cond: Condition, steps: Step[], elseSteps?: Step[]): Step => ({ do: 'when', if: cond, steps, ...(elseSteps ? { else: elseSteps } : {}) });
const bounce = (filter: CardFilter): Step => ({ do: 'bounceOpponent', filter });
/** U Trigger เมื่ออัลติเมทนี้โจมตี */
const uTrigger = (levels: number[], then: Step[]) => ({ kind: 'trigger' as const, on: 'attack' as const, levels, steps: [{ do: 'uTrigger' as const, then }] });
const whiteUnblockable = (levels: number[]) => uTrigger(levels, [{ do: 'battleUnblockable', by: 'spirits' }]);
/** เอนด์สเต็ปของเรา: อัลติเมทนี้ฟื้นสภาพ (trigger endStep ปลุกเฉพาะการ์ดของผู้เล่นเจ้าของเทิร์น) */
const endRefresh = (levels: number[]) => ({ kind: 'trigger' as const, on: 'endStep' as const, levels, steps: [{ do: 'refreshSelf' as const }] });

export const SD20_SCRIPTS: Record<string, CardScript> = {
  // ---------------- สปิริต
  'มุเก็นดรา (ขาว)': [
    [
      { kind: 'colorAlso', levels: ALL3, color: 'red' },
      { kind: 'symbolAlsoColor', levels: ALL3, color: 'red' },
    ],
  ],
  ดีเฟนซาร์ด: [
    {
      kind: 'trigger',
      on: 'block',
      levels: ALL2,
      steps: [{ do: 'buffSelf', amount: 3000, untilBattleEnd: true }, when(lifeLow, [{ do: 'buffSelf', amount: 3000, untilBattleEnd: true }])],
    },
  ],
  ชิลด์โมบิล: [
    { kind: 'blockWhileExhausted', levels: ALL3, if: { oppTurn: true } },
    { kind: 'effectImmune', levels: L23, scope: 'self', colors: ['red'], types: HEAVY },
  ],
  ทรูปเปอร์โมบิล: [
    { kind: 'effectImmune', levels: ALL3, scope: 'self', colors: ['red'], types: HEAVY },
    { kind: 'trigger', on: 'block', levels: L23, steps: [{ do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT, color: 'white' } }] },
  ],
  วิงโซลเจอร์: [
    { kind: 'trigger', on: 'summon', levels: ALL2, steps: [bounce({ types: SPIRIT, maxBp: 5000 }), when(lifeLow, [bounce({ types: SPIRIT, maxBp: 5000 })])] },
  ],
  ไวท์เจ็ทดรากูน: [
    { kind: 'staticBp', levels: ALL2, if: lifeLow, scope: { self: true }, amount: 4000 },
    { kind: 'trigger', on: 'attack', levels: [2], steps: [{ do: 'discardOpponentBurst' }] },
  ],

  // ---------------- อัลติเมท
  'อัลติเมท แคนนอนเบล': [whiteUnblockable([4])],
  'อัลติเมท อาสค์': [whiteUnblockable(U345)],
  'อัลติเมท ซูร์ต': [whiteUnblockable(U34), endRefresh([4])],
  'อัลติเมท โอดิน': [{ kind: 'trigger', on: 'summon', levels: U345, steps: [bounce({ types: SPIRIT })] }, whiteUnblockable(U345), endRefresh(U45)],

  // ---------------- เน็กซัส
  กองบัญชาการภาคเหนือแห่งโลการ์ด: [
    { kind: 'staticBp', levels: ALL2, if: oppAttackStep, scope: { own: { types: SPIRITISH, color: 'white' } }, amount: 2000 },
    { kind: 'ultEffectLifeCap', levels: [2], if: { all: [{ oppTurn: true }, { attackStep: true }, lifeLow] } },
  ],
  โลกที่กำลังร่วงหล่น: [
    { kind: 'trigger', on: 'allyDestroyed', subject: { byOpponent: true, card: { types: SPIRITISH } }, levels: ALL2, steps: [bounce(NEXUS)] },
    { kind: 'trigger', on: 'allyDestroyed', subject: { byOpponent: true, card: { types: SPIRITISH } }, oppTurnOnly: true, attackStepOnly: true, levels: [2], steps: [bounce({ types: SPIRIT })] },
  ],

  // ---------------- เมจิค
  อัลติเมทพาวเวอร์: [{ kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 3000, filter: { types: SPIRITISH } }] }],
  เบิร์สชิลด์: [
    { kind: 'burst', on: 'afterLifeLost', steps: [{ do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT, color: 'white' } }, { do: 'payToUseFlash' }] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'lifeShieldThisTurn', minCost: 4, spiritsOnly: true }] },
  ],
  ลาสต์รีเบลเลียน: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'นำสปิริตคอสต์ไม่เกิน 3 ของคู่แข่งทั้งหมดกลับขึ้นมือ', if: { opponentHas: { types: SPIRIT, maxCost: 3 } }, steps: [{ do: 'bounceAllOpponent', filter: { types: SPIRIT, maxCost: 3 } }] },
            { label: 'นำสปิริตที่ไม่ได้ร่วมร่างของคู่แข่ง 1 ตัวกลับขึ้นมือ', if: { opponentHas: { types: SPIRIT, noBraves: true } }, steps: [bounce({ types: SPIRIT, noBraves: true })] },
            NO,
          ],
        },
      ],
    },
  ],
  บลิทซ์ออเดอร์: [{ kind: 'magic', timing: 'flash', steps: [bounce({ types: SPIRIT }), { do: 'refreshChosenAlly', filter: { types: SPIRIT } }] }],
};

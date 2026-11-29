/**
 * สคริปต์เอฟเฟกต์ของชุด BS22 (การ์ดพิมพ์ BS28 สีแดง/ขาว/ม่วง · "ชุด: BS22")
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i, null = ยังไม่รองรับใน engine
 *
 * U Hand (ริวแมน เบิร์ส) = ability uHand (flushBursts เสนอเบิร์สของการ์ดในมือ · เทิร์นละ 1 ครั้ง · ไม่รับผล "สั่งใช้เบิร์สไม่ได้")
 * "เมื่อเราเซ็ทเบิร์ส" = trigger allyBurstSet · Ultimate-Evolution (超覚醒) = activated Flash
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';

/** สปิริต (Brave ที่อยู่เดี่ยวนับเป็นสปิริต) */
const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const SPIRITISH: CardFilter['types'] = ['spirit', 'ultimate', 'brave'];
const NEXUS: CardFilter = { types: ['nexus'] };
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const L23 = [2, 3];
const U34 = [3, 4];
const U345 = [3, 4, 5];
const NO = { label: 'ไม่ใช้', steps: [] as Step[] };
const BURST_SET: Condition = { ownBurstSet: true };

const when = (cond: Condition, steps: Step[], elseSteps?: Step[]): Step => ({ do: 'when', if: cond, steps, ...(elseSteps ? { else: elseSteps } : {}) });
const draw = (count = 1): Step => ({ do: 'draw', count });
const destroyBp = (maxBp: number, types: CardFilter['types'] = SPIRIT, count?: number): Step => ({ do: 'destroyChosenOpponent', filter: { types, maxBp }, ...(count ? { count } : {}) });
const destroyNexus = (count?: number): Step => ({ do: 'destroyChosenOpponent', filter: NEXUS, ...(count ? { count } : {}) });
const rush = (color: 'green', n = 1): Condition => ({ rush: { color, count: n } });
/** U Trigger เมื่ออัลติเมทนี้โจมตี */
const uTrigger = (levels: number[], then: Step[]) => ({ kind: 'trigger' as const, on: 'attack' as const, levels, steps: [{ do: 'uTrigger' as const, then }] });
const doubleUTrigger = (levels: number[], then: Step[]) => ({ kind: 'trigger' as const, on: 'attack' as const, levels, steps: [{ do: 'uTrigger' as const, double: true as const, then }] });

export const BS22_SCRIPTS: Record<string, CardScript> = {
  // ---------------- แดง: สปิริต
  'ริวแมน โดแชท': [{ kind: 'destroyImmune', levels: ALL3, scope: { self: true } }],
  'ไวท์โฮล-ดราก้อน': [
    { kind: 'bounceImmuneAllies', levels: ALL2, filter: { types: SPIRITISH, color: 'red' } },
    {
      kind: 'activated',
      levels: [2],
      timing: 'attackFlash',
      label: 'ทิ้งเบิร์สของเรา 1 ใบ: ทำลายเน็กซัสของคู่แข่ง 1 ใบ',
      if: { all: [{ ownAttackStep: true }, BURST_SET, { opponentHas: NEXUS }] },
      steps: [{ do: 'trashOwnBurst' }, destroyNexus()],
    },
  ],
  'ริวแมน อินฟินิตี้': [
    { kind: 'trigger', zone: 'trash', on: 'allySummoned', subject: { types: ['ultimate'], families: ['สุดยอดมังกร', 'รุ่นใหม่'] }, levels: [], steps: [{ do: 'selfFromTrashToHand' }] },
    { kind: 'trigger', on: 'attack', levels: ALL3, steps: [draw(1)] },
  ],
  เรดฟ็อกซ์: [
    {
      kind: 'trigger',
      on: 'attack',
      levels: ALL3,
      steps: [{ do: 'mustBlock' }, when(rush('green', 1), [{ do: 'voidCore', to: 'self', count: 1 }]), when(rush('green', 2), [{ do: 'battleNoBurst' }])],
    },
  ],
  'มากัตสึ-ดรากูน': [
    [
      { kind: 'colorAlso', levels: ALL3, color: 'purple' },
      { kind: 'symbolAlsoColor', levels: ALL3, color: 'purple' },
    ],
    { kind: 'trigger', on: 'attack', levels: ALL3, steps: [draw(1)] },
    { kind: 'trigger', on: 'allyBurstActivated', levels: [3], steps: [{ do: 'refreshSelf' }] },
  ],
  ปเทราวัคเซน: [
    {
      kind: 'burst',
      on: 'afterOpponentSummonEffect',
      steps: [{ do: 'opponentTotalBp', maxTotal: 6000, action: 'destroy', filter: { types: SPIRIT } }, { do: 'summonThisFree' }],
    },
    { kind: 'trigger', on: 'summon', levels: ALL2, steps: [destroyNexus(2)] },
  ],
  เคปร็อกเกอร์: [
    { kind: 'coreRemovalImmune', levels: ALL3, filter: { nameIncludes: ['เคปร็อกเกอร์'] } },
    // Ultimate-Evolution: ย้ายคอร์จากสปิริตของเรามาวางได้กี่เม็ดก็ได้ (กดใช้ทีละเม็ด) · มีคอร์ถูกวาง = ฟื้นสภาพ
    {
      kind: 'activated',
      levels: ALL3,
      timing: 'attackFlash',
      label: 'Ultimate-Evolution: นำคอร์จากสปิริตของเรา 1 เม็ดมาวางบนสปิริตนี้ แล้วฟื้นสภาพ',
      if: { alliesMatchAtLeast: { filter: { types: SPIRIT, minCores: 1, notSelf: true }, count: 1 } },
      steps: [{ do: 'allyCoreToSelf', count: 1 }, { do: 'refreshSelf' }],
    },
    { kind: 'trigger', on: 'attack', levels: L23, steps: [destroyBp(4000)] },
  ],
  'ริวแมน โอเชียนร็อด': [
    {
      kind: 'burst',
      on: 'afterAllyDestroyedByOpponent',
      steps: [{ do: 'destroyAllOpponentBraves', oneHost: true }, when({ allyHas: { types: ['ultimate'], family: 'สามเทพมังกร' } }, [{ do: 'summonThisFree' }])],
    },
    { kind: 'trigger', on: 'allyBurstSet', levels: [2], steps: [{ do: 'buffChosen', amount: 3000, ally: true, filter: { types: ['ultimate'] } }] },
  ],
  'เจเนอรัล-ดราก้อน': [
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [destroyBp(15000, SPIRITISH)] },
    { kind: 'trigger', on: 'attack', levels: L23, steps: [{ do: 'destroyAllOpponent', filter: { types: SPIRIT, maxBp: 3000 } }, when(BURST_SET, [destroyNexus()])] },
  ],

  // ---------------- แดง: อัลติเมท
  'อัลติเมท แอสซาซิน-ดราก้อน': [
    { kind: 'noMill', levels: U34 },
    uTrigger([4], [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, textIncludes: ['เมื่อสปิริตนี้ถูกอัญเชิญ'] } }]),
  ],
  'จ้าวเพลิงสูงสุด ริวแมน เบิร์ส': [
    { kind: 'uHand', levels: U345, color: 'red' },
    { kind: 'trigger', on: 'attack', levels: [4, 5], steps: [destroyNexus()] },
  ],
  'อัลติเมท มุเก็นดราก้อน': [
    doubleUTrigger([3, 4, 5, 6], [
      { do: 'symbolThisTurn', color: 'red', count: 1, untilBattleEnd: true, per: { uTriggerHits: true } } as Step,
      when({ uTriggerHitsAtLeast: 2 }, [{ do: 'destroyAllOpponent', filter: { types: SPIRIT, maxBp: 5000 } }]),
    ]),
    {
      kind: 'extraSymbol',
      levels: [4, 5, 6],
      if: { ownAttackStep: true },
      color: 'red',
      count: 1,
      allies: { types: ['ultimate'], families: ['ร่างคืนจุติ', 'รุ่นใหม่'], excludeNames: ['อัลติเมท มุเก็นดราก้อน'] },
    },
  ],

  // ---------------- แดง: เน็กซัส
  ดาบเทพเพลิงเจิดจ้า: [
    { kind: 'trigger', on: 'allyBurstSet', levels: ALL2, if: { usedFewerThan: { key: 'koen-draw', max: 1 } }, steps: [{ do: 'markOnce', key: 'koen-draw' }, draw(1)] },
    { kind: 'burstSummonIgnoreCondition', levels: [2] },
  ],

  // ---------------- แดง: เมจิค
  กราวด์เบรก: [
    {
      kind: 'burst',
      on: 'afterOpponentSummonEffect',
      steps: [destroyBp(5000, SPIRIT, 2), destroyNexus(), { do: 'payToUseFlash' }],
    },
    { kind: 'burstOnDiscard' },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'destroyOpponentBrave' }] },
  ],
  อัลติเมทเฟลม: [
    {
      kind: 'magic',
      timing: 'flash',
      noDispersion: true,
      steps: [
        { do: 'destroyAllOpponent', filter: { types: SPIRIT, hasBraves: true }, bothSides: true },
        when(BURST_SET, [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, minSymbols: 1, maxSymbols: 1 } }]),
      ],
    },
  ],
};

void NO;
void U345;

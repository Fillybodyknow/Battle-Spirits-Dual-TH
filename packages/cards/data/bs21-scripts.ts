/**
 * สคริปต์เอฟเฟกต์ของ Booster Set 21 ผูกกับการ์ดด้วยชื่อ (การ์ดจาก BS27 สีเขียว / เหลือง / ฟ้า)
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i, null = ยังไม่รองรับใน engine
 *
 * U Trigger / Trigger Counter: ดูคำอธิบายใน bs18-scripts.ts · Double U Trigger: ดู bsc03-scripts.ts
 * Rush = when({ rush: { color, count } }) · บรรทัด [รวมร่าง] ของสปิริต = ใส่ if: { selfBraved: true } เอง
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';
import type { Color } from '../src/schema';

type ScriptAbility = Exclude<CardScript[number], null | unknown[]>;

/** สปิริต (Brave ที่อยู่เดี่ยวนับเป็นสปิริต) */
const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const SPIRITISH: CardFilter['types'] = ['spirit', 'ultimate', 'brave'];
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const L23 = [2, 3];
const U345 = [3, 4, 5];
const U45 = [4, 5];
const NO = { label: 'ไม่ใช้', steps: [] as Step[] };
const NEXT_GEN = 'รุ่นใหม่';
const REBORN = 'ร่างคืนจุติ';
const VOID_GOD = 'เทพสมิง';
const INSECT_MAN = 'มนุษย์แมลง';
const FANTASY_BEAST = 'สัตว์มายา';
/** 楽族 = คนธรรพ์ (เจ้าของโปรเจกต์กำหนด) */
const MUSIC = 'คนธรรพ์';
const ULT: CardFilter['types'] = ['ultimate'];
const NEXUS: CardFilter = { types: ['nexus'] };
const READY_NEXUS: Condition = { allyHas: { types: ['nexus'], state: 'refresh' } };
const HAS_SB: CardFilter = { textIncludes: ['Summon Bolt'] };
/** การ์ดสปิริตในมือเผ่าเดียวกับสปิริตนี้ คอสต์เป็นค่าในนี้ */
const boltFilter = (costs: number[]): CardFilter => ({ types: ['spirit'], costIn: costs, sameFamilyAs: 'self' });
/** Summon Bolt: คอสต์ a/b "เมื่อสปิริตนี้โจมตี/ป้องกัน": เมื่อจบการต่อสู้ ทำลายสปิริตนี้ เพื่ออัญเชิญสปิริตเผ่าเดียวกันคอสต์ a หรือ b จากมือไม่จ่ายคอสต์ (แบบ BS19) */
const summonBolt = (levels: number[], costs: number[]) => ({
  kind: 'trigger' as const,
  on: ['attack', 'block'] as ('attack' | 'block')[],
  levels,
  steps: [
    {
      do: 'atBattleEnd' as const,
      steps: [
        {
          do: 'chooseOne' as const,
          options: [
            {
              label: `Summon Bolt: ทำลายสปิริตนี้ เพื่ออัญเชิญสปิริตคอสต์ ${costs.join('/')} เผ่าเดียวกันจากมือไม่จ่ายคอสต์`,
              // BS27 บาร์บารอส: จากแทรชก็ได้ (engine เติมตัวเลือกให้เอง)
              if: { all: [{ selfCoresAtLeast: 1 }, { summonBoltCandidate: boltFilter(costs) }] } as Condition,
              steps: [{ do: 'destroySelf' } as Step, { do: 'summonFromHandFree', filter: boltFilter(costs), summonBolt: true } as Step],
            },
            {
              label: `Summon Bolt: อัญเชิญสปิริตคอสต์ ${costs.join('/')} เผ่าเดียวกันจากมือไม่จ่ายคอสต์`,
              if: { all: [{ summonBoltAfterBattleLoss: true }, { summonBoltCandidate: boltFilter(costs) }] } as Condition,
              steps: [{ do: 'summonFromHandFree', filter: boltFilter(costs), summonBolt: true } as Step],
            },
            NO,
          ],
        },
      ],
    },
  ],
});
/** Assault: N "เมื่อสปิริตนี้โจมตี": เทิร์นละไม่เกิน N ครั้ง เสื่อมสภาพเน็กซัสเรา 1 ใบ เพื่อฟื้นสภาพ (แบบ BS12) */
const assault = (levels: number[], n: number) => ({
  kind: 'trigger' as const,
  on: 'attack' as const,
  levels,
  steps: [
    may(
      `[Assault: ${n}] เสื่อมสภาพเน็กซัสเรา 1 ใบ: ฟื้นสภาพสปิริตนี้`,
      [{ do: 'markOnce', key: 'assault' }, { do: 'exhaustOwn', filter: { types: ['nexus'], state: 'refresh' } }, { do: 'refreshSelf' }, { do: 'assaultFired' }],
      { all: [{ usedFewerThan: { key: 'assault', max: n } }, { selfExhausted: true }, READY_NEXUS] },
    ),
  ],
});
const QUICK = { kind: 'quick' as const };
const draw = (count = 1): Step => ({ do: 'draw', count });
const destroy = (filter: CardFilter, count?: number): Step => ({ do: 'destroyChosenOpponent', filter, ...(count ? { count } : {}) });
const exhaust = (count = 1, filter: CardFilter = { types: SPIRIT }): Step => ({ do: 'exhaustOpponent', count, filter });
const braved: Condition = { selfBraved: true };
const rush = (color: Color, n = 1): Condition => ({ rush: { color, count: n } });

const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', ...(cond ? { if: cond } : {}), options: [{ label, steps }, NO] });
const when = (cond: Condition, steps: Step[], elseSteps?: Step[]): Step => ({ do: 'when', if: cond, steps, ...(elseSteps ? { else: elseSteps } : {}) });
/** U Trigger เมื่ออัลติเมทนี้โจมตี */
const uTrigger = (levels: number[], then: Step[]) => ({ kind: 'trigger' as const, on: 'attack' as const, levels, steps: [{ do: 'uTrigger' as const, then }] });
const doubleUTrigger = (levels: number[], then: Step[]) => ({ kind: 'trigger' as const, on: 'attack' as const, levels, steps: [{ do: 'uTrigger' as const, double: true as const, then }] });
/** [รวมร่าง] เมื่อสปิริตนี้โจมตีขณะรวมร่าง */
const bravedAttack = (levels: number[], steps: Step[]) => ({ kind: 'trigger' as const, on: 'attack' as const, levels, if: braved, steps });
/** "สีและเจ็มของสปิริตนี้ถือว่าเป็นสี…ด้วย" */
const alsoColor = (levels: number[], ...colors: Color[]): ScriptAbility[] => [
  ...colors.map((color) => ({ kind: 'colorAlso' as const, levels, color })),
  ...colors.map((color) => ({ kind: 'symbolAlsoColor' as const, levels, color })),
];
/** เทิร์นละ 1 ครั้ง: ทำ steps แล้วจดว่าใช้แล้ว */
const oncePerTurn = (key: string, steps: Step[]): Step => when({ usedFewerThan: { key, max: 1 } }, [{ do: 'markOnce', key }, ...steps]);
/** แอทแท็คสเต็ปของเรา: เมื่อ U Trigger ของเราถูก Guard → นำการ์ดสปิริตสีนี้คอสต์ไม่เกิน 3 จากแทรชขึ้นมือ (อัลติเมท "รุ่นใหม่" BS27) */
const guardedReturn = (levels: number[], color: Color) => ({
  kind: 'trigger' as const,
  on: 'uTriggerGuarded' as const,
  ownTurnOnly: true as const,
  attackStepOnly: true as const,
  levels,
  steps: [{ do: 'returnFromTrash' as const, filter: { types: SPIRIT, color, maxCost: 3 } }],
});

export const BS21_SCRIPTS: Record<string, CardScript> = {
  // ---------------------------------------------------------------- เขียว (BS27)
  มังกูสซอร์ด: [{ kind: 'trigger', on: 'uTriggerGuarded', ownTurnOnly: true, attackStepOnly: true, levels: ALL2, steps: [exhaust()] }],
  'วิหคลมตะวันตก ซีฟัลคอน': [
    QUICK,
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [when({ attackStep: true }, [may('ดูการ์ดใบบนสุดเด็คคู่แข่ง', [{ do: 'peekOpponentDeckTop' }])])] },
  ],
  'วิหคเทพ ฮันซา': [
    { kind: 'summonSymbol', levels: ALL2, filter: { types: ['ultimate'] }, color: 'green', count: 1 },
    { kind: 'trigger', on: 'allySummoned', subject: { types: ['ultimate'], family: REBORN }, levels: [2], steps: [{ do: 'voidCore', to: 'subject', count: 1 }] },
  ],
  'นักมวยเกราะ มุกุริ': [
    // เฉพาะเอฟเฟกต์ของสปิริต/เมจิคของคู่แข่ง (เบรฟ/อัลติเมท/เน็กซัส ยังนำกลับได้)
    { kind: 'bounceImmuneAllies', levels: ALL3, filter: { types: SPIRIT, anyOf: [{ color: 'red' }, { color: 'green' }] }, fromTypes: ['spirit', 'magic'] },
    { kind: 'opponentNoRefresh', levels: ALL3, if: { attackStep: true }, filter: { types: SPIRIT, minCost: 5 }, anyRefresh: true, bothSides: true },
  ],
  'ลูริ-โอสะ แห่งดาบเซ็กซ์แทนท์': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL2,
      steps: [
        // สปิริตสีแดง 2 ตัว (คนละตัว · Lv2 ตัวนี้ถือว่าเป็นสีแดงด้วย = นับเป็นเป้าได้)
        { do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT, color: 'red' } },
        { do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT, color: 'red' }, notChosen: true },
      ],
    },
    alsoColor([2], 'red'),
    { kind: 'handImmune', levels: [2] },
  ],
  'แม่ทัพเทพคราม ลาพิสจากัวร์': [
    { kind: 'handCostSet', levels: ALL2, filter: { types: ['ultimate'], family: VOID_GOD }, cost: 5, if: { ownMainStep: true } },
    { kind: 'trigger', on: 'allyAttackHitLife', subject: { types: ['ultimate'] }, ownTurnOnly: true, levels: [2], steps: [{ do: 'refreshSelf' }] },
  ],
  'อาโอกามิ แห่งสี่เกราะสวรรค์': [
    { kind: 'handCostSet', levels: [], self: true, filter: {}, cost: 3, if: { lifeAtMost: 3 } },
    { kind: 'trigger', on: 'attack', levels: [2], steps: [{ ...exhaust(), per: { allies: { types: SPIRIT, family: INSECT_MAN } } } as Step] },
  ],
  'จักรพรรดิเปลือกทอง โรเซนเบิร์ก': [
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [{ do: 'voidCore', to: 'self', count: 3 }] },
    { kind: 'trigger', on: 'attack', levels: L23, steps: [{ do: 'buffSelf', amount: 10000, untilBattleEnd: true }, when(rush('red', 2), [draw(2)])] },
  ],
  ชวาเลียนฮัสกี้: [guardedReturn(U345, 'green'), uTrigger(U45, [{ do: 'voidCore', to: 'self', count: 2 }])],
  'อัลติเมท โฮโอกะ': [
    { kind: 'trigger', on: 'summon', levels: [3, 4], steps: [exhaust(3), { do: 'opponentNoBurstThisTurn' }] },
    uTrigger([4], [exhaust(), { do: 'opponentNoBurstThisTurn' }]),
  ],
  'เกราะดาวขาว ซิกนัสวิง': [
    { kind: 'triggerCounter', levels: [], steps: [{ do: 'refreshAllAllies', filter: { types: SPIRIT } }, { do: 'guardUTriggerIf', filter: { types: ['spirit'] } }] },
    { kind: 'trigger', on: 'attack', granted: true, levels: [], steps: [exhaust()] },
  ],
  'เกราะดาวเมษ เบรฟแอรีส': [
    { kind: 'summonExhausted', levels: [], filter: { types: ['ultimate'] }, granted: true },
    { kind: 'trigger', on: ['attack', 'block'], granted: true, levels: [], steps: [{ do: 'battleNoBurst' }] },
  ],
  ป่าแห่งสายลมไม่หยุดพัด: [
    { kind: 'coreStepDraw', levels: ALL2 },
    { kind: 'trigger', on: 'endStep', ownTurnOnly: true, levels: [2], steps: [{ do: 'refreshAllAllies', filter: { types: ['ultimate'], family: NEXT_GEN } }] },
  ],
  เบิร์ดวินด์: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, color: 'green' } }, when(rush('red'), [destroy({ types: SPIRIT, maxBp: 4000 })])],
    },
  ],
  'หมาป่าเทพ เทมเพสเตอร์': [
    {
      kind: 'trigger',
      on: 'uTriggerGuarded',
      subject: { card: { types: ['ultimate'], family: NEXT_GEN } },
      ownTurnOnly: true,
      attackStepOnly: true,
      levels: U345,
      steps: [oncePerTurn('tempester', [{ do: 'opponentLifeToReserve', count: 1 }])],
    },
    doubleUTrigger(U45, [
      { ...exhaust(), per: { uTriggerHits: true } } as Step,
      when({ uTriggerHitsAtLeast: 2 }, [{ do: 'atBattleEnd', steps: [{ do: 'opponentLifeToReserve', count: 1, to: 'void' }] }]),
    ]),
  ],
  // ---------------------------------------------------------------- เหลือง (BS27)
  ชินริว: [
    { kind: 'summonSymbol', levels: ALL3, filter: { types: ULT }, color: 'yellow', count: 1 },
    { kind: 'trigger', on: 'destroyedByOpponent', levels: L23, steps: [draw()] },
  ],
  โชโกดรา: [alsoColor(ALL3, 'red')],
  เคปเพนตัน: [
    { kind: 'staticBp', levels: ALL2, if: { ownAttackStep: true }, scope: { own: { types: SPIRIT, nameIncludes: ['เพนตัน'] } }, amount: 2000 },
    // อัลติเมทที่ U Trigger ถูก Guard = ผู้โจมตีของการต่อสู้นี้
    { kind: 'trigger', on: 'uTriggerGuarded', ownTurnOnly: true, attackStepOnly: true, levels: [2], steps: [{ do: 'battleUnblockable', by: 'ultimates' }] },
  ],
  เรคิ: [
    // Holy Life: การโจมตีของสปิริตนี้ทำให้ไลฟ์คู่แข่งลดลง → คอร์วอยด์วางไลฟ์เรา
    { kind: 'trigger', on: 'attackHitLife', levels: ALL3, steps: [{ do: 'gainLifeFromVoid', count: 1 }] },
    { kind: 'trigger', on: 'allyAttackHitLife', subject: { card: { types: SPIRIT, textIncludes: ['Spirit Soul'] } }, ownTurnOnly: true, levels: [3], steps: [{ do: 'gainLifeFromVoid', count: 1 }] },
  ],
  'นักบุญน้อย โรเมด้า': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL3,
      // "ทิ้ง…เพื่อจั่ว" (ไม่มี "สามารถ") = ทำเมื่อมีเมจิคในมือ · เทิร์นละ 1 ครั้ง
      steps: [when({ handHas: { types: ['magic'] } }, [oncePerTurn('romeda', [{ do: 'discard', count: 1, filter: { types: ['magic'] } }, draw(2)])])],
    },
    { kind: 'grantTriggerCounterMagic', levels: [3], if: { attackStep: true }, steps: [{ do: 'guardUTriggerIf', filter: { color: 'yellow' } }] },
  ],
  'ทหารรับจ้างภูต ดอลลี่': [
    { kind: 'coreRemovalImmune', levels: ALL2, filter: { types: SPIRIT, color: 'yellow' } },
    { kind: 'bpStayExhausted', levels: ALL2, if: { attackStep: true }, filter: { types: SPIRIT, family: MUSIC }, vsUltimate: true },
  ],
  'แม่ทัพเทพกล้า โอริวโต': [
    { kind: 'handCostSet', levels: ALL3, filter: { types: ULT, family: VOID_GOD }, cost: 5, if: { ownMainStep: true } },
    { kind: 'levelLifeShield', levels: L23, if: { all: [{ oppTurn: true }, { attackStep: true }] }, spiritLevel: 1, ultLevel: 3 },
  ],
  'เคาน์เตสนักร้อง โคโค่': [
    { kind: 'handCostSet', levels: [], self: true, filter: {}, cost: 4, if: { allyHas: { types: ULT } } },
    { kind: 'trigger', on: 'allyUTriggerHit', subject: { card: { types: ULT, minCost: 8 } }, ownTurnOnly: true, attackStepOnly: true, levels: ALL2, steps: [draw()] },
    { kind: 'costBoost', levels: [2], if: { ownAttackStep: true }, filter: { types: ULT, color: 'yellow' }, amount: 2 },
  ],
  'อัครเทวดา ปาฟาเอล': [
    guardedReturn(U345, 'yellow'),
    { kind: 'trigger', on: 'block', levels: U45, steps: [{ do: 'uTrigger', then: [draw(), { do: 'voidCore', to: 'reserve', count: 1 }] }] },
  ],
  'อัลติเมท สฟิงค์ครอส': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: U345,
      steps: [
        may(
          `อัญเชิญการ์ดสปิริต/อัลติเมทเผ่า [${VOID_GOD}]/[${FANTASY_BEAST}] จากมือโดยไม่จ่ายคอสต์`,
          [{ do: 'summonFromHandFree', filter: { types: ['spirit', 'ultimate'], anyOf: [{ family: VOID_GOD }, { family: FANTASY_BEAST }] } }],
          { handHas: { types: ['spirit', 'ultimate'], anyOf: [{ family: VOID_GOD }, { family: FANTASY_BEAST }] } },
        ),
      ],
    },
    uTrigger(U45, [{ do: 'returnFromTrash', filter: { color: 'yellow' } }]),
  ],
  'เกราะดาวสวรรค์ บลองเพกาซัส': [
    { kind: 'trigger', on: 'attack', granted: true, levels: [], steps: [{ do: 'debuffChosenOpponent', amount: 5000, filter: { types: SPIRITISH }, untilBattleEnd: true }] },
  ],
  'เกราะดาวเมถุน เบรฟเจมินี': [
    { kind: 'trigger', on: 'lifeLost', granted: true, oppTurnOnly: true, attackStepOnly: true, levels: [], if: { battleAttacker: { types: SPIRIT } }, steps: [draw()] },
    { kind: 'trigger', on: 'lifeLost', granted: true, oppTurnOnly: true, attackStepOnly: true, levels: [], if: { battleAttacker: { types: ULT } }, steps: [draw(2)] },
  ],
  หอดูดาว: [
    { kind: 'summonConditionPseudo', levels: ALL2, if: { ownMainStep: true }, count: 2, color: 'yellow', cost: 1 },
    {
      kind: 'trigger',
      on: 'allyUTriggerHit',
      subject: { card: { types: ULT, anyOf: [{ color: 'red' }, { color: 'yellow' }] } },
      ownTurnOnly: true,
      attackStepOnly: true,
      levels: [2],
      steps: [draw()],
    },
  ],
  ดีเฟนส์เนบิวลา: [
    { kind: 'triggerCounter', levels: [], steps: [{ do: 'debuffChosenOpponent', amount: 10000, filter: { types: ULT, inBattle: true }, untilBattleEnd: true }] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'levelOneChosenThisTurn', filter: { types: SPIRIT } }] },
  ],
  'อัลติเมท ลีน': [
    {
      kind: 'trigger',
      on: 'attack',
      levels: U345,
      steps: [
        {
          do: 'uTrigger',
          double: true,
          then: [
            { do: 'disableChosenOpponent', filter: { types: SPIRITISH }, blockOnly: true, per: { uTriggerHits: true } } as Step,
            when({ uTriggerHitsAtLeast: 2 }, [{ do: 'bpStayThisTurn', filter: { types: ULT } }]),
          ],
        },
      ],
    },
    { kind: 'extraSymbol', levels: [5], color: 'yellow', count: 1 },
  ],
  // ---------------------------------------------------------------- ฟ้า (BS27)
  'หมอเรือยักษ์ กอร์ดอน': [summonBolt(ALL2, [3, 4])],
  แอมโมดรา: [
    // "ในการต่อสู้นี้" → ใช้ Lv สูงสุดในเทิร์นนี้ (อัลติเมทที่ U Trigger ถูก Guard = ผู้โจมตี)
    { kind: 'trigger', on: 'uTriggerGuarded', ownTurnOnly: true, attackStepOnly: true, levels: ALL3, steps: [{ do: 'maxLevelThisTurn', target: 'subject' }] },
  ],
  'ทหารกายกรรม ฟ็อก': [
    { kind: 'trigger', on: 'summon', levels: ALL2, steps: [{ do: 'voidCore', to: 'ally', count: 1, filter: NEXUS }, { do: 'voidCore', to: 'ally', count: 1, filter: NEXUS, notChosen: true }] }, // 2 ใบคนละใบ
  ],
  'อัศวินมนุษย์สัตว์ วอเตอร์บัค': [
    { kind: 'trigger', on: 'summon', levels: ALL2, steps: [destroy({ types: SPIRIT, hasBraves: true, maxCost: 8 })] },
    { kind: 'trigger', on: 'attack', levels: [2], steps: [{ do: 'buffSelf', amount: 3000, untilBattleEnd: true }] },
  ],
  'ยักษ์เคราแดง บาร์บารอส': [
    { kind: 'summonBoltFromTrash', levels: ALL3 },
    { kind: 'effectDestroyStay', levels: L23 },
  ],
  'แม่ทัพเทพสมุทร เอเลแฟนเดอร์': [
    { kind: 'handCostSet', levels: ALL2, filter: { types: ULT, family: VOID_GOD }, cost: 5, if: { ownMainStep: true } },
    { kind: 'maxLevelAllies', levels: [2], filter: { types: ULT, family: VOID_GOD }, ownAttackStepOnly: true },
  ],
  'แม่ทัพวายุ เอริกิวโอส': [
    { kind: 'trigger', on: 'summon', levels: ALL2, steps: [draw(2), { do: 'discard', count: 2 }] },
    summonBolt(ALL2, [2, 6]),
  ],
  'ยักษ์เทพ เคเฟอุส': [
    assault(ALL3, 1),
    { kind: 'trigger', on: 'allyAssaultNexus', ownTurnOnly: true, levels: L23, steps: [destroy(NEXUS)] },
  ],
  'แม่ทัพสัตว์ ชีดัส': [guardedReturn([3, 4], 'blue'), uTrigger([4], [{ do: 'nextAttackerCostBoost', filter: { types: ULT, family: NEXT_GEN }, amount: 2 }])],
  'อัลติเมท ฟีนิกซ์โกเล็ม': [
    { kind: 'trigger', on: 'summon', levels: U345, steps: [{ do: 'peekHandDiscard', count: 1, filter: { types: ['magic'] } }] },
    uTrigger(U45, [destroy({ types: SPIRIT, maxCost: 11 }), when({ destroyedBravedByThis: true }, [{ do: 'opponentLifeToReserve', count: 1 }])]),
  ],
  'เกราะดาวสุนัข โทสะซิริอุส': [
    {
      kind: 'trigger',
      on: 'attack',
      granted: true,
      levels: [],
      steps: [may('ทำลายสปิริตคอสต์ไม่เกิน 3 ของคู่แข่ง 1 ตัว: นำคอร์จากวอยด์ 1 เม็ดวางบนสปิริตนี้', [destroy({ types: SPIRIT, maxCost: 3 }), { do: 'voidCore', to: 'self', count: 1 }], { opponentHas: { types: SPIRIT, maxCost: 3 } })],
    },
  ],
  'เมืองท่าทหาร ออสเทีย': [
    { kind: 'noSummonTriggers', levels: ALL2, all: true },
    {
      kind: 'activated',
      levels: [2],
      timing: 'attackFlash',
      label: 'ส่งคอร์บนเน็กซัสนี้ 1 เม็ดไปแทรช: เน็กซัสนี้ฟื้นสภาพ',
      maxPerTurn: 1,
      if: { all: [{ ownAttackStep: true }, { selfExhausted: true }, { selfCoresAtLeast: 1 }] },
      steps: [{ do: 'selfCoresToTrash', count: 1 }, { do: 'refreshSelf' }],
    },
  ],
  ภูเขาสัตว์ร้าย: [
    { kind: 'staticBp', levels: ALL2, if: { attackStep: true }, scope: { own: { types: SPIRIT, anyOf: [{ textIncludes: ['Assault'] }, HAS_SB] } }, amount: 2000 },
    {
      kind: 'trigger',
      on: 'allyAttack',
      subject: { card: { types: SPIRIT, ...HAS_SB } },
      ownTurnOnly: true,
      levels: [2],
      steps: [
        may(
          '[Assault: 1 จากภูเขาสัตว์ร้าย] เสื่อมสภาพเน็กซัสเรา 1 ใบ: ฟื้นสภาพสปิริตที่โจมตี',
          [{ do: 'markOnce', key: 'assault-bm', subject: true }, { do: 'exhaustOwn', filter: { types: ['nexus'], state: 'refresh' } }, { do: 'refreshSubject' }, { do: 'assaultFired' }],
          { all: [{ subjectUsedFewerThan: { key: 'assault-bm', max: 1 } }, READY_NEXUS] },
        ),
      ],
    },
  ],
  แมดโอเปอเรชัน: [
    { kind: 'triggerCounter', levels: [], steps: [{ do: 'opponentDiscardTo', keep: 2 }, { do: 'guardUTriggerIf', filter: { color: 'blue' } }] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'levelPlusThisTurn', filter: { types: SPIRIT }, amount: 1 }] },
  ],
  'จอมพลเรือ คลอเดียส': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL3,
      steps: [{ do: 'destroyAllOpponent', filter: { types: SPIRIT, maxCost: 4 } }, { do: 'voidCore', to: 'self', count: 1, per: { destroyedByThis: true } }],
    },
    assault(ALL3, 1),
    { kind: 'trigger', on: 'attack', levels: L23, steps: [{ do: 'opponentMagicBanThisBattle', filter: { types: ['magic'], costIn: [3, 4] } }] },
  ],
  'เกราะดาวตุลย์ เบรฟลิบรา': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: [1],
      steps: [may('วางการ์ดเน็กซัสจากมือ/แทรชโดยไม่จ่ายคอสต์', [{ do: 'summonFreeHandOrTrash', filter: NEXUS, max: 1 }], { any: [{ handHas: NEXUS }, { trashHas: NEXUS }] })],
    },
    {
      kind: 'trigger',
      on: 'attack',
      granted: true,
      levels: [],
      steps: [{ do: 'mill', count: 1 }, when({ milledByThisMatch: { types: ['spirit', 'ultimate'] } }, [{ do: 'refreshSelf' }])],
    },
  ],
};

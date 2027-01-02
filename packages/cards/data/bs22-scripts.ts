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
/** 機獣 */
const MECH = 'สมิงจักรกล';
/** 魔影 */
const SHADOW = 'เงามาร';
/** 四甲天 (ชื่อการ์ด) */
const SHIKOTEN = 'สี่เกราะสวรรค์';
/** 星将 */
const STAR_GENERAL = 'ขุนพลดวงดาว';
/** 剣獣 */
const SWORD_BEAST = 'ศาสตราสมิง';
/** 殻人 */
const INSECTOID = 'มนุษย์แมลง';
/** 詩姫 */
const DIVA = 'ดีว่า';
/** 想獣 */
const IMAGINARY = 'สัตว์มายา';
/** 極竜 */
const ULT_DRAGON = 'สุดยอดมังกร';
/** 新生 */
const REBORN = 'ร่างคืนจุติ';
const SHINY = 'ไชนี่ฮาร์ท';
/** 闘神 */
const WARRIOR_SPIRIT = 'วิญญาณนักรบ';
const READY_NEXUS: Condition = { allyHas: { types: ['nexus'], state: 'refresh' } };
/** Summon Bolt: คอสต์ a/b "เมื่อสปิริตนี้โจมตี/ป้องกัน": เมื่อจบการต่อสู้ ทำลายสปิริตนี้ เพื่ออัญเชิญสปิริตเผ่าเดียวกันคอสต์ a หรือ b จากมือไม่จ่ายคอสต์ (แบบ BS21) */
const boltFilter = (costs: number[]): CardFilter => ({ types: ['spirit'], costIn: costs, sameFamilyAs: 'self' });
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
const ABSOLUTE = 'แอปโซลูท';
/** สปิริตที่มี Poison Blade */
const HAS_POISON: CardFilter = { textIncludes: ['Poison Blade'] };
/** Poison Blade : N เมื่อสปิริตนี้โจมตี/ป้องกัน */
const poisonBlade = (levels: number[], n: number) => ({ kind: 'trigger' as const, on: ['attack', 'block'] as ('attack' | 'block')[], levels, steps: [{ do: 'poisonBlade' as const, count: n }] });
/** Ultra Shield ตามสี: ไม่รับผลเอฟเฟกต์สปิริต/อัลติเมท/เน็กซัส/เมจิค (เบรฟของคู่แข่ง = สปิริต) */
const SHIELD_TYPES: ('spirit' | 'ultimate' | 'nexus' | 'magic')[] = ['spirit', 'ultimate', 'nexus', 'magic']; // Ultra Shield ไม่เขียนเบรฟ = ไม่กันเอฟเฟกต์ของเบรฟ (คู่มือทางการ Q&A เบรฟ Q2)
const heavyShield = (levels: number[], colors: ('red' | 'purple' | 'green' | 'white' | 'yellow' | 'blue')[]) => ({ kind: 'effectImmune' as const, levels, scope: 'self' as const, colors, types: SHIELD_TYPES });
const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', ...(cond ? { if: cond } : {}), options: [{ label, steps }, NO] });

const when = (cond: Condition, steps: Step[], elseSteps?: Step[]): Step => ({ do: 'when', if: cond, steps, ...(elseSteps ? { else: elseSteps } : {}) });
const draw = (count = 1): Step => ({ do: 'draw', count });
const destroyBp = (maxBp: number, types: CardFilter['types'] = SPIRIT, count?: number): Step => ({ do: 'destroyChosenOpponent', filter: { types, maxBp }, ...(count ? { count } : {}) });
const destroyNexus = (count?: number): Step => ({ do: 'destroyChosenOpponent', filter: NEXUS, ...(count ? { count } : {}) });
const rush = (color: 'green', n = 1): Condition => ({ rush: { color, count: n } });
const rushOf = (color: 'red' | 'green' | 'white' | 'yellow' | 'blue' | 'purple', n = 1): Condition => ({ rush: { color, count: n } });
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
      steps: [{ do: 'trashOwnBurst', any: true }, destroyNexus()],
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
      steps: [{ do: 'mustBlock' }, when(rush('green', 1), [{ do: 'voidCore', to: 'self', count: 1 }]), { do: 'battleRushWhile', color: 'green', effect: 'noBurst', count: 2 }],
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
  // ---------------- ขาว: สปิริต
  'เมคาโอโค โจ': [{ kind: 'indestructible', levels: ALL2, if: BURST_SET }],
  'รีดดิ้ง โอริกซ์': [
    { kind: 'summonSymbol', levels: ALL3, filter: { types: ['ultimate'] }, color: 'white', count: 1 },
    // "白以外の" = การ์ดที่ไม่มีสีขาว (การ์ดหลายสีที่มีขาวด้วยไม่นับ)
    {
      kind: 'extraSteps',
      levels: L23,
      if: { not: { allyHas: { types: ['spirit', 'ultimate', 'brave', 'nexus'], notColors: ['white'] } } },
      steps: ['draw'],
      once: 'turn',
    },
  ],
  เมคาทริส: [
    heavyShield(ALL2, ['red', 'purple', 'blue']),
    { kind: 'trigger', on: 'endStep', levels: [2], steps: [{ do: 'refreshAllAllies', filter: { types: SPIRITISH, family: MECH } }] },
  ],
  'เทพรวมร่างโชคชะตา นอร์น': [
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [{ do: 'voidCore', to: 'ally', count: 1, filter: { types: ['ultimate'], color: 'white' } }] },
    { kind: 'shieldsFrom', levels: L23, filter: { types: SPIRIT, nameIncludes: ['เทพธิดาโชคชะตา'] } },
  ],
  'สไตรค์เวิร์ม-เลโอ รีเบิร์ส': [
    { kind: 'trigger', on: 'allyDestroyed', subject: { types: SPIRIT }, levels: ALL2, oppTurnOnly: true, attackStepOnly: true, steps: [{ do: 'refreshSelf' }] },
    { kind: 'staticBp', levels: [2], if: BURST_SET, scope: { self: true }, amount: 5000 },
  ],
  นอยซี่เรเวน: [
    {
      kind: 'burst',
      on: 'afterLifeLost',
      steps: [{ do: 'summonThisFree' }, may('เซ็ทการ์ดที่มีเอฟเฟกต์เบิร์สในมือ 1 ใบ', [{ do: 'setBurstFromHand' }], { handHas: { hasBurst: true } })],
    },
    { kind: 'trigger', on: 'summon', levels: ALL2, steps: [{ do: 'bounceOpponent', filter: { types: SPIRIT } }] },
    heavyShield([2], ['red']),
  ],
  'เครื่องจักรลาดตระเวนหนัก พีค็อกครูเซอร์': [
    {
      kind: 'burst',
      on: 'afterAllyDestroyedByOpponent',
      steps: [
        may(
          'เปิดการ์ดจากบนสุดเด็ค 3 ใบ: อัญเชิญการ์ดสปิริต/อัลติเมทเผ่า [สมิงจักรกล] ในนั้นไม่จ่ายคอสต์ (ที่เหลือลงแทรช)',
          [{ do: 'revealSummon', count: 3, filter: { types: ['spirit', 'ultimate'], family: MECH }, max: null, rest: 'trash' }],
          { deckAtLeast: 1 },
        ),
        { do: 'summonThisFree' },
      ],
    },
    {
      kind: 'trigger',
      on: 'allyBlocked',
      subject: { types: ['ultimate'], family: MECH },
      blocker: { types: ['ultimate'] },
      levels: [2],
      ownTurnOnly: true,
      attackStepOnly: true,
      steps: [{ do: 'refreshSubject' }],
    },
  ],
  'แทงค์ โมบิล เมาส์': [
    { kind: 'burst', on: 'afterOpponentHandIncreased', steps: [{ do: 'bounceOpponent', filter: { types: SPIRIT }, to: 'deckTop' }, { do: 'summonThisFree' }] },
    { kind: 'effectDestroyStay', levels: [2], fromTypes: ['ultimate'], may: true },
  ],
  'เทพจักรกลดาวมาร โลกิ': [
    {
      kind: 'burst',
      on: 'afterAllyDestroyedByOpponent',
      steps: [
        when({ lifeAtMost: 3 }, [{ do: 'opponentTotalBp', maxTotal: 8, action: 'deckBottom', metric: 'cost', filter: { types: SPIRITISH } }, { do: 'summonThisFree' }]),
      ],
    },
    { kind: 'effectImmune', levels: L23, scope: 'self', ownColors: true, types: SHIELD_TYPES },
  ],

  // ---------------- ขาว: อัลติเมท
  'อัลติเมท เจโรนิมอนด์': [
    { kind: 'noMill', levels: U34 },
    { kind: 'trigger', on: 'oppAttackStepStart', levels: [4], steps: [{ do: 'uTrigger', then: [{ do: 'immuneAlliesThisTurn', fromTypes: ['magic'], targets: 'ultimate' }] }] },
  ],
  'สวรรค์เหล็กกล้า โกลเด้นบัฟฟาโล่': [
    { kind: 'uHand', levels: U345, color: 'white' },
    { kind: 'trigger', on: 'block', levels: [4, 5], steps: [{ do: 'bounceOpponent', filter: { types: SPIRIT } }] },
  ],
  'สมิงจักรกลรุ่นใหม่ บลิซซา-ไลก้า': [
    { kind: 'burst', on: 'afterOpponentAttack', steps: [when({ lifeAtMost: 3 }, [{ do: 'bounceOpponent', filter: { types: SPIRIT }, to: 'deckTop' }, { do: 'summonThisFree' }])] },
    [
      uTrigger([4, 5], [{ do: 'battleUnblockable', by: 'spirits' }]),
      // U Trigger ฮิตในการต่อสู้นี้: เทิร์นละ 1 ครั้ง ลดไลฟ์คู่แข่งแล้วฟื้นสภาพ
      {
        kind: 'trigger',
        on: 'attackHitLife',
        levels: [4, 5],
        if: { all: [{ battleUTriggerHit: true }, { usedFewerThan: { key: 'bliza-refresh', max: 1 } }] },
        steps: [{ do: 'markOnce', key: 'bliza-refresh' }, { do: 'refreshSelf' }],
      },
    ],
  ],

  // ---------------- ขาว: เน็กซัส
  ทุ่งหญ้าเหล็กกล้าซิกซาร์ล: [
    {
      kind: 'drawStep',
      levels: ALL2,
      extraDraw: [],
      before: [
        may(
          'แทนการจั่ว: เปิดการ์ดใบบนสุดเด็ค 1 ใบ (เผ่า [สมิงจักรกล] = คอร์วอยด์ 1 เม็ดไปรีเสิร์ฟ) แล้วนำขึ้นมือ',
          [{ do: 'revealTopIf', filter: { family: MECH }, then: [{ do: 'voidCore', to: 'reserve', count: 1 }] }, { do: 'addDrawStepDraw', amount: 0, replace: true }],
          { all: [{ deckAtLeast: 1 }, { not: { drawStepReplaced: true } }] },
        ),
      ],
    },
    { kind: 'trigger', on: 'allyBurstActivated', levels: [2], steps: [{ do: 'refreshChosenAlly', filter: { types: ['ultimate'], family: MECH } }] },
  ],

  // ---------------- ขาว: เมจิค
  มิสต์บาราจ: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [when(BURST_SET, [{ do: 'noLifeDamageChosen', count: 1, filter: { types: SPIRITISH } }], [{ do: 'noLifeDamageChosen', count: 1, filter: { types: SPIRIT } }])],
    },
  ],
  ชัตเอาท์: [
    { kind: 'triggerCounter', levels: [], steps: [{ do: 'guardUTriggerIf', filter: { color: 'white' } }] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'endAttackStepAfterBattle' }] },
  ],
  // ---------------- ม่วง: สปิริต
  'ลีฟวิ่ง การ์กอยล์': [
    { kind: 'braveBanUnder', levels: ALL3 },
    [
      { kind: 'cannotAttack', levels: L23, if: { allyHas: { types: SPIRIT, ...HAS_POISON } } },
      { kind: 'destroyImmune', levels: L23, if: { allyHas: { types: SPIRIT, ...HAS_POISON } }, scope: { self: true } },
      { kind: 'bounceImmuneAllies', levels: L23, if: { allyHas: { types: SPIRIT, ...HAS_POISON } }, filter: { names: ['ลีฟวิ่ง การ์กอยล์'] } },
    ],
  ],
  'ซอมบีสต์ เซเล': [
    {
      kind: 'trigger',
      on: 'destroyedByOpponent',
      levels: ALL2,
      steps: [when(BURST_SET, [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRITISH } }], [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }])],
    },
  ],
  'อัศวินตกสวรรค์ ทามุซ': [{ kind: 'trigger', on: 'summon', levels: ALL2, steps: [draw(1)] }, poisonBlade(ALL2, 1)],
  แฟนทอมฮาวด์: [
    {
      kind: 'activated',
      levels: ALL2,
      timing: 'attackFlash',
      label: 'ทำลายสปิริตนี้: ทำลายเบรฟทั้งหมดของสปิริตรวมร่างของคู่แข่ง 1 ตัว',
      if: { opponentHas: { types: SPIRITISH, hasBraves: true } },
      steps: [{ do: 'destroySelf' }, { do: 'destroyAllOpponentBraves', oneHost: true }],
    },
  ],
  'โบน เดียร์': [{ kind: 'trigger', on: 'destroyedByOpponent', levels: ALL2, steps: [{ do: 'returnFromTrash', filter: { color: 'purple', hasBurst: true } }] }],
  'เจ้าหญิงตกสวรรค์ เอลชา': [
    {
      kind: 'burst',
      on: 'afterLifeLost',
      steps: [{ do: 'summonFromHandFree', filter: { types: ['spirit'], ...HAS_POISON } }, { do: 'summonThisFree' }],
    },
    { kind: 'negateUnderOppAttackStep', levels: L23, filter: { types: SPIRITISH, minUnder: 2 } },
  ],
  จังเกิลโครว์ดีมอน: [
    { kind: 'trigger', on: 'destroyed', levels: ALL3, steps: [draw(1)] },
    { kind: 'replaceDestroy', levels: [3], subject: { self: true }, oppLife: 1, battle: true, state: 'refresh' },
  ],
  'อัศวินตกสวรรค์ ออร์คัส': [
    // "Poison Blade ของสปิริตของเรา" รวมอัลติเมทที่มี Poison Blade (เจ้าของโปรเจกต์กำหนด 86.7.0)
    { kind: 'burst', on: 'afterOpponentAttack', spiritsOnly: false, steps: [{ do: 'summonThisFree' }, { do: 'allyPoisonBlade', count: 3 }] },
    poisonBlade(L23, 1),
  ],
  'มังกรกระดูกดำ ชาโดลการ์': [
    {
      kind: 'burst',
      on: 'afterOpponentSummonEffect',
      steps: [draw(2), when({ lifeAtMost: 3 }, [may('อัญเชิญการ์ดสปิริตนี้ไม่จ่ายคอสต์', [{ do: 'summonThisFree' }])])],
    },
    { kind: 'trigger', on: ['attack', 'block'], levels: [2], steps: [{ do: 'coresOffEveryOpponent' }] },
  ],

  // ---------------- ม่วง: อัลติเมท
  'สวรรค์มืด อิบลีส': [
    { kind: 'trigger', on: 'summon', levels: U345, steps: [draw(1)] },
    { kind: 'uHand', levels: U345, color: 'purple' },
  ],
  'อัลติเมท แลนซ์ล็อต': [
    {
      kind: 'burst',
      on: 'afterAllyDestroyedByOpponent',
      steps: [{ do: 'summonFromTrashFree', filter: { types: ['spirit'], family: SHADOW } }, { do: 'summonThisFree' }],
    },
    {
      kind: 'trigger',
      on: 'oppAttackStepStart',
      levels: [4, 5],
      steps: [{ do: 'uTrigger', then: [{ do: 'opponentCannotAttack', types: SPIRIT, filter: { minUnder: 1 } }] }],
    },
  ],
  'อัลติเมท อาเธอร์': [
    {
      kind: 'burst',
      on: 'afterLifeLost',
      steps: [{ do: 'summonThisFree' }, when({ lifeAtMost: 2 }, [{ do: 'removeOpponentCores', count: 2, filter: { types: SPIRIT }, to: 'void' }])],
    },
    uTrigger([4, 5], [
      { do: 'destroyChosenOpponent', filter: { types: SPIRITISH, state: 'exhausted' } },
      // "ถ้าเอฟเฟกต์นี้ทำลายสปิริตได้" (อัลติเมทไม่นับ)
      { do: 'ifDestroyed', filter: { types: ['spirit', 'brave'], opponent: true }, steps: [{ do: 'opponentLifeToReserve', count: 1 }] },
    ]),
  ],

  // ---------------- ม่วง: เน็กซัส
  สวนสวรรค์ที่สาบสูญ: [
    { kind: 'trigger', on: 'allySummoned', subject: { types: SPIRITISH, card: { hasBurst: true } }, levels: ALL2, steps: [draw(1)] },
    { kind: 'trigger', on: 'allyBurstSet', levels: [2], mainStepOnly: true, steps: [{ do: 'removeOpponentCores', count: 1, untilOne: true, filter: { types: SPIRIT } }] },
  ],

  // ---------------- ม่วง: เมจิค
  เบิร์สเวน่อม: [
    { kind: 'burst', on: 'afterLifeLost', steps: [{ do: 'removeOpponentCores', count: 2, filter: { types: SPIRIT }, to: 'trash' }, { do: 'payToUseFlash' }] },
    { kind: 'burstOnDiscard' },
    { kind: 'magic', timing: 'flash', notMain: true, spiritsOnly: false, steps: [{ do: 'allyPoisonBlade', count: 1 }] }, // รวมอัลติเมท (เหมือนออร์คัส)
  ],
  อัลติเมทเดดลี่: [
    {
      kind: 'magic',
      timing: 'flash',
      noDispersion: true,
      steps: [
        may('ทำลายสปิริตของเรา 2 ตัว: คู่แข่งทำลายอัลติเมทของตัวเอง 1 ตัว', [{ do: 'destroyOwn', filter: { types: SPIRIT } }, { do: 'destroyOwn', filter: { types: SPIRIT } }, { do: 'opponentDestroysOwn', filter: { types: ['ultimate'] } }], {
          all: [{ alliesAtLeast: 2 }, { opponentHas: { types: ['ultimate'] } }],
        }),
        when(BURST_SET, [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxCost: 3, state: 'exhausted' } }]),
      ],
    },
  ],

  // ---------------- เขียว: สปิริต (BS28 · ชุด BS22)
  'เบลด-จี': [{ kind: 'quick' }],
  'คาเมจูจิ แห่งสี่เกราะสวรรค์': [{ kind: 'unlimitedCopies' }, { kind: 'trigger', on: 'summon', levels: ALL2, steps: [{ do: 'voidCore', to: 'self', count: 1 }] }],
  ทานุกริน: [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL2,
      steps: [
        { do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT, color: 'red' } },
        when(rushOf('red'), [destroyNexus()]),
        when(rushOf('red', 2), [destroyBp(4000)]),
      ],
    },
  ],
  ไนฟ์ซิเคดา: [{ kind: 'trigger', on: 'summon', levels: ALL2, steps: [{ do: 'voidCore', to: 'reserve', count: 1 }, when(BURST_SET, [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }])] }],
  'โฮตารุฮิเมะ แห่งสี่เกราะสวรรค์': [{ kind: 'quick' }, { kind: 'blockOpponentBurst', levels: [2], anyTurn: true, if: { allyHas: { nameIncludes: [SHIKOTEN], inBattle: true } } }],
  'แคนเซอร์ด-รีเวิร์ส': [
    { kind: 'trigger', on: 'summon', levels: ALL2, steps: [{ do: 'voidCore', to: 'self', count: 1 }, { do: 'voidCore', to: 'otherAlly', count: 1, filter: { family: STAR_GENERAL } }] },
    {
      kind: 'trigger',
      on: 'allyAttackHitLife',
      subject: { card: { family: STAR_GENERAL, hasBraves: true } },
      levels: [2],
      ownTurnOnly: true,
      steps: [{ do: 'opponentLifeToReserve', count: 1, to: 'trash' }],
    },
  ],
  'ไดโกกุ แห่งสี่เกราะสวรรค์': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL3,
      steps: [may('ทิ้งการ์ดในมือทั้งหมด: จั่วการ์ดเท่ากับจำนวนการ์ดในมือคู่แข่ง', [{ do: 'discardHandDrawOpponentCount' }], { handAtLeast: 1 })],
    },
    { kind: 'replaceDestroy', levels: L23, subject: { nameIncludes: [SHIKOTEN] }, battle: true, state: 'refresh', ownCore: 1, if: { ownAttackStep: true } },
  ],
  ชิวาวังโกะ: [
    {
      kind: 'burst',
      on: 'afterLifeLost',
      steps: [{ do: 'voidCore', to: 'reserve', count: 1 }, when({ allyHas: { types: ['ultimate'], color: 'green' } }, [{ do: 'exhaustOpponent', count: 2, filter: { types: SPIRIT } }]), { do: 'summonThisFree' }],
    },
  ],
  'ไรดีน-วูล์ฟ': [
    {
      kind: 'burst',
      on: 'afterAllyDestroyedByOpponent',
      steps: [
        { do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } },
        { do: 'refreshChosenAlly', filter: { types: ['ultimate'], family: SWORD_BEAST, state: 'exhausted' } },
        { do: 'summonThisFree' },
      ],
    },
    {
      kind: 'trigger',
      on: 'attack',
      levels: L23,
      steps: [
        may('เสื่อมสภาพสปิริตคอสต์ไม่เกิน 4 ของคู่แข่ง 1 ตัว: ฟื้นสภาพสปิริตนี้', [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT, maxCost: 4 } }, { do: 'refreshSelf' }], {
          opponentHas: { types: SPIRIT, maxCost: 4, state: 'refresh' },
        }),
      ],
    },
  ],
  จักรพรรดิเกราะปฐมกาล: [
    {
      kind: 'burst',
      on: 'afterLifeLost',
      steps: [when({ lifeAtMost: 3 }, [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRITISH } }, { do: 'summonThisFree' }])],
    },
    {
      kind: 'trigger',
      on: 'attack',
      levels: [2],
      steps: [
        may(
          'อัญเชิญไม่จ่ายคอสต์การ์ดสปิริตเผ่า [มนุษย์แมลง] ในมือ 1 ใบ: ฟื้นสภาพสปิริตนี้',
          [{ do: 'markOnce', key: 'shikotei' }, { do: 'summonFromHandFree', filter: { types: ['spirit'], family: INSECTOID }, then: [{ do: 'refreshSelf' }] }],
          { all: [{ usedFewerThan: { key: 'shikotei', max: 1 } }, { handHas: { types: ['spirit'], family: INSECTOID } }] },
        ),
      ],
    },
  ],

  // ---------------- เขียว: อัลติเมท
  'อัลติเมท โชคัตสึเรียว': [
    {
      kind: 'burst',
      on: 'afterAllyDestroyedByOpponent',
      steps: [{ do: 'summonThisFree' }, when({ not: { handAtLeast: 3 } }, [{ do: 'exhaustAllOpponent', filter: { types: SPIRIT } }])],
    },
    uTrigger([4], [{ do: 'refreshAllAllies', filter: { types: SPIRIT } }]),
  ],
  'สวรรค์อัสนี ธันเดอร์-วูล์ฟ': [{ kind: 'trigger', on: 'summon', levels: U34, steps: [{ do: 'voidCore', to: 'reserve', count: 2 }] }, { kind: 'uHand', levels: U34, color: 'green' }],
  'อัลติเมท เซย์ริวบิ': [
    { kind: 'quick', intense: 5 },
    { kind: 'trigger', on: ['attack', 'block'], levels: [4], steps: [{ do: 'uTrigger', then: [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRITISH } }] }] },
  ],

  // ---------------- เขียว: เน็กซัส / เมจิค
  ปราสาทสวรรค์เกราะตระหง่าน: [
    {
      kind: 'trigger',
      on: 'startStep',
      levels: ALL2,
      steps: [may('เปิดการ์ดใบบนสุดเด็คของเรา 1 ใบ', [{ do: 'revealSummon', count: 1, filter: { types: ['spirit'], nameIncludes: [SHIKOTEN] }, max: 1, rest: 'top' }], { deckAtLeast: 1 })],
    },
    [
      { kind: 'destroyImmune', levels: [2], if: { allyHas: { types: SPIRIT, nameIncludes: [SHIKOTEN] } }, scope: { self: true } },
      { kind: 'bounceImmuneAllies', levels: [2], if: { allyHas: { types: SPIRIT, nameIncludes: [SHIKOTEN] } }, filter: { names: ['ปราสาทสวรรค์เกราะตระหง่าน'] } },
    ],
  ],
  บีทเทิลสตอร์ม: [
    {
      kind: 'magic',
      timing: 'flash',
      noDispersion: true,
      steps: [
        may(
          'ฟื้นสภาพสปิริตที่มีชื่อ "สี่เกราะสวรรค์" ของเรา 1 ตัว: เสื่อมสภาพสปิริตของคู่แข่ง 1 ตัว',
          [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, nameIncludes: [SHIKOTEN], state: 'exhausted' } }, { do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }],
          { all: [{ allyHas: { types: SPIRIT, nameIncludes: [SHIKOTEN], state: 'exhausted' } }, { opponentHas: { types: SPIRIT, state: 'refresh' } }] },
        ),
        when(BURST_SET, [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, state: 'exhausted' } }]),
      ],
    },
  ],
  ไบน์ดิ้งรูท: [
    { kind: 'burst', on: 'afterOpponentHandIncreased', steps: [{ do: 'opponentDiscards', count: 1, perHandIncrease: true }, { do: 'payToUseFlash' }] },
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'เสื่อมสภาพสปิริตของคู่แข่ง 1 ตัว', if: { opponentHas: { types: SPIRIT, state: 'refresh' } }, steps: [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }] },
            { label: 'เสื่อมสภาพสปิริตคอสต์ไม่เกิน 3 ทั้งหมดของคู่แข่ง', steps: [{ do: 'exhaustAllOpponent', filter: { types: SPIRIT, maxCost: 3 } }] },
          ],
        },
      ],
    },
  ],

  // ---------------- เหลือง: สปิริต (BS28 · ชุด BS22)
  คาจิคาจิอุซางิ: [
    {
      kind: 'trigger',
      on: ['destroyedByOpponent', 'depletedByOpponent'],
      levels: ALL2,
      steps: [draw(1), when(BURST_SET, [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, color: 'yellow', state: 'exhausted' } }])],
    },
  ],
  คาจิคาจิทานุกิ: [
    { kind: 'summonSymbol', levels: ALL3, filter: { types: ['ultimate'] }, color: 'yellow', count: 1 },
    [
      { kind: 'colorAlso', levels: ALL3, color: 'red' },
      { kind: 'symbolAlsoColor', levels: ALL3, color: 'red' },
    ],
  ],
  'นักร้อง มาร์ล': [
    {
      kind: 'activated',
      levels: ALL3,
      timing: 'attackFlash',
      label: 'เสื่อมสภาพสปิริตนี้: สปิริตเผ่า [ดีว่า] ของเราที่กำลังต่อสู้ 1 ตัว BP+3000',
      if: { all: [{ not: { selfExhausted: true } }, { allyHas: { types: SPIRIT, family: DIVA, inBattle: true } }] },
      steps: [{ do: 'exhaustSelf' }, { do: 'buffChosen', amount: 3000, ally: true, filter: { types: SPIRIT, family: DIVA, inBattle: true }, untilBattleEnd: true }],
    },
    { kind: 'teamAlso', levels: [3], teams: [SHINY, ABSOLUTE] },
  ],
  เคปเพนตันฝึกหัด: [
    { kind: 'unblockableByCost', levels: ALL3, attacker: { types: SPIRIT, nameIncludes: ['เพนตัน'] }, byUltimates: true },
  ],
  'ปริ๊นเซส ฮาจิคาซึกิ': [
    { kind: 'burstOnDiscardAllies', levels: ALL3, filter: { types: ['magic'] } },
    { kind: 'replaceDestroy', levels: L23, subject: { self: true }, battle: true, state: 'exhausted' },
  ],
  'สัตว์ศักดิ์สิทธิ์ ไคจิ': [
    [
      { kind: 'unblockableByCost', levels: [2], attacker: { types: SPIRIT, family: IMAGINARY }, maxLevel: 1 },
      { kind: 'unblockableByCost', levels: [2], if: BURST_SET, attacker: { types: SPIRIT, family: IMAGINARY }, maxLevel: 2 },
    ],
  ],
  'นักวิชาการภูต ซาเคีย': [
    { kind: 'trigger', on: 'summon', levels: ALL2, steps: [{ do: 'revealPickRestTrash', count: 4, filter: { types: ['magic'] }, rest: 'top' }] },
    { kind: 'reductionAlsoColors', levels: ALL2, colors: ['yellow'], allies: { types: ['magic'] }, attackStepOnly: true },
  ],
  'ผู้บัญชาการนักร้อง มิเรฟา': [
    { kind: 'burst', on: 'afterLifeLost', steps: [{ do: 'summonThisFree' }] },
    { kind: 'burstOnDiscard', steps: [{ do: 'bounceOpponent', filter: { types: SPIRIT }, to: 'deckBottom' }] },
    { kind: 'symbolOverrideAllies', levels: L23, if: BURST_SET, filter: { types: SPIRIT, family: DIVA }, color: 'yellow', count: 2 },
  ],
  'นางฟ้าปืนใหญ่ คาน่อน': [
    {
      kind: 'burst',
      on: 'afterLifeLost',
      steps: [when({ lifeAtMost: 3 }, [{ do: 'debuffAllOpponent', amount: 10000, filter: { types: SPIRITISH }, destroyAtZero: true }, { do: 'summonThisFree' }])],
    },
    { kind: 'destroyOppAtZero', levels: L23 },
  ],

  // ---------------- เหลือง: อัลติเมท
  'สวรรค์วารี ปริ๊นเซส-โอโตะ': [
    { kind: 'uHand', levels: U345, color: 'yellow' },
    { kind: 'replaceDestroy', levels: [4, 5], subject: { self: true }, battle: true, state: 'exhausted', exhaustOwn: { types: SPIRIT, color: 'yellow' } },
  ],
  'อัลติเมท ช็อคโกดรา': [
    { kind: 'burst', on: 'afterAllyDestroyedByOpponent', steps: [{ do: 'summonThisFree' }] },
    uTrigger([3, 4, 5, 6], [
      may('อัญเชิญไม่จ่ายคอสต์การ์ดอัลติเมทเผ่า [ร่างคืนจุติ] ในมือ 1 ใบ', [{ do: 'summonFromHandFree', filter: { types: ['ultimate'], family: REBORN } }], { handHas: { types: ['ultimate'], family: REBORN } }),
    ]),
    { kind: 'effectDestroyStay', levels: [4, 5, 6], allies: { types: ['ultimate'], family: ULT_DRAGON }, if: { ownAttackStep: true }, auto: true },
  ],
  'อัลติเมท คางุยะ': [
    {
      kind: 'burst',
      on: 'afterLifeLost',
      steps: [{ do: 'gainLifeFromVoid', count: 1 }, { do: 'opponentCannotAttack', types: ['spirit', 'brave'] }, { do: 'summonThisFree' }],
    },
    uTrigger([4, 5], [{ do: 'bounceAllOpponent', filter: { types: SPIRIT, minLevel: 2, maxLevel: 2 } }, { do: 'ifBounced', steps: [{ do: 'opponentLifeToReserve', count: 1 }] }]),
  ],

  // ---------------- เหลือง: เน็กซัส / เมจิค
  โลกจันทราอันไกลโพ้น: [
    { kind: 'extraSymbol', levels: ALL2, if: BURST_SET, color: 'yellow', count: 1 },
    {
      kind: 'trigger',
      on: 'battleResolve',
      levels: [2],
      ownTurnOnly: true,
      if: { allyHas: { types: ['ultimate'], hasBurst: true, inBattle: true } },
      steps: [may('เสื่อมสภาพเน็กซัสนี้: ไม่เทียบ BP และถือว่าไม่ถูกป้องกัน', [{ do: 'exhaustSelf' }, { do: 'battleAsUnblocked' }], { not: { selfExhausted: true } })],
    },
  ],
  บับบลี่คอนฟิวส์: [
    {
      kind: 'magic',
      timing: 'flash',
      noDispersion: true,
      steps: [{ do: 'rearrangeOpponentCores', count: 2, filter: { types: SPIRITISH } }, when(BURST_SET, [{ do: 'battleLifeShield' }])],
    },
  ],
  อิแมจินารี่เกต: [
    {
      kind: 'burst',
      on: 'afterLifeLost',
      steps: [
        may('อัญเชิญการ์ดสปิริตสีเหลืองในมือ 1 ใบ (ไม่จ่ายคอสต์ · [เมื่อสปิริตนี้ถูกอัญเชิญ] ไม่ทำงาน)', [{ do: 'summonFromHandFree', filter: { types: ['spirit'], color: 'yellow' }, noTriggers: true }], {
          handHas: { types: ['spirit'], color: 'yellow' },
        }),
        { do: 'payToUseFlash' },
      ],
    },
    { kind: 'burstOnDiscard' },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'debuffChosenOpponent', amount: 5000, filter: { types: SPIRITISH }, untilBattleEnd: true }] },
  ],

  // ---------------- ฟ้า: สปิริต (BS28 · ชุด BS22)
  'นักรบสมิง โอเซล็อต': [
    { kind: 'summonSymbol', levels: ALL2, filter: { types: ['ultimate'] }, color: 'blue', count: 1 },
    { kind: 'staticBp', levels: [2], if: { ownAttackStep: true }, scope: { ownNamed: ['นักรบสมิง'] }, amount: 2000 },
  ],
  ทวินเน็คไฮดรา: [
    { kind: 'trigger', zone: 'trash', on: 'allySummoned', subject: { types: ['ultimate'], family: REBORN }, levels: [], steps: [{ do: 'selfFromTrashToHand' }] },
    { kind: 'trigger', on: 'attack', levels: L23, steps: [{ do: 'voidCore', to: 'ally', count: 1, filter: { types: ['ultimate'] } }] },
  ],
  'นักรบสมิง โคโยตี้': [{ kind: 'trigger', on: 'attack', levels: ALL2, steps: [draw(2), { do: 'discard', count: 2 }] }],
  'หัวหน้าโจรสลัด เอ็ดการ์': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL3,
      steps: [
        may('อัญเชิญไม่จ่ายคอสต์การ์ดสปิริตคอสต์ไม่เกิน 3 ที่มี Summon Bolt ในแทรช 1 ใบ', [{ do: 'summonFromTrashFree', filter: { types: ['spirit'], maxCost: 3, textIncludes: ['Summon Bolt'] } }], {
          trashHas: { types: ['spirit'], maxCost: 3, textIncludes: ['Summon Bolt'] },
        }),
      ],
    },
    { kind: 'staticBp', levels: L23, if: { ownAttackStep: true }, scope: { own: { types: SPIRITISH, family: WARRIOR_SPIRIT } }, amount: 2000 },
  ],
  'เสนาธิการโจรสลัด เซฟาส': [
    {
      kind: 'burst',
      on: 'afterAllyDestroyedByOpponent',
      steps: [
        may(
          'นำการ์ดสปิริต/อัลติเมทเผ่า [วิญญาณนักรบ] ในแทรช 1 ใบกลับขึ้นมือ: อัญเชิญไม่จ่ายคอสต์การ์ดสปิริตนี้',
          [{ do: 'returnFromTrash', filter: { types: ['spirit', 'ultimate'], family: WARRIOR_SPIRIT } }, { do: 'summonThisFree' }],
          { trashHas: { types: ['spirit', 'ultimate'], family: WARRIOR_SPIRIT } },
        ),
      ],
    },
    summonBolt(L23, [4, 8]),
  ],
  'นักรบสมิง อามูร์': [
    { kind: 'burst', on: 'afterLifeLost', steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxCost: 6 } }, { do: 'summonThisFree' }] },
    // "ระหว่างที่…กำลังต่อสู้" = ผลต่อเนื่อง (Rule Manual Ver.17.1 複数の効果が同時に発揮したとき: ผลต่อเนื่องก่อนเอฟเฟกต์ตามจังหวะ · แบบเดียวกับลีฟ-ซีดรา Q19423)
    // = ห้ามตั้งแต่อัลติเมทนั้นเริ่มต่อสู้ ไม่ต้องรอเรียงลำดับกับเอฟเฟกต์ "เมื่อโจมตี/ป้องกัน" อื่น
    { kind: 'burstMagicBan', levels: [2], mode: 'all', magicOnly: true, if: { all: [{ attackStep: true }, { allyHas: { types: ['ultimate'], family: ULT_DRAGON, inBattle: true } }] } },
  ],
  'สัตว์ทะเลยักษ์ สเตลลาร์': [assault(ALL2, 3)],
  คริสตัลไฮดรา: [
    { kind: 'burst', on: 'afterOpponentHandIncreased', steps: [when({ opponentHandAtLeast: 5 }, [{ do: 'opponentDiscardTo', keep: 3 }]), { do: 'summonThisFree' }] },
  ],

  // ---------------- ฟ้า: อัลติเมท
  'อัลติเมท เอลจิเนียส': [
    { kind: 'ultimateSymbolsAlso', levels: U34, if: { ownMainStep: true }, colors: ['red', 'blue'] },
    uTrigger([4], [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxCost: 7 } }]),
  ],
  'สวรรค์สมิง ยูกิเฮียวดอร์': [{ kind: 'uHand', levels: U345, color: 'blue' }, { kind: 'trigger', on: 'attack', levels: [4, 5], steps: [draw(2), { do: 'discard', count: 2 }] }],
  'อัลติเมท ซีซาร์': [
    { kind: 'burst', on: 'afterLifeLost', steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, textIncludes: ['Rush'] }, count: 2 }, { do: 'summonThisFree' }] },
    uTrigger([4], [when({ oncePerGameFree: 'caesar' }, [{ do: 'markOncePerGame', key: 'caesar' }, { do: 'opponentSkipStepsNextTurn', steps: ['main'] }])]),
  ],
  'อัลติเมท ดรายแอน': [
    doubleUTrigger([3, 4, 5, 6], [
      when({ uTriggerHitsAtLeast: 1 }, [{ do: 'levelPlusThisTurn', filter: { names: ['อัลติเมท ดรายแอน'] }, amount: 1 }]),
      when({ uTriggerHitsAtLeast: 2 }, [{ do: 'levelPlusThisTurn', filter: { names: ['อัลติเมท ดรายแอน'] }, amount: 1 }, { do: 'refreshSelf' }]),
    ]),
    { kind: 'maxLevelAllies', levels: [6], ownAttackStepOnly: true, filter: { types: ['ultimate'], excludeNames: ['อัลติเมท ดรายแอน'] } },
  ],

  // ---------------- ฟ้า: เน็กซัส / เมจิค
  สมบัติลับแห่งจักรวรรดิทะเล: [{ kind: 'handImmune', levels: ALL2 }, { kind: 'discardReduce', levels: [2], color: 'blue' }],
  สวอลโลว์เทล: [
    { kind: 'triggerCounter', levels: [], steps: [{ do: 'ifUTriggerCard', filter: { color: 'blue' }, steps: [{ do: 'negateChosenThisTurn', filter: { types: ['ultimate'] }, opponentOnly: true }] }] },
    { kind: 'magic', timing: 'main', steps: [draw(2), { do: 'discard', count: 1 }] },
  ],
  โกลด์เดียสเวฟ: [
    {
      kind: 'magic',
      timing: 'flash',
      noDispersion: true,
      steps: [
        may(
          'ทำลายเบรฟ 1 ใบของสปิริตรวมร่างของคู่แข่ง: ในการต่อสู้นี้ สปิริตนั้นสูญเสียเอฟเฟกต์ทั้งหมด',
          [{ do: 'destroyOpponentBrave' }, { do: 'negateChosenThisTurn', filter: {}, chosen: true, untilBattleEnd: true }],
          { opponentHas: { hasBraves: true } },
        ),
        when(BURST_SET, [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxCost: 3 } }]),
      ],
    },
  ],
};

void NO;
void U345;

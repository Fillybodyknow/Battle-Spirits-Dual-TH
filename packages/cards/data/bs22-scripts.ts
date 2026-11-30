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
/** สปิริตที่มี Poison Blade */
const HAS_POISON: CardFilter = { textIncludes: ['Poison Blade'] };
/** Poison Blade : N เมื่อสปิริตนี้โจมตี/ป้องกัน */
const poisonBlade = (levels: number[], n: number) => ({ kind: 'trigger' as const, on: ['attack', 'block'] as ('attack' | 'block')[], levels, steps: [{ do: 'poisonBlade' as const, count: n }] });
/** Ultra Shield ตามสี: ไม่รับผลเอฟเฟกต์สปิริต/อัลติเมท/เน็กซัส/เมจิค (เบรฟของคู่แข่ง = สปิริต) */
const SHIELD_TYPES: ('spirit' | 'ultimate' | 'brave' | 'nexus' | 'magic')[] = ['spirit', 'ultimate', 'brave', 'nexus', 'magic'];
const heavyShield = (levels: number[], colors: ('red' | 'purple' | 'green' | 'white' | 'yellow' | 'blue')[]) => ({ kind: 'effectImmune' as const, levels, scope: 'self' as const, colors, types: SHIELD_TYPES });
const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', ...(cond ? { if: cond } : {}), options: [{ label, steps }, NO] });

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
        when({ lifeAtMost: 3 }, [{ do: 'opponentTotalBp', maxTotal: 8, action: 'deckBottom', metric: 'cost', filter: { types: SPIRITISH } }]),
        { do: 'summonThisFree' },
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
    { kind: 'burst', on: 'afterOpponentAttack', steps: [when({ lifeAtMost: 3 }, [{ do: 'bounceOpponent', filter: { types: SPIRIT }, to: 'deckTop' }]), { do: 'summonThisFree' }] },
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
          [{ do: 'revealTopIf', filter: { family: MECH }, then: [{ do: 'voidCore', to: 'reserve', count: 1 }] }, { do: 'addDrawStepDraw', amount: -1 }],
          { deckAtLeast: 1 },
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
      label: 'ทำลายสปิริตนี้: ทำลายเบรฟทั้งหมดของสปิริตร่วมร่างของคู่แข่ง 1 ตัว',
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
    { kind: 'burst', on: 'afterOpponentAttack', steps: [{ do: 'summonThisFree' }, { do: 'allyPoisonBlade', count: 3 }] },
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
    { kind: 'magic', timing: 'flash', notMain: true, steps: [{ do: 'allyPoisonBlade', count: 1 }] },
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
};

void NO;
void U345;

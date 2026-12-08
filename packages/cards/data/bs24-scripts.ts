/**
 * สคริปต์เอฟเฟกต์ของชุด BS24 (การ์ดพิมพ์ BS29 · "ชุด: BS24")
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i, null = ยังไม่รองรับใน engine
 *
 * 覚醒 = Evolution (ability evolution) · 大抜刀 = Giant Draw Blade · 連鎖 = Rush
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
const braved: Condition = { selfBraved: true };
/** 剣刃 */
const SWORD = 'ดาบกระบี่';
/** 地竜 */
const EARTH_DRAGON = 'มังกรดิน';
/** 極竜 */
const KYOKURYU = 'สุดยอดมังกร';

const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', ...(cond ? { if: cond } : {}), options: [{ label, steps }, NO] });
const when = (cond: Condition, steps: Step[], elseSteps?: Step[]): Step => ({ do: 'when', if: cond, steps, ...(elseSteps ? { else: elseSteps } : {}) });
const draw = (count = 1): Step => ({ do: 'draw', count });
const destroyBp = (maxBp: number, types: CardFilter['types'] = SPIRIT): Step => ({ do: 'destroyChosenOpponent', filter: { types, maxBp } });
/** U Trigger เมื่ออัลติเมทนี้โจมตี */
const uTrigger = (levels: number[], then: Step[], cond?: Condition) => ({
  kind: 'trigger' as const,
  on: 'attack' as const,
  levels,
  ...(cond ? { if: cond } : {}),
  steps: [{ do: 'uTrigger' as const, then }],
});
const L2 = [2];
/** 甲竜 */
const ARMORED_DRAGON = 'มังกรติดเกราะ';
/** 調査員 */
const RESEARCHER = 'นักวิจัย';
const ULTRA: ('spirit' | 'ultimate' | 'nexus' | 'magic')[] = ['spirit', 'ultimate', 'nexus', 'magic']; // ไม่รวมเบรฟ (คู่มือทางการ Q&A เบรฟ Q2)
/** Ultra Shield : สี — ไม่รับผลเอฟเฟกต์ของการ์ดสีนั้นของคู่แข่ง */
const ultraShield = (levels: number[], colors: Color[]) => ({ kind: 'effectImmune' as const, levels, scope: 'self' as const, colors, types: ULTRA });
const oppAttackStep: Condition = { all: [{ attackStep: true }, { oppTurn: true }] };
/** สีและเจ็มของสปิริตนี้ถือว่าเป็นสี... ด้วย */
const alsoColor = (levels: number[], ...colors: Color[]): ScriptAbility[] => [
  ...colors.map((color) => ({ kind: 'colorAlso' as const, levels, color })),
  ...colors.map((color) => ({ kind: 'symbolAlsoColor' as const, levels, color })),
];
/** 剣使 */
const SWORD_USER = 'จอมดาบ';
/** 魔影 */
const SHADOW = 'เงามาร';
/** Curse: เมื่อจบการต่อสู้ ทำลายสปิริตคู่แข่งที่ป้องกันอยู่ตอนตัดสินผล 1 ตัว */
const curse = (levels: number[]) => ({ kind: 'trigger' as const, on: 'attack' as const, levels, steps: [{ do: 'atBattleEnd' as const, steps: [{ do: 'curseResolve' as const }] }] });
/** Poison Blade : N เมื่อโจมตี/ป้องกัน */
const poisonBlade = (levels: number[], n: number) => ({ kind: 'trigger' as const, on: ['attack', 'block'] as ('attack' | 'block')[], levels, steps: [{ do: 'poisonBlade' as const, count: n }] });
/** Giant Draw Blade: อัญเชิญเบรฟ [ดาบกระบี่] ในมือไม่จ่ายคอสต์ ร่วมร่างกับการ์ดนี้ (ทีละใบ) */
const giantDrawBlade: Step = { do: 'braveFromHandOnto', filter: { types: ['brave'], family: SWORD }, host: {}, ontoSelf: true };
/** Flash Evolution: ย้ายคอร์จากสปิริตของเรามาวางบนสปิริตนี้ */
const evolution = (levels: number[]) => ({ kind: 'evolution' as const, levels });


const READY_NEXUS: Condition = { allyHas: { types: ['nexus'], state: 'refresh' } };
/** Summon Bolt: คอสต์ a/b "เมื่อสปิริตนี้โจมตี/ป้องกัน": เมื่อจบการต่อสู้ ทำลายสปิริตนี้ เพื่ออัญเชิญสปิริตเผ่าเดียวกันคอสต์ a หรือ b จากมือไม่จ่ายคอสต์ (แบบ bs22-scripts) */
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
/** Assault: N "เมื่อสปิริตนี้โจมตี": เทิร์นละไม่เกิน N ครั้ง เสื่อมสภาพเน็กซัสเรา 1 ใบ เพื่อฟื้นสภาพ (แบบ bs22-scripts · granted = ผลของเบรฟที่ผู้ร่วมร่างได้รับ) */
const assault = (levels: number[], n: number, granted = false) => ({
  kind: 'trigger' as const,
  on: 'attack' as const,
  levels,
  ...(granted ? { granted: true as const } : {}),
  steps: [
    may(
      `[Assault: ${n}] เสื่อมสภาพเน็กซัสเรา 1 ใบ: ฟื้นสภาพสปิริตนี้`,
      [{ do: 'markOnce', key: 'assault' }, { do: 'exhaustOwn', filter: { types: ['nexus'], state: 'refresh' } }, { do: 'refreshSelf' }, { do: 'assaultFired' }],
      { all: [{ usedFewerThan: { key: 'assault', max: n } }, { selfExhausted: true }, READY_NEXUS] },
    ),
  ],
});

export const BS24_SCRIPTS: Record<string, CardScript> = {
  // ---------------------------------------------------------------- แดง (BS29)
  ดราก้อนเฮด: [evolution(ALL3), { kind: 'trigger', on: 'attack', levels: [3], steps: [{ do: 'setSymbols', color: 'red', count: 2 }] }],
  'ริวแมน ลุคซ์': [
    { kind: 'summonSymbol', levels: ALL2, filter: { types: ['ultimate'] }, color: 'red', count: 1 },
    // ผลฮิตของ U Trigger ของอัลติเมทร่วมร่างชื่อ "โอเวอร์เลย์"/"ริวแมน" เล็งอัลติเมทของคู่แข่งได้ด้วย
    {
      kind: 'oppUltimatesTargetable',
      levels: [2],
      filter: { types: ['ultimate'], hasBraves: true, nameIncludes: ['โอเวอร์เลย์', 'ริวแมน'] },
      sourceUltimates: true,
      uTriggerOnly: true,
      anyTurn: true,
    },
  ],
  โมโนนิคัส: [
    {
      kind: 'trigger',
      on: ['lifeLost', 'oppLifeLost'],
      levels: ALL3,
      attackStepOnly: true,
      steps: [
        may('นำการ์ดเบรฟสีแดง/เขียวในแทรชเรา 1 ใบกลับขึ้นมือ', [{ do: 'returnFromTrash', filter: { types: ['brave'], anyOf: [{ color: 'red' }, { color: 'green' }] } }], {
          trashMatchAtLeast: { filter: { types: ['brave'], anyOf: [{ color: 'red' }, { color: 'green' }] }, count: 1 },
        }),
      ],
    },
    // อัลติเมทร่วมร่าง (กับเบรฟสีแดง/เขียว) ได้รับ True-Rage = เมื่อโจมตี: คู่แข่งต้องป้องกันถ้าทำได้
    {
      kind: 'trigger',
      on: 'allyAttack',
      levels: L23,
      ownTurnOnly: true,
      attackStepOnly: true,
      subject: { card: { types: ['ultimate'], braveColors: ['red', 'green'] } },
      steps: [{ do: 'mustBlock', subject: true }],
    },
  ],
  'นักดาบเลือดร้อน ริวแมน เบอร์ซิคาร่า': [
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [{ do: 'revealPickRestTrash', count: 4, filter: { types: ['brave'] }, rest: 'bottom' }] },
    { kind: 'braveIgnoreCondition', levels: ALL3, filter: { names: ['นักดาบเลือดร้อน ริวแมน เบอร์ซิคาร่า'] }, brave: { family: SWORD } },
    { kind: 'trigger', on: 'attack', levels: L23, if: braved, steps: [draw(1), { do: 'buffSelf', amount: 7000, untilBattleEnd: true }] },
  ],
  แบร์ดอีเกิล: [
    [
      { kind: 'trigger', on: 'attack', levels: ALL2, steps: [draw(1)] },
      // ไม่ถูกป้องกัน: สามารถจั่ว 1 ใบแทนการทำให้ไลฟ์คู่แข่งลดลง
      { kind: 'trigger', on: 'unblocked', levels: ALL2, steps: [may('จั่วการ์ด 1 ใบแทนการทำให้ไลฟ์ของคู่แข่งลดลง', [{ do: 'battleLifeShield', opponent: true }, draw(1)])] },
    ],
    { kind: 'trigger', on: 'attack', levels: [2], if: braved, steps: [destroyBp(5000)] },
  ],
  'เมกิโด-ดราก้อน': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL3,
      steps: [
        { do: 'opponentTotalBp', maxTotal: 13000, action: 'destroy', filter: { types: ['ultimate'] } },
        { do: 'trashCoresToSelf', max: 1, per: { destroyedByThis: true } },
      ],
    },
    evolution(L23),
  ],
  'หกจักรพรรดิยักษ์ สการ์เล็ต-ดรากไลน์': [
    { kind: 'handCostSet', levels: [], self: true, filter: {}, cost: 6, if: { lifeAtMost: 3 } },
    evolution(ALL3),
    { kind: 'trigger', on: 'attack', levels: [3], steps: [{ do: 'setSymbols', color: 'red', count: 3 }] },
  ],

  // อัลติเมท
  'นักดาบมังกร ริวแมน มาสเตอร์เอดจ์': [
    { kind: 'trigger', on: 'attack', levels: U345, steps: [draw(1)] },
    uTrigger(
      U45,
      [
        { do: 'buffSelf', amount: 5000, untilBattleEnd: true },
        may('ระบุสปิริตของคู่แข่ง 1 ตัว แล้วโจมตีสปิริตนั้น', [{ do: 'chooseBlockers', filter: { types: SPIRIT }, direct: true }], { opponentHas: { types: SPIRIT } }),
      ],
      braved,
    ),
  ],
  'อัลติเมท ดาร์ก-ไทรันโนซอรัส': [
    uTrigger(U345, [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxBpSelf: true } }]),
    // [ร่วมร่าง] สปิริตเผ่า [มังกรดิน] ของเราโจมตี: ใช้ U Trigger ของอัลติเมทนี้ได้
    {
      kind: 'trigger',
      on: 'allyAttack',
      levels: U45,
      ownTurnOnly: true,
      if: braved,
      subject: { card: { types: SPIRIT, family: EARTH_DRAGON } },
      steps: [may('ใช้ U Trigger ของอัลติเมทนี้', [{ do: 'uTrigger', then: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxBpSelf: true } }] }])],
    },
  ],
  'เทพประกายสูงสุด อัลติเมท โอเวอร์เลย์': [
    // Giant Draw Blade: เบรฟ [ดาบกระบี่] ในมือ ไม่เกิน 2 ใบ ไม่จ่ายคอสต์ ร่วมร่างกับอัลติเมทนี้โดยตรง (เจ้าของโปรเจกต์กำหนด)
    { kind: 'trigger', on: 'summon', levels: U345, steps: [giantDrawBlade, giantDrawBlade] },
    { kind: 'braveSlots', levels: U345, count: 2 },
    uTrigger(U45, [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT }, per: { selfBraves: true } }], braved),
  ],

  // เบรฟ
  'หอกอัศวินดวงดาว แกครักซ์': [
    { kind: 'trigger', on: 'summon', levels: [1], steps: [destroyBp(4000)] },
    {
      kind: 'trigger',
      on: 'attack',
      granted: true,
      levels: [],
      steps: [
        draw(1),
        // อัลติเมท: ไม่ใช้ U Trigger ของการโจมตีนี้ แลก BP+7000
        when({ all: [{ selfIs: { types: ['ultimate'] } }, { uTriggerPending: true }] }, [
          {
            do: 'chooseOne',
            options: [{ label: 'ไม่ใช้ U Trigger ของอัลติเมทนี้: BP+7000', steps: [{ do: 'skipUTriggerThisBattle' }, { do: 'buffSelf', amount: 7000, untilBattleEnd: true }] }, NO],
          },
        ]),
      ],
    },
  ],
  'ดาบเทพดาวอังคาร มาร์สบริงเกอร์': [
    { kind: 'braveCostAs', levels: [], cost: 0, granted: true },
    // การ์ดที่ฮิตคอสต์ไม่เกิน 4 ทั้งหมด: แทนผลฮิต = เมื่อจบเทิร์น ฟื้นสภาพอัลติเมท 3 ตัว แล้วแอทแท็คสเต็ป + เอนด์สเต็ปอีกครั้ง (เทิร์นละ 1 ครั้ง)
    {
      kind: 'uTriggerHitReplace',
      levels: [],
      granted: true,
      maxCost: 4,
      label: 'มาร์สบริงเกอร์ (แทนผลฮิต): เมื่อจบเทิร์น ฟื้นสภาพอัลติเมท 3 ตัว แล้วทำแอทแท็คสเต็ปและเอนด์สเต็ปอีกครั้ง',
      steps: [{ do: 'turnEndExtraAttack' }],
    },
  ],

  // เน็กซัส
  ศิลาดาบเจาะปฐพี: [
    { kind: 'extraSymbol', levels: ALL2, color: 'red', count: 1, perBraves: { maxSymbols: 0 } },
    {
      kind: 'trigger',
      on: 'allyUTriggerHit',
      levels: [2],
      subject: { card: { types: ['ultimate'], braveFamily: SWORD } },
      if: { usedFewerThan: { key: 'bs24-stone-sword', max: 1 } },
      steps: [{ do: 'markOnce', key: 'bs24-stone-sword' }, draw(2)],
    },
  ],

  // เมจิค
  เฟลมซอว์: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        { do: 'destroyChosenOpponent', count: 2, filter: { types: SPIRIT, maxBp: 4000 } },
        when({ any: [{ rush: { color: 'green', count: 1 } }, { rush: { color: 'ultimate', count: 1 } }] }, [{ do: 'buffChosen', amount: 10000, ally: true, filter: { types: SPIRITISH } }]),
      ],
    },
  ],
  อัลติเมทรีเซอร์เรคชัน: [
    {
      kind: 'magic',
      timing: 'main',
      steps: [
        {
          do: 'chooseOne',
          options: [
            {
              label: `นำการ์ดอัลติเมทเผ่า [${KYOKURYU}] ในแทรชกลับขึ้นมือ`,
              steps: [{ do: 'returnFromTrash', filter: { types: ['ultimate'], family: KYOKURYU } }],
              if: { trashMatchAtLeast: { filter: { types: ['ultimate'], family: KYOKURYU }, count: 1 } },
            },
            {
              label: 'นำการ์ดสปิริตในแทรชกลับขึ้นมือ',
              steps: [{ do: 'returnFromTrash', filter: { types: ['spirit'] } }],
              if: { trashMatchAtLeast: { filter: { types: ['spirit'] }, count: 1 } },
            },
          ],
        },
      ],
    },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 4000, filter: { types: SPIRITISH } }] },
  ],

  // ---------------------------------------------------------------- ขาว (BS29)
  // Spirit Soul ม่วง/ขาว = เจ็มขาวที่ถือว่าเป็นสีม่วงด้วย (Lv2 ทั้งการ์ดเป็นสีม่วงด้วยอยู่แล้ว)
  'ซีฮอร์ส แทงเกอร์': [
    [
      { kind: 'summonSymbol', levels: ALL2, filter: { types: ['ultimate'] }, color: 'white', count: 1 },
      { kind: 'symbolAlsoColor', levels: [1], color: 'purple' },
    ],
    alsoColor(L2, 'purple'),
  ],
  'นักวิจัย เอวโร': [{ kind: 'effectImmune', levels: ALL2, scope: { own: { types: SPIRIT, family: RESEARCHER } }, types: ['spirit', 'magic'] }],
  ฟ็อกซ์เซเบอร์: [
    [
      { kind: 'uTriggerGuard', levels: [], maxCost: 99 },
      { kind: 'trigger', on: 'uTriggeredByOpponent', zone: 'trash', levels: [], steps: [{ do: 'selfFromTrashToHand' }] },
    ],
    {
      kind: 'trigger',
      on: ['allyAttack', 'allyBlock'],
      levels: L23,
      attackStepOnly: true,
      subject: { card: { types: ['ultimate'], names: ['อัลติเมท กริฟฟอน'] } },
      if: { usedFewerThan: { key: 'bs24-fox-saber', max: 1 } },
      steps: [may('ฟื้นสภาพอัลติเมท กริฟฟอน', [{ do: 'markOnce', key: 'bs24-fox-saber' }, { do: 'refreshSubject' }])],
    },
  ],
  'นักดาบวีรชน ซิกูร์ด': [
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [{ do: 'bounceOpponent', filter: { types: ['ultimate'], noBraves: true } }] },
    { kind: 'braveIgnoreCondition', levels: ALL3, filter: { names: ['นักดาบวีรชน ซิกูร์ด'] }, brave: { family: SWORD } },
    {
      kind: 'activated',
      levels: L23,
      timing: 'attackFlash',
      label: 'นำเบรฟ [ดาบกระบี่] บนฟิลด์มาร่วมร่างกับสปิริตนี้ แล้วฟื้นสภาพ',
      maxPerTurn: 1,
      if: { all: [{ selfAttacking: true }, { not: { selfBraved: true } }] },
      steps: [{ do: 'braveOntoSelfFromField', filter: { family: SWORD }, then: [{ do: 'refreshSelf' }] }],
    },
  ],
  ชิลด์ไรนอส: [
    ultraShield(ALL2, ['red', 'yellow', 'blue']),
    { kind: 'lifeDamageCap', levels: L2, if: { all: [braved, oppAttackStep] }, attacker: { noBraves: true } },
  ],
  'มาลาไคต์-ดราก้อน': [
    {
      kind: 'trigger',
      on: 'allyWonBattle',
      subject: { self: true },
      levels: ALL3,
      if: { all: [{ oppTurn: true }, { battleDestroyedOnly: { types: SPIRITISH } }] },
      steps: [{ do: 'opponentLifeToReserve', count: 1 }],
    },
    ultraShield(L23, ['red']),
    { kind: 'blockWhileExhausted', levels: L23, if: { all: [braved, oppAttackStep] }, allies: { types: SPIRIT, family: ARMORED_DRAGON } },
  ],
  'หกจักรพรรดิยักษ์ ดิพโพลด็อกซ์': [
    { kind: 'handCostSet', levels: [], self: true, filter: {}, cost: 6, if: { lifeAtMost: 3 } },
    { kind: 'blockWhileExhausted', levels: ALL2, if: oppAttackStep },
  ],
  'จักรกลศึกนักดาบ เฟรย์': [
    { kind: 'trigger', on: 'block', levels: U345, steps: [{ do: 'uTrigger', then: [{ do: 'buffSelf', amount: 3000, untilBattleEnd: true }, { do: 'refreshSelf' }] }] },
    { kind: 'trigger', on: 'attack', levels: U45, if: braved, steps: [{ do: 'discardOpponentBurst' }] },
  ],
  'อัลติเมท ซิลลิมาไนต์': [
    {
      kind: 'trigger',
      on: 'block',
      levels: [3, 4],
      steps: [
        {
          do: 'uTrigger',
          then: [{ do: 'buffSelf', amount: 5000, untilBattleEnd: true }, when({ uTriggerCard: { types: ['spirit'] } }, [{ do: 'buffSelf', amount: 5000, untilBattleEnd: true }])],
        },
      ],
    },
    { kind: 'symbolLifeShield', levels: [4], if: oppAttackStep, symbols: 1 },
  ],
  'โล่เกราะสิงห์ เรกูลัส': [
    { kind: 'summonSymbol', levels: [1], filter: { types: ['ultimate'] }, color: 'white', count: 1 },
    // [ร่วมร่าง] ถูกทำลายโดยสปิริต/อัลติเมทที่ไม่ได้ร่วมร่างของคู่แข่ง: เทิร์นละครั้ง คงอยู่แบบเสื่อมสภาพ
    { kind: 'replaceDestroy', levels: [], granted: true, subject: { self: true }, battle: true, state: 'exhausted', destroyer: { types: SPIRITISH, noBraves: true }, oncePerTurn: true },
  ],
  'ปืนดาว โฟมัลเฮาต์': [
    { kind: 'trigger', on: 'summon', levels: [1], steps: [{ do: 'bounceOpponent', filter: { types: SPIRITISH, maxBp: 8000 } }] },
    { kind: 'trigger', on: 'endStep', granted: true, levels: [], steps: [{ do: 'refreshSelf' }] },
  ],
  เด็คเมาน์เทน: [
    { kind: 'reductionOnlyColors', levels: ALL2, colors: ['white', 'blue'], maxCost: 3 },
    { kind: 'blockTriggersOnAttack', levels: L2, if: { ownAttackStep: true }, filter: { types: SPIRITISH, family: ARMORED_DRAGON } },
  ],
  ไดเมนชันชิลด์: [
    { kind: 'burst', on: 'afterLifeLost', steps: [{ do: 'endAttackStepAfterBattle' }, { do: 'payToUseFlash' }] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'battleDestroyOnLifeHit', filter: { types: SPIRITISH, noBraves: true } }] },
  ],
  ดรีมบลิซซาร์ด: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        { do: 'bounceOpponent', filter: { types: SPIRIT }, to: 'deckTop' },
        when({ any: [{ rush: { color: 'yellow', count: 1 } }, { rush: { color: 'ultimate', count: 1 } }] }, [{ do: 'battleUnblockableLowerLevel' }]),
      ],
    },
  ],
  'อัลติเมท กริฟฟอน': [
    { kind: 'trigger', on: 'summon', levels: U345, steps: [{ do: 'bounceOpponent', filter: { types: SPIRIT }, to: 'deckBottom' }] },
    uTrigger(U45, [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRITISH }, to: 'reserve' }]),
    // [ร่วมร่าง] U Trigger ทำงานเพิ่มตามจำนวนเจ็มม่วงของเรา
    {
      kind: 'trigger',
      on: 'attack',
      levels: U45,
      if: braved,
      // ข้อความบรรทัดนี้มีแค่ "อัลติเมทนี้" แต่ U Trigger ที่ทำงานเพิ่ม = ผลเดียวกับบรรทัดบน (สปิริต/อัลติเมทของคู่แข่ง)
      spiritsOnly: false,
      steps: [{ do: 'uTrigger', then: [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRITISH }, to: 'reserve' }], per: { ownSymbols: 'purple' } }],
    },
  ],

  // ---------------------------------------------------------------- ม่วง (BS29)
  แอสเคลสเนค: [
    [
      { kind: 'uTriggerGuard', levels: [], maxCost: 99 },
      { kind: 'trigger', on: 'uTriggeredByOpponent', zone: 'trash', levels: [], steps: [draw(2)] },
    ],
    curse([2]),
  ],
  'อัศวินตกสวรรค์ มามอน': [
    { kind: 'trigger', on: 'destroyedByOpponent', levels: ALL3, steps: [{ do: 'draw', count: 1, per: { opponents: { types: SPIRITISH, minUnder: 1 } } }] },
    poisonBlade(L23, 1),
  ],
  'อัศวินตกสวรรค์ ซิน': [{ kind: 'trigger', on: 'destroyedByOpponent', levels: ALL2, steps: [{ do: 'poisonBlade', count: 2 }] }],
  'นักวิจัย ฟลิก': [
    {
      kind: 'trigger',
      on: 'allyDestroyed',
      levels: ALL3,
      subject: { family: RESEARCHER, byOpponentEffect: true },
      steps: [{ do: 'removeOpponentCores', count: 1, oneTarget: true, filter: { types: SPIRIT }, to: 'reserve', per: { allies: { types: SPIRIT, family: RESEARCHER }, withSelf: true, withSubject: true } }],
    },
  ],
  'จอมมารนักดาบ กาป': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL3,
      steps: [draw(1), when({ any: [{ allyHas: { types: ['brave'], family: SWORD } }, { ownBraveHas: { family: SWORD } }] }, [draw(1)])],
    },
    { kind: 'braveIgnoreCondition', levels: ALL3, filter: { names: ['จอมมารนักดาบ กาป'] }, brave: { family: SWORD } },
    {
      kind: 'trigger',
      on: ['attack', 'block'],
      levels: L23,
      if: braved,
      steps: [{ do: 'returnFromTrash', filter: { types: ['spirit', 'ultimate'], family: SWORD_USER } }],
    },
  ],
  'กอธิค-กราฟ': [
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [draw(2)] },
    { kind: 'replaceDestroy', levels: L23, subject: { self: true }, battle: true, discard: { color: 'purple' }, discardCount: 2, state: 'refresh', if: braved },
  ],
  'หกจักรพรรดิยักษ์ โบน-เซนทอรัส': [
    { kind: 'handCostSet', levels: [], self: true, filter: {}, cost: 6, if: { lifeAtMost: 3 } },
    { kind: 'trigger', on: 'attack', levels: L23, steps: [{ do: 'removeOpponentCores', count: 3, perPick: 1, distinct: true, filter: { types: SPIRIT }, to: 'reserve' }] },
  ],
  'นักดาบตกสวรรค์ โมโลค': [
    [
      { kind: 'ignoreSummonCondition', levels: U345, filter: { types: ['ultimate'], color: 'purple' }, always: true },
      { kind: 'ultimateSymbolsAlso', levels: U345, colors: ['purple'], filter: { family: SHADOW } },
    ],
    uTrigger(U45, [{ do: 'removeOpponentCores', count: 1, filter: { types: ['ultimate'] }, to: 'reserve' }], braved),
  ],
  'อัลติเมท โบน-ท็อปส์': [
    uTrigger(U345, [
      when(
        braved,
        [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRITISH }, to: 'reserve' }],
        [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT }, to: 'reserve' }],
      ),
    ]),
    {
      kind: 'trigger',
      on: 'oppRefreshed',
      levels: U45,
      oppTurnOnly: true,
      attackStepOnly: true,
      subject: { types: ['ultimate'] },
      steps: [{ do: 'coresOffEveryOpponent', filter: { types: ['ultimate'] } }],
    },
  ],
  'เคียวอสรพิษพิษ อัลฟาร์ด': [
    { kind: 'summonSymbol', levels: [1], filter: { types: ['ultimate'] }, color: 'purple', count: 1 },
    { kind: 'trigger', on: 'attack', granted: true, levels: [], if: { selfIs: { types: ['ultimate'] } }, steps: [{ do: 'battleLossRevenge' }] },
  ],
  'หน้าไม้มังกร ราสตาบาน': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: [1],
      if: { braveOnUltimate: true },
      steps: [
        { do: 'removeOpponentCores', count: 1, filter: { types: SPIRITISH, noBraves: true }, to: 'reserve' },
        when({ depletedByThis: {} }, [draw(1)]),
      ],
    },
    { kind: 'trigger', on: 'attack', granted: true, levels: [], steps: [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT }, to: 'reserve' }] },
  ],
  ป่าเสียบหอก: [
    {
      kind: 'trigger',
      on: 'oppUnderPlaced',
      levels: ALL2,
      attackStepOnly: true,
      // เทิร์นละครั้ง (ต่อใบ): นับตอน trigger เกิด → ใช้ไปแล้วไม่ขึ้น "ทำงาน" ซ้ำ (รายงานผู้เล่น 83.0.0) · วางหลายใบติดกันในเอฟเฟกต์เดียว = ครั้งเดียว
      oncePerTurn: true,
      steps: [draw(1)],
    },
    { kind: 'opponentNoRefresh', levels: [2], if: { attackStep: true }, anyRefresh: true, filter: { types: SPIRITISH, minUnder: 1 } },
  ],
  ซอร์ดเบรกเกอร์: [{ kind: 'magic', timing: 'flash', steps: [{ do: 'destroyOpponentBrave', hostFilter: { types: ['ultimate'] } }, draw(1)] }],
  คอร์ลอสต์: [
    { kind: 'triggerCounter', levels: [], steps: [{ do: 'attackerCoresDownToOne', filter: { types: ['ultimate'] } }, { do: 'guardUTriggerIf', filter: { color: 'purple' } }] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'coresOffEveryOpponent', filter: { types: SPIRIT, maxCost: 4 } }] },
  ],
  'เทพอัศวินตกสวรรค์ แซทเทิร์น': [
    poisonBlade(U345, 2),
    uTrigger(U45, [{ do: 'opponentDiscards', count: 1, per: { opponentUnder: true, div: 3 } }]),
  ],
  'เกราะดาวจักรพรรดิอสรพิษ เบรฟพิออซ': [
    { kind: 'trigger', on: 'summon', levels: [1], steps: [{ do: 'ownLifeToTrashAny', then: { do: 'destroyChosenOpponent', count: 1, filter: { types: SPIRITISH } } }] },
    [
      { kind: 'trigger', on: 'oppDestroyed', granted: true, levels: [], ownTurnOnly: true, attackStepOnly: true, subject: { byEffect: true }, steps: [{ do: 'opponentDiscards', count: 1 }] },
      { kind: 'trigger', on: 'oppDepleted', granted: true, levels: [], ownTurnOnly: true, attackStepOnly: true, subject: { byEffect: true }, steps: [{ do: 'opponentDiscards', count: 1 }] },
    ],
  ],
  // ---------------------------------------------------------------- เขียว (BS29)
  // Guard U Trigger ของคู่แข่ง (ไม่จำกัดคอสต์) · Flash Quick
  โฮโซอากะคุวากา: [{ kind: 'uTriggerGuard', levels: [], maxCost: 99 }, { kind: 'quick' }],
  // Lv1 = ฟ้าด้วย · Lv2 = แดงด้วย (คนละเลเวล)
  เนโกะจาลัน: [alsoColor([1], 'blue'), alsoColor([2], 'red')],
  'ทาเทกามิ วูล์ฟ': [{ kind: 'trigger', on: 'summon', levels: ALL2, steps: [{ do: 'bunshin', max: 1 }] }],
  // ระหว่างที่สปิริต [นักวิจัย] ของเราโจมตีอยู่ = ในการต่อสู้นั้น คู่แข่งสั่งใช้เบิร์สไม่ได้
  'นักวิจัย ราเท็น': [{ kind: 'trigger', on: 'allyAttack', subject: { family: RESEARCHER }, levels: ALL3, steps: [{ do: 'battleNoBurst' }] }],
  'ปรมาจารย์ดาบด้วงเกราะ เทนากะโคกาเนะ': [
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [{ do: 'voidCore', to: 'reserve', count: 1 }] },
    { kind: 'braveIgnoreCondition', levels: ALL3, filter: { names: ['ปรมาจารย์ดาบด้วงเกราะ เทนากะโคกาเนะ'] }, brave: { family: SWORD } },
    {
      kind: 'activated',
      levels: L23,
      timing: 'attackFlash',
      label: 'นำเบรฟ [ดาบกระบี่] บนฟิลด์ไปร่วมร่างกับอัลติเมทที่ไม่ได้ร่วมร่าง',
      steps: [{ do: 'braveFieldOntoUltimate', filter: { types: ['brave'], family: SWORD } }],
    },
  ],
  'วานรเทพ เอเตะ': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL3,
      steps: [
        { do: 'voidCore', to: 'allAllies', count: 1, filter: { types: SPIRIT, anyOf: [{ color: 'red' }, { color: 'blue' }] } },
        when({ rush: { color: 'blue', count: 1 } }, [{ do: 'opponentMagicGemColorThisTurn' }]),
      ],
    },
    { kind: 'opponentNoRefresh', levels: L23, filter: { types: ['ultimate'], minCost: 9 }, if: { oppTurn: true }, anyRefresh: true },
  ],
  'หกจักรพรรดิยักษ์ กิกัส-แอนต์แมน': [
    { kind: 'handCostSet', levels: [], self: true, filter: {}, cost: 6, if: { lifeAtMost: 3 } },
    { kind: 'trigger', on: 'allyWonBattle', levels: [2], subject: { self: true }, if: { battleDestroyedOnly: { types: ['ultimate'] } }, steps: [{ do: 'refreshSelf' }] },
  ],
  'ปรมาจารย์ดาบเกราะแข็ง บลูไมสเตอร์': [
    uTrigger(U345, [{ do: 'battleNoBurst' }, { do: 'exhaustOpponent', count: 1, filter: { types: SPIRITISH } }]),
    // [ร่วมร่าง][Lv5] ถูกป้องกันโดยสปิริตของคู่แข่ง → ฟื้นสภาพ
    { kind: 'trigger', on: 'blocked', levels: [5], if: braved, blocker: { types: SPIRIT }, steps: [{ do: 'refreshSelf' }] },
  ],
  'อัลติเมท ฮาชิบิโร': [
    uTrigger([3, 4], [{ do: 'activateBunshinAll' }]),
    { kind: 'staticBp', levels: [4], scope: { own: { family: 'ร่างแยก' } }, amount: 7000 },
  ],
  'กรงเล็บจู่โจม อะดาร่า': [
    { kind: 'summonSymbol', levels: [1], filter: { types: ['ultimate'] }, color: 'green', count: 1 },
    {
      kind: 'trigger',
      on: 'allyWonBattle',
      granted: true,
      levels: [],
      ownTurnOnly: true,
      attackStepOnly: true,
      subject: { self: true },
      if: { all: [{ selfAttacking: true }, { battleDestroyedOnly: { types: SPIRITISH } }] },
      steps: [{ do: 'opponentLifeToReserve', count: 1 }],
    },
  ],
  'หอกอสูรดารา ซิเรียส': [
    { kind: 'trigger', on: 'summon', levels: [1], steps: [{ do: 'opponentExhaustsOwn', count: 2, filter: { types: SPIRIT } }] },
    {
      kind: 'trigger',
      on: 'attack',
      granted: true,
      levels: [],
      steps: [
        { do: 'voidCore', to: 'reserve', count: 1 },
        // อัลติเมท: ไม่ใช้ U Trigger ของการโจมตีนี้ แลก BP+7000 (แบบเดียวกับแกครักซ์)
        when({ all: [{ selfIs: { types: ['ultimate'] } }, { uTriggerPending: true }] }, [
          {
            do: 'chooseOne',
            options: [{ label: 'ไม่ใช้ U Trigger ของอัลติเมทนี้: BP+7000', steps: [{ do: 'skipUTriggerThisBattle' }, { do: 'buffSelf', amount: 7000, untilBattleEnd: true }] }, NO],
          },
        ]),
      ],
    },
  ],
  ต้นไม้เฒ่าสีหยก: [
    { kind: 'opponentDrawCap', levels: ALL2, cap: 1 },
    { kind: 'nameAliasAllies', levels: [2], filter: { types: SPIRIT, family: 'มนุษย์แมลง' }, names: ['สี่เกราะสวรรค์'] },
  ],
  ไบน์ดิ้งทรี: [
    { kind: 'triggerCounter', levels: [], steps: [{ do: 'buffChosen', amount: 10000, ally: true, filter: { types: SPIRIT } }, { do: 'guardUTriggerIf', filter: { color: 'green' } }] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }] },
  ],
  อัลติเมททอร์นาโด: [
    {
      kind: 'magic',
      timing: 'flash',
      noDispersion: true,
      steps: [
        { do: 'exhaustOpponent', count: 1, filter: { types: ['ultimate'], noBraves: true } },
        when({ any: [{ rush: { color: 'red', count: 1 } }, { rush: { color: 'ultimate', count: 1 } }] }, [{ do: 'destroyOpponentBrave' }]),
        when({ any: [{ rush: { color: 'blue', count: 1 } }, { rush: { color: 'ultimate', count: 1 } }] }, [
          { do: 'destroyChosenOpponent', filter: { types: ['ultimate'], minCost: 6, maxCost: 7, noBraves: true } },
        ]),
      ],
    },
  ],
  'อัลติเมท แมนทิส': [
    // [ร่วมร่าง] เมื่อโจมตี/ป้องกันขณะร่วมร่าง: คู่แข่งเลือกเสื่อมสภาพอัลติเมทของตัวเอง 1 ตัว
    { kind: 'trigger', on: ['attack', 'block'], levels: U345, if: braved, steps: [{ do: 'opponentExhaustsOwn', count: 1, filter: { types: ['ultimate'] } }] },
    uTrigger(U45, [
      {
        do: 'turnTrigger',
        on: 'allyAttackHitLife',
        filter: { types: SPIRITISH, anyOf: [{ color: 'red' }, { color: 'green' }, { color: 'blue' }] },
        steps: [{ do: 'opponentLifeToReserve', count: 1 }],
      },
    ]),
  ],
  // ---------------------------------------------------------------- เหลือง (BS29)
  บูแบล็ค: [
    { kind: 'summonSymbol', levels: ALL2, filter: { types: ['ultimate'] }, color: 'yellow', count: 1 },
    { kind: 'trigger', on: 'destroyedByOpponent', levels: [2], steps: [{ do: 'debuffChosenOpponent', amount: 5000, filter: { types: SPIRIT } }] },
  ],
  เคปเพนตันฝึกหัดเวทมนตร์: [
    { kind: 'replaceDestroy', levels: ALL3, subject: { self: true }, battle: true, discard: { color: 'yellow' }, state: 'exhausted' },
    // ฟื้นสภาพ (ด้วยเอฟเฟกต์ใดก็ได้) ในแอทแท็คสเต็ปของคู่แข่ง = ทำลาย
    { kind: 'destroyRefreshedByEffect', levels: ALL3, types: ['ultimate'], attackStepOnly: true, anySource: true },
  ],
  นางฟ้ามิสเอล: [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL2,
      steps: [when({ usedFewerThan: { key: 'bs24-misuel', max: 1 } }, [{ do: 'markOnce', key: 'bs24-misuel' }, { do: 'revealPickRestTrash', count: 4, filter: { types: ['magic'] } }])],
    },
    { kind: 'dispersion', levels: [2], count: 2 },
  ],
  'ปรมาจารย์ดาบนักดนตรี โอลิเวียล': [
    { kind: 'braveIgnoreCondition', levels: ALL3, filter: { names: ['ปรมาจารย์ดาบนักดนตรี โอลิเวียล'] }, brave: { family: SWORD } },
    {
      kind: 'trigger',
      on: 'attack',
      levels: ALL3,
      steps: [
        when({ usedFewerThan: { key: 'bs24-olivier', max: 1 } }, [
          may('ให้เอฟเฟกต์ [เมื่อเบรฟนี้ถูกอัญเชิญ] ของเบรฟ [ดาบกระบี่] ทำงาน', [{ do: 'markOnce', key: 'bs24-olivier' }, { do: 'braveSummonEffect', filter: { family: SWORD } }]),
        ]),
      ],
    },
    { kind: 'trigger', on: 'attack', levels: L23, if: braved, steps: [{ do: 'disableChosenOpponent', filter: { types: ['ultimate'] }, blockOnly: true }] },
  ],
  นางฟ้ามาร์เชล: [
    { kind: 'dispersion', levels: ALL3, count: 2 },
    { kind: 'replaceDestroy', levels: L23, subject: { self: true }, battle: true, state: 'refresh', exhaustOwn: { types: ['spirit', 'ultimate', 'brave'], color: 'yellow' } },
  ],
  'หกจักรพรรดิยักษ์ ซีซ': [
    { kind: 'handCostSet', levels: [], self: true, filter: {}, cost: 6, if: { lifeAtMost: 3 } },
    // Holy Life
    { kind: 'trigger', on: 'attackHitLife', levels: L23, steps: [{ do: 'gainLifeFromVoid', count: 1 }] },
  ],
  'ปรมาจารย์ดาบนางฟ้า โมโมเอล': [
    // [ร่วมร่าง] U Trigger: ฮิต = ในการต่อสู้นี้ BP-10000 · Critical Hit (การ์ดสปิริต/เมจิค) = ทำลายตัวนั้นถ้ากลายเป็น BP0 จากผลฮิตนี้
    uTrigger(
      U345,
      [
        when(
          { uTriggerCard: { types: ['spirit', 'magic'] } },
          [{ do: 'debuffChosenOpponent', amount: 10000, filter: { types: SPIRIT }, untilBattleEnd: true, destroyAtZero: true }],
          [{ do: 'debuffChosenOpponent', amount: 10000, filter: { types: SPIRIT }, untilBattleEnd: true }],
        ),
      ],
      braved,
    ),
    { kind: 'lifeImmuneLowCost', levels: U45, filter: { textIncludes: ['Rush'] } },
  ],
  'อัลติเมท อีซึนะ': [
    { kind: 'ultimateSymbolsAlso', levels: U345, colors: ['red', 'yellow'], if: { ownMainStep: true } },
    uTrigger(U45, [{ do: 'battleUnblockableLowerLevel' }]),
  ],
  'อัลติเมท บีฮีมอธ': [
    { kind: 'alsoSpiritInHand', levels: [] },
    uTrigger(U345, [
      { do: 'opponentLevelOneThisTurn', ultimates: true },
      when({ uTriggerCard: { maxCost: 3 } }, [
        { do: 'unblockableBySpiritsThisTurn', filter: { types: ['spirit', 'ultimate', 'brave'], color: 'yellow', nameIncludes: ['บีฮีมอธ'] } },
        { do: 'unblockableByUltimatesThisTurn', filter: { types: ['spirit', 'ultimate', 'brave'], color: 'yellow', nameIncludes: ['บีฮีมอธ'] } },
      ]),
    ]),
  ],
  'คทาวิญญาณดารา สปิก้า': [
    { kind: 'trigger', on: 'summon', levels: [1], steps: [{ do: 'showFromHand', filter: { types: ['magic'] }, fromTrash: true }] },
    {
      kind: 'trigger',
      on: 'attack',
      granted: true,
      levels: [],
      if: { all: [{ selfIs: { types: ['ultimate'] } }, { usedFewerThan: { key: 'bs24-spica', max: 1 } }] },
      steps: [may('ให้เอฟเฟกต์ [Flash] ของการ์ดเมจิคคอสต์ 5 นอกมือทำงาน', [{ do: 'markOnce', key: 'bs24-spica' }, { do: 'shownMagicEffect', filter: { types: ['magic'], minCost: 5, maxCost: 5 } }])],
    },
  ],
  'ดาบเทพดาวศุกร์ วีนัสเซเบอร์': [
    { kind: 'braveCostAs', levels: [], cost: 0, granted: true },
    { kind: 'uTriggerCritical', levels: [], granted: true },
  ],
  หอดนตรีริธมิค: [
    { kind: 'spiritSoulNull', levels: ALL2, maxCost: 3 },
    {
      kind: 'trigger',
      on: 'allyDestroyed',
      levels: [2],
      attackStepOnly: true,
      oncePerBatch: true,
      subject: { byOpponent: true, card: { textIncludes: ['Dispersion'] } },
      steps: [draw(1), may('นำสปิริตที่ถูกทำลายกลับขึ้นมือ', [{ do: 'subjectToHand', batch: true }])],
    },
  ],
  แอบโซลูทซีโร่: [
    {
      kind: 'triggerCounter',
      levels: [],
      steps: [{ do: 'ifUTriggerCard', filter: { color: 'yellow' }, steps: [{ do: 'negateChosenThisTurn', filter: { types: ['ultimate'], inBattle: true }, opponentOnly: true }] }],
    },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'symbolsZeroChosen', filter: { types: ['spirit', 'ultimate', 'brave'] } }] },
  ],
  เฮฟเวนส์พันนิช: [
    { kind: 'magic', timing: 'flash', steps: [{ do: 'revealCompareCost', then: [{ do: 'debuffChosenOpponent', amount: 15000, filter: { types: ['spirit', 'ultimate', 'brave'] } }] }] },
  ],
  'อัครเทวดา ซัน-ดาร์ก': [
    { kind: 'dispersion', levels: ALL3, count: 3 },
    { kind: 'trigger', on: 'attack', levels: ALL3, steps: [{ do: 'debuffChosenOpponent', amount: 10000, filter: { types: ['spirit', 'ultimate', 'brave'] }, untilBattleEnd: true }] },
    // สปิริตที่มี Dispersion ของเราได้รับ: เมื่อโจมตี/ป้องกัน เทิร์นละ 1 ครั้ง (นับแยกต่อตัว) ใช้เมจิคในมือไม่จ่ายคอสต์
    {
      kind: 'trigger',
      on: ['allyAttack', 'allyBlock'],
      levels: L23,
      attackStepOnly: true,
      subject: { types: ['spirit', 'brave'], card: { textIncludes: ['Dispersion'] } },
      steps: [
        when({ subjectUsedFewerThan: { key: 'bs24-san-dark', max: 1 } }, [
          may('ใช้งานการ์ดเมจิคในมือ 1 ใบโดยไม่จ่ายคอสต์', [{ do: 'markSubjectOnce', key: 'bs24-san-dark' }, { do: 'useMagicFromHandFree' }]),
        ]),
      ],
    },
  ],
  // ---------------------------------------------------------------- ฟ้า (BS29)
  'นักรบสมิง สกายลาร์ค': [
    { kind: 'trigger', on: 'allyAttack', levels: ALL3, subject: { types: ['spirit', 'ultimate', 'brave'], family: SWORD_USER }, steps: [{ do: 'voidCore', to: 'ally', count: 1, filter: { types: ['nexus'] } }] },
  ],
  'ช่างมนุษย์มังกร กากะ': [{ kind: 'maxLevelAllies', levels: ALL2, filter: { types: ['spirit', 'ultimate', 'brave'], family: SWORD_USER, hasBraves: true }, if: { attackStep: true } }],
  'นักวิจัย นอร์ด': [
    {
      kind: 'trigger',
      on: 'allyAttack',
      levels: ALL2,
      ownTurnOnly: true,
      attackStepOnly: true,
      subject: { types: SPIRIT, family: RESEARCHER },
      steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxCost: 0 }, costPlusPer: { per: { allies: { types: SPIRIT, family: RESEARCHER } }, amount: 1 } }],
    },
  ],
  'พลปืนใหญ่โจรสลัด ฮาร์วีย์': [
    { kind: 'opponentAttackBan', levels: ALL3, if: { oppTurn: true }, filter: { types: ['spirit', 'ultimate', 'brave'], maxCost: 3 } },
    summonBolt(L23, [6, 8]),
  ],
  'ปรมาจารย์ดาบสัตว์ทะเล ซอร์ดไฮดรา': [
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [{ do: 'destroyChosenOpponent', filter: { types: ['ultimate'], maxCost: 3 } }] },
    { kind: 'braveIgnoreCondition', levels: ALL3, filter: { names: ['ปรมาจารย์ดาบสัตว์ทะเล ซอร์ดไฮดรา'] }, brave: { family: SWORD } },
    {
      kind: 'activated',
      levels: L23,
      timing: 'attackFlash',
      if: { selfAttacking: true },
      maxPerTurn: 1,
      label: 'นำเบรฟ [ดาบกระบี่] บนฟิลด์มาร่วมร่าง: ทำลายสปิริตที่มี Rush ของคู่แข่ง',
      steps: [
        {
          do: 'braveFieldOntoUltimate',
          filter: { types: ['brave'], family: SWORD },
          ontoSelf: true,
          thenIf: { opponentHas: { types: SPIRIT, textIncludes: ['Rush'] } },
          then: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, textIncludes: ['Rush'] } }],
        },
      ],
    },
  ],
  'หกจักรพรรดิยักษ์ อัลเบียน': [{ kind: 'handCostSet', levels: [], self: true, filter: {}, cost: 6, if: { lifeAtMost: 3 } }, assault(L23, 1)],
  'ปรมาจารย์ดาบสมิงวิหค เพเรกริน': [
    uTrigger(U345, [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxCost: 7 } }]),
    { kind: 'trigger', on: 'attack', levels: U45, if: braved, steps: [{ do: 'voidCore', to: 'ally', count: 2, filter: { types: ['nexus'] } }] },
  ],
  // "เบรฟของสปิริต/อัลติเมทร่วมร่างของคู่แข่งถือว่ามีคอสต์ 0" = ตอนเลือกเป้าของเอฟเฟกต์นี้ นับคอสต์ไม่รวมเบรฟ (แบบฟริเกต โกเล็ม)
  'อัลติเมท อิมพีเรียลไฮดรา': [uTrigger([4], [{ do: 'destroyChosenOpponent', filter: { types: ['spirit', 'ultimate', 'brave'], cost: 7, ignoreBraveCost: true } }])],
  'ยักษ์เทพรุ่นใหม่ ไบรเวอร์': [
    { kind: 'alsoSpiritInHand', levels: [], summonBoltOnly: true },
    uTrigger(U345, [{ do: 'returnFromTrash', filter: { types: ['spirit'], textIncludes: ['Summon Bolt'] } }]),
    { kind: 'trigger', on: 'attack', levels: U45, steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxCost: 5 } }] },
  ],
  'ดาบคู่ ริเจลเอดจ์': [
    { kind: 'trigger', on: 'summon', levels: [1], if: { braveOnHost: true }, steps: [draw(2), { do: 'discard', count: 2 }] },
    {
      kind: 'trigger',
      on: 'refreshedByEffect',
      granted: true,
      levels: [],
      if: { all: [{ selfIs: { types: ['ultimate'] } }, { selfAttacking: true }] },
      steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT }, costFrom: 'self' }],
    },
  ],
  'ดาบเทพดาวพุธ เมอร์คิวรีเบลด': [{ kind: 'braveCostAs', levels: [], cost: 0, granted: true }, assault([], 1, true)],
  สุสานที่จักรพรรดิดาบหลับใหล: [
    { kind: 'burstDrawBan', levels: ALL2, exceptColor: 'blue' },
    {
      kind: 'trigger',
      on: 'allyAttack',
      levels: [2],
      ownTurnOnly: true,
      attackStepOnly: true,
      subject: { types: ['spirit', 'ultimate', 'brave'], family: SWORD_USER },
      steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxCost: 6 } }],
    },
  ],
  แฮมเมอร์อิมแพ็ค: [
    { kind: 'magic', timing: 'main', noDispersion: true, steps: [{ do: 'hammerImpact' }] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 2000, filter: { types: ['spirit', 'ultimate', 'brave'] } }] },
  ],
  อิมพีเรียลเบิร์ส: [
    { kind: 'burst', on: 'afterOpponentHandIncreased', steps: [{ do: 'destroyChosenOpponent', filter: { types: ['ultimate'], maxCost: 5 } }] },
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        { do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxCost: 4 } },
        when({ any: [{ rush: { color: 'red', count: 1 } }, { rush: { color: 'ultimate', count: 1 } }] }, [{ do: 'destroyChosenOpponent', filter: { types: ['nexus'] } }]),
      ],
    },
  ],
  'ปรมาจารย์ดาบใหญ่ อีเกิลเลน': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL3,
      steps: [
        { do: 'revealSummon', count: 7, filter: { types: ['spirit', 'ultimate'], family: SWORD_USER, maxCost: 8 }, max: null, ignoreCondition: true, rest: 'trash', noTriggers: true },
        when({ rush: { color: 'ultimate', count: 2 } }, [{ do: 'returnFromTrash', filter: { types: ['brave'], family: SWORD }, count: 2 }]),
      ],
    },
  ],
};

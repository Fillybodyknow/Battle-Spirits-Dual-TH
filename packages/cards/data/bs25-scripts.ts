/**
 * สคริปต์เอฟเฟกต์ของชุด BS25 (การ์ดพิมพ์ BS30 · "ชุด: BS25")
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i, null = ยังไม่รองรับใน engine
 *
 * การ์ด 6 สี (BS30-040 โรโร / 054 อันทาร์ค / 071 ทวีปพลิกผัน) นำเข้าพร้อมสีแดง
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';
import type { Color } from '../src/schema';

type ScriptAbility = Exclude<CardScript[number], null | unknown[]>;

/** สปิริต (Brave ที่อยู่เดี่ยวนับเป็นสปิริต) */
const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const SPIRITISH: CardFilter['types'] = ['spirit', 'ultimate', 'brave'];
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const L2 = [2];
const L23 = [2, 3];
const U345 = [3, 4, 5];
const U45 = [4, 5];
const NO = { label: 'ไม่ใช้', steps: [] as Step[] };
const braved: Condition = { selfBraved: true };
const ownAttackStep: Condition = { ownAttackStep: true };

/** 調査員 */
const RESEARCHER = 'นักวิจัย';
/** 剣刃 */
const SWORD = 'ดาบกระบี่';
/** 剣使 */
const SWORD_USER = 'จอมดาบ';
/** 竜人 */
const RYUJIN = 'มนุษย์มังกร';
/** 武竜 */
const BUDRAGON = 'มังกรยุทธ์';

const RORO = 'นักวิจัยฝึกหัด โรโร';
const ANTARC = 'ราชินีสูงสุด อันทาร์ค';
const EAGREN = 'ปรมาจารย์ดาบใหญ่ อีเกิลเลน';
const OVERLAY = 'เทพประกายสูงสุด อัลติเมท โอเวอร์เลย์';
/** ทวีปพลิกผัน Lv2: นักวิจัย 6 คน */
const SIX_RESEARCHERS = ['นักวิจัย ออซซาเนีย', 'นักวิจัย ฟลิก', 'นักวิจัย ราเท็น', 'นักวิจัย เอวโร', 'นักวิจัยนักร้อง อาร์เชีย', 'นักวิจัย นอร์ด'];
const SIX_COLORS: Color[] = ['red', 'purple', 'green', 'white', 'yellow', 'blue'];

const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', ...(cond ? { if: cond } : {}), options: [{ label, steps }, NO] });
const when = (cond: Condition, steps: Step[], elseSteps?: Step[]): Step => ({ do: 'when', if: cond, steps, ...(elseSteps ? { else: elseSteps } : {}) });
const draw = (count = 1): Step => ({ do: 'draw', count });
const destroyBp = (maxBp: number, types: CardFilter['types'] = SPIRIT): Step => ({ do: 'destroyChosenOpponent', filter: { types, maxBp } });
/** U Trigger เมื่ออัลติเมทนี้โจมตี */
const uTrigger = (levels: number[], then: Step[], cond?: Condition): ScriptAbility => ({
  kind: 'trigger',
  on: 'attack',
  levels,
  ...(cond ? { if: cond } : {}),
  steps: [{ do: 'uTrigger', then }],
});
/** Spirit Soul : สี — เมื่อเราอัญเชิญการ์ดอัลติเมท สปิริตนี้ได้รับเจ็มสีนั้น 1 เม็ด */
const spiritSoul = (levels: number[], color: Color): ScriptAbility => ({ kind: 'summonSymbol', levels, filter: { types: ['ultimate'] }, color, count: 1 });

/** อันทาร์ค: ผลฮิตของ U Trigger */
const ANTARC_HIT: Step[] = [destroyBp(10000), { do: 'voidCore', to: 'self', count: 1 }];

/** 機獣 */
const MACHINE_BEAST = 'สมิงจักรกล';
/** 甲竜 */
const ARMORED_DRAGON = 'มังกรติดเกราะ';
/** Double U Trigger (ป้องกัน/โจมตี) */
const doubleUTrigger = (levels: number[], on: 'attack' | 'block', then: Step[]): ScriptAbility => ({ kind: 'trigger', on, levels, steps: [{ do: 'uTrigger', double: true, then }] });
/** 無魔 */
const UNDEAD = 'ผีอมตะ';
/** 冥主 */
const HELL_LORD = 'เจ้านรก';
/** Poison Blade : N — เมื่อสปิริตนี้โจมตี/ป้องกัน วางการ์ดใบบนสุดเด็คคู่แข่ง N ใบไว้ใต้สปิริต/อัลติเมทคู่แข่ง */
const poisonBlade = (levels: number[], n: number): ScriptAbility => ({ kind: 'trigger', on: ['attack', 'block'], levels, steps: [{ do: 'poisonBlade', count: n }] });
/** ป้องกัน = ตอนเทิร์นคู่แข่ง */
const oppAttackStep: Condition = { all: [{ attackStep: true }, { oppTurn: true }] };

/** 異合 */
const COMPOSITE = 'ร่างประกอบ';
/** 殻人 */
const INSECTOID = 'มนุษย์แมลง';
const rushGreen: Condition = { rush: { color: 'green', count: 1 } };
/** Summon Bolt: คอสต์ a/b "เมื่อสปิริตนี้โจมตี/ป้องกัน": เมื่อจบการต่อสู้ ทำลายสปิริตนี้ เพื่ออัญเชิญสปิริตเผ่าเดียวกันคอสต์ a หรือ b จากมือไม่จ่ายคอสต์ (แบบ bs24-scripts) */
const boltFilter = (costs: number[]): CardFilter => ({ types: ['spirit'], costIn: costs, sameFamilyAs: 'self' });
const summonBolt = (levels: number[], costs: number[]): ScriptAbility => ({
  kind: 'trigger',
  on: ['attack', 'block'],
  levels,
  steps: [
    {
      do: 'atBattleEnd',
      steps: [
        {
          do: 'chooseOne',
          options: [
            {
              label: `Summon Bolt: ทำลายสปิริตนี้ เพื่ออัญเชิญสปิริตคอสต์ ${costs.join('/')} เผ่าเดียวกันจากมือไม่จ่ายคอสต์`,
              if: { all: [{ selfCoresAtLeast: 1 }, { summonBoltCandidate: boltFilter(costs) }] },
              steps: [{ do: 'destroySelf' }, { do: 'summonFromHandFree', filter: boltFilter(costs), summonBolt: true }],
            },
            {
              label: `Summon Bolt: อัญเชิญสปิริตคอสต์ ${costs.join('/')} เผ่าเดียวกันจากมือไม่จ่ายคอสต์`,
              if: { all: [{ summonBoltAfterBattleLoss: true }, { summonBoltCandidate: boltFilter(costs) }] },
              steps: [{ do: 'summonFromHandFree', filter: boltFilter(costs), summonBolt: true }],
            },
            NO,
          ],
        },
      ],
    },
  ],
});
const READY_NEXUS: Condition = { allyHas: { types: ['nexus'], state: 'refresh' } };
/** Assault: N "เมื่อสปิริต/อัลติเมทนี้โจมตี": เทิร์นละไม่เกิน N ครั้ง เสื่อมสภาพเน็กซัสเรา 1 ใบ เพื่อฟื้นสภาพ (แบบ bs24-scripts) */
const assault = (levels: number[], n: number): ScriptAbility => ({
  kind: 'trigger',
  on: 'attack',
  levels,
  steps: [
    may(
      `[Assault: ${n}] เสื่อมสภาพเน็กซัสเรา 1 ใบ: ฟื้นสภาพการ์ดนี้`,
      [{ do: 'markOnce', key: 'assault' }, { do: 'exhaustOwn', filter: { types: ['nexus'], state: 'refresh' } }, { do: 'refreshSelf' }, { do: 'assaultFired' }],
      { all: [{ usedFewerThan: { key: 'assault', max: n } }, { selfExhausted: true }, READY_NEXUS] },
    ),
  ],
});

export const BS25_SCRIPTS: Record<string, CardScript> = {
  // ---------------------------------------------------------------- แดง (BS30)
  'ผู้รอดชีวิต ริวแมน ฟัลโก': [
    [
      { kind: 'noMill', levels: ALL2 },
      { kind: 'destroyImmune', levels: ALL2, scope: { self: true } },
    ],
    spiritSoul(L2, 'red'),
  ],
  'นักวิจัย ออซซาเนีย': [
    {
      kind: 'trigger',
      on: 'allyAttack',
      subject: { family: RESEARCHER },
      ownTurnOnly: true,
      levels: ALL3,
      steps: [{ do: 'buffSubject', amount: 3000, untilBattleEnd: true }, when({ not: { handAtLeast: 5 } }, [draw()])],
    },
  ],
  'มังกรขนดาบ ยูทิแรนนัส': [
    { kind: 'trigger', on: 'attack', levels: ALL3, steps: [draw(), when({ allyHas: { types: SPIRIT, family: BUDRAGON } }, [{ do: 'buffSelf', amount: 5000, untilBattleEnd: true }])] },
  ],
  คิงวัลเจอร์: [
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [{ do: 'returnFromTrash', filter: { types: ['spirit'], textIncludes: ['Spirit Soul'] }, all: true }] },
    { kind: 'extraSymbol', levels: L23, color: 'red', count: 1, allies: { types: SPIRIT, textIncludes: ['Spirit Soul'] } },
  ],
  'มังกรดาบเทพ ฟัลชิออน': [
    // "ในมือ/เด็ค" (การ์ดในเด็ค: ตัวกรองคอสต์ของเอฟเฟกต์ที่เปิด/อัญเชิญจากเด็ค)
    { kind: 'handCostSet', levels: ALL3, filter: { names: [EAGREN, OVERLAY] }, cost: 4, deck: true },
    {
      kind: 'trigger',
      on: 'allyAttack',
      subject: { types: ['ultimate'], family: SWORD_USER },
      ownTurnOnly: true,
      levels: ALL3,
      steps: [{ do: 'destroyChosenOpponent', filter: { types: ['ultimate'] }, bpFrom: 'subject' }],
    },
    { kind: 'trigger', on: 'attack', levels: L23, if: braved, steps: [destroyBp(7000)] },
  ],
  'ริวแมน เคอนิก': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL3,
      steps: [destroyBp(12000), { do: 'destroyChosenOpponent', filter: { types: ['ultimate'], maxBp: 20000 } }, { do: 'destroyChosenOpponent', filter: { types: ['nexus'] } }],
    },
    { kind: 'bounceImmuneAllies', levels: ALL3, filter: { names: ['ริวแมน เคอนิก'] } },
    { kind: 'staticBp', levels: L23, if: ownAttackStep, scope: { self: true }, amount: 10000, perAllies: { types: SPIRITISH, family: RYUJIN, notSelf: true } },
  ],
  [RORO]: [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL3,
      steps: [
        {
          do: 'chooseOne',
          options: [
            {
              label: 'นำการ์ดสปิริตเผ่า [นักวิจัย] (นอกจากโรโร) ในแทรช สีละ 1 ใบ กลับขึ้นมือ',
              if: { trashHas: { types: ['spirit'], family: RESEARCHER, excludeNames: [RORO] } },
              steps: SIX_COLORS.map((color): Step => ({ do: 'returnFromTrash', filter: { types: ['spirit'], family: RESEARCHER, color, excludeNames: [RORO] } })),
            },
            { label: `นำ [${ANTARC}] ในแทรช 1 ใบ กลับขึ้นมือ`, if: { trashHas: { names: [ANTARC] } }, steps: [{ do: 'returnFromTrash', filter: { names: [ANTARC] } }] },
          ],
        },
      ],
    },
    (['purple', 'green', 'white', 'yellow', 'blue'] as Color[]).map((color): ScriptAbility => ({ kind: 'symbolAlsoColor', levels: ALL3, color })),
  ],
  'ปรมาจารย์ดาบเพลิง ริวแมน ซอร์ดวิง': [
    [
      { kind: 'ignoreSummonCondition', levels: U345, filter: { types: ['ultimate'], family: RYUJIN }, always: true },
      { kind: 'ultimateSymbolsAlso', levels: U345, colors: ['red'], filter: { types: ['ultimate'], color: 'red' } },
    ],
    { kind: 'trigger', on: ['attack', 'block'], levels: U45, if: braved, steps: [{ do: 'uTrigger', then: [destroyBp(10000)] }] },
  ],
  'ริวแมน ซอร์ดเบรกเกอร์': [
    { kind: 'trigger', on: 'summon', levels: U345, steps: [{ do: 'destroyOpponentBrave' }] },
    uTrigger(U45, [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT }, bpFrom: 'self' }]),
  ],
  [ANTARC]: [
    uTrigger([3, 4, 5, 6], ANTARC_HIT),
    {
      kind: 'trigger',
      on: 'allyAttack',
      subject: { family: RESEARCHER },
      ownTurnOnly: true,
      noStack: true,
      levels: [5, 6],
      steps: [may(`ทำ U Trigger ของ ${ANTARC}`, [{ do: 'uTrigger', then: ANTARC_HIT }])],
    },
  ],
  'ดาบโล่ดวงดาว อาร์คทูรัส': [spiritSoul([1], 'red'), { kind: 'bounceImmuneAllies', levels: [], filter: {}, granted: true }],
  'ขวานดาวใหญ่ อัลเดบารัน': [
    { kind: 'trigger', on: 'summon', levels: [1], steps: [{ do: 'destroyOpponentBrave', hostFilter: { types: SPIRIT } }] },
    {
      kind: 'trigger',
      on: 'uTriggerGuarded',
      granted: true,
      levels: [],
      subject: { self: true },
      if: { selfAttacking: true },
      steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRITISH, maxBp: 20000 } }],
    },
  ],
  เครื่องตรวจจับดาบกระบี่แห่งมังกรแดง: [
    { kind: 'drawStep', levels: ALL2, extraDraw: [{ amount: 1 }], after: [{ do: 'discard', count: 1 }] },
    {
      kind: 'activated',
      levels: L2,
      timing: 'attackFlash',
      label: 'เสื่อมสภาพเน็กซัสนี้: เปิดการ์ด 2 ใบจากบนสุดเด็ค นำเบรฟสีแดงเผ่า [ดาบกระบี่] 1 ใบขึ้นมือ',
      if: { not: { selfExhausted: true } },
      steps: [{ do: 'exhaustSelf' }, { do: 'revealPickRestTrash', count: 2, filter: { types: ['brave'], color: 'red', family: SWORD }, rest: 'bottom' }],
    },
  ],
  ทวีปพลิกผัน: [
    { kind: 'trigger', on: 'coreStep', levels: ALL2, oncePerTurn: true, steps: [{ do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT, family: RESEARCHER } }] },
    { kind: 'staticBp', levels: L2, if: { all: SIX_RESEARCHERS.map((n): Condition => ({ allyHas: { names: [n] } })) }, scope: { own: { types: SPIRIT } }, amount: 10000 },
  ],
  เบิร์นนิ่งซอร์ด: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [{ do: 'braveFromHandOnto', filter: { types: ['brave'] }, host: { types: ['ultimate'], family: SWORD_USER }, pay: true, then: [{ do: 'refreshChosen' }] }],
    },
  ],
  เฟลมมีทิเออร์: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'ทำลายสปิริต BP ไม่เกิน 3000 ของคู่แข่งทั้งหมด', steps: [{ do: 'destroyAllOpponent', filter: { types: SPIRIT, maxBp: 3000 } }] },
            { label: 'ทำลายอัลติเมท BP ไม่เกิน 6000 ของคู่แข่งทั้งหมด', steps: [{ do: 'destroyAllOpponent', filter: { types: ['ultimate'], maxBp: 6000 } }] },
          ],
        },
      ],
    },
  ],
  'เทพดาบไร้เทียมทาน ริวแมน ก็อดซอร์ด': [
    {
      kind: 'trigger',
      on: 'attack',
      levels: ALL3,
      // Q5247: ถูกทำลาย (ออกจากสนาม) ก่อนจบการต่อสู้ = ท่อนอัญเชิญไม่ทำงาน (ผู้เล่นรายงาน 86.3.1)
      steps: [draw(), { do: 'atBattleEnd', steps: [{ do: 'requireSelfLevel', levels: ALL3 }, { do: 'summonFromHandFree', filter: { types: ['spirit', 'ultimate'], families: [SWORD_USER, RYUJIN] } }] }],
    },
    [
      { kind: 'trigger', on: 'attack', levels: L23, if: braved, steps: [{ do: 'chooseBlockers', direct: true, filter: { types: SPIRITISH } }] },
      // ตีระบุแล้วอัลติเมทที่ระบุป้องกัน = สปิริตนี้ BP+15000
      { kind: 'trigger', on: 'blocked', levels: L23, if: { all: [braved, { directAttack: true }, { battleBlockedBy: { types: ['ultimate'] } }] }, steps: [{ do: 'buffSelf', amount: 15000, untilBattleEnd: true }] },
    ],
  ],
  'ริวแมน เดอะ ฟอร์มูลาร์': [
    {
      kind: 'trigger',
      on: 'attack',
      levels: U345,
      steps: [
        {
          do: 'uTrigger',
          then: [
            may('ทำลายอัลติเมท BP ไม่เกิน 15000 ของคู่แข่ง 1 ตัว: ส่งไลฟ์คู่แข่ง 1 เม็ดไปที่รีเสิร์ฟ', [
              { do: 'destroyChosenOpponent', filter: { types: ['ultimate'], maxBp: 15000 } },
              { do: 'ifDestroyed', filter: { types: ['ultimate'], opponent: true }, steps: [{ do: 'opponentLifeToReserve', count: 1 }] },
            ], { opponentHas: { types: ['ultimate'], maxBp: 15000 } }),
          ],
        },
        // หลัง U Trigger (ฮิตหรือไม่ก็ได้): ไลฟ์เราไม่เกิน 3 = XU Trigger
        when({ lifeAtMost: 3 }, [
          {
            do: 'uTrigger',
            then: [may('ทำลายสปิริต BP ไม่เกิน 15000 ของคู่แข่ง 1 ตัว: อัลติเมทนี้ฟื้นสภาพ', [destroyBp(15000), { do: 'ifDestroyed', filter: { types: ['spirit', 'brave'], opponent: true }, steps: [{ do: 'refreshSelf' }] }], { opponentHas: { types: SPIRIT, maxBp: 15000 } })],
          },
        ]),
      ],
    },
  ],

  // ---------------------------------------------------------------- ขาว (BS30)
  'ผู้รอดชีวิต สโนว์แรบบี้': [
    [
      { kind: 'noMill', levels: ALL2 },
      { kind: 'destroyImmune', levels: ALL2, scope: { self: true } },
    ],
    {
      kind: 'trigger',
      on: 'allyUTriggeredByOpponent',
      subject: { card: { types: ['spirit', 'ultimate'], family: MACHINE_BEAST } },
      levels: L2,
      steps: [may('นำการ์ดเผ่า [สมิงจักรกล] ที่ถูกวางที่แทรชโดย U Trigger ของคู่แข่งขึ้นมือ', [{ do: 'subjectToHand' }])],
    },
  ],
  บาซิแลนซ์: [
    {
      kind: 'trigger',
      on: 'allyWonBattle',
      subject: { self: true },
      oppTurnOnly: true,
      levels: ALL2,
      steps: [{ do: 'summonFromHandFree', filter: { types: ['spirit'], family: ARMORED_DRAGON } }],
    },
    { kind: 'staticBp', levels: L2, scope: { self: true }, amount: 3000, perAllies: { types: SPIRITISH, family: ARMORED_DRAGON } },
  ],
  'มังกรมารเกราะ ฟาฟเนอร์': [
    { kind: 'trigger', on: 'oppSummoned', subject: { card: { types: ['ultimate'], maxBp: 5000 } }, levels: ALL2, steps: [{ do: 'voidCore', to: 'reserve', count: 1 }] },
    { kind: 'trigger', on: 'attack', levels: L2, steps: [may('ทิ้งเบิร์สของคู่แข่ง 1 ใบ: สปิริตนี้ไม่ถูกป้องกัน', [{ do: 'discardOpponentBurst' }, { do: 'ifBurstDiscarded', steps: [{ do: 'battleUnblockable' }] }], { opponentHasBurst: true, discardable: true })] },
  ],
  'แอร์เรด อีเกิล': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL2,
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'นำสปิริตของคู่แข่ง 1 ตัว กลับขึ้นมือ', if: { opponentHas: { types: SPIRIT } }, steps: [{ do: 'bounceOpponent', filter: { types: SPIRIT } }] },
            {
              label: 'นำสปิริตของคู่แข่งที่มี "เมื่อสปิริตนี้ถูกอัญเชิญ" 2 ตัว กลับไปไว้ใต้สุดเด็ค',
              if: { opponentHas: { types: SPIRIT, textIncludes: ['เมื่อสปิริตนี้ถูกอัญเชิญ'] } },
              steps: [{ do: 'bounceOpponent', filter: { types: SPIRIT, textIncludes: ['เมื่อสปิริตนี้ถูกอัญเชิญ'] }, to: 'deckBottom', count: 2 }],
            },
          ],
        },
      ],
    },
  ],
  'นักดาบเกราะ บลิซซาร์ด': [
    {
      kind: 'trigger',
      on: ['attack', 'block'],
      levels: ALL3,
      steps: [
        { do: 'bounceOpponent', filter: { types: SPIRIT, maxBp: 5000 } },
        when({ rush: { color: 'blue', count: 1 } }, [draw(2), { do: 'discard', count: 1 }]),
      ],
    },
    { kind: 'blockWhileExhausted', levels: L23, if: { all: [braved, oppAttackStep] } },
  ],
  'แทงก์โมบิล KV-2': [
    { kind: 'trigger', on: ['attack', 'block'], levels: ALL2, steps: [{ do: 'buffSelf', amount: 5000, untilBattleEnd: true }] },
    { kind: 'trigger', on: 'attack', levels: L2, if: braved, steps: [{ do: 'bounceOpponent', filter: { types: ['ultimate'] } }] },
  ],
  'ป้อมปราการเกราะ ไทไมต์': [
    doubleUTrigger([3, 4], 'block', [
      { do: 'buffSelf', amount: 5000, untilBattleEnd: true, per: { uTriggerHits: true } } as Step,
      when({ uTriggerHitsAtLeast: 2 }, [{ do: 'refreshSelf' }]),
    ]),
  ],
  'เทพจักรกลแห่งรุ่งอรุณ เดลลิง': [
    { kind: 'trigger', on: 'summon', levels: [3, 4], steps: [{ do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT, color: 'white' } }] },
    {
      kind: 'trigger',
      on: ['attack', 'block'],
      levels: [4],
      if: braved,
      steps: [{ do: 'uTrigger', then: [{ do: 'handCostSetBattle', filter: { types: ['magic'], color: 'white' }, cost: 1 }] }],
    },
  ],
  ไวท์ฟ็อกซ์: [
    {
      kind: 'trigger',
      on: 'attack',
      levels: U45,
      steps: [
        { do: 'uTrigger', then: [{ do: 'battleUnblockable', by: 'spirits' }] },
        // หลัง U Trigger (ฮิตหรือไม่ก็ได้): ไลฟ์เราไม่เกิน 3 = XU Trigger
        when({ lifeAtMost: 3 }, [{ do: 'uTrigger', then: [may('นำอัลติเมทของคู่แข่ง 1 ตัวกลับขึ้นมือ: อัลติเมทนี้ฟื้นสภาพ', [{ do: 'bounceOpponent', filter: { types: ['ultimate'] } }, { do: 'ifBounced', steps: [{ do: 'refreshSelf' }] }], { opponentHas: { types: ['ultimate'] } })] }]),
      ],
    },
  ],
  'กระบองสงครามดวงดาว อัลจีบา': [
    // [รวมร่าง] ผู้รวมร่างเป็นสปิริต: ต่อสู้กับอัลติเมทของคู่แข่ง = BP+5000
    { kind: 'staticBp', levels: [], granted: true, if: { all: [{ selfIs: { types: SPIRIT } }, { battlingOpponentType: 'ultimate' }] }, scope: { self: true }, amount: 5000 },
    // [รวมร่าง] ผู้รวมร่างเป็นอัลติเมท: โจมตี/ป้องกัน = วางคอร์จากวอยด์ 1 เม็ด
    { kind: 'trigger', on: ['attack', 'block'], granted: true, levels: [], if: { selfIs: { types: ['ultimate'] } }, steps: [{ do: 'voidCore', to: 'self', count: 1 }] },
  ],
  'ดาบเทพแสงจันทร์ วิงออฟลูน่า': [
    { kind: 'braveCostAs', levels: [], cost: 2, granted: true },
    {
      kind: 'trigger',
      on: 'attack',
      granted: true,
      levels: [],
      steps: [
        when(
          { opponentHasBurst: true },
          [{ do: 'discardOpponentBurst' }, { do: 'bounceOpponent', filter: { types: SPIRIT }, to: 'deckTop' }],
          [{ do: 'bounceOpponent', filter: { types: SPIRIT } }],
        ),
      ],
    },
  ],
  เครื่องตรวจจับดาบกระบี่แห่งผลึก: [
    // เจ็มของเน็กซัสนี้ (ขาว 1) เป็นขาว 3 = +2 เม็ดตอนจ่ายคอสต์อัญเชิญการ์ดสีขาว
    { kind: 'summonSymbol', levels: ALL2, if: { ownMainStep: true }, filter: { types: ['spirit', 'ultimate'], color: 'white' }, color: 'white', count: 2 },
    {
      kind: 'activated',
      levels: L2,
      timing: 'attackFlash',
      label: 'เสื่อมสภาพเน็กซัสนี้: เปิดการ์ด 2 ใบจากบนสุดเด็ค นำเบรฟสีขาวเผ่า [ดาบกระบี่] 1 ใบขึ้นมือ',
      if: { not: { selfExhausted: true } },
      steps: [{ do: 'exhaustSelf' }, { do: 'revealPickRestTrash', count: 2, filter: { types: ['brave'], color: 'white', family: SWORD }, rest: 'bottom' }],
    },
  ],
  ฟิวจ์บลาสต์: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'นำเน็กซัสของคู่แข่ง 1 ใบ กลับไปไว้บนสุดเด็ค', if: { opponentHas: { types: ['nexus'] } }, steps: [{ do: 'bounceOpponent', filter: { types: ['nexus'] }, to: 'deckTop' }] },
            { label: 'นำเบรฟของสปิริต/อัลติเมทรวมร่างของคู่แข่ง 1 ใบ กลับไปไว้บนสุดเด็ค', steps: [{ do: 'bounceOpponentBrave', to: 'deckTop' }] },
          ],
        },
      ],
    },
  ],
  ดรีมเกลเชีย: [
    {
      kind: 'burst',
      on: 'afterOpponentHandIncreased',
      steps: [{ do: 'bounceOpponent', filter: { types: SPIRIT }, per: { handIncrease: true } } as Step, { do: 'payToUseFlash' }],
    },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT } }] },
  ],
  'มังกรอสรพิษโลกจักรกล ยอร์มุนกันด์': [
    {
      kind: 'trigger',
      on: ['attack', 'block'],
      levels: ALL3,
      steps: [
        // "สปิริต/อัลติเมทของคู่แข่ง" = รวมอัลติเมท (บรรทัดนี้มีคำว่า "สปิริตเผ่า" เดี่ยว ๆ → spiritsOnly ทั้งบรรทัด ต้องระบุ types เอง · ผู้เล่นรายงาน 86.0.0: เลือกอัลติเมทไม่ได้)
        { do: 'opponentTotalBp', maxTotal: 5000, action: 'bounce', filter: { types: SPIRITISH } },
        { do: 'refreshChosenAlly', filter: { types: SPIRIT, family: ARMORED_DRAGON }, per: { bouncedByThis: true } } as Step,
      ],
    },
    { kind: 'ultimateBpSet', levels: L23, amount: 1000, ultLevels: [3, 4, 5] },
    // เบรฟ: ความสามารถ [รวมร่าง] = เอฟเฟกต์ของสปิริต (โดนกัน) · "เมื่อเบรฟนี้ถูกอัญเชิญ" = เอฟเฟกต์ของเบรฟ (ไม่โดนกัน · เจ้าของโปรเจกต์กำหนด)
    { kind: 'effectImmune', levels: [3], scope: 'self', types: ['spirit', 'magic'] },
  ],

  // ---------------------------------------------------------------- ม่วง (BS30)
  'โบน-สเกาท์': [
    { kind: 'summonConditionWeight', levels: ALL2, weight: 3 },
    {
      kind: 'trigger',
      on: 'destroyedByOpponent',
      levels: L2,
      steps: [{ do: 'summonFromTrash', filter: { types: ['spirit'], color: 'purple', costIn: [0, 1, 3] } }],
    },
  ],
  'ผู้รอดชีวิต ชีลเดนริตเตอร์': [
    [
      { kind: 'noMill', levels: ALL2 },
      { kind: 'destroyImmune', levels: ALL2, scope: { self: true } },
    ],
    {
      kind: 'trigger',
      on: 'allyUTriggeredByOpponent',
      subject: { card: { types: ['spirit', 'ultimate'], color: 'purple' } },
      attackStepOnly: true,
      levels: L2,
      steps: [may('อัญเชิญการ์ดสีม่วงที่ถูกวางที่แทรชโดย U Trigger ของคู่แข่ง (ไม่จ่ายคอสต์)', [{ do: 'summonCardFree', which: 'subject' }])],
    },
  ],
  'โบน-เบิร์ด': [{ kind: 'trigger', on: 'summon', levels: ALL2, steps: [{ do: 'millSelf', count: 3 }, draw()] }],
  'นักทวนนรก ชูโทริ': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL2,
      // สปิริตคู่แข่ง 1 ตัว: คอร์ทุกเม็ดมาจากตัวที่เลือกตัวเดียว (Q28699 · แบบเทพยักษ์บาซาระ)
      steps: [{ do: 'removeOpponentCores', count: 1, oneTarget: true, filter: { types: SPIRIT }, per: { allies: { types: SPIRITISH, family: HELL_LORD } } } as Step],
    },
  ],
  'โบน-กริฟฟอน': [
    {
      kind: 'trigger',
      on: 'attack',
      levels: ALL3,
      steps: [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRITISH } }, { do: 'ifDepleted', steps: [draw()] }],
    },
  ],
  'ดาร์คเนส-เคานต์': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL3,
      steps: [{ do: 'millSelf', count: 6 }, { do: 'summonFromTrashFree', filter: { types: ['brave'], family: SWORD }, max: 99, noTriggers: true }],
    },
    { kind: 'trigger', on: 'allyDestroyed', subject: { byOpponent: true, types: SPIRITISH, family: SWORD_USER }, levels: L23, steps: [draw()] },
  ],
  'อัศวินตกสวรรค์ เบเลียลด์': [
    // ตัวที่ออกจากสนามมีการ์ดอยู่ใต้ = ไลฟ์ 1 เม็ด (ไม่คูณตามจำนวนใบ · การ์ดจริง「相手のライフのコア1個」· ผู้เล่นรายงาน 86.7.6) · ไม่มีการ์ดใต้ = ไม่เกิดผล
    {
      kind: 'trigger',
      on: ['oppSpiritDestroyed', 'oppDepleted'],
      subject: { types: SPIRITISH },
      levels: ALL3,
      steps: [{ do: 'opponentLifeToReserve', count: 1, per: { underAny: true } } as Step],
    },
    poisonBlade(L23, 3),
  ],
  'ปรมาจารย์ดาบโครงกระดูก เอ็กโซสคัล': [
    {
      kind: 'trigger',
      on: 'attack',
      levels: U45,
      steps: [
        { do: 'uTrigger', then: [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT }, to: 'void' }] },
        // หลัง U Trigger: ไลฟ์เราไม่เกิน 3 = XU Trigger (คอร์ทั้งหมดของสปิริต/อัลติเมทคู่แข่ง 1 ตัว)
        when({ lifeAtMost: 3 }, [{ do: 'uTrigger', then: [{ do: 'removeOpponentCores', count: 99, oneTarget: true, filter: { types: SPIRITISH } }] }]),
      ],
    },
    { kind: 'noMill', levels: U45, if: braved },
  ],
  'แส้ดาวอสรพิษ ซาบิก': [
    { kind: 'trigger', on: 'summon', levels: [1], steps: [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRITISH, maxCost: 3 } }] },
    { kind: 'trigger', on: 'attack', granted: true, levels: [], steps: [{ do: 'chooseBlockers', direct: true, filter: { types: SPIRITISH, state: 'exhausted' } }] },
  ],
  'ดาบเทพดาวเสาร์ ซาเทิร์นสเลฟ': [
    { kind: 'braveCostAs', levels: [], cost: 2, granted: true },
    { kind: 'trigger', on: 'attack', granted: true, levels: [], if: { selfIs: { types: ['ultimate'] } }, steps: [{ do: 'copyUTrigger' }] },
  ],
  เครื่องตรวจจับดาบกระบี่แห่งอสรพิษคู่: [
    {
      kind: 'drawStep',
      levels: ALL2,
      extraDraw: [],
      before: [
        may(
          'แทนการจั่ว: นำการ์ดสีม่วงในแทรช 1 ใบ กลับขึ้นมือ',
          [{ do: 'returnFromTrash', filter: { color: 'purple' } }, { do: 'addDrawStepDraw', amount: 0, replace: true }],
          { all: [{ trashHas: { color: 'purple' } }, { not: { drawStepReplaced: true } }] },
        ),
      ],
    },
    {
      kind: 'activated',
      levels: L2,
      timing: 'attackFlash',
      label: 'เสื่อมสภาพเน็กซัสนี้: เปิดการ์ด 2 ใบจากบนสุดเด็ค นำเบรฟสีม่วงเผ่า [ดาบกระบี่] 1 ใบขึ้นมือ',
      if: { not: { selfExhausted: true } },
      steps: [{ do: 'exhaustSelf' }, { do: 'revealPickRestTrash', count: 2, filter: { types: ['brave'], color: 'purple', family: SWORD }, rest: 'bottom' }],
    },
  ],
  ดาร์คแมทเทอร์: [
    {
      kind: 'burst',
      on: 'afterAllyDestroyedByOpponent',
      steps: [{ do: 'trashToDeckChosen', filter: { color: 'purple' }, max: 6 }, draw(), { do: 'payToUseFlash' }],
    },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'destroyOpponentBrave' }] },
  ],
  เนโครไบรต์: [
    {
      kind: 'triggerCounter',
      levels: [],
      steps: [{ do: 'removeOpponentCores', count: 1, filter: { types: ['ultimate'] } }, { do: 'guardUTriggerIf', filter: { color: 'purple' } }],
    },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'summonFromTrashFree', filter: { types: ['spirit', 'ultimate', 'brave'], color: 'purple', maxCost: 3 } }] },
  ],
  'อัลติเมท ซันเด-มิลเลียน': [
    {
      kind: 'trigger',
      on: 'allyAttack',
      subject: { types: ['ultimate'], family: UNDEAD },
      ownTurnOnly: true,
      levels: U345,
      steps: [{ do: 'blockTax', reserveToTrash: 0, destroyBraved: true }],
    },
    {
      kind: 'trigger',
      on: 'allyDestroyed',
      subject: { byOpponent: true, types: SPIRIT },
      levels: U45,
      steps: [{ do: 'uTrigger', then: [{ do: 'summonFromTrashFree', filter: { types: ['ultimate'], color: 'purple' } }] }],
    },
  ],
  // ---------------------------------------------------------------- เขียว (BS30)
  ชิมะรีส: [spiritSoul(ALL2, 'green'), { kind: 'trigger', on: 'destroyedByOpponent', levels: L2, steps: [{ do: 'voidCore', to: 'reserve', count: 2 }] }],
  อุบาตะแมน: [
    [
      // เมนสเต็ปของผู้เล่นทุกคน: ได้รับเจ็มฟ้า 1 เม็ด
      { kind: 'extraSymbol', levels: ALL2, if: { mainStep: true }, color: 'blue', count: 1 },
      // Rush <เจ็มฟ้า>: [เมื่อสปิริตนี้ถูกอัญเชิญ] ของผู้เล่นทุกคนไม่ทำงาน (เฉพาะเมนสเต็ป)
      { kind: 'noSummonTriggers', levels: ALL2, triggerOnly: true, if: { all: [{ mainStep: true }, { rush: { color: 'blue', count: 1 } }] } },
    ],
  ],
  โกมาดาระ: [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL2,
      steps: [
        { do: 'voidCore', to: 'self', count: 1 },
        // คู่แข่งเซ็ทเบิร์สอยู่: สปิริต/อัลติเมทสีเขียวของเรา 2 ตัว (ไม่รวมตัวนี้) ตัวละ 1 เม็ด
        when({ oppBurstSet: true }, [
          { do: 'voidCore', to: 'otherAlly', count: 1, filter: { types: SPIRITISH, color: 'green' } },
          { do: 'voidCore', to: 'otherAlly', count: 1, filter: { types: SPIRITISH, color: 'green' }, notChosen: true },
        ]),
      ],
    },
  ],
  ฮอร์เน็ตส์ผู้ใช้หอก: [
    { kind: 'quick' },
    // Rush <เจ็มฟ้า>: ถูกอัญเชิญในแอทแท็คสเต็ป = จั่ว 2 แล้วทิ้ง 1 · การ์ดจริงเขียน 「…で召喚されたとき」 ไม่มีป้าย 【召喚時】 = ออสเทีย/ห้ามงคลไม่หยุด
    { kind: 'trigger', on: 'summon', levels: ALL3, attackStepOnly: true, notSummonTag: true, steps: [when({ rush: { color: 'blue', count: 1 } }, [draw(2), { do: 'discard', count: 1 }])] },
  ],
  'ผู้รอดชีวิต โคโรโค': [
    { kind: 'quick' },
    [
      { kind: 'noMill', levels: ALL2 },
      { kind: 'destroyImmune', levels: ALL2, scope: { self: true } },
    ],
  ],
  'แมวเทพ ชิรอน': [
    {
      kind: 'trigger',
      on: 'attack',
      levels: ALL3,
      steps: [
        may(
          'เสื่อมสภาพสปิริตของคู่แข่ง 1 ตัว เพื่อวางคอร์จากวอยด์บนสปิริต/อัลติเมทของเรา 1 เม็ด',
          [
            { do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } },
            { do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRITISH } },
          ],
          { opponentHas: { types: SPIRIT, state: 'refresh' } },
        ),
      ],
    },
  ],
  'มนุษย์แมลงสมิง แม็กซิมัส': [
    { kind: 'handCostSet', levels: [], self: true, filter: {}, cost: 3, if: { allyHas: { types: SPIRIT, color: 'blue' } } },
    {
      kind: 'trigger',
      on: 'allyAttack',
      levels: L23,
      subject: { card: { types: ['ultimate'], families: ['มนุษย์แมลง', 'ร่างประกอบ'] } },
      steps: [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }],
    },
  ],
  เบลดแพนเธอร์: [
    { kind: 'blockOpponentBurst', levels: [3, 4], anyTurn: true, if: { allyHas: { types: SPIRITISH, family: 'ศาสตราสมิง', inBattle: true } } },
    // [รวมร่าง][Lv4] U Trigger: ฮิต = อัญเชิญสปิริตเผ่า [ศาสตราสมิง] ในมือได้สูงสุด 2 ใบ ไม่จ่ายคอสต์
    uTrigger([4], [{ do: 'summonFromHandFree', filter: { types: SPIRIT, family: 'ศาสตราสมิง' }, max: 2 }], braved),
  ],
  'เสือเทพ เบงกาวล์': [
    {
      kind: 'trigger',
      on: 'attack',
      levels: U45,
      steps: [
        {
          do: 'uTrigger',
          then: [
            { do: 'voidCore', to: 'self', count: 2 },
            { do: 'refreshChosenAlly', filter: { types: SPIRIT, noBraves: true }, count: 2 },
          ],
        },
        // หลัง U Trigger: ไลฟ์เราไม่เกิน 3 = XU Trigger (เสื่อมสภาพสปิริตและอัลติเมทของคู่แข่งทั้งหมด)
        when({ lifeAtMost: 3 }, [{ do: 'uTrigger', then: [{ do: 'exhaustAllOpponent', filter: { types: SPIRITISH } }] }]),
      ],
    },
  ],
  'ง้าวขุนเขาดวงดาว เบเนทแนช': [
    { kind: 'trigger', on: 'attack', granted: true, levels: [], if: { selfIs: { types: SPIRIT } }, steps: [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }] },
    { kind: 'trigger', on: 'attack', granted: true, levels: [], if: { selfIs: { types: ['ultimate'] } }, steps: [{ do: 'exhaustOpponent', count: 1, filter: { types: ['ultimate'] } }] },
  ],
  นีดเดิลไรด์: [
    // ในแทรช: เอนด์สเต็ปของเรา กลับขึ้นมือ (การ์ดชื่อนี้ 1 ใบต่อเทิร์น)
    { kind: 'trigger', on: 'endStep', zone: 'trash', levels: [], oncePerTurnByName: true, steps: [{ do: 'selfFromTrashToHand' }] },
    {
      kind: 'magic',
      timing: 'flash',
      steps: [{ do: 'buffChosen', amount: 3000, ally: true, filter: { types: SPIRIT, family: 'มนุษย์แมลง' }, untilBattleEnd: true, vsUltimateBonus: 7000 }],
    },
  ],
  ลีฟไบนด์: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRITISH }, lockRefresh: true, lockRefreshTypes: ['ultimate'] }],
    },
  ],
  'จักรพรรดิดาบแมลง แอคทีออน': [
    // ในมือ: เบรฟเผ่า [ดาบกระบี่] ของเราถูกอัญเชิญ = อัญเชิญการ์ดนี้ได้ในฐานะคอสต์ 3 (จ่ายคอสต์)
    {
      kind: 'trigger',
      zone: 'hand',
      on: 'allySummoned',
      levels: [],
      subject: { types: ['brave'], family: SWORD },
      steps: [{ do: 'summonFromHand', filter: {}, thisCard: true, asCost: 3 }],
    },
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL2,
      steps: [
        { do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } },
        { do: 'exhaustOpponent', count: 1, filter: { types: ['ultimate'] } },
      ],
    },
    {
      kind: 'trigger',
      on: 'attack',
      levels: L2,
      if: braved,
      steps: [
        { do: 'exhaustOpponent', count: 1, filter: { types: SPIRITISH } },
        { do: 'refreshChosenAlly', filter: { types: ['ultimate'], families: [SWORD_USER, 'มนุษย์แมลง'] } },
      ],
    },
  ],
  'ดาบเทพดาวพฤหัส จูปิเตอร์เซเบอร์': [
    { kind: 'trigger', on: 'summon', levels: [1], steps: [{ do: 'voidCore', to: 'allAllies', count: 1, filter: { types: ['ultimate'] } }] },
    { kind: 'braveCostAs', levels: [], cost: 2, granted: true },
    [
      // อัลติเมทที่ไม่ได้รวมร่างของเราทั้งหมด: คอสต์ +2, BP+5000, ใช้เอฟเฟกต์ [รวมร่าง] ของตัวเองได้
      { kind: 'costBoost', levels: [], granted: true, filter: { types: ['ultimate'], noBraves: true }, amount: 2 },
      { kind: 'staticBp', levels: [], granted: true, scope: { own: { types: ['ultimate'], noBraves: true } }, amount: 5000 },
      { kind: 'ultimatesAsBraved', levels: [], granted: true },
    ],
  ],
  // ---------------------------------------------------------------- เหลือง (BS30)
  'ผู้รอดชีวิต นางฟ้า โครเอล': [
    [
      { kind: 'noMill', levels: ALL2 },
      { kind: 'destroyImmune', levels: ALL2, scope: { self: true } },
    ],
    { kind: 'dispersion', levels: L2, count: 2 },
  ],
  // 歌う調査員アーシア (คนละใบกับ 調査員アーシア = นักวิจัย อาร์เชีย BS25-R038) · ทวีปพลิกผันอ้างใบนี้
  'นักวิจัยนักร้อง อาร์เชีย': [
    // สปิริตเผ่า [นักวิจัย] ของเราได้รับ "ถูกทำลายโดยคู่แข่ง: จั่ว 1"
    { kind: 'trigger', on: 'allyDestroyed', levels: ALL3, subject: { byOpponent: true, types: SPIRIT, family: RESEARCHER }, steps: [draw()] },
  ],
  'นักดาบเวทมนตร์ เคปเพนตัน': [
    {
      kind: 'trigger',
      on: 'allySummoned',
      levels: ALL3,
      ownTurnOnly: true,
      mainStepOnly: true,
      // ไม่ทำงานตอนการ์ดนี้เองถูกอัญเชิญ (แนวเดียวกับ Q&A ทางการ Q5238 บิยาคี · 86.3.0)
      subject: { types: SPIRITISH, nameIncludes: ['เพนตัน', 'อองเปอเรอร์'], other: true },
      steps: [draw()],
    },
    { kind: 'staticBp', levels: L23, if: { attackStep: true }, scope: { own: { types: SPIRITISH, family: 'วิหคสังคีต' } }, amount: 3000 },
  ],
  'นางฟ้า บอมเอล': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL3,
      steps: [may('เปิดการ์ด 3 ใบจากบนสุดเด็ค นำเบรฟทั้งหมดขึ้นมือ', [{ do: 'revealTakeAll', count: 3, filter: { types: ['brave'] }, rest: 'top' }])],
    },
    { kind: 'trigger', on: 'summon', levels: L23, steps: [{ do: 'debuffChosenOpponent', amount: 5000, filter: { types: SPIRIT }, destroyAtZero: true }] },
  ],
  'นางฟ้าวาทยกร มาเอสเทล': [
    { kind: 'dispersion', levels: ALL3, count: 2 },
    // สปิริตที่มี Dispersion ของเราได้รับ Brilliance: โจมตี = จบการต่อสู้ เมจิคที่เราใช้ในการต่อสู้นี้กลับขึ้นมือ
    {
      kind: 'trigger',
      on: 'allyBattleEnd',
      levels: L23,
      subject: { attacker: true, types: SPIRIT, card: { textIncludes: ['Dispersion'] } },
      steps: [{ do: 'returnBattleMagic' }],
    },
  ],
  'แม่มดผีเสื้อแดง โยนากุนิ': [
    { kind: 'opponentCostBoost', levels: ALL3, filter: { types: ['ultimate'] }, amount: -1, perAllies: { types: SPIRIT, color: 'yellow' } },
  ],
  'สัตว์เทพสมุทร เลเวียร์ด': [
    {
      kind: 'trigger',
      on: 'milledByOpponent',
      zone: 'trash',
      levels: [],
      steps: [{ do: 'bounceOpponent', filter: { types: ['ultimate'] }, to: 'deckBottom' }, { do: 'noMillThisTurn' }],
    },
    { kind: 'noMill', levels: ALL3 },
  ],
  'มิโกะร่ายรำดาบ มาอิเอล': [
    {
      kind: 'trigger',
      on: 'ownAttackStepStart',
      levels: U345,
      steps: [{ do: 'uTrigger', then: [{ do: 'summonFromHandFree', filter: { types: ['brave'], family: SWORD } }] }],
    },
    { kind: 'costBoost', levels: U45, selfOnly: true, filter: {}, amount: 1, perAllies: { types: SPIRITISH, family: 'วิญญาณเทพ' } },
  ],
  'หัวหน้านางฟ้าปืนใหญ่ ไฟเอล': [
    {
      kind: 'trigger',
      on: 'attack',
      levels: U45,
      steps: [
        {
          do: 'uTrigger',
          then: [
            may(
              'นำคอร์จากไลฟ์ของเรา 1 เม็ดไปวอยด์ เพื่อนำอัลติเมทของคู่แข่ง 1 ตัวกลับไปไว้ใต้สุดเด็ค',
              [{ do: 'ownLifeToVoid', count: 1 }, { do: 'bounceOpponent', filter: { types: ['ultimate'] }, to: 'deckBottom' }],
              { all: [{ opponentHas: { types: ['ultimate'] } }, { not: { lifeAtMost: 0 } }] },
            ),
          ],
        },
        // หลัง U Trigger: ไลฟ์เราไม่เกิน 3 = XU Trigger
        when({ lifeAtMost: 3 }, [
          { do: 'uTrigger', then: [{ do: 'trashCoreToLife', count: 2 }, { do: 'debuffAllOpponent', amount: 10000, filter: { types: SPIRIT }, untilBattleEnd: true }] },
        ]),
      ],
    },
  ],
  'ดาบดาวสวรรค์ เชดาร์': [
    spiritSoul([1], 'yellow'),
    // [รวมร่าง] โจมตี: ในการต่อสู้นี้ ฝ่ายคู่แข่งที่ต่อสู้อยู่ BP-4000 (ตัวที่มาป้องกันทีหลังก็โดน)
    { kind: 'trigger', on: 'attack', granted: true, levels: [], steps: [{ do: 'debuffBattleFoes', amount: 4000 }] },
  ],
  'พัดพิณดวงดาว เวก้า': [
    { kind: 'trigger', on: 'summon', levels: [1], steps: [{ do: 'negateChosenThisTurn', filter: { types: SPIRITISH }, opponentOnly: true }] },
    // [รวมร่าง] ถูกทำลายโดยคู่แข่ง: นำเบรฟนี้กลับขึ้นมือ = ผู้รวมร่างอยู่ต่อแบบเสื่อมสภาพ
    { kind: 'replaceDestroy', levels: [], granted: true, subject: { self: true }, battle: true, braveToHand: true },
  ],
  เครื่องตรวจจับดาบกระบี่แห่งปีกสวรรค์: [
    { kind: 'trigger', on: 'allySummoned', levels: ALL2, ownTurnOnly: true, oncePerTurn: true, subject: { types: ['brave'], family: SWORD }, steps: [draw()] },
    {
      kind: 'activated',
      levels: L2,
      timing: 'attackFlash',
      label: 'เสื่อมสภาพเน็กซัสนี้: เปิดการ์ด 2 ใบจากบนสุดเด็ค นำเบรฟสีเหลืองเผ่า [ดาบกระบี่] 1 ใบขึ้นมือ',
      if: { not: { selfExhausted: true } },
      steps: [{ do: 'exhaustSelf' }, { do: 'revealPickRestTrash', count: 2, filter: { types: ['brave'], color: 'yellow', family: SWORD }, rest: 'bottom' }],
    },
  ],
  เอเลเมนทัลเบิร์น: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [{ do: 'debuffChosenOpponent', amount: 10000, filter: { types: SPIRITISH }, destroyAtZero: true, destroyAtZeroTypes: ['ultimate'] }],
    },
  ],
  เฟเธอร์ล็อค: [{ kind: 'magic', timing: 'flash', steps: [{ do: 'lockFilterThisTurn', filter: { types: ['ultimate'], notFamilies: ['วิญญาณเทพ'] } }] }],
  'อัลติเมท อาวริเอล': [
    { kind: 'braveSlots', levels: U345, count: 6, distinctColors: true },
    {
      kind: 'trigger',
      on: 'attack',
      levels: U45,
      steps: [
        {
          do: 'uTrigger',
          then: [
            // ต่อเจ็มของอัลติเมทนี้ 1 เม็ด: สปิริต Lv1/Lv2 หรือ อัลติเมท Lv3 ของคู่แข่ง 1 ตัว กลับใต้สุดเด็ค
            {
              do: 'chooseOne',
              per: { selfSymbols: true },
              options: [
                { label: 'สปิริต Lv1/Lv2 ของคู่แข่ง 1 ตัว กลับใต้สุดเด็ค', if: { opponentHas: { types: SPIRIT, maxLevel: 2 } }, steps: [{ do: 'bounceOpponent', filter: { types: SPIRIT, maxLevel: 2 }, to: 'deckBottom' }] },
                {
                  label: 'อัลติเมท Lv3 ของคู่แข่ง 1 ตัว กลับใต้สุดเด็ค',
                  if: { opponentHas: { types: ['ultimate'], minLevel: 3, maxLevel: 3 } },
                  steps: [{ do: 'bounceOpponent', filter: { types: ['ultimate'], minLevel: 3, maxLevel: 3 }, to: 'deckBottom' }],
                },
              ],
            },
          ],
        },
      ],
    },
  ],
  // ---------------------------------------------------------------- ฟ้า (BS30)
  'ผู้รอดชีวิต บีเบิร์ด': [
    [
      { kind: 'noMill', levels: ALL2 },
      { kind: 'destroyImmune', levels: ALL2, scope: { self: true } },
    ],
  ],
  'อัทไลอา-ไฮดรา': [
    { kind: 'noSummonTriggers', levels: ALL2, triggerOnly: true },
    // สปิริต [ร่างประกอบ]/[มนุษย์แมลง] ของเราถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง: สุ่มทิ้งมือคู่แข่ง 1 ใบ = อยู่ต่อแบบเสื่อมสภาพ
    { kind: 'replaceDestroy', levels: ALL2, subject: { types: SPIRIT, families: [COMPOSITE, INSECTOID] }, oppRandomDiscard: true, payOnce: 'all' },
    { kind: 'trigger', on: ['attack', 'block'], levels: L2, steps: [{ do: 'buffSelf', amount: 2000, untilBattleEnd: true }] },
  ],
  บิยาคี: [
    {
      kind: 'trigger',
      on: 'allySummoned',
      levels: ALL2,
      // Q&A ทางการ Q5238: ไม่ทำงานตอนบิยาคีตัวนี้เองถูกอัญเชิญ (other) · รายงานผู้เล่น
      subject: { card: { types: SPIRITISH, families: [COMPOSITE, INSECTOID] }, other: true },
      steps: [
        { do: 'destroyChosenOpponent', filter: { types: SPIRITISH }, costFrom: 'subject', costExact: true },
        when(rushGreen, [{ do: 'voidCore', to: 'reserve', count: 1 }]),
      ],
    },
  ],
  'สัตว์ทะเลต่างภพ อบิสชาร์ค': [
    {
      kind: 'activated',
      levels: ALL3,
      timing: 'attackFlash',
      label: 'เสื่อมสภาพสปิริตนี้: ทำลายสปิริตคอสต์ไม่เกิน 4 ของคู่แข่ง 1 ตัว',
      if: { not: { selfExhausted: true } },
      steps: [
        { do: 'exhaustSelf' },
        { do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxCost: 4 } },
        when(rushGreen, [{ do: 'voidCore', to: 'reserve', count: 1 }]),
      ],
    },
    { kind: 'trigger', on: 'attack', levels: L23, if: braved, steps: [draw(3), { do: 'discard', count: 2 }] },
  ],
  'โจรสลัดอสนี คิด': [
    { kind: 'trigger', on: 'summon', levels: ALL2, steps: [when({ summonedBySummonBolt: true }, [{ do: 'destroyChosenOpponent', filter: { types: ['ultimate'], highestCost: true } }])] },
    summonBolt(ALL2, [3, 8]),
  ],
  วัลแคนไบซัน: [
    { kind: 'trigger', on: 'allyAssaultNexus', levels: ALL3, ownTurnOnly: true, attackStepOnly: true, steps: [draw(2), { do: 'discard', count: 1 }] },
    assault(L23, 1),
  ],
  บาสเท็ด: [
    [
      { kind: 'ignoreSummonCondition', levels: U345, filter: { types: ['ultimate'], family: COMPOSITE }, always: true },
      { kind: 'ultimateSymbolsAlso', levels: U345, colors: ['blue'], filter: { types: ['ultimate'], color: 'blue' } },
    ],
    uTrigger(U45, [{ do: 'returnFromTrash', filter: { types: ['nexus'] }, count: 2 }]),
  ],
  'ลูลุยเอะ-โกเล็ม': [
    { kind: 'trigger', on: ['attack', 'block'], levels: [3, 4], if: braved, steps: [{ do: 'uTrigger', then: [{ do: 'destroyChosenOpponent', filter: { types: SPIRITISH, maxCost: 6 } }] }] },
    // เจ็มของสปิริต [ร่างประกอบ] ของเรา = สีเดิม 2 เม็ด
    { kind: 'symbolOverrideAllies', levels: [4], filter: { types: SPIRIT, family: COMPOSITE }, color: 'blue', count: 2, sameColor: true },
  ],
  'ปรมาจารย์ดาบหนัก มูนแบร์': [
    assault(U345, 1),
    uTrigger(U45, [{ do: 'destroyChosenOpponent', filter: { types: SPIRITISH, sameFamilyAs: 'uTriggerCard' } }], braved),
  ],
  'กระบองกระดูกมังกร คาโนปุส': [
    spiritSoul([1], 'blue'),
    // [รวมร่าง] โจมตี: ผู้รวมร่างถือว่าเป็นเลเวลสูงสุด (จนจบการต่อสู้นี้)
    { kind: 'trigger', on: 'attack', granted: true, levels: [], steps: [{ do: 'maxLevelThisTurn', target: 'self', untilBattleEnd: true }] },
  ],
  'ดาบปืนดวงดาว แอนทาเรส': [
    { kind: 'noSummonTriggers', levels: [1], triggerOnly: true },
    {
      kind: 'trigger',
      on: 'attack',
      granted: true,
      levels: [],
      steps: [{ do: 'buffSelf', amount: 3000, untilBattleEnd: true }, when(rushGreen, [{ do: 'symbolThisTurn', color: 'green', count: 1, untilBattleEnd: true }])],
    },
  ],
  เครื่องตรวจจับดาบกระบี่แห่งทะเลกว้าง: [
    { kind: 'noSummonTriggers', levels: ALL2, all: true },
    {
      kind: 'activated',
      levels: L2,
      timing: 'attackFlash',
      label: 'เสื่อมสภาพเน็กซัสนี้: เปิดการ์ด 2 ใบจากบนสุดเด็ค นำเบรฟสีฟ้าเผ่า [ดาบกระบี่] 1 ใบขึ้นมือ',
      if: { not: { selfExhausted: true } },
      steps: [{ do: 'exhaustSelf' }, { do: 'revealPickRestTrash', count: 2, filter: { types: ['brave'], color: 'blue', family: SWORD }, rest: 'bottom' }],
    },
  ],
  อบิสซัลเคาน์เตอร์: [
    {
      kind: 'triggerCounter',
      levels: [],
      steps: [{ do: 'ifUTriggerCard', filter: { anyOf: [{ color: 'green' }, { color: 'blue' }] }, steps: [{ do: 'destroyChosenOpponent', filter: { types: ['ultimate'], inBattle: true, costIn: [7, 9, 11] } }] }],
    },
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'ทำลายเบรฟของสปิริตรวมร่างของคู่แข่ง 1 ใบ', if: { opponentHas: { types: SPIRIT, hasBraves: true } }, steps: [{ do: 'destroyOpponentBrave', hostFilter: { types: SPIRIT } }] },
            { label: 'ทำลายสปิริต/อัลติเมทคอสต์ไม่เกิน 3 ของคู่แข่ง 1 ตัว', if: { opponentHas: { types: SPIRITISH, maxCost: 3 } }, steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRITISH, maxCost: 3 } }] },
          ],
        },
      ],
    },
  ],
  กรีดธันเดอร์: [
    {
      kind: 'burst',
      on: 'afterOpponentHandIncreased',
      steps: [when({ opponentHandAtLeast: 5 }, [{ do: 'opponentDiscardHandDraw', draw: 2 }]), { do: 'payToUseFlash' }],
    },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'opponentTotalBp', maxTotal: 5, metric: 'cost', action: 'destroy', filter: { types: SPIRIT } }] },
  ],
  'อัลติเมท ลีฟ-ซีดรา': [
    {
      kind: 'trigger',
      on: 'attack',
      levels: U345,
      steps: [
        { do: 'uTrigger', then: [{ do: 'discardOpponentBurst' }, { do: 'opponentLifeToReserve', count: 1 }] },
        // หลัง U Trigger: ไลฟ์เราไม่เกิน 3 = XU Trigger
        when({ lifeAtMost: 3 }, [
          {
            do: 'uTrigger',
            then: [
              { do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxCost: 7 } },
              { do: 'destroyChosenOpponent', filter: { types: ['ultimate'], maxCost: 7 } },
            ],
          },
        ]),
      ],
    },
    // Q&A ทางการ Q19423: "คู่แข่งใช้การ์ดเมจิคไม่ได้" มีผลตลอดระหว่างที่โจมตีอยู่ที่ Lv5 (ไม่ใช่เอฟเฟกต์ที่ต้องรอเรียงลำดับ)
    // = ใช้ Trigger Counter ที่เป็นเมจิคตอบ U Trigger ของตัวนี้ไม่ได้ ไม่ว่าเลือกให้อะไรทำงานก่อน (รายงานผู้เล่น 86.7.3)
    { kind: 'burstMagicBan', levels: [5], mode: 'all', magicOnly: true, if: { selfAttacking: true } },
  ],
};

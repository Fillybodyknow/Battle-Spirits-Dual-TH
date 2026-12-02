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
const SIX_RESEARCHERS = ['นักวิจัย ออซซาเนีย', 'นักวิจัย ฟลิก', 'นักวิจัย ราเท็น', 'นักวิจัย เอวโร', 'นักวิจัย อาร์เชีย', 'นักวิจัย นอร์ด'];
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
      steps: [draw(), { do: 'atBattleEnd', steps: [{ do: 'summonFromHandFree', filter: { types: ['spirit', 'ultimate'], families: [SWORD_USER, RYUJIN] } }] }],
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
            { do: 'destroyChosenOpponent', filter: { types: ['ultimate'], maxBp: 15000 } },
            { do: 'ifDestroyed', filter: { types: ['ultimate'], opponent: true }, steps: [{ do: 'opponentLifeToReserve', count: 1 }] },
          ],
        },
        // หลัง U Trigger (ฮิตหรือไม่ก็ได้): ไลฟ์เราไม่เกิน 3 = XU Trigger
        when({ lifeAtMost: 3 }, [
          {
            do: 'uTrigger',
            then: [destroyBp(15000), { do: 'ifDestroyed', filter: { types: ['spirit', 'brave'], opponent: true }, steps: [{ do: 'refreshSelf' }] }],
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
    { kind: 'trigger', on: 'attack', levels: L2, steps: [{ do: 'discardOpponentBurst' }, { do: 'ifBurstDiscarded', steps: [{ do: 'battleUnblockable' }] }] },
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
        when({ lifeAtMost: 3 }, [{ do: 'uTrigger', then: [{ do: 'bounceOpponent', filter: { types: ['ultimate'] } }, { do: 'ifBounced', steps: [{ do: 'refreshSelf' }] }] }]),
      ],
    },
  ],
  'กระบองสงครามดวงดาว อัลจีบา': [
    // [ร่วมร่าง] ผู้ร่วมร่างเป็นสปิริต: ต่อสู้กับอัลติเมทของคู่แข่ง = BP+5000
    { kind: 'staticBp', levels: [], granted: true, if: { all: [{ selfIs: { types: SPIRIT } }, { battlingOpponentType: 'ultimate' }] }, scope: { self: true }, amount: 5000 },
    // [ร่วมร่าง] ผู้ร่วมร่างเป็นอัลติเมท: โจมตี/ป้องกัน = วางคอร์จากวอยด์ 1 เม็ด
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
            { label: 'นำเบรฟของสปิริต/อัลติเมทร่วมร่างของคู่แข่ง 1 ใบ กลับไปไว้บนสุดเด็ค', steps: [{ do: 'bounceOpponentBrave', to: 'deckTop' }] },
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
        { do: 'opponentTotalBp', maxTotal: 5000, action: 'bounce' },
        { do: 'refreshChosenAlly', filter: { types: SPIRIT, family: ARMORED_DRAGON }, per: { bouncedByThis: true } } as Step,
      ],
    },
    { kind: 'ultimateBpSet', levels: L23, amount: 1000, ultLevels: [3, 4, 5] },
    // เบรฟ: ความสามารถ [ร่วมร่าง] = เอฟเฟกต์ของสปิริต (โดนกัน) · "เมื่อเบรฟนี้ถูกอัญเชิญ" = เอฟเฟกต์ของเบรฟ (ไม่โดนกัน · เจ้าของโปรเจกต์กำหนด)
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
    // นับการ์ดใต้ของตัวที่ออกจากสนาม (underCount): ไม่มีการ์ดใต้ = ไม่เกิดผล
    {
      kind: 'trigger',
      on: ['oppSpiritDestroyed', 'oppDepleted'],
      subject: { types: SPIRITISH },
      levels: ALL3,
      steps: [{ do: 'opponentLifeToReserve', count: 1, per: { underCount: true } } as Step],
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
          [{ do: 'returnFromTrash', filter: { color: 'purple' } }, { do: 'addDrawStepDraw', amount: -1 }],
          { trashHas: { color: 'purple' } },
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
};

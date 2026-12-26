/**
 * สคริปต์เอฟเฟกต์ของชุด BS27 (การ์ดพิมพ์ BS36 · ยุค 十二神皇 2016 · "ชุด: BS27")
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i, null = ยังไม่รองรับใน engine
 *
 * Seal / ระหว่าง Seal = กติกา 16 (docs/rules/16-seal.md) · อิมาจินเบรฟ = กติกา 17
 * ไม่บอกระยะเวลา ([เมื่อสปิริตนี้โจมตี] BP+) = จนจบการต่อสู้ (เจ้าของโปรเจกต์กำหนด)
 * 五賢龍帝 = "จักรพรรดิมังกรห้าปราชญ์": "อัญเชิญในฐานะคอสต์ 5" = ability summonAsCost (action summon `asCost`) ·
 *   "เมื่ออัญเชิญโดยจ่ายคอสต์เดิม" = เงื่อนไข paidOriginalCost (ลดคอสต์ได้ · อัญเชิญเป็นคอสต์ 5 / ไม่จ่ายคอสต์ = ไม่ทำงาน · Q5864/Q5869/Q5879/Q5885/Q5933 · จ่ายคอสต์ด้วยเอฟเฟกต์ = ทำงาน Q5870)
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';

/** สปิริต (Brave ที่อยู่เดี่ยวนับเป็นสปิริต) */
const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const SPIRITISH: CardFilter['types'] = ['spirit', 'ultimate', 'brave'];
const NEXUS: CardFilter = { types: ['nexus'] };
/** 神皇 */
const EMPEROR = 'จักรพรรดิเทพ';
/** 十冠 */
const CROWN = 'สิบมงกุฎ';
/** 異魔神 */
const IMAGINE = 'อิมาจิน';
/** 爪鳥 */
const CLAW = 'กรงเล็บวิหค';
/** 歌鳥 */
const SONGBIRD = 'วิหคสังคีต';
/** 五賢龍帝 (ชื่อการ์ด) */
const GOKEN = 'จักรพรรดิมังกรห้าปราชญ์';
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const L2 = [2];
const L23 = [2, 3];
const L3 = [3];
const NO = { label: 'ไม่ใช้', steps: [] as Step[] };
const sealed: Condition = { sealed: true };
const braved: Condition = { selfBraved: true };
const ownAttackStep: Condition = { ownAttackStep: true };
const paid: Condition = { paidOriginalCost: true };
const when = (cond: Condition, steps: Step[], elseSteps?: Step[]): Step => ({ do: 'when', if: cond, steps, ...(elseSteps ? { else: elseSteps } : {}) });
const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', ...(cond ? { if: cond } : {}), options: [{ label, steps }, NO] });
const destroy = (filter: CardFilter, count?: number): Step => ({ do: 'destroyChosenOpponent', filter, ...(count ? { count } : {}) });
const draw = (count = 1): Step => ({ do: 'draw', count });
const onAttack = (levels: number[], steps: Step[], cond?: Condition) => ({ kind: 'trigger' as const, on: 'attack' as const, levels, steps, ...(cond ? { if: cond } : {}) });
const onSummon = (levels: number[], steps: Step[]) => ({ kind: 'trigger' as const, on: 'summon' as const, levels, steps });
/** "สามารถโจมตีโดยเลือกระบุสปิริต(/อัลติเมท)ของคู่แข่ง 1 ตัวได้" */
const designate = (filter: CardFilter): Step =>
  may(`เลือกระบุ${filter.types?.includes('ultimate') ? 'สปิริต/อัลติเมท' : 'สปิริต'}ของคู่แข่ง 1 ตัวที่จะโจมตี`, [{ do: 'chooseBlockers', direct: true, filter }], { opponentHas: filter });
/** "การ์ดสปิริตนี้ในมือ สามารถอัญเชิญในฐานะคอสต์ 5 ได้" */
const asCost5 = { kind: 'summonAsCost' as const, levels: [] as number[], cost: 5 };
/** สปิริตรวมร่างของเราที่รวมร่างกับเบรฟที่ไม่มีเจ็ม */
const BRAVED_NO_SYMBOL: CardFilter = { types: ['spirit'], hasBraves: true, bravedNoSymbol: true };
const destroyNexus = destroy(NEXUS);
/** 機人 */
const MACHINE_MAN = 'มนุษย์จักรกล';
/** 機獣 */
const MACHINE_BEAST = 'สมิงจักรกล';
const HERVOR = 'จักรกลรบลำดับที่สี่ เฮอร์วอร์';
const THRUD = 'จักรกลรบลำดับที่สี่ ทรูด';
type Color = 'red' | 'purple' | 'green' | 'white' | 'yellow' | 'blue';
/** Heavy Shield (重装甲): "ไม่รับผลเอฟเฟกต์ของสปิริต/เบรฟ/เน็กซัส/เมจิค" ตามข้อความการ์ด (รวมเบรฟ ไม่รวมอัลติเมท) */
const HEAVY_TYPES: ('spirit' | 'nexus' | 'magic' | 'brave')[] = ['spirit', 'brave', 'nexus', 'magic'];
const shield = (levels: number[], colors: Color[], scope: 'self' | { own: CardFilter } | { ownNamed: string[] } = 'self') => ({ kind: 'effectImmune' as const, levels, scope, colors, types: HEAVY_TYPES });
const oppAttackStep: Condition = { all: [{ attackStep: true }, { oppTurn: true }] };
const bounce = (filter: CardFilter): Step => ({ do: 'bounceOpponent', filter });
/** 死竜 */
const DEATH_DRAGON = 'มังกรมรณะ';
/** 無魔 */
const UNDEAD = 'ผีอมตะ';
/** สปิริต [จักรพรรดิเทพ]/[สิบมงกุฎ] */
const EMPEROR_OR_CROWN: CardFilter = { types: SPIRIT, anyOf: [{ family: EMPEROR }, { family: CROWN }] };
/** นำคอร์ของสปิริตคู่แข่งไปรีเสิร์ฟคู่แข่ง (oneTarget = จากตัวเดียว) */
/** 漂精 */
const FRUIT = 'แปรรูป';
/** 爆蒼 (ตั้งเอง ยังไม่ได้ตรวจ) */
const BAKUSO = 'ครามดีเดือด';
/** การ์ดสปิริตที่มีคำว่า "เมียวโอ" ในชื่อ */
const MYOUOU: CardFilter = { types: ['spirit'], nameIncludes: ['เมียวโอ'] };
/** 楽族 */
const MINSTREL = 'คนธรรพ์';
const coresOff = (count: number, oneTarget = false, filter: CardFilter = { types: SPIRIT }): Step => ({ do: 'removeOpponentCores', count, filter, ...(oneTarget ? { oneTarget: true as const } : {}) });

export const BS27_SCRIPTS: Record<string, CardScript> = {
  // ---------------------------------------------------------------- แดง
  // BS36-001
  สึโนะวีเซล: [
    { kind: 'staticBp', levels: ALL2, if: ownAttackStep, scope: { own: BRAVED_NO_SYMBOL }, amount: 3000 },
    onAttack(L2, [destroy({ types: SPIRIT, maxBp: 5000 })], braved),
  ],
  // BS36-002 "สามารถเปิด 5 ใบ" (ไม่เปิด = ไม่ทิ้ง)
  แกลดิเอเตอร์ดราก้อน: [
    onSummon(ALL2, [may('เปิดการ์ด 5 ใบจากบนสุดเด็ค (นำสปิริต [จักรพรรดิมังกรห้าปราชญ์] 1 ใบขึ้นมือ)', [{ do: 'revealPickRestTrash', count: 5, filter: { types: ['spirit'], nameIncludes: [GOKEN] } }], { deckAtLeast: 1 })]),
    onAttack(L2, [destroyNexus]),
  ],
  // BS36-003
  'ม้าลำดับที่เก้า ทราเคเนอร์': [
    { kind: 'bounceImmuneAllies', levels: ALL3, filter: { types: SPIRIT, anyOf: [{ family: EMPEROR }, { family: CROWN }] } },
    onAttack(L23, [draw(), when(sealed, [draw()])]),
  ],
  // BS36-004 "เมื่อเบรฟที่ไม่มีเจ็มถูกอัญเชิญโดยเอฟเฟกต์นี้" = เลือกเบรฟที่ไม่มีเจ็ม → ทำลายเน็กซัสหลังอัญเชิญสำเร็จ
  ฮาฟลิงกัม: [
    onSummon(ALL3, [
      {
        do: 'chooseOne',
        options: [
          {
            label: 'อัญเชิญเบรฟ [อิมาจิน] ที่ไม่มีเจ็มจากมือ (ไม่จ่ายคอสต์): ทำลายเน็กซัสของคู่แข่ง 1 ใบ',
            if: { handHas: { types: ['brave'], family: IMAGINE, maxSymbols: 0 } },
            steps: [{ do: 'summonFromHandFree', filter: { types: ['brave'], family: IMAGINE, maxSymbols: 0 }, then: [destroyNexus] }],
          },
          {
            label: 'อัญเชิญเบรฟ [อิมาจิน] ที่มีเจ็มจากมือ (ไม่จ่ายคอสต์)',
            if: { handHas: { types: ['brave'], family: IMAGINE, minSymbols: 1 } },
            steps: [{ do: 'summonFromHandFree', filter: { types: ['brave'], family: IMAGINE, minSymbols: 1 } }],
          },
          NO,
        ],
      },
    ]),
  ],
  // BS36-005
  กอร์โกซอรัส: [
    { kind: 'extraSymbol', levels: ALL2, if: ownAttackStep, color: 'red', count: 1, allies: BRAVED_NO_SYMBOL },
    onAttack(L2, [destroy({ types: SPIRIT, maxBp: 8000 })], braved),
  ],
  // BS36-006 (ไม่มีเอฟเฟกต์)
  'สัตว์ลาวา โวลรัส': [],
  // BS36-007
  'จักรพรรดิมังกรห้าปราชญ์ ฮาเดรียนัส': [
    asCost5,
    onSummon(ALL2, [when(paid, [{ do: 'summonFreeHandOrTrash', filter: NEXUS, max: 3 }])]),
    { kind: 'maxLevelAllies', levels: L2, filter: { types: SPIRIT, nameIncludes: [GOKEN] } },
  ],
  // BS36-008 Q5872/Q5873: BP รวมไม่เกิน 15000 เลือกกี่ตัวก็ได้ · Lv2-3 ขอบเขต = BP ของตัวที่นำกลับตอนนำกลับ (รวมเบรฟ Q5874)
  'จักรพรรดิมังกรห้าปราชญ์ ปิอุส': [
    asCost5,
    onSummon(ALL3, [when(paid, [{ do: 'opponentTotalBp', maxTotal: 15000, action: 'destroy', filter: { types: SPIRIT } }])]),
    {
      kind: 'trigger',
      on: 'oppAttack',
      levels: L23,
      steps: [
        may(
          'นำสปิริต [จักรพรรดิมังกรห้าปราชญ์] ของเรา 1 ตัวกลับขึ้นมือ: ทำลายสปิริตของคู่แข่งที่มี BP รวมไม่เกิน BP ของตัวนั้น',
          [{ do: 'returnOwnToHand', filter: { types: SPIRIT, nameIncludes: [GOKEN] } }, { do: 'opponentTotalBp', maxTotal: 0, maxFrom: 'chosenBp', action: 'destroy', filter: { types: SPIRIT } }],
          { allyHas: { types: SPIRIT, nameIncludes: [GOKEN] } },
        ),
      ],
    },
  ],
  // BS36-009
  'จักรพรรดิมังกรห้าปราชญ์ เนอร์วา': [
    asCost5,
    onSummon(ALL2, [when(paid, [{ do: 'exhaustAllOpponent', filter: { types: SPIRIT } }])]),
    onAttack(L2, [
      {
        do: 'chooseOne',
        options: [
          { label: 'ทำลายเบรฟของสปิริตรวมร่างของคู่แข่ง 1 ใบ', if: { opponentHas: { hasBraves: true } }, steps: [{ do: 'destroyOpponentBrave' }] },
          { label: 'ทำลายเน็กซัสของคู่แข่ง 1 ใบ', if: { opponentHas: NEXUS }, steps: [destroyNexus] },
        ],
      },
    ]),
  ],
  // BS36-010 ต่อสปิริต [จักรพรรดิมังกรห้าปราชญ์] ของเรา (รวมตัวนี้) · ไลฟ์สูงสุด 5 · Lv3 ตีระบุสปิริตที่เสื่อมสภาพได้ (Q5888)
  'จักรพรรดิมังกรห้าปราชญ์ ทราจานุส': [
    asCost5,
    onSummon(ALL3, [when(paid, [{ do: 'trashCoreToLife', count: 1, per: { allies: { types: SPIRIT, nameIncludes: [GOKEN] } }, maxLife: 5 }])]),
    onAttack(L3, [designate({ types: SPIRIT })]),
  ],
  // BS36-057 อิมาจินเบรฟ (เบรฟนี้เสื่อมสภาพไม่ได้ ฯลฯ = กติกา 17 ใน engine)
  เทพมารเพลิง: [
    { kind: 'cannotAttack', levels: [1] },
    { kind: 'trigger', on: 'attack', levels: [], steps: [draw()] },
    { kind: 'trigger', on: 'attack', levels: [], steps: [{ do: 'voidCore', to: 'ally', count: 1 }] },
  ],
  // BS36-066 ขณะมีโซลคอร์บนเน็กซัสนี้ = สปิริตทั้งหมดของเรา BP+5000 แทน (ไม่ซ้อนกับสปิริตรวมร่าง)
  'No.31 เบิร์ดฮันติ้ง': [
    [
      { kind: 'staticBp', levels: ALL2, if: { all: [ownAttackStep, { not: { soulOnSelf: true } }] }, scope: { own: { types: SPIRIT, hasBraves: true } }, amount: 5000 },
      { kind: 'staticBp', levels: ALL2, if: { all: [ownAttackStep, { soulOnSelf: true }] }, scope: { own: { types: SPIRIT } }, amount: 5000 },
    ],
    {
      kind: 'trigger',
      on: 'lifeLost',
      subject: { byOpponent: true },
      levels: L2,
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'ทำลายสปิริต BP ไม่เกิน 7000 ของคู่แข่ง 1 ตัว', if: { opponentHas: { types: SPIRIT, maxBp: 7000 } }, steps: [destroy({ types: SPIRIT, maxBp: 7000 })] },
            {
              label: 'ทำลายสปิริตเผ่า [กรงเล็บวิหค]/[วิหคสังคีต] BP ไม่เกิน 10000 ของคู่แข่ง 1 ตัว',
              if: { opponentHas: { types: SPIRIT, maxBp: 10000, anyOf: [{ family: CLAW }, { family: SONGBIRD }] } },
              steps: [destroy({ types: SPIRIT, maxBp: 10000, anyOf: [{ family: CLAW }, { family: SONGBIRD }] })],
            },
          ],
        },
      ],
    },
  ],
  // BS36-072 ระหว่าง Seal: ในการต่อสู้นี้ สปิริต [จักรพรรดิเทพ]/[สิบมงกุฎ] ของเรา 1 ตัวไม่ถูกทำลายจากการเทียบ BP
  เฟลมแบริเคด: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [{ do: 'destroyAllOpponent', filter: { types: SPIRIT, maxBp: 3000 } }, when(sealed, [{ do: 'battleNoBpDestroyChosen', filter: { types: SPIRIT, anyOf: [{ family: EMPEROR }, { family: CROWN }] } }])],
    },
  ],
  // BS36-XCP01 "ถูกป้องกันโดยสปิริต BP ไม่เกิน 10000" = ตรวจตอนถูกป้องกัน (ไม่ผูกกับการตีระบุ)
  'สัตว์สวรรค์ลำดับที่เจ็ด เรเดียนท์-เพกาซัส': [
    onSummon(ALL3, [may('เปิดการ์ด 5 ใบจากบนสุดเด็ค (นำเบรฟ 1 ใบ และสปิริต [จักรพรรดิเทพ] 1 ใบขึ้นมือ)', [{ do: 'revealPickEach', count: 5, filters: [{ types: ['brave'] }, { types: ['spirit'], family: EMPEROR }] }], { deckAtLeast: 1 })]),
    [
      onAttack(L23, [designate({ types: SPIRIT })], braved),
      { kind: 'trigger', on: 'blocked', levels: L23, if: { all: [braved, { battleBlocker: { types: SPIRIT, maxBp: 10000 } }] }, steps: [{ do: 'opponentLifeToReserve', count: 1 }] },
    ],
  ],
  // BS36-X01 สปิริตที่อัญเชิญจากแทรช = ถือว่าจ่ายคอสต์เดิม (เอฟเฟกต์ "เมื่ออัญเชิญโดยจ่ายคอสต์เดิม" ของตัวนั้นทำงาน · ตีความตามข้อความ)
  'จักรพรรดิมังกรห้าปราชญ์ ออเรลิอุส': [
    asCost5,
    onSummon(ALL3, [
      when(paid, [
        { do: 'destroyAllOpponent', filter: { types: SPIRITISH } },
        { do: 'summonFromTrashFree', filter: { types: ['spirit'], nameIncludes: [GOKEN] }, max: 99, asPaidOriginal: true },
      ]),
    ]),
    onAttack(L23, [destroy({ types: SPIRITISH, minBp: 6000 })]),
  ],

  // ---------------------------------------------------------------- ขาว
  // BS36-029 ขณะรวมร่างกับเบรฟที่ไม่มีเจ็ม: ไม่รับผลเอฟเฟกต์ของสปิริตคู่แข่ง
  'บีม-อะแคท': [{ kind: 'effectImmune', levels: ALL2, scope: 'self', types: ['spirit'], if: { selfIs: { bravedNoSymbol: true } } }],
  // BS36-030
  'เซเบอร์-โฟเนอุส': [onAttack(ALL2, [bounce({ types: SPIRIT, maxCost: 5 })], braved)],
  // BS36-031
  'สมิงจักรกลลำดับที่สอง อินโดโคเทริอุมาร์': [
    shield(ALL3, ['red', 'yellow']),
    { kind: 'trigger', on: 'oppAttackStepStart', levels: L23, steps: [{ do: 'forceAttackChosen', noHolder: true }] },
  ],
  // BS36-032
  อาคาชิกการ์ด: [
    [shield(ALL3, ['purple', 'green']), shield(ALL3, ['purple', 'green'], { own: BRAVED_NO_SYMBOL })],
    { kind: 'staticBp', levels: L23, if: oppAttackStep, scope: { own: { types: SPIRIT, anyOf: [{ family: MACHINE_MAN }, { family: MACHINE_BEAST }] } }, amount: 5000 },
  ],
  // BS36-033
  [HERVOR]: [
    [
      { kind: 'blockWhileExhausted', levels: ALL2, if: oppAttackStep },
      { kind: 'blockWhileExhausted', levels: ALL2, if: oppAttackStep, allies: { types: SPIRIT, names: [THRUD] } },
    ],
    [shield(L2, ['purple', 'yellow', 'blue']), shield(L2, ['purple', 'yellow', 'blue'], { ownNamed: [THRUD] })],
  ],
  // BS36-034 "สปิริตนี้ หรือ [เฮอร์วอร์] ของเราโจมตี" = trigger ของตัวเอง + ของเฮอร์วอร์
  [THRUD]: [
    [
      onAttack(ALL3, [bounce({ types: SPIRIT, noBraves: true })]),
      { kind: 'trigger', on: 'allyAttack', levels: ALL3, subject: { names: [HERVOR] }, steps: [bounce({ types: SPIRIT, noBraves: true })] },
    ],
    [shield(L23, ['red', 'green', 'white']), shield(L23, ['red', 'green', 'white'], { ownNamed: [HERVOR] })],
  ],
  // BS36-035 (ไม่มีเอฟเฟกต์)
  'ไจแอนท์-แพนการ์ด': [],
  // BS36-036 ระหว่าง Seal: ป้องกันแล้วทำลายเฉพาะสปิริตคู่แข่งจากการเทียบ BP (ตัวนี้ไม่ถูกทำลาย) = ไลฟ์คู่แข่ง -1
  'สมิงจักรกลลำดับที่สอง ดริลลาสมอส': [
    [
      { kind: 'blockWhileExhausted', levels: ALL3, if: oppAttackStep },
      { kind: 'trigger', on: 'allyWonBattle', levels: ALL3, subject: { self: true }, oppTurnOnly: true, attackStepOnly: true, if: sealed, steps: [{ do: 'opponentLifeToReserve', count: 1 }] },
    ],
    { kind: 'trigger', on: 'oppAttackStepStart', levels: L23, steps: [{ do: 'forceAttackChosen', noHolder: true, any: true }] },
  ],
  // BS36-037
  แกทลิ่งโพลาร์: [{ kind: 'unblockableByCost', levels: ALL2, if: ownAttackStep, attacker: BRAVED_NO_SYMBOL, bySpirits: true }],
  // BS36-060 อิมาจินเบรฟ: ขวา โจมตี / ซ้าย ป้องกัน = ผู้รวมร่าง BP+5000 (จนจบการต่อสู้)
  เทพมารหมาป่า: [
    { kind: 'cannotAttack', levels: [1] },
    { kind: 'trigger', on: 'attack', levels: [], steps: [{ do: 'buffSelf', amount: 5000, untilBattleEnd: true }] },
    { kind: 'trigger', on: 'block', levels: [], steps: [{ do: 'buffSelf', amount: 5000, untilBattleEnd: true }] },
  ],
  // BS36-061 ขวา: ไม่ถูกป้องกันโดยสปิริตที่ไม่ได้รวมร่าง · ซ้าย: ไม่ถูกป้องกันโดยสปิริต Lv1/Lv2 (อัลติเมทป้องกันได้)
  เทพมารเงินวิญญาณ: [
    { kind: 'cannotAttack', levels: [1] },
    { kind: 'trigger', on: 'attack', levels: [], steps: [{ do: 'restrictBlockers', filter: { anyOf: [{ types: ['ultimate'] }, { hasBraves: true }] } }] },
    { kind: 'trigger', on: 'attack', levels: [], steps: [{ do: 'restrictBlockers', filter: { anyOf: [{ types: ['ultimate'] }, { minLevel: 3 }] } }] },
  ],
  // BS36-069 จ่ายคอสต์วางด้วยโซลคอร์ = นำสปิริต [มนุษย์จักรกล] ขึ้นมือเพิ่ม
  'No.28 โซลเจอร์สโตร์เฮาส์': [
    onSummon(ALL2, [
      when(
        { paidWithSoul: true },
        [{ do: 'revealPickEach', count: 4, filters: [{ types: ['brave'] }, { types: ['spirit'], family: MACHINE_MAN }] }],
        [{ do: 'revealPickRestTrash', count: 4, filter: { types: ['brave'] } }],
      ),
    ]),
    { kind: 'trigger', on: 'oppAttack', levels: L2, steps: [{ do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT, family: MACHINE_MAN } }] },
  ],
  // BS36-075 อิมาจินของเรา 1 ใบรวมร่างทั้งสองฝั่ง = ในเทิร์นนี้ไลฟ์ของเราไม่ลด (ทุกกรณี)
  ดรีมแบริเออร์: [{ kind: 'magic', timing: 'flash', steps: [bounce({ types: SPIRIT }), when({ imagineBoth: true }, [{ do: 'lifeShieldThisTurn', all: true }])] }],
  // BS36-X04
  'เทพรวมร่างจักรกลลำดับที่หก แมมโม-อีจิส': [
    onSummon(ALL3, [{ do: 'voidCore', to: 'self', count: 1, per: { opponentHand: true } }]),
    onAttack(L23, [may('นำสปิริตของคู่แข่ง 1 ตัวกลับขึ้นมือ: ฟื้นสภาพสปิริตนี้', [bounce({ types: SPIRIT }), { do: 'ifBounced', steps: [{ do: 'refreshSelf' }] }], { opponentHas: { types: SPIRIT } })], {
      all: [braved, { selfBraveHas: { family: IMAGINE } }],
    }),
    // Ultra Shield = กันสปิริต/อัลติเมท/เน็กซัส/เมจิค (ไม่กันเบรฟ) · เดิมไม่ใส่ types = hasUltraShield ไม่นับ (Forum 2026-12-23: เทพมารเครื่องกลไม่ทำลาย)
    { kind: 'effectImmune', levels: L3, scope: 'self', colors: ['purple'], types: ['spirit', 'ultimate', 'nexus', 'magic'] },
  ],
  // BS36-XX01 เทิร์นละ 1 ครั้ง (รวมเมจิค/เบิร์ส) · ระหว่าง Seal Lv2: หลังแอทแท็คสเต็ปเข้ารีเฟรชสเต็ป · Lv3: ไม่รับผลเอฟเฟกต์ของคู่แข่ง
  // BS36-XX02 (เพิ่มทีหลัง: ตกหล่นตอนนำเข้าฟ้า) · เน็กซัสที่มีคอร์ = สปิริต "คอสต์ 6 / [สิบมงกุฎ] / Lv1 BP20000 / ไม่มีเอฟเฟกต์" ในแอทแท็คสเต็ปของผู้เล่นทุกคน (nexusSpiritOf ใน rules.ts)
  'มังกรต้นกำเนิดแห่งสีฟ้า แพนเจีย': [
    { kind: 'effectImmune', levels: ALL3, scope: { own: { types: ['nexus'] } } },
    { kind: 'nexusAsSpirit', levels: L23, if: { attackStep: true }, cost: 6, families: ['สิบมงกุฎ'], bp: 20000 },
    { kind: 'effectImmune', levels: [3], if: sealed, scope: 'self' },
  ],
  'มังกรต้นกำเนิดแห่งหิมะ เมโทรโพลิสตา': [
    [
      {
        kind: 'trigger',
        on: 'oppMagicUse',
        levels: ALL3,
        oppTurnOnly: true,
        steps: [may('ทิ้งใบบนสุดเด็คเรา 3 ใบ: เอฟเฟกต์ของเมจิคนั้นไร้ผล', [{ do: 'markOnce', key: 'metro' }, { do: 'millSelf', count: 3 }, { do: 'negateSubjectMagic' }], { all: [{ usedFewerThan: { key: 'metro', max: 1 } }, { deckAtLeast: 3 }] })],
      },
      {
        kind: 'trigger',
        on: 'oppBurstUse',
        levels: ALL3,
        oppTurnOnly: true,
        steps: [may('ทิ้งใบบนสุดเด็คเรา 3 ใบ: เอฟเฟกต์ของเบิร์สนั้นไร้ผล', [{ do: 'markOnce', key: 'metro' }, { do: 'millSelf', count: 3 }, { do: 'negateSubjectBurst' }], { all: [{ usedFewerThan: { key: 'metro', max: 1 } }, { deckAtLeast: 3 }] })],
      },
    ],
    { kind: 'extraSteps', levels: L23, if: sealed, steps: ['refresh'], once: 'turn' },
    { kind: 'effectImmune', levels: L3, scope: 'self', if: sealed },
  ],

  // ---------------------------------------------------------------- ม่วง
  // BS36-011 "เมื่อสปิริต [มังกรมรณะ] ของเราถูกอัญเชิญ" = ตัวอื่น (การ์ดบนสนามไม่ทำงานตอนตัวเองลง · Q5238)
  อุโรดร้า: [
    { kind: 'trigger', on: 'allySummoned', levels: ALL2, subject: { types: SPIRIT, family: DEATH_DRAGON, other: true }, steps: [coresOff(1)] },
    { kind: 'staticBp', levels: L2, if: braved, scope: { self: true }, amount: 3000 },
  ],
  // BS36-012
  สตีมสเนค: [{ kind: 'exhaustImmuneAllies', levels: ALL2, filter: BRAVED_NO_SYMBOL }],
  // BS36-013 ต่อสปิริต [จักรพรรดิเทพ]/[สิบมงกุฎ] ของเรา (รวมตัวนี้) 1 ตัว = คอร์ 1 เม็ดจากสปิริตคู่แข่ง 1 ตัว (เลือกทีละครั้ง)
  'มังกรสี่อัศวินลำดับที่ห้า เรดไรเดอร์': [onSummon(ALL2, [draw()]), onAttack(L2, [{ ...coresOff(1), per: { allies: EMPEROR_OR_CROWN } } as Step])],
  // BS36-014
  ปลาควันม่วง: [onAttack(ALL2, [coresOff(2, true)], braved)],
  // BS36-015 Lv2-3 ระหว่าง Seal: เอฟเฟกต์ของสปิริต [มังกรมรณะ] ของเราทำลาย/ทำให้สปิริตคู่แข่งสูญสลาย = ไลฟ์คู่แข่ง -1 (ต่อครั้ง)
  'มังกรยมทูตลำดับที่เก้า เจ็ท-เดอะ-ริปเปอร์': [
    onAttack(ALL3, [may('ทำลายสปิริตที่มีคอร์ไม่เกิน 2 เม็ดของคู่แข่ง 1 ตัว: จั่ว 1 ใบ', [destroy({ types: SPIRIT, maxCores: 2 }), { do: 'ifDestroyed', filter: { opponent: true }, steps: [draw()] }], { opponentHas: { types: SPIRIT, maxCores: 2 } })]),
    [
      { kind: 'trigger', on: 'oppDestroyed', levels: L23, if: sealed, subject: { types: SPIRIT, family: DEATH_DRAGON, byEffect: true }, steps: [{ do: 'opponentLifeToReserve', count: 1 }] },
      { kind: 'trigger', on: 'oppDepleted', levels: L23, if: sealed, subject: { byEffect: true, cause: { types: SPIRIT, family: DEATH_DRAGON } }, steps: [{ do: 'opponentLifeToReserve', count: 1 }] },
    ],
  ],
  // BS36-016 Lv2-3: อัญเชิญการ์ด [มังกรมรณะ] ในเมนสเต็ปของเรา จ่ายด้วยคอร์ในรีเสิร์ฟคู่แข่ง (ไม่ใช่โซลคอร์) ได้
  'มังกรสี่อัศวินลำดับที่ห้า ไวท์ไรเดอร์': [
    onSummon(ALL3, [coresOff(2, false, { types: SPIRITISH })]),
    { kind: 'payWithOppReserve', levels: L23, filter: { types: ['spirit', 'brave'], family: DEATH_DRAGON } },
  ],
  // BS36-017
  สกัลดราก้อน: [onAttack(ALL2, [coresOff(2, true), { do: 'returnFromTrash', filter: { types: ['spirit'], anyOf: [{ family: DEATH_DRAGON }, { family: UNDEAD }] } }])],
  // BS36-018
  ยักษ์ควันม่วงลำดับที่สาม: [
    {
      kind: 'burst',
      on: 'afterAllyDestroyedByOpponent',
      alsoDepleted: true,
      steps: [destroy({ types: SPIRITISH, state: 'exhausted' }), { do: 'destroyOpponentBrave' }, { do: 'summonThisFree' }],
    },
    { kind: 'burstOnDiscard' },
    [onAttack(L23, [{ do: 'buffSelf', amount: 5000, untilBattleEnd: true }]), { kind: 'trigger', on: 'block', levels: L23, steps: [{ do: 'buffSelf', amount: 5000, untilBattleEnd: true }] }],
  ],
  // BS36-019 (ไม่มีเอฟเฟกต์)
  'ฟลูออไรต์-ดราก้อน': [],
  // BS36-058 อิมาจินเบรฟ
  เทพมารภูต: [
    { kind: 'cannotAttack', levels: [1] },
    { kind: 'trigger', on: 'attack', levels: [], steps: [coresOff(1)] },
    { kind: 'trigger', on: 'attack', levels: [], steps: [{ do: 'debuffChosenOpponent', amount: 5000, filter: { types: SPIRIT }, destroyAtZero: true }] },
  ],
  // BS36-067 Lv2 ระหว่าง Seal: ทิ้งการ์ดในมือ 1 ใบ = คงอยู่แบบเสื่อมสภาพ (ถามทีละตัว)
  'No.16 ริชเมาน์เทน': [
    { kind: 'trigger', on: ['allyDestroyed', 'allyDepletedByOpponent'], levels: ALL2, subject: { types: SPIRIT, family: DEATH_DRAGON, byOpponent: true }, steps: [draw()] },
    { kind: 'effectDestroyStay', levels: L2, if: sealed, allies: EMPEROR_OR_CROWN, discard: true },
  ],
  // BS36-073 "ไลฟ์ไม่ลดจากการโจมตีของสปิริตคู่แข่งที่มีคอร์ 1 เม็ด" (นับตอนตัดสินผล)
  พอยซันเบรธ: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        { do: 'lifeShieldThisTurn', spiritsOnly: true, maxAttackerCores: 1 },
        when(sealed, [{ do: 'coresOffEverySpirit', opponentOnly: true, to: 'reserve', downTo: 1, filter: { types: SPIRIT } }]),
      ],
    },
  ],
  // BS36-X02 Curse Bind (呪縛): เริ่มแต่ละสเต็ปของคู่แข่ง สามารถส่งคอร์ 1 เม็ดจากรีเสิร์ฟ/สปิริตของคู่แข่งลงแทรช
  'สิบสองจักรพรรดิเทพแห่งปีมะโรง อุโรโวเรียส': [
    onSummon(ALL3, [may('Seal: นำ (โซลคอร์) ในรีเสิร์ฟไปวางที่ไลฟ์', [{ do: 'seal', from: 'reserve' }], { soulInReserve: true })]),
    {
      kind: 'trigger',
      on: 'oppStepStart',
      levels: ALL3,
      if: sealed,
      steps: [
        may('Curse Bind: นำคอร์ 1 เม็ดจากรีเสิร์ฟ/สปิริตของคู่แข่งไปแทรชคู่แข่ง', [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT }, withReserve: true, to: 'trash' }], {
          any: [{ opponentHas: { types: SPIRIT, minCores: 1 } }, { opponentReserveAtLeast: 1 }],
        }),
      ],
    },
    {
      kind: 'trigger',
      on: ['allyDestroyed', 'allyDepletedByOpponent'],
      levels: L23,
      ownTurnOnly: true,
      subject: { ...EMPEROR_OR_CROWN, byOpponent: true },
      steps: [{ do: 'opponentLifeToReserve', count: 1, to: 'void' }],
    },
  ],

  // ---------------------------------------------------------------- เขียว
  // BS36-020 交換 (กฎทางการ: ย้ายเบรฟจากสปิริตรวมร่างตัวหนึ่งไปรวมร่างกับอีกตัว) = เลือกเบรฟเดี่ยว หรือเบรฟที่รวมร่างตัวอื่นอยู่ มารวมร่างกับตัวนี้
  'วิหคบริวาร ฮิซุย': [{ kind: 'quick' }, onSummon(ALL2, [{ do: 'braveOntoSelfFromField', filter: {} }])],
  // BS36-021
  'มนุษย์ผึ้ง บัมเบิล-บี': [
    onSummon(ALL2, [{ do: 'voidCore', to: 'self', count: 1 }]),
    onAttack(L2, [{ do: 'exhaustOpponent', count: 2, filter: { types: SPIRIT } }], { selfIs: { bravedNoSymbol: true } }),
  ],
  // BS36-022 "ไม่กลายเป็น 2 เม็ดหรือน้อยกว่าโดยคู่แข่ง" = เหลืออย่างน้อย 3 เม็ด (มีน้อยกว่านั้นอยู่แล้ว = นำออกไม่ได้เลย)
  'อัศวินลำดับที่สอง เพริการ์ด': [
    { kind: 'coreFloor', levels: ALL3, filter: EMPEROR_OR_CROWN, min: 3 },
    onAttack(L23, [{ do: 'voidCore', to: 'self', count: 1 }, when(sealed, [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }])]),
  ],
  // BS36-023
  'มนุษย์ผึ้งลำดับที่หก มอน-ฮอร์เน็ต-บี': [
    { kind: 'trigger', on: 'allyWonBattle', levels: ALL2, attackStepOnly: true, subject: { types: SPIRIT, card: BRAVED_NO_SYMBOL }, steps: [{ do: 'refreshSubject' }] },
    onAttack(L2, [{ do: 'voidCore', to: 'reserve', count: 2 }], { all: [braved, { selfBraveHas: { family: IMAGINE } }] }),
  ],
  // BS36-024 "เมื่อเบรฟ [อิมาจิน] ถูกอัญเชิญโดยเอฟเฟกต์นี้" = เลือกเบรฟ [อิมาจิน] → เสื่อมสภาพหลังอัญเชิญสำเร็จ (แบบ ฮาฟลิงกัม)
  'มนุษย์ผึ้ง คาร์เพนต้า-บี': [
    onSummon(ALL2, [
      {
        do: 'chooseOne',
        options: [
          {
            label: 'อัญเชิญเบรฟ [อิมาจิน] ที่ไม่มีเจ็มจากมือ (ไม่จ่ายคอสต์): เสื่อมสภาพสปิริตของคู่แข่ง 2 ตัว',
            if: { handHas: { types: ['brave'], family: IMAGINE, maxSymbols: 0 } },
            steps: [{ do: 'summonFromHandFree', filter: { types: ['brave'], family: IMAGINE, maxSymbols: 0 }, then: [{ do: 'exhaustOpponent', count: 2, filter: { types: SPIRIT } }] }],
          },
          {
            label: 'อัญเชิญเบรฟที่ไม่มีเจ็มจากมือ (ไม่จ่ายคอสต์)',
            if: { handHas: { types: ['brave'], maxSymbols: 0, notFamilies: [IMAGINE] } },
            steps: [{ do: 'summonFromHandFree', filter: { types: ['brave'], maxSymbols: 0, notFamilies: [IMAGINE] } }],
          },
          NO,
        ],
      },
    ]),
  ],
  // BS36-025 (ไม่มีเอฟเฟกต์)
  'นินจาเขี้ยวพิสดาร ชีตาห์': [],
  // BS36-026 เบิร์ส: อัญเชิญได้เฉพาะการ์ดต้นเหตุของเบิร์ส (ตัวที่ถูกทำลาย/สูญสลาย) ถ้าเป็น [จักรพรรดิเทพ]
  //   Lv2 "เมื่อจบการต่อสู้ สามารถเซ็ทสปิริตนี้เป็นเบิร์ส เพื่อ…" = ต้องยังอยู่บนสนาม (เบิร์สเดิมลงแทรช)
  'หัวหน้าอัศวินลำดับที่สี่ อินุวัชเชอร์': [
    {
      kind: 'burst',
      on: 'afterAllyDestroyedByOpponent',
      alsoDepleted: true,
      steps: [
        { do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } },
        { do: 'summonFromTrashFree', filter: { types: ['spirit'], family: EMPEROR }, fromSubject: true },
        { do: 'summonThisFree' },
      ],
    },
    [
      onAttack(L2, [inuwasherEnd()]),
      { kind: 'trigger', on: 'block', levels: L2, steps: [inuwasherEnd()] },
    ],
  ],
  // BS36-027 "สามารถเปิด 4 ใบ" (ไม่เปิด = ไม่ทิ้ง) · ฮาร์คิรีในเด็คถือว่าคอสต์ 3
  'นินจาพเนจร นิจิโร่': [
    onSummon(ALL2, [may('เปิดการ์ด 4 ใบจากบนสุดเด็ค (อัญเชิญสปิริตคอสต์ไม่เกิน 3 ได้ตามต้องการ)', [{ do: 'revealSummon', count: 4, filter: { types: ['spirit'], maxCost: 3 }, max: null, rest: 'trash' }], { deckAtLeast: 1 })]),
    { kind: 'trigger', on: 'oppLifeLost', levels: L2, ownTurnOnly: true, attackStepOnly: true, subject: { types: SPIRIT, card: { hasBraves: true } }, steps: [{ do: 'opponentLifeToReserve', count: 1 }] },
  ],
  // BS36-028
  'มนุษย์ผึ้ง ฮาร์คิรี-บี': [
    { kind: 'handCostSet', levels: [], self: true, filter: {}, cost: 3, deckOnly: true },
    { kind: 'braveIgnoreCondition', levels: ALL3, filter: { names: ['มนุษย์ผึ้ง ฮาร์คิรี-บี'] }, brave: { maxSymbols: 0 } },
  ],
  // BS36-059 อิมาจินเบรฟ: ขวา = การโจมตีของผู้รวมร่างทำให้ไลฟ์คู่แข่งลด → ไลฟ์อีก 1 เม็ด · ซ้าย = โจมตี ทำลาย BP ≤5000
  เทพมารเขี้ยว: [
    { kind: 'cannotAttack', levels: [1] },
    { kind: 'trigger', on: 'oppLifeLost', levels: [], attackStepOnly: true, subject: { self: true }, steps: [{ do: 'opponentLifeToReserve', count: 1 }] },
    onAttack([], [destroy({ types: SPIRIT, maxBp: 5000 })]),
  ],
  // BS36-068 "คอสต์ไม่เกิน 7" ของสปิริตรวมร่าง = คอสต์บนสนาม (รวมเบรฟ)
  'No.8 ธอร์นคาสเซิล': [
    {
      kind: 'trigger',
      on: 'endStep',
      levels: ALL2,
      ownTurnOnly: true,
      steps: [
        { do: 'refreshAllAllies', filter: { types: SPIRIT, hasBraves: true, maxCost: 7 } },
        when({ soulOnSelf: true }, [{ do: 'refreshAllAllies', filter: { types: SPIRIT, maxCost: 3 } }]),
      ],
    },
    { kind: 'trigger', on: 'oppAttack', levels: L2, oppTurnOnly: true, subject: { types: SPIRIT, card: { noBraves: true } }, steps: [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }] },
  ],
  // BS36-074
  โซนิคไบนด์: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        { do: 'exhaustAllOpponent', filter: { types: SPIRIT, noBraves: true } },
        when({ paidWithSoul: true }, [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT, hasBraves: true } }]),
      ],
    },
  ],
  // BS36-XCP02
  'อัศวินลำดับที่สี่ เวดจ์เทล': [
    onSummon(ALL3, [may('เปิดการ์ด 5 ใบจากบนสุดเด็ค (นำเบรฟ 1 ใบ และสปิริต [จักรพรรดิเทพ] 1 ใบขึ้นมือ)', [{ do: 'revealPickEach', count: 5, filters: [{ types: ['brave'] }, { types: ['spirit'], family: EMPEROR }] }], { deckAtLeast: 1 })]),
    { kind: 'trigger', on: 'oppLifeLost', levels: L23, ownTurnOnly: true, attackStepOnly: true, if: braved, subject: { types: SPIRIT, card: { hasBraves: true, color: 'green' } }, steps: [{ do: 'opponentLifeToReserve', count: 1 }] },
  ],
  // BS36-X03 ระบุประเภทการ์ด (สปิริต/อัลติเมท/เบรฟ/เน็กซัส/เมจิค) → การ์ดประเภทนั้นในแทรชทุกคนออกจากเกม · จบการต่อสู้ กลับขึ้นมือได้ถ้ายังอยู่บนสนาม
  'ผู้กล้าความเร็วลำดับที่แปด โซนิควอสป์-เอ': [
    { kind: 'quick' },
    onSummon(ALL3, [{ do: 'exileTrashType' }]),
    [onAttack(L23, waspSteps()), { kind: 'trigger', on: 'block', levels: L23, steps: waspSteps() }],
  ],

  // ---------------------------------------------------------------- เหลือง
  // BS36-038
  ฮังเกียวรอน: [onAttack(ALL3, [{ do: 'debuffChosenOpponent', amount: 5000, filter: { types: SPIRIT }, destroyAtZero: true }], braved)],
  // BS36-039 "ถูกทิ้งจากเด็คโดยเอฟเฟกต์ทิ้งเด็คของคู่แข่ง" (ในแทรชแล้ว) · Lv1-2 เด็คของทุกคนไม่ถูกทิ้ง
  'ฟรุตเซล โมโมพีช': [
    {
      kind: 'trigger',
      on: 'milledByOpponent',
      zone: 'trash',
      levels: [],
      steps: [may('นำการ์ดทั้งหมดในแทรชเราไปไว้ใต้สุดเด็ค (เรียงลำดับได้)', [{ do: 'trashToDeckBottom' }])],
    },
    { kind: 'noMill', levels: ALL2 },
  ],
  // BS36-040 การ์ดในมือ: เบรฟที่ไม่มีเจ็มของเราถูกอัญเชิญ (ลงเป็นสปิริต/รวมร่าง) = อัญเชิญการ์ดนี้ไม่จ่ายคอสต์ได้
  วูล์ฟบอย: [
    {
      kind: 'trigger',
      on: 'allySummoned',
      zone: 'hand',
      levels: [],
      subject: { types: ['brave'], card: { maxSymbols: 0 } },
      steps: [may('อัญเชิญวูล์ฟบอยจากมือไม่จ่ายคอสต์', [{ do: 'summonCardFree', which: 'self' }])],
    },
  ],
  // BS36-041 "ขณะถูกอัญเชิญ สปิริตของคู่แข่งสูญเสียเอฟเฟกต์" = trigger "เมื่อคู่แข่งอัญเชิญ" ของคู่แข่งไม่ทำงานกับการอัญเชิญการ์ดนี้
  แจ็คโอแลนเทิร์น: [
    { kind: 'summonNegatesOpp', levels: [] },
    { kind: 'trigger', on: ['destroyedByOpponent', 'depletedByOpponent'], levels: ALL3, steps: [draw()] },
    {
      kind: 'activated',
      levels: L23,
      timing: 'attackFlash',
      mainOnly: true,
      label: 'เสื่อมสภาพสปิริตนี้: ในเทิร์นนี้ สปิริตของคู่แข่ง 1 ตัวสูญเสียเอฟเฟกต์ทั้งหมด',
      if: { all: [{ not: { selfExhausted: true } }, { opponentHas: { types: SPIRIT } }] },
      steps: [{ do: 'exhaustSelf' }, { do: 'negateChosenThisTurn', filter: { types: SPIRIT }, opponentOnly: true }],
    },
  ],
  // BS36-042 (ไม่มีเอฟเฟกต์)
  'ภูตแห่งรสเลิศ ซันเดย์': [],
  // BS36-043 ในมือ/นอกมือ (手元) · Lv2 การ์ดที่มีเอฟเฟกต์เบิร์ส = เลือกใช้เอฟเฟกต์เบิร์สแทน Flash ได้
  'เจ้าหญิงแอบเที่ยว สุเซริ': [
    onSummon(ALL2, [
      may('ทิ้งการ์ดเมจิคในมือ/นอกมือ 1 ใบ: จั่วการ์ด 2 ใบ', [{ do: 'discard', count: 1, filter: { types: ['magic'], withShown: true } }, draw(2)], {
        all: [{ handHas: { types: ['magic'], withShown: true } }, { deckAtLeast: 2 }],
      }),
    ]),
    onAttack(L2, [{ do: 'useMagicFromHandFree', filter: { types: ['magic'], color: 'yellow', withShown: true }, burstInstead: true }]),
  ],
  // BS36-044
  'ฟรุตเซล ลา-ฟรองซ์': [onSummon(ALL2, [mealtiply(5)])],
  // BS36-045 เบิร์ส: เปิด 5 ใบ เบรฟที่ไม่มีเจ็มทั้งหมดขึ้นมือ · Lv2-3 เบรฟที่ไม่มีเจ็มของเราถูกอัญเชิญ = ใช้ Mealtiply ของสปิริตเรา 1 ตัว
  'ภูตแห่งรสเลิศ ซูเซ็ตต์': [
    { kind: 'burst', on: 'afterLifeLost', steps: [{ do: 'revealTakeAll', count: 5, filter: { types: ['brave'], maxSymbols: 0 } }, { do: 'summonThisFree' }] },
    { kind: 'trigger', on: 'allySummoned', levels: L23, subject: { types: ['brave'], card: { maxSymbols: 0 } }, steps: [{ do: 'activateMealtiply', which: 'chosen' }] },
  ],
  // BS36-046
  บอนตัน: [
    onSummon(ALL3, [mealtiply(6)]),
    { kind: 'trigger', on: ['destroyedByOpponent', 'depletedByOpponent'], levels: ALL3, steps: [may('ใช้ Mealtiply ของบอนตัน', [{ do: 'activateMealtiply', which: 'self' }])] },
  ],
  // BS36-047 เปิดด้วย Mealtiply = คอสต์ 4 · เมนสเต็ปของเรา สปิริตเราใช้ Mealtiply = นำสปิริตคู่แข่งคอสต์ ≤ คอสต์รวมของการ์ดที่เปิด กลับขึ้นมือ
  'ฟรุตเซล เคียว-ฮอร์น': [
    { kind: 'mealtiplyCost', levels: [], cost: 4 },
    { kind: 'trigger', on: 'allyMealtiply', levels: ALL3, ownTurnOnly: true, mainStepOnly: true, steps: [{ do: 'bounceOpponent', filter: { types: SPIRIT }, maxCostMealtiply: true }] },
    { kind: 'unblockableByCost', levels: L23, if: ownAttackStep, attacker: { types: SPIRIT, anyOf: [{ family: FRUIT }, { family: MINSTREL }] }, blockerLevels: [2, 3], levelsSpiritsOnly: true },
  ],
  // BS36-062 อิมาจินเบรฟ: ขวา อัญเชิญคอสต์ ≤3 จากมือ/แทรช · ซ้าย ในเทิร์นนี้สปิริตคอสต์ ≤7 ของเรา BP+5000
  เทพมารพุดดิ้ง: [
    { kind: 'cannotAttack', levels: [1] },
    onAttack([], [{ do: 'summonFreeHandOrTrash', filter: { types: ['spirit'], maxCost: 3 }, max: 1 }]),
    onAttack([], [{ do: 'buffAllies', amount: 5000, filter: { types: SPIRIT, maxCost: 7 } }]),
  ],
  // BS36-063 อิมาจินเบรฟ: ขวา ทำลาย BP ≤6000 → ทำลายสำเร็จ = ทำลายเน็กซัส · ซ้าย BP-4000 ในเทิร์นนี้
  เทพมารสวรรค์: [
    { kind: 'cannotAttack', levels: [1] },
    onAttack([], [destroy({ types: SPIRIT, maxBp: 6000 }), { do: 'ifDestroyed', filter: { opponent: true }, steps: [destroyNexus] }]),
    onAttack([], [{ do: 'debuffChosenOpponent', amount: 4000, filter: { types: SPIRIT } }]),
  ],
  // BS36-070 Lv2 เทิร์นของเรา + โซลคอร์บนเน็กซัสนี้: สปิริตคอสต์ 3/6/9 ของคู่แข่งสูญเสียเอฟเฟกต์ (คอสต์บนสนาม)
  'No.29 แอปเปิลกู้ด': [
    { kind: 'staticBp', levels: ALL2, scope: { own: { types: SPIRIT, family: FRUIT } }, amount: 3000 },
    { kind: 'negateOpponentSpirits', levels: L2, costs: [3, 6, 9], ownTurnOnly: true, if: { soulOnSelf: true } },
  ],
  // BS36-076
  บอมบีม: [
    {
      kind: 'burst',
      on: 'afterAllyDestroyedByOpponent',
      alsoDepleted: true,
      steps: [{ do: 'returnFromTrash', filter: { types: ['spirit'], anyOf: [{ family: FRUIT }, { family: MINSTREL }, { family: SONGBIRD }] }, count: 2 }, { do: 'payToUseFlash' }],
    },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'debuffChosenOpponent', amount: 6000, filter: { types: SPIRIT }, destroyAtZero: true }] },
  ],
  // BS36-X05 เปิดด้วย Mealtiply = อัญเชิญไม่จ่ายคอสต์ได้ (ไม่ต้องตรงตัวกรอง) · [คนธรรพ์]/[แปรรูป] ถูกทำลายโดยเอฟเฟกต์คู่แข่ง = คงอยู่สภาพเดิมได้
  'เจ้าหญิงภูตแห่งรสเลิศ ฟรอมาจ': [
    { kind: 'mealtiplyFree', levels: [] },
    { kind: 'effectDestroyStay', levels: ALL3, allies: { types: SPIRIT, anyOf: [{ family: MINSTREL }, { family: FRUIT }] }, sameState: true },
    { kind: 'trigger', on: 'mealtiplySummoned', levels: L23, ownTurnOnly: true, mainStepOnly: true, steps: [{ do: 'milledToHand' }] },
  ],

  // ---------------------------------------------------------------- ฟ้า
  // BS36-048 (ไม่มีเอฟเฟกต์)
  อุริมาจิโร่: [],
  // BS36-049 "เมื่อเด็คของคู่แข่งถูกทิ้ง" ไม่ระบุว่าใครทิ้ง = เอฟเฟกต์ของเรา (oppDeckMilled) หรือของคู่แข่งเอง (oppSelfMilled)
  'คาโมโนะ เก็นไน': [{ kind: 'trigger', on: ['oppDeckMilled', 'oppSelfMilled'], levels: ALL2, attackStepOnly: true, steps: [draw(), { do: 'discard', count: 1 }] }],
  // BS36-050 "เมื่อสปิริต…ของเราถูกอัญเชิญ" = ตัวอื่น (Q5238) · เทิร์นละ 1 ครั้ง (attachScripts จากข้อความ)
  'สัตว์ดีเดือดลำดับที่สอง คาบาคูดะ': [
    { kind: 'trigger', on: 'allySummoned', levels: ALL2, ownTurnOnly: true, mainStepOnly: true, subject: { ...EMPEROR_OR_CROWN, other: true }, steps: [{ do: 'voidCore', to: 'self', count: 1 }] },
  ],
  // BS36-051 ต่อการ์ดสปิริตที่ทิ้ง BP+5000 (จนจบการต่อสู้)
  ทานุบีท: [{ kind: 'trigger', on: 'block', levels: ALL2, steps: [{ do: 'mill', count: 3 }, { do: 'buffSelf', amount: 5000, untilBattleEnd: true, per: { milledByThis: { types: ['spirit'] } } } as Step] }],
  // BS36-052 Lv2 ระหว่าง Seal: แอทแท็คสเต็ปของเรา ขณะ [จักรพรรดิเทพ]/[สิบมงกุฎ] ของเราโจมตี = คู่แข่งต้องจ่ายคอสต์ของเบิร์สนั้นเพื่อสั่งใช้
  'สัตว์ดีเดือดลำดับที่สิบ บาบิเรเซอร์': [
    { kind: 'trigger', on: ['allyAttack', 'allyBlock'], levels: ALL2, attackStepOnly: true, subject: { types: SPIRIT, family: BAKUSO }, steps: [{ do: 'mill', count: 2 }] },
    { kind: 'burstCostRequired', levels: L2, if: { all: [sealed, ownAttackStep, { allyHas: { ...EMPEROR_OR_CROWN, attacking: true } }] } },
  ],
  // BS36-053 จำนวนการ์ดในมือ (ไม่รวมนอกมือ)
  'สัตว์แปลกประหลาดลำดับที่แปด ทวินเฮดไลอ้อน': [
    [
      { kind: 'destroyImmune', levels: ALL3, if: handAtMost(3), scope: { self: true } },
      { kind: 'coreRemovalImmune', levels: ALL3, if: handAtMost(3), filter: { names: ['สัตว์แปลกประหลาดลำดับที่แปด ทวินเฮดไลอ้อน'] } },
    ],
    [
      { kind: 'staticBp', levels: L23, if: handAtMost(2), scope: { self: true }, amount: 10000 },
      { kind: 'extraSymbol', levels: L23, if: handAtMost(2), color: 'blue', count: 1 },
    ],
    onAttack(L3, [when(handAtMost(1), [{ do: 'opponentTotalBp', maxTotal: 10, metric: 'cost', action: 'destroy', filter: { types: SPIRITISH } }])]),
  ],
  // BS36-054 ทิ้งกี่ใบก็ได้ → ต่อใบ ทำลายคอสต์ ≤5 · Lv2 มือ 0 ใบ: ดูเบิร์ส ไม่ใช่สีฟ้า = ทิ้ง
  สเนคิริน: [
    onAttack(ALL3, [{ do: 'discardUpTo', max: 99 }, { ...destroy({ types: SPIRIT, maxCost: 5 }), per: { discardedByThis: true } } as Step]),
    onAttack(L23, [when(handAtMost(0), [{ do: 'peekOpponentBurst', filter: { notColors: ['blue'] } }])]),
  ],
  // BS36-055 เมียวโอชื่อต่างกัน 2 ใบ (เลือกทีละใบ)
  'เบนเท็นฮิเมะ สรัสวตี': [
    onSummon(ALL2, [{ do: 'revealPickEach', count: 5, filters: [MYOUOU, MYOUOU], distinctNames: true }]),
    { kind: 'handCostSet', levels: ALL2, filter: { names: ['ฟูจินเมียวโอ', 'ไรจินเมียวโอ'] }, cost: 3 },
    onAttack(L2, [destroy({ types: SPIRIT, costs: [6, 9, 12] })]),
  ],
  // BS36-056 ในมือ ถูกทิ้งโดยเอฟเฟกต์ของเรา = อัญเชิญแทนการลงแทรชได้ · Lv2 ระหว่าง Seal โจมตี: ทิ้ง 7 ใบ มีเมจิค = ทำลายสปิริตคอสต์สูงสุด
  'สัตว์ดีเดือดลำดับที่สิบ กริซแครช': [
    { kind: 'summonOnOwnDiscard' },
    onAttack(L23, [{ do: 'mill', count: 7 }, when({ milledByThisMatch: { types: ['magic'] } }, [{ do: 'destroyHighestCostOpponent', filter: { types: SPIRIT } }])], sealed),
  ],
  // BS36-064 อิมาจินเบรฟ: ขวา จั่ว 2 ทิ้ง 2 · ซ้าย ในเทิร์นนี้สปิริตคู่แข่ง 1 ตัวป้องกันไม่ได้
  เทพมารกุ้ง: [
    { kind: 'cannotAttack', levels: [1] },
    onAttack([], [draw(2), { do: 'discard', count: 2 }]),
    onAttack([], [{ do: 'disableChosenOpponent', filter: { types: SPIRIT }, blockOnly: true }]),
  ],
  // BS36-065 อิมาจินเบรฟ: ขวา ทิ้งเด็คคู่แข่ง 3 · ซ้าย สปิริตคอสต์ ≤4 ของคู่แข่งกลับบนสุดเด็ค
  เทพมารสำริด: [
    { kind: 'cannotAttack', levels: [1] },
    onAttack([], [{ do: 'mill', count: 3 }]),
    onAttack([], [{ do: 'bounceOpponent', filter: { types: SPIRIT, maxCost: 4 }, to: 'deckTop' }]),
  ],
  // BS36-071 สปิริตไม่รวมร่างของคู่แข่งโจมตี = จ่ายคอร์รีเสิร์ฟ 1 เม็ดลงแทรช · Lv2 ระหว่าง Seal: [ครามดีเดือด] ของเราโจมตีอยู่ = คู่แข่งใช้เมจิคไม่ได้
  'No.47 ออฟฟิงโรป': [
    { kind: 'attackReserveTax', levels: ALL2, cores: 1, soulBonus: 0, filter: { types: SPIRIT, noBraves: true } },
    { kind: 'burstMagicBan', levels: L2, mode: 'all', magicOnly: true, if: { all: [sealed, ownAttackStep, { allyHas: { types: SPIRIT, family: BAKUSO, attacking: true } }] } },
  ],
  // BS36-077
  ไวลด์แครช: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [{ do: 'destroyOpponentBrave', anyHost: true }, when(sealed, [{ do: 'turnTrigger', on: 'allyBlocked', filter: { types: SPIRIT, family: BAKUSO }, steps: [{ do: 'mill', count: 3 }] }])],
    },
  ],
  // BS36-X06 Seal ตอนโจมตี · ระหว่าง Seal [Stampede] (突進) · Lv2 สปิริตที่ป้องกัน [จักรพรรดิเทพ]/[สิบมงกุฎ] ของเราถูกทำลาย/สูญสลาย = ทิ้งเด็คคู่แข่ง 8 ใบ
  'สิบสองจักรพรรดิเทพแห่งปีกุน คาลามิตี้-โบอา': [
    onAttack(ALL2, [may('Seal: นำ (โซลคอร์) ของสปิริตนี้ไปวางที่ไลฟ์', [{ do: 'seal', from: 'self' }], { soulOnSelf: true })]),
    onAttack(ALL2, [{ do: 'chooseBlockers', direct: true, charge: true, filter: { types: SPIRIT, lowestCost: true } }], sealed),
    {
      kind: 'trigger',
      on: ['oppSpiritDestroyed', 'oppDepleted'],
      levels: L2,
      ownTurnOnly: true,
      attackStepOnly: true,
      subject: { types: SPIRIT, inBattle: true },
      if: { battleAttacker: EMPEROR_OR_CROWN },
      steps: [{ do: 'mill', count: 8 }],
    },
  ],
};

/** การ์ดในมือ (ไม่รวมนอกมือ) ไม่เกิน n ใบ */
function handAtMost(n: number): Condition {
  return { not: { handAtLeast: n + 1 } };
}
/** Mealtiply (増食): สามารถเปิดการ์ดจากบนสุดเด็ค 2 ใบ อัญเชิญสปิริตเผ่า [แปรรูป] คอสต์ไม่เกิน N 1 ใบไม่จ่ายคอสต์ · ไม่อัญเชิญ/ที่เหลือ = ทิ้ง (เหมือน BS26) */
function mealtiply(maxCost: number): Step {
  return may(`Mealtiply: เปิดการ์ดจากบนสุดเด็ค 2 ใบ (อัญเชิญสปิริตเผ่า [แปรรูป] คอสต์ไม่เกิน ${maxCost} 1 ใบ)`, [{ do: 'revealSummon', count: 2, filter: { types: ['spirit'], family: FRUIT, maxCost }, max: 1, rest: 'trash', mealtiply: true }], { deckAtLeast: 1 });
}

/** อินุวัชเชอร์: เมื่อจบการต่อสู้ สามารถเซ็ทสปิริตนี้เป็นเบิร์ส เพื่อนำคอร์วอยด์ไปรีเสิร์ฟ */
function inuwasherEnd(): Step {
  return {
    do: 'atBattleEnd',
    steps: [may('เซ็ทสปิริตนี้เป็นเบิร์ส: นำคอร์ 1 เม็ดจากวอยด์ไปวางที่รีเสิร์ฟเรา', [{ do: 'setBurstFromField', filter: {}, self: true, then: [{ do: 'voidCore', to: 'reserve', count: 1 }] }], { selfOnField: true })],
  };
}

/** โซนิควอสป์-เอ: โจมตี/ป้องกัน = คอร์วอยด์บนตัวเอง + เมื่อจบการต่อสู้ กลับขึ้นมือได้ */
function waspSteps(): Step[] {
  return [{ do: 'voidCore', to: 'self', count: 1 }, { do: 'atBattleEnd', steps: [may('นำสปิริตนี้กลับขึ้นมือ', [{ do: 'returnSelfToHand' }], { selfOnField: true })] }];
}

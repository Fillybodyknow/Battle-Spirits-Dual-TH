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
/** สปิริตร่วมร่างของเราที่ร่วมร่างกับเบรฟที่ไม่มีเจ็ม */
const BRAVED_NO_SYMBOL: CardFilter = { types: ['spirit'], hasBraves: true, bravedNoSymbol: true };
const destroyNexus = destroy(NEXUS);
/** 機人 */
const MACHINE_MAN = 'มนุษย์จักรกล';
/** 機獣 */
const MACHINE_BEAST = 'สมิงจักรกล';
const HERVOR = 'จักรกลรบลำดับที่สี่ เฮอร์วอร์';
const THRUD = 'จักรกลรบลำดับที่สี่ ทรูด';
/** Heavy Shield / Ultra Shield: ไม่รับผลเอฟเฟกต์ สปิริต/เบรฟ/เน็กซัส/เมจิค สีที่ระบุของคู่แข่ง */
const SHIELD_TYPES: ('spirit' | 'ultimate' | 'nexus' | 'magic' | 'brave')[] = ['spirit', 'ultimate', 'nexus', 'magic', 'brave'];
type Color = 'red' | 'purple' | 'green' | 'white' | 'yellow' | 'blue';
const shield = (levels: number[], colors: Color[], scope: 'self' | { own: CardFilter } | { ownNamed: string[] } = 'self') => ({ kind: 'effectImmune' as const, levels, scope, colors, types: SHIELD_TYPES });
const oppAttackStep: Condition = { all: [{ attackStep: true }, { oppTurn: true }] };
const bounce = (filter: CardFilter): Step => ({ do: 'bounceOpponent', filter });
/** 死竜 */
const DEATH_DRAGON = 'มังกรมรณะ';
/** 無魔 */
const UNDEAD = 'ผีอมตะ';
/** สปิริต [จักรพรรดิเทพ]/[สิบมงกุฎ] */
const EMPEROR_OR_CROWN: CardFilter = { types: SPIRIT, anyOf: [{ family: EMPEROR }, { family: CROWN }] };
/** นำคอร์ของสปิริตคู่แข่งไปรีเสิร์ฟคู่แข่ง (oneTarget = จากตัวเดียว) */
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
          { label: 'ทำลายเบรฟของสปิริตร่วมร่างของคู่แข่ง 1 ใบ', if: { opponentHas: { hasBraves: true } }, steps: [{ do: 'destroyOpponentBrave' }] },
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
  // BS36-066 ขณะมีโซลคอร์บนเน็กซัสนี้ = สปิริตทั้งหมดของเรา BP+5000 แทน (ไม่ซ้อนกับสปิริตร่วมร่าง)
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
  // BS36-029 ขณะร่วมร่างกับเบรฟที่ไม่มีเจ็ม: ไม่รับผลเอฟเฟกต์ของสปิริตคู่แข่ง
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
  // BS36-060 อิมาจินเบรฟ: ขวา โจมตี / ซ้าย ป้องกัน = ผู้ร่วมร่าง BP+5000 (จนจบการต่อสู้)
  เทพมารหมาป่า: [
    { kind: 'cannotAttack', levels: [1] },
    { kind: 'trigger', on: 'attack', levels: [], steps: [{ do: 'buffSelf', amount: 5000, untilBattleEnd: true }] },
    { kind: 'trigger', on: 'block', levels: [], steps: [{ do: 'buffSelf', amount: 5000, untilBattleEnd: true }] },
  ],
  // BS36-061 ขวา: ไม่ถูกป้องกันโดยสปิริตที่ไม่ได้ร่วมร่าง · ซ้าย: ไม่ถูกป้องกันโดยสปิริต Lv1/Lv2 (อัลติเมทป้องกันได้)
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
  // BS36-075 อิมาจินของเรา 1 ใบร่วมร่างทั้งสองฝั่ง = ในเทิร์นนี้ไลฟ์ของเราไม่ลด (ทุกกรณี)
  ดรีมแบริเออร์: [{ kind: 'magic', timing: 'flash', steps: [bounce({ types: SPIRIT }), when({ imagineBoth: true }, [{ do: 'lifeShieldThisTurn', all: true }])] }],
  // BS36-X04
  'เทพรวมร่างจักรกลลำดับที่หก แมมโม-อีจิส': [
    onSummon(ALL3, [{ do: 'voidCore', to: 'self', count: 1, per: { opponentHand: true } }]),
    onAttack(L23, [may('นำสปิริตของคู่แข่ง 1 ตัวกลับขึ้นมือ: ฟื้นสภาพสปิริตนี้', [bounce({ types: SPIRIT }), { do: 'refreshSelf' }], { opponentHas: { types: SPIRIT } })], {
      all: [braved, { selfBraveHas: { family: IMAGINE } }],
    }),
    { kind: 'effectImmune', levels: L3, scope: 'self', colors: ['purple'] },
  ],
  // BS36-XX01 เทิร์นละ 1 ครั้ง (รวมเมจิค/เบิร์ส) · ระหว่าง Seal Lv2: หลังแอทแท็คสเต็ปเข้ารีเฟรชสเต็ป · Lv3: ไม่รับผลเอฟเฟกต์ของคู่แข่ง
  'มังกรต้นกำเนิดแห่งหิมะ เมโทรโพลิสตา': [
    [
      {
        kind: 'trigger',
        on: 'oppMagicUse',
        levels: ALL3,
        oppTurnOnly: true,
        steps: [may('ทิ้งใบบนสุดเด็คเรา 3 ใบ: เอฟเฟกต์ของเมจิคนั้นไร้ผล', [{ do: 'markOnce', key: 'metro' }, { do: 'millSelfN', n: 3 }, { do: 'negateSubjectMagic' }], { all: [{ usedFewerThan: { key: 'metro', max: 1 } }, { deckAtLeast: 3 }] })],
      },
      {
        kind: 'trigger',
        on: 'oppBurstUse',
        levels: ALL3,
        oppTurnOnly: true,
        steps: [may('ทิ้งใบบนสุดเด็คเรา 3 ใบ: เอฟเฟกต์ของเบิร์สนั้นไร้ผล', [{ do: 'markOnce', key: 'metro' }, { do: 'millSelfN', n: 3 }, { do: 'negateSubjectBurst' }], { all: [{ usedFewerThan: { key: 'metro', max: 1 } }, { deckAtLeast: 3 }] })],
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
    onAttack(ALL3, [may('ทำลายสปิริตที่มีคอร์ไม่เกิน 2 เม็ดของคู่แข่ง 1 ตัว: จั่ว 1 ใบ', [destroy({ types: SPIRIT, maxCores: 2 }), draw()], { opponentHas: { types: SPIRIT, maxCores: 2 } })]),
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
};

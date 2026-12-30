/**
 * สคริปต์เอฟเฟกต์ของชุด BS31 (การ์ดพิมพ์ BS19 · ภาค Sword Eyes 剣刃編 第1弾 【聖剣時代】 · "ชุด: BS31")
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i
 *
 * คำของชุดนี้: 連鎖 = Rush · 強化 = Charge · 激突 = Rage · 重装甲 = Heavy Shield · 合体アタック時 = เมื่อสปิริตนี้โจมตีขณะรวมร่าง
 * เมจิค "…ฟิลด์" = วางบนฟิลด์ มีผลต่อเนื่อง (step placeThisMagic + ability fieldMagic / fieldLock …)
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';

const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const NEXUS: CardFilter = { types: ['nexus'] };
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const L2 = [2];
const L23 = [2, 3];
/** 星竜 */
const STAR_DRAGON = 'มังกรดวงดาว';
/** 地竜 */
const EARTH_DRAGON = 'มังกรดิน';

const NO = { label: 'ไม่ใช้', steps: [] as Step[] };
const braved: Condition = { selfBraved: true };
const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', ...(cond ? { if: cond } : {}), options: [{ label, steps }, NO] });
const when = (cond: Condition, steps: Step[]): Step => ({ do: 'when', if: cond, steps });
/** Rush : เงื่อนไข <เจ็มสี…> */
const rush = (color: 'green' | 'white' | 'red' | 'purple' | 'yellow' | 'blue', steps: Step[], n = 1): Step => when({ rush: { color, count: n } }, steps);
const destroy = (filter: CardFilter, extra: { count?: number } = {}): Step => ({ do: 'destroyChosenOpponent', filter, ...extra });
const draw = (count = 1): Step => ({ do: 'draw', count });
const onAttack = (levels: number[], steps: Step[], cond?: Condition) => ({ kind: 'trigger' as const, on: 'attack' as const, levels, steps, ...(cond ? { if: cond } : {}) });
const onSummon = (levels: number[], steps: Step[]) => ({ kind: 'trigger' as const, on: 'summon' as const, levels, steps });
/** "แอทแท็คสเต็ปของเรา: เมื่อ…ของเรา…" */
const OWN_ATTACK_STEP = { ownTurnOnly: true as const, attackStepOnly: true as const };
/** ฟื้นสภาพสปิริตของเรา 1 ตัว */
const REFRESH_ONE: Step = { do: 'refreshChosenAlly', filter: { types: SPIRIT } };
const bounce = (filter: CardFilter): Step => ({ do: 'bounceOpponent', filter });
type ShieldColor = 'red' | 'purple' | 'green' | 'white' | 'yellow' | 'blue';
/** Heavy Shield: ไม่รับผลเอฟเฟกต์สปิริต/เบรฟ/เน็กซัส/เมจิคสีที่ระบุของคู่แข่ง */
const heavy = (levels: number[], ...colors: ShieldColor[]) => ({ kind: 'effectImmune' as const, levels, scope: 'self' as const, colors, types: ['spirit', 'brave', 'nexus', 'magic'] as ('spirit' | 'brave' | 'nexus' | 'magic')[] });
/** ในเทิร์นนี้ สปิริตคู่แข่ง 1 ตัว BP-N */
const debuff = (amount: number): Step => ({ do: 'debuffChosenOpponent', amount, filter: { types: SPIRIT } });
/** [Assault: 1] เมื่อสปิริตนี้โจมตี: เทิร์นละ 1 ครั้ง เสื่อมสภาพเน็กซัสเรา 1 ใบเพื่อฟื้นสภาพ (แบบ bs12-scripts) */
const READY_NEXUS: Condition = { allyHas: { types: ['nexus'], state: 'refresh' } };
const assault = (levels: number[]) =>
  onAttack(levels, [
    {
      do: 'chooseOne',
      if: { all: [{ usedFewerThan: { key: 'assault', max: 1 } }, { selfExhausted: true }, READY_NEXUS] },
      options: [{ label: '[Assault: 1] เสื่อมสภาพเน็กซัสเรา 1 ใบ: ฟื้นสภาพสปิริตนี้', steps: [{ do: 'markOnce', key: 'assault' }, { do: 'exhaustOwn', filter: { types: ['nexus'], state: 'refresh' } }, { do: 'refreshSelf' }, { do: 'assaultFired' }] }, NO],
    },
  ]);
/** เสื่อมสภาพสปิริตของคู่แข่ง 1 ตัว */
const EXHAUST: Step = { do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } };
/** ส่งคอร์บนสปิริตคู่แข่ง 1 เม็ด ไปที่รีเสิร์ฟคู่แข่ง */
const CORE_OFF: Step = { do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT }, to: 'reserve' };
/** "เมื่อคอร์บนสปิริตนั้นเหลือ 0 เม็ดด้วยเอฟเฟกต์นี้" */
const DEPLETED: Condition = { depletedByThis: {} };
/** Rage: คู่แข่งจะต้องสั่งสปิริตเข้าป้องกัน ถ้าทำได้ */
const RAGE: Step = { do: 'mustBlock', spiritsOnly: true };
/** "ที่มี <คีย์เวิร์ด>" = มีที่เลเวลตอนนั้น (Q22448 / Q22455 / Q25114) */
const has = (word: string): CardFilter => ({ textIncludes: [word], textAtLevel: true });

export const BS31_SCRIPTS: Record<string, CardScript> = {
  // ---------- แดง ----------
  'โดคุ-ลิซาร์ด': [],
  โมเกร่า: [],
  'สไปรท์ ดรากูน': [
    // ตัวนี้เองถูกป้องกันก็ฟื้นสภาพ (Q&A ทางการ Q3998)
    { kind: 'trigger', on: 'allyBlocked', subject: { families: [STAR_DRAGON], types: SPIRIT }, blocker: { types: SPIRIT, ...has('Heavy Shield') }, levels: ALL3, ...OWN_ATTACK_STEP, steps: [{ do: 'refreshSubject' }] },
    onAttack(L23, [{ do: 'buffSelf', amount: 3000, untilBattleEnd: true }]),
  ],
  ไดมอร์โฟ: [],
  'เคลริก ดราก้อน': [
    onSummon(ALL2, [{ do: 'returnFromTrash', filter: { types: ['spirit'] } }]),
    // นับมือตอนนั้น ๆ: ใช้เมจิคจากมือแล้ว BP ลดตาม (Q3999 / Q4000)
    { kind: 'staticBp', levels: L2, if: { ownAttackStep: true }, scope: { self: true }, amount: 1000, perHand: true },
  ],
  เคฟาเลแด็กเกอร์: [onSummon(ALL2, [destroy({ types: SPIRIT, textIncludes: ['เมื่อสปิริตนี้ถูกอัญเชิญ'] }), rush('purple', [draw()])])],
  'สแต็บ ดราก้อน': [{ kind: 'noMill', levels: ALL3 }, onAttack(L23, [destroy({ types: SPIRIT, maxBp: 4000 })])],
  'เดธ แมตท็อก': [onAttack(ALL3, [{ do: 'buffSelf', amount: 5000, untilBattleEnd: true }, rush('purple', [destroy({ types: SPIRIT, family: 'มนุษย์แมลง' })])])],
  'ผู้ใช้ดาบดาวตก ดามัสกัส': [
    { kind: 'bpDestroyBoost', levels: ALL3, amount: 1000 },
    // "BP ไม่เกิน BP ของสปิริตนี้" ไม่ใช่ขอบเขตที่ Charge เพิ่ม · "BP ไม่เกิน 6000" เพิ่ม (Q4005)
    { kind: 'trigger', on: 'blocked', levels: L23, if: braved, blocker: { types: SPIRIT }, blockerMaxBpAttacker: true, steps: [destroy({ types: SPIRIT, maxBp: 6000 })] },
  ],
  'มังกรเก้าดาบ สปิโนแซมเบอร์': [
    onAttack(ALL2, [RAGE]),
    {
      kind: 'trigger',
      on: 'destroyed',
      levels: L2,
      steps: [
        { do: 'symbolAlliesThisTurn', filter: { types: SPIRIT, families: [EARTH_DRAGON] }, color: 'red', count: 1 },
        // คู่แข่งเลือกเอง · สปิริตที่คอร์เหลือ 0 = สูญสลาย (Q4008)
        rush('purple', [{ do: 'removeOpponentCores', count: 7, filter: { types: SPIRIT }, to: 'trash', opponentChooses: true }]),
      ],
    },
  ],
  'มังกรดาวสวรรค์ เควซาร์ ดราก้อน': [
    onSummon(ALL3, [destroy({ types: SPIRIT, maxBp: 7000 })]),
    // ตัวนี้เองโจมตีก็ทำงาน (Q4009)
    {
      kind: 'trigger',
      on: 'allyBlocked',
      subject: { families: [STAR_DRAGON], types: SPIRIT },
      blocker: { types: SPIRIT },
      blockerMaxBpAttacker: true,
      levels: L23,
      ...OWN_ATTACK_STEP,
      steps: [{ do: 'opponentLifeToReserve', count: 1 }],
    },
  ],
  'สิบปรมาจารย์ดาบ สตาร์เบลด ดราก้อน': [
    // BP สูงสุดเท่ากันหลายตัว = เราเลือก (Q4081)
    onAttack([1, 2, 3, 4], [destroy({ types: SPIRIT, highestBp: true })]),
    onAttack([2, 3, 4], [{ do: 'buffSelf', amount: 5000, untilBattleEnd: true }]),
    onAttack([3, 4], [destroy({ types: SPIRIT, maxBp: 7000 }), when({ destroyedByThisMatch: { minCost: 6 } }, [{ do: 'opponentLifeToReserve', count: 1 }])], braved),
  ],
  // ไม่มีเน็กซัสให้ทำลายก็ยังจั่ว (Q20228)
  ไกมิมัส: [{ kind: 'trigger', on: 'attack', granted: true, levels: [], steps: [draw(), destroy(NEXUS)] }],
  'มังกรจักรกลไฟฟ้า ทรานส์เฟอร์ ดราก้อน': [
    { kind: 'trigger', on: 'summon', levels: [1], steps: [{ do: 'declareFamily', steps: [destroy({ types: SPIRIT, maxBp: 5000, family: '$family' }, { count: 2 })] }] },
    // เลือกระบุตัวที่เสื่อมสภาพได้ (Q20231)
    {
      kind: 'trigger',
      on: 'attack',
      granted: true,
      levels: [],
      steps: [may('เลือกระบุสปิริต BP ตั้งแต่ 7000 ของคู่แข่ง 1 ตัวที่จะโจมตี', [{ do: 'chooseBlockers', direct: true, filter: { types: SPIRIT, minBp: 7000 } }], { opponentHas: { types: SPIRIT, minBp: 7000 } })],
    },
  ],
  หอคอยสามยอดดูดาว: [
    // "มี Charge" ดูที่เลเวลตอนนั้น (Q22448)
    { kind: 'trigger', on: 'allyAttack', subject: { types: SPIRIT, minCost: 2, card: has('Charge') }, levels: ALL2, ...OWN_ATTACK_STEP, steps: [draw()] },
    // ทำลายด้วยการเทียบ BP หรือด้วยเอฟเฟกต์ก็ได้ (Q22449)
    { kind: 'trigger', on: 'oppDestroyed', subject: { families: [STAR_DRAGON], types: SPIRIT }, levels: L2, ...OWN_ATTACK_STEP, steps: [{ do: 'returnFromTrash', filter: { types: ['brave'] } }] },
  ],
  ภูเขาไฟที่ถูกผ่าครึ่ง: [
    { kind: 'trigger', on: 'allyAttack', subject: { families: [EARTH_DRAGON], types: SPIRIT }, levels: ALL2, steps: [{ ...RAGE, subject: true } as Step] },
    // BP ตอนประกาศโจมตี (Q22451) · Charge ไม่เพิ่มขอบเขต "BP เท่ากับ" (Q22452)
    { kind: 'trigger', on: 'allyAttack', subject: { families: [EARTH_DRAGON], types: SPIRIT }, levels: L2, ...OWN_ATTACK_STEP, steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT }, bpFrom: 'subject', bpExact: true }] },
  ],
  ภูเขาเกล็ดหลุดร่วง: [
    // "มี Rush" ดูที่เลเวลตอนอยู่บนสนาม (Q22455)
    [
      { kind: 'trigger', on: 'allyDestroyed', subject: { types: SPIRIT, byOpponentEffect: true, card: has('Rush') }, levels: ALL2, ...OWN_ATTACK_STEP, steps: [destroy({ types: SPIRIT })] },
      { kind: 'trigger', on: 'allyReturnedByOpponent', subject: { types: SPIRIT, toHandOnly: true, card: has('Rush') }, levels: ALL2, ...OWN_ATTACK_STEP, steps: [destroy({ types: SPIRIT })] },
    ],
    { kind: 'staticBp', levels: L2, if: { ownAttackStep: true }, scope: { own: { types: SPIRIT, ...has('Rush') } }, amount: 3000 },
  ],
  // ตัวที่มี Charge ได้รวม +4000 (Q25113)
  ชาร์จออร่า: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        { do: 'buffAlliesNow', amount: 1000, filter: { types: SPIRIT, attacking: true } },
        { do: 'buffAlliesNow', amount: 3000, filter: { types: SPIRIT, attacking: true, ...has('Charge') } },
      ],
    },
  ],
  เรดเรย์: [{ kind: 'magic', timing: 'flash', steps: [destroy({ types: SPIRIT, maxBp: 5000 }), rush('purple', [destroy({ types: SPIRIT, maxCost: 4, state: 'exhausted' })])] }],
  เฟลมฟิลด์: [
    [
      { kind: 'magic', timing: 'main', steps: [{ do: 'placeThisMagic' }] },
      { kind: 'fieldMagic', levels: [], until: 'allyDestroyedByOppEffect' },
      { kind: 'fieldLock', levels: [], noExhaust: true, noBounce: true },
    ],
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 3000 }] },
  ],
  // ---------- ม่วง ----------
  'ซึบาสะ-ทูไพ': [],
  'ดาร์ก เดโมโบน': [
    { kind: 'trigger', on: 'destroyed', levels: ALL2, steps: [destroy({ types: SPIRIT, maxCost: 4, state: 'exhausted' }), rush('yellow', [{ do: 'refreshChosenAlly', filter: { types: SPIRIT } }])] },
  ],
  'ดาร์ก ซอร์ดอล': [
    // อัญเชิญที่ Lv3 = ตัวเองมีเจ็มเหลือง Rush ทำงาน (Q4016)
    onSummon(ALL3, [draw(), rush('yellow', [{ do: 'unblockableLevelThisTurn', level: 1 }])]),
    // เป็นสีม่วงและเหลือง · เจ็ม 1 เม็ดลดคอสต์ได้สีเดียว (Q4012 / Q4013)
    [
      { kind: 'colorAlso', levels: [3], color: 'yellow' },
      { kind: 'symbolAlsoColor', levels: [3], color: 'yellow' },
    ],
  ],
  // คอร์เหลือ 0 = สูญสลาย (Q4017)
  มิทรานสเนค: [onAttack(L2, [CORE_OFF, when(DEPLETED, [draw()])])],
  คลิโอเนด: [],
  'งูยักษ์ ไซดรอน': [{ kind: 'coreRemovalBoost', levels: L23, amount: 1 }],
  วิกโทรลเลอร์: [onSummon(ALL3, [CORE_OFF]), { kind: 'noMill', levels: ALL3 }],
  'มือสังหารยมโลก กูซิออน': [],
  'ผู้ใช้ดาบเงา แบล็คพาร์ด': [
    { kind: 'noMill', levels: ALL3 },
    onAttack(L23, [{ do: 'atBattleEnd', steps: [{ do: 'returnFromTrash', filter: { types: ['brave'] } }] }], braved),
  ],
  'มาร์ควิสดูดเลือด เบซาเรล': [
    onSummon(ALL3, [destroy({ types: SPIRIT, state: 'exhausted' })]),
    // "มี Rush" ที่เลเวลตอนถูกอัญเชิญ (Q4022)
    { kind: 'trigger', on: 'allySummoned', subject: { types: SPIRIT, card: has('Rush') }, levels: L23, ownTurnOnly: true, mainStepOnly: true, steps: [destroy({ types: SPIRIT, state: 'exhausted' })] },
  ],
  'ดาร์ก สคัลปิโอเน่': [
    // Immortality: จ่ายคอสต์ตามปกติ (Q743) · สูญสลายเพราะคอร์หมดไม่นับ (Q748)
    { kind: 'trigger', on: 'allyDestroyed', zone: 'trash', attackStepOnly: true, levels: [], subject: { card: { types: SPIRIT, costs: [2, 3] } }, steps: [{ do: 'summonFromTrash', filter: { names: ['ดาร์ก สคัลปิโอเน่'] } }] },
    // Rush ตรวจตอนถูกป้องกัน ไม่ใช่ตอนโจมตี (Q4025) · BP0 ไม่ถูกทำลาย (Q4026)
    { kind: 'trigger', on: 'blocked', levels: L23, blocker: { types: SPIRIT }, steps: [{ do: 'opponentDiscards', count: 1 }, rush('yellow', [{ do: 'debuffChosenOpponent', amount: 2000, filter: { types: SPIRIT } }])] },
  ],
  'สามผู้ยิ่งใหญ่แห่งยมโลก บาร็อค บอร์โดซ์': [
    onSummon(ALL3, [{ do: 'handToUnder', max: 3 }]),
    // ถูกทำลายโดยคู่แข่ง = เทียบ BP หรือเอฟเฟกต์ (Q4083) · กลับขึ้นมือ/เด็ค = alsoReturned
    { kind: 'replaceDestroy', levels: ALL3, subject: { self: true }, underCost: true, alsoReturned: true, battle: true, state: 'refresh' },
    // ครั้งละ 1 ใบ (Q4085)
    onAttack(L23, [
      may(
        'ทิ้งการ์ดใต้สปิริตนี้ 1 ใบ: ทำลายสปิริตของคู่แข่ง 1 ตัว และส่งคอร์บนสปิริตนั้น 1 เม็ดไปวอยด์',
        [{ do: 'underDiscard', then: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT }, coreToVoid: 1 }] }],
        { all: [{ allyHas: { names: ['สามผู้ยิ่งใหญ่แห่งยมโลก บาร็อค บอร์โดซ์'], minUnder: 1 } }, { opponentHas: { types: SPIRIT } }] },
      ),
    ]),
  ],
  'ฮิฮิ-โบน': [
    { kind: 'trigger', on: 'summon', levels: [1], steps: [draw()] },
    { kind: 'trigger', on: 'attack', granted: true, levels: [], steps: [{ do: 'atBattleEnd', steps: [{ do: 'curseResolve' }] }] },
  ],
  'เรือรบเกราะ เบลด-ไฮนด์': [{ kind: 'trigger', on: 'summon', levels: [1], steps: [{ ...CORE_OFF, oneTarget: true } as Step, when(DEPLETED, [{ do: 'voidCore', to: 'reserve', count: 1 }])] }],
  ป่ากระดูกแห่งวิญญาณเร่ร่อน: [
    // ถูกทำลายพร้อมกันหลายตัว = จั่วใบเดียว (Q22456 · attachScripts ใส่ oncePerBatch ให้)
    { kind: 'trigger', on: 'allyDestroyed', subject: { types: SPIRIT }, levels: ALL2, attackStepOnly: true, steps: [draw()] },
    { kind: 'exhaustImmuneAllies', levels: L2, filter: { types: SPIRIT, family: 'ผีอมตะ' } },
  ],
  ประตูปราสาทงูยักษ์: [
    { kind: 'oppCoreGainExhaust', levels: ALL2 },
    { kind: 'trigger', on: 'allyAttack', subject: { families: ['ภูตอสรพิษ'], types: SPIRIT }, levels: L2, ...OWN_ATTACK_STEP, steps: [CORE_OFF] },
  ],
  หอเทียนแห่งชีวิต: [
    // เลือกโดยไม่ดูหน้าการ์ด = สุ่มทิ้ง (Q22460) · "มี Rush" ที่เลเวลนั้น (Q22461)
    { kind: 'trigger', on: 'allyDestroyed', subject: { types: SPIRIT, byOpponentEffect: true, card: has('Rush') }, levels: ALL2, steps: [{ do: 'opponentRandomDiscard', count: 1 }] },
    { kind: 'millTax', levels: L2, cores: 10 },
  ],
  เดดเอนด์ฟิลด์: [
    [
      { kind: 'magic', timing: 'main', steps: [{ do: 'placeThisMagic' }] },
      { kind: 'fieldMagic', levels: [], until: 'allyDestroyedByOppEffect' },
      { kind: 'fieldLock', levels: [], noVoidGain: true },
      { kind: 'noMill', levels: [] },
    ],
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 2000 }] },
  ],
  เฮลส์เบิร์ธเดย์: [
    {
      kind: 'magic',
      timing: 'main',
      steps: [
        { do: 'summonFromTrashFree', filter: { types: ['spirit'], maxCost: 5 }, noTriggers: true },
        rush('yellow', [{ do: 'opponentCannotAttack', types: ['spirit', 'brave'], filter: { maxCost: 3 }, block: true }]),
      ],
    },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 2000 }] },
  ],
  เพอร์เพิลเฮซ: [{ kind: 'magic', timing: 'flash', steps: [{ ...CORE_OFF, oneTarget: true } as Step, when(DEPLETED, [{ do: 'thisMagicToHand' }])] }],
  // ---------- เขียว ----------
  'กลาส-อาวล์': [],
  // Rush ทำงานเฉพาะตอนอัญเชิญด้วย Quick (เมนสเต็ปของเราก็ได้ถ้าใช้ Quick · Q4029)
  'ดาร์ก มัคจี': [{ kind: 'quick', then: [rush('blue', [destroy({ types: SPIRIT, maxCost: 2 })])] }],
  'ดาร์ก ดิโอแมนทิส': [
    // คอร์หมด = สูญสลาย (Q4031) · ไม่บอกระยะเวลา = จนจบการต่อสู้
    onAttack(ALL3, [{ do: 'ownCoresToReserveUpTo', max: 3 }, rush('blue', [{ do: 'maxLevelThisTurn', target: 'self', untilBattleEnd: true }])]),
  ],
  ฟอสเซอร์: [],
  // "โจมตีเป็นใบแรกสุดของเทิร์นเรา" = การโจมตีครั้งแรกของแอทแท็คสเต็ป (Q4034)
  โอกอนโอนิคุวากา: [onAttack(ALL2, [{ do: 'voidCore', to: 'reserve', count: 1 }]), onAttack(L2, [when({ firstAttackOfTurn: true }, [{ do: 'refreshSelf' }])])],
  ฮาโกโรโมโจว: [{ kind: 'quick' }, onSummon(ALL2, [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, family: 'ปรสิต' } }])],
  คิกาชิไลท์: [{ kind: 'noMill', levels: ALL2 }, { kind: 'exhaustCountBoost', levels: L2, amount: 1 }],
  'โองิ-เอ็นโช': [onSummon(ALL3, [{ do: 'summonFromHandFree', filter: { types: ['spirit'], families: ['ทหารเลื่องชื่อ', 'กรงเล็บวิหค'] }, noTriggers: true }])],
  โทคิอิโรชิดาเระ: [],
  'แมลงปอผลาญใบไม้ ฮาบิลอง': [
    // Rush ตรวจตอนชนะการเทียบ BP ไม่ใช่ตอนโจมตี (Q4041)
    onAttack(ALL2, [
      {
        do: 'onBattleWin',
        steps: [
          when({ battleDestroyedOnly: { types: SPIRIT } }, [
            { do: 'opponentLifeToReserve', count: 1 },
            rush('blue', [
              may(
                'เสื่อมสภาพเน็กซัสเรา 1 ใบ: ฟื้นสภาพสปิริตนี้',
                [{ do: 'markOnce', key: 'bs19-habilong' }, { do: 'exhaustOwn', filter: { types: ['nexus'], state: 'refresh' } }, { do: 'refreshSelf' }],
                { all: [{ usedFewerThan: { key: 'bs19-habilong', max: 1 } }, { selfOnField: true }, { allyHas: { types: ['nexus'], state: 'refresh' } }] },
              ),
            ]),
          ]),
        ],
      },
    ]),
  ],
  'สิบปรมาจารย์ดาบ มุราซาเมะ': [
    onAttack(ALL2, [EXHAUST]),
    // ตัวนี้เองก็ได้รับ (Q4042)
    [
      { kind: 'trigger', on: 'allyAttack', subject: { families: ['กรงเล็บวิหค'], types: SPIRIT }, levels: ALL2, if: braved, steps: [{ do: 'battleNoBurst' }] },
      { kind: 'trigger', on: 'allyBlock', subject: { families: ['กรงเล็บวิหค'], types: SPIRIT }, levels: ALL2, if: braved, steps: [{ do: 'battleNoBurst' }] },
    ],
    onAttack(L2, [when({ firstAttackOfTurn: true }, [{ do: 'refreshSelf' }])]),
  ],
  'ราชามารแมลงดำ เดียโบลิกา-แมนทิส': [
    onAttack(ALL2, [EXHAUST, rush('blue', [draw(2), { do: 'discard', count: 2 }])]),
    // การโจมตีของตัวนี้ และของสปิริตที่มี Quick ของเรา
    [
      { kind: 'trigger', on: 'attackHitLife', levels: L2, ...OWN_ATTACK_STEP, steps: [{ do: 'opponentLifeToReserve', count: 1 }] },
      { kind: 'trigger', on: 'allyAttackHitLife', subject: { types: SPIRIT, other: true, card: has('Quick') }, levels: L2, ...OWN_ATTACK_STEP, steps: [{ do: 'opponentLifeToReserve', count: 1 }] },
    ],
  ],
  แบมบูล: [
    { kind: 'trigger', on: 'summon', levels: [1], steps: [EXHAUST] },
    { kind: 'trigger', on: 'attack', granted: true, levels: [], steps: [EXHAUST] },
  ],
  // "มี Rush" ที่เลเวลตอนนั้น (Q20238)
  อัคเคชิกุโมะ: [{ kind: 'trigger', on: 'summon', levels: [1], steps: [{ do: 'voidCore', to: 'allAllies', count: 1, filter: { types: SPIRIT, ...has('Rush') } }] }],
  ธารน้ำใสที่ไหลริน: [
    // "มี Charge" ที่เลเวลตอนนั้น (Q22462)
    { kind: 'trigger', on: 'allyAttack', subject: { color: 'green', types: SPIRIT }, levels: ALL2, ...OWN_ATTACK_STEP, steps: [{ do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT, ...has('Charge') } }] },
    // โจมตีครั้งเดียวไลฟ์ลดกี่เม็ดก็จั่วใบเดียว (Q22463) · ไลฟ์ลดด้วยเอฟเฟกต์ไม่นับ
    { kind: 'trigger', on: 'lifeLost', levels: L2, oppTurnOnly: true, attackStepOnly: true, steps: [{ do: 'when', if: { lifeLostByOpponentEffect: true }, steps: [], else: [draw()] }] },
  ],
  หมู่บ้านลับนินจา: [
    { kind: 'trigger', on: 'endStep', ownTurnOnly: true, levels: ALL2, steps: [{ do: 'refreshAllAllies', filter: { types: SPIRIT, color: 'green' } }] },
    { kind: 'trigger', on: 'allyAttack', subject: { families: ['กรงเล็บวิหค'], types: SPIRIT }, levels: L2, ...OWN_ATTACK_STEP, steps: [EXHAUST] },
  ],
  รังของราชาแมลงมาร: [
    // "มี Rush" ที่เลเวลตอนนั้น (Q22466)
    { kind: 'trigger', on: 'allyAttackHitLife', subject: { types: SPIRIT, card: has('Rush') }, levels: ALL2, ...OWN_ATTACK_STEP, steps: [{ do: 'voidCore', to: 'reserve', count: 1 }] },
    // คอร์ที่วางยังต้องมาจากรีเสิร์ฟ (Q22467)
    { kind: 'quickFree', levels: L2 },
  ],
  เอเมอรัลด์ฟิลด์: [
    [
      { kind: 'magic', timing: 'main', steps: [{ do: 'placeThisMagic' }] },
      { kind: 'fieldMagic', levels: [], until: 'lifeLostByOppAttack' },
      { kind: 'fieldLock', levels: [], noHandGain: true, noSelfDeplete: true },
    ],
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 2000 }] },
  ],
  เทอร์บิวเลนซ์: [
    // ตลอดการต่อสู้ของตัวนั้น (Q25132)
    { kind: 'magic', timing: 'main', steps: [{ do: 'turnTrigger', on: 'allyAttack', filter: { types: SPIRIT, maxCost: 4 }, steps: [{ do: 'battleNoBurst' }] }] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 2000 }] },
  ],
  ไบน์ดิ้งไอวี่: [{ kind: 'magic', timing: 'flash', steps: [EXHAUST, rush('blue', [destroy({ types: SPIRIT, maxCost: 3 })])] }],
  // ---------- ขาว ----------
  ริเวิร์ดฟิน: [],
  จูเลนุค: [{ kind: 'noMill', levels: ALL2 }, { kind: 'staticBp', levels: L2, if: { oppTurn: true }, scope: { own: { types: SPIRIT, state: 'exhausted' } }, amount: 2000 }],
  'จักรกลราชองครักษ์ ไวกิ้งหมายเลข 1': [
    heavy(ALL3, 'white', 'blue'),
    // ฟื้นสภาพตัวนี้เองก็ได้ (Q4046)
    { kind: 'trigger', on: 'oppAttack', subject: { types: SPIRIT, card: { maxBp: 6000 } }, oppTurnOnly: true, levels: L23, steps: [REFRESH_ONE] },
  ],
  'อาร์เมอร์ ฟิช': [],
  'จักรกลราชองครักษ์ คิวริออซิตี้': [{ kind: 'noMill', levels: ALL2 }, { kind: 'refreshCountBoost', levels: ALL2, amount: 1 }],
  เพกาซิโอเน่: [onAttack(ALL2, [bounce({ types: SPIRIT, maxBp: 4000 }), rush('green', [{ do: 'voidCore', to: 'self', count: 1 }])])],
  'สิบปรมาจารย์ดาบ วอล-คูกา': [
    { kind: 'bravesIndestructible', levels: ALL3 },
    onAttack(L23, [
      when({ usedFewerThan: { key: 'bs19-volcouga', max: 1 } }, [
        when({ allyHas: { types: SPIRIT, state: 'exhausted', excludeNames: ['สิบปรมาจารย์ดาบ วอล-คูกา'] } }, [
          { do: 'markOnce', key: 'bs19-volcouga' },
          { do: 'refreshChosenAlly', filter: { types: SPIRIT, excludeNames: ['สิบปรมาจารย์ดาบ วอล-คูกา'] } },
        ]),
      ]),
    ]),
    { kind: 'extraSymbol', levels: [3], if: { allyHas: { names: ['สิบปรมาจารย์ดาบ วอล-คูกา'], bravedNoSymbol: true } }, color: 'white', count: 1 },
  ],
  'อาซาร่า-เบิร์ก': [],
  'ป้อมปราการจักรกล โซเบ็ค-เทอร์เทิล': [
    onSummon(ALL2, [bounce({ types: SPIRIT }), rush('green', [{ do: 'summonFromHandFree', filter: { types: ['brave'] }, max: 12, maxTotalCost: 12, noTriggers: true }])]),
  ],
  // เฉพาะสปิริตที่มีเจ็มตั้งแต่ 2 เม็ด (การโจมตีและเอฟเฟกต์ของตัวนั้น Q4051 / Q4052) · ตัวละ 1 ต่อเทิร์น ตัวอื่นยังลดได้ (Q4054)
  'เทพีสีเงิน อาเรียนรอด': [{ kind: 'lifeDamageCap', levels: ALL2, minSymbols: 2, if: { all: [{ oppTurn: true }, { attackStep: true }] } }],
  'สมิงจักรกลความเร็วสูง โอเซโลเดอร์': [
    // อัญเชิญที่ Lv2 = นับตัวเองด้วย (Q4056)
    onSummon(ALL3, [{ ...bounce({ types: SPIRIT }), per: { allies: { types: SPIRIT, ...has('Rush') } } } as Step]),
    { kind: 'trigger', on: 'block', levels: L23, steps: [{ do: 'buffSelf', amount: 4000, untilBattleEnd: true }, rush('green', [{ do: 'exhaustAllOpponent', filter: { types: SPIRIT, maxBp: 4000 } } as Step])] },
  ],
  'เทพอัศวินทองคำ ฟิน-แม็คแลน': [
    heavy(ALL3, 'red', 'purple', 'white'),
    // รวมเจ็มของเบรฟแล้วก็ยังเป็นเจ็มขาว 2 เม็ด (Q4097)
    onAttack(L23, [{ do: 'setSymbols', color: 'white', count: 2 }]),
    // ฟื้นสภาพตัวนี้เองก็ได้ (Q4096)
    { kind: 'trigger', on: 'oppReturnedToHand', levels: [3], if: { attackStep: true }, steps: [REFRESH_ONE] },
  ],
  'จักรกลปืน ทราดอร์': [{ kind: 'trigger', on: 'attack', granted: true, levels: [], steps: [bounce({ types: SPIRIT, maxBp: 5000 })] }],
  'สมิงปืนใหญ่ อาร์ควิดรี': [{ kind: 'trigger', on: 'lifeLost', granted: true, levels: [], oppTurnOnly: true, attackStepOnly: true, steps: [{ do: 'refreshSelf' }] }],
  ถ้ำน้ำแข็งของสมิง: [
    { kind: 'lifeImmuneLowCost', levels: ALL2, maxBp: 4000 },
    // จั่วตามจำนวนใบที่เพิ่ม (Q22468 / Q22469)
    {
      kind: 'trigger',
      on: 'oppHandIncreased',
      levels: L2,
      subject: { sourceTypes: ['spirit', 'brave', 'magic'] },
      steps: [may('จั่วการ์ดเท่าจำนวนที่มือคู่แข่งเพิ่มขึ้น', [{ do: 'draw', count: 1, per: { handIncrease: true } }])],
    },
  ],
  ฟอร์เทรสคิวบ์: [
    // วางบนตัวไหนก็ได้ (Q22470) · ฟื้นสภาพหลายตัวพร้อมกัน = ครั้งเดียว (Q22471)
    { kind: 'trigger', on: 'allyRefreshed', subject: { color: 'white', types: SPIRIT }, levels: ALL2, attackStepOnly: true, oncePerBatch: true, steps: [{ do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT } }] },
    { kind: 'trigger', on: 'lifeLost', levels: L2, oppTurnOnly: true, attackStepOnly: true, steps: [{ do: 'when', if: { lifeLostByOpponentEffect: true }, steps: [], else: [{ do: 'bounceSubject' }] }] },
  ],
  หอคอยน้ำแข็งย้อยกลับหัว: [
    { kind: 'trigger', on: 'allySummoned', subject: { color: 'green', types: SPIRIT }, levels: ALL2, ownTurnOnly: true, mainStepOnly: true, steps: [{ do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT, color: 'white' } }] },
    // ถูกทำลายพร้อมกันหลายตัว = นำกลับได้ 1 ตัว (Q22474) · "มี Rush" ที่เลเวลนั้น (Q22475)
    { kind: 'trigger', on: 'allyDestroyed', subject: { types: SPIRIT, byOpponentEffect: true, card: has('Rush') }, levels: L2, steps: [{ do: 'subjectToHand', batch: true, one: true, anyDestroyed: true }] },
  ],
  ไอซ์เอจชิลด์: [{ kind: 'magic', timing: 'flash', steps: [{ do: 'noLifeDamageChosen', count: 1, filter: { types: SPIRIT } }] }],
  รีเกน: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'ฟื้นสภาพสปิริตของเรา 1 ตัว', if: { allyHas: { types: SPIRIT, state: 'exhausted' } }, steps: [REFRESH_ONE] },
            { label: 'ในเทิร์นนี้ สปิริตของเราทั้งหมด BP+3000', steps: [{ do: 'buffAllies', amount: 3000, filter: { types: SPIRIT } }] },
          ],
        },
      ],
    },
  ],
  รีคัฟเวอรี่รัช: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [{ do: 'refreshAllAllies', filter: { types: SPIRIT, color: 'white' }, noAttack: true, noAttackMaxCost: 10 }, rush('green', [{ do: 'opponentExhaustsOwn', count: 2 }])],
    },
  ],
  // ---------- เหลือง ----------
  ช็อกโกโรเนะ: [],
  ฮักบิชิน: [{ kind: 'noMill', levels: ALL3 }],
  'ภูตดอกไม้นิทรา ฟิลลี่': [],
  ไอราวาตาร์: [onSummon(ALL2, [may('แสดงใบบนสุดเด็ค 1 ใบ', [{ do: 'revealPickRestTrash', count: 1, filter: { types: ['spirit'], family: 'สัตว์มายา' } }], { deckAtLeast: 1 })])],
  // BP0 ไม่ถูกทำลาย (Q4059)
  นางฟ้ามิรันซ่า: [onSummon(ALL3, [debuff(2000)])],
  'เรย์-ฟอน': [],
  // คอร์น้อยกว่า Lv1 = สูญสลายตามปกติ (Q4061)
  สัตว์ร้ายคอนตัน: [onSummon(ALL3, [{ do: 'opponentLevelOneThisTurn' }, rush('white', [bounce({ types: SPIRIT })])])],
  นางฟ้าสไนเปิล: [{ kind: 'noMill', levels: ALL3 }, { kind: 'bpMinusBoost', levels: ALL3, amount: 1000 }],
  'สิบปรมาจารย์ดาบ ลูเซียล': [
    onAttack(ALL3, [debuff(2000)]),
    onAttack(L23, [may('ใช้งานการ์ดเมจิคสีเหลืองในมือ 1 ใบโดยไม่จ่ายคอสต์ ([Flash])', [{ do: 'useMagicFromHandFree', filter: { color: 'yellow' } }], { handHas: { types: ['magic'], color: 'yellow' } })], braved),
    { kind: 'trigger', on: 'allyMagicUsed', subject: { cost: 3 }, levels: [3], if: { selfAttacking: true }, steps: [{ do: 'refreshSelf' }] },
  ],
  // เสื่อมสภาพตอนจ่ายคอสต์ (Q4065) · จ่ายส่วนที่เหลือด้วยคอร์ได้ (Q4066) · หลายตัวรวมกันได้ (Q4067)
  นักปราชญ์เพนตัน: [{ kind: 'magicExhaustPay', levels: ALL2, amount: 3 }],
  เพลูเดีย: [
    { kind: 'trigger', on: 'attackHitLife', levels: ALL3, steps: [{ do: 'gainLifeFromVoid', count: 1 }] },
    // สปิริตที่มี Rush ได้รับ Holy Life · Rush เจ็มขาว: ตัวที่มี Holy Life (รวมตัวนี้เอง Q4071) ไม่ถูกป้องกันโดยสปิริต BP ไม่เกินตัวเอง
    [
      { kind: 'trigger', on: 'allyAttackHitLife', subject: { types: SPIRIT, other: true, card: has('Rush') }, levels: L23, steps: [{ do: 'gainLifeFromVoid', count: 1 }] },
      { kind: 'trigger', on: 'allyAttack', subject: { types: SPIRIT, card: { anyOf: [has('Holy Life'), has('Rush')] } }, levels: L23, steps: [rush('white', [{ do: 'unblockableByBpAtMostSubject' }])] },
    ],
  ],
  'อัครทูตสวรรค์ กาเบรียลเลน': [
    { kind: 'trigger', on: ['attack', 'block'], levels: ALL3, steps: [{ ...debuff(3000), count: 2 } as Step] },
    { kind: 'replaceDestroy', levels: L23, subject: { self: true }, auto: true, state: 'refresh', then: [draw()] },
    // BP ของผู้ป้องกันดูตอนตัดสินผล (Q4099) · ผู้ป้องกันไม่ฟื้นสภาพ (Q4100)
    { kind: 'trigger', on: 'allyAttack', subject: { families: ['วิญญาณเทพ'], types: SPIRIT }, levels: [3], ...OWN_ATTACK_STEP, steps: [{ do: 'battleAsUnblocked', maxBlockerBp: 3000 }] },
  ],
  คองโกโชกิ: [{ kind: 'trigger', on: 'summon', levels: [1], steps: [{ do: 'opponentCannotAttack', types: ['spirit', 'brave'], filter: { maxCost: 3 }, block: true }] }],
  // BP0 ไม่ถูกทำลาย (Q20239)
  แจ็คคุริ: [{ kind: 'trigger', on: 'allyMagicUsed', granted: true, levels: [], if: { selfAttacking: true }, steps: [debuff(2000)] }],
  ชิงช้าสวรรค์ปีกนภา: [
    // ครั้งแรกของเทิร์นเท่านั้น (Q22480) · Lv0 ไม่นับเป็น BP0 (Q22478)
    { kind: 'trigger', on: 'oppFirstBpZero', levels: ALL2, steps: [draw()] },
    // แพ้การเทียบ BP (Q22479)
    { kind: 'trigger', on: 'allyDestroyed', subject: { types: SPIRIT, families: ['วิญญาณเทพ'], byBattle: true }, levels: L2, ...OWN_ATTACK_STEP, steps: [{ do: 'gainLifeFromVoid', count: 1 }] },
  ],
  งานเลี้ยงแห่งป่าขนม: [{ kind: 'noMill', levels: ALL2 }, { kind: 'coreStepToLife', levels: L2, maxLife: 2 }],
  ภูเขาเนโกะรอน: [
    // "มี Rush" ที่เลเวลนั้น (Q22485)
    {
      kind: 'trigger',
      on: 'allySummoned',
      subject: { types: SPIRIT, card: has('Rush') },
      levels: ALL2,
      ownTurnOnly: true,
      mainStepOnly: true,
      steps: [may('แสดงใบบนสุดเด็ค 1 ใบ', [{ do: 'revealPickRestTrash', count: 1, filter: { types: ['brave', 'magic'] } }], { deckAtLeast: 1 })],
    },
    { kind: 'trigger', on: 'allyBraveDestroyedByOpponent', levels: L2, steps: [may('นำเบรฟที่ถูกทำลายกลับขึ้นมือ', [{ do: 'subjectToHand' }])] },
  ],
  // BP0 ไม่ถูกทำลาย (Q25135)
  แองเจลิคเพรสเชอร์: [{ kind: 'magic', timing: 'flash', steps: [debuff(3000)] }],
  ดีไวน์ฟิลด์: [
    [
      { kind: 'magic', timing: 'main', steps: [{ do: 'placeThisMagic' }] },
      { kind: 'fieldMagic', levels: [], until: 'lifeLostByOppAttack' },
      { kind: 'fieldLock', levels: [], noEffectRefresh: true },
      { kind: 'noMill', levels: [] },
    ],
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 2000 }] },
  ],
  // เฉพาะการต่อสู้นี้ (Q25139) · Rush ตรวจตอนใช้ ผลเกิดตอนตัดสินผล (Q25140)
  รีเวอร์ซัลพอยต์: [{ kind: 'magic', timing: 'flash', steps: [{ do: 'battleNoCompare' }, rush('white', [{ do: 'atBattleResolve', steps: [bounce({ types: SPIRIT })] }])] }],
  // ---------- ฟ้า ----------
  'สมิงสงคราม วาโอ': [],
  'องครักษ์แห่งแสง เอเดรียน': [{ kind: 'millBoost', levels: ALL2, amount: 1 }],
  คราเมน: [],
  'นักรบแห่งแสง ไกอัส': [{ kind: 'millBoost', levels: ALL3, amount: 1 }],
  'มิโนตา-คอร์ส': [onAttack(ALL2, [{ do: 'battleNoBurstColors', colors: ['white'] }, rush('red', [draw()])])],
  'นักสู้แห่งแสง แรนดัล': [{ kind: 'millBoost', levels: ALL2, amount: 1 }],
  'อัศวินแห่งแสง โฮป': [onAttack(ALL3, [{ do: 'mill', count: 'level' }]), assault(L23)],
  'มาร์เบิล โกเล็ม': [],
  'สิบปรมาจารย์ดาบ เอ็กเบิร์ด': [
    onAttack(ALL3, [{ do: 'mill', count: 2 }]),
    // "มี Charge" ที่เลเวลนั้น (Q4078)
    { kind: 'trigger', on: 'allyAttack', subject: { types: SPIRIT, card: has('Charge') }, levels: L23, ...OWN_ATTACK_STEP, steps: [{ do: 'battleNoBurstColors', colors: ['red'] }] },
    onAttack([3], [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT }, costFrom: 'self' }], braved),
  ],
  'จักรพรรดินีทะเลต่างภพ เรสคิวลา': [onSummon(ALL2, [destroy({ types: SPIRIT, maxCost: 5 }), rush('red', [{ do: 'returnFromTrash', filter: { types: ['spirit'] } }])])],
  'เมซ-ไฮดรา': [
    { kind: 'burstMagicBan', levels: ALL2, mode: 'colors', colors: ['green', 'white', 'yellow'], bothPlayers: true, magicOnly: true },
    [
      { kind: 'opponentNoTrashReturn', levels: L2 },
      { kind: 'extraSymbol', levels: L2, if: { rush: { color: 'red', count: 1 } }, color: 'blue', count: 2 },
    ],
  ],
  'เทพประกายศึก เซลด์นาร์ก': [
    // Charge ของตัวเองบวกด้วย (Q4102) · เมจิคถูกทิ้งหลายใบ = เจ็ม +1 ครั้งเดียว (Q4103)
    // บรรทัด Lv3 (ทิ้งไม่ได้เลยเพราะเอฟเฟกต์ของคู่แข่ง = ฟื้นสภาพ เทิร์นละ 3 ครั้ง · Q4104–Q4106) ต้องรู้ผลของ step ทิ้งเด็ค = อยู่ต่อท้ายในเอฟเฟกต์เดียวกัน
    onAttack(ALL3, [
      { do: 'mill', count: 5 },
      { do: 'ifMilled', filter: { types: ['magic'] }, steps: [{ do: 'symbolThisTurn', color: 'blue', count: 1, untilBattleEnd: true }] },
      when({ millBlockedByOpp: true }, [
        may('ฟื้นสภาพสปิริตนี้ (ทิ้งเด็คคู่แข่งไม่ได้)', [{ do: 'markOnce', key: 'bs19-zeldnarg' }, { do: 'refreshSelf' }], { all: [{ selfLevelAtLeast: 3 }, { usedFewerThan: { key: 'bs19-zeldnarg', max: 3 } }, { selfExhausted: true }] }),
      ]),
    ]),
    { kind: 'millBoost', levels: L23, amount: 1 },
    [],
  ],
  'เฟสคินา-อาร์มส์': [
    // ไม่มีคอร์ถึง Lv1 = สูญสลายตามปกติ (Q20245)
    { kind: 'trigger', on: 'summon', levels: [1], steps: [{ do: 'pickAlly', filter: { types: SPIRIT, ...has('Charge') }, prompt: 'เลือกสปิริตที่มี Charge ของเรา 1 ตัว: ในเทิร์นนี้ถือว่าเป็น Lv สูงสุด' }, { do: 'maxLevelThisTurn', target: 'chosen' }] },
    { kind: 'trigger', on: 'attack', granted: true, levels: [], steps: [{ do: 'mill', count: 'level' }] },
  ],
  // ได้รับสัญลักษณ์ลดคอสต์เพิ่มก็ไม่มี (Q20246)
  'สัตว์ทะเล กูโร': [{ kind: 'trigger', on: 'attack', granted: true, levels: [], steps: [{ do: 'battleOppMagicNoReduction', exceptText: 'Rush' }] }],
  สะพานส่งน้ำนิรันดร์: [
    // ผู้เล่นทุกคน · เบิร์ส "หลังเอฟเฟกต์เมื่อถูกอัญเชิญของคู่แข่งทำงาน" เปิดไม่ได้ (Q22488)
    { kind: 'noSummonTriggers', levels: ALL2, triggerOnly: true, braves: true },
    // วางบนตัวไหนก็ได้ (Q22489)
    { kind: 'trigger', on: 'allyBlocked', subject: { families: ['วิญญาณนักรบ'], types: SPIRIT }, blocker: { types: SPIRIT }, levels: L2, ...OWN_ATTACK_STEP, steps: [{ do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT } }] },
  ],
  ประภาคารสามง่ามเรืองแสง: [
    onSummon(ALL2, [{ do: 'summonFromHandFree', filter: { types: ['brave'] }, noTriggers: true }]),
    { kind: 'maxLevelAllies', levels: L2, filter: { types: SPIRIT, family: 'วิญญาณนักรบ' }, ownAttackStepOnly: true },
  ],
  น่านน้ำที่อสูรทะเลสิงสู่: [
    // "มี Rush" ที่เลเวลนั้น (Q22494)
    { kind: 'trigger', on: 'allyAttack', subject: { types: SPIRIT, card: has('Rush') }, levels: ALL2, ...OWN_ATTACK_STEP, steps: [{ do: 'levelPlusThisTurn', target: 'subject', amount: 1 }] },
    { kind: 'burstMagicBan', levels: L2, mode: 'colors', colors: ['red', 'green', 'white'], burstOnly: true, if: { attackStep: true } },
  ],
  โอเชียนฟิลด์: [
    [
      { kind: 'magic', timing: 'main', steps: [{ do: 'placeThisMagic' }] },
      { kind: 'fieldMagic', levels: [], until: 'lifeLostByOppAttack' },
      { kind: 'fieldLock', levels: [], magicOwnSymbolColors: true, noTrashToHand: true },
    ],
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 2000 }] },
  ],
  // เลือกเพิ่ม 0–2 เลเวลได้ (Q25148)
  ดับเบิลไบเซ็ปส์: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        { do: 'pickAlly', filter: { types: SPIRIT }, prompt: 'เลือกสปิริตของเรา 1 ตัว: ในเทิร์นนี้ถือว่ามีเลเวลสูงขึ้น' },
        {
          do: 'chooseOne',
          options: [
            { label: 'เลเวลสูงขึ้น 2 เลเวล', steps: [{ do: 'levelPlusThisTurn', target: 'chosen', amount: 2 }] },
            { label: 'เลเวลสูงขึ้น 1 เลเวล', steps: [{ do: 'levelPlusThisTurn', target: 'chosen', amount: 1 }] },
            { label: 'ไม่เพิ่มเลเวล', steps: [] },
          ],
        },
      ],
    },
  ],
  โพไซดอนแครช: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        { do: 'destroyAllOpponent', filter: { types: SPIRIT, hasBurst: true, costs: [5, 8, 11] }, bothSides: true },
        rush('red', [{ do: 'destroyAllOpponent', filter: { types: SPIRIT, maxBp: 3000 }, bothSides: true }]),
      ],
    },
  ],
};

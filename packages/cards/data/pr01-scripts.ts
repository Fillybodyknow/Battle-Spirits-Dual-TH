/**
 * สคริปต์เอฟเฟกต์ของชุด PR01 = โปรโมยุค Double Drive (การ์ดพิมพ์ P16 / PX16 / SJ16 · "ชุด: PR01")
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i
 *
 * เน็กซัสฤดูกาล 5 ใบ: ใช้วันที่จริงตอนเริ่มเกม (เจ้าของโปรเจกต์กำหนด 2026-12-29) = เงื่อนไข dateBetween
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';

const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const SPIRITISH: CardFilter['types'] = ['spirit', 'ultimate', 'brave'];
const EMPEROR = 'จักรพรรดิเทพ';
const CROWN = 'สิบมงกุฎ';
const JADE_DRAGON = 'มังกรจักรพรรดิหยก';
const EMPEROR_OR_CROWN: CardFilter = { types: SPIRIT, anyOf: [{ family: EMPEROR }, { family: CROWN }] };
const BEAST_LORD = 'เจ้าสมิง';
const FRUIT = 'แปรรูป';
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const L2 = [2];
const L23 = [2, 3];
const L3 = [3];
const NO = { label: 'ไม่ใช้', steps: [] as Step[] };
const sealed: Condition = { sealed: true };
const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', ...(cond ? { if: cond } : {}), options: [{ label, steps }, NO] });
const when = (cond: Condition, steps: Step[], otherwise?: Step[]): Step => ({ do: 'when', if: cond, steps, ...(otherwise ? { else: otherwise } : {}) });
const onAttack = (levels: number[], steps: Step[], cond?: Condition) => ({ kind: 'trigger' as const, on: 'attack' as const, levels, steps, ...(cond ? { if: cond } : {}) });
const onSummon = (levels: number[], steps: Step[], cond?: Condition) => ({ kind: 'trigger' as const, on: 'summon' as const, levels, steps, ...(cond ? { if: cond } : {}) });
const both = (...all: Condition[]): Condition => ({ all });
const once = (key: string): Condition => ({ usedFewerThan: { key, max: 1 } });
const draw = (count = 1): Step => ({ do: 'draw', count });
const oppHas = (filter: CardFilter): Condition => ({ opponentHas: filter });
const NEXUS: CardFilter = { types: ['nexus'] };
/** "สีและเจ็มของสปิริตนี้ถือว่าเป็นสี…ด้วย" */
const alsoColor = (levels: number[], color: 'red' | 'green') => [
  { kind: 'colorAlso' as const, levels, color },
  { kind: 'symbolAlsoColor' as const, levels, color },
];
/** "เมนสเต็ปของเรา: เมื่อเราอัญเชิญ "ชื่อการ์ด" ในมือเรา, คอสต์ของการ์ดนั้น -1" */
const cheaper = (levels: number[], name: string) => ({ kind: 'handCostDelta' as const, levels, filter: { types: ['spirit' as const], names: [name] }, delta: -1, ownMainStepOnly: true as const });
/** สามารถโจมตีโดยเลือกระบุ … ของคู่แข่ง 1 ตัว (then = ผลที่ผูกกับการเลือกระบุ: ไม่เลือก = ไม่เกิด · Q&A ทางการ Q18708) */
const designate = (types: NonNullable<CardFilter['types']>, then: Step[] = []): Step =>
  may(`เลือกระบุ${types.includes('ultimate') ? 'สปิริต/อัลติเมท' : 'สปิริต'}ของคู่แข่ง 1 ตัวที่จะโจมตี`, [{ do: 'chooseBlockers', direct: true, filter: { types } }, ...then], { opponentHas: { types } });
/** อิมาจินเบรฟ: "เบรฟนี้เสื่อมสภาพไม่ได้, เมื่ออยู่ในรูปแบบสปิริต จะโจมตีและป้องกันไม่ได้" */
const IMAGINE = { kind: 'cannotAttack' as const, levels: [1] };
/** วันที่ของเกมอยู่ในช่วง (เดือน×100 + วัน) */
const season = (from: number, to: number): Condition => ({ dateBetween: [from, to] });

/** Seal เมื่อโจมตี / เมื่อถูกอัญเชิญ */
const SEAL_ATTACK = onAttack(ALL3, [may('Seal: นำ (โซลคอร์) ของสปิริตนี้ไปวางที่ไลฟ์', [{ do: 'seal', from: 'self' }], { soulOnSelf: true })]);
const SEAL_SUMMON = onSummon(ALL3, [may('Seal: นำ (โซลคอร์) ในรีเสิร์ฟไปวางที่ไลฟ์', [{ do: 'seal', from: 'reserve' }], { soulInReserve: true })]);
/** PX16 จักรพรรดิเทพโบราณทั้งหกใบ: [Soul Burst] หลังจากเราหรือคู่แข่ง Seal */
const ANCIENT_BURST = { kind: 'burst' as const, on: 'afterSeal' as const, soul: true as const, steps: [{ do: 'summonThisFree' }] as Step[] };

export const PR01_SCRIPTS: Record<string, CardScript> = {
  // ---------- P16 ----------
  แจ็คคอล: [
    onAttack(ALL3, [
      { do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxBp: 3000 }, per: { allies: { types: SPIRIT, family: BEAST_LORD } } },
      when(sealed, [draw()]),
    ]),
  ],
  'มังกรมรณะดำ บลัดโบน': [
    onSummon(ALL2, [
      when(
        { paidWithSoul: true },
        [{ do: 'removeOpponentCores', count: 1, filter: { types: ['spirit', 'brave', 'ultimate', 'nexus'] } }],
        [{ do: 'coresOffEveryOpponent', filter: { types: SPIRIT, maxCost: 3 } }],
      ),
    ]),
    onAttack(L2, [{ do: 'destroyChosenOpponent', filter: { types: ['nexus'], maxCores: 0 } }], { selfBraved: true }),
  ],
  วันชมซากุระในฤดูใบไม้ผลิ: [
    // ลงสนามแบบเสื่อมสภาพอยู่แล้ว (เช่น เน็กซัสนี้ใบที่สอง) = เสื่อมสภาพสปิริตคู่แข่งได้เลย
    {
      kind: 'trigger',
      on: 'allySummoned',
      subject: { types: ['spirit'], color: 'green' },
      eachSubject: true,
      levels: ALL2,
      ownTurnOnly: true,
      if: season(301, 531),
      steps: [
        when(
          { subjectIs: { state: 'exhausted' } },
          [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }],
          [
            may(
              'อัญเชิญในรูปแบบเสื่อมสภาพ: เสื่อมสภาพสปิริตของคู่แข่ง 1 ตัว',
              [{ do: 'subjectEntersExhausted' }, { do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }],
            ),
          ],
        ),
      ],
    },
    { kind: 'trigger', on: 'endStep', levels: L2, steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, color: 'green' } }] },
  ],
  'อาชาเทพสีคราม เอ็กซ์ซี้ด-บลู': [
    SEAL_ATTACK,
    onAttack(
      ALL3,
      [
        may(
          'ทำลายสปิริต/อัลติเมท BP ไม่เกิน 12000 ของคู่แข่ง 1 ตัว',
          [
            { do: 'destroyChosenOpponent', filter: { types: SPIRITISH, maxBp: 12000 } },
            when({ destroyedByThisMatch: { types: SPIRITISH } }, [when(once('xceedblue'), [{ do: 'markOnce', key: 'xceedblue' }, { do: 'refreshSelf' }])]),
          ],
          oppHas({ types: SPIRITISH }),
        ),
      ],
      sealed,
    ),
    { kind: 'extraSymbol', levels: L3, color: 'red', count: 1, if: { ownAttackStep: true } },
  ],
  ไนท์สวอลโลว์: [
    { kind: 'handCostSet', levels: [], filter: {}, self: true, cost: 2, if: both(sealed, { attackStep: true }) },
    { kind: 'quick' },
    onSummon(ALL2, [{ do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT } }]),
  ],
  'ฤดูร้อน ไปเล่นทะเลกันเถอะ': [
    { kind: 'replaceDestroy', levels: ALL2, subject: { types: SPIRIT, color: 'blue' }, millIf: { types: ['spirit'] }, battle: true, ownToo: true, if: season(601, 831) },
    { kind: 'levelCostSet', levels: L2, filter: { types: SPIRIT, color: 'blue' }, level: 2, cost: 2 },
  ],
  มิโนคาโมชิกะ: [
    onSummon(ALL3, [draw(), { do: 'discard', count: 1 }]),
    { kind: 'symbolOverrideAllies', levels: L23, if: sealed, filter: { types: SPIRIT }, self: true, color: 'blue', count: 2 },
  ],
  'จักรพรรดิสมิงลำดับที่เจ็ด วิกตอรี่-กริฟฟิน': [
    onSummon(ALL2, [
      { do: 'destroyAllOpponent', filter: { types: SPIRIT, maxBp: 5000 } },
      { do: 'voidCore', to: 'self', count: 1, per: { destroyedByThis: true } },
    ]),
    { kind: 'extraSymbol', levels: L2, color: 'green', count: 1, if: sealed },
  ],
  'จักรพรรดิเทพไร้มายา เซมเรียส': [
    SEAL_ATTACK,
    onAttack(ALL3, [{ do: 'voidCore', to: 'self', count: 1 }], sealed),
    { kind: 'staticBp', scope: { self: true }, levels: L23, amount: 10000, if: sealed },
  ],
  'ฤดูใบไม้ร่วง ไปชมใบไม้แดง': [
    { kind: 'bpDestroyBoost', levels: ALL2, amount: 3000, from: { types: SPIRIT, color: 'red' }, if: season(901, 1130) },
    { kind: 'drawStep', levels: L2, extraDraw: [{ amount: 1 }], after: [{ do: 'discard', count: 1 }] },
  ],
  'ราชามังกรสีชาด อุโรโวเรียส-สการ์เล็ต': [
    SEAL_SUMMON,
    {
      kind: 'trigger',
      on: 'ownStepStart',
      levels: ALL3,
      ownTurnOnly: true,
      if: sealed,
      steps: [may('ทำลายสปิริต BP ไม่เกิน 5000 ของคู่แข่ง 1 ตัว', [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxBp: 5000 } }], oppHas({ types: SPIRIT, maxBp: 5000 }))],
    },
    { kind: 'oppLifeToVoid', levels: L23, if: { ownAttackStep: true }, by: EMPEROR_OR_CROWN },
  ],
  'สัตว์กระโดดลำดับที่สิบ เบลเจียน': [
    onAttack(ALL2, [
      { do: 'voidCore', to: 'reserve', count: 1 },
      when({ alliesMatchAtLeast: { filter: { ...EMPEROR_OR_CROWN, notSelf: true }, count: 1 } }, [{ do: 'voidCore', to: 'reserve', count: 1 }]),
    ]),
    onAttack(L2, [{ do: 'bounceOpponent', filter: { types: SPIRIT, state: 'exhausted' } }]),
  ],
  เอ็กซ์ซี้ดร้า: [
    { kind: 'summonSymbol', levels: ALL3, allies: { types: SPIRIT, anyOf: [{ family: 'มนุษย์มังกร' }, { family: BEAST_LORD }] }, filter: { types: ['ultimate'] }, color: 'red', count: 1 },
  ],
  'จักรพรรดิเทพจอมปลอม มิเคกามิ': [
    SEAL_SUMMON,
    onSummon(ALL3, [draw()]),
    {
      kind: 'trigger',
      on: 'destroyedByOpponent',
      levels: L23,
      if: sealed,
      steps: [
        may('อัญเชิญการ์ดสปิริตเผ่า [มังกรจักรพรรดิหยก]/[จักรพรรดิเทพ]/[สิบมงกุฎ] ในมือ 1 ใบโดยไม่จ่ายคอสต์', [
          { do: 'summonFromHandFree', filter: { types: ['spirit'], families: [JADE_DRAGON, EMPEROR, CROWN] } },
        ], { handHas: { types: ['spirit'], families: [JADE_DRAGON, EMPEROR, CROWN] } }),
      ],
    },
  ],
  'ราชันบุปผา ทันโปโปะ': [
    { kind: 'burst', on: 'afterOpponentAttack', soul: true, steps: [{ do: 'opponentBpZeroThisTurn' }, { do: 'summonThisFree' }] },
    [
      { kind: 'effectImmune', levels: L23, scope: 'self', if: { ownBurstSet: true } },
      { kind: 'burstProtect', levels: L23, always: true },
    ],
  ],
  'จอมมารสวรรค์ ก็อด-เซคส์ -รูปแบบโรโลโนะ-': [
    [
      { kind: 'cannotAttack', levels: ALL2, cannotNegate: true },
      { kind: 'noBraving', levels: ALL2, selfOnly: true },
    ],
    onSummon(ALL2, [
      { do: 'destroyAllBoth', filter: { types: ['spirit', 'brave', 'nexus'], notSelf: true }, ownOnly: true },
      when({ ownGemColorsAtLeast: 6 }, [{ do: 'summonFromTrashFree', filter: { types: ['spirit'], family: 'จอมมารสวรรค์' }, max: 99 }]),
    ]),
  ],
  '[สาวดาบศักดิ์สิทธิ์] จาโคมินา-คิท': [
    onSummon(ALL2, [
      when(
        { paidWithSoul: true },
        [{ do: 'bounceOpponent', filter: { types: SPIRIT } }],
        [
          may(
            'เปิดการ์ดบนสุดเด็ค 4 ใบ: สปิริตทีม แอปโซลูท/เซเคร็ดซอร์ดส 1 ใบขึ้นมือ ที่เหลือทิ้ง',
            [{ do: 'revealPickRestTrash', count: 4, filter: { types: ['spirit'], teamsAny: ['แอปโซลูท', 'เซเคร็ดซอร์ดส'] } }],
            { deckAtLeast: 1 },
          ),
        ],
      ),
    ]),
  ],
  'สมิงจักรกลลำดับที่สิบ สเลด-บลิทเซน': [
    { kind: 'trigger', on: ['summon', 'block'], levels: ALL2, steps: [{ do: 'voidCore', to: 'self', count: 1 }] },
    { kind: 'trigger', on: 'endStep', levels: L2, steps: [{ do: 'refreshAllAllies', filter: { types: SPIRIT, family: 'สมิงจักรกล' } }] },
  ],
  'ฤดูหนาว ไปแข่งสกีบนภูเขาหิมะ': [
    { kind: 'trigger', on: 'endStep', levels: ALL2, if: season(1201, 229), steps: [{ do: 'refreshAllAllies', filter: { types: SPIRIT, color: 'white' } }] },
    {
      kind: 'trigger',
      on: 'oppHandIncreased',
      levels: L2,
      subject: { sourceTypes: ['spirit', 'brave', 'ultimate'] },
      steps: [may('จั่วการ์ดเท่าจำนวนที่มือคู่แข่งเพิ่มขึ้น', [{ do: 'draw', count: 1, per: { handIncrease: true } }])],
    },
  ],
  'สัตว์ดวงดาวลำดับที่สาม สตาร์-แคมเบล': [
    { kind: 'lifeLossOutsideGuard', levels: [] },
    {
      kind: 'accel',
      timing: 'flash',
      cost: 4,
      reduction: { yellow: 2 },
      steps: [
        { do: 'returnFromTrash', count: 3, filter: { types: ['spirit'], families: [FRUIT, 'สัตว์มายา'], excludeNames: ['สัตว์ดวงดาวลำดับที่สาม สตาร์-แคมเบล'] } },
      ],
    },
  ],
  'ดยุคแห่งเพลิงนรก บรัม-ซันด์-นัวร์': [
    onAttack([3, 4, 5], [
      may(
        'Soul Drive: นำโซลคอร์ออกจากเกม เพื่อส่งคอร์ของสปิริต/เน็กซัสทั้งหมดของคู่แข่ง ใบละ 2 เม็ดลงแทรช',
        [{ do: 'soulToVoid' }, { do: 'coresOffEveryOpponent', filter: { types: SPIRIT }, nexus: true, count: 2, to: 'trash' }, { do: 'opponentTrashCoreLock' }],
        { soulOnSelf: true },
      ),
    ]),
    onAttack([4, 5], [{ do: 'removeOpponentCores', count: 1, untilOne: true, to: 'trash', filter: { types: SPIRIT } }]),
  ],
  'มังกรไอน้ำ สตีมดราก้อน': [
    {
      kind: 'trigger',
      zone: 'hand',
      on: 'allySummoned',
      subject: { types: SPIRIT, families: [EMPEROR, CROWN] },
      noStack: true,
      levels: [],
      steps: [may('อัญเชิญการ์ดนี้จากในมือไม่จ่ายคอสต์', [{ do: 'summonCardFree', which: 'self' }])],
    },
    onSummon(ALL2, [draw()]),
  ],
  'พิธีจบการศึกษาแห่งน้ำตา': [
    onSummon(
      ALL2,
      [may('นำสปิริตคอสต์ตั้งแต่ 7 ของคู่แข่ง 1 ตัวกลับขึ้นมือ: เราจั่วการ์ด 1 ใบ', [{ do: 'bounceOpponent', filter: { types: SPIRIT, minCost: 7 } }, draw()], oppHas({ types: SPIRIT, minCost: 7 }))],
      season(201, 331),
    ),
    {
      kind: 'trigger',
      on: 'startStep',
      levels: L2,
      steps: [{ do: 'summonFromTrashFree', filter: { types: ['spirit'], maxCost: 2 } }],
    },
  ],
  'สัตว์ดีเดือดลำดับที่หก บลูเบรอส': [
    onSummon(ALL2, [
      { do: 'destroyChosenOpponent', filter: { types: SPIRIT, cost: 1 } },
      { do: 'destroyChosenOpponent', filter: { types: SPIRIT, cost: 2 } },
      { do: 'destroyChosenOpponent', filter: { types: SPIRIT, cost: 3 } },
      when(sealed, [{ do: 'mill', count: 2, per: { destroyedByThis: true } }]),
    ]),
  ],
  '[บุปผาวารีในฝัน] ซาวาเอล': [
    { kind: 'friendAlsoCost', levels: [], cost: 3 },
    onSummon(ALL3, [
      may('นำการ์ดเมจิคในแทรช 1 ใบกลับขึ้นมือ: ฟื้นสภาพสปิริตนี้', [{ do: 'returnFromTrash', filter: { types: ['magic'] } }, { do: 'refreshSelf' }], { trashHas: { types: ['magic'] } }),
    ]),
  ],
  บูบูแมน: [
    // ทางการจำกัด 20 ใบ (Q18003)
    { kind: 'unlimitedCopies', max: 20 },
    onSummon(ALL3, [
      may(
        'Mealtiply: เปิดการ์ดจากบนสุดเด็ค 2 ใบ (อัญเชิญสปิริตเผ่า [แปรรูป] คอสต์ 3 1 ใบ)',
        [{ do: 'revealSummon', count: 2, filter: { types: ['spirit'], family: FRUIT, costs: [3] }, max: 1, rest: 'trash', mealtiply: true }],
        { deckAtLeast: 1 },
      ),
    ]),
  ],
  'การผจญภัยครั้งใหญ่ของสองผู้กล้า!': [
    {
      kind: 'magic',
      timing: 'main',
      steps: [
        {
          do: 'summonFromHandFree',
          filter: { types: ['spirit'], nameIncludes: ['สิบสองจักรพรรดิเทพ'] },
          then: [
            when({ chosenIs: { nameIncludes: ['เอ็กซ์ซี้ด'] } }, [
              // ต้องเป็น "สิบสองจักรพรรดิเทพ…เกล-ฟีนิกซ์" (十二神皇ゲイル・フェニックス): เกล-ฟีนิกซ์-พีค็อก / -อิกนา (SJ16) ไม่ใช่
              { do: 'summonFromHandFree', filter: { types: ['spirit'], nameIncludes: ['สิบสองจักรพรรดิเทพ'], anyOf: [{ nameIncludes: ['เกล-ฟีนิกซ์'] }] } },
            ]),
          ],
        },
      ],
    },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 3000, filter: { types: SPIRIT } }] },
  ],
  // ---------- PX16 ----------
  'จักรพรรดิเทพโบราณแห่งเสือดาว ไบรกัน': [
    ANCIENT_BURST,
    onSummon(ALL3, [
      may('ทำลายสปิริตของคู่แข่งที่ไม่มี (โซลคอร์) วางอยู่ 1 ตัว', [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, noSoul: true } }], oppHas({ types: SPIRIT, noSoul: true })),
    ]),
    onAttack(L23, [draw(), when(sealed, [when(once('briegan'), [{ do: 'markOnce', key: 'briegan' }, { do: 'refreshSelf' }])])]),
  ],
  'จักรพรรดิเทพโบราณแห่งวาฬ เอลดาเรโอ': [
    ANCIENT_BURST,
    onSummon(ALL3, [
      { do: 'removeOpponentCores', count: 1, perPick: 3, oneTarget: true, filter: { types: SPIRIT } },
      when({ depletedByThis: { types: SPIRIT } }, [draw(3)]),
    ]),
    onAttack(L23, [
      may('เลือกโจมตีไปที่สปิริตของคู่แข่งที่มีคอร์ตั้งแต่ 3 เม็ด 1 ตัว', [{ do: 'chooseBlockers', direct: true, filter: { types: SPIRIT, minCores: 3 } }], oppHas({ types: SPIRIT, minCores: 3 })),
      when(sealed, [{ do: 'buffSelf', amount: 10000, untilBattleEnd: true }]),
    ]),
  ],
  'จักรพรรดิเทพโบราณแห่งวิหคเทพ การ์ดาร่า': [
    ANCIENT_BURST,
    onSummon(ALL3, [
      may('นำคอร์จากวอยด์ 3 เม็ดวางบนสปิริตเผ่า [จักรพรรดิเทพ]/[สิบมงกุฎ] ของเรา', [{ do: 'voidCore', to: 'ally', count: 3, spread: true, filter: EMPEROR_OR_CROWN }]),
    ]),
    onAttack(
      L3,
      [
        {
          do: 'atBattleEnd',
          steps: [
            when(both(once('gardarra'), { selfOnField: true }), [
              may('ส่งคอร์จากไลฟ์ของคู่แข่ง 1 เม็ดไปรีเสิร์ฟ: ฟื้นสภาพสปิริตนี้ (เทิร์นละ 1 ครั้ง)', [
                { do: 'markOnce', key: 'gardarra' },
                { do: 'opponentLifeToReserve', count: 1 },
                { do: 'refreshSelf' },
              ]),
            ]),
          ],
        },
      ],
      sealed,
    ),
  ],
  'จักรพรรดิเทพโบราณแห่งแพะภูเขา มาร์คอล': [
    ANCIENT_BURST,
    onSummon(ALL3, [{ do: 'bounceOpponent', filter: { types: SPIRIT }, per: { allies: EMPEROR_OR_CROWN } }]),
    { kind: 'blockWhileExhausted', levels: L23, allies: EMPEROR_OR_CROWN, if: both(sealed, { oppTurn: true }, { attackStep: true }) },
  ],
  'จักรพรรดิเทพโบราณแห่งเพียงพอน ทสึอิตาจิ': [
    ANCIENT_BURST,
    onSummon(ALL3, [
      {
        do: 'chooseOne',
        if: { trashCoreAtLeast: 1 },
        options: [
          { label: 'นำคอร์ในแทรช 3 เม็ดไปวางที่ไลฟ์', if: { trashCoreAtLeast: 3 }, steps: [{ do: 'trashCoreToLife', count: 3 }] },
          { label: 'นำคอร์ในแทรช 2 เม็ดไปวางที่ไลฟ์', if: { trashCoreAtLeast: 2 }, steps: [{ do: 'trashCoreToLife', count: 2 }] },
          { label: 'นำคอร์ในแทรช 1 เม็ดไปวางที่ไลฟ์', steps: [{ do: 'trashCoreToLife', count: 1 }] },
          NO,
        ],
      },
    ]),
    { kind: 'trigger', on: 'allyAccelResolved', levels: L23, attackStepOnly: true, if: sealed, steps: [{ do: 'refreshChosenAlly', filter: EMPEROR_OR_CROWN }] },
  ],
  'จักรพรรดิเทพโบราณแห่งควายป่า เอนเชียนต์-บัฟฟา': [
    ANCIENT_BURST,
    onSummon(ALL3, [{ do: 'destroyChosenOpponent', filter: { types: SPIRITISH, minCost: 7 } }]),
    { kind: 'trigger', on: 'allyBlocked', subject: { family: 'ครามดีเดือด', types: SPIRIT }, levels: L23, ownTurnOnly: true, attackStepOnly: true, if: sealed, steps: [{ do: 'mill', count: 5 }] },
  ],
  // ---------- SJ16 (Saikyo Jump) ----------
  'อาชาเทพสีแดงเพลิง เอ็กซ์ซี้ด-เรด': [
    SEAL_ATTACK,
    // ผลตอนจบการต่อสู้ผูกกับการเลือกระบุ (ไม่เลือก = ไม่ได้ใช้เอฟเฟกต์นี้ Q18708) · ผู้ป้องกันหายไปก่อนจบก็ยังเกิด (Q18707)
    // ผู้โจมตีออกจากสนามก่อนจบ = ไม่เกิด (เทียบจาก Run The Distance ของ SD33)
    onAttack(
      ALL3,
      [designate(SPIRITISH, [{ do: 'atBattleEnd', steps: [when(both({ battleBlocker: {} }, { attackerOnField: true }), [{ do: 'opponentLifeToReserve', count: 1 }, draw()])] }])],
      sealed,
    ),
    onAttack(L23, [{ do: 'buffSelf', amount: 10000, untilBattleEnd: true }]),
  ],
  'เกล-ฟีนิกซ์-พีค็อก': [
    onSummon(ALL2, [{ do: 'voidCore', to: 'ally', count: 2, spread: true, filter: { types: SPIRIT } }]),
    SEAL_ATTACK,
    onAttack(ALL2, [{ do: 'atBattleEnd', steps: [when(both(once('sj16-peacock'), { selfOnField: true }, { selfExhausted: true }), [{ do: 'markOnce', key: 'sj16-peacock' }, { do: 'refreshSelf' }])] }], sealed),
    onAttack(L2, [{ do: 'battleNoBurst' }]),
  ],
  เทพมารสัตว์วิหค: [
    IMAGINE,
    // [รวมร่างขวา] คอร์บนผู้รวมร่าง 1 เม็ด = ทำลาย 1 ตัว
    { kind: 'trigger', on: 'attack', levels: [], steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxBp: 5000 }, per: { selfCores: true } }] },
    // [รวมร่างซ้าย] ไม่มีตัวให้เสื่อมสภาพก็ยังได้คอร์ (Q21829)
    {
      kind: 'trigger',
      on: 'attack',
      levels: [],
      steps: [
        { do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT, hasBraves: true } },
        { do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } },
      ],
    },
  ],
  เกลโรดวินด์: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }, when(sealed, [{ do: 'bounceOpponent', filter: { types: SPIRIT, state: 'exhausted' } }])],
    },
  ],
  'ลิงจ่าฝูงสุดแกร่ง อาราชิ': [
    onAttack(ALL3, [{ do: 'buffSelf', amount: 10000, untilBattleEnd: true }]),
    // แพ้การเทียบ BP ก็ไม่ถูกทำลาย (Q18711)
    { kind: 'indestructible', levels: L23 },
    onAttack(L3, [may('ทำลายสปิริต BP ไม่เกิน 20000 ของคู่แข่ง 1 ตัว', [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxBp: 20000 } }], oppHas({ types: SPIRIT, maxBp: 20000 }))], sealed),
  ],
  'กัปปะ คาวาอิทาโร่': [
    onAttack(ALL3, [
      when(once('sj16-kappa'), [
        may(
          'ย้าย (โซลคอร์) บนสปิริตของเราไปวางบนสปิริตตัวอื่นของเรา',
          [{ do: 'moveAllySoul', then: [{ do: 'markOnce', key: 'sj16-kappa' }, { do: 'refreshChosenAlly', filter: { types: SPIRIT, soul: true } }] }],
          both({ allyHas: { types: SPIRIT, soul: true } }, { alliesAtLeast: 2 }),
        ),
      ]),
    ]),
  ],
  'วิหคสีชาด เกล-ฟีนิกซ์-อิกนา': [
    SEAL_ATTACK,
    onAttack(
      ALL2,
      [when(both(once('sj16-igna'), { allyHas: { ...EMPEROR_OR_CROWN, state: 'exhausted' } }), [{ do: 'markOnce', key: 'sj16-igna' }, { do: 'refreshChosenAlly', filter: EMPEROR_OR_CROWN }])],
      sealed,
    ),
    { kind: 'trigger', on: 'allyAttack', subject: { types: SPIRIT, families: [EMPEROR, CROWN] }, levels: L2, ownTurnOnly: true, attackStepOnly: true, steps: [draw()] },
  ],
  'อัศวินแดง ชิกเก้นไนท์': [alsoColor(ALL3, 'green'), cheaper(ALL3, 'วิหคสีชาด เกล-ฟีนิกซ์-อิกนา')],
  'อาชาเทพสีมรกต เอ็กซ์ซี้ด-กรีน': [
    SEAL_ATTACK,
    { kind: 'trigger', on: 'allyAttack', subject: { types: SPIRIT, families: [EMPEROR, CROWN] }, levels: ALL3, if: sealed, steps: [{ do: 'battleNoBurst' }] },
    onAttack(L23, [{ do: 'refreshOnBattleWin' }]),
  ],
  'นักรบสมิงเขียว โคเลออน': [alsoColor(ALL2, 'red'), cheaper(ALL2, 'อาชาเทพสีมรกต เอ็กซ์ซี้ด-กรีน')],
  เทพมารทั้งปวง: [
    IMAGINE,
    {
      kind: 'trigger',
      on: 'attack',
      levels: [],
      steps: [may('ทิ้งการ์ดใบบนสุดเด็คคู่แข่ง 1 ใบ', [{ do: 'mill', count: 1 }, when({ milledByThisMatch: { types: ['spirit'] } }, [{ do: 'battleUnblockable' }])])],
    },
    {
      kind: 'trigger',
      on: 'attack',
      levels: [],
      steps: [
        may(
          'นำสปิริต BP ไม่เกิน 5000 ของคู่แข่ง 1 ตัวกลับไปไว้บนสุดเด็ค: เราจั่วการ์ด 1 ใบ',
          [{ do: 'bounceOpponent', to: 'deckTop', filter: { types: SPIRIT, maxBp: 5000 } }, { do: 'ifBounced', steps: [draw()] }],
          both(oppHas({ types: SPIRIT, maxBp: 5000 }), { deckAtLeast: 1 }),
        ),
      ],
    },
  ],
  เทพมารสองเศียร: [
    IMAGINE,
    // [รวมร่างขวา] Assault: 1
    {
      kind: 'trigger',
      on: 'attack',
      levels: [],
      steps: [
        may(
          '[Assault: 1] เสื่อมสภาพเน็กซัสเรา 1 ใบ: ฟื้นสภาพสปิริตนี้',
          [{ do: 'markOnce', key: 'assault' }, { do: 'exhaustOwn', filter: { types: ['nexus'], state: 'refresh' } }, { do: 'refreshSelf' }, { do: 'assaultFired' }],
          both({ usedFewerThan: { key: 'assault', max: 1 } }, { selfExhausted: true }, { allyHas: { types: ['nexus'], state: 'refresh' } }),
        ),
      ],
    },
    {
      kind: 'trigger',
      on: 'attack',
      levels: [],
      steps: [
        may(
          'นำคอร์บนสปิริตของคู่แข่ง 1 เม็ดไปที่รีเสิร์ฟคู่แข่ง: วางการ์ดเน็กซัสในแทรชเรา 1 ใบโดยไม่จ่ายคอสต์',
          [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT } }, { do: 'ifCoresRemoved', steps: [{ do: 'summonFreeHandOrTrash', filter: NEXUS, max: 1, zones: ['trash'] }] }],
          both(oppHas({ types: SPIRIT, minCores: 1 }), { trashHas: NEXUS }),
        ),
      ],
    },
  ],
  'อัลติเมท สไตรค์เวิร์ม-เลโอ': [
    {
      kind: 'trigger',
      on: ['attack', 'block'],
      levels: [3, 4, 5],
      steps: [
        { do: 'uTrigger', then: [{ do: 'ultimateSymbolsSetChosen', count: 2 }] },
        // หลัง U Trigger (ฮิตหรือไม่ก็ได้): ไลฟ์เราไม่เกิน 3 = XU Trigger
        when({ lifeAtMost: 3 }, [
          {
            do: 'uTrigger',
            then: [
              when(both(once('sj16-leo'), { allyHas: { types: ['ultimate'], state: 'exhausted' } }), [
                { do: 'markOnce', key: 'sj16-leo' },
                { do: 'refreshChosenAlly', filter: { types: ['ultimate'] } },
              ]),
            ],
          },
        ]),
      ],
    },
  ],
  'อัลติเมท ดราโกนิก-ทอรัส': [
    {
      kind: 'trigger',
      on: 'attack',
      levels: [3, 4, 5],
      steps: [
        {
          do: 'uTrigger',
          double: true,
          then: [
            { do: 'symbolThisTurn', color: 'red', count: 1, per: { uTriggerHits: true }, untilBattleEnd: true },
            // Double Hit: เลือกระบุสปิริต แล้วเทียบเจ็มกับสปิริตที่ป้องกัน "ทันทีตอนถูกป้องกัน" (Q19945) · ไม่เลือกระบุ = ไม่เทียบ (เทียบจาก Q18708)
            when({ uTriggerHitsAtLeast: 2 }, [designate(SPIRIT, [{ do: 'onBattleBlocked', steps: [when({ battleBlockedBy: { types: SPIRIT } }, [{ do: 'symbolCompareLife' }])] }])]),
          ],
        },
      ],
    },
  ],
  'อัลติเมท แคนเซิร์ด': [
    {
      kind: 'trigger',
      on: 'attack',
      levels: [3, 4],
      steps: [
        {
          do: 'uTrigger',
          then: [
            // สปิริต 1 + อัลติเมท 1 ป้องกันไม่ได้ (Q18721) · เราเลือกตัวที่จะสู้ (Q18722)
            { do: 'pairBlock' },
            // Critical Hit: การ์ดที่ฮิตเป็นการ์ดสปิริต
            when({ uTriggerCard: { types: ['spirit'] } }, [{ do: 'onBattleHitLife', steps: [{ do: 'opponentLifeToReserve', count: 2 }] }]),
          ],
        },
      ],
    },
  ],
  'จักรพรรดิม้าลำดับที่เก้า เอ็กเซชูเบิร์น': [
    // ถือว่าเป็น Lv4 (Q18817)
    onSummon([1, 2, 3, 4], [{ do: 'maxLevelThisTurn', target: 'self' }]),
    onAttack([1, 2, 3, 4], [designate(SPIRITISH)]),
    onAttack(
      [2, 3, 4],
      [
        may(
          'ทำลายสปิริต/อัลติเมทของคู่แข่งที่มี BP ไม่เกิน BP ของสปิริตนี้ 1 ตัว: ไลฟ์คู่แข่ง 1 เม็ดลงรีเสิร์ฟ',
          [
            { do: 'destroyChosenOpponent', filter: { types: SPIRITISH }, bpFrom: 'self' },
            { do: 'ifDestroyed', filter: { opponent: true }, steps: [{ do: 'opponentLifeToReserve', count: 1 }] },
          ],
          oppHas({ types: SPIRITISH }),
        ),
      ],
      sealed,
    ),
  ],
};

/**
 * สคริปต์เอฟเฟกต์ของชุด BSC05 ผูกกับการ์ดด้วยชื่อ (การ์ดจาก BSC28: ธีมดีว่า "ดีว่าอะคาเดมี่" + กลไกใหม่ Friend)
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i, null = ยังไม่รองรับใน engine
 * Friend (フレンド) = step `friend` (เปิดใบบนสุดเด็ค 1 ใบ · สปิริตเผ่า [ดีว่า] คอสต์ตรง = อัญเชิญไม่จ่ายคอสต์ในรูปแบบเสื่อมสภาพได้ · ที่เหลือทิ้ง)
 * "การ์ดนี้ที่ถูกเปิดโดย Friend…" = ability `friendOpened` · ทีม / เพลง / My Unit / On Stage = กลไกจาก BS07 / BSC04
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';
import type { Color } from '../src/schema';

type ScriptAbility = Exclude<CardScript[number], null | unknown[]>;
type FriendStep = Extract<Step, { do: 'friend' }>;

const DIVA = 'ดีว่า';
const STAGE = 'สเตจสไตล์';
const SCHOOL = 'สคูลสไตล์';
const PRIVATE = 'ไพรเวทแวร์';
const SH = 'ไชนี่ฮาร์ท';
const ABS = 'แอปโซลูท';
const PA = 'พริตตี้เอนิมอลส์';
const TG = 'ทไวไลท์โกธิค';
const SS = 'เซเคร็ดซอร์ดส';
const XMAS = 'คริสต์มาสปาร์ตี้';
/** บนฟิลด์เรามีสปิริต/อัลติเมทแค่การ์ดนี้กับ "เรย์-โอบะ" 1 ตัว */
const onlyWithRei: Condition = { all: [{ not: { alliesAtLeast: 3 } }, { alliesMatchAtLeast: { filter: { types: ['spirit', 'ultimate', 'brave'], nameIncludes: ['เรย์-โอบะ'], notSelf: true }, count: 1 } }] };
const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const SPIRITISH: CardFilter['types'] = ['spirit', 'ultimate', 'brave'];
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const L23 = [2, 3];
const NO = { label: 'ไม่ใช้', steps: [] as Step[] };
const draw1: Step = { do: 'draw', count: 1 };
const ownAttackStep: Condition = { ownAttackStep: true };
const SONG: CardFilter = { types: ['magic'], magicType: 'เพลง' };

const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', ...(cond ? { if: cond } : {}), options: [{ label, steps }, NO] });
const when = (cond: Condition, steps: Step[], elseSteps?: Step[]): Step => ({ do: 'when', if: cond, steps, ...(elseSteps ? { else: elseSteps } : {}) });
/** "หลังจากนั้น, สามารถนำการ์ดเมจิคนี้ไปวางบนฟิลด์เราได้" (เพลง) */
const song: Step = {
  do: 'chooseOne',
  options: [
    { label: 'วางการ์ดเมจิคนี้บนฟิลด์ (เพลง)', steps: [{ do: 'placeThisSong' }] },
    { label: 'ไม่วาง (ลงแทรช)', steps: [] },
  ],
};
const accel = (timing: 'main' | 'flash', cost: number, reduction: Partial<Record<Color, number>>, steps: Step[]) => ({ kind: 'accel' as const, timing, cost, reduction, steps });
/** "ในเทิร์นนี้, สปิริตของคู่แข่ง N ตัว BP-X. ทำลายสปิริตที่กลายเป็น BP0 โดยเอฟเฟกต์นี้" */
const bpDown = (amount: number, destroy = true): Step => ({ do: 'debuffChosenOpponent', amount, filter: { types: SPIRIT }, ...(destroy ? { destroyAtZero: true } : {}) });
/** "เมื่อถูกอัญเชิญโดย On Stage / Friend" */
const byStageOrFriend = (steps: Step[]): Step => when({ summonedByOnStage: true }, steps, [when({ summonedByFriend: true }, steps)]);

/** step Friend: costs = รายการคอสต์ / { max } = ไม่เกิน / { min } = ตั้งแต่ */
const friendStep = (costs: number[] | { max: number } | { min: number }, extra: Partial<FriendStep> = {}): FriendStep => ({
  do: 'friend',
  ...(Array.isArray(costs) ? { costs } : 'max' in costs ? { maxCost: costs.max } : { minCost: costs.min }),
  ...extra,
});
const costLabel = (costs: number[] | { max: number } | { min: number }): string =>
  Array.isArray(costs) ? costs.join('/') : 'max' in costs ? `ไม่เกิน ${costs.max}` : `ตั้งแต่ ${costs.min}`;
/**
 * Friend : คอสต์ … เมื่อสปิริตนี้โจมตี (on: 'both' = โจมตี/ป้องกัน, 'block' = ป้องกัน)
 * again = "หลังจาก Friend ของสปิริตนี้ทำงาน, Friend เดียวกันทำงานอีก 1 ครั้งเท่านั้น" (เงื่อนไข) · step = ค่าเพิ่มของ step friend (then / refresh)
 */
const friend = (
  levels: number[],
  costs: number[] | { max: number } | { min: number },
  on: 'attack' | 'both' | 'block' = 'attack',
  opts: { step?: Partial<FriendStep>; again?: Condition } = {},
): ScriptAbility => {
  const st = friendStep(costs, opts.step);
  const label = `Friend (คอสต์ ${costLabel(costs)}): เปิดการ์ดใบบนสุดเด็ค`;
  return {
    kind: 'trigger',
    on: on === 'both' ? ['attack', 'block'] : on,
    levels,
    steps: [may(label, [st, ...(opts.again ? [when(opts.again, [may(`${label} อีกครั้ง`, [st], { deckAtLeast: 1 })])] : [])], { deckAtLeast: 1 })],
  };
};
/** "การ์ดนี้ที่ถูกเปิดโดย Friend ของ(สปิริตทีมเดียวกัน/เรา)…" */
const opened = (mode: Extract<ScriptAbility, { kind: 'friendOpened' }>['mode'], sameTeam = false, steps?: Step[]): ScriptAbility => ({
  kind: 'friendOpened',
  levels: [],
  mode,
  ...(sameTeam ? { sameTeam: true as const } : {}),
  ...(steps ? { steps } : {}),
});
/** My Unit N: ต้องมีสปิริตเผ่า [ดีว่า] ที่ฟื้นสภาพของเรา N ตัว (ไม่นับตัวนี้) */
const unit = (n: number): Condition => ({ alliesMatchAtLeast: { filter: { family: DIVA, state: 'refresh', notSelf: true }, count: n } });
/** My Unit : N เมื่อสปิริตนี้โจมตี */
const myUnit = (levels: number[], n: number, label: string, steps: Step[], cond?: Condition): ScriptAbility => ({
  kind: 'trigger',
  on: 'attack',
  levels,
  steps: [may(`My Unit ${n}: ${label}`, [{ do: 'myUnit', count: n }, ...steps], cond ? { all: [unit(n), cond] } : unit(n))],
});
/** แอทแท็คสเต็ปของเรา: เมื่อสปิริตของเราที่ตรงตัวกรองถูกอัญเชิญด้วยเอฟเฟกต์ */
const onEffectSummon = (levels: number[], subject: Record<string, unknown>, steps: Step[]): ScriptAbility => ({
  kind: 'trigger',
  on: 'allySummoned',
  // การ์ดบนสนามไม่ทำงานตอนตัวเองถูกอัญเชิญ (Q5238 · ผู้เล่นรายงาน 86.8.5: ริโอล-ทีดาถูก Friend เปิดแล้วทำงานกับตัวเอง)
  subject: { types: SPIRIT, byEffect: true, other: true, ...subject },
  levels,
  ownTurnOnly: true,
  attackStepOnly: true,
  steps,
});

export const BSC05_SCRIPTS: Record<string, CardScript> = {
  // ---------------------------------------------------------------- ไชนี่ฮาร์ท
  '[ชุดนักเรียน] เรย์-โอบะ': [
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [{ do: 'draw', count: 1, fromBottom: true }] },
    {
      kind: 'trigger',
      on: 'attack',
      levels: [3],
      steps: [may('อัญเชิญ "เรย์-โอบะ" [สเตจสไตล์] จากในมือไม่จ่ายคอสต์', [{ do: 'summonFromHandFree', filter: { types: ['spirit'], nameIncludes: ['เรย์-โอบะ'], family: STAGE } }], { handHas: { types: ['spirit'], nameIncludes: ['เรย์-โอบะ'], family: STAGE } })],
    },
  ],
  '[ชุดนักเรียน] กรีเฟีย-ดาร์ค': [
    { kind: 'trigger', on: 'summon', levels: ALL2, steps: [byStageOrFriend([{ do: 'bounceOpponent', filter: { types: SPIRIT } }, { do: 'draw', count: 2 }])] },
    friend([2], [2, 4, 8]),
  ],
  '[ชุดนักเรียน] ราบี้-ดาริน': [
    { kind: 'trigger', on: 'summon', levels: ALL2, steps: [byStageOrFriend([{ do: 'voidCore', to: 'ally', count: 2, filter: { types: SPIRIT, team: SH } }, { do: 'voidCore', to: 'ally', count: 2, filter: { types: SPIRIT, team: SH }, notChosen: true }])] },
    onEffectSummon([2], { family: DIVA, maxCost: 5 }, [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }]),
  ],
  '[ชุดนักเรียน] เอมะ-จีน': [
    { kind: 'trigger', on: 'summon', levels: ALL2, steps: [may('นำเน็กซัสของคู่แข่ง 1 ใบไปไว้ใต้สุดเด็ค แล้วสปิริตนี้ฟื้นสภาพ', [{ do: 'bounceOpponent', filter: { types: ['nexus'] }, to: 'deckBottom' }, { do: 'ifBounced', steps: [{ do: 'refreshSelf' }] }], { opponentHas: { types: ['nexus'] } })] },
    myUnit([2], 1, 'สปิริตนี้ BP+5000', [{ do: 'buffSelf', amount: 5000, untilBattleEnd: true }]),
  ],
  '[พี่สาวของทุกคน] เอมะ-จีน': [
    myUnit(ALL3, 2, 'ทิ้งเบิร์สของคู่แข่ง 1 ใบ', [{ do: 'discardOpponentBurst' }], { opponentHasBurst: true }),
    { kind: 'staticBp', levels: L23, scope: { self: true }, amount: 3000, perAllies: { types: SPIRIT, team: PA } }],
  '[ชุดนักเรียน] บันริ-โซระ': [
    // Lv2 แอทแท็คสเต็ปของเรา: การ์ดที่อัญเชิญด้วย Friend ของสปิริตนี้ อัญเชิญในรูปแบบฟื้นสภาพ (รวมไว้ที่ Friend)
    [friend([1], [5, 6, 7], 'both'), friend([2], [5, 6, 7], 'both', { step: { refreshIf: ownAttackStep } })],
    { kind: 'textOnly', levels: [2] },
  ],
  '[ชุดนักเรียน] เซนริ-ไทกะ': [
    // "เมื่ออัญเชิญสปิริตด้วย Friend ของสปิริตนี้ ทำลายสปิริต BP ไม่เกิน 7000 ของคู่แข่ง 1 ตัว" (รวมไว้ที่ Friend)
    friend(ALL3, [5, 7, 9], 'both', { step: { then: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxBp: 7000 } }] } }),
    { kind: 'textOnly', levels: ALL3 },
  ],
  '[ไฟร์ปริ๊นเซส] เซนริ-ไทกะ': [
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [bpDown(12000)] },
    // BP0 = ทำลาย และเทิร์นละ 1 ครั้งฟื้นสภาพสปิริตนี้ (ผู้เล่นรายงาน 86.8.5: เคยขาดส่วนฟื้นสภาพ)
    {
      kind: 'trigger',
      on: 'attack',
      levels: L23,
      steps: [
        {
          do: 'debuffChosenOpponent',
          amount: 7000,
          filter: { types: SPIRIT },
          destroyAtZero: true,
          zeroThen: [when({ usedFewerThan: { key: 'senriTaigaRefresh', max: 1 } }, [{ do: 'markOnce', key: 'senriTaigaRefresh' }, { do: 'refreshSelf' }])],
        },
      ],
    },
  ],
  '[ชุดนักเรียน] โฮคุโตะ-อพอลโลเนีย': [
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [may('อัญเชิญการ์ดเบรฟในมือ 1 ใบไม่จ่ายคอสต์', [{ do: 'summonFromHandFree', filter: { types: ['brave'] } }], { handHas: { types: ['brave'] } })] },
    friend(L23, [6, 7, 8], 'both'),
  ],
  '[เรดสตาร์] โฮคุโตะ-อพอลโลเนีย': [
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, family: SCHOOL } }] },
    { kind: 'trigger', on: 'attack', levels: L23, steps: [{ do: 'debuffChosenOpponent', amount: 5000, filter: { types: SPIRIT }, destroyAtZero: true, extraPerAllies: { filter: { types: SPIRIT, team: SH }, amount: 2000 } }] },
  ],

  // ---------------------------------------------------------------- แอปโซลูท
  '[ชุดนักเรียน] รีเซ่-โครมเวล': [
    { kind: 'replaceDestroy', levels: ALL3, subject: { self: true }, battle: true, battleOnly: true, auto: true, state: 'exhausted' },
    friend(L23, [3, 4, 5]),
  ],
  '[ชุดนักเรียน] แคนดี้-ซาร์ด': [friend(ALL2, [5, 7, 9], 'both'), { kind: 'trigger', on: 'attack', levels: [2], steps: [{ do: 'pairBlock' }] }],
  '[ชุดนักเรียน] ฟงนีน่า': [
    { kind: 'trigger', on: 'attack', levels: ALL2, steps: [{ do: 'draw', count: 1, fromBottom: true }] },
    {
      kind: 'trigger',
      on: 'attack',
      levels: [2],
      steps: [
        may('อัญเชิญสปิริต [ไพรเวทแวร์] คอสต์ไม่เกิน 4 จากในมือไม่จ่ายคอสต์ แล้วสปิริตนี้ฟื้นสภาพ (เทิร์นละ 1 ครั้ง)', [{ do: 'markOnce', key: 'bsc05-fongnina' }, { do: 'summonFromHandFree', filter: { types: ['spirit'], family: PRIVATE, maxCost: 4 }, then: [{ do: 'refreshSelf' }] }], {
          all: [{ onceFree: 'bsc05-fongnina' }, { handHas: { types: ['spirit'], family: PRIVATE, maxCost: 4 } }],
        }),
      ],
    },
  ],
  '[ชุดนักเรียน] เดริส-เพลทิโอ': [
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [{ do: 'refreshSelf' }, { do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT }, to: 'trash', per: { allies: { types: SPIRIT, team: ABS } } }] },
  ],
  '[ชุดนักเรียน] ฟรีดา-ไลฟา': [
    [
      { kind: 'effectImmune', levels: ALL2, scope: 'self', types: ['spirit'], oppTurnOnly: true },
      { kind: 'effectImmune', levels: ALL2, scope: { own: { types: SPIRIT, family: SCHOOL, state: 'exhausted' } }, types: ['spirit'], oppTurnOnly: true },
    ],
    friend([2], { min: 7 }, 'both'),
  ],
  '[เน็กซ์ดีว่า] ฟรีดา-ไลฟา': [
    { kind: 'burst', on: 'afterOpponentAttack', soul: true, steps: [{ do: 'summonThisFree', exhausted: true }, { do: 'bounceOpponent', filter: { types: SPIRIT, maxBp: 8000 } }] },
    opened('soulBurst', true),
  ],
  '[ชุดนักเรียน] เซ็กเซีย-เท็นมะ': [
    friend(ALL3, [7, 8, 9], 'both', { again: { all: [{ selfLevelAtLeast: 2 }, ownAttackStep] } }),
    { kind: 'textOnly', levels: L23 },
  ],
  '[ชุดนักเรียน] มาริโมะ-อีดิส': [
    friend(ALL2, [3, 5, 7], 'both'),
    {
      kind: 'trigger',
      on: ['attack', 'block'],
      levels: [2],
      steps: [may('สปิริตนี้ฟื้นสภาพ แล้วฟื้นสภาพสปิริต [สคูลสไตล์] ของเรา 1 ตัว (เทิร์นละ 1 ครั้ง)', [{ do: 'markOnce', key: 'bsc05-marimo' }, { do: 'refreshSelf' }, { do: 'refreshChosenAlly', filter: { types: SPIRIT, family: SCHOOL } }], { onceFree: 'bsc05-marimo' })],
    },
  ],
  '[ทูตเชียร์] มาริโมะ-อีดิส': [
    // ต่อดีว่า 1 ตัว วางคอร์ 1 เม็ด (สูงสุด 5 เม็ด · ผู้เล่นรายงาน 86.9.1: เดิมไม่มีเพดาน)
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [{ do: 'voidCore', to: 'self', count: 1, per: { allies: { types: SPIRIT, family: DIVA }, max: 5 } }] },
    { kind: 'effectImmune', levels: [3], scope: { ownNamed: ['มาริโมะ-อีดิส'] }, types: ['spirit'], sourceTeam: TG },
  ],
  '[ชุดนักเรียน] นานากะ-ชิโรนากะ': [
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [byStageOrFriend([{ do: 'bounceAllOpponent', filter: { types: SPIRIT, maxCost: 8 } }])] },
    { kind: 'extraSymbol', levels: [3], color: 'yellow', count: 1, perAllies: { types: SPIRIT, team: ABS }, perDiv: 2, if: { selfAttacking: true } },
  ],
  '[แกรนด์บลู] นานากะ-ชิโรนากะ': [
    { kind: 'burst', on: 'afterAllyDestroyedByOpponent', soul: true, subjectFilter: { family: DIVA }, steps: [{ do: 'summonThisFree', exhausted: true }, { do: 'bounceAllOpponent', filter: { types: SPIRIT, notTeam: ABS }, bothSides: true }] },
    opened('soulBurst', true),
  ],

  // ---------------------------------------------------------------- ทไวไลท์โกธิค
  '[ชุดนักเรียน] เน-รันเทล': [
    { kind: 'friendMagicRetry', levels: ALL3, from: { types: SPIRIT, team: TG }, if: { attackStep: true } },
    { kind: 'replaceDestroy', levels: L23, subject: { self: true }, battle: true, auto: true, state: 'same', if: { songsAtLeast: 1 } },
  ],
  '[ชุดนักเรียน] แจนนู-ดรานิเอส': [
    friend(ALL2, [4, 6, 8]),
    { kind: 'friendCostAs', levels: [2], cost: 4, filter: { nameIncludes: ['เรย์-โอบะ'] }, selfOnly: true, if: ownAttackStep },
  ],
  '[ชุดนักเรียน] แคธี่-เรม': [{ kind: 'extraSymbol', levels: [2], color: 'yellow', count: 1, allies: { types: SPIRIT, team: TG }, perSongs: true, noStack: true, if: ownAttackStep }],
  '[ชุดนักเรียน] เซน่า-ริวมิน': [
    { kind: 'trigger', on: 'summon', levels: ALL2, steps: [{ do: 'refreshSelf' }, { do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }] },
    { kind: 'trigger', on: 'attack', levels: [2], steps: [may('วางคอร์ 2 เม็ดจากแทรชบนสปิริตนี้ แล้วฟื้นสภาพสปิริตนี้', [{ do: 'trashCoresToSelf', max: 2 }, { do: 'refreshSelf' }], { all: [{ songsAtLeast: 3 }, { trashCoreAtLeast: 2 }] })] },
  ],
  '[ชุดนักเรียน] โซเนีย-เอ-วาสป์': [
    {
      kind: 'trigger',
      on: ['destroyedByOpponent', 'depletedByOpponent'],
      levels: ALL2,
      // สปิริตนี้เองก็เป็น "สปิริตทีม ทไวไลท์โกธิค ของเรา" (การ์ดที่รอยังเป็นเป้าของเอฟเฟกต์ที่เกี่ยวกับการออกจากสนาม: Q&A ทางการ Q31511) = วางบนตัวเองได้ (คอร์กลับรีเสิร์ฟ)
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'วางคอร์จากวอยด์ 1 เม็ดบนสปิริตนี้ แล้วนำสปิริตนี้กลับขึ้นมือ', steps: [{ do: 'voidCore', to: 'self', count: 1 }, { do: 'returnSelfToHand' }] },
            { label: 'วางคอร์จากวอยด์ 1 เม็ดบนสปิริตทีม ทไวไลท์โกธิค ตัวอื่นของเรา แล้วนำสปิริตนี้กลับขึ้นมือ', if: { alliesMatchAtLeast: { filter: { types: SPIRIT, team: TG }, count: 1 } }, steps: [{ do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT, team: TG } }, { do: 'returnSelfToHand' }] },
            { label: 'ไม่ใช้', steps: [] },
          ],
        },
      ],
    },
    friend([2], [2, 4, 6]),
  ],
  '[ดีว่าความเร็วเสียง] โซเนีย-เอ-วาสป์': [
    { kind: 'trigger', on: ['summon', 'attack'], levels: ALL3, steps: [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }] },
    { kind: 'activated', levels: [3], timing: 'attackFlash', label: 'นำเพลงบนฟิลด์ 1 ใบขึ้นมือ: สปิริตนี้ฟื้นสภาพ', if: { songsAtLeast: 1 }, steps: [{ do: 'songToHand', fieldOnly: true }, { do: 'refreshSelf' }] },
  ],
  '[ชุดนักเรียน] ลีอัส-อุโรวอร์น': [
    { kind: 'trigger', on: 'allyDestroyed', subject: { textIncludes: ['Friend'], orSelf: true }, levels: ALL2, steps: [{ do: 'runFriendOf', which: 'subject' }] },
    friend([2], [6, 7, 8], 'both'),
  ],
  '[ชุดนักเรียน] เซียร่า-มุลเซน': [
    { kind: 'trigger', on: 'summon', levels: ALL2, steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxCores: 3 } }] },
    { kind: 'trigger', on: 'allyAttack', subject: { team: TG }, levels: ALL2, ownTurnOnly: true, steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxCores: 1 } }] },
  ],
  '[ดีว่านักรบ] เซียร่า-มุลเซน': [opened('hand', true), accel('flash', 6, { yellow: 2 }, [{ do: 'bounceAllOpponent', filter: { types: SPIRIT, maxCores: 2 } }])],
  '[ชุดนักเรียน] ฟลาม-แซนดรีอา': [
    friend(ALL2, [4, 6, 8], 'both'),
    {
      kind: 'trigger',
      on: 'attack',
      levels: [2],
      steps: [may('ทำลายสปิริต BP ไม่เกิน 5000 ของคู่แข่ง 1 ตัว เพื่อให้ Friend ของสปิริตเรา 1 ตัวทำงาน', [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxBp: 5000 } }, { do: 'ifDestroyed', filter: { opponent: true }, steps: [{ do: 'runFriendOf', which: 'chosen' }] }], { opponentHas: { types: SPIRIT, maxBp: 5000 } })],
    },
  ],
  '[สี่แม่มดแห่งสถาบัน] ฟลาม-แซนดรีอา': [
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [{ do: 'bounceOpponent', filter: { types: SPIRIT }, to: 'deckBottom', count: 1, per: { songs: true } }, { do: 'ifBounced', steps: [{ do: 'opponentNoDrawNextTurn' }] }] },
  ],
  '[ชุดนักเรียน] ไดยะ-รูน': [opened('hand', true), accel('flash', 4, { yellow: 2 }, [{ do: 'returnFromTrash', filter: SONG }])],

  // ---------------------------------------------------------------- พริตตี้เอนิมอลส์
  '[ชุดนักเรียน] เซฟี่-แอริส': [
    friend(ALL3, [1, 3, 5]),
    { kind: 'friendCostAs', levels: L23, cost: 3, filter: { types: ['spirit'], team: PA }, if: ownAttackStep },
  ],
  '[ชุดนักเรียน] อัน': [friend(ALL3, [2, 3, 4, 5])],
  '[ชุดนักเรียน] โชโกะ': [friend(ALL2, [3, 5, 7])],
  '[ชุดนักเรียน] มู': [
    friend(ALL2, [3, 4, 5], 'both'),
    [onEffectSummon([2], { team: PA }, [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxBp: 5000 } }]), onEffectSummon([2], { team: ABS }, [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxBp: 5000 } }])],
  ],
  '[ชุดนักเรียน] ฟูกะ-ริน': [opened('hand'), friend(ALL3, [2, 3, 4])],
  '[น่ารักรินริน] ฟูกะ-ริน': [myUnit(ALL2, 1, 'นำการ์ดสปิริต [สเตจสไตล์] ในแทรช 1 ใบขึ้นมือ', [{ do: 'returnFromTrash', filter: { types: ['spirit'], family: STAGE } }], { trashHas: { types: ['spirit'], family: STAGE } })],
  '[ชุดนักเรียน] ลอเรีย-ชีปส์': [
    friend(ALL3, [3, 4, 5], 'block'),
    { kind: 'blockWhileExhausted', levels: ALL3, allies: { nameIncludes: ['ลอเรีย-ชีปส์'] }, if: { oppTurn: true } },
  ],
  '[ไชเกิร์ล] ลอเรีย-ชีปส์': [
    { kind: 'lifeLossSelfBottomGuard', levels: ALL3, if: { oppTurn: true } },
    { kind: 'trigger', on: 'attack', levels: L23, steps: [{ do: 'unblockableThisTurn', filter: { types: SPIRIT, family: STAGE }, count: 1 }] },
  ],
  '[ชุดนักเรียน] มิสตี้-ไรล์บิท': [friend(ALL2, [3, 4, 5, 6])],
  '[ชุดนักเรียน] ริโอล-ทีดา': [
    friend(ALL3, [3, 5, 7], 'both'),
    { kind: 'trigger', on: 'attack', levels: L23, steps: [{ do: 'buffAllies', amount: 3000, filter: { types: SPIRIT, family: SCHOOL } }] },
  ],
  '[บลิทซ์เกิร์ล] ริโอล-ทีดา': [
    opened('steps', true, [
      { do: 'opponentLifeToReserve', count: 1 },
      when({ alliesMatchAtLeast: { filter: { types: SPIRIT, nameIncludes: ['ริโอล-ทีดา'], family: SCHOOL }, count: 1 } }, [{ do: 'summonThisFree' }]),
    ]),
    onEffectSummon(L23, { team: SH }, [{ do: 'opponentLifeToReserve', count: 1 }]),
  ],

  // ---------------------------------------------------------------- ลีเจนด์ดอล / อื่น ๆ
  '[ชุดนักเรียน] ฟรอมาจ': [opened('summonExhausted'), { kind: 'bounceImmuneAllies', levels: ALL3, filter: { types: SPIRIT, family: SCHOOL } }],
  '[ชุดนักเรียน] เยลโล่-มาร์ลิน': [opened('hand'), accel('main', 3, { yellow: 2 }, [{ do: 'revealPickRestTrash', count: 3, filter: { types: ['spirit'], family: STAGE }, rest: 'top' }])],
  '[ชุดนักเรียน] ราเควลกระเป๋าเพนตัน': [
    {
      kind: 'trigger',
      on: 'attack',
      levels: ALL3,
      steps: [may('เปิดการ์ดใบบนสุดเด็ค: สปิริตที่มีคำว่า "เพนตัน" อัญเชิญไม่จ่ายคอสต์ (เสื่อมสภาพ) ได้', [{ do: 'revealSummon', count: 1, filter: { types: ['spirit'], nameIncludes: ['เพนตัน'] }, max: 1, rest: 'trash', exhausted: true }], { deckAtLeast: 1 })],
    },
  ],
  '[นักเรียนย้ายใหม่ปริศนา] ซาวาเอล': [friend(ALL2, { max: 3 }), { kind: 'friendKeepTop', levels: [2], if: ownAttackStep }],
  '[อัจฉริยะสีรุ้ง] คิริกะ': [
    { kind: 'burst', on: 'afterOpponentAttack', soul: true, steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT } }, { do: 'summonThisFree' }] },
    {
      kind: 'activated',
      levels: L23,
      timing: 'attackFlash',
      label: 'จ่ายคอสต์ 1: เอฟเฟกต์ตามจำนวนสปิริต [ดีว่า] ของเรา (เทิร์นละ 1 ครั้ง)',
      if: { all: [{ onceFree: 'bsc05-kirika' }, {alliesMatchAtLeast: {filter: {types: ['spirit','brave'],family: 'ดีว่า'},count: 2}}] },
      steps: [
        { do: 'markOnce', key: 'bsc05-kirika' },
        {
          do: 'payBurstTax',
          cost: 1,
          label: 'คิริกะ: จ่ายคอสต์ 1',
          then: [
            {
              do: 'chooseOne',
              options: [
                { label: 'นำเบรฟที่รวมร่างอยู่ของคู่แข่ง 1 ใบไปไว้ใต้สุดเด็ค', if: { opponentHas: { hasBraves: true } }, steps: [{ do: 'bounceOpponentBrave', to: 'deckBottom' }] },
                { label: 'นำสปิริต/เน็กซัสของคู่แข่ง 1 ใบไปไว้ใต้สุดเด็ค', if: { all: [{alliesMatchAtLeast: {filter: {types: ['spirit','brave'],family: 'ดีว่า'},count: 3}}, { opponentHas: { types: ['spirit', 'brave', 'nexus'] } }] }, steps: [{ do: 'bounceOpponent', filter: { types: ['spirit', 'brave', 'nexus'] }, to: 'deckBottom' }] },
                { label: 'นำอัลติเมทของคู่แข่ง 1 ตัวไปไว้ใต้สุดเด็ค', if: { all: [{alliesMatchAtLeast: {filter: {types: ['spirit','brave'],family: 'ดีว่า'},count: 4}}, { opponentHas: { types: ['ultimate'] } }] }, steps: [{ do: 'bounceOpponent', filter: { types: ['ultimate'] }, to: 'deckBottom' }] },
                { label: 'นำคอร์ 1 เม็ดจากไลฟ์ของคู่แข่งไปไว้ที่วอยด์', if: {alliesMatchAtLeast: {filter: {types: ['spirit','brave'],family: 'ดีว่า'},count: 6}}, steps: [{ do: 'opponentLifeToReserve', count: 1, to: 'void' }] },
              ],
            },
          ],
        },
      ],
    },
  ],
  มิซึโนะซังแห่งห้องน้ำ: [
    { kind: 'burst', on: 'afterAllyDestroyedByOpponent', soul: true, alsoDepleted: true, steps: [{ do: 'summonThisFree' }] },
    // Immortality: ดีว่า (แอทแท็คสเต็ปของผู้เล่นทุกคน) การ์ดนี้ในแทรช: เมื่อสปิริตเผ่า [ดีว่า] ของเราถูกทำลาย อัญเชิญได้ (จ่ายคอสต์)
    { kind: 'trigger', on: 'allyDestroyed', zone: 'trash', attackStepOnly: true, levels: [], subject: { family: DIVA }, steps: [{ do: 'summonFromTrash', filter: { names: ['มิซึโนะซังแห่งห้องน้ำ'] } }] },
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [{ do: 'bounceOpponent', filter: { types: SPIRIT } }] },
  ],
  '[ชุดนักเรียน] โนอา-เฟลอร์': [
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [byStageOrFriend([{ do: 'gainLifeFromVoid', count: 5, maxLife: 5 }])] },
    friend(L23, { max: 10 }),
  ],
  '[เจ้าหญิงเซ็นโงคุเพลิงร้อน] บันริ-โซระ': [
    { kind: 'burst', on: 'afterAllyDestroyedByOpponent', soul: true, subjectFilter: { family: DIVA }, steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'นำการ์ดสปิริต [สเตจสไตล์] ในแทรช 2 ใบขึ้นมือ', steps: [{ do: 'returnFromTrash', filter: { types: ['spirit'], family: STAGE }, count: 2 }] },
            { label: 'นำการ์ดสปิริต [สเตจสไตล์] ในแทรช 2 ใบไปไว้บนสุดเด็ค (เรียงลำดับได้)', steps: [{ do: 'trashToDeckTop', filter: { types: ['spirit'], family: STAGE }, count: 2 }] },
          ],
          if: { trashHas: { types: ['spirit'], family: STAGE } },
        },
        { do: 'summonThisFree' },
      ],
    },
    opened('soulBurst', true),
    { kind: 'trigger', on: 'attack', levels: L23, steps: [{ do: 'bounceOpponent', filter: { types: SPIRIT }, to: 'deckTop' }, { do: 'bounceOpponent', filter: { types: SPIRIT }, to: 'deckBottom' }] },
  ],
  '[เทพดีว่า] เซ็กเซีย-เท็นมะ': [
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [{ do: 'refreshSelf' }, { do: 'symbolThisTurn', color: 'yellow', count: 2 }] },
    { kind: 'effectImmune', levels: L23, scope: 'self', types: ['spirit'], if: ownAttackStep },
    // Diva's Rush : ตั้งแต่ 3 ทีม
    { kind: 'opponentNoBlock', levels: L23, filter: { types: SPIRIT }, if: { alliesDistinctTeamsAtLeast: 3 } },
  ],
  '[เจ้าหญิงรัตติกาลผู้เปราะบาง] ลีอัส-อุโรวอร์น': [
    // Curse Song เทิร์นของคู่แข่ง: ระหว่างมีเพลงบนฟิลด์เรา เมื่อเริ่มแต่ละสเต็ปของคู่แข่ง
    { kind: 'trigger', on: 'oppStepStart', levels: ALL3, if: { songsAtLeast: 1 }, steps: [{ do: 'bounceOpponent', filter: { types: SPIRIT, maxBpSelf: true }, to: 'deckBottom' }] },
    { kind: 'trigger', on: 'allyDestroyed', subject: { nameIncludes: ['ลีอัส-อุโรวอร์น'], byOpponent: true, orSelf: true }, levels: L23, attackStepOnly: true, steps: [{ do: 'opponentLifeToReserve', count: 1, to: 'void' }] },
  ],
  '[ฮ็อปสเต็ป] มิสตี้-ไรล์บิท': [
    { kind: 'quick', asCost: 3, if: { any: [{ alliesMatchAtLeast: { filter: { types: SPIRIT, teamsAny: [PA, SH] }, count: 3 } }] } },
    { kind: 'effectSummonRefreshed', levels: L23, if: ownAttackStep }],
  '[ชุดนักเรียน] ทริคสเตอร์': [
    opened('summonFree'),
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [{ do: 'refreshAllAllies' }] },
    {
      kind: 'trigger',
      on: 'attack',
      levels: [3],
      steps: [when({ onceFree: 'bsc05-trickstar' }, [{ do: 'markOnce', key: 'bsc05-trickstar' }, { do: 'returnFromTrash', filter: { color: 'yellow' } }])],
    },
  ],

  // ---------------------------------------------------------------- เบรฟ
  สมุดนักเรียนดีว่าอะคาเดมี่: [opened('hand'), { kind: 'trigger', on: 'attack', granted: true, levels: [], steps: [{ do: 'battleStaysOnDestroy' }] }],
  ชุดวอร์มดีว่าอะคาเดมี่: [opened('hand'), { kind: 'trigger', on: 'attack', granted: true, levels: [], steps: [{ do: 'bounceOpponent', filter: { types: ['nexus'] } }] }],
  กระเป๋านักเรียนดีว่าอะคาเดมี่: [
    {
      kind: 'trigger',
      on: 'attack',
      granted: true,
      levels: [],
      steps: [
        may('นำสปิริตคู่แข่งที่มี BP ไม่เกิน BP ของสปิริตนี้ 1 ตัวกลับขึ้นมือ', [{ do: 'bounceOpponent', filter: { types: SPIRIT, maxBpSelf: true } }], { opponentHas: { types: SPIRIT } }),
        when({ selfFamily: DIVA }, [may('นำการ์ดในมือคู่แข่ง 1 ใบกลับไปไว้บนสุดเด็ค', [{ do: 'handToDeckTop', count: 1, opponent: true }], { opponentHandAtLeast: 1 })]),
      ],
    },
  ],

  // ---------------------------------------------------------------- เน็กซัส
  ทัศนศึกษาแห่งความทรงจำ: [opened('nexusFree'), { kind: 'friendRestToHand', levels: ALL2, if: { attackStep: true } }, { kind: 'friendCostShift', levels: [2], if: { attackStep: true } }],
  ยินดีต้อนรับสู่งานโรงเรียน: [opened('nexusFree'), { kind: 'staticBp', levels: ALL2, if: { oppTurn: true }, scope: { own: { types: SPIRIT, family: SCHOOL } }, amount: 3000 },
    { kind: 'replaceDestroy', levels: [2], subject: { card: { types: SPIRIT, family: SCHOOL, state: 'exhausted' } }, toHand: true, afterDestroy: true, ask: true, battle: true },
  ],
  งานกีฬาสีสุดเดือด: [
    opened('nexusFree'),
    { kind: 'staticBp', levels: ALL2, if: { not: { oppTurn: true } }, scope: { own: { types: SPIRIT, family: SCHOOL } }, amount: 2000 },
    { kind: 'trigger', on: 'endStep', levels: [2], steps: [{ do: 'refreshAllAllies', filter: { types: SPIRIT, family: SCHOOL } }] },
  ],
  ดีว่าอะคาเดมี่: [
    { kind: 'trigger', on: 'endStep', levels: ALL2, steps: [may('เปิดการ์ดบนสุดเด็ค 3 ใบ แล้วเรียงกลับบนสุดเด็ค', [{ do: 'arrangeTop', count: 3 }], { deckAtLeast: 1 })] },
    {
      kind: 'trigger',
      on: 'allyAttack',
      subject: { textIncludes: ['Friend'] },
      levels: [2],
      ownTurnOnly: true,
      steps: [may('ระบุสปิริตของคู่แข่ง 1 ตัว แล้วโจมตีตัวนั้น', [{ do: 'chooseBlockers', filter: { types: SPIRIT }, direct: true }], { opponentHas: { types: SPIRIT } })],
    },
  ],

  // ---------------------------------------------------------------- เมจิค
  โรแมนติกไฟลท์: [
    { kind: 'magic', timing: 'flash', steps: [{ do: 'battleUnblockable' }, { do: 'battleLifeShield', opponent: true }, when({ paidWithSoul: true }, [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }]), song] },
  ],
  รีเฟรนแห่งวิญญาณ: [
    { kind: 'magic', timing: 'main', steps: [draw1, may('นำการ์ดในมือ 1 ใบกลับไปไว้บนสุดเด็ค', [{ do: 'handToDeckTop', count: 1 }], { handAtLeast: 1 }), song] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 3000, filter: { types: SPIRIT } }, song] },
  ],
  อีซี่แดนซ์: [
    {
      kind: 'burst',
      on: 'afterOpponentAttack',
      steps: [
        { do: 'battleLifeShield' },
        {
          do: 'chooseOne',
          options: [
            { label: 'วางการ์ดเมจิคนี้บนฟิลด์ (เพลง)', steps: [{ do: 'placeThisSong' }] },
            { label: 'จ่ายคอสต์ เพื่อให้เอฟเฟกต์แฟลชของการ์ดนี้ทำงาน', steps: [{ do: 'payToUseFlash' }] },
            { label: 'ไม่ทำ (ลงแทรช)', steps: [] },
          ],
        },
      ],
    },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, family: STAGE } }, song] }],
  เลิฟวินด์ส: [
    { kind: 'magic', timing: 'flash', steps: [when({ paidWithSoul: true }, [bpDown(7000)], [{ do: 'debuffAllOpponent', amount: 3000, filter: { types: SPIRIT }, destroyAtZero: true }]), song] },
  ],

  // ---------------------------------------------------------------- โปรโม LM16 [สาวดาบศักดิ์สิทธิ์] (ทีม เซเคร็ดซอร์ดส) / PB16 [คริสต์มาสปาร์ตี้]
  '[สาวดาบศักดิ์สิทธิ์] เรย์-โอบะ': [
    { kind: 'unblockableByCost', levels: ALL3, if: ownAttackStep, attacker: { types: SPIRIT, teamsAny: [SH, SS] }, blockerMaxBp: 10000 },
    { kind: 'trigger', on: 'attack', levels: L23, steps: [when({ alliesDistinctNamesAtLeast: { filter: { types: SPIRIT, team: SS }, count: 5 } }, [{ do: 'bounceOpponent', filter: { types: SPIRIT }, count: 5, to: 'deckBottom' }])] },
  ],
  '[สาวดาบศักดิ์สิทธิ์] กรีเฟีย-ดาร์ค': [
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [{ do: 'bounceOpponent', filter: { types: SPIRIT }, count: 1, per: { allies: { types: SPIRIT, team: SS } } }, { do: 'voidCore', to: 'self', count: 1, per: { bouncedByThis: true } }] },
    { kind: 'trigger', on: ['attack', 'block'], levels: L23, steps: [{ do: 'debuffAllOpponent', amount: 3000, filter: { types: SPIRIT } }] },
  ],
  '[สาวดาบศักดิ์สิทธิ์] เน-รันเทล': [
    { kind: 'trigger', zone: 'hand', on: 'allyDestroyed', subject: { card: { teamsAny: [TG, SS] }, byOpponent: true }, levels: [], steps: [may('อัญเชิญการ์ดนี้จากในมือไม่จ่ายคอสต์', [{ do: 'summonCardFree', which: 'self' }])] },
    { kind: 'trigger', on: 'attack', levels: [2], steps: [may('อัญเชิญสปิริตทีม ทไวไลท์โกธิค/เซเคร็ดซอร์ดส คอสต์ไม่เกิน 7 จากในมือไม่จ่ายคอสต์', [{ do: 'summonFromHandFree', filter: { types: ['spirit'], teamsAny: [TG, SS], maxCost: 7 } }], { handHas: { types: ['spirit'], teamsAny: [TG, SS], maxCost: 7 } })] },
  ],
  '[สาวดาบศักดิ์สิทธิ์] แจนนู-ดรานิเอส': [
    { kind: 'trigger', zone: 'hand', on: 'allySummoned', subject: { nameIncludes: ['เรย์-โอบะ'] }, levels: [], steps: [may('อัญเชิญการ์ดนี้จากในมือไม่จ่ายคอสต์', [{ do: 'summonCardFree', which: 'self' }])] },
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [when(onlyWithRei, [{ do: 'bounceAllOpponent', filter: { types: SPIRITISH } }])] },
  ],
  '[สาวดาบศักดิ์สิทธิ์] ไดยะ-รูน': [myUnit(ALL2, 1, 'จั่วการ์ดจากใต้สุดเด็ค 1 ใบ', [{ do: 'draw', count: 1, fromBottom: true }])],
  '[คริสต์มาสปาร์ตี้] เรย์-โอบะ': [
    {
      kind: 'trigger',
      on: 'summon',
      levels: ALL3,
      steps: [
        may('อัญเชิญการ์ดเบรฟในมือ 1 ใบไม่จ่ายคอสต์', [{ do: 'summonFromHandFree', filter: { types: ['brave'] } }], { handHas: { types: ['brave'] } }),
        may('อัญเชิญการ์ดสปิริต [สเตจสไตล์] ในมือ 1 ใบไม่จ่ายคอสต์', [{ do: 'summonFromHandFree', filter: { types: ['spirit'], family: STAGE } }], { handHas: { types: ['spirit'], family: STAGE } }),
      ],
    },
    { kind: 'unblockableByCost', levels: [3], if: ownAttackStep, attacker: { nameIncludes: [XMAS] }, bySpirits: true },
  ],
  '[คริสต์มาสปาร์ตี้] ฟงนีน่า': [
    { kind: 'trigger', on: 'summon', levels: ALL2, steps: [{ do: 'exhaustOpponent', count: 2, filter: { types: SPIRIT } }, when({ summonedBy: {} }, [{ do: 'voidCore', to: 'self', count: 2 }])] },
  ],
  '[คริสต์มาสปาร์ตี้] ไดอาน่า-เฟลอร์': [
    { kind: 'trigger', zone: 'hand', on: 'allySummoned', subject: { nameIncludes: ['โนอา-เฟลอร์'], byOnStage: true }, levels: [], steps: [may('อัญเชิญการ์ดนี้จากในมือไม่จ่ายคอสต์', [{ do: 'summonCardFree', which: 'self' }])] },
    {
      kind: 'trigger',
      on: 'attack',
      levels: L23,
      steps: [1, 2, 3, 4, 5].map((k) => when({ alliesMatchAtLeast: { filter: { types: SPIRIT, teamsAny: [TG, SH] }, count: k * 2 } }, [{ do: 'bounceOpponent', filter: { types: SPIRITISH } }])),
    },
  ],
  '[คริสต์มาสปาร์ตี้] แจนนู-ดรานิเอส': [
    { kind: 'symbolOverrideAllies', levels: ALL3, if: ownAttackStep, filter: { nameIncludes: [XMAS] }, color: 'yellow', count: 2 },
    { kind: 'symbolOverrideAllies', levels: L23, if: { all: [ownAttackStep, onlyWithRei] }, filter: { nameIncludes: ['เรย์-โอบะ'] }, color: 'yellow', count: 3 },
  ],
  '[คริสต์มาสปาร์ตี้] แบล็คสเตอร์': [
    { kind: 'trigger', on: 'attack', levels: ALL3, steps: [may('อัญเชิญการ์ดสปิริต "คริสต์มาสปาร์ตี้" จากในมือ/นอกมือไม่จ่ายคอสต์ แล้วจั่ว 1 ใบ', [{ do: 'summonFromHandFree', filter: { types: ['spirit'], nameIncludes: [XMAS], withShown: true }, then: [draw1] }], { handHas: { types: ['spirit'], nameIncludes: [XMAS], withShown: true } })] },
  ],
};

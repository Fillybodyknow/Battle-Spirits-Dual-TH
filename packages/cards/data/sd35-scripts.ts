/**
 * สคริปต์เอฟเฟกต์ของชุด SD35 (Starter Deck สิบสองจักรพรรดิเทพแห่งปีเถาะ มิสทรัล-บิท · ยุค 十二神皇 2016 · การ์ด "ชุด: SD35" ใน assets/files/cards/SD35/)
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i, null = ยังไม่รองรับใน engine
 *
 * Seal / ระหว่าง Seal = กติกา 16 (docs/rules/16-seal.md) · [Quick Seal] = Quick + "หลังจากนั้น สามารถนำโซลคอร์บนสปิริตนี้ไปวางไลฟ์" (`quick.then` · ตามการ์ดไทยทางการ: บนสปิริตนี้)
 * Leap (跳躍 · การ์ดไทยทางการ) = คีย์เวิร์ดของ trigger "เมื่อสปิริตนี้โจมตี/ป้องกัน" (ป้ายชื่อเท่านั้น)
 * อิมาจินเบรฟ = กติกา 17 (เหมือน SD34)
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';
import type { Color } from '../src/schema';

type ScriptAbility = Exclude<CardScript[number], null | unknown[]>;

/** สปิริต (Brave ที่อยู่เดี่ยวนับเป็นสปิริต) */
const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const SPIRITISH: CardFilter['types'] = ['spirit', 'ultimate', 'brave'];
const EMPEROR = 'จักรพรรดิเทพ';
const CROWN = 'สิบมงกุฎ';
const BEE = 'หมู่ภมร';
const CLAW = 'กรงเล็บวิหค';
/** สปิริตเผ่า [หมู่ภมร]/[กรงเล็บวิหค] */
const WILD: CardFilter = { types: SPIRIT, families: [BEE, CLAW] };
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const NO = { label: 'ไม่ใช้', steps: [] as Step[] };
const soulOnSelf: Condition = { soulOnSelf: true };
const sealed: Condition = { sealed: true };
const oppExhausted: CardFilter = { types: SPIRIT, state: 'exhausted' };

const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', ...(cond ? { if: cond } : {}), options: [{ label, steps }, NO] });
const onSummon = (levels: number[], steps: Step[]): ScriptAbility => ({ kind: 'trigger', on: 'summon', levels, steps });
const onAttack = (levels: number[], steps: Step[]): ScriptAbility => ({ kind: 'trigger', on: 'attack', levels, steps });
/** "สีและเจ็มของสปิริตนี้ถือว่าเป็นสี...ด้วย" */
const alsoColor = (levels: number[], color: Color): ScriptAbility[] => [
  { kind: 'colorAlso', levels, color },
  { kind: 'symbolAlsoColor', levels, color },
];
/** "เมื่อสปิริตนี้ถูกทำลายโดยคู่แข่ง: สามารถส่งคอร์ในรีเสิร์ฟ 1 เม็ดไปแทรช, เพื่อนำสปิริตนี้กลับขึ้นมือ" */
const backToHand = (levels: number[]): ScriptAbility => ({
  kind: 'trigger',
  on: 'destroyedByOpponent',
  levels,
  steps: [
    {
      do: 'chooseOne',
      options: [
        { label: 'ส่งคอร์ปกติในรีเสิร์ฟ 1 เม็ดไปที่แทรช: นำสปิริตนี้กลับขึ้นมือ', if: { reserveAtLeast: 1, normalOnly: true }, steps: [{ do: 'ownReserveToTrash', count: 1 }, { do: 'returnSelfToHand' }] },
        { label: 'ส่ง (โซลคอร์) ในรีเสิร์ฟไปที่แทรช: นำสปิริตนี้กลับขึ้นมือ', if: { soulInReserve: true }, steps: [{ do: 'ownReserveToTrash', count: 1, soul: true }, { do: 'returnSelfToHand' }] },
        NO,
      ],
    },
  ],
});

export const SD35_SCRIPTS: Record<string, CardScript> = {
  // SD35-C001
  เนซาโดวะ: [alsoColor(ALL2, 'white'), backToHand([2])],
  // SD35-C002
  อุซาโคโมริ: [
    { kind: 'quick' },
    {
      kind: 'activated',
      levels: [2],
      timing: 'attackFlash',
      label: 'ส่ง (โซลคอร์) ของสปิริตนี้ไปที่แทรช: นำสปิริตนี้กลับขึ้นมือ',
      if: soulOnSelf,
      steps: [{ do: 'soulToTrash' }, { do: 'returnSelfToHand' }],
    },
  ],
  // SD35-C003
  'สัตว์กระโดดลำดับที่สอง ดร็อปล็อป': [onSummon(ALL2, [{ do: 'voidCore', to: 'reserve', count: 1 }]), backToHand(ALL2)],
  // SD35-C004
  'สัตว์นักมวย โอ-กังการ์': [
    { kind: 'staticBp', levels: ALL3, if: soulOnSelf, scope: { own: WILD }, amount: 4000 },
    { kind: 'staticBp', levels: ALL3, if: sealed, scope: { own: WILD }, amount: 8000, noStack: true },
  ],
  // SD35-C005
  มุซาซาบี: [{ kind: 'quick' }, onSummon(ALL2, [{ do: 'buffSelf', amount: 3000 }])],
  // SD35-C006
  'สัตว์หอกลำดับที่หก ยาริอาราชิ': [
    alsoColor(ALL3, 'white'),
    { kind: 'trigger', on: 'endStep', levels: ALL3, ownTurnOnly: true, steps: [{ do: 'refreshSelf' }] },
    { kind: 'trigger', on: 'destroyedByOpponent', levels: [2, 3], steps: [{ do: 'bounceOpponent', filter: oppExhausted, to: 'deckBottom' }] },
  ],
  // SD35-C007
  'สัตว์กระโดดลำดับที่สี่ ร็อคเก็ต-เร็กกิส': [
    onSummon(ALL2, [{ do: 'opponentExhaustsOwn', count: 2, filter: { types: SPIRIT } }]),
    onAttack([2], [{ do: 'refreshSelf', if: { firstAttackOfTurn: true } }]),
  ],
  // SD35-M008 "สปิริต 2 ตัว หรืออัลติเมท 2 ตัว" = ป้องกันด้วย 2 ตัว (pairBlock · ต้องเป็นประเภทเดียวกับตัวแรก: blockersFor ใน rules.ts)
  'ราชาสัตว์กระโดดลำดับที่หก ไลโอ-บิท': [
    { kind: 'trigger', on: 'allyAttack', levels: ALL2, ownTurnOnly: true, subject: WILD, steps: [{ do: 'pairBlock', attacker: 'subject' }] },
    {
      kind: 'activated',
      levels: [2],
      timing: 'attackFlash',
      label: 'จ่าย 1 คอสต์: นำสปิริตเผ่า [หมู่ภมร]/[กรงเล็บวิหค] ของเรา 1 ตัวกลับขึ้นมือ',
      if: { allyHas: WILD },
      steps: [{ do: 'payBurstTax', cost: 1, label: 'จ่าย 1 คอสต์ เพื่อนำสปิริตเผ่า [หมู่ภมร]/[กรงเล็บวิหค] ของเรา 1 ตัวกลับขึ้นมือ', then: [{ do: 'returnOwnToHand', filter: WILD }] }],
    },
  ],
  // SD35-C009
  'สัตว์กระโดดยักษ์ เฟลมมิชเบส': [
    { kind: 'burst', on: 'afterLifeLost', steps: [{ do: 'summonThisFree' }] },
    onSummon(ALL2, [{ do: 'bounceOpponent', filter: oppExhausted, to: 'deckBottom', count: 3 }]),
    // "การโจมตีของสปิริตเผ่า...ทำให้ไลฟ์คู่แข่งลดลง" = oppLifeLost ที่ subject คือผู้โจมตี (ไลฟ์ลดเพราะเอฟเฟกต์ไม่นับ)
    { kind: 'trigger', on: 'oppLifeLost', levels: [2], ownTurnOnly: true, attackStepOnly: true, subject: WILD, steps: [{ do: 'opponentLifeToReserve', count: 1 }] },
  ],
  // SD35-C010 อิมาจินเบรฟ
  เทพมารกระต่าย: [
    { kind: 'cannotAttack', levels: [1] },
    // [รวมร่างขวา] ไม่บอกระยะเวลา = ในการต่อสู้นี้
    { kind: 'trigger', on: 'attack', levels: [], steps: [{ do: 'battleNoBurst' }] },
    // [รวมร่างซ้าย] "สามารถนำสปิริตที่เสื่อมสภาพกลับใต้สุดเด็ค เพื่อฟื้นสภาพสปิริตนี้ (เทิร์นละ 1 ครั้ง)"
    {
      kind: 'trigger',
      on: 'attack',
      levels: [],
      steps: [
        may(
          'นำสปิริตที่เสื่อมสภาพของคู่แข่ง 1 ตัวกลับไปไว้ใต้สุดเด็ค: สปิริตนี้ฟื้นสภาพ',
          [{ do: 'markOnce', key: 'sd35-usagi' }, { do: 'bounceOpponent', filter: oppExhausted, to: 'deckBottom' }, { do: 'ifBounced', steps: [{ do: 'refreshSelf' }] }],
          { all: [{ opponentHas: oppExhausted }, { usedFewerThan: { key: 'sd35-usagi', max: 1 } }] },
        ),
      ],
    },
  ],
  // SD35-C011
  'No.46 เกาะเดียร์ไชลด์': [
    { kind: 'summonExhausted', levels: ALL2, filter: { types: ['spirit'], notFamilies: [BEE, CLAW], maxCost: 5 } },
    { kind: 'coreStepDraw', levels: [2] },
  ],
  // SD35-C012
  จัมปิ้งไบนด์: [
    { kind: 'burst', soul: true, on: 'afterLifeLost', steps: [{ do: 'voidCore', to: 'reserve', count: 1 }, { do: 'payToUseFlash' }] },
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'เสื่อมสภาพสปิริตคู่แข่ง 1 ตัว', if: { opponentHas: { types: SPIRIT, state: 'refresh' } }, steps: [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }] },
            { label: 'เสื่อมสภาพสปิริตคอสต์ไม่เกิน 3 ของคู่แข่ง 3 ตัว', if: { opponentHas: { types: SPIRIT, state: 'refresh', maxCost: 3 } }, steps: [{ do: 'exhaustOpponent', count: 3, filter: { types: SPIRIT, maxCost: 3 } }] },
          ],
        },
      ],
    },
  ],
  // SD35-C013
  ไวลด์ไรด์: [
    { kind: 'trigger', on: 'endStep', zone: 'trash', levels: [], ownTurnOnly: true, oncePerTurnByName: true, steps: [{ do: 'selfFromTrashToHand' }] },
    {
      kind: 'magic',
      timing: 'flash',
      steps: [{ do: 'buffChosen', amount: 3000, ally: true, filter: { types: SPIRIT } }, { do: 'refreshOnWinChosenThisTurn' }],
    },
  ],
  // SD35-C014
  มิสทรัลฟินิช: [
    {
      kind: 'burst',
      soul: true,
      on: 'afterAllyDestroyedByOpponent',
      alsoDepleted: true,
      steps: [
        {
          do: 'revealSummon',
          count: 3,
          filter: { color: 'green', anyOf: [{ types: ['brave'] }, { types: ['spirit'], families: [EMPEROR, CROWN] }] },
          max: null,
          rest: 'top',
        },
        { do: 'payToUseFlash' },
      ],
    },
    {
      kind: 'magic',
      timing: 'flash',
      steps: [{ do: 'bounceOpponent', filter: { types: SPIRITISH, state: 'exhausted' } }, { do: 'ifBounced', steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT } }] }],
    },
  ],
  // SD35-R015
  เอเมอโรดแบริเออร์: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [{ do: 'exhaustOpponent', count: 2, filter: { types: SPIRIT } }, { do: 'when', if: { rush: { color: 'white', count: 1 } }, steps: [{ do: 'lifeShieldThisTurn', minCost: 4 }] }],
    },
  ],
  // SD35-X01
  'สิบสองจักรพรรดิเทพแห่งปีเถาะ มิสทรัล-บิท': [
    { kind: 'quick', then: [may('Seal: นำ (โซลคอร์) บนสปิริตนี้ไปวางที่ไลฟ์', [{ do: 'seal', from: 'self' }], soulOnSelf)] },
    {
      kind: 'trigger',
      on: ['attack', 'block'],
      levels: [2, 3],
      if: sealed,
      steps: [
        may(
          'Leap: นำสปิริตที่เสื่อมสภาพของคู่แข่ง 1 ตัวกลับขึ้นมือ แล้วส่งคอร์ไลฟ์คู่แข่ง 1 เม็ดไปรีเสิร์ฟ + วางคอร์จากวอยด์บนสปิริตเผ่า [จักรพรรดิเทพ]/[สิบมงกุฎ] ของเราทุกตัว',
          [
            { do: 'bounceOpponent', filter: oppExhausted },
            { do: 'ifBounced', steps: [{ do: 'opponentLifeToReserve', count: 1 }, { do: 'voidCore', to: 'allAllies', count: 1, filter: { types: SPIRIT, families: [EMPEROR, CROWN] } }] },
          ],
          { opponentHas: oppExhausted },
        ),
      ],
    },
  ],
};

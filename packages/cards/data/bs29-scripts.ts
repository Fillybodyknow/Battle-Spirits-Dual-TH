/**
 * สคริปต์เอฟเฟกต์ของชุด BS29 (การ์ดพิมพ์ BS38 · "ชุด: BS29")
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i
 *
 * Double Drive (ダブルドライブ) = เงื่อนไข `doubleDrive` (อิมาจินเบรฟนี้รวมร่างทั้งขวาและซ้ายกับสปิริตเผ่าที่ระบุ)
 * "หลังจบการต่อสู้ สปิริตนี้โจมตีต่อได้อีก 1 ครั้ง" = step `attackAgainSelf` (โจมตีได้แม้เสื่อมสภาพ · ต้องเป็นการโจมตีครั้งถัดไปทันที)
 * "การ์ดนี้ที่ถูกเปิดโดยเอฟเฟกต์ของ [ริโวล-ทีก้า] อัญเชิญไม่จ่ายคอสต์ได้" = ability `revealedFreeSummon` (Bombardment ถามอัญเชิญก่อนขึ้นมือ)
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';
type Color = 'red' | 'purple' | 'green' | 'white' | 'yellow' | 'blue';

/** สปิริต (Brave ที่อยู่เดี่ยวนับเป็นสปิริต) */
const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const SPIRITISH: CardFilter['types'] = ['spirit', 'ultimate', 'brave'];
const NEXUS: CardFilter = { types: ['nexus'] };
/** 神皇 */
const EMPEROR = 'จักรพรรดิเทพ';
/** 十冠 */
const CROWN = 'สิบมงกุฎ';
/** 光導 */
const GALAXY = 'ดาราจักร';
/** 星魂 */
const STAR_SOUL = 'วิญญาณดวงดาว';
/** 起導者 */
const GUIDE = 'ผู้ปลุกกระตุ้น';
/** 異魔神 */
const IMAGINE = 'อิมาจิน';
const RIVOL_TIGA = 'สิบสองจักรพรรดิเทพแห่งปีขาล ริโวล-ทีก้า';
// สปิริตเผ่า [ดาราจักร]/[วิญญาณดวงดาว] บนสนาม: รวมเบรฟในรูปแบบสปิริต (กติกา 04 · ผู้เล่นแจ้ง 86.8.11: ภูเขาไฟสวมมงกุฎ Seal ด้วยโซลคอร์บนฟีนิกซ์-แคนนอนไม่ได้)
const STARS: CardFilter = { types: SPIRIT, anyOf: [{ family: GALAXY }, { family: STAR_SOUL }] };
/** "การ์ดสปิริต" เผ่า [ดาราจักร]/[วิญญาณดวงดาว] ในมือ (การ์ดเบรฟไม่ใช่การ์ดสปิริต) */
const STARS_CARD: CardFilter = { ...STARS, types: ['spirit'] };
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const L2 = [2];
const L23 = [2, 3];
const L3 = [3];
const U345 = [3, 4, 5];
const U45 = [4, 5];
const NO = { label: 'ไม่ใช้', steps: [] as Step[] };
const sealed: Condition = { sealed: true };
const braved: Condition = { selfBraved: true };
const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', ...(cond ? { if: cond } : {}), options: [{ label, steps }, NO] });
const when = (cond: Condition, steps: Step[], otherwise?: Step[]): Step => ({ do: 'when', if: cond, steps, ...(otherwise ? { else: otherwise } : {}) });
const destroy = (filter: CardFilter, count?: number): Step => ({ do: 'destroyChosenOpponent', filter, ...(count ? { count } : {}) });
const draw = (count = 1): Step => ({ do: 'draw', count });
const life = (count = 1): Step => ({ do: 'opponentLifeToReserve', count });
const onAttack = (levels: number[], steps: Step[], cond?: Condition) => ({ kind: 'trigger' as const, on: 'attack' as const, levels, steps, ...(cond ? { if: cond } : {}) });
const onSummon = (levels: number[], steps: Step[]) => ({ kind: 'trigger' as const, on: 'summon' as const, levels, steps });
/** "สีและเจ็มของ...นี้ถือว่าเป็นสี ... ด้วย" */
const alsoColor = (levels: number[], color: Color) => [
  { kind: 'colorAlso' as const, levels, color },
  { kind: 'symbolAlsoColor' as const, levels, color },
];
/** [Accel] คอสต์ N (ลดคอสต์ ...): steps แล้วการ์ดไปนอกมือ (accelDone ใส่ให้ใน action accel) */
const accel = (timing: 'main' | 'flash', cost: number, reduction: Partial<Record<Color, number>>, steps: Step[], summonInsteadIf?: Condition) => ({
  kind: 'accel' as const,
  timing,
  cost,
  reduction,
  steps,
  ...(summonInsteadIf ? { summonInsteadIf } : {}),
});
const bp = (max: number, types = SPIRIT): CardFilter => ({ types, maxBp: max });
/** "ทำลายสปิริต BP ไม่เกิน a ของคู่แข่ง 1 ตัว หรืออัลติเมท BP ไม่เกิน b ของคู่แข่ง 1 ตัว" */
const spiritOrUlt = (a: number, b: number): Step => ({
  do: 'chooseOne',
  options: [
    { label: `ทำลายสปิริต BP ไม่เกิน ${a} ของคู่แข่ง 1 ตัว`, steps: [destroy(bp(a))], if: { opponentHas: bp(a) } },
    { label: `ทำลายอัลติเมท BP ไม่เกิน ${b} ของคู่แข่ง 1 ตัว`, steps: [destroy(bp(b, ['ultimate']))], if: { opponentHas: bp(b, ['ultimate']) } },
  ],
});
/** อิมาจินเบรฟ: "เบรฟนี้เสื่อมสภาพไม่ได้, เมื่ออยู่ในรูปแบบสปิริต จะโจมตีและป้องกันไม่ได้" (กติกา 17 ใน engine) */
const IMAGINE_RULE = { kind: 'cannotAttack' as const, levels: [1] };
/** Catalyze: ส่ง (โซลคอร์) ลงแทรช → สั่งใช้โซลเบิร์สสีที่ระบุ (ไม่ระบุ = ทุกสี) */
const catalyze = (colors: Color[] | null, then?: Step[]): Step => ({
  do: 'chooseOne',
  if: colors ? { any: colors.map((c) => ({ catalyzable: c })) } : { catalyzable: 'any' },
  options: [
    {
      label: `ส่ง (โซลคอร์) ลงแทรช: [Catalyze] สั่งใช้โซลเบิร์ส${colors ? 'สี' + colors.map((c) => COLOR_TH[c]).join('/') : ''}`,
      steps: [{ do: 'soulToTrash' }, { do: 'catalyze', ...(colors ? { colors } : {}), ...(then ? { then } : {}) }],
    },
    NO,
  ],
});
const AVALANCHE = 'สิบสองจักรพรรดิเทพแห่งปีฉลู อวาลานช์-ไบซัน';
const EMPEROR_OR_CROWN: CardFilter = { types: SPIRIT, anyOf: [{ family: EMPEROR }, { family: CROWN }] };
const HAS_ULT: Condition = { allyHas: { types: ['ultimate'] } };
const OPP_ATTACK_STEP: Condition = { all: [{ attackStep: true }, { oppTurn: true }] };
const once = (key: string): Condition => ({ usedFewerThan: { key, max: 1 } });
const bounce = (types = SPIRIT, count?: number): Step => ({ do: 'bounceOpponent', filter: { types }, ...(count ? { count } : {}) });
const SHIELD_TYPES: NonNullable<CardFilter['types']> = ['spirit', 'ultimate', 'nexus', 'magic']; // Ultra Shield ไม่เขียนเบรฟ = ไม่กันเอฟเฟกต์ของเบรฟ (คู่มือทางการ Q&A เบรฟ Q2 · ผู้เล่นแจ้ง 86.8.9: เทพมารเขียวนำสปิริตที่มี Ultra Shield ขึ้นมือไม่ได้) · "ไม่รับผลเอฟเฟกต์ของคู่แข่ง" ทั้งหมด = ALL_SOURCES
const ALL_SOURCES: NonNullable<CardFilter['types']> = [...SHIELD_TYPES, 'brave'];
/** Ultra Shield: ไม่รับผลเอฟเฟกต์ สปิริต/อัลติเมท/เน็กซัส/เมจิค สีที่ระบุของคู่แข่ง */
const ultraShield = (levels: number[], colors: Color[], cond?: Condition) => ({ kind: 'effectImmune' as const, levels, scope: 'self' as const, colors, types: SHIELD_TYPES, ...(cond ? { if: cond } : {}) });
const COLOR_TH: Record<Color, string> = { red: 'แดง', purple: 'ม่วง', green: 'เขียว', white: 'ขาว', yellow: 'เหลือง', blue: 'ฟ้า' };

/** 爆蒼 */
const BLAST_BLUE = 'ครามดีเดือด';
/** 異合 */
const FUSED = 'ร่างประกอบ';
/** 殻人 */
const SHELL = 'มนุษย์แมลง';
/** 獄海 (ในชื่อการ์ด) */
const HELL_SEA = 'ทะเลนรก';
const HELL_SEA_ALLIES: CardFilter = { types: SPIRITISH, nameIncludes: [HELL_SEA] };
/** การ์ดสปิริตที่มี Accel (คีย์เวิร์ดจริง) */
const ACCEL_SPIRIT: CardFilter = { types: ['spirit'], textIncludes: ['Accel'] };
const OWN_ATTACK_STEP: Condition = { ownAttackStep: true };
const BURST_SET: Condition = { ownBurstSet: true };
const READY_NEXUS: Condition = { allyHas: { types: ['nexus'], state: 'refresh' } };
/** [Assault: N] เสื่อมสภาพเน็กซัสเรา 1 ใบ: ฟื้นสภาพสปิริตนี้ (เทิร์นละ N ครั้ง) */
const assault = (levels: number[], n: number) =>
  onAttack(levels, [
    may(
      `[Assault: ${n}] เสื่อมสภาพเน็กซัสเรา 1 ใบ: ฟื้นสภาพสปิริตนี้`,
      [{ do: 'markOnce', key: 'assault' }, { do: 'exhaustOwn', filter: { types: ['nexus'], state: 'refresh' } }, { do: 'refreshSelf' }, { do: 'assaultFired' }],
      { all: [{ usedFewerThan: { key: 'assault', max: n } }, { selfExhausted: true }, READY_NEXUS] },
    ),
  ]);

/** 魔影 */
const SHADOW = 'เงามาร';
/** 死竜 */
const DEATH_DRAGON = 'มังกรมรณะ';
/** 妖蛇 */
const SERPENT = 'ภูตอสรพิษ';
/** "นำคอร์ N เม็ดของสปิริต(/อัลติเมท)ของคู่แข่ง…" */
const coresOff = (count: number, opts: { oneTarget?: true; types?: CardFilter['types']; to?: 'reserve' | 'trash' | 'void'; distinct?: true } = {}): Step => ({
  do: 'removeOpponentCores',
  count,
  filter: { types: opts.types ?? SPIRIT },
  ...(opts.oneTarget ? { oneTarget: true as const } : {}),
  ...(opts.distinct ? { distinct: true as const } : {}),
  ...(opts.to ? { to: opts.to } : {}),
});
/** Curse: เมื่อจบการต่อสู้ ทำลายสปิริตคู่แข่งที่ป้องกันอยู่ตอนตัดสินผล 1 ตัว */
const curse = (levels: number[]) => onAttack(levels, [{ do: 'atBattleEnd', steps: [{ do: 'curseResolve' }] }]);
const EVERY_OPP_CORE: Step = { do: 'coresOffEverySpirit', to: 'reserve', opponentOnly: true };
// ---------- เขียว
/** 邪神 */
const EVIL_GOD = 'เทพผู้ชั่วร้าย';
const ULT: CardFilter = { types: ['ultimate'] };
const QUICK_SPIRIT: CardFilter = { types: ['spirit'], textIncludes: ['Quick'] };
const ULT_RUSH = (count: number): Condition => ({ rush: { color: 'ultimate', count } });
const QUICK = { kind: 'quick' as const };
const exhaust = (filter: CardFilter, count = 1): Step => ({ do: 'exhaustOpponent', count, filter });
const onceSteps = (key: string, steps: Step[]): Step => when(once(key), [{ do: 'markOnce', key }, ...steps]);
/** เบรฟ/เมจิค "ป้องกัน/หลังถูกทำลาย…นำสปิริตนี้กลับขึ้นมือ" ของแดนเดอแรบบิท / โคโรคอร์น */

// ---------- เหลือง
/** 漂精 */
const FRUIT = 'แปรรูป';
const FRUIT_SPIRIT: CardFilter = { types: ['spirit'], family: FRUIT };
const HANUMARIN = 'สิบสองจักรพรรดิเทพแห่งปีวอก ฮะนุมาริน';
const JUGGLING = 'ตัวตลกลำดับที่เก้า จักกลิงกาเรียน';
const TRAPEZE = 'ตัวตลกลำดับที่สาม ทราเปซ-เมาส์';
const MAUCHU = 'สิบสองจักรพรรดิเทพแห่งปีชวด เมาชู';
const ALL_COLORS: Color[] = ['red', 'purple', 'green', 'white', 'yellow', 'blue'];
const ACCEL_YELLOW: CardFilter = { types: ['spirit'], textIncludes: ['Accel'], color: 'yellow' };
/** "ในมือ/แทรชของเรา" (การ์ดนี้): trigger แยกตามโซน */
const fromHandOrTrash = (on: 'ownSealed', steps: Step[]) =>
  (['hand', 'trash'] as const).map((zone) => ({ kind: 'trigger' as const, zone, on, levels: [] as number[], steps }));
const RESERVE_TO_HAND = {
  kind: 'trigger' as const,
  on: 'destroyedByOpponent' as const,
  levels: L2,
  steps: [may('นำคอร์ในรีเสิร์ฟ 1 เม็ดไปแทรช: นำสปิริตนี้กลับขึ้นมือ', [{ do: 'ownReserveToTrash', count: 1 }, { do: 'selfFromTrashToHand' }], { reserveAtLeast: 1 })],
};

export const BS29_SCRIPTS: Record<string, CardScript> = {
  // ---------- แดง ----------
  // BS38-XCP01: Double Drive = หลังจบการต่อสู้ โจมตีต่อได้อีกครั้ง (แม้เสื่อมสภาพ)
  'สุดยอด-เทพมารอัคคี': [
    IMAGINE_RULE,
    onSummon([1], [{ do: 'discardOpponentBurst' }]),
    ...(['right', 'left'] as const).map(() =>
      // Double Drive "ขณะที่…รวมร่างทั้งซ้ายและขวา, เมื่อจบการต่อสู้" = ตรวจตอนจบการต่อสู้ (ผู้รวมร่างอีกฝั่งหายระหว่างการต่อสู้ = ไม่ได้โจมตีต่อ · ผู้เล่นแจ้ง 86.8.11: ริโวล-ทีก้าตีต่อได้เรื่อย ๆ)
      onAttack([], [{ do: 'buffSelf', amount: 5000, untilBattleEnd: true }, { do: 'atBattleEnd', steps: [when({ doubleDrive: EMPEROR }, [{ do: 'attackAgainSelf' }])] }]),
    ),
  ],
  // BS38-PCP03
  เทพมารระเบิด: [
    IMAGINE_RULE,
    ...(['right', 'left'] as const).map(() => onAttack([], [destroy(bp(5000)), when({ doubleDrive: [EMPEROR, CROWN] }, [draw(), { do: 'voidCore', to: 'self', count: 1 }])])),
  ],
  // BS38-RRV022: ทำลาย (สปิริต ≤7000 + เน็กซัส) หรือ อัญเชิญอิมาจินเบรฟสีแดงจากมือฟรี
  'มังกรปืนใหญ่วิหคเพลิง ฟีนิกซ์-แคนนอน (REVIVAL)': [
    IMAGINE_RULE,
    onSummon(
      [1],
      [
        {
          do: 'chooseOne',
          options: [
            { label: 'ทำลายสปิริต BP ไม่เกิน 7000 ของคู่แข่ง 1 ตัว และเน็กซัสของคู่แข่ง 1 ใบ', steps: [destroy(bp(7000)), destroy(NEXUS)] },
            {
              label: 'อัญเชิญการ์ดเบรฟสีแดงเผ่า [อิมาจิน] ในมือ 1 ใบ ไม่จ่ายคอสต์',
              if: { handHas: { types: ['brave'], color: 'red', family: IMAGINE } },
              steps: [{ do: 'summonFromHandFree', filter: { types: ['brave'], color: 'red', family: IMAGINE } }],
            },
          ],
        },
      ],
    ),
  ],
  // BS38-C066
  ริโวลดรอว์: [
    {
      kind: 'magic',
      timing: 'main',
      steps: [{ do: 'chooseOne', options: [{ label: 'จั่วการ์ด 2 ใบ', steps: [draw(2)] }, { label: 'จั่วการ์ด 2 ใบจากใต้สุดเด็ค', steps: [{ do: 'draw', count: 2, fromBottom: true }] }] }],
    },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 3000, filter: { types: SPIRIT } }] },
  ],
  // BS38-R067: เบิร์ส ทำลายสปิริต/อัลติเมทที่มีเจ็ม 1 เม็ด 2 ตัว · แฟลช = BP รวม 5000 (ไม่มีสปิริตของเรา = 10000)
  อีวิลเฟลม: [
    { kind: 'burst', soul: true, on: 'afterLifeLost', steps: [destroy({ types: SPIRITISH, minSymbols: 1, maxSymbols: 1 }, 2), { do: 'payToUseFlash' }] },
    {
      kind: 'magic',
      timing: 'flash',
      steps: [when({ not: { allyHas: { types: SPIRIT } } }, [{ do: 'opponentTotalBp', maxTotal: 10000, action: 'destroy', filter: { types: SPIRIT } }], [{ do: 'opponentTotalBp', maxTotal: 5000, action: 'destroy', filter: { types: SPIRIT } }])],
    },
  ],
  // BS38-RRV036: ระหว่าง Seal = ทำลายเพิ่มอีกครั้ง (สปิริต ≤20000 หรืออัลติเมท ≤30000)
  เซาเทิร์นครอสเฟลม: [{ kind: 'magic', timing: 'flash', steps: [spiritOrUlt(10000, 15000), when(sealed, [spiritOrUlt(20000, 30000)])] }],
  // BS38-C060
  'No.5 ออทัมไรซ์ฟิลด์': [
    {
      kind: 'burst',
      soul: true,
      on: 'afterAllyDestroyedByOpponent',
      alsoDepleted: true,
      steps: [destroy(NEXUS), draw(), when({ catalyzed: true }, [destroy({ types: SPIRIT, minBp: 10000 })]), { do: 'summonThisFree' }],
    },
    { kind: 'trigger', on: 'allyBlocked', levels: [1], ownTurnOnly: true, attackStepOnly: true, subject: { types: ['spirit', 'ultimate', 'brave'], family: GUIDE }, steps: [life()] },
  ],
  // BS38-CRV026: BP ไม่เกิน BP ของสปิริตที่ถูกอัญเชิญ · Lv2 BP+ ตอนรวมร่างของคู่แข่ง = 0
  แท่นบูชาแห่งดวงดาว: [
    { kind: 'trigger', on: 'allySummoned', levels: ALL2, ownTurnOnly: true, mainStepOnly: true, subject: STARS, steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRITISH }, bpFrom: 'subject' }] },
    { kind: 'oppBraveBpZero', levels: L2 },
  ],
  // BS38-CRV027: Seal ด้วยโซลคอร์ของสปิริต [ดาราจักร]/[วิญญาณดวงดาว] ของเรา
  ภูเขาไฟสวมมงกุฎ: [
    onSummon(ALL2, [may('Seal: นำ (โซลคอร์) ของสปิริตเผ่า [ดาราจักร]/[วิญญาณดวงดาว] ของเราไปวางที่ไลฟ์', [{ do: 'seal', from: 'allies', filter: STARS }], { allyHas: { ...STARS, soul: true } })]),
    { kind: 'staticBp', levels: L2, if: { all: [sealed, { ownAttackStep: true }] }, scope: { own: STARS }, amount: 5000 },
  ],
  // BS38-C001: Spirit Soul แดง
  ฮิเคียคุดราก้อน: [
    { kind: 'summonSymbol', levels: ALL2, filter: { types: ['ultimate'] }, color: 'red', count: 1 },
    { kind: 'trigger', on: ['attack', 'destroyed'], levels: L2, steps: [destroy(NEXUS)] },
  ],
  // BS38-C002: ถูกอัญเชิญจากเด็ค (Bombardment ของริโวล-ทีก้า) = ทำลาย ≤10000 สปิริต/อัลติเมทแทน
  'สมิงลำดับที่สาม ริงเทล': [
    { kind: 'revealedFreeSummon', levels: [], by: RIVOL_TIGA },
    onSummon(ALL3, [when({ summonedFromDeck: true }, [destroy(bp(10000, SPIRITISH))], [destroy(bp(3000))])]),
  ],
  // BS38-C003
  มังกรพาลูก: [
    onSummon(ALL2, [{ do: 'revealPickRestTrash', count: 3, filter: { anyOf: [{ types: ['ultimate'] }, { hasBurst: true }] } }]),
    { kind: 'staticBp', levels: L2, if: { ownBurstSet: true }, scope: { self: true }, amount: 5000 },
  ],
  // BS38-C004: True-Rage + Rush (เจ็มเขียว 1)
  นาโนทิลเลอร์: [onAttack(ALL3, [{ do: 'mustBlock' }, when({ rush: { color: 'green', count: 1 } }, [{ do: 'voidCore', to: 'self', count: 1 }])]), alsoColor(L23, 'green')],
  // BS38-C005: เบิร์สที่สั่งใช้ด้วย Catalyze ของเรา เล็งอัลติเมทได้ด้วย
  'มือปืนผู้ชี้นำ ฮิกัน': [
    { kind: 'oppUltimatesTargetable', levels: ALL3, filter: {}, catalyzedOnly: true, anyTurn: true },
    onAttack(L23, [catalyze(['red', 'white', 'blue'])]),
  ],
  // BS38-R006
  'สมิงปีขาลลำดับที่เจ็ด บรอส-ทีก้า': [
    { kind: 'revealedFreeSummon', levels: [], by: RIVOL_TIGA },
    { kind: 'bounceImmuneAllies', levels: ALL3, filter: { types: SPIRIT } },
    [
      { kind: 'trigger', on: 'blocked', levels: L23, ownTurnOnly: true, attackStepOnly: true, steps: [life()] },
      { kind: 'trigger', on: 'allyBlocked', levels: L23, ownTurnOnly: true, attackStepOnly: true, subject: { types: SPIRIT, family: EMPEROR, other: true }, steps: [life()] },
    ],
  ],
  // BS38-M007: ทำลายไม่ได้ = ไลฟ์คู่แข่ง 1 เม็ด · Lv2-3 เลือกระบุเป้าโจมตี
  'มังกรยุทธ์จักรพรรดิดาบ เซ็ตโต-ดราก้อน': [
    {
      kind: 'burst',
      soul: true,
      on: 'afterLifeLost',
      steps: [destroy(bp(15000)), { do: 'ifDestroyed', filter: { types: ['spirit', 'brave'], opponent: true }, steps: [], else: [life()] }, { do: 'summonThisFree' }],
    },
    onAttack(L23, [may('เลือกระบุสปิริต/อัลติเมทของคู่แข่ง 1 ตัวที่จะโจมตี', [{ do: 'chooseBlockers', direct: true, filter: { types: SPIRITISH } }], { opponentHas: { types: SPIRITISH } })]),
  ],
  // BS38-C008
  'บิ๊ก-เดอะ-ไทเกอร์': [onAttack(ALL2, [{ do: 'destroyChosenOpponent', filter: { types: SPIRITISH }, bpFrom: 'self' }])],
  // BS38-X01: Accel (ขณะมีสปิริต [จักรพรรดิเทพ] = อัญเชิญไม่จ่ายคอสต์แทนการวางนอกมือได้) · Lv2-3 Flash ทิ้งมือ 2 ใบ ทำลาย ≤15000
  'จักรพรรดิขาวลำดับที่เจ็ด เอ็กซ์พัลด์': [
    accel('flash', 4, { red: 2, white: 1 }, [destroy({ types: SPIRITISH, minSymbols: 2 }), draw()], { allyHas: { types: SPIRIT, family: EMPEROR } }),
    {
      kind: 'activated',
      levels: L23,
      timing: 'attackFlash',
      label: 'ทิ้งการ์ดในมือ 2 ใบ: ทำลายสปิริต/อัลติเมท BP ไม่เกิน 15000 ของคู่แข่ง 1 ตัว',
      if: { all: [{ handAtLeast: 2 }, { opponentHas: bp(15000, SPIRITISH) }] },
      steps: [{ do: 'discard', count: 2 }, destroy(bp(15000, SPIRITISH))],
    },
  ],
  // BS38-CRV001: อัญเชิญสปิริตคอสต์เดิมตั้งแต่ 7 จากมือ (เมนสเต็ปของเรา) = เจ็มแดง +2 สำหรับลดคอสต์
  คาเมเลโอปุส: [alsoColor(ALL2, 'white'), { kind: 'summonSymbol', levels: ALL2, if: { ownMainStep: true }, filter: { types: ['spirit'], minCost: 7 }, color: 'red', count: 2 }],
  // BS38-CRV002
  'มังกรดาวกางเขน เซาเทิร์นครอส-ดราก้อน': [
    accel('flash', 5, { red: 3 }, [spiritOrUlt(10000, 15000)]),
    { kind: 'extraSymbol', levels: L3, if: sealed, color: 'red', count: 1 },
  ],
  // BS38-CRV003
  ยาชิอุม: [
    accel('main', 3, { red: 1 }, [{ do: 'returnFromTrash', filter: { types: ['spirit'], color: 'red' } }]),
    onSummon(ALL2, [{ do: 'returnFromTrash', filter: { types: ['spirit', 'brave'] } }]),
  ],
  // BS38-XRVX01: อิมาจินเบรฟได้ขวาและซ้ายอย่างละ 1 ใบ
  'เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน (REVIVAL)': [
    { kind: 'twoImagines', levels: ALL3 },
    onAttack(
      L23,
      [may('ทำลายสปิริต/อัลติเมท BP ไม่เกิน 10000 ของคู่แข่ง 1 ตัว เพื่อส่งคอร์ไลฟ์ของคู่แข่ง 1 เม็ดไปที่รีเสิร์ฟ', [destroy(bp(10000, SPIRITISH)), when({ destroyedByThisMatch: {} }, [life()])], { opponentHas: bp(10000, SPIRITISH) })],
      braved,
    ),
    {
      kind: 'activated',
      levels: L3,
      timing: 'attackFlash',
      label: 'ทิ้งเด็คจากบนสุด 6 ใบ (การ์ดสปิริต [จักรพรรดิเทพ]/[สิบมงกุฎ] ถูกทิ้ง = ฟื้นสภาพ)',
      if: { all: [{ selfAttacking: true }, braved, { deckAtLeast: 1 }] },
      steps: [{ do: 'millSelf', count: 6 }, when({ milledByThisMatch: { types: ['spirit'], anyOf: [{ family: EMPEROR }, { family: CROWN }] } }, [{ do: 'refreshSelf' }])],
    },
  ],
  // BS38-R048: U Hand แดง/ฟ้า · Catalyze ทุกสี
  'สวรรค์เพลิง เฟลมไทเกอร์': [
    [
      { kind: 'uHand', levels: U345, color: 'red' },
      { kind: 'uHand', levels: U345, color: 'blue' },
    ],
    onAttack(U45, [catalyze(null)]),
  ],
  // BS38-R049: Catalyze ทุกสี แล้วเซ็ทเบิร์สจากมือ + ฟื้นสภาพ · Lv4-5 โซลคอร์จากแทรชมาวาง
  'อัลติเมท มุรามาสะ-ดราก้อน': [
    onAttack(U345, [catalyze(null, [{ do: 'setBurstFromHand' }, { do: 'refreshSelf' }])]),
    onAttack(U45, [may('นำโซลคอร์ในแทรชมาวางบนอัลติเมทนี้', [{ do: 'soulFromTrashToSelf' }], { soulInTrash: true })]),
  ],
  // ---------- ขาว ----------
  // BS38-C024: Spirit Soul ขาว · Lv2 ขณะมีอัลติเมทของเรา BP+5000 + ไม่ถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง
  สตาร์เทิล: [
    { kind: 'summonSymbol', levels: ALL2, filter: { types: ['ultimate'] }, color: 'white', count: 1 },
    [
      { kind: 'staticBp', levels: L2, if: HAS_ULT, scope: { self: true }, amount: 5000 },
      { kind: 'destroyImmune', levels: L2, if: HAS_ULT, scope: { self: true } },
    ],
  ],
  // BS38-C025
  'อาร์เจนต์-วิกเซน': [
    { kind: 'trigger', on: ['attack', 'block'], levels: ALL2, if: { ownBurstSet: true }, steps: [{ do: 'voidCore', to: 'self', count: 1 }] },
    { kind: 'trigger', on: 'block', levels: L2, steps: [{ do: 'refreshSelf' }, { do: 'buffSelf', amount: 5000, untilBattleEnd: true }] },
  ],
  // BS38-R026: Lv2-3 แอทแท็คสเต็ปของคู่แข่ง ตัวเอง + อวาลานช์-ไบซัน ป้องกันได้โดยไม่เสื่อมสภาพ
  'เรือรบสมิงลำดับที่แปด การ์ด-อูล': [
    ultraShield(ALL3, ['purple', 'white', 'yellow', 'blue']),
    { kind: 'blockNoExhaust', levels: L23, if: OPP_ATTACK_STEP, allies: { names: ['เรือรบสมิงลำดับที่แปด การ์ด-อูล', AVALANCHE] } },
  ],
  // BS38-C027
  'มนุษย์จักรกลลำดับที่หก กันส์-ฟ็อกซ์': [
    { kind: 'trigger', on: 'endStep', levels: ALL2, ownTurnOnly: true, steps: [{ do: 'refreshAllAllies', filter: { color: 'white', types: SPIRIT } }] },
    { kind: 'trigger', on: ['attack', 'block'], levels: L2, steps: [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT }, per: { allies: EMPEROR_OR_CROWN } }] },
  ],
  // BS38-C028
  'จักรกลรบลำดับที่สี่ เก็นดูล': [
    ultraShield(ALL2, ['purple', 'yellow']),
    { kind: 'staticBp', levels: L2, if: sealed, scope: { own: EMPEROR_OR_CROWN }, amount: 5000 },
  ],
  // BS38-C029: คอสต์รวมไม่เกิน 10
  'เรือรบสมิงลำดับที่สอง ยัค-โด-วอล': [
    onSummon(ALL3, [{ do: 'opponentTotalBp', maxTotal: 10, metric: 'cost', action: 'bounce', filter: { types: SPIRITISH } }]),
    { kind: 'staticBp', levels: L23, if: sealed, scope: { self: true }, amount: 10000 },
  ],
  // BS38-M030: ในมือ หลังจากเบิร์สสีขาวของเราถูกสั่งใช้ = อัญเชิญไม่จ่ายคอสต์ได้
  'เทพจักรกลจู่โจม ไชนิ่ง-กริฟ': [
    { kind: 'trigger', on: 'allyBurstActivated', zone: 'hand', levels: [], subject: { color: 'white' }, steps: [may('อัญเชิญเทพจักรกลจู่โจม ไชนิ่ง-กริฟ จากมือไม่จ่ายคอสต์', [{ do: 'summonThisFree' }])] },
    { kind: 'trigger', on: 'block', levels: L23, steps: [{ do: 'onBattleWin', steps: [when({ battleDestroyedOnly: { types: SPIRIT } }, [life()])] }] },
    { kind: 'trigger', on: 'oppEndStep', levels: L3, if: { noLifeDamageThisTurn: true }, noStack: true, steps: [life()] },
  ],
  // BS38-M031
  'เจ้าหญิงสงครามเพลิงแดง บรุนฮิลเด': [
    { kind: 'burst', soul: true, on: 'afterLifeLost', steps: [{ do: 'bounceAllOpponent', filter: { types: SPIRITISH, noBraves: true } }, { do: 'summonThisFree' }] },
    { kind: 'trigger', on: ['attack', 'block'], levels: L23, if: once('bs29-brunhilde'), steps: [{ do: 'markOnce', key: 'bs29-brunhilde' }, { do: 'refreshSelf' }] },
  ],
  // BS38-R054
  'สวรรค์เหล็กกล้าสูงสุด บัฟฟาแคนนอน': [
    ultraShield([3, 4], ['red', 'green', 'white']),
    [
      { kind: 'uHand', levels: [4], color: 'red' },
      { kind: 'uHand', levels: [4], color: 'white' },
    ],
  ],
  // BS38-R055: U Trigger ตอนอัญเชิญ/ป้องกัน · Critical Hit (การ์ดสปิริต) = นำกลับเพิ่ม 1 ตัว
  'ผู้กล้าจักรกลลำดับที่หก พรองฮอร์น': [
    {
      kind: 'trigger',
      on: ['summon', 'block'],
      levels: [3, 4],
      steps: [{ do: 'uTrigger', then: [bounce(), when({ uTriggerCard: { types: ['spirit'] } }, [bounce()])] }],
    },
    { kind: 'blockWhileExhausted', levels: [4], if: OPP_ATTACK_STEP },
  ],
  // BS38-C063: Lv2 เมนสเต็ปของเรา ขณะมีโซลคอร์บนเน็กซัสนี้ เซ็ทเบิร์ส = คอร์จากวอยด์
  'No.18 กู๊ดลัคเวลล์': [
    { kind: 'trigger', on: 'endStep', levels: ALL2, ownTurnOnly: true, steps: [{ do: 'refreshAllAllies', filter: { color: 'white', types: SPIRIT } }] },
    { kind: 'trigger', on: 'allyBurstSet', levels: L2, ownTurnOnly: true, mainStepOnly: true, if: { soulOnSelf: true }, steps: [{ do: 'voidCore', to: 'self', count: 1 }] },
  ],
  // BS38-C072
  ดรีมรีเวนจ์: [
    { kind: 'magic', timing: 'flash', steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT } }, { do: 'winStepsChosenThisTurn', steps: [bounce(SPIRITISH, 2)] }] },
  ],
  // BS38-R073: ทิ้งจากมือเมื่อไลฟ์จะลดโดยเอฟเฟกต์ของคู่แข่ง = ลดเพียง 1 แล้วจ่ายคอสต์ใช้ Flash ได้
  รีแอคทีฟแบริเออร์: [{ kind: 'lifeLossHandGuard' }, { kind: 'magic', timing: 'flash', steps: [{ do: 'endAttackStepAfterBattle' }] }],
  // BS38-PCP06
  'อวาลานช์-ไบซัน -โหมดป้อมปราการ-': [
    { kind: 'burstAlsoOn', levels: ALL2, events: ['afterOpponentAttack'], color: 'white', if: OPP_ATTACK_STEP, lifeAs: { names: [AVALANCHE], life: 3 } },
    { kind: 'burstOnDiscardAllies', levels: L2, if: { oppTurn: true }, filter: { types: ['spirit'], family: EMPEROR } },
  ],
  // BS38-CRV011: ระหว่าง Seal ได้รับเผ่า [สิบมงกุฎ] (ทั้งบนสนามและการ์ดนอกสนาม)
  'อิกัว-บักกี้': [{ kind: 'familyAlso', levels: ALL2, if: sealed, family: CROWN, anyZone: true }, alsoColor(ALL2, 'red')],
  // BS38-CRV012: นอกมือ = เด็คทุกคนถูกทิ้งด้วยเอฟเฟกต์ไม่เกิน 3 ใบต่อเทิร์น
  'คิกนา-สวอน Mk-II': [
    { kind: 'millCapAll', max: 3 },
    accel('flash', 2, { white: 1 }, [{ do: 'buffAllies', amount: 3000, filter: { types: SPIRIT, anyOf: [{ family: GALAXY }, { family: STAR_SOUL }, { family: EMPEROR }, { family: CROWN }] } }]),
  ],
  // BS38-CRV013: วางคอร์จากวอยด์แล้ว (เทิร์นละครั้ง) ฟื้นสภาพ
  นอร์เทิร์นเบียร์ด: [
    {
      kind: 'trigger',
      on: 'block',
      levels: ALL2,
      steps: [may('นำคอร์จากวอยด์ 1 เม็ดมาวางบนสปิริตนี้', [{ do: 'voidCore', to: 'self', count: 1 }, when(once('bs29-northern'), [{ do: 'markOnce', key: 'bs29-northern' }, { do: 'refreshSelf' }])])],
    },
    ultraShield(L2, ['purple']),
  ],
  // BS38-CRV014
  'ปลาคริสตัล คริสทีล': [accel('flash', 2, { white: 1 }, [{ do: 'bounceOpponentBrave' }])],
  // BS38-RRV015: ระหว่าง Seal ต่อสปิริตที่อัญเชิญด้วยเอฟเฟกต์นี้ 1 ตัว = คอร์จากวอยด์ 1 เม็ด
  'วาฬเรือบรรทุกเวหา โฮเกล': [
    {
      kind: 'burst',
      soul: true,
      on: 'afterLifeLost',
      steps: [
        { do: 'revealSummon', count: 3, filter: { types: ['spirit'], family: CROWN, maxCost: 6 }, max: null, rest: 'trash' },
        when(sealed, [{ do: 'voidCore', to: 'ally', count: 1, per: { summonedByThis: true } }]),
        { do: 'summonThisFree' },
      ],
    },
  ],
  // BS38-RRV031: Constellation Seal · Lv2 ระหว่าง Seal Flash ของคู่แข่ง: ไลฟ์ 1 ลงแทรช → จบการต่อสู้ทันที (เบิร์สไม่เปิด)
  กำแพงยาวแห่งโล่ขาว: [
    onSummon(ALL2, [may('Seal: นำ (โซลคอร์) ของสปิริตเผ่า [ดาราจักร]/[วิญญาณดวงดาว] ของเราไปวางที่ไลฟ์', [{ do: 'seal', from: 'allies', filter: STARS }], { allyHas: { ...STARS, soul: true } })]),
    {
      kind: 'activated',
      levels: L2,
      timing: 'attackFlash',
      label: 'นำคอร์ไลฟ์ของเรา 1 เม็ดไปที่แทรช: จบการต่อสู้ทันที',
      if: { all: [sealed, OPP_ATTACK_STEP, { lifeAtLeast: 2 }] },
      steps: [{ do: 'ownLifeToVoid', count: 1, to: 'trash', noBurst: true }, { do: 'endBattleNow' }],
    },
  ],
  // BS38-RRV038
  เดลต้าแบริเออร์: [
    { kind: 'trashImmune' },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'lifeFloorThisTurn', attackMinCost: 4 }, when({ all: [sealed, OPP_ATTACK_STEP] }, [{ do: 'atBattleEnd', steps: [{ do: 'gainLifeFromVoid', count: 1 }] }])] },
  ],
  // BS38-XRVX04
  'เทพมังกรจักรกลสิงห์ สไตรค์เวิร์ม-เลโอ (REVIVAL)': [
    ultraShield(ALL3, ['purple', 'green', 'white', 'yellow']),
    { kind: 'trigger', on: 'allyExhausted', levels: ALL3, subject: { ...EMPEROR_OR_CROWN, other: true }, steps: [{ do: 'refreshSelf' }] },
    { kind: 'extraSymbol', levels: L3, if: sealed, color: 'white', count: 1, allies: EMPEROR_OR_CROWN },
  ],
  // BS38-X04: Burst Seal (ไลฟ์ไม่เกิน 3 = อัญเชิญตัวเอง แล้ว Seal ได้) · Fortress = ระหว่าง Seal เทิร์นคู่แข่ง สปิริตที่ฟื้นสภาพไม่รับผลเอฟเฟกต์ของคู่แข่ง
  [AVALANCHE]: [
    {
      kind: 'burst',
      on: 'afterLifeLost',
      steps: [
        when({ lifeAtMost: 3 }, [
          { do: 'summonThisFree' },
          may('Seal: นำ (โซลคอร์) ของสปิริตของเราไปวางที่ไลฟ์', [{ do: 'seal', from: 'allies' }], { allyHas: { types: SPIRITISH, soul: true } }),
        ]),
      ],
    },
    onSummon(ALL3, [{ do: 'bounceOpponent', filter: { types: SPIRITISH }, to: 'deckBottom' }]),
    { kind: 'effectImmune', levels: L23, if: { all: [sealed, { oppTurn: true }] }, scope: { own: { ...EMPEROR_OR_CROWN, state: 'refresh' } } },
  ],
  // ---------- ฟ้า ----------
  'ซึจิบุตะ-เกียร์': [{ kind: 'millBoost', levels: ALL3, amount: 1, if: OWN_ATTACK_STEP }],
  อาชิกะโมชิกะ: [onSummon(ALL2, [when(BURST_SET, [{ do: 'voidCore', to: 'self', count: 1 }])])],
  โจจินลิซาร์ด: [
    onSummon(ALL2, [draw(), { do: 'discard', count: 1 }]),
    { kind: 'summonSymbol', levels: ALL2, filter: { types: ['ultimate'] }, color: 'blue', count: 1 },
  ],
  // BS38-C043: เอฟเฟกต์ของสปิริตสีฟ้า [จักรพรรดิเทพ]/[สิบมงกุฎ] ของเรา เล็งอัลติเมทของคู่แข่งได้ด้วย · ระหว่าง Seal [ครามดีเดือด] ทั้งหมด BP+10000 (ไม่ซ้อน)
  'สัตว์ดีเดือดลำดับที่แปด คาร์เนจ-เรดโบร์': [
    { kind: 'oppUltimatesTargetable', levels: ALL2, filter: { ...EMPEROR_OR_CROWN, color: 'blue' }, anyTurn: true },
    { kind: 'staticBp', levels: L2, if: sealed, scope: { own: { types: SPIRIT, family: BLAST_BLUE } }, amount: 10000, noStack: true },
  ],
  // BS38-C044: ถูกทำลายโดยคู่แข่ง ขณะเซ็ทเบิร์สอยู่ = คงอยู่เสื่อมสภาพได้ (ถาม) · Lv2 หลังจากเบิร์สของเราถูกสั่งใช้: ทำลาย ≤ คอสต์ของเบิร์สนั้น
  'นักรบทะเลนรก สคิดเมน': [
    { kind: 'trigger', on: 'destroyedByOpponent', levels: ALL2, if: BURST_SET, steps: [may('สปิริตนี้คงอยู่บนสนามในรูปแบบเสื่อมสภาพ', [{ do: 'staySelfFromWaiting', voidCores: 0, exhausted: true }])] },
    { kind: 'trigger', on: 'allyBurstActivated', levels: L2, steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRITISH }, costFrom: 'subject' }] },
  ],
  // BS38-C045: การ์ดสปิริตที่มี Accel จากการเปิดไปวางนอกมือ · Lv2 โจมตี: ทำลายคอสต์ ≤ จำนวนการ์ดสปิริตที่มี Accel นอกมือ
  'ขุนพลสวรรค์ วิรูปักษ์': [
    onSummon(ALL3, [{ do: 'revealToOutside', count: 3, filter: ACCEL_SPIRIT }]),
    onAttack(L23, [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxCost: 0 }, costPlusPer: { per: { outsideCards: ACCEL_SPIRIT }, amount: 1 } }]),
  ],
  'สัตว์ดีเดือดลำดับที่สี่ ดริลไซแครชเชอร์': [
    onAttack(ALL3, [destroy({ types: SPIRITISH, lowestCost: true }), { do: 'millPerDestroyedCost' }]),
    { kind: 'symbolOverrideAllies', levels: L23, if: { all: [sealed, OWN_ATTACK_STEP] }, filter: { types: SPIRITISH, family: BLAST_BLUE }, color: 'blue', count: 2 },
  ],
  // BS38-M047: เบิร์ส = ทิ้งเด็คคู่แข่งเท่าคอสต์ของตัวที่กำลังโจมตี (ไม่มีการต่อสู้ = 0) · ทิ้งได้การ์ดอัลติเมท = ทำลาย 1 ตัว
  'แม่ทัพทะเลนรก สคิดเมน-เจเนอรัล': [
    {
      kind: 'burst',
      soul: true,
      on: 'afterLifeLost',
      steps: [{ do: 'mill', count: 'attackerCost' }, { do: 'ifMilled', filter: { types: ['ultimate'] }, steps: [destroy({ types: SPIRITISH })] }, { do: 'summonThisFree' }],
    },
    { kind: 'extraSymbol', levels: L23, if: OWN_ATTACK_STEP, color: 'blue', count: 1, allies: HELL_SEA_ALLIES },
  ],
  // BS38-R058: U Trigger ฮิต = ในเทิร์นนี้ [จักรพรรดิเทพ]/[ครามดีเดือด] ของเรา (รวมอัลติเมท) เป็น Lv สูงสุด · Lv4 โจมตี: ทิ้งเด็คคู่แข่งเท่าจำนวนการ์ดในมือคู่แข่ง
  'สัตว์ดีเดือดทองคำ แดช-ยามันชี': [
    {
      kind: 'trigger',
      on: ['summon', 'attack'],
      levels: U345,
      steps: [{ do: 'uTrigger', then: [{ do: 'maxLevelThisTurn', target: 'allies', filter: { types: SPIRITISH, anyOf: [{ family: EMPEROR }, { family: BLAST_BLUE }] } }] }],
    },
    onAttack(U45, [{ do: 'mill', count: 1, per: { opponentHand: true } }]),
  ],
  'ผู้บัญชาการทะเลนรก สคิดเมน-แอดมิรัล': [
    { kind: 'trigger', on: ['summon', 'attack'], levels: [3, 4], steps: [{ do: 'uTrigger', then: [destroy({ types: SPIRIT, lowestCost: true })] }] },
    { kind: 'effectDestroyStay', levels: [4], allies: HELL_SEA_ALLIES },
  ],
  // BS38-R065: การ์ดในมือเราถูกทิ้ง (เอฟเฟกต์ใดก็ได้) = คอร์วอยด์ 1 บนเน็กซัสนี้ (เทิร์นละ 1) · Lv2 แอทแท็คสเต็ป มีโซลคอร์ = สปิริต/อัลติเมทของเรา Lv สูงสุด
  'No.36 เวอร์ทูสไอแลนด์': [
    { kind: 'trigger', on: 'ownHandDiscarded', levels: ALL2, steps: [{ do: 'voidCore', to: 'self', count: 1 }] },
    { kind: 'maxLevelAllies', levels: L2, if: { all: [{ attackStep: true }, { soulOnSelf: true }] }, filter: { types: SPIRITISH } },
  ],
  // BS38-C076: เบิร์สจากในมือ (U Hand / อิล-อิมาโจ) ทิ้งน้อยลง 1 ใบ
  ไฮโดรลิกเวฟ: [
    {
      kind: 'burst',
      soul: true,
      on: 'afterOpponentHandIncreased',
      steps: [draw(3), when({ burstFromHand: true }, [{ do: 'discard', count: 1 }], [{ do: 'discard', count: 2 }]), { do: 'payToUseFlash' }],
    },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRITISH, maxCost: 8 }, count: 1, per: { allies: HELL_SEA_ALLIES } }] },
  ],
  สโครลดรอว์: [
    { kind: 'handCostPer', levels: [], self: true, filter: {}, per: ACCEL_SPIRIT, delta: -1, perOutside: true },
    {
      kind: 'magic',
      timing: 'flash',
      steps: [destroy({ types: SPIRIT, maxCost: 6 }), { do: 'ifDestroyed', filter: { opponent: true }, steps: [may('จั่วการ์ด 2 ใบ แล้วทิ้งการ์ดในมือ 2 ใบ', [draw(2), { do: 'discard', count: 2 }], { deckAtLeast: 1 })] }],
    },
  ],
  // BS38-PCP08 อิมาจินเบรฟ (ไม่มีเอฟเฟกต์ฝั่งรวมร่าง)
  เทพมารทะเล: [
    IMAGINE_RULE,
    onSummon([1], [{ do: 'summonFromHandFree', filter: { types: ['spirit'], family: FUSED } }, { do: 'summonFromHandFree', filter: { types: ['spirit'], family: SHELL } }]),
  ],
  'ราชาสัตว์ดำ เคเฟอุส': [
    accel('flash', 4, { blue: 2, green: 1 }, [{ do: 'revealSummon', count: 3, filter: { types: ['brave'], family: IMAGINE }, max: null, rest: 'trash' }]),
    { kind: 'maxLevelAllies', levels: L2, ownAttackStepOnly: true, filter: { types: SPIRITISH, hasBraves: true } },
  ],
  // BS38-CRV020: เบิร์ส ทำลายคอสต์ 5 / 6 / 7 อย่างละ 1 ตัว · โจมตี: ทำลายคอสต์ ≤4 เพื่อกลับขึ้นมือ · Lv2 คอสต์ ≤4 ของคู่แข่งโจมตีไม่ได้ (แอทแท็คสเต็ปของคู่แข่ง)
  'สัตว์ทะเลดาว ซี-เซอร์เพนดาร์': [
    {
      kind: 'burst',
      soul: true,
      on: 'afterAllyDestroyedByOpponent',
      alsoDepleted: true,
      steps: [destroy({ types: SPIRITISH, costs: [5] }), destroy({ types: SPIRITISH, costs: [6] }), destroy({ types: SPIRITISH, costs: [7] }), { do: 'summonThisFree' }],
    },
    onAttack(ALL2, [may('ทำลายสปิริตคอสต์ไม่เกิน 4 ของคู่แข่ง 1 ตัว: สปิริตนี้กลับขึ้นมือ', [destroy({ types: SPIRIT, maxCost: 4 }), { do: 'ifDestroyed', filter: { opponent: true }, steps: [{ do: 'returnSelfToHand' }] }], { opponentHas: { types: SPIRIT, maxCost: 4 } })]),
    { kind: 'opponentAttackBan', levels: L2, if: { oppTurn: true }, filter: { types: SPIRITISH, maxCost: 4 } },
  ],
  // BS38-MRV021: เบิร์ส ต่อเน็กซัสของเรา 1 ใบ ทำลายสปิริต (จากในมือ = สปิริต/อัลติเมท)
  'ผู้กล้ายักษ์ เพอร์ซิอุส (REVIVAL)': [
    {
      kind: 'burst',
      soul: true,
      on: 'afterOpponentSummonEffect',
      steps: [
        when({ burstFromHand: true }, [{ do: 'destroyChosenOpponent', filter: { types: SPIRITISH }, count: 1, per: { allies: { types: ['nexus'] } } }], [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT }, count: 1, per: { allies: { types: ['nexus'] } } }]),
        { do: 'summonThisFree' },
      ],
    },
    assault(L2, 3),
  ],
  'เรือรบโบราณที่ยังไม่สมบูรณ์ : กระดูกงู': [
    { kind: 'blockWhileExhausted', levels: ALL2, if: OPP_ATTACK_STEP, allies: EMPEROR_OR_CROWN, vsAttacker: { types: SPIRIT, maxCost: 4 } },
    { kind: 'levelPlus', levels: L2, filter: EMPEROR_OR_CROWN, amount: 1 },
  ],
  // BS38-CRV035: Constellation Seal · Lv2 [เมื่อสปิริต/เบรฟนี้ถูกอัญเชิญ] ไม่ทำงาน (ผู้เล่นทุกคน) · ระหว่าง Seal เอฟเฟกต์ของสปิริตที่ถูกทำลายไม่ทำงาน
  'เรือรบโบราณที่ยังไม่สมบูรณ์ : ท้ายเรือ': [
    onSummon(ALL2, [may('Seal: นำ (โซลคอร์) ของสปิริตเผ่า [ดาราจักร]/[วิญญาณดวงดาว] ของเราไปวางที่ไลฟ์', [{ do: 'seal', from: 'allies', filter: STARS }], { allyHas: { ...STARS, soul: true } })]),
    [
      { kind: 'noSummonTriggers', levels: L2, triggerOnly: true, braves: true },
      { kind: 'noDestroyedEffects', levels: L2, if: sealed },
    ],
  ],
  เมอร์คิวรีก็อบเล็ต: [
    { kind: 'magic', timing: 'flash', steps: [when(sealed, [destroy({ types: SPIRITISH, highestCost: true })], [destroy({ types: SPIRITISH, lowestCost: true })])] },
  ],
  // BS38-RRV041: เบิร์ส คอสต์รวม ≤5 (จากในมือ ≤10) กี่ตัวก็ได้ · แฟลช ทำลายสปิริตรวมร่างทั้งหมด
  เอริดานัสฟลัด: [
    {
      kind: 'burst',
      soul: true,
      on: 'afterOpponentSummonEffect',
      steps: [
        when(
          { burstFromHand: true },
          [{ do: 'opponentTotalBp', maxTotal: 10, metric: 'cost', action: 'destroy', filter: { types: SPIRITISH } }],
          [{ do: 'opponentTotalBp', maxTotal: 5, metric: 'cost', action: 'destroy', filter: { types: SPIRITISH } }],
        ),
        { do: 'payToUseFlash' },
      ],
    },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'destroyAllOpponent', filter: { types: SPIRITISH, hasBraves: true } }] },
  ],
  // BS38-XRVX06: แอทแท็คสเต็ปของเรา อิมาจินเบรฟเดี่ยวที่มีคอร์ = สปิริตคอสต์ 10 [จักรพรรดิเทพ] Lv1 BP20000 (เสื่อมสภาพไม่ได้ = อิมาจินฟื้นสภาพเสมออยู่แล้ว · โจมตีเทิร์นละ 1) · Lv2 [จักรพรรดิเทพ]/[สิบมงกุฎ] ของเราโจมตี = ทำลายคอสต์ ≤ ตัวนั้น
  'อัศวินเทพพิจิก สกอร์-สเปียร์ (REVIVAL)': [
    { kind: 'braveSpiritStats', levels: ALL3, cost: 10, families: [EMPEROR], bp: 20000, imagineOnly: true, loseBraveEffects: true, attackOnce: true, if: OWN_ATTACK_STEP },
    { kind: 'trigger', on: 'allyAttack', levels: L23, ownTurnOnly: true, subject: EMPEROR_OR_CROWN, steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRITISH }, costFrom: 'subject' }] },
  ],
  // BS38-X06: U Hand ทุกสี · Lv4 Soul Drive สั่งใช้การ์ดที่มีเอฟเฟกต์เบิร์สในมือกี่ใบก็ได้ โดยไม่สนเงื่อนไข
  'สี่ขุนนางมารแห่งทะเลนรก อิล-อิมาโจ': [
    { kind: 'uHand', levels: U345, color: 'all' },
    onAttack(U45, [may('Soul Drive: นำ (โซลคอร์) บนอัลติเมทนี้ออกจากเกม เพื่อสั่งใช้การ์ดที่มีเอฟเฟกต์เบิร์สในมือ (ไม่สนเงื่อนไข)', [{ do: 'soulToVoid' }, { do: 'useHandBursts' }], { soulOnSelf: true })]),
  ],
  // ---------- ม่วง ----------
  กัสนาโกะ: [{ kind: 'trigger', on: 'destroyedByOpponent', levels: ALL2, steps: [coresOff(1), when(HAS_ULT, [draw()])] }],
  // "สามารถทิ้ง… เมื่อทำเช่นนั้น ทำลาย…"
  โบลต์สเนก: [onAttack(ALL3, [may('ทิ้งการ์ดในมือ 1 ใบ: ทำลายสปิริตที่มีคอร์ไม่เกิน 1 เม็ดของคู่แข่ง', [{ do: 'discard', count: 1 }, destroy({ types: SPIRIT, maxCores: 1 })], { handAtLeast: 1 })])],
  'อัศวินดินนรก เลฟทิส': [onSummon(ALL2, [draw()]), { kind: 'summonSymbol', levels: ALL2, filter: { types: ['ultimate'] }, color: 'purple', count: 1 }],
  // BS38-R012: เอนด์สเต็ปของเรา [มังกรสี่อัศวิน] ชื่อต่างกัน 4 ตัว = คอร์ทั้งหมดของสปิริตคู่แข่ง 1 ตัวลงแทรช เพื่อไลฟ์คู่แข่ง 1
  'มังกรสี่อัศวินลำดับที่ห้า บลูไรเดอร์': [
    { kind: 'oppUltimatesTargetable', levels: ALL3, filter: { ...EMPEROR_OR_CROWN, color: 'purple' }, anyTurn: true },
    {
      kind: 'trigger',
      on: 'endStep',
      levels: L23,
      ownTurnOnly: true,
      if: { alliesMatchAtLeast: { filter: { types: SPIRIT, nameIncludes: ['มังกรสี่อัศวิน'] }, count: 4, distinctNames: true } },
      steps: [
        may('ส่งคอร์ทั้งหมดของสปิริตของคู่แข่ง 1 ตัวลงแทรช: ไลฟ์คู่แข่ง 1 เม็ดไปรีเสิร์ฟ', [coresOff(99, { oneTarget: true, to: 'trash' }), { do: 'ifCoresRemoved', steps: [life()] }], {
          opponentHas: { types: SPIRIT, minCores: 1 },
        }),
      ],
    },
  ],
  กองอัศวินดินนรก: [onSummon(ALL2, [when(HAS_ULT, [coresOff(3, { oneTarget: true })], [coresOff(1)])])],
  'ชิกิกามิ อุระ': [
    curse(ALL3),
    onAttack(L23, [may('ระบุสปิริตที่เสื่อมสภาพของคู่แข่ง 1 ตัว แล้วโจมตีสปิริตนั้น', [{ do: 'chooseBlockers', filter: { types: SPIRIT, state: 'exhausted' }, direct: true }], { opponentHas: { types: SPIRIT, state: 'exhausted' } })]),
  ],
  // BS38-M015: เบิร์ส คอร์ 1 เม็ดของสปิริตคู่แข่งทุกตัว (มีอัลติเมท = 3 เม็ด) · Lv2 อัลติเมทของเราที่โจมตีอยู่ไม่มีสี
  'อัศวินใหญ่ดินนรก ออลดา-กรานาทอส': [
    {
      kind: 'burst',
      soul: true,
      on: 'afterAllyDestroyedByOpponent',
      steps: [when(HAS_ULT, [EVERY_OPP_CORE, EVERY_OPP_CORE, EVERY_OPP_CORE], [EVERY_OPP_CORE]), { do: 'summonThisFree' }],
    },
    { kind: 'trigger', on: 'allyAttack', levels: L23, ownTurnOnly: true, subject: { types: ['ultimate'] }, steps: [{ do: 'battleColorless', subject: true }] },
  ],
  // BS38-C016: การ์ดในมือ: สปิริต/อัลติเมทของคู่แข่งสูญสลายโดยเอฟเฟกต์ของสปิริต [มังกรมรณะ]/[ภูตอสรพิษ] ของเรา = อัญเชิญไม่จ่ายคอสต์ได้
  'อสรพิษซากปรักลำดับที่สี่ รูอินอีล': [
    {
      kind: 'trigger',
      zone: 'hand',
      on: 'oppDepleted',
      levels: [],
      subject: { cause: { types: SPIRIT, anyOf: [{ family: DEATH_DRAGON }, { family: SERPENT }] } },
      steps: [may('อัญเชิญการ์ดนี้ไม่จ่ายคอสต์', [{ do: 'summonCardFree', which: 'self' }])],
    },
  ],
  'สวรรค์มืดสูงสุด สปิเนลดราก้อน': [
    [
      { kind: 'uHand', levels: [3, 4], color: 'purple' },
      { kind: 'uHand', levels: [3, 4], color: 'white' },
    ],
    { kind: 'trigger', on: ['attack', 'block'], levels: [4], steps: [{ do: 'uTrigger', then: [{ do: 'opponentReserveToTrash' }] }] },
  ],
  // BS38-R051: Soul Drive (โซลคอร์ในรีเสิร์ฟ) คอร์ทั้งหมดของสปิริต/อัลติเมทคู่แข่ง 1 ตัวไปรีเสิร์ฟ · ต่อคอร์ที่ย้าย 1 เม็ด อัญเชิญสปิริตสีม่วงในแทรช 1 ใบ
  'จอมเวทดินนรก ไดนาเอียล': [
    onSummon(U345, [
      may(
        'Soul Drive: นำ (โซลคอร์) ในรีเสิร์ฟออกจากเกม เพื่อนำคอร์ทั้งหมดของสปิริต/อัลติเมทของคู่แข่ง 1 ตัวไปรีเสิร์ฟ',
        [{ do: 'soulToVoid', fromReserve: true }, coresOff(99, { oneTarget: true, types: SPIRITISH }), { do: 'summonFromTrashFree', filter: { types: ['spirit'], color: 'purple' }, maxPer: { coresRemovedByThis: true } }],
        { all: [{ soulInReserve: true }, { opponentHas: { types: SPIRITISH, minCores: 1 } }] },
      ),
    ]),
    onAttack(U45, [destroy({ types: SPIRIT, state: 'exhausted' })]),
  ],
  'No.45 พาเลสเคป': [
    { kind: 'trigger', on: 'allyUTriggerHit', levels: ALL2, noStack: true, steps: [{ do: 'draw', count: 1, per: { uTriggerHits: true } }] },
    { kind: 'trigger', on: 'allyAttack', levels: L2, ownTurnOnly: true, subject: { types: ['ultimate'], soul: true }, steps: [coresOff(2, { oneTarget: true })] },
  ],
  อินเฟกชันชูต: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [coresOff(1, { oneTarget: true }), when({ depletedByThis: {} }, [coresOff(2, { oneTarget: true })]), when({ depletedByThis: {}, atLeast: 2 }, [coresOff(3, { oneTarget: true, types: SPIRITISH })])],
    },
  ],
  มาร์เทอร์สฮาร์ต: [
    { kind: 'magic', timing: 'main', steps: [{ do: 'destroyOwn', filter: { types: SPIRIT } }, { do: 'draw', count: 1, per: { destroyedLevelByThis: true } }] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 2000, filter: { types: SPIRIT } }] },
  ],
  // BS38-PCP04: เบิร์ส อัญเชิญอัลติเมทที่ถูกทำลาย/สูญสลายตอนนั้นจากแทรช (Catalyze = ทำลายตัวที่เสื่อมสภาพแทน)
  ดีพาร์เทดโซล: [
    {
      kind: 'burst',
      soul: true,
      on: 'afterAllyDestroyedByOpponent',
      alsoDepleted: true,
      subjectUltimatesOnly: true,
      steps: [
        when({ catalyzed: true }, [destroy({ types: SPIRITISH, state: 'exhausted' })], [{ do: 'summonFromTrashFree', filter: { types: ['ultimate'] }, fromSubject: true }]),
        { do: 'payToUseFlash' },
      ],
    },
    { kind: 'magic', timing: 'flash', steps: [coresOff(2, { types: SPIRITISH })] },
  ],
  ฟลายสกัล: [{ kind: 'trigger', on: 'destroyed', levels: ALL2, steps: [coresOff(2, { distinct: true, types: SPIRITISH })] }],
  'ผู้ใช้เครื่องมือมาร คาเอลุม': [accel('flash', 4, { purple: 2 }, [destroy({ types: SPIRITISH, maxCores: 2 })]), onAttack(L23, [coresOff(1)])],
  'จักรพรรดิรถศึก ดิลกัน': [
    { kind: 'exhaustImmuneAllies', levels: ALL3, filter: { types: SPIRIT, nameIncludes: ['จักรพรรดิรถศึก ดิลกัน'] } },
    { kind: 'trigger', on: 'oppAttackStepStart', levels: L23, if: sealed, steps: [may('ทำลายสปิริต/อัลติเมทที่มีคอร์มากที่สุดของคู่แข่ง 1 ตัว', [destroy({ types: SPIRITISH, mostCores: true })], { opponentHas: { types: SPIRITISH } })] }],
  'งูน้ำยักษ์ ไฮโดรเจน': [
    accel('main', 4, { purple: 2 }, [
      { do: 'summonFromTrashFree', filter: { anyOf: [{ types: ['spirit'], color: 'purple', family: CROWN }, { types: ['brave'], color: 'purple', family: STAR_SOUL }] } },
    ]),
    onSummon(ALL2, [{ ...coresOff(1, { types: SPIRITISH }), per: { allies: { types: SPIRIT, family: CROWN } } } as Step]),
  ],
  // BS38-CRV023 อิมาจินเบรฟ
  'มังกรปีกดำ เบิร์น-โครว์': [
    IMAGINE_RULE,
    onAttack([], [coresOff(1), when({ depletedByThis: {} }, [destroy(NEXUS)])]),
    onAttack([], [may('นำคอร์ 1 เม็ดของสปิริตของคู่แข่งไปรีเสิร์ฟ: จั่วการ์ด 1 ใบ', [coresOff(1), { do: 'ifCoresRemoved', steps: [draw()] }], { opponentHas: { types: SPIRIT, minCores: 1 } })]),
  ],
  // BS38-CRV028: แอทแท็คสเต็ปของผู้เล่นทุกคน ตัวที่มีคอร์ ≤2 โจมตี = คอร์ทั้งหมดของตัวนั้นลงแทรชของเจ้าของ · Lv2 ดรอว์สเต็ป ทิ้ง [ดาราจักร]/[วิญญาณดวงดาว] = จั่วเพิ่ม 2
  เครื่องมือมารอาบเลือด: [
    { kind: 'trigger', on: ['allyAttack', 'oppAttack'], levels: ALL2, steps: [when({ subjectIs: { maxCores: 2 } }, [{ do: 'subjectCoresToTrash', count: 99 }])] },
    {
      kind: 'drawStep',
      levels: L2,
      extraDraw: [],
      before: [
        may('ทิ้งการ์ดสปิริตเผ่า [ดาราจักร]/[วิญญาณดวงดาว] ในมือ 1 ใบ: จั่วเพิ่ม 2 ใบ', [{ do: 'discard', count: 1, filter: STARS_CARD }, { do: 'addDrawStepDraw', amount: 2 }], {
          all: [{ handHas: STARS_CARD }, { deckAtLeast: 1 }],
        }),
      ],
    },
  ],
  หอดูดาวเซ็กสแตนท์: [
    onSummon(ALL2, [may('Seal: นำ (โซลคอร์) ของสปิริตเผ่า [ดาราจักร]/[วิญญาณดวงดาว] ของเราไปวางที่ไลฟ์', [{ do: 'seal', from: 'allies', filter: STARS }], { allyHas: { ...STARS, soul: true } })]),
    { kind: 'trigger', on: 'allySummoned', levels: L2, if: sealed, subject: STARS, steps: [destroy({ types: ['ultimate'], state: 'exhausted' })] },
  ],
  // BS38-XRVX02: ระหว่าง Seal คอร์ที่ไม่ใช่โซลคอร์ไปวอยด์แทนแทรช (โซลคอร์ยังลงแทรช)
  'เทพชั่วมกรมาร ชไตน์-บอร์ก (REVIVAL)': [
    { kind: 'trigger', on: ['summon', 'destroyed'], levels: ALL3, steps: [{ do: 'returnFromTrash', filter: { color: 'purple' }, count: 1, per: { allies: EMPEROR_OR_CROWN } }] },
    {
      kind: 'trigger',
      on: 'allyAttack',
      levels: L23,
      ownTurnOnly: true,
      subject: { family: EMPEROR },
      steps: [when(sealed, [{ ...coresOff(1, { types: SPIRITISH, to: 'trash' }), voidExceptSoul: true } as Step], [coresOff(1, { types: SPIRITISH, to: 'trash' })])],
    },
  ],
  // BS38-X02: Triple U Trigger · ต่อฮิต คอร์ 2 เม็ดลงแทรช · Double Hit ไลฟ์ 1 ลงแทรช · Triple Hit ทิ้งมือคู่แข่ง 2 ใบแบบสุ่ม
  'สี่ขุนนางมารแห่งดินนรก แม็กนาไมเซอร์': [
    {
      kind: 'trigger',
      on: 'attack',
      levels: [3, 4],
      steps: [
        {
          do: 'uTrigger',
          triple: true,
          then: [
            { ...coresOff(2, { types: SPIRITISH, to: 'trash' }), per: { uTriggerHits: true } } as Step,
            when({ uTriggerHitsAtLeast: 2 }, [{ do: 'opponentLifeToReserve', count: 1, to: 'trash' }]),
            when({ uTriggerHitsAtLeast: 3 }, [{ do: 'opponentRandomDiscard', count: 2 }]),
          ],
        },
      ],
    },
  ],
  // ---------- เขียว ----------
  ทันโฮโตะ: [QUICK, [
    { kind: 'staticBp', levels: ALL3, if: sealed, scope: { self: true }, amount: 3000 },
    { kind: 'familyAlso', levels: ALL3, if: sealed, family: CROWN },
  ]],
  'หน่วยลมนรก แอนท์แมน': [onSummon(ALL2, [{ do: 'voidCore', to: 'self', count: 1 }]), { kind: 'summonSymbol', levels: ALL2, filter: ULT, color: 'green', count: 1 }],
  // BS38-C019: Lv2/3 สปิริตของเราตัวอื่นกลับขึ้นมือ/เด็ค (ทุกทาง) ในแอทแท็คสเต็ป = อัญเชิญ [จักรพรรดิเทพ]/[สิบมงกุฎ] จากมือไม่จ่ายคอสต์
  'อัศวินลำดับที่แปด บลูเฮด': [
    onAttack(ALL3, [may('เสื่อมสภาพสปิริต/อัลติเมทของคู่แข่ง 1 ตัว: นำคอร์จากวอยด์ 1 เม็ดมาวางที่รีเสิร์ฟ', [exhaust({ types: SPIRITISH }), { do: 'ifExhaustedAtLeast', n: 1, steps: [{ do: 'voidCore', to: 'reserve', count: 1 }] }], { opponentHas: { types: SPIRITISH, state: 'refresh' } })]),
    {
      kind: 'trigger',
      on: 'allyReturned',
      levels: L23,
      attackStepOnly: true,
      subject: { other: true },
      steps: [may('อัญเชิญสปิริตเผ่า [จักรพรรดิเทพ]/[สิบมงกุฎ] ในมือ 1 ใบไม่จ่ายคอสต์', [{ do: 'summonFromHandFree', filter: EMPEROR_OR_CROWN }], { handHas: EMPEROR_OR_CROWN })],
    },
  ],
  'สัตว์กระโดดลำดับที่แปด บูสต์-เช็คเกอร์': [QUICK, onSummon(ALL2, [when({ attackStep: true }, [{ do: 'exhaustAllOpponent', filter: { types: SPIRIT } }])])],
  // BS38-C021: Lv2 สปิริตนี้ + อัลติเมทของเรา คอร์จะเหลือ 2 เม็ดหรือต่ำกว่าโดยคู่แข่งไม่ได้ (= ขั้นต่ำ 3)
  'ทหารยามลมนรก สึโนฮาสะ-ชีลเดอร์': [
    onSummon(ALL2, [{ do: 'voidCore', to: 'self', count: 1 }, { do: 'voidCore', to: 'ally', count: 1, filter: ULT }]),
    [
      { kind: 'coreFloor', levels: L2, self: true, filter: {}, min: 3 },
      { kind: 'coreFloor', levels: L2, filter: ULT, min: 3 },
    ],
  ],
  'จอมเวทลมนรก เซนทอร์': [
    onAttack(ALL3, [
      exhaust({ types: SPIRITISH }),
      when(ULT_RUSH(1), [{ do: 'bounceOpponent', filter: { types: SPIRITISH, state: 'exhausted' } }]),
      when(ULT_RUSH(2), [onceSteps('centaur', [{ do: 'refreshSelf' }])]),
    ]),
  ],
  'ราชินีสัตว์กระโดดลำดับที่สอง อาร์เร-ควีน': [
    { kind: 'burst', soul: true, on: 'afterLifeLost', steps: [{ do: 'summonThisFree' }] },
    onSummon(ALL3, [{ do: 'bounceAllOpponent', filter: { types: SPIRITISH, state: 'exhausted' }, to: 'deckBottom' }]),
    {
      kind: 'trigger',
      on: 'allyExhausted',
      levels: L23,
      attackStepOnly: true,
      subject: { types: SPIRIT, families: [EMPEROR, CROWN], card: { excludeNames: ['ราชินีสัตว์กระโดดลำดับที่สอง อาร์เร-ควีน'] } },
      steps: [{ do: 'refreshSelf' }],
    },
  ],
  'สวรรค์ลมนรกสูงสุด คูร์บิเดนส์': [
    [
      { kind: 'uHand', levels: [3, 4], color: 'red' },
      { kind: 'uHand', levels: [3, 4], color: 'green' },
    ],
    { kind: 'extraSymbol', levels: [4], if: OWN_ATTACK_STEP, color: 'green', count: 1, allies: { types: ['ultimate'], family: EVIL_GOD } },
  ],
  // BS38-R053: XU Trigger (ไลฟ์เราไม่เกิน 3 หลัง U Trigger) ฮิต = ต่อสปิริตที่เสื่อมสภาพของคู่แข่ง 1 ตัว เจ็มอัลติเมท +1 (จนจบการต่อสู้)
  'ปีกใหญ่ทองคำ ไลโชกุส': [
    onAttack([3, 4], [
      { do: 'uTrigger', then: [{ do: 'exhaustAllOpponent', filter: { types: SPIRIT } }] },
      when({ lifeAtMost: 3 }, [
        { do: 'uTrigger', then: [{ do: 'symbolThisTurn', color: 'ultimate', count: 1, untilBattleEnd: true, per: { opponents: { types: SPIRIT, state: 'exhausted' } } }] },
      ]),
    ]),
  ],
  'No.9 ฮอร์สเชสต์นัททรี': [
    { kind: 'trigger', on: 'allyReturnedToHand', levels: ALL2, attackStepOnly: true, steps: [exhaust({ types: SPIRITISH })] },
    { kind: 'blockOpponentBurst', levels: L2, if: sealed },
  ],
  อัลติเมทธันเดอร์โบลต์: [{ kind: 'magic', timing: 'flash', steps: [{ do: 'turnTrigger', on: 'allyWonBattle', filter: ULT, steps: [life()] }] }],
  // BS38-R071: (โซลคอร์) ของเราถูกนำออกจากเกมแล้ว (ไม่เหลือโซลคอร์ของเรา) = เสื่อมสภาพทั้งหมด + คอร์ 3 เม็ด
  อินเฟอร์นัลวินด์: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        when(
          { ownSoulGone: true },
          [{ do: 'exhaustAllOpponent', filter: { types: SPIRIT } }, { do: 'voidCore', to: 'allAllies', count: 3, filter: ULT }],
          [exhaust({ types: SPIRIT }, 2), { do: 'voidCore', to: 'allAllies', count: 1, filter: ULT }],
        ),
      ],
    },
  ],
  // BS38-XCP02 อิมาจินเบรฟ · Double Drive [จักรพรรดิเทพ]: คู่แข่งใช้การ์ดในมือไม่ได้ (ไม่มีระยะเวลา = เฉพาะระหว่างที่เบรฟยังให้ผลอยู่ · Q7633)
  'สุดยอด-เทพมารวายุ': [
    IMAGINE_RULE,
    ...(['right', 'left'] as const).map(() => onAttack([], [{ do: 'battleNoBurst' }, when({ doubleDrive: EMPEROR }, [{ do: 'battleNoHandFlash', all: true, while: { doubleDrive: EMPEROR } }])])),
  ],
  'ผู้สำรวจลมนรก คาเงโร่-ซีคเกอร์': [
    onSummon([3, 4], [when({ paidWithSoul: true }, [{ do: 'revealPickRestTrash', count: 3, filter: ULT }])]),
    { kind: 'ultimateSymbolsAlso', levels: [4], colors: ['red', 'green'] },
  ],
  แดนเดอแรบบิท: [
    onSummon(ALL2, [{ do: 'voidCore', to: 'reserve', count: 1 }, { do: 'voidCore', to: 'otherAlly', count: 1, filter: { types: SPIRIT, families: [STAR_SOUL, CROWN] } }]),
    RESERVE_TO_HAND,
  ],
  โคโรคอร์น: [
    {
      kind: 'activated',
      levels: ALL2,
      timing: 'attackFlash',
      label: 'นำสปิริตที่มีเอฟเฟกต์ Quick ของเรา 1 ตัวกลับขึ้นมือ: ฟื้นสภาพสปิริตนี้',
      if: { allyHas: QUICK_SPIRIT },
      steps: [{ do: 'returnOwnToHand', filter: QUICK_SPIRIT }, { do: 'refreshSelf' }],
    },
    RESERVE_TO_HAND,
  ],
  'อัศวินดวงดาว เฮอร์คิวลี Ω': [
    { kind: 'quick', soul: true, attackStepOnly: true },
    { kind: 'trigger', on: ['attack', 'block'], levels: L23, steps: [onceSteps('hercules', [{ do: 'refreshChosenAlly', filter: QUICK_SPIRIT, count: 1 }])] },
  ],
  // BS38-RRV024 อิมาจินเบรฟ
  'นกพันดาบ คาเครน': [
    IMAGINE_RULE,
    onAttack([], [
      { do: 'bounceOpponent', filter: { types: SPIRIT, state: 'exhausted' } },
      { do: 'bounceOpponent', filter: { types: ['ultimate'], state: 'exhausted' } },
    ]),
    onAttack([], [exhaust({ types: SPIRIT }), exhaust(ULT), { do: 'voidCore', to: 'ally', count: 1, per: { exhaustedByThis: true } }]),
  ],
  ศาลอ็อกแทนท์: [
    onSummon(ALL2, [may('Seal: นำ (โซลคอร์) ของสปิริตเผ่า [ดาราจักร]/[วิญญาณดวงดาว] ของเราไปวางที่ไลฟ์', [{ do: 'seal', from: 'allies', filter: STARS }], { allyHas: { ...STARS, soul: true } })]),
    { kind: 'trigger', on: 'endStep', levels: L2, ownTurnOnly: true, if: sealed, steps: [{ do: 'refreshAllAllies', filter: STARS }] },
  ],
  // BS38-RRV037: ล็อกฟื้นสภาพจนเอนด์สเต็ปของเราผ่านไป 5 ครั้ง (นับตอนจบเทิร์น) + คอร์ข้างเด็ค 5 เม็ด
  แคสซิโอเปียซีล: [
    { kind: 'trashImmune' },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRITISH }, lockEndSteps: 5 }, { do: 'deckSideCores', count: 5 }] },
  ],
  'เทพนักรบปูยักษ์ แคนเซิร์ด (REVIVAL)': [
    { kind: 'trigger', on: 'allyAttack', levels: ALL2, ownTurnOnly: true, attackStepOnly: true, subject: { families: [EMPEROR, CROWN] }, steps: [{ do: 'pairBlock', count: 2, attacker: 'subject' }] },
    { kind: 'trigger', on: 'attackHitLife', levels: L2, if: { selfBraveHas: { family: IMAGINE } }, steps: [life(), onceSteps('cancerd-rv', [{ do: 'refreshSelf' }])] },
  ],
  'อัศวินขาวลำดับที่สอง อัลไพน์-บิท': [
    QUICK,
    {
      kind: 'trigger',
      on: ['allyAttack', 'allyBlock'],
      levels: ALL3,
      attackStepOnly: true,
      subject: { textIncludes: ['Quick'] },
      steps: [{ do: 'trashCoresSpread', anywhere: true, upTo: true, filter: { types: SPIRIT, color: 'green' } }],
    },
  ],
  // BS38-XX01: Soul Drive เปิดจนได้อัลติเมท 3 ใบ อัญเชิญทั้งหมดไม่สนเงื่อนไข · Lv4 การโจมตีของอัลติเมทเราทำให้ไลฟ์คู่แข่งลด = ไลฟ์ 1 ไปวอยด์
  'สี่ขุนนางมารแห่งลมนรก แวนดีล': [
    onAttack([3, 4], [
      may(
        'Soul Drive: นำ (โซลคอร์) บนอัลติเมทนี้ออกจากเกม เพื่อเปิดเด็คจนได้อัลติเมท 3 ใบ แล้วอัญเชิญทั้งหมด',
        [{ do: 'soulToVoid' }, { do: 'revealSummon', count: 0, untilMatches: 3, filter: ULT, max: null, ignoreCondition: true, rest: 'trash' }],
        { soulOnSelf: true },
      ),
    ]),
    { kind: 'trigger', on: 'allyAttackHitLife', levels: [4], ownTurnOnly: true, attackStepOnly: true, subject: ULT, steps: [{ do: 'opponentLifeToReserve', count: 1, to: 'void' }] },
  ],
  // ---------- เหลือง ----------
  เมโลฟูริน: [
    { kind: 'trigger', on: ['attack', 'block'], levels: ALL3, steps: [{ do: 'atBattleEnd', steps: [{ do: 'destroySelf' }] }] },
    { kind: 'trigger', on: 'destroyed', levels: L23, steps: [{ do: 'returnFromTrash', filter: { types: ['spirit'], family: EMPEROR }, count: 1 }] },
  ],
  // BS38-C033: ระหว่าง Seal นับคอสต์ 2/3 (แทนคอสต์ 2)
  พิทเพนตัน: [
    {
      kind: 'trigger',
      on: 'allyDestroyed',
      levels: ALL3,
      attackStepOnly: true,
      subject: { types: SPIRIT, card: { costs: [2, 3] } },
      steps: [when(sealed, [draw()], [when({ subjectIs: { cost: 2 } }, [draw()])])],
    },
  ],
  'สึนะวาตะรี-เมาส์': [
    { kind: 'staticBp', levels: ALL3, scope: { self: true }, amount: 2000, perAllies: { types: SPIRIT, cost: 2 } },
    { kind: 'familyAlso', levels: L3, if: sealed, family: CROWN, allies: { types: SPIRIT, cost: 2 } },
  ],
  'ฟรุตเซล นานาบะ': [
    onSummon(ALL2, [
      may('Mealtiply: เปิดการ์ดจากบนสุดเด็ค 2 ใบ (อัญเชิญสปิริตเผ่า [แปรรูป] คอสต์ 2/4/6 1 ใบ)', [{ do: 'revealSummon', count: 2, filter: { ...FRUIT_SPIRIT, costs: [2, 4, 6] }, max: 1, rest: 'trash', mealtiply: true }], { deckAtLeast: 1 }),
    ]),
  ],
  // BS38-R036: การ์ดในมือ/แทรช "เมื่อเรา Seal" อัญเชิญตัวเองไม่จ่ายคอสต์ได้
  [TRAPEZE]: [
    fromHandOrTrash('ownSealed', [may('อัญเชิญการ์ดนี้ไม่จ่ายคอสต์', [{ do: 'summonCardFree', which: 'self' }])]),
    {
      kind: 'trigger',
      on: ['destroyedByOpponent', 'depletedByOpponent'],
      levels: ALL2,
      steps: [{ do: 'summonFreeHandOrTrash', filter: { ...FRUIT_SPIRIT, excludeNames: [TRAPEZE] }, max: 2 }],
    },
  ],
  'วานรทองลำดับที่เจ็ด คันดามาดัน': [alsoColor(ALL3, 'blue'), { kind: 'handCostDelta', levels: ALL3, filter: { names: [HANUMARIN] }, delta: -1, perOutside: {} }],
  'ภูตแห่งรสเลิศ คาโนโกะ': [
    { kind: 'burst', soul: true, on: 'afterOpponentAttack', steps: [{ do: 'summonThisFree' }] },
    onSummon(ALL3, [draw(), { do: 'draw', count: 1, per: { allies: { types: SPIRITISH, family: FRUIT } } }]),
    { kind: 'trigger', on: ['attack', 'block'], levels: L23, steps: [{ do: 'debuffChosenOpponent', amount: 6000, filter: { types: SPIRIT }, destroyAtZero: true }] },
  ],
  // BS38-M039: ระหว่าง Seal ถือว่าคอสต์ 2 (บนสนาม/ในมือ) · เมื่อเรา Seal = นำสปิริต/อัลติเมทคู่แข่งกลับมือ · Lv2 ไม่เทียบ BP กับผู้ป้องกันคอสต์ ≥4
  [JUGGLING]: [
    [
      { kind: 'allyCostSet', levels: ALL3, if: sealed, filter: { names: [JUGGLING] }, cost: 2 },
      // "การ์ดสปิริตนี้" ไม่จำกัดโซน = นอกมือด้วย (withShown)
      { kind: 'handCostSet', levels: [], self: true, filter: { withShown: true }, cost: 2, if: sealed },
    ],
    { kind: 'trigger', on: 'ownSealed', levels: ALL3, steps: [{ do: 'bounceOpponent', filter: { types: SPIRITISH } }] },
    { kind: 'unblockedVsCost', levels: L23, if: OWN_ATTACK_STEP, attacker: { types: SPIRIT, family: FRUIT }, minCost: 4 },
  ],
  // BS38-R056: เบิร์ส "ในเทิร์นนี้ สปิริต/อัลติเมทของคู่แข่งโจมตี/ป้องกันไม่ได้"
  'เจ้าหญิงสวรรค์สูงสุด ฮิฟุมิ': [
    { kind: 'burst', soul: true, on: 'afterLifeLost', steps: [{ do: 'opponentCannotAttack', types: ['spirit', 'ultimate', 'brave'], block: true }, { do: 'summonThisFree' }] },
    [
      { kind: 'uHand', levels: [4, 5], color: 'white' },
      { kind: 'uHand', levels: [4, 5], color: 'yellow' },
    ],
  ],
  'ตัวตลกทองคำ โกลเดนแฮม': [
    {
      kind: 'trigger',
      on: 'attack',
      levels: [3, 4, 5],
      steps: [
        {
          do: 'uTrigger',
          double: true,
          then: [
            // ต่อ U Trigger ที่ฮิต 1 ครั้ง อัญเชิญ 1 ใบ (ฮิต 2 = ไม่เกิน 2 ใบ)
            when({ uTriggerHitsAtLeast: 2 }, [{ do: 'summonFreeHandOrTrash', filter: FRUIT_SPIRIT, max: 2 }], [{ do: 'summonFreeHandOrTrash', filter: FRUIT_SPIRIT, max: 1 }]),
            when({ uTriggerHitsAtLeast: 2 }, [{ do: 'battleUnblockable' }]),
          ],
        },
      ],
    },
  ],
  'No.39 ไฮวิสดอม': [
    { kind: 'trigger', on: 'ownSealed', levels: ALL2, ownTurnOnly: true, mainStepOnly: true, if: { lifeAtMost: 5 }, steps: [{ do: 'gainLifeFromVoid', count: 1 }] },
    { kind: 'allyCostSet', levels: L2, filter: { types: SPIRIT, hasBraves: true }, cost: 2, total: true },
  ],
  เมจิเชียนส์โพชั่น: [
    { kind: 'trashImmune' },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'debuffChosenOpponent', amount: 2000, filter: { types: SPIRITISH } }, when(sealed, [{ do: 'refreshChosenAlly', filter: EMPEROR_OR_CROWN, count: 1 }])] },
  ],
  // BS38-R075: สปิริตที่อัญเชิญด้วยเอฟเฟกต์นี้ = chosenId (summonFromTrashFree)
  ดราฟติงคอล: [
    { kind: 'handCostSet', levels: [], self: true, filter: {}, cost: 3, if: sealed },
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        may('อัญเชิญการ์ดสปิริตเผ่า [แปรรูป] ในแทรช 1 ใบไม่จ่ายคอสต์', [
          { do: 'summonFromTrashFree', filter: FRUIT_SPIRIT, noTriggers: true },
          when({ chosenIs: { costs: [2, 3] } }, [{ do: 'bounceOpponent', filter: { types: SPIRITISH } }]),
        ]),
      ],
    },
  ],
  'วานรไม้ลำดับที่สาม นารา': [
    accel('flash', 3, { yellow: 1, blue: 1 }, [{ do: 'showFromHandAny', filter: { ...ACCEL_SPIRIT, notSelf: true }, max: 1, then: [draw()] }]),
    onSummon(ALL2, [{ do: 'outsideToHand', filter: { ...ACCEL_SPIRIT, colorsAny: ['green', 'yellow', 'blue'] }, any: true }]),
  ],
  'สุนัขดวงดาว โปเมรัน': [
    {
      kind: 'trigger',
      on: 'destroyedByOpponent',
      levels: ALL3,
      steps: [
        may('นำการ์ดสปิริตสีเหลืองที่มี Accel นอกมือ 1 ใบกลับขึ้นมือ: สปิริตนี้คงอยู่บนฟิลด์ (เสื่อมสภาพ)', [{ do: 'outsideToHand', filter: ACCEL_YELLOW }, { do: 'staySelfFromWaiting', voidCores: 0, exhausted: true }], {
          outsideHas: ACCEL_YELLOW,
        }),
      ],
    },
  ],
  โคกุมารุ: [{ kind: 'lifeLossOutsideGuard', levels: [] }, accel('main', 1, {}, [{ do: 'arrangeTop', count: 2 }])],
  'ม้าดาวสวรรค์ เพกาซีดา': [
    { kind: 'trigger', on: 'destroyedByOpponent', levels: ALL2, steps: [{ do: 'summonFreeHandOrTrash', filter: { types: ['spirit'], family: EMPEROR }, max: 1 }] },
    { kind: 'trigger', on: 'destroyedByOpponent', levels: L2, steps: [draw(3), when(sealed, [may('ให้สปิริตนี้คงอยู่บนฟิลด์ (เสื่อมสภาพ)', [{ do: 'staySelfFromWaiting', voidCores: 0, exhausted: true }])])] },
  ],
  // BS38-CRV025 อิมาจินเบรฟ: ผู้รวมร่างถูกทำลาย = นำผู้รวมร่างจากแทรชขึ้นมือ (อิมาจินแยกออกตามกติกา)
  ป๊อปโปล: [IMAGINE_RULE, ...(['right', 'left'] as const).map(() => ({ kind: 'trigger' as const, on: 'destroyed' as const, levels: [] as number[], steps: [{ do: 'selfFromTrashToHand' } as Step] }))],
  นาฬิกาดอกไม้บอกเวลา: [
    onSummon(ALL2, [may('Seal: นำ (โซลคอร์) ของสปิริตเผ่า [ดาราจักร]/[วิญญาณดวงดาว] ของเราไปวางที่ไลฟ์', [{ do: 'seal', from: 'allies', filter: STARS }], { allyHas: { ...STARS, soul: true } })]),
    { kind: 'unblockableByCost', levels: L2, if: { all: [sealed, OWN_ATTACK_STEP] }, attacker: { types: SPIRIT, braveFamily: IMAGINE }, maxCost: 7 },
  ],
  มงกุฎแห่งท้องฟ้าดวงดาว: [
    { kind: 'trigger', on: 'lifeLost', levels: ALL2, steps: [may('จั่วการ์ด 1 ใบ', [draw()], { deckAtLeast: 1 }), { do: 'summonFromHandFree', filter: { types: ['spirit'], maxCost: 2 } }] },
    // "ทำลายสปิริต…ที่ฟื้นสภาพด้วยเอฟเฟกต์" = สปิริตเท่านั้น ไม่รวมอัลติเมท (ผู้เล่นถาม 86.8.11)
    { kind: 'destroyRefreshedByEffect', levels: L2, colors: ['red', 'green', 'white', 'blue'], types: ['spirit', 'brave'], anySource: true },
  ],
  เมโลเดียสฮาร์ป: [{ kind: 'magic', timing: 'flash', steps: [{ do: 'negateChosenThisTurn', filter: { types: SPIRITISH } }] }],
  'เทพแฝดจอมเวท เจมิไนซ์ (REVIVAL)': [
    onSummon(ALL3, [draw(), { do: 'summonFromHandFree', filter: { types: ['spirit', 'brave'], families: [EMPEROR, CROWN, IMAGINE] } }]),
    {
      kind: 'trigger',
      on: 'allySummoned',
      levels: L23,
      subject: { types: SPIRIT, families: [EMPEROR, CROWN], paid: true, other: true },
      steps: [{ do: 'summonFromHandFree', filter: { types: ['spirit'], sameFamilyAs: 'subject' } }],
    },
  ],
  [MAUCHU]: [
    onSummon(ALL3, [may('Seal: นำ (โซลคอร์) ในรีเสิร์ฟไปวางที่ไลฟ์', [{ do: 'seal', from: 'reserve' }], { soulInReserve: true })]),
    { kind: 'braveIgnoreCondition', levels: ALL3, filter: { names: [MAUCHU] } },
    { kind: 'effectDestroyStay', levels: L23, if: { all: [sealed, { attackStep: true }] }, allies: EMPEROR_OR_CROWN, sameState: true },
  ],
  // BS38-XX02: วางการ์ดสปิริต/เมจิคในมือไม่เกิน 3 ใบนอกมือ จั่วเท่าจำนวน → ใช้ Accel ของการ์ดเหล่านั้นทั้งหมดฟรีได้
  'มังกรต้นกำเนิดแห่งสีเหลือง เดลฟินิวต์': [
    onSummon(ALL3, [{ do: 'showFromHandAny', filter: { types: ['spirit', 'magic'] }, max: 3, then: [{ do: 'draw', count: 1, per: { shownByThis: true } }, { do: 'runShownAccels' }] }]),
    { kind: 'effectImmune', levels: L3, if: sealed, scope: 'self', colors: ALL_COLORS, types: [...ALL_SOURCES, 'ultimate'] },
  ],
  // PB16-XDD01: อิมาจินเบรฟ 6 สี · รูปแบบสปิริตโจมตี/ป้องกันไม่ได้เหมือนอิมาจินอื่น (การ์ดจริง アタックとブロックができず · เดิมถอดผิด) · อัญเชิญไม่จ่ายคอสต์ไม่ได้ (ต้องจ่ายตั้งแต่ 1)
  // Double Drive: BP รวมผู้รวมร่างซ้ายขวา (ตีความ = บวก BP ของอีกฝั่ง) + เจ็มของสปิริต [จักรพรรดิเทพ] ทั้งหมดของเรา (จนจบการต่อสู้)
  เทพมารแสง: [
    [{ kind: 'minSummonPay', min: 1 }],
    onSummon([1], [{ do: 'millSelf', count: 999 }, may('อัญเชิญการ์ดสปิริต [จักรพรรดิเทพ] ในแทรชไม่เกิน 12 ใบไม่จ่ายคอสต์ (ไม่ทำงาน "เมื่อถูกอัญเชิญ")', [{ do: 'summonFromTrashFree', filter: { types: ['spirit'], family: EMPEROR }, max: 12, noTriggers: true }], { trashHas: { types: ['spirit'], family: EMPEROR } })]),
    ...(['right', 'left'] as const).map(() => onAttack([], [when({ doubleDrive: EMPEROR }, [{ do: 'ddBpSumOther' }, { do: 'symbolsFromAllies', filter: { types: ['spirit'], family: EMPEROR } }])])),
  ],
};

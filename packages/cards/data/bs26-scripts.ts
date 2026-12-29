/**
 * สคริปต์เอฟเฟกต์ของชุด BS26 (การ์ดพิมพ์ BS35 · ยุค 十二神皇 2016 · "ชุด: BS26")
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i, null = ยังไม่รองรับใน engine
 *
 * Seal / ระหว่าง Seal = กติกา 16 (docs/rules/16-seal.md) · อิมาจินเบรฟ = กติกา 17
 * ไม่บอกระยะเวลา ([เมื่อสปิริตนี้โจมตี] BP+) = จนจบการต่อสู้ (เจ้าของโปรเจกต์กำหนด)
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
/** 皇獣 */
const BEAST = 'เจ้าสมิง';
/** 武竜 */
const BUDRAGON = 'มังกรยุทธ์';
/** 地竜 */
const EARTH_DRAGON = 'มังกรดิน';
/** 剣刃 */
const SWORD = 'ดาบกระบี่';
/** 主君 */
const LORD = 'ผู้เป็นนาย';
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const L2 = [2];
const L23 = [2, 3];
const NO = { label: 'ไม่ใช้', steps: [] as Step[] };
const soulOnSelf: Condition = { soulOnSelf: true };
const sealed: Condition = { sealed: true };
const braved: Condition = { selfBraved: true };
const ownAttackStep: Condition = { ownAttackStep: true };
/** มีโซลคอร์ที่ใช้จ่ายได้ (รีเสิร์ฟ / บนการ์ดของเรา) */
const soulUsable: Condition = { soulPayable: true };

/** 異魔神 */
const IMAGINE = 'อิมาจิน';
/** 霊獣 */
const SPIRIT_BEAST = 'วิญญาณสมิง';
/** 呪鬼 */
const CURSE_DEMON = 'มารต้องสาป';
/** 死竜 */
const DEATH_DRAGON = 'มังกรมรณะ';
/** 爪鳥 */
const CLAW = 'กรงเล็บวิหค';
/** 忍風 */
const NINJA = 'วายุนินจา';
const GALE_PHOENIX = 'สิบสองจักรพรรดิเทพแห่งปีระกา เกล-ฟีนิกซ์';
/** 機人 */
const MACHINE_MAN = 'มนุษย์จักรกล';
/** 機獣 */
const MACHINE_BEAST = 'สมิงจักรกล';
const IBELIX = 'มนุษย์จักรกลลำดับที่หก ไอเบลิกเซน';
const IBELIX_BEAST = 'มนุษย์จักรกลลำดับที่หก ไอเบลิกเซน -โหมดสมิงจักรกล-';
const GLORIOUS_SHEEP = 'สิบสองจักรพรรดิเทพแห่งปีมะแม กลอเรียส-ชีพ';
/** Ultra Shield: ไม่รับผลเอฟเฟกต์ สปิริต/อัลติเมท/เน็กซัส/เมจิค สีที่ระบุของคู่แข่ง */
const SHIELD_TYPES: ('spirit' | 'ultimate' | 'nexus' | 'magic' | 'brave')[] = ['spirit', 'ultimate', 'nexus', 'magic']; // Ultra Shield ไม่เขียนเบรฟ = ไม่กันเอฟเฟกต์ของเบรฟ (คู่มือทางการ Q&A เบรฟ Q2 · ผู้เล่นแจ้ง 86.8.9: เทพมารเขียวนำสปิริตที่มี Ultra Shield ขึ้นมือไม่ได้) · "ไม่รับผลเอฟเฟกต์ของคู่แข่ง" ทั้งหมด = ALL_SOURCES
const when = (cond: Condition, steps: Step[], elseSteps?: Step[]): Step => ({ do: 'when', if: cond, steps, ...(elseSteps ? { else: elseSteps } : {}) });
const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', ...(cond ? { if: cond } : {}), options: [{ label, steps }, NO] });
const destroy = (filter: CardFilter, count?: number): Step => ({ do: 'destroyChosenOpponent', filter, ...(count ? { count } : {}) });
const draw = (count = 1): Step => ({ do: 'draw', count });
const onAttack = (levels: number[], steps: Step[], cond?: Condition) => ({ kind: 'trigger' as const, on: 'attack' as const, levels, steps, ...(cond ? { if: cond } : {}) });
const onSummon = (levels: number[], steps: Step[]) => ({ kind: 'trigger' as const, on: 'summon' as const, levels, steps });
const onBlock = (levels: number[], steps: Step[]) => ({ kind: 'trigger' as const, on: 'block' as const, levels, steps });
const ultraShield = (levels: number[], colors: ('red' | 'purple' | 'green' | 'white' | 'yellow' | 'blue')[]) => ({ kind: 'effectImmune' as const, levels, scope: 'self' as const, colors, types: SHIELD_TYPES });
/** "เมื่อเริ่มแอทแท็คสเต็ปของคู่แข่ง: สามารถเลือกระบุสปิริตของคู่แข่ง 1 ตัว ต้องโจมตีเป็นตัวแรกถ้าทำได้" */
const forceAttackAtOppStart = (levels: number[]) => ({ kind: 'trigger' as const, on: 'oppAttackStepStart' as const, levels, steps: [{ do: 'forceAttackChosen' as const, noHolder: true as const }] });
/** การ์ดในมือของเราไม่เกิน n ใบ (นอกมือไม่นับ) */
const handAtMost = (n: number): Condition => ({ not: { handAtLeast: n + 1 } });
const FUJIN = 'ฟูจินเมียวโอ';
const RAIJIN = 'ไรจินเมียวโอ';
/** มี [ฟูจินเมียวโอ] และ [ไรจินเมียวโอ] ของเรา */
const fuRaiPresent: Condition = { all: [{ allyHas: { types: SPIRIT, nameIncludes: [FUJIN] } }, { allyHas: { types: SPIRIT, nameIncludes: [RAIJIN] } }] };
/** มี [ฟูจินเมียวโอ] และ [ไรจินเมียวโอ] ที่รวมร่างอยู่ของเรา */
const fuRaiBraved: Condition = {
  all: [{ allyHas: { types: SPIRIT, nameIncludes: [FUJIN], hasBraves: true } }, { allyHas: { types: SPIRIT, nameIncludes: [RAIJIN], hasBraves: true } }],
};
/** Assault: N "เมื่อสปิริตนี้โจมตี: ไม่เกินเทิร์นละ N ครั้ง สามารถเสื่อมสภาพเน็กซัสเรา 1 ใบเพื่อฟื้นสภาพ" (แบบ bs21) */
const assault = (levels: number[], n: number) => ({
  kind: 'trigger' as const,
  on: 'attack' as const,
  levels,
  steps: [
    may(
      `[Assault: ${n}] เสื่อมสภาพเน็กซัสเรา 1 ใบ: ฟื้นสภาพสปิริตนี้`,
      [{ do: 'markOnce', key: 'assault' }, { do: 'exhaustOwn', filter: { types: ['nexus'], state: 'refresh' } }, { do: 'refreshSelf' }, { do: 'assaultFired' }],
      { all: [{ usedFewerThan: { key: 'assault', max: n } }, { selfExhausted: true }, { allyHas: { types: ['nexus'], state: 'refresh' } }] },
    ),
  ],
});
/** "สามารถอัญเชิญ <ชื่อ> ในมือ/แทรชของเรา 1 ใบ" (จ่ายคอสต์) */
const summonNamedHandOrTrash = (name: string): Step => ({
  do: 'chooseOne',
  options: [
    { label: `อัญเชิญ ${name} จากมือ (จ่ายคอสต์)`, if: { handHas: { names: [name] } }, steps: [{ do: 'summonFromHand', filter: { names: [name] } }] },
    { label: `อัญเชิญ ${name} จากแทรช (จ่ายคอสต์)`, if: { trashHas: { names: [name] } }, steps: [{ do: 'summonFromTrash', filter: { names: [name] } }] },
    NO,
  ],
});
/** "สามารถโจมตีโดยเลือกระบุสปิริต(/อัลติเมท)ของคู่แข่ง 1 ตัวได้" */
const designate = (filter: CardFilter): Step =>
  may(`เลือกระบุ${filter.types?.includes('ultimate') ? 'สปิริต/อัลติเมท' : 'สปิริต'}ของคู่แข่ง 1 ตัวที่จะโจมตี`, [{ do: 'chooseBlockers', direct: true, filter }], { opponentHas: filter });
/** เมื่อจบการต่อสู้ที่ถูกป้องกัน: ส่งคอร์ไลฟ์คู่แข่ง 1 เม็ดลงรีเสิร์ฟ (ผู้โจมตีออกจากสนามก่อนจบ = ไม่ลด · แบบ SD33) */
const lifeWhenBlockedAtEnd: Step = {
  do: 'atBattleEnd',
  steps: [when({ all: [{ battleBlocker: {} }, { attackerOnField: true }] }, [{ do: 'opponentLifeToReserve', count: 1 }])],
};

/** 漂精 */
const FRUIT = 'แปรรูป';
/** 妖戒 */
const YOKAI = 'โยวไค';
/** 楽族 */
const GANDHARVA = 'คนธรรพ์';
/** Mealtiply (増食): สามารถเปิดการ์ดจากบนสุดเด็ค 2 ใบ (+ mealtiplyBoost) อัญเชิญสปิริตเผ่า [แปรรูป] คอสต์ไม่เกิน N 1 ใบไม่จ่ายคอสต์ · ไม่อัญเชิญ/ที่เหลือ = ทิ้ง */
const mealtiply = (maxCost: number): Step =>
  may(`Mealtiply: เปิดการ์ดจากบนสุดเด็ค 2 ใบ (อัญเชิญสปิริตเผ่า [แปรรูป] คอสต์ไม่เกิน ${maxCost} 1 ใบ)`, [{ do: 'revealSummon', count: 2, filter: { types: ['spirit'], family: FRUIT, maxCost }, max: 1, rest: 'trash', mealtiply: true }], { deckAtLeast: 1 });

export const BS26_SCRIPTS: Record<string, CardScript> = {
  // ---------------------------------------------------------------- แดง
  // BS35-C001 ระหว่าง Seal [เมื่อโจมตี] BP+15000 (ไม่บอกระยะเวลา = จนจบการต่อสู้)
  สึโนะเมาส์: [onAttack(ALL2, [{ do: 'buffSelf', amount: 15000, untilBattleEnd: true }], sealed)],
  // BS35-C002 ขณะมีโซลคอร์บนสปิริตเผ่า [มังกรยุทธ์] ของเรา (ตัวไหนก็ได้ รวมตัวนี้)
  'มังกรดาบวิญญาณ รินโด': [{ kind: 'staticBp', levels: ALL3, if: { allyHas: { types: SPIRIT, family: BUDRAGON, soul: true } }, scope: { self: true }, amount: 5000 }],
  // BS35-C003
  'มังกรหอกวิญญาณ ฮิซาเมะ': [onAttack(ALL2, [draw()]), onAttack(L2, [destroy({ types: SPIRIT, maxBp: 3000 })])],
  // BS35-R004 "สามารถนำโซลคอร์ลงแทรช เพื่อทำลาย ≤8000 1 ตัว แทน (การทำลาย ≤4000 ทั้งหมด)" = เลือกก่อนว่าจะใช้โซลคอร์ไหม
  'หมาป่าเพลิง โวลไฟร์': [
    onAttack(ALL3, [
      {
        do: 'chooseOne',
        options: [
          { label: 'นำ (โซลคอร์) ของสปิริตนี้ไปแทรช: ทำลายสปิริต BP ไม่เกิน 8000 ของคู่แข่ง 1 ตัว (แทน)', if: { all: [soulOnSelf, { opponentHas: { types: SPIRIT, maxBp: 8000 } }] }, steps: [{ do: 'soulToTrash' }, destroy({ types: SPIRIT, maxBp: 8000 })] },
          { label: 'ไม่ใช้โซลคอร์: ทำลายสปิริต BP ไม่เกิน 4000 ของคู่แข่งทั้งหมด', steps: [{ do: 'destroyAllOpponent', filter: { types: SPIRIT, maxBp: 4000 } }] },
        ],
      },
    ]),
  ],
  // BS35-C005
  'สาวกลำดับที่หนึ่ง เรเดีย': [
    onSummon(ALL2, [{ do: 'returnFromTrash', filter: { types: ['spirit', 'brave'] } }]),
    { kind: 'effectDestroyStay', levels: ALL2, if: sealed, allies: { types: SPIRIT, families: [EMPEROR, CROWN] } },
  ],
  // BS35-C006 ไม่มีเอฟเฟกต์
  'มังกรอัศวินวิญญาณ เซย์กะ': [],
  // BS35-R007 [รวมร่าง] แอทแท็คสเต็ปของเรา: สปิริตรวมร่างทั้งหมดของเรา BP+5000
  'มังกรโคจู ดราริออน': [
    onSummon(ALL3, [
      destroy({ types: SPIRIT, maxBp: 5000 }, 2),
      {
        do: 'ifDestroyed',
        filter: { opponent: true },
        steps: [may('อัญเชิญการ์ดเบรฟในมือ 1 ใบโดยไม่จ่ายคอสต์', [{ do: 'summonFromHandFree', filter: { types: ['brave'] } }], { handHas: { types: ['brave'] } })],
      },
    ]),
    { kind: 'staticBp', levels: L23, if: { all: [braved, ownAttackStep] }, scope: { own: { types: SPIRITISH, hasBraves: true } }, amount: 5000 },
  ],
  // BS35-R008 "ขณะรวมร่าง: นอกจากนี้ BP+5000" = ไม่ขึ้นกับการเลือกระบุ
  'มังกรซามูไรวิญญาณ ซามูไร-ดราก้อน-เฮเว่น': [
    onAttack(ALL3, [designate({ types: SPIRITISH }), when(braved, [{ do: 'buffSelf', amount: 5000, untilBattleEnd: true }])]),
    onAttack(L23, [
      {
        do: 'atBattleEnd',
        steps: [may('นำ (โซลคอร์) ของสปิริตนี้ไปแทรช: สปิริตเผ่า [มังกรยุทธ์] ทั้งหมดของเราฟื้นสภาพ', [{ do: 'soulToTrash' }, { do: 'refreshAllAllies', filter: { types: SPIRIT, family: BUDRAGON } }], soulOnSelf)],
      },
    ]),
  ],
  // BS35-C009 จบการต่อสู้ที่ถูกป้องกัน (โดยตัวไหนก็ได้) = คอร์ไลฟ์ลงรีเสิร์ฟ
  // ผลตอนจบการต่อสู้ผูกกับการเลือกระบุ: โจมตีปกติแล้วถูกป้องกัน = ไลฟ์ไม่ลด (Q&A ทางการ Q5773)
  'วิ่งระห่ำ ราพีด': [
    onAttack(ALL3, [may('เลือกระบุสปิริตของคู่แข่ง 1 ตัวที่จะโจมตี', [{ do: 'chooseBlockers', direct: true, filter: { types: SPIRIT } }, lifeWhenBlockedAtEnd], { opponentHas: { types: SPIRIT } })]),
    onAttack(L23, [draw()]),
  ],
  // BS35-C010 แอทแท็คสเต็ปของเรา: ขณะตัวนี้มีโซลคอร์ สปิริตเผ่า [มังกรดิน] ของเรา (รวมตัวนี้) ถูกป้องกัน = คอร์ไลฟ์ลงรีเสิร์ฟ
  'มังกรดาบคลั่ง ไดนาซอร์ด': [
    { kind: 'trigger', on: 'allyBlocked', subject: { family: EARTH_DRAGON }, levels: ALL3, ownTurnOnly: true, attackStepOnly: true, if: soulOnSelf, steps: [{ do: 'opponentLifeToReserve', count: 1 }] },
    onAttack(L23, [{ do: 'mustBlock' }]),
  ],
  // BS35-M011 L2 ระหว่าง Seal [เมื่อโจมตี]: ไลฟ์คู่แข่งลดลง (ระหว่างที่ตัวนี้โจมตีอยู่) = ฟื้นสภาพ
  'ม้าศึกลำดับที่ห้า ซาราเบลด': [
    onSummon(ALL2, [{ do: 'opponentTotalBp', maxTotal: 20000, action: 'destroy', filter: { types: SPIRITISH } }]),
    { kind: 'trigger', on: 'oppLifeLost', levels: L2, if: { all: [sealed, { selfAttacking: true }] }, steps: [{ do: 'refreshSelf' }] },
  ],
  // BS35-M067 อิมาจินเบรฟ
  เทพมารมังกรยุทธ์: [
    { kind: 'cannotAttack', levels: [1] },
    // [รวมร่างขวา] ในเทิร์นนี้ สปิริตเผ่า [มังกรยุทธ์] ของเรา 1 ตัว BP+5000 · คอสต์ (บนสนาม) ตั้งแต่ 10 = เจ็มแดง +1 ด้วย
    { kind: 'trigger', on: 'attack', levels: [], steps: [{ do: 'buffChosen', amount: 5000, ally: true, filter: { types: SPIRIT, family: BUDRAGON }, symbol: 'red', symbolIfMinCost: 10 }] },
    // [รวมร่างซ้าย] เทิร์นละ 1 ครั้ง สามารถอัญเชิญการ์ดสปิริตเผ่า [มังกรยุทธ์] ในแทรชโดยไม่จ่ายคอสต์
    {
      kind: 'trigger',
      on: 'attack',
      levels: [],
      steps: [
        may('อัญเชิญการ์ดสปิริตเผ่า [มังกรยุทธ์] ในแทรช 1 ใบโดยไม่จ่ายคอสต์', [{ do: 'markOnce', key: 'bs26-budragon-imagine' }, { do: 'summonFromTrashFree', filter: { types: SPIRIT, family: BUDRAGON } }], {
          all: [{ trashHas: { types: SPIRIT, family: BUDRAGON } }, { usedFewerThan: { key: 'bs26-budragon-imagine', max: 1 } }],
        }),
      ],
    },
  ],
  // BS35-C073
  'No.7 เกาะกู๊ดลัค': [
    { kind: 'staticBp', levels: ALL2, if: ownAttackStep, scope: { own: { types: SPIRIT, family: BEAST } }, amount: 3000 },
    { kind: 'oppLifeToVoid', levels: L2, if: { all: [sealed, ownAttackStep] } },
  ],
  // BS35-C074
  ภูเขาที่คล้ายภูเขาบ้านเกิด: [
    { kind: 'handCostDelta', levels: ALL2, filter: { types: SPIRIT, family: BUDRAGON }, delta: -1, ownMainStepOnly: true },
    { kind: 'trigger', on: 'lifeLost', levels: L2, oppTurnOnly: true, attackStepOnly: true, steps: [{ do: 'trashSoulToAlly', filter: { types: SPIRIT, family: BUDRAGON } }] },
  ],
  // BS35-C085 "สปิริต BP ไม่เกิน 3000 ทั้งหมด" = ของผู้เล่นทุกคน
  ดราโกเฟลม: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'ทำลายสปิริต BP ไม่เกิน 3000 ทั้งหมด (ทั้งของเราและคู่แข่ง)', steps: [{ do: 'destroyAllOpponent', filter: { types: SPIRIT, maxBp: 3000 }, bothSides: true }] },
            { label: 'ทำลายเบรฟของสปิริตรวมร่างของคู่แข่ง 1 ใบ', if: { opponentHas: { hasBraves: true } }, steps: [{ do: 'destroyOpponentBrave' }] },
          ],
        },
      ],
    },
  ],
  // BS35-C086
  เอ็มเพอเรอร์ดรอว์: [
    {
      kind: 'magic',
      timing: 'main',
      steps: [
        draw(2),
        when({ paidWithSoul: true }, [may('เปิดการ์ดจากบนสุดเด็ค 2 ใบ: นำการ์ดสปิริตเผ่า [เจ้าสมิง] ทั้งหมดในนั้นขึ้นมือ', [{ do: 'revealTakeAll', count: 2, filter: { types: SPIRIT, family: BEAST } }], { deckAtLeast: 1 })]),
      ],
    },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 3000, filter: { types: SPIRIT } }] },
  ],
  // BS35-C087 ใช้ในเมนสเต็ปไม่ได้
  หอกเพลิงระเบิดพลัง: [
    {
      kind: 'magic',
      timing: 'flash',
      notMain: true,
      steps: [
        {
          do: 'refreshSpiritBrave',
          filter: { family: SWORD },
          then: { do: 'braveFieldOntoUltimate', filter: {}, hostFilter: { types: SPIRIT, family: LORD }, hostOptional: true, then: [{ do: 'trashCoresToSelf', toChosen: true }] },
        },
      ],
    },
  ],
  // BS35-X01
  'ปรมาจารย์วิญญาณ บุเกชะ-ดราก้อน': [
    {
      kind: 'trigger',
      on: 'ownAttackStepStart',
      levels: ALL3,
      steps: [{ do: 'trashCoresSpread', filter: { types: SPIRIT, family: BUDRAGON }, upTo: true, ifSelfGot: [destroy(NEXUS)] }],
    },
    {
      kind: 'activated',
      levels: L23,
      timing: 'attackFlash',
      attackStep: 'own',
      label: 'จ่ายคอสต์ 1: ทำลายสปิริต BP ไม่เกิน 6000 / จ่ายด้วยโซลคอร์: ไม่เกิน 12000',
      // กดใช้ได้เฉพาะเมื่อมีทางเลือกที่ทำได้จริง (ไม่งั้นเล่นฉากแล้วไม่ถามอะไร)
      if: { any: [{ opponentHas: { types: SPIRIT, maxBp: 6000 } }, { all: [soulUsable, { opponentHas: { types: SPIRIT, maxBp: 12000 } }] }] },
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'จ่ายคอสต์ 1: ทำลายสปิริต BP ไม่เกิน 6000 ของคู่แข่ง 1 ตัว', if: { opponentHas: { types: SPIRIT, maxBp: 6000 } }, steps: [{ do: 'payBurstTax', cost: 1, label: 'จ่ายคอสต์ 1 เพื่อทำลายสปิริต BP ไม่เกิน 6000 ของคู่แข่ง 1 ตัว', then: [destroy({ types: SPIRIT, maxBp: 6000 })] }] },
            {
              label: 'จ่ายคอสต์ 1 ด้วย (โซลคอร์): ทำลายสปิริต BP ไม่เกิน 12000 ของคู่แข่ง 1 ตัว',
              if: { all: [soulUsable, { opponentHas: { types: SPIRIT, maxBp: 12000 } }] },
              steps: [{ do: 'payBurstTax', cost: 1, soul: true, label: 'จ่ายคอสต์ 1 ด้วย (โซลคอร์) เพื่อทำลายสปิริต BP ไม่เกิน 12000 ของคู่แข่ง 1 ตัว', then: [destroy({ types: SPIRIT, maxBp: 12000 })] }],
            },
            NO,
          ],
        },
      ],
    },
  ],
  // BS35-XCP01
  'มังกรจักรพรรดิหยก ไดเทย์โอ': [
    onSummon(ALL3, [may('เปิดการ์ดจากบนสุดเด็ค 12 ใบ: อัญเชิญการ์ดสปิริตเผ่า [จักรพรรดิเทพ] ในนั้นโดยไม่จ่ายคอสต์ได้ตามต้องการ', [{ do: 'revealSummon', count: 12, filter: { types: SPIRIT, family: EMPEROR }, max: null, rest: 'bottom' }], { deckAtLeast: 1 })]),
    onAttack([3], [{ do: 'destroyChosenOpponent', filter: { types: SPIRITISH }, count: 1, per: { allies: { types: SPIRIT, family: EMPEROR } } }]),
  ],
  // BS35-XX02
  'จอมมารสวรรค์ ก็อด-เซคส์ -รูปแบบจุดจบ-': [
    // การ์ดในมือ: Flash แอทแท็คสเต็ปของผู้เล่นทุกคน สลับกับ "ก็อด-เซคส์" บนสนาม (ไม่ใช่การอัญเชิญ)
    {
      kind: 'activated',
      zone: 'hand',
      levels: [],
      timing: 'attackFlash',
      attackStep: 'any',
      label: 'สลับกับ "ก็อด-เซคส์" ของเราบนสนาม',
      if: { allyHas: { types: SPIRIT, nameIncludes: ['ก็อด-เซคส์'] } },
      steps: [{ do: 'swapFromHand', filter: { types: SPIRIT, nameIncludes: ['ก็อด-เซคส์'] } }],
    },
    // L3 เทิร์นของเรา: สปิริตทั้งหมดของเราไม่รับผลเอฟเฟกต์สปิริต/เมจิคของคู่แข่ง
    { kind: 'effectImmune', levels: [3], if: { not: { oppTurn: true } }, scope: { own: { types: SPIRIT } }, types: ['spirit', 'magic'] },
    // Lv3 เทิร์นของเรา: Six Heaven Rush เจ็มของเรามีครบ 6 สี = เจ็มของสปิริตเราที่กำลังโจมตีกลายเป็น 6 สี สีละ 1 เม็ด
    // (การ์ดจริง: อยู่ใต้หัว Lv3『自分のターン』 · เดิมเขียน Lv1–3 ผิด · ผู้เล่นรายงาน 86.8.13)
    {
      kind: 'symbolOverrideAllies',
      levels: [3],
      if: { all: [{ ownGemColorsAtLeast: 6 }, { not: { oppTurn: true } }] },
      filter: { types: SPIRIT, attacking: true },
      color: 'red',
      count: 6,
      colors: ['red', 'purple', 'green', 'white', 'yellow', 'blue'],
    },
  ],
  // ---------------------------------------------------------------- ขาว
  // BS35-C034 ไม่มีเอฟเฟกต์
  'บลิทซ์-แรคคูน': [],
  // BS35-C035 "ต้องโจมตีเป็นตัวแรกของสเต็ปนี้ถ้าทำได้" = forceAttackChosen (ไม่ต้องโจมตีมาที่การ์ดนี้)
  'ชิลด์-สคิวรอล': [onBlock(ALL2, [{ do: 'buffSelf', amount: 4000, untilBattleEnd: true }]), forceAttackAtOppStart(L2)],
  // BS35-C036
  'ทหารจักรกลลำดับที่สอง เมเชีย': [
    forceAttackAtOppStart(ALL3),
    { kind: 'blockWhileExhausted', levels: L23 },
    { kind: 'staticBp', levels: L23, if: sealed, scope: { self: true }, amount: 6000 },
  ],
  // BS35-C037
  บิ๊กฮอร์นการ์ด: [
    { kind: 'trigger', on: 'oppAttack', levels: ALL2, steps: [{ do: 'refreshSelf' }] },
    onBlock(ALL2, [{ do: 'buffSelf', amount: 5000, untilBattleEnd: true }]),
    ultraShield(L2, ['purple', 'blue']),
  ],
  // BS35-C038 ถูกทำลายโดยคู่แข่ง: อัญเชิญ (จ่ายคอสต์) ร่างโหมดสมิงจักรกลจากมือ/แทรช
  'มนุษย์จักรกลลำดับที่หก ไอเบลิกเซน': [
    onSummon(ALL2, [{ do: 'bounceOpponent', filter: { types: SPIRIT } }, when({ paidWithSoul: true }, [{ do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT, color: 'white' } }])]),
    { kind: 'trigger', on: 'destroyedByOpponent', levels: L2, steps: [summonNamedHandOrTrash(IBELIX_BEAST)] },
  ],
  // BS35-C039
  [IBELIX_BEAST]: [
    onSummon(ALL2, [{ do: 'bounceOpponent', filter: { types: SPIRIT } }]),
    { kind: 'extraSymbol', levels: ALL2, if: sealed, color: 'white', count: 1 },
    { kind: 'trigger', on: 'destroyedByOpponent', levels: L2, steps: [summonNamedHandOrTrash(IBELIX)] },
  ],
  // BS35-R040
  'ทหารจักรกลลำดับที่สี่ เมนด์-วูล์ฟ': [
    { kind: 'trigger', on: 'oppAttack', levels: ALL3, steps: [{ do: 'voidCore', to: 'self', count: 1 }] },
    { kind: 'blockWhileExhausted', levels: L23, allies: { types: SPIRIT, families: [MACHINE_MAN, MACHINE_BEAST] } },
    ultraShield([3], ['red', 'white', 'yellow']),
  ],
  // BS35-R041 Six Heaven Rush: เจ็ม 5 สีขึ้นไป = "ก็อด-เซคส์" ตัวอื่นของเราไม่ถูกป้องกัน (ทั้งสปิริตและอัลติเมท)
  'จอมมารสวรรค์ ก็อด-เซคส์ -รูปแบบที่ห้า-': [
    [
      { kind: 'colorAlso', levels: ALL3, color: 'green' },
      { kind: 'colorAlso', levels: ALL3, color: 'yellow' },
      { kind: 'symbolAlsoColor', levels: ALL3, color: 'green' },
      { kind: 'symbolAlsoColor', levels: ALL3, color: 'yellow' },
    ],
    {
      kind: 'trigger',
      on: ['attack', 'block'],
      levels: L23,
      steps: [{ do: 'atBattleEnd', steps: [when({ usedFewerThan: { key: 'bs26-gz5-refresh', max: 1 } }, [{ do: 'markOnce', key: 'bs26-gz5-refresh' }, { do: 'refreshSelf' }])] }],
    },
    // Lv2/Lv3 เมื่อโจมตี/ป้องกัน: Six Heaven Rush เจ็ม 5 สี = ในเทิร์นนี้ "ก็อด-เซคส์" ตัวอื่นของเราไม่ถูกป้องกัน
    // (การ์ดจริง: อยู่ใต้หัว『このスピリットのアタック/ブロック時』 · เดิมเป็นความสามารถถาวร Lv1–3 = ผิด · ผู้เล่นรายงาน 86.8.13)
    // ทำงานแล้ว = จดเครื่องหมายเทิร์นนี้ (ชื่อการ์ด) → ความสามารถถาวรด้านล่างอ่านเครื่องหมาย
    [
      { kind: 'trigger', on: ['attack', 'block'], levels: L23, steps: [when({ ownGemColorsAtLeast: 5 }, [{ do: 'markOnce', key: '@bs26-gz5-rush' }])] },
      { kind: 'alliesUnblockableBy', levels: ALL3, if: { not: { usedFewerThan: { key: '@bs26-gz5-rush', max: 1 } } }, filter: { types: SPIRIT, nameIncludes: ['ก็อด-เซคส์'] }, by: 'spirits', notSelf: true },
      { kind: 'alliesUnblockableBy', levels: ALL3, if: { not: { usedFewerThan: { key: '@bs26-gz5-rush', max: 1 } } }, filter: { types: SPIRIT, nameIncludes: ['ก็อด-เซคส์'] }, by: 'ultimates', notSelf: true },
    ],
  ],
  // BS35-C042
  'เครื่องรบสีคราม เรกินเลฟ': [
    onSummon(ALL2, [{ do: 'bounceOpponent', filter: { types: SPIRITISH } }, when({ paidWithSoul: true }, [{ do: 'bounceOpponent', filter: { types: SPIRITISH } }])]),
  ],
  // BS35-M043 เบิร์ส: สปิริตที่ถูกทำลาย (ต้นเหตุของเบิร์ส) เป็นสีขาว = นำกลับ 3 ตัว · หลังจากนั้นอัญเชิญตัวเองเสมอ
  'โชกุนเครื่องกล ไดกงเง็น': [
    { kind: 'burst', on: 'afterAllyDestroyedByOpponent', steps: [when({ subjectIs: { color: 'white' } }, [{ do: 'bounceOpponent', filter: { types: SPIRITISH }, count: 3 }]), { do: 'summonThisFree' }] },
    { kind: 'trigger', on: 'oppEndStep', levels: L2, if: { noLifeDamageThisTurn: true }, steps: [{ do: 'voidCore', to: 'ally', count: 1 }, draw()] },
  ],
  // BS35-R044
  'ทหารจักรกลวิ่งลำดับที่แปด คิงชีต้า': [
    { kind: 'burst', soul: true, on: 'afterOpponentAttack', steps: [{ do: 'summonThisFree' }] },
    // ถูกทิ้งจากเด็คโดยเอฟเฟกต์ของกลอเรียส-ชีพของเรา (การ์ดอยู่ในแทรช)
    {
      kind: 'trigger',
      on: 'milledAny',
      zone: 'trash',
      subject: { names: [GLORIOUS_SHEEP] },
      levels: [],
      steps: [
        may('นำสปิริตของคู่แข่ง 1 ตัวกลับขึ้นมือ', [{ do: 'bounceOpponent', filter: { types: SPIRIT } }], { opponentHas: { types: SPIRIT } }),
        may('อัญเชิญการ์ดนี้โดยไม่จ่ายคอสต์', [{ do: 'summonThisFree' }]),
      ],
    },
    onBlock([3], [{ do: 'atBattleEnd', steps: [{ do: 'opponentLifeToReserve', count: 1 }, { do: 'refreshSelf' }] }]),
  ],
  // BS35-R070 อิมาจินเบรฟ
  เทพมารเครื่องกล: [
    { kind: 'cannotAttack', levels: [1] },
    // [รวมร่างขวา] จั่ว 1 · สปิริตของเราที่มี Ultra Shield เสื่อมสภาพอยู่ = ทำลาย ≤5000 ด้วย
    {
      kind: 'trigger',
      on: ['attack', 'block'],
      levels: [],
      steps: [draw(), when({ allyHas: { types: SPIRIT, hasUltraShield: true, state: 'exhausted' } }, [destroy({ types: SPIRIT, maxBp: 5000 })])],
    },
    // [รวมร่างซ้าย] Ultra Shield : ม่วง/เหลือง (ผู้รวมร่าง)
    { kind: 'effectImmune', levels: [], scope: 'self', colors: ['purple', 'yellow'], types: SHIELD_TYPES },
  ],
  // BS35-C079
  'No.44 บิ๊กมินิท': [
    { kind: 'trigger', on: 'oppReturnedToHand', levels: ALL2, if: { attackStep: true }, steps: [{ do: 'voidCore', to: 'ally', count: 1 }] },
    // "สปิริตรวมร่างทั้งหมดของเรา" = สปิริตเท่านั้น (อัลติเมทรวมร่างไม่ได้ Shield · ตรวจการ์ดภาค Double Drive 2026-12-14)
    { kind: 'effectImmune', levels: L2, if: sealed, scope: { own: { types: SPIRIT, hasBraves: true } }, colors: ['white'], types: SHIELD_TYPES },
  ],
  // BS35-C080
  'นครกำแพงเมือง วอลชีพส์': [
    { kind: 'extraSteps', levels: ALL2, if: { allyHas: { types: SPIRIT, color: 'white', families: [EMPEROR, CROWN] } }, steps: ['draw'], once: 'turn' },
    // "การ์ดสปิริต" ที่ถูกทิ้ง = ประเภทสปิริตเท่านั้น (SPIRIT ของไฟล์นี้รวมเบรฟ = เคยอัญเชิญเทพมารขาว (เบรฟ) ได้ · Forum 2026-12-23)
    { kind: 'trigger', on: 'ownDeckMilled', levels: L2, oppTurnOnly: true, milled: { types: ['spirit'] }, steps: [{ do: 'summonFromTrashFree', filter: { types: ['spirit'] }, fromMilled: true }] },
  ],
  // BS35-C094 บรรทัด 1 = trigger ในแทรช (เอนด์สเต็ปของเรา) · บรรทัด 2 = ใช้จากมือเมื่อเริ่มแอทแท็คสเต็ปของคู่แข่ง (จ่ายคอสต์ ทำเอฟเฟกต์ [Flash])
  มาจิกโรป: [
    { kind: 'trigger', on: 'endStep', zone: 'trash', levels: [], ownTurnOnly: true, if: { allyHas: { types: SPIRIT, families: [EMPEROR, CROWN] } }, steps: [{ do: 'returnFromTrash', filter: { names: ['มาจิกโรป'] } }] },
    { kind: 'trigger', on: 'oppAttackStepStart', zone: 'hand', levels: [], steps: [{ do: 'payToUseCounter', magicFlash: true }] },
    { kind: 'magic', timing: 'flash', spiritsOnly: false, steps: [{ do: 'forceAttackChosen', noHolder: true }] },
  ],
  // BS35-C095
  ชีพวอล: [
    { kind: 'burst', on: 'afterLifeLost', steps: [{ do: 'bounceOpponent', filter: { types: SPIRITISH, noBraves: true } }, { do: 'payToUseFlash' }] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'endAttackStepAfterBattle' }] },
  ],
  // BS35-R096
  ดรีมสแลช: [
    { kind: 'magic', timing: 'flash', steps: [{ do: 'bounceOpponent', filter: { types: SPIRITISH } }, { do: 'refreshChosenAlly', filter: { types: SPIRIT }, if: sealed }] },
  ],
  // BS35-X04
  [GLORIOUS_SHEEP]: [
    onAttack(ALL3, [may('Seal: นำ (โซลคอร์) ของสปิริตนี้ไปวางที่ไลฟ์', [{ do: 'seal', from: 'self' }], soulOnSelf)]),
    // แอทแท็คสเต็ปของคู่แข่ง: ไลฟ์จะลดโดยคู่แข่ง = ทิ้งเด็ค 6 ใบแทนได้ (ถามตอนการโจมตีทำให้ไลฟ์ลด / เอฟเฟกต์ส่งคอร์ไลฟ์)
    { kind: 'lifeLossMillGuard', levels: ALL3, if: { all: [{ oppTurn: true }, { attackStep: true }] }, count: 6 },
    // ระหว่าง Seal + แอทแท็คสเต็ปของคู่แข่ง: ไม่รับผลเอฟเฟกต์ของคู่แข่ง (ทุกสี ทุกประเภท)
    { kind: 'effectImmune', levels: ALL3, if: { all: [sealed, { oppTurn: true }, { attackStep: true }] }, scope: 'self' },
    onAttack(L23, [{ do: 'unblockableThisTurn', filter: { types: SPIRIT, families: [EMPEROR, CROWN] } }], sealed),
  ],
  // ---------------------------------------------------------------- ม่วง
  // BS35-C012
  เอ็กโซสเนค: [{ kind: 'trigger', on: ['destroyedByOpponent', 'depletedByOpponent'], levels: ALL2, steps: [destroy({ types: SPIRIT, minCores: 1, maxCores: 1 })] }],
  // BS35-C014 จ่ายด้วยโซลคอร์ = นำเบรฟ [อิมาจิน] จากแทรชขึ้นมือ "แทน" การจั่ว
  'โจรผู้กล้า เมลคริโอ': [onSummon(ALL3, [when({ paidWithSoul: true }, [{ do: 'returnFromTrash', filter: { types: ['brave'], family: IMAGINE } }], [draw()])])],
  // BS35-R015 ทิ้งเด็ค 3 ใบได้ (เลือก) · หลังจากนั้นนำเบรฟ / สปิริตสีม่วงที่ไม่ใช่ใบนี้ขึ้นมือ (บังคับถ้ามี)
  'นักเวทแห่งความโกลาหล อมาร์ดี': [
    onSummon(ALL2, [
      may('ทิ้งการ์ด 3 ใบจากบนสุดเด็คเรา', [{ do: 'millSelf', count: 3 }], { deckAtLeast: 1 }),
      { do: 'returnFromTrash', filter: { anyOf: [{ types: ['brave'] }, { types: ['spirit'], color: 'purple', excludeNames: ['นักเวทแห่งความโกลาหล อมาร์ดี'] }] } },
    ]),
  ],
  // BS35-C016
  เมทัลโบนดราก้อน: [
    onAttack(ALL3, [designate({ types: SPIRIT, minCores: 2 })]),
    onAttack(L23, [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT } }, { do: 'ifDepleted', steps: [draw()] }]),
  ],
  // BS35-C017 ไม่มีเอฟเฟกต์
  เซเบิลสเนค: [],
  // BS35-R018 L1 = เอฟเฟกต์ "เมื่อสูญสลาย/ถูกทำลายโดยคู่แข่ง" ของสปิริตเรา 1 อย่าง (เลือก · ไม่ต้องถูกทำลาย)
  'มังกรอัศวินมรณะ เกรย์ซัส': [
    onAttack(ALL3, [{ do: 'triggerAllyDeathEffect' }]),
    { kind: 'trigger', on: 'allyAttack', subject: { card: { hasBraves: true } }, levels: L23, if: braved, steps: [{ do: 'opponentRandomDiscard', count: 1 }] },
  ],
  // BS35-C019
  'งูศักดิ์สิทธิ์ อัซซูเรีย': [onSummon(ALL2, [draw(), when({ paidWithSoul: true }, [{ do: 'removeOpponentCores', count: 2, filter: { types: SPIRITISH } }])])],
  // BS35-C020 ในแทรชถือว่ามีคอสต์ 3 · ต่อสปิริต [วิญญาณสมิง] ในแทรช: คอร์ 1 เม็ดจากสปิริต/อัลติเมทคู่แข่ง (ตัวละครั้ง เลือกเป้าทีละเม็ด)
  กิเลนควันม่วง: [
    { kind: 'trashCost', cost: 3 },
    onSummon(ALL3, [{ do: 'removeOpponentCores', count: 1, per: { trashCards: { types: SPIRIT, family: SPIRIT_BEAST } }, filter: { types: SPIRITISH } }]),
  ],
  // BS35-M021 L1: ถูกทำลาย/สูญสลายโดยคู่แข่ง (การ์ดรอลงแทรช) → สามารถส่งคอร์คู่แข่ง 1 เม็ดไปวอยด์ เพื่อคงอยู่ในรูปแบบฟื้นสภาพ + คอร์วอยด์ 1 เม็ด
  'มังกรนรก ซอน-ซาร์ก': [
    {
      kind: 'trigger',
      on: ['destroyedByOpponent', 'depletedByOpponent'],
      levels: ALL3,
      steps: [
        // กติกา 07 ข้อ 4: โซลคอร์ไม่ถูกนำไปวอยด์ → ต้องมีคอร์ที่ไม่ใช่โซลคอร์ (เดิมนับโซลคอร์ = ตัวเลือกโผล่ ส่งคอร์ไม่ได้แต่ยังคงอยู่ · ผู้เล่นรายงาน 86.9.2)
        // "เมื่อเป็นเช่นนั้น" = คงอยู่เฉพาะเมื่อส่งคอร์ไปวอยด์ได้จริง (Shield ฯลฯ)
        may('นำคอร์ 1 เม็ดบนสปิริตของคู่แข่งไปวอยด์: คงอยู่บนฟิลด์ในรูปแบบฟื้นสภาพ (+คอร์วอยด์ 1 เม็ด)', [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT }, to: 'void' }, { do: 'ifCoresRemoved', steps: [{ do: 'staySelfFromWaiting', voidCores: 1 }] }], {
          opponentHas: { types: SPIRIT, minNormalCores: 1 },
        }),
      ],
    },
    { kind: 'trigger', on: 'attack', levels: L23, if: braved, steps: [{ do: 'opponentClearsOwnCores', filter: { types: SPIRITISH } }] },
  ],
  // BS35-R022 Catalyze ม่วง/เหลือง/ฟ้า · หลังจากเบิร์สนั้น นำเมจิคสีม่วงในแทรชขึ้นมือ
  'อสูรหยินหยาง ซึจิมิคาโดะ': [
    { kind: 'burst', soul: true, on: 'afterLifeLost', steps: [{ do: 'summonThisFree' }] },
    onAttack(L23, [
      {
        do: 'chooseOne',
        if: { any: [{ catalyzable: 'purple' }, { catalyzable: 'yellow' }, { catalyzable: 'blue' }] },
        options: [
          {
            label: 'ส่ง (โซลคอร์) ลงแทรช: [Catalyze] สั่งใช้โซลเบิร์สสีม่วง/เหลือง/ฟ้า',
            steps: [{ do: 'soulToTrash' }, { do: 'catalyze', colors: ['purple', 'yellow', 'blue'], then: [{ do: 'returnFromTrash', filter: { types: ['magic'], color: 'purple' } }] }],
          },
          NO,
        ],
      },
    ]),
  ],
  // BS35-C068 อิมาจินเบรฟ (ไม่มีเอฟเฟกต์รวมร่าง)
  เทพมารภูตรับใช้: [{ kind: 'cannotAttack', levels: [1] }],
  // BS35-C075
  'No.4 พาเลซคาสเซิล': [
    { kind: 'trigger', on: 'allyDestroyed', subject: { families: [CURSE_DEMON, SPIRIT_BEAST] }, levels: ALL2, ownTurnOnly: true, attackStepOnly: true, steps: [draw()] },
    { kind: 'trigger', on: 'endStep', levels: L2, ownTurnOnly: true, if: { soulInTrash: true }, steps: [may('เซ็ทการ์ดสปิริตที่มี Soul Burst ในแทรชเป็นเบิร์ส', [{ do: 'setBurstFromTrash', filter: { types: ['spirit'], hasSoulBurst: true } }], { trashHas: { types: ['spirit'], hasSoulBurst: true } })] },
  ],
  // BS35-C076
  เทือกเขาซากมังกร: [
    { kind: 'soulPaysTwo', levels: ALL2, family: DEATH_DRAGON },
    { kind: 'trigger', on: 'allyBraveDestroyedByOpponent', levels: L2, ownTurnOnly: true, attackStepOnly: true, steps: [{ do: 'subjectToHand' }] },
  ],
  // BS35-C088
  รีเทิร์นสโมค: [
    { kind: 'magic', timing: 'main', steps: [when({ paidWithSoul: true }, [{ do: 'summonFromTrashFree', filter: { types: SPIRIT, maxCost: 6 } }], [{ do: 'summonFromTrashFree', filter: { types: SPIRIT, maxCost: 4 } }])] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 3000, filter: { types: SPIRIT } }] },
  ],
  // BS35-C089
  คริสตัลเบรก: [{ kind: 'magic', timing: 'flash', steps: [{ do: 'destroyAllOpponent', filter: { types: SPIRITISH, minCores: 1, maxCores: 1 } }] }],
  // BS35-R090 ตัวละ 3 เม็ด (1 + oppExtra 2) เฉพาะที่เสื่อมสภาพของคู่แข่ง
  อเมทิสต์ไรดีน: [{ kind: 'magic', timing: 'flash', steps: [{ do: 'coresOffEverySpirit', opponentOnly: true, oppExtra: 2, filter: { types: SPIRITISH, state: 'exhausted' } }] }],
  // BS35-X02
  'หกมหาเวทนรก ดีเอส-เรย์ส': [
    { kind: 'oppMagicCoreTax', levels: ALL3, count: 4 },
    {
      kind: 'trigger',
      on: 'attack',
      levels: L23,
      if: braved,
      steps: [
        when(
          { selfBraveHas: { family: IMAGINE } },
          [{ do: 'removeOpponentCores', count: 6, filter: { types: SPIRIT }, to: 'trash' }],
          [{ do: 'removeOpponentCores', count: 3, filter: { types: SPIRIT } }],
        ),
      ],
    },
  ],
  // ---------------------------------------------------------------- เขียว
  // BS35-C023 (ไม่จำกัดสเต็ป)
  ชิกเก้นไนท์: [{ kind: 'handCostDelta', levels: ALL2, filter: { types: SPIRIT, color: 'green', family: EMPEROR }, delta: -1 }],
  // BS35-C024 แยกเบรฟ 1 ใบของคู่แข่ง (เจ้าของเบรฟจัดคอร์เองตามกติกาแยกร่าง)
  'ปีศาจวายุ ทาชิงิ': [{ kind: 'quick' }, onSummon(ALL2, [{ do: 'separateOpponentBraves', one: true }])],
  // BS35-C025 จ่ายด้วยโซลคอร์ = คอร์วอยด์บนตัวนี้ "แทน" การเสื่อมสภาพ
  'อัศวินลำดับที่สี่ ชวาลิเย่ร์': [onSummon(ALL2, [when({ paidWithSoul: true }, [{ do: 'voidCore', to: 'self', count: 1 }], [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT, maxBp: 5000 } }])])],
  // BS35-C026 (การ์ดไทยทางการ) คู่แข่งอัญเชิญด้วยเอฟเฟกต์ (ทุกสเต็ป) การ์ดสปิริตที่ "ไม่ใช่สีเขียวเพียงสีเดียว" = เสื่อมสภาพ (หลายสีที่มีเขียวก็โดน)
  'สาวกลำดับที่สิบ ยูริคาโมะ': [
    { kind: 'summonExhausted', levels: ALL2, filter: { types: ['spirit'], anyOf: [{ notColors: ['green'] }, { minColors: 2 }] }, opponentOnly: true, byEffectOnly: true, anyStep: true },
    { kind: 'trigger', on: ['attack', 'block'], levels: ALL2, steps: [{ do: 'voidCore', to: 'self', count: 1 }] },
  ],
  // BS35-R027
  ซิลฟีดฮัสกี้: [
    onSummon(ALL2, [{ do: 'exhaustAllOpponent', filter: { types: SPIRIT, maxCost: 4 } }]),
    { kind: 'trashLock', levels: ALL2, opponentOnly: true, filter: { types: ['spirit'] } },
  ],
  // BS35-R028 ถูกทำลายโดยคู่แข่ง (ไม่รวมสูญสลาย): อัญเชิญ [วายุนินจา] จากมือได้ → อัญเชิญได้ = คงอยู่ในรูปแบบฟื้นสภาพ
  'นินจาพเนจร แมนทิสโรว์': [
    {
      kind: 'trigger',
      on: 'destroyedByOpponent',
      levels: ALL3,
      steps: [
        may('อัญเชิญการ์ดสปิริตเผ่า [วายุนินจา] ในมือ 1 ใบโดยไม่จ่ายคอสต์: สปิริตนี้คงอยู่ในรูปแบบฟื้นสภาพ', [{ do: 'summonFromHandFree', filter: { types: SPIRIT, family: NINJA }, then: [{ do: 'staySelfFromWaiting', voidCores: 0 }] }], {
          handHas: { types: SPIRIT, family: NINJA },
        }),
      ],
    },
    onAttack(L23, [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }]),
    onAttack(L23, [{ do: 'bounceAllOpponent', filter: { types: SPIRIT, state: 'exhausted' } }], braved),
  ],
  // BS35-R029
  // 「ボイドからコア1個をこのスピリットに置くことができる。そうしたとき、相手のスピリット1体を疲労させる」: วางคอร์ได้เสมอ (คู่แข่งไม่มีสปิริตให้เสื่อมสภาพก็วางได้ · ผู้เล่นรายงาน 86.10.2 · เดิมแปลเป็น "เพื่อ" = ต้องมีเป้าก่อน)
  'อัศวินลำดับที่สอง ยูรอส-ฟัลคอน': [
    onAttack(ALL2, [may('นำคอร์จากวอยด์ 1 เม็ดวางบนสปิริตนี้: เสื่อมสภาพสปิริตของคู่แข่ง 1 ตัว', [{ do: 'voidCore', to: 'self', count: 1 }, { do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }])]),
    [
      { kind: 'opponentNoRefresh', levels: L2, filter: { types: SPIRIT, maxCost: 2 }, anyRefresh: true },
      { kind: 'opponentNoBlock', levels: L2, if: sealed, filter: { types: SPIRIT, maxCost: 2 } },
    ],
  ],
  // BS35-C030 ตัวที่ต่อสู้อยู่ถูกทำลาย/สูญสลาย = ถามว่าจะนำโซลคอร์ลงแทรช เพื่อคอร์ไลฟ์ 2 เม็ด
  'นักดาบเปลือกแข็ง ลามินิเฟนเซอร์': [onAttack(ALL3, [{ do: 'lifeOnBattlerGone', amount: 2, to: 'reserve', soulCost: true }])],
  // BS35-M031
  'อัศวินลำดับที่แปด วาน-อีเกิล': [
    { kind: 'trigger', on: 'allyAttack', subject: { family: CLAW }, levels: ALL2, if: sealed, steps: [{ do: 'battleNoBurst' }] },
    {
      kind: 'trigger',
      on: ['attack', 'block'],
      levels: ALL2,
      steps: [{ do: 'atBattleEnd', steps: [when({ usedFewerThan: { key: 'bs26-van-eagle', max: 1 } }, [{ do: 'markOnce', key: 'bs26-van-eagle' }, { do: 'refreshSelf' }])] }],
    },
    { kind: 'trigger', on: ['attack', 'block'], levels: L2, steps: [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }] },
  ],
  // BS35-C032 ไม่มีเอฟเฟกต์
  โฟโรโฟโร: [],
  // BS35-C033 การ์ดในมือ: ระหว่าง Seal Flash แอทแท็คสเต็ป อัญเชิญตัวเองไม่จ่ายคอสต์
  'ต้นไม้นกยักษ์ เอนเชียนท์-โมอา': [
    { kind: 'activated', zone: 'hand', levels: [], timing: 'attackFlash', attackStep: 'any', label: 'อัญเชิญการ์ดนี้โดยไม่จ่ายคอสต์ (ระหว่าง Seal)', if: sealed, steps: [{ do: 'summonThisFree' }] },
  ],
  // BS35-C069 อิมาจินเบรฟ
  เทพมารนินจา: [
    { kind: 'cannotAttack', levels: [1] },
    { kind: 'trigger', on: 'attack', levels: [], steps: [may('อัญเชิญการ์ดสปิริตเผ่า [วายุนินจา] ในมือ 1 ใบโดยไม่จ่ายคอสต์', [{ do: 'summonFromHandFree', filter: { types: SPIRIT, family: NINJA } }], { handHas: { types: SPIRIT, family: NINJA } })] },
    {
      kind: 'trigger',
      on: 'attack',
      levels: [],
      steps: [{ do: 'chooseOne', options: [{ label: 'เราจั่วการ์ด 1 ใบ', steps: [draw()] }, { label: 'ทำลายเน็กซัสของคู่แข่ง 1 ใบ', if: { opponentHas: NEXUS }, steps: [destroy(NEXUS)] }] }],
    },
  ],
  // BS35-C077 ผู้เล่นทุกคน (ทุกสเต็ป)
  'No.33 ฮิลเมาเทน': [
    { kind: 'summonExhausted', levels: ALL2, filter: { types: ['spirit'], maxCost: 4, notFamilies: [CLAW] }, anyStep: true },
    { kind: 'trigger', on: 'allyWonBattle', levels: L2, if: sealed, ownTurnOnly: true, attackStepOnly: true, subject: { family: CLAW, types: SPIRIT, spiritVictimsOnly: true }, steps: [{ do: 'opponentLifeToReserve', count: 1 }] },
  ],
  // BS35-R078 L2: คู่แข่งจั่วด้วยเอฟเฟกต์ของสปิริต (ต่อใบ)
  ต้นปีกสวรรค์เหนือเมฆขาว: [
    onSummon(ALL2, [{ do: 'voidCore', to: 'reserve', count: 1 }, when({ allyHas: { types: SPIRIT, family: CLAW } }, [{ do: 'voidCore', to: 'reserve', count: 1 }])]),
    { kind: 'trigger', on: 'oppDrew', levels: L2, subject: { sourceTypes: ['spirit', 'brave'] }, steps: [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }] },
  ],
  // BS35-C091
  พาวเวอร์ออฟวินด์: [{ kind: 'magic', timing: 'flash', steps: [when(sealed, [{ do: 'buffAllies', amount: 10000 }], [{ do: 'buffAllies', amount: 3000 }])] }],
  // BS35-C092
  แฟลปวิง: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        when(
          { paidWithSoul: true },
          [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }, { do: 'exhaustOpponent', count: 3, filter: { types: SPIRIT, maxCost: 4 } }],
          [{ do: 'chooseOne', options: [{ label: 'เสื่อมสภาพสปิริตของคู่แข่ง 1 ตัว', steps: [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }] }, { label: 'เสื่อมสภาพสปิริตคอสต์ไม่เกิน 4 ของคู่แข่ง 3 ตัว', steps: [{ do: 'exhaustOpponent', count: 3, filter: { types: SPIRIT, maxCost: 4 } }] }] }],
        ),
      ],
    },
  ],
  // BS35-C093
  เกลโรดฟินิช: [{ kind: 'magic', timing: 'flash', steps: [{ do: 'exhaustOpponent', count: 2, filter: { types: SPIRITISH } }, when(sealed, [{ do: 'bounceAllOpponent', filter: { types: SPIRITISH, state: 'exhausted' } }])] }],
  // BS35-X03 Soar: ในการต่อสู้นี้คู่แข่งป้องกันด้วยตัวที่เสื่อมสภาพได้ · จบการต่อสู้ จ่ายคอสต์ 1 = ฟื้นสภาพ
  [GALE_PHOENIX]: [
    onAttack(ALL2, [may('Seal: นำ (โซลคอร์) ของสปิริตนี้ไปวางที่ไลฟ์', [{ do: 'seal', from: 'self' }], soulOnSelf)]),
    onAttack(ALL2, [{ do: 'battleAllowExhaustedBlock' }, { do: 'atBattleEnd', steps: [when({ attackerOnField: true }, [{ do: 'payBurstTax', cost: 1, label: 'Soar: จ่ายคอสต์ 1 เพื่อให้สปิริตนี้ฟื้นสภาพ (ไม่จ่ายก็ได้)', then: [{ do: 'refreshSelf' }] }])] }], sealed),
    onAttack(L2, [{ do: 'buffSelf', amount: 5000, untilBattleEnd: true, per: { allies: { types: SPIRIT, families: [EMPEROR, CROWN] } } }]),
  ],
  // BS35-XX01
  'มังกรต้นกำเนิดแห่งพฤกษา วิริจิโอรัส': [
    onSummon(ALL3, [{ do: 'exhaustOpponent', count: 3, filter: { types: SPIRITISH }, lockGame: true }]),
    { kind: 'trigger', on: ['attack', 'block'], levels: L23, if: sealed, steps: [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRITISH }, lockGame: true }] },
    { kind: 'effectImmune', levels: [3], if: sealed, scope: 'self' },
  ],
  // ---------------------------------------------------------------- เหลือง
  // BS35-C045 Mealtiply (増食): สามารถเปิด 2 ใบ (+ เมาท์เทนแพร์) อัญเชิญสปิริตเผ่า [แปรรูป] คอสต์ไม่เกิน N 1 ใบ ไม่จ่ายคอสต์ · ที่เหลือทิ้ง
  'ฟรุตเซล สโตร-เบอร์รี่': [onSummon(ALL2, [mealtiply(2)])],
  // BS35-C046 "เมื่อถูกทำลาย" = ทุกสาเหตุ
  คูริน: [onSummon(ALL2, [mealtiply(3)]), { kind: 'trigger', on: 'destroyed', levels: ALL2, steps: [{ do: 'returnFromTrash', filter: { types: SPIRIT, family: FRUIT } }] }],
  // BS35-C047
  'ฟรุตเซล ริงโกสตาร์': [onSummon(ALL2, [mealtiply(4)])],
  // BS35-C049 ระหว่างที่สปิริตไม่มีข้อความเอฟเฟกต์ของเราอยู่ใน Lv สูงสุด: เจ็มกลายเป็นเหลือง 2 เม็ด (แอทแท็คสเต็ปของเรา)
  'เจ้าชายโยวไค คิดดราคิวล่า': [
    { kind: 'trigger', on: ['depletedByOpponent', 'destroyedByOpponent'], levels: ALL3, steps: [{ do: 'summonFromTrashFree', max: 2, filter: { types: SPIRIT, family: YOKAI, excludeNames: ['เจ้าชายโยวไค คิดดราคิวล่า'] } }] },
    { kind: 'symbolOverrideAllies', levels: [3], if: ownAttackStep, filter: { types: SPIRIT, noEffectText: true, atMaxLevel: true }, color: 'yellow', count: 2 },
  ],
  // BS35-C050
  'ฟรุตเซล ออเรนจิโอ': [onSummon(ALL3, [mealtiply(6)])],
  // BS35-C051 เทิร์นละ 1 ใบ (แบบ เซ็นโงคุฮิเมะ นายูทะ BS31)
  'สัตว์ปราชญ์ สฟิงซ์': [
    onSummon(ALL2, [{ do: 'returnFromTrash', filter: { types: ['magic'], color: 'yellow' } }]),
    { kind: 'activated', levels: L2, timing: 'attackFlash', attackStep: 'own', label: 'ใช้งานการ์ดเมจิค 1 ใบในมือโดยไม่จ่ายคอสต์', maxPerTurn: 1, if: { all: [soulOnSelf, { handHas: { types: ['magic'] } }] }, steps: [{ do: 'useMagicFromHandFree' }] },
  ],
  // BS35-C052 นับรวมตัวเอง (เผ่า [แปรรูป])
  'ฟรุตเซล ซุยกะดง': [
    { kind: 'staticBp', levels: ALL3, scope: { self: true }, amount: 2000, perAllies: { types: SPIRIT, family: FRUIT } },
    { kind: 'extraSymbol', levels: L23, color: 'yellow', count: 1, perAllies: { types: SPIRIT, family: FRUIT }, perDiv: 3 },
  ],
  // BS35-M053 ใช้โซลคอร์จ่ายคอสต์อัญเชิญ = นำการ์ดเบรฟในแทรชขึ้นมือแทนเมจิค
  'เซอร์กิตปริ๊นเซส ทริกสเตอร์': [
    onSummon(ALL2, [when({ paidWithSoul: true }, [{ do: 'returnFromTrash', filter: { types: ['brave'] } }], [{ do: 'returnFromTrash', filter: { types: ['magic'] } }])]),
    { kind: 'trigger', on: 'allyMagicUsed', levels: L2, attackStepOnly: true, steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, hasBraves: true } }] },
  ],
  // BS35-M054 "สามารถทำลาย…เพื่อนำ…กลับขึ้นมือ" = ต้องทำได้ทั้งสองท่อน
  'ภูตแห่งรสเลิศ ปาติสซิเยร์': [
    { kind: 'burst', soul: true, on: 'afterAllyDestroyedByOpponent', alsoDepleted: true, steps: [{ do: 'summonThisFree' }] },
    onSummon(ALL3, [{ do: 'draw', count: 1, per: { allies: { types: SPIRIT, families: [FRUIT, GANDHARVA] } } }]),
    {
      kind: 'trigger',
      on: ['attack', 'block'],
      levels: L23,
      steps: [
        may('ทำลายสปิริตเผ่า [แปรรูป] ของเรา 1 ตัว: นำสปิริต/อัลติเมทของคู่แข่ง 1 ตัวกลับขึ้นมือ', [{ do: 'destroyOwn', filter: { types: SPIRIT, family: FRUIT }, then: [{ do: 'bounceOpponent', filter: { types: SPIRITISH } }] }], {
          all: [{ allyHas: { types: SPIRIT, family: FRUIT } }, { opponentHas: { types: SPIRITISH } }],
        }),
      ],
    },
  ],
  // BS35-R055 "สามารถนำคอร์ 1 เม็ดจากรีเสิร์ฟ/สปิริต" แล้วอัญเชิญเสมอ
  'ภูตแห่งรสเลิศ สวีทส์': [
    {
      kind: 'burst',
      soul: true,
      on: 'afterLifeLost',
      steps: [
        {
          do: 'chooseOne',
          options: [
            { label: 'นำคอร์จากรีเสิร์ฟ 1 เม็ดวางที่ไลฟ์', if: { reserveAtLeast: 1, normalOnly: true }, steps: [{ do: 'reserveToLife', count: 1 }] },
            { label: 'นำคอร์จากสปิริตของเรา 1 เม็ดวางที่ไลฟ์', if: { allyHas: { types: SPIRIT, minNormalCores: 1 } }, steps: [{ do: 'allyCoreToLife', filter: { types: SPIRIT } }] },
            { label: 'ไม่นำคอร์วางที่ไลฟ์', steps: [] },
          ],
        },
        { do: 'summonThisFree' },
      ],
    },
    onAttack(L23, [may('นำสปิริตเผ่า [แปรรูป] ของเรา 1 ตัวกลับขึ้นมือ: สปิริตนี้ไม่ถูกป้องกันโดยสปิริตของคู่แข่ง', [{ do: 'returnOwnToHand', filter: { types: SPIRIT, family: FRUIT } }, { do: 'battleUnblockable', by: 'spirits' }], { allyHas: { types: SPIRIT, family: FRUIT } })]),
  ],
  // BS35-R071 อิมาจินเบรฟ · [รวมร่างขวา] ผู้รวมร่างโจมตีอยู่ เมื่อเราใช้เมจิค (หลังเอฟเฟกต์ของเมจิค) · [รวมร่างซ้าย] สีเดียวกับเจ็มของผู้รวมร่าง
  เทพมารเจ้าหญิง: [
    { kind: 'cannotAttack', levels: [1] },
    { kind: 'trigger', on: 'allyMagicUsed', levels: [], if: { selfAttacking: true }, steps: [{ do: 'removeOpponentCores', count: 2, filter: { types: SPIRIT } }] },
    { kind: 'trigger', on: 'attack', levels: [], steps: [{ do: 'returnFromTrash', filter: { types: ['magic'], sameColorAsSymbols: true } }] },
  ],
  // BS35-C081
  ซากโบราณสถานคิทเช่นเฮนจ์: [
    { kind: 'staticBp', levels: ALL2, scope: { ownFamily: GANDHARVA }, amount: 2000 },
    { kind: 'trigger', on: 'allyBurstSet', levels: L2, mainStepOnly: true, ownTurnOnly: true, steps: [may('นำคอร์จากรีเสิร์ฟ 1 เม็ดวางที่ไลฟ์', [{ do: 'reserveToLife', count: 1 }], { reserveAtLeast: 1, normalOnly: true })] },
  ],
  // BS35-C082
  'No.19 เมาท์เทนแพร์': [
    { kind: 'trigger', on: 'allyDestroyed', subject: { types: SPIRIT, families: [FRUIT] }, levels: ALL2, steps: [{ do: 'returnFromTrash', filter: { types: SPIRIT, family: GANDHARVA } }] },
    { kind: 'mealtiplyBoost', levels: L2, if: soulOnSelf, count: 1 },
  ],
  // BS35-C097
  ฟรุตเชนจ์: [{ kind: 'magic', timing: 'flash', steps: [{ do: 'battleSwapBp' }] }],
  // BS35-C098 การต่อสู้ที่สปิริตเผ่า [แปรรูป]/[คนธรรพ์] ของเราโจมตีอยู่: ป้องกันได้เฉพาะสปิริต BP ตั้งแต่ 5001 / อัลติเมท BP ตั้งแต่ 8001
  ฟลายอิ้งคาร์เพ็ต: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [when({ any: [{ attackerFamily: FRUIT }, { attackerFamily: GANDHARVA }] }, [{ do: 'restrictBlockers', filter: { anyOf: [{ types: SPIRIT, minBp: 5001 }, { types: ['ultimate'], minBp: 8001 }] } }])],
    },
  ],
  // BS35-R099
  เยลโล่ซัน: [{ kind: 'magic', timing: 'flash', steps: [{ do: 'debuffAllOpponent', amount: 7000, filter: { types: SPIRITISH }, destroyAtZero: true }] }],
  // BS35-X05 BP0 ไม่ถูกทำลายเอง (เจ้าของโปรเจกต์กำหนด) · Lv2 = เสื่อมสภาพตัวที่กลายเป็น BP0 จากเอฟเฟกต์ BP- ของเรา
  'ฟรุตคิง ดูเรียลบาที่ 27': [
    { kind: 'trigger', on: ['ownAttackStepStart', 'oppAttackStepStart'], levels: ALL3, steps: [{ do: 'debuffAllOpponent', amount: 3000, filter: { types: SPIRITISH }, per: { allies: { types: SPIRIT, family: FRUIT } } }] },
    { kind: 'exhaustOppAtZero', levels: L23 },
    onAttack([3], [may('ทำลายสปิริต BP0 ของคู่แข่ง 1 ตัว: สปิริตนี้ฟื้นสภาพ', [destroy({ types: SPIRIT, maxBp: 0 }), { do: 'ifDestroyed', filter: { opponent: true }, steps: [{ do: 'refreshSelf' }] }], { opponentHas: { types: SPIRIT, maxBp: 0 } })]),
  ],

  // ================= ฟ้า (BS35) =================
  // BS35-C056
  'กองทหารรับจ้างทะเล สุนะ-เมรี่': [{ kind: 'trigger', on: ['destroyedByOpponent', 'depletedByOpponent'], levels: ALL2, steps: [destroy({ types: SPIRIT, maxCost: 3 })] }],
  // BS35-C057
  อิโนะสึจิบุตะ: [
    onSummon(ALL2, [draw(2), { do: 'discard', count: 2 }]),
    { kind: 'staticBp', levels: ALL2, if: handAtMost(3), scope: { self: true }, amount: 5000 },
  ],
  // BS35-C058 "ทำลาย ≤2 · สามารถทิ้งการ์ดในมือ 1 ใบ เพื่อทำลาย ≤4 แทน" = เลือกก่อน
  'กองทหารรับจ้างทะเล โคจิรัก': [
    // ทิ้งไม่ได้ (มือว่าง / ไม่มีเป้าคอสต์ ≤4) = ทำลาย ≤2 เลยไม่ถาม
    onAttack(ALL3, [
      when(
        { all: [{ handAtLeast: 1 }, { opponentHas: { types: SPIRIT, maxCost: 4 } }] },
        [
          {
            do: 'chooseOne',
            options: [
              { label: 'ทิ้งการ์ดในมือ 1 ใบ: ทำลายสปิริตคอสต์ไม่เกิน 4 ของคู่แข่งแทน', steps: [{ do: 'discard', count: 1 }, destroy({ types: SPIRIT, maxCost: 4 })] },
              { label: 'ไม่ทิ้ง: ทำลายสปิริตคอสต์ไม่เกิน 2 ของคู่แข่ง', steps: [destroy({ types: SPIRIT, maxCost: 2 })] },
            ],
          },
        ],
        [destroy({ types: SPIRIT, maxCost: 2 })],
      ),
    ]),
  ],
  // BS35-C059
  ชิมะคุมะ: [
    { kind: 'destroyImmune', levels: ALL2, if: handAtMost(3), scope: { self: true } },
    { kind: 'trigger', on: ['endStep', 'oppEndStep'], levels: ALL2, steps: [{ do: 'opponentDiscardTo', keep: 3 }, { do: 'discardTo', keep: 3 }] },
  ],
  // BS35-C060 "ทำลายสปิริตคอสต์ ≤3 ทั้งหมด" = ของผู้เล่นทุกคน (ข้อความญี่ปุ่นไม่มี 相手の) · มือ 0 ใบ = ทำลาย ≤10 ของคู่แข่งแทน
  ฟอกชิกะ: [
    onSummon(ALL3, [
      when({ not: { handAtLeast: 1 } }, [{ do: 'destroyAllOpponent', filter: { types: SPIRIT, maxCost: 10 } }], [{ do: 'destroyAllOpponent', filter: { types: SPIRIT, maxCost: 3 }, bothSides: true }]),
    ]),
  ],
  // BS35-M062
  'กองทหารรับจ้างทะเล ชาร์กา': [
    {
      kind: 'trigger',
      on: 'ownAttackStepStart',
      levels: ALL3,
      steps: [when(handAtMost(3), [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT }, costFrom: 'self' }], [destroy({ types: SPIRIT, maxCost: 4 })])],
    },
    // "เมื่อโจมตี: ระหว่างที่มือเราไม่เกิน 2 ใบ คู่แข่งใช้เมจิคในมือไม่ได้" = ระหว่างการโจมตีนั้น (ไม่บอกระยะเวลา = จนจบการต่อสู้)
    { kind: 'burstMagicBan', levels: L23, mode: 'all', magicOnly: true, if: { all: [{ selfAttacking: true }, handAtMost(2)] } },
  ],
  // BS35-R063
  คิเมไลออน: [
    onSummon(ALL3, [draw(2), { do: 'discard', count: 1 }]),
    onAttack(L23, [{ do: 'voidCore', to: 'ally', count: 2, filter: NEXUS }]),
    onAttack([3], [{ do: 'restrictBlockers', filter: { types: SPIRIT, hasBraves: true } }], braved),
  ],
  // BS35-C064
  'แม่ทัพทะเล คานิเมเดส': [
    onSummon(ALL2, [{ do: 'destroyAllOpponent', filter: { types: SPIRIT, maxCost: 5 } }, { do: 'mill', count: 1, per: { destroyedByThis: true } }]),
    { ...assault(L2, 2), if: braved },
  ],
  // BS35-R065 / R066 "[ฟูจินเมียวโอ] และ [ไรจินเมียวโอ] ที่รวมร่างอยู่ของเรา" = ต้องรวมร่างทั้งสองตัว
  ฟูจินเมียวโอ: [
    onAttack(ALL2, [destroy({ types: SPIRIT, costIn: [2, 4, 6] }), when(fuRaiBraved, [{ do: 'mill', count: 15 }])]),
    { kind: 'burstMagicBan', levels: L2, mode: 'notColor', color: 'blue', magicOnly: true, ownAttackStepOnly: true, if: fuRaiBraved },
  ],
  ไรจินเมียวโอ: [
    onAttack(ALL3, [destroy({ types: SPIRIT, costIn: [1, 3, 5] }), when(fuRaiBraved, [{ do: 'mill', count: 15 }])]),
    { kind: 'burstMagicBan', levels: L23, mode: 'notColor', color: 'blue', burstOnly: true, ownAttackStepOnly: true, if: fuRaiBraved },
  ],
  // BS35-C072
  เทพมารฉลาม: [
    { kind: 'cannotAttack', levels: [1] },
    // [รวมร่างขวา] "สามารถทำลายสปิริตที่มีคอร์ ≤2 เม็ด เพื่อให้ในเทิร์นนี้คู่แข่งใช้เมจิคคอสต์ ≤3 ในมือไม่ได้"
    {
      kind: 'trigger',
      on: 'attack',
      levels: [],
      steps: [
        may(
          'ทำลายสปิริตที่มีคอร์ไม่เกิน 2 เม็ดของคู่แข่ง 1 ตัว: ในเทิร์นนี้คู่แข่งใช้การ์ดเมจิคคอสต์ไม่เกิน 3 ในมือไม่ได้',
          [destroy({ types: SPIRIT, maxCores: 2 }), { do: 'ifDestroyed', filter: { opponent: true }, steps: [{ do: 'opponentNoMagicThisTurn', maxCost: 3 }] }],
          { opponentHas: { types: SPIRIT, maxCores: 2 } },
        ),
      ],
    },
    // [รวมร่างซ้าย] ส่งคอร์ 1 เม็ดบนสปิริตคู่แข่งลงรีเสิร์ฟ
    { kind: 'trigger', on: 'attack', levels: [], steps: [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRIT } }] },
  ],
  // BS35-C083
  'No.27 บิ๊กสโลป': [
    { kind: 'trigger', on: 'startStep', levels: ALL2, if: handAtMost(2), steps: [{ do: 'voidCore', to: 'self', count: 1 }] },
    { kind: 'handCostDelta', levels: L2, filter: { types: ['spirit'], notColors: ['blue'] }, delta: 1, bothPlayers: true, mainStepOnly: true, if: soulOnSelf },
  ],
  // BS35-R084
  ป่าหินหน้ายักษ์: [
    { kind: 'trashLock', levels: ALL2 },
    { kind: 'trigger', on: 'endStep', levels: L2, steps: [may('จั่วการ์ด 2 ใบ แล้วทิ้งการ์ดในมือจนเหลือไม่เกิน 3 ใบ', [draw(2), { do: 'discardTo', keep: 3 }], { deckAtLeast: 1 })] },
  ],
  // BS35-C100 "การ์ดในมือ 0 ใบ: จั่ว 3 แล้วทิ้ง 1" (ทิ้งเฉพาะเมื่อได้จั่ว)
  โอเชียนเอนเนอร์จี: [
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 3000, filter: { types: SPIRIT } }, when({ not: { handAtLeast: 1 } }, [draw(3), { do: 'discard', count: 1 }])] },
  ],
  // BS35-C101
  เพิร์จแอทแท็ค: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [
        destroy({ types: SPIRIT, maxCost: 4 }),
        when({ paidWithSoul: true }, [may('วางการ์ดเน็กซัสในมือ 1 ใบ โดยไม่จ่ายคอสต์', [{ do: 'summonFromHandFree', filter: NEXUS }], { handHas: NEXUS })]),
      ],
    },
  ],
  // BS35-R102
  ฟูไรฮะ: [
    { kind: 'handCostSet', levels: [], self: true, filter: {}, cost: 3, if: fuRaiPresent },
    {
      kind: 'magic',
      timing: 'flash',
      // "อย่างละ 1 ตัว" = เล็งพร้อมกัน: Dispersion กระจายไม่ได้ (กติกา 14)
      noDispersion: true,
      steps: [
        ...[0, 1, 2, 3, 4, 5].map((cost) => destroy({ types: SPIRIT, cost })),
        when({ paidWithSoul: true }, [destroy({ types: SPIRITISH, minCost: 7 })]),
      ],
    },
  ],
  // BS35-X06
  'ราชาแห่งพันสัตว์ร้าย ดอส-ไดมอส': [
    { kind: 'burst', soul: true, on: 'afterLifeLost', steps: [{ do: 'summonThisFree' }] },
    { kind: 'handCapDiscard', levels: ALL3, threshold: 4, keep: 3 },
    onAttack(L23, [destroy({ types: SPIRIT, highestCost: true }), when(handAtMost(2), [{ do: 'symbolThisTurn', color: 'blue', count: 1, untilBattleEnd: true }])]),
  ],
};

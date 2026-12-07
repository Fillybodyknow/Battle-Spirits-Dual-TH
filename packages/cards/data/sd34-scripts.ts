/**
 * สคริปต์เอฟเฟกต์ของชุด SD34 (Starter Deck เทพมารมังกร · ยุค 十二神皇 2016 · การ์ด "ชุด: SD34" ใน assets/files/cards/SD34/)
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i, null = ยังไม่รองรับใน engine
 *
 * อิมาจินเบรฟ = กติกา 17 (docs/rules/17-imajin.md): ไฟล์การ์ดเขียน "Brave ขวา:" / "Brave ซ้าย:" · บรรทัด [ร่วมร่างขวา]/[ร่วมร่างซ้าย]
 * = granted ของฝั่งนั้น (attachScripts ใส่ granted + side ให้เอง) · ไม่เสื่อมสภาพ/โจมตี/ป้องกันไม่ได้ = กติกาใน engine (isImagine)
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';

/** สปิริต (Brave ที่อยู่เดี่ยวนับเป็นสปิริต) */
const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const SPIRITISH: CardFilter['types'] = ['spirit', 'ultimate', 'brave'];
const NEXUS: CardFilter = { types: ['nexus'] };
const SNAKE = 'ภูตอสรพิษ';
const DEATH = 'มังกรมรณะ';
const IMAGINE = 'อิมาจิน';
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const NO = { label: 'ไม่ใช้', steps: [] as Step[] };
const soulOnSelf: Condition = { soulOnSelf: true };
const paidSoul: Condition = { paidWithSoul: true };
const braved: Condition = { selfBraved: true };

const when = (cond: Condition, steps: Step[], elseSteps?: Step[]): Step => ({ do: 'when', if: cond, steps, ...(elseSteps ? { else: elseSteps } : {}) });
const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', ...(cond ? { if: cond } : {}), options: [{ label, steps }, NO] });
const draw = (count = 1): Step => ({ do: 'draw', count });
const onSummon = (levels: number[], steps: Step[]) => ({ kind: 'trigger' as const, on: 'summon' as const, levels, steps });
const onAttack = (levels: number[], steps: Step[], extra: { if?: Condition } = {}) => ({ kind: 'trigger' as const, on: 'attack' as const, levels, steps, ...extra });
/** "เมื่อสปิริตนี้สูญสลาย/ถูกทำลายโดยคู่แข่ง" */
const onDeath = (levels: number[], steps: Step[]) => ({ kind: 'trigger' as const, on: ['destroyedByOpponent' as const, 'depletedByOpponent' as const], levels, steps });
const exhaustOne: Step = { do: 'exhaustOpponent', count: 1, filter: { types: SPIRITISH } };

export const SD34_SCRIPTS: Record<string, CardScript> = {
  // SD34-C001
  คริสตานีเดิล: [onDeath(ALL3, [{ do: 'destroyChosenOpponent', filter: NEXUS }])],
  // SD34-C002
  ชาซเนค: [onDeath(ALL2, [exhaustOne])],
  // SD34-C003
  'พระอสรพิษ ฮาริม': [onSummon(ALL2, [draw()]), onDeath(ALL2, [exhaustOne])],
  // SD34-C004 คอร์ 3 เม็ดจากสปิริต/อัลติเมท 1 ตัว
  'นักมวยอสรพิษ จากี้': [
    onDeath(ALL3, [{ do: 'removeOpponentCores', count: 3, oneTarget: true, filter: { types: SPIRITISH } }]),
    { kind: 'staticBp', levels: [2, 3], if: soulOnSelf, scope: { own: { types: SPIRIT, families: [SNAKE, DEATH] } }, amount: 4000 },
  ],
  // SD34-C005 ใช้โซลคอร์จ่ายคอสต์อัญเชิญ = ทำลายสปิริตที่เสื่อมสภาพแทนการจั่ว
  ดาร์คเนสไวเวิร์น: [
    onSummon(ALL2, [when(paidSoul, [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, state: 'exhausted' } }], [draw()])]),
    onAttack([2], [{ do: 'battleColorless' }], { if: braved }),
  ],
  // SD34-C007
  ฟลายอิ้งสเนค: [onSummon(ALL2, [{ do: 'removeOpponentCores', count: 2, filter: { types: SPIRIT } }]), onAttack([2], [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRITISH } }])],
  // SD34-M008
  'มังกรผลึก อเมทิสต์-ดราก้อน': [
    onSummon(ALL3, [
      may(
        'อัญเชิญไม่จ่ายคอสต์การ์ดเบรฟเผ่า [อิมาจิน] ในมือ/แทรช 1 ใบ',
        [{ do: 'summonFreeHandOrTrash', filter: { types: ['brave'], family: IMAGINE }, max: 1, then: [draw(2)] }],
        { any: [{ handHas: { types: ['brave'], family: IMAGINE } }, { trashHas: { types: ['brave'], family: IMAGINE } }] },
      ),
    ]),
    // Q16808: เอฟเฟกต์ [ร่วมร่าง] ของเบรฟทำลาย/ทำให้สปิริตคู่แข่งสูญสลายระหว่างที่สปิริตนี้โจมตี = คอร์ไลฟ์คู่แข่งลงรีเสิร์ฟ (ctx.ts braveKillLife)
    { kind: 'braveKillLife', levels: [2, 3] },
  ],
  // SD34-C009
  'มังกรมาร เดสเลอร์': [
    { kind: 'burst', on: 'afterLifeLost', steps: [{ do: 'summonThisFree' }] },
    onSummon(ALL3, [draw(2)]),
    { kind: 'staticBp', levels: [2, 3], if: braved, scope: { self: true }, amount: 7000 },
  ],
  // SD34-R010 คู่แข่งเลือกเอง
  'จักรพรรดิมังกรมรณะ บาสคาร์ล': [
    onSummon(ALL3, [{ do: 'removeOpponentCores', count: 4, to: 'trash', opponentChooses: true, filter: { types: SPIRITISH } }]),
    onAttack([2, 3], [{ do: 'blockTax', reserveToTrash: 0, spiritCoresToTrash: 2 }]),
  ],
  // SD34-C011
  พระราชวังโบราณแห่งอเมทิสต์: [
    onSummon(ALL2, [{ do: 'revealPickRestTrash', count: 5, filter: { anyOf: [{ types: ['spirit'], family: DEATH }, { types: ['brave'], family: IMAGINE }] }, rest: 'bottom' }]),
    { kind: 'deathEffectToHand', levels: [2] },
  ],
  // SD34-C012 ใช้ได้เฉพาะแอทแท็คสเต็ปของคู่แข่ง
  เนโครรีเบิร์ธ: [{ kind: 'magic', timing: 'flash', notMain: true, useIf: { oppTurn: true }, steps: [{ do: 'summonFromTrashFree', filter: { types: SPIRIT, maxCost: 3 }, destroyAtBattleEnd: true }] }],
  // SD34-C013
  ไนท์แมร์เดรน: [
    {
      kind: 'burst',
      on: 'afterAllyDestroyedByOpponent',
      steps: [{ do: 'removeOpponentCores', count: 2, oneTarget: true, to: 'trash', filter: { types: SPIRITISH } }, { do: 'payToUseFlash' }],
    },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'coresOffEveryOpponent', filter: { types: SPIRITISH, maxCost: 4 } }] },
  ],
  // SD34-C014 ใช้โซลคอร์จ่ายคอสต์ = ทำลายแทน
  เดธชูต: [
    {
      kind: 'magic',
      timing: 'flash',
      steps: [when(paidSoul, [{ do: 'destroyChosenOpponent', filter: { types: SPIRITISH, maxCost: 5, state: 'exhausted' } }], [{ do: 'removeOpponentCores', count: 1, filter: { types: SPIRITISH } }])],
    },
  ],
  // SD34-X01 อิมาจินเบรฟ (ไม่เสื่อมสภาพ/โจมตี/ป้องกันไม่ได้ = กติกาใน engine · cannotAttack ไว้แสดงว่ารองรับ)
  เทพมารมังกร: [
    { kind: 'cannotAttack', levels: [1] },
    // [ร่วมร่างขวา] "สามารถทำลายสปิริตที่เสื่อมสภาพ 1 ตัว เพื่อวางคอร์จากวอยด์บนสปิริตนี้" (「〜することで」 = สามารถ ตามการ์ดไทยทางการ SD35-X01 · เจ้าของโปรเจกต์กำหนด)
    {
      kind: 'trigger',
      on: 'attack',
      levels: [],
      steps: [
        may('ทำลายสปิริตที่เสื่อมสภาพของคู่แข่ง 1 ตัว: วางคอร์จากวอยด์ 1 เม็ดบนสปิริตนี้', [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, state: 'exhausted' } }, { do: 'ifDestroyed', filter: { opponent: true }, steps: [{ do: 'voidCore', to: 'self', count: 1 }] }], {
          opponentHas: { types: SPIRIT, state: 'exhausted' },
        }),
      ],
    },
    // [ร่วมร่างซ้าย] "สามารถเสื่อมสภาพสปิริต 1 ตัว เพื่อจั่ว 1 ใบ"
    {
      kind: 'trigger',
      on: 'attack',
      levels: [],
      steps: [may('เสื่อมสภาพสปิริตของคู่แข่ง 1 ตัว: เราจั่วการ์ด 1 ใบ', [{ do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } }, { do: 'ifExhaustedAtLeast', n: 1, steps: [draw()] }], { opponentHas: { types: SPIRIT, state: 'refresh' } })],
    },
  ],
};

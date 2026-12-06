/**
 * สคริปต์เอฟเฟกต์ของชุด SD26 (Starter Deck อัลติเมท อาร์ค · การ์ด "ชุด: SD26" ใน assets/files/cards/SD26/)
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i, null = ยังไม่รองรับใน engine
 *
 * เบรฟ "ร่วมร่างกับอัลติเมท" = braveCondition.ultimateOnly · "[ร่วมร่าง] เมื่ออัลติเมทนี้โจมตีขณะร่วมร่าง: เมื่อ U Trigger ฮิต"
 * = trigger allyUTriggerHit ที่เบรฟให้ผู้ร่วมร่าง (subject = อัลติเมทนี้เอง + กำลังโจมตี)
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';

/** สปิริต (Brave ที่อยู่เดี่ยวนับเป็นสปิริต) */
const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const SPIRITISH: CardFilter['types'] = ['spirit', 'ultimate', 'brave'];
const RYUMAN = ['ริวแมน'];
const SWORD = 'ดาบกระบี่';
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const L23 = [2, 3];
const U34 = [3, 4];
const U345 = [3, 4, 5];
const U45 = [4, 5];
const NO = { label: 'ไม่ใช้', steps: [] as Step[] };
const braved: Condition = { selfBraved: true };

const when = (cond: Condition, steps: Step[], elseSteps?: Step[]): Step => ({ do: 'when', if: cond, steps, ...(elseSteps ? { else: elseSteps } : {}) });
const draw = (count = 1): Step => ({ do: 'draw', count });
const destroyBp = (maxBp: number, types: CardFilter['types'] = SPIRIT): Step => ({ do: 'destroyChosenOpponent', filter: { types, maxBp } });
/** U Trigger เมื่ออัลติเมทนี้โจมตี */
const uTrigger = (levels: number[], then: Step[], extra: { on?: ('attack' | 'block')[]; if?: Condition } = {}) => ({
  kind: 'trigger' as const,
  on: extra.on ?? ('attack' as const),
  levels,
  ...(extra.if ? { if: extra.if } : {}),
  steps: [{ do: 'uTrigger' as const, then }],
});
/** [ร่วมร่าง] เมื่ออัลติเมทนี้โจมตีขณะร่วมร่าง: เมื่อ U Trigger ฮิต (เบรฟให้ผู้ร่วมร่าง) */
const bravedUTriggerHit = (steps: Step[], cond?: Condition) => ({
  kind: 'trigger' as const,
  on: 'allyUTriggerHit' as const,
  granted: true as const,
  levels: [],
  subject: { self: true as const },
  if: { selfAttacking: true } as Condition,
  // เงื่อนไขการ์ดที่ฮิต (uTriggerCard) ต้องดูจากเอฟเฟกต์ในคิว = ตรวจที่ step (ใส่ที่ trigger = ไม่เคยทำงาน)
  steps: cond ? [{ do: 'when', if: cond, steps } as Step] : steps,
});

export const SD26_SCRIPTS: Record<string, CardScript> = {
  // ---------------- สปิริต
  'ธรัสต์-เชพเพิร์ด': [{ kind: 'trigger', on: 'attack', levels: [2], steps: [{ do: 'buffSelf', amount: 3000, untilBattleEnd: true }] }],
  'ริวแมน ชาร์จเจอร์': [
    { kind: 'trigger', on: 'attack', levels: ALL3, steps: [draw(1)] },
    { kind: 'staticBp', levels: L23, scope: { own: { types: SPIRITISH, nameIncludes: RYUMAN } }, amount: 1000 },
  ],
  'ริวแมน วิซอร์ด': [
    { kind: 'trigger', on: 'summon', levels: ALL2, steps: [{ do: 'revealPickRestTrash', count: 4, filter: { types: ['brave'], family: SWORD } }] },
    { kind: 'staticBp', levels: [2], if: braved, scope: { self: true }, amount: 5000 },
  ],
  'ริวแมน รีเบลเลียน': [{ kind: 'trigger', on: 'attack', levels: ALL3, steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT }, bpFrom: 'self' }] }],
  'เทสตารอสซ่า-ดราก้อน': [
    { kind: 'burst', on: 'afterLifeLost', steps: [{ do: 'summonThisFree' }] },
    { kind: 'trigger', on: 'summon', levels: ALL3, steps: [{ do: 'buffSelf', amount: 10000 }] },
    // True-Rage: บังคับป้องกันด้วยสปิริต/อัลติเมท
    { kind: 'trigger', on: 'attack', levels: L23, steps: [{ do: 'mustBlock' }] },
  ],

  // ---------------- อัลติเมท
  'อัลติเมท บรอนซ์-เวิร์ม': [
    uTrigger(U34, [{ do: 'mustBlock', spiritsOnly: true }, { do: 'battleLifeIfBlocked', amount: 1, blocker: { types: SPIRIT } }]),
    { kind: 'bpDestroyBoost', levels: [4], amount: 2000, fromTypes: ['ultimate'] },
  ],
  'ริวแมน สกายไฮ': [
    uTrigger(U34, [{ do: 'buffSelf', amount: 10000, untilBattleEnd: true }], { on: ['attack', 'block'] }),
    // "เอฟเฟกต์นี้ไม่ซ้อนกัน" = มีหลายใบก็จั่วครั้งเดียวต่อการโจมตี
    { kind: 'trigger', on: 'allyAttack', subject: { card: { types: SPIRITISH, nameIncludes: RYUMAN } }, ownTurnOnly: true, levels: [4], noStack: true, steps: [draw(1)] },
  ],
  'อัลติเมท ดราโค-เล็กซ์': [
    { kind: 'trigger', on: 'summon', levels: U345, steps: [{ do: 'returnFromTrash', filter: { types: ['brave'], family: SWORD } }] },
    uTrigger(U45, [destroyBp(10000, SPIRITISH)], { if: braved }),
  ],
  'อัลติเมท อาร์ค': [
    { kind: 'extraSymbol', levels: U345, if: braved, color: 'red', count: 1 },
    uTrigger(U45, [when(braved, [destroyBp(15000, SPIRITISH)], [destroyBp(7000)])]),
  ],

  // ---------------- เบรฟ
  'หอกเพลิง อัลแทร์': [
    // อยู่เดี่ยวเป็นสปิริต (ไม่ได้ร่วมร่าง) ในเมนสเต็ปของเรา
    { kind: 'extraSymbol', levels: [1], if: { ownMainStep: true }, color: 'red', count: 1 },
    { kind: 'extraSymbol', levels: [], granted: true, if: { ownMainStep: true }, color: 'red', count: 1 },
  ],
  'ขวานดาวเพลิง เอลนาธ': [
    { kind: 'trigger', on: 'summon', levels: [1], steps: [{ do: 'returnFromTrash', filter: { types: ['ultimate'], color: 'red', maxCost: 5 } }] },
    { kind: 'trigger', on: 'attack', granted: true, levels: [], steps: [{ do: 'destroyChosenOpponent', filter: { types: ['nexus'] } }] },
    bravedUTriggerHit([{ do: 'buffSelf', amount: 7000, untilBattleEnd: true }]),
  ],
  'ดาบเทพสุริยะ โซลคาลิเบอร์': [
    { kind: 'braveCostAs', levels: [], cost: 0, granted: true },
    { kind: 'trigger', on: 'attack', granted: true, levels: [], steps: [destroyBp(4000)] },
    bravedUTriggerHit([{ do: 'destroyChosenOpponent', filter: { types: ['ultimate'], noBraves: true } }], { uTriggerCard: { types: ['ultimate'] } }),
  ],

  // ---------------- เน็กซัส
  ดินแดนศักดิ์สิทธิ์แห่งมนุษย์มังกรที่ลุกโชน: [
    { kind: 'effectDestroyStay', levels: ALL2, if: { attackStep: true }, allies: { types: SPIRITISH, nameIncludes: RYUMAN } },
    { kind: 'staticBp', levels: [2], if: { ownAttackStep: true }, scope: { own: { types: SPIRITISH, color: 'red' } }, amount: 3000 },
  ],
  'เรือธงใหญ่ ดรากนิค': [
    { kind: 'trigger', on: 'lifeLost', subject: { byOpponent: true }, oppTurnOnly: true, attackStepOnly: true, levels: ALL2, steps: [destroyBp(5000)] },
    { kind: 'drawStep', levels: [2], extraDraw: [{ amount: 1 }] },
  ],

  // ---------------- เมจิค
  เฟทัลดรอว์: [
    { kind: 'magic', timing: 'main', steps: [draw(2), when({ lifeAtMost: 2 }, [draw(1)])] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 2000, filter: { types: SPIRITISH } }] },
  ],
  ดราโกนิกวอลล์: [
    { kind: 'burst', on: 'afterOpponentAttack', steps: [{ do: 'buffChosen', amount: 5000, ally: true, filter: { types: SPIRITISH } }, { do: 'payToUseFlash' }] },
    {
      kind: 'magic',
      timing: 'flash',
      useIf: { oppTurn: true },
      steps: [
        {
          do: 'chooseOne',
          if: { allyHas: { types: SPIRIT, color: 'red' } },
          options: [
            { label: 'ทำลายสปิริตสีแดงของเรา 1 ตัว: เมื่อการต่อสู้นี้จบ จบแอทแท็คสเต็ป', steps: [{ do: 'destroyOwn', filter: { types: SPIRIT, color: 'red' }, then: [{ do: 'endAttackStepAfterBattle' }] }] },
            NO,
          ],
        },
      ],
    },
  ],
  ซันเบรกเกอร์: [
    { kind: 'triggerCounter', levels: [], steps: [draw(2), { do: 'guardUTriggerIf', filter: { color: 'red' } }] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'turnTrigger', on: 'allyBravedWonBattle', steps: [{ do: 'opponentLifeToReserve', count: 1 }] }] },
  ],
};

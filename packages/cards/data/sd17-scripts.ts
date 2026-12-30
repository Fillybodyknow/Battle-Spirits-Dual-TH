/**
 * สคริปต์เอฟเฟกต์ของชุด SD17 (Structure Deck ภาค Sword Eyes 新ツルギデッキ【ダークネスファング】 · "ชุด: SD17")
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i
 *
 * คำของชุดนี้ (เหมือน BS31–BS35): 連鎖 = Rush · 激突 = Rage
 * "ถือว่าเป็นสปิริตสีเขียวด้วย" = สีและเจ็มเป็นสีเขียวด้วย (เจ็ม 1 เม็ดลดคอสต์ได้สีเดียว Q16656)
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';

const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const L2 = [2];
const L23 = [2, 3];
/** 地竜 */
const EARTH_DRAGON = 'มังกรดิน';
const when = (cond: Condition, steps: Step[]): Step => ({ do: 'when', if: cond, steps });
const rush = (steps: Step[]): Step => when({ rush: { color: 'green', count: 1 } }, steps);
const onAttack = (levels: number[], steps: Step[]) => ({ kind: 'trigger' as const, on: 'attack' as const, levels, steps });
const onSummon = (levels: number[], steps: Step[]) => ({ kind: 'trigger' as const, on: 'summon' as const, levels, steps });
const OWN_ATTACK_STEP = { ownTurnOnly: true as const, attackStepOnly: true as const };
const RAGE: Step = { do: 'mustBlock', spiritsOnly: true };
const VOID_SELF: Step = { do: 'voidCore', to: 'self', count: 1 };
const EXHAUST: Step = { do: 'exhaustOpponent', count: 1, filter: { types: SPIRIT } };
const OPP_LIFE: Step = { do: 'opponentLifeToReserve', count: 1 };
/** สีและเจ็มเป็นสีเขียวด้วย */
const alsoGreen = (levels: number[]) => [
  { kind: 'colorAlso' as const, levels, color: 'green' as const },
  { kind: 'symbolAlsoColor' as const, levels, color: 'green' as const },
];
/** ทำลายสปิริตของคู่แข่งที่ BP ไม่เกิน BP ของสปิริตนี้ 1 ตัว */
const DESTROY_BY_BP: Step = { do: 'destroyChosenOpponent', filter: { types: SPIRIT }, bpFrom: 'self' };
const dragonBp = (levels: number[], amount: number) => ({ kind: 'staticBp' as const, levels, if: { ownAttackStep: true } as Condition, scope: { own: { types: SPIRIT, family: EARTH_DRAGON } }, amount });

export const SD17_SCRIPTS: Record<string, CardScript> = {
  // เป็นสีแดงและเขียว (Q16655 / Q16658)
  พินาโคชาซอรัส: [alsoGreen(ALL3)],
  'ดาร์ก-ไดโนนิกซอร์': [alsoGreen(L23)],
  'มังกรดาบ สเตโกดีตา': [onAttack(ALL3, [RAGE])],
  บรอนซอร์ดซอรัส: [onSummon(ALL2, [{ do: 'destroyChosenOpponent', filter: { types: ['nexus'] } }, rush([VOID_SELF])])],
  // ตัวนี้เองได้ด้วย (Q16663)
  'มังกรขนนก เพโดเพนเนอร์': [dragonBp(ALL3, 2000)],
  'มังกรเกรี้ยว แลมบีออส': [onAttack(ALL2, [RAGE]), onAttack(L2, [{ do: 'draw', count: 1 }])],
  เทราสแลชเชอร์: [onAttack(ALL2, [{ do: 'buffSelf', amount: 3000, untilBattleEnd: true }, rush([VOID_SELF])])],
  // การโจมตีครั้งแรกของเทิร์นเรา = ตัวแรกที่โจมตีในแอทแท็คสเต็ป (Q16668)
  โมโนฟอร์ซซอรัส: [onAttack(ALL2, [RAGE, rush([when({ firstAttackOfTurn: true }, [{ do: 'refreshSelf' }])])])],
  'มังกรทะลวง สไตราโกน': [onAttack(ALL3, [RAGE]), onAttack(L23, [DESTROY_BY_BP])],
  แลนซ์โมซอรัส: [],
  'มังกรจักรกลเกราะ ซิลวีด': [
    onSummon([1], [{ do: 'returnFromTrash', filter: { types: ['spirit'], textIncludes: ['Rush'] } }]),
    { kind: 'trigger', on: 'attack', granted: true, levels: [], steps: [RAGE] },
  ],
  ป่าดึกดำบรรพ์: [
    { kind: 'trigger', on: 'allyWonBattle', subject: { types: SPIRIT }, levels: ALL2, ...OWN_ATTACK_STEP, steps: [{ do: 'draw', count: 1 }] },
    // สูญสลายไม่นับ (Q24174) · ตัวที่เพิ่งถูกทำลายยังไม่อยู่ในแทรช = เลือกไม่ได้ (Q24175)
    { kind: 'trigger', on: 'allyDestroyed', subject: { types: SPIRIT, byOpponent: true }, levels: L2, steps: [{ do: 'returnFromTrash', filter: { types: ['spirit'], family: EARTH_DRAGON } }] },
  ],
  ดาราจักรมืดยามสนธยา: [
    dragonBp(ALL2, 3000),
    { kind: 'trigger', on: 'endStep', levels: L2, ownTurnOnly: true, steps: [{ do: 'refreshChosenAlly', filter: { types: SPIRIT, family: EARTH_DRAGON }, count: 3 }] },
  ],
  จูราสสิกเฟลม: [{ kind: 'magic', timing: 'flash', steps: [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxBp: 3000 } }, rush([EXHAUST])] }],
  // BP รวม 0–5000 เลือกกี่ตัวก็ได้ (Q26554 / Q26555)
  ไดโนไครซิส: [{ kind: 'magic', timing: 'flash', steps: [{ do: 'opponentTotalBp', maxTotal: 5000, action: 'destroy' }, rush([{ do: 'refreshChosenAlly', filter: { types: SPIRIT, maxSymbols: 1, minSymbols: 1 }, count: 2 }])] }],
  รัชดรอว์: [
    {
      kind: 'magic',
      timing: 'main',
      steps: [{ do: 'draw', count: 2 }, { do: 'revealPickRestTrash', count: 2, filter: { types: ['spirit', 'brave'], textIncludes: ['Rush'] }, rest: 'top' }],
    },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 3000 }] },
  ],
  'มังกรแห่งความมืด ดาร์ก-ไทแรนโนซอเรอร์': [
    // Rush ตรวจตอนชนะการเทียบ BP · ไลฟ์ลดพร้อมกับไลฟ์เพิ่มของซีคฟรีด (Q16675)
    onAttack(ALL3, [DESTROY_BY_BP, { do: 'onBattleWin', steps: [when({ battleDestroyedOnly: { types: SPIRIT } }, [rush([OPP_LIFE])])] }]),
    // ตัวนี้เองได้ด้วย (Q16674)
    dragonBp(L23, 3000),
  ],
};

/**
 * สคริปต์เอฟเฟกต์ของชุด BSC06 ผูกกับการ์ดด้วยชื่อ (การ์ดจาก BSC25: ยุคสิบสองจักรพรรดิเทพ 2016 · ธีมอิมาจินเบรฟ แดง/ม่วง/เขียว)
 * ช่องที่ i = บรรทัดเอฟเฟกต์ที่ i (Burst = ช่องแรก), null = ยังไม่รองรับใน engine
 * บรรทัด [รวมร่าง] ของสปิริต = ใส่ if: { selfBraved: true } เอง · บรรทัด [รวมร่างขวา]/[รวมร่างซ้าย] ของอิมาจินเบรฟ = attachScripts ใส่ granted + side ให้
 */
import type { CardFilter, CardScript, Condition, Step } from '../src/abilities';

type ScriptAbility = Exclude<CardScript[number], null | unknown[]>;

const SPIRIT: CardFilter['types'] = ['spirit', 'brave'];
const SPIRITISH: CardFilter['types'] = ['spirit', 'ultimate', 'brave'];
const ALL2 = [1, 2];
const ALL3 = [1, 2, 3];
const L23 = [2, 3];
const NO = { label: 'ไม่ใช้', steps: [] as Step[] };
const draw1: Step = { do: 'draw', count: 1 };
const braved: Condition = { selfBraved: true };
const ownAttackStep: Condition = { ownAttackStep: true };
const soulOnSelf: Condition = { soulOnSelf: true };
const IMAGINE = 'อิมาจิน';
const IMAGINE_BRAVE: CardFilter = { types: ['brave'], family: IMAGINE };
/** "สปิริตรวมร่างของเราที่รวมร่างกับเบรฟเผ่า [อิมาจิน]" */
const hasImagineHost: Condition = { alliesMatchAtLeast: { filter: { types: SPIRITISH, braveFamily: IMAGINE }, count: 1 } };

/**
 * อัลบา-เซฟิรอส "การ์ดสปิริตที่ชื่อมีคำว่า 騎士" (Q&A ทางการ Q11951: ต้องมีคันจิ 騎士 ในชื่อ อ่านแบบไหนก็ได้)
 * ชื่อไทย "อัศวิน" แปลมาจาก 騎士 และ 竜騎/騎竜/騎神/四騎龍/八騎 ฯลฯ ด้วย = ตัดการ์ดที่ชื่อญี่ปุ่นไม่มี 騎士 ออก (ตรวจชื่อญี่ปุ่นจากภาพ/Q&A ทางการ 2026-12-19)
 * การ์ดใหม่ที่ชื่อไทยมี "อัศวิน" แต่ญี่ปุ่นไม่มี 騎士 ต้องเพิ่มที่นี่
 */
const NOT_KISHI = [
  'อัศวินมังกรทมิฬ ดาร์คส์', // 暗黒龍騎
  'อัศวินมังกรศักดิ์สิทธิ์ พาลาเดียม', // 聖龍騎
  'อัศวินมังกรเทพมาร กัลเดีย', // 魔神竜騎
  'มังกรอัศวินมรณะ เกรย์ซัส', // 騎死龍
  'มังกรอัศวินวิญญาณ เซย์กะ', // 魂騎竜
  'ขุนศึกมังกรอัศวิน ไกชูว', // 騎竜武将
  'มังกรอัศวินกางเขน ครูเซดัส', // 十字騎竜
  'มังกรสี่อัศวินลำดับที่ห้า บลูไรเดอร์', // 戊の四騎龍
  'มังกรสี่อัศวินลำดับที่ห้า เรดไรเดอร์',
  'มังกรสี่อัศวินลำดับที่ห้า แบล็คไรเดอร์',
  'มังกรสี่อัศวินลำดับที่ห้า ไวท์ไรเดอร์',
  'แปดอัศวินเก็นจิ ทสึคิดาสุ แลนเซอร์', // 源氏八騎
  'แปดอัศวินเก็นจิ ทาเคะนาชิ ฟอร์เทรส',
  'แปดอัศวินเก็นจิ อุสุงาเนะสไตรเกอร์',
  'แปดอัศวินเก็นจิ ฮะจิริว',
  'แปดอัศวินเก็นจิ ฮิดาสุดีเฟนเดอร์',
  'แปดอัศวินเก็นจิ ฮิสะมารุ บัสเตอร์',
  'แปดอัศวินเก็นจิ เก็นตะ',
  'แปดอัศวินเก็นจิ โอโมดากะ-เดอะ-บูชิโด',
  'อัศวินสิงห์ยมโลก อาโลเคน', // 冥騎獅
  'ขุนพลอัศวินขาว ซิกเฟซุล', // 白騎将
  'อัศวินเทพพิจิก สกอร์-สเปียร์', // 天蠍神騎
  'อัศวินเทพพิจิก สกอร์-สเปียร์ (REVIVAL)',
  'เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน', // 光龍騎神
  'เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน (REVIVAL)',
  'เทพอัศวินทมิฬ เนเมซิส', // 闇騎神
];

const may = (label: string, steps: Step[], cond?: Condition): Step => ({ do: 'chooseOne', ...(cond ? { if: cond } : {}), options: [{ label, steps }, NO] });
const when = (cond: Condition, steps: Step[], elseSteps?: Step[]): Step => ({ do: 'when', if: cond, steps, ...(elseSteps ? { else: elseSteps } : {}) });
const allyNamed = (name: string): Condition => ({ allyHas: { nameIncludes: [name] } });
const destroy = (maxBp: number, extra: Partial<Extract<Step, { do: 'destroyChosenOpponent' }>> = {}): Step => ({ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxBp }, ...extra });
const removeCores = (count: number, extra: Partial<Extract<Step, { do: 'removeOpponentCores' }>> = {}): Step => ({ do: 'removeOpponentCores', count, filter: { types: SPIRIT }, ...extra });
const exhaust = (count: number, extra: Partial<Extract<Step, { do: 'exhaustOpponent' }>> = {}): Step => ({ do: 'exhaustOpponent', count, filter: { types: SPIRIT }, ...extra });
const onAttack = (levels: number[], steps: Step[], cond?: Condition): ScriptAbility => ({ kind: 'trigger', on: 'attack', levels, ...(cond ? { if: cond } : {}), steps });
const onSummon = (levels: number[], steps: Step[], cond?: Condition): ScriptAbility => ({ kind: 'trigger', on: 'summon', levels, ...(cond ? { if: cond } : {}), steps });
/** บรรทัดแรกของอิมาจินเบรฟ: เสื่อมสภาพไม่ได้ · รูปแบบสปิริตโจมตี/ป้องกันไม่ได้ */
const imagineBase: ScriptAbility = { kind: 'cannotAttack', levels: [1] };
/** [รวมร่างขวา]/[รวมร่างซ้าย] เมื่อสปิริตนี้โจมตี (attachScripts ใส่ granted + side) */
const side = (steps: Step[], cond?: Condition): ScriptAbility => ({ kind: 'trigger', on: 'attack', levels: [], ...(cond ? { if: cond } : {}), steps });
/** เมื่อเบรฟเผ่า [อิมาจิน] ของเราถูกอัญเชิญ */
const onImagineSummoned = (levels: number[], steps: Step[], zone?: 'trash'): ScriptAbility => ({ kind: 'trigger', on: 'allySummoned', levels, ...(zone ? { zone } : {}), subject: { types: ['brave'], family: IMAGINE }, steps });

export const BSC06_SCRIPTS: Record<string, CardScript> = {
  // ================================================================ แดง
  'โมดานิก-ดราก้อน': [{ kind: 'summonSymbol', levels: ALL2, filter: { types: ['spirit'], family: 'มังกรโบราณ' }, color: 'red', count: 2 }],
  'ม้าเกราะ เพอร์ชรอน': [onAttack(ALL3, [destroy(5000)])],
  'ม้าจักรพรรดิดำลำดับที่สาม อันดาลูเซีย': [
    // ใบที่เป็น "ริปปิตซ์เนอร์": เลือกอัญเชิญไม่จ่ายคอสต์แทนขึ้นมือได้ (summonInstead)
    onAttack(ALL3, [may('เปิดการ์ดบนสุดเด็ค 3 ใบ: นำการ์ดสปิริตเผ่า [เจ้าสมิง] 1 ใบขึ้นมือ', [{ do: 'revealPickRestTrash', count: 3, filter: { types: ['spirit'], family: 'เจ้าสมิง' }, summonInstead: { names: ['ม้าจักรพรรดิขาวลำดับที่สาม ริปปิตซ์เนอร์'] } }])]),
    { kind: 'bpDestroyBoost', levels: L23, amount: 5000, fromTypes: ['magic'] },
  ],
  โคริโทซอเรอร์: [
    onAttack(ALL2, [draw1, { do: 'mustBlock', if: allyNamed('เคราโทซอเรอร์'), spiritsOnly: true }]),
    { kind: 'staticBp', levels: [2], if: { all: [ownAttackStep, braved] }, scope: { ownFamily: 'มังกรดิน' }, amount: 5000 },
  ],
  เคราโทซอเรอร์: [onSummon(ALL3, [destroy(6000)])],
  'ดราโกนอยด์-ไฟร์': [onAttack(ALL2, [when(allyNamed('ดราโกนอยด์-บลิซซาร์ด'), [destroy(10000)], [destroy(5000)])], braved)],
  'ดราโกนอยด์-บลิซซาร์ด': [onAttack(ALL3, [draw1, when(allyNamed('ดราโกนอยด์-ไฟร์'), [draw1])], braved)],
  'มังกรสันติ พีซเมกเกอร์': [
    onAttack(ALL2, [{ do: 'battleLifeReplaceSummon', filter: { types: ['spirit'], family: 'มังกรโบราณ' } }]),
    // "สปิริตนี้หรือวอร์มองเกอร์ทำลายสปิริตของคู่แข่ง" (การต่อสู้หรือเอฟเฟกต์) = oppDestroyed ที่ต้นเหตุเป็นการ์ดนี้ / วอร์มองเกอร์
    [
      { kind: 'trigger', on: 'oppDestroyed', levels: [2], if: ownAttackStep, subject: { self: true }, steps: [{ do: 'refreshChosenAlly', filter: { types: ['spirit'], family: 'มังกรโบราณ' } }] },
      { kind: 'trigger', on: 'oppDestroyed', levels: [2], if: ownAttackStep, subject: { names: ['มังกรมหาสงคราม วอร์มองเกอร์'] }, steps: [{ do: 'refreshChosenAlly', filter: { types: ['spirit'], family: 'มังกรโบราณ' } }] },
    ],
  ],
  'มังกรมหาสงคราม วอร์มองเกอร์': [
    onSummon(ALL3, [{ do: 'opponentTotalBp', maxTotal: 10000, action: 'destroy' }, { do: 'draw', count: 1, per: { destroyedByThis: true } }]),
    { kind: 'trigger', on: 'allyWonBattle', levels: L23, if: { all: [braved, ownAttackStep] }, subject: { types: SPIRIT, family: 'มังกรโบราณ' }, steps: [{ do: 'opponentLifeToReserve', count: 2 }] },
  ],
  'ม้าจักรพรรดิขาวลำดับที่สาม ริปปิตซ์เนอร์': [
    onAttack(ALL2, [
      may('ระบุสปิริตของคู่แข่ง 1 ตัวแล้วโจมตี', [{ do: 'chooseBlockers', direct: true, filter: { types: SPIRIT } }]),
      when({ alliesMatchAtLeast: { filter: { types: SPIRIT, family: 'เจ้าสมิง', notSelf: true }, count: 1 } }, [{ do: 'returnFromTrash', filter: { types: ['magic'], color: 'red' } }]),
    ]),
    { kind: 'trigger', on: 'oppDestroyed', levels: [2], if: { all: [braved, ownAttackStep] }, subject: { types: ['magic'], byEffect: true }, steps: [{ do: 'opponentLifeToReserve', count: 1 }] },
  ],
  'จักรพรรดิเพลิงลำดับที่เจ็ด เบลเซล': [
    { kind: 'burst', on: 'afterLifeLost', steps: [destroy(10000), { do: 'summonThisFree' }] },
    onSummon(ALL3, [may('อัญเชิญการ์ดเบรฟเผ่า [อิมาจิน] ในมือไม่จ่ายคอสต์', [{ do: 'summonFromHandFree', filter: IMAGINE_BRAVE }])]),
    onAttack(L23, [{ do: 'opponentTotalBp', maxTotal: 8000, action: 'destroy' }], braved),
  ],

  // ================================================================ ม่วง
  'นักบวชงู ไลโนรา': [
    onSummon(ALL3, [
      may('ทิ้งการ์ดสปิริต/เบรฟเผ่า [มังกรมรณะ] ในมือ 1 ใบ: จั่วการ์ด 1 ใบ', [{ do: 'discard', count: 1, filter: { types: ['spirit', 'brave'], family: 'มังกรมรณะ' } }, draw1], {
        handHas: { types: ['spirit', 'brave'], family: 'มังกรมรณะ' },
      }),
    ]),
  ],
  จระเข้ควันม่วง: [{ kind: 'trigger', on: 'endStep', levels: ALL2, steps: [{ do: 'returnFromTrash', filter: { types: ['spirit'], families: ['อสูรราตรี', 'วิญญาณสมิง'] } }] }],
  'โบนคีปเปอร์ เอสคูดา': [{ kind: 'effectDestroyStay', levels: ALL2, allies: { nameIncludes: ['โบนคีปเปอร์'] }, auto: true }],
  'โบนคีปเปอร์ รันเคีย': [onAttack(ALL3, [removeCores(1), when(soulOnSelf, [may('อัญเชิญ "โบนคีปเปอร์ เอสคูดา" ในแทรชไม่จ่ายคอสต์', [{ do: 'summonFromTrashFree', filter: { nameIncludes: ['โบนคีปเปอร์ เอสคูดา'] } }])])])],
  'อสูรศักดิ์สิทธิ์ เดสเปเรีย': [onAttack(ALL3, [removeCores(1), when(allyNamed('อสูรศักดิ์สิทธิ์ เอสเปรันซา'), [removeCores(2)])])],
  'อสูรศักดิ์สิทธิ์ เอสเปรันซา': [
    {
      kind: 'trigger',
      on: 'allyDestroyed',
      zone: 'trash',
      levels: [],
      subject: { types: SPIRIT, families: ['อสูรราตรี', 'มารต้องสาป', 'วิญญาณสมิง'], byOpponentEffect: true },
      steps: [may('อัญเชิญการ์ดนี้ไม่จ่ายคอสต์', [{ do: 'summonThisFree' }])],
    },
  ],
  'นักรบกำแพงคู่ ชิบาตะ-การ์เดียน': [
    [
      { kind: 'symbolAlsoColor', levels: ALL3, color: 'white' },
      { kind: 'colorAlso', levels: ALL3, color: 'white' },
    ],
    { kind: 'trigger', on: 'oppAttack', levels: ALL3, steps: [removeCores(1), { do: 'voidCore', to: 'self', count: 1 }] },
    { kind: 'destroyImmune', levels: L23, if: { all: [braved, allyNamed('นักรบกำแพงคู่ ซาคุมะ-การ์เดียน')] }, scope: { self: true } },
  ],
  'นักรบกำแพงคู่ ซาคุมะ-การ์เดียน': [
    onSummon(ALL3, [draw1, when({ rush: { color: 'white', count: 1 } }, [{ do: 'bounceOpponent', filter: { types: SPIRITISH } }])]),
    onAttack(L23, [removeCores(1, { per: { gemColors: true } })], braved),
  ],
  'อัศวินมังกรศักดิ์สิทธิ์ พาลาเดียม': [
    onSummon(ALL2, [
      {
        do: 'chooseOne',
        options: [
          { label: 'อัญเชิญ "อัศวินมังกรทมิฬ ดาร์คส์" ในแทรชไม่จ่ายคอสต์', if: { trashHas: { nameIncludes: ['อัศวินมังกรทมิฬ ดาร์คส์'] } }, steps: [{ do: 'summonFromTrashFree', filter: { nameIncludes: ['อัศวินมังกรทมิฬ ดาร์คส์'] } }] },
          { label: 'อัญเชิญการ์ดสปิริตเผ่า [มังกรมรณะ] ในแทรช (จ่ายคอสต์)', if: { trashHas: { types: ['spirit'], family: 'มังกรมรณะ' } }, steps: [{ do: 'summonFromTrash', filter: { types: ['spirit'], family: 'มังกรมรณะ' } }] },
          NO,
        ],
      },
    ]),
    onAttack([2], [removeCores(3, { oneTarget: true })], braved),
  ],
  'อัศวินมังกรทมิฬ ดาร์คส์': [
    onSummon(ALL3, [{ do: 'discard', count: 1 }, removeCores(1, { per: { discardedCostByThis: true } })]),
    onAttack(L23, [{ do: 'opponentReserveCoresToTrash', count: 3, ifSoul: [{ do: 'destroyChosenOpponent', filter: { types: SPIRITISH } }] }]),
  ],
  'อัศวินมังกรเทพมาร กัลเดีย': [
    onImagineSummoned([], [may('อัญเชิญการ์ดนี้ไม่จ่ายคอสต์', [{ do: 'summonThisFree' }])], 'trash'),
    onAttack([3], [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, minCores: 3 } }], { all: [braved, { selfBraveHas: { family: IMAGINE } }] }),
  ],

  // ================================================================ เขียว
  'ไดรฟ์แคท เดบอน': [{ kind: 'quick' }, { kind: 'staticBp', levels: ALL2, if: hasImagineHost, scope: { self: true }, amount: 5000 }],
  คุรุมะฮ็อปเปอร์: [
    onSummon(ALL2, [
      { do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT, hasBraves: true } },
      { do: 'voidCore', to: 'ally', count: 1, filter: { types: SPIRIT, hasBraves: true }, notChosen: true },
      { do: 'voidCore', to: 'reserve', count: 1, if: { placedShareBrave: true } },
    ]),
  ],
  'อัศวินลำดับที่แปด อัลบา-เซฟิรอส': [
    onAttack(ALL2, [may('เปิดการ์ดบนสุดเด็ค 2 ใบ: อัญเชิญการ์ดสปิริตที่มีคำว่า "อัศวิน" (騎士) 1 ใบไม่จ่ายคอสต์', [{ do: 'revealSummon', count: 2, filter: { types: ['spirit'], nameIncludes: ['อัศวิน'], excludeNames: NOT_KISHI }, max: 1, rest: 'trash' }])]),
    { kind: 'trigger', on: 'allyAttack', levels: [2], if: { all: [braved, ownAttackStep] }, subject: { types: SPIRIT, family: 'กรงเล็บวิหค' }, steps: [exhaust(1)] },
  ],
  'อัศวินลำดับที่แปด บลาสต์-คอนดอร์': [
    onSummon(ALL3, [exhaust(2), when({ summonedBy: { nameIncludes: ['อัศวินลำดับที่แปด อัลบา-เซฟิรอส'] } }, [{ do: 'refreshAllAllies', filter: { types: SPIRIT, family: 'กรงเล็บวิหค' } }])]),
    { kind: 'trigger', on: 'allyAttack', levels: L23, if: ownAttackStep, subject: { braved: true }, steps: [{ do: 'bounceOpponent', filter: { types: SPIRIT, state: 'exhausted' } }] },
  ],
  'อัศวินแห่งฟ้า โกลด์-เฟซันท์': [onAttack(ALL3, [{ do: 'voidCore', to: 'ally', count: 1, filter: { family: 'กรงเล็บวิหค' } }, { do: 'voidCore', to: 'ally', count: 1, filter: { family: 'กรงเล็บวิหค' }, notChosen: true }])],
  'อัศวินแห่งฟ้า ซิลวา-เครน': [onAttack(ALL2, [exhaust(1), when(allyNamed('อัศวินแห่งฟ้า โกลด์-เฟซันท์'), [{ do: 'voidCore', to: 'self', count: 1 }])])],
  'ไดรฟ์แคท โซมาริลี': [{ kind: 'quick' }, { kind: 'trigger', on: ['attack', 'block'], levels: ALL3, if: allyNamed('ไดรฟ์แคท เมนคูน'), steps: [exhaust(3)] }],
  'ไดรฟ์แคท เมนคูน': [
    { kind: 'trigger', on: 'allySummoned', zone: 'hand', levels: [], subject: { nameIncludes: ['ไดรฟ์แคท โซมาริลี'] }, steps: [may('อัญเชิญการ์ดนี้ไม่จ่ายคอสต์', [{ do: 'summonThisFree' }])] },
    onSummon(ALL2, [{ do: 'voidCore', to: 'self', count: 2 }]),
  ],
  'นินจามอดเกราะ ฮิเงนากะ': [
    onSummon(ALL3, [exhaust(2), { do: 'voidCore', to: 'self', count: 3, if: { paidWithSoul: true } }]),
    onAttack(L23, [when({ all: [{ alliesMatchAtLeast: { filter: { names: ['นินจามอดเกราะ ฮิเงนากะ'], hasBraves: true }, count: 1 } }, allyNamed('นินจามอดเกราะ โนโคกิริ')] }, [{ do: 'refreshAllAllies', filter: { excludeNames: ['นินจามอดเกราะ ฮิเงนากะ'] } }])]),
  ],
  'นินจามอดเกราะ โนโคกิริ': [
    { kind: 'trigger', on: 'allyAttack', levels: ALL2, if: ownAttackStep, subject: { types: SPIRIT, family: 'มนุษย์แมลง' }, steps: [{ do: 'blockTax', reserveToTrash: 0, exhaustOwn: 1 }] },
    onAttack([2], [when({ all: [{ alliesMatchAtLeast: { filter: { names: ['นินจามอดเกราะ โนโคกิริ'], hasBraves: true }, count: 1 } }, allyNamed('นินจามอดเกราะ ฮิเงนากะ')] }, [{ do: 'exhaustAllOpponent', filter: { types: SPIRITISH } }])]),
  ],
  'นกยูงหงส์ขาว ซิลเวียส': [
    onSummon(ALL3, [may('เปิดการ์ดบนสุดเด็ค 6 ใบ: อัญเชิญการ์ดเบรฟเผ่า [อิมาจิน] กี่ใบก็ได้ไม่จ่ายคอสต์', [{ do: 'revealSummon', count: 6, filter: IMAGINE_BRAVE, max: null, rest: 'trash' }])]),
    onAttack(L23, [may('เปิดการ์ดบนสุดเด็ค 3 ใบ: นำการ์ดสปิริตเผ่า [กรงเล็บวิหค] 1 ใบขึ้นมือ', [{ do: 'revealPickRestTrash', count: 3, filter: { types: ['spirit'], family: 'กรงเล็บวิหค' } }])]),
  ],

  // ================================================================ อิมาจินเบรฟ
  เทพมารเขาเดียว: [
    imagineBase,
    side([may('ใช้การ์ดเมจิคสีแดงในมือ 1 ใบไม่จ่ายคอสต์', [{ do: 'useMagicFromHandFree', filter: { types: ['magic'], color: 'red' } }], { handHas: { types: ['magic'], color: 'red' } })]),
    side([may('เปิดการ์ดบนสุดเด็ค 3 ใบ: นำการ์ดเมจิค 1 ใบขึ้นมือ', [{ do: 'revealPickRestTrash', count: 3, filter: { types: ['magic'] } }])]),
  ],
  เทพมารสองหัว: [imagineBase, side([destroy(6000, { per: { allies: { types: SPIRIT, atMaxLevel: true } } })]), side([{ do: 'maxLevelThisTurn', target: 'allies', filter: { types: SPIRIT, families: ['มนุษย์มังกร', 'เจ้าทะเล'] } }])],
  เทพมารไดโนเสาร์: [imagineBase, side([destroy(10000)], { selfCoresAtLeast: 4 }), side([{ do: 'voidCore', to: 'ally', count: 2, filter: { family: 'มังกรดิน' } }])],
  เทพมารคำสาป: [
    imagineBase,
    side([destroy(5000, { per: { allies: { types: SPIRIT, families: ['มังกรมรณะ', 'มังกรโบราณ'] } } })]),
    side([removeCores(1, { untilOne: true, per: { allies: { types: SPIRIT, families: ['มังกรมรณะ', 'มังกรโบราณ'] } } })]),
  ],
  เทพมารมังกรจักรกล: [imagineBase, side([{ do: 'opponentDiscards', count: 1 }]), side([{ do: 'bounceOpponent', filter: { types: SPIRIT, maxCost: 6 } }])],
  เทพมารศักดิ์สิทธิ์: [
    imagineBase,
    side([may('อัญเชิญการ์ดสปิริตในแทรช (คอสต์ไม่เกินจำนวนคอร์ในไลฟ์) 1 ใบไม่จ่ายคอสต์', [{ do: 'summonFromTrashFree', filter: { types: ['spirit'], maxCostLife: true } }])]),
    side([{ do: 'allyCoreToLife', filter: {}, self: true }], { lifeAtMost: 5 }),
  ],
  เทพมารสัตว์กระดูก: [
    imagineBase,
    side([removeCores(1, { oneTarget: true, per: { trashCards: { types: ['spirit'], family: 'ผีอมตะ' } } })]),
    side([draw1, { do: 'discard', count: 1 }]),
  ],
  เทพมารแมลงเกราะ: [imagineBase, side([{ do: 'battleUnblockable', maxCost: 4 }]), side([{ do: 'opponentNoBurstThisTurn' }])],
  เทพมารเสือดาว: [imagineBase, side([{ do: 'coresOffEveryOpponent', filter: { types: SPIRIT, state: 'exhausted' } }]), side([exhaust(1, { per: { allies: { types: SPIRIT, families: ['ศาสตราสมิง', 'วิญญาณสมิง'] } } })])],
  เทพมารอินทรี: [imagineBase, side([exhaust(1, { filter: { types: SPIRIT, maxLevel: 1 }, per: { allies: { types: SPIRIT, family: 'กรงเล็บวิหค' } } })]), side([{ do: 'opponentLevelOneThisTurn' }])],
  เทพมารอัคคี: [
    imagineBase,
    side([{ do: 'destroyChosenOpponent', filter: { types: SPIRITISH, maxBpSelf: true } }]),
    side([may('ทิ้งเบิร์สของคู่แข่ง 1 ใบ: ในเทิร์นนี้ สปิริตทั้งหมดของเรา BP+5000', [{ do: 'discardOpponentBurst' }, { do: 'buffAllies', amount: 5000 }], { opponentHasBurst: true })]),
  ],
  เทพมารวายุ: [
    imagineBase,
    side([{ do: 'pairBlock' }]),
    side([
      may(
        'ทำลายสปิริตคอสต์ไม่เกิน 4 ของคู่แข่ง 1 ตัว: คู่แข่งใช้เมจิคสีเดียวกับตัวที่ถูกทำลายไม่ได้',
        [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, maxCost: 4 } }, { do: 'opponentNoMagicThisTurn', colorsOfDestroyed: true }],
        { opponentHas: { types: SPIRIT, maxCost: 4 } },
      ),
    ]),
  ],

  // ================================================================ เน็กซัส
  อิมาจินแห่งเปลวเพลิงที่ตื่นขึ้น: [onImagineSummoned(ALL2, [destroy(5000)]), { kind: 'staticBp', levels: [2], if: ownAttackStep, scope: { own: { types: SPIRIT, hasBraves: true } }, amount: 3000 }],
  ประตูชัยแห่งศักดิ์สิทธิ์และอสูร: [onImagineSummoned(ALL2, [draw1]), { kind: 'trigger', on: 'allyAttack', levels: [2], if: ownAttackStep, subject: { braved: true }, steps: [removeCores(1)] }],
  อิมาจินแห่งสายลมที่หลับใหล: [onImagineSummoned(ALL2, [{ do: 'voidCore', to: 'reserve', count: 1 }]), { kind: 'trigger', on: 'endStep', levels: [2], steps: [{ do: 'refreshAllAllies', filter: { types: SPIRIT, hasBraves: true } }] }],

  // ================================================================ เมจิค
  อิมาจินดรอว์: [
    { kind: 'magic', timing: 'main', steps: [{ do: 'draw', count: 2 }, { do: 'revealSummon', count: 3, filter: IMAGINE_BRAVE, max: 1, rest: 'trash' }] },
    { kind: 'magic', timing: 'flash', steps: [{ do: 'buffChosen', amount: 3000, filter: { types: SPIRIT } }] },
  ],
  เฟลมโบลว์: [{ kind: 'magic', timing: 'flash', steps: [{ do: 'destroyAllOpponent', filter: { types: SPIRIT, maxBp: 10000 } }, when(hasImagineHost, [{ do: 'destroyChosenOpponent', filter: { types: SPIRIT, hasBraves: true } }])] }],
  อิมาจินรีเทิร์น: [{ kind: 'magic', timing: 'flash', steps: [{ do: 'summonFromTrash', filter: IMAGINE_BRAVE }] }],
  เดธฮาซาร์ด: [{ kind: 'magic', timing: 'flash', steps: [when(hasImagineHost, [removeCores(4, { opponentChooses: true })], [removeCores(3, { opponentChooses: true })])] }],
  ดับเบิลโซนิค: [{ kind: 'magic', timing: 'flash', steps: [when(hasImagineHost, [exhaust(2)], [{ do: 'opponentExhaustsOwn', count: 2, filter: { types: SPIRIT } }])] }],
  แอสเซมเบิลวินด์: [{ kind: 'magic', timing: 'flash', steps: [{ do: 'imagineJoin', filter: IMAGINE_BRAVE, then: [{ do: 'refreshChosen' }] }] }],
};

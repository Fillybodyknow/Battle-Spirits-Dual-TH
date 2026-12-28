/**
 * เสียงประกอบ (SFX)
 * - ค่าเริ่มต้น: สังเคราะห์ด้วย Web Audio API (ไม่ต้องมีไฟล์)
 * - ใช้เสียงของตัวเอง: วางไฟล์ assets/sounds/<ชื่อ>.mp3|wav|ogg (ชื่อตาม SfxName) จะเล่นไฟล์นั้นแทน
 */

export type SfxName =
  | 'click'
  | 'hover'
  | 'core'
  | 'draw'
  | 'place'
  | 'activate'
  | 'magic'
  | 'flash'
  /** ป้ายใหญ่ (โทน burst/good/bad) และ Final Blow */
  | 'burst'
  /** การ์ด Burst ทำงาน (ไม่มีไฟล์ = ใช้ไฟล์ activate) */
  | 'burstCard'
  /** เซ็ทการ์ด Burst คว่ำลงช่อง */
  | 'burstSet'
  /** Brave รวมร่าง */
  | 'brave'
  /** Bunshin: ร่างแยกหลุดออกจากร่างต้น (เสียงแยกร่าง + เสียงสะท้อน) */
  | 'bunshin'
  | 'turn'
  | 'step'
  | 'tick'
  | 'chain'
  /** ฉากต่อ Chain: การ์ดพุ่งเข้ากอง */
  | 'chainIn'
  /** ฉากต่อ Chain: โซ่ลากมาต่อ */
  | 'chainRattle'
  /** ฉากต่อ Chain: ล็อก (Chain 2) */
  | 'chainLock'
  /** ฉากต่อ Chain: ล็อกแบบหนัก (Chain 3 ขึ้นไป) */
  | 'chainLockHeavy'
  /** ฉากต่อ Chain: เลข Chain พลิก */
  | 'chainNumber'
  /** ฉากต่อ Chain: เสียงฮึมช่วงค้าง */
  | 'chainDrone'
  | 'resolve'
  | 'swish'
  | 'whoosh'
  /** ผู้โจมตีชนเป้าหมาย (ไม่มีไฟล์ = ใช้เสียง impact) */
  | 'attackHit'
  | 'impact'
  | 'shatter'
  | 'fade'
  | 'damage'
  | 'bigdamage'
  | 'buff'
  | 'xrare'
  /** ฉากเปิดเกม: ป้าย "GATE OPEN" (ประตูเปิด) */
  | 'duelStart'
  /** ฉากเปิดเกม: ป้าย "KAIHO!!" กระแทกลง (ไม่มีไฟล์ = ใช้ไฟล์ bigdamage) */
  | 'kaiho'
  /** Life เป็น 0: วงระเบิดตรงจุดชน + ช่วงสโลว์จนถึงจังหวะปล่อย (มีไฟล์ = เล่นความเร็วจริงไม่ช้าตามภาพ · ไม่มีไฟล์ = ใช้ไฟล์ bigdamage แบบเดิม) */
  | 'lethalRing'
  /** หน้าไตเติล: แตะเริ่ม → ฉากวาร์ปการ์ดพุ่ง (ไม่มีไฟล์ = ใช้ไฟล์ whoosh) */
  | 'titleWarp'
  /** ฉากเปิดเกม (ประตูผนึก): เบสทุ้มต่ำต่อเนื่องตลอดฉาก ~7 วิ (ไม่มีไฟล์ = สังเคราะห์) */
  | 'gateDrone'
  /** ฉากเปิดเกม: หินครูด + โซ่ลาก ช่วงพื้นสั่นก่อนประตูเปิด ~0.9 วิ (ไม่มีไฟล์ = สังเคราะห์) */
  | 'gateGrind'
  /** ฉากเปิดเกม: โซ่/แม่กุญแจโลหะขาด (จุดขาดต้นไฟล์) (ไม่มีไฟล์ = สังเคราะห์) */
  | 'chainBreak'
  /** ฉากเปิดเกม: ประตูผนึกเปิด = แรงอัดทุ้มหนัก + พลังมืดพุ่งออก ~2 วิ (ไม่ใช้เสียงร้อง · ไม่มีไฟล์ = สังเคราะห์) */
  | 'gateOpen'
  /** หน้าไตเติล: โหลดเสร็จ → แสงวาบเข้าหน้าหลัก (ไม่มีไฟล์ = ใช้ไฟล์ impact) */
  | 'titleEnter'
  /** โยนเหรียญตัดสินใครเริ่มก่อน (จุดเหรียญตกอยู่ที่ ~780ms) */
  | 'coin'
  | 'win'
  | 'error'
  // ---- ชุดเสียงที่เจ้าของโปรเจกต์เพิ่ม (2026-12-16 · ต้นฉบับใน assets/sounds/source · จุดดังของแต่ละไฟล์ = SFX_HIT_AT)
  /** การ์ดลงสนาม (อัญเชิญ/วางเน็กซัส ปกติ) */
  | 'summon'
  /** การ์ดลงสนามแบบหนัก (X-Rare ขึ้นไป / ท่ากระแทก) */
  | 'summonHeavy'
  /** ฉากนำก่อน Cut-in (เจ้าของโปรเจกต์ 2026-12-19): เจ็มสีของการ์ดก่อตัวกลางจอ (ประกายคริสตัลไล่ขึ้น ~0.2 วิ · ไม่มีไฟล์ = สังเคราะห์) */
  | 'gemForm'
  /** ฉากนำก่อน Cut-in: เจ็มเต้น 1 จังหวะ (ทุ้มแบบหัวใจเต้น + คริสตัลก้องเบา ๆ · เล่น 2 ครั้ง) */
  | 'gemPulse'
  /** ฉากนำก่อน Cut-in: เจ็มแตกเป็นเสี่ยง (ตรงจังหวะการ์ดทุบ ซ้อนกับเสียง Cut-in ตามธาตุ · จุดแตกอยู่ต้นไฟล์) */
  | 'gemShatter'
  /** ป้าย ATTACK STEP */
  | 'battlePhase'
  /** การ์ดลงแทรช (ถูกทำลาย / เมจิคใช้เสร็จ) */
  | 'toTrash'
  /** แผ่นสนามของผู้แพ้แตก (หน้าผลการดวล) */
  | 'fieldCrumble'
  /** โดนโจมตีตรงแบบหนัก (ไลฟ์ลดจากการโจมตีที่ไม่มีผู้ป้องกัน) */
  | 'directAttack'
  /** จั่วการ์ดหายาก (M / X ขึ้นไป) ใน Draw Step */
  | 'destinyDraw'
  /** BP+ */
  | 'bpUp'
  /** BP- */
  | 'bpDown'
  /** ไร้ผล (เมจิค/เบิร์สไร้ผล · การ์ดบนสนามสูญเสียเอฟเฟกต์): ไฟฟ้าช็อตเปรี๊ยะในการ์ด → เสียงดับลงตอนการ์ดเป็นสีเทา (~1.2 วิ · ไม่ใช้เสียงแตก/สูญสลาย = ไม่สับสนกับถูกทำลาย) */
  | 'negate'
  /** ฉากเปิดเกม: โซลคอร์ฟ้า/แดงของสองฝั่งพุ่งมาชนกันกลางจอ (แสงวาบ + คลื่นกระแทก + สายฟ้า) · ไฟล์มีเสียงพุ่งเข้ามานำหน้าได้ = ใส่จุดชนใน SFX_HIT_AT */
  | 'soulClash'
  /** ผู้โจมตีวิ่งชน ตามสีของผู้โจมตี (Big = Master Rare ขึ้นไป หรือ BP ตอนชน ≥ 15000) · ท้ายไฟล์มีเสียงการ์ดระเบิด (ดู ATTACK_CUES) · ไม่มีไฟล์ = เสียงวิ่งชนแบบเดิม */
  | AttackSfx
  /** Cut-in X-Rare ตามธาตุ (assets/sounds/xrare_cut-in/<ธาตุ>.wav · ต้นไฟล์ = จังหวะทุบ: ตรงกับคลิปอ้างอิง สายฟ้าครั้งที่ 2 ≈ 370ms) · ไม่มีไฟล์ = เสียง Cut-in กลางเดิม */
  | CutinSfx
  /** Cut-in X-Rare เผ่าดีว่า (ธีมเวทีไอดอล · ไฟล์ xrare_cut-in/IDOL.wav · ไม่มีไฟล์ = ชุดเสียงกลางเดิม) */
  | 'cutinIdol'
  /** ท่าปิดเกม "ศรปิดดาราจักร" (finishers.ts · จังหวะใน SAGITTO_MS): ดาวผุด / คันธนูกาง / ง้าง / ปล่อยศร / ศรปักไลฟ์ / แสงทองระเบิดตอนปล่อยสโลว์ · ไม่มีไฟล์ = ยืมเสียงเดิม */
  | SagittoSfx
  /** หน้าทดลองเปิดซอง (ธีมแท่นผนึกคอร์ · prompt + จังหวะ = assets/sounds/SFX-PROMPTS.md) · ไม่มีไฟล์ = ยืมเสียงเดิม (ALIAS) หรือเงียบ */
  | PackSfx;

export type SagittoSfx = 'sagittoRise' | 'sagittoBow' | 'sagittoDraw' | 'sagittoShot' | 'sagittoHit' | 'sagittoNova';

export type PackSfx =
  /** หมุนวงซองไปหนึ่งช่อง */
  | 'packSpin'
  /** เลือกซอง: ซองอื่นจมลงวงเวท ซองที่เลือกลอยมากลางแท่น */
  | 'packPick'
  /** คอร์พุ่งมาที่วงเวท (430ms ก่อนฝัง) */
  | 'coreFly'
  /** คอร์ฝังช่องวงเวท: ฟ้า / ทอง / โซลคอร์แดง */
  | 'coreSet'
  | 'coreSetGold'
  | 'coreSetSoul'
  /** เปลือกผลึกก่อตัว → ร้าว (820ms ก่อนแตก) / แตก */
  | 'crystalGrow'
  | 'crystalBreak'
  /** ฉากแทรก: ชิ้นเจ็มต่อกันเป็นภาพ → แตกออก (ครบที่ 820ms · รวม 1700ms) */
  | 'gemMosaic'
  /** วงผนึกเริ่มหมุน */
  | 'sealTurn'
  /** ซองแตก (ดังตั้งแต่ต้นไฟล์) */
  | 'sealBreak'
  /** การ์ดทั้งชุดพุ่งจากวงเวทลงแถว (~1.2 วิ) */
  | 'cardsRise'
  /** ประกายวิ่งผ่านแถว */
  | 'rowGlint'
  /** หงายได้ R / M */
  | 'revealRare'
  | 'revealMaster'
  /** เก็บการ์ดทั้งแถว */
  | 'packCollect';

/** ธาตุของการโจมตี (ตามสีแรกของผู้โจมตี) · ใช้ทั้งเสียงวิ่งชนและ FX ธาตุ (ElementFx.tsx) */
export type AttackElement = 'Fire' | 'Water' | 'Wind' | 'Light' | 'Dark' | 'Divine';
export type AttackSfx = `attack${AttackElement}${'' | 'Big'}`;

/**
 * จังหวะในไฟล์เสียงวิ่งชน (วินาที · อ่านจากกราฟเสียง): ไฟล์ = เสียงธาตุ → เสียงชน → เสียงการ์ดระเบิด
 * hit = เสียงชนเริ่ม (ตั้งให้ตรงจังหวะการ์ดชน) · cut = เสียงระเบิดเริ่ม (ผู้ป้องกันถูกทำลาย = ภาพแตกเลื่อนไปตรงนี้ · ไม่มีใครถูกทำลาย = หยุดเสียงตรงนี้)
 * ไม่มี cut = ไฟล์ไม่มีเสียงระเบิด · เปลี่ยนไฟล์เสียงชุดนี้ต้องวัดค่าใหม่
 */
export const ATTACK_CUES: Record<AttackSfx, { hit: number; cut?: number; /** ไม่เล่นเสียง shatter/impact ของการ์ดที่ถูกทำลายจากการโจมตีนี้ (ท้ายไฟล์ดังเป็นเสียงแตกอยู่แล้ว ซ้อนกัน) */ noShatter?: true; /** หยุดเสียงที่วินาทีนี้เสมอ (ไม่เลื่อนภาพแตกแบบ cut) · ตัดท้ายไฟล์ที่ซ้อนกับเสียง shatter ของการ์ดถูกทำลายแบบมาตรฐาน */ stop?: number }> = {
  // 0.46–0.48 เงียบลง → 0.50 ดังขึ้นทันที = ชน (เจ้าของโปรเจกต์ฟังวิดีโอเทียบ 2026-12-15: เสียงชนอยู่ต้นไฟล์ · ค่า 1.30 ที่วัดจากกราฟอย่างเดียวผิด)
  // ไม่ใส่ cut: การ์ดปกติใช้ภาพถูกทำลายมาตรฐาน (ไม่เลื่อนภาพแตกตามเสียงระเบิด · เหมือน attackFire · เจ้าของโปรเจกต์กำหนด)
  // stop 1.26: ท้ายไฟล์ 1.28+ = น้ำแตกดังมาก ซ้อนกับเสียง shatter ตอนการ์ดแตก (เจ้าของโปรเจกต์ฟังแล้วบอกว่าเสียงแตกซ้อนกัน)
  attackWater: { hit: 0.5, stop: 1.26 },
  // 0.64–0.70 เงียบลง → 0.72 ดังขึ้นทันที = ชน · 1.86 ยอดแรงสุดของไฟล์ = ระเบิด (เจ้าของโปรเจกต์ฟังยืนยันจุดชน 2026-12-15 · เดิม 1.50 ผิด)
  attackWaterBig: { hit: 0.72, cut: 1.86 },
  // 0.62 = ชน (เจ้าของโปรเจกต์ฟังวิดีโอเทียบยืนยัน 2026-12-15 · เดิม 0.60 กะเอา) · ไม่ใส่ cut (การ์ดปกติใช้ภาพถูกทำลายมาตรฐาน)
  // stop 1.42: 1.44+ ลมกระโชกแรงสุดของไฟล์ ซ้อนกับเสียง shatter
  attackWind: { hit: 0.62, stop: 1.42 },
  // 0.74 = ชน · 1.68 ดังขึ้นทันที (สุด 1.72) = ระเบิด (เจ้าของโปรเจกต์ฟังยืนยันทั้งสองจุด 2026-12-15)
  attackWindBig: { hit: 0.74, cut: 1.68 },
  attackFire: { hit: 0.33 },
  // 0.22–0.86 ชาร์จดังขึ้น → 0.88–0.98 เงียบลง (พุ่ง) → 1.00 ดังขึ้นทันที = ชน (เจ้าของโปรเจกต์รายงาน: เดิม 0.20 ไม่ใช่ช่วงชน)
  attackFireBig: { hit: 1.0, cut: 1.68 },
  // 0.43 = ชน (เจ้าของโปรเจกต์ฟังวิดีโอเทียบยืนยัน 2026-12-15 · เดิม 0.30 กะเอา) · ไม่ใส่ cut/stop: ไฟล์สั้น เงียบลงก่อนเสียง shatter
  attackLight: { hit: 0.43 },
  // 0.50 = ชน · 1.26 ดังขึ้นทันที (สุด 1.30) = ระเบิด (เจ้าของโปรเจกต์ฟังยืนยันทั้งสองจุด 2026-12-15)
  attackLightBig: { hit: 0.5, cut: 1.26 },
  // 0.20 = ชน (กระแทกแรกของไฟล์ · เจ้าของโปรเจกต์ฟังวิดีโอเทียบยืนยัน 2026-12-15) · ไม่ใส่ cut (การ์ดปกติใช้ภาพถูกทำลายมาตรฐาน)
  // stop 0.98: 1.00+ กระแทกแรงสุดของไฟล์ ซ้อนกับเสียง shatter
  attackDark: { hit: 0.2, stop: 0.98 },
  // 0.63 = ชน · 1.56 ดังขึ้นทันที (สุด 1.60) = ระเบิด (เจ้าของโปรเจกต์ฟังยืนยันทั้งสองจุด 2026-12-15)
  attackDarkBig: { hit: 0.63, cut: 1.56 },
  // 0.79 = ชน (เจ้าของโปรเจกต์ฟังวิดีโอเทียบยืนยัน 2026-12-15 · เดิม 0.75 กะเอา) · ไม่ใส่ cut
  // ไม่ใส่ stop: เล่นจนจบไฟล์ (ลอง stop 1.38 แล้วฟังเหมือนถูกตัด · เจ้าของโปรเจกต์เลือกเล่นเต็มแม้ซ้อนกับเสียง shatter)
  // noShatter: ท้ายไฟล์ดังทับจังหวะการ์ดแตก = ไม่เล่นเสียง shatter ซ้อน (เจ้าของโปรเจกต์ 2026-12-15)
  attackDivine: { hit: 0.79, noShatter: true },
  // 0.88 = ชน · 1.60 = ระเบิด (ยอดแรกของช่วงดังสุด) · เจ้าของโปรเจกต์ฟังวิดีโอเทียบเลือกทั้งสองจุด 2026-12-15
  attackDivineBig: { hit: 0.88, cut: 1.6 },
};
/** เสียงระเบิดในไฟล์ดังหลังเสียงชนกี่ ms (ไม่มีเสียงระเบิด = 0) */
export const attackBoomLag = (name: AttackSfx): number => {
  const c = ATTACK_CUES[name];
  return c.cut === undefined ? 0 : Math.round((c.cut - c.hit) * 1000);
};
/** สีการ์ด → ธาตุ (เหลือง = Divine เจ้าของโปรเจกต์กำหนด) */
const ATTACK_ELEMENT: Record<string, AttackElement> = { red: 'Fire', blue: 'Water', green: 'Wind', yellow: 'Divine', purple: 'Dark', white: 'Light' };
export const attackElementOf = (color: string | undefined): AttackElement | null => (color && ATTACK_ELEMENT[color]) || null;
export const attackSfxName = (element: AttackElement, big: boolean): AttackSfx => `attack${element}${big ? 'Big' : ''}`;
export type CutinSfx = `cutin${AttackElement}`;
export const cutinSfxName = (element: AttackElement): CutinSfx => `cutin${element}`;
const CUTIN_ELEMENTS: AttackElement[] = ['Fire', 'Water', 'Wind', 'Light', 'Dark', 'Divine'];

const files = import.meta.glob('../../../assets/sounds/*.{mp3,wav,ogg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
/** ไฟล์ของแต่ละเสียง: `<ชื่อ>.wav` หรือหลายแบบ `<ชื่อ>-1.wav`, `<ชื่อ>-2.wav` … (สุ่มเล่นทีละแบบ ไม่ให้ซ้ำซาก) */
const FILE: Partial<Record<SfxName, string[]>> = {};
for (const [path, url] of Object.entries(files)) {
  const name = path.split('/').pop()!.replace(/\.[^.]+$/, '').replace(/-\d+$/, '') as SfxName;
  (FILE[name] ??= []).push(url);
}
// เสียง Cut-in ตามธาตุ: ชื่อไฟล์ = ธาตุ (FIRE.wav / DARK.wav …)
const cutinFiles = import.meta.glob('../../../assets/sounds/xrare_cut-in/*.{mp3,wav,ogg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
for (const [path, url] of Object.entries(cutinFiles)) {
  const base = path.split('/').pop()!.replace(/\.[^.]+$/, '').toLowerCase();
  const el = CUTIN_ELEMENTS.find((e) => e.toLowerCase() === base);
  if (el) (FILE[cutinSfxName(el)] ??= []).push(url);
  else if (base === 'idol') (FILE.cutinIdol ??= []).push(url);
}
/** ไม่มีไฟล์ของเสียงนี้ = ใช้ไฟล์ของอีกเสียงแทน (ถ้ามี) ก่อนตกไปใช้เสียงสังเคราะห์ */
const ALIAS: Partial<Record<SfxName, SfxName>> = {
  magic: 'activate',
  flash: 'activate',
  burstCard: 'activate',
  attackHit: 'impact',
  kaiho: 'bigdamage',
  lethalRing: 'bigdamage',
  titleWarp: 'whoosh',
  titleEnter: 'impact',
  // ชุดเสียงใหม่: ไม่มีไฟล์ = ใช้เสียงเดิมของจังหวะนั้น
  summon: 'place',
  summonHeavy: 'place',
  battlePhase: 'step',
  toTrash: 'whoosh',
  fieldCrumble: 'shatter',
  directAttack: 'bigdamage',
  destinyDraw: 'magic',
  bpUp: 'buff',
  sagittoRise: 'gemForm',
  sagittoBow: 'buff',
  sagittoDraw: 'buff',
  sagittoShot: 'whoosh',
  sagittoHit: 'attackHit',
  sagittoNova: 'burst',
  // หน้าทดลองเปิดซอง
  packSpin: 'hover',
  packPick: 'swish',
  coreSet: 'core',
  coreSetGold: 'core',
  coreSetSoul: 'gemPulse',
  crystalGrow: 'gemForm',
  crystalBreak: 'gemShatter',
  revealMaster: 'activate',
  packCollect: 'swish',
};
/**
 * จุดดัง (ms จากต้นไฟล์) ของไฟล์ที่ไม่ได้ดังตั้งแต่ต้น (มีเสียงนำ) · sfxHit เลื่อนให้จุดนี้ตรงกับจังหวะภาพ
 * = จุดเริ่มเสียงกระแทก (onset: ความดังพุ่งขึ้นทันที) ไม่ใช่จุดที่ดังที่สุด (summonHeavy เคยตั้งที่จุดดังสุด 0.96 วิ = ช้ากว่าการ์ดกระแทก 0.37 วิ · เจ้าของโปรเจกต์รายงาน) · เปลี่ยนไฟล์ต้องวัดใหม่ · ใช้เฉพาะเมื่อมีไฟล์ของเสียงนั้นเอง (ยืมไฟล์อื่น = 0)
 */
const SFX_HIT_AT: Partial<Record<SfxName, number>> = {
  summon: 40,
  summonHeavy: 590,
  toTrash: 200,
  fieldCrumble: 80,
  directAttack: 840,
  destinyDraw: 50,
  bpUp: 60,
  bpDown: 130,
  // ไฟล์ ElevenLabs ไม่มีเสียงพุ่งนำหน้า = เสียงชนเริ่มที่ต้นไฟล์ (ดังขึ้นที่ 0.04 วิ · ดังสุด 0.2 วิ)
  soulClash: 40,
  // ฉากนำ Cut-in (ไฟล์ Dark Fantasy จากเจ้าของโปรเจกต์ 2026-12-19 · วัดจุดดังสุด: gemShatter-1 0.10 วิ / -2 0.04 วิ → กลาง 70ms ให้เสียงแตกตรงภาพเจ็มแตก)
  gemShatter: 70,
  // เสียง Cut-in ตามธาตุ (xrare_cut-in/): จุดที่ไฟล์ดังถึงระดับหลัก (-6 dB จากดังสุด · วัด 2026-12-19) · ฟ้า/เขียว/ขาว/เหลือง มีช่วงดังขึ้นนำหน้า = เดิมฟังช้ากว่าภาพ (เจ้าของโปรเจกต์รายงาน)
  // เปลี่ยนไฟล์ต้องวัดใหม่
  cutinDark: 30,
  cutinFire: 80,
  cutinLight: 120,
  cutinWater: 170,
  cutinWind: 210,
  cutinDivine: 220,
  // ดีว่า (ElevenLabs แบบ A มีเสียงเชียร์ · ต้นฉบับ source/IDOL-original.wav เบา → ดัง +4.75 dB + soft limit ให้ RMS เท่า WATER -16.9 dB · 2026-12-19)
  cutinIdol: 40,
  // ศรปิดดาราจักร (ElevenLabs · เจ้าของโปรเจกต์ 2026-12-25): Draw = จุดที่เสียงตัดจบ (ตรงกับเริ่มกลั้นหายใจ) · ที่เหลือ = จุดเริ่มดัง
  sagittoDraw: 1050,
  sagittoShot: 155,
  sagittoHit: 110,
};
/** ปรับความดังของไฟล์ที่อัดมาเบา/ดังกว่าเสียงอื่น (คูณ · ไม่แก้ไฟล์ต้นฉบับ · ใช้เฉพาะเมื่อมีไฟล์ของเสียงนั้นเอง) */
const SFX_GAIN: Partial<Record<SfxName, number>> = {
  sagittoBow: 0.85,
  sagittoDraw: 0.3, // แค่ประกายบาง ๆ บนเสียงรวมพลัง
  sagittoShot: 1,
  sagittoHit: 1.35,
  sagittoNova: 0.9,
};
/** เล่นเสียงให้จุดดังของไฟล์ (SFX_HIT_AT) ตรงกับเวลา hitMs (เริ่มเล่นก่อนได้ · ติดลบ = เริ่มทันที) */
export function sfxHit(name: SfxName, hitMs: number, opts?: SfxOptions) {
  const lead = FILE[name]?.length ? (SFX_HIT_AT[name] ?? 0) : 0;
  sfx(name, Math.max(0, hitMs - lead), opts);
}
/** เสียงที่ออกแบบให้ยาวครอบช่วงสโลว์ทั้งหมดเอง = ไม่ช้าตามภาพ (เฉพาะเมื่อมีไฟล์ของตัวเอง · ยืมไฟล์อื่นอยู่ = ช้าตามเดิม) */
const NO_SLOW = new Set<SfxName>(['lethalRing', 'sagittoHit', 'sagittoNova']);
const lastPick = new Map<SfxName, number>();
function fileFor(name: SfxName): string | undefined {
  const list = FILE[name] ?? (ALIAS[name] ? FILE[ALIAS[name]!] : undefined);
  if (!list?.length) return undefined;
  if (list.length === 1) return list[0];
  // สุ่มแบบไม่ซ้ำกับครั้งก่อน
  let i = Math.floor(Math.random() * (list.length - 1));
  if (i >= (lastPick.get(name) ?? -1)) i++;
  lastPick.set(name, i);
  return list[i];
}

// ---------------------------------------------------------------- settings

const KEY = 'bs-sfx';
function load(): { on: boolean; volume: number } {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '');
    if (typeof v.on === 'boolean' && typeof v.volume === 'number') return v;
  } catch {
    /* ไม่มีค่าที่บันทึกไว้ */
  }
  return { on: true, volume: 0.6 };
}
const settings = load();
export const sfxSettings = () => ({ ...settings });
export function setSfx(next: Partial<{ on: boolean; volume: number }>) {
  Object.assign(settings, next);
  if (master) master.gain.value = settings.volume;
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* บันทึกไม่ได้ก็ไม่เป็นไร */
  }
}

// ---------------------------------------------------------------- audio graph

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
const buffers = new Map<string, AudioBuffer>();

const isRunning = (c: AudioContext) => c.state === 'running';

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = settings.volume;
    // compressor กันเสียงหลายอันซ้อนกันแล้วแตก
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  // iOS มีสถานะ 'interrupted' ด้วย (สลับแอป / ล็อกจอ / สายเข้า) = ต้อง resume เหมือนกัน
  if (!isRunning(ctx)) void ctx.resume().catch(() => {});
  return ctx;
}

/** AudioContext กลาง (BGM ใช้ร่วม) */
export const audioContext = audio;

/**
 * โหลดไฟล์เสียงที่ต้องตรงกับการแตะครั้งแรก (หน้าไตเติล: titleWarp) ไว้ก่อนผู้เล่นแตะ
 * เดิมไฟล์ถูกโหลด + ถอดรหัสตอนเล่นครั้งแรก (preloadAll เริ่มหลังแตะเริ่ม) = เสียงวาร์ปช้ากว่าการแตะ
 * ดึงไฟล์ได้ทันที แต่ถอดรหัสต้องมี AudioContext = ทำตอน pointerdown แรก (ก่อน click ที่สั่งเล่น)
 */
const raw = new Map<string, Promise<ArrayBuffer | null>>();
export function primeSfx(names: SfxName[]) {
  for (const name of names) {
    for (const url of FILE[name] ?? (ALIAS[name] ? FILE[ALIAS[name]!] : undefined) ?? []) {
      if (buffers.has(url) || raw.has(url)) continue;
      raw.set(
        url,
        fetch(url)
          .then((r) => r.arrayBuffer())
          .catch(() => null),
      );
    }
  }
  if (ctx) decodePrimed();
}
function decodePrimed() {
  const c = ctx;
  if (!c) return;
  for (const [url, p] of raw) {
    raw.delete(url);
    void p.then(async (bytes) => {
      if (!bytes || buffers.has(url)) return;
      try {
        buffers.set(url, await c.decodeAudioData(bytes));
      } catch {
        /* ตอนเล่นจะลองโหลดใหม่ */
      }
    });
  }
}

/**
 * จังหวะที่เบราว์เซอร์ยอมให้เริ่มเสียง: เมาส์ = pointerdown · นิ้ว = ตอนยกนิ้ว (touchend / click) **ไม่ใช่ pointerdown**
 * iPad/iPhone: เดิมฟัง pointerdown ครั้งเดียว = ถูกปฏิเสธแล้วไม่ลองอีก เสียงเงียบไปจนกว่าจะบังเอิญเล่นในจังหวะที่กดพอดี
 * → ฟังทุกครั้งที่แตะตลอดการเล่น (สลับแอปกลับมาแล้วเสียงถูกพัก = แตะครั้งถัดไปกลับมาเอง) · งานต่อครั้งน้อยมาก
 */
export function onUserGesture(run: () => void) {
  if (typeof window === 'undefined') return;
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(type, run, { capture: true, passive: true });
}
onUserGesture(() => {
  audio();
  if (raw.size) decodePrimed();
});
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && ctx) audio();
  });
}

type Osc = OscillatorType;

/** โทนเสียงพร้อม envelope: freq → toFreq ใน dur วินาที */
function tone(at: number, freq: number, dur: number, opts: { type?: Osc; gain?: number; to?: number; attack?: number } = {}) {
  const c = ctx!;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = opts.type ?? 'sine';
  o.frequency.setValueAtTime(freq, at);
  if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, at + dur);
  const peak = opts.gain ?? 0.3;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + (opts.attack ?? 0.005));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(master!);
  o.start(at);
  o.stop(at + dur + 0.05);
}

/** เสียงซ่า (noise) ผ่าน filter: ใช้ทำเสียงลม เสียงแตก เสียงกระแทก */
function noise(at: number, dur: number, opts: { type?: BiquadFilterType; freq?: number; to?: number; q?: number; gain?: number; attack?: number } = {}) {
  const c = ctx!;
  const s = c.createBufferSource();
  s.buffer = noiseBuf;
  const f = c.createBiquadFilter();
  f.type = opts.type ?? 'bandpass';
  f.frequency.setValueAtTime(opts.freq ?? 1200, at);
  if (opts.to) f.frequency.exponentialRampToValueAtTime(opts.to, at + dur);
  f.Q.value = opts.q ?? 1;
  const g = c.createGain();
  const peak = opts.gain ?? 0.3;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + (opts.attack ?? 0.01));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  s.connect(f).connect(g).connect(master!);
  s.start(at, Math.random() * 0.5);
  s.stop(at + dur + 0.05);
}

/**
 * ไร้ผล: ไฟฟ้าช็อตในการ์ด (ประกายไฟแตกเปรี๊ยะเป็นช่วง ๆ + เสียงหึ่งสั่น) ~0.9 วิ → เสียงดับลง (ความถี่ร่วงลง) ตอนการ์ดกลายเป็นสีเทา
 * จังหวะตาม NegateFx: ช็อต SHOCK_FROM→SHOCK_TO · สีเทาเริ่ม GRAY_FROM (ฉาก ~1.5 วิ)
 */
function negateSynth(at: number) {
  // ประกายไฟ: เสียงซ่าแหลมสั้น ๆ กระจายเป็นช่วง (หนาแน่นช่วงแรก แล้วห่างลง)
  for (let i = 0; i < 14; i++) {
    const u = i / 13;
    const t = at + u * u * 0.85 + Math.random() * 0.03;
    noise(t, 0.025 + Math.random() * 0.03, { type: 'bandpass', freq: 3200 + Math.random() * 3200, q: 3, gain: 0.16 * (1 - u * 0.6), attack: 0.002 });
  }
  // เสียงหึ่งไฟฟ้า: ซอว์ต่ำ + เสียงสั่น
  tone(at, 98, 0.9, { type: 'sawtooth', gain: 0.05, attack: 0.02 });
  tone(at, 147, 0.75, { type: 'square', gain: 0.02, attack: 0.02 });
  // ดับลง: ความถี่ร่วงจากกลางลงต่ำ (เหมือนเครื่องปิด)
  tone(at + 0.3, 520, 0.8, { type: 'sawtooth', gain: 0.07, to: 55, attack: 0.03 });
  tone(at + 0.3, 260, 0.85, { type: 'sine', gain: 0.14, to: 40, attack: 0.03 });
}

/** ฉากประตูผนึก: เบสทุ้มต่ำต่อเนื่อง (ซับ + ซอว์ผ่าน lowpass) ค่อย ๆ ดังขึ้นแล้วจาง ~7 วิ */
function gateDrone(at: number) {
  const c = ctx!;
  const END = 7.0;
  const out = c.createGain();
  out.gain.setValueAtTime(0.0001, at);
  out.gain.exponentialRampToValueAtTime(1, at + 1.2);
  out.gain.setValueAtTime(1, at + 4.85);
  out.gain.exponentialRampToValueAtTime(0.0001, at + END);
  out.connect(master!);
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(180, at);
  lp.frequency.linearRampToValueAtTime(420, at + 3.8);
  const g = c.createGain();
  g.gain.value = 0.09;
  lp.connect(g).connect(out);
  for (const [f, det] of [[36.7, -6], [36.7, 6], [55, 0]] as const) {
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = f;
    o.detune.value = det;
    o.connect(lp);
    o.start(at);
    o.stop(at + END + 0.05);
  }
  const sub = c.createOscillator();
  const sg = c.createGain();
  sub.frequency.value = 36.7;
  sg.gain.value = 0.2;
  sub.connect(sg).connect(out);
  sub.start(at);
  sub.stop(at + END + 0.05);
}
/** หินครูด: noise ทุ้มผ่าน lowpass ที่ความถี่ส่ายช้า ๆ แบบไม่เป็นจังหวะ (ไม่ใช่ลมตีเป็นจังหวะ) + โซ่ลาก (เสียงกรุ๊งกริ๊งสุ่ม) */
function gateGrind(at: number) {
  const c = ctx!;
  const D = 0.95;
  const n = c.createBufferSource();
  n.buffer = noiseBuf;
  n.loop = true;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 4;
  lp.frequency.setValueAtTime(220, at);
  for (let i = 1; i <= 6; i++) lp.frequency.linearRampToValueAtTime(180 + Math.random() * 260, at + (D * i) / 6);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(0.32, at + 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, at + D);
  n.connect(lp).connect(g).connect(master!);
  n.start(at);
  n.stop(at + D + 0.05);
  for (let i = 0; i < 7; i++) tone(at + 0.05 + Math.random() * (D - 0.2), 1900 + Math.random() * 1600, 0.07, { type: 'triangle', gain: 0.02 });
}
/** ประตูผนึกเปิด (ไม่ใช้เสียงร้อง · เจ้าของโปรเจกต์กำหนด): แรงอัดเบสหนักทันที + หินกระแทก + พลังมืดพุ่งออก (กวาดความถี่ขึ้น) + หางก้องต่ำ ~2 วิ */
function gateOpen(at: number) {
  // แรงอัดเบสหนัก (ต้นไฟล์)
  tone(at, 90, 1.4, { type: 'sine', gain: 0.32, to: 28 });
  tone(at, 180, 0.5, { type: 'sawtooth', gain: 0.08, to: 60 });
  // หินกระแทก/แตก
  noise(at, 0.6, { type: 'lowpass', freq: 2400, to: 180, gain: 0.3, attack: 0.004 });
  // พลังมืดพุ่งออก: noise กวาดขึ้นแล้วจาง
  noise(at + 0.05, 1.3, { type: 'bandpass', freq: 300, to: 2600, q: 0.7, gain: 0.14, attack: 0.25 });
  // หางก้องต่ำ (คอร์ดไมเนอร์ทุ้ม ไม่มีเสียงร้อง)
  [73.4, 87.3, 110].forEach((f) => tone(at + 0.08, f, 2, { type: 'triangle', gain: 0.07, attack: 0.15 }));
}

/** เสียงที่ไม่มีไฟล์ = เงียบ (ภาพเดินเองได้) */
const SILENT = () => {};
const SYNTH: Record<SfxName, (t: number) => void> = {
  packSpin: (t) => SYNTH.hover(t),
  packPick: (t) => SYNTH.swish(t),
  coreFly: SILENT,
  coreSet: (t) => SYNTH.core(t),
  coreSetGold: (t) => SYNTH.core(t),
  coreSetSoul: (t) => SYNTH.gemPulse(t),
  crystalGrow: (t) => SYNTH.gemForm(t),
  crystalBreak: (t) => SYNTH.gemShatter(t),
  gemMosaic: SILENT,
  sealTurn: SILENT,
  sealBreak: (t) => SYNTH.whoosh(t),
  cardsRise: SILENT,
  rowGlint: SILENT,
  revealRare: SILENT,
  revealMaster: (t) => SYNTH.flash(t),
  packCollect: (t) => SYNTH.swish(t),
  click: (t) => tone(t, 900, 0.06, { type: 'triangle', gain: 0.12 }),
  hover: (t) => tone(t, 1500, 0.03, { type: 'sine', gain: 0.04 }),
  core: (t) => {
    tone(t, 1800, 0.08, { type: 'triangle', gain: 0.12 });
    tone(t + 0.04, 2600, 0.1, { type: 'sine', gain: 0.07 });
  },
  draw: (t) => noise(t, 0.18, { type: 'highpass', freq: 2500, to: 6000, gain: 0.12 }),
  place: (t) => {
    tone(t, 140, 0.25, { type: 'sine', gain: 0.28, to: 55 });
    noise(t, 0.12, { type: 'lowpass', freq: 900, gain: 0.16 });
  },
  activate: (t) => {
    [880, 1320, 1760].forEach((f, i) => tone(t + i * 0.06, f, 0.5, { type: 'sine', gain: 0.12 }));
    noise(t, 0.4, { type: 'highpass', freq: 5000, gain: 0.05, attack: 0.08 });
  },
  magic: (t) => {
    noise(t, 0.55, { type: 'bandpass', freq: 400, to: 4000, q: 2, gain: 0.2, attack: 0.15 });
    [523, 659, 784, 1047].forEach((f, i) => tone(t + 0.25 + i * 0.05, f, 0.6, { type: 'triangle', gain: 0.1 }));
  },
  flash: (t) => {
    noise(t, 0.35, { type: 'bandpass', freq: 3000, to: 800, q: 3, gain: 0.2 });
    tone(t, 1200, 0.4, { type: 'square', gain: 0.05, to: 2400 });
    tone(t + 0.15, 1800, 0.5, { type: 'sine', gain: 0.1 });
  },
  burst: (t) => {
    tone(t, 90, 0.8, { type: 'sawtooth', gain: 0.15, to: 40 });
    noise(t, 0.9, { type: 'lowpass', freq: 2000, to: 200, gain: 0.22 });
    [392, 523, 784].forEach((f) => tone(t + 0.1, f, 0.9, { type: 'square', gain: 0.035 }));
  },
  burstCard: (t) => SYNTH.burst(t),
  burstSet: (t) => {
    // การ์ดคว่ำลงช่อง: ตุบเบา ๆ + ประกายต่ำ
    tone(t, 180, 0.2, { type: 'sine', gain: 0.18, to: 70 });
    noise(t, 0.1, { type: 'lowpass', freq: 1200, gain: 0.12 });
    tone(t + 0.04, 523, 0.35, { type: 'triangle', gain: 0.05 });
  },
  brave: (t) => {
    // รวมร่าง: ล็อกโลหะ + คอร์ดขึ้น
    noise(t, 0.12, { type: 'highpass', freq: 4000, gain: 0.1 });
    tone(t, 140, 0.3, { type: 'sine', gain: 0.22, to: 60 });
    [523, 784, 1047].forEach((f, i) => tone(t + 0.05 + i * 0.05, f, 0.4, { type: 'triangle', gain: 0.08 }));
  },
  bunshin: (t) => {
    // แยกร่าง: ลมวูบ + เสียงใสไล่ขึ้นแล้วสะท้อนซ้ำ 3 ครั้ง (ร่างเงาที่ซ้อนกัน)
    noise(t, 0.28, { type: 'bandpass', freq: 1200, to: 5000, q: 1.2, gain: 0.14, attack: 0.04 });
    [0, 0.09, 0.18].forEach((d, i) => {
      const g = 0.1 * (1 - i * 0.3);
      tone(t + d, 660, 0.22, { type: 'triangle', gain: g, to: 1320 });
      tone(t + d + 0.02, 990, 0.25, { type: 'sine', gain: g * 0.7, to: 1980 });
    });
    tone(t, 220, 0.35, { type: 'sine', gain: 0.12, to: 110 });
  },
  turn: (t) => {
    tone(t, 196, 1.2, { type: 'sine', gain: 0.16 });
    tone(t, 392, 1.0, { type: 'triangle', gain: 0.08 });
    noise(t, 0.4, { type: 'highpass', freq: 3000, gain: 0.06 });
  },
  step: (t) => {
    noise(t, 0.3, { type: 'bandpass', freq: 800, to: 3000, q: 1.5, gain: 0.15 });
    tone(t + 0.1, 660, 0.3, { type: 'triangle', gain: 0.1 });
  },
  tick: (t) => {
    tone(t, 1046, 0.12, { type: 'triangle', gain: 0.06 });
    noise(t, 0.08, { type: 'highpass', freq: 3500, gain: 0.03 });
  },
  chain: (t) => {
    // เสียงโซ่โลหะ: ความถี่สูงหลายเสียงไม่เป็นฮาร์โมนิก
    [2400, 3150, 4100].forEach((f, i) => tone(t + i * 0.015, f, 0.22, { type: 'square', gain: 0.04 }));
    noise(t, 0.12, { type: 'highpass', freq: 4000, gain: 0.12 });
  },
  // ---------------- ฉากต่อ Chain (เรียงตามไทม์ไลน์ของ ChainAddFx: พุ่งเข้า → โซ่ลาก → ล็อก → เลขพลิก)
  chainIn: (t) => {
    // ลมพุ่ง + ประกายเวทไล่ขึ้น
    noise(t, 0.45, { type: 'bandpass', freq: 300, to: 3500, q: 1, gain: 0.16, attack: 0.2 });
    tone(t, 110, 0.5, { type: 'triangle', gain: 0.1, to: 220, attack: 0.15 });
    [1568, 2093, 2637].forEach((f, i) => tone(t + 0.08 + i * 0.05, f, 0.55, { type: 'sine', gain: 0.045 }));
  },
  chainRattle: (t) => {
    // โซ่โลหะกระทบกันทีละข้อ (ความถี่ไม่เป็นฮาร์โมนิก = เสียงโลหะ)
    for (let i = 0; i < 6; i++) {
      const at = t + i * 0.06;
      const k = 1 + (i % 3) * 0.07;
      [2600 * k, 3420 * k, 4310 * k].forEach((f) => tone(at, f, 0.08, { type: 'square', gain: 0.028 }));
      noise(at, 0.05, { type: 'highpass', freq: 5000, gain: 0.09 });
    }
  },
  chainLock: (t) => {
    // กระแทกทุ้ม + โลหะก้อง
    tone(t, 72, 0.9, { type: 'sine', gain: 0.36, to: 38 });
    noise(t, 0.55, { type: 'lowpass', freq: 2600, to: 150, gain: 0.26 });
    noise(t, 0.12, { type: 'highpass', freq: 6000, gain: 0.12 });
    [523, 1059, 1571, 2361].forEach((f, i) => tone(t + 0.005 * i, f, 1.1, { type: 'triangle', gain: 0.055 }));
  },
  chainLockHeavy: (t) => {
    // Chain ยาว: ล็อกหนักขึ้น มีแรงกระแทกซ้ำและเสียงโลหะต่ำกว่า
    tone(t, 64, 1.2, { type: 'sine', gain: 0.4, to: 30 });
    tone(t, 128, 0.9, { type: 'sawtooth', gain: 0.09, to: 48 });
    noise(t, 0.7, { type: 'lowpass', freq: 3200, to: 120, gain: 0.3 });
    noise(t, 0.14, { type: 'highpass', freq: 5500, gain: 0.14 });
    noise(t + 0.13, 0.4, { type: 'lowpass', freq: 1400, to: 120, gain: 0.18 });
    [392, 788, 1183, 1771, 2493].forEach((f, i) => tone(t + 0.005 * i, f, 1.4, { type: 'triangle', gain: 0.05 }));
  },
  chainNumber: (t) => {
    tone(t, 1760, 0.3, { type: 'triangle', gain: 0.13 });
    tone(t + 0.04, 2637, 0.4, { type: 'sine', gain: 0.08 });
  },
  chainDrone: (t) => {
    // ฮึมต่ำช่วงการ์ดค้างในกอง (ค่อย ๆ หายก่อนฉากจาง)
    tone(t, 55, 1.3, { type: 'sine', gain: 0.12, attack: 0.3 });
    tone(t, 82.5, 1.3, { type: 'triangle', gain: 0.045, attack: 0.3 });
  },
  resolve: (t) => {
    noise(t, 0.4, { type: 'bandpass', freq: 600, to: 2500, q: 2, gain: 0.18 });
    tone(t + 0.05, 440, 0.5, { type: 'sawtooth', gain: 0.06, to: 880 });
  },
  swish: (t) => noise(t, 0.2, { type: 'bandpass', freq: 600, to: 2400, q: 1.2, gain: 0.15 }),
  whoosh: (t) => noise(t, 0.35, { type: 'bandpass', freq: 300, to: 3000, q: 0.8, gain: 0.2, attack: 0.15 }),
  impact: (t) => {
    tone(t, 120, 0.4, { type: 'sine', gain: 0.34, to: 35 });
    noise(t, 0.3, { type: 'lowpass', freq: 3000, to: 300, gain: 0.26 });
  },
  shatter: (t) => {
    noise(t, 0.5, { type: 'highpass', freq: 3500, gain: 0.2 });
    [3000, 4300, 5200, 6100].forEach((f, i) => tone(t + i * 0.03, f, 0.15, { type: 'square', gain: 0.03 }));
    tone(t, 200, 0.3, { type: 'sine', gain: 0.2, to: 60 });
  },
  fade: (t) => noise(t, 0.7, { type: 'lowpass', freq: 1500, to: 150, gain: 0.15, attack: 0.1 }),
  damage: (t) => {
    tone(t, 220, 0.35, { type: 'sawtooth', gain: 0.15, to: 110 });
    noise(t, 0.25, { type: 'lowpass', freq: 1800, gain: 0.25 });
  },
  bigdamage: (t) => {
    tone(t, 160, 0.7, { type: 'sawtooth', gain: 0.14, to: 50 });
    tone(t, 80, 0.9, { type: 'sine', gain: 0.26, to: 30 });
    noise(t, 0.6, { type: 'lowpass', freq: 4000, to: 200, gain: 0.25 });
  },
  buff: (t) => [660, 880, 1100].forEach((f, i) => tone(t + i * 0.05, f, 0.25, { type: 'triangle', gain: 0.1 })),
  xrare: (t) => {
    noise(t, 1.0, { type: 'bandpass', freq: 200, to: 5000, q: 1, gain: 0.18, attack: 0.5 });
    [262, 330, 392, 523].forEach((f) => tone(t + 0.45, f, 1.4, { type: 'sawtooth', gain: 0.035 }));
    tone(t + 0.45, 65, 1.2, { type: 'sine', gain: 0.26 });
  },
  attackHit: (t) => SYNTH.impact(t),
  gemForm: (t) => {
    // เจ็มก่อตัว: ประกายคริสตัลไล่ขึ้น + ลมแสงดูดเข้าหา
    noise(t, 0.28, { type: 'bandpass', freq: 1200, to: 7000, q: 1.4, gain: 0.12, attack: 0.18 });
    [1319, 1760, 2349, 3136].forEach((f, i) => tone(t + 0.035 * i, f, 0.35, { type: 'triangle', gain: 0.05 }));
    tone(t, 98, 0.35, { type: 'sine', gain: 0.12, to: 147, attack: 0.15 });
  },
  gemPulse: (t) => {
    // เจ็มเต้น: ทุ้มแบบหัวใจเต้น + คริสตัลก้องเบา ๆ
    tone(t, 74, 0.32, { type: 'sine', gain: 0.38, to: 46 });
    noise(t, 0.08, { type: 'lowpass', freq: 900, gain: 0.12 });
    tone(t + 0.01, 1568, 0.3, { type: 'triangle', gain: 0.035 });
    tone(t + 0.01, 2093, 0.25, { type: 'sine', gain: 0.025 });
  },
  gemShatter: (t) => {
    // เจ็มแตก: คริสตัลแตกกระจาย (โทนสูงหลายเสียงสั้น ๆ ไม่เป็นจังหวะ) + แรงระเบิดแสงทุ้ม
    noise(t, 0.45, { type: 'highpass', freq: 4000, gain: 0.22, attack: 0.002 });
    for (let i = 0; i < 9; i++) tone(t + i * 0.018 + Math.random() * 0.012, 2600 + Math.random() * 4200, 0.16 + Math.random() * 0.12, { type: 'triangle', gain: 0.045 });
    tone(t, 140, 0.45, { type: 'sine', gain: 0.3, to: 40 });
    noise(t + 0.02, 0.4, { type: 'bandpass', freq: 2500, to: 600, q: 0.9, gain: 0.12 });
  },
  summon: (t) => SYNTH.place(t),
  summonHeavy: (t) => SYNTH.bigdamage(t),
  battlePhase: (t) => SYNTH.step(t),
  toTrash: (t) => SYNTH.whoosh(t),
  fieldCrumble: (t) => SYNTH.shatter(t),
  directAttack: (t) => SYNTH.bigdamage(t),
  destinyDraw: (t) => SYNTH.magic(t),
  bpUp: (t) => SYNTH.buff(t),
  bpDown: (t) => SYNTH.tick(t),
  negate: (t) => negateSynth(t),
  soulClash: (t) => {
    // พลังงานปะทะ: แสงวาบไฟฟ้าแตก + สายฟ้าแตกกระจาย + คลื่นกระแทกทุ้ม (ไม่ใช่เสียงการ์ดกระแทกโต๊ะ)
    noise(t, 0.35, { type: 'highpass', freq: 2500, gain: 0.22, attack: 0.003 });
    for (let i = 0; i < 6; i++) noise(t + 0.02 + i * 0.05 + Math.random() * 0.02, 0.04, { type: 'bandpass', freq: 3000 + Math.random() * 3000, q: 3, gain: 0.14, attack: 0.002 });
    tone(t, 160, 0.7, { type: 'sine', gain: 0.32, to: 38, attack: 0.004 });
    tone(t, 900, 0.25, { type: 'sawtooth', gain: 0.05, to: 180, attack: 0.003 });
    noise(t + 0.04, 0.6, { type: 'lowpass', freq: 900, to: 120, gain: 0.18, attack: 0.02 });
  },
  duelStart: (t) => SYNTH.xrare(t),
  kaiho: (t) => SYNTH.bigdamage(t),
  lethalRing: (t) => SYNTH.bigdamage(t),
  sagittoRise: (t) => SYNTH.gemForm(t),
  sagittoBow: (t) => SYNTH.buff(t),
  sagittoDraw: (t) => SYNTH.buff(t),
  sagittoShot: (t) => SYNTH.whoosh(t),
  sagittoHit: (t) => SYNTH.attackHit(t),
  sagittoNova: (t) => SYNTH.burst(t),
  titleWarp: (t) => SYNTH.whoosh(t),
  gateDrone: (t) => gateDrone(t),
  gateGrind: (t) => gateGrind(t),
  chainBreak: (t) => {
    // โลหะขาด: กระแทกสั้น + เสียงก้องโลหะหลายความถี่ (ไม่เป็นจังหวะ)
    noise(t, 0.25, { type: 'highpass', freq: 2500, gain: 0.22, attack: 0.002 });
    [1180, 1730, 2410, 3150].forEach((f, i) => tone(t + i * 0.012, f, 0.5 - i * 0.07, { type: 'triangle', gain: 0.05 }));
    tone(t, 140, 0.3, { type: 'sine', gain: 0.22, to: 50 });
  },
  gateOpen: (t) => gateOpen(t),
  titleEnter: (t) => SYNTH.impact(t),
  coin: (t) => {
    // เหรียญหมุนกลางอากาศ แล้วตกกระทบ (ที่ ~0.78s)
    for (let i = 0; i < 6; i++) tone(t + i * 0.11, 3200 + (i % 2) * 400, 0.05, { type: 'sine', gain: 0.025 });
    [2900, 4150, 5600].forEach((f) => tone(t + 0.78, f, 0.35, { type: 'triangle', gain: 0.06 }));
  },
  win: (t) => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(t + i * 0.14, f, 0.5, { type: 'triangle', gain: 0.15 })),
  error: (t) => {
    tone(t, 220, 0.12, { type: 'square', gain: 0.08 });
    tone(t + 0.13, 180, 0.18, { type: 'square', gain: 0.08 });
  },
  // เสียงวิ่งชนตามธาตุ: ใช้เฉพาะเมื่อมีไฟล์ (hasSfxFile) · กันพลาด = เสียงชนแบบเดิม
  ...(Object.fromEntries(Object.keys(ATTACK_CUES).map((k) => [k, (t: number) => SYNTH.impact(t)])) as Record<AttackSfx, (t: number) => void>),
  // Cut-in ตามธาตุ: ใช้เฉพาะเมื่อมีไฟล์ (hasSfxFile) · กันพลาด = เสียง xrare
  ...(Object.fromEntries(CUTIN_ELEMENTS.map((e) => [cutinSfxName(e), (t: number) => SYNTH.xrare(t)])) as Record<CutinSfx, (t: number) => void>),
  cutinIdol: (t) => SYNTH.xrare(t),
};

/**
 * รูปทรงของเสียงระเบิดท้ายไฟล์เสียงวิ่งชน (ms นับจาก cue.cut) · อ่านจากไฟล์ที่ถอดรหัสไว้แล้ว (preloadSfx) → ภาพการ์ดถูกทำลายตามเสียงจริง
 * peak = ตูมดังสุด · end = เสียงจบ (เบาลงเกิน 24 dB จากจุดดังสุด) · pops = เสียงปะทุย่อยหลังตูม
 * ยังไม่ได้ถอดรหัส / ไม่มีไฟล์ = null (ผู้เรียกใช้ค่ากลาง)
 */
/** impact = เสียงชน (ms นับจาก cut · ติดลบ) = จังหวะการ์ดชน */
export type BoomShape = { impact: number; peak: number; end: number; pops: number[] };
const boomShapes = new Map<string, BoomShape>();
export function attackBoomShape(name: AttackSfx): BoomShape | null {
  const cut = ATTACK_CUES[name].cut;
  const url = FILE[name]?.[0];
  if (cut === undefined || !url) return null;
  const hit = boomShapes.get(url);
  if (hit) return hit;
  const buf = buffers.get(url);
  if (!buf) return null;
  const sr = buf.sampleRate;
  const win = Math.round(sr * 0.01);
  const from = Math.round(cut * sr);
  const ch = buf.getChannelData(0);
  const db: number[] = [];
  for (let i = from; i + win <= ch.length; i += win) {
    let sum = 0;
    for (let j = i; j < i + win; j++) sum += ch[j]! * ch[j]!;
    db.push(10 * Math.log10(sum / win + 1e-12));
  }
  if (db.length < 5) return null;
  // ตูม = ดังสุดในช่วง 0.4 วิแรก · จบ = ช่องสุดท้ายที่ยังดังกว่า (ดังสุด − 24 dB)
  let pk = 0;
  for (let i = 0; i < Math.min(db.length, 40); i++) if (db[i]! > db[pk]!) pk = i;
  const top = Math.max(...db);
  let end = db.length - 1;
  while (end > pk && db[end]! < top - 24) end--;
  // เสียงปะทุ: ยอดเฉพาะที่ (ดังกว่าข้าง ๆ ±30 ms) ไม่เบากว่าดังสุดเกิน 7 dB ห่างกันอย่างน้อย 60 ms
  const pops: number[] = [];
  for (let i = pk + 4; i < end - 1; i++) {
    const v = db[i]!;
    if (v < top - 7) continue;
    let local = true;
    for (let j = Math.max(0, i - 3); j <= Math.min(db.length - 1, i + 3); j++) if (db[j]! > v) local = false;
    if (local && (pops.length === 0 || i * 10 - pops[pops.length - 1]! >= 60)) pops.push(i * 10);
  }
  const shape = { impact: -Math.round((cut - ATTACK_CUES[name].hit) * 1000), peak: pk * 10, end: (end + 1) * 10, pops: pops.slice(0, 14) };
  boomShapes.set(url, shape);
  return shape;
}

/** มีไฟล์เสียงของชื่อนี้เอง (ไม่นับไฟล์ที่ยืมผ่าน ALIAS) */
export const hasSfxFile = (name: SfxName): boolean => !!FILE[name]?.length;

// ---------------------------------------------------------------- play

const timers = new Set<ReturnType<typeof setTimeout>>();

/**
 * สโลว์โมชัน (Life เป็น 0): เสียงไฟล์ที่กำลังเล่น และที่เริ่มเล่นระหว่างนี้ ช้าลงตามภาพ (ทุ้มต่ำลงเหมือนเทปยืด)
 * ต่ำสุด SFX_MIN_RATE ไม่ให้เสียงทุ้มจนไม่ได้ยิน · เสียงสังเคราะห์ (ไม่มีไฟล์) และ BGM ไม่ช้าตาม
 */
const SFX_MIN_RATE = 0.25;
const playing = new Set<AudioBufferSourceNode>();
let timeScale = 1;
export function setSfxTimeScale(rate: number) {
  timeScale = Math.max(SFX_MIN_RATE, Math.min(1, rate));
  if (!ctx) return;
  for (const s of playing) s.playbackRate.setValueAtTime(timeScale, ctx.currentTime);
}

/**
 * ถอดรหัสไฟล์เสียงทุกไฟล์ไว้ล่วงหน้า (หน้าโหลดหลังแตะเริ่ม) · เดิมถอดรหัสตอนเล่นครั้งแรก = เสียงแรกของแต่ละแบบช้ากว่าภาพ
 * ต้องเรียกจาก event ที่ผู้ใช้กด (สร้าง AudioContext ได้) · onEach เรียกทุกไฟล์ที่เสร็จ (สำเร็จหรือไม่ก็ตาม)
 */
export function sfxPreloadList(): string[] {
  return [...new Set(Object.values(FILE).flat())] as string[];
}
export async function preloadSfx(urls: string[], onEach: () => void): Promise<void> {
  const c = audio();
  await Promise.all(
    urls.map(async (url) => {
      try {
        if (c && !buffers.has(url)) buffers.set(url, await c.decodeAudioData(await (await fetch(url)).arrayBuffer()));
      } catch {
        /* ไฟล์เสียหาย/โหลดไม่ได้: ตอนเล่นจะลองใหม่ หรือใช้เสียงสังเคราะห์ */
      }
      onEach();
    }),
  );
}

/** เวลาที่เสียงในไฟล์ยังได้ยินจริง (วินาที · ตัดหางเงียบที่ ElevenLabs เติมให้ครบความยาว) */
const audibleEnds = new WeakMap<AudioBuffer, number>();
function audibleEnd(buf: AudioBuffer): number {
  const hit = audibleEnds.get(buf);
  if (hit !== undefined) return hit;
  let last = 0;
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = d.length - 1; i > last; i -= 32) {
      if (Math.abs(d[i]!) > 0.004) {
        last = i;
        break;
      }
    }
  }
  const sec = last / buf.sampleRate;
  audibleEnds.set(buf, sec);
  return sec;
}

/** ตัวเลือกการเล่น · fillMs = เสียงต้องลากยาวถึงเวลานี้: ไฟล์สั้นกว่า = หลังหัวเสียงค่อย ๆ ยืดช้าลง (แบบสโลว์โมชัน) ให้ไม่มีช่วงเงียบ */
export type SfxOptions = {
  fillMs?: number;
  /** เริ่มเล่นจากวินาทีนี้ของไฟล์ (ข้ามต้นไฟล์) */
  offset?: number;
  /** หยุดที่วินาทีนี้ของไฟล์ (เฟดออก STOP_FADE วิก่อนถึง) */
  stopAt?: number;
  /** คูณความดังเฉพาะครั้งนี้ (ซ้อนกับ SFX_GAIN) */
  gain?: number;
};
const STOP_FADE = 0.1;
/** สโลว์ของ fillMs: เล่นความเร็วจริง head วิ → ลดความเร็วถึง rate ภายใน ramp วิ → เฟดหาย fade วิก่อนครบ fillMs (ปรับฟีลสโลว์ที่นี่) */
const FILL_SLOW = { head: 0.3, rate: 0.45, ramp: 0.5, fade: 0.35 };

async function playFile(name: SfxName, url: string, opts?: SfxOptions) {
  const c = audio();
  if (!c) return;
  let buf = buffers.get(url);
  if (!buf) {
    try {
      buf = await c.decodeAudioData(await (await fetch(url)).arrayBuffer());
      buffers.set(url, buf);
    } catch {
      return SYNTH[name](c.currentTime);
    }
  }
  const s = c.createBufferSource();
  s.buffer = buf;
  const slow = !(NO_SLOW.has(name) && FILE[name]?.length);
  s.playbackRate.value = slow ? timeScale : 1;
  // Life เป็น 0 (lethalRing): หัวเสียงเล่นความเร็วจริง แล้วสโลว์ลง (ทุ้มเหมือนเทปช้า) ตามภาพจนถึงจังหวะปล่อย
  // ช้าอย่างน้อย FILL_SLOW.rate (เจ้าของโปรเจกต์ขอให้สโลว์ชัดขึ้น) · ไฟล์สั้น = ช้ากว่านั้นอีกจนลากถึงจังหวะปล่อย (ไม่มีช่วงเงียบ)
  // เสียงที่ยังไม่จบตอนถึงจังหวะปล่อย = เฟดหาย ไม่ทับเสียงตอนปล่อย
  let out: AudioNode = s;
  let stopAt = 0;
  if (!slow && opts?.fillMs) {
    const end = audibleEnd(buf);
    const fill = opts.fillMs / 1000;
    const head = Math.min(FILL_SLOW.head, end * 0.3);
    if (end > head + 0.05) {
      const fitRate = (end - head) / (fill - head);
      const rate = Math.max(SFX_MIN_RATE, Math.min(FILL_SLOW.rate, fitRate));
      const t0 = c.currentTime;
      s.playbackRate.setValueAtTime(1, t0 + head);
      s.playbackRate.linearRampToValueAtTime(rate, t0 + head + FILL_SLOW.ramp);
      const g = c.createGain();
      g.gain.setValueAtTime(1, t0 + fill - FILL_SLOW.fade);
      g.gain.linearRampToValueAtTime(0.0001, t0 + fill);
      s.connect(g);
      out = g;
      stopAt = t0 + fill + 0.05;
    }
  }
  // ตัดท้ายไฟล์ (เช่น เสียงวิ่งชนที่ไม่มีใครถูกทำลาย = ไม่เล่นเสียงระเบิดท้ายไฟล์) · เวลาจริงยืดตาม playbackRate
  const offset = Math.max(0, opts?.offset ?? 0);
  if (opts?.stopAt !== undefined && out === s && opts.stopAt > offset) {
    const t0 = c.currentTime;
    const rate = s.playbackRate.value || 1;
    const end = t0 + (opts.stopAt - offset) / rate;
    const g = c.createGain();
    g.gain.setValueAtTime(1, Math.max(t0, end - STOP_FADE));
    g.gain.linearRampToValueAtTime(0.0001, end);
    s.connect(g);
    out = g;
    stopAt = end + 0.05;
  }
  const gain = (FILE[name]?.length ? (SFX_GAIN[name] ?? 1) : 1) * (opts?.gain ?? 1);
  if (gain !== 1) {
    const g = c.createGain();
    g.gain.value = gain;
    out.connect(g);
    out = g;
  }
  out.connect(master!);
  if (slow) {
    playing.add(s);
    s.onended = () => playing.delete(s);
  }
  s.start(0, offset);
  if (stopAt) s.stop(stopAt);
}

const LATE_MS = 400;
/** เล่นเสียง (delayMs = หน่วงตามไทม์ไลน์แอนิเมชัน) */
export function sfx(name: SfxName, delayMs = 0, opts?: SfxOptions) {
  if (!settings.on) return;
  const play = (c: AudioContext) => {
    const file = fileFor(name);
    if (file) void playFile(name, file, opts);
    else SYNTH[name](c.currentTime + 0.005);
  };
  const run = () => {
    const c = audio();
    if (!c) return;
    // แตะครั้งแรกของหน้า: AudioContext เพิ่งสร้าง/กำลัง resume = รอให้พร้อมแล้วเล่นทันที (เดิมทิ้งเสียงนั้นไปเลย)
    // resume ค้างได้นาน (iOS รอการแตะครั้งถัดไป): ช้าเกิน LATE_MS = ทิ้ง ไม่ให้เสียงเก่าดังรวดเดียว
    if (!isRunning(c)) {
      const at = performance.now();
      return void c.resume().then(() => performance.now() - at < LATE_MS && play(c), () => {});
    }
    play(c);
  };
  if (delayMs <= 0) return run();
  const id = setTimeout(() => {
    timers.delete(id);
    run();
  }, delayMs);
  timers.add(id);
}

/** ยกเลิกเสียงที่รอเล่น (กดข้ามแอนิเมชัน) */
export function cancelSfx() {
  timers.forEach(clearTimeout);
  timers.clear();
}

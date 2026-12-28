/**
 * ท่าปิดเกมเฉพาะใบ (เจ้าของโปรเจกต์ 2026-12-25): โจมตีไม่ถูกป้องกันแล้วไลฟ์หมดเพราะการโจมตีนั้น = เล่นฉากของการ์ดใบนั้นแทนท่าพุ่งชน
 * ตีเข้าไลฟ์แต่ยังไม่จบเกม / ถูกป้องกัน = ท่าปกติ · ไลฟ์หมดเพราะเอฟเฟกต์ของการ์ดใบนั้นเอง = ท่าใน BURN_BY_NAME (ไม่มี = ท่าปกติ)
 * เพิ่มการ์ดใหม่: ใส่ชื่อการ์ดที่นี่ + ฉากใน components/Fx.tsx (Charge → ตาม id)
 */
export type FinisherId = 'sagitto' | 'sagittoPierce' | 'magna' | 'magnaStar';

/** เวลาในฉาก (ms นับจากเริ่ม): hit = จังหวะกระทบ (ไลฟ์แตก + FINAL BLOW เริ่ม) · end = การ์ดกลับถึงช่องเดิม */
export const FINISHER_MS: Record<FinisherId, { hit: number; end: number }> = {
  sagitto: { hit: 5140, end: 7040 },
  sagittoPierce: { hit: 4380, end: 6280 },
  magna: { hit: 4470, end: 6370 },
  magnaStar: { hit: 3060, end: 4960 },
};

/** ลำดับในฉากศรปิดดาราจักร (ms): กลุ่มดาว → คันธนู → ง้าง 3 จังหวะ (pulls) → เงียบวูบ (freeze) → ปล่อย (release) → กล้องวิ่งตามศร → ถึงไลฟ์ (hit) · เสียงใน store ใช้ค่าเดียวกัน */
export const SAGITTO_MS = { rise: 800, lines: 750, bow: 1350, draw: 1800, pulls: [2060, 2760, 3460], freeze: 4140, release: 4560, hit: FINISHER_MS.sagitto.hit } as const;

/**
 * ลำดับในฉากศรทะลวงดารา (ms · ฉากเดียวกับศรปิดดาราจักร): ง้างรวด 3 จังหวะ → ปล่อย → ศรเจาะการ์ดที่ถูกทำลาย (pierce)
 * → การ์ดแตกเป็นละอองดาว (burst) ถูกดูดเข้าศร → ศรที่ใหญ่ขึ้นออกตัวอีกครั้ง (relaunch) → ทะลุไลฟ์ (hit)
 */
export const PIERCE_MS = { rise: 620, lines: 420, bow: 800, draw: 1180, pulls: [1320, 1580, 1840], freeze: 2200, release: 2500, pierce: 2820, burst: 3130, relaunch: 3900, hit: FINISHER_MS.sagittoPierce.hit } as const;
/** ท่าธนูของซาจิตโต้ (จังหวะสโลว์ / ซูเปอร์โนวาชุดเดียวกัน) */
export const isBowFinisher = (id?: FinisherId): boolean => id === 'sagitto' || id === 'sagittoPierce';

/** ลำดับในฉากดาบเดียวคืนธุลี (ms): ผนึก 3 ดวงติด → แตกเป็นเศษ → หลอมเป็นดาบ → เงื้อ (freeze = ง้างสุด) → ชาร์จ 3 จังหวะ (pulses) → เงียบวูบ (hush) → ฟัน · เสียงใน store ใช้ค่าเดียวกัน */
export const MAGNA_MS = { seals: [820, 1130, 1440], shatter: 1740, raise: 2560, freeze: 2860, pulses: [3060, 3480, 3880], hush: 4110, release: 4270, hit: FINISHER_MS.magna.hit } as const;
/** ลำดับในฉากดาวธุลีดับชีวา (ms): ดาบปักพื้น → พลังจากใบที่ฮิตถึงดาว (cores) → ดาวโต 3 จังหวะ (pulses) → ยุบเหลือจุดเดียว เงียบ (hush) → ยิง (release) → ถึงไลฟ์ (hit) */
export const STAR_MS = { plant: 620, cores: [900, 1100, 1300], pulses: [1720, 2070, 2400], hush: 2720, release: 2900, hit: FINISHER_MS.magnaStar.hit } as const;
/** รอยฟันค้างเป็นเส้นบางที่ไลฟ์นานเท่าไรก่อนแยกออกระเบิด (ms ในแอนิเมชัน · ช่วงนี้จอสโลว์อยู่ = ระเบิดตรงจังหวะปล่อยสโลว์) */
export const MAGNA_HOLD = 480;

/**
 * ศรปิดดาราจักรหลังโดน (ms ในแอนิเมชัน · เจ้าของโปรเจกต์กำหนด 2026-12-27: สโลว์เริ่มตอนคลื่นระเบิดกำลังกระจาย ไม่ใช่ตอนศรปัก):
 * boom = ระเบิด + ไลฟ์แตก · slow = เข้าสโลว์ (คลื่นออกมาแล้ว) · nova = ซูเปอร์โนวา (ตรงจังหวะปล่อยสโลว์)
 */
export const SAGITTO_HIT = { boom: 60, slow: 90, nova: 565 } as const;
/** สโลว์ของ FINAL BLOW เริ่มช้ากว่าจังหวะโดนกี่ ms */
export const slowLead = (id?: FinisherId): number => (isBowFinisher(id) ? SAGITTO_HIT.slow : 0);

/** โทนระเบิดตอนเสียไลฟ์ + ระเบิดช้ากว่าจังหวะกระทบเท่าไร (ms ในแอนิเมชัน) */
export const FINISHER_BLAST: Record<FinisherId, { tone: 'gold' | 'violet'; delay: number; /** ไม่มีลูกระเบิด (ฉากวาดเอง ไม่บังไลฟ์ที่แตก) */ bare?: boolean }> = {
  sagitto: { tone: 'gold', delay: SAGITTO_HIT.boom, bare: true },
  sagittoPierce: { tone: 'gold', delay: SAGITTO_HIT.boom, bare: true },
  magna: { tone: 'violet', delay: MAGNA_HOLD },
  magnaStar: { tone: 'violet', delay: MAGNA_HOLD },
};

const BY_NAME: Record<string, FinisherId> = {
  'เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน (REVIVAL)': 'sagitto',
  // ใบเดิม (BS13-X01): ฉากเดียวกัน ปีกคันธนูสีทองทั้งสองข้าง (ไม่มีอิมาจิน)
  'เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน': 'sagitto',
  // ดาบเดียวคืนธุลี (เจ้าของโปรเจกต์ 2026-12-26)
  'สี่ขุนนางมารแห่งดินนรก แม็กนาไมเซอร์': 'magna',
};

/** ท่าปิดเกมด้วยเอฟเฟกต์: ไลฟ์คู่แข่งหมดเพราะเอฟเฟกต์ของการ์ดใบนี้เอง (ไม่ใช่การโจมตี) */
const BURN_BY_NAME: Record<string, FinisherId> = {
  // ศรทะลวงดารา: "เมื่อโจมตี" ทำลายสปิริต/อัลติเมทคู่แข่ง แล้วส่งไลฟ์เม็ดสุดท้าย (เจ้าของโปรเจกต์ 2026-12-28)
  'เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน (REVIVAL)': 'sagittoPierce',
  // ดาวธุลีดับชีวา: Double Hit ส่งคอร์ไลฟ์เม็ดสุดท้ายลงแทรช (เจ้าของโปรเจกต์ 2026-12-26)
  'สี่ขุนนางมารแห่งดินนรก แม็กนาไมเซอร์': 'magnaStar',
};
export const BURN_FINISHER_CARDS = Object.keys(BURN_BY_NAME);
export const burnFinisherOf = (cardName: string): FinisherId | undefined => BURN_BY_NAME[cardName];

/** ชื่อการ์ดทั้งหมดที่มีท่าปิดเกม (ไว้ตรวจในเทสต์) */
export const FINISHER_CARDS = Object.keys(BY_NAME);
export const finisherOf = (cardName: string): FinisherId | undefined => BY_NAME[cardName];

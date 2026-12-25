/**
 * ท่าปิดเกมเฉพาะใบ (เจ้าของโปรเจกต์ 2026-12-25): โจมตีไม่ถูกป้องกันแล้วไลฟ์หมดเพราะการโจมตีนั้น = เล่นฉากของการ์ดใบนั้นแทนท่าพุ่งชน
 * ตีเข้าไลฟ์แต่ยังไม่จบเกม / ถูกป้องกัน / ไลฟ์หมดเพราะเอฟเฟกต์ = ท่าปกติ
 * เพิ่มการ์ดใหม่: ใส่ชื่อการ์ดที่นี่ + ฉากใน components/Fx.tsx (Charge → ตาม id)
 */
export type FinisherId = 'sagitto';

/** เวลาในฉาก (ms นับจากเริ่ม): hit = จังหวะกระทบ (ไลฟ์แตก + FINAL BLOW เริ่ม) · end = การ์ดกลับถึงช่องเดิม */
export const FINISHER_MS: Record<FinisherId, { hit: number; end: number }> = {
  sagitto: { hit: 3700, end: 5600 },
};

/** ลำดับในฉากศรปิดดาราจักร (ms) · เสียงใน store ใช้ค่าเดียวกัน */
export const SAGITTO_MS = { rise: 800, lines: 750, bow: 1350, draw: 1800, freeze: 3000, release: 3420, hit: FINISHER_MS.sagitto.hit } as const;

const BY_NAME: Record<string, FinisherId> = {
  'เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน (REVIVAL)': 'sagitto',
  // ใบเดิม (BS13-X01): ฉากเดียวกัน ปีกคันธนูสีทองทั้งสองข้าง (ไม่มีอิมาจิน)
  'เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน': 'sagitto',
};

export const finisherOf = (cardName: string): FinisherId | undefined => BY_NAME[cardName];

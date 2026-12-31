/**
 * การเคลื่อนไหวของเหรียญเสี่ยงทาย (ฉากเปิดเกม · เจ้าของโปรเจกต์ 2026-12-30: "ไม่แข็ง + มีมิติ")
 * ฟังก์ชันล้วนของเวลา ใช้ร่วมกันสองแบบ: CoinToss3D (NewGen) / CoinToss2D (Legacy)
 *  ดีดจากพื้น → ลอยหมุนส่ายเข้าหาจอ → กระทบพื้นด้วยขอบ + เด้ง 1 ครั้ง → ควงวนจนนิ่ง → ลอยขึ้นหันหน้าที่ออกเข้าหากล้อง
 * พิกัดโลก: y ขึ้น, z เข้าหาผู้ดู, รัศมีเหรียญ = 1 · แกน z ของเหรียญ = ด้านหัว
 */
export const COIN = { launch: 90, hit: 1150, hit2: 1470, lift: 1850, faced: 2250 };
export const FLOOR_Y = -2.1;
/** กล้องก้มมองพื้น (เรเดียน) · ระยะ · มุมรับภาพแนวตั้ง (องศา) */
export const CAM = { pitch: 0.49, dist: 15.6, fov: 34 };
export const COIN_HALF = 0.085;

export type Mat3 = [number, number, number, number, number, number, number, number, number];
export interface CoinPose {
  x: number;
  y: number;
  z: number;
  /** หมุน (แถวเรียงก่อน) */
  m: Mat3;
}

export const mul = (a: Mat3, b: Mat3): Mat3 => {
  const o = [] as unknown as Mat3;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3]! * b[c]! + a[r * 3 + 1]! * b[3 + c]! + a[r * 3 + 2]! * b[6 + c]!;
  return o;
};
/** หมุนรอบแกนหน่วย (Rodrigues) */
export const rot = (x: number, y: number, z: number, a: number): Mat3 => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const k = 1 - c;
  return [c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k];
};
const clamp = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** เอียงตอนขอบกระทบพื้น (เรเดียน) */
const EDGE = 0.52;
const TURNS = 4;
const edgeY = FLOOR_Y + Math.sin(EDGE) + COIN_HALF;

export function coinPose(t: number, heads: boolean): CoinPose {
  const TAU = Math.PI * 2;
  let x = 0;
  let y = FLOOR_Y + COIN_HALF;
  let z = 0;
  // เริ่มด้วยหน้าหัวหงายเสมอ (ไม่เฉลยผลก่อนดีด)
  const phi0 = heads ? 0 : Math.PI;
  let turn: Mat3 = rot(Math.cos(-0.55), 0, Math.sin(-0.55), phi0);
  if (t >= COIN.launch && t < COIN.hit2) {
    // แกนหมุนส่ายไปเรื่อย ๆ = ไม่ใช่การหมุนแกนเดียว
    const yaw = lerp(-0.55, 0.5, (t - COIN.launch) / (COIN.hit2 - COIN.launch));
    let phi: number;
    if (t < COIN.hit) {
      const k = (t - COIN.launch) / (COIN.hit - COIN.launch);
      phi = lerp(phi0, TAU * TURNS - EDGE, k);
      y = lerp(FLOOR_Y + COIN_HALF, edgeY, k) + 4.6 * 4 * k * (1 - k);
      z = 4.6 * Math.sin(Math.PI * k) ** 1.4;
      x = 0.55 * Math.sin(Math.PI * k) * (1 - k) - 0.35 * k;
    } else {
      const k = (t - COIN.hit) / (COIN.hit2 - COIN.hit);
      phi = -EDGE + k * TAU;
      y = edgeY + 0.95 * 4 * k * (1 - k);
      x = lerp(-0.35, 0, k);
    }
    turn = rot(Math.cos(yaw), 0, Math.sin(yaw), phi);
  } else if (t >= COIN.hit2) {
    // ควงวน (แบบเหรียญใกล้หยุด): เอียงน้อยลง หมุนวนเร็วขึ้น
    const k = clamp((t - COIN.hit2) / (COIN.lift + 160 - COIN.hit2));
    const tilt = EDGE * (1 - k) ** 1.25;
    const psi = 0.5 + Math.PI + 9.5 * k ** 1.35;
    turn = rot(Math.cos(psi), 0, Math.sin(psi), tilt);
    y = FLOOR_Y + Math.sin(tilt) + COIN_HALF;
  }
  let face = 0;
  if (t > COIN.lift) {
    // ลอยขึ้น + หันหน้าเข้ากล้อง: เกินเล็กน้อยแล้วกลับ (ไม่หยุดกึก) → ลอยส่ายเบา ๆ ต่อ
    const k = clamp((t - COIN.lift) / (COIN.faced - COIN.lift));
    const u = k - 1;
    const back = 1 + 2.3 * u * u * u + 1.3 * u * u;
    face = back;
    const idle = clamp((t - COIN.faced) / 500);
    const s = (t - COIN.faced) / 1000;
    y = lerp(y, 0.08 * Math.sin(s * 2.1) * idle, back);
    z = 1.1 * Math.sin(Math.PI * k) * 0.8;
    turn = mul(mul(rot(0, 0, 1, 0.24 * Math.sin(s * 1.7) * idle), rot(0, 1, 0, 0.9 * Math.sin(Math.PI * k) * (1 - k))), turn);
    turn = mul(rot(1, 0, 0, 0.13 * Math.sin(s * 2.3 + 0.6) * idle), turn);
  }
  // นอนราบหงายหน้าที่ออก → (face) ตั้งขึ้นหากล้อง
  const flat = mul(rot(1, 0, 0, -Math.PI / 2), heads ? rot(1, 0, 0, 0) : rot(1, 0, 0, Math.PI));
  return { x, y, z, m: mul(rot(1, 0, 0, face * (Math.PI / 2 - CAM.pitch)), mul(turn, flat)) };
}

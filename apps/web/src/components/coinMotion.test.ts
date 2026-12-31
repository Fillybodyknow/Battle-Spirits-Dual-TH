import { describe, expect, it } from 'vitest';
import { CAM, COIN, COIN_HALF, coinPose, FLOOR_Y } from './coinMotion';

/** ด้านหัว (แกน z ของเหรียญ) หันเข้ากล้องแค่ไหน: 1 = ตรง · -1 = หันหลัง (เห็นก้อย) */
const toCamera = (t: number, heads: boolean) => {
  const { m } = coinPose(t, heads);
  return m[5]! * Math.sin(CAM.pitch) + m[8]! * Math.cos(CAM.pitch);
};

describe('เหรียญเสี่ยงทาย', () => {
  it('จบแล้วหน้าที่เห็นตรงกับผล (หัว/ก้อย) ตลอดช่วงแสดงผล', () => {
    for (let t = COIN.faced; t < COIN.faced + 6000; t += 100) {
      expect(toCamera(t, true)).toBeGreaterThan(0.9);
      expect(toCamera(t, false)).toBeLessThan(-0.9);
    }
  });
  it('เคลื่อนไหวต่อเนื่อง ไม่กระโดด และไม่จมพื้น', () => {
    for (const heads of [true, false]) {
      let a = coinPose(0, heads);
      for (let t = 4; t < 4000; t += 4) {
        const b = coinPose(t, heads);
        expect(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), `ตำแหน่ง ${t}`).toBeLessThan(0.16);
        expect(Math.max(...b.m.map((v, i) => Math.abs(v - a.m[i]!))), `หมุน ${t}`).toBeLessThan(0.16);
        expect(b.y).toBeGreaterThanOrEqual(FLOOR_Y + COIN_HALF - 1e-6);
        a = b;
      }
    }
  });
});

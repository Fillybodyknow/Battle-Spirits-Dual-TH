import { expect, it } from 'vitest';
import { setSlowRate, slowNow } from './slowClock';

it('นาฬิกาสโลว์: เดินช้าตามอัตรา ไม่กระโดดตอนเปลี่ยนความเร็ว', () => {
  expect(slowNow(1000)).toBe(1000);
  setSlowRate(0.1, 1000);
  expect(slowNow(1000)).toBe(1000);
  expect(slowNow(2000)).toBeCloseTo(1100);
  setSlowRate(1, 2000);
  expect(slowNow(2000)).toBeCloseTo(1100);
  expect(slowNow(2500)).toBeCloseTo(1600);
});

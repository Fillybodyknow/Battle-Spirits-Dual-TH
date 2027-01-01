import { afterEach, expect, it, vi } from 'vitest';
import { fxNow, setFxRate, setTimeout as fxTimeout } from './fxClock';

afterEach(() => {
  setFxRate(1);
  vi.useRealTimers();
});

it('เวลาเดินต่อเนื่องตอนเปลี่ยนความเร็ว', () => {
  const at = fxNow(1000);
  setFxRate(2, 1000);
  expect(fxNow(1000)).toBeCloseTo(at);
  expect(fxNow(1500)).toBeCloseTo(at + 1000);
  setFxRate(1, 1500);
  expect(fxNow(1600)).toBeCloseTo(at + 1100);
});
it('ตัวจับเวลาสั้นลงตามความเร็ว', () => {
  vi.useFakeTimers();
  setFxRate(2);
  const cb = vi.fn();
  fxTimeout(cb, 1000);
  vi.advanceTimersByTime(499);
  expect(cb).not.toBeCalled();
  vi.advanceTimersByTime(1);
  expect(cb).toBeCalledTimes(1);
});

import { describe, expect, it } from 'vitest';
import { heapLayout } from './coreHeap';

describe('กองคอร์ในช่องสูงคงที่', () => {
  it('คอร์น้อย = เรียงห่างปกติ', () => {
    expect(heapLayout(4, 112, 100, 24)).toEqual({ cols: 4, dx: 26, dy: 26 });
  });
  it('คอร์เยอะแค่ไหนก็ไม่ล้นช่อง และยังเห็นทุกเม็ด', () => {
    for (const [w, h, px] of [[112, 100, 24], [96, 60, 24], [112, 30, 16]] as const)
      for (let n = 1; n <= 60; n++) {
        const { cols, dx, dy } = heapLayout(n, w, h, px);
        const rows = Math.ceil(n / cols);
        expect((Math.min(cols, n) - 1) * dx + px).toBeLessThanOrEqual(w + 0.5);
        expect((rows - 1) * dy + px).toBeLessThanOrEqual(h + 0.5);
        if (n <= 40) expect(Math.min(dx, dy)).toBeGreaterThan(5);
      }
  });
});

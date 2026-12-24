import { describe, expect, it } from 'vitest';
import { snowGuard } from './snowGuard';

/** เล่น sec วินาทีที่ fps นี้ · คืนวินาทีที่สั่งหยุด (null = ไม่หยุด) */
const play = (g: (ms: number) => boolean, fps: number, sec: number): number | null => {
  for (let i = 1; i <= fps * sec; i++) if (g(1000 / fps + 0.001)) return Math.round(i / fps);
  return null;
};

describe('snowGuard (หิมะหยุดเองบนเครื่องช้า)', () => {
  it('60 / 45 FPS ไม่หยุด', () => {
    expect(play(snowGuard(), 60, 20)).toBeNull();
    expect(play(snowGuard(), 45, 20)).toBeNull();
  });
  it('25 FPS ต่อเนื่อง = หยุดในราว 3 วินาที', () => {
    expect(play(snowGuard(), 25, 20)).toBe(3);
  });
  it('ช้าแค่ช่วงสั้น ๆ (กระตุก 2 วินาที) ไม่หยุด', () => {
    const g = snowGuard();
    for (let i = 0; i < 5; i++) {
      expect(play(g, 25, 2)).toBeNull();
      expect(play(g, 60, 2)).toBeNull();
    }
  });
  it('สลับแท็บ (เฟรมห่างเกิน 1 วินาที) = เริ่มนับใหม่', () => {
    const g = snowGuard();
    expect(play(g, 25, 2)).toBeNull();
    expect(g(8000)).toBe(false);
    expect(play(g, 25, 2)).toBeNull();
  });
});

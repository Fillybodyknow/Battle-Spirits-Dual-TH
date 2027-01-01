import { describe, expect, it } from 'vitest';
import { sourceOf } from './source';

describe('ทางลัดไปซองของการ์ด', () => {
  it('การ์ดในกล่อง = กล่องนั้น · มีเฉพาะใน Structure Deck = เด็คนั้น · กล่องเล็ก / โปรโม = ส่วนทุกชุดของทุกซอง', () => {
    expect(sourceOf('BS34-X02')).toEqual({ kind: 'box', set: 'BS34' });
    expect(sourceOf('SD13-C001')).toEqual({ kind: 'deck', id: 'SD13' });
    expect(sourceOf('PX-X15')).toEqual({ kind: 'any' });
    expect(sourceOf('BS32-PCP02')).toEqual({ kind: 'any' });
    expect(sourceOf('ไม่มีจริง')).toEqual({ kind: 'none' });
  });
});

import { describe, expect, it } from 'vitest';
import { freshStart } from './freshStart';

const box = (init: Record<string, string>) => {
  const m = new Map(Object.entries(init));
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};

describe('เริ่มใหม่บนเซิร์ฟเวอร์ใหม่', () => {
  it('ล้างความคืบหน้าครั้งเดียว · เด็คและการตั้งค่ายังอยู่ · ประวัติเหลือแต่ไม่มีรหัสคู่แข่งเดิม', () => {
    const s = box({ 'bs-exp': '{"exp":900}', 'bs-solo': '{}', 'bs-sync': '{}', 'bs-my-decks': '[1]', 'bs-sfx': 'x', 'bs-casual-history': '[{"id":"a","opponentUid":"old"}]' });
    expect(freshStart(s)).toBe(true);
    expect([...s.m.keys()].sort()).toEqual(['bs-casual-history', 'bs-my-decks', 'bs-new-server', 'bs-sfx']);
    expect(s.getItem('bs-casual-history')).toBe('[{"id":"a"}]');
    s.setItem('bs-exp', '{"exp":50}');
    expect(freshStart(s)).toBe(false);
    expect(s.getItem('bs-exp')).toBe('{"exp":50}');
  });
  it('จดว่าล้างแล้วไม่ได้ = ไม่ล้าง', () => {
    const s = { ...box({ 'bs-exp': '{"exp":900}' }), setItem: () => { throw new Error('full'); } };
    expect(() => freshStart(s)).toThrow();
    expect(s.getItem('bs-exp')).toBe('{"exp":900}');
  });
});

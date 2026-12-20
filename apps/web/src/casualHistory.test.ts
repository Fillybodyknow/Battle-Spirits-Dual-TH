import { beforeEach, describe, expect, it } from 'vitest';
import { casualHistory, getReplay, recordCasual, saveReplay, type CasualRecord } from './casualHistory';
import type { ReplayData } from './store';

/** localStorage จำลองที่มีโควตา (ตัวอักษรรวม) */
function quotaStorage(limit: number) {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    removeItem: (k: string) => void m.delete(k),
    setItem: (k: string, v: string) => {
      const used = [...m].reduce((n, [a, b]) => n + (a === k ? 0 : a.length + b.length), 0);
      if (used + k.length + v.length > limit) throw new Error('QuotaExceededError');
      m.set(k, v);
    },
  };
}
const rec = (id: string): CasualRecord => ({ id, at: 1, won: true, opponent: 'x', myDeck: 'a', oppDeck: 'b', turns: 3 });
const replay = (size: number) => ({ me: 'p1', pad: 'x'.repeat(size) }) as unknown as ReplayData;

describe('ประวัติการดวลเมื่อที่เก็บเต็ม', () => {
  beforeEach(() => void (globalThis.localStorage = quotaStorage(4000) as unknown as Storage));
  it('Replay กินที่จนเต็ม: ประวัติเกมใหม่ยังบันทึกได้ (ทิ้ง Replay เก่าสุดก่อน)', () => {
    for (let i = 1; i <= 12; i++) {
      recordCasual(rec(`g${i}`));
      saveReplay(`g${i}`, replay(800));
    }
    expect(casualHistory().map((r) => r.id)).toEqual(Array.from({ length: 12 }, (_, i) => `g${12 - i}`));
    expect(getReplay('g12')).not.toBeNull();
    expect(getReplay('g1')).toBeNull();
  });
});

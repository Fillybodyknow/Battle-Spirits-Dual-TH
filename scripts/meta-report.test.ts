import { describe, expect, it } from 'vitest';
import { packDeck, unpackDeck } from '../apps/web/src/ranked/deckStats.ts';
import { fromRows, loadCardNames, readExport, renderHtml, summarize, type Stat } from './meta-report.ts';

const NAMES: Record<string, string> = { 'X-1': 'แรง', 'X-1-2': 'แรง', 'X-2': 'ทั่วไป', 'X-3': 'แรง (REVIVAL)', 'X-4': 'อื่น' };
const g = (a: string, b: string, win: 'p1' | 'p2', o: Partial<Stat> = {}): Stat => ({ a, b, win, first: 'p1', turn: 8, reason: 'lifeZero', major: 2, engine: 141, ...o });
const nameOf = (n: string) => NAMES[n];

describe('สถิติเด็คแรงก์', () => {
  it('เก็บเด็คแล้วอ่านกลับได้ · ใบซ้ำ (ฟอย) รวมกัน', () => {
    const s = packDeck([{ cardNo: 'X-2', count: 1 }, { cardNo: 'X-1', count: 2 }, { cardNo: 'X-2', count: 2 }]);
    expect(s).toBe('X-1:2,X-2:3');
    expect(unpackDeck(s)).toEqual([{ cardNo: 'X-1', count: 2 }, { cardNo: 'X-2', count: 3 }]);
  });
  it('เกมที่ใส่ทั้งสองฝ่ายไม่นับอัตราชนะ แต่นับการใช้ · ต่างอาร์ต / REVIVAL = การ์ดเดียวกัน', () => {
    const r = summarize([g('X-1:1,X-1-2:1,X-2:3', 'X-2:3', 'p1'), g('X-3:3', 'X-1:3', 'p2'), g('X-2:3', 'X-1:1', 'p1')], nameOf);
    const strong = r.rows.find((x) => x.name === 'แรง')!;
    expect(strong).toMatchObject({ games: 2, win: 50 });
    expect(strong.use).toBeCloseTo((100 * 4) / 6);
    expect(r.firstWin).toBeCloseTo(200 / 3);
  });
  it('เกมที่จบก่อนได้เล่น / ข้อมูลเสีย = ไม่นับ', () => {
    expect(summarize([g('X-1:1', 'X-2:1', 'p1', { turn: 1 }), g('???', 'X-2:1', 'p1')], nameOf).games).toBe(0);
  });
  it('คำแนะนำ: ชนะสูง + คนใช้เยอะ + เกมพอ = พิจารณาจำกัด 1 · เกมน้อย = รอดู', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => g('X-1:3', 'X-4:3', i % 10 < 6 ? 'p1' : 'p2'));
    expect(summarize(many(400), nameOf).rows.find((x) => x.name === 'แรง')!.advice).toBe('พิจารณาจำกัด 1');
    expect(summarize(many(50), nameOf).rows.find((x) => x.name === 'แรง')!.advice).toMatch(/^เกมยังน้อย/);
  });
  it('อ่านไฟล์ Export ได้ทุกระดับ และเปิดชื่อการ์ดจริงได้', () => {
    const one = { m1: g('X-1:1', 'X-2:1', 'p1') };
    for (const j of [{ deckStats: { S002: one } }, { S002: one }]) expect(readExport(j)[0]).toMatchObject({ id: 'm1', season: 'S002' });
    expect(readExport({ casual: one, S001: { r1: one.m1 } }).map((x) => [x.id, x.season])).toEqual([['m1', undefined], ['r1', 'S001']]);
    expect(readExport(one, 'app-S002-export.json')[0]!.season).toBe('S002');
    const row = { game: 'cm-1', season: 2, win: 'p1' as const, first: 'p2' as const, turn: 9, reason: 'life', major: 1, engine: 150, deck_a: 'X-1:3', deck_b: 'X-2:3', at: 5 };
    expect(readExport(fromRows([row]))).toEqual([{ id: 'cm-1', season: 'S002', win: 'p1', first: 'p2', turn: 9, reason: 'life', major: 1, engine: 150, a: 'X-1:3', b: 'X-2:3', at: 5 }]);
    expect(loadCardNames().get('BS38-X02')).toBe('สี่ขุนนางมารแห่งดินนรก แม็กนาไมเซอร์');
    expect(renderHtml(summarize([g('X-1:1', 'X-2:1', 'p1')], nameOf), '<S>')).toContain('&lt;S&gt;');
  });
});

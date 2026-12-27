import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Transport } from '../online/transport';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
const { reportResult, resumePending, useRanked } = await import('./ranked');

const player = { name: 'x', pts: 0, w: 0, l: 0, streak: 0, best: 0 };
const R = { season: 'S001', match: 'm1' };
const stat = { a: 'BS38-X02:3', b: 'BS01-C001:3', win: 'p1', first: 'p2', turn: 7, reason: 'lifeZero', engine: 141 } as const;

function fake(o: { denyStats?: boolean } = {}) {
  const db: Record<string, unknown> = { 'ranked/S001/players/A': { ...player, pts: 850 }, 'ranked/S001/players/B': player };
  const match: Record<string, unknown> = { p1: 'A', p2: 'B', at: 1, accept: { A: true, B: true }, reports: {}, applied: {} };
  // เวลาเซิร์ฟเวอร์ (SERVER_TIME) → ตัวเลขเดียวกับ now
  const put = (p: string, raw: unknown) => {
    const v = raw && typeof raw === 'object' && 'at' in raw ? { ...raw, at: 1000 } : raw;
    const m = /^ranked\/S001\/matches\/m1\/(\w+)(?:\/(\w+))?$/.exec(p);
    if (!m) db[p] = v;
    else if (m[2]) (match[m[1]!] as Record<string, unknown>)[m[2]] = v;
    else match[m[1]!] = v;
  };
  const tp = {
    readPath: async (p: string) => {
      const m = /^ranked\/S001\/matches\/m1(?:\/(\w+)\/(\w+))?$/.exec(p);
      return m ? (m[1] ? ((match[m[1]] as Record<string, unknown>)[m[2]!] ?? null) : structuredClone(match)) : (db[p] ?? null);
    },
    setPath: async (p: string, v: unknown) => {
      if (o.denyStats && p.startsWith('deckStats')) throw new Error('PERMISSION_DENIED');
      put(p, v);
    },
    updatePaths: async (u: Record<string, unknown>) => {
      for (const [p, v] of Object.entries(u)) put(p, v);
    },
  } as unknown as Transport;
  return { db, match, dep: (uid: string) => ({ tp, uid, now: 1000, name: uid }) };
}

describe('บันทึกสถิติเด็คหลังนับผลแรงก์', () => {
  beforeEach(() => {
    store.clear();
    useRanked.setState({ outcome: null, me: { ...player, pts: 850 } });
  });
  it('บันทึกครั้งเดียวโดยผู้ชนะ หลังนับผลแล้ว · ไม่มี uid / ชื่อ', async () => {
    const f = fake();
    f.match.reports = { B: { winner: 'A', at: 1 } };
    await reportResult(f.dep('A'), R, 'A', stat);
    expect(f.match.result).toBe('A');
    const rec = f.db['deckStats/S001/m1'] as Record<string, unknown>;
    expect(rec).toMatchObject({ ...stat, major: 2 });
    expect(Object.keys(rec).sort()).toEqual(['a', 'at', 'b', 'engine', 'first', 'major', 'reason', 'turn', 'win']);
  });
  it('ผู้แพ้ไม่บันทึก', async () => {
    const f = fake();
    f.match.reports = { A: { winner: 'A', at: 1 } };
    await reportResult(f.dep('B'), R, 'A', stat);
    expect(f.match.result).toBe('A');
    expect(f.db['deckStats/S001/m1']).toBeUndefined();
  });
  it('อีกฝ่ายนับผลให้ก่อน / ปิดแอปแล้วเปิดใหม่ = ผู้ชนะยังบันทึกได้', async () => {
    const f = fake();
    vi.useFakeTimers();
    await reportResult(f.dep('A'), R, 'A', stat);
    vi.useRealTimers();
    expect(f.db['deckStats/S001/m1']).toBeUndefined();
    await reportResult(f.dep('B'), R, 'A', stat);
    store.set('bs-ranked-pending', JSON.stringify([{ ...R, winner: 'A', stat: { ...stat, major: 2 } }]));
    await resumePending(f.dep('A'));
    expect(f.db['deckStats/S001/m1']).toMatchObject({ win: 'p1', major: 2 });
  });
  it('ยังไม่วางกฎใหม่ (ถูกปฏิเสธ) = RP ยังนับตามปกติ', async () => {
    const f = fake({ denyStats: true });
    f.match.reports = { B: { winner: 'A', at: 1 } };
    await reportResult(f.dep('A'), R, 'A', stat);
    expect((f.db['ranked/S001/players/A'] as { w: number }).w).toBe(1);
    expect(useRanked.getState().outcome?.status).toBe('done');
  });
});

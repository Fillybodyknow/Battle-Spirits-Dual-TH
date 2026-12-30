import { describe, expect, it } from 'vitest';
import { addRecent, avoidRepeats, freshRecent, RECENT_TTL } from './recentOpponents';

const ids = (l: { uid: string }[]) => l.map((e) => e.uid);

describe('เลี่ยงจับคู่กับคนที่เพิ่งเจอกัน', () => {
  it('มีคนอื่นในคิว = ได้คนอื่นก่อน แม้คนที่เพิ่งเจอรอนานกว่า', () => {
    const c = [{ uid: 'a', waited: 90_000 }, { uid: 'b', waited: 5_000 }];
    expect(ids(avoidRepeats(c, { uid: 'me', recent: ['a'] }, 'casual'))).toEqual(['b', 'a']);
  });
  it('มีแต่คนที่เพิ่งเจอ = ยังไม่จับคู่จนกว่าฝ่ายใดรอครบ (Casual 30 วิ · Ranked 60 วิ)', () => {
    const at = (waited: number, mode: 'casual' | 'ranked') => ids(avoidRepeats([{ uid: 'a', waited }], { uid: 'me', recent: ['a'], waited: 0 }, mode));
    expect(at(29_000, 'casual')).toEqual([]);
    expect(at(30_000, 'casual')).toEqual(['a']);
    expect(at(30_000, 'ranked')).toEqual([]);
    expect(at(60_000, 'ranked')).toEqual(['a']);
  });
  it('อีกฝ่ายเพิ่งเจอเรา (เราจำไม่ได้แล้ว) = เลี่ยงเหมือนกัน', () => {
    expect(avoidRepeats([{ uid: 'a', recent: ['me'], waited: 0 }], { uid: 'me' }, 'casual')).toEqual([]);
  });
  it('เวอร์ชันเก่าที่ไม่ส่งข้อมูล = จับคู่ได้ตามเดิม', () => {
    expect(ids(avoidRepeats([{ uid: 'a' }, { uid: 'b' }], { uid: 'me' }, 'ranked'))).toEqual(['a', 'b']);
  });
  it('จำเฉพาะคู่ล่าสุด: Casual 3 คน · Ranked 1 คน · เจอซ้ำไม่นับซ้ำ · เก่าเกินกำหนด = ลืม', () => {
    let l: { uid: string; at: number }[] = [];
    for (const u of ['a', 'b', 'c', 'b', 'd']) l = addRecent(l, u, 1000, 'casual');
    expect(ids(l)).toEqual(['d', 'b', 'c']);
    expect(ids(addRecent(addRecent([], 'a', 1, 'ranked'), 'b', 2, 'ranked'))).toEqual(['b']);
    expect(freshRecent([{ uid: 'a', at: 0 }, { uid: 'b', at: 10 }], RECENT_TTL + 5)).toEqual(['b']);
  });
});

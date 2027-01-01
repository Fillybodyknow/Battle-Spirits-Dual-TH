import { expect, test } from 'vitest';
import { addCopy, dropCopy, inDeck } from './deckFinish';

test('ใส่ตามแบบที่เลือก: ฟอยอยู่หน้า จำนวนแยกแบบถูกต้อง', () => {
  let d = addCopy([], 'A', 'plain');
  expect(d).toEqual([{ cardNo: 'A', count: 1 }]);
  d = addCopy(addCopy(d, 'A', 'white'), 'A', 'rainbow');
  expect(d).toEqual([{ cardNo: 'A', count: 3, foils: ['rainbow', 'white'] }]);
  expect([inDeck(d, 'A', 'plain'), inDeck(d, 'A', 'white'), inDeck(d, 'A', 'rainbow')]).toEqual([1, 1, 1]);
});

test('เอาออก: แบบที่เลือกก่อน · ไม่มีแบบนั้น = ใบธรรมดาก่อนฟอย · หมด = รายการหาย', () => {
  const d = [{ cardNo: 'A', count: 3, foils: [null, 'white' as const] }, { cardNo: 'B', count: 1 }];
  expect(dropCopy(d, 'A', 'white')[0]).toEqual({ cardNo: 'A', count: 2 });
  expect(dropCopy(d, 'A', 'rainbow')[0]).toEqual({ cardNo: 'A', count: 2, foils: ['white'] });
  expect(dropCopy(d, 'B', 'plain')).toEqual([d[0]]);
  expect(dropCopy(d, 'C', 'plain')).toBe(d);
});

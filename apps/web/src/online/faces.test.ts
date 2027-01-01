import { expect, it } from 'vitest';
import { inOrder } from './faces';

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

it('ข้อความเดินตามลำดับเดิมแม้ใบแรกต้องรอภาพ · ออกจากห้องระหว่างรอ = ทิ้งที่ค้าง', async () => {
  const done: number[] = [];
  let go = () => {};
  const q = inOrder<number>((m) => (m === 1 ? new Promise<void>((r) => (go = r)) : null), (m) => done.push(m));
  q.push(0);
  expect(done).toEqual([0]);
  q.push(1);
  q.push(2);
  expect(done).toEqual([0]);
  go();
  await tick();
  expect(done).toEqual([0, 1, 2]);
  q.push(1);
  q.push(3);
  const old = go;
  q.reset();
  q.push(4);
  old();
  await tick();
  expect(done).toEqual([0, 1, 2, 4]);
});

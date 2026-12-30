// กันชื่อ step ซ้ำใน DSL (86.16.8: ประกายแห่งซูเปอร์โนวาถูก step ชื่อเดียวกันของชุดที่ซ่อนอยู่บัง)
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { expect, it } from 'vitest';

it('ชื่อ step ใน abilities.ts ไม่ซ้ำกัน (ซ้ำ = ตัวหนึ่งไม่ทำงาน แต่ typecheck ไม่ฟ้อง)', () => {
  const src = readFileSync(new URL('../../../packages/cards/src/abilities.ts', import.meta.url), 'utf8');
  const names = [...src.matchAll(/^ {2}\| \{ do: '(\w+)'/gm)].map((m) => m[1]!);
  expect(names.length).toBeGreaterThan(300);
  expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
});

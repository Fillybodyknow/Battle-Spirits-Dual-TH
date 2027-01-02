import { expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { SPLIT_RE } from './CardInspector';

const TAG = new RegExp(`^(?:${SPLIT_RE.source})$`);
// คำอังกฤษหน้าชื่อความสามารถที่ไม่ใช่ส่วนของชื่อ ("Flash Quick" = ป้าย Flash แยก · "Guard U Trigger" = กันทริกเกอร์)
const APART = /^(Flash|Main|Guard|Lv\d*|BP)$/;

it('กล่องดำครอบชื่อความสามารถเต็มคำในการ์ดทุกใบ', () => {
  const cut = new Set<string>();
  for (const c of loadAllCards().all())
    for (const e of c.effects as { text: string }[]) {
      const parts = e.text.split(new RegExp(SPLIT_RE.source, 'g')).filter((x): x is string => !!x);
      parts.forEach((x, i) => {
        if (!/^[A-Z]/.test(x) || !TAG.test(x)) return;
        const before = /([A-Z][A-Za-z']*)[ -]$/.exec(parts[i - 1] ?? '')?.[1];
        if (before && !APART.test(before)) cut.add(`${c.cardNo}: ${before} + ${x}`);
        // ค่าหลังชื่อต้องอยู่ในกล่องครบ ("Immortality: 3/4")
        if (x.includes(':') && /^(\/?\d|\/[ก-๙])/.test(parts[i + 1] ?? '')) cut.add(`${c.cardNo}: ${x} + ${parts[i + 1]!.slice(0, 12)}`);
      });
    }
  expect([...cut]).toEqual([]);
  const split = (s: string) => s.split(new RegExp(SPLIT_RE.source, 'g')).filter(Boolean);
  expect(split('Immortality: 3/5/7 [แอท]')[0]).toBe('Immortality: 3/5/7');
  expect(split('Great Crush [เมื่อ]')[0]).toBe('Great Crush');
  expect(split('Windstorm : 2 เมื่อ')[0]).toBe('Windstorm : 2');
  expect(split("Diva's Rush : ตั้งแต่ 3 ทีม ระหว่าง")[0]).toBe("Diva's Rush : ตั้งแต่ 3 ทีม");
});

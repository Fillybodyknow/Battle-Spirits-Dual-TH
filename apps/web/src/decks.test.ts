import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { decodeDeck, encodeDeck } from './decks';

const db = loadAllCards();

describe('รหัสเด็คที่ถูกแอปแชตตัด "*" ทิ้ง (Discord ตีความ *…* เป็นตัวเอียง)', () => {
  it('รหัสการ์ดทุกใบ: ตัด * แล้วยังอ่านรหัส + จำนวนได้ตรง', () => {
    const cards = db.all().map((c) => c.cardNo);
    for (let i = 0; i < cards.length; i += 40) {
      const entries = cards.slice(i, i + 40).map((cardNo, k) => ({ cardNo, count: (k % 3) + 1 }));
      const code = encodeDeck('ทดสอบ', entries).split('*').join('');
      expect(decodeDeck(code)?.entries).toEqual(entries);
    }
  });

  it('ตัวอย่างจากผู้เล่น (86.9.2): โปรโม LM16-P03 ก็อ่านได้', () => {
    const code =
      'c:%E0%B8%A1%E0%B8%B1%E0%B9%88%E0%B8%A7|BS39-X032,BS35-X031,LM16-P033,BS38-XCP022,BS38-XRVX031,BS38-X033,BS37-X031,BS37-R0743,BS39-XRVX031,BS35-C0233,BS35-R0783,BS38-M0232,BS37-C0262,SD31-C0121,SD35-C0143,SD35-X013,BS38-X052,BS38-X041,BS39-R0522,BS37-M0331';
    const d = decodeDeck(code)!;
    expect(d.entries.find((e) => e.cardNo === 'LM16-P03')?.count).toBe(3);
    expect(d.entries.reduce((n, e) => n + e.count, 0)).toBe(40);
    expect(d.entries.every((e) => db.all().some((c) => c.cardNo === e.cardNo))).toBe(true);
  });

  it('ฟอยยังอ่านได้ทั้งแบบมีและไม่มี *', () => {
    const entries = [{ cardNo: 'BS39-X03', count: 2, foils: ['rainbow' as const, null] }];
    const code = encodeDeck('f', entries);
    expect(decodeDeck(code)?.entries).toEqual(entries);
    expect(decodeDeck(code.split('*').join(''))?.entries).toEqual(entries);
  });
});

describe('ธีมสนามในรหัสเด็ค (ของตกแต่งเด็ค · 2026-12-22)', () => {
  it('ต่อท้าย |f:<ธีม> แล้วรายการการ์ด/ฟอยเหมือนเดิม และอ่านธีมกลับได้', () => {
    const entries = [{ cardNo: 'BS39-X03', count: 2, foils: ['rainbow' as const, null] }, { cardNo: 'BS35-C023', count: 3 }];
    const code = encodeDeck('เด็ค|ทดสอบ', entries, 'mirageDimension');
    expect(code.endsWith('|f:mirageDimension')).toBe(true);
    const d = decodeDeck(code)!;
    expect(d.entries).toEqual(entries);
    expect(d.label).toBe('เด็ค|ทดสอบ');
    expect(d.field).toBe('mirageDimension');
  });
  it('ไม่มีธีม = รหัสแบบเดิม (ไม่มีส่วนต่อท้าย)', () => {
    const entries = [{ cardNo: 'BS35-C023', count: 3 }];
    expect(encodeDeck('a', entries)).toBe('c:a|BS35-C023*3');
    expect(decodeDeck('c:a|BS35-C023*3')?.field).toBeUndefined();
  });
});

import { describe, expect, it } from 'vitest';
import { loadAllCards, validateDeck } from '@bs/cards';
import { STRUCTURE_DECKS } from './structureDecks';

describe('Structure Deck (หน้าทดลองร้านค้า)', () => {
  const db = loadAllCards();
  it('ทุกเด็ค 40 ใบ ผ่านกติกาจัดเด็ค (ชื่อเดียวกัน ≤3 · Banlist) และมีการ์ดของกล่องนั้น', () => {
    for (const d of STRUCTURE_DECKS) {
      const total = d.entries.reduce((s, e) => s + e.count, 0);
      expect(total, d.id).toBe(40);
      const v = validateDeck(d.entries.map((e) => ({ cardNo: e.cardNo, count: e.count })), db);
      expect(v.valid, `${d.id} ${JSON.stringify(v.errors)}`).toBe(true);
      expect(d.entries.filter((e) => e.own).every((e) => e.cardNo.startsWith(`${d.id}-`)), d.id).toBe(true);
    }
  });
});

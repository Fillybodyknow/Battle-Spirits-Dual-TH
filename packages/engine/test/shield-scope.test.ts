import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { createGame } from '../src';
import { effectBlocker } from '../src/rules';

/**
 * Shield ที่ให้ "สปิริต…ของเราทั้งหมด" ตามสี/เผ่า/ชื่อ ไม่ครอบเน็กซัส
 * (รายงานผู้เล่น 82.0.0: ท่าฟันดาบสะบั้นเพลิงสวรรค์ ทำลายเน็กซัสสีขาวไม่ได้เพราะ นักรบเครื่องกล ซันเทะสึ Lv2 "สปิริตสีขาวของเราทั้งหมดได้รับ Ultra Shield: แดง")
 */
const db = loadAllCards();
const no = (n: string) => db.all().find((c) => c.name === n)!.cardNo;
const DARIU = no('มุฉะดาริว');

describe('ขอบเขตของ Shield ที่ให้สปิริตของเรา', () => {
  it('ซันเทะสึ Lv2 (มีโซลคอร์): สปิริตสีขาวได้ Ultra Shield: แดง แต่เน็กซัสสีขาวไม่ได้', () => {
    const deck = Array<string>(40).fill(DARIU);
    const s = createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false }).state;
    const core = (id: string, isSoul = false) => {
      s.cores[id] = { id, owner: 'p2', isSoul };
      return id;
    };
    const put = (id: string, cardNo: string, owner: 'p1' | 'p2', cores: string[]) => {
      s.cards[id] = { id, cardNo, owner, state: 'refresh', cores, turnBp: 0, usedThisTurn: [], braves: [] };
      s.players[owner].field.push(id);
    };
    put('S', no('นักรบเครื่องกล ซันเทะสึ'), 'p2', [core('c1'), core('c2', true)]); // Lv2 + โซลคอร์
    put('W', no('นักรบเครื่องกล ชิรานุอิ'), 'p2', [core('c3')]); // สปิริตสีขาว
    put('N', no('สถานที่ศักดิ์สิทธิ์ต้องห้าม'), 'p2', []); // เน็กซัสสีขาว
    put('M', no('ท่าฟันดาบสะบั้นเพลิงสวรรค์'), 'p1', []); // ต้นเหตุ: เมจิคสีแดง
    expect(effectBlocker(s, db, 'M', 'W')).toBeTruthy();
    expect(effectBlocker(s, db, 'M', 'N')).toBeNull();
  });
});

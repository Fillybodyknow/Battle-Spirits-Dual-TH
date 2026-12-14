/**
 * ชื่อ/ข้อความการ์ดภาษาอังกฤษ (cards.ts): isEn อ่าน localStorage ตอน import → ตั้ง bs-lang ก่อน import แบบ dynamic ทุกเทสต์
 * ตารางเผ่าจริง (en/families.ts) ยังแก้อยู่ = ใช้ตารางจำลองแทน
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

async function load(lang: 'th' | 'en') {
  vi.resetModules();
  vi.stubGlobal('localStorage', { getItem: (k: string) => (k === 'bs-lang' ? lang : null), setItem: () => {} });
  vi.doMock('./en/families', () => ({ FAMILIES: { สิบมงกุฎ: 'Ten Crowns', ดาราจักร: 'Galaxy' } }));
  const mod = await import('./cards');
  mod.registerCardsEn({
    'T-001': { th: 'มังกร', name: 'Dragon', effects: ['Draw 1 card.', null] },
    'T-002': { th: 'มังกรยุทธ์', name: 'War Dragon' },
    'T-003': { th: 'มังกรยุทธ์จักรพรรดิ', name: 'Emperor War Dragon' },
  });
  return mod;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.doUnmock('./en/families');
});

describe('i18n/cards (EN)', () => {
  it('replaceCardNames: ชื่อยาวก่อน (ชื่อที่เป็นส่วนของชื่ออื่นไม่ถูกแทนก่อน)', async () => {
    const { replaceCardNames } = await load('en');
    expect(replaceCardNames('อัญเชิญ มังกรยุทธ์จักรพรรดิ แล้ว มังกรยุทธ์ กับ มังกร')).toBe('อัญเชิญ Emperor War Dragon แล้ว War Dragon กับ Dragon');
  });

  it('replaceCardNames: เผ่าในวงเล็บเหลี่ยม · ไม่รู้จัก = คงเดิม', async () => {
    const { replaceCardNames } = await load('en');
    expect(replaceCardNames('สปิริตเผ่า [สิบมงกุฎ]/[ดาราจักร]/[ไม่มีในตาราง]')).toBe('สปิริตเผ่า [Ten Crowns]/[Galaxy]/[ไม่มีในตาราง]');
  });

  it('cardName / effectText / hasEnText / familyName', async () => {
    const { cardName, effectText, hasEnText, familyName } = await load('en');
    const def = { cardNo: 'T-001', name: 'มังกร' };
    expect(cardName(def)).toBe('Dragon');
    // ต่างอาร์ต = คำแปลของใบแรก
    expect(cardName({ cardNo: 'T-001-2', name: 'มังกร' })).toBe('Dragon');
    // ไม่มีรหัสในตาราง แต่ชื่อไทยตรง = ชื่ออังกฤษ · ไม่รู้จักเลย = ไทยเดิม
    expect(cardName({ cardNo: 'X-999', name: 'มังกรยุทธ์' })).toBe('War Dragon');
    expect(cardName({ cardNo: 'X-999', name: 'ไม่รู้จัก' })).toBe('ไม่รู้จัก');
    expect(effectText(def, 0, 'จั่ว 1 ใบ')).toBe('Draw 1 card.');
    expect(effectText(def, 1, 'ไทย')).toBe('ไทย');
    expect(hasEnText(def)).toBe(true);
    expect(hasEnText({ cardNo: 'T-002', name: 'มังกรยุทธ์' })).toBe(false);
    expect(familyName('สิบมงกุฎ')).toBe('Ten Crowns');
    expect(familyName('ไม่มีในตาราง')).toBe('ไม่มีในตาราง');
  });
});

describe('i18n/cards (TH)', () => {
  it('ภาษาไทย = คืนข้อความเดิมทุกตัว', async () => {
    const { cardName, effectText, hasEnText, familyName, replaceCardNames } = await load('th');
    const def = { cardNo: 'T-001', name: 'มังกร' };
    expect(cardName(def)).toBe('มังกร');
    expect(effectText(def, 0, 'จั่ว 1 ใบ')).toBe('จั่ว 1 ใบ');
    expect(hasEnText(def)).toBe(false);
    expect(familyName('สิบมงกุฎ')).toBe('สิบมงกุฎ');
    expect(replaceCardNames('มังกร [สิบมงกุฎ]')).toBe('มังกร [สิบมงกุฎ]');
  });
});

import { describe, expect, it } from 'vitest';
import { cardEra, CASUAL_FORMATS } from './eras';

describe('ภาคของการ์ด (Casual Match ช่วงการ์ด)', () => {
  it('บูสเตอร์ BS: ภาคแรก / Brave / Heroes / Sword Eyes / Ultimate Zero / Burning Soul / Double Drive', () => {
    expect(['BS04-C082', 'BS10-X02', 'BS13-X01', 'BS14-X01', 'BS19-X01', 'BS23-X01', 'BS24-X01', 'BS30-R082', 'BS31-C003', 'BS34-M009', 'BS35-X01', 'BS39-XX03'].map(cardEra)).toEqual([0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6, 6]);
  });
  it('SD / BSC / โปรโม ตามชื่อชุดหรือปีที่ออก + รหัสที่กำหนดเอง', () => {
    expect(['SD06-C001', 'SD17-X01', 'SD19-X01', 'SD28-X01', 'SD29-C001', 'SD33-X01'].map(cardEra)).toEqual([0, 3, 4, 4, 5, 6]);
    expect(['BSC15-C001', 'BSC18-X01', 'BSC22-U107', 'BSC28-X01'].map(cardEra)).toEqual([3, 4, 5, 6]);
    expect(['CP14-X01A', 'P14-01', 'P15-P23', 'PX15-P06', 'PB16-XDD01', 'LM16-01'].map(cardEra)).toEqual([4, 4, 5, 5, 6, 6]);
    expect(['P-P066', 'PX-X14', 'PX-X15', 'SMP-BUNSHIN'].map(cardEra)).toEqual([4, 5, 5, 6]);
  });
  it('ตัวเลือกช่วงการ์ด: ไม่จำกัด / ถึง Burning Soul / ถึง Ultimate Zero · key ไม่ซ้ำ', () => {
    expect(CASUAL_FORMATS.map((f) => f.maxEra)).toEqual([6, 5, 4]);
    expect(new Set(CASUAL_FORMATS.map((f) => f.key)).size).toBe(CASUAL_FORMATS.length);
  });
});

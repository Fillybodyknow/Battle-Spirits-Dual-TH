/**
 * ข้อความจาก engine / สคริปต์การ์ด (tr()):
 * - label คงที่ทุกอันในสคริปต์การ์ด + engine ต้องมีคำแปลตรงตัวใน RUNTIME_EXACT (เพิ่ม label ใหม่แล้วลืมแปล = เทสต์นี้ล้ม)
 * - ข้อความแบบ template (มีชื่อการ์ด/ตัวเลข) ผ่าน RUNTIME_PATTERNS ได้คำแปลที่คาดไว้
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RUNTIME_EXACT, spiritOnlyPrompt, translateRuntime } from './en/runtime';

const ROOT = join(__dirname, '../../../..');
const THAI = /[\u0E00-\u0E7F]/;
const SOURCES: [string, (f: string) => boolean][] = [
  ['packages/cards/data', (f) => /-scripts\.ts$/.test(f)],
  ['packages/cards/src', (f) => /\.ts$/.test(f) && !/\.test\.ts$/.test(f)],
  ['packages/engine/src', (f) => /\.ts$/.test(f) && !/\.test\.ts$/.test(f)],
];
/** label:, skipLabel: และตัวช่วยในสคริปต์ที่รับ label เป็นอาร์กิวเมนต์แรก (may / paySoul / …) */
const LABEL = /(?:\blabel:|\bskipLabel:|\b(?:may|paySoul|paySelfSoul|payOwnSoul|soulDrive|starGeneralSummon)\()\s*(['"])((?:\\.|(?!\1).)*)\1/g;

function staticLabels(): Map<string, string> {
  const out = new Map<string, string>();
  for (const [dir, ok] of SOURCES) {
    for (const f of readdirSync(join(ROOT, dir))) {
      if (!ok(f)) continue;
      const src = readFileSync(join(ROOT, dir, f), 'utf8');
      for (const m of src.matchAll(LABEL)) {
        const s = m[2]!.replace(/\\(['"\\])/g, '$1');
        if (THAI.test(s) && !out.has(s)) out.set(s, `${dir}/${f}`);
      }
    }
  }
  return out;
}

describe('runtime i18n', () => {
  it('label คงที่ในสคริปต์การ์ด/engine มีคำแปลครบ', () => {
    const labels = staticLabels();
    expect(labels.size).toBeGreaterThan(500);
    const missing = [...labels].filter(([s]) => RUNTIME_EXACT[s] === undefined).map(([s, f]) => `${f}: ${s}`);
    expect(missing).toEqual([]);
  });

  it.each([
    ['ไม่ใช้', "Don't use"],
    ['สปิริตกำแพง ถูกทำลาย: เลือกเอฟเฟกต์ที่จะใช้', 'สปิริตกำแพง is destroyed: choose the effect to use'],
    ['เลือกสปิริตของเราที่จะทำลาย (ทำลายแล้ว 2 ตัว · การ์ดสปิริตในแทรช 3 ใบ) หรือหยุด', 'Choose your Spirit to destroy (2 destroyed · 3 Spirit cards in trash) or stop'],
    ['เลือกการ์ดเมจิคในมือที่จะใช้งานไม่จ่ายคอสต์ ([Flash]) (Kagemusha: ต้องเล็งการ์ดนี้)', 'Choose a Magic card in your hand to use without paying its cost ([Flash]) (Kagemusha: must target this card)'],
    ['เลือกการ์ดในมือคู่แข่ง (คว่ำหน้า) 3 ใบที่จะทิ้ง (เลือก 3 ใบพร้อมกัน)', "Choose 3 cards in your opponent's hand (face down) to discard (choose 3 at once)"],
    ['เลือกสปิริตของคู่แข่งที่จะ BP-5,000 (อีก 2 ตัว)', 'Choose an opposing Spirit to get BP -5,000 (2 more)'],
    ['คอสต์ไม่เกิน 4: เลือกการ์ดของคู่แข่งที่จะทำลาย', 'Cost 4 or less: Choose an opposing card to destroy'],
    ['เลือกการ์ดของคู่แข่ง 1 ใบที่จะทำลาย', 'Choose 1 opposing card to destroy'],
    ['จ่ายคอสต์ 2 เพื่อใช้เอฟเฟกต์ [Flash] ของ ดาบ?', "Pay 2 cost to use ดาบ's [Flash] effect?"],
    ['เปิด Burst (จ่ายคอสต์เพิ่ม 1)', 'Activate Burst (pay 1 additional cost)'],
    ['เรียงลำดับการ์ดที่จะนำกลับไปไว้บนสุดเด็คคู่แข่ง (1 = บนสุด)', "Order the cards to return to the top of your opponent's deck (1 = top)"],
    ['[Assault: 3] เสื่อมสภาพเน็กซัสเรา 1 ใบ: ฟื้นสภาพการ์ดนี้', '[Assault: 3] Exhaust 1 of your Nexuses: refresh this card'],
    ['ส่ง Soul Core ลงแทรช: [Catalyze] สั่งใช้ Soul Burstสีแดง/ขาว', 'Send Soul Core to the trash: [Catalyze] activate a red/white Soul Burst'],
    ['ส่ง Soul Core บนสปิริตนี้ลงแทรช: ใช้งานเมจิคในมือ 1 ใบไม่จ่ายคอสต์', 'Send the Soul Core on this Spirit to the trash: use 1 Magic from your hand without paying its cost'],
    ['อัญเชิญเบรฟเผ่า [ดาราจักร] จากมือ: จั่ว 3 ใบ แล้วทิ้งการ์ดในมือ 2 ใบ', 'Summon a [Galaxy] Brave from your hand: draw 3 cards, then discard 2 cards from your hand'],
    ['Soul Drive: นำ (โซลคอร์) ออกจากเกม เพื่อฟื้นสภาพอัลติเมทของเราทั้งหมด', 'Soul Drive: remove the (Soul Core) from the game to refresh all your Ultimates'],
    ['ทำลายสปิริต BP ไม่เกิน 9000 ของคู่แข่ง 2 ตัว', 'Destroy 2 opposing Spirits with 9000 BP or less'],
    ['ต้องจ่าย Core 3 ดวง แต่ส่งมา 2 ดวง', 'You must pay 3 cores but sent 2'],
  ])('%s', (th, en) => {
    expect(translateRuntime(th)).toBe(en);
  });

  it('ข้อความที่ไม่รู้จักไม่ถูกแปลผิด', () => {
    expect(translateRuntime('ข้อความที่ไม่มีในระบบ')).toBeUndefined();
    expect(translateRuntime('ไม่รู้จัก: ไม่รู้จักเหมือนกัน')).toBe('ไม่รู้จัก: ไม่รู้จักเหมือนกัน');
  });
});

describe('คำถามที่เลือกได้แค่สปิริต (engine ตัด "/อัลติเมท")', () => {
  it('ใช้คำแปลของข้อความเต็มแล้วตัด Ultimate ออก', () => {
    const find = (s: string) => translateRuntime(s) ?? undefined;
    expect(spiritOnlyPrompt('เลือกสปิริตของคู่แข่งที่จะทำลาย (BP รวมไม่เกิน 20,000)', find)).toBe('Choose opposing Spirits to destroy (total BP 20,000 or less)');
  });
});

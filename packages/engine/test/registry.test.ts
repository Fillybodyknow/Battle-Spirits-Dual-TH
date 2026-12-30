/**
 * ตรวจการลงทะเบียนกลไกใน effects.ts (กฎใน CLAUDE.md แบบ "step ใหม่ที่… ต้องเพิ่มใน XXX_STEPS")
 * อ่านซอร์สของ execStep แล้วหา step ที่หน้าตาเข้าข่ายแต่ยังไม่อยู่ในรายการ
 * เจอของใหม่ = เพิ่มในรายการของ effects.ts หรือถ้าไม่เกี่ยวจริง ใส่ใน KNOWN พร้อมเหตุผล
 */
import { describe, expect, it } from 'vitest';
// ?raw = ซอร์สเป็นข้อความ (vite) · แพ็กเกจนี้ไม่มี type ของ node
import raw from '../src/effects.ts?raw';

const src = (raw as string).split('\r\n').join('\n');
const lines = src.split('\n');

function setOf(name: string): Set<string> {
  const m = src.match(new RegExp('const ' + name + ' = new Set<[^>]*>\\(\\[([\\s\\S]*?)\\]\\)'));
  if (!m) throw new Error('ไม่พบ ' + name);
  return new Set([...m[1]!.matchAll(/'([A-Za-z0-9]+)'/g)].map((x) => x[1]!));
}

/** เนื้อหาของ case แรกของ step (ใน execStep) · case ที่ต่อกันใช้เนื้อหาของตัวถัดไป */
const bodies = new Map<string, string>();
{
  const from = lines.findIndex((l) => l.startsWith('function execStep('));
  const to = lines.findIndex((l, i) => i > from && /^function |^export function /.test(l));
  let names: string[] = [];
  let buf: string[] = [];
  const flush = () => {
    for (const n of names) if (!bodies.has(n)) bodies.set(n, buf.join('\n'));
    names = [];
    buf = [];
  };
  for (let i = from; i < to; i++) {
    const m = lines[i]!.match(/^    case '([A-Za-z0-9]+)':/);
    if (m) {
      if (buf.length > 0) flush();
      names.push(m[1]!);
      const rest = lines[i]!.slice(m[0].length).trim();
      if (rest && rest !== '{') buf.push(rest);
    } else if (names.length) buf.push(lines[i]!);
  }
  flush();
}

const OPP_FIELD = /players\[(opp|opponentOf\([A-Za-z.]+\))\]\.field/;
const asksCard = (b: string) => /ask\(/.test(b) && /kind: 'card'/.test(b);

describe('การลงทะเบียนกลไกใน effects.ts', () => {
  it('อ่าน execStep ได้ (กันเทสต์นี้เงียบเพราะโครงไฟล์เปลี่ยน)', () => {
    expect(bodies.size).toBeGreaterThan(400);
    expect(bodies.has('destroyChosenOpponent')).toBe(true);
  });

  it('KAGE_STEPS: step ที่ให้เราเลือกการ์ดบนสนามคู่แข่งแล้วลงผล ต้องเปิดให้ Kagemusha ทำงาน', () => {
    const KAGE = setOf('KAGE_STEPS');
    /** ไม่ใช่การเล็งสปิริตของคู่แข่งโดยเรา หรือยังไม่รองรับ (เหตุผล) */
    const KNOWN: Record<string, string> = {
      chargePick: 'ขั้นภายในของ Stampede: เลือกผู้ป้องกันตัวถัดไป (chooseBlockers เปิด Kagemusha แล้ว)',
      opponentBottomsOwn: 'คู่แข่งเลือกการ์ดของตัวเอง',
      opponentDestroysOwn: 'คู่แข่งเลือกการ์ดของตัวเอง',
      opponentExhaustsOwn: 'คู่แข่งเลือกการ์ดของตัวเอง',
      opponentDestroysOwnLowest: 'คู่แข่งเลือกการ์ดของตัวเอง',
      opponentClearsOwnCores: 'คู่แข่งเลือกการ์ดของตัวเอง',
      destroyLowestCostOpponent: 'เป้าถูกกำหนดด้วยคอสต์ต่ำสุด เลือกเฉพาะตอนเท่ากัน',
      destroyAllOpponentBraves: 'ผลกับเบรฟทั้งหมด ไม่ได้เล็งสปิริต',
      returnSubjectToDeck: 'เป้าคือการ์ดต้นเหตุของ trigger ไม่ได้เลือก',
      separateOpponentBraves: 'ยังไม่รองรับ: แบบ one เลือกเบรฟ (ไม่ใช่สปิริต) · แบบทั้งตัวยังไม่ได้ตรวจกับ Kagemusha',
      placeUnderOpponent: 'ขั้นต่อของ destroyMoveUnder (วางการ์ดใต้ ไม่ใช่ผลกับสปิริตโดยตรง)',
      keepDestroyRest: 'ยังไม่รองรับ: ตัวที่เลือกคือตัวที่เหลือไว้ เป้าจริงคือที่เหลือทั้งหมด',
      lockRefreshOpponent: 'ยังไม่รองรับ: เป้าเดียวลงผลทันทีโดยไม่ถาม',
      swapOpponentCores: 'ยังไม่รองรับ: เลือก 2 ตัวต่อกัน',
      rearrangeOpponentCores: 'ยังไม่รองรับ: เลือกหลายตัวต่อกันแล้วจัดคอร์',
    };
    const missing = [...bodies].filter(([n, b]) => OPP_FIELD.test(b) && asksCard(b) && /hits\(/.test(b) && !KAGE.has(n) && !KNOWN[n]).map(([n]) => n);
    expect(missing).toEqual([]);
    // รายการ KNOWN ที่ไม่มี step นั้นแล้ว / ถูกเพิ่มใน KAGE_STEPS แล้ว = ลบออก
    expect(Object.keys(KNOWN).filter((n) => !bodies.has(n) || KAGE.has(n))).toEqual([]);
  });

  it('EXHAUST_STEPS: step ที่ทำให้การ์ดคู่แข่งเสื่อมสภาพ ต้องผ่านตัวกัน "ไม่ถูกเสื่อมสภาพโดยเอฟเฟกต์"', () => {
    const EXH = setOf('EXHAUST_STEPS');
    const KNOWN: Record<string, string> = {
      reverseAllStates: 'ยังไม่รองรับ: สลับสภาพทุกตัว (SD23 ใบเดียว) ตัวที่กันเสื่อมสภาพจะถูกข้ามทั้งสองทางถ้าเพิ่มตรง ๆ',
      opponentExhaustsOwn: 'ตรวจคู่กับ EXHAUST_STEPS ใน hits() แล้ว',
      chooseOne: 'ไม่ใช่ step เสื่อมสภาพ (มีตัวเลือกภายในที่พูดถึงการเสื่อมสภาพ)',
    };
    const missing = [...bodies].filter(([n, b]) => OPP_FIELD.test(b) && /state = 'exhausted'/.test(b) && !EXH.has(n) && !KNOWN[n]).map(([n]) => n);
    expect(missing).toEqual([]);
  });

  it('BOUNCE_STEPS: step ที่นำการ์ดคู่แข่งกลับมือ/เด็ค ต้องผ่านตัวกัน "ไม่ถูกนำกลับ"', () => {
    const BOUNCE = setOf('BOUNCE_STEPS');
    const KNOWN: Record<string, string> = {};
    const missing = [...bodies].filter(([n, b]) => OPP_FIELD.test(b) && /returnCard\(/.test(b) && /hits\(/.test(b) && !BOUNCE.has(n) && !KNOWN[n]).map(([n]) => n);
    expect(missing).toEqual([]);
  });

  it('TRASH_CORE_STEPS: step ที่นำคอร์ในแทรชกลับมาใช้ ต้องผ่านตัวล็อกคอร์ในแทรช', () => {
    const TRASH = setOf('TRASH_CORE_STEPS');
    const KNOWN: Record<string, string> = {
      chooseOne: 'ไม่ใช่ step ย้ายคอร์ (ตรวจเงื่อนไขของตัวเลือก)',
    };
    const missing = [...bodies]
      .filter(([n, b]) => /trashCores\.(splice|filter|shift|pop)|trashCores = /.test(b) && /reserve\.push|cores\.push/.test(b) && !TRASH.has(n) && !KNOWN[n])
      .map(([n]) => n);
    expect(missing).toEqual([]);
  });
});

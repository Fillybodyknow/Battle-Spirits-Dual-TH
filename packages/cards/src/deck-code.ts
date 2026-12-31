/** รหัสเด็คแบบมีรายการการ์ดในตัว "c:<ชื่อ>|<การ์ด>" (หน้าเว็บ + เซิร์ฟเวอร์ห้องเกม) */
import type { DeckEntry } from './deck';
import type { Foil } from './deck';
import { currentCardNo } from './legacy-card-no';

/**
 * แปลงรหัสการ์ดเดิม (เช่น SD04-001 ก่อนย้ายไป BS04) เป็นรหัสปัจจุบัน
 * ถ้าหลายรายการกลายเป็นการ์ดใบเดียวกัน: รวมจำนวนและฟอยเข้าด้วยกัน
 */
export function migrateEntries(entries: DeckEntry[]): DeckEntry[] {
  const out: DeckEntry[] = [];
  for (const e of entries) {
    const cardNo = currentCardNo(e.cardNo);
    const same = out.find((x) => x.cardNo === cardNo);
    if (!same) {
      out.push({ ...e, cardNo });
      continue;
    }
    same.count += e.count;
    if (e.foils?.length || same.foils?.length) same.foils = [...(same.foils ?? []), ...(e.foils ?? [])];
  }
  return out;
}

const FOIL_CODE: Record<Foil, string> = { rainbow: 'r', white: 'w' };

/** field = ธีมสนาม NewGen ของเด็ค (ของตกแต่ง) ต่อท้ายเป็น "|f:<id>" ให้อีกเครื่องเห็นสนามที่เราเลือก (ไม่กระทบ engine) */
export function encodeDeck(name: string, entries: DeckEntry[], field?: string): string {
  const cards = entries.map((e) => {
    const foils = e.foils?.length ? '~' + e.foils.map((f) => (f ? FOIL_CODE[f] : '-')).join('') : '';
    return `${e.cardNo}*${e.count}${foils}`;
  });
  return `c:${encodeURIComponent(name)}|${cards.join(',')}${field && /^[a-zA-Z]+$/.test(field) ? `|f:${field}` : ''}`;
}

export function decodeDeck(token: string): { label: string; entries: DeckEntry[]; field?: string } | null {
  // ส่วนเสริมท้ายรหัส "|f:<ธีมสนาม>" (encodeDeck)
  let field: string | undefined;
  const fm = token.match(/\|f:([a-zA-Z]+)\s*$/);
  if (fm) {
    field = fm[1];
    token = token.slice(0, fm.index);
  }
  const bar = token.indexOf('|');
  if (!token.startsWith('c:') || bar < 0) return null;
  let label: string;
  try {
    label = decodeURIComponent(token.slice(2, bar));
  } catch {
    label = token.slice(2, bar);
  }
  const entries: DeckEntry[] = [];
  // ส่งผ่านแอปแชต: ช่องว่าง/ขึ้นบรรทัดแทรก · "*...*" / "~...~" ถูกตีความเป็นตัวหนา/ขีดฆ่าแล้วเครื่องหมายหาย
  // แยกรหัสออกจากจำนวนที่ตามมาติดกัน (รหัสเดิม BS06-SP-U004 / SD01-009 แปลงด้วย migrateEntries)
  // จำนวนต่อใบมีหลักเดียวเสมอ (ชื่อเดียวกัน ≤ 3) = เลขตัวท้ายคือจำนวน ที่เหลือคือรหัส
  // (เดิมเดาจากรูปแบบรหัส: รหัสโปรโม P15-P25 / BS32-PCP01 / LM16-PD01 / CP14-X01A ฯลฯ 134 ใบอ่านไม่ออก · ผู้เล่นแจ้ง 86.9.2 ก็อปเด็คผ่าน Discord ไม่ได้)
  const loose = /^([A-Z0-9-]+?)(\d)~?([rw-]*)$/i;
  for (const part of token.slice(bar + 1).replace(/\s+/g, '').split(',').filter(Boolean)) {
    const m = part.match(/^([A-Z0-9-]+)\*(\d+)(?:~([rw-]+))?$/i) ?? part.match(loose);
    if (!m) return null;
    const foils = m[3] ? [...m[3]].map((c) => (c === 'r' ? 'rainbow' : c === 'w' ? 'white' : null)) : undefined;
    entries.push({ cardNo: m[1]!, count: Number(m[2]), ...(foils ? { foils } : {}) });
  }
  return { label, entries: migrateEntries(entries), ...(field ? { field } : {}) };
}

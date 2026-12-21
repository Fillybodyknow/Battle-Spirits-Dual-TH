/**
 * เด็คที่เล่นได้: Starter Deck (ตายตัว) + เด็คที่ผู้เล่นจัดเอง (เก็บในเครื่อง)
 *
 * รหัสเด็ค (DeckId) เป็นข้อความ:
 *  - "sd01" …            Starter Deck
 *  - "u:<id>"            เด็คที่จัดเองซึ่งบันทึกไว้ในเครื่องนี้ (ใช้ตอนเลือกในเครื่อง)
 *  - "c:<ชื่อ>|<การ์ด>"   เด็คที่จัดเองแบบมีรายการการ์ดในตัว (ส่งให้อีกเครื่องตอนเล่นออนไลน์)
 */
import { currentCardNo, SD01_DECK, SD02_DECK, SD03_DECK, SD04_DECK, type DeckEntry, type Foil } from '@bs/cards';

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

export const STARTER_DECKS: Record<string, { label: string; entries: DeckEntry[] }> = {
  sd01: { label: 'Starter Deck 01', entries: [...SD01_DECK] },
  sd02: { label: 'Starter Deck 02', entries: [...SD02_DECK] },
  sd03: { label: 'Starter Deck 03', entries: [...SD03_DECK] },
  sd04: { label: 'Starter Deck 04', entries: [...SD04_DECK] },
};

export type DeckId = string;

export interface SavedDeck {
  id: string;
  name: string;
  entries: DeckEntry[];
  updated: number;
}

// ---------------------------------------------------------------- เก็บในเครื่อง

const KEY = 'bs-my-decks';
/** ลำดับเด็คที่ผู้เล่นจัดเอง (รายการ id) · ซิงก์ตามบัญชี (SETTING_KEYS) · เด็คที่ไม่อยู่ในรายการ (สร้างใหม่) = อยู่บนสุด */
export const DECK_ORDER_KEY = 'bs-deck-order';

function readOrder(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(DECK_ORDER_KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** เรียงตามลำดับที่จัดเอง: เด็คใหม่ (ไม่อยู่ในลำดับ) ก่อน ตามลำดับเดิม (แก้ล่าสุดก่อน) แล้วตามด้วยเด็คที่จัดลำดับไว้ */
function applyOrder(list: SavedDeck[]): SavedDeck[] {
  const order = readOrder();
  if (order.length === 0) return list;
  const pos = new Map(order.map((id, i) => [id, i]));
  const fresh = list.filter((d) => !pos.has(d.id));
  const placed = list.filter((d) => pos.has(d.id)).sort((a, b) => pos.get(a.id)! - pos.get(b.id)!);
  return [...fresh, ...placed];
}

export function loadMyDecks(): SavedDeck[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]') as SavedDeck[];
    return Array.isArray(list)
      ? applyOrder(list.filter((d) => d && typeof d.id === 'string' && Array.isArray(d.entries)).map((d) => ({ ...d, entries: migrateEntries(d.entries) })))
      : [];
  } catch {
    return [];
  }
}

/** ย้ายเด็คไปตำแหน่ง to (นับจากรายการที่แสดง) แล้วจำลำดับทั้งหมด */
export function moveMyDeck(id: string, to: number): void {
  const ids = loadMyDecks().map((d) => d.id);
  const from = ids.indexOf(id);
  if (from < 0) return;
  ids.splice(from, 1);
  ids.splice(Math.max(0, Math.min(ids.length, to)), 0, id);
  try {
    localStorage.setItem(DECK_ORDER_KEY, JSON.stringify(ids));
  } catch {
    /* เก็บไม่ได้ */
  }
}

function writeMyDecks(list: SavedDeck[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* เก็บไม่ได้ (โหมดส่วนตัว / พื้นที่เต็ม) */
  }
}

/** แทนรายการเด็คทั้งหมด (ซิงก์บัญชี: ผลรวมกับคลาวด์) · ไม่แตะเวลาแก้ไขของแต่ละเด็ค */
export function replaceMyDecks(list: SavedDeck[]): void {
  writeMyDecks(list);
}

export function saveMyDeck(deck: SavedDeck): void {
  const list = loadMyDecks().filter((d) => d.id !== deck.id);
  writeMyDecks([{ ...deck, updated: Date.now() }, ...list]);
}

export function deleteMyDeck(id: string): void {
  writeMyDecks(loadMyDecks().filter((d) => d.id !== id));
}

export const newDeckId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// ---------------------------------------------------------------- รหัสเด็คแบบมีรายการการ์ดในตัว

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

// ---------------------------------------------------------------- ใช้งาน

const FALLBACK = STARTER_DECKS.sd01!;

/** ชื่อและรายการการ์ดของเด็ค (เด็คที่หาไม่เจอ = Starter Deck 01) */
export function deckInfo(id: DeckId): { label: string; entries: DeckEntry[]; custom: boolean; field?: string } {
  const starter = STARTER_DECKS[id];
  const accField = starter || id.startsWith('u:') ? loadDeckAcc(id).field : undefined;
  if (starter) return { ...starter, custom: false, ...(accField ? { field: accField } : {}) };
  if (id.startsWith('u:')) {
    const saved = loadMyDecks().find((d) => d.id === id.slice(2));
    if (saved) return { label: saved.name, entries: saved.entries, custom: true, ...(accField ? { field: accField } : {}) };
  }
  if (id.startsWith('c:')) {
    const decoded = decodeDeck(id);
    if (decoded) return { ...decoded, custom: true };
  }
  return { ...FALLBACK, custom: false };
}

/** รหัสเด็คที่ส่งให้อีกเครื่องได้ (เด็คที่บันทึกในเครื่อง → รหัสที่มีรายการการ์ดในตัว) */
export function deckToken(id: DeckId): DeckId {
  // Starter Deck ที่เลือกธีมสนามไว้ = ส่งเป็นรหัสที่มีรายการการ์ด (ใส่ธีมได้)
  if (!id.startsWith('u:') && !(STARTER_DECKS[id] && loadDeckAcc(id).field)) return id;
  const info = deckInfo(id);
  return encodeDeck(info.label, info.entries, info.field);
}

/** เด็คทั้งหมดที่เลือกเล่นได้ในเครื่องนี้ */
export function deckChoices(): DeckId[] {
  return [...Object.keys(STARTER_DECKS), ...loadMyDecks().map((d) => `u:${d.id}`)];
}

export const deckSizeOf = (entries: DeckEntry[]) => entries.reduce((n, e) => n + e.count, 0);

// ---------------------------------------------------------------- ของตกแต่งเด็ค (เก็บในเครื่อง)

/**
 * ของตกแต่งของเด็คแต่ละเด็ค (คีย์ = DeckId ของเครื่องนี้ เช่น "sd01" / "u:<id>")
 * case: สีกล่องเด็ค (hex) / 'art' = ภาพการ์ดเด่นใบแรก / ไม่มี = สีหลักของเด็ค
 * main: การ์ดเด่น 3 ใบ (cardNo) ที่โผล่จากกล่อง · ไม่มี = เลือกให้อัตโนมัติ
 */
export interface DeckAccessories {
  case?: string;
  main?: string[];
  /** ธีมสนาม NewGen (id ใน FIELD_THEMES · ไม่มี = สนามเริ่มต้น) · ส่งให้อีกเครื่องทางรหัสเด็ค (deckToken) */
  field?: string;
}

const ACC_KEY = 'bs-deck-acc';

function readAcc(): Record<string, DeckAccessories> {
  try {
    return JSON.parse(localStorage.getItem(ACC_KEY) ?? '{}') as Record<string, DeckAccessories>;
  } catch {
    return {};
  }
}

export function loadDeckAcc(id: DeckId): DeckAccessories {
  return readAcc()[id] ?? {};
}

export function saveDeckAcc(id: DeckId, acc: DeckAccessories): void {
  try {
    localStorage.setItem(ACC_KEY, JSON.stringify({ ...readAcc(), [id]: acc }));
  } catch {
    /* เก็บไม่ได้ก็ไม่เป็นไร */
  }
}

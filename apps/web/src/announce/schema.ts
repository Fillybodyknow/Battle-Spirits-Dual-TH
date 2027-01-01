/**
 * ป้ายประกาศในเกม: โครงข้อมูล + ตรวจความถูกต้อง (ไฟล์ล้วน ไม่ import อะไร · ใช้ร่วมกันทั้งหน้าเว็บและ server/announce.ts)
 * เจ้าของโปรเจกต์เขียนที่หน้าแอดมิน (?admin=announce) → เก็บที่ Cloudflare KV → ทุกเครื่องดึงจาก /api/announce
 * เวลาเป็น ms (epoch) · ข้อความสองภาษา: ไม่มีภาษาอังกฤษ = ใช้ไทย
 */

export interface Text2 {
  th: string;
  en?: string;
}

export type Tone = 'info' | 'warn';

export interface Announcement {
  /** รหัสประกาศ: ป๊อปอัปจำว่าเห็นแล้วตามรหัสนี้ (เปลี่ยนรหัส = เด้งใหม่อีกรอบ) */
  id: string;
  title: Text2;
  body: Text2;
  /** เริ่มแสดง / หมดอายุ (ไม่ใส่ = ทันที / ไม่หมด) */
  start?: number;
  end?: number;
  /** เด้งป๊อปอัปครั้งเดียวตอนเปิดแอป */
  popup?: boolean;
  /** แถบบนสุดทุกหน้า (นอกเกม) */
  bar?: boolean;
  /** แถบเล็กบนกระดานระหว่างดวล */
  inGame?: boolean;
  tone?: Tone;
  /** นับถอยหลังถึงเวลานี้ (แสดงในแถบ/ป๊อปอัป) */
  countdown?: number;
}

export interface Maintenance {
  /** เปิดสวิตช์ · มีผลตั้งแต่ start (ไม่ใส่ = ทันที) ถึง end (ไม่ใส่ = จนกว่าจะปิดสวิตช์) */
  on: boolean;
  start?: number;
  end?: number;
  title: Text2;
  body: Text2;
}

export interface AnnounceDoc {
  items: Announcement[];
  maintenance: Maintenance | null;
  /** เวลาบันทึกล่าสุด (เซิร์ฟเวอร์ใส่ให้) */
  updated: number;
}

export const EMPTY_DOC: AnnounceDoc = { items: [], maintenance: null, updated: 0 };

export const LIMITS = { items: 20, title: 120, body: 2000, bytes: 64 * 1024 };
export const ID_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
const time = (x: unknown): number | undefined => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? Math.floor(x) : undefined);

export function text2(x: unknown, max: number, what: string): Text2 | string {
  if (!isObj(x) || typeof x.th !== 'string' || !x.th.trim()) return `${what}: ต้องมีข้อความภาษาไทย`;
  if (x.th.length > max) return `${what}: ภาษาไทยยาวเกิน ${max} ตัวอักษร`;
  if (x.en !== undefined && typeof x.en !== 'string') return `${what}: ภาษาอังกฤษไม่ถูกต้อง`;
  const en = typeof x.en === 'string' ? x.en.trim() : '';
  if (en.length > max) return `${what}: ภาษาอังกฤษยาวเกิน ${max} ตัวอักษร`;
  return en ? { th: x.th.trim(), en } : { th: x.th.trim() };
}

/** ตรวจ + ตัดค่าที่ไม่รู้จักทิ้ง · คืนข้อความผิดพลาด (string) ถ้าไม่ผ่าน */
export function sanitizeDoc(x: unknown): Omit<AnnounceDoc, 'updated'> | string {
  if (!isObj(x) || !Array.isArray(x.items)) return 'รูปแบบข้อมูลไม่ถูกต้อง';
  if (x.items.length > LIMITS.items) return `ประกาศได้ไม่เกิน ${LIMITS.items} รายการ`;
  const items: Announcement[] = [];
  const ids = new Set<string>();
  for (const [i, raw] of x.items.entries()) {
    const at = `ประกาศที่ ${i + 1}`;
    if (!isObj(raw)) return `${at}: รูปแบบไม่ถูกต้อง`;
    if (typeof raw.id !== 'string' || !ID_RE.test(raw.id)) return `${at}: รหัสใช้ได้เฉพาะ a-z 0-9 และ - (ไม่เกิน 40 ตัว)`;
    if (ids.has(raw.id)) return `${at}: รหัส "${raw.id}" ซ้ำ`;
    ids.add(raw.id);
    const title = text2(raw.title, LIMITS.title, `${at} หัวข้อ`);
    if (typeof title === 'string') return title;
    const body = text2(raw.body, LIMITS.body, `${at} เนื้อหา`);
    if (typeof body === 'string') return body;
    const start = time(raw.start), end = time(raw.end);
    if (start && end && end <= start) return `${at}: เวลาหมดอายุต้องหลังเวลาเริ่ม`;
    const a: Announcement = { id: raw.id, title, body };
    if (start) a.start = start;
    if (end) a.end = end;
    if (raw.popup === true) a.popup = true;
    if (raw.bar === true) a.bar = true;
    if (raw.inGame === true) a.inGame = true;
    if (raw.tone === 'warn') a.tone = 'warn';
    const cd = time(raw.countdown);
    if (cd) a.countdown = cd;
    if (!a.popup && !a.bar && !a.inGame) return `${at}: เลือกที่แสดงอย่างน้อย 1 ที่ (ป๊อปอัป / แถบบน / ในเกม)`;
    items.push(a);
  }
  let maintenance: Maintenance | null = null;
  if (x.maintenance !== null && x.maintenance !== undefined) {
    const m = x.maintenance;
    if (!isObj(m)) return 'ปิดปรับปรุง: รูปแบบไม่ถูกต้อง';
    const title = text2(m.title, LIMITS.title, 'ปิดปรับปรุง หัวข้อ');
    if (typeof title === 'string') return title;
    const body = text2(m.body, LIMITS.body, 'ปิดปรับปรุง เนื้อหา');
    if (typeof body === 'string') return body;
    const start = time(m.start), end = time(m.end);
    if (start && end && end <= start) return 'ปิดปรับปรุง: เวลาสิ้นสุดต้องหลังเวลาเริ่ม';
    maintenance = { on: m.on === true, title, body };
    if (start) maintenance.start = start;
    if (end) maintenance.end = end;
  }
  return { items, maintenance };
}

const live = (now: number, start?: number, end?: number) => (start === undefined || now >= start) && (end === undefined || now < end);

/** ประกาศที่กำลังแสดง ณ เวลานี้ (เตือนก่อน แล้วตามลำดับที่เขียน) */
export function activeItems(doc: AnnounceDoc, now: number): Announcement[] {
  const on = doc.items.filter((a) => live(now, a.start, a.end));
  return [...on.filter((a) => a.tone === 'warn'), ...on.filter((a) => a.tone !== 'warn')];
}

/** ช่วงปิดปรับปรุงที่มีผลอยู่ (null = เปิดให้บริการปกติ) */
export function activeMaintenance(doc: AnnounceDoc, now: number): Maintenance | null {
  const m = doc.maintenance;
  return m && m.on && live(now, m.start, m.end) ? m : null;
}

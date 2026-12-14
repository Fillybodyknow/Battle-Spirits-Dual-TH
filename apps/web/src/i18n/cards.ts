/**
 * ชื่อ/ข้อความการ์ดภาษาอังกฤษ (ช่วงที่ 2 ของแผน docs/plans/i18n-english/)
 *
 * - ไฟล์คำแปลต่อชุด: `i18n/cards/<set>.json` = { [cardNo]: { th, name, effects?, burst? } }
 *   `th` = ชื่อไทยตอนแปล (ใช้จับคู่ชื่อในข้อความจาก engine + ต่างอาร์ต) · `effects[i]` = คำแปลของ def.effects[i].text (ลำดับเดียวกัน ไม่รวม [Lv] / คีย์เวิร์ด)
 *   เขียนตาม style-guide.md · ตรวจด้วย `node scripts/i18n-cards.mjs check`
 * - โหลดเฉพาะเมื่อเลือก EN (`loadCardsEn` ก่อน render ใน main.tsx) · ไม่แตะ db ของ engine (engine/สคริปต์อ่านชื่อ/ข้อความไทย)
 * - หน้าเว็บแสดงผ่าน `cardName` / `effectText` / `familyName` · ข้อความจาก engine ที่มีชื่อการ์ดไทยปน = `replaceCardNames` (เรียกใน tr())
 */
import { isEn } from './index';
import { FAMILIES } from './en/families';

export type EnCard = { th: string; name: string; effects?: (string | null)[] };

let byNo: Record<string, EnCard> = {};
let byTh = new Map<string, string>();
/** ชื่อไทย → อังกฤษ เรียงยาวก่อน (แทนในข้อความ: ชื่อที่เป็นส่วนของชื่ออื่นไม่ถูกแทนก่อน) */
let nameList: [string, string][] = [];
let nameRe: RegExp | null = null;

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** ใส่คำแปล (ใช้ทั้งตอนโหลดไฟล์และในเทสต์) */
export function registerCardsEn(data: Record<string, EnCard>) {
  byNo = { ...byNo, ...data };
  for (const c of Object.values(data)) if (c.th && c.name) byTh.set(c.th, c.name);
  nameList = [...byTh].sort((a, b) => b[0].length - a[0].length);
  // ชื่อสั้นเกินไปเสี่ยงแทนผิดที่ (คำทั่วไป) → แทนเฉพาะชื่อยาว ≥ 3 ตัวอักษร
  const parts = nameList.filter(([th]) => th.length >= 3).map(([th]) => esc(th));
  nameRe = parts.length ? new RegExp(parts.join('|'), 'g') : null;
}

/** โหลดคำแปลการ์ดทุกชุด (EN เท่านั้น) */
export async function loadCardsEn(): Promise<void> {
  if (!isEn) return;
  const mods = import.meta.glob<{ default: Record<string, EnCard> }>('./cards/*.json');
  const all = await Promise.all(Object.values(mods).map((load) => load().catch(() => ({ default: {} }))));
  const merged: Record<string, EnCard> = {};
  for (const m of all) Object.assign(merged, m.default);
  registerCardsEn(merged);
}

type DefLike = { cardNo: string; name: string };

/** ต่างอาร์ต (BSC23-XCP01-2) ใช้คำแปลของใบแรก */
const entry = (def: DefLike): EnCard | undefined => byNo[def.cardNo] ?? byNo[def.cardNo.replace(/-\d+$/, '')];

/** ชื่อการ์ดที่แสดง */
export function cardName(def: DefLike | undefined | null): string {
  if (!def) return '';
  if (!isEn) return def.name;
  return entry(def)?.name ?? byTh.get(def.name) ?? def.name;
}

/** ข้อความบรรทัดเอฟเฟกต์ที่ i (ไม่มีคำแปล = ไทยเดิม) */
export function effectText(def: DefLike, i: number, th: string): string {
  if (!isEn) return th;
  return entry(def)?.effects?.[i] ?? th;
}

/** การ์ดใบนี้มีข้อความอังกฤษแล้วหรือยัง (หน้าเว็บใช้ตัดสินว่าจะแยกหัวบรรทัดด้วยตัวแยกไทยหรืออังกฤษ) */
export function hasEnText(def: DefLike): boolean {
  return isEn && !!entry(def)?.effects;
}

/** ชื่อเผ่า / ทีม / ไทป์เมจิค */
export function familyName(th: string): string {
  if (!isEn) return th;
  return FAMILIES[th] ?? th;
}

/** แทนชื่อการ์ดไทยในข้อความ (ข้อความจาก engine / log) ด้วยชื่ออังกฤษ */
export function replaceCardNames(text: string): string {
  if (!isEn || !text) return text;
  // เผ่าในวงเล็บเหลี่ยม [สิบมงกุฎ] → [Ten Crowns]
  const fam = text.replace(/\[([^\][]+)\]/g, (m, x: string) => (FAMILIES[x] ? `[${FAMILIES[x]}]` : m));
  return nameRe ? fam.replace(nameRe, (m) => byTh.get(m) ?? m) : fam;
}

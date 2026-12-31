/**
 * ป้ายประกาศในเกม: ดึงจาก /api/announce ตอนเปิดแอป · ทุก 5 นาที · ตอนกลับมาที่แท็บ/ต่อเน็ตได้
 * dev server / ?online=local ไม่มี Pages Function = ที่เก็บจำลองใน localStorage (`bs-announce-dev`) · หน้าแอดมินบันทึกลงที่เดียวกัน
 * เวลาใช้เวลาเซิร์ฟเวอร์ (now ในคำตอบ) แทนนาฬิกาเครื่อง: เครื่องตั้งเวลาเพี้ยนก็เห็นประกาศ/ปิดปรับปรุงตรงเวลา
 */
import { useEffect, useState } from 'react';
import { lang } from '../i18n';
import { SERVER_URL, siteApi } from '../online/server';
import { EMPTY_DOC, activeItems, activeMaintenance, sanitizeDoc, type Announcement, type AnnounceDoc, type Maintenance, type Text2 } from './schema';

const API = siteApi('announce');
const DEV_KEY = 'bs-announce-dev';
const ADMIN_KEY = 'bs-announce-key';
const SEEN_KEY = 'bs-announce-seen';
const POLL_MS = 5 * 60 * 1000;

/** ไม่มีเซิร์ฟเวอร์จริง (dev server / ทดสอบออนไลน์ในเครื่อง) */
export const localAnnounce = (import.meta.env.DEV && !SERVER_URL) || new URLSearchParams(location.search).get('online') === 'local';

let doc: AnnounceDoc = EMPTY_DOC;
let offset = 0;
let loaded = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((f) => f());

/** dev server เท่านั้น: ?announce=demo = ประกาศตัวอย่าง (ดูป้ายวิ่งได้โดยไม่ต้องบันทึกจากหน้าแอดมิน) */
function demoDoc(): AnnounceDoc | null {
  if (!import.meta.env.DEV || new URLSearchParams(location.search).get('announce') !== 'demo') return null;
  const close = new Date('2027-01-01T00:00:00+07:00').getTime();
  const at = close > Date.now() ? close : Date.now() + 6 * 3600 * 1000;
  return {
    updated: 1,
    maintenance: null,
    items: [
      { id: 'demo-close', tone: 'warn', bar: true, inGame: true, countdown: at, title: { th: 'ปิดปรับปรุงคืนนี้ เวลา 00:00 น.' }, body: { th: 'Battle Eternal Duel จะปิดปรับปรุงชั่วคราวเพื่อย้ายไปเซิร์ฟเวอร์ใหม่ และคาดว่าจะเปิดอีกครั้งไม่เกินเดือนกุมภาพันธ์ 2027\nเล่นได้ตามปกติจนถึงเวลาปิด' } },
      { id: 'demo-short', bar: true, inGame: true, title: { th: 'ขอบคุณทุกคนที่ร่วมสนุกครับ' }, body: { th: 'แล้วพบกันใหม่' } },
    ],
  };
}

function readDev(): AnnounceDoc {
  try {
    const raw = localStorage.getItem(DEV_KEY);
    return raw ? (JSON.parse(raw) as AnnounceDoc) : EMPTY_DOC;
  } catch {
    return EMPTY_DOC;
  }
}

export async function refreshAnnounce(): Promise<void> {
  try {
    const demo = demoDoc();
    if (demo || localAnnounce) {
      doc = demo ?? readDev();
      offset = 0;
    } else {
      const res = await fetch(`${API}?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const r = (await res.json()) as { doc?: AnnounceDoc; now?: number };
      if (!r.doc) return;
      doc = r.doc;
      if (typeof r.now === 'number') offset = r.now - Date.now();
    }
    loaded = true;
    notify();
  } catch {
    /* ออฟไลน์: ใช้ค่าเดิม */
  }
}

/** เรียกครั้งเดียวตอนเปิดแอป */
export function startAnnounce(): void {
  if (typeof window === 'undefined') return;
  void refreshAnnounce();
  setInterval(() => void refreshAnnounce(), POLL_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void refreshAnnounce();
  });
  window.addEventListener('online', () => void refreshAnnounce());
  // dev: หน้าแอดมินอีกแท็บบันทึก = แท็บนี้เห็นทันที
  if (localAnnounce) window.addEventListener('storage', (e) => e.key === DEV_KEY && void refreshAnnounce());
}

/** เวลาเซิร์ฟเวอร์ (ms) */
export const serverNow = () => Date.now() + offset;

/** ข้อความตามภาษาที่เลือก (ไม่มีอังกฤษ = ไทย) */
export const pick = (x: Text2) => (lang === 'en' && x.en ? x.en : x.th);

/** อ่านข้อมูลประกาศ + เดินนาฬิกาทุก tickMs (นับถอยหลัง / ประกาศเริ่ม-หมดตามเวลา) */
export function useAnnounce(tickMs = 1000): { doc: AnnounceDoc; now: number; loaded: boolean; items: Announcement[]; maintenance: Maintenance | null } {
  const [, setN] = useState(0);
  useEffect(() => {
    const f = () => setN((n) => n + 1);
    listeners.add(f);
    const id = setInterval(f, tickMs);
    return () => {
      listeners.delete(f);
      clearInterval(id);
    };
  }, [tickMs]);
  const now = serverNow();
  return { doc, now, loaded, items: activeItems(doc, now), maintenance: activeMaintenance(doc, now) };
}

// ---------- ป๊อปอัปที่เห็นแล้ว (ต่อเครื่อง) ----------
export function seenPopups(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
export function markPopupSeen(id: string): void {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify([...seenPopups().filter((x) => x !== id), id].slice(-50)));
  } catch {
    /* ไม่มี storage: เด้งซ้ำครั้งหน้าก็ไม่เป็นไร */
  }
}

// ---------- แอดมิน ----------
export function savedAdminKey(): string {
  try {
    return localStorage.getItem(ADMIN_KEY) ?? '';
  } catch {
    return '';
  }
}
/** เครื่องของแอดมิน (เคยใส่รหัสถูก) = ผ่านหน้าปิดปรับปรุงได้ ไว้ทดสอบเว็บระหว่างปิด */
export const isAdminDevice = () => !!savedAdminKey();

export async function verifyAdminKey(key: string): Promise<string | null> {
  if (localAnnounce) {
    if (key.length < 4) return 'โหมดทดสอบในเครื่อง: ใส่รหัสอะไรก็ได้อย่างน้อย 4 ตัว';
  } else {
    const res = await fetch(API, { method: 'POST', headers: { 'x-admin-key': key } });
    if (res.status !== 204) return ((await res.json().catch(() => ({}))) as { error?: string }).error ?? `ผิดพลาด (${res.status})`;
  }
  try {
    localStorage.setItem(ADMIN_KEY, key);
  } catch {
    /* ใส่ใหม่ทุกครั้ง */
  }
  return null;
}
export function forgetAdminKey(): void {
  try {
    localStorage.removeItem(ADMIN_KEY);
  } catch {
    /* ไม่มี storage */
  }
}

/** บันทึกทั้งชุด · คืนข้อความผิดพลาด หรือ null = สำเร็จ */
export async function saveAnnounce(next: Omit<AnnounceDoc, 'updated'>): Promise<string | null> {
  if (localAnnounce) {
    const clean = sanitizeDoc(next);
    if (typeof clean === 'string') return clean;
    localStorage.setItem(DEV_KEY, JSON.stringify({ ...clean, updated: Date.now() }));
  } else {
    const res = await fetch(API, { method: 'PUT', headers: { 'x-admin-key': savedAdminKey(), 'content-type': 'application/json' }, body: JSON.stringify(next) });
    if (!res.ok) return ((await res.json().catch(() => ({}))) as { error?: string }).error ?? `ผิดพลาด (${res.status})`;
  }
  await refreshAnnounce();
  return null;
}

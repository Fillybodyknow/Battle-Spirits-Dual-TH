/**
 * ป้ายประกาศในเกม (เจ้าของโปรเจกต์ 2026-12-23) · ใช้จาก functions/api/announce.ts · โครงข้อมูลใน apps/web/src/announce/schema.ts
 *
 * GET  /api/announce            → { doc, now }   ทุกคนอ่านได้ (หน้าเว็บดึงตอนเปิด + ทุก 5 นาที) · now = เวลาเซิร์ฟเวอร์ (หน้าเว็บใช้แทนนาฬิกาเครื่อง)
 * PUT  /api/announce            → บันทึกทั้งชุด   ต้องมีส่วนหัว x-admin-key = ANNOUNCE_ADMIN_KEY
 * POST /api/announce            → ตรวจรหัสแอดมิน (หน้าแอดมินใช้ตอนใส่รหัส) 204 / 401
 *
 * ที่เก็บ = Cloudflare KV (binding `ANNOUNCE` ของโปรเจกต์ Pages) คีย์เดียว `doc`
 * ลดการอ่าน KV: เก็บคำตอบไว้ใน Cache API 30 วิ (บันทึกใหม่ = ล้างแคชของ colo นั้น · colo อื่นเห็นภายใน 30 วิ)
 * ยังไม่ผูก KV = GET คืนประกาศว่าง (แอปใช้ได้ปกติ) · PUT = 503
 */
import { EMPTY_DOC, LIMITS, sanitizeDoc, type AnnounceDoc } from '../apps/web/src/announce/schema';

/** ส่วนของ KVNamespace ที่ใช้ */
export interface AnnounceKV {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}
export interface AnnounceEnv {
  ANNOUNCE?: AnnounceKV;
  ANNOUNCE_ADMIN_KEY?: string;
}
/** แคชคำตอบ GET (บน Cloudflare = Cache API · เทสต์ = ตัวแปร) */
export interface AnnounceCache {
  get(): Promise<string | null>;
  set(body: string): Promise<void>;
  clear(): Promise<void>;
}

const KEY = 'doc';
/** รหัสแอดมินสั้นกว่านี้ = ไม่ยอมรับ (กันตั้งรหัสง่ายเกินไป) */
export const MIN_KEY_LENGTH = 24;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}

/** เทียบรหัสแบบใช้เวลาเท่ากันทุกกรณี */
function sameKey(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

export function adminOk(env: AnnounceEnv, key: string): boolean {
  const want = env.ANNOUNCE_ADMIN_KEY ?? '';
  return want.length >= MIN_KEY_LENGTH && sameKey(key, want);
}

async function readDoc(env: AnnounceEnv): Promise<AnnounceDoc> {
  const raw = env.ANNOUNCE ? await env.ANNOUNCE.get(KEY) : null;
  if (!raw) return EMPTY_DOC;
  try {
    const d = JSON.parse(raw) as AnnounceDoc;
    const clean = sanitizeDoc(d);
    return typeof clean === 'string' ? EMPTY_DOC : { ...clean, updated: typeof d.updated === 'number' ? d.updated : 0 };
  } catch {
    return EMPTY_DOC;
  }
}

export async function getAnnounce(env: AnnounceEnv, cache: AnnounceCache, now = Date.now()): Promise<Response> {
  let body = await cache.get();
  if (!body) {
    body = JSON.stringify(await readDoc(env));
    await cache.set(body);
  }
  // now ใส่ทีหลัง (ไม่อยู่ในแคช) = เวลาเซิร์ฟเวอร์จริงทุกครั้ง
  return new Response(`{"doc":${body},"now":${now}}`, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}

export function checkAdmin(env: AnnounceEnv, key: string): Response {
  if (!env.ANNOUNCE_ADMIN_KEY) return json({ error: 'ยังไม่ได้ตั้งรหัสแอดมิน (ANNOUNCE_ADMIN_KEY)' }, 503);
  return adminOk(env, key) ? new Response(null, { status: 204 }) : json({ error: 'รหัสแอดมินไม่ถูกต้อง' }, 401);
}

export async function putAnnounce(env: AnnounceEnv, body: string, key: string, cache: AnnounceCache, now = Date.now()): Promise<Response> {
  if (!env.ANNOUNCE_ADMIN_KEY) return json({ error: 'ยังไม่ได้ตั้งรหัสแอดมิน (ANNOUNCE_ADMIN_KEY)' }, 503);
  if (!adminOk(env, key)) return json({ error: 'รหัสแอดมินไม่ถูกต้อง' }, 401);
  if (!env.ANNOUNCE) return json({ error: 'ยังไม่ได้ผูก KV (ANNOUNCE)' }, 503);
  if (body.length > LIMITS.bytes) return json({ error: 'ข้อมูลใหญ่เกินไป' }, 413);
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return json({ error: 'รูปแบบข้อมูลไม่ถูกต้อง' }, 400);
  }
  const clean = sanitizeDoc(parsed);
  if (typeof clean === 'string') return json({ error: clean }, 400);
  const doc: AnnounceDoc = { ...clean, updated: now };
  await env.ANNOUNCE.put(KEY, JSON.stringify(doc));
  await cache.clear();
  return json({ doc });
}

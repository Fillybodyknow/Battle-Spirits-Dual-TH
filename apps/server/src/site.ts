/**
 * ส่วนของเว็บที่ไม่ต้องล็อกอิน (ตรรกะเดียวกับ Pages Functions เดิม: server/announce.ts, server/report.ts)
 *   GET / POST / PUT /api/announce   ป้ายประกาศ (เก็บใน D1 ตาราง site · แก้ได้เฉพาะคนมีรหัส ANNOUNCE_ADMIN_KEY)
 *   GET / POST / DELETE /api/mail    ส่งจดหมายในเกม (mail.ts · รหัสแอดมินเดียวกัน)
 *   GET /api/stats                   สถิติ (stats.ts · รหัสแอดมินเดียวกัน)
 *   POST /api/report                 แจ้งปัญหา → Discord (Secret REPORT_WEBHOOK_BUG / _CARD / _IDEA)
 */
import { checkAdmin, getAnnounce, putAnnounce, type AnnounceCache, type AnnounceKV } from '../../../server/announce';
import { handleReport, MAX_REQUEST, type RateStore } from '../../../server/report';
import { fail, type D1, type Env } from './http';
import { handleMailAdmin } from './mail';
import { handleStats } from './stats';

const store = (db: D1): AnnounceKV => ({
  get: async (key) => (await db.prepare('SELECT value FROM site WHERE key = ?').bind(`announce:${key}`).first<{ value: string }>())?.value ?? null,
  put: async (key, value) => {
    await db.prepare('INSERT INTO site (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value').bind(`announce:${key}`, value).run();
  },
});

/** Cache API ของ Cloudflare (30 วิ ต่อศูนย์ข้อมูล) · URL เป็นแค่ชื่อคีย์ แยกตามเว็บ */
const edge = () => (caches as unknown as { default: Cache }).default;
const keep = (body: string) => new Response(body, { headers: { 'cache-control': 'max-age=30' } });
export interface SiteCaches {
  announce: AnnounceCache;
  rate: RateStore;
}
export function edgeCaches(env: Env): SiteCaches {
  const doc = `${env.PUBLIC_URL}/__announce-doc`;
  const seen = (ip: string) => `${env.PUBLIC_URL}/__report/${encodeURIComponent(ip)}`;
  return {
    announce: {
      get: async () => (await edge().match(doc))?.text() ?? null,
      set: (body) => edge().put(doc, keep(body)),
      clear: async () => void (await edge().delete(doc)),
    },
    rate: {
      recent: async (ip) => !!(await edge().match(seen(ip))),
      mark: (ip) => edge().put(seen(ip), keep('1')),
    },
  };
}

/** ต้นทางของคำขอถูกตรวจแล้วใน worker.ts */
export async function handleSite(env: Env, req: Request, path: string, now: number, http: typeof fetch, cache: SiteCaches = edgeCaches(env)): Promise<Response> {
  if (path === '/api/announce') {
    const e = { ANNOUNCE: store(env.DB), ANNOUNCE_ADMIN_KEY: env.ANNOUNCE_ADMIN_KEY };
    const key = req.headers.get('x-admin-key') ?? '';
    if (req.method === 'GET') return getAnnounce(e, cache.announce, now);
    if (req.method === 'POST') return checkAdmin(e, key);
    if (req.method === 'PUT') return putAnnounce(e, await req.text(), key, cache.announce, now);
  }
  if (path === '/api/mail') return handleMailAdmin(env, req, now);
  if (path === '/api/stats' && req.method === 'GET') return handleStats(env, req, now);
  if (path === '/api/report' && req.method === 'POST') {
    const size = req.headers.get('content-length');
    if (!size || !(Number(size) <= MAX_REQUEST)) return fail(413, 'TOO_LARGE');
    return handleReport(env, await req.formData().catch(() => null), req.headers.get('cf-connecting-ip') ?? 'unknown', cache.rate, http);
  }
  return fail(404, 'NOT_FOUND');
}

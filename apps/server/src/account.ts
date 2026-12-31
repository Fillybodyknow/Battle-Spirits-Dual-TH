/**
 * ข้อมูลบัญชี (เจ้าของเท่านั้น): โปรไฟล์ เด็ค การตั้งค่า · รูปข้อมูลเดียวกับ CloudData ของหน้าเว็บ (รวม/ชนกันตัดสินที่ merge.ts)
 *  GET /me → { user, methods } · GET /me/data · GET /me/rev · PUT /me/profile · PUT /me/decks/<id> · PUT /me/settings · PUT /me/rev
 */
import type { CloudData } from '../../web/src/account/cloud';
import { fail, json, readJson, type Env } from './http';

const MAX_DECKS = 300;
const MAX_CODE = 6000;
const MAX_SETTINGS = 100_000;
const MAX_DELETED = 200;
const FUTURE_MS = 86_400_000;

/** เวลาแก้ไขจากเครื่องผู้เล่น: นาฬิกาเครื่องล้ำหน้าไปไกล = ข้อมูลนั้นจะชนะทุกเครื่องตลอดไป จึงตัดไว้ */
const stamp = (v: unknown, now: number): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(Math.round(v), now + FUTURE_MS) : null);

export async function handleAccount(env: Env, req: Request, path: string, uid: string, now: number): Promise<Response> {
  const db = env.DB;
  if (req.method === 'GET' && path === '/me/rev') {
    const r = await db.prepare('SELECT rev FROM users WHERE id = ?').bind(uid).first<{ rev: number }>();
    return json({ rev: r?.rev ?? 0 });
  }
  if (req.method === 'GET' && path === '/me/data') {
    const [u, d] = await Promise.all([
      db.prepare('SELECT name, avatar, profile_updated, settings, settings_updated, rev FROM users WHERE id = ?').bind(uid).first<{ name: string | null; avatar: string | null; profile_updated: number; settings: string | null; settings_updated: number; rev: number }>(),
      db.prepare('SELECT id, code, updated FROM decks WHERE user_id = ?').bind(uid).all<{ id: string; code: string | null; updated: number }>(),
    ]);
    if (!u) return fail(404, 'NOT_FOUND');
    const out: CloudData = {
      profile: u.name === null ? null : { name: u.name, avatar: u.avatar ?? '', updated: u.profile_updated },
      decks: Object.fromEntries(d.results.map((x) => [x.id, x.code === null ? { deleted: true, updated: x.updated } : { code: x.code, updated: x.updated }])),
      settings: u.settings === null ? null : { values: JSON.parse(u.settings) as Record<string, string>, updated: u.settings_updated },
      rev: u.rev,
    };
    return json(out);
  }
  if (req.method !== 'PUT') return fail(404, 'NOT_FOUND');
  const body = await readJson(req, MAX_SETTINGS + 1000);
  const updated = stamp(body?.updated, now);
  if (!body || updated === null) return fail(400, 'BAD_DATA');

  if (path === '/me/rev') {
    await db.prepare('UPDATE users SET rev = ? WHERE id = ?').bind(updated, uid).run();
    return json({ ok: true });
  }
  if (path === '/me/profile') {
    const { name, avatar } = body;
    if (typeof name !== 'string' || !name.trim() || name.length > 16 || typeof avatar !== 'string' || !/^[A-Za-z0-9-]{0,30}$/.test(avatar)) return fail(400, 'BAD_DATA');
    await db.prepare('UPDATE users SET name = ?, avatar = ?, profile_updated = ? WHERE id = ?').bind(name.trim(), avatar, updated, uid).run();
    return json({ ok: true });
  }
  if (path === '/me/settings') {
    const v = body.values;
    if (!v || typeof v !== 'object' || Array.isArray(v) || !Object.entries(v).every(([k, x]) => /^bs-[a-z-]{1,30}$/.test(k) && typeof x === 'string')) return fail(400, 'BAD_DATA');
    const text = JSON.stringify(v);
    if (text.length > MAX_SETTINGS) return fail(413, 'TOO_BIG');
    await db.prepare('UPDATE users SET settings = ?, settings_updated = ? WHERE id = ?').bind(text, updated, uid).run();
    return json({ ok: true });
  }
  const deck = /^\/me\/decks\/([A-Za-z0-9_-]{1,60})$/.exec(path);
  if (deck) {
    const id = deck[1]!;
    const code = body.deleted === true ? null : body.code;
    if (code !== null && (typeof code !== 'string' || !code.startsWith('c:') || code.length > MAX_CODE)) return fail(400, 'BAD_DATA');
    if (code !== null) {
      const n = await db.prepare('SELECT count(*) AS n FROM decks WHERE user_id = ? AND code IS NOT NULL AND id <> ?').bind(uid, id).first<{ n: number }>();
      if ((n?.n ?? 0) >= MAX_DECKS) return fail(409, 'TOO_MANY_DECKS');
    }
    await db.batch([
      db.prepare('INSERT INTO decks (user_id, id, code, updated) VALUES (?, ?, ?, ?) ON CONFLICT (user_id, id) DO UPDATE SET code = excluded.code, updated = excluded.updated').bind(uid, id, code, updated),
      // รายการ "ลบแล้ว" เก็บไว้เท่าที่จำเป็น
      ...(code === null ? [db.prepare('DELETE FROM decks WHERE user_id = ?1 AND code IS NULL AND id NOT IN (SELECT id FROM decks WHERE user_id = ?1 AND code IS NULL ORDER BY updated DESC LIMIT ?2)').bind(uid, MAX_DELETED)] : []),
    ]);
    return json({ ok: true });
  }
  return fail(404, 'NOT_FOUND');
}

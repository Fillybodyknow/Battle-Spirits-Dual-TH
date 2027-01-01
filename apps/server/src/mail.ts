/**
 * ช่องจดหมาย: ข้อความ + ของแนบจากทีมงาน (โครงข้อมูล = apps/web/src/packs/mail.ts)
 * ผู้เล่น (ต้องล็อกอิน)
 *   GET  /mail                         จดหมายที่ยังไม่หมดอายุและไม่ได้ลบ
 *   POST /mail/read|claim|delete { req, ids }   ทำหลายฉบับพร้อมกัน (ฉบับที่ทำไม่ได้ = ข้าม)
 * แอดมิน (x-admin-key = ANNOUNCE_ADMIN_KEY)
 *   GET    /api/mail                   100 ฉบับล่าสุด
 *   POST   /api/mail { req, check?, ...MailDraft }   check = ตรวจ + ดูชื่อผู้รับ ยังไม่ส่ง
 *   DELETE /api/mail?id=               ลบ (คนที่รับของไปแล้วได้ของนั้นต่อไป)
 */
import { adminOk } from '../../../server/announce';
import type { Text2 } from '../../web/src/announce/schema';
import { cleanMail, MAIL_LIMITS, type Mail, type MailReward } from '../../web/src/packs/mail';
import { fail, json, readJson, type D1, type Env } from './http';
import { change, give, hasCard, loadWallet, Refused, reward, view } from './packs';

interface Row {
  id: number;
  title: string;
  body: string;
  reward: string | null;
  start_at: number;
  end_at: number;
}
const inbox = async (db: D1, uid: string, now: number): Promise<Row[]> =>
  (await db.prepare(`SELECT id, title, body, reward, start_at, end_at FROM mails WHERE (to_id IS NULL OR to_id = ?) AND end_at > ? AND start_at <= ? ORDER BY start_at DESC, id DESC LIMIT ${MAIL_LIMITS.show}`).bind(uid, now, now).all<Row>()).results;
const parse = (r: Row) => ({ id: r.id, title: JSON.parse(r.title) as Text2, body: JSON.parse(r.body) as Text2, reward: r.reward ? (JSON.parse(r.reward) as MailReward) : null, at: r.start_at, end: r.end_at });
const shown = (rows: Row[], state: Record<string, number>): Mail[] => rows.filter((r) => state[r.id] !== 3).map((r) => ({ ...parse(r), state: (state[r.id] ?? 0) as Mail['state'] }));

export async function handleMail(db: D1, req: Request, path: string, uid: string, now: number): Promise<Response> {
  if (path === '/mail' && req.method === 'GET') {
    const [rows, w] = await Promise.all([inbox(db, uid, now), loadWallet(db, uid, now)]);
    return json({ mails: shown(rows, w.mail) });
  }
  const what = path.slice('/mail/'.length);
  if (req.method !== 'POST' || (what !== 'read' && what !== 'claim' && what !== 'delete')) return fail(404, 'NOT_FOUND');
  const b = await readJson(req, 5000);
  const ids = b?.ids;
  if (!b || typeof b.req !== 'string' || !/^[A-Za-z0-9-]{8,40}$/.test(b.req) || !Array.isArray(ids) || !ids.length || ids.length > MAIL_LIMITS.show) return fail(400, 'BAD_DATA');
  const rows = await inbox(db, uid, now);
  const picked = rows.filter((r) => ids.includes(r.id));
  try {
    const { result, wallet } = await change(db, uid, `mail:${b.req}`, now, (w) => {
      // ฉบับที่หมดอายุ / ถูกลบแล้ว ไม่ต้องจำ (เต็มจำนวนที่แสดง = อาจมีฉบับที่ยังไม่หมดอายุตกไป: เก็บไว้ก่อน)
      if (rows.length < MAIL_LIMITS.show) w.mail = Object.fromEntries(Object.entries(w.mail).filter(([id]) => rows.some((r) => r.id === Number(id))));
      const done: number[] = [];
      for (const r of picked) {
        const was = w.mail[r.id] ?? 0;
        if (what === 'read' && was === 0) w.mail[r.id] = 1;
        else if (what === 'delete' && (was === 2 || (was === 1 && !r.reward))) w.mail[r.id] = 3;
        else if (what === 'claim' && was < 2 && r.reward) {
          const gift = JSON.parse(r.reward) as MailReward;
          reward(w, gift);
          for (const c of gift.cards ?? []) for (let i = 0; i < c.n; i++) give(w, c.cardNo, c.foil);
          w.mail[r.id] = 2;
        } else continue;
        done.push(r.id);
      }
      // ไม่มีอะไรเปลี่ยน = ไม่ต้องเขียน (กดรับซ้ำ / เปิดฉบับเดิม)
      if (!done.length) throw new Refused('NOTHING');
      return { done };
    });
    return json({ ...result, mails: shown(rows, wallet.mail), wallet: view(wallet), ...(what === 'claim' ? { cards: wallet.cards } : {}) });
  } catch (e) {
    if (!(e instanceof Refused)) throw e;
    const w = await loadWallet(db, uid, now);
    return json({ done: [], mails: shown(rows, w.mail), wallet: view(w), ...(what === 'claim' ? { cards: w.cards } : {}) });
  }
}

/** ผู้รับจาก Player ID (เก็บไว้ตั้งแต่เข้าเกมครั้งแรก) */
async function people(db: D1, ids: string[]): Promise<{ id: string; uid: string; name: string }[] | string> {
  const out = [];
  for (const id of ids) {
    const u = await db.prepare('SELECT id, name FROM users WHERE player_id = ? ORDER BY created_at LIMIT 1').bind(id).first<{ id: string; name: string | null }>();
    if (!u) return `ไม่พบผู้เล่น ${id}`;
    out.push({ id, uid: u.id, name: u.name || '(ไม่มีชื่อ)' });
  }
  return out;
}

export async function handleMailAdmin(env: Env, req: Request, now: number): Promise<Response> {
  if (!env.ANNOUNCE_ADMIN_KEY) return fail(503, 'ยังไม่ได้ตั้งรหัสแอดมิน (ANNOUNCE_ADMIN_KEY)');
  if (!adminOk({ ANNOUNCE_ADMIN_KEY: env.ANNOUNCE_ADMIN_KEY }, req.headers.get('x-admin-key') ?? '')) return fail(401, 'รหัสแอดมินไม่ถูกต้อง');
  const db = env.DB;
  if (req.method === 'GET') {
    const { results } = await db.prepare('SELECT m.id, m.title, m.body, m.reward, m.start_at, m.end_at, u.player_id AS pid, u.name, m.to_id FROM mails m LEFT JOIN users u ON u.id = m.to_id ORDER BY m.id DESC LIMIT 100').bind().all<Row & { pid: string | null; name: string | null; to_id: string | null }>();
    return json({ mails: results.map((r) => ({ ...parse(r), to: r.to_id ? `${r.name || '(ไม่มีชื่อ)'} · ${r.pid}` : null })) });
  }
  if (req.method === 'DELETE') {
    const id = Number(new URL(req.url).searchParams.get('id'));
    if (!Number.isInteger(id)) return fail(400, 'BAD_DATA');
    await db.prepare('DELETE FROM mails WHERE id = ?').bind(id).run();
    return json({ ok: true });
  }
  if (req.method !== 'POST') return fail(404, 'NOT_FOUND');
  const b = await readJson(req, 30_000);
  const mail = cleanMail(b, now, hasCard);
  if (typeof mail === 'string') return fail(400, mail);
  const to = await people(db, mail.to);
  if (typeof to === 'string') return fail(404, to);
  const names = to.map((p) => `${p.name} · ${p.id}`);
  if (b!.check === true) return json({ to: names });
  if (typeof b!.req !== 'string' || !/^[A-Za-z0-9-]{8,40}$/.test(b!.req)) return fail(400, 'BAD_DATA');
  const key = b!.req;
  if (!(await db.prepare('SELECT 1 AS x FROM mails WHERE req = ?').bind(key).first()))
    await db.batch([
      ...(to.length ? to.map((p) => p.uid) : [null]).map((uid) =>
        db.prepare('INSERT INTO mails (req, to_id, title, body, reward, at, start_at, end_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(key, uid, JSON.stringify(mail.title), JSON.stringify(mail.body), mail.reward && JSON.stringify(mail.reward), now, mail.start, mail.end),
      ),
      // ของเก่าที่หมดอายุเกิน 30 วัน
      db.prepare('DELETE FROM mails WHERE end_at < ?').bind(now - 30 * 86_400_000),
    ]);
  return json({ to: names });
}

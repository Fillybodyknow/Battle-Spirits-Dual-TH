/**
 * เพื่อน / คำชวนเข้าห้องดวล / สถานะออนไลน์ (D1)
 *   GET  /friends             เพื่อน + คำขอ + คำชวน · GET /friends/presence สถานะของเพื่อน
 *   POST /friends/request { uid | id } · /friends/accept|decline|remove { uid } · /friends/invite { uid, room } · /friends/uninvite { uid }
 *   GET  /online              จำนวนคนออนไลน์
 * ข้อมูลเปลี่ยน = คืน uid ที่ต้องบอกให้โหลดใหม่ (worker.ts ส่งต่อไปที่ UserObject ของคนนั้น)
 */
import { playerId } from '../../web/src/account/playerId';
import { fail, json, readJson, type D1, type D1Statement } from './http';

export const MAX_FRIENDS = 100;
/** คำขอที่ค้างส่งออกไปได้พร้อมกัน (กันยิงคำขอรัว) */
const MAX_SENT = 50;
const INVITE_TTL = 10 * 60_000;
export type PresenceState = 'online' | 'room' | 'game';
/** ต่ออายุสถานะทุกเท่านี้ · เกิน PRESENCE_FRESH = ถือว่าออฟไลน์ */
export const PRESENCE_RENEW = 15 * 60_000;
const PRESENCE_FRESH = 20 * 60_000;

interface Face {
  uid: string;
  name: string | null;
  avatar: string | null;
  at: number;
}
const face = <T extends Face>({ name, avatar, ...r }: T) => ({ ...r, name: name || 'นักดวล', ...(avatar ? { avatar } : {}) });

export interface FriendsDeps {
  /** ห้องดวลที่ uid อยู่ (ไม่ได้อยู่ในห้องนั้น = null) */
  roomOf(room: string, uid: string): Promise<{ name: string; team: boolean } | null>;
  /** บอกเครื่องของคนนี้ให้โหลดรายการเพื่อนใหม่ */
  poke(uid: string): Promise<void>;
}

export async function handleFriends(db: D1, req: Request, path: string, me: string, now: number, deps: FriendsDeps): Promise<Response> {
  if (req.method === 'GET' && path === '/friends') {
    const id = playerId(me);
    await db.prepare('UPDATE users SET player_id = ? WHERE id = ? AND player_id IS NULL').bind(id, me).run();
    const [friends, requests, invites] = await Promise.all([
      db.prepare('SELECT u.id AS uid, u.name, u.avatar, f.at FROM friends f JOIN users u ON u.id = f.friend_id WHERE f.user_id = ?').bind(me).all<Face>(),
      db.prepare('SELECT u.id AS uid, u.name, u.avatar, r.at FROM friend_requests r JOIN users u ON u.id = r.from_id WHERE r.to_id = ? ORDER BY r.at DESC LIMIT 100').bind(me).all<Face>(),
      db.prepare('SELECT u.id AS uid, u.name, u.avatar, i.at, i.room, i.room_name AS roomName, i.team FROM room_invites i JOIN users u ON u.id = i.from_id WHERE i.to_id = ? AND i.at > ?').bind(me, now - INVITE_TTL).all<Face & { room: string; roomName: string; team: number }>(),
    ]);
    return json({ uid: me, friends: friends.results.map(face), requests: requests.results.map(face), invites: invites.results.map((i) => ({ ...face(i), team: !!i.team })) });
  }
  if (req.method === 'GET' && path === '/friends/presence') {
    const { results } = await db.prepare('SELECT p.user_id AS uid, p.state, p.at FROM friends f JOIN presence p ON p.user_id = f.friend_id WHERE f.user_id = ? AND p.at > ?').bind(me, now - PRESENCE_FRESH).all<{ uid: string; state: PresenceState; at: number }>();
    return json({ presence: Object.fromEntries(results.map(({ uid, ...p }) => [uid, p])) });
  }
  if (req.method !== 'POST') return fail(404, 'NOT_FOUND');
  const body = await readJson(req, 2000);
  if (!body) return fail(400, 'BAD_DATA');
  const run = async (list: D1Statement[], ...tell: string[]): Promise<void> => {
    await db.batch(list);
    for (const uid of tell) await deps.poke(uid);
  };
  const count = async (sql: string, uid: string) => (await db.prepare(sql).bind(uid).first<{ n: number }>())!.n;
  const areFriends = async (a: string, b: string) => !!(await db.prepare('SELECT 1 AS x FROM friends WHERE user_id = ? AND friend_id = ?').bind(a, b).first());
  const nameOf = async (uid: string) => (await db.prepare('SELECT name FROM users WHERE id = ?').bind(uid).first<{ name: string | null }>())?.name || 'นักดวล';

  let to = typeof body.uid === 'string' && body.uid.length <= 60 ? body.uid : null;
  if (path === '/friends/request' && typeof body.id === 'string') {
    to = (await db.prepare('SELECT id FROM users WHERE player_id = ? ORDER BY created_at LIMIT 1').bind(body.id).first<{ id: string }>())?.id ?? null;
    if (!to) return fail(404, 'NO_PLAYER');
  }
  if (!to) return fail(400, 'BAD_DATA');
  if (to === me) return fail(400, 'SELF');

  const befriend = async (): Promise<Response> => {
    for (const uid of [me, to!]) if ((await count('SELECT count(*) AS n FROM friends WHERE user_id = ?', uid)) >= MAX_FRIENDS) return fail(409, uid === me ? 'FRIENDS_FULL' : 'THEIR_FRIENDS_FULL');
    const add = (a: string, b: string) => db.prepare('INSERT INTO friends (user_id, friend_id, at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(a, b, now);
    await run([add(me, to!), add(to!, me), db.prepare('DELETE FROM friend_requests WHERE (to_id = ? AND from_id = ?) OR (to_id = ? AND from_id = ?)').bind(me, to!, to!, me)], me, to!);
    return json({ ok: true, friend: true, name: await nameOf(to!) });
  };
  const asked = () => db.prepare('SELECT 1 AS x FROM friend_requests WHERE to_id = ? AND from_id = ?').bind(me, to!).first();

  switch (path) {
    case '/friends/request': {
      if (!(await db.prepare('SELECT 1 AS x FROM users WHERE id = ?').bind(to).first())) return fail(404, 'NO_PLAYER');
      if (await areFriends(me, to)) return fail(409, 'ALREADY_FRIENDS');
      // อีกฝ่ายขอเรามาก่อน = รับเลย
      if (await asked()) return befriend();
      if ((await count('SELECT count(*) AS n FROM friends WHERE user_id = ?', me)) >= MAX_FRIENDS) return fail(409, 'FRIENDS_FULL');
      if ((await count('SELECT count(*) AS n FROM friend_requests WHERE from_id = ?', me)) >= MAX_SENT) return fail(409, 'TOO_MANY');
      await run([db.prepare('INSERT INTO friend_requests (to_id, from_id, at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(to, me, now)], to);
      return json({ ok: true, name: await nameOf(to) });
    }
    case '/friends/accept':
      return (await asked()) ? befriend() : fail(404, 'NO_REQUEST');
    case '/friends/decline':
      await run([db.prepare('DELETE FROM friend_requests WHERE to_id = ? AND from_id = ?').bind(me, to)], me);
      return json({ ok: true });
    case '/friends/remove':
      await run(
        [
          db.prepare('DELETE FROM friends WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)').bind(me, to, to, me),
          db.prepare('DELETE FROM room_invites WHERE (to_id = ? AND from_id = ?) OR (to_id = ? AND from_id = ?)').bind(me, to, to, me),
        ],
        me,
        to,
      );
      return json({ ok: true });
    case '/friends/invite': {
      if (typeof body.room !== 'string') return fail(400, 'BAD_DATA');
      if (!(await areFriends(to, me))) return fail(403, 'NOT_FRIENDS');
      const room = await deps.roomOf(body.room, me);
      if (!room) return fail(403, 'NOT_MEMBER');
      await run(
        [
          db.prepare('DELETE FROM room_invites WHERE at < ?').bind(now - INVITE_TTL),
          db.prepare('INSERT INTO room_invites (to_id, from_id, room, room_name, team, at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (to_id, from_id) DO UPDATE SET room = excluded.room, room_name = excluded.room_name, team = excluded.team, at = excluded.at').bind(to, me, body.room, room.name, room.team ? 1 : 0, now),
        ],
        to,
      );
      return json({ ok: true });
    }
    case '/friends/uninvite':
      await run([db.prepare('DELETE FROM room_invites WHERE to_id = ? AND from_id = ?').bind(me, to)], me);
      return json({ ok: true });
  }
  return fail(404, 'NOT_FOUND');
}

export async function setPresence(db: D1, uid: string, state: PresenceState | null, now: number): Promise<void> {
  await (state ? db.prepare('INSERT INTO presence (user_id, state, at) VALUES (?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET state = excluded.state, at = excluded.at').bind(uid, state, now) : db.prepare('DELETE FROM presence WHERE user_id = ?').bind(uid)).run();
}
let counted = { n: 0, at: 0 };
/** จำนวนคนออนไลน์ (จำไว้ 1 นาที) */
export async function onlineCount(db: D1, now: number): Promise<number> {
  if (Math.abs(now - counted.at) > 60_000) counted = { n: (await db.prepare('SELECT count(*) AS n FROM presence WHERE at > ?').bind(now - PRESENCE_FRESH).first<{ n: number }>())!.n, at: now };
  return counted.n;
}

/**
 * ล็อกอินด้วย Google / Discord (OAuth 2.0 + PKCE) → session ในคุกกี้ HttpOnly
 *
 *  POST /auth/start { provider, back, link? }  → { url } หน้าเว็บพาไปหน้าอนุญาตของผู้ให้บริการ
 *  GET  /auth/callback/<provider>              ผู้ให้บริการส่งกลับมา → ตั้ง session → กลับหน้าเว็บ (#login=ok / #login=<รหัสผิดพลาด>)
 *  POST /auth/logout
 *  POST /auth/dev { id }                       บัญชีทดสอบ (DEV_OPEN เท่านั้น)
 *
 * ขอสิทธิ์น้อยที่สุด (Google: openid · Discord: identify) และเก็บแค่รหัสผู้ใช้ของผู้ให้บริการ ไม่เก็บอีเมล/โทเคนของเขา
 */
import { allowedOrigin, b64url, fail, isDev, json, randomToken, readCookie, readJson, setCookie, sha256, type Env } from './http';

export type Provider = 'google' | 'discord' | 'dev';
export interface SessionUser {
  uid: string;
  createdAt: number;
  providers: Provider[];
}

const DAY = 86_400_000;
export const SESSION_MS = 90 * DAY;
/** เหลืออายุน้อยกว่านี้ = ต่ออายุ (คนที่เล่นอยู่ไม่ถูกเตะออก) */
const RENEW_MS = 60 * DAY;
const FLOW_SEC = 600;
const SESSION = 'bed-session';
const FLOW = 'bed-login';

const OAUTH = {
  google: { authorize: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', scope: 'openid' },
  discord: { authorize: 'https://discord.com/oauth2/authorize', token: 'https://discord.com/api/oauth2/token', scope: 'identify' },
} as const;
type OAuthProvider = keyof typeof OAUTH;
const isOAuth = (p: unknown): p is OAuthProvider => p === 'google' || p === 'discord';

const keysOf = (env: Env, p: OAuthProvider) => (p === 'google' ? { id: env.GOOGLE_CLIENT_ID, secret: env.GOOGLE_CLIENT_SECRET } : { id: env.DISCORD_CLIENT_ID, secret: env.DISCORD_CLIENT_SECRET });
const callbackUrl = (env: Env, p: OAuthProvider) => `${env.PUBLIC_URL}/auth/callback/${p}`;
/** วิธีล็อกอินที่เปิดใช้ (ยังไม่ใส่รหัสของผู้ให้บริการ = ไม่แสดงปุ่ม) */
export const methods = (env: Env): Provider[] => [...(['google', 'discord'] as const).filter((p) => keysOf(env, p).id && keysOf(env, p).secret), ...(isDev(env) ? (['dev'] as const) : [])];

/** สิ่งที่จำไว้ระหว่างไปหน้าอนุญาต (อยู่ในคุกกี้ของเบราว์เซอร์นั้น: คนอื่นเอาลิงก์กลับไปใช้ไม่ได้) */
interface Flow {
  p: OAuthProvider;
  state: string;
  verifier: string;
  back: string;
  link: boolean;
}

export async function currentUser(env: Env, req: Request, now: number): Promise<{ user: SessionUser; renew: string | null } | null> {
  const token = readCookie(env, req, SESSION);
  if (!token) return null;
  const hash = await sha256(token);
  const row = await env.DB.prepare('SELECT s.expires_at, u.id, u.created_at, (SELECT group_concat(provider) FROM identities i WHERE i.user_id = u.id) AS providers FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?')
    .bind(hash, now)
    .first<{ expires_at: number; id: string; created_at: number; providers: string | null }>();
  if (!row) return null;
  let renew: string | null = null;
  if (row.expires_at - now < RENEW_MS) {
    await env.DB.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?').bind(now + SESSION_MS, hash).run();
    renew = setCookie(env, SESSION, token, SESSION_MS / 1000);
  }
  return { user: { uid: row.id, createdAt: row.created_at, providers: (row.providers ?? '').split(',').filter(Boolean).sort() as Provider[] }, renew };
}

async function openSession(env: Env, uid: string, now: number): Promise<string> {
  const token = randomToken();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now),
    env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(await sha256(token), uid, now + SESSION_MS),
  ]);
  return setCookie(env, SESSION, token, SESSION_MS / 1000);
}

const findUser = (env: Env, p: Provider, subject: string) => env.DB.prepare('SELECT user_id FROM identities WHERE provider = ? AND subject = ?').bind(p, subject).first<{ user_id: string }>();

/** บัญชีของผู้ใช้คนนี้ (ครั้งแรก = สร้างใหม่) */
async function userFor(env: Env, p: Provider, subject: string, now: number): Promise<string> {
  const found = await findUser(env, p, subject);
  if (found) return found.user_id;
  const uid = randomToken(15);
  try {
    await env.DB.batch([
      env.DB.prepare('INSERT INTO users (id, created_at) VALUES (?, ?)').bind(uid, now),
      env.DB.prepare('INSERT INTO identities (provider, subject, user_id, created_at) VALUES (?, ?, ?, ?)').bind(p, subject, uid, now),
    ]);
    return uid;
  } catch (e) {
    // ล็อกอินครั้งแรกพร้อมกันสองแท็บ: อีกแท็บสร้างไปแล้ว (batch ย้อนทั้งชุด)
    const again = await findUser(env, p, subject);
    if (again) return again.user_id;
    throw e;
  }
}

/** ผูกวิธีล็อกอินเพิ่มกับบัญชีที่ล็อกอินอยู่ */
async function linkTo(env: Env, uid: string, p: Provider, subject: string, now: number): Promise<string | null> {
  const found = await findUser(env, p, subject);
  if (found) return found.user_id === uid ? null : 'LINKED_ELSEWHERE';
  try {
    await env.DB.prepare('INSERT INTO identities (provider, subject, user_id, created_at) VALUES (?, ?, ?, ?)').bind(p, subject, uid, now).run();
    return null;
  } catch {
    // บัญชีนี้ผูกกับผู้ให้บริการเดียวกันคนละไอดีอยู่แล้ว
    return 'ALREADY_LINKED';
  }
}

/** แลกรหัสที่ผู้ให้บริการส่งมาเป็นรหัสผู้ใช้ */
async function subjectOf(env: Env, p: OAuthProvider, code: string, verifier: string, http: typeof fetch, now: number): Promise<string | null> {
  const k = keysOf(env, p);
  const res = await http(OAUTH[p].token, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: callbackUrl(env, p), client_id: k.id!, client_secret: k.secret!, code_verifier: verifier }).toString(),
  });
  if (!res.ok) return null;
  const tok = (await res.json()) as { id_token?: string; access_token?: string };
  if (p === 'google') {
    // id_token มาจาก Google โดยตรงผ่าน https ในคำขอนี้เอง = ไม่ต้องตรวจลายเซ็นซ้ำ (OpenID Connect Core 3.1.3.7 ข้อ 6)
    const body = tok.id_token?.split('.')[1];
    if (!body) return null;
    const c = JSON.parse(atob(body.replace(/-/g, '+').replace(/_/g, '/'))) as { iss?: string; aud?: string; sub?: string; exp?: number };
    const ok = (c.iss === 'https://accounts.google.com' || c.iss === 'accounts.google.com') && c.aud === k.id && typeof c.exp === 'number' && c.exp * 1000 > now;
    return ok && c.sub ? String(c.sub) : null;
  }
  if (!tok.access_token) return null;
  const me = await http('https://discord.com/api/users/@me', { headers: { authorization: `Bearer ${tok.access_token}` } });
  if (!me.ok) return null;
  const id = ((await me.json()) as { id?: string }).id;
  return id ? String(id) : null;
}

/** หน้าเว็บที่จะพากลับ: ต้องอยู่ในเว็บของเราเท่านั้น */
function backUrl(origin: string, back: unknown): string {
  try {
    const u = new URL(typeof back === 'string' ? back.slice(0, 500) : '/', origin);
    if (u.origin === origin) return `${origin}${u.pathname}${u.search}`;
  } catch {
    // ลิงก์เพี้ยน = กลับหน้าแรก
  }
  return `${origin}/`;
}

/** คำขอที่เปลี่ยนข้อมูลต้องมาจากหน้าเว็บของเรา (ตรวจ Origin แล้วใน worker) */
export async function handleAuth(env: Env, req: Request, path: string, now: number, http: typeof fetch): Promise<Response> {
  if (req.method === 'POST' && path === '/auth/start') {
    const body = await readJson(req, 2000);
    const p = body?.provider;
    if (!isOAuth(p) || !methods(env).includes(p)) return fail(400, 'BAD_PROVIDER');
    if (body!.link && !(await currentUser(env, req, now))) return fail(401, 'SIGNED_OUT');
    const flow: Flow = { p, state: randomToken(), verifier: randomToken(), back: backUrl(req.headers.get('origin')!, body!.back), link: !!body!.link };
    const q = new URLSearchParams({
      client_id: keysOf(env, p).id!,
      redirect_uri: callbackUrl(env, p),
      response_type: 'code',
      scope: OAUTH[p].scope,
      state: flow.state,
      code_challenge: await sha256(flow.verifier),
      code_challenge_method: 'S256',
      ...(p === 'google' ? { prompt: 'select_account' } : {}),
    });
    return json({ url: `${OAUTH[p].authorize}?${q}` }, 200, { 'set-cookie': setCookie(env, FLOW, b64url(new TextEncoder().encode(JSON.stringify(flow))), FLOW_SEC) });
  }

  const cb = /^\/auth\/callback\/(google|discord)$/.exec(path);
  if (req.method === 'GET' && cb) {
    const p = cb[1] as OAuthProvider;
    const q = new URL(req.url).searchParams;
    let flow: Flow | null = null;
    try {
      const raw = readCookie(env, req, FLOW) ?? '';
      flow = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(raw.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))) as Flow;
    } catch {
      // ไม่มี/หมดอายุ
    }
    const home = env.APP_ORIGINS.split(',')[0]!.trim();
    const done = (result: string, cookie?: string): Response => {
      const back = flow && allowedOrigin(env, new URL(flow.back).origin) ? flow.back : `${home}/`;
      const res = new Response(null, { status: 302, headers: { location: `${back}#login=${result}`, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
      res.headers.append('set-cookie', setCookie(env, FLOW, '', 0));
      if (cookie) res.headers.append('set-cookie', cookie);
      return res;
    };
    if (!flow || flow.p !== p || !flow.state || flow.state !== q.get('state')) return done('EXPIRED');
    const code = q.get('code');
    if (!code) return done(q.get('error') === 'access_denied' ? 'CANCELLED' : 'FAILED');
    const subject = await subjectOf(env, p, code, flow.verifier, http, now).catch(() => null);
    if (!subject) return done('FAILED');
    if (flow.link) {
      const me = await currentUser(env, req, now);
      if (!me) return done('EXPIRED');
      return done((await linkTo(env, me.user.uid, p, subject, now)) ?? 'linked');
    }
    return done('ok', await openSession(env, await userFor(env, p, subject, now), now));
  }

  if (req.method === 'POST' && path === '/auth/logout') {
    const token = readCookie(env, req, SESSION);
    if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
    return json({ ok: true }, 200, { 'set-cookie': setCookie(env, SESSION, '', 0) });
  }

  if (req.method === 'POST' && path === '/auth/dev' && isDev(env)) {
    const id = (await readJson(req, 200))?.id;
    if (typeof id !== 'string' || !/^[a-z0-9-]{1,30}$/i.test(id)) return fail(400, 'BAD_ID');
    return json({ ok: true }, 200, { 'set-cookie': await openSession(env, await userFor(env, 'dev', id, now), now) });
  }
  return fail(404, 'NOT_FOUND');
}

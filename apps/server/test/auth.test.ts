import { beforeEach, describe, expect, it } from 'vitest';
import { handle, type Env } from '../src/worker';
import { SESSION_MS } from '../src/auth';
import type { D1, D1Statement } from '../src/http';
import type { CloudData } from '../../web/src/account/cloud';
import schema from '../migrations/0001_accounts.sql?raw';

interface Sqlite {
  exec(sql: string): void;
  prepare(sql: string): { get(...v: unknown[]): unknown; all(...v: unknown[]): unknown[]; run(...v: unknown[]): { changes: number } };
}
declare const process: { getBuiltinModule(n: 'node:sqlite'): { DatabaseSync: new (path: string) => Sqlite } };

/** D1 จำลองบน SQLite จริงของ node (SQL และข้อจำกัดของตารางทำงานเหมือนจริง) */
function fakeD1(): D1 & { raw: Sqlite } {
  const raw = new (process.getBuiltinModule('node:sqlite').DatabaseSync)(':memory:');
  raw.exec(schema);
  const stmt = (sql: string, args: unknown[] = []): D1Statement => ({
    bind: (...v) => stmt(sql, v),
    first: async <T>() => (raw.prepare(sql).get(...args) as T | undefined) ?? null,
    all: async <T>() => ({ results: raw.prepare(sql).all(...args) as T[] }),
    run: async () => ({ meta: { changes: Number(raw.prepare(sql).run(...args).changes) } }),
  });
  return {
    raw,
    prepare: (sql) => stmt(sql),
    async batch(list) {
      raw.exec('BEGIN');
      try {
        for (const s of list) await s.run();
        raw.exec('COMMIT');
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      }
    },
  };
}

const APP = 'https://app.test';
const API = 'https://api.test';
const T0 = 1_800_000_000_000;
let env: Env & { DB: ReturnType<typeof fakeD1> };
let forwarded: Request | null;
beforeEach(() => {
  forwarded = null;
  env = {
    DB: fakeD1(),
    PUBLIC_URL: API,
    APP_ORIGINS: APP,
    GOOGLE_CLIENT_ID: 'gid',
    GOOGLE_CLIENT_SECRET: 'gsecret',
    DISCORD_CLIENT_ID: 'did',
    DISCORD_CLIENT_SECRET: 'dsecret',
    GAME_ROOM: { idFromName: (n) => n, get: () => ({ fetch: async (r) => ((forwarded = r), new Response('room')) }) },
    DUEL_ROOM: { idFromName: (n) => n, get: () => ({ fetch: async () => new Response('duel') }) },
  };
});

/** ผู้ให้บริการจำลอง: code = รหัสผู้ใช้ */
const provider =
  (over: Record<string, unknown> = {}): typeof fetch =>
  async (input, o) => {
    const url = String(input);
    if (url.includes('/users/@me')) return Response.json({ id: String((o!.headers as Record<string, string>).authorization).slice(7) });
    const f = new URLSearchParams(String(o!.body));
    expect(f.get('code_verifier')).toBeTruthy();
    if (f.get('code') === 'bad') return new Response('no', { status: 400 });
    if (url.includes('google')) return Response.json({ id_token: `h.${btoa(JSON.stringify({ iss: 'https://accounts.google.com', aud: 'gid', sub: f.get('code'), exp: T0 / 1000 + 60, ...over }))}.s` });
    return Response.json({ access_token: f.get('code') });
  };

/** เบราว์เซอร์จำลอง: เก็บคุกกี้เอง */
class Browser {
  jar = new Map<string, string>();
  now = T0;
  async go(method: string, url: string, body?: unknown, o: { origin?: string | null; http?: typeof fetch } = {}): Promise<Response> {
    const headers = new Headers();
    const origin = o.origin === undefined ? (method === 'GET' ? null : APP) : o.origin;
    if (origin) headers.set('origin', origin);
    if (this.jar.size) headers.set('cookie', [...this.jar].map(([k, v]) => `${k}=${v}`).join('; '));
    const res = await handle(new Request(url.startsWith('http') ? url : API + url, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), env, o.http ?? provider(), this.now);
    for (const c of res.headers.getSetCookie()) {
      expect(c).toMatch(/^__Host-.*Path=\/; HttpOnly; SameSite=Lax; Max-Age=\d+; Secure$/);
      const [k, v] = c.split(';')[0]!.split(/=(.*)/) as [string, string];
      if (v) this.jar.set(k, v);
      else this.jar.delete(k);
    }
    return res;
  }
  async login(p: 'google' | 'discord', who: string, o: { link?: boolean; back?: string; http?: typeof fetch } = {}): Promise<string> {
    const start = await this.go('POST', '/auth/start', { provider: p, back: o.back ?? '/?x=1', link: o.link });
    const { url } = (await start.json()) as { url: string };
    const q = new URL(url).searchParams;
    expect(q.get('redirect_uri')).toBe(`${API}/auth/callback/${p}`);
    const res = await this.go('GET', `/auth/callback/${p}?code=${who}&state=${q.get('state')}`, undefined, { http: o.http });
    expect(res.status).toBe(302);
    return res.headers.get('location')!;
  }
  me = async () => ((await (await this.go('GET', '/me')).json()) as { user: { uid: string; providers: string[] } | null }).user;
}

describe('ล็อกอิน', () => {
  it('Google / Discord: ครั้งแรกสร้างบัญชี ครั้งต่อไปได้บัญชีเดิม · คนละเจ้า = คนละบัญชี', async () => {
    const a = new Browser();
    expect(await a.me()).toBeNull();
    expect(await a.login('google', '111')).toBe(`${APP}/?x=1#login=ok`);
    const me = await a.me();
    expect(me!.providers).toEqual(['google']);
    const b = new Browser();
    await b.login('google', '111');
    expect((await b.me())!.uid).toBe(me!.uid);
    const c = new Browser();
    await c.login('discord', '111');
    expect((await c.me())!.uid).not.toBe(me!.uid);
  });

  it('ผูก Discord เพิ่มกับบัญชีเดิม · ผูกของคนอื่น / ผูกซ้ำคนละไอดี = ไม่ได้', async () => {
    const a = new Browser();
    await a.login('google', '1');
    const uid = (await a.me())!.uid;
    expect(await a.login('discord', '2', { link: true })).toContain('#login=linked');
    expect(await a.me()).toMatchObject({ uid, providers: ['discord', 'google'] });
    const b = new Browser();
    await b.login('discord', '2');
    expect((await b.me())!.uid).toBe(uid);
    const c = new Browser();
    await c.login('google', '9');
    expect(await c.login('discord', '2', { link: true })).toContain('#login=LINKED_ELSEWHERE');
    expect(await a.login('discord', '3', { link: true })).toContain('#login=ALREADY_LINKED');
    expect((await new Browser().go('POST', '/auth/start', { provider: 'google', link: true })).status).toBe(401);
  });

  it('ลิงก์กลับของคนอื่น / state ไม่ตรง / ใช้ซ้ำ / กดยกเลิก / รหัสเสีย = ไม่ได้ล็อกอิน', async () => {
    const evil = new Browser();
    const url = ((await (await evil.go('POST', '/auth/start', { provider: 'google' })).json()) as { url: string }).url;
    const state = new URL(url).searchParams.get('state');
    const victim = new Browser();
    expect((await victim.go('GET', `/auth/callback/google?code=1&state=${state}`)).headers.get('location')).toBe(`${APP}/#login=EXPIRED`);
    expect((await evil.go('GET', `/auth/callback/google?code=1&state=x`)).headers.get('location')).toContain('EXPIRED');
    // คุกกี้ถูกล้างหลังใช้ครั้งเดียว
    expect((await evil.go('GET', `/auth/callback/google?code=1&state=${state}`)).headers.get('location')).toContain('EXPIRED');
    expect(await evil.login('google', 'bad')).toContain('#login=FAILED');
    const s2 = new URL(((await (await evil.go('POST', '/auth/start', { provider: 'discord' })).json()) as { url: string }).url).searchParams.get('state');
    expect((await evil.go('GET', `/auth/callback/discord?error=access_denied&state=${s2}`)).headers.get('location')).toContain('#login=CANCELLED');
    expect(await evil.me()).toBeNull();
    expect(await victim.me()).toBeNull();
  });

  it('id_token ของแอปอื่น / หมดอายุ / ผู้ออกไม่ใช่ Google = ไม่รับ', async () => {
    for (const over of [{ aud: 'other' }, { exp: T0 / 1000 - 1 }, { iss: 'https://evil.test' }]) expect(await new Browser().login('google', '1', { http: provider(over) })).toContain('#login=FAILED');
  });

  it('พากลับได้เฉพาะเว็บของเรา', async () => {
    for (const back of ['https://evil.test/x', '//evil.test', 'javascript:alert(1)', '\\\\evil.test']) expect(new URL(await new Browser().login('google', '1', { back })).origin).toBe(APP);
  });

  it('เว็บอื่นสั่งแทนผู้เล่นไม่ได้ (Origin) รวมถึงต่อ WebSocket', async () => {
    const a = new Browser();
    await a.login('google', '1');
    for (const origin of ['https://evil.test', null]) {
      expect((await a.go('POST', '/auth/logout', {}, { origin })).status).toBe(403);
      expect((await a.go('PUT', '/me/rev', { updated: 1 }, { origin })).status).toBe(403);
    }
    expect(await a.me()).toBeTruthy();
    const ws = (origin: string) => handle(new Request(`${API}/rooms/ABCD/ws?uid=someone`, { headers: { origin, upgrade: 'websocket', 'x-uid': 'someone', cookie: [...a.jar].map(([k, v]) => `${k}=${v}`).join(';') } }), env, provider(), T0);
    expect((await ws('https://evil.test')).status).toBe(403);
    await ws(APP);
    // uid มาจาก session เสมอ (ค่าที่ส่งมาเองถูกทับ) และไม่ส่งคุกกี้ต่อให้ห้อง
    expect(forwarded!.headers.get('x-uid')).toBe((await a.me())!.uid);
    expect(forwarded!.headers.get('cookie')).toBeNull();
  });

  it('session: ออกจากระบบ = ใช้ไม่ได้อีก · หมดอายุ · ต่ออายุเมื่อยังเล่นอยู่ · ฐานข้อมูลไม่มีรหัสจริง', async () => {
    const a = new Browser();
    await a.login('google', '1');
    const token = a.jar.get('__Host-bed-session')!;
    expect(JSON.stringify(env.DB.raw.prepare('SELECT * FROM sessions').all())).not.toContain(token);
    a.now = T0 + 40 * 86_400_000;
    await a.me();
    a.now = T0 + SESSION_MS + 1000;
    expect(await a.me()).toBeTruthy();
    a.now += SESSION_MS + 1000;
    expect(await a.me()).toBeNull();

    const b = new Browser();
    await b.login('google', '1');
    const old = new Map(b.jar);
    await b.go('POST', '/auth/logout', {});
    b.jar = old;
    expect(await b.me()).toBeNull();
  });

  it('บัญชีทดสอบและการสร้างห้องเองปิดอยู่บนเว็บจริง', async () => {
    expect((await new Browser().go('POST', '/auth/dev', { id: 'x' })).status).toBe(404);
    expect((await new Browser().go('POST', '/rooms', { code: 'ABCD' })).status).toBe(403);
    delete env.GOOGLE_CLIENT_SECRET;
    expect(((await (await new Browser().go('GET', '/me')).json()) as { methods: string[] }).methods).toEqual(['discord']);
  });
});

describe('ข้อมูลบัญชี', () => {
  it('บันทึกแล้วอ่านกลับได้ · บัญชีอื่นไม่เห็น · ไม่ล็อกอิน = ไม่ได้', async () => {
    const a = new Browser();
    await a.login('google', '1');
    const data = async (b: Browser) => (await (await b.go('GET', '/me/data')).json()) as CloudData;
    expect(await data(a)).toEqual({ profile: null, decks: {}, settings: null, rev: 0 });
    await a.go('PUT', '/me/profile', { name: 'นักดวล', avatar: 'BS31-X01', updated: 5 });
    await a.go('PUT', '/me/decks/d1', { code: 'c:abc', updated: 6 });
    await a.go('PUT', '/me/decks/d2', { code: 'c:def', updated: 7 });
    await a.go('PUT', '/me/decks/d2', { deleted: true, updated: 8 });
    await a.go('PUT', '/me/settings', { values: { 'bs-sfx': '{"on":true}' }, updated: 9 });
    await a.go('PUT', '/me/rev', { updated: 10 });
    expect(await data(a)).toEqual({
      profile: { name: 'นักดวล', avatar: 'BS31-X01', updated: 5 },
      decks: { d1: { code: 'c:abc', updated: 6 }, d2: { deleted: true, updated: 8 } },
      settings: { values: { 'bs-sfx': '{"on":true}' }, updated: 9 },
      rev: 10,
    });
    const b = new Browser();
    await b.login('google', '2');
    expect((await data(b)).decks).toEqual({});
    expect((await new Browser().go('GET', '/me/data')).status).toBe(401);
  });

  it('ข้อมูลเพี้ยน / ใหญ่เกิน / เด็คเกินจำนวน = ไม่รับ · เวลาในอนาคตไกล ๆ ถูกตัด', async () => {
    const a = new Browser();
    await a.login('google', '1');
    const put = async (p: string, b: unknown) => (await a.go('PUT', p, b)).status;
    expect(await put('/me/profile', { name: 'x'.repeat(17), avatar: '', updated: 1 })).toBe(400);
    expect(await put('/me/profile', { name: 'a', avatar: '<img>', updated: 1 })).toBe(400);
    expect(await put('/me/profile', { name: 'a', avatar: '' })).toBe(400);
    expect(await put('/me/decks/d', { code: 'zzz', updated: 1 })).toBe(400);
    expect(await put('/me/decks/a%2Fb', { code: 'c:a', updated: 1 })).toBe(404);
    expect(await put('/me/settings', { values: { 'bs-x': 5 }, updated: 1 })).toBe(400);
    expect(await put('/me/settings', { values: { 'bs-x': 'y'.repeat(200_000) }, updated: 1 })).toBe(400);
    for (let i = 0; i < 300; i++) env.DB.raw.prepare('INSERT INTO decks VALUES ((SELECT id FROM users), ?, ?, 1)').run(`n${i}`, 'c:x');
    expect(await put('/me/decks/new', { code: 'c:a', updated: 1 })).toBe(409);
    expect(await put('/me/decks/n5', { code: 'c:a', updated: 9e15 })).toBe(200);
    const d = (await (await a.go('GET', '/me/data')).json()) as CloudData;
    expect(d.decks.n5!.updated).toBe(T0 + 86_400_000);
  });
});

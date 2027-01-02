import { beforeEach, describe, expect, it } from 'vitest';
import type { SiteStats } from '../../web/src/announce/stats';
import { dayOf } from '../../web/src/packs/missions';
import reset from '../beta-reset.sql?raw';
import type { Env } from '../src/http';
import { handleMail } from '../src/mail';
import { handlePacks, loadWallet } from '../src/packs';
import { markActive, saveGame, type GameLog } from '../src/stats';
import { handle } from '../src/worker';
import { fakeD1 } from './d1';

const KEY = 'test-admin-key-long-enough-0123';
const DAY = 86_400_000;
const NOW = Date.UTC(2027, 0, 15, 5);
let db: ReturnType<typeof fakeD1>;
let n = 0;
const env = (more: object = {}) => ({ DB: db, PUBLIC_URL: 'https://api.test', APP_ORIGINS: 'https://web.test', ANNOUNCE_ADMIN_KEY: KEY, ...more }) as unknown as Parameters<typeof handle>[1];
const get = async (q = '', key = KEY) => {
  const r = await handle(new Request(`https://api.test/api/stats${q}`, { headers: { origin: 'https://web.test', 'x-admin-key': key } }), env(), fetch, NOW);
  return { status: r.status, body: (await r.json()) as SiteStats & Record<string, Record<string, unknown>> };
};
const pack = (what: string, body: object, uid = 'a', now = NOW) => handlePacks(db, new Request('https://x', { method: 'POST', body: JSON.stringify({ req: `request-${++n}`, ...body }) }), `/packs/${what}`, uid, now);
const game = (g: Partial<GameLog>, now = NOW) => saveGame(db, { game: `g${++n}/1`, kind: 'casual', players: ['a', 'b'], win: 'p1', first: 'p1', turn: 8, secs: 600, reason: 'lifeZero', engine: 1, decks: [['BS01-X01', 'BS01-X01'], ['BS01-C001']], ...g }, now);

beforeEach(() => {
  db = fakeD1();
  // a สมัครเมื่อ 8 วันก่อน · b วันนี้
  for (const [u, at] of [['a', NOW - 8 * DAY], ['b', NOW]] as const) db.raw.prepare('INSERT INTO users (id, created_at, name) VALUES (?, ?, ?)').run(u, at, u);
});

describe('สถิติ', () => {
  it('ต้องมีรหัสแอดมิน · ช่วงวันผิด = ไม่รับ', async () => {
    expect((await get('', 'wrong')).status).toBe(401);
    for (const q of ['?from=5&to=1', '?from=x', '?from=0']) expect((await get(q)).status, q).toBe(400);
  });

  it('ยังไม่มีข้อมูล = ไม่พัง', async () => {
    db.raw.exec('DELETE FROM users');
    const { status, body } = await get();
    expect(status).toBe(200);
    expect(body.days).toHaveLength(15);
    expect(body).toMatchObject({ users: 0, modes: [], coins: [], packs: [], crafted: [] });
  });

  it('รายวัน / กลับมาเล่น / โหมด', async () => {
    await markActive(db, 'a', NOW - 7 * DAY).run();
    await game({});
    await game({ first: 'p2', turn: 10, secs: 1200 });
    await game({ turn: 1, reason: 'concede' });
    await game({ win: null, first: null, turn: 0, secs: null, reason: 'void' });
    await game({ kind: 'ranked', decks: undefined });
    await pack('bot', { won: true, turn: 8 });
    const { body } = await get();
    const today = body.days.at(-1)!;
    expect(today).toEqual({ day: dayOf(NOW), signups: 1, active: 2, casual: 4, ranked: 1, duel: 0, bot: 1 });
    // b เพิ่งสมัครวันนี้ = ยังไม่นับ
    expect(body.back).toEqual([{ after: 1, n: 1, of: 1 }, { after: 3, n: 0, of: 1 }, { after: 7, n: 0, of: 1 }]);
    expect(body.modes[0]).toEqual({ kind: 'casual', games: 4, quit: 1, none: 1, turns: 9, secs: 900, first: 1, decided: 2 });
    expect(body.reasons).toContainEqual({ kind: 'casual', reason: 'void', n: 1 });
  });

  it('จดเกมเดิมซ้ำ = แถวเดียว', async () => {
    await game({ game: 'same/1' });
    await game({ game: 'same/1', win: 'p2' });
    expect((await get()).body.modes).toEqual([expect.objectContaining({ games: 1, first: 1 })]);
  });

  it('Coin / ซอง / การ์ดที่สร้าง', async () => {
    await loadWallet(db, 'a', NOW);
    db.raw.exec(`UPDATE wallets SET coins = 5000, tickets = 0, dust = '{"C":900,"U":0,"R":0,"M":0,"X":0,"XX":0}'`);
    expect((await pack('open', { set: 'BS31', n: 3 })).status).toBe(200);
    const have = (await loadWallet(db, 'a', NOW)).cards;
    const cardNo = ['BS01-C001', 'BS02-C001', 'BS31-C003', 'BS31-C001', 'BS31-C002'].find((c) => !have[c]) ?? '';
    const made = (await pack('craft', { cards: [{ cardNo, n: 2 }] })).status;
    await pack('login', {});
    const { body } = await get();
    expect(body.packs).toEqual([{ set: 'BS31', packs: 3, users: 1 }]);
    expect(body.coins.find((c) => c.src === 'open')).toEqual({ src: 'open', got: 0, spent: 300, n: 1, users: 1 });
    if (made === 200) expect(body.crafted).toEqual([{ cardNo, n: 2 }]);
  });

  it('ไฟล์เด็คอ่านด้วย npm run meta ได้ และไม่มีรหัสผู้เล่น', async () => {
    await game({});
    await game({ kind: 'duel' });
    await game({ win: null });
    db.raw.prepare('INSERT INTO ranked_games VALUES (?, 1, ?, ?, ?, ?, 9, ?, 2, 1, ?, ?, ?, ?)').run('r1', 'a', 'b', 'p2', 'p1', 'lifeZero', 'BS01-X01:3', 'BS01-C001:3', '{}', NOW);
    const { body } = await get('?decks=1');
    expect(Object.keys(body).sort()).toEqual(['S001', 'casual']);
    expect(JSON.stringify(body)).not.toContain('players');
    // รูปแบบที่ readExport (scripts/meta-report.ts) รับ · เทสต์อีกฝั่งอยู่ใน scripts/meta-report.test.ts
    expect(Object.values(body.casual!)).toEqual([{ a: 'BS01-X01:2', b: 'BS01-C001:1', win: 'p1', first: 'p1', turn: 8, reason: 'lifeZero', major: 0, engine: 1, at: NOW }]);
    expect(Object.keys(body.S001!)).toEqual(['r1']);
  });
});

describe('กันคำขอถล่ม', () => {
  it('เกินจำนวน = 429 · แยกตาม IP', async () => {
    const LIMIT = { limit: async ({ key }: { key: string }) => ({ success: key !== '1.1.1.1' }) } satisfies Env['LIMIT'];
    const ask = (ip: string) => handle(new Request('https://api.test/me', { headers: { 'cf-connecting-ip': ip } }), env({ LIMIT }), fetch, NOW);
    expect((await ask('1.1.1.1')).status).toBe(429);
    expect((await ask('2.2.2.2')).status).toBe(200);
  });
});

describe('ล้างข้อมูลหลังเบต้า (beta-reset.sql)', () => {
  it('กระเป๋า แรงก์ จดหมาย หาย · บัญชี เด็ค สถิติยังอยู่ · เริ่มใหม่ได้ของต้อนรับและรับจดหมายเก่าไม่ได้', async () => {
    const fresh = await loadWallet(db, 'b', NOW);
    await loadWallet(db, 'a', NOW);
    db.raw.exec("UPDATE wallets SET coins = 99999 WHERE user_id = 'a'");
    await pack('open', { set: 'BS31', n: 10 });
    await game({});
    db.raw.exec(`INSERT INTO ranks VALUES (1, 'a', 500, 5, 1, 2, 500, ${NOW}); INSERT INTO decks VALUES ('a', 'd1', 'c:x', ${NOW}); INSERT INTO mails (req, title, body, reward, at, start_at, end_at) VALUES ('r', '{"th":"x"}', '{"th":"x"}', '{"coins":50000}', ${NOW}, ${NOW}, ${NOW + DAY})`);
    db.raw.exec(reset);
    const count = (t: string) => (db.raw.prepare(`SELECT count(*) AS n FROM ${t}`).get() as { n: number }).n;
    expect(['wallets', 'wallet_log', 'ranks', 'mails', 'users', 'decks', 'games', 'beta_wallet_log'].map(count)).toEqual([0, 0, 0, 0, 2, 1, 1, 1]);
    const w = await loadWallet(db, 'a', NOW);
    expect([w.coins, w.tickets, w.cards]).toEqual([fresh.coins, fresh.tickets, fresh.cards]);
    expect(((await (await handleMail(db, new Request('https://x/mail'), '/mail', 'a', NOW)).json()) as { mails: unknown[] }).mails).toEqual([]);
    expect((await pack('open', { set: 'BS31', n: 1 })).status).toBe(200);
  });
});

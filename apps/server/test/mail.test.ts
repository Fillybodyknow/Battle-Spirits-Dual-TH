import { beforeEach, describe, expect, it } from 'vitest';
import { playerId } from '../../web/src/account/playerId';
import type { Mail } from '../../web/src/packs/mail';
import type { Env } from '../src/http';
import { handleMail } from '../src/mail';
import { loadWallet } from '../src/packs';
import { handle } from '../src/worker';
import { fakeD1 } from './d1';

const KEY = 'test-admin-key-long-enough-0123';
const NOW = Date.UTC(2027, 0, 5, 5);
const DAY = 86_400_000;
let db: ReturnType<typeof fakeD1>;
let n = 0;
const req = () => `request-${++n}`;
beforeEach(() => {
  db = fakeD1();
  for (const u of ['a', 'b']) db.raw.prepare('INSERT INTO users (id, created_at, name, player_id) VALUES (?, ?, ?, ?)').run(u, NOW, `ผู้เล่น ${u}`, playerId(u));
});
const admin = async (method: string, body?: object, key = KEY, q = '') => {
  const env = { DB: db, PUBLIC_URL: 'https://api.test', APP_ORIGINS: 'https://web.test', ANNOUNCE_ADMIN_KEY: KEY } as unknown as Env;
  const r = await handle(new Request(`https://api.test/api/mail${q}`, { method, headers: { origin: 'https://web.test', 'x-admin-key': key }, ...(body ? { body: JSON.stringify(body) } : {}) }), env as Parameters<typeof handle>[1], fetch, NOW);
  return { status: r.status, ...((await r.json()) as { error?: string; to?: string[]; mails?: (Mail & { to: string | null })[] }) };
};
const MAIL = { title: { th: 'ของขวัญ' }, body: { th: 'ขอบคุณ' }, end: NOW + 30 * DAY, to: [] as string[] };
const send = (more: object = {}) => admin('POST', { ...MAIL, req: req(), ...more });
const box = async (uid = 'a', now = NOW) => ((await (await handleMail(db, new Request('https://x/mail'), '/mail', uid, now)).json()) as { mails: Mail[] }).mails;
const act = async (what: string, ids: unknown, uid = 'a', r = req(), now = NOW) => {
  const res = await handleMail(db, new Request('https://x', { method: 'POST', body: JSON.stringify({ req: r, ids }) }), `/mail/${what}`, uid, now);
  return { status: res.status, ...((await res.json()) as { done: number[]; mails: Mail[]; wallet: { coins: number } }) };
};

describe('ช่องจดหมาย', () => {
  it('ต้องมีรหัสแอดมิน · ข้อมูลผิดไม่ถูกส่ง', async () => {
    for (const m of ['GET', 'POST', 'DELETE']) expect((await admin(m, m === 'POST' ? MAIL : undefined, 'wrong')).status).toBe(401);
    for (const bad of [{ title: { th: '' } }, { end: undefined }, { end: NOW - 1 }, { end: NOW + 181 * DAY }, { to: ['123'] }, { reward: { coins: -5 } }, { reward: { coins: 1.5 } }, { reward: { coins: 1e9 } }, { reward: { dust: { X: -1 } } }, { reward: { cards: [{ cardNo: 'NO-X99', n: 1 }] } }, { reward: { cards: [{ cardNo: 'SD31-X01', n: 4 }] } }, { req: 'x' }]) expect((await send(bad)).status, JSON.stringify(bad)).toBe(400);
    expect((await send({ to: ['000-000-001'] })).status).toBe(404);
    expect(await box()).toEqual([]);
  });

  it('ตรวจก่อนส่ง = บอกชื่อผู้รับ ยังไม่ส่ง · กดส่งซ้ำ = ฉบับเดียว', async () => {
    expect((await send({ check: true, to: [playerId('b')] })).to).toEqual([`ผู้เล่น b · ${playerId('b')}`]);
    expect(await box('b')).toEqual([]);
    const r = req();
    await send({ req: r });
    await send({ req: r });
    expect(await box()).toHaveLength(1);
  });

  it('ส่งถึงคนเดียว คนอื่นไม่เห็นและรับไม่ได้ · ยังไม่ถึงเวลา / หมดอายุ = ไม่เห็น', async () => {
    await send({ to: [playerId('b')], reward: { coins: 50 } });
    await send({ start: NOW + DAY });
    expect(await box('a')).toEqual([]);
    const [m] = await box('b');
    expect((await act('claim', [m!.id], 'a')).done).toEqual([]);
    expect(await box('a', NOW + DAY)).toHaveLength(1);
    expect(await box('b', NOW + 31 * DAY)).toEqual([]);
    expect((await act('claim', [m!.id], 'b', req(), NOW + 31 * DAY)).done).toEqual([]);
  });

  it('รับของครบทุกชนิดครั้งเดียว แม้ส่งคำขอซ้ำหรือคำขอใหม่', async () => {
    await send({ reward: { coins: 50, tickets: 2, dust: { X: 30 }, cards: [{ cardNo: 'SD31-X01', n: 2, foil: 'rainbow' }] } });
    await send({ reward: { coins: 7 } });
    const was = await loadWallet(db, 'a', NOW);
    const ids = (await box()).map((m) => m.id);
    const r = req();
    const got = await act('claim', ids, 'a', r);
    expect(got.done).toHaveLength(2);
    expect(got.mails.every((m) => m.state === 2)).toBe(true);
    await act('claim', ids, 'a', r);
    expect((await act('claim', ids)).done).toEqual([]);
    const w = await loadWallet(db, 'a', NOW);
    expect([w.coins - was.coins, w.tickets - was.tickets, w.dust.X - was.dust.X]).toEqual([57, 2, 30]);
    const c0 = was.cards['SD31-X01'] ?? [0, 0, 0];
    expect(w.cards['SD31-X01']).toEqual([c0[0] + 2, c0[1], c0[2] + 2]);
  });

  it('สองเครื่องกดรับพร้อมกัน = ได้ครั้งเดียว', async () => {
    await send({ reward: { coins: 50 } });
    const before = (await loadWallet(db, 'a', NOW)).coins;
    const [m] = await box();
    await Promise.all([act('claim', [m!.id]), act('claim', [m!.id]), act('claim', [m!.id])]);
    expect((await loadWallet(db, 'a', NOW)).coins - before).toBe(50);
  });

  it('ลบได้เมื่ออ่านแล้วและไม่มีของค้าง · ลบแล้วรับของอีกไม่ได้', async () => {
    await send();
    await send({ reward: { coins: 5 } });
    const [gift, text] = (await box()).map((m) => m.id);
    expect((await act('delete', [gift, text])).done).toEqual([]);
    await act('read', [gift, text]);
    expect((await box()).map((m) => m.state)).toEqual([1, 1]);
    expect((await act('delete', [gift, text])).done).toEqual([text]);
    await act('claim', [gift]);
    await act('delete', [gift]);
    expect(await box()).toEqual([]);
    expect((await act('claim', [gift])).done).toEqual([]);
    // คนอื่นยังเห็นตามปกติ
    expect(await box('b')).toHaveLength(2);
    for (const bad of [[], 'x', Array(101).fill(1)]) expect((await act('read', bad)).status).toBe(400);
  });

  it('แอดมินเห็นรายการที่ส่งและลบได้', async () => {
    await send({ to: [playerId('b')] });
    const list = (await admin('GET')).mails!;
    expect(list.map((m) => m.to)).toEqual([`ผู้เล่น b · ${playerId('b')}`]);
    await admin('DELETE', undefined, KEY, `?id=${list[0]!.id}`);
    expect(await box('b')).toEqual([]);
  });
});

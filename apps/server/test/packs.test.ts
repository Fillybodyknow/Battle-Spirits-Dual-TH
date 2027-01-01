import { encodeDeck, HIDDEN_SETS, loadAllCards, type DeckEntry } from '@bs/cards';
import { beforeEach, describe, expect, it } from 'vitest';
import { addCard, BACK, CRAFT, dropCard, dustKey, extras, LEVELS, MAX_COPIES, missing, noDust, PACK_PRICE, realFoils, STRUCTURE_PRICE, UPGRADE, WELCOME, type Collection, type Dust, type Finish, type Wallet } from '../../web/src/packs/economy';
import { DAILY_COINS, dayOf, LOGIN, missionOf, thisWeek, today, WEEKLY_COINS, weekOf } from '../../web/src/packs/missions';
import { STRUCTURE_DECKS } from '../../web/src/packs/structureDecks';
import { fakeD1 } from './d1';
import { handlePacks, loadWallet, ownedDeck, ownedFoils, payGame, type OpenedCard } from '../src/packs';

const NOW = Date.UTC(2027, 1, 1, 5);
let db = fakeD1();
let seq = 0;
const rng = (seed: number) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
type Reply = { status: number; error?: string; wallet: Wallet; cards: Collection; packs: OpenedCard[][]; coins: number; dust: Dust; made: { cardNo: string; finish: Finish }[]; to: string; got: number };
async function post(what: string, body: object = {}, uid = 'a', now = NOW): Promise<Reply> {
  const r = await handlePacks(db, new Request(`https://x/packs/${what}`, { method: 'POST', body: JSON.stringify({ req: `request-${++seq}`, ...body }) }), `/packs/${what}`, uid, now, rng(7));
  return { status: r.status, ...((await r.json()) as object) } as Reply;
}
const count = (c: Collection) => Object.values(c).reduce((n, [x]) => n + x, 0);
const set = (sql: string) => db.raw.exec(sql);

beforeEach(async () => {
  db = fakeD1();
  for (const u of ['a', 'b']) db.raw.prepare('INSERT INTO users (id, created_at) VALUES (?, ?)').run(u, NOW);
  await loadWallet(db, 'a', NOW);
});

describe('ซองและคอลเลกชัน', () => {
  it('ครั้งแรกได้ Starter Deck + ซองต้อนรับ และไม่ได้ซ้ำ', async () => {
    const w = await loadWallet(db, 'a', NOW);
    expect(w).toMatchObject({ coins: WELCOME.coins, tickets: WELCOME.tickets, rev: 0 });
    expect(Object.values(w.cards).every(([n, a, b]) => n <= MAX_COPIES && a + b <= n)).toBe(true);
    for (const t of ['sd01', 'sd02', 'sd03', 'sd04']) expect(await ownedDeck(db, 'a', t, NOW)).toBe(t);
  });

  it('เปิดซองใช้ซองฟรีก่อน: การ์ดเข้าคอลเลกชันทุกใบ ไม่ย่อยให้เอง', async () => {
    const before = await loadWallet(db, 'a', NOW);
    const r = await post('open', { set: 'BS31', n: 10 });
    expect(r.status).toBe(200);
    expect(r.wallet.tickets).toBe(WELCOME.tickets - 10);
    const all = r.packs.flat();
    expect(all).toHaveLength(100);
    expect(count(r.cards)).toBe(count(before.cards) + all.length);
    expect(r.wallet.dust).toEqual(before.dust);
    // ที่ตอบกลับ = ที่บันทึกไว้จริง
    expect((await loadWallet(db, 'a', NOW)).cards).toEqual(r.cards);
  });

  it('เหรียญไม่พอ / ชุดที่ไม่มี / ข้อมูลผิด = ไม่มีอะไรเปลี่ยน', async () => {
    set("UPDATE wallets SET tickets = 2, coins = 299");
    expect(await post('open', { set: 'BS31', n: 6 })).toMatchObject({ status: 409, error: 'NO_COINS' });
    expect(await post('open', { set: 'BS99', n: 1 })).toMatchObject({ status: 409, error: 'NO_SET' });
    for (const n of [0, -1, 1.5, 11, '3']) expect((await post('open', { set: 'BS31', n })).status).toBe(400);
    expect((await post('open', { set: 'BS31', n: 1, req: 'x' })).status).toBe(400);
    expect((await post('nope')).status).toBe(404);
    expect(await loadWallet(db, 'a', NOW)).toMatchObject({ tickets: 2, coins: 299, rev: 0 });
    expect((await post('open', { set: 'BS31', n: 4 })).wallet).toMatchObject({ tickets: 0, coins: 299 - 2 * PACK_PRICE });
  });

  it('ส่งคำขอเดิมซ้ำ (เน็ตหลุด) = ผลเดิม ไม่เสียซ้ำ', async () => {
    const a = await post('open', { set: 'BS31', n: 1, req: 'same-request' });
    const b = await post('open', { set: 'BS31', n: 1, req: 'same-request' });
    expect(b.packs).toEqual(a.packs);
    expect(b.wallet.tickets).toBe(a.wallet.tickets);
    expect(b.cards).toEqual(a.cards);
  });

  it('คำขอพร้อมกันหลายอันไม่ทับกัน', async () => {
    const list = await Promise.all([1, 2, 3, 4].map(() => post('open', { set: 'BS31', n: 1 })));
    expect(list.every((r) => r.status === 200)).toBe(true);
    const w = await loadWallet(db, 'a', NOW);
    expect(w).toMatchObject({ tickets: WELCOME.tickets - 4, rev: 4 });
  });

  const giveDust = (d: Partial<Dust>) => set(`UPDATE wallets SET dust = '${JSON.stringify({ ...noDust(), ...d })}'`);
  const newX = (own: Collection) => loadAllCards().all().find((c) => c.rarity === 'X' && !HIDDEN_SETS.includes(c.set ?? '') && c.cardNo.startsWith('BS') && !own[c.cardNo])!.cardNo;

  it('สร้างใช้ผงระดับเดียวกับการ์ด ย่อยได้ผงระดับเดียวกัน · ย่อยการ์ด Starter ไม่ได้', async () => {
    const own = (await loadWallet(db, 'a', NOW)).cards;
    const no = newX(own);
    giveDust({ C: 9000, XX: 9000, X: 2 * CRAFT });
    expect(await post('craft', { cards: [{ cardNo: no, n: 3 }] })).toMatchObject({ status: 409, error: 'NO_DUST' });
    const made = await post('craft', { cards: [{ cardNo: no, n: 2 }] });
    expect(made).toMatchObject({ status: 200, wallet: { dust: { C: 9000, XX: 9000, X: 0 } } });
    expect(made.cards[no]![0]).toBe(2);
    expect(await post('craft', { cards: [{ cardNo: no, n: 2 }] })).toMatchObject({ status: 409, error: 'HAVE_ALL' });
    expect(await post('craft', { cards: [{ cardNo: 'BS00-X99', n: 1 }] })).toMatchObject({ status: 400 });
    let sum = 0;
    for (const m of made.made) {
      const r = await post('dust', { cards: [{ cardNo: no, n: 1, ...(m.finish === 'plain' ? {} : { foil: m.finish }) }] });
      expect(r.dust).toEqual({ ...noDust(), X: BACK[m.finish] });
      sum += BACK[m.finish];
      expect(r.wallet.dust.X).toBe(sum);
    }
    expect((await loadWallet(db, 'a', NOW)).cards[no]).toBeUndefined();
    const starter = Object.keys(own)[0]!;
    expect(await post('dust', { cards: [{ cardNo: starter, n: 1 }] })).toMatchObject({ status: 409, error: 'NOT_OWNED' });
  });

  it('ย่อยเฉพาะแบบที่มี: ฟอยขาว / ฟอยรุ้งได้ผงมากกว่า', async () => {
    const no = newX((await loadWallet(db, 'a', NOW)).cards);
    giveDust({});
    set(`UPDATE wallets SET cards = '${JSON.stringify({ [no]: [3, 1, 1] })}'`);
    expect(await post('dust', { cards: [{ cardNo: no, n: 2 }] })).toMatchObject({ status: 409, error: 'NOT_OWNED' });
    expect(await post('dust', { cards: [{ cardNo: no, n: 1, foil: 'gold' }] })).toMatchObject({ status: 400 });
    expect((await post('dust', { cards: [{ cardNo: no, n: 1, foil: 'white' }] })).cards[no]).toEqual([2, 0, 1]);
    const r = await post('dust', { cards: [{ cardNo: no, n: 1, foil: 'rainbow' }, { cardNo: no, n: 1 }] });
    expect(r.cards[no]).toBeUndefined();
    expect(r.wallet.dust.X).toBe(150 + 300 + 100);
    expect(dropCard([1, 1, 0], 'plain')).toBeNull();
  });

  it('สร้างแล้วมีโอกาสได้ฟอย · ย่อยทันทีไม่มีทางได้กำไร', async () => {
    const own = (await loadWallet(db, 'a', NOW)).cards;
    giveDust({ X: 180 * CRAFT });
    const list = loadAllCards().all().filter((c) => c.rarity === 'X' && !HIDDEN_SETS.includes(c.set ?? '') && !own[c.cardNo]).slice(0, 60);
    const { made } = await post('craft', { cards: list.map((c) => ({ cardNo: c.cardNo, n: 3 })) });
    const n = (f: Finish) => made.filter((m) => m.finish === f).length;
    expect(made).toHaveLength(180);
    expect(n('white')).toBeGreaterThan(4);
    expect(n('white')).toBeLessThan(35);
    expect(n('rainbow')).toBeGreaterThan(0);
    expect(Math.max(...Object.values(BACK))).toBeLessThanOrEqual(CRAFT);
  });

  it('อัปเกรดผงขึ้นระดับถัดไป', async () => {
    giveDust({ C: 7 * UPGRADE, XX: 1000 });
    expect(await post('upgrade', { from: 'C', n: 5 })).toMatchObject({ status: 200, to: 'U', got: 5, wallet: { dust: { C: 2 * UPGRADE, U: 5 } } });
    expect(await post('upgrade', { from: 'C', n: 3 })).toMatchObject({ status: 409, error: 'NO_DUST' });
    for (const b of [{ from: 'XX', n: 1 }, { from: 'P', n: 1 }, { from: 'C', n: 0 }, { from: 'C', n: -5 }, { from: 'C', n: 0.2 }, { from: 'C' }]) expect((await post('upgrade', b)).status).toBe(400);
    expect((await loadWallet(db, 'a', NOW)).dust).toEqual({ ...noDust(), C: 2 * UPGRADE, U: 5, XX: 1000 });
  });

  it('การ์ดไม่มีระดับ / โปรโม ใช้ผง R', () => {
    expect([undefined, 'P', 'C', 'XX'].map(dustKey)).toEqual(['R', 'R', 'C', 'XX']);
  });

  it('Structure Deck ซื้อได้ครั้งเดียว · ชุดที่ไม่มีซื้อไม่ได้ · ชุดที่เปิดแล้วซื้อได้ทุกชุด', async () => {
    set(`UPDATE wallets SET coins = ${STRUCTURE_PRICE * 3}`);
    const foils = (await loadWallet(db, 'a', NOW)).cards['SD31-X01']?.[2] ?? 0;
    const r = await post('structure', { id: 'SD31' });
    expect(r.status).toBe(200);
    expect(r.wallet).toMatchObject({ coins: STRUCTURE_PRICE * 2, bought: ['SD31'] });
    // ใบเอกได้ฟอยรุ้ง 1 ใบ
    expect(r.cards['SD31-X01']![2]).toBe(foils + 1);
    // SD27 ตั้งราคาเอง
    expect((await post('structure', { id: 'SD27' })).wallet).toMatchObject({ coins: STRUCTURE_PRICE * 2 - 1000, bought: ['SD31', 'SD27'] });
    expect(missing(r.cards, STRUCTURE_DECKS.find((d) => d.id === 'SD31')!.entries)).toEqual([]);
    expect(await post('structure', { id: 'SD31' })).toMatchObject({ status: 409, error: 'BOUGHT' });
    expect(await post('structure', { id: 'SD99' })).toMatchObject({ status: 409, error: 'NO_SET' });
    // ย่อยการ์ดของเด็คที่ซื้อไม่ได้
    const e = STRUCTURE_DECKS.find((d) => d.id === 'SD31')!.entries[0]!;
    expect(await post('dust', { cards: [{ cardNo: e.cardNo, n: r.cards[e.cardNo]![0] }] })).toMatchObject({ status: 409, error: 'NOT_OWNED' });
    set(`UPDATE wallets SET coins = ${STRUCTURE_PRICE * 50}`);
    for (const d of STRUCTURE_DECKS.filter((x) => x.id !== 'SD31' && x.id !== 'SD27')) expect((await post('structure', { id: d.id })).status, d.id).toBe(200);
  });

  it('เด็คที่มีการ์ดที่ยังไม่มี = ใช้ไม่ได้ · ฟอยที่ไม่มีจริงถูกตัดออก', async () => {
    const own = (await loadWallet(db, 'a', NOW)).cards;
    const no = loadAllCards().all().find((c) => c.rarity === 'X' && !HIDDEN_SETS.includes(c.set ?? '') && !own[c.cardNo] && c.cardNo.startsWith('BS31'))!.cardNo;
    await expect(ownedDeck(db, 'a', encodeDeck('x', [{ cardNo: no, count: 1 }]), NOW)).rejects.toMatchObject({ code: 'NOT_OWNED' });
    set(`UPDATE wallets SET cards = json_set(cards, '$."${no}"', json('[1,0,0]'))`);
    const e: DeckEntry[] = [{ cardNo: no, count: 1, foils: ['rainbow'] }];
    expect(await ownedDeck(db, 'a', encodeDeck('x', e), NOW)).toBe(encodeDeck('x', [{ cardNo: no, count: 1 }]));
    // ห้องที่ใช้การ์ดได้ทุกใบ: ไม่ตรวจการ์ด ตัดแค่ฟอยที่ไม่มี
    expect(await ownedFoils(db, 'a', encodeDeck('x', [{ cardNo: no, count: 3, foils: ['rainbow', 'white', null] }]), NOW)).toBe(encodeDeck('x', [{ cardNo: no, count: 3 }]));
    expect(realFoils({ [no]: [2, 0, 1] }, [{ cardNo: no, count: 2, foils: ['rainbow', 'rainbow'] }])).toEqual([{ cardNo: no, count: 2, foils: ['rainbow', null] }]);
  });

  it('มีเกิน 3 ก็เก็บไว้ · ย่อยรวดเดียว = เฉพาะใบธรรมดาที่เกิน', async () => {
    expect(addCard([3, 0, 0], 'rainbow')).toEqual([4, 0, 1]);
    const no = newX((await loadWallet(db, 'a', NOW)).cards);
    const list = extras({ [no]: [6, 1, 0], a: [3, 0, 0], b: [5, 3, 2], c: [5, 2, 2] });
    expect(list).toEqual([{ cardNo: no, n: 3 }, { cardNo: 'c', n: 1 }]);
    set(`UPDATE wallets SET cards = json_set(cards, '$."${no}"', json('[6,1,0]'))`);
    giveDust({});
    const r = await post('dust', { cards: [list[0]!] });
    expect(r.cards[no]).toEqual([3, 1, 0]);
    expect(r.wallet.dust.X).toBe(3 * BACK.plain);
  });
});

describe('เหรียญ', () => {
  const game = (n: number, turn = 8, kind: 'ranked' | 'casual' | 'duel' = 'ranked') => payGame(db, { game: `g${n}/1`, kind, turn, players: [{ uid: 'a', won: true }, { uid: 'b', won: false }] }, NOW);

  it('ได้ทั้งสองคน เกมเดิมไม่จ่ายซ้ำ และเกมที่จบเร็วไม่ได้', async () => {
    expect(await game(1)).toEqual({ a: { got: 120, coins: 120 }, b: { got: 50, coins: 50 } });
    await game(1);
    expect(await game(2, 2)).toEqual({});
    expect((await loadWallet(db, 'a', NOW)).coins).toBe(120);
  });

  it('บอท: VS BOT ไม่ได้ Coin · ด่าน SOLO ได้เฉพาะชนะครั้งแรก (จำนวนตามด่าน ไม่ใช่ตามที่หน้าเว็บบอก)', async () => {
    const node = 'sengoku-red/gojin';
    expect((await post('bot', { won: true, stars: 6, turn: 9 })).coins).toBe(0);
    expect((await post('bot', { won: false, turn: 9, node })).coins).toBe(0);
    expect((await post('bot', { won: true, turn: 9, node: 'ไม่มีด่านนี้' })).coins).toBe(0);
    const first = await post('bot', { won: true, stars: 6, turn: 9, node });
    expect([first.coins, first.wallet.coins]).toEqual([25, 25]);
    const again = await post('bot', { won: true, turn: 9, node }, 'a', NOW + 86_400_000);
    expect([again.coins, again.wallet.coins]).toEqual([0, 25]);
    // ภารกิจยังนับจำนวนเกม
    expect(first.wallet.daily.stats.games).toBe(4);
  });

  it('มีเพดานต่อวัน และวันใหม่เริ่มนับใหม่ตามเวลาไทย', async () => {
    for (let i = 0; i < 20; i++) await game(i);
    expect((await loadWallet(db, 'a', NOW)).coins).toBe(1500);
    for (let i = 0; i < 10; i++) await game(100 + i, 8, 'duel');
    expect((await loadWallet(db, 'a', NOW)).coins).toBe(1800);
    await payGame(db, { game: 'next-day', kind: 'duel', turn: 8, players: [{ uid: 'a', won: true }] }, NOW + 86_400_000);
    expect((await loadWallet(db, 'a', NOW + 86_400_000)).coins).toBe(1840);
    expect(dayOf(Date.UTC(2027, 0, 1, 20))).toBe(dayOf(Date.UTC(2027, 0, 1, 19, 59)) + 1);
    // สัปดาห์ใหม่ = จันทร์ที่ 4 ม.ค. ตี 3 เวลาไทย
    expect(weekOf(Date.UTC(2027, 0, 3, 20))).toBe(weekOf(Date.UTC(2027, 0, 3, 19, 59)) + 1);
  });

  const play = (n: number, now = NOW, stats = {}) => payGame(db, { game: `m${n}/1`, kind: 'casual', turn: 8, players: [{ uid: 'a', won: true, stats }] }, now);
  const DAY = 86_400_000;

  it('ภารกิจรายวัน 4 อัน คนละกลุ่ม รับได้เมื่อครบ อันละครั้ง', async () => {
    const { daily } = await loadWallet(db, 'a', NOW);
    expect(daily.list).toHaveLength(4);
    expect((await loadWallet(db, 'a', NOW)).daily.list).toEqual(daily.list);
    const id = daily.list[3]!;
    expect(await post('mission', { id })).toMatchObject({ status: 409, error: 'NOT_DONE' });
    await play(1, NOW, { [missionOf(id)!.stat]: missionOf(id)!.need });
    const r = await post('mission', { id });
    expect(r.wallet).toMatchObject({ coins: 100 + DAILY_COINS, daily: { claimed: [id] } });
    expect((await post('mission', { id })).wallet.coins).toBe(100 + DAILY_COINS);
    for (const bad of ['toString', 'games15', 'x']) expect((await post('mission', { id: bad })).status).toBe(409);
    expect((await loadWallet(db, 'a', NOW + DAY)).daily).toMatchObject({ claimed: [], stats: {} });
  });

  it('รับทั้งหมด = เฉพาะที่ครบ ในครั้งเดียว · ส่งซ้ำไม่ได้เพิ่ม', async () => {
    expect(await post('missions', {})).toMatchObject({ status: 409, error: 'NOT_DONE' });
    const { daily } = await loadWallet(db, 'a', NOW);
    const two = [daily.list[2]!, daily.list[3]!].map((id) => missionOf(id)!);
    await play(1, NOW, Object.fromEntries(two.map((m) => [m.stat, m.need])));
    const done = (await loadWallet(db, 'a', NOW)).daily;
    const ready = done.list.filter((id) => (done.stats[missionOf(id)!.stat] ?? 0) >= missionOf(id)!.need);
    const r = await post('missions', {});
    expect(r.wallet).toMatchObject({ coins: 100 + ready.length * DAILY_COINS, daily: { claimed: ready } });
    expect((await post('missions', {})).status).toBe(409);
  });

  it('รายสัปดาห์สะสมข้ามวัน เริ่มใหม่วันจันทร์', async () => {
    // NOW = จันทร์ 1 ก.พ. 2027 เที่ยงวันเวลาไทย
    for (let i = 0; i < 5; i++) await play(i, NOW + i * DAY);
    const r = await post('mission', { id: 'wins5', weekly: true }, 'a', NOW + 5 * DAY);
    expect(r.wallet).toMatchObject({ coins: 500 + WEEKLY_COINS, weekly: { claimed: ['wins5'] } });
    expect((await post('mission', { id: 'games15', weekly: true }, 'a', NOW + 5 * DAY)).status).toBe(409);
    expect((await loadWallet(db, 'a', NOW + 7 * DAY)).weekly).toMatchObject({ claimed: [], stats: {} });
  });

  it('Login Bonus วันละครั้ง ขาดวันแล้วนับต่อ ครบ 7 เริ่มรอบใหม่', async () => {
    expect((await post('login')).wallet.coins).toBe(30);
    expect((await post('login')).wallet).toMatchObject({ coins: 30, login: { n: 1 } });
    let w = (await post('login', {}, 'a', NOW + 5 * DAY)).wallet;
    expect(w).toMatchObject({ coins: 60, login: { n: 2 } });
    for (let i = 0; i < 6; i++) w = (await post('login', {}, 'a', NOW + (6 + i) * DAY)).wallet;
    expect(w).toMatchObject({ coins: 150, tickets: WELCOME.tickets + 2, login: { n: 8 } });
    expect(w.dust.X).toBe(WELCOME.dust.X + LOGIN[6]!.dust!.X!);
  });

  it('แต่ละคนได้ภารกิจต่างกัน และทุกรหัสมีจริง', () => {
    const seen = new Set<string>();
    for (let u = 0; u < 60; u++) for (const id of [...today(null, `u${u}`, NOW).list, ...thisWeek(null, `u${u}`, NOW).list]) expect(missionOf(id), (seen.add(id), id)).toBeDefined();
    const week = thisWeek(null, 'a', NOW).list;
    expect([week.length, new Set(week).size, week[0], week[1]]).toEqual([7, 7, 'games15', 'wins5']);
    expect(seen.size).toBeGreaterThan(18);
  });
});

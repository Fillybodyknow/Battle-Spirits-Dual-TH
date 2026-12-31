/**
 * จำลองคนเยอะกับเซิร์ฟเวอร์ที่รันในเครื่อง (ข้ามถ้าไม่ตั้ง LOAD = จำนวนผู้เล่นของโปรเซสนี้)
 *   LOAD=50 LOAD_ID=a LOAD_SECS=60 LOAD_THINK=800 SERVER_URL=http://127.0.0.1:8791 npx vitest run … apps/server/test/load.test.ts
 * ผู้เล่นแต่ละคน: ล็อกอิน → เปิดสายสถานะ → เข้าคิว Casual/Ranked → เล่นจนจบ (บอท) → เข้าคิวใหม่ · บางคนเน็ตหลุดหรือออกกลางเกม
 * ใช้เซิร์ฟเวอร์แยก (--persist-to คนละที่) ไม่งั้นบัญชีปลอมไปปนกับฐานข้อมูลที่ใช้ทดสอบ
 */
import { expect, it } from 'vitest';
import { ENGINE_VERSION } from '../src/engine-version';
import type { QueueServerMsg, ServerMsg } from '../src/protocol';
import { actorOf, botAction, type Action, type GameState, type PlayerId } from './engine';
import { db } from './helpers';

declare const process: { env: Record<string, string | undefined> };
const env = process.env;
const N = Number(env.LOAD ?? 0);
const URL_ = env.SERVER_URL!;
const SECS = Number(env.LOAD_SECS ?? 60);
const THINK = Number(env.LOAD_THINK ?? 800);
const ID = env.LOAD_ID ?? 'x';
const DECKS = ['sd01', 'sd02', 'sd03', 'sd04'];
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

const n = { http: 0, httpBad: 0, opens: 0, sent: 0, acts: 0, got: 0, bytes: 0, games: 0, finished: 0, left: 0, drops: 0, cut: 0, ranked: 0, rankSaved: 0, disagree: 0, stuck: 0 };
const errors: Record<string, number> = {};
const err = (k: string) => (errors[k] = (errors[k] ?? 0) + 1);
const rtt: number[] = [];
const wait: number[] = [];
const winners = new Map<string, string>();
let end = 0;

async function http(path: string, cookie: string, method = 'GET', body?: unknown): Promise<Response | null> {
  n.http++;
  const r = await fetch(URL_ + path, { method, headers: { cookie }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }).catch(() => null);
  if (!r?.ok) (n.httpBad++, err(`http ${path.replace(/[A-Z0-9-]{8,}/, '*')} ${r?.status ?? 'net'}`));
  return r;
}
async function open(path: string, cookie: string, on: (m: string) => void, closed?: () => void): Promise<WebSocket> {
  n.opens++;
  const ws = new WebSocket(URL_.replace('http', 'ws') + path, { headers: { cookie } } as unknown as string[]);
  ws.onmessage = (e) => {
    n.got++;
    n.bytes += (e.data as string).length;
    on(e.data as string);
  };
  await new Promise<void>((ok, bad) => {
    ws.onopen = () => ok();
    ws.onerror = () => bad(new Error(`ws ${path.split('/')[1]}`));
  });
  ws.onclose = () => closed?.();
  return ws;
}
const post = (ws: WebSocket, m: unknown) => (n.sent++, ws.send(JSON.stringify(m)));

async function play(game: string, cookie: string, ranked: boolean): Promise<void> {
  let state: GameState | null = null;
  let status = '';
  let choiceNo = 0;
  let you: PlayerId = 'p1';
  let coin = '';
  let id = 0;
  let sentAt = 0;
  let waiting = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last = Date.now();
  let ws: WebSocket | undefined;
  const think = (retry = false) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (ws?.readyState !== 1 || waiting) return;
      if (status === 'choosing') return void (coin === you && post(ws, { t: 'first', first: 'p1' }));
      const s = state;
      if (!s || status !== 'playing' || actorOf(s) !== you) return;
      let a: Action | null = retry ? null : botAction(s, db, you, { level: 1 });
      a ??= s.choice ? { type: 'choose', player: you, pick: null } : s.battle?.flash ? { type: 'passFlash', player: you } : s.battle ? { type: 'noBlock', player: you } : s.phase === 'main' ? { type: 'endMain', player: you } : { type: 'endAttackStep', player: you };
      n.acts++;
      sentAt = performance.now();
      waiting = true;
      post(ws, { t: 'act', id: ++id, actions: [a], choiceNo, spent: THINK });
    }, THINK * (0.5 + Math.random()));
  };
  const on = (text: string) => {
    if (text === 'pong') return;
    last = Date.now();
    const m = JSON.parse(text) as ServerMsg;
    if (m.t === 'snap') ((you = m.you as PlayerId), (coin = m.coin));
    if (m.t === 'snap' || m.t === 'upd') ((state = m.state), (status = m.status), (choiceNo = m.choiceNo));
    if (m.t === 'ok') rtt.push(performance.now() - sentAt);
    if (m.t === 'err') err(`act ${m.code}`);
    if (m.t === 'ranked') n.rankSaved++;
    if (m.t === 'ok' || m.t === 'err' || m.t === 'snap') waiting = false;
    if (m.t !== 'seats') think(m.t === 'err');
  };
  // เซิร์ฟเวอร์รีสตาร์ต = สายขาดทุกคนพร้อมกัน: ต่อใหม่เอง (เหมือน online/link.ts)
  let quit = false;
  const connect = async (): Promise<void> => {
    for (let t = 0; !quit; t++) {
      try {
        const s = (ws = await open(`/rooms/${game}/ws`, cookie, on, () => {
          if (s !== ws || quit || status === 'over' || status === 'void') return;
          n.cut++;
          waiting = false;
          void sleep(500 + Math.random() * 2500).then(connect);
        }));
        return;
      } catch (e) {
        if (t > 15) throw e;
        await sleep(500 + Math.random() * 1500);
      }
    }
  };
  await connect();
  n.games++;
  const dropAt = Math.random() < 0.05 ? 10 + Math.random() * 40 : Infinity;
  const leaveAt = Math.random() < 0.03 ? 20 + Math.random() * 40 : Infinity;
  let dropped = false;
  while (Date.now() < end && status !== 'over' && status !== 'void') {
    await sleep(200);
    if (id >= dropAt && !dropped) {
      dropped = true;
      n.drops++;
      ws!.close();
    }
    if (id >= leaveAt) {
      n.left++;
      await http(`/rooms/${game}/leave`, cookie, 'POST');
      break;
    }
    if (Date.now() - last > 45_000) {
      n.stuck++;
      err(`stuck ${status} ${actorOf(state!) === you ? 'me' : 'opp'}`);
      break;
    }
  }
  if (status === 'over') {
    n.finished++;
    const w = String(state!.winner);
    if (winners.has(game) && winners.get(game) !== w) n.disagree++;
    winners.set(game, w);
    if (ranked) (n.ranked++, await sleep(1000));
  }
  quit = true;
  clearTimeout(timer);
  ws!.close();
}

async function player(i: number): Promise<void> {
  await sleep(Math.random() * Math.min(10_000, SECS * 250));
  const r = await http('/auth/dev', '', 'POST', { id: `load-${ID}-${i}` });
  const cookie = r?.headers.get('set-cookie')?.split(';')[0] ?? '';
  await http('/me/data', cookie);
  const live = await open('/live/ws', cookie, () => {});
  post(live, { t: 'state', state: 'online' });
  await http('/friends', cookie);
  await http('/online', cookie);
  const ranked = i % 2 === 1;
  while (Date.now() < end) {
    const from = Date.now();
    let found: (g: string) => void = () => {};
    const game = new Promise<string>((ok) => (found = ok));
    const q = await open(`/queue/${ranked ? 'ranked' : 'casual'}/ws?format=all`.replace('?format=all', ranked ? '' : `?format=${env.LOAD_FORMAT ?? ''}`), cookie, (t) => {
      const m = JSON.parse(t) as QueueServerMsg;
      if (m.t === 'found') found(m.game);
      else (err(`queue ${m.code}`), found(''));
    });
    post(q, { t: 'join', deck: DECKS[i % 4], engine: ENGINE_VERSION });
    const g = await Promise.race([game, sleep(Math.max(0, end - Date.now())).then(() => '')]);
    q.close();
    if (!g) {
      if (Date.now() < end) await sleep(1500);
      continue;
    }
    wait.push(Date.now() - from);
    post(live, { t: 'state', state: 'game' });
    await play(g, cookie, ranked);
    post(live, { t: 'state', state: 'online' });
  }
  live.close();
}

it.skipIf(!N)('จำลองคนเยอะ', async () => {
  end = Date.now() + SECS * 1000;
  const done = await Promise.allSettled(Array.from({ length: N }, (_, i) => player(i)));
  for (const d of done) if (d.status === 'rejected') err(`player ${String(d.reason).slice(0, 80)}`);
  const q = (l: number[], p: number) => Math.round(l.sort((a, b) => a - b)[Math.floor(l.length * p)] ?? 0);
  console.log(`LOAD ${JSON.stringify({ id: ID, ...n, rtt: [0.5, 0.95, 0.99, 0.9999].map((p) => q(rtt, p)), wait: [0.5, 0.95, 0.9999].map((p) => q(wait, p)), errors })}`);
  expect(n.disagree).toBe(0);
}, 400_000);

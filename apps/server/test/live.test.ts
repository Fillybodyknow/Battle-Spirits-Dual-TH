/**
 * ทดสอบกับเซิร์ฟเวอร์จริงที่รันในเครื่อง (ข้ามถ้าไม่ตั้ง SERVER_URL)
 *   npm run dev -w @bs/server     แล้ว   SERVER_URL=http://127.0.0.1:8790 npx vitest run … apps/server/test/live.test.ts
 * บอทสองตัวเล่นผ่าน WebSocket โดยเห็นแค่ state ที่เซิร์ฟเวอร์ส่งให้ (เหมือนหน้าเว็บจริง)
 */
import { describe, expect, it } from 'vitest';
import type { ClientMsg, RoomInit, ServerMsg } from '../src/protocol';
import { actorOf, botAction, type GameState } from './engine';
import { db, init } from './helpers';

declare const process: { env: Record<string, string | undefined> };
const URL_ = process.env.SERVER_URL;
type Snap = Extract<ServerMsg, { t: 'snap' }>;

class Client {
  ws!: WebSocket;
  snap!: Snap;
  state: GameState | null = null;
  status = '';
  choiceNo = 0;
  errors: string[] = [];
  id = 0;
  sentAt = 0;
  rtt: number[] = [];
  closed = 0;
  constructor(
    readonly room: string,
    readonly uid: string,
    readonly plays = true,
  ) {}
  async open(): Promise<this> {
    this.ws = new WebSocket(`${URL_!.replace('http', 'ws')}/rooms/${this.room}/ws?uid=${this.uid}`);
    const first = new Promise<void>((ok, bad) => {
      this.ws.onerror = () => bad(new Error('ต่อไม่ได้'));
      this.ws.onmessage = (e) => {
        this.on(JSON.parse(e.data as string) as ServerMsg);
        ok();
      };
    });
    this.ws.onclose = (e) => (this.closed = e.code);
    await first;
    return this;
  }
  send(m: ClientMsg) {
    this.sentAt = performance.now();
    this.ws.send(JSON.stringify(m));
  }
  on(m: ServerMsg) {
    if (m.t === 'snap') {
      this.snap = m;
      this.state = m.state;
    }
    if (m.t === 'upd') this.state = m.state;
    if (m.t === 'snap' || m.t === 'upd') {
      this.status = m.status;
      this.choiceNo = m.choiceNo;
    }
    if (m.t === 'ok') this.rtt.push(performance.now() - this.sentAt);
    if (m.t === 'err') this.errors.push(`${m.code} ${m.message}`);
    if (this.plays && m.t !== 'seats' && m.t !== 'ok') this.play(m.t === 'err');
  }
  play(retry = false) {
    if (this.status === 'choosing' && this.snap.coin === this.snap.you) return this.send({ t: 'first', first: 'p1' });
    const s = this.state;
    const me = this.snap.you as 'p1' | 'p2';
    if (!s || this.status !== 'playing' || actorOf(s) !== me) return;
    let a = retry ? null : botAction(s, db, me, { level: 2 });
    a ??= s.choice ? { type: 'choose', player: me, pick: null } : s.battle?.flash ? { type: 'passFlash', player: me } : s.battle ? { type: 'noBlock', player: me } : s.phase === 'main' ? { type: 'endMain', player: me } : { type: 'endAttackStep', player: me };
    this.send({ t: 'act', id: ++this.id, actions: [a], choiceNo: this.choiceNo });
  }
}
const until = async (f: () => boolean, ms: number) => {
  const end = Date.now() + ms;
  while (!f() && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
  expect(f()).toBe(true);
};
const create = (o: Partial<RoomInit>) => fetch(`${URL_}/rooms`, { method: 'POST', body: JSON.stringify(init(o)) });
const code = () => `T-${Math.random().toString(36).slice(2, 10)}`;

describe.skipIf(!URL_)('เซิร์ฟเวอร์จริงในเครื่อง', () => {
  it('เล่นจนจบเกมผ่าน WebSocket · ผู้ชมเห็นตาม · หลุดแล้วต่อกลับได้', async () => {
    const c = code();
    expect((await create({ code: c, watch: true })).status).toBe(200);
    expect((await create({ code: c })).status).toBe(409);
    const w = await new Client(c, 'someone', false).open();
    const a = await new Client(c, 'a').open();
    let b = await new Client(c, 'b').open();
    await until(() => a.id > 5, 20_000);
    b.ws.close();
    await until(() => b.closed > 0, 5000);
    b = await new Client(c, 'b').open();
    expect(b.snap.seq).toBeGreaterThan(5);
    b.play();
    await until(() => a.status === 'over' && b.status === 'over' && w.status === 'over', 60_000);
    expect(a.state!.winner).toBe(b.state!.winner);
    expect(w.state!.winner).toBe(a.state!.winner);
    const t = [...a.rtt, ...b.rtt].sort((x, y) => x - y);
    console.log('actions', t.length, 'rtt ms p50/p95/max', ...[0.5, 0.95, 0.9999].map((q) => t[Math.floor(q * t.length)]!.toFixed(1)), 'errors', [...a.errors, ...b.errors]);
    for (const x of [a, b, w]) x.ws.close();
  }, 90_000);

  it('หลายห้องพร้อมกัน · ห้องที่ไม่ให้ชม = คนนอกเข้าไม่ได้ · ต่อซ้ำ = อันเก่าถูกแทน', async () => {
    const rooms = await Promise.all(
      Array.from({ length: 8 }, async () => {
        const c = code();
        await create({ code: c, kind: 'casual' });
        await expect(new Client(c, 'stranger', false).open()).rejects.toThrow();
        return [await new Client(c, 'a').open(), await new Client(c, 'b').open()] as const;
      }),
    );
    const again = await new Client(rooms[0]![0].room, 'a').open();
    await until(() => rooms[0]![0].closed === 4001, 5000);
    again.play();
    await until(() => rooms.every(([a, b], i) => (i === 0 ? again : a).status === 'over' && b.status === 'over'), 80_000);
    const t = rooms.flatMap(([a, b]) => [...a.rtt, ...b.rtt]).sort((x, y) => x - y);
    console.log('8 ห้อง: actions', t.length, 'rtt p50/p95', t[t.length >> 1]!.toFixed(1), t[Math.floor(t.length * 0.95)]!.toFixed(1));
    for (const [a, b] of rooms) (a.ws.close(), b.ws.close());
    again.ws.close();
  }, 100_000);

  it('ไม่ตอบอะไรเลย = เซิร์ฟเวอร์เลือกผู้เริ่มก่อนให้เอง (alarm)', async () => {
    const c = code();
    await create({ code: c });
    const a = await new Client(c, 'a', false).open();
    await until(() => a.status === 'playing', 20_000);
    a.ws.close();
  }, 25_000);
});

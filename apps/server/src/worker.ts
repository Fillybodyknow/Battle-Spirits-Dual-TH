/**
 * Worker + Durable Object ของห้องเกม
 *   /auth/* , /me*         ล็อกอิน + ข้อมูลบัญชี (auth.ts / account.ts · ฐานข้อมูล D1)
 *   POST /rooms            สร้างห้อง (ตอนนี้เฉพาะ DEV_OPEN · ขั้นถัดไประบบจับคู่/ห้องดวลเป็นคนเรียก)
 *   GET  /rooms/<code>/ws  WebSocket ของห้อง (ผู้เล่น = uid ของ session ตรงกับที่นั่ง · คนอื่น = ผู้ชมถ้าห้องเปิดให้ชม)
 * ใช้ WebSocket Hibernation: ห้องที่เงียบไม่คิดค่าเวลา · state อยู่ใน storage เสมอ (ห้ามพึ่งตัวแปรในหน่วยความจำ)
 */
import { cryptoRandom, GameRoom, RoomError, serverDb, type Out, type RoomData } from './room';
import type { ClientMsg, RoomInit } from './protocol';
import { handleAccount } from './account';
import { currentUser, handleAuth, methods } from './auth';
import { allowedOrigin, fail, isDev, json, readJson, withCors, type Env as BaseEnv } from './http';
import type { TableSeat } from '../../web/src/online/transport';

interface DoStub {
  fetch(req: Request): Promise<Response>;
}
export interface Env extends BaseEnv {
  GAME_ROOM: { idFromName(name: string): unknown; get(id: unknown): DoStub };
}
interface Socket {
  send(data: string): void;
  close(code?: number, reason?: string): void;
  serializeAttachment(v: unknown): void;
  deserializeAttachment(): unknown;
}
interface DoState {
  storage: {
    get<T>(key: string): Promise<T | undefined>;
    put(key: string, value: unknown): Promise<void>;
    deleteAll(): Promise<void>;
    setAlarm(at: number): Promise<void>;
  };
  acceptWebSocket(ws: unknown): void;
  getWebSockets(): Socket[];
  blockConcurrencyWhile<T>(fn: () => Promise<T>): Promise<T>;
}
interface Attachment {
  uid: string;
  to: TableSeat | 'watch';
}

/** ห้องเงียบเกินนี้ = ลบทิ้ง */
const IDLE_MS = 12 * 3600_000;
const MAX_WATCHERS = 10;
const MAX_MESSAGE = 32_000;
const CODE = /^[A-Za-z0-9-]{4,40}$/;

/** API ทั้งหมด (แยกจาก export default ให้เทสต์ใส่ fetch จำลองได้) */
export async function handle(req: Request, env: Env, http: typeof fetch = (u, o) => fetch(u, o), now = Date.now()): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname;
  const origin = req.headers.get('origin');
  if (req.method === 'OPTIONS') return new Response(null, { status: allowedOrigin(env, origin) ? 204 : 403 });
  const socket = req.headers.get('upgrade') === 'websocket';
  // คำขอที่เปลี่ยนข้อมูล / WebSocket ต้องมาจากหน้าเว็บของเรา (คุกกี้ถูกแนบไปเองได้: กันเว็บอื่นสั่งแทนผู้เล่น)
  if ((req.method !== 'GET' || socket) && !allowedOrigin(env, origin) && !(isDev(env) && !origin)) return fail(403, 'BAD_ORIGIN');
  if (path.startsWith('/auth/')) return handleAuth(env, req, path, now, http);

  const me = await currentUser(env, req, now);
  const room = (code: string) => env.GAME_ROOM.get(env.GAME_ROOM.idFromName(code));
  const renewed = (res: Response): Response => {
    if (!me?.renew) return res;
    const out = new Response(res.body, res);
    out.headers.append('set-cookie', me.renew);
    return out;
  };
  if (path === '/me' && req.method === 'GET') return renewed(json({ user: me?.user ?? null, methods: methods(env) }));
  if (path.startsWith('/me/')) return me ? renewed(await handleAccount(env, req, path, me.user.uid, now)) : fail(401, 'SIGNED_OUT');

  if (req.method === 'POST' && path === '/rooms') {
    if (!isDev(env)) return fail(403, 'NOT_OPEN');
    const init = (await readJson(req, 100_000)) as RoomInit | null;
    if (!init || !CODE.test(init.code ?? '')) return fail(400, 'BAD_ROOM');
    return room(init.code).fetch(new Request('https://room/create', { method: 'POST', body: JSON.stringify(init) }));
  }
  const m = /^\/rooms\/([^/]+)\/ws$/.exec(path);
  if (m && CODE.test(m[1]!) && socket) {
    // ห้องเชื่อ uid จากหัวข้อนี้เท่านั้น: ตั้งทับทุกครั้ง (ค่าที่ผู้เล่นส่งมาเองใช้ไม่ได้)
    const uid = me?.user.uid ?? (isDev(env) ? url.searchParams.get('uid') : null);
    if (!uid) return fail(401, 'SIGNED_OUT');
    const headers = new Headers(req.headers);
    headers.set('x-uid', uid);
    headers.delete('cookie');
    return room(m[1]!).fetch(new Request(req, { headers }));
  }
  return fail(404, 'NOT_FOUND');
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    try {
      return withCors(env, req, await handle(req, env));
    } catch (e) {
      console.error(e);
      return withCors(env, req, fail(500, 'SERVER_ERROR'));
    }
  },
};

export class GameRoomObject {
  private room: GameRoom | null = null;

  constructor(private readonly ctx: DoState) {
    void ctx.blockConcurrencyWhile(async () => {
      const data = await ctx.storage.get<RoomData>('room');
      if (data) this.room = new GameRoom(data, { db: serverDb(), random: cryptoRandom });
    });
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/create') {
      if (this.room) return json({ error: 'EXISTS' }, 409);
      try {
        this.room = GameRoom.create((await req.json()) as RoomInit, { db: serverDb(), random: cryptoRandom }, Date.now());
      } catch (e) {
        if (e instanceof RoomError) return json({ error: e.code, message: e.message }, 400);
        throw e;
      }
      await this.save();
      return json({ ok: true });
    }
    if (req.headers.get('upgrade') !== 'websocket') return json({ error: 'WEBSOCKET_ONLY' }, 426);
    if (!this.room) return json({ error: 'NO_ROOM' }, 404);
    const uid = req.headers.get('x-uid') ?? '';
    const seat = this.room.seatOf(uid);
    if (!seat && (!this.room.data.watch || this.sockets().filter((x) => x.at.to === 'watch').length >= MAX_WATCHERS)) return json({ error: 'NOT_ALLOWED' }, 403);
    // บัญชีเดียวกันต่อซ้ำ (เปิดสองเครื่อง / เน็ตกลับมา) = ใช้อันใหม่
    if (seat) for (const x of this.sockets()) if (x.at.to === seat) x.ws.close(4001, 'replaced');
    const { 0: client, 1: server } = new (globalThis as unknown as { WebSocketPair: new () => { 0: unknown; 1: Socket } }).WebSocketPair();
    this.ctx.acceptWebSocket(server);
    const to = seat ?? 'watch';
    server.serializeAttachment({ uid, to } satisfies Attachment);
    if (seat) this.room.data.activeAt[seat] = Date.now();
    server.send(JSON.stringify(this.room.snapshot(to, this.online())));
    if (seat) this.announceSeats(server);
    await this.save();
    return new Response(null, { status: 101, webSocket: client } as ResponseInit);
  }

  private sockets(): { ws: Socket; at: Attachment }[] {
    return this.ctx.getWebSockets().flatMap((ws) => {
      const at = ws.deserializeAttachment() as Attachment | null;
      return at ? [{ ws, at }] : [];
    });
  }
  private online(except?: Socket): Set<TableSeat> {
    return new Set(this.sockets().flatMap((x) => (x.ws !== except && x.at.to !== 'watch' ? [x.at.to] : [])));
  }
  private send(out: Out[]): void {
    const text = new Map<unknown, string>();
    const list = this.sockets();
    for (const o of out) {
      for (const x of list) {
        if (x.at.to !== o.to) continue;
        let t = text.get(o.msg);
        if (t === undefined) text.set(o.msg, (t = JSON.stringify(o.msg)));
        try {
          x.ws.send(t);
        } catch {
          // ปิดไปแล้ว: webSocketClose จัดการ
        }
      }
    }
  }
  private announceSeats(except?: Socket, gone?: Socket): void {
    const t = JSON.stringify({ t: 'seats', seats: this.room!.seatInfo(this.online(gone)) });
    for (const x of this.sockets()) {
      if (x.ws === except || x.ws === gone) continue;
      try {
        x.ws.send(t);
      } catch {
        // ปิดไปแล้ว
      }
    }
  }
  private async save(): Promise<void> {
    const room = this.room!;
    await this.ctx.storage.put('room', room.data);
    await this.ctx.storage.put('savedAt', Date.now());
    await this.ctx.storage.setAlarm(Math.max(Date.now() + 50, room.nextDeadline() ?? Date.now() + IDLE_MS));
  }

  async webSocketMessage(ws: Socket, data: string | ArrayBuffer): Promise<void> {
    const at = ws.deserializeAttachment() as Attachment | null;
    if (!at || !this.room) return;
    if (typeof data !== 'string' || data.length > MAX_MESSAGE) return ws.close(1009, 'too big');
    let msg: ClientMsg;
    try {
      msg = JSON.parse(data) as ClientMsg;
    } catch {
      return ws.close(1003, 'bad json');
    }
    if (!msg || typeof msg !== 'object') return ws.close(1003, 'bad json');
    if (at.to === 'watch') {
      if (msg.t === 'sync') ws.send(JSON.stringify(this.room.snapshot('watch', this.online())));
      return;
    }
    const out = this.room.handle(at.to, msg, Date.now(), this.online());
    // เก็บก่อนส่ง: ถ้าเซิร์ฟเวอร์ล้มระหว่างนี้ ผู้เล่นจะไม่เห็นผลที่ไม่ได้ถูกบันทึก
    await this.save();
    this.send(out);
  }
  webSocketClose(ws: Socket): void {
    // ต้องปิดตอบเอง ไม่งั้นฝั่งผู้เล่นค้างรอจนหมดเวลา (ปิดไปแล้ว = เรียกซ้ำได้)
    try {
      ws.close(1000, 'bye');
    } catch {
      // ปิดไปแล้ว
    }
    if (this.room) this.announceSeats(undefined, ws);
  }
  webSocketError(ws: Socket): void {
    this.webSocketClose(ws);
  }

  async alarm(): Promise<void> {
    if (!this.room) return;
    const now = Date.now();
    const saved = (await this.ctx.storage.get<number>('savedAt')) ?? 0;
    if (this.room.nextDeadline() === null) {
      if (now - saved >= IDLE_MS && this.sockets().length === 0) {
        await this.ctx.storage.deleteAll();
        this.room = null;
      } else await this.ctx.storage.setAlarm(now + IDLE_MS);
      return;
    }
    const out = this.room.tick(now, this.online());
    await this.save();
    this.send(out);
  }
}

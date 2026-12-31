/** ของใช้ร่วมของ Durable Object ทุกตัว: ชนิดของ Cloudflare เท่าที่ใช้ + WebSocket แบบหลับได้ (Hibernation) */
import type { Person } from './duel';
import type { Env as BaseEnv } from './http';

export interface DoStub {
  fetch(req: Request): Promise<Response>;
}
export interface Env extends BaseEnv {
  GAME_ROOM: DoNamespace;
  DUEL_ROOM: DoNamespace;
  /** คิวจับคู่: หนึ่งตัวต่อคิว (โหมด + ช่วงการ์ด + เลขกติกา) */
  MATCH_QUEUE: DoNamespace;
  /** เครื่องที่ล็อกอินอยู่ของผู้เล่นแต่ละคน (สถานะ / แจ้งเรื่องเพื่อน) */
  USER_LIVE: DoNamespace;
}
export interface DoNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): DoStub;
}
export const stub = (ns: DoNamespace, name: string): DoStub => ns.get(ns.idFromName(name));
export interface Socket {
  send(data: string): void;
  close(code?: number, reason?: string): void;
  serializeAttachment(v: unknown): void;
  deserializeAttachment(): unknown;
}
export interface DoState {
  storage: {
    get<T>(key: string): Promise<T | undefined>;
    put(key: string, value: unknown): Promise<void>;
    delete(key: string): Promise<boolean>;
    deleteAll(): Promise<void>;
    setAlarm(at: number): Promise<void>;
  };
  acceptWebSocket(ws: unknown): void;
  getWebSockets(): Socket[];
  setWebSocketAutoResponse?(pair: unknown): void;
  /** ปิงล่าสุดที่ตอบไป */
  getWebSocketAutoResponseTimestamp?(ws: Socket): Date | null;
  blockConcurrencyWhile<T>(fn: () => Promise<T>): Promise<T>;
}

const MAX_MESSAGE = 32_000;
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const randomCode = (): string => Array.from(crypto.getRandomValues(new Uint8Array(5)), (x) => ALPHABET[x % 32]!).join('');

/** ปิง/ปอง: Cloudflare ตอบให้เองโดยไม่ปลุกห้อง (ไม่คิดค่าเวลา) */
function autoPong(ctx: DoState): void {
  const Pair = (globalThis as { WebSocketRequestResponsePair?: new (a: string, b: string) => unknown }).WebSocketRequestResponsePair;
  if (Pair) ctx.setWebSocketAutoResponse?.(new Pair('ping', 'pong'));
}

export async function personOf(env: Env, uid: string, level?: unknown): Promise<Person> {
  const u = await env.DB.prepare('SELECT name, avatar FROM users WHERE id = ?').bind(uid).first<{ name: string | null; avatar: string | null }>();
  const lv = typeof level === 'number' && Number.isInteger(level) && level > 0 && level < 1000 ? level : 0;
  return { uid, name: u?.name || 'นักดวล', ...(u?.avatar ? { avatar: u.avatar } : {}), ...(lv ? { level: lv } : {}) };
}

/** ส่วนที่ห้องทุกแบบใช้ร่วมกัน: ส่งข้อความ / รายชื่อที่ต่ออยู่ */
export abstract class SocketRoom<A extends { uid: string }> {
  constructor(
    protected readonly ctx: DoState,
    protected readonly env: Env,
  ) {
    autoPong(ctx);
  }
  protected sockets(except?: Socket): { ws: Socket; at: A }[] {
    return this.ctx.getWebSockets().flatMap((ws) => {
      const at = ws === except ? null : (ws.deserializeAttachment() as A | null);
      return at ? [{ ws, at }] : [];
    });
  }
  /** สายที่ไม่ส่งปิงมานานกว่า ms (มือถือพับจอ / เน็ตหายไปเงียบ ๆ: เซิร์ฟเวอร์ยังไม่รู้ว่าหลุด) */
  protected silent(ws: Socket, ms: number, since: number, now: number): boolean {
    return now - Math.max(since, this.ctx.getWebSocketAutoResponseTimestamp?.(ws)?.getTime() ?? 0) > ms;
  }
  protected push(ws: Socket, msg: unknown): void {
    try {
      ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg));
    } catch {
      // ปิดไปแล้ว: webSocketClose จัดการ
    }
  }
  protected accept(at: A): { client: unknown; server: Socket } {
    const { 0: client, 1: server } = new (globalThis as unknown as { WebSocketPair: new () => { 0: unknown; 1: Socket } }).WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(at);
    return { client, server };
  }
  /** อ่านข้อความ JSON (ผิดรูปแบบ / ใหญ่เกิน = ตัดการเชื่อมต่อ) */
  protected read<M>(ws: Socket, data: string | ArrayBuffer): M | null {
    if (typeof data !== 'string' || data.length > MAX_MESSAGE) return (ws.close(1009, 'too big'), null);
    try {
      const m = JSON.parse(data) as M | null;
      if (m && typeof m === 'object') return m;
    } catch {
      // ด้านล่าง
    }
    ws.close(1003, 'bad json');
    return null;
  }
  abstract webSocketClose(ws: Socket): Promise<void>;
  webSocketError(ws: Socket): Promise<void> {
    return this.webSocketClose(ws);
  }
  /** ต้องปิดตอบเอง ไม่งั้นฝั่งผู้เล่นค้างรอจนหมดเวลา (ปิดไปแล้ว = เรียกซ้ำได้) */
  protected bye(ws: Socket): void {
    try {
      ws.close(1000, 'bye');
    } catch {
      // ปิดไปแล้ว
    }
  }
}
export const upgraded = (client: unknown): Response => new Response(null, { status: 101, webSocket: client } as ResponseInit);
/** งานเสริมที่ล้มเหลวได้โดยไม่กระทบการเล่น (รายการห้อง / แจ้งห้องดวล) */
export const quietly = (p: Promise<unknown>): Promise<void> => p.then(() => {}, (e: unknown) => console.error(e));


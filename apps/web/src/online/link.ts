/**
 * การเชื่อมต่อค้าง (WebSocket) กับห้องบนเซิร์ฟเวอร์ของเรา: ต่อใหม่เองเมื่อหลุด + วัดปิง
 * - ส่ง 'ping' ทุก PING_MS (Cloudflare ตอบ 'pong' ให้เองโดยไม่ปลุกห้อง) · เงียบเกิน DEAD_MS = ถือว่าสายตาย ต่อใหม่
 * - เบราว์เซอร์ไม่บอกว่าต่อไม่ติดเพราะอะไร: ต่อไม่ติด = ถาม check() ก่อนลองใหม่ (ห้องหายไปแล้ว / ไม่มีสิทธิ์ = เลิก)
 */
import { SERVER_URL, ServerError, serverCall } from './server';

const PING_MS = 10_000;
const DEAD_MS = 8_000;
const RETRY_MS = [300, 1000, 2000, 4000, 8000];
/** เซิร์ฟเวอร์ปิดเพราะบัญชีเดียวกันต่อเข้ามาใหม่จากที่อื่น */
const REPLACED = 4001;

export interface LinkHandlers<In> {
  onMessage: (m: In) => void;
  /** เลิกต่อแล้ว: gone = ห้องไม่มีแล้ว/ไม่มีสิทธิ์ (code จากเซิร์ฟเวอร์) · REPLACED = เปิดจากที่อื่น */
  onEnd: (code: string) => void;
  onState?: (connected: boolean) => void;
  /** pending = กำลังรอคำตอบของปิงตั้งแต่เมื่อไร · ms = ปิงล่าสุด */
  onPing?: (p: { ms: number | null; pending: number | null }) => void;
}
export interface Link<Out> {
  readonly connected: boolean;
  /** ส่งไม่ได้ (หลุดอยู่) = คืน false · later = เก็บไว้ส่งเมื่อต่อติด */
  send(m: Out, later?: boolean): boolean;
  close(): void;
}

function socketUrl(path: string): string {
  const u = new URL(SERVER_URL + path, location.href);
  u.protocol = u.protocol === 'http:' ? 'ws:' : 'wss:';
  return u.href;
}

/** path = '/rooms/<code>' (เช็ก) · ต่อที่ path + '/ws' */
export function openLink<In, Out>(path: string, query: string, h: LinkHandlers<In>): Link<Out> {
  let ws: WebSocket | null = null;
  let open = false;
  let done = false;
  let tries = 0;
  let retry: ReturnType<typeof setTimeout> | null = null;
  let pingAt: number | null = null;
  let samples: number[] = [];
  const queue: Out[] = [];

  const end = (code: string) => {
    stop();
    h.onEnd(code);
  };
  const again = () => {
    if (done || retry) return;
    const wait = RETRY_MS[Math.min(tries++, RETRY_MS.length - 1)]!;
    // สุ่มเวลา: เซิร์ฟเวอร์สะดุดครั้งเดียว ทุกคนจะได้ไม่ต่อกลับพร้อมกัน
    retry = setTimeout(() => ((retry = null), connect()), wait * (0.7 + Math.random() * 0.6));
  };
  const down = (s: WebSocket, code: number) => {
    if (s !== ws) return;
    const was = open;
    ws = null;
    open = false;
    pingAt = null;
    if (done) return;
    if (was) h.onState?.(false);
    if (code === REPLACED) return end('REPLACED');
    if (was) return again();
    serverCall('GET', path).then(again, (e: unknown) => {
      if (done) return;
      if (e instanceof ServerError && (e.status === 404 || e.status === 403 || e.status === 401)) end(e.code);
      else again();
    });
  };
  const connect = () => {
    if (done || ws) return;
    const s = new WebSocket(socketUrl(`${path}/ws${query}`));
    ws = s;
    // ค้างระหว่างต่อ (เน็ตเปลี่ยนเครือข่าย) = ไม่รอจนเบราว์เซอร์ยอมแพ้เอง
    const slow = setTimeout(() => s === ws && !open && (s.close(), down(s, 0)), 12_000);
    s.onopen = () => {
      clearTimeout(slow);
      if (s !== ws) return s.close();
      open = true;
      tries = 0;
      samples = [];
      h.onState?.(true);
      for (const m of queue.splice(0)) s.send(JSON.stringify(m));
      ping();
    };
    s.onmessage = (e) => {
      if (s !== ws) return;
      if (e.data === 'pong') {
        if (pingAt === null) return;
        samples = [...samples, Date.now() - pingAt].slice(-3);
        pingAt = null;
        h.onPing?.({ ms: [...samples].sort((a, b) => a - b)[samples.length >> 1]!, pending: null });
        return;
      }
      h.onMessage(JSON.parse(e.data as string) as In);
    };
    s.onclose = (e) => (clearTimeout(slow), down(s, e.code));
  };
  const ping = () => {
    const s = ws;
    if (!s || !open || pingAt !== null) return;
    pingAt = Date.now();
    s.send('ping');
    h.onPing?.({ ms: null, pending: pingAt });
  };
  const watch = setInterval(() => {
    if (ws && open && pingAt !== null && Date.now() - pingAt > DEAD_MS) {
      const s = ws;
      s.close();
      down(s, 0);
    }
  }, 1000);
  const timer = setInterval(ping, PING_MS);
  /** เน็ตกลับมา / กลับมาที่แท็บ: ไม่ต้องรอรอบต่อใหม่ · ยังต่ออยู่ = เช็กทันทีว่าสายยังไม่ตาย */
  const wake = () => {
    if (document.visibilityState !== 'visible') return;
    if (ws) return ping();
    if (retry) clearTimeout(retry);
    retry = null;
    tries = 0;
    connect();
  };
  window.addEventListener('online', wake);
  document.addEventListener('visibilitychange', wake);
  const stop = () => {
    done = true;
    clearInterval(watch);
    clearInterval(timer);
    if (retry) clearTimeout(retry);
    window.removeEventListener('online', wake);
    document.removeEventListener('visibilitychange', wake);
  };

  connect();
  return {
    get connected() {
      return open;
    },
    send(m, later) {
      if (done) return false;
      // กำลังปิดอยู่ (ยังไม่มี onclose) = ส่งแล้วหายเงียบ ๆ
      if (open && ws?.readyState === 1) return (ws.send(JSON.stringify(m)), true);
      if (later) queue.push(m);
      return false;
    },
    close() {
      stop();
      ws?.close(1000);
      ws = null;
      open = false;
    },
  };
}

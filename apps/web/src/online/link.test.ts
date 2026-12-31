import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./server', () => ({ SERVER_URL: 'https://api.test', ServerError: class extends Error {}, serverCall: () => new Promise(() => {}) }));

/** WebSocket ปลอม: alive = ตอบปิง · ปิดแล้วเงียบ (เน็ตหาย = เบราว์เซอร์ไม่ยิง onclose) */
class FakeSocket {
  static all: FakeSocket[] = [];
  static net = true;
  readyState = 0;
  alive = true;
  onopen?: () => void;
  onmessage?: (e: { data: string }) => void;
  onclose?: (e: { code: number }) => void;
  constructor() {
    FakeSocket.all.push(this);
    if (FakeSocket.net) setTimeout(() => this.readyState === 0 && ((this.readyState = 1), this.onopen?.()), 50);
  }
  send(m: string) {
    if (m === 'ping' && this.alive) setTimeout(() => this.onmessage?.({ data: 'pong' }), 40);
  }
  close() {
    this.readyState = 2;
  }
}

let win: EventTarget;
let conn: EventTarget & { type?: string };
beforeEach(() => {
  vi.useFakeTimers();
  FakeSocket.all = [];
  FakeSocket.net = true;
  win = new EventTarget();
  conn = Object.assign(new EventTarget(), { type: 'wifi' });
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }));
  vi.stubGlobal('navigator', { connection: conn });
  vi.stubGlobal('location', { href: 'https://web.test/' });
  vi.stubGlobal('WebSocket', FakeSocket);
});
afterEach(() => (vi.useRealTimers(), vi.unstubAllGlobals()));

async function start() {
  const { openLink } = await import('./link');
  const states: boolean[] = [];
  const link = openLink('/rooms/x', '', { onMessage: () => {}, onEnd: () => {}, onState: (c) => states.push(c) });
  await vi.advanceTimersByTimeAsync(200);
  expect(link.connected).toBe(true);
  return { link, states };
}

describe('การเชื่อมต่อกับห้อง', () => {
  it('สายตายเงียบ ๆ: รู้ตัวและต่อใหม่ภายใน 17 วิ', async () => {
    const { link, states } = await start();
    FakeSocket.all[0]!.alive = false;
    await vi.advanceTimersByTimeAsync(17_000);
    expect(states).toEqual([true, false, true]);
    expect(FakeSocket.all).toHaveLength(2);
    link.close();
  });

  it('โหมดเครื่องบิน: บอกว่าหลุดทันที · เน็ตกลับมา = ต่อทันทีแม้กำลังค้างต่ออยู่', async () => {
    const { link } = await start();
    FakeSocket.net = false;
    win.dispatchEvent(new Event('offline'));
    expect(link.connected).toBe(false);
    await vi.advanceTimersByTimeAsync(3000);
    expect(FakeSocket.all.length).toBeGreaterThan(1); // ลองต่อแล้วค้าง
    FakeSocket.net = true;
    win.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(100);
    expect(link.connected).toBe(true);
    // สายเก่าที่ค้างอยู่ไม่ทำให้สายใหม่หลุด
    const n = FakeSocket.all.length;
    FakeSocket.all[n - 2]!.onclose?.({ code: 1006 });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(link.connected).toBe(true);
    expect(FakeSocket.all).toHaveLength(n);
    link.close();
  });

  it('เปลี่ยนจาก Wi-Fi เป็นเน็ตมือถือ: สายเดิมตาย = ต่อใหม่ภายใน 4 วิ · ไม่ตาย = ใช้ต่อ', async () => {
    const { link, states } = await start();
    conn.type = 'cellular';
    conn.dispatchEvent(new Event('change'));
    await vi.advanceTimersByTimeAsync(4000);
    expect(states).toEqual([true]);
    FakeSocket.all[0]!.alive = false;
    conn.type = 'wifi';
    conn.dispatchEvent(new Event('change'));
    await vi.advanceTimersByTimeAsync(4000);
    expect(states).toEqual([true, false, true]);
    link.close();
  });
});

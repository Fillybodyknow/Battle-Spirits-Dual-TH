import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Transport } from './transport';

/** transport จำลอง: เก็บค่าใน Map แล้วแจ้งผู้ฟัง path เดียวกัน (ปิงของทุกที่นั่งอยู่ใต้ rooms/<code>/pings) */
function fakeTransport() {
  const data = new Map<string, unknown>();
  const watchers = new Map<string, ((v: unknown) => void)[]>();
  const snapshot = (path: string) => {
    const out: Record<string, unknown> = {};
    for (const [k, v] of data) if (k.startsWith(`${path}/`)) out[k.slice(path.length + 1)] = v;
    return out;
  };
  const notify = (path: string) => {
    for (const [w, cbs] of watchers) if (path.startsWith(`${w}/`)) for (const cb of cbs) cb(snapshot(w));
  };
  const t = {
    watchPath(path: string, cb: (v: unknown) => void) {
      watchers.set(path, [...(watchers.get(path) ?? []), cb]);
      return () => watchers.set(path, (watchers.get(path) ?? []).filter((x) => x !== cb));
    },
    async setPath(path: string, value: unknown) {
      data.set(path, value);
      notify(path);
    },
    async removePath(path: string) {
      data.delete(path);
      notify(path);
    },
    async removeOnDisconnect() {},
  };
  return { t: t as unknown as Transport, data };
}

describe('ปิง: การแตะหน้าจอ (AfkWatch)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', new EventTarget());
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('แตะหน้าจอ = a ในปิงเพิ่ม → อีกเครื่องเห็น activeAt ของที่นั่งนั้น', async () => {
    const { startNet, useNet } = await import('./net');
    const { t, data } = fakeTransport();
    // เครื่องนี้ = p2 (ฟังปิงของ p1) · ปิงของ p1 เขียนตรงลง transport
    const stop = startNet(t, 'ROOM', 'p2');
    await t.setPath('rooms/ROOM/pings/p1', { ms: 10, n: 1, a: 0 });
    expect(useNet.getState().peers.p1?.activeAt).toBeUndefined();
    await t.setPath('rooms/ROOM/pings/p1', { ms: 10, n: 2, a: 0 });
    expect(useNet.getState().peers.p1?.activeAt).toBeUndefined();
    await t.setPath('rooms/ROOM/pings/p1', { ms: 10, n: 3, a: 1 });
    expect(useNet.getState().peers.p1?.activeAt).toBeGreaterThan(0);
    // ปิงของเครื่องนี้: แตะหน้าจอแล้ว a เพิ่มในรอบถัดไป
    const mine = () => data.get('rooms/ROOM/pings/p2') as { a: number };
    await vi.advanceTimersByTimeAsync(3000);
    const before = mine().a;
    window.dispatchEvent(new Event('pointerdown'));
    await vi.advanceTimersByTimeAsync(3000);
    expect(mine().a).toBe(before + 1);
    // ไม่แตะ = a เท่าเดิม
    await vi.advanceTimersByTimeAsync(3000);
    expect(mine().a).toBe(before + 1);
    stop();
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../src/http';
import server, { handle } from '../src/worker';
import { fakeD1 } from './d1';

const KEY = 'test-admin-key-long-enough-0123';
const WEB = 'https://web.test';
let env: Env;
beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal('caches', {
    default: {
      match: async (k: string) => (kept.has(k) ? new Response(kept.get(k)) : undefined),
      put: async (k: string, r: Response) => void kept.set(k, await r.text()),
      delete: async (k: string) => kept.delete(k),
    },
  });
  env = { DB: fakeD1(), PUBLIC_URL: 'https://api.test', APP_ORIGINS: WEB, ANNOUNCE_ADMIN_KEY: KEY, REPORT_WEBHOOK_BUG: 'https://discord.com/api/webhooks/x' } as unknown as Parameters<typeof handle>[1];
});
afterEach(() => vi.unstubAllGlobals());

const announce = (method: string, o: { key?: string; body?: unknown; origin?: string } = {}) =>
  new Request('https://api.test/api/announce', {
    method,
    headers: { origin: o.origin ?? WEB, ...(o.key ? { 'x-admin-key': o.key } : {}) },
    ...(o.body ? { body: JSON.stringify(o.body) } : {}),
  });
const run = (req: Request, http?: typeof fetch) => handle(req, env as Parameters<typeof handle>[1], http);
const DOC = { maintenance: null, items: [{ id: 'a', bar: true, title: { th: 'ทดสอบ' }, body: { th: 'ข้อความ' } }] };
const read = async () => ((await (await run(announce('GET'))).json()) as { doc: { items: { id: string }[] } }).doc.items.map((x) => x.id);

describe('ป้ายประกาศ', () => {
  it('ไม่ต้องล็อกอินก็อ่านได้ · บันทึกได้เฉพาะคนมีรหัส แล้วเห็นทันที', async () => {
    expect(await read()).toEqual([]);
    expect((await run(announce('POST'))).status).toBe(401);
    expect((await run(announce('POST', { key: KEY }))).status).toBe(204);
    expect((await run(announce('PUT', { key: 'wrong', body: DOC }))).status).toBe(401);
    expect(await read()).toEqual([]);
    expect((await run(announce('PUT', { key: KEY, body: DOC }))).status).toBe(200);
    expect(await read()).toEqual(['a']);
    // บันทึกทับของเดิม
    expect((await run(announce('PUT', { key: KEY, body: { maintenance: null, items: [] } }))).status).toBe(200);
    expect(await read()).toEqual([]);
  });
  it('เว็บอื่นสั่งบันทึกไม่ได้ · เบราว์เซอร์ยอมให้หน้าเว็บเราส่งรหัสข้ามโดเมน', async () => {
    expect((await run(announce('PUT', { key: KEY, body: DOC, origin: 'https://evil.test' }))).status).toBe(403);
    const pre = await server.fetch(announce('OPTIONS'), env as Parameters<typeof handle>[1]);
    expect([pre.status, pre.headers.get('access-control-allow-headers')]).toEqual([204, 'content-type, x-admin-key']);
  });
});

describe('แจ้งปัญหา', () => {
  const report = async (o: { origin?: string; size?: string; kind?: string } = {}) => {
    const form = new FormData();
    form.append('report', JSON.stringify({ kind: o.kind ?? 'bug', text: 'จอดำ', player: 'ก' }));
    form.append('game', new Blob(['{}'], { type: 'application/json' }), 'game-state.json');
    const r = new Request('https://api.test/api/report', { method: 'POST', body: form });
    const body = await r.arrayBuffer();
    return new Request(r.url, { method: 'POST', body, headers: { 'content-type': r.headers.get('content-type')!, 'content-length': o.size ?? String(body.byteLength), origin: o.origin ?? WEB, 'cf-connecting-ip': '1.1.1.1' } });
  };
  it('ส่งเข้า Discord โดยไม่ต้องล็อกอิน · ส่งถี่ = 429 · ใหญ่เกิน / เว็บอื่น / ยังไม่ตั้ง webhook = ไม่ส่ง', async () => {
    const http = vi.fn<typeof fetch>(async () => new Response('{}'));
    expect((await run(await report({ origin: 'https://evil.test' }), http)).status).toBe(403);
    expect((await run(await report({ size: '99999999' }), http)).status).toBe(413);
    expect((await run(await report({ kind: 'card' }), http)).status).toBe(503);
    expect(http).not.toHaveBeenCalled();
    expect((await run(await report(), http)).status).toBe(200);
    const sent = http.mock.calls[0]![1]!.body as FormData;
    expect(String(sent.get('payload_json'))).toContain('จอดำ');
    expect((sent.get('files[0]') as File).name).toBe('game-state.json');
    expect((await run(await report(), http)).status).toBe(429);
    expect(http).toHaveBeenCalledTimes(1);
  });
});

import { describe, expect, it } from 'vitest';
import { handleReport, MAX_GAME, type RateStore, type ReportEnv } from './report';

const HOOK = 'https://discord.com/api/webhooks/1/secret';
const env: ReportEnv = { REPORT_WEBHOOK_BUG: HOOK, REPORT_WEBHOOK_CARD: HOOK };
const rate = (): RateStore => {
  const m = new Set<string>();
  return { recent: async (ip) => m.has(ip), mark: async (ip) => void m.add(ip) };
};
const form = (report: object, files: Record<string, string> = {}) => {
  const f = new FormData();
  f.append('report', JSON.stringify(report));
  for (const [k, v] of Object.entries(files)) f.append(k, new Blob([v]), k);
  return f;
};
/** Discord จำลอง: ตอบ status ตามลำดับ */
const discord = (...status: number[]) => {
  const calls: { url: string; body: FormData; payload: Record<string, any> }[] = [];
  const send = (async (url: string, init: RequestInit) => {
    const body = init.body as FormData;
    calls.push({ url, body, payload: JSON.parse(String(body.get('payload_json'))) });
    return new Response('', { status: status[calls.length - 1] ?? 200 });
  }) as unknown as typeof fetch;
  return { calls, send };
};

describe('แจ้งปัญหา → Discord', () => {
  it('ส่งเข้าห้องตามประเภท พร้อมแท็กและไฟล์แนบ · ปิด @ ทุกแบบ', async () => {
    const d = discord();
    const res = await handleReport(env, form({ kind: 'bug', text: 'จอค้าง @everyone\nรายละเอียด', player: 'A', version: '1', mobile: true, online: true, embeds: ['x'] }, { game: '{}', crash: 'boom' }), 'ip', rate(), d.send);
    expect(res.status).toBe(200);
    expect(d.calls).toHaveLength(1);
    const { payload, body } = d.calls[0]!;
    expect(payload.allowed_mentions).toEqual({ parse: [] });
    expect(payload.thread_name).toBe('[แจ้งบั๊ก] จอค้าง @everyone');
    expect(payload.applied_tags).toHaveLength(3);
    expect(payload.embeds).toHaveLength(1);
    expect((body.get('files[0]') as File).name).toBe('game-state.json');
    expect((body.get('files[1]') as File).name).toBe('crash.txt');
  });
  it('แท็กใช้ไม่ได้ / ไม่ใช่ห้อง Forum = ส่งซ้ำแบบลดรูป', async () => {
    const d = discord(400, 400, 200);
    expect((await handleReport(env, form({ kind: 'card', text: 'x' }), 'ip', rate(), d.send)).status).toBe(200);
    expect(d.calls.map((c) => [!!c.payload.applied_tags, !!c.payload.thread_name])).toEqual([[true, true], [false, true], [false, false]]);
  });
  it('ถี่เกิน / ข้อมูลผิด / ไฟล์ใหญ่ / ยังไม่ตั้งค่า = ไม่ส่ง', async () => {
    const d = discord();
    const r = rate();
    const go = (f: FormData | null) => handleReport(env, f, 'ip', r, d.send).then((x) => x.status);
    expect(await go(null)).toBe(400);
    expect(await go(form({ kind: 'toString', text: 'x' }))).toBe(400);
    expect(await go(form({ kind: 'bug', text: '  ' }))).toBe(400);
    expect(await go(form({ kind: 'idea', text: 'x' }))).toBe(503);
    expect(await go(form({ kind: 'bug', text: 'x' }, { game: 'a'.repeat(MAX_GAME + 1) }))).toBe(413);
    expect(d.calls).toHaveLength(0);
    expect(await go(form({ kind: 'bug', text: 'x' }))).toBe(200);
    expect(await go(form({ kind: 'bug', text: 'x' }))).toBe(429);
    expect(d.calls).toHaveLength(1);
  });
  it('ส่งไม่สำเร็จ = ไม่เปิดเผย URL ของ webhook', async () => {
    const fail = (async () => {
      throw new Error(`fetch ${HOOK} failed`);
    }) as unknown as typeof fetch;
    const res = await handleReport(env, form({ kind: 'bug', text: 'x' }), 'ip', rate(), fail);
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain('secret');
  });
});

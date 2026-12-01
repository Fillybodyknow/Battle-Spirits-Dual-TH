import { describe, expect, it } from 'vitest';
import { createDonation, donationStatus, handleWebhook, cleanText, escapeMd, MIN_THB } from './donate';

const HOOK = 'https://discord.test/hook';
const env = { OMISE_SECRET_KEY: 'skey_test_x', DISCORD_DONATE_WEBHOOK: HOOK };
const ID = 'chrg_test_5abcdefghij12345';

/** Omise + Discord จำลอง: เก็บรายการไว้ในหน่วยความจำ */
function mock(initial?: Record<string, unknown>) {
  const charges: Record<string, Record<string, unknown>> = {};
  if (initial) charges[ID] = initial;
  const calls: { url: string; method: string; body: string; auth: string }[] = [];
  const f = async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    const body = init.body ? String(init.body) : '';
    calls.push({ url, method, body, auth: String((init.headers as Record<string, string>)?.authorization ?? '') });
    if (url === HOOK) return new Response(null, { status: 204 });
    if (url === 'https://api.omise.co/charges' && method === 'POST') {
      const p = new URLSearchParams(body);
      const c = {
        object: 'charge',
        id: ID,
        status: 'pending',
        amount: Number(p.get('amount')),
        currency: 'thb',
        livemode: false,
        expires_at: '2026-12-02T00:00:00Z',
        metadata: { name: p.get('metadata[name]'), anonymous: p.get('metadata[anonymous]'), message: p.get('metadata[message]') },
        source: { scannable_code: { image: { download_uri: 'https://api.omise.co/qr.svg' } } },
      };
      charges[ID] = c;
      return Response.json(c);
    }
    const m = /^https:\/\/api\.omise\.co\/charges\/(.+)$/.exec(url);
    if (m) {
      const c = charges[decodeURIComponent(m[1]!)];
      if (!c) return Response.json({ object: 'error' }, { status: 404 });
      if (method === 'PATCH') {
        const meta: Record<string, string> = {};
        for (const [k, v] of new URLSearchParams(body)) meta[k.slice(9, -1)] = v;
        c.metadata = meta;
      }
      return Response.json(c);
    }
    return new Response('?', { status: 500 });
  };
  return { f, calls, charges };
}

describe('รับสนับสนุนผ่าน Omise', () => {
  it('สร้างรายการ: ยอดเป็นสตางค์ + QR + ชื่อ/ข้อความทำความสะอาดแล้ว', async () => {
    const m = mock();
    const res = await createDonation(env, { amount: 50, name: '  ทามาโมะ\nครอส ', message: 'สู้ ๆ', anonymous: false }, m.f);
    const data = (await res.json()) as { id: string; qr: string; test: boolean };
    expect(res.status).toBe(200);
    expect(data).toMatchObject({ id: ID, qr: 'https://api.omise.co/qr.svg', test: true });
    const p = new URLSearchParams(m.calls[0]!.body);
    expect(p.get('amount')).toBe('5000');
    expect(p.get('source[type]')).toBe('promptpay');
    expect(p.get('metadata[name]')).toBe('ทามาโมะ ครอส');
    expect(m.calls[0]!.auth).toBe('Basic ' + btoa('skey_test_x:'));
  });

  it('ยอดผิด / ไม่ได้ตั้งคีย์ = ไม่เรียก Omise', async () => {
    const m = mock();
    expect((await createDonation(env, { amount: MIN_THB - 1 }, m.f)).status).toBe(400);
    expect((await createDonation(env, { amount: 25.5 }, m.f)).status).toBe(400);
    expect((await createDonation({}, { amount: 50 }, m.f)).status).toBe(503);
    expect(m.calls).toHaveLength(0);
  });

  it('ไม่ประสงค์ออกนาม: ไม่ส่งชื่อไป Omise', async () => {
    const m = mock();
    await createDonation(env, { amount: 20, name: 'ลับ', anonymous: true }, m.f);
    expect(new URLSearchParams(m.calls[0]!.body).get('metadata[name]')).toBe('');
  });

  it('webhook: ถาม Omise ซ้ำ · จ่ายสำเร็จ = โพสต์ Discord ครั้งเดียว แม้ webhook + หน้าเว็บมาซ้ำ', async () => {
    const m = mock({ object: 'charge', id: ID, status: 'successful', amount: 10000, currency: 'thb', livemode: false, metadata: { name: 'ทามาโมะ', anonymous: '0', message: '' } });
    await handleWebhook(env, { key: 'charge.complete', data: { id: ID, status: 'successful' } }, m.f);
    await handleWebhook(env, { key: 'charge.complete', data: { id: ID } }, m.f);
    const r = await donationStatus(env, ID, m.f);
    expect(await r.json()).toEqual({ status: 'successful' });
    const posts = m.calls.filter((c) => c.url === HOOK);
    expect(posts).toHaveLength(1);
    const payload = JSON.parse(posts[0]!.body);
    expect(payload.allowed_mentions).toEqual({ parse: [] });
    expect(payload.embeds[0].description).toContain('คุณทามาโมะ');
    expect(payload.embeds[0].description).toContain('100 บาท');
    expect(payload.embeds[0].footer.text).toContain('โหมดทดสอบ');
  });

  it('webhook ปลอม (บอกว่าสำเร็จ แต่ Omise บอกว่ายังรอจ่าย) = ไม่โพสต์', async () => {
    const m = mock({ object: 'charge', id: ID, status: 'pending', amount: 2000, currency: 'thb', livemode: false, metadata: {} });
    const res = await handleWebhook(env, { key: 'charge.complete', data: { id: ID, status: 'successful' } }, m.f);
    expect(res.status).toBe(200);
    expect(m.calls.filter((c) => c.url === HOOK)).toHaveLength(0);
  });

  it('รหัสรายการแปลก ๆ = ไม่เรียก Omise', async () => {
    const m = mock();
    expect((await donationStatus(env, '../charges', m.f)).status).toBe(400);
    await handleWebhook(env, { key: 'charge.complete', data: { id: 'x/../y' } }, m.f);
    expect(m.calls).toHaveLength(0);
  });

  it('ทำความสะอาดข้อความ', () => {
    expect(cleanText('a\u0000b\n\nc', 10)).toBe('a b c');
    expect(cleanText('x'.repeat(50), 5)).toBe('xxxxx');
    expect(escapeMd('**@everyone**')).toBe('\\*\\*@everyone\\*\\*');
  });
});

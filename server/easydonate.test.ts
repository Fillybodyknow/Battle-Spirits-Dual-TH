import { describe, expect, it } from 'vitest';
import { handleEasyDonate, parseDonation, sameSecret, type SeenStore } from './easydonate';

const env = { EASYDONATE_WEBHOOK_KEY: 'secret-123', GITHUB_DISPATCH_TOKEN: 'gh-token' };
const sample = { referenceNo: 'EZDN-ABC123456', channelName: 'TRUEWALLET_ANGPAO', donatorName: 'คุณผู้มีใจใส', donateMessage: 'สู้ ๆ นะครับ', amount: 1000, time: '2024-01-15T10:30:00.000Z' };

function memSeen(): SeenStore & { set: Set<string> } {
  const set = new Set<string>();
  return { set, has: async (r) => set.has(r), add: async (r) => void set.add(r) };
}
function fakeFetch(status = 204) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const f = async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    return new Response(null, { status });
  };
  return { f, calls };
}

describe('EasyDonate webhook → GitHub Actions', () => {
  it('รหัสถูก + ข้อมูลครบ = สั่ง workflow donate-card.yml บน main พร้อมข้อมูลโดเนท (inputs เป็น string)', async () => {
    const { f, calls } = fakeFetch();
    const res = await handleEasyDonate(env, 'secret-123', sample, memSeen(), f);
    expect(res.status).toBe(200);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe('https://api.github.com/repos/Fillybodyknow/Battle-Spirits-Dual-TH/actions/workflows/donate-card.yml/dispatches');
    expect((calls[0]!.init!.headers as Record<string, string>).authorization).toBe('Bearer gh-token');
    const body = JSON.parse(calls[0]!.init!.body as string);
    expect(body.ref).toBe('main');
    expect(body.inputs).toEqual({ referenceNo: 'EZDN-ABC123456', name: 'คุณผู้มีใจใส', amount: '1000', message: 'สู้ ๆ นะครับ', time: '2024-01-15T10:30:00.000Z' });
  });

  it('รหัสผิด / ไม่มีรหัส = 401 ไม่สั่งอะไร', async () => {
    const { f, calls } = fakeFetch();
    expect((await handleEasyDonate(env, 'wrong', sample, memSeen(), f)).status).toBe(401);
    expect((await handleEasyDonate(env, null, sample, memSeen(), f)).status).toBe(401);
    expect(calls).toHaveLength(0);
  });

  it('ยังไม่ตั้งค่า Secret = 503', async () => {
    const { f } = fakeFetch();
    expect((await handleEasyDonate({}, 'secret-123', sample, memSeen(), f)).status).toBe(503);
  });

  it('เลขอ้างอิงเดิมส่งซ้ำ = ไม่โพสต์ซ้ำ', async () => {
    const { f, calls } = fakeFetch();
    const seen = memSeen();
    await handleEasyDonate(env, 'secret-123', sample, seen, f);
    const again = await handleEasyDonate(env, 'secret-123', sample, seen, f);
    expect(await again.json()).toMatchObject({ duplicate: true });
    expect(calls).toHaveLength(1);
  });

  it('สั่ง workflow ไม่สำเร็จ = 502 และไม่จดว่าส่งแล้ว (ส่งใหม่ได้)', async () => {
    const { f } = fakeFetch(401);
    const seen = memSeen();
    expect((await handleEasyDonate(env, 'secret-123', sample, seen, f)).status).toBe(502);
    expect(seen.set.size).toBe(0);
  });

  it('ข้อมูลไม่ครบ / จำนวนเงินผิด = 400', async () => {
    const { f } = fakeFetch();
    expect((await handleEasyDonate(env, 'secret-123', { ...sample, amount: 0 }, memSeen(), f)).status).toBe(400);
    expect((await handleEasyDonate(env, 'secret-123', { ...sample, referenceNo: '' }, memSeen(), f)).status).toBe(400);
    expect((await handleEasyDonate(env, 'secret-123', null, memSeen(), f)).status).toBe(400);
  });

  it('ทำความสะอาดข้อความ: ตัดขึ้นบรรทัด/อักขระควบคุม ตัดความยาว · ไม่มีชื่อ = ผู้ไม่ประสงค์ออกนาม', () => {
    const d = parseDonation({ ...sample, donatorName: '', donateMessage: 'บรรทัด1\nบรรทัด2\u0007' + 'ก'.repeat(400) })!;
    expect(d.name).toBe('ผู้ไม่ประสงค์ออกนาม');
    expect(d.message.startsWith('บรรทัด1 บรรทัด2')).toBe(true);
    expect(Array.from(d.message).length).toBeLessThanOrEqual(255);
  });

  it('เทียบรหัสลับ', () => {
    expect(sameSecret('abc', 'abc')).toBe(true);
    expect(sameSecret('abc', 'abd')).toBe(false);
    expect(sameSecret('abc', 'abcd')).toBe(false);
  });
});

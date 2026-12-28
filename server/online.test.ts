import { describe, expect, it, vi } from 'vitest';
import { getOnline, type OnlineCache } from './online';

const RSA = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
const { privateKey, publicKey } = (await crypto.subtle.generateKey({ ...RSA, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['sign', 'verify'])) as CryptoKeyPair;
const pem = `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...new Uint8Array((await crypto.subtle.exportKey('pkcs8', privateKey)) as ArrayBuffer)))}\n-----END PRIVATE KEY-----\n`;
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const env = {
  FIREBASE_VIEWER_KEY: JSON.stringify({ client_email: 'viewer@test', private_key: pem }),
  FIREBASE_DATABASE_URL: 'https://db.test/',
};
const memCache = (): OnlineCache => {
  let v: string | null = null;
  return { get: async () => v, set: async (b) => void (v = b) };
};
const google = (presence: unknown, status = 200) =>
  vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes('oauth2')) {
      const jwt = new URLSearchParams(String(init!.body)).get('assertion')!;
      const [h, p, sig] = jwt.split('.');
      expect(await crypto.subtle.verify(RSA, publicKey, unb64(sig!), new TextEncoder().encode(`${h}.${p}`))).toBe(true);
      return new Response(JSON.stringify({ access_token: 'tok' }));
    }
    expect(url).toBe('https://db.test/presence.json?shallow=true');
    expect(init!.headers).toEqual({ authorization: 'Bearer tok' });
    return new Response(JSON.stringify(presence), { status });
  });
const read = async (r: Response) => (await r.json()) as { n: number | null };

describe('จำนวนผู้เล่นออนไลน์', () => {
  it('นับจาก presence · ภายในอายุแคชไม่อ่าน Firebase ซ้ำ', async () => {
    const f = google({ a: true, b: true, c: true });
    const cache = memCache();
    expect(await read(await getOnline(env, cache, f as never))).toEqual({ n: 3 });
    expect(await read(await getOnline(env, cache, f as never))).toEqual({ n: 3 });
    expect(f).toHaveBeenCalledTimes(2);
  });
  it('ไม่มีใครออนไลน์ = 0', async () => {
    expect(await read(await getOnline(env, memCache(), google(null) as never))).toEqual({ n: 0 });
  });
  it('ยังไม่ตั้งค่า / อ่านไม่ได้ / กุญแจผิดรูปแบบ = null และไม่พิมพ์กุญแจ', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const f = google({}, 401);
    expect(await read(await getOnline({}, memCache(), f as never))).toEqual({ n: null });
    expect(f).not.toHaveBeenCalled();
    expect(await read(await getOnline(env, memCache(), f as never))).toEqual({ n: null });
    expect(await read(await getOnline({ ...env, FIREBASE_VIEWER_KEY: 'SECRET-TEXT' }, memCache(), f as never))).toEqual({ n: null });
    expect(JSON.stringify(err.mock.calls)).not.toContain('SECRET-TEXT');
    err.mockRestore();
  });
});

/**
 * ที่อยู่ของเซิร์ฟเวอร์เกม (apps/server บน Cloudflare)
 *  - เว็บจริง: ตั้ง VITE_SERVER_URL ตอน build (ยังไม่ตั้ง = ใช้ Firebase แบบเดิม)
 *  - dev server: เปิดด้วย ?online=cf → /srv ถูกส่งต่อไปเซิร์ฟเวอร์ในเครื่อง (vite.config.ts · npm run dev -w @bs/server)
 */
const fromEnv = import.meta.env.VITE_SERVER_URL as string | undefined;
const devCf = import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).get('online') === 'cf';
export const SERVER_URL: string | null = (devCf ? '/srv' : fromEnv?.replace(/\/$/, '')) || null;

/** API ของเว็บ (ประกาศ / แจ้งปัญหา): เซิร์ฟเวอร์ใหม่ · ยังไม่ตั้ง = Pages Functions ของเว็บเดิม */
export const siteApi = (name: 'announce' | 'report'): string => (SERVER_URL ? `${SERVER_URL}/api/${name}` : `${import.meta.env.BASE_URL}api/${name}`);

/** เซิร์ฟเวอร์ตอบว่าทำไม่ได้ (code = รหัสจาก apps/server) · ต่อไม่ได้เลย = code 'OFFLINE' */
export class ServerError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code);
  }
}

export async function serverCall<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(SERVER_URL + path, {
      method,
      credentials: 'include',
      signal: AbortSignal.timeout(15_000),
      ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new ServerError('OFFLINE', 0);
  }
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || data === null) throw new ServerError(data?.error ?? 'BAD_ANSWER', res.status);
  return data;
}

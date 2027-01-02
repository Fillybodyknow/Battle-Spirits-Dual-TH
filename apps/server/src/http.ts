/** ของใช้ร่วมของ API: ตัวแปรระบบ, ฐานข้อมูล, คำตอบ JSON, CORS, คุกกี้ */

/** Cloudflare D1 เท่าที่ใช้ (ไม่ลง @cloudflare/workers-types เพิ่ม) */
export interface D1Statement {
  bind(...v: (string | number | null)[]): D1Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}
export interface D1 {
  prepare(sql: string): D1Statement;
  batch(list: D1Statement[]): Promise<unknown>;
}
export interface Env {
  DB: D1;
  /** ที่อยู่ของเซิร์ฟเวอร์นี้ที่เบราว์เซอร์เห็น (OAuth ส่งผู้เล่นกลับมาที่นี่) เช่น https://api.battle-eternal-duel.app */
  PUBLIC_URL: string;
  /** หน้าเว็บที่เรียกได้ (คั่นด้วยจุลภาค) */
  APP_ORIGINS: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  DISCORD_CLIENT_ID?: string;
  DISCORD_CLIENT_SECRET?: string;
  /** รหัสหน้าแอดมินป้ายประกาศ (?admin=announce) */
  ANNOUNCE_ADMIN_KEY?: string;
  /** Webhook ห้องแจ้งปัญหาใน Discord */
  REPORT_WEBHOOK_BUG?: string;
  REPORT_WEBHOOK_CARD?: string;
  REPORT_WEBHOOK_IDEA?: string;
  /** ตัวนับคำขอต่อ IP ของ Cloudflare (wrangler.toml ratelimits · นับแยกแต่ละศูนย์ข้อมูล) */
  LIMIT?: { limit(o: { key: string }): Promise<{ success: boolean }> };
  /** '1' = ทดสอบในเครื่อง: มีบัญชีทดสอบ + สร้างห้องเองได้ */
  DEV_OPEN?: string;
}

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });
export const fail = (status: number, error: string): Response => json({ error }, status);

export const isDev = (env: Env): boolean => env.DEV_OPEN === '1';
export const allowedOrigin = (env: Env, origin: string | null): origin is string => !!origin && env.APP_ORIGINS.split(',').some((o) => o.trim() === origin);

export function withCors(env: Env, req: Request, res: Response): Response {
  const origin = req.headers.get('origin');
  if (res.status === 101) return res;
  const out = new Response(res.body, res);
  out.headers.append('vary', 'Origin');
  if (allowedOrigin(env, origin)) {
    out.headers.set('access-control-allow-origin', origin);
    out.headers.set('access-control-allow-credentials', 'true');
    out.headers.set('access-control-allow-methods', 'GET, POST, PUT, DELETE');
    out.headers.set('access-control-allow-headers', 'content-type, x-admin-key');
    out.headers.set('access-control-max-age', '86400');
  }
  return out;
}

const secure = (env: Env): boolean => env.PUBLIC_URL.startsWith('https:');
/** __Host- = เบราว์เซอร์บังคับ Secure + ไม่แชร์ข้ามโดเมนย่อย (ใช้ได้เฉพาะ https) */
const cookieName = (env: Env, name: string): string => (secure(env) ? `__Host-${name}` : name);
export function readCookie(env: Env, req: Request, name: string): string | null {
  const key = `${cookieName(env, name)}=`;
  for (const part of (req.headers.get('cookie') ?? '').split(';')) if (part.trim().startsWith(key)) return part.trim().slice(key.length);
  return null;
}
export const setCookie = (env: Env, name: string, value: string, maxAge: number): string =>
  `${cookieName(env, name)}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure(env) ? '; Secure' : ''}`;

export const b64url = (b: Uint8Array): string => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const randomToken = (bytes = 32): string => b64url(crypto.getRandomValues(new Uint8Array(bytes)));
export const sha256 = async (s: string): Promise<string> => b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));

/** อ่าน JSON แบบจำกัดขนาด (ไม่ใช่ object / ใหญ่เกิน = null) */
export async function readJson(req: Request, max: number): Promise<Record<string, unknown> | null> {
  if (Number(req.headers.get('content-length') ?? 0) > max) return null;
  const text = await req.text();
  if (text.length > max) return null;
  try {
    const v = JSON.parse(text) as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

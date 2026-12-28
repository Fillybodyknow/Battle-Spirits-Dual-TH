/**
 * จำนวนผู้เล่นออนไลน์ (เจ้าของโปรเจกต์ 2026-12-28) · ใช้จาก functions/api/online.ts
 *
 * GET /api/online → { n }   n = จำนวนบัญชีใน `presence` ของ Realtime Database (null = ยังไม่ได้ตั้งค่า / อ่านไม่ได้ = หน้าเว็บไม่แสดง)
 *
 * นับที่เซิร์ฟเวอร์ (ไม่ให้ทุกเครื่องอ่าน presence เอง): Firebase แผน Blaze คิดเงินตามข้อมูลที่ดาวน์โหลด + ไม่เปิดเผยรายชื่อ uid
 * คำตอบเก็บใน Cache API 60 วิต่อ colo (อ่านไม่ได้ก็เก็บ = ไม่ยิง Firebase ซ้ำ)
 *
 * ตั้งค่าใน Cloudflare Pages:
 *   FIREBASE_VIEWER_KEY    (Secret)  ไฟล์ JSON ของ service account ที่มีสิทธิ์ "Firebase Realtime Database Viewer" อย่างเดียว (อ่านได้ แก้ไม่ได้)
 *   FIREBASE_DATABASE_URL            ค่าเดียวกับ VITE_FIREBASE_DATABASE_URL
 */
export interface OnlineEnv {
  FIREBASE_VIEWER_KEY?: string;
  FIREBASE_DATABASE_URL?: string;
}
/** แคชคำตอบ (บน Cloudflare = Cache API · เทสต์ = ตัวแปร) */
export interface OnlineCache {
  get(): Promise<string | null>;
  set(body: string): Promise<void>;
}

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email';

const b64url = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const text = (s: string) => new TextEncoder().encode(s);

/** JWT ที่ลงชื่อด้วยกุญแจของ service account (แลกเป็น access token ของ Google) */
export async function signJwt(email: string, pem: string, now: number): Promise<string> {
  const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const iat = Math.floor(now / 1000);
  const body = `${b64url(text(JSON.stringify({ alg: 'RS256', typ: 'JWT' })))}.${b64url(text(JSON.stringify({ iss: email, scope: SCOPE, aud: TOKEN_URL, iat, exp: iat + 600 })))}`;
  return `${body}.${b64url(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, text(body))))}`;
}

async function countOnline(env: OnlineEnv, f: typeof fetch, now: number): Promise<number | null> {
  if (!env.FIREBASE_VIEWER_KEY || !env.FIREBASE_DATABASE_URL) return null;
  try {
    const key = JSON.parse(env.FIREBASE_VIEWER_KEY) as { client_email: string; private_key: string };
    const tr = await f(TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: await signJwt(key.client_email, key.private_key, now) }).toString(),
    });
    if (!tr.ok) throw new Error(`token ${tr.status}`);
    const { access_token } = (await tr.json()) as { access_token: string };
    // shallow = ได้แค่รายชื่อคีย์ ไม่โหลดข้อมูลข้างใน
    const r = await f(`${env.FIREBASE_DATABASE_URL.replace(/\/+$/, '')}/presence.json?shallow=true`, { headers: { authorization: `Bearer ${access_token}` } });
    if (!r.ok) throw new Error(`presence ${r.status}`);
    return Object.keys(((await r.json()) as Record<string, true> | null) ?? {}).length;
  } catch (e) {
    // ห้ามพิมพ์กุญแจ: ข้อความ error ของ JSON.parse อาจมีเนื้อหากุญแจติดมา
    console.error('online count failed', e instanceof SyntaxError ? 'bad FIREBASE_VIEWER_KEY' : e instanceof Error ? e.message : '');
    return null;
  }
}

export async function getOnline(env: OnlineEnv, cache: OnlineCache, f: typeof fetch = fetch, now = Date.now()): Promise<Response> {
  let body = await cache.get();
  if (!body) {
    body = JSON.stringify({ n: await countOnline(env, f, now) });
    await cache.set(body);
  }
  return new Response(body, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}

/**
 * รูปที่ผู้โดเนทอัปโหลดเองสำหรับใบขอบคุณ (ไม่ใช่รูปโปรไฟล์ในเกม · เจ้าของโปรเจกต์เลือก)
 * เก็บใน Cloudflare R2 (binding `DONATE_IMAGES` ของโปรเจกต์ Pages) · ใช้จาก functions/api/donate-image/*
 *
 * POST /api/donate-image  (body = ไฟล์ภาพ: หน้า /donate/ ย่อ/ครอปเป็น 256×256 JPEG ในเครื่องผู้ใช้ก่อนส่ง) → { id }
 * GET  /api/donate-image/<id> → ภาพ (scripts/donate-card/render.mjs ดึงไปใส่ใบขอบคุณ เมื่อข้อความมี #U-<id>)
 *
 * ไม่ต้องล็อกอิน (ผู้โดเนทอาจไม่มีบัญชี) → กันใช้เป็นที่ฝากไฟล์: รับเฉพาะ JPEG/PNG/WebP (ตรวจ magic bytes) ไม่เกิน MAX_BYTES
 * + อัปโหลดได้ครั้งละ 1 รูป/นาที/IP · รหัสสุ่มเดาไม่ได้ · รูปไม่เหมาะสม = ลบโพสต์ใน Discord + ลบไฟล์ใน R2 (แนะนำตั้ง lifecycle ลบอัตโนมัติ)
 */

/** ส่วนของ R2Bucket ที่ใช้ (ไม่ต้องลง @cloudflare/workers-types ทั้งชุด) */
export interface ImageBucket {
  put(key: string, value: ArrayBuffer | Uint8Array, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer>; httpMetadata?: { contentType?: string } } | null>;
}
export interface DonateImageEnv {
  DONATE_IMAGES?: ImageBucket;
}
/** จำกัดความถี่ต่อ IP (บน Cloudflare = Cache API · เทสต์ = Map) */
export interface RateStore {
  recent(ip: string): Promise<boolean>;
  mark(ip: string): Promise<void>;
}

export const MAX_BYTES = 300 * 1024;
/** รหัสรูป = 12 ตัว a-z0-9 · ในข้อความโดเนทเขียนเป็น #U-<id> */
export const IMAGE_ID = /^[a-z0-9]{12}$/;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}

/** ชนิดภาพจาก magic bytes (ไม่เชื่อ content-type ที่ส่งมา) */
export function imageType(b: Uint8Array): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b.length >= 12 && String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP') return 'image/webp';
  return null;
}

export function newImageId(rand: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  const abc = 'abcdefghijklmnopqrstuvwxyz0123456789';
  return Array.from(rand(12), (x) => abc[x % abc.length]).join('');
}

export async function uploadImage(env: DonateImageEnv, body: ArrayBuffer, ip: string, rate: RateStore, id = newImageId()): Promise<Response> {
  if (!env.DONATE_IMAGES) return json({ error: 'ยังไม่เปิดระบบอัปโหลดรูป' }, 503);
  const bytes = new Uint8Array(body);
  if (bytes.length === 0) return json({ error: 'ไม่มีไฟล์' }, 400);
  if (bytes.length > MAX_BYTES) return json({ error: 'ไฟล์ใหญ่เกินไป' }, 413);
  const type = imageType(bytes);
  if (!type) return json({ error: 'รองรับเฉพาะไฟล์ภาพ JPEG / PNG / WebP' }, 415);
  if (await rate.recent(ip)) return json({ error: 'อัปโหลดถี่เกินไป รอสักครู่แล้วลองใหม่' }, 429);
  await env.DONATE_IMAGES.put(id, bytes, { httpMetadata: { contentType: type } });
  await rate.mark(ip);
  return json({ id });
}

export async function getImage(env: DonateImageEnv, id: string): Promise<Response> {
  if (!env.DONATE_IMAGES) return new Response('not configured', { status: 503 });
  if (!IMAGE_ID.test(id)) return new Response('bad id', { status: 400 });
  const obj = await env.DONATE_IMAGES.get(id);
  if (!obj) return new Response('not found', { status: 404 });
  return new Response(await obj.arrayBuffer(), {
    headers: { 'content-type': obj.httpMetadata?.contentType ?? 'image/jpeg', 'cache-control': 'public, max-age=3600', 'x-content-type-options': 'nosniff' },
  });
}

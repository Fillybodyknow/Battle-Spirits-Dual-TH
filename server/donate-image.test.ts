import { describe, expect, it } from 'vitest';
import { getImage, imageType, MAX_BYTES, newImageId, uploadImage, type ImageBucket, type RateStore } from './donate-image';

function memBucket(): ImageBucket & { data: Map<string, { bytes: Uint8Array; type?: string }> } {
  const data = new Map<string, { bytes: Uint8Array; type?: string }>();
  return {
    data,
    put: async (k, v, o) => void data.set(k, { bytes: new Uint8Array(v as ArrayBuffer), type: o?.httpMetadata?.contentType }),
    get: async (k) => {
      const x = data.get(k);
      return x ? { arrayBuffer: async () => x.bytes.slice().buffer, httpMetadata: { contentType: x.type } } : null;
    },
  };
}
function memRate(): RateStore {
  const s = new Set<string>();
  return { recent: async (ip) => s.has(ip), mark: async (ip) => void s.add(ip) };
}
const jpeg = () => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]).buffer;
const png = () => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]).buffer;

describe('อัปโหลดรูปใบขอบคุณโดเนท (R2)', () => {
  it('อัปโหลด JPEG ได้รหัส แล้วดึงกลับได้ชนิดเดิม', async () => {
    const env = { DONATE_IMAGES: memBucket() };
    const res = await uploadImage(env, jpeg(), '1.1.1.1', memRate(), 'abcdefghij12');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: 'abcdefghij12' });
    const g = await getImage(env, 'abcdefghij12');
    expect(g.status).toBe(200);
    expect(g.headers.get('content-type')).toBe('image/jpeg');
    expect(new Uint8Array(await g.arrayBuffer())[0]).toBe(0xff);
  });

  it('ไม่ใช่ไฟล์ภาพ (ตรวจจากเนื้อไฟล์ ไม่เชื่อชนิดที่ส่งมา) = 415 · ว่าง = 400 · ใหญ่เกิน = 413', async () => {
    const env = { DONATE_IMAGES: memBucket() };
    expect((await uploadImage(env, new TextEncoder().encode('<svg onload=alert(1)>').buffer, 'ip', memRate())).status).toBe(415);
    expect((await uploadImage(env, new ArrayBuffer(0), 'ip', memRate())).status).toBe(400);
    const big = new Uint8Array(MAX_BYTES + 1);
    big.set([0xff, 0xd8, 0xff]);
    expect((await uploadImage(env, big.buffer, 'ip', memRate())).status).toBe(413);
    expect(env.DONATE_IMAGES.data.size).toBe(0);
  });

  it('IP เดิมอัปโหลดซ้ำภายใน 1 นาที = 429 · IP อื่นได้', async () => {
    const env = { DONATE_IMAGES: memBucket() };
    const rate = memRate();
    expect((await uploadImage(env, png(), 'ip-a', rate)).status).toBe(200);
    expect((await uploadImage(env, png(), 'ip-a', rate)).status).toBe(429);
    expect((await uploadImage(env, png(), 'ip-b', rate)).status).toBe(200);
  });

  it('ยังไม่ผูก R2 = 503 · รหัสรูปผิดรูปแบบ = 400 · ไม่มีรูป = 404', async () => {
    expect((await uploadImage({}, jpeg(), 'ip', memRate())).status).toBe(503);
    const env = { DONATE_IMAGES: memBucket() };
    expect((await getImage(env, '../secret')).status).toBe(400);
    expect((await getImage(env, 'zzzzzzzzzzzz')).status).toBe(404);
  });

  it('ชนิดภาพจาก magic bytes · รหัสสุ่ม 12 ตัว a-z0-9', () => {
    expect(imageType(new Uint8Array(jpeg()))).toBe('image/jpeg');
    expect(imageType(new Uint8Array(png()))).toBe('image/png');
    expect(imageType(new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 '))).toBe('image/webp');
    expect(imageType(new TextEncoder().encode('GIF89a'))).toBeNull();
    expect(newImageId()).toMatch(/^[a-z0-9]{12}$/);
  });
});

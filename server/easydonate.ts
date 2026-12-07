/**
 * รับแจ้งเตือนโดเนทจาก EasyDonate → สั่ง GitHub Actions สร้างภาพใบขอบคุณแล้วโพสต์ลง Discord
 * ใช้จาก Cloudflare Pages Function (functions/api/easydonate.ts) · แยกไว้ที่นี่ให้เทสต์ได้ (server/easydonate.test.ts)
 *
 * ทำไมไม่สร้างภาพที่นี่: สร้างภาพใช้ CPU ~100–200 ms แต่ Cloudflare แผนฟรีให้ 10 ms ต่อครั้ง
 * → ที่นี่แค่ตรวจ + กันซ้ำ + สั่ง workflow `donate-card.yml` (workflow_dispatch บน main) ซึ่งสร้างภาพด้วย scripts/donate-card/render.mjs
 *
 * ตั้งค่า (Cloudflare Pages → Settings → Variables and Secrets ชนิด Secret):
 *   EASYDONATE_WEBHOOK_KEY  รหัสลับที่ต่อท้าย URL webhook (?key=…) · EasyDonate ไม่มีลายเซ็น = ใช้รหัสนี้ยืนยันว่ามาจาก EasyDonate
 *   GITHUB_DISPATCH_TOKEN   GitHub fine-grained token เฉพาะ repo นี้ สิทธิ์ Actions: Read and write (ใช้สั่ง workflow)
 * EasyDonate → โซนผู้พัฒนา → เว็บฮุค → รูปแบบ "ปกติ" → URL = https://battle-eternal-duel.app/api/easydonate?key=<EASYDONATE_WEBHOOK_KEY>
 * GitHub → Settings → Secrets → Actions: DISCORD_DONATE_WEBHOOK (Webhook ของห้อง Discord ที่จะโพสต์)
 */

export interface EasyDonateEnv {
  EASYDONATE_WEBHOOK_KEY?: string;
  GITHUB_DISPATCH_TOKEN?: string;
}

/** ข้อมูลโดเนทที่ส่งต่อให้ workflow (ผ่านการตรวจ/ทำความสะอาดแล้ว) */
export interface Donation {
  referenceNo: string;
  name: string;
  amount: number;
  message: string;
  /** ISO-8601 */
  time: string;
  channel: string;
}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;
/** กันส่งซ้ำ: จดเลขอ้างอิงที่ส่งแล้ว (บน Cloudflare = Cache API · เทสต์ = Map) */
export interface SeenStore {
  has(ref: string): Promise<boolean>;
  add(ref: string): Promise<void>;
}

export const REPO = 'Fillybodyknow/Battle-Spirits-Dual-TH';
export const WORKFLOW = 'donate-card.yml';
/** ลิมิตของ EasyDonate: ชื่อ 50 ตัว ข้อความ 255 ตัว */
export const NAME_MAX = 50;
export const MESSAGE_MAX = 255;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}

/** ข้อความจากผู้โดเนท: ตัดอักขระควบคุม/ขึ้นบรรทัด ช่องว่างซ้อน แล้วตัดความยาว */
export function cleanText(v: unknown, max: number): string {
  if (typeof v !== 'string') return '';
  return Array.from(v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim())
    .slice(0, max)
    .join('');
}

/** เทียบรหัสลับแบบใช้เวลาเท่ากันทุกกรณี (ไม่ให้เดารหัสจากเวลาที่ตอบ) */
export function sameSecret(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/** payload แบบ "ปกติ" ของ EasyDonate: { referenceNo, channelName, donatorName, donateMessage, amount, time } */
export function parseDonation(body: unknown): Donation | null {
  const b = (body ?? {}) as Record<string, unknown>;
  const referenceNo = cleanText(b.referenceNo, 64);
  const amount = typeof b.amount === 'number' ? b.amount : Number(b.amount);
  if (!referenceNo || !Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) return null;
  const t = typeof b.time === 'string' && !Number.isNaN(Date.parse(b.time)) ? new Date(b.time).toISOString() : new Date().toISOString();
  return {
    referenceNo,
    name: cleanText(b.donatorName, NAME_MAX) || 'ผู้ไม่ประสงค์ออกนาม',
    amount: Math.round(amount * 100) / 100,
    message: cleanText(b.donateMessage, MESSAGE_MAX),
    time: t,
    channel: cleanText(b.channelName, 40),
  };
}

/**
 * POST /api/easydonate?key=… (EasyDonate)
 * รหัสผิด = 401 · ข้อมูลไม่ครบ = 400 · ส่งซ้ำ = 200 ไม่ทำอะไร · สั่ง workflow ไม่สำเร็จ = 502 (ให้ EasyDonate ส่งใหม่ถ้ามีระบบส่งซ้ำ)
 */
export async function handleEasyDonate(env: EasyDonateEnv, key: string | null, body: unknown, seen: SeenStore, f: Fetch = fetch): Promise<Response> {
  if (!env.EASYDONATE_WEBHOOK_KEY || !env.GITHUB_DISPATCH_TOKEN) return json({ error: 'not configured' }, 503);
  if (!key || !sameSecret(key, env.EASYDONATE_WEBHOOK_KEY)) return json({ error: 'unauthorized' }, 401);
  const d = parseDonation(body);
  if (!d) return json({ error: 'invalid payload' }, 400);
  if (await seen.has(d.referenceNo)) return json({ ok: true, duplicate: true });
  // สั่ง workflow ตรง ๆ (workflow_dispatch: token ต้องการแค่สิทธิ์ Actions: Read and write ไม่ต้องให้สิทธิ์แก้ไฟล์ใน repo) · inputs ต้องเป็น string
  const res = await f(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
    method: 'POST',
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${env.GITHUB_DISPATCH_TOKEN}`,
      'content-type': 'application/json',
      'user-agent': 'battle-eternal-duel-donate',
      'x-github-api-version': '2022-11-28',
    },
    body: JSON.stringify({
      ref: 'main',
      inputs: { name: d.name, amount: String(d.amount), message: d.message, time: d.time, referenceNo: d.referenceNo },
    }),
  });
  if (!res.ok) return json({ error: 'dispatch failed', status: res.status }, 502);
  await seen.add(d.referenceNo);
  return json({ ok: true });
}

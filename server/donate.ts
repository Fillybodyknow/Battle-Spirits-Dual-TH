/**
 * ระบบรับสนับสนุนผ่าน Opn Payments (Omise) PromptPay → โพสต์ขอบคุณลง Discord อัตโนมัติ
 * ใช้จาก Cloudflare Pages Functions (functions/api/donate/*) · แยกไว้ที่นี่ให้เทสต์ได้ (server/donate.test.ts)
 *
 * ค่าที่ต้องตั้งใน Cloudflare Pages → Settings → Variables and Secrets (ชนิด Secret):
 *   OMISE_SECRET_KEY        คีย์ลับของ Omise (skey_test_… ตอนทดสอบ / skey_… ตอนใช้จริง)
 *   DISCORD_DONATE_WEBHOOK  Webhook ของห้อง Discord ที่จะโพสต์ขอบคุณ (ไม่ตั้ง = ไม่โพสต์)
 * Omise Dashboard → Settings → Webhooks: ตั้ง Endpoint = https://battle-eternal-duel.app/api/donate/webhook
 *
 * ไม่เชื่อข้อมูลที่ส่งมากับ webhook: ใช้แค่รหัสรายการ แล้วถาม Omise ซ้ำเองว่าจ่ายสำเร็จจริง
 * กันโพสต์ซ้ำ: จด metadata.discord_posted = '1' บนรายการใน Omise ก่อนโพสต์
 */

export interface DonateEnv {
  OMISE_SECRET_KEY?: string;
  DISCORD_DONATE_WEBHOOK?: string;
}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

const OMISE = 'https://api.omise.co';
const SITE = 'https://battle-eternal-duel.app';
/** ยอดขั้นต่ำ/สูงสุดต่อครั้ง (บาท) · PromptPay ของ Omise ขั้นต่ำ 20 บาท */
export const MIN_THB = 20;
export const MAX_THB = 50000;
export const NAME_MAX = 40;
export const MESSAGE_MAX = 120;

/** รูปแบบรหัสรายการของ Omise (chrg_test_… / chrg_…) */
const CHARGE_ID = /^chrg_(?:test_)?[0-9a-z]{10,40}$/i;

interface OmiseCharge {
  object: 'charge';
  id: string;
  status: 'pending' | 'successful' | 'failed' | 'expired' | 'reversed';
  amount: number;
  currency: string;
  livemode: boolean;
  expires_at?: string | null;
  metadata?: Record<string, string>;
  source?: { scannable_code?: { image?: { download_uri?: string } } } | null;
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}

/** ข้อความจากผู้ใช้: ตัดอักขระควบคุม/ขึ้นบรรทัด ช่องว่างซ้อน แล้วตัดความยาว */
export function cleanText(v: unknown, max: number): string {
  if (typeof v !== 'string') return '';
  return Array.from(v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim())
    .slice(0, max)
    .join('');
}

/** กัน markdown ของ Discord ในชื่อ/ข้อความ (ตัวหนา ขีดฆ่า ลิงก์ ฯลฯ) */
export function escapeMd(s: string): string {
  return s.replace(/([\\*_~`|>#[\]()-])/g, '\\$1');
}

function omise(env: DonateEnv, f: Fetch, path: string, init: RequestInit = {}): Promise<Response> {
  return f(OMISE + path, {
    ...init,
    headers: { authorization: 'Basic ' + btoa(env.OMISE_SECRET_KEY + ':'), ...(init.headers ?? {}) },
  });
}

async function getCharge(env: DonateEnv, f: Fetch, id: string): Promise<OmiseCharge | null> {
  const res = await omise(env, f, '/charges/' + encodeURIComponent(id));
  if (!res.ok) return null;
  const c = (await res.json()) as OmiseCharge;
  return c && c.object === 'charge' ? c : null;
}

/** POST /api/donate/create { amount, name, anonymous, message } → สร้างรายการ PromptPay + QR */
export async function createDonation(env: DonateEnv, body: unknown, f: Fetch = fetch): Promise<Response> {
  if (!env.OMISE_SECRET_KEY) return json({ error: 'ระบบรับสนับสนุนยังไม่เปิดใช้งาน' }, 503);
  const b = (body ?? {}) as Record<string, unknown>;
  const thb = Number(b.amount);
  if (!Number.isInteger(thb) || thb < MIN_THB || thb > MAX_THB) return json({ error: `จำนวนเงินต้องเป็น ${MIN_THB}–${MAX_THB.toLocaleString('en-US')} บาท (จำนวนเต็ม)` }, 400);
  const anonymous = b.anonymous === true;
  const name = anonymous ? '' : cleanText(b.name, NAME_MAX);
  const message = cleanText(b.message, MESSAGE_MAX);

  const form = new URLSearchParams();
  form.set('amount', String(thb * 100)); // หน่วยสตางค์
  form.set('currency', 'thb');
  form.set('source[type]', 'promptpay');
  form.set('description', 'Battle Eternal Duel donation');
  form.set('metadata[name]', name);
  form.set('metadata[anonymous]', anonymous ? '1' : '0');
  form.set('metadata[message]', message);
  const res = await omise(env, f, '/charges', { method: 'POST', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  const c = (await res.json().catch(() => null)) as (OmiseCharge & { message?: string }) | null;
  if (!res.ok || !c || c.object !== 'charge') return json({ error: 'สร้างรายการไม่สำเร็จ ลองใหม่อีกครั้ง' }, 502);
  const qr = c.source?.scannable_code?.image?.download_uri;
  if (!qr) return json({ error: 'สร้าง QR ไม่สำเร็จ ลองใหม่อีกครั้ง' }, 502);
  return json({ id: c.id, qr, amount: thb, expiresAt: c.expires_at ?? null, test: !c.livemode });
}

/** GET /api/donate/status?id=chrg_… → สถานะ (สำเร็จแล้ว = โพสต์ขอบคุณถ้ายังไม่ได้โพสต์: เผื่อ webhook มาช้า/ยังไม่ได้ตั้ง) */
export async function donationStatus(env: DonateEnv, id: string | null, f: Fetch = fetch): Promise<Response> {
  if (!env.OMISE_SECRET_KEY) return json({ error: 'ระบบรับสนับสนุนยังไม่เปิดใช้งาน' }, 503);
  if (!id || !CHARGE_ID.test(id)) return json({ error: 'รหัสรายการไม่ถูกต้อง' }, 400);
  const c = await getCharge(env, f, id);
  if (!c) return json({ error: 'ไม่พบรายการ' }, 404);
  if (c.status === 'successful') await postIfNeeded(env, f, c);
  return json({ status: c.status });
}

/** POST /api/donate/webhook (Omise) → ใช้แค่รหัสรายการ ถาม Omise ซ้ำ แล้วโพสต์ · ตอบ 200 เสมอ (ไม่ให้ Omise ส่งซ้ำไม่จบ) */
export async function handleWebhook(env: DonateEnv, body: unknown, f: Fetch = fetch): Promise<Response> {
  const ev = (body ?? {}) as { key?: unknown; data?: { id?: unknown } };
  const id = typeof ev.data?.id === 'string' ? ev.data.id : '';
  if (env.OMISE_SECRET_KEY && typeof ev.key === 'string' && ev.key.startsWith('charge.') && CHARGE_ID.test(id)) {
    const c = await getCharge(env, f, id);
    if (c && c.status === 'successful') await postIfNeeded(env, f, c);
  }
  return json({ ok: true });
}

/** โพสต์ขอบคุณลง Discord ครั้งเดียวต่อรายการ (จดไว้ใน metadata ของรายการก่อนโพสต์) */
async function postIfNeeded(env: DonateEnv, f: Fetch, c: OmiseCharge): Promise<void> {
  const hook = env.DISCORD_DONATE_WEBHOOK;
  if (!hook || c.metadata?.discord_posted === '1') return;
  // จดก่อนโพสต์ (webhook กับหน้าเว็บที่รอสถานะอาจมาพร้อมกัน = กันโพสต์ซ้ำ) · PATCH metadata = ส่งทั้งก้อน
  const form = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...(c.metadata ?? {}), discord_posted: '1' })) form.set(`metadata[${k}]`, v);
  const marked = await omise(env, f, '/charges/' + encodeURIComponent(c.id), { method: 'PATCH', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  if (!marked.ok) return;
  await f(hook, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(discordPayload(c)) });
}

export function discordPayload(c: OmiseCharge): object {
  const m = c.metadata ?? {};
  const who = m.anonymous === '1' || !m.name ? 'ผู้ไม่ประสงค์ออกนาม' : 'คุณ' + escapeMd(m.name);
  const thb = (c.amount / 100).toLocaleString('en-US');
  const message = m.message ? `\n\n> ${escapeMd(m.message)}` : '';
  return {
    username: 'สนับสนุน · Battle Eternal Duel',
    avatar_url: `${SITE}/icons/icon-192.png`,
    allowed_mentions: { parse: [] },
    embeds: [
      {
        title: '☕ ขอบคุณผู้สนับสนุน!',
        description: `**${who}** ร่วมสนับสนุน **${thb} บาท**${message}`,
        color: 0xf59e0b,
        thumbnail: { url: `${SITE}/icons/icon-192.png` },
        footer: { text: `${c.livemode ? '' : '[โหมดทดสอบ] '}ร่วมสนับสนุนได้ที่ battle-eternal-duel.app/donate` },
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

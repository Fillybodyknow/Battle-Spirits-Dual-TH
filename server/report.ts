/**
 * แจ้งปัญหาในเกม → ห้อง Forum ใน Discord · ใช้จาก functions/api/report.ts
 * URL ของ webhook เป็น Secret ของ Cloudflare Pages (REPORT_WEBHOOK_BUG / _CARD / _IDEA) ห้ามอยู่ในโค้ดหน้าเว็บ:
 * ใครได้ URL ไป = ส่งข้อความปลอมหรือลบ webhook ได้ (เคยหลุดในไฟล์ build · ผู้เล่นแจ้ง 2026-12-30)
 *
 * POST /api/report  multipart: `report` = JSON ของ ReportBody · `game` = game-state.json (ไม่บังคับ) · `crash` = crash.txt (ไม่บังคับ)
 * หน้าเว็บส่งแค่ข้อมูล เซิร์ฟเวอร์ประกอบข้อความ Discord เอง (ส่ง embed/@ เองไม่ได้) + จำกัดความถี่ต่อ IP
 */
export interface ReportEnv {
  REPORT_WEBHOOK_BUG?: string;
  REPORT_WEBHOOK_CARD?: string;
  REPORT_WEBHOOK_IDEA?: string;
}
export interface RateStore {
  recent(ip: string): Promise<boolean>;
  mark(ip: string): Promise<void>;
}
type Kind = 'bug' | 'card' | 'idea';
/** pending / mobile / online = รหัสแท็กของห้อง Forum (webhook รับเฉพาะรหัส · รหัสผิด/ถูกลบ = ส่งซ้ำแบบไม่ติดแท็ก) */
const ROOMS: Record<Kind, { name: string; color: number; env: keyof ReportEnv; pending?: string; mobile?: string; online?: string }> = {
  // กำลังแก้ 1575758376762216579 · แก้แล้ว 1575758416411107398 = ทีมงานติดเอง
  bug: { name: 'แจ้งบั๊ก', color: 0xfb923c, env: 'REPORT_WEBHOOK_BUG', pending: '1575755883676311562', mobile: '1575758448782606417', online: '1575758485260472531' },
  // แก้แล้ว 1575759195851202560 · ตามกติกาแล้ว 1575759228512247958 = ทีมงานติดเอง
  card: { name: 'การ์ดทำงานผิด', color: 0xf87171, env: 'REPORT_WEBHOOK_CARD', pending: '1575759158236676208' },
  idea: { name: 'ข้อเสนอแนะ', color: 0x60a5fa, env: 'REPORT_WEBHOOK_IDEA' },
};
export const MAX_TEXT = 1500;
/** ไฟล์แนบใหญ่สุด (game-state.json จริง ~25–70 KB) */
export const MAX_GAME = 1024 * 1024;
const MAX_CRASH = 64 * 1024;
export const MAX_REQUEST = MAX_GAME + MAX_CRASH + 64 * 1024;

const reply = (error: string | null, status = 200) =>
  new Response(JSON.stringify(error ? { error } : { ok: true }), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export async function handleReport(env: ReportEnv, form: FormData | null, ip: string, rate: RateStore, send: typeof fetch = fetch): Promise<Response> {
  let r: Record<string, unknown>;
  try {
    r = JSON.parse(String(form?.get('report') ?? '')) as Record<string, unknown>;
  } catch {
    return reply('bad request', 400);
  }
  const room = r && typeof r === 'object' && Object.hasOwn(ROOMS, String(r.kind)) ? ROOMS[r.kind as Kind] : undefined;
  const text = str(r?.text, MAX_TEXT);
  if (!room || !text) return reply('bad request', 400);
  const url = env[room.env];
  if (!url?.startsWith('https://discord.com/api/webhooks/')) return reply('not configured', 503);
  const file = (key: string, max: number) => {
    const f = form!.get(key) as unknown;
    return f instanceof Blob && f.size > 0 ? (f.size <= max ? f : 'big') : null;
  };
  const game = file('game', MAX_GAME);
  const crash = file('crash', MAX_CRASH);
  if (game === 'big' || crash === 'big') return reply('too large', 413);
  if (await rate.recent(ip)) return reply('too many', 429);
  // จองก่อนส่ง: ยิงพร้อมกันหลายคำขอผ่านได้แค่อันแรก ๆ
  await rate.mark(ip);

  const title = `[${room.name}] ${text.split('\n')[0]!.trim().slice(0, 60)}`;
  const field = (name: string, value: string, inline = false) => (value ? [{ name, value, inline }] : []);
  const embed = {
    title,
    description: text,
    color: room.color,
    fields: [
      ...field('ผู้เล่น', str(r.player, 200) || '-', true),
      ...field('เวอร์ชัน', str(r.version, 60) || '-', true),
      ...field('อุปกรณ์', str(r.device, 300)),
      ...field('ข้อผิดพลาด', str(r.crash, 1000)),
      ...field('เกม', str(r.game, 1000)),
    ],
    timestamp: new Date().toISOString(),
  };
  const tags = [room.pending, r.mobile === true ? room.mobile : undefined, r.online === true ? room.online : undefined].filter((x): x is string => !!x);
  const post = (forum: boolean, withTags: boolean) => {
    const out = new FormData();
    out.append(
      'payload_json',
      JSON.stringify({
        username: 'แจ้งปัญหา · Battle Eternal Duel',
        embeds: [embed],
        allowed_mentions: { parse: [] },
        ...(forum ? { thread_name: title.slice(0, 100) } : {}),
        ...(forum && withTags && tags.length ? { applied_tags: tags } : {}),
      }),
    );
    let n = 0;
    if (game) out.append(`files[${n++}]`, new Blob([game], { type: 'application/json' }), 'game-state.json');
    if (crash) out.append(`files[${n}]`, new Blob([crash], { type: 'text/plain' }), 'crash.txt');
    return send(`${url}?wait=true`, { method: 'POST', body: out });
  };
  try {
    let res = await post(true, true);
    if (res.status === 400 && tags.length) res = await post(true, false);
    // ห้องข้อความธรรมดาไม่รับ thread_name
    if (res.status === 400) res = await post(false, false);
    return res.ok ? reply(null) : reply(`discord ${res.status}`, 502);
  } catch {
    // ไม่ส่งข้อความ error ดิบกลับ (อาจมี URL ของ webhook)
    return reply('discord unreachable', 502);
  }
}

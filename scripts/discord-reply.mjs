/**
 * ตอบกลับโพสต์ใน Forum ของ Discord ด้วยบอท (คู่กับ discord-forum.mjs ที่อ่านอย่างเดียว)
 *
 * เจ้าของโปรเจกต์ต้องอนุมัติข้อความก่อนส่งทุกครั้ง (เห็นข้อความเต็ม + โพสต์ปลายทาง + แท็ก) → สองขั้น:
 *   1) ดูก่อน (ไม่ส่ง):  node scripts/discord-reply.mjs <id โพสต์> --file <ร่าง.md> [--tag แก้แล้ว]      → ได้รหัสยืนยัน
 *   2) ส่งจริง:          คำสั่งเดิม + --send <รหัสยืนยัน>     (แก้ข้อความ/แท็ก/ปลายทางหลังดู = รหัสไม่ตรง ไม่ส่ง)
 *
 * ทำได้แค่: ส่งข้อความใหม่ 1 ข้อความในโพสต์ของห้อง Forum + เปลี่ยนแท็กสถานะของโพสต์นั้น
 * ห้ามเพิ่มการลบ / แก้ข้อความ / ปิดโพสต์ / ส่งทีละหลายโพสต์ · ปิดการแท็กคนทุกแบบ (allowed_mentions ว่าง)
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '.discord');
const SENT_FILE = join(DIR, 'sent.json');
const API = 'https://discord.com/api/v10';
const FORUM = 15;
/** แท็กสถานะ: ใส่อันหนึ่ง = เอาอันอื่นในกลุ่มออก (แท็กอื่น เช่น มือถือ / ออนไลน์ คงไว้) */
const STATUS = ['รอตรวจ', 'กำลังแก้', 'แก้แล้ว', 'ตามกติกาแล้ว'];

class Stop extends Error {}

async function call(method, path, body) {
  const token = existsSync(join(DIR, 'token.txt')) ? readFileSync(join(DIR, 'token.txt'), 'utf8').replace(/^\uFEFF/, '').trim().replace(/^Bot\s+/i, '') : '';
  if (!token) throw new Stop('ยังไม่มี Token ใน .discord/token.txt');
  for (let i = 0; ; i++) {
    const r = await fetch(API + path, {
      method,
      headers: { Authorization: `Bot ${token}`, 'User-Agent': 'DiscordBot (https://discord.com, 1.0)', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(30_000),
    });
    // 429 = ยังไม่ถูกทำ ลองใหม่ได้ · ข้อผิดพลาดอื่นไม่ลองซ้ำ (อาจส่งไปแล้ว)
    if (r.status === 429 && i < 5) {
      const wait = Number((await r.json().catch(() => ({}))).retry_after) || 1;
      await new Promise((ok) => setTimeout(ok, Math.min(60, wait) * 1000 + 200));
      continue;
    }
    if (r.status === 403) throw new Stop(`บอทไม่มีสิทธิ์ (${method === 'PATCH' ? 'Manage Threads' : method === 'POST' ? 'Send Messages in Threads' : 'อ่านห้อง'})`);
    if (!r.ok) throw new Stop(`Discord ตอบ ${r.status} ที่ ${method} ${path}`);
    return r.json();
  }
}

async function main(args) {
  const arg = (n) => (args.includes(n) ? (args[args.indexOf(n) + 1] ?? '') : undefined);
  const threadId = args[0] ?? '';
  const file = arg('--file');
  const tag = arg('--tag');
  const code = arg('--send');
  if (!/^\d{15,22}$/.test(threadId) || !file) throw new Stop('ใช้: discord-reply.mjs <id โพสต์> --file <ร่าง.md> [--tag แก้แล้ว] [--send <รหัสยืนยัน>]');
  const text = readFileSync(file, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim();
  if (!text) throw new Stop('ร่างว่าง');
  if (text.length > 2000) throw new Stop(`ยาวเกิน: ${text.length} ตัวอักษร (Discord รับไม่เกิน 2000)`);

  const thread = await call('GET', `/channels/${threadId}`);
  const forum = thread.parent_id ? await call('GET', `/channels/${thread.parent_id}`) : null;
  if (forum?.type !== FORUM) throw new Stop('ปลายทางไม่ใช่โพสต์ในห้อง Forum');
  if (thread.thread_metadata?.locked) throw new Stop('โพสต์นี้ถูกล็อก');

  let tags;
  if (tag !== undefined) {
    const want = forum.available_tags.find((t) => t.name === tag);
    if (!STATUS.includes(tag) || !want) throw new Stop(`ห้อง "${forum.name}" ไม่มีแท็กสถานะ "${tag}" (มี: ${forum.available_tags.map((t) => t.name).join(', ') || 'ไม่มีแท็ก'})`);
    const drop = new Set(forum.available_tags.filter((t) => STATUS.includes(t.name)).map((t) => t.id));
    tags = [want.id, ...(thread.applied_tags ?? []).filter((id) => !drop.has(id))].slice(0, 5);
  }
  const key = createHash('sha256').update(JSON.stringify([threadId, text, tag ?? null])).digest('hex').slice(0, 8);
  const sent = existsSync(SENT_FILE) ? JSON.parse(readFileSync(SENT_FILE, 'utf8')) : {};

  console.log(`ห้อง: ${forum.name}\nโพสต์: ${thread.name}\nแท็ก: ${tag ? `เปลี่ยนเป็น "${tag}"` : 'ไม่เปลี่ยน'}\n--- ข้อความ (${text.length} ตัวอักษร)\n${text}\n---`);
  const setTag = async () => {
    await call('PATCH', `/channels/${threadId}`, { applied_tags: tags });
    sent[key].tagged = true;
    writeFileSync(SENT_FILE, JSON.stringify(sent, null, 2));
    console.log(`เปลี่ยนแท็กเป็น "${tag}" แล้ว`);
  };
  // ส่งข้อความสำเร็จแล้วแต่แท็กไม่ผ่าน (บอทไม่มีสิทธิ์ตอนนั้น): รันคำสั่งเดิมซ้ำ = ทำเฉพาะแท็ก ไม่ส่งข้อความซ้ำ
  if (sent[key]?.ok && tags && !sent[key].tagged && code === key) {
    console.log('ข้อความส่งไปแล้ว: ทำเฉพาะแท็ก');
    return setTag();
  }
  if (sent[key]) throw new Stop(`ข้อความนี้เคยส่งไปแล้ว (${sent[key].at}) ไม่ส่งซ้ำ`);
  if (code === undefined) {
    console.log(`ยังไม่ได้ส่ง · รหัสยืนยัน ${key}`);
    return;
  }
  if (code !== key) throw new Stop(`รหัสไม่ตรงกับข้อความนี้ (${key}): ไม่ส่ง · ให้เจ้าของโปรเจกต์ดูข้อความใหม่ก่อน`);

  // จดก่อนส่ง: หลุดกลางทาง = ไม่ส่งซ้ำเอง (ตรวจใน Discord ก่อน)
  sent[key] = { at: new Date().toISOString(), thread: threadId, ok: false };
  writeFileSync(SENT_FILE, JSON.stringify(sent, null, 2));
  let msg;
  try {
    msg = await call('POST', `/channels/${threadId}/messages`, { content: text, allowed_mentions: { parse: [] }, nonce: key, enforce_nonce: true });
  } catch (e) {
    // Discord ปฏิเสธชัดเจน = ยังไม่ได้ส่ง ลองใหม่ได้ · ไม่แน่ใจ (5xx / เน็ตหลุด) = คงบันทึกไว้
    if (e instanceof Stop && !/ตอบ 5/.test(e.message)) {
      delete sent[key];
      writeFileSync(SENT_FILE, JSON.stringify(sent, null, 2));
      throw e;
    }
    throw new Stop(`ไม่แน่ใจว่าส่งถึงหรือไม่ (${e.message}): เปิดโพสต์ใน Discord ดูก่อน`);
  }
  sent[key] = { ...sent[key], ok: true, message: msg.id };
  writeFileSync(SENT_FILE, JSON.stringify(sent, null, 2));
  console.log(`ส่งแล้ว: https://discord.com/channels/${forum.guild_id}/${threadId}/${msg.id}`);
  if (tags) await setTag();
}

main(process.argv.slice(2)).catch((e) => {
  console.error(e instanceof Stop ? e.message : `ผิดพลาด: ${e?.cause?.code ?? e?.message}`);
  process.exitCode = 1;
});

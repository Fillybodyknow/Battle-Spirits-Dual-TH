/**
 * ขึ้นเซิร์ฟเวอร์เกม (รันใน GitHub Actions): สร้างฐานข้อมูล D1 ถ้ายังไม่มี → ปรับตาราง → deploy → เช็กว่าพร้อมใช้
 *   node scripts/deploy-server.mjs test   เว็บทดสอบ (หน้าเว็บอยู่ใน Worker เดียวกัน · deploy-test.yml)
 *   node scripts/deploy-server.mjs live   ของจริง (deploy.yml · หน้าเว็บอยู่บน Pages ขึ้นทีหลัง)
 *   เติม --dry = ตรวจการตั้งค่าอย่างเดียว ไม่แตะ Cloudflare
 * live ยังไม่ได้ใส่ Secret ล็อกอิน = จบด้วย error ก่อนหน้าเว็บขึ้น (ผู้เล่นจะได้ไม่เจอเว็บที่ล็อกอินไม่ได้) → ใส่แล้วกด Re-run jobs
 * ต้องมี CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID และ build หน้าเว็บไว้แล้ว (test)
 */
import { execSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TARGETS = {
  test: { db: 'battle-eternal-duel-test', placeholder: '00000000-0000-0000-0000-000000000002' },
  live: { db: 'battle-eternal-duel', placeholder: '00000000-0000-0000-0000-000000000000', worker: 'battle-eternal-duel-server', api: 'https://api.battle-eternal-duel.app', web: 'https://battle-eternal-duel.app' },
};
const env = process.argv[2];
const t = TARGETS[env];
if (!t) throw new Error('ระบุ test หรือ live');
const cwd = join(dirname(fileURLToPath(import.meta.url)), '..', 'apps', 'server');
const wrangler = (args, read = false) => execSync(`npx --yes wrangler@4 ${args}`, { cwd, encoding: 'utf8', stdio: ['ignore', read ? 'pipe' : 'inherit', 'inherit'] });

if (process.argv.includes('--dry')) {
  wrangler(`deploy --env ${env} --dry-run`);
  process.exit(0);
}
const find = () => JSON.parse(wrangler('d1 list --json', true)).find((d) => d.name === t.db)?.uuid;
let id = find();
if (!id) {
  // ผู้เล่นอยู่ไทย = เอเชียตะวันออกเฉียงใต้/แปซิฟิก
  wrangler(`d1 create ${t.db} --location=apac`);
  id = find();
}
if (!id) throw new Error('สร้างฐานข้อมูลไม่สำเร็จ');
const toml = readFileSync(join(cwd, 'wrangler.toml'), 'utf8');
if (toml.split(t.placeholder).length !== 2) throw new Error('ไม่พบตำแหน่งใส่รหัสฐานข้อมูลใน wrangler.toml');
// ไฟล์ชั่วคราวต้องอยู่โฟลเดอร์เดียวกัน (path ในไฟล์นับจากที่ตั้งของไฟล์)
const tmp = `wrangler.${env}-deploy.toml`;
writeFileSync(join(cwd, tmp), toml.split(t.placeholder).join(id));
try {
  wrangler(`d1 migrations apply DB --remote --env ${env} --config ${tmp}`);
  wrangler(`deploy --env ${env} --config ${tmp}`);
} finally {
  rmSync(join(cwd, tmp), { force: true });
}

if (t.api) {
  // โดเมนใหม่ใช้เวลาสักพักกว่าจะตอบ (ครั้งแรก)
  let me = null;
  for (let i = 0; i < 30 && !me; i++) {
    if (i) await new Promise((r) => setTimeout(r, 10_000));
    me = await fetch(`${t.api}/me`, { signal: AbortSignal.timeout(8000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  }
  const where = `Cloudflare → Workers & Pages → ${t.worker} → Settings → Variables and Secrets`;
  if (!me) throw new Error(`${t.api} ยังไม่ตอบ: กด Re-run jobs อีกครั้งในอีกสักครู่`);
  const missing = ['google', 'discord'].filter((m) => !me.methods?.includes(m));
  if (missing.length) {
    console.log(`::error::เซิร์ฟเวอร์ขึ้นแล้ว แต่ยังไม่มี Secret ล็อกอินของ ${missing.join(', ')} (ใส่ที่ ${where}) · หน้าเว็บยังไม่ขึ้น · ใส่แล้วกด Re-run jobs`);
    process.exit(1);
  }
  const admin = await fetch(`${t.api}/api/announce`, { method: 'POST', headers: { origin: t.web } }).catch(() => null);
  if (admin?.status !== 401) console.log(`::warning::หน้าแอดมินประกาศยังใช้ไม่ได้: ใส่ Secret ANNOUNCE_ADMIN_KEY ที่ ${where}`);
  console.log('เซิร์ฟเวอร์พร้อม');
}

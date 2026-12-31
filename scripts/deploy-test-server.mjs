/**
 * ขึ้นเว็บทดสอบ (รันใน .github/workflows/deploy-test.yml): สร้างฐานข้อมูล D1 ถ้ายังไม่มี → ปรับตาราง → deploy
 * ต้องมี CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID และ build หน้าเว็บไว้แล้ว (apps/web/dist)
 * node scripts/deploy-test-server.mjs --dry  = ตรวจการตั้งค่าอย่างเดียว ไม่แตะ Cloudflare
 */
import { execSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DB = 'battle-eternal-duel-test';
const PLACEHOLDER = '00000000-0000-0000-0000-000000000002';
const cwd = join(dirname(fileURLToPath(import.meta.url)), '..', 'apps', 'server');
const dry = process.argv.includes('--dry');
const wrangler = (args, read = false) => execSync(`npx --yes wrangler@4 ${args}`, { cwd, encoding: 'utf8', stdio: ['ignore', read ? 'pipe' : 'inherit', 'inherit'] });

if (dry) {
  wrangler('deploy --env test --dry-run');
  process.exit(0);
}
const find = () => JSON.parse(wrangler('d1 list --json', true)).find((d) => d.name === DB)?.uuid;
let id = find();
if (!id) {
  // ผู้เล่นอยู่ไทย = เอเชียตะวันออกเฉียงใต้/แปซิฟิก
  wrangler(`d1 create ${DB} --location=apac`);
  id = find();
}
if (!id) throw new Error('สร้างฐานข้อมูลไม่สำเร็จ');
const toml = readFileSync(join(cwd, 'wrangler.toml'), 'utf8');
if (toml.split(PLACEHOLDER).length !== 2) throw new Error('ไม่พบตำแหน่งใส่รหัสฐานข้อมูลใน wrangler.toml');
// ไฟล์ชั่วคราวต้องอยู่โฟลเดอร์เดียวกัน (path ในไฟล์นับจากที่ตั้งของไฟล์)
const tmp = 'wrangler.test-deploy.toml';
writeFileSync(join(cwd, tmp), toml.split(PLACEHOLDER).join(id));
try {
  wrangler(`d1 migrations apply DB --remote --env test --config ${tmp}`);
  wrangler(`deploy --env test --config ${tmp}`);
} finally {
  rmSync(join(cwd, tmp), { force: true });
}

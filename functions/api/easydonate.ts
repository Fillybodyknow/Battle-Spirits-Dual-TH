// POST /api/easydonate?key=…: EasyDonate แจ้งโดเนท (ตั้งที่ EasyDonate → โซนผู้พัฒนา → เว็บฮุค · รูปแบบ "ปกติ") · รายละเอียดใน server/easydonate.ts
import { handleEasyDonate, type EasyDonateEnv, type SeenStore } from '../../server/easydonate';

/** กันส่งซ้ำด้วย Cache API ของ Cloudflare (จำเลขอ้างอิง 2 วัน · แยกตามศูนย์ข้อมูล = พอสำหรับ webhook ที่ส่งซ้ำจากที่เดิม) */
function cacheSeen(): SeenStore {
  const cache = (caches as unknown as { default: Cache }).default;
  const url = (ref: string) => `https://battle-eternal-duel.app/__donate-seen/${encodeURIComponent(ref)}`;
  return {
    has: async (ref) => !!(await cache.match(url(ref))),
    add: async (ref) => cache.put(url(ref), new Response('1', { headers: { 'cache-control': 'max-age=172800' } })),
  };
}

export const onRequestPost = async (ctx: { request: Request; env: EasyDonateEnv }): Promise<Response> =>
  handleEasyDonate(ctx.env, new URL(ctx.request.url).searchParams.get('key'), await ctx.request.json().catch(() => null), cacheSeen());

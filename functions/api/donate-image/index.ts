// POST /api/donate-image: อัปโหลดรูปสำหรับใบขอบคุณโดเนท (หน้า /donate/) · รายละเอียดใน server/donate-image.ts
import { uploadImage, type DonateImageEnv, type RateStore } from '../../../server/donate-image';

/** จำกัด 1 รูป/นาที/IP ด้วย Cache API */
function cacheRate(): RateStore {
  const cache = (caches as unknown as { default: Cache }).default;
  const url = (ip: string) => `https://battle-eternal-duel.app/__donate-upload/${encodeURIComponent(ip)}`;
  return {
    recent: async (ip) => !!(await cache.match(url(ip))),
    mark: async (ip) => cache.put(url(ip), new Response('1', { headers: { 'cache-control': 'max-age=60' } })),
  };
}

export const onRequestPost = async (ctx: { request: Request; env: DonateImageEnv }): Promise<Response> =>
  uploadImage(ctx.env, await ctx.request.arrayBuffer(), ctx.request.headers.get('cf-connecting-ip') ?? 'unknown', cacheRate());

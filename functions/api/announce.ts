// /api/announce: ป้ายประกาศในเกม · รายละเอียดใน server/announce.ts
import { checkAdmin, getAnnounce, putAnnounce, type AnnounceCache, type AnnounceEnv } from '../../server/announce';

/** เก็บคำตอบไว้ 30 วิต่อ colo (ลดการอ่าน KV) */
function edgeCache(): AnnounceCache {
  const cache = (caches as unknown as { default: Cache }).default;
  const url = 'https://battle-eternal-duel.app/__announce-doc';
  return {
    get: async () => {
      const r = await cache.match(url);
      return r ? r.text() : null;
    },
    set: (body) => cache.put(url, new Response(body, { headers: { 'cache-control': 'max-age=30' } })),
    clear: async () => {
      await cache.delete(url);
    },
  };
}

type Ctx = { request: Request; env: AnnounceEnv };
const adminKey = (req: Request) => req.headers.get('x-admin-key') ?? '';

export const onRequestGet = (ctx: Ctx): Promise<Response> => getAnnounce(ctx.env, edgeCache());
export const onRequestPost = async (ctx: Ctx): Promise<Response> => checkAdmin(ctx.env, adminKey(ctx.request));
export const onRequestPut = async (ctx: Ctx): Promise<Response> => putAnnounce(ctx.env, await ctx.request.text(), adminKey(ctx.request), edgeCache());

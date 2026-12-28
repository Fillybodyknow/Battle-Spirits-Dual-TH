// /api/online: จำนวนผู้เล่นออนไลน์ · รายละเอียดใน server/online.ts
import { getOnline, type OnlineCache, type OnlineEnv } from '../../server/online';

function edgeCache(): OnlineCache {
  const cache = (caches as unknown as { default: Cache }).default;
  const url = 'https://battle-eternal-duel.app/__online-count';
  return {
    get: async () => {
      const r = await cache.match(url);
      return r ? r.text() : null;
    },
    set: (body) => cache.put(url, new Response(body, { headers: { 'cache-control': 'max-age=60' } })),
  };
}

export const onRequestGet = (ctx: { env: OnlineEnv }): Promise<Response> => getOnline(ctx.env, edgeCache(), (u, i) => fetch(u, i));

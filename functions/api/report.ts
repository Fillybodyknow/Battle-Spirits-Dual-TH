// POST /api/report: แจ้งปัญหาในเกม → Discord · รายละเอียดใน server/report.ts
import { handleReport, MAX_REQUEST, type RateStore, type ReportEnv } from '../../server/report';

/** 1 เรื่อง/30 วิ/IP ด้วย Cache API (เครื่องเดียวกันหน้าเว็บกันไว้ 1 นาทีอยู่แล้ว · IP มือถือใช้ร่วมกันหลายคน จึงไม่ตั้งยาว) */
function cacheRate(): RateStore {
  const cache = (caches as unknown as { default: Cache }).default;
  const url = (ip: string) => `https://battle-eternal-duel.app/__report/${encodeURIComponent(ip)}`;
  return {
    recent: async (ip) => !!(await cache.match(url(ip))),
    mark: async (ip) => cache.put(url(ip), new Response('1', { headers: { 'cache-control': 'max-age=30' } })),
  };
}

export const onRequestPost = async (ctx: { request: Request; env: ReportEnv }): Promise<Response> => {
  const { request } = ctx;
  if (!(Number(request.headers.get('content-length')) <= MAX_REQUEST)) return new Response('{"error":"too large"}', { status: 413 });
  // เรียกจากเว็บอื่นในเบราว์เซอร์ = ไม่รับ
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return new Response('{"error":"origin"}', { status: 403 });
  return handleReport(ctx.env, await request.formData().catch(() => null), request.headers.get('cf-connecting-ip') ?? 'unknown', cacheRate());
};

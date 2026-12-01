// POST /api/donate/webhook: Omise แจ้งเหตุการณ์ (ตั้งที่ Omise Dashboard → Settings → Webhooks)
import { handleWebhook, type DonateEnv } from '../../../server/donate';

export const onRequestPost = async (ctx: { request: Request; env: DonateEnv }): Promise<Response> =>
  handleWebhook(ctx.env, await ctx.request.json().catch(() => null));

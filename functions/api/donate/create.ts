// POST /api/donate/create: สร้างรายการ PromptPay ของ Omise + QR (ตรรกะอยู่ที่ server/donate.ts)
import { createDonation, type DonateEnv } from '../../../server/donate';

export const onRequestPost = async (ctx: { request: Request; env: DonateEnv }): Promise<Response> =>
  createDonation(ctx.env, await ctx.request.json().catch(() => null));

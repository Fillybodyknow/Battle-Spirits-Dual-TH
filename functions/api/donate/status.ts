// GET /api/donate/status?id=chrg_…: สถานะรายการ (หน้า /donate ถามซ้ำจนจ่ายสำเร็จ)
import { donationStatus, type DonateEnv } from '../../../server/donate';

export const onRequestGet = async (ctx: { request: Request; env: DonateEnv }): Promise<Response> =>
  donationStatus(ctx.env, new URL(ctx.request.url).searchParams.get('id'));

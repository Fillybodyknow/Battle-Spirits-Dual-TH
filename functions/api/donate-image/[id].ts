// GET /api/donate-image/<id>: รูปที่ผู้โดเนทอัปโหลด (render.mjs ดึงไปใส่ใบขอบคุณ) · รายละเอียดใน server/donate-image.ts
import { getImage, type DonateImageEnv } from '../../../server/donate-image';

export const onRequestGet = async (ctx: { env: DonateImageEnv; params: { id: string } }): Promise<Response> => getImage(ctx.env, String(ctx.params.id));

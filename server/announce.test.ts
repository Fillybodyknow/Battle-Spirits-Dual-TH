import { describe, expect, it } from 'vitest';
import { checkAdmin, getAnnounce, putAnnounce, type AnnounceCache, type AnnounceEnv } from './announce';
import { activeItems, activeMaintenance, sanitizeDoc, type AnnounceDoc } from '../apps/web/src/announce/schema';

const KEY = 'k'.repeat(32);
function env(withKv = true): AnnounceEnv & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    ANNOUNCE_ADMIN_KEY: KEY,
    ANNOUNCE: withKv ? { get: async (k) => store.get(k) ?? null, put: async (k, v) => void store.set(k, v) } : undefined,
  };
}
function memCache(): AnnounceCache & { v: string | null } {
  const c = {
    v: null as string | null,
    get: async () => c.v,
    set: async (b: string) => void (c.v = b),
    clear: async () => void (c.v = null),
  };
  return c;
}
const item = (over: Record<string, unknown> = {}) => ({ id: 'close-2026', title: { th: 'ปิดปรับปรุง' }, body: { th: 'รายละเอียด' }, bar: true, ...over });

describe('ป้ายประกาศ: server', () => {
  it('ยังไม่มีข้อมูล = ประกาศว่าง + เวลาเซิร์ฟเวอร์', async () => {
    const r = await getAnnounce(env(), memCache(), 1234);
    expect(await r.json()).toEqual({ doc: { items: [], maintenance: null, updated: 0 }, now: 1234 });
  });

  it('บันทึกต้องใช้รหัสแอดมิน · บันทึกแล้วล้างแคช อ่านได้ค่าใหม่', async () => {
    const e = env();
    const cache = memCache();
    await getAnnounce(e, cache); // แคชค่าว่างไว้
    const body = JSON.stringify({ items: [item()], maintenance: null });
    expect((await putAnnounce(e, body, 'wrong', cache)).status).toBe(401);
    expect((await putAnnounce(e, body, KEY, cache, 500)).status).toBe(200);
    expect(cache.v).toBeNull();
    const got = (await (await getAnnounce(e, cache)).json()) as { doc: AnnounceDoc };
    expect(got.doc.items[0]!.id).toBe('close-2026');
    expect(got.doc.updated).toBe(500);
  });

  it('ข้อมูลไม่ถูกต้อง = 400 พร้อมเหตุผล', async () => {
    const r = await putAnnounce(env(), JSON.stringify({ items: [item({ bar: false })] }), KEY, memCache());
    expect(r.status).toBe(400);
    expect(((await r.json()) as { error: string }).error).toContain('อย่างน้อย 1 ที่');
  });

  it('รหัสแอดมินสั้นเกิน / ไม่ได้ตั้ง = ใช้ไม่ได้', () => {
    expect(checkAdmin({ ANNOUNCE_ADMIN_KEY: 'short' }, 'short').status).toBe(401);
    expect(checkAdmin({}, KEY).status).toBe(503);
    expect(checkAdmin({ ANNOUNCE_ADMIN_KEY: KEY }, KEY).status).toBe(204);
  });

  it('ยังไม่ผูก KV: อ่านได้ (ว่าง) แต่บันทึกไม่ได้', async () => {
    expect((await getAnnounce(env(false), memCache())).status).toBe(200);
    expect((await putAnnounce(env(false), '{"items":[]}', KEY, memCache())).status).toBe(503);
  });
});

describe('ป้ายประกาศ: เวลาแสดง', () => {
  it('ประกาศตามช่วงเวลา · คำเตือนขึ้นก่อน', () => {
    const doc = { ...(sanitizeDoc({ items: [item({ id: 'a' }), item({ id: 'b', tone: 'warn', start: 100 }), item({ id: 'c', end: 50 })] }) as AnnounceDoc), updated: 0 };
    expect(activeItems(doc, 10).map((a) => a.id)).toEqual(['a', 'c']);
    expect(activeItems(doc, 200).map((a) => a.id)).toEqual(['b', 'a']);
  });

  it('ปิดปรับปรุงตามสวิตช์ + เวลาเริ่ม', () => {
    const m = { on: true, start: 100, title: { th: 'ปิด' }, body: { th: 'x' } };
    const doc = { ...(sanitizeDoc({ items: [], maintenance: m }) as AnnounceDoc), updated: 0 };
    expect(activeMaintenance(doc, 50)).toBeNull();
    expect(activeMaintenance(doc, 150)).not.toBeNull();
    expect(activeMaintenance({ ...doc, maintenance: { ...doc.maintenance!, on: false } }, 150)).toBeNull();
  });
});

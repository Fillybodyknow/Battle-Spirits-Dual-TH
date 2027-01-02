/**
 * คุณภาพการเชื่อมต่อระหว่างเล่นออนไลน์ (ปิง) — ให้ผู้เล่นรู้ตัวว่าเน็ตช้า/หลุด และเห็นปิงของคนอื่นในห้อง
 *
 * - ปิงของเรา: เขียน rooms/<code>/pings/<ที่นั่ง> = { ms, n } ทุก PROBE_MS แล้ววัดเวลาจนเซิร์ฟเวอร์ตอบรับ (1 รอบไป-กลับ)
 *   ค่า ms ที่เขียนคือปิงล่าสุดของเรา → เครื่องอื่นเห็นปิงของเรา · n เพิ่มทุกครั้ง (ค่าเดิมซ้ำ Firebase ไม่แจ้งเปลี่ยน)
 * - ปิงของคนอื่น: ฟัง rooms/<code>/pings · ไม่ได้ข่าวเกิน STALE_MS = "ไม่ตอบสนอง" · หลุดจริง = เซิร์ฟเวอร์ลบค่าของเขาให้ (removeOnDisconnect)
 * - action ที่ส่งแล้วยังไม่กลับมา (ออนไลน์ action มีผลเมื่อเซิร์ฟเวอร์ส่งกลับ): pendingSince → ป้าย "กำลังส่ง…"
 * - หลุดจากเซิร์ฟเวอร์ (Firebase .info/connected) → connected = false
 * - pf = แพลตฟอร์มของเครื่องนั้น (platform.ts) แสดงข้างปิงบนป้ายชื่อ · เวอร์ชันเก่าไม่ส่ง = ไม่แสดง
 * - a = จำนวนครั้งที่ผู้เล่นแตะ/คลิก/กดปุ่ม/ขยับเมาส์ในหน้าเกม (นับเพิ่มเมื่อมีการกระทำในเครื่องตั้งแต่ปิงครั้งก่อน) → activeAt ของที่นั่งนั้น
 *   AfkWatch ใช้แยก "ยังคิด/จัดคอร์อยู่" (ร่างในเครื่องยังไม่ส่ง action) ออกจาก "ไม่อยู่หน้าจอ" · เครื่องเวอร์ชันเก่าไม่ส่ง a = ดูแค่ action
 * ไม่กระทบ engine (ข้อมูลแสดงผลเท่านั้น)
 */
import { create } from 'zustand';
import type { TableSeat, Transport } from './transport';
import { asPlatform, detectPlatform, type Platform } from '../platform';

// ทุก 7 วิ (เดิม 3 วิ: ปิงเป็นดาวน์โหลดหลักของ Firebase · ต้องน้อยกว่า STALE_MS ของเครื่องเวอร์ชันเก่า = 10 วิ)
const PROBE_MS = 7000;
/** ไม่ได้ข่าวจากที่นั่งนั้นนานเท่านี้ = ไม่ตอบสนอง */
export const STALE_MS = 20_000;

/** เวลาที่ผู้เล่นเครื่องนี้แตะ/คลิก/กดปุ่มล่าสุด (นาฬิกา: เครื่องที่ถูกทิ้งไว้ห้ามตัดสินว่าคู่แข่งหมดเวลา) */
let lastLocalInput = Date.now();
export const localIdleMs = (now = Date.now()) => now - lastLocalInput;

/** ขยับจริงเท่านี้ (px บนจอ) จากจุดที่จดไว้ = ยังเล่นอยู่ (เมาส์สั่นเอง / โต๊ะสะเทือนไม่นับ) */
const MOVE_PX = 12;

/**
 * ฟังว่าผู้เล่นยังอยู่หน้าจอ: แตะ/คลิก/กดปุ่ม/ล้อเมาส์/ลาก + ขยับเมาส์ (ชี้อ่านการ์ดบนคอมไม่ต้องคลิก · ผู้เล่นแจ้ง 86.13.3)
 * ใช้ตัวเดียวกันทั้งป้ายเตือนในเครื่อง (AfkWatch) และปิงที่บอกเครื่องคู่แข่ง (startNet) · คืนฟังก์ชันหยุด
 */
export function watchInput(onInput: () => void): () => void {
  const events = ['pointerdown', 'keydown', 'wheel', 'dragstart'] as const;
  // เทียบตำแหน่งบนจอ: เบราว์เซอร์ส่ง pointermove เองได้เมื่อของใต้เมาส์ขยับ (แอนิเมชัน) ทั้งที่เมาส์อยู่กับที่
  let at: { x: number; y: number } | null = null;
  const onMove = (e: PointerEvent) => {
    if (at && Math.hypot(e.screenX - at.x, e.screenY - at.y) < MOVE_PX) return;
    const first = !at;
    at = { x: e.screenX, y: e.screenY };
    if (!first) onInput();
  };
  for (const e of events) window.addEventListener(e, onInput, { capture: true, passive: true });
  window.addEventListener('pointermove', onMove, { capture: true, passive: true });
  return () => {
    for (const e of events) window.removeEventListener(e, onInput, { capture: true });
    window.removeEventListener('pointermove', onMove, { capture: true });
  };
}

/** ms = ปิงที่เขาวัดได้ · gone = ค่าของเขาถูกลบ (หลุด/ออกจากเกม) · seenAt = ได้ข่าวล่าสุด · activeAt = เห็นว่าเขาแตะหน้าจอล่าสุด */
export type PeerPing = { /** null = ต่ออยู่แต่ยังไม่รู้ปิง */ ms: number | null; seenAt: number; gone?: boolean; activeAt?: number; pf?: Platform };

export interface NetState {
  /** ต่อกับเซิร์ฟเวอร์อยู่ (หลุด = false) */
  connected: boolean;
  /** ปิงของเรา (ms) · null = ยังวัดไม่ได้ */
  rtt: number | null;
  /** กำลังรอเซิร์ฟเวอร์ตอบรับการวัดตั้งแต่เมื่อไร (ค้างนาน = ปิงสูงกว่าค่าล่าสุด) */
  probeSince: number | null;
  /** ปิงของที่นั่งอื่น (ค่าที่เขาวัดเอง) */
  peers: Partial<Record<TableSeat, PeerPing>>;
  /** จุดของ Cloudflare ที่แต่ละที่นั่งเข้ามา (BKK / SIN …) รวมของเรา · เฉพาะเซิร์ฟเวอร์ใหม่ */
  colo: Partial<Record<TableSeat, string>>;
  /** action ของเราที่ส่งไปแล้วยังไม่กลับมาตั้งแต่เมื่อไร (null = ไม่มีค้าง) */
  pendingSince: number | null;
}

const initial: NetState = { connected: true, rtt: null, probeSince: null, peers: {}, colo: {}, pendingSince: null };
export const useNet = create<NetState>(() => initial);

/** ปิงที่แสดง: ค่าที่วัดได้ หรือเวลาที่รอการวัดครั้งนี้อยู่ถ้านานกว่า (เน็ตค้างจะเห็นตัวเลขขึ้นเรื่อย ๆ) */
export function shownRtt(s: NetState, now = Date.now()): number | null {
  const waiting = s.probeSince ? now - s.probeSince : 0;
  if (s.rtt === null) return waiting > PROBE_MS ? waiting : null;
  return Math.max(s.rtt, waiting);
}

/** ระดับสัญญาณ: 3 = ดี · 2 = พอใช้ · 1 = ช้า · 0 = หลุด/ไม่ตอบสนอง */
export function pingLevel(ms: number | null, ok = true): 0 | 1 | 2 | 3 {
  if (!ok) return 0;
  if (ms === null) return 3;
  if (ms < 150) return 3;
  if (ms < 400) return 2;
  return 1;
}

/** action ที่ส่งไปแล้วยังไม่กลับมา */
const pending = new Map<number, number>();
/** ตอบช้ากว่านี้ = จดไว้ใน console (หาสาเหตุ: เน็ตช้า หรือห้องบนเซิร์ฟเวอร์เพิ่งตื่น) */
const SLOW_ACT_MS = 400;
let lastEcho = 0;
export function markSent(index: number) {
  pending.set(index, Date.now());
  if (useNet.getState().pendingSince === null) useNet.setState({ pendingSince: Date.now() });
}
export function markEchoed(index: number) {
  const sent = pending.get(index);
  if (sent === undefined) return;
  pending.delete(index);
  const now = Date.now();
  if (now - sent > SLOW_ACT_MS) console.info(`[net] action ${now - sent} ms · ping ${useNet.getState().rtt ?? '-'} ms · idle ${lastEcho ? Math.round((sent - lastEcho) / 1000) : '-'} s`);
  lastEcho = now;
  useNet.setState({ pendingSince: pending.size ? Date.now() : null });
}
export function clearPending() {
  pending.clear();
  if (useNet.getState().pendingSince !== null) useNet.setState({ pendingSince: null });
}

/**
 * เริ่มวัดการเชื่อมต่อของห้องเกม · seat = ที่นั่งของเรา (ผู้ชม = ไม่มี: ไม่เขียนปิงของตัวเอง แต่ยังเห็นของผู้เล่น)
 * คืนฟังก์ชันหยุด
 */
/** ห้องบนเซิร์ฟเวอร์ของเรา: สถานะมาจาก WebSocket (store.ts) · ที่นี่ฟังแค่การแตะจอ · คืนฟังก์ชันหยุด */
export function startLinkNet(onInput: () => void): () => void {
  useNet.setState({ ...initial, connected: false });
  clearPending();
  const unwatch = watchInput(() => {
    lastLocalInput = Date.now();
    onInput();
  });
  return () => {
    unwatch();
    clearPending();
    useNet.setState(initial);
  };
}

export function startNet(transport: Transport, code: string, seat: TableSeat | null): () => void {
  useNet.setState(initial);
  clearPending();
  const path = `rooms/${code}/pings`;
  let stopped = false;
  const lastN: Partial<Record<TableSeat, number>> = {};
  const lastA: Partial<Record<TableSeat, number>> = {};
  const unsubPeers = transport.watchPath(path, (v) => {
    const all = (v ?? {}) as Partial<Record<TableSeat, { ms?: number; n?: number; a?: number; pf?: string }>>;
    const now = Date.now();
    const prev = useNet.getState().peers;
    const peers: Partial<Record<TableSeat, PeerPing>> = {};
    for (const [k, p] of Object.entries(all) as [TableSeat, { ms?: number; n?: number; a?: number; pf?: string }][]) {
      if (k === seat || !p) continue;
      const fresh = p.n !== lastN[k];
      lastN[k] = p.n;
      // a เปลี่ยน = เขาแตะหน้าจอ (ค่าแรกที่เห็นไม่นับ)
      const active = p.a !== undefined && lastA[k] !== undefined && p.a !== lastA[k];
      lastA[k] = p.a;
      const activeAt = active ? now : prev[k]?.activeAt;
      const pf = asPlatform(p.pf);
      peers[k] = { ms: p.ms ?? 0, seenAt: fresh ? now : (prev[k]?.seenAt ?? now), ...(activeAt ? { activeAt } : {}), ...(pf ? { pf } : {}) };
    }
    // เคยเห็นแล้วหายไป = เซิร์ฟเวอร์ลบให้ตอนหลุด (หรือออกจากเกม)
    for (const [k, p] of Object.entries(prev) as [TableSeat, PeerPing][]) if (!peers[k] && p) peers[k] = { ...p, gone: true };
    useNet.setState({ peers });
  });
  const unsubConn =
    transport.watchConnected?.((c) => {
      useNet.setState({ connected: c });
      // ต่อกลับมาแล้ว: ตั้งให้เซิร์ฟเวอร์ลบปิงของเราเมื่อหลุดอีกครั้ง (ของเดิมถูกใช้ไปตอนหลุด)
      if (c && seat && !stopped) void transport.removeOnDisconnect(`${path}/${seat}`).catch(() => {});
    }) ?? (() => {});

  let n = 0;
  // การกระทำในเครื่อง (แตะ/คลิก/กดปุ่ม/ลาก) ตั้งแต่ปิงครั้งก่อน
  let acts = 0;
  let touched = false;
  const unwatchInput = watchInput(() => {
    touched = true;
    lastLocalInput = Date.now();
  });
  const samples: number[] = [];
  const probe = () => {
    if (stopped || !seat || useNet.getState().probeSince !== null) return;
    const t0 = Date.now();
    useNet.setState({ probeSince: t0 });
    if (touched) acts++;
    touched = false;
    transport
      .setPath(`${path}/${seat}`, { ms: useNet.getState().rtt ?? 0, n: ++n, a: acts, pf: detectPlatform() })
      .then(() => {
        if (stopped) return;
        samples.push(Date.now() - t0);
        if (samples.length > 3) samples.shift();
        // ค่ากลางของ 3 ครั้งล่าสุด (กันตัวเลขกระโดดจากครั้งเดียวที่สะดุด)
        const rtt = [...samples].sort((a, b) => a - b)[Math.floor(samples.length / 2)]!;
        useNet.setState({ rtt, probeSince: null });
      })
      .catch(() => {
        if (!stopped) useNet.setState({ probeSince: null });
      });
  };
  if (seat) {
    // ปิดแท็บ/เน็ตหลุด: เซิร์ฟเวอร์ลบปิงของเราให้ → เครื่องอื่นรู้ว่าเราหลุด
    void transport.removeOnDisconnect(`${path}/${seat}`).catch(() => {});
    probe();
  }
  const timer = setInterval(probe, PROBE_MS);
  return () => {
    stopped = true;
    clearInterval(timer);
    unwatchInput();
    unsubPeers();
    unsubConn();
    if (seat) void transport.removePath(`${path}/${seat}`).catch(() => {});
    clearPending();
    useNet.setState(initial);
  };
}

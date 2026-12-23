/**
 * จดข้อผิดพลาดที่ทำให้หน้าจอพัง (error ตอน render ที่ CrashGuard จับได้) ไว้แนบไปกับรายงานปัญหา
 * เก็บในเครื่องด้วย (localStorage) เผื่อผู้เล่นรีเฟรชหน้าก่อนกดแจ้งปัญหา
 * (ผู้เล่นรายงาน 86.14.0: จอดำทั้งหน้ากลางเกมบนมือถือ · ไม่มีตัวกัน error = React ถอดทั้งแอป)
 */
export type CrashInfo = {
  message: string;
  stack: string;
  /** ลำดับคอมโพเนนต์ที่พัง (React componentStack) */
  component: string;
  /** หน้าที่อยู่ตอนพัง */
  screen: string;
  at: number;
};

const KEY = 'bs-last-crash';
/** แนบกับรายงานปัญหาเฉพาะข้อผิดพลาดที่เกิดไม่เกินเท่านี้ */
const RECENT_MS = 60 * 60_000;

let last: CrashInfo | null = null;

const trimLines = (s: string | undefined | null, n: number) =>
  (s ?? '')
    .split('\n')
    .map((x) => x.trimEnd())
    .filter(Boolean)
    .slice(0, n)
    .join('\n');

export function noteCrash(error: unknown, componentStack: string | null | undefined, screen: string): CrashInfo {
  const e = error instanceof Error ? error : new Error(String(error));
  last = {
    message: `${e.name}: ${e.message}`.slice(0, 500),
    stack: trimLines(e.stack, 25).slice(0, 4000),
    component: trimLines(componentStack, 25).slice(0, 3000),
    screen,
    at: Date.now(),
  };
  try {
    localStorage.setItem(KEY, JSON.stringify(last));
  } catch {
    /* เก็บไม่ได้ก็ยังมีในหน่วยความจำ */
  }
  return last;
}

/** ข้อผิดพลาดล่าสุดที่ยังใหม่พอจะแนบ (ไม่มี = null) */
export function recentCrash(): CrashInfo | null {
  let c = last;
  if (!c) {
    try {
      const raw = localStorage.getItem(KEY);
      c = raw ? (JSON.parse(raw) as CrashInfo) : null;
    } catch {
      c = null;
    }
  }
  return c && Date.now() - c.at < RECENT_MS ? c : null;
}

/** แนบแล้ว = ไม่ต้องแนบซ้ำในรายงานถัดไป */
export function clearCrash(): void {
  last = null;
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ไม่เป็นไร */
  }
}

/** เนื้อไฟล์ crash.txt */
export function crashText(c: CrashInfo): string {
  return [`เวลา: ${new Date(c.at).toISOString()}`, `หน้า: ${c.screen}`, `ข้อผิดพลาด: ${c.message}`, '', 'stack:', c.stack, '', 'component:', c.component, ''].join('\n');
}

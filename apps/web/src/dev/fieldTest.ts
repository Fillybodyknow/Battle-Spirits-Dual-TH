/**
 * หน้าทดสอบ FPS ของสนาม (เฉพาะ dev server / build ที่ตั้ง VITE_PERF_HOOKS=1 · ไม่อยู่ในเว็บจริง): เปิด `/?fieldtest`
 * ข้ามหน้าล็อกอิน (บัญชีจำลอง) → สนามทดลอง + แผงปุ่ม เสีย/ได้ Life + สรุปเฟรมเรตช่วงสนามพังแต่ละครั้ง
 */
import type { PlayerId } from '@bs/engine';
import { account, useAccount } from '../account/account';
import { rendererChosen, resScale, setComfort, setRenderer } from '../gfx';
import { portalRoot } from '../portal';
import { useGame } from '../store';

const q = new URLSearchParams(location.search);
if (!q.get('online')) {
  // ลิงก์สั้น → ใส่ค่าที่เหลือให้
  location.replace(`/?fieldtest=1&online=local&field=${q.get('field') ?? 'grandRolo'}&scenario=${q.get('scenario') ?? 'touch'}`);
} else {
  if (!rendererChosen()) setRenderer('newgen');
  setComfort({ showFps: true });
  const t = setInterval(() => {
    if (useAccount.getState().user) return clearInterval(t);
    void account.signUpEmail(`test${Date.now()}@test.dev`, 'pass12345').catch(() => undefined);
  }, 1500);
  const wait = setInterval(() => {
    if (useGame.getState().screen !== 'game' || !document.querySelector('[data-mat]')) return;
    clearInterval(wait);
    panel();
  }, 500);
}

function life(player: PlayerId, n: number) {
  const g = useGame.getState();
  const s = structuredClone(g.state);
  const p = s.players[player];
  if (n < 0) {
    if (p.life.length <= 1) return false; // เหลือ 0 = จบเกม
    p.reserve.push(p.life.pop()!);
  } else {
    if (!p.reserve.length) return false;
    p.life.push(p.reserve.pop()!);
  }
  s.log = [...s.log, { type: n < 0 ? 'lifeLost' : 'lifeGained', player, amount: 1 }];
  useGame.setState({ state: s });
  return true;
}

/** วัดทุกเฟรม ms มิลลิวินาที */
const measure = (ms: number) =>
  new Promise<{ avg: number; low: number; worst: number }>((ok) => {
    const d: number[] = [];
    let start = 0;
    let last = 0;
    const f = (at: number) => {
      if (last) d.push(at - last);
      else start = at;
      last = at;
      if (at - start < ms) return void requestAnimationFrame(f);
      const s = [...d].sort((a, b) => b - a);
      const slow = s.slice(0, Math.max(1, Math.ceil(s.length * 0.05)));
      ok({ avg: Math.round((1000 * d.length) / (at - start)), low: Math.round((1000 * slow.length) / slow.reduce((a, b) => a + b, 0)), worst: Math.round(s[0] ?? 0) });
    };
    requestAnimationFrame(f);
  });

function panel() {
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:8px;top:50%;transform:translateY(-50%);z-index:9000;width:250px;padding:10px;border-radius:10px;background:rgba(8,12,24,.9);color:#e2e8f0;font-size:15px;line-height:1.5;touch-action:manipulation';
  const out = document.createElement('div');
  const lines: string[] = [];
  let busy = false;
  const run = async (name: string, act: () => boolean) => {
    if (busy) return;
    busy = true;
    if (act()) {
      out.textContent = `${name}: กำลังวัด…`;
      const m = await measure(3500);
      lines.unshift(`${name}: เฉลี่ย ${m.avg} · ช่วงแย่สุด ${m.low} · ค้างสุด ${m.worst} ms${resScale() < 1 ? ` · ภาพ ${Math.round(resScale() * 100)}%` : ''}`);
      out.innerText = lines.slice(0, 6).join('\n');
    }
    busy = false;
  };
  const btn = (label: string, f: () => void) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText = 'display:block;width:100%;min-height:44px;margin-bottom:6px;border-radius:8px;background:#1e3a5f;font-weight:700';
    b.onclick = f;
    box.append(b);
  };
  const tag = (p: PlayerId) => `${p === 'p1' ? 'เรา' : 'คู่แข่ง'} เหลือ ${useGame.getState().state.players[p].life.length - 1}`;
  btn('วัดตอนนิ่ง', () => void run('นิ่ง', () => true));
  btn('เราเสีย 1 Life', () => void run(tag('p1'), () => life('p1', -1)));
  btn('คู่แข่งเสีย 1 Life', () => void run(tag('p2'), () => life('p2', -1)));
  btn('เราได้ 1 Life คืน', () => void run('ได้คืน', () => life('p1', 1)));
  btn('เริ่มใหม่', () => location.reload());
  btn('ซ่อนแผงนี้', () => box.remove());
  out.style.cssText = 'font-size:13px;white-space:pre-wrap';
  box.append(out);
  portalRoot().append(box);
}

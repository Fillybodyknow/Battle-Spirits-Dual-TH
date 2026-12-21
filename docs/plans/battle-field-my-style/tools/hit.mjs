// ถ่ายจังหวะสนามพังในหน้าเล่นจริง: เปิด dev server พอร์ต 4352 แล้ว
//   FIELD=grandRolo PC=1 HITS=1,1,3 HEAL=1 node docs/plans/battle-field-my-style/tools/hit.mjs <โฟลเดอร์ปลายทาง>
import * as __fs from 'node:fs';
// ลบโปรไฟล์ Edge ชั่วคราวของรอบก่อน ๆ (เกิน 10 นาที) + ของรอบนี้ตอนจบ (กันดิสก์เต็ม)
for (const d of __fs.readdirSync(process.env.TEMP)) if (d.startsWith('bs-cap-')) { const p = process.env.TEMP + '/' + d; try { if (Date.now() - __fs.statSync(p).mtimeMs > 600000) __fs.rmSync(p, { recursive: true, force: true }); } catch {} }
process.on('exit', () => { for (const d of __fs.readdirSync(process.env.TEMP)) if (d.startsWith('bs-cap-')) { try { __fs.rmSync(process.env.TEMP + '/' + d, { recursive: true, force: true, maxRetries: 10, retryDelay: 150 }); } catch {} } });
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
const [, , outRoot] = process.argv; const scenario = process.env.SC ?? "touch"; const outDir = outRoot;
mkdirSync(outDir, { recursive: true });
const PORT = 9400 + Math.floor(Math.random() * 400);
const prof = `${process.env.TEMP}/bs-cap-${Date.now()}`;
const edge = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, '--window-size=1600,1000', '--no-first-run', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const kill = () => { try { edge.kill(); } catch {} };
setTimeout(() => { log('TIMEOUT'); kill(); process.exit(1); }, +(process.env.MAX ?? 900000));
let wsUrl = null;
for (let i = 0; i < 60 && !wsUrl; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json`, { signal: AbortSignal.timeout(1500) })).json();
    wsUrl = list.find((x) => x.type === 'page' && x.url === 'about:blank')?.webSocketDebuggerUrl ?? null;
  } catch {}
  if (!wsUrl) await sleep(300);
}
log('target', !!wsUrl);
const ws = new WebSocket(wsUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
log('ws open');
let id = 0;
const pending = new Map();
const frames = [];
let recording = false;
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
  if (d.method === 'Page.screencastFrame') {
    if (recording) frames.push({ t: d.params.metadata.timestamp, data: d.params.data });
    ws.send(JSON.stringify({ id: ++id, method: 'Page.screencastFrameAck', params: { sessionId: d.params.sessionId } }));
  }
  if (d.method === 'Runtime.consoleAPICalled' && /error|warn/.test(d.params.type)) log(d.params.type, d.params.args.map((a) => a.value ?? '').join(' ').slice(0, 700));
  if (d.method === 'Runtime.exceptionThrown') log('EXC', d.params.exceptionDetails.exception?.description?.slice(0, 200));
};
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (fn, ...args) => {
  const r = await send('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) log('eval error', r.result.exceptionDetails.exception?.description?.slice(0, 200));
  return r.result?.result?.value;
};
const click = async (x, y) => { for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); };
await send('Runtime.enable');
await send('Page.enable');
if (!process.env.PC) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }).catch(()=>{});
await send('Emulation.setDeviceMetricsOverride', process.env.PC ? { width: 1536, height: 760, deviceScaleFactor: 1.25, mobile: false } : { width: 844, height: 390, deviceScaleFactor: 3, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } });
await send('Page.navigate', { url: `http://localhost:${process.env.APP ?? 4352}/src/main.tsx` });
await sleep(1500);
await ev((r) => { localStorage.setItem('bs-renderer', r); return r; }, process.env.RENDERER ?? 'newgen');
if (process.env.THEME) await ev((t) => { for (const x of ['top','bottom']) localStorage.setItem('bs-ng-field-' + x, t); return 1; }, process.env.THEME);
if (process.env.Q) await ev((q) => { localStorage.setItem('bs-gfx', JSON.stringify({ quality: q })); return 1; }, process.env.Q);
await send('Page.navigate', { url: `http://localhost:${process.env.APP ?? 4352}/?online=local&scenario=${scenario}${process.env.FIELD ? "&field=" + process.env.FIELD : ""}` });
log('navigated');
await sleep(3000);
log('signup', await ev(async () => {
  const m = await import('/src/account/account.ts');
  await m.account.signUpEmail(`cap${Date.now()}@test.dev`, 'pass12345');
  return 'ok';
}));
await sleep(1500);
for (let k = 0; k < 15; k++) {
  if (await ev(() => !!document.querySelector('[data-field-card]'))) break;
  // แผงตั้งชื่อ (บัญชีใหม่): พิมพ์ชื่อก่อน
  if (await ev(() => { if (!/WELCOME · 1\/2/i.test(document.body.innerText)) return false; const i = [...document.querySelectorAll('input')].find((x) => x.offsetParent && !x.value && x.type !== 'password' && x.type !== 'email'); if (!i) return false; i.focus(); return true; })) {
    await send('Input.insertText', { text: 'Tester' });
    await sleep(300);
  }
  // แผงเลือกรูปโปรไฟล์: แตะรูปการ์ดรูปแรกก่อนยืนยัน
  const av = await ev(() => {
    if (!/WELCOME · 2\/2/i.test(document.body.innerText)) return null;
    const img = [...document.querySelectorAll('button img')].find((x) => x.offsetParent && x.getBoundingClientRect().width > 30);
    if (!img) return null;
    const r = img.getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2];
  });
  if (av) { await click(av[0], av[1]); await sleep(400); }
  const t = await ev(() => {
    const re = /แตะเพื่อเริ่ม|ข้าม|ไว้ทีหลัง|ไม่ใช่ตอนนี้|ตกลง|ยืนยัน|ถัดไป/;
    const el = [...document.querySelectorAll('button,[role=button]')].find((x) => re.test(x.textContent || '')) ?? [...document.querySelectorAll('div,span')].find((x) => x.children.length === 0 && /แตะเพื่อเริ่ม/.test(x.textContent || ''));
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2, (el.textContent || '').trim().slice(0, 24)];
  });
  if (t) { log('click', t[2]); await click(t[0], t[1]); }
  await sleep(1800);
}

log('dev board', await ev(() => document.querySelectorAll('[data-field-card]').length));
await ev(() => { document.querySelectorAll('button').forEach((b) => /ไว้ทีหลัง/.test(b.textContent || '') && b.click()); return 1; });
await sleep(6000);
const shot = async (n) => { const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 85 }); writeFileSync(`${outDir}/${n}.jpg`, Buffer.from(r.result.data, 'base64')); };
await ev(async () => { const urls = performance.getEntriesByType('resource').map((x) => x.name); window.__st = await import(urls.find((u) => /\/src\/store\.ts/.test(u))); return 1; });
// เสียไลฟ์ตามรายการ HITS (ฝั่งล่าง) แล้วถ่ายรัว ๆ ระหว่างสนามพัง → <ธีม>-<ครั้งที่>-<ms>.jpg · HEAL=1 = คืนไลฟ์ตอนจบแล้วถ่าย <ธีม>-heal.jpg
const steps = (process.env.HITS ?? '1,1,3').split(',').map(Number);
const life = (kind, n) => ev((kind, n) => { const s = structuredClone(__game.getState().state); const l = s.players.p1.life;
  if (kind === 'lifeLost') for (let i = 0; i < n; i++) s.players.p1.reserve.push(l.pop()); else for (let i = 0; i < n; i++) l.push(s.players.p1.reserve.pop());
  s.log = [...s.log, { type: kind, player: 'p1', amount: n }]; __game.setState({ state: s, fx: [] }); return l.length; }, kind, n);
await sleep(4000);
for (const [k, n] of steps.entries()) {
  await ev(() => { window.__gap = []; let p = performance.now(); const f = (t) => { window.__gap.push(Math.round(t - p)); p = t; if (window.__gap.length < 400) requestAnimationFrame(f); }; requestAnimationFrame(f); return 1; });
  const t0 = Date.now(); log('life', await life('lifeLost', n));
  // GAP=1 = วัดเฟรมอย่างเดียว ไม่ถ่าย (ถ่ายภาพ = เฟรมช้าเอง)
  if (process.env.GAP) { await sleep(4500); log('เฟรมที่ช้ากว่า 40 ms', JSON.stringify(await ev(() => window.__gap.map((g, i) => [i, g]).filter((x) => x[1] > 40)))); continue; }
  const shots = [];
  while (Date.now() - t0 < 5200) { const at = Date.now() - t0; const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 }); shots.push([at, r.result.data]); await sleep(60); }
  const step = Math.max(1, Math.floor(shots.length / 12));
  shots.forEach(([at, data], i) => { if (i % step === 0 || i === shots.length - 1) writeFileSync(`${outDir}/${process.env.FIELD ?? 'default'}-${k + 1}-${String(at).padStart(4, '0')}.jpg`, Buffer.from(data, 'base64')); });
  log('frames', shots.length);
}
if (process.env.HEAL) { log('heal', await life('lifeGained', 3)); await sleep(2500); await shot(`${process.env.FIELD}-heal`); }
kill(); process.exit(0);

import * as __fs from 'node:fs';
// ลบโปรไฟล์ Edge ชั่วคราวของรอบก่อน ๆ (เกิน 10 นาที) + ของรอบนี้ตอนจบ (กันดิสก์เต็ม)
for (const d of __fs.readdirSync(process.env.TEMP)) if (d.startsWith('bs-cap-')) { const p = process.env.TEMP + '/' + d; try { if (Date.now() - __fs.statSync(p).mtimeMs > 600000) __fs.rmSync(p, { recursive: true, force: true }); } catch {} }
process.on('exit', () => { for (const d of __fs.readdirSync(process.env.TEMP)) if (d.startsWith('bs-cap-')) { try { __fs.rmSync(process.env.TEMP + '/' + d, { recursive: true, force: true, maxRetries: 10, retryDelay: 150 }); } catch {} } });
// อัดฉากโจมตีจากสนามทดลอง: node cap.mjs <scenario> <attackerIndex> <blockerIndex|none> <outDir>
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
const [, , keysArg, outRoot] = process.argv; const scenario = "cutin"; const outDir = outRoot;
mkdirSync(outDir, { recursive: true });
const PORT = 9400 + Math.floor(Math.random() * 400);
const prof = `${process.env.TEMP}/bs-cap-${Date.now()}`;
const edge = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, '--window-size=1600,1000', '--no-first-run', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const kill = () => { try { edge.kill(); } catch {} };
setTimeout(() => { log('TIMEOUT'); kill(); process.exit(1); }, 240000);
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
await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: `http://localhost:${process.env.APP ?? 4352}/src/main.tsx` });
await sleep(1500);
await ev((r) => { localStorage.setItem('bs-renderer', r); return r; }, process.env.RENDERER ?? 'newgen');
await send('Page.navigate', { url: `http://localhost:${process.env.APP ?? 4352}/?online=local&scenario=${scenario}` });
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
log('board', await ev(() => document.querySelectorAll('[data-field-card]').length));
log('board', await ev(() => document.querySelectorAll('[data-field-card]').length));
const REND = process.env.RENDERER ?? 'newgen';
log('isNewGen', await ev(async () => (await import('/src/gfx.ts')).isNewGen()));
await sleep(2500);
const SLOW = Number(process.env.SLOW ?? 0.25);
await send('Animation.enable');
await send('Animation.setPlaybackRate', { playbackRate: SLOW });
await ev((f) => {
  const realNow = performance.now.bind(performance);
  const base = realNow();
  const vnow = () => base + (realNow() - base) * f;
  performance.now = vnow;
  const realDate = Date.now;
  const dBase = realDate();
  Date.now = () => dBase + (realDate() - dBase) * f;
  const rST = window.setTimeout.bind(window);
  window.setTimeout = (fn, d, ...a) => rST(fn, (d || 0) / f, ...a);
  const rRAF = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => rRAF(() => cb(vnow()));
  return true;
}, SLOW);
for (const key of keysArg.split(',')) {
  const special = key.endsWith('+');
  const k = key.replace('+', '');
  frames.length = 0;
  await send('Page.startScreencast', { format: 'jpeg', quality: 80, maxWidth: 1000, maxHeight: 625, everyNthFrame: 1 });
  await sleep(300);
  recording = true;
  log('cutin', await ev((a, b, m) => ((globalThis.__cutinMode = m), window.__cutin(a, b)), k, special, process.env.MODE ?? 'cut'));
  await sleep(Number(process.env.REC_MS ?? 3600) / SLOW);
  recording = false;
  await send('Page.stopScreencast');
  const dir = `${outRoot}/${key.replace('+', 'sp')}-${REND}`;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const t0 = frames[0]?.t ?? 0;
  const meta = frames.map((fr, i) => {
    const name = `f${String(i).padStart(4, '0')}.jpg`;
    writeFileSync(`${dir}/${name}`, Buffer.from(fr.data, 'base64'));
    return [name, Math.round((fr.t - t0) * 1000 * SLOW)];
  });
  writeFileSync(`${dir}/meta.json`, JSON.stringify(meta));
  log('saved', dir, frames.length);
  await sleep(1500);
}
ws.close();
kill();
process.exit(0);

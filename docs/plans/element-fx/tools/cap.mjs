// อัดฉากโจมตีจากสนามทดลอง: node cap.mjs <scenario> <attackerIndex> <blockerIndex|none> <outDir>
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
const [, , scenario, atkIdx, blkArg, outDir] = process.argv;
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
await send('Page.navigate', { url: `http://localhost:4352/?online=local&scenario=${scenario}` });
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
// เข้าแอทแท็คสเต็ปแล้วรอกระดานนิ่ง
const step = async (fn, ...a) => ev(fn, ...a);
log('decode', await ev(async () => {
  const m = await import('/src/sfx.ts');
  await m.preloadSfx(m.sfxPreloadList().filter((u) => u.includes('attack')), () => {});
  return JSON.stringify(m.attackBoomShape('attackFireBig'));
}));
await step(() => window.__game.getState().dispatch({ type: 'endMain', player: 'p1' }));
await sleep(3500);
await step(() => { const s = window.__game.getState().state; return s.phase; }).then((p) => log('phase', p));
const ids = await step(() => { const s = window.__game.getState().state; return { atk: s.players.p1.field, blk: s.players.p2.field }; });
// ประกาศโจมตี → ผ่านแฟลช → ป้องกัน/ไม่ป้องกัน → ผ่านแฟลช (อัดตั้งแต่ก่อนประกาศ)
const settle = async () => {
  for (let i = 0; i < 6; i++) {
    const r = await step(() => {
      const G = window.__game.getState();
      const s = G.state;
      if (s.choice) {
        // ตัวเลือกข้อความ = อันสุดท้าย (มักเป็น "ไม่ใช้") · เลือกการ์ด = ข้ามถ้าได้ ไม่งั้นใบแรก (เดิมส่ง 0 = ฉากค้าง เช่น Master Rare สีเขียวในสนามทดลอง)
        const c = s.choice;
        const pick = c.kind === 'option' ? c.options.length - 1 : c.kind === 'card' ? (c.optional ? null : c.candidates[0]) : c.kind === 'multiCard' ? { cards: c.candidates.slice(0, c.min ?? c.count ?? 1) } : 0;
        G.dispatch({ type: 'choose', player: c.player, pick });
        return 'choice';
      }
      if (s.flash) { G.dispatch({ type: 'passFlash', player: s.flash.priority }); return 'flash'; }
      return 'idle';
    });
    if (r === 'idle') return;
    await sleep(60);
  }
};
await step((a) => window.__game.getState().dispatch({ type: 'declareAttack', player: 'p1', attackerId: a }), ids.atk[Number(atkIdx)]);
await sleep(900);
await settle();
await sleep(200);
await sleep(1200);
// สโลว์ทั้งหน้า SLOW เท่า (นาฬิกา / setTimeout / rAF / Web Animations) แล้วอัด → ตอนประกอบ GIF คูณเวลาด้วย SLOW กลับเป็นความเร็วจริง
const SLOW = Number(process.env.SLOW ?? 0.25);
await send('Animation.enable');
await send('Animation.setPlaybackRate', { playbackRate: SLOW });
await ev((f) => {
  const realNow = performance.now.bind(performance);
  const base = realNow();
  const vnow = () => base + (realNow() - base) * f;
  performance.now = vnow;
  const realDate = Date.now;
  window.__realNow = realDate;
  const dBase = realDate();
  Date.now = () => dBase + (realDate() - dBase) * f;
  const rST = window.setTimeout.bind(window);
  window.setTimeout = (fn, d, ...a) => rST(fn, (d || 0) / f, ...a);
  const rRAF = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => rRAF(() => cb(vnow()));
  // จดเวลาจริงที่ฉากวิ่งชนเริ่ม (สำหรับวางเสียงในวิดีโอ)
  const seen = new Set();
  window.__game.subscribe((st) => {
    for (const fx of st.fx ?? []) if (fx.kind === 'charge' && !seen.has(fx.id)) { seen.add(fx.id); window.__charge = { real: realDate() + fx.delay / f, sound: fx.sound ?? null }; }
    // การ์ดถูกทำลายแบบมาตรฐาน (ไม่มี boom): เสียง impact/shatter แยกจากไฟล์วิ่งชน → จดเวลาให้ mkvid ใส่เสียงด้วย
    for (const fx of st.fx ?? []) if (fx.kind === 'ghost' && fx.mode === 'destroy' && !fx.boom && !seen.has(fx.id)) { seen.add(fx.id); (window.__ghosts ??= []).push({ real: realDate() + fx.delay / f }); }
  });
  return true;
}, SLOW);
await send('Page.startScreencast', { format: 'jpeg', quality: 70, maxWidth: 1000, maxHeight: 625, everyNthFrame: 1 });
await sleep(400);
recording = true;
if (blkArg === 'none') await step(() => window.__game.getState().dispatch({ type: 'noBlock', player: 'p2' }));
// หลายตัว "1,2" = ป้องกันพร้อมกัน (ผู้โจมตีบังคับป้องกัน 2 ตัว เช่น ไลโอ-บิท ใน attacksfxbig index 2)
else for (const b of blkArg.split(',')) { await step((id) => window.__game.getState().dispatch({ type: 'declareBlock', player: 'p2', blockerId: id }), ids.blk[Number(b)]); await sleep(150); }
await sleep(300);
await settle();
await sleep(Number(process.env.REC_MS ?? 4500) / SLOW);
recording = false;
await send('Page.stopScreencast');
log('frames', frames.length);
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
const t0 = frames[0]?.t ?? 0;
const meta = frames.map((f, i) => {
  const name = `f${String(i).padStart(4, '0')}.jpg`;
  writeFileSync(`${outDir}/${name}`, Buffer.from(f.data, 'base64'));
  return [name, Math.round((f.t - t0) * 1000 * SLOW)];
});
writeFileSync(`${outDir}/meta.json`, JSON.stringify(meta));
const ch = await ev(async () => {
  const m = await import('/src/sfx.ts');
  const c = window.__charge;
  return c ? { real: c.real, sound: c.sound, shape: c.sound ? m.attackBoomShape(c.sound.name) : null, ghosts: window.__ghosts ?? [] } : null;
});
if (ch) {
  ch.startMs = Math.round((ch.real / 1000 - t0) * 1000 * SLOW);
  ch.ghostMs = ch.ghosts.map((g) => Math.round((g.real / 1000 - t0) * 1000 * SLOW));
  delete ch.ghosts;
  writeFileSync(`${outDir}/charge.json`, JSON.stringify(ch));
  log('charge', JSON.stringify(ch));
}
ws.close();
kill();
process.exit(0);

// วาดพื้นสนามเปล่าของธีม (ไม่ต้องเข้าเกม · เร็ว ใช้ตอนแต่ง shader): เปิด dev server พอร์ต 4352 แล้ว
//   node docs/plans/battle-field-my-style/tools/floor.mjs <โฟลเดอร์ปลายทาง (มีอยู่แล้ว)> <idธีม> [idธีม…]
//   สนามพัง: HITS=<เสียไลฟ์กี่ดวงฝั่งล่าง>[,<ฝั่งบน>] node …/floor.mjs <โฟลเดอร์> <idธีม>   (ไลฟ์ตั้งต้น 5)
import { spawn } from 'node:child_process'; import { writeFileSync, rmSync } from 'node:fs';
const [, , out, ...ids] = process.argv; const [HB = 0, HT = 0] = (process.env.HITS ?? '0').split(',').map(Number); const PORT = 9400 + Math.floor(Math.random() * 400); const prof = `${process.env.TEMP}/bs-cap-${Date.now()}`;
const edge = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, '--no-first-run', '--enable-gpu', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const done = async (c) => { edge.kill(); await sleep(800); try { rmSync(prof, { recursive: true, force: true }); } catch {} process.exit(c); };
setTimeout(() => { console.log('TIMEOUT'); done(1); }, 200000);
let u; for (let i = 0; i < 60 && !u; i++) { try { u = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((x) => x.type === 'page')?.webSocketDebuggerUrl; } catch {} if (!u) await sleep(300); }
const ws = new WebSocket(u); await new Promise((r) => (ws.onopen = r)); let id = 0; const P = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (P.has(d.id)) P.get(d.id)(d); if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') console.log('ERR', d.params.args.map((a) => a.value ?? '').join(' ').slice(0, 1800)); };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; P.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Runtime.enable'); await send('Page.enable'); await send('Page.navigate', { url: 'http://localhost:4352/src/main.tsx' }); await sleep(1200);
for (const t of ids) {
  const r = await send('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: `(async () => {
    const A = await import('/src/components/newgen/arena.ts?t=${Date.now()}'); const D = await import('/src/fieldDamage.ts'); const hits = (p, n) => D.fieldHits({ log: Array.from({ length: n }, () => ({ type: 'lifeLost', player: p, amount: 1 })), config: { initialLife: 5 }, players: { [p]: { life: Array(Math.max(0, 5 - n)).fill('x') } } }, p); const F = await import('/src/components/newgen/fieldThemes.ts?t=${Date.now()}'); const T = await (await import('/src/components/newgen/Stage.ts')).loadThree();
    const [a, b] = '${t}'.split('+'); const top = F.FIELD_THEMES[b ?? a], bot = F.FIELD_THEMES[a];
    const r = new T.WebGLRenderer({ preserveDrawingBuffer: true }); r.setSize(1700, 1160);
    const rot = (q) => ({ x: 1280 - q.x - q.w, y: 860 - q.y - q.h, w: q.w, h: q.h });
    const field = { x: 145, y: 455, w: 1010, h: 385 }; const slots = [{ x: 14, y: 455, w: 118, h: 125 }, { x: 14, y: 590, w: 118, h: 85 }, { x: 14, y: 685, w: 118, h: 155 }, { x: 1166, y: 455, w: 106, h: 90 }, { x: 1166, y: 555, w: 106, h: 285 }];
    const Z = [{ x: 153, y: 461, w: 994, h: 212 }, { x: 330, y: 682, w: 640, h: 152 }, { x: 153, y: 682, w: 168, h: 152 }, { x: 979, y: 682, w: 168, h: 152 }]; const t0 = performance.now();
    const k = await A.bakeArena(T, r, { view: { x: -210, y: -110, w: 1700, h: 1160 }, board: { x: 0, y: 0, w: 1280, h: 860 }, mid: 430, scale: 1, top: { hits: hits('p2', ${HT}), theme: top, field: rot(field), slots: slots.map(rot), zones: Z.map(rot) }, bottom: { hits: hits('p1', ${HB}), theme: bot, field, slots, zones: Z } }, 1, 4096);
    const s = new T.Scene(); const m = new T.ShaderMaterial({ side: 2, depthTest: false, vertexShader: 'varying vec2 vUv; void main(){ vUv = vec2(uv.x, 1.0 - uv.y); gl_Position = vec4(position.xy,0.,1.); }', fragmentShader: A.ARENA_SHOW_FRAG, uniforms: { uColor: { value: k.color.texture }, uEmis: { value: k.emis.texture }, uTime: { value: 0 }, uMotion: { value: 1 }, uOpacity: { value: 1 } } });
    const q = new T.Mesh(new T.PlaneGeometry(2, 2), m); q.frustumCulled = false; s.add(q); r.render(s, new T.Camera());
    const g = r.getContext(); const ei = g.getExtension('WEBGL_debug_renderer_info');
    const d = r.domElement.toDataURL('image/jpeg', 0.9); r.dispose(); return [d, Math.round(performance.now() - t0), g.getParameter(ei.UNMASKED_RENDERER_WEBGL)];
  })()` });
  const v = r.result?.result?.value; if (!v) { console.log(t, JSON.stringify(r).slice(0, 600)); continue; }
  const file = `${out}/${t}${HB + HT ? '-' + HB + '-' + HT : ''}.jpg`; let buf = Buffer.from(v[0].split(',')[1], 'base64');
  // ตัดแถบริมภาพ 30 หน่วยทิ้ง (แถบที่กดความสูงลงกันฉายเลยขอบภาพ · ในเกมอยู่ในส่วนที่วาดเผื่อนอกจอเสมอ: Board.tsx เผื่อ 4% ของกว้างกระดาน ≈ 51 + 40 ล่าง) · FULL=1 = ทั้งแผ่น
  if (!process.env.FULL) { const sharp = (await import('../../../../node_modules/sharp/lib/index.js')).default; const m = 30; buf = await sharp(buf).extract({ left: m, top: m, width: 1700 - 2 * m, height: 1160 - 2 * m }).jpeg({ quality: 90 }).toBuffer(); }
  writeFileSync(file, buf); console.log(t, v[1] + 'ms', v[2]);
}
await done(0);

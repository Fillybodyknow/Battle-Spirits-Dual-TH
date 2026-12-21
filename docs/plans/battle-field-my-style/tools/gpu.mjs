// วัดเวลาการ์ดจอ (ms) ของแต่ละขั้นตอนตอนสนามพัง: node …/tools/gpu.mjs <โฟลเดอร์> <idธีม> · W=กว้างภาพ (ค่าเริ่ม 1475 = โน้ตบุ๊ก 1366×768)
import { spawn } from 'node:child_process'; import { writeFileSync, rmSync } from 'node:fs';
const [, , out, ...ids] = process.argv; const HITS = (process.env.HITS ?? '1,3,5').split(',').map(Number); const AGES = (process.env.AGES ?? '0.06,0.2,0.45,0.9,1.5,3.4').split(',').map(Number); const PORT = 9400 + Math.floor(Math.random() * 400); const prof = `${process.env.TEMP}/bs-cap-${Date.now()}`;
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
    const Z = [{ x: 153, y: 461, w: 994, h: 212 }, { x: 330, y: 682, w: 640, h: 152 }, { x: 153, y: 682, w: 168, h: 152 }, { x: 979, y: 682, w: 168, h: 152 }]; const B = await import('/src/components/newgen/fieldBreak.ts?t=${Date.now()}');
    const view = { x: -210, y: -110, w: 1700, h: 1160 }, board = { x: 0, y: 0, w: 1280, h: 860 };
    const bake = (n, from) => A.bakeArena(T, r, { view, board, mid: 430, scale: 1, top: { hits: [], theme: top, field: rot(field), slots: slots.map(rot), zones: Z.map(rot) }, bottom: { hits: hits('p1', n), theme: bot, field, slots, zones: Z } }, 1, 4096, () => true, from ? { from, side: 'bottom' } : undefined);
    const gl = r.getContext(); const X = gl.getExtension('EXT_disjoint_timer_query_webgl2'); if (!X) return 'no timer';
    const qs = []; let tag = ''; const real = r.render.bind(r); r.render = (sc, c) => { const q = gl.createQuery(); gl.beginQuery(X.TIME_ELAPSED_EXT, q); real(sc, c); gl.endQuery(X.TIME_ELAPSED_EXT); qs.push([tag, q]); };
    const read = async () => { const o = {}; for (const [t, q] of qs.splice(0)) { for (let i = 0; i < 200 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); i++) await new Promise((k) => setTimeout(k, 5)); (o[t] ??= []).push(+(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6).toFixed(3)); } return o; };
    tag = 'warm'; const w = await bake(0); const w1 = await bake(1, w); const w2 = await bake(4, w1); await read();
    tag = 'full0'; const p0 = await bake(0); tag = 'full4'; const p4 = await bake(4); tag = 'patch1'; const q1 = await bake(1, p0); tag = 'patch4'; const nx = await bake(4, q1);
    const res = await read(); const fresh = hits('p1', 4).slice(1);
    r.setSize(${+(process.env.W ?? 1475)}, Math.round(${+(process.env.W ?? 1475)} * 1160 / 1700));
    const mk = (age) => new T.ShaderMaterial({ side: 2, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv = vec2(uv.x, 1.0 - uv.y); gl_Position = vec4(position.xy,0.,1.); }', fragmentShader: A.ARENA_SHOW_FRAG, uniforms: { uColor: { value: q1.color.texture }, uEmis: { value: q1.emis.texture }, uColor2: { value: nx.color.texture }, uEmis2: { value: nx.emis.texture }, uTime: { value: 0 }, uMotion: { value: 1 }, uOpacity: { value: 1 }, uAge: { value: age }, uMid: { value: 540 / 1160 }, uUnits: { value: new T.Vector2(1700, 1160) }, uPop: { value: Array.from({ length: 16 }, (_, i) => new T.Vector2(...(B.BREAK_POP[i] ?? B.BREAK_POP[0]))) }, uHit: { value: [0, 1, 2, 3].map((i) => { const f = fresh[i]; return f ? new T.Vector4((640 + f.x * 640 + 210) / 1700, (430 + f.y * 430 + 110) / 1160, f.sev, bot.shader) : new T.Vector4(); }) } } });
    const cam = new T.OrthographicCamera(0, 1700, 0, -1160, -1, 1);
    const one = (m) => { const s = new T.Scene(); const q = new T.Mesh(new T.PlaneGeometry(2, 2), m); q.frustumCulled = false; s.add(q); return s; };
    const idle = one(mk(0)), anim = one(mk(0.6)); const deb = new T.Scene(); for (const f of fresh) { const b = B.createBurst(T, bot.shader, f.sev, f.seed, false); b.mesh.matrix.makeScale(1, -1, 1).setPosition(640 + f.x * 640 + 210, -(430 + f.y * 430 + 110), 0); b.tick(0.6); deb.add(b.mesh); }
    for (let i = 0; i < 25; i++) for (const [t, sc] of [['idle', idle], ['anim', anim], ['debris', deb]]) { tag = i < 5 ? 'x' : t; r.render(sc, cam); if (i % 5 === 0) await new Promise((k) => requestAnimationFrame(k)); }
    Object.assign(res, await read()); delete res.x; r.dispose(); return res;
  })()` });
  const v = r.result?.result?.value; if (!v) { console.log(t, JSON.stringify(r).slice(0, 600)); continue; }
  if (typeof v === 'string') { console.log(v); continue; }
  console.log(t); for (const [k, x] of Object.entries(v)) console.log(k.padEnd(8), 'รวม', x.reduce((a, b) => a + b, 0).toFixed(2), '· มากสุดต่อเฟรม', Math.max(...x).toFixed(2), '· กลาง', [...x].sort((a, b) => a - b)[x.length >> 1], x.length < 40 && x.length !== 20 ? JSON.stringify(x) : '');
}
await done(0);

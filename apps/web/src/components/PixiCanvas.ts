/**
 * ตัวแปลงคำสั่ง canvas 2D → PixiJS (ทดลอง · ตั้งค่า "ระเบิดแบบใหม่ (WebGL)")
 * ให้โค้ดวาด FX ธาตุตอนโจมตีเดิม (ElementFx.tsx · อนุมัติแล้วทั้ง 6 ธาตุ) วาดบน WebGL ได้โดยไม่ต้องแก้รูปทรง
 * แล้วค่อยอัปเกรดบน Pixi (แสงเรือง ฯลฯ) · ปิดสวิตช์ = canvas 2D เดิม
 *
 * รองรับเฉพาะคำสั่งที่ ElementFx ใช้: path (moveTo/lineTo/quadratic/bezier/arc/ellipse/closePath/rect) · fill/stroke · fillRect/strokeRect
 * gradient (linear/radial) · drawImage (canvas/ภาพ) · save/restore/translate/rotate/scale/setTransform · globalAlpha
 * globalCompositeOperation (lighter = บวกสี · source-over) · lineWidth/lineCap/lineJoin · clip (ด้วย mask)
 * เฟรมใหม่ = clearRect ทั้งแผ่น (ElementFx ล้างทุกเฟรมก่อนวาด)
 *
 * พิกัด: px ของ canvas เดิม (คูณ dpr แล้ว) · ชั้นราก (root) ย่อกลับเป็น px หน้าเว็บด้วย scale 1/dpr
 */
import type { Container, FillGradient, Graphics, Sprite, Texture } from 'pixi.js';

type Pixi = typeof import('pixi.js');
type Mat = [number, number, number, number, number, number];

/** gradient ที่ ElementFx สร้าง: จดพิกัด + สีไว้ แปลงเป็น FillGradient ตอน fill (ตามเมทริกซ์ ณ ตอนนั้น เหมือน canvas) */
class ShimGradient {
  stops: [number, string][] = [];
  constructor(
    readonly kind: 'linear' | 'radial',
    readonly c: number[],
  ) {}
  addColorStop(offset: number, color: string) {
    this.stops.push([Math.max(0, Math.min(1, offset)), color]);
  }
}

type State = { m: Mat; alpha: number; comp: string; fill: string | ShimGradient; strokeS: string | ShimGradient; lw: number; cap: string; join: string; clipDepth: number };

const BLEND: Record<string, string> = { lighter: 'add', 'source-over': 'normal', screen: 'screen', multiply: 'multiply' };

export class PixiCanvas2D {
  private PIXI: Pixi;
  private root: Container;
  /** เป้าที่วาดลงตอนนี้ (root หรือกล่องที่มี mask ของ clip) */
  private target: Container;
  private targets: Container[] = [];
  private st: State = { m: [1, 0, 0, 1, 0, 0], alpha: 1, comp: 'source-over', fill: '#000', strokeS: '#000', lw: 1, cap: 'butt', join: 'miter', clipDepth: 0 };
  private stack: State[] = [];
  /** path ปัจจุบัน: subpath ละชุดจุด (พิกัดโลก) */
  private subs: { pts: number[]; closed: boolean }[] = [];
  private gPool: Graphics[] = [];
  private sPool: Sprite[] = [];
  private gi = 0;
  private si = 0;
  private cur: Graphics | null = null;
  private curBlend = '';
  private colorCache = new Map<string, { color: number; alpha: number }>();
  private texCache = new WeakMap<object, Texture>();
  private radCache = new Map<string, HTMLCanvasElement>();
  private frameGrads: FillGradient[] = [];
  private frameClips: Container[] = [];
  /** ให้ ElementFx อ่าน (canvas.width ฯลฯ ไม่ได้ใช้จากตรงนี้) */
  canvas: HTMLCanvasElement;

  /** ชั้นแสงเรือง (bloom): ทุกอย่างที่วาดแบบบวกแสง (lighter) ถูกส่งซ้ำมาที่นี่ (ใช้ geometry/texture ร่วมกัน ไม่สร้างใหม่) · ชั้นนี้เบลอแล้วบวกทับ */
  private glow: Container | null;
  private glowTwins = new Map<Graphics, Graphics>();
  private gsPool: Sprite[] = [];
  private gsi = 0;

  constructor(PIXI: Pixi, root: Container, canvas: HTMLCanvasElement, glow: Container | null = null) {
    this.PIXI = PIXI;
    this.root = root;
    this.target = root;
    this.canvas = canvas;
    this.glow = glow;
  }
  /** ส่งซ้ำเข้าชั้นแสงเรืองได้ไหม (บวกแสง + ไม่อยู่ใน clip: แสงเรืองไม่ถูกตัดตามกรอบ = ไม่ส่ง) */
  private glowing(blend: string) {
    return this.glow !== null && blend === 'add' && this.target === this.root;
  }

  // ---------------------------------------------------------------- state
  get globalAlpha() {
    return this.st.alpha;
  }
  set globalAlpha(v: number) {
    this.st.alpha = v;
  }
  get globalCompositeOperation() {
    return this.st.comp;
  }
  set globalCompositeOperation(v: string) {
    this.st.comp = v;
  }
  get fillStyle(): string | ShimGradient {
    return this.st.fill;
  }
  set fillStyle(v: string | ShimGradient) {
    this.st.fill = v;
  }
  get strokeStyle(): string | ShimGradient {
    return this.st.strokeS;
  }
  set strokeStyle(v: string | ShimGradient) {
    this.st.strokeS = v;
  }
  get lineWidth() {
    return this.st.lw;
  }
  set lineWidth(v: number) {
    this.st.lw = v;
  }
  get lineCap() {
    return this.st.cap;
  }
  set lineCap(v: string) {
    this.st.cap = v;
  }
  get lineJoin() {
    return this.st.join;
  }
  set lineJoin(v: string) {
    this.st.join = v;
  }
  save() {
    this.stack.push({ ...this.st, m: [...this.st.m] as Mat });
    this.st.clipDepth = this.targets.length;
  }
  restore() {
    const s = this.stack.pop();
    if (!s) return;
    // ปลด clip ที่ตั้งหลัง save นี้
    while (this.targets.length > s.clipDepth) this.target = this.targets.pop()!;
    this.st = s;
    this.cur = null;
  }
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number) {
    this.st.m = [a, b, c, d, e, f];
  }
  private mul(a: number, b: number, c: number, d: number, e: number, f: number) {
    const [A, B, C, D, E, F] = this.st.m;
    this.st.m = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F];
  }
  translate(x: number, y: number) {
    this.mul(1, 0, 0, 1, x, y);
  }
  rotate(r: number) {
    const c = Math.cos(r);
    const s = Math.sin(r);
    this.mul(c, s, -s, c, 0, 0);
  }
  scale(x: number, y: number) {
    this.mul(x, 0, 0, y, 0, 0);
  }
  private tx(x: number, y: number): [number, number] {
    const [a, b, c, d, e, f] = this.st.m;
    return [a * x + c * y + e, b * x + d * y + f];
  }
  private get sc() {
    const [a, b, c, d] = this.st.m;
    return Math.sqrt(Math.abs(a * d - b * c)) || 1;
  }

  // ---------------------------------------------------------------- path
  beginPath() {
    this.subs = [];
  }
  private last(): { pts: number[]; closed: boolean } {
    let s = this.subs[this.subs.length - 1];
    if (!s || s.closed) {
      s = { pts: [], closed: false };
      this.subs.push(s);
    }
    return s;
  }
  moveTo(x: number, y: number) {
    const s = { pts: [] as number[], closed: false };
    s.pts.push(...this.tx(x, y));
    this.subs.push(s);
  }
  lineTo(x: number, y: number) {
    this.last().pts.push(...this.tx(x, y));
  }
  quadraticCurveTo(cx: number, cy: number, x: number, y: number) {
    const s = this.last();
    const n = s.pts.length;
    if (n < 2) return this.lineTo(x, y);
    const [x0, y0] = [s.pts[n - 2]!, s.pts[n - 1]!];
    const [c1x, c1y] = this.tx(cx, cy);
    const [x1, y1] = this.tx(x, y);
    const N = 10;
    for (let i = 1; i <= N; i++) {
      const t = i / N;
      const u = 1 - t;
      s.pts.push(u * u * x0 + 2 * u * t * c1x + t * t * x1, u * u * y0 + 2 * u * t * c1y + t * t * y1);
    }
  }
  bezierCurveTo(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number) {
    const s = this.last();
    const n = s.pts.length;
    if (n < 2) return this.lineTo(x, y);
    const [x0, y0] = [s.pts[n - 2]!, s.pts[n - 1]!];
    const [ax, ay] = this.tx(c1x, c1y);
    const [bx, by] = this.tx(c2x, c2y);
    const [x1, y1] = this.tx(x, y);
    const N = 14;
    for (let i = 1; i <= N; i++) {
      const t = i / N;
      const u = 1 - t;
      s.pts.push(u * u * u * x0 + 3 * u * u * t * ax + 3 * u * t * t * bx + t * t * t * x1, u * u * u * y0 + 3 * u * u * t * ay + 3 * u * t * t * by + t * t * t * y1);
    }
  }
  ellipse(x: number, y: number, rx: number, ry: number, rot: number, a0: number, a1: number, ccw = false) {
    let sweep = a1 - a0;
    if (ccw) {
      if (sweep > 0) sweep = sweep - Math.PI * 2 * Math.ceil(sweep / (Math.PI * 2));
      if (sweep === 0 && a1 !== a0) sweep = -Math.PI * 2;
    } else {
      if (sweep < 0) sweep = sweep + Math.PI * 2 * Math.ceil(-sweep / (Math.PI * 2));
    }
    if (Math.abs(sweep) > Math.PI * 2) sweep = Math.sign(sweep) * Math.PI * 2;
    const r = Math.max(rx, ry) * this.sc;
    const N = Math.max(8, Math.min(96, Math.ceil((Math.abs(sweep) / (Math.PI * 2)) * Math.max(16, r * 0.6))));
    const s = this.last();
    const cr = Math.cos(rot);
    const sr = Math.sin(rot);
    for (let i = 0; i <= N; i++) {
      const a = a0 + (sweep * i) / N;
      const px = Math.cos(a) * rx;
      const py = Math.sin(a) * ry;
      s.pts.push(...this.tx(x + px * cr - py * sr, y + px * sr + py * cr));
    }
  }
  arc(x: number, y: number, r: number, a0: number, a1: number, ccw = false) {
    this.ellipse(x, y, r, r, 0, a0, a1, ccw);
  }
  rect(x: number, y: number, w: number, h: number) {
    this.moveTo(x, y);
    this.lineTo(x + w, y);
    this.lineTo(x + w, y + h);
    this.lineTo(x, y + h);
    this.closePath();
  }
  closePath() {
    const s = this.subs[this.subs.length - 1];
    if (!s) return;
    s.closed = true;
  }

  // ---------------------------------------------------------------- gradient
  createLinearGradient(x0: number, y0: number, x1: number, y1: number) {
    return new ShimGradient('linear', [x0, y0, x1, y1]);
  }
  createRadialGradient(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number) {
    return new ShimGradient('radial', [x0, y0, r0, x1, y1, r1]);
  }
  private grad(g: ShimGradient): FillGradient | null {
    if (g.stops.length === 0) return null;
    const colorStops = g.stops.map(([offset, color]) => ({ offset, color }));
    let fg: FillGradient;
    if (g.kind === 'linear') {
      const [x0, y0, x1, y1] = g.c as [number, number, number, number];
      const [sx, sy] = this.tx(x0, y0);
      const [ex, ey] = this.tx(x1, y1);
      fg = new this.PIXI.FillGradient({ type: 'linear', start: { x: sx, y: sy }, end: { x: ex, y: ey }, colorStops, textureSpace: 'global' });
    } else {
      const [x0, y0, r0, x1, y1, r1] = g.c as [number, number, number, number, number, number];
      const [cx, cy] = this.tx(x0, y0);
      const [ox, oy] = this.tx(x1, y1);
      const k = this.sc;
      fg = new this.PIXI.FillGradient({ type: 'radial', center: { x: cx, y: cy }, innerRadius: Math.max(0, r0 * k), outerCenter: { x: ox, y: oy }, outerRadius: Math.max(0.01, r1 * k), colorStops, textureSpace: 'global' });
    }
    this.frameGrads.push(fg);
    return fg;
  }
  private color(c: string) {
    let v = this.colorCache.get(c);
    if (!v) {
      const col = new this.PIXI.Color(c);
      v = { color: col.toNumber(), alpha: col.alpha };
      this.colorCache.set(c, v);
    }
    return v;
  }

  // ---------------------------------------------------------------- output
  private gfx(): Graphics {
    const blend = BLEND[this.st.comp] ?? 'normal';
    if (this.cur && this.curBlend === blend && this.cur.parent === this.target) return this.cur;
    let g = this.gPool[this.gi];
    if (!g) {
      g = new this.PIXI.Graphics();
      this.gPool.push(g);
    }
    this.gi++;
    g.clear();
    g.blendMode = blend as Graphics['blendMode'];
    this.target.addChild(g);
    if (this.glow && this.glowing(blend)) {
      let tw = this.glowTwins.get(g);
      if (!tw) {
        tw = new this.PIXI.Graphics(g.context);
        this.glowTwins.set(g, tw);
      }
      tw.blendMode = 'add';
      this.glow.addChild(tw);
    }
    this.cur = g;
    this.curBlend = blend;
    return g;
  }
  private style(s: string | ShimGradient): { fill?: FillGradient; color?: number; alpha: number } | null {
    if (typeof s === 'string') {
      const c = this.color(s);
      return { color: c.color, alpha: c.alpha * this.st.alpha };
    }
    const fg = this.grad(s);
    return fg ? { fill: fg, alpha: this.st.alpha } : null;
  }
  fill() {
    if (this.st.alpha <= 0) return;
    const sty = this.style(this.st.fill);
    if (!sty) return;
    const g = this.gfx();
    for (const s of this.subs) {
      if (s.pts.length < 6) continue;
      g.poly(s.pts, true).fill(sty);
    }
  }
  stroke() {
    if (this.st.alpha <= 0) return;
    const sty = this.style(this.st.strokeS);
    if (!sty) return;
    const g = this.gfx();
    const width = this.st.lw * this.sc;
    for (const s of this.subs) {
      if (s.pts.length < 4) continue;
      g.poly(s.pts, s.closed).stroke({ ...sty, width, cap: this.st.cap as 'butt' | 'round' | 'square', join: this.st.join as 'miter' | 'round' | 'bevel' });
    }
  }
  fillRect(x: number, y: number, w: number, h: number) {
    // gradient วงกลมเต็มสี่เหลี่ยม (แสงย้อมขอบจอ): FillGradient แบบ radial ของ Pixi ไม่เคารพรัศมีด้านใน (ทั้งจอเป็นสีเดียว)
    // → วาดด้วย canvas 2D ย่อส่วน (แคชตามค่า) แล้วแปะเป็น sprite
    const fs = this.st.fill;
    if (typeof fs !== 'string' && fs.kind === 'radial') {
      const key = fs.c.map((v) => Math.round(v)).join(',') + '|' + fs.stops.map((p) => p.join(':')).join(',') + '|' + [x, y, w, h].map(Math.round).join(',');
      let cv = this.radCache.get(key);
      if (!cv) {
        const k = Math.min(1, 256 / Math.max(w, h, 1));
        cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(w * k));
        cv.height = Math.max(1, Math.round(h * k));
        const g = cv.getContext('2d')!;
        g.scale(k, k);
        g.translate(-x, -y);
        const [x0, y0, r0, x1, y1, r1] = fs.c as [number, number, number, number, number, number];
        const gr = g.createRadialGradient(x0, y0, r0, x1, y1, r1);
        for (const [o, c] of fs.stops) gr.addColorStop(o, c);
        g.fillStyle = gr;
        g.fillRect(x, y, w, h);
        if (this.radCache.size > 24) this.radCache.clear();
        this.radCache.set(key, cv);
      }
      this.drawImage(cv, x, y, w, h);
      return;
    }
    const keep = this.subs;
    this.subs = [];
    this.rect(x, y, w, h);
    this.fill();
    this.subs = keep;
  }
  strokeRect(x: number, y: number, w: number, h: number) {
    const keep = this.subs;
    this.subs = [];
    this.rect(x, y, w, h);
    this.stroke();
    this.subs = keep;
  }
  /** ล้างทั้งแผ่น = เริ่มเฟรมใหม่ */
  clearRect() {
    this.beginFrame();
  }
  clip() {
    const mask = new this.PIXI.Graphics();
    for (const s of this.subs) if (s.pts.length >= 6) mask.poly(s.pts, true).fill({ color: 0xffffff });
    const box = new this.PIXI.Container();
    box.addChild(mask);
    const inner = new this.PIXI.Container();
    inner.mask = mask;
    box.addChild(inner);
    this.target.addChild(box);
    this.frameClips.push(box);
    this.targets.push(this.target);
    this.target = inner;
    this.cur = null;
  }
  drawImage(img: CanvasImageSource, a: number, b: number, c?: number, d?: number) {
    if (this.st.alpha <= 0) return;
    const src = img as HTMLCanvasElement;
    const iw = src.width || 1;
    const ih = src.height || 1;
    const dw = c ?? iw;
    const dh = d ?? ih;
    let tex = this.texCache.get(src);
    if (!tex) {
      tex = this.PIXI.Texture.from(src);
      this.texCache.set(src, tex);
    }
    let sp = this.sPool[this.si];
    if (!sp) {
      sp = new this.PIXI.Sprite();
      this.sPool.push(sp);
    }
    this.si++;
    sp.texture = tex;
    const [m0, m1, m2, m3, m4, m5] = this.st.m;
    const sx = dw / iw;
    const sy = dh / ih;
    sp.setFromMatrix(new this.PIXI.Matrix(m0 * sx, m1 * sx, m2 * sy, m3 * sy, m0 * a + m2 * b + m4, m1 * a + m3 * b + m5));
    sp.alpha = this.st.alpha;
    sp.blendMode = (BLEND[this.st.comp] ?? 'normal') as Sprite['blendMode'];
    this.target.addChild(sp);
    if (this.glow && this.glowing(sp.blendMode)) {
      let tw = this.gsPool[this.gsi];
      if (!tw) {
        tw = new this.PIXI.Sprite();
        this.gsPool.push(tw);
      }
      this.gsi++;
      tw.texture = tex;
      tw.setFromMatrix(new this.PIXI.Matrix(m0 * sx, m1 * sx, m2 * sy, m3 * sy, m0 * a + m2 * b + m4, m1 * a + m3 * b + m5));
      tw.alpha = sp.alpha;
      tw.blendMode = 'add';
      this.glow.addChild(tw);
    }
    this.cur = null;
  }

  beginFrame() {
    this.root.removeChildren();
    this.glow?.removeChildren();
    this.gsi = 0;
    // ชิ้นที่ใช้ซ้ำ (pool) อยู่ในกล่อง clip: ถอดออกก่อนลบกล่อง
    for (const c of this.frameClips) {
      (c.children[1] as Container | undefined)?.removeChildren();
      c.destroy({ children: true });
    }
    this.frameClips = [];
    for (const fg of this.frameGrads) fg.destroy();
    this.frameGrads = [];
    this.gi = 0;
    this.si = 0;
    this.cur = null;
    this.target = this.root;
    this.targets = [];
    this.subs = [];
  }

  destroy() {
    this.beginFrame();
    for (const g of this.gPool) g.destroy();
    for (const s of this.sPool) s.destroy();
    // ร่างคู่ใช้ context ร่วมกับตัวจริง (ถูกลบไปแล้วด้านบน): ลบแค่ตัว Graphics
    for (const tw of this.glowTwins.values()) tw.destroy({ context: false });
    for (const s of this.gsPool) s.destroy();
    this.glowTwins.clear();
    this.gsPool = [];
    this.gPool = [];
    this.sPool = [];
  }
}

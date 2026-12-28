/**
 * เป้าของท่าปิดเกมทุกท่า (เจ้าของโปรเจกต์ขอ 2026-12-26): ไลฟ์คอร์ที่คนโดนเหลืออยู่จริง ลอยจากช่อง Life มารวมที่จุดกระทบ + ตัวเลข
 * สั่นแรงขึ้นเมื่อพลังใกล้มาถึง → พังตามท่า (END_STYLE · เวลาจริง ไม่คลานตามสโลว์ของ FINAL BLOW):
 * shatter = ร้าววูบเดียวแล้วแตกเป็นเสี่ยงทันทีที่ศรโดน (BREAK) เศษลอยแยกช้า ๆ ตลอดสโลว์ แล้วปลิวหายตอนซูเปอร์โนวา · cut = เรียงแถวตามแนวดาบ ถูกฟันขาดสองซีกทีละเม็ด ค้าง แล้วแหลกตอนระเบิด
 * pierce = ศรทะลุเป็นรู แสงทองรั่วออกจากรูตลอดสโลว์ → รูกินออกจนทั้งเม็ดสลายเป็นละอองดาวปลิวตามศร
 * devour = ไหม้ดำ ลอยวนรอบหลุมดำ แล้วถูกยืดกลืนลงไปทีละเม็ด เหลือธุลี
 * อยู่ใต้การ์ด/แสงของฉาก (z 41 ต่อจากพื้นของฉาก) · ฉากใหม่ได้เป้านี้เองจาก FinisherCharge
 */
import { useLayoutEffect, useRef } from 'react';
import { IMG } from '../assets';
import { MAGNA_HOLD, PIERCE_MS, type FinisherId, SAGITTO_HIT, SAGITTO_MS } from '../finishers';
import { lightFx } from '../gfx';
import { clamp, ease, glowSprite, lin, mix, outBack, outCubic, rnd, seg, streakSprite, TAU, type FinisherHit, type Pt } from './finisherKit';

const END_STYLE: Record<FinisherId, 'shatter' | 'pierce' | 'cut' | 'devour'> = { sagitto: 'shatter', sagittoPierce: 'pierce', magna: 'cut', magnaStar: 'devour' };

interface Props {
  id: FinisherId;
  x: number;
  y: number;
  /** ช่อง Life บนกระดาน (คอร์ลอยออกมาจากตรงนี้) */
  from: { x: number; y: number };
  /** ความสูงจอ */
  screen: number;
  count: number;
  /** มีโซลคอร์อยู่ในไลฟ์ (Seal) */
  soul: boolean;
  hit: { current: FinisherHit | null };
}

const PIECES = 7;
/** shatter: ร้าวก่อนแตกกี่ ms (เวลาจริงหลังโดน) */
const BREAK = 60;

export function LifeTarget({ id, x, y, from, screen, count, soul, hit }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const label = useRef<HTMLDivElement>(null);
  // คอร์เยอะ = เม็ดเล็กลง วงกว้างขึ้น
  const size = screen * (count === 1 ? 0.1 : count <= 5 ? 0.074 : 0.056);
  const style = END_STYLE[id];
  /** ท่าธนู: ไลฟ์อยู่ไกลแล้วพุ่งเข้ามาตามกล้อง · พังทันทีที่โดน */
  const bowShot = style === 'shatter' || style === 'pierce';
  /** ท่าฟัน: เรียงเป็นแถวตามแนวดาบ */
  const gap = size * 1.1;
  const row = style === 'cut' ? ((count - 1) / 2) * gap : 0;
  const R = style === 'cut' ? 0 : count === 1 ? 0 : Math.max(size * 0.62, (count * size * 1.1) / TAU);
  const box = Math.round((R + row + size * 3.8) * 2);
  /** ป้ายตัวเลขอยู่ด้านกลางสนาม */
  const side = y < screen / 2 ? 1 : -1;

  useLayoutEffect(() => {
    const cv = ref.current!;
    const low = lightFx();
    const q = low ? 0.75 : Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = cv.height = Math.round(box * q);
    const c = cv.getContext('2d')!;
    const glow = glowSprite('90,170,255');
    const violet = glowSprite('190,90,255');
    const white = glowSprite('225,240,255');
    const goldGlow = glowSprite('255,176,50');
    const ray = style === 'pierce' ? streakSprite('255,190,70') : null;
    const load = (src: string) => Object.assign(new Image(), { src });
    const blue = load(IMG.core);
    const red = soul ? load(IMG.soulCore) : blue;
    /** เม็ดไหม้ดำ (devour) */
    const charred = new Map<HTMLImageElement, HTMLCanvasElement>();
    const char = (img: HTMLImageElement) => {
      let k = charred.get(img);
      if (!k) {
        k = document.createElement('canvas');
        k.width = k.height = 96;
        const g = k.getContext('2d')!;
        g.drawImage(img, 0, 0, 96, 96);
        g.globalCompositeOperation = 'source-atop';
        g.fillStyle = 'rgba(38,8,66,0.72)';
        g.fillRect(0, 0, 96, 96);
        charred.set(img, k);
      }
      return k;
    };
    // ฉากบอกจุดจริงได้ (ท่าดาบ: คอร์อยู่บนแนวฟัน)
    const [X, Y] = hit.current?.at ?? [x, y];
    cv.style.left = `${X - box / 2}px`;
    cv.style.top = `${Y - box / 2}px`;
    label.current!.style.left = `${X}px`;
    label.current!.style.top = `${Y + side * (R + size * 0.5 + screen * 0.034)}px`;
    const o: Pt = [from.x - X, from.y - Y];
    /** ศรทะลวงดารา: ไลฟ์โผล่หลังการ์ดเป้าแรกแตกแล้วเท่านั้น ไม่แย่งสายตากับการ์ด (เจ้าของโปรเจกต์กำหนด 2026-12-28) */
    const late = style === 'pierce' ? PIERCE_MS.burst - 120 : 0;
    let hr = -1;
    /** เวลาจริงตั้งแต่ระเบิด (cut) */
    let burst = -1;
    let last = 0;
    let raf = 0;
    const pos = (i: number, t: number): Pt => {
      // เม็ดแรก = ฝั่งที่ดาบเข้าก่อน
      if (style === 'cut') return [Math.cos(hit.current!.dir) * (row - i * gap), Math.sin(hit.current!.dir) * (row - i * gap)];
      const a = (i / count) * TAU - Math.PI / 2 + t / 2600;
      return [Math.cos(a) * R, Math.sin(a) * R];
    };
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const h = hit.current;
      if (!h) return;
      const start = Number(h.anim.effect?.getTiming().delay ?? 0);
      const t = Number(h.anim.currentTime ?? 0) - start;
      const H = h.time - start;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = 1;
      c.clearRect(0, 0, cv.width, cv.height);
      if (style !== 'devour' && t - H >= (bowShot ? SAGITTO_HIT.nova : MAGNA_HOLD)) {
        const now = performance.now();
        burst = burst < 0 ? 0 : burst + Math.min(30, now - last);
      }
      if (t <= 0 || hr > (style === 'devour' ? 3400 : 1e6) || burst > (style === 'cut' ? 900 : 1700)) {
        label.current!.style.opacity = '0';
        return;
      }
      if (t >= H) {
        const now = performance.now();
        hr = hr < 0 ? 0 : hr + Math.min(30, now - last);
        last = now;
      }
      // หลังโดน: ขึ้นมาอยู่หน้าระเบิดและม่านของ FINAL BLOW ไม่งั้นมองไม่เห็นว่าไลฟ์พังแบบไหน (ท่าฟันอยู่ใต้แนวฟันเหมือนเดิม)
      if (hr >= 0 && style !== 'cut') cv.style.zIndex = bowShot ? '62' : '60';
      c.setTransform(q, 0, 0, q, cv.width / 2, cv.height / 2);
      /** ภัยใกล้ถึง: สั่นถี่ */
      const fear = seg(t, H - (late ? 480 : 900), H - 60);
      label.current!.style.opacity = String(seg(t, late + 620, late + 860) * (hr >= 0 ? 0 : 1));
      label.current!.style.transform = `translate(-50%,-50%) translate(${(Math.sin(t / 11) * fear * 2.5).toFixed(1)}px,${(Math.cos(t / 9) * fear * 2.5).toFixed(1)}px) scale(${mix(0.6, 1, outBack(lin(t, late + 620, late + 860))).toFixed(3)})`;
      // ศรปิดดาราจักร: ไลฟ์อยู่ไกล (เล็ก) ระหว่างง้าง → พุ่งเข้ามาตามกล้องที่วิ่งตามศร
      if (bowShot) cv.style.transform = label.current!.style.scale = '';
      if (bowShot && hr < 0) {
        const near = style === 'pierce' ? 0.52 + 0.48 * lin(t, PIERCE_MS.relaunch, PIERCE_MS.hit) ** 2.2 : mix(0.46, 1, lin(t, SAGITTO_MS.release, SAGITTO_MS.hit) ** 2.6);
        cv.style.transform = `scale(${near.toFixed(3)})`;
        label.current!.style.scale = near.toFixed(3);
        label.current!.style.top = `${Y + side * near * (R + size * 0.5 + screen * 0.034)}px`;
      }
      const beat = 0.5 + 0.5 * Math.sin(t / mix(210, 60, fear));
      for (let i = 0; i < count; i++) {
        const img = i === 0 ? red : blue;
        const ready = img.complete && img.naturalWidth > 0;
        const k = lin(t, late + 220 + i * 60, late + 760 + i * 60);
        if (k <= 0) continue;
        const [px, py] = pos(i, t);
        if (hr < 0) {
          const e = ease(k);
          // ลอยโค้งจากช่อง Life · นอกกรอบ canvas มองไม่เห็น = โผล่เข้ามาจากทิศของช่อง Life พอดี
          const cx = mix(o[0], px, e) + Math.sin(t / (13 + i)) * fear * size * 0.05;
          const cy = mix(o[1], py, e) - Math.sin(e * Math.PI) * size * 0.6 + Math.cos(t / (11 + i)) * fear * size * 0.05;
          const s = size * mix(0.45, 1, e) * (1 + 0.04 * beat);
          c.globalCompositeOperation = 'lighter';
          c.globalAlpha = clamp((0.55 + 0.35 * beat) * k);
          c.drawImage(glow, cx - s * 1.25, cy - s * 1.25, s * 2.5, s * 2.5);
          c.globalCompositeOperation = 'source-over';
          c.globalAlpha = Math.min(1, k * 3);
          if (ready) c.drawImage(img, cx - s / 2, cy - s / 2, s, s);
          continue;
        }
        if (style === 'devour') {
          if (!ready) continue;
          const orbit = R + size * 1.9;
          const a0 = (R ? Math.atan2(py, px) : -h.dir) + hr / 900;
          const go = 1000 + (i * 1300) / Math.max(3, count);
          const e = lin(hr, go, go + 950);
          if (e >= 1) continue;
          const a = a0 + 5.5 * e * e;
          const d = mix(R, orbit, outCubic(hr / 420)) * (1 - e ** 2.2);
          const jit = (1 - lin(hr, 0, 700)) * size * 0.1;
          const qx = Math.cos(a) * d + Math.sin(hr / 9 + i) * jit;
          const qy = Math.sin(a) * d + Math.cos(hr / 7 + i) * jit;
          // หันตามทางที่ถูกดูด: ยืดเป็นเส้น
          const face = a + Math.PI / 2 + 1.1 * e;
          const s = size * (1 - 0.45 * e);
          // ขอบเรืองม่วง → ทอง: อ่านออกว่าเป็นคอร์แม้พื้นหลังมืด
          c.globalCompositeOperation = 'lighter';
          c.globalAlpha = lin(hr, 200, 700) * 0.95;
          c.drawImage(violet, qx - s * 1.35, qy - s * 1.35, s * 2.7, s * 2.7);
          c.globalCompositeOperation = 'source-over';
          c.save();
          c.translate(qx, qy);
          c.rotate(face);
          c.scale(1 + 2.4 * e * e, 1 - 0.62 * e);
          c.rotate(-face);
          const gone = 1 - lin(e, 0.8, 1);
          c.globalAlpha = gone;
          c.drawImage(img, -s / 2, -s / 2, s, s);
          c.globalAlpha = lin(hr, 60, 760) * gone;
          c.drawImage(char(img), -s / 2, -s / 2, s, s);
          c.restore();
          // ธุลีหลุดเป็นหางตามหลัง
          for (let j = 0; j < (low ? 8 : 22); j++) {
            const back = rnd(i * 40 + j, 7);
            const f = clamp((hr - 200) / 500) * (1 - back);
            const b = a - back * (0.5 + 1.1 * e);
            const r1 = d + (rnd(i * 40 + j, 8) - 0.5) * size * 0.7;
            c.globalAlpha = f * 0.9;
            c.fillStyle = j % 3 ? '#8f6bd0' : '#ffd58a';
            const w = size * (0.03 + 0.05 * rnd(j, 9));
            c.fillRect(Math.cos(b) * r1 - w / 2, Math.sin(b) * r1 - w / 2, w, w);
          }
          continue;
        }
        if (style === 'cut' && burst < 0) {
          if (!ready) continue;
          // ดาบผ่านทีละเม็ด: สองซีกเลื่อนสวนกันตามแนวฟัน รอยตัดเรืองทอง
          const g = hr - 20 - i * 45;
          const cut = outCubic(g / 220);
          const drift = clamp(g / 3600);
          const s = size;
          for (const sgn of [-1, 1]) {
            c.save();
            c.translate(px, py);
            c.rotate(h.dir);
            c.translate(sgn * s * (0.1 * cut + 0.1 * drift), sgn * s * (0.14 * cut + 0.18 * drift));
            c.rotate(sgn * (0.05 * cut + 0.1 * drift));
            c.beginPath();
            c.rect(-s, sgn < 0 ? -s : 0, s * 2, s);
            c.clip();
            c.rotate(-h.dir);
            c.globalCompositeOperation = 'source-over';
            c.globalAlpha = 1;
            c.drawImage(img, -s / 2, -s / 2, s, s);
            c.restore();
            if (g > 0) {
              c.save();
              c.translate(px, py);
              c.rotate(h.dir);
              c.translate(sgn * s * (0.1 * cut + 0.1 * drift), sgn * s * (0.14 * cut + 0.18 * drift));
              c.rotate(sgn * (0.05 * cut + 0.1 * drift));
              c.globalCompositeOperation = 'lighter';
              c.globalAlpha = 0.65 + 0.35 * Math.exp(-g / 200);
              c.fillStyle = '#ffca6b';
              c.beginPath();
              c.ellipse(0, 0, s * 0.47, s * 0.028, 0, 0, TAU);
              c.fill();
              c.restore();
            }
          }
          if (g > 0) {
            c.globalCompositeOperation = 'lighter';
            c.globalAlpha = Math.exp(-g / 120);
            const f = s * 2.6;
            c.drawImage(white, px - f / 2, py - f / 2, f, f);
          }
          continue;
        }
        if (style === 'pierce') {
          if (!ready) continue;
          const g = hr - i * 40;
          const b = Math.max(0, burst);
          const eat = ease(b / 620);
          /** รัศมีรู: ผุดทันที คุกว้างช้า ๆ ตลอดสโลว์ → กินออกทั้งเม็ด */
          const hole = size * (0.19 * outBack(lin(g, 0, 110), 2.4) + 0.035 * lin(g, 0, 3200) + 0.42 * eat);
          const shove = size * (0.16 * outCubic(g / 90) - 0.07 * outCubic((g - 90) / 500));
          const jit = size * 0.05 * Math.exp(-g / 220) + size * 0.012;
          const qx = px + Math.cos(h.dir) * shove + Math.sin(hr / 8) * jit;
          const qy = py + Math.sin(h.dir) * shove + Math.cos(hr / 7) * jit;
          /** ขอบรูหยัก */
          const rim = (m: number) => {
            c.beginPath();
            for (let j = 0; j <= 18; j++) {
              const a = (j / 18) * TAU;
              const r1 = hole * m * (0.84 + 0.32 * rnd(j % 18, 21 + i));
              const x1 = Math.cos(a) * r1 * 1.16;
              const y1 = Math.sin(a) * r1;
              if (j) c.lineTo(x1, y1);
              else c.moveTo(x1, y1);
            }
          };
          if (eat < 1) {
            c.globalCompositeOperation = 'source-over';
            c.globalAlpha = 1;
            c.drawImage(img, qx - size / 2, qy - size / 2, size, size);
            c.save();
            c.translate(qx, qy);
            c.rotate(h.dir);
            // เจาะทะลุ: เห็นข้างหลังจริง
            c.globalCompositeOperation = 'destination-out';
            rim(1);
            c.fill();
            c.globalCompositeOperation = 'lighter';
            const heat = 0.75 + 0.25 * Math.sin(hr / 55);
            for (const [w, col, al] of [[0.17, '#ff8a1c', 0.35], [0.085, '#ffb63c', 0.7], [0.032, '#fff4cf', 1]] as const) {
              c.globalAlpha = al * heat * (1 - eat);
              c.strokeStyle = col;
              c.lineWidth = size * w;
              rim(1);
              c.stroke();
            }
            // รอยร้าวสั้นจากขอบรู
            for (let j = 0; j < 7; j++) {
              const a = (j / 7) * TAU + rnd(j, 22 + i) * 0.7;
              const e = mix(hole, size * 0.46, outCubic(g / 420) * (0.55 + 0.45 * rnd(j, 23)));
              c.globalAlpha = 0.9 * (1 - eat);
              c.strokeStyle = '#ffd98a';
              c.lineWidth = size * 0.022;
              c.beginPath();
              c.moveTo(Math.cos(a) * hole, Math.sin(a) * hole);
              c.lineTo(Math.cos(a + 0.13) * mix(hole, e, 0.55), Math.sin(a + 0.13) * mix(hole, e, 0.55));
              c.lineTo(Math.cos(a) * e, Math.sin(a) * e);
              c.stroke();
            }
            c.restore();
          }
          c.globalCompositeOperation = 'lighter';
          // แสงรั่ว: ลำใหญ่ทะลุหน้า-หลังตามทางศร + ลำเล็กรอบรูหมุนช้า ๆ
          const leak = outCubic(g / 260) * (1 - ease(b / 480));
          for (let j = 0; j < (low ? 7 : 13); j++) {
            const main = j < 2;
            const a = main ? h.dir + j * Math.PI : (j / 11) * TAU + hr / 2600 + rnd(j, 24);
            const len = size * (main ? 1.75 : 0.75 + 0.75 * rnd(j, 25)) * leak * (0.86 + 0.14 * Math.sin(hr / (70 + j * 9) + j));
            const th = size * (main ? 0.5 : 0.17 + 0.12 * rnd(j, 26));
            c.save();
            c.translate(qx, qy);
            c.rotate(a);
            c.scale(-1, 1);
            c.globalAlpha = clamp(leak * (main ? 0.95 : 0.7));
            if (ray && len > 1) c.drawImage(ray, -len, -th / 2, len, th);
            c.restore();
          }
          const gl = size * (0.75 + 0.25 * Math.sin(hr / 90)) * (1 + 0.7 * eat);
          c.globalAlpha = 0.8 * leak;
          c.drawImage(goldGlow, qx - gl / 2, qy - gl / 2, gl, gl);
          const pop = Math.exp(-Math.max(0, g) / 80) + (burst >= 0 ? Math.exp(-b / 140) : 0);
          const f = size * 2.6;
          c.globalAlpha = Math.min(1, pop);
          c.drawImage(white, qx - f / 2, qy - f / 2, f, f);
          // ละอองดาว: หลุดเมื่อรูกินมาถึง แล้วปลิวไปตามทางศร · ระหว่างสโลว์หลุดทีละนิดจากขอบรู
          for (let j = 0; j < (low ? 34 : 130); j++) {
            const id = i * 211 + j;
            const a = rnd(id, 31) * TAU;
            const rho = Math.sqrt(rnd(id, 32)) * 0.48;
            const drip = j % 5 === 0 && burst < 0;
            const age = drip ? (hr + rnd(id, 33) * 900) % 900 : burst < 0 ? -1 : b - 620 * ease(rho / 0.5) * 0.75;
            if (age <= 0) continue;
            const life = drip ? 900 : 520 + 420 * rnd(id, 34);
            const q = age / life;
            if (q >= 1) continue;
            const r1 = drip ? hole : rho * size;
            const go = size * (drip ? 0.7 : 0.7 + 1.9 * rnd(id, 35)) * outCubic(q);
            const sw = Math.sin(q * 5 + id) * size * 0.16;
            const x1 = qx + Math.cos(a) * (r1 + go * 0.45) + Math.cos(h.dir) * go * 0.8 - Math.sin(h.dir) * sw;
            const y1 = qy + Math.sin(a) * (r1 + go * 0.45) + Math.sin(h.dir) * go * 0.8 + Math.cos(h.dir) * sw;
            const w = size * (0.1 + 0.16 * rnd(id, 36)) * (1 - 0.6 * q);
            c.globalAlpha = clamp((1 - q) * 1.3) * (0.6 + 0.4 * Math.sin(age / 40 + j));
            c.drawImage(j % 4 ? goldGlow : glow, x1 - w / 2, y1 - w / 2, w, w);
          }
          continue;
        }
        if (style === 'shatter') {
          if (!ready) continue;
          const g = hr - i * 40;
          const crack = outCubic(g / BREAK);
          /** แตกแล้วกี่ ms · ช่วงสโลว์ = ดีดออกแล้วลอยช้า ๆ */
          const b = g - BREAK;
          const float = 0.5 * outCubic(b / 260) + 0.5 * lin(b, 0, 4200);
          /** ปล่อยสโลว์: เศษทั้งหมดปลิวไปตามแรงศร */
          const v = burst < 0 ? 0 : lin(burst, 0, 1100);
          const fly = outCubic(v);
          const shove = size * 0.14 * outCubic(g / 120);
          const jit = b < 0 ? size * 0.05 : 0;
          const qx = px + Math.cos(h.dir) * shove + Math.sin(hr / 8 + i * 2) * jit;
          const qy = py + Math.sin(h.dir) * shove + Math.cos(hr / 7 + i) * jit;
          // แกนกลางระเบิดเป็นแสงทอง แล้วคุค้างตลอดสโลว์
          c.globalCompositeOperation = 'lighter';
          const gl = size * mix(1.5, 2.6, outCubic(b / 300));
          c.globalAlpha = clamp(crack * (0.75 - 0.35 * lin(b, 0, 2500))) * (1 - v);
          c.drawImage(goldGlow, qx - gl / 2, qy - gl / 2, gl, gl);
          const pop = Math.max(Math.exp(-Math.max(0, g) / 70) * 0.8, b > 0 ? Math.exp(-b / 150) : 0);
          c.globalAlpha = pop;
          const f = size * (1.6 + 2 * outCubic(b / 260));
          c.drawImage(white, qx - f / 2, qy - f / 2, f, f);
          const away = Math.atan2(py, px || 0.01);
          for (let j = 0; j < PIECES * 2; j++) {
            const id = i * 31 + j;
            const n = j % PIECES;
            const outer = j >= PIECES;
            const a0 = ((n - 0.5 + (rnd(i * 31 + n, 1) - 0.5) * 0.5) / PIECES) * TAU;
            const a1 = ((n + 0.5 + (rnd(i * 31 + n + 1, 1) - 0.5) * 0.5) / PIECES) * TAU;
            const am = (a0 + a1) / 2;
            const r0 = outer ? 0.24 : 0;
            const r1 = outer ? 0.75 : 0.24;
            /** จุดหมุนของชิ้น */
            const mid = size * (outer ? 0.36 : 0.14);
            const go = size * ((outer ? 0.75 : 0.35) + 0.75 * rnd(id, 2)) * float + size * 0.03 * crack + size * (0.8 + 1.5 * rnd(id, 4)) * fly;
            const cx = qx + Math.cos(am) * (mid + go) + Math.cos(h.dir) * size * (0.35 * float + 1.1 * fly) + (R ? Math.cos(away) * go * 0.3 : 0);
            const cy = qy + Math.sin(am) * (mid + go) + Math.sin(h.dir) * size * (0.35 * float + 1.1 * fly) + (R ? Math.sin(away) * go * 0.3 : 0);
            c.save();
            c.translate(cx, cy);
            c.rotate((rnd(id, 3) - 0.5) * (1.5 * float + 7 * fly));
            c.translate(-Math.cos(am) * mid, -Math.sin(am) * mid);
            c.beginPath();
            c.moveTo(Math.cos(a0) * size * r0, Math.sin(a0) * size * r0);
            c.lineTo(Math.cos(a0) * size * r1, Math.sin(a0) * size * r1);
            c.lineTo(Math.cos(a1) * size * r1, Math.sin(a1) * size * r1);
            c.lineTo(Math.cos(a1) * size * r0, Math.sin(a1) * size * r0);
            c.closePath();
            c.clip();
            c.globalCompositeOperation = 'source-over';
            c.globalAlpha = 1 - v ** 2;
            c.drawImage(img, -size / 2, -size / 2, size, size);
            // รอยแตกร้อนเป็นทอง ค่อย ๆ เย็นลง
            c.globalCompositeOperation = 'lighter';
            c.globalAlpha = crack * (1 - 0.6 * lin(b, 0, 3200)) * (1 - v);
            c.strokeStyle = '#ffc04a';
            c.lineWidth = size * 0.045;
            for (const q of [a0, a1]) {
              c.beginPath();
              c.moveTo(Math.cos(q) * size * r0, Math.sin(q) * size * r0);
              c.lineTo(Math.cos(q) * size * 0.46, Math.sin(q) * size * 0.46);
              c.stroke();
            }
            c.restore();
          }
          // ผงผลึกละเอียด
          if (b > 0)
            for (let j = 0; j < (low ? 8 : 20); j++) {
              const id = i * 53 + j;
              const a = rnd(id, 11) * TAU;
              const d = size * (0.3 + 1.7 * rnd(id, 12)) * float + size * 2 * rnd(id, 13) * fly;
              const w = size * (0.02 + 0.035 * rnd(id, 14));
              c.globalAlpha = (0.5 + 0.5 * Math.sin(hr / 160 + j * 2)) * (1 - v);
              c.fillStyle = j % 3 ? '#8fd4ff' : '#ffe3a0';
              c.fillRect(qx + Math.cos(a) * d + Math.cos(h.dir) * size * 0.4 * float - w / 2, qy + Math.sin(a) * d + Math.sin(h.dir) * size * 0.4 * float - w / 2, w, w);
            }
          continue;
        }
        const clock = burst;
        // แตกเป็นเสี่ยง: ชิ้นส่วนของภาพคอร์จริงกระเด็นออกจากจุดกระทบ
        const v = lin(clock, 0, 760);
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = (1 - lin(clock, 0, 260)) ** 2;
        const f = size * (1.4 + 2.6 * outCubic(clock / 260));
        c.drawImage(white, px - f / 2, py - f / 2, f, f);
        c.globalCompositeOperation = 'source-over';
        if (!ready) continue;
        const away = Math.atan2(py, px || 0.01);
        for (let j = 0; j < PIECES; j++) {
          const id = i * 31 + j;
          const a0 = ((j - 0.5 + (rnd(id, 1) - 0.5) * 0.5) / PIECES) * TAU;
          const a1 = ((j + 0.5 + (rnd(id + 1, 1) - 0.5) * 0.5) / PIECES) * TAU;
          const am = (a0 + a1) / 2;
          const far = size * (0.9 + 1.9 * rnd(id, 2)) * (0.75 * outCubic(clock / 260) + 0.25 * v);
          c.save();
          c.globalAlpha = 1 - v ** 2;
          c.translate(px + Math.cos(am) * far + (R ? Math.cos(away) * far * 0.5 : 0), py + Math.sin(am) * far + (R ? Math.sin(away) * far * 0.5 : 0));
          c.rotate((rnd(id, 3) - 0.5) * 9 * v ** 0.6);
          const s = size * (1 - 0.35 * v);
          c.beginPath();
          c.moveTo(0, 0);
          c.lineTo(Math.cos(a0) * s, Math.sin(a0) * s);
          c.lineTo(Math.cos(a1) * s, Math.sin(a1) * s);
          c.clip();
          c.drawImage(img, -s / 2, -s / 2, s, s);
          c.restore();
        }
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <canvas ref={ref} className="pointer-events-none fixed z-[41]" style={{ left: x - box / 2, top: y - box / 2, width: box, height: box }} />
      <div
        ref={label}
        className="pointer-events-none fixed z-[41] flex items-baseline gap-2 font-black text-white italic"
        style={{ opacity: 0, left: x, top: y + side * (R + size * 0.5 + screen * 0.034), textShadow: '0 0 12px rgba(56,130,246,0.95), 0 2px 3px #000' }}
      >
        <span style={{ fontSize: screen * 0.018, letterSpacing: '0.18em' }}>LIFE</span>
        <span style={{ fontSize: screen * 0.046, lineHeight: 1 }}>{count}</span>
      </div>
    </>
  );
}

/**
 * วงล้อ 12 ราศี + วงแหวนดาราจักรของศรปิดดาราจักร (SagittoFinisher) · วาดเองทั้งหมด (ไม่ใช้ตัวอักษร ♐: บางเครื่องเป็นอีโมจิ/กล่องว่าง)
 * วาดเก็บเป็นภาพครั้งเดียว ฉากแค่หมุน/ย่อขยาย · แสงเรือง = เส้นซ้อนกว้างจาง (ห้าม shadowBlur)
 */
import { glowSprite, rnd, sprite, TAU } from './finisherKit';

/** ลำดับราศี: เมษ … มีน (กรอบ 24×24) */
const GLYPHS = [
  'M12 21V9M12 9C12 4 9 3 7 3 4.5 3 3.5 5 4 7.5M12 9C12 4 15 3 17 3 19.5 3 20.5 5 20 7.5',
  'M6.5 15A5.5 5.5 0 1 0 17.5 15A5.5 5.5 0 1 0 6.5 15M5 3C6 8 9 9.5 12 9.5S18 8 19 3',
  'M5 3.5C9 6 15 6 19 3.5M5 20.5C9 18 15 18 19 20.5M9 5V19M15 5V19',
  'M4.9 9.5A2.6 2.6 0 1 0 10.1 9.5A2.6 2.6 0 1 0 4.9 9.5M13.9 14.5A2.6 2.6 0 1 0 19.1 14.5A2.6 2.6 0 1 0 13.9 14.5M5 8C8 4 16 4 20 7.5M19 16C16 20 8 20 4 16.5',
  'M4.2 14A2.8 2.8 0 1 0 9.8 14A2.8 2.8 0 1 0 4.2 14M9.2 12.5C7 8 8 3.5 12.5 3.5S18 8 16 12C14.5 15.5 14.5 20 17 20.5C19 20.8 20 19.5 20 18.5',
  'M4 5C6 5 6 7 6 8V18M6 8C7 4.5 10 4.5 10 8V18M10 8C11 4.5 14 4.5 14 8V17C14 19.5 16 21 18.5 21M14 10C16 7 20 8 19.5 11.5C19 15 15 18 12 20.5',
  'M4 20H20M4 16H9.5C7 14 6.5 12 6.5 11A5.5 5.5 0 0 1 17.5 11C17.5 12 17 14 14.5 16H20',
  'M3.5 5C5.5 5 5.5 7 5.5 8V18M5.5 8C6.5 4.5 9.5 4.5 9.5 8V18M9.5 8C10.5 4.5 13.5 4.5 13.5 8V17C13.5 19.5 15 20 17 20H20.5M18 17.5L20.5 20L18 22.5',
  'M4.5 19.5L19.5 4.5M11 4.5H19.5V13M6.5 11L13 17.5',
  'M4 5C6.5 5 7 8 7 11V17M7 10C8 5.5 12.5 5 12.5 10V16C12.5 19 11 21 8.5 21.5M12.5 16C13 12.5 19.5 12 19.5 16S13.5 20 12.5 16',
  'M3.5 10L7 7L10 10L13.5 7L16.5 10L20.5 7M3.5 17L7 14L10 17L13.5 14L16.5 17L20.5 14',
  'M6 3.5C10 8 10 16 6 20.5M18 3.5C14 8 14 16 18 20.5M4.5 12H19.5',
];
/** ราศีธนู */
export const ARCHER = 8;
/** แถบราศีอยู่ที่กี่ส่วนของรัศมีวงล้อ */
export const BAND = 0.84;

type Stroke = readonly [width: number, color: string, alpha: number];
const strokeAll = (g: CanvasRenderingContext2D, w: number, layers: readonly Stroke[], path: () => void) => {
  for (const [m, col, a] of layers) {
    g.globalAlpha = a;
    g.strokeStyle = col;
    g.lineWidth = w * m;
    path();
  }
};
const GOLD: readonly Stroke[] = [[6, '#ff8a1c', 0.1], [2.8, '#ffb53c', 0.26], [1, '#ffeebb', 0.95]];
const HOT: readonly Stroke[] = [[7, '#ff7a14', 0.16], [4, '#ff9e28', 0.3], [2.1, '#ffd66e', 0.8], [1, '#fffdf0', 1]];

/** แผ่นราศีหนึ่งช่อง: lit = ติดสว่าง */
export const signSprite = (i: number, size: number, lit: boolean) =>
  sprite(size, size, (g) => {
    if (lit) {
      g.globalAlpha = 0.85;
      g.drawImage(glowSprite('255,140,30'), 0, 0, size, size);
    }
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const k = (size * 0.5) / 24;
    g.translate(size / 2 - 12 * k, size / 2 - 12 * k);
    g.scale(k, k);
    const p = new Path2D(GLYPHS[i]);
    strokeAll(g, lit ? 1.7 : 1.3, lit ? HOT : [[3, '#c07a26', 0.12], [1, '#b98a44', 0.6]], () => g.stroke(p));
  });

/** งานวาดภาพที่แบ่งทำทีละส่วน (เฟรมละส่วน ฉากไม่สะดุดตอนเริ่ม) */
export type Paint = Generator<void, void, void>;
const blank = (size: number) => sprite(size, size, () => {});

/** วงนอก: ขอบสองชั้น ขีดองศา ช่องราศี แถบละอองดาว */
export const outerSprite = (size: number, low: boolean): [HTMLCanvasElement, Paint] => {
  const cv = blank(size);
  return [cv, paintOuter(cv.getContext('2d')!, size, low)];
};
function* paintOuter(g: CanvasRenderingContext2D, size: number, low: boolean): Paint {
    const R = size / 2 - 6;
    const u = size / 900;
    g.translate(size / 2, size / 2);
    const circle = (r: number, w: number) =>
      strokeAll(g, w * u, GOLD, () => {
        g.beginPath();
        g.arc(0, 0, r, 0, TAU);
        g.stroke();
      });
    // ละอองดาราจักรในแถบราศี
    const dust = glowSprite('255,190,90');
    for (let i = 0; i < (low ? 160 : 520); i++) {
      const a = rnd(i, 1) * TAU;
      const r = R * (BAND + (rnd(i, 2) + rnd(i, 3) - 1) * 0.17);
      const s = (3 + 11 * rnd(i, 4) ** 3) * u;
      g.globalAlpha = 0.15 + 0.5 * rnd(i, 5);
      g.drawImage(dust, Math.cos(a) * r - s, Math.sin(a) * r - s, s * 2, s * 2);
      if (i % 130 === 129) yield;
    }
    circle(R * 0.985, 2.6);
    circle(R * 0.955, 1.1);
    circle(R * 0.715, 1.8);
    const ray = (a: number, r0: number, r1: number, w: number) =>
      strokeAll(g, w * u, GOLD, () => {
        g.beginPath();
        g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
        g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
        g.stroke();
      });
    for (let i = 0; i < 12; i++) ray(((i + 0.5) / 12) * TAU, R * 0.715, R * 0.955, 1.6);
    yield;
    for (let i = 0; i < 120; i++) {
      ray((i / 120) * TAU, R * (i % 5 ? 0.968 : 0.955), R * 0.985, 0.9);
      if (i === 59) yield;
    }
}

/** วงใน (หมุนสวน): ดาวสิบสองแฉกจากเส้นโยงราศี + วงเข็มทิศ */
export const innerSprite = (size: number) =>
  sprite(size, size, (g) => {
    const R = (size / 2 - 6) * 0.69;
    const u = size / 900;
    g.translate(size / 2, size / 2);
    g.lineJoin = 'round';
    const at = (i: number, r: number): [number, number] => [Math.cos((i / 12) * TAU) * r, Math.sin((i / 12) * TAU) * r];
    strokeAll(g, 1.1 * u, GOLD, () => {
      g.beginPath();
      for (let i = 0; i <= 12; i++) {
        const [x, y] = at((i * 5) % 12, R);
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.stroke();
    });
    strokeAll(g, 1.4 * u, GOLD, () => {
      g.beginPath();
      g.arc(0, 0, R, 0, TAU);
      g.stroke();
      g.beginPath();
      g.arc(0, 0, R * 0.5, 0, TAU);
      g.stroke();
    });
    const dot = glowSprite('255,214,120');
    g.globalAlpha = 1;
    for (let i = 0; i < 12; i++) {
      const [x, y] = at(i, R);
      g.drawImage(dot, x - 12 * u, y - 12 * u, 24 * u, 24 * u);
    }
  });

/** วงแหวนดาราจักร (ซูเปอร์โนวา): แขนกังหัน + ละอองดาว ขอบนอกอยู่ที่ GALAXY_AT ของครึ่งภาพ */
export const GALAXY_AT = 0.78;
const galaxies = new Map<boolean, HTMLCanvasElement>();
/** วาดครั้งเดียวต่อการเปิดแอป (จำไว้) · done = ภาพที่วาดครบแล้ว */
export function* galaxySprite(low: boolean, done: (img: HTMLCanvasElement) => void): Paint {
  let img = galaxies.get(low);
  if (!img) {
    const size = low ? 420 : 760;
    img = blank(size);
    const g = img.getContext('2d')!;
    const H = size / 2;
    g.translate(H, H);
    g.globalCompositeOperation = 'lighter';
    const cols = [glowSprite('255,130,30'), glowSprite('255,190,70'), glowSprite('255,236,190')];
    for (let i = 0; i < (low ? 900 : 3200); i++) {
      const k = rnd(i, 1) ** 0.42;
      const arm = i % 4;
      const a = (arm / 4) * TAU + k * 3.4 + (rnd(i, 2) + rnd(i, 3) - 1) * (0.75 - 0.3 * k);
      const r = H * GALAXY_AT * (0.22 + 0.78 * k) * (1 + (rnd(i, 4) - 0.5) * 0.12);
      const s = (rnd(i, 5) > 0.97 ? 11 : 2 + 7 * rnd(i, 6) ** 2) * (size / 760);
      g.globalAlpha = (0.12 + 0.6 * rnd(i, 7)) * (0.25 + 0.75 * k);
      g.drawImage(cols[i % 3]!, Math.cos(a) * r - s, Math.sin(a) * r - s, s * 2, s * 2);
      if (i % 100 === 99) yield;
    }
    galaxies.set(low, img);
  }
  done(img);
}

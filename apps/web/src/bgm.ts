/**
 * เพลงประกอบ (BGM)
 * - วางไฟล์ assets/sounds/music/<ชื่อ>.mp3|ogg|m4a|wav (หลายเพลงต่อช่วง: <ชื่อ>-1.mp3, <ชื่อ>-2.mp3 … สุ่มทีละเกม)
 *   duel  = ระหว่างดวลปกติ
 *   ace   = มีการ์ดระดับ X-Rare ขึ้นไปอยู่บนสนาม (เริ่มตรงจังหวะทุบของ Cut-in)
 *   pinch = Life ของคู่แข่งเหลือไม่เกิน 2 (เล่นเครื่องเดียว / ผู้ชม = ฝ่ายใดก็ได้) · เริ่มแล้วเล่นต่อจนกว่า Life คู่แข่งกลับมา 4 ขึ้นไป
 *   lobby = ทุกหน้าที่ไม่ใช่หน้าดวล (หน้าไตเติล / หน้าหลัก / จัดเด็ค / DUEL / SOLO ฯลฯ)
 * - ไม่มีไฟล์ของช่วงไหน = ใช้เพลงของช่วงก่อนหน้า (pinch → ace → duel) · ไม่มีไฟล์เลย = เงียบ
 * - เล่นวนซ้ำ เปลี่ยนเพลงแบบ crossfade · ความดังแยกจาก SFX
 */
import { audioContext, onUserGesture } from './sfx';

export type BgmTrack = 'duel' | 'ace' | 'pinch' | 'lobby';

const files = import.meta.glob('../../../assets/sounds/music/*.{mp3,ogg,m4a,wav}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const FILES: Partial<Record<BgmTrack, string[]>> = {};
for (const [path, url] of Object.entries(files)) {
  const name = path.split('/').pop()!.replace(/\.[^.]+$/, '').replace(/-\d+$/, '') as BgmTrack;
  (FILES[name] ??= []).push(url);
}
const FALLBACK: Record<BgmTrack, BgmTrack | null> = { pinch: 'ace', ace: 'duel', duel: null, lobby: null };

/** เพลงที่จะเล่นจริงของช่วงนี้ (เลือกสุ่มครั้งเดียวต่อเกม) */
const picked = new Map<BgmTrack, string>();
function urlFor(track: BgmTrack | null): string | null {
  for (let t = track; t; t = FALLBACK[t]) {
    const list = FILES[t];
    if (!list?.length) continue;
    if (!picked.has(t)) picked.set(t, list[Math.floor(Math.random() * list.length)]!);
    return picked.get(t)!;
  }
  return null;
}
/** เริ่มเกมใหม่: สุ่มเพลงใหม่ (เพลงหน้าเมนูไม่สุ่มใหม่: กลับจากเกมแล้วยังเป็นเพลงเดิม) */
export function reshuffleBgm() {
  for (const t of [...picked.keys()]) if (t !== 'lobby') picked.delete(t);
}

// ---------------------------------------------------------------- settings

const KEY = 'bs-bgm';
function load(): { on: boolean; volume: number } {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '');
    if (typeof v.on === 'boolean' && typeof v.volume === 'number') return v;
  } catch {
    /* ไม่มีค่าที่บันทึกไว้ */
  }
  return { on: true, volume: 0.45 };
}
const settings = load();
export const bgmSettings = () => ({ ...settings });
export const hasBgm = () => Object.keys(FILES).length > 0;
export function setBgmSettings(next: Partial<{ on: boolean; volume: number }>) {
  Object.assign(settings, next);
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* บันทึกไม่ได้ก็ไม่เป็นไร */
  }
  if (bus) bus.gain.value = settings.volume;
  apply();
}

// ---------------------------------------------------------------- player

const FADE = 1.2;
let bus: GainNode | null = null;
interface Voice {
  url: string;
  el: HTMLAudioElement;
  gain: GainNode;
  /** เคยเล่นในจังหวะที่ผู้ใช้กดแล้ว (iOS อนุญาตเป็นราย element) */
  unlocked: boolean;
  stop: ReturnType<typeof setTimeout> | null;
}
let current: Voice | null = null;
let want: string | null = null;
let hidden = false;
/** เครื่องเล่น 2 ตัวใช้สลับกันตลอด (crossfade) · iOS: สร้าง Audio ใหม่ทุกเพลง = ต้องขออนุญาตใหม่ทุกครั้ง เพลงที่เปลี่ยนกลางเกมจึงเงียบ */
const pool: Voice[] = [];

function voice(url: string): Voice | null {
  const c = audioContext();
  if (!c) return null;
  if (!bus) {
    bus = c.createGain();
    bus.gain.value = settings.volume;
    bus.connect(c.destination);
  }
  while (pool.length < 2) {
    const el = new Audio();
    el.loop = true;
    el.preload = 'auto';
    const gain = c.createGain();
    gain.gain.value = 0.0001;
    c.createMediaElementSource(el).connect(gain).connect(bus);
    pool.push({ url: '', el, gain, unlocked: false, stop: null });
  }
  // ตัวที่ว่าง (หรือกำลังเฟดออก = ตัดมาใช้เลย)
  const v = pool.find((x) => x !== current && !x.stop) ?? pool.find((x) => x !== current)!;
  if (v.stop) clearTimeout(v.stop);
  v.stop = null;
  v.el.pause();
  v.url = url;
  v.el.src = url;
  return v;
}

function fadeOut(v: Voice) {
  const c = audioContext();
  if (!c) return v.el.pause();
  const g = v.gain.gain;
  g.cancelScheduledValues(c.currentTime);
  g.setValueAtTime(Math.max(g.value, 0.0001), c.currentTime);
  g.exponentialRampToValueAtTime(0.0001, c.currentTime + FADE);
  if (v.stop) clearTimeout(v.stop);
  v.stop = setTimeout(() => {
    v.stop = null;
    v.el.pause();
  }, FADE * 1000 + 100);
}

function fadeIn(v: Voice) {
  const c = audioContext();
  if (!c) return;
  const g = v.gain.gain;
  g.cancelScheduledValues(c.currentTime);
  g.setValueAtTime(0.0001, c.currentTime);
  g.exponentialRampToValueAtTime(1, c.currentTime + FADE);
  // เบราว์เซอร์ยังไม่ให้เล่น (ยังไม่เคยแตะจอ) → onUserGesture ด้านล่างลองใหม่ทุกครั้งที่แตะจนกว่าจะเล่นได้
  v.el.play().catch(() => {});
}

/** ไฟล์เงียบสั้น ๆ: ใช้ขออนุญาตให้เครื่องเล่นตัวที่ยังว่าง */
const SILENT = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQIAAACAgA==';
onUserGesture(() => {
  if (current && want && current.el.paused && !hidden) {
    const v = current;
    v.el.play().then(() => (v.unlocked = true), () => {});
  }
  if (pool.every((v) => v.unlocked)) return;
  for (const v of pool) {
    if (v.unlocked || v === current || v.stop) continue;
    v.el.src = SILENT;
    v.el.play().then(
      () => {
        v.unlocked = true;
        // ระหว่างรอ อาจถูกหยิบไปเล่นเพลงจริงแล้ว
        if (v !== current) v.el.pause();
      },
      () => {},
    );
  }
});

/** ทำให้เพลงที่เล่นอยู่ตรงกับ want / ตั้งค่า / แท็บที่ซ่อน */
function apply() {
  const target = settings.on && !hidden ? want : null;
  if ((current?.url ?? null) === target) {
    if (current && current.el.paused && target) fadeIn(current);
    return;
  }
  if (current) fadeOut(current);
  current = target ? voice(target) : null;
  if (current) fadeIn(current);
}

let timer: ReturnType<typeof setTimeout> | null = null;
/** เปลี่ยนช่วงเพลง (null = หยุด) · delayMs = รอให้ตรงจังหวะแอนิเมชัน */
export function playBgm(track: BgmTrack | null, delayMs = 0) {
  if (timer) clearTimeout(timer);
  timer = null;
  const run = () => {
    timer = null;
    want = urlFor(track);
    apply();
  };
  if (delayMs > 0) timer = setTimeout(run, delayMs);
  else run();
}

// พับแอป / สลับแท็บ: หยุดเพลงไว้ แล้วเล่นต่อเมื่อกลับมา
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    hidden = document.hidden;
    if (hidden && current) {
      current.el.pause();
      return;
    }
    apply();
  });
}

import './freshStart';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
// ฟอนต์ฝังในแอป (ทุกเครื่องหน้าตาเหมือนกัน · ใช้ได้ตอนออฟไลน์)
// รุ่นที่มีแกนความกว้าง (wdth 62.5–100%): บีบตัวอักษรได้ด้วย font-stretch (หัวเอฟเฟกต์ Advent) · ค่าปกติ 100% = หน้าตาเดิม
import '@fontsource-variable/noto-sans-thai/wdth.css';
import './index.css';
// สีสำรองสำหรับเบราว์เซอร์ที่ไม่รู้จัก oklch() (สร้างด้วย npm run legacy-colors)
import './legacy-colors.css';
import { registerPwa } from './pwa';
import { installTouch } from './touch';
import { installHoverWatch } from './hoverWatch';
import { startUpdateCheck } from './version';
import { startAnnounce } from './announce/client';
import { installGfx } from './gfx';
import { installDragCleanup, installTouchDrag } from './components/DragGhost';
import { installAccount, useAccount } from './account/account';
import { installCollection } from './packs/collection';
import { installFriends } from './online/friends';
import { SERVER_URL } from './online/server';
import { checkGameData } from './gameData';
import { installTranslateGuard } from './translateGuard';
import { loadCardsEn } from './i18n/cards';

// ต้องติดตั้งก่อน React render (กันจอดำเมื่อเปิดแปลภาษาของเบราว์เซอร์)
installTranslateGuard();
registerPwa();
installTouch();
installHoverWatch();
startUpdateCheck();
startAnnounce();
installGfx();
installDragCleanup();
installTouchDrag();
installAccount();
installCollection();
installFriends();
// แรงก์: ผลที่ค้างรอนับ (ชนะตอนคู่แข่งหลุด/หมดเวลา แล้วปิดหน้าไปก่อนครบเวลารอ) = นับให้ตอนเปิดแอปครั้งถัดไป (ผู้เล่นรายงาน 86.11.3 · เดิมนับเฉพาะตอนเข้าหน้า Ranked)
{
  let done = false;
  const resume = () => {
    if (done || SERVER_URL || !useAccount.getState().user) return;
    let pending = false;
    try {
      pending = (localStorage.getItem('bs-ranked-pending') ?? '[]') !== '[]';
    } catch {
      /* */
    }
    if (!pending) return;
    done = true;
    void import('./store').then(({ rankedDeps }) =>
      rankedDeps().then(async (d) => (await import('./ranked/ranked')).resumePending(d)),
    ).catch(() => {});
  };
  useAccount.subscribe(resume);
  resume();
}
// ข้อมูลเกมที่ดาวน์โหลดไว้: เช็กหลังหน้าแรกโหลดเสร็จ (ไม่แย่งเน็ตกับหน้า Preload) · เลือกดาวน์โหลดไว้ = แพตช์ส่วนที่ขาดให้เอง
window.addEventListener('load', () => setTimeout(() => void checkGameData(), 4000));
// สนามทดลองกลไกใหม่ (เฉพาะ dev server): คอนโซล __scenario('seal')
if (import.meta.env.DEV || import.meta.env.VITE_PERF_HOOKS) {
  void import('./dev/scenarios');
  // หน้าทดสอบ FPS ของสนาม (เปิดจากมือถือ/iPad ได้): /?fieldtest
  if (new URLSearchParams(location.search).has('fieldtest')) void import('./dev/fieldTest');
  // วัด FPS ตลอดเกมจริง (บอทเล่นทั้งสองฝั่ง): สคริปต์ทดสอบเรียก __perfPlay.start(...)
  void import('./dev/perfPlay');
}

// ภาษาอังกฤษ: โหลดชื่อ/ข้อความการ์ดก่อน render (ไทย = ไม่โหลดอะไร render ทันที)
// CSS อยู่ท้าย <body> (cssAfterBoot ใน vite.config.ts): รอโหลดเสร็จก่อนวาด · โหลดไม่ได้ = หน้ารอโหลดใน index.html จัดการ
const cssReady = Promise.all(
  [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].filter((l) => !l.sheet).map((l) => new Promise((done) => l.addEventListener('load', done, { once: true }))),
);
void Promise.allSettled([loadCardsEn(), cssReady]).then(() => {
  // CSS โหลดไม่ได้: บางเบราว์เซอร์ตั้ง link.sheet ให้ทั้งที่เสีย · หน้ากำลังจะโหลดใหม่เอง ห้ามวาดทับ
  if ((window as { __bootFailed?: boolean }).__bootFailed) return;
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});

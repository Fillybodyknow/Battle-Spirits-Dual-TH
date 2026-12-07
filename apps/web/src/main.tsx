import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
// ฟอนต์ฝังในแอป (ทุกเครื่องหน้าตาเหมือนกัน · ใช้ได้ตอนออฟไลน์)
import '@fontsource-variable/noto-sans-thai';
import './index.css';
// สีสำรองสำหรับเบราว์เซอร์ที่ไม่รู้จัก oklch() (สร้างด้วย npm run legacy-colors)
import './legacy-colors.css';
import { registerPwa } from './pwa';
import { installTouch } from './touch';
import { startUpdateCheck } from './version';
import { installGfx } from './gfx';
import { installDragCleanup, installTouchDrag } from './components/DragGhost';
import { installAccount } from './account/account';
import { installFriends } from './online/friends';
import { checkGameData } from './gameData';
import { installTranslateGuard } from './translateGuard';

// ต้องติดตั้งก่อน React render (กันจอดำเมื่อเปิดแปลภาษาของเบราว์เซอร์)
installTranslateGuard();
registerPwa();
installTouch();
startUpdateCheck();
installGfx();
installDragCleanup();
installTouchDrag();
installAccount();
installFriends();
// ข้อมูลเกมที่ดาวน์โหลดไว้: เช็กหลังหน้าแรกโหลดเสร็จ (ไม่แย่งเน็ตกับหน้า Preload) · เลือกดาวน์โหลดไว้ = แพตช์ส่วนที่ขาดให้เอง
window.addEventListener('load', () => setTimeout(() => void checkGameData(), 4000));
// สนามทดลองกลไกใหม่ (เฉพาะ dev server): คอนโซล __scenario('seal')
if (import.meta.env.DEV) void import('./dev/scenarios');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

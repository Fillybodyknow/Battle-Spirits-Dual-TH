/*
 * Service Worker ตัวสุดท้ายของเว็บเก่า (GitHub Pages): แทนตัวเดิมแล้วถอดตัวเอง
 * ล้างแคชของแอปเดิม → พาทุกหน้าที่เปิดอยู่ไปเว็บใหม่ (หน้า index.html ของเว็บเก่า = หน้าพาไปเว็บใหม่)
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
      await self.registration.unregister();
      const clients = await self.clients.matchAll({ type: 'window' });
      for (const c of clients) c.navigate(c.url).catch(() => {});
    })(),
  );
});

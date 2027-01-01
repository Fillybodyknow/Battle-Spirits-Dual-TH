/*
 * Service Worker ของเว็บแอป (ติดตั้งได้บน PC / Android / iOS)
 *  - หน้าเว็บ (navigation): ดึงจากเน็ตก่อน → ได้เวอร์ชันล่าสุดเสมอ, ออฟไลน์ค่อยใช้ที่เก็บไว้
 *  - assets/ (ชื่อไฟล์มีแฮช = เนื้อหาไม่เปลี่ยน): ใช้ที่เก็บไว้เลยไม่ถามเน็ตซ้ำ · ไม่มีค่อยโหลดแล้วเก็บ
 *    ไฟล์ชุดนี้คือที่ "ดาวน์โหลดข้อมูลเกมทั้งหมด" (src/gameData.ts) โหลดเก็บไว้ล่วงหน้า
 *  - ไฟล์อื่นในเว็บเดียวกัน: ใช้ที่เก็บไว้ทันที แล้วอัปเดตเบื้องหลัง
 *  - ข้ามเว็บอื่น (Firebase ฯลฯ) ไม่แตะ
 * ชื่อ CACHE ต้องตรงกับ src/gameData.ts (ห้ามเปลี่ยน ไม่งั้นข้อมูลที่ผู้เล่นดาวน์โหลดไว้ถูกลบทิ้ง)
 */
const CACHE = 'bs-dual-v2';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './manifest.webmanifest'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/**
 * ไฟล์ใน assets/ ที่ได้กลับมาเป็นหน้าเว็บ (text/html) = ไม่มีไฟล์นี้บนเว็บ (Cloudflare ตอบ index.html แทน สถานะ 200)
 * เกิดตอนเปิดเว็บตรงช่วงที่กำลังสลับเวอร์ชัน · ห้ามเก็บ ไม่งั้น CSS/JS เสียถาวร (หน้าไม่มีสไตล์ / จอดำ จนกว่าจะล้างแคช)
 */
function wrongAsset(url, res) {
  const type = res.headers.get('content-type') || '';
  if (/text\/html/i.test(type) && !/\.html?$/i.test(url.pathname)) return true;
  // ภาพที่ไม่ได้เป็นภาพ (ตอบผิดชนิด) = ของเสีย
  if (/\.(webp|png|jpe?g|gif|avif)$/i.test(url.pathname) && type && !/^image\//i.test(type)) return true;
  return false;
}

/** ตอบคำขอแบบช่วง (Range: เพลงใน <audio>) จากไฟล์เต็มที่เก็บไว้ → 206 */
async function rangeFromCache(req, hit) {
  const buf = await hit.arrayBuffer();
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '');
  const size = buf.byteLength;
  let start = m && m[1] ? Number(m[1]) : 0;
  let end = m && m[2] ? Number(m[2]) : size - 1;
  if (m && !m[1] && m[2]) {
    start = Math.max(0, size - Number(m[2])); // bytes=-N = N ไบต์สุดท้าย
    end = size - 1;
  }
  end = Math.min(end, size - 1);
  if (start >= size || start > end) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  }
  const headers = new Headers(hit.headers);
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  headers.set('Content-Length', String(end - start + 1));
  headers.set('Accept-Ranges', 'bytes');
  return new Response(buf.slice(start, end + 1), { status: 206, statusText: 'Partial Content', headers });
}

/**
 * โหลดไฟล์ใน assets/: เว็บตอบ 5xx = ลองใหม่ 1 ครั้ง · เงียบเกิน HEDGE_MS = ขอซ้ำอีกคำขอ ใช้อันที่ได้ก่อน
 * (ที่เก็บไฟล์ของ Cloudflare บางครั้งค้างเฉพาะคำขอแรก ขอใหม่แล้วได้ทันที · 2027-01-01)
 */
const HEDGE_MS = 8000;
// ภาพ (ไฟล์เล็ก): รอสั้นกว่า ไม่งั้นการ์ดว่างกลางเกม
const HEDGE_IMAGE_MS = 2500;
function fetchAsset(req) {
  const hedge = /\.(webp|png|jpe?g)$/i.test(new URL(req.url).pathname) ? HEDGE_IMAGE_MS : HEDGE_MS;
  return new Promise((resolve, reject) => {
    let live = 0;
    let started = 0;
    let last = null;
    const start = () => {
      started++;
      live++;
      // คำขอที่สองต้องไม่ผ่านแคช: Chrome ให้คำขอ URL เดียวกันรอคำขอแรกที่ค้างอยู่ถึง 20 วิ
      (started > 1 ? fetch(new Request(req, { cache: 'no-store' })) : fetch(req.clone())).then(
        (res) => end(res, null),
        (err) => end(null, err),
      );
    };
    const end = (res, err) => {
      live--;
      if (res && res.status < 500) {
        clearTimeout(timer);
        resolve(res);
        return;
      }
      last = res || last;
      if (res && started < 2) start();
      else if (!live) {
        clearTimeout(timer);
        if (last) resolve(last);
        else reject(err);
      }
    };
    const timer = setTimeout(() => {
      if (started < 2) start();
    }, hedge);
    start();
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // เลขเวอร์ชัน / รายชื่อไฟล์บนเว็บ: ต้องถามเน็ตทุกครั้ง (ห้ามใช้ที่เก็บไว้ ไม่งั้นไม่รู้ว่ามีเวอร์ชันใหม่)
  if (url.pathname.endsWith('/version.json') || url.pathname.endsWith('/asset-manifest.json')) return;
  // API ฝั่งเซิร์ฟเวอร์ (Pages Functions เช่น /api/donate/status): ห้ามเก็บ ไม่งั้นได้ผลเก่าค้าง
  if (url.pathname.startsWith('/api/')) return;
  const asset = url.pathname.includes('/assets/');

  // คำขอแบบช่วง (เพลง/เสียง → 206): Cache API เก็บไม่ได้ · ถ้ามีไฟล์เต็มที่ดาวน์โหลดไว้ ตัดช่วงให้เอง (เล่นออฟไลน์ได้)
  if (req.headers.has('range')) {
    if (!asset) return;
    event.respondWith(
      caches
        .open(CACHE)
        .then((c) => c.match(url.href))
        .then((hit) => (hit ? rangeFromCache(req, hit) : fetch(req))),
    );
    return;
  }

  if (req.mode === 'navigate') {
    // เก็บเป็นหน้าแอป (สำหรับเปิดออฟไลน์) เฉพาะหน้าแรกของแอป · หน้าอื่นบนเว็บเดียวกัน (/donate/) ปล่อยให้เบราว์เซอร์โหลดเอง
    // ไม่งั้นเปิด /donate/ ครั้งเดียว = หน้าแอปที่เก็บไว้กลายเป็นหน้าโดเนท
    const root = new URL('./', self.registration.scope).pathname;
    if (url.pathname !== root && url.pathname !== root + 'index.html') return;
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./', copy));
          return res;
        })
        .catch(() => caches.match('./')),
    );
    return;
  }

  if (asset) {
    event.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        // ของเสียที่เคยเก็บไว้ (หน้าเว็บแทนไฟล์): ลบทิ้งแล้วโหลดใหม่
        if (hit && !wrongAsset(url, hit)) return hit;
        if (hit) await cache.delete(req);
        let res = await fetchAsset(req);
        // ได้หน้าเว็บแทนไฟล์: แคชของเบราว์เซอร์อาจเก็บของเสียไว้ (เคยตั้ง immutable 1 ปี) → โหลดใหม่ข้ามแคชอีกครั้ง
        if (wrongAsset(url, res)) res = await fetch(new Request(req, { cache: 'reload' }));
        if (res.ok && res.status === 200 && !wrongAsset(url, res)) cache.put(req, res.clone());
        return res;
      }),
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(req);
      const net = fetch(req)
        .then((res) => {
          if (res.ok) cache.put(req, res.clone());
          return res;
        })
        .catch(() => hit);
      return hit ?? net;
    }),
  );
});

# ย้ายระบบออนไลน์จาก Firebase Realtime Database ไป Cloudflare Durable Objects

**สถานะ: วางแผน (ยังไม่เริ่ม)** · เป้าหมาย: ย้ายช่วงสิ้นปี 2026 (เจ้าของโปรเจกต์กำหนด) · **เจ้าของโปรเจกต์ตัดสินใจ 2026-12-23: ปิดปรับปรุงหลัง 31 ธ.ค. 2026 (เปิดใหม่ไม่เกิน ก.พ. 2027) ล้างข้อมูลผู้ใช้ทั้งหมด** · ประกาศกับผู้เล่นว่าช่วงปิดจะทำ: ย้ายระบบออนไลน์ · ระบบบัญชีใหม่ (เดิมแผนนี้ไม่ย้ายบัญชี) · ตรวจข้อมูลการ์ดทั้งเกม (`card-audit/`) · เซิร์ฟเวอร์ตรวจกติกาทุก action (ระยะ 2 ด้านล่าง) · ระบบซองการ์ด/คอลเลกชันจริง · Ranked ซีซันใหม่ · รหัสเด็ค `c:` ต้องใช้ได้ในระบบใหม่ (บอกผู้เล่นให้คัดลอกเก็บไว้)

## ทำไม

- Firebase RTDB คิดค่าดาวน์โหลดเกิน 10GB/เดือน (~$1/GB) และโตตามจำนวนผู้เล่นแบบเส้นตรง · ธ.ค. 2026: ~2GB ใน 3 วันแรก (คาดทั้งเดือน 17–20GB) · เชื่อมต่อพร้อมกันสูงสุด ~180
- Cloudflare: ไม่คิดค่าข้อมูลขาออก · ข้อความ WebSocket ขาออกไม่คิดเงิน · ขาเข้า 20 ข้อความ = 1 request · ใช้ WebSocket Hibernation = ห้องเงียบไม่คิดค่าเวลา
  แผน Workers Paid $5/เดือน รวม 1M requests + 400K GB-s (ราคาตรวจเมื่อ ธ.ค. 2026: https://developers.cloudflare.com/durable-objects/platform/pricing — ตรวจใหม่ก่อนเริ่ม)
- เว็บอยู่บน Cloudflare Pages แล้ว (deploy ที่เดียว) · ได้ความสามารถใหม่: เซิร์ฟเวอร์รัน engine ตรวจ action ได้ (กันโกง / กันเดินไม่ตรงกัน)

## ของเดิมที่ต้องแทน (ทั้งหมดผ่าน `apps/web/src/online/transport.ts`)

`Transport` มี 2 ตัว: `firebase.ts` (จริง) และ `local.ts` (`?online=local`, path tree ใน localStorage) → **เพิ่มตัวที่ 3 `cloudflare.ts`** โดยไม่แก้ store/หน้าจอ

| กลุ่ม | เมธอด / path | ใช้ทำอะไร |
|---|---|---|
| ห้องเกม | `createRoom` `joinRoom` `readRoom` `watchRoom` `setSetup` `setFirst` `leave` `setVersion` `setAvatar` `setLevel` `setHostDeck` | ห้อง `rooms/<code>` (setup / ที่นั่ง / เวอร์ชัน) |
| action | `countActions` `watchActions` `pushAction` | ลำดับ action ต่อรอบ (ออนไลน์ + Replay พึ่งลำดับนี้) · `pushAction` = เขียนช่อง index ถ้ายังว่าง |
| รายการห้อง | `listRooms` `publishRoom` `unpublishRoom` | `lobby/<code>` |
| path ทั่วไป | `watchPath` `readPath` `setPath` `removePath` `transactPath` `removeOnDisconnect` `watchConnected` `serverTimeOffset` | ห้องดวล (`rooms/<code>/members|tables`), แชท (`<code>-chat`), ปิง (`rooms/<code>/pings`), คิว Casual (`match/queue/<engine>/<uid>`, `match/found/<uid>`), ดัชนีห้องค้าง (`rooms/~index`) |

กลไกที่ Firebase ให้ฟรีแต่ต้องทำเอง: **onDisconnect** (สมาชิก/ปิง/คิวหายเมื่อหลุด) · **transaction** (จองคู่ Casual / ที่นั่งโต๊ะ / lobby count) · **เวลาเซิร์ฟเวอร์** · **ต่อ DB เฉพาะตอนใช้** (`holdDb`/`withDb`: WebSocket ทำแบบเดียวกันได้ = ปิดเมื่อไม่มีตัวฟัง)

## โครงที่เลือก

**ระยะ 1 = จำลอง path tree บน Durable Object** (ย้ายเร็ว แก้โค้ดหน้าเว็บน้อย):
- Worker 1 ตัว (`apps/realtime/` ใหม่ใน workspace) รับ WebSocket ที่ `/rt?scope=<scope>` → ส่งต่อไป Durable Object ตาม scope
- **1 DO ต่อห้อง** (`room:<code>` ครอบ `rooms/<code>/**`, `rooms/<code>-<id>/**` ห้องเกมของโต๊ะ, `<code>-chat`) · **1 DO สำหรับ lobby + ดัชนีห้อง** · **1 DO ต่อเลขกติกา engine สำหรับคิว Casual** (`match/queue/<engine>` + `match/found`)
- DO เก็บ path tree ใน storage (SQLite-backed) + จำ subscription ต่อ socket → ส่ง snapshot/patch เมื่อ path เปลี่ยน (แบบ `watchPath`)
- โปรโตคอลข้อความ (JSON): `watch` / `unwatch` / `read` / `set` / `remove` / `transact` (ส่งค่าเดิม + ค่าใหม่ที่คาดหวัง = compare-and-set แล้ว client retry แบบ Firebase) / `onDisconnect` (ลงทะเบียนต่อ socket) / `push-action` (ช่องว่างเท่านั้น) / `time`
- onDisconnect = DO จับ `webSocketClose` แล้วลบ path ที่ลงทะเบียนไว้ · เวลาเซิร์ฟเวอร์ = ส่ง `Date.now()` ตอน `time`
- ห้องค้าง: DO ตั้ง `alarm` ลบตัวเองเมื่อเงียบเกิน 12 ชม. (แทน `sweepRooms` / `rooms/~index`)
- ยืนยันตัวตน: client ส่ง Firebase ID token ตอนต่อ → Worker ตรวจลายเซ็นกับ public key ของ Google (cache) · โหมดทดสอบ/บอทไม่ต้องมี token

**ระยะ 2 (หลังย้ายเสร็จ ไม่บังคับ)**: ห้องเกมรัน `@bs/engine` ตรวจ action ก่อนรับ (ปฏิเสธ action ผิดกติกา, เก็บ state ล่าสุดให้คนกลับเข้าห้องไม่ต้องเล่นซ้ำทุก action) · ลดข้อความปิงด้วย ping/pong ของ WebSocket เอง

## ขั้นตอน

1. **เตรียม**: เปิด Workers Paid · สร้างโปรเจกต์ Worker + DO bindings ใน `wrangler.toml` · deploy ใน `deploy.yml` (ก่อน Pages) · ตัวแปร `VITE_REALTIME_URL`
2. **Worker + DO path tree** + เทสต์ (vitest + `@cloudflare/vitest-pool-workers` หรือ Miniflare): watch/set/transact/onDisconnect/push-action
3. **`online/cloudflare.ts`** ทำ `Transport` ครบทุกเมธอด (รวม `watchConnected`, `serverTimeOffset`) · เลือก transport ตาม flag: `?online=cf` ก่อน แล้วค่อยเป็นค่าเริ่มต้น
4. **ทดสอบหลายแท็บ** กับ `wrangler dev` แบบเดียวกับ `?online=local`: 1VS1, Team Battle 4 แท็บ, 1VS2, ผู้ชม, หลุด/กลับเข้า, AFK, Casual 2 แท็บ, Replay, `&lag=`
5. **ช่วงเปลี่ยนผ่าน**: ปล่อยเวอร์ชันที่สร้างห้องใหม่บน Cloudflare แต่ยังเข้าห้อง Firebase เดิมได้ (ห้องจำ transport ที่สร้าง: รหัสห้องมีคำนำหน้า หรือดูว่ามีในฝั่งไหน) · คิว Casual แยกตามเลข engine อยู่แล้ว
6. **ปิด Firebase RTDB ส่วนเกม**: หลังห้องเก่าหมด (≥ 1–2 สัปดาห์) ลบ path `rooms` / `lobby` / `match` ออกจาก `database.rules.json` · RTDB เหลือแค่บัญชี
7. อัปเดต CLAUDE.md (ส่วนโหมดออนไลน์ / ห้องค้าง / Casual / ปิง) แล้วลบโฟลเดอร์แผนนี้

## ความเสี่ยง / ข้อควรระวัง

- ลำดับ action ต้องเหมือนเดิมทุกเครื่อง (`pushAction` เขียนได้ช่องเดียว) — ห้ามเปลี่ยนความหมาย ไม่งั้นออนไลน์เดินไม่ตรงกัน
- `autoAdvance` / Team Battle พึ่งลำดับข้อความของ watch: DO ต้องส่ง patch ตามลำดับที่เขียน
- 1 DO รับ ~ หลายพัน req/วินาที พอสำหรับห้องเดียว · lobby/คิวรวมเป็น DO เดียว = จุดคอขวดถ้าคนเยอะมาก (แยกตาม engine ไว้แล้ว)
- ค่า Workers Paid $5/เดือน เริ่มทันทีที่เปิด · ตั้ง budget alert ทั้งสองฝั่งระหว่างเปลี่ยนผ่าน
- Hibernation: อย่าเก็บ state สำคัญในตัวแปร (ถูกล้างตอนหลับ) → เก็บใน storage / `serializeAttachment` ของ socket

## เกณฑ์ว่าเสร็จ

- ทุกโหมดออนไลน์ทำงานบน Cloudflare (ข้อ 4 ผ่านทั้งหมด) · Firebase RTDB ดาวน์โหลดเหลือเฉพาะบัญชี (< 1GB/เดือน)
- เทสต์ Worker อยู่ใน CI · CLAUDE.md อธิบายระบบใหม่แทนของเดิม

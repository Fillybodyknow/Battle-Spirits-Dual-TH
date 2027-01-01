-- ช่องจดหมาย (src/mail.ts) · to_id NULL = ทุกคน · หมดอายุแล้วอ่าน/รับไม่ได้
CREATE TABLE mails (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  -- รหัสคำขอจากหน้าแอดมิน: กดส่งซ้ำ / เน็ตสะดุด = ไม่ส่งซ้ำ
  req TEXT NOT NULL,
  to_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  reward TEXT,
  at INTEGER NOT NULL,
  start_at INTEGER NOT NULL,
  end_at INTEGER NOT NULL
);
CREATE INDEX mails_to ON mails(to_id, end_at);
CREATE INDEX mails_req ON mails(req);
-- สถานะจดหมายของผู้เล่น {"12":1} (1 อ่าน · 2 รับของแล้ว · 3 ลบ) อยู่แถวเดียวกับเหรียญ = ให้ของกับจดว่ารับแล้วพร้อมกันเสมอ
ALTER TABLE wallets ADD COLUMN mail TEXT;

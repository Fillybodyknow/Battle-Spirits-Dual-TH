-- ซอง / คอลเลกชัน (src/packs.ts) · เซิร์ฟเวอร์เขียนเท่านั้น · CHECK = จ่ายเกินที่มีไม่ได้แม้โค้ดผิด
CREATE TABLE wallets (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  rev INTEGER NOT NULL,
  coins INTEGER NOT NULL CHECK (coins >= 0),
  -- ผงแยกตามระดับ {"C":0,"U":0,"R":0,"M":0,"X":0,"XX":0}
  dust TEXT NOT NULL CHECK (min(dust ->> 'C', dust ->> 'U', dust ->> 'R', dust ->> 'M', dust ->> 'X', dust ->> 'XX') >= 0),
  tickets INTEGER NOT NULL CHECK (tickets >= 0),
  pity TEXT NOT NULL,
  daily TEXT,
  bought TEXT NOT NULL,
  -- {"BS01-C001":[ทั้งหมด,ฟอยขาว,ฟอยรุ้ง]} ก้อนเดียว (คิดเงินตามจำนวนแถว)
  cards TEXT NOT NULL
);

-- ทุกการเปลี่ยนแปลง: (user_id, rev) ซ้ำ = มีอีกคำขอแทรก ต้องคิดใหม่ · (user_id, ref) ซ้ำ = คำขอเดิมที่ทำไปแล้ว ตอบผลเดิม
CREATE TABLE wallet_log (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rev INTEGER NOT NULL,
  ref TEXT NOT NULL,
  coins INTEGER NOT NULL,
  -- ผงที่เปลี่ยน เฉพาะระดับที่ไม่ใช่ 0
  dust TEXT NOT NULL,
  result TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (user_id, rev)
);
CREATE UNIQUE INDEX wallet_log_ref ON wallet_log(user_id, ref);

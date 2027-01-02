-- สถิติไว้วิเคราะห์ (src/stats.ts) · ดูที่หน้าแอดมิน ?admin=announce · ล้างข้อมูลหลังเบต้า = ไม่ลบสองตารางนี้
-- เกมออนไลน์ทุกเกมที่จบ (แรงก์ไม่เก็บเด็คซ้ำ: อยู่ใน ranked_games)
CREATE TABLE games (
  game TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  players TEXT NOT NULL,
  -- NULL = ไม่นับผล (หลุดก่อนได้เล่น)
  win TEXT,
  first TEXT,
  turn INTEGER NOT NULL,
  secs INTEGER,
  reason TEXT NOT NULL,
  engine INTEGER NOT NULL,
  deck_a TEXT,
  deck_b TEXT,
  at INTEGER NOT NULL
);
CREATE INDEX games_at ON games(at);

-- วันที่ผู้เล่นเข้าแอป (ตัดวันตี 3 เหมือนภารกิจ)
CREATE TABLE active_days (
  day INTEGER NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (day, user_id)
) WITHOUT ROWID;
CREATE INDEX active_days_user ON active_days(user_id);

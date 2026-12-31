-- แรงก์: บันทึกต่อซีซัน (คะแนนคิดที่เซิร์ฟเวอร์เท่านั้น)
CREATE TABLE ranks (
  season INTEGER NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pts INTEGER NOT NULL,
  w INTEGER NOT NULL,
  l INTEGER NOT NULL,
  streak INTEGER NOT NULL,
  best INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  PRIMARY KEY (season, user_id)
);
CREATE INDEX ranks_top ON ranks(season, pts DESC);

-- เกมแรงก์ที่นับผลแล้ว (game = รหัสห้อง: นับซ้ำไม่ได้) + เด็คสำหรับสถิติ Banlist
CREATE TABLE ranked_games (
  game TEXT PRIMARY KEY,
  season INTEGER NOT NULL,
  p1 TEXT NOT NULL,
  p2 TEXT NOT NULL,
  win TEXT NOT NULL,
  first TEXT NOT NULL,
  turn INTEGER NOT NULL,
  reason TEXT NOT NULL,
  major INTEGER NOT NULL,
  engine INTEGER NOT NULL,
  deck_a TEXT NOT NULL,
  deck_b TEXT NOT NULL,
  ranks TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX ranked_games_at ON ranked_games(season, at);

-- เกม Casual / Ranked ที่ผู้เล่นคนนี้ยังเล่นค้างอยู่ (รีเฟรช / เปลี่ยนเครื่องแล้วกลับเข้าเกมเดิม)
CREATE TABLE playing (
  user_id TEXT PRIMARY KEY,
  game TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX playing_game ON playing(game);

-- เพื่อน (เก็บสองแถวต่อคู่)
CREATE TABLE friends (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  friend_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  at INTEGER NOT NULL,
  PRIMARY KEY (user_id, friend_id)
);
CREATE INDEX friends_other ON friends(friend_id);
CREATE TABLE friend_requests (
  to_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  from_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  at INTEGER NOT NULL,
  PRIMARY KEY (to_id, from_id)
);
CREATE INDEX friend_requests_from ON friend_requests(from_id);
CREATE TABLE room_invites (
  to_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  from_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  room TEXT NOT NULL,
  room_name TEXT NOT NULL,
  team INTEGER NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (to_id, from_id)
);
CREATE INDEX room_invites_at ON room_invites(at);

-- ใครออนไลน์อยู่ (แถวที่ไม่ต่ออายุ = ไม่นับ)
CREATE TABLE presence (
  user_id TEXT PRIMARY KEY,
  state TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX presence_at ON presence(at);

-- Player ID 9 หลัก (คำนวณจากรหัสบัญชี · เก็บไว้ค้นหา)
ALTER TABLE users ADD COLUMN player_id TEXT;
CREATE INDEX users_player_id ON users(player_id);

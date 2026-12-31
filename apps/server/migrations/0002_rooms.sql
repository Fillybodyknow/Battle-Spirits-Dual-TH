-- รายการห้องดวล + โต๊ะที่กำลังเล่น (หน้า "เข้าห้อง" และ "ชมการดวล") · ตัวจริงของห้องอยู่ใน Durable Object
CREATE TABLE duel_rooms (
  code TEXT PRIMARY KEY,
  listed INTEGER NOT NULL,
  watch INTEGER NOT NULL,
  entry TEXT NOT NULL,
  games TEXT NOT NULL DEFAULT '[]',
  updated INTEGER NOT NULL
);
CREATE INDEX duel_rooms_updated ON duel_rooms(updated);

CREATE TABLE live_games (
  game TEXT PRIMARY KEY,
  turn INTEGER NOT NULL,
  watchers INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
CREATE INDEX live_games_updated ON live_games(updated);

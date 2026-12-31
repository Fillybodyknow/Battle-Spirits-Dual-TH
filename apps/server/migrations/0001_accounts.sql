-- บัญชีผู้เล่น (ไม่เก็บอีเมล / รหัสผ่าน: มีแค่รหัสผู้ใช้ที่ Google / Discord ให้มา)
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  name TEXT,
  avatar TEXT,
  profile_updated INTEGER NOT NULL DEFAULT 0,
  settings TEXT,
  settings_updated INTEGER NOT NULL DEFAULT 0,
  rev INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE identities (
  provider TEXT NOT NULL,
  subject TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (provider, subject)
);
CREATE UNIQUE INDEX identities_user ON identities(user_id, provider);

-- เก็บแค่แฮชของรหัส session: ฐานข้อมูลหลุดก็เอาไปล็อกอินแทนใครไม่ได้
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);
CREATE INDEX sessions_expires ON sessions(expires_at);

-- code NULL = เด็คที่ถูกลบ (เครื่องอื่นต้องรู้ว่าลบแล้ว)
CREATE TABLE decks (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  code TEXT,
  updated INTEGER NOT NULL,
  PRIMARY KEY (user_id, id)
);

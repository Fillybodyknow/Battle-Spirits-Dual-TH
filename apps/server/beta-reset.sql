-- จบ Open Beta: ล้างของที่ได้ในเกม + แรงก์ (สั่งด้วย .github/workflows/beta-reset.yml เท่านั้น · ระหว่างปิดปรับปรุง)
-- ยังอยู่: บัญชี เพื่อน เด็ค การตั้งค่า (เลเวล) + สถิติ games / active_days / ranked_games ไว้วิเคราะห์และแจกของขวัญผู้ร่วมเบต้า
CREATE TABLE IF NOT EXISTS beta_wallet_log AS SELECT * FROM wallet_log;
DELETE FROM wallet_log;
DELETE FROM wallets;
DELETE FROM ranks;
-- ไม่ลบ = จดหมาย 50,000 Coin รับได้อีกรอบ (สถานะ "รับแล้ว" อยู่ใน wallets)
DELETE FROM mails;

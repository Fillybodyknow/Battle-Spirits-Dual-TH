-- ภารกิจรายสัปดาห์ + Login Bonus (apps/web/src/packs/missions.ts) · รายวันอยู่ในช่อง daily เดิม
ALTER TABLE wallets ADD COLUMN weekly TEXT;
ALTER TABLE wallets ADD COLUMN login TEXT;

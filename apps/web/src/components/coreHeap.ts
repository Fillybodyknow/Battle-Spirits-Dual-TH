/**
 * จัดกองคอร์ให้อยู่ในช่องที่สูงคงที่ (Reserve / Trash): พอ = เรียงห่างปกติ · ไม่พอ = ซ้อนกันเท่าที่จำเป็น
 * (เจ้าของโปรเจกต์ 2026-12-21: เดิมคอร์เยอะดันแผ่นสนามให้สูงขึ้นจนฝั่งคู่แข่งล้นขอบจอ)
 */
export function heapLayout(n: number, w: number, h: number, px: number, gap = 2): { cols: number; dx: number; dy: number } {
  const full = px + gap;
  const natural = Math.max(1, Math.floor((w + gap) / full));
  const rowsAt = (cols: number) => Math.ceil(n / cols);
  if (rowsAt(natural) * full - gap <= h + 0.5) return { cols: natural, dx: full, dy: full };
  // เลือกจำนวนคอลัมน์ที่เห็นแต่ละเม็ดมากที่สุด
  let best = { cols: natural, dx: full, dy: 0 };
  let score = -1;
  for (let cols = natural; cols <= n; cols++) {
    const dx = cols > 1 ? Math.min(full, (w - px) / (cols - 1)) : full;
    const rows = rowsAt(cols);
    const dy = rows > 1 ? Math.min(full, Math.max(0, h - px) / (rows - 1)) : full;
    const s = Math.min(dx, dy);
    if (s > score) {
      score = s;
      best = { cols, dx, dy };
    }
  }
  return best;
}

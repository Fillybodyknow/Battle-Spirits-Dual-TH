/**
 * ย่อภาพการ์ดใบใหญ่นอกเธรดหลัก: drawImage ภาพเต็มที่ยังไม่ถอดรหัส = ค้างทั้งเกม ~70 ms ต่อใบบนมือถือ (วัดด้วยซีพียูช้า 4 เท่า)
 * → โหลดไฟล์ (อยู่ในแคชแล้ว) → createImageBitmap ถอดรหัส + ย่อในเธรดอื่น → วาดลง canvas (เร็ว)
 * ภาพเล็ก (ภาพย่อ 360 px) ทำทันทีแบบเดิม ไม่ให้การ์ดโผล่ช้า
 */
const BIG = 500;
type Job = { cv: HTMLCanvasElement | null; failed: boolean };
const jobs = new Map<string, Job>();

function draw(src: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d');
  if (g) {
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, 0, 0, w, h);
  }
  return cv;
}

/** canvas ภาพการ์ดกว้าง w · null = กำลังเตรียม (เรียกซ้ำเฟรมถัดไป · onReady = เตรียมเสร็จ) */
export function cardCanvas(img: HTMLImageElement, w: number, onReady?: () => void): HTMLCanvasElement | null {
  const h = Math.max(1, Math.round((img.naturalHeight / img.naturalWidth) * w));
  if (img.naturalWidth <= BIG || typeof createImageBitmap === 'undefined') return draw(img, w, h);
  const src = img.currentSrc || img.src;
  const key = `${src}|${w}`;
  const old = jobs.get(key);
  if (old) {
    if (!old.cv && !old.failed) return null;
    jobs.delete(key);
    return old.cv ?? draw(img, w, h);
  }
  const job: Job = { cv: null, failed: false };
  jobs.set(key, job);
  void fetch(src)
    .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
    .then((b) => createImageBitmap(b, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' }))
    .then((bm) => {
      job.cv = draw(bm, w, h);
      bm.close();
    })
    .catch(() => {
      job.failed = true;
    })
    .finally(() => {
      onReady?.();
      // ไม่มีใครมารับ (การ์ดหายไปก่อน) = ทิ้ง
      setTimeout(() => jobs.delete(key), 5000);
    });
  return null;
}

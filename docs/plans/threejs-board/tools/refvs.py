# ซ้าย = คลิปอ้างอิง (เริ่มที่จังหวะทุบ) · ขวา = ของเรา (เริ่มที่ทุบ) · เวลาคลิปยืดตาม refClock
import cv2, json, os, sys
from PIL import Image, ImageDraw
ref, d, out, slow = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4])
S = 250; dur = 2500; k = min(1.6, max(1, (dur * 0.86 - S) / 1300))
cap = cv2.VideoCapture(ref); fps = cap.get(cv2.CAP_PROP_FPS); rf = []
while True:
    ok, fr = cap.read()
    if not ok: break
    rf.append(Image.fromarray(cv2.cvtColor(fr, cv2.COLOR_BGR2RGB)))
m = sorted(json.load(open(os.path.join(d, 'meta.json'))), key=lambda x: x[1])
W = 560
fr = []; t = 0; step = 40
endT = min(len(rf) / fps * 1000 * k, m[-1][1] - S)
while t <= endT:
    ri = min(len(rf) - 1, int(t / k / 1000 * fps))
    a = rf[ri].resize((W, round(rf[ri].height * W / rf[ri].width)))
    best = m[0][0]
    for n, ts in m:
        if ts <= S + t: best = n
    b = Image.open(os.path.join(d, best)).convert('RGB'); b = b.resize((W, round(b.height * W / b.width)))
    H = max(a.height, b.height); im = Image.new('RGB', (W * 2 + 6, H))
    im.paste(a, (0, 0)); im.paste(b, (W + 6, 0))
    g = ImageDraw.Draw(im); g.text((8, H - 16), 'REF', fill=(255, 255, 0)); g.text((W + 14, H - 16), 'OURS', fill=(255, 255, 0))
    fr.append(im.quantize(colors=200, method=Image.Quantize.MEDIANCUT))
    t += step / slow
fr[0].save(out, save_all=True, append_images=fr[1:], duration=step, loop=0)
print(out, len(fr))

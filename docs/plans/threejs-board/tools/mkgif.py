import json, os, sys
from PIL import Image
d, out, slow = sys.argv[1], sys.argv[2], float(sys.argv[3])
m = sorted(json.load(open(os.path.join(d, 'meta.json'))), key=lambda x: x[1])
step = 40  # ms ของภาพแต่ละเฟรม (เวลาฉาก)
fr = []
t = 0
while t <= m[-1][1]:
    best = m[0][0]
    for n, ts in m:
        if ts <= t: best = n
    im = Image.open(os.path.join(d, best)).convert('RGB')
    im = im.resize((720, round(im.height * 720 / im.width)))
    fr.append(im.quantize(colors=200, method=Image.Quantize.MEDIANCUT))
    t += step / slow if slow > 1 else step
fr[0].save(out, save_all=True, append_images=fr[1:], duration=int(step if slow <= 1 else step), loop=0)
print(out, len(fr))

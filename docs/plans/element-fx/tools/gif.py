"""gif.py <capDir> <out.gif> [slow=1] [crop x,y,w,h|-] [sheet.png|-] [fromMs] [toMs]
เลือกเฟรมทุก 33 ms ของเวลาจริง (30 fps) · slow = คูณเวลาแสดง (3 = ช้าลง 3 เท่า)"""
import json, sys, os
from PIL import Image
cap, out = sys.argv[1], sys.argv[2]
slow = float(sys.argv[3]) if len(sys.argv) > 3 else 1
crop = tuple(int(v) for v in sys.argv[4].split(',')) if len(sys.argv) > 4 and sys.argv[4] != '-' else None
sheet = sys.argv[5] if len(sys.argv) > 5 and sys.argv[5] != '-' else None
t_from = int(sys.argv[6]) if len(sys.argv) > 6 else 0
t_to = int(sys.argv[7]) if len(sys.argv) > 7 else 10 ** 9
meta = sorted(json.load(open(os.path.join(cap, 'meta.json'))), key=lambda x: x[1])
STEP = 33
picks = []
t = max(t_from, meta[0][1])
j = 0
end = min(t_to, meta[-1][1])
while t <= end:
    while j + 1 < len(meta) and meta[j + 1][1] <= t:
        j += 1
    picks.append(meta[j][0])
    t += STEP
frames = []
cache = {}
for name in picks:
    if name not in cache:
        im = Image.open(os.path.join(cap, name)).convert('RGB')
        if crop: im = im.crop((crop[0], crop[1], crop[0] + crop[2], crop[1] + crop[3]))
        if im.width > 960: im = im.resize((960, round(im.height * 960 / im.width)), Image.LANCZOS)
        cache[name] = im
    frames.append(cache[name])
dur = round(STEP * slow)
frames[0].save(out, save_all=True, append_images=frames[1:], duration=dur, loop=0)
if sheet:
    pick = frames[:: max(1, len(frames) // 24)][:24]
    tw, th = pick[0].width // 2, pick[0].height // 2
    sh = Image.new('RGB', (tw * 4, th * 6))
    for k, f in enumerate(pick):
        sh.paste(f.resize((tw, th)), ((k % 4) * tw, (k // 4) * th))
    sh.save(sheet)
print(out, len(frames), 'frames', len(frames) * dur, 'ms')

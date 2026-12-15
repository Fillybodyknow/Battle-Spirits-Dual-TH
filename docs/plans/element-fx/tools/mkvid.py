"""mkvid.py <capDir> <soundsDir> <out.mp4> [slow=1] [crop x,y,w,h|-] [fromMs] [toMs]
วิดีโอ 30 fps จากเฟรมที่อัด + ไฟล์เสียงวิ่งชนวางตามเวลาที่เกมเล่นจริง (charge.json: startMs + T.hit − cue.hit)
slow > 1 = ภาพช้าลง และเสียงยืดตาม (atempo) ให้ยังตรงกัน"""
import json, os, sys, subprocess, shutil
from PIL import Image
import os as _os
FF = _os.environ.get('FFMPEG', 'ffmpeg')  # ffmpeg (ไม่มีในเครื่อง: npm i ffmpeg-static ในโฟลเดอร์ชั่วคราว แล้วตั้ง FFMPEG=<path ffmpeg.exe>)
cap, snd, out = sys.argv[1], sys.argv[2], sys.argv[3]
slow = float(sys.argv[4]) if len(sys.argv) > 4 else 1
crop = tuple(int(v) for v in sys.argv[5].split(',')) if len(sys.argv) > 5 and sys.argv[5] != '-' else None
t_from = int(sys.argv[6]) if len(sys.argv) > 6 else 0
t_to = int(sys.argv[7]) if len(sys.argv) > 7 else 10 ** 9
HIT_MS = 1700 * 0.49
CUE_HIT = {'attackWater': 1.3, 'attackWaterBig': 1.5, 'attackWind': .6, 'attackWindBig': .68, 'attackFire': .33, 'attackFireBig': 1.0, 'attackLight': .3, 'attackLightBig': .12, 'attackDark': .18, 'attackDarkBig': .6, 'attackDivine': .75, 'attackDivineBig': .1}
meta = sorted(json.load(open(os.path.join(cap, 'meta.json'))), key=lambda x: x[1])
ch = json.load(open(os.path.join(cap, 'charge.json')))
tmp = os.path.join(cap, '_vid')
shutil.rmtree(tmp, ignore_errors=True)
os.makedirs(tmp)
STEP = 1000 / 30 / slow  # ms ของเวลาจริงต่อเฟรมวิดีโอ
t = max(t_from, meta[0][1])
end = min(t_to, meta[-1][1])
j, k = 0, 0
while t <= end:
    while j + 1 < len(meta) and meta[j + 1][1] <= t:
        j += 1
    im = Image.open(os.path.join(cap, meta[j][0])).convert('RGB')
    if crop: im = im.crop((crop[0], crop[1], crop[0] + crop[2], crop[1] + crop[3]))
    w = im.width - im.width % 2
    h = im.height - im.height % 2
    im.crop((0, 0, w, h)).save(os.path.join(tmp, f'{k:05d}.jpg'), quality=92)
    k += 1
    t += STEP
name = ch['sound']['name']
start = ch['startMs'] + HIT_MS - CUE_HIT[name] * 1000 - t_from + float(os.environ.get('AV_SHIFT', '0'))  # ms ของเวลาจริง นับจากต้นวิดีโอ
af = []
if start >= 0:
    af.append(f'adelay={int(start * slow)}|{int(start * slow)}')
else:
    af.append(f'atrim=start={-start / 1000:.3f},asetpts=PTS-STARTPTS')
if slow != 1:
    # ยืดเสียงตามภาพ (atempo รับ 0.5–2 ต่อขั้น)
    r = 1 / slow
    while r < 0.5:
        af.insert(0, 'atempo=0.5'); r /= 0.5
    af.insert(0, f'atempo={r:.4f}')
subprocess.run([FF, '-v', 'error', '-y', '-framerate', '30', '-i', os.path.join(tmp, '%05d.jpg'), '-i', os.path.join(snd, name + '.mp3'),
                '-filter:a', ','.join(af), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-c:a', 'aac', '-b:a', '160k', '-shortest' if False else '-y', out], check=True)
shutil.rmtree(tmp, ignore_errors=True)
print(out, k, 'frames', f'sound at {start:.0f} ms')

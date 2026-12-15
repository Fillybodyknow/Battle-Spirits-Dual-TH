"""หาจุดชน: ดังขึ้นทันที (≥ 7 dB ใน 40 ms) หลังช่วงที่เบากว่า · ก่อนเสียงระเบิด (cut)"""
import subprocess, sys, os, numpy as np
import os as _os
FF = _os.environ.get('FFMPEG', 'ffmpeg')  # ffmpeg (ไม่มีในเครื่อง: npm i ffmpeg-static ในโฟลเดอร์ชั่วคราว แล้วตั้ง FFMPEG=<path ffmpeg.exe>)
SR = 22050
CUES = {'attackWater': (.46, 1.25), 'attackWaterBig': (.68, 1.8), 'attackWind': (.6, 1.38), 'attackWindBig': (.68, 1.62), 'attackFire': (.33, None), 'attackFireBig': (.2, 1.68), 'attackLight': (.3, None), 'attackLightBig': (.12, 1.2), 'attackDark': (.18, .9), 'attackDarkBig': (.6, 1.5), 'attackDivine': (.75, 1.33), 'attackDivineBig': (.1, 1.43)}
d = sys.argv[1]
for name, (hit, cut) in CUES.items():
    raw = subprocess.run([FF, '-v', 'error', '-i', os.path.join(d, name + '.mp3'), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    x = np.frombuffer(raw, dtype=np.float32)
    hop = SR // 100
    db = np.array([10 * np.log10(np.mean(x[i:i + hop] ** 2) + 1e-12) for i in range(0, len(x) - hop, hop)])
    top = db.max()
    lim = int((cut if cut else len(x) / SR) * 100) - 5
    cands = []
    for i in range(10, lim):
        before = db[max(0, i - 6):i].min()
        after = db[i:i + 4].max()
        if after - before >= 7 and after > top - 12:
            cands.append((round(i / 100, 2), round(after - before, 1), round(after - top, 1)))
    # รวมจุดที่ติดกัน
    merged = []
    for c in cands:
        if merged and c[0] - merged[-1][0] < 0.08:
            if c[1] > merged[-1][1]: merged[-1] = c
        else: merged.append(c)
    print(f'{name:17s} now hit={hit} cut={cut} | rises:', ' '.join(f'{t}s(+{r}dB,{a})' for t, r, a in merged))

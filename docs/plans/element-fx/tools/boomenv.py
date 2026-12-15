import subprocess, sys, numpy as np
import os as _os
FF = _os.environ.get('FFMPEG', 'ffmpeg')  # ffmpeg (ไม่มีในเครื่อง: npm i ffmpeg-static ในโฟลเดอร์ชั่วคราว แล้วตั้ง FFMPEG=<path ffmpeg.exe>)
SR = 22050
def load(p):
    raw = subprocess.run([FF, '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32)
path, cut = sys.argv[1], float(sys.argv[2])
x = load(path)
hop = SR // 50  # 20 ms
n = len(x) // hop
rms = np.array([np.sqrt(np.mean(x[i*hop:(i+1)*hop]**2)) for i in range(n)])
db = 20 * np.log10(rms + 1e-9)
peak = db.max()
start = int((cut - 0.3) / 0.02)
print(f'len {len(x)/SR:.2f}s  peak {peak:.1f} dB')
for i in range(max(0, start), n):
    t = i * 0.02
    bar = '#' * max(0, int((db[i] - peak + 40) / 1.2))
    mark = ' <cut' if abs(t - cut) < 0.011 else ''
    print(f'{t:5.2f} {t - cut:+.2f} {db[i]-peak:6.1f} {bar}{mark}')

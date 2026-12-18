import cv2, json, os, sys
from PIL import Image
ref, d, out = sys.argv[1], sys.argv[2], sys.argv[3]; ts=[int(x) for x in sys.argv[4].split(',')]
S=250; dur=2500; k=min(1.6,max(1,(dur*0.86-S)/1300))
cap=cv2.VideoCapture(ref); fps=cap.get(cv2.CAP_PROP_FPS); rf=[]
while True:
    ok,fr=cap.read()
    if not ok: break
    rf.append(Image.fromarray(cv2.cvtColor(fr,cv2.COLOR_BGR2RGB)))
m=sorted(json.load(open(os.path.join(d,'meta.json'))),key=lambda x:x[1]); W=480
rows=[]
for t in ts:
    a=rf[min(len(rf)-1,int(t/k/1000*fps))].resize((W,270))
    best=min(m,key=lambda x:abs(x[1]-(S+t)))[0]
    b=Image.open(os.path.join(d,best)).convert('RGB').resize((W,round(W*9/16)))
    im=Image.new('RGB',(W*2+6,max(a.height,b.height))); im.paste(a,(0,0)); im.paste(b,(W+6,0)); rows.append(im)
sh=Image.new('RGB',(rows[0].width*2+6,rows[0].height*((len(rows)+1)//2)))
for i,r in enumerate(rows): sh.paste(r,((i%2)*(r.width+6),(i//2)*r.height))
sh.save(out)

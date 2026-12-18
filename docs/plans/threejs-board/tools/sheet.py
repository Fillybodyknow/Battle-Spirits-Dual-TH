import json,sys,os
from PIL import Image
d,out=sys.argv[1],sys.argv[2]; times=[int(x) for x in sys.argv[3].split(',')]
meta=sorted(json.load(open(os.path.join(d,'meta.json'))),key=lambda x:x[1])
ims=[]
for t in times:
    best=min(meta,key=lambda m:abs(m[1]-t)); im=Image.open(os.path.join(d,best[0])).convert('RGB'); im=im.resize((500,round(im.height*500/im.width))); ims.append(im)
cols=4; rows=(len(ims)+cols-1)//cols; W,H=ims[0].size
sh=Image.new('RGB',(W*cols,H*rows))
for i,im in enumerate(ims): sh.paste(im,((i%cols)*W,(i//cols)*H))
sh.save(out)

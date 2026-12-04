from PIL import Image, ImageDraw, ImageFilter, ImageChops
import random, math, sys
W,H=1920,1080; random.seed(42)
img=Image.new("RGB",(W,H)); d=ImageDraw.Draw(img)
for y in range(H):
    t=y/H; d.line([(0,y),(W,y)],fill=(int(10+60*t**1.6),int(6+10*t),int(28+70*t)))
hz=int(H*0.62)
for _ in range(550):
    x,y=random.randrange(W),random.randrange(int(H*0.58)); s=random.random()
    c=int(110+145*s); d.point((x,y),fill=(c,c,min(255,c+30)))
    if s>0.97: d.ellipse([x-1,y-1,x+1,y+1],fill=(255,255,255))
sun=Image.new("RGB",(W,H)); sd=ImageDraw.Draw(sun); cx,cy,R=W//2,hz-40,300
for y in range(cy-R,cy+R):
    t=(y-(cy-R))/(2*R); col=(255,int(235-175*t),int(80+140*t))
    dx=int(math.sqrt(max(0,R*R-(y-cy)**2)))
    k=y-(cy-90)
    if k>0 and (k%26) < 3+k//22: continue   # bands get thicker toward the bottom
    sd.line([(cx-dx,y),(cx+dx,y)],fill=col)
mask=Image.new("L",(W,H)); ImageDraw.Draw(mask).rectangle([0,0,W,hz],fill=255)
sun=Image.composite(sun,Image.new("RGB",(W,H)),mask)
img=ImageChops.add(img,ImageChops.multiply(sun.filter(ImageFilter.GaussianBlur(80)),Image.new("RGB",(W,H),(180,180,180))))
img=ImageChops.lighter(img,sun)
md=ImageDraw.Draw(img)
def ridge(base,amp,seed):
    random.seed(seed); pts=[(0,hz),(0,base-random.randint(0,amp))]; x=0
    while x<W: x=min(W,x+random.randint(50,120)); pts.append((x,base-random.randint(0,amp)))
    return pts+[(W,hz)]
for base,amp,col,line,seed in [(hz-25,180,(36,10,58),(255,43,214),1),(hz,105,(18,6,38),(0,229,255),2)]:
    pts=ridge(base,amp,seed); md.polygon(pts,fill=col); md.line(pts[1:-1],fill=line,width=2)
md.rectangle([0,hz,W,H],fill=(12,4,26))
lines=Image.new("RGB",(W,H)); L=ImageDraw.Draw(lines)
for i in range(-40,41): L.line([(W/2+i*14,hz),(W/2+i*230,H)],fill=(255,43,214),width=2)
y=hz; step=5
while y<H: L.line([(0,y),(W,y)],fill=(255,43,214),width=2); y+=step; step*=1.25
L.line([(0,hz),(W,hz)],fill=(0,229,255),width=3)
img=ImageChops.add(img,ImageChops.multiply(lines.filter(ImageFilter.GaussianBlur(5)),Image.new("RGB",(W,H),(210,210,210))))
img=ImageChops.add(img,ImageChops.multiply(lines,Image.new("RGB",(W,H),(150,150,150))))
img.save(sys.argv[1],optimize=True)
img.resize((960,540)).save("/tmp/sw_small.png")

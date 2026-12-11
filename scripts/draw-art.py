"""Draw the original Star Forager cartridge sleeve in a 320-pixel palette."""
import math, random, struct, zlib
from pathlib import Path
random.seed(64)
out = Path("public")
out.mkdir(exist_ok=True)
W,H=320,196
p=[[(12,16,40)]*W for _ in range(H)]
def color(s): return tuple(bytes.fromhex(s))
def dot(x,y,c):
    if 0<=x<W and 0<=y<H:p[y][x]=color(c)
def rect(x,y,w,h,c):
    for j in range(y,y+h):
        for i in range(x,x+w):dot(i,j,c)
def png(name,pixels):
    h=len(pixels);w=len(pixels[0])
    def chunk(t,d):return struct.pack(">I",len(d))+t+d+struct.pack(">I",zlib.crc32(t+d)&0xffffffff)
    data=b"".join(b"\x00"+b"".join(bytes(rgb) for rgb in row) for row in pixels)
    (out/name).write_bytes(b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">IIBBBBB",w,h,8,2,0,0,0))+chunk(b"IDAT",zlib.compress(data,9))+chunk(b"IEND",b""))
for y in range(H):
    c=["121528","181a35","202449","302b55"][min(3,y//49)]
    rect(0,y,W,1,c)
for n in range(540):
    x=random.randrange(W);y=random.randrange(H);dot(x,y,random.choice(["716887","3e446a","a4a0b0","474965"]))
for x,y in [(36,25),(103,22),(67,82),(196,20),(278,18),(295,95),(168,100),(16,69)]:
    rect(x-2,y,5,1,"a9c5d4");rect(x,y-2,1,5,"eff1d5")
# Slanted planetary rings, cut into pixel bands around a striped sphere.
def ring(front):
    for y in range(3,110):
        for x in range(145,318):
            u=x-235;v=y-60
            a=u*.951-v*.309;b=u*.309+v*.951
            r=math.sqrt((a/74)**2+(b/13)**2)
            if (b>0)==front and .75<r<1:
                dot(x,y,("db934e" if r<.82 else "59465e" if r<.87 else "e9bf82" if r<.96 else "996452"))
ring(False)
for y in range(22,99):
    for x in range(193,276):
        a=x-235;b=y-60;r=a*a+b*b
        if r<37**2:
            k=int((b+38+4*math.sin(a/18)+a*.17)/4)
            shade=["f2c07c","e1a060","edb074","c87849","eea962","ca794c","d58a50","a25f49","cf8151","eaa45f","a76349","d18a59"]
            c=shade[k%len(shade)] if a+b*.45<24 else ["a66c57","a56553","b87855"][k%3]
            dot(x,y,c)
ring(True)
# Angular layered ridges and small eroded facets.
for layer,(base,amp,fill,lit,dark) in enumerate([(143,24,"48476b","656385","393753"),(161,37,"3a4568","6a7895","2b3457"),(177,33,"262e4a","52647b","1e2338"),(195,23,"1b2232","48515e","101725")]):
    x0=-20;y0=base
    while x0<W:
        length=random.randrange(8,26);x1=x0+length;y1=base-random.randrange(amp)
        for x in range(x0,x1):
            t=(x-x0)/length;y=round((y0+(y1-y0)*t)/2)*2
            rect(x,y,1,H-y,fill)
            thick=round((1-t)*8) if y1<y0 else 2
            rect(x,y,1,thick,lit if y1<y0 else dark)
            for _ in range(4):
                yy=y+random.randrange(3,20);dot(x,yy,lit if random.random()<.18 else fill)
        x0=x1;y0=y1
# Foreground explorer, visor and backpack silhouetted on a cliff.
rect(260,145,7,8,"d4c3a1");rect(259,147,7,4,"445973");rect(261,148,4,2,"9fb5c1")
rect(259,153,8,11,"b8ad96");rect(266,154,4,8,"7c7b75");rect(257,154,2,6,"d1c2a3")
rect(259,163,3,6,"8d8981");rect(265,163,3,5,"9c978a");rect(257,168,5,2,"c2bba4");rect(265,167,5,2,"b6b29c")
rect(254,170,20,4,"4b5662")
png("star-forager.png",p)
for size in [192,512]:
    pix=[[color("dedaca")]*size for _ in range(size)]
    for j in range(size):
        for i in range(size):
            x=i*32//size;y=j*32//size
            if 5<=x<27 and 8<=y<24:pix[j][i]=color("282a29")
            if (9<=x<12 and 12<=y<20) or (7<=x<14 and 15<=y<17):pix[j][i]=color("d9d5c4")
            if (x-21)**2+(y-15)**2<=5:pix[j][i]=color("bd503c")
    png("icon-%s.png"%size,pix)


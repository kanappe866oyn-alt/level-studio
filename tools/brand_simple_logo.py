# (2026-12-08, docs chapter 64) used by tools/make_brand_icons.py
# Simplified flat logo for tiny favicons (16/32 px): same parts as the source (hexagon frame with a gap, play triangle,
# pole and flag), drawn as plain faces with stronger contrast so it does not blur into the black at 16 px.
from PIL import Image, ImageDraw
import numpy as np, sys
S=1254; SS=4
def P(pts): return [(x*SS,y*SS) for x,y in pts]
def grad(pts,c1,c2,im):
    xs=[p[0] for p in pts]; ys=[p[1] for p in pts]; w,h=im.size
    yy,xx=np.mgrid[0:h,0:w]
    t=np.clip(((xx-min(xs))+(yy-min(ys)))/((max(xs)-min(xs))+(max(ys)-min(ys))),0,1)
    g=(np.array(c1)[None,None,:]*(1-t[...,None])+np.array(c2)[None,None,:]*t[...,None]).astype(np.uint8)
    m=Image.new('L',(w,h),0); ImageDraw.Draw(m).polygon(pts,fill=255); im.paste(Image.fromarray(g,'RGB'),(0,0),m)
im=Image.new('RGB',(S*SS,S*SS),(0,0,0)); d=ImageDraw.Draw(im)
light=(232,230,248); mid=(160,150,222); side=(118,96,245)
d.polygon(P([(240,500),(635,300),(635,395),(345,545),(345,810),(605,960),(605,1075),(240,860)]),fill=light)   # left bar + bottom-left band
d.polygon(P([(605,960),(900,800),(1015,860),(605,1075)]),fill=mid)                                       # bottom-right band
d.polygon(P([(645,460),(780,400),(1015,520),(900,575)]),fill=light)                                        # top of the right block
d.polygon(P([(900,575),(1015,520),(1015,860),(900,800)]),fill=side)                                        # side of the right block
d.rectangle(P([(738,150),(790,470)])[0]+P([(738,150),(790,470)])[1],fill=(205,205,222))                   # pole
grad(P([(525,545),(780,682),(525,818)]),(44,230,242),(155,59,255),im)                                     # play triangle
grad(P([(805,165),(1042,270),(805,378)]),(44,230,242),(155,59,255),im)                                    # flag
im=im.resize((S,S),Image.LANCZOS)
cx,cy,side_=625,608,990
im.crop((cx-side_//2,cy-side_//2,cx+side_//2,cy+side_//2)).save(sys.argv[1])

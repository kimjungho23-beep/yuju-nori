# 까꿍 배경과 앞 소품 만들기(이미 있는 그림만 써요): python tools/art/peek_depth.py <나갈 폴더> <sea|land|winter|near ...>
# 처음 배경은 v93 커밋(70257d7)에서 꺼내요. 지금 배경에 다시 돌리면 두 번 겹쳐 그려져서 그래요.
import sys, os, io, subprocess, numpy as np
from PIL import Image, ImageFilter, ImageDraw
R=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))).replace('\\','/')+'/'; O=sys.argv[1].rstrip('/')+'/'; WANT=sys.argv[2:] or ['sea','land','winter','near']
im=lambda f:Image.open(R+f+'.webp').convert('RGBA')
def src(n):   # 처음 그림은 따로 떠 두고 늘 그것에서 만들어요
    f=O+'src_'+n+'.png'
    if not os.path.exists(f): Image.open(io.BytesIO(subprocess.run(['git','-C',R,'show','70257d7:chars/'+n+'.webp'],capture_output=True,check=True).stdout)).convert('RGB').save(f)
    return np.asarray(Image.open(f).convert('RGB')).astype(np.float32)
def samp(a,x,y):
    h,w=a.shape[:2]; x=np.clip(x,0,w-1.001); y=np.clip(y,0,h-1.001); x0=x.astype(int); y0=y.astype(int); fx=(x-x0)[...,None]; fy=(y-y0)[...,None]
    return (a[y0,x0]*(1-fx)+a[y0,x0+1]*fx)*(1-fy)+(a[y0+1,x0]*(1-fx)+a[y0+1,x0+1]*fx)*fy
def put(base,f,w,cx,foot,flip=False,shade=.22):
    s=im(f); s=s.crop(s.getbbox()); s=s.resize((int(w),int(w*s.height/s.width)),Image.LANCZOS)
    if flip: s=s.transpose(Image.FLIP_LEFT_RIGHT)
    if shade:
        sh=Image.new('RGBA',base.size); d=ImageDraw.Draw(sh); d.ellipse([cx-w*.5,foot-w*.1,cx+w*.5,foot+w*.07],fill=(60,40,20,int(255*shade))); base.alpha_composite(sh.filter(ImageFilter.GaussianBlur(max(2,w*.035))))
    L=Image.new('RGBA',base.size); L.paste(s,(int(cx-s.width/2),int(foot-s.height)),s); base.alpha_composite(L)
sm=lambda m:m*m*(3-2*m)
# ── 바다: 지평선을 위로 올리고, 모래 물결은 가까울수록 크게
def sea():
    a=src('bg_sea_peek'); H,W=1000,1600; h0,h1=652,520
    yy,xx=np.mgrid[0:H,0:W].astype(np.float32); v=np.clip((yy-h1)/(H-h1),0,1); k=.75
    sy=np.where(yy<h1,yy+(h0-h1),h0+(H-1-h0)*v*(1+k)/(1+k*v)); sx=W/2+(xx-W/2)/np.where(yy<h1,1,1+.55*v)
    o=samp(a,sx,sy); Y,X=np.mgrid[0:150,0:W]
    m=np.maximum(np.clip((84-Y)/40,0,1),np.clip((46-np.hypot(X-1498,Y-70))/7,0,1))   # 맨 위 물결 빛과 큰 방울만 제자리에
    m=sm(m)[...,None]; o[:150]=o[:150]*(1-m)+a[:150]*m
    B=Image.fromarray(o.clip(0,255).astype('uint8')).convert('RGBA')
    for f,w,x,y,fl in [('chars/p_rock',250,60,585,0),('chars/p_weed',150,196,560,1),('chars/p_coral',170,300,556,0),('chars/p_rock',270,1530,588,1),('chars/p_coral',190,1384,566,1),('chars/p_weed',150,1272,556,0)]: put(B,f,w,x,y,fl)
    B.convert('RGB').save(O+'bg_sea_peek.webp',quality=88,method=6)
# ── 들판·눈밭: 저 멀리 언덕까지 좁아지며 굽이지는 길
def road(n,hy,col,edge,k):
    a=src(n); H,W=1000,1600; yy,xx=np.mgrid[0:H,0:W].astype(np.float32); y0=hy*H
    s=np.clip((yy-y0)/(H-y0),1e-4,1); z=1/np.maximum(s,.03)   # s: 0 지평선 → 1 코앞, z: 거리
    K=np.interp(s[:,0],[0,.08,.2,.42,.68,1],[.512,.508,.5,.575,.565,.42]); P=np.pad(K,150,mode='edge'); g1=np.exp(-.5*(np.arange(-150,151)/46.)**2)
    cx=(W*np.convolve(P,g1/g1.sum(),'valid'))[:,None]; hw=W*(.145*s+.0085)   # 완만하게 굽이지다가 언덕 너머로 곧게. 맨 끝도 바늘처럼 뾰족해지지 않게
    d=(np.abs(xx-cx)-hw)/np.maximum(1.6,20*s); m=sm(np.clip(.5-d,0,1)); start=np.clip((yy-y0-3)/10,0,1); m*=start
    rim=np.exp(-((d-.2)/.9)**2)*start*.55
    rng=np.random.default_rng(5); g=Image.fromarray((rng.random((H,W))*255).astype('uint8')).filter(ImageFilter.GaussianBlur(2.2)); g=np.asarray(g).astype(np.float32); g=(g-g.mean())/g.std()
    c=np.array(col,dtype=np.float32)*(.93+.09*s[...,None])*(1+(.004 if 'winter' in n else .014)*g[...,None]*np.clip(s*2,0,1)[...,None]); c=c*(1-.09*np.exp(-((d+1.0)/1.6)**2)[...,None])
    o=a*(1-rim[...,None])+np.array(edge,dtype=np.float32)*rim[...,None]; mm=(m*k)[...,None]; o=o*(1-mm)+c*mm
    Image.fromarray(o.clip(0,255).astype('uint8')).save(O+n+'.webp',quality=88,method=6)
# ── 화면 바로 앞(코앞)에 걸치는 풀·산호·눈더미. 가까워서 살짝 흐려요. 오른쪽은 뒤집어 써요
def near(items,name,blur=2.6):
    B=Image.new('RGBA',(760,620)); [put(B,*i) for i in items]
    a=np.asarray(B).astype(np.float32); al=a[...,3:]/255
    a=np.asarray(Image.fromarray(np.dstack([a[...,:3]*al,a[...,3:]]).clip(0,255).astype('uint8'),'RGBA').filter(ImageFilter.GaussianBlur(blur))).astype(np.float32).copy()
    al=np.maximum(a[...,3:]/255,1e-3); a[...,:3]=a[...,:3]/al*.95; Image.fromarray(a.clip(0,255).astype('uint8'),'RGBA').save(O+name+'.webp',quality=82,method=6)
if 'sea' in WANT: sea()
if 'land' in WANT: road('bg_land_peek',.434,(255,228,172),(116,178,26),.97)
if 'winter' in WANT: road('bg_land_winter_peek',.468,(219,233,255),(255,255,255),.9)
if 'near' in WANT:
    near([('chars/p_weed',430,170,560,0,0),('chars/p_coral',420,420,650,0,0),('chars/p_rock',430,90,700,1,0)],'pk_near_sea')
    near([('train/img/tn_fern',560,150,560,0,0),('chars/l_flowers',470,380,730,0,0),('chars/l_bush',460,40,760,0,0)],'pk_near_land')
    near([('train/img/tn_snowtree',420,150,560,0,0),('world/art/sn_mound',1180,60,650,0,0),('world/art/sn_mound',760,330,660,1,0)],'pk_near_snow')

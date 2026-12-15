"""v74 outdoor acceptance: Python 3 + Playwright/Chromium, no real camera/mic.
python tools/check_v74.py --shots .claude/v74/shots
Optional --upgrade-from PATH provides the exact previous v73 worktree.
"""
import argparse
import contextlib
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
import subprocess
from threading import Thread
import time
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
BASE='68fd6b3bc85d094d323593a132e75e35c11b0960'
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--shots',type=Path)
parser.add_argument('--upgrade-from',type=Path)
parser.add_argument('--quick',action='store_true')
parser.add_argument('--portrait',action='store_true')
args=parser.parse_args()
if args.shots:args.shots.mkdir(parents=True,exist_ok=True)
serving=ROOT
errors=[]
class Site(SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
    def handle(self):
        with contextlib.suppress(ConnectionError,BrokenPipeError):super().handle()
    def do_GET(self):
        path=urlsplit(self.path).path
        if path=='/favicon.ico':self.send_response(204);self.end_headers();return
        if not re.fullmatch(r'/(?:index\.html|sw\.js|manifest\.json|(?:chars|music|voice|icons)/[a-zA-Z0-9_./-]+)?',path) or '..' in path:
            self.send_error(404);return
        self.directory=str(serving)
        super().do_GET()
class Server(ThreadingHTTPServer):
    request_queue_size=128
server=Server(('127.0.0.1',0),Site)
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'

def stage(pg,name,timeout=12500):
    pg.wait_for_function('name=>BA.stage===name',arg=name,timeout=timeout)
def shot(pg,name):
    if args.shots:pg.screenshot(path=args.shots/(name+'.png'))

def context(b,w,h):
    ctx=b.new_context(viewport={'width':w,'height':h},has_touch=True,is_mobile=True,service_workers='allow')
    ctx.route('https://fonts.googleapis.com/**',lambda r:r.fulfill(status=200,body='',content_type='text/css'))
    pg=ctx.new_page();pg.set_default_timeout(8000)
    pg.add_init_script("""window.__xmas=false;window.__winter=false;window.__sur=false;
    window.__music=[];const play=HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play=function(){__music.push(this.src);return play.call(this)};
    navigator.mediaDevices.getUserMedia=async()=>{throw new Error('test: no device input')};""")
    pg.on('pageerror',lambda e:errors.append(str(e)))
    pg.on('response',lambda r:errors.append((r.status,r.url)) if r.status>=400 else None)
    pg.on('console',lambda m:errors.append(m.text) if m.type=='error' and 'net::ERR_INTERNET_DISCONNECTED' not in m.text else None)
    pg.goto(url)
    return ctx,pg

def ready(pg,v='v74',remove=None,timeout=80):
    key='yuju-'+v
    start=time.monotonic()
    while time.monotonic()-start<timeout:
        try:
            s=pg.evaluate("""async key=>{
                const keys=await caches.keys();
                const len=async name=>keys.includes(name)?(await(await caches.open(name)).keys()).length:0;
                return [document.querySelector('#ver')?.textContent,navigator.serviceWorker.controller?.state,keys,await len(key),await len('yuju-voice-g5')];
            }""",key)
            if s[0]==v and s[1]=='activated' and s[3]>=344 and s[4]==1846 and (not remove or remove not in s[2]):return s
        except Exception as e:
            if not any(m in str(e) for m in ('Execution context was destroyed','Cannot find context')): raise
        pg.wait_for_timeout(250)
    raise AssertionError(('offline install timed out',v,locals().get('s')))

def zone(pg,x=.5,y=.46):
    return pg.evaluate("""([u,v])=>{
      const r=BA.cv.getBoundingClientRect(),N=BA.N;
      let best=1e9,p=null;
      for(let y=8;y<N-8;y+=3)for(let x=8;x<N-8;x+=3){
        if(BA.alpha[y*N+x]<230)continue;
        const nx=x/N,ny=y/N,d=(nx-u)**2+(ny-v)**2;
        if(d>=best)continue;
        const pt=[r.left+nx*r.width,r.top+ny*r.height];
        if(!document.elementFromPoint(...pt)?.closest('#baF'))continue;
        p=[...pt,nx,ny];best=d;
      }
      return p;
    }""",[x,y])

def point(pg,selector,minsize=0):
    loc=pg.locator(selector).first;r=loc.bounding_box();assert r,selector
    w,h=pg.viewport_size.values()
    assert min(r['width'],r['height'])>=minsize,(selector,r)
    assert r['x']>=-1 and r['y']>=-1 and r['x']+r['width']<=w+1 and r['y']+r['height']<=h+1,(selector,r)
    p=[r['x']+r['width']/2,r['y']+r['height']/2]
    assert loc.evaluate('(b,p)=>b.contains(document.elementFromPoint(...p))',p),(selector,p)
    return p

def wet_point(pg,side):
    return pg.evaluate("""side=>{
      const r=$('baProp').getBoundingClientRect();
      for(const y of [.64,.75,.85,.56])for(const x of (side==='left'?[.23,.18,.28]:[.77,.83,.72])){
        const p=[r.x+x*r.width,r.y+y*r.height];
        if(document.elementFromPoint(...p)===$('baProp'))return p;
      }
    }""",side)

def touch(c,kind,xy=None):
    c.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[] if xy is None else [{'x':xy[0],'y':xy[1],'id':4}]})

def swipe(c,a,b,steps=12,end='touchEnd'):
    touch(c,'touchStart',a)
    for n in range(1,steps+1):touch(c,'touchMove',[a[i]+(b[i]-a[i])*n/steps for i in range(2)])
    touch(c,end)

def near_alpha(pg,p):
    return pg.evaluate("""([u,v])=>{
      const q=BA.mask.getContext('2d'),N=BA.N,x=Math.floor(u*N),y=Math.floor(v*N);
      const data=q.getImageData(x-8,y-8,17,17).data;
      return [...data].filter((b,i)=>i%4===3&&b>95).length;
    }""",p[2:])

def ncolors(pg):
    return pg.evaluate("""()=>{const w=BA.mask.getContext('2d').getImageData(0,0,BA.N,BA.N).data;
      const palette=[[236,52,52],[245,196,0],[19,168,240],[72,199,116]],n=[0,0,0,0];
      for(let i=0;i<w.length;i+=4)if(w[i+3]>220)for(let j=0;j<4;j++){
        const c=palette[j];
        if(Math.abs(w[i]-c[0])+Math.abs(w[i+1]-c[1])+Math.abs(w[i+2]-c[2])<6)n[j]++;
      }
      return n;
    }""")

def open_yard(pg,kind):
    pg.tap('#goBath')
    stage(pg,'pick')
    suffix='ba_puddle.webp' if kind=='mud' else 'ba_paints.webp'
    pg.tap(f'#baArea .chz:has(img[src$="{suffix}"])')
    stage(pg,'play')
    assert pg.evaluate('BA.taps===0&&baCount()===0')
    assert pg.locator('#ba74Bath').is_hidden()
    return pg.context.new_cdp_session(pg)

def mud(pg,w):
    c=open_yard(pg,'mud')
    for u,v in [(.48,.36),(.55,.53),(.43,.62)]:
        p=zone(pg,u,v);before=near_alpha(pg,p)
        pg.touchscreen.tap(*p[:2])
        pg.wait_for_timeout(930)
        assert near_alpha(pg,p)>before,(p,before)
    pg.wait_for_timeout(1500)
    assert pg.evaluate("BA.stage==='play'&&BA.taps===3")
    dst=zone(pg,.67,.48);src=wet_point(pg,'left')
    before=near_alpha(pg,dst)
    swipe(c,src,dst)
    pg.wait_for_timeout(940)
    assert near_alpha(pg,dst)>before,(dst,before)
    # Real horizontal scrubbing and repeated taps are distinct inputs.
    left,right=wet_point(pg,'left'),wet_point(pg,'right')
    assert left and right
    count=pg.evaluate('BA.taps')
    swipe(c,left,right)
    pg.wait_for_timeout(600)
    assert pg.evaluate('BA.taps')>count
    for i in range(7):
        if pg.locator('.ba74-frog').count():break
        pg.touchscreen.tap(*wet_point(pg,'left'));pg.wait_for_timeout(275)
    pg.wait_for_timeout(400)
    count=pg.evaluate('BA.taps');a=pg.evaluate('baCount()')
    pg.touchscreen.tap(*point(pg,'.ba74-frog',48));pg.wait_for_timeout(900)
    assert pg.evaluate('BA.taps')==count+1 and pg.evaluate('baCount()')>=a
    assert pg.evaluate("BA.stage==='play'")
    print('mud precise tap/throw, swipe, frog bonus, no three-tap exit',w,flush=True)
    shot(pg,f'v74-mud-{w}')

def paint(pg,w):
    c=open_yard(pg,'paint')
    assert pg.locator('#ba74Palette button').count()==4
    for k,yo in enumerate([.32,.41,.50,.62]):
        sel=f'#ba74Palette button:nth-child({k+1})'
        pg.touchscreen.tap(*point(pg,sel,48))
        assert pg.locator(sel).get_attribute('aria-pressed')=='true'
        lo=zone(pg,.34,yo);hi=zone(pg,.66,yo)
        pg.wait_for_timeout(95)
        touch(c,'touchStart',lo)
        for n in range(1,8):touch(c,'touchMove',[lo[i]+(hi[i]-lo[i])*n/8 for i in range(2)])
        assert ncolors(pg)[k]>70,(w,k,ncolors(pg))
        touch(c,'touchEnd')
        pg.wait_for_timeout(330)
    dst=zone(pg,.5,.73)
    n0=ncolors(pg)[3];a=near_alpha(pg,dst)
    touch(c,'touchStart',dst);touch(c,'touchCancel')
    assert ncolors(pg)[3]==n0 and near_alpha(pg,dst)==a
    pg.touchscreen.tap(*dst[:2]);pg.wait_for_timeout(410)
    assert ncolors(pg)[3]>n0 and near_alpha(pg,dst)>a
    assert min(ncolors(pg))>70,(w,ncolors(pg))
    # Overlap a new contrasting stroke across existing colors.
    pg.tap('#ba74Palette button:nth-child(2)')
    assert pg.locator('#ba74Palette button:nth-child(2)').get_attribute('aria-pressed')=='true'
    pg.wait_for_timeout(560)
    lo=zone(pg,.52,.32);hi=zone(pg,.52,.70)
    n=ncolors(pg)[1];taps=pg.evaluate('BA.taps')
    assert hi[1]-lo[1]>20,(lo,hi)
    swipe(c,lo,hi);pg.wait_for_timeout(330)
    assert pg.evaluate('BA.taps')==taps+1 and ncolors(pg)[1]>n,(w,lo,hi,n,ncolors(pg),taps,pg.evaluate('BA.taps'))
    assert pg.evaluate("BA.stage==='play'")
    print('paint exact colors, mid-gesture pixels, stamp, overlap, canceled tap',w,ncolors(pg),flush=True)
    shot(pg,f'v74-paint-{w}')
    if w==1280:
        pg.evaluate("""()=>{window.originalPaint=BA.mask;window.originalRaster=BA.mask.toDataURL();}""")
        for x,y in [(390,844),(1280,800)]:
            before=pg.evaluate('BA.gen');pg.set_viewport_size({'width':x,'height':y})
            pg.wait_for_function("g=>BA.gen>g&&BA.stage==='play'",arg=before,timeout=9000)
            assert pg.evaluate("BA.mask===window.originalPaint&&BA.mask.toDataURL()===window.originalRaster&&BA.kind==='paint'")
            assert pg.locator('#ba74Palette [aria-pressed=true]').inner_text()=='노랑'
            point(pg,'#ba74Bath',72)
        print('yard rotation keeps exact pixels, selected paint and bath button',flush=True)

def scrub(pg,mode):
    c=pg.context.new_cdp_session(pg)
    for _ in range(3):
        for y in [.14,.27,.40,.53,.66,.77]:
            if pg.evaluate('BA.stage')!=mode:return
            f=pg.locator('#baF canvas').bounding_box()
            x=f['x'];r=f['width'];yy=f['y']+f['height']*y
            swipe(c,[x+r*.08,yy],[x+r*.92,yy],18)
            pg.wait_for_timeout(230)

def tub(pg,kind,w,sleep=False):
    pg.wait_for_selector('#ba74Bath')
    target=point(pg,'#ba74Bath',72)
    pg.wait_for_timeout(400) # Confirm settled last paint/throw, not an artificial mask write.
    dirty=pg.evaluate("""()=> {
      window.savedMask=BA.mask;window.beforeWater=savedMask.getContext('2d').getImageData(0,0,BA.N,BA.N).data;
      window.beforeCanvas=BA.cx.getImageData(0,0,BA.N,BA.N).data;return baCount();
    }""")
    assert dirty>100,(kind,dirty)
    pg.touchscreen.tap(*target)
    stage(pg,'go')
    stage(pg,'bomb')
    cmp="""()=>{const a=BA.mask.getContext('2d').getImageData(0,0,BA.N,BA.N).data;
      const b=BA.cx.getImageData(0,0,BA.N,BA.N).data;
      return BA.mask===window.savedMask&&a.length===window.beforeWater.length&&a.every((v,i)=>v===window.beforeWater[i])&&b.every((v,i)=>v===window.beforeCanvas[i]);}"""
    assert pg.evaluate(cmp),kind
    assert not pg.locator('#ba74Bath,#ba74Palette,.ba74-fx,.ba74-frog').count()
    assert pg.evaluate('baCount()')==dirty
    shot(pg,f'v74-{kind}-tub-{w}')
    pg.tap('#baArea .chz')
    stage(pg,'rub')
    assert pg.evaluate(cmp)
    scrub(pg,'rub')
    stage(pg,'rinse')
    clean=pg.evaluate('baCount()')
    assert clean<dirty*.13,(dirty,clean)
    pg.touchscreen.tap(*point(pg,'#baShow'))
    stage(pg,'done')
    stage(pg,'dry')
    if sleep:
        scrub(pg,'dry');stage(pg,'sleep')
        for i in range(3):
            pg.touchscreen.tap(*point(pg,'.babed'));pg.wait_for_timeout(350)
        stage(pg,'night')
        stage(pg,'morning',24000)
        pg.touchscreen.tap(*point(pg,'.babed'))
        stage(pg,'wake')
    print('bathtub canvas+mask byte-identical, original wash',kind,w,dirty,'→',clean,flush=True)
    pg.tap('#baBack')
    assert pg.locator('#home').is_visible()

def audit():
    def git(*args):return subprocess.check_output(['git',*args],cwd=ROOT)
    assert not git('diff',BASE,'--','chars','voice','music','manifest.json','icons')
    old=git('show',BASE+':sw.js').decode('utf8').replace('\r\n','\n')
    assert (ROOT/'sw.js').read_text(encoding='utf8')==old.replace("const VERSION = 'yuju-v73';","const VERSION = 'yuju-v74';")
    html_old=git('show',BASE+':index.html').decode('utf8').replace('\r\n','\n')
    html_new=(ROOT/'index.html').read_text(encoding='utf8')
    for marker in ['<section id="home"','function baProg','function baBombs','function baWaterToys','function baRub','function baShower','function baSleep','function baMorning','function baWake']:
        if marker=='<section id="home"':
            pattern=r'<section id="home".*?</section>'
        elif marker=='function baProg':
            continue
        else:
            pattern=marker+r'\b.*?(?=\n(?:function |const |let |/\*))'
        assert re.search(pattern,html_old,re.S).group()==re.search(pattern,html_new,re.S).group(),marker
    assert html_old.split("/* ================= 목욕 놀이:")[0].count("const APP_VERSION='v73';")==1
    print('v73 assets/manifest and original bath/home functions unchanged; SW version only',flush=True)

with sync_playwright() as p:
    b=p.chromium.launch(args=['--mute-audio','--disable-background-networking'])
    if args.upgrade_from:
        serving=args.upgrade_from.resolve()
        cx,pg=context(b,390,844)
        ready(pg,'v73')
        pg.reload();assert pg.locator('#ver').inner_text()=='v73'
        serving=ROOT
        pg.evaluate("async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update();}")
        s=ready(pg,'v74','yuju-v73')
        assert 'yuju-v73' not in s[2]
        cx.set_offline(True);pg.reload();pg.tap('#goBath')
        stage(pg,'pick');assert pg.locator('#ver').inner_text()=='v74'
        cx.close()
        print('v73 → v74 updated and offline reopened, exact original Google voices',s[3:5],flush=True)
    for w,h in ([(390,844)] if args.portrait else [(1280,800)] if args.quick else [(1280,800),(390,844)]):
        cx,pg=context(b,w,h)
        s=ready(pg)
        cx.set_offline(True);pg.reload()
        assert pg.locator('#ver').inner_text()=='v74'
        for kind,f in [('mud',mud),('paint',paint)]:
            f(pg,w)
            tub(pg,kind,w,sleep=w==1280 and kind=='paint' and not args.quick)
        assert pg.evaluate("__music.some(x=>x.includes('/voice/g5/'))")
        print('cache',s[3:5],'errors',errors,flush=True)
        assert not errors,errors
        cx.close()
    b.close()
server.shutdown()
audit()

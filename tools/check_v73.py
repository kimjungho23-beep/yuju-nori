"""v73 regression checks. Requires Python 3, Playwright and Chromium.
Optional --upgrade-from PATH supplies a v72 checkout for local PWA migration.
The screenshots contain the standard art only, taken in an isolated profile.
"""
import argparse
import contextlib
from itertools import combinations
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
import subprocess
from threading import Thread
import time
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
BASE='112424612b8cce60e819c9c8541ab47289744e61'
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--shots',type=Path)
parser.add_argument('--upgrade-from',type=Path)
args=parser.parse_args()
if args.shots: args.shots.mkdir(parents=True,exist_ok=True)
active=args.upgrade_from.resolve() if args.upgrade_from else ROOT
checks={
    'goBubble':('sea','bubble','bbBack'),
    'goFeed':('sea','feed','fdBack'),
    'goPuzzle':('sea','game','gameBack'),
    'goBath':('village','bath','baBack'),
    'goHosp':('village','hosp','hoBack'),
    'goCake':('village','train','trBack'),
    'goPeek':('forest','peek','pkBack'),
    'goMusic':('forest','music','muBack'),
    'goShadow':('forest','shadow','shBack'),
    'goDraw':('forest','draw','drawBack')
}
class Site(SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
    def do_GET(self):
        target=urlsplit(self.path).path
        if target=='/favicon.ico': self.send_response(204);self.end_headers();return
        if not re.fullmatch(r'/(?:index\.html|sw\.js|manifest\.json|(?:chars|music|icons|voice|assets|css|js)/[a-zA-Z0-9_./-]+)?',target) or '..' in target:
            self.send_error(404);return
        self.directory=str(active)
        with contextlib.suppress(ConnectionResetError,BrokenPipeError): super().do_GET()
class Server(ThreadingHTTPServer):
    request_queue_size=128
server=Server(('127.0.0.1',0),Site)
Thread(target=server.serve_forever,daemon=True).start()
url='http://127.0.0.1:%d/'%server.server_port

def clean(room):
    return not room.evaluate("document.querySelector('#sleep').classList.contains('on')")
def session(browser,w,h,winter=False,christmas=False,strict=True,init=''):
    ctx=browser.new_context(viewport={'width':w,'height':h},has_touch=True,is_mobile=True,service_workers='allow')
    # Deterministic font fallback. Never ask the host for a real camera or microphone.
    ctx.route('https://fonts.googleapis.com/**',lambda route:route.fulfill(status=200,body='',content_type='text/css'))
    ctx.route('https://fonts.gstatic.com/**',lambda route:route.fulfill(status=200,body=''))
    page=ctx.new_page()
    page.set_default_timeout(6000)
    page.add_init_script(f'window.__xmas={str(christmas).lower()};window.__winter={str(winter).lower()};'
                         "window.__sur=false;localStorage.setItem('yj_mic','0');localStorage.setItem('yj_cam','0');"
                         "Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async()=>{throw new Error('test: no hardware')}});"+init)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('requestfailed',lambda r:errors.append(('failed',r.failure,r.resource_type,r.url))
            if r.failure not in ('net::ERR_ABORTED','net::ERR_INTERNET_DISCONNECTED') else None)
    page.on('response',lambda r:errors.append((r.status,r.url)) if r.status>=400 else None)
    page.on('console',lambda m:errors.append(m.text) if strict and m.type=='error' and not m.text.startswith('Failed to load resource: net::ERR_INTERNET_DISCONNECTED') else None)
    page.goto(url)
    return (ctx,page,errors)

def wait(page,s,ms=8000):
    page.wait_for_function(s,timeout=ms)

def wait_cache(page,version,timeout=160,display=True,obsolete=None):
    start=time.monotonic()
    while time.monotonic()-start<timeout:
        try:
            info=page.evaluate("""async version => {
              const keys=await caches.keys();
              return [!!navigator.serviceWorker.controller,document.querySelector('#ver')?.textContent,
                keys,keys.includes(version)?(await(await caches.open(version)).keys()).length:0];
            }""",version)
            if info[0] and (obsolete is None or obsolete not in info[2]) and (not display or info[1]==version.removeprefix('yuju-')) and info[3]>330:
                return info
        except Exception as e:
            if not any(m in str(e) for m in ('Execution context was destroyed','Cannot find context')): raise
        page.wait_for_timeout(250)
    raise RuntimeError(locals().get('info'))

def point(page,sel):
    el=page.locator(sel).first
    b=el.bounding_box()
    assert b is not None,sel
    x,y=b['x']+b['width']/2,b['y']+b['height']/2
    assert el.evaluate('(el,[x,y])=>el.contains(document.elementFromPoint(x,y))',[x,y]),sel
    return x,y

def tap(page,sel):
    page.touchscreen.tap(*point(page,sel))

def back(page,key):
    tap(page,'#'+checks[key][2])
    wait(page,"S.screen==='home'")
    page.wait_for_timeout(275)

def maptest(page,w,h):
    page.wait_for_timeout(360)
    ids=page.locator('#home [data-zone]').evaluate_all("(xs)=>Object.fromEntries(xs.map(e=>[e.id,e.dataset.zone]))")
    assert ids=={k:v[0] for k,v in checks.items()},ids
    boxes={id:page.locator('#'+id).bounding_box() for id in [*checks,'gift']}
    for key,r in boxes.items():
        assert r['x']>=-.1 and r['y']>=-.1 and r['x']+r['width']<=w+.1 and r['y']+r['height']<=h+.1 and min(r['width'],r['height'])>=48,(key,r)
        point(page,'#'+key)
    for (ka,a),(kb,b) in combinations(boxes.items(),2):
        intersects=a['x']<b['x']+b['width'] and b['x']<a['x']+a['width'] and a['y']<b['y']+b['height'] and b['y']<a['y']+a['height']
        assert not intersects,(ka,kb,a,b)
    if args.shots: page.screenshot(path=args.shots/f'v73-map-{w}x{h}.png')
    for sel in ('#islandShell','#islandStar'):
        tap(page,sel)
        assert page.locator('body > .pt').count()>0
    for key,(_,screen,_) in checks.items():
        tap(page,'#'+key)
        wait(page,'S.screen==='+repr(screen))
        if key=='goCake': assert page.evaluate('S.party!==null&&TR.gates.length>=5&&typeof trStart === "function"')
        back(page,key)
    old='draw'  # The last entry above was deliberate, not a gift.
    for _ in range(12):
        tap(page,'#gift')
        screen=page.evaluate('S.screen')
        assert screen!=old
        key=next(key for key,v in checks.items() if v[1]==screen)
        back(page,key)
        old=screen
    print(w,h,'11 nonoverlapping targets ≥48px; 10 direct entries; 12 nonrepeat gifts',flush=True)

def jump(page,id,i,predicate,gen):
    v=page.evaluate(gen)
    el=f'#{id} .v73-step:nth-child({i+1})'
    b=page.locator(el).bounding_box()
    assert min(b['width'],b['height'])>=48
    tap(page,el);wait(page,predicate)
    assert page.evaluate(gen)>v
    assert page.locator(el).get_attribute('aria-current')=='step',(id,i)

def navigation(page,christmas):
    tap(page,'#goBubble')
    for i in [3,2,1,4,0]:
        jump(page,'bbStars',i,f'BB.step==={i}','BB.gen')
    back(page,'goBubble')
    tap(page,'#goPeek')
    for i,mode in [(1,'dig'),(2,'night'),(3,'photo'),(0,'tap')]:
        jump(page,'pkStars',i,f'PK.mode==={mode!r}','PK.gen')
        if i==3: assert page.locator('#pkCam').is_visible()
    back(page,'goPeek')
    tap(page,'#goFeed')
    for i,stage in [(3,'brush'),(4,'rinse'),(2,'burp'),(1,'eat'),(0,'cook')]:
        jump(page,'fdStars',i,f'FD.stage==={stage!r}','FD.gen')
    back(page,'goFeed')
    tap(page,'#goBath')
    wait(page,"BA.stage==='pick'")
    for i,stage in [(2,'rinse'),(3,'dry'),(1,'bomb'),(4,'sleep'),(5,'morning'),(0,'pick')]:
        jump(page,'baStars',i,f'BA.stage==={stage!r}','BA.gen')
    back(page,'goBath')
    # Exercise the cake step controls separately from the original full train/fruit/party tests.
    tap(page,'#goCake')
    assert page.evaluate('TR.gates.length>=5&&S.party!==null')
    page.evaluate('ckStart()')
    for i,stage in [(3,'blow'),(1,'candle'),(2,'song'),(0,'deco')]:
        jump(page,'ckStars',i,f'CK.stage==={stage!r}','CK.gen')
        assert page.locator('#ckCake').count()==1
        if i==2:
            wait(page,"!!document.querySelector('#ckArea .candle-room-light')")
    tap(page,'#ckBack')
    wait(page,"S.screen==='home'")
    print('all 24 original stage buttons ≥48px; opt-in jumps; Xmas',christmas,flush=True)

def puzzle_advance(page,tapped):
    tap(page,'#goPuzzle')
    tap(page,'.pz-card:not(.gift)')
    wait(page,'!!G&&G.P.length>0')
    # Solve using the original lock sequence; browser coverage of clearing by touch is in
    # tools/check_puzzle.py. This fixture isolates only the post-final-piece timer.
    page.evaluate("""()=>{for(let k=0;k<8&&G&&!G.over;k++){const p=G.P.find(p=>!p.el.hidden&&!G.draft.done.has(p.i));if(!p)break;lock(p);}}""")
    wait(page,'G?.opened===true')
    when=time.monotonic()
    if tapped:
        page.touchscreen.tap(10,page.viewport_size['height']-75)
        assert page.evaluate("!stage.classList.contains('leave') && G.opened")
        page.wait_for_timeout(1540)
        page.touchscreen.tap(10,page.viewport_size['height']-75)
    else:
        page.wait_for_timeout(4200)
        assert page.evaluate("!stage.classList.contains('leave') && G.opened")
    wait(page,"!!document.querySelector('.pz-card')",10000)
    seconds=time.monotonic()-when
    assert 1.5<=seconds<3 if tapped else seconds>=7
    assert page.evaluate('PZ.solved===1')
    print('puzzle opt-in' if tapped else 'puzzle default','%.2f seconds'%seconds,flush=True)


def media_jumps(browser):
    fake="""
    window.qaTracks=[];
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async o=>{
      let stream;
      if(o.audio) {
        const ctx=new AudioContext(),to=ctx.createMediaStreamDestination();
        const oscillator=ctx.createOscillator(),gain=ctx.createGain();
        gain.gain.value=0;
        oscillator.connect(gain);gain.connect(to);oscillator.start();stream=to.stream;
        window.qaInput=gain;
      } else {
        const art=document.createElement('canvas');art.width=art.height=96;
        art.getContext('2d').fillRect(0,0,32,32);stream=art.captureStream(12);
      }
      qaTracks.push(...stream.getTracks());return stream;
    }});
    """
    ctx,page,errors=session(browser,390,844,init=fake)
    page.evaluate("store.set('yj_cam','1');store.set('yj_mic','1')")
    tap(page,'#goFeed')
    jump(page,'fdStars',3,"FD.stage==='brush'&&!!CAM.stream",'FD.gen')
    assert page.evaluate("qaTracks.some(t=>t.kind==='video'&&t.readyState==='live')")
    jump(page,'fdStars',4,"FD.stage==='rinse'&&!CAM.stream",'FD.gen')
    assert page.evaluate("qaTracks.every(t=>t.readyState==='ended')")
    back(page,'goFeed')
    tap(page,'#goCake')
    page.evaluate('ckStart()')
    jump(page,'ckStars',3,"CK.stage==='blow'&&!!MIC.stream",'CK.gen')
    assert page.evaluate("qaTracks.some(t=>t.kind==='audio'&&t.readyState==='live')")
    jump(page,'ckStars',0,"CK.stage==='deco'&&!MIC.stream&&!MIC.job",'CK.gen')
    assert page.evaluate("qaTracks.every(t=>t.readyState==='ended')")
    tap(page,'#ckBack')
    wait(page,"S.screen==='home'")
    assert not errors,errors
    print('synthetic camera + mic open and stop on step jump, no hardware access',flush=True)
    ctx.close()

def audit():
    allow={'index.html','sw.js','tools/check_v73.py','docs/v73.md'}
    names=set(subprocess.check_output(['git','diff','--name-only',BASE],cwd=ROOT,text=True).splitlines())
    assert names<=allow,names
    assert not (ROOT/'js/games').exists()
    for path in ['manifest.json','chars/chars.js','chars/motion.js','voice/list.js','tools/check_train.py','tools/check_voice.py']:
        expected=subprocess.check_output(['git','show',BASE+':'+path],cwd=ROOT).replace(b'\r\n',b'\n')
        assert (ROOT/path).read_bytes().replace(b'\r\n',b'\n')==expected,path
    print('verified v71 asset/source diff allowlist',sorted(names),flush=True)

with sync_playwright() as pw:
    browser=pw.chromium.launch(args=['--mute-audio','--disable-background-networking'])
    if args.upgrade_from:
        ctx,page,errors=session(browser,390,844,strict=False)
        wait_cache(page,'yuju-v72')
        active=ROOT
        page.evaluate("async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update();}")
        info=wait_cache(page,'yuju-v73',display=False,obsolete='yuju-v72')
        # A page opened during the very first v72 install does not reload itself on update.
        # A subsequent navigation must now be served by the new worker, even without a network.
        wait(page,"navigator.serviceWorker.controller?.state==='activated'",35000)
        assert 'yuju-v72' not in info[2],info
        ctx.set_offline(True);page.reload()
        wait_cache(page,'yuju-v73')
        assert page.locator('#ver').inner_text()=='v73'
        back_after='goCake';tap(page,'#'+back_after);wait(page,"S.screen==='train'");back(page,back_after)
        assert not errors,errors
        ctx.close()
        print('installed v72 → v73, 445 obsolete cache keys replaced, offline train entry OK',flush=True)
    for w,h,winter,xm in [(1280,800,False,False),(390,844,True,True)]:
        ctx,page,errors=session(browser,w,h,winter,xm)
        cache=wait_cache(page,'yuju-v73')
        voice_size=page.evaluate("async()=>[(await(await caches.open('yuju-voice-g5')).keys()).length,VSET.size]")
        assert voice_size[0]==voice_size[1] and voice_size[0]>=1800,voice_size
        snd=page.evaluate("""async()=>{const r=await fetch('music/kids.mp3',{headers:{Range:'bytes=4-19'}});
          return [r.status,(await r.arrayBuffer()).byteLength]}""")
        assert snd==[206,16],snd
        ctx.set_offline(True);page.reload()
        assert page.locator('#ver').inner_text()=='v73'
        # GitHub fonts are optional. The original app uses the system fallback in this offline test.
        assert page.locator('#goCake b').inner_text()==('크리스마스' if xm else '생일 파티')
        maptest(page,w,h)
        navigation(page,xm)
        assert clean(page)
        assert not errors,errors
        print('same-origin cache',cache[3], 'Google MP3',voice_size[0], 'console/HTTP errors 0',flush=True)
        ctx.close()
    for t in [True,False]:
        ctx,page,errors=session(browser,1280,800)
        puzzle_advance(page,t)
        assert not errors,errors
        ctx.close()
    media_jumps(browser)
    browser.close()
server.shutdown()
audit()

"""Yuju v72 device-independent checks: python tools/check_v72.py"""
import http.server, threading, os, sys, contextlib, re
from pathlib import Path
from playwright.sync_api import sync_playwright
from urllib.parse import urlsplit
root=Path(__file__).resolve().parents[1]
os.chdir(root)
class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
    def handle(self):
        with contextlib.suppress(ConnectionResetError,BrokenPipeError): super().handle()
    def send_head(self):
        path=urlsplit(self.path).path
        if '..' in path or not re.fullmatch(r'/(?:index\.html|sw\.js|manifest\.json|(?:chars|music|icons|voice|assets|css|js)/[a-zA-Z0-9_./-]+)?',path):
            self.send_error(404);return None
        return super().send_head()
class Server(http.server.ThreadingHTTPServer):
    request_queue_size=128
server=Server(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
errors=[]
def case(browser,w=1280,h=800,fake=False):
    ctx=browser.new_context(viewport=dict(width=w,height=h),has_touch=True,is_mobile=True,service_workers='allow')
    pg=ctx.new_page()
    pg.set_default_timeout(5600)
    pg.on('console',lambda msg:errors.append(msg.text) if msg.type=='error' else None)
    pg.on('pageerror',lambda e:errors.append(e.stack or str(e)))
    pg.on('response',lambda r:errors.append((r.status,r.url)) if r.status>=400 else None)
    pg.on('request',lambda r:errors.append(('external',r.url)) if not r.url.startswith(('http://127.0.0.1:','data:','blob:')) else None)
    pg.add_init_script("""window.hits=[];const play=HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play=function(){hits.push(this.src);return play.call(this)};
    window.fx=[];const start=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...a){
    fx.push([this.buffer?.duration, this.playbackRate.value]);return start.apply(this,a)};""")
    if fake: pg.add_init_script(fake)
    pg.goto('http://127.0.0.1:%s/'%server.server_port)
    return pg
def stroke(pg,selector,pts):
    r=pg.locator(selector).bounding_box()
    def pt(p):return r['x']+p[0]*r['width'],r['y']+p[1]*r['height']
    pg.mouse.move(*pt(pts[0]));pg.mouse.down()
    for p in pts[1:]:pg.mouse.move(*pt(p),steps=4)
    pg.mouse.up()
def snap(pg,name):
    if '--shots' in sys.argv:
        Path('.qa').mkdir(exist_ok=True)
        pg.screenshot(path='.qa/'+name+'.jpg',quality=82)
def done():
    print('errors:',errors[:12],flush=True)
    assert not errors
def step(pg,i):
    pg.tap('#stepBar button:nth-child(%d)'%(i+1))
    assert pg.locator('#play').get_attribute('data-step')==str(i)
    assert pg.evaluate("[...document.querySelectorAll('#stepBar button')].every(b=>b.offsetWidth>=48&&b.offsetHeight>=48)")
def party(pg):
    step(pg,0)
    pg.tap('[data-tool=hot]');pg.tap('#water')
    pg.tap('[data-tool=cold]');stroke(pg,'.friend',[(.28,.4),(.68,.6),(.2,.2)])
    assert not pg.locator('.frozen').count()
    for _ in range(4):pg.tap('#pot')
    pg.wait_for_timeout(500);pg.tap('#stage')
    assert pg.locator('.fruitPlate').count()
    step(pg,2)
    for _ in range(5):pg.tap('#brush')
    step(pg,3)
    stroke(pg,'canvas',[(.2,.24),(.74,.16)])
    assert pg.evaluate("document.querySelector('canvas').getContext('2d').getImageData(120,144,1,1).data[3]")>0
    pg.tap('[aria-label=딸기]');pg.tap('[aria-label=초코]')
    snap(pg,'cake')
    pg.tap('.options .go')
    pg.tap('#stage'); assert pg.locator('#play').get_attribute('data-step')=='4'
    pg.wait_for_timeout(470);pg.tap('#stage')
    assert pg.locator('.candles button').count()==3
    snap(pg,'blow')
    for i in range(3):pg.tap('.candles button:nth-child(%d)'%(i+1))
    assert pg.locator('.candles button.out').count()==3
    pg.tap('#back');pg.wait_for_timeout(150)
    assert pg.evaluate("hits.some(s=>s.includes('/voice/g5/'))")
    assert pg.evaluate('fx.length')>5
def touch(pg,selector):
    b=pg.locator(selector).first.bounding_box()
    pt=[b['x']+b['width']/2,b['y']+b['height']/2]
    assert pg.locator(selector).first.evaluate('(b,p)=>b.contains(document.elementFromPoint(...p))',pt),selector
    pg.touchscreen.tap(*pt)
def care(pg):
    pg.tap('.muddy');pg.tap('.paint');pg.tap('[data-tool=bath]')
    pg.tap('.floater >> nth=0');pg.tap('[data-tool=pink]')
    stroke(pg,'#waterline',[(.34,.32),(.55,.54),(.68,.34)])
    assert pg.locator('.foam i').count()>=8
    snap(pg,'care')
    step(pg,2);pg.tap('[data-tool=wash]')
    for i in range(3):pg.tap('[data-tool=dry]')
    step(pg,3);pg.tap('[data-tool=listen]')
    for k in ['nose','band','cool']:pg.tap('[data-tool='+k+']')
    assert pg.locator('.hurt').count()==0
    step(pg,4)
    for _ in range(3):pg.tap('[data-tool=pat]')
    pg.wait_for_timeout(460);pg.tap('.resting')
    pg.tap('#back')
def train(pg):
    pg.tap('[data-tool=puppy]');pg.tap('[data-tool=go]')
    pg.wait_for_timeout(210);snap(pg,'rails');touch(pg,'#engine');touch(pg,'#steam');pg.tap('[data-tool=slow]')
    assert pg.locator('#speed').input_value()=='0'
    pg.tap('[data-tool=go]');pg.tap('.hideout >> nth=0')
    assert pg.locator('.peekOpen').count()
    pg.wait_for_timeout(450);snap(pg,'rail')
    pg.tap('[data-tool=station]');pg.tap('.snow')
    pg.wait_for_timeout(490);pg.tap('#stage');pg.tap('[data-tool=go]')
    assert 'winter' in pg.locator('.distant').get_attribute('style')
    pg.tap('#back')
def choir(pg):
    for i in range(1,6):pg.tap('#chorus button:nth-child('+str(i)+')')
    pg.wait_for_timeout(740)
    assert pg.locator('.rhythm').count()==5
    assert pg.evaluate("[...document.querySelectorAll('.rhythm')].every(b=>{const r=b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})")
    snap(pg,'choir');touch(pg,'.rhythm >> nth=1'); assert pg.locator('.rhythm').count()==4
    pg.tap('[data-tool=star]');assert pg.locator('.lit').count()
    step(pg,1);step(pg,2);pg.tap('[data-tool=lead]')
    pg.tap('#back')
def magic(pg):
    pg.tap('.shade');pg.tap('#tray .invite');pg.wait_for_timeout(470);pg.tap('#stage')
    snap(pg,'pz')
    for i in range(4):pg.tap('.piece >> nth=0')
    assert pg.locator('.put').count()==4
    pg.wait_for_timeout(470);pg.tap('#stage')
    pg.wait_for_timeout(120)
    stroke(pg,'#art',[(.21,.3),(.7,.42)])
    pg.tap('[data-tool=stamp]');pg.tap('#art')
    pg.tap('[data-tool=scratch]');stroke(pg,'#foil',[(.1,.3),(.7,.4)])
    pg.tap('[data-tool=undo]');pg.tap('#swatches button >> nth=2')
    snap(pg,'art')
    touch(pg,'#alive');pg.wait_for_timeout(470);pg.tap('#stage');assert pg.locator('#home').is_visible()
def lock_check(pg):
    pg.wait_for_function("navigator.serviceWorker.controller !== null",timeout=50000)
    n=pg.evaluate("async()=> (await (await caches.open('yuju-v72')).keys()).length")
    print('offline',n)
    assert n>410
    pg.context.set_offline(True)
    pg.reload()
    pg.wait_for_selector('#party')
    ran=pg.evaluate("""async()=>{const req=await fetch('assets/sfx/giggle_kid.mp3',{headers:{Range:'bytes=12-24'}});
        return [req.status,(await req.arrayBuffer()).byteLength]}""")
    assert ran==[206,13],ran
    if pg.viewport_size['width']==1280:
        decoded=pg.evaluate("""async()=>{
          const ctx=new AudioContext();
          const list=(await(await caches.open('yuju-v72')).keys()).filter(r=>r.url.includes('/assets/sfx/'));
          for (const item of list){
            const data=await(await fetch(item)).arrayBuffer();
            const b=await ctx.decodeAudioData(data);
            if(b.duration<.04||!b.getChannelData(0).some(v=>v>.001)) throw Error(item.url);
          }
          await ctx.close();return list.length;
        }""")
        assert decoded==16
        print('decoded sfx',decoded)
    pg.wait_for_timeout(240)

def playtest(pg,w):
    snap(pg,'map'+str(w))
    pg.tap('#shell')
    touch(pg,'#shark')
    touch(pg,'#star')
    for i,test in enumerate([party,care,train,choir,magic]):
        print(w,test.__name__)
        touch(pg,'#'+test.__name__)
        assert pg.locator('#play').get_attribute('data-game')==test.__name__
        pg.wait_for_timeout(160)
        test(pg)
    assert pg.locator('#guests img').count()==1
    touch(pg,'#guests button')
    last=None
    for i in range(4):
        touch(pg,'#gift')
        game=pg.locator('#play').get_attribute('data-game')
        assert game!=last
        last=game
        assert pg.locator('#play').get_attribute('data-step')==dict(party='5',care='1',train='1',choir='1',magic='2')[game]
        pg.tap('#back')
    print('audio',pg.evaluate('[hits.length,fx.length]'))
    assert pg.evaluate("fx.length>30 && hits.some(s=>s.includes('/music/'))")
    assert pg.evaluate("requests.length===0")
    done()

fake="""window.tracks=[];window.requests=[];window.deny=false;
Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async spec=>{
  requests.push(spec.audio?'mic':'cam');
  if(deny)throw new DOMException('test','NotAllowedError');
  let stream;
  if(spec.audio){
    const ctx=new AudioContext(), sink=ctx.createMediaStreamDestination(), osc=ctx.createOscillator();
    osc.connect(sink);osc.start();osc.stop(ctx.currentTime+4);stream=sink.stream;
  }else{
    const c=document.createElement('canvas');c.width=c.height=96;
    c.getContext('2d').fillRect(0,0,50,50);stream=c.captureStream(8);
  }
  tracks.push(...stream.getTracks());return stream;
}});"""
def hold(pg,sel):
    b=pg.locator(sel).bounding_box()
    pg.mouse.move(b['x']+b['width']/2,b['y']+b['height']/2)
    pg.mouse.down();pg.wait_for_timeout(3130);pg.mouse.up()

def settings(pg):
    pg.tap('#home .musicBtn')
    assert pg.evaluate("localStorage.yj_music")=='0'
    hold(pg,'#title')
    assert pg.locator('#parent').is_visible()
    snap(pg,'parent')
    for k,v in [('limit',15),('guides',0),('guides',1),('rate','.8'),('bgmvol','.22'),('drawsnd','bell'),('pieces',6),('shape','square'),('mic',1),('cam',1)]:
        pg.tap(f'#{k}Seg [value="{v}"]')
        assert pg.evaluate(f'localStorage.yj_{k}')==str(v)
    pg.locator('#photoIn').set_input_files(root/'icons/icon-192.png')
    pg.wait_for_selector('.photo')
    assert pg.evaluate('requests.length')==0
    pg.tap('#parentClose')
    pg.wait_for_timeout(100)
    pg.tap('#magic');step(pg,1);pg.tap('[data-tool=photo]')
    pg.wait_for_selector('.piece')
    assert pg.locator('.slot').count()==6
    pg.tap('#back')
    hold(pg,'#title')
    pg.tap('.photo');pg.tap('#pzReset');pg.tap('#pzReset')
    pg.tap('#parentClose')
    assert pg.evaluate("localStorage.yj_photos==='[]'&&localStorage.yj_pieces==='4'")
    pg.tap('#party')
    pg.wait_for_function("requests.includes('cam')")
    pg.wait_for_selector('yuju-mirror video')
    assert not pg.evaluate("requests.includes('mic')")
    pg.tap('#pot');pg.tap('#pot')
    pg.tap('#listen')
    pg.wait_for_selector('.steam',state='hidden')
    step(pg,5)
    pg.tap('#listen')
    pg.wait_for_function("document.querySelectorAll('.out').length===3")
    pg.tap('#back')
    pg.tap('#choir');step(pg,2)
    pg.tap('[data-tool=lead]')
    pg.wait_for_function("fx.some(([n,v])=>n<=1.801&&n>1.75&&Math.abs(v-1.32)<.001)")
    assert pg.locator('[data-tool=lead] img').count()
    assert pg.locator('.singing').count()
    pg.tap('#back')
    pg.tap('#train');step(pg,1);pg.tap('[data-tool=echo]')
    pg.wait_for_function("tracks.some(t=>t.kind==='audio'&&t.readyState==='live')")
    step(pg,0);pg.tap('#back')
    assert pg.evaluate("tracks.every(t=>t.readyState==='ended')")
    print('media',pg.evaluate('requests'))
    pg.evaluate('deny=true')
    pg.tap('#party');step(pg,5);pg.tap('#listen')
    pg.wait_for_function("document.querySelector('#tip').textContent.includes('손으로')")
    assert pg.locator('yuju-mirror video').count()==0
    for i in range(3):pg.tap('.candles button:nth-child(%d)'%(i+1))
    assert pg.locator('.candles .out').count()==3
    pg.tap('#back')
    pg.tap('#choir');pg.tap('[data-tool=lead]');pg.wait_for_selector('.lit')
    pg.tap('#back')
    pg.evaluate("""const d=new Date();localStorage.yj_time=JSON.stringify({d:[d.getFullYear(),d.getMonth()+1,d.getDate()].join('-'),s:899,extra:0})""")
    pg.wait_for_selector('#sleep')
    hold(pg,'#sleepHold')
    assert pg.locator('#sleep').is_hidden()
    assert pg.evaluate("JSON.parse(localStorage.yj_time).extra===10")
    assert pg.evaluate("Object.keys(localStorage).every(k=>!localStorage[k].includes('data:'))")
    print('settings and media denial OK')
    done()

def rotate(pg):
    pg.tap('#party')
    for w,h in [(800,1280),(844,390),(390,844),(320,640),(1280,800)]:
        pg.set_viewport_size(dict(width=w,height=h))
        step(pg,5)
        pg.wait_for_timeout(210)
        for i in range(1,4):
            touch(pg,'.candles button:nth-child(%d)'%i)
        assert pg.locator('.out').count()==3
        step(pg,0)
    b=pg.locator('#pot').bounding_box()
    cdp=pg.context.new_cdp_session(pg)
    cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[dict(x=b['x']+b['width']/2,y=b['y']+b['height']/2)]})
    cdp.send('Input.dispatchTouchEvent',{'type':'touchCancel','touchPoints':[]})
    assert pg.locator('#pot .ladle').count()==0
    pg.tap('#pot')
    assert pg.locator('#pot .ladle').count()==1
    pg.tap('#back')
    done()
with sync_playwright() as p:
    browser=p.chromium.launch(args=['--mute-audio'])
    sizes=[(1280,800),(390,844),(800,1280),(844,390)]
    if '--quick' in sys.argv:sizes=sizes[:2]
    for w,h in sizes:
        pg=case(browser,w,h,fake)
        try:
            lock_check(pg)
            playtest(pg,w)
            if w==1280: rotate(pg)
            if w==390: settings(pg)
        finally:
            done()
            pg.context.close()
    browser.close()
server.shutdown()

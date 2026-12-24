"""유주 놀이터 터치 회귀 시험: python tools/check_care_peek.py [care peek portrait offline skip rounds edges snacks]
Python 3 / Playwright / Chrome. HTTP 서버는 127.0.0.1에서 게임 자산만 제공합니다.
"""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import sys, argparse, os, threading, contextlib, re
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('cases', nargs='*')
parser.add_argument('--shots', type=Path)
parser.add_argument('--live', action='store_true')
args = parser.parse_args()
cases = ('care','peek','portrait','offline','skip','rounds','edges','snacks')
if not all(case in cases for case in args.cases):
    parser.error(', '.join(cases))
os.chdir(ROOT)
if args.shots:
    args.shots.mkdir(parents=True, exist_ok=True)


class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass

    def handle(self):
        with contextlib.suppress(ConnectionResetError, BrokenPipeError):
            super().handle()

    def send_head(self):
        path = urlsplit(self.path).path
        if not re.fullmatch(r'/(?:index\.html|manifest\.json|sw\.js|(?:chars|music|icons|voice)/[A-Za-z0-9_./-]+)?',path) or '..' in path:
            self.send_error(404)
            return None
        return super().send_head()


server = None
if args.live:
    base = 'https://kimjungho23-beep.github.io/yuju-nori/'
else:
    server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}/'


def run(browser,case):
    w,h = (800,1280) if case=='portrait' else (1280,800)
    offline = case=='offline'
    ctx = browser.new_context(viewport={'width':w,'height':h},locale='ko-KR',has_touch=True,
                              service_workers='allow' if offline else 'block')
    ctx.route('**/*',lambda route:route.continue_() if route.request.url.startswith(base) else route.abort())
    p = ctx.new_page()
    p.set_default_timeout(20000)
    # 자동 음성 일괄 다운로드는 하지 않습니다. 카메라·마이크 권한을 요청하거나 켜지 않습니다.
    p.add_init_script('Object.defineProperty(navigator,"onLine",{get:()=>false})')
    errors = []
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('response',lambda r:errors.append([r.status,r.url]) if r.status>=400 and 'favicon' not in r.url else None)
    event = ctx.new_cdp_session(p)
    ev,wait,sleep = p.evaluate,p.wait_for_function,p.wait_for_timeout
    def pt(sel):
        box=p.locator(sel).first.bounding_box()
        assert box,sel
        x,y=box['x']+box['width']/2,box['y']+box['height']/2
        assert 0<x<w and 0<y<h,(sel,box)
        return [x,y]
    def tap(sel):
        p.touchscreen.tap(*pt(sel))
    def touch(mode,point=None):
        event.send('Input.dispatchTouchEvent',{'type':'touch'+mode,'touchPoints':[] if point is None else [{'x':point[0],'y':point[1]}]})
    def drag(a,b,cancel=False,steps=8):
        touch('Start',a)
        for i in range(1,steps+1):
            touch('Move',[a[j]+(b[j]-a[j])*i/steps for j in (0,1)])
        touch('Cancel' if cancel else 'End')
    def shot(name):
        if args.shots:
            p.screenshot(path=args.shots/(case+'-'+name+'.jpg'),quality=85)
    def back(selector):
        tap(selector)
        wait("S.screen==='home'")
        sleep(240)
        assert ev("!SAY.busy&&(!VA||VA.paused)"),'voice continued at home'
    def hospital():
        tap('#goHosp')
        wait("HO.stage===HO.story.steps[0]&&!HO.busy")
        sleep(500)
        shot('start')
    def care(kind):
        # 얼음주머니는 감기, 붕대는 꽈당 이야기의 셋째 단계에서 써요. 이야기를 정해 두고 그 단계로 바로 가요
        story='cold' if kind=='icepack' else 'fall'
        ev("k=>{HO.who=null;HO.queue=[HO_STORY.find(s=>s.k===k),...HO_STORY.filter(s=>s.k!==k)];}",story)
        hospital()
        assert ev('HO.story.k')==story
        ev("()=>{document.querySelectorAll('#hoArea .hotool').forEach(t=>t.remove());hoStep(2);}")
        sel='.hotool[data-k="'+kind+'"]'
        sleep(300)
        x,y=pt('#hoArea .hotarget')
        drag(pt(sel),[x,y],True)
        sleep(620)
        assert ev("!HO.busy&&!HO.ice&&!HO.wrap&&![...document.querySelectorAll('#hoArea .hotool')].some(t=>t._drag)")
        if kind=='icepack':
            tap(sel)
            wait("HO.ice&&!HO.busy")
        else:
            drag(pt(sel),[x,y])
            wait("HO.wrap&&!HO.busy")
        sleep(300)
        shot(kind)
        if kind=='icepack':
            touch('Start',[x,y])
            wait("!HO.ice",timeout=4000)
            touch('End')
            wait("HO.stage==='med'&&!HO.busy")
            assert ev("!!document.querySelector('#hoF .ice')&&!document.querySelector('#hoF.fever')")
        else:
            for _ in range(6):
                if ev('!HO.wrap'):
                    break
                drag([x-90,y],[x+90,y])
                sleep(260)
            wait("!HO.wrap&&HO.band===1&&!HO.busy")
        shot(kind+'-done')
        print('care',kind,'->',ev('HO.stage'))
        back('#hoBack')
    try:
        if offline:
            # Begin with test-only entries in this disposable browser, before installing the worker.
            seed=base+'__cache_test__'
            ctx.route(seed,lambda r:r.fulfill(status=200,content_type='text/html',body='<!doctype html>'))
            p.goto(seed)
            ev("""async()=>{for(const k of ['yuju-v00000','other-app-demo','yuju-voice-test','yuju-music-2']){
                const c=await caches.open(k);await c.put('./__marker__',new Response('keep-'+k));}}""")
        p.goto(base,wait_until='domcontentloaded')
        wait("typeof APP_VERSION!=='undefined'&&typeof HO!=='undefined'")
        print(case,ev("[APP_VERSION,document.querySelectorAll('#home .card').length]"),flush=True)
        assert ev("document.querySelectorAll('#home .card').length===11")
        if offline:
            wait('navigator.serviceWorker?.controller',timeout=90000)
            count = ev("async()=> (await (await caches.open('yuju-'+APP_VERSION)).keys()).length")
            assert count>=331,count
            assert ev("""async()=>{
                if(await caches.has('yuju-v00000'))return false;
                for(const k of ['other-app-demo','yuju-voice-test','yuju-music-2']){
                    if(!await caches.has(k))return false;
                    const hit=await (await caches.open(k)).match('./__marker__');
                    if(!hit||await hit.text()!=='keep-'+k)return false;
                }
                return true;
            }""")
            print('cache',count,'removed old app only, other app and voice/music markers retained')
            ctx.set_offline(True)
            p.reload(wait_until='domcontentloaded')
        if case in ('care','portrait','offline'):
            care('icepack')
            care('roll')
        if case in ('peek','portrait','offline'):
            tap('#goPeek')
            wait("PK.mode==='tap'&&!PK.busy")
            shot('seek')
            target = ev('PK.layout.target')
            assert ev('new Set(PK.layout.obj).size===3')
            for name in ev('PK.layout.obj.filter(s=>s!==PK.layout.target)'):
                sel='.spot[data-hide="'+name+'"]'
                x,y=pt(sel)
                drag([x,y],[x+43,y-60],True)
                assert ev("!PK.busy&&PK.grab===null") and not p.locator('.pk-prize').count()
                if name=='pk_bucket':
                    drag([x,y],[x,y-120])
                else:
                    tap(sel)
                assert p.locator('.pk-prize').count()
                sleep(470)
                shot('empty-'+name)
                sleep(860)
            assert ev('PK.misses===2&&!PK.found.length')
            sel='.spot[data-hide="'+target+'"]'
            x,y=pt(sel)
            drag([x,y],[x+64,y-98])
            wait("PK.busy&&PK.found.length===1")
            sleep(1200)
            shot('found')
            wait("PK.mode==='dig'&&!PK.busy")
            x,y=pt('#pkArea .pkbury.pal2')
            for dy in (-28,26,0):
                if ev('PK.busy'):
                    break
                drag([max(12,x-150),y+dy],[min(w-12,x+150),y+dy])
            wait("PK.mode==='night'&&!PK.busy")
            sleep(160)
            for x,y in ev("()=>{const a=$('pkArea').getBoundingClientRect(),n=PK.nt;return n.pals.map(p=>[p.x+a.left+n.R*.36,p.y+a.top+n.R*.36])}"):
                p.touchscreen.tap(min(w-5,x),min(h-5,y))
                sleep(280)
            wait("PK.mode==='hide'&&!PK.busy")
            sleep(630)
            shot('myturn')
            places=ev('PK.secret.houses')
            first='.spot[data-hide="'+places[0]+'"]'
            other='.spot[data-hide="'+places[1]+'"]'
            if case=='portrait':
                tap(first)
            else:
                drag(pt('.pk-lure'),pt(first),True)
                assert ev('!PK.grab&&PK.secret.slot===null')
                drag(pt('.pk-lure'),pt(first))
            wait("PK.secret?.slot===0&&!PK.busy")
            sleep(420)
            tap(other)
            sleep(400)
            shot('myhint')
            assert ev('!PK.busy')
            tap(first)
            sleep(1050)
            shot('myfind')
            wait("PK.mode==='photo'&&!PK.snap")
            sleep(800)
            tap('#pkCam')
            wait("!!document.querySelector('.pkphoto')")
            sleep(950)
            shot('photo')
            print('peek',target,'-> dig, torch, hide in',places[0],'-> photo')
            if case=='peek':
                wait("PK.story===1&&PK.mode==='tap'&&!PK.busy")
                assert ev("PK.layout.target")!=target
                assert ev("PK.layout.obj.length===4&&pkInLand()")
                shot('forest')
                print('forest',ev('PK.layout.obj'))
            back('#pkBack')
            assert ev("!PK.grab&&!document.querySelector('#pkArea *,.pk-runner')")
        if case=='skip':
            # 아무것도 안 해도 첫 단계가 시작돼요. 금방 다시 들어오거나 화면을 돌려도 같은 친구와 같은 이야기
            hospital()
            actor=ev('[HO.who.id,HO.story.k]')
            back('#hoBack')
            hospital()
            assert ev('[HO.who.id,HO.story.k]')==actor
            w,h=800,1280
            p.set_viewport_size({'width':w,'height':h})
            wait("HO.G.W===800&&HO.stage===HO.story.steps[0]&&!HO.busy")
            assert ev('[HO.who.id,HO.story.k]')==actor
            sleep(570)
            back('#hoBack')
            tap('#goPeek')
            wait("PK.mode==='tap'&&!PK.busy")
            # Isolate the optional bonus, after testing the complete path in 'peek'.
            ev("pkMyTurn()")
            wait("PK.mode==='hide'")
            sleep(540)
            tap('.pk-continue')
            wait("PK.mode==='photo'",timeout=500)
            back('#pkBack')
            tap('#goPeek')
            wait("PK.mode==='tap'&&!PK.busy")
            ev("pkMyTurn()")
            sleep(670)
            tap('.pk-lure')
            wait("!PK.busy&&PK.secret?.slot!=null")
            old=ev('[PK.secret.who.id,PK.secret.slot]')
            w,h=1280,800
            p.set_viewport_size({'width':w,'height':h})
            sleep(700)
            assert ev('[PK.secret.who.id,PK.secret.slot]')==old
            wait("PK.mode==='photo'")
            back('#pkBack')
            assert ev("!document.querySelector('.pk-lure,.ho-kit,.pk-runner,.pk-continue')")
        if case=='rounds':
            stories=[]
            for r in range(4):
                hospital()
                story=ev('HO.story.k')
                assert story not in stories
                stories.append(story)
                for stage in ev("HO.story.steps"):
                    wait("s=>HO.stage===s&&!HO.busy",arg=stage)
                    print(story,stage,flush=True)
                    sleep(360)
                    if stage in ('steth','stethB'):
                        tap('.hotool[data-k="steth"]')
                        wait('HO.placed')
                        for i in range(6):
                            sleep(630)
                            if ev('!HO.placed'):
                                break
                            tap('#hoF')
                    elif stage=='blow':
                        for i in range(3):
                            tap('#hoF')
                            sleep(680)
                    elif stage in ('cream','rubB','tissue'):
                        spots=ev("()=>{const a=$('hoArea').getBoundingClientRect();return HO.spots.map(s=>{const p=hoPt(s);return [a.left+p.x,a.top+p.y,HO.G.fz]})}")
                        for x,y,z in spots:
                            for offset in (-.045,.045,0):
                                if ev("HO.busy||HO.stage!=="+repr(stage)):
                                    break
                                drag([x-z*.15,y+z*offset],[x+z*.15,y+z*offset])
                    elif stage=='thermo':
                        tap('.hotool[data-k="thermo"]')
                    elif stage=='ice':
                        tap('.hotool[data-k="icepack"]')
                        wait('HO.ice&&!HO.busy')
                        for i in range(3):
                            tap('#hoF')
                            sleep(420)
                    elif stage=='med':
                        tap('.hotool[data-k="spoon"]')
                        wait("HO.spoon===1&&!HO.busy")
                        tap('.hotool[data-k="spoon"]')
                    elif stage=='band':
                        for i in range(2):
                            tap('.hotool[data-k^="band"]')
                            sleep(770)
                wait("HO.stage==='well'")
                sleep(850)
                shot(story+'-well')
                back('#hoBack')
            print('All original stories:',stories,flush=True)
        if case=='edges':
            tap('#goPeek')
            wait("PK.mode==='tap'&&!PK.busy")
            ev('pkMyTurn()')
            sleep(350)
            tap('.pk-continue')
            wait("PK.mode==='photo'",timeout=500)
            snap=ev("PK.gen")
            sleep(1500)
            for w,h in [(800,1280),(1280,800)]:
                p.set_viewport_size({'width':w,'height':h})
                sleep(670)
                assert ev('PK.gen')==snap
                assert ev("""()=>[...document.querySelectorAll('#pkArea .pal2,#pkCam')].every(el=>{
                    const r=el.getBoundingClientRect();
                    return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;
                })""")
                assert ev("""()=>{const c=ctr($('pkCam'));return !!document.elementFromPoint(c.x,c.y).closest('#pkCam')}""")
                print('photo',w,h,pt('#pkCam'))
                shot('photo-'+str(w))
            tap('#pkCam')
            wait("PK.snap",timeout=500)
            wait("!!document.querySelector('.pkphoto')")
            back('#pkBack')
            tap('#goPeek')
            wait("PK.mode==='tap'&&!PK.busy")
            ev('pkMyTurn()')
            sleep(780)
            names=ev('PK.secret.houses')
            wrong=next(s for s in names if s in ('pk_box','pk_clam'))
            right=next(s for s in names if s!=wrong)
            good='.spot[data-hide="'+right+'"]'
            empty='.spot[data-hide="'+wrong+'"]'
            tap(good)
            wait('!PK.busy&&PK.secret.slot!==null')
            for _ in (0,1):
                tap(empty)
                sleep(840)
                assert p.locator(empty+' .obj img').get_attribute('src').endswith('_open.webp')
            sleep(550)
            assert p.locator(empty+' .obj img').get_attribute('src')=='chars/'+wrong+'.webp'
            tap(good)
            wait("PK.secret.revealed",timeout=500)
            w,h=800,1280
            p.set_viewport_size({'width':w,'height':h})
            wait("PK.mode==='photo'",timeout=1600)
            sleep(900)
            tap('#pkCam')
            wait("PK.snap",timeout=500)
            back('#pkBack')
            sleep(2100)
            assert ev("S.screen==='home'&&!document.querySelector('#pkArea *')")
            print('Instant camera skip, both rotations, repeated open, post-reveal rotation passed')
        if case=='snacks':
            # Isolate the existing free-choice tray; all eating, care and rotation use real touch events.
            for world,kind in [('sea','ice'),('land','ice'),('sea','pepper')]:
                tap('#goFeed')
                wait("!!FD.ck")
                ev("""([world,kind])=>{
                    FD.gen++;FD.world=world;FD.stage='eat';FD.fed=0;fdBuild();fdRound();
                    FD.fed=1+FD.menus.findIndex(menu=>menu.includes(FD_TASTES[kind]));fdRound();
                }""",[world,kind])
                sleep(500)
                menu=ev("FD.menus.map(row=>row.map(item=>item.img))")
                food='fd_icecream' if kind=='ice' else 'fd_pepper'
                sel='.fd-warm' if kind=='ice' else '.fd-cool'
                tap('.fish:has(img[src*="'+food+'"])')
                wait('!!FD.care')
                assert ev('FD.care.kind')==kind
                if kind=='ice':
                    tap(sel)
                    progress=ev("FD.care.meter.firstChild.style.width")
                    assert 0<float(progress.rstrip('%'))<100
                for w,h in [(800,1280),(1280,800)]:
                    p.set_viewport_size({'width':w,'height':h})
                    sleep(760)
                    assert ev('FD.land')==(w>=h)
                    x,y=pt(sel)
                    box=p.locator(sel).bounding_box()
                    assert box['x']>=0 and box['x']+box['width']<=w and box['y']>=0 and box['y']+box['height']<=h,box
                    assert ev("([x,y,s])=>!!document.elementFromPoint(x,y).closest(s)",[x,y,sel])
                    assert ev("FD.menus.map(row=>row.map(item=>item.img))")==menu
                    if kind=='ice':
                        assert ev("FD.care.meter.firstChild.style.width")==progress
                        if w==800:
                            drag([x-44,y],[x+44,y])
                            new=ev("FD.care.meter.firstChild.style.width")
                            assert float(new.rstrip('%'))>float(progress.rstrip('%'))
                            progress=new
                    else:
                        drag([x,y],[x+60,y],True)
                        assert ev('!FD.care.drag&&!FD.care.done')
                    print(world,kind,w,h,'touch',x,y)
                    shot(world+'-'+kind+'-'+str(w))
                if kind=='ice':
                    for _ in range(5):
                        if not p.locator(sel).count():
                            break
                        drag([x-100,y],[x+100,y])
                else:
                    drag([x,y],ev('Object.values(mouthXY())'))
                wait("!FD.care")
                wait("FD.stage==='burp'||FD.tray&&!FD.busy")
                tap('#fdBack')
                wait("S.screen==='home'")
                sleep(380)
        assert not errors,errors
        print('OK',case,'voice fallback',ev('Array.from(window.VMISS||[])'),flush=True)
    except Exception:
        print(case,errors,ev("()=>[S.screen,HO.stage,HO.kit?.level,PK.step,PK.mode,PK.busy]"))
        shot('fail')
        raise
    finally:
        ctx.close()


try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True,channel='chrome',args=['--mute-audio','--disable-background-networking'])
        try:
            for case in args.cases or cases:
                run(browser,case)
        finally:
            browser.close()
finally:
    if server:
        server.shutdown()

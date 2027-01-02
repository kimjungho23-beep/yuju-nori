"""유주 놀이터 터치 회귀 시험: python tools/check_care_peek.py [care peek portrait offline skip rounds edges]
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
cases = ('care','peek','portrait','offline','skip','rounds','edges')
if not all(case in cases for case in args.cases):
    parser.error(', '.join(cases))
os.chdir(ROOT)
if args.shots:
    args.shots.mkdir(parents=True, exist_ok=True)


class Handler(SimpleHTTPRequestHandler):
    # 수천 개의 설치 파일을 시험할 때 같은 연결을 다시 써요.
    protocol_version = 'HTTP/1.1'
    disable_nagle_algorithm = True

    def log_message(self,*args):
        pass

    def handle(self):
        with contextlib.suppress(ConnectionError):
            super().handle()

    def send_head(self):
        path = urlsplit(self.path).path
        if not re.fullmatch(r'/(?:index\.html|classic\.html|manifest\.json|sw\.js|(?:offline|chars|js|css|music|icons|sfx|voice|world|train)/[A-Za-z0-9_./-]+)?',path) or '..' in path:
            self.send_error(404)
            return None
        return super().send_head()


server = None
if args.live:
    base = 'https://kimjungho23-beep.github.io/yuju-nori/'
else:
    ThreadingHTTPServer.request_queue_size = 256  # 그림 백여 장을 한꺼번에 받아도 끊기지 않게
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
    if offline:
        p.add_init_script('try{localStorage.setItem("yj_sw","1")}catch(e){}')  # 개발용 주소에서는 저장 기능이 꺼져 있어 시험 때만 켭니다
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
    def landscape(width=1280,height=800):
        nonlocal w,h
        assert p.locator('.turn-screen').is_visible()
        w,h=width,height
        p.set_viewport_size({'width':w,'height':h})
        sleep(680)
        assert not p.locator('.turn-screen').is_visible()
    def keep_peek(state):
        before=ev(state)
        p.set_viewport_size({'width':h,'height':w})
        sleep(600)
        landscape(w,h)
        after=ev(state)
        assert after==before,(before,after)
    def back(selector):
        tap(selector)
        wait("S.screen==='home'")
        sleep(240)
        assert ev("!SAY.busy&&(!VA||VA.paused)"),'voice continued at home'
    def hospital():
        tap('#goHosp')
        wait("S.screen==='hosp'&&HO.story&&HO.stage===HO.story.steps[0]&&!HO.busy")
        wait("!$('hoView').getAnimations().length")
        if w>h:
            assert ev("$('hoView').getBoundingClientRect().width>HO.G.wide.fz*1.5")
        shot('start')
    def room_taps():
        # 토끼 그림의 투명한 여백에 해님과 휴지 상자가 보여요.
        for story in ('cold','nose'):
            ev("""k=>{HO.who=LAND.find(c=>c.id==='rabbit');HO.story=HO_STORY.find(s=>s.k===k);
                      HO.stage='load';HO.leftAt=Date.now()}""",story)
            hospital()
            for key in ('sun','puff'):
                x,y=ev("""key=>{const [,u,v]=HO_ROOM.find(o=>o[0]===key),s=Math.max(innerWidth/1600,innerHeight/1001);
                      return [innerWidth/2+(u-800)*s,innerHeight/2+(v-500.5)*s]}""",key)
                assert ev("([x,y])=>!!document.elementFromPoint(x,y).closest('#hoF')",[x,y])
                p.touchscreen.tap(x,y)
                wait("!!document.querySelector('#hoArea .hopop')",timeout=1500)
                wait("!document.querySelector('#hoArea .hopop')")
                assert ev("!HO.held&&!HO.busy&&!HO.placed&&HO.si===0&&!$('hoF').classList.contains('shiver')")
            if story=='nose':
                tap('.hotarget')
                wait("HO.stage==='thermo'")
            back('#hoBack')
        print('Room taps through the transparent part of the patient passed')
    def sharp_marks():
        # 확대한 상처가 뿌옇지 않게 그림판이 보이는 크기와 비슷해야 해요.
        ev("""()=>{HO.who=GIRL_PLAY;HO.story=HO_STORY.find(s=>s.k==='fall');HO.stage='load';HO.leftAt=Date.now()}""")
        hospital()
        wait('HO.init>1')
        n,shown=ev('[HO.N,HO.cv.getBoundingClientRect().width]')
        assert n>=shown*.9,(n,shown)
        # 톡만 해도 두 상처가 다 낫고 다음 단계로 가요.
        for _ in range(16):
            if ev("HO.stage!=='cream'"):
                break
            if ev('!HO.busy'):
                tap('#hoArea .hotarget' if p.locator('#hoArea .hotarget').count() else '.hotool')
            sleep(500)
        wait("HO.stage!=='cream'&&!HO.busy")
        back('#hoBack')
        print('Sharp marks passed',n,round(shown))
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
        # 까꿍 놀이는 열 때마다 순서가 바뀌어요(js/round.js). 시험은 늘 같은 순서로, 친구 장난(js/ego.js)은 끄고 돌려요
        ev('()=>{window.__ego=false;pkBegin=()=>{PK.ord=[0,1,2];PK.step=0;}}')
        assert ev("document.querySelectorAll('#home .card').length===10")
        if offline:
            wait('navigator.serviceWorker?.controller',timeout=90000)
            count = ev("async()=> (await (await caches.open('yuju-files-1')).keys()).length")
            assert count>=331,count
            assert ev("""async()=>{
                if(await caches.has('yuju-v00000')||await caches.has('yuju-music-2'))return false;   // 둘 다 v81까지 쓰던 저장소(sw.js의 OLD)
                for(const k of ['other-app-demo','yuju-voice-test']){
                    if(!await caches.has(k))return false;
                    const hit=await (await caches.open(k)).match('./__marker__');
                    if(!hit||await hit.text()!=='keep-'+k)return false;
                }
                return true;
            }""")
            print('cache',count,'removed old app only, other app and voice markers retained')
            ctx.set_offline(True)
            p.reload(wait_until='domcontentloaded')
            wait("typeof HO!=='undefined'&&typeof PK!=='undefined'")
            ev('()=>{window.__ego=false;pkBegin=()=>{PK.ord=[0,1,2];PK.step=0;}}')   # 새로 켜면 순서도 다시 정해 줘요
        if case=='portrait':
            landscape(844,390)
        if p.locator('#welcome').count():
            tap('#welcome')
            p.locator('#welcome').wait_for(state='detached')
        if case in ('care','portrait','offline'):
            care('icepack')
            care('roll')
        if case=='care':
            room_taps()
            sharp_marks()
        if case in ('peek','portrait','offline'):
            tap('#goPeek')
            wait("PK.mode==='tap'&&!PK.busy")
            shot('seek')
            target = ev('PK.layout.target')
            assert ev('new Set(PK.layout.obj).size===3')
            if case=='portrait':
                keep_peek('[PK.gen,PK.layout.target,PK.layout.at]')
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
            assert ev('PK.misses<=2&&!PK.found.length')   # 가끔 친구 장난이 대신 받아서 틀린 수에 안 들어가요
            sel='.spot[data-hide="'+target+'"]'
            x,y=pt(sel)
            drag([x,y],[x+64,y-98])
            wait("PK.busy&&PK.found.length===1")
            for _ in (0,1):   # 찾은 친구는 "다시 숨을게!" 하고 두 번 더 숨어요
                wait("PK.mode==='tap'&&!PK.busy&&!PK.found.length")
                tap('.spot[data-hide="'+ev('PK.layout.target')+'"]')
                wait("PK.busy&&PK.found.length===1")
            sleep(1200)
            shot('found')
            if case=='portrait':
                # 회전 안내가 떠 있는 동안 다음 놀이로 넘어가는 경우도 가로 크기로 다시 배치해요.
                p.set_viewport_size({'width':h,'height':w})
                wait("PK.mode==='dig'&&PK.busy")
                landscape(w,h)
            wait("PK.mode==='dig'&&!PK.busy")
            x,y=pt('#pkArea .pkbury.pal2')
            if case=='portrait':
                assert ev("PK.dig.cv.clientWidth===$('pkArea').clientWidth")
                # 친구와 멀리 떨어진 모래 한 곳을 지우고 돌아와도 같은 곳이 비어 있어요.
                u=.9 if x<w/2 else .1
                pixel="""()=>{const d=PK.dig,r=d.cv.getBoundingClientRect();
                    return d.x.getImageData((innerWidth*%s-r.left)*d.k,(innerHeight*.91-r.top)*d.k,1,1).data[3]}""" % u
                assert ev(pixel)>80
                p.touchscreen.tap(w*u,h*.91)
                assert ev(pixel)<=80  # pkLeft와 같은 기준. 한 번 톡 누르면 모래가 살짝 남아요.
                keep_peek('[PK.gen,PK.dig.fr,('+pixel+')()]')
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
                if case=='portrait' and ev('PK.found.length===1'):
                    keep_peek('[PK.gen,PK.nt.pals.map(q=>[q.ch.id,q.ok,q.x,q.y])]')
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
            # 금방 다시 들어와도 같은 친구와 같은 이야기예요.
            ev("HO.queue=['nose','cold'].map(k=>HO_STORY.find(s=>s.k===k))")
            hospital()
            actor=ev('[HO.who.id,HO.story.k]')
            back('#hoBack')
            hospital()
            assert ev('[HO.who.id,HO.story.k]')==actor
            # 코를 닦은 다음 돌렸다 와도 다시 닦을 필요 없이 체온계를 쓸 수 있어요.
            tap('.hotarget')
            wait("HO.stage==='thermo'&&!HO.busy")
            progress=ev('[HO.gen,HO.who.id,HO.si,HO.stage]')
            w,h=800,1280
            p.set_viewport_size({'width':w,'height':h})
            sleep(650)
            landscape()
            assert ev('[HO.gen,HO.who.id,HO.si,HO.stage]')==progress
            tap('.hotool[data-k="thermo"]')
            wait("HO.stage==='ice'&&!HO.busy")
            tap('.hotool[data-k="icepack"]')
            wait('HO.ice&&!HO.busy')
            for _ in range(3):
                tap('#hoF')
                sleep(420)
            wait("HO.stage==='well'")
            # 회전 안내 중 다음 친구가 오면, 가로로 돌아왔을 때 새 친구를 가로 배치로 만나요.
            w,h=800,1280
            p.set_viewport_size({'width':w,'height':h})
            wait("HO.story.k==='cold'&&HO.round===1&&HO.stage==='steth'&&!HO.busy")
            patient=ev('HO.who.id')
            landscape()
            wait("HO.G.land&&HO.G.W===innerWidth&&HO.stage==='steth'&&!HO.busy")
            assert ev('HO.who.id')==patient
            tap('.hotool[data-k="steth"]')
            wait('HO.placed')
            print('Hospital rotation kept the examination and laid out the next patient')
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
            w,h=800,1280
            p.set_viewport_size({'width':w,'height':h})
            sleep(700)
            assert ev('[PK.secret.who.id,PK.secret.slot]')==old
            landscape()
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
                    wait("!$('hoView').getAnimations().length")
                    assert ev("""[...document.querySelectorAll('#hoF .hotarget')].every(el=>{
                        const r=el.getBoundingClientRect();
                        return r.left>0&&r.top>0&&r.right<innerWidth&&r.bottom<innerHeight;
                    })""")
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
                assert ev("Math.abs($('hoView').getBoundingClientRect().width-HO.G.wide.fz)<1")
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
                # 세로 화면에서는 회전 안내가 터치를 받고 가로로 돌아오면 카메라가 받아요.
                target='.turn-screen' if w<h else '#pkCam'
                assert ev("s=>{const c=ctr($('pkCam'));return !!document.elementFromPoint(c.x,c.y).closest(s)}",target)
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
                tap(empty)   # 술래 친구가 걸어가서 열어요
                p.wait_for_function("s=>document.querySelector(s).getAttribute('src').endsWith('_open.webp')",arg=empty+' .obj img')
                p.wait_for_function("([s,n])=>document.querySelector(s).getAttribute('src')==='chars/'+n+'.webp'",arg=[empty+' .obj img',wrong])
            assert not ev('PK.secret.revealed')
            tap(good)
            wait("PK.secret.revealed",timeout=6000)
            w,h=800,1280
            p.set_viewport_size({'width':w,'height':h})
            wait("PK.mode==='photo'",timeout=1600)
            sleep(900)
            landscape()
            tap('#pkCam')
            wait("PK.snap",timeout=500)
            back('#pkBack')
            sleep(2100)
            assert ev("S.screen==='home'&&!document.querySelector('#pkArea *')")
            print('Instant camera skip, both rotations, repeated open, post-reveal rotation passed')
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

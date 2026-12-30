"""유주 놀이터 기차 터치 회귀 시험 (Python 3 + playwright, Chrome 또는 Chromium).
python tools/check_train.py                 # 실제 무작위 경로
python tools/check_train.py --all           # 여섯 사건, 취소·세로·오프라인
python tools/check_train.py a b --shots DIR # 지정한 경로를 재현하고 화면 저장
"""
import sys, os, re, contextlib, http.server, threading, pathlib, argparse
from playwright.sync_api import sync_playwright
from urllib.parse import urlsplit
sys.stdout.reconfigure(encoding='utf-8',line_buffering=True)
root=pathlib.Path(__file__).resolve().parents[1]
os.chdir(root)
variants=('normal','a','b','c','tap','portrait','cancel','offline','rotate')
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('cases',nargs='*')
parser.add_argument('--all', action='store_true')
parser.add_argument('--shots', type=pathlib.Path)
args=parser.parse_args()
if not all(k in variants for k in args.cases):parser.error('경로: '+', '.join(variants))
out=args.shots
if out:out.mkdir(exist_ok=True,parents=True)
class Local(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
    def do_GET(self):
        path=urlsplit(self.path).path
        if not re.match(r'^/(?:$|index\.html$|manifest\.json$|sw\.js$|classic\.html$|(?:chars|music|voice|icons|js|css|sfx|assets|world|train)/)',path) or '..' in path or '%' in path:
            self.send_error(404);return
        super().do_GET()
    def handle(self):
        with contextlib.suppress(ConnectionResetError,BrokenPipeError):super().handle()
http.server.ThreadingHTTPServer.request_queue_size=256   # 한꺼번에 몰린 요청을 놓치지 않게
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Local)
threading.Thread(target=server.serve_forever,daemon=True).start()
local='http://127.0.0.1:'+str(server.server_port)+'/'
errors=[]
def run(browser,variant):
    print('BEGIN',variant)
    width,height=(800,1280) if 'portrait' in variant else (1280,800)
    context=browser.new_context(viewport={'width':width,'height':height},has_touch=True,service_workers='allow' if variant=='offline' else 'block')
    context.route('https://**/*',lambda r:r.fulfill(status=200,body='',content_type='text/css'))
    if variant=='offline':context.add_init_script("try{localStorage.setItem('yj_sw','1')}catch(e){}")   # 개발용 주소에서도 저장 기능을 켜요
    p=context.new_page();p.set_default_timeout(10000)
    p.on('pageerror',lambda e: (errors.append(str(e)),print('pageerror',str(e))))
    p.on('response',lambda r:print('http',r.status,r.url) if r.status>=400 else None)
    cd=context.new_cdp_session(p);ev=p.evaluate;wait=p.wait_for_timeout
    def shot(name):
        if out:p.screenshot(path=str(out/(variant+'-'+name+'.jpg')),type='jpeg',quality=85,timeout=3000)
    def touch(t,pt=None):
        cd.send('Input.dispatchTouchEvent',{'type':t,'touchPoints':[] if not pt else [{'x':pt[0],'y':pt[1]}]})
    def down(pt):touch('touchStart',pt)
    def up():touch('touchEnd')
    def point(expr):
        c=ev("()=>{const p=ctr("+expr+");return [p.x,p.y]}");assert 0<c[0]<width and 0<c[1]<height,(expr,c);return c
    def tap_expr(expr):
        x,y=point(expr);p.touchscreen.tap(x,y);wait(120)
    def drag(src,dst):
        down(src);wait(80)
        for i in range(1,6):
            touch('touchMove',[src[j]+(dst[j]-src[j])*i/5 for j in range(2)])
        wait(70);up();wait(120)
    def stage(s,ms=12000):
        p.wait_for_function("s=>TR.stage===s",arg=s,timeout=ms)
        print('stage',s,ev('Math.round(TR.cam)'))
    def drive(target):
        stage('ride');wait(60)
        down([width*.23,height*.37]);wait(260)
        touch('touchMove',[width*.48,height*.37])
        stage(target,18000);up();wait(400)
        assert ev('TR.hold.size===0&&TR.v===0')
    try:
        p.goto(local+'classic.html',wait_until='load')
        p.wait_for_function("typeof TR!=='undefined'&&typeof APP_VERSION!=='undefined'")
        version=ev("APP_VERSION")
        assert version.startswith('v')
        print('app',version)
        if variant=='offline':
            p.wait_for_function("navigator.serviceWorker?.controller!=null",timeout=60000)
            cached=ev("""async()=>{const name='yuju-files-1';
                if(!await caches.has(name))return 0;
                return (await (await caches.open(name)).keys()).length;}""")
            assert cached>0;print('cache',cached)
            context.set_offline(True);p.reload(wait_until='domcontentloaded')
            p.wait_for_function("typeof TR!=='undefined'&&typeof APP_VERSION!=='undefined'")
        ev("x=>{window.__xmas=x;window.__sur=true;localStorage.setItem('yj_music','0')}",variant in ('normal','portrait','offline'))
        if variant in ('a','b','c','portrait','tap','offline','cancel'):
            kinds={'a':['cow','tunnel'],'b':['tree','coal'],'c':['signal','duck'],'tap':['tree','coal'],'offline':['signal','cow'],'portrait':['tunnel','signal'],'cancel':['tunnel','coal']}[variant]
            # 경로 선택만 고정합니다. 거리, 설정, 이벤트, 판정은 모두 실제 게임 코드입니다.
            ev('kinds=>{trEvents=()=>kinds}',kinds)
        ev('()=>{S.party={n:0,pals:[],from:\'\',play:\'\'};trStart()}')   # 카드는 없어졌고, 새 기차가 안 열릴 때만 나오는 옛 기차
        stage('ride');wait(300);shot('start')
        print('route',ev('TR.gates.map(gt=>gt.kind)'))
        if variant=='rotate':
            old=ev('TR.gen');down([220,310]);wait(240)
            p.set_viewport_size({'width':800,'height':1280});wait(460);up()
            stage('ride');assert ev('TR.gen')>old and ev('TR.cam===0&&!TR.hold.size&&TR.G.W===800')
            p.locator('#trBack').tap();wait(460)
            ev('()=>{S.party={n:0,pals:[],from:\'\',play:\'\'};trStart()}')   # 카드는 없어졌고, 새 기차가 안 열릴 때만 나오는 옛 기차;stage('ride')
            assert ev("TR.G.W===800&&TR.gates.length===5&&TR.cars.length===3&&TR.hold.size===0")
            print('rotation and re-entry OK');return
        if variant in ('normal','cancel'):
            down([340,340]);wait(320);touch('touchCancel');wait(760)
            assert ev("TR.stage==='ride'&&TR.hold.size===0&&TR.v===0&&TR.cam>0")
            before=ev('TR.cam');wait(260);assert before==ev('TR.cam')
            print('cancelOK',before)
        drive('board');shot('board')
        if variant=='cancel':
            down(point('TR.wait[0].el'));touch('touchMove',[560,300]);touch('touchCancel');wait(500)
            assert ev("TR.drag===0&&!TR.wait[0].going")
        drag(point('TR.wait[0].el'),point('TR.cars[1].el'))
        tap_expr("TR.wait[1].el");tap_expr("TR.wait[2].el")
        stage('cargo');wait(480);shot('cargo')
        assert ev("TR.cars.every(c=>c.rd)&&S.party.pals.length===3")
        key={'a':'tr_balloons','b':'basket','c':'gift'}.get(variant,'basket')
        if variant in ('normal','b','portrait'):
            drag(point("document.querySelector('[data-cargo="+key+"]')"),point("TR.frt"))
        else:p.locator('[data-cargo='+key+']').tap()
        stage('ride');assert ev('TR.cargo')==key
        for idx in (1,2):
            k=ev('TR.gates['+str(idx)+'].kind');drive(k)
            wait(400);shot('event'+str(idx)+'-'+k)
            if k=='cow':
                tap_expr("TR.eng");wait(520);tap_expr("trNow().items[0]")
            elif k=='tree':
                if variant=='tap':
                    for _ in range(3):tap_expr('trNow().items[0]')
                else:
                    a=point('trNow().items[0]');drag(a,[a[0]-100,a[1]-160])
            elif k=='coal':
                if variant=='tap':
                    tap_expr('trNow().items[0]');wait(620);tap_expr('trNow().items[0]')
                else: drag(point('trNow().items[0]'),point('TR.eng'))
            elif k=='signal':
                for _ in range(3):tap_expr('trNow().items[0]');wait(270)
                assert ev("TR.gates["+str(idx)+"].items[0].firstChild.src.includes('signal_green')")
            elif k=='duck':
                for i in range(3):tap_expr("trNow().items["+str(i)+"]")
            elif k=='tunnel':
                tap_expr('TR.eng');wait(750);shot('lit')
                assert ev("!!document.querySelector('.trnight.lit')&&!!document.querySelector('.trfly')")
                if variant=='cancel':
                    p.locator('#trBack').tap();wait(900)
                    assert ev("S.screen==='home'&&TR.hold.size===0&&!TR.raf&&!TR.timers.size&&!$('trArea').childElementCount&&S.party===null")
                    print("cancel and exit OK");return
            stage('ride');wait(90)
        drive('fork');shot('fork')
        dest='snow' if variant in ('a','tap','normal') else 'sea'
        p.locator('.trsign.'+dest).tap();stage('ride')
        drive('arrive');wait(800);shot('arrive')
        assert ev("TR.dest==='"+dest+"'&&$('trArea').classList.contains('chosen')")
        for i in (2,0,1):tap_expr("TR.cars["+str(i)+"].rd")
        stage('unload');wait(530);shot('unload')
        assert ev("TR.cars.every(c=>{const q=ctr(c.friend);return q.x>0&&q.x<innerWidth&&q.y>0&&q.y<TR.G.ry})")
        tap_expr('TR.package')
        stage('reward');wait(860);shot('reward')
        stage('done');print("done",key,dest)
        if variant in ('normal','a','c'):
            p.wait_for_function("S.screen==='fruit'",timeout=13000)
            assert ev("S.party.pals.length===3&&FT.pals.every((v,i)=>v===S.party.pals[i])&&!$('trArea').childElementCount&&!TR.raf")
            print('party transfer OK')
        else:
            p.locator('#trBack').tap();wait(400);assert ev("S.screen==='home'")
        print("voice",ev("Array.from(window.VMISS||[])"))
    except Exception:
        print("failure",variant,ev("()=>[S.screen,TR.stage,TR.cargo,TR.drag,TR.cam,TR.hold.size,TR.busy]"));shot('fail');raise
    finally:
        context.close()
with sync_playwright() as pw:
    chrome=pathlib.Path(os.environ.get('PROGRAMFILES','C:/Program Files'))/'Google/Chrome/Application/chrome.exe'
    b=pw.chromium.launch(headless=True,executable_path=str(chrome) if chrome.is_file() else None,
        args=['--mute-audio','--no-first-run','--disable-background-networking','--autoplay-policy=no-user-gesture-required'])
    try:
        for v in (variants if args.all else args.cases or ['normal']):run(b,v)
    finally:
        b.close();server.shutdown()
print('errors',errors)
assert not errors

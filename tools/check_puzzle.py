"""퍼즐 터치 회귀 시험: python tools/check_puzzle.py [classic gift advanced photo party offline]
Python 3 + Playwright + Chrome. --live 는 정식 사이트에서 새 임시 프로필로 확인.
사진 시험은 브라우저에서 직접 그린 색종이 한 장만 사용한다.
"""
import argparse
import contextlib
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import re
import threading
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

os.chdir(Path(__file__).resolve().parents[1])
CASES = ('classic', 'gift', 'advanced', 'photo', 'party', 'offline')
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('cases', nargs='*')
parser.add_argument('--live', action='store_true')
parser.add_argument('--shots', type=Path)
args = parser.parse_args()
if not set(args.cases) <= set(CASES):
    parser.error(', '.join(CASES))
if args.shots:
    args.shots.mkdir(parents=True, exist_ok=True)


class Site(SimpleHTTPRequestHandler):
    # 수천 개의 설치 파일을 시험할 때 같은 연결을 다시 써요.
    protocol_version = 'HTTP/1.1'
    disable_nagle_algorithm = True

    def log_message(self, *args):
        pass

    def handle(self):
        with contextlib.suppress(ConnectionError):
            super().handle()

    def send_head(self):
        path = urlsplit(self.path).path
        if '..' in path or not re.fullmatch(r'/(?:index\.html|classic\.html|manifest\.json|sw\.js|(?:offline|chars|js|css|music|icons|sfx|voice|world|train)/[a-zA-Z0-9_./-]+)?', path):
            self.send_error(404)
            return None
        return super().send_head()


# 나무판에서 파인 자리 바깥에 엉뚱하게 찍힌 점의 수 (v104: 2배 화면에서 큰 그림자가 하나 더 찍혔어요)
GHOST = '''()=>{const w=document.querySelector('.pz-wood'),g=document.querySelector('.board .guide'),W=w.width,H=w.height,
 dpr=Math.min(2,devicePixelRatio),pad=pzPad(G.size.B),wp=Math.round(pad*dpr),px=(c,a,b)=>c.getContext('2d').getImageData(0,0,a,b).data;
 const a=px(pzWood(G.size.B,pad,dpr),W,H),b=px(w,W,H),m=px(g,g.width,g.height);let out=0;
 for(let y=0;y<H;y+=2)for(let x=0;x<W;x+=2){const i=(y*W+x)*4;if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])<24)continue;
  const u=x-wp,v=y-wp;if(!(u>=0&&v>=0&&u<g.width&&v<g.height&&m[(v*g.width+u)*4+3]>0))out++;}
 return out;}'''


def run(browser, base, case):
    offline = case == 'offline'
    ctx = browser.new_context(viewport={'width': 1280, 'height': 800}, locale='ko-KR',
                              device_scale_factor=2,  # 태블릿처럼 2배 화면. 1배로만 재면 배율 실수가 안 보여요
                              has_touch=True, service_workers='allow' if offline else 'block')
    ctx.route('**/*', lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
    p = ctx.new_page()
    p.set_default_timeout(18000)
    p.add_init_script('Object.defineProperty(navigator,"onLine",{get:()=>false})')  # 음성 일괄 다운로드 방지
    p.add_init_script('window.__ego=false')  # 조각 위에 앉는 친구 장난(js/ego.js)도 끕니다
    p.add_init_script('window.__twist=window.__twist??""')  # 판마다 섞이는 손놀이(모래·방울)는 끄고 조각 맞추기만 봅니다
    if offline:
        p.add_init_script('try{localStorage.setItem("yj_sw","1")}catch(e){}')  # 개발용 주소에서는 저장 기능이 꺼져 있어 시험 때만 켭니다
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.on('response', lambda r: errors.append([r.status, r.url]) if r.status >= 400 and 'favicon' not in r.url else None)
    cdp = ctx.new_cdp_session(p)
    ev, wait, sleep = p.evaluate, p.wait_for_function, p.wait_for_timeout

    def shot(name):
        if args.shots:
            p.screenshot(path=str(args.shots / (case+'-'+name+'.jpg')), quality=84)

    def tap(selector):
        b = p.locator(selector).first.bounding_box()
        assert b, selector
        x, y = b['x']+b['width']/2, b['y']+b['height']/2
        assert ev('([x,y,s])=>!!document.elementFromPoint(x,y)?.closest(s)', [x,y,selector]), (selector,b)
        p.touchscreen.tap(x,y)

    def touch(phase, *points):
        cdp.send('Input.dispatchTouchEvent', dict(type='touch'+phase, touchPoints=[
            dict(x=x, y=y, id=i+1) for i,(x,y) in enumerate(points)]))

    def rotate(w,h):
        p.set_viewport_size(dict(width=w,height=h))
        sleep(760)
        wait('!G||(G.W===innerWidth&&G.H===innerHeight)')
        assert p.locator('.turn-screen').is_visible() == (w<h)

    def piece(expr='G.aim||G.P.find(p=>!p.locked&&!p.el.hidden)'):
        item = ev('''()=>{const p='''+expr+''';const b=ctr(p.el);
          return {id:p.i,from:[b.x,b.y],to:[p.tx+p.w/2,p.ty+p.h/2],w:p.w,
            hit:document.elementFromPoint(b.x,b.y)===p.el}}''')
        assert item['hit'], item
        return item

    def drag(item, dest=None, cancel=False):
        touch('Start', item['from'])
        touch('Move', dest or item['to'])
        touch('Cancel' if cancel else 'End')

    def enter(gift):
        tap('#goPuzzle')
        wait("document.querySelector('.pz-card')")
        sleep(400)
        before = ev('pzItem().id')
        shot('choose')
        tap('.pz-card.gift' if gift else '.pz-card:not(.gift)')
        wait('G&&G.P.length>0')
        sleep(390)
        assert ev('G.draft.gift') == gift
        if not gift:
            assert ev('G.it.id') == before
        elif ev('PZ.idx===0'):
            assert ev('G.it.id') != before
        shot('board')

    def home():
        tap('#gameBack')
        wait("S.screen==='home'")
        sleep(350)
        assert ev("""!G&&!stage.children.length&&!document.querySelector('.ghand,.gcarry,.dancer,#cheer.on')
                   &&(!VA||VA.paused||SAY.scr!=='game')&&SAY.q?.scr!=='game'""")

    def finish():
        for i in range(10):
            if ev('G.over'):
                return
            n = ev('G.draft.done.size')
            a = piece()
            p.touchscreen.tap(*a['from'])
            if not ev('G.draft.gift') and not ev('G.over') and ev('G.draft.done.size') == n:
                p.touchscreen.tap(*a['to'])
            sleep(430)
            assert ev('G.draft.done.size') == n+1, (a, n, ev('G.done'))
        raise AssertionError('퍼즐을 끝내지 못했습니다')

    def clean():
        n = ev(GHOST)
        assert n < 200, ('나무판에 그림자가 하나 더 찍혔어요', n)

    try:
        p.goto(base if offline else base+'classic.html', wait_until='domcontentloaded')
        wait("typeof S!=='undefined'&&S.screen==='home'&&typeof PZ!=='undefined'")
        print('BEGIN', case, ev('APP_VERSION'), flush=True)
        if offline:
            wait('navigator.serviceWorker.controller', timeout=180000 if args.live else 60000)
            assert ev("async()=> (await caches.keys()).includes('yuju-files-1')")
            # 설치가 끝나자마자 연결을 끊어도 퍼즐 녹음이 모두 있어야 해요.
            ctx.on('requestfailed', lambda r: errors.append([r.failure, r.url])
                   if '/voice/' in r.url and r.failure != 'net::ERR_ABORTED' else None)
            ctx.set_offline(True)
            p.reload(wait_until='domcontentloaded')
            wait("S.screen==='home'")
            if p.locator('#welcome').count():
                tap('#welcome')
                p.locator('#welcome').wait_for(state='detached')
        sleep(400)
        if case == 'classic':
            enter(False)
            a = piece()
            drag(a,cancel=True)
            sleep(450)
            assert ev('G.hold===null&&!G.draft.done.size')
            b = piece('G.P.find(p=>!p.locked&&p.i!==%d)' % a['id'])
            touch('Start',a['from'],b['from'])
            touch('Move',a['to'],b['to'])
            touch('Cancel')
            sleep(460)
            assert ev('G.hold===null&&!G.draft.done.size')
            drag(a,[6,790])
            sleep(540)
            assert ev('G.aim.i')==a['id'] and ev('G.draft.done.size')==0
            p.touchscreen.tap(*a['to'])
            sleep(460)
            assert ev('G.draft.done.size')==1
            clean()
            b = piece()
            touch('Start',b['from'])
            touch('Move',b['to'])
            rotate(390,844)
            touch('End')
            assert ev('G.hold===null&&G.draft.done.size===1')
            rotate(844,390)  # 세로에서는 회전 안내, 다시 가로가 되었을 때 조각을 잡아요.
            b = piece()
            drag(b,[b['to'][0]+b['w']*.53,b['to'][1]])
            sleep(460)
            assert ev('G.draft.done.size')==2
            tap('#albumBtn')
            wait("$('album').classList.contains('on')")
            sleep(270)
            tap('#albumClose')
            snapshot = ev('[G.it.id,G.draft.edges,[...G.draft.done]]')
            home()
            tap('#goPuzzle')
            wait('G&&G.draft.done.size===2')
            sleep(480)
            assert snapshot == ev('[G.it.id,G.draft.edges,[...G.draft.done]]')
            finish()
            assert ev('PZ.solved===1&&PZ.album[G.it.id]===1')
            home()
            sleep(500)
            assert ev('PZ.solved')==1

        elif case in ('gift','offline'):
            enter(True)
            assert ev('G.P.filter(p=>!p.locked&&!p.el.hidden).length===2&&G.P.length===4')
            a = piece()
            wrong = piece('G.P.find(p=>!p.locked&&!p.el.hidden&&p!==G.aim)')
            for _ in range(2):
                p.touchscreen.tap(*wrong['from'])
                sleep(460)
            wait("document.querySelector('.ghand')")
            assert ev('G.aim.i')==a['id'] and ev('G.draft.done.size')==0
            p.touchscreen.tap(*a['from'])
            p.touchscreen.tap(*a['from'])
            sleep(550)
            assert ev('G.draft.done.size')==1
            state = ev('[G.draft.slots,G.aim.i,G.it.id]')
            rotate(390,844)
            assert state == ev('[G.draft.slots,G.aim.i,G.it.id]')
            shot('portrait')
            rotate(844,390)
            finish()
            wait("document.querySelector('.pz-prize')")
            rotate(844,390)
            shot('prize')
            if not offline:
                tap('.pz-prize')
            wait("G.opened&&G.board.classList.contains('cheer')",timeout=6000)
            assert ev('PZ.solved===1&&PZ.idx===1&&PZ.album[G.it.id]===1')
            home()
            assert ev("JSON.parse(localStorage.getItem('yj_pz')).solved===1")

        elif case == 'advanced':
            # 여행의 뒤쪽을 고정해 6·9조각과 양쪽 잘림을 매번 시험합니다.
            ev("PZ.world='land';PZ.solved=5;PZ.order=LAND.map(ch=>ch.id)")
            enter(False)
            assert ev("G.P.length===6&&G.it.land")
            home()
            ev("PZ.solved=14;pzLevel=()=>({n:9,style:'jigsaw'})")
            rotate(390,844)
            rotate(844,390)
            enter(False)
            assert ev('G.P.length')==9
            # 세 판을 넘기면 같은 조각을 두 번 눌러서는 붙지 않고, 두 번 놓친 뒤에는 붙어요
            a=piece()
            for n in range(3):
                p.touchscreen.tap(*a['from'])
                sleep(900)
                assert ev('G.draft.done.size')==0, n
            p.touchscreen.tap(*a['from'])
            sleep(460)
            assert ev('G.draft.done.size')==1
            state=ev('[G.it.id,G.draft.edges,[...G.draft.done]]')
            for w,h in [(568,320),(800,1280),(1280,800)]:
                rotate(w,h)
                assert state==ev('[G.it.id,G.draft.edges,[...G.draft.done]]')
                if w<h:
                    continue
                assert ev('''G.P.filter(p=>!p.locked).every(p=>{const r=p.el.getBoundingClientRect();
                    return r.left>=0&&r.top>70&&r.right<=innerWidth&&r.bottom<=innerHeight&&
                      document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===p.el})''')
            tap('#pzPair')
            wait('G&&G.draft.gift&&G.aim')
            sleep(460)
            assert state==ev('[G.it.id,G.draft.edges,[...G.draft.done]]')
            assert ev('G.P.filter(p=>!p.locked&&!p.el.hidden).length')==2
            finish()
            assert ev('PZ.solved')==15
            home()
            enter(True)
            assert ev('G.P.length')==4

        elif case == 'photo':
            ev("""()=>{const c=document.createElement('canvas');c.width=c.height=300;
                const x=c.getContext('2d');['#eb8','#6cc','#def','#bad'].forEach((v,i)=>{
                  x.fillStyle=v;x.fillRect(i%2*150,Math.floor(i/2)*150,150,150);});
                S.photos=[{id:'synthetic',src:c.toDataURL()}];
                Object.assign(PZ,{world:'land',order:[...LAND.map(k=>k.id),'synthetic'],idx:LAND.length,solved:0});}""")
            tap('#goPuzzle')
            wait('G&&G.it.photo')
            sleep(450)
            clean()
            assert ev("!G.draft.gift&&$('pzPair').hidden&&!document.querySelector('.pz-card')")
            finish()
            assert ev("PZ.solved===1&&PZ.world==='sea'&&!PZ.album?.synthetic")
            assert ev("!localStorage.getItem('yj_pz').includes('data:image')&&!localStorage.getItem('yj_photos')")
            wait("document.querySelector('.pz-card')")
            home()

        elif case == 'party':
            for i in range(3):
                enter(False)
                finish()
                assert ev('PZ.solved')==i+1
                if i<2:
                    home()
            wait("stage.querySelectorAll('.pal2').length===3")
            sleep(1580)
            rotate(390,844)
            rotate(844,390)
            for i in range(1,4):
                for _ in range(8):   # 뛰어 들어오는 중이면 조금 기다렸다 다시 톡
                    if ev('i=>!!stage.children[i-1].dataset.t', i):
                        break
                    tap('#stage .pal2:nth-child(%d)' % i)
                    sleep(150)
            assert ev('PZ_S.tapped===3&&PZ_S.ending')
            wait("document.querySelector('.pz-card')",timeout=40000)   # 세 친구가 소개말을 다 마친 뒤 넘어가요(18초쯤)
            assert ev('PZ.solved===3&&PZ_S.met.length===0')
            home()

        assert not errors, errors
        print('OK',case,'solved',ev('PZ.solved'),flush=True)
    except Exception:
        print('FAIL',case,errors,ev("()=>[S.screen, PZ.solved,G?.it?.id,G?.done,G?.hold?.id,G?.aim?.i]"))
        shot('fail')
        raise
    finally:
        ctx.close()


server=None
if args.live:
    url='https://kimjungho23-beep.github.io/yuju-nori/'
else:
    ThreadingHTTPServer.request_queue_size = 256  # 그림 백여 장을 한꺼번에 받아도 끊기지 않게
    server=ThreadingHTTPServer(('127.0.0.1',0),Site)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    url='http://127.0.0.1:%d/' % server.server_port

try:
    with sync_playwright() as pw:
        chrome_args=['--mute-audio','--disable-background-networking','--disable-component-update']
        if not args.live:
            chrome_args.append('--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1')
        browser=pw.chromium.launch(headless=True,channel='chrome',args=chrome_args)
        try:
            for case in args.cases or CASES:
                run(browser,url,case)
        finally:
            browser.close()
finally:
    if server:
        server.shutdown()

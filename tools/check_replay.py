"""그림자·비눗방울 터치 회귀 시험 (Python 3, Playwright, Chromium).
python tools/check_replay.py [home shadow bubble portrait rotate offline]
임시 로컬 서버와 새 브라우저에서만 진행합니다. 카메라·마이크는 사용하지 않습니다.
"""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
import argparse
import contextlib
import os
import re

os.chdir(Path(__file__).resolve().parents[1])
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('cases', nargs='*')
choices = ('home', 'shadow', 'bubble', 'portrait', 'rotate', 'offline')
cases = parser.parse_args().cases or choices
if not set(cases).issubset(choices):
    parser.error(', '.join(choices))


class Static(SimpleHTTPRequestHandler):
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
        if '..' in path or not re.fullmatch(r'/(?:(?:index|classic)\.html|manifest\.json|sw\.js|(?:offline|chars|music|icons|voice|css|js|sfx|world|train)/[A-Za-z0-9_./-]+)?', path):
            self.send_error(404)
            return None
        return super().send_head()


srv=ThreadingHTTPServer(('127.0.0.1',0),Static)
Thread(target=srv.serve_forever,daemon=True).start()
url='http://127.0.0.1:%d/'%srv.server_port
pw=sync_playwright().start()
browser=pw.chromium.launch(headless=True,channel='chrome',args=['--mute-audio','--disable-background-networking'])
ctx=browser.new_context(viewport={'width':1280,'height':800},has_touch=True,service_workers='allow' if 'offline' in cases else 'block',locale='ko-KR')
errors=[]
ctx.route('**/*',lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
page=ctx.new_page()
page.set_default_timeout(16000)
page.on('pageerror',lambda e: errors.append(str(e)))
page.on('response',lambda r: errors.append((r.status,r.url)) if r.status>=400 and 'favicon' not in r.url else None)
page.add_init_script('Object.defineProperty(navigator,"onLine",{get:()=>false})')
if 'offline' in cases: page.add_init_script('try{localStorage.setItem("yj_sw","1")}catch(e){}')   # 이 컴퓨터 주소에서는 이 표시가 있어야 오프라인 저장이 켜짐
page.goto(url+'classic.html',wait_until='domcontentloaded')
ev=page.evaluate;ev("()=>{window.__ego=false;window.__twist='';window.__sur='';BB.rn=0}");wait=page.wait_for_function;sleep=page.wait_for_timeout
touch=ctx.new_cdp_session(page)
def pt(x,y):return {'x':round(x),'y':round(y)}
def press(kind,*pts):
    touch.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':list(pts)})
def drag(x,y,u,v,cancel=False,steps=8):
    press('touchStart',pt(x,y))
    for i in range(1,steps+1):press('touchMove',pt(x+(u-x)*i/steps,y+(v-y)*i/steps))
    press('touchCancel' if cancel else 'touchEnd')
def xy(sel):
    b=page.locator(sel).first.bounding_box();return [b['x']+b['width']/2,b['y']+b['height']/2]
def tap(sel): page.touchscreen.tap(*xy(sel))
def check():
    miss=ev('[...(window.VMISS||[])]')
    print('VMISS',miss,'errors',errors,flush=True)
    assert not errors and not miss

pairs=[('Puzzle','game','gameBack'),('Draw','draw','drawBack'),('Hosp','hosp','hoBack'),('Bubble','bubble','bbBack'),('Peek','peek','pkBack'),('Music','music','muBack'),('Shadow','shadow','shBack')]
def home_smoke(w,h):
    page.set_viewport_size({'width':w,'height':h});sleep(600)
    ids=ev("Array.from(document.querySelectorAll('#home .card')).filter(x=>x.offsetWidth>0).map(x=>x.id)")
    assert len(ids)==9,ids   # 첫 화면 카드는 9장보다 늘리지 않기로 함
    assert all('go'+k in ids for k,_,_ in pairs)
    print('Cards:',w,h,ids,flush=True)
    for c,s,b in pairs:
        btn=page.locator('#go'+c)
        rect=btn.bounding_box()
        assert rect['x']>=-1 and rect['y']>=-1 and rect['x']+rect['width']<=w+1 and rect['y']+rect['height']<=h+1,(c,rect)
        btn.tap();wait("S.screen==="+repr(s));sleep(700)
        page.locator('#'+b).tap();wait("S.screen==='home'");sleep(300)
    print('All entries and returns',w,h,'passed',flush=True)
    check()


def shadow(i):
    return ev("i=>{const r=ctr(SH.items[i].shd);return [r.x,r.y]}",i)
def animal(i):
    return ev("i=>{const r=ctr(SH.items[i].f);return [r.x,r.y]}",i)

def shadow_test():
    page.locator('#goShadow').tap();sleep(720)
    x,y=shadow(0);press('touchStart',pt(x,y));sleep(200)
    assert page.locator('.sh-lens').count()==1
    assert ev("document.querySelector('.sh-lens img').clientWidth>SH.items[0].z")
    press('touchCancel');sleep(90)
    assert page.locator('.sh-lens').count()==0
    assert ev('SH.exploring===null&&SH.sought===null&&SH.done===0')
    page.touchscreen.tap(*shadow(0));sleep(160);page.touchscreen.tap(*animal(1));sleep(510)
    assert ev('SH.sought===SH.items[0]&&SH.done===0')
    page.touchscreen.tap(*animal(0));sleep(830)
    assert ev('SH.sought===null&&SH.done===1')
    drag(*shadow(1),*animal(1));sleep(790)
    assert ev("SH.done===2")
    wait("SH.step===1");sleep(640)
    assert ev('SH.items.every(t=>t.sx!==t.hx)')
    page.touchscreen.tap(*animal(0));page.touchscreen.tap(*shadow(0));sleep(660)
    drag(*animal(1),*shadow(1));sleep(430)
    for _ in range(3):page.touchscreen.tap(*animal(2));sleep(560)   # 고르기 → 그림자 반짝 → 세 번째에 날아가요 (빠른 톡톡은 한 번으로 세요)
    sleep(600)
    assert ev("SH.done===3")
    wait("SH.mode==='magic'&&SH.mg?.cv!=null");sleep(600)
    drag(460,400,820,400)
    assert ev("shInk(SH.mg)<SH.mg.init")
    ink=ev("shInk(SH.mg)")
    resize(800,1280)
    on_screen(".shscr")
    assert ev("shInk(SH.mg)")==ink
    resize(1280,800)
    print('Both directions, wrong/retry, cancel, assist, magic passed',flush=True)
    tap('#shBack');sleep(450)
    page.locator('#goShadow').tap();sleep(540)
    bad=ev("""()=>{let bad=[0,0,0];for(let k=0;k<3;k++){
        SH.story=k===2?1:0;SH.step=k===0?0:1;
        for(let n=0;n<60;n++){shRound();if(SH.items.some(t=>t.hx===t.sx))bad[k]++}}
        return bad}""")
    assert bad==[0,0,0],bad
    print("No aligned positions across 180 shuffles")
    tap('#shBack');sleep(700)
    check()

def bubble_test(width=1280,height=800):
    page.set_viewport_size({'width':width,'height':height});sleep(550)
    page.locator('#goBubble').tap();sleep(610)
    assert ev("BB.step===0")
    for _ in range(4):
        if ev("BB.made>=8"):break
        drag(width*.11,height*.42,width*.89,height*.65,steps=21)
    wait("BB.step===1");sleep(390)
    def pop_target(mode):
        return ev("""m=>{
          for(const el of document.querySelectorAll('#bbArea .bb:not(.mini)')){
            if(m==='color'&&el.dataset.tint!==BB.target[1])continue;
            const r=ctr(el.firstElementChild);
            if(r.y<125||r.y>innerHeight-30||r.x<25||r.x>innerWidth-25)continue;
            if(document.elementFromPoint(r.x,r.y)?.closest('.bb')===el)return [r.x,r.y];
          }
          return null;
        }""",mode)
    for mode in ['free','color']:
        for k in range(280):
            if ev('BB.party'):break
            r=pop_target(mode)
            if r:page.touchscreen.tap(*r)
            sleep(95)
        assert ev('BB.party'),(mode,ev('BB.count'))
        print('Tap-to-pop',mode,ev('BB.count'),flush=True)
        if mode=='free':
            wait('BB.step===2');sleep(1020)
            assert ev('!bbNeedsColor()')
    wait("BB.step===3");sleep(1900)
    x,y=xy('#bbGiant')
    drag(x,y,x+width*.25,y,True)
    assert ev("BB.gt===0&&!$('bbGiant').classList.contains('pulling')")
    x,y=xy('#bbGiant')
    drag(x,y,x+52,y)
    assert ev("BB.gt===0")
    x,y=xy('#bbGiant');press('touchStart',pt(x,y))
    for i in range(1,11):press('touchMove',pt(x-width*.028*i,y-height*.015*i))
    assert page.locator('#bbGiant.ready').count()==1
    press('touchEnd')
    wait("BB.step===4");sleep(710)
    fx,fy=xy('#bbArea .pal2.host')
    assert fx<width*.4,(fx,width)
    drag(fx,fy,width*.8,fy,steps=15)
    sleep(270)
    newx,_=xy('#bbArea .pal2.host')
    assert newx>width*.65,(fx,newx)
    print('Rescue, carry over and steer',width,round(fx),round(newx),flush=True)
    tap('#bbBack');sleep(650)
    page.locator('#goBubble').tap();sleep(500)
    ev("()=>{BB.step=3;bbStart();}");sleep(1900)
    for n in (1,2,3):
        tap('#bbGiant');sleep(130)
        assert ev("BB.gt")==n
    sleep(240);assert page.locator('#bbGiant').count()==0
    tap('#bbBack');sleep(800)
    page.locator('#goBubble').tap();sleep(300)
    colors=ev("""()=>{
       let failures=0,repeats=0,prev=null;
       for(let i=0;i<30;i++){
         const orig=Math.random;try{Math.random=()=>.75;BB.step=2;bbStart();
           if(prev===BB.target)repeats++;prev=BB.target;
           for(let n=1;n<6;n++)bbSpawn();
           if(bbNeedsColor())failures++;
         }finally{Math.random=orig;}
       }
       return [failures,repeats];
    }""")
    assert colors==[0,0],colors
    print('Three taps retained, missed colours and repeated targets:',colors,flush=True)
    tap('#bbBack');sleep(800);check()

def resize(w,h):
    page.set_viewport_size({'width':w,'height':h})
    sleep(720)
    assert page.locator('.turn-screen').is_visible()==(w<h)

def on_screen(sel):
    x,y=xy(sel)
    assert 0<x<page.viewport_size['width'] and 0<y<page.viewport_size['height'],(sel,x,y)
    return (x,y)

def rotate_test():
    resize(844,390)
    page.locator('#goBubble').tap();sleep(650)
    resize(390,844)
    on_screen('#bbTub');on_screen('#bbWand')
    ev("()=>{BB.step=2;bbStart();BB.count=3;}")
    tint=ev("BB.target[1]")
    resize(844,390)
    assert ev('BB.count===3&&!bbNeedsColor()') and ev("BB.target[1]")==tint
    ev("()=>{BB.step=3;bbStart();}");sleep(1950)
    tap('#bbGiant')
    resize(390,844)
    x,y=on_screen('#bbGiant')
    assert ev('BB.gt===1')
    resize(844,390)
    x,y=on_screen('#bbGiant')
    drag(x,y,x-230,y)
    wait("BB.step===4");sleep(550)
    resize(390,844)
    assert on_screen('#bbArea .pal2.host')[0]<390*.4
    resize(844,390)
    assert on_screen('#bbArea .pal2.host')[0]<844*.4
    tap('#bbBack');sleep(515)
    page.locator('#goShadow').tap();sleep(710)
    page.touchscreen.tap(*shadow(0));page.touchscreen.tap(*animal(0));sleep(840)
    page.touchscreen.tap(*shadow(1));sleep(110)
    assert ev('SH.done===1&&SH.sought===SH.items[1]')
    resize(390,844)
    assert ev('SH.done===1&&SH.sought===SH.items[1]')
    resize(844,390)
    assert ev('SH.done===1&&SH.sought===SH.items[1]')
    page.touchscreen.tap(*animal(1));sleep(830)
    assert ev('SH.done===2')
    tap('#shBack');sleep(630)
    print('Rotation: wand, colour, rescued friend, match and selection preserved')
    check()

def offline_test():
    resize(1280,800)
    wait('navigator.serviceWorker?.controller',timeout=90000)
    version=ev('APP_VERSION')
    count=ev("async()=> (await (await caches.open('yuju-files-1')).keys()).length")
    assert count>=331,count
    ctx.set_offline(True)
    page.reload(wait_until='domcontentloaded')
    assert ev('APP_VERSION')==version
    page.locator('#goShadow').tap();sleep(600)
    drag(*shadow(0),*animal(0));sleep(840)
    assert ev('SH.done===1')
    tap('#shBack');sleep(610)
    page.locator('#goBubble').tap();sleep(610)
    ev("()=>{BB.step=3;bbStart();}")
    sleep(1990)
    x,y=xy('#bbGiant')
    drag(x,y,x+285,y)
    wait("BB.step===4");sleep(530)
    assert on_screen('#bbArea .pal2.host')[0]>1280*.6
    tap('#bbBack');sleep(620)
    print('Offline after install:',version,'resources:',count)
    check()

try:
    print('App',ev("APP_VERSION"))
    if 'home' in cases:
        home_smoke(568,320)
        home_smoke(1280,800)
    if 'shadow' in cases:shadow_test()
    if 'bubble' in cases:bubble_test()
    if 'portrait' in cases:
        resize(800,1280)
        resize(844,390)
        bubble_test(844,390)
    if 'rotate' in cases:rotate_test()
    if 'offline' in cases:offline_test()
finally:
    ctx.close()
    browser.close()
    pw.stop()
    srv.shutdown()
    srv.server_close()

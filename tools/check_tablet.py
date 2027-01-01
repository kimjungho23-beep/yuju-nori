"""Android 홈 화면에서 흰 띠가 생기는 조건과 복구 신호를 Chrome에서 모의 시험해요.
python tools/check_tablet.py http://127.0.0.1:8791/  # node tools/world/test/srv.mjs . 8791
python tools/check_tablet.py https://kimjungho23-beep.github.io/yuju-nori/
"""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8791/'
OUT = Path(sys.argv[2]) if len(sys.argv)>2 else None
ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-X700) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36'
SETUP = """() => {
  localStorage.setItem('yj_hi',new Date().toDateString());
  localStorage.setItem('yj_pranks','0');
  Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false});
  const mm=matchMedia.bind(window);
  window.matchMedia=s=>s.replaceAll(' ','')==='(display-mode:fullscreen)'&&window.homeIcon?mm('all'):mm(s);
  window.__ego=false; window.__twist='';
  window.events=[];window.fullCalls=0;
  Element.prototype.requestFullscreen=async()=>{window.fullCalls++};
  new MutationObserver(qs=>{for(const q of qs)if(q.target.name==='viewport'&&q.oldValue)
    events.push([q.oldValue,q.target.content]);}).observe(document,{subtree:true,attributes:true,attributeFilter:['content'],attributeOldValue:true});
}"""
READ = """()=>[screen.width,screen.height,innerWidth,innerHeight,events.length,fullCalls,
  document.querySelector('meta[name=viewport]').content.endsWith('viewport-fit=cover'),!!document.querySelector('#fitScreen')?.hidden]"""
BOUNDS = """qs=>qs.map(q=>{const b=document.querySelector(q).getBoundingClientRect();
  if(!b.width||!b.height||b.top<-.1||b.bottom>innerHeight+.1||b.left<-.1||b.right>innerWidth+.1)throw Error(q+' '+JSON.stringify(b));
  return [q,Math.round(b.top),Math.round(b.bottom)];})"""

def run(browser, mode):
    ctx=browser.new_context(locale='ko-KR',has_touch=True,is_mobile=True,device_scale_factor=1.5,
        viewport={'width':1280,'height':774},screen={'width':1280,'height':800},user_agent=ANDROID,
        service_workers='block')
    page=ctx.new_page()
    page.add_init_script('window.homeIcon='+('false' if mode=='tab' else 'true')+';('+SETUP+')()')
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.set_default_timeout(22000)
    ev,wait,sleep=page.evaluate,page.wait_for_function,page.wait_for_timeout
    cdp=ctx.new_cdp_session(page)

    def size(w,h,full):
        cdp.send('Emulation.setDeviceMetricsOverride',dict(width=w,height=h,screenWidth=w,screenHeight=full,
                  deviceScaleFactor=1.5,mobile=True))
    def tap(q):
        page.locator(q).first.tap()
    def shot(key):
        if OUT:
            page.screenshot(path=str(OUT/('tablet-'+key+'.jpg')),type='jpeg',quality=89,scale='css')
    try:
        town=mode=='town'
        page.goto(BASE+('#town' if town else ''),wait_until='domcontentloaded',timeout=55000)
        wait("window.YJ?.shown" if town else "typeof HO!=='undefined'&&S.screen==='home'")
        if not town and page.locator('#welcome').count():
            tap('#welcome')
            page.locator('#welcome').wait_for(state='detached')
        sleep(700)
        print(mode,ev(READ),flush=True)
        if mode=='tab':
            assert ev(READ)[4:]==[0,0,True,True]
            return
        wait("events.length>=2")
        if mode=='persistent':
            sleep(2200)
            before=ev(READ)
            assert before[4:]==[6,0,True,False],before
            ev('openParent()')
            sleep(330)
            tap('#fitScreen')
            sleep(100)
            assert ev('fullCalls')==1
            return
        size(1280,800,800)
        sleep(1050)
        assert ev(READ)[5:]==[0,True,True],ev(READ)
        assert ev("events[0][0].includes('viewport-fit=cover')&&!events[0][1].includes('viewport-fit')&&events[1][1]===events[0][0]")
        if town:
            ev(BOUNDS,['#home','#note'])
            return
        assert ev('S.screen')=='home'
        ev("""()=>{
          PZ.world='land';PZ.solved=1;
          S.photos=[{id:'a',src:'data:,'},{id:'b',src:'data:,'}];
          PZ.order=LAND.map(ch=>ch.id).filter(id=>id!=='pig');
          PZ.order.splice(4,0,'a','b');PZ.order.splice(14,0,'pig');PZ.idx=14;
        }""")
        tap('#goPuzzle');wait("document.querySelector('.pz-card')");sleep(390);tap('.pz-card:not(.gift)')
        wait("G?.it.id==='pig'&&G.P.length>0");sleep(550)
        assert ev("Array.from(document.querySelectorAll('#pzProg > img')).filter(i=>i.src===photoMark&&i.naturalWidth).length") == 2
        controls=['#gameBack','#albumBtn','#pzProg','#game .musicBtn','#stage .pz-wood']
        print('landscape',ev(BOUNDS,controls),flush=True)
        shot('pig')
        # 기기가 앱을 다시 보여 주거나 회전했을 때 여백이 돌아온 경우.
        n=ev('events.length')
        size(1280,774,800)
        ev("document.dispatchEvent(new Event('visibilitychange'))")
        wait('events.length>='+str(n+2))
        size(1280,800,800);sleep(950)
        assert ev('G.it.id==="pig"&&G.H===innerHeight')
        ev(BOUNDS,controls)
        size(800,1280,1280);sleep(780);ev(BOUNDS,controls)
        size(1280,800,800);sleep(730);tap('#gameBack');wait("S.screen==='home'");sleep(420)
        tap('#goDraw');wait('!!D.sil');sleep(380)
        ev(BOUNDS,['#drawBack','#pageBtn','#undoBtn','#clearBtn','#saveBtn','#paper'])
        n=ev('events.length')
        cdp.send('Input.dispatchTouchEvent',dict(type='touchStart',touchPoints=[dict(x=635,y=410,id=7)]))
        size(1280,775,800);sleep(500)
        if ev('D.strokes.size'):
            assert ev('events.length')==n
        cdp.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
        wait('events.length>='+str(n+2))
        size(1280,800,800);sleep(900)
        print('drawing recovery',ev(READ),flush=True)
        assert ev("!D.strokes.size&&!!D.sil&&S.screen==='draw'&&fullCalls===0")
        shot('draw')
    finally:
        if errors:print('errors',errors)
        ctx.close()
        assert not errors,errors

with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome',headless=True,args=['--mute-audio','--ignore-gpu-blocklist','--use-angle=d3d11'])
    for scenario in ('home','persistent','tab','town'):
        run(b,scenario)
        print('PASS',scenario,flush=True)
    b.close()

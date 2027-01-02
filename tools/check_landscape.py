"""작은 가로 화면과 태블릿에서 실제 손가락 입력으로 끝까지 확인해요.

node tools/world/test/srv.mjs . 8791
python tools/check_landscape.py http://127.0.0.1:8791/ 568x320 800x360 1024x768
"""
import argparse
from pathlib import Path

from playwright.sync_api import sync_playwright


def run(browser, url, size, shots):
    w, h = map(int, size.split('x'))
    ctx = browser.new_context(viewport={'width': w, 'height': h}, locale='ko-KR',
                              has_touch=True, is_mobile=True, service_workers='block')
    p = ctx.new_page()
    p.set_default_timeout(20000)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.on('response', lambda r: errors.append([r.status, r.url]) if r.status >= 400 and 'favicon' not in r.url else None)
    p.add_init_script("""Object.defineProperty(navigator,'onLine',{get:()=>false});
        window.__round={fruit:'mission',guest:false,candles:2};
        window.__ego=false;window.__sur=false;""")
    ev, wait, pause = p.evaluate, p.wait_for_function, p.wait_for_timeout

    def shot(key):
        if shots:
            p.screenshot(path=shots / (size+'-'+key+'.jpg'), quality=91)

    def tap(selector):
        box = p.locator(selector).first.bounding_box()
        assert box, selector
        x, y = box['x']+box['width']/2, box['y']+box['height']/2
        assert 0 < x < w and 0 < y < h, (selector, box)
        p.touchscreen.tap(x, y)

    def visible(selector, count=1):
        # 중심을 다른 단추가 가리지 않는지와 그림의 끝까지 보이는지 함께 검사해요.
        result = ev("""s=>[...document.querySelectorAll(s)].map(el=>{
          const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
          return r.width>0&&r.height>0&&r.left>=-1&&r.top>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&
            el.contains(hit) ? true : [el.id||el.className,r.toJSON(),hit?.className];
        })""", selector)
        assert len(result) >= count and all(v is True for v in result), (selector, result)

    def back(button):
        tap('#'+button)
        wait("S.screen==='home'")
        pause(320)

    def turn_and_return(state):
        before = ev(state)
        p.set_viewport_size({'width': h, 'height': w})
        p.locator('.turn-screen').wait_for(state='visible')
        pause(520)
        p.set_viewport_size({'width': w, 'height': h})
        p.locator('.turn-screen').wait_for(state='hidden')
        pause(520)
        after = ev(state)
        assert before == after, (before, after)

    def fruit():
        wait("S.screen==='fruit'&&S.party.pals.length===3")
        pause(850)
        assert ev("FT.mode==='mission' && FT.need===3")
        assert ev("""()=>{const r=$('ftAsk').getBoundingClientRect();
            return r.right<=innerWidth&&r.left>=FT.G.tx+FT.G.tw&&r.bottom<=FT.G.by}""")
        shot('fruit')
        # 잡아당기기와 같은 과일 두 번 누르기, 두 가지 방법으로 세 칸을 채워요.
        cdp = ctx.new_cdp_session(p)
        for i in range(3):
            x,y,z = ev("""()=>{const q=FT.fr.find(o=>!o.picked&&o.f===FT.target);
                const r=ctr(q.el);return [r.x,r.y,r.w]}""")
            if i==0:
                for t,dy in [('Start',0),('Move',z*.28),('Move',z*.75)]:
                    cdp.send('Input.dispatchTouchEvent', {'type':'touch'+t,'touchPoints':[{'x':x,'y':y+dy}]})
                cdp.send('Input.dispatchTouchEvent', {'type':'touchEnd','touchPoints':[]})
            else:
                p.touchscreen.tap(x,y)
                pause(170)
                p.touchscreen.tap(x,y)
            wait("n=>document.querySelectorAll('.ftQuota .got').length===n", arg=i+1)
            if i==0:
                turn_and_return("""[FT.stage,FT.askText,FT.got,FT.inB,
                    document.querySelectorAll('#fbask .pile').length,
                    document.querySelectorAll('.ftQuota .got').length]""")
            if i==1:
                shot('fruit-two')
        wait("FT.stage==='wash'&&FT.act")
        for _ in range(3):
            tap('#fbask')
            pause(340)
        wait("FT.stage==='scrub'")
        for _ in range(6):
            if not ev("FT.stage==='scrub'"):
                break
            tap('#fbasin')
            pause(300)
        wait("FT.stage==='share'&&FT.act")
        shot('share')
        for i in range(3):
            p.touchscreen.tap(*ev("i=>{const r=ctr(FT.pe[i].el);return [r.x,r.y]}",i))
            pause(430)
        wait("FT.stage==='party'")
        assert ev("FT.pe.every(p=>p.ate===1)")
        back('frBack')

    def decorate(tree):
        # 기차의 도착 놀이만 지정하고, 친구와 장식은 화면에 보이는 순서대로 눌러요.
        ev("""tree=>{S.party={n:0,pals:LAND.slice(0,3),from:tree?'snow':'field',
            play:tree?'tree':'party',step:'cake'};ckStart()}""", tree)
        pause(920)
        if ev("CK.stage==='pick'"):
            tap('.ckpick')
        if not tree:
            wait("document.querySelectorAll('.ckpz').length===3")
            pause(830)
            tap('.ckpz')
        wait("document.querySelectorAll('#ckTray .ti').length===4")
        pause(750)
        visible('#ckTray .ti', 4)
        for i in range(ev('CK.need')):
            tap('#ckTray .ti:nth-child(%d)' % (i % 4 + 1))
            pause(330)
            if i==1:
                wait('CK.decorated===2')
                turn_and_return('[CK.stage,CK.who.id,CK.decorated,ckAll().map(e=>[e._img,e._p])]')
        wait("CK.stage==='candle' && document.querySelector('#ckTray .glow')")
        pause(520)
        visible('#ckTray .ti', 5)
        name = 'tree' if tree else 'cake'
        shot(name)
        for _ in range(ev('CK.nc')):
            tap('#ckTray .glow')
            pause(450)
        wait("CK.stage==='song'")
        pause(1950)
        target = '.xmstar' if tree else '.ckn .flame'
        assert ev("""s=>[...document.querySelectorAll(s)].every(el=>
           el.getBoundingClientRect().top>$('ckStars').getBoundingClientRect().bottom)""", target)
        shot(name+'-lit')
        back('ckBack')

    try:
        p.goto(url, wait_until='domcontentloaded')
        wait("typeof HO!=='undefined'&&S.screen==='home'")
        if p.locator('#welcome').count():
            tap('#welcome')
            p.locator('#welcome').wait_for(state='detached')
        wait("!$('home').classList.contains('w-arriving')")
        print(size, ev('APP_VERSION'), flush=True)
        assert ev("""()=>[...document.querySelectorAll('#home .card.v73-mark b,#gift b')].every(e=>{
            const r=e.getBoundingClientRect();
            return !r.width || (r.bottom<=innerHeight-5 && r.top>=0 &&
                e.closest('button').contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)));
        })""")
        shot('map')
        tap('.map-signal')
        wait("document.querySelector('.map-cars.at-stop')")
        pause(220)
        tap('.map-signal')
        wait("!document.querySelector('.map-cars.at-stop')")
        tap('#goTrain')
        wait("!!RAIL.fr?.contentWindow?.__train")
        frame = next(f for f in p.frames if 'train/' in f.url)
        # 들판에 도착하도록 정하되 승차, 레버, 하차와 놀이 선택은 손으로 해요.
        frame.evaluate("__train.reset({a:'field',wx:'sunny',force:['cow','balloon']})")
        frame.wait_for_function("__train.pals.every(t=>t.sp.box)")
        pause(920)
        shot('station')
        for i in (1, 0):
            r = frame.evaluate('i=>__train.pals[i].sp.box', i)
            assert r['x']+r['w'] < w*.979 and r['y'] > 0, r
            p.touchscreen.tap(r['x']+r['w']/2, r['y']+r['h']/2)
            frame.wait_for_function("i=>__train.pals[i].st==='in'", arg=i)
        frame.locator('#lever').tap()
        frame.wait_for_function('__train.state().v>0')
        frame.evaluate("__train.jump(__train.state().stops.find(s=>s.kind==='station').seg-4,600)")
        frame.wait_for_function("document.querySelector('.pal.off')")
        # 아직 친구가 내리기 전부터 이번 역의 그림을 준비해야 해요.
        assert frame.locator('#ask-play img').get_attribute('src')=='../chars/ic_cake.webp'
        pause(600)
        for _ in range(2):
            r = frame.locator('.pal.off').first.bounding_box()
            assert r
            p.touchscreen.tap(r['x']+r['width']/2, r['y']+r['height']/2)
            pause(430)
        frame.wait_for_function("__train.state().ask")
        assert frame.evaluate("__train.pals.every(t=>t.st==='off')")
        assert frame.locator('#ask-play img').evaluate('i=>i.complete&&i.naturalWidth>0&&i.offsetWidth>0')
        # 나타나는 중에 눌러도 한 번이면 돼요. 자동 대기하는 locator.tap 대신 바로 눌러요.
        pause(160)
        r = frame.locator('#ask-play').bounding_box()
        assert r
        p.touchscreen.tap(r['x']+r['width']/2, r['y']+r['height']/2)
        fruit()

        tap('#goDraw')
        wait("S.screen==='draw'&&D.sil")
        pause(500)
        visible('#draw .tbtn,#draw .cbtn,#paintCv', 13)
        tap('#tools .tbtn:last-child')
        assert ev("D.tool==='eraser'")
        tap('#colors .cbtn:last-child')
        assert ev("D.tool==='crayon'")
        shot('draw')
        tap('#pageBtn')
        pause(660)
        visible('#pagePick .pickClose')
        shot('papers')
        tap('#pagePick .pickClose')
        tap('#tools .stamp')
        tap('#tools .stamp')
        pause(430)
        visible('#stampPick .pickClose')
        shot('stamps')
        tap('#stampPick .pickClose')
        back('drawBack')
        tap('#goMusic')
        wait("document.querySelectorAll('#muSongs button').length>=7")
        pause(1100)
        visible('#music .rbtn,#muSongs button', 11)
        shot('band')
        tap('#muSongs button:last-child')
        wait('!!MU.song')
        back('muBack')

        tap('#goBubble')
        wait("S.screen==='bubble'&&!!BB.wand")
        for i in (2, 3, 4):
            tap('#bbStars button:nth-child(%d)' % (i+1))
            wait('k=>BB.step===k', arg=i)
            pause(800)
        back('bbBack')
        decorate(False)
        decorate(True)
        tap('#goTown')
        wait('!!window.YJ?.shown')
        pause(1800)
        visible('#hud #home,#hud #note,.akB:not(.no)', 3)
        shot('town')
        assert not errors, errors
        print('PASS', size, flush=True)
    except Exception:
        print('FAIL', size, p.url, errors, flush=True)
        shot('error')
        raise
    finally:
        ctx.close()


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('sizes', nargs='*', default=['568x320','800x360','1024x768'])
    parser.add_argument('--shots', type=Path)
    args = parser.parse_args()
    if args.shots:
        args.shots.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='chrome', headless=True, args=['--mute-audio','--ignore-gpu-blocklist'])
        for size in args.sizes:
            run(browser, args.url, size, args.shots)
        browser.close()

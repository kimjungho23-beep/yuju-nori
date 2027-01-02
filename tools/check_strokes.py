"""Chrome에서 동물 색칠의 실제 펜·터치 신호와 완성된 선, 되돌리기를 검사해요.
python tools/check_strokes.py http://127.0.0.1:8791/
"""
import sys, math
from pathlib import Path
from playwright.sync_api import sync_playwright

url=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8791/'
out=Path(sys.argv[2]) if len(sys.argv)>2 else None
android='Mozilla/5.0 (Linux; Android 14; SM-X700) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36'
with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True,channel='chrome',args=['--mute-audio','--use-angle=d3d11','--ignore-gpu-blocklist'])
    ctx=browser.new_context(locale='ko-KR',has_touch=True,is_mobile=True,user_agent=android,service_workers='block',
                            viewport={'width':1280,'height':800},device_scale_factor=1.5)
    p=ctx.new_page()
    p.add_init_script("""localStorage.setItem('yj_hi',new Date().toDateString());localStorage.setItem('yj_pranks','0');
        Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false});""")
    e,wait,sleep=p.evaluate,p.wait_for_function,p.wait_for_timeout
    cdp=ctx.new_cdp_session(p)
    errors=[]
    p.on('pageerror',lambda err:errors.append(str(err)))
    p.goto(url,wait_until='domcontentloaded',timeout=60000)
    wait("typeof HO!=='undefined'&&S.screen==='home'")
    if p.locator('#welcome').count():   # 처음 켤 때의 환영 화면을 넘겨요
        p.touchscreen.tap(640,400)
        p.locator('#welcome').wait_for(state='detached')
    p.locator('#goDraw').tap()
    wait('!!D.sil')
    e("async()=>{await setPage(ALLCH.find(c=>c.id==='cat'));sayStop()}")
    sleep(450)
    version=e("APP_VERSION")
    print('app',version,flush=True)
    e("""()=>{
      const C=CanvasRenderingContext2D.prototype,g=C.getImageData;
      C.getImageData=function(x,y,w,h,...args){
        if(window.watch&&this.canvas===paintCv){watch.reads++;watch.bytes+=w*h*4;}
        return g.call(this,x,y,w,h,...args);
      };
      for(const k of ['pointerdown','pointerrawupdate','pointermove','pointerup']){
        const times=new WeakMap();
        window.addEventListener(k,event=>times.set(event,performance.now()),true);
        window.addEventListener(k,event=>{
          if(!window.watch||!times.has(event))return;
          const s=D.strokes.get(event.pointerId), W=watch;
          if(s&&!s.pending&&W.start===null)W.start=Math.round(event.clientX-W.x);
          W.log.push([k,performance.now()-times.get(event),event.pointerType]);
        });
      }
    }""")
    cdp.send('Emulation.setCPUThrottlingRate',{'rate':4})

    def photo(name):
        if out:p.screenshot(path=str(out/(version+'-'+name+'.jpg')),type='jpeg',quality=83,scale='css')
    def pen(phase,x,y):
        cdp.send('Input.dispatchMouseEvent',dict(type='mouse'+phase,x=x,y=y,pointerType='pen',
            button='left' if phase!='Moved' else 'none',buttons=0 if phase=='Released' else 1,
            force=0 if phase=='Released' else .48,clickCount=1 if phase!='Moved' else 0))
    def touch(phase,x,y):
        cdp.send('Input.dispatchTouchEvent',dict(type='touch'+{'Pressed':'Start','Moved':'Move','Released':'End'}[phase],
            touchPoints=[] if phase=='Released' else [dict(x=x,y=y,id=9,force=.5)]))

    for tool,dispatch in [('finger',touch),('pen',pen)]:
        r=p.locator('#paper').bounding_box()
        x0=r['x']+r['width']*.39
        y0=r['y']+r['height']*.49
        e('x=>{window.watch={x,reads:0,bytes:0,log:[],start:null}}',x0)
        dispatch('Pressed',x0,y0)
        for dx in (1,2,4,6,8,10,13,16,18,22,26,30,36):
            dispatch('Moved',x0+dx,y0)
        for j in range(140):
            dx=36+76*(1-math.cos(j*.14))
            dy=65*math.sin(j*.048)
            dispatch('Moved',x0+dx,y0+dy)
        dx=191
        dy=28
        dispatch('Moved',x0+dx,y0+dy)
        sleep(80)
        before=e("""([cx,cy])=>{const v=toPaper({clientX:cx,clientY:cy});
             return [watch.reads,watch.bytes,watch.start,trailCtx.getImageData(v.x,v.y,1,1).data[3],watch.log.length]}""",
             [x0+dx,y0+dy])
        photo(tool+'-moving')
        dispatch('Released',x0+dx,y0+dy)
        sleep(150)
        res=e("""()=>{const v=watch;window.watch=null;return v}""")
        a=sorted(row[1] for row in res['log'] if row[0] in ('pointermove','pointerrawupdate'))
        print(tool,'drag [reads, bytes, threshold, tip alpha, inputs]',before,'total reads',res['reads'],res['bytes'],
              'raw',sum(row[0]=='pointerrawupdate' for row in res['log']),'p95',round(a[int(len(a)*.95)],2),
              'max',round(max(a),2),flush=True)
        photo(tool+'-done')
        assert e("""([cx,cy])=>{const p=toPaper({clientX:cx,clientY:cy});
           return D.undo.length===1&&D.strokes.size===0&&pctx.getImageData(p.x,p.y,1,1).data[3]>180&&paintState().r>.02}""",[x0+dx,y0+dy])
        assert before[0]==before[1]==0 and before[3]>180 and 0<before[2]<=12,before
        assert res['reads']==1 and res['bytes']<3000000
        e("$('undoBtn').click()")
        sleep(200)
        assert e('D.undo.length===0&&paintState().r===0')
        print('PASS',tool,flush=True)
    cdp.send('Emulation.setCPUThrottlingRate',{'rate':1})
    sleep(1050)
    r=p.locator('#paper').bounding_box();x=r['x']+r['width']*.42;y=r['y']+r['height']*.5
    def undo():e("$('undoBtn').click()");sleep(90)
    def zero():assert e("!trace&&!puffNow&&!D.strokes.size&&!D.undo.length&&!paintState().r&&!tipOwner"),e('[!!trace,!!puffNow,D.strokes.size,D.undo.length,paintState().r,!!tipOwner]')
    def swipe(what):
        what('Pressed',x,y);sleep(540)
        if what==pen:assert e('!puffNow&&!D.undo.length&&!!tipOwner')
        for i in range(17):what('Moved',x+i*7,y-i*2)
        assert e("!!trace")
        what('Released',x+112,y-32);sleep(370)
        assert e("D.undo.length===1&&paintState().r>0")
        undo();zero()
    def drag():
        touch('Pressed',x,y)
        for i in range(1,12):touch('Moved',x+i*10,y+i*4)
        touch('Released',x+110,y+44)
    swipe(touch);print('held finger + undo OK',flush=True)
    swipe(pen);print('held pen + undo OK',flush=True)
    sleep(1030)
    drag();sleep(350)
    before=e('paintState().r')
    assert before>0
    e("$('clearBtn').click()");sleep(400)
    assert e("!paintState().r")
    undo();assert e("paintState().r")==before;undo();zero()
    print('clear restore OK',flush=True)
    e("D.tool='stamp'")
    p.touchscreen.tap(x,y);wait("D.undo.length===1&&!paper.querySelector('.stampFx')")
    e("D.tool='eraser'")
    drag();sleep(130)
    assert e('D.undo.length===2&&D.undo[1].patches.some(t=>t.c===lctx)')
    undo();undo();zero();print('stamp eraser undo OK',flush=True)
    e("D.tool='crayon'")
    for k in range(9):drag()
    assert e('D.undo.length===8')
    for k in range(8):undo()
    assert e("paintState().r>0") and e("!D.undo.length")
    print('undo cap OK',flush=True)
    e("async()=>{await setPage(ALLCH.find(c=>c.id==='cat'));}")
    def multi(phase,ps):
        cdp.send('Input.dispatchTouchEvent',dict(type='touch'+phase,touchPoints=[dict(x=a,y=b,id=c) for a,b,c in ps]))
    multi('Start',[(x,y,1)]);multi('Move',[(x+30,y+40,1)])
    multi('Start',[(x+30,y+40,1),(x+160,y,2)])
    multi('Move',[(x+74,y+50,1),(x+80,y-56,2)]);multi('End',[])
    sleep(310);assert e("!trace&&!D.strokes.size&&paintState().r>0")
    while e("D.undo.length"):undo()
    zero();print('two fingers + undo OK',flush=True)
    p.touchscreen.tap(x,y);undo();sleep(420);zero();print('early undo OK',flush=True)
    print('errors',errors,flush=True)
    assert not errors
    browser.close()

"""유주 놀이터 음성 재생 검증 (Python 3 · Playwright · Chrome, 임시 프로필).
python tools/check_voice.py [inventory clips games quick fallback offline]
python tools/check_voice.py --live games quick offline
python tools/check_voice.py fork_fast fork_normal
python tools/check_voice.py mix             # 곡 전환·음성 시작 위치·기차 복귀·음소거
python tools/check_voice.py guides visibility paint music shadow bubble birthday xmas
python tools/check_voice.py cold   # 기본 설치만 하고 인터넷을 끈 상태에서 그림과 녹음 확인
python tools/check_voice.py warm   # 로컬에서 연결 복구·전체 저장 후 실제 오프라인 28개
python tools/check_voice.py device # 선택: 설치된 로컬 한국어가 있을 때만 무음 합성 시험
실제 MP3는 음소거로 재생하고, 기기 대안은 device를 명시하지 않으면 모의 음성만 사용한다.
"""
import argparse
import contextlib
import http.server
import io
import json
import os
from pathlib import Path
import re
import threading
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
os.chdir(root)
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--live', action='store_true')
parser.add_argument('cases', nargs='*')
args=parser.parse_args()
cases=['inventory','clips','games','quick','fallback','offline']
extra=['cold','fork_fast','fork_normal','guides','visibility','device','warm','paint','music','shadow','bubble','birthday','xmas','mix','scratch','settings','small']
if not set(args.cases)<=set(cases+extra):parser.error(', '.join(cases+extra))
version=re.search(r"(?:const|window\.)\s*APP_VERSION='(v[0-9]+)'",Path('index.html').read_text(encoding='utf8'))[1]
class Handler(http.server.SimpleHTTPRequestHandler):
    # 수천 개의 설치 파일을 시험할 때 같은 연결을 다시 써요.
    protocol_version = 'HTTP/1.1'
    disable_nagle_algorithm = True

    def log_message(self,*a):
        pass
    def handle(self):
        with contextlib.suppress(ConnectionResetError,ConnectionAbortedError,BrokenPipeError):
            super().handle()
    def send_head(self):
        path=urlsplit(self.path).path
        if '..' in path or not re.fullmatch(r'/(?:index\.html|classic\.html|sw\.js|manifest\.json|(?:offline|chars|js|css|music|icons|sfx|voice|world|train)/[a-zA-Z0-9_./-]+)?',path):
            self.send_error(404)
            return None
        # 브라우저가 앞의 긴 무음을 건너뛰도록 실제 서버처럼 MP3 구간 요청에 응답한다.
        part=re.fullmatch(r'bytes=(\d+)-(\d*)',self.headers.get('Range',''))
        if part and path.endswith('.mp3'):
            mp3=Path(self.translate_path(path))
            if mp3.is_file():
                size=mp3.stat().st_size
                start,end=int(part[1]),min(int(part[2] or size-1),size-1)
                if start>end:
                    self.send_error(416)
                    return None
                self.send_response(206)
                self.send_header('Content-Type','audio/mpeg')
                self.send_header('Accept-Ranges','bytes')
                self.send_header('Content-Range',f'bytes {start}-{end}/{size}')
                self.send_header('Content-Length',str(end-start+1))
                self.end_headers()
                with mp3.open('rb') as src:
                    src.seek(start)
                    return io.BytesIO(src.read(end-start+1))
        return super().send_head()
class Server(http.server.ThreadingHTTPServer):
    request_queue_size=64
server=None
if args.live:
    base='https://kimjungho23-beep.github.io/yuju-nori/'
else:
    server=Server(('127.0.0.1',0),Handler)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    base='http://127.0.0.1:%d/'%server.server_port

vmInit="""window.actual=window.speechSynthesis;window.koLocalCount=()=>actual?.getVoices().filter(v=>v.localService===true&&v.lang.startsWith('ko')).length??0;
koLocalCount();
Object.defineProperty(window,'speechSynthesis',{configurable:true,value:undefined});
window.vmEvents=[];window.vmResumes=[];let eventTimes=()=>Math.round(performance.now());
const seenAudio=new WeakSet();
const origPlay=HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play=function(...args){
 if(this.src.includes('/voice/g5/')||this.src.includes('/voice/f1/')){
  const h=()=>this.src.split('/').pop().split('.')[0];
  const log=(evt)=>{
   const row=[evt,h(),Math.round(this.currentTime*1000),Math.round(this.duration*1000)||0,eventTimes()];
   // Chrome이 앞의 무음을 건너뛰며 같은 위치에서 playing → waiting → playing을 알리기도 해요.
   // 새 play() 요청이 없고 한 프레임 안에 같은 위치로 돌아온 경우만 따로 기록해요.
   const a=vmEvents.at(-2),b=vmEvents.at(-1);
   if(evt==='playing'&&a?.[0]==='playing'&&b?.[0]==='waiting'&&a[1]===row[1]&&b[1]===row[1]
      &&a[2]===row[2]&&b[2]===row[2]&&row[4]-a[4]<=17){vmResumes.push(row);return;}
   vmEvents.push(row);
  };
  if(!seenAudio.has(this)){seenAudio.add(this);for(const evt of ['playing','ended','pause','error','waiting'])this.addEventListener(evt,()=>log(evt),true);}
  log('request');
 }
 return origPlay.apply(this,args);
};"""
def open_ctx(browser,offline=False,portrait=False):
    global ctx,p,e,wait,sleep,cdp,errors
    ctx=browser.new_context(viewport={'width':800 if portrait else 1280,'height':1280 if portrait else 800},
                            locale='ko-KR',has_touch=True,service_workers='allow' if offline else 'block')
    ctx.route('**/*',lambda rt:rt.continue_() if rt.request.url.startswith(base) else rt.abort())
    p=ctx.new_page()
    p.set_default_timeout(20000 if args.live else 12500)
    # Warm-up of the *whole* pack remains disabled, so a cold installation is tested on its own.
    p.add_init_script('Object.defineProperty(navigator,"onLine",{configurable:true,get:()=>false});localStorage.setItem("yj_music","0");localStorage.setItem("yj_hi",new Date().toDateString());')
    if offline:p.add_init_script('try{localStorage.setItem("yj_sw","1")}catch(e){}')   # 이 컴퓨터 주소에서는 이 표시가 있어야 오프라인 저장이 켜짐
    p.add_init_script(vmInit)
    cdp=ctx.new_cdp_session(p)
    errors=[]
    p.on('pageerror',lambda x:errors.append(str(x)))
    e,wait,sleep=p.evaluate,p.wait_for_function,p.wait_for_timeout
    p.goto(base,wait_until='domcontentloaded',timeout=50000)
    wait("typeof APP_VERSION!=='undefined' && typeof HO!=='undefined' && S.screen==='home'")
    assert e('APP_VERSION')==version
    if p.locator('#welcome').count():   # 처음 켤 때의 환영 화면을 넘겨요
        p.touchscreen.tap(400 if portrait else 640,640 if portrait else 400)
        p.locator('#welcome').wait_for(state='detached')
    # 까꿍 놀이는 열 때마다 순서가 바뀌어요(js/round.js). 시험은 늘 같은 순서로 돌려요
    e('()=>{pkBegin=()=>{PK.ord=[0,1,2];PK.step=0;}}')
def pt(selector):
    b=p.locator(selector).first.bounding_box()
    assert b,selector
    c=[b['x']+b['width']/2,b['y']+b['height']/2]
    assert e('([x,y])=>x>0&&y>0&&x<innerWidth&&y<innerHeight',c),(selector,c)
    return c
def tap(sel):
    p.touchscreen.tap(*pt(sel))
def touch(phase,*pts):
    cdp.send('Input.dispatchTouchEvent',dict(type='touch'+phase,touchPoints=[dict(x=t[0],y=t[1],id=i+1) for i,t in enumerate(pts)]))
def rotate(portrait):
    p.set_viewport_size({'width':800 if portrait else 1280,'height':1280 if portrait else 800})
    sleep(720)
def check_clean():
    assert not errors,errors
    assert not e('Array.from(window.VMISS||[])'),e('Array.from(window.VMISS||[])')
def go_home(back):
    tap('#'+back)
    wait("S.screen==='home'")
    sleep(330)
    assert e("!SAY.u&&!SAY.busy&&!SAY.q&&!SAY.steps.length&&(!VA||VA.paused)&&$('voiceCaption').hidden")
    check_clean()
def h(t):
    b=t.encode("utf-16-le")
    v=0x811c9dc5
    for i in range(0,len(b),2):
        v=((v^(b[i]+(b[i+1]<<8)))*0x01000193)&0xffffffff
    return '%08x'%v

added=["b10f1eab","3c7e8c00","68004364","6dc6b186","675ce950","22f0aaec","bbe1eb59","9ac14948","c67ede5f","dd4ce133","23290f6b","bdfe5e3c","a233e8d8","24bed9de","c6ac6a63","50eca9a4","34543801","51286259","619f8690","661015e3","0da494f5","36edaa6f","c23803bb","ace2a7d0","825766fe","b361406d","201e62df","673d654d"]
def priorities(rows):
    fixed={
        '바다 친구들 퍼즐이에요','숲속 친구들 퍼즐이에요','그림 그려요','병원 놀이해요','비눗방울 놀이해요','까꿍 놀이해요',
        '그림자 맞추기 해요','친구를 톡 누르고, 같은 그림자를 톡 눌러요!','우리 숨을게! 잘 봐!',
        '기차를 톡 누르면 빵빵 해요!','친구들을 기차에 태워요! 친구를 톡 눌러요','친구들이 다 모였어요! 이제 파티 간식을 준비해요!',
        '뭐 하고 놀까요? 진흙 놀이? 물감 놀이? 톡 골라요!','재료를 냄비에 퐁당 넣어요!','진흙 놀이? 물감 놀이? 톡 골라요!','자고 있는 친구를 톡 깨워요!',
        '손가락으로 휘휘 저어요!','누구일까요?','어디 숨었을까요?','여기에 놓아요','하나','둘','셋','안녕! 반가워!',
    }
    markers=['친구 악단이에요! 쉿','배고파요! 맛있는','예쁘게 칠해요! 톡 눌러 봐요','진흙 웅덩이를 찾았어요!','물감 놀이를 해요!',
             '파티 하는 날이에요!','비눗방울을 만들어요!','숨을게, 잘 봐!','간식 준비 끝!','누구 그림자일까요?','유주야 안녕!','유주야 좋은 아침!']
    return sorted(set(added)|{h(r['t']) for r in rows if r['tag'] in ('name','num') or r['t'] in fixed or any(m in r['t'] for m in markers)})

cards=[('Puzzle','gameBack'),('Draw','drawBack'),('Hosp','hoBack'),('Bubble','bbBack'),('Peek','pkBack'),('Music','muBack'),('Shadow','shBack')]

def audit_decode():
    import base64, hashlib
    files=sorted(Path('voice/g5').glob('*.mp3'))
    assert len(files)>1800
    sig={};out=[]
    for idx in range(0,len(files),48):
        rows=[]
        for m in files[idx:idx+48]:
            x=m.read_bytes(); rows.append([m.stem,base64.b64encode(x).decode('ascii')])
            sig.setdefault(hashlib.sha256(x).hexdigest(),[]).append(m.stem)
        out.extend(e("""async rows=>{
          const c=window.vDecode||(window.vDecode=new OfflineAudioContext(1,128,24000));
          const results=[];
          for(const [h,b] of rows){
            const x=await c.decodeAudioData(Uint8Array.from(atob(b),x=>x.charCodeAt(0)).buffer);
            const v=x.getChannelData(0);let sum=0;
            for(const n of v)sum+=n*n;
            results.push([h,x.duration,Math.sqrt(sum/v.length)]);
          }return results;
        }""",rows))
    assert len(out)==len(files)
    silent=[h for h,d,r in out if r<.004 or d<.15]
    print('decoded',len(out),'silent_or_empty',silent,'dupes',[v for v in sig.values() if len(v)>1], 'duration',[round(min(x[i] for x in out),4) for i in (1,2)],flush=True)
    assert not silent
def audit_play():
    # Never use browser/server synthesis during this test. Playback events come from real muted HTMLMediaElements.
    tap('#goDraw');wait('S.screen==="draw"');tap('#drawBack');wait('S.screen==="home"');sleep(320)
    sentences=json.loads(Path('tools/voice/lines.json').read_text(encoding='utf-8'))
    hashes=e('xs=>xs.map(s=>vHash(s.t))',sentences)
    for h in added:
        t=sentences[hashes.index(h)]['t']
        e("t=>{vmEvents.length=0;say(t);}",t)
        wait('!SAY.busy')
        r=e("h=>vmEvents.filter(z=>['request','playing','error','ended'].includes(z[0])&&z[1]===h)",h)   # 뒤따라 나오는 첫 화면 인사말은 셈하지 않음
        assert [z[0] for z in r]==['request','playing','ended'] and r[-1][2]>250,r
        print('play',h,r[-1][2],t,flush=True)
    assert not e("Array.from(window.VMISS||[])")


def audit_inventory():
    import subprocess, sys
    subprocess.run([sys.executable,'-X','utf8','-E','-P','-B','tools/voice/collect.py','--check'],check=True)
    rows=json.loads(Path('tools/voice/lines.json').read_text('utf8'))
    literals=json.loads(Path('tools/voice/literals.json').read_text('utf8'))
    actual=e(Path('tools/voice/gen.js').read_text('utf8'),literals)
    # 전체 팩에는 마을과 예전 놀이의 문장도 있다. 지금 앱이 부르는 문장은 모두 팩에 있어야 한다.
    required={r['t'] for r in actual}
    missing=required-{r['t'] for r in rows}
    assert not missing,sorted(missing)
    hashes=[h(r['t']) for r in rows]
    assert e('a=>a.map(x=>vHash(sayText(x.t)))',rows)==hashes
    assert sorted(hashes)==e('Array.from(VSET).sort()')
    assert len(set(hashes))==len(rows)
    files={x.stem for x in Path('voice/g5').glob('*.mp3')}
    assert set(hashes)<=files
    friends={x.stem for x in Path('voice/f1').glob('*.mp3')}
    assert set(e('Array.from(FSET)'))==friends
    for pack,expected in [('g5',set(hashes)),('f1',friends)]:
        table=e("pack=>VOICE_MIX['voice/'+pack]",pack)
        assert set(table)==expected and all(t>=0 and 0<v<=1 for t,v in table.values())
    assert set(priorities(rows))<=set(hashes)
    print('inventory',len(rows),'current',len(required),'friends',len(friends),'files',len(files),'unused',sorted(files-set(hashes)))
    audit_decode()

def audit_cards(quick=False):
    for name,back in cards:
        e('vmEvents.length=0')
        tap('#go'+name)
        wait("S.screen!=='home'&&vmEvents.some(z=>z[0]==='playing')")
        if quick:
            sleep(450)
            assert e('SAY.busy&&VA&&!VA.paused&&VA.currentTime>0')
        else:
            wait("vmEvents.some(z=>z[0]==='ended')")
        events=e("vmEvents.filter(z=>['request','playing','ended','error'].includes(z[0]))")
        assert events[0][:2]==['request',events[1][1]] and events[1][0]=='playing',events
        assert not any(z[0]=='error' for z in events),events
        if not quick:
            assert events[2][0]=='ended' and events[2][1]==events[0][1] and events[2][2]>250,events
        print('card',name,events[:3],flush=True)
        go_home(back)
    sleep(1000)
    assert e("S.screen==='home'&&!SAY.busy")

def audit_queue():
    e('vmEvents.length=0')
    tap('#goShadow')
    wait("SAY.q?.t==='친구를 톡 누르고, 같은 그림자를 톡 눌러요!'")
    e("""()=>{say(SAY.u.t);say(SAY.q.t);say('펭귄!');say('상어!');say('문어!');}""")
    assert e("SAY.q?.t==='친구를 톡 누르고, 같은 그림자를 톡 눌러요!'")
    wait("vmEvents.filter(z=>z[0]==='ended').length>=2")
    events=e("vmEvents.filter(z=>['request','playing','ended'].includes(z[0]))")
    assert [z[0] for z in events[:6]]==['request','playing','ended']*2,events
    assert events[3][1]==h('친구를 톡 누르고, 같은 그림자를 톡 눌러요!') and events[2][-1]<=events[3][-1],events
    go_home('shBack')
    e("vmEvents.length=0")
    e("()=>{S.party={n:0,pals:[],from:'',play:''};trStart()}")   # 카드는 없어졌고, 새 기차가 안 열릴 때만 나오는 옛 기차
    wait("TR.stage==='ride'")
    wait("vmEvents.some(z=>z[0]==='ended'&&z[1]==='dd4ce133')")
    assert e("vmEvents.filter(x=>x[0]==='playing'&&x[1]==='dd4ce133').length") == 1
    print('rapid same/different and train guide completed',e("vmEvents.filter(x=>x[0]==='ended')"))
    go_home('trBack')

def audit_fallback():
    # A real recorded prompt is blocked *only within this browser context*.
    key='dd4ce133'
    path=base+'voice/g5/'+key+'.mp3'
    ctx.route(path,lambda r:r.abort())
    tap('#goDraw')
    wait("S.screen==='draw'")
    go_home('drawBack')
    e("say('화면을 꾹 누르면 기차가 달려요!')")
    wait("!$('voiceCaption').hidden")
    assert p.locator('#voiceCaption').is_visible()
    assert e("$('voiceCaption').textContent")== '화면을 꾹 누르면 기차가 달려요!'
    e("say('안녕! 반가워!','step')")
    wait("!SAY.busy")
    assert e("vmEvents.some(z=>z[0]==='ended'&&z[1]===vHash('안녕! 반가워!'))&&$('voiceCaption').hidden")
    e("""()=>{
      window.fakeLog=[];
      window.SpeechSynthesisUtterance=class{constructor(t){this.text=t;}};
      Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
        getVoices:()=>[{lang:'ko-KR',name:'remote',localService:false},{lang:'en-US',name:'English',localService:true}],
        cancel(){},speak(u){fakeLog.push([u.text,u.voice.name]);u.onstart();setTimeout(()=>u.onend(),90);}
      }});
      say('화면을 꾹 누르면 기차가 달려요!');
    }""")
    wait("!$('voiceCaption').hidden")
    assert e("fakeLog.length===0")
    e("""()=>{sayStop();const previous=speechSynthesis.getVoices;
      speechSynthesis.getVoices=()=>[...previous(),{lang:'ko-KR',name:'local',localService:true}];
      say('화면을 꾹 누르면 기차가 달려요!');}""")
    wait("fakeLog.length&&!SAY.busy")
    assert e("fakeLog")==[['화면을 꾹 누르면 기차가 달려요!','local']]
    e("""()=>{speechSynthesis.speak=u=>u.onerror();say('화면을 꾹 누르면 기차가 달려요!');}""")
    wait("!$('voiceCaption').hidden")
    e('sayStop()')
    ctx.unroute(path)
    e("""()=>{window.realPlay=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(...a){return this.src.includes('/voice/')?
        Promise.reject(new DOMException('Test','AbortError')):realPlay.apply(this,a);};
      say('안녕! 반가워!');}""")
    wait("!$('voiceCaption').hidden")
    e("()=>{sayStop();HTMLMediaElement.prototype.play=realPlay;}")
    print('Korean local voices on device:', e('koLocalCount()'))
    print('MP3 network failure, no API, remote exclusion, mock local voice, rejected speech, AbortError passed')
def check_storage(full=False):
    e('openParent()')
    wait("!$('offlineState').hidden && +$('offlineState').dataset.total===VSET.size+FSET.size")
    count,total,line=e("()=>{const l=$('offlineState');return [+l.dataset.saved,+l.dataset.total,l.textContent]}")
    print('parent storage',count,total,line,flush=True)
    assert (count==total)==full and '인터넷 없이' in line
    e('closeParent()')
    return count

def base_install():
    wait("navigator.serviceWorker?.controller!=null",timeout=180000 if args.live else 60000)
    pinned=e("""async()=> (await (await caches.open('yuju-files-1')).keys()).filter(r=>r.url.includes('/voice/g5/')).map(r=>r.url.split('/').pop().split('.')[0])""")
    rows=json.loads(Path('tools/voice/lines.json').read_text('utf8'))
    expect=set(priorities(rows))|{h(r['t']) for r in rows if r['tag'] in ('pz','intro','draw')}
    assert expect<=set(pinned), sorted(expect-set(pinned))
    assert check_storage()==len(pinned)
    return pinned

def test_cold():
    base_install()
    ctx.set_offline(True)
    p.reload(wait_until='domcontentloaded')
    wait("typeof HO!=='undefined'&&S.screen==='home'")
    assert e('APP_VERSION')==version
    test_scratch()

def first_install():
    pinned=base_install()
    # 기본 설치에 없는 나머지 녹음도 받도록 여기서만 연결을 켜요.
    e("()=>{Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>true});voiceWarm();}")
    wait("!voiceWarming",timeout=240000 if args.live else 140000)
    saved=e("async()=> (await (await caches.open('yuju-voice-g5')).keys()).map(r=>r.url.split('/').pop().split('.')[0])")
    assert set(e('Array.from(VSET)'))==set(saved+pinned) and set(saved).isdisjoint(pinned)
    check_storage(full=True)
    ctx.set_offline(True)
    p.reload(wait_until='domcontentloaded')
    wait("typeof HO!=='undefined'&&S.screen==='home'")
    assert e('APP_VERSION')==version
    # Confirm support for Chrome/Safari partial audio requests on the cached file.
    assert e("""async()=>{const r=await fetch(vPath('dd4ce133'),{headers:{Range:'bytes=1-12'}});
                       return [r.status,(await r.arrayBuffer()).byteLength]}""")==[206,12]


def audit_device():
    # Explicit opt-in only; in this temporary profile use a silent, installed Korean voice.
    wait('koLocalCount()>0')
    path=base+'voice/g5/dd4ce133.mp3'
    ctx.route(path,lambda r:r.abort())
    tap('#goDraw')
    wait("S.screen==='draw'")
    go_home('drawBack')
    e("""()=>{
      window.deviceEvents=[];
      Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
        getVoices:()=>actual.getVoices().filter(v=>v.localService===true&&/^ko/i.test(v.lang)),
        cancel:()=>actual.cancel(),
        speak(u){
          if(u.voice?.localService!==true||!/^ko/i.test(u.voice.lang)||u.text!=='화면을 꾹 누르면 기차가 달려요!')
            throw new Error('local Korean test only');
          u.volume=0;
          deviceEvents.push(['submit',u.voice.lang,u.voice.localService,u.volume]);
          for(const k of ['start','end','error'])u.addEventListener(k,evt=>deviceEvents.push([k,evt.elapsedTime,evt.error]));
          actual.speak(u);
        }
      }});
      say('화면을 꾹 누르면 기차가 달려요!');
    }""")
    wait("!SAY.busy",timeout=25000)
    print('Korean local voice verification',e("deviceEvents"))
    assert e("deviceEvents.map(x=>x[0]).join(',')==='submit,start,end'")
    ctx.unroute(path)

def audit_warm():
    # Local only: start without an active connection, reconnect and keep the entire requested pack.
    assert not args.live
    wait("navigator.serviceWorker?.controller!=null",timeout=60000)
    e("""()=>{Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>true});
        window.dispatchEvent(new Event('online'));}""")
    wait("voiceWarming")
    wait("!voiceWarming",timeout=140000)
    saved=e("async()=> (await (await caches.open('yuju-voice-g5')).keys()).map(r=>r.url.split('/').pop().split('.')[0])")
    required=e("Array.from(VSET)")
    # 기본 녹음은 일반 파일 저장소에서 해시로 관리한다.
    pinned=e("""async()=> (await (await caches.open('yuju-files-1')).keys()).filter(r=>r.url.includes('/voice/g5/')).map(r=>r.url.split('/').pop().split('.')[0])""")
    assert set(required)<=set(saved+pinned),sorted(set(required)-set(saved+pinned))
    print('local reconnect cache',len(required),len(saved),flush=True)
    ctx.set_offline(True)
    p.reload(wait_until='domcontentloaded')
    wait("typeof HO!=='undefined'&&S.screen==='home'")
    audit_play()

# 실제 터치만 보낸다. JS는 화면 위치·게임 진행·재생 증거를 읽는 용도다.
def point(expr):
    x,y=e("()=>{const n="+expr+";const r=ctr(n);return [r.x,r.y]}")
    assert e("([x,y])=>x>0&&y>0&&x<innerWidth&&y<innerHeight",[x,y]),(expr,x,y)
    return x,y
def hit(expr):
    p.touchscreen.tap(*point(expr))
def swipe(src,dst,cancel=False,steps=10):
    touch('Start',src)
    for i in range(1,steps+1):
        touch('Move',[src[j]+(dst[j]-src[j])*i/steps for j in range(2)])
    touch('Cancel' if cancel else 'End')
def scrub(expr,active):
    for attempt in range(3):
        if not e(active):return
        x,y,w,h=e("()=>{const r=("+expr+").getBoundingClientRect();return [r.left,r.top,r.width,r.height]}")
        for n in range(10):
            if not e(active):return
            row=y+h*(n+.5)/10
            swipe([x+w*.03,row],[x+w*.97,row],steps=10)
    assert not e(active),(expr,active)
def report(label):
    events=e("""()=>{const s=k=>vmEvents.filter(x=>x[0]===k).map(x=>x[1]);
                     return {screen:S.screen,started:s('playing'),ended:s('ended'),failed:s('error')};}""")
    print(label,events['screen'],'played',len(events['started']),'ended',len(events['ended']),'errors',events['failed'],flush=True)
    assert events['started'] and events['ended'] and not events['failed'],events
    check_clean()
def test_paint():
    tap('#goDraw')
    wait("!!D.sil&&!!D.box")
    # 아직 하얀 곳 하나 (친구 모양 안쪽, 160x110으로 줄인 종이의 한 칸 = 종이 10)
    def spot():
        return e("""()=>{
          const r=paper.getBoundingClientRect(),m=paintLook(),spots=[];
          for(let y=2;y<MH-2;y++)for(let x=2;x<MW-2;x++){
            const i=y*MW+x;
            if([0,2,-2,2*MW,-2*MW].every(k=>D.sil[i+k])&&m[4*i+3]<16)
              spots.push([r.left+r.width*(x+.5)/MW,r.top+r.height*(y+.5)/MH]);
          }return spots[spots.length>>1]||null;
        }""")
    pt0=spot()
    touch('Start',pt0)
    touch('Cancel')
    wait('D.strokes.size===0',timeout=1200)
    assert e('D.undo.length===0&&D.strokes.size===0&&paintState().r===0')
    p.touchscreen.tap(*pt0)
    wait("D.undo.length===1&&paintState().r>.02")
    sleep(400)
    tap('#undoBtn')
    wait("D.undo.length===0&&paintState().r===0")
    rotate(True)
    for j in range(60):
        if e('D.alive'):break
        loc=spot()
        if not loc:break
        if j in (1,3,5):
            tap('#colors .cbtn:nth-child('+str(j+1)+')')
        p.touchscreen.tap(*loc)
        sleep(420)
    wait("D.alive&&$('dmWand').classList.contains('on')")
    print('paint',e('[D.page,paintState().r,paintState().n]'))
    tap('#dmWand')
    wait("!!document.querySelector('#drawMagic.on .dmFriend')")
    sleep(1300)
    tap('.dmFriend')
    wait("DM.n===1")
    sleep(3300)
    tap('#dmReturn')
    wait("!$('drawMagic').classList.contains('on')")
    wait("!!document.querySelector('.dmNext')")
    report('puff / undo / rotate / magic / return / next')
    go_home('drawBack')
def test_scratch():
    tap('#goDraw')
    wait('!!D.sil')
    previous=None
    for name,cue in [('night','밤하늘'),('sand','모래'),('snow','눈밭'),('grove','낙엽')]:
        tap('#pageBtn')
        wait("document.querySelectorAll('#pagePick.on [data-paper]').length===4")
        assert not e("$('cheer').classList.contains('on')||SAY.busy")
        e('vmEvents.length=0')
        p.locator('[data-paper="'+name+'"]').tap()
        wait("D.scratch?.pts?.length>0&&vmEvents.some(r=>r[0]==='playing')")
        assert e("cue=>SAY.u?.t.includes(cue)",cue),e("SAY.u?.t")
        r=p.locator('#paper').bounding_box()
        ch,x,y=e('[D.scratch.ch.id,D.scratch.cx/PW,D.scratch.cy/PH]')
        assert ch!=previous
        previous=ch
        # 실제 터치로 긁어서 찾고, 끝나자마자 종이를 바꿔요.
        for dy in [0,.12,-.12,.21,-.21]:
            for dx in [0,.085,-.085,.165,-.165]:
                p.touchscreen.tap(r['x']+r['width']*(x+dx),r['y']+r['height']*(y+dy))
                if e('D.scratch.done'):break
            if e('D.scratch.done'):break
        wait("D.scratch.done&&$('cheer').classList.contains('on')")
        assert not e("vmEvents.some(r=>r[0]==='error')")
        print('scratch',name,ch,flush=True)
    tap('#pageBtn')
    p.locator('#pagePick .pickClose').tap()
    sleep(750)
    assert e("D.scratch.done&&!SAY.busy&&!document.querySelector('.scrBit,#pagePick.on,#cheer.on')")
    go_home('drawBack')

def test_settings():
    x,y=pt('#title')
    touch('Start',[x,y])
    wait("$('parent').classList.contains('on')")
    touch('End')
    sleep(280)
    assert e("APP.pranks.enabled&&$('pNew').offsetHeight===0&&!document.querySelector('.ego-bubble')")
    for index,level in enumerate([.32,.6,1,.32]):
        tap('#fxSeg button:nth-child('+str(index%3+1)+')')
        wait('v=>Math.abs(AU.fx.gain.value-v)<.001',arg=level)
        assert e('Math.abs(AU.master.gain.value-.9)<.001')
    tap('#prankSeg button:first-child')
    assert e("!APP.pranks.enabled&&!APP.pranks.canSay&&localStorage.getItem('yj_pranks')==='0'")
    tap('#parentX')
    assert e("!$('parent').classList.contains('on')")
    p.reload(wait_until='domcontentloaded')
    wait("typeof HO!=='undefined'&&!!window.RoundEngine")
    assert e("!APP.pranks.enabled&&APP.effects.value===.32")
    e('openParent()')
    sleep(300)
    tap('#prankSeg button:last-child')
    assert e("APP.pranks.enabled&&APP.pranks.canSay")
    tap('#parentX')
    print('effect levels, parent settings persisted, greeting stopped, update hidden',flush=True)

def test_small():
    for width,height in [(320,568),(390,844),(844,390)]:
        p.set_viewport_size({'width':width,'height':height})
        sleep(450)
        for name,back in [('Draw','drawBack'),('Bubble','bbBack'),('Peek','pkBack')]:
            tap('#go'+name)
            wait("S.screen!=='home'")
            sleep(520)
            issues=e("""()=>{const a=[...document.querySelectorAll('.screen.on .topbar button,#draw.on .dtop button,#draw.on #paper')].filter(el=>el.offsetWidth);
            return a.flatMap(el=>{const r=el.getBoundingClientRect(),c=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
              return r.left < -1 || r.right>innerWidth+1 || r.bottom>innerHeight+1 || r.top < -1 || !el.contains(c) ? [el.id||el.className]:[];});}""")
            assert not issues,(width,name,issues)
            go_home(back)
        print('toolbar and paper',width,height,flush=True)

def test_music():
    tap('#goMusic')
    wait("MU.step===0&&MU.keys.length===8")
    origin=e("MU.world")
    for i in range(8):
        hit("MU.keys["+str(i)+"]")
        sleep(195)
    for echo in (0,1):
        wait("MU.song?.echo==="+str(echo)+"&&!MU.demo",timeout=20000)
        if echo==0:
            hit("MU.keys[(MU.song.seq[0]+1)%8]")
            assert e("MU.pos===0")
            rotate(True)
        for i in e('MU.song.seq'):
            hit("MU.keys["+str(i)+"]")
            sleep(220)
    wait("MU.step===2&&$('muSongs').classList.contains('pick')")
    rotate(False)
    tap('#muSongs button')
    wait("MU.song&&MU.pos===0")
    print('music',e('[MU.song.name,MU.song.seq.length]'))
    for _ in range(64):
        if not e("MU.step===2&&MU.song&&!MU.demo"):break
        hit("MU.keys[MU.song.seq[MU.pos]]")
        sleep(185)
    wait("MU.step===3&&!!document.querySelector('#muArea .munight')",timeout=40000)
    wait("MU.step===0",timeout=55000)
    assert e("MU.world")!=origin
    report('wake / wrong / both echoes / concert / next band')
    go_home('muBack')
def test_shadow():
    tap('#goShadow')
    for k,n in enumerate((2,3)):
        wait("SH.mode==='match'&&SH.step==="+str(k))
        sleep(650)
        for i in range(n):
            s="SH.items["+str(i)+"]"
            hit(s+'.shd')
            if not i and not k:
                hit("SH.items[1].f")
                sleep(580)
                assert e("SH.sought===SH.items[0]&&SH.done===0")
                wait("vmEvents.some(z=>z[0]==='ended'&&z[1]==='673d654d')")
            hit(s+'.f')
            wait("SH.done==="+str(i+1))
            sleep(490)
    wait("SH.mode==='magic'&&!!SH.mg?.cv")
    for k in range(e("SH.mgList.length")):
        wait("SH.mode==='magic'&&SH.mg?.k==="+str(k)+"&&!!SH.mg.cv&&!SH.mg.busy")
        if not k:
            rotate(True)
        scrub('SH.mg.cv',"SH.mode==='magic'&&SH.mg?.k==="+str(k)+"&&!SH.mg.busy")
    wait("SH.mode==='parade'")
    wait("SH.story===1&&SH.mode==='match'",timeout=25000)
    report('wrong / match / magic / parade / next game')
    go_home('shBack')
def test_bubble():
    tap('#goBubble')
    wait("BB.step===0")
    sleep(630)
    for _ in range(5):
        if e("BB.step!==0||BB.made>=8"):break
        swipe([152,344],[1140,520],steps=24)
    for stage in [1,2]:
        wait("BB.step==="+str(stage))
        sleep(420)
        for _ in range(250):
            if e("BB.party"):break
            loc=e("""()=>{
              for(const n of document.querySelectorAll('#bbArea .bb:not(.mini)')){
                if(BB.step===2&&n.dataset.tint!==BB.target[1])continue;
                const r=ctr(n.firstElementChild);
                if(r.y>135&&r.y<innerHeight-25&&document.elementFromPoint(r.x,r.y)?.closest('.bb')===n)
                  return [r.x,r.y];
              }return null;
            }""")
            if loc:p.touchscreen.tap(*loc)
            sleep(110)
        assert e("BB.party&&BB.count>=BB.goal")
    wait("BB.step===3")
    wait("vmEvents.some(x=>x[0]==='ended'&&x[1]==='b361406d')",timeout=21000)
    x,y=pt('#bbGiant')
    swipe([x,y],[x+330,y],True)
    assert e("BB.gt===0")
    swipe([x,y],[x-325,y-90])
    wait("BB.step===4")
    wait("vmEvents.some(x=>x[0]==='ended'&&x[1]===vHash(`고마워! ${ga(BB.giant.name)} 무지개 방울을 불어요! 톡톡 터뜨려요!`))")
    x,y=pt('#bbArea .pal2.host')
    swipe([x,y],[990,y])
    assert pt('#bbArea .pal2.host')[0]>850
    wait("BB.step===0",timeout=18000)
    report('make / free / color / pull / move / rainbow / next game')
    go_home('bbBack')

def test_xmas():
    go_party(True)
def test_birthday():
    go_party(False)
def test_fork_fast():
    go_party(False,'fast')
def test_fork_normal():
    go_party(True,'normal')
def go_party(christmas,pace=None):
    # Only season, surprise and the two route events are fixed. All scored steps are real taps or drags.
    route=['signal','duck'] if pace else (['cow','tunnel'] if christmas else ['tree','coal'])
    e("([xm,route])=>{window.__xmas=xm;window.__sur=true;trEvents=()=>route}",[christmas,route])
    if pace=='fast':
        # Leave the duck announcement audible until the fork; use the slow setting offered in the parent menu.
        e("store.set('yj_rate','.8')")
    e("()=>{S.party={n:0,pals:[],from:'',play:''};trStart()}")   # 카드는 없어졌고, 새 기차가 안 열릴 때만 나오는 옛 기차
    def stage(t):
        wait("TR.stage==="+repr(t),timeout=21000)
        print('train',t,flush=True)
    def next_stop(t):
        stage("ride")
        sleep(300)
        touch('Start',[295,296])
        sleep(270)
        touch('Move',[615,296])
        stage(t)
        touch('End')
        sleep(490)
        assert e('TR.hold.size===0&&TR.v===0')
    stage('ride')
    wait("vmEvents.some(x=>x[0]==='ended'&&x[1]==='dd4ce133')")
    next_stop('board')
    swipe(point('TR.wait[0].el'),point('TR.cars[1].el'))
    hit('TR.wait[1].el')
    hit('TR.wait[2].el')
    stage('cargo')
    wait("vmEvents.some(x=>x[0]==='playing'&&x[1]==='675ce950')")
    sleep(620)
    tap('[data-cargo=gift]' if christmas else '[data-cargo=basket]')
    for action in route:
        next_stop(action)
        if action=='signal':
            for _ in range(3):
                hit('trNow().items[0]')
                sleep(270)
        elif action=='duck':
            for i in range(3):
                hit('trNow().items['+str(i)+']')
                sleep(120)
        elif action=='tunnel':
            hit('TR.eng')
            wait("!!document.querySelector('.trnight.lit')")
        elif action=='cow':
            wait("vmEvents.some(x=>x[0]==='playing'&&x[1]==='9ac14948')")
            hit('TR.eng')
            sleep(640)
            hit('trNow().items[0]')
        elif action=='tree':
            wait("vmEvents.some(x=>x[0]==='playing'&&x[1]==='68004364')")
            x,y=point('trNow().items[0]')
            swipe([x,y],[x-114,y-145])
        elif action=='coal':
            wait("vmEvents.some(x=>x[0]==='playing'&&x[1]==='3c7e8c00')")
            swipe(point("trNow().items[0]"),point('TR.eng'))
    next_stop('fork')
    if pace=='fast':
        print('before fast tap',e("[SAY.u?.t,SAY.q?.t]"),flush=True)
        assert e("SAY.q&&vHash(SAY.q.t)==='bbe1eb59'")
    else:
        wait("vmEvents.some(x=>x[0]==='"+('ended' if pace else 'playing')+"'&&x[1]==='bbe1eb59')")
    tap('.trsign.snow' if christmas else '.trsign.sea')
    if pace:
        dest='6dc6b186' if christmas else '22f0aaec'
        wait("h=>vmEvents.some(z=>z[0]==='ended'&&z[1]===h)",arg=dest)
        sleep(620)
        events=e("vmEvents.filter(z=>z[0]==='playing'&&['bbe1eb59','6dc6b186','22f0aaec'].includes(z[1])).map(z=>z[1])")
        print('fork',pace,events,flush=True)
        assert events==([dest] if pace=='fast' else ['bbe1eb59',dest]),events
        go_home('trBack')
        return
    next_stop('arrive')
    sleep(720)
    for i in (2,0,1):
        hit('TR.cars['+str(i)+'].rd')
        sleep(255)
    stage('unload')
    wait("vmEvents.some(x=>x[0]==='playing'&&x[1]==='c67ede5f')")
    sleep(550)
    hit('TR.package')
    stage('reward')
    stage('done')
    wait("S.screen==='fruit'&&FT.stage==='pick'",timeout=18000)
    assert e("S.party.pals.length===3&&FT.pals.every((v,i)=>v===S.party.pals[i])&&TR.timers.size===0")
    assert e("vmEvents.some(x=>x[0]==='ended'&&x[1]==='4fecc2ef')")
    assert e("h=>vmEvents.some(x=>x[0]==='ended'&&x[1]===h)",'6dc6b186' if christmas else '22f0aaec')
    report('full train / three friends')
    sleep(1120)
    for i in range(3):
        hit("FT.fr.find(f=>f.f===FT.target&&!f.picked).el")
        sleep(535)
    wait("FT.stage==='wash'&&FT.act")
    for _ in range(3):
        tap('#fbask')
        sleep(410)
    wait("FT.stage==='scrub'")
    for _ in range(4):
        tap('#fbasin')
        sleep(340)
    wait("FT.stage==='share'&&FT.act")
    for i in range(3):
        hit("FT.pe["+str(i)+"].el")
        sleep(510)
        if i==0:
            hit('FT.pe[0].el')
            assert e('FT.pe[0].ate===1')
    wait("FT.stage==='party'&&FT.given===3")
    report('fruit / wash / share')
    wait("S.screen==='cake'&&CK.stage==='pick'",timeout=23000)
    assert e("CK.xm")==christmas
    sleep(880)
    tap('#ckArea .ckpick')
    if not christmas:
        wait("CK.stage==='cakepick'&&!!document.querySelector('#ckArea .chz')")
        sleep(730)
        tap('#ckArea .chz')
    wait("CK.stage==='deco'&&!!document.querySelector('#ckTray .ti')")
    sleep(820)
    swipe(pt('#ckTray .ti'),pt('#ckCake'),True)
    assert e("CK.n===0&&!document.querySelector('.drg.hold')")
    for i in range(e('CK.need')):
        tap('#ckTray .ti')
        sleep(420)
    wait("CK.stage==='candle'&&!!document.querySelector('#ckTray .ti.glow')")
    for i in range(e('CK.nc')):
        tap('#ckTray .ti')
        sleep(230)
    wait("CK.stage==='song'")
    assert e('CK.cands.length===CK.nc&&CK.n===CK.need')
    sleep(2200)
    tap('#ckCake')
    wait("CK.stage==='blow'",timeout=33000)
    if christmas:
        wait("!!document.querySelector('#xmGift.ready')")
        for i in range(3):
            tap('#xmGift')
            sleep(180)
    else:
        for _ in range(e('CK.nc')+1):
            if e("CK.stage==='done'"):break
            wait("CK.cands.some(c=>!c.out)")
            hit("CK.cands.find(c=>!c.out).el")
            sleep(550)
    wait("CK.stage==='done'")
    if christmas:
        wait("vmEvents.some(z=>z[0]==='ended'&&z[1]==='41d12b17')")
        assert e("vmEvents.filter(z=>z[0]==='ended').map(z=>z[1]).join(' ').includes('e78499ad dc558227 41d12b17')")
    report('xmas gift' if christmas else 'birthday candles')
    wait("S.screen==='train'&&S.party.n===1&&TR.stage==='ride'",timeout=22500)
    # Every new departure prepares three candidates, not three already-boarded riders.
    assert e("TR.round===1&&S.party.pals.length===3&&TR.wait.every((w,i)=>w.ch===S.party.pals[i]&&!w.going)&&TR.cars.every(c=>!c.rd)")
    report('party returned to train')
    go_home('trBack')


def test_guides():
    # Wait for the actual, context-relevant recording rather than injecting a speech command.
    def heard(k):
        wait("k=>vmEvents.some(z=>z[0]==='ended'&&z[1]===k)",arg=k,timeout=17000)
        print('guide ended',k,flush=True)
    for gift in [False,True]:
        e("vmEvents.length=0")
        tap('#goPuzzle')
        heard('23290f6b')
        tap('.pz-card.gift' if gift else '.pz-card:not(.gift)')
        heard('a233e8d8' if gift else 'bdfe5e3c')
        go_home('gameBack')
    # 얼음주머니(감기)와 붕대(꽈당)는 셋째 단계에서 써요. 이야기를 정해 두고 그 단계로 바로 가요
    for story,kind,key in [('cold','icepack','50eca9a4'),('fall','roll','34543801')]:
        e("vmEvents.length=0")
        e("k=>{HO.who=null;HO.queue=[HO_STORY.find(s=>s.k===k),...HO_STORY.filter(s=>s.k!==k)];}",story)
        tap('#goHosp')
        wait("HO.stage===HO.story.steps[0]&&!HO.busy")
        e("()=>{document.querySelectorAll('#hoArea .hotool').forEach(t=>t.remove());hoStep(2);}")
        sleep(300)
        tap('.hotool[data-k="'+kind+'"]')
        heard(key)
        go_home('hoBack')
    # Isolate the optional bonus. Its path from home is also tested in care_peek.
    tap('#goPeek')
    wait("PK.mode==='tap'&&!PK.busy")
    e("pkMyTurn()")
    heard('51286259')
    go_home('pkBack')
    check_clean()
def test_mix():
    # 그림은 show 직후에 안내를 시작한다. 목소리가 나와도 곡이 바뀌어야 한다.
    e("()=>{S.music=true;localStorage.setItem('yj_music','1')}")
    tap('#goDraw')
    wait("bgaCur==='draw'&&!BGA.paused&&BGA.volume>0")
    assert e("bgmList('draw').includes(bgaF)")
    e("()=>{sayNow('와! 유주가 다 나았어요! 고마워요!')}")
    wait("VA.readyState>=2&&!VA.paused&&VA.currentTime>2",timeout=1500)
    wait("BGA.volume<=bgaVol()*.5&&!VA.paused",timeout=1500)
    assert e("VA.volume===VOICE_MIX['voice/g5']['91d1f8b2'][1]")
    tap('#drawBack')
    tap('#goBubble')
    wait("bgaCur==='bubble'&&!BGA.paused&&BGA.volume>0")
    tap('#bbBack')
    tap('#goMusic')
    wait("S.screen==='music'&&BGA.paused")
    tap('#muBack')
    wait("bgaCur==='home'&&!BGA.paused&&BGA.volume>0")
    tap('#goTrain')
    wait("RAIL.fr?.contentWindow?.__train&&BGA.paused")
    tap('#railBack')
    wait("S.screen==='home'&&!RAIL.fr&&!BGA.paused&&BGA.volume>0")
    e("()=>{store.set('yj_sound','0');applySound()}")
    tap('#goDraw')
    sleep(600)
    assert e("S.screen==='draw'&&BGA.paused&&VA.paused&&AU.master.gain.value<.001")
    e("()=>{store.set('yj_sound','1');applySound()}")
    wait("bgaCur==='draw'&&!BGA.paused&&BGA.volume>0")
    print('voice cue / draw / bubble / music / rail / mute passed')

def test_visibility():
    tap('#goPuzzle')
    wait("!!SAY.q&&!!VA&&!VA.paused")
    e("""()=>{
      Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});
      document.dispatchEvent(new Event('visibilitychange'));
      Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});
      document.dispatchEvent(new Event('visibilitychange'));
    }""")
    sleep(1700)
    assert e("!SAY.u&&!SAY.busy&&!SAY.q&&!SAY.steps.length&&VA.paused&&$('voiceCaption').hidden")
    go_home('gameBack')
    # A play promise which resolves but never emits playing or ended must not hold the next guide forever.
    e("""()=>{window.realPlay=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(...a){
        return this.src.includes('/voice/g5/dd4ce133')?Promise.resolve():realPlay.apply(this,a);
      };
      say('화면을 꾹 누르면 기차가 달려요!');say('안녕! 반가워!','step');
    }""")
    wait("!$('voiceCaption').hidden")
    wait("vmEvents.some(z=>z[0]==='ended'&&z[1]===vHash('안녕! 반가워!'))")
    assert e("!SAY.busy&&$('voiceCaption').hidden")
    e("()=>{HTMLMediaElement.prototype.play=realPlay;}")
    print('hidden/resume and stalled playback recovered')

def main(browser,case):
    open_ctx(browser,offline=case in ('offline','warm','cold'),portrait=case=='quick')
    print(version,case,'live' if args.live else 'local',flush=True)
    try:
        if case=='warm':audit_warm()
        elif case=='device':audit_device()
        elif case in extra:globals()['test_'+case]()
        if case=='inventory':audit_inventory()
        if case=='clips':audit_play()
        if case=='games':audit_cards()
        if case=='quick':
            audit_cards(True)
            audit_queue()
        if case=='fallback':audit_fallback()
        if case=='offline':
            first_install()
            audit_cards()
            audit_queue()
        check_clean()
        if e('window.vmResumes?.length'):print('same-frame resumes',e('vmResumes'),flush=True)
        print('PASS',case,flush=True)
    except Exception:
        print(case,errors,e("()=>[S.screen,FT.stage,CK.stage,TR.stage,MU.step,SH.mode,BB.step,SAY.busy,SAY.u?.t,SAY.q?.t,$('voiceCaption').textContent,vmEvents.slice(-10)]"))
        raise
    finally:
        ctx.close()

try:
    with sync_playwright() as pw:
        b=pw.chromium.launch(headless=True,channel="chrome",args=['--mute-audio','--no-first-run','--disable-background-networking','--disable-component-update'])
        try:
            failed=[]
            for case in args.cases or cases:
                try:main(b,case)
                except Exception:
                    import traceback
                    traceback.print_exc(limit=3)
                    failed.append(case)
            assert not failed,failed
        finally:
            b.close()
finally:
    if server:
        server.shutdown()
        server.server_close()

/* 앱 모드: 유주 개인용(personal)과 출시판(store)을 가르는 한 곳
   personal  지금 웹 앱. 이 파일은 아무것도 바꾸지 않아요
   store     구글플레이용. tools/build_store.mjs가 HTML 머리에 window.__APP_MODE__='store'를 넣어요(직접 넣어도 돼요)

   하는 일(모두 store에서만): 앱 이름과 화면 글 바꾸기 · 이름을 두루 쓰는 호칭으로 · 마이크·카메라 막기 · 부모 확인(두 자리 덧셈)
   쓰는 곳: index.html, classic.html, world/shell.js, world/log.js, js/ego.js, js/round.js
   소리 열쇠(문장 → 파일 이름)는 늘 원래 문장으로 만들어요. 여기 text()는 화면에 보일 때만 써요 */
(function () {
  'use strict';
  if (window.APP) return;   // 두 번 불려도 한 번만

  const NAME = '유주네 마을';       // 출시판 앱 이름(2026-12-29 정함). 바꿀 때는 여기만 고쳐요. 빌드 도구도 이 줄을 읽어요
  const CHILD = '꼬마';             // 출시판에서 '유주' 대신 부르는 말(받침이 없어서 조사가 그대로 맞아요)
  const POLICY_URL = '';            // 개인정보처리방침 주소. 비어 있으면 부모 메뉴에 줄이 나오지 않아요
  const LANG = 'ko';

  const native = () => { try { return Boolean(window.Capacitor?.isNativePlatform?.()); } catch (e) { return false; } };
  const store = window.__APP_MODE__ === 'store', bundled = store || native();   // bundled: 파일이 앱 안에 다 들어 있음(저장본 복사도 서비스워커도 필요 없음)

  // ================= 화면 글 =================
  // 다른 말을 더할 때: en, ja를 같은 열쇠로 채우고 LANG을 바꿔요. HTML에서는 data-i18n(글)과 data-i18n-label(읽어 주는 이름)이 이 열쇠를 가리켜요
  const DICT = {
    ko: {
      'app.title': '{app}',
      'app.town': '{app}',
      'app.loading': '마을을 준비하고 있어요',
      'app.home': '다른 놀이 하러 가기 (3초 꾹 누르면 부모님 설정)',
      // 부모 메뉴
      'parent.title': '부모님 설정',
      'parent.close': '닫기',
      'parent.limit': '하루 놀이 시간',
      'parent.limitHint': '다 되면 해가 지고 친구들이 잠들어요',
      'parent.limitMore': '. 그때 별 화면 위쪽을 3초 누르고 「10분 더」를 톡 하면 더 놀 수 있어요',
      'parent.today': '오늘 논 시간',
      'parent.zero': '0분으로',
      'parent.like': '아이가 좋아한 것',
      'parent.music': '배경음악',
      'parent.musicSize': '배경음악 크기',
      'parent.sound': '전체 소리',
      'parent.effects': '효과음 크기',
      'parent.vibration': '놀이 진동',
      'parent.pranks': '친구의 자동 장난',
      'sometimes': '가끔',
      'parent.other': '다른 놀이 하러 가기',
      'parent.full': '저장할 자리가 꽉 찼어요. 태블릿의 저장 공간을 조금 비우면 다시 저장돼요',
      'parent.policy': '개인정보처리방침',
      'parent.open': '열기',
      'off': '끄기',
      'on': '켜기',
      'min': '{n}분',
      // 놀이 시간이 끝났을 때
      'sleep.title': '오늘은 여기까지!',
      'sleep.sub': '내일 또 같이 놀자',
      'sleep.hold': '부모님: 여기를 3초 꾹 누르면 10분 더',
      'sleep.hold2': '부모님: 여기를 3초 꾹 누르면 「10분 더」 단추가 나와요',
      'sleep.more': '10분 더',
      // 부모 확인
      'gate.title': '부모님 확인',
      'gate.ask': '어른만 들어갈 수 있어요. 답을 눌러 주세요',
      'gate.wrong': '답이 달라요. 새 문제예요',
      'gate.del': '지우기',
      'gate.ok': '확인',
    },
  };
  const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (m, k) => k === 'app' ? NAME : v && k in v ? v[k] : m);
  const t = (key, vars) => fill((DICT[LANG] || DICT.ko)[key] ?? DICT.ko[key] ?? key, vars);

  // ================= 이름이 든 대사 =================
  // 유주를 가리키는 말은 text()가 CHILD로 바꾸고, 아이를 부르거나 뜻이 달라지는 말은 여기 적은 대로 바꿔요.
  // 안티그래비티에 넘기는 녹음 목록(tools/voice/store_manifest.mjs)도 같은 표를 써요
  const LINES = {
    '유주야! 나랑 놀자!': '안녕! 나랑 놀자!',
    '유주야! 또 만났네!': '안녕! 또 만났네!',
    '유주야, 왔구나!': '반가워, 왔구나!',
    '유주야 안녕! 오늘도 신나게 놀자!': '안녕! 오늘도 신나게 놀자!',
    '유주야 안녕! 조금만 놀고 코 자자!': '안녕! 조금만 놀고 코 자자!',
    '유주야 좋은 아침! 오늘도 같이 놀자!': '좋은 아침! 오늘도 같이 놀자!',
    '안녕 유주야! 오늘 뭐 하고 놀까?': '안녕! 오늘 뭐 하고 놀까?',
    '안녕! 나는 유주 놀이터 친구야. 같이 놀자!': '안녕! 나는 마을 친구야. 같이 놀자!',
    '유주도 콩닥콩닥 해볼까?': '우리도 콩닥콩닥 해볼까?',
    '유주도 튼튼해요!': '우리 친구도 튼튼해요!',
    '와! 유주, 메리 크리스마스!': '와! 모두 메리 크리스마스!',
    '와! 유주, 생일 축하해요!': '와! 우리 친구, 생일 축하해요!',
    '잘 자요, 유주!': '잘 자요, 우리 친구!',
    '좋은 아침, 유주!': '좋은 아침이에요!',
  };
  const swap = s => LINES[s] || String(s).replace(/사랑하는 유주/g, '사랑하는 ' + CHILD + ' 친구').replace(/유주 ?놀이터/g, '\u0001').replace(/유주/g, CHILD).replace(/\u0001/g, NAME);
  const text = s => store && s != null ? swap(String(s)) : s;

  // ================= 권한 막기 =================
  // 단추를 숨기는 것만으로는 모자라서, 부르는 길 자체를 없애요. 마이크·카메라를 쓰는 코드는 모두 mediaDevices가 있는지부터 봐요
  if (store) {
    const no = () => Promise.reject(new DOMException('이 앱은 마이크와 카메라를 쓰지 않아요', 'NotAllowedError'));
    try { if (window.MediaDevices) MediaDevices.prototype.getUserMedia = MediaDevices.prototype.getDisplayMedia = no; } catch (e) { }
    for (const k of ['mediaDevices', 'getUserMedia', 'webkitGetUserMedia']) try { Object.defineProperty(navigator, k, { configurable: true, get: () => undefined }); } catch (e) { }
  }

  // 놀이판에서 손을 뗄 때 한 번만. 기차는 자체 조작에 맞춰 따로 울려요.
  let lastPulse = -Infinity;
  const vibration = {
    supported: typeof navigator.vibrate === 'function',
    enabled: true,
    set(on) {
      this.enabled = on;
      try { localStorage.setItem('yj_vibration', on ? '1' : '0'); } catch {}
      if (on) this.pulse(45);
    },
    pulse(ms = 32) {
      const now = performance.now();
      if (!this.enabled || !this.supported || document.hidden || now - lastPulse < 160) return;
      try { if (navigator.vibrate(ms)) lastPulse = now; } catch {}
    }
  };
  try { vibration.enabled = localStorage.getItem('yj_vibration') !== '0'; } catch {}
  window.addEventListener('storage', e => {
    if (e.key === 'yj_vibration' || e.key === null) vibration.enabled = e.newValue !== '0';
  });
  if (vibration.supported) addEventListener('pointerup', e => {
    if (e.isPrimary && e.isTrusted && e.target.closest?.('#world, .screen, #home') &&
        !e.target.closest('#menu, #parent, #appGate')) vibration.pulse();
  }, { capture: true, passive: true });

  // ================= 부모 확인 =================
  // 두 자리 수 덧셈. 세 번 틀리거나, 30초 동안 손이 안 닿거나, 화면이 가려지면 닫혀요. store가 아니면 묻지 않고 바로 지나가요
  let G = null;
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  function gate(fn, on) {
    if (!store) { fn(); return; }
    if (G) return;
    const box = document.createElement('div'), $ = s => box.querySelector(s); let ans = 0, val = '', miss = 0, idle = 0;
    box.id = 'appGate'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', t('gate.title'));
    box.innerHTML = '<div class="agBox"><button type="button" class="agX">✕</button><div class="agQ"><h2></h2><p></p><output aria-live="polite"></output></div><div class="agPad"></div></div>';
    $('.agX').setAttribute('aria-label', t('parent.close')); $('h2').textContent = t('gate.title');
    const stay = () => { clearTimeout(idle); idle = setTimeout(close, 30000, false); };
    const draw = () => { $('output').textContent = `${box.a} + ${box.b} = ${val || '?'}`; };
    const ask = msg => { do { box.a = rnd(13, 58); box.b = rnd(13, 39); } while (box.a % 10 + box.b % 10 < 10); ans = box.a + box.b; val = ''; $('p').textContent = t(msg); draw(); };   // 받아올림이 있는 문제만
    const key = k => {
      stay();
      if (k === 'del') val = val.slice(0, -1);
      else if (k === 'ok') { if (!val) return; if (+val === ans) { close(true); return; } if (++miss >= 3) { close(false); return; } ask('gate.wrong'); return; }
      else if (val.length < 2) val += k;
      draw();
    };
    const keys = e => { e.stopPropagation(); if (/^\d$/.test(e.key)) key(e.key); else if (e.key === 'Backspace') key('del'); else if (e.key === 'Enter') { e.preventDefault(); key('ok'); } else if (e.key === 'Escape') close(false); };
    const hide = () => { if (document.hidden) close(false); };
    function close(ok) {
      if (!G) return; G = null; clearTimeout(idle); document.removeEventListener('keydown', keys, true); document.removeEventListener('visibilitychange', hide); box.remove();
      try { if (ok) fn(); } finally { if (on && on.close) on.close(ok); }   // 여는 일을 먼저 해서, 그사이에 놀이가 잠깐 다시 움직이지 않게
    }
    for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok']) { const b = document.createElement('button'); b.type = 'button'; b.dataset.k = k; b.textContent = k === 'del' || k === 'ok' ? t('gate.' + k) : k; b.onclick = () => key(k); $('.agPad').append(b); }
    $('.agX').onclick = () => close(false);
    ask('gate.ask'); G = { close }; if (on && on.open) on.open();
    document.addEventListener('keydown', keys, true); document.addEventListener('visibilitychange', hide); document.body.append(box); stay();
  }
  const gateOpen = () => !!G, gateClose = () => { if (!G) return false; G.close(false); return true; };
  // 앱 밖으로 나가는 주소는 모두 이 길로만 열어요
  const openLink = url => gate(() => { window.open(url, '_blank', 'noopener,noreferrer'); });

  // ================= 화면 꾸미기 =================
  const CSS = `.store .noStore{display:none!important}
#appGate{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;background:#12305cb8;touch-action:none;font-family:'Jua',system-ui,'Noto Sans KR','Malgun Gothic',sans-serif;color:#2b3a55}
#appGate .agBox{position:relative;display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:28px 44px;max-width:94vw;max-height:94vh;overflow:auto;padding:36px 44px;border-radius:32px;background:#fff;box-shadow:0 18px 50px #0b1f4055}
#appGate .agQ{width:300px;text-align:center}
#appGate h2{font-size:28px;font-weight:600}
#appGate p{margin:12px 0 22px;font-size:18px;line-height:1.5;color:#5b6a85;word-break:keep-all}
#appGate output{display:block;padding:18px 8px;border-radius:20px;background:#eef6ff;font-size:40px;font-weight:600;white-space:nowrap}
#appGate .agPad{display:grid;grid-template-columns:repeat(3,92px);gap:12px}
#appGate button{border:0;border-radius:20px;background:#e6f1ff;color:inherit;font-family:inherit;font-size:28px;font-weight:600;line-height:1;touch-action:manipulation}
#appGate .agPad button{height:76px}
#appGate .agPad button:active{background:#c5dfff}
#appGate [data-k=del]{font-size:20px}
#appGate [data-k=ok]{background:#3f8cff;color:#fff;font-size:22px}
#appGate .agX{position:absolute;top:12px;left:12px;width:48px;height:48px;border-radius:50%;font-size:20px}
@media (orientation:landscape) and (max-height:460px), (orientation:landscape) and (max-width:800px){
  #appGate .agBox{box-sizing:border-box;flex-wrap:nowrap;padding:3vh 3vw;gap:3vw}
  #appGate .agQ{width:min(39vw,300px)}
  #appGate h2{font-size:min(6vh,26px);margin:0}
  #appGate p{margin:2vh 0;font-size:min(4.5vh,18px)}
  #appGate output{padding:3vh 0;font-size:min(6vw,10vh,40px)}
  #appGate .agPad{grid-template-columns:repeat(3,min(13vw,92px));gap:min(2vh,10px)}
  #appGate .agPad button{height:min(19vh,76px);font-size:min(6vh,26px)}
  #appGate .agPad [data-k=del],#appGate .agPad [data-k=ok]{font-size:min(3.6vw,5vh,20px);padding:0}
}`;
  function link(row, btn, tag) {   // 부모 메뉴의 개인정보처리방침 줄. 주소가 정해지면 나와요
    const d = document.createElement('div'), b = document.createElement('button'), h = document.createElement('b'); d.className = row; d.id = 'appPolicy'; b.type = 'button'; b.className = btn; b.textContent = t('parent.open'); b.onclick = () => openLink(POLICY_URL);
    h.textContent = t('parent.policy'); if (tag) { const p = document.createElement(tag); p.append(h); d.append(p, b); } else d.append(h, b); return d;
  }
  function dress() {
    if (bundled) { const w = document.querySelector('#load b'); if (w) w.textContent = t('app.loading'); }
    if (!store) return;
    document.title = NAME;
    for (const e of document.querySelectorAll('[data-i18n]')) e.textContent = t(e.dataset.i18n);
    for (const e of document.querySelectorAll('[data-i18n-label]')) e.setAttribute('aria-label', t(e.dataset.i18nLabel));
    if (POLICY_URL && !document.getElementById('appPolicy')) {
      const a = document.querySelector('#menu .rows details'), b = document.getElementById('parentClose');
      if (a) a.before(link('row', 'btn', 'p')); else if (b) b.before(link('prow', 'pb'));
    }
  }
  if (store) { document.documentElement.classList.add('store'); const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); }
  dress(); if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', dress);

  // 놀이터와 마을을 오가도 같은 설정을 쓰고, 같은 대사는 90초 동안 쉬어요.
  // 브라우저 저장을 막은 기기에서는 지금 열린 화면에서만 기억해요.
  let lastJoke = 0;
  const pranks = {
    enabled: true,
    set(on) {
      this.enabled = !!on;
      try { localStorage.setItem('yj_pranks', on ? '1' : '0'); } catch {}
    },
    get canSay() {
      const elapsed = Date.now() - lastJoke;
      return this.enabled && (!lastJoke || elapsed < 0 || elapsed >= 90000);
    },
    said() {
      lastJoke = Date.now();
      try { sessionStorage.setItem('yj_last_joke', String(lastJoke)); } catch {}
    }
  };
  try { pranks.enabled = localStorage.getItem('yj_pranks') !== '0'; } catch {}
  try { lastJoke = Number(sessionStorage.getItem('yj_last_joke')) || 0; } catch {}
  window.addEventListener('storage', e => {
    if (e.key === 'yj_pranks' || e.key === null) pranks.enabled = e.newValue !== '0';
  });

  // 안내 목소리와 배경음악은 따로 두고 놀이 소리만 조절해요.
  const effects = {
    value: 1,
    levels: [['.32', '아주 작게'], ['.6', '작게'], ['1', '보통']],
    read(v) {
      const level = this.levels.find(pair => pair[0] === v);
      this.key = level ? v : '1'; this.value = Number(this.key);
    },
    set(v) {
      this.read(v);
      try { localStorage.setItem('yj_fxvol', this.key); } catch {}
      window.dispatchEvent(new Event('yj-fx-volume'));
    }
  };
  let fxValue;
  try { fxValue = localStorage.getItem('yj_fxvol'); } catch {}
  effects.read(fxValue);
  window.addEventListener('storage', e => {
    if (e.key === 'yj_fxvol' || e.key === null) {
      effects.read(e.newValue);
      window.dispatchEvent(new Event('yj-fx-volume'));
    }
  });

  // 안드로이드 홈 화면 앱을 다시 띄울 때 상태 표시줄 높이만큼 화면이 줄어드는 경우.
  // https://issuetracker.google.com/issues/407420295 — viewport-fit을 두 프레임 뒤 복구해 여백을 다시 계산시켜요.
  function fitAndroidApp() {
    const installed = ['fullscreen', 'standalone'].some(m => matchMedia('(display-mode: ' + m + ')').matches);
    const android = /Android/i.test(navigator.userAgent) || navigator.userAgentData?.platform === 'Android';
    if (bundled || !android || !installed || self !== top) return;
    const meta = document.querySelector('meta[name="viewport"]'), root = document.documentElement;
    if (!meta || !meta.content.includes('viewport-fit=cover')) return;
    const cover = meta.content, normal = cover.split(',').filter(p => !/^\s*viewport-fit\s*=/.test(p)).join(',');
    const button = document.getElementById('fitScreen'), fingers = new Set();
    let tries = 0, timer, restoreTimer, restore, blockUntil = 0, triedFull = false, fromHome = false, pending = false;
    const gap = () => {
      const h = screen.height - innerHeight, v = window.visualViewport;
      if (Math.abs(screen.width - innerWidth) > Math.max(4, screen.width * .005) ||
          (v && (Math.abs(v.scale - 1) > .03 || v.height < innerHeight - 120))) return 0;
      return h >= 6 && h <= Math.min(144, screen.height * .2) ? h : 0;
    };
    function later(ms = 160) {
      clearTimeout(timer);
      if (!document.hidden && !restore) timer = setTimeout(check, Math.max(ms, blockUntil - performance.now()));
    }
    function check() {
      if (document.hidden || restore) return;
      if (fingers.size) { pending = true; return; }
      pending = false;
      if (!gap()) { tries = 0; if (button) button.hidden = true; return; }
      if (tries >= 3) { if (button) button.hidden = false; return; }
      tries++;
      const done = restore = () => {
        if (restore !== done) return;
        clearTimeout(restoreTimer); meta.content = cover; restore = null;
        blockUntil = performance.now() + (tries === 1 ? 350 : 850);
        later();
      };
      meta.content = normal;
      requestAnimationFrame(() => requestAnimationFrame(done));
      restoreTimer = setTimeout(done, 230);
    }
    function resume() {
      restore?.(); fingers.clear(); tries = 0; pending = false; fromHome = false;
      later(200);
    }
    function full() {
      if (!gap() || restore || fingers.size || document.hidden) return;
      triedFull = true;
      if (!document.fullscreenElement && root.requestFullscreen && document.fullscreenEnabled !== false) {
        try { root.requestFullscreen({navigationUI:'hide'}).catch(() => {}); } catch {}
      }
      tries = 0; later(450);
    }
    if (button) button.addEventListener('click', full);
    document.addEventListener('pointerdown', e => {
      if (!fingers.size) fromHome = !!document.querySelector('#home.screen.on') && !e.target.closest('#parent');
      fingers.add(e.pointerId);
    }, true);
    const release = e => {
      fingers.delete(e.pointerId);
      if (fingers.size) return;
      if (e.type === 'pointerup' && fromHome && tries >= 2 && !triedFull) full();
      fromHome = false;
      if (pending) later(240);
    };
    // 예전 놀이터가 document의 pointerup에서 바로 버튼을 누르므로 먼저 손을 놓은 것으로 표시해요.
    for (const k of ['pointerup', 'pointercancel']) window.addEventListener(k, release, true);
    document.addEventListener('visibilitychange', resume);
    addEventListener('pageshow', resume);
    addEventListener('pagehide', () => { restore?.(); clearTimeout(timer); });
    addEventListener('resize', () => later());
    window.visualViewport?.addEventListener('resize', () => later());
    screen.orientation?.addEventListener('change', () => { tries = 0; later(350); });
    resume();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fitAndroidApp, {once:true});
  else fitAndroidApp();

  // 기본 설치에 든 녹음과 나중에 받은 녹음을 합쳐요. 이전 버전에 같은 파일이 있어도 한 번만 세요.
  const offline = (() => {
    const files = 'yuju-files-1';
    async function installedClips() {
      if (bundled || !navigator.serviceWorker?.controller) return new Set();
      const keys = await (await caches.open(files)).keys();
      return new Set(keys.filter(r => r.url.includes('/voice/')).map(r => r.url.split('?')[0]));
    }
    let timer, seq = 0;
    function watch(el, version) {
      if (!el || bundled || !('serviceWorker' in navigator) || !('caches' in window)) return;
      const id = ++seq;
      clearTimeout(timer);
      el.hidden = true;
      const active = () => id === seq && el.isConnected && el.closest('#parent.on,#menu:not([hidden])');
      const show = (line, saved = 0, total = 0) => {
        if (!active()) return;
        if (el.textContent !== line) el.textContent = line;
        el.dataset.saved = saved; el.dataset.total = total; el.hidden = false;
      };
      async function poll() {
        if (!active()) return;
        try {
          const sw = navigator.serviceWorker;
          const mark = sw.controller && await caches.match('world/-ver', { cacheName: files });
          if (mark && await mark.text() === version) {
            const have = await installedClips();
            let saved = 0, total = 0;
            for (const p of [window.VOICE_PACK, window.FRIEND_PACK]) {
              if (!p?.id || !p.h) continue;
              const dir = 'voice/' + p.id + '/';
              for (const r of await (await caches.open('yuju-voice-' + p.id)).keys()) have.add(r.url);
              for (const h of p.h.trim().split(/\s+/)) {
                total++;
                if (have.has(new URL(dir + h + '.' + (p.ext || 'mp3'), location.href).href)) saved++;
              }
            }
            if (total && saved === total) {
              show('놀이와 목소리를 모두 저장했어요. 인터넷 없이 놀 수 있어요.', saved, total);
              return;
            }
            show('기본 놀이는 인터넷 없이 할 수 있어요. 목소리\u00a0' + saved.toLocaleString('ko') + '\u00a0/\u00a0' + total.toLocaleString('ko') + '개\u00a0저장', saved, total);
          } else {
            const reg = await sw.getRegistration();
            if (reg?.installing || reg?.active?.state === 'activating') show('놀이를 저장하고 있어요. 인터넷을 조금 더 연결해 주세요.');
            else if (reg?.waiting || mark) show('새 버전으로 바꾼 뒤 저장 상태를 확인해 주세요.');
            else if (reg || !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) show('아직 저장되지 않았어요. 인터넷에 연결한 뒤 다시 열어 주세요.');
          }
        } catch { el.hidden = true; return; }
        if (active()) timer = setTimeout(poll, 3000);
      }
      poll();
    }
    return { installedClips, watch };
  })();

  window.isNativeApp = native;
  window.APP = { store, bundled, pranks, effects, offline, vibration, name: NAME, lang: LANG, dict: DICT, t, text, swap, gate, gateOpen, gateClose, openLink };
})();

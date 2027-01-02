// 친구들이 살아 있는 것처럼: 눈 깜빡임, 입 뻥긋, 숨쉬기, 몸짓.
// 그림을 찌그러뜨리지 않고, 미리 만든 얼굴 조각(chars/fx_<id>.webp: 왼쪽 절반=감은 눈, 오른쪽 절반=다문 입)을
// 원래 그림 위에 얹은 그림으로 잠깐 바꿔 끼워요(img의 src는 그대로 두고 CSS content만 바꿈).
window.FriendMotion = (() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const known = new Map();    // 그림 주소 → {id, pad}
  const faces = new Map();    // id + 여백 → {urls:[원래, 눈 감음, 입 다뭄, 둘 다], state}
  const actors = new WeakMap(); // img → 상태
  const NOEYE = new Set(['tiger']), NOMOUTH = new Set(['giraffe', 'shark_open', 'shark_closed', 'rabbit_open']);   // 원래 눈웃음이거나 입이 작아서 조각이 없는 친구
  const FOOT = { turtle: 84, crab: 89, shark: 93, fish: 92, whale: 93, octo: 93, elephant: 93 };   // 그림 안에서 발이 닿는 높이(%), 나머지는 94
  const PAD = 18 / 564;       // 놀이 화면 그림은 SVG로 감싸 둘레에 여백이 있어요(600 중 18)
  let timer = 0;

  // 그림 주소 알려 주기: pad=true면 SVG로 감싼 그림(여백 있음)
  function know(src, id, pad) { if (src && id) known.set(src, { id, pad: !!pad }); }

  const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

  // 얼굴 바꿔 끼울 그림 만들기(친구가 처음 화면에 나올 때 한 번)
  function face(id, pad) {
    const key = id + (pad ? '+' : '');
    let f = faces.get(key);
    if (f) return f;
    f = { urls: [null, null, null, null], state: 'loading' };
    faces.set(key, f);
    const base = (window.CHAR_IMG || {})[id] || 'chars/' + id + '.webp';   // 밥 주기의 큰 상어·토끼는 그림 파일 그대로
    Promise.all([load(base), load('chars/fx_' + id + '.webp')]).then(async ([art, fx]) => {
      const w = art.naturalWidth, h = art.naturalHeight, m = pad ? Math.round(w * PAD) : 0, half = fx.naturalWidth / 2;
      const make = (eyes, mouth) => new Promise(ok => {
        const c = document.createElement('canvas'); c.width = w + m * 2; c.height = h + m * 2;
        const g = c.getContext('2d');
        g.drawImage(art, m, m, w, h);
        if (eyes) g.drawImage(fx, 0, 0, half, fx.naturalHeight, m, m, w, h);
        if (mouth) g.drawImage(fx, half, 0, half, fx.naturalHeight, m, m, w, h);
        c.toBlob(b => ok(b ? URL.createObjectURL(b) : null), 'image/webp', .93);
      });
      const eye = !NOEYE.has(id), mouth = !NOMOUTH.has(id);
      if (eye) f.urls[1] = await make(true, false);
      if (mouth) f.urls[2] = await make(false, true);
      if (eye && mouth) f.urls[3] = await make(true, true);
      // 바꿔 끼울 때 깜빡 비지 않게 미리 풀고, 쓰는 동안 놓지 않게 붙들어 둠(놓으면 다시 불러오느라 한 장면이 빔)
      f.keep = await Promise.all(f.urls.filter(Boolean).map(u => load(u).then(i => (i.decode ? i.decode() : Promise.resolve()).then(() => i)).catch(() => null)));
      f.state = 'ready';
    }).catch(() => { f.state = 'none'; });
    return f;
  }

  function show(a) {
    const f = a.face, k = (a.blink ? 1 : 0) + (a.hush ? 2 : 0), same = a.img.getAttribute('src') === a.src;   // 그 사이 다른 그림으로 바뀌었으면 얹지 않아요
    const u = same && f.state === 'ready' ? (f.urls[k] || (k === 3 ? f.urls[1] || f.urls[2] : null)) : null;
    const v = u ? 'url("' + u + '")' : '';
    if (a.shown !== v) { a.shown = v; a.img.style.content = v; }
  }

  // 화면에 나온 친구 그림 찾기
  function actor(img) {
    const src = img.getAttribute('src'), who = src && known.get(src);
    let a = actors.get(img);
    if (!who) { if (a && a.shown) { a.shown = ''; img.style.content = ''; } if (a) { a.who = null; a.src = ''; } return null; }
    if (!a) { a = { img, blink: false, hush: false, shown: '', next: 0, breath: null, mode: '' }; actors.set(img, a); }
    img.decoding = 'sync';   // 얼굴을 바꿔 끼우는 순간 그림이 한 박자 비지 않게
    if (a.who !== who) { a.who = who; a.src = src; a.face = face(who.id, who.pad); if (FOOT[who.id]) img.style.setProperty('--foot', FOOT[who.id] + '%'); else img.style.removeProperty('--foot'); a.next = performance.now() + 600 + Math.random() * 3200; }
    return a;
  }

  function breathe(a) {
    if (a.img.dataset.hold) { if (a.breath) { a.breath.cancel(); a.breath = null; } return; }   // 위에 딱 맞춰 덮은 그림이 있으면(그림자 요술봉) 가만히
    if (still.matches || a.breath && a.breath.playState === 'running') return;
    try {
      a.breath = a.img.animate([{ scale: '1 1' }, { scale: '1.03 .97' }, { scale: '1 1' }],   // v76: 기획서 3%(v75 1.4%는 거의 안 보였어요)
        { duration: 2500 + Math.random() * 900, delay: -Math.random() * 2500, iterations: Infinity, easing: 'ease-in-out' });
    } catch (e) { a.breath = null; }
  }

  function blink(a, again) {
    if (a.blink) return;
    a.blink = true; show(a);
    setTimeout(() => {
      a.blink = false; show(a);
      if (again) setTimeout(() => { if (a.img.isConnected) blink(a, false); }, 130);
    }, 120);
  }

  function tick() {
    const now = performance.now();
    for (const img of document.images) {
      const scr = img.closest('.screen');
      if (scr && !scr.classList.contains('on')) continue;
      if (img.offsetWidth < 44) continue;
      const a = actor(img);
      if (!a) continue;
      breathe(a);
      if (!still.matches && now >= a.next) {
        a.next = now + 2400 + Math.random() * 3600;
        if (a.face.state === 'ready' && a.face.urls[1]) blink(a, Math.random() < .22);
      }
    }
  }

  function wake() {
    if (timer || still.matches) return;
    timer = setInterval(() => { if (!document.hidden) tick(); }, 260);
  }

  // 놀이 코드가 부르는 것들(예전 이름 그대로)
  function mount(img, character, mode) {
    if (!img) return;
    wake();
    const a = actor(img);
    if (a) { a.mode = mode || ''; breathe(a); }
  }

  const body = (img, frames, ms) => { try { img.animate(frames, { duration: ms, easing: 'ease-out' }); } catch (e) {} };

  const chewing = new Map();   // 오물오물 씹는 중인 그림

  function act(img, action) {
    if (!img || still.matches) return;
    const a = actor(img);
    if (action === 'sing') {            // 입을 한 번 뻥긋 + 고개 까딱
      if (a) { a.hush = true; show(a); clearTimeout(a.mouthT); a.mouthT = setTimeout(() => { a.hush = chewing.has(img); show(a); }, 110); }
      body(img, [{ rotate: '0deg', translate: '0 0' }, { rotate: (Math.random() < .5 ? -3 : 3) + 'deg', translate: '0 -2.5%' }, { rotate: '0deg', translate: '0 0' }], 300);
    } else if (action === 'chew') {     // 오물오물: 입을 다문 채 천천히 좌우로 씹어요(잇달아 불러도 처음부터 다시 하지 않고 이어서)
      const c = chewing.get(img) || { an: null, t: 0 };
      chewing.set(img, c); clearTimeout(c.t);
      if (a) { clearTimeout(a.mouthT); a.hush = true; show(a); }
      if (c.an) try { c.an.effect.updateTiming({ iterations: Infinity }); } catch (e) {}
      else try { c.an = img.animate([{ rotate: '0deg', scale: '1 1' }, { rotate: '-1.3deg', scale: '1.022 .982' }, { rotate: '0deg', scale: '1 1' }, { rotate: '1.3deg', scale: '1.022 .982' }, { rotate: '0deg', scale: '1 1' }], { duration: 800, iterations: Infinity, easing: 'linear' }); } catch (e) {}
      c.t = setTimeout(() => {          // 한 바퀴를 마저 돌고 멈춰요
        const n = c.an ? c.an.currentTime || 0 : 0;
        try { c.an.effect.updateTiming({ iterations: Math.ceil(n / 800) || 1 }); } catch (e) {}
        c.t = setTimeout(() => { chewing.delete(img); if (c.an) c.an.cancel(); if (a) { a.hush = false; show(a); } }, c.an ? Math.ceil(n / 800) * 800 - n : 0);
      }, 1400);
    } else {                            // 신나서 폴짝
      if (a && a.face.state === 'ready' && a.face.urls[1] && Math.random() < .5) setTimeout(() => blink(a, false), 180);
      body(img, [{ translate: '0 0', scale: '1 1' }, { translate: '0 2%', scale: '1.05 .93', offset: .18 }, { translate: '0 -7%', scale: '.96 1.06', offset: .5 },
        { translate: '0 0', scale: '1.04 .95', offset: .8 }, { translate: '0 0', scale: '1 1' }], 520);
    }
  }

  // 지금 바로 눈 깜빡(톡 했을 때 등)
  function wink(img) { const a = img && actor(img); if (a && a.face.state === 'ready' && a.face.urls[1]) blink(a, false); return !!a; }

  // 눈을 조금 오래 감기(쓰다듬으면 기분 좋아서 눈을 감아요). ms가 지나면 다시 떠요
  function squint(img, ms) {
    const a = img && actor(img);
    if (!a || !a.face || a.face.state !== 'ready' || !a.face.urls[1]) return false;
    a.blink = true; show(a);
    clearTimeout(a.sqT);
    a.sqT = setTimeout(() => { a.blink = false; show(a); }, ms || 900);
    return true;
  }

  const visual = img => img;   // 예전에는 따로 그린 캔버스를 돌려줬어요. 이제는 그림 그대로

  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', wake); else wake();
  // 그림이 누구인지(친구 목소리를 고를 때): 'shark_open' → 'shark', 우는 얼굴 'cr_fish' → 'fish'
  const who = img => { const s = img && img.getAttribute && img.getAttribute('src') || '', k = known.get(s), m = /(?:^|\/)(?:cr_|zz_|fx_)?([a-z]+)(?:_open|_closed)?\.webp$/.exec(s); return k ? k.id.split('_')[0] : m ? m[1] : ''; };

  return { mount, act, visual, wake, know, who, wink, squint };
})();

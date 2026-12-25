// 유주놀이터 v75 · 자아 있는 친구들과 생명력 연출 (기획서 v3.0)
// - 놀이 코드(index.html)는 egoHook('이름', ...)으로만 이 파일을 불러요. 이 파일이 없거나 오류가 나도 v74 놀이는 그대로 돌아가요.
// - 친구 그림에는 개별 속성(scale·rotate·translate) 애니메이션만 쓰고 끝나면 지워요. !important·남는 클래스가 없어서
//   v74가 transform으로 주는 숨쉬기·흔들기·폴짝 움직임이 멈추지 않아요.
// - 안전 규칙: 마구 눌러도 빙글빙글만, 한 판에 장난 하나, 2.5~3초 뒤 "히히, 장난이야!" 하고 제자리,
//   원래 하려던 동작을 다시 하면 받아 주기, 유주가 만든 것은 절대 망가뜨리지 않기, 시작 0.5초 동안은 누름 무시.
(() => {
  'use strict';
  if (window.EgoEngine) return;

  const CFG = {
    deckSize: 20, deckYes: 13,     // v76: 한 판에 장난이 나올 확률 13/20 = 65% (v75 45%는 너무 드물었어요). 카드 20장을 섞어 한 장씩 뽑아요(한쪽으로 몰리지 않게)
    minRound: 1,                   // v76: 첫 판부터. 앱을 열고 놀이마다 첫 장난은 꼭 나와요(firstDone)
    autoMin: 2500, autoMax: 3000,  // 아무것도 안 하면 2.5~3초 뒤 저절로 제자리
    debounce: 500,                 // 장난이 시작되고 0.5초 동안은 누름을 받지 않아요
    gap: 1500,                     // 장난이 끝나고 다음 장난까지 최소 간격
    tapPx: 24, rubPx: 45,          // 톡(24px 미만) / 쓱쓱(누적 45px 이상)
    dizzyTaps: 5, dizzyWin: 1800, dizzyCool: 4000,
    homeIdle: [3000, 4000],        // 놀이터 화면: 마지막으로 만진 뒤 3~4초(v76). 놀이터에 올 때마다 한 번은 꼭
    peekIdle: [8000, 9000],        // 까꿍: 힌트(5초) 뒤에 겹치지 않게
    drawIdle: [6000, 8000],        // 그림: 칠하다 멈추고 6~8초
    lifeEvery: [6000, 9000],       // 귀 쫑긋·꼬리 살랑·작은 하품(v76: 더 자주, 더 크게)
    messMs: 30 * 60 * 1000         // 목욕하다 나온 거품·물감은 30분 동안 기억
  };

  // ── 대사 (모두 voiceLines()로 목소리 목록에 들어가요) ──
  const LN = {
    joke: '히히, 장난이야!', eh: '어?', hehe: '히히!', achoo: '에취!',
    headRub: '음~ 좋아!', bellyRub: '히히히, 간지러워!', feet: '어라? 누가 만졌지?', dizzy: '으아~ 간지러워! 빙글빙글~',
    hello: '유주야! 또 만났네!', back: '유주야, 왔구나!', back2: '재밌었어? 또 놀자!', knock: '똑똑똑!', knockTap: '깜짝이야, 히히!', nag: '유주야! 나랑 놀자!',
    foam: '거품이 아직 남았어!', paint: '물감이 아직 묻었어!', clean: '뽀득! 깨끗해졌다!', choo: '칙칙폭폭! 안녕!',
    caught: '들켰다!', fdNo: '이거 말고~ 저거 줘!', fdYes: '에잇, 알았어 냠냠!',
    baRun: '으악, 차가워!', baTap: '히히, 잡혔다!',
    gift: '선물이야!', twinkle: '반짝반짝!',
    hoAsk: '유주도 콩닥콩닥 해볼까?', hoTap: '유주도 튼튼해요!',
    pzMove: '히히, 비켜줄게!', pzHere: '여기야, 여기!',
    muStartle: '깜짝이야!',
    bear: '커다란 곰이 길에서 쿨쿨 자요! 곰을 톡 간질여 봐요!', bearWake: '잘 잤다! 비켜 줄게!', bearHint: '곰을 톡 눌러요!',
    giant: '쿠웅! 깜짝 놀랐지?', giantBye: '히히, 다시 숨을게!'
  };
  const TINT = { 빨강: '나도 빨개졌어!', 주황: '나도 주황색이 됐어!', 노랑: '나도 노래졌어!', 초록: '나도 초록색이 됐어!',
    파랑: '나도 파래졌어!', 보라: '나도 보라색이 됐어!', 분홍: '나도 분홍색이 됐어!', 갈색: '나도 갈색이 됐어!' };
  // 먹을 수 있는 장식만 (12월 1~26일 크리스마스 트리에서는 쿠키·사탕)
  const FRUITS = { fr_strawberry: '딸기', fr_blueberry: '블루베리', fr_orange: '오렌지', fr_peach: '복숭아', xm_cookie: '쿠키', xm_cane: '사탕' };
  // 받침에 맞춰 이/가 (딸기가, 귤이)
  const josaIga = w => {
    try { if (typeof iga === 'function') return iga(w); } catch (e) {}
    const c = w.charCodeAt(w.length - 1) - 0xac00;
    return w + (c >= 0 && c < 11172 && c % 28 ? '이' : '가');
  };
  const ckLost = name => `어? ${josaIga(name)} 어디 갔지? 히히`;

  function voiceLines() {
    const all = [...Object.values(LN), ...Object.values(TINT), ...Object.values(FRUITS).map(ckLost)];
    return [...new Set(all)];
  }

  // ── 작은 도구 ──
  const byId = id => document.getElementById(id);
  const nowMs = () => Date.now();
  const rnd = (a, b) => a + Math.random() * (b - a);
  const rint = (a, b) => Math.floor(rnd(a, b + 1));
  const pickOne = a => a[Math.floor(Math.random() * a.length)];
  const vmin = () => Math.min(innerWidth, innerHeight) / 100;
  const still = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const screenNow = () => { try { return S.screen; } catch (e) { return ''; } };
  const safe = fn => { try { return fn(); } catch (e) { console.warn('[ego]', e); return undefined; } };
  const anim = (el, frames, opt) => { if (!el || !el.animate) return null; try { return el.animate(frames, opt); } catch (e) { return null; } };
  const center = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; };
  const inRect = (r, x, y) => r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  function visible(el) {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    return r.width > 4 && r.height > 4 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
  }
  function overlayOpen() {
    return ['parent', 'album', 'sleep', 'reward'].some(id => {
      const e = byId(id); if (!e || e.hidden) return false;
      const cs = getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden';
    });
  }
  const lastInput = () => { try { return lastTouch; } catch (e) { return 0; } };

  // ── 소리: 장난 소리는 매번 높이를 0.95~1.06배로 살짝 바꾸고 ego 통로로 내요(화면 이탈 시 바로 정리) ──
  const jit = () => rnd(.95, 1.06);
  const snd = fn => { try { if (typeof inBus === 'function') inBus('ego', () => fn(jit())); else fn(jit()); } catch (e) {} };
  const SND = {
    giggle() { snd(j => { if (typeof wsfx === 'function' && wsfx('giggle1', { v: .5, p: j })) return; [0, .1, .2, .31].forEach((t, i) => tone({ f: (760 + (i % 2) * 170) * j, f2: (1040 + (i % 2) * 120) * j, t, d: .08, v: .1, type: 'triangle' })); }); },
    boing() { snd(j => { if (typeof wsfx === 'function' && wsfx('boing', { v: .48, p: j })) return; tone({ f: 260 * j, f2: 640 * j, d: .18, v: .13, type: 'triangle' }); }); },
    knock() { snd(j => { if (typeof wsfx === 'function' && wsfx('tok1', { v: .55, p: j })) return; [0, .2, .4].forEach(t => { tone({ f: 210 * j, f2: 140 * j, t, d: .07, v: .3, type: 'triangle' }); noise({ t, d: .04, v: .1, f: 1100 * j, q: 1.2 }); }); }); },
    achoo() { snd(j => { if (typeof wsfx === 'function' && wsfx('sneeze', { v: .52, p: j })) return; noise({ f: 2200 * j, f2: 850 * j, d: .25, v: .14, q: .6 }); tone({ f: 520 * j, f2: 300 * j, t: .02, d: .18, v: .08, type: 'triangle' }); }); },
    startle() { snd(j => { if (typeof wsfx === 'function' && wsfx('boop', { v: .48, p: 1.2 * j })) return; tone({ f: 520 * j, f2: 1250 * j, d: .14, v: .12, type: 'triangle' }); }); },
    pop() { snd(j => { if (typeof wsfx === 'function' && wsfx('bubpop1', { v: .52, p: j })) return; [0, .06, .12, .18].forEach(t => tone({ f: (600 + Math.random() * 500) * j, f2: 1500 * j, t, d: .07, v: .12 })); }); },
    clap() { snd(j => [0, .18].forEach(t => noise({ t, d: .06, v: .16, f: 1500 * j, q: .9 }))); },
    thump() { snd(j => { if (typeof wsfx === 'function' && wsfx('heartbeat', { v: .65, p: j })) return; tone({ f: 90 * j, f2: 52, d: .15, v: .34 }); tone({ f: 180 * j, f2: 104, d: .13, v: .14, type: 'triangle' }); tone({ f: 78 * j, f2: 46, t: .19, d: .15, v: .26 }); tone({ f: 156 * j, f2: 92, t: .19, d: .13, v: .11, type: 'triangle' }); }); },
    boom() { snd(j => { if (typeof wsfx === 'function' && wsfx('thud', { v: .62, p: .88 * j })) return; tone({ f: 110 * j, f2: 48, d: .5, v: .32, type: 'triangle' }); noise({ f: 300 * j, f2: 120, d: .45, v: .12, q: .5 }); }); },
    toot() { snd(j => { if (typeof wsfx === 'function' && wsfx('toot', { v: .48, p: j })) return; tone({ f: 620 * j, d: .16, v: .1, type: 'triangle' }); tone({ f: 780 * j, t: .2, d: .22, v: .1, type: 'triangle' }); }); },
    sparkle() { safe(() => sparkle()); }
  };

  // ── 말하기: 녹음이 있으면 목소리로, 아직 없으면 말풍선 글자만(로봇 목소리를 섞지 않게) ──
  // 부모 메뉴에서 기기 목소리를 골랐으면 다른 대사처럼 기기 목소리로 말해요.
  let lastLine = '', lastLineAt = 0, bubbleEl = null;
  const recorded = (t, who) => { try { const s = sayText(t); return VSET.has(vHash(s)) || !!fUrl(s, who); } catch (e) { return false; } };
  // 말풍선이 붙은 친구가 누구인지 → 그 친구 목소리로 말해요
  function speaker(near) {
    for (let e = near, i = 0; e && i < 4; e = e.parentElement, i++) if (e._ch) return e._ch.id;
    const im = near && (near.tagName === 'IMG' ? near : near.querySelector && near.querySelector('img'));
    return im ? FriendMotion.who(im) : '';
  }
  const deviceVoice = () => { try { return !vOn(); } catch (e) { return false; } };
  function talk(t, near, again) {
    const n = nowMs();
    const who = safe(() => speaker(near)) || '', key = who + '|' + t;
    if (!again && key === lastLine && n - lastLineAt < 2500) return;
    lastLine = key; lastLineAt = n;
    bubble(t, near);
    if (recorded(t, who) || deviceVoice()) safe(() => say(t, 'auto', null, { who }));
  }
  function bubble(t, near) {
    if (bubbleEl) { bubbleEl.remove(); bubbleEl = null; }
    const b = document.createElement('div'); b.className = 'ego-bubble'; b.textContent = t;
    document.body.appendChild(b); bubbleEl = b;
    const r = near && near.isConnected ? near.getBoundingClientRect()
      : { left: innerWidth / 2, top: innerHeight * .45, width: 0, height: 0, bottom: innerHeight * .45 };
    const bw = b.offsetWidth, bh = b.offsetHeight, m = 8, cx = r.left + r.width / 2;
    let y = r.top - bh - 14, below = false;
    if (y < m + innerHeight * .08) { y = r.bottom + 14; below = true; }   // 위에 자리가 없으면 아래에
    if (y + bh > innerHeight - m) { y = Math.max(m, Math.min(r.top + r.height * .2, innerHeight - m - bh)); below = false; }
    let x = Math.min(Math.max(m, cx - bw / 2), Math.max(m, innerWidth - m - bw));
    const ask = screenNow() === 'feed' && byId('fdAsk');   // 밥 주기: 부탁 말판과 글자가 겹치지 않게 옆으로 비켜요
    if (ask && visible(ask)) { const q = ask.getBoundingClientRect(); if (y < q.bottom && y + bh > q.top && x < q.right + 8) x = Math.max(x, Math.min(q.right + 8, innerWidth - m - bw)); }
    b.style.setProperty('--tail', Math.min(Math.max(14, cx - x), Math.max(14, bw - 14)) + 'px');
    if (below) b.classList.add('ego-below');
    b.style.left = x + 'px'; b.style.top = y + 'px';
    anim(b, [{ opacity: 0, scale: '.6' }, { opacity: 1, scale: '1.06', offset: .6 }, { opacity: 1, scale: '1' }], { duration: 260, easing: 'ease-out' });
    setTimeout(() => {
      if (bubbleEl !== b) { b.remove(); return; }
      const a = anim(b, [{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' });
      const done = () => { b.remove(); if (bubbleEl === b) bubbleEl = null; };
      if (a) a.onfinish = done; else done();
    }, Math.min(3200, 1300 + t.length * 90));
  }
  function word(txt, x, y, sz) {
    const w = document.createElement('b'); w.className = 'ego-word'; w.textContent = txt;
    Object.assign(w.style, { left: x + 'px', top: y + 'px', fontSize: (sz || 5) + 'vmin' });
    document.body.appendChild(w);
    const a = anim(w, [{ opacity: 0, scale: '.5', translate: '-50% -50%' }, { opacity: 1, scale: '1.15', translate: '-50% -60%', offset: .25 },
      { opacity: 1, scale: '1', translate: '-50% -90%', offset: .7 }, { opacity: 0, scale: '1', translate: '-50% -140%' }], { duration: 1000, easing: 'ease-out' });
    if (a) a.onfinish = () => w.remove(); else setTimeout(() => w.remove(), 1000);
  }

  // ── 몸짓: 개별 속성만, 끝나면 사라져요 ──
  const SPRING = 'cubic-bezier(.34,1.56,.64,1)';
  const propsOf = img => {
    const host = img && img.parentElement;
    if (!host) return [];
    return [...host.children].filter(p => p !== img && p.matches && p.matches('.acc,.band,.badge,.ego-prop'));
  };
  function jelly(img) {   // 말랑: scale(1.12,0.88) → (0.92,1.10) → 1, 모자·리본·거품은 80ms 늦게 따라와요
    if (!img || still()) return;
    const f = [{ scale: '1 1' }, { scale: '1.12 .88', offset: .28 }, { scale: '.92 1.1', offset: .6 }, { scale: '1 1' }];
    anim(img, f, { duration: 560, easing: SPRING });
    propsOf(img).forEach(p => anim(p, f, { duration: 560, delay: 80, easing: SPRING }));
  }
  const hop = (img, h) => !still() && anim(img, [{ translate: '0 0' }, { translate: `0 ${h || -8}%`, offset: .45 }, { translate: '0 0' }], { duration: 420, easing: 'ease-out' });
  const wiggle = (img, deg, ms) => !still() && anim(img, [{ rotate: '0deg' }, { rotate: `${-deg}deg` }, { rotate: `${deg}deg` }, { rotate: `${-deg * .6}deg` }, { rotate: '0deg' }], { duration: ms || 600, easing: 'ease-in-out' });
  function spin(img) {    // 빙글빙글 + 콩 부딪힘
    if (!img || still()) return;
    anim(img, [{ rotate: '0deg', translate: '0 0' }, { rotate: '200deg', translate: '0 -6%', offset: .4 }, { rotate: '380deg', translate: '0 0', offset: .74 },
      { rotate: '352deg', translate: '3% 0', offset: .86 }, { rotate: '360deg', translate: '0 0' }], { duration: 1100, easing: 'ease-in-out' });
  }
  const squint = (img, ms) => { try { return FriendMotion.squint ? FriendMotion.squint(img, ms) : FriendMotion.wink(img); } catch (e) { return false; } };
  function blush(img) {   // 볼 빨개짐
    const r = img.getBoundingClientRect(), s = r.width * .16;
    [.3, .7].forEach(px => {
      const b = document.createElement('i'); b.className = 'ego-blush';
      Object.assign(b.style, { left: (r.left + r.width * px - s / 2) + 'px', top: (r.top + r.height * .45 - s * .3) + 'px', width: s + 'px', height: (s * .6) + 'px' });
      document.body.appendChild(b);
      const a = anim(b, [{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 1, offset: .75 }, { opacity: 0 }], { duration: 1400 });
      if (a) a.onfinish = () => b.remove(); else setTimeout(() => b.remove(), 1400);
    });
  }

  // ── 친구 고르기·기억 (WorldMemory) ──
  const store2 = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  const allChars = () => { try { return ALLCH.filter(c => c && c.id); } catch (e) { return []; } };
  function charById(id) {
    if (!id) return null;
    try { if (id === 'yuju' && GIRL) return GIRL; } catch (e) {}
    return allChars().find(c => c.id === id) || null;
  }
  const randChar = () => pickOne(allChars()) || null;
  function remember(id) {
    if (!id || id === 'yuju') return;
    const list = store2.get('yj_ego_fav', []);
    list.push(id); while (list.length > 20) list.shift();
    store2.set('yj_ego_fav', list);
  }
  function favChar() {   // 최근에 가장 많이 고른 친구(같으면 더 최근)
    const list = store2.get('yj_ego_fav', []);
    if (!Array.isArray(list) || !list.length) return null;
    const score = new Map();
    list.forEach((id, i) => score.set(id, (score.get(id) || 0) + 1 + i / 1000));
    const best = [...score.entries()].sort((a, b) => b[1] - a[1])[0];
    return best ? charById(best[0]) : null;
  }
  const seenPick = {};
  function trackPicks() {
    [['ck', () => CK.who], ['ba', () => BA.who], ['ho', () => HO.who]].forEach(([k, get]) => {
      let w = null; try { w = get(); } catch (e) {}
      if (w && w.id && seenPick[k] !== w) { if (seenPick[k] !== undefined) remember(w.id); seenPick[k] = w; }
      else if (!w && seenPick[k] === undefined) seenPick[k] = null;
    });
  }
  function getMess() {
    const m = store2.get('yj_ego_mess', null);
    if (!m || !m.id || nowMs() - (m.t || 0) > CFG.messMs) return null;
    return m;
  }
  const setMess = m => store2.set('yj_ego_mess', m);
  function noteMess() {   // 목욕을 하다 나왔으면, 거품·물감이 묻은 채로 놀이터에 나와요
    try {
      if (!BA.who || !BA.who.id) return;
      const st = BA.stage;
      if (['bomb', 'fizz', 'rub'].includes(st)) setMess({ id: BA.who.id, kind: 'foam', paint: BA.kind !== 'mud', t: nowMs() });
      else if (st === 'play' && BA.kind !== 'mud') setMess({ id: BA.who.id, kind: 'paint', t: nowMs() });
    } catch (e) {}
  }

  // ── 친구 만들기 ──
  function actor(ch, o) {
    o = o || {};
    const b = document.createElement('button'); b.type = 'button'; b.className = 'ego-actor' + (o.cls ? ' ' + o.cls : '');
    b.setAttribute('aria-label', o.label || (ch && ch.name) || '친구');
    const im = new Image(); im.className = 'ego-body'; im.alt = ''; im.draggable = false;
    try { im.src = o.src || charSrc(ch); } catch (e) { im.src = o.src || ''; }
    b.appendChild(im); b._img = im; b._ch = ch;
    Object.assign(b.style, { width: o.w + 'px', height: (o.h || o.w) + 'px' });
    document.body.appendChild(b);
    safe(() => FriendMotion.mount(im, ch));
    return b;
  }
  const place = (b, x, y) => { b.style.left = x + 'px'; b.style.top = y + 'px'; };
  function leaveAndRemove(b, frames, ms) {
    const a = anim(b, frames, { duration: ms || 420, easing: 'ease-in', fill: 'forwards' });
    if (a) a.onfinish = () => b.remove(); else b.remove();
  }

  // ── 살아 있는 친구 (LivingCharController): 숨쉬기·눈 깜빡임은 FriendMotion, 여기서는 부위 반응·빙글빙글·가끔 몸짓 ──
  const living = new Map();   // 누르는 곳 → {img, v74Tap}
  let dizzyUntil = 0;
  // v74Tap: v74가 이미 톡 반응(웃음·꾹)을 하는 친구(병원·상어). 코·발만 새 반응, 배·머리는 v74 그대로
  function live(host, img, v74Tap) {
    if (!host || !img) return null;
    const L = living.get(host) || { next: nowMs() + rnd(1500, 4000) };   // 처음 몸짓은 금방
    L.img = img; L.v74Tap = !!v74Tap; living.set(host, L);
    return L;
  }
  function zoneAt(img, x, y) {   // 기획서 4.2 부위
    const r = img.getBoundingClientRect();
    if (!r.width || !r.height) return 'belly';
    const nx = (x - r.left) / r.width, ny = (y - r.top) / r.height;
    if (ny >= .35 && ny < .48 && nx >= .35 && nx <= .65) return 'nose';
    if (ny < .5) return 'head';
    if (ny < .78) return 'belly';
    return 'feet';
  }
  const gests = new Map();   // 손가락마다 누른 친구 (두 손으로 만져도 서로 지우지 않게)
  function hostOf(t) {
    for (const [h, L] of living) if (h.isConnected && (h === t || h.contains(t))) return [h, L];
    return null;
  }
  function onDown(e) {
    const hit = hostOf(e.target);
    if (!hit) { gests.delete(e.pointerId); return; }
    const r = hit[1].img.getBoundingClientRect();
    gests.set(e.pointerId, { lx: e.clientX, ly: e.clientY, ix: r.left, iy: r.top, path: 0, abs: 0, L: hit[1], rubbed: false, zone: zoneAt(hit[1].img, e.clientX, e.clientY) });
  }
  function onMove(e) {
    const g = gests.get(e.pointerId); if (!g) return;
    // 친구를 끌고 가면 그림도 같이 움직여요. 그림에 대해 손가락이 움직인 거리만 세서, 끌기는 쓰다듬기로 치지 않아요
    const r = g.L.img.getBoundingClientRect();
    g.abs += Math.hypot(e.clientX - g.lx, e.clientY - g.ly);
    if (!g.L.img.closest('.steering,.held,.pulling')) g.path += Math.hypot((e.clientX - g.lx) - (r.left - g.ix), (e.clientY - g.ly) - (r.top - g.iy));
    g.lx = e.clientX; g.ly = e.clientY; g.ix = r.left; g.iy = r.top;
    if (!g.rubbed && g.path >= CFG.rubPx && inRect(r, e.clientX, e.clientY)) {
      g.rubbed = true; react(g.L, 'rub', zoneAt(g.L.img, e.clientX, e.clientY));
    }
  }
  function onUp(e) {
    const g = gests.get(e.pointerId); if (!g) return;
    gests.delete(e.pointerId);
    if (e.type !== 'pointercancel' && !g.rubbed && g.abs < CFG.tapPx) react(g.L, 'tap', g.zone);
  }
  function react(L, kind, zone) {
    const img = L.img, n = nowMs();
    if (cur || n - lastEnd < 400 || overlayOpen() || !img.isConnected || n < dizzyUntil) return;   // 장난 중이면 쉬어요(우선순위 3 > 4)
    if (kind === 'tap') {
      L.taps = (L.taps || []).filter(t => n - t < CFG.dizzyWin); L.taps.push(n);
      if (L.taps.length >= CFG.dizzyTaps) {   // 마구 누르면 빙글빙글만(그 뒤 4초는 쉬어요)
        L.taps = []; dizzyUntil = n + CFG.dizzyCool;
        spin(img); SND.giggle(); talk(LN.dizzy, img, true);
        const s = screenNow(); setTimeout(() => { if (img.isConnected && screenNow() === s && !overlayOpen()) SND.giggle(); }, 900);   // 떠난 뒤에는 웃지 않아요
        return;
      }
      if (L.v74Tap && zone !== 'nose' && zone !== 'feet') return;   // 배·머리 톡은 v74 반응 그대로(겹치지 않게)
      if (n - (L.lastT || 0) < 700) return;
      L.lastT = n;
      if (zone === 'nose') {
        squint(img, 450); wiggle(img, 4, 360); SND.achoo(); talk(LN.achoo, img);
        setTimeout(() => hop(img, -11), 280);
      } else if (zone === 'feet') {
        SND.startle(); hop(img, -12); talk(LN.feet, img);
        setTimeout(() => !still() && anim(img, [{ rotate: '0deg' }, { rotate: '7deg', offset: .3 }, { rotate: '7deg', offset: .7 }, { rotate: '0deg' }], { duration: 900 }), 420);
      } else if (zone === 'belly') {
        jelly(img); SND.giggle(); talk(LN.hehe, img);
      } else {
        jelly(img); SND.boing(); squint(img, 200);
      }
      return;
    }
    if (n - (L.lastR || 0) < 1500) return;
    L.lastR = n;
    if (zone === 'belly' || zone === 'feet') { wiggle(img, 7, 900); SND.giggle(); talk(LN.bellyRub, img); }
    else {
      squint(img, 1100); blush(img);
      const r = img.getBoundingClientRect(); safe(() => heartBurst(r.left + r.width / 2, r.top + r.height * .25));
      talk(LN.headRub, img);
    }
  }
  function idleLife(img) {   // 6~9초마다 하나: 깡충 / 몸 흔들기 / 하품 (v76: v75보다 두 배쯤 크게)
    if (still()) return;
    const k = rint(0, 2);
    if (k === 0) anim(img, [{ translate: '0 0', scale: '1 1' }, { translate: '0 0', scale: '1.06 .94', offset: .18 }, { translate: '0 -8%', scale: '.95 1.06', offset: .45 }, { translate: '0 0', scale: '1.04 .96', offset: .75 }, { translate: '0 0', scale: '1 1' }], { duration: 620, easing: 'ease-out' });
    else if (k === 1) wiggle(img, 7, 1000);
    else { anim(img, [{ scale: '1 1' }, { scale: '1.08 .93', offset: .4 }, { scale: '1.08 .93', offset: .7 }, { scale: '1 1' }], { duration: 1400, easing: 'ease-in-out' }); squint(img, 800); }
  }
  // 주인공 친구들: 쓰다듬기·빙글빙글, 코·발을 톡 하면 에취·깜짝(v76). 조건이 끝난 친구는 빼요
  const visImg = el => el && [...el.querySelectorAll('img')].find(i => i.getClientRects().length > 0);
  function v74Friends() {
    const want = new Map();   // 누르는 곳 → [그림, v74Tap]
    try {
      const s = screenNow();
      if (s === 'cake') { const w = byId('ckWho'); if (w && ['cakepick', 'deco', 'candle'].includes(CK.stage)) want.set(w, [w, false]); }
      else if (s === 'hosp') { const f = byId('hoF'), im = f && f.querySelector('img.who'); if (im && HO.stage === 'well') want.set(f, [im, true]); }
      else if (s === 'feed') { const sh = FD.shark, im = visImg(sh && sh.querySelector('.sb')); if (im && FD.stage === 'eat' && !FD.busy) want.set(sh, [im, true]); }
      document.querySelectorAll('.screen.on .pal2 img').forEach(im => want.set(im.closest('.pal2') || im, [im, true]));   // 퍼즐 파티·까꿍 사진·그림자 친구는 톡하면 이름을 말해요: 코·발만 새 반응. 손가락은 그림 둘레 칸(.pal2)에 닿아요
    } catch (e) {}
    for (const [h, L] of [...living]) if (L.main && !want.has(h)) living.delete(h);
    for (const [h, [im, v]] of want) { const L = live(h, im, v); if (L) L.main = true; }
  }
  // v74 톡 반응보다 코·발 새 반응이 먼저예요(병원·상어·.pal2 친구). true면 v74는 이번 톡을 쉬어요
  function mine(e) {
    const g = e && gests.get(e.pointerId); if (!g || !g.L.v74Tap) return false;
    if (g.zone !== 'nose' && g.zone !== 'feet') return false;
    const n = nowMs();
    return !(cur || n - lastEnd < 400 || overlayOpen() || n < dizzyUntil || n - (g.L.lastT || 0) < 700 || !g.L.img.isConnected);
  }

  // ── 장난 관리 (EgoEventManager) ──
  let cur = null, lastType = '', lastEnd = 0, deck = [];
  const rounds = {};
  function drawCard() {
    if (!deck.length) {
      deck = Array.from({ length: CFG.deckSize }, (_, i) => i < CFG.deckYes);
      for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    }
    return deck.pop();
  }
  function roundKey(s) {
    try {
      switch (s) {
        case 'game': return PZ_S.gen; case 'cake': return CK.gen; case 'bath': return BA.gen; case 'hosp': return HO.gen;
        case 'feed': return FD.gen; case 'train': return TR.gen; case 'peek': return PK.gen;
      }
      return S.visit;
    } catch (e) { return 0; }
  }
  function roundOf(s) {
    const k = roundKey(s);
    let r = rounds[s];
    if (!r) r = rounds[s] = { s, key: k, n: 1, dec: null, used: false, c: 0, at: 1 };
    else if (r.key !== k) Object.assign(r, { key: k, n: r.n + 1, dec: null, used: false, c: 0, at: 1 });
    return r;
  }
  // 시험용: window.__ego = true(항상) / false(안 함)
  let upId = null; window.addEventListener('pointerup', e => { upId = e.pointerId; }, true);   // 방금 뗀 손가락 (앱이 단추를 대신 눌러 줄 때의 click에는 손가락 번호가 없어요)
  const forced = () => window.__ego === true ? true : window.__ego === false ? false : null;
  function allow(type, o) {
    o = o || {};
    const f = forced();
    if (f === false || cur || overlayOpen() || document.hidden) return null;
    if (nowMs() - lastEnd < CFG.gap) return null;
    const r = roundOf(screenNow());
    if (r.used) return null;
    const gt = f === true ? undefined : gate(r.s);   // v77: 판 감독(round.js)이 이 판 깜짝 카드를 정했으면 그대로 따라요
    if (gt === false) return null;
    if (f !== true) {
      if (r.n < (o.minRound || CFG.minRound)) return null;
      if (o.sur) return null;                        // 그 판에 v74 깜짝 놀람이 있으면 쉬어요
    }
    // v76: 앱을 열고 그 놀이에서 아직 장난이 없었으면(또는 놀이터처럼 always면) 이번 판은 꼭 해요. 못 하고 판이 끝나면 다음 판에 또 꼭
    if (r.dec === null || (gt === true && !r.dec)) { r.dec = gt === true || f === true || o.always || !firstDone.has(r.s) ? true : drawCard(); r.at = o.at ? rint(o.at[0], o.at[1]) : 1; }
    if (!r.dec) return null;
    r.c++;
    if (f !== true && r.c < r.at) return null;
    return r;
  }
  const firstDone = new Set();   // 이번에 앱을 열고 장난이 한 번이라도 나온 화면
  // v77 판 감독(js/round.js)과 나눠 쓰기: true(이 판은 장난 카드) / false(이 판은 다른 깜짝이나 없음) / undefined(판 감독이 안 맡은 놀이)
  function gate(s) { try { const R = window.RoundEngine; return R && R.egoGate ? R.egoGate(s) : undefined; } catch (e) { return undefined; } }
  function told(s) { try { const R = window.RoundEngine; if (R && R.egoDone) R.egoDone(s); } catch (e) {} }
  function begin(type, r, ev) {
    r.used = true; lastType = type; firstDone.add(r.s); told(r.s);
    Object.assign(ev, { type, t0: nowMs(), timers: [], offs: [], done: false });
    cur = ev;
    ev.autoT = setTimeout(() => finishEv('auto'), rnd(CFG.autoMin, CFG.autoMax));
    return ev;
  }
  const ready = ev => ev && !ev.done && nowMs() - ev.t0 >= CFG.debounce;
  function later(ev, ms, fn) { ev.timers.push(setTimeout(() => { if (!ev.done) safe(fn); }, ms)); }
  function listen(ev, t, type, fn, cap) { t.addEventListener(type, fn, cap); ev.offs.push(() => t.removeEventListener(type, fn, cap)); }
  function restartAuto(ev) { clearTimeout(ev.autoT); ev.autoT = setTimeout(() => finishEv('auto'), rnd(CFG.autoMin, CFG.autoMax)); }
  function finishEv(how) {
    const ev = cur;
    if (!ev || ev.done) return;
    ev.done = true; cur = null; lastEnd = nowMs();
    clearTimeout(ev.autoT); ev.timers.forEach(clearTimeout); ev.offs.forEach(f => safe(f));
    if (how === 'auto' && !ev.noJoke) talk(LN.joke, ev.actor && ev.actor.isConnected ? ev.actor : null, true);
    safe(() => ev.end && ev.end(how));
  }

  // ── 구석 관중 친구 (퍼즐·요리·그림) ──
  // 그림에서는 종이 왼쪽 아래에 서요. 오른쪽 아래는 요술봉 자리예요
  const spec = { el: null, scr: '', hideT: 0, clapAt: 0, pointAt: 0 };
  function specEnsure() {
    const s = screenNow();
    if (spec.el && spec.scr === s && spec.el.isConnected) return spec.el;
    specDrop();
    const ch = favChar() || randChar(); if (!ch) return null;
    const z = vmin() * 19, b = actor(ch, { w: z, h: z, cls: 'ego-spec' });
    const paper = s === 'draw' && byId('paper');
    if (paper && visible(paper)) { const p = paper.getBoundingClientRect(); place(b, p.left + z * .02, p.bottom - z * .96); }
    else place(b, Math.max(6, innerWidth * .012), innerHeight - z * .98);
    b.style.transition = 'translate .34s ' + SPRING + ', opacity .25s, scale .2s';
    hideSpecEl(b);
    spec.el = b; spec.scr = s; live(b, b._img, false);
    return b;
  }
  // 숨을 때는 투명해지고 눌리지도 않아요(밑에 있는 색연필·버튼을 가리지 않게)
  function hideSpecEl(b) { Object.assign(b.style, { translate: '0 45%', opacity: '0', pointerEvents: 'none' }); }
  function specShow(ms) {
    const b = specEnsure(); if (!b) return null;
    const over = specOver(b);   // 퍼즐: 아직 남은 조각과 겹치면 작아져서 구석에서 빼꼼, 그래도 겹치면 톡은 밑의 조각이 받아요
    Object.assign(b.style, { translate: '0 0', opacity: '1', pointerEvents: over === 2 ? 'none' : '', scale: over ? '.58' : '', transformOrigin: '0 100%' });
    clearTimeout(spec.hideT); spec.hideT = setTimeout(specHide, ms || 1800);
    return b;
  }
  // 0 안 겹침 · 1 작아지면 안 겹침 · 2 작아져도 겹침
  function specOver(b) {
    if (spec.scr !== 'game') return 0;
    let L = []; try { L = G && !G.over ? G.P.filter(q => !q.locked && !q.el.hidden).map(q => (q.wrap ? q.wrap.el : q.el).getBoundingClientRect()) : []; } catch (e) {}
    const x = parseFloat(b.style.left) || 0, y = parseFloat(b.style.top) || 0, w = b.offsetWidth, h = b.offsetHeight;
    const hit = k => L.some(r => r.left < x + w * k - 4 && r.right > x + 4 && r.top < y + h - 4 && r.bottom > y + h * (1 - k) + 4);
    return hit(1) ? (hit(.58) ? 2 : 1) : 0;
  }
  function specHide() { clearTimeout(spec.hideT); if (spec.el) hideSpecEl(spec.el); }
  function specDrop() { clearTimeout(spec.hideT); if (spec.el) { living.delete(spec.el); spec.el.remove(); } spec.el = null; spec.scr = ''; }
  function specClap() {   // 잘하면 짝짝 (장난 중에는 안 나와요)
    const n = nowMs();
    if (cur || overlayOpen() || n - spec.clapAt < 1500) return;
    spec.clapAt = n;
    const b = specShow(1700); if (!b) return;
    setTimeout(() => {
      if (!b.isConnected || cur) return;
      safe(() => FriendMotion.act(b._img, 'cheer')); SND.clap();
      const c = center(b); word('짝짝!', c.x + c.w * .45, c.y - c.h * .45, 4.6);
    }, 300);
  }
  function specPoint(x, y) {   // 가만히 있으면 정답 자리를 가리키고 쏙 숨어요
    const n = nowMs();
    if (cur || overlayOpen() || n - spec.pointAt < 12000) return;
    spec.pointAt = n;
    const b = specShow(2300); if (!b) return;
    setTimeout(() => {
      if (!b.isConnected || cur) return;
      const c = center(b), deg = x > c.x ? 9 : -9;
      anim(b._img, [{ rotate: '0deg' }, { rotate: deg + 'deg', offset: .25 }, { rotate: deg + 'deg', offset: .8 }, { rotate: '0deg' }], { duration: 1500, easing: 'ease-in-out' });
      safe(() => sceneRipple(x, y, vmin() * 14, '#fff0a6'));
      const mk = document.createElement('div'); mk.className = 'ego-point'; mk.textContent = '▼';
      mk.style.left = x + 'px'; mk.style.top = y + 'px'; document.body.appendChild(mk);
      setTimeout(() => mk.remove(), 1500);
      talk(LN.pzHere, b._img);
    }, 320);
  }

  // ── 놀이별 장난 ──
  // 병원: 청진기 세 번 콩닥 뒤에 "유주도 콩닥콩닥 해볼까?" (청진기 진찰을 끊지 않아요)
  function hoSteth(go) {
    if (screenNow() !== 'hosp') return false;
    let sur = false; try { sur = !!HO.sur; } catch (e) {}
    const r = allow('hosp', { sur }); if (!r) return false;
    const f = byId('hoF'); if (!f || !visible(f)) return false;
    const fi = f.querySelector('img.who');
    const ev = begin('hosp', r, {});
    const v = vmin(), z = v * 38, h = z * 480 / 445, fr = f.getBoundingClientRect();
    const x = innerWidth / 2 - z / 2, y = Math.max(innerHeight * .16, innerHeight / 2 - h * .5);
    const b = actor(null, { w: z, h, src: 'chars/ho_steth.webp', cls: 'ego-giant', label: '청진기' });
    place(b, x, y); ev.actor = b;
    const sx = fr.left + fr.width * .5 - (x + z / 2), sy = fr.top + fr.height * .45 - (y + h / 2);
    anim(b, [{ translate: `${sx}px ${sy}px`, scale: '.35', opacity: 0 }, { translate: '0 0', scale: '1.06', opacity: 1, offset: .75 }, { translate: '0 0', scale: '1', opacity: 1 }], { duration: 520, easing: 'ease-out' });
    talk(LN.hoAsk, b, true);
    const beat = () => {
      SND.thump(); anim(b._img, [{ scale: '1' }, { scale: '1.07' }, { scale: '1' }], { duration: 260 });
      const c = center(b); word('콩닥', c.x + z * .28, c.y - h * .25, 5.5);
    };
    later(ev, 700, beat); later(ev, 1400, beat); later(ev, 2100, beat);
    const tap = e => {
      if (!ready(ev)) return;
      safe(() => heartBurst(e.clientX, e.clientY)); SND.giggle(); talk(LN.hoTap, b, true);
      if (fi) safe(() => FriendMotion.act(fi, 'cheer'));
      finishEv('tap');
    };
    listen(ev, document, 'pointerdown', e => {   // 청진기든 친구든 화면을 누르면 "튼튼해요!"
      if (e.target.closest && e.target.closest('.topbar,.v73-step,.rbtn,#parent,#album')) return;   // 뒤로 가기 등은 그대로
      e.preventDefault(); e.stopPropagation(); tap(e);
    }, true);
    ev.end = how => {
      if (how === 'clean') { b.remove(); setTimeout(go, 150); return; }
      leaveAndRemove(b, [{ translate: '0 0', scale: '1', opacity: 1 }, { translate: `${sx}px ${sy}px`, scale: '.3', opacity: 0 }], 420);
      setTimeout(go, how === 'auto' ? 900 : 1100);
    };
    return true;
  }

  // 밥 주기(쟁반): "이거 말고~ 저거 줘!" 다른 음식을 가리켜요. 가리킨 것이나 처음 것을 다시 주면 "에잇, 알았어 냠냠!"
  function fdOffer(f) {
    if (screenNow() !== 'feed') return false;
    if (cur && cur.type === 'feed') {
      const ev = cur;
      if (!ready(ev)) return true;
      if (f === ev.pt || f === ev.orig) talk(LN.fdYes, ev.actor, true);
      finishEv('tap');
      return false;
    }
    if (cur) return false;
    let ok = false; try { ok = !!FD.tray && FD.stage === 'eat' && FD.fish.length >= 2; } catch (e) {}
    if (!ok) return false;
    let sur = false; try { sur = !!FD.sur; } catch (e) {}
    const r = allow('feed', { sur, at: [1, 2] }); if (!r) return false;
    const others = FD.fish.filter(x => x !== f && x.el && x.el.isConnected);
    if (!others.length) return false;
    const pt = pickOne(others), sh = FD.shark;
    const ev = begin('feed', r, { orig: f, pt }); ev.actor = sh;
    const shimg = (sh && sh.querySelector('.sb img')) || sh;
    !still() && anim(shimg, [{ rotate: '0deg' }, { rotate: '-9deg' }, { rotate: '9deg' }, { rotate: '-7deg' }, { rotate: '6deg' }, { rotate: '0deg' }], { duration: 700, easing: 'ease-in-out' });
    SND.boing(); talk(LN.fdNo, sh, true);
    const mk = document.createElement('div'); mk.className = 'ego-point'; mk.textContent = '▼'; document.body.appendChild(mk);
    const pos = () => {
      if (!pt.el.isConnected) { mk.remove(); return; }
      const q = pt.el.getBoundingClientRect(); mk.style.left = (q.left + q.width / 2) + 'px'; mk.style.top = (q.top - 4) + 'px';
    };
    pos(); const iv = setInterval(pos, 200); ev.offs.push(() => clearInterval(iv));
    anim(pt.el, [{ scale: '1' }, { scale: '1.15' }, { scale: '1' }], { duration: 500, iterations: 2 });
    ev.end = () => mk.remove();
    return true;   // 처음 준 음식은 쟁반으로 돌아가요
  }

  // 목욕: 거품을 바르려 하면 "으악, 차가워!" 구석으로 도망 → 톡 "히히, 잡혔다!"
  function baDown(e) {
    if (screenNow() !== 'bath') return false;
    if (cur && cur.type === 'bath') {
      const ev = cur;
      if (!ready(ev)) return true;
      SND.giggle(); talk(LN.baTap, ev.actor, true); finishEv('tap');
      return true;
    }
    if (cur) return false;
    let ok = false; try { ok = BA.stage === 'rub' && BA.pid == null; } catch (er) {}
    if (!ok) return false;
    let sur = false; try { sur = !!BA.sur; } catch (er) {}
    const r = allow('bath', { sur }); if (!r) return false;
    const f = byId('baF'), area = byId('baArea');
    if (!f || !area || !visible(f)) return false;
    const ev = begin('bath', r, {}); ev.actor = f;
    const fr = f.getBoundingClientRect(), A = area.getBoundingClientRect();
    const goLeft = fr.left + fr.width / 2 > A.left + A.width / 2;   // 넓은 쪽 구석으로
    const room = goLeft ? A.left - fr.left : A.right - fr.right;
    const dx = goLeft ? Math.max(room + fr.width * .2, -fr.width * .62) : Math.min(room - fr.width * .2 + fr.width * .4, fr.width * .62);
    const dy = -fr.height * .06;
    SND.startle();
    const w0 = safe(() => speaker(f)) || '';
    if (recorded(LN.baRun, w0) || deviceVoice()) safe(() => say(LN.baRun, 'auto', null, { who: w0 }));
    later(ev, 490, () => bubble(LN.baRun, f));   // 말풍선은 친구가 옮겨 간 자리에 띄워요(샤워기 얼굴을 가리지 않게)
    // 문지르던 손가락으로 쫓아가 닿아도 톡과 똑같이 "히히, 잡혔다!"
    listen(ev, area, 'pointermove', e2 => {
      if (nowMs() - ev.t0 < 900) return;
      const q = f.getBoundingClientRect();
      if (Math.hypot((e2.clientX - q.left - q.width / 2) / q.width, (e2.clientY - q.top - q.height * .42) / q.height) > .36) return;
      SND.giggle(); talk(LN.baTap, f, true); finishEv('tap');
    });
    const hold = anim(f, [{ translate: '0 0', scale: '1', rotate: '0deg' },
      { translate: `${dx * .5}px ${dy - fr.height * .1}px`, scale: '.92', rotate: `${goLeft ? -8 : 8}deg`, offset: .5 },
      { translate: `${dx}px ${dy}px`, scale: '.85', rotate: '0deg' }], { duration: 480, easing: 'ease-out', fill: 'forwards' });
    later(ev, 560, () => { const im = f.querySelector('img'); if (im) wiggle(im, 4, 500); });
    ev.end = how => {
      if (how === 'clean') { if (hold) hold.cancel(); return; }
      anim(f, [{ translate: `${dx}px ${dy}px`, scale: '.85', rotate: '0deg' }, { translate: `${dx * .4}px ${dy - fr.height * .14}px`, scale: '.95', rotate: '0deg', offset: .5 },
        { translate: '0 0', scale: '1', rotate: '0deg' }], { duration: 440, easing: 'ease-in-out' });
      if (hold) hold.cancel();
      if (how === 'tap') setTimeout(() => { const im = f.querySelector('img'); if (im && im.isConnected) jelly(im); }, 440);
    };
    return true;   // 이 누름은 문지르기를 시작하지 않아요
  }

  // 생일 파티(12월에는 크리스마스 트리): 막 올린 과일·쿠키를 친구가 냠! → "어? 딸기가 어디 갔지? 히히" → 친구를 톡 "들켰다!" 하고 돌려놔요
  function ckDeco(el, img) {
    if (screenNow() !== 'cake' || cur || !el || !el.isConnected) return;
    const name = FRUITS[img]; if (!name) return;
    let ok = false; try { ok = CK.stage === 'deco'; } catch (e) {}
    if (!ok) return;
    let sur = false; try { sur = !!CK.sur; } catch (e) {}
    const r = allow('cake', { sur, at: [1, 3] }); if (!r) return;
    const who = byId('ckWho'); if (!who || !visible(who)) return;
    const ev = begin('cake', r, {}); ev.actor = who;
    const er = el.getBoundingClientRect(), wr = who.getBoundingClientRect();
    const dx = wr.left + wr.width * .5 - (er.left + er.width / 2), dy = wr.top + wr.height * .45 - (er.top + er.height / 2);
    const hold = anim(el, [{ translate: '0 0', scale: '1', opacity: 1 }, { translate: `${dx * .5}px ${dy * .5 - wr.height * .25}px`, scale: '.9', opacity: 1, offset: .55 },
      { translate: `${dx}px ${dy}px`, scale: '.3', opacity: 0 }], { duration: 520, easing: 'ease-in-out', fill: 'forwards' });
    later(ev, 480, () => safe(() => FriendMotion.act(who, 'chew')));
    later(ev, 620, () => talk(ckLost(name), who, true));
    listen(ev, who, 'pointerdown', () => { if (!ready(ev)) return; talk(LN.caught, who, true); finishEv('tap'); });
    ev.end = how => {   // 어떤 경우에도 과일은 제자리로 돌아와요(만든 것을 망가뜨리지 않기)
      if (hold) hold.cancel();
      if (how === 'clean' || !el.isConnected) return;
      anim(el, [{ translate: `${dx}px ${dy}px`, scale: '.3', opacity: 0 }, { translate: `${dx * .5}px ${dy * .5 - wr.height * .3}px`, scale: '1.15', opacity: 1, offset: .55 },
        { translate: '0 0', scale: '1', opacity: 1 }], { duration: 520, easing: 'ease-out' });
      setTimeout(() => { if (el.isConnected) { const c = center(el); safe(() => burst(c.x, c.y, 8, c.w)); SND.pop(); } }, 520);
    };
  }

  // 퍼즐: 조각 하나에 친구가 털썩 앉아요 → 톡/그 조각을 다시 잡으면 "히히, 비켜줄게!"
  function pzLock(p) {
    if (screenNow() !== 'game') return;
    specClap();
    let list = [];
    try {
      if (!G || G.over || G.done < 2 || (G.draft && G.draft.gift)) return;
      list = G.P.filter(q => q !== p && !q.locked && !q.wrap && !q.el.hidden && q.el.isConnected && visible(q.el));
    } catch (e) { return; }
    if (list.length < 2) return;
    const r = allow('puzzle', { at: [1, 2] }); if (!r) return;
    const q = pickOne(list), ev = begin('puzzle', r, {});
    specHide();   // 관중 친구와 같이 나오지 않아요
    const qr = q.el.getBoundingClientRect(), z = Math.max(qr.width, qr.height) * 1.15;
    const ch = favChar() || randChar(); if (!ch) { finishEv('clean'); return; }
    const b = actor(ch, { w: z, h: z }); ev.actor = b;
    place(b, qr.left + qr.width / 2 - z / 2, Math.max(4, qr.top + qr.height * .55 - z));   // 엉덩이가 조각 가운데쯤
    b.style.opacity = '0';
    later(ev, 480, () => {
      b.style.opacity = '';
      anim(b, [{ translate: `0 ${-innerHeight * .4}px`, opacity: 0 }, { translate: '0 0', opacity: 1, offset: .7 }, { translate: '0 0', opacity: 1 }], { duration: 520, easing: 'cubic-bezier(.3,1.4,.6,1)' });
    });
    later(ev, 1020, () => { jelly(b._img); SND.boing(); talk(LN.hehe, b); });
    restartAuto(ev);
    const leave = () => { talk(LN.pzMove, b, true); finishEv('tap'); };
    listen(ev, b, 'pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (!ready(ev)) return; SND.giggle(); leave(); });
    listen(ev, document, 'pointerdown', e => {   // 그 조각을 다시 잡으면 비켜 줘요(잡기는 그대로 돼요)
      if (b.contains(e.target) || !ready(ev)) return;
      if (inRect(q.el.getBoundingClientRect(), e.clientX, e.clientY)) leave();
    }, true);
    ev.end = how => {
      if (how === 'clean') { b.remove(); return; }
      const side = qr.left + qr.width / 2 > innerWidth / 2 ? 1 : -1;
      leaveAndRemove(b, [{ translate: '0 0', opacity: 1, rotate: '0deg' }, { translate: `${side * z * .4}px ${-z * .35}px`, opacity: 1, rotate: `${side * 12}deg`, offset: .45 },
        { translate: `${side * z * 1.1}px ${z * .2}px`, opacity: 0, rotate: `${side * 20}deg` }], 560);
    };
  }
  function pzIdle(p) {
    if (screenNow() !== 'game' || !p) return;
    let x, y; try { x = p.tx + p.w / 2; y = p.ty + p.h / 2; } catch (e) { return; }
    if (isFinite(x) && isFinite(y)) specPoint(x, y);
  }

  // 그림: 칠하다 멈추면 구석 친구가 반짝 스티커를 주고 가거나, 쓴 색으로 물들어요 "나도 빨개졌어!"
  let drawStroke = 0, drawIdleAt = 0;
  function drawTick() {
    if (screenNow() !== 'draw' || cur || !drawStroke) return;
    const paper = byId('paper'); if (!paper || !visible(paper)) return;
    const dm = byId('drawMagic'); if (dm && dm.classList.contains('on')) return;   // 그림 마법 중에는 쉬어요
    const wand = byId('dmWand'); if ((wand && wand.classList.contains('on') && !wand.classList.contains('used')) || paper.querySelector('.dmNext')) return;   // 요술봉이나 다음 친구를 누를 차례에는 끼어들지 않아요
    if (nowMs() - Math.max(lastInput(), drawStroke) < drawIdleAt) return;
    let col = '', name = '';
    try { col = D.color; const c = COLORS.find(k => k[0] === col); name = c ? c[1] : ''; } catch (e) {}
    const stickers = paper.querySelectorAll('.ego-sticker').length;
    const canTint = !!TINT[name], canGift = stickers < 3;
    if (!canTint && !canGift) return;
    const r = allow('draw', { minRound: 1 }); if (!r) return;
    if (canTint && (!canGift || Math.random() < .5)) drawTint(r, col, TINT[name]); else drawGift(r, paper);
  }
  function drawTint(r, col, line) {
    const ev = begin('draw', r, {});
    const b = specShow(4000); if (!b) { finishEv('clean'); return; }
    ev.actor = b;
    const t = document.createElement('i'); t.className = 'ego-tint';
    const src = b._img.src;
    t.style.background = col; t.style.webkitMaskImage = `url("${src}")`; t.style.maskImage = `url("${src}")`;
    b.appendChild(t);
    later(ev, 420, () => { anim(t, [{ opacity: 0 }, { opacity: .62 }], { duration: 500, fill: 'forwards' }); jelly(b._img); talk(line, b, true); });
    listen(ev, b, 'pointerdown', e => { e.preventDefault(); if (!ready(ev)) return; SND.giggle(); jelly(b._img); finishEv('tap'); });
    ev.end = how => {
      if (how === 'clean') { t.remove(); return; }
      t.getAnimations().forEach(a => a.cancel());
      leaveAndRemove(t, [{ opacity: .62 }, { opacity: 0 }], 500);
      setTimeout(specHide, 700);
    };
  }
  function drawGift(r, paper) {
    const ev = begin('draw', r, { noJoke: true });
    const b = specShow(2600); if (!b) { finishEv('clean'); return; }
    ev.actor = b;
    const used = new Set([...paper.querySelectorAll('.ego-sticker')].map(s => s.dataset.spot));
    const spots = [['86%', '2%'], ['2%', '2%'], ['2%', '40%']];   // 오른쪽 아래는 요술봉, 왼쪽 아래는 다음 친구 자리라 비워 둬요
    const k = spots.findIndex((_, i) => !used.has(String(i)));
    if (k < 0) { finishEv('clean'); return; }
    const s = new Image(); s.className = 'ego-sticker'; s.alt = ''; s.draggable = false; s.dataset.spot = String(k); s.style.pointerEvents = 'auto';   // 그림(img)은 원래 톡을 안 받아서 켜 줘요
    s.src = `chars/${pickOne(['st_heart', 'st_flower', 'st_butterfly', 'st_sun', 'st_rainbow', 'st_crown'])}.webp`;
    s.style.left = spots[k][0]; s.style.top = spots[k][1]; s.style.visibility = 'hidden';
    paper.appendChild(s);
    later(ev, 450, () => {
      s.style.visibility = '';
      anim(s, [{ scale: '0', rotate: '-40deg' }, { scale: '1.25', rotate: '10deg', offset: .7 }, { scale: '1', rotate: '0deg' }], { duration: 520, easing: 'ease-out' });
      safe(() => FriendMotion.act(b._img, 'cheer')); SND.sparkle(); talk(LN.gift, b, true);
    });
    s.addEventListener('pointerdown', e => {   // 스티커를 톡: 반짝! (그림에는 닿지 않아요)
      e.preventDefault(); e.stopPropagation();
      anim(s, [{ scale: '1', rotate: '0deg' }, { scale: '1.3', rotate: '15deg' }, { scale: '1', rotate: '0deg' }], { duration: 420 });
      const c = center(s); safe(() => burst(c.x, c.y, 10, c.w)); SND.sparkle(); talk(LN.twinkle, s);
    });
    later(ev, 2300, () => finishEv('tap'));
    ev.end = how => { if (how !== 'clean') specHide(); };
  }

  // 악단: 같은 악기를 세게(빠르게 여러 번) 치면 옆 친구가 깜짝!
  const muHits = new Map(); let muAt = 0;
  function muTap(i) {
    if (cur || screenNow() !== 'music') return;
    const n = nowMs(), arr = (muHits.get(i) || []).filter(t => n - t < 700);
    arr.push(n); muHits.set(i, arr);
    if (arr.length < 3 || n - muAt < 5000) return;
    muAt = n; muHits.clear();
    let keys = []; try { keys = MU.keys || []; } catch (e) {}
    const j = i === 0 ? 1 : i === keys.length - 1 ? i - 1 : (Math.random() < .5 ? i - 1 : i + 1);
    const k = keys[j]; if (!k || !k.isConnected) return;
    const im = k.querySelector('img') || k, side = j > i ? 1 : -1;
    SND.startle();
    !still() && anim(im, [{ translate: '0 0', rotate: '0deg' }, { translate: '0 -14%', rotate: `${side * 8}deg`, offset: .3 }, { translate: '0 -6%', rotate: `${-side * 4}deg`, offset: .6 }, { translate: '0 0', rotate: '0deg' }], { duration: 700, easing: 'ease-out' });
    const c = center(im); word('!', c.x, c.y - c.h * .55, 7);
    talk(LN.muStartle, im);
  }

  // 기차: 2판째부터 가끔 큰 곰이 길에서 자요 (1~2번 톡으로 깨워요)
  function trEvents(evs) {
    if (screenNow() !== 'train' || !Array.isArray(evs) || !evs.length) return null;
    try { if (!IMG_AR.zz_bear) return null; } catch (e) { return null; }
    const r = allow('train', {}); if (!r) return null;
    r.used = true; lastType = 'train'; told('train');
    const out = evs.slice(); out[out.length - 1] = 'bear';
    return out;
  }
  function trBear(gt, h) {
    const p = h.spot('zz_bear', h.eh * 1.2, 'bear gnd');
    p.insertAdjacentHTML('beforeend', '<span class="trzzz">Z z</span>');
    let n = 0, done = false, autoT = 0;
    const laterTr = (ms, fn) => { try { return trLater(ms, fn); } catch (e) { return setTimeout(fn, ms); } };
    const wake = joke => {
      if (done) return; done = true; clearTimeout(autoT);
      const zz = p.querySelector('.trzzz'); if (zz) zz.remove();
      const im = p.querySelector('img'), awake = (window.CHAR_IMG || {}).bear;
      if (im && awake) im.src = awake;
      SND.boing(); talk(joke ? LN.joke : LN.bearWake, p, true);
      h.walk(p, [{ translate: '0 0', opacity: 1 }, { translate: '0 -16%', opacity: 1, offset: .25 }, { translate: '0 0', opacity: 1, offset: .5 }, { translate: '-30% -110%', scale: .7, opacity: 0 }], 1300);
      h.after(1300);
    };
    const tickle = () => {
      if (!h.ready() || done) return;
      clearTimeout(autoT); h.jiggle(p);
      if (++n === 1) { SND.giggle(); talk(LN.bellyRub, p, true); autoT = laterTr(rnd(CFG.autoMin, CFG.autoMax), () => { if (h.ready()) wake(true); }); return; }
      wake(false);
    };
    gt.arrive = () => {
      talk(LN.bear, p, true);
      // 안내 말이 끝나고 2.5~3초 동안 아무것도 안 하면 곰이 스스로 일어나요
      autoT = laterTr(4200 + rnd(CFG.autoMin, CFG.autoMax), () => { if (h.ready()) wake(true); });
    };
    gt.engine = tickle;
    h.handle(p, tickle);
    gt.hint = () => { h.hint(p); talk(LN.bearHint, p); };
    return true;
  }
  function trTick() {   // 기차가 멈춰 있으면 옆 칸 친구들이 콩 부딪히고 키득
    if (screenNow() !== 'train' || cur) return;
    let gt = null, rds = [];
    try { gt = TR.gates[TR.si]; rds = (TR.cars || []).map(c => c.rd).filter(im => im && im.isConnected && visible(im)); } catch (e) { return; }
    if (!gt || !gt.reached || gt._ego || /^(board|arrive|fork)$/.test(gt.kind)) return;
    if (!gt._egoAt) { gt._egoAt = nowMs() + 1400; return; }
    if (nowMs() < gt._egoAt || rds.length < 2) return;
    gt._ego = true;
    const k = rint(0, rds.length - 2), a = rds[k], b = rds[k + 1];
    if (!still()) {
      anim(a, [{ translate: '0 0', rotate: '0deg' }, { translate: '8% 0', rotate: '7deg', offset: .4 }, { translate: '0 0', rotate: '0deg' }], { duration: 640, easing: 'ease-in-out' });
      anim(b, [{ translate: '0 0', rotate: '0deg' }, { translate: '-8% 0', rotate: '-7deg', offset: .4 }, { translate: '0 0', rotate: '0deg' }], { duration: 640, easing: 'ease-in-out' });
    }
    setTimeout(() => {
      if (!a.isConnected || !b.isConnected) return;
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      safe(() => heartBurst((ra.right + rb.left) / 2, Math.min(ra.top, rb.top) + ra.height * .2)); SND.giggle();
    }, 260);
  }

  // 까꿍: 빈 곳을 열면 가끔 커다란 고래(숲에서는 곰)가 화면 가득 → 배 간질 / 코 톡 하면 다시 숨어요
  function pkMiss(s) {
    if (screenNow() !== 'peek' || cur || !s) return false;
    let land = false;
    try { if (PK.step !== 0 || PK.surAt === PK.step || PK.busy) return false; land = pkInLand(); } catch (e) { return false; }
    const src = land ? (window.CHAR_IMG || {}).bear : 'chars/whale.webp';
    if (!src) return false;
    const r = allow('peek', { at: [1, 2] }); if (!r) return false;
    const ev = begin('peek', r, {});
    const z = Math.min(innerWidth * .92, vmin() * 88);
    const b = actor(null, { w: z, h: z, src, cls: 'ego-giant', label: land ? '곰' : '고래' }); ev.actor = b;
    const x = innerWidth / 2 - z / 2, y = Math.max(innerHeight * .14, innerHeight - z * .78);
    place(b, x, y);
    const sr = s.getBoundingClientRect(), sx = sr.left + sr.width / 2 - (x + z / 2), sy = sr.top + sr.height / 2 - (y + z / 2);
    anim(b, [{ translate: `${sx}px ${sy}px`, scale: '.15', opacity: 0 }, { translate: `${sx * .3}px ${sy * .3}px`, scale: '.7', opacity: 1, offset: .4 },
      { translate: '0 0', scale: '1.04', opacity: 1, offset: .8 }, { translate: '0 0', scale: '1', opacity: 1 }], { duration: 700, easing: 'ease-out' });
    SND.boom(); later(ev, 320, () => talk(LN.giant, b, true));
    let touches = 0;
    listen(ev, b, 'pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      if (!ready(ev)) return;
      const zone = zoneAt(b._img, e.clientX, e.clientY);
      if (zone === 'nose' || ++touches >= 2) { SND.giggle(); talk(LN.giantBye, b, true); finishEv('tap'); return; }
      wiggle(b._img, 5, 700); SND.giggle(); talk(LN.bellyRub, b, true); restartAuto(ev);
    });
    ev.end = how => {
      if (how === 'clean') { b.remove(); return; }
      leaveAndRemove(b, [{ translate: '0 0', scale: '1', opacity: 1 }, { translate: `${sx}px ${sy}px`, scale: '.15', opacity: 0 }], 560);
      setTimeout(() => safe(() => { if (screenNow() === 'peek') pkHintLater(); }), 700);
    };
    return true;
  }

  // 놀이터에서 (x, y)가 친구 그림의 투명한 데이고 그 밑에 놀이 카드가 있으면 그 카드
  function cardThrough(b, x, y) {
    if (screenNow() !== 'home') return null;
    const card = document.elementsFromPoint(x, y).map(e => e.closest('#home .card, #gift')).find(Boolean), im = b._img;
    if (!card || !im.naturalWidth) return null;
    const r = im.getBoundingClientRect(), k = Math.min(r.width / im.naturalWidth, r.height / im.naturalHeight), c = document.createElement('canvas'); c.width = c.height = 1;
    const g = c.getContext('2d'); g.drawImage(im, (r.left + r.width / 2 - x) / k - im.naturalWidth / 2, (r.top + r.height / 2 - y) / k - im.naturalHeight / 2);
    return g.getImageData(0, 0, 1, 1).data[3] < 40 ? card : null;
  }
  // 놀이터·까꿍: 유리창 너머 똑똑똑
  // away: 가리면 안 되는 자리(화면 x). 그 반대쪽 가장자리에서 나와요
  function knockEv(r, ch, away) {
    if (!ch) return false;
    const ev = begin('knock', r, {});
    const z = Math.min(innerWidth * .8, vmin() * 78);
    const b = actor(ch, { w: z, h: z, cls: 'ego-giant' }); ev.actor = b;
    const gl = document.createElement('i'); gl.className = 'ego-glass'; b.appendChild(gl);
    place(b, away == null ? innerWidth / 2 - z / 2 : away > innerWidth / 2 ? -z * .28 : innerWidth - z * .72, Math.max(innerHeight * .14, innerHeight - z * .62));
    anim(b, [{ translate: `0 ${z * .6}px`, scale: '.8' }, { translate: '0 0', scale: '1.05', offset: .75 }, { translate: '0 0', scale: '1' }], { duration: 600, easing: 'ease-out' });
    later(ev, 520, () => {
      SND.knock(); talk(LN.knock, b, true);
      !still() && anim(b, [{ translate: '0 0' }, { translate: '0 -1.2%' }, { translate: '0 0' }, { translate: '0 -1.2%' }, { translate: '0 0' }, { translate: '0 -1.2%' }, { translate: '0 0' }], { duration: 600 });
    });
    later(ev, 1250, () => squint(b._img, 160));
    // 놀이터: 큰 친구 그림의 빈 데로 훤히 보이는 놀이 카드(병원·생일)를 누르면, 장난을 걷고 그 놀이를 열어요
    const through = new Map();   // 손가락마다 누른 카드
    b.addEventListener('pointerdown', e => { through.set(e.pointerId, safe(() => cardThrough(b, e.clientX, e.clientY))); });   // 물러나는 동안에도 카드는 눌려요
    listen(ev, b, 'pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (through.get(e.pointerId) || !ready(ev)) return; SND.startle(); talk(LN.knockTap, b, true); finishEv('tap'); });
    b.addEventListener('click', e => { const id = e.isTrusted ? e.pointerId : upId, c = through.get(id); through.delete(id); if (!c || !c.isConnected || screenNow() !== 'home') return; finishEv('clean'); c.click(); });
    ev.end = how => {
      if (how === 'clean') { b.remove(); return; }
      if (how === 'tap') hop(b._img, -6);
      setTimeout(() => leaveAndRemove(b, [{ translate: '0 0', scale: '1' }, { translate: `0 ${z * .75}px`, scale: '.85' }], 520), how === 'tap' ? 320 : 0);
    };
    return true;
  }
  // 놀이터: 친구가 놀이 그림 위에 올라앉아 "유주야! 나랑 놀자!" → 톡 하면 그 놀이로
  function nagEv(r) {
    const cards = [...document.querySelectorAll('#home .card.v73-mark')].filter(visible);
    if (!cards.length) return false;
    const card = pickOne(cards), cr = card.getBoundingClientRect();
    const ch = favChar() || randChar(); if (!ch) return false;
    const ev = begin('nag', r, {});
    const z = cr.width * .8, b = actor(ch, { w: z, h: z }); ev.actor = b;
    place(b, cr.left + cr.width / 2 - z / 2, Math.max(4, cr.top - z * .72));
    anim(b, [{ translate: `0 ${z * .7}px`, opacity: 0, scale: '.7' }, { translate: `0 ${z * .1}px`, opacity: 1, scale: '.9', offset: .5 },
      { translate: '0 -8%', opacity: 1, scale: '1.05', offset: .75 }, { translate: '0 0', opacity: 1, scale: '1' }], { duration: 700, easing: 'ease-out' });
    later(ev, 620, () => { jelly(b._img); talk(LN.nag, b, true); });
    later(ev, 1600, () => hop(b._img, -10));
    listen(ev, b, 'pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      if (!ready(ev)) return;
      SND.boing(); finishEv('go');
      setTimeout(() => { if (screenNow() === 'home' && card.isConnected) card.click(); }, 240);
    });
    ev.end = how => {
      if (how === 'clean') { b.remove(); return; }
      if (how === 'go') { jelly(b._img); setTimeout(() => b.remove(), 300); return; }
      leaveAndRemove(b, [{ translate: '0 0', opacity: 1 }, { translate: `0 ${z * .7}px`, opacity: 0 }], 420);
    };
    return true;
  }
  // 앱을 열면 제일 좋아하는 친구(아직 없으면 아무 친구)가 먼저 달려 나와요 "유주야! 또 만났네!"
  // v76: 놀이를 마치고 놀이터로 돌아오면 두 번에 한 번 "유주야, 왔구나!"
  let greeted = false, backN = 0, homeShownAt = 0, homeIdleAt = 3500, homeBusyUntil = 0, homePropUsed = false, messShown = false;
  function greet(back) {
    if (screenNow() !== 'home' || overlayOpen() || cur) return false;
    const ch = favChar() || randChar(); if (!ch) return false;
    greeted = true;
    const v = vmin(), z = v * 18, x = innerWidth * .51, y = innerHeight * .55;   // 병원과 생일 사이 빈 모래밭: 놀이 카드를 하나도 가리지 않는 자리
    const b = actor(ch, { w: z, h: z }); place(b, x, y); b.style.pointerEvents = 'none';   // 오가는 동안에는 오른쪽 카드들 앞을 지나가니 누르기를 막지 않아요
    const off = innerWidth - x + z;
    anim(b, [{ translate: `${off}px 0` }, { translate: `${off * .5}px -6%`, offset: .35 }, { translate: `${off * .25}px 0`, offset: .6 }, { translate: '0 -4%', offset: .85 }, { translate: '0 0' }], { duration: 950, easing: 'ease-out' });
    homeBusyUntil = nowMs() + 6500;
    setTimeout(() => { if (!b.isConnected) return; b.style.pointerEvents = ''; jelly(b._img); talk(back ? pickOne([LN.back, LN.back2]) : LN.hello, b, true); live(b, b._img, false); }, 980);
    setTimeout(() => {
      if (!b.isConnected) return;
      living.delete(b); b.style.pointerEvents = 'none';
      leaveAndRemove(b, [{ translate: '0 0' }, { translate: `${off}px 0` }], 800);
    }, 5600);
    return true;
  }
  // 목욕하다 나온 친구: 거품·물감을 묻힌 채 놀이터를 걸어요 → 톡 하면 뽀득!
  function messPal(m) {
    const ch = charById(m.id); if (!ch || screenNow() !== 'home') return;
    messShown = true; homeBusyUntil = Math.max(homeBusyUntil, nowMs() + 13000);   // 그동안 똑똑·놀자는 쉬어요
    const v = vmin(), z = v * 22, x = innerWidth * .06, y = innerHeight - z * 1.02 - v * 2;
    const b = actor(ch, { w: z, h: z, label: ch.name }); place(b, x, y);
    const dots = m.kind === 'paint'
      ? [[20, 30, 14], [60, 22, 11], [42, 55, 16], [70, 62, 12], [28, 72, 10]]
      : [[18, 18, 22], [58, 8, 18], [72, 40, 20], [24, 52, 16], [50, 66, 18]];
    let colors = ['#ec3434', '#f5c400', '#13a8f0', '#48c774']; try { if (Array.isArray(BA74_COLORS)) colors = BA74_COLORS; } catch (e) {}
    dots.forEach(([l, t, s], i) => {
      const d = document.createElement('i');
      d.className = 'ego-prop ' + (m.kind === 'paint' ? 'ego-paint' : 'ego-foam');
      Object.assign(d.style, { left: l + '%', top: t + '%', width: s + '%', height: s + '%' });
      if (m.kind === 'paint') d.style.background = colors[i % colors.length];
      b.appendChild(d);
    });
    if (m.kind === 'foam' && m.paint) [[36, 30, 9], [64, 74, 8]].forEach(([l, t, s], i) => {
      const d = document.createElement('i'); d.className = 'ego-prop ego-paint';
      Object.assign(d.style, { left: l + '%', top: t + '%', width: s + '%', height: s + '%', background: colors[(i + 1) % colors.length] }); b.appendChild(d);
    });
    const off = -(x + z);
    anim(b, [{ translate: `${off}px 0` }, { translate: `${off * .66}px -4%`, offset: .2 }, { translate: `${off * .44}px 0`, offset: .4 }, { translate: `${off * .2}px -4%`, offset: .7 }, { translate: '0 0' }], { duration: 1500, easing: 'linear' });
    setTimeout(() => { if (b.isConnected && !b._clean) talk(m.kind === 'paint' ? LN.paint : LN.foam, b, true); }, 1500);
    setTimeout(() => {   // 안 씻겨 주면 12초 뒤에 그냥 나가요(30분 안에 다시 오면 또 나와요)
      if (b.isConnected && !b._clean) leaveAndRemove(b, [{ translate: '0 0' }, { translate: `${off}px 0` }], 1200);
    }, 12000);
    b.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      if (b._clean) return;
      b._clean = true; setMess(null);
      const ds = [...b.querySelectorAll('.ego-prop')];
      ds.forEach((d, i) => setTimeout(() => { if (!d.isConnected) return; const c = center(d); safe(() => burst(c.x, c.y, 6, c.w * 2)); d.remove(); }, i * 70));
      SND.pop();
      setTimeout(() => { if (!b.isConnected) return; SND.sparkle(); jelly(b._img); talk(LN.clean, b, true); live(b, b._img, false); }, 420);
      setTimeout(() => { if (!b.isConnected) return; living.delete(b); leaveAndRemove(b, [{ translate: '0 0' }, { translate: `${off}px 0` }], 900); }, 4200);
    });
  }
  // 놀이터 배경 소품(기차역·터널)을 처음 만지면: 작은 기차가 칙칙폭폭 지나가요(놀이터에 올 때마다 한 번)
  function homeProp(e) {
    if (screenNow() !== 'home' || homePropUsed || cur || overlayOpen() || (e.target.closest && e.target.closest('button'))) return;   // 잠자는 화면·부모 설정 뒤에서는 안 나와요
    const st = document.querySelector('#home .v73-station'), tn = document.querySelector('#home .v73-tunnel');
    const hit = [st, tn].find(el => el && visible(el) && inRect(el.getBoundingClientRect(), e.clientX, e.clientY));
    if (!hit) return;
    homePropUsed = true;
    const a = center(tn && visible(tn) ? tn : hit), bpt = center(st && visible(st) ? st : hit);
    const w = Math.max(vmin() * 12, Math.min(a.w, bpt.w) * .7), h = w / 1.261;
    const t = document.createElement('div'); t.className = 'ego-actor'; t.style.pointerEvents = 'none';
    Object.assign(t.style, { width: w + 'px', height: h + 'px' });
    const en = new Image(); en.className = 'ego-body'; en.alt = ''; en.src = 'chars/tr_engine.webp'; t.appendChild(en);
    const ch = favChar() || randChar();
    if (ch) {
      const rider = new Image(); rider.className = 'ego-prop'; rider.alt = '';
      try { rider.src = charSrc(ch); } catch (er) {}
      Object.assign(rider.style, { position: 'absolute', left: '8%', top: '-46%', width: '50%', height: '60%', objectFit: 'contain' });
      t.appendChild(rider);
      setTimeout(() => !still() && anim(rider, [{ rotate: '0deg' }, { rotate: '-10deg' }, { rotate: '10deg' }, { rotate: '-8deg' }, { rotate: '0deg' }], { duration: 900, iterations: 2 }), 500);
    }
    document.body.appendChild(t);
    const sx = a.x - w / 2, sy = a.y - h * .2, ex = bpt.x - w / 2, ey = bpt.y - h * .2;
    place(t, sx, sy);
    SND.toot(); talk(LN.choo, hit, true);
    const mv = anim(t, [{ translate: '0 0', opacity: 0 }, { translate: `${(ex - sx) * .15}px ${(ey - sy) * .15}px`, opacity: 1, offset: .12 },
      { translate: `${(ex - sx) * .85}px ${(ey - sy) * .85}px`, opacity: 1, offset: .85 }, { translate: `${ex - sx}px ${ey - sy}px`, opacity: 0 }], { duration: 2600, easing: 'linear' });
    if (mv) mv.onfinish = () => t.remove(); else setTimeout(() => t.remove(), 2600);
  }
  function homeTick() {
    if (screenNow() !== 'home' || cur || overlayOpen()) return;
    const n = nowMs();
    if (n < homeBusyUntil || n - homeShownAt < 2500) return;
    if (n - lastInput() < homeIdleAt) return;
    const r = allow(lastType === 'knock' ? 'nag' : 'knock', { minRound: 1, always: true }); if (!r) return;   // 놀이터에 올 때마다 한 번은 꼭
    const useNag = lastType === 'knock' || (lastType !== 'nag' && Math.random() < .5);
    if (!(useNag ? nagEv(r) : knockEv(r, favChar() || randChar()))) r.used = true;   // 못 하면 이번 방문은 쉬어요
  }
  function peekTick() {
    if (screenNow() !== 'peek' || cur || overlayOpen()) return;
    const n = nowMs();
    // 숨는 모습을 구경한 시간과 술래가 찾아다니는 시간은 '가만히 있은 시간'이 아니에요
    try { if (PK.busy || PK.mode === 'hide' || PK.mode === 'photo') { peekFreeAt = n; return; } if (PK.grab) return; } catch (e) { return; }
    if (n - Math.max(lastInput(), peekFreeAt) < peekIdleAt) return;
    peekIdleAt = rnd(...CFG.peekIdle);
    const r = allow('knock', {}); if (!r) return;
    if (!knockEv(r, randChar(), peekSpotX())) r.used = true;
  }
  // 지금 찾고 있는 친구가 있는 자리(가로)
  function peekSpotX() {
    try {
      const el = PK.mode === 'tap' ? byId('pkArea').children[PK.ans[0]] : PK.mode === 'dig' ? PK.dig.f : null, q = PK.mode === 'night' ? PK.nt.pals.find(p => !p.ok) : null;
      if (q) return q.x; const b = el && el.getBoundingClientRect(); return b ? b.left + b.width / 2 : null;
    } catch (e) { return null; }
  }
  let peekIdleAt = 8500, peekFreeAt = 0;
  let cookN = -1;
  function cookTick() {   // 요리(밥 주기의 냄비): 재료를 넣을 때마다 구석 친구가 짝짝
    if (screenNow() !== 'feed') { cookN = -1; return; }
    let K = null; try { K = FD.stage === 'cook' ? FD.ck : null; } catch (e) {}
    if (!K) { cookN = -1; return; }
    const n = K.n | 0;
    if (cookN >= 0 && n > cookN) specClap();
    cookN = n;
  }

  // ── 화면이 바뀌면 다 정리 (우선순위 1) ──
  let prevScreen = '';
  function clearActors() {
    specDrop();
    document.querySelectorAll('body>.ego-actor,body>.ego-point,body>.ego-blush').forEach(e => e.remove());
    document.querySelectorAll('#paper .ego-sticker').forEach(e => e.remove());
    if (bubbleEl) { bubbleEl.remove(); bubbleEl = null; }
    for (const h of [...living.keys()]) if (h.classList && h.classList.contains('ego-actor')) living.delete(h);
    gests.clear();
  }
  function onScreen(id) {
    const prev = prevScreen; prevScreen = id;
    finishEv('clean');
    clearActors();
    if (prev === 'bath' && id !== 'bath') noteMess();
    if (id === 'bath') setMess(null);
    if (id === 'draw') { drawStroke = 0; drawIdleAt = rnd(...CFG.drawIdle); }
    if (id === 'peek') peekIdleAt = rnd(...CFG.peekIdle);
    if (id === 'home') {
      homeShownAt = nowMs(); homeIdleAt = rnd(...CFG.homeIdle); homePropUsed = false; messShown = false;
      const v = (() => { try { return S.visit; } catch (e) { return 0; } })();
      const back = greeted && !!prev && prev !== 'home' && (backN++ % 2 === 0);   // 놀이에서 돌아올 때 1·3·5번째
      setTimeout(() => {
        if (screenNow() !== 'home' || (() => { try { return S.visit !== v; } catch (e) { return true; } })()) return;
        let wait = 0;
        if (isUnlocked() && (!greeted || back) && greet(greeted)) wait = 2400;
        const m = getMess();
        if (m) setTimeout(() => { if (screenNow() === 'home' && !messShown && !cur) messPal(m); }, wait + 400);
      }, 1500);
    }
  }
  const isUnlocked = () => { try { return !!unlocked; } catch (e) { return true; } };

  function tick() {
    if (document.hidden) return;
    safe(trackPicks);
    safe(v74Friends);
    const n = nowMs();
    for (const [h, L] of living) {
      if (!h.isConnected || !L.img.isConnected) { living.delete(h); continue; }
      if (cur || n < L.next || !visible(L.img)) continue;
      L.next = n + rnd(...CFG.lifeEvery); idleLife(L.img);
    }
    // 처음 열었을 때: 소리가 켜지면(첫 터치) 인사
    if (!greeted && screenNow() === 'home' && isUnlocked() && homeShownAt && n - homeShownAt > 1500 && !cur) {
      const m = greet(false) && getMess(); if (m && !messShown) setTimeout(() => { if (screenNow() === 'home' && !messShown && !cur) messPal(m); }, 2800);
    }
    safe(homeTick); safe(peekTick); safe(drawTick); safe(trTick); safe(cookTick);
  }

  // ── 연결 ──
  function on(kind, ...a) {
    switch (kind) {
      case 'screen': return onScreen(a[0]);
      case 'hoSteth': return hoSteth(a[0]);
      case 'fdOffer': return fdOffer(a[0]);
      case 'baDown': return baDown(a[0]);
      case 'ckDeco': return ckDeco(a[0], a[1]);
      case 'pzLock': return pzLock(a[0]);
      case 'pzIdle': return pzIdle(a[0]);
      case 'muTap': return muTap(a[0]);
      case 'trEvents': return trEvents(a[0]);
      case 'trBear': return trBear(a[0], a[1]);
      case 'pkMiss': return pkMiss(a[0], a[1]);
      case 'mine': return mine(a[0]);
    }
    return undefined;
  }

  document.addEventListener('pointerdown', onDown, true);
  document.addEventListener('pointermove', onMove, { capture: true, passive: true });
  ['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, onUp, true));
  document.addEventListener('pointerdown', e => safe(() => homeProp(e)), true);
  // 단계 막대(.v73-step)를 누르면 장난을 바로 정리해요
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('.v73-step')) { finishEv('clean'); specHide(); } }, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) finishEv('clean'); });
  // 그림: 칠한 순간을 기억해요(멈춘 시간을 재려고)
  const paperEl = byId('paper');
  if (paperEl) paperEl.addEventListener('pointerup', e => {
    if (screenNow() !== 'draw' || (e.target.closest && e.target.closest('.ego-sticker'))) return;
    drawStroke = nowMs(); drawIdleAt = rnd(...CFG.drawIdle);
  });

  prevScreen = screenNow() || 'home';
  if (prevScreen === 'home') { homeShownAt = nowMs(); homeIdleAt = rnd(...CFG.homeIdle); }
  safe(trackPicks);
  setInterval(tick, 500);

  window.EgoEngine = {
    on, voiceLines,
    cfg: CFG,
    state: () => ({ event: cur ? cur.type : null, lastType, fav: (favChar() || {}).id || null, mess: getMess(), rounds: JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(rounds).map(([k, r]) => [k, { n: r.n, dec: r.dec, used: r.used }])))) }),
    finish: () => finishEv('clean')
  };
})();

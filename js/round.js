/* 유주놀이터 v77: 판 감독 (js/round.js)
   판을 시작할 때 카드 4장을 뽑아서 한 판 한 판이 다르게 느껴지게 해요.
     ① 무대: 보통 · 비 · 밤 · 눈 · 바람 · 무지개 (배경 뒤에만 그려서 누르는 걸 막지 않아요)
     ② 손님: 그 판에 안 나온 친구가 구석에서 빼꼼 구경해요 (비눗방울·생일 파티)
     ③ 구성: 그 판의 변주 (비눗방울 큰 방울/숫자/친구 방울, 까꿍 순서, 파티 선물·초·과일 방식)
     ④ 깜짝: 장난(ego.js) · 원래 깜짝(v74) · 새 깜짝 · 없음을 한 덱(20장)에서 한 장. 한 판에 0~1번
   v76 코드는 roundHook('…') 한 줄로만 부르고 try/catch로 감싸서, 이 파일이 없거나 오류가 나도 v76 그대로 돌아요.
   v77은 비눗방울 · 생일 파티(기차→과일→케이크) · 까꿍에만 붙였어요.
   시험: window.__round = {stage:'rain', guest:true, variant:'big', sur:'bbTrain', gift:'crown', candles:3, fruit:'mission'}
         window.__round = false 면 판 감독이 꺼지고 v76 그대로 (window.__sur, window.__ego도 그대로 존중해요)
   움직임은 translate·scale·rotate·opacity만 써요. */
(function () {
  'use strict';

  // ── 조절하는 곳 ──
  const CFG = {
    // 무대 비율. 기존 그림체 무대 그림(chars/rd_*.webp)이 와서 다시 켰어요.
    // 끄려면 normal: 100, 나머지 0. 꺼져 있어도 시험 스위치 window.__round = {stage:'rain'} 으로는 볼 수 있어요.
    // v77 보완: 보통 무대를 40 → 18(12월 30 → 15)로 줄이고 나머지 무대에 고르게 나눴어요
    stageOdds:    { normal: 18, rain: 17, night: 17, snow: 16, wind: 16, rainbow: 16 },
    stageOddsDec: { normal: 15, snow: 28, rain: 13, night: 18, wind: 13, rainbow: 13 },   // 12월
    diffRate: 1,                   // 보통 무대인데 구성이 바뀐 판에 "어? 오늘은 뭔가 달라요!"를 말할 비율(무대를 끌 때는 .4쯤)
    guestRate: .65,                // 손님 판 비율
    guestDelay: [5000, 10000],     // 판 시작 뒤 손님이 나오는 때(ms)
    variantBase: 1 / 3,            // 기본 구성이 나올 비율
    surDeck: { ego: 6, orig: 4, new: 7, none: 3 },   // 깜짝 덱 20장 (85%는 깜짝이 있어요)
    autoMin: 2500, autoMax: 3000,  // 안 누르면 손가락 힌트 뒤 이만큼 있다가 저절로 지나가요(ego.js와 같게)
    hintAt: 2000,                  // 누르는 깜짝의 손가락 힌트
    debounce: 500,                 // 나오자마자 누른 건 세지 않아요(연타 막기)
    newDelay: [4000, 8000],        // 새 깜짝이 판(단계) 시작 뒤 나오는 때(ms)
    newWait: 30000,                // 이때까지 알맞은 때가 안 오면 그 판은 깜짝 없이 지나가요
    giftWait: 8000,                // 생일 케이크 선물을 열 시간 (v76은 6500)
    giftAuto: 4500,                // 선물을 안 누르면 이때 저절로 열려요
    logKey: 'yj_round_log'         // 기기 기록 이름 (localStorage)
  };

  // ── 새 대사 (tools/voice/lines.json tag "round") ──
  const LN = {
    stage: { rain: '오늘은 비가 와요! 톡톡톡', night: '밤이 됐어요! 별이 반짝반짝', wind: '바람이 쌩쌩 불어요!', rainbow: '무지개가 떴어요!', snow: '어? 눈이 와요! 하얀 눈이 펑펑!' },
    different: '어? 오늘은 뭔가 달라요!',
    guestHi: '나도 구경할래!', guestCheer: '와, 잘한다!', guestJoin: '같이 놀자! 나도 왔어!',
    bbBig: '이번엔 큰 방울이에요! 톡 터뜨려요!', bbCount: '방울 세 개만 터뜨려요!', bbFriend: '친구가 들어 있는 방울을 터뜨려요!',
    bbTrain: '방울 기차가 지나가요! 톡톡 터뜨려요!', bbWhale: '우와!',
    giftAsk: '선물 상자에 뭐가 들었을까? 톡 열어 봐요!',
    gift: { balloon: '와, 풍선이에요!', crown: '와, 반짝 왕관이에요!', flower: '와, 예쁜 꽃이에요!' },
    balloon: '풍선이 날아가요! 톡 잡아요!', puff: '후~!',
    sneeze: '여기 숨었지롱!', achoo: '에취!'
  };
  function voiceLines() {
    const out = [];
    const walk = v => { if (typeof v === 'string') out.push(v); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
    walk(LN);
    return out.filter(t => t !== LN.achoo);   // 에취!는 글자로만 보여 줘요(재채기 소리가 따로 나요)
  }

  // ── 작은 도구 ──
  const nowMs = () => Date.now();
  const rnd = (a, b) => a + Math.random() * (b - a);
  const rint = (a, b) => Math.floor(rnd(a, b + 1));
  const one = a => a[Math.floor(Math.random() * a.length)];
  const mix = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const safe = (fn, ...a) => { try { return fn(...a); } catch (e) { console.warn('[round]', e); return undefined; } };
  const byId = id => document.getElementById(id);
  const scr = () => { try { return S.screen; } catch (e) { return ''; } };
  const off = () => window.__round === false;
  const force = k => { const f = window.__round; return f && typeof f === 'object' && f[k] != null ? f[k] : undefined; };
  const talk = (t, ch) => safe(() => say(t, 'step', null, ch ? { who: ch.id } : null));   // ch: 말하는 친구
  const isXmas = () => { try { return !!xmas(); } catch (e) { return false; } };
  const isDec = () => new Date().getMonth() === 11;
  const anim = (el, kf, o) => { try { return el.animate(kf, o); } catch (e) { return null; } };
  const center = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, r }; };
  const srcOf = ch => { try { return charSrc(ch); } catch (e) { return ''; } };
  const sfxSafe = k => safe(() => sfx[k] && sfx[k]());
  const ding = i => safe(() => bell(mtof(PENT[i % PENT.length]), 0, .13, .5));
  const vm = () => Math.min(innerWidth, innerHeight) / 100;

  // ── 기기 기록 (다음에 와도 다르게) ──
  const LOG = (() => {
    let o = null; try { o = JSON.parse(localStorage.getItem(CFG.logKey) || 'null'); } catch (e) {}
    o = o && typeof o === 'object' ? o : {};
    const arr = v => Array.isArray(v) ? v.filter(x => typeof x === 'string').slice(-6) : [];
    return {
      v: 1,
      deckSig: JSON.stringify(CFG.surDeck),
      deck: Array.isArray(o.deck) && o.deckSig === JSON.stringify(CFG.surDeck) ? o.deck.filter(t => t in CFG.surDeck) : [],   // 덱 비율이 바뀌면 새로 섞어요
      recentSur: arr(o.recentSur), recentGuests: arr(o.recentGuests),
      lastStage: typeof o.lastStage === 'string' ? o.lastStage : '',
      hist: o.hist && typeof o.hist === 'object' ? o.hist : {}
    };
  })();
  function save() { try { localStorage.setItem(CFG.logKey, JSON.stringify(LOG)); } catch (e) {} }
  const hist = g => (LOG.hist[g] = LOG.hist[g] && typeof LOG.hist[g] === 'object' ? LOG.hist[g] : {});
  const keep = (list, v, n) => { list.push(v); while (list.length > n) list.shift(); return list; };
  function recordSur(kind) { if (kind) { keep(LOG.recentSur, kind, 3); save(); } }

  // ── 깜짝 덱: 장난 6 · 원래 깜짝 4 · 새 깜짝 7 · 없음 3. 다 쓰면 다시 섞어요 ──
  function drawToken() {
    if (!LOG.deck.length) {
      const d = []; for (const [t, n] of Object.entries(CFG.surDeck)) for (let i = 0; i < n; i++) d.push(t);
      LOG.deck = mix(d);
    }
    const t = LOG.deck.pop(); save(); return t;
  }
  const egoOn = () => window.__ego !== false && !!(window.EgoEngine && window.EgoEngine.on);
  const bearOk = () => { try { return !!IMG_AR.zz_bear; } catch (e) { return false; } };
  const EGO_KINDS = new Set(['trBear', 'ckDeco', 'pkEgo']);
  const egoSeen = new Set();   // 앱을 열고 장난이 한 번이라도 나온 놀이(ego.js firstDone과 같은 뜻)
  const firstPick = new Map(); // 앱을 열고 그 놀이 첫 판에 장난(ego)과 새 깜짝(new) 중 무엇이 나왔는지
  // 놀이마다 쓸 수 있는 깜짝 종류
  function kindsFor(s, r) {
    switch (s) {
      case 'bubble': return { orig: ['bbNose'], new: r && r.world === 'land' ? ['bbTrain'] : ['bbTrain', 'bbWhale'] };
      case 'train': return { ego: egoOn() && bearOk() ? ['trBear'] : [], orig: ['trFlies'], new: ['balloon'] };
      case 'fruit': return { orig: ['ftSquirrel'], new: ['balloon'] };
      case 'cake': return { ego: egoOn() ? ['ckDeco'] : [], orig: ['ckOrig'], new: [isXmas() ? 'balloon' : 'ckPuff'] };
      case 'peek': return { ego: egoOn() ? ['pkEgo'] : [], orig: ['pkGuest'], new: ['pkSneeze'] };
    }
    return {};
  }
  function chooseSur(s, r) {
    const K = kindsFor(s, r), f = force('sur');
    if (f !== undefined) {   // 시험: 'ego'·'orig'·'new'·'none' 또는 종류 이름
      if (f === 'none' || f === false) return null;
      if (Array.isArray(K[f])) return K[f][0] || null;
      for (const t of ['ego', 'orig', 'new']) if ((K[t] || []).includes(f)) return f;
      return null;
    }
    if (s === 'peek' && isXmas()) return 'pkGuest';   // 12월 까꿍은 v74처럼 산타가 늘 숨어 있어요
    // 앱을 열고 그 놀이 첫 판: 장난과 새 깜짝을 반반. 첫 판이 새 깜짝이었으면 장난이 나올 때까지 다음 판은 장난(번갈아)
    if ((K.ego || []).length && !egoSeen.has(s)) {
      const was = firstPick.get(s);
      const pick = was === undefined ? (Math.random() < .5 || !(K.new || []).length ? 'ego' : 'new') : 'ego';
      if (was === undefined) firstPick.set(s, pick);
      if (pick === 'ego') return K.ego[0];
      const fresh = mix(K.new).filter(k => !LOG.recentSur.includes(k));
      return fresh[0] || K.new[0];
    }
    let token = drawToken();
    if (token === 'none') {   // 보통 무대에 손님도 없는 판이면 '없음' 대신 깜짝을 꼭 하나 넣어요(맹탕 판 0%)
      if (!(r && r.needSur)) return null;
      token = one(['new', 'orig', 'ego'].filter(t => (K[t] || []).length)) || 'new';
    }
    const order = [token, ...['new', 'orig', 'ego'].filter(t => t !== token)];   // 그 놀이에 없는 종류면 새 깜짝으로 채워요
    let first = null;
    for (const t of order) for (const k of mix(K[t] || [])) { if (!first) first = k; if (!LOG.recentSur.includes(k)) return k; }
    return first;   // 다 최근에 나왔으면 원래 뽑힌 것
  }

  // ── 무대 ──
  const STAGES = ['normal', 'rain', 'night', 'snow', 'wind', 'rainbow'];
  function chooseStage(game) {
    const f = force('stage'); if (f !== undefined) return STAGES.includes(f) ? f : 'normal';
    const odds = isDec() ? CFG.stageOddsDec : CFG.stageOdds;
    const field = game === 'party' && !!safe(() => winter()), no = k => field && (k === 'rain' || k === 'wind');   // 겨울 파티는 눈밭이라 비와 단풍 바람은 안 뽑아요 (넷만 남으니 바로 앞 무대만 빼요)
    const ex = new Set((hist(game).stages || []).slice(field ? -1 : -2)); if (LOG.lastStage) ex.add(LOG.lastStage); ex.delete('normal');
    // 최근 무대를 빼도 보통 무대 몫은 처음 정한 비율(약 15~18%) 그대로: 남은 무대 무게에 맞춰 보통 무게를 다시 정해요
    const tot = Object.values(odds).reduce((a, w) => a + Math.max(0, w), 0) || 1, pN = Math.max(0, odds.normal || 0) / tot;
    const pool = Object.entries(odds).filter(([k, w]) => w > 0 && k !== 'normal' && !ex.has(k) && !no(k));
    if (!pool.length) return 'normal';
    if (pN > 0) pool.push(['normal', pN >= 1 ? 1 : pN * pool.reduce((a, [, w]) => a + w, 0) / (1 - pN)]);
    let x = Math.random() * pool.reduce((a, [, w]) => a + w, 0);
    for (const [k, w] of pool) if ((x -= w) < 0) return k;
    return pool[pool.length - 1][0];
  }
  function chooseVariant(game, all, linked) {
    const f = force('variant'); if (f !== undefined && all.includes(f)) return f;
    if (R && R.stage === 'normal') all = all.filter(v => v !== 'base');   // 보통 무대 판은 구성이라도 꼭 달라요
    const last = hist(game).variant;
    if (linked && linked !== last) return linked;   // 무대와 이어진 구성(밤 → 손전등 먼저, 바람 → 낙엽 파기 먼저)
    const cand = all.filter(v => v !== last);
    if (cand.includes('base') && Math.random() < CFG.variantBase) return 'base';
    const other = cand.filter(v => v !== 'base');
    return other.length ? one(other) : (cand[0] || all[0] || 'base');
  }
  // 무대 그림: chars/rd_*.webp (v78 그림 — 구름·초승달과 별·눈송이·바람 줄기·무지개, 얼굴 없음)
  // 새 구름 그림엔 빗방울이 없어서, 비 무대에선 구름을 조금 어둡게 하고 그 밑에 물방울 그림(fx_drop)을 똑똑 떨어뜨려요
  const rr = (a, b, d = 1) => (a + Math.random() * (b - a)).toFixed(d);
  function stageHTML(st) {
    const h = [];
    if (st === 'rain') {
      h.push('<i class="rd-tint"></i>');
      const drip = '<img src="chars/fx_drop.webp" alt="">'.repeat(3);
      h.push(`<span class="rd-drips rd-c1">${drip}</span><span class="rd-drips rd-c2">${drip}</span>`);
      h.push('<img class="rd-cloud rd-c1" src="chars/rd_rain.webp" alt=""><img class="rd-cloud rd-c2" src="chars/rd_rain.webp" alt="">');
      for (let i = 0; i < 38; i++) h.push(`<i class="rd-drop" style="left:${(Math.random() * 108).toFixed(1)}%;height:${(4 + Math.random() * 4).toFixed(1)}vmin;opacity:${(.45 + Math.random() * .45).toFixed(2)};animation-duration:${(.7 + Math.random() * .5).toFixed(2)}s;animation-delay:-${(Math.random() * 1.2).toFixed(2)}s"></i>`);
    } else if (st === 'night') {
      h.push('<i class="rd-sunhide"></i><i class="rd-tint"></i><img class="rd-moon" src="chars/rd_night.webp" alt="">');
      for (let i = 0; i < 26; i++) { const z = (.5 + Math.random() * .8).toFixed(2); h.push(`<i class="rd-star" style="left:${(Math.random() * 96).toFixed(1)}%;top:${(Math.random() * 52).toFixed(1)}%;width:${z}vmin;height:${z}vmin;animation-delay:-${(Math.random() * 2.4).toFixed(2)}s"></i>`); }
    } else if (st === 'snow') {
      h.push('<i class="rd-tint"></i>');
      h.push(safe(() => xsnHTML(16)) || '');                     // 멀리 작은 눈(동그라미)
      for (let i = 0; i < 16; i++) {                               // 가까이 큰 눈송이 그림
        const z = rr(3, 7.5);
        h.push(`<img class="rd-flake" src="chars/rd_snow.webp" alt="" style="left:${rr(-2, 98)}%;width:${z}vmin;height:${z}vmin;opacity:${rr(.75, 1, 2)};animation-duration:${rr(8, 14)}s;animation-delay:-${rr(0, 14)}s">`);
      }
    } else if (st === 'wind') {
      h.push('<img class="rd-blow" src="chars/rd_wind.webp" alt="">');
      const lv = ['pk_leaf1', 'pk_leaf2', 'pk_leaf3', 'fx_leaf'];
      for (let i = 0; i < 10; i++) h.push(`<img class="rd-leaf" src="chars/${lv[i % lv.length]}.webp" alt="" style="top:${(6 + Math.random() * 78).toFixed(1)}%;animation-duration:${(5 + Math.random() * 4).toFixed(1)}s;animation-delay:-${(Math.random() * 9).toFixed(1)}s">`);
      for (let i = 0; i < 5; i++) h.push(`<i class="rd-gust" style="top:${(10 + Math.random() * 70).toFixed(1)}%;animation-duration:${(2.2 + Math.random() * 1.6).toFixed(1)}s;animation-delay:-${(Math.random() * 3).toFixed(1)}s"></i>`);
    } else if (st === 'rainbow') {
      h.push('<img class="rd-bow" src="chars/rd_rainbow.webp" alt="">');
    }
    return h.join('');
  }
  function stageEl() {
    let el = byId('rdStage');
    if (!el) {
      el = document.createElement('div'); el.id = 'rdStage'; el.setAttribute('aria-hidden', 'true');
      const first = document.querySelector('body > .screen');   // 배경(#scene·#bubbles) 위, 놀이 화면 아래
      if (first) first.before(el); else document.body.prepend(el);
    }
    return el;
  }
  let stageOffT = 0;
  function applyStage() {
    const st = R && R.screens.includes(scr()) ? R.stage : 'normal';
    const b = document.body.classList;
    b.toggle('rd-wind', st === 'wind'); b.toggle('rd-night', st === 'night');
    b.toggle('rd-rain', st === 'rain'); b.toggle('rd-rainbow', st === 'rainbow'); b.toggle('rd-snow', st === 'snow');
    const el = byId('rdStage');
    if (st === 'normal') {
      if (el && el.classList.contains('on')) {
        el.classList.remove('on'); clearTimeout(stageOffT);
        stageOffT = setTimeout(() => { if (!el.classList.contains('on')) { el.innerHTML = ''; el.dataset.st = ''; } }, 1300);
      }
      return;
    }
    const e = stageEl(); clearTimeout(stageOffT);
    if (e.dataset.st !== st) { e.dataset.st = st; e.className = 'rd-' + st; e.innerHTML = stageHTML(st); void e.offsetWidth; }
    e.classList.add('on');
  }

  // ── 지금 판 ──
  let R = null, roundN = 0;
  function laterR(ms, fn) { const r = R; if (!r) return 0; const t = setTimeout(() => { if (R === r) safe(fn); }, ms); r.timers.push(t); return t; }
  function endRound() {
    const r = R; if (!r) return;
    R = null;
    r.timers.forEach(clearTimeout); r.timers = [];
    guestRemove(r);
    r.els.forEach(e => e.remove()); r.els = [];
    applyStage();
  }
  function beginRound(game, o) {
    endRound();
    const r = R = Object.assign({ game, id: ++roundN, t0: nowMs(), screens: game === 'party' ? ['train', 'fruit', 'cake'] : [game], timers: [], els: [], subs: {}, u: null, variant: 'base' }, o || {});
    r.stage = chooseStage(game);
    const h = hist(game); h.stages = keep(Array.isArray(h.stages) ? h.stages : [], r.stage, 4);
    LOG.lastStage = r.stage; save();
    applyStage();
    return r;
  }
  function unit(s) {
    if (!R || !R.screens.includes(s)) return null;
    return R.game === 'party' ? (R.subs[s] || null) : R.u;
  }
  function newUnit(s, r) {
    const u = { s, kind: null, fired: false, t0: nowMs() }; u.kind = chooseSur(s, r);
    if (u.kind && r) r.needSur = false;   // 파티는 첫 놀이에서 깜짝이 정해지면 뒤 놀이는 덱 그대로
    return u;
  }
  // 깜짝을 실제로 내요. fn이 false면 이번엔 못 한 거라 다음 기회를 기다려요
  function fire(u, fn) {
    if (!u || u.fired || !R) return false;
    const ok = safe(fn);
    if (ok === false || ok === undefined) return false;
    u.fired = true; recordSur(u.kind); return true;
  }
  function openingLine(r, withDiff) {
    if (r.stage !== 'normal') talk(LN.stage[r.stage]);
    else if (withDiff && r.variant !== 'base' && Math.random() < CFG.diffRate) talk(LN.different);
  }

  // ── 손님 (구경 친구) ──
  function guestPlan(r) {
    const f = force('guest');
    r.guestOn = f !== undefined ? !!f : Math.random() < CFG.guestRate;
    if (r.guestOn) laterR(rint(CFG.guestDelay[0], CFG.guestDelay[1]), guestShow);
    r.needSur = r.stage === 'normal' && !r.guestOn;   // 보통 무대 + 손님 없음 → 깜짝은 꼭
    return r.guestOn;
  }
  function screenEl() { return byId(scr()); }
  function shownSrcs() {
    const s = screenEl(), set = new Set(); if (!s) return set;
    s.querySelectorAll('img').forEach(i => set.add(i.src));
    document.querySelectorAll('body > .ego-actor img, body > .runner').forEach(i => i.src && set.add(i.src));
    return set;
  }
  function guestPick(r) {
    let pool = [];
    try {
      if (r.game === 'bubble') pool = (r.world === 'land' ? CHARS : (LAND.length ? LAND : CHARS)).filter(c => c !== BB.giant);   // 다른 동네 친구가 놀러 와요
      else { const pals = (S.party && S.party.pals) || []; pool = ALLCH.filter(c => !pals.includes(c)); }
    } catch (e) { return null; }
    const shown = shownSrcs();
    pool = pool.filter(c => c && c.id && !LOG.recentGuests.includes(c.id) && !shown.has(srcOf(c)));
    return pool.length ? one(pool) : null;
  }
  // 덜 붐비는 구석을 골라요 (아래 두 구석, 왼쪽·오른쪽 가운데)
  function busyScore(x, y, z) {
    const s = screenEl(), area = s && s.querySelector('.area'); if (!area) return 0;
    const seen = new Set(); let n = 0;
    for (const [fx, fy] of [[.5, .5], [.2, .25], [.8, .25], [.2, .85], [.8, .85]]) {
      const px = x + z * fx, py = y + z * fy;
      if (px < 0 || py < 0 || px >= innerWidth || py >= innerHeight) { n += 3; continue; }
      for (const e of document.elementsFromPoint(px, py)) { if (e === area || seen.has(e) || !area.contains(e)) continue; seen.add(e); n++; }
    }
    return n;
  }
  function guestSpot(z) {
    const W = innerWidth, H = innerHeight, m = Math.max(6, vm() * 1.5);
    const c = [
      { k: 'bl', x: m, y: H - z - m, dx: 0, dy: z * .75 },
      { k: 'br', x: W - z - m, y: H - z - m, dx: 0, dy: z * .75 },
      { k: 'ml', x: m * .5, y: H * .48 - z / 2, dx: -z * .8, dy: 0 },
      { k: 'mr', x: W - z - m * .5, y: H * .48 - z / 2, dx: z * .8, dy: 0 }
    ];
    if (scr() === 'bubble') c.slice(2).forEach(p => { p.y = H - Math.max(W, H * 1.2) * .172 - vm() * 13 - z * .86; });   // 비눗방울 마당: 울타리 위에 앉아요
    const far = { fruit: { br: 9 }, cake: { br: 9, mr: 9, bl: 4 } }[scr()] || {};   // 파티: 곧 장식 쟁반(오른쪽)이나 친구가 설 자리는 비켜 앉아요 (쟁반 칸을 가리면 초를 못 잡아요)
    c.forEach(p => { p.score = busyScore(p.x, p.y, z) + (far[p.k] || 0) + Math.random() * .5; });
    c.sort((a, b) => a.score - b.score);
    return c[0];
  }
  // 파티: 과일을 다 딸 때까지, 노래하는 동안, 풍선이 떠 있는 동안에는 손님이 기다려요. 말하는 중이면 조금(여섯 번까지) 더 기다려요 (부탁하는 말을 가리지 않게)
  function partyWait(r) {
    try {
      if ((scr() === 'fruit' && FT.stage === 'pick') || (scr() === 'cake' && CK.stage === 'song') || document.querySelector('.rd-balloon')) return true;
      return (SAY.busy || !!SAY.q) && (r.guestTry = (r.guestTry || 0) + 1) <= 6;
    } catch (e) { return false; }
  }
  function guestShow() {
    const r = R; if (!r || r.guestEl || r.ending || !r.screens.includes(scr())) return;
    if (r.game === 'party' && partyWait(r)) { laterR(1000, guestShow); return; }
    const ch = guestPick(r); if (!ch) return;
    keep(LOG.recentGuests, ch.id, 3); save();
    const z = Math.round(Math.min(innerWidth, innerHeight) * .17);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'rd-guest';
    b.setAttribute('aria-label', shown(ch.name || '친구') + ' 손님');
    const im = new Image(); im.alt = ''; im.draggable = false; im.src = srcOf(ch); b.appendChild(im);
    b.style.width = b.style.height = z + 'px';
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); guestTap(); });
    document.body.appendChild(b);
    safe(() => FriendMotion.mount(im, ch));
    Object.assign(r, { guestEl: b, guestCh: ch, guestAt: nowMs(), guestCheered: false });
    guestPlace(true);
    talk(LN.guestHi, ch); sfxSafe('giggle');
  }
  function guestPlace(enter) {
    const r = R, b = r && r.guestEl; if (!b) return;
    const z = b.offsetWidth || 80, p = guestSpot(z);
    r.guestSpot = p; b.style.left = p.x + 'px'; b.style.top = p.y + 'px';
    if (enter) {
      anim(b, [{ translate: `${p.dx}px ${p.dy}px`, opacity: 0 }, { translate: '0 0', opacity: 1 }], { duration: 650, easing: 'cubic-bezier(.2,1.4,.4,1)' });
      laterR(700, () => anim(b, [{ rotate: '0deg' }, { rotate: p.k === 'mr' || p.k === 'br' ? '-10deg' : '10deg', offset: .4 }, { rotate: '0deg' }], { duration: 900, easing: 'ease-in-out' }));   // 고개 갸웃(빼꼼)
    }
  }
  function guestTap() {
    const r = R, b = r && r.guestEl; if (!b || nowMs() - r.guestAt < CFG.debounce || nowMs() - (r.guestTapAt || 0) < CFG.debounce) return;
    r.guestTapAt = nowMs();
    anim(b, [{ rotate: '0deg' }, { rotate: '-12deg' }, { rotate: '11deg' }, { rotate: '-8deg' }, { rotate: '6deg' }, { rotate: '0deg' }], { duration: 760, easing: 'ease-in-out' });   // 손 흔들기
    const c = center(b); safe(() => heartBurst(c.x, c.r.top + c.h * .2)); sfxSafe('giggle');
  }
  function guestHop(n) {
    const b = R && R.guestEl; if (!b) return;
    const k = []; for (let i = 0; i < n; i++) k.push({ translate: '0 0', offset: i / n }, { translate: '0 -22%', offset: (i + .45) / n });
    k.push({ translate: '0 0', offset: 1 });
    anim(b, k, { duration: 520 * n, easing: 'ease-in-out' });
  }
  function guestCheer() {
    const r = R; if (!r || !r.guestEl || r.ending) return;
    guestHop(2);
    if (!r.guestCheered) { r.guestCheered = true; laterR(500, () => talk(LN.guestCheer, r.guestCh)); }
  }
  // 끝 장면: 손님이 안쪽으로 조금 들어와서 같이 춤춰요
  function guestJoin() {
    const r = R, b = r && r.guestEl; if (!b) return;
    const p = r.guestSpot || { k: 'bl' }, z = b.offsetWidth || 80;
    const tx = p.k === 'bl' ? z * .6 : p.k === 'br' ? -z * .6 : p.k === 'ml' ? z * .5 : -z * .5;
    const a = anim(b, [{ translate: '0 0' }, { translate: `${tx * .5}px ${-z * .25}px`, offset: .5 }, { translate: `${tx}px 0` }], { duration: 700, easing: 'ease-in-out', fill: 'forwards' });
    laterR(750, () => {
      anim(b, [{ rotate: '0deg', scale: '1' }, { rotate: '-10deg', scale: '1.06', offset: .25 }, { rotate: '0deg', scale: '1', offset: .5 }, { rotate: '10deg', scale: '1.06', offset: .75 }, { rotate: '0deg', scale: '1' }], { duration: 900, iterations: 2, easing: 'ease-in-out' });
      talk(LN.guestJoin, r.guestCh);
    });
    return a;
  }
  function guestRemove(r) {
    const b = r && r.guestEl; if (!b) return;
    r.guestEl = null;
    const a = anim(b, [{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' });
    if (a) a.onfinish = () => b.remove(); else b.remove();
  }
  // 파티에서 다음 놀이로 넘어가면 손님도 새 화면의 빈 구석으로 옮겨 가요
  function guestMove() {
    const r = R, b = r && r.guestEl; if (!b) return;
    b.style.opacity = '0';
    laterR(1600, () => {
      if (!r.guestEl) return;
      if (shownSrcs().has(srcOf(r.guestCh))) { guestRemove(r); return; }   // 새 화면에 같은 친구가 있으면 조용히 빠져요
      b.style.opacity = ''; guestPlace(true);
    });
  }

  // ── 누르는 깜짝 공통: 나와서 2초에 힌트, 그 뒤 2.5~3초 있다가 저절로 지나가요 ──
  const stayMs = () => CFG.hintAt + rnd(CFG.autoMin, CFG.autoMax);
  function surBtn(cls, label, html) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'rd-sur ' + cls;
    if (label) b.setAttribute('aria-label', label);
    if (html) b.innerHTML = html;
    document.body.appendChild(b); if (R) R.els.push(b);
    b._t0 = nowMs();
    return b;
  }
  const tapOk = b => nowMs() - b._t0 >= CFG.debounce;
  function handHint(b) { if (!b.isConnected) return; const c = center(b); safe(() => ghostHand(c.x + c.w * 1.2, c.y + c.h * .9, c.x, c.y, null)); }

  // 풍선이 날아가요! 톡 잡아요 (기차·과일, 12월 트리)
  function balloon() {
    const W = innerWidth, H = innerHeight, w = Math.min(W, H) * .16, h = w / .477;
    const b = surBtn('rd-balloon', '풍선', '<img src="chars/acc_balloon.webp" alt="" draggable="false">');
    const x = W * rnd(.18, .7);
    Object.assign(b.style, { left: x + 'px', top: H + 'px', width: w + 'px', height: h + 'px' });
    const enter = 1300, stay = stayMs(), leave = 1600, life = enter + stay + leave, hy = H * .24 + h;
    const fly = anim(b, [
      { translate: '0 0', rotate: '-5deg' },
      { translate: `0 ${-hy}px`, rotate: '4deg', offset: enter / life },
      { translate: `${W * .02}px ${-hy - H * .03}px`, rotate: '-4deg', offset: (enter + stay * .5) / life },
      { translate: `${-W * .01}px ${-hy - H * .05}px`, rotate: '4deg', offset: (enter + stay) / life },
      { translate: `${W * .04}px ${-(H + h * 1.2)}px`, rotate: '-6deg' }
    ], { duration: life, easing: 'linear', fill: 'forwards' });
    if (fly) fly.onfinish = () => b.remove();
    let caught = false;
    b.addEventListener('pointerdown', e => {
      e.preventDefault(); if (caught || !tapOk(b)) return; caught = true;
      if (fly) { try { fly.commitStyles(); } catch (er) {} fly.cancel(); }
      const c = center(b); safe(() => heartBurst(c.x, c.r.top + c.h * .3)); safe(() => burst(c.x, c.r.top + c.h * .3, 16, c.w * 1.2, true));
      sfxSafe('peek'); ding(4); safe(() => sparkle());
      const a = anim(b, [{ scale: '1', opacity: 1 }, { scale: '1.18', opacity: 1, offset: .3 }, { scale: '1', opacity: 1, offset: .6 }, { scale: '.9', opacity: 0 }], { duration: 1500, easing: 'ease-out', fill: 'forwards' });
      if (a) a.onfinish = () => b.remove(); else b.remove();
    });
    setTimeout(() => { if (!caught && b.isConnected) { anim(b, [{ scale: '1' }, { scale: '1.12' }, { scale: '1' }], { duration: 600, iterations: 2 }); handHint(b); } }, enter + CFG.hintAt);
    talk(LN.balloon); sfxSafe('whoosh');
    return true;
  }
  // 방울 하나 (깜짝 방울: 세지 않고 딩동)
  let dn = 0;
  function popBubble(b) {
    if (b._popped || !tapOk(b)) return; b._popped = true;
    const c = center(b); b.remove();
    safe(() => burst(c.x, c.y, 10, c.w * .8)); sfxSafe('pop'); ding(dn++);
  }
  function bubbleEl(s) {
    const b = surBtn('rd-bub', '방울', `<div class="bbw" style="animation-delay:-${(Math.random() * 3).toFixed(2)}s"></div>`);
    b.style.width = b.style.height = s + 'px';
    b.addEventListener('pointerdown', e => { e.preventDefault(); popBubble(b); });
    return b;
  }
  // 방울 기차가 지나가요 (비눗방울)
  function bbTrain() {
    const A = byId('bbArea'); if (!A) return false;
    const a = A.getBoundingClientRect(), s = Math.min(a.width, a.height) * .12, n = 6, gap = s * 1.25;
    const y0 = a.top + a.height * rnd(.3, .46), life = 1600 + stayMs() + 1200, dist = a.width + n * gap + s * 2;
    for (let i = 0; i < n; i++) {
      const sz = i === 0 ? s * 1.25 : s, b = bubbleEl(sz);
      Object.assign(b.style, { left: (a.left - sz * 1.4 - i * gap) + 'px', top: (y0 - sz / 2) + 'px' });
      const k = []; for (let j = 0; j <= 8; j++) k.push({ translate: `${dist * j / 8}px ${Math.sin(j / 8 * Math.PI * 3 + i * .7) * s * .45}px` });
      const m = anim(b, k, { duration: life, easing: 'linear', fill: 'forwards' });
      if (m) m.onfinish = () => b.remove();
      if (i === 0) setTimeout(() => { if (b.isConnected && !b._popped) b.classList.add('rd-glow'); }, CFG.hintAt + 900);
    }
    talk(LN.bbTrain); safe(() => tone({ f: 660, f2: 990, d: .14, v: .08 }));
    return true;
  }
  // 고래가 방울을 뿜어요 (바다 비눗방울)
  function bbWhale() {
    const A = byId('bbArea'); if (!A) return false;
    const a = A.getBoundingClientRect(), z = Math.min(a.width, a.height) * .32;
    const wl = surBtn('rd-whale', '', '<img src="chars/whale.webp" alt="" draggable="false"><img src="world/art/tub_f.webp" alt="" draggable="false" style="position:absolute;left:-14%;top:68%;width:128%;height:auto">');   // 마당에서는 욕조에 앉아서 뿜어요
    const left = a.right - z * 1.02, top = a.bottom - z * 1.24;
    Object.assign(wl.style, { left: left + 'px', top: top + 'px', width: z + 'px', height: z + 'px' });
    safe(() => bbKids());   // 앉아 있던 친구는 옆으로 비켜 앉아요
    anim(wl, [{ translate: `0 ${z * .7}px` }, { translate: '0 0' }], { duration: 700, easing: 'cubic-bezier(.2,1.3,.4,1)' });
    const bx = left + z * .42, by = top + z * .12, s = z * .26; let bye = nowMs() + 750 + CFG.hintAt + 1800, gone = false;
    const puff = n => {
      if (!wl.isConnected) return;
      safe(() => noise({ f: 900, f2: 300, d: .45, v: .14, q: .5 })); anim(wl, [{ scale: '1' }, { scale: '1.06 .94' }, { scale: '1' }], { duration: 420 });
      n = Math.min(n, 9 - document.querySelectorAll('body>.rd-bub').length);   // 한꺼번에 아홉 개까지 (처음에 저절로 뿜는 것도)
      for (let i = 0; i < n; i++) {
        const sz = s * rnd(.7, 1.15), b = bubbleEl(sz); b.classList.add('rd-rbw');   // 무지개 테두리: 배경에 떠다니는 장식 방울과 구별돼요
        Object.assign(b.style, { left: (bx - sz / 2) + 'px', top: (by - sz / 2) + 'px' });
        const dx = (Math.random() - .6) * a.width * .5, up = a.height * rnd(.55, .8);
        const m = anim(b, [{ translate: '0 0', scale: '.3' }, { translate: `${dx * .3}px ${-up * .25}px`, scale: '1', offset: .15 }, { translate: `${dx}px ${-up}px`, scale: '1' }],
          { duration: stayMs() + 1600 + i * 150, delay: i * 140, easing: 'ease-out', fill: 'both' });
        if (m) m.onfinish = () => b.remove();
      }
    };
    setTimeout(() => puff(6), 750);
    // 고래를 톡 하면 방울을 더 뿜어요. 톡 하는 동안은 조금 더 있다 가요
    wl.addEventListener('pointerdown', e => {
      e.preventDefault(); if (gone || !tapOk(wl)) return;
      sfxSafe('giggle'); puff(3); bye = Math.min(wl._t0 + 9000, Math.max(bye, nowMs() + 2200));
    });
    const leave = () => {
      if (!wl.isConnected) return; const left = bye - nowMs(); if (left > 30) { setTimeout(leave, left); return; }
      gone = true; const m = anim(wl, [{ translate: '0 0', opacity: 1 }, { translate: `0 ${z * .8}px`, opacity: 0 }], { duration: 800, easing: 'ease-in', fill: 'forwards' }); if (m) m.onfinish = () => wl.remove(); else wl.remove();
    };
    leave();
    talk(LN.bbWhale);
    return true;
  }
  // 큰 방울 판: 큰 방울이 터지면 작은 방울이 와르르 (작은 방울은 세지 않아요)
  function bigMinis(x, y) {
    const A = byId('bbArea'); if (!A) return;
    const Ar = A.getBoundingClientRect();
    for (let i = 0; i < 5; i++) {
      const s = Math.min(Ar.width, Ar.height) * (.07 + Math.random() * .05), b = document.createElement('div');
      b.className = 'bb mini rd-mini';
      b.style.cssText = `left:${x - Ar.left - s / 2}px;top:${y - Ar.top - s / 2}px;width:${s}px;height:${s}px;--dur:${3.5 + Math.random() * 2}s;--dx:${(Math.random() - .5) * 40}vw`;
      b.innerHTML = '<div class="bbw"></div>'; b._t0 = 0;
      b.addEventListener('pointerdown', e => { e.preventDefault(); if (b._popped) return; b._popped = true; const c = center(b); b.remove(); safe(() => burst(c.x, c.y, 8, c.w)); sfxSafe('pop'); ding(dn++); });
      b.addEventListener('animationend', e => { if (e.target === b) b.remove(); });
      A.appendChild(b);
    }
  }
  // 작은 친구가 촛불을 후~ (생일 케이크)
  function ckPuff(g) {
    if (CK.gen !== g || CK.stage !== 'blow' || scr() !== 'cake') return false;
    const lit = CK.cands.filter(k => !k.out); if (lit.length < 2) return false;
    const ck = byId('ckCake'); if (!ck) return false;
    const cr = ck.getBoundingClientRect(), shown = shownSrcs();
    let pool = []; try { pool = ALLCH.filter(c => !shown.has(srcOf(c))); } catch (e) {}
    const small = pool.filter(c => ['chick', 'squirrel', 'rabbit', 'puppy', 'cat'].includes(c.id));
    const ch = one(small.length ? small : pool); if (!ch) return false;
    const z = Math.max(cr.width * .3, vm() * 13), right = cr.left - z * .85 < 0;
    const x = right ? cr.right - z * .1 : cr.left - z * .9, y = Math.max(vm() * 12, cr.top - z * .35);
    const b = surBtn('rd-puffer', shown(ch.name || '친구')); const im = new Image(); im.alt = ''; im.draggable = false; im.src = srcOf(ch); b.appendChild(im);
    Object.assign(b.style, { left: x + 'px', top: y + 'px', width: z + 'px', height: z + 'px' });
    safe(() => FriendMotion.mount(im, ch));
    anim(b, [{ translate: `${right ? z : -z}px ${z * .3}px`, opacity: 0 }, { translate: `${right ? z * .4 : -z * .4}px ${-z * .2}px`, opacity: 1, offset: .5 }, { translate: '0 0', opacity: 1 }], { duration: 600, easing: 'ease-out' });
    b.addEventListener('pointerdown', e => { e.preventDefault(); if (!tapOk(b)) return; const c = center(b); safe(() => heartBurst(c.x, c.r.top)); sfxSafe('giggle'); anim(b, [{ translate: '0 0' }, { translate: '0 -18%' }, { translate: '0 0' }], { duration: 420 }); });
    const c = lit[Math.floor(lit.length / 2)];
    setTimeout(() => {   // 후~ 하고 바람
      if (CK.gen !== g || !b.isConnected) return;
      anim(b, [{ scale: '1' }, { scale: '1.08 .94' }, { scale: '1' }], { duration: 500 });
      const f = center(c.el), from = { x: right ? x + z * .1 : x + z * .9, y: y + z * .45 };
      for (let i = 0; i < 5; i++) {
        const p = document.createElement('i'); p.className = 'rd-puff'; document.body.appendChild(p); if (R) R.els.push(p);
        Object.assign(p.style, { left: from.x + 'px', top: from.y + 'px' });
        const m = anim(p, [{ translate: '0 0', scale: '.5', opacity: .9 }, { translate: `${f.x - from.x}px ${f.y - f.h * .4 - from.y}px`, scale: '1.4', opacity: 0 }], { duration: 650, delay: i * 70, easing: 'ease-out', fill: 'both' });
        if (m) m.onfinish = () => p.remove();
      }
      safe(() => noise({ f: 1400, f2: 600, d: .4, v: .12, q: .6 }));
    }, 750);
    setTimeout(() => {
      if (CK.gen !== g || CK.stage !== 'blow' || c.out || CK.cands.filter(k => !k.out).length < 2) return;
      safe(() => ckBlow(c, g)); talk(LN.puff);
    }, 1250);
    setTimeout(() => { if (!b.isConnected) return; const m = anim(b, [{ translate: '0 0', opacity: 1 }, { translate: `${right ? z : -z}px ${-z * .2}px`, opacity: 0 }], { duration: 700, easing: 'ease-in', fill: 'forwards' }); if (m) m.onfinish = () => b.remove(); else b.remove(); }, 1250 + stayMs());
    return true;
  }
  // 숨은 친구가 재채기로 들켜요 (까꿍)
  function pkSneeze(g) {
    if (PK.gen !== g || scr() !== 'peek' || PK.mode !== 'tap' || PK.busy || PK.found.length) return false;
    const A = byId('pkArea'), s = A && A.children[PK.ans[0]]; if (!s) return false;
    const obj = s.querySelector('.obj') || s;
    anim(obj, [{ rotate: '0deg', scale: '1' }, { rotate: '-7deg', scale: '1.05 .95' }, { rotate: '7deg', scale: '1' }, { rotate: '-4deg' }, { rotate: '0deg' }], { duration: 650, easing: 'ease-in-out' });
    safe(() => sneeze());
    const r = s.getBoundingClientRect(), a = A.getBoundingClientRect();
    safe(() => popWord(A, r.left - a.left + r.width * .5, r.top - a.top + r.height * .05, LN.achoo, 7));
    laterR(600, () => talk(LN.sneeze));
    laterR(600 + CFG.hintAt, () => { if (PK.gen === g && !PK.found.length && !PK.busy) safe(() => pkNudge(s)); });   // 그래도 못 찾으면 그 자리를 살짝 알려 줘요
    return true;
  }
  // 케이크 선물 상자 속: 풍선 · 왕관 · 꽃 (같은 게 연달아 안 나와요)
  const GIFTS = { balloon: { src: 'acc_balloon', ar: .477, k: 1.25, dx: -.24 }, crown: { src: 'acc_crown', ar: 480 / 293, k: .62 }, flower: { src: 'st_flower', ar: 1, k: .95, min: .8 } };   // 뒤에서 나눠 먹는 친구 얼굴을 가리지 않는 크기와 자리
  function giftOpen(u, auto) {
    const G = u && u.gift; if (!G || G.open || !G.el.isConnected) return;
    G.open = true;
    const A = byId('ckArea'); if (!A) return;
    const gr = G.el.getBoundingClientRect(), ar = A.getBoundingClientRect(), info = GIFTS[G.kind];
    const h = gr.height * info.k * (info.ar < 1 ? 1 : .8), w = info.ar < 1 ? h * info.ar : Math.max(gr.width * (info.min || 1.05), h * info.ar);
    const hh = w / info.ar;
    const im = new Image(); im.className = 'rd-giftin'; im.alt = ''; im.draggable = false; im.src = `chars/${info.src}.webp`;
    G.openAt = nowMs();
    im.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); safe(giftTap, u, im); });
    Object.assign(im.style, { left: (gr.left - ar.left + gr.width * (.5 + (info.dx || 0)) - w / 2) + 'px', top: (gr.top - ar.top - hh * .92) + 'px', width: w + 'px', height: hh + 'px' });
    A.appendChild(im);
    anim(G.el, [{ scale: '1', rotate: '0deg' }, { scale: '1.12 .9', rotate: '-6deg', offset: .3 }, { scale: '.96 1.06', rotate: '5deg', offset: .6 }, { scale: '1', rotate: '0deg' }], { duration: 520 });
    anim(im, [{ translate: `0 ${hh * .7}px`, scale: '.2', opacity: 0 }, { translate: `0 ${-hh * .06}px`, scale: '1.08', opacity: 1, offset: .65 }, { translate: '0 0', scale: '1', opacity: 1 }], { duration: 700, easing: 'cubic-bezier(.2,1.3,.4,1)', fill: 'both' });
    setTimeout(() => anim(im, [{ translate: '0 0' }, { translate: '0 -5%' }, { translate: '0 0' }], { duration: 1400, iterations: 3, easing: 'ease-in-out' }), 750);
    const c = center(G.el); safe(() => burst(c.x, c.r.top, 24, c.w * 1.4, true)); safe(() => sparkle()); sfxSafe('peek');
    talk(LN.gift[G.kind]);
    if (!auto) safe(() => heartBurst(c.x, c.r.top));
  }

  // ── 작은 효과: 물방울·반짝이 (burst 알갱이 색만 바꿔요) ──
  function recolor(n, chars, colors, size) {
    const all = document.querySelectorAll('body > .pt');
    for (let i = Math.max(0, all.length - n); i < all.length; i++) {
      const p = all[i]; p.textContent = one(chars); p.style.setProperty('--c', one(colors));
      if (size) p.style.setProperty('--s', rnd(size[0], size[1]).toFixed(0) + 'px');
    }
  }
  function drops(x, y, n, spread) {   // 아래로 흩어지는 물방울
    if (safe(() => burst(x, y, n, spread, true)) === undefined && !document.querySelector('body > .pt')) return;
    recolor(n, ['●', '●', '•'], ['#7ec8ff', '#a8dcff', '#5bb4f0', '#cfeeff'], [9, 20]);
  }
  function twinkles(x, y, n, spread) {   // 노란 반짝이
    safe(() => burst(x, y, n, spread));
    recolor(n, ['✦', '★', '✦'], ['#ffe066', '#ffd23f', '#fff3a8'], null);
  }

  // ── 하늘 그림 톡: 비구름·달·바람·무지개를 누르면 반응해요 ──
  // 놀이 화면 배경을 누른 손가락만 봐요. 막지도(preventDefault) 가로채지도 않아서 놀이·상단 바 터치는 그대로예요
  const SKY = { 'rd-cloud': 'cloud', 'rd-moon': 'moon', 'rd-blow': 'blow', 'rd-bow': 'bow' };
  const skyLast = new WeakMap(), AMASK = new Map();
  function alphaMask(img) {
    const k = img.currentSrc || img.src; if (AMASK.has(k)) return AMASK.get(k);
    let m = null;
    try {
      if (img.complete && img.naturalWidth) {
        const w = 80, h = Math.max(1, Math.round(80 * img.naturalHeight / img.naturalWidth));
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const g = c.getContext('2d'); g.drawImage(img, 0, 0, w, h);
        m = { w, h, d: g.getImageData(0, 0, w, h).data };
        AMASK.set(k, m);
      }
    } catch (e) { m = null; }
    return m;
  }
  function onArt(el, x, y) {   // 그림의 칠해진 곳(투명한 곳 말고)을 눌렀나요? 손가락 여유 3vmin
    const b = el.getBoundingClientRect(), pad = vm() * 3;
    if (!b.width || x < b.left - pad || x > b.right + pad || y < b.top - pad || y > b.bottom + pad) return false;
    const m = alphaMask(el); if (!m) return x >= b.left && x <= b.right && y >= b.top && y <= b.bottom;
    const ox = pad / b.width * m.w, oy = pad / b.height * m.h;
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, .7], [.7, -.7], [-.7, -.7]]) {
      const px = Math.floor((x - b.left) / b.width * m.w + dx * ox), py = Math.floor((y - b.top) / b.height * m.h + dy * oy);
      if (px < 0 || py < 0 || px >= m.w || py >= m.h) continue;
      if (m.d[(py * m.w + px) * 4 + 3] > 60) return true;
    }
    return false;
  }
  function skyTarget(t, s) {   // 놀이 화면의 바탕을 눌렀을 때만(방울·친구·버튼 위는 아니에요)
    if (!t || !s || !s.contains(t)) return false;
    if (t.closest('button,a,input,.rbtn,.topbar,.rd-guest,.rd-sur,.rd-giftin,.bb,.ghand')) return false;
    if (t === s || t.classList.contains('area')) return true;
    const b = t.getBoundingClientRect();
    return b.width >= innerWidth * .6 && b.height >= innerHeight * .5;   // 화면을 덮는 배경 층
  }
  function skyTap(e) {
    if (off() || !R || e.button > 0) return;   // 다른 손이 화면에 얹혀 있어도 눌려요
    const sc = scr(); if (!R.screens.includes(sc) || !['rain', 'night', 'wind', 'rainbow'].includes(R.stage)) return;
    if (!skyTarget(e.target, screenEl())) return;
    const st = byId('rdStage'); if (!st || !st.classList.contains('on')) return;
    let hit = null;
    for (const el of st.querySelectorAll('.rd-cloud,.rd-moon,.rd-blow,.rd-bow')) if (onArt(el, e.clientX, e.clientY)) { hit = el; break; }
    if (!hit) return;
    const t = nowMs(); if (t - (skyLast.get(hit) || 0) < CFG.debounce) return;
    skyLast.set(hit, t);
    const kind = SKY[[...hit.classList].find(c => SKY[c])];
    skyReact(hit, kind, e.clientX, e.clientY);
  }
  function skyReact(el, kind, x, y) {
    const c = center(el);
    if (kind === 'cloud') {   // 말랑 통통 + 킥킥 + 아래로 물방울
      anim(el, [{ scale: '1' }, { scale: '1.14 .86', offset: .22 }, { scale: '.92 1.1', offset: .5 }, { scale: '1.04 .97', offset: .76 }, { scale: '1' }], { duration: 640, easing: 'ease-out' });
      sfxSafe('giggle');
      drops(c.x, c.r.bottom - c.h * .18, 12, c.w * .55);
    } else if (kind === 'moon') {   // 기지개 쭉 + 꼼지락 + 반짝
      anim(el, [{ scale: '1', rotate: '0deg' }, { scale: '.94 1.14', rotate: '-9deg', offset: .25 }, { scale: '1.08 .94', rotate: '8deg', offset: .5 }, { scale: '1.02', rotate: '-4deg', offset: .75 }, { scale: '1', rotate: '0deg' }], { duration: 900, easing: 'ease-in-out' });
      safe(() => sparkle()); ding(rint(3, 5));
      twinkles(c.x, c.y, 10, c.w * .8);
    } else if (kind === 'blow') {   // 움찔 뒤로 → 후! + 나뭇잎 2~3장 더
      anim(el, [{ translate: '0 0', scale: '1' }, { translate: '-2.4vmin 0', scale: '.9 1.06', offset: .28 }, { translate: '1.4vmin 0', scale: '1.14 .92', offset: .58 }, { translate: '0 0', scale: '1' }], { duration: 700, easing: 'ease-out' });
      sfxSafe('whoosh');
      const lv = ['pk_leaf1', 'pk_leaf2', 'pk_leaf3', 'fx_leaf'], st = byId('rdStage');
      for (let i = 0, n = rint(2, 3); i < n && st; i++) {
        const lf = new Image(); lf.className = 'rd-leafx'; lf.alt = ''; lf.draggable = false; lf.src = `chars/${one(lv)}.webp`;
        lf.style.left = (c.r.right - c.w * .12) + 'px'; lf.style.top = (c.y + rnd(-.15, .25) * c.h) + 'px';
        st.appendChild(lf);
        const dx = innerWidth - c.r.right + vm() * 18, dy = rnd(-10, 26) * vm();
        const a = anim(lf, [{ translate: '0 0', rotate: '0deg', opacity: 0 }, { translate: `${dx * .12}px ${dy * .1}px`, rotate: '60deg', opacity: 1, offset: .08 },
          { translate: `${dx * .55}px ${dy * .8 - 4 * vm()}px`, rotate: '330deg', opacity: 1, offset: .55 }, { translate: `${dx}px ${dy}px`, rotate: '640deg', opacity: 1 }],
          { duration: rint(1500, 2100), delay: i * 140, easing: 'cubic-bezier(.3,.6,.5,1)', fill: 'both' });
        if (a) a.onfinish = () => lf.remove(); else setTimeout(() => lf.remove(), 2500);
      }
    } else if (kind === 'bow') {   // 무지개가 통! + 올라가는 도레미 4개 + 반짝
      anim(el, [{ translate: '0 0', scale: '1' }, { translate: '0 -1.6vmin', scale: '1.03 .97', offset: .3 }, { translate: '0 .6vmin', scale: '.99 1.02', offset: .62 }, { translate: '0 0', scale: '1' }], { duration: 720, easing: 'ease-out' });
      for (let i = 0; i < 4; i++) laterR(i * 120, () => ding(i + 1));   // 놀이를 나가면 같이 멈춰요
      laterR(480, () => sparkle());
      safe(() => burst(x, y, 12, vm() * 12));
    }
  }
  document.addEventListener('pointerdown', e => safe(skyTap, e), true);

  // ── 선물 소품 톡: 풍선은 둥실 올라가 펑, 왕관은 생일 친구 머리 위로, 꽃은 쑥쑥 ──
  function headSpot(who) {   // 생일 친구 그림의 머리 꼭대기(투명한 여백 빼고)
    const b = who.getBoundingClientRect();
    let dw = b.width, dh = b.height;
    if (who.naturalWidth && who.naturalHeight) { const k = Math.min(b.width / who.naturalWidth, b.height / who.naturalHeight); dw = who.naturalWidth * k; dh = who.naturalHeight * k; }
    return { x: b.left + b.width / 2, top: b.top + (b.height - dh) / 2, w: dw };
  }
  function giftTap(u, im) {
    const G = u && u.gift; if (!G || G.gone || !im.isConnected) return;
    const t = nowMs(); if (t - (G.openAt || 0) < 800 || t - (G.tapAt || 0) < CFG.debounce) return;
    G.tapAt = t;
    const c = center(im);
    if (G.kind === 'balloon') {
      G.gone = true; im.style.pointerEvents = 'none';
      im.getAnimations().forEach(a => a.cancel());
      const up = Math.max(vm() * 12, c.r.top - vm() * 12);
      anim(im, [{ translate: '0 0', rotate: '0deg' }, { translate: `${vm() * 3}px ${-up * .45}px`, rotate: '7deg', offset: .45 }, { translate: `${-vm() * 2}px ${-up}px`, rotate: '-5deg' }], { duration: 1300, easing: 'ease-in', fill: 'forwards' });
      setTimeout(() => {
        if (!im.isConnected || scr() !== 'cake') return;   // 그새 집에 갔으면 소리 없이
        const b = im.getBoundingClientRect();
        safe(() => burst(b.left + b.width / 2, b.top + b.height * .28, 18, vm() * 14)); sfxSafe('pop');
        const a = anim(im, [{ scale: '1', opacity: 1 }, { scale: '1.5', opacity: 0 }], { duration: 160, fill: 'forwards' });
        if (a) a.onfinish = () => im.remove(); else im.remove();
      }, 1250);
    } else if (G.kind === 'crown') {
      const who = byId('ckWho');
      if (!G.worn && who && who.isConnected) {
        G.worn = true;
        im.getAnimations().forEach(a => a.cancel());
        const A = im.offsetParent || byId('ckArea'), ar = A.getBoundingClientRect();
        const place = () => {   // 머리 위 자리(ckArea 기준)
          const h = headSpot(who), w = Math.min(h.w * .5, c.w * 1.1), hh = w * (c.h / c.w);
          return { l: h.x - w / 2 - ar.left, t: h.top - hh * .62 - ar.top, w, hh };
        };
        const p = place(), s = p.w / c.w;
        const tx = p.l + p.w / 2 - (c.x - ar.left), ty = p.t + p.hh / 2 - (c.y - ar.top);
        const a = anim(im, [{ translate: '0 0', scale: '1', rotate: '0deg' }, { translate: `${tx * .5}px ${ty * .5 - vm() * 9}px`, scale: String((1 + s) / 2), rotate: '-14deg', offset: .5 }, { translate: `${tx}px ${ty}px`, scale: String(s), rotate: '0deg' }],
          { duration: 900, easing: 'cubic-bezier(.3,.8,.4,1)', fill: 'forwards' });
        const land = () => {
          if (!im.isConnected || scr() !== 'cake') return;
          const q = place();
          Object.assign(im.style, { left: q.l + 'px', top: q.t + 'px', width: q.w + 'px', height: q.hh + 'px' });
          if (a) a.cancel();
          const h0 = headSpot(who);
          const follow = () => {   // 친구가 살랑거려도 왕관이 머리에 붙어 있어요
            if (!im.isConnected || !who.isConnected || scr() !== 'cake') return;
            const h = headSpot(who); im.style.translate = `${(h.x - h0.x).toFixed(1)}px ${(h.top - h0.top).toFixed(1)}px`;
            requestAnimationFrame(follow);
          };
          requestAnimationFrame(follow);
          const hc = headSpot(who); twinkles(hc.x, hc.top, 12, hc.w * .5); safe(() => sparkle()); sfxSafe('giggle');
        };
        if (a) a.onfinish = land; else land();
      } else {
        anim(im, [{ scale: '1' }, { scale: '1.15 .9', offset: .35 }, { scale: '.96 1.06', offset: .7 }, { scale: '1' }], { duration: 480, easing: 'ease-out' });
        twinkles(c.x, c.y, 8, c.w); safe(() => sparkle());
      }
    } else {   // 꽃: 누를 때마다 조금씩 더 커지며 통통
      const from = G.grow || 1, to = Math.min(1.6, from + .15); G.grow = to; G.taps = (G.taps || 0) + 1;
      im.getAnimations().forEach(a => a.cancel());
      anim(im, [{ scale: String(from), rotate: '0deg' }, { scale: String(to * 1.12), rotate: '-7deg', offset: .4 }, { scale: String(to * .96), rotate: '5deg', offset: .7 }, { scale: String(to), rotate: '0deg' }],
        { duration: 620, easing: 'ease-out', fill: 'forwards' });
      safe(() => heartBurst(c.x, c.r.top + c.h * .2)); ding(1 + Math.min(G.taps, 5));
    }
  }

  // ── 시계: 손님 응원, 새 깜짝 때 보기, 안전망 ──
  function balloonReady(s) {
    try {
      if (s === 'train') return TR.stage === 'ride' && !document.querySelector('#trArea .trnight');
      if (s === 'fruit') return FT.stage === 'pick' && !FT.busy;
      if (s === 'cake') return CK.stage === 'deco' || CK.stage === 'candle';
    } catch (e) {}
    return false;
  }
  function egoBusy() { try { return !!(window.EgoEngine && EgoEngine.state && EgoEngine.state().event); } catch (e) { return false; } }
  function tick() {
    if (off()) { if (R) endRound(); else applyStage(); return; }
    const r = R; if (!r) return;
    if (!r.screens.includes(scr())) { endRound(); return; }
    const ce = byId('cheer'), on = !!(ce && ce.classList.contains('on'));
    if (on && !r.cheerOn) guestCheer();
    r.cheerOn = on;
    const u = unit(scr());
    if (u && u.poll && !u.fired && nowMs() >= u.at) {
      if (nowMs() - u.t0 > CFG.newWait || (r.game === 'party' && r.guestEl)) u.poll = false;   // 파티: 손님이 와 있으면 풍선은 쉬어요 (한 화면에 하나만)
      else if (r.game === 'party' && SAY.busy) return;   // 부탁하는 말이 끝난 뒤에
      else if (balloonReady(u.s) && !egoBusy() && !document.querySelector('.ghand')) { u.poll = false; fire(u, balloon); }
    }
  }

  // ── 고리(hook): index.html에서 roundHook('이름', …)로 불러요 ──
  const H = {
    // 화면이 바뀔 때: 판 밖 화면이면 정리, 생일 파티면 판을 열거나 다음 놀이 깜짝을 뽑아요
    screen(id) {
      if (R && !R.screens.includes(id)) endRound();
      if (['train', 'fruit', 'cake'].includes(id)) {
        let P = null; try { P = S.party; } catch (e) {}
        if (P) {
          let fresh = false;
          if (!R || R.game !== 'party' || R.P !== P || R.pn !== P.n) {
            const r = beginRound('party', { P, pn: P.n }); fresh = true;
            laterR(6000, () => { if (!SAY.busy && !SAY.q) openingLine(r, false); });   // 무대 그림은 바로, 말은 부탁하는 말이 끝난 뒤 조용할 때만
            guestPlan(r);
          }
          const u = newUnit(id, R); R.subs[id] = u;
          if (u.kind === 'balloon') { u.poll = true; u.at = nowMs() + rint(CFG.newDelay[0], CFG.newDelay[1]); }
          if (!fresh) guestMove();
        }
      }
      applyStage();
    },
    // 비눗방울
    bbBegin() {
      let world = 'sea'; try { world = BB.world; } catch (e) {}
      const r = beginRound('bubble', { world });
      r.variant = chooseVariant('bubble', ['base', 'big', 'friend']); hist('bubble').variant = r.variant;
      guestPlan(r); r.u = newUnit('bubble', r); r.surStep = 1;
      save(); openingLine(r, true);
    },
    bbStep(step, g) {
      const r = R; if (!r || r.game !== 'bubble') return;
      if (step === 1) { const t = { big: LN.bbBig, friend: LN.bbFriend }[r.variant]; if (t) talk(t); }
      const u = r.u;
      if (u && !u.fired && (u.kind === 'bbTrain' || u.kind === 'bbWhale') && step === r.surStep) {   // 마음껏 터뜨리는 단계에만. '초록만 터뜨려요' 중에는 끼어들지 않아요
        laterR(rint(1500, 2800), () => {
          if (u.fired || BB.gen !== g || scr() !== 'bubble' || BB.party) return;   // 단계가 벌써 끝났으면 이번 판은 없이 지나가요
          fire(u, u.kind === 'bbTrain' ? bbTrain : bbWhale);
        });
      }
    },
    // 만들기 단계: 큰 방울 판은 큼직하게 다섯 개, 내가 만든 방울(n번째)에도 이번 판 구성을 입혀요
    bbPlan() {
      const r = R; return r && r.game === 'bubble' && r.variant === 'big' ? { need: 5, k: 1.35 } : undefined;
    },
    bbMade(b, n) {
      const r = R; if (!r || r.game !== 'bubble' || !b) return;
      if (r.stage === 'rainbow') b.classList.add('rd-rbw');
      if (r.variant === 'big') b.classList.add('rd-big');
      else if (r.variant === 'friend' && n % 3 === 0) { const im = b.querySelector('img'); if (im) im.remove(); b.classList.add('rd-empty'); }
    },
    bbGoal(step) {
      const r = R; if (!r || r.game !== 'bubble' || step !== 1) return undefined;
      return r.variant === 'big' ? 4 : undefined;
    },
    bbSpawn(b) {
      const r = R; if (!r || r.game !== 'bubble' || !b) return;
      let step = 0; try { step = BB.step; } catch (e) {}
      if (r.stage === 'wind') { b.classList.add('rd-w'); b.style.setProperty('--rdx', rnd(8, 22).toFixed(1) + 'vw'); b.style.left = (parseFloat(b.style.left) * .72) + 'px'; }
      if (r.stage === 'rainbow' && step === 1 && !b.classList.contains('rainbow')) b.classList.add('rd-rbw');   // 무지개 무대: 은은한 무지개 테두리
      if (step !== 1 || b.classList.contains('rainbow')) return;
      const A = byId('bbArea');
      if (r.variant === 'big' && A) {
        const s = parseFloat(b.style.width) * 1.35, W = A.clientWidth, Hh = A.clientHeight;
        b.style.width = b.style.height = s + 'px'; b.style.setProperty('--rise', (Hh + s * 1.2) + 'px');
        b.style.left = Math.max(0, Math.min(parseFloat(b.style.left), W - s)) + 'px'; b.classList.add('rd-big');
      } else if (r.variant === 'friend' && A) {
        const withFriend = A.querySelectorAll('.bb:not(.mini):not(.rd-empty) img').length;
        if (withFriend >= 1 && Math.random() < .45) { const im = b.querySelector('img'); if (im) im.remove(); b.classList.add('rd-empty'); }
      }
    },
    bbPop(b, rect) {
      const r = R; if (!r || r.game !== 'bubble' || !b) return undefined;
      let step = 0; try { step = BB.step; } catch (e) {}
      if (r.stage === 'rain' && rect) drops(rect.left + rect.width / 2, rect.top + rect.height / 2, 8, Math.max(rect.width * .8, vm() * 8));   // 비 무대: 물방울이 톡톡 더
      if (step !== 1) return undefined;
      if (r.variant === 'friend' && !b.querySelector('img')) return true;   // 빈 방울은 펑! 하고 세지 않아요
      if (r.variant === 'big' && b.classList.contains('rd-big') && rect) bigMinis(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return undefined;
    },
    bbEnd() { if (R && R.game === 'bubble') { R.ending = true; guestJoin(); } },
    // 생일 파티
    ptEnd() { if (R && R.game === 'party') { R.ending = true; guestJoin(); } },
    trEvents(ev) {
      const u = unit('train'); if (!u || !Array.isArray(ev) || !ev.length) return undefined;
      if (u.kind === 'trFlies' && !ev.includes('tunnel')) { const out = ev.slice(); out[out.length - 1] = 'tunnel'; return out; }   // 반딧불이는 터널에서 나와요
      return undefined;
    },
    ftMode() {
      const u = unit('fruit'); if (!u) return undefined;
      if (u.mode) return u.mode;
      const f = force('fruit'), h = hist('fruit'), m = Array.isArray(h.modes) ? h.modes : [];
      let mode = f === 'free' || f === 'mission' ? f : (Math.random() < .5 ? 'free' : 'mission');
      if (f === undefined && m.length >= 2 && m[m.length - 1] === m[m.length - 2] && m[m.length - 1] === mode) mode = mode === 'free' ? 'mission' : 'free';   // 세 번 연달아 같지 않게
      u.mode = mode; h.modes = keep(m, mode, 4); save();
      return mode;
    },
    ckCandles() {
      const u = unit('cake'); if (!u) return undefined;
      if (u.candles) return u.candles;
      const f = +force('candles'), h = hist('cake');
      const n = [2, 3, 4].includes(f) ? f : one([2, 3, 4].filter(x => x !== h.candles));
      u.candles = n; h.candles = n; save();
      return n;
    },
    ckGiftShow(gf) {
      const u = unit('cake'); if (!u || !gf || isXmas()) return;
      const f = force('gift'), h = hist('cake'), all = Object.keys(GIFTS);
      const kind = all.includes(f) ? f : one(all.filter(x => x !== h.gift));
      h.gift = kind; save();
      u.gift = { kind, el: gf, open: false };
      talk(LN.giftAsk);
      setTimeout(() => { if (u.gift && !u.gift.open && gf.isConnected) anim(gf, [{ rotate: '0deg' }, { rotate: '-8deg' }, { rotate: '8deg' }, { rotate: '0deg' }], { duration: 600, iterations: 2 }); }, 1500);
      laterR(CFG.giftAuto, () => giftOpen(u, true));
    },
    ckGiftTap(gf) {
      const u = unit('cake'); if (!u || !u.gift || u.gift.el !== gf) return undefined;
      if (!u.gift.open) giftOpen(u, false);
      else { const c = center(gf); safe(() => heartBurst(c.x, c.r.top)); sfxSafe('giggle'); }
      return true;
    },
    ckWait() { const u = unit('cake'); return u && !isXmas() ? CFG.giftWait : undefined; },
    ckBlow(g) {
      const u = unit('cake'); if (!u || u.kind !== 'ckPuff' || u.fired) return;
      laterR(3200, () => { if (CK.gen === g) fire(u, () => ckPuff(g)); });
    },
    // 까꿍
    pkBegin() {
      const r = beginRound('peek');
      const link = r.stage === 'night' ? 'torch' : r.stage === 'wind' ? 'dig' : null;
      r.variant = chooseVariant('peek', ['base', 'torch', 'dig'], link); hist('peek').variant = r.variant;
      r.needSur = r.stage === 'normal';   // 까꿍엔 손님이 없어서 보통 무대면 깜짝을 꼭
      r.u = newUnit('peek', r);
      save(); openingLine(r, true);
      return { base: [0, 1, 2], torch: [2, 0, 1], dig: [1, 0, 2] }[r.variant].slice();   // 단체 사진은 늘 마지막
    },
    pkHidden(g) {
      const u = unit('peek'); if (!u || u.kind !== 'pkSneeze' || u.fired) return;
      laterR(3000, () => fire(u, () => pkSneeze(g)));
    },
    // v74 깜짝(surp): 이 판 깜짝 카드가 그 종류일 때만 나와요
    sur(k) {
      const u = unit(scr()); if (!u) return undefined;
      const yes = u.kind === k;
      if (yes && !u.fired) { u.fired = true; recordSur(k); }
      return yes;
    },
    // 단계 점프: 한 번뿐인 깜짝과 타이머만 정리해요. 무대와 손님은 그대로(판 전체 정리는 endRound에서만)
    jump() {
      const r = R; if (!r) return;
      r.timers.forEach(clearTimeout); r.timers = [];
      r.els.forEach(e => e.remove()); r.els = [];
      Object.values(r.subs).concat(r.u ? [r.u] : []).forEach(u => { if (!u.fired) u.kind = null; u.poll = false; });
      r.ending = false;
      if (r.guestOn && !r.guestEl) laterR(rint(CFG.guestDelay[0], CFG.guestDelay[1]), guestShow);   // 손님이 아직이었으면 다시 불러요
      else if (r.guestEl && r.guestEl.style.opacity === '0') guestMove();   // 자리를 옮기던 중이었으면 이어서 (안 보이는 채로 남지 않게)
      applyStage();
    }
  };
  function on(k, ...a) {
    if (off()) { if (R) endRound(); return undefined; }
    const h = H[k]; return h ? h(...a) : undefined;
  }
  // ego.js가 장난 전에 물어봐요: true(이 판은 장난 카드) / false(이 판은 장난 없음) / undefined(판 감독이 안 맡은 놀이)
  function egoGate(s) {
    if (off()) return undefined;
    const u = unit(s); if (!u) return undefined;
    return EGO_KINDS.has(u.kind) && !u.fired;
  }
  function egoDone(s) {
    egoSeen.add(s);
    const u = unit(s); if (u && !u.fired) { u.fired = true; recordSur(u.kind); }
  }

  // ── 그림(CSS): 파일 하나로 끝나게 여기서 넣어요 ──
  const css = `
#rdStage{position:fixed;inset:0;z-index:0;pointer-events:none;overflow:hidden;opacity:0;transition:opacity 1.2s ease}
#rdStage.on{opacity:1}
#rdStage .rd-tint{position:absolute;inset:0}
#rdStage.rd-rain .rd-tint{background:linear-gradient(180deg,rgba(70,90,125,.34),rgba(120,140,170,.12))}
#rdStage.rd-night .rd-tint{background:linear-gradient(180deg,rgba(8,14,52,.66),rgba(24,34,92,.46) 60%,rgba(36,46,104,.32))}
#rdStage.rd-snow .rd-tint{background:linear-gradient(180deg,rgba(214,228,250,.32),rgba(255,255,255,.06))}
#rdStage .rd-drop{position:absolute;top:-14vmin;width:.32vmin;border-radius:.3vmin;background:linear-gradient(rgba(255,255,255,0),rgba(232,246,255,.95));animation:rdDrop .9s linear infinite}
@keyframes rdDrop{from{transform:translate(0,0)}to{transform:translate(-6vmin,calc(100vh + 22vmin))}}
#rdStage img{position:absolute;object-fit:contain;-webkit-user-drag:none}
#rdStage .rd-cloud{top:10%;filter:brightness(.88) saturate(1.15);animation:rdCloud 9s ease-in-out infinite alternate}
#rdStage .rd-drips{position:absolute;top:10%;aspect-ratio:440/302;animation:rdCloud 9s ease-in-out infinite alternate}
#rdStage .rd-drips img{top:78%;width:13%;height:auto;aspect-ratio:71/96;opacity:0;animation:rdDrip 1.8s ease-in infinite}
#rdStage .rd-drips img:nth-child(1){left:20%}
#rdStage .rd-drips img:nth-child(2){left:44%;animation-delay:-.6s}
#rdStage .rd-drips img:nth-child(3){left:66%;animation-delay:-1.2s}
@keyframes rdDrip{0%{transform:translateY(-40%) scale(.4);opacity:0}18%{transform:translateY(0) scale(1);opacity:1}70%{opacity:1}100%{transform:translateY(320%) scale(1);opacity:0}}
#rdStage .rd-c1{left:7%;width:23vmin}
#rdStage .rd-c2{right:9%;top:11%;width:15vmin;animation-duration:11s;animation-delay:-5s}
@keyframes rdCloud{from{transform:translate(-3vmin,0)}to{transform:translate(3vmin,1vmin)}}
#rdStage .rd-moon{right:9%;top:9%;width:24vmin;filter:drop-shadow(0 0 2.6vmin rgba(255,236,160,.7));transform-origin:33% 50%;animation:rdMoon 6s ease-in-out infinite alternate}
@keyframes rdMoon{from{transform:translateY(0) rotate(-5deg)}to{transform:translateY(1.4vmin) rotate(5deg)}}
#rdStage .rd-flake{top:-10vmin;animation:rdFlake 10s linear infinite}
@keyframes rdFlake{0%{transform:translate(0,0) rotate(0deg)}50%{transform:translate(4vmin,55vh) rotate(150deg)}100%{transform:translate(-2vmin,calc(100vh + 16vmin)) rotate(300deg)}}
/* 땅 배경 해님은 그림에 박혀 있어서, 밤에는 하늘색 조각으로 덮고 그 자리에 달님을 띄워요(해님이 달님으로 바뀐 것처럼).
   --s 는 배경 그림 1px 이 화면에서 몇 px 인지(object-fit:cover, 아래 가운데 맞춤), --sy 는 그림마다 해님 높이예요. */
#rdStage{--s:max(100vw / 1600, 100vh / 1000);--sy:118}
body.pkbg #rdStage{--sy:88}
body.winter #rdStage{--sy:120}
#rdStage .rd-sunhide{display:none;position:absolute;width:calc(240 * var(--s));height:calc(240 * var(--s));
  left:calc((100vw - 1600 * var(--s)) / 2 + 1100 * var(--s));top:calc(100vh - 1000 * var(--s) + (var(--sy) - 120) * var(--s));
  background:linear-gradient(180deg,#3dbbfc,#64d1fd);-webkit-mask:radial-gradient(closest-side,#000 74%,transparent);mask:radial-gradient(closest-side,#000 74%,transparent)}
body.land:not(:has(#bubble.on)) #rdStage .rd-sunhide{display:block}   /* 비눗방울 마당은 해님을 스스로 감춰요 */
body:has(#bubble.on) #rdStage .rd-bow{display:none}   /* 마당 하늘에 무지개가 따로 있어요 (놀면서 그려요) */
body.land:not(:has(#bubble.on)) #rdStage .rd-moon{right:auto;left:calc((100vw - 1600 * var(--s)) / 2 + 1220 * var(--s) - 7.9vmin);top:calc(100vh - 1000 * var(--s) + var(--sy) * var(--s) - 10.1vmin)}   /* 그림 왼쪽 달 한가운데(가로 33%·세로 51%)가 해님 자리에 와요 */
body.rd-night :is(#scene,#sceneLand)::after{opacity:0;animation:none}
#rdStage .rd-blow{left:2%;top:13%;width:26vmin;transform-origin:20% 60%;animation:rdPuff 1.8s ease-in-out infinite}
@keyframes rdPuff{0%,100%{transform:scale(1)}45%{transform:scale(1.07,.95)}}
#rdStage .rd-star{position:absolute;border-radius:50%;background:#fff;box-shadow:0 0 1.2vmin #fff;animation:rdTw 2.4s ease-in-out infinite alternate}
@keyframes rdTw{from{opacity:.25;transform:scale(.6)}to{opacity:1;transform:scale(1.15)}}
#rdStage .rd-leaf{position:absolute;left:-12vmin;width:6vmin;height:6vmin;object-fit:contain;animation:rdLeaf 7s linear infinite}
@keyframes rdLeaf{0%{transform:translate(0,0) rotate(0deg)}50%{transform:translate(60vw,7vh) rotate(300deg)}100%{transform:translate(calc(100vw + 26vmin),-5vh) rotate(620deg)}}
#rdStage .rd-gust{position:absolute;left:-30vmin;width:26vmin;height:.6vmin;border-radius:1vmin;background:linear-gradient(90deg,rgba(255,255,255,0),rgba(255,255,255,.8),rgba(255,255,255,0));animation:rdGust 3s linear infinite}
@keyframes rdGust{from{transform:translateX(0)}to{transform:translateX(calc(100vw + 60vmin))}}
#rdStage .rd-bow{left:50%;top:3%;width:min(52vw,75vh);margin-left:calc(min(52vw,75vh) / -2);opacity:.92;transform-origin:50% 100%;
  animation:rdBow 1.8s ease-out both,rdBowBob 5s ease-in-out 1.8s infinite alternate}
@keyframes rdBow{from{opacity:0;transform:scale(.86)}to{opacity:.92;transform:none}}
@keyframes rdBowBob{from{transform:none}to{transform:translateY(1vmin)}}
body.rd-night #bbArea .bbw{box-shadow:inset 0 0 2vmin rgba(255,255,255,.85),0 0 1.4vmin rgba(255,255,255,.6),0 0 4vmin rgba(150,215,255,.85)}
body.rd-wind #bbArea .bb.rd-w{animation-name:rdBbWind}
@keyframes rdBbWind{from{transform:translate(var(--x0,0px),var(--y0,100%)) scale(var(--s0,1))}8%{transform:translate(calc(var(--x0,0px) * .42),calc(var(--y0,100%) - 9vh)) scale(1)}to{transform:translate(var(--rdx,16vw),calc(-1 * var(--rise)))}}
.rd-guest,.rd-sur{position:fixed;left:0;top:0;margin:0;padding:0;border:0;background:none;cursor:pointer;touch-action:none;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}
.rd-guest{z-index:65;transform-origin:50% 100%}
.rd-sur{z-index:66}
.rd-guest:focus,.rd-sur:focus{outline:none}
.rd-guest>img,.rd-sur>img{display:block;width:100%;height:100%;object-fit:contain;pointer-events:none;filter:drop-shadow(0 1vmin .8vmin rgba(0,50,100,.25))}
.rd-guest>img{transform-origin:50% 100%}
.rd-sur.rd-bub{border-radius:50%}
.rd-sur.rd-bub.rd-glow .bbw{box-shadow:inset 0 0 2vmin rgba(255,255,255,.85),0 0 3.4vmin rgba(255,255,255,.95)}
.rd-sur.rd-whale{z-index:64}
.rd-sur.rd-balloon{transform-origin:50% 100%}
.rd-puff{position:fixed;left:0;top:0;z-index:67;width:3.2vmin;height:3.2vmin;margin:-1.6vmin 0 0 -1.6vmin;border-radius:50%;background:rgba(255,255,255,.92);box-shadow:0 0 1.2vmin #fff;pointer-events:none}
#ckArea .rd-giftin{position:absolute;z-index:40;pointer-events:auto;cursor:pointer;touch-action:none;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;object-fit:contain;filter:drop-shadow(0 1vmin 1vmin rgba(0,0,0,.18))}
#rdStage .rd-leafx{width:6vmin;height:6vmin}
#bbArea .bb.rd-rbw .bbw::before,.rd-sur.rd-rbw .bbw::before{inset:-3%;opacity:.8;
  background:conic-gradient(from 20deg,#ff8fb1,#ffd65a,#8ee08a,#7ec8ff,#b8a6ff,#ff8fb1);
  -webkit-mask:radial-gradient(closest-side,transparent 82%,#000 90%,#000 96%,transparent 100%);mask:radial-gradient(closest-side,transparent 82%,#000 90%,#000 96%,transparent 100%)}
body.rd-night #ckArea .ckn:not(.out) .flame::after{inset:-140%;background:radial-gradient(ellipse,#ffd27a99 0,#ffb54a40 40%,transparent 70%)}
`;
  safe(() => { const st = document.createElement('style'); st.id = 'rdCss'; st.textContent = css; document.head.appendChild(st); });

  setInterval(() => safe(tick), 500);
  document.addEventListener('visibilitychange', () => { if (document.hidden && R) safe(() => { R.timers.forEach(clearTimeout); R.timers = []; R.els.forEach(e => e.remove()); R.els = []; }); });

  window.RoundEngine = {
    on, egoGate, egoDone, voiceLines,
    cfg: CFG, lines: LN,
    state: () => ({
      round: R ? { game: R.game, stage: R.stage, variant: R.variant, guest: R.guestCh ? R.guestCh.id : null, guestOn: !!R.guestOn, surStep: R.surStep || null,
        sur: R.game === 'party' ? Object.fromEntries(Object.entries(R.subs).map(([k, u]) => [k, { kind: u.kind, fired: u.fired, mode: u.mode, candles: u.candles, gift: u.gift && u.gift.kind }])) : (R.u ? { kind: R.u.kind, fired: R.u.fired } : null) } : null,
      log: JSON.parse(JSON.stringify(LOG)), egoSeen: [...egoSeen]
    }),
    end: () => safe(endRound)
  };
})();

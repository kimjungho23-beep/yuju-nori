// 연출: 오늘 누가 나와 있을지, 새 날마다 달라지는 '아침 장면', 노는 중에 저절로 생기는 작은 일, 가만히 있을 때, 하루의 시작과 끝
//  - 아침 장면(SC): 새 날에 하나. 본 것은 다 돌 때까지 다시 안 나와요. 말도 화살표도 없이 '만지고 싶은 모습'으로 벌여 놓기만 해요
//  - 작은 일(SM): 손이 쉬는 틈에 45~70초마다 하나. 유주가 만지고 있는 친구는 건드리지 않아요
import { W, G, clamp, lerp, rnd, pick, chance, smooth } from './core/world.js';
import { FX, K } from './core/fx.js';
import { S, Music } from './core/sound.js';
import { V, J } from './core/voice.js';
import { Sky } from './core/sky.js';
import { Glass } from './core/glass.js';
import { Friend, bump, smudge, CAST, IDS } from './core/friend.js';
import { Store } from './store.js';
import { Bubble, Duck, drop } from './items.js';
import { Plants } from './plants.js';

const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v === null ? d : v; } catch { return d; } };
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {}, arr = v => Array.isArray(v) ? v : [];
const NOISY = /^(cry_|ah|alarm|bell|bonk|boing|boop|can|clack|clink|crowd|cup|ding|dish|door|drumroll|fart|firework|flop|giggle|hop|icecrack|jingle|lid|pan|pop|shake|sneeze|splash|splat|squeak|squish|tada|thud|thunder|tok|toot|tumble|whee|wood)/;   // 자는 친구가 들을 만한 소리
const MAX = 5, CAST_N = 4;   // 한꺼번에 나와 있을 수 있는 친구 수(새 주인공이 오는 동안만 다섯), 켤 때 나와 있는 수(유주, 오늘의 주인공, 구경하는 둘)
const asking = () => !!(W.ask && W.ask.on);   // 부탁 놀이가 이끄는 동안에는 저절로 생기는 일이 모두 쉬어요
const HUES = [[1, .45, .62], [.30, .62, 1], [1, .80, .22], [.40, .82, .38], [.66, .46, .95], [1, .58, .25], [.28, .82, .82]];

// ---------- 장면 꾸미기 도구 ----------
const bx = v => W.P.bath.x + v, tub = () => W.P.bath.tub, mid = () => tub().x + tub().w / 2, water = () => W.P.bath.water;
const cut = (id, x) => { const L = W.stops().filter(s => id === 'home' ? s.home : s.p.id === id); if (!L.length) return; W.cam.x = L[0].x; W.cam.to = null; W.view = W.calcView(); };
// 욕조에 물(깊이)과 거품 더미
const fill = (lv, foam = 0) => { const w = water(); w.level = w.to = clamp(lv, 0, w.max); w.off = w.level < 6; for (let i = 0; i < foam; i++) w.addFoam(rnd(w.x0 + 40, w.x1 - 40), 1, 46); for (const q of w.foam) q.s = q.S; };
const put = (f, x, lane, y) => { if (f.slot) f.leave(); if (f.mode === 'sleep') f.wake(true); f.act = null; f.lane = f.z = lane; f.s.stand(x, y === undefined ? lane : y); f.syncXY(); f.tNext = rnd(2, 5); return f; };
// 욕조에 나란히 눕혀 재우기: 몸 폭을 재서 욕조에 꼭 맞는 크기로 줄이고 서로 안 겹치게 놓아요
const napTub = L => { const w = water(), W0 = w.x1 - w.x0 - 24, ws = L.map(f => f.H1 * f.sizeTo * (f.m.nap ? f.m.nap.k * f.m.nap.ar : f.m.ar) * .80), sum = ws.reduce((a, b) => a + b, 0), k = Math.min(.80, W0 / Math.max(1, sum)); let x = w.x0 + 12 + (W0 - sum * k) / 2; L.forEach((f, i) => { const c = x + ws[i] * k / 2; x += ws[i] * k; soak(f, c - mid(), true, k); }); };
// 바닥에 나란히 재우기
const napRow = (L, x0, x1, lane) => { const ws = L.map(f => f.H1 * f.sizeTo * (f.m.nap ? f.m.nap.k * f.m.nap.ar : f.m.ar) * .84), sum = ws.reduce((a, b) => a + b, 0), k = Math.min(1, (x1 - x0) / Math.max(1, sum)); let x = (x0 + x1 - sum * k) / 2; L.forEach((f, i) => { put(f, x + ws[i] * k / 2, lane); x += ws[i] * k; if (k < 1) { f.grow(f.sizeTo * k); f.applySize(f.sizeTo); } f.sleep(true); }); };
const soak = (f, dx, nap, k = .8) => { put(f, mid() + dx, 752); f.s.set(mid() + dx, (water().off ? 560 : water().y) - 20); f.syncXY(); f.put(tub()); f.applySize(f.sizeTo); f.s.setV(0, 60); if (nap) { f.grow(f.sizeTo * k); f.applySize(f.sizeTo); f.sleep(true); } return f; };
const grime = (f, n = 46, c) => { for (let i = 0; i < n; i++) f.skin.put('paint', rnd(.05, .95), rnd(.18, 1), rnd(.09, .14), .8, c); };
const dye = (f, c, n = 70) => { const a = f.m.an, x = (a.f[0] + a.m[0]) / 2, y = (a.f[1] + a.m[1]) / 2 + .03; for (let i = 0; i < n; i++) { const u = rnd(0, 1), v = rnd(0, 1); if (Math.hypot((u - x) / .27, (v - y) / .24) < 1 && chance(.8)) continue; f.skin.put('paint', u, v, .13, .75, c); } };   // 얼굴 가운데는 덜 칠해서 눈·코·입이 또렷하게
const frost = (f, n = 40) => { for (let i = 0; i < n; i++) f.skin.put('snow', rnd(.05, .95), Math.pow(Math.random(), 1.3), rnd(.10, .16), .9); };
const foamHat = f => { const a = f.m.an.f, y = a[1] - .10; for (const [x, d, s] of [[-.13, 0, .26], [.13, .01, .25], [0, .02, .30], [-.06, .09, .25], [.07, .10, .23], [0, .17, .19]]) f.lump(a[0] + x + rnd(-.015, .015), y - d, s); for (const q of f.suds) q.s = q.S; };
const stay = (f, t) => { f.pausedMind = true; f.stayT = W.t + t; return f; };                      // 손이 닿거나 시간이 다 될 때까지 그 자리에
const row = (f, x) => { const b = W.bandOf(x); return clamp(lerp(b[1], b[0], clamp((f.h - 200) / 140, 0, 1)) + rnd(-5, 5), b[0], b[1]); };   // 작은 친구는 앞줄, 큰 친구는 뒷줄: 얼굴이 서로 안 가려요
const blind = x => { const p = W.placeAt(x); return (p.def.avoid || []).some(q => !q[2] && x > p.x + q[0] && x < p.x + q[1]); };   // 가구가 얼굴을 가리는 자리
const high = (f, x) => f.h > 325 && W.P.bath && Math.abs(x - mid()) < tub().w / 2 + f.w * .3;   // 키 큰 친구가 욕조 앞에 서면 물속 친구 얼굴이 가려져요
const inView = (f, m = -70) => W.seen(f.s.cx, m), idle = f => f.mode === 'free' && !f.slot && !f.hide && !f.held && !f.air && !f.act && !f.pausedMind, cool = f => idle(f) && !(f.calm > W.t);

// ---------- 아침 장면 ---------- need 지금 할 수 있는지, ids 꼭 나와야 하는 친구, go(d) 벌여 놓기 → {tick wake touch pick end max}
export const SC = {
  // 처음 만난 날: 토끼는 거품 목욕 중, 돼지는 진흙투성이로 욕조를 바라보고, 강아지가 달려와 풍덩! 하는 법을 친구가 먼저 보여 줘요
  first: {
    w: 0, ids: ['rabbit', 'pig', 'puppy', 'cat', 'elephant'], go(d) {
      const [r, g, u, c, e] = d.of('rabbit', 'pig', 'puppy', 'cat', 'elephant'); fill(122, 24); if (r) { soak(r, 70); foamHat(r); } if (g) { grime(g, 62); put(g, bx(-140), 726); stay(g, 25); g.lookAt = { x: mid(), y: 560 }; } if (u) { grime(u, 40); put(u, bx(-272), 776); stay(u, 9); } if (c) { put(c, bx(628), 766); stay(c, 9); } const y = d.of('yuju')[0]; if (y) { put(y, bx(-425), 720); stay(y, 9); } if (e) put(e, bx(1040), 748);
      return { steps: [[1.6, () => u && !u.held && u.say(['유주야, 왔구나!', '히히!'], { again: 0 })], [2.7, () => { if (!u || u.busy) return; u.pausedMind = false; u.walk(bx(12), f => d.leap(f, mid() - 150), 776); }], [9, () => { if (g) g.lookAt = null; }]], at: [bx(12), mid() - 170] };
    },
  },
  // 셋이서 욕조 안에서 쿨쿨. 하나를 깨우면 차례로 일어나요
  tubnap: {
    go(d) {
      W.hour = 6.9; fill(132, 14); const L = d.small(3, 330); napTub(L); d.ducks(2); const w = d.wakeAll(L); return { ...w, max: 240 };
    },
  },
  // 친구들이 커다란 비눗방울 속에 둥둥
  bubbles: {
    go(d) {
      fill(110, 10); const L = [...d.small(4, 300), ...d.free(4)].slice(0, 4), v = W.cam.x; L.forEach((f, i) => { const r = f.h * .6, x = clamp(v + W.vw * [.15, .385, .62, .855][i], v + r + 14, v + W.vw - r - 14), y = Math.max(r + 16, [400, 200, 380, 190][i]), b = W.add(new Bubble(x, y, r)); b.r = b.R; put(f, x, 750); f.s.set(x, y); f.syncXY(); b.capture(f); b.life = 26 + i * 5; }); for (let i = 0, n = 0; i < 40 && n < 9; i++) { const x = bx(rnd(-460, 740)), y = rnd(160, 560), R = rnd(24, 56); if (L.some(f => Math.hypot(f.inBub.x - x, f.inBub.y - y) < f.inBub.R + R + 12)) continue; W.add(new Bubble(x, y, R)).life = rnd(12, 30); n++; }
      return { max: 40 };
    },
  },
  // 병아리는 엄청 크고 코끼리는 조그맣게
  sizes: {
    ids: ['chick', 'elephant'], go(d) {
      const [c, e] = d.of('chick', 'elephant'); fill(110, 8); if (c) { d.sized(c, 1.7, 80); put(c, bx(-330), 740); stay(c, 14); } if (e) { d.sized(e, .5, 80); put(e, bx(-110), 762); stay(e, 14); } if (c && e) { c.lookAt = e; e.lookAt = c; }
      return { steps: [[2, () => e && e.cry(.8)], [3.2, () => c && c.cry(.9)], [6, () => { if (c) c.lookAt = null; if (e) e.lookAt = null; }]] };
    },
  },
  // 욕조 뒤에 숨은 친구들. 귀만 쏙쏙. 톡하면 까꿍, 안 찾아 주면 스스로 나와요
  hide: {
    go(d) {
      fill(100, 6); const rim = W.P.bath.water.mouth, L = d.small(3, 316), at = [-215, 10, 225]; L.forEach((f, i) => { const y = rim + f.h - 112; put(f, mid() + at[i], y); f.z = f.lane = Math.min(y, 690); f.s.stand(f.x, y); f.hid = { y, t: 7 + i * 3.2, k: -i * .9 }; stay(f, 60); });
      const out = (f, me) => { if (!f.hid) return; f.hid = null; f.pausedMind = false; if (f.mode !== 'free') return; f.s.squash(-300); f.launch(rnd(-60, 60), -880); W.after(.36, () => { if (f.mode === 'free') { f.lane = f.z = rnd(754, 774); } }, f); S.play('whee', { x: f.x, v: .5, p: f.low }); f.laugh(true); if (me) W.after(.6, () => V.say([`까꿍! ${J(f.name, '을')} 찾았어요!`, '까꿍!'], { again: 0, gap: 0 }), f); };
      return { max: 24, touch: f => f.hid && out(f, true), tick(dt) { for (const f of L) if (f.hid && f.mode === 'free') { const h = f.hid; h.t -= dt; h.k += dt; const y = h.y - 13 + 13 * Math.cos(Math.max(0, h.k) * 1.7); f.lane = f.z = y; if (h.t < 0) { f.say('나도 숨을게!', { again: 0 }); out(f); } else if (chance(dt * .16)) { f.s.wobble(260); S.play('giggle', { x: f.x, v: .25, p: f.low }); } } } };
    },
  },
  // 눈 범벅이 된 친구들이 덜덜 떨며 따뜻한 욕조 앞에
  snowed: {
    need: () => Sky.winter, go(d) {
      fill(140, 12); Sky.snowfall(true, 60); const L = d.free(4); [-420, -262, -104].forEach((x, i) => { const f = L[i]; if (!f) return; frost(f); put(f, bx(x), 744 + i * 9); stay(f, 30); f.lookAt = { x: mid(), y: 560 }; f.iceT = rnd(.4, 1.6); });
      return { max: 32, end() { for (const f of L) f.lookAt = null; }, tick(dt) { for (const f of L.slice(0, 3)) if (f.mode === 'free' && f.skin.much('snow') > .1 && (f.iceT -= dt) < 0) { f.iceT = rnd(1.4, 2.6); f.shut = .4; for (let k = 0; k < 7; k++) W.after(k * .055, () => { if (f.mode === 'free') f.s.wobble(k % 2 ? 190 : -190); }, f); } if (chance(dt * 5)) FX.add({ k: K.puff, x: mid() + rnd(-240, 240), y: water().y - 10, vx: rnd(-10, 10), vy: -50, s0: 26, s1: 86, life: 1.8, c: [1, 1, 1], a: .30, fin: .3, fout: .6 }); } };
    },
  },
  // 수도를 안 잠가서 물이 찰랑찰랑 넘쳐요. 바닥도 미끌, 오리가 둥둥
  flood: {
    go(d) {
      const p = W.P.bath, w = water(); fill(w.max, 20); p.spill = .85; p.faucet.turn(true); d.ducks(4); const L = d.free(4); if (L[0]) soak(L[0], 120); if (L[1]) stay(put(L[1], bx(-330), 748), 4.2); if (L[2]) stay(put(L[2], bx(-120), 758), 2.8); return { max: 46, steps: [[2.4, () => L[2] && idle(L[2]) && L[2].walk(bx(560), null, 766)], [3.9, () => L[1] && idle(L[1]) && L[1].walk(bx(190), null, 762)]], at: [bx(190), bx(560)], end() { if (p.faucet.open) p.faucet.turn(false); } };
    },
  },
  // 온몸이 물감투성이인 친구들과 무지개 욕조
  paint: {
    go(d) {
      const w = water(); fill(140, 4); for (let i = 0; i < 12; i++) w.dye(lerp(w.x0 + 30, w.x1 - 30, (i + .5) / 12), w.y + rnd(20, 110), 52, HUES[i % 7], .9); const L = d.free(5), at = [-430, -290, -150]; L.slice(0, 3).forEach((f, i) => { dye(f, HUES[i * 2 % 7]); for (let k = 0; k < 6; k++) f.skin.put('paint', rnd(.1, .9), rnd(.2, .95), .09, 1, HUES[(i * 2 + 3) % 7]); put(f, bx(at[i]), 742 + i * 10); stay(f, 16); }); if (L[3]) { dye(L[3], HUES[5]); soak(L[3], 90); } return { max: 30 };
    },
  },
  // 거북이 위에 다람쥐, 다람쥐 위에 병아리. 건드리면 와르르
  tower: {
    ids: ['turtle', 'squirrel', 'chick'], go(d) {
      fill(110, 10); const L = d.of('turtle', 'squirrel', 'chick').filter(Boolean); if (!L.length) return { max: 0 }; let y = 752, on = true; L.forEach((f, i) => { put(f, bx(-128), 760, y); stay(f, 40); const q = L[i - 1]; if (q) { q.top.x0 = f.s.cx - 60; q.top.x1 = f.s.cx + 60; f.sup = q.top; f.onTop = f.stk = q; q.holds = true; } y = f.s.at(.5, .06, {}).y + 2; });
      const fall = () => { on = false; for (const q of L) { q.stk = null; q.holds = false; } };   // stk·holds가 있는 동안은 위아래 친구가 서로 안 밀어내고, 살짝 튀어 올라도 머리로 받쳐 줘요(그 틈에 켜자마자 무너졌어요)
      return { max: 40, end: fall, touch: f => { if (!L.includes(f)) return; fall(); for (const q of L) d.free1(q); }, tick(dt) {
        if (on) for (const f of L) { const q = f.stk; if (!q) continue; const x = q.s.cx - f.s.cx; if (f.mode !== 'free' || Math.abs(x) > 130 || f.s.cy > q.s.cy - 60) { fall(); break; } f.s.setV(f.s.vcx * Math.exp(-6 * dt) + x * 14 * dt, Math.max(f.s.vcy, -90)); }   // 만지기 전까지는 가운데로 살살 붙잡아 줘요
        const f = on && chance(dt * .5) && pick(L); if (!f || f.mode !== 'free') return; f.s.wobble(rnd(-160, 160)); if (chance(.4)) f.laugh(); } };
    },
  },
  // 오리들이 줄지어 통통통 걸어와 욕조로 퐁당퐁당
  ducks: {
    go(d) {
      fill(130, 8); const L = []; for (let i = 0; i < 6; i++) { const q = W.add(new Duck({ x: bx(-190 - i * 98), y: 756, lane: 756, w: 78, h: 74 })); q.temp = true; q.st = .3 + i * .22; L.push(q); } const e = d.free(2); if (e[0]) put(e[0], bx(-108), 728); if (e[1]) soak(e[1], 170); const go = mid() - 330;
      return { max: 30, tick(dt) { for (const q of L) { if (q.dead || q.held || q.ins || q.inW || q.gone) continue; if (q.ptr) { q.gone = true; continue; } if (!q.on) continue; q.st -= dt; if (q.st > 0) continue; q.st = .30; if (q.x < go - 40) { q.vx = 215; q.vy = -330; q.boing(3); q.sleep = 0; if (chance(.4)) S.play('squeak', { x: q.x, v: .3, p: rnd(1.1, 1.3) }); } else { q.gone = true; q.vx = 330; q.vy = -1330; q.vr = 5; q.sleep = 0; S.play('squeak', { x: q.x, v: .6, p: 1.25 }); } } } };
    },
  },
  // 다 같이 진흙 파티를 하고 왔어요. 거품 욕조가 기다려요
  mudall: {
    ids: ['pig'], go(d) {
      fill(140, 40); const g = d.of('pig')[0], L = [g, ...d.free(5).filter(f => f !== g)].filter(Boolean).slice(0, 4), at = [-112, -262, -418, 640]; L.forEach((f, i) => { grime(f, 58); put(f, bx(at[i]), row(f, bx(at[i]))); stay(f, 18); }); return { max: 26, steps: [[2.4, () => { const f = L.find(idle2); if (f) f.shakeOff(); }], [4.4, () => { const f = L.slice().reverse().find(idle2); if (f) { f.toGlass(); } }]] };
    },
  },
  // 다 같이 욕조 앞에서 겹쳐 자고 있어요
  nappile: {
    go(d) {
      W.hour = 6.9; fill(90, 0); const L = d.small(5, 340); napRow(L.slice(3), bx(230), bx(690), 718); napRow(L.slice(0, 3), bx(130), bx(770), 774); return { ...d.wakeAll(L), max: 240 };
    },
  },
  // 화면 유리가 뿌옇게 김이 서려 있어요. 문질러 닦으면 친구들이 까꿍
  fog: {
    go(d) {
      fill(150, 30); const L = d.free(4), at = [-360, -130, 560]; L.slice(0, 3).forEach((f, i) => { put(f, bx(at[i]), 774); stay(f, 26); }); let done = false; return { max: 40, late() { for (let i = 0; i < 26 && Glass.fogMuch() < .74; i++) Glass.steam(.42); Glass.ft = 34; }, tick() { if (done || Glass.fogMuch() > .34) return; done = true; for (const f of L) if (idle2(f)) { f.pausedMind = false; f.hop(0, 1.3); W.after(rnd(.1, .5), () => f.laugh(true), f); } if (L[0]) L[0].say(['유주야, 왔구나!', '유주야! 또 만났네!'], { again: 0 }); } };
    },
  },
  // 켜자마자 친구가 화면 유리로 날아와 철퍽! 진흙·눈·거품 자국이 남아요
  glass: {
    go(d) {
      fill(120, 16); const L = d.free(4), at = [-380, -130, 0]; L.slice(0, 2).forEach((f, i) => { put(f, bx(at[i]), 750); stay(f, 14); }); if (L[0]) grime(L[0], 60); if (L[1]) (Sky.winter ? frost : grime)(L[1]); if (L[2]) { soak(L[2], 60); foamHat(L[2]); } return { max: 16, steps: [[1.1, () => L[0] && !L[0].busy && L[0].toGlass()], [4.4, () => L[1] && !L[1].busy && L[1].toGlass()]] };
    },
  },
  // 어젯밤 침실에서 재운 친구들이 그대로 자고 있어요
  bedmorning: {
    w: 0, go(d) { cut('bed'); W.hour = 7; const L = W.friends.filter(f => f.mode === 'sleep'); return { ...d.wakeAll(L), max: 300 }; },
  },
  // 어제 심은 것이 밤새 다 자라 열매가 주렁주렁. 친구들이 창가를 올려다보며 폴짝폴짝
  fruit: {
    need: () => Plants.L.some(q => q.key === 'bath' && q.ripe), go(d) {
      fill(110, 8); const q = Plants.L.find(q => q.key === 'bath'), L = d.free(4).slice(0, 3), at = [-128, 14, 150]; if (!q.ripe) q.sow(q.id || 'lolly', 1, true); L.forEach((f, i) => { put(f, q.x + at[i], 752 + i % 2 * 16); stay(f, 26); f.lookAt = q; f.st = 1.2 + i * .5; }); let n = 0;
      return { max: 24, touch: f => { f.lookAt = null; }, tick(dt) { if (!q.ripe) { for (const f of L) if (f.lookAt === q) d.free1(f); return; } for (const f of L) { if (f.lookAt !== q || !idle2(f) || (f.st -= dt) > 0) continue; f.st = rnd(1.1, 1.9); f.hop(0, 1.5); if (++n > 9) { n = 3; const r = q.fr.find(r => r.on); if (r) { f.launch(0, -1050); q.fall(r.i); f.laugh(true); } } } }, end() { for (const f of L) if (f.lookAt === q) f.lookAt = null; } };
    },
  },
  // 기차를 타고 친구들이 도착해요
  train: {   // 셋은 아직 안 온 것으로 하고: 빈 철길 → 뿌뿌! 눈 터널에서 칙칙폭폭 → 역에 서서 차례로 폴짝. 남은 둘은 비켜서서 눈으로 따라가요
    need: () => !!(W.P.yard && W.P.yard.def.arrived),
    go(d) {
      cut('yard'); const p = W.P.yard, t = p.T && p.T.train, L = d.free(3), ids = L.map(f => f.id), R = d.free(2), at = [900, 1090], eye = { x: p.X(520), y: 600 }; for (const f of L) W.remove(f);
      R.sort((a, b) => a.w - b.w).forEach((f, i) => { put(f, p.X(at[i]), 736 + i * 24); stay(f, 11); f.lookAt = eye; });
      let k = 0; for (const f of d.pool) if (!R.includes(f) && !L.includes(f) && f.mode === 'free' && f.x < p.X(1330)) put(f, bx(120 + k++ * 210), 740 + k % 2 * 24);   // 철길과 터널 앞은 비워 둬요
      if (t && t.st === 'home') { t.hold(true); t.st = 'far'; t.T = 0; t.tv = 0; }
      return { max: 24, solo: true, steps: [[.7, () => Dir.arrived(ids)], [1.3, () => R[0] && R[0].say(['저기 온다!', '칙칙폭폭! 안녕!', '나도 구경할래!'], { again: 0 })]], touch: f => { f.lookAt = null; }, end() { for (const f of R) if (f.lookAt === eye) f.lookAt = null; }, tick() { if (t && t.loco && t.st !== 'far') { eye.x = t.loco.x; eye.y = 640; } } };
    },
  },
};
const ORDER = ['fruit', 'tubnap', 'bubbles', 'sizes', 'mudall', 'hide', 'train', 'ducks', 'fog', 'paint', 'tower', 'flood', 'snowed', 'glass', 'nappile'], idle2 = f => f && f.mode === 'free' && !f.held && !f.slot && !f.air;

// ---------- 노는 중에 저절로 생기는 작은 일 ---------- L: 화면에 보이면서 쉬고 있는 친구들. 했으면 true
export const SM = {
  // 옆방 친구가 화면 끝에서 빼꼼
  peek(d, L) { const f = pick(W.friends.filter(f => cool(f) && !W.seen(f.s.cx, 60))); if (!f || W.cam.to || L.length > 5) return false; const s = chance(.5) ? 1 : -1, e = s > 0 ? W.cam.x + W.vw : W.cam.x; if (e + s * 200 < 60 || e + s * 200 > W.len - 60) return false; const p = W.placeAt(e), b = p.bandAt ? p.bandAt(e) : p.band; put(f, e + s * (f.w * .5 + 40), rnd(b[0] + 6, b[1])); f.walk(e - s * 96, f => { stay(f, 7); f.say(['유주야! 나랑 놀자!', '같이 놀자! 나도 왔어!', '유주야! 또 만났네!'], { again: 40 }) || f.cry(.6); f.hop(0, 1.1); f.lookAt = { x: W.cam.x + W.vw / 2, y: 420 }; W.after(4, () => { f.lookAt = null; }, f); }); return true; },
  bubbles(d) { const s = chance(.5) ? 1 : -1, x = s > 0 ? W.cam.x - 40 : W.cam.x + W.vw + 40; for (let i = 0; i < 7; i++) W.after(i * .45, () => { const b = W.add(new Bubble(x, rnd(260, 560), rnd(28, 62), s * rnd(90, 190), -20)); b.life = 15; }); return true; },
  trick(d, L) { const f = pick(L); if (!f) return false; f.trick(); return true; },
  // 밖에서 놀다 온 친구: 눈이나 진흙을 묻히고 왼쪽에서 들어와요
  dirty(d) { if (!W.P.yard || !['bath', 'yard'].includes(W.here().id)) return false; const f = pick(W.friends.filter(f => cool(f) && f.mud < .05 && !W.seen(f.s.cx, 60))); if (!f || W.friends.filter(f => f.mud > .12 && inView(f)).length > 1) return false; const x = W.cam.x - f.w * .5 - 30; if (x < 60) return false; (chance(Sky.winter ? .3 : 0) ? frost : grime)(f, 48); put(f, x, 752); f.walk(W.cam.x + rnd(190, 330), f => { stay(f, 8); f.shakeOff(); W.after(1.1, () => f.say(['히히, 장난이야!', '히히!'], { again: 20 }), f); }); return true; },
  // 꾸벅꾸벅 졸다가 그 자리에서 쿨쿨
  nap(d, L) { const f = pick(L.filter(f => f.id !== 'yuju' && !blind(f.s.cx))); if (!f || W.friends.filter(f => f.mode === 'sleep' && inView(f)).length) return false; stay(f, 8); let n = 0; const go = () => { if (!idle2(f) || f.calm > W.t) { f.pausedMind = false; return; } if (n++ < 3) { f.shut = .8; f.s.pose.bend = .12; f.s.wobble(n % 2 ? 130 : -130); W.after(1.1, go, f); } else f.sleep(); }; go(); return true; },
  sneeze(d, L) { const f = pick(L); if (!f) return false; f.sneeze(); return true; },
  hiccup(d, L) { const f = pick(L); if (!f) return false; f.hiccup(); W.after(3.2, () => idle2(f) && f.hiccup(), f); return true; },
  // 음악에 맞춰 다 같이 둠칫둠칫
  dance(d) { const ok = f => !f.dead && (f.mode === 'free' || f.mode === 'slot'), L = W.friends.filter(f => inView(f) && (f.mode === 'free' || f.mode === 'slot') && !f.held && !f.air && f.mode !== 'sleep'); if (L.length < 3) return false; for (let i = 0; i < 12; i++) W.after(i * .46, () => { for (const f of L) if (ok(f)) { f.s.squash(i % 2 ? 210 : -150); f.s.wobble(i % 4 < 2 ? 150 : -150); f.shut = i % 4 ? 0 : .3; } const f = i % 4 === 0 && pick(L.filter(ok)); if (f) { const q = f.pt('f', {}); FX.add({ k: K.heart, x: q.x, y: q.y - 40, vy: -70, s0: 14, s1: 30, life: 1, c: [1, .55, .7] }); } }); for (const f of L) stay(f, 5.6); W.after(1, () => { const f = pick(L.filter(ok)); if (f) f.laugh(); }); return true; },
  // 두 친구가 다가가 뽀뽀
  kiss(d, L) { if (L.length < 2) return false; const a = pick(L), b = L.filter(f => f !== a && Math.abs(f.x - a.x) < 620).sort((p, q) => Math.abs(p.x - a.x) - Math.abs(q.x - a.x))[0]; if (!b) return false; stay(b, 6); b.lookAt = a; a.walk(b.x + Math.sign(a.x - b.x || 1) * (a.w + b.w) * .36, a => { if (b.mode !== 'free' || Math.abs(a.x - b.x) > (a.w + b.w) * .6) { b.lookAt = null; b.pausedMind = false; return; } a.shut = b.shut = 1.2; W.after(.35, () => { if (b.dead || a.mode !== 'free' || b.mode !== 'free' || Math.abs(a.x - b.x) > (a.w + b.w) * .6) { if (b.lookAt === a) d.free1(b); return; } const x = (a.x + b.x) / 2, y = Math.min(a.pt('m', {}).y, b.pt('m', {}).y); S.play('kiss', { x, v: .8 }); FX.hearts(x, y - 20, 6); for (const f of [a, b]) { f.skin.tint = [1, .55, .6, .4]; f.s.wobble(200); } smudge(a, b); W.after(1, () => { if (b.lookAt === a) d.free1(b); }, b); }, a); }, b.lane); return true; },
  // 스스로 욕조에 풍덩
  splash(d, L) { if (W.here().id !== 'bath' || water().off || tub().list.length > 1) return false; const f = L.filter(f => f.c.hate !== 'water').sort((a, b) => b.mud - a.mud)[0]; if (!f) return false; const s = f.x < mid() ? -1 : 1; f.walk(mid() + s * 420, f => d.leap(f, mid() + s * 140), 776); return true; },
  // 혼자 노는 오리
  duck() { const s = chance(.5) ? 1 : -1, x = s > 0 ? W.cam.x - 50 : W.cam.x + W.vw + 50; if (x < 60 || x > W.len - 60) return false; const p = W.placeAt(x), q = W.add(new Duck({ x, y: 762, lane: 762, w: 84, h: 80, flip: s > 0 })); q.temp = true; let n = 0; const go = () => { if (q.dead || q.held || q.ins || q.ptr || n++ > 13) { if (n > 13) q.temp = 2; return; } q.vx = s * 190; q.vy = -310; q.sleep = 0; q.boing(3); if (n % 3 === 0) S.play('squeak', { x: q.x, v: .35, p: 1.2 }); W.after(.42, go, q); }; go(); return true; },
  // 친구 위로 친구가 폴짝
  tower(d, L) { const a = L.slice().sort((p, q) => p.c.wt - q.c.wt)[0], b = L.filter(f => f !== a && f.h < 330 && Math.abs(f.x - a.x) < 520 && Math.abs(f.x - a.x) > 120)[0]; if (!a || !b) return false; stay(b, 9); d.leap(a, b.x, b.headY - a.h * .5, 90); W.after(.9, () => { if (a.onTop === b) { stay(a, 6); a.laugh(true); } }, a); return true; },
  // 옆방에서 물건이 데굴데굴: 부엌에서는 먹을 것, 침실에서는 공, 마당에서는 눈덩이, 욕실에서는 오리. 저쪽에 뭐가 있을까?
  roll() {
    const Q = [1, -1].map(s => ({ s, e: s > 0 ? W.cam.x + W.vw : W.cam.x })).filter(q => q.e + q.s * 200 > 80 && q.e + q.s * 200 < W.len - 80); if (!Q.length || W.cam.to) return false; const { s, e } = pick(Q), x = e + s * 80, y = rnd(748, 770);
    const G = { kit: ['./foods.js', m => m.makeFood(pick(['melon', 'cookie', 'corn', 'goguma', 'lolly']), x, y - 20, { lane: y })], yard: ['./yard_snow.js', m => W.add(new m.Ball({ x, y, lane: y, R: 46 }))], bed: ['./toys.js', m => { const b = m.toysOut('ball').find(t => !t.held && !W.seen(t.x, 60)); if (!b) return m.makeToy('ball', x, y - 20, { lane: y }); b.x = x; b.y = y - 20; b.lane = b.z = y; return b; }] }[W.placeAt(e + s * 320).id];
    const go = t => { if (!t || t.dead) return; t.on = false; t.sleep = 0; t.vx = -s * rnd(440, 580); t.vy = -430; S.play('boing', { x: e, v: .35 }); const f = W.friends.filter(f => idle(f) && inView(f)).sort((a, b) => Math.abs(a.x - e) - Math.abs(b.x - e))[0]; if (f) { f.lookAt = t; W.after(.5, () => { f.hop(0, 1.1); f.cry(.4); }, f); W.after(3.4, () => { if (f.lookAt === t) f.lookAt = null; }, f); } };
    if (G) import(G[0]).then(G[1]).then(go).catch(e => console.warn('굴러 들어오지 못함', e)); else go(W.add(new Duck({ x, y, lane: y, w: 84, h: 80, flip: s < 0 }))); return true;
  },
  // 옆방으로 이끄는 친구: 화면 끝까지 가서 돌아보며 폴짝폴짝, 그러고는 옆방으로 쏙. 오늘 아직 안 간 방이 있으면 그쪽으로. 부르는 동안(d.ld) 짧게 톡하면 화면도 같이 가요
  lead(d, L) {
    const c = W.cam.x + W.vw / 2, side = f => f.s.cx > c ? 1 : -1, D = [1, -1].filter(s => { const x = c + s * (W.vw / 2 + 380); return x > 140 && x < W.len - 140; }), N = D.filter(s => d.unseen(s)), Q = N.length ? N : D;
    let F = L; if (N.length && !L.length) F = W.friends.filter(f => idle(f) && inView(f) && !f.ptr && W.t - (f.tchT || -99) > 20); const f = pick(F.filter(f => Q.includes(side(f)))) || (N.length ? pick(F) : null); if (!f) return false; const s = Q.includes(side(f)) ? side(f) : Q[0], e = c + s * W.vw / 2; let n = 0;
    const go = () => { if (f.ptr) { W.after(.3, go, f); return; } if (!idle2(f) || !f.stayT) return; if (n++ < 4) { f.hop(0, 1.15); W.after(.7, go, f); return; } d.free1(f); f.walk(e + s * 380, f => f.hop(0, 1)); };
    f.walk(e - s * 120, f => { stay(f, 6); d.ld = { f, s, e, t: W.t + 7 }; f.lookAt = { x: c, y: 430 }; if (!f.say(['같이 놀자! 나도 왔어!', '우리 저기 가 볼까?', '유주야! 나랑 놀자!'], { again: 30 })) f.cry(.6); go(); }); return true;
  },
  // 창가에 열린 열매를 폴짝 뛰어서 따기
  pluck(d, L) { const q = Plants.ripe(-90)[0], f = q && pick(L.filter(f => Math.abs(f.x - q.x) < 700)); if (!f) return false; f.walk(q.x + rnd(-20, 20), f => { stay(f, 6); f.lookAt = q; let n = 0; const go = () => { if (!idle2(f) || !f.stayT) return; if (n++ < 2) { f.hop(0, 1.4); W.after(.8, go, f); return; } const r = q.fr.find(r => r.on); if (!r) { d.free1(f); return; } f.launch(0, -1150); S.play('whee', { x: f.x, v: .4, p: f.low }); W.after(.32, () => { if (r.on) q.fall(r.i); f.laugh(true); }, f); W.after(2, () => d.free1(f), f); }; W.after(.5, go, f); }, 756); return true; },
  // 눈이 펑펑
  snow() { if (!Sky.winter || Sky.snowTo) return false; Sky.snowfall(true, 45); return true; },
};

export const Dir = {
  t: { soak, napTub, put, fill, grime },   // 시험용
  game: null, A: null, idleT: 0, say: 0, seed: 0, met: {}, been: {}, fond: {}, ev: [], days: 0, sc: null, smT: 34, last: [],
  async start(game, o) {
    this.game = game; this.o = o; Plants.init(); this.idleT = rnd(18, 26); this.smT = rnd(36, 50); this.day = new Date().toDateString(); let h = 0; for (const c of this.day) h = (h * 31 + c.charCodeAt(0)) >>> 0; this.seed = h;
    // 누가 만져 주면 붙잡아 둔 마음을 놓아 주고, 유주가 좋아하는 친구를 세어 둬요
    W.on('down', (p, t) => { if (!t || !t.isFriend) return; if (t.stayT && !(this.ld && this.ld.f === t)) this.free1(t); if (this.sc && this.sc.touch) this.sc.touch(t); });
    W.on('tap', (t, p) => { const q = this.ld; if (!q || q.f !== t || p.t > .5 || W.cam.to) return; this.ld = null; this.free1(t); if (W.step(q.s, t)) W.after(.4, () => { if (!t.held && !t.slot) t.walk([300, 420, 180, 540].map(d => q.e + q.s * d).find(x => !blind(x)) || q.e + q.s * 300, f => f.hop(0, 1.1)); }, t); });   // 부르는 친구를 톡: 같이 옆방으로
    W.on('pick', f => { this.fond[f.id] = Math.min(9999, (this.fond[f.id] || 0) + 1); if (f.hid) f.hid = null; f.lookAt = null; });
    W.on('wake', f => { if (this.sc && this.sc.wake) this.sc.wake(f); });
    // 유리에 부딪히면 몸에 묻은 것이 유리에 남아요
    W.on('glass', (f, x, y, mud) => { const u = (x - W.cam.x), sn = f.skin.much('snow'), fo = f.foam, r = f.w * .42; if (mud > .10) Glass.splat(u + rnd(-20, 20), y - 20, { c: f.skin.lastC, r: clamp(r * (.6 + mud), 70, 150) }); if (sn > .12) Glass.splat(u, y - 40, { c: [.95, .98, 1], r: clamp(r, 70, 130), a: .9, drip: 1, snd: 'snowhit' }); if (fo > .08 || f.suds.length > 3) { for (let i = 0; i < 4; i++) Glass.splat(u + rnd(-150, 150), y + rnd(-130, 100), { c: [1, 1, 1], r: rnd(34, 62), a: .8, drip: 0, snd: 'foampop' }); } else if (f.skin.much('wet') > .12) Glass.drops(8); });
    // 빈 곳을 톡: 바닥이면 친구가 그리로 폴짝폴짝 오고, 벽이면 방마다 다른 것이 퐁(벽 전체가 실로폰)
    W.on('tapEmpty', (x, y) => { const pl = W.placeAt(x); if (pl.def.on && pl.def.on.tapEmpty) return; const b = pl.bandAt ? pl.bandAt(x) : pl.band; W.gaze = { x, y, t: W.t }; if (y > b[0] - 56) { this.come(x, clamp(y, b[0], b[1])); FX.dust(x, y, .4); return; } const n = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21][clamp((1 - y / 640) * 10 | 0, 0, 9)], c = HUES[n % 7]; S.tone(330 * Math.pow(2, n / 12), { v: .16, rev: .3, ...(pl.id === 'kit' ? { len: .34, parts: [[1, 1, 'triangle'], [2.76, .34, 'sine'], [5.4, .12, 'sine']] } : pl.id === 'bed' ? { len: 1.1, parts: [[1, 1, 'sine'], [2, .22, 'sine'], [4, .06, 'sine']] } : { len: .7, parts: [[1, 1, 'sine'], [4, .16, 'sine']] }) });   // 부엌은 나무 실로폰, 침실은 자장가 종처럼
     
      if (pl.id === 'bath') { const q = W.add(new Bubble(x, y, rnd(18, 40))); q.life = 9; q.vy = -30; } else if (pl.id === 'bed') { FX.add({ k: K.star, x, y, s0: 14, s1: 40, life: 12, c: [1, .93, .5], a: .95, fin: .02, fout: .3, rot: rnd(6) }); FX.sparkle(x, y, 4, 40); } else if (pl.id === 'kit') { FX.poof(x, y, .7, [1, .98, .92]); FX.add({ k: K.heart, x, y, vy: -50, s0: 10, s1: 34, life: 1.4, c }); } else { FX.sparkle(x, y, 6, 50); FX.add({ k: K.star, x, y, vy: -40, s0: 10, s1: 36, life: 1, c }); } });
    // 새 방에 가면 거기 있던 친구가 돌아보고 반겨요
    W.on('go', q => { if (!W.ask) this.ready(q.x); });
    W.on('arrive', () => { if (W.ask) return; this.stgT = Math.min(this.stgT || 0, .1); if (this.nap || W.t - (this.grT || -9) < 5) return; this.grT = W.t; const c = W.cam.x + W.vw / 2; W.friends.filter(f => cool(f) && inView(f)).sort((a, b) => Math.abs(a.x - c) - Math.abs(b.x - c)).slice(0, 2).forEach((f, i) => W.after(.1 + i * .35, () => { if (!idle(f)) return; f.lookAt = { x: c, y: 430 }; f.hop(0, 1.2); if (!i) f.cry(.5); W.after(1.8, () => { f.lookAt = null; }, f); }, f)); });
    // 유주가 낸 시끄러운 소리는 자는 친구 귀에도 들려요(악기는 noise로 알려 와요)
    S.heard = (n, q) => { if (q.x !== undefined && NOISY.test(n) && S.near(q.x)) this.din(q.x, q.v === undefined ? 1 : q.v); }; W.on('noise', (x, v) => this.din(x, v));
    // 유주를 어디 앉히면 친구들이 하나둘 옆으로 모여요
    W.on('sit', (f, q) => { if (W.ask || f.id !== 'yuju' || W.t - (this.sitT || -99) < 20) return; this.sitT = W.t; const L = W.friends.filter(g => g !== f && idle(g) && Math.abs(g.x - f.x) < 900).slice(0, 3); L.forEach((g, i) => W.after(.7 + i * .8, () => { if (idle(g) && f.slot === q) g.walk(f.x + (i % 2 ? 1 : -1) * (f.w * .7 + 90 + i * 40), g => { g.lookAt = f; g.love(); W.after(2.5, () => { g.lookAt = null; }, g); }); }, g)); });
  },
  rand(n) { this.seed = (this.seed * 1103515245 + 12345) >>> 0; return (this.seed >>> 8) % n; },
  save() { return { day: this.day, met: this.met, fond: this.fond, guest: this.guest, ev: this.ev.slice(-40), days: this.days, been: this.been, pl: Plants.save(), ask: W.ask ? W.ask.save() : this.askD }; },
  // 오늘 아직 안 가 본 방이 있는지(s: 그쪽으로만)
  unseen(s) { const h = W.here(); return W.places.some(p => p !== h && this.been[p.id] !== this.day && (!s || (p.x - h.x) * s > 0)); },
  // 바닥을 톡한 곳으로 친구 부르기: 방금 놀던 친구가 먼저, 없으면 가장 가까운 친구
  come(x, lane) { const ok = f => f.mode === 'free' && !(W.ask && f === W.ask.star) && !f.slot && !f.hide && !f.air && !(f.down2 > W.t) && !f.hid, l = W.ask ? null : W.lead; let f = l && ok(l) && Math.abs(l.x - x) < 700 ? l : null; if (!f) f = W.friends.filter(ok).filter(f => Math.abs(f.x - x) < 900).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0]; if (!f) return; this.free1(f); f.calm = W.t + 12; if (Math.abs(f.x - x) < 40) { f.hop(0, 1.2); f.laugh(); return; } f.walk(x, f => { f.hop(0, 1); f.lookAt = null; if (chance(.4)) f.cry(.6); else f.laugh(); }, lane); },
  // 자는 친구 곁이 시끄러우면 꿈틀, 부스스, 번쩍. 잠깐 조용하면 다시 깊이 잠들어요. 떠들던 친구는 '앗' 하고 자는 친구를 돌아봐요
  din(x, v) {
    if (this.nap) return; const same = W.t - (this.dinT || -9) < .25, o = same ? this.dinV : 0; if (v <= o) return; if (!same) this.dinT = W.t; this.dinV = v; v -= o; const l = W.lead, by = l && l.mode !== 'sleep' && Math.abs(l.s.cx - x) < 240 ? l : null, hard = W.night > .55 ? 1.5 : 1;
    for (const f of W.friends) {
      const d = Math.abs(f.s.cx - x); if (f.mode !== 'sleep' || f.ptr || f.hide || d > 640 || W.t - (f.tchT || -9) < .7) continue; const n = f.din = Math.max(0, (f.din || 0) - (W.t - (f.dinT || 0)) * .15) + v * (1 - d / 820); f.dinT = W.t;
      const k = n > 2.9 * hard ? 3 : n > 1.6 * hard ? 2 : n > .55 * hard ? 1 : 0; if (!k || !f.stir(k, by || { x, y: 600 })) continue; if (k > 2) f.din = 0; if (by && !by.lookAt) W.after(.3, () => { by.lookAt = f; by.gape(.25, 1.3); by.shut = k > 1 ? .3 : 0; W.after(1.3, () => { if (by.lookAt === f) by.lookAt = null; }, by); }, by);
    }
  },
  // ---- 붙잡아 두기·모으기 ----
  free1(f) { f.stayT = 0; f.pausedMind = false; f.lookAt = null; if (f.tNext > 3) f.tNext = 1.5; },
  of(...ids) { return ids.map(id => { const f = W.friends.find(f => f.id === id); if (f) f.used = true; return f; }); },
  free(n) { return this.pool.filter(f => f.mode === 'free' && !f.slot && !f.used).slice(0, n).map(f => (f.used = true, f)); },
  small(n, h) { return this.pool.filter(f => f.mode === 'free' && !f.slot && !f.used && f.h < h).slice(0, n).map(f => (f.used = true, f)); },
  ducks(n) { const w = water(); for (let i = 0; i < n; i++) { const q = W.add(new Duck({ x: rnd(w.x0 + 60, w.x1 - 60), y: w.y + 6, lane: 760, w: 80, h: 76 })); q.temp = true; q.ins = w; } },
  // 잠깐만 크거나 작게
  sized(f, k, t) { f.grow(k); f.applySize(k); f.effect('sized', { dur: t, end: f => { if (f.dead) return; f.grow(1); S.play(k > 1 ? 'shrink' : 'grow', { x: f.x, v: .6 }); FX.poof(f.s.cx, f.s.cy, 1); f.laugh(true); } }); },
  // 하나가 깨면 옆 친구들도 차례로 깨고, 창밖이 환해져요
  wakeAll(L) { let on = false; for (const f of L) f.napAt = 1; return { wake: f => { if (on || !L.includes(f)) return; on = true; W.hourTo = 9.6; V.say([`좋은 아침, ${f.name}!`, '좋은 아침!'], { again: 0, gap: 0 }); L.filter(g => g !== f).sort((a, b) => Math.abs(a.x - f.x) - Math.abs(b.x - f.x)).forEach((g, i) => W.after(1.1 + i * .75, () => { if (g.mode === 'sleep') { g.wake(); if (g.slot) g.s.squash(-300); else g.hop(0, 1); } }, g)); } }; },
  // 포물선으로 뛰어들기. (x,y): 몸 가운데가 내려올 자리(기본은 욕조 입구)
  leap(f, x, y, up = 150) { if (f.busy || f.air) return false; if (y === undefined) y = water().mouth - f.h * .12; const s = f.s, top = Math.min(s.cy, y) - up, a = Math.sqrt(2 * G * Math.max(60, s.cy - top)), t = a / G + Math.sqrt(2 * Math.max(10, y - top) / G); f.act = null; s.squash(340); f.shut = .15; W.after(.12, () => { if (f.mode !== 'free' || f.held) return; f.launch((x - s.cx) / t, -a); f.neat = true; if (W.ask) f.thrown = false; S.play('whee', { x: f.x, v: .5, p: f.low }); f.laugh(true); }, f); return true; },

  // ---- 오늘 나올 친구 ----
  // 유주, 유주가 제일 많이 만진 친구, 아침 장면에 나오는 친구, 표시가 남은 친구(붙인 것·잠), 오래 못 본 새 얼굴
  async cast(o, night, opt = {}) {
    const d = obj(o && o.dir); this.met = obj(d.met); this.been = obj(d.been); this.fond = obj(d.fond); this.ev = arr(d.ev).filter(k => typeof k === 'string').slice(-40); this.days = Store.num(d.days, 0, 0, 1e6);
    const old = (o && Array.isArray(o.friends) ? o.friends : []).filter(Store.ok), fresh = !o || night; if (fresh) this.days++; Plants.load(d.pl, night && !!o); this.askD = d.ask; const story = !!this.A && this.A.want(opt);   // A: 부탁 놀이(ask.js가 넣어 줘요)
    
    let how = story ? null : opt.ev || (opt.friends ? null : !o ? 'first' : night ? this.scene(old) : null); if (how && !SC[how]) how = null; const keep = !fresh || how === 'bedmorning'; let L = [];
    if (opt.friends && !(opt.ev && opt.friends === true)) L = opt.friends.map(id => ({ id })); else if (story) L = this.A.plan(d.ask, old, this).map(id => old.find(q => q.id === id) || { id }); else {
      const seen = new Set(), add = (id, q) => { if (CAST[id] && !seen.has(id) && L.length < CAST_N) { seen.add(id); L.push(q || old.find(q => q.id === id) || { id }); } };
      add('yuju'); if (keep) for (const q of old) add(q.id, q); else {
        for (const id of (how && SC[how].ids) || []) add(id); const love = Object.keys(this.fond).sort((a, b) => this.fond[b] - this.fond[a]), fav = read('yj_ego_fav', null), F = fav && typeof fav === 'object' && !Array.isArray(fav) ? Object.keys(fav).sort((a, b) => fav[b] - fav[a]) : [fav]; for (const id of [...love.slice(0, 2), ...F.slice(0, love.length ? 0 : 2)]) if (typeof id === 'string') add(id);
        const hat = arr(obj(obj(obj(o && o.places).yard).sn).q).map(q => q && q[1]).filter(id => typeof id === 'string'); for (const id of [...new Set(hat)].slice(0, 2)) add(id); for (const q of old.filter(q => q.z || q.p && q.p.length).slice(0, 2)) add(q.id, q);
        if (this.days < 4) for (const id of ['pig', 'puppy', 'rabbit', 'elephant', 'penguin', 'cat']) if (this.rand(3)) add(id);
      }
      const rest = IDS.filter(id => !seen.has(id)).map(id => [id, (this.met[id] || 0) * 10 + this.rand(9)]).sort((a, b) => a[1] - b[1]).map(q => q[0]); while (L.length < CAST_N - 1 && rest.length) add(rest.shift());
      this.guest = !night && d.day === this.day && CAST[d.guest] ? d.guest : rest.find(id => !seen.has(id)); this.guestNew = fresh || d.day !== this.day;
    }
    const at = q => keep && Store.ok(q), out = await Promise.all(L.map((q, i) => { const has = at(q), x = has ? clamp(q.x, 90, W.len - 90) : this.spot(i, L.length), pl = W.placeAt(x), b = pl.bandAt ? pl.bandAt(x) : pl.band; return Friend.make(q.id, x, has ? clamp(Store.num(q.l, 740), b[0], b[1]) : rnd(b[0] + 10, b[1])).then(f => { W.add(f); if (q.x !== undefined || q.c) this.revive(f, q, fresh, keep); this.met[q.id] = (this.met[q.id] || 0) + 1; return f; }).catch(e => { console.warn('친구가 못 옴', q.id, e); return null; }); }));
    this.pool = out.filter(Boolean); W.lead = this.pool.find(f => f.id === 'yuju') || this.pool[0]; if (how) this.open(how); else { this.settle(); if (o && !opt.friends && !story) this.hello = ['유주야! 또 만났네!', '유주야, 왔구나!']; } return out;
  },
  // 처음 화면(집)에 넷, 나머지는 다른 방에 고르게
  spot(i, n) { const h = W.stops().find(s => s.home) || W.stops()[0], P = W.places; if (P.length < 2) return rnd(120, W.len - 120); if (i < 3) return h.x + 90 + i * 135 + rnd(-20, 20); if (i === 3 && W.P.bath) return bx(rnd(1010, 1120)); const p = P[(i * 7 + this.days) % P.length]; return this.nook(p, null); },
  // 방 p 안에서 식탁·욕조에 가려지지 않고 다른 친구와도 떨어진 빈자리
  nook(p, f) { const w = f ? f.w : 220, A = p.def.avoid || []; let b = p.x + p.w / 2, bd = -1e9; for (let i = 0; i < 22; i++) { const x = p.x + rnd(w * .5 + 50, p.w - w * .5 - 50), d = Math.min(300, ...W.friends.filter(o => o !== f && !o.hide).map(o => Math.abs(o.s.cx - x) - (o.w + w) * .44)) - (A.some(q => x > p.x + q[0] && x < p.x + q[1]) ? 260 : 0); if (d > bd) { bd = d; b = x; } } return b; },
  revive(f, q, night, keep) { if (keep && q.s) { f.sizeTo = clamp(q.s, .5, 1.7); f.applySize(f.sizeTo); } if (q.c) f.skin.load(q.c, night ? .5 : 1); if (Array.isArray(q.p) && this.sticker) for (const k of q.p.slice(0, 6)) if (k && typeof k === 'object') this.sticker(f, k); if (keep && q.k) { const s = W.slots.find(s => s.key === q.k && !s.in && s.accept && s.accept(f)); if (s) { f.s.set(clamp(q.x, s.x + f.w * .35, Math.max(s.x + f.w * .35, s.x + s.w - f.w * .35)), s.y + s.h - f.s.foot - 6); f.syncXY(); f.put(s); f.applySize(f.sizeTo); if (f.ins) { const b = f.ins.floorFor ? f.ins.floorFor(f) : f.ins.bottom; f.s.set(f.s.cx, b - f.s.foot - 2); } f.s.setV(0, 0); } } if (keep && q.z) f.sleep(true); },
  // 오늘의 아침 장면 고르기
  scene(old) {
    const P = W.P, seen = this.ev, ok = k => SC[k] && (!SC[k].need || SC[k].need()) && (P.bath || k === 'bedmorning'); if (P.bed && !seen.slice(-3).includes('bedmorning') && old.filter(q => q.z && q.x > P.bed.x && q.x < P.bed.x + P.bed.w).length > 1) return 'bedmorning';
    let L = ORDER.filter(k => ok(k) && !seen.includes(k)); if (!L.length) { const n = ORDER.filter(ok); this.ev = seen.slice(-Math.min(6, n.length - 2)); L = n.filter(k => !this.ev.includes(k)); return L[this.rand(L.length)] || n[0]; } return L[0];
  },
  // 몸이 자리를 잡을 때까지 0.6초를 먼저 흘려 둬요(소리는 아직 안 나는 때)
  settle() { for (let i = 0; i < 36; i++) { W.tick(1 / 60); bump(1 / 60); } W.idle = 0; },
  // 장면에 안 쓰인 친구들: 유주와 한둘은 빈자리에서 구경하고, 나머지는 지금 안 보이는 방에 가 있어요. at: 장면 속 친구가 곧 걸어올 자리(비워 둬요)
  crowd(at = []) {
    const v = W.cam.x, v0 = v + 95, v1 = v + W.vw - 95, U = [...this.pool.filter(f => f.used), ...at.map(x => ({ w: 210, s: { cx: x } }))], P = W.places.filter(p => p.x > v + W.vw - 60 || p.x + p.w < v + 60), R = this.pool.filter(f => !f.used && f.mode === 'free' && !f.slot).sort((a, b) => (b.id === 'yuju') - (a.id === 'yuju')); let n = 0;
    for (const f of R) { let best = null, bd = 8; if (U.length < 5 || f.id === 'yuju') for (let t = 0; t < 26; t++) { const x = rnd(v0, v1), d = Math.min(400, ...U.map(u => Math.abs(u.s.cx - x) - (u.w + f.w) * .43)) - (blind(x) || high(f, x) ? 500 : 0); if (d > bd) { bd = d; best = x; } } if (best !== null) { put(f, best, row(f, best)); U.push(f); } else if (P.length) { const p = P[n++ % P.length], x = this.nook(p, f); put(f, x, row(f, x)); } else put(f, bx(rnd(880, 1180)), 750); }
  },
  open(k) {
    this.ev.push(k); try {
      const q = SC[k].go(this) || {}; this.sc = { id: k, t: 0, max: 30, ...q }; if (k !== 'bedmorning' && !q.solo) this.crowd(q.at); for (const f of this.pool) f.used = false;
      if (k !== 'train') this.settle(); if (q.late) q.late(); this.hello = q.wake ? null : ['유주야, 왔구나!', '유주야! 또 만났네!'];
    } catch (e) { console.warn('아침 장면을 못 엶', k, e); this.sc = null; }
  },
  // 새 친구 데려오기. 너무 많으면 화면 밖에서 가장 오래 안 만진 친구가 집에 가요
  async bring(id, x, lane, o = {}) { if (W.friends.length >= MAX) this.home1(); const f = await Friend.make(id, x, lane, o); W.add(f); this.met[id] = (this.met[id] || 0) + 1; return f; },
  home1() { const L = W.friends.filter(f => f !== W.lead && !(W.ask && (W.ask.team().includes(f) || W.ask.coming === f)) && f.id !== 'yuju' && !f.held && !f.drawn && !W.seen(f.x, 200)).sort((a, b) => (a.calm || 0) - (b.calm || 0)); if (L[0]) W.remove(L[0]); return !!L[0]; },
  away() { const on = new Set(W.friends.map(f => f.id)); return IDS.filter(id => !on.has(id) && id !== this.guest); },

  // 먹을 것과 열매 오리가 너무 쌓이면 오래 안 만진 것부터 치워요. 안 보이는 곳에서 먼저, 그래도 많으면 눈앞의 것을 하나씩 별가루로
  tidy() {
    const L = W.things.filter(t => (t.kind === 'food' || t.fruit) && !t.fixed && !t.ins && !t.held && !t.ptr && !t.hide && !t.slot && W.t - t.touT > 20); let n = L.length - (W.ask ? 8 : 20); if (n <= 0) return; L.sort((a, b) => a.touT - b.touT);
    for (const t of L) if (n > 0 && !W.seen(t.x, 60)) { W.remove(t); n--; } const t = n > 8 && L.find(t => !t.dead); if (t) { FX.sparkle(t.x, t.y - t.h / 2, 6, 30); W.remove(t); }
  },

  // ---- 매 장면 ----
  // 하루의 첫 인사: 유주가 처음 손을 댄 뒤 조용한 틈에 한 번(예전 놀이터와 같은 자리 yj_hi에 날짜를 적어서 하루에 한 번만)
  hiDay() {
    if (this.hiT === null || !W.touches || this.nap) return; if (this.hiT === undefined) { let d = ''; try { d = localStorage.getItem('yj_hi'); } catch (e) { /* 저장이 막힌 곳 */ } this.hiT = d === new Date().toDateString() ? null : W.t + 2; return; }
    if (W.t > this.hiT + 40) { this.hiT = null; return; } if (W.t < this.hiT || V.now || V.next || V.t - V.lastEnd < 2.5) return; const h = new Date().getHours();
    if (V.say(h < 5 || h >= 19 ? '유주야 안녕! 조금만 놀고 코 자자!' : h < 11 ? '유주야 좋은 아침! 오늘도 같이 놀자!' : ['안녕 유주야! 오늘 뭐 하고 놀까?', '유주야 안녕! 오늘도 신나게 놀자!'], { pri: 0, again: 0 })) { this.hiT = null; try { localStorage.setItem('yj_hi', new Date().toDateString()); } catch (e) { /* 저장이 막힌 곳 */ } }
  },
  update(dt) { if (!W.ask) this.hiDay();
    if (W.paused || W.locked) return; if (this.sun1) this.sunTick(dt); const sc = this.sc;
    for (const f of W.friends) if (f.stayT && f.stayT < W.t) this.free1(f); if ((this.dkT = (this.dkT || 0) - dt) < 0) { this.dkT = 2; if (!W.cam.to) this.been[W.here().id] = this.day; for (const t of W.things) if (t.temp === 2 && !t.held && !W.seen(t.x, 80)) W.remove(t); this.tidy(); if (W.friends.length > MAX) this.home1(); }   // 모두 눈앞에 있어서 못 보낸 친구는 화면 밖에 나갔을 때
    if (this.hello && S.ok && !this.nap) { const f = W.friends.filter(f => inView(f) && f.mode !== 'sleep' && !f.hid).sort((a, b) => Math.abs(a.x - W.cam.x - W.vw * .4) - Math.abs(b.x - W.cam.x - W.vw * .4))[0], h = this.hello; this.hello = null; if (f) W.after(.5, () => { f.say(h, { again: 0 }); f.s.squash(-240); if (idle2(f)) f.hop(0, 1.1); }, f); }
    if (sc) { sc.t += dt; if (sc.steps) while (sc.steps.length && sc.t > sc.steps[0][0]) sc.steps.shift()[1](); if (sc.tick) sc.tick(dt); if (sc.t > sc.max) { this.sc = null; if (sc.end) sc.end(); } }
    if (this.nap) { if (!this.sun1 && chance(dt)) { const f = W.friends.find(f => (f.mode === 'free' || f.mode === 'slot') && !f.ptr && !f.air && !f.bedT && W.t - (f.tchT || -9) > 4); if (f) f.sleep(); } return; }   // 밤에 깨워도 조금 있으면 다시 스르르
    const q = this.ld, p = q && q.f.ptr; if (q && (q.f.dead || q.f.held || q.f.slot || W.t > q.t || Math.abs(W.cam.x + W.vw / 2 - q.e + q.s * W.vw / 2) > 60 || p && (p.t > .5 || p.mode === 'drag' && (!p.rub || p.path > 90)))) { this.ld = null; if (p) this.free1(q.f); }   // 문지르거나 집거나 화면이 벌써 옮겨 갔으면 이끌기는 그만
    if (asking()) return; const busy = W.ptr.size > 0; this.stage(dt); this.clear(dt);
    if (window.APP?.pranks?.enabled === false) return;
    // 손이 쉬는 틈에만 나서고, 작은 일과 먼저 말 걸기가 연달아 나오지 않게 해요.
    if (W.idle < 60 && !(sc && sc.t < 20)) this.smT -= dt;
    if (busy || W.idle < 1 || W.cam.to || W.focus) { this.idleT = rnd(18, 26); return; }
    if (this.smT < 0 && W.idle > 2.5 && this.tiny()) return;
    this.idleT -= dt;
    if (this.idleT > 0) return;
    this.idleT = rnd(22, 32);
    this.smT = Math.max(this.smT, 18);
    this.nudge();
  },
  // 눈앞에 늘 네다섯 명은 있게: 모자라면 가까운 친구가 화면 안 빈자리로 걸어 들어와요
  room(f, v = W.cam.x) { const U = W.friends.filter(o => o !== f && !o.hide && o.s.cx > v && o.s.cx < v + W.vw), B = W.things.filter(t => t.kind === 'snow' && t.w > 100 && t.x > v && t.x < v + W.vw); let b = null, bd = -1e9; for (let i = 0; i < 18; i++) { const x = v + rnd(100, W.vw - 100), p = W.placeAt(x), q = (p.def.avoid || []).find(q => x > p.x + q[0] && x < p.x + q[1]), d = Math.min(320, ...U.map(o => Math.abs((o.act && o.act.x !== undefined ? o.act.x : o.s.cx) - x) - (o.w + f.w) * .4), ...B.map(o => Math.abs(o.x - x) - (o.w + f.w) * .4)) - (q ? q[2] ? 60 : 400 : 0) - (high(f, x) ? 300 : 0); if (d > bd) { bd = d; b = x; } } return b; },
  // 옆방으로 넘어가는 동안: 가 보면 벌써 두셋이 놀고 있게, 지금 안 보이는 친구를 그 방 빈자리에 미리 보내 둬요
  ready(v) {
    if (this.nap || W.places.length < 2) return; const inn = f => f.s.cx > v + 70 && f.s.cx < v + W.vw - 70; let n = 3 - W.friends.filter(f => !f.hide && inn(f)).length; if (n <= 0) return; const c = v + W.vw / 2;
    for (const f of W.friends.filter(f => f.mode === 'free' && !f.slot && !f.hide && !f.held && !f.air && !f.hid && !f.temp && !f.ptr && !inn(f) && !inView(f, 140)).sort((a, b) => Math.abs(a.x - c) - Math.abs(b.x - c))) {
      if (n <= 0) return; for (let i = 0; i < 6; i++) { const x = this.room(f, v); if (W.seen(x, f.w * .6) || high(f, x)) continue; this.free1(f); put(f, x, row(f, x)); f.tNext = rnd(.6, 2.5); n--; break; }
    }
  },
  // 얼굴이 안 가리게: 가구나 다른 친구 뒤에 얼굴이 숨은 친구는 조금 뒤 빈자리로 총총. 유주가 놓아 둔 친구는 그대로 둬요
  clear(dt) {
    if ((this.clrT = (this.clrT === undefined ? 3 : this.clrT) - dt) > 0) return; this.clrT = .7; if (W.cam.to || W.focus || W.locked || this.sc && this.sc.t < 12) return; let one = false;
    const V = W.friends.filter(f => inView(f, -20) && !f.hide && !f.glass), top = o => o.s.cy + o.s.foot - o.h, veil = (o, f) => { const x = f.s.cx, e = f.w * .3, t = top(f); return o !== f && o.z > f.z && o.mode !== 'sleep' && top(o) < t + f.h * .34 && o.s.cy + o.s.foot > t + f.h * .42 && (Math.min(x + e, o.s.cx + o.w * .4) - Math.max(x - e, o.s.cx - o.w * .4)) / (e * 2) > .45; };
    for (const f of V) {
      if (f.slot) { const o = one || f.held || f.ptr ? null : V.find(o => cool(o) && veil(o, f)); if (!o) { f.hidN = 0; continue; } if ((f.hidN = (f.hidN || 0) + 1) < 3) continue; f.hidN = 0; one = true; const to = this.room(o); if (to !== null) o.walk(to, null, row(o, to)); continue; }   // 욕조나 침대에 있는 친구의 얼굴을 가리고 섰으면 선 친구가 비켜요
      if (f.mode !== 'free' || f.held || f.ptr || f.air || f.act || f.hid || f.pausedMind || f.sup && !f.sup.walk || W.t - (f.tchT || -9) < 2.5) { f.hidN = 0; continue; }
      const over = cool(f) && blind(f.s.cx) ? f : !cool(f) || one ? null : V.find(o => veil(o, f));
      if (!over) { f.hidN = 0; continue; } if ((f.hidN = (f.hidN || 0) + 1) < 3) continue; f.hidN = 0; const to = this.room(f), gap = Math.min(...V.filter(o => o !== f).map(o => Math.abs(o.s.cx - to) - (o.w + f.w) * .4)); if (to === null || gap < -30) continue; one = true;
      f.walk(to, null, row(f, to));
    }
  },
  stage(dt) {
    if ((this.stgT = (this.stgT === undefined ? 4 : this.stgT) - dt) > 0) return; this.stgT = rnd(2, 3.4); if (W.cam.to || W.focus || W.locked) return; const V = W.friends.filter(f => inView(f, -30) && !f.hide), want = 3; if (V.length >= want) return;
    const few = V.length < 3; if (few) this.stgT = .6;   // 텅 빈 방이면 얼른 하나둘: 아침 장면에 묶여 있던 친구도 화면 밖이면 불러와요
    const c = W.cam.x + W.vw / 2, C = W.friends.filter(f => (cool(f) && !f.act || few && f.mode === 'free' && !f.slot && !f.hide && !f.held && !f.air && !f.hid && !f.comeT) && !inView(f, -30) && !f.temp).sort((a, b) => Math.abs(a.x - c) - Math.abs(b.x - c)); let x = 0, f = C.slice(0, 6).find(f => !high(f, x = this.room(f))); if (!f && few && C[0]) x = this.room(f = C[0]); if (!f) return; if (!cool(f)) { this.free1(f); f.act = null; f.comeT = 1; W.after(4, () => { f.comeT = 0; }, f); }
    // 갈 자리와 가까운 쪽 문으로 들어와요(욕조 앞을 가로질러 물속 친구를 가리지 않게). 그쪽이 마을 끝이면 반대쪽에서
    const gate = s => clamp(s < 0 ? W.cam.x - f.w * .5 - 60 : W.cam.x + W.vw + f.w * .5 + 60, 70, W.len - 70), ok = s => !W.seen(gate(s), f.w * .4); let s = x < c ? -1 : 1; if (!ok(s)) s = -s; if (!inView(f, 60) && ok(s) && ((f.x < c) !== (s < 0) || Math.abs(f.x - gate(s)) > 420)) { const X = gate(s); put(f, X, row(f, X)); } f.walk(x, f => { if (chance(.4)) f.hop(0, 1); }, row(f, x));
  },
  tiny(k) { const L = W.friends.filter(f => cool(f) && inView(f)), N = (k ? [k] : Object.keys(SM).filter(n => !this.last.includes(n)).sort(() => Math.random() - .5)); if (!k && !this.last.length) N.unshift(...(chance(.5) ? ['roll', 'lead'] : ['lead', 'roll'])); if (!k && this.unseen() && !this.last.slice(-3).includes('lead')) N.unshift('lead'); this.smT = 6;   // 켜고 처음 생기는 일은 옆방을 알려 주는 것으로. 오늘 안 간 방이 남아 있으면 이끄는 친구가 먼저
    for (const n of N) { let ok = false; try { ok = SM[n](this, L); } catch (e) { console.warn('작은 일 실패', n, e); } if (ok) { this.last.push(n); if (this.last.length > 7) this.last.shift(); this.smT = rnd(45, 70); this.idleT = Math.max(this.idleT, 18); return n; } } return null; },
  // 가만히 있으면 한 친구가 먼저 말을 걸거나, 장소마다 정해 둔 '먼저 해 보이기'를 해요
  nudge() {
    const L = W.friends.filter(f => inView(f, -90) && f.mode !== 'sleep' && f.mode !== 'held' && !f.hide && !f.glass && !f.hid); if (!L.length) { SM.peek(this, []); return; } this.say++; const n = this.say % 4; if (n === 2 || n === 0) for (const p of W.places) if (p.vis && p.def.hint && p.def.hint(p, L)) return; const f = pick(L);
    if (n === 3 && !f.slot && !f.air) { f.toGlass(true); return; } if (n === 1) { f.say(['유주야! 나랑 놀자!', '유주야, 왔구나!', '유주야! 또 만났네!'], { again: 30 }) || f.cry(.6); if (!f.slot) f.hop(0, 1.2); else f.s.squash(-300); const h = f.s.at(.5, .02, {}); FX.add({ k: K.bang, x: h.x, y: h.y - 30, s0: 10, s1: 44, life: .5, c: [1, .9, .4] }); return; } f.trick();
  },

  // ---- 하루의 끝과 시작 ----
  sunset(done) {
    const sc = this.sc; this.nap = true; this.sc = null; if (sc && sc.end) sc.end(); if (W.focus) W.zoom(0, 0, 1, false); Glass.dry(); for (const f of W.friends) { if (f.inBub) f.inBub.pop(true); if (f.hid) { f.hid = null; f.lane = 754; } if (f.stayT) this.free1(f); }   // 벌여 놓은 장면은 거두고, 유리에 묻은 것도 스르르
    this.sun1 = { t: 0, done, from: W.hour }; W.hourTo = undefined; if (W.P.bed) W.go('bed', 1400); W.after(1.9, () => W.friends.filter(f => !f.hide && !f.held && W.seen(f.x, -60)).sort(() => Math.random() - .5).slice(0, 2).forEach((f, i) => W.after(i * 2.3, () => V.say(`잘 자요, ${f.name}!`, { pri: 1, again: 0, gap: 0 })))); Music.want('sleep');
  },
  sunTick(dt) { const s = this.sun1; s.t += dt; W.hour = s.t < 3.4 ? lerp(Math.max(16.8, Math.min(s.from, 19)), 21, smooth(0, 3.4, s.t)) : 21; if (s.t > 2.2) for (const f of W.friends) if (!f.nap1 && !f.bedT && (f.mode === 'free' || f.mode === 'slot') && chance(dt * 2.4)) { f.nap1 = true; f.sleep(); } if (s.t > 6.2) { const d = s.done; this.sun1 = null; for (const f of W.friends) f.nap1 = false; if (d) d(); } },
  sunrise() { this.nap = false; this.sun1 = null; W.hourTo = 9; W.idle = 0; for (const f of W.friends) if (f.mode === 'sleep') W.after(rnd(.4, 2.6), () => f.wake(), f); const h = W.here(); Music.want(h.def.music || h.id); },
  // 기차에서 돌아온 친구들
  arrived(ids) { if (W.ask) { W.ask.arrived(ids); return; } for (const p of W.places) if (p.def.arrived) return p.def.arrived(p, ids); },
  // 마이크로 후~: 화면 안의 가벼운 것들이 살랑
  blow(k) { const x = W.cam.x + W.vw / 2; for (const f of W.friends) if (W.seen(f.x, 0) && !f.held) f.blown(f.s.cx < x ? -1 : 1, k * .8, .05); Sky.blow((chance(.5) ? 1 : -1) * 200 * k); W.emit('blow', x, 500, 1, k, null); },
};

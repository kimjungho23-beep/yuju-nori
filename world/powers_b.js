// 친구마다 하나뿐인 재주(둘째 묶음): 상어 고래 돌고래 문어 거북이 꽃게 물고기 펭귄 / 기린 여우 다람쥐 라쿤 사슴 코알라
//  - 재주는 한 번에 하나(act). 손에 잡히거나 자리가 바뀌면 그 자리에서 그만두고, 끝나면 바꾼 값을 모두 되돌려요.
//  - 몸(부딪힘·그림자)은 엔진 것을 그대로 쓰고, 보이는 그물만 옮기거나(warp) 그리는 방법만 바꿔요.
//  - 어딘가에 붙는 것(문어 빨판, 코알라, 꽃게)은 이름 없는 자리(ride)에 앉힌 것으로 쳐서, 다른 놀이가 건드리지 않아요.
import { POW, quiet } from './core/friend.js';
import { W, Thing, Item, clamp, lerp, rnd, pick, chance, smooth, ease, G } from './core/world.js';
import { N, NX, NY } from './core/soft.js';
import { SA } from './core/skin.js';
import { FX, K } from './core/fx.js';
import { S } from './core/sound.js';
import { V } from './core/voice.js';
import { Glass } from './core/glass.js';
import { Sky } from './core/sky.js';
import { col } from './core/gl.js';
import { Bubble, bubbleCount, drop } from './items.js';

// ================= 함께 쓰는 것 =================
const P1 = {}, P2 = {}, P3 = {}, TAU = Math.PI * 2, WH = [1, 1, 1], AQ = [.70, .90, 1], SEA = [[.45, .82, 1], [.38, .76, .98], [.20, .56, .90], [.85, .97, 1]], SHL = [[.22, .56, .20], [.93, .88, .62], [.13, .17, .12]], FUR = [[1, .8, .5], [1, .62, .2]];   // 색은 미리 만들어 두고 돌려 써요
const lo = (m = 110) => W.cam.x + m, hi = (m = 110) => W.cam.x + W.vw - m;                       // 화면 왼쪽·오른쪽 끝(세상 x)
const can = f => (f.mode === 'free' || f.mode === 'slot') && !f.glass && !f.hide, loose = f => f.mode === 'free' && !f.slot && !f.ins && !f.glass && !f.hide;
const doing = f => f.has('pw'), stop = f => f.uneffect('pw');
// 소리: 유주가 만진 지 얼마 안 된 친구만 제 크기로, 저절로 하는 재주는 작게. 자는 친구 곁에서도 작게. 진짜 울음이 나는 동안에는 울음이 앞에 나오게 다른 소리를 줄여요. hum은 이어지는 소리
export const lv = f => (f.ptr || W.t - (f.tchT || -99) < 9 ? 1 : .3) * (f.cryT > W.t ? .6 : 1) * quiet(f.x), snd = (n, f, v = 1, p = 1, o) => S.play(n, { x: f.x, v: v * lv(f), p, ...o });
const hum = (k, n, f, v, p) => S.keep(k + f.id, n, v * lv(f), p, f.x);
const rest = f => { const s = f.s; s.want = f.seat && f.seat.lean || 0; s.right = f.inW && !f.held ? 1.6 : 1; f.slip = false; if (f.mode !== 'bubble') s.grav = G; };   // 몸가짐 되돌리기
// 재주 하나. d: { dur 초, start(f,e), tick(f,dt,e,지난시간)→true면 끝, end(f,e), solo 하는 동안 다른 친구를 밀지 않고 머리에 태우지도 않기(보이지 않는 자리에 앉힌 셈) }
function act(f, d) {
  stop(f); if (d.solo && loose(f)) { f.slot = { many: true, solo: true, pw: 1 }; f.mode = 'slot'; } const q = f.slot, m = f.mode; let over = false; f.act = null; f.pausedMind = true;
  const e = f.effect('pw', { dur: d.dur || 3, tick(f, dt, e) { if (over) return; e.T += dt; if (d.solo) f.top.off = true; if (f.slot !== q || f.mode !== m || d.tick && d.tick(f, dt, e, e.T) === true) { e.t = 9; if (!over) stop(f); } }, end(f, e) { if (over) return; over = true; f.pausedMind = false; f.lookAt = null; if (q && q.pw && f.slot === q) { f.slot = null; if (f.mode === 'slot') f.mode = 'free'; } if (d.end) d.end(f, e); } });
  e.T = 0; e.d1 = d; if (d.start) d.start(f, e); return true;
}
// 쓸 그림을 미리 불러 두기(처음 쓸 때 늦게 나타나지 않게)
const warm = (f, ...a) => { if (!f.warm) { f.warm = true; for (const n of a) W.tex(n); } };
// 가까이 있는, 딴 일 안 하는 친구(any면 의자·욕조에 앉은 친구도) / 바닥에 놓인 작은 물건
const pal = (f, r = 460, ok, any) => { let b = null, d = r; for (const o of W.friends) { if (o === f || !(any ? can(o) : loose(o)) || o.air > .5 || o.has('ride') || o.has('pw') || !W.seen(o.s.cx, -30) || ok && !ok(o)) continue; const q = Math.abs(o.s.cx - f.s.cx); if (q < d) { d = q; b = o; } } return b; };
const OK = { toy: 1, food: 1, tool: 1, bomb: 1, pillow: 1 }, small = (it, m = 150, wet) => it instanceof Item && OK[it.kind] && !it.dead && !it.hide && !it.held && !it.slot && (!it.ins || wet) && !it.fixed && !it.hook && !it.bg && it.w <= m && (it.wt || 0) < 1.3 && it.drag !== false;
const near = (f, r = 420) => { let b = null, d = r; for (const it of W.things) { if (!it.on || it.rest || !small(it, 130) || !W.seen(it.x, -40)) continue; const q = Math.abs(it.x - f.s.cx); if (q < d) { d = q; b = it; } } return b; };
// 보이는 그물만 옮기기(dx,dy)·돌리기(a). fn은 그물점을 마음대로. 누른 자리도 같이 맞춰서, 옮겨진 곳을 눌러도 잡혀요
export function warp(f) {
  const s = f.s; if (s.wp) return s.wp; const w = s.wp = { dx: 0, dy: 0, a: 0, fn: null, un: null }, lay = s.lay, inv = s.inv;
  s.lay = function (h) { lay.call(this, h); if (w.fn) w.fn(this, w); if (!w.dx && !w.dy && !w.a) return; const c = Math.cos(w.a), n = Math.sin(w.a), x = this.x, y = this.y; for (let k = 0; k < N; k++) { const X = x[k] - this.cx, Y = y[k] - this.cy; x[k] = this.cx + w.dx + X * c - Y * n; y[k] = this.cy + w.dy + X * n + Y * c; } };
  s.inv = function (x, y, o) { if (w.un) return w.un(this, inv, x, y, o); if (w.dx || w.dy || w.a) { const c = Math.cos(w.a), n = Math.sin(w.a), X = x - this.cx - w.dx, Y = y - this.cy - w.dy; x = this.cx + X * c + Y * n; y = this.cy - X * n + Y * c; } return inv.call(this, x, y, o); };
  // 그림만 옮겨져 있을 때 닿은 손은 뗄 때까지 살살(몸이 홱 끌려가거나 뒤집히지 않게). 집어 들면 그때 힘껏 잡혀요
  const st = s.step; s.step = function (h) {
    const on = w.dx || w.dy; if (f.mode !== 'held') for (const g of this.grabs) if (g.id !== 'seat' && (on || g.soft)) { const c = Math.cos(this.a), n = Math.sin(this.a); g.soft = true; g.x = g.tx = this.cx + g.gx * c - g.gy * n; g.y = g.ty = this.cy + g.gx * n + g.gy * c; } st.call(this, h);
  }; return w;
}
// 붙어 있던 자리에서 놓여날 때: 발이 바닥 아래로 파묻혀 있으면 바닥 위로 올려 놓아요(안 그러면 튕겨 날아가요)
const afloor = f => { const s = f.s, y = s.cy + s.foot; f.sup = null; f.lane = f.z = W.laneFor(s.cx, y, f); if (y > f.lane) { s.cy = f.lane - s.foot; s.fresh = true; } };
// 어딘가에 붙어 있기(붙어 있는 동안에는 바닥도 벽도 없는 셈). o: { host 붙은 친구(없으면 벽·유리), at(e, 나온자리) 붙을 자리, u, v 내 몸에서 붙는 곳, z, a 기울기, right 버티는 힘(작으면 대롱대롱), k, big, dur, tap, tick, end(f, e, 저절로 끝났나) }
function ride(f, o) {
  stop(f); f.uneffect('ride'); if (f.slot) f.leave(); const s = f.s, q = { many: true, solo: true, noSh: true, dry: true, easy: o.easy, ride: o, z: f.z, tap: o.tap, out(t) { t.uneffect('ride'); } }; f.put(q); f.sup = null; f.seat = { x: 0, y: 0, floor: 1e5 }; if (o.big) { f.front = o.big; f.base = f.sizeTo; f.grow(f.sizeTo * o.big); }
  const u = o.u === undefined ? .5 : o.u, v = o.v === undefined ? .5 : o.v, c = s.at(u, v, P1), g = s.grab('seat', c.x, c.y, .34); g.gx = (u - s.ccx) * f.w; g.gy = (v - s.ccy) * f.h; g.slack = .5; g.k = o.k || .3; const x0 = c.x, y0 = c.y; let over = false;
  const e = f.effect('ride', { dur: o.dur || 10, tick(f, dt, e) {
    if (over) return; const h = o.host; if (f.slot !== q || f.mode !== 'slot' || h && (h.dead || h.hide || h.glass || h.mode === 'bubble')) { e.t = 9; f.uneffect('ride'); return; }
    e.T += dt; o.at(e, P1); const k = e.T < .14 ? ease(e.T / .14) : 1; g.tx = lerp(x0, P1.x, k); g.ty = lerp(y0, P1.y, k); q.z = h ? h.z + (o.z || .6) : o.z; s.right = o.right === undefined ? 1 : o.right; s.want = (h ? h.s.a * .7 : 0) + (e.a === undefined ? o.a || 0 : e.a); if (h) f.lane = h.lane; if (o.tick && o.tick(f, dt, e, e.T) === true) { e.t = 9; f.uneffect('ride'); }
  }, end(f, e) { if (over) return; over = true; const self = f.slot === q && f.mode === 'slot'; s.right = 1; if (f.slot === q) { f.leave(); afloor(f); } if (o.end) o.end(f, e, self); } }); e.T = 0; return e;
}
// 손가락을 물거나 꼭 잡고 매달리기(상어 입, 꽃게 집게, 코알라 두 팔). (u,v)는 내 몸에서 손가락을 잡는 곳
function dangle(f, p, u, v, right = .1) { if (f.held || !can(f) || !p || p.thing !== f) return false; stop(f); p.again = true; W.give(p, f); if (f.mode !== 'held') return false; const s = f.s, g = s.grabs.find(g => g.id === p.id); if (g) { g.gx = (u - s.ccx) * f.w; g.gy = (v - s.ccy) * f.h; } f.hang = { right, t: 0 }; return true; }
const hanging = (f, dt) => { if (!f.hang) return; if (f.mode !== 'held') { f.hang = null; f.s.right = 1; return; } f.hang.t += dt; f.s.right = f.hang.right; };
// 잠깐 나왔다가 사라지는 장난감(공·도토리). 한참 안 만지면 퐁, 여덟 개가 넘으면 먼저 나온 것부터
const toys = [], BALL = { art: 'ball', w: 92, h: 92, r: 44, bounce: .62, wt: .2, snd: 'boing' }, ACORN = { art: 'pw_acorn', w: 60, h: 78, r: 30, bounce: .5, wt: .12, snd: 'tok', life: 18 };
class Toy extends Item {
  constructor(x, y, o) { super({ x, y, roll: true, life: 24, ...o }); this.left = this.life; toys.push(this); if (toys.length > 8) { const t = toys.find(t => t !== this && !t.held && !t.slot); if (t) t.gone(); } }
  free() { const i = toys.indexOf(this); if (i >= 0) toys.splice(i, 1); }
  gone() { FX.poof(this.x, this.cy, .7); S.play('poof', { x: this.x, v: .4 }); W.remove(this); }
  tick(dt) { if (this.held || this.slot) this.left = this.life; else if ((this.left -= dt) < 0) this.gone(); }
}
// 손에서 놓치게 하기
const slipOut = f => { const p = f.ptr; if (!p) return false; f.s.drop(p.id); p.thing = null; f.ptr = null; if (f.mode === 'held') f.mode = 'free'; f.lane = W.laneFor(f.s.cx, f.s.cy + f.s.foot, f); f.z = f.lane; return true; };
// 손에 들리면: 하던 재주를 모두 그만두고 몸가짐을 되돌려요
const grabbed = f => { stop(f); f.s.grav = G; f.slip = false; };
// 물건 하나를 몸에 지니기(뿔·집게·앞발·입). 손이 가져가거나 사라지면 저절로 놓여요. 친구가 집에 가도 물건은 남아요
const gotOf = f => { if (!f.got) { f.got = []; const fr = f.free; f.free = function () { for (const q of this.got.slice()) letGo(this, q); fr.call(this); }; } return f.got; };
function keep(f, it, o = {}) { const L = gotOf(f); if (it.slot) it.leave(); if (it.ins) it.outof(); it.inW = null; it.wasIn = false; it.rest = null; it.on = false; it.vx = it.vy = it.vr = 0; const q = { many: true, own: f, it, t: 0, r: rnd(6), ...o, out() { const i = L.indexOf(q); if (i >= 0) L.splice(i, 1); it.hide = false; if (f.lookAt === it) f.lookAt = null; } }; it.slot = q; L.push(q); return q; }
function letGo(f, q, vx = 0, vy = 0) { const it = q.it; if (it.slot === q) it.leave(); if (it.dead) return it; it.vx = vx; it.vy = vy; it.on = false; it.sleep = 0; it.lane = f.lane; it.z = f.lane + 1; return it; }
// 떨어지는 물건을 머리로 받을 때 먼저 물어봐요(true면 받은 것)
const onHead = (f, fn) => { const h = f.top.hit; f.top.hit = (t, v) => { if (!t.isFriend && !(t.pbT > W.t) && fn(t, v)) return; h(t, v); }; };
const flying = it => !it.on && small(it, 160) && Math.hypot(it.vx, it.vy) > 150;
const jolt = (o, d = 0, k = 1) => { if (o.held || o.mode === 'sleep') return; o.shut = .5; o.gape(.4, 1.5); if (loose(o) && o.air < .12) o.s.push(d * 170 * k, -430 * k); else o.s.squash(-300 * k); o.say(['깜짝이야, 히히!', '히히!'], { again: 9 }) || o.laugh(true); };   // 깜짝 놀라 폴짝

// 손에서 놓인 바로 다음 장면에 물어봐요: 친구면 그 친구의 dropped(f), 물건이면 곁에 있는 친구들의 given(f, 물건)→true면 받은 것
W.on('drop', t => W.after(0, () => {
  if (t.dead || t.held || t.slot || t.hide) return; if (t.isFriend) { if (t.pow.dropped && loose(t)) t.pow.dropped(t); return; } const b = t.ins; if (!small(t, 170, b && b.wet)) return;
  for (const f of W.friends) if (f.pow.given && can(f) && (!b || f.ins !== b && f.z > (b.z || 0)) && Math.abs(t.x - f.s.cx) < f.w * .62 && t.y > f.headY - 70 && t.y - t.h < f.s.cy + f.s.foot && f.pow.given(f, t)) break;
}));
const overBin = f => W.bins.some(b => !b.shut && f.s.cx > b.x0 && f.s.cx < b.x1 && f.s.cy < b.mouth && (!b.take || b.take(f)));      // 바로 아래가 욕조·상자인지
const overPal = f => { const t = W.under(f.s.cx, f.s.cy + f.s.foot * .55, f.lane, f).top; return !!(t && t.own && t.own.isFriend); };                // 바로 아래에 친구 머리가 있는지
// 놓은 자리가 친구 머리 언저리면 그 친구
const onto = f => { for (const o of W.friends) if (o !== f && can(o) && o.mode !== 'sleep' && !o.has('ride') && !(o.slot && o.slot.ride) && Math.abs(o.s.cx - f.s.cx) < o.w * .42 && f.s.cy + f.s.foot > o.headY - 20 && f.s.cy < o.headY + o.h * .22) return o; return null; };
const lift = f => f.lane - (f.s.cy + f.s.foot);                                                                    // 바닥에서 얼마나 떠 있는지
const low = f => f.air < .12 || f.air < .7 && !f.thrown && lift(f) < 90;                                            // 바닥에 있거나 폴짝 뛰는 중(걸어 다니다 톡해도 재주가 바로 나와요)

// ---- 바닥이 물이 돼요(상어·돌고래) ---- 바닥 선 아래로 내려간 몸은 잘라서 안 보이게 하고, 물웅덩이는 친구와 같은 깊이에 그려요
const sea = f => f.sea || (f.sea = { cut: false, k: 1, i: 0, live: 0, rip: Array.from({ length: 6 }, () => ({ x: 0, t: 9, s: 1 })) });
const ripple = (f, s = 1, x = f.s.cx) => { const q = sea(f), r = q.rip[q.i++ % 6]; r.x = x; r.t = 0; r.s = s; q.live = 1.2; };
const seaTick = (f, dt) => { const q = f.sea; if (!q || q.live <= 0) return; q.live -= dt; for (const r of q.rip) r.t += dt * 1.1; };
function clip(R, y) { if (R.fbNow) return; R.flush(); const gl = R.gl, p = clamp(((y - R.view[1]) * R.view[3] * .5 + .5) * R.ph, 0, R.ph) | 0; gl.enable(gl.SCISSOR_TEST); gl.scissor(0, p, R.pw, R.ph - p); }
const unclip = R => { R.flush(); R.gl.disable(R.gl.SCISSOR_TEST); };
function seaUnder(f, R) {
  const q = f.sea; if (!q || q.live <= 0 && !q.cut) return; const y = f.lane - 8, w = f.w;
  for (const r of q.rip) { if (r.t >= 1) continue; const k = 1 - (1 - r.t) * (1 - r.t), a = Math.min(1, r.t * 9) * (1 - r.t); FX.icon(K.ball, r.x, y, w * r.s * (.55 + .5 * k), SEA[0], a * .85, 0, false, .20); FX.icon(K.ring, r.x, y, w * r.s * (.5 + .95 * k), WH, a * .9, 0, false, .22); }
  if (q.cut) { if (q.k > .05) { FX.icon(K.ball, f.s.cx, y, w * .92 * q.k, SEA[1], .95, 0, false, .20); FX.icon(K.ball, f.s.cx, y - 1, w * .62 * q.k, SEA[2], .9, 0, false, .16); } clip(R, y + 1); }
}
function seaOver(f, R) { const q = f.sea; if (!q || !q.cut) return; unclip(R); if (q.k < .05) return; const y = f.lane - 6, w = f.w * q.k * (.60 + .03 * Math.sin(W.t * 9)); FX.icon(K.ring, f.s.cx, y, w, WH, .85, 0, false, .2); FX.icon(K.ring, f.s.cx, y + 1, w * 1.5, SEA[3], .5, 0, false, .2); }
const plop = (f, k = 1, x = f.s.cx) => { ripple(f, .8 + k * .4, x); FX.splash(x, f.lane - 10, .24 * k, [.62, .88, 1]); S.play(k > 1.2 ? 'splashB' : 'splash', { x, v: .35 + .2 * k, p: 1.25 - k * .15 }); };

// ================= 상어 =================
// 입을 톡: 손가락을 앙! 꾹: 물고 매달려 대롱대롱. 몸을 톡하면 바닥도 바다로 만들고 지느러미만 내놓고 다니다가, 지느러미를 또 톡하면 앙! 하고 솟아요
const rubbed = (f, e) => { if (e.ra === undefined || f.rubA < e.ra) e.ra = f.rubA; return f.rubA > e.ra + 30; };                      // 재주를 부리는 동안 문지르기 시작했나
function chomp(f, p, n = 1) {
  const s = f.s; f.gape(.2, 2); s.squash(-320); snd('ah', f, .3, 1.5); if (p && loose(f) && f.air < .12) s.push(clamp(p.x - s.cx, -120, 120) * 1.4, -130);
  const snap = i => { if (f.dead) return; const m = f.pt('m', P2); snd('chomp', f, .75, 1.15 + i * .12); FX.ring(m.x, m.y, 130, WH, .26, .9); FX.burst(K.bubble, m.x, m.y, 4, { sp: 210, s: 20, s1: 26, g: -60, life: .6, vr: 0, rot: 0 }); s.squash(460); f.shut = Math.max(f.shut || 0, .16); };
  W.after(.17, () => snap(0), f); if (n % 3 === 2) { W.after(.30, () => f.gape(.12, 1.8), f); W.after(.42, () => snap(1), f); }
  if (n % 3 === 0) { let i = 0; const g = () => { if (i++ < 7 && !f.held) { s.wobble(i % 2 ? 420 : -420); f.shut = .1; W.after(.07, g, f); } else f.say('앙앙!', { again: 5 }) || f.laugh(true); }; W.after(.2, g, f); } else W.after(.4, () => f.say('앙앙!', { again: 7 }) || f.laugh(), f); return true;
}
function finLand(f) {
  const w = warp(f), s = f.s, D = f.h * .76, o = pal(f, 620); let d = o ? Math.sign(o.s.cx - s.cx) || 1 : s.cx > W.cam.x + W.vw / 2 ? -1 : 1, t1 = 0, rt = 0; const goal = o ? o.s.cx - d * (o.w + f.w) * .40 : 0;
  return act(f, { dur: 5, solo: 1, start: () => { sea(f).cut = true; f.slip = true; plop(f, 1); snd('slide', f, .3, .8); }, tick(f, dt, e, T) {
    if (!t1) {
      const k = ease(clamp(T / .38, 0, 1)); w.dy = D * k; w.a = Math.sin(T * 7) * .06 * k; f.lookAt = o || null; s.vcx += ((T > .3 ? d * 290 : 0) - s.vcx) * Math.min(1, dt * 9); if (s.cx < lo() && d < 0 || s.cx > hi() && d > 0) d = -d; if ((rt -= dt) < 0 && T > .3) { rt = .17; ripple(f, .5); if (chance(.4)) FX.bubbles(s.cx, f.lane - 14, 1, { life: .7 }); } hum('fin', 'under', f, .4, 1.2);
      if (e.up || rubbed(f, e) || T > (o ? 1.9 : 1.6) || o && T > .5 && Math.abs(s.cx - goal) < 26) { t1 = T; plop(f, 1.6); f.gape(.5, 2); s.vcx = 0; if (o && Math.abs(o.s.cx - s.cx) < (o.w + f.w) * .7) W.after(.16, () => jolt(o, d), o); } return false;
    }
    const u = (T - t1) / .5; s.vcx *= .8; if (u >= 1) { w.dy = w.a = 0; s.squash(420); chomp(f, null, 1); snd('flop', f, .5); return true; } w.dy = D * (1 - u) * (1 - u) - 4 * u * (1 - u) * f.h * .5; w.a = Math.sin(u * Math.PI) * .22 * d; if (sea(f).cut && u > .55) { sea(f).cut = false; ripple(f, 1); }
  }, end: f => { w.dy = w.a = 0; sea(f).cut = false; rest(f); } });
}
// 물속에서는 작아져서 잠수하고, 지느러미를 세운 채 왔다 갔다 하다가 앙!
function finTub(f) {
  const s = f.s, base = f.sizeTo, sl = f.slot, q = warp(f); let d = chance(.5) ? 1 : -1, t1 = 0; f.grow(base * .6); snd('bubble', f, .6);
  return act(f, { dur: 6, tick(f, dt, e, T) {
    const w = f.inW; if (!w) return true; q.dy *= t1 ? Math.exp(-16 * dt) : 1; if (!t1) {
      const B = W.bins.find(b => b.wet && s.cx > b.x0 && s.cx < b.x1), rim = B && B.mouth !== undefined ? B.mouth : w.top(s.cx); q.dy += (clamp(rim - f.h * .20 - (s.cy - s.ccy * f.h), 0, f.h * .8) - q.dy) * Math.min(1, dt * 7);   // 지느러미만 욕조 밖으로
      f.deep = 1; s.vcx += (d * 300 - s.vcx) * Math.min(1, dt * 7); s.want = d * .2 + Math.sin(T * 6) * .05; const m = f.w * .5 + 12; if (s.cx < w.x0 + m) d = 1; else if (s.cx > w.x1 - m) d = -1; if (chance(dt * 16)) w.poke && w.poke(s.cx - d * 20, 90, 18); if (chance(dt * 9)) FX.bubbles(s.cx - d * f.w * .3, w.top(s.cx) + 24, 1, { life: .6 }); hum('fin', 'under', f, .4, 1.2);
      const rb = rubbed(f, e); if (e.up || rb || T > 3) { t1 = T; f.deep = 0; f.grow(base); s.want = 0; if (rb && !e.up) { e.soft = 1; return false; } s.setV(0, -860);   // 씻겨 주기 시작하면 얌전히 떠올라요
        f.gape(.5, 2); w.poke && w.poke(s.cx, -480, 60); FX.splash(s.cx, w.top(s.cx), .8, w.tint && w.tint(s.cx, w.top(s.cx) + 20)); snd('splashB', f, .7); W.after(.25, () => chomp(f, null, 1), f); for (const o of W.friends) if (o !== f && o.ins === f.ins && f.ins) { o.shut = .5; o.skin.put('wet', .5, .3, .4, .5); W.after(.2, () => jolt(o), o); } }
    } else if (T > t1 + .9 || e.soft && Math.abs(q.dy) < 3) return true;
  }, end: f => { f.deep = 0; q.dy = 0; if (f.slot === sl) f.grow(base); rest(f); } });
}
POW.shark = {
  tap(f, z, p, n) { const e = f.eff.get('pw'); if (e) { e.up = 1; return true; } if (!can(f)) return false; if (p.held) return true; if (z === 'mouth' || z === 'nose') return chomp(f, p, n); if (f.inW) return finTub(f); if (loose(f) && low(f) && !f.onTop && !f.sup) return finLand(f); return chomp(f, p, n); },
  hold(f, z, p) { if (z !== 'mouth' && z !== 'nose' || !can(f)) return false; const a = f.an.m; if (!dangle(f, p, a[0], a[1])) return false; f.gape(.1, 1); snd('chomp', f, .7); f.s.squash(-300); FX.ring(p.x, p.y, 130, WH, .26, .9); f.say('앙앙!', { again: 3 }); return true; },
  idle(f) { if (f.inW) finTub(f); else if (loose(f) && !f.onTop && !f.sup) finLand(f); else chomp(f, null, 3); },
  picked: grabbed,
  // 날아오는 물건은 입으로 덥석. 톡하거나 조금 지나면 퉤
  update(f, dt) {
    hanging(f, dt); seaTick(f, dt); const L = gotOf(f); if (can(f) && !L.length && !doing(f)) for (const it of W.things) if (flying(it) && !(it.pbT > W.t)) { const m = f.pt('m', P1), d = Math.hypot(it.x - m.x, it.y - it.h / 2 - m.y); if (d < f.w * 1.1) f.want1 = 2; if (d < f.w * .34) { keep(f, it); chomp(f, null, 1); break; } }
    if (L.length) { const q = L[0], it = q.it, m = f.pt('m', P1); q.t += dt; it.x = m.x; it.y = m.y + it.h * .5; it.rot = Math.sin(W.t * 9) * .12; it.z = f.z + .5; if (q.t > 2.6 || !can(f) && !f.held) { it.pbT = W.t + 1; letGo(f, q, (s => s < W.cam.x + W.vw / 2 ? 1 : -1)(f.x) * rnd(180, 320), -560); f.gape(.3, 1.9); snd('spit', f, .7); f.s.squash(300); f.laugh(true); } }
  },
  water(f, w, h) { if (f.deep) f.s.vcy += G * .62 * h * clamp((f.sub || 0) + .4, 0, 1); }, under: seaUnder, draw: seaOver,
};

// ================= 고래 =================
// 물기둥: 머리 위 숨구멍에서 솟아요. 꼭대기에 올라탄 친구나 물건은 같이 올라가서 둥실둥실
const JA = new Float32Array(48), JB = new Float32Array(48), JC = new Float32Array(48), RAIN = [[1, .42, .48], [1, .68, .32], [1, .92, .42], [.5, .9, .55], [.42, .76, 1], [.72, .58, 1]];
class Jet extends Thing {
  constructor(f, H, dur, big) {
    super({ x: f.x, y: f.headY, w: 96, h: 10, z: f.z + .4, ghost: true, f, to: H, dur, big, H: 0, T: 0, acc: 0, bow: 0, bowTo: 0 });
    this.top = W.top({ own: this, x0: 0, x1: 0, fy: () => this.y - this.H, z: this.z, tol: 90, no: t => t === f, live: true });
  }
  free() { W.untop(this.top); if (this.f.jet === this) this.f.jet = null; }
  rider() { for (const t of W.things) if (t !== this.f && (t.isFriend ? t.sup === this.top && t.mode === 'free' : t.rest === this.top)) return t; return null; }
  update(dt) {
    const f = this.f, q = f.s.at(.41, .05, P1), on = this.T < this.dur && !f.dead && !f.glass && !f.hide, r = this.r = this.rider(), t = this.top; this.T += dt; this.x = q.x; this.y = q.y + 8; this.z = f.z + .4; let to = on ? this.to * (1 + Math.sin(W.t * 17) * .03) : 0; if (r) to = Math.min(to, Math.max(60, this.y - r.h * 1.02 - 26)); to = Math.max(0, Math.min(to, this.y - 78));
    this.H += clamp(to - this.H, -1000 * dt, 720 * dt); if (!on && this.H < 10) { W.remove(this); return; } t.x0 = this.x - 50; t.x1 = this.x + 50; t.z = this.z; t.vx = f.s.vcx * .5; this.bow += ((this.bowTo && on ? 1 : 0) - this.bow) * Math.min(1, dt * 3); hum('jet', 'spray', f, .45, .9);
    if (r && r.isFriend) { const s = r.s; s.vcx += ((this.x - s.cx) * 10 + Math.sin(W.t * 5) * 40 - s.vcx) * Math.min(1, dt * 8); if (!(r.jtT > W.t)) { r.jtT = W.t + rnd(.9, 1.6); r.laugh(true); r.shut = .4; s.wobble(chance(.5) ? 300 : -300); } }
    this.acc += dt * (15 + this.big * 9); while (this.acc > 1) { this.acc--; const d = chance(.5) ? 1 : -1; drop(this.x + d * rnd(10, 28), this.y - this.H, d * rnd(60, 210 + this.big * 60), -rnd(60, 240), { s: 14, no: f }); }
  }
  draw(R) {
    const H = this.H, x = this.x, y = this.y, n = 14, w = 20 + this.big * 7, t = W.t; if (this.bow > .02) this.rainbow(R); FX.icon(K.foam, x, y - 4, w * 2.5, WH, .95, t);
    for (let i = 0; i < n; i++) { const k = i / (n - 1), X = x + Math.sin(k * 5 - t * 15) * 3.5 * k, h = w * (1.12 - .34 * k + .8 * smooth(.84, 1, k)) + Math.sin(k * 9 - t * 24) * 2.2, j = i * 2; JA[j] = X - h; JB[j] = X - h * .15; JC[j] = X + h; JA[j + 1] = JB[j + 1] = JC[j + 1] = y - H * k; }
    const c = col(.36, .74, .99, .92), m = col(.90, .98, 1, .97); R.strip(null, JA, JB, n, c, m); R.strip(null, JB, JC, n, m, c); const X = JB[n * 2 - 2] + w * .1, Y = y - H;
    for (let i = 0; i < 7; i++) { const p = (t * 2.1 + i * .37) % 1; FX.icon(K.ball, x + Math.sin(i * 2.4) * w * .42, y - H * p, w * .3, WH, .75, 0, false, 2.6); }
    for (let i = 0; i < 18; i++) { const p = (t * 1.35 + i * .217) % 1, d = i % 2 ? 1 : -1, A = 46 + (i * 37 % 60) * (1 + this.big * .4), B = 50 + (i * 23 % 40), vx = d * A, vy = -B * 4 * (1 - 2 * p) + 330 * p; FX.icon(K.drop, X + d * 8 + vx * p, Y - B * 4 * p * (1 - p) + 165 * p * p, 24 - 8 * p, AQ, p > .75 ? (1 - p) * 4 : 1, Math.atan2(vy, vx) + 4.712); }
    for (let i = 0; i < 5; i++) { const a = [0, -1.05, 1.05, -.5, .55][i], b = [0, .30, .25, -.42, -.48][i]; FX.icon(K.foam, X + a * w * 1.25, Y + b * w + Math.sin(t * 13 + i * 2) * 4, w * (i ? 1.75 : 2.5), WH, .97, i + t * .8); }
  }
  // 물보라에 뜬 작은 무지개(양 끝은 구름)
  rainbow(R) { const cx = this.f.s.cx, cy = this.y + 46, r0 = 205, n = 20, k = this.bow, a = Math.PI * 1.04, sw = Math.PI * .92 * clamp(k * 1.4, 0, 1); for (let c = 0; c < 6; c++) { const r = r0 - c * 13; for (let i = 0; i < n; i++) { const q = a + sw * i / (n - 1); JA[i * 2] = cx + Math.cos(q) * r; JA[i * 2 + 1] = cy + Math.sin(q) * r; } R.line(JA, n, 14, col(...RAIN[c], .72 * k)); } for (const d of [-1, 1]) for (let i = 0; i < 3; i++) FX.icon(K.foam, cx + d * (r0 - 34) + (i - 1) * 34, cy - 4 - (i === 1 ? 14 : 0), (i === 1 ? 74 : 56) * k, WH, k, i); }
}
function spout(f, H, dur = 1.3, big = 0, bow = 0) {
  let j = f.jet; if (j && j.T < j.dur) { j.to = Math.min(480, Math.max(j.to, H)); j.dur = Math.max(j.dur, j.T + dur); j.big = Math.max(j.big, big); }
  else { if (j) W.remove(j); j = f.jet = W.add(new Jet(f, H, dur, big)); snd('spout', f, .55, 1.12 - big * .14); f.s.squash(-420 - big * 160); f.gape(.35, 1.5); W.emit('spout', j.x, j.y, f); } if (bow) { j.bowTo = 1; if (W.placeAt(f.x).out) Sky.bow = 1; } return j;
}
POW.whale = {
  tap(f, z, p, n) {
    if (!can(f)) return false; if (p.held) return true; const k = f.spN = W.t - (f.spT || -9) < 5 ? f.spN + 1 : 1; f.spT = W.t; f.s.squash(520); f.shut = .22; snd('gulp', f, .4, 1.2);
    W.after(.12, () => { if (!can(f)) return; const g = k % 3 === 0; spout(f, g ? 440 : 120 + k % 3 * 90, g ? 2.6 : 1.3, g ? 1 : 0, g); if (g) { Glass.drops(7); W.shake(5); if (!V.say(['저기 봐요! 고래가 물을 뿜어요!', '푸우우!'], { pri: 0, again: 60 })) f.laugh(true); } }, f); return true;
  },
  // 꾹 누르고 있으면 누르는 동안 점점 높이 솟아요
  hold(f, z, p) { if (!can(f)) return false; f.jetP = p; f.jH = 110; return true; },
  shaken(f) { snd('spout', f, .7); for (let i = 0; i < 18; i++) W.after(i * .02, () => { const a = f.s.at(.41, .05, P2); drop(a.x, a.y, rnd(-420, 420), -rnd(100, 520), { s: 16, no: f }); }, f); },
  idle(f) { f.s.squash(420); f.puffC = .07; snd('ah', f, .3, .8); W.after(.5, () => { f.puffC = 0; if (can(f)) spout(f, f.slot ? 200 : 280, 2.6, 0, 1); }, f); },
  update(f, dt) { const p = f.jetP; if (!p) return; if (f.ptr !== p || p.mode !== 'press' && !p.rub || !can(f)) { f.jetP = null; f.s.press = 0; return; } f.jH = Math.min(450, f.jH + dt * 170); f.s.press = .22 + .05 * Math.sin(W.t * 32); f.shut = .1; spout(f, f.jH, .3, f.jH > 340 ? 1 : 0, f.jH > 340); },
};

// ================= 돌고래 =================
// 바닥을 바다처럼 넘실넘실 뛰어다니고, 물에서는 솟구쳐 공중제비. 머리로 공을 통통 튕기다가 던져 줘요
function porpoise(f) {
  const w = warp(f), s = f.s, D = f.h * 1.12, A = .84, q = sea(f); let d = s.cx > W.cam.x + W.vw / 2 ? -1 : 1, k = -1; const turn = () => { if (s.cx + d * 340 * A < lo(140) || s.cx + d * 340 * A > hi(140)) d = -d; }; turn();
  return act(f, { dur: 9, solo: 1, start(f, e) { e.k = -1; e.more = 0; f.slip = true; q.k = 0; s.squash(-300); snd('whoosh', f, .25, 1.1); }, tick(f, dt, e, T) {
    s.vcx += (d * 340 - s.vcx) * Math.min(1, dt * 9); if (T < .46) { const u = T / .46; w.dy = -4 * u * (1 - u) * f.h * .44 + D * u * u; w.a = d * 2.7 * u; q.k = smooth(.3, .7, u); if (u > .45 && !q.cut) q.cut = true; return false; }
    const t = (T - .46) / A, i = t | 0, u = t - i, L = 2 + e.more; if (i > L) { w.dy = w.a = 0; s.squash(560); s.vcx = d * 60; snd('flop', f, .6); FX.dust(f.x, f.lane, .8); f.laugh(true); return true; }
    if (i !== k) { k = e.k = i; turn(); plop(f, 1.3); let m = 0; for (const o of W.friends) if (o !== f && loose(o) && o.air < .12 && !o.busy && Math.abs(o.s.cx - s.cx) < 520) W.after(.12 + .1 * m++, () => o.hop(0, 1.1), o); }
    if (i < L) { w.dy = D - (D + f.h * .34) * Math.sin(Math.PI * u); w.a = d * (.25 + 2.65 * u); q.k = w.dy > f.h * .1 ? 1 : Math.max(0, 1 + (w.dy - f.h * .1) / (f.h * .3)); if (u > .86 && !e['p' + i]) { e['p' + i] = 1; plop(f, 1); } }
    else { w.dy = D * (1 - u) - 4 * u * (1 - u) * (f.h * .5 + D * .5); w.a = d * (.25 + (TAU - .25) * ease(u)); q.k = Math.max(0, 1 - u * 2.6); if (u > .45) q.cut = false; } return false;
  }, end: f => { w.dy = w.a = 0; q.cut = false; q.k = 1; rest(f); } });
}
// 물속에서 솟구쳐 공중제비를 돌고 다시 풍덩(욕조 안에서는 물 밖에 나와도 inW가 그대로라서, 잠긴 비율 sub로 재요)
function leap(f, n = 1, V0 = 760 + Math.min(n, 3) * 45, turns = n > 2 ? 2 : 1) {
  const s = f.s, d = chance(.5) ? 1 : -1; let out = 0; return act(f, { dur: 2.4, start() { s.squash(-460); f.cry(.9); const w = f.inW; if (w) { FX.splash(s.cx, w.top(s.cx), .9); snd('splash', f, .7); w.poke && w.poke(s.cx, -420, 60); } }, tick(f, dt, e, t) {
    const w = f.inW; if (!w) return true; if (!out && f.sub > .07) { if (t > .5) return true; s.setV(s.vcx * .8, -V0); return false; } if (!out) { out = t; f.gape(.7, 1.6); FX.splash(s.cx, w.top(s.cx), .5); }
    if (t - out > .14 && f.sub > .1 && s.vcy > 0) { splashIn(f, w); return true; } s.right = 0; s.w0 = d * TAU * turns / (2 * V0 / G); return false;
  }, end: rest });
}
// 풍덩! 물을 튀기고 같은 물에 있는 친구들을 깜짝 놀래켜요
const splashIn = (f, w) => { if (w.enter) w.enter(f, Math.max(500, f.s.vcy), f.s.cx); f.laugh(true); for (const o of W.friends) if (o !== f && f.ins && o.ins === f.ins) { o.skin.put('wet', .5, .3, .4, .5); jolt(o); } };
function juggle(f, it, n = 3) { const q = keep(f, it); f.jug = { q, t: .5, H: Math.max(150, f.headY - it.h * .5 - it.y + it.h / 2), n, c: 0, x: it.x, y: it.y, age: 0 }; return true; }
function juggling(f, dt) {
  const j = f.jug; if (!j) return; const it = j.q.it; if (it.slot !== j.q) { f.jug = null; return; } if (!can(f)) { letGo(f, j.q, 0, -260); f.jug = null; return; }
  j.age += dt; j.t += dt / (.30 + Math.sqrt(j.H) * .021); const a = f.s.at(.38, .06, P1);
  if (j.t >= 1) {
    j.t -= 1; j.c++; f.s.squash(330); snd('boing', f, .5, 1 + Math.min(8, j.c) * .07); FX.ring(a.x, a.y, 90, WH, .22, .7); j.H = j.H0 || 130; it.vr = rnd(4, 9) * (chance(.5) ? 1 : -1); if (--j.n < 0) {
      f.jug = null; const o = pal(f, 800), T = .95, tx = o ? o.s.cx : clamp(f.x + (f.x > W.cam.x + W.vw / 2 ? -380 : 380), lo(), hi()), ty = o ? o.headY : f.lane; letGo(f, j.q, (tx - it.x) / T, (ty - it.y) / T - .5 * G * T); it.pbT = W.t + 1.6; if (o) f.lookAt = o, W.after(1, () => { f.lookAt = null; }, f); snd('whoosh', f, .5); f.s.squash(-380); f.laugh(); return; }
  }
  const k = Math.min(1, j.age / .22), y = a.y + 6 - 4 * j.t * (1 - j.t) * j.H; it.x = lerp(j.x, a.x, k); it.y = lerp(j.y, y, k); it.rot += it.vr * dt; it.z = f.z + .5; f.gape(.1, 1.3);
}
POW.dolphin = {
  tap(f, z, p, n) {
    if (!can(f)) return false; if (p.held) return true; const j = f.jug; if (j) { j.n = Math.min(9, j.n + 2); j.H0 = Math.min(300, (j.H0 || 130) + 55); f.s.squash(-260); snd('hop', f, .4, 1.4); return true; }
    if (z === 'head' || z === 'nose') { let b = f.ball; if (!b || b.dead || b.held || b.slot || !W.seen(b.x, 0)) { if (b && !b.dead && !b.held && !b.slot) W.remove(b); const a = f.s.at(.38, .06, P1); b = f.ball = W.add(new Toy(a.x, Math.max(20, a.y - 360), BALL)); snd('zip', f, .4); } return juggle(f, b); }
    if (f.inW) return leap(f, n); const e = f.eff.get('pw'); if (e) { if (e.more < 3 && e.k < 2 + e.more) e.more++; snd('squeak', f, .3, 1.3 + e.more * .15); f.gape(.4, 1.6); return true; }
    return loose(f) && low(f) && !f.onTop && !f.sup ? porpoise(f) : POW.dolphin.tap(f, 'head', p, n);
  },
  idle(f) { if (f.inW) leap(f, 2); else if (loose(f) && !f.onTop && !f.sup) porpoise(f); else POW.dolphin.tap(f, 'head', {}, 1); },
  picked: grabbed, update(f, dt) { warm(f, 'ball'); seaTick(f, dt); juggling(f, dt); if (!f.jug && can(f) && !doing(f)) for (const it of W.things) if (flying(it) && !(it.pbT > W.t)) { const a = f.s.at(.38, .12, P1); if (Math.hypot(it.x - a.x, it.y - it.h / 2 - a.y) < f.w * .55) { juggle(f, it); break; } } },
  under: seaUnder, draw: seaOver,
};

// ================= 문어 =================
// 던지면 화면 유리에 빨판으로 뽁! 붙어서 한 발 한 발 뽁뽁 내려와요. 떼려면 여덟 개가 하나씩 뽁뽁뽁. 친구 머리에 떨어지면 모자가 되고 그 친구 색으로 변해요
const INK = [.22, .14, .40], HUES = [[.45, 1, .5], [.42, .72, 1], [1, .88, .3], [.78, .52, 1], [1, .58, .25]], TONE = {};
for (const [c, L] of [[[1, .84, .3], 'lion giraffe chick'], [[1, .6, .28], 'fox squirrel tiger fish'], [[.82, .58, .38], 'bear monkey deer raccoon puppy'], [[.86, .91, 1], 'panda sheep rabbit koala cat elephant'], [[.42, .72, 1], 'shark whale penguin'], [[.5, 1, .45], 'turtle'], [[1, .36, .32], 'crab'], [[.76, .56, 1], 'dolphin']]) for (const k of L.split(' ')) TONE[k] = c;
const hue = (f, c, t = 6) => { const q = f.hueQ || (f.hueQ = { c: c.slice(), to: c, t, k: 0 }); q.to = c; q.t = t; };
const hueTick = (f, dt) => { const q = f.hueQ, T = f.skin.tint; if (!q || f.has('fire') || f.has('ice')) return; q.t -= dt; q.k += ((q.t > 0 ? .9 : 0) - q.k) * Math.min(1, dt * 6); for (let i = 0; i < 3; i++) T[i] = q.c[i] += (q.to[i] - q.c[i]) * Math.min(1, dt * 8); T[3] = q.k; if (q.t < 0 && q.k < .02) { f.hueQ = null; T[3] = 0; } };
const crown = (o, out) => o.s.at(o.an.f[0], Math.max(.04, o.an.f[1] - .17), out);          // 친구 머리 꼭대기
const cups = (f, n = 6, a = .8) => { for (let i = 0; i < n; i++) { const p = f.s.at(.1 + .8 * i / (n - 1), .84 + .08 * Math.sin(i * 2.6), P3); FX.add({ k: K.ring, x: p.x, y: p.y, s0: 12, s1: 38, life: .75, c: WH, a, z: 1, fout: .7 }); } };
function stickOn(f, x, y) {
  const s = f.s; let st = -3, side = 1; x = clamp(x, lo(f.w * .42), hi(f.w * .42)); y = clamp(y, f.h * .46, 560); f.thrown = f.flew = f.tossed = false; S.play('pop', { x, v: .8, p: .75 }); FX.ring(x, y, f.w * 1.5, WH, .3, .8); W.shake(3); s.setV(0, 0); hue(f, W.placeAt(x).id === 'bath' ? [.34, 1, .70] : [.36, .76, 1], 5); f.cup = 1;
  const y0 = y; ride(f, { u: .5, v: .45, z: 2950, k: .45, dur: 14, easy: true, at(e, o) { o.x = x; o.y = y; }, tap: (f, z, p) => { snd('pop', f, .8, rnd(.9, 1.4)); s.squash(380); s.wobble(rnd(-300, 300)); f.laugh(); return true; }, tick(f, dt, e, T) {
    if (T < .1 && !e.c1) { e.c1 = 1; s.squash(520); cups(f, 8); } if (T < .95) return false; const q = (T - .95) / .3, i = q | 0, u = q - i; y = y0 + 56 * (i + ease(Math.min(1, u * 1.5))); e.a = side * .16 * Math.sin(Math.PI * Math.min(1, u * 1.3)); if (i !== st) { st = i; side = -side; cups(f, 4, .6); snd('pop', f, .5, 1 + (i % 4) * .09); s.squash(-190); if (i === 1) f.say('흐물흐물!', { again: 5 }); } return s.cy + s.foot > f.lane - 10;
  }, end(f, e, self) { f.cup = 0; if (self) { s.setV(0, 0); s.squash(260); f.laugh(); } else f.peelAt = { x, y, t: W.t }; } });
}
// 붙은 채로 잡아당기면 빨판이 하나씩 떨어져요. 여덟 개가 다 떨어지기 전에 놓으면 도로 뽁!
function peeling(f) {
  const q = f.peel, s = f.s, p = f.ptr; if (!q) return; if (!f.held || !p) { f.peel = null; if (!f.slot) s.drop('seat'); if (f.mode === 'free') stickOn(f, q.x, q.y); return; }
  f.popT = W.t; const d = Math.hypot(p.x - q.x, p.y - 40 - q.y); if (d > 34 + (8 - q.n) * 24 && W.t > q.t) { q.n--; q.t = W.t + .055; const a = Math.atan2(p.y - q.y, p.x - q.x) + rnd(-1.3, 1.3); snd('pop', f, .6, .8 + (8 - q.n) * .09); FX.ring(q.x - Math.cos(a) * f.w * .32, q.y - Math.sin(a) * f.h * .3, 70, WH, .3, .9); s.wobble(q.n % 2 ? 260 : -260); f.gape(.12, 1.6); } if (q.n > 0) return;
  f.peel = null; s.drop('seat'); snd('pop', f, .8, .6); snd('boing', f, .25); s.squash(-620); FX.burst(K.ring, q.x, q.y, 8, { sp: 260, s: 20, s1: 40, g: 0, life: .5, rot: 0, vr: 0 }); f.laugh(true);
}
function hat(f, o) {
  const s = f.s; f.thrown = f.flew = f.tossed = false; snd('pop', f, .7, .85); o.s.squash(380); o.shut = .5; W.after(.3, () => o.laugh(true), o); hue(f, TONE[o.id] || [1, .66, .78], 13);
  ride(f, { host: o, z: .7, u: .5, v: .82, big: .62, k: .5, dur: 14, at: (e, q) => crown(o, q), tap: f => { snd('pop', f, .7, 1.2); s.squash(420); hue(f, pick(HUES), 6); o.s.squash(200); f.laugh(); return true; }, tick(f, dt, e, T) { e.a = Math.sin(T * 2.2) * .07; if ((T / 2.6 | 0) !== (e.n | 0)) { e.n = T / 2.6 | 0; s.squash(-260); cups(f, 4, .5); snd('pop', f, .4, 1.3); o.s.squash(160); } return T > 12; }, end(f, e, self) { if (!self) return; s.setV((o.s.cx > W.cam.x + W.vw / 2 ? -1 : 1) * 300, -520); snd('pop', f, .7); } });
}
const ui = (x, y) => { const v = W.view; return [(x - v.x) / v.w * W.vw, (y - v.y) / v.h * 800]; };
// 먹물 푸! 화면 유리에 철퍽 묻고(문질러 닦아요), 옆 친구에게도 튀어요
function inkShot(f, n) {
  const s = f.s; s.squash(-360); f.gape(.45, 1.7); snd('ah', f, .3, 1.4); W.after(.16, () => {
    const m = f.pt('m', {}), big = !(f.inkT > W.t), k = big ? n % 3 === 0 ? 3 : 1 : 0; snd('spit', f, .8, .85); s.squash(420); FX.burst(K.drop, m.x, m.y, 12, { sp: 420, wd: 2.4, s: 24, s1: 10, c: INK, g: 1100, life: .6, aim: true }); FX.poof(m.x, m.y, .8, INK);
    if (big) f.inkT = W.t + 5; for (let i = 0; i < k; i++) { const x = m.x + rnd(-210, 210), y = m.y - rnd(60, 230); FX.add({ k: K.splat, x: m.x, y: m.y, vx: (x - m.x) / .2, vy: (y - m.y) / .2, s0: 14, s1: 150, life: .2, c: INK, fout: 0, z: 2, st: i * .09, end: () => { const u = ui(x, y); Glass.splat(u[0], u[1], { r: rnd(44, 62), c: INK, a: .9, drip: 2 }); S.play('splat', { x, v: .6, p: rnd(.9, 1.2) }); } }); }
    const o = pal(f, 330); if (o) W.after(.12, () => { const L = o.s.cx < f.s.cx ? .8 : .2; for (let i = 0; i < 3; i++) o.skin.put('paint', L + rnd(-.12, .12), rnd(.4, .85), rnd(.07, .12), .9, INK); jolt(o, Math.sign(o.s.cx - f.s.cx), .7); }, o); f.laugh(true);
  }, f); return true;
}
// 욕조에서 간지럽히면 먹물이 구름처럼 번져요
function inkCloud(f, k) {
  const s = f.s, w = f.inW; f.shut = .7; f.gape(.6, 1.7); snd('squish', f, .8, .7); snd('bubble', f, .7); s.squash(480); for (let i = 0; i < 4 + k * 3; i++) W.after(i * .06, () => { if (!f.inW) return; const b = f.pt('b', P1), x = b.x + rnd(-50, 50) * k, y = Math.min(w.bottom - 20, b.y + rnd(-6, 34)); w.dye(x, y, 26 + 12 * k, INK, .95); w.stir(x, y, rnd(-800, 800), rnd(-420, 80), 60); if (i % 2) FX.bubbles(x, w.top(x) + 6, 1, { life: .8, c: [.8, .74, .95] }); }, f);
  if (k > 1) { w.poke(s.cx, -260, 70); for (const o of W.friends) if (o !== f && f.ins && o.ins === f.ins) W.after(.3, () => { o.skin.put('paint', rnd(.3, .7), .8, .2, .8, INK); jolt(o); }, o); } W.after(.25, () => f.tickle(), f); return true;
}
// 흐물흐물 녹아서 납작해졌다가 뽀용!
const goo = f => { const w = warp(f), s = f.s; w.fn = (s, w) => { const k = f.gooK || 0; if (k < .01) return; const b = s.cy + s.foot, x = s.x, y = s.y; for (let q = 0; q < N; q++) { y[q] = b + (y[q] - b) * (1 - .60 * k); x[q] = s.cx + (x[q] - s.cx) * (1 + .40 * k) + Math.sin(y[q] * .06 + W.t * 9) * 5 * k; } }; return act(f, { dur: 2, start() { snd('slurp', f, .6, .7); f.say('흐물흐물!', { again: 4 }); }, tick(f, dt, e, T) { f.gooK = T < .22 ? ease(T / .22) : T < 1 ? 1 : Math.max(0, 1 - (T - 1) / .1); if (T < 1) f.shut = .1; if (T >= 1.1) { s.squash(-900); snd('boing', f, .3); s.push(0, -330); f.laugh(true); return true; } }, end() { f.gooK = 0; } }); };
POW.octo = {
  tap(f, z, p, n) {
    if (!can(f)) return false; if (p.held) return true; if (z === 'mouth' || z === 'nose') return inkShot(f, n); if (z === 'head' || !f.inW && !(loose(f) && low(f))) { f.hueN = (f.hueN | 0) + 1; hue(f, HUES[f.hueN % HUES.length], 7); f.s.squash(n % 2 ? 420 : -420); f.s.wobble(260); snd('magic', f, .4, .9 + f.hueN % 5 * .1); FX.sparkle(f.s.cx, f.s.cy, 5, f.w * .5); if (!f.say('흐물흐물!', { again: 6 })) f.laugh(); return true; }
    if (f.inW) return inkCloud(f, n % 3 === 0 ? 2.4 : 1); return goo(f);
  },
  rub(f, u, v) { if (!f.inW || v < .35 || f.inkR > W.t) return false; f.inkR = W.t + 2.4; f.rubA = 0; return inkCloud(f, 1.6); },
  // 허공에서 손을 놓기만 해도 유리에 뽁 붙어요(아래가 욕조면 풍덩)
  thrown(f) { f.tossed = true; return true; }, dropped(f) { const o = onto(f); if (o) hat(f, o); else if (!f.tossed && lift(f) > 120 && !overBin(f) && !overPal(f)) stickOn(f, f.s.cx, f.s.cy); }, picked(f, p) { grabbed(f); f.thrown = f.tossed = false; f.flyT = 0; const a = f.peelAt; f.peelAt = null; if (a && W.t - a.t < .1) { const g = f.s.grab('seat', a.x, a.y, .42); g.k = .34; f.peel = { x: a.x, y: a.y, n: 8, t: 0 }; } },
  land(f) { const o = f.onTop; f.tossed = false; if (!o || o.mode === 'sleep') return false; hat(f, o); return true; },
  idle(f) { if (loose(f) && !f.onTop) { f.launch(0, -1050); f.tossed = true; snd('boing', f, .3); } else { let i = 0; const g = () => { if (i++ < 6 && can(f)) { hue(f, HUES[i % 5], .5); f.s.squash(i % 2 ? 300 : -300); snd('pop', f, .35, .9 + i * .08); W.after(.36, g, f); } }; g(); f.say('흐물흐물!', { again: 5 }); } },
  update(f, dt) { hueTick(f, dt); peeling(f); const s = f.s; if (f.thrown && !f.tossed && Math.abs(s.vcx) > 420) f.tossed = true; if (!f.tossed || !loose(f)) return; f.flyT = f.air > 0 ? (f.flyT || 0) + dt : 0; if (f.air < .04) return; const L = lo(f.w * .4), Q = hi(f.w * .4); if (s.cx < L && s.vcx < 0 || s.cx > Q && s.vcx > 0 || s.cy < f.h * .46 && s.vcy < 0 || f.flyT > .16 && s.vcy > -170 && s.cy < 565) stickOn(f, s.cx, s.cy); },
};

// ================= 거북이 =================
// 톡하면 등딱지 속으로 쏙. 똑똑 두드리면 깜깜한 구멍에서 눈만 깜빡, 세 번 두드리면 까꿍. 던지거나 휙 치면 팽이처럼 빙그르르
const veil = (f, on) => { f.skin.alpha = on ? 0 : 1; if (f.veil0) return; f.veil0 = true; const a = f.drawSuds, b = f.drawSticks; f.drawSuds = function () { if (this.skin.alpha > .02) a.call(this); }; f.drawSticks = function (R) { if (this.skin.alpha > .02) b.call(this, R); }; };   // 몸을 안 보이게(붙은 것까지)
const SPOT = [[0, .84, .17], [1.05, .84, .15], [-1.05, .84, .15], [2.1, .82, .16], [3.14, .84, .17], [-2.1, .82, .16], [.52, .52, .20], [1.57, .50, .20], [2.62, .52, .20], [-.52, .52, .20], [-1.57, .50, .20], [-2.62, .52, .20]];
function shell(f, mode = 'peek') {
  const w = warp(f), s = f.s, q = { k: 0, th: 0, om: 0, n: 0, sq: 0, sv: 0, lid: 0, mode, out: 0 }; let step = 0, d = s.cx > W.cam.x + W.vw / 2 ? -1 : 1; w.fn = (s, w) => { const k = f.sh ? f.sh.k : 0; if (k < .01) return; const m = 1 - .72 * k, b = s.cy + s.foot - f.h * .1 * k, x = s.x, y = s.y; for (let i = 0; i < N; i++) { x[i] = s.cx + (x[i] - s.cx) * m; y[i] = b + (y[i] - b) * m; } };
  return act(f, { dur: 14, start() { f.sh = q; snd('zip', f, .5, 1.2); snd('tok', f, .4, .8, { d: .1 }); s.squash(300); }, tick(f, dt, e, T) {
    q.sv += (-q.sq * 420 - q.sv * 11) * dt; q.sq += q.sv * dt; q.lid -= dt; if (q.lid < -.12) q.lid = rnd(.5, 1.8); if (q.out) { const u = (T - q.out) / .16; q.k = 1 - u; if (f.skin.alpha < 1 && u > .1) veil(f, 0); if (u >= 1) { s.squash(-720); return true; } return false; } q.k = Math.min(1, T / .13); if (q.k > .85 && f.skin.alpha) veil(f, 1); q.th += q.om * dt;
    if (q.mode === 'spin') { f.slip = true; s.want = 0; const v = s.vcx, g = f.air > .03; q.om += ((g ? 20 * d : v * .032) - q.om) * Math.min(1, dt * 6); if (v) d = Math.sign(v); hum('spin', 'whoosh', f, clamp(Math.abs(v) / 1600, .05, .4), 1.3); if (s.cx < lo(90) && v < 0 || s.cx > hi(90) && v > 0) { s.vcx = -v * .88; hitBy(f, q); W.shake(4); } if (!g) { bowl(f, q); if (chance(dt * 14)) FX.dust(s.cx - d * 60, f.lane, .25); } if (!g) s.vcx *= Math.exp(-.3 * dt); if (T > .5 && !g && Math.abs(v) < 90 || T > 3.4) { f.dizzy = 1.5; q.th = 0; popOut(f, q, T); } }
    else { q.om = 0; if (q.mode === 'walk' && T > .7 && T < 2.5) { s.vcx += (d * 130 - s.vcx) * Math.min(1, dt * 10); if ((step -= dt) < 0) { step = .24; q.sv += 3; q.tilt = -(q.tilt || .1); snd('tok', f, .25, 1.3); } if (s.cx < lo(130)) d = 1; else if (s.cx > hi(130)) d = -1; } else q.tilt = 0; if (T > (q.mode === 'walk' ? 3 : 3.6) + q.n * .8) popOut(f, q, T); if (f.thrown && Math.abs(s.vcx) > 200) { q.mode = 'spin'; e.T = 0; } } return false;
  }, end() { f.sh = null; veil(f, 0); rest(f); } });
}
const popOut = (f, q, T) => { q.out = T; snd('tok', f, .5, 1.5); FX.poof(f.s.cx, f.s.cy, .8); FX.stars(f.s.cx, f.s.cy - 40, 4); W.after(.18, () => { f.gape(.6, 1.7); if (loose(f) && f.air < .12) f.s.push(0, -420); f.laugh(true); }, f); }, hitBy = (f, q) => { q.sv += 9; snd('bonk', f, .6, rnd(1, 1.25)); FX.add({ k: K.bang, x: f.s.cx + Math.sign(f.s.vcx) * -70, y: f.lane - 60, s0: 24, s1: 90, life: .22, c: [1, .95, .6], a: .9 }); };
// 팽이가 되어 미끄러지며 볼링: 부딪힌 친구는 폴짝, 물건은 데굴데굴
function bowl(f, q) { const s = f.s, v = s.vcx; if (Math.abs(v) < 160) return; for (const o of W.friends) if (o !== f && loose(o) && !(o.knT > W.t) && Math.abs(o.s.cx - s.cx) < (f.w + o.w) * .42 && (o.s.cx - s.cx) * v > 0) { o.knT = W.t + .7; jolt(o, Math.sign(v), 1.15); hitBy(f, q); s.vcx *= .94; } for (const t of W.things) if (small(t, 190) && Math.abs(t.x - s.cx) < 100 && Math.abs(t.y - f.lane) < 90 && (t.x - s.cx) * v > 0) t.shove(0, v * .9 + Math.sign(v) * 160); }
function drawShell(f, R) {
  const q = f.sh; if (!q || q.k < .3) return; const s = f.s, k = .7 + .3 * q.k, Z = f.w * 1.38 * k * (1 + q.sq * .5), H = Z * .70 * (1 - q.sq), x = s.cx, b = s.cy + s.foot + 5, tl = q.mode === 'spin' ? Math.sin(q.th * 1.7) * .07 : (q.tilt || 0) + Math.sin(W.t * 3) * .015, c = Math.cos(tl), n = Math.sin(tl), at = (X, Y) => { P3.x = x + X * c - Y * n; P3.y = b + X * n + Y * c; return P3; }; let p = at(0, -H / 2); R.spr(W.tex('pw_shell'), p.x, p.y, Z, H, { rot: tl });
  for (const [ph, v, r] of SPOT) { const a = ph + q.th, cz = Math.cos(a); if (cz < .08 || Math.abs(ph) < .6 && v < .6) continue; const rad = Z * .47 * Math.sqrt(1 - (v - .2) * (v - .2) * 1.45); p = at(Math.sin(a) * rad, -H * v); FX.icon(K.ball, p.x, p.y, Z * r * (.35 + .65 * cz), SHL[0], .9 * Math.min(1, cz * 4), tl, false, (.62 + .2 * (1 - v)) / (.35 + .65 * cz)); }
  const cz = Math.cos(q.th); if (cz > .06) { p = at(Math.sin(q.th) * Z * .36, -H * .37); const px = p.x, py = p.y, e = Z * .52 * cz; FX.icon(K.ball, px, py, e * 1.13, SHL[1], 1, tl, false, .40 * Z / e); FX.icon(K.ball, px, py + 1, e, SHL[2], 1, tl, false, .39 * Z / e); if (cz > .55 && q.k > .9) R.spr(W.tex('fc_eyes'), px + Math.sin(W.t * 1.3) * 3, py + 1 + Math.sin(W.t * 2) * 1.5, e * .80, e * .43 * (q.lid < 0 ? .1 : 1), { rot: tl }); }
}
POW.turtle = {
  tap(f, z, p, n) {
    const q = f.sh; if (q) { if (q.out || q.mode === 'spin') return true; q.n++; q.sv += 8; q.lid = -.05; snd('tok', f, .8, 1 + q.n * .14); snd('tok', f, .6, 1.1 + q.n * .14, { d: .11 }); if (q.n > 2) popOut(f, q, f.eff.get('pw').T); else if (q.n === 1) f.say('어라? 누가 만졌지?', { again: 12 }); return true; }
    if (!can(f)) return false; if (p.held) return true; return shell(f);
  },
  // 등딱지를 문지르면 뽀드득 반짝
  rub(f, u, v, l, p) { if (!f.sh || f.sh.mode === 'spin') return false; S.keep('pol', 'squeakL', clamp(l / 20, .1, .45), 1.25, p.x); if (chance(l * .02)) FX.sparkle(p.x, p.y, 1, 26); f.sh.n = Math.min(f.sh.n, 1); return true; },
  idle(f) { if (loose(f) && !f.onTop) { shell(f, 'walk'); } else shell(f); f.say('엉금엉금!', { again: 9 }); }, picked: grabbed, shaken(f) { f.shy = true; }, draw: drawShell, dropped(f) { if (Math.abs(f.s.vcx) > 240) { f.s.vcx *= 1.5; shell(f, 'spin'); } },
  update(f, dt) { warm(f, 'pw_shell', 'fc_eyes'); if (f.held) return; if (f.shy && can(f)) { f.shy = false; shell(f); } else if (f.thrown && loose(f) && f.air > .05 && !doing(f) && Math.abs(f.s.vcx) > 230) shell(f, 'spin'); },
};

// ================= 꽃게 =================
// 옆으로만 걸어요. 집게를 번쩍번쩍 싹둑싹둑, 물건은 머리 위로 번쩍 들고 행진, 친구 귀에는 대롱대롱
// 두 팔 들기: 몸 양옆 그물점만 끌어올려요(l·r 지금, L·Q 가려는 값 0~1)
const arms = f => { if (f.arm) return f.arm; const A = f.arm = { l: 0, r: 0, L: 0, Q: 0 }, KU = Float32Array.from({ length: N }, (_, k) => { const u = k % NX / (NX - 1) - .5, v = (k / NX | 0) / (NY - 1); return smooth(.18, .44, Math.abs(u)) * smooth(.16, .5, v) * Math.sign(u); }); warp(f).fn = s => { if (A.l < .01 && A.r < .01) return; const c = Math.cos(s.a), n = Math.sin(s.a), x = s.x, y = s.y; for (let k = 0; k < N; k++) { const g = KU[k]; if (!g) continue; const m = g < 0 ? -g * A.l : g * A.r, X = -Math.sign(g) * m * s.w * .05, Y = -m * s.h * .44; x[k] += X * c - Y * n; y[k] += X * n + Y * c; } }; return A; };
const armTick = (f, dt) => { const A = arms(f), k = Math.min(1, dt * 16); A.l += (A.L - A.l) * k; A.r += (A.Q - A.r) * k; };
const clack = (f, i, v = .6) => { const s = f.s, p = s.at(i % 2 ? .93 : .07, .34, P3); snd('clack', f, v, 1.05 + i % 3 * .12); FX.add({ k: K.spark, x: p.x, y: p.y - 14, s0: 14, s1: 54, life: .22, c: [1, 1, .85], rot: i, add: true }); s.wobble(i % 2 ? 230 : -230); s.squash(i % 2 ? 170 : -150); for (const b of W.things) if (b instanceof Bubble && Math.hypot(b.x - p.x, b.y - p.y) < b.r + 90) { b.pop(); break; } };   // 집게에 닿은 비눗방울은 톡(갇힌 친구도 꺼내 줘요)
function snip(f, n = 1) { const A = arms(f), M = 3 + Math.min(n, 5); let i = -1; f.say('싹둑싹둑!', { again: 3 }); return act(f, { dur: 3, tick(f, dt, e, T) { const k = T / .15 | 0; if (k !== i) { i = k; if (i >= M) return true; A.L = i % 2 ? .1 : 1; A.Q = i % 2 ? 1 : .1; clack(f, i); if (i % 2) f.gape(.12, 1.5); } }, end(f) { A.L = A.Q = 0; f.laugh(n > 2); } }); }
// 옆걸음: 다다다다. to가 있으면 거기까지, 다 가면 done
function scuttle(f, d, dur = .8, v = 420, done) { const s = f.s; let t = 0, i = 0; return act(f, { dur: dur + .1, tick(f, dt, e, T) { if (!loose(f)) return true; if (s.cx < lo(140) && d < 0 || s.cx > hi(140) && d > 0) d = -d; s.vcx += (d * v - s.vcx) * Math.min(1, dt * 14); if ((t -= dt) < 0) { t = .085; i++; s.wobble(i % 2 ? 200 : -200); s.squash(i % 2 ? 110 : -90); snd('tok', f, .22, 1.7 + i % 2 * .25); if (i % 3 === 0) FX.dust(s.cx - d * 60, f.lane, .18); } if (T < dur) return false; if (done) W.after(0, () => { if (can(f) && !doing(f)) done(f); }, f); return true; }, end: rest }); }
function pinch(f, o) {
  const s = f.s, A = arms(f), r = o.s.cx < W.cam.x + W.vw / 2 ? .86 : .14, u = r > .5 ? .06 : .94; let k = 0; snd('clack', f, .8); f.say('싹둑싹둑!', { again: 3 }); if (u < .5) A.L = .8; else A.Q = .8;
  ride(f, { host: o, z: .7, u, v: .40, big: .6, k: .5, right: .12, dur: 9, at: (e, q) => o.s.at(r, .16, q), tap: f => { f.eff.get('ride').T = 99; return true; }, tick(f, dt, e, T) { if (T / 1.5 > k) { k++; snd('clack', f, .5, 1.1); s.wobble(k % 2 ? 340 : -340); o.s.wobble(r > .5 ? 260 : -260); if (k === 1) jolt(o, 0, .5); else if (k === 3) o.tickle(); else o.s.squash(200); } return T > 6; }, end(f, e, self) { A.L = A.Q = 0; if (self) { s.setV(r > .5 ? 260 : -260, -420); f.laugh(true); o.laugh(); } } });
}
// 물건을 머리 위로 번쩍 들고 옆으로 행진하다가 옆 친구에게(없으면 앞으로) 휙
function parade(f, it) { const q = keep(f, it), A = arms(f); q.x = it.x; q.y = it.y; q.d = f.s.cx > W.cam.x + W.vw / 2 ? -1 : 1; A.L = A.Q = 1; clack(f, 1); FX.ring(it.x, it.y - it.h / 2, 120, WH, .25, .8); f.say('싹둑싹둑!', { again: 5 }); return true; }
function parading(f, dt) {
  const L = f.got; if (!L || !L.length) { if (f.par) { f.par = false; if (!f.hang) f.arm.L = f.arm.Q = 0; } return; } f.par = true; const q = L[0], it = q.it, s = f.s, A = arms(f), p = s.at(.5, .02, P1); q.t += dt; const k = Math.min(1, q.t / .2), b = Math.abs(Math.sin(q.t * 11)) * 9; it.x = lerp(q.x, p.x, k); it.y = lerp(q.y, p.y + 16 - b, k); it.rot = Math.sin(q.t * 11) * .10; it.z = f.z + .5; A.L = A.Q = .92 + .08 * Math.sin(q.t * 22); if (f.held) return;
  if (loose(f) && !f.air && q.t > .4) { if (s.cx < lo(170)) q.d = 1; else if (s.cx > hi(170)) q.d = -1; s.vcx += (q.d * 170 - s.vcx) * Math.min(1, dt * 12); if ((q.st = (q.st || 0) - dt) < 0) { q.st = .14; q.i = (q.i | 0) + 1; s.wobble(q.i % 2 ? 150 : -150); snd('tok', f, .2, 1.8); if (q.i % 6 === 0) FX.notes(s.cx, f.headY - it.h, 1); } }
  if (q.t < 3.6 && can(f)) return; const o = pal(f, 900), T = .85, tx = o ? o.s.cx : s.cx + (s.cx > W.cam.x + W.vw / 2 ? -260 : 260), ty = o ? o.headY : f.lane; A.L = A.Q = 0; letGo(f, q, clamp((tx - it.x) / T, -1100, 1100), clamp((ty - it.y) / T - .5 * G * T, -1300, -300)); it.pbT = W.t + 2; clack(f, 0); snd('whoosh', f, .5); f.laugh(true);
}
const crabWalk = function (x, done) { let t = 0, i = 0; this.act = { t: 0, x, f: (f, dt, a) => { const d = a.x - f.s.cx, s = f.s; if (Math.abs(d) < 26) { if (done) done(f); return true; } if (f.air) return false; s.vcx += (Math.sign(d) * 250 - s.vcx) * Math.min(1, dt * 12); if ((t -= dt) < 0) { t = .11; i++; s.wobble(i % 2 ? 130 : -130); snd('tok', f, .12, 1.8 + i % 2 * .2); } return false; } }; };
POW.crab = {
  tap(f, z, p, n) { if (!can(f)) return false; if (p.held) return true; if (f.got && f.got.length) { f.got[0].t = 9; return true; } if (z === 'nose' || z === 'mouth' || z === 'head') return snip(f, n); if (loose(f) && low(f)) return scuttle(f, p.x > f.s.cx ? -1 : 1, .5 + Math.min(n, 4) * .16, 460, f => snip(f, 1)); return snip(f, n); },
  // 꾹: 집게로 손가락을 꼭 집고 매달려요
  hold(f, z, p) { if (!can(f)) return false; const r = p.x > f.s.cx; if (!dangle(f, p, r ? .92 : .08, .42, .10)) return false; const A = arms(f); if (r) A.Q = .7; else A.L = .7; snd('clack', f, .8); FX.ring(p.x, p.y, 120, WH, .25, .9); f.say('싹둑싹둑!', { again: 3 }); return true; },
  picked(f) { grabbed(f); if (!f.hang) { const A = arms(f); A.L = A.Q = 0; } },
  land(f, v) { const o = f.onTop; if (!o || o.mode === 'sleep' || o.has('ride')) return false; pinch(f, o); return true; }, dropped(f) { const o = onto(f); if (o) pinch(f, o); },
  given(f, it) { if (f.got && f.got.length || it.w > 150) return false; stop(f); return parade(f, it); },
  idle(f) { const o = loose(f) && !f.onTop && pal(f, 420); if (o && chance(.5)) { const d = Math.sign(o.s.cx - f.s.cx) || 1; scuttle(f, d, clamp((Math.abs(o.s.cx - f.s.cx) - (o.w + f.w) * .36) / 420, .15, 1), 420, f => { snip(f, 1); if (loose(o) && Math.abs(o.s.cx - f.s.cx) < (o.w + f.w) * .6) W.after(.2, () => { jolt(o, d, .8); }, o); }); } else dance(f); },
  update(f, dt) { if (!f.sideway) { f.sideway = true; f.walk = crabWalk; onHead(f, t => can(f) && f.pow.given(f, t)); } armTick(f, dt); const h = f.hang; hanging(f, dt); if (h && !f.hang) f.arm.L = f.arm.Q = 0; parading(f, dt); },
};
// 집게춤: 왼쪽 번쩍, 오른쪽 번쩍, 옆으로 샤샤샥
function dance(f) { const A = arms(f), s = f.s; let i = -1; return act(f, { dur: 4, tick(f, dt, e, T) { const k = T / .26 | 0, c = [[1, 0], [0, 1], [1, 0], [0, 1], [1, 1], [0, 0], [1, 1], [0, 0]][k]; if (!c) return true; if (k !== i) { i = k; A.L = c[0]; A.Q = c[1]; clack(f, i, .45); FX.notes(s.cx, f.headY, 1); if (i === 4 || i === 6) { s.squash(-360); if (loose(f)) s.push(0, -260); } } if (loose(f) && !f.air && i < 4) s.vcx += ((i % 2 ? 190 : -190) - s.vcx) * Math.min(1, dt * 10); }, end(f) { A.L = A.Q = 0; rest(f); f.laugh(); } }); }

// ================= 물고기 =================
// 물 밖에서는 팔딱팔딱, 물속에서는 쌩쌩. 젖어 있으면 손에서 쏙 빠져나가요
const pool = (f, r = 900) => { let b = null, d = r; for (const w of W.bins) { if (!w.wet || w.off || w.shut || w.mouth === undefined || w.take && !w.take(f)) continue; const x = (w.x0 + w.x1) / 2, q = Math.abs(x - f.s.cx); if (q < d && W.seen(x, -60)) { d = q; b = w; } } return b; };
function flap(f, n = 5, home) {
  const s = f.s; let k = 0, t = 0, sd = chance(.5) ? 1 : -1, b = home ? pool(f) : null; return act(f, { dur: 6, start() { snd('flop', f, .5); }, tick(f, dt, e, T) {
    if (!loose(f)) return true; if (T > .1) s.want = sd * 1.36; f.gape(.05, 1 + .5 * (Math.sin(T * 26) > 0)); if (f.air > 0) return false; if ((t -= dt) > 0) return false; t = .13; sd = -sd; const x = b ? (b.x0 + b.x1) / 2 : 0, d = x - s.cx; if (b && (k > 2 || Math.abs(d) < (b.x1 - b.x0) / 2 + 130)) { dive1(f, b, x + clamp(-d * .2, -60, 60)); return true; }
    if (k++ >= n + (b ? 6 : 0)) return true; s.setV(b ? Math.sign(d) * 330 : rnd(-1, 1) * 170, -rnd(430, 620)); s.w0 += sd * 5; snd(k % 2 ? 'flap' : 'flop', f, .5, rnd(1.1, 1.4)); const p = s.at(rnd(.2, .8), .9, P1); FX.burst(K.drop, p.x, p.y, 4, { sp: 320, wd: 1.8, s: 13, g: 1200, life: .45, c: [.75, .92, 1], aim: true });
  }, end(f) { rest(f); if (loose(f) && f.air < .12 && s.vcy > -400) { s.push(0, -300); f.laugh(); } } });
}
// 물통으로 포물선을 그리며 풍덩
const dive1 = (f, b, x) => { const s = f.s, T = .82 + Math.min(.28, Math.abs(x - s.cx) / 3000); s.setV(clamp((x - s.cx) / T, -1100, 1100), (b.mouth + 20 - s.foot * .5 - s.cy) / T - .5 * G * T); s.spin((x > s.cx ? 1 : -1) * 6.5); f.thrown = true; f.flew = true; snd('whoosh', f, .35, 1.2); f.gape(.6, 1.6); };
function zoom(f, n = 1) {
  const s = f.s; let w = f.inW; if (!w) return false; let d = s.cx > (w.x0 + w.x1) / 2 ? -1 : 1, laps = n > 2 ? 3 : 1; snd('zip', f, .5, 1.3); return act(f, { dur: 4, tick(f, dt, e, T) {
    w = f.inW; if (!w) return true; s.vcx += (d * (620 + n * 60) - s.vcx) * Math.min(1, dt * 10); s.want = d * .95; const m = f.w * .5 + 16; if (s.cx < w.x0 + m && d < 0 || s.cx > w.x1 - m && d > 0) { d = -d; w.poke && w.poke(s.cx, -300, 50); FX.splash(s.cx, w.top(s.cx), .4); snd('splash', f, .4, 1.3); s.squash(260); if (--laps < 0) { if (n > 2) W.after(0, () => leap(f, 3, 860), f); return true; } }
    if (chance(dt * 24)) FX.bubbles(s.cx - d * f.w * .4, Math.max(w.top(s.cx) + 10, s.cy + rnd(-20, 50)), 1, { life: .6 }); if (chance(dt * 18)) w.poke && w.poke(s.cx, 80, 22); hum('zm', 'under', f, .4, 1.5); return false;
  }, end: rest });
}
const blub = (f, n) => { for (let i = 0; i < n; i++) W.after(i * .17, () => { f.gape(.09, 1.75); f.s.squash(i % 2 ? 150 : -130); if (bubbleCount() > 26) return; const m = f.pt('m', P1), b = W.add(new Bubble(m.x + rnd(-12, 12), m.y - 8, rnd(18, 34) + i * 3, rnd(-70, 70), -90)); b.life = rnd(5, 9); snd('blowbub', f, .4, 1.25 + i * .08, { gap: .05 }); }, f); f.say('뻐끔뻐끔!', { again: 5 }) || W.after(.5, () => f.laugh(), f); return true; };
POW.fish = {
  tap(f, z, p, n) { if (!can(f)) return false; if (p.held) return true; if (z === 'mouth' || z === 'nose') return blub(f, 2 + Math.min(n, 4)); if (f.inW) return zoom(f, n); if (loose(f) && low(f)) return flap(f, 3 + Math.min(4, n), n > 2); return blub(f, 3); },
  land(f, v) { if (v > 420 && loose(f) && !f.onTop && !doing(f)) W.after(0, () => { if (loose(f)) flap(f, 3); }, f); return false; },
  water(f) { f.wetAt = W.t; }, idle(f) { if (f.inW) zoom(f, chance(.4) ? 3 : 1); else if (loose(f) && !f.onTop) flap(f, 5, chance(.6)); else blub(f, 3); },
  // 젖은 물고기는 미끌! 한 번 빠져나가면 한참은 얌전해요
  picked(f, p) { grabbed(f); if (f.hang || !(f.wet > .1 || W.t - (f.wetAt || -9) < 2) || f.slT > W.t) return; f.slT = W.t + 14; W.after(.42, () => { if (!f.held || f.ptr !== p || !slipOut(f)) return; f.launch(rnd(-190, 190), -780, rnd(-7, 7)); snd('slurp', f, .6, 1.4); FX.burst(K.drop, f.s.cx, f.s.cy, 12, { sp: 420, s: 16, g: 1300, life: .6, c: [.75, .92, 1], aim: true }); f.laugh(true); }, f); },
};

// ================= 펭귄 =================
// 배로 쭈욱 미끄러지고, 부딪힌 친구들도 줄줄이 미끄러져요
function slideOn(f, d, v0 = 820) {
  const s = f.s; return act(f, { dur: 3.4, start() { f.slip = true; s.setV(d * v0, -190); snd('slide', f, .35); }, tick(f, dt, e, T) {
    if (!loose(f)) return true; s.want = d * 1.42; s.right = 1.3; const v = s.vcx; if (T > .1 && (s.cx < lo(125) && v < 0 || s.cx > hi(125) && v > 0)) { s.vcx = -v * .82; d = -d; snd('bonk', f, .5); W.shake(3); FX.stars(s.cx - d * 90, f.lane - 60, 4); f.shut = .4; }
    if (!f.air && chance(dt * 26)) FX.add({ k: chance(.5) ? K.snow : K.spark, x: s.cx - d * rnd(20, 90), y: f.lane - rnd(4, 24), vx: -d * rnd(40, 160), vy: -rnd(40, 170), g: 420, s0: rnd(14, 26), s1: 8, life: .6, c: [.92, .98, 1], vr: 4, rot: rnd(6) }); if (Math.abs(v) > 120) { hum('sl', 'slide', f, .25, 1.1); for (const o of W.friends) if (o !== f && loose(o) && o.air < .12 && !o.has('pw') && Math.abs(o.s.cx - s.cx) < (f.w + o.w) * .46 && (o.s.cx - s.cx) * v > -40) follow(o, d, Math.abs(v)); } return T > .4 && !f.air && Math.abs(v) < 95;
  }, end(f) { rest(f); if (loose(f) && f.air < .12) { s.push(0, -430); s.squash(-240); snd('boing', f, .25); f.laugh(true); } } });
}
// 따라 미끄러지기(아무 친구나): 배 깔고 쭉 갔다가 벌떡
function follow(o, d, v) { if (o.has('slidy') || o.flT > W.t || o.mode === 'sleep') return; o.flT = W.t + 3; const s = o.s; o.act = null; o.pausedMind = true; o.effect('slidy', { dur: 1.7, start() { o.slip = true; s.setV(d * Math.min(760, v + 90), -210); snd('slide', o, .3, 1.2); o.laugh(true); }, tick(o, dt, e) { if (!loose(o)) { e.t = 0; return; } s.want = (e.t > .35 ? 1.38 : 0) * d; if (s.cx < lo(120) && d < 0 || s.cx > hi(120) && d > 0) { s.vcx *= -.8; d = -d; } }, end() { o.slip = false; o.pausedMind = false; if (o.mode !== 'held') s.want = 0; if (loose(o) && o.air < .12) { s.push(0, -360); s.squash(-200); } } }); }
function waddle(f) { const s = f.s; let i = 0, d = s.cx > W.cam.x + W.vw / 2 ? -1 : 1; f.say('뒤뚱뒤뚱!', { again: 4 }); return act(f, { dur: 2.2, tick(f, dt, e, T) { if (!can(f)) return true; const k = T / .24 | 0; s.want = (k % 2 ? .27 : -.27) * (T < 1.75 ? 1 : 0); if (k !== i) { i = k; snd('tok', f, .3, k % 2 ? 1.1 : 1.35); s.squash(170); if (loose(f) && !f.air) s.push(0, -90); } if (loose(f)) { s.vcx += (d * 140 - s.vcx) * Math.min(1, dt * 9); if (s.cx < lo(130)) d = 1; else if (s.cx > hi(130)) d = -1; } return T > 2; }, end(f) { rest(f); f.laugh(); } }); }
// 물속으로 쏙 들어가 쌩 갔다가 미사일처럼 슝
function torpedo(f, n = 1) { const s = f.s; let d = chance(.5) ? 1 : -1; return act(f, { dur: 3, start() { f.deep = 1; snd('bubble', f, .7); s.squash(300); }, tick(f, dt, e, T) { const w = f.inW; if (!w) return true; s.vcx += (d * 520 - s.vcx) * Math.min(1, dt * 7); s.want = d * .8; const m = f.w * .5 + 14; if (s.cx < w.x0 + m) d = 1; else if (s.cx > w.x1 - m) d = -1; if (chance(dt * 30)) FX.bubbles(s.cx - d * f.w * .3, w.top(s.cx) + 26, 1, { life: .6 }); if (T > 1.1) { W.after(0, () => leap(f, 1, 860 + n * 30, n > 2 ? 2 : 1), f); return true; } }, end(f) { f.deep = 0; rest(f); } }); }
POW.penguin = {
  tap(f, z, p, n) { if (!can(f)) return false; if (p.held) return true; if (f.inW) return torpedo(f, n); if (z !== 'head' && z !== 'nose' && z !== 'mouth' && loose(f) && low(f)) return slideOn(f, Math.abs(p.x - f.s.cx) > 20 ? (p.x > f.s.cx ? -1 : 1) : f.s.cx > W.cam.x + W.vw / 2 ? -1 : 1, 700 + Math.min(n, 5) * 90); return waddle(f); },
  dropped(f) { if (Math.abs(f.s.vcx) > 260 && !overBin(f)) f.sli = Math.sign(f.s.vcx); }, land(f, v) { const d = f.sli || (f.thrown && Math.abs(f.s.vcx) > 260 ? Math.sign(f.s.vcx) : 0); f.sli = 0; if (d && loose(f) && !f.onTop) W.after(0, () => { if (loose(f) && !doing(f)) slideOn(f, d, Math.max(620, Math.abs(f.s.vcx) * 1.1)); }, f); return false; },
  idle(f) { if (f.inW) torpedo(f, 2); else if (loose(f) && !f.onTop) { const o = pal(f, 900); slideOn(f, o ? Math.sign(o.s.cx - f.s.cx) || 1 : f.s.cx > W.cam.x + W.vw / 2 ? -1 : 1, 900); } else waddle(f); },
  picked(f) { grabbed(f); f.sli = 0; }, water(f, w, h) { if (f.deep) f.s.vcy += G * .62 * h * clamp((f.sub || 0) + .4, 0, 1); },
};

// ================= 기린 =================
// 머리를 톡톡하면 목이 쭈욱쭈욱. 머리를 잡아당기면 고무줄처럼 늘어나고, 선반 위 물건도 옴 물어 와요
// 그리기는 몸(턱 아래) → 목(그림 띠) → 머리(턱 위) 세 번. 머리는 몸에서 (x,y)만큼 떨어져 용수철로 움직여요
const NK = { l: new Float32Array(48), r: new Float32Array(48) }, CHIN = .629;
// 앉은 그림을 턱에서 잘라 위·아래만 남긴 층 두 장(처음 목이 늘어날 때 한 번 만들고, 친구가 사라지면 지워요)
function cuts(f) {
  const sk = f.skin, src = sk.s; if (f.cut && f.cut.src === src) return f.cut; if (f.cut || !src.ready) return null; const R = W.R, gl = R.gl, T = gl.TEXTURE_2D_ARRAY; R.flush();
  const mk = (a, b) => { const t = gl.createTexture(), fb = gl.createFramebuffer(), y = Math.round(a * SA), h = Math.round(b * SA) - y; gl.bindTexture(T, t); gl.texStorage3D(T, 10, gl.RGBA8, SA, SA, 1); gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(T, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, src.a, 0, 0); gl.copyTexSubImage3D(T, 0, 0, y, 0, 0, y, SA, h); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.generateMipmap(T); const o = Object.create(src); o.a = t; return o; };
  f.cut = { src, head: mk(0, CHIN), body: mk(CHIN, 1) }; R.cur = null; const fr = f.free; f.free = function () { for (const o of [this.cut.head, this.cut.body]) gl.deleteTexture(o.a); fr.call(this); }; return f.cut;
}
function neck(f) {
  if (f.nk) return f.nk; const F = () => new Float32Array(N), n = f.nk = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, a: 0, idle: 0, rope: null, on: false, jx: 0, jy: 0, bx: 0, by: 0, body: { x: F(), y: F(), a: 0 }, head: Object.assign(Object.create(f.s), { x: F(), y: F(), a: 0 }), dr: null }, w = warp(f), P = Object.getPrototypeOf(f.skin), C3 = 24, C4 = 31;
  w.fn = s => {
    n.on = Math.abs(n.x) + Math.abs(n.y) > 2 && !f.curled && !!cuts(f); if (!n.on) return; const x = s.x, y = s.y, B = n.body, H = n.head, c = Math.cos(n.a), q = Math.sin(n.a), jx = n.jx = lerp(x[C3], x[C4], .6), jy = n.jy = lerp(y[C3], y[C4], .6); B.x.set(x); B.y.set(y); B.a = s.a; H.a = s.a + n.a; n.bx = x[C4]; n.by = y[C4];
    for (let i = 0; i < N; i++) { const X = x[i] - jx, Y = y[i] - jy; H.x[i] = jx + n.x + X * c - Y * q; H.y[i] = jy + n.y + X * q + Y * c; if (i < 28) { x[i] = H.x[i]; y[i] = H.y[i]; } }
  };
  // 누른 자리: 머리에 있으면 머리로, 목이면 목으로, 아니면 몸으로
  w.un = (s, inv, x, y, o) => { o = o || {}; if (!n.on) return inv.call(s, x, y, o); const X = x - n.jx - n.x, Y = y - n.jy - n.y, c = Math.cos(n.a), q = Math.sin(n.a); inv.call(s, n.jx + X * c + Y * q, n.jy - X * q + Y * c, o); if (o.v < .64 && o.v > -.12 && o.u > -.12 && o.u < 1.12) return o; inv.call(s, x, y, o); if (o.v >= .6) return o; const t = clamp(((x - n.jx) * n.x + (y - n.jy) * n.y) / (n.x * n.x + n.y * n.y + 1), 0, 1), d = Math.hypot(x - n.jx - n.x * t, y - n.jy - n.y * t); o.u = d < 66 ? .53 : 9; o.v = d < 66 ? .6 : 9; return o; };
  // 침대도 졸린 눈꺼풀을 그리려고 draw를 갈아 끼웠다가 지워요. 그래서 장면마다 살펴 맨 바깥에 다시 씌우고(neckTick), 남이 끼운 것은 머리를 그릴 때 불러요
  n.dw = function (b, L) { const C = f.cut; if (!n.on || !C || b !== f.s) { n.dr.call(this, b, L); return; } const s = this.s, F = this.f, e = F.blink, g = F.big; this.s = C.body; F.blink = F.big = 0; P.draw.call(this, n.body, L); F.blink = e; F.big = g; neckStrip(f, W.R, n); this.s = C.head; n.dr.call(this, n.head, L); this.s = s; }; return n;
}
// 목: 몸에서 위로 나와 머리 밑으로 들어가는 굽은 띠. 아래 끝은 가슴에 스며들게 흐려져요
function neckStrip(f, R, n) {
  const t = W.tex('pw_neck'), B = n.body, H = n.head, c = Math.cos(B.a), q = Math.sin(B.a), hc = Math.cos(H.a), hq = Math.sin(H.a), x0 = n.bx, y0 = n.by, x3 = n.jx + n.x, y3 = n.jy + n.y, D = Math.hypot(x3 - x0, y3 - y0), g = D * .40, G0 = g + Math.abs(n.x) * .34, x1 = x0 + q * G0, y1 = y0 - c * G0, x2 = x3 - hq * g, y2 = y3 + hc * g, M = 20, wb = f.w * .172, wh = f.w * .150, u1 = .045 + .91 * Math.min(1, D / (f.w * 1.7)), W1 = 0xffffffff;
  for (let i = 0; i < M; i++) { const k = i / (M - 1), m = 1 - k, a = m * m * m, e = 3 * m * m * k, d = 3 * m * k * k, z = k * k * k, X = x3 * a + x2 * e + x1 * d + x0 * z, Y = y3 * a + y2 * e + y1 * d + y0 * z, dx = (x2 - x3) * m * m + 2 * (x1 - x2) * m * k + (x0 - x1) * k * k, dy = (y2 - y3) * m * m + 2 * (y1 - y2) * m * k + (y0 - y1) * k * k, l = Math.hypot(dx, dy) || 1, h = lerp(wh, wb, k * k) * (1 - Math.min(.14, D / 2600) * Math.sin(k * Math.PI)); NK.r[i * 2] = X + dy / l * h; NK.r[i * 2 + 1] = Y - dx / l * h; NK.l[i * 2] = X - dy / l * h; NK.l[i * 2 + 1] = Y + dx / l * h; }
  if (!t.ready) { R.strip(null, NK.r, NK.l, M, col(1, .84, .36), col(1, .84, .36)); return; } R.strip(t, NK.r, NK.l, M, W1, W1, .045, u1, .02, .98);
  const e = M * 2 - 2, r = NK.r, l = NK.l, z = 26, u2 = Math.min(.98, u1 + .05); R.use(t); R.room(4, 6); const b = R.nv, X = -q * z, Y = c * z; R.v(r[e], r[e + 1], u1, .02, W1); R.v(l[e], l[e + 1], u1, .98, W1); R.v(l[e] + X, l[e + 1] + Y, u2, .98, 0); R.v(r[e] + X, r[e + 1] + Y, u2, .02, 0); R.quadI(b);
}
const neckMax = f => Math.max(40, f.s.cy - f.h * .52 - 10), neckUp = (f, k) => { const n = neck(f), M = neckMax(f); if (n.ty <= -M + 12) { neckIn(f); return false; } n.ty = -Math.min(M, -n.ty + k); n.idle = 0; snd('stretch', f, .7, 1 + -n.ty / 900); return true; };
const neckIn = (f, q) => { const n = neck(f), l = Math.hypot(n.x, n.y); n.tx = n.ty = 0; n.idle = 0; if (l > 50) { snd('boing', f, .3, 1.1); W.after(.16, () => { f.s.squash(360); if (!q) f.laugh(true); }, f); } };
function neckTick(f, dt) {
  const n = neck(f), s = f.s, l = Math.hypot(n.x, n.y), p = n.rope, sk = f.skin; if (sk.draw !== n.dw) { n.dr = sk.draw; sk.draw = n.dw; } if (f.curled || f.glass) { n.x = n.y = n.vx = n.vy = n.tx = n.ty = 0; return; }
  if (p) {
    const g = s.grabs.find(g => g.id === p.id); if (!g || !f.held || f.ptr !== p) { n.rope = null; n.pull = f.mode === 'free' && s.cy + s.foot < f.lane - 40; neckIn(f); n.vy -= 60; } else {
      const c = Math.cos(s.a), q = Math.sin(s.a), X = s.cx + g.gx * c - g.gy * q, Y = s.cy + g.gx * q + g.gy * c, dx = g.tx - X, dy = Math.min(8, g.ty - Y), D = Math.hypot(dx, dy) || 1, M = f.h * .74, k = Math.min(1, M / D), e = Math.min(1, dt * 26); n.x += (dx * k - n.x) * e; n.y += (dy * k - n.y) * e; n.vx = n.vy = 0; g.slack = .2; if (D < M) { g.x = g.tx = X; g.y = g.ty = Y; g.k = 0; } else { g.tx -= dx * k; g.ty -= dy * k; g.k = .34; } if (l > 30) hum('nk', 'stretchL', f, clamp((l - 30) / 300, .05, .45), .8 + l / 420); n.a += (clamp(n.x / (l + 120), -.5, .5) * .7 - n.a) * e; return;
    }
  }
  if (n.on) for (const g of s.grabs) if (g.id !== 'seat' && g.gy < (.62 - s.ccy) * f.h) { const c = Math.cos(s.a), q = Math.sin(s.a); g.x = g.tx = s.cx + g.gx * c - g.gy * q; g.y = g.ty = s.cy + g.gx * q + g.gy * c; g.k = 0; }   // 늘어난 머리를 눌러도 몸이 끌려가지 않게
  const M = neckMax(f); if (-n.ty > M) n.ty = -M; if (n.hold) { const h = n.hold; if (f.ptr !== h || h.mode !== 'press' || !can(f)) n.hold = null; else { n.ty = Math.max(-M, n.ty - dt * 210); n.idle = 0; hum('nk', 'stretchL', f, .4, .8 + l / 420); f.shut = .1; } }
  const x0 = n.x, y0 = n.y; for (let i = 0; i < 2; i++) { const h = Math.min(.02, dt / 2); n.vx += ((n.tx - n.x) * 190 - n.vx * 13) * h; n.vy += ((n.ty - n.y) * 190 - n.vy * 13) * h; n.x += n.vx * h; n.y += n.vy * h; } if (n.y > 16) { n.y = 16; n.vy *= -.4; }
  if (n.pull) { if (f.mode !== 'free' || l < 14 || n.x * x0 + n.y * y0 < 0) n.pull = false; else { s.cx += x0 - n.x; s.cy += y0 - n.y; if (s.vcy > 0) s.vcy = 0; } }   // 얼굴을 들고 다니다 놓으면, 놓은 얼굴 자리로 몸이 고무줄처럼 쏙 딸려 가요
  n.a += (clamp((n.x + s.vcx * .03) / (l + 120), -.6, .6) * .6 + Math.sin(W.t * 2.2) * Math.min(.06, l / 5000) - n.a) * Math.min(1, dt * 9); if (n.ty || n.tx) { n.idle += dt; if (n.idle > 9 && !doing(f)) neckIn(f, 1); }
}
// 목을 뻗어서 옆 친구 볼에 쪽
function neckKiss(f, o) { const n = neck(f), d = Math.sign(o.s.cx - f.s.cx) || 1; let done = 0; return act(f, { dur: 3, start() { snd('stretch', f, .6); if (loose(o)) f.lane = Math.max(f.lane, o.lane + 3); }, tick(f, dt, e, T) {
  const m = f.pt('m', P1), mx = m.x - n.x, my = m.y - n.y, q = o.pt('m', P2); if (T < 1.7) { n.tx = clamp(q.x - d * (o.w * .30 + f.w * .24) - mx, -370, 370); n.ty = clamp(q.y - o.h * .10 - my, -neckMax(f), -50) - Math.max(0, .6 - T) * 260; f.lookAt = o; if (!done && T > .75) { done = 1; snd('kiss', f, .9); FX.hearts(m.x + d * 30, m.y - 20, 6); f.shut = .7; o.shut = 1; o.s.wobble(d * 260); o.skin.tint[0] = 1; o.skin.tint[1] = .55; o.skin.tint[2] = .6; o.skin.tint[3] = .45; W.after(.35, () => o.laugh(true), o); } } else { neckIn(f, 1); return true; }
}, end() { n.tx = n.ty = 0; } }); }
// 선반 위 작은 물건을 입으로 옴 물어서 내려 줘요
const shelfToy = f => { let b = null, d = 420; for (const it of W.things) if (small(it, 130) && it.on && it.kind !== 'food' && it.y < f.s.cy - f.h * .5 && it.y > 90 && W.seen(it.x, -40)) { const q = Math.abs(it.x - f.s.cx); if (q < d) { d = q; b = it; } } return b; };
function neckFetch(f, it) { const n = neck(f); let q = null; f.say('쭈우욱!', { again: 5 }); return act(f, { dur: 5, start() { snd('stretch', f, .7); }, tick(f, dt, e, T) {
  const m = f.pt('m', P1), mx = m.x - n.x, my = m.y - n.y; f.lookAt = it; if (!q) { if (it.slot || it.held || it.dead) return true; n.tx = clamp(it.x - mx, -420, 420); n.ty = clamp(it.y - it.h * .35 - my, -620, 0); if (T > .3) f.want1 = 2; if (Math.hypot(m.x - it.x, m.y - it.y + it.h * .35) < 46 && T > .45) { q = keep(f, it); snd('chomp', f, .7); f.shut = .4; e.T = 0; } return T > 2.4; } n.tx = (f.s.cx > W.cam.x + W.vw / 2 ? -1 : 1) * 60 * Math.min(1, T * 2); n.ty *= Math.exp(-3.2 * dt); return T > 1.15;
}, end() { n.tx = n.ty = 0; if (q && it.slot === q) { letGo(f, q, (f.s.cx > W.cam.x + W.vw / 2 ? -1 : 1) * 170, -260); it.pbT = W.t + 2; FX.sparkle(it.x, it.y - it.h / 2, 5, 40); if (can(f)) f.laugh(true); } } }); }
POW.giraffe = {
  tap(f, z, p, n) {
    if (!can(f)) return false; if (p.held) return true; const k = neck(f), up = Math.hypot(k.x, k.y) > 40; stop(f); if (z === 'head' || z === 'nose' || z === 'mouth') { if (neckUp(f, 95)) { f.s.squash(-220); f.s.wobble(120); if (!f.say('쭈우욱!', { again: 2.5 })) f.laugh(); } return true; } if (up) { neckIn(f); return true; }
    const it = n % 3 === 0 && !f.inW && shelfToy(f), o = pal(f, 480, null, true); if (it) return neckFetch(f, it); if (o) return neckKiss(f, o); if (neckUp(f, 230)) { f.s.squash(-300); if (!f.say('쭈우욱!', { again: 2.5 })) f.laugh(); W.after(1.1, () => { if (can(f) && !doing(f)) neckIn(f); }, f); } return true;
  },
  hold(f, z, p) { if (!can(f) || z !== 'head' && z !== 'nose' && z !== 'mouth') return false; neck(f).hold = p; f.say('쭈우욱!', { again: 3 }); return true; },
  picked(f, p) { grabbed(f); const n = neck(f); n.hold = null; if (p.zone === 'head' || p.zone === 'nose' || p.zone === 'mouth') n.rope = p; else { n.tx = n.ty = 0; } },
  land(f, v) { if (v > 260) { const n = neck(f); n.vy -= Math.min(1500, v * 1.1); snd('boing', f, clamp(v / 1500, .15, .5), 1.2); } return false; },
  idle(f) { const o = pal(f, 480, null, true), it = !f.inW && shelfToy(f), r = Math.random(); if (it && r < .45) neckFetch(f, it); else if (o && r < .8) neckKiss(f, o); else { neckUp(f, 230); f.say('쭈우욱!', { again: 5 }); let i = 0; const g = () => { const n = neck(f); if (i++ < 4 && can(f) && n.ty) { n.tx = i % 2 ? 90 : -90; snd('creak', f, .2, 1.4); W.after(.5, g, f); } else neckIn(f); }; W.after(.6, g, f); } },
  update(f, dt) { warm(f, 'pw_neck'); neckTick(f, dt); const L = f.got; if (L) for (const q of L) { const m = f.pt('m', P1); q.it.x = m.x; q.it.y = m.y + q.it.h * .45; q.it.z = f.z + .5; q.it.rot = f.nk.a; } },
};

// ================= 여우 =================
// 큰 꼬리 하나로 다 해요: 얼굴 가리고 까꿍, 옆 친구 살랑 간지럽히고 시치미, 떨어질 때는 꼬리 헬리콥터
const tailAt = (R, x, y, h, rot, w = h * .67) => R.spr(W.tex('pw_tail'), x, y, w, h, { ay: 1, rot });
function peek(f, n) {
  const q = f.tl = { k: 0, to: 1, v: 0, mode: 'peek' }, s = f.s, gone = n % 3 === 0; let d = s.cx > W.cam.x + W.vw / 2 ? -1 : 1, st = 0; snd('whoosh', f, .5, 1.3); return act(f, { dur: 6, tick(f, dt, e, T) {
    { const h = Math.min(dt, .03); q.v += ((q.to - q.k) * 520 - q.v * 26) * h; q.k += q.v * h; } if (!gone) { if (!st && T > 1) { st = 1; q.to = 0; snd('rustle', f, .4, 1.3); f.gape(.8, 1.8); s.squash(-420); if (!f.say('히히, 장난이야!', { again: 5 })) f.laugh(true); FX.stars(s.cx, s.cy - f.h * .3, 5); } return T > 1.4; }
    if (!st && T > .28) { st = 1; veil(f, 1); FX.poof(s.cx, s.cy, 1.3); snd('poof', f, .5); q.mode = 'gone'; } if (st === 1) { if (loose(f) && T > .7 && T < 2.2) { s.vcx += (d * 260 - s.vcx) * Math.min(1, dt * 10); if (s.cx < lo(140)) d = 1; else if (s.cx > hi(140)) d = -1; } if (chance(dt * 5)) snd('hop', f, .12, 1.7); if (T > 2.4) { st = 2; q.to = 0; veil(f, 0); FX.poof(s.cx, s.cy, 1.5); FX.stars(s.cx, s.cy - 60, 6); snd('tada', f, .35); if (loose(f)) s.push(0, -640); s.squash(-500); f.gape(.8, 1.8); if (!f.say('히히, 장난이야!', { again: 4 })) f.laugh(true); } } return T > 3;
  }, end(f) { f.tl = null; veil(f, 0); rest(f); } });
}
function ticklePal(f, o) {
  const q = f.tl = { k: 0, to: 1, v: 0, mode: 'tickle', d: Math.sign(o.s.cx - f.s.cx) || 1, o }, away = { x: f.s.cx - q.d * 700, y: 120 }; let st = 0, nt = .9; return act(f, { dur: 5, start() { snd('whoosh', f, .35, 1.4); }, tick(f, dt, e, T) {
    q.v += ((q.to - q.k) * 300 - q.v * 22) * dt; q.k += q.v * dt; f.lookAt = away; if (T > .3 && T < 2.3) { o.s.wobble(Math.sin(T * 24) * 60); if ((q.r = (q.r || 0) - dt) < 0) { q.r = rnd(.2, .36); snd('rustle', f, .25, 1.3); } } if (T > nt && T < 2.8) { nt += .5; FX.notes(f.s.cx - q.d * 40, f.headY, 1); }
    if (st < 1 && T > .55) { st = 1; o.lookAt = { x: o.s.cx + q.d * 500, y: 300 }; if (!o.say('어라? 누가 만졌지?', { again: 3 })) o.laugh(); } if (st < 2 && T > 1.5) { st = 2; o.lookAt = null; o.tickle(); if (loose(o) && o.air < .12) o.s.push(q.d * 60, -260); } if (st < 3 && T > 2.3) { st = 3; q.to = 0; f.lookAt = o; if (!f.say('히히, 장난이야!', { again: 4 })) f.laugh(true); } return T > 2.9;
  }, end(f) { f.tl = null; if (o.lookAt && !o.lookAt.isFriend) o.lookAt = null; } });
}
// 떨어질 때 꼬리가 프로펠러처럼 돌아서 살랑살랑 내려와요
function heli(f, dt) { const s = f.s, on = loose(f) && f.air > .2 && s.vcy > 60 && (f.hl || lift(f) > 150) && !f.has('pw'); if (on && !f.hl) { f.hl = .01; f.cry(.7); f.gape(1, 1.5); } if (!f.hl) return; if (on) { f.hl = Math.min(1, f.hl + dt * 6); f.ha = (f.ha || 0) + dt * 34; s.grav = 560; if (s.vcy > 210) s.vcy += (210 - s.vcy) * Math.min(1, dt * 7); s.vcx += (Math.sin(W.t * 2.6) * 120 - s.vcx) * Math.min(1, dt * 3); s.want = Math.sin(W.t * 2.6) * .16; hum('hl', 'flap', f, .35, 1.5); } else { f.hl -= dt * 7; if (s.grav !== 0) s.grav = G; if (f.hl <= 0) { f.hl = 0; if (!f.held) s.want = 0; if (loose(f)) f.laugh(true); } } }
POW.fox = {
  tap(f, z, p, n) { if (!can(f)) return false; if (p.held) return true; if (f.tl) return true; const o = z !== 'nose' && z !== 'mouth' && pal(f, 420); if (o) return ticklePal(f, o); f.pkN = (f.pkN | 0) + 1; return peek(f, f.pkN); },
  idle(f) { const o = loose(f) && pal(f, 430); if (o && chance(.7)) ticklePal(f, o); else peek(f, chance(.3) && loose(f) ? 3 : 1); }, picked(f) { grabbed(f); f.hl = 0; },
  update(f, dt) { warm(f, 'pw_tail'); heli(f, dt); },
  under(f, R) { if (f.glass && doing(f)) stop(f); if (!(f.hl > .02)) return; const p = f.s.at(.5, .10, P1), c = Math.cos(f.ha), h = f.w * .92 * f.hl; for (const d of [1, -1]) { const m = c * d; tailAt(R, p.x, p.y - 6, Math.abs(m) * h + 16, m > 0 ? 1.571 : -1.571, h * .42); } },
  draw(f, R) {
    if (f.hl > .02) { const p = f.s.at(.5, .02, P1); FX.icon(K.ring, p.x, p.y + 4, f.w * 1.7 * f.hl, FUR[0], .35, 0, false, .16); FX.icon(K.ball, p.x, p.y + 4, f.w * .16, FUR[1], 1); } const q = f.tl; if (!q || q.k < .02) return; const s = f.s, k = q.k, b = s.cy + s.foot;
    if (q.mode === 'tickle') { const o = q.o, x = s.cx + q.d * f.w * .30, y = b - f.h * .14, D = Math.max(70, Math.abs(o.s.cx - x) - o.w * .12), h = Math.min(f.h * 1.35, Math.hypot(D, f.h * .22) * 1.06) * k; tailAt(R, x, y, h, q.d * (1.18 + Math.sin(W.t * 23) * .15), Math.min(h * .67, f.h * .52)); return; }
    const g = q.mode === 'gone', h = f.h * (g ? .92 : 1.12) * k; tailAt(R, s.cx - f.w * .05, b + 4, h, Math.sin(W.t * (g ? 11 : 6)) * (g ? .20 : .06), h * (g ? .67 : .84));
  },
};

// ================= 다람쥐 =================
// 볼주머니에 뭐든 쏙쏙. 배를 톡하면 꼬리에서 도토리를 꺼내 입으로 받아먹고, 네 개째에는 푸푸푸푸! 볼을 문지르면 하나씩 뽁, 코를 톡하면 퉤
// 볼이 비어 있으면 코를 톡할 때마다 풍선처럼 빵빵해지다가, 바람이 푸르르 빠지며 온 방을 날아다녀요
function cheeks(f) {
  if (f.ck) return f.ck; const C = f.ck = { k: 0, v: 0, puff: 0, n: 0, t: -9, eat: 0, rub: 0, hold: null, fly: 0 }, U = f.m.an.m[0], V = f.m.an.m[1] - .03, KU = Float32Array.from({ length: N }, (_, k) => { const u = k % NX / (NX - 1) - U, v = (k / NX | 0) / (NY - 1) - V, a = Math.abs(u); return Math.sign(u) * smooth(.04, .2, a) * (1 - .4 * smooth(.30, .47, a) - .35 * smooth(.47, .64, a)) * Math.exp(-v * v / .030); });
  warp(f).fn = s => { const Q = C.k; if (Math.abs(Q) < .01 || f.curled) return; const c = Math.cos(s.a), n = Math.sin(s.a), x = s.x, y = s.y; for (let k = 0; k < N; k++) { const g = KU[k]; if (!g) continue; const X = g * Q * s.w * .20, Y = Math.abs(g) * Q * s.h * .035; x[k] += X * c - Y * n; y[k] += X * n + Y * c; } }; return C;
}
const full = f => { let n = 0; for (const q of gotOf(f)) if (q.it.hide) n++; return n; };
// 입 앞에 꺼내 놓고 날리기
const spew = (f, q, vx, vy) => { const m = f.pt('m', P2), it = letGo(f, q, vx, vy); it.x = m.x; it.y = m.y + it.h / 2; it.vr = rnd(-9, 9); it.pbT = W.t + 1.4; f.ck.v -= 12; f.gape(.16, 2); snd('spit', f, .65, rnd(1.05, 1.4)); FX.burst(K.drop, m.x, m.y, 4, { sp: 260, wd: 2, s: 12, g: 1200, life: .4, c: [.8, .93, 1], aim: true }); return it; };
function spit(f, q = f.got.filter(q => q.it.hide).pop()) { if (!q) return false; const o = pal(f, 620), m = f.pt('m', P1), T = .62, d = f.s.cx > W.cam.x + W.vw / 2 ? -1 : 1, vx = o ? (o.s.cx - m.x) / T : d * rnd(180, 340), vy = o ? (o.headY - m.y) / T - .5 * G * T : -rnd(430, 620); f.s.squash(360); spew(f, q, clamp(vx, -900, 900), clamp(vy, -1150, -200)); W.after(.25, () => f.laugh(true), f); return true; }
// 볼에 든 것이 한꺼번에 푸푸푸푸
function burst(f) { let i = 0; const g = () => { const L = gotOf(f), q = L.find(q => q.it.hide); if (!q || f.glass || f.hide) { if (i) f.laugh(true); return; } const d = i++ % 2 ? 1 : -1; f.s.squash(i % 2 ? 320 : -220); f.s.wobble(d * 200); spew(f, q, d * rnd(160, 460), -rnd(480, 860)); W.after(.10, g, f); }; g(); return true; }
function stash(f, it) { const q = keep(f, it); q.x = it.x; q.y = it.y; f.gape(.2, 1.9); return true; }
// 꼬리에서 도토리를 꺼내 휙 던졌다가 입으로 받기
function nut(f) { if (gotOf(f).length > 3) return true; const a = f.s.at(.16, .40, P1), it = W.add(new Toy(a.x, a.y, ACORN)), q = keep(f, it); q.x = a.x; q.y = a.y; q.toss = 1; it.z = f.z + .5; f.s.squash(-260); snd('rustle', f, .5, 1.3); snd('zip', f, .4, 1.2); f.say('쪼르르!', { again: 7 }); return true; }
// 볼에 바람 넣기. 많이 들어가면 놓친 풍선처럼 푸르르르
function puffUp(f) { const C = f.ck; C.n = W.t - C.t < 2.4 ? C.n + 1 : 1; C.t = W.t; C.puff = .45 * C.n + .15; f.shut = .3; f.s.squash(-160); snd('blow', f, .4, .9 + C.n * .15); snd('stretch', f, .3, .9 + C.n * .2); if (C.n === 3) W.after(.38, () => fizzle(f), f); return true; }
function fizzle(f) {
  const C = f.ck, s = f.s, big = Math.min(1.6, C.puff); let a = chance(.5) ? -2.2 : -.94, w = chance(.5) ? 1 : -1, pt = 0; C.n = 0; C.hold = null; if (!can(f)) { C.puff = 0; return; } if (!loose(f)) { C.puff = 0; snd('fart', f, .5, 1.7); const m = f.pt('m', P1); FX.poof(m.x, m.y, .8); s.squash(500); f.laugh(true); return; }
  act(f, { dur: 2, start() { C.fly = 1; snd('whee', f, .25, 1.3); f.say('쪼르르!', { again: 3 }); }, tick(f, dt, e, T) {
    const D = .7 + big * .5; if (T > D || !loose(f)) return true; const k = 1 - .5 * T / D; C.puff = big * (1 - T / D); if (s.cx < lo(130)) a += (0 - a) * .25; else if (s.cx > hi(130)) a += (-Math.PI - a) * .25; if (s.cy < 210) { a = Math.abs(Math.sin(a)) > .2 ? -a * .3 : a; w = -w; } a += w * dt * (5.5 + 3 * Math.sin(T * 9)); s.grav = 300; const V = 780 * k; s.vcx += (Math.cos(a) * V - s.vcx) * Math.min(1, dt * 9); s.vcy += (Math.sin(a) * V * .8 - 90 - s.vcy) * Math.min(1, dt * 9); s.w0 = w * 9 * k; s.right = 0;
    hum('fz', 'flap', f, .5, 1.8 - T * .5); if ((pt -= dt) < 0) { pt = .05; const m = f.pt('m', P1); FX.add({ k: K.puff, x: m.x, y: m.y, vx: -Math.cos(a) * 220, vy: -Math.sin(a) * 220, s0: 22, s1: 58, life: .45, c: WH, a: .8, vr: 3 }); } f.gape(.08, 1.9);
  }, end() { C.fly = 0; C.puff = 0; rest(f); f.flew = true; f.laugh(true); } });
}
// 쪼르르 달려가서 주워 담기
function dash(f, it) { const s = f.s; let t = 0, i = 0; f.say('쪼르르!', { again: 4 }); return act(f, { dur: 2.6, tick(f, dt, e, T) { if (!loose(f) || it.dead || it.held || it.slot || it.ins) return true; const d = it.x - s.cx; f.lookAt = it; if (Math.abs(d) < f.w * .44) { s.vcx *= .3; stash(f, it); return true; } s.vcx += (Math.sign(d) * 560 - s.vcx) * Math.min(1, dt * 13); if ((t -= dt) < 0) { t = .075; i++; s.squash(i % 2 ? 150 : -130); snd('tok', f, .2, 2 + i % 2 * .3); if (i % 2) FX.dust(s.cx - Math.sign(d) * 50, f.lane, .18); } }, end: rest }); }
POW.squirrel = {
  tap(f, z, p, n) { if (!can(f)) return false; if (p.held) return true; if (doing(f)) stop(f); cheeks(f); if (z === 'mouth' || z === 'nose') return full(f) ? spit(f) : puffUp(f); return nut(f); },
  // 꾹: 누르는 동안 볼이 점점 빵빵
  hold(f, z, p) { if (!can(f) || z !== 'mouth' && z !== 'nose') return false; cheeks(f).hold = p; return true; },
  rub(f, u, v, l) { const C = cheeks(f); if (Math.abs(v - f.m.an.o[1]) > .16 || !full(f)) return false; C.v += l * .03 * (chance(.5) ? 1 : -1); C.rub += l; if (C.rub > 170) { C.rub = 0; const L = f.got, q = L.find(q => q.it.hide); if (q) { spew(f, q, (u > f.m.an.m[0] ? 1 : -1) * rnd(160, 320), -rnd(420, 620)); f.s.squash(-240); f.laugh(); } } return false; },
  given(f, it) { if (it.kind === 'food' || it.w > 130 || gotOf(f).length > 3) return false; stop(f); cheeks(f); return stash(f, it); }, picked(f) { const C = cheeks(f); C.hold = null; grabbed(f); },
  shaken(f) { cheeks(f); if (full(f)) { burst(f); return; } for (let i = 0; i < 3; i++) W.after(i * .09, () => { const a = f.s.at(.16, .5, P1), it = W.add(new Toy(a.x, a.y, ACORN)); it.lane = it.z = f.lane; it.vx = rnd(-320, 320); it.vy = -rnd(200, 520); it.pbT = W.t + 1; snd('pop', f, .5, 1 + i * .15); }, f); },
  idle(f) { cheeks(f); const it = loose(f) && !f.onTop && gotOf(f).length < 3 && near(f, 480); if (it && it.kind !== 'food') dash(f, it); else if (full(f) > 1 && chance(.5)) spit(f); else nut(f); },
  update(f, dt) {
    warm(f, 'pw_acorn'); const C = cheeks(f), L = gotOf(f), m = f.pt('m', P1), mx = m.x, my = m.y; if (!f.hatOn) { f.hatOn = true; onHead(f, t => can(f) && f.pow.given(f, t)); } let n = 0;
    for (const q of L) {
      const it = q.it; q.t += dt; if (it.hide) { n++; it.x = mx; it.y = my + it.h / 2; continue; } const u = Math.min(1, q.t / (q.toss ? .62 : .12)); it.x = lerp(q.x, mx, u); it.y = lerp(q.y, my + it.h * .5, u) - (q.toss ? 840 * u * (1 - u) : 0); it.rot = q.toss ? u * 9.4 : it.rot * .8; it.z = f.z + .5; f.want1 = 2; if (u < 1) continue;
      it.hide = true; n++; q.t = 0; C.v += 11; C.puff = 0; f.shut = .25; f.s.squash(260); snd('gulp', f, .7, 1 + n * .13); const c = full(f); if (c > 3) W.after(.42, () => burst(f), f); else if (c === 3) f.laugh();
    }
    const h = C.hold; if (h) { if (f.ptr === h && h.mode === 'press' && !h.rub && can(f)) { C.puff = Math.min(1.7, C.puff + dt * .95); C.t = W.t; f.shut = .1; f.s.press = .12 * C.puff; hum('pf', 'stretchL', f, .4, .8 + C.puff * .5); if (C.puff > 1.2) f.s.wobble(Math.sin(W.t * 60) * 40); } else { C.hold = null; f.s.press = 0; if (n) burst(f); else if (C.puff > .35) fizzle(f); } }
    else if (C.puff && !C.fly && W.t - C.t > 1.3) { C.puff = 0; C.n = 0; snd('fart', f, .3, 1.9); FX.poof(mx, my, .5); f.s.squash(200); f.laugh(); }
    if (C.eat && W.t > C.eatT) { C.eat = 0; snd('gulp', f, .5); } C.v += ((Math.min(3, n) * .36 + C.puff + C.eat - C.k) * 240 - C.v * 10) * Math.min(dt, .03); C.k += C.v * Math.min(dt, .03);
    const old = n && can(f) && !doing(f) && L.find(q => q.it.hide && q.t > (q.it.use ? 2.4 : 20)); if (old) spit(f, old); else if (can(f) && L.length < 4 && !doing(f)) for (const it of W.things) if (it.w <= 130 && it.kind !== 'food' && flying(it) && !(it.pbT > W.t)) { const d = Math.hypot(it.x - mx, it.y - it.h / 2 - my); if (d < f.w * 1.1) f.want1 = 2; if (d < f.w * .36) { stash(f, it); break; } }
  },
};
W.on('eat', f => { const C = f.ck; if (!C) return; C.eat = .55; C.eatT = W.t + 6; C.v += 8; });   // 먹은 것도 한참 볼에 물고 있어요

// ================= 라쿤 =================
// 뭐든지 조물조물 씻어서 반짝반짝하게 돌려줘요. 손가락도, 지저분한 친구도. 남의 물건은 슬쩍 들고 시치미를 떼다가 들키면 히히
const LOOT = [[K.star, [1, .86, .3]], [K.coin, [1, .82, .25]], [K.leaf, [.5, .85, .4]], [K.heart, [1, .5, .62]], [K.note, [.6, .7, 1]], [K.coin, [1, .82, .25]]], suds = f => f.ws || (f.ws = { k: 0, to: 0, x: 0, y: 0, r: 70, p: null, t: 0, bt: 0 });
const lather = (f, x, y, k, r) => { const w = suds(f); w.x = x; w.y = y; w.to = k; w.r = r; w.t = .12; };          // 거품이 이번 장면에 있을 자리
const shine = (x, y, n = 8, r = 60) => { FX.sparkle(x, y, n, r); FX.stars(x, y - r * .4, 4); S.play('sparkle', { x, v: .6 }); S.play('ding', { x, v: .5, p: 1.3 }); };
const rinse = f => { const w = suds(f); w.to = 0; FX.burst(K.foam, w.x, w.y, 7, { sp: 300, s: 34, s1: 8, g: 700, life: .6 }); FX.burst(K.drop, w.x, w.y, 7, { sp: 340, wd: 2, s: 15, g: 1200, life: .5, c: [.75, .92, 1], aim: true }); S.play('splash', { x: w.x, v: .4, p: 1.4 }); };
const rubbing = (f, dt, v = .45) => { const w = suds(f); hum('ws', 'scrub', f, v, 1.25); if ((w.bt -= dt) < 0) { w.bt = .16; f.s.wobble(rnd(-130, 130)); f.s.squash(rnd(-90, 110)); FX.bubbles(w.x + rnd(-30, 30), w.y - 20, 1, { life: .9 }); if (chance(.35)) snd('bubble', f, .25, rnd(1.1, 1.5)); } };
const washIt = (f, it) => { const q = keep(f, it); q.x = it.x; q.y = it.y; f.s.squash(260); f.shut = .15; return true; };
// 지저분한 친구에게 달려가서 쓱쓱싹싹 거품칠(다 닦아 버리지는 않아요. 마무리는 유주 몫)
function scrubPal(f, o) {
  const s = f.s, d = Math.sign(o.s.cx - s.cx) || 1; let t0 = 0, st = 0; f.lookAt = o; return act(f, { dur: 6.5, solo: 1, tick(f, dt, e, T) {
    if (o.dead || o.hide || o.glass || o.held) return true; f.lookAt = o; o.act = null; o.tNext = Math.max(o.tNext, .8); if (!t0) { const D = o.s.cx - d * (o.w + f.w) * .44 - s.cx; s.vcx += (clamp(D * 7, -380, 380) - s.vcx) * Math.min(1, dt * 12); if ((st -= dt) < 0) { st = .13; s.squash(140); snd('tok', f, .2, 1.6); } if (Math.abs(D) < 26) { t0 = T; f.lane = Math.max(f.lane, o.lane + 2); f.say('킁킁!', { again: 6 }); } return T > 2.6; }
    const u = T - t0, U = .5 - d * .12 + .26 * Math.sin(u * 9), V = .52 + .30 * Math.sin(u * 2.3 - 1.2), a = o.s.at(U, V, P1); s.vcx *= .8; s.want = d * (.15 + .07 * Math.sin(u * 18)); lather(f, a.x, a.y, 1, 80); rubbing(f, dt); o.skin.wipe('paint', U, V, .13, dt * 1.6); o.addSuds(U, V, dt * 620); o.s.wobble(Math.sin(u * 18) * 26); if (u > .7 && !e.g) { e.g = 1; o.tickle(); } if (u < 2.3) return false;
    rinse(f); o.lump(.5, .03, .34); shine(o.s.cx, o.s.cy, 9, o.w * .5); W.after(.2, () => o.laugh(true), o); return true;
  }, end: rest });
}
// 살금살금 다가가 슬쩍 등 뒤에 숨기고 휘파람
function steal(f, it) {
  const s = f.s, far = { x: 0, y: 60 }; let d = 1, t1 = 0, st = 0, q = null, nt = 0; return act(f, { dur: 7, tick(f, dt, e, T) {
    if (!loose(f)) return true; if (!t1) { if (it.dead || it.held || it.slot || it.ins) return true; d = Math.sign(it.x - s.cx) || 1; far.x = s.cx - d * 600; f.lookAt = far; s.vcx += (d * 190 - s.vcx) * Math.min(1, dt * 10); if ((st -= dt) < 0) { st = .21; s.squash(-210); s.wobble(d * 90); snd('tok', f, .16, 2.1); } if (Math.abs(it.x - s.cx) > f.w * .46) return T > 3.4; t1 = T; q = keep(f, it, { hid: true, x: it.x, y: it.y }); snd('zip', f, .5, 1.4); s.squash(320); f.shut = .15; return false; }
    if (it.slot !== q) return true; const u = T - t1; far.x = s.cx + d * 500; f.lookAt = far; if (u > .25 && s.cx > lo(130) && s.cx < hi(130)) s.vcx += (-d * 110 - s.vcx) * Math.min(1, dt * 6); s.want = Math.sin(u * 7) * .08; f.mouthTo = 0; if (u > nt) { nt += .42; FX.notes(s.cx + d * 50, f.headY + 20, 1); snd('toot', f, .12, 1.6 + (nt * 3 | 0) % 3 * .2); } if (u < 1.9) return false; if (!f.say('히히, 장난이야!', { again: 5 })) f.laugh(true); return true;
  }, end(f) { rest(f); if (q) q.hid = false; } });
}
POW.raccoon = {
  tap(f, z, p, n) {
    const e = f.eff.get('pw'), w = suds(f); if (e) { const q = f.got && f.got.find(q => q.hid); if (q) { stop(f); letGo(f, q, 0, -760); q.it.pbT = W.t + 1; if (!f.say('깜짝이야, 히히!', { again: 3 })) f.laugh(true); f.s.push(0, -380); f.gape(.5, 1.9); return true; } stop(f); }
    if (!can(f)) return false; if (p.held) return true;
    if (z === 'nose') { if (n % 3 === 0) { f.snT = 0; f.sneeze(); return true; } let i = 0; const g = () => { if (i++ < 8 && can(f)) { const o = f.pt('o', P1); f.s.squash(i % 2 ? 240 : -260); f.s.poke(o.x, o.y + (i % 2 ? -14 : 14), 420, .16); snd('squeak', f, .12, 1.7 + i % 2 * .2); if (i % 2) for (const d of [-1, 1]) FX.add({ k: K.puff, x: o.x + d * 16, y: o.y + 6, vx: d * 130, vy: 26, dr: 3, s0: 12, s1: 40, life: .4, c: WH, a: .75 }); W.after(.08, g, f); } else if (can(f)) { w.tap = .9; w.self = true; w.n = n; } }; g();   // 킁킁 냄새를 맡고는 역시 세수
      if (!f.say('킁킁!', { again: 1.5 })) f.laugh(); return true; }
    if (z === 'belly' || z === 'body' || z === 'foot') { w.tap = .95; w.tx = p.x; w.ty = p.y; w.n = n; w.self = false; return true; }
    w.tap = 1.2; w.self = true; w.n = n; f.say('킁킁!', { again: 5 }); return true;   // 머리나 입을 톡하면 제 얼굴을 어푸어푸 세수해요
  },
  // 꾹 누르고 있으면 손가락을 조물조물. 거품이 뭉게뭉게 불어나요
  hold(f, z, p) { if (!can(f) || z !== 'belly' && z !== 'body' && z !== 'foot') return false; suds(f).p = p; suds(f).a = .5; return true; },
  given(f, it) { if (gotOf(f).length) return false; stop(f); return washIt(f, it); }, picked(f) { grabbed(f); const L = gotOf(f); while (L.length) letGo(f, L[0], rnd(-160, 160), -260); },
  // 흔들면 숨겨 둔 보물이 우수수
  shaken(f) {
    for (let i = 0; i < 12; i++) W.after(i * .045, () => { const a = f.s.at(rnd(.25, .75), .7, P1); FX.add({ k: LOOT[i % 6][0], x: a.x, y: a.y, vx: rnd(-330, 330), vy: -rnd(160, 560), g: 1700, floor: f.lane - rnd(4, 30), bn: .55, s0: 40, s1: 34, life: rnd(1.5, 2.3), vr: rnd(-7, 7), rot: rnd(6), c: LOOT[i % 6][1], fout: .2 }); snd(i % 2 ? 'ding' : 'clink', f, .3, 1 + i % 5 * .15); }, f);
    if (!(f.trT > W.t)) { f.trT = W.t + 12; const it = W.add(new Toy(f.s.cx, f.s.cy, chance(.5) ? ACORN : BALL)); it.lane = it.z = f.lane; it.vy = -520; it.vx = rnd(-200, 200); it.pbT = W.t + 1; }
  },
  idle(f) { const g = loose(f) && !f.onTop, o = g && pal(f, 620, o => o.mud > .04), it = g && !gotOf(f).length && near(f, 480); if (o) scrubPal(f, o); else if (it) steal(f, it); else { const w = suds(f); w.tap = 1.5; w.self = true; f.say('킁킁!', { again: 5 }); } },
  update(f, dt) {
    const w = suds(f), L = gotOf(f), s = f.s; if (!f.hatOn) { f.hatOn = true; onHead(f, t => can(f) && f.pow.given(f, t)); } if ((w.t -= dt) < 0) w.to = 0; w.k += (w.to - w.k) * Math.min(1, dt * (w.to ? 7 : 12)); if (f.inW && w.k > .3 && f.inW.addFoam && chance(dt * 9)) f.inW.addFoam(s.cx, 1, 30);
    const h = w.p; if (h) { if (f.ptr === h && h.mode === 'press' && !h.rub && can(f)) { w.a = Math.min(1.75, w.a + dt * .5); lather(f, h.x, h.y - 6, w.a, 74); rubbing(f, dt); f.mouthTo = 1; } else { w.p = null; if (can(f)) { rinse(f); shine(h.x, h.y, 10, 70); if (w.a > .9) for (let i = 0; i < 4; i++) if (bubbleCount() < 24) W.add(new Bubble(h.x + rnd(-50, 50), h.y - 20, rnd(20, 40), rnd(-90, 90), -110)); f.laugh(true); } } }
    if (w.tap > 0) { w.tap -= dt; if (!can(f)) { w.tap = 0; w.self = false; } else { if (w.self) { const m = f.pt('o', P1); w.tx = m.x + Math.sin(W.t * 13) * f.w * .16; w.ty = m.y + Math.cos(W.t * 9) * 12; f.shut = .1; } lather(f, w.tx, w.ty, w.self ? .8 : .55 + Math.min(4, w.n || 1) * .16, 70); rubbing(f, dt); if (w.tap <= 0) { rinse(f); if (w.self) { f.gape(.4, 1.8); shine(s.cx, s.cy - f.h * .15, 5, 60); } else if (w.n % 3 === 0) for (let i = 0; i < 14; i++) f.addSuds(rnd(.15, .85), rnd(.05, .9), 60); w.self = false; f.laugh(w.n > 2); } } }
    if (!L.length) { if (can(f) && !doing(f)) for (const it of W.things) if (flying(it) && !(it.pbT > W.t) && it.kind !== 'food') { const c = f.pt('c', P1); if (Math.hypot(it.x - c.x, it.y - it.h / 2 - c.y) < f.w * .42) { washIt(f, it); break; } } return; }
    const q = L[0], it = q.it, c = f.pt(f.slot && !f.slot.pw ? 'm' : 'b', P1), cx = c.x, cy = c.y + (f.slot ? f.h * .05 : 0); q.t += dt; if (q.hid && doing(f)) { const k = Math.min(1, q.t / .16); it.x = lerp(q.x, s.cx - f.w * .42, k); it.y = lerp(q.y, s.cy + s.foot - f.h * .16 + Math.sin(W.t * 7) * 3, k); it.z = f.z - .4; it.rot = -.35; return; }
    if (q.hid === false) { q.hid = undefined; q.t = 0; q.x = it.x; q.y = it.y; } it.z = f.z + .5; if (!can(f)) { letGo(f, q, 0, -200); return; } const T = q.t;
    if (T < 1.75) { const k = Math.min(1, T / .16), a = Math.sin(T * 24); it.x = lerp(q.x, cx + a * 11, k); it.y = lerp(q.y, cy + it.h * .42 + Math.cos(T * 12) * 5, k); it.rot = a * .22; if (k >= 1) { lather(f, cx, cy, Math.min(1.25, .5 + T * .5), Math.max(64, it.w * .62)); rubbing(f, dt); } f.lookAt = it; return; }
    if (!q.up) { q.up = 1; f.lookAt = null; rinse(f); if (it.kind === 'food' && it.name === 'cotton') { FX.poof(it.x, it.y - it.h / 2, 1.3, [1, .82, .92]); snd('fizz', f, .5); W.remove(it); f.gape(.8, 1.9); f.s.squash(-300); W.after(.5, () => { f.s.wobble(260); if (!f.say('어라? 누가 만졌지?', { again: 1 })) f.laugh(true); }, f); return; } snd('whoosh', f, .4, 1.3); s.squash(-380); }
    const u = Math.min(1, (T - 1.75) / .18); it.x = cx; it.y = lerp(cy + it.h * .42, f.headY + 6, ease(u)); it.rot = Math.sin(T * 9) * .08; if (T > 1.95 && q.up < 2) { q.up = 2; shine(it.x, it.y - it.h / 2, 9, it.w * .6); f.gape(.7, 1.8); } if (T > 2.6) { const d = s.cx > W.cam.x + W.vw / 2 ? -1 : 1; letGo(f, q, d * 190, -430); it.pbT = W.t + 2.5; f.laugh(true); for (let i = 1; i < 4; i++) W.after(i * .35, () => FX.sparkle(it.x, it.cy, 2, it.w * .5), it); }
  },
  // 뭉게뭉게 거품 손
  draw(f, R) { const w = f.ws; if (!w || w.k < .03) return; const r = w.r * w.k, t = W.t; for (let i = 0; i < 11; i++) { const a = i * 2.4 + t * 1.6, q = i < 1 ? 0 : (.45 + .5 * (i % 3) / 2); FX.icon(K.foam, w.x + Math.cos(a) * r * q, w.y + Math.sin(a) * r * q * .72, r * (i < 1 ? 1.25 : .82 + .12 * Math.sin(t * 8 + i * 2)), WH, .97, i + t * .6); } for (let i = 0; i < 4; i++) { const a = i * 1.7 - t * 2.2; FX.icon(K.bubble, w.x + Math.cos(a) * r * .8, w.y + Math.sin(a) * r * .6, r * (.34 + .1 * Math.sin(t * 5 + i)), WH, .95); } },
};

// ================= 사슴 =================
// 뿔에는 뭐든 척척 걸려요(던져도, 얹어도). 머리를 톡하면 뿔에 꽃이 하나씩 피고, 여섯 송이가 차면 꽃비를 뿌리며 사뿐사뿐
const TIP = [[.31, .05, -.30], [.69, .05, .30], [.50, .10, 0], [.20, .13, -.62]], BUD = [[.31, .05, -.08], [.69, .05, .08], [.205, .13, -.62], [.80, .13, .62], [.405, .135, .40], [.595, .135, -.40]], BLOOM = [WH, [1, .86, .62], [.86, .80, 1], [1, .80, .80], [.80, .95, 1], [1, .95, .72]], NOTE = [1, 1.125, 1.25, 1.5, 1.667, 2], PET = [[1, .62, .78], [1, .80, .88], [1, .90, .62], [.86, .76, 1]];
const buds = f => f.bl || (f.bl = { n: 0, k: new Float32Array(6), v: new Float32Array(6) });
const petals = (x, y, n, r = 60, up = 0) => { for (let i = 0; i < n; i++) FX.add({ k: K.petal, x: x + rnd(-r, r), y: y + rnd(-r, r) * .4, vx: rnd(-90, 90), vy: rnd(-40, 60) - up * rnd(.5, 1.3), g: 110, s0: rnd(20, 32), s1: 16, life: rnd(1.4, 2.3), rot: rnd(6), vr: rnd(-4, 4), wob: 40, c: pick(PET), fout: .3 }); };
function bloom(f) {
  const b = buds(f); if (b.n > 5) return true; const i = b.n++, p = f.s.at(BUD[i][0], BUD[i][1], P1); b.v[i] = 16; f.s.squash(260); f.shut = .3; snd('ding', f, .5, NOTE[i]); petals(p.x, p.y, 3, 16, 60); FX.ring(p.x, p.y, 70, [1, .9, .95], .25, .7);
  if (b.n > 5) W.after(.4, () => { if (b.n < 6) return; b.n = 0; petals(f.s.cx, f.headY, 14, 130, 260); snd('magic', f, .4); for (const o of W.friends) if (o !== f && can(o) && Math.abs(o.s.cx - f.s.cx) < 520) W.after(rnd(.3, .7), () => { petals(o.s.cx, o.headY - 60, 3, 70); o.love(); }, o); if (loose(f) && !f.onTop) prance(f, 3); else f.laugh(true); }, f); else if (b.n === 1) f.say('사뿐사뿐!', { again: 9 }); return true;
}
// 천천히 뜨는 뜀. 옆 친구가 있으면 머리 위로 사뿐 넘어가요
function prance(f, n = 2, o) {
  const s = f.s, V = 600, g = 1000, A = 2 * V / g; let d = s.cx > W.cam.x + W.vw / 2 ? -1 : 1, k = -1, vx = 0, pt = 0, t0 = 0; f.say('사뿐사뿐!', { again: 4 }); return act(f, { dur: 6, solo: 1, start() { s.squash(380); }, tick(f, dt, e, T) {
    if (T < .12) return false; if (!f.air && T > t0) { if (++k >= n) { s.vcx *= .2; s.squash(260); f.laugh(); return true; } if (k) { snd('ding', f, .4, NOTE[k % 6]); petals(s.cx, f.lane - 12, 3, 60, 90); } let to = s.cx + d * 250; if (o && !k) { d = Math.sign(o.s.cx - s.cx) || 1; to = o.s.cx + d * (o.w * .5 + f.w * .62); f.lane = Math.max(f.lane, o.lane + 2); if (loose(o)) W.after(A * .5, () => { petals(s.cx, f.lane - f.h, 4, 40); o.shut = .3; o.laugh(true); o.s.squash(300); }, o); } if (to < lo(130) || to > hi(130)) { d = -d; if (!o || k) to = s.cx + d * 250; }
      to = clamp(to, lo(120), hi(120)); vx = (to - s.cx) / A; s.setV(vx, -V - (o && !k ? 130 : 0)); t0 = T + .15; s.squash(-260); snd('hop', f, .4, 1.4); }
    s.grav = g; s.vcx = vx; s.want = clamp(s.vcy * .00042, -.22, .26) * d; f.shut = s.vcy > -150 && s.vcy < 220 ? .1 : f.shut; if (f.air > 0 && (pt -= dt) < 0) { pt = .13; FX.add({ k: K.petal, x: s.cx + rnd(-40, 40), y: s.cy + rnd(0, 60), vx: -vx * .15, vy: 20, g: 120, s0: 24, s1: 12, life: 1.1, rot: rnd(6), vr: rnd(-4, 4), wob: 26, c: pick(PET), fout: .3 }); } return false;
  }, end: rest });
}
function hook(f, it) {
  const L = gotOf(f); if (it.w > 150 || L.length > 3) return false; let i = 0; while (L.some(q => q.i === i)) i++; const q = keep(f, it, { i, a: it.rot || 0, av: rnd(-3, 3), x: it.x, y: it.y }), p = f.s.at(TIP[i][0], TIP[i][1], P1); q.t = 0; f.s.squash(260); f.s.wobble((TIP[i][2] || .2) * 500); f.shut = .2; snd('ding', f, .7, NOTE[[0, 2, 3, 5][i]]); snd('tok', f, .5, 1.3); FX.ring(p.x, p.y, 100, [1, 1, .8], .28, .8); if (L.length === 3) { snd('tada', f, .45); FX.stars(f.s.cx, f.headY - 40, 8); f.laugh(true); } else f.laugh(); return true;
}
// 고개를 탈탈탈: 뿔에 걸린 것이 하나씩 휙휙 날아가요
function fling(f) { let i = 0; const g = () => { const L = gotOf(f); if (!L.length || f.glass) { if (i) f.laugh(true); return; } const d = i++ % 2 ? -1 : 1, q = L[L.length - 1]; f.s.wobble(d * 620); f.s.squash(-160); f.shut = .15; const it = letGo(f, q, d * rnd(240, 520), -rnd(380, 720)); it.vr = d * 9; it.pbT = W.t + 1.6; snd('whoosh', f, .55, 1 + i * .1); W.after(.15, g, f); }; g(); return true; }
POW.deer = {
  tap(f, z, p, n) { if (!can(f)) return false; if (p.held) return true; if (doing(f)) stop(f); if (z === 'head') return gotOf(f).length ? fling(f) : bloom(f); if (z !== 'nose' && z !== 'mouth' && loose(f) && low(f)) return prance(f, n > 2 ? 3 : 1, n > 1 ? pal(f, 420) : null); return bloom(f); },
  given: (f, it) => it.y - it.h / 2 < f.headY + f.h * .30 && hook(f, it), picked: grabbed,
  shaken(f) { const b = buds(f); if (gotOf(f).length) fling(f); petals(f.s.cx, f.headY, 6 + b.n * 2, 90, 220); if (b.n) { b.n = 0; snd('rustle', f, .6); } },
  idle(f) { const o = loose(f) && !f.onTop && pal(f, 400), r = Math.random(); if (f.got && f.got.length && r < .4) fling(f); else if (loose(f) && !f.onTop && r < .75) prance(f, 2, o); else { bloom(f); W.after(.35, () => bloom(f), f); } },
  update(f, dt) {
    warm(f, 'chars/st_flower.webp'); const L = gotOf(f), b = buds(f), s = f.s, h = Math.min(dt, .03); if (!f.hatOn) { f.hatOn = true; onHead(f, t => can(f) && hook(f, t)); } for (let i = 0; i < 6; i++) { b.v[i] += (((i < b.n ? 1 : 0) - b.k[i]) * 300 - b.v[i] * 15) * h; b.k[i] = Math.max(0, b.k[i] + b.v[i] * h); }
    for (const q of L) { const it = q.it, t = TIP[q.i], p = s.at(t[0], t[1], P1), k = Math.min(1, (q.t += dt) / .1); q.av += ((t[2] + s.a - s.vcx * .0007 - q.a) * 130 - q.av * 6) * h; q.a += q.av * h; it.rot = q.a; it.x = lerp(q.x, p.x + Math.sin(q.a) * it.h * .34, k); it.y = lerp(q.y, p.y - Math.cos(q.a) * it.h * .34 + it.h / 2, k); it.z = f.z + .5 + q.i * .01; it.hide = !!f.hide; }
    if (L.length && f.mode === 'sleep') { for (const q of L.slice()) letGo(f, q, rnd(-90, 90), -140); return; }   // 잠들면 스르르 내려놓기
    if (L.length && L[0].t > 18 && can(f) && !doing(f)) { L[0].t = 1; fling(f); return; } if (can(f) && L.length < 4 && !doing(f)) for (const it of W.things) if (it.w <= 150 && flying(it) && !(it.pbT > W.t)) { const p = s.at(.5, .08, P1); if (Math.hypot(it.x - p.x, it.y - it.h / 2 - p.y) < f.w * .40) { hook(f, it); break; } }
  },
  draw(f, R) { const b = f.bl; if (!b || f.curled) return; const t = W.tex('chars/st_flower.webp'); for (let i = 5; i >= 0; i--) { const k = b.k[i]; if (k < .03) continue; const q = BUD[i], p = f.s.at(q[0], q[1], P1), z = f.w * .25 * k, c = BLOOM[i]; R.spr(t, p.x, p.y, z, z, { ay: .74, rot: f.s.a + q[2] + Math.sin(W.t * 2 + i) * .06, c: col(c[0], c[1], c[2], 1) }); } },
};

// ================= 코알라 =================
// 친구 옆구리에 꼭 매달려 다녀요. 톡할 때마다 어깨로, 머리 위로 기어오르다가 반대쪽으로 쭈욱. 코를 톡하면 쿨쿨 콧물 풍선
const SPOTK = [[.46, .60, 0, -.30], [.37, .32, 0, -.20], [0, .05, -.30, 0]];   // 옆구리 → 어깨 → 머리 꼭대기: 가운데에서 옆으로, 위에서, 더 위로(코알라 키의 몇 배), 기울기
function cling(f, o, st = 0) {
  const s = f.s; let d = s.cx < o.s.cx ? -1 : 1, i = st, n = 0; f.thrown = f.flew = false; snd('squish', f, .5, 1.1); o.s.wobble(-d * 300); o.s.squash(160); W.after(.2, () => o.laugh(true), o); f.shut = .9; FX.hearts(s.cx, s.cy - f.h * .3, 3);
  const e = ride(f, { host: o, z: .7, u: .5, v: .52, big: .74, k: .5, dur: 18, at(e, q) { const a = o.s.a, h = e.y * f.h; o.s.at(clamp(.5 + e.u, 0, 1), clamp(e.v, 0, 1), q); q.x += Math.sin(a) * -h; q.y += Math.cos(a) * h; },
    tap(f) { if (++i > 2) { i = 0; d = -d; snd('slide', f, .3); f.laugh(true); } else { snd('squeak', f, .45, 1 + i * .2); snd('stretch', f, .35, 1.2 + i * .2); f.laugh(); } s.squash(-340); o.s.squash(220); o.s.wobble(d * 220); if (i === 2) o.tickle(); return true; },
    tick(f, dt, e, T) { const q = SPOTK[i], k = Math.min(1, dt * (i || T < 1 ? 11 : 6)); e.u += (q[0] * d - e.u) * k; e.v += (q[1] - e.v) * k; e.y += (q[2] - e.y) * k; e.a += (q[3] * d - e.a) * k; if (T / 2.3 > n + .8) { n++; f.shut = .9; s.squash(-240); o.s.squash(150); FX.hearts(s.cx, s.cy - f.h * .35, 1); if (n === 1) f.say('음~ 좋아!', { again: 9 }) || f.say('쿨쿨!', { again: 9 }); else if (n % 2) o.s.wobble(d * 160); } return T > 15; },
    end(f, e, self) { if (self) { s.setV(d * 240, -430); snd('squish', f, .3); f.laugh(true); } } });
  const q = SPOTK[i]; e.u = q[0] * d; e.v = q[1]; e.y = q[2]; e.a = 0; return true;
}
// 손을 놓았거나 날아가는 자리에 매달릴 친구가 있나
const hugger = (f, m = .5) => { let b = null, d = 1e9; for (const o of W.friends) { if (o === f || !can(o) || o.slot && o.slot.ride || o.has('ride') || o.has('pw') || o.mode === 'sleep') continue; const x = Math.abs(o.s.cx - f.s.cx), y = Math.abs(o.s.cy - f.s.cy); if (x < (o.w + f.w) * m && y < (o.h + f.h) * m && x + y < d) { d = x + y; b = o; } } return b; };
// 꾸벅꾸벅 콧물 풍선. 톡하면 뿅 하고 깨요. 세 번째에는 풍선이 온몸을 싸고 둥실
function doze(f, n) {
  const s = f.s, big = n % 3 === 0 && loose(f) && bubbleCount() < 20, b = f.nb = { r: 0, on: 1 }; let br = -1; return act(f, { dur: 8, start() { if (!f.say('쿨쿨!', { again: 1.5 })) snd('yawn', f, .5, 1.1); s.squash(260); }, tick(f, dt, e, T) {
    f.shut = .2; f.mouthTo = .1; s.want = Math.sin(T * 1.7) * .08; const i = T / 1.15 | 0, u = T / 1.15 - i, to = (big ? .30 + i * .42 : .24 + i * .10) * (.55 + .75 * Math.sin(Math.PI * u)); b.r += (to - b.r) * Math.min(1, dt * 9); if (i !== br) { br = i; snd('snore', f, .32, 1.15 + i * .06); s.squash(-150); const q = s.at(.68, .10, P1); FX.add({ k: K.zzz, x: q.x, y: q.y, vx: 20, vy: -52, s0: 18, s1: 52, life: 1.8, c: [.66, .78, 1], a: .95, wob: 14, fin: .2, fout: .4, z: 2 }); }
    if (big && T > 3.1) { const q = W.add(new Bubble(s.cx, s.cy, f.h * .62, 0, -60)); q.r = f.h * .3; f.nb = null; W.after(0, () => { if (!q.dead && loose(f)) q.capture(f); }, f); return true; } if (T > (big ? 9 : 4.6)) { popNose(f); return true; } return false;
  }, end(f) { rest(f); f.nb = null; } });
}
function popNose(f) { const b = f.nb; if (!b) return; f.nb = null; const p = f.pt('o', P1), x = p.x + f.w * .1, y = p.y + 14; snd('bubpop', f, .6, 1.1); FX.burst(K.drop, x, y, 9, { sp: 280, s: 13, s1: 5, g: 700, life: .45, c: [.85, .95, 1] }); FX.ring(x, y, 60 + b.r * f.w, WH, .25, .8); W.after(0, () => { f.shut = 0; f.gape(.5, 1.9); jolt(f, 0, .85); }, f); }
// 가까운 친구에게 아장아장 달려가서 꼬옥
function toPal(f) {
  const o = loose(f) && !f.onTop && pal(f, 640); if (!o) return false; const s = f.s; let t = 0, i = 0; return act(f, { dur: 4.5, tick(f, dt, e, T) { if (!loose(f) || !loose(o) || o.held) return true; const D = o.s.cx - s.cx; f.lookAt = o; if (Math.abs(D) < (o.w + f.w) * .44) { W.after(0, () => { if (loose(f) && can(o)) cling(f, o); }, f); return true; } s.vcx += (Math.sign(D) * 190 - s.vcx) * Math.min(1, dt * 9); if ((t -= dt) < 0) { t = .24; i++; s.wobble(i % 2 ? 200 : -200); s.squash(140); snd('tok', f, .2, .95 + i % 2 * .15); } }, end: rest });
}
POW.koala = {
  tap(f, z, p, n) { if (!can(f)) return false; if (p.held) return true; if (f.nb) { popNose(f); stop(f); return true; } if (doing(f)) stop(f); if (z === 'nose' || z === 'mouth' || z === 'head') { f.nbN = (f.nbN | 0) + 1; return doze(f, f.nbN); } return toPal(f) || doze(f, 1); },
  // 꾹: 손가락을 두 팔로 꼭 안고 대롱대롱
  hold(f, z, p) { if (!can(f) || !dangle(f, p, .5, .30, .45)) return false; f.shut = 1.2; snd('squish', f, .5, 1.2); FX.hearts(p.x, p.y - 40, 4); f.say('음~ 좋아!', { again: 6 }) || f.laugh(); return true; },
  dropped(f) { const o = hugger(f, .46); if (o) cling(f, o, f.s.cy < o.s.cy - o.h * .42 && Math.abs(f.s.cx - o.s.cx) < o.w * .3 ? 2 : 0); }, picked(f) { grabbed(f); f.nb = null; },
  land(f) { const o = f.onTop; if (!o || o.mode === 'sleep' || o.has('ride') || o.slot && o.slot.ride) return false; cling(f, o, 2); return true; },
  idle(f) { if (!toPal(f)) doze(f, 1); },
  update(f, dt) { hanging(f, dt); if (f.thrown && loose(f) && f.air > .05 && !f.has('ride')) { const o = hugger(f, .40); if (o) cling(f, o); } },
  draw(f) { const b = f.nb; if (!b || b.r < .03) return; const p = f.pt('o', P1), r = b.r * f.w, x = p.x + r * .34 + f.w * .04, y = p.y + r * .22 + f.w * .03, q = Math.sin(W.t * 3) * .12; FX.icon(K.ball, x, y, r, AQ, .52); FX.icon(K.bubble, x, y, r * 1.12, WH, 1, q); FX.icon(K.ring, x, y, r * 1.03, WH, .95); FX.icon(K.ball, x - r * .20, y - r * .22, r * .26, WH, .95, -.6, false, .7); FX.icon(K.ball, x + r * .22, y + r * .24, r * .11, WH, .7); },
};

// 모두에게: 첫 톡에는 진짜 울음이 먼저 나고, 여섯·열·열세 번째 톡은 깜짝 장난(딸꾹질·벌러덩·유리 똑똑)에 자리를 내줘요. 화면 밖에 있으면 장기를 쉬고, 바닥에 튕겨 너무 높이 솟으면(천장 위로 사라지면) 알맞게 눌러 주고, 좌표 없는 톡(다른 파일이 대신 불러 준 것)은 몸 가운데로 쳐요
for (const k of 'fox squirrel raccoon deer giraffe koala penguin shark whale octo turtle crab fish dolphin'.split(' ')) {
  const p = POW[k], g = p.idle, u = p.update, tp = p.tap; p.idle = f => { if (W.seen(f.s.cx, -60)) g.call(p, f); };
  p.tap = (f, z, q, n) => {
    if ((n === 6 || n === 10 || n > 12) && loose(f) && f.air < .12 && !doing(f) && !(f.got && f.got.length)) return false; if (n % 3 === 1 && can(f) && S.list['cry_' + k]) f.cry(.9);
    return tp.call(p, f, z, q && q.x === q.x && q.x !== undefined ? q : { ...q, x: f.s.cx, y: f.s.cy }, n);
  };
  p.update = (f, dt) => { if (u) u.call(p, f, dt); if (f.mode === 'free' && f.s.vcy < -1750) f.s.vcy = -1750; };
}

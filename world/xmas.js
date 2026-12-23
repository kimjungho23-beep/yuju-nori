// 크리스마스 무렵(12월 23~26일)에만: 딸랑딸랑 산타 썰매가 방마다 창밖과 마당 하늘을 지나가고, 선물이 우산을 타고 둥실둥실 내려와요.
// 선물은 톡톡톡 하면 열려요. 하루에 23일 1개, 24일 2개, 25일 5개, 26일 2개. 다른 날에는 아무 일도 안 해요. 미리 보기는 주소 꼬리 ?xmas=5
// 친구들이 쓰던 모자·뿔·빨간 코는 산타가 간 뒤에도 1월 6일까지 그대로 쓰고 있어요(트리 장식도 그때까지, yard_toys.js)
import { W, Item, Thing, clamp, lerp, rnd, pick, chance } from './core/world.js';
import { FX, K } from './core/fx.js';
import { S } from './core/sound.js';
import { V } from './core/voice.js';
import { Sky } from './core/sky.js';
import { Duck } from './items.js';
import { makeFood } from './foods.js';
import { makeToy } from './toys.js';

const MANY = { 23: 1, 24: 2, 25: 5, 26: 2 }, KEY = 'yj_xmas', TRY = clamp(+new URLSearchParams(location.search).get('xmas') || 0, 0, 9), P1 = { x: 0, y: 0 }, P2 = { x: 0, y: 0 };
const dayKey = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }, howMany = () => { const d = new Date(); return TRY || (d.getMonth() === 11 && MANY[d.getDate()]) || 0; }, late = () => { const d = new Date(), n = d.getDate(); return d.getMonth() === 11 ? n > 26 : d.getMonth() === 0 && n < 7; };   // late: 산타는 갔지만 모자는 아직 쓰는 때
const read = () => { try { const o = JSON.parse(localStorage.getItem(KEY)); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } };
const wins = f => W.friends.filter(f => f && !f.hide && !f.away && W.seen(f.s.cx, -30)), awake = f => f.mode !== 'sleep' && !f.curled;

// ================= 쓰고 붙이는 것: 산타 모자, 사슴뿔, 빨간 코 ================= 톡하면 딸랑, 잡아당기면 뽁, 다른 친구 머리에 놓으면 쏙
const KIND = { hat: ['xm_hat', .60, .985], antler: ['xm_antler', .66, .50], nose: ['xm_nose', .17, .5] }, hats = [];
const TOP = { yuju: .004, rabbit: .075, puppy: .007, cat: .078, bear: .01, panda: .08, elephant: .008, pig: .012, chick: .008, sheep: .01, lion: .008, tiger: .048, monkey: .013, fox: .06, squirrel: .023, raccoon: .02, deer: .172, giraffe: .108, koala: .014, penguin: .085, shark: .026, whale: .007, octo: .007, turtle: .003, crab: .07, fish: .021, dolphin: .066 };   // 친구마다 정수리 높이(그림의 위에서부터)
class Hat extends Item {
  constructor(k, x, y, lane) { const q = KIND[k]; super({ art: q[0], x, y, lane, w: 96, h: 88, wt: .1, bounce: .4, snd: 'tap', slop: 6, kind: 'toy' }); this.k9 = k; this.logName = { hat: '산타 모자', antler: '사슴뿔', nose: '빨간 코' }[k]; this.temp = true; this.who = null; this.turn = 0; this.n = 0; hats.push(this); }
  // 머리(코) 자리: 말랑한 몸을 따라 움직이고 기울어요
  spot(f) {
    const a = f.m.an.f, E = f.m.eyes, m = f.m.mouth || f.m.an.m; let u = a[0], v = a[1] - .035; if (this.k9 === 'antler') v = (TOP[f.id] || 0) + .012; if (this.k9 === 'nose') { const e = E && E.length > 1 ? (E[0][1] + E[1][1]) / 2 : a[1]; u = m[0]; v = lerp(e, m[1], .52); } if (f.curled) { const q = f.uv(u, v); u = q.u; v = q.v; }
    f.s.at(clamp(u - .12, 0, 1), v, P1); f.s.at(clamp(u + .12, 0, 1), v, P2); return { x: (P1.x + P2.x) / 2, y: (P1.y + P2.y) / 2, r: Math.atan2(P2.y - P1.y, P2.x - P1.x) };
  }
  wear(f, quiet) {
    for (const h of hats.slice()) if (h !== this && h.who === f && (h.k9 === 'nose') === (this.k9 === 'nose')) h.off(rnd(-260, 260), -420); if (this.ins) this.outof(); if (this.slot) this.leave(); this.who = f; this.fixed = true; this.rest = this.inW = null; this.vx = this.vy = this.vr = 0; this.fly = null; this.boing(quiet ? 0 : -6); if (quiet) return;
    f.s.squash(260); f.shut = .3; S.play('stick', { x: this.x, v: .5 }); S.play('jingle', { x: this.x, v: .32, p: this.k9 === 'nose' ? 1.4 : 1.1, gap: .1 }); FX.sparkle(this.x, this.y - this.h / 2, 5, this.w * .5); W.after(.25, () => { if (awake(f)) f.laugh(true); }, f); save();   // 쓰자마자 앱을 꺼도 남게
  }
  off(vx = 0, vy = 0) { if (!this.who) return; const f = this.who; this.last = keyOf(this); for (const h of hats) if (h !== this && h.last === this.last) h.last = null; this.who = null; this.fixed = false; this.on = false; this.sleep = 0; this.vx = vx; this.vy = vy; this.vr = rnd(-3, 3); this.lane = f.lane; this.z = f.lane; }
  dragStart(p) { if (this.fly) { this.fly = null; this.fixed = false; } if (this.who) { const f = this.who; this.off(); f.s.squash(-240); S.play('pop', { x: this.x, v: .5 }); } super.dragStart(p); }
  onDrop() { let b = null, d = 0; for (const f of W.friends) { if (f.hide || f.away) continue; const q = this.spot(f), l = Math.hypot(q.x - this.x, q.y - (this.y - this.h * .4)); if (l < 118 + f.w * .12 && (!b || l < d)) { d = l; b = f; } } if (b) { this.wear(b); return true; } }
  onTap(p) { S.play('jingle', { x: this.x, v: .5, p: this.k9 === 'nose' ? 1.5 : 1.15 }); FX.sparkle(this.x, this.y - this.h * .5, 4, this.w * .5); if (this.who) { this.vy = 0; if (++this.n % 3 === 0) { this.turn = 1; S.play('whee', { x: this.x, v: .25, p: 1.3 }); } if (this.k9 === 'nose') this.lit = 1.2; if (awake(this.who)) this.who.laugh(true); } }
  update(dt) {
    super.update(dt); if (this.lit > 0) this.lit -= dt; if (this.turn > 0) this.turn = Math.max(0, this.turn - dt / .7); const f = this.who;
    if (this.fly) { const q = this.fly; q.t += dt / q.d; const k = clamp(q.t, 0, 1), g = q.f; if (g.dead || g.hide) { this.fly = null; this.fixed = false; } else { const s = this.spot(g), k1 = k * k * (3 - 2 * k); this.x = lerp(q.x, s.x, k1); this.y = lerp(q.y, s.y + this.h * .2, k1) - Math.sin(k * Math.PI) * 210; this.rot = (1 - k) * q.r; this.z = 4000; this.w = lerp(60, KIND[this.k9][1] * g.w, k); this.h = this.w * this.ar; if (k >= 1) this.wear(g); } return; }
    if (!f) { if (!this.held) { const w = this.k9 === 'nose' ? 44 : 112; this.w += (w - this.w) * Math.min(1, dt * 6); this.h = this.w * this.ar; } return; }
    if (f.dead) { later[keyOf(this)] = this.k9; this.off(); W.remove(this); return; } const s = this.spot(f), q = KIND[this.k9], up = Math.sin(this.turn * Math.PI) * 90; this.w += (f.w * q[1] - this.w) * Math.min(1, dt * 14); this.h = this.w * this.ar; this.x = s.x; this.y = s.y + this.h * (1 - q[2]) - up * Math.cos(s.r); this.x += up * Math.sin(s.r); this.rot = s.r + this.turn * Math.PI * 2; this.z = f.z + (this.k9 === 'nose' ? .32 : this.k9 === 'antler' ? -.2 : .34); this.hide = !!f.hide || !!f.away; this.lane = f.lane;
  }
  get ar() { const t = this.tx; return t && t.ready ? t.h / t.w : 1; }
  size() { }
  draw(R) { const t = this.tx, k = this.k; if (!t || !t.ready || this.hide) return; if (!this.who && !this.fly && !this.held && this.on) W.shadow(this.x, this.lane, this.w * .8, .2); R.spr(t, this.x, this.y, this.w * (2 - k), this.h * k, { ax: .5, ay: 1, rot: this.rot }); if (this.lit > 0) FX.icon(K.glow, this.x, this.y - this.h / 2, this.w * 4.4, [1, .3, .25], Math.min(1, this.lit) * .55, 0, true); }
}

// ================= 선물 =================
const WHAT = {
  // 모자가 튀어나와 화면 안 친구들 머리에 하나씩 쏙
  hats(x, y) { const L = wins().sort((a, b) => (b.id === 'yuju') - (a.id === 'yuju') || Math.abs(a.s.cx - x) - Math.abs(b.s.cx - x)).slice(0, 6), D = ['hat', 'antler', 'hat', 'nose', 'hat', 'antler']; L.forEach((f, i) => { const h = W.add(new Hat(f.id === 'deer' ? 'nose' : f.id === 'rabbit' || f.id === 'giraffe' ? 'hat' : D[i % 6], x, y, f.lane)); h.fixed = true; h.fly = { f, t: -i * .28, d: .75, x, y, r: rnd(-7, 7) }; h.w = 60; }); if (!L.length) W.add(new Hat('hat', x, y, 740)).vy = -600; },
  // 간식 분수
  snacks(x, y) { if (W.ask) for (const f of W.friends) f.mildT = W.t + 15; const L = ['cake', 'cookie', 'star', 'lolly', 'cone', 'cotton', 'popcorn'].sort(() => Math.random() - .5).slice(0, 5); L.forEach((n, i) => W.after(i * .11, () => { const t = makeFood(n, x, y); if (!t) return; t.temp = 2; t.lane = clamp(rnd(700, 776), 0, 790); t.vx = (i - 2) * 190 + rnd(-40, 40); t.vy = -rnd(780, 1050); t.on = false; S.play('pop', { x, v: .5, p: 1 + i * .07 }); })); },
  // 방 안에 눈이 펑펑, 친구들 머리에 하얗게
  snow() { snowT = 14; V.say('어? 눈이 와요! 하얀 눈이 펑펑!', { pri: 1, again: 0 }); },
  // 오리 떼
  ducks(x, y) { for (let i = 0; i < 6; i++) W.after(i * .13, () => { const d = W.add(new Duck({ x, y, lane: rnd(690, 780), w: rnd(70, 98), h: 0 })); d.h = d.w * .96; d.temp = 2; d.vx = (i - 2.5) * 150 + rnd(-40, 40); d.vy = -rnd(620, 980); ducks.push(d); S.play('squeak', { x, v: .5, p: 1.25 - i * .06, gap: 0 }); while (ducks.length > 9) { const j = ducks.findIndex(a => a.dead || !a.held && !a.slot); if (j < 0) break; const [a] = ducks.splice(j, 1); if (!a.dead) { FX.poof(a.x, a.y - 30, .6); W.remove(a); } } }); },
  // 불꽃과 풍선
  party(x, y) { for (let i = 0; i < 4; i++) W.after(.15 + i * .5, () => { const X = clamp(x + (i - 1.5) * 260, W.cam.x + 120, W.cam.x + W.vw - 120), Y = rnd(150, 320), c = pick([[1, .45, .6], [.4, .8, 1], [1, .85, .3], [.6, .95, .5]]); FX.burst(K.star, X, Y, 26, { sp: 520, s: 26, s1: 5, g: 300, dr: 1.6, life: 1.1, c, z: 2 }); FX.ring(X, Y, 300, c, .5, .8); S.play('firework', { x: X, v: .42, p: rnd(.95, 1.2) }); }); for (let i = 0; i < 3; i++) W.after(.2 + i * .2, () => { const b = makeToy('balloon', x + (i - 1) * 70, y - 40, { vx: (i - 1) * 60, vy: -120 }); if (b) b.temp = true; }); },
}, ORDER = ['hats', 'snacks', 'snow', 'ducks', 'party'], TURN = { 24: ['ducks', 'snow', 'party', 'snacks', 'hats'], 26: ['party', 'snacks', 'ducks', 'snow', 'hats'] }, ducks = [];   // TURN: 날마다 첫 선물이 새것이게 24일과 26일은 차례가 달라요
let snowT = 0, fly = null, wait = 20, left = 0, day = '', got = 0, bonus = 0, born = 0, gifts = [], sled = null, chime = 0;

class Gift extends Item {
  constructor(x, lane, i) { const w = rnd(118, 148); super({ art: 'xm_gift' + (1 + i % 4), kindN: 1 + i % 4, kind: 'gift', x, y: -30, w, h: w * 447 / 401, lane, wt: .5, bounce: .34, snd: 'thud', slop: 9, raise: 18, floats: true }); Object.assign(this, { sized: true, temp: true, fixed: true, para: 1, T: rnd(9), n: 0, x0: x, itch: rnd(5, 9), um: W.tex('parasol'), noCar: true }); gifts.push(this); }
  get z() { return Math.max(this.z9 || 0, 2600); } set z(v) { this.z9 = v; }   // 언제나 맨 앞에(떠다니는 친구들에게도 안 가려지게)
  drop() { if (!this.para) return; this.para = 0; this.fixed = false; this.on = false; this.vy = 60; S.play('poof', { x: this.x, v: .3, p: 1.3 }); FX.poof(this.x, this.y - this.h - 60, .8, [1, .95, .85]); }
  dragStart(p) { this.drop(); super.dragStart(p); S.play('shake', { x: this.x, v: .3 }); }
  onDrag() { if (Math.abs(this.vx) + Math.abs(this.vy) > 900 && chance(W.dt * 7)) S.play('shake', { x: this.x, v: .3, p: rnd(.9, 1.2) }); }   // 흔들면 속에서 달그락
  down() { this.boing(-4); }
  tap(p) {
    this.drop(); this.n++; if (this.n > 2) { this.open(); return; } S.play('shake', { x: this.x, v: .45 + .15 * this.n, p: 1 + .12 * this.n }); S.play('jingle', { x: this.x, v: .22 * this.n, p: 1 + .15 * this.n }); this.boing(6 + this.n * 3); this.vr = rnd(2, 4) * (chance(.5) ? 1 : -1); if (this.on) { this.vy = -220 - 110 * this.n; this.on = false; } this.sleep = 0; FX.sparkle(this.x, this.y - this.h * .6, 4 + this.n * 3, this.w * .6); for (const f of wins().slice(0, 4)) if (awake(f)) { f.lookAt = this; W.after(1.4, () => { if (f.lookAt === this) f.lookAt = null; }, f); }
  }
  open() {
    if (this.dead) return; const x = this.x, y = this.y - this.h * .55, what = (TURN[new Date().getDate()] || ORDER)[got % ORDER.length]; got++; left = Math.max(0, left - 1); save(); W.remove(this); S.play('tada', { x, v: .5 }); S.play('rip', { x, v: .45 }); FX.confetti(x, y, 34, { sp: 620 }); FX.stars(x, y, 10); FX.ring(x, y, 330, [1, .95, .7], .45, .8); W.shake(4);
    for (const f of wins()) if (awake(f) && !f.held && chance(.75)) W.after(rnd(.1, .5), () => { f.laugh(true); f.hop(0, .8); }, f); WHAT[what](x, y); W.emit('gift', this, what);
  }
  land(v) { if (v > 260) FX.dust(this.x, this.y, .5); if (v > 180) S.play('shake', { x: this.x, v: clamp(v / 2600, .1, .35) }); }
  update(dt) {
    super.update(dt); this.T += dt; if (this.para) { this.y += (this.fast || 118) * dt; this.x = this.x0 + Math.sin(this.T * 1.5) * 30; this.rot = Math.sin(this.T * 1.5 + 1) * .13; if (this.y >= this.lane) { this.y = this.lane; this.para = 0; this.fixed = false; this.on = false; this.vy = 0; this.boing(-6); this.rot = 0; S.play('tok', { x: this.x, v: .6 }); FX.dust(this.x, this.lane, .7); FX.add({ k: K.puff, x: this.x, y: this.y - this.h - 70, vy: -40, s0: 60, s1: 150, life: .4, a: .8, c: [1, .95, .9] }); } return; }
    if (this.held) return; this.rot += -this.rot * Math.min(1, dt * 5); this.vr *= Math.exp(-6 * dt); if ((this.itch -= dt) < 0) { this.itch = rnd(7, 13); if (this.on && W.seen(this.x)) { this.boing(4); this.vr = rnd(-2.4, 2.4); S.play('shake', { x: this.x, v: .14 }); } }
  }
  draw(R) { if (this.para && this.um.ready) { const w = this.w * 1.45, c = Math.cos(this.rot), s = Math.sin(this.rot), H = this.h * .62; R.spr(this.um, this.x + s * H, this.y - c * H, w, w * this.um.h / this.um.w, { ax: .5, ay: 1, rot: this.rot }); W.shadow(this.x, this.lane, this.w * .7, .10); } else if (!this.held) W.shadow(this.x, this.lane, this.w * .9, .24); const t = this.tx; if (t.ready) R.spr(t, this.x, this.y, this.w * (2 - this.k), this.h * this.k, { ax: .5, ay: 1, rot: this.rot }); }
}

// ================= 산타 썰매 =================
class Sled extends Thing {
  constructor(p) { super({ x: p.x - 300, y: 200, w: 330, h: 194, z: 40, carry: false, drag: false, pad: 26 }); this.p = p; this.tx = W.tex('chars/xm_sleigh.webp'); this.place = p; }
  get away() { return !fly; }
  hit(x, y) { return !!fly && Math.abs(x - this.x) < 175 && Math.abs(y - this.y) < 105; }
  down() { this.boing(-4); } tap(p) { hello(p.x, p.y); this.boing(8); }
  update(dt) { this.spring(dt); if (!fly) { this.x = this.p.x - 600; return; } const k = fly.t / fly.d; this.x = this.p.x + lerp(-260, this.p.w + 60, k); this.y = 188 + Math.sin(fly.t * 1.7) * 22 - Math.sin(k * Math.PI) * 24; this.rot = Math.cos(fly.t * 1.7) * .06; if (W.seen(this.x, 200) && chance(dt * 26)) FX.add({ k: chance(.5) ? K.spark : K.star, x: this.x - 150 + rnd(-20, 20), y: this.y + rnd(-20, 50), vx: -60, vy: rnd(10, 60), g: 60, s0: rnd(12, 26), s1: 3, life: rnd(.7, 1.5), c: pick([[1, .92, .5], [1, 1, .9], [1, .7, .8]]), add: W.night > .5, z: 0, vr: 2 }); }
  draw(R) { if (!fly || !this.tx.ready || W.here() !== this.p && this.x > this.p.x + this.p.w - 190) return; const k = this.k; if (W.night > .4) FX.icon(K.glow, this.x, this.y, 520, [1, .9, .6], .28 * W.night, 0, true); R.spr(this.tx, this.x, this.y, this.w * (2 - k), this.h * k, { ax: .5, ay: .5, rot: this.rot }); }
}
// 창밖으로 지나가는 작은 썰매(방마다 창 안에 그려요)
Sky.visit = (R, w, h) => { if (!fly || !sled || !sled.tx.ready) return; const k = (fly.t / fly.d - .10) / .80; if (k < 0 || k > 1) return; const W0 = w * .74, x = lerp(-W0 * .6, w + W0 * .6, k), y = h * (.36 + .05 * Math.sin(fly.t * 1.7)); if (W.night > .4) FX.icon(K.glow, x, y, W0 * 1.5, [1, .9, .6], .35 * W.night, 0, true); R.spr(sled.tx, x, y, W0, W0 * 423 / 720, { ax: .5, ay: .5, rot: Math.cos(fly.t * 1.7) * .06 }); for (let i = 0; i < 5; i++) { const q = i * .09 + .05; FX.icon(K.spark, x - W0 * (.5 + q * 1.6), y + Math.sin(fly.t * 5 + i * 2) * h * .03 + h * .05, w * (.10 - i * .014), [1, .95, .6], .9 - i * .15, fly.t * 2 + i, true); } };
// 산타를 톡하면: 호호호, 선물 하나 더(하루 두 개까지)
function hello(x, y) { if (!fly) return; S.play('jingle', { v: .5 }); FX.sparkle(x, y, 8, 60); if (!fly.hi) { fly.hi = 1; V.say('호호호! 메리 크리스마스! 산타 할아버지도 숨어 있었지롱!', { pri: 2, again: 45 }); if (bonus < 2) { bonus++; left++; save(); if (!W.ask) fly.give = Math.min(fly.give, fly.t + .8); } } }   // 부탁 놀이에서는 더 받은 선물이 다음 마당 부탁으로 나와요(한꺼번에 쏟아지지 않게)
W.on('window', (p, q) => { if (fly && fly.t / fly.d > .12 && fly.t / fly.d < .92) hello(q.x, q.y); });

// 지금 마을에 없는 친구(날마다 오는 친구가 달라요)의 모자는 later에 두었다가, 그 친구가 다시 오면 씌워 줘요. 벗겨서 바닥에 둔 모자(last: 쓰던 친구)도 다음에 켜면 쓰던 친구가 다시 쓰고 있어요
let later = {}; const keyOf = h => h.who.id + (h.k9 === 'nose' ? '/n' : '');
function dress() { for (const k in later) { const f = W.friends.find(f => !f.dead && f.id === k.split('/')[0]); if (!f || f.hide) continue; const n = later[k]; delete later[k]; if (Object.hasOwn(KIND, n) && !hats.some(h => h.who === f && keyOf(h) === k)) W.add(new Hat(n, f.s.cx, f.s.cy, f.lane)).wear(f, true); } }
let put = '';   // 마지막으로 적은 글(똑같으면 다시 안 적어요)
function save() { const o = { d: day, n: got, b: bonus, h: { ...later } }; for (const h of hats) if (h.who && !h.who.dead) o.h[keyOf(h)] = h.k9; for (const h of hats) if (!h.who && !h.dead && h.last && !Object.hasOwn(o.h, h.last)) o.h[h.last] = h.k9; const s = JSON.stringify(o); if (s !== put) try { localStorage.setItem(KEY, s); put = s; } catch { } }
function begin() { const o = read(), same = o.d === day; got = same ? Math.trunc(clamp(+o.n || 0, 0, 99)) : 0; bonus = same ? Math.trunc(clamp(+o.b || 0, 0, 2)) : 0; left = Math.max(0, howMany() + bonus - got); return obj(o.h); }
const obj = o => o && typeof o === 'object' ? o : {};
// 선물이 내려올 자리: 지금 보이는 화면 안에서 서로 떨어지게
function spotX() { let b = 0, bd = -1; for (let i = 0; i < 10; i++) { const x = W.cam.x + rnd(150, W.vw - 150); let d = 400; for (const g of gifts) if (!g.dead) d = Math.min(d, Math.abs(g.x - x)); for (const f of wins()) d = Math.min(d, Math.abs(f.s.cx - x) * 1.6); if (d > bd) { bd = d; b = x; } } return b; }

export const Xmas = {
  off: false, on: false, ck: 0, hk: 0, wear: false,
  update(dt) { if (this.off) return; try { this.go(dt); } catch (e) { this.off = true; fly = null; console.error('크리스마스 멈춤', e); } },
  go(dt) {
    if ((this.ck -= dt) <= 0) { this.ck = 4; this.on = howMany() > 0; this.wear = this.on || late(); if (!this.on || day !== dayKey()) for (const g of gifts) if (!g.dead && !g.held) W.remove(g); if (this.wear && day !== dayKey()) { const first = !day; day = dayKey(); const h = begin(); wait = Math.min(wait, 20); if (first) later = { ...h }; } else if (this.wear && hats.length) save(); if (this.on && !sled && W.P.yard) sled = W.add(new Sled(W.P.yard), W.P.yard); if (this.on && !this.warm) { this.warm = true; for (const n of ['xm_gift1', 'xm_gift2', 'xm_gift3', 'xm_gift4', 'parasol', 'xm_hat', 'xm_antler', 'xm_nose']) W.tex(n); } }
    if (this.wear && (this.hk -= dt) <= 0) { this.hk = .3; dress(); }
    for (const L of [gifts, hats]) for (let i = L.length - 1; i >= 0; i--) if (L[i].dead) L.splice(i, 1);
    if (!this.on) { fly = null; return; }
    // 방 안에 내리는 눈
    if (snowT > 0) { snowT -= dt; const v = W.view; if (chance(dt * 60) && v) FX.add({ k: K.snow, x: v.x + rnd(-40, v.w + 40), y: -20, vx: rnd(-30, 30), vy: rnd(120, 220), s0: rnd(14, 34), s1: rnd(12, 30), life: 5.5, a: .95, c: [1, 1, 1], wob: 26, vr: rnd(-1, 1), fin: .05, fout: .1, floor: rnd(700, 790), z: chance(.4) ? 0 : 1 }); if (chance(dt * 9)) { const f = pick(wins()); if (f && f.skin) f.skin.put('snow', rnd(.15, .85), rnd(.02, .22), rnd(.10, .17), .5); } }
    // 썰매가 지나가기: 처음은 유주가 놀기 시작하고 20초쯤 뒤, 그다음부터는 밤마다 가끔
    if (!fly && W.ask) return;   // 부탁 놀이에서는 마당 부탁 때만 와요(give)
    if (!fly) { if (W.touches > 0 && !W.focus) wait -= dt; if (wait < 0) { wait = 6; const n = left - gifts.length; if (n > 0 || W.night > .55 && !wins().some(f => f.mode === 'sleep')) { fly = { t: 0, d: 17, give: n > 0 ? 7 : 1e9, hi: 0 }; chime = .2; if (n > 0) V.say('메리 크리스마스! 어? 딸랑딸랑 방울 소리가 들려요!', { pri: 1, again: 400 }); } } }
    else {
      fly.t += dt; if ((chime -= dt) < 0) { chime = .92; const k = fly.t / fly.d; S.play('jingle', { v: .07 + .20 * Math.sin(clamp(k, 0, 1) * Math.PI), p: rnd(.98, 1.04), bus: 'band' }); }
      if (fly.t > fly.give && left - gifts.length > 0 && gifts.length < 5) { fly.give = fly.t + 1.5; const x = spotX(), p = W.placeAt(x), b = p.bandAt ? p.bandAt(x) : p.band; W.add(new Gift(x, lerp(b[0], b[1], rnd(.82, 1)), born++), p); if (!fly.said) { fly.said = 1; W.after(3.4, () => V.say('산타 할아버지가 선물을 주고 갔어요! 톡 눌러 열어 봐요!', { pri: 1, again: 600 })); } }
      if (fly.t > fly.d) { fly = null; wait = left - gifts.length > 0 ? 8 : rnd(80, 130); }
    }
  },
  // 마당 부탁: 썰매가 지나가면서 (x, lane) 자리에 선물 하나를 바로 내려 줘요
  get left() { return left; }, give(x, lane) { if (!this.on || left <= 0) return null; if (!fly) { fly = { t: 3.4, d: 12, give: 1e9, hi: 0, said: 1 }; chime = .1; } const g = new Gift(x, lane, born++); g.fast = 560; g.y = 40; return W.add(g, W.placeAt(x)); },
  save, get flying() { return !!fly; }, get gifts() { return gifts; }, get hats() { return hats; }, now(n) { left = n || left; wait = 0; W.touches = W.touches || 1; }, Hat, Gift, WHAT,
};

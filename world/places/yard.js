// 마당: 문지르면 걷히는 눈밭(겨울이 아니면 모래밭), 진흙 웅덩이, 손으로 끌 수 있는 해와 달, 주무르면 눈이 내리는 구름.
//  눈밭 놀이는 ../yard_snow.js, 기차역·트리·종·빨랫줄·트램펄린·소포는 ../yard_toys.js
import { W, Thing, Prop, clamp, lerp, rnd, pick, chance, smooth, ease } from '../core/world.js';
import { FX, K } from '../core/fx.js';
import { S } from '../core/sound.js';
import { V } from '../core/voice.js';
import { Sky } from '../core/sky.js';
import { Glass } from '../core/glass.js';
import { Cover } from '../core/cover.js';
import { col } from '../core/gl.js';
import { WIN, MUD, SE, Critter, candy, crumbs, powder, snowInit, snowUpdate, snowUnder, snowLayers, snowFront, snowLand, snowBlow, snowToot, snowBurst, mudRoll, snowPlay, snowHint, snowSave, snowLoad } from '../yard_snow.js';
import { toysInit, toysUpdate, toysBack, toysFront, toysGlow, toysOn, toysSave, toysLoad, toysLure, toysHint, toysBonk } from '../yard_toys.js';

const HH = 640, HW = HH * 592 / 1100, HB = 636, LX = 1600 - HW * .51, LY = HB - HH * .564;      // 집(오른쪽 끝이 벽선)과 등불 자리
const X0 = 120, X1 = 1180, HILL = 432, SET = [[.40, .42, .86], [.96, .56, .70], [1, .80, .52]], SE2 = [[.13, .15, .46], [.46, .29, .66], [.92, .46, .60]];                                                             // 해와 달이 다니는 길, 언덕선
// 웅덩이 그림(900×245)에서 앞쪽 둑이 시작되는 줄
const RIM = [0, 118, 50, 121, 100, 124, 125, 128, 150, 138, 175, 150, 200, 159, 250, 165, 300, 168, 350, 172, 400, 177, 450, 179, 500, 178, 525, 174, 550, 168, 575, 162, 600, 159, 650, 159, 700, 159, 725, 153, 750, 141, 775, 131, 800, 125, 850, 119, 900, 112];
const MOONC = [.80, .90, 1], WARM = [1, .86, .56], TREEC = [1, .93, .76], FLY = [.86, 1, .38];      // 달빛, 등불 빛, 트리 빛, 반딧불이
const CLEAR = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760];      // 하늘에서 나는 맑은 소리
const Q1 = {}, MW = { rot: -.13, c: 0 }, f0 = { t: 0 }, MC = [.52, .26, .13], MD = [.76, .36, .18];      // 몸에 묻는 진흙 색, 튀는 진흙 방울 색

// ================= 해와 달 =================
// 잡아끌면 시간이 따라 흘러요. 해를 언덕 너머로 끌어내리면 밤, 달을 끌어내리면 아침
// 윤기 나는 진흙 방울 그림
function bubTex() {
  const c = document.createElement('canvas'); c.width = 192; c.height = 144; const g = c.getContext('2d'); g.scale(1.5, 1.5); g.beginPath(); g.ellipse(64, 64, 58, 58, 0, Math.PI, 0); g.ellipse(64, 64, 58, 26, 0, 0, Math.PI); g.closePath(); g.save(); g.clip();
  let q = g.createRadialGradient(44, 30, 4, 62, 58, 74); q.addColorStop(0, '#f0aa7e'); q.addColorStop(.3, '#c5663a'); q.addColorStop(.72, '#96421d'); q.addColorStop(1, '#6d2b10'); g.fillStyle = q; g.fillRect(0, 0, 128, 96); q = g.createRadialGradient(64, 92, 2, 64, 92, 46); q.addColorStop(0, 'rgba(255,176,128,.55)'); q.addColorStop(1, 'rgba(255,176,128,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 96); g.restore();
  g.fillStyle = 'rgba(255,255,255,.93)'; g.beginPath(); g.ellipse(42, 32, 15, 8.5, -.62, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.ellipse(27, 50, 4.4, 5.6, .2, 0, 7); g.fill(); return W.R.fromSource(c);
}
// 은하수: 뿌연 빛 띠(더하기만 하는 그림이라 투명도는 0)와 잔별. 첫 밤이 올 때 한 번만 그려 둬요
const MKW = 1660 * 1086 / 1024, MKH = 560 * 452 / 384;   // 겹친 판의 점이 별 그림의 점과 딱 맞는 크기(어긋나면 잔별이 흐려져요)
function milky() {
  const w = 192, h = 72, px = new Uint8Array(w * h * 4), B = [], n = () => (Math.random() + Math.random() + Math.random()) / 1.5 - 1; for (let i = 0; i < 34; i++) { const r = rnd(7, 16); B.push([lerp(26, w - 26, (i + .5) / 34), h / 2 + n() * 11, r * r, ...pick([[7, 8, 14], [15, 6, 13], [5, 13, 14]])]); }
  for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k += 4) { let r = 0, g = 0, b = 0; for (const q of B) { const d = ((x - q[0]) ** 2 + (y - q[1]) ** 2) / q[2]; if (d > 5) continue; const a = Math.exp(-d); r += q[3] * a; g += q[4] * a; b += q[5] * a; } const e = Math.random() - .5; px[k] = clamp(r + e, 0, 255); px[k + 1] = clamp(g + e, 0, 255); px[k + 2] = clamp(b + e, 0, 255); }
  const c = document.createElement('canvas'); c.width = 1024; c.height = 384; const g = c.getContext('2d'); for (let i = 0; i < 560; i++) { g.fillStyle = `rgba(255,255,255,${rnd(.25, 1)})`; g.beginPath(); g.arc(rnd(8, 1016), 192 + n() * 165, rnd(.45, 1.35), 0, 7); g.fill(); } // 띠와 별을 한 장으로 겹쳐 둬요(밤마다 화면 절반을 두 번 칠하지 않게)
  const R = W.R, a = R.fromPixels(px, w, h), b = R.fromSource(c), T = R.target(1086, 452); R.into(T, MKW, MKH, [0, 0, 0, 0]); R.spr(a, MKW / 2, MKH / 2, 1760, 660); R.spr(b, MKW / 2, MKH / 2, 1660, 560); R.out(); R.free(a); R.free(b); return T;
}
const BGT = { ay: 0, uv: [0, 312 / 800, 1, 532 / 800] }, BGA = { ay: 0, uv: [0, 312 / 800, 1, 1] };
const pool = (x, y, w, q, c, a) => { if (a > .01) FX.icon(K.dot, x, y, w, c, a, 0, false, q); };      // 빛 웅덩이(q 납작한 정도)
class Orb extends Thing {
  constructor(p, moon) { super({ w: 136, h: 136, z: 310, slop: 6, carry: false }); this.p = p; this.moon = moon; this.tx = W.tex(moon ? 'sky_moon' : 'sky_sun'); this.held = false; this.low = 0; this.hap = 0; this.vis = 0; this.set(); }
  get t() { const h = W.hour; return this.moon ? ((h < 12 ? h + 24 : h) - 18) / 12 : (h - 6) / 12; }
  get tx0() { return this.p.X(lerp(X0, X1, clamp(this.t, -.04, 1.04))); }
  get ty0() { const t = this.t, o = Math.max(0, -t, t - 1); return HILL + 92 - Math.sin(clamp(t, 0, 1) * Math.PI) * 392 + o * 900; }
  set() { this.x = this.tx0; this.cy1 = this.ty0; this.y = this.cy1 + 68; this.sx = this.sy = 0; }
  hit(x, y) { return this.vis > .35 && y < HILL + 30 && Math.hypot(x - this.x, y - this.cy1) < 86 ? 0 : false; }
  dragStart(q) { this.held = true; W.hourTo = undefined; this.gx = this.x - q.x; this.gy = this.cy1 - q.y; this.kv += 7; S.play('pick', { x: this.x }); S.play(this.moon ? 'sparkle' : 'giggle', { x: this.x, v: .4, p: 1.1 }); }
  dragging(q, dt) {
    W.rubbed(); this.gx *= 1 - Math.min(1, dt * 5); this.gy *= 1 - Math.min(1, dt * 5); const p = this.p, k = 1 - Math.exp(-18 * dt), ox = this.x, oy = this.cy1; this.x += (clamp(q.x + this.gx, p.x + 40, p.x + p.w - 60) - this.x) * k; this.cy1 += (clamp(q.y + this.gy, 70, 560) - this.cy1) * k; this.y = this.cy1 + 68; const u = clamp((this.x - p.X(X0)) / (X1 - X0), 0, 1), L = this.low = smooth(230, HILL + 10, this.cy1), l = Math.hypot(this.x - ox, this.cy1 - oy);
    const h = this.moon ? lerp(clamp(18 + u * 12, 20.4, 27.6), 29.6, L) : lerp(clamp(6 + u * 12, 7.4, 16.4), 18.7, L); W.hour = (W.hour + (((h - W.hour) % 24 + 36) % 24 - 12) * Math.min(1, dt * 9) + 24) % 24; W.sky.t = 0; const i = Math.round((this.x - p.x) / 96 + (560 - this.cy1) / 52); if (i !== this.ni) { this.ni = i; S.tone(CLEAR[(i % 10 + 10) % 10], { v: .055, len: .9, rev: .5 }); }
    if (l > 2 && chance(l * .04)) FX.add({ k: K.spark, x: this.x + rnd(-50, 50), y: this.cy1 + rnd(-50, 50), vy: 30, s0: 10, s1: 26, life: .6, c: this.moon ? [.85, .92, 1] : [1, .92, .5], a: .9, add: true, fin: .3, fout: .6, z: 2 }); if (!this.moon && L > .5 && !this.said) { this.said = true; V.say('하늘이 빨개졌네!', { pri: 0, again: 40 }); }
  }
  dragEnd() { this.held = this.said = false; if (this.low > .62) { if (this.moon) this.p.def.dawn(this.p); else this.p.def.dusk(this.p); } else S.play('sparkle', { x: this.x, v: .25 }); this.low = 0; }
  tap(q) { if (W.night > .45 && this.hit(q.x, q.y) === false) { W.tapEmpty(q); return; } this.kv -= 8; this.hap = 1.6; this.n = (this.n || 0) + 1; FX.ring(this.x, this.cy1, 210, this.moon ? [.85, .92, 1] : [1, .9, .45], .5, .7); FX.sparkle(this.x, this.cy1, 8, 96); if (this.moon) { S.play('sparkle', { x: this.x }); V.say('달님, 안녕!', { pri: 0, again: 40 }); if (this.n % 3 === 0) this.p.def.shoot(this.p); } else { S.play('giggle', { x: this.x, v: .5 }); for (const f of W.friends) if (!f.busy && W.seen(f.x, 0) && chance(.5)) W.after(rnd(.1, .7), () => { f.lookAt = this; f.shut = .6; f.hop(0, .9); W.after(1.6, () => { if (f.lookAt === this) f.lookAt = null; }, f); }, f); } }
  update(dt) { this.spring(dt); this.hap -= dt; const n = W.night; this.vis = this.moon ? smooth(.1, .7, n) : 1 - smooth(.5, .95, n); if (this.held) return; const k = 1 - Math.exp(-4.5 * dt); this.x += (this.tx0 - this.x) * k; this.cy1 += (this.ty0 - this.cy1) * k; this.y = this.cy1 + 68; }
  paint(R) {
    const t = this.tx, a = this.vis * (1 - Sky.cover * .5); if (!t.ready || a < .02 || this.cy1 > HILL + 150) return; const x = this.x, y = this.cy1, s = 138 * (1 + Math.sin(W.t * 1.3) * .012), w = s * (2 - this.k), h = s * t.h / t.w * this.k, du = clamp(W.dusk, 0, 1); if (this.moon) { FX.icon(K.glow, x, y, 330, [.80, .90, 1], .55 * a, 0, true); W.light(x, y, 190, [.62, .60, .42], a); } else { const b = 1 + .05 * Math.sin(W.t * 1.1) + (this.hap > 0 ? this.hap * .14 : 0); FX.icon(K.dot, x, y, 460 * b, [1, lerp(.96, .74, du), lerp(.74, .46, du)], .62 * a); FX.icon(K.glow, x, y, 300 * b, [1, lerp(.86, .55, du), lerp(.45, .25, du)], .40 * a, 0, true); }
    R.spr(t, x, y, w, h, { rot: Math.sin(W.t * .9) * .05 + (this.held ? Math.sin(W.t * 9) * .05 : 0), c: col(1, 1 - du * .10 * !this.moon, 1 - du * .22 * !this.moon, a) });
  }
}

// ================= 구름 =================
// 톡하면 눈이 폴폴, 주무르고 끌고 다니면 그 아래로 펑펑. 오래 주무르면 온 마당에 눈
class Cloud extends Thing {
  constructor(p, o) { super({ z: 320, slop: 5, carry: false, ...o }); this.p = p; this.tx = W.tex(this.art); this.h = this.w * this.ar; this.sn = 0; this.tot = 0; this.v = this.v || 9; this.hy = this.y; this.ph = rnd(6); this.et = 0; this.held = false; this.sv = this.s = 0; }
  get up() { const q = this.p.T && this.p.T.cloud; return q && this.art === 'cloud_face' ? clamp((q.y + 250) / 190, 0, 1) : 0; }
  hit(x, y) { return this.up < .5 && Math.hypot((x - this.x) / (this.w * .5 + 8), (y - this.y + this.h * .5) / (this.h * .5 + 10)) < 1 ? 0 : false; }
  dragStart(q) { this.held = true; this.gx = this.x - q.x; this.gy = this.y - q.y; this.kv -= 6; S.play('cloth', { x: this.x, v: .7, p: .85 }); this.sn = Math.max(this.sn, .35); }
  dragging(q, dt) { W.rubbed(); const k = 1 - Math.exp(-9 * dt), l = Math.hypot(q.dx, q.dy), p = this.p; this.x += (clamp(q.x + this.gx, p.x + 40, p.x + p.w - 130) - this.x) * k; this.y += (clamp(q.y + this.gy, this.h + 8, 372) - this.y) * k; this.sv += q.dx * .9; if (l > .4) { this.sn = Math.min(1.6, this.sn + l * .0030); this.tot += l; S.keep('cloud', 'clothL', clamp(l / 22, .1, .7), 1.1, this.x); if (chance(l * .02)) this.kv += rnd(-3, 3); } else this.sn = Math.min(1.6, this.sn + dt * .35); if (this.tot > 1500) this.big(); }
  dragEnd() { this.held = false; this.hy = clamp(this.y, this.h + 20, 270); }
  tap(q) { if (W.night > .45 && this.hit(q.x, q.y) === false) { W.tapEmpty(q); return; } this.kv -= 8; this.sn = Math.min(1.6, Math.max(.75, this.sn + .3)); this.tot += 260; S.play('poof', { x: this.x, v: .5, p: 1.25 }); FX.poof(q.x, q.y, .5, [1, 1, 1], { z: 0 }); if (this.tot > 1500) this.big(); }
  // 가렸던 해(달)가 까꿍. 아이가 구름을 치워 줬으면 더 크게 웃어요
  peek(o) { if (!this.p.vis || o.vis < .35 || !W.seen(o.x, 0)) return; const by = W.t - (this.hT || -9) < 1.2; o.kv -= by ? 9 : 5; o.hap = by ? 1.6 : .7; if (!by) return; FX.ring(o.x, o.cy1, 210, o.moon ? [.85, .92, 1] : [1, .9, .45], .5, .7); FX.sparkle(o.x, o.cy1, 8, 96); S.play(o.moon ? 'sparkle' : 'giggle', { x: o.x, v: .5 }); V.say('까꿍!', { pri: 0, again: 20 }); }
  // 온 마당에 펑펑
  big() { this.tot = 0; this.kv -= 10; const x = this.x; if (WIN) { Sky.snowfall(true, 26); V.say(['눈이 온다!', '하얀 눈이다!', '어? 눈이 와요! 하얀 눈이 펑펑!'], { pri: 0, again: 25 }); } else { Sky.rain(true, 13); S.play('thunder', { x, v: .26, d: .25, bus: 'amb' }); V.say(['비가 온다!'], { pri: 0, again: 25 }); } S.play('magic', { x, v: .5 }); FX.ring(x, this.y - this.h / 2, 340, [1, 1, 1], .6, .6); for (const c of this.p.clouds) c.sn = 1.2; W.emit('bigsnow', this.p); }
  update(dt) {
    this.spring(dt); this.tot = Math.max(0, this.tot - dt * 40); const p = this.p; this.sv += (-this.s * 90) * dt; this.sv *= Math.exp(-3.5 * dt); this.s += this.sv * dt; const o = W.night > .5 ? p.moon : p.sun, cov = o.held ? 0 : clamp(1.35 - Math.hypot((o.x - this.x) / (this.w * .5 + 40), (o.cy1 - this.y + this.h * .5) / (this.h * .5 + 40)), 0, 1);
    if (this.held) this.hT = W.t; if (cov > .5) this.hid = true; else if (cov < .22 && this.hid) { this.hid = false; this.peek(o); }
    if (!this.held) { this.x += (this.v * (1 + cov * 6) + Sky.wind * .30) * dt; this.y += (this.hy - this.y) * Math.min(1, dt * 1.5); if (this.x > p.x + p.w + this.w * .5) { this.x = p.x - this.w * .6; this.hy = rnd(this.h + 30, 250); } else if (this.x < p.x - this.w * .7) this.x = p.x + p.w + this.w * .4; }
    if (this.sn < .02) return; this.sn = Math.max(0, this.sn - dt * (this.held ? .10 : .30)); if (!p.vis) return; const k = Math.min(1, this.sn), hw = this.w * .42, C = p.snow;
    if ((this.et -= dt * (8 + 30 * k)) < 0) { this.et = 1; const x = this.x + rnd(-hw, hw), y = this.y - this.h * .22, g = rnd(570, 792); if (WIN) { const s = rnd(11, 23), v = rnd(200, 300); FX.add({ k: chance(.22) ? K.snow : K.ball, x, y, vx: rnd(-14, 14), vy: v, s0: s * .6, s1: s, life: (g - y) / v, a: .96, wob: 12, wind: .25, rot: rnd(6), vr: rnd(-1, 1), fin: .06, fout: .05 }); } else FX.add({ k: K.drop, x, y, vy: 620, s0: 15, s1: 17, life: (g - y) / 620, c: [.62, .84, 1], a: .9, aim: true, fout: .04, end: q => FX.add({ k: K.ring, x: q.x, y: q.y, s0: 6, s1: 30, life: .3, c: [.8, .93, 1], a: .7, asp: .35, z: 0 }) }); }
    if ((this.ft = (this.ft || 0) - dt) < 0) { this.ft = .12; if (WIN) C.fall(.020 * k, this.x - hw - 40, this.x + hw + 40, 1.55); for (const f of W.friends) if (Math.abs(f.s.cx - this.x) < hw && !f.ins && !f.hide && !f.glass) { if (WIN) { f.skin.put('snow', rnd(.15, .85), rnd(.02, .22), .12, .34 * k); if (chance(.05)) SE.brr && f.say(SE.brr, { again: 14 }); } else f.showered(rnd(.2, .8), .08, .5); } }
  }
  paint(R) { const t = this.tx; if (!t.ready) return; const w = this.w * (2 - this.k), h = this.h * this.k, b = Math.sin(W.t * .9 + this.ph) * 4, sh = clamp(this.s * .010, -.16, .16); R.spr(t, this.x, this.y + b - this.h / 2, w, h, { rot: sh, c: col(1, 1 - .11 * this.p.dk, 1 - .05 * this.p.dk, .97 * (1 - this.up)) }); }
}

export default {
  id: 'yard', name: '마당', w: 1600, band: [700, 776], music: 'yard', get stops() { return [640, this.w - W.vw / 2]; }, out: true, warm: false, avoid: [[380, 500, 1], [1080, 1560, 1]],
  init(p) {
    p.bgT = W.tex(SE.bg); p.gT = WIN ? W.tex('ground_w') : null; p.houseT = W.tex('house'); p.capT = W.tex('sn_cap'); p.layers = []; p.fixL = []; p.skM = [0, 0, 0]; p.dk = 0; p.skyT = 0; p.shootT = 8; p.lampK = 0; p.lit = this.lit; p.roof = 1; p.roofT = 0; if (WIN !== Sky.winter) { Sky.winter = WIN; Sky.white = WIN ? 1 : 0; }
    p.sun = W.add(new Orb(p, false)); p.moon = W.add(new Orb(p, true)); p.clouds = [W.add(new Cloud(p, { art: 'cloud_face', x: p.X(760), y: 236, w: 236, ar: 344 / 467, v: 7 })), W.add(new Cloud(p, { art: 'cloud_wide', x: p.X(150), y: 190, w: 190, ar: 330 / 476, v: 10 })), W.add(new Cloud(p, { art: 'cloud_small', x: p.X(1230), y: 170, w: 142, ar: 256 / 355, v: 13 }))];
    snowInit(p); this.mudInit(p); this.house(p); toysInit(p); p.bonk = toysBonk; for (const k in toysOn) { const a = this.on[k], b = toysOn[k]; if (a && a.toy) continue; const f = a ? (...r) => { a(...r); b(...r); } : (...r) => b(...r); f.toy = true; this.on[k] = f; }
  },

  // ================= 집 앞면 =================
  // 지붕을 톡하면 쌓인 눈이 와르르, 등불을 톡하면 켜지고, 벽은 똑똑
  house(p) {
    const h = p.hs = W.add(new Prop({ x: 1600 + p.x - HW / 2, y: HB, w: HW, h: HH, z: 520, jig: 0 })); h.draw = () => { }; h.hit = (x, y) => { const u = (x - p.x - 1600 + HW) / HW, v = (y - HB + HH) / HH; return u > .02 && u < 1 && v > 0 && v < 1 && (v < .32 || u > .34) ? 0 : false; };
    h.tap = q => { const u = (q.x - p.x - 1600 + HW) / HW, v = (q.y - HB + HH) / HH; if (Math.hypot(q.x - p.X(LX), q.y - LY) < 62) { p.lampOn = !p.lampOn; p.lampBy = W.t; S.play('click', { x: q.x }); p.lampV = 5; FX.sparkle(p.X(LX), LY, 5, 40); } else if (v < .32) this.roofFall(p, q); else { S.play(u > .5 && v > .55 && v < .75 ? 'rustle' : 'tok', { x: q.x, v: .6 }); FX.ring(q.x, q.y, 70, [1, 1, 1], .3, .5); if (v > .55 && v < .75) FX.burst(K.petal, q.x, q.y, 6, { sp: 190, s: 17, s1: 12, g: 260, dr: 1.6, life: 1.3, cs: [[1, .62, .75], [1, .85, .4]] }); } };
  },
  roofFall(p, q) {
    if (!WIN || p.roof < .25) { S.play('tok', { x: q.x, v: .6 }); FX.ring(q.x, q.y, 70, [1, 1, 1], .3, .5); return; } p.roof = 0; p.roofT = W.t; S.play('slide', { x: q.x, v: .32, p: .8 }); const X = p.X;
    for (let i = 0; i < 5; i++) W.after(.12 + i * .09, () => { const x = X(1262 + i * 62 + rnd(-14, 14)), y0 = 150 - i * 4, r = rnd(34, 54), y1 = rnd(640, 700); FX.add({ k: K.ball, x, y: y0, vx: -26, vy: 130, g: 1700, s0: r * 1.6, s1: r * 1.9, life: .62, c: SE.puff, fout: .02, vr: 3, rot: rnd(6), end: a => { if (WIN) p.snow.put(a.x, clamp(y1, 590, 780), r * 1.5, .5);
      powder(a.x, a.y, r / 34); crumbs(a.x, a.y, 7, 300); S.play(SE.hit, { x: a.x, v: .8, p: rnd(.8, 1.1) }); W.shake(3); for (const f of W.friends) if (!f.hide && !f.glass && Math.abs(f.s.cx - a.x) < f.w * .5 + r * .5) { f.s.squash(360); f.shut = .5; for (let k = 0; k < 4; k++) f.skin.put('snow', rnd(.2, .8), rnd(0, .22), .16, .9); f.say(SE.brr, { again: 3 }); } } }); });
  },

  // ================= 진흙 웅덩이 =================
  mudInit(p) {
    const X = p.X, cx = X(MUD.x); p.mudT = W.tex('mudpool'); p.mudK = 0; p.bubs = Array.from({ length: 10 }, () => ({ x: 0, y: 0, r: 0, t: 0, v: 0 })); p.big = { x: 0, y: 0, r: 0, to: 0 }; p.rimS = p.rimV = 0; p.bubTx = p.bubTx || bubTex(); p.bubT = 2; p.handT = -9; p.glT = 0; const self = this;
    const mw = MUD.w * 1.06, mh = MUD.h * 1.12, M = p.mudC = new Cover({ x: cx - 224, y: MUD.y - 62, w: 448, h: 124, cell: 4, c: [1, 1, 1], s: [.50, .40, .36], thick: 10, base: .5, cut: .13, relief: 1.3, shine: .22, gloss: .55, deep: .62, shade: .55, grain: .10, nz: 1 / 170, wave: 0, pile: .9, rag: 5, tx: W.tex('mudpool'), at0: [cx - mw / 2, MUD.y + 2 - mh / 2, mw, mh], mask: (x, y) => smooth(1, .72, Math.hypot((x - cx) / 217, (y - MUD.y + 6) / 48)) }); M.fill();
    p.mudS = W.slot({
      key: 'mud', x: cx - 200, y: MUD.y - 236, w: 400, h: 280, pad: 4, z: 735, many: true, list: [], accept: t => t.isFriend && (p.mudS.list.includes(t) || p.mudS.list.length < 2),
      put(f) { const L = this.list; if (!L.includes(f)) L.push(f); const o = L.find(q => q !== f), d = o ? (o.mudX < 0 ? 1 : -1) : f.s.cx < cx ? -1 : 1; f.mudX = d; f.sitAt(cx + d * (o ? 104 : 46), 768, { floor: 768, big: 1.06, k: .10 }); const v = Math.max(520, f.s.vcy); f.s.setV(f.s.vcx * .3, v); f.mudIn = W.t; f.mudW = 1.5; f.mudN = 0; f.mudSt = f.id === 'pig' ? rnd(24, 32) : rnd(15, 22); W.after(.10, () => f.slot === p.mudS && self.plop(p, f, clamp(v / 1100, .5, 1.5)), f); W.after(.5, () => f.slot === p.mudS && f.say(['히히!', '음~ 좋아!'], { again: 6 }), f); },
      out(f) { const i = this.list.indexOf(f); if (i >= 0) this.list.splice(i, 1); f.s.want = 0; f.mudF = 1; S.play('foampop', { x: f.x, v: .1 + .4 * f.loud, p: .62 }); S.play('mud', { x: f.x, v: .05 + .15 * f.loud, p: 1.3 }); FX.burst(K.ball, f.s.cx, 744, 9, { sp: 320, wd: 2, s: 17, s1: 8, g: 1300, life: .6, c: MD }); f.s.squash(-260); p.mudC.press(f.s.cx, 752, f.w * .4, 16, .8); },
      rub(f, u, v, l, q, tool) { if (tool) return false; f.skin.put('paint', u, v, .085, Math.min(.6, l * .035), MC); q.dirt = .5; q.dc = MC; q.dirtOf = null; p.handT = W.t + 6; S.keep('mudrub', 'stir', clamp(l / 18, .12, .7), clamp(.8 + l / 60, .8, 1.3), q.x); if (chance(l * .012)) FX.burst(K.ball, q.x, q.y, 1, { sp: 220, s: 14, s1: 6, g: 1200, life: .5, c: MD }); return f.rubA < 380; },
      tap(f) { if (chance(.4)) { self.roll(p, f); return true; } S.play('mud', { x: f.x, v: .28, p: 1.25 }); return false; },
    });
    p.fixL.push({ z: 598, draw: R => this.sill(p, R) }, { z: 737, draw: R => { if (p.mudS.list.length) this.mudFront(p, R, 752); } });
    // 손으로 휘젓기
    W.surfs.push(p.mudSf = {
      hit: (x, y) => Math.hypot((x - cx) / (MUD.w * .5), (y - MUD.y) / (MUD.h * .5)) < .98,
      down(q) { q.mt = 0; M.press(q.x, q.y + 6, 36, 17, .75); p.rimV -= 40; S.play('mud', { x: q.x, v: .5 }); FX.burst(K.ball, q.x, q.y, 4, { sp: 190, wd: 2, s: 14, s1: 6, g: 1200, life: .5, c: MD }); p.handT = W.t + 7; },
      tap(q) { S.play('splat', { x: q.x, v: .45, p: 1.2 }); FX.add({ k: K.ring, x: q.x, y: q.y, s0: 20, s1: 120, life: .4, c: MD, a: .8, asp: .34 }); self.spat(p, q.x, q.y, 6, 330); },
      move(q) {
        W.rubbed(); const l = Math.hypot(q.dx, q.dy); if (l < .4) return; q.mt = 0; const n = Math.ceil(l / 14); for (let i = 1; i <= n; i++) M.rub(q.x - q.dx * (1 - i / n), q.y + 6 - q.dy * (1 - i / n), 36, .34, q.dx, q.dy, .5); p.handT = W.t + 7; S.keep('mudst', 'stir', clamp(l / 18, .15, .9), clamp(.72 + l / 55, .72, 1.35), q.x); p.stir = (p.stir || 0) + l; if (p.stir > 150) { p.stir = 0; S.play('mud', { x: q.x, v: clamp(l / 40, .15, .4), p: 1.15 }); }
        if (chance(clamp(l * .03, 0, .9))) FX.burst(K.ball, q.x + q.dx, q.y - 6, 1 + (l > 18), { sp: 120 + l * 12, an: Math.atan2(-Math.abs(q.dx) * .6 - 5, q.dx), wd: 1, s: 16, s1: 7, g: 1300, life: .6, c: MD }); if (l > 30 && chance(.10)) self.glass(p, q.x, 1); for (const f of p.mudS.list) if (Math.abs(f.s.cx - q.x) < f.w * .7 && chance(l * .012)) { f.skin.put('paint', clamp((q.x - f.s.cx) / f.w + .5, .05, .95), rnd(.45, .95), rnd(.06, .12), .8, MC); if (chance(.1)) f.laugh(); }
      },
    });
  },
  // 문지방: 눈밭과 욕실 마루가 만나는 곳
  sill(p, R) { const x = p.X(1600); R.gradX(x + 12, HB + 2, 30, 170, col(.2, .16, .14, .20), col(.2, .16, .14, 0)); R.gradX(x - 17, HB + 2, 14, 170, col(.72, .50, .32), col(.95, .76, .54)); R.rect(x - 3, HB + 2, 8, 170, col(.95, .76, .54)); R.gradX(x + 5, HB + 2, 11, 170, col(.95, .76, .54), col(.70, .48, .30)); R.grad(x - 17, HB + 2, 33, 14, col(.3, .2, .12, .35), col(.3, .2, .12, 0)); },
  spat(p, x, y, n, sp) { FX.burst(K.ball, x, y, n, { sp, wd: 2.2, s: 19, s1: 8, g: 1300, life: .7, c: MD, rx: 40 }); },
  // 진흙이 화면 유리에 튀기(5초에 한 번쯤, 거의 아이가 빠뜨렸을 때만)
  glass(p, x, k) { if (p.glT > W.t || !W.seen(x, 0)) return; p.glT = W.t + 5; const n = k > 1.1 ? 2 : 1; for (let i = 0; i < n; i++) W.after(.16 + i * .12, () => Glass.splat(clamp(x - W.cam.x + rnd(-260, 260), 130, W.vw - 130), rnd(170, 470), { r: rnd(48, 72) * Math.min(1.4, .7 + k * .4), c: MC, k: 'mud', drip: 2 })); },
  // 철퍽!
  plop(p, f, k) {
    const x = f.s.cx, wt = Math.sqrt(f.c.wt), M = p.mudC; S.play('splat', { x, v: .1 + .7 * f.loud, p: 1.1 / Math.sqrt(wt) }); S.play('mud', { x, v: .06 + .5 * f.loud, d: .06 }); this.spat(p, x, 744, 12 + k * 9 | 0, 420 + 260 * k); FX.add({ k: K.ring, x, y: 750, s0: 40, s1: 330 * k, life: .5, c: MC, a: .8, asp: .28 }); M.press(x, 754, f.w * .52, 22, .9); p.rimV += 110 + 60 * k; for (const d of [-1, 1]) M.put(x + d * f.w * .62, 752, 46, .3, .5); f.s.squash(330 * k); f.shut = .5; f.joy = 1; W.shake(3 + 4 * k * Math.min(1.4, wt)); if (f.loud > .5 || chance(.15)) this.glass(p, x, k);
    for (let i = 0; i < 9; i++) f.skin.put('paint', rnd(.05, .95), rnd(.62, 1), rnd(.07, .13), .9, MC); for (let i = 0; i < 4; i++) f.skin.put('paint', rnd(.1, .9), rnd(.15, .6), rnd(.03, .06), .9, MC); for (const o of W.friends) if (o !== f && !o.hide && !o.glass && !o.ins && Math.abs(o.s.cx - x) < 300) W.after(.16, () => { for (let i = 0; i < 5; i++) o.skin.put('paint', o.s.cx > x ? rnd(0, .45) : rnd(.55, 1), rnd(.25, .9), rnd(.03, .07), .9, MC); o.shut = .4; o.s.wobble(260); if (chance(.6)) o.laugh(true); }, o);
    if (WIN) for (let i = 0; i < 7; i++) { const a = rnd(6.28), r = rnd(1.1, 1.55); p.snow.stain(p.X(MUD.x) + Math.cos(a) * MUD.w * .5 * r, MUD.y + Math.sin(a) * MUD.h * .5 * r, rnd(8, 18), rnd(5, 9), .9); } if (W.seen(f.x, 0)) V.say(['철퍽! 진흙이다!', '질퍽질퍽!'], { pri: 0, again: 30 }); W.emit('mudin', f);
  },
  // 뒹굴: 이쪽저쪽으로 구르며 점점 진흙투성이
  roll(p, f) { const d = chance(.5) ? 1 : -1, s = f.s, inn = () => f.slot === p.mudS; f.mudW = rnd(2, 3.4); f.mudN++; s.want = d * 1.05; s.wobble(d * 200); S.play('mud', { x: f.x, v: .05 + .45 * f.loud }); f.shut = .7; const daub = (a, b) => { for (let i = 0; i < 7; i++) f.skin.put('paint', rnd(a, b), rnd(.12, .95), rnd(.09, .16), .8, MC); this.spat(p, s.cx + d * f.w * .4, 746, 5, 300); p.mudC.press(s.cx + d * f.w * .3, 754, 60, 18, .6); };
    W.after(.28, () => inn() && daub(d > 0 ? .5 : 0, d > 0 ? 1 : .5), f); W.after(.75, () => { if (!inn()) return; s.want = -d * .9; S.play('mud', { x: f.x, v: .05 + .4 * f.loud, p: 1.1 }); daub(d > 0 ? 0 : .5, d > 0 ? .5 : 1); }, f); W.after(1.3, () => { if (!inn()) return; s.want = 0; if (chance(.5)) f.laugh(true); if (f.mudN === 3 && W.seen(f.x, 0)) V.say('진흙투성이네!', { pri: 0, again: 40 }); }, f); },
  // 진흙 좋아하는 친구가 스스로 달려와 풍덩
  run(p, f) {
    const cx = p.X(MUD.x), side = f.x > cx ? 1 : -1; f.lookAt = null; f.act = { t: 0, f: (f, dt, a) => { a.t = 0; a.q = (a.q || 0) + dt; if (a.q > 12 || p.mudS.list.length > 1) return true; const to = cx + side * 236, d = to - f.x; f.lane += clamp(748 - f.lane, -160 * dt, 160 * dt); if (Math.abs(d) < 46 || (d > 0) === (side > 0)) { f.act = null; this.dive(p, f, -side); return true; } if (!f.air && f.hopT <= 0 && (a.w = (a.w || 0) - dt) <= 0) { f.hop(Math.sign(d) * Math.min(Math.abs(d), 165), .5); a.w = .12; f.s.wobble(Math.sign(d) * -120); if (chance(.3)) f.gape(.3, 1.4); } return false; } };
  },
  dive(p, f, d) { f.launch(d * 330, -760, d * 1.2); S.play('whee', { x: f.x, v: .1 + .22 * f.loud, p: f.low }); f.gape(.7, 1.6); const g = () => { if (f.mode !== 'free' || f.slot) return; if (f.s.vcy > 120 && f.s.cy > 560 || !f.air) { if (p.mudS.list.length < 2 && Math.abs(f.s.cx - p.X(MUD.x)) < 250) f.put(p.mudS); return; } W.after(.03, g, f); }; W.after(.22, g, f); },
  mudUpdate(p, dt) {
    const M = p.mudC, X = p.X, cx = X(MUD.x); this.bubTick(p, dt); p.rimV += (-p.rimS * 260 - p.rimV * 5) * dt; p.rimS += p.rimV * dt; if ((p.mudR = (p.mudR || 0) - dt) < 0) { p.mudR = .1; M.fall(.012); M.relax(.05); } if ((p.bubT -= dt) < 0) { p.bubT = rnd(1.6, 4); const a = rnd(6.28), r = Math.sqrt(rnd(.05, .6)); this.bubble(p, cx + Math.cos(a) * r * MUD.w * .44, MUD.y + Math.sin(a) * r * MUD.h * .40, rnd(16, 30), .12); }
    // 꾹 누르고 있으면 보글보글 부풀다가 개구리가 뿅
    for (const q of W.ptr.values()) if (q.mode === 'surf' && q.sf === p.mudSf && q.still > .2) { q.mt = (q.mt || 0) + dt; const k = clamp(q.mt / 1.05, 0, 1); S.keep('boil', 'boil', .3 + .6 * k, .8 + k * .6, q.x); if (q.mt > 0 && !(p.big.to && p.big.q !== q)) { const B = p.big; B.q = q; B.x = q.x; B.y = q.y + 14; B.to = 22 + 44 * k; } M.press(q.x, q.y + 6, 34 + 26 * k, 16 + 10 * k, .06); if (chance(dt * (6 + 22 * k))) this.bubble(p, q.x + rnd(-60, 60) * (.5 + k), q.y + rnd(-18, 18), rnd(16, 26 + 22 * k), .2 + .2 * k); if (q.mt > 1.05) { q.mt = -1.2; this.frog(p, q.x, q.y); } }
    for (const f of p.mudS.list.slice()) { if (f.mode !== 'slot') continue; f.mudW -= dt; if (f.mudW < 0 && !f.s.byHand) this.roll(p, f); if (W.t - f.mudIn > f.mudSt && !f.ptr && !(Math.abs(f.s.want) > .1)) { const d = f.s.cx > cx ? 1 : -1; f.launch(d * 520, -780, d); f.calm = W.t + 14; f.laugh(true); W.after(1.1, () => f.mode === 'free' && !f.air && f.hop(0, 1), f); } }
  },
  // 봉긋 부풀다가 톡 터지는 진흙 방울(열 개를 돌려써요). big은 손가락 밑에서 부푸는 큰 방울
  bubble(p, x, y, r, v) { for (const b of p.bubs) if (!b.r) { b.x = x; b.y = y; b.r = r; b.v = v; b.t = 0; return; } },
  bubTick(p, dt) {
    const M = p.mudC, B = p.big; if (!B.to && B.r > 15) { const k = clamp(B.r / 66, .2, 1); S.play('foampop', { x: B.x, v: .4 + .4 * k, p: 1.1 - .45 * k }); FX.add({ k: K.ring, x: B.x, y: B.y, s0: B.r, s1: B.r * 4.4, life: .4, c: MD, a: .8, asp: .34, z: 0 }); this.spat(p, B.x, B.y - B.r * .5, 5 + 9 * k | 0, 240 + 200 * k); M.press(B.x, B.y - 6, B.r * 1.1, B.r * .5, .8); p.rimV += 60 * k; B.r = 0; } B.r += ((B.to || 0) - B.r) * Math.min(1, dt * (B.to ? 9 : 16)); B.to = 0; for (const b of p.bubs) if (b.r && (b.t += dt) > .62) { const { x, y, r, v } = b; b.r = 0; if (W.seen(x, 40)) S.play('foampop', { x, v, p: rnd(.6, .8) }); FX.add({ k: K.ring, x, y, s0: r * 1.2, s1: r * 3.6, life: .35, c: MD, a: .7, asp: .34, z: 0 }); this.spat(p, x, y - 6, 2, 170); M.press(x, y + 5, r * .9, r * .45, .5); }
  },
  drawBub(p, R) { for (const b of p.bubs) if (b.r) { const k = Math.min(1, b.t / .5), w = b.r * 2.3 * (k * (2 - k)) * (1 + .05 * Math.sin(b.t * 30)); R.spr(p.bubTx, b.x, b.y + w * .14, w, w * .75, { ay: 1 }); } const B = p.big; if (B.r > 3) { const w = B.r * 2.3, q = Math.sin(W.t * 19) * .04 * Math.min(1, B.r / 50); R.spr(p.bubTx, B.x, B.y + w * .16, w * (1 + q), w * .75 * (1 - q), { ay: 1 }); } },
  // 진흙 속에서 튀어나온 개구리: 폴짝폴짝 놀다가 도로 퐁당
  frog(p, x, y) {
    if (p.mfrog && !p.mfrog.dead) { this.spat(p, x, y, 10, 420); S.play('splat', { x, v: .7 }); return; } const c = p.mfrog = W.add(new Critter({ n: 'frog', x, y: y + 6, lane: clamp(y + 10, 706, 780) })), self = this; c.hx = p.X(MUD.x); c.hl = MUD.y + 6; c.wake(980); c.vx = rnd(-120, 120); c.t = 5; S.play('boing', { x, v: .6, p: 1.15 }); S.play('splat', { x, v: .5 }); this.spat(p, x, y, 14, 520); p.rimV += 90; this.glass(p, x, 1); V.say(['개구리다!', '깜짝이야!', '폴짝! 나왔다!'], { pri: 0, again: 15 }); for (const f of W.friends) if (!f.hide && Math.abs(f.s.cx - x) < 420) { f.shut = 0; f.gape(.5, 1.5); f.s.squash(-300); f.lookAt = c; W.after(2.4, () => { if (f.lookAt === c) f.lookAt = null; }, f); }
    c.bury = quiet => { if (!quiet) { S.play('splat', { x: c.x, v: .7 }); self.spat(p, c.x, MUD.y, 10, 380); p.mudC.press(c.x, MUD.y + 6, 46, 20, .9); } W.remove(c); };
  },
  // 그림: 진흙은 눈 덮개처럼 두께가 있어서 손자국이 남고 천천히 메워져요
  mudFront(p, R, line) { const x = p.X(MUD.x); p.mudC.front(R, x - 246, x + 246, line, null, 0); this.mudEdge(p, R); },
  mudEdge(p, R) { const x = p.X(MUD.x); this.rim(p, R); p.snow.front(R, x - 244, x + 244, MUD.y - 8, null, 0, MUD.h * .5); },

  // ================= 하늘 =================
  dusk(p) { W.hourTo = 20.6; S.play('magic', { v: .4 }); let i = 0; for (const f of W.friends) if (W.seen(f.x, 60) && !f.hide && f.mode !== 'held') W.after(.9 + i++ * .35, () => { if (f.mode === 'sleep' || f.held) return; f.gape(.8, 1.6); f.shut = 1; S.play('yawn', { x: f.x, v: .35, p: f.low }); }, f); W.after(1.7, () => V.say(['밤이 됐어요! 별이 반짝반짝', '깜깜해졌네!'], { pri: 0, again: 20 })); W.emit('night', true); },
  dawn(p) { W.hourTo = 8.6; S.play('birds', { v: .7 }); V.say('해님이 떴다!', { pri: 0, again: 20 }); for (const f of W.friends) if (f.mode === 'sleep' && W.seen(f.x, 200)) W.after(rnd(.8, 2.4), () => f.wake(), f); W.emit('night', false); },
  // 별똥별: 눈밭에 콕 떨어져 별사탕이 돼요
  shoot(p, x, y) { if (p.sh || W.night < .5) return; if (p.stars1 === undefined) p.stars1 = []; p.stars1 = p.stars1.filter(t => !t.dead); if (p.stars1.length > 3) return; const v = W.cam.x, a = Math.max(p.x + 90, v + 60), b = Math.min(p.x + 1040, v + W.vw - 60), x1 = b > a + 80 ? rnd(a, b) : rnd(p.x + 1110, p.x + 1190);
    const s = p.sh = { x0: x === undefined ? clamp(x1 + pick([-1, 1]) * rnd(260, 460), p.x + 30, p.x + 1500) : x, y0: y === undefined ? rnd(30, 110) : y, x1, y1: rnd(700, 770), t: 0, q: x === undefined ? .22 : 1 }; s.x = s.x0; s.y = s.y0; if (x !== undefined) S.play('whee', { x: x1, v: .22, p: 1.5 }); S.play('sparkle', { x: x1, v: .5 * p.sh.q }); for (const f of W.friends) if (!f.busy && W.seen(f.x, 0)) { f.lookAt = s; W.after(2, () => { if (f.lookAt === s) f.lookAt = null; }, f); } },
  shootTick(p, dt) {
    const s = p.sh; if (!s) return; s.t += dt / .95; const k = Math.min(1, s.t), e = k * k * .55 + k * .45; s.x = lerp(s.x0, s.x1, e); s.y = lerp(s.y0, s.y1, e * e * .5 + e * .5); for (let i = 0; i < 2; i++) FX.add({ k: i ? K.star : K.spark, x: s.x + rnd(-10, 10), y: s.y + rnd(-10, 10), vx: rnd(-30, 30), vy: rnd(-20, 40), s0: rnd(14, 26), s1: 4, life: rnd(.35, .8), c: i ? [1, .88, .4] : [1, 1, .85], add: true, a: .9, vr: 3, z: 2 });
    if (k >= 1) { p.sh = null; const x = s.x1, y = s.y1; S.play(SE.hit, { x, v: .9 * s.q }); S.play('sparkle', { x, v: .8 * s.q }); W.shake(4); p.snow.rub(x, y, 52, 1, 0, 0, .5); powder(x, y, 1.2); crumbs(x, y, 14, 430); FX.stars(x, y - 20, 12); const t = candy('star', x, y, y); t.vy = -520; t.vx = rnd(-40, 40); t.kv = 5; p.stars1.push(t); V.say(['별똥별이다!', '우와, 보물이다!', '우와!'], { pri: 0, again: 30 }); for (const f of W.friends) if (!f.busy && Math.abs(f.x - x) < 420) { f.lookAt = t; W.after(rnd(1.6, 3), () => { if (f.lookAt === t) f.lookAt = null; }, f); } }
  },
  // 구름·집·나무 뒤에 가려진 별(빛이 앞으로 새지 않게)
  veiled(p, x, y) { if (x > 1366 || x > 1256 && y > 64 || y > 196 && Math.abs(x - 560) < 16 + (y - 196) * .55 || Math.abs(x - 930) < 40 && y > 180 || Math.abs(x - 1240) < 40 && y > 180) return true; for (const c of p.clouds) if (Math.hypot((x + p.x - c.x) / (c.w * .52), (y - c.y + c.h * .5) / (c.h * .54)) < 1) return true; return false; },
  drawStars(p, R) {
    const n = smooth(.25, .95, W.night) * (1 - Sky.cover * .8); if (n < .02) return; const m = p.mw || (p.mw = milky()); MW.c = col(1, 1, 1, n * (.86 + .14 * Math.sin(W.t * .6))); R.spr(m, p.X(690), 176, MKW, MKH, MW); for (const s of Sky.stars) { const x = p.x + s.u * p.w, y = 14 + s.v * 400, tw = .55 + .45 * Math.sin(W.t * 1.7 + s.p); if (!W.seen(x, 20) || this.veiled(p, s.u * p.w, y)) continue; const b = s.b ? s.b = Math.max(0, s.b - W.dt) : 0, z = s.s * (1.25 + .45 * tw + b * 1.6); FX.icon(K.spark, x, y, z, [1, .97, .82], n * (.55 + .45 * tw), s.p + W.t * .1 * (b ? 6 : 0)); if (s.s > 10) W.light(x, y, z * .9 + 5, [.62, .55, .30], n * (.5 + .5 * tw)); }
  },
  rainbow(p, R) { const a = Math.min(1, Sky.bow * 2) * (1 - W.night); if (a < .02) return; const n = 26, A = p.rb || (p.rb = Array.from({ length: 7 }, () => new Float32Array(n * 2))), C = [[1, .42, .42], [1, .68, .32], [1, .92, .42], [.52, .88, .50], [.42, .75, 1], [.72, .56, .98]], cx = p.X(700); for (let j = 0; j < 7; j++) { const r = 470 - j * 21; for (let i = 0; i < n; i++) { const t = Math.PI * (1 + i / (n - 1)); A[j][i * 2] = cx + Math.cos(t) * r * 1.16; A[j][i * 2 + 1] = 560 + Math.sin(t) * r; } } for (let j = 0; j < 6; j++) { const c = C[j], k = col(c[0], c[1], c[2], .62 * a); R.strip(null, A[j], A[j + 1], n, k, k); } },

  // ================= 그리기 =================
  // 하늘: 낮과 밤에는 위아래 두 빛깔, 노을과 새벽에는 보라 → 분홍 → 금빛 세 겹
  sky(p, R) {
    const c = p.skM; if (!p.sk || W.n - p.skN > 5) { p.skN = W.n; const n = W.night, A = p.amb, e = p.dk = smooth(0, .8, clamp(W.dusk, 0, 1)) * (1 - Sky.cover * .6), [a, b] = p.sk = Sky.colors(A); for (let i = 0; i < 3; i++) { c[i] = Math.min(1, lerp((a[i] + b[i]) / 2, lerp(SET[1][i], SE2[1][i], n) / A[i], e)); a[i] = Math.min(1, lerp(a[i], lerp(SET[0][i], SE2[0][i], n) / A[i], e * .9)); b[i] = Math.min(1, lerp(b[i], lerp(SET[2][i], SE2[2][i], n) / A[i], e)); } }
    const [a, b] = p.sk, ca = col(a[0], a[1], a[2]), cb = col(b[0], b[1], b[2]), cm = col(c[0], c[1], c[2]); R.grad(p.x, -20, p.w, 240, ca, cm); R.grad(p.x, 220, p.w, 240, cm, cb); R.rect(p.x, 459, p.w, 30, cb);
    if (p.dk > .02) { const x = p.X(W.hour < 12 ? X0 : X1), k = p.dk * (1 - W.night * .5); FX.icon(K.glow, x, HILL - 6, 1250, [1, .52, .24], .50 * k, 0, true, .46); FX.icon(K.glow, x, HILL - 6, 560, [1, .80, .45], .50 * k, 0, true, .6); }
  },
  // 언덕 그림은 위쪽 하늘 자리(0~312)가 텅 비었고 아래쪽(528~)은 땅 그림이 덮어서, 보이는 띠만 그려요
  back(p, R) {
    const X = p.X, T = p.bgT; this.sky(p, R);
    this.drawStars(p, R); if (Sky.bow > .02) this.rainbow(p, R); if (!p.sun.held) p.sun.paint(R); if (!p.moon.held) p.moon.paint(R); for (const c of p.clouds) c.paint(R); if (T.ready) R.spr(T, X(800), 312, 1600, p.gT && p.gT.ready ? 220 : 488, p.gT && p.gT.ready ? BGT : BGA); else R.rect(p.x, 430, p.w, 380, WIN ? col(.93, .96, 1) : col(.55, .80, .42)); if (p.gT && p.gT.ready) R.spr(p.gT, X(800), 664, 1600, 272);
    snowUnder(p, R); this.mudUnder(p, R); p.snow.draw(R); this.drawHouse(p, R); toysBack(p, R); const L = p.layers; L.length = 0; for (const l of p.fixL) L.push(l); snowLayers(p, L);
  },
  mudUnder(p, R) { const t = p.mudT, x = p.X(MUD.x); if (t.ready) R.spr(t, x, MUD.y + 2, MUD.w * 1.06, MUD.h * 1.12); p.mudC.draw(R); this.drawBub(p, R); this.rim(p, R); },
  // 웅덩이 앞쪽 둑: 안에 있는 친구보다 나중에 한 번 더 그려서 둑 안에 폭 앉아 보여요. 철퍽하면 젤리처럼 출렁
  rim(p, R) {
    const t = p.mudT; if (!t.ready) return; const w = MUD.w * 1.06, h = MUD.h * 1.12, x0 = p.X(MUD.x) - w / 2, y0 = MUD.y + 2 - h / 2, c0 = col(1, 1, 1, 0); for (let i = 0; i < RIM.length - 2; i += 2) { const u = RIM[i] / 900, a = RIM[i + 1] / 245, z = RIM[i + 2] / 900, b = RIM[i + 3] / 245, j = p.rimS * u * (1 - u) * 4, q = p.rimS * z * (1 - z) * 4, X = x0 + u * w, Z = x0 + z * w; R.use(t);
      R.room(8, 12); let n = R.nv; R.v(X, y0 + (a - .025) * h - j, u, a - .025, c0); R.v(Z, y0 + (b - .025) * h - q, z, b - .025, c0); R.v(Z, y0 + (b + .015) * h - q, z, b + .015, 0xffffffff); R.v(X, y0 + (a + .015) * h - j, u, a + .015, 0xffffffff); R.quadI(n); n = R.nv; R.v(X, y0 + (a + .015) * h - j, u, a + .015, 0xffffffff); R.v(Z, y0 + (b + .015) * h - q, z, b + .015, 0xffffffff); R.v(Z, y0 + h, z, 1, 0xffffffff); R.v(X, y0 + h, u, 1, 0xffffffff); R.quadI(n); }
  },
  drawHouse(p, R) {
    const t = p.houseT, x = p.X(1600), k = p.lampK; W.shadow(x - HW * .34, HB - 2, HW * .95, .26, 46); if (t.ready) R.spr(t, x, HB, HW, HH, { ax: 1, ay: 1 }); if (k > .02) { FX.icon(K.glow, p.X(LX), LY, 190, [1, .82, .45], .75 * k, 0, true); }
    if (!WIN) return; const c = p.capT, r = p.roof; if (c.ready && r > .03) { const w = HW * 1.03, h = w * c.h / c.w; R.spr(c, x - HW * .5 + 2, 128 + (1 - ease(r)) * 40, w, h * (.35 + .65 * ease(r)), { ay: .62, c: col(1, 1, 1, Math.min(1, r * 2.2)) }); }
  },
  front(p, R) {
    snowFront(p, R); toysFront(p, R); if (p.sun.held) p.sun.paint(R); if (p.moon.held) p.moon.paint(R); const v = W.cam.x, x1 = p.x + p.w - 60; // 내리는 눈·비
    if (Sky.snowN > .04 && WIN) { const N = Math.round(46 * Sky.snowN); for (let i = 0; i < N; i++) { const d = .55 + (i * .618 % 1) * .75, y = ((i * 137.5 + W.t * 165 * d) % 860) - 30, x = v + ((i * 291.3 + W.t * (Sky.wind * .8 + 14) * d + Math.sin(W.t * 1.1 + i) * 26) % (W.vw + 80) + W.vw + 80) % (W.vw + 80) - 40; if (x < x1) FX.icon(i % 7 ? K.ball : K.snow, x, y, 9 + 15 * d * d, [1, 1, 1], .92, i); } }
    if (Sky.rainN > .04) { const N = Math.round(40 * Sky.rainN); for (let i = 0; i < N; i++) { const d = .7 + (i * .618 % 1) * .5, y = ((i * 137.5 + W.t * 1150 * d) % 900) - 60, x = v + (i * 291.3 % (W.vw + 60)) - 30; if (x < x1) FX.icon(K.streak, x, y, 46 * d, [.80, .92, 1], .55, .05); } }
  },
  // 밤 빛깔: 바탕 빛에 덧칠해서, 눈밭은 달빛에 은빛으로, 등불 둘레는 노랗게. 달을 끌면 달빛 자리도 따라와요
  lit(p, R) {
    const n = W.night; if (n < .04) return; const gl = R.gl, X = p.X, T = p.T, s = T.train.stT.lamp, t = T.tree.lit, k = p.lampK * n, c0 = col(.60, .70, 1, 0), c1 = col(.60, .70, 1, .34 * n); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    R.grad(p.x, HILL, p.w, 170, c0, c1); R.rect(p.x, HILL + 170, p.w, 300, c1); pool(p.moon.x, 640, 1250, .42, MOONC, .75 * n * p.moon.vis);
    pool(X(186), 560, 640, .85, WARM, .80 * s); pool(X(190), 716, 820, .24, WARM, .75 * s); pool(X(560), 425, 720, 1.12, TREEC, .72 * t); pool(X(560), 724, 800, .22, TREEC, .80 * t);
    for (const l of T.lamps) { pool(l.x, 262, 460, 1, WARM, .85 * l.k0 * n); pool(l.x, 708, 520, .26, WARM, .70 * l.k0 * n); } pool(X(LX), LY + 40, 660, 1.1, WARM, .90 * k); pool(X(LX) - 30, 694, 640, .28, WARM, .80 * k); R.flush(); gl.blendFunc(gl.ONE, gl.ZERO);
  },
  glow(p, R) {
    const n = W.night, k = p.lampK, X = p.X; if (k > .02) W.light(X(LX), LY + 40, 400, [.62, .42, .16], k * .3); if (p.sh) { const s = p.sh; FX.icon(K.glow, s.x, s.y, 210, [1, .92, .6], .8, 0, true); FX.icon(K.star, s.x, s.y, 58, [1, .92, .45], 1, W.t * 5); W.light(s.x, s.y, 170, [.6, .5, .25], n); } toysGlow(p, R);
    if (p.fly && !WIN) for (const f of p.fly) { const a = smooth(.4, .8, n) * (.35 + .65 * Math.max(0, Math.sin(f.t * 1.9)) ** .6); if (a > .02) { FX.icon(K.glow, f.x, f.y, 74, FLY, a, 0, true); FX.icon(K.dot, f.x, f.y, 13, FLY, a, 0, true); W.light(f.x, f.y, 70, FLY, a * .34); } }
  },

  // ================= 매 장면 =================
  update(p, dt) {
    const n = W.night, d = clamp(W.dusk, 0, 1) * (1 - n * .5), m = smooth(.24, 1, n), A = p.amb; if (n > .2 && !p.mw) p.mw = milky(); A[0] = lerp(1, .40, m); A[1] = lerp(1, .50, m) * (1 - d * .11); A[2] = lerp(1, .88, m) * (1 - d * .10);   // 노을은 분홍빛, 밤은 푸른빛
    if (p.mudS.list.length || p.near) this.mudUpdate(p, dt); snowUpdate(p, dt); toysUpdate(p, dt); this.shootTick(p, dt);
    const auto = n > .5; if (p.autoL !== auto) { p.autoL = auto; if (!p.lampBy || W.t - p.lampBy > 20) p.lampOn = auto; } p.lampK += ((p.lampOn ? 1 : 0) - p.lampK) * Math.min(1, dt * 7); if (p.roof < 1 && (Sky.snowN > .2 || W.t - (p.roofT || 0) > 60)) p.roof = Math.min(1, p.roof + dt * (Sky.snowN > .2 ? .10 : .012)); if (n > .8 && p.vis && (p.shootT -= dt) < 0) { p.shootT = rnd(18, 32); this.shoot(p); }
    // 눈밭의 반짝임. 밤에는 달빛에 더 많이 반짝여요(빛 위에 그려서, 무엇이 가린 자리는 빼고)
    if (WIN && p.vis && chance(dt * (2.6 + 7 * n))) { const x = W.cam.x + rnd(W.vw), y = rnd(n > .5 ? 640 : 580, 790), z = n > .5 ? 2 : 0; if (x < p.x + p.w - 20 && p.snow.on(x, y) && !(z && this.covered(x, y))) FX.add({ k: K.spark, x, y: y - 14, s0: 4, s1: rnd(14, 24) + 6 * n, life: .7 + .3 * n, c: n > .5 ? [.86, .94, 1] : [1, 1, 1], a: .95, add: z > 0, fin: .4, fout: .5, z, rot: rnd(1), vr: 1.5 }); }
    this.flies(p, dt);
    if (p.vis) {
      if (Sky.rainN > .12) S.keep('yard_rain', 'rain', clamp(Sky.rainN * .36, .08, .36), 1, p.X(800), { bus: 'amb' });
      else if (!WIN && n > .45) S.keep('yard_night', 'crickets', clamp((n - .45) * .42, .04, .22), 1, p.X(800), { bus: 'amb' });
      else if (n < .25 && Sky.snowN <= .1 && (p.birdT = (p.birdT || rnd(12, 22)) - dt) < 0) { p.birdT = rnd(16, 28); S.play('birds', { x: p.X(rnd(200, 1400)), v: .16, bus: 'amb', gap: 8 }); }
    }
  },
  covered(x, y) { for (const t of W.things) if (!t.ghost && !t.hide && t.z > 600 && Math.abs(x - t.x) < t.w * .5 + 14 && y > t.y - t.h - 10 && y < t.y + 22) return true; return Math.hypot((x - W.P.yard.X(MUD.x)) / (MUD.w * .52), (y - MUD.y) / (MUD.h * .6)) < 1; },
  // 봄·여름 밤에는 반딧불이. 손가락을 대면 모여들어 둘레를 빙글빙글 돌아요
  flies(p, dt) {
    if (WIN || W.night < .4 || !p.vis) return; const L = p.fly || (p.fly = Array.from({ length: 11 }, () => ({ x: p.X(rnd(60, 1260)), y: rnd(380, 690), vx: 0, vy: 0, t: rnd(20) }))); let h = null, n = 0; for (const q of W.ptr.values()) h = q;
    for (let i = 0; i < L.length; i++) { const f = L[i]; f.t += dt; const a = Math.sin(f.t * .8) * 2.4 + f.t * .5, k = h && Math.abs(h.x - f.x) < 560 ? 1 : 0, o = W.t * 1.7 + i * .571; n += k; const r = 96 + 22 * Math.sin(f.t * 1.3); f.vx += (Math.cos(a) * 90 + (k ? (h.x + Math.cos(o) * r - f.x) * 26 : 0) - f.vx * (1.4 + k * 6)) * dt; f.vy += (Math.sin(a * 1.3) * 70 + (k ? (h.y - 10 + Math.sin(o) * r * .8 - f.y) * 26 : (530 - f.y) * .3) - f.vy * (1.4 + k * 6)) * dt; f.x = clamp(f.x + f.vx * dt, p.x + 20, p.x + p.w - 60); f.y = clamp(f.y + f.vy * dt, 60, 770); }
    const w = p.flyT || 0; p.flyT = n > 4 ? w + dt : 0; if (w < 1 && p.flyT >= 1) V.say(['반딧불이다!'], { again: 90 });
  },
  // 친구가 스스로 가고 싶은 곳
  lure(p, f) {
    if (f.c.joy.includes('mud') && f.mud < .30 && p.mudS.list.length < 2 && !(p.lureT > W.t) && Math.abs(f.x - p.X(MUD.x)) < 900) { p.lureT = W.t + 26; const d = f.x > p.X(MUD.x) ? 1 : -1; return { x: p.X(MUD.x) + d * 240, lane: 748, done: f => p.mudS.list.length < 2 && this.dive(p, f, -d) }; } const q = chance(.55) ? toysLure(p, f) || snowPlay(p, f) : snowPlay(p, f) || toysLure(p, f); return q;
  },
  hint(p, L) { const Y = L.filter(f => f.x > p.x && f.x < p.x + p.w && !f.busy && !f.air); if (chance(.4) && toysHint(p, L)) return true; const f = Y.find(f => f.c.joy.includes('mud')); if (f && chance(.4) && p.mudS.list.length < 2) { this.run(p, f); return true; } if (W.night > .7 && chance(.5)) { this.shoot(p); return true; } return Y.length ? snowHint(p, Y) : false; },
  on: {
    land(p, th, v) {
      const cx = p.X(MUD.x), lx = th.isFriend ? th.s.cx : th.x; if (th.ins || th.slot) return; if (!(th.isFriend ? th.sup : th.rest) && Math.hypot((lx - cx) / (MUD.w * .5), (th.lane - MUD.y) / (MUD.h * .5)) < .96) {
        const k = clamp(v / 900, .15, 1), y = th.lane; S.play('mud', { x: lx, v: (.16 + .5 * k) * (th.isFriend ? th.loud : W.idle < 3 ? 1 : .25), p: 1.05 }); FX.burst(K.ball, lx, y, 3 + k * 9 | 0, { sp: 200 + 260 * k, wd: 2.1, s: 16, s1: 7, g: 1300, life: .6, c: MD }); p.mudC.press(lx, y + 4, th.w * .34, 12 + 6 * k, .7); if (th.isFriend) { th.mudF = 1; for (let i = 0; i < 2 + k * 5; i++) th.skin.put('paint', rnd(.12, .88), rnd(.86, 1), rnd(.06, .11), .8, MC); if (v > 700) { for (let i = 0; i < 7; i++) th.skin.put('paint', rnd(.05, .95), rnd(.4, .95), rnd(.05, .10), .85, MC); if (th.loud > .5) p.def.glass(p, lx, k); } } else if (th.kind === 'snow') th.kv -= 3; return; }
      snowLand(p, th, v);
    },
    pick(p, f) { snowBurst(f); if (f.runMud) { f.runMud = false; f.say(['히히, 잡혔다!', '히히!'], { again: 0 }); } },
    // 진흙투성이 친구를 톡하면 눈밭에서 데굴데굴
    tap(p, t) { if (!t.isFriend) return; if (t.bur > .2) snowBurst(t); else if (t.mud > .06) W.after(.25, () => mudRoll(t), t); },
    // 손에 묻은 진흙은 다음에 만지는 친구에게 옮겨 묻어요
    down(p, q, t) { if (p.handT > W.t && t && t.isFriend) { q.dirt = 1.6; q.dc = MC; q.dirtOf = null; if (!(f0.t > W.t)) { f0.t = W.t + 4; t.say(['으악, 차가워!', '히히!'], { again: 9 }); S.play('mud', { x: q.x, v: .4 }); } } },
    // 목욕 뒤에 가끔만 진흙으로 돌아가요. 다른 친구가 이어서 뛰어들지 않게 함께 쉬어요.
    clean(p, f) {
      if (window.APP?.pranks?.enabled === false || W.ask || p.mudJokeUntil > W.t || !f.c.joy.includes('mud') || Math.abs(f.x - p.X(MUD.x)) > 1100 || !chance(f.id === 'pig' ? .25 : .125)) return;
      const start = W.t, busy = () => window.APP?.pranks?.enabled === false || W.ask || f.tchT > start || f.mode === 'held' || f.ptr || f.mode === 'sleep' || f.glass || p.mudS.list.length > 1;
      W.after(2.6, () => {
        if (busy() || p.mudJokeUntil > W.t) return;
        p.mudJokeUntil = W.t + 90;
        f.lookAt = { x: p.X(MUD.x), y: 720 };
        f.say(['히히, 장난이야!', '히히!'], { again: 8 }) || f.laugh(true);
        W.after(1.1, () => {
          f.lookAt = null;
          if (busy()) return;
          if (f.slot) { const d = f.x > p.X(MUD.x) ? -1 : 1; f.launch(d * 620, -1180, d * 2); }
          f.runMud = true;
          W.after(f.flew ? 1.1 : .1, () => window.APP?.pranks?.enabled !== false && f.mode === 'free' && f.runMud && p.def.run(p, f), f);
        }, f);
      }, f);
    },
    sit(p, f, s) { f.runMud = false; },
    blow(p, x, y, d, k) { snowBlow(p, x, y, d, k); }, toot(p, f, k) { snowToot(p, f, k); },
    shakeoff(p, f) { if (f.x < p.x + p.w && f.mud > .1) for (let i = 0; i < 5; i++) p.snow.stain(f.s.cx + rnd(-1, 1) * f.w, f.lane + rnd(-14, 14), rnd(8, 16), rnd(5, 8), .8); },
    // 빈 하늘: 밤에는 새 별이 콕, 낮에는 작은 구름이 퐁
    tapEmpty(p, x, y, q) {
      if (x > p.x + p.w || y > HILL + 40) return; if (W.night > .45) { let b = null, bd = 60; for (const s of Sky.stars) { const d = Math.hypot(p.x + s.u * p.w - x, 14 + s.v * 400 - y); if (d < bd) { bd = d; b = s; } } if (!b && Sky.stars.length < 100) Sky.stars.push(b = { u: (x - p.x) / p.w, v: (y - 14) / 400, s: rnd(15, 21), p: rnd(6.28) }); if (b) b.b = 1; p.starN = (p.starN || 0) + 1; const f = [523, 587, 659, 784, 880, 1047, 1175, 1319][clamp(7 - y / 52 | 0, 0, 7)]; S.tone(f, { v: .16, len: .9, rev: .5 }); FX.sparkle(x, y, 5, 34); FX.ring(x, y, 90, [1, .95, .7], .4, .6); if (p.starN % 4 === 0) p.def.shoot(p, x, y); return; }
      S.play('poof', { x, v: .28, p: 1.6 }); S.tone(CLEAR[clamp(9 - y / 48 | 0, 1, 9)], { v: .08, len: .9, rev: .5 }); FX.poof(x, y, .6, [1, 1, 1]); if (WIN) for (let i = 0; i < 5; i++) FX.add({ k: K.ball, x: x + rnd(-34, 34), y, vy: rnd(110, 170), s0: 8, s1: 15, life: 1.6, wob: 14, a: .95 });
    },
    stroke(p, q, dt) { const l = Math.hypot(q.dx, q.dy); if (l < 1 || q.x > p.x + p.w || q.y > HILL) return; if (W.night > .45) { if (chance(l * .05)) { FX.add({ k: chance(.4) ? K.star : K.spark, x: q.x + rnd(-14, 14), y: q.y + rnd(-14, 14), vy: 26, s0: 8, s1: 24, life: .9, c: [1, .95, .65], a: .95, add: true, fin: .2, fout: .5, vr: 2, z: 2 }); if (!(p.stT > W.t)) { p.stT = W.t + .11; S.tone(660 + (420 - q.y) * 1.5, { v: .05, len: .4, rev: .4 }); } } } else { Sky.blow(q.dx * .5); S.keep('sky', 'wind', clamp(l / 30, .05, .4), 1.2, q.x); if (chance(l * .02)) FX.add({ k: K.puff, x: q.x, y: q.y, vx: q.vx * .15, s0: 18, s1: 60, life: .7, a: .5, fout: .8 }); } },
  },
  save(p) { return { sn: snowSave(p), rf: p.roof < .5 ? 0 : 1, ty: toysSave(p) }; },
  load(p, d, night) { snowLoad(p, d.sn, night); if (d.rf === 0 && !night) p.roof = .1; if (d.ty !== undefined) toysLoad(p, d.ty, night); },
};

// 창가 화분: 무엇이든 심으면 싹이 나고, 물을 주면 쑤욱 자라고, 심은 것이 그대로 열매로 열려요. 하룻밤 자면 저절로 다 자라 있어요
//  - 심기: 먹을 것·오리·입욕제·장난감을 흙 위에 놓으면 쏙(곰인형을 심으면 곰인형 나무). 앞에 심은 것은 물러나요. 눈덩이는 녹아서 물이 되고, 못 심는 것은 통 튕겨 내요
//  - 물: 샤워기·물뿌리개·코끼리 코·물총의 물방울(items.js의 drop)이 닿으면 자라요. 다 자란 뒤에도 주면 열매가 통통해져요
//  - 따기: 열매를 잡아 끌면 뽁, 톡하면 아래로 퐁. 다 따도 물을 주면 또 열려요
import { W, Thing, clamp, lerp, rnd, pick, chance, smooth } from './core/world.js';
import { FX, K } from './core/fx.js';
import { S } from './core/sound.js';
import { V } from './core/voice.js';
import { col } from './core/gl.js';
import { FOODS, NAMES, makeFood } from './foods.js';
import { Duck, Bomb, Tool, drop } from './items.js';

const PW = 92, PH = 97, SOIL = .10, DIRT = [.36, .21, .13], LEAFC = [.42, .78, .26], NOTE = [0, 2, 4, 7, 9, 12, 14, 16];
const TINT = [col(.22, .494, .196, 0), col(.22, .494, .196), col(.549, .847, .286)], RC = [0, 1, 2, 1, 0], RP = [0, 1, 2, 3, 4].map(() => new Float32Array(16)), STEM = [.44, .74, .26], PT = new Float32Array(16), BR = new Float32Array(10), OL = { ax: .12, ay: .93, rot: 0 }, OF = { rot: 0 };
const LEAF = [[.30, .06, 1], [.34, .16, -1], [.52, .38, -1], [.57, .46, 1], [.74, .60, 1], [.78, .66, -1]];   // [줄기에서의 높이, 나오는 때, 왼쪽·오른쪽]
// 심을 수 있는 것: 이름, 그림, 열매로 딸 때 만드는 법
const seedOf = t => t.kind === 'food' ? (FOODS[t.name] ? t.name : (t.mix && t.mix.find(n => FOODS[n])) || 'tteok') : t instanceof Duck ? 'duck' : t instanceof Bomb ? 'bomb' + (1 + DYE.findIndex(c => c[0] === t.dyeC[0])) : t.toy && W.toys && !STICK.test(t.toy) && !t.by && !t.to ? 'toy:' + t.toy : null;
const DYE = [[1, .42, .62], [.25, .55, 1], [.55, .90, .30]], STICK = /^(eyes|mouth|happy|smile|cheeks|sleepy|bandaid|balloon)$/, TX = {}, isBomb = id => /^bomb[123]$/.test(id), isToy = id => /^toy:/.test(id) && !!W.toys && !(id.slice(4) in {}) && W.toys.has(id.slice(4));
const texOf = id => TX[id] || (TX[id] = id === 'duck' ? W.tex('chars/duck.webp') : isBomb(id) ? W.tex(`chars/ba_${id}.webp`) : isToy(id) ? W.toys.tex(id.slice(4)) : W.tex(FOODS[id].art)), arOf = id => { if (FOODS[id]) return FOODS[id].ar; const t = texOf(id); return t.ready ? t.w / t.h : 1; };
const make = (id, x, y, k) => isBomb(id) ? Object.assign(W.add(new Bomb({ x, y, lane: 752, art: `chars/ba_${id}.webp`, dyeC: DYE[id[4] - 1] })), { fruit: true, back() { W.remove(this); } }) : isToy(id) ? toyFruit(W.toys.make(id.slice(4), x, y, { lane: 752 })) : id === 'duck' ? Object.assign(W.add(new Duck({ x, y, lane: 752, w: 84 * k, h: 80 * k })), { fruit: true }) : makeFood(id, x, y, { lane: 752, w: FOODS[id].w * k });

// 장난감 열매는 여섯 개까지: 더 따면 가장 오래 안 만진 것이 반짝 사라져요
const toyFruit = t => { t.fruit = true; t.k = .4; const L = W.things.filter(q => q.fruit && q.toy && q !== t && !q.held && !q.slot && !q.by && !(q.kids && q.kids.length)); if (L.length > 5) { const o = L.reduce((a, b) => a.touT < b.touT ? a : b); FX.sparkle(o.x, o.y - o.h / 2, 6, 30); W.remove(o); } return t; };

export class Pot extends Thing {
  constructor(p, key, x, y, H) {
    super({ x: p.X(x), y, w: PW, h: PH, z: 566, carry: false, slop: 9 }); this.p = p; this.key = key; this.H = H; this.tx = W.tex('pot'); this.lf = W.tex('chars/fx_leaf.webp'); this.bl = W.tex('chars/st_flower.webp'); this.id = null; this.g = 0; this.a = 0; this.av = 0; this.b = 0; this.bv = 0; this.near = 0; this.wet = 0; this.n = 0; this.ph = rnd(6);
    this.fr = [0, 1, 2].map(i => ({ i, on: false, k: 0, v: 0, t: 0, fat: 1, x: 0, y: 0 }));
  }
  get top() { return this.y - this.h * (1 - SOIL) * this.k; }
  // ---- 심기 ----
  sow(id, g = 0, quiet) {
    if (!quiet && this.id) for (const f of this.fr) if (f.on) this.fall(f.i); for (const f of this.fr) { f.on = false; f.k = 0; f.v = 0; f.t = 0; f.fat = 1; } this.id = id; this.g = g; this.n = Math.floor(g * 8); if (quiet) { this.a = g; this.av = 0; if (g >= 1) for (const f of this.fr) { f.on = true; f.k = 1; } return; } this.a = 0; this.av = 0;
    W.after(.9, () => { if (this.id !== id || this.g > .12) return; this.g = .17; this.av = 2.4; this.n = 1; S.play('pop', { x: this.x, v: .9, p: 1.25 }); FX.burst(K.dot, this.x, this.top, 9, { sp: 260, an: -1.57, wd: 1.5, s: 9, c: DIRT, g: 900, life: .5 }); FX.sparkle(this.x, this.top - 26, 6, 40); if (W.seen(this.x, 0)) V.say(['싹이 났어요!', '뾰로롱, 싹이 났네!'], { again: 20 }); this.look(); }, this);
  }
  // 눈덩이는 흙 위에서 스르르 녹아 물이 되고, 심을 수 없는 것은 통 튕겨 내요(흙을 덮고 있지 않게)
  thaw(t, dt) { const k = Math.min(1, dt * 12); t.x += (this.x - t.x) * k; t.y += (this.top + 12 - t.y) * k; t.vx = t.vy = 0; t.sleep = 0; t.grow(-dt * (t.vol * 1.1 + 9000)); this.water(dt * .16); S.keep('thaw', 'fizz', .2, 1.3, this.x); if (chance(dt * 14)) FX.add({ k: K.drop, x: t.x + rnd(-.8, .8) * t.e, y: t.y - rnd(t.e), vy: 30, g: 800, s0: 12, s1: 8, life: .4, c: [.75, .92, 1] }); if (t.R < 13) { FX.sparkle(this.x, this.top - 10, 6, 34); S.play('drip', { x: this.x, v: .5 }); W.remove(t); this.look(); } }
  kick(t) { t.potT = W.t + 1.6; t.vx = -rnd(270, 350); t.vy = -rnd(190, 235); t.vr = -rnd(1, 3); t.on = false; t.rest = null; t.sleep = 0; this.boing(9); this.bv -= 3; S.play('boing', { x: this.x, v: .4, p: 1.3 }); if (this.a > .1) FX.burst(K.dot, this.x, this.top - 20, 5, { sp: 200, s: 8, c: LEAFC, g: 500, life: .5 }); }
  eat(t) { const id = seedOf(t); if (t instanceof Bomb) t.back(); else W.remove(t); this.boing(-7); this.wet = .3; S.play('plop', { x: this.x, v: .8, p: .85 }); FX.burst(K.dot, this.x, this.top, 12, { sp: 300, an: -1.57, wd: 1.7, s: 10, c: DIRT, g: 1000, life: .55 }); this.sow(id); }
  // ---- 물 ----
  water(a = .0034) {
    this.wet = 1; if (!this.id) { this.g += a; if (this.g > .08) { this.g = 0; this.sow(pick(NAMES)); } return; } if (this.g < .1) return; this.bv += rnd(-.10, .10); this.kv += .25;
    if (this.g < 1) { this.g = Math.min(1, this.g + a); this.av += a * 7; const n = Math.floor(this.g * 8); if (n > this.n) { this.n = n; S.tone(392 * Math.pow(2, NOTE[n - 1] / 12), { v: .12, len: .5, parts: [[1, 1, 'sine'], [3, .10, 'sine']], rev: .25 }); this.av += 1.1; FX.burst(K.dot, this.x, this.top - this.H * this.a * .7, 5, { sp: 170, s: 8, c: LEAFC, g: 500, life: .5 }); if (n === 6 && W.seen(this.x, 0)) V.say(['쑥쑥 자라요!', '쑤욱!'], { again: 25 }); } return; }
    for (const f of this.fr) { if (!f.on && f.t > 0) f.t -= a * 60; else if (f.on && f.fat < 1.45) f.fat = Math.min(1.45, f.fat + a * .4); } if (chance(.05)) FX.sparkle(this.x + rnd(-60, 60), this.top - this.H * rnd(.5, 1.1), 1, 10);
  }
  // 가까운 친구들이 올려다봐요
  look() { for (const f of W.friends) if (f.mode === 'free' && !f.held && !f.act && Math.abs(f.x - this.x) < 520 && chance(.7)) { f.lookAt = this; W.after(rnd(.1, .5), () => { if (f.mode === 'free') f.hop(0, 1.1); }, f); W.after(2.4, () => { if (f.lookAt === this) f.lookAt = null; }, f); } }
  get ripe() { return this.fr.filter(f => f.on && f.k > .8).length; }
  // ---- 따기 ----
  pull(i) { const f = this.fr[i], t = make(this.id, f.x, f.y + 34, clamp(f.fat, 1, 1.45)); t.potT = W.t + 1.2; this.gone(f); return t; }   // potT: 딴 열매가 바로 흙에 떨어져 도로 심기지 않게
  gone(f) { f.on = false; f.k = 0; f.v = 0; f.t = 26; f.fat = 1; this.bv += (f.i === 1 ? 1 : f.i === 2 ? -1 : chance(.5) ? 1 : -1) * 2.6; this.boing(4); S.play('pop', { x: f.x, v: .8, p: 1.05 }); S.play('rustle', { x: f.x, v: .3 }); FX.burst(K.dot, f.x, f.y, 6, { sp: 220, s: 9, c: LEAFC, g: 700, life: .5 }); FX.sparkle(f.x, f.y, 4, 30); if (!this.fr.some(q => q.on)) W.after(1.3, () => { if (this.fr.some(q => q.on) || this.g < 1) return; this.g = .40; this.n = 3; S.play('shrink', { x: this.x, v: .4 }); for (const q of this.fr) q.t = 0; }, this); }
  fall(i) { const f = this.fr[i], t = this.pull(i); t.vx = rnd(-110, 110); t.vy = -260; t.on = false; t.sleep = 0; t.potT = 1e9; return t; }   // 창턱에 떨어진 열매는 유주가 집어 들기 전에는 저절로 도로 심기지 않아요
  // ---- 손 ----
  hit(x, y) { const T = this.top; if (Math.abs(x - this.x) < this.w / 2 + 14 && y > T - 14 && y < this.y + 12) return true; if (this.a < .08) return false; if (this.fruitAt(x, y) >= 0) return true; return Math.abs(x - this.x) < 40 && y < T && y > T - this.H * this.a - 24; }
  fruitAt(x, y) { let b = -1, bd = 46; for (const f of this.fr) if (f.on) { const d = Math.hypot(x - f.x, y - f.y); if (d < bd) { bd = d; b = f.i; } } return b; }
  down(p) { p.pot = this.fruitAt(p.x, p.y); if (p.pot >= 0) { this.fr[p.pot].v -= 7; S.play('squish', { x: p.x, v: .4, p: 1.2 }); return; } if (p.y < this.top - 6) { this.bv += (p.x < this.x ? 1 : -1) * 2; S.play('rustle', { x: p.x, v: .4 }); } else if (p.y < this.top + 18) { this.boing(-4); S.play('dig', { x: p.x, v: .45, p: 1.1 }); } else { this.boing(-5); S.play('tok', { x: p.x, v: .5, p: .8 }); } }
  tap(p) { if (p.pot >= 0 && this.fr[p.pot].on) { this.fall(p.pot); return; } this.bv += rnd(-2, 2); if (!this.id) { FX.burst(K.dot, this.x, this.top, 6, { sp: 220, an: -1.57, wd: 1.2, s: 9, c: DIRT, g: 900, life: .5 }); return; } if (this.a > .1) FX.burst(K.dot, this.x, this.top - this.H * this.a * .6, 5, { sp: 150, s: 8, c: LEAFC, g: 420, life: .7 }); if (this.g < 1) this.g = Math.min(1, this.g + .02); }
  dragStart(p) { const i = p.pot; p.pot = -1; if (i >= 0 && this.fr[i].on) { W.give(p, this.pull(i)); return; } if (!(this.grab && W.ptr.get(this.grab.id) === this.grab)) this.grab = this.a > .1 ? p : null; }   // 고른 열매와 쥔 줄기는 손가락마다 따로
  dragging(p, dt) { if (this.grab !== p) return; const L = Math.max(50, this.H * this.a), q = clamp((p.x - this.x) / L, -1.1, 1.1); this.b += (q - this.b) * Math.min(1, dt * 16); this.bv = 0; if (Math.abs(q) > .35) S.keep('stem', 'stretchL', .16, .9 + Math.abs(q) * .4, this.x); }
  inert(p) { return p.y0 > this.top - 6; }   // 화분 몸통에서 시작한 빠른 옆 밀기는 옆방 가기로(줄기는 그대로 휘어요)
  dragEnd(p) { if (!this.grab || this.grab !== p) return; this.grab = null; this.bv = -this.b * 9; if (Math.abs(this.b) > .3) { S.play('boing', { x: this.x, v: .4, p: 1.2 }); FX.burst(K.dot, this.x + this.b * 60, this.top - this.H * this.a * .7, 7, { sp: 240, s: 9, c: LEAFC, g: 500, life: .7 }); } }
  // ---- 매 장면 ----
  update(dt) {
    this.spring(dt); this.wet = Math.max(0, this.wet - dt * .06); let near = 0;
    // 흙 위에 놓인 것 심기. 들고 다가오면 흙이 들썩들썩
    if (this.p.vis) for (const t of W.things) { const dx = Math.abs(t.x - this.x); if (dx > 150 || !t.kind || t.isFriend || t.hide || t.cell && t.kind === 'food' || t.slot || t.ins || t.fixed || t.gone > 0 || t.kind === 'critter') continue; const dy = t.y - this.top; if (dy < -190 || dy > 120) continue; const sn = t.kind === 'snow', on = dx < 58 && dy > -70 && dy < 100 && t.vy > -60 && !(t.potT > W.t); if (!t.held && !on || sn && (t.up || t.dn || t.face)) continue; const id = sn || seedOf(t); if (t.held) { if (id) near = Math.max(near, 1 - dx / 150); continue; } if (sn) this.thaw(t, dt); else if (id) this.eat(t); else if (!t.on || t.toy && STICK.test(t.toy)) continue; else this.kick(t); break; }
    if (near > .2 && this.near <= .2) this.boing(3); this.near += (near - this.near) * Math.min(1, dt * 9);
    if (this.id && this.g > .1 && this.g < 1) { this.g = Math.min(1, this.g + dt / 420); }
    this.av += (this.g - this.a) * 70 * dt; this.av *= Math.exp(-7.5 * dt); this.a = clamp(this.a + this.av * dt, 0, 1.12); if (!this.grab) { this.bv += (-this.b * 85 + Math.sin(W.t * 1.25 + this.ph) * 1.5) * dt; this.bv *= Math.exp(-2.6 * dt); this.b = clamp(this.b + this.bv * dt, -1.1, 1.1); }
    // 다 자라면 하나씩 뽁뽁뽁
    if (this.g >= 1 && this.a > .95) for (const f of this.fr) if (!f.on) { if (f.t > 0) { f.t -= dt; continue; } if (this.popT > W.t) break; this.popT = W.t + .26; f.on = true; f.k = .05; f.v = 5; f.fat = 1; const n = this.fr.filter(q => q.on).length; if (this.p.vis) { S.play('pop', { x: this.x, v: .7, p: 1 + n * .12 }); S.tone(523 * Math.pow(2, [0, 4, 7][n - 1] / 12), { v: .14, len: .6, parts: [[1, 1, 'sine'], [3, .1, 'sine']], rev: .3 }); this.bv += rnd(-1, 1); W.after(.03, () => FX.sparkle(f.x, f.y, 5, 34), this); if (n === 3 || this.fr.every(q => q.on || q.t > 0)) { this.look(); if (W.seen(this.x, 0)) V.say(['열매가 열렸어요!', '주렁주렁 열렸네!'], { again: 30 }); } } break; }
    for (const f of this.fr) if (f.on) { const F = f.fat; f.v += (F - f.k) * 210 * dt; f.v *= Math.exp(-8 * dt); f.k = Math.max(0, f.k + f.v * dt); }
    this.pose();
  }
  // 줄기 위의 한 점(t: 0 흙 ~ 1 꼭대기)
  pt(t, o) { const H = this.H * (this.a < .02 ? 0 : .10 + .90 * this.a), b = this.b, c = 1 - .22 * b * b * t; o.x = this.x + b * H * t * t * .8 + Math.sin(t * 4.4) * H * .06; o.y = this.top + 3 - H * t * c; return o; }
  // 열매 자리: 꼭대기와 양옆 가지 끝
  pose() { const q = this.pt(1, P); this.fr[0].x = q.x; this.fr[0].y = q.y - 14; const m = this.pt(.86, P), w = 60 * Math.min(1, this.a); this.fr[1].x = m.x - w; this.fr[1].y = m.y + 16; this.fr[2].x = m.x + w; this.fr[2].y = m.y + 8; }
  draw(R) {
    const k = this.k, T = this.tx, x = this.x; if (!T.ready) return; W.shadow(x, this.y - 1, this.w * .9, .22, 12); OF.rot = this.b * .02; OF.ax = .5; OF.ay = 1; R.spr(T, x, this.y, this.w * (2 - k), this.h * k, OF); OF.ay = .5;
    const y0 = this.top; if (this.wet > .02) FX.icon(K.dot, x, y0 + 1, 70, [.10, .05, .03], .55 * this.wet, 0, false, .30); if (this.near > .03) { FX.icon(K.glow, x, y0, 130 * this.near, [1, .9, .5], .5 * this.near, 0, true, .5); FX.icon(K.ball, x, y0 + 4 - 5 * this.near * (1 + Math.sin(W.t * 14) * .3), 46, DIRT, this.near, 0, false, .42); } if (this.a < .02) return;
    const a = this.a, n = 8, w0 = lerp(6, 14, a), w1 = lerp(4, 8, a); for (let i = 0; i < n; i++) { const q = this.pt(i / (n - 1), P); PT[i * 2] = q.x; PT[i * 2 + 1] = q.y; }
    const br = smooth(.60, .84, a); if (br > 0) { const s = this.pt(.58, P), sx = s.x, sy = s.y; for (let i = 1; i < 3; i++) { const f = this.fr[i]; for (let j = 0; j < 5; j++) { const t = j / 4 * br, u = 1 - t; BR[j * 2] = u * u * sx + 2 * u * t * (f.x + (sx - f.x) * .25) + t * t * f.x; BR[j * 2 + 1] = u * u * sy + 2 * u * t * (sy - 2) + t * t * f.y; } this.rope(R, BR, 5, 7.5, 5); } } this.rope(R, PT, n, w0, w1); FX.icon(K.ball, x, y0 + 5, w0 + 24, DIRT, Math.min(1, a * 4), 0, false, .34);
    if (this.lf.ready) for (const [t, at, s] of LEAF) { const g = smooth(at, at + .16, a); if (g < .03) continue; const q = this.pt(t, P), S0 = lerp(30, 50, a) * g * (1 + .15 * Math.sin(t * 37 + this.ph)); OL.rot = s * (.42 + .20 * Math.sin(t * 53 + this.ph) + this.b * .35 * s + Math.sin(W.t * 1.7 + t * 9) * .05 + clamp(this.bv * .05, -.35, .35) * s); R.spr(this.lf, q.x, q.y, S0 * .885 * s, S0, OL); }
    if (a > .62 && this.id) for (const f of this.fr) {
      if (f.on || f.k > .02) { const t = texOf(this.id), ar = arOf(this.id), s = 60 * f.k / Math.sqrt(Math.max(ar, 1 / ar)); if (!t.ready) continue; OF.rot = this.b * .3 + Math.sin(W.t * 1.9 + f.i * 2) * .07; R.spr(t, f.x, f.y, s * Math.sqrt(ar), s / Math.sqrt(ar), OF); OF.rot = 0; }
      else if (this.bl.ready) { const g = smooth(.66 + f.i * .05, .84 + f.i * .05, a) * (f.t > 0 ? .6 + .4 * (1 - f.t / 26) : 1); if (g > .03) { BLO.rot = this.b * .3 + Math.sin(W.t * 1.5 + f.i) * .1; R.spr(this.bl, f.x, f.y, 44 * g, 32 * g, BLO); } }
    }
  }
  // 동글동글한 초록 줄기: 양옆은 진하고 가운데는 밝게, 가장자리는 부드럽게, 끝은 둥글게
  rope(R, q, n, w0, w1) {
    for (let i = 0; i < n; i++) { const a = i ? i - 1 : 0, b = i < n - 1 ? i + 1 : i, dx = q[b * 2] - q[a * 2], dy = q[b * 2 + 1] - q[a * 2 + 1], l = Math.hypot(dx, dy) || 1, w = lerp(w0, w1, i / (n - 1)) / 2 + 1; for (let k = 0; k < 5; k++) { const d = k === 0 ? -w - 1.5 : k === 1 ? -w : k === 2 ? -w * .25 : k === 3 ? w : w + 1.5; RP[k][i * 2] = q[i * 2] - dy / l * d; RP[k][i * 2 + 1] = q[i * 2 + 1] + dx / l * d; } }
    for (let k = 0; k < 4; k++) R.strip(null, RP[k], RP[k + 1], n, TINT[RC[k]], TINT[RC[k + 1]]); FX.icon(K.ball, q[n * 2 - 2], q[n * 2 - 1], w1 + 3, STEM);
  }
}
const P = {}, BLO = { uv: [0, 0, 1, .72], rot: 0 };   // 꽃 그림에서 잎을 뺀 꽃송이만

// 물뿌리개: 들면 앞으로 기울며 물이 졸졸. 어느 방에나 들고 가서 화분에도, 친구에게도
export class WCan extends Tool {
  constructor(o) { super({ art: 'wcan', w: 116, h: 88, raise: 34, snd: 'clink', z: 567, ...o }); this.acc = 0; }
  use(p, dt) {
    this.holdRot = -.62; this.acc += dt * 58; const c = Math.cos(this.rot), s = Math.sin(this.rot), ox = -this.w * .44, oy = -this.h * .16, x = this.x + ox * c - oy * s, y = this.y - this.h / 2 + ox * s + oy * c; if (this.rot > -.3) { this.acc = Math.min(this.acc, 1); return; }
    while (this.acc > 1) { this.acc--; const k = rnd(-1, 1); drop(x + k * 13, y + k * 9, -70 + k * 34 + clamp(this.vx * .4, -300, 300), 90 + rnd(70), { s: 17 }); } S.keep('wcan', 'rain', .22, 1.3, x);
  }
  onLift() { S.play('clink', { x: this.x, v: .4 }); }
  dragEnd(p, c) { this.holdRot = 0; super.dragEnd(p, c); }
}

export const Plants = {
  L: [],
  // 욕실과 부엌 창가에 하나씩, 물뿌리개는 부엌 창가에
  init() {
    this.L.length = 0; const b = W.P.bath, k = W.P.kit; const sill = (p, x, y, w, X, H) => { W.top({ x0: p.X(x - w), x1: p.X(x + w), y, z: 567, tol: 26, no: t => !!t && t.isFriend }); this.L.push(W.add(new Pot(p, p.id, X, y, H), p)); }; if (b) sill(b, 420, 264, 116, 366, 128); if (k) { sill(k, 880, 226, 100, 834, 96); W.add(new WCan({ x: k.X(932), y: 226, lane: 700 }), k); }
    W.wet = (x, y) => this.wet(x, y); W.on('lift', t => { if (t.potT > 1e8) t.potT = 0; }); W.on('blow', (x, y, d, f) => { for (const q of this.L) if (Math.abs(q.x - x) < 700) q.bv += (d || 1) * 1.6 * (f || 1); });
  },
  // 물방울이 화분이나 잎에 닿았는지(drop이 물어봐요)
  wet(x, y) { for (const q of this.L) { if (Math.abs(x - q.x) > 52) continue; const T = q.top; if (y > T - q.H * q.a * .8 - 6 && y < T + 26) { q.water(); return true; } } return false; },
  ripe(m = 0) { return this.L.filter(q => q.ripe && W.seen(q.x, m)); },
  save() { return this.L.map(q => ({ k: q.key, n: q.id || undefined, g: +q.g.toFixed(2), f: q.fr.map(f => f.on ? 1 : 0).join('') })); },
  // night: 밤이 지났으면 심은 것이 다 자라 있어요. 처음이면 막대사탕 싹과 수박 싹
  load(d, night) {
    const first = { bath: ['lolly', .34], kit: ['melon', .2] }, A = Array.isArray(d) ? d : []; for (const q of this.L) { const s = A.find(o => o && o.k === q.key); if (!s) { q.sow(first[q.key][0], first[q.key][1], true); continue; } const id = !(s.n in {}) && (s.n === 'duck' || FOODS[s.n] || isBomb(s.n) || isToy(s.n)) ? s.n : pick(NAMES), g = typeof s.g === 'number' && isFinite(s.g) ? clamp(s.g, 0, 1) : .3; q.sow(id, night ? 1 : Math.max(.17, g), true); if (!night && g >= 1 && typeof s.f === 'string') q.fr.forEach((f, i) => { if (s.f[i] !== '1') { f.on = false; f.k = 0; f.t = 8 + i * 5; } }); }
  },
};

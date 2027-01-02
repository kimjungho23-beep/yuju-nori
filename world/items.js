// 도구와 장난감. 손에 들고 친구에게 대면 바로 일이 일어나요.
import { W, Thing, Item, clamp, lerp, rnd, pick, chance, smooth, G } from './core/world.js';
import { FX, K } from './core/fx.js';
import { S } from './core/sound.js';
import { V, J } from './core/voice.js';
import { Sky } from './core/sky.js';
import { col } from './core/gl.js';

const P1 = {}, P3 = {};
// 때 밀기: 지운 만큼 때가 돌돌 말려 떨어져서 물을 흐리고, 조금 남으면 남은 얼룩도 다 같이 옅어져요(마지막 하나를 찾아다니지 않게). 지운 양을 돌려줘요
export function scrub(f, u, v, r, a, l, x, y) {
  const k = f.skin, m = k.wipe('paint', u, v, r, a); f.scrT = W.t; if (m < 1e-4) return 0; f.grime = (f.grime || 0) + m;
  if (f.grime > .009) { f.grime = 0; const c = k.lastC || MUD; for (let i = 0; i < 2; i++) FX.add({ k: K.seed, x: x + rnd(-22, 22), y: y + rnd(-12, 12), vx: rnd(-90, 90), vy: rnd(-150, 10), g: 950, s0: rnd(20, 34), s1: 18, asp: .46, life: 1.3, rot: rnd(6), vr: rnd(-7, 7), c: [Math.min(1, c[0] * 1.25), Math.min(1, c[1] * 1.25), Math.min(1, c[2] * 1.25)], fout: .1, fn: q => { const w = q.vy > 60 && W.poolAt(q.x, q.y, q.vy); if (w) { if (w.dye) { w.dye(q.x, q.y + 16, 18, silt(c), .16); w.poke(q.x, 34, 12); } q.life = 0; } } }); }
  if (k.lastM === undefined || W.t - k.lastM > .12) { k.lastM = W.t; const left = f.mud; if (left < .20 && f.mudWas > .12 && !k.melting) { k.thin(.07); if (left < .05) { k.vanish(); FX.sparkle(f.s.cx, f.s.cy, 9, f.w * .55); S.play('sparkle', { x, v: .5 }); f.s.squash(-220); f.shut = .5; } } } return m;
}
const MUD = [.42, .27, .16], SILT = [.78, .60, .38];
export const silt = c => c && Math.max(c[0], c[1], c[2]) > .56 ? c : SILT;   // 진흙이 물에 풀린 색(물감이나 음식 색은 그대로)
// 얹힌 거품 덩이를 손가락 쪽으로 밀고 당기기(뿔·수염·모자 빚기). (u,v) 손가락 자리, (du,dv) 움직인 만큼, r 미치는 폭
export function moveSuds(f, u, v, du, dv, r) {
  const ar = f.skin.ar0, I = f.skin.s.inside; let n = 0; for (const q of f.suds) { const d = ((q.u - u) ** 2 + ((q.v - v) / ar) ** 2) / (r * r); if (d > 4) continue; const k = Math.exp(-d), u0 = q.u, v0 = q.v; q.u = clamp(q.u + du * k, .02, .98); q.v = clamp(q.v + dv * k, -.62, .95); f.skin.offFace(q, q.S); if (q.v > .40 && I[(q.v * 16 | 0) * 16 + (q.u * 16 | 0)] < .2) { q.u = u0; q.v = v0; } if (k > .4) n++; } return n;
}
// 허공에 뜬 덩이를 몸이나 옆 덩이로 다시 붙이기(몸에 닿은 것부터 이어진 것끼리 표시하고, 떨어진 것만 끌어와요)
const OKQ = []; function settle(f) {
  const L = f.suds, k = f.skin, ar = k.ar0; OKQ.length = 0; for (const q of L) if (q.ok = k.onBody(q)) OKQ.push(q); for (let i = 0; i < OKQ.length; i++) { const a = OKQ[i]; for (const q of L) if (!q.ok && Math.hypot(q.u - a.u, (q.v - a.v) / ar) < (q.S + a.S) * .29) { q.ok = true; OKQ.push(q); } }
  if (OKQ.length < L.length) for (const q of L) if (!q.ok) { let b = null, bd = 1e9; for (const a of OKQ) { const d = Math.hypot(q.u - a.u, (q.v - a.v) / ar); if (d < bd) { bd = d; b = a; } } const u = b ? b.u : .5, v = b ? b.v : k.topAt(.5); q.u += (u - q.u) * .3; q.v += (v - q.v) * .3; }
}
// 거품 만지기: 톡하면 뽀글 터지고, 당기면 뿔처럼 늘어나고, 끝까지 당기면 한 움큼 떨어져 손에 들려요(다른 친구 턱에 붙이면 수염)
export class Foamy extends Thing {
  constructor() { super({ w: 1, h: 1, slop: 4, carry: false }); }
  get z() { return this.f ? this.f.z + 1 : 703; } set z(v) { }
  update(dt) { this.sT = (this.sT || 0) - dt; if (this.sT > 0) return; this.sT = .08; for (const f of W.friends) if (f.suds.length > 1 && !f.hide && !(this.ptr && this.ptr.fr === f)) settle(f); }
  // 머리 위로 솟은 거품만 받아요(몸에 닿은 손가락은 친구가 받아요)
  hit(x, y) { this.f = null; for (const f of W.friends) { if (f.hide || f.suds.length < 3 || f.mode === 'held' || Math.abs(f.s.cx - x) > f.w * .8 || this.f && this.f.z > f.z) continue; const u = f.s.inv(x, y, P3); if (u.v > f.skin.topAt(clamp(u.u, .04, .96)) || f.hit(x, y) && u.v > .02) continue; for (const q of f.suds) { const a = f.sudAt(q); if (Math.hypot(a.x - x, a.y - y) < q.s * f.w * .5 + 16) { this.f = f; break; } } } return !!this.f; }
  near(f, x, y, r) { const L = []; for (const q of f.suds) { const a = f.sudAt(q), d = Math.hypot(a.x - x, a.y - y); if (d < r) L.push([d, q]); } return L.sort((a, b) => a[0] - b[0]).map(o => o[1]); }
  down(p) { const f = p.fr = this.f; if (!f) return; f.look = p; f.tchT = W.t; for (const q of this.near(f, p.x, p.y, f.w * .3)) q.s *= .72; S.play('foampop', { x: p.x, v: .45, gap: .08 }); FX.bubbles(p.x, p.y - 10, 2, { life: 1 }); }
  tap(p) { const f = p.fr; if (!f) return; for (const q of this.near(f, p.x, p.y, f.w * .3).slice(0, 2)) f.suds.splice(f.suds.indexOf(q), 1); FX.burst(K.foam, p.x, p.y, 5, { sp: 230, s: 22, s1: 12, g: 500, life: .6 }); f.s.squash(120); f.shut = .4; if (chance(.4)) f.laugh(); }
  dragging(p) {
    const f = p.fr, l = Math.hypot(p.dx, p.dy); if (!f || f.dead || l < .3) return; W.rubbed(); const a = f.s.inv(p.x - p.dx, p.y - p.dy, P1), u = a.u, v = a.v, b = f.s.inv(p.x, p.y, P3); moveSuds(f, u, v, b.u - u, b.v - v, .16); S.keep('hand', 'scrub', clamp(l / 60, .05, .2), 1.5, p.x);
    const C = this.near(f, p.x, p.y, f.w * .9), ar = f.skin.ar0; for (let i = 1; i < C.length && i < 12; i++) { const a = C[i - 1], q = C[i], x = a.u - q.u, y = (a.v - q.v) / ar, d = Math.hypot(x, y), m = (a.S + q.S) * .34; if (d > m) { const k = (d - m) / d * .7; q.u += x * k; q.v += y * ar * k; f.skin.offFace(q, q.S); } }   // 뒤따르는 덩이가 줄줄이 이어져 뿔이 돼요
    const L = this.near(f, p.x, p.y, f.w * .32); if (!L.length || b.v < -.60 || b.u < -.12 || b.u > 1.12) { const G = (L.length ? L : this.near(f, p.x, p.y, f.w * 9)).slice(0, 4); if (!G.length) return; for (const q of G) f.suds.splice(f.suds.indexOf(q), 1); f.s.squash(-200); W.give(p, W.add(new Lump({ x: p.x, y: p.y + 30, n: Math.max(2, G.length) }))); }
  }
  dragEnd(p, cancel) { const f = p.fr; if (!f || f.dead || cancel) return; if (f.suds.some(q => q.v < -.30)) { f.s.squash(-160); f.joy = 1; f.mode !== 'sleep' && f.say('히히, 장난이야!', { again: 14 }) || f.laugh(); W.emit('horn', f); } }
  up(p) { if (p.fr && p.fr.look === p) p.fr.look = null; }
}
// 손에 든 도구: 끝(tipx,tipy)이 닿은 친구에게 apply를 불러요
export class Tool extends Item {
  constructor(o) { super({ bounce: .2, wt: .2, ...o }); this.kind = 'tool'; this.tipx = o.tipx || 0; this.tipy = o.tipy || 0; }
  use(p, dt) {
    const x = this.x + this.tipx, y = this.y - this.h / 2 + this.tipy, l = this.ox === undefined ? 0 : Math.hypot(this.x - this.ox, this.y - this.oy); this.ox = this.x; this.oy = this.y; const f = W.friendAt(x, y); this.on1 = f;
    if (f) { const u = f.s.inv(x, y, P1); if (f.mode === 'sleep' && l > 4) { f.napRub = (f.napRub || 0) + l; if (f.napRub > 500) { f.napRub = 0; f.wake(); } } this.apply(f, u.u, u.v, l, p, dt, x, y); } else if (this.air) this.air(x, y, l, dt);
  }
  dragEnd(p, c) { this.ox = undefined; super.dragEnd(p, c); }
  tick(dt) { if (!this.helping(dt)) this.homing(dt); }
  // 톡하면 스스로 날아가 해 보이고 돌아와요. at(u) 있을 자리, work(dt, u) 하는 동안, each() 한 번이 끝나면, ok() 계속해도 되는지, dur 한 번에 걸리는 초, max 이어서 할 수 있는 만큼. 하는 사이에 또 톡하면 그만큼 더 해요
  help(o) { if (this.held) return false; this.boing(6); const q = this.hp; if (q) { q.n = Math.min(q.n + 1, o.max || 3); return true; } this.hp = { n: 1, u: 0, t: 0, near: false, dur: () => .8, ...o }; return true; }
  helping(dt) {
    const q = this.hp; if (!q) return false; if (this.held || q.ok && !q.ok()) { this.hp = null; return false; }
    const P = q.at(q.u), k = 1 - Math.exp(-(q.near ? 24 : 12) * dt); q.t += dt; this.fixed = true; this.awayT = 0; this.z = 2700; this.x += (P.x - this.x) * k; this.y += (P.y - this.y) * k; this.rot += ((P.rot || 0) - this.rot) * k;
    if (!q.near && (Math.hypot(P.x - this.x, P.y - this.y) < 30 || q.t > 1.2)) q.near = true; if (!q.near) return true;
    q.u += dt; if (q.work) q.work(dt, q.u); if (q.u >= q.dur()) { q.u = q.t = 0; q.near = false; if (--q.n < 1) this.hp = null; if (q.each) q.each(); } return true;
  }
  // 제자리(고리)가 있는 도구는 놓으면 스르르 돌아가고, 없는 도구는 30초쯤 뒤 제자리에 뿅
  homing(dt) {
    if (this.held || this.slot) { this.awayT = 0; return; } const h = this.hook; if (h) { const k = 1 - Math.exp(-9 * dt); this.fixed = true; this.x += (h.x - this.x) * k; this.y += (h.y - this.y) * k; this.rot += ((h.rot || 0) - this.rot) * k; this.z = h.z || 640; return; }
    const q = this.home; if (Math.hypot(this.x - q.x, this.y - q.y) < 90) { this.awayT = 0; return; } this.awayT = (this.awayT || 0) + dt; if (this.awayT > (this.place && W.placeAt(this.x) === this.place ? this.backT || 6 : 30)) { this.awayT = 0; FX.poof(this.x, this.y - this.h / 2, .6); if (this.ins) this.outof(); this.inW = null; this.wasIn = false; this.x = q.x; this.y = q.y - 4; this.lane = this.z = q.lane; this.vx = this.vy = this.rot = this.vr = 0; this.sleep = 0; this.k = .2; FX.poof(q.x, q.y - this.h / 2, .6); S.play('poof', { x: q.x, v: .4 }); }
  }
}

export class Sponge extends Tool {
  constructor(o) { super({ art: 'chars/sponge.webp', w: 104, h: 90, ...o }); }
  apply(f, u, v, l, p, dt, x, y) {
    if (l < .8) return; f.skin.put('foam', u, v, .15, Math.min(.5, l * .020)); const m = scrub(f, u, v, .18, Math.min(.7, l * .034), l, x, y); f.addSuds(u, v, l); S.keep('scrub', 'scrub', clamp(l / 18, .15, .7) * (m ? 1 : .7), clamp((m ? .82 : 1.08) + l / 70 + (p.vx > 0 ? .11 : -.05), .8, 1.4), x); f.scrubbed(l); if (chance(l * .010)) FX.bubbles(x, y - 10, 1, { life: 1.6 }); if (chance(.10)) FX.burst(K.foam, x, y, 1, { sp: 130, s: 18, s1: 10, g: 500, life: .5 }); if (f.ins && f.ins.addFoam && chance(l * .012)) f.ins.addFoam(x, 1, rnd(24, 44)); f.s.wobble(clamp(p.vx * .03, -70, 70));
  }
}
// 샴푸: 친구 위에서 칙칙 짜면 거품 덩이가 얹혀요
export class Shampoo extends Tool {
  constructor(o) { super({ art: 'shampoo', w: 74, h: 114, tipx: -14, tipy: 0, ...o }); this.pt = 0; }
  use(p, dt) { this.pt -= dt; const x = this.x + this.w * .34, y = this.y - this.h; const f = W.friends.find(f => !f.hide && Math.abs(f.s.cx - x) < f.w * .5 && y < f.s.cy + f.h * .3 && f.headY - y < 210); if (this.pt > 0) return; if (f) { this.pt = .24; this.squirt(x, y, f); return; } const b = W.bins.find(b => b.addFoam && !b.off && x > b.x0 && x < b.x1 && y < b.top(x) - 20 && y > b.mouth - 460); if (b) { this.pt = .24; this.squirt(x, y, null, b); } }
  squirt(x, y, f, b) { this.boing(-5); S.play('spit1', { x, v: .5, p: .8 }); FX.add({ k: K.foam, x, y, vx: 60, vy: 120, g: 1500, s0: 16, s1: 30, life: .9, rot: rnd(6), fout: 0, fn: q => { if (b) { if (q.y > b.top(q.x) - 6) { b.addFoam(q.x, 2, 36); b.poke(q.x, 90, 24); S.play('squish', { x: q.x, v: .3, p: 1.3 }); q.life = 0; } return; } if (q.y > f.headY - 6 && !q.done && !f.dead && !f.hide && Math.abs(q.x - f.s.cx) < f.w * .6) { q.done = 1; q.life = .01; const t = f.s.inv(q.x, q.y + 20, {}); f.skin.put('foam', clamp(t.u, .25, .75), .08, .16, .6); for (let i = 0; i < 3; i++) f.addSuds(clamp(t.u + rnd(-.1, .1), .2, .8), .04, 40); S.play('squish', { x: q.x, v: .4, p: 1.3 }); f.s.squash(120); } } }); }
  onTap() { this.boing(-7); const x = this.x + this.w * .3, y = this.y - this.h; S.play('spit1', { x, v: .5, p: .8 }); FX.burst(K.foam, x, y, 5, { sp: 240, an: -.4, wd: .8, s: 26, s1: 20, g: 900, life: .7 }); }
}

// 헹구기: 물이 닿으면 온몸의 거품이 조금씩 씻기고, 거품 덩이가 몸을 타고 흘러내려 물 위에 떠요
function rinse(f, u, v) { f.skin.fade('foam', .0042); if (f.suds.length && chance(.16)) { const q = pick(f.suds); q.S -= .07; if (q.S < .08) f.suds.splice(f.suds.indexOf(q), 1); } if (!chance(.14) || f.foam < .06) return; const a = f.s.at(clamp(u + rnd(-.16, .16), .1, .9), clamp(v + rnd(0, .25), .05, .9), P3); FX.add({ k: K.foam, x: a.x, y: a.y, vx: f.s.vcx * .3 + rnd(-14, 14), vy: 70, g: 240, s0: rnd(18, 32), s1: 14, life: 1.5, fout: .15, rot: rnd(6), fn: q => { const w = W.poolAt(q.x, q.y, q.vy); if (w) { if (w.addFoam && chance(.3)) w.addFoam(q.x, 1, 22); q.life = 0; } } }); }
// 물방울 하나: 친구·물·바닥에 닿으면 저마다 다르게 튀어요
export function drop(x, y, vx, vy, o = {}) {
  FX.add({ k: K.drop, x, y, vx, vy, g: 1500, s0: o.s || 21, s1: o.s || 19, life: 1.3, aim: true, c: o.c || [.55, .84, 1], a: .92, fout: .05, fn: (q, dt) => {
    q.n = (q.n || 0) + 1; if (q.n < 3) return; const f = (q.n & 1) ? W.friendAt(q.x, q.y, o.no) : null; if (f && !(f.slot && f.slot.shield)) { const u = f.s.inv(q.x, q.y, P1); f.showered(u.u, u.v, o.p || 1, o.c); if (f.skin.on.foam || f.suds.length) rinse(f, u.u, u.v); FX.add({ k: K.drop, x: q.x, y: q.y, vx: rnd(-150, 150), vy: rnd(-190, -40), g: 1400, s0: 9, s1: 5, life: .3, c: q.c, a: .8 }); q.life = 0; return; }
    if (W.wet && q.vy > 0 && W.wet(q.x, q.y)) { FX.add({ k: K.drop, x: q.x, y: q.y, vx: rnd(-120, 120), vy: rnd(-160, -40), g: 1400, s0: 8, s1: 4, life: .28, c: q.c, a: .8 }); q.life = 0; return; }   // 창가 화분(plants.js)
    const w = W.poolAt(q.x, q.y, q.vy); if (w) { w.poke && w.poke(q.x, 26, 10); if (o.c && w.dye) w.dye(q.x, q.y + 12, 16, o.c, .05); if (chance(.3)) FX.add({ k: K.ring, x: q.x, y: w.top(q.x), s0: 6, s1: 34, life: .3, a: .5, asp: .3 }); q.life = 0; return; }
    const p = W.placeAt(q.x), fl = o.floor || (p.band[0] + p.band[1]) / 2; if (q.y > fl) { if (chance(.35)) FX.add({ k: K.ring, x: q.x, y: fl, s0: 5, s1: 30, life: .28, a: .45, asp: .3 }); W.emit('wetfloor', q.x, fl, p); q.life = 0; }
  } });
}
// 친구 몸에 가리지 않은 자리인지(친구 뒤에 걸린 물건도 보이는 만큼은 그대로 잡히게)
export const bare = (x, y) => { for (const f of W.friends) { if (f.hide || !f.skin.s.inside) continue; const u = f.s.inv(x, y, P3); if (u.u > 0 && u.u < 1 && u.v > 0 && u.v < 1 && f.skin.s.inside[(u.v * 16 | 0) * 16 + (u.u * 16 | 0)] > .3) return false; } return true; };
// 샤워기: 들면 바로 물이 나오고, 놓으면 고리로 돌아가요
export class Shower extends Tool {
  constructor(o) { super({ art: 'showerh', w: 112, h: 123, ...o }); this.hot = 0; }
  use(p, dt) { this.hot += (1 - this.hot) * Math.min(1, dt * 8); this.acc = (this.acc || 0) + dt * 110; const x = this.x + 16, y = this.y - this.h * .62, a = clamp(this.vx * .0012, -.7, .7); while (this.acc > 1) { this.acc--; const k = rnd(-1, 1); drop(x + k * 26 * Math.cos(this.rot), y + 10 + k * 26 * Math.sin(this.rot), k * 105 + a * 420, 330 + rnd(90)); } S.keep('shower', 'rain', .40, W.friendAt(x, y + 90) ? 1.55 : 1.8, x); if (chance(dt * 5)) FX.steam(x, y + 90, .8); }
  hit(x, y) { return super.hit(x, y) && (bare(x, y) ? 140 : true); }
  onLift() { S.play('click', { x: this.x, p: .9 }); }
  tick(dt) { this.homing(dt); if (!this.held) this.hot = 0; }
  draw(R) { if (this.hose) { FX.icon(K.ball, this.hose.x, this.hose.y, 36, [.80, .86, .93]); this.drawHose(R); } super.draw(R); }
  drawHose(R) { const w = this.hose, x1 = this.x - this.w * .30 * Math.cos(this.rot) , y1 = this.y - this.h * .10, n = 18, q = Shower.q || (Shower.q = new Float32Array(64)), sag = Math.max(40, 190 - Math.hypot(x1 - w.x, y1 - w.y) * .45); for (let i = 0; i < n; i++) { const t = i / (n - 1); q[i * 2] = lerp(w.x, x1, t); q[i * 2 + 1] = lerp(w.y, y1, t) + Math.sin(t * Math.PI) * sag * (.55 + .45 * t); } R.line(q, n, 15, col(.55, .62, .72)); for (let i = 0; i < n; i++) q[i * 2 + 1] -= 2; R.line(q, n, 9, col(.80, .86, .93)); }
}
// 드라이어: 들면 따뜻한 바람이 솔솔. 가까운 친구 쪽으로 저절로 돌아서고, 톡하면 스스로 날아가 말려 주고 와요. 그림은 왼쪽이 바람 구멍
export class Dryer extends Tool {
  constructor(o) { super({ art: 'chars/ba_dryer.webp', w: 120, h: 125, ...o }); this.hot = 0; }
  get dir() { return this.flip ? 1 : -1; }
  hit(x, y) { return super.hit(x, y) && (bare(x, y) ? 140 : true); }
  // 말려 줄 친구: 가장 가까운 친구. 말려 달라고 부탁한 친구가 있으면 그 친구부터
  who() { const a = W.ask; if (a && a.uses(this) && a.star && !a.star.held && Math.abs(a.star.s.cx - this.x) < 640) return a.star; let b = null, bd = 520; for (const f of W.friends) { if (f.hide || f.held) continue; const d = Math.hypot(f.s.cx - this.x, (f.s.cy - this.y + this.h * .6) * 1.3); if (d < bd) { bd = d; b = f; } } return b; }
  gust(dt, f, pw = 1) {
    this.hot = W.t; const d = this.dir, x = this.x + d * this.w * .42, y = this.y - this.h * .66; blow(x, y, d, pw, dt, f); S.keep('dryer', 'wind', .2 * pw + .2, 1.3, x); this.kv += rnd(-14, 14) * dt * 10;
    if (chance(dt * 20)) FX.add({ k: K.streak, x: x + d * 24, y: y + rnd(-24, 24), vx: d * rnd(420, 640), vy: rnd(-40, 40), rot: Math.PI / 2, s0: 36, s1: 110, life: .42, c: [1, .84, .58], a: .55, fout: .6 }); if (chance(dt * 6)) FX.steam(x + d * rnd(60, 150), y, .8);
    if (!f) return; f.blown(d, .4 * pw, dt); if (f.skin.much('wet') > .05 && chance(dt * 26)) { const q = f.s.at(rnd(.15, .85), rnd(.1, .8), P1); FX.add({ k: K.drop, x: q.x, y: q.y, vx: d * rnd(160, 460), vy: rnd(-260, -20), g: 1100, s0: 14, s1: 6, life: .55, c: [.8, .93, 1], a: .9, aim: true }); }
  }
  use(p, dt) { const f = this.who(); if (f) { const d = f.s.cx - this.x; if (Math.abs(d) > 46) this.flip = d > 0; } const on = f && Math.abs(f.s.cy - this.y + this.h * .6) < f.h * .8 && Math.abs(f.s.cx - this.x) < f.w * .5 + 260 ? f : null; this.on1 = on; if (on) W.towT = W.t + .5; this.gust(dt, on, W.ask && W.ask.uses(this) ? .35 : 1); }   // 말리는 동안은 젖은 친구가 털지 않고 기다려요
  onLift() { S.play('click', { x: this.x, p: .9 }); }
  // 친구 옆에 떠서 얼굴부터 배까지 살랑살랑
  beside(f, u) { const s = (this.hook ? this.hook.x : this.x) >= f.s.cx ? 1 : -1; this.flip = s < 0; return { x: f.s.cx + s * (f.w * .5 + 118), y: f.s.cy + this.h * .5 + Math.sin(u * 7) * f.h * .16, rot: Math.sin(u * 7) * .12 }; }
  dry(f, o) { S.play('click', { x: this.x, p: .9 }); return this.help({ ok: () => !f.dead && !f.hide && f.mode !== 'held', at: u => this.beside(f, u), work: dt => { W.towT = W.t + .5; this.gust(dt, f, o.pw || .6); }, ...o }); }
  onTap() { if (W.ask && W.ask.uses(this)) return; const f = this.who(); if (f) this.dry(f, { dur: () => 1.3 }); }
  tick(dt) { super.tick(dt); if (!this.held && !this.hp && Math.abs(this.x - (this.hook ? this.hook.x : this.x)) < 40) this.flip = false; }
}
export class Towel extends Tool {
  constructor(o) { super({ art: 'chars/ba_towel.webp', w: 132, h: 94, raise: 30, ...o }); }
  use(p, dt) { W.towT = W.t + .5; super.use(p, dt); }   // 수건을 든 동안은 젖은 친구가 털지 않고 기다려요
  apply(f, u, v, l, p, dt, x, y) { if (l < .8) return; f.skin.wipe('wet', u, v, .24, Math.min(.8, l * .05)); f.skin.wipe('foam', u, v, .22, Math.min(.6, l * .035)); f.skin.wipe('snow', u, v, .22, .4); scrub(f, u, v, .16, Math.min(.18, l * .010), l, x, y); f.washSuds(u, v, .2); S.keep('towel', 'towel', clamp(l / 18, .12, .7), clamp(.9 + l / 90, .9, 1.25), x); f.dried(l, dt); f.s.wobble(clamp(p.vx * .035, -80, 80)); }
}
// 칫솔: 솔(왼쪽 끝)이 이에 닿으면 치카치카. 다른 곳을 문지르면 간질간질
export class Brush extends Tool {
  constructor(o) { super({ art: 'tbrush', w: 158, h: 52, tipx: -58, tipy: -8, snd: 'clink', ...o }); }
  // 가글할 차례에 컵 곁에 있으면 칫솔 자리도 컵이 받아요(겹친 칫솔이 먼저 잡혀 가글이 막히지 않게)
  under() { const a = W.ask, c = this.cup; return !!(c && a && !this.held && a.uses(c) && Math.hypot(c.x - this.x, c.y - this.y) < 130); }
  hit(x, y) { return this.under() ? false : this.box(x, y); }
  box(x, y) { const c = Math.cos(this.rot), s = Math.sin(this.rot), dx = x - this.x, dy = y - this.y + this.h / 2, u = dx * c + dy * s, v = dy * c - dx * s; return Math.abs(u) < this.w / 2 + 14 && Math.abs(v) < this.h / 2 + 22 ? W.ask && W.ask.uses(this) && bare(x, y) ? 140 : 6 : false; }
  use(p, dt) { const f = W.friends.find(f => f.teeth && Math.hypot(f.s.cx - this.x, f.s.cy - f.h * .15 - this.y) < f.h * .75); if (f) f.look = p; super.use(p, dt); }
  apply(f, u, v, l, p, dt, x, y) { if (l < .5) return; if (f.teeth && this.rubTeeth(f, u, v, l, { x, y })) return; S.keep('teeth', 'scrub', clamp(l / 20, .1, .4), 1.5, x); f.skin.wipe('paint', u, v, .06, Math.min(.4, l * .02)); f.rubA += l; if (f.rubA > 420) { f.rubA = 0; f.tickle(); } }
}
// 떠낸 거품 한 움큼: 머리에 얹으면 모자, 턱에 붙이면 수염, 바닥에 두면 스르르 꺼져요
export class Lump extends Item {
  constructor(o) { super({ w: 104, h: 80, wt: .05, bounce: 0, n: 3, ...o }); this.kind = 'lump'; this.sized = true; this.bl = Array.from({ length: 4 + this.n * 2 }, (_, i) => ({ x: rnd(-.36, .36), y: -rnd(.1, .8), s: rnd(.42, .72), r: rnd(6), o: rnd(6) })); this.left = 7; }
  paint(R) { const k = this.k * Math.min(1, this.left * 1.5), w = this.w * (.62 + this.n * .11); for (const b of this.bl) FX.icon(K.foam, this.x + b.x * w * (2 - k) - this.vx * .012 * b.y, this.y + b.y * this.h * k, b.s * w * (.95 + .05 * Math.sin(W.t * 3 + b.o)) * k, [1, 1, 1], .98, b.r); }
  onLift() { S.play('foampop', { x: this.x, v: .6 }); S.play('squish', { x: this.x, v: .4, p: 1.3 }); }
  tick(dt) { if (this.held) { this.left = 7; if (chance(dt * 3)) FX.bubbles(this.x, this.y - 40, 1, { life: 1 }); return; } if (this.on) { this.left -= dt * 2.2; if (this.left <= 0) W.remove(this); } }
  into(b) { if (b.addFoam) { b.addFoam(this.x, this.n, 40); b.poke(this.x, 160, 40); S.play('foampop', { x: this.x, v: .5 }); W.remove(this); } else super.into(b); }
  onDrop() { const f = W.friendAt(this.x, this.y - 36) || W.friendAt(this.x, this.y); if (!f) return false; const u = f.s.inv(this.x, this.y - 30, P1), m = f.m.an.m, n = this.n; if (u.v < .30) { const c = lerp(u.u, .5, .35), t = Math.min(.3, f.skin.topAt(c)); for (let i = 0; i < n; i++) f.lump(c + rnd(-.05, .05), t + .02 - i * .062, .32 - i * .035); } else if (Math.abs(u.u - m[0]) < .24 && u.v > m[1] - .06 && u.v < m[1] + .28) for (let i = 0; i < n + 3; i++) { const a = (.10 + .80 * i / (n + 2)) * Math.PI, F = f.skin.fz || { u: m[0], v: m[1], a: .16, b: .08 }; f.lump(F.u + Math.cos(a) * (F.a * .82 + .05), F.v + Math.sin(a) * (F.b + .05), .23); } else for (let i = 0; i < n; i++) f.lump(clamp(u.u + rnd(-.1, .1), .1, .9), clamp(u.v + rnd(-.06, .06), .05, .95), .24); f.skin.put('foam', clamp(u.u, .15, .85), clamp(u.v, .05, .9), .16, .6); if (f.mode === 'sleep') { f.s.squash(90); S.play('snort', { x: this.x, v: .12, p: f.low * 1.2, gap: .3 }); W.remove(this); W.emit('lump', f); return true; } f.s.squash(200); S.play('squish', { x: this.x, v: .5, p: 1.2 }); f.beard && u.v >= .3 ? f.say('히히, 장난이야!', { again: 3 }) || f.laugh() : f.laugh(true); W.remove(this); W.emit('lump', f); return true; }
}
// 바람 한 줄기: dir ±1, power 1쯤. 친구·물건·방울·김서림이 모두 느껴요
export function blow(x, y, dir, power, dt, own) {
  if (!(power > .01)) return;
  if (chance(dt * 26)) FX.add({ k: K.streak, x: x + dir * 20, y: y + rnd(-26, 26), vx: dir * rnd(620, 900) * power, vy: rnd(-30, 30), rot: Math.PI / 2, s0: 40, s1: 90, life: .34, c: [1, 1, 1], a: .30, fout: .6 });
  for (const f of W.friends) { if (f === own || f.hide || f.held) continue; const d = (f.s.cx - x) * dir; if (d < -20 || d > 430 * power || Math.abs(f.s.cy - y) > f.h * .7) continue; const k = (1 - d / (450 * power)) * power; f.blown(dir, k, dt, y); }
  for (const t of W.things) { if (t.isFriend || t.held || !t.shove || t.slot) continue; const d = (t.x - x) * dir; if (d > 0 && d < 430 * power && Math.abs(t.y - t.h / 2 - y) < 130) t.shove(dir, dir * 900 * dt * (1 - d / 450) * power / (.4 + (t.wt || .3))); } W.emit('wind', x, y, dir, power, dt);
}

// ---------- 비눗방울 ----------
let bubT = null; const bubbles = [];
W.after(2, () => bubbleTex());   // 비눗방울 그림은 미리 그려 둬요(처음 부는 순간에 그리면 멈칫해요)
function bubbleTex() { if (bubT) return bubT; const s = 256, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d'); g.translate(s / 2, s / 2); let q = g.createRadialGradient(0, 0, 70, 0, 0, 124); q.addColorStop(0, 'rgba(255,255,255,.03)'); q.addColorStop(.62, 'rgba(190,235,255,.12)'); q.addColorStop(.82, 'rgba(255,190,240,.34)'); q.addColorStop(.92, 'rgba(180,255,230,.55)'); q.addColorStop(.975, 'rgba(255,255,255,.85)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, 124, 0, 7); g.fill(); g.globalCompositeOperation = 'lighter'; const h = (x, y, r, a, c) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c.replace('A', a)); q.addColorStop(1, c.replace('A', 0)); g.fillStyle = q; g.beginPath(); g.arc(0, 0, 122, 0, 7); g.fill(); }; h(-50, 60, 90, .35, 'rgba(255,170,230,A)'); h(70, -40, 90, .32, 'rgba(150,210,255,A)'); h(10, 90, 60, .25, 'rgba(255,240,150,A)'); g.lineCap = 'round'; g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 15; g.beginPath(); g.arc(0, 0, 92, 3.55, 4.35); g.stroke(); g.beginPath(); g.arc(0, 0, 92, 4.62, 4.72); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 8; g.beginPath(); g.arc(0, 0, 96, .5, 1.15); g.stroke(); bubT = W.R.fromSource(c, { mip: true }); return bubT; }
export class Bubble extends Thing {
  constructor(x, y, r, vx = 0, vy = 0) { super({ x, y, r, vx, vy, w: r * 2, h: r * 2 }); this.R = r; this.r = r * .25; this.z = 2900; this.p = rnd(6.28); this.life = rnd(12, 22); this.slop = 1e9; this.q = 0; this.qv = 0; bubbles.push(this); if (bubbles.length > 40) bubbles[0].pop(true); }
  free() { const i = bubbles.indexOf(this); if (i >= 0) bubbles.splice(i, 1); }
  hit(x, y) { return Math.hypot(x - this.x, y - this.y) < Math.max(this.r, 34) + 10; }
  down() { this.pop(); }
  tap() { }
  pop(quiet) {
    if (this.dead) return; const f = this.in; W.remove(this); if (!quiet) { const inBath = W.placeAt(this.x).id === 'bath'; S.play('bubpop', { x: this.x, v: .75, p: clamp(1.15 - this.r / 200, .72, 1.22), combo: 'bub', rev: inBath ? .22 : 0 }); FX.burst(K.drop, this.x, this.y, 8 + this.r / 10 | 0, { sp: 160 + this.r * 2, s: 10, s1: 4, g: 500, life: .4, c: [.85, .95, 1] }); FX.ring(this.x, this.y, this.r * 2.5, [1, 1, 1], .25, .6); FX.sparkle(this.x, this.y, 3, this.r); W.emit('bubpop', this); }
    this.in = null; if (f && f.inBub === this) { f.inBub = null; f.s.grav = G; if (f.mode !== 'bubble') return; f.mode = 'free'; f.z = f.lane; f.flew = true; f.mouthTo = 1; S.play('whee', { x: f.x, v: .4, p: .8 }); }
    for (const b of bubbles.slice()) if (b !== this && !quiet && Math.hypot(b.x - this.x, b.y - this.y) < b.r + this.r + 8) W.after(rnd(.05, .13), () => b.pop(), b);
  }
  capture(f) { this.in = f; f.leave && f.slot && f.leave(); f.mode = 'bubble'; f.inBub = this; f.act = null; f.s.grav = 0; this.R = Math.max(this.R, f.h * .60); this.life = 14; S.play('blowbub', { x: this.x }); f.laugh(); W.emit('bubcatch', f); }
  update(dt) {
    this.life -= dt; if (this.life < 0) { this.pop(); return; } this.r += (this.R - this.r) * Math.min(1, dt * 6); this.p += dt; this.qv += -this.q * 90 * dt; this.qv *= Math.exp(-2.2 * dt); this.q += this.qv * dt; const f = this.in, big = this.r / 60;
    const up = f ? -34 : -18 - 14 / (.6 + big); this.vx += (Math.sin(this.p * 1.1) * 16 + Sky.wind * (W.placeAt(this.x).out ? 1 : .15) - this.vx) * Math.min(1, dt * 1.3); this.vy += ((this.y < (f ? 260 : 120) ? 6 : up) - this.vy) * Math.min(1, dt * 1.6); this.x += this.vx * dt; this.y += this.vy * dt; if (f && this.y < this.r + 14) this.y += (this.r + 14 - this.y) * Math.min(1, dt * 14); if (this.x < this.r) { this.x = this.r; this.vx = Math.abs(this.vx); } if (this.x > W.len - this.r) { this.x = W.len - this.r; this.vx = -Math.abs(this.vx); } if (this.y < -this.r * 1.5) { this.pop(true); return; }
    if (f) { if (f.dead || f.mode !== 'bubble') { this.pop(); return; } const s = f.s; s.setV(lerp(s.vcx, (this.x - s.cx) * 9 + this.vx, .35), lerp(s.vcy, (this.y - s.cy) * 9 + this.vy, .35)); f.z = 2890; }
    else if (this.r > 40) for (const f of W.friends) { if (f.mode !== 'free' || f.hide || f.ins || f.far || f.c.wt > 2.8 && this.R < 90) continue; if (Math.hypot(f.s.cx - this.x, f.s.cy - this.y) < this.r + f.w * .30 && this.R > 44) { this.capture(f); break; } }
    for (const b of bubbles) { if (b === this) continue; const dx = b.x - this.x, dy = b.y - this.y, d = Math.hypot(dx, dy) || 1, m = b.r + this.r; if (d < m) { const k = (m - d) / d * .5; this.x -= dx * k * .5; this.y -= dy * k * .5; b.x += dx * k * .5; b.y += dy * k * .5; this.qv += .5; } }
  }
  shove(dx, v) { this.vx += v * 1.6; this.qv += .8 * Math.min(1, Math.abs(v) / 20); }
  draw(R) { const q = this.q * .22 + Math.sin(this.p * 2.4) * .025, a = Math.min(1, this.life * 1.5); R.spr(bubbleTex(), this.x, this.y, this.r * 2.06 * (1 + q), this.r * 2.06 * (1 - q), { rot: Math.sin(this.p * .6) * .25, c: col(1, 1, 1, a) }); }
}
export const bubbleCount = () => bubbles.length;
// 방울 채: 휘두르면 방울이 줄줄. 천천히 움직이면 커다란 방울
export class Wand extends Tool {
  constructor(o) { super({ art: 'chars/bb_wand.webp', w: 62, h: 117, raise: 40, ...o }); this.bt = 0; }
  use(p, dt) { const v = Math.hypot(this.vx, this.vy), x = this.x + Math.sin(this.rot) * this.h * .7, y = this.y - this.h * .76; this.bt -= dt * clamp(v / 300, 0, 3); this.hold1 = v < 60 ? (this.hold1 || 0) + dt : 0; if (this.bt <= 0 && v > 90) { this.bt = .28; const big = v < 420; const b = W.add(new Bubble(x, y, big ? rnd(46, 88) : rnd(18, 44), this.vx * .35, this.vy * .3)); b.life += 4; S.play('blowbub', { x, v: .35, p: clamp(1.5 - b.R / 110, .7, 1.5), gap: .09 }); } if (this.hold1 > .5) { this.grow1 = (this.grow1 || 0) + dt; if (!this.b || this.b.dead) { this.b = W.add(new Bubble(x, y, 20)); this.b.R = 20; } this.b.x = x; this.b.y = y - this.b.r * .6; this.b.vx = this.b.vy = 0; this.b.R = Math.min(150, this.b.R + dt * 52); this.b.life = 16; if (this.b.R >= 150) this.b = null; } else this.b = null; }
  dragEnd(p, c) { this.b = null; this.hold1 = this.grow1 = 0; super.dragEnd(p, c); }
}

// ---------- 물놀이 장난감 ----------
export class Duck extends Item { constructor(o) { super({ art: 'chars/duck.webp', w: 96, h: 92, wt: .15, bounce: .45, snd: 'squeak', ...o }); this.kind = 'toy'; } down() { this.boing(-7); } onTap() { S.play('squeak', { x: this.x }); this.boing(-8); FX.hearts(this.x, this.y - this.h, 1); if (this.inW && this.inW.poke) this.inW.poke(this.x, 120, 40); } onLift() { S.play('squeak', { x: this.x, v: .5, p: 1.1 }); } }
export class Boat extends Item { constructor(o) { super({ art: 'chars/ba_boat.webp', w: 136, h: 118, wt: .3, ...o }); this.top = W.top({ own: this, x0: 0, x1: 0, fy: () => this.y - this.h * .30, z: 700, tol: 20, live: true }); } tick(dt) { this.top.x0 = this.x - this.w * .38; this.top.x1 = this.x + this.w * .1; this.top.z = this.z; this.top.vx = this.vx; this.top.off = this.held; } free() { W.untop(this.top); } onTap() { S.play('toot', { x: this.x, v: .5, p: 1.3 }); if (this.inW) this.vx += chance(.5) ? 260 : -260; } }
export class Squirt extends Item { constructor(o) { super({ art: 'chars/ba_whale.webp', w: 118, h: 76, wt: .3, ...o }); } onTap() { const x = this.x + 2, y = this.y - this.h * .92; S.play('spout', { x }); this.boing(-9); for (let i = 0; i < 24; i++) W.after(i * .024, () => { drop(this.x + 2, this.y - this.h, rnd(-150, 150), -rnd(620, 860), { s: 15 }); }, this); W.emit('spout', x, y, this); } }
// 입욕제: 물에 넣으면 보글보글 녹으면서 물 색이 바뀌어요
export class Bomb extends Item {
  constructor(o) { super({ w: 78, h: 78, r: 36, roll: true, floats: true, wt: .3, bounce: .4, ...o }); this.kind = 'bomb'; this.w0 = this.w; this.left = 1; this.sinkK = .75; }
  tick(dt) { const w = this.inW; if (w && w.dye && !this.held) { this.left -= dt / 3.6; w.dye(this.x + rnd(-70, 70), this.y - this.h * .4 + rnd(-10, 40), 44, this.dyeC, dt * 5); w.stir(this.x, this.y, rnd(-900, 900), rnd(-300, 200), 70); this.vx += rnd(-1400, 1400) * dt; S.keep('fizz', 'fizz', .34, 1, this.x); if (chance(dt * 30)) FX.add({ k: K.bubble, x: this.x + rnd(-24, 24), y: this.y - rnd(this.h), vy: -90, g: -120, s0: 6, s1: 15, life: .5, c: this.dyeC.map(v => .5 + v * .5), wob: 8 }); this.vr += rnd(-6, 6) * dt * 10; const k = Math.sqrt(Math.max(0, this.left)); this.w = this.h = this.w0 * (.25 + .75 * k); this.r = this.w * .46; this.sized = true; if (this.left <= 0) { FX.sparkle(this.x, this.y - 10, 8, 40); S.play('sparkle', { x: this.x, v: .6 }); W.emit('bombdone', this); this.back(); } } }
  // 다 녹으면 잠시 뒤 선반에 새것이 뿅
  back() { this.hide = true; this.ins = null; this.inW = null; const h = this.home; W.after(4, () => { this.left = 1; this.w = this.h = this.w0; this.r = 36; this.x = h.x; this.y = h.y; this.lane = this.z = h.lane; this.rot = this.vr = this.vx = this.vy = 0; this.hide = false; this.k = .2; this.sleep = 0; FX.poof(this.x, this.y - 30, .6); }, this); }
}

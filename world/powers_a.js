// 친구 열셋의 '그 친구만의 재주': 유주 토끼 강아지 고양이 곰 판다 코끼리 돼지 병아리 양 사자 호랑이 원숭이
//  - 큰 몸짓은 '한 판'(act)으로 해요. 손에 들리거나 자리가 바뀌면 바로 그만두고, 바꿔 둔 값은 모두 되돌려요.
//  - 몸을 늘이고 줄이는 것은 q.tx(가로)·q.ty(세로)에 곱해 두면 부드럽게 따라가고, 안 적으면 저절로 1로 돌아와요.
//  - 매달리거나 올라타는 것은 이름 없는 자리(f.put)에 앉힌 것으로 쳐서, 손으로 떼면 저절로 풀려요.
import { W, Thing, Item, clamp, lerp, rnd, chance, smooth, G } from './core/world.js';
import { POW } from './core/friend.js';
import { Soft, N, NX } from './core/soft.js';
import { FX, K } from './core/fx.js';
import { S } from './core/sound.js';
import { Glass } from './core/glass.js';
import { col } from './core/gl.js';
import { drop, blow } from './items.js';
import { warp, lv, snd } from './powers_b.js';

const TAU = Math.PI * 2, P1 = {}, P2 = {}, P3 = {}, ST = {}, HONEY = [1, .74, .16];
const TX = {}, art = n => TX[n] || (TX[n] = W.tex(n));
// 그림 한 장(그릴 때마다 새 물건을 만들지 않게 옵션 하나를 돌려써요)
const RO = { ax: .5, ay: .5, rot: 0, uv: undefined }, spr = (R, t, x, y, w, h, rot = 0, ax = .5, ay = .5, uv) => { RO.ax = ax; RO.ay = ay; RO.rot = rot; RO.uv = uv; R.spr(t, x, y, w, h, RO); };
const Q = f => f.pw || (f.pw = { a: null, kx: 1, ky: 1, tx: 1, ty: 1 });

// ================= 한 판 =================
// o: { dur 길이(초), shy 손이 닿으면 그만, move 각도·무게를 건드림, on(f,a), tick(f,dt,a,q)→true면 끝, end(f,a,q) 되돌리기 }
function act(f, name, o) { halt(f); const a = { name, t: 0, n: 0, dur: 3, ...o }; Q(f).a = a; f.act = null; a.mode = f.mode; a.slot = f.slot; if (a.on) a.on(f, a, f.pw); a.mode = f.mode; a.slot = f.slot; return a; }
function halt(f) { const q = Q(f), a = q.a; if (!a) return; q.a = null; if (a.sl && f.slot === a.sl) f.leave(); if (a.move) upright(f); if (a.end) a.end(f, a, q); }
function run(f, dt, q) {
  const a = q.a; if (!a) return; if (f.mode !== a.mode || f.slot !== a.slot || a.shy && f.ptr) { halt(f); return; }
  if (a.sea) { const s = f.s, m = f.w * .34; if (s.cx < m || s.cx > W.len - m) { s.cx = clamp(s.cx, m, W.len - m); s.vcx *= -.4; } }   // 떠 있는 동안에는 벽이 없어서 여기서 막아요
  a.t += dt; if (f.mode === 'free') { f.act = null; if (f.tNext < .8) f.tNext = .8; } if ((a.tick && a.tick(f, dt, a, q) === true || a.t >= a.dur) && q.a === a) halt(f);
}
// 판을 하는 동안 선반이나 남의 머리, 욕조에 걸리지 않게 설 바닥을 y로 정해 두기(판이 끝나면 풀려요)
function sail(f, a, y, z = y) { const d = f.s.want; a.sl = { z, solo: true, pad: 0, put(t) { t.seat = { x: 0, y, floor: y }; } }; if (f.slot) f.leave(); f.lane = y; f.put(a.sl); a.sea = true; f.s.want = d; a.mode = f.mode; a.slot = f.slot; }
// 각도·무게·미끄러움을 보통으로(누운 자리면 누운 채로)
function upright(f) { const s = f.s; s.want = f.seat && f.seat.lean || 0; s.right = f.inW ? 1.6 : 1; if (f.mode !== 'bubble') s.grav = G; f.slip = false; }
const doing = (f, n) => { const a = f.pw && f.pw.a; return !!a && (!n || a.name === n); };
// 욕조 장기(맨 아래에서 채워요): 물에 떠 있을 때 세 번째 톡마다, 가끔은 스스로. 씻기는 손이 가까이 있으면 얌전히 기다려요
const TUB = {}; let tubT = 0;
function tub(f) {
  const w = f.inW; if (!TUB[f.id] || !w || !w.surf || !w.poke || w.off || f.seat || f.ptr || f.curled || f.teeth || f.glass || f.mode === 'held' || f.mode === 'bubble' || f.mode === 'sleep' || doing(f)) return false;
  tubT = W.t + 7; f.pw.bT = rnd(15, 26); TUB[f.id](f, f.pw, w); return true;
}
function tubTick(f, q, dt) {
  if (!f.inW) { q.bT = undefined; return; } if ((q.bT = (q.bT === undefined ? rnd(5, 10) : q.bT) - dt) > 0) return; q.bT = 1.5; if (f.pausedMind || tubT > W.t || !W.seen(f.s.cx, -60)) return;
  for (const p of W.ptr.values()) if (Math.abs(p.x - f.s.cx) < 330) return; tub(f);
}
// 재주 등록: 판 돌리기, 잡히면 그만두기, 몸 늘이기는 모두 함께 써요. init: 처음 한 번, sit: 자리에 앉아 있을 때의 장기
function give(id, o) {
  POW[id] = {
    ...o, picked(f, p) { halt(f); if (o.picked) o.picked(f, p, Q(f)); },
    tap(f, z, p, n) { return n % 3 === 0 && tub(f) || !!(o.tap && o.tap(f, z, p, n)); },
    // 물속 높이 맞추기: 판이 a.dep을 정해 두면 몸 가운데를 물낯에서 그만큼(키의 비율, +면 아래) 붙들어요
    water(f, w, h) { const a = Q(f).a; if (a && a.dep !== undefined && w.surf) { const s = f.s; s.vcy += ((w.surf(s.cx) + a.dep * f.h - s.cy) * 130 - s.vcy * 17) * h; } if (o.water) o.water(f, w, h); },
    update(f, dt) { const q = Q(f), P = f.s.pose, k = 1 - Math.exp(-dt * 24); if (!q.go) { q.go = true; if (o.init) o.init(f, q); } q.tx = q.ty = 1; run(f, dt, q); if (o.update) o.update(f, dt, q); if (TUB[id]) tubTick(f, q, dt); q.kx += (q.tx - q.kx) * k; q.ky += (q.ty - q.ky) * k; P.sx *= q.kx; P.sy *= q.ky; },
    idle(f) { if (doing(f) || f.ptr || f.mode === 'bubble' || f.mode === 'sleep' || f.glass || f.teeth) return; if (f.slot || f.mode !== 'free') { if (tub(f)) return; if (o.sit) o.sit(f, Q(f)); else cheer(f); } else if (f.air < .1) o.idle(f, Q(f)); },
    under(f, R) { if (f.glass) halt(f); if (o.under) o.under(f, R, Q(f)); }, draw(f, R) { if (o.draw) o.draw(f, R, Q(f)); },
  };
}

// ================= 함께 쓰는 것 =================
const on = (f, p, k, r) => { const a = f.pt(k, P1); return Math.hypot(p.x - a.x, p.y - a.y) < r * f.h; };          // 손가락이 몸 자리 k 가까이인지(r은 키의 비율)
const easy = o => o.mode === 'free' && !o.slot && !o.ptr && !o.hide && !o.ins && !o.inW && !o.pausedMind && o.air < .1 && !doing(o) && !o.has('pw') && !o.has('ride') && !o.teeth;   // 지금 불러도 되는 친구
function pal(f, r = 500, ok = easy) { let b = null, d = r; for (const o of W.friends) { if (o === f || o.hide || o.glass || o.dead) continue; const q = Math.abs(o.s.cx - f.s.cx); if (q < d && (!ok || ok(o))) { d = q; b = o; } } return b; }
// 맨손으로 문지르는 중이면 이번 장면에 움직인 길이, 아니면 0. 문지른 자리는 ST.u·ST.v(욕조처럼 자리가 손을 먼저 받는 곳에서도 알 수 있어요)
function stroke(f) { const p = f.ptr; if (!p || p.mode !== 'drag' || !p.rub) return 0; const l = Math.hypot(p.dx, p.dy); if (l < .5) return 0; f.s.inv(p.x, p.y, ST); return Math.min(l, 60); }
// 발이 t초 뒤 (x,y)에 닿게 뛰기
function leap(f, x, y, t = .55) { const s = f.s; s.setV((x - s.cx) / t * (1 + .16 * t), (y - s.foot - s.cy) / t - .5 * G * t * 1.03); s.squash(-240); }
// x 쪽으로 잰걸음. 남은 거리를 돌려줘요. sail 중에는 친구들 사이를 쏙쏙 빠져서 달려요
function dash(f, x, m = 170) {
  const d = x - f.s.cx, e = Math.abs(d); if (f.air || f.hopT > 0) return e; if (!f.slot) f.hop(clamp(d, -1, 1) * Math.min(e, m), .26); else { f.hopT = .04; f.s.setV(clamp(d * 3.8, -660, 660), -290); f.s.squash(-170); snd('hop', f, .15, 1.25); } return e;
}
// sail 중에 깊이 바꾸기
function deep(f, y) { f.lane = f.seat.y = f.seat.floor = f.slot.z = y; }
function jolt(o, k = 1) { o.shut = Math.max(o.shut || 0, .35); if (o.mode === 'free' && !o.air && !o.ptr) o.s.push(0, -300 * k); else if (!o.held) o.s.squash(-240 * k); }
// 자리에 앉은 채로 하는 작은 장기
function cheer(f) { f.cry(.7); f.s.squash(-420); FX.notes(f.s.cx, f.headY - 10, 2); }
const edge = (x, m) => clamp(x, W.cam.x + m, W.cam.x + W.vw - m);
// 여섯·열·열세 번째 톡은 모두에게 있는 깜짝 장난(딸꾹질, 벌러덩, 유리 똑똑)에 자리를 내줘요
const gag = n => n === 6 || n === 10 || n > 12, up = f => f.mode === 'free' && !f.air;
// 귀만 움직이기: 그물점마다 가로·세로로 얼마나 따라갈지 적어 두고(grid), q.ear(-1~1)만큼 옮겨요
const grid = (rows, cols) => Float32Array.from({ length: N }, (_, k) => rows[k / NX | 0] * cols[k % NX]);
function ears(f, q, X, Y, kx, ky) { q.ear = 0; warp(f).fn = s => { const e = q.ear; if (e > -.01 && e < .01 || f.curled) return; const c = Math.cos(s.a), n = Math.sin(s.a), x = s.x, y = s.y; for (let k = 0; k < N; k++) { const a = X[k] * e * s.w * kx, b = Y[k] * e * s.h * ky; if (a || b) { x[k] += a * c - b * n; y[k] += a * n + b * c; } } }; }
// 친구에게서 d쯤 떨어진 빈 바닥 x. 욕조 앞처럼 가리면 안 되는 자리와, 비켜 줄 수 없는 친구 곁은 되도록 피해요. 화면이 좁으면 null
function spot(f, d, m = 150) {
  const p = W.placeAt(f.s.cx), av = p.def.avoid || [], lo = Math.max(W.cam.x, p.x) + m, hi = Math.min(W.cam.x + W.vw, p.x + p.w) - m; let b = null, bc = 1e9;
  for (let x = lo; x <= hi; x += 30) { const e = Math.abs(x - f.s.cx); if (e < d * .7) continue; let c = Math.abs(e - d) * .5 + rnd(30); for (const q of av) { const i = Math.min(x - p.x - q[0], p.x + q[1] - x) + m * .2; if (i > 0) c += 260 + i; } for (const o of W.friends) if (o !== f && !o.hide && !easy(o)) c += Math.max(0, 250 - Math.abs(o.s.cx - x)) * 1.6; if (c < bc) { bc = c; b = x; } } return b;
}
// 무대 비우기: x 둘레 r 안에 서 있던 친구들이 화들짝 옆으로 뛰어 비켜서 구경해요
function room(f, x, r) {
  for (const o of W.friends) { const d = o.s.cx - x; if (o === f || Math.abs(d) > r || !easy(o)) continue; let D = d < 0 ? -1 : 1, to = x + D * (r + rnd(20, 90)); if (to < W.cam.x + 60 || to > W.cam.x + W.vw - 60) to = x - D * (r + rnd(20, 90)); o.act = null; o.tNext = 2.6; o.hopT = .3; leap(o, to, o.lane, clamp(Math.abs(to - o.s.cx) / 800, .36, .62)); snd('hop', o, .4); watch(o, f, 3); }
}
function watch(o, f, t) { o.lookAt = f; W.after(t, () => { if (o.lookAt === f) o.lookAt = null; }, o); }
function wetAt(x, y) { const w = W.waterAt(x, y); if (w) return w; for (const b of W.bins) if (b.wet && !b.off && x > b.x0 && x < b.x1 && y > b.top(x) && y < b.bottom) return b; return null; }   // 욕조처럼 담긴 물까지
// 앉힌 자리를 매 장면 옮기기(올라타기·매달리기)
const isSeat = g => g.id === 'seat';
function seatTo(f, x, y, fl) { const t = f.seat, g = t && f.s.grabs.find(isSeat); if (!g) return; t.x = x; t.y = y; if (fl) t.floor = y; g.tx = x; g.ty = f.seatY(); }
// 정수리 높이(그림 비율). 귀 사이처럼 가운데가 낮은 머리도 있어서 재 봐요
function crown(f) { const I = f.skin.inside; for (let j = 0; j < 9; j++) if (I[j * 16 + 7] > .5 || I[j * 16 + 8] > .5) return j / 16 + .035; return .05; }

// 물줄기 한 가닥: 뿜은 차례대로 물방울을 이어 띠로 그려요. 코를 흔들면 줄기도 따라 휘어요
const JN = 46, LB = new Float32Array(JN * 2 + 8), LK = new Uint32Array(JN + 4), LL = new Float32Array(JN * 2 + 8), LR = new Float32Array(JN * 2 + 8), JC = [col(.40, .74, 1, 0), col(.40, .74, 1, .95), col(.52, .83, 1, .9), col(.97, 1, 1, 1)], JA = [.74, .93, 1], JB = [.93, .985, 1];
class Jet {
  constructor() { this.p = Array.from({ length: JN }, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, n: 0 })); this.i = 0; this.acc = 0; this.n = 0; this.num = 0; this.hose = 0; }
  spray(x, y, vx, vy, dt) { if (this.hose < 0) this.p[this.i = (this.i + 1) % JN].on = false; this.hose = .05; this.hx = x; this.hy = y; this.acc += dt * 50; while (this.acc >= 1) { this.acc--; const o = this.p[this.i = (this.i + 1) % JN], b = this.acc / 50; o.on = true; o.n = 0; o.k = ++this.num; o.vx = vx + Math.sin((W.t - b) * 15) * 14; o.vy = vy + Math.cos((W.t - b) * 11) * 9; o.x = x + o.vx * b; o.y = y + o.vy * b; } this.n = 1; }
  // 친구에게 닿으면 씻기고, 물이나 바닥에 닿으면 튀어요
  tick(dt, own, pw) {
    this.hose -= dt; if (!this.n) return; this.n = 0; for (const o of this.p) {
      if (!o.on) continue; this.n++; o.n++; o.vy += 1500 * dt; o.x += o.vx * dt; o.y += o.vy * dt; if (this.cap && o.vy > this.cap) { o.on = false; if (chance(.32)) FX.add({ k: K.drop, x: o.x, y: o.y, vx: o.vx * 1.1 + rnd(-90, 90), vy: o.vy, g: 1500, s0: 17, s1: 10, life: .5, c: [.7, .9, 1], aim: true, fout: .15 }); continue; }   // 분수는 꼭대기에서 방울로 흩어져요
      const f = o.n > 3 && (o.n & 1) ? W.friendAt(o.x, o.y, own) : null;
      if (f && !(f.slot && f.slot.shield)) { const u = f.s.inv(o.x, o.y, P1); f.showered(u.u, u.v, pw); if (chance(.7)) FX.add({ k: K.drop, x: o.x, y: o.y, vx: rnd(-240, 240), vy: rnd(-300, -60), g: 1400, s0: 13, s1: 6, life: .34, c: [.75, .92, 1], a: .9, aim: true }); o.on = false; continue; }
      if (W.wet && o.n > 6 && o.vy > 0 && W.wet(o.x, o.y)) { if (chance(.4)) FX.add({ k: K.drop, x: o.x, y: o.y, vx: rnd(-140, 140), vy: rnd(-200, -60), g: 1400, s0: 10, s1: 5, life: .3, c: [.75, .92, 1], aim: true }); o.on = false; continue; }   // 창가 화분은 쑥쑥
      const w = o.n > 6 && o.vy > 0 ? wetAt(o.x, o.y) : null; if (w) { if (w.poke) w.poke(o.x, 44, 14); if (chance(.25)) FX.add({ k: K.ring, x: o.x, y: w.top(o.x), s0: 10, s1: 54, life: .3, a: .5, asp: .3 }); if (chance(.2)) FX.add({ k: K.drop, x: o.x, y: w.top(o.x), vx: rnd(-120, 120), vy: -rnd(140, 300), g: 1500, s0: 11, s1: 6, life: .3, c: [.75, .92, 1], aim: true }); o.on = false; continue; }
      const p = W.placeAt(o.x), fl = (p.band[0] + p.band[1]) / 2 + 6; if (o.y > fl) { if (chance(.4)) FX.add({ k: K.ring, x: o.x, y: fl, s0: 8, s1: 52, life: .3, a: .5, asp: .3 }); if (chance(.3)) FX.add({ k: K.drop, x: o.x, y: fl, vx: rnd(-160, 160), vy: -rnd(120, 300), g: 1500, s0: 11, s1: 6, life: .3, c: [.75, .92, 1], aim: true }); if (chance(.2)) W.emit('wetfloor', o.x, fl, p); o.on = false; }
    }
  }
  // 꺾인 데를 부드럽게 펴고, 가운데는 하얗고 가장자리는 파란 물살로 그려요. 물살을 따라 불룩한 데가 흘러가고 끝은 뭉글뭉글 흩어져요
  band(R, n, w, c0, c1) {
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1) * 2, d = Math.min(n - 1, i + 1) * 2, dx = LB[d] - LB[a], dy = LB[d + 1] - LB[a + 1], l = Math.hypot(dx, dy) || 1, r = w * (.62 + .62 * i / n + .15 * Math.sin(LK[i] * .95)) * (i > n - 3 ? .62 : 1); LL[i * 2] = LB[i * 2] - dy / l * r; LL[i * 2 + 1] = LB[i * 2 + 1] + dx / l * r; LR[i * 2] = LB[i * 2] + dy / l * r; LR[i * 2 + 1] = LB[i * 2 + 1] - dx / l * r; }
    R.strip(null, LL, LB, n, c0, c1); R.strip(null, LB, LR, n, c1, c0);
  }
  seg(R, n) {
    if (n < 2) return; const k = this.cap ? 1.3 : 1; for (let r = 0; r < 3; r++) { let px = LB[0], py = LB[1]; for (let i = 1; i < n - 1; i++) { const x = LB[i * 2], y = LB[i * 2 + 1]; LB[i * 2] = (px + x * 2 + LB[i * 2 + 2]) / 4; LB[i * 2 + 1] = (py + y * 2 + LB[i * 2 + 3]) / 4; px = x; py = y; } }
    this.band(R, n, 23 * k, JC[0], JC[1]); this.band(R, n, 14.5 * k, JC[2], JC[3]);
    for (let i = 3; i < n; i++) { const h = LK[i]; if (h % 4) continue; const a = i / n, r = (h * 7 % 5) / 5, e = ((h >> 2) % 2 ? 1 : -1) * (6 + 13 * a) * k; FX.icon(K.ball, LB[i * 2] + e, LB[i * 2 + 1] + e * .3, (9 + 8 * r + 8 * a) * k, r > .5 ? JB : JA, .95); }
    if (LK[0] === 1) FX.icon(K.ball, LB[0], LB[1], 25 * k, JA, 1);
    const x = LB[n * 2 - 2], y = LB[n * 2 - 1], h = LK[n - 1]; for (let i = 0; i < 5; i++) { const a = h * .9 + i * 1.5; FX.icon(K.ball, x + Math.sin(a) * 18 * k, y + Math.cos(a * 1.3) * 11 * k, (33 - i * 5) * k, i & 1 ? JB : JA, .92); }
  }
  draw(R) {
    if (!this.n && this.hose < 0) return; let n = 0; if (this.hose > 0) { LB[0] = this.hx; LB[1] = this.hy; LK[0] = 1; n = 1; }
    for (let k = 0; k < JN; k++) { const o = this.p[(this.i - k + JN) % JN]; if (!o.on) { this.seg(R, n); n = 0; continue; } LB[n * 2] = o.x; LB[n * 2 + 1] = o.y; LK[n] = o.k; n++; } this.seg(R, n);
  }
}

// ================= 코끼리 ================= 살아 있는 샤워기, 그리고 쿵
// 쿵: 멀리 있는 친구와 가구, 등, 욕조 물까지 차례로 들썩
function boom(f, k) {
  const x = f.s.cx; for (const t of W.things) { if (t === f || t.held || t.hide || !W.seen(t.x, 60)) continue; const d = Math.abs(t.x - x); if (t.isFriend) { if (d > 555) W.after(d / 1500, () => { if (!t.busy && !t.air) jolt(t, .8 + .6 * k); }, t); } else if (t.drag === false && t.boing) W.after(d / 1500, () => t.boing(3 * k), t); }
  for (const p of W.places) if (p.vis && p.lamp && p.lamp.vr !== undefined) p.lamp.vr += (p.lamp.x > x ? 1.5 : -1.5) * k; for (const b of W.bins) if (b.poke && !b.off && W.seen((b.x0 + b.x1) / 2, 300)) for (let i = 1; i < 6; i++) b.poke(lerp(b.x0, b.x1, i / 6), (i % 2 ? -340 : 240) * k, 46);
  for (const d of [-1, 1]) FX.add({ k: K.ring, x: x + d * 20, y: f.y - 2, vx: d * 60, s0: 80, s1: 380 * k + 160, life: .42, a: .55, asp: .2, c: [1, .97, .88] });
}
// 겨누기: 불이 난 친구가 맨 먼저, 그다음 더러운 친구, 덜 자란 화분, 가까운 친구. 없으면 앞쪽으로
function aim(f, q, dt, o) {
  let T = null, bs = 1e9; for (const t of W.friends) { if (t === f || t.hide || t.glass || t.slot && t.slot.shield) continue; const dx = Math.abs(t.s.cx - o.x); if (dx > 640 || !W.seen(t.s.cx, 40)) continue; const d = dx - (t.has('fire') ? 1200 : t.mud > .04 ? 430 + t.mud * 300 : 0) - (t === q.aimT ? 90 : 0); if (d < bs) { bs = d; T = t; } }
  let pot = false; for (const t of W.things) { if (!t.sow) continue; const d = Math.abs(t.x - o.x) - (t.g < 1 ? 120 : -200) - (t === q.aimT ? 90 : 0); if (d < 330 && d < bs && W.seen(t.x, 0)) { bs = d; T = t; pot = true; } }
  q.aimT = T; let vx, vy; if (pot) { const ty = T.top - 26, t = Math.max(.72, Math.sqrt(Math.max(0, o.y - ty) / 750) + .12); vx = (T.x + Math.sin(W.t * 3.3) * 22 - o.x) / t; vy = (ty - o.y) / t - 750 * t; } else if (T) { const tx = T.s.cx + Math.sin(W.t * 3.3) * T.w * .26, ty = T.s.cy - T.h * .12 + Math.sin(W.t * 2.1) * T.h * .24, t = clamp(Math.hypot(tx - o.x, ty - o.y) / 780, .3, .8); vx = (tx - o.x) / t; vy = (ty - o.y) / t - 750 * t; } else { vx = (q.dir || 1) * 460; vy = -420; }
  const k = q.jet.hose > 0 ? Math.min(1, dt * 9) : 1; q.jx = lerp(q.jx || 0, vx, k); q.jy = lerp(q.jy || 0, vy, k); q.dir = q.jx < 0 ? -1 : 1;
}
// 코끝은 코 자리보다 조금 위(말아 올린 코)
function hose(f, q, dt, use) { const o = f.pt('o', P2), y = o.y - f.h * .07; if (!q.jet) q.jet = new Jet(); aim(f, q, dt, o); q.jet.spray(o.x + q.dir * f.w * .03, y, q.jx, q.jy, dt); q.tank -= use; f.want1 = 1.25; f.s.pose.bend += q.dir * .05; f.s.wobble(rnd(-26, 26)); q.tx *= 1 + .02 * Math.sin(W.t * 46); S.keep('hose' + f.id, 'shower', .62, 1.12, f.x); if (q.tank <= 0) { q.tank = 0; snd('spit2', f, .8, .8); FX.splash(o.x, y, .15); f.laugh(); } }
// 코로 쭈우욱 빨아들였다가 세 갈래 분수로 뿜기(가까이 있는 친구는 모두 샤워)
function fountain(f) {
  act(f, 'fountain', { dur: 3.3, on() { snd('slurp', f, .9, .8); }, tick(f, dt, a, q) {
    const o = f.pt('o', P2), k = smooth(0, .9, a.t) * (1 - smooth(1.1, 2.9, a.t)); q.tx *= 1 + .13 * k; q.ty *= 1 + .05 * k; f.shut = Math.max(f.shut || 0, a.t > .8 && a.t < 1.3 ? .1 : 0);
    if (a.t < .95) { const w = f.inW, y = w && w.surf ? w.surf(o.x) : o.y + f.h * .4; if (chance(dt * 34)) { const x = o.x + rnd(-120, 120); FX.add({ k: K.drop, x, y, vx: (o.x - x) * 3.6, vy: (o.y - y) * 3.6, s0: 26, s1: 10, life: .27, c: [.55, .84, 1], aim: true, fout: .1 }); } if (w && w.poke && chance(dt * 20)) w.poke(o.x + rnd(-40, 40), 90, 26); if (chance(dt * 6)) f.s.squash(-90); return; }
    if (!a.n) { a.n = 1; snd('spout', f, 1, .85); f.s.squash(-560); q.tank = 0; if (W.seen(f.x, 0)) Glass.drops(7); if (!q.jets) { q.jets = [new Jet(), new Jet(), new Jet()]; for (const j of q.jets) j.cap = 230; } }
    if (a.t < 2.7) { const p = 1 - .45 * smooth(2.1, 2.7, a.t), y = o.y - f.h * .08; for (let i = 0; i < 3; i++) q.jets[i].spray(o.x + (i - 1) * 7, y, (i - 1) * (290 + 70 * Math.sin(a.t * 5)) + 34 * Math.sin(a.t * 7), -(i === 1 ? 940 : 760) * p, dt); if (chance(dt * 24)) for (const t of W.friends) if (t !== f && !t.hide && !t.glass && !(t.slot && t.slot.shield) && Math.abs(t.s.cx - o.x) < 340) t.showered(rnd(.1, .9), rnd(0, .7), 1.6); S.keep('hose' + f.id, 'shower', .6 * p, 1.05, f.x); f.s.wobble(rnd(-40, 40)); q.ty *= 1.05; f.want1 = 1.2; } else if (a.n < 2) { a.n = 2; f.cry(); }
  } });
}
// 귀를 날개처럼 펄럭펄럭: 둥실 떠올랐다가 힘이 빠져서 쿵
function dumbo(f) {
  act(f, 'dumbo', { dur: 3.4, shy: true, move: true, on() { f.cry(); f.s.squash(360); }, end(f, a, q) { q.ear = 0; }, tick(f, dt, a, q) {
    const s = f.s, t = a.t; if (t > 1.8) { s.grav = G; s.want = 0; q.ear = 1; f.want1 = 1.5; return t > 2 && !s.air; } q.ear = Math.sin(t * 24) * smooth(0, .2, t); if (t > a.n * .262) { a.n++; snd('flap', f, .4, .62); s.squash(-90); if (t < 1) FX.dust(s.cx, f.lane - 4, .5); }
    if (t < .3) return; s.grav = 0; s.vcy += ((f.lane - s.foot - 175 * smooth(.3, 1.3, t) + Math.sin(t * 24) * 8 - s.cy) * 14 - s.vcy) * Math.min(1, dt * 12); s.vcx *= .95; s.want = Math.sin(t * 5) * .08;
  } });
}
const EAR_X = grid([.5, .9, 1, .7, .15, 0, 0], [-1, -.5, 0, 0, 0, .5, 1]), EAR_Y = grid([.5, .9, 1, .7, .15, 0, 0], [1, .5, 0, 0, 0, .5, 1]);
give('elephant', {
  init(f, q) { ears(f, q, EAR_X, EAR_Y, .14, -.05); },
  // 물을 머금었으면 어디를 톡해도 푸슉. 빈 코면 뿌우 콧바람에 귀가 펄럭 → 발 쿵 → 귀로 둥실(코를 거듭 톡하면 재채기)
  tap(f, z, p, n) {
    const q = Q(f), nose = on(f, p, 'o', .19); if (q.tank > .1) { q.shot = .6; snd('spout', f, .6, 1.1); return true; } if (gag(n)) return false; if (nose && n % 3 === 0) { f.sneeze(); return true; }
    if (!nose && up(f) && n % 3 === 0) { dumbo(f); return true; } if (!nose && up(f) && n % 3 === 2) { f.cry(.8); f.s.squash(-300); f.s.setV(0, -760); q.flap = .5; return true; }
    const o = f.pt('o', P2), t = pal(f, 700, null), d = t ? Math.sign(t.s.cx - f.s.cx) || 1 : chance(.5) ? 1 : -1; f.cry(); f.s.squash(-300); q.wind = .5; q.flap = .9; snd('flap', f, .3, .65); q.dir = d; FX.poof(o.x + d * 40, o.y, .5, [1, 1, 1]); W.emit('blow', o.x, o.y, d, .8, f); return true;
  },
  // 물을 머금고 있을 때 꾹 누르면 누르는 동안 쏴아
  hold(f, z, p) { const q = Q(f); if (!(q.tank > .1) || z === 'head') return false; q.press = p; return true; },
  land(f, v) { if (v > 430 && !f.ins) boom(f, clamp(v / 1400, .3, 1)); return false; },
  idle(f) {
    if (chance(.5)) { dumbo(f); return; } act(f, 'stomp', { dur: 3, shy: true, tick(f, dt, a, q) { const t0 = .12 + a.n * .75; if (a.n < 3 && a.t > t0 - .12) q.ty *= .82; if (a.n < 3 && a.t > t0 && !f.s.air) { f.s.setV(0, -(430 + 190 * a.n)); f.s.squash(-260); a.n++; } if (a.n === 3 && a.t > 1.8 && !f.s.air) { f.cry(); return true; } } });
  },
  sit(f) { if (f.inW) fountain(f); else cheer(f); },
  update(f, dt, q) {
    if (f.inW && !f.inW.off && !doing(f)) q.tank = Math.min(1, (q.tank || 0) + dt * .4); const T = q.tank > 0; if (T && !doing(f)) { q.tx *= 1 + .05 * q.tank; q.ty *= 1 + .015 * q.tank; }
    if (q.flap > 0) { q.flap -= dt; q.ear = q.flap > 0 ? Math.sin(W.t * 26) * Math.min(1, q.flap * 4) : 0; }
    if (q.press && (f.ptr !== q.press || q.press.mode !== 'press')) q.press = null; q.shot = Math.max(0, (q.shot || 0) - dt); q.hT = f.held ? (q.hT || 0) + dt : 0;
    if (T && !f.inW && q.hT > .3) hose(f, q, dt, dt / 7); else if (T && (q.press || q.shot > 0)) hose(f, q, dt, dt / 5); else if (T && f.mode === 'free' && !f.air && !f.ptr && !doing(f)) { q.wait = (q.wait || 0) + dt; if (q.wait > 5) { q.wait = 0; fountain(f); } } else q.wait = 0;
    if (q.wind > 0) { q.wind -= dt; const o = f.pt('o', P2); blow(o.x + q.dir * 30, o.y, q.dir, .9, dt, f); f.want1 = 1.4; f.s.pose.bend += q.dir * .07; } if (q.jet) q.jet.tick(dt, f, 5); if (q.jets) for (const j of q.jets) j.tick(dt, f, 1.5);
  },
  draw(f, R, q) { if (q.jets) for (const j of q.jets) j.draw(R); if (q.jet) q.jet.draw(R); },
});

// ================= 양 ================= 톡톡 부풀고, 문지르면 스스로 거품이 되고, 젖으면 홀쭉해지는 솜공
const tuft = (x, y, n = 3, o) => FX.burst(K.puff, x, y, n, { sp: 210, s: 46, s1: 24, g: 240, dr: 1.5, life: 1.1, c: [1, .98, .93], a: .95, vr: 2, wob: 16, fout: .5, ...o });
function puffUp(f, q) { if (q.wool >= 3) { snd('boing', f, .7, .8); f.s.squash(-420); } else { q.wool = Math.min(3, q.wool + 1); snd('pop', f, .85, .75 + .18 * q.wool); f.s.squash(-300); } q.wT = 9; tuft(f.s.cx + rnd(-.4, .4) * f.w, f.s.cy - rnd(0, .3) * f.h, 2 + q.wool); }
give('sheep', {
  // 부푼 등에 떨어지면 누구든 퐁 튕겨 올라요
  init(f, q) {
    art('pa_wool'); q.wool = q.wk = q.soak = q.fo = q.bn = 0; const hit = f.top.hit; f.top.hit = (t, v) => { hit(t, v); if (q.wool < 1 || v < 140) return; const k = clamp(v * .85, 430, 980); if (t.isFriend) t.s.setV(t.s.vcx, -k); else { t.vy = -k; t.on = false; t.sleep = 0; } snd('boing', f, .7, .95); f.s.squash(520); tuft(t.x, f.headY, 4); };
  },
  tap(f, z, p, n) {
    if (z === 'nose' || z === 'mouth' || z === 'foot') return false; const q = Q(f);
    if (q.soak > .5) { f.skin.fade('wet', .15); FX.splash(p.x, p.y + 20, .5); snd('squish', f, .8, .8); snd('splash', f, .3, 1.3); f.s.squash(340); if (n % 2) f.laugh(); return true; }   // 젖은 솜은 톡하면 물이 주르륵
    puffUp(f, q); if (n % 3 === 0) { f.laugh(true); if (f.mode === 'free' && !f.air) f.s.push(0, -480); } else if (n % 3 === 1) f.cry(.8); return true;
  },
  rub(f, u, v, l) { f.scrubbed(l); if (f.rubA > 380) { f.rubA = 0; f.tickle(); } return true; },
  land(f, v) { const q = Q(f); if (q.wool < 1 || v < 190 || q.bn > 5) { q.bn = 0; return false; } q.bn++; f.s.setV(f.s.vcx * .94, -Math.min(v, 1300) * (.6 + .07 * q.wool)); snd('boing', f, .3 + v / 2600, 1.1 - .08 * q.wool); tuft(f.s.cx, f.y - 10, 3, { an: -1.57, wd: 2.6 }); return true; },
  idle(f) { act(f, 'pops', { dur: 3, shy: true, tick(f, dt, a, q) { if (a.n < 3 && a.t > .1 + a.n * .34) { a.n++; puffUp(f, q); if (f.mode === 'free') f.s.push(0, -300); if (a.n === 3) { f.cry(); f.s.push(0, -260); } } if (a.t > 2.8) q.wT = Math.min(q.wT, .1); } }); },
  sit(f) { POW.sheep.hop3(f); }, hop3(f) { act(f, 'pops', { dur: 2.4, tick(f, dt, a, q) { if (a.n < 3 && a.t > .1 + a.n * .34) { a.n++; puffUp(f, q); if (a.n === 3) f.cry(); } } }); },
  // 부푼 털: 몸 뒤에서 커다란 솜공이 부풀어 올라요
  under(f, R, q) { if (q.wk < .04) return; const s = f.s, d = f.w * (.86 + .30 * q.wk) * (1 + .012 * Math.sin(W.t * 3)), u = d * .46 - s.foot * q.ky, a = s.a + s.sw * .4; spr(R, art('pa_wool'), s.cx + Math.sin(a) * u, s.cy - Math.cos(a) * u, d * (1 + s.e1 * .35), d * (1 - s.e1 * .35), a); },
  update(f, dt, q) {
    const s = f.s, k = f.skin, w = q.dry > W.t ? 0 : clamp((f.wet || 0) / .26, 0, 1); q.soak += (w - q.soak) * Math.min(1, dt * 4); q.wk += (q.wool - q.wk) * Math.min(1, dt * 16); if ((q.foT = (q.foT || 0) - dt) < 0) { q.foT = .3; q.fom = clamp(f.foam * 2.4, 0, 1); } q.fo += ((q.fom || 0) - q.fo) * Math.min(1, dt * 5);
    q.tx *= (1 + .08 * q.wk) * (1 - .30 * q.soak * (1 - q.fo)) * (1 + .16 * q.fo); q.ty *= (1 + .07 * q.wk) * (1 + .05 * q.soak * (1 - q.fo)) * (1 + .06 * q.fo);
    if (q.wool && q.soak > .5) { q.wool = 0; snd('shrink', f, .8, 1.2); f.shut = .5; s.squash(-420); } else if (q.wool && (q.wT -= dt) < 0) { q.wool = 0; snd('shrink', f, .6, 1); tuft(s.cx, s.cy, 6); s.wobble(260); }
    const l = stroke(f), p = f.ptr; if (l) { k.put('foam', ST.u, ST.v, .16, Math.min(.5, l * .02)); k.wipe('paint', ST.u, ST.v, .17, Math.min(.6, l * .035)); f.addSuds(ST.u, ST.v, l * .9); S.keep('wool', 'scrub', clamp(l / 16, .15, .75), 1.12, f.x); if (chance(l * .012)) FX.bubbles(p.x, p.y - 10, 1, { life: 1.6 }); if (f.ins && f.ins.addFoam && chance(l * .012)) f.ins.addFoam(p.x, 1, rnd(24, 44)); s.wobble(clamp(p.vx * .03, -60, 60)); }
    // 들고 다른 친구에게 비비면 살아 있는 솜 스펀지
    if (f.held && f.ptr) { const y = s.cy + f.h * .22, o = W.friendAt(s.cx, y, f), v = Math.min(60, s.speed * dt); if (o && v > 1) { const u = o.s.inv(s.cx, y, P3), m = o.skin.wipe('paint', u.u, u.v, .22, Math.min(.7, v * .04)); o.skin.put('foam', u.u, u.v, .2, Math.min(.5, v * .025)); o.addSuds(u.u, u.v, v * 1.2); o.scrubbed(v); if (m > .0008 && chance(.25)) k.put('paint', rnd(.2, .8), rnd(.55, .95), .06, .3); S.keep('wool', 'scrub', clamp(v / 16, .2, .8), .95, f.x); if (chance(v * .02)) FX.bubbles(s.cx, y, 1, { life: 1.4 }); if (o.ins && o.ins.addFoam && chance(v * .012)) o.ins.addFoam(s.cx, 1, rnd(24, 44)); } }
  },
});
// 수건으로 다 말리면 두 배로 부푼 솜공
W.on('fluff', f => { if (f.id !== 'sheep' || !f.pw) return; const q = Q(f); q.soak = 0; q.wool = 3; q.wT = 14; snd('popcorn', f, .6, 1.1); tuft(f.s.cx, f.s.cy, 12, { sp: 380 }); });

// ================= 고양이 ================= 물은 질색, 좁은 곳은 쏙, 떨어져도 착
// 상자: 쿵 떨어지면 고양이가 쏙 들어가고, 톡하면 숨었다가 뿅. 다 놀면 스스로 폴짝 나와요
class CatBox extends Thing {
  constructor(f, x, l) { super({ x, y: -40, lane: l, z: l - .5, w: 380, h: 303, drag: false }); this.f = f; this.tx = art('box_open'); this.st = 0; this.t = 0; this.n = 0; this.dk = 0; }
  hit(x, y) { return Math.abs(x - this.x) < this.w * .34 && y > this.y - this.h * .5 && y < this.y + 8; }
  bye() { if (this.dead) return; FX.poof(this.x, this.y - this.h * .4, 1.2, [1, .92, .8]); S.play('poof', { x: this.x, v: .5 }); W.remove(this); }
  update(dt) {
    const f = this.f; this.t += dt; this.spring(dt); if (f.dead) { this.bye(); return; } const ok = f.mode === 'free' && !f.ptr && !f.slot;
    if (this.st === 0) { this.vy += G * dt; this.y += this.vy * dt; if (this.y >= this.lane) { this.y = this.lane; this.st = 1; this.t = 0; this.boing(-6); S.play('thud', { x: this.x, v: .2, p: 1.3 }); FX.dust(this.x, this.y, .9); } return; }
    if (this.st === 1) { if (this.t > 3 || !ok) this.bye(); else if (this.t > .2 && !f.air) { f.lane = this.lane; leap(f, this.x, this.y - this.h * .55, .46); snd('hop', f, .5); this.st = 2; this.t = 0; } return; }
    if (this.st === 2) { if (this.t > .43) { if (ok && Math.abs(f.s.cx - this.x) < this.w * .6) this.hold(); else this.bye(); } return; }
    if (this.st === 3) { if (this.dk > 0 && (this.dk -= dt) <= 0) { this.boing(7); f.s.squash(-620); f.cry(); snd('pop', f, .8, 1 + .1 * (this.n % 3)); FX.stars(f.s.cx, f.s.cy - f.h * .4, 6); if (this.n % 3 === 0) { FX.hearts(f.s.cx, f.s.cy - f.h * .5, 5); f.laugh(true); } } if (this.t > 8 && !f.ptr) { snd('boing', f, .6, 1.2); f.launch((spot(f, 230) || f.x) > f.x ? 300 : -300, -820); f.laugh(); } return; }
    if (this.t > 1) this.bye();
  }
  hold() { const b = this, f = b.f; b.st = 3; b.t = 0; b.boing(-6); snd('pop', f, .7, .85); FX.dust(b.x, b.y - 10, .6); Q(f).box = b; f.put({ z: b.lane, solo: true, noSh: true, pad: 0, put(t) { t.sitAt(b.x, b.lane - 46, { floor: b.lane - 46 }); t.s.squash(420); t.love(); }, out(t) { Q(t).box = null; b.st = 4; b.t = 0; b.boing(6); }, tap: (t, z, p) => b.tap(p) }); }
  tap() { if (this.st !== 3) { this.boing(6); S.play('tok', { x: this.x, v: .5 }); return true; } if (this.dk > 0) return true; this.n++; this.t = Math.min(this.t, 4); this.dk = .3 + .22 * (this.n % 3); this.boing(-6); snd('squish', this.f, .6, 1.2); this.f.s.squash(500); return true; }
  img(R, v) { const k = this.k; spr(R, this.tx, this.x, this.y, this.w * (2 - k), this.h * k * (1 - v), 0, .5, 1, v ? CatBox.uv : undefined); }
  draw(R) { W.shadow(this.x, this.lane - 4, this.w * .8, .3); this.img(R, 0); }
}
CatBox.uv = [0, .5, 1, 1];
const NOOK = ['wc', 'box', 'robe', 'basket'];
// 물에 들어가면 화들짝 튀어나와 욕조 테두리에 오들오들 매달려요. 조금 있으면 용기 내서 다시 풍덩, 그다음엔 얌전
function flee(f) {
  const sl = f.slot, w = f.ins, q = Q(f); if (!sl || sl.key !== 'tub' || !w || f.ptr || w.off || q.brave > W.t) return; const d = f.s.cx < (w.x0 + w.x1) / 2 ? -1 : 1, x = d < 0 ? w.x0 + 66 : w.x1 - 66, y = w.mouth + 12; f.cry(); f.leave(); f.launch(0, 0); leap(f, x, y - 10, .42); snd('splashB', f, .7, 1.2); FX.splash(f.s.cx, w.top(f.s.cx), 1); Glass.drops(4);
  act(f, 'flee', { dur: 1, tick() { if (this.t < .36) return; f.put({ z: 713, solo: true, noSh: true, dry: true, pad: 0, put(t) { t.sitAt(x, y, { floor: y, big: 1.12 }); t.s.squash(-300); }, tap(t) { t.cry(); t.s.wobble(520); q.per = Math.max(q.per, 1); return true; }, out() { q.per = 0; f.lookAt = null; } }); q.per = 2.7; q.side = d; q.eye = { x: x - d * 160, y: y + 60 }; f.lookAt = q.eye; return true; } });
}
const SPIKE = [[1, .62, .20], [.93, .45, .10]];
// 냥냥 펀치: 앞발 하나가 쑥 나와서 손이 닿은 자리를 톡톡톡
function bat(f, p) {
  const b = { x: p.x, y: p.y, d: p.x < f.s.cx ? -1 : 1, k: 0 }; act(f, 'bat', { dur: 1, on(f, a, q) { q.bt = b; f.cry(); }, end(f, a, q) { q.bt = null; }, tick(f, dt, a) {
    b.k = Math.abs(Math.sin(a.t * 9.6)) * (a.t > .98 ? 0 : 1); if (a.t > .164 + a.n * .327) { a.n++; snd('tap', f, .4, 1.25); FX.ring(b.x, b.y, 90, [1, 1, 1], .2, .7); f.s.wobble(b.d * 190); f.s.squash(120); } f.want1 = 1.2;
  } });
}
// 두 앞발로 손가락을 껴안고 앙냥냥
function snatch(f, p) { act(f, 'snatch', { dur: 1.15, on(f, a, q) { q.ax = p.x; q.ay = p.y; q.ag = f.w * .13; f.s.squash(300); f.nibble(); }, end(f, a, q) { q.arm = 0; }, tick(f, dt, a, q) { q.arm = smooth(0, .12, a.t) * (1 - smooth(.95, 1.12, a.t)); f.s.wobble(Math.sin(a.t * 40) * 46); } }); }
// 손이 닿은 반대쪽으로 폴짝 피했다가, 납작 엎드려 엉덩이를 씰룩씰룩
function dodge(f, d) { act(f, 'dodge', { dur: 1.5, move: true, on() { f.hopT = 0; f.hop(d * 230, 1.3); f.cry(.8); }, tick(f, dt, a, q) { if (a.t < .55) return; const k = smooth(.55, .68, a.t) * (1 - smooth(1.25, 1.5, a.t)); q.ty *= 1 - .26 * k; q.tx *= 1 + .10 * k; f.s.want = Math.sin(a.t * 30) * .11 * k; f.shut = 0; } }); }
give('cat', {
  init() { art('box_open'); art('pa_paw'); }, picked(f, p, q) { q.purr = 0; },
  // 배는 껴안고 앙냥냥, 다른 데는 냥냥 펀치 → 얼굴은 부비부비, 몸은 폴짝 피하기. 세 번째에는 털이 쭈뼛
  tap(f, z, p, n) {
    const q = Q(f); if (gag(n)) return false; if (n % 3 === 0) { q.fz = 1.5; snd('poof', f, .5, 1.2); f.cry(); f.s.squash(-500); if (up(f)) f.s.push(rnd(-1, 1) < 0 ? -260 : 260, -560); tuft(f.s.cx, f.s.cy, 4, { c: [1, .76, .45] }); return true; }
    if (z === 'belly') { snatch(f, p); return true; } if (n % 3 === 1) { bat(f, p); return true; } const d = p.x < f.s.cx ? 1 : -1; if (up(f) && (z === 'body' || z === 'foot')) { dodge(f, d); return true; }
    halt(f); q.purr = 1.1; q.pu = -d; f.shut = 1.1; f.cry(.8); FX.hearts(p.x, p.y - 30, 3); return true;
  },
  // 머리를 쓰다듬으면 손 쪽으로 기대며 부르르
  rub(f, u, v, l, p) { if (v > .42 || f.mode !== 'free' && f.mode !== 'slot') return false; const q = Q(f); q.purr = .35; q.pu = clamp((p.x - f.s.cx) / f.w, -.6, .6); f.shut = .3; if (chance(l * .004)) FX.hearts(p.x, p.y - 30, 1); return false; },
  // 휙 던지면 공중에서 빙글빙글 돌다가 늘 발로 착
  thrown(f) { const s = f.s; if (s.speed < 620 || s.vcy < -1380) return false; const d = s.vcx < 0 ? -1 : 1; act(f, 'flip', { dur: 4, move: true, on() { s.right = 0; s.w0 = d * 15; }, tick(f, dt, a) { if (!a.n) { s.w0 = d * 15; const gy = W.under(s.cx, s.cy, f.lane, f).y - s.cy - s.foot; if (s.vcy > 0 && gy < 90 + s.vcy * .16) { a.n = 1; s.right = 9; s.w0 *= .3; } } if (!s.air && a.t > .1) return true; }, end(f, a) { if (f.held || f.slot || s.air) return; s.setV(s.vcx * .1, 0); s.squash(300); snd('tok', f, .8, .9); snd('sparkle', f, .6, 1.2); FX.sparkle(s.cx, f.y - 20, 8, f.w * .6); FX.dust(f.x, f.y - 3, .6); W.after(.18, () => f.cry(), f); } }); return true; },
  land(f) { return doing(f, 'flip'); },
  // 밖에서 물을 맞으면 폴짝폴짝 피하다가, 네 번쯤이면 포기
  wet(f, u) { const q = Q(f); if (f.mode !== 'free' || f.air || q.brave > W.t || q.wT2 > W.t || doing(f)) return; q.wT2 = W.t + .7; q.fl = (q.fl || 0) + 1; if (q.fl > 4) { q.fl = 0; q.brave = W.t + 60; f.love(true); return; } if (q.fl === 1) f.cry(); f.hopT = 0; f.hop(u > .5 ? -210 : 210, 1.3); },
  // 좁은 곳이 보이면 쏙. 없으면 상자가 쿵
  idle(f, q) {
    const s = W.slots.find(s => !s.off && !s.in && NOOK.includes(s.key) && Math.abs(s.x + s.w / 2 - f.s.cx) < 620 && W.seen(s.x + s.w / 2, -90) && s.accept && s.accept(f)); if (s && chance(.35)) { act(f, 'nook', { dur: 2, shy: true, on() { f.cry(); leap(f, s.x + s.w / 2, s.y + s.h * .7, .55); }, tick(f, dt, a) { if (a.t < .5) return; if (!s.in && s.accept(f)) { f.put(s); snd('pop', f, .7); } return true; } }); return; }
    if (q.bx && !q.bx.dead) return; const x = spot(f, 210, 196); if (x === null) { f.hop(0, 1.5); f.cry(); return; } q.bx = W.add(new CatBox(f, x, W.placeAt(x).band[1] - 6)); room(f, x, 190); act(f, 'see', { dur: 1.2, shy: true, on() { f.lookAt = q.bx; }, tick(f, dt, a) { if (q.bx.st > 0) return true; }, end() { f.lookAt = null; } });
  },
  update(f, dt, q) {
    const s = f.s; if (q.box) { const b = q.box; q.ty *= b.dk > 0 ? .5 : 1; if (b.dk > 0) f.shut = .1; } if (q.fz > 0) { q.fz -= dt; q.tx *= 1.2; q.ty *= 1.08; s.wobble(Math.sin(W.t * 60) * 60); }
    if (q.purr > 0) { q.purr -= dt; s.want = q.pu * .28; s.wobble(Math.sin(W.t * 75) * 34); if (q.purr <= 0 && !f.held && !doing(f)) s.want = f.seat && f.seat.lean || 0; }
    if (q.per > 0 && !f.ptr) { q.per -= dt; s.wobble(Math.sin(W.t * 62) * 95); q.ty *= 1.04; if (chance(dt * 8)) { const a = s.at(rnd(.1, .9), rnd(.1, .5), P1); FX.add({ k: K.drop, x: a.x, y: a.y, vx: rnd(-90, 90), vy: -90, g: 900, s0: 13, s1: 8, life: .5, c: [.75, .92, 1], aim: true }); } if (q.per <= 0) { const d = q.side; q.brave = W.t + 90; snd('slide', f, .3, 1.2); f.launch(-d * 250, -430, -d * 2); } }
  },
  // 털이 쭈뼛: 몸 뒤로 뾰족뾰족한 털이 솟아요
  under(f, R, q) { if (!(q.fz > 0) || f.curled) return; const s = f.s, H = s.sh.hull, k = Math.min(1, q.fz * 5, (1.55 - q.fz) * 9); for (let i = 0; i < 28; i++) { const v = H[i * 2 + 1]; if (v > .88) continue; const a = s.at(H[i * 2], v, P1), x = a.x - s.cx, y = a.y - s.cy, l = Math.hypot(x, y) || 1, z = f.w * (.21 + .05 * (i % 3)) * k; FX.icon(K.tri, a.x + x / l * z * .2, a.y + y / l * z * .2, z, SPIKE[i % 2], 1, Math.atan2(y, x) + 1.571 + Math.sin(W.t * 60 + i * 2) * .07, false, 1.35); } },
  draw(f, R, q) { if (q.box) q.box.img(R, .5); const b = q.bt; if (b) { const a = f.s.at(b.d < 0 ? .24 : .76, .66, P1), r = f.w * (.20 + .30 * b.k); spr(R, art('pa_paw'), lerp(a.x, b.x, b.k), lerp(a.y, b.y, b.k), -b.d * r, r * .93, -b.d * (.6 - .5 * b.k)); } if (q.arm > .02) paws(f, R, q.ax, q.ay, q.arm, q.ag); },
});
W.on('tubin', f => { if (f.id !== 'cat') return; if (Q(f).brave > W.t) W.after(.7, () => f.love(true), f); else W.after(.4, () => flee(f), f); });

// ================= 돼지 ================= 콧방울, 배 노래, 깨끗해지면 진흙으로 줄행랑
const SONG = [523, 523, 784, 784, 880, 880, 784, 698, 698, 659, 659, 587, 587, 523];
// 진흙 웅덩이: 뽁 솟아나서, 다 놀면 스르르 줄어들어요
class Puddle extends Thing {
  constructor(x, lane, z) { super({ x, y: lane, lane, z, w: 380, h: 103, drag: false, ghost: true }); this.tx = art('mudpool'); this.k = .05; this.t = 0; this.life = 7; S.play('mud', { x, v: .7 }); FX.burst(K.splat, x, lane - 10, 6, { sp: 300, an: -1.57, wd: 2, s: 20, c: [.45, .28, .16], g: 1200, life: .6 }); }
  hit() { return false; }
  update(dt) { this.t += dt; if (this.t < this.life) this.spring(dt); else if ((this.k -= dt * 2.4) < .04) W.remove(this); if (chance(dt * 2)) FX.add({ k: K.bubble, x: this.x + rnd(-110, 110), y: this.y - rnd(0, 16), vy: -14, s0: 6, s1: 24, life: .8, c: [.62, .42, .28] }); }
  draw(R) { const k = Math.max(0, this.k); R.spr(this.tx, this.x, this.y + 10, this.w * k, this.h * k); }
}
function popSnot(f, q) { const o = f.pt('o', P1); q.snot = 0; q.sk = 0; snd('bubpop', f, 1, .8); FX.burst(K.drop, o.x, o.y + 30, 12, { sp: 420, s: 14, g: 1100, life: .6, c: [.78, .96, .8], aim: true }); FX.ring(o.x, o.y + 30, 200, [1, 1, 1], .3); Glass.drops(3); f.s.squash(520); f.shut = .5; W.after(.12, () => { f.cry(); if (f.mode === 'free' && !f.air) f.s.push(0, -420); }, f); W.after(.7, () => f.laugh(true), f); const o2 = pal(f, 420); if (o2) W.after(.1, () => jolt(o2), o2); }
function mudRun(f) {
  const D = W.placeAt(f.s.cx).def; if (D.id === 'bed' || D.clean) return false;   // 잠자리에서는 참고, 마당처럼 진흙탕이 따로 있는 곳에서는 거기로 가요
  const q = Q(f), x = spot(f, 280, 190); if (x === null || f.ptr || f.held || f.glass || f.mode === 'sleep' || f.teeth) return false; q.run = 0; q.mudT = W.t + 100; const p = W.placeAt(x), ln = Math.min(p.band[1] - 8, 738); q.pud = W.add(new Puddle(x, ln, p.band[0] - 6)); room(f, x, 230); const out = !!f.slot; if (out) { f.leave(); f.launch(0, 0); } f.cry();
  act(f, 'mud', { dur: 5, shy: true, move: true, end(f) { f.lookAt = null; if (f.mode === 'free') f.s.push(0, -200); }, tick(f, dt, a) {
    const s = f.s; f.lookAt = a.n < 2 ? q.pud : null; if (a.n === 0) { if (out || a.t > .28 && (!s.air || a.t < .32)) { a.n = 1; sail(f, a, ln); leap(f, x, ln, clamp(Math.abs(x - s.cx) / 900, .5, .8)); snd('whoosh', f, .4); a.t1 = a.t; } return; }
    if (a.n === 1) { if (a.t > a.t1 + .2 && !s.air) { a.n = 2; a.t1 = a.t; q.pud.boing(9); q.pud.life = q.pud.t + 5; snd('splat', f, .8); snd('mud', f, .5); W.shake(4); s.setV(0, 0); FX.burst(K.splat, x, ln - 14, 16, { sp: 620, an: -1.57, wd: 2.2, s: 30, c: [.46, .29, .17], g: 1500, life: .9 }); for (let i = 0; i < 5; i++) f.skin.put('paint', rnd(.15, .85), rnd(.62, .98), .1, .8); } return; }
    const t = a.t - a.t1; s.want = Math.sin(t * 7.4) * 1.05 * Math.min(1, t * 4); s.right = 1.5; s.vcx += ((x + Math.sin(t * 3.7) * 46 - s.cx) * 7 - s.vcx) * Math.min(1, dt * 10); if ((a.k = (a.k || 0) - dt) < 0) { a.k = .26; snd('mud', f, .45, 1.1); q.pud.boing(3); f.skin.put('paint', rnd(.1, .9), rnd(.35, .95), .08, .75); FX.burst(K.splat, s.cx + rnd(-80, 80), ln - 20, 3, { sp: 380, an: -1.57, wd: 1.6, s: 20, c: [.46, .29, .17], g: 1300, life: .7 }); } f.shut = .2; f.want1 = 1.45;
    if (t > 1.7) { f.say(['히히, 장난이야!', '히히!'], { again: 5 }) || f.laugh(true); return true; }
  } }); return true;
}
// 엉덩이춤 m박자
function jig(f, m) { const T = m * .3415 + .3; act(f, 'dance', { dur: T, shy: true, move: true, tick(f, dt, a, q) { const t = a.t * 9.2, k = smooth(0, .2, a.t) * (1 - smooth(T - .3, T, a.t)); f.s.want = Math.sin(t) * .26 * k; q.tx *= 1 + .08 * k * Math.cos(t * 2); q.ty *= 1 - .08 * k * Math.cos(t * 2); f.s.pose.bend -= Math.sin(t) * .03 * k; if (t > a.n * Math.PI && a.n < m) { S.tone(SONG[a.n], { v: .15, len: .35 }); FX.notes(f.s.cx + (a.n % 2 ? 60 : -60), f.headY, 1); f.s.squash(-120); if (a.n % 3 === 0) f.cry(.8); a.n++; } } }); }
give('pig', {
  init() { art('mudpool'); },
  tap(f, z, p, n) {
    const q = Q(f); if (on(f, p, 'o', .13)) { q.snT = 4; q.snot = (q.snot || 0) + 1; if (q.snot > 3) popSnot(f, q); else { snd('stretch', f, .3, .8 + .2 * q.snot); if (q.snot === 1) f.cry(); else snd('snort', f, .4, 1.1); f.s.squash(-170); f.s.poke(p.x, p.y, 260); } return true; }
    if (z !== 'belly') { if (gag(n)) return false; if (n % 3 === 0 && !f.slot && f.mud < .05 && !(q.mudT > W.t) && mudRun(f)) return true; jig(f, n % 3 === 0 ? 7 : 2 + n % 3); return true; }   // 엉덩이춤, 세 번째에는 진흙이 그리워서 웅덩이로
    const a = f.pt('b', P1), i = q.nt = ((q.nt || 0) + 1) % 14; if (n % 3 === 1) f.cry(.9); snd('tramp', f, .45, .8 + .06 * (n % 4)); S.tone(SONG[(i + 13) % 14], { v: .15, len: .35 }); q.jg = 1; f.s.squash(-200); f.s.poke(a.x, a.y, 760, .34); FX.ring(a.x, a.y, 170, [1, .85, .85], .3, .8); FX.notes(a.x + (n % 2 ? 70 : -70), a.y - 60, 1); if (n % 3 === 0) { f.laugh(true); if (up(f)) f.s.push(0, -520); } return true;   // 배를 톡하면 둥둥 북. 톡할 때마다 작은 별이 한 음씩, 배는 출렁출렁
  },
  // 엉덩이춤. 가끔은 진흙이 그리워서 웅덩이로
  idle(f, q) {
    if (f.mud < .05 && !(q.mudT > W.t) && chance(.4) && mudRun(f)) return;
    jig(f, 7);
  },
  update(f, dt, q) {
    // 배를 문지르면 작은 별이 한 음씩, 한 마디가 끝나면 꿀꿀
    const l = stroke(f); if (l && ST.v > .46) { q.mel = (q.mel || 0) + l; if (q.mel > 58) { q.mel = 0; const i = q.nt = ((q.nt || 0) + 1) % 14, p = f.ptr, c = [[1, .5, .62], [1, .76, .25], [.45, .75, 1], [.55, .85, .5]][i % 4]; S.tone(SONG[(i + 13) % 14], { v: .2, len: .4 }); FX.notes(p.x, p.y - 30, 1, c); f.s.squash(i % 2 ? 150 : -150); f.s.poke(p.x, p.y, 240); if (i % 7 === 0) f.cry(); } }
    if (q.jg > 0) { q.jg = Math.max(0, q.jg - dt * 1.5); const w = Math.sin(q.jg * 26) * q.jg; q.tx *= 1 + .17 * w; q.ty *= 1 - .11 * w; } if (q.snot) { if ((q.snT -= dt) < 0) { q.snot = 0; } } q.sk = lerp(q.sk || 0, q.snot || 0, Math.min(1, dt * 12)); if (q.snot && f.held && f.s.speed > 900) popSnot(f, q);
    if (q.run > 0 && !f.ptr && (q.run -= dt) <= 0 && f.mud < .05) mudRun(f);
  },
  draw(f, R, q) { if (q.sk > .04) { const o = f.pt('o', P1), r = f.h * (.09 + .125 * q.sk) * (1 + .06 * Math.sin(W.t * 5)), x = o.x + f.w * .06, y = o.y + r * .45; FX.icon(K.ball, x, y, r * .97, [.66, 1, .80], .46); FX.icon(K.bubble, x, y, r * 1.08, [.9, 1, .94], 1); FX.icon(K.ball, x - r * .2, y - r * .22, r * .16, [1, 1, 1], .9); } },
});
W.on('clean', f => { if (f.id === 'pig' && !(Q(f).mudT > W.t)) Q(f).run = 2.6; });

// ================= 병아리 ================= 마지막에 만진 친구를 졸졸 따라다니다가 머리 위에 폴짝
const feather = (x, y, n = 3) => FX.burst(K.feather, x, y, n, { sp: 240, s: 34, s1: 26, g: 70, dr: 2.2, life: 1.6, c: [1, .88, .4], vr: 2, wob: 30, fout: .4 }), SUN = { x: -.5, y: -.75, r: 1, g: .96, b: .84, rim: .26, spec: .08 };
// 아기 병아리: 엄마 몸을 작게 줄인 진짜 말랑이. 엄마 뒤를 한 줄로 쫄래쫄래, 톡하면 폴짝 삐약
class Chicky extends Thing {
  constructor(m, i) {
    const l = W.placeAt(m.s.cx).band[1] + 2; super({ x: m.s.cx, y: l, lane: l, z: l + i * .01, w: m.W0 * .36, h: m.H0 * .36, drag: false }); this.m = m; this.i = i; this.t = 0; this.hT = .1; this.pt = rnd(1, 4); const s = this.s = new Soft(m.skin.s.sh, m.s.cx, m.lane - 70, this.w, this.h), y = this.lane; s.guard(m.s.gu, m.s.gv, m.s.gru, m.s.grv); s.k = m.s.k; s.floor = () => y; s.setV((i - 1) * 210 + rnd(-30, 30), -640); s.squash(-300);
  }
  bye() { if (this.dead) return; FX.poof(this.x, this.y - 30, .5, [1, .93, .6]); S.play('pop', { x: this.x, v: .4, p: 1.4 }); W.remove(this); if (!this.m.dead) this.m.s.squash(-160); }
  update(dt) {
    const s = this.s, m = this.m, q = Q(m), home = this.t > 15; this.t += dt; if (m.dead || m.hide || m.glass || m.curled || this.t > 22) { this.bye(); return; } const n = Math.max(1, Math.ceil(dt * 120 - .05)); for (let i = 0; i < n; i++) s.step(dt / n); this.x = s.cx; this.y = s.cy + s.foot; s.pose.sy = 1 + .02 * Math.sin(this.t * 4 + this.i);
    if (s.air || (this.hT -= dt) > 0) return; const tx = home ? m.s.cx : m.s.cx - (q.kd || 1) * (m.w * .5 + 40 + this.i * 66), d = tx - s.cx, e = Math.abs(d); if (home && e < 46) { this.bye(); return; }
    if (e > 24) { s.setV(clamp(d * 3.4, e > 400 ? -900 : -330, e > 400 ? 900 : 330), e > 400 ? -520 : -270); s.squash(-130); this.hT = .04; if (chance(.3)) S.play('hop', { x: this.x, v: .1, p: 1.6 }); } else if ((this.pt -= dt) < 0) { this.pt = rnd(2, 6); s.setV(0, -380); this.peep(.35); }
  }
  peep(v) { S.cry('chick', { x: this.x, v, gap: .3 }); FX.notes(this.x, this.y - this.h, 1, [1, .8, .3]); }
  tap() { this.s.setV(rnd(-80, 80), -820); this.s.spin(chance(.5) ? 10 : -10); this.s.squash(-300); this.peep(.8); feather(this.x, this.y - 40, 3); }
  draw() { const s = this.s, p = W.placeAt(s.cx); W.shadow(s.cx, this.lane - 3, this.w * .95, .3 * clamp(1 - (this.lane - this.y) / 400, .2, 1)); this.m.skin.draw(s, p.def.lamp && p.def.lamp(p, this.m) || SUN); }
}
// 머리 위에 올라앉기: 태워 준 친구가 들리든 욕조에 들어가든 정수리를 따라가요
function ride(f, o) { const q = Q(f); q.cr = crown(o); q.host = o; q.sit = 0; f.put({ solo: true, noSh: true, pad: 0, get z() { return o.z + .5; }, put(t) { const a = o.s.at(.5, q.cr, P1); t.sitAt(a.x, a.y, { floor: a.y }); t.s.squash(360); }, out() { q.host = null; q.far = W.t + 3; } }); snd('squish', f, .5, 1.5); f.cry(); o.s.squash(200); FX.hearts(f.s.cx, f.headY, 2); }
// 앞을 막은 친구 위로 파닥파닥 넘어가기
function over(f, x) { Q(f).lg = 0; act(f, 'over', { dur: 1, shy: true, on(f, a) { sail(f, a, f.lane); leap(f, x, f.lane, .52); snd('flap', f, .5, 1.25); feather(f.s.cx, f.s.cy, 1); }, tick(f, dt, a, q) { q.tx *= 1 + .14 * Math.sin(W.t * 48); if (a.t > .2 && !f.s.air) return true; } }); }
const rides = (o, f) => W.friends.some(t => t !== f && (t.pw && t.pw.host === o || t.onTop === o || t.slot && t.slot.ride && t.slot.ride.host === o));
give('chick', {
  // 톡하면 파닥파닥. 거듭 톡하면 점점 높이
  tap(f, z, p, n) { if (n > 12) return false; const q = Q(f); f.launch(rnd(-80, 80), -(420 + 75 * Math.min(6, n))); q.fl = 1.4; snd('flap', f, .6, 1.1); f.cry(); feather(f.s.cx, f.s.cy, 3); return true; },
  thrown(f) { Q(f).fl = 3; feather(f.s.cx, f.s.cy, 4); return false; },
  // 물에서는 고무 오리처럼 동동 높이 떠요
  water(f, w, h) { f.s.vcy -= G * .95 * (f.sub || 0) * h; },
  idle(f, q) { if (q.kids && q.kids.some(k => !k.dead)) { f.cry(); f.hop(0, 1.4); return; } act(f, 'kids', { dur: 1.5, shy: true, on() { q.kids = []; q.kd = f.s.cx > W.cam.x + W.vw / 2 ? 1 : -1; f.cry(); f.s.squash(300); }, tick(f, dt, a) { if (a.n < 3 && a.t > .3 + a.n * .24) { q.kids.push(W.add(new Chicky(f, a.n))); a.n++; snd('pop', f, .7, 1 + .15 * a.n); f.s.squash(-340); feather(f.s.cx, f.s.cy, 2); } } }); },
  sit(f) { if (Q(f).host) { f.cry(); f.s.squash(-420); feather(f.s.cx, f.s.cy, 2); } else cheer(f); },
  update(f, dt, q) {
    const s = f.s, L = W.lead; if (Math.abs(s.vcx) > 60 && !f.held) q.kd = Math.sign(s.vcx);
    if (q.fl > 0) { q.fl -= dt; const up = f.mode === 'free' && s.air; if (up) { s.grav = 1000; if (s.cy < 150 && s.vcy < 0) s.vcy *= Math.exp(-dt * 12); q.tx *= 1 + .17 * Math.sin(W.t * 48); q.ty *= 1 - .06 * Math.sin(W.t * 48); if (chance(dt * 4)) feather(s.cx, s.cy, 1); } if (q.fl <= 0 || !up && q.fl < 1.2) { q.fl = 0; if (f.mode !== 'bubble') s.grav = G; } }
    if (f.inW && !f.ptr && !doing(f, 'dabble')) { s.want = Math.sin(W.t * 2.4) * .16; q.wv = true; } else if (q.wv) { q.wv = false; if (!f.held) s.want = f.seat && f.seat.lean || 0; }
    if (q.host) { const o = q.host; q.sit += dt; if (o.dead || o.hide || o.glass || o.mode === 'bubble' || o.curled || q.sit > 1 && L && L !== o && L !== f || q.sit > 28) { f.launch((L && L.s.cx < s.cx ? -1 : 1) * 260, -560); if (q.sit > 28) q.far = W.t + 25; q.fl = 1; return; } const a = o.s.at(.5, q.cr, P1), v = o.s.vcx; seatTo(f, a.x, a.y + 5, true); s.want = o.s.a * .8 + clamp(-v * .0005, -.35, .35); if (Math.abs(v) + Math.abs(o.s.vcy) > 1100 && chance(dt * 3)) { f.cry(.6); feather(s.cx, s.cy, 1); q.tx *= 1.1; } return; }
    if (!L || L === f || L.dead || L.hide || L.glass || f.mode !== 'free' || f.ptr || f.pausedMind || doing(f) || q.far > W.t || f.dizzy > 0 || L.mode === 'sleep') { q.nr = 0; return; } if (s.air) { q.lg = (q.lg || 0) + dt; return; } const d = L.s.cx - s.cx, e = Math.abs(d); if (e > 1100 || W.night > .6 && !L.held) return;
    f.act = null; f.tNext = 1.5; f.lookAt = null; if (e > f.w * .5 + L.w * .45) { q.nr = Math.max(0, (q.nr || 0) - dt); if ((q.lg = (q.lg || 0) + dt) > .9) over(f, s.cx + Math.sign(d) * Math.min(e, 380)); else dash(f, L.s.cx, 120); return; } q.lg = 0;
    // 가까이 왔으면 머리 위로 폴짝(다른 친구가 이미 타고 있으면 옆에서 기다려요)
    if ((q.nr = (q.nr || 0) + dt) > .34 && L.s.speed < 330 && !(L.slot && L.slot.shield) && !rides(L)) { const y = L.s.at(.5, crown(L), P1).y; act(f, 'up', { dur: 1, shy: true, on() { leap(f, L.s.cx, y - 6, .5); q.fl = .55; snd('flap', f, .7, 1.2); }, tick(f, dt, a) { if (a.t < .45) { s.vcx += (L.s.cx - s.cx) * dt * 8; return; } if (Math.abs(L.s.cx - s.cx) < L.w * .6 && !L.dead && !L.glass && !L.hide && !L.curled && L.mode !== 'bubble' && !(L.slot && L.slot.shield) && !rides(L, f)) { q.fl = 0; s.grav = G; ride(f, L); } return true; } }); }
  },
});
// 재채기·방귀·바람에는 데굴데굴 날아가요
W.on('blow', (x, y, d, k, by) => { for (const f of W.friends) if (f.id === 'chick' && f !== by && Math.abs(f.s.cx - x) < 420 && f.mode !== 'held' && !f.glass && (!f.slot || Q(f).host) && (f.s.cx - x) * d > -60) { f.launch(d * (420 + 260 * k), -440, d * 9); Q(f).fl = 1.6; Q(f).far = W.t + 1.5; feather(f.s.cx, f.s.cy, 5); f.cry(); } });

// ================= 토끼 ================= 화면 위로 사라졌다가, 하늘에서 무언가와 함께 돌아와요
class Birdy extends Thing {
  constructor(x, y, d) { super({ x, y, z: 4000, w: 108, h: 91, drag: false, ghost: true }); this.d = d; this.t = 0; S.play('flap', { x, v: .7, p: 1.2 }); feather(x, y, 2); }
  hit() { return false; }
  update(dt) { this.t += dt; this.x += this.d * 250 * dt; this.y -= (170 + 60 * Math.sin(this.t * 6)) * dt; if (this.y < -70) W.remove(this); }
  draw(R) { const u = Math.sin(this.t * 24) > 0; spr(R, art(u ? 'bird_b' : 'bird_a'), this.x, this.y + (u ? 0 : 7), this.w * this.d, this.h, -.16 * this.d); }
}
function skyJump(f, k = .5) {
  act(f, 'sky', { dur: 12, move: true, on(f, a, q) { const s = f.s; q.gift = ((q.gift === undefined ? Math.random() * 4 | 0 : q.gift) + 1) % 4; q.hat = q.star = q.bird = q.rain = 0; sail(f, a, f.lane); s.grav = 1500; s.setV(0, -(1780 + 300 * k)); s.squash(-560); f.thrown = f.flew = false; f.cry(); snd('boing', f, .3, .85 + .3 * k); snd('whoosh', f, .3, 1.2); FX.dust(f.x, f.y, 1); FX.ring(f.x, f.y - 8, 300, [1, 1, 1], .35, .6); }, end(f, a, q) { q.fall = 0; }, tick(f, dt, a, q) {
    const s = f.s, g = q.gift; f.want1 = 1.35;
    if (a.n === 0) { if (chance(dt * 18)) FX.add({ k: K.streak, x: s.cx + rnd(-60, 60), y: s.cy + f.h * .5, vy: 300, s0: 60, s1: 20, life: .3, a: .7, z: 0, rot: Math.PI / 2 }); if (s.cy < -240) { a.n = 1; a.w = rnd(.5, .9); s.grav = 0; s.set(s.cx, -420); for (const o of W.friends) if (o !== f && W.seen(o.x, 0) && !o.look) watch(o, f, 2.4); } else if (!s.air && a.t > .3) return true; return; }
    if (a.n === 1) { s.setV(0, 0); if ((a.w -= dt) > 0) return; a.n = 2; a.t1 = a.t; q.fall = g + 1; s.set(edge(s.cx, 170), -300); if (g === 1 || g === 2) { s.setV(0, 420); snd(g === 1 ? 'whoosh' : 'magic', f, .3, 1.1); } else { s.grav = G * .62; s.setV(0, 500); snd('whoosh', f, .35, .9); } return; }
    // 양산과 구름은 살랑살랑, 별과 새는 슈웅
    if (g === 1 || g === 2) { const t = a.t - a.t1; s.vcy += ((g === 1 ? 300 : 340) - s.vcy) * Math.min(1, dt * 5); s.vcx = Math.cos(t * 2.6) * 150; s.want = Math.sin(t * 2.6) * .16; } else if (g === 0 && chance(dt * 15)) FX.add({ k: K.star, x: s.cx + rnd(-50, 50), y: s.cy - f.h * .5, vy: -60, s0: 30, s1: 8, life: .6, c: [1, .86, .3], vr: 6, z: 0 });
    if (s.air || a.t < a.t1 + .25) return; const H = f.headY; s.setV(0, 0); s.squash(g === 1 ? 260 : 680); f.cry(); snd(g === 1 ? 'hop' : 'flop', f, .45, .9); FX.dust(f.x, f.y - 3, .7);
    if (g === 0) { q.star = 3.2; FX.stars(s.cx, s.cy, 6); snd('sparkle', f, .4); } else if (g === 1) FX.poof(s.cx, H - 120, .7, [1, .8, .85]); else if (g === 2) { q.hat = 9; snd('poof', f, .35, 1.2); FX.poof(s.cx, f.y - 20, .7); } else q.bird = 2.6;
    if (g !== 1) { W.shake(2); for (const o of W.friends) if (o !== f && Math.abs(o.s.cx - s.cx) < 560) W.after(Math.abs(o.s.cx - s.cx) / 1600, () => jolt(o, 1.2), o); } return true;
  } });
}
// 톡하면 깡충깡충. 귀는 뛰어오를 때 눌리고 내려올 때 펄럭
const RAB_X = grid([1, .5, .1, 0, 0, 0, 0], [-1, -.8, -.45, 0, .45, .8, 1]), RAB_Y = grid([1, .62, .22, 0, 0, 0, 0], [1, 1, 1, 1, 1, 1, 1]);
function hops(f, n, k) { act(f, 'hops', { dur: 3, shy: true, tick(f, dt, a) { if (f.air || f.hopT > 0) return; if (a.n >= n) return true; a.n++; f.hop(a.n % 2 ? 46 : -46, k + .4 * a.n); } }); }
give('rabbit', {
  init(f, q) { for (const n of ['parasol', 'cloud_small', 'bird_a', 'bird_b']) art(n); ears(f, q, RAB_X, RAB_Y, -.10, -.11); },
  tap(f, z, p, n) {
    const q = Q(f), u = f.s.inv(p.x, p.y, P1); if (q.bird > 0) { q.bird = .01; return true; } if (q.hat > 0 && u.v < .4) { q.rain = 1.3; q.hat = Math.max(q.hat, 1.6); snd('bubble', f, .7); f.s.squash(260); return true; }   // 구름 모자를 톡하면 비가 주룩
    if (doing(f, 'sky')) { f.cry(); f.s.wobble(280); return true; } if (gag(n)) return false; f.cry(); q.et = .9;
    if (u.v < .24 && n % 3) { act(f, 'ears', { dur: .8, tick(f, dt, a) { if (a.t > a.n * .1) { const e = f.s.at(a.n % 2 ? .3 : .7, .08, P1); f.s.poke(e.x + (a.n % 2 ? -26 : 26), e.y, 900, .2); a.n++; } } }); snd('boing', f, .15, 1.6); return true; }   // 귀를 톡하면 쫑긋쫑긋
    if (f.mode !== 'free') { f.s.squash(-400); return true; } if (f.air) { f.s.setV(f.s.vcx, -720); f.s.squash(-260); snd('hop', f, .3, 1.3); q.up = n % 3 === 0; }   // 뛰는 중에 톡하면 한 번 더 폴짝
    else if (z === 'foot' || n % 3 === 0) skyJump(f, .5); else hops(f, n % 3 + 1, .5 * (n % 3)); if (n % 3 === 2) W.after(.9, () => f.say('깡충깡충!', { again: 8 }), f); return true;
  },
  // 꾹 누르면 움츠렸다가, 놓으면 슈우웅
  hold(f, z, p) { if (f.mode !== 'free' || f.air || z === 'head') return false; const q = Q(f); q.hp = p; q.ch = 0; return true; },
  thrown(f) { Q(f).ball = 4; return false; },
  // 던지면 고무공처럼 통통통통
  land(f, v) { const q = Q(f); if (doing(f, 'sky')) return true; if (!(q.ball > 0) || v < 230 || f.held) { q.ball = 0; return false; } q.ball--; f.s.setV(f.s.vcx * .96, -Math.min(1250, v * .82)); f.s.squash(-200); snd('boing', f, .15 + v / 7000, 1.5 - .12 * q.ball); FX.stars(f.x, f.y - 10, 3, { sp: 240 }); return true; },
  idle(f) { if (chance(.5)) skyJump(f, .2); else { f.cry(); hops(f, 4, .3); } },
  update(f, dt, q) {
    let e = f.s.air && f.mode !== 'slot' ? f.s.vcy / 800 : 0; if (q.et > 0) { q.et -= dt; e += Math.sin(q.et * 19) * Math.min(1, q.et * 3); } q.ear += (clamp(e, -1, 1) - q.ear) * Math.min(1, dt * 16);
    if (q.up && !f.air) { q.up = false; if (f.mode === 'free') skyJump(f, .5); }
    if (q.hp) { const p = q.hp; if (f.ptr === p && p.mode === 'press') { q.ch = Math.min(1, q.ch + dt / .9); q.ty *= 1 - .42 * q.ch; q.tx *= 1 + .24 * q.ch; f.shut = q.ch > .7 ? .1 : 0; f.s.wobble(Math.sin(W.t * 60) * 46 * q.ch); S.keep('rab', 'stretchL', .3, .8 + .7 * q.ch, f.x); } else { q.hp = null; if (p.mode === 'press' && f.mode === 'free' && !f.air) skyJump(f, q.ch); } }
    if (q.hat > 0) { q.hat -= dt; if (q.rain > 0) { q.rain -= dt; if (chance(dt * 34)) drop(f.s.cx + rnd(-90, 90), f.headY - 40, 0, 120, { s: 15, p: .8 }); S.keep('rrain', 'shower', .3, 1.3, f.x); if (q.rain <= 0) q.hat = 0; } if (q.hat <= 0) { q.hat = q.rain = 0; FX.poof(f.s.cx, f.headY - 40, .8); snd('poof', f, .3); } }
    if (q.star > 0) { q.star -= dt; if (q.star <= 0) FX.stars(f.s.cx, f.headY - 40, 8); } if (q.bird > 0) { q.bird -= dt; if (q.bird <= 0) { q.bird = 0; const a = f.s.at(.5, .26, P1); W.add(new Birdy(a.x, a.y - 50, a.x > W.cam.x + W.vw / 2 ? -1 : 1)); f.s.squash(-160); } }
  },
  under(f, R, q) { if (q.fall === 2) { const a = f.s.at(.5, .5, P1); spr(R, art('parasol'), a.x, a.y, 340, 345, f.s.a * 1.3, .5, .97); } },
  draw(f, R, q) {
    if (q.fall === 3) { const a = f.s.at(.5, .93, P1); spr(R, art('cloud_small'), a.x, a.y + 20, 300, 216, f.s.a * .4); } if (q.hat > 0) { const a = f.s.at(.5, .12, P1), k = Math.min(1, q.hat * 5) * f.size; spr(R, art('cloud_small'), a.x, a.y - 14 + Math.sin(W.t * 3) * 3, 210 * k, 151 * k, f.s.a + f.s.sw * .5); }
    if (q.star > 0) { const a = f.s.at(.5, .08, P1), k = Math.min(1, q.star * 4); FX.icon(K.star, a.x, a.y - 44 + Math.sin(W.t * 5) * 6, 84 * k, [1, .85, .28], 1, Math.sin(W.t * 4) * .3); FX.icon(K.glow, a.x, a.y - 44, 170 * k, [1, .9, .5], .35, 0, true); }
    if (q.bird > 0 || q.fall === 4) { const a = f.s.at(.5, .24, P1); spr(R, art('bird_a'), a.x, a.y - 42 + Math.abs(Math.sin(W.t * 7)) * -5, 108 * (a.x > W.cam.x + W.vw / 2 ? -1 : 1), 91, f.s.a); }
  },
});

// ================= 강아지 ================= 던진 것은 뭐든 물어 오고, 화면도 지저분한 친구도 할짝할짝
const grabbable = t => t instanceof Item && !t.dead && !t.hide && !t.held && !t.slot && !t.ins && !t.inW && !t.hook && !(t.fixed && !t.mine) && t.w < 210 && t.drag !== false && t.kind !== 'pot';
class Bone extends Item {
  constructor(x, y, l) { super({ art: 'pa_bone', w: 124, h: 60, x, y, lane: l, bounce: .42, wt: .3, spinny: true, snd: 'tok' }); this.life = 45; }
  tick(dt) { if (this.held || this.mine) { this.life = Math.max(this.life, 12); return; } if ((this.life -= dt) < 0) { FX.poof(this.x, this.y - 30, .6); S.play('poof', { x: this.x, v: .3 }); W.remove(this); } }
}
// 물고 다니기: 물건을 입 앞에 붙여 둬요
function carry(f, t, dt) { const m = f.pt('m', P2), k = Math.min(1, dt * 22); t.x += (m.x - t.x) * k; t.y += (m.y + t.h * .5 + 4 - t.y) * k; t.rot += (f.s.a - t.rot) * k; t.z = f.z + 1; t.vx = t.vy = 0; if (t.awayT) t.awayT = 0; f.mouthTo = .5; }
function letGo(t, vx, vy) { if (!t.mine) return; t.mine = null; t.fixed = false; t.sleep = 0; t.on = false; if (!t.held) { t.vx = vx; t.vy = vy; t.z = t.lane; } }
// x0: 아이가 놓은 자리. 뛰어가서 덥석 물고, 그 자리로 돌아와 앞에 툭
function fetch(f, t, x0) {
  act(f, 'fetch', { dur: 9, shy: true, on(f, a) { f.cry(); f.s.squash(-420); f.lookAt = t; sail(f, a, f.lane); }, end(f, a) { f.lookAt = null; if (t.mine === f) letGo(t, 0, -120); }, tick(f, dt, a) {
    if (t.dead || t.held || !a.n && !grabbable(t)) return true; if (a.t < .15) return; const s = f.s;
    if (!a.n) { const b = W.placeAt(s.cx).band; deep(f, f.lane + clamp(clamp(t.lane, b[0], b[1]) - f.lane, -260 * dt, 260 * dt)); const d = dash(f, t.x); if (d < 64 && t.y > s.cy - f.h * .1) { a.n = 1; t.mine = f; t.fixed = true; snd('chomp', f, .6); f.gape(.2, 1.6); s.squash(300); f.lookAt = null; } else if (d < 70 && t.on && t.y < s.cy - f.h * .4) { if (f.hopT <= 0 && !s.air) { f.hopT = .5; s.setV(0, -940); s.squash(-300); f.cry(.6); } if (a.t > 4) return true; } return; }
    carry(f, t, dt); f.joy = 1; if (dash(f, x0) > 60) { a.w = 0; return; } if ((a.w = (a.w || 0) + dt) < .22) return; const d = x0 > W.cam.x + W.vw / 2 ? -1 : 1; t.lane = f.lane + 2; letGo(t, d * 130, -560); s.squash(-420); f.cry(); FX.hearts(s.cx, f.headY, 4); wag(f); return true;
  } });
}
// 던져 준 쪽으로 되돌아 뛰어와서 폴짝
function back(f, x) { act(f, 'again', { dur: 4, shy: true, on(f, a) { f.cry(); sail(f, a, f.lane); }, tick(f, dt, a) { if (dash(f, x) < 60 && !f.s.air) { f.s.setV(0, -560); f.cry(); FX.hearts(f.s.cx, f.headY, 3); W.after(.35, () => { if (easy(f)) wag(f); }, f); return true; } } }); }
// 온몸으로 꼬리 치기
function wag(f, t = 1.2) { act(f, 'wag', { dur: t, move: true, tick(f, dt, a) { const k = 1 - a.t / a.dur; f.s.want = Math.sin(a.t * 26) * .22 * k; f.s.pose.bend += Math.cos(a.t * 26) * .04 * k; if (chance(dt * 9)) f.s.squash(-90); } }); }
// 화면 핥기: 얼굴이 쑥 다가와서 할짝할짝. 혀가 지나간 자리는 화면에 묻은 얼룩도 닦여요
function lick(f) {
  if (doing(f, 'lick')) return; act(f, 'lick', { dur: 1.7, on(f, a, q) { q.ld = 0; }, end(f, a, q) { q.lick = 0; }, tick(f, dt, a, q) {
    const k = smooth(0, .22, a.t) * (1 - smooth(1.35, 1.65, a.t)); q.tx *= 1 + .5 * k; q.ty *= 1 + .5 * k; q.lick = k; f.want1 = 1.3; f.shut = a.t > 1.2 ? .2 : 0; if (a.n === 3 && a.t > 1.4) { a.n = 4; f.laugh(true); }
    if (a.n < 3 && a.t > .2 + a.n * .38) { a.n++; snd('slurp', f, .6, 1.2 + .08 * a.n); f.s.squash(-200); f.s.wobble(a.n % 2 ? 260 : -260); if (Glass.n) { const m = f.pt('m', P2); FX.sparkle(m.x, m.y, 4, 160, { z: 2 }); } else Glass.drops(2); }
    if (a.n && a.n < 4 && Glass.n) { const u = (a.t + .18 - a.n * .38) / .38; if (u < 1) { const m = f.pt('m', P2); Glass.wipe(m.x - W.cam.x + (a.n % 2 ? 1 : -1) * lerp(-200, 200, u), m.y + (a.n - 2) * 78, 0); } }
  } });
}
// 곁에 진흙이나 꿀이 묻은 친구가 있으면 뛰어가서 얼굴을 싹싹 핥아 줘요
const messy = o => easy(o) && o.mud > .03;
function lickPal(f, o) {
  const d = o.s.cx < f.s.cx ? -1 : 1; act(f, 'lickpal', { dur: 3, shy: true, on(f) { f.cry(); f.lookAt = o; f.lane = Math.min(o.lane + 2, W.placeAt(f.s.cx).band[1]); leap(f, o.s.cx - d * (o.w + f.w) * .47, f.lane, .42); o.act = null; o.tNext = 3; watch(o, f, 2.2); }, end(f, a, q) { f.lookAt = null; q.lick = 0; }, tick(f, dt, a, q) {
    if (o.dead || o.ptr || o.mode !== 'free' || a.n > 6) return true; if (a.t < .5) return; f.act = o.act = null; o.tNext = Math.max(o.tNext, .8); q.ld = d; q.lick = Math.min(1, q.lick + dt * 8 || 0); f.want1 = 1.3; f.s.pose.bend += d * .055; f.s.wobble(d * 14); if (a.t < .5 + a.n * .27) return; if (++a.n > 6) { o.laugh(true); f.laugh(); FX.hearts((f.s.cx + o.s.cx) / 2, o.headY, 4); return; }
    const A = o.an, k = (a.n * .618) % 1; o.skin.wipe('paint', lerp(A.f[0], A.m[0], k) + (a.n % 3 - 1) * .18, lerp(A.f[1] - .04, A.m[1] + .06, k), .24, .85); snd('slurp', f, .5, 1.1 + .06 * a.n); f.s.squash(-160); o.shut = .3; const c = o.pt('o', P1); o.s.poke(c.x - d * 20, c.y, 330, .2);
  } });
}
// 혀: 입 안쪽에서 나와 아랫입술 위로 짧고 둥글게 날름. 입 양옆 두 점으로 자리·크기·기울기를 재서 얼굴이 커져도 입에 붙어 있어요. 크게 웃는 입에는 제 혀가 그려져 있어서 숨겨요. 옆 친구를 핥을 때는 옆으로 내밀어 아래에서 위로 쓸어 올려요
function tongue(f, R, q) {
  const t = q.a ? q.a.t : 0, m = f.an.m, a = f.s.at(m[0] - .1, m[1] - .012, P1), b = f.s.at(m[0] + .1, m[1] - .012, P2), w = Math.hypot(b.x - a.x, b.y - a.y) * .54; let r = Math.atan2(b.y - a.y, b.x - a.x), u, k = q.lick * (1 - f.skin.f.big);
  if (q.ld) { u = t > .5 ? Math.sin((t - .5) / .27 % 1 * Math.PI) : 0; r -= q.ld * (.75 + .75 * u); k *= 1.45 + .4 * u; }
  else { u = Math.abs(Math.cos((t - .3) / .38 * Math.PI)); r += Math.sin((t - .3) / .38 * Math.PI) * .16; k *= (.45 + .75 * u) * smooth(.04, .2, t) * (1 - smooth(1.16, 1.34, t)); }
  if (k > .1) spr(R, art('pa_tongue'), (a.x + b.x) / 2, (a.y + b.y) / 2, w * Math.min(1, .7 + .4 * k), w * k, r, .5, 0);
}
// 제 꼬리를 잡으려고 빙글빙글
function chase(f) { twirl(f, 3); act(f, 'chase', { dur: 1.5, move: true, tick(f, dt, a) { f.s.want = Math.sin(a.t * 13) * .14; if (a.t > a.n * .3) { a.n++; f.hop(0, .3); } }, end(f) { if (f.mode === 'free') { f.dizzy = Math.max(f.dizzy, .6); f.laugh(); } } }); }
// 벌러덩 누워 발차기. 배를 문지르는 동안, 또는 톡하면 잠깐
function belly(f) {
  const b = Q(f).a; if (b && b.name === 'belly') { b.w = -.6; f.tickle(); return; } act(f, 'belly', { dur: 12, move: true, on(f, a) { a.d = chance(.5) ? 1 : -1; a.w = -.6; f.tickle(); snd('flop', f, .4, 1.2); }, end(f) { if (f.mode === 'free' && !f.air) { f.hop(0, 1.4); f.cry(); } }, tick(f, dt, a) { a.w = stroke(f) ? 0 : a.w + dt; f.s.want = a.d * 1.35; f.s.right = .8; f.s.wobble(Math.sin(W.t * 34) * 70); f.shut = .1; f.want1 = 1.4; if (chance(dt * 3)) FX.hearts(f.s.cx, f.s.cy - 60, 1); if (a.w > .8) return true; } });
}
// 처진 귀는 뛰었다 내려올 때 팔랑
const PUP_X = grid([.2, .6, 1, .7, 0, 0, 0], [-1, -.3, 0, 0, 0, .3, 1]), PUP_Y = grid([.2, .6, 1, .7, 0, 0, 0], [1, .3, 0, 0, 0, .3, 1]);
give('puppy', {
  init(f, q) { art('pa_bone'); art('pa_tongue'); ears(f, q, PUP_X, PUP_Y, .07, -.10); const fr = f.free; f.free = function () { halt(f); fr.call(this); }; },   // 문 채로 집에 가도 물건은 놓고 가요
  // 얼굴은 할짝, 배는 벌러덩, 다른 데는 멍멍 꼬리 치다가 세 번째에 꼬리 잡기
  tap(f, z, p, n) {
    if (gag(n)) return false; if (z === 'nose' || z === 'mouth' || on(f, p, 'o', .10)) { lick(f); return true; } if (z === 'belly' && (up(f) || doing(f, 'belly'))) { f.cry(); belly(f); return true; }
    const o = up(f) && n % 3 && pal(f, 460, messy); if (o) { lickPal(f, o); return true; } f.cry(); if (up(f) && n % 3 === 0) { chase(f); return true; } wag(f); if (up(f)) f.hop(0, .7 + .4 * (n % 3)); return true;
  },
  // 던지면 신나서 던져 준 쪽으로 되돌아 뛰어와요. "또!"
  thrown(f, p) { const q = Q(f); q.agT = 0; q.again = edge(p.x - Math.sign(f.s.vcx || 1) * 230, 130); return false; },
  // 뼈다귀를 물고 나와 앞에 툭, 엉덩이를 들고 "놀자!"
  idle(f, q) {
    const o = pal(f, 460, messy); if (o) { lickPal(f, o); return; } let b = q.bone; if (b && !b.dead && b.held) { f.cry(); wag(f); return; } if (b && (b.dead || !grabbable(b))) b = null; if (b && Math.abs(b.x - f.s.cx) > 130) { fetch(f, b, f.s.cx); return; }
    act(f, 'bone', { dur: 2.6, shy: true, move: true, on() { if (!b) { b = q.bone = W.add(new Bone(f.s.cx, f.pt('m', P1).y + 30, f.lane + 2)); snd('tok', f, .5, 1.2); } b.mine = f; b.fixed = true; }, end() { if (b.mine === f) letGo(b, 0, -100); }, tick(f, dt, a) {
      const d = f.s.cx > W.cam.x + W.vw / 2 ? -1 : 1; if (b.held || b.dead) return true; if (!a.n) { carry(f, b, dt); f.s.want = Math.sin(a.t * 24) * .12; if (a.t > .75) { a.n = 1; letGo(b, d * 210, -430); snd('whoosh', f, .3, 1.4); f.s.squash(-300); } return; }
      const k = smooth(.95, 1.15, a.t) * (1 - smooth(2.2, 2.5, a.t)); q.ty *= 1 - .22 * k; q.tx *= 1 + .1 * k; f.s.want = d * .16 * k + Math.sin(a.t * 26) * .05 * k; f.lookAt = null; if (a.n === 1 && a.t > 1.2) { a.n = 2; f.cry(); }
    } });
  },
  update(f, dt, q) {
    q.ear += (clamp((f.s.air && f.mode !== 'slot' ? f.s.vcy / 700 : 0) + Math.min(.7, Math.abs(f.s.w0) * .1), -1, 1) - q.ear) * Math.min(1, dt * 16);
    if (q.toy) { const e = W.t - q.toyT; if (e > 3 || !grabbable(q.toy)) { if (e > .2) q.toy = null; } else if (e > .3 && easy(f)) { const t = q.toy; q.toy = null; fetch(f, t, q.toyX); } }
    if (q.again !== undefined) { if (f.mode !== 'free' || f.ins) q.again = undefined; else if (f.s.air) q.agT = 0; else if ((q.agT += dt) > .35) { const x = q.again; q.again = undefined; if (Math.abs(x - f.s.cx) > 110 && easy(f)) back(f, x); } }
    // 배를 문지르면 벌러덩 누워 발차기
    const l = stroke(f); if (l && ST.v > .5 && f.mode === 'free' && !doing(f)) { if ((q.bel = (q.bel || 0) + l) > 150) { q.bel = 0; belly(f); } } else if (!f.ptr) q.bel = 0;
  },
  draw(f, R, q) { if (q.lick > .05) tongue(f, R, q); },
});
// 손에서 던져진 물건을 보면 쏜살같이(뛰는 중이면 발이 닿자마자)
W.on('drop', t => {
  if (t.isFriend || !(t instanceof Item) || t.hook || Math.hypot(t.vx, t.vy) < 430) return; const f = W.friends.find(f => f.id === 'puppy'); if (!f || Math.abs(t.x - f.s.cx) > 1300) return; const q = Q(f); q.toy = t; q.toyX = edge(t.x, 130); q.toyT = W.t;
});
W.on('shakeoff', f => { if (f.id === 'puppy' && W.seen(f.x, 0)) { Glass.drops(8); W.after(.75, () => f.laugh(true), f); } });

// ================= 곰 ================= 꼬옥 안아 주기, 꿀단지
// 앞발: 몸 옆에서 나와 (x,y)를 양쪽에서 감싸요
function paws(f, R, x, y, k, gap) { const t = art('pa_paw'); for (const d of [-1, 1]) { const a = f.s.at(d < 0 ? .14 : .86, .68, P1), e = smooth(0, 1, k), r = f.w * (.20 + .13 * e); spr(R, t, lerp(a.x, x + d * gap, e), lerp(a.y, y, e) - Math.sin(e * Math.PI) * 22, -d * r, r * .93, -d * (.75 - .25 * e)); } }
function hugged(o, t) { o.effect('hugged', { dur: t, tick(o, dt, e) { const k = Math.min(1, e.t * 6); o.s.pose.sx *= 1 - .17 * k; o.s.pose.sy *= 1 + .09 * k; o.shut = Math.max(o.shut || 0, .1); } }); }
// 옆 친구를 꼬옥 안아서 퐁
function hug(f, o) {
  const d = o.s.cx < f.s.cx ? -1 : 1; act(f, 'hug', { dur: 2.7, shy: true, on() { f.lane = Math.min(o.lane + 2, W.placeAt(f.s.cx).band[1]); leap(f, o.s.cx - d * (o.w * .32 + f.w * .34), f.lane, .42); snd('hop', f, .6, .8); o.act = null; o.tNext = 3; watch(o, f, 2); }, end(f, a, q) { q.arm = 0; }, tick(f, dt, a, q) {
    if (o.mode !== 'free' || o.ptr || o.dead) return true; if (a.t < .45) return; if (a.n === 2) { q.arm = Math.max(0, 1 - (a.t - 1.75) * 5); return; } const x = o.s.cx - d * (o.w * .32 + f.w * .34); f.s.vcx += ((x - f.s.cx) * 8 - f.s.vcx) * Math.min(1, dt * 10); o.s.vcx *= .8; o.act = null; o.tNext = 1; q.arm = Math.min(1, (q.arm || 0) + dt * 6); q.ax = o.s.cx; q.ay = o.s.cy + o.h * .10; q.ag = o.w * .30;
    if (!a.n) { a.n = 1; hugged(o, 1.35); snd('squish', f, .5, .8); f.shut = 1.3; } f.s.wobble(Math.sin(a.t * 9) * 14); if (chance(dt * 6)) FX.hearts((f.s.cx + o.s.cx) / 2, o.headY, 1);
    if (a.t > 1.75 && a.n < 2) { a.n = 2; snd('pop', f, .6, .8); o.launch(d * 150, -900, d * 5); o.laugh(true); f.laugh(); FX.hearts(o.s.cx, o.s.cy, 5); }
  } });
}
// 손가락을 두 앞발로 꼬옥. 콩닥 하고 하트가 나와요
function squeeze(f, p) {
  act(f, 'squeeze', { dur: 1.25, on(f, a, q) { q.ax = p.x; q.ay = p.y + 6; q.ag = f.w * .17; q.arm = q.arm || 0; snd('squish', f, .35, .8); f.s.squash(200); }, tick(f, dt, a, q) {
    q.arm = Math.min(1, q.arm + dt * 7); const b = Math.max(0, Math.sin(a.t * 10)); q.tx *= 1 - .07 * q.arm + .06 * b; q.ty *= 1 + .02 * q.arm + .04 * b; f.shut = .15; if (a.n < 2 && a.t > .22 + a.n * .5) { a.n++; snd('heartbeat', f, .6); FX.add({ k: K.heart, x: q.ax + rnd(-40, 40), y: q.ay - 70, vy: -90, s0: 24, s1: 52, life: 1, c: [1, .45, .55], fin: .15, wob: 16 }); }
  } });
}
// 하늘에서 꿀단지가 머리에 쿵. 앞이 안 보여서 쿵쿵 뒤뚱뒤뚱
function honey(f, q) {
  q.pot = W.add(new Pot(f)); act(f, 'blind', { dur: 7.4, shy: true, move: true, on() { f.lookAt = { x: f.s.cx, y: -300 }; }, end() { f.lookAt = null; }, tick(f, dt, a) { const b = q.pot; if (b.dead || !b.to && b.who !== f) return true; if (b.to) return; f.lookAt = null; f.s.want = Math.sin(a.t * 5) * .13; if (!f.air && f.hopT <= 0 && chance(dt * 3)) { f.hop((a.n++ % 4 < 2 ? 1 : -1) * 60, .4); if (a.n === 2) f.say('쿵쿵!', { again: 20 }); } } });
}
// 꿀단지 모자: 머리에 쿵. 톡톡 치면 통통 튀다가 벗겨지고, 잡아당겨도 뽁. 다른 친구에게 씌워도 돼요
class Pot extends Item {
  constructor(f) { super({ art: 'pa_honeyhat', w: 262, h: 228, x: f.s.cx, y: -20, lane: f.lane, bounce: .3, wt: .5, snd: 'wood', kind: 'pot' }); this.life = 22; this.fixed = true; this.to = f; this.z = 4000; }
  wear(f) { this.who = f; this.to = null; this.fixed = true; this.t = 0; this.n = 0; this.nod = 0; this.boing(-7); snd('bonk', f, .6, .9); f.s.squash(640); f.shut = .6; FX.stars(f.s.cx, f.headY, 5); this.lick = f; }
  // 벗겨지면 얼굴이 온통 꿀. 혀로 낼름낼름
  off(vx = 0, vy = 0) { const f = this.who; if (!f) return; this.who = null; this.fixed = this.hide = false; this.sleep = 0; this.on = false; this.vx = vx; this.vy = vy; this.vr = vx * .012; this.lane = f.lane; snd('pop', f, 1, .9); const u = f.m.an.f; for (let i = 0; i < 4; i++) f.skin.put('paint', u[0] + (i - 1.5) * .10, u[1] - .02 + rnd(.06), .07, .75, HONEY); f.s.squash(-520); W.after(.35, () => { if (f.dead || f.held) return; snd('slurp', f, .7); f.nibble(); f.say('음~ 좋아!', { again: 8 }); }, f); }
  dragStart(p) { this.to = null; if (this.who) this.off(); this.fixed = false; super.dragStart(p); }
  tap(p) { const f = this.who; if (!f) { super.tap(p); return; } this.boing(8); this.t = Math.min(this.t, 4); snd('wood', f, .9, .9 + .15 * this.n); f.s.squash(300); this.drip(4); if (++this.n >= 3) this.off(rnd(-1, 1) < 0 ? -260 : 260, -820); }
  onDrop() { const f = W.friendAt(this.x, this.y - 20) || W.friendAt(this.x, this.y + 40); if (!f || f.glass || f.mode === 'sleep') return false; this.wear(f); return true; }
  drip(n = 1) { for (let i = 0; i < n; i++) FX.add({ k: K.drop, x: this.x + rnd(-80, 80), y: this.y - 20, vy: 40, g: 900, s0: 20, s1: 15, life: .6, c: HONEY, aim: true }); }
  hit(x, y) { return Math.abs(x - this.x) < this.w * .42 && y > this.y - this.h && y < this.y - this.h * (this.who ? .12 : 0); }
  tick(dt) {
    const f = this.to; if (f) { if (f.dead || f.mode !== 'free' || f.held) { this.to = null; this.fixed = false; return; } this.vy += G * .9 * dt; const a = f.s.at(.5, .40, P1); this.x += (a.x - this.x) * Math.min(1, dt * 14); this.y += this.vy * dt; if (this.y > a.y) this.wear(f); return; }
    const o = this.who; if (o) { if (o.dead || o.glass) { this.off(0, -300); return; } this.hide = !!o.hide; this.t += dt; const a = o.s.at(.5, .40, P1); this.x = a.x; this.y = a.y; this.rot = o.s.a + o.s.sw * .5; this.z = o.z + .7; this.vx = this.vy = 0; if (!this.hide && chance(dt * 2.5)) this.drip(); if (this.t > 7 && !this.held) this.off(rnd(-160, 160), -760); return; }
    if (this.held) this.life = Math.max(this.life, 14); else if ((this.life -= dt) < 0) { FX.poof(this.x, this.y - 60, 1, [1, .85, .4]); S.play('poof', { x: this.x, v: .4 }); W.remove(this); }
  }
}
give('bear', {
  init() { art('pa_honeyhat'); art('pa_paw'); },
  // 꾹 누르면 손가락을 두 앞발로 꼬옥
  hold(f, z, p) { if (z === 'foot') return false; const q = Q(f); q.hug = p; q.beat = 0; f.s.squash(200); snd('squish', f, .6, .8); return true; },
  // 톡하면 옆 친구를 꼬옥, 혼자면 손가락을 꼬옥. 두 번째는 꿀단지
  tap(f, z, p, n) {
    if (gag(n)) return false; const q = Q(f), P = q.pot && !q.pot.dead; f.cry(); if (doing(f, 'hug')) { FX.hearts(p.x, p.y - 20, 3); f.s.squash(-260); return true; } if (up(f) && !doing(f, 'blind')) { if (n % 3 === 2 && !P) { honey(f, q); return true; } const o = n % 3 !== 2 && pal(f, 520); if (o) { hug(f, o); return true; } }
    if (doing(f, 'blind')) f.s.wobble(300); else squeeze(f, p); return true;
  },
  // 친구 옆에 내려놓으면 바로 꼬옥
  land(f) { const q = Q(f); if (q.near) { q.near = false; const o = pal(f, 260); if (o) W.after(.12, () => { if (easy(f) && easy(o)) hug(f, o); }, f); } return false; },
  // 꿀 찾기: 하늘에서 꿀단지가 머리에 쿵. 아니면 옆 친구를 안아 줘요
  idle(f, q) {
    const o = pal(f, 520); f.cry(.6); if (o && (chance(.5) || q.pot && !q.pot.dead)) hug(f, o); else if (q.pot && !q.pot.dead) f.s.squash(-300); else honey(f, q);
  },
  update(f, dt, q) {
    const p = q.hug; if (p) {
      if (f.ptr === p && (p.mode === 'press' || p.rub) && f.mode !== 'held') { q.arm = Math.min(1, (q.arm || 0) + dt * 5); q.ax = p.x; q.ay = p.y + 6; q.ag = f.w * .17; const b = Math.max(0, Math.sin(W.t * 7.8)); q.tx *= 1 - .07 * q.arm + .05 * b * q.arm; q.ty *= 1 + .02 * q.arm + .03 * b * q.arm; f.shut = .15; const t = f.skin.tint; t[0] = 1; t[1] = .5; t[2] = .5; t[3] = .22 * q.arm; if ((q.beat -= dt) < 0) { q.beat = .8; snd('heartbeat', f, .9); FX.add({ k: K.heart, x: p.x + rnd(-40, 40), y: p.y - 70, vy: -90, s0: 24, s1: 52, life: 1, c: [1, .45, .55], fin: .15, wob: 16 }); } }
      else { q.hug = null; if (f.mode !== 'held') { FX.hearts(p.x, p.y - 30, 9); f.s.squash(-420); f.say('음~ 좋아!', { again: 10 }) || f.cry(); } }
    } else if (q.arm > 0 && !doing(f, 'hug') && !doing(f, 'squeeze')) q.arm = Math.max(0, q.arm - dt * 5);
    // 쿨쿨 자면 콧방울이 부풀고, 숨을 내쉴 때마다 곁에 있는 것들이 들썩
    if (f.mode === 'sleep') { const t = (q.zz = (q.zz || 0) + dt) % 2.8; if (t < dt) { snd('snore', f, .35, .8); for (const o of W.things) if (o instanceof Item && o.on && !o.held && !o.fixed && Math.abs(o.x - f.s.cx) < 330) { o.vy = -210; o.on = false; o.sleep = 0; } } } else if (q.zz) { q.zz = 0; const o = f.pt('o', P1); snd('bubpop', f, .9); FX.burst(K.drop, o.x, o.y, 8, { sp: 260, s: 11, g: 900, life: .5, c: [.8, .95, 1], aim: true }); }
  },
  draw(f, R, q) {
    if (q.arm > .02) paws(f, R, q.ax, q.ay, q.arm, q.ag); if (q.zz) { const o = f.pt('o', P1), t = q.zz % 2.8, r = f.w * (.08 + .22 * Math.sin(Math.min(1, t / 2.6) * Math.PI)); FX.icon(K.ball, o.x + r * .5, o.y + r * .3, r * .97, [.72, .92, 1], .34); FX.icon(K.bubble, o.x + r * .5, o.y + r * .3, r * 1.08, [.92, 1, 1], 1); }
  },
});
W.on('drop', f => { if (f.isFriend && f.id === 'bear') Q(f).near = !f.thrown; });

// ================= 판다 ================= 데굴데굴 오뚝이 볼링공, 얼굴을 톡하면 대나무 냠냠
const RR = f => f.h * .42;
function rollBy(f, v) { const s = f.s; s.right = 0; s.vcx = v; s.w0 = v / RR(f); }
// 굴러가며 화면 끝에서 튕기고, 부딪힌 친구와 물건을 볼링핀처럼 퐁퐁 날려요
function bowl(f, v) {
  act(f, 'bowl', { dur: 3.4, move: true, v, on(f, a) { a.hit = new Set(); f.slip = true; f.laugh(true); }, end(f) { if (f.held || f.slot) return; f.dizzy = Math.max(f.dizzy, .9); f.s.squash(260); W.after(.25, () => f.laugh(true), f); }, tick(f, dt, a) {
    const s = f.s, lo = W.cam.x + f.w * .42, hi = W.cam.x + W.vw - f.w * .42; f.slip = true; a.v *= Math.exp(-dt * .5); if (s.cx < lo && a.v < 0 || s.cx > hi && a.v > 0) { a.v *= -.84; snd('bonk', f, .8); s.squash(-320); FX.stars(s.cx + (a.v < 0 ? 1 : -1) * f.w * .4, s.cy, 6); W.shake(3); }
    rollBy(f, a.v); if (!s.air) { S.keep('bowl', 'tumble', clamp(Math.abs(a.v) / 1100, .15, .7), .75 + Math.abs(a.v) / 1600, f.x); if (chance(dt * 9)) FX.dust(s.cx, f.y - 2, .35); }
    for (const o of W.things) {
      if (o === f || a.hit.has(o) || o.held || o.hide || o.dead || o.ptr) continue; if (Math.abs((o.isFriend ? o.s.cx : o.x) - s.cx) > (o.w + f.w) * .36 || Math.abs(o.y - f.y) > 110) continue; if (o.isFriend) { if (o.mode !== 'free' || o.air > .1) continue; o.launch(Math.sign(a.v) * rnd(140, 300), -rnd(640, 860), Math.sign(a.v) * 7); o.laugh(true); } else if (o instanceof Item && o.on && !o.fixed && !o.slot && !o.ins) { o.vx = a.v * .7; o.vy = -rnd(420, 640); o.vr = rnd(-9, 9); o.on = false; o.sleep = 0; } else continue;
      a.hit.add(o); snd('bonk', f, .7, 1.1 + .12 * a.hit.size); FX.add({ k: K.bang, x: s.cx + Math.sign(a.v) * f.w * .4, y: s.cy, s0: 30, s1: 120, life: .24, c: [1, .95, .6] }); a.v *= .93;
    }
    if (!s.air && Math.abs(a.v) < 170) return true;
  } });
}
// 오뚝이: 누른 반대쪽으로 기우뚱기우뚱. 거듭 누르면 더 크게
function rock(f, d, k) {
  let a = Q(f).a; if (!a || a.name !== 'rock') a = act(f, 'rock', { move: true, shy: false, tick(f, dt, a) { const e = Math.exp(-a.t * 1.1), w = Math.sin(a.t * 8.2); f.s.right = 2; f.s.want = a.d * a.k * w * e; if ((w > 0) !== a.up) { a.up = w > 0; if (e > .2) snd('jingle', f, .6 * e, .95 + .1 * k); } if (a.t > 2.6) return true; } }); a.t = 0; a.dur = 3; a.d = d; a.k = Math.min(1.05, .38 + .2 * k); a.up = true; snd('jingle', f, .7, 1);
}
// 코나 입을 톡하면 대나무를 아작아작. 한 입마다 짧아져요
const BM = new Float32Array(4);
function munch(f) {
  if (doing(f, 'munch')) { Q(f).a.t = Math.max(Q(f).a.t, .5 + Q(f).a.n * .7); return; } act(f, 'munch', { dur: 4.2, on(f, a, q) { q.bam = .01; q.bd = f.m.an.m[0] > .5 ? -1 : 1; q.b1 = 1; snd('rustle', f, .4, 1.2); }, end(f, a, q) { q.bam = 0; f.mouthTo = 1; }, tick(f, dt, a, q) {
    q.bam += (q.b1 * smooth(0, .2, a.t) - q.bam) * Math.min(1, dt * 20); const nx = .5 + a.n * .7; if (a.n < 4 && a.t > nx - .16) { const e = f.eff.get('meal'); if (e) e.open = .1; f.gape(.06, 1.34); } if (a.t < nx) return; if (++a.n > 4) return true; q.b1 = 1 - a.n * .245; W.munch(f, .75, null, 0); const m = f.pt('m', P1); snd('chomp', f, .45, 1 + .05 * a.n); f.s.squash(-130); f.s.wobble(q.bd * 120); FX.burst(K.leaf, m.x + q.bd * 20, m.y + 10, 2, { sp: 240, s: 22, s1: 14, g: 700, life: .7, vr: 6, cs: [[.50, .84, .28], [.36, .72, .22]] });
    if (a.n === 4) { f.s.squash(-300); if (!f.say('음~ 좋아!', { again: 6 })) f.laugh(); FX.hearts(m.x, m.y - f.h * .3, 2); }
  } });
}
give('panda', {
  tap(f, z, p, n) { if (gag(n)) return false; if (z === 'nose' || z === 'mouth' || doing(f, 'munch')) { f.cry(); munch(f); return true; } if (f.mode !== 'free' || f.air) return false; if (n === 1) f.cry(.9); const d = p.x < f.s.cx ? 1 : -1; if (n % 4 === 0) bowl(f, d * 620); else { rock(f, d, n % 4); if (n % 4 === 2) f.cry(.8); if (n % 4 === 3) f.laugh(); } return true; },
  // 던지면 데굴데굴 굴러가요
  thrown(f) { const v = f.s.vcx; if (Math.abs(v) < 430 || f.s.vcy < -1380) return false; bowl(f, clamp(v, -1250, 1250)); return true; },
  land(f, v) { if (!doing(f, 'bowl')) return false; if (v > 250) { snd('thud', f, .3 + v / 3000, 1.1); f.s.setV(f.s.vcx, -v * .32); } return true; },
  // 깨끗한 몸을 옆으로 길게 밀면 손바닥 아래에서 데굴데굴(짧게 왔다 갔다 하면 보통처럼 간질간질)
  rub(f, u, v, l, p) { const q = Q(f); if (f.mode !== 'free' || f.air || q.roll || doing(f, 'bowl')) return false; const d = Math.sign(p.dx); if (d && d !== q.rd) { q.rd = d; q.rx = 0; } if (Math.abs(p.vx) < 160 || Math.abs(p.vx) < Math.abs(p.vy) * 1.4) return false; q.rx = (q.rx || 0) + Math.abs(p.dx); if (q.rx < 95 || f.mud > .04 || f.foam > .05) return false; q.rx = 0; halt(f); q.roll = p; q.rv = 0; f.s.press = 0; f.s.drop(p.id); snd('whoosh', f, .3, 1.1); return true; },
  idle(f) { const d = f.s.cx > W.cam.x + W.vw / 2 ? -1 : 1; act(f, 'tumble', { dur: 2.4, shy: true, move: true, on() { f.cry(); f.s.squash(320); }, tick(f, dt, a, q) { const t = a.t; if (t < .25) { q.ty *= .8; return; } const g = t < 1.25 ? 1 : t < 1.4 ? 0 : -1; f.slip = true; if (t > 2.35) return true; rollBy(f, d * g * 430); f.s.w0 = d * g * 6.1; if (g && a.n !== g) { a.n = g; snd('tumble', f, .5, 1.1); if (g < 0) f.laugh(); } } }); },
  update(f, dt, q) {
    const p = q.roll, s = f.s; if (!p) { if (!f.ptr) q.rx = 0; return; } const dx = p.x - s.cx;
    if (f.ptr !== p || f.mode !== 'free') { q.roll = null; if (f.mode === 'free' && Math.abs(q.rv) > 360) bowl(f, q.rv); else { upright(f); f.laugh(true); } return; }
    if (Math.abs(dx) > f.w * .9 && p.y > s.cy - f.h * .5) { q.roll = null; p.thing = null; f.ptr = null; if (f.look === p) f.look = null; bowl(f, clamp(p.vx || q.rv, -1250, 1250)); return; }   // 손보다 뒤처지면 공처럼 혼자 굴러가요
    if (p.y < s.cy - f.h * .62 || p.y > s.cy + f.h * .75) { q.roll = null; upright(f); const g = s.grab(p.id, p.x, p.y, .3); g.k = .05; g.slack = .8; p.x0 = p.x; p.y0 = p.y; p.wp = 0; return; }   // 손이 몸을 벗어나면 다시 보통처럼(위로 끌면 집혀요)
    q.rv = lerp(q.rv, clamp(dx * 10 + p.vx * .55, -1300, 1300), Math.min(1, dt * 14)); f.slip = true; if (!s.air) rollBy(f, q.rv); f.act = null; f.tNext = 1.5; f.shut = .1; f.want1 = 1.3; S.keep('bowl', 'tumble', clamp(Math.abs(q.rv) / 1000, 0, .7), .75 + Math.abs(q.rv) / 1600, f.x); q.rl = (q.rl || 0) + Math.abs(s.w0) * dt; if (q.rl > TAU) { q.rl = 0; f.laugh(true); FX.stars(s.cx, s.cy, 4); }
  },
  draw(f, R, q) {
    if (!(q.bam > .03)) return; const m = f.pt('m', P1), an = f.s.a + (q.bd > 0 ? .34 : Math.PI - .34), c = Math.cos(an), n = Math.sin(an), L = f.w * .56 * q.bam, x = m.x + c * L, y = m.y + 8 + n * L; BM[0] = m.x; BM[1] = m.y + 8; BM[2] = x; BM[3] = y; R.line(BM, 2, 25, col(.22, .46, .10)); R.line(BM, 2, 18, col(.56, .84, .28));
    for (let i = 1; i < 4; i++) if (i * .27 < q.bam) FX.icon(K.ball, m.x + c * L * i * .27 / q.bam, m.y + 8 + n * L * i * .27 / q.bam, 24, [.36, .64, .16], 1, an, false, .5); for (const i of [-1, 1]) FX.icon(K.leaf, x + c * 16, y + n * 16 + i * 14, 50, i > 0 ? [.40, .78, .24] : [.56, .88, .32], 1, an + i * .7 + Math.sin(W.t * 14) * .12);
  },
});

// ================= 사자 ================= 문지르면 부푸는 갈기, 꽃바람 어흥
const PUFFS = [[K.petal, [1, .62, .75]], [K.heart, [1, .45, .6]], [K.note, [1, .76, .3]], [K.star, [1, .88, .3]]];
function gust(f, k, i = Math.random() * 4 | 0) {
  const o = pal(f, 900, null), d = o ? Math.sign(o.s.cx - f.s.cx) || 1 : chance(.5) ? 1 : -1; act(f, 'gust', { dur: .55 + .9 * k, on(f, a, q) { f.talkT = 0; f.cry(); f.s.squash(-520); q.mv = (q.mv || 0) + 7; const m = f.pt('m', P1); W.emit('blow', m.x, m.y, d, .4 + k, f); if (k > .5) W.shake(2 + 3 * k); }, tick(f, dt, a, q) {
    const m = f.pt('m', P2), e = 1 - a.t / a.dur; f.want1 = 1.55; q.tx *= 1 + .05 * Math.sin(a.t * 50) * e; f.s.pose.bend += d * .03; blow(m.x + d * 30, m.y, d, (.5 + k) * e, dt, f); if (chance(dt * (9 + 11 * k))) { const [t, c] = PUFFS[k > .6 ? Math.random() * 4 | 0 : i]; FX.add({ k: t, x: m.x, y: m.y, vx: d * rnd(300, 760) * (.6 + k * .7), vy: rnd(-260, 80), g: 120, dr: .7, s0: 16, s1: 44, life: 1.4, c, rot: rnd(6), vr: rnd(-4, 4), wob: 24, fin: .08, fout: .3 }); }
  } });
}
function maneAt(R, s, v, d, sw) { const c = s.at(.5, v, P1); spr(R, art('pa_mane'), c.x, c.y, d, d * 1.005, s.a + sw); }
function mane(q, k) { q.mane = clamp((q.mane || 0) + k, 0, 1.2); q.maT = 12; }
give('lion', {
  init(f, q) { art('pa_mane'); q.mane = q.mk = q.mv = 0; },
  tap(f, z, p, n) {
    const q = Q(f); if (gag(n)) return false; if (z === 'nose' || on(f, p, 'o', .09)) { if (n % 4 === 0) { f.sneeze(); W.after(.5, () => { mane(q, 1.2); q.mv += 14; }, f); } else gust(f, .15, n % 4); return true; }   // 코를 톡하면 꽃·하트·음표가 퐁
    f.cry(); f.gape(.5, 1.6); f.s.squash(-300); mane(q, .34); q.mv += 10; if (n % 3 === 0) gust(f, .6); else snd('towel', f, .3, 1.3 - .3 * q.mane); return true;   // 다른 데는 어흥 하면서 갈기가 부풀고, 세 번째에는 꽃바람
  },
  // 배를 꾹 누르면 숨을 가득 들이마셨다가, 놓으면 어흥 하고 꽃바람
  hold(f, z, p) { if (z === 'head' || z === 'foot') return false; const q = Q(f); q.in = p; q.ik = 0; return true; },
  idle(f) { yawns(f); }, sit(f) { yawns(f); },
  update(f, dt, q) {
    const l = stroke(f); if (l && ST.v < .46) { mane(q, l * .0016); S.keep('mane', 'towel', clamp(l / 18, .1, .6), .8 + .3 * q.mane, f.x); q.mv += clamp(f.ptr.vx * .0006, -.5, .5); if (chance(l * .003)) FX.burst(K.puff, f.ptr.x, f.ptr.y, 1, { sp: 160, s: 22, c: [1, .72, .3], g: 200, life: .7 }); }
    if (q.mane >= 1 && !q.full) { q.full = true; q.mv += 10; snd('poof', f, .4); FX.stars(f.s.cx, f.headY, 6); f.cry(); f.s.squash(-420); } if (q.mane > 0 && !l && (q.maT -= dt) < 0) { q.mane = 0; q.full = false; snd('shrink', f, .2); }
    q.mv += (q.mane - q.mk) * 300 * dt; q.mv *= Math.exp(-7 * dt); q.mk += q.mv * dt;
    const p = q.in; if (p) { if (f.ptr === p && p.mode === 'press') { const k = q.ik = Math.min(1, q.ik + dt / 1.1), m = f.pt('m', P2); q.tx *= 1 + .26 * k; q.ty *= 1 + .10 * k; f.want1 = 1.2; S.keep('lion', 'wind', .25 + .5 * k, .8 + .7 * k, f.x); if (chance(dt * 30)) { const a = rnd(TAU), r = rnd(120, 230); FX.add({ k: K.dot, x: m.x + Math.cos(a) * r, y: m.y + Math.sin(a) * r, vx: -Math.cos(a) * r * 3.2, vy: -Math.sin(a) * r * 3.2, s0: 26, s1: 6, life: .3, c: [1, 1, .9], a: .9 }); } if (k > .8) f.s.wobble(Math.sin(W.t * 60) * 60); } else { q.in = null; if (f.mode !== 'held' && q.ik > .15) gust(f, q.ik); q.ik = 0; } }
  },
  // 갈기는 가운데가 뚫린 고리라, 작은 고리를 안쪽에 두 겹 더 둘러야 뒤가 비쳐 보이지 않아요. 커질수록 위로 솟아서 발은 가리지 않아요
  under(f, R, q) { const k = Math.min(1.4, q.mk), e = Math.min(1, k); if (k < .03) return; const s = f.s, d = f.w * (.96 + .66 * k); maneAt(R, s, lerp(.40, .19, e), d, s.sw * .7); maneAt(R, s, lerp(.41, .27, e), d * .74, s.sw * .5); maneAt(R, s, lerp(.42, .35, e), d * .53, s.sw * .3); },
});
// 아아함: 입을 크게 벌려 하품하면 둘레 친구들이 차례로 옮아요
function yawns(f) {
  act(f, 'yawn', { dur: 2.5, on() { snd('yawn', f, .8, f.low); }, tick(f, dt, a, q) { const k = smooth(0, .8, a.t) * (1 - smooth(1.45, 1.8, a.t)); q.ty *= 1 + .16 * k; q.tx *= 1 + .06 * k; f.want1 = 1 + .6 * k; if (k > .3) f.shut = .1; if (!a.n && a.t > .8) { a.n = 1; for (const o of W.friends) if (o !== f && !o.hide && !o.glass && o.mode !== 'held' && o.mode !== 'sleep' && W.seen(o.x, 0)) W.after(.25 + Math.abs(o.s.cx - f.s.cx) / 520, () => { if (o.held || o.mode === 'sleep') return; o.gape(1, 1.6); o.shut = 1.2; o.s.squash(-300); snd('yawn', o, .3, o.low); }, o); } if (a.n === 1 && a.t > 1.85) { a.n = 2; f.nibble(); } } });
}

// ================= 호랑이 ================= 수풀 뒤에 살금살금 숨었다가 까꿍
const leaves = (x, y, n) => FX.burst(K.leaf, x, y, n, { sp: 520, wd: 2.6, s: 38, s1: 26, g: 620, dr: 1, life: 1.3, vr: 6, wob: 24, cs: [[.38, .78, .2], [.55, .88, .3], [.25, .62, .15]] });
// 까꿍! 곁에 있던 친구들이 화들짝
function boo(f, k = 1) {
  const q = Q(f), y = f.s.cy + f.h * .1; q.bush = 0; f.talkT = 0; f.cry(); f.gape(.8, 1.6); snd('boing', f, .25, 1.1); f.s.squash(-820); leaves(f.s.cx, y, 9); FX.stars(f.s.cx, f.headY, 3); W.shake(2 + 2 * k); if (f.mode === 'free' && !f.air) f.s.push(0, -(520 + 260 * k)); W.after(.55, () => f.laugh(true), f);
  for (const o of W.friends) if (o !== f && !o.hide && !o.glass && o.mode !== 'held' && o.mode !== 'sleep' && Math.abs(o.s.cx - f.s.cx) < 430) W.after(.08, () => { jolt(o, 1.5); o.gape(.4, 1.5); if (chance(.5)) o.say(['깜짝이야, 히히!', '히히!'], { again: 6 }); }, o);
}
function peek(f, wait = rnd(.45, 1.1), hold) {
  act(f, 'peek', { dur: 9, wait, on(f, a, q) { snd('rustle', f, .7); f.s.squash(420); q.bush = .01; }, end(f, a, q) { q.bush = 0; }, tick(f, dt, a, q) {
    if (f.inW) { a.dep = .3 * smooth(0, .3, a.t); q.ty *= 1 - .4 * smooth(0, .3, a.t); q.tx *= 1.12; q.bush = 0; if (chance(dt * 12)) FX.bubbles(f.s.cx, f.s.cy, 1); } else { const k = smooth(0, .16, a.t); q.bush = k * (1 + .18 * Math.sin(Math.min(1, a.t / .4) * Math.PI)); q.ty *= 1 - .34 * k; q.tx *= 1 - .04 * k; } f.shut = a.t % 1.4 > .9 ? 0 : .1;
    const left = a.p ? 0 : a.wait - a.t; q.bsh = (a.p ? .3 + Math.min(1, a.t * .5) : left < .4 ? 1 : .25) * Math.sin(W.t * 34); if ((a.r = (a.r === undefined ? .2 : a.r) - dt) < 0) { a.r = rnd(.17, .32); snd('rustle', f, .35, 1.2); leaves(f.s.cx + rnd(-90, 90), f.s.cy - 20, 1); }
    if (a.p) { if (f.ptr === a.p && a.p.mode === 'press') { a.t = Math.min(a.t, 8); return; } if (f.mode === 'held') return true; a.wait = 0; a.p = null; } if (a.t < a.wait) return; if (f.inW) { FX.splash(f.s.cx, f.s.cy - f.h * .1, 1.2); snd('splashB', f, .8, 1.1); } boo(f, a.big || .5); return true;
  } }); if (hold) { const a = Q(f).a; a.p = hold; a.big = 1; }
}
give('tiger', {
  init() { art('chars/l_bush.webp'); },
  tap(f, z, p, n) { if (doing(f, 'peek')) { Q(f).a.wait = 0; return true; } if (gag(n)) return false; if (f.air > .1) { f.cry(); f.s.wobble(260); } else peek(f); return true; },
  // 꾹 누르는 동안은 계속 숨어 있다가, 놓으면 까꿍
  hold(f, z, p) { if (f.air > .1) return false; if (doing(f, 'peek')) { const a = Q(f).a; a.p = p; a.big = 1; } else peek(f, 9, p); return true; },
  // 수풀이 살금살금 친구 옆으로 다가가서 까꿍. 그런데 병아리를 만나면 제가 더 놀라요
  idle(f) {
    const o = pal(f, 640); if (!o || Math.abs(o.s.cx - f.s.cx) < f.w * .8) { peek(f, 1); return; } act(f, 'sneak', { dur: 5, shy: true, on(f, a, q) { snd('rustle', f, .8); q.bush = .01; f.lookAt = o; }, end(f, a, q) { q.bush = 0; f.lookAt = null; if (o.lookAt === f) o.lookAt = null; }, tick(f, dt, a, q) {
      if (o.dead || o.held) return true; const k = smooth(0, .2, a.t); q.bush = k; q.ty *= 1 - .34 * k; q.bsh = .25 * Math.sin(W.t * 9); const d = o.s.cx < f.s.cx ? -1 : 1, x = o.s.cx - d * (o.w + f.w) * .5, e = Math.abs(x - f.s.cx); if (!a.n) { if (o.mode === 'free') { o.act = null; o.tNext = Math.max(o.tNext, .6); } if (e > 46 && a.t < 3.2) { if (!f.air && f.hopT <= 0 && (a.w = (a.w || 0) - dt) < 0) { a.w = .13; f.hop(clamp(x - f.s.cx, -105, 105), .16); snd('rustle', f, .25, 1.3); } } else { a.n = 1; a.t1 = a.t; o.lookAt = f; } return; }
      q.bsh = Math.sin(W.t * 36); if (a.t < a.t1 + .5) return; o.lookAt = null; boo(f, .8); if (o.id === 'chick') W.after(.45, () => { if (!easy(f)) return; o.cry(); f.launch(-d * 420, -620, -d * 8); f.say(['깜짝이야, 히히!'], { again: 3 }); }, f); return true;
    } });
  },
  picked(f, p, q) { if (q.len > .1) { snd('boing', f, .3, 1.2); f.s.wobble(400 * q.len); } q.len = 0; },
  update(f, dt, q) {
    // 등을 옆으로 문지르면 쭈우욱 길어졌다가, 놓으면 띠용
    const l = stroke(f), m = f.ptr; if (l && ST.v > .30 && Math.abs(m.dx) > Math.abs(m.dy)) { q.len = Math.min(1, (q.len || 0) + l * .0022); S.keep('tig', 'stretchL', .35, .7 + .7 * q.len, f.x); } if (q.len > 0) { q.tx *= 1 + .5 * q.len; q.ty *= 1 - .16 * q.len; if (!m) { if (q.len > .3) { snd('boing', f, .35, 1.25 - .4 * q.len); f.s.squash(-900 * q.len); f.s.wobble(400 * q.len); if (q.len > .6) f.cry(); } q.len = 0; } }
  },
  draw(f, R, q) { if (!(q.bush > .02)) return; const k = q.bush, w = f.w * 1.62; W.shadow(f.s.cx, f.y - 2, w * .8 * k, .25); spr(R, art('chars/l_bush.webp'), f.s.cx, f.y + w * .15, w * (1.06 - .06 * k), w * k, (q.bsh || 0) * .05, .5, 1); },
});
// 욕조에는 대포알처럼 풍덩: 물이 화면까지 튀고, 같이 있던 친구는 들썩
W.on('tubin', f => {
  if (f.id !== 'tiger') return; const w = f.ins; if (!w || w.off || !(w.level > 40) || Q(f).cbT > W.t) return; Q(f).cbT = W.t + 3; W.after(.10, () => { const x = f.s.cx, y = w.top(x); snd('splashB', f, .7, .85); FX.splash(x - 60, y, .8); FX.splash(x + 60, y, .8); Glass.drops(6); W.shake(4); if (w.poke) for (let i = -2; i < 3; i++) w.poke(x + i * 90, i ? 420 : 900, 60); for (const o of W.friends) if (o !== f && o.ins === w && !o.ptr) { o.s.push(0, -520); o.shut = .5; W.after(.25, () => o.laugh(), o); } f.cry(); }, f);
});

// ================= 원숭이 ================= 어디든 매달리기, 덩굴 타기, 흉내쟁이
const TL = new Float32Array(64), VL = new Float32Array(40), HK = { x: 0, y: 0, lamp: null, top: null };
// (x,y) 바로 위에 꼬리를 걸 만한 곳(전등, 높은 선반)이 있으면 HK에 적어 줘요
function hook(x, y, m = 165) {
  const L = W.placeAt(x).lamp; if (L && L.y > 0 && L.y < 220 && Math.abs(x - L.x) < 120 && y > L.y && y < L.y + 90 + m) { HK.x = L.x; HK.y = L.y + 42; HK.lamp = L; HK.top = null; return HK; }
  for (const t of W.tops) { if (t.own || t.off || t.fy || t.hit || t.y > 430 || t.y < 90 || x < t.x0 - 30 || x > t.x1 + 30 || y < t.y - 10 || y > t.y + m) continue; HK.x = clamp(x - 78, t.x0 + 36, t.x1 - 36); HK.y = t.y + 8; HK.lamp = null; HK.top = t; return HK; } return null;
}
// 꼬리로 거꾸로 대롱대롱. 전등에 매달리면 전등도 같이 흔들려요
const BAR = W.slot({ pri: 3, x: 0, y: 0, w: 0, h: 0, pad: 10, z: 713, solo: true, noSh: true, dry: true, accept: o => o.id === 'monkey' && !!o.pw && !!o.pw.hk, put(o) { hang(o); }, out(o) { const h = o.pw.hang; o.pw.hang = null; o.s.right = 1; if (h && h.lamp) h.lamp.vr += 3; }, tap(o, z, p) { const h = o.pw.hang; if (!h) return false; h.v += (p.x < o.s.cx ? 1 : -1) * 3.4; h.t = Math.max(h.t, 2.5); o.cry(); o.laugh(); if (++h.n >= 4) h.t = 0; return true; } });
function hang(f, t = 5.5) {
  const q = Q(f), s = f.s, a = s.a, h = q.hang = { x: HK.x, y: HK.y, lamp: HK.lamp, t, a: clamp(s.vcx * .0011, -.9, .9), v: 0, n: 0, tail: 46 }, T = HK.top; q.hk = null; q.fly = 0; snd('grab', f, .8); snd('creak', f, .4, 1.3); f.cry(); f.sitAt(h.x, h.y + h.tail, { u: .5, v: .96 }); s.want = Math.PI; s.right = .5; s.a = a; s.spin(chance(.5) ? 6 : -6);
  if (T) for (const o of W.things) if (o.rest === T && o.on && !o.held && o.vy !== undefined) { o.vy = -rnd(160, 280); o.vr = rnd(-3, 3); o.on = false; o.sleep = 0; }   // 선반이 덜컹해서 위에 있던 물건들이 폴짝
}
function ropeTo(R, ax, ay, bx, by, bow, k, curl) { const n = 18; for (let i = 0; i < n; i++) { const t = i / (n - 1) * k, b = Math.sin(t * Math.PI) * bow; TL[i * 2] = lerp(ax, bx, t) + b; TL[i * 2 + 1] = lerp(ay, by, t); } const x = TL[n * 2 - 2], y = TL[n * 2 - 1]; let m = n; if (curl) for (let i = 1; i < 9; i++) { const t = i / 8 * 5.2, r = (15 - i * .7) * k; TL[m * 2] = x - r + Math.cos(t) * r; TL[m * 2 + 1] = y - Math.sin(t) * r; m++; } R.line(TL, m, 21, col(.52, .24, .08), 15); R.line(TL, m, 14, col(.76, .38, .16), 10); }
// 덩굴: 하늘에서 스르륵 내려와서 타잔처럼 붕붕
function vine(f) {
  const c = W.cam.x + W.vw / 2, d = f.s.cx < c ? 1 : -1, L = 390; act(f, 'vine', { dur: 5, shy: true, move: true, on(f, a, q) { q.vine = { x: edge(f.s.cx + d * L * .62, 260), a: -d * .74, k: 0, L }; snd('rustle', f, .5, 1.1); f.cry(); f.lookAt = { x: f.s.cx, y: 0 }; }, end(f, a, q) { f.lookAt = null; if (q.vine) q.vine.off = true; }, tick(f, dt, a, q) {
    const v = q.vine; v.k = Math.min(1, v.k + dt * 3.4); if (a.n === 0) { if (a.t < .38) { q.ty *= .85; return; } a.n = 1; leap(f, v.x + Math.sin(v.a) * L, -30 + Math.cos(v.a) * L + f.h * .66, .32); snd('whoosh', f, .5, 1.3); return; }
    if (a.n === 1) { if (a.t < .68) return; a.n = 2; a.t1 = a.t; const s = f.s; f.put(a.sl = { z: 4200, solo: true, noSh: true, dry: true, pad: 0, put(o) { const p = o.s.at(.5, .3, P1); o.sitAt(p.x, p.y + o.h * .6, { u: .5, v: .3 }); } }); a.mode = f.mode; a.slot = f.slot; s.right = 1.4; snd('grab', f, .6); a.vv = 0; a.sw = 0; return; }
    const t = a.t - a.t1; a.vv += -Math.sin(v.a) * 7.6 * dt; v.a += a.vv * dt; const x = v.x + Math.sin(v.a) * L, y = -30 + Math.cos(v.a) * L; seatTo(f, x, y + f.h * .6); f.s.want = -v.a; f.want1 = 1.35; if (chance(dt * 12)) leaves(x + rnd(-20, 20), y - 90, 1); const sg = a.vv > 0 ? 1 : -1; if (sg !== a.sg) { a.sg = sg; a.sw++; if (a.sw > 1) { snd('whoosh', f, .35, 1.1); if (a.sw === 2) f.cry(); } }
    if (t > 1.6 && Math.abs(v.a) > .4 && a.vv * v.a > 0 || t > 3) { const w = Math.sign(a.vv) || 1, to = spot(f, 140, 130); f.launch(0, -500, w * 9); leap(f, to === null ? edge(f.s.cx, 130) : to, f.lane, .66); snd('whoosh', f, .35, 1.3); q.tada = true; return true; }
  } });
}
// 가슴 두드리기: 둥둥둥둥. 두 팔이 번갈아 오르내려요
const ARM_X = grid([0, 0, 0, .3, 1, .4, 0], [.2, .7, .7, .2, .7, .7, .2]), ARM_Y = grid([0, 0, 0, .3, 1, .4, 0], [.4, 1, .8, 0, -.8, -1, -.4]);
function beat(f) { f.cry(); act(f, 'beat', { dur: 1.1, end(f, a, q) { q.ear = 0; }, tick(f, dt, a, q) { f.want1 = 1.4; q.ear = Math.cos(a.t * 28.56) * smooth(0, .08, a.t) * (1 - smooth(1, 1.1, a.t)); if (a.t < a.n * .11 || a.n > 8) return; const l = a.n % 2, p = f.s.at(l ? .38 : .62, .68, P1); f.s.poke(p.x, p.y, 760, .2); f.s.wobble(l ? 150 : -150); snd('tramp', f, .38, l ? 1.35 : 1.2, { gap: .05 }); FX.ring(p.x, p.y, 90, [1, .9, .7], .2, .6); a.n++; if (a.n === 9) f.laugh(true); } }); }
give('monkey', {
  init(f, q) { ears(f, q, ARM_X, ARM_Y, .035, -.085); },
  // 배는 가슴 두드리기. 다른 데는 공중제비, 가슴 두드리기, 덩굴 타기
  tap(f, z, p, n) { if (gag(n)) return false; if (z === 'belly' || !up(f) || n % 3 === 2 && z !== 'foot') { if (!doing(f, 'beat')) beat(f); return true; } f.cry(); if (n % 3 === 0) { vine(f); return true; } f.launch(rnd(-60, 60), -860, p.x < f.s.cx ? 13 : -13); snd('boing', f, .3, 1.2); return true; },
  thrown(f) { Q(f).fly = 1.6; return f.s.vcy > -1500 && f.s.vcy < -900; },
  land(f) { const q = Q(f); q.fly = 0; if (q.tada) { q.tada = false; W.after(.1, () => { snd('tada', f, .5, 1.2); FX.stars(f.s.cx, f.headY, 8); f.cry(); }, f); } return false; },
  idle(f) { vine(f); },
  sit(f) { const h = Q(f).hang; if (h) { h.v += 3; f.cry(); } else cheer(f); },
  update(f, dt, q) {
    const s = f.s, h = q.hang; if (h) {
      if (f.ptr && f.ptr.rub) h.v += clamp(f.ptr.dx * -.004, -.3, .3); h.v += (-Math.sin(h.a) * 21 - h.v * .32) * dt; h.a += h.v * dt; const L = h.lamp; if (L) { L.vr = 0; L.rot = lerp(L.rot || 0, -h.a * .35, Math.min(1, dt * 14)); h.x = L.x - Math.sin(L.rot) * 60; }
      const t = h.tail; seatTo(f, h.x + Math.sin(h.a) * t, h.y + Math.cos(h.a) * t); s.want = Math.PI - h.a * 1.15; s.right = .5; if (!f.ptr && (h.t -= dt) <= 0) { snd('pop', f, .7, 1.1); f.launch(h.v * 60, -120, h.a > 0 ? -9 : 9); q.tada = true; } return;
    }
    // 들고 선반이나 전등 밑에 가면 꼬리가 스르륵 올라가고, 놓으면 매달려요
    if (f.mode === 'held') { const k = hook(s.cx, s.cy); if (k) { if (!q.hk) q.hk = { x: k.x, y: k.y }; if (!(q.tk >= 1)) S.keep('tail', 'stretchL', .25, 1 + .6 * (q.tk || 0), f.x); q.hk.x = k.x; q.hk.y = k.y; BAR.x = s.cx - 60; BAR.y = s.cy - 60; BAR.w = BAR.h = 120; q.tk = Math.min(1, (q.tk || 0) + dt * 5); } else q.hk = null; } else if (q.hk) q.hk = null;
    if (!q.hk && q.tk > 0) q.tk = Math.max(0, q.tk - dt * 7);
    // 날아가다가 선반이나 전등이 가까워도 꼬리로 덥석
    if (q.fly > 0) { q.fly -= dt; if (f.mode !== 'free' || !s.air) { if (f.mode !== 'free') q.fly = 0; } else if (q.fly < 1.5 && hook(s.cx, s.cy, 130)) { q.hk = HK; q.fly = 0; f.put(BAR); return; } }
    if (q.vine && q.vine.off && (q.vine.k -= dt * 2.4) <= 0) q.vine = null;
  },
  under(f, R, q) {
    if (q.tk > 0 && !q.hang) { const k = q.hk; if (k) { q.hx = k.x; q.hy = k.y; } const a = f.s.at(.2, .84, P1); ropeTo(R, a.x, a.y, q.hx, q.hy, -clamp(q.hx - f.s.cx + f.w * .62, 30, f.w * .8) * .8, smooth(0, 1, q.tk), true); }
    const v = q.vine; if (!v) return; const k = smooth(0, 1, v.k), n = 16, H = (v.L + f.h * .62 + 60) * k, sw = doing(f, 'vine') && f.slot ? 0 : Math.sin(W.t * 5) * .06; for (let i = 0; i < n; i++) { const t = i / (n - 1), a = v.a + sw + Math.sin(W.t * 3 - t * 3) * .02, r = t * H; VL[i * 2] = v.x + Math.sin(a) * r; VL[i * 2 + 1] = -30 + Math.cos(a) * r; }
    R.line(VL, n, 24, col(.18, .45, .12), 18); R.line(VL, n, 15, col(.42, .74, .24), 11); for (let i = 2; i < n; i++) FX.icon(K.leaf, VL[i * 2] + (i % 2 ? 22 : -22), VL[i * 2 + 1], 46, i % 3 ? [.42, .80, .24] : [.58, .90, .34], 1, i % 2 ? .3 : 2.2 + Math.sin(W.t * 4 + i) * .1);
  },
  draw(f, R, q) {
    const h = q.hang; if (h) { const a = f.s.at(.5, .96, P1); ropeTo(R, a.x, a.y, h.x, h.y, 9, 1, true); }
  },
});
// 흉내쟁이: 다른 친구를 톡하면, 조금 뒤에 똑같이 따라 해요
W.on('tap', (t, p) => {
  if (!t.isFriend || t.id === 'monkey') return; const f = W.friends.find(o => o.id === 'monkey'); if (!f || !easy(f) || Math.abs(f.s.cx - t.s.cx) > 720 || Q(f).mim > W.t) return; Q(f).mim = W.t + 2.4; const z = p.zone; f.lookAt = t; W.after(.42, () => { f.lookAt = null; if (!easy(f)) return; f.cry(.9); FX.add({ k: K.bang, x: f.s.cx + 60, y: f.headY - 10, s0: 20, s1: 60, life: .3, c: [1, .9, .4] }); if (z === 'foot') f.hop(rnd(-60, 60), 1.2); else if (z === 'belly') { f.tickle(); } else if (z === 'head') f.love(); else if (z === 'nose') { f.shut = .4; f.s.squash(-320); } else f.hop(0, .9); }, f);
});

// ================= 유주 ================= 모두의 대장
// 두 번 빙글(종이 인형처럼 몸을 뒤집으며). 어떤 친구든 돌아요
function twirl(o, n = 2) { if (o.has('twirl') || o.glass || o.mode === 'sleep') return; snd('whoosh', o, .3, 1.3); o.effect('twirl', { dur: .46 * n, tick(o, dt, e) { const c = Math.cos(smooth(0, 1, 1 - e.t / e.d.dur) * n * TAU); o.s.pose.sx *= Math.abs(c) < .22 ? (c < 0 ? -.22 : .22) : c; }, end(o) { FX.sparkle(o.s.cx, o.s.cy, 6, o.w * .6); o.s.wobble(220); } }); }
const crew = f => W.friends.filter(o => o !== f && easy(o) && Math.abs(o.s.cx - f.s.cx) < 1300 && W.seen(o.s.cx, -10)).sort((a, b) => a.s.cx - b.s.cx);
// x로 통통 뛰어가서 줄을 서요
function lineUp(o, x, f, t = 5) { o.lookAt = null; o.act = { t: 0, f(o, dt, a) { if (a.ok) return a.t > t; if (dash(o, x, 150) < 34) { a.ok = true; o.s.squash(-200); } return false; } }; }
function call(f) {
  const L = crew(f), n = L.length; if (!n) return; const l = L.filter(o => o.s.cx < f.s.cx), r = L.filter(o => o.s.cx >= f.s.cx); while (l.length > r.length + 1) r.unshift(l.pop()); while (r.length > l.length + 1) l.push(r.shift()); const g = clamp((W.vw - 350) / (n + 1), 110, 190), c = clamp(f.s.cx, W.cam.x + 185 + l.length * g, W.cam.x + W.vw - 120 - r.length * g); if (Math.abs(c - f.s.cx) > 40) lineUp(f, c, f, .1); l.forEach((o, i) => lineUp(o, c - (l.length - i) * g, f)); r.forEach((o, i) => lineUp(o, c + (i + 1) * g, f)); for (const o of L) W.after(rnd(.1, .4), () => o.cry(.5), o);
}
// 파도타기 → 다 같이 점프 → 다 같이 빙글
function order(f, k) {
  const L = [...crew(f), f].sort((a, b) => a.s.cx - b.s.cx), i0 = L.indexOf(f); L.forEach((o, i) => W.after(k === 1 ? Math.abs(i - i0) * .13 : .05, () => { if (o.mode !== 'free' || o.air || o.ptr) { o.s.squash(-300); return; } if (k === 3) { twirl(o, 2); return; } o.hopT = 0; o.s.squash(200); o.s.push(0, k === 1 ? -620 : -860); snd('hop', o, .4, 1 + i * .08); if (o !== f) o.gape(.6, 1.5); }, o));
  if (k === 2) { snd('yay', f, .4); FX.confetti(f.s.cx, f.headY - 60, 14); W.after(.75, () => { W.shake(5); snd('thud', f, .4); }, f); } if (k === 1) S.tone(523, { v: .16, len: .3 });
}
function dance(f) {
  const N = [523, 659, 784, 659, 698, 880, 1047, 1047]; act(f, 'dance', { dur: 2.95, shy: true, tick(f, dt, a) { if (a.t < a.n * .35 || a.n > 7) return; const i = a.n++, d = i % 2 ? 1 : -1; S.tone(N[i], { v: .17, len: .4 }); snd('tok', f, .4, 1.3); FX.notes(f.s.cx + d * 60, f.headY, 1); const go = o => { if (o.mode !== 'free' || o.ptr || o.air > .1) { o.s.wobble(d * 200); return; } o.act = null; o.tNext = Math.max(o.tNext, .8); o.s.wobble(d * 330); o.hopT = 0; o.hop(d * 26, i === 7 ? 1.3 : .5); }; go(f); for (const o of crew(f)) W.after(.09, () => go(o), o); if (i === 7) W.after(.3, () => f.laugh(true), f); } });
}
give('yuju', {
  // 부르면 모두 달려와 줄을 서요(가만히 기다리던 친구도). 거듭 부르면 파도타기, 점프, 빙글
  // 얼굴을 톡하면 쪽 하고 하트를 날려요. 부를 친구가 없으면 혼자 빙글빙글, 세 번째에는 춤
  tap(f, z, p, n) {
    if (gag(n)) return false; if (z === 'nose' || z === 'mouth') { const m = f.pt('m', P1); snd('kiss', f, .7); f.shut = .4; f.s.squash(-260); FX.hearts(m.x, m.y, 5); if (n % 2 === 0) twirl(f, 1); return true; }
    const q = Q(f); q.call = W.t - (q.ct || -99) < 9 ? (q.call || 0) + 1 : 0; q.ct = W.t; f.laugh(); f.s.squash(-420); if (f.slot || f.air) return true; for (const o of W.friends) if (o.pausedMind && !o.hide && !o.slot) { o.pausedMind = false; o.stayT = 0; o.lookAt = null; }
    if (!crew(f).length) { if (doing(f, 'dance')) return true; if (n % 3) { twirl(f, n % 3); FX.notes(f.s.cx, f.headY, 2); f.hop(0, .7); } else dance(f); return true; } if (q.call === 0) { call(f); FX.ring(f.s.cx, f.s.cy, 420, [1, .85, .4], .5, .5); FX.notes(f.s.cx, f.headY, 3); snd('jingle', f, .5, 1.2); } else order(f, (q.call - 1) % 3 + 1); return true;
  },
  // 유주를 마구 흔들면 화면의 친구들이 모두(욕조에 앉은 친구도) 같이 빙글
  shaken(f) { for (const o of W.friends) if (o !== f && !o.hide && !o.ptr && W.seen(o.s.cx, -10)) W.after(rnd(.3), () => { o.lookAt = null; twirl(o, 2); }, o); },
  idle(f) { dance(f); },
  // 유주를 들고 다니면 친구들이 밑에서 한 줄로 졸졸
  update(f, dt, q) {
    if (!f.held) { q.fw = .6; return; } if (Math.abs(f.s.vcx) > 90) q.dir = Math.sign(f.s.vcx); if ((q.fw -= dt) > 0) return; q.fw = .55; const L = crew(f), d = q.dir || 1; L.sort((a, b) => Math.abs(a.s.cx - f.s.cx) - Math.abs(b.s.cx - f.s.cx)); L.forEach((o, i) => { if (o.id === 'chick') return; const x = edge(f.s.cx - d * (i ? 40 + i * 150 : 40), 70); if (Math.abs(x - o.s.cx) > 70) lineUp(o, x, f, .1); });
  },
});
// 유주랑 뽀뽀한 친구는 좋아서 두 번 빙글
W.on('kiss', (a, b) => { const o = a.id === 'yuju' ? b : b.id === 'yuju' ? a : null; if (o) W.after(.7, () => { twirl(o, 2); o.laugh(true); }, o); });
// 유주가 자면 모두 하품하고 스르르 낮잠. 유주가 깨면 다 같이 일어나요
W.on('sleep', f => {
  if (f.id !== 'yuju') return; const q = Q(f), n = q.nap = []; W.friends.filter(o => o !== f && easy(o) && Math.abs(o.s.cx - f.s.cx) < 900).forEach((o, i) => W.after(1.2 + i * .55, () => { if (f.mode === 'sleep' && q.nap === n && easy(o)) { o.sleep(); n.push(o); } }, o)); if (W.night < .5) W.after(rnd(15, 20), () => { if (f.mode === 'sleep' && W.night < .5 && q.nap === n && !f.ptr) f.wake(); }, f);
});
W.on('wake', f => { if (f.id !== 'yuju' || !f.pw || !f.pw.nap) return; const n = f.pw.nap; f.pw.nap = null; n.forEach((o, i) => W.after(.25 + i * .2, () => { if (o.mode === 'sleep' && W.night < .5) { o.wake(); if (o.mode === 'free') o.s.push(0, -420); } }, o)); });
// ================= 욕조 장기 ================= 물에 들어가면 저마다 다른 물놀이(세 번째 톡마다, 가끔은 스스로)
// 물 밖으로 나가면 그만두고, 끝나면 각도와 무게가 저절로 돌아와요
function bathe(f, name, dur, tick) { act(f, name, { dur, shy: true, move: true, tick(f, dt, a, q) { const w = f.inW; if (!w || !w.surf) return !f.ins; return tick(f.s, dt, a, q, w, w.surf(f.s.cx)); } }); }
const splat = (f, w, x, p) => { const y = w.surf(x); FX.splash(x, y, p, w.tint ? w.tint(x, y + 20) : undefined); w.poke(x, 150 + 280 * p, 24 + 24 * p); };
const mates = (f, fn) => { for (const o of W.friends) if (o !== f && o.inW && o.inW === f.inW && !o.held && !o.hide) fn(o); };
const mid = w => (w.x0 + w.x1) / 2;
// 욕조 밖에 서 있는 가까운 친구들까지 물벼락
function soak(f, r, k) { for (const o of W.friends) if (o !== f && !o.hide && !o.glass && !o.held && o.inW !== f.inW && !(o.slot && o.slot.shield) && Math.abs(o.s.cx - f.s.cx) < r) { o.showered(rnd(.2, .8), rnd(0, .4), k); o.shut = Math.max(o.shut || 0, .35); o.s.squash(-160 - 40 * k); } }
// 돼지: 볼을 부풀리고 꼬르륵 잠수했다가 방귀 거품과 함께 뿅
TUB.pig = f => bathe(f, 'sub', 3.6, (s, dt, a, q, w, y) => {
  const t = a.t, D = smooth(.35, .8, t) * (1 - smooth(2.05, 2.2, t)), B = smooth(0, .3, t) * (1 - smooth(2.1, 2.4, t)); q.tx *= 1 + .13 * B; q.ty *= 1 - .36 * D; a.dep = a.n ? undefined : lerp(.04, .42, D); if (!a.go) { a.go = true; snd('gulp', f, .8, .8); }
  if (D > .6) { f.shut = .1; S.keep('sub', 'bubble', .7 * lv(f), .85, f.x); if (chance(dt * 16)) { const x = s.cx + rnd(-60, 60); FX.bubbles(x, y, 1); w.poke(x, -110, 20); } s.wobble(rnd(-40, 40)); }
  if (!a.n && t > 2.1) { a.n = 1; snd('fart', f, 1, .8); w.poke(s.cx, -560, 60); FX.bubbles(s.cx, y, 7); FX.poof(s.cx, y - 40, .9, [.86, .97, .74]); splat(f, w, s.cx - 80, .5); splat(f, w, s.cx + 80, .5); s.squash(-520); s.push(0, -780); mates(f, o => { o.s.squash(-300); o.gape(.4, 1.5); }); }
  if (a.n === 1 && t > 2.75) { a.n = 2; f.laugh(true); f.cry(.7); for (const o of W.friends) if (o !== f && !o.hide && !o.held && Math.abs(o.s.cx - s.cx) < 480) W.after(rnd(.1, .4), () => o.laugh(), o); }
});
// 토끼: 물 위에 귀만 쏙. 잠망경처럼 두리번거리다가 높이 풍덩
TUB.rabbit = f => bathe(f, 'scope', 4.6, (s, dt, a, q, w, y) => {
  const t = a.t, D = smooth(.1, .55, t); if (!a.n) {
    q.ty *= 1 - .24 * D; q.tx *= 1 - .06 * D; a.dep = lerp(.05, .32, D); s.want = D * .3 * Math.sin((t - .5) * 4.2); a.b = a.b || 0; if (chance(dt * 5)) FX.bubbles(s.cx + rnd(-40, 40), y, 1);
    if (a.b < 3 && t > .75 + a.b * .75) { S.tone(a.b % 2 ? 1175 : 1397, { v: .13, len: .5 }); FX.add({ k: K.ring, x: s.cx, y, s0: 50, s1: 300, life: .7, a: .7, asp: .22 }); a.b++; }
    if (t > 2.9) { a.n = 1; a.dep = undefined; s.want = 0; s.setV(0, -1240); s.squash(-560); snd('boing', f, .8, 1.1); snd('splashB', f, .7, 1.15); splat(f, w, s.cx, 1.1); Glass.drops(5); f.cry(); } return;
  }
  if (a.n === 1) { f.want1 = 1.5; if (s.vcy > 0 && s.cy > y - f.h * .24) { a.n = 2; splat(f, w, s.cx, 1); snd('splashB', f, .7); mates(f, o => o.s.push(0, -420)); soak(f, 380, 1); f.laugh(true); } }
});
// 강아지: 욕조 끝에서 끝까지 첨벙첨벙 개헤엄
TUB.puppy = f => bathe(f, 'paddle', 4, (s, dt, a, q, w) => {
  if (!a.d) { a.d = s.cx < mid(w) ? 1 : -1; f.cry(); } const k = smooth(0, .3, a.t) * (1 - smooth(3.3, 3.8, a.t)), m = f.w * .55; a.st = Math.abs(s.vcx) < 120 && k > .6 ? (a.st || 0) + dt : 0; if ((a.d > 0 ? s.cx > w.x1 - m : s.cx < w.x0 + m) || a.st > .22) { a.d = -a.d; a.st = -.25; s.squash(-280); }   // 끝이나 친구에게 부딪히면 돌아서요
  a.dep = .04; s.want = a.d * .42 * k; s.vcx += (a.d * 360 * k - s.vcx) * Math.min(1, dt * 7); f.want1 = 1.3; q.ty *= 1 + .05 * Math.sin(a.t * 24) * k;
  if ((a.s = (a.s || 0) - dt) < 0 && k > .5) { a.s = .16; a.n++; splat(f, w, s.cx - a.d * f.w * .42, .26); if (a.n % 2) snd('splash', f, .32, 1.25); if (a.n % 8 === 7) f.cry(.7); } if (!a.e && a.t > 3.6) { a.e = true; f.laugh(true); }
});
// 곰: 벌러덩 누워 둥둥 떠다니며 배를 북처럼 둥둥
TUB.bear = f => bathe(f, 'otter', 4.8, (s, dt, a, q, w) => {
  if (!a.d) { a.d = s.cx < mid(w) ? -1 : 1; snd('ah', f, .7, .85); } const k = smooth(0, .5, a.t) * (1 - smooth(4, 4.4, a.t)); a.dep = .02; s.right = 2.6; s.want = a.d * 1.25 * k; s.vcx += (Math.sin(a.t * 1.7) * 90 * k - s.vcx) * Math.min(1, dt * 3); if (k > .5) f.shut = .1;
  if (a.n < 6 && a.t > 1 + a.n * .4 + (a.n > 2 ? .3 : 0)) { const b = f.pt('b', P1); snd('thud', f, .5, 1.35 + .16 * (a.n % 3)); s.poke(b.x, b.y, 760, .3); FX.notes(b.x, b.y - 60, 1); FX.ring(b.x, b.y, 110, [1, .9, .7], .25, .6); w.poke(s.cx, 120, 60); a.n++; } if (!a.e && a.t > 4.1) { a.e = true; splat(f, w, s.cx, .5); snd('splash', f, .5); f.laugh(true); }
});
// 사자: 머리를 푹 담갔다가 갈기를 활짝, 탈탈탈 털면 모두 물벼락
TUB.lion = f => bathe(f, 'dunk', 3.7, (s, dt, a, q, w, y) => {
  const t = a.t, D = smooth(.1, .5, t); if (t < 1.3) { a.dep = lerp(.05, .42, D); q.ty *= 1 - .4 * D; q.tx *= 1 + .1 * D; f.shut = .1; if (chance(dt * 14)) FX.bubbles(s.cx + rnd(-60, 60), y, 1); return; }
  if (!a.n) { a.n = 1; a.dep = undefined; a.s = .45; a.k = 1; mane(q, 1.2); q.full = true; q.maT = 4; q.mv += 16; s.push(0, -860); s.squash(-520); snd('splashB', f, .8); snd('poof', f, .6); splat(f, w, s.cx, .9); f.cry(); return; }
  if (t < 3 && (a.s -= dt) < 0) { a.s = .075; a.k = -a.k; if (a.n++ === 1) snd('shake', f, .9, .9); s.wobble(a.k * 640); f.shut = .1; const c = f.pt('f', P2); for (let i = 0; i < 2; i++) FX.add({ k: K.drop, x: c.x + a.k * f.w * .5, y: c.y + rnd(-90, 90), vx: a.k * rnd(320, 760), vy: rnd(-480, -60), g: 1300, s0: 20, s1: 9, life: .75, c: [.72, .92, 1], a: .95, aim: true }); if (a.n % 5 === 0) soak(f, 460, 1.4); }
  if (!a.e && t > 3.1) { a.e = true; f.laugh(true); FX.sparkle(s.cx, f.headY, 7, f.w * .6); }
});
// 원숭이: 점점 높이 뛰어 풍덩, 풍덩, 두 바퀴 돌아 폭탄 다이빙
TUB.monkey = f => bathe(f, 'bomb', 5.4, (s, dt, a, q, w, y) => {
  if (a.up) {
    f.want1 = 1.4; if (a.n === 3) { s.right = 0; s.w0 = a.d * 2 * TAU / a.air; q.tx *= .9; q.ty *= .86; } if (a.t < a.t1 + .15 || s.vcy < 0 || s.cy < y - f.h * .24) return;
    a.up = false; a.t1 = a.t; s.right = 1.6; const n = a.n; splat(f, w, s.cx, .35 + .4 * n); snd(n > 1 ? 'splashB' : 'splash', f, .45 + .16 * n, 1.2 - .1 * n); mates(f, o => o.s.push(0, -190 * n)); soak(f, 200 + 110 * n, .5 * n); if (n === 3) { Glass.drops(8); W.shake(4); for (const d of [-1, 1]) splat(f, w, s.cx + d * 110, .8); W.after(.4, () => f.laugh(true), f); } return;
  }
  if (a.n >= 3) return a.t > a.t1 + .9; if (a.t < (a.n ? a.t1 + .45 : .12)) return; a.n++; a.up = true; a.t1 = a.t; a.d = chance(.5) ? 1 : -1; const v = 620 + 230 * a.n; a.air = 2 * v / G; s.squash(-440); s.setV(clamp((mid(w) - s.cx) * .6, -160, 160), -v); snd('boing', f, .5 + .12 * a.n, .85 + .14 * a.n); if (a.n > 1) f.cry(.6 + .1 * a.n);
});
// 유주: 왼손 오른손 찰박찰박 반짝반짝 작은 별. 같이 탄 친구들은 박자에 맞춰 출렁
const CLAP = [523, 523, 784, 784, 880, 880, 784];
TUB.yuju = f => bathe(f, 'clap', 4.2, (s, dt, a, q, w, y) => {
  if (a.n < 7) { if (a.t < .1 + a.n * .4) return; const d = a.n % 2 ? 1 : -1, x = clamp(s.cx + d * 125, w.x0 + 40, w.x1 - 40); S.tone(CLAP[a.n], { v: .2, len: .45 }); FX.notes(x, y - 60, 1); splat(f, w, x, .4); snd('splash', f, .32, 1.15); s.wobble(d * 280); s.squash(-170); mates(f, o => { o.s.wobble(-d * 240); o.s.push(0, -180); }); a.n++; return; }
  if (a.n === 7 && a.t > 3) { a.n = 8; s.push(0, -460); s.squash(-300); } if (a.n === 8 && a.t > 3.35) { a.n = 9; for (const d of [-1, 1]) splat(f, w, clamp(s.cx + d * 125, w.x0 + 40, w.x1 - 40), .9); snd('splashB', f, .7, 1.1); FX.bubbles(s.cx, y - 40, 8); f.laugh(true); mates(f, o => { o.s.push(0, -320); W.after(.2, () => o.laugh(true), o); }); }
});
// 병아리: 오리처럼 거꾸로 쏙. 엉덩이만 동동
TUB.chick = f => bathe(f, 'dabble', 2.9, (s, dt, a, q, w, y) => {
  if (!a.d) { a.d = chance(.5) ? 1 : -1; snd('plop', f, .7, 1.4); } if (a.t < 1.9) { a.dep = .02; s.right = 3.2; s.want = a.d * (2.95 + .22 * Math.sin(a.t * 17)); if (chance(dt * 9)) FX.bubbles(s.cx + rnd(-30, 30), y, 1); return; }
  a.dep = undefined; s.right = 2.6; s.want = 0; if (!a.n) { a.n = 1; splat(f, w, s.cx, .5); snd('splash', f, .5, 1.3); feather(s.cx, y - 40, 3); f.cry(); s.squash(-300); }
});
// 양: 젖은 털을 비틀어 쭈우욱 짜면 퐁 하고 다시 솜공
TUB.sheep = f => bathe(f, 'wring', 3.2, (s, dt, a, q, w, y) => {
  const t = a.t; if (t < 1.4) {
    const D = smooth(0, .35, t); a.dep = lerp(.05, -.2, D); q.tx *= 1 - .32 * D + .06 * D * Math.sin(t * 32); q.ty *= 1 + .2 * D; s.wobble(rnd(-70, 70) * D); f.shut = .1; S.keep('wring', 'towel', .55 * lv(f), .8 + .4 * D, f.x); if (chance(dt * 9)) w.poke(s.cx + rnd(-60, 60), 130, 26);
    if (chance(dt * 30)) { const d = chance(.5) ? 1 : -1, p = s.at(.5 + d * .34, rnd(.3, .6), P1); FX.add({ k: K.drop, x: p.x, y: p.y, vx: d * rnd(20, 120), vy: rnd(0, 120), g: 1500, s0: 20, s1: 11, life: .5, c: [.66, .89, 1], a: .95, aim: true }); } return;
  }
  if (!a.n) { a.n = 1; a.dep = undefined; f.skin.fade('wet', 1); q.soak = 0; q.dry = W.t + 1.7; q.wool = 3; q.wT = 9; snd('popcorn', f, .6, 1.1); snd('pop', f, .9, .8); tuft(s.cx, s.cy - f.h * .2, 10, { sp: 360 }); s.squash(-500); s.push(0, -480); f.cry(); mates(f, o => o.s.push(Math.sign(o.s.cx - s.cx) * 340, -200)); } if (a.n === 1 && t > 2.2) { a.n = 2; f.laugh(true); }
});
// 고양이: 물에 조심조심 코를 대 봤다가… 앗 차가워! 털이 쭈뼛
TUB.cat = f => bathe(f, 'dip', 3.4, (s, dt, a, q, w, y) => {
  const t = a.t; if (!a.d) a.d = s.cx < mid(w) ? 1 : -1; if (t < 1.5) { s.right = 2.2; s.want = a.d * .62 * smooth(.1, 1.35, t); q.ty *= 1 - .05 * smooth(.9, 1.4, t); f.want1 = 1; return; }
  if (!a.n) { a.n = 1; const x = s.cx + a.d * f.w * .42; snd('drip', f, 1, 1.2); FX.add({ k: K.ring, x, y: w.surf(x), s0: 16, s1: 150, life: .5, a: .8, asp: .3 }); w.poke(x, 120, 18); f.gape(.5, 1.2); } s.want = t < 1.85 ? a.d * .62 : 0;
  if (a.n === 1 && t > 1.85) { a.n = 2; q.fz = 1.5; snd('poof', f, .7, 1.2); f.cry(); s.squash(-640); s.push(-a.d * 160, -940); splat(f, w, s.cx, .8); snd('splash', f, .6, 1.1); tuft(s.cx, s.cy - f.h * .2, 4, { c: [1, .76, .45] }); mates(f, o => { o.s.squash(-300); o.gape(.4, 1.5); }); } if (a.n === 2 && t > 2.7) { a.n = 3; f.love(); }
});
// 판다: 물레방아처럼 두 바퀴. 반 바퀴마다 철썩
TUB.panda = f => { const d = chance(.5) ? 1 : -1; f.cry(); bathe(f, 'mill', 1.7, (s, dt, a, q, w, y) => { if (a.t > 1.55) return true; s.right = 0; s.w0 = d * 8.1; f.shut = .1; f.want1 = 1.3; if (a.t > a.n * .388) { a.n++; snd('splash', f, .5, 1 + .06 * a.n); splat(f, w, s.cx + d * f.w * .3, .5); if (a.n === 3) f.laugh(true); } }); };
TUB.elephant = fountain;
// 호랑이: 물속에 납작 숨었다가 까꿍
TUB.tiger = f => peek(f, rnd(1, 1.5));

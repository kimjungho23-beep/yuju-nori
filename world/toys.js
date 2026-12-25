// 장난감 상자의 장난감들: 침실에서 꺼내 온 마을로 들고 다니며 친구·가구·장소 어디에나 대 보는 것들이에요.
//  - 끈끈이(눈알·입·볼·반창고): 아무 데나 착 붙고, 당기면 쭈욱 늘어나다 찌익 떨어져요. 눈이나 입이 붙은 물건은 살아나요
//  - 돋보기·손전등·블록·공·악기·곰인형·풍선: 저마다 친구와 물건을 만나면 다른 일이 일어나요
//  - 쓰는 법: makeToy('ball', x, y, {vx, vy, lane}) / 매 장면 toysTick(dt) / 저장 saveToys(), 되살리기 loadToys(d) / 나와 있는 것 toysOut('ball')
//  - 다른 물건에서: noStick이 참이면 끈끈이가 안 붙고, 담는 곳에 toys가 참이면 끈끈이도 담겨요. t.soul이 있으면 살아난 물건, t.to가 있으면 지금 쓰는 중
//  - 알림(W.on): stack(맨 아래 블록, 층수) crash(맨 아래 블록, 개수) balloonpop(x, y) toymore(이름, 다 쓴 장난감)
import { W, Prop, Item, clamp, lerp, rnd, pick, chance, G } from './core/world.js';
import { FX, K } from './core/fx.js';
import { S } from './core/sound.js';
import { V } from './core/voice.js';
import { col, loadBitmap } from './core/gl.js';
import { Bubble } from './items.js';
import { crunch } from './foods.js';
import { Dir } from './director.js';

const P1 = {}, P2 = {}, Q = { x: 0, y: 0 }, Q0 = { x: 0, y: 0 }, TAU = Math.PI * 2, FLOOR = 622;
const isItem = t => t instanceof Item, angOf = t => t.isFriend ? t.s.a : t.rot || 0;
// 가구의 진짜 크기: 잡히는 범위를 따로 둔 가구는 gw·gh에 적어 둬요. 모양이 움직이는 가구(이불·커튼·옷장 문)는 cling(그림 속 → 세상), clingAt(거꾸로)으로 붙은 것을 데리고 다녀요
const wOf = t => t.gw || t.w, hOf = t => t.gh || t.h;
// 물건 t의 그림 속 자리(u,v)가 지금 세상 어디인지: 통통·기울기·말랑함까지 따라가요. raw면 친구의 '지금 그림' 자리 그대로
function spot(t, u, v, o, raw) {
  if (t.isFriend) { if (t.curled && !raw) { const m = t.uv(u, v); u = m.u; v = m.v; } const s = t.s, a = clamp(u, 0, 1), b = clamp(v, 0, 1); s.at(a, b, o); if (a !== u || b !== v) { const c = Math.cos(s.a), n = Math.sin(s.a), dx = (u - a) * t.w, dy = (v - b) * t.h; o.x += dx * c - dy * n; o.y += dx * n + dy * c; } return o; }
  const k = t.k || 1, mid = t.ay === undefined, c = Math.cos(t.rot || 0), n = Math.sin(t.rot || 0), X = (u - (mid || t.ax === undefined ? .5 : t.ax)) * wOf(t) * (t.flip ? -1 : 1) * (2 - k), Y = (v - (mid ? .5 : t.ay)) * hOf(t) * k; o.x = t.x + X * c - Y * n; o.y = (mid ? t.y - hOf(t) / 2 * k : t.y) + X * n + Y * c; if (t.cling) t.cling(u, v, o); return o;
}
// 거꾸로: 세상 자리 → 그림 속 자리(웅크려 자는 친구는 앉은 그림의 자리로 바꿔 적어요)
function unspot(t, x, y, o) {
  if (t.isFriend) { t.s.inv(x, y, o); if (t.curled) { const A = t.m.an, B = t.m.nap.an; let k = 'o', d = 9; for (const i in B) { const e = Math.hypot((B[i][0] - o.u) * t.m.nap.ar, B[i][1] - o.v); if (e < d) { d = e; k = i; } } const q = t.H0 / t.H1; o.u = clamp(A[k][0] + (o.u - B[k][0]) * q * t.m.nap.ar / t.m.ar, 0, 1); o.v = clamp(A[k][1] + (o.v - B[k][1]) * q, 0, 1); } return o; }
  if (t.clingAt) return t.clingAt(x, y, o); const k = t.k || 1, mid = t.ay === undefined, c = Math.cos(t.rot || 0), n = Math.sin(t.rot || 0), dx = x - t.x, dy = y - (mid ? t.y - hOf(t) / 2 * k : t.y);
  o.u = (dx * c + dy * n) / (wOf(t) * (t.flip ? -1 : 1) * (2 - k)) + (mid || t.ax === undefined ? .5 : t.ax); o.v = (dy * c - dx * n) / (hOf(t) * k) + (mid ? .5 : t.ay); return o;
}
// 친구마다 물건을 쥘 손 자리
const HAND = { shark: [.08, .72], penguin: [.93, .66], whale: [.09, .80], octo: [.93, .55], turtle: [.06, .60], crab: [.83, .22], fish: [.93, .42], dolphin: [.85, .62], rabbit: [.90, .65], deer: [.78, .08], raccoon: [.62, .63], tiger: [.89, .53], puppy: [.77, .60], giraffe: [.66, .06], cat: [.88, .57], bear: [.88, .53], panda: [.89, .54], elephant: [.79, .60], lion: [.80, .58], monkey: [.83, .56], fox: [.88, .60], squirrel: [.92, .54], chick: [.92, .55], pig: [.85, .58], sheep: [.78, .57], koala: [.82, .54], yuju: [.88, .64] }, handOf = f => HAND[f.id] || [.88, .58];
const wideOf = t => t.isFriend && t.curled ? t.H1 * t.m.ar * t.size : wOf(t);   // 웅크려도 붙인 것의 크기는 그대로
// 살 잡아당기기: 붙은 자리의 살이 손 쪽으로 쭈욱 따라와요(친구는 제자리에 발을 버텨요). 놓으면 출렁 돌아와요
function pullSkin(f, id, x, y, dx, dy, k = .5) {
  const s = f.s; let g = null; if (f.mode === 'free' && !f.air) { if (!(W.t - f.brT < .2)) f.brX = s.cx; f.brT = W.t; s.vcx = lerp(s.vcx, clamp((f.brX - s.cx) * 9, -500, 500), .35); } for (const q of s.grabs) if (q.id === id) g = q; if (!g) { g = s.grab(id, x, y, .2); g.k = .004; g.slack = 1; g.lim = f.w * .21; }
  const c = Math.cos(s.a), n = Math.sin(s.a), X = g.gx * c - g.gy * n, Y = g.gx * n + g.gy * c, l = Math.hypot(dx, dy) || 1, m = Math.min(l * k, g.lim * .96); g.tx = s.cx + s.s00 * X + s.s01 * Y + dx / l * m; g.ty = s.cy + s.s01 * X + s.s11 * Y + dy / l * m;
}
const LET = { x: 0, y: 0, vx: 0, vy: 0 };
function letSkin(f, id) { f.s.drop(id); if (f.mode === 'held' && !f.ptr && !f.s.byHand) { LET.x = f.s.cx; LET.y = f.s.cy; f.release(LET, false); } }   // 그사이 손을 놓은 친구가 공중에 걸려 있지 않게

// ================= 바탕 =================
// 그릴 때 쓰는 빛깔(매 장면 새로 만들지 않게)
const INK = { goo: [.92, .97, 1], drip: [.84, .95, 1], warm: [1, .93, .72], paper: [1, .96, .84], white: [1, 1, 1], cave: [.62, .80, 1], frost: [.90, .96, 1], rim: [1, .97, .95], rose: [1, .5, .6], wine: [.80, .14, .28], red: [1, .34, .46], pale: [1, .85, .9], gold: [1, .85, .35], pink: [1, .45, .6], sky: [.55, .75, 1], lemon: [1, 1, .8], cream: [1, 1, .9], skin: [.80, .62, .42], gas: [.74, 1, .50] };
const toys = [], souls = []; let last = -1;
// 한 장면에 한 번만: 누가 먼저 부르든(침실 update든 장난감 스스로든) 똑같아요
function pulse(dt) { if (W.n === last) return; last = W.n; band.tick(dt); for (let i = souls.length - 1; i >= 0; i--) souls[i].tick(dt); }
class Toy extends Item {
  constructor(o) { super({ bounce: .3, wt: .25, slop: 8, raise: 30, ...o }); this.kind = 'toy'; this.by = null; this.apN = 5; this.apT = 0; toys.push(this); }
  free() { const i = toys.indexOf(this); if (i >= 0) toys.splice(i, 1); this.ungive(); }
  down(p) { this.boing(-5); S.play(this.sndDown || 'grab', { x: this.x, v: .3 }); }
  tick(dt) { pulse(dt); this.kv = clamp(this.kv, -15, 15); this.k = clamp(this.k, .6, 1.45); if (this.by) this.carried(dt); else if (!this.held && !this.slot && !this.fixed) { this.fence(); if (!this.on) this.apN = 5; else if (this.apN > 0 && !this.rest && (this.apT -= dt) < 0) this.apart(); } }
  // 내려앉은 자리가 다른 장난감과 겹치면 살금살금 비켜 앉아요(뒤에 숨어 못 찾는 장난감이 없게)
  apart() { this.apT = .34; this.apN--; if (this.ptr || this.to || this.ins || this.inW) return; for (const t of toys) if (t !== this && t.on && !t.rest && !t.held && !t.slot && !t.by && !t.base) { const d = this.x - t.x, m = (this.w + t.w) * .37 - Math.abs(d); if (m > 6) { this.vx = (d < 0 ? -1 : 1) * clamp(m * (this.roll ? 1.6 : 6.8), 40, 420); this.sleep = 0; return; } }
    // 큰 장난감이 친구 앞을 가리면 친구가 옆으로 비켜 앉아 구경해요
    if (this.w > 140 && this.h > 120) for (const f of W.friends) if (f.mode === 'free' && !f.busy && !f.act && !f.air && !f.ptr && f.lane <= this.lane + 4 && Math.abs(f.x - this.x) < (this.w + f.w) * .36) { const c = W.cam.x, m = (this.w + f.w) * .46, ok = x => x > c + f.w * .45 && x < c + W.vw - f.w * .45 && !W.friends.some(o => o !== f && Math.abs(o.x - x) < (o.w + f.w) * .3); let X = this.x + (f.x < this.x ? -m : m); if (!ok(X)) { X = 2 * this.x - X; if (!ok(X)) continue; } f.lookAt = this; f.walk(X, () => { if (f.lookAt === this) f.lookAt = null; f.laugh(); }); return; }
  }
  phys(h) { if (!this.by) super.phys(h); }
  // 친구가 지녔거나 어딘가 붙어 있으면 쓰는 중(장난감 상자가 도로 거둬 가지 않게)
  get to() { return this.at1 || this.by; } set to(v) { this.at1 = v; }
  dragStart(p) { const f = this.ungive(); super.dragStart(p); if (f && this.taken) this.taken(f); }
  // ---- 친구 손에 ---- 그림 속 (u,v)에 붙어 다녀요: 친구를 들어도, 재워도, 방을 옮겨도. ox,oy는 장난감 크기의 비율로 비켜 선 만큼
  give(f, u, v, o = {}) {
    this.ungive(); if (this.slot) this.leave(); if (this.ins) this.outof(); this.held = false; this.vx = this.vy = this.vr = 0; this.inW = null; this.wasIn = this.on = false; this.rest = null; if (this.ptr) { this.ptr.thing = null; this.ptr = null; }
    const b = this.by = { f, u, v, ox: 0, oy: 0, r: 0, dz: .3, ...o, t: 0, k: o.quiet ? 1 : 0, x: this.x, y: this.y, a: this.rot, rec: null }; f.stick.push(b.rec = { id: this.toy, tx: null, u, v, w: +(this.w / wideOf(f)).toFixed(3), rot: (this.hue || 0) / 100, toy: this }); return b;
  }
  ungive() { const b = this.by; if (!b) return null; this.by = null; const i = b.f.stick.indexOf(b.rec); if (i >= 0) b.f.stick.splice(i, 1); this.hide = false; if (this.freed) this.freed(b.f); return b.f; }
  carried(dt) {
    const b = this.by, f = b.f; if (f.dead) { this.ungive(); if (W.seen(this.x, 60)) this.tumble(); else W.remove(this); return; } if (f.stick.indexOf(b.rec) < 0) { this.ungive(); this.tumble(); return; } b.t += dt; this.z = f.z + b.dz; this.hide = !!f.hide; this.sleep = 0; if (b.loose) return;
    b.k = Math.min(1, b.k + dt * 4.5); const q = b.k * b.k * (3 - 2 * b.k), a = f.s.a + b.r, c = Math.cos(a), n = Math.sin(a), X = b.ox * this.w, Y = b.oy * this.h; spot(f, b.u, b.v, Q); this.vx = f.s.vcx; this.vy = f.s.vcy; this.x = lerp(b.x, Q.x + X * c - Y * n, q); this.y = lerp(b.y, Q.y + X * n + Y * c + this.h / 2, q); this.rot = lerp(b.a, a, q);
  }
  tumble() { this.on = false; this.sleep = 0; this.vy = -170; this.lane = this.z = W.laneFor(this.x, 0, null); }
  draw(R) { if (!this.by) super.draw(R); else if (this.paint) this.paint(R); else R.spr(this.tx, this.x, this.y - this.h / 2 * this.k, this.w * (this.flip ? -1 : 1) * (2 - this.k), this.h * this.k, { rot: this.rot }); }
  // 던진 장난감은 보이는 화면 끝에서 통 튕겨 돌아와요(옆방으로 사라지지 않게)
  fence() {
    const c = W.cam, m = this.w * .46, a = c.x + m, b = c.x + W.vw - m; if (c.to || W.focus) { this.inV = false; return; } if (this.x >= a && this.x <= b) { this.inV = true; return; } if (!this.inV) return;
    if (this.x < a) { this.x = a; if (this.vx < -40) this.wallHit(1); } else { this.x = b; if (this.vx > 40) this.wallHit(-1); }
  }
  wallHit(d) { const v = Math.abs(this.vx); this.vx = d * v * (this.wallB || .72); this.vr *= -.6; this.boing(-Math.min(6, v * .008)); if (v > 160) { S.play(this.snd || 'tok', { x: this.x, v: clamp(v / 1500, .12, .6), p: 1.1 }); FX.ring(this.x - d * this.w * .45, this.y - this.h / 2, 60 + v * .04, [1, 1, 1], .3, .5); } }
}

// ================= 끈끈이 =================
// 손에 들면 뒤에 풀이 대롱대롱 늘어지고, 물건 위를 스치면 풀이 달라붙었다 톡톡 끊어져요. 놓으면 착! 붙은 것을 당기면 쭈욱 늘어나다 찌익.
const stuck = [], GOO = [[-.33, -.2], [.34, -.16], [-.18, .3], [.24, .3], [.02, .02]], PT = new Float32Array(40), PB = new Float32Array(40), AIM = { x: 0, y: 0 }, NEAR = [0, .55, 0, -.55, -.42, 0, .42, 0];
// 벽도 붙는 곳. 가까이 붙인 것끼리는 한 얼굴이라 같이 웃어요
function wallAt(x, y) { for (const s of stuck) if (s.to.t.wall && Math.hypot(s.x - x, s.y - s.h / 2 - y) < 210) return s.to.t; const p = W.placeAt(x); return { wall: true, place: p, x: p.x, y: 0, w: p.w, h: 800, ax: 0, ay: 0, z: 556, k: 1 }; }
// 그 자리에서 맨 앞에 있는 붙을 만한 것(끈끈이·방울·돋보기는 빼고)
function pickFor(x, y, me) { let b = null, z = -1e9; for (const t of W.things) { if (t === me || t.dead || t.hide || t.ghost || !t.hit || t.noStick || t instanceof Sticky || t instanceof Bubble) continue; const s = t.hit(x, y); if (s === false || s === undefined) continue; const v = t.z + (s === true ? 0 : s) - (t.bg ? 1e4 : 0); if (v >= z) { z = v; b = t; } } return b; }
// 욕조처럼 앞면을 따로 그리는 것은 그 앞면 위로
function zOn(t) { let z = t.z; if (t.isFriend || t.wall || isItem(t) || t instanceof Prop) return z; const L = t.place && t.place.layers; if (L) for (const l of L) if (l.z > z && l.z < t.z + 40) z = l.z; return z; }

class Sticky extends Toy {
  constructor(o) { super({ wt: .08, bounce: .12, raise: 36, slop: 6, snd: 'tap', ...o }); this.sized = true; this.w0 = this.w; this.ar = this.h / this.w; this.to = this.peel = null; this.gA = 0; this.fly = 0; this.gid = 'goo' + (Sticky.n = (Sticky.n || 0) + 1); this.goo = GOO.map(() => ({ x: this.x, y: this.y, vx: 0, vy: 0, on: null, u: 0, v: 0, w: 0, L: rnd(74, 128) })); }
  // 붙어 있을 때는 정확히 누른 것만 집어요(옆의 친구를 만지려다 떼지 않게)
  get drag() { return !this.to || !!this.ptr; } set drag(v) { }
  free() { super.free(); this.off(); this.ungoo(); }
  ungoo() { if (this.gf) { letSkin(this.gf, this.gid); this.gf = null; } }
  hit(x, y) { const o = this.to; if (!o) return super.hit(x, y); this.base(0, 0); const a = angOf(o.t) + o.r, c = Math.cos(a), n = Math.sin(a), dx = x - Q.x, dy = y - Q.y, m = Math.max(6, (60 - Math.min(this.w, this.h)) / 2); return Math.abs(dx * c + dy * n) < this.w / 2 + m && Math.abs(dy * c - dx * n) < this.h / 2 + m; }
  // 스티커 속 자리(가운데가 0,0) → 세상 자리 Q. base는 안 당겼을 때, map은 당겨서 늘어난 것까지
  base(lx, ly) {
    const k = this.k, X = lx * (2 - k), Y = ly * k, o = this.to; if (o) { const c = Math.cos(o.r), n = Math.sin(o.r), t = o.t; let u = o.u, v = o.v; if (t.curled) { const m = t.uv(u, v); u = m.u; v = m.v; } const d = X * n + Y * c; u += (X * c - Y * n) / wOf(t); spot(t, u, v + d / hOf(t), Q, true); if (t.folds) { spot(t, u, v, Q0, true); if (Math.abs(Q.y - Q0.y) < Math.abs(d) * .8) Q.y = Q0.y + d * .8; } return Q; }   // 접힌 천(folds)에서도 납작해지지 않게
    const c = Math.cos(this.rot), n = Math.sin(this.rot); Q.x = this.x + X * c - Y * n; Q.y = this.y - this.h / 2 + X * n + Y * c; return Q;
  }
  lifted(lx, ly) { const p = this.peel, s = ((lx * p.nx + ly * p.ny) / p.e + 1) / 2, a = clamp((s - p.f) / Math.max(.1, p.sg - p.f), 0, 1); return a * a * (3 - 2 * a) * .55 + a * .45; }
  map(lx, ly) {
    this.base(lx, ly); const p = this.peel; if (!p) return Q; const w = this.lifted(lx, ly); if (p.mode === 2) { Q.x -= p.dx * (1 - w) * p.tail; Q.y -= p.dy * (1 - w) * p.tail; return Q; }
    const l = Math.hypot(p.dx, p.dy); if (l < 1 || w <= 0) return Q; const mx = -p.dy / l, my = p.dx / l, q = ((Q.x - p.cx) * mx + (Q.y - p.cy) * my) * 4 * w * (1 - w) * Math.min(1, l / 130) * .5; Q.x += p.dx * w - mx * q; Q.y += p.dy * w - my * q; return Q;
  }
  // 그물로 그리기: 스티커 속 네모(x0,y0~x1,y1)를 말랑한 자리에 맞춰서
  patch(R, tx, u0, v0, u1, v1, x0, y0, x1, y1, n = 6, m = 4, c = 0xffffffff) { if (!tx.ready) return; for (let j = 0; j < m; j++) { const a = j / m, b = (j + 1) / m; for (let i = 0; i <= n; i++) { const X = lerp(x0, x1, i / n); this.map(X, lerp(y0, y1, a)); PT[i * 2] = Q.x; PT[i * 2 + 1] = Q.y; this.map(X, lerp(y0, y1, b)); PB[i * 2] = Q.x; PB[i * 2 + 1] = Q.y; } R.strip(tx, PT, PB, n + 1, c, c, u0, u1, lerp(v0, v1, a), lerp(v0, v1, b)); } }

  // ---- 붙기 ----
  // 살짝 빗나가도 스티커에 걸친 친구나 들고 다니는 물건이 있으면 뒤의 가구 말고 그쪽에(붙일 자리는 AIM)
  aim(x, y) {
    AIM.x = x; AIM.y = y; const t = pickFor(x, y, this); if (t && (t.isFriend || isItem(t))) return t; for (let i = 0; i < 8; i += 2) { const X = x + NEAR[i] * this.w, Y = y + NEAR[i + 1] * this.h, q = pickFor(X, Y, this); if (q && (q.isFriend || isItem(q))) { AIM.x = X; AIM.y = Y; return q; } }
    if (t) return t; for (let i = 0; i < 8; i += 2) { const X = x + NEAR[i] * this.w * .7, Y = y + NEAR[i + 1] * this.h * .7, q = pickFor(X, Y, this); if (q && this.sizeOn(q) > this.w * .7) { AIM.x = X; AIM.y = Y; return q; } }   // 벽에 놓았어도 가구에 걸치면 가구에(뒤로 반쯤 숨지 않게. 커튼처럼 좁은 것은 빼고)
    const p = W.placeAt(x); return !p.def.out && y < FLOOR - 16 && y > 30 ? wallAt(x, y) : null;
  }
  sizeOn(t) { return t.isFriend ? t.w * (this.fw || .46) : t.wall ? this.w0 * 1.25 : clamp(Math.min(wOf(t) * .74, hOf(t) * .8 / this.ar), t.gw ? Math.min(48, wOf(t) * .74) : 48, this.w0 * 1.45); }
  stickTo(t, x, y, o = {}) {
    const L = t.wall ? [] : stuck.filter(s => s.to.t === t); if (L.length > 3) L[0].fall(); unspot(t, x, y, P1); let u = P1.u, v = P1.v; if (t.isFriend || Math.abs(u - .5) < .8 && Math.abs(v - .5) < .8) { const a = t.isFriend ? .1 : Math.min(.1, 30 / wOf(t)), b = t.isFriend ? .07 : Math.min(.07, 24 / hOf(t)); u = clamp(u, a, 1 - a); v = clamp(v, b, 1 - b); }   // 큰 가구에서는 손을 놓은 자리에서 멀어지지 않게
    if (this.ins) this.outof(); const w = o.w || this.sizeOn(t), a = this.rot - angOf(t); this.to = { t, u, v, r: o.r === undefined ? clamp(a - TAU * Math.round(a / TAU), -.28, .28) : o.r, s: w / wideOf(t), rec: null }; stuck.push(this); this.vx = this.vy = this.vr = this.rot = this.fly = 0; this.held = false; this.peel = null; this.inW = this.rest = null; this.gA = 0; for (const g of this.goo) g.on = null; this.ungoo();
    if (t.isFriend) t.stick.push(this.to.rec = { id: this.toy, tx: null, u, v, w: +this.to.s.toFixed(3), rot: this.to.r, toy: this }); if (this.alive && !t.isFriend) (t.soul || new Soul(t)).f.push(this);
    if (o.quiet) { this.w = w; this.h = w * this.ar; } else { this.k = .5; this.kv = 5; S.play('stick', { x, v: .85 }); FX.ring(x, y, this.w * 1.8, [1, 1, 1], .3, .8); if (!t.wall && !t.isFriend && t.kv !== undefined) { t.kv -= 5; if (isItem(t) && t.on) { t.vy = -150; t.on = false; } t.sleep = 0; } this.landed(t, x, y); if (!this.used) { this.used = true; more(this); } } this.follow(1); return this;
  }
  landed(t, x, y) { }
  // 붙은 자리 따라가기
  follow(k) { const o = this.to, t = o.t, q = k < 1 ? k * .7 : 1; if (o.tu !== undefined) o.u += (o.tu - o.u) * q; if (o.tv !== undefined) o.v += (o.tv - o.v) * q; if (o.tr !== undefined) o.r += (o.tr - o.r) * q; if (o.rec) { o.rec.u = o.u; o.rec.v = o.v; o.rec.rot = o.r; o.rec.w = +o.s.toFixed(3); } this.w += (o.s * wideOf(t) - this.w) * k; this.h = this.w * this.ar; spot(t, o.u, o.v, Q); this.x = Q.x; this.y = Q.y + this.h / 2; this.z = o.z !== undefined ? o.z : zOn(t) + (this.toy === 'cheeks' ? .1 : .2) + stuck.indexOf(this) * .002; this.hide = !!t.hide || !!t.away; }
  off() { const o = this.to; if (!o) return; this.to = null; let i = stuck.indexOf(this); if (i >= 0) stuck.splice(i, 1); const t = o.t; if (o.rec) { i = t.stick.indexOf(o.rec); if (i >= 0) t.stick.splice(i, 1); } if (t.isFriend && !t.dead) letSkin(t, this.gid); if (t.soul) t.soul.drop(this); this.hide = false; }
  // 저절로 톡 떨어지기(너무 많이 붙였거나, 붙어 있던 것이 사라졌을 때)
  fall() { this.off(); this.peel = null; this.vx = rnd(-160, 160); this.vy = -rnd(240, 380); this.vr = rnd(-5, 5); this.lane = this.z = W.laneFor(this.x, 0, null); this.on = false; this.sleep = 0; S.play('tap', { x: this.x, v: .4, p: 1.4 }); }

  // ---- 손가락 ----
  down(p) { S.play('tap', { x: this.x, v: .5, p: 1.25 }); this.boing(-6); const o = this.to; if (o && o.t.isFriend) o.t.s.poke(p.x, p.y, 150); }
  dragStart(p) {
    const o = this.to; if (!o) { super.dragStart(p); this.fly = 0; return; } if (this.peel && this.peel.p) return; const t = o.t; this.peel = null; this.base(0, 0); const cx = Q.x, cy = Q.y, a = angOf(t) + o.r, c = Math.cos(a), n = Math.sin(a), dx = p.x - cx, dy = p.y - cy, W2 = this.w / 2, H2 = this.h / 2; let gx = clamp(dx * c + dy * n, -W2, W2), gy = clamp(dy * c - dx * n, -H2, H2), nx = gx, ny = gy;
    if (Math.hypot(gx / W2, gy / H2) < .4) { const l = Math.hypot(p.x - p.x0, p.y - p.y0) || 1, ux = (p.x - p.x0) / l, uy = (p.y - p.y0) / l; nx = ux * c + uy * n; ny = uy * c - ux * n; } if (Math.hypot(nx, ny) < .001) { nx = 0; ny = 1; } const l = Math.hypot(nx, ny); nx /= l; ny /= l; const e = Math.abs(nx) * W2 + Math.abs(ny) * H2;
    this.peel = { p, mode: 0, gx, gy, nx, ny, e, sg: clamp((gx * nx + gy * ny) / e * .5 + .5, .62, 1), f: .6, dx: 0, dy: 0, vx: 0, vy: 0, cx, cy, tail: 1, tv: 0, need: clamp(48 + this.w * .42, 70, 118) }; p.rub = true; if (t.isFriend) { t.act = null; t.calm = W.t + 8; t.tNext = 3; }
  }
  dragging(p, dt) {
    const q = this.peel; if (!q || q.mode === 2) { if (this.held) super.dragging(p, dt); return; } if (q.p !== p) return; W.rubbed(); const t = this.to.t; this.base(0, 0); q.cx = Q.x; q.cy = Q.y; this.base(q.gx, q.gy); const X = Q.x, Y = Q.y, k = 1 - Math.exp(-34 * dt); q.dx += (p.x - X - q.dx) * k; q.dy += (p.y - Y - q.dy) * k; const l = Math.hypot(q.dx, q.dy), e = clamp(l / q.need, 0, 1); q.f = lerp(.62, -.02, e);
    if (l > 6) S.keep('peel', 'stretchL', .3 + .55 * e, .7 + e * e * 1.1, p.x);
    if (t.isFriend) { pullSkin(t, this.gid, X, Y, q.dx, q.dy, .62); t.calm = W.t + 5; t.act = null; if (e > .3) { t.shut = Math.max(t.shut || 0, .08); t.gape(.1, 1 + e * .35); } if (e > .5 && chance(dt * 9)) t.s.wobble(rnd(-90, 90)); } else if (!t.wall && t.vr !== undefined) { if (isItem(t) && !t.fixed) { t.vx += q.dx * 5 * dt; t.sleep = 0; } else t.vr += clamp(q.dx / t.w, -.5, .5) * 14 * dt; if (t.kv !== undefined) t.kv += clamp(-q.dy / 90, -1, 1) * 24 * dt; }
    if (e >= 1) this.rip(p);
  }
  // 찌익 — 톡!
  rip(p) {
    const q = this.peel, t = this.to.t, x = p.x - q.dx, y = p.y - q.dy; for (let i = 0; i < 5; i++) { const g = this.goo[i]; this.base(GOO[i][0] * this.w, GOO[i][1] * this.h); unspot(t, Q.x, Q.y, P1); g.on = t; g.u = P1.u; g.v = P1.v; g.x = Q.x; g.y = Q.y; g.L = Math.hypot(q.dx, q.dy) + rnd(14, 90); }
    this.base(0, 0); const X = Q.x + q.dx, Y = Q.y + q.dy, r = angOf(t) + this.to.r; this.off(); this.rot = r; this.x = X; this.y = Y + this.h / 2; q.mode = 2; q.p = null; this.held = true; this.lift = 0; this.gx = X - p.x; this.gy = this.y - p.y; this.rest = null; this.gA = 1; p.rub = false; S.play('rip', { x, v: .7, p: 1.35 }); S.play('stick', { x, v: .4, p: 1.6, d: .05 }); FX.ring(x, y, 90, [1, 1, 1], .28, .7); W.emit('lift', this);
    if (t.isFriend) { t.s.poke(x, y, 620); t.s.wobble((q.dx > 0 ? -1 : 1) * 330); W.after(.12, () => t.tickle(), t); } else if (!t.wall && t.kv !== undefined) { t.kv += 7; if (t.vr !== undefined && !isItem(t)) t.vr -= Math.sign(q.dx) * clamp(26 / t.h, .02, .3) * 5; } this.ripped && this.ripped(t, x, y);
  }
  dragEnd(p, c) { const q = this.peel; if (q && q.p === p && q.mode === 0) { q.mode = 1; q.p = null; S.play('stick', { x: this.x, v: .4, p: 1.3 }); const t = this.to.t; if (t.isFriend) { letSkin(t, this.gid); t.s.wobble(120); if (Math.hypot(q.dx, q.dy) > 40) t.laugh(); } return; } if (this.held) super.dragEnd(p, c); }
  onDrop(p) {
    const x = this.x, y = this.y - this.h / 2, v = Math.hypot(this.vx, this.vy); if (v > 780) { this.fly = .5; S.play('whoosh', { x, v: .3, p: 1.5 }); return false; } const s = W.slotFor(this, x, y), b = W.binAt(x, y, this); if (s || b && b.toys) return false; const t = this.aim(x, Math.max(y, 12)); if (!t) return false; p.rub = true; this.stickTo(t, AIM.x, AIM.y); return true;
  }
  phys(h) { if (!this.to) super.phys(h); }

  // ---- 매 장면 ----
  tick(dt) {
    super.tick(dt); const o = this.to, q = this.peel; if (o) { const t = o.t; if (t.dead) { if (t.isFriend && !W.seen(this.x, 60)) W.remove(this); else this.fall(); return; } if (o.rec && t.stick.indexOf(o.rec) < 0) { o.rec = null; this.fall(); return; } this.follow(Math.min(1, dt * 18)); }
    if (q && q.mode === 1) { q.vx += -q.dx * 900 * dt; q.vy += -q.dy * 900 * dt; const d = Math.exp(-13 * dt); q.vx *= d; q.vy *= d; q.dx += q.vx * dt; q.dy += q.vy * dt; if (Math.hypot(q.dx, q.dy) < 1 && Math.hypot(q.vx, q.vy) < 30) this.peel = null; } else if (q && q.mode === 2) { q.tv += -q.tail * 640 * dt; q.tv *= Math.exp(-9 * dt); q.tail += q.tv * dt; if (Math.abs(q.tail) < .02 && Math.abs(q.tv) < .4) this.peel = null; }
    // 던지면 날아가다 처음 닿은 것에 철썩
    if (this.fly > 0 && !this.held && !o) { this.fly -= dt; const x = this.x, y = this.y - this.h / 2; if (y < 26) this.fly = Math.max(this.fly, .04); else if (this.fly < .44) { AIM.x = x; AIM.y = y; const t = this.fly <= .02 ? this.aim(x, y) : pickFor(x, y, this); if (t) this.stickTo(t, AIM.x, AIM.y); } } if (!this.to) this.gooTick(dt);
  }
  gooTick(dt) {
    const held = this.held; this.gA += ((held ? 1 : 0) - this.gA) * Math.min(1, dt * 11); if (this.gA < .03) { this.gA = 0; this.ungoo(); for (const g of this.goo) { g.on = null; g.x = this.x; g.y = this.y - this.h / 2; g.vx = g.vy = 0; } return; }
    const t = held ? pickFor(this.x, this.y - this.h / 2, this) : null, slow = Math.hypot(this.vx, this.vy) < 700; let far = 0, fr = null, gx = 0, gy = 0;
    for (let i = 0; i < 5; i++) { const g = this.goo[i]; this.base(GOO[i][0] * this.w, GOO[i][1] * this.h); const ax = Q.x, ay = Q.y; g.w -= dt; if (g.on && (g.on.dead || g.on.hide || !held)) g.on = null;
      if (g.on) { spot(g.on, g.u, g.v, Q); g.x = Q.x; g.y = Q.y; g.vx = g.vy = 0; const dx = ax - g.x, dy = ay - g.y, d = Math.hypot(dx, dy); if (d > g.L) this.snap(g, dx / d, dy / d); else { far = Math.max(far, d / g.L); if (g.on.isFriend) { fr = g.on; gx += dx; gy += dy; P2.x = g.x; P2.y = g.y; } } }
      else if (t && slow && g.w <= 0) { unspot(t, ax, ay, P1); g.on = t; g.u = P1.u; g.v = P1.v; g.L = rnd(56, 118); }
      else { const lag = 1 - Math.exp(-dt * 16); g.vx += (ax - g.x) * 300 * dt; g.vy += ((ay + 34 + i * 7 - g.y) * 300 + 500) * dt; const d = Math.exp(-11 * dt); g.vx *= d; g.vy *= d; g.x += g.vx * dt; g.y += g.vy * dt; const ex = g.x - ax, ey = g.y - ay, l = Math.hypot(ex, ey); if (l > 80) { g.x += (ax + ex / l * 80 - g.x) * lag; g.y += (ay + ey / l * 80 - g.y) * lag; } } }
    if (far > .2) S.keep('goo', 'stretchL', far * .4, .85 + far * .8, this.x); if (!fr || this.gf !== fr) this.ungoo(); if (fr) { pullSkin(fr, this.gid, P2.x, P2.y, gx, gy, .3); this.gf = fr; }
  }
  // 풀 한 가닥이 톡
  snap(g, ux, uy) { const t = g.on; g.on = null; g.w = .13; g.vx = ux * 900; g.vy = uy * 900; S.play('tap', { x: g.x, v: .3, p: rnd(1.5, 2.1), gap: .07 }); FX.add({ k: K.ring, x: g.x, y: g.y, s0: 8, s1: 34, life: .2, a: .6 }); if (t.isFriend) { t.s.poke(g.x, g.y, 190); t.scrubbed(56); } else if (!t.wall && t.kv !== undefined) { t.kv += rnd(1, 2.4); if (isItem(t)) { if (!t.held && t.shove) t.shove(Math.sign(ux), ux * 60); } else if (t.vr !== undefined) t.vr += ux * .12; } }

  // ---- 그리기 ----
  // 풀 한 가닥: 가운데가 가늘어지는 말랑한 줄. 양 끝은 동그랗게
  strand(R, x0, y0, x1, y1, w0, wm, w1, a) {
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy); if (l < 3) return; const nx = -dy / l, ny = dx / l, sag = Math.min(16, l * .09), n = 9; for (let q = 0; q < 2; q++) { const e = q ? 0 : 1.7; for (let i = 0; i < n; i++) { const u = i / (n - 1), s = Math.sin(Math.PI * u), w = (wm + (lerp(w0, w1, u) - wm) * Math.pow(1 - s, 2.2)) / 2 + e, X = x0 + dx * u, Y = y0 + dy * u + s * sag; PT[i * 2] = X + nx * w; PT[i * 2 + 1] = Y + ny * w; PB[i * 2] = X - nx * w; PB[i * 2 + 1] = Y - ny * w; } const c = q ? col(.95, .99, 1, a * .92) : col(.50, .72, .90, a * .75); R.strip(R.white, PT, PB, n, c, q ? col(.74, .90, 1, a * .92) : c); }
    FX.icon(K.dot, x0, y0, w0 * 1.05, INK.goo, a * .9); FX.icon(K.dot, x1, y1, w1 * 1.05, INK.goo, a * .9);
  }
  drawGoo(R) { const a = this.gA; for (let i = 0; i < 5; i++) { const g = this.goo[i]; this.base(GOO[i][0] * this.w, GOO[i][1] * this.h); const x = Q.x, y = Q.y, l = Math.hypot(g.x - x, g.y - y), t = clamp(l / 120, 0, 1); this.strand(R, x, y, g.x, g.y, 20, lerp(15, 3.5, Math.sqrt(t)), g.on ? 15 : 13, a); FX.icon(K.ball, g.x, g.y, g.on ? 22 : 23, INK.drip, a); } }
  // 떼는 동안 살과 스티커 사이에 늘어난 풀
  drawPull(R) { const p = this.peel; if (p.mode) return; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const lx = i * this.w * .34, ly = j * this.h * .3, w = this.lifted(lx, ly); if (w < .06) continue; this.base(lx, ly); const x = Q.x, y = Q.y; this.map(lx, ly); const l = Math.hypot(Q.x - x, Q.y - y); if (l < 8) continue; this.strand(R, x, y, Q.x, Q.y, 13, lerp(10, 2, Math.min(1, l / 130)), 13, .9); } }
  draw(R) {
    const o = this.to; if (o) { this.base(0, 0); R.spr(W.shTex, Q.x + 1, Q.y + this.h * .06 + 2, this.w * 1.10, this.h * 1.12, { rot: angOf(o.t) + o.r, c: col(.13, .05, .08, this.alive ? .20 : .30) }); if (this.peel) this.drawPull(R); }
    else { const u = this.on ? null : W.under(this.x, this.y, this.held ? this.lane = W.laneFor(this.x, this.y, this) : this.lane, this), gy = u ? u.y : this.y; if (!this.inW) W.shadow(this.x, gy - 2, this.w * .85, .22 * Math.max(.15, 1 - (gy - this.y) / 550), 0, u ? u.top : undefined); if (this.gA > 0) this.drawGoo(R); } this.face(R);
  }
  face(R) { const w = this.w / 2, h = this.h / 2; this.patch(R, this.tx, 0, 0, 1, 1, -w, -h, w, h); }
}

// ---- 눈 그림 ---- 흰자를 따로 그리고 눈동자는 원래 그림에서 오려서, 눈동자가 데굴데굴 굴러요
let eyeW = null, eyeP = null; const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); return W.R.fromSource(c, { mip: true }); };
function eyes() {
  if (eyeW) return eyeP; eyeW = cv(180, 200, g => { g.translate(90, 100); g.beginPath(); g.ellipse(0, 0, 84, 94, 0, 0, 7); const q = g.createRadialGradient(-26, -34, 6, 0, 4, 104); q.addColorStop(0, '#ffffff'); q.addColorStop(.52, '#fff9f4'); q.addColorStop(.80, '#f8e6d9'); q.addColorStop(1, '#dcb59c'); g.fillStyle = q; g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(150,95,70,.30)'; g.stroke(); });
  loadBitmap('world/art/fc_eyes.webp').then(b => { eyeP = cv(136, 148, g => { g.save(); g.beginPath(); g.ellipse(68, 74, 63.4, 69.4, 0, 0, 7); g.clip(); g.drawImage(b, 68 - 99, 74 - 97); g.restore(); }); b.close(); }).catch(() => { }); return null;
}
// 얼굴 조각: 눈(eyes) 웃는 눈(happy) 졸린 눈(sleepy) 벌린 입(mouth) 미소(smile) 볼(cheeks)
class Face extends Sticky {
  constructor(o) { super({ alive: true, ...o }); this.tx2 = W.tex('fc_happy'); this.txM = W.tex('fc_mouth'); this.e = [{ x: 0, y: 0, vx: 0, vy: 0 }, { x: 0, y: 0, vx: 0, vy: 0 }]; this.tB = rnd(1, 3); this.op = 1; this.mo = .7; this.ha = 0; this.wk = 0; this.diz = 0; this.see = { x: this.x, y: this.y - 200 }; this.sT = 0; this.zT = 2; this.nz = 0; this.ph = rnd(9); eyes(); if (o.toy === 'mouth' || o.toy === 'smile') this.eater = true; }
  get look1() { const s = this.to && this.to.t.soul; if (s) return s.look; return this.see; }
  get happy1() { const t = this.to && this.to.t; return this.ha > 0 || t && (t.soul && t.soul.ha > 0 || t.isFriend && t.lT > W.t); }
  // 살짝 어긋나게 붙여도 얼굴이 되게: 친구 눈·입 자리로, 물건에서는 가운데나 먼저 붙인 눈·입과 나란히
  neat(t) {
    const o = this.to, n = this.toy; if (t.wall) { for (const q of stuck) if (q !== this && q.to.t === t && q.alive && Math.abs(q.to.u - o.u) * t.w < 46) { o.tu = q.to.u; break; } return; } if (!t.isFriend) { for (const q of stuck) if (q !== this && q.to.t === t && q.alive && Math.abs(q.to.u - o.u) < Math.min(.26, 70 / wOf(t))) { o.tu = q.to.u; if (Math.abs(o.r) < .3) o.tr = q.to.r; return; } if (Math.abs(o.u - .5) < Math.min(.24, 28 / wOf(t))) o.tu = .5; if (Math.abs(o.r) < .16) o.tr = 0; return; }
    const E = t.m.eyes, m = t.m.mouth || t.m.an.m, eye = n === 'eyes' || n === 'sleepy' || n === 'happy'; if (t.curled) return;
    if (eye && E && E.length > 1) { const u = (E[0][0] + E[1][0]) / 2, v = (E[0][1] + E[1][1]) / 2; if (Math.abs(o.u - u) < .26 && Math.abs(o.v - v) < .16) { o.tu = u; o.tv = v; o.s = Math.abs(E[1][0] - E[0][0]) / .52 * 1.04; o.tr = 0; } }
    else if ((n === 'mouth' || n === 'smile') && Math.abs(o.u - m[0]) < .24 && Math.abs(o.v - m[1]) < .17) { o.tu = m[0]; o.tv = m[1] + .02; o.tr = 0; } else if (n === 'cheeks' && E && E.length > 1 && Math.abs(o.v - m[1]) < .16 && Math.abs(o.u - m[0]) < .26) { o.tu = (E[0][0] + E[1][0]) / 2; o.tv = lerp(E[0][1], m[1], .82); o.s = Math.abs(E[1][0] - E[0][0]) * 2.62; o.fit = .74; o.tr = 0; }
  }
  landed(t, x, y) {
    this.neat(t); this.wk = .55; const hi = t.isFriend; if (hi) { t.s.poke(x, y, 460); t.shut = .35; t.lookAt = { x, y }; W.after(.3, () => { t.lookAt = null; t.laugh(true); }, t); return; } if (t.soul) t.soul.wakeUp(x, y);
  }
  tap(p) { const o = this.to; this.ha = 1; this.kv += 9; if (!o) { super.tap(p); S.play('giggle', { x: this.x, v: .4, p: 1.5 }); return; } const t = o.t; if (t.isFriend) { t.tap(p); S.play('giggle', { x: this.x, v: .3, p: 1.5 }); return; } if (t.soul) t.soul.laugh(p.x, p.y); if (t.tap && !t.wall) { p.zone = undefined; t.tap(p); if (!t.snd && !isItem(t)) S.play(matOf(t), { x: p.x, v: .4 }); } }
  tick(dt) {
    super.tick(dt); if (this.dead) return; const cx = this.x, cy = this.y - this.h / 2; if (this.ha > 0) this.ha -= dt; if (this.wk > 0) { this.wk -= dt; if (this.wk <= 0) { if (!(this.to && this.to.t.soul && this.to.t.soul.body)) S.play('star', { x: cx, v: .4, p: 1.3 }); this.kv += 4; this.tB = .32; FX.sparkle(cx, cy, 4, this.w * .4); } }
    // 보는 곳: 만지는 손가락 → 가까운 친구 → 여기저기
    if (!(this.to && this.to.t.soul)) { const p = finger(); if (p && p.thing !== this) { this.see.x = p.x; this.see.y = p.y; this.sT = 1; } else if ((this.sT -= dt) < 0) { this.sT = rnd(.6, 2); const f = chance(.5) && W.near(cx, cy, 700); if (f) { this.see.x = f.s.cx; this.see.y = f.s.cy - f.h * .2; } else { this.see.x = cx + rnd(-400, 400); this.see.y = cy + rnd(-260, 200); } } }
    // 눈동자: 흔들면 데굴데굴, 많이 흔들면 뱅글뱅글
    const ix = 1 / Math.max(dt, .008), vx = this.ocx === undefined ? 0 : (cx - this.ocx) * ix, vy = this.ocx === undefined ? 0 : (cy - this.ocy) * ix, ax = clamp(vx - (this.ovx || 0), -900, 900), ay = clamp(vy - (this.ovy || 0), -900, 900); this.ocx = cx; this.ocy = cy; this.ovx = vx; this.ovy = vy; this.diz = clamp(this.diz + (Math.hypot(ax, ay) > 260 ? dt * 3.4 : -dt * .55), 0, 1.5);
    const L = this.look1, dx = L.x - cx, dy = L.y - cy, d = 1 / Math.max(110, Math.hypot(dx, dy)), a = -(this.to ? angOf(this.to.t) + this.to.r : this.rot), c = Math.cos(a), n = Math.sin(a), tx = (dx * c - dy * n) * d, ty = (dx * n + dy * c) * d, z = this.diz > .6;
    for (let i = 0; i < 2; i++) { const e = this.e[i], w = W.t * (i ? -13 : 13) + i * 2; e.vx += ((z ? Math.cos(w) : tx) - e.x) * (150 + i * 50) * dt - ax * .010; e.vy += ((z ? Math.sin(w) : ty) - e.y) * (150 + i * 50) * dt - ay * .010; const q = Math.exp(-13 * dt); e.vx *= q; e.vy *= q; e.x += e.vx * dt; e.y += e.vy * dt; const l = Math.hypot(e.x, e.y); if (l > 1) { e.x /= l; e.y /= l; e.vx *= -.4; e.vy *= -.4; } }
    // 깜빡임(저마다 따로)과 입. 붙은 친구나 물건이 잠들면 같이 자고, 웃는 눈 밑에서는 진짜 눈을 감아요
    const T0 = this.to && this.to.t; this.nz += ((T0 ? T0.soul ? T0.soul.nz : T0.mode === 'sleep' ? 1 : 0 : 0) - this.nz) * Math.min(1, dt * 5); if (this.toy === 'happy' && T0 && T0.isFriend && this.to.tv !== undefined && !this.peel) T0.shut = Math.max(T0.shut || 0, .12);
    this.tB -= dt; if (this.tB < -.13) this.tB = chance(.22) ? .1 : rnd(1.4, 4.6); const shut = this.wk > 0 || this.nz > .93 || this.tB < 0 && this.ha <= 0; this.op += ((shut ? 0 : 1 - .6 * this.nz) - this.op) * Math.min(1, dt * 34);
    const s = this.eat, sing = band.on && Math.max(0, Math.sin(band.ph * Math.PI)); const m = s ? s.m : this.slot1 && this.slot1.hot > .1 ? 1.35 : this.happy1 ? .95 + .32 * Math.sin(W.t * 24) : sing ? .45 + sing * .7 : this.peel ? 1.2 : this.nz > .9 ? .36 + .14 * Math.sin(W.t * 1.7) : .62 + .06 * Math.sin(W.t * 2.4 + this.ph); this.mo += (m - this.mo) * Math.min(1, dt * 22);
    if ((this.toy === 'sleepy' || this.nz > .93 && !this.eater && this.toy !== 'cheeks' && T0 && !T0.isFriend) && !this.happy1 && this.to && !this.ptr && (this.zT -= dt) < 0) { this.zT = rnd(1.6, 2.6); FX.add({ k: K.zzz, x: cx + this.w * .4, y: cy - this.h * .4, vx: 16, vy: -44, s0: 10, s1: 34, life: 1.7, c: [.72, .82, 1], a: .95, wob: 12, fin: .2, fout: .4 }); }
    if (this.eater) this.mouthTick(dt);
  }
  // 웃는 눈썹 모양(⌒ 또는 ⌣). i: 0 왼쪽 1 오른쪽
  arc(R, i, cx, cy, rx, up, k = 1) { const u = i * .5, h = rx * 1.04 * k; this.patch(R, this.tx2, u, up ? 0 : 1, u + .5, up ? 1 : 0, cx - rx, cy - h / 2, cx + rx, cy + h / 2, 4, 1); }
  face(R) {
    const w = this.w, h = this.h, n = this.toy, ha = this.happy1;
    if (n === 'eyes' || n === 'sleepy') {
      const T = eyes(); if (!T || !eyeW.ready) { super.face(R); return; } const slp = n === 'sleepy';
      for (let i = 0; i < 2; i++) { const cx = (i ? .263 : -.2575) * w, rx = .233 * w, ry = .485 * w * (194 / 360), o = this.op, e = this.e[i]; if (ha) { this.arc(R, i, cx, Math.sin(W.t * 26) * h * .05, rx * 1.02, true, 1.05); continue; } if (o < .24) { this.arc(R, i, cx, ry * .25, rx * .96, false, .8); continue; }
        this.patch(R, eyeW, 0, 0, 1, 1, cx - rx * 1.07, -ry * 1.06 * o, cx + rx * 1.07, ry * 1.06 * o, 3, 3); const pr = rx * .66, ph = Math.min(pr * 1.09, ry * o * .92), X = cx + e.x * (rx - pr) * .92, Y = e.y * Math.max(0, ry * o - ph) * .92 + (slp ? ry * .1 : 0); this.patch(R, T, 0, 0, 1, 1, X - pr * 1.07, Y - ph * 1.07, X + pr * 1.07, Y + ph * 1.07, 2, 2);
        if (slp && this.tx.ready) { const lid = lerp(ry * 1.9, ry * (1.02 + .16 * Math.sin(W.t * .9 + this.ph)), o), u = i ? 190 / 360 : 0; this.patch(R, this.tx, u, 0, u + 172 / 360, 90 / 169, cx - rx * 1.13, -ry * 1.05, cx + rx * 1.13, -ry * 1.05 + lid, 3, 2); } }
    } else if (n === 'happy') { const b = Math.sin(W.t * (ha ? 26 : 3) + this.ph) * h * .06, k = ha ? .8 : 1; for (let i = 0; i < 2; i++) this.arc(R, i, (i ? .25 : -.25) * w, b, w * .245, true, k * (this.op < .5 ? .8 : 1)); }
    else if (n === 'mouth' || n === 'smile') { const op = n === 'mouth' || this.mo > .84 || this.eat, T = this.txM, W2 = (n === 'mouth' ? w : w * .92) * lerp(1.06, .94, this.mo) / 2, H2 = w * (n === 'mouth' ? .72 : .62), y0 = n === 'mouth' ? -h / 2 : -h * .5; if (op && T.ready) this.patch(R, T, 0, 0, 1, 1, -W2, y0, W2, y0 + H2 * this.mo, 6, 5); else { const k = 1 + (this.mo - .62) * .8; this.patch(R, this.tx, 0, 0, 1, 1, -w / 2, -h / 2, w / 2, -h / 2 + h * k, 6, 2); } }
    else { const k = (ha ? 1.22 + .08 * Math.sin(W.t * 20) : 1 + .05 * Math.sin(W.t * 2.6 + this.ph)) * (this.to && this.to.fit || 1), rx = w * .2278 * k, ry = h * .5 * k; for (let i = 0; i < 2; i++) { const cx = (i ? .274 : -.272) * w, u = i ? 196 / 360 : 0; this.patch(R, this.tx, u, 0, u + 164 / 360, 1, cx - rx, -ry, cx + rx, ry, 3, 3); } }
  }

  // ---- 냠냠 ---- 입에 물건을 대면 크게 벌렸다가 우물우물, 퉤! 하고 돌려줘요
  mouthTick(dt) {
    const o = this.to, ok = o && !o.t.isFriend && !this.peel; if (ok && !this.slot1) this.slot1 = W.slot({ key: 'yum', x: 0, y: 0, w: 10, h: 10, pad: 34, pri: 1, z: 5001, accept: t => !t.isFriend && t !== (this.to && this.to.t) && !(t instanceof Sticky) && !t.hook && !t.kids && t.w < 190 && t.h < 210 && !t.big && !this.eat, put: t => this.bite(t), out: t => { t.hide = false; } }); else if (!ok && this.slot1) { this.spit(); W.unslot(this.slot1); this.slot1 = null; }
    const s = this.slot1, q = this.eat; if (s) { s.w = this.w; s.h = Math.max(50, this.h); s.x = this.x - s.w / 2; s.y = this.y - s.h; s.off = this.hide; } if (!q) return; q.t += dt; const t = q.it; if (t.dead || t.slot !== s) { this.eat = null; return; }
    if (q.t < .14) { const k = 1 - Math.exp(-26 * dt); t.x += (this.x - t.x) * k; t.y += (this.y - this.h * .2 + t.h / 2 - t.y) * k; q.m = 1.5; return; }
    if (!t.hide) { t.hide = true; if (t.d && t.d.sip) S.play('slurp', { x: this.x, v: .5 }); else if (t.d) crunch(t.d, this.x, q.pi = rnd(.9, 1.2), .85); else S.play('chomp', { x: this.x, v: .6 }); FX.crumbs(this.x, this.y - this.h * .3, 8, q.c); } t.x = this.x; t.y = this.y; const n = (q.t - .14) / .17 | 0; if (n === q.n) return; q.n = n;
    if (n < 5) { q.m = n % 2 ? .22 : .9; if (n % 2 === 0 && n) { if (t.d && t.d.sip) S.play('glug', { x: this.x, v: .3, p: rnd(1, 1.3), gap: .1 }); else if (t.d) crunch(t.d, this.x, (q.pi || 1) * rnd(.95, 1.1), .6, false); else S.play('munch', { x: this.x, v: .4, p: rnd(1, 1.3), gap: .1 }); FX.crumbs(this.x, this.y - this.h * .3, 4, q.c); this.bump(2.4); } } else if (n === 5) { q.m = .1; S.play('gulp', { x: this.x, v: .45 }); this.bump(-6); }
    else if (n === 8) { this.bump(9); q.m = 1.5; if (t.kind === 'food') { this.eat = null; W.emit('yum', this, t); const y = pick(['burp', 'giggle', 'kiss', 'giggle', 'yay']); S.play(y, { x: this.x, v: y === 'burp' ? .4 : .32, p: rnd(1, 1.25) }); FX.hearts(this.x, this.y - this.h, 4); t.leave(); W.remove(t); this.ha = .8; } else if (o && (o.t.of || o.t).gulp && (o.t.of || o.t).gulp(t)) { this.eat = null; this.ha = .8; } else this.spit(); }
  }
  bump(v) { this.kv += v; const o = this.to; if (o && !o.t.wall && o.t.kv !== undefined) o.t.kv += v * .7; }
  bite(t) { this.eat = { it: t, t: 0, n: -1, m: 1.5, c: t.d && t.d.c && t.d.c[0] || [1, .82, .45] }; t.slot = this.slot1; if (chance(.5)) S.play('ah', { x: this.x, v: .24, p: rnd(1.1, 1.5) }); else S.play('hum', { x: this.x, v: .3, p: rnd(1.1, 1.5) }); if (this.to && this.to.t.soul) this.to.t.soul.na = 3; }
  spit() { const q = this.eat; if (!q) return; this.eat = null; const t = q.it; if (t.dead || t.slot !== this.slot1) return; t.leave(); t.hide = false; const x = this.x, d = x < W.cam.x + W.vw / 2 ? 1 : -1; t.x = x; t.y = this.y; t.vx = d * rnd(180, 380); t.vy = -rnd(620, 820); t.vr = d * rnd(4, 9); t.lane = t.z = W.laneFor(x, 0, null); t.on = false; t.rest = null; t.sleep = 0; S.play('spit', { x, v: .8, p: .9 }); S.play('burp', { x, p: 1.25, d: .12 }); FX.burst(K.drop, x, this.y - this.h * .4, 9, { sp: 420, an: d > 0 ? -.9 : -2.2, wd: 1, s: 13, s1: 5, g: 900, life: .5, c: [.85, .96, 1] }); this.ha = .9; }
  off() { super.off(); if (this.slot1) { this.spit(); W.unslot(this.slot1); this.slot1 = null; } }
}
function finger() { let p = null; for (const q of W.ptr.values()) if (q.mode !== 'ui' && q.mode !== 'own') p = q; return p; }
const MAT = [[/sponge|pillow|towel|teddy|blanket|bed|rug|curtain/, 'cloth'], [/sink|toilet|cup|jar|plate|bowl/, 'cup'], [/glass|bottle|window|mirror|lamp/, 'clink'], [/pot|pan|faucet|shower|fridge|stove/, 'pan'], [/duck|ball|whale|frog/, 'squeak'], [/tree|bush|leaf|flower|plant/, 'rustle']];
const matOf = t => { const u = t.tx && t.tx.url || ''; for (const [r, s] of MAT) if (r.test(u)) return s; return 'wood'; };

// ---- 살아난 물건의 마음 ---- 두리번거리고, 숨 쉬고, 톡하면 까르르. 들고 다니는 물건은 폴짝폴짝 돌아다녀요
class Soul {
  constructor(t) { this.t = t; t.soul = this; this.f = []; this.look = { x: t.x + (t.wall ? 400 : 0), y: t.y - 200 }; this.nl = .8; this.na = 1.5; this.hops = 0; this.to = 0; this.ha = 0; this.n = 0; this.nT = -9; this.ph = rnd(9); this.wT = 0; this.nz = 0; this.at = W.t + 3; souls.push(this); }
  get body() { const t = this.t; return !t.wall && (isItem(t) || t instanceof Prop || !!t.alive1); }
  drop(f) { const i = this.f.indexOf(f); if (i >= 0) this.f.splice(i, 1); if (!this.f.some(q => q.alive)) this.end(); }
  // 다시 보통 물건으로: 한 번 후우 하고 잠잠해져요
  end() { const i = souls.indexOf(this), t = this.t; if (i >= 0) souls.splice(i, 1); if (t.soul === this) t.soul = null; if (!t.dead && this.body) { t.kv -= 4; FX.add({ k: K.puff, x: t.x, y: t.y - t.h * .8, vy: -40, s0: 16, s1: 46, life: .7, a: .5, fout: .8 }); } }
  // 눈을 번쩍 뜨며 깨어나기. 가까운 친구가 놀라서 구경해요
  wakeUp(x, y) { const t = this.t; this.na = 1.7; if (this.body) { this.wT = .5; W.after(.55, () => { if (t.soul !== this) return; t.kv += 6; FX.stars(x, y - 10, 5, { sp: 260, s: 20 }); S.play('sparkle', { x, v: .5 }); V.say('눈을 떴다!', { pri: 0, again: 300 }); if (this.free && t.on) { t.vy = -420; t.on = false; t.sleep = 0; } }, t); } const f = W.near(x, y, 620); if (f && !f.busy && f.mode !== 'sleep') W.after(.7, () => { if (f.mode !== 'free') return; f.lookAt = this.look1 || t; f.gape(.5, 1.4); if (!f.say(['나도 구경할래!', '깜짝이야, 히히!'], { again: 40 })) f.cry(.6); f.hop(0, 1); W.after(1.5, () => { f.lookAt = null; }, f); }, f); }
  get free() { const t = this.t; return isItem(t) && !t.fixed && !t.held && !t.slot && !t.hide && !t.base && !t.by && !(t.kids && t.kids.length); }
  laugh(x, y) {
    const t = this.t, n = this.n = W.t - this.nT < 4 ? this.n + 1 : 1, s = t.wall ? 260 : Math.max(t.w, t.h); this.at = W.t; if (W.t - this.nT < .12) return; this.nT = W.t; this.ha = n % 3 ? .95 : 1.5; this.na = Math.max(this.na, 1.2); this.hops = 0; S.play('giggle', { x, v: .45, p: clamp(1.55 - s / 640, .85, 1.5) * (n % 3 ? 1 : 1.08) }); FX.hearts(x, y - 16, n % 3 ? 1 : 5); if (!this.body) return;
    if (n % 3) this.shrug(4); else if (this.free) { t.vy = -640; t.vx = rnd(-60, 60); t.on = false; t.sleep = 0; t.vr = (chance(.5) ? 1 : -1) * 13; S.play('whee', { x, v: .3, p: 1.2 }); } else { this.shrug(7); FX.stars(x, y, 6); }
  }
  // 으쓱으쓱: 큰 가구일수록 살짝만
  shrug(k = 4) { const t = this.t, a = clamp(7 / t.h, .01, .07) * 12.6; let n = 0; const f = () => { if (t.soul !== this || n++ >= k) return; if (isItem(t)) t.rot += (n % 2 ? 1 : -1) * .12; else if (t.vr !== undefined) t.vr = (n % 2 ? 1 : -1) * a; t.kv += n % 2 ? 2.6 : -2; W.after(.15, f, t); }; f(); }
  tick(dt) {
    const t = this.t; if (t.dead) return; const p = finger(); if (this.ha > 0) this.ha -= dt; const L = this.look;
    // 어두워지면 스르르 눈이 감기고 새근새근. 환해지거나 톡하면 번쩍
    const nap = darkAt(this.f[0].x) > .8 && !t.held && !t.ptr && !band.on && W.t - this.at > 4.5; if (!nap && this.nz > .9 && this.body) t.kv += 5; this.nz = clamp(this.nz + dt * (nap ? .4 : -6), 0, 1); if (this.nz > .5) { if (this.body) t.kv += Math.sin(W.t * 1.7 + this.ph) * 10 * dt; return; }
    if (p) { L.x = p.x; L.y = p.thing === t || p.thing && p.thing.to && p.thing.to.t === t ? p.y - 260 : p.y; this.nl = 1.2; } else if (W.gaze && W.t - W.gaze.t < 1) { L.x = W.gaze.x; L.y = W.gaze.y; } else if ((this.nl -= dt) < 0) { this.nl = rnd(.5, 1.9); const r = Math.random(), o = r < .3 && souls.length > 1 ? pick(souls).t : null, f = r < .65 ? W.near(this.f[0].x, this.f[0].y, 800) : null; if (o && o !== t && !o.wall && Math.abs(o.x - t.x) < 900) { L.x = o.x; L.y = o.y - o.h * .6; } else if (f) { L.x = f.s.cx; L.y = f.s.cy - f.h * .2; } else { L.x = this.f[0].x + rnd(-500, 500); L.y = this.f[0].y + rnd(-300, 160); } }
    if (!this.body) return; t.kv += Math.sin(W.t * 3.4 + this.ph) * 8 * dt; if (t.roll && t.on) t.vx *= Math.exp(-3.4 * dt); if (this.wT > 0) { this.wT -= dt; t.rot += Math.sin(W.t * 60) * .012; } if (band.on) return;
    if (isItem(t) && (t.held || t.ptr)) { this.hops = 0; this.na = .9; if (chance(dt * 3)) t.kv += rnd(-5, 6); return; } if ((this.na -= dt) > 0) return; const c = W.cam.x, see = t.x > c && t.x < c + W.vw;
    if (this.free && t.on) {
      const d = this.to - t.x; if (this.hops > 0 && Math.abs(d) > 30) { this.hops--; t.vy = -rnd(250, 335); t.vx = Math.sign(d) * Math.min(Math.abs(d) * 3.6, rnd(110, 190)); t.on = false; t.sleep = 0; t.kv += 4; S.play('hop', { x: t.x, v: .12, p: rnd(1.3, 1.7) }); this.na = .13; return; } const r = Math.random(), f = W.lead;
      // 유주가 만진 곳이나 친구를 졸졸 따라다녀요
      if (r < .62) { const X = f && !f.hide && W.seen(f.x, 0) && chance(.6) ? f.x + (t.x < f.x ? -1 : 1) * (f.w * .5 + t.w * .5) : t.x + rnd(-300, 300), P = W.placeAt(t.x); this.to = clamp(X, Math.max(P.x + 70, see ? c + 90 : 0), Math.min(P.x + P.w - 70, see ? c + W.vw - 90 : 1e9)); this.hops = 6; this.na = .05; } else if (r < .8) { t.vy = -rnd(380, 520); t.on = false; t.sleep = 0; t.kv += 6; this.na = rnd(1, 2.4); } else { this.shrug(); this.na = rnd(1.2, 3); }
    } else if (t.inW && !t.held) { t.vx += rnd(-90, 90); t.vy -= 90; this.na = rnd(.8, 2); } else { this.shrug(chance(.4) ? 6 : 4); this.na = rnd(2, 4.6); }
  }
}

// ---- 반창고 ---- 붙이면 쪽! 떼면 살이 따라 늘어나다 톡
class Bandaid extends Sticky {
  constructor(o) { super({ fw: .42, ...o }); }
  landed(t, x, y) { if (t.isFriend) { t.s.poke(x, y, 420); t.shut = .5; t.lookAt = { x, y }; W.after(.22, () => { S.play('kiss', { x, v: .9 }); FX.hearts(x, y - 14, 6); t.s.poke(x, y, 260); t.skin.tint[0] = 1; t.skin.tint[1] = .6; t.skin.tint[2] = .65; t.skin.tint[3] = .35; }, t); W.after(.75, () => { t.lookAt = null; t.love(true); }, t); V.say(['짠! 반창고를 붙였어요! 하나도 안 아파요!', '반창고 척!'], { pri: 0, again: 240 }); } else { W.after(.2, () => { S.play('kiss', { x, v: .6, p: 1.1 }); FX.hearts(x, y - 10, 3); if (t.soul) t.soul.laugh(x, y); }, this); } }
  tap(p) { const o = this.to; this.kv += 8; if (!o) { super.tap(p); return; } S.play('kiss', { x: p.x, v: .5, p: 1.15 }); FX.hearts(p.x, p.y - 10, 2); const t = o.t; if (t.tap && !t.wall) { p.zone = undefined; t.tap(p); } }
  ripped(t, x, y) { FX.sparkle(x, y, 7, 40); if (t.isFriend && chance(.5)) W.after(.5, () => { FX.hearts(x, y, 3); }, t); }
}
// 하나 쓰면 처음 나왔던 자리(장난감 상자)에서 하나가 또 퐁. 상자가 직접 하고 싶으면 W.on('toymore', 이름, 장난감)
function more(q) { const n = q.toy; if (toys.filter(t => t.toy === n).length >= 7 || toys.some(t => t !== q && t.toy === n && !t.to)) return; if (W.hooks.toymore) { W.emit('toymore', n, q); return; } const h = q.home; W.after(1.6, () => { if (toys.some(t => t.toy === n && !t.to)) return; const t = makeToy(n, h.x, h.y - 10, { lane: h.lane, vx: rnd(-150, 150), vy: -rnd(420, 560) }); t.k = .2; S.play('hop', { x: h.x, v: .6, p: 1.2 }); FX.poof(h.x, h.y - 30, .5); }); }

// ================= 소리와 노래 =================
// 어디를 쳐도 어울리는 다섯 음(도레미솔라)
const PENTA = [261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3, 784, 880, 1046.5], nt = i => PENTA[clamp(Math.round(i), 0, 10)]; let nzB = null;
// 찰찰·칙칙: 걸러 낸 잡음 한 번
function hiss(v, f, len, q = 1.2, d = 0, bus = 'sfx') {
  if (!S.ok) return; const c = S.ctx, t = c.currentTime + d; if (!nzB) { nzB = c.createBuffer(1, c.sampleRate * 1 | 0, c.sampleRate); const y = nzB.getChannelData(0); for (let i = 0; i < y.length; i++) y[i] = Math.random() * 2 - 1; }
  const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = nzB; s.loop = true; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .004); g.gain.exponentialRampToValueAtTime(.0008, t + len); s.connect(b); b.connect(g); g.connect(S.bus[bus]); s.onended = () => { try { b.disconnect(); g.disconnect(); } catch { } }; s.start(t, Math.random() * .1, len + .03);
}
// 나팔: 톱니 소리 둘이 입술처럼 열리는 문을 지나요
function brass(f, len, v, d = 0) {
  if (!S.ok) return; const c = S.ctx, t = c.currentTime + d, g = c.createGain(), b = c.createBiquadFilter(), L = c.createOscillator(), lg = c.createGain(), r = c.createGain(); b.type = 'lowpass'; b.Q.value = 1.1; b.frequency.setValueAtTime(f * 1.5, t); b.frequency.linearRampToValueAtTime(f * 5.2, t + .07); b.frequency.setTargetAtTime(f * 3, t + .1, .12);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .035); g.gain.setTargetAtTime(v * .8, t + .06, .08); g.gain.setTargetAtTime(0, t + len, .045); L.frequency.value = 5.6; lg.gain.value = f * .007; L.connect(lg);
  let first = null;
  for (const [k, a] of [[1, .6], [1.004, .4]]) { const o = c.createOscillator(), q = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * k * .94, t); o.frequency.exponentialRampToValueAtTime(f * k, t + .05); lg.connect(o.frequency); q.gain.value = a; o.connect(q); q.connect(b); if (!first) first = o; o.start(t); o.stop(t + len + .3); } b.connect(g); g.connect(S.bus.sfx); r.gain.value = .35; g.connect(r); r.connect(S.rev); L.start(t); L.stop(t + len + .3);
  if (first) first.onended = () => { try { b.disconnect(); g.disconnect(); r.disconnect(); lg.disconnect(); } catch { } };
}
const pno = (f, v, d) => S.tone(f, { v, d, len: 1.1, rev: .25, parts: [[1, 1, 'triangle'], [2, .28, 'sine'], [3.01, .10, 'sine'], [5.1, .03, 'sine']] });
const bongo = (f, v, d, bus) => S.tone(f * 1.9, { v, d, bus, f2: f, fl: .5, len: .34, parts: [[1, 1, 'sine'], [1.5, .3, 'sine'], [2.7, .12, 'triangle']] });
const thunk = (v, p = 1, d) => S.tone(230 * p, { v: .42 * v, d, f2: 105 * p, fl: .6, len: .17, parts: [[1, 1, 'sine'], [2.1, .34, 'triangle'], [3.4, .08, 'sine']] });   // 고무공 통
const HUE = [[1, .42, .45], [1, .66, .25], [1, .88, .25], [.42, .86, .40], [.32, .74, 1], [.62, .52, 1], [1, .50, .78]];
function notes(x, y, n, c) { for (let i = 0; i < n; i++) FX.add({ k: chance(.5) ? K.note : K.note2, x: x + rnd(-14, 14), y, vx: rnd(-70, 70), vy: rnd(-190, -110), g: 60, s0: 18, s1: 46, life: rnd(.8, 1.2), c: c || pick(HUE), a: 1, wob: 14, fout: .35, z: 2 }); }

// ---- 다 같이 노래 ---- 악기를 이어서 치면 아래에 낮은 북과 베이스가 깔려서 아무렇게나 쳐도 노래가 되고, 가까운 친구와 살아난 물건들이 박자에 맞춰 들썩여요
const BASS = [130.8, 110, 87.3, 98];
const band = {
  on: false, ph: 0, bpm: 112, heat: 0, n: 0, all: 0, t: -9, b: -1, x: 0,
  hit(x, k = 1) { W.emit('noise', x, .8 * k); this.n = W.t - this.t < 2.2 ? this.n + 1 : 1; this.t = W.t; this.x = x; this.heat = Math.min(1, this.heat + .06 * k); this.all++; if (!this.on && this.n >= 4) { this.on = true; this.ph = 0; this.b = -1; this.all = this.n; if (S.ok) S.lull(.15); V.say(['신나는 노래다!', '노래가 나온다!'], { pri: 0, again: 300 }); } },
  tick(dt) { if (!this.on) { this.heat = Math.max(0, this.heat - dt * .3); return; } this.heat = Math.max(.15, this.heat - dt * .07); this.ph += dt * this.bpm / 60; const b = Math.floor(this.ph * 2); if (b !== this.b) { this.b = b; this.step(b); } if (W.t - this.t > 2.4) this.end(); },
  step(b) { const q = b % 8, r = BASS[(b >> 3) % 4]; if (q === 0 || q === 4 || q === 5 && this.heat > .5) bongo(62, .34, 0, 'band'); if (q === 2 || q === 6) hiss(.10, 1900, .11, .8, 0, 'band'); if (b % 2 && this.heat > .3) hiss(.05, 7600, .05, 1.2, 0, 'band'); if (q === 0 && S.ok && !S.ducked) S.lull(.15); if (q === 0 || q === 3 || q === 6) S.tone(r, { v: .15, bus: 'band', len: .36, parts: [[1, 1, 'triangle'], [2, .2, 'sine']] }); if (b % 2 === 0) this.dance(b >> 1); },
  dance(i) {
    for (const f of W.friends) { if (Math.abs(f.x - this.x) > 760 || !W.seen(f.x, 60) || f.mode === 'held' || f.mode === 'glass') continue; if (f.mode === 'sleep') { f.s.squash(60); continue; } const s = f.s; s.squash(i % 2 ? 190 : 250); s.wobble(i % 2 ? 230 : -230); f.calm = W.t + 4; if (!f.busy) { f.act = null; f.tNext = 2; if (!f.air && this.heat > .45 && chance(.35)) f.hop(0, .8); else if (!f.air && this.heat > .85 && chance(.05)) { f.launch(0, -820, chance(.5) ? 9 : -9); S.play('whee', { x: f.x, v: .3, p: f.low }); } } if (chance(.3)) { f.gape(.2, 1.35); f.pt('m', P2); notes(P2.x, P2.y - 20, 1); } if (i % 4 === 3 && chance(.4)) f.shut = .3; }
    for (const s of souls) { const t = s.t; s.ha = Math.max(s.ha, .12); if (!s.body || t.held) continue; t.kv += i % 2 ? 2.6 : 3.4; if (s.free && t.on && i % 2) { t.vy = -230; t.on = false; t.sleep = 0; } else if (t.vr !== undefined && !isItem(t)) t.vr += (i % 2 ? 1 : -1) * clamp(5 / t.h, .008, .05) * 12; }
  },
  end() { this.on = false; if (S.ok) S.lull(0); if (this.all < 16) return; const L = W.friends.filter(f => W.seen(f.x, 0) && f.mode === 'free'); S.play('crowd', { v: .35 }); FX.confetti(W.cam.x + W.vw / 2, 120, 26); for (const f of L) W.after(rnd(.1, .5), () => { f.hop(0, 1.3); f.laugh(true); }, f); V.say(['짝짝짝! 멋진 공연이었어요!', '와! 정말 잘 쳤어요!'], { pri: 0, again: 150 }); },
};

// ================= 돋보기 =================
// 손에 들면 커다래지고, 렌즈 속은 두 배로 크게 보여요. 친구 배에 대면 뱃속, 머리에 대면 생각 속, 물건에 대면 무당벌레가 살아요. 얼굴에 놓아 주면 친구가 들고 왕눈이가 돼요
let FOODS = null, foodsAsk = false, inLens = 0, tumT = null, cloudT = null; const LN = 40, LR = [0, .34, .64, .86, 1], ICE = [.86, .94, 1];
const FRUIT = { strawberry: 'chars/fr_strawberry.webp', banana: 'chars/fr_banana.webp', grape: 'chars/fr_grape.webp', apple: 'chars/fr_apple.webp', carrot: 'chars/st_carrot.webp', mushroom: 'chars/st_mushroom.webp', icecream: 'fo_cone' };
function foodTex(n) { if (!FOODS && !foodsAsk) { foodsAsk = true; import('./foods.js').then(m => { FOODS = m.FOODS || null; }).catch(() => { }); } const q = FOODS && FOODS[n]; return W.tex(q ? q.art : FRUIT[n] || 'fo_' + n); }
// 볼록 유리: 가운데는 더 크게, 가장자리는 덜 크게
function bulb(R, T, x, y, r, c) {
  R.use(T); R.room(1 + LN * 4, LN * 21); const b = R.nv, I = R.idx; R.v(x, y, .5, .5, c); for (let j = 1; j < 5; j++) { const q = LR[j], m = q * (.72 + .28 * q * q) * .5; for (let i = 0; i < LN; i++) { const a = i / LN * TAU, cs = Math.cos(a), sn = Math.sin(a); R.v(x + cs * q * r, y + sn * q * r, .5 + cs * m, .5 + sn * m, c); } }
  let n = R.ni; for (let i = 0; i < LN; i++) { const k = (i + 1) % LN; I[n++] = b; I[n++] = b + 1 + i; I[n++] = b + 1 + k; for (let j = 0; j < 3; j++) { const a = b + 1 + j * LN; I[n++] = a + i; I[n++] = a + LN + i; I[n++] = a + LN + k; I[n++] = a + i; I[n++] = a + LN + k; I[n++] = a + k; } } R.ni = n;
}
class Lens extends Toy {
  constructor(o) { super({ slop: 4, snd: 'tok', noStick: true, ...o }); this.sized = true; this.w0 = this.w; this.g = this.gv = 0; this.side = 1; this.C = { x: this.x, y: this.y - this.h * .66 }; this.zoom = 2; this.f = null; this.part = ''; this.pT = 0; this.xa = 0; this.bT = 0; this.bugs = []; this.beat = 0; this.bN = .5; this.sl = this.slv = 0; this.xp = null; this.xk = 0; this.xw = 0; W.tex('ladybug'); }
  get lr() { return this.w * .3286; }
  eye() { const h = this.h * .1663; this.C.x = this.x + Math.sin(this.rot) * h; this.C.y = this.y - this.h / 2 - Math.cos(this.rot) * h; return this.C; }
  hit(x, y) { if (this.by && !this.ptr) { this.eye(); return Math.hypot(x - this.C.x, y - this.C.y) < this.lr * 1.3; } return super.hit(x, y); }
  dragStart(p) { this.side = p.x < W.cam.x + W.vw / 2 ? 1 : -1; super.dragStart(p); }
  // 손잡이를 잡아요. 화면 아래쪽을 볼 때는 렌즈가 옆으로 누워서 바닥까지 볼 수 있어요
  dragging(p, dt) {
    this.lift = Math.min(1, this.lift + dt * 5); const q = clamp((p.y - 560) / 190, 0, 1); if (q < .03) this.side = p.x < W.cam.x + W.vw / 2 ? 1 : -1; else if (this.lift > .9) { const X = p.x + Math.sin(this.rot) * this.h * .326 - W.cam.x; if (X < 70) this.side = 1; else if (X > W.vw - 70) this.side = -1; } const a = q * q * (3 - 2 * q) * 1.42 * this.side + clamp(this.vx * .00012, -.12, .12); this.rot += (a - this.rot) * Math.min(1, dt * 11); const hy = this.h * .16 * this.lift, k = 1 - Math.exp(-32 * dt), ox = this.x, oy = this.y, ix = 1 / Math.max(dt, .004);
    const tx = p.x + this.gx * (1 - this.lift) + Math.sin(this.rot) * hy, ty = p.y + (this.gy - this.h / 2) * (1 - this.lift) - Math.cos(this.rot) * hy + this.h / 2; this.x += (tx - this.x) * k; this.y += (ty - this.y) * k; this.vx = lerp(this.vx, (this.x - ox) * ix, .35); this.vy = lerp(this.vy, (this.y - oy) * ix, .35); this.z = 5000; const s = W.slotFor(this, p.x, p.y); if (s) s.want = true;
  }
  onDrop(p) { this.eye(); const f = W.friendAt(this.C.x, this.C.y); if (!f || f.mode === 'sleep' || f.stick.some(q => q.toy instanceof Lens)) { this.rot *= .3; return false; } f.s.inv(this.C.x, this.C.y, P1); const m = f.m.an.m; if (P1.v > m[1] + .08) return false; p.rub = true; this.wear(f, P1.u); return true; }
  // 친구가 눈앞에 들어요: 왕눈이!
  wear(f, u = .4, quiet) { let e = f.m.eyes && f.m.eyes[0]; if (f.m.eyes) for (const q of f.m.eyes) if (Math.abs(q[0] - u) < Math.abs(e[0] - u)) e = q; const b = e || [f.m.an.o[0] - .14, f.m.an.o[1] - .08]; this.give(f, b[0], b[1], { oy: .1663, quiet }); this.f = f; this.part = 'eye'; if (quiet) return; S.play('boing', { x: f.x, v: .5, p: 1.4 }); W.after(.35, () => { f.laugh(true); W.gaze = { x: W.cam.x + W.vw / 2, y: 420, t: W.t }; V.say('엄청 크다!', { pri: 0, again: 240 }); }, f); }
  taken(f) { f.gape(.3, 1.3); f.s.wobble(160); }
  freed(f) { if (f.lookAt === this.C) f.lookAt = null; }
  tick(dt) {
    super.tick(dt); const to = this.held ? 1 : this.by ? .60 : 0; this.gv += ((to - this.g) * 170 - this.gv * 17) * dt; this.g += this.gv * dt; this.zoom += ((this.xp ? this.xp.isParcel ? 1.14 : 1.5 : this.part === 'belly' ? 1.42 : this.part === 'head' ? 1.5 : this.part === 'eye' ? 2.1 : 2) - this.zoom) * Math.min(1, dt * 7); const w = lerp(this.w0, 322, clamp(this.g, 0, 1.1)); if (Math.abs(w - this.w) > .1) { this.w = w; this.h = w * 463 / 315; } this.eye(); if (this.g > .3 && !this.slot) this.peek(dt); else if (this.f || this.xa || this.xp || this.bugs.length) this.shutEye();
  }
  shutEye() { if (this.f && this.f.lookAt === this.C) this.f.lookAt = null; this.f = null; this.xa = this.xk = 0; this.xp = null; this.part = ''; this.bugs.length = 0; this.bT = 0; }
  // 렌즈 아래에 누가, 어디가 있는지
  peek(dt) {
    const c = this.C; let f = this.by ? this.by.f : null, part = f ? 'eye' : ''; if (!f) { f = W.friendAt(c.x, c.y); if (!f && this.f && !this.f.dead && Math.hypot(this.f.s.cx - c.x, this.f.s.cy - c.y) < this.f.h * .42) f = this.f; if (f) { f.s.inv(c.x, c.y, P1); const A = f.an, d = (A.m[1] * .45 + A.b[1] * .55); part = P1.v > d + (this.part === 'belly' ? -.05 : .05) ? 'belly' : 'head'; } }
    if (f !== this.f || part !== this.part) { if (this.f && this.f !== f && this.f.lookAt === c) this.f.lookAt = null; this.f = f; this.part = part; this.pT = 0; this.xa = 0; this.bN = .25; this.sl = .5; if (f) S.play(part === 'belly' ? 'bubble' : 'sparkle', { x: c.x, v: .4, p: 1.1 }); } this.pT += dt; this.xa = Math.min(1, this.xa + dt * 5); this.beat = Math.max(0, this.beat - dt * 4.2);
    if (f && part !== 'eye') {
      if (f.mode !== 'sleep' && f.mode !== 'held') { f.lookAt = c; f.calm = W.t + 4; f.act = null; f.tNext = 2; } this.slv += (-this.sl * 60 - this.slv * 2.2) * dt + clamp(this.vx * .0009 + f.s.swv * .02, -.25, .25); this.sl = clamp(this.sl + this.slv * dt, -.8, .8);
      if ((this.bN -= dt) < 0) { this.bN = part === 'belly' ? .92 : 1.7; this.beat = 1; if (part === 'belly') { S.play('heartbeat', { x: c.x, v: .55, p: clamp(1.25 - f.c.wt * .12, .8, 1.25) }); f.s.squash(26); } }
      if (part === 'belly') { if (this.pT > 1.5 && !(f.tumT > W.t)) { f.tumT = W.t + 6; S.play('tummy', { x: c.x, v: .55, p: f.low }); V.say(f.belly && f.belly.length ? ['뱃속이 보인다!', '아까 먹은 거네!'] : '뱃속이 보인다!', { pri: 0, again: 240 }); f.s.wobble(90); this.slv += 3; if (f.belly && f.belly.includes('goguma')) W.after(1.1, () => { if (this.f === f) { f.chg = .7; f.toot(); } }, this); else W.after(.8, () => { if (this.f === f) f.laugh(); }, f); } } else if (this.pT > 1.3 && !(f.thT > W.t)) { f.thT = W.t + 7; if (f.mode !== 'sleep') f.love(true); }
    }
    const h = !f && this.held ? this.hidden() : null; if (h && h !== this.xp && this.xk < .1) { this.xp = h; this.xw = .8; S.play('sparkle', { x: c.x, v: .4, p: 1.2 }); } this.xk = clamp(this.xk + (h && h === this.xp ? 4 : -6) * dt, 0, 1); if (!h && !this.xk) this.xp = null;
    if (h && h === this.xp && (this.xw -= dt) < 0) { this.xw = rnd(2.4, 3.4); if (h.isParcel) { h.wiggle(.55); V.say('누구일까요?', { pri: 0, again: 90 }); } else if (h.th) { h.th.zzz(); S.play('snore', { x: c.x, v: .3, p: 1.35 }); } else FX.sparkle(h.x, h.y - 30, 5, 40); }
    this.bugTick(dt, this.held && !f && !this.xp);
  }
  // 속에 숨은 것도 비쳐 보여요: 소포 속 손님, 눈 속에서 자는 동물과 묻힌 물건
  hidden() {
    const c = this.C; for (const t of W.things) if (t.isParcel && this.inside(t) && Math.abs(t.x - c.x) < t.w * .46 && Math.abs(t.y - t.h * .45 - c.y) < t.h * .5) return t; let b = null, d = 74;
    for (const p of W.places) if (p.vis && p.hid) for (const h of p.hid) if (this.inside(h)) { const e = Math.hypot((h.th ? h.th.x : h.x) - c.x, (h.th ? h.th.lane : h.y) - 34 - c.y); if (e < d) { d = e; b = h; } } return b;
  }
  inside(h) { return h.isParcel ? h.st === 'here' && !!h.f && !h.dead : !h.got && (!h.th || h.th.md === 'snow'); }
  xray(R) {
    const h = this.xp, a = this.xk; if (!h || a < .02 || !this.inside(h)) return; if (h.isParcel) {
      const f = h.f, t = f.skin.tint, r = t[0], g = t[1], b = t[2], m = t[3], y = h.y - h.h * .42; FX.icon(K.glow, h.x, y, 330, INK.warm, a); FX.icon(K.ball, h.x, y, 176, INK.paper, .82 * a, 0, false, 1.04); if (a < .3) return;
      t[0] = .64; t[1] = .42; t[2] = .40; t[3] = .74; f.hide = false; f.draw(R); f.hide = true; t[0] = r; t[1] = g; t[2] = b; t[3] = m; FX.icon(K.ball, h.x - 46, y - 58, 24, INK.white, .55 * a, .6, false, .6);
    } else {
      const c = h.th, T = c ? c.tz : h.tx, x = c ? c.x : h.x, y = c ? c.lane : h.y, w = c ? c.zw : h.w; FX.icon(K.glow, x, y - 34, w * 2.3, INK.cave, .9 * a); FX.icon(K.ball, x, y - 34, w * 1.42, INK.frost, .86 * a, 0, false, .86); if (c) c.under(R); else if (T.ready) R.spr(T, x, y, w, w * T.h / T.w, { ay: 1, rot: h.rot, c: col(1, 1, 1, a) });
    }
  }
  // 렌즈 속에만 사는 무당벌레: 돋보기를 졸졸 따라와요. 오래 봐 주면 인사하고 아기들도 따라 나와요
  bugTick(dt, on) {
    const B = this.bugs, c = this.C, v = this.lr / this.zoom; if (!on) { this.bT = 0; if (B.length) { B[0].a -= dt * 6; if (B[0].a <= 0) B.length = 0; } return; } this.bT += dt; if (!B.length) { if (this.bT < .3) return; const d = chance(.5) ? 1 : -1; B.push({ x: c.x - d * v * 1.35, y: c.y + 10, h: 0, tx: c.x, ty: c.y, n: 1.2, s: 1, wave: 0, a: 1, d }); S.play('tramp', { x: c.x, v: .12, p: 2 }); this.hi = 2.4; }
    const b = B[0]; b.a = 1; b.n -= dt; if (this.hi > 0 && Math.hypot(b.x - c.x, b.y - c.y) < v * .7 && (this.hi -= dt) <= 0) { b.wave = 1.3; this.hi = rnd(4, 6); S.play('giggle', { x: c.x, v: .35, p: 1.9 }); FX.hearts(c.x, c.y - this.lr * .5, 2); if (B.length < 4) { const l = B[B.length - 1]; B.push({ x: l.x - l.d * 26, y: l.y, h: l.h, s: .6, wave: 0, a: 1, d: l.d }); S.play('star', { x: c.x, v: .3, p: 1.6 }); } }
    if (b.n < 0) { b.n = rnd(.8, 2); b.ox = rnd(-.55, .55) * v; b.oy = rnd(-.45, .45) * v; } b.tx = c.x + (b.ox || 0); b.ty = c.y + (b.oy || 0);
    for (let i = 0; i < B.length; i++) { const q = B[i], l = i ? B[i - 1] : null; if (q.wave > 0) { q.wave -= dt; continue; } if (l && l.wave > 0 && q.wave <= 0) q.wave = l.wave; const dx = (l ? l.x - l.d * 22 : q.tx) - q.x, dy = (l ? l.y + 3 : q.ty) - q.y, d = Math.hypot(dx, dy); if (d > v * 5) { q.x += dx * .8; q.y += dy * .8; continue; } if (d < 4) { q.go = 0; continue; } const sp = Math.min(d * 5, d > v ? 330 : 46); q.x += dx / d * sp * dt; q.y += dy / d * sp * dt; q.go = sp; if (Math.abs(dx) > 5) q.d = dx > 0 ? 1 : -1; q.h = clamp(Math.atan2(dy, Math.abs(dx)), -.6, .6); }
  }
  // 렌즈 속 세상을 다시 그려요: 배경 → 물건·친구 → 속이 비치는 그림
  view(R) {
    if (!this.T) this.T = R.target(420, 420); const c = this.C, z = this.lr / this.zoom, n = W.lights.length; inLens++; R.into(this.T, 420, 420, [.95, .97, 1, 1]); R.setView(c.x - z, c.y - z, z * 2, z * 2, true);
    for (const p of W.places) if (p.vis && p.def.back) p.def.back(p, R); const L = W.dl; for (let i = 0; i < L.length; i++) { const t = L[i]; if (t === this || t instanceof Lens) continue; if (t.w && t.h && t.place && Math.abs(t.x - c.x) > z + t.w * 1.2 + 60) continue; if (t === this.f && this.part === 'belly') this.jelly(R, t); else t.draw(R); }
    for (const p of W.places) if (p.vis && p.def.front) p.def.front(p, R); const f = this.f; if (f && this.part === 'belly') this.belly(R, f); else if (f && this.part === 'head') this.head(R, f); else if (this.xp) this.xray(R); else if (this.bugs.length) this.drawBugs(R); R.out(); W.lights.length = n; inLens--;
  }
  // 배를 볼 때는 몸이 젤리처럼 살짝 비쳐요
  jelly(R, f) { const t = f.skin.tint, a = t[0], b = t[1], c = t[2], d = t[3]; if (d < .05) { t[0] = 1; t[1] = .93; t[2] = .95; t[3] = .34 * this.xa; } f.draw(R); t[0] = a; t[1] = b; t[2] = c; t[3] = d; }
  belly(R, f) {
    if (!tumT) tumT = cv(256, 256, g => { let q = g.createRadialGradient(128, 118, 10, 128, 128, 124); q.addColorStop(0, '#fff6ee'); q.addColorStop(.62, '#ffdccb'); q.addColorStop(.88, '#ffb3a2'); q.addColorStop(.97, '#f58d80'); q.addColorStop(1, 'rgba(240,130,118,0)'); g.fillStyle = q; g.fillRect(0, 0, 256, 256); });
    const a = this.xa, b = f.pt('b', P1), pop = .7 + .3 * a, rx = Math.min(f.w * .285, this.lr / this.zoom * .84) * pop, ry = rx * .90, x = b.x, y = b.y - f.h * .02, t = W.t, F = f.belly || [], n = F.length, gas = F.includes('goguma'); if (!tumT.ready) return; R.spr(tumT, x, y, rx * 2.1, ry * 2.1, { c: col(1, 1, 1, a) });
    // 뱃속 국물: 먹은 것의 색으로 출렁출렁
    const Q0 = n && FOODS && FOODS[F[n - 1]], C = Q0 ? Q0.c[0] : [1, .80, .86], N = 13; const lv = y + ry * (n ? .12 - n * .05 : .42); for (let i = 0; i < N; i++) { const u = i / (N - 1) * 2 - 1, X = u * rx * .93, e = Math.sqrt(Math.max(0, 1 - u * u * .98)) * ry * .93, w = lv + X * this.sl * .8 + Math.sin(X * .11 + t * 3.4) * 2; PT[i * 2] = PB[i * 2] = x + X; PB[i * 2 + 1] = y + e; PT[i * 2 + 1] = clamp(w, y - e, y + e); } R.strip(R.white, PT, PB, N, col(lerp(C[0], 1, .35), lerp(C[1], 1, .35), lerp(C[2], 1, .35), .85 * a), col(C[0] * .96, C[1] * .9, C[2] * .9, .9 * a));
    for (let i = 0; i < 7; i++) { const q = (t * (.35 + i * .03) + i * .37) % 1, X = Math.sin(i * 2.4 + t * .8) * rx * .6, r = (4 + i % 3 * 2.5) * (gas ? 1.5 : 1); FX.icon(K.bubble, x + X, lerp(y + ry * .75, lv, q), r * 2, gas ? INK.gas : INK.white, a * (1 - q * .4)); if (gas) FX.icon(K.ball, x + X, lerp(y + ry * .75, lv, q), r * 1.7, INK.gas, .55 * a * (1 - q * .5)); }
    // 먹은 것들이 둥둥. 아무것도 없으면 별이 반짝
    if (n) for (let i = 0; i < n; i++) { const T = foodTex(F[i]), w = rx * (n > 3 ? .60 : .74), k = n === 1 ? 0 : (i / (n - 1) - .5) * 1.25, X = x + k * rx * .82 + Math.sin(t * .9 + i * 2) * 4, Y = lv + X * 0 + (X - x) * this.sl * .8 + Math.sin(t * 2.2 + i * 1.7) * 4 + (i % 2) * ry * .22; if (T.ready) R.spr(T, X, Y, w, w * T.h / T.w, { rot: Math.sin(t * 1.3 + i * 2.1) * .28 + this.sl * .6, c: col(1, 1, 1, a) }); }
    else for (let i = 0; i < 5; i++) { const w = t * .8 + i * 1.257; FX.icon(K.star, x + Math.cos(w) * rx * .5, y - ry * .12 + Math.sin(w * 1.3) * ry * .4, rx * (.26 + .07 * Math.sin(t * 5 + i * 2)), HUE[i], a, Math.sin(w) * .4); }
    FX.icon(K.ball, x - rx * .52, y - ry * .55, rx * .22, INK.white, .6 * a, 0, false, .7); FX.icon(K.ring, x, y, rx * 2.02, INK.rim, .55 * a, 0, false, ry / rx);
    // 콩닥콩닥 심장
    const hs = rx * .50 * (1 + this.beat * .34) * pop, hx = x + rx * .60, hy = y - ry * .74; FX.icon(K.glow, hx, hy, hs * 2.6, INK.rose, .5 * a * (.4 + this.beat)); FX.icon(K.heart, hx, hy + 1.5, hs * 1.12, INK.wine, a); FX.icon(K.heart, hx, hy, hs, INK.red, a); FX.icon(K.ball, hx - hs * .2, hy - hs * .2, hs * .24, INK.pale, a * .9);
  }
  // 머리에 대면 좋아하는 것이 구름 속에 퐁퐁(자고 있으면 꿈)
  head(R, f) {
    if (!cloudT) cloudT = cv(256, 200, g => { const B = [[78, 112, 56], [128, 84, 64], [182, 108, 54], [128, 128, 58], [60, 134, 38], [200, 136, 38]]; g.fillStyle = '#b9d4f2'; for (const [x, y, r] of B) { g.beginPath(); g.arc(x, y + 5, r + 3, 0, 7); g.fill(); } g.fillStyle = '#ffffff'; for (const [x, y, r] of B) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } });
    const a = this.xa, t = W.t, q = f.pt('f', P1), sl = f.mode === 'sleep', w = Math.min(f.w * .50, this.lr / this.zoom * 1.36) * (.6 + .4 * a) * (1 + Math.sin(t * 2.6) * .02), x = q.x, y = q.y - f.h * .05, V0 = f.c.love || [], n = V0.length; if (!cloudT.ready) return; R.spr(cloudT, x, y, w, w * .78, { c: col(1, 1, sl ? 1 : 1, .94 * a) }); for (let i = 0; i < 3; i++) FX.icon(K.ball, x + w * (.36 - i * .02), y + w * (.36 + i * .10), w * (.12 - i * .03), INK.white, .9 * a);
    const m = Math.max(1, n), i = (t * .55 | 0) % m, z = (t * .55) % 1, T = n ? foodTex(V0[i]) : null, pp = Math.min(1, z * 6) * Math.min(1, (1 - z) * 8), S0 = w * .46 * (.6 + .4 * pp); if (T && T.ready) { const k = Math.min(1, T.w / T.h); R.spr(T, x, y + Math.sin(t * 3) * 2, S0 * k, S0 * k * T.h / T.w, { rot: Math.sin(t * 2.2) * .16, c: col(1, 1, 1, a * pp) }); } for (let j = 0; j < 3; j++) { const u = (t * .5 + j / 3) % 1; FX.icon(sl ? K.star : K.heart, x + Math.sin(j * 2.6 + t) * w * .36, y + w * (.16 - u * .44), w * .11 * Math.sin(u * Math.PI), sl ? INK.gold : INK.pink, a); }
  }
  drawBugs(R) { const T = W.tex('ladybug'); if (!T.ready) return; for (let i = this.bugs.length - 1; i >= 0; i--) { const q = this.bugs[i], w = 34 * q.s, go = q.go > 8 && q.wave <= 0, r = q.wave > 0 ? Math.sin(q.wave * 22) * .22 : go ? Math.sin(W.t * 34 + i) * .06 : 0; W.shadow(q.x, q.y + w * .40, w * .9, .2 * q.a, w * .2); R.spr(T, q.x, q.y - (q.wave > 0 ? Math.abs(Math.sin(q.wave * 9)) * 6 : go ? Math.abs(Math.sin(W.t * 17 + i)) * 1.4 : 0), w * q.d, w * T.h / T.w, { rot: q.h * q.d + r, c: col(1, 1, 1, clamp(q.a, 0, 1)) }); } }
  draw(R) {
    if (!this.by && !this.slot && !this.ins && !this.inW) { const y = this.on ? this.y : W.under(this.x, this.y, this.held ? this.lane = W.laneFor(this.x, this.y, this) : this.lane, this).y; W.shadow(this.x, y - 2, this.w * .8, .22 * Math.max(.15, 1 - (y - this.y) / 600)); }
    const c = this.eye(), r = this.lr * 1.05, a = clamp((this.g - .25) * 5, 0, 1); if (a > 0 && !inLens && W.dl) { this.view(R); bulb(R, this.T, c.x, c.y, r, col(1, 1, 1, a)); FX.icon(K.ring, c.x, c.y, r * 2.02, INK.sky, .35 * a); } FX.icon(K.ball, c.x, c.y, r * 2, ICE, a > 0 ? .05 : .34); this.shine1(R, c, r, 3.55, 4.55, .085, .72); this.shine1(R, c, r, .55, .95, .05, .42);
    const k = this.k; R.spr(this.tx, this.x, this.y - this.h / 2, this.w * (2 - k), this.h * k, { rot: this.rot });
  }
  // 유리 가장자리에 도는 반짝임(둥근 줄)
  shine1(R, c, r, a0, a1, w, al) { const n = 9; for (let i = 0; i < n; i++) { const u = i / (n - 1), a = lerp(a0, a1, u), q = r * w * Math.sin(Math.PI * (.08 + .84 * u)), C = Math.cos(a), N = Math.sin(a); PT[i * 2] = c.x + C * (r * .82 + q); PT[i * 2 + 1] = c.y + N * (r * .82 + q); PB[i * 2] = c.x + C * (r * .82 - q); PB[i * 2 + 1] = c.y + N * (r * .82 - q); } R.strip(R.white, PT, PB, n, col(1, 1, 1, al), col(1, 1, 1, al * .55)); }
  free() { super.free(); this.shutEye(); if (this.T) { W.R.free(this.T); this.T = null; } }
}

// ================= 블록 =================
// 가까이 대면 자석처럼 착! 쌓은 것끼리 한 몸이 되어 흔들흔들, 톡 치면 기우뚱하다 와르르. 맨 아래를 들면 탑이 통째로 들려요
const LIST = [];
class Block extends Toy {
  constructor(o) { super({ bounce: .24, wt: .35, raise: 24, slop: 5, snd: 'wood', sndUp: 'pick', ...o }); this.sized = true; this.kids = []; this.base = null; this.dx = 0; this.H = 0; this.lv = 0; this.sw = this.swv = this.fallD = this.tr = 0; this.mag = null; this.tipT = this.tumT = 0; this.peak = o.toy === 'bl_roof' ? 1 : o.toy === 'bl_half' ? .5 : 0; this.top = W.top({ own: this, x0: 0, x1: 0, y: 0, z: this.z, off: true, live: true, tol: 18, no: t => t && t.tumT > 0, hit: (t, v) => this.struck(t, v) }); }
  free() { this.detach(); for (const k of this.kids.slice()) k.detach(); super.free(); W.untop(this.top); }
  get root() { let b = this; while (b.base) b = b.base; return b; }
  // 이 블록과 위에 얹힌 것 모두(LIST에 담아요)
  all(first = true) { if (first) LIST.length = 0; LIST.push(this); for (const k of this.kids) k.all(false); return LIST; }
  detach() { const b = this.base; if (!b) return; const i = b.kids.indexOf(this); if (i >= 0) b.kids.splice(i, 1); this.base = null; this.sw = this.swv = this.fallD = this.tipT = 0; this.on = false; this.sleep = 0; this.lv = 0; }
  phys(h) { if (!this.base) super.phys(h); }
  get to() { return this.base || (this.kids.length ? this : null); } set to(v) { }
  dragStart(p) { const b = this.base; if (b) { const r = this.root; this.detach(); r.swv += (this.x < r.x ? -1 : 1) * .5; r.kv += 3; S.play('tok', { x: this.x, v: .6, p: 1.1 }); } this.mag = null; super.dragStart(p); }
  dragging(p, dt) {
    const wx = p.x + this.gx * (1 - this.lift), wy = p.y + this.gy * (1 - this.lift) + this.h * .5 * this.lift - this.raise * this.lift, m = this.seek(wx, wy); super.dragging(p, dt); if (this.kids.length) this.rot *= .6;
    if (m) { const q = this.mag, k = 1 - Math.exp(-26 * dt); this.x += (q.x + (wx - q.x) * .12 - this.x) * k; this.y += (q.y + (wy - q.y) * .12 - 7 - this.y) * k; this.rot *= 1 - k; }
  }
  // 붙을 자리 찾기: 블록 윗면을 50칸씩 나눈 곳 가운데 가장 가깝고 비어 있는 곳. 한번 붙으면 조금 멀어져도 안 떨어져요
  seek(x, y) {
    let b = null, bd = 1e9, bx = 0, by = 0, bo = 0; if (this.lift > .4) for (const t of toys) {
      if (!(t instanceof Block) || t === this || t.held || t.hide || t.slot || t.by || t.root === this || t.fallD || t.root.held || t.tipT > 0 || t.inW) continue; const ty = t.y - t.h * t.k + 3, n = (t.w + this.w) / 2 - 50; if (Math.abs(x - t.x) > n + 90 || Math.abs(y - ty) > 120) continue;
      for (let d = t.peak ? 0 : -Math.floor(n / 50) * 50; d <= n; d += 50) { const e = Math.hypot(x - t.x - d, (y - ty) * .85) + (d ? 9 : 0) - (this.mag && this.mag.b === t && this.mag.d === d ? 34 : 0); if (e < bd && e < 74 && this.room(t, t.x + d, ty)) { bd = e; b = t; bx = t.x + d; by = ty; bo = d; } if (t.peak) break; }
    }
    const m = this.mag; if (!b) { if (m) { this.mag = null; S.play('tok', { x: this.x, v: .25, p: .8 }); } return false; } if (!m || m.b !== b || m.d !== bo) { this.mag = { b, d: bo, x: bx, y: by }; S.play('click', { x, v: .7, p: 1.15 }); this.kv += 5; b.kv -= 3; FX.ring(bx, by, 70, [1, 1, 1], .25, .7); } else { m.x = bx; m.y = by; } return true;
  }
  // 그 자리에 이미 다른 블록이 있는지
  room(b, x, y) { for (const t of toys) if (t instanceof Block && t !== this && t !== b && t.root !== this && !t.held && Math.abs(t.x - x) < (t.w + this.w) / 2 - 12 && t.y > y - this.h + 10 && t.y - t.h < y - 10) return false; return true; }
  onDrop(p) {
    const m = this.mag; this.mag = null; if (m && !m.b.dead && !m.b.held && this.room(m.b, m.x, m.y)) { p.rub = true; this.attach(m.b, m.d); return true; } if (this.kids.length) { this.swv += clamp(this.vx * .0012, -1.4, 1.4); }
    // 바닥에 놓을 때 옆 블록과 나란히
    if (Math.hypot(this.vx, this.vy) < 420) for (const t of toys) if (t instanceof Block && t !== this && !t.base && t.on && !t.rest && t.root !== this) { const d = this.x - t.x, w = (this.w + t.w) / 2 - 2; if (Math.abs(Math.abs(d) - w) < 40 && Math.abs(this.y - t.y) < 90) { const X = t.x + Math.sign(d) * w; if (this.room(t, X, t.y)) { this.x = X; this.lane = this.z = t.lane; this.vx = 0; break; } } } return false;
  }
  attach(b, d, quiet) {
    if (!b || b === this || b.root === this) return;
    this.base = b; this.dx = d; this.lv = b.lv + 1; b.kids.push(this); this.held = false; this.vx = this.vy = this.vr = 0; this.on = true; this.fallD = 0; const r = this.root; r.sw = r.sw || 0; this.all(); for (const t of LIST) if (t !== this) t.lv = t.base.lv + 1; const n = r.all().length; if (quiet) return; V.say('딱 맞았다!', { pri: 0, again: 300 }); S.play('wood', { x: this.x, v: .9, p: .9 + this.lv * .05 }); S.play('stick', { x: this.x, v: .35, p: 1.3 }); pno(nt(this.lv), .22, .03); this.kv -= 7; for (let t = b, k = 5; t; t = t.base, k *= .72) t.kv -= k; r.swv += (chance(.5) ? 1 : -1) * (.12 + n * .05) - d * .002;
    const y = this.y; for (const s of [-1, 1]) FX.add({ k: K.puff, x: this.x + s * this.w * .42, y: y - 4, vx: s * 90, vy: -12, dr: 4, s0: 12, s1: 34, life: .4, a: .6 }); W.emit('stack', r, this.lv + 1); const f = W.near(this.x, this.y, 620); if (f && !f.busy) f.lookAt = this, W.after(1.2, () => { if (f.lookAt === this) f.lookAt = null; }, f);
    if (this.peak < 1 && b.peak) { this.tipT = 1.15; this.tipD = chance(.5) ? 1 : -1; S.play('slide', { x: this.x, v: .3, p: 1.3 }); return; }
    const h = this.lv + 1; if (h >= 4) { S.play(h >= 6 ? 'magic' : 'sparkle', { x: this.x, v: .5, p: 1 + h * .03 }); r.all(); for (let i = 0; i < LIST.length; i++) { const t = LIST[i]; W.after(.05 + t.lv * .07, () => { FX.sparkle(t.x, t.y - t.h / 2, 2, t.w * .55); t.kv += 2; pno(nt(t.lv + 2), .07); }, t); } } if (h === 6 || h === 9) { S.play('tada', { x: this.x, v: .6 }); FX.stars(this.x, this.y - this.h, 12); for (const f of W.friends) if (!f.busy && W.seen(f.x, 0) && Math.abs(f.x - this.x) < 700) W.after(rnd(.1, .4), () => { f.hop(0, 1.3); f.laugh(true); }, f); }
  }
  // 위에 무언가 떨어졌어요
  struck(t, v) {
    const r = this.root, n = r.all().length, wt = t.isFriend ? t.c.wt : t.wt || .3; this.kv -= clamp(v * .006 * Math.sqrt(wt), 1, 7); for (let b = this.base, k = 4; b; b = b.base, k *= .7) b.kv -= k * Math.min(1, v / 600); r.swv += clamp((t.x - this.x) / this.w, -.5, .5) * Math.min(1, v / 500) * wt * .8 + (chance(.5) ? .1 : -.1) * n * .3; S.play('wood', { x: this.x, v: clamp(v / 1200, .15, .7), p: 1 + this.lv * .06 });
    if (this.peak === 1 && t.isFriend) { S.play('boing', { x: this.x, v: .5 }); t.launch(chance(.5) ? 260 : -260, -420, 0); t.laugh(true); } else if (n > 2 && v * wt > 1900) r.crash(t.x < this.x ? -1 : 1); else if (t.isFriend && n > 1 && v > 260) W.after(.3, () => { if (t.sup === this.top) { t.gape(.4, 1.4); t.say(['우와!', '히히!'], { again: 12 }) || t.cry(.5); } }, t);
  }
  tap(p) { const r = this.root; r.all(); if (LIST.length < 2) { super.tap(p); pno(nt((this.tn = ((this.tn || 0) + 1) % 7) + 1), .2); return; } const d = p.x < this.x - 4 ? 1 : p.x > this.x + 4 ? -1 : chance(.5) ? 1 : -1; if (r.fallD) return; S.play('wood', { x: p.x, v: .7, p: 1.2 }); this.kv += 6; this.tip(d); }
  // 기우뚱… 하다가 와르르
  tip(d) { const r = this.root; if (r.fallD) return; r.fallD = d; r.swv = -d * .35; S.play('slide', { x: r.x, v: .34, p: .8 }); for (const f of W.friends) if (!f.busy && Math.abs(f.x - r.x) < 620) { f.gape(.6, 1.5); f.lookAt = this; W.after(1.4, () => { if (f.lookAt === this) f.lookAt = null; }, f); } }
  crash(d = 1, v = 1) {
    const r = this.root, L = r.all().slice(), n = L.length; if (n < 2) return; r.fallD = 0; for (const t of L) { const H = t.H, lv = t.lv; t.detach(); t.kids.length = 0; t.fallD = t.sw = t.swv = 0; if (t === r) { t.vy = -120; t.vr = 0; } else { t.tumT = 1.3; t.vx = d * (70 + H * .85) * v + rnd(-60, 60); t.vy = -rnd(40, 240); t.vr = d * rnd(1.5, 6); t.lane = clamp(r.lane + rnd(-26, 26), W.placeAt(t.x).band[0], W.placeAt(t.x).band[1]); W.after(.18 + lv * .09 + rnd(.1), () => { S.play('wood', { x: t.x, v: .55, p: rnd(.8, 1.25), gap: .02 }); }, t); } t.on = false; t.sleep = 0; t.rest = null; }
    S.play('tumble', { x: r.x, v: .8 }); W.shake(3 + n); FX.dust(r.x + d * 60, r.y, 1.3); FX.dust(r.x - d * 30, r.y, 1); FX.stars(r.x, r.y - 120, Math.min(12, 3 + n)); W.emit('crash', r, n); for (const f of W.friends) if (f.mode !== 'held' && Math.abs(f.x - r.x) < 640) W.after(.45 + rnd(.3), () => { f.laugh(true); if (!f.busy) f.hop(0, 1); }, f); if (n > 3) W.after(.7, () => V.say(['와르르! 무너졌다!', '와르르 떨어졌네!'], { pri: 0, again: 200 }), r);
  }
  land(v, top) { if (this.kids.length) { this.swv += (chance(.5) ? 1 : -1) * clamp(v / 1400, .1, 1); for (const k of this.kids) k.kv -= 4; if (v > 1500) this.crash(this.vx < 0 ? -1 : 1); } else if (v > 230) FX.dust(this.x, this.y, .3); }
  tick(dt) {
    super.tick(dt); if (this.tumT > 0) this.tumT -= dt; if (this.tipT > 0 && this.base) { this.tipT -= dt; const k = 1 - this.tipT / 1.15; if (this.tipT <= 0) { const d = this.tipD; this.detach(); this.vx = d * 230; this.vy = -90; this.vr = d * 5; this.lane = clamp(this.lane + 14, W.placeAt(this.x).band[0], W.placeAt(this.x).band[1]); S.play('whee', { x: this.x, v: .3, p: 1.3 }); const f = W.near(this.x, this.y, 600); if (f && !f.busy) f.laugh(); } else this.tr = Math.sin(this.tipT * 17) * .10 * (1 - k * .4) + this.tipD * k * k * k * .5; } else this.tr = 0;
    if (!this.base) this.stand(dt);
  }
  // 뿌리 블록이 탑 전체의 흔들림을 셈하고, 얹힌 순서대로 자리를 잡아 줘요
  stand(dt) {
    if (!this.kids.length) { this.sw = this.swv = this.ovx = this.fallD = 0; this.lay(this, 0, 0); return; } this.all(); const n = LIST.length; let T = 0; for (let i = 0; i < n; i++) T = Math.max(T, LIST[i].H + LIST[i].h); const k = clamp(120 - T * .13, 34, 110), ax = clamp((this.vx - (this.ovx || 0)), -260, 260); this.ovx = this.vx; if (this.fallD) this.swv += this.fallD * (1.1 + Math.abs(this.sw) * 60) * dt; else this.swv += (-this.sw * k - this.swv * 1.7 + (n > 3 ? Math.sin(W.t * 1.7 + this.x) * n * .03 : 0)) * dt; this.swv -= ax * .0021; this.sw += this.swv * dt;
    const lim = clamp(46 * 420 / (T * (T + 60)), .05, .55); if (this.fallD && Math.abs(this.sw) > lim) { this.crash(this.fallD); return; } this.sw = clamp(this.sw, -lim * 1.5, lim * 1.5); this.lay(this, 0, 0);
  }
  lay(r, H, D) {
    const h = this.h * this.k, M = H + h / 2; if (this !== r) { this.x = r.x + D + r.sw * M * (M + 60) / 420; this.y = r.y - H; this.rot = r.sw * (2 * M + 60) / 420 + this.tr; this.z = r.z + this.lv * .01; this.lane = r.lane; this.vx = r.vx; this.vy = 0; this.hide = r.hide; this.inW = r.inW; } else if (this.kids.length && !r.held) this.rot = r.sw * .12; this.H = H;
    const T = this.top, w = this.w * (this.peak ? .30 : .47); T.x0 = this.x - w; T.x1 = this.x + w; T.y = r.y - H - h + 3; T.z = this.z + .004; T.vx = r.vx; T.off = r.held || !!r.slot || r.hide || !!r.inW; for (const q of this.kids) q.lay(r, H + h - 3, D + q.dx);
  }
  paint(R) { const k = this.k, m = this.mag, n = this.root === this && !this.kids.length ? 0 : 1; R.spr(this.tx, this.x, this.y - this.h / 2 * k, this.w * (2 - k), this.h * k, { rot: this.rot }); if (m && this.held) FX.icon(K.glow, m.x, m.y, this.w * 1.1, INK.lemon, .55 + .25 * Math.sin(W.t * 14), 0, true, .28); }
}

// ================= 공 =================
// 잘 구르고 잘 튀고, 던지면 친구가 머리로 받아 다른 친구에게 넘겨줘요
class Ball extends Toy {
  constructor(o) { super({ roll: true, bounce: .74, wt: .3, snd: 'hop', raise: 30, slop: 5, wallB: .86, ...o }); this.sized = true; this.r = this.w * .47; this.r0 = this.r; this.ral = 0; this.who = null; this.wT = 0; this.kT = 5; this.kn = 0; this.to = null; this.dr = 0; this.mT = -9; this.dT = 0; }
  dragStart(p) { super.dragStart(p); this.dT = 0; this.ral = this.kn = 0; this.who = null; this.lose(); this.kT = rnd(4, 7); }
  // 받기로 한 친구가 더는 공만 쳐다보지 않게
  lose() { const o = this.to; if (o && o.f.lookAt === this) o.f.lookAt = null; this.to = null; }
  free() { super.free(); this.lose(); }
  // 유주가 만진 지 얼마 안 됐으면 또렷하게, 친구끼리 저절로 놀 때는 작게
  get ld() { return W.t - this.mT < 14 ? 1 : .3; }
  onDrop(p) { this.mT = W.t; if (Math.hypot(this.vx, this.vy) < 420) { const f = W.friendAt(this.x, this.y - this.h / 2); if (f && f.mode !== 'held') { p.rub = true; this.kn = 0; this.head(f, clamp(this.x - f.s.cx, -40, 40), -f.h * .5, 340); return true; } } else { S.play('whoosh', { x: this.x, v: .35, p: 1.2 }); this.kn = 0; const f = W.near(this.x + this.vx * .4, this.y, 600); if (f) f.lookAt = this, W.after(1.6, () => { if (f.lookAt === this) f.lookAt = null; }, f); } return false; }
  tap(p) { this.mT = W.t; this.dT = 0; this.dr = W.t - (this.drT || -9) < 1.1 ? Math.min(7, this.dr + 1) : 0; this.drT = W.t; this.vy = -(560 + this.dr * 75); this.vx += clamp((this.x - p.x) * 5, -160, 160); this.vr += rnd(-3, 3); this.on = false; this.sleep = 0; this.kv -= 7; thunk(.9, 1 + this.dr * .06); pno(nt(this.dr + 1), .16); FX.ring(this.x, this.y - this.h / 2, 90, [1, 1, 1], .3, .5); this.kT = rnd(4, 7); }
  land(v) { thunk(clamp(v / 1200, .15, .8) * this.ld, .94); if (v > 420) FX.dust(this.x, this.y, .35); this.kv -= clamp(v * .004, 0, 4); }
  tick(dt) {
    super.tick(dt); if (this.k < .78) { this.k = .78; if (this.kv < 0) this.kv *= .4; } if (this.held || this.slot || this.by || this.hide) { this.ral = 0; return; } const top = this.y - this.h; if (top < 6 && this.vy < 0) { this.y = this.h + 6; this.vy *= -.6; thunk(.4); } this.wT -= dt; const cx = this.x, cy = this.y - this.h / 2, sp = Math.hypot(this.vx, this.vy), to = this.to; if (to) { to.t -= dt; const f = to.f; if (f.dead || f.mode === 'held' || to.t < -.5) { if (f.lookAt === this) f.lookAt = null; this.to = null; } else if (to.t < .24 && !to.j) { to.j = 1; if (f.mode === 'free' && !f.air) f.hop(clamp(cx - f.s.cx, -70, 70), .7); } }
    if (sp > 90) { if (this.dT < W.t) for (const f of W.friends) { if (f.hide || f.mode === 'glass' || this.who === f && this.wT > 0) continue; const s = f.s, dx = cx - s.cx, dy = cy - s.cy; if (Math.abs(dx) > f.w || Math.abs(dy) > f.h) continue; const rx = f.w * .37 + this.r, ry = f.h * .43 + this.r, q = Math.hypot(dx / rx, dy / ry); if (q < 1 && (this.vx - s.vcx) * dx + (this.vy - s.vcy) * dy < 0) { this.head(f, dx, dy, sp); break; } }
      for (const t of toys) if (t !== this && !t.held && !t.by && !t.hide && (t instanceof Block || t instanceof Drum) && Math.abs(t.x - cx) < t.w / 2 + this.r * .8 && cy > t.y - t.h - 6 && cy < t.y + 10) { const d = Math.sign(t.x - cx) || 1; if (Math.sign(this.vx) !== d || Math.abs(this.vx) < 60) continue; if (t instanceof Drum) t.beat(cx, clamp(sp / 900, .3, 1)); else if (sp > 460 && W.t - this.mT < 3) t.root.crash(d, 1.1); else { t.root.swv += d * sp * .0012; t.shove && !t.base && t.shove(0, this.vx * .4); t.kv -= 3; S.play('wood', { x: cx, v: .4 }); } this.vx *= -.5; } }
    // 가만히 있으면 가까운 친구가 다가와 뻥 차요
    else if (this.on && !this.inW && !this.soul && (this.kT -= dt) < 0) { this.kT = rnd(5, 9); if (this.kn > 2) return; const f = W.near(cx, cy, 520); if (f && !f.busy && !f.act && !f.by && W.seen(cx, -60)) { const d = f.x < cx ? -1 : 1; f.lookAt = this; W.after(4, () => { if (f.lookAt === this && !this.to) f.lookAt = null; }, f); f.walk(cx + d * (f.w * .4 + this.r), () => { f.lookAt = null; if (this.held || Math.abs(this.x - f.x) > f.w + 60) return; f.hop(-d * 40, .8); f.s.wobble(d * 200); W.after(.16, () => { if (this.held || this.slot || Math.abs(this.x - f.x) > f.w + 80) return; this.kn++; this.who = f; this.wT = .5; this.pass(f, true); }, this); }, clamp(this.lane - 6, W.placeAt(cx).band[0], W.placeAt(cx).band[1])); } }
  }
  // 친구 몸에 맞았어요: 머리로 톡 받아 넘겨요
  head(f, dx, dy, sp) {
    const s = f.s; if (f.lookAt === this) f.lookAt = null; this.lose(); this.who = f; this.wT = .42; const px = s.cx + dx * .6, py = s.cy + dy * .6; s.poke(px, py, clamp(sp * .6, 180, 640)); this.kv = Math.max(this.kv - 6, -9); this.sleep = 0; this.on = false; FX.add({ k: K.bang, x: px, y: py, s0: 20, s1: 84, life: .2, c: [1, .95, .6], a: .9 }); thunk(clamp(sp / 900, .35, .9) * this.ld, 1.15); if (f.mode === 'sleep') { if (sp > 380) { f.wake(true); f.say('어라? 누가 만졌지?', { again: 20 }); } this.vx = Math.sign(dx || 1) * 180; this.vy = -360; return; }
    if (f.mode === 'held') { this.vx = s.vcx * 1.1 + Math.sign(dx || 1) * 220; this.vy = Math.min(-420, s.vcy * 1.1 - 300); f.laugh(); return; } this.ral++; pno(nt(this.ral), .2 * this.ld); FX.stars(px, py - 10, Math.min(8, 2 + this.ral), { sp: 260, s: 18 }); f.shut = .22; if (!f.busy && !f.air) f.s.push(0, -170); if (this.ral % 3 === 1) f.laugh(this.ral > 3); if (this.ral === 5 || this.ral === 10 || this.ral === 15) { S.play('yay', { x: f.x, v: .7 * this.ld }); FX.confetti(this.x, this.y - 120, 18); for (const o of W.friends) if (o !== f && !o.busy && W.seen(o.x, 0)) W.after(rnd(.3), () => { o.hop(0, 1.2); o.laugh(true); }, o); } this.pass(f);
  }
  // 다른 친구 머리로 넘겨주기. 받을 친구가 없으면 위로 다시 통
  pass(f, kick) {
    // 열다섯 번 넘겼으면 이제 그만: 옆으로 톡 떨어져 쉬어요
    if (this.ral > 14) { this.ral = 0; this.kn = 3; this.dT = W.t + 6; this.vx = Math.sign(W.cam.x + W.vw / 2 - this.x || 1) * 260; this.vy = -420; this.on = false; this.sleep = 0; return; }
    const x = this.x, y = this.y - this.h / 2; let to = null, bd = 1e9; for (const o of W.friends) { if (o === f || o.hide || o.mode === 'held' || o.mode === 'glass' || o.mode === 'sleep' && chance(.7) || !W.seen(o.x, -50)) continue; const d = Math.abs(o.s.cx - x); if (d > 760 || d < 90) continue; const e = d + rnd(200); if (e < bd) { bd = e; to = o; } }
    if (to) { const tx = to.s.cx, ty = to.s.cy - to.h * .42 - this.r, T = clamp(.62 + Math.abs(tx - x) / 1500, .66, 1.05); this.vx = (tx - x) / T; this.vy = (ty - y) / T - G * T / 2; if (this.vy < -1250) this.vy = -1250; this.to = { f: to, t: T, j: 0 }; to.lookAt = this; } else { const c = W.cam.x + W.vw / 2; this.vx = kick ? Math.sign(c - x || 1) * rnd(280, 460) : clamp(c - x, -1, 1) * rnd(40, 120); this.vy = -rnd(720, 940); } this.on = false; this.sleep = 0; this.vr = this.vx / this.r;
  }
  paint(R) { const k = this.k; R.spr(this.tx, this.x, this.y - this.h / 2 * k, this.w * (2 - k), this.h * k, { rot: this.rot }); }
}

// ================= 손전등 =================
// 손을 움직이는 쪽으로 빛이 따라 돌아요. 톡하면 빛의 색과 모양이 바뀌고, 빛 속에 든 친구는 깜짝 웃다가 춤을 춰요
const darkAt = x => { const a = W.placeAt(x).amb; return clamp((1 - (a[0] + a[1] + a[2]) / 3) / .42, 0, 1); };   // 그 자리가 얼마나 어두운지(불을 켠 밤은 밝은 편)
const GOBO = [[[1, .84, .42], 'ball', 0], [[1, .46, .66], 'heart', .95], [[.45, .78, 1], 'star', 1.05], [[.50, .95, .50], 'leaf', 1], [[.80, .62, 1], 'snow', 1.05]]; let beamT = null; const CATS = new Set(['cat', 'tiger', 'lion', 'puppy', 'fox', 'raccoon']);
class Torch extends Toy {
  constructor(o) { super({ raise: 26, slop: 5, snd: 'tok', stiff: true, ...o }); this.sized = true; this.aim = this.aimTo = -.25; this.pw = 0; this.lit = false; this.hue = GOBO[+o.hue] ? +o.hue : 0; this.lp = { x: this.x + 300, y: this.y - 60, vx: 0 }; this.f = null; this.fT = 0; this.off = 0; this.tr = 0; this.tn = false; this.gT = 0; this.chT = 0; this.dm = 0; this.mix = GOBO[this.hue][0].slice(); }
  dragStart(p) { super.dragStart(p); if (!this.lit) { this.lit = true; S.play('click', { x: this.x, v: .8 }); this.aim = this.aimTo = this.x < W.cam.x + W.vw / 2 ? -.2 : Math.PI + .2; } this.off = 0; }
  onDrag(p, dt) { const v = Math.hypot(this.vx, this.vy); if (v > 190) this.aimTo = Math.atan2(this.vy, this.vx); }
  tap(p) { this.off = 0; if (!this.lit) { this.lit = true; S.play('click', { x: this.x, v: .8 }); this.aim = this.aimTo = Math.cos(this.aim) < 0 ? Math.PI : 0; } else { this.hue = (this.hue + 1) % GOBO.length; S.play('click', { x: this.x, v: .8, p: 1.1 }); } this.kv += 6; pno(nt(this.hue + 2), .2); FX.burst(K[GOBO[this.hue][1]] !== undefined ? K[GOBO[this.hue][1]] : K.star, this.lp.x, this.lp.y, 7, { sp: 260, s: 20, s1: 6, life: .6, c: GOBO[this.hue][0], z: 2 }); if (this.on && !this.by) { this.vy = -190; this.on = false; this.sleep = 0; } }
  // 바닥에 놓이면 화면 안쪽을 비추며 누워요
  land() { const u = (this.x - W.cam.x) / W.vw; this.aimTo = u > .68 || u > .32 && Math.cos(this.aim) < 0 ? Math.PI : 0; }
  taken(f) { f.s.wobble(120); }
  onDrop(p) { const f = W.friendAt(this.x, this.y - this.h / 2); if (f && f.mode !== 'sleep' && Math.hypot(this.vx, this.vy) < 700) { p.rub = true; this.hold1(f); return true; } return false; }
  hold1(f, quiet) { const h = handOf(f); this.give(f, h[0], h[1], { quiet }); this.by.d = h[0] > .5 ? 1 : -1; if (!quiet) { f.love(); S.play('pick', { x: f.x, v: .5 }); } }
  tick(dt) {
    super.tick(dt); const c = W.cam, D = 340, cx = this.x, cy = this.y - this.h / 2; if (!this.held && !this.by && (this.off += dt) > 45) this.lit = false; this.pw += ((this.lit && !this.slot && !this.hide ? 1 : 0) - this.pw) * Math.min(1, dt * 9); const g = GOBO[this.hue][0]; for (let i = 0; i < 3; i++) this.mix[i] += (g[i] - this.mix[i]) * Math.min(1, dt * 9);
    this.dm += ((this.held ? 1 : this.by && this.by.t < 12 ? .5 : 0) * this.pw - this.dm) * Math.min(1, dt * 5); if (this.by) { const b = this.by; this.aimTo = (b.d > 0 ? 0 : Math.PI) + Math.sin(W.t * .9) * .5 * b.d; } else if (this.held) { let X = clamp(cx + Math.cos(this.aimTo) * D, c.x + 120, c.x + W.vw - 120) - cx, Y = clamp(cy + Math.sin(this.aimTo) * D, 120, 700) - cy; if (Math.hypot(X, Y) < 170) { X = c.x + W.vw / 2 - cx; Y = 400 - cy; } this.aimTo = Math.atan2(Y, X); } 
    let d = this.aimTo - this.aim; d -= TAU * Math.round(d / TAU); this.aim += d * (1 - Math.exp(-dt * (this.held ? 8 : 10))); const flip = Math.cos(this.aim) >= 0; this.flip = flip; let r = flip ? this.aim : this.aim - Math.PI; r -= TAU * Math.round(r / TAU); this.holdRot = this.rot = r;
    const s = this.lp, k = 1 - Math.exp(-dt * 13), X = cx + Math.cos(this.aim) * D, Y = clamp(cy + Math.sin(this.aim) * D - (this.held || this.by ? 0 : 36), 70, 730), ox = s.x; s.x += (X - s.x) * k; s.y += (Y - s.y) * k; s.vx = (s.x - ox) / Math.max(dt, .004); if (this.pw < .3 || !W.seen(s.x, 80)) { this.lose(); return; } this.shine(dt, s);
  }
  lose() { const f = this.f; if (f) { if (f.lookAt === this.lp) f.lookAt = null; this.f = null; } }
  // 빛이 닿은 곳에서 일어나는 일
  shine(dt, s) {
    const nt1 = darkAt(s.x), live = this.held || this.by; if (live && (this.gT -= dt) < 0) { this.gT = .3; W.gaze = { x: s.x, y: s.y, t: W.t - .4 }; } this.tr += Math.abs(s.vx) * dt; if (nt1 > .4 && this.tr > 64) { this.tr = 0; if (this.held && (this.tn = !this.tn)) W.emit('shine', s.x, s.y); FX.add({ k: K.star, x: s.x + rnd(-70, 70), y: s.y + rnd(-70, 70), s0: 5, s1: rnd(14, 24), life: 2.4, fin: .12, fout: .5, r: rnd(6), c: this.mix.slice(), a: .85, z: 2 }); }
    let f = null, bd = 1; for (const o of W.friends) { if (o.hide || o.mode === 'glass' || this.by && this.by.f === o) continue; const d = Math.hypot((o.s.cx - s.x) / (o.w * .5 + 46), (o.s.cy - o.h * .1 - s.y) / (o.h * .5 + 40)); if (d < bd) { bd = d; f = o; } }
    if (f !== this.f) { this.lose(); this.f = f; this.fT = 0; if (f && live) { f.shut = .3; if (f.mode !== 'sleep') { W.after(.32, () => { if (this.f !== f) return; f.gape(.5, 1.5); f.joy = 1; this.glint(f); if (nt1 > .35 && !(f.liT > W.t)) { f.liT = W.t + 9; f.s.squash(-260); f.say(['깜짝이야, 히히!', '히히!'], { again: 14 }) || f.laugh(true); } else f.laugh(); }, f); } } }
    if (f && live) { this.fT += dt; const n = Math.floor(this.fT * 1.9); if (f.mode === 'sleep') { if (n !== this.fn) { f.s.wobble(n % 2 ? 90 : -90); f.s.squash(40); } if (this.fT > 2.4) { f.wake(); this.fT = 0; } }
      else if (this.fT > 1.5 && n !== this.fn) { f.act = null; f.tNext = 2; f.calm = W.t + 3; f.s.wobble(n % 2 ? 300 : -300); f.s.squash(190); pno(nt([0, 2, 4, 2, 5, 4, 2, 4][n % 8]), .09); FX.add({ k: chance(.5) ? K.note : K.star, x: f.s.cx + rnd(-60, 60), y: f.headY - 10, vy: -110, vx: rnd(-40, 40), s0: 12, s1: 30, life: .9, c: this.mix.slice(), z: 2, fout: .4 }); if (f.mode === 'free' && !f.air) { if (n % 8 === 7) { f.launch(0, -840, chance(.5) ? 9 : -9); f.laugh(true); S.play('whee', { x: f.x, v: .35, p: f.low }); } else if (n % 2) f.hop(0, .7); } } this.fn = n; }
    // 고양이 친구들은 빛을 쫓아가요
    if (live && s.y > 400 && (this.chT -= dt) < 0) { this.chT = .5; for (const o of W.friends) if (CATS.has(o.id) && o !== f && !o.busy && !o.air && W.seen(o.x, 100) && Math.abs(o.x - s.x) < 900 && Math.abs(o.x - s.x) > o.w * .5) { o.calm = W.t + 3; o.walk(s.x, q => { q.hop(clamp(s.x - q.x, -90, 90), 1); q.laugh(); }); break; } }
  }
  // 눈이 반짝
  glint(f) { const E = f.m.eyes; if (!E || f.curled) return; for (const e of E) { f.s.at(e[0], e[1], P2); FX.add({ k: K.star, x: P2.x + 4, y: P2.y - 4, s0: 6, s1: 34, life: .45, c: [1, 1, .92], a: 1, vr: 3, z: 2 }); } }
  draw(R) { if (this.pw > .05 && darkAt(this.x) > .12) { const s = this.lp, m = this.mix, p = this.pw * darkAt(this.x); W.light(s.x, s.y, 250, m, .95 * p); W.light(lerp(this.x, s.x, .5), lerp(this.y - this.h / 2, s.y, .5), 150, m, .34 * p); W.light(this.x, this.y - this.h / 2, 120, m, .4 * p); } super.draw(R); }
  // 밝은 방에서는 들고 있는 동안 둘레가 살짝 어스름해져서 빛이 또렷해요
  dusk(R, s, a) { const n = 36, c0 = col(.12, .11, .36, 0), c1 = col(.12, .11, .36, a); R.use(R.white); R.room(n * 3, n * 12); const b = R.nv, I = R.idx; for (let i = 0; i < n; i++) { const t = i / n * TAU, c = Math.cos(t), q = Math.sin(t); R.v(s.x + c * 92, s.y + q * 92, .5, .5, c0); R.v(s.x + c * 185, s.y + q * 185, .5, .5, c1); R.v(s.x + c * 2600, s.y + q * 2600, .5, .5, c1); } let k = R.ni; for (let i = 0; i < n; i++) { const p = b + i * 3, q = b + (i + 1) % n * 3; for (let j = 0; j < 2; j++) { I[k++] = p + j; I[k++] = p + j + 1; I[k++] = q + j + 1; I[k++] = p + j; I[k++] = q + j + 1; I[k++] = q + j; } } R.ni = k; }
  over(R) {
    if (this.pw < .05 || this.hide) return; if (!beamT) beamT = cv(128, 64, g => { const d = g.createImageData(128, 64); for (let j = 0; j < 64; j++) for (let i = 0; i < 128; i++) { const u = i / 127, v = Math.abs(j / 31.5 - 1), a = Math.pow(1 - u, 1.25) * Math.pow(Math.max(0, 1 - v * v), .8), k = (j * 128 + i) * 4; d.data[k] = d.data[k + 1] = d.data[k + 2] = 255; d.data[k + 3] = a * 255; } g.putImageData(d, 0, 0); }); if (!beamT.ready) return;
    const s = this.lp, m = this.mix, dk0 = darkAt(s.x), dim = .40 * (1 - dk0) * this.dm, dk = Math.max(dk0, dim * 1.6), a = this.pw * (1 + Math.sin(W.t * 11) * .02), br = (1 - dk) * a, bt = (1 - dk0) * a; if (dim > .02) this.dusk(R, s, dim); const c = Math.cos(this.aim), q = Math.sin(this.aim), x = this.x + c * this.w * .44, y = this.y - this.h / 2 + q * this.w * .44, dx = s.x - x, dy = s.y - y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, w0 = this.h * .36, w1 = 112;
    for (let i = 0; i < 5; i++) { const k = i / 4, w = lerp(w0, w1, k), X = x + dx * k * 1.05, Y = y + dy * k * 1.05; PT[i * 2] = X + nx * w; PT[i * 2 + 1] = Y + ny * w; PB[i * 2] = X - nx * w; PB[i * 2 + 1] = Y - ny * w; } const cc = col(m[0], m[1], m[2], lerp(.10, .30, dk) * a, true); R.strip(beamT, PT, PB, 5, cc, cc); if (br > .05) { const c1 = col(m[0], m[1], m[2], .42 * br); R.strip(beamT, PT, PB, 5, c1, c1); }
    // 밝은 곳에서는 색 동그라미로, 어두운 곳에서는 환한 빛으로 보여요
    const g = GOBO[this.hue], k = g[2] ? K[g[1]] : K.dot, z = g[2] ? 200 * g[2] : 224, r = g[2] ? Math.sin(W.t * 1.2) * .12 : 0; if (bt > .05) { const q = g[2] ? .42 : .30; FX.icon(k, s.x, s.y, z * 1.08, m, q * bt, r); FX.icon(k, s.x, s.y, z * .84, m, q * .8 * bt, r); } FX.icon(K.glow, s.x, s.y, 330, m, .16 * dk * a, 0, true); FX.icon(k, s.x, s.y, z, m, lerp(.05, .24, dk) * a, r, true); FX.icon(k, s.x, s.y, z * .74, m, lerp(.03, .12, dk) * a, r, true); FX.icon(K.glow, x, y, 84, INK.cream, lerp(.35, .7, dk) * a, 0, true);
  }
  free() { super.free(); this.lose(); }
}

// ================= 악기 =================
// 손가락이 몸 위에 있는 동안은 연주, 몸 밖으로 끌고 나가면 들려요(북·피아노)
class Keys extends Toy {
  canDrag(p) { return !(p.key >= 0); }
  // 연주하던 손가락이 몸 밖으로 나가면 그때부터 들기
  leaveTo(p) { const m = 58; if (Math.abs(p.x - this.x) < this.w / 2 + m && p.y > this.y - this.h - m && p.y < this.y + m) return false; p.mode = 'drag'; p.key = -1; this.ptr = p; this.dragStart(p); return true; }
}
// 북: 어디를 두드려도 둥! 떨어지는 친구와 물건은 북 위에서 통통 튀어요
class Drum extends Keys {
  constructor(o) { super({ wt: .7, bounce: .18, slop: 13, snd: 'thud', stiff: true, raise: 34, ...o }); this.sized = true; this.dip = 0; this.dx = 0; this.top = W.top({ own: this, x0: 0, x1: 0, y: 0, z: this.z, off: true, live: true, tol: 20, hit: (t, v) => this.toss(t, v) }); this.roll1 = 0; }
  free() { super.free(); W.untop(this.top); }
  onSkin(x, y) { const X = (x - this.x) / this.w, Y = (this.y - y) / this.h; return Math.abs(X) < .56 && Y > .60 && Y < 1.22; }
  down(p) { p.key = this.onSkin(p.x, p.y) && !this.held ? 1 : -1; if (p.key > 0) { this.beat(p.x, 1); p.lx1 = p.x; p.ly1 = p.y; } else { this.boing(-4); S.play('grab', { x: this.x, v: .3 }); } }
  tap(p) { if (p.key > 0) return; this.beat(this.x, .7); if (this.on) { this.vy = -210; this.on = false; this.sleep = 0; } }
  beat(x, k = 1) { const u = clamp((x - this.x) / this.w, -.5, .5), i = Math.min(4, (u + .5) * 5 | 0), f = [98, 110, 130.8, 146.8, 164.8][i]; bongo(f, .55 * k); hiss(.16 * k, 900, .06, .7); S.play('thud', { x: this.x, v: .28 * k, p: 1.2 + i * .1 }); this.dip = Math.min(1.3, this.dip + .8 * k); this.dx = u * .7; this.kv -= 6 * k; FX.ring(x, this.y - this.h * .85, 90 * (.6 + k * .5), [1, .97, .8], .28, .7); notes(x, this.y - this.h, k > .5 ? 2 : 1, HUE[(i * 2 + (Math.random() * 2 | 0)) % 7]); band.hit(this.x, k); if (k > .8 && this.on && chance(.3)) W.shake(1.5); }
  toss(t, v) { this.beat(t.isFriend ? t.s.cx : t.x, clamp(v / 850, .3, 1.3)); if (t.isFriend) { this.nT = W.t - (this.tT || -9) < 1.6 ? (this.nT || 0) + 1 : 1; this.tT = W.t; if (this.nT > 7) { this.nT = 0; return; } t.s.setV(t.s.vcx * .4 + clamp((this.x - t.s.cx) * 2.2, -120, 120), -clamp(v * .86, 420, 1080)); t.s.squash(-260); t.flew = true; t.calm = W.t + 3; if (this.nT % 2) S.play('boing', { x: this.x, v: .35, p: t.low }); } else { t.vy = -clamp(v * .74, 160, 900); t.on = false; t.rest = null; t.sleep = 0; } }
  tick(dt) {
    super.tick(dt); this.dip *= Math.exp(-9 * dt); const T = this.top, h = this.h * this.k; T.x0 = this.x - this.w * .44; T.x1 = this.x + this.w * .44; T.y = this.y - h * .87; T.z = this.z; T.vx = this.vx; T.off = this.held || !!this.slot || !!this.by || !!this.inW || this.hide;
    for (const p of W.ptr.values()) if (p.thing === this && p.key > 0 && p.mode === 'swipe') { if (this.leaveTo(p)) break; if (this.onSkin(p.x, p.y) && Math.hypot(p.x - p.lx1, p.y - p.ly1) > 30) { p.lx1 = p.x; p.ly1 = p.y; this.roll1 = (this.roll1 + 1) % 4; this.beat(p.x, this.roll1 ? .35 : .55); } }
  }
  paint(R) { const k = this.k, w = this.w * (2 - k), h = this.h * k, y = this.y - h; R.spr(this.tx, this.x, y + h / 2, w, h, { rot: this.rot }); if (this.dip > .03 && !this.held) { const d = this.dip, X = this.x + this.dx * w * .5, Y = y + h * .155; FX.icon(K.dot, X, Y, w * .62, INK.skin, .34 * d, 0, false, .30); for (let i = 0; i < 2; i++) FX.icon(K.ring, X, Y, w * (.26 + i * .24 + (1 - Math.min(1, d)) * .30), INK.white, .8 * d, 0, false, .30); } }
}
// 피아노: 도레미솔라, 어디를 쳐도 어울려요. 쓸면 드르륵
const KU = i => .0915 + i * .1168;
class Piano extends Keys {
  constructor(o) { super({ wt: .9, bounce: .12, slop: 13, snd: 'thud', stiff: true, raise: 34, ...o }); this.sized = true; this.kd = new Float32Array(7); this.top = W.top({ own: this, x0: 0, x1: 0, y: 0, z: this.z, off: true, live: true, tol: 20, hit: (t, v) => this.plop(t, v) }); }
  free() { super.free(); W.untop(this.top); }
  keyAt(x, y) { const u = (x - this.x) / this.w + .5, v = 1 - (this.y - y) / this.h; return v > .40 && v < .84 && u > .05 && u < .95 ? clamp((u - .0915) / .1168 | 0, 0, 6) : -1; }
  down(p) { p.key = this.held ? -1 : this.keyAt(p.x, p.y); if (p.key >= 0) this.press(p.key, 1); else { this.boing(-4); S.play('grab', { x: this.x, v: .3 }); } p.k0 = p.k1 = p.key; }
  press(i, k = 1) { this.kd[i] = 1; pno(nt(i), .30 * k); this.kv -= 1.6 * k; const x = this.x + (KU(i) + .058 - .5) * this.w; notes(x, this.y - this.h * .62, 1, HUE[i]); band.hit(this.x, .8 * k); }
  tap(p) { if (p.k0 >= 0) return; for (let i = 0; i < 5; i++) W.after(i * .07, () => this.press(i + (i > 2 ? 1 : 0), .7), this); this.kv += 6; }
  plop(t, v) { if (v < 180) return; const c = pick([[0, 2, 4], [1, 3, 5], [2, 4, 6]]); for (const i of c) this.press(i, clamp(v / 900, .3, 1)); this.kv -= 4; if (t.isFriend) { t.s.push(0, -260); W.after(.2, () => t.laugh(), t); } }
  tick(dt) {
    super.tick(dt); for (let i = 0; i < 7; i++) this.kd[i] = Math.max(0, this.kd[i] - dt * 4); const T = this.top, h = this.h * this.k; T.x0 = this.x - this.w * .36; T.x1 = this.x + this.w * .36; T.y = this.y - h * .94; T.z = this.z; T.vx = this.vx; T.off = this.held || !!this.slot || !!this.by || !!this.inW || this.hide;
    for (const p of W.ptr.values()) if (p.thing === this && p.k0 >= 0 && p.mode !== 'drag') { if (p.mode === 'swipe' && this.leaveTo(p)) break; const k = this.keyAt(p.x, p.y); if (k >= 0) { if (k !== p.k1) this.press(k, .75); this.kd[k] = Math.max(this.kd[k], .8); } p.k1 = k; }
  }
  paint(R) { const k = this.k, w = this.w * (2 - k), h = this.h * k, x0 = this.x - w / 2, y0 = this.y - h; R.spr(this.tx, this.x, y0 + h / 2, w, h, { rot: this.rot }); if (this.held) return; for (let i = 0; i < 7; i++) { const d = this.kd[i]; if (d < .03) continue; const l = i ? 0 : .012, r = i < 6 ? 0 : .012, u = KU(i) + l, m = .1168 - l - r, c = HUE[i], q = Math.min(1, d * 1.4), X = x0 + (u + m / 2) * w, Y = y0 + h * .605; R.spr(this.tx, X, Y + 5 * q, w * m, h * .27, { uv: [u, .47, u + m, .74], c: col(lerp(1, c[0], .75 * q), lerp(1, c[1], .75 * q), lerp(1, c[2], .75 * q), 1) }); FX.icon(K.glow, X, Y, w * .30, c, .35 * d, 0, true); } }
}
// 마라카스: 흔드는 빠르기대로 찰찰. 친구에게 주면 친구가 흔들어요
class Maracas extends Toy {
  constructor(o) { super({ slop: 5, snd: 'tok', raise: 34, ...o }); this.sized = true; this.a = [0, 0]; this.av = [0, 0]; this.lx = this.ly = 0; this.pa = 0; this.cT = 0; this.auto = 0; this.bt = -1; }
  chk(v, along) { if (this.cT > 0) return; this.cT = .065; hiss(.55 * v, 7000, .07 + .06 * v, .9); hiss(.22 * v, 4100, .05, 1.4, .012); this.kv += rnd(-3, 3) * v; for (let i = 0; i < 2; i++) this.av[i] += (chance(.5) ? 1 : -1) * 9 * v; if (!along) band.hit(this.x, .5 * v); const y = this.y - this.h * .74; for (const s of [-1, 1]) if (chance(.4 + v * .5)) FX.add({ k: K.dot, x: this.x + s * this.w * .25 + rnd(-14, 14), y, vx: rnd(-190, 190), vy: rnd(-230, -60), g: 600, s0: 10, s1: 4, life: .4, c: pick(HUE), z: 2 }); if (v > .6 && chance(.35)) notes(this.x, y - 20, 1); }
  tap(p) { super.tap(p); for (const d of [0, .11, .2]) W.after(d, () => { this.cT = 0; this.chk(.7); }, this); }
  onDrop(p) { const f = W.friendAt(this.x, this.y - this.h / 2); if (!f || f.mode === 'sleep' || Math.hypot(this.vx, this.vy) > 750) return false; p.rub = true; this.hold1(f); this.auto = 6; f.laugh(true); return true; }
  // 두 손에 하나씩(붙어 있던 눈은 톡 떨어져요. 두 개로 나뉘니까)
  hold1(f, quiet) { for (const s of stuck.slice()) if (s.to.t === this) s.fall(); this.give(f, .5, .55, { quiet }); }
  side(i, o) { const f = this.by.f, h = handOf(f), u = Math.max(.80, Math.abs(h[0] - .5) + .5); return spot(f, i ? u : 1 - u, clamp(h[1], .5, .7), o); }
  hit(x, y) { if (!this.by) return super.hit(x, y); for (let i = 0; i < 2; i++) { this.side(i, P2); if (Math.hypot(x - P2.x - (i ? 22 : -22), y - P2.y + 34) < 52) return true; } return false; }
  tick(dt) {
    super.tick(dt); this.cT -= dt; const v = Math.hypot(this.vx, this.vy); if (this.held) { const dot = this.vx * this.lx + this.vy * this.ly; this.pa += v * dt; if (v > 210 && dot < 0) { this.chk(clamp(v / 1300, .3, 1)); this.pa = 0; } else if (this.pa > 74) { this.pa = 0; this.chk(clamp(v / 2600, .12, .4)); } } const k = Math.min(1, dt * 14); this.lx += (this.vx - this.lx) * k; this.ly += (this.vy - this.ly) * k;
    if (this.by) { const f = this.by.f; this.auto -= dt; if (band.on) this.auto = Math.max(this.auto, .6); if (this.auto > 0 && f.mode !== 'sleep') { const b = Math.floor((band.on ? band.ph : W.t * 1.87) * 2); if (b !== this.bt) { this.bt = b; this.chk(b % 2 ? .45 : .8, this.auto <= .6); f.s.wobble(b % 2 ? 190 : -190); if (b % 4 === 0) f.s.squash(200); if (b % 16 === 9) f.gape(.4, 1.5); } } else if (chance(dt * .08)) this.auto = 3; }
    for (let i = 0; i < 2; i++) { this.av[i] += (-this.a[i] * 260 - clamp(this.vx * .012, -14, 14) * (i ? 1 : .8)) * dt; this.av[i] *= Math.exp(-7 * dt); this.a[i] = clamp(this.a[i] + this.av[i] * dt, -.7, .7); }
  }
  paint(R) { const k = this.k, h = this.h * k, w = this.w * (2 - k), c = Math.cos(this.rot), n = Math.sin(this.rot); for (let i = 0; i < 2; i++) { if (this.by) { this.side(i, P2); R.spr(this.tx, P2.x, P2.y, w / 2, h, { uv: [i * .5, 0, i * .5 + .5, 1], ay: .80, rot: this.by.f.s.a + this.a[i] * 1.2 + (i ? .62 : -.62) }); continue; } const X = (i ? .25 : -.25) * w, Y = h * .32; R.spr(this.tx, this.x + X * c - Y * n, this.y - h / 2 + X * n + Y * c, w / 2, h, { uv: [i * .5, 0, i * .5 + .5, 1], ay: .82, rot: this.rot + this.a[i] + (i ? .10 : -.10) }); } }
}
// 나팔: 친구 입에 대면 뿌우. 손가락을 올리면 높은 소리, 내리면 낮은 소리
const lipOf = f => f.curled ? f.an.m : f.m.mouth || f.an.m, TUNE = [[0, .13], [2, .13], [4, .13], [5, .30], [4, .14], [5, .55]];
class Horn extends Toy {
  constructor(o) { super({ slop: 5, snd: 'pan', raise: 32, ...o }); this.sized = true; this.at = null; this.dir = 1; this.nt = -1; this.nT = 0; this.i = 4; this.up = 0; this.tn = null; this.tT = 0; this.bl = 0; }
  // 종 모양 끝이 어디인지
  bell(o) { const c = Math.cos(this.rot), n = Math.sin(this.rot), X = this.dir * this.w * .47, Y = -this.h * .04; o.x = this.x + X * c - Y * n; o.y = this.y - this.h / 2 + X * n + Y * c; return o; }
  toot(i, len = .26, f) {
    i = clamp(i, 0, 9); brass(nt(i), len, .17); if (f && i < 2) S.play('toot', { x: this.x, v: .18, p: 1.6 }); this.bl = 1; this.kv += 5; this.bell(P2); const x = P2.x, y = P2.y; FX.ring(x, y, 84, [1, .95, .6], .3, .8); notes(x + this.dir * 14, y, 1, HUE[i % 7]); band.hit(this.x, .9); W.emit('blow', x, y, this.dir, .3, f || null); if (!f) return; f.s.squash(-130); f.s.wobble(-this.dir * 90); this.pf = len + .05; f.shut = Math.max(f.shut || 0, i > 6 ? .25 : 0);
    for (const o of W.friends) { const d = (o.s.cx - x) * this.dir; if (o !== f && d > 0 && d < 330 && Math.abs(o.s.cy - y) < o.h * .7) { o.s.push(this.dir * 70, 0); o.s.wobble(this.dir * 200); o.shut = .2; if (!(o.hT > W.t)) { o.hT = W.t + 5; o.laugh(); } } }
  }
  dragging(p, dt) {
    let f = this.at; if (!f) {
      super.dragging(p, dt); const c = Math.cos(this.rot), n = Math.sin(this.rot); let b = null, bd = 74; const X = -this.dir * this.w * .5, Y = -this.h * .17, mx = this.x + X * c - Y * n, my = this.y - this.h / 2 + X * n + Y * c; for (const o of W.friends) { if (o.hide || o.mode === 'glass' || o.mode === 'held') continue; const m = lipOf(o); o.s.at(m[0], m[1], P1); const d = Math.min(Math.hypot(P1.x - mx, P1.y - my), Math.hypot(P1.x - this.x, P1.y - this.y + this.h / 2) * .8); if (d < bd) { bd = d; b = o; }
        if (d < 210 && o.mode !== 'sleep') { o.want1 = Math.max(o.want1 || 0, 1.25); o.lookAt = null; } } if (!b) return; f = this.at = b; if (f.mode === 'sleep') f.wake(true); this.nT = 0; S.play('tap', { x: this.x, v: .5, p: 1.4 }); }
    const m = lipOf(f); f.s.at(m[0], m[1], P1); if (f.dead || f.mode === 'held' || Math.hypot(p.x - P1.x, (p.y - P1.y) * .8) > 250) { this.at = null; this.gx = this.gy = 0; this.lift = 1; if (!f.dead) f.laugh(); return; } this.mouthTo(f, p.x - P1.x, dt); f.calm = W.t + 5; f.act = null; f.tNext = 2; const i = clamp(Math.round(4 + (P1.y + 40 - p.y) / 34), 0, 9); this.up += ((i - 4) * .07 - this.up) * Math.min(1, dt * 12); this.nT -= dt; if (i !== this.i && this.nT < .12 || this.nT < 0) { this.i = i; this.nT = .30; this.toot(i, .24, f); } this.z = 5000;
  }
  // 입에 물려 두기: 입 대는 곳이 늘 친구 입에
  mouthTo(f, dx, dt) { if (dt === undefined || Math.abs(dx) > 26) this.dir = dx < 0 ? -1 : 1; const m = lipOf(f); f.s.at(m[0], m[1], P1); const r = -this.dir * this.up + (f.s.a || 0), c = Math.cos(r), n = Math.sin(r), X = this.dir * this.w * .47, Y = this.h * .17; const k = dt === undefined ? 1 : 1 - Math.exp(-dt * 30); this.rot = r; this.x += (P1.x + X * c - Y * n - this.x) * k; this.y += (P1.y + 5 + X * n + Y * c + this.h / 2 - this.y) * k; this.flip = this.dir < 0; }
  onDrop(p) { const f = this.at; this.at = null; if (!f) return false; p.rub = true; const m = lipOf(f), u = f.curled ? .5 : m[0], v = f.curled ? .5 : m[1]; this.give(f, u, v, { loose: true }); this.play1(); return true; }
  play1() { if (this.tn && this.tn.i < TUNE.length) return; this.tn = { i: 0, t: .12, k: Math.random() * 3 | 0 }; }
  taken(f) { f.laugh(); }
  free() { super.free(); if (this.pF) { this.pF.puffC = 0; this.pF = null; } }
  tap(p) { if (this.by) { this.play1(); this.kv += 6; return; } this.tT = W.t - (this.lT || -9) < 1.4 ? (this.tT + 1) % 8 : 0; this.lT = W.t; this.toot(this.tT + 2, .2); this.kv += 6; if (this.on) { this.vy = -260; this.on = false; this.sleep = 0; } }
  tick(dt) {
    super.tick(dt); this.bl *= Math.exp(-9 * dt); if (!this.by && !this.at) this.up *= Math.exp(-6 * dt); const f = this.by ? this.by.f : this.at; if (this.pF && this.pF !== f) this.pF.puffC = 0; if (this.pf > 0) { this.pf -= dt; if (f) f.puffC = .07; if (this.pf <= 0 && f) f.puffC = 0; this.pF = f; } else if (this.pF) { this.pF.puffC = 0; this.pF = null; } if (!this.by) return; this.mouthTo(f, this.dir * 99); const q = this.tn;
    if (q && q.i < TUNE.length && f.mode !== 'sleep') { if ((q.t -= dt) < 0) { const [i, l] = TUNE[q.i++]; this.up = i * .05; this.toot(i + q.k, l, f); q.t = l + .06; if (q.i === TUNE.length) W.after(.7, () => f.laugh(true), f); } } else if (band.on && f.mode !== 'sleep') { const b = Math.floor(band.ph); if (b !== this.bt) { this.bt = b; if (b % 2 && chance(.7)) this.toot(pick([2, 4, 5, 7]), .2, f); } this.up *= Math.exp(-3 * dt); } else this.up *= Math.exp(-3 * dt);
  }
  paint(R) { const k = this.k, b = 1 + this.bl * .06; R.spr(this.tx, this.x, this.y - this.h / 2 * k, this.w * (this.dir < 0 ? -1 : 1) * (2 - k) * b, this.h * k * b, { rot: this.rot }); }
}

// ================= 곰인형 =================
// 누르면 삑! 친구에게 주면 꼭 안고 다녀요(웃는 입은 가리지 않게). 자는 친구 곁에 두면 스스로 폴짝 다가가 안겨요
const lipV = f => (f.m.mouth || f.m.an.m)[1];
class Teddy extends Toy {
  constructor(o) { super({ slop: 7, snd: 'cloth', bounce: .25, raise: 36, ...o }); this.sized = true; this.w0 = this.w; this.ar = this.h / this.w; this.sq = 0; this.hT = 1; }
  down(p) { const t = W.t - (this.sT || -9); this.sT = W.t; this.sq = t < 1.6 ? (this.sq + 1) % 7 : 0; this.squeak(p); }
  squeak(p) { this.kv -= 9; S.play('squeak', { x: this.x, v: .75, p: [1, 1.12, 1.26, 1.5, 1.68, 2, 2.24][this.sq] * .9, rnd: 0 }); FX.add({ k: K.ring, x: p.x, y: p.y, s0: 20, s1: 80, life: .25, a: .6 }); if (this.by) { const f = this.by.f; if (f.mode === 'sleep') { f.s.squash(60); FX.hearts(f.s.cx, f.headY, 1); } else { f.s.poke(p.x, p.y, 240); if (this.sq % 3 === 2) f.laugh(); } } }
  tap(p) { if (this.sq % 3 === 2) FX.hearts(p.x, p.y - 20, 2); if (this.on && !this.by) { this.vy = -240 - this.sq * 40; this.vr = rnd(-2, 2); this.on = false; this.sleep = 0; } }
  land(v) { S.play('squeak', { x: this.x, v: clamp(v / 1400, .1, .5), p: 1.1 }); }
  onDrop(p) { if (Math.hypot(this.vx, this.vy) > 800) return false; const f = W.friendAt(this.x, this.y - this.h / 2) || W.friendAt(p.x, p.y); if (!f || f.stick.some(q => q.toy instanceof Teddy)) return false; p.rub = true; this.hug(f); return true; }
  // 꼬옥 안기
  fit(f) { const H = f.H1 * f.size; return clamp(Math.min((.93 - lipV(f)) * H, H * .42), 94, 160) / this.ar; }
  hug(f, quiet) { const m = f.m.an, H = f.H1 * f.size, v = lipV(f) + .055, w = this.w1 = this.fit(f), th = w * this.ar; if (quiet) { this.w = w; this.h = w * this.ar; } this.give(f, m.b[0] + (m.b[0] > .55 ? -.10 : m.b[0] < .45 ? .10 : -.06), Math.min(v + th / 2 / H, .985 - th / 2 / H), { r: -.10, quiet }); this.by.u0 = this.by.u; this.by.v0 = this.by.v; this.hT = 2; if (quiet) return; S.play('pick', { x: f.x, v: .5 }); W.after(.2, () => { S.play('squeak', { x: f.x, v: .5, p: .95 }); this.kv -= 6; f.s.squash(260); if (f.mode === 'sleep') { FX.hearts(f.s.cx, f.headY, 4); S.play('hum', { x: f.x, v: .5, p: f.low * .9 }); } else f.love(true); V.say('꼭 안아 줬네!', { pri: 0, again: 300 }); }, f); }
  taken(f) { if (f.mode === 'sleep') { f.s.wobble(120); return; } f.gape(.35, 1.4); f.lookAt = this; W.after(1.6, () => { if (f.lookAt === this) f.lookAt = null; }, f); }
  freed() { this.w1 = this.w0; }
  tick(dt) {
    super.tick(dt); const w = this.by ? this.w1 : this.w0; if (Math.abs(w - this.w) > .3) { this.w += (w - this.w) * Math.min(1, dt * 9); this.h = this.w * this.ar; } this.hT -= dt; const b = this.by; if (b) { const f = b.f, s = f.slot && f.slot.bed ? f.slot.k ? 1 : -1 : 0, k = Math.min(1, dt * 7); this.w1 = this.fit(f); this.kv += f.s.swv * dt * 2;
      // 침대에서는 이불 밖으로 얼굴을 쏙 내밀고 뺨 옆에 나란히 누워요
      b.u += ((s ? .5 + s * .47 : b.u0) - b.u) * k; b.v += ((s ? lipV(f) - .02 : b.v0) - b.v) * k; b.r += ((s ? s * .16 : -.10) - b.r) * k; if (this.hT < 0) { this.hT = rnd(2.2, 4); if (f.mode === 'free' && !f.act && !f.air) { let n = 0; const g = () => { if (n++ < 4 && this.by && this.by.f === f && f.mode === 'free') { f.s.wobble(n % 2 ? 130 : -130); W.after(.42, g, f); } }; g(); if (chance(.5)) { f.shut = 1.5; FX.hearts(f.s.cx + 20, f.headY, 1); S.play('hum', { x: f.x, v: .3, p: f.low }); } } } return; }
    // 자는 친구에게 폴짝폴짝
    if (this.on && !this.held && !this.slot && this.hT < 0) { this.hT = .55; let f = null, bd = 340; for (const o of W.friends) if (o.mode === 'sleep' && !o.hide) { const d = Math.abs(o.x - this.x); if (d < bd && !o.stick.some(q => q.toy instanceof Teddy)) { bd = d; f = o; } } if (!f) { this.hT = 1.2; return; } if (bd < f.w * .55 + 30) { this.hug(f); return; } this.vx = Math.sign(f.x - this.x) * Math.min(170, bd); this.vy = -280; this.on = false; this.sleep = 0; S.play('hop', { x: this.x, v: .2, p: 1.5 }); }
  }
}

// ================= 풍선 =================
// 둥실 떠 있어요. 줄을 잡고 다니고, 친구 손에 쥐여 주면 친구가 두둥실. 톡하면 통통, 꾹 누르면 커지다가… 놓으면 푸르르, 끝까지 누르면 뻥!
const BCOL = [[1, .36, .62], [1, .56, .20], [1, .80, .18], [.34, .80, .46], [.30, .64, 1], [.68, .46, 1]], ballT = []; let ballB = null;
// 분홍 풍선 그림에서 밝기와 반짝임만 남기고 다른 색을 입혀요
function ballTex(i) {
  if (ballT[i]) return ballT[i]; if (ballB === null) { ballB = 0; loadBitmap('chars/acc_balloon.webp').then(b => { ballB = b; }).catch(() => { ballB = null; }); } if (!ballB) return null;
  return ballT[i] = cv(229, 269, g => { g.drawImage(ballB, 0, 0, 229, 269, 0, 0, 229, 269); if (!i) return; const d = g.getImageData(0, 0, 229, 269), q = d.data, c = BCOL[i]; for (let k = 0; k < q.length; k += 4) { if (!q[k + 3]) continue; const G0 = q[k + 1] / 255, w = clamp((G0 - .36) / .64, 0, 1), s = q[k] / 255 * (.72 + .28 * Math.min(1, G0 / .36)); for (let j = 0; j < 3; j++) q[k + j] = 255 * clamp(lerp(c[j] * s, 1, w), 0, 1); } g.putImageData(d, 0, 0); });
}
const SN = 9;
class Balloon extends Toy {
  constructor(o) { super({ slop: 6, snd: 'hop', wt: .02, floats: false, ...o }); this.sized = true; this.hue = BCOL[+o.hue] ? +o.hue : Math.random() * 6 | 0; this.w0 = this.w; this.g = 1; this.inf = 0; this.jet = 0; this.ja = 0; this.L = 128; this.eq = rnd(300, 370); this.ph = rnd(9); this.sx = new Float32Array(SN); this.sy = new Float32Array(SN); this.ox = new Float32Array(SN); this.oy = new Float32Array(SN); for (let i = 0; i < SN; i++) { this.sx[i] = this.ox[i] = this.x; this.sy[i] = this.oy[i] = this.y + i * 14; } this.hx = this.x; this.hy = this.y + this.L; }
  hit(x, y) { const cy = this.y - this.h * .55; if (Math.hypot((x - this.x) / (this.w * .5 + 14), (y - cy) / (this.h * .5 + 12)) < 1) return true; if (this.by) return false; for (let i = 2; i < SN; i++) if (Math.hypot(x - this.sx[i], y - this.sy[i]) < 34) return -1; return false; }
  dragStart(p) { this.inf = 0; super.dragStart(p); this.hx = this.sx[SN - 1]; this.hy = this.sy[SN - 1]; }
  dragging(p, dt) { const k = 1 - Math.exp(-dt * 22); this.hx += (p.x - this.hx) * k; this.hy += (p.y - 8 - this.hy) * k; this.z = 5000; const s = W.slotFor(this, p.x, p.y); if (s) s.want = true; const f = W.friendAt(p.x, p.y); if (f && f.mode !== 'sleep') f.lookAt = null, f.want1 = 1.2; }
  onDrop(p) { const f = W.friendAt(p.x, p.y) || W.friendAt(this.x, this.y); if (f && f.mode !== 'sleep') { p.rub = true; this.tie(f); return true; } this.eq = clamp(this.y, 260, 420); return false; }
  tie(f, quiet) { const h = handOf(f); this.give(f, h[0], h[1], { loose: true, quiet, dz: -.2 }); this.L = clamp(f.h * h[1] + 26, 110, 230); if (quiet) return; S.play('pick', { x: f.x, v: .5 }); f.lookAt = this; f.love(true); W.after(1.8, () => { if (f.lookAt === this) f.lookAt = null; }, f); V.say(['와, 풍선이에요!', '둥둥 떠오른다!'], { pri: 0, again: 200 }); }
  taken(f) { this.L = 128; f.lookAt = this; f.gape(.4, 1.4); W.after(1.5, () => { if (f.lookAt === this) f.lookAt = null; }, f); }
  freed() { this.L = 128; }
  down(p) { this.kv -= 5; S.play('squeak', { x: this.x, v: .22, p: 1.7 }); }
  tap(p) { if (this.inf > 0) return; const dx = this.x - p.x, dy = this.y - this.h * .55 - p.y; this.vx += clamp(dx * 9, -420, 420) + rnd(-50, 50); this.vy += dy < -4 ? -420 : 380; this.kv += 9; S.play('boing', { x: this.x, v: .4, p: 1.7 + rnd(.2) }); FX.ring(p.x, p.y, 80, [1, 1, 1], .3, .6); if (this.by) { const f = this.by.f; f.s.push(0, -330); f.laugh(); } else { const f = W.near(this.x, this.y + 200, 420); if (f && !f.busy) { f.lookAt = this; W.after(1, () => { if (f.lookAt === this) f.lookAt = null; }, f); if (chance(.5)) f.hop(0, 1.2); } } }
  // 꾹 누르면 부풀어요
  hold(p) { this.inf = .01; this.ip = p; }
  up(p) { if (this.inf > 0) { const g = this.g; this.inf = 0; this.ip = null; if (g > 1.12) this.fly1(g); } }
  fly1(g) { const f = this.ungive(); this.jet = .5 + (g - 1) * 1.5; this.ja = -Math.PI / 2 + rnd(-.6, .6); S.play('fart', { x: this.x, v: .5, p: 1.7 }); if (f) f.laugh(true); for (const o of W.friends) if (!o.busy && Math.abs(o.x - this.x) < 800) { o.lookAt = this; W.after(this.jet + .8, () => { if (o.lookAt === this) o.lookAt = null; o.laugh(true); }, o); } }
  pop() { const f = this.by && this.by.f, x = this.x, y = this.y - this.h * .55, c = BCOL[this.hue], h = this.home, n = (this.hue + 1 + Math.random() * 4 | 0) % 6; S.play('popone', { x, v: 1 }); S.play('pop', { x, v: .9, p: .7 }); FX.add({ k: K.bang, x, y, s0: 80, s1: 300, life: .18, c: [1, 1, .9], a: 1, z: 2 }); FX.burst(K.paper, x, y, 14, { sp: 620, wd: 3.1, s: 22, s1: 12, g: 700, life: 1, c, vr: 9 }); FX.stars(x, y, 8, { sp: 420 }); FX.ring(x, y, 260, [1, 1, 1], .35, .9); W.shake(4); W.remove(this);
    for (const o of W.friends) if (o.mode !== 'held' && Math.abs(o.x - x) < 640) { o.shut = .5; o.gape(.6, 1.6); o.s.squash(-420); if (o.mode === 'sleep') { o.wake(true); } else if (!o.busy && !o.air) o.s.push(0, -300); W.after(.7 + rnd(.3), () => { o.say(['깜짝이야, 히히!', '히히!'], { again: 10 }) || o.laugh(true); }, o); } W.emit('balloonpop', x, y); W.after(.6, () => V.say('펑! 터졌다!', { pri: 0, again: 200 }));
    W.after(3, () => { if (toys.some(t => t instanceof Balloon && !t.by)) return; const c0 = W.cam.x, X = clamp(h.x, c0 + 120, c0 + W.vw - 120), t = makeToy('balloon', X, 760, { hue: n }); t.home = h; t.vy = -260; S.play('hop', { x: X, v: .3, p: 1.4 }); }); }
  // 떠 있는 힘: 혼자면 알맞은 높이에서 둥실, 줄이 잡혀 있으면 위로 당겨요
  phys(h) {
    if (this.slot || this.hide) return; const b = this.by; let ax = Math.sin(W.t * .7 + this.ph) * 26, ay; if (this.jet > 0) { ax = Math.cos(this.ja) * 3400; ay = Math.sin(this.ja) * 3400; } else ay = this.held || b ? -760 : clamp((this.eq + Math.sin(W.t * .9 + this.ph) * 14 - this.y) * 2.6, -300, 260); const d = Math.exp(-(this.jet > 0 ? 3.4 : 1.7) * h); this.vx = (this.vx + ax * h) * d; this.vy = (this.vy + ay * h) * d; this.x += this.vx * h; this.y += this.vy * h; this.on = false; this.sleep = 0;
    if (this.held || b) { const dx = this.x - this.hx, dy = this.y - this.hy, l = Math.hypot(dx, dy); if (l > this.L) { const ux = dx / l, uy = dy / l, v = this.vx * ux + this.vy * uy, e = l - this.L; this.x -= ux * e; this.y -= uy * e; if (v > 0) { this.vx -= ux * v; this.vy -= uy * v; } this.vx -= ux * e * 7; this.vy -= uy * e * 7; } } const t = this.y - this.h; if (t < 12) { this.y += 12 - t; if (this.vy < -90) this.kv -= 3; this.vy = Math.abs(this.vy) * .5; if (this.jet > 0) this.ja = rnd(.4, 2.7); } if (this.y > 770) { this.y = 770; this.vy = -Math.abs(this.vy) * .6; if (this.jet > 0) this.ja = -rnd(.4, 2.7); }
  }
  tick(dt) {
    super.tick(dt); if (this.dead) return; const b = this.by, f = b && b.f, c = W.cam; if (f) { spot(f, b.u, b.v, Q); this.hx = Q.x; this.hy = Q.y; if (this.jet <= 0) this.lift1(f, dt); } else if (!this.held && !c.to) { const m = this.w * .5 + 8; if (this.x < c.x + m) { this.x = c.x + m; this.vx = Math.abs(this.vx) * .7; this.ja = rnd(-1, 1); } if (this.x > c.x + W.vw - m) { this.x = c.x + W.vw - m; this.vx = -Math.abs(this.vx) * .7; this.ja = Math.PI + rnd(-1, 1); } }
    if (!this.held && !b) this.z = this.lane;
    // 부풀리기
    if (this.inf > 0) { const p = this.ip; if (!p || this.ptr !== p || p.mode !== 'press') this.inf = 0; else { this.inf += dt; this.g += dt * (.72 + this.inf * .35); this.kv += rnd(-14, 14) * dt * this.g * 6; S.keep('inflate', 'stretchL', .30 + this.g * .1, .55 + this.g * .5, this.x); for (const o of W.friends) if (o.mode !== 'sleep' && Math.abs(o.x - this.x) < 620) { o.want1 = Math.max(o.want1 || 0, 1 + (this.g - 1) * .45); if (this.g > 1.6) o.s.wobble(rnd(-60, 60)); } W.gaze = { x: this.x, y: this.y - 80, t: W.t }; if (this.g > 2.05) { this.pop(); return; } } }
    else if (this.jet > 0) { this.jet -= dt; this.ja += rnd(-16, 16) * dt + Math.sin(W.t * 7 + this.ph) * 5 * dt; this.g = Math.max(.42, this.g - dt * 1.25); S.keep('jet', 'spray', .4, 1.5 + (2 - this.g) * .3, this.x); if (chance(dt * 34)) FX.add({ k: K.puff, x: this.x, y: this.y, vx: -this.vx * .2, vy: 40, s0: 8, s1: 30, life: .45, a: .6 }); if (this.jet <= 0) { this.eq = rnd(300, 370); S.play('blowbub', { x: this.x, v: .3, d: .2 }); } } else this.g += (1 - this.g) * Math.min(1, dt * 2.6);
    this.w = this.w0 * this.g; this.h = this.w * 1.175; const an = this.held || b, tr = clamp((an ? (this.x - this.hx) * .0032 : 0) + this.vx * .0009, -.6, .6), r = this.jet > 0 ? this.ja + Math.PI / 2 : tr; let dr = r - this.rot; dr -= TAU * Math.round(dr / TAU); this.rot += dr * Math.min(1, dt * (this.jet > 0 ? 18 : 8));
    // 줄: 점 아홉 개가 서로 붙들고 흔들려요
    const { sx, sy, ox, oy } = this, L = this.L / (SN - 1), g = 700 * dt * dt; for (let i = 1; i < SN; i++) { const vx = (sx[i] - ox[i]) * .965, vy = (sy[i] - oy[i]) * .965; ox[i] = sx[i]; oy[i] = sy[i]; sx[i] += clamp(vx, -30, 30); sy[i] += clamp(vy, -30, 30) + g; } for (let n = 0; n < 5; n++) { sx[0] = this.x; sy[0] = this.y; if (an) { sx[SN - 1] = this.hx; sy[SN - 1] = this.hy; } for (let i = 1; i < SN; i++) { const dx = sx[i] - sx[i - 1], dy = sy[i] - sy[i - 1], l = Math.hypot(dx, dy) || 1, e = (l - L) / l * .5, a = i === 1 ? 2 : 1; if (i > 1) { sx[i - 1] += dx * e; sy[i - 1] += dy * e; } sx[i] -= dx * e * a; sy[i] -= dy * e * a; } }
  }
  // 친구를 두둥실: 올라갔다 내려왔다. 풍선이 많을수록, 가벼운 친구일수록 높이
  lift1(f, dt) {
    if (f.mode !== 'free' || f.slot || f.ins || f.inW || f.ptr || f.s.grav !== G) return; let n = 0; for (const q of f.stick) if (q.toy instanceof Balloon && !n++ && q.toy !== this) return; const s = f.s, H = clamp(96 * n / Math.sqrt(f.c.wt), 34, 230), gy = W.under(s.cx, s.cy + s.foot * .4, f.lane, f).y, up = gy - s.cy - s.foot, want = H * (.5 - .5 * Math.cos(W.t * .85 + this.ph)) - 5, v = clamp((up - want) * 2.4, -170, 170);
    s.push(Math.sin(W.t * .5 + this.ph) * 24 * dt, -G * dt + (v - s.vcy) * Math.min(1, dt * 7)); if (up > 12 && chance(dt * .5)) s.wobble(rnd(-160, 160)); if (up > H * .8 && !(f.flT > W.t)) { f.flT = W.t + 14; f.laugh(); }
  }
  draw(R) {
    if (this.slot) { this.body(R); return; } const f = this.by && this.by.f; if (!f && this.y > 300) { const y = W.under(this.x, this.y + 60, this.lane, this).y; W.shadow(this.x, y - 2, this.w * .7, .10); } const { sx, sy } = this; for (let i = 0; i < SN; i++) { PT[i * 2] = sx[i]; PT[i * 2 + 1] = sy[i]; } R.line(PT, SN, 4.4, col(.50, .52, .62, .55)); R.line(PT, SN, 2.4, col(.90, .92, 1, 1)); this.body(R);
  }
  body(R) { const T = ballTex(this.hue), k = this.k, j = this.inf > 0 ? Math.sin(W.t * 60) * this.g * .012 : 0, w = this.w * (2 - k) * (1 + j), h = this.h * k * (1 - j); if (T && T.ready) R.spr(T, this.x, this.y + 3, w, h, { ay: 1, rot: this.rot }); else if (this.tx.ready) R.spr(this.tx, this.x, this.y + 3, w, h, { ay: 1, rot: this.rot, uv: [0, 0, 1, .56] }); }
}

// ================= 만들기 =================
const SPEC = {
  eyes: [Face, 'fc_eyes', 124, 67], mouth: [Face, 'fc_mouth', 100, 72], happy: [Face, 'fc_happy', 124, 32], smile: [Face, 'fc_smile', 104, 43], cheeks: [Face, 'fc_cheeks', 132, 56], sleepy: [Face, 'fc_sleepy', 124, 58], bandaid: [Bandaid, 'bandaid', 118, 94],
  magnifier: [Lens, 'magnifier', 106, 156], ball: [Ball, 'ball', 116, 117], flashlight: [Torch, 'flashlight', 152, 92], teddy: [Teddy, 'teddy', 118, 159], balloon: [Balloon, 'chars/acc_balloon.webp', 100, 117.5],
  drum: [Drum, 'drum', 168, 153], piano: [Piano, 'piano', 250, 183], maracas: [Maracas, 'maracas', 126, 116], trumpet: [Horn, 'trumpet', 156, 82],
  bl_red: [Block, 'bl_red', 100, 100], bl_blue: [Block, 'bl_blue', 100, 100], bl_yellow: [Block, 'bl_yellow', 100, 100], bl_green: [Block, 'bl_green', 100, 100], bl_long: [Block, 'bl_long', 200, 82], bl_arch: [Block, 'bl_arch', 200, 126], bl_half: [Block, 'bl_half', 150, 82], bl_roof: [Block, 'bl_roof', 150, 105],
};
const SAME = { fc_eyes: 'eyes', fc_mouth: 'mouth', fc_happy: 'happy', fc_smile: 'smile', fc_cheeks: 'cheeks', fc_sleepy: 'sleepy', acc_balloon: 'balloon', torch: 'flashlight', lens: 'magnifier' };
export const TOYS = Object.keys(SPEC), warmToy = n => W.tex(SPEC[n][1]); W.toys = { has: n => !!SPEC[n], tex: warmToy, make: (...a) => makeToy(...a) };   // warmToy: 곧 나올 장난감 그림을 미리 읽어 두기
// 장난감 하나 만들기(세상에 넣는 것까지). o: vx, vy 튀어나오는 빠르기, lane 떨어질 바닥
export function makeToy(name, x, y, o = {}) {
  const n = Object.hasOwn(SPEC, name) ? name : Object.hasOwn(SAME, name) ? SAME[name] : '', q = n && SPEC[n]; if (!q) return null; const t = new q[0]({ toy: n, art: q[1], w: q[2], h: q[3], ...o, x, y, lane: o.lane || W.laneFor(x, 0, null) }); t.vx = o.vx || 0; t.vy = o.vy || 0; return W.add(t, W.placeAt(x));
}
export function toysTick(dt) { pulse(dt); }
// 상자 밖에 나와 있는 것(이름을 안 주면 모두)
export const toysOut = name => toys.filter(t => !t.slot && (!name || t.toy === (SAME[name] || name)));
W.on('tap', (t, p) => { if (t && t.soul && !(t instanceof Face)) { t.soul.laugh(p.x, p.y); if (!t.snd && !isItem(t)) S.play(matOf(t), { x: p.x, v: .35 }); } });

// ================= 기억하기 =================
const artOf = t => t.tx && t.tx.url || '';
// 상자에 든 것과 친구가 지닌 것(친구 저장에 같이 적혀요)은 빼고 적어요. 친구 머리 위에 있던 것은 그 친구 옆 바닥으로
export function saveToys() {
  const L = toys.filter(t => !t.dead && !t.temp && !t.slot && !t.by && !(t instanceof Sticky && t.to && t.to.rec)); return L.map(t => { const q = { n: t.toy, x: Math.round(t.x), y: Math.round(t.y), l: Math.round(t.lane) }, s = t instanceof Sticky && t.to, f = t.rest && t.rest.own; if (!s && !t.base && !(t instanceof Balloon) && (!t.on || f && f.isFriend)) { q.y = q.l; if (f && f.isFriend) q.x = Math.round(clamp(t.x + (t.x < f.x ? -1 : 1) * (f.w + t.w) * .45, 90, W.len - 90)); } if (t.hue !== undefined) q.h = t.hue; if (t.base) { q.b = L.indexOf(t.base); q.d = t.dx; } if (s) { q.u = +s.u.toFixed(3); q.v = +s.v.toFixed(3); q.r = +s.r.toFixed(2); q.w = Math.round(t.w); if (s.t.wall) q.k = 1; else { q.a = artOf(s.t); q.i = L.indexOf(s.t); q.ax = Math.round(s.t.x); } } return q; });
}
const num = (v, d, a, b) => typeof v === 'number' && isFinite(v) ? clamp(v, a, b) : d;   // 깨진 저장(글자·끝없이 큰 수)은 알맞은 값으로
export function loadToys(d) {
  if (!Array.isArray(d)) return; const L = d.slice(0, 60).map(q => { if (!q || typeof q.x !== 'number' || typeof q.y !== 'number' || !isFinite(q.x) || !isFinite(q.y)) return null; const t = makeToy(q.n, clamp(q.x, 40, W.len - 40), clamp(q.y, 0, 790), { lane: num(q.l, 0, 640, 790), hue: q.h }); if (t) { t.used = q.u !== undefined; t.on = !(t instanceof Balloon); } return t; });
  d.forEach((q, i) => { const t = L[i]; if (t && q.b >= 0 && L[q.b] instanceof Block && t instanceof Block && !L[q.b].slot) t.attach(L[q.b], num(q.d, 0, -150, 150), true); });
  // 붙어 있던 끈끈이는 다른 물건이 다 놓인 다음에
  W.after(.5, () => d.forEach((q, i) => { const t = L[i]; if (!t || t.dead || q.u === undefined || !(t instanceof Sticky) || t.held || t.to) return; let a = q.k ? wallAt(t.x, t.y - t.h / 2) : q.i >= 0 ? L[q.i] : null; if (!a) { let bd = 1500; for (const o of W.things) if (o !== t && !o.isFriend && !(o instanceof Sticky) && artOf(o) === q.a) { const e = Math.abs(o.x - q.ax); if (e < bd) { bd = e; a = o; } } } if (!a || a.dead) return; spot(a, num(q.u, .5, 0, 1), num(q.v, .5, 0, 1), P2); t.rot = 0; t.stickTo(a, P2.x, P2.y, { w: num(q.w, 0, 24, 420), r: num(q.r, 0, -7, 7), quiet: true }); }));
}
// 친구가 붙이고 있거나 들고 있던 것 되살리기(Dir.revive가 불러요)
function revive(f, k) {
  if (!Object.hasOwn(SPEC, k.id)) return false; const t = makeToy(k.id, f.x, f.y, { lane: f.lane }); if (!t) return true; const u = num(k.u, .5, 0, 1), v = num(k.v, .5, 0, 1), r = num(k.r, 0, -7, 7); t.used = true; if (t instanceof Sticky) { f.s.at(u, v, P2); t.stickTo(f, P2.x, P2.y, { w: num(k.w, .42, .1, 1.5) * wideOf(f), r, quiet: true }); t.to.u = u; t.to.v = v; if (t instanceof Face) t.neat(f); }
  else if (t instanceof Teddy) t.hug(f, true); else if (t instanceof Balloon) { t.hue = clamp(Math.round(r * 100), 0, 5); t.tie(f, true); } else if (t instanceof Lens) t.wear(f, u, true); else if (t instanceof Torch) { t.hue = clamp(Math.round(r * 100), 0, 4); t.hold1(f, true); } else if (t instanceof Horn) { t.give(f, u, v, { loose: true, quiet: true }); t.dir = f.x < W.placeAt(f.x).x + W.placeAt(f.x).w / 2 ? 1 : -1; } else if (t.hold1) t.hold1(f, true); return true;
}
{ let other = Dir.sticker, busy = false; const mine = (f, k) => { if (revive(f, k) || !other || busy) return; busy = true; try { other(f, k); } finally { busy = false; } }; Object.defineProperty(Dir, 'sticker', { configurable: true, get: () => mine, set: v => { if (v !== mine) other = v; } }); }

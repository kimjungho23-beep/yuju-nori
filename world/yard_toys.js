// 마당의 큰 장난감 여섯: 기차역 · 크리스마스트리 · 트램펄린 · 빨랫줄 · 종 · 소포(오늘의 손님)
// 마당(places/yard.js)이 불러 써요: init 끝에 toysInit(p), update에서 toysUpdate(p,dt), back 끝에 toysBack(p,R), front에 toysFront(p,R), glow에 toysGlow(p,R),
// on에 ...toysOn, avoid에 ...toysAvoid, save에 toysSave(p), load에 toysLoad(p,d,night), lure·hint·arrived에 toysLure·toysHint·toysArrived.
// 종 자리는 def.bell={x,y}로, 시험용 날짜는 def.today로 바꿀 수 있어요. 자리(장소 안 x): 역 0~360, 트리 560, 트램펄린 830, 빨랫줄 930~1240, 소포 1418(집 앞), 종 1322
import { W, Thing, Item, clamp, lerp, rnd, pick, chance, smooth, ease } from './core/world.js';
import { FX, K } from './core/fx.js';
import { S } from './core/sound.js';
import { V, J } from './core/voice.js';
import { Sky } from './core/sky.js';
import { col } from './core/gl.js';
import { Dir } from './director.js';
import { blow } from './items.js';
import { Parcel, PW, paintTex, seatTo } from './parcel.js';
import { WIN, snowHey, seatUV, chin } from './yard_snow.js';

const TAU = Math.PI * 2, P1 = {}, P2 = {}, P3 = {}, WHITE = 0xffffffff;
// 친구들이 혼자 돌아다닐 때 앞을 가리면 안 되는 곳(장소 안 x 범위). 기차역만: 나머지는 마당이 정한 자리와 겹치지 않게 비워 둬요
export const toysAvoid = [[0, 372]];

// ================= 그리기 도우미 =================
let PIPE, CANDY, MAT, SKIRT; const cvs = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };

function arts(R) {
  if (PIPE) return; const rep = { mip: true, repeat: true };
  // 위는 밝고 아래는 어둡고, 가장자리는 부드럽게 사라지는 둥근 막대
  const fill = (g, w, h, ...st) => { const q = g.createLinearGradient(0, 0, 0, h); for (const [a, c] of st) q.addColorStop(a, c); g.fillStyle = q; g.fillRect(0, 0, w, h); };
  const round = (g, w, h) => { fill(g, w, h, [0, 'rgba(255,255,255,.55)'], [.3, 'rgba(255,255,255,.35)'], [.55, 'rgba(255,255,255,0)']); fill(g, w, h, [.5, 'rgba(40,20,50,0)'], [1, 'rgba(40,20,50,.42)']); g.globalCompositeOperation = 'destination-in'; fill(g, w, h, [0, 'rgba(0,0,0,0)'], [.1, '#000'], [.9, '#000'], [1, 'rgba(0,0,0,0)']); };
  PIPE = R.fromSource(cvs(16, 32, (g, w, h) => { g.fillStyle = '#e4e4e4'; g.fillRect(0, 0, w, h); round(g, w, h); }), rep);
  CANDY = R.fromSource(cvs(64, 32, (g, w, h) => { g.fillStyle = '#fff4ee'; g.fillRect(0, 0, w, h); g.fillStyle = '#f0444f'; for (const x of [-64, 0, 64]) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 30, h); g.lineTo(x + 62, 0); g.lineTo(x + 32, 0); g.fill(); } round(g, w, h); }), rep);
  // 트램펄린 천: 파란 바탕에 동그라미 무늬와 별(눌리면 무늬가 휘어 보여요)
  MAT = R.fromSource(cvs(256, 256, (g, w) => {
    const c = w / 2; let q = g.createRadialGradient(c, c, 0, c, c, c); q.addColorStop(0, '#4a8cf5'); q.addColorStop(.55, '#2f63d2'); q.addColorStop(1, '#20429f'); g.fillStyle = q; g.fillRect(0, 0, w, w); g.strokeStyle = 'rgba(150,196,255,.55)'; for (const [r, l] of [[.88, 5], [.66, 7]]) { g.lineWidth = l; g.beginPath(); g.arc(c, c, c * r, 0, 7); g.stroke(); } g.fillStyle = '#ffd84a'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = c * (i % 2 ? .2 : .44); g.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r); } g.closePath(); g.lineJoin = 'round'; g.lineWidth = 12; g.strokeStyle = '#ffd84a'; g.stroke(); g.fill(); }), { mip: true });
}
// 둥근 줄: P[x,y,…] n점, 반굵기 w. rep: 무늬가 되풀이되는 간격
function tube(R, t, P, n, w, c = WHITE, rep = 1 / 64) {
  R.use(t); R.room(n * 2, (n - 1) * 6); const b = R.nv, I = R.idx; let L = 0, m = R.ni;
  for (let i = 0; i < n; i++) { const a = i ? i - 1 : 0, z = i < n - 1 ? i + 1 : i, X = P[i * 2], Y = P[i * 2 + 1]; let dx = P[z * 2] - P[a * 2], dy = P[z * 2 + 1] - P[a * 2 + 1]; const l = Math.hypot(dx, dy) || 1; dx = dx / l * w; dy = dy / l * w; if (i) L += Math.hypot(X - P[i * 2 - 2], Y - P[i * 2 - 1]); R.v(X + dy, Y - dx, L * rep, 0, c); R.v(X - dy, Y + dx, L * rep, 1, c); }
  for (let i = 0; i < n - 1; i++) { const a = b + i * 2; I[m++] = a; I[m++] = a + 2; I[m++] = a + 1; I[m++] = a + 2; I[m++] = a + 3; I[m++] = a + 1; } R.ni = m;
}
// 그물: nx×ny 점(X,Y)에 그림을 붙여 휘어지게 그리기
function mesh(R, t, nx, ny, X, Y, c = WHITE, u0 = 0, v0 = 0, u1 = 1, v1 = 1) {
  if (!t || !t.ready) return; R.use(t); R.room(nx * ny, (nx - 1) * (ny - 1) * 6); const b = R.nv, I = R.idx; let m = R.ni;
  for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++, k++) R.v(X[k], Y[k], lerp(u0, u1, i / (nx - 1)), lerp(v0, v1, j / (ny - 1)), c);
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = b + j * nx + i; I[m++] = a; I[m++] = a + 1; I[m++] = a + nx; I[m++] = a + 1; I[m++] = a + nx + 1; I[m++] = a + nx; } R.ni = m;
}
// 겨울이 아닐 때: 그림 속 하얀 눈을 새잎 빛깔로 물들여요. k(r,g,b,u,v,밝기)는 눈일수록 1, lo는 가장 어두운 그늘의 밝기
const leafy = (name, k, lo, A, B) => WIN ? W.tex(name) : paintTex(`world/art/${name}.webp`, (g, w, h, im) => {
  g.drawImage(im, 0, 0); const I = g.getImageData(0, 0, w, h), d = I.data; for (let i = 0, n = 0; i < d.length; i += 4, n++) { if (!d[i + 3]) continue; const r = d[i], e = d[i + 1], b = d[i + 2], l = r * .3 + e * .59 + b * .11, q = k(r, e, b, n % w / w, (n / w | 0) / h, l); if (q <= 0) continue; const t = smooth(lo, 249, l), z = smooth(250, 255, l) * .55; for (let j = 0; j < 3; j++) d[i + j] = lerp(d[i + j], lerp(lerp(A[j], B[j], t), LIME[j], z), q); } g.putImageData(I, 0, 0);
});
const LIME = [236, 255, 196], GLOSS = [[.425, .055], [.300, .240], [.222, .413], [.160, .597]];   // 나뭇잎의 반짝이는 자리는 그대로
const capOf = (r, g, b, u, v) => { if (v > .76) return 0; const m = Math.max(r, g, b), n = Math.min(r, g, b); for (const q of GLOSS) if (((u - q[0]) / .055) ** 2 + ((v - q[1]) / .034) ** 2 < 1) return 0; return smooth(.36, .16, (m - n) / Math.max(1, m)) * smooth(100, 150, n); };
const moundOf = (r, g, b, u, v) => { const x = u * 760 - 208, y = v * 483 - 300; return ((y > 0 ? x > -214 && x < 205 : (x / 180) ** 2 + (y / 170) ** 2 < 1) ? smooth(0, 7, g - r) : 1) * smooth(185, 222, b); };   // 굴 돌담(보랏빛)은 빼고
// 철길: 침목 사이의 하얀 칸은 비워서 바닥의 눈·모래가 그대로 비치게
const railTex = () => paintTex('chars/tr_rail.webp', (g, w, h, im) => { g.drawImage(im, 0, 0); const I = g.getImageData(0, 0, w, h), d = I.data; for (let x = 0; x < w; x++) for (let y = 30, on = false; y < 80; y++) { const i = (y * w + x) * 4; if (Math.min(d[i], d[i + 1], d[i + 2]) > 225) { on = true; d[i + 3] = 0; } else if (on || y > 40) break; } g.putImageData(I, 0, 0); });
// 그리기만 하는 겹(누를 수 없음)
class Lay extends Thing { constructor(x, z, f) { super({ x, z, w: 10, h: 10, ghost: true, drag: false }); this.f = f; } draw(R) { this.f(R); } }
const lay = (p, x, z, f) => W.add(new Lay(p.X(x), z, f), p);
const hump = (a, w) => Math.exp(-(a * a) / (w * w));
const near = (x, y, X, Y, r) => (x - X) * (x - X) + (y - Y) * (y - Y) < r * r;
// 앞에 선 친구에게 가린 자리인가(밤에 친구 얼굴 위로 전구·창문 불빛이 비쳐 보이지 않게)
const hid = (x, y, z) => { for (const f of W.friends) { if (f.z <= z || f.hide) continue; const a = (x - f.s.cx) / (f.w * .47), b = (y - f.s.cy) / (f.h * .5); if (a * a + b * b < 1) return true; } return false; };
// 다장조 다섯 음: 어떻게 문질러도 예쁜 가락
const PEN = [523.25, 587.33, 659.25, 783.99, 880], note = i => PEN[((i % 5) + 5) % 5] * Math.pow(2, Math.floor(i / 5));
const chime = (i = 7, v = .12, len = .9, d = 0) => S.tone(note(i), { v, len, d, rev: .25, parts: [[1, 1, 'sine'], [2.76, .28, 'sine'], [5.4, .1, 'sine']] });
const today = p => p.def.today || new Date(), dayKey = p => { const d = today(p); return d.getFullYear() * 10000 + d.getMonth() * 100 + d.getDate(); };
// 성탄절이 지나고 1월 6일까지: 산타는 갔어도 트리 장식은 그대로 둬요(1월 7일부터는 눈 쌓인 겨울 트리)
const after = p => { const d = today(p), n = d.getDate(); return d.getMonth() === 11 ? n > 26 : d.getMonth() === 0 && n < 7; };
// 날마다 하나씩 다른 것을 고를 때 쓰는 수
const daySeed = p => { const d = today(p); return Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 864e5 + .5); };

// ================= 몸에 거는 물건(장식·빨래) =================
// 걸 데(나무·줄)에 매달려 흔들리고, 떼면 물건처럼 굴러다니고, 친구에게 대면 착 붙어요
const HANG = [];   // 살아 있는 모든 걸이 물건
class Hang extends Item {
  constructor(o) { super({ bounce: .38, wt: .18, raise: 8, ...o }); this.sw = 0; this.swv = 0; this.host = null; this.wear = null; this.st = null; this.hx = this.hy = this.ox = this.oy = 0; HANG.push(this); }
  get up() { return !!this.host; }
  // 걸기: host는 {at(it,out) → 고리 자리 x,y,rot} 를 가진 것
  hang(host, q) { this.host = host; Object.assign(this.pin || (this.pin = {}), q); this.fixed = true; this.vx = this.vy = 0; this.rest = null; this.rot = 0; host.at2(this, P1); this.hx = this.ox = P1.x; this.hy = this.oy = P1.y; this.dangle(); }
  off() { this.host = null; this.fixed = false; this.sleep = 0; this.rot = this.sw; this.on = false; }
  dangle() { const h = this.h; this.x = this.hx - Math.sin(this.sw) * h; this.y = this.hy + Math.cos(this.sw) * h; }
  tick(dt) {
    if (this.wear) { const f = this.wear; if (f.dead || !f.stick.includes(this.st)) this.fall(this.x, this.y, 0, 0); else { const m = f.uv(this.st.u, this.st.v), q = f.s.at(m.u, clamp(m.v, 0, 1), P1); this.x = q.x; this.y = q.y + this.h / 2; } return; }
    if (this.fly) { this.flyTick(dt); return; } if (!this.host) { if (this.held || !this.on) this.offT = W.t; return; }
    this.host.at2(this, P1); this.ox = this.hx; this.oy = this.hy; this.hx = P1.x; this.hy = P1.y; const L = Math.max(40, this.h * .8), ax = clamp((this.hx - this.ox) / Math.max(dt, .008), -900, 900); this.pvx = this.pvx === undefined ? ax : this.pvx; const acc = clamp((ax - this.pvx) / Math.max(dt, .008), -9000, 9000); this.pvx = ax;
    this.swv += (-(1500 / L) * Math.sin(this.sw - (P1.rot || 0) * .5) - 2.4 * this.swv - acc / L * .5) * dt; this.swv = clamp(this.swv, -14, 14); this.sw = clamp(this.sw + this.swv * dt, -1.5, 1.5); this.dangle(); this.z = this.host.hz + (this.pin.z || 0);
  }
  dragStart(p) { if (this.host) { const h = this.host; this.host = null; this.fixed = false; this.rot = this.sw; if (h.took) h.took(this); S.play('stick', { x: this.x, v: .5, p: 1.3 }); } this.fly = null; super.dragStart(p); }
  onDrop(p) {
    const cx = this.x, cy = this.y - this.h / 2; for (const h of HOSTS) if (h.want(this, cx, cy)) return true;
    const f = W.friendAt(cx, cy) || W.friendAt(p.x, p.y); if (f && !f.held && !f.glass && this.wearOn(f, cx, cy)) return true; return false;
  }
  wearOn(f, x, y) { const i = f.s.inv(x, y, P1), q = seatUV(f, i.u, i.v); return this.dress(f, clamp(q.u, .02, .98), clamp(q.v, -.12, .95)); }
  // 친구에게 붙이기. 자리는 물건마다 다르게(fit이 정함)
  dress(f, u, v, quiet) {
    if (f.stick.length > 9) return false; const o = this.fit(f, u, v), st = { tx: this.tx, u: o.u, v: o.v, w: o.w, rot: o.rot || 0, ay: o.ay, it: this }; f.stick.push(st); this.wear = f; this.st = st; this.hide = true; this.fixed = true; this.host = null; this.vx = this.vy = 0; if (quiet) return true; if (f.mode === 'sleep') { S.play('cloth', { x: f.x, v: .22 }); S.play('snort', { x: f.x, v: .10, p: f.low * 1.2, d: .2 }); f.s.squash(90); return true; }   // 자는 친구에게는 살그머니
    S.play('stick', { x: f.x, v: .9 }); f.s.squash(260); f.joy = 1; const a = f.s.at(clamp(o.u, 0, 1), clamp(o.v, 0, 1), P2); FX.sparkle(a.x, a.y, 7, 46); W.after(.18, () => { if (o.bite) f.nibble(); else f.laugh(true); }, f); return true;
  }
  fit(f, u, v) { return { u, v, w: clamp(this.w / f.w, .16, .6) }; }
  undress() { const f = this.wear; if (f) { const i = f.stick.indexOf(this.st); if (i >= 0) f.stick.splice(i, 1); } this.wear = null; this.st = null; this.hide = false; this.fixed = false; this.sleep = 0; }
  fall(x, y, vx, vy) { this.undress(); this.host = null; this.fixed = false; this.x = x; this.y = y; this.vx = vx; this.vy = vy; this.lane = this.z = rnd(712, 770); this.sleep = 0; this.on = false; this.rest = null; }
  // 제 발로 걸 데로 날아가 착 붙기(친구가 던져 올려 줄 때, 새 아침에)
  flyTo(host, q) { this.fly = { host, q, t: 0, x: this.x, y: this.y, r: this.rot }; this.fixed = true; }
  flyTick(dt) { const o = this.fly; o.t += dt * 1.5; const k = Math.min(1, o.t), e = k; Object.assign(this.pin || (this.pin = {}), o.q); o.host.at2(this, P1); this.x = lerp(o.x, P1.x, e); this.y = lerp(o.y, P1.y + this.h, e) - Math.sin(k * Math.PI) * 150; this.rot = o.r + k * TAU; this.z = 4000; if (k >= 1) { this.fly = null; this.hang(o.host, o.q); o.host.got(this, .25); } }
  draw(R) { if (!this.host) { super.draw(R); return; } if (!this.tx.ready) return; const k = this.k; OD.rot = this.sw; R.spr(this.tx, this.hx, this.hy, this.w * (2 - k), this.h * k, OD); }
  hit(x, y) { if (!this.host) return super.hit(x, y); const h = this.h, cx = this.hx - Math.sin(this.sw) * h * .5, cy = this.hy + Math.cos(this.sw) * h * .5; return near(x, y, cx, cy, Math.max(36, Math.max(this.w, h) * .52)); }
  onDrag(p, dt) { for (const h of HOSTS) if (h.brush) h.brush(this, p, dt); }   // 장식을 쥔 채로 나무를 휘저어도 딸랑딸랑
  tap(p) { if (!this.host) { super.tap(p); return; } this.boing(6); this.swv += (p.x < this.hx ? 7 : -7); this.ping(p); }
  ping() { S.play('tok', { x: this.x, v: .6, p: 1.3 }); }
}
const OD = { ax: .5, ay: 0, rot: 0 }, HOSTS = [];
// 친구 몸에 붙은 것을 다시 떼기: 붙은 자리를 누르고 끌면 물건이 손에 옮겨 와요
function peel() {
  for (const p of W.ptr.values()) {
    const f = p.thing; if (!f || !f.isFriend) continue; if (p.wk === undefined) { p.wk = null; let bd = 1e9; for (const q of f.stick) if (q.it) { const m = f.uv(q.u, q.v), a = f.s.at(m.u, clamp(m.v, 0, 1), P1), d = Math.hypot(a.x - p.x0, a.y - p.y0), r = Math.max(34, q.w * f.w * .42); if (d < r && d < bd) { bd = d; p.wk = q; } } }
    if (p.wk && f.stick.includes(p.wk) && p.path > 15 && Math.hypot(p.x - p.x0, p.y - p.y0) > 12) { const it = p.wk.it; p.wk = null; it.undress(); it.x = p.x; it.y = p.y + it.h / 2; it.rot = 0; f.look = null; W.give(p, it); f.look = null; S.play('tok', { x: it.x, v: .6, p: 1.2 }); f.s.wobble(180); }
  }
}

// ================= 아무 물건이나 걸기 =================
// 걸이 물건(장식·빨래)이 아닌 음식·장난감·도구도 빨랫줄과 나무에 매달려요. 매달린 것 하나가 '손님' {it 물건, pin 자리, sw 흔들림, wet 남은 물기(초)}.
// 자리(slot)에 들어간 물건이라 구르거나 떨어지지 않고, 끌면 언제든 뽁 빠져요. 자리가 차면 맨 먼저 건 것이 비켜 줘요
const HK = { food: 1, toy: 1, tool: 1, bomb: 1, pillow: 1, part: 1, snow: 1, scrap: 1 }, G1 = {};
const canHang = t => !t.isFriend && HK[t.kind] === 1 && !(t instanceof Hang) && !t.up && !t.dn && !t.hose && t.toy !== 'balloon' && !t.fly;
const onBody = (t, z) => { const f = W.friendAt(t.x, t.y - t.h / 2); return !!f && f.z > z; };      // 앞에 선 친구 몸 위에 놓은 것은 친구 몫
function guestIn(h, it) {
  while (h.G.length >= h.gcap) { const g = h.G[0]; if (g.it.slot === h.gs) flick(g, rnd(-260, 260), -rnd(300, 420)); if (h.G[0] === g) { h.G.shift(); h.tookG(g); } } const g = { it, pin: h.spot(it), sw: clamp(it.rot || 0, -1, 1), swv: rnd(-3, 3), pvx: undefined, hx: 0, hy: 0, wet: it.wetU > W.t ? 9 : 0, d: 0 };
  h.G.push(g); it.on = false; it.rest = null; it.fixed = false; it.vx = it.vy = it.vr = 0; guestTick(h, g, 0); h.gotG(g); let n = 0; for (const f of W.friends) if (!f.busy && !f.air && Math.abs(f.x - it.x) < 420 && n++ < 3) { f.lookAt = it; W.after(rnd(1.4, 2.2), () => { if (f.lookAt === it) f.lookAt = null; }, f); if (n < 2 && chance(.6)) W.after(.3, () => f.laugh(), f); }
}
function guestOut(h, it) { const i = h.G.findIndex(g => g.it === it); if (i < 0) return; const g = h.G[i]; h.G.splice(i, 1); it.on = false; it.sleep = 0; h.tookG(g); }
function flick(g, vx, vy) { const it = g.it; it.leave(); it.vx = vx; it.vy = vy; it.vr = vx * .012; it.on = false; it.sleep = 0; it.lane = it.z = rnd(712, 770); }
function guestTick(h, g, dt) {
  const it = g.it, L = Math.max(46, it.h * .7); h.at2(g, G1); if (dt > 0) { const ax = clamp((G1.x - g.hx) / Math.max(dt, .008), -900, 900), acc = g.pvx === undefined ? 0 : clamp((ax - g.pvx) / Math.max(dt, .008), -9000, 9000); g.pvx = ax; g.swv = clamp(g.swv + (-(1500 / L) * Math.sin(g.sw - (G1.rot || 0) * .5) - 2.2 * g.swv - acc / L * .5) * dt, -12, 12); g.sw = clamp(g.sw + g.swv * dt, -1.3, 1.3); }
  if (g.pin.top) { g.sw = G1.rot || 0; g.swv = 0; } g.hx = G1.x; g.hy = G1.y; const d = it.h * .5 - h.dip; it.x = g.hx - Math.sin(g.sw) * d; it.y = g.hy + Math.cos(g.sw) * d + it.h * .5; it.rot = g.sw; it.z = h.hz + (g.pin.z || 0);
  // 물에서 갓 나온 것은 뚝뚝, 다 마르면 반짝
  if (g.wet > 0) { g.wet -= dt; if ((g.d -= dt) < 0) { g.d = rnd(.10, .22) * (1 + (9 - g.wet) * .25); FX.add({ k: K.drop, x: it.x + rnd(-.3, .3) * it.w, y: it.y - 8, vy: 60, g: 1300, s0: 13, s1: 10, life: .8, c: [.7, .9, 1], floor: 716, end: q => FX.add({ k: K.ring, x: q.x, y: q.y, s0: 6, s1: 30, life: .25, asp: .3, c: [.8, .94, 1], a: .7 }) }); if (chance(.4)) S.play('drip', { x: it.x, v: .2, gap: .1 }); } if (g.wet <= 0) { it.wetU = 0; FX.sparkle(it.x, it.y - it.h / 2, 6, it.w * .5); S.play('sparkle', { x: it.x, v: .2 }); } }
}
const guests = (h, dt) => { for (let i = h.G.length - 1; i >= 0; i--) { const g = h.G[i]; if (g.it.dead || g.it.slot !== h.gs) { h.G.splice(i, 1); h.tookG(g); } else guestTick(h, g, dt); } };
const guestOf = (p, it) => { for (const h of [p.T.line, p.T.tree]) for (const g of h.G) if (g.it === it) return g; return null; };
// 물에 있다가 방금 꺼낸 물건인지(걸면 물이 뚝뚝)
const inWet = t => { if (W.waterAt(t.x, t.y - 4)) return true; for (const b of W.bins) if (b.wet && !b.off && b.top && t.x > b.x0 && t.x < b.x1 && t.y > b.top(t.x) && t.y < b.bottom + 24) return true; return false; };

// ================= 트리 =================
// 옆모습(v마다 반폭). 누른 자리가 나무인지, 장식을 어디에 붙일지 정해요
const SIL = [[0, .02], [.03, .09], [.1, .19], [.15, .26], [.22, .24], [.3, .35], [.37, .30], [.45, .42], [.54, .38], [.63, .49], [.72, .45], [.76, .38], [.775, .11], [.80, .16], [.83, .27], [1, .2]];
const sil = v => { if (v < 0 || v > 1) return 0; for (let i = 1; i < SIL.length; i++) if (v <= SIL[i][0]) { const a = SIL[i - 1], b = SIL[i]; return lerp(a[1], b[1], (v - a[0]) / (b[0] - a[0])); } return .2; };
const BULB = [[1, .16, .20], [1, .80, .06], [.12, .62, 1], [.70, 1, .16], [1, .30, .78]], ROW = [[.180, 3, .036], [.348, 4, .042], [.516, 5, .046], [.690, 6, .036]], ROWN = 9;
const MOUND = [[.5, .05, .22], [.36, .275, .30], [.65, .27, .28], [.27, .445, .32], [.55, .45, .30], [.78, .44, .24], [.18, .625, .28], [.42, .64, .32], [.68, .635, .32], [.86, .615, .20]];
class Tree extends Thing {
  constructor(p, x, y, h) {
    super({ x, y, h, w: h * .63, z: 688, lane: 688, drag: false, slop: 9 }); this.p = p; this.tx = leafy('xtree', capOf, 150, [92, 176, 30], [196, 240, 92]); this.sn = W.tex('sn_mound'); this.hz = 689; this.mode = !WIN ? 'green' : today(p).getMonth() === 11 || after(p) ? 'xmas' : 'snow';
    this.b = this.bv = this.c = this.cv = 0; this.pat = 1; this.star = this.mode === 'snow'; this.on0 = -99; this.rip = null; this.fl = new Float32Array(24); this.L = []; this.G = []; this.gcap = 6; this.dip = -5; this.sh = 0; this.dir = 0; this.ni = -99; this.X = new Float32Array(34); this.Y = new Float32Array(34); this.wire = new Float32Array(ROWN * 2); this.q = 1; this.cap = MOUND.map((q, i) => ({ u: q[0], v: q[1], w: q[2], k: this.mode === 'snow' ? 1 : 0, s: rnd(.9, 1.1) }));
    ROW.forEach(([v, n, d], r) => { for (let i = 0; i < n; i++) { const t = (i + .5) / n, e = sil(v) - .04; this.L.push({ u: .5 + (t - .5) * 2 * e, v: v + d * Math.sin(t * Math.PI) + .006, r, c: (this.L.length * 2 + r) % 5, on: 0, x: 0, y: 0 }); } });
  }
  // 그림 속 자리(u,v) → 세상. 위로 갈수록 많이 휘어요
  off(v) { const q = clamp((.8 - v) / .8, 0, 1); return this.b * q * q + this.c * Math.sin(q * 3.6) * q; }
  at(u, v, o) { const k = this.k; o.x = this.x + (u - .5) * this.w * (2 - k) + this.off(v); o.y = this.y - (1 - v) * this.h * k + Math.abs(this.b) * .08 * clamp(.8 - v, 0, 1); return o; }
  at2(it, o) { const q = it.pin; this.at(q.u, q.v, o); o.rot = (this.off(q.v - .04) - this.off(q.v + .04)) / (this.h * .08); return o; }
  uv(x, y, o) { o.v = 1 - (this.y - y) / (this.h * this.k); o.u = .5 + (x - this.x - this.off(o.v)) / this.w; return o; }
  hit(x, y) { const q = this.uv(x, y, P3); return q.v > -.02 && q.v < 1.01 && Math.abs(q.u - .5) < sil(clamp(q.v, 0, 1)) + .03; }
  get lit() { return this.mode === 'green' ? 0 : smooth(.40, .70, W.night) * (this.star ? 1 : .8); }       // 밤에 둘레를 얼마나 밝히는지
  // ---- 장식 붙이기 ----
  want(it, x, y) {
    if (!it.deco && !it.cloth && !it.lid || this.mode === 'green') return false; const q = this.uv(x, y, P3), top = this.at(.5, .02, P2);
    if (it.star && Math.hypot(x - top.x, y - top.y) < 120 || it.star && q.v < .3 && Math.abs(q.u - .5) < sil(clamp(q.v, 0, 1)) + .12) { it.hang(this, { u: .5, v: .015, z: .9 }); this.got(it); return true; }
    if (q.v < -.02 || q.v > .77 || Math.abs(q.u - .5) > sil(clamp(q.v, 0, 1)) + .06) return false; const v = clamp(q.v - it.h * .32 / this.h, .03, .70), e = sil(v) - .02; it.hang(this, { u: clamp(q.u, .5 - e, .5 + e), v, z: rnd(.1, .8) }); this.got(it); return true;
  }
  // ---- 음식·장난감 걸기 ---- 별사탕을 꼭대기에 올려도 불이 켜져요
  room(t) { if (!canHang(t) || t.kind === 'snow' || t.w > 122 || t.h > 150 || Math.hypot(t.vx, t.vy) > 900) return false; const q = this.uv(t.x, t.y - t.h / 2, P3); return (sweet(t) && q.v > -.16 && q.v < .3 && Math.abs(q.u - .5) < .28 || q.v > -.02 && q.v < .77 && Math.abs(q.u - .5) < sil(clamp(q.v, 0, 1)) + .05) && !onBody(t, this.z); }
  spot(t) { const q = this.uv(t.x, t.y - t.h / 2, P3), top = !this.topStar && sweet(t) && q.v < .3; if (top) return { u: .5, v: .012, z: .95, top }; const v = clamp(q.v - t.h * .34 / this.h, .05, .66), e = Math.max(.02, sil(v) - .05); return { u: clamp(q.u, .5 - e, .5 + e), v, z: rnd(.3, .85) }; }
  gotG(g) {
    const it = g.it; it.boing(8); S.play('stick', { x: it.x, v: .8 }); this.bv += (g.hx < this.x ? -1 : 1) * 120; this.c += 4; FX.sparkle(g.hx, g.hy + 20, 6, 44); this.flash(g.hx, g.hy, 100); if (g.pin.top) { this.topStar = it; if (this.mode !== 'green') this.light(); else { S.play('magic', { x: it.x, v: .5 }); FX.stars(g.hx, g.hy, 10); } } else { chime(4 + Math.round((1 - g.pin.v) * 9), .12); S.play(this.mode === 'green' ? 'rustle' : 'jingle', { x: this.x, v: .25, p: 1.1 }); }
  }
  tookG(g) { this.bv += rnd(-120, 120); if (g.it === this.topStar) this.dark(); S.play('stick', { x: g.hx, v: .5, p: 1.3 }); S.play('rustle', { x: this.x, v: .25 }); }
  dark() { this.topStar = null; this.star = this.mode === 'snow'; this.on0 = -99; S.play('zip', { x: this.x, v: .4, p: .8 }); }
  got(it, q = 1) {
    if (it.star && it.pin.v < .03) { const g = this.G.find(g => g.pin.top); if (g) flick(g, 260, -420); }   // 별사탕이 있던 꼭대기에 진짜 별
    it.boing(9); S.play('stick', { x: it.x, v: .8 * q }); this.bv += (it.hx < this.x ? -1 : 1) * 90; this.c += 3; FX.sparkle(it.hx, it.hy + it.h * .5, 6, 40); this.flash(it.hx, it.hy, 90); if (it.star && it.pin.v < .03) { this.topStar = it; if (!this.star) this.light(); } else { chime(4 + Math.round((1 - it.pin.v) * 9), .12 * q); S.play('jingle', { x: this.x, v: .25 * q, p: 1.1 }); }
  }
  took(it) { this.bv += rnd(-120, 120); if (it === this.topStar) this.dark(); }
  // 별이 꼭대기에: 위에서부터 불이 와르르
  light(quiet) {
    this.star = true; this.on0 = quiet ? -99 : W.t; this.pat = quiet ? this.pat : 1; if (quiet) return; const seq = this.ls = (this.ls || 0) + 1, t = this.at(.5, .02, P1), x = t.x, y = t.y; S.play('magic', { x, v: .7 }); FX.stars(x, y, 14); FX.ring(x, y, 260, [1, .95, .6], .7, .8); this.L.forEach((q, i) => W.after(.12 + q.v * 1.5 + i * .004, () => { if (!this.star || this.ls !== seq) return; chime(14 - Math.round(q.v * 16) + (i % 3), .055, .7); const a = this.at(q.u, q.v, P1); FX.add({ k: K.spark, x: a.x, y: a.y, s0: 10, s1: 54, life: .4, c: BULB[q.c], add: true, a: .9 }); }, this));
    W.after(1.5, () => { if (!this.topStar || this.ls !== seq) return; S.play('tada', { x, v: .6 }); FX.confetti(this.x, this.y - this.h * .8, 26); FX.notes(this.x, this.y - this.h * .7, 4); this.boing(4); V.say(['반짝반짝 별! 트리가 다 됐어요!'], { again: 60, pri: 1 }); let n = 0; for (const f of W.friends) if (!f.busy && Math.abs(f.x - this.x) < 620 && n++ < 5) W.after(rnd(.1, .7), () => { f.lookAt = { x: this.x, y: this.y - this.h * .8 }; f.hop(0, 1.5); W.after(3, () => { f.lookAt = null; }, f); }, f); }, this);
  }
  flash(x, y, r) { for (let i = 0; i < this.L.length; i++) { const q = this.L[i], a = this.at(q.u, q.v, P1); if (near(a.x, a.y, x, y, r)) this.fl[i] = 1; } }
  // ---- 톡·문지르기·흔들기 ----
  tap(p) {
    this.boing(4); this.bv += (p.x < this.x ? 1 : -1) * 260; this.rip = { x: p.x, y: p.y, t: 0 }; S.play(this.mode === 'green' ? 'rustle' : 'jingle', { x: this.x, v: .5 }); this.snowOff(p.x, p.y, 120, 2);
    if (this.star) { this.pat = this.pat % 5 + 1; chime(5 + this.pat, .12); } else for (let i = 0; i < 3; i++) chime(6 + i * 2, .08, .6, i * .09);
  }
  update(dt) {
    this.spring(dt); guests(this, dt); const p = this.ptr, n = Math.max(1, Math.ceil(dt / .012)), h = dt / n; let to = 0; if (p && p.moved) to = clamp((p.x - p.x0) * .5, -46, 46) * clamp((this.y - this.h * .2 - p.y0) / (this.h * .7), .15, 1);
    for (let i = 0; i < n; i++) { this.bv += ((to - this.b) * 95 - this.bv * 3.2) * h; this.cv += (-this.c * 300 - this.cv * 5) * h; this.b += this.bv * h; this.c += this.cv * h; } this.b = clamp(this.b, -78, 78); this.c = clamp(this.c, -22, 22);
    if (p && p.moved) this.rub(p, dt); else if (W.t - (this.rubT || 0) > .15) { this.ni = -99; this.dir = 0; } this.sh = Math.max(0, this.sh - dt * 1.5); this.nT = (this.nT || 0) - dt; if (this.rip) { this.rip.t += dt; if (this.rip.t > 1) this.rip = null; } for (let i = 0; i < this.L.length; i++) this.fl[i] = Math.max(0, this.fl[i] - dt * 2.6);
    const grow = this.mode === 'green' ? 0 : dt * (Sky.snowN > .3 ? .12 : .02), mx = this.mode === 'snow' ? 1 : .85; for (let i = 0; i < this.cap.length; i++) { const c = this.cap[i]; if (c.w0 > W.t) continue; if (this.mode === 'snow' || Sky.snowN > .3) c.k = Math.min(mx, c.k + grow); }
    // 떨어져 뒹구는 장식은 친구들이 하나씩 주워서 휙 걸어 줘요
    if ((this.tidy = (this.tidy || 4) - dt) < 0) { this.tidy = 2.4; const q = HANG.find(q => (q.deco || q.cloth) && !q.host && !q.wear && !q.held && !q.fly && q.on && W.t - (q.offT || 0) > 6 && !(q.busyT > W.t) && q.x > this.p.x && q.x < this.p.x + this.p.w); if (q) { let f = null, bd = 760; for (const o of W.friends) { const d = Math.abs(o.x - q.x); if (o.mode === 'free' && !o.busy && !o.act && !o.air && !(o.pickT > W.t) && d < bd) { bd = d; f = o; } } if (f) { q.busyT = W.t + 6; f.pickT = W.t + rnd(7, 11); f.walk(q.x + (f.x < q.x ? -64 : 64), f => pickUp(this, f, q), clamp(q.lane - 6, 704, 770)); } } }
    // 던져진 친구가 나무에 폭
    for (const f of W.friends) if (f.air && f.mode === 'free' && !(f.trT > W.t) && f.s.speed > 420 && this.hit(f.s.cx, f.s.cy)) { f.trT = W.t + 1.2; const v = f.s.vcx; this.bv += clamp(v, -900, 900) * .9; this.shake(f.s.cx, f.s.cy, 1, f.loud); f.s.setV(v * .25, f.s.vcy * .4); f.s.squash(260); f.laugh(true); }
  }
  // 위아래로 문지르면 손 높이마다 다른 방울 소리, 좌우로 빨리 흔들면 장식이 후두둑
  rub(p, dt) {
    const l = Math.hypot(p.dx, p.dy); if (l < .5) return; W.rubbed(); const q = this.uv(p.x, p.y, P3), i = Math.round((1 - clamp(q.v, 0, .8)) * 15) - 2; if (i !== this.ni) { if (this.ni > -99) { chime(i, .05 + Math.min(.12, Math.abs(p.vy) / 9000), .8); if (this.mode !== 'green') S.play('jingle', { x: p.x, v: .16, p: 1 + (i - 6) * .03, gap: .09 }); else S.play('rustle', { x: p.x, v: .3, gap: .12 }); } this.ni = i; this.flash(p.x, p.y, 88); this.c += clamp(p.dy * .25, -5, 5); }
    this.snowOff(p.x, p.y, 62, 1); this.swing(p.x, p.y, 90, p.vx * .012); this.rubT = W.t;
    // 왔다 갔다 한 번(60px 넘게, 반 초 안에)마다 1점. 점수가 차면 우수수
    if (!this.dir) { this.dir = p.dx < 0 ? -1 : 1; this.ex = this.sx0 = p.x; this.revT = W.t; } if ((p.x - this.ex) * this.dir > 0) this.ex = p.x; else if ((this.ex - p.x) * this.dir > 24) { const ok = Math.abs(this.ex - this.sx0) > 60 && W.t - this.revT < .55; this.dir *= -1; this.sx0 = this.ex; this.ex = p.x; this.revT = W.t; if (ok) { this.sh += 1; this.snowOff(p.x, p.y, 200, 1); S.play('rustle', { x: this.x, v: .5, gap: .1 }); if (this.sh > 2.1) { this.sh = -1.5; this.shake(p.x, p.y, 2); } } }
  }
  brush(it, p, dt) { if (!it.deco || !this.hit(p.x, p.y)) return; this.bv += clamp(p.vx, -900, 900) * dt * 2.2; if (Math.hypot(p.vx, p.vy) > 260) this.rub(p, dt); }
  swing(x, y, r, v) { for (const it of HANG) if (it.host === this && near(it.hx, it.hy + 30, x, y, r)) it.swv = clamp(it.swv + v, -9, 9); for (const g of this.G) if (near(g.hx, g.hy + 40, x, y, r + 20)) g.swv = clamp(g.swv + v, -9, 9); }
  // k 1: 눈만, 2: 장식까지 후두둑
  shake(x, y, k, q = 1) {
    this.q = q; this.bv += rnd(-1, 1) * 300; this.cv += 260 * k; this.boing(-3 * k); if (this.mode !== 'green') S.play('jingle', { x: this.x, v: .7 * q }); S.play('rustle', { x: this.x, v: .7 * q }); this.snowOff(x, y, k > 1 ? 900 : 260, k + 1); this.q = 1; if (this.mode === 'green') for (let i = 0; i < 12; i++) { const a = this.at(rnd(.2, .8), rnd(.1, .7), P1); FX.add({ k: K.leaf, x: a.x, y: a.y, vx: rnd(-160, 160), vy: rnd(-160, 0), g: 260, dr: 1.2, s0: 22, s1: 20, life: 1.8, vr: 5, rot: rnd(6), c: [.45, .85, .35], wob: 26 }); }
    if (k < 2) return; let n = 0; for (const it of HANG) if (it.host === this && !it.held) { const vx = rnd(-300, 300); W.after(n++ * .05 + rnd(0, .05), () => { if (it.host !== this) return; this.took(it); const a = it.x, b = it.y; it.fall(a, b, vx, rnd(-420, -160)); S.play('tok', { x: a, v: .5, p: rnd(1.1, 1.5) }); }, it); }
    for (const g of this.G.slice()) { const vx = rnd(-320, 320); W.after(n++ * .05 + rnd(0, .05), () => { if (g.it.slot !== this.gs) return; flick(g, vx, rnd(-420, -160)); S.play(g.it.snd || 'tok', { x: g.it.x, v: .4, p: rnd(1, 1.3) }); }, g.it); } if (n) { S.play('tumble', { x: this.x, v: .5 }); for (const f of W.friends) if (!f.busy && Math.abs(f.x - this.x) < 420) { f.lookAt = { x: this.x, y: this.y }; W.after(1.6, () => { f.lookAt = null; }, f); if (chance(.5)) f.hop(0, 1); } }
  }
  // 쌓인 눈이 우수수: (x,y) 둘레의 눈덩이가 떨어지고, 아래 친구는 눈을 맞아요
  snowOff(x, y, r, n) {
    if (this.mode === 'green') return; if (this.nT > 0 && n < 2) return; this.nT = .05; if (n < 2 || r < 200) { FX.add({ k: chance(.3) ? K.snow : K.ball, x: x + rnd(-30, 30), y: y + rnd(-10, 20), vx: rnd(-60, 60), vy: rnd(-30, 40), g: 420, dr: .6, s0: rnd(6, 13), s1: 5, life: 1.1, c: [.96, .98, 1], floor: this.y + rnd(0, 40), rot: rnd(6), vr: 3 }); }
    for (const c of this.cap) { if (c.k < .3) continue; const a = this.at(c.u, c.v, P1), ax = a.x, ay = a.y; if (Math.abs(ax - x) > r * 1.3 + 20 || Math.abs(ay - y) > r) continue; const k = c.k; c.k = 0; c.w0 = W.t + rnd(6, 14); this.lump(ax, ay, c.w * this.w * k); }
  }
  lump(x, y, w) {
    const q = this.q; S.play('snowhit', { x, v: .45 * q, p: rnd(.9, 1.15), gap: .06 }); for (let i = 0; i < 5; i++) FX.add({ k: K.ball, x: x + rnd(-.4, .4) * w, y: y - rnd(0, 14), vx: rnd(-70, 70), vy: rnd(-90, 20), g: 1100, s0: rnd(13, 26), s1: 10, life: rnd(.7, 1.1), c: [.95, .98, 1], floor: this.y + rnd(4, 60), rot: rnd(6) }); FX.poof(x, y + 6, .55, [1, 1, 1]);
    for (const f of W.friends) if (!f.hide && !f.held && Math.abs(f.s.cx - x) < f.w * .5 + 20 && f.s.cy > y) { W.after(clamp((f.headY - y) / 900, .1, .5), () => { f.skin.put('snow', clamp(.5 + (x - f.s.cx) / f.w, .15, .85), .08, .24, .9); f.s.squash(220); f.shut = .5; S.play('snowhit', { x, v: .6 * q }); FX.burst(K.ball, f.s.cx, f.headY + 10, 6, { sp: 220, s: 13, c: [.96, .98, 1], g: 900, life: .5 }); if (chance(.5)) f.say(['으악, 차가워!', '깜짝이야, 히히!'], { again: 10 }); }, f); }
  }
  // ---- 그리기 ----
  mesh(R, t, c, v0, v1, n) { const X = this.X, Y = this.Y; for (let i = 0; i < n; i++) { const v = lerp(v0, v1, i / (n - 1)); this.at(0, v, P1); X[i * 2] = P1.x; Y[i * 2] = P1.y; this.at(1, v, P1); X[i * 2 + 1] = P1.x; Y[i * 2 + 1] = P1.y; } mesh(R, t, 2, n, X, Y, c, 0, v0, 1, v1); }
  draw(R) {
    W.shadow(this.x, this.y - 6, this.w * .74, .30, 40); this.mesh(R, this.tx, WHITE, 0, .775, 17); this.mesh(R, this.tx, WHITE, .775, 1, 4); if (this.mode === 'green') return; const t = W.t, nt = W.night;
    if (this.sn.ready) { const s = this.sn.h / this.sn.w; for (const c of this.cap) if (c.k > .04) { this.at(c.u, c.v, P1); const w = c.w * this.w * (.55 + .45 * c.k) * c.s; OM.rot = (this.off(c.v - .04) - this.off(c.v + .04)) / (this.h * .08) * .6 + (c.u - .5) * .55; R.spr(this.sn, P1.x, P1.y + 5, w, w * s * 1.5 * c.k, OM); } }
    for (let r = 0; r < ROW.length; r++) { const [v, , d] = ROW[r], e = sil(v) - .03, Q = this.wire; for (let j = 0; j < ROWN; j++) { const q = j / (ROWN - 1); this.at(.5 + (q - .5) * 2 * e, v + d * Math.sin(q * Math.PI), P1); Q[j * 2] = P1.x; Q[j * 2 + 1] = P1.y; } tube(R, PIPE, Q, ROWN, 3.4, WIRE); }
    for (let i = 0; i < this.L.length; i++) { const q = this.L[i], a = this.at(q.u, q.v, P1), x = q.x = a.x, y = q.y = a.y + 7; q.on = this.lum(i, q, t, x, y); if (nt < .3) this.bulb(q, t, .85); else { this.bulb(q, t, 0); if (q.on > .1 && i % 2 === 0) W.light(x, y, 130, BULB[q.c], q.on * .5 * nt); } }
    this.hintStar(R);
  }
  // 별이 아직 꼭대기에 없으면 거기에 별 그림자가 어렴풋이 반짝여요. 별을 손에 쥐면 더 또렷하게
  hintStar(R) {
    const s = this.sd || (this.sd = this.p.T.deco.find(d => d.star)); if (!s || this.star || this.mode !== 'xmas' || !s.tx.ready) return; const h = this.gh = lerp(this.gh || 0, s.held ? 1 : 0, .12), t = W.t, a = this.at(.5, .015, P1), b = .5 + .5 * Math.sin(t * (2 + h * 3)); if (h < .02 && b < .1) return; const w = s.w * (1 + b * .08 + h * .06);
    FX.icon(K.glow, a.x, a.y + s.h * .5, 190 + h * 60, SUN, (.10 + h * .30) * (.5 + b * .5), 0, true); OGH.c = col(1, .97, .72, (.10 + .14 * b) + h * (.28 + .16 * b)); R.spr(s.tx, a.x, a.y + s.h * .5, w, w * s.h / s.w, OGH);
  }
  // 전구 하나. g: 번지는 빛의 세기(밤에는 빛 판 위에 한 번 더 그려요)
  bulb(q, t, g) { const c = this.pat === 5 && this.star ? BULB[(q.c + (t * 2.4 | 0) + q.r) % 5] : BULB[q.c], k = .74 + q.on * .26, s = 24 + q.on * 3; C3[0] = c[0] * k; C3[1] = c[1] * k; C3[2] = c[2] * k; FX.icon(K.ball, q.x, q.y, s, C3, 1); if (q.on > .05 && g) { FX.icon(K.glow, q.x, q.y, 84 + 34 * W.night, c, q.on * g, 0, true); FX.icon(K.dot, q.x, q.y, 17, W1, q.on * .75, 0, true); } }
  lum(i, q, t, x, y) {
    let o = this.fl[i]; const r = this.rip; if (r) { const d = Math.abs(Math.hypot(x - r.x, y - r.y) - r.t * 620); if (d < 70) o = Math.max(o, 1 - d / 70); } if (!this.star) return Math.max(o, smooth(.40, .70, W.night) * (.70 + .22 * Math.sin(t * 1.7 + i * 2.1))); const s = t - this.on0; if (s < q.v * 1.5 + .12) return o; let k = 1;
    if (this.pat === 1) k = .72 + .28 * Math.sin(t * 3 + i * 1.7); else if (this.pat === 2) k = ((i - t * 8) % 5 + 5) % 5 < 1.6 ? 1 : .16; else if (this.pat === 3) k = (i + (t * 2.2 | 0)) % 2 ? 1 : .12; else if (this.pat === 4) k = smooth(-.3, .5, Math.sin(t * 4.2 + q.v * 9)); return Math.max(o, k);
  }
  glow(R) {
    const n = W.night, t = W.t; if (this.mode === 'green') return; if (n >= .3) for (const q of this.L) if (q.on > .05 && !hid(q.x, q.y, this.z)) this.bulb(q, t, .62 + .38 * n);
    if (!this.star || !this.topStar) return; const a = this.at(.5, .06, P1), k = .8 + .2 * Math.sin(t * 3.2), b = .24 + .16 * n; for (let i = 0; i < 3; i++) FX.icon(K.spark, a.x, a.y, (250 - i * 50) * k, SUN, b * (.5 + i * .15), t * (.18 - i * .13) + i * .5, true); FX.icon(K.glow, a.x, a.y, 220, SUN, b * k * .8, 0, true); if (n > .1) W.light(a.x, a.y, 330, SUN, .9 * n);
  }
}
const sweet = t => t.kind === 'food' && (t.name || t.food) === 'star';      // 별사탕
// 친구가 장식을 주워 나무로, 빨래는 빨랫줄로 휙. 별은 아래쪽 가지까지만(꼭대기는 유주 몫)
function pickUp(t, f, it) {
  if (it.held || it.host || it.wear || it.fly || f.busy) return; const l = t.p.T.line; f.hop(0, 1.3); f.lookAt = { x: it.cloth ? l.x : t.x, y: 400 }; if (it.cloth) it.flyTo(l, { t: it.t0, z: 0 }); else it.flyTo(t, it.star ? { u: .5, v: .60, z: .5 } : it.pin0);
  S.play('whoosh', { x: it.x, v: .1 }); W.after(1, () => { f.lookAt = null; if (chance(.6)) f.laugh(); else f.cry(.4); }, f);
}
const OGH = { c: 0 }, OM = { ax: .5, ay: 1, rot: 0 }, WIRE = col(.16, .47, .21), C3 = [1, 1, 1], W1 = [1, 1, 1], SUN = [1, .84, .42], PALE = [1, .93, .66];
// 트리 장식 하나
class Deco extends Hang {
  constructor(o) { super({ slop: 7, snd: 'tok', ...o }); this.deco = true; }
  fit(f, u, v) {
    const m = f.m.an, w = clamp(this.w / f.w * 1.05, .2, .42), d = (a, b) => Math.hypot((u - a[0]) * f.m.ar, v - a[1]);
    if (this.star && v < .3) return { u: .5, v: .015, w: .34, ay: .62 }; if (this.ball && Math.min(d(m.o), d(m.m)) < .17) return { u: m.o[0], v: m.o[1], w: .19 };   // 빨간 공은 코에 붙으면 루돌프
    if ((this.key === 'cane' || this.key === 'cookie') && d(m.m) < .14) return { u: m.m[0] + .05, v: m.m[1] + .05, w, rot: .3, bite: true }; if (this.key === 'sock' && v < .22) return { u: .5, v: .04, w: .42, rot: .15, ay: .75 }; return { u, v, w };
  }
  ping() { if (this.star) { S.play('sparkle', { x: this.x, v: .5 }); FX.sparkle(this.x, this.y - this.h / 2, 4, 30); } else if (this.tone === undefined) S.play('jingle', { x: this.x, v: .8, p: 1.15 }); else chime(this.tone, .16); }
  onTap() { this.ping(); }
}
const DECO = [['r1', 'xm_ball_r', 52, .62, .18, { ball: true, tone: 9 }], ['b1', 'xm_ball_b', 52, .68, .34, { ball: true, tone: 7 }], ['bell', 'xm_bell', 58, .33, .34, {}], ['cane', 'xm_cane', 46, .76, .52, { tone: 6 }], ['cookie', 'xm_cookie', 56, .22, .52, { tone: 4 }], ['sock', 'xm_sock', 58, .50, .47, { tone: 5 }], ['r2', 'xm_ball_r', 56, .83, .675, { ball: true, tone: 3 }], ['b2', 'xm_ball_b', 56, .17, .685, { ball: true, tone: 2 }], ['star', 'xm_star', 86, .5, .60, { star: true }]];
const MORE = [['x1', 'xm_ball_b', 44, .44, .10, { ball: true, tone: 10 }], ['x2', 'xm_ball_r', 50, .16, .39, { ball: true, tone: 8 }], ['x3', 'xm_bell', 50, .88, .44, {}], ['x4', 'xm_cookie', 50, .52, .40, { tone: 5 }], ['x5', 'xm_cane', 42, .10, .56, { tone: 4 }], ['x6', 'xm_ball_b', 50, .34, .70, { ball: true, tone: 3 }]];
function treeInit(p) {
  const t = p.T.tree = W.add(new Tree(p, p.X(560), 706, 500), p); HOSTS.push(t);
  t.gs = W.slot({ key: 'xtree', x: t.x - t.w * .56, y: t.y - t.h - 80, w: t.w * 1.12, h: t.h * .86, pad: 0, many: true, noSh: true, z: 689, accept: q => t.room(q), put: q => guestIn(t, q), out: q => guestOut(t, q) });
  W.add(new Lay(t.x, 689.97, R => { for (const g of t.G) if (!g.pin.top) FX.icon(K.ball, g.hx, g.hy + 3, 14, GOLD); }), p); if (t.mode !== 'xmas') return; const n = after(p) ? 6 : clamp(today(p).getDate() - 19, 0, 6);
  // 성탄절이 다가올수록 날마다 장식이 하나씩 늘어요. 별은 아래쪽 가지에 걸려 있다가 유주 손으로 꼭대기에
  DECO.concat(MORE.slice(0, n)).forEach(([key, art, w, u, v, o], i) => { const it = W.add(new Deco({ key, art: 'chars/' + art + '.webp', w, h: w * 1.05, x: t.x, y: t.y, lane: 740, ...o }), p); it.pin0 = { u, v, z: .1 + i * .05 }; p.T.deco.push(it); it.size(); it.hang(t, it.pin0); });
}

// 소포에서 나온 것: 리본 달린 뚜껑(모자가 돼요)과 찢긴 포장지
class Wrap extends Hang {
  constructor(o) { super({ snd: 'paper', ...o }); this.sized = true; }
  fit(f, u, v) { return this.lid ? { u: f.m.an.f[0], v: f.m.an.f[1] - .055, w: .66, ay: .95, rot: -.06 } : { u, v, w: clamp(this.w / f.w, .22, .5), rot: rnd(-.4, .4) }; }
  ping() { S.play('paper', { x: this.x, v: .5 }); }
  // 뚜껑이 하늘로 솟았다가 튀어나온 손님 머리에 톡 내려앉아 모자가 돼요
  crown(f) { this.cr = { f, t: 0, x: this.x, y: this.y }; this.fixed = true; this.z = 4000; }
  tick(dt) {
    const c = this.cr; if (!c) { super.tick(dt); return; } const f = c.f; c.t += dt; if (this.held || f.dead || f.glass || f.held || f.hide) { this.cr = null; if (!this.held) this.fall(this.x, this.y, 0, 0); return; }
    const k = Math.min(1, c.t / 1.35), a = f.s.at(.5, .10, P1), e = k * k * (3 - 2 * k); this.x = lerp(c.x, a.x, e); this.y = lerp(c.y, a.y, k) - Math.sin(Math.PI * Math.pow(k, .8)) * 430; this.rot = (1 - k) * (1 - k) * TAU * 1.5; this.z = 4000; if (chance(dt * 26)) FX.add({ k: K.spark, x: this.x + rnd(-50, 50), y: this.y - rnd(0, 60), s0: 24, s1: 6, life: .6, c: [1, .95, .6], add: true, rot: rnd(1), vr: 3 });
    if (k >= 1) { this.cr = null; this.fixed = false; this.rot = 0; if (!this.dress(f, .5, .05)) this.fall(this.x, this.y, 0, 0); else S.play('boing', { x: f.x, v: .4, p: 1.3 }); }
  }
}
// key: lid 뚜껑, scr0·scr1 종잇조각
const mkWrap = (p, key, tx, x, y) => { const it = W.add(new Wrap(key === 'lid' ? { key, w: PW * .92, h: PW * .92 * tx.h / tx.w, x, y, lane: 774, lid: true, wt: .25 } : { key, w: 76, h: 71, x, y, lane: rnd(735, 772), wt: .08 }), p); it.tx = tx; return it; };
const LIDS = p => (lid, scr, x, y, f) => { const a = mkWrap(p, 'lid', lid, x, y); if (f) a.crown(f); else { a.vx = 200; a.vy = -900; } for (let i = 0; i < 2; i++) { const s = mkWrap(p, 'scr' + i, scr, x + (i ? 40 : -40), y + 60); s.vx = (i ? 1 : -1) * rnd(160, 300); s.vy = rnd(-700, -500); s.vr = rnd(-6, 6); } };

// ================= 트램펄린 =================
// 천은 옆으로 이어진 점들의 출렁임(H 처진 깊이). 친구가 닿으면 눌렸다가 되쏘고, 떨어진 높이만큼 다시 튀어요
const TN = 17, TZ = 5, MX = new Float32Array(TN * TZ), MY = new Float32Array(TN * TZ);
class Tramp extends Thing {
  constructor(p, x, y, w) {
    const h = w * 287 / 900; super({ x, y, w, h, z: 688, lane: 688, drag: false, slop: 12 }); this.p = p; this.cx = x - w * .002; this.y0 = y - h * .789; this.rx = w * .42; this.ry = h * .138; this.H = new Float32Array(TN); this.V = new Float32Array(TN); this.F = new Float32Array(TN); this.L = []; this.ups = []; this.cn = 0; this.fd = 0;
    this.ring = paintTex('world/art/trampoline.webp', (g, w, h, im) => { g.drawImage(im, 0, 0); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.ellipse(w * .498, h * .2108, w * .4135, h * .124, 0, 0, 7); g.fill(); });
    this.top = W.top({ own: this, x0: this.cx - this.rx * .84, x1: this.cx + this.rx * .84, fy: X => this.y0 + this.depth(X), z: 690, tol: 24, live: true, no: t => t && (t.slot === this.sl || t.trOff > W.t || t.isFriend && t.s.vcy < -40), hit: (t, v) => this.land(t, v) });
    this.sl = W.slot({ key: 'tramp', x: x - 112, y: 300, w: 224, h: 300, pad: 10, many: true, solo: true, noSh: true, z: 690.6, accept: t => t.isFriend && this.L.length < 3 && !(t.trOff > W.t), put: f => this.board(f), out: f => this.unboard(f), tap: (f, z, q) => this.boost(f, q) });
    W.add(new Lay(x, 692, R => this.front(R)), p);
  }
  depth(X) { const q = clamp((X - this.cx + this.rx) / (2 * this.rx), 0, 1) * (TN - 1), i = Math.min(TN - 2, q | 0); return lerp(this.H[i], this.H[i + 1], q - i); }
  hit(x, y) { return Math.abs(x - this.x) < this.w * .5 && y > this.y0 - 18 && y < this.y + 6; }
  // ---- 타고 내리기 ----
  board(f) {
    const s = f.s, foot = s.cy + s.foot, r = { f, c: 0, t: 0, D: .2, A: 0, v: 0, n: 0, tp: 0, tt: 0, idle: 0, first: true, sling: 0, fly: 0 }; this.L.push(r); f.zAdd = this.L.length * .02; s.right = 1; s.want = 0; const d = foot - this.y0;
    if (f.landV) { r.v = Math.min(1500, f.landV); f.landV = 0; this.touch(r); } else if (d > 12 && f.dropT !== W.t) s.stand(clamp(s.cx, this.cx - 60, this.cx + 60), this.y0 - 30); else if (d > 12) { r.sling = clamp((d - 6) / 62, .1, 1); r.v = 500; this.touch(r); }   // 아래로 당겼다 놓으면 새총처럼
  }
  unboard(f) { const i = this.L.findIndex(r => r.f === f); if (i >= 0) this.L.splice(i, 1); f.zAdd = 0; f.s.right = 1; f.s.press = 0; f.air = 0; }
  // 친구나 물건이 위에서 떨어져 닿음
  land(t, v) {
    if (t.isFriend) { if (t.trOff > W.t) return; W.after(.001, () => { if (t.mode === 'free' && !t.slot && this.L.length < 3 && !t.glass) { t.landV = v; t.put(this.sl); } else if (!t.busy) t.launch(rnd(-60, 60), -Math.max(500, v * .9)); }, t); return; }
    t.vy = -clamp(v * .93, 200, 1500); t.vr += rnd(-3, 3); this.dent(t.x, 10 + v * .018); S.play('tramp', { x: t.x, v: clamp(v / 2600, .1, .4), p: 1.4 });
  }
  dent(x, d) { const F = this.H, V = this.V; for (let i = 1; i < TN - 1; i++) { const X = this.cx + (i / (TN - 1) * 2 - 1) * this.rx, k = hump(X - x, 52) * d; if (F[i] < k) { F[i] = k; V[i] = Math.max(V[i], 0); } } }
  touch(r) {
    const f = r.f, w = f.c.wt, k = clamp(r.v / 1500, .15, 1.2); r.c = 1; r.t = 0; r.n++; r.A = clamp(15 + r.v * .022 * Math.pow(w, .35), 16, 60); if (r.sling) r.A = Math.max(r.A, 20 + r.sling * 44); r.D = .17 + .05 * Math.pow(w, .4); f.s.right = 1; const a = f.s.a, q = Math.round(a / TAU) * TAU; if (Math.abs(a - q) < .9) f.s.a -= q;
    S.play('tramp', { x: f.x, v: (.24 + k * .5) * f.loud * (r.idle > 5 ? .6 : 1), p: clamp(1.32 - w * .11, .8, 1.35) }); if (k > .5) FX.burst(K.star, f.x, this.y0, 4, { sp: 260, wd: 2.2, s: 18, g: 700, life: .5, c: [1, .9, .4] });
    // 무거운 친구가 떨어지면 함께 있던 친구들이 붕
    if (w > 1.5 && r.v > 430) { W.shake(2 + w); for (const o of this.L.slice()) if (o !== r) this.toss(o, 640 * Math.sqrt(w / o.f.c.wt) * clamp(r.v / 800, .8, 1.3)); }
    for (const t of W.things) if (!t.isFriend && t.rest === this.top && !t.held) { t.vy = -clamp(300 + r.v * .45 * Math.sqrt(w), 300, 1350); t.vr = rnd(-6, 6); t.on = false; t.rest = null; t.sleep = 0; }
  }
  toss(o, v) { const s = o.f.s; if (s.cy + s.foot < this.y0 - 90) { o.next = Math.max(o.next || 0, v); return; } o.c = 0; s.press = 0; this.shoot(o, v); }
  // 되쏘기. v가 아주 크면 하늘까지
  shoot(r, v) {
    const f = r.f, s = f.s; r.c = 0; s.press = 0; r.next = 0; if (v > 1780) { this.sky(r); return; } s.setV(s.vcx * .3, -v); s.squash(-30 - v * .03); r.up = v; if (v > 1000) { S.play('whee', { x: f.x, v: .32 * f.loud, p: f.low }); if (chance(.6)) f.laugh(true); } else if (r.n < 3 && chance(.5)) f.laugh();
  }
  sky(r) { const f = r.f; f.trOff = W.t + 1; f.leave(); f.launch(rnd(-30, 30), -2500, rnd(-3, 3)); f.s.squash(-450); S.play('whee', { x: f.x, v: .34, p: f.low }); S.play('boing', { x: f.x, v: .2 + .5 * f.loud }); f.say(['히히!'], { again: 4, p: 1 }); FX.poof(f.x, this.y0, 1, [1, 1, 1]); FX.stars(f.x, this.y0, 9); this.ups.push({ f, t: 0 }); }
  // 튀는 친구를 톡: 한 바퀴 돌고 점점 더 높이. 세 번째는 하늘까지
  boost(f, p) {
    const r = this.L.find(r => r.f === f); if (!r) return false; r.idle = 0; r.tp = W.t - r.tt < 4.5 ? r.tp + 1 : 1; r.tt = W.t; const n = r.tp, s = f.s; r.next = n > 2 ? 2400 : n > 1 ? 1420 : 1130; S.play('boing', { x: f.x, v: .5, p: f.low * (.95 + n * .12) }); FX.ring(p.x, p.y, 90 + n * 40, [1, .95, .6], .35, .7);
    if (!r.c && s.cy + s.foot < this.y0 - 24) { const v = Math.max(-1150, Math.min(s.vcy, 0) - 420), h = this.y0 - s.cy - s.foot, T = (-v + Math.sqrt(v * v + 2 * 2500 * Math.max(0, h))) / 2500; s.setV(s.vcx, v); s.right = 0; s.w0 = (p.x < f.x ? 1 : -1) * TAU / T; r.fly = 1; } else s.squash(150); if (n === 2 || chance(.4)) f.laugh(true); return true;
  }
  tap(p) { this.dent(p.x, 34); this.kick(p.x, 700); }
  up(p) { if (p.mode === 'swipe') this.kick(p.x, 560 + (this.fd || 0) * 12); this.fd = 0; }
  kick(x, v, q = 1) { S.play('tramp', { x, v: .5 * q, p: 1.2 }); for (const r of this.L) { r.idle = 0; if (r.c) r.next = Math.max(r.next || 0, v + 260); else if (r.f.s.cy + r.f.s.foot > this.y0 - 60) this.shoot(r, v + 200); else r.next = v + 260; } for (const t of W.things) if (!t.isFriend && t.rest === this.top && !t.held) { t.vy = -v; t.vr = rnd(-6, 6); t.on = false; t.rest = null; t.sleep = 0; } }
  update(dt) {
    const { H, V, F, L } = this, s0 = this.y0, p = this.ptr; F.fill(0); const press = (x, d) => { for (let i = 1; i < TN - 1; i++) { const X = this.cx + (i / (TN - 1) * 2 - 1) * this.rx, k = hump(X - x, 56) * d; if (F[i] < k) F[i] = k; } }; this.pr = press;
    if (p) { this.fd = lerp(this.fd || 0, clamp(16 + (p.y - p.y0) * .45, 12, 50), Math.min(1, dt * 16)); press(p.x, this.fd); for (const r of L) r.idle = 0; if (p.moved && Math.abs(p.vx) > 200) S.keep('trr', 'clothL', .4, 1.2, p.x); }
    // 쥐고 아래로 누르는 친구: 천이 쭉 늘어나요
    for (const f of W.friends) if (f.mode === 'held' && Math.abs(f.s.cx - this.cx) < this.rx * .8) { const d = f.s.cy + f.s.foot - s0; if (d > 0 && d < 120) { press(f.s.cx, Math.min(62, d)); S.keep('trs', 'stretchL', .25 + Math.min(.3, d / 200), .8 + d / 160, f.x); } }
    const A = this.rs || (this.rs = []); A.length = 0; for (const r of L) A.push(r); for (const r of A) { const i = L.indexOf(r); if (i >= 0) this.ride(r, i, dt); }
    // 앞을 오래 가리고 선 친구는 저도 폴짝 올라타거나 옆으로 비켜요
    if (!W.ask && (this.frT = (this.frT || 0) - dt) < 0) { this.frT = .5; for (const f of W.friends) { if (f.mode !== 'free' || f.busy || f.ptr || f.act || f.air || f.trOff > W.t || f.lane < 700 || Math.abs(f.x - this.cx) > 190) { f.trF = 0; continue; } if ((f.trF = (f.trF || 0) + .5) < 5) continue; f.trF = 0; if (L.length < 2) this.hopOn(f); else f.walk(this.cx + (f.x < this.cx ? -270 : 270), null, f.lane); } }
    let q = 0; for (let i = 1; i < TN - 1; i++) q = Math.max(q, F[i], Math.abs(H[i]), Math.abs(V[i]) * .02); if (q < .004) { if (q) { H.fill(0); V.fill(0); } } else   // 잔잔한 천은 쉬어요
    for (let n = Math.max(1, Math.ceil(dt / .004)), h = dt / n, k = 0; k < n; k++) { for (let i = 1; i < TN - 1; i++) V[i] += (5200 * (H[i - 1] - 2 * H[i] + H[i + 1]) - 420 * H[i] - 6.5 * V[i]) * h; for (let i = 1; i < TN - 1; i++) { H[i] += V[i] * h; if (H[i] < F[i]) { H[i] = F[i]; if (V[i] < 0) V[i] = 0; } } }
    for (let i = this.ups.length - 1; i >= 0; i--) { const u = this.ups[i], f = u.f; u.t += dt; if (f.dead || f.mode !== 'free' || u.t > 2) { this.ups.splice(i, 1); continue; } if (f.s.cy < -190) { this.ups.splice(i, 1); f.s.right = 1; f.s.setV(0, 0); if (this.cn++ % 2 === 0 && !CLOUD.f) CLOUD.catch(f, this.p); else { f.s.set(f.s.cx, -190, 0); f.toGlass(); } } }
  }
  // 바닥에서 폴짝 뛰어 천 위로. 서 있던 줄(lane)은 공중에 뜬 다음에 바꿔요(바로 바꾸면 바닥이 발을 확 밀어 올려요)
  hopOn(f) { if (f.busy || this.L.length > 2) return; f.s.squash(-300); f.launch((this.cx - f.s.cx) / .78, -1010); S.play('boing', { x: f.x, v: .08 + .32 * f.loud, p: f.low }); W.after(.2, () => { if (f.air && f.mode === 'free') f.lane = 706; }, f); }
  // 한 친구의 한 장면: 공중 → 닿음 → 되쏨
  ride(r, i, dt) {
    const f = r.f, s = f.s, n = this.L.length, foot = s.cy + s.foot; if (f.mode === 'sleep') { f.air = 0; r.c = 0; s.press = 0; s.right = 1; s.setV(0, clamp((this.y0 + 8 - foot) / dt, -900, 900)); this.pr(s.cx, 9); return; } const tx = this.cx + (i - (n - 1) / 2) * (n > 2 ? 74 : 104); f.air = .11; r.idle += dt; if (s.byHand) { r.c = 0; s.press = 0; s.right = 1; r.idle = 0; if (foot > this.y0) this.pr(s.cx, Math.min(60, foot - this.y0)); return; }
    if (r.c) {
      r.t += dt; const q = r.t / r.D; if (q >= 1) { let v = r.first ? Math.max(720, r.v * 1.1) : lerp(r.v, 720 * clamp(1.15 - f.c.wt * .09, .8, 1.1), .3); r.first = false; if (r.sling) { v = 760 + r.sling * 1500; r.sling = 0; } this.shoot(r, Math.max(v, r.next || 0)); return; }
      const d = r.A * Math.sin(Math.min(1, q) * Math.PI) + 3; this.pr(s.cx, d); s.setV(clamp((tx - s.cx) * 7, -400, 400), clamp((this.y0 + d - foot) / dt, -2400, 2400)); s.press = .10 * Math.sin(q * Math.PI); f.shut = Math.max(f.shut || 0, .05); return;
    }
    if (s.vcy > 0 && foot >= this.y0 + this.depth(s.cx) - 3) { r.v = clamp(s.vcy, 200, 1700); this.touch(r); return; }
    s.u1 *= Math.exp(-8 * dt); s.vcx += (clamp((tx - s.cx) * 3.2, -420, 420) - s.vcx) * Math.min(1, dt * 7); if (!r.fly && s.right === 0) s.right = 1; if (r.fly && s.vcy > 0 && foot > this.y0 - 46) { r.fly = 0; s.right = 1; s.w0 *= .3; }
    if (r.idle > 20 && W.t > (r.offT || 0)) { f.trOff = W.t + 1.6; f.leave(); f.lane = 735; f.launch((chance(.5) ? 1 : -1) * 420, -760); }
  }
  // ---- 그리기 ---- 뒤쪽 천·테 → 친구 → 앞쪽 천·테
  cloth(R, z0, z1) {
    const { H, cx, y0, rx, ry } = this; for (let j = 0, k = 0; j < TZ; j++) { const z = lerp(z0, z1, j / (TZ - 1)); for (let i = 0; i < TN; i++, k++) { const q = i / (TN - 1) * 2 - 1, e = Math.sqrt(Math.max(0, 1 - q * q)); MX[k] = cx + rx * q; MY[k] = y0 + ry * e * z + H[i] * Math.pow(Math.max(0, 1 - z * z), .55); } }
    R.use(MAT); R.room(TN * TZ, (TN - 1) * (TZ - 1) * 6); const b = R.nv, I = R.idx; let m = R.ni; for (let j = 0, k = 0; j < TZ; j++) { const z = lerp(z0, z1, j / (TZ - 1)); for (let i = 0; i < TN; i++, k++) { const q = i / (TN - 1) * 2 - 1, e = Math.sqrt(Math.max(0, 1 - q * q)), sl = j ? MY[k] - MY[k - TN] : MY[k + TN] - MY[k], fr = z0 >= 0, B = fr ? clamp(.92 + sl * .05, .45, 1) : clamp(1.02 - H[i] * .006, .6, 1); R.v(MX[k], MY[k], q * .5 + .5, z * e * .5 + .5, col(B, B, B)); } }
    for (let j = 0; j < TZ - 1; j++) for (let i = 0; i < TN - 1; i++) { const a = b + j * TN + i; I[m++] = a; I[m++] = a + 1; I[m++] = a + TN; I[m++] = a + 1; I[m++] = a + TN + 1; I[m++] = a + TN; } R.ni = m;
  }
  draw(R) { W.shadow(this.x, this.y - 6, this.w * .98, .30, 44); if (!this.ring.ready) return; this.cloth(R, -1, 0); R.spr(this.ring, this.x, this.y, this.w, this.h, OM0); for (const r of this.L) { const s = r.f.s, u = this.y0 - s.cy - s.foot; W.shadow(s.cx, this.y0 + this.depth(s.cx) + 1, r.f.w * .7, .3 * clamp(1 - u / 420, .15, 1), 13); } }
  front(R) { if (!this.ring.ready) return; this.cloth(R, 0, 1); R.spr(this.ring, this.x, this.y, this.w, this.h * .789, OF); }
}
const OM0 = { ax: .5, ay: 1 }, OF = { ax: .5, ay: 1, uv: [0, .211, 1, 1] };
// 하늘 끝 구름: 너무 높이 뛴 친구의 머리가 콕 박혀요. 다리를 당기면 뽁!
const CLOUD = {
  f: null, t: 0, y: -260, x: 0, k: 1, th: null, sl: null,
  init(p) { const c = this; c.tx = W.tex('cloud_face'); c.hat = W.tex('cloud_small'); c.sl = W.slot({ x: 0, y: -900, w: 1, h: 1, z: 4190, many: true, solo: true, noSh: true, accept: () => false, put: () => { }, out: f => c.pop(f), tap: () => { c.n = (c.n || 0) + 1; c.t += .5; S.play('cloth', { x: c.x, v: .7 }); c.f && c.f.s.wobble(400); return true; } }); c.th = W.add(new Lay(0, 4200, R => c.draw(R)), p); c.th.update = dt => c.update(dt); },
  catch(f, p) { const v = W.view, c = this; c.f = f; c.t = 0; c.n = 0; c.out = 0; c.x = c.th.x = clamp(f.s.cx, v.x + 230, v.x + W.vw - 230); c.y = -230; f.s.set(c.x, -200, 0); f.put(c.sl); f.sitAt(c.x, 0, { u: .5, v: .22, k: .4 }); f.s.right = .5; S.play('poof', { x: c.x, v: .15 + .75 * f.loud }); },
  update(dt) {
    const c = this, f = c.f; if (!f) { if (c.y > -300) { c.y -= dt * (60 + c.t * 40); c.t += dt; } return; } if (f.dead || f.slot !== c.sl) { c.f = null; return; } c.t += dt; c.y += (118 - c.y) * Math.min(1, dt * 5); c.k += (1 - c.k) * Math.min(1, dt * 9); c.th.x = c.x; if (f.seat) seatTo(f, c.x + Math.sin(W.t * 2) * 5, c.y + 44 + f.h * (.9 - .22));
    c.wt = (c.wt || 0) - dt; if (c.wt < 0 && c.t > .4) { c.wt = .17; c.wd = -(c.wd || 1); f.s.wobble(c.wd * 330); f.shut = .3; if (chance(.12)) f.cry(.3); if (chance(.25)) S.play('cloth', { x: c.x, v: .16, p: 1.2 }); FX.add({ k: K.ball, x: c.x + rnd(-90, 90), y: c.y + 80, vy: 60, g: 300, s0: 9, s1: 5, life: 1.2, c: [1, 1, 1] }); }
    const p = f.ptr; if (p && p.y - p.y0 > 64) { p.rub = false; f.pickUp(p); return; } if (c.t > 3.6) f.leave();
  },
  pop(f) { const c = this; if (c.f !== f) return; c.f = null; c.t = 0; f.s.right = 1; c.k = 1.25; S.play('pop', { x: c.x, v: f.loud, p: .8 }); S.play('magic', { x: c.x, v: .4 * f.loud }); const x = c.x, y = c.y + 70; FX.poof(x, y, 1.6); FX.burst([K.ball, K.snow], x, y, 24, { sp: 420, s: 22, s1: 12, g: 520, c: [1, 1, 1], life: 1.6, wd: 3 }); if (!f.dead) { f.stick = f.stick.filter(q => !q.cl); f.stick.push({ tx: c.hat, u: .5, v: .03, w: .86, ay: .74, t: 16, cl: 1 }); f.s.squash(-500); W.after(.3, () => f.laugh(true), f); } },
  draw(R) { const c = this; if (c.y < -250 || !c.tx.ready) return; const w = 330 * c.k, h = w * c.tx.h / c.tx.w / c.k * (2 - c.k); R.spr(c.tx, c.x, c.y, w, h, OC); },
};
const OC = { rot: 0 };

// ================= 빨랫줄 =================
// 줄은 점들을 이은 진짜 줄: 무게만큼 처지고, 튕기면 출렁. 젖은 친구를 걸면 집게가 콱 물고 물이 뚝뚝, 다 마르면 뽀송해져서 퐁
const LN = 23, ICE = 7, ICL = [58, 38, 65, 44, 34, 61, 47];   // 고드름 길이는 들쭉날쭉
class Line extends Thing {
  constructor(p, x0, x1, y) {
    super({ x: (x0 + x1) / 2, y: y + 60, w: x1 - x0, h: 100, z: 687, lane: 687, drag: false, slop: 6 }); this.p = p; this.x0 = x0 + 6; this.x1 = x1 - 6; this.ry = y; this.hz = 687.4; this.P = new Float32Array(LN * 2); this.O = new Float32Array(LN * 2); this.M = new Float32Array(LN); this.L = []; this.el = .012; this.ev = 0; this.ice = 0; this.iv = new Float32Array(ICE); this.ia = new Float32Array(ICE); this.ig = new Float32Array(ICE); this.fan = 0; this.wx = 0; this.gi = -1; this.G = []; this.B = []; this.gcap = 3; this.dip = 10;
    for (let i = 0; i < LN; i++) { this.P[i * 2] = this.O[i * 2] = lerp(this.x0, this.x1, i / (LN - 1)); this.P[i * 2 + 1] = this.O[i * 2 + 1] = y + 20 * Math.sin(i / (LN - 1) * Math.PI); } for (let i = 0; i < 40; i++) this.step(1 / 120);
    this.peg = W.tex('peg'); this.post = W.tex('linepost'); this.sl = W.slot({ key: 'line', tug: true, x: x0 + 18, y: 190, w: x1 - x0 - 36, h: 290, pad: 6, many: true, solo: true, noSh: true, z: 689, accept: f => f.isFriend && this.L.length < 2, put: f => this.clip(f), out: f => this.unclip(f), tap: (f, z, q) => this.nudge(f, q) });
    this.gs = W.slot({ key: 'peg', x: x0, y: y - 80, w: x1 - x0, h: 270, pad: 8, many: true, noSh: true, z: 688, accept: t => this.room(t), put: t => guestIn(this, t), out: t => guestOut(this, t) });
    W.add(new Lay(x0, 686, R => this.posts(R, x0)), p); W.add(new Lay(x1, 686, R => this.posts(R, x1)), p); W.add(new Lay(this.x, 689.5, R => this.front(R)), p);
  }
  // 줄 위 자리: t 0~1
  pt(t, o) { const q = clamp(t, 0, 1) * (LN - 1), i = Math.min(LN - 2, q | 0), a = q - i, P = this.P, k = i * 2; o.x = lerp(P[k], P[k + 2], a); o.y = lerp(P[k + 1], P[k + 3], a); o.rot = Math.atan2(P[k + 3] - P[k + 1], P[k + 2] - P[k]); return o; }
  at2(it, o) { return this.pt(it.pin.t, o); }
  tOf(x) { return clamp((x - this.x0) / (this.x1 - this.x0), 0, 1); }
  hit(x, y) { if (x < this.x0 + 4 || x > this.x1 - 4) return false; const q = this.pt(this.tOf(x), P3); return y > q.y - 30 && y < q.y + (this.ice > .5 ? 92 : 30); }
  want(it, x, y) { if (x < this.x0 - 10 || x > this.x1 + 10) return false; const e = it.w * .47 / (this.x1 - this.x0), t = clamp(this.tOf(x), e, 1 - e), q = this.pt(t, P3); if (y < q.y - 90 || y > q.y + 150) return false; it.hang(this, { t, z: rnd(0, .3) }); this.got(it); return true; }
  got(it, q = 1) { it.boing(7); it.swv = rnd(-3, 3); this.ev += .35; S.play('tok', { x: it.x, v: .7 * q, p: 1.5 }); S.play('clink', { x: it.x, v: .25 * q, p: 1.2 }); this.kick(it.pin.t, 260); FX.sparkle(it.hx, it.hy, 4, 24); }
  took(it) { this.kick(it.pin.t, -300); S.play('tok', { x: it.x, v: .5, p: 1.8 }); }
  // ---- 무엇이든 집게로 걸기 ---- 무거운 것일수록 줄이 푹 처져요
  room(t) { if (!canHang(t) || t.w > 235 || t.h > 235 || t.x < this.x0 || t.x > this.x1) return false; const y = t.y - t.h / 2, q = this.pt(this.tOf(t.x), P3).y; return y > q - 90 && y < q + Math.max(150, t.h * .5 + 80) && !onBody(t, 688); }
  spot(t) { const e = Math.min(.45, t.w * .47 / (this.x1 - this.x0)); return { t: clamp(this.tOf(t.x), e, 1 - e), z: rnd(.5, .9) }; }
  gotG(g) { const it = g.it, w = it.wt || .2; it.boing(7); this.ev += .35 + w; S.play('tok', { x: it.x, v: .7, p: 1.5 }); W.after(.1, () => S.play('tok', { x: it.x, v: .5, p: 1.7 }), it); S.play('creak', { x: it.x, v: .12 + w * .3 }); this.kick(g.pin.t, 260 + 700 * w); FX.sparkle(g.hx, g.hy, 4, 24); }
  tookG(g) { this.kick(g.pin.t, -300 - 700 * (g.it.wt || .2)); S.play('pop', { x: g.hx, v: .4, p: 1.4 }); S.play('tok', { x: g.hx, v: .5, p: 1.8 }); FX.add({ k: K.paper, x: g.hx, y: g.hy, vx: rnd(-160, 160), vy: -320, g: 1500, s0: 20, s1: 18, life: .7, vr: 12, c: [1, .85, .1] }); }
  // 줄 한 곳을 위아래로 튕기기
  kick(t, v) { const c = t * (LN - 1); for (let i = 1; i < LN - 1; i++) this.O[i * 2 + 1] -= v * hump(i - c, 3) / 120; }
  step(h) {
    const { P, O, M } = this, D = Math.exp(-1.5 * h), r = (this.x1 - this.x0) / (LN - 1) * (1 + this.el); for (let i = 1; i < LN - 1; i++) { const k = i * 2, vx = (P[k] - O[k]) * D, vy = (P[k + 1] - O[k + 1]) * D; O[k] = P[k]; O[k + 1] = P[k + 1]; P[k] += vx + this.wx * h * h; P[k + 1] += vy + 2300 * h * h; }
    for (let n = 0; n < 9; n++) { for (let i = 0; i < LN - 1; i++) { const a = i * 2, b = a + 2, wa = i ? 1 / (1 + M[i]) : 0, wb = i < LN - 2 ? 1 / (1 + M[i + 1]) : 0, dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], d = Math.sqrt(dx * dx + dy * dy) || 1, e = (d - r) / d / (wa + wb || 1); P[a] += dx * e * wa; P[a + 1] += dy * e * wa; P[b] -= dx * e * wb; P[b + 1] -= dy * e * wb; } const g = this.gi; if (g > 0) { P[g * 2] = this.gx; P[g * 2 + 1] = this.gy; } }
  }
  // ---- 줄 튕기기 ----
  down(p) { this.gi = clamp(Math.round(this.tOf(p.x) * (LN - 1)), 1, LN - 2); this.gx = p.x; this.gy = p.y; this.hold0 = this.pt(this.tOf(p.x), P1).y; if (this.ice > .5) this.strum(p.x, p.x, true); }
  up(p) { const d = clamp((this.gy - this.hold0) / 80, -1, 1); this.gi = -1; const k = Math.abs(d); S.play('boing', { x: p.x, v: .25 + k * .45, p: 1.5 - k * .5 }); if (this.ice <= .5) S.tone(196 + 60 * (1 - k), { v: .10 + .1 * k, len: .5, f2: 180, parts: [[1, 1, 'triangle'], [2, .3, 'sine']] }); this.kick(this.tOf(p.x), -d * 900 - 200); for (const it of HANG) if (it.host === this) { it.swv += rnd(-5, 5) * (.4 + k); it.fl = Math.max(it.fl || 0, .3 + k * .7); } for (const g of this.G) g.swv += rnd(-5, 5) * (.4 + k); for (const r of this.L) { r.f.s.w0 += rnd(-1, 1) * (1.5 + 3 * k); if (k > .4) r.f.laugh(); } }
  // 언 줄은 실로폰: 고드름을 톡하거나 쓱 훑으면 맑은 소리
  strum(a, b, tap) { for (let i = 0; i < ICE; i++) { const x = lerp(this.x0, this.x1, (i + .5) / ICE); if (tap ? Math.abs(x - b) < 24 : (a - x) * (b - x) < 0) this.ring(i, Math.sign(b - a) || (chance(.5) ? 1 : -1)); } }
  ring(i, d) { this.iv[i] += d * 7; this.ig[i] = 1; S.tone(note(i + 5), { v: .17, len: 1.3, rev: .4, parts: [[1, 1, 'sine'], [3.9, .3, 'sine'], [9.2, .08, 'sine']] }); S.play('clink', { x: this.x, v: .16, p: 1 + i * .07 }); const q = this.pt((i + .5) / ICE, P1); FX.sparkle(q.x, q.y + 40, 2, 20); }
  // ---- 친구 걸기 ----
  clip(f) {
    const o = this.L[0]; let t = clamp(this.tOf(f.s.cx), .2, .8); if (o) t = o.t > .5 ? Math.min(t, o.t - .42) : Math.max(t, o.t + .42); if (t < .12 || t > .88) { t = o && o.t > .5 ? .22 : .78; if (o) o.t = 1 - t; }
    // 머리 꼭대기에서 단단한 두 곳(귀 끝 등)을 찾아 집게로 물어요
    const I = f.skin.inside; let u1 = .42, u2 = .58, v = .06; for (let j = 0; j < 9; j++) { let a = -1, b = -1; for (let i = 0; i < 16; i++) if (I[j * 16 + i] > .5) { if (a < 0) a = i; b = i; } if (a >= 0) { const j2 = Math.min(15, j + 1); for (let i = 0; i < 16; i++) if (I[j2 * 16 + i] > .5) { a = Math.min(a, i); b = Math.max(b, i); } u1 = (a + .9) / 16; u2 = (b + .1) / 16; v = (j + .9) / 16; break; } } if (u2 - u1 < .14) { const m = (u1 + u2) / 2; u1 = m - .07; u2 = m + .07; }
    const r = { f, t, u1, u2, v, wet: f.skin.much('wet') > .06, T: 0, d: 0, n: 0, out: 0 }; this.L.push(r); this.pt(t, P1); f.sitAt(P1.x, P1.y + 6 + f.h * (.9 - v), { u: (u1 + u2) / 2, v, k: .3 }); f.s.right = 0; f.s.w0 += rnd(-2, 2); f.zAdd = this.L.length * .05; this.ev += .5 + f.c.wt * .3; this.kick(t, 500);
    S.play('tok', { x: f.x, v: .9 * f.loud, p: 1.3 }); W.after(.1, () => S.play('tok', { x: f.x, v: .8 * f.loud, p: 1.6 }), f); S.play('creak', { x: f.x, v: .3 * f.loud }); f.s.squash(-300); W.after(.35, () => f.laugh(true), f);
  }
  unclip(f) { const i = this.L.findIndex(r => r.f === f); if (i < 0) return; const r = this.L[i]; this.L.splice(i, 1); f.zAdd = 0; f.s.right = 1; this.kick(r.t, -800); S.play('tok', { x: f.x, v: .6 * f.loud, p: 1.8 }); for (const u of [r.u1, r.u2]) { const a = f.s.at(u, r.v, P1); FX.add({ k: K.paper, x: a.x, y: a.y, vx: rnd(-160, 160), vy: -320, g: 1500, s0: 20, s1: 18, life: .7, vr: 12, c: [1, .85, .1] }); } }
  nudge(f, p) { const r = this.L.find(r => r.f === f); if (!r) return false; r.T = Math.min(r.T, 6); f.s.w0 += (p.x < f.s.cx ? 1 : -1) * 4.5; this.ev += .25; S.play('creak', { x: f.x, v: .3, gap: .2 }); return false; }
  gust(dir, k, dt) { this.fan = Math.min(1.5, this.fan + k * dt * 5); for (const it of HANG) if (it.host === this) { it.fl = Math.min(1.4, (it.fl || 0) + k * dt * 6); it.swv += dir * k * dt * 16; } for (const g of this.G) g.swv += dir * k * dt * 16; this.wx += dir * k * 900 * dt; for (let i = 0; i < ICE; i++) this.iv[i] += dir * k * dt * 10; }
  update(dt) {
    const M = this.M, p = this.ptr, B = this.B; M.fill(0); B.length = 0; let sum = 0; for (const it of HANG) if (it.host === this) { const q = Math.round(it.pin.t * (LN - 1)); M[q] += .5; sum += .15; B.push(it); } for (const g of this.G) { const w = g.it.wt || .2; M[Math.round(g.pin.t * (LN - 1))] += .5 + w * 4; sum += .15 + w * .6; g.w = Math.min(g.it.w, 150); B.push(g); } for (const r of this.L) { const q = r.t * (LN - 1), i = Math.min(LN - 2, q | 0); M[i] += 6 * r.f.c.wt; M[i + 1] += 6 * r.f.c.wt; sum += r.f.c.wt; }
    // 겹친 빨래는 줄을 따라 스르르 비켜나요
    for (const a of B) for (const b of B) if (b !== a && a.pin.t <= b.pin.t) { const g = (a.w + b.w) * .47 / (this.x1 - this.x0), d = b.pin.t - a.pin.t; if (d < g) { const m = Math.min(.5, (g - d) * dt * 4) + .0004; const l = this.x1 - this.x0; a.pin.t = Math.max(a.w * .47 / l, a.pin.t - m); b.pin.t = Math.min(1 - b.w * .47 / l, b.pin.t + m); } }
    const to = .010 + .034 * Math.pow(sum, .9); this.ev += ((to - this.el) * 130 - this.ev * 3.2) * dt; this.el = clamp(this.el + this.ev * dt * .35, .004, .26); this.fan *= Math.exp(-.8 * dt); this.wx = this.wx * Math.exp(-2 * dt) + (Sky.wind * 3 + Math.sin(W.t * 1.3) * 30) * dt * 2;
    if (p) { const gy = clamp(p.y, this.hold0 - 80, this.hold0 + 95); if (this.ice > .5) { if (p.moved && p.dx) this.strum(p.x - p.dx, p.x); this.gi = clamp(Math.round(this.tOf(p.x) * (LN - 1)), 1, LN - 2); this.gx = lerp(this.x0, this.x1, this.gi / (LN - 1)); this.gy = Math.min(gy, this.hold0 + 14); } else { this.gx = clamp(p.x, this.x0 + 12, this.x1 - 12); this.gy = gy; if (p.moved) S.keep('lin', 'stretchL', .3, 1 + Math.abs(gy - this.hold0) / 200, p.x); } if (p.moved) W.rubbed(); }
    this.acc = Math.min((this.acc || 0) + dt, .05); if (!p && !this.L.length && !W.seen(this.x, this.w / 2 + 200)) this.acc = 0;   // 안 보이고 매달린 친구도 없으면 줄 셈은 쉬어요
    while (this.acc > 1 / 120 - 1e-6) { this.step(1 / 120); this.acc -= 1 / 120; } guests(this, dt); const cold = W.night > .55 && this.p.T.tree.mode !== 'green'; this.ice = clamp(this.ice + (cold ? dt * .35 : -dt * .3), 0, 1); if (!cold && this.ice > .1 && chance(dt * 5)) { const i = Math.random() * ICE | 0, q = this.pt((i + .5) / ICE, P1); FX.add({ k: K.drop, x: q.x, y: q.y + 40, g: 900, s0: 9, s1: 7, life: .7, c: [.75, .92, 1] }); }
    for (let i = 0; i < ICE; i++) { this.iv[i] += (-this.ia[i] * 60 - this.iv[i] * 2) * dt; this.ia[i] = clamp(this.ia[i] + this.iv[i] * dt, -.6, .6); this.ig[i] = Math.max(0, this.ig[i] - dt * 1.4); } for (let i = this.L.length - 1; i >= 0; i--) this.dry(this.L[i], dt);
  }
  // 걸린 친구의 한 장면: 대롱대롱, 뚝뚝, 다 마르면 퐁
  dry(r, dt) {
    const f = r.f, s = f.s; if (!f.seat) return; this.pt(r.t, P1); seatTo(f, P1.x, P1.y + 6 + f.h * (.9 - r.v)); s.w0 *= Math.exp(-(s.byHand ? 3 : .55) * dt); s.w0 += (Sky.wind + this.wx * .4) * .004 * dt * 60 * .3;
    const p = f.ptr; if (!p || !p.rub || r.dp !== p) r.dn = 0; r.dp = p || null; if (p) { r.T = Math.min(r.T, 5); if (p.rub) { s.inv(p.x, p.y, P3); r.dn = P3.v > 1.03 || p.y - p.y0 > f.h * .52 && p.y - p.y0 > (p.wp || 0) * .82 ? (r.dn || 0) + dt : 0; if (r.dn > .07) { r.dn = 0; p.rub = false; f.pickUp(p); } } return; }   // 빨래 걷듯 아래로 당겨도 빠져요
    if (f.mode === 'sleep') return; r.T += dt; r.d -= dt;
    if (!r.T1 && r.T > 1.1) { r.T1 = 1; s.w0 += 2; } if (chance(dt * .5)) { s.wobble(rnd(-160, 160)); s.w0 += rnd(-1.6, 1.6); } const w = f.skin.much('wet'); if (w > .06) r.wet = true;
    if (r.wet && !r.out) { if (r.d < 0) { r.d = .16; f.skin.fade('wet', .016 * (1 + this.fan * 6)); const a = s.at(rnd(.25, .75), .96, P2); if (w > .03) { FX.add({ k: K.drop, x: a.x, y: a.y, vy: 60, g: 1300, s0: 13, s1: 10, life: .8, c: [.7, .9, 1], floor: 716, end: q => FX.add({ k: K.ring, x: q.x, y: q.y, s0: 6, s1: 30, life: .25, asp: .3, c: [.8, .94, 1], a: .7 }) }); if (chance(.4)) S.play('drip', { x: a.x, v: .1 + .2 * f.loud, gap: .1 }); } } if (w < .035 && r.T > 1.5) { r.out = .9; f.skin.fade('wet', 1); f.fluff(); } }
    if (!r.wet && r.T > 15 && !r.out) r.out = .3; if (r.out) { r.out -= dt; if (r.out <= 0) { f.leave(); f.trOff = W.t + 1; f.lane = rnd(725, 760); f.launch(rnd(-120, 120), -560, rnd(-3, 3)); S.play('hop', { x: f.x, v: .7 * f.loud }); f.laugh(true); } }
  }
  // ---- 그리기 ----
  posts(R, x) { W.shadow(x, 697, 96, .28, 24); if (this.post.ready) R.spr(this.post, x, 702, 139, 516, OP0); }
  draw(R) { tube(R, PIPE, this.P, LN, 4.6, ROPE); }
  clipAt(R, x, y, rot) { OPG.rot = Math.PI + rot; if (this.peg.ready) R.spr(this.peg, x, y, 25, 53, OPG); }
  front(R) {
    if (this.ice > .02 && ICICLE) { const a = this.ice; for (let i = 0; i < ICE; i++) { const q = this.pt((i + .5) / ICE, P1), h = ICL[i] * smooth(0, 1, a), g = this.ig[i]; OI.rot = this.ia[i]; OI.c = col(1, 1, 1, a); R.spr(ICICLE, q.x, q.y - 3, 14 + ICL[i] * .17, h, OI); if (g > 0) FX.icon(K.glow, q.x - Math.sin(this.ia[i]) * h * .5, q.y + h * .5, 90, [.6, .9, 1], g * .8, 0, true); if (W.night > .2 && i % 2 === 0) W.light(q.x, q.y + 30, 90 + g * 60, [.55, .8, 1], .30 + g * .5); } }
    for (const it of HANG) if (it.host === this) { const w = it.cloth ? it.w * .28 / (this.x1 - this.x0) : 0; for (let k = w ? -1 : 0; k <= (w ? 1 : 0); k += 2) { const q = this.pt(it.pin.t + k * w, P1); this.clipAt(R, q.x, q.y, q.rot * .6 + it.sw * .3); } }
    for (const g of this.G) { const w = g.it.w > 150 || g.it.kind === 'pillow' ? .24 : 0; for (let k = w ? -1 : 0; k <= (w ? 1 : 0); k += 2) { const q = this.pt(g.pin.t + k * w * g.it.w / (this.x1 - this.x0), P1); this.clipAt(R, q.x, q.y, q.rot * .6 + g.sw * .3); } }
    for (const r of this.L) { const a = r.f.s.at(r.u1, r.v, P1), x = a.x, y = a.y, b = r.f.s.at(r.u2, r.v, P2), rt = Math.atan2(b.y - y, b.x - x) * .5; this.clipAt(R, x, y - 8, rt - .1); this.clipAt(R, b.x, b.y - 8, rt + .1); }
  }
}
const OP0 = { ax: .5, ay: 1 }, OPG = { ax: .5, ay: .31, rot: 0 }, OI = { ax: .5, ay: 0, rot: 0, c: WHITE }, ROPE = col(1, .97, .90), CX = new Float32Array(35), CY = new Float32Array(35);
let ICICLE = null;
// 빨래 하나: 줄에 걸리면 바람에 펄럭이는 천, 떼서 친구에게 씌울 수도 있어요
class Cloth extends Hang {
  constructor(o) { super({ snd: 'flap', ...o }); this.cloth = true; this.fl = 0; this.ph = rnd(9); }
  tick(dt) { super.tick(dt); this.fl = Math.max(0, (this.fl || 0) - dt * .5); this.ph += dt * (4 + this.fl * 7); }
  ping() { const l = this.host; if (l && l.ice > .5) { chime(this.tone, .16, 1.2); S.play('ice', { x: this.x, v: .3 }); } else { S.play('cloth', { x: this.x, v: .8 }); this.fl = Math.min(1.4, this.fl + .8); } }
  onTap() { S.play('cloth', { x: this.x, v: .7 }); }
  draw(R) {
    if (!this.host || this.host.ice === undefined) { super.draw(R); return; } if (!this.tx.ready) return; const h = this.h * this.k, w = this.w * (2 - this.k), l = this.host, dt = w / (l.x1 - l.x0), st = 1 - l.ice * .92, A = (2.2 + this.fl * 15) * st * this.soft, sn = Math.sin(this.sw), cs = Math.cos(this.sw);
    for (let j = 0, k = 0; j < 7; j++) { const v = j / 6; for (let i = 0; i < 5; i++, k++) { const u = i / 4 - .5, q = l.pt(this.pin.t + u * dt, P1), wv = Math.sin(v * 3.4 - this.ph + u * 2.2) * A * v; CX[k] = q.x - sn * h * v + wv; CY[k] = q.y - 5 + cs * h * v - Math.abs(wv) * .3 + Math.sin(this.ph * .9 + u * 5) * A * .25 * v; } }
    mesh(R, this.tx, 5, 7, CX, CY, l.ice > .02 ? col(1 - .22 * l.ice, 1 - .08 * l.ice, 1) : WHITE);
  }
  fit(f, u, v) { const m = f.m.an; if (this.key === 'scarf') { const c = chin(f); return { u: .5 + (m.m[0] - .5) * .6, v: c ? c.v : m.m[1] + .075, w: c ? c.w : .54, ay: .03 }; } if (this.key === 'towel') return { u: m.f[0], v: m.f[1] + .015, w: .58, ay: .98 }; return { u: m.f[0], v: m.f[1] - .075, w: .42, rot: .14, ay: .96 }; }
}
// 기둥 꼭대기의 노란 공은 밤이면 저절로 켜지는 등불. 톡하면 켜졌다 꺼졌다
class Lamp extends Thing {
  constructor(x, i) { super({ x, y: 268, w: 84, h: 88, z: 686.2, drag: false, slop: 4 }); this.i = i; this.cy1 = 224; this.at0 = .58 + i * .14; this.lit = false; this.k0 = 0; this.by = -99; }
  tap() { this.lit = !this.lit; this.by = W.t; S.play('click', { x: this.x, v: .7 }); if (this.lit) { chime(9, .1, 1.1); FX.sparkle(this.x, this.cy1, 6, 48); } }
  update(dt) { const a = W.night > this.at0; if (a !== this.auto) { this.auto = a; if (W.t - this.by > 20) { this.lit = a; if (a && W.t > 2 && W.seen(this.x, 0)) chime(6 + this.i * 2, .045, 1.2); } } this.k0 += ((this.lit ? 1 : 0) - this.k0) * Math.min(1, dt * 6); }
  draw() { }
  glow() { const k = this.k0, n = W.night; if (k < .02) return; FX.icon(K.glow, this.x, this.cy1, 250, SUN, (.35 + .45 * n) * k, 0, true); FX.icon(K.dot, this.x, this.cy1, 84, PALE, (.45 + .4 * n) * k, 0, true); }
}
function lineInit(p) {
  const l = p.T.line = W.add(new Line(p, p.X(930), p.X(1240), 300), p); HOSTS.push(l);
  p.T.lamps = [930, 1240].map((x, i) => W.add(new Lamp(p.X(x), i), p));
  ICICLE = W.R.fromSource(cvs(60, 160, (g, w, h) => {   // 끝이 둥근 물방울꼴: 위에서 아래로 파래지고, 왼쪽에 흰 광택
    const c = w / 2, q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#E5FAFF'); q.addColorStop(.35, '#C4EBFC'); q.addColorStop(1, '#83BCEB'); g.beginPath(); g.moveTo(c - 25, 14); g.bezierCurveTo(c - 24, 2, c + 24, 2, c + 25, 14); g.bezierCurveTo(c + 25, h * .36, c + 9, h * .56, c + 11, h * .84); g.bezierCurveTo(c + 13, h * 1.005, c - 13, h * 1.005, c - 11, h * .84); g.bezierCurveTo(c - 9, h * .56, c - 25, h * .36, c - 25, 14); g.closePath(); g.fillStyle = q; g.globalAlpha = .95; g.fill(); g.save(); g.clip(); const r = g.createLinearGradient(c, 0, w - 4, 0); r.addColorStop(0, 'rgba(92,160,220,0)'); r.addColorStop(1, 'rgba(92,160,220,.5)'); g.fillStyle = r; g.fillRect(0, 0, w, h); g.restore();
    g.globalAlpha = .95; g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineWidth = 7; g.beginPath(); g.moveTo(c - 15, 22); g.quadraticCurveTo(c - 14, h * .32, c - 7, h * .5); g.stroke(); g.beginPath(); g.arc(c - 4, h * .84, 3.4, 0, 7); g.fillStyle = '#fff'; g.fill(); }), { mip: true });
  const tow = paintTex('world/art/towelbar.webp', (g, w, h, im) => { g.drawImage(im, 0, 0); g.clearRect(0, 0, w * .19, h * .31); g.clearRect(w * .81, 0, w, h * .31); });
  for (const [key, art, w, h, t, o] of [['lsock', 'chars/xm_sock.webp', 62, 74, .13, { soft: .55, tone: 9 }], ['towel', null, 112, 91, .46, { soft: 1.2, tone: 6 }], ['scarf', 'world/art/sn_scarf.webp', 88, 98, .80, { soft: .8, tone: 7 }]]) { const it = W.add(new Cloth({ key, art, w, h, x: l.x, y: 400, lane: 745, ...o }), p); if (!art) { it.tx = tow; } p.T.cloth.push(it); it.size(); it.t0 = t; it.hang(l, { t, z: 0 }); }
}

// ================= 종 =================
// 처마 밑에 매달린 종. 줄은 고무처럼 늘어나고, 놓으면 뎅그렁! 세게 당길수록 크게 울려서 온 마을 친구들이 달려와요
const BN = 9, ROPEP = new Float32Array(BN * 2);
class Bell extends Thing {
  constructor(p, x, y) {   // (x,y)는 받침 꼭대기
    const w = 118, h = w * 480 / 318; super({ x, y: y + 318, w: 74, h: 74, z: 696, lane: 696, carry: false, slop: 3 }); this.p = p; this.tx = W.tex('bell'); this.bw = w; this.bh = h; this.px = x; this.py = y + h * .345; this.top = y; this.bx = this.rx0 = x; this.by = this.ry0 = y + 288; this.vx = this.vy = 0; this.th = 0; this.tv = 0; this.held = false; this.cd = 0; this.len = 0; this.dong = 0; this.side = 0;
  }
  // 종 속 자리(v)가 흔들려서 어디로 갔는지
  at(v, o) { const l = (v - .345) * this.bh; o.x = this.px - Math.sin(this.th) * l; o.y = this.py + Math.cos(this.th) * l; return o; }
  hit(x, y) { if (near(x, y, this.bx, this.by, 58)) return 60; return Math.abs(x - this.px) < this.bw * .5 + 8 && y > this.py - 8 && y < this.top + this.bh ? 0 : false; }
  down(p) { this.onBall = near(p.x, p.y, this.bx, this.by, 62); this.boing(3); }
  canDrag() { return true; }
  dragStart(p) { this.held = true; this.gx = this.onBall ? this.bx - p.x : 0; this.gy = this.onBall ? this.by - p.y : 0; S.play('pick', { x: this.x, v: .5 }); S.play('creak', { x: this.x, v: .35 }); }
  dragging(p, dt) {
    this.gx *= 1 - Math.min(1, dt * 7); this.gy *= 1 - Math.min(1, dt * 7); const tx = p.x + this.gx, ty = p.y + this.gy, dx = tx - this.rx0, dy = ty - this.ry0, d = Math.hypot(dx, dy) || 1, m = 260 * (1 - Math.exp(-d / 235)), k = 1 - Math.exp(-26 * dt); this.bx += (this.rx0 + dx / d * m - this.bx) * k; this.by += (this.ry0 + dy / d * m - this.by) * k; this.vx = this.vy = 0; const L = this.len = clamp((Math.hypot(this.bx - this.rx0, this.by - this.ry0) - 12) / 190, 0, 1); W.rubbed(); if (L > .06) S.keep('bel', 'stretchL', .18 + L * .3, .75 + L * .7, this.x); this.tv += ((this.bx - this.px) * .0022 - this.th) * 60 * dt; if (L > .8) W.shake(1.2);
  }
  dragEnd(p, cancel) { this.held = false; const L = this.len; this.len = 0; this.vx = (this.rx0 - this.bx) * 9; this.vy = (this.ry0 - this.by) * 13; if (cancel) return; if (L < .1) { this.soft(1); return; } this.ring(L, Math.sign(this.bx - this.px) || 1); }
  tap() { this.boing(5); this.soft(1); }
  soft(q = .45) { S.play('bellbig', { x: this.x, v: .34 * q, p: 1.12, gap: .12 }); this.tv += (chance(.5) ? 1 : -1) * 2.4; this.vy -= 160; this.wave(.35); for (const f of W.friends) if (!f.busy && !f.air && Math.abs(f.x - this.x) < 420) { f.lookAt = { x: this.px, y: this.py }; W.after(1.4, () => { f.lookAt = null; }, f); if (chance(.4)) f.hop(0, .8); } snowHey(this.px, .15); }
  wave(k) { const a = this.at(.72, {}); for (let i = 0; i < 1 + k * 3; i++) W.after(i * .13, () => FX.ring(a.x, a.y, 150 + 380 * k, [1, .92, .5], .6, .55 + k * .3), this); FX.notes(a.x, a.y - 20, 1 + (k * 3 | 0)); }
  ring(k, d, q = 1) {
    S.play('bellbig', { x: this.x, v: (.45 + k * .55) * q, p: 1.02 - k * .06 }); this.tv += d * (5 + 13 * k); this.dong = 1 + Math.round(k * 4); this.dk = k * q; this.side = 0; this.wave(k); W.shake(2 + 6 * k); const a = this.at(.1, P1); if (WIN) for (let i = 0; i < 4 + k * 12; i++) FX.add({ k: K.ball, x: a.x + rnd(-60, 60), y: this.top + rnd(-4, 14), vx: rnd(-90, 90), vy: rnd(-60, 40), g: 700, s0: rnd(8, 18), s1: 6, life: 1.1, c: [.96, .98, 1] }); if (k > .32) this.call(k); snowHey(this.px, k);
  }
  update(dt) {
    this.spring(dt); this.cd -= dt; const n = Math.max(1, Math.ceil(dt / .01)), h = dt / n; for (let i = 0; i < n; i++) { this.tv += (-46 * Math.sin(this.th) - 1.15 * this.tv) * h; this.th += this.tv * h; if (!this.held) { const c = this.at(.96, P1), rx = this.rx0 + (c.x - this.px) * 1.5, ry = this.ry0; this.vx += ((rx - this.bx) * 130 - this.vx * 3.4) * h; this.vy += ((ry - this.by) * 210 - this.vy * 4.2) * h; this.bx += this.vx * h; this.by += this.vy * h; } }
    this.th = clamp(this.th, -1.1, 1.1); this.x = this.bx; this.y = this.by + 37; const s = Math.sign(this.tv); if (this.dong > 0 && s && s !== this.side) { if (this.side) { this.dong--; const v = this.dk * .5 * this.dong / 5; if (v > .04) { S.play('bellbig', { x: this.px, v: .12 + v, p: 1.03, gap: .16 }); this.wave(v * .7); } } this.side = s; }
  }
  // ---- 다 모여라! ---- 가까운 친구는 달려오고, 먼 친구는 화면 밖에서 뛰어 들어와요
  call(k) {
    if (this.cd > 0) return; this.cd = 7; const p = this.p, v = W.view, L = W.friends.filter(f => !f.hide && !f.temp && !f.held && !f.glass && f.mode !== 'bubble' && !f.inBub && !(Dir.nap && f.mode === 'sleep') && !(f.slot && W.placeAt(f.x) === p && W.seen(f.x, 0))); if (!L.length) return; const a = Math.max(v.x + 130, p.x + 90), b = Math.min(v.x + W.vw - 130, p.x + p.w + (v.x > p.x + 900 ? 320 : -60)), n = L.length; L.sort((f, g) => f.x - g.x);
    L.forEach((f, i) => W.after(.25 + i * .12, () => {
      if (f.dead || f.held || f.glass || f.ptr) return; if (f.mode === 'sleep') f.wake(true); if (f.slot) f.leave(); f.act = null; f.lookAt = null; const to = n > 1 ? lerp(a, b, (i + .5) / n) : Math.min((a + b) / 2, this.px + 60), lane = [714, 772, 744][i % 3]; if (!W.seen(f.x, 260)) { const lf = v.x > p.x + 260 && i % 2 === 0, x = lf ? v.x - 120 - (i % 3) * 70 : v.x + W.vw + 120 + (i % 3) * 90; f.lane = lane; f.s.stand(x, lane - 4); f.syncXY(); f.ins = null; f.onTop = null; } this.dash(f, to, lane, i);
    }, f)); W.after(1.5, () => { const f = pick(L); if (f && !f.dead) f.say(['같이 놀자! 나도 왔어!'], { again: 9, p: 1 }); }, this);
  }
  // 폴짝폴짝 전속력으로
  dash(f, x, lane, i) {
    f.calm = W.t + 12; f.tNext = 9; f.act = { t: 0, f: (f, dt) => {
      const d = x - f.x; f.lane += clamp(lane - f.lane, -260 * dt, 260 * dt); if (Math.abs(d) < 46) { f.s.setV(0, f.s.vcy); f.tNext = rnd(3.5, 6); f.lookAt = { x: this.px, y: this.py + 80 }; W.after(.05 + (i % 4) * .13, () => { if (f.busy) return; f.hop(0, 1.6); if (i % 3 === 0) f.cry(.6); else f.laugh(); FX.hearts(f.s.cx, f.headY, 2); }, f); W.after(2.4, () => { f.lookAt = null; }, f); return true; }
      if (f.hopT <= 0) { f.hopT = .05; f.s.setV(Math.sign(d) * clamp(Math.abs(d) * 2.6, 240, 760), -330 - 40 * f.c.hop); f.s.squash(-150); f.s.wobble(-Math.sign(d) * 120); S.play('hop', { x: f.x, v: .16, p: 1.3 / Math.sqrt(f.c.wt + .3), gap: .05 }); if (chance(.5)) FX.dust(f.x, f.y - 3, .35, [1, 1, 1]); } return false;
    } };
  }
  draw(R) {
    const t = this.tx; if (!t.ready) return; const w = this.bw, h = this.bh, c = this.at(.93, P1), cx = c.x, cy = c.y, n = BN - 1, slack = Math.max(0, this.ry0 - this.by); for (let i = 0; i <= n; i++) { const q = i / n; ROPEP[i * 2] = lerp(cx, this.bx, q) + Math.sin(q * Math.PI) * (slack * .4 + Math.sin(W.t * 2 + q * 3) * 1.5); ROPEP[i * 2 + 1] = lerp(cy, this.by - 16, q); } const st = Math.max(0, this.by - this.ry0); tube(R, CANDY, ROPEP, BN, 6.6 * clamp(1 - st / 620, .62, 1), WHITE, 1 / (54 + st * .2));
    OBL.rot = this.th; OBL.uv = UBL; OBL.ay = 0; R.spr(t, this.px, this.py, w, h * .655, OBL); OBL.rot = 0; OBL.uv = UBT; R.spr(t, this.px, this.top, w, h * .372, OBL); const k = this.k, r = 62; FX.icon(K.ball, this.bx, this.by, r * (2 - k), RED, 1, 0, false, k / (2 - k)); FX.icon(K.star, this.bx, this.by + 1, 27, GOLD, 1, Math.sin(W.t * 1.4) * .12);
  }
}
const OBL = { ax: .5, ay: 0, rot: 0, uv: null }, UBL = [0, .345, 1, 1], UBT = [0, 0, 1, .372], RED = [1, .26, .30], GOLD = [1, .88, .35];

// ================= 기차 =================
// 역 앞 장난감 기차. 철길은 왼쪽으로 나가서 멀리 언덕을 돌아 오른쪽 눈 터널로 돌아와요.
// 기차의 논리 자리는 늘 곧은 철길(tx) 위에 있고, 터널 앞(원근)과 먼 언덕에서는 통째로 작게 옮겨 그려요(태운 친구까지)
const RY = 686, EX = 92, CRX = 270, BEND = 330, BQ = 230, FAR = 5, RPX = new Float32Array(16), RPY = new Float32Array(16), RODP = new Float32Array(4);
// 철길 위 자리(장소 안 X) → 화면 자리와 크기
const bend = (X, o) => { if (X <= BEND) { o.x = X; o.y = RY; o.s = 1; return o; } const q = Math.min(1, (X - BEND) / BQ); o.s = 1 - .38 * q; o.x = BEND + BQ * (q - .19 * q * q) + Math.max(0, X - BEND - BQ) * .62; o.y = RY - 8 * q; return o; };
// (X0,Y0) 둘레를 (x,y)로 옮기고 s배로 줄여서 그리기. m이면 좌우 뒤집기
function shrunk(R, X0, Y0, x, y, s, m, fn) { const V = R.view, cx = V[0], cy = V[1], w = 2 / V[2], h = -2 / V[3], k = m ? -s : s, a = X0 + (cx - x) / k, b = Y0 + (cy - y) / s; R.setView(a - w / k / 2, b - h / s / 2, w / k, h / s); fn(R); R.setView(cx - w / 2, cy - h / 2, w, h); }
class Cart extends Thing {
  constructor(t, o) { super({ w: 180, h: 120, z: 681, lane: 681, carry: false, slop: 7, ...o }); this.t = t; }
  hit(x, y) { const t = this.t; if (t.st !== 'home' || Math.abs(x - this.x) >= this.w * .5 || y <= RY - this.h - 4 || y >= RY + 12) return false; return this === t.car && y > RY - 76 && t.wide(x) && !W.friendAt(x, y) ? 4 : true; }   // 큰 짐을 실었으면 객차 앞면은 짐이 아니라 객차
  canDrag() { return this.t.st === 'home'; }
  dragStart(p) { const t = this.t; if (t.grab && t.grab !== p && W.ptr.get(t.grab.id) === t.grab) return; t.grab = p; t.g0 = t.tx; t.gp = p.x; S.play('pick', { x: this.x, v: .4 }); }
  dragging(p, dt) { const t = this.t; if (t.grab !== p) return; const to = clamp(t.g0 + p.x - t.gp, -260, 260), v = (to - t.tx) * Math.min(1, dt * 14) / Math.max(dt, .004); t.tv = clamp(v, -900, 900); W.rubbed(); }
  dragEnd(p, cancel) { const t = this.t; if (t.grab !== p) return; t.grab = null; t.rest = 2.6; if (!cancel && t.L.length && t.tx < -110 && t.tv < -260) t.leave(); }
  tap(p) { this.t.tap(this, p); }
}
class Train {
  constructor(p) {
    this.p = p; this.tx = 0; this.tv = 0; this.st = 'home'; this.L = []; this.q = []; this.cargo = []; this.dist = 0; this.sm = 0; this.cd = 0; this.rest = 0; this.T = 0; this.outT = 0; this.jolt = 0; this.eng = W.tex('chars/tr_engine.webp'); this.cr = W.tex('chars/tr_car.webp'); this.rail = railTex(); this.stn = W.tex('chars/tr_station.webp'); this.tun = leafy('snowtunnel', moundOf, 185, [70, 150, 26], [168, 226, 70]); const X = p.X;
    this.loco = W.add(new Cart(this, { x: X(EX), y: RY, w: 172, h: 136, z: 684 }), p); this.car = W.add(new Cart(this, { x: X(CRX), y: RY, w: 200, h: 100, z: 681 }), p); this.loco.draw = R => this.drawLoco(R); this.car.draw = R => this.drawCar(R);
    this.sl = W.slot({ key: 'tr', x: 0, y: RY - 230, w: 176, h: 230, pad: 14, many: true, solo: true, noSh: true, z: 682, accept: f => f.isFriend && this.L.length < 2 && this.st === 'home' && !f.temp, put: f => this.seat(f), out: f => this.out(f), tap: f => { this.jolt += 2; f.s.squash(-260); return false; } });
    this.bin = W.bin({ x0: 0, x1: 0, mouth: RY - 92, bottom: RY - 30, z: 682.5, slot: this.sl, take: t => t.isFriend ? t.thrown && !(t.trOff > W.t) && !this.sl.off && this.sl.accept(t) : this.fits(t), dz: t => t.w < 125 ? 0 : -1.2 + Math.max(0, 200 - t.w) * .001, got: t => { const big = t.w >= 125; S.play('tok', { x: t.x, v: .6, p: big ? .7 : 1 }); this.car.boing(big ? -7 : 3); if (big) { this.jolt += 5; S.play('creak', { x: t.x, v: .25 }); } } });   // 큰 짐은 탄 친구 뒤에 실려요
    this.stT = W.add(new Station(p, X(186), 628), p); W.add(new Lay(X(526), 680, R => this.hill(R, 0)), p); W.add(new Lay(X(240), 680.5, R => this.rails(R)), p); W.add(new Lay(X(270), 683, R => this.carFront(R)), p); W.add(new Lay(X(560), 686, R => this.hill(R, 1)), p); this.farL = W.add(new Lay(X(200), 669, R => { if (this.st === 'far') { this.drawLoco(R, 1); this.drawCar(R, 1); } }), p); this.place();
  }
  get cx() { return this.p.X(CRX) + this.tx; }
  // 실을 수 있는지: 큰 짐(케이크·수박·베개·곰 인형·소포)은 둘까지, 모두 다섯까지
  fits(t) { if (t.kind === 'parcel' ? t.st !== 'here' : t.noCar || t.w > 215 || t.hose) return false; let n = 0, b = 0; for (const q of W.things) if (q.ins === this.bin && q !== t) { n++; if (q.w >= 125) b++; } return n < 5 && !(t.w >= 125 && b > 1); }
  wide(x) { for (const q of W.things) if (q.ins === this.bin && !q.held && q.w >= 125 && Math.abs(x - q.x) < q.w * .5 + 12) return true; return false; }
  // ---- 태우기 ----
  seat(f) {
    this.L.push(f); f.zAdd = this.L.length * .05; this.spots(); this.car.boing(-6); this.jolt += 4; S.play('tok', { x: f.x, v: .15 + .45 * f.loud, p: .8 }); if (this.quiet || W.t < 1) return; f.laugh(); if (W.t - (f.dropT || -9) < 1) V.say([`${J(f.name, '이')} 탔어요!`], { again: 40, gap: 1 });
  }
  spots() { const n = this.L.length; this.L.forEach((f, i) => { const k = clamp(120 / Math.sqrt(f.W0 * f.H0), .4, .62), a = f.front ? f.base : f.sizeTo; f.offX = n > 1 ? (i - .5) * 84 : 0; if (!f.seat) f.sitAt(this.cx + f.offX, RY - 30, { floor: RY - 30, big: k / a, k: .22 }); }); }
  out(f) { const i = this.L.indexOf(f); if (i >= 0) this.L.splice(i, 1); f.zAdd = 0; f.hide = false; this.car.boing(5); this.spots(); }
  // ---- 톡 ---- 기관차: 빵빵! 태운 친구가 있으면 출발, 없으면 새 친구가 폴짝
  tap(th, p) {
    if (this.st !== 'home') return; this.rest = 1.5; if (th === this.car) { this.car.boing(6); this.jolt += 5; S.play('tok', { x: p.x, v: .7, p: .7 }); for (const t of W.things) if (t.ins === this.bin) { t.vy = -420; t.on = false; t.sleep = 0; } for (const f of this.L) { f.s.squash(-380); f.laugh(); } return; }
    if (this.tT > W.t) { this.loco.boing(4); return; } this.tT = W.t + .55; this.toot(1); if (this.L.length) { W.after(.75, () => { if (this.L.length && this.st === 'home') this.leave(); }, this.loco); return; } W.after(1, () => this.fresh(), this.loco);
  }
  toot(v, q = 1) { const l = this.loco; S.play('toot', { x: l.x, v: v * q }); l.boing(10); l.vr2 = 1; for (let i = 0; i < 6; i++) W.after(i * .07, () => this.puff(1.25), l); for (const f of W.friends) if (!f.busy && Math.abs(f.x - l.x) < 460) { f.lookAt = l; W.after(1.5, () => { if (f.lookAt === l) f.lookAt = null; }, f); if (chance(.4)) f.hop(0, .9); } snowHey(l.x, .4 * v); }
  puff(k = 1) { if (this.st === 'far') return; const o = bend(EX + this.tx, P1), s = o.s; FX.add({ k: K.puff, x: this.p.X(o.x) - 33 * s, y: o.y - 128 * s, vx: rnd(-18, 18) - this.tv * .12, vy: -90 * k - rnd(0, 50), dr: 1.2, s0: 20 * s * k, s1: 78 * s * k, life: 1.1, c: [1, 1, 1], a: .92, fout: .6, rot: rnd(6), vr: rnd(-1, 1), wob: 10, wind: .5, z: 0 }); }
  // 아직 안 나와 있던 친구가 객차에서 고개를 쏙 내밀었다가 폴짝
  fresh() {   // 부탁 놀이에서는 새 친구가 더 나오지 않고 뿌뿌만 해요(화면이 붐비지 않게)
    if (W.ask || this.st !== 'home' || this.L.length || this.cd > W.t || this.coming || W.friends.length > 10) return; const L = Dir.away().filter(id => id !== Dir.guest && id !== this.p.T.parcel.id); if (!L.length) return; this.cd = W.t + 6; this.spawn(pick(L), () => 0);
  }
  spawn(id, then) {
    this.coming = true; const p = this.p; Dir.bring(id, this.cx, 730).then(f => {
      this.coming = false; if (this.st !== 'home') { f.launch(0, -300); return; } this.quiet = true; f.sizeTo = 1; f.put(this.sl); this.quiet = false; f.applySize(f.sizeTo); f.s.set(this.cx, RY + 34, 0); if (f.seat) { f.seat.y = f.seat.floor = RY + 84; f.rise = 1; } f.pausedMind = true; this.car.boing(-5); S.play('tok', { x: this.cx, v: .5, p: .8 });
      W.after(.35, () => { S.play('hop', { x: this.cx, v: .8, p: 1.2 }); this.jolt += 5; f.cry(.8); }, f); W.after(1.35, () => { f.pausedMind = false; f.rise = 0; if (f.held || f.slot !== this.sl) { then(f); return; } this.jump(f); V.say([`와! ${J(f.name, '이에요')}!`], { again: 14, pri: 1 }); then(f); }, f);
    }).catch(e => { this.coming = false; console.warn('친구가 못 내림', id, e); });
  }
  // 객차에서 폴짝 내리기
  jump(f, i = 0) { f.leave(); f.trOff = W.t + 2; f.lane = rnd(722, 765); f.launch(rnd(90, 210) + i * 40, -880, rnd(-2, 2)); f.grow(1); S.play('boing', { x: f.x, v: .5, p: f.low }); this.car.boing(8); W.after(.8, () => { if (!f.busy) { f.laugh(true); f.hop(0, 1.3); } }, f); }
  // ---- 떠나기 → (진짜 기차 놀이 / 먼 언덕) → 터널로 돌아오기 ----
  leave() { if (this.st !== 'home') return; this.st = 'leave'; this.T = 0; this.grab = null; this.tv = Math.min(this.tv, -40); S.play('toot', { x: this.loco.x, v: .9 }); V.say(['출발! 칙칙폭폭!'], { again: 0, pri: 1 }); this.bin.shut = true; for (const f of this.L) f.laugh(true); for (const f of W.friends) if (!f.busy && W.seen(f.x, 0)) { f.lookAt = this.loco; W.after(rnd(.2, .9), () => f.hop(0, 1.2), f); W.after(4, () => { f.lookAt = null; }, f); } }
  gone() {
    const ids = this.L.map(f => f.id), g = Dir.game; this.hold(true); this.T = 0; this.tv = 0; if (ids.length && g && g.onTrain) { this.st = 'game'; try { g.onTrain(ids); } catch (e) { console.warn('기차 놀이를 못 켬', e); this.st = 'far'; } } else this.st = 'far';
  }
  hold(on) { for (const f of this.L) f.hide = on; if (on) { const was = this.cargo; this.cargo = []; for (const t of W.things) if (t.ins === this.bin) { if (!was.includes(t)) t.dx0 = clamp(t.x - this.cx, -80, 80); this.cargo.push(t); } } for (const t of this.cargo) t.hide = on; if (!on) this.cargo.length = 0; }
  back() { this.st = 'back'; this.T = 0; this.tx = 560; this.tv = -430; this.hold(true); S.play('toot', { x: this.p.X(470), v: .7 }); }
  // 기차 놀이에서 돌아옴: 탔던 친구와 새로 만난 친구가 차례로 내려요
  arrive(ids) { for (const id of ids || []) if (!W.friends.some(f => f.id === id) && !this.q.includes(id)) this.q.push(id); const st = W.stopNear(this.p.x); if (!W.seen(this.p.X(200), -120)) W.camTo(st); for (const f of this.L) f.hide = true; this.back(); }
  stop() { this.st = 'home'; this.tx = 0; this.tv = 0; this.hold(false); this.bin.shut = false; this.jolt += 6; this.outT = 1.1; this.letting = true; S.play('poof', { x: this.loco.x, v: .7 }); for (let i = 0; i < 6; i++) FX.add({ k: K.puff, x: this.loco.x + rnd(-80, 100), y: RY - 6, vx: rnd(-140, 140), vy: -30, dr: 3, s0: 18, s1: 62, life: .7, c: [1, 1, 1], a: .7, rot: rnd(6) }); W.after(.35, () => this.toot(.7), this.loco); }
  update(dt) {
    const p = this.p; this.jolt *= Math.exp(-5 * dt); this.T += dt; let v = this.tv; if (this.st === 'home') {
      if (!this.grab) { v *= Math.exp(-1.5 * dt); const lim = this.tx < -215 ? -215 - this.tx : this.tx > 245 ? 245 - this.tx : 0; if (lim) v += lim * 60 * dt; this.rest -= dt; if (this.rest < 0 && Math.abs(this.tx) > .5) { const g = clamp(-this.tx * 1.6, -150, 150); v += (g - v) * Math.min(1, dt * 3); } }
      if (this.letting) { this.outT -= dt; if (this.outT <= 0 && !this.coming) { this.outT = .75; const f = this.L.find(f => !f.byHand && !f.held); if (f) this.jump(f, this.L.length); else if (this.q.length) { const id = this.q.shift(); if (!W.friends.some(f => f.id === id)) this.spawn(id, () => 0); } else this.letting = false; } }
    } else if (this.st === 'leave') { v += (-(120 + this.T * 330) - v) * Math.min(1, dt * 2.2); if (this.tx < -560) { this.gone(); v = 0; } } else if (this.st === 'far' || this.st === 'game') { v = 0; if (this.T > (this.st === 'far' ? FAR : 6)) { this.back(); v = this.tv; } }
    else if (this.st === 'back') { const want = -Math.max(26, Math.min(430, Math.abs(this.tx) * 1.75)); v += (want - v) * Math.min(1, dt * 5); if (this.tx < 2.5) { this.stop(); v = 0; } }
    if (this.st === 'home' && this.T > 2 && this.grab && this.L.length && this.tx < -200) this.leave(); this.tv = this.st === 'home' && this.tx === 0 && !this.grab && Math.abs(v) < 1 ? 0 : v; const d = this.tv * dt; this.tx += d; if (this.st === 'home' && !this.grab && Math.abs(this.tx) < .5 && Math.abs(this.tv) < 8) { this.tx = 0; this.tv = 0; } this.dist += d; const sp = Math.abs(this.tv);
    if (sp > 24) { S.keep('chug', 'chug', clamp(sp / 420, .10, .62), clamp(.72 + sp / 700, .72, 1.5), this.loco.x); this.sm -= Math.abs(d); if (this.sm < 0) { this.sm = 46; this.puff(.8 + sp / 900); this.loco.kv += 1.1; this.car.kv -= .7; } } this.place(dt);
  }
  place(dt = 0) {
    const X = this.p.X, l = this.loco, c = this.car; this.farL.x = W.cam.x + W.vw / 2; l.x = X(EX) + this.tx; c.x = X(CRX) + this.tx; l.spring(dt); c.spring(dt); const b = this.bin, s = this.sl; b.x0 = c.x - 80; b.x1 = c.x + 80; b.vx = this.tv; s.x = c.x - 88; s.off = this.st !== 'home' || Math.abs(this.tx) > 90; const small = EX + this.tx > BEND - 170 || this.st !== 'home' && this.st !== 'leave'; if (small !== this.small) { this.small = small; this.hold(small); }
    if ((this.kickT = (this.kickT || 0) - dt) < 0) { this.kickT = .3; for (const t of W.things) if (t.ins === this.bin && t.w > 215 && !t.held && !this.small) { t.outof(); t.vx = 240; t.vy = -620; t.lane = 745; t.on = false; t.sleep = 0; } }   // 기차 위에서 풀린 소포(빈 상자)는 폴짝 내려와요
    for (const f of this.L) { if (!f.seat) continue; seatTo(f, c.x + f.offX, lerp(f.seat.y, RY - 30 - this.car.kv * .8, Math.min(1, dt * (f.rise ? 6 : 16)))); if (!(f.wvT > W.t)) { f.wvT = W.t + rnd(.7, 1.5); f.s.wobble(rnd(-170, 170) - this.tv * .3); } if (small) f.lane = 730; } for (const t of this.cargo) { t.x = c.x + (t.dx0 || 0); t.y = RY - 32; }
  }
  // ---- 그리기 ----
  hill(R, fr) { const t = this.tun; if (!t.ready) return; const w = 320, h = w * t.h / t.w, x = this.p.X(366); if (!fr) { OTU.uv = null; R.spr(t, x, 694, w, h, OTU); const n = W.night, st = this.st; if (st === 'back' && this.tx > 120) { FX.icon(K.glow, x + 85, 640, 130, SUN, .5 + .4 * n, 0, true); if (n > .1) W.light(x + 85, 640, 170, SUN, .8 * n); } } else { OTU.uv = UTU; R.spr(t, x + w * .386, 694, w * .614, h, OTU); } }
  rails(R) {
    const t = this.rail; if (!t.ready) return; const m = 6, L = 246, U0 = .1005, U1 = .9222; for (let k = 0; k < 3; k++) { const l = k < 2 ? L : 100, u = k & 1 ? U1 : U0, z = lerp(u, k & 1 ? U0 : U1, l / L); for (let i = 0; i < m; i++) { const o = bend(-36 + k * L + l * i / (m - 1), P1); RPX[i] = RPX[i + m] = this.p.X(o.x); RPY[i] = o.y - 6 * o.s; RPY[i + m] = o.y + 27 * o.s; } mesh(R, t, m, 2, RPX, RPY, WHITE, u, .02, z, .98); }   // 침목 사이에서 끊고 번갈아 뒤집어 이어서 이음매가 안 보여요
  }
  // 기차 한 량을 지금 자리에(필요하면 작게)
  part(R, X, fn) { if (this.st === 'game') return; const x = this.p.X(X) + this.tx; if (this.st === 'far') { const q = clamp((this.T - .5) / (FAR - .7), 0, 1.001), fx = this.p.X(lerp(330, 1330, q)); if (q <= 0 || q > 1) return; const o = .27; shrunk(R, x, RY, fx - (X - EX) * o, 531, o, true, fn); return; } const o = bend(X + this.tx, P2); if (o.s === 1) fn(R); else { const a = o.x, b = o.y, s = o.s; shrunk(R, x, RY, this.p.X(a), b, s, false, fn); } }
  drawLoco(R, far) {
    if (this.st === 'far' && !far) return; this.part(R, EX, R => {
      const l = this.loco, t = this.eng, k = l.k, w = l.w, h = w * 444 / 560, x = l.x, y = RY; W.shadow(x, y + 4, w * .95, .28, 20); if (!t.ready) return; OLO.rot = clamp(this.tv * -.00004, -.03, .03) + Math.sin(this.dist * .12) * .006; R.spr(t, x, y + 1, -w * (2 - k), h * k, OLO); const a = this.dist / 15, r = 9; for (const u of [.158, .43, .705]) FX.icon(K.ball, x + (.5 - u) * w + Math.cos(a) * r, y - .115 * h + Math.sin(a) * r, 10, GOLD); RODP[0] = x + (.5 - .158) * w + Math.cos(a) * r; RODP[2] = x + (.5 - .705) * w + Math.cos(a) * r; RODP[1] = RODP[3] = y - .115 * h + Math.sin(a) * r; tube(R, PIPE, RODP, 2, 3.4, RODC);
      if (W.night > .2) { FX.icon(K.glow, x - w * .44, y - h * .42, 150, SUN, .6 * W.night, 0, true); if (this.st !== 'far') W.light(x - w * .6, y - h * .4, 150, SUN, .22 * W.night); }
    });
  }
  carBody(R, fr) { const c = this.car, t = this.cr, k = c.k, w = 208, h = w * 332 / 640; if (!t.ready) return; OCA.rot = Math.sin(W.t * 24) * .012 * Math.min(1, this.jolt * .3) + Math.sin(this.dist * .1) * .005; if (!fr) { W.shadow(c.x, RY + 4, w * .92, .28, 18); OCA.uv = null; OCA.ay = .952; R.spr(t, c.x, RY + 1, w * (2 - k), h * k, OCA); } else { OCA.uv = UCA; OCA.ay = (.952 - .145) / .855; R.spr(t, c.x, RY + 1, w * (2 - k), h * k * .855, OCA); const a = this.dist / 15; for (const u of [.238, .732]) for (let i = 0; i < 2; i++) FX.icon(K.ball, c.x + (u - .5) * w + Math.cos(a + i * Math.PI) * 9, RY - .147 * h + Math.sin(a + i * Math.PI) * 9, 8, GOLD); } }
  drawCar(R, far) { if (this.st === 'far' && !far) return; if (!this.small) { this.carBody(R, 0); return; } this.part(R, CRX, R => { this.carBody(R, 0); for (const t of this.cargo) if (!t.dead) { t.x = this.car.x + (t.dx0 || 0); drawAll(t, R); } for (const f of this.L) { f.hide = false; f.z = 682; f.draw(R); f.hide = true; } this.carBody(R, 1); }); }
  carFront(R) { if (!this.small) this.carBody(R, 1); }
}
// 작아진 기차에 실린 짐 그리기(눈사람은 위의 공과 붙인 것까지)
function drawAll(t, R) { t.draw(R); if (t.kind !== 'snow') return; for (let b = t.up; b; b = b.up) b.draw(R); for (const q of W.things) if (q.kind === 'part' && q.host && q.host.root === t) { q.hide = false; q.draw(R); q.hide = true; } }
const OTU = { ax: 0, ay: 1, uv: null }, UTU = [.386, 0, 1, 1], OLO = { ax: .5, ay: .968, rot: 0 }, OCA = { ax: .5, ay: 1, rot: 0, uv: null }, UCA = [0, .145, 1, 1], RODC = col(1, .93, .62);
// 역: 톡하면 종이 땡, 밤에는 창문에 불이 켜져요
class Station extends Thing {
  constructor(p, x, y) { super({ x, y, w: 376, h: 376 * 535 / 900, z: 670, lane: 670, drag: false, bg: true }); this.p = p; this.tx = W.tex('chars/tr_station.webp'); this.lit = 0; }
  hit(x, y) { return Math.abs(x - this.x) < this.w * .47 && y > this.y - this.h * (Math.abs(x - this.x) < 60 ? .97 : .78) && y < this.y; }
  update(dt) { this.spring(dt); this.lit = Math.max(0, this.lit - dt * .25); }
  tap() { this.boing(3); this.lit = 1; S.play('ding', { x: this.x, v: .5 }); W.after(.28, () => S.play('ding', { x: this.x, v: .4, p: 1.19, gap: 0 }), this); FX.notes(this.x, this.y - this.h, 2); const t = this.p.T.train; if (t && t.st === 'home') W.after(.6, () => { if (t.st === 'home') t.toot(.45); }, this); }   // 딩동 하면 기관차가 뿌뿌 대답해요
  draw(R) { if (!this.tx.ready) return; const k = this.k; W.shadow(this.x, this.y - 2, this.w, .22, 34); R.spr(this.tx, this.x, this.y + 8, this.w * (2 - k), this.h * k, OP0); }
  get lamp() { return smooth(.25, .5, W.night); }
  glow(R) { const g = Math.max(this.lamp, this.lit * .8); if (g < .1) return; for (const [u, v, r] of [[-.285, .37, 120], [.285, .37, 120], [0, .27, 150], [0, .72, 110]]) { const x = this.x + u * this.w, y = this.y - v * this.h + 4; if (!hid(x, y, this.z)) FX.icon(K.glow, x, y, r * 1.25, SUN, .72 * g, 0, true); if (g > .1) W.light(x, y, r * .9, SUN, .34 * g * W.night); } }
}

// ================= 밖으로 =================
export function toysInit(p) {
  arts(W.R); p.T = { deco: [], cloth: [] }; treeInit(p); p.T.tramp = W.add(new Tramp(p, p.X(830), 716, 300), p); CLOUD.init(p); lineInit(p); const B = p.def.bell || { x: 1322, y: 170 }; p.T.bell = W.add(new Bell(p, p.X(B.x), B.y), p); p.T.cloud = CLOUD; p.T.train = new Train(p); newParcel(p); p.T.day = dayKey(p); p.T.dt = 0;
  // 마당 정의에 빠진 것이 있으면 여기서 이어 줘요(기차에서 돌아온 친구들, 비켜 줄 자리)
  const D = p.def; if (!D.arrived) D.arrived = toysArrived; const av = D.avoid || (D.avoid = []); if (!av.includes(toysAvoid[0])) av.push(toysAvoid[0]);
}
const newParcel = p => { p.T.parcel = W.add(new Parcel(p, { x: p.X(1418), lane: 684, day: dayKey(p), kind: daySeed(p), made: LIDS(p) }), p); };
// 켜 둔 채로 날이 바뀌면: 별은 다시 아래 가지로 내려오고, 새 소포가 풍선을 타고 와요(손을 대고 있지 않을 때만)
function newDay(p) {
  const q = p.T, b = q.parcel, t = q.tree, s = t.topStar; if (W.ptr.size || b.sl.in || b.st === 'roll') return; q.day = dayKey(p); if (s && s.host === t && !after(p)) { t.took(s); s.host = null; s.flyTo(t, { u: .5, v: .60, z: .5 }); }
  if (b.st !== 'open') { b.o.day = q.day; return; } for (const it of HANG.slice()) if (it instanceof Wrap) { if (it.wear) { it.key = 'old'; continue; } HANG.splice(HANG.indexOf(it), 1); W.remove(it); } b.gone(); newParcel(p);   // 친구가 쓰고 있는 어제 뚜껑은 새 소포의 뚜껑과 이름이 겹치지 않게
}
// 소포 곁에 설 쪽: 진흙 뒤(집 앞)에 있을 때는 늘 문 쪽
const sideOf = (p, b, f) => b.lane < 700 && Math.abs(b.x - p.X(1330)) < 330 || f.x > b.x ? 1 : -1;
// 소포를 오래 가리고 선 친구, 소포 뒤에 오래 가려진 친구는 옆으로 비켜요
function aside(p) {
  const b = p.T.parcel; for (const f of W.friends) { if (b.hide || b.held || b.st === 'sky' || f.mode !== 'free' || f.busy || f.ptr || f.act || f.air || f.pausedMind || Math.abs(f.x - b.x) > 118) { f.bhT = 0; continue; } if ((f.bhT = (f.bhT || 0) + .5) < 3) continue; f.bhT = 0; f.walk(b.x + sideOf(p, b, f) * (f.w * .5 + 122), null, f.lane); }
}
export function toysUpdate(p, dt) { const q = p.T; peel(); if (q.wr) rewrap(p); pendTick(p, dt); q.train.update(dt); if ((q.dt -= dt) < 0) { q.dt = .5; aside(p); if (q.day !== dayKey(p)) newDay(p); } }
export function toysBack(p, R) { }
export function toysFront(p, R) { }
export function toysGlow(p, R) { p.T.tree.glow(R); p.T.train.stT.glow(R); for (const l of p.T.lamps) l.glow(); }
// ================= 저장 =================
// 걸이 물건 하나: t 트리, l 빨랫줄, w 친구 몸, g 바닥
const r2 = v => Math.round(v * 1000) / 1000, fin = (...a) => a.every(v => typeof v === 'number' && isFinite(v));
const keepIt = (p, it) => it.wear ? ['w', it.wear.id, r2(it.st.u), r2(it.st.v), r2(it.st.w), r2(it.st.rot || 0), it.st.ay === undefined ? .5 : it.st.ay] : it.host === p.T.tree ? ['t', r2(it.pin.u), r2(it.pin.v)] : it.host === p.T.line ? ['l', r2(it.pin.t)] : ['g', Math.round(it.x - p.x), Math.round(it.lane)];
export function toysSave(p) {
  const q = p.T, I = {}; for (const it of HANG) I[it.key] = keepIt(p, it); for (const o of q.pend || []) I[o.it.key] = o.a; for (const [k, a] of q.wr || []) I[k] = a;   // 아직 다시 붙이지 못한 것은 저장돼 있던 그대로
  return { day: dayKey(p), pat: q.tree.pat, it: I, par: q.parcel.save() };
}
export function toysLoad(p, d, night) {
  const q = p.T; if (!d || typeof d !== 'object') return; const same = d.day === dayKey(p) && !night; if (d.pat >= 1 && d.pat <= 5) q.tree.pat = d.pat | 0; const I = d.it && typeof d.it === 'object' ? d.it : {}; q.pend = [];
  for (const it of [...q.deco, ...q.cloth]) if (Array.isArray(I[it.key]) && (same || !it.star || after(p))) backIt(p, it, I[it.key], same);   // 새 아침에는 별이 다시 아래 가지에: 또 한 번 불을 켤 수 있어요(성탄절이 지나면 올려 둔 그대로)
  if (same && d.par && d.par.day === dayKey(p)) { q.parcel.load(d.par); if (d.par.open) q.wr = ['lid', 'scr0', 'scr1'].filter(k => Array.isArray(I[k])).map(k => [k, I[k]]); }
}
// 물건 하나를 두었던 자리에
function backIt(p, it, a, same) {
  const q = p.T, [k, x, y] = a; if (k === 't' && fin(x, y) && q.tree.mode !== 'green') { it.hang(q.tree, { u: clamp(x, 0, 1), v: clamp(y, .01, .74), z: it.star && y < .03 ? .9 : it.pin0 ? it.pin0.z : .5 }); if (it.star && y < .03) { q.tree.topStar = it; q.tree.light(true); } } else if (k === 'l' && fin(x)) it.hang(q.line, { t: clamp(x, .05, .95), z: 0 });
  else if (k === 'w' && typeof x === 'string') q.pend.push({ it, a, t: 0 }); else if (k === 'g' && fin(x, y) && same) { it.off(); it.x = p.X(clamp(x, 40, p.w - 40)); it.y = it.lane = it.z = clamp(y, 704, 776); it.rot = 0; }
}
// 오늘 뜯은 소포의 뚜껑과 종잇조각도 그대로(포장지 그림이 다 그려진 다음에)
function rewrap(p) { const q = p.T, b = q.parcel; if (!b.lidT) return; for (const [k, a] of q.wr) backIt(p, mkWrap(p, k, k === 'lid' ? b.lidT : b.scrT, b.x, b.lane), a, true); q.wr = null; }
// 몸에 붙이고 있던 것은 그 친구가 다 온 다음에 다시 붙여요
function pendTick(p, dt) { const L = p.T.pend; if (!L || !L.length) return; for (let i = L.length - 1; i >= 0; i--) { const o = L[i], [, id, u, v, w, rot, ay] = o.a; o.t += dt; if (o.it.held) o.t = 99; const f = W.friends.find(f => f.id === id); if (f && o.t < 9 && fin(u, v, w)) { const it = o.it, st = { tx: it.tx, u, v, w: clamp(w, .05, 1), rot: rot || 0, ay, it }; f.stick.push(st); it.host = null; it.wear = f; it.st = st; it.hide = true; it.fixed = true; L.splice(i, 1); } else if (o.t > 9) L.splice(i, 1); } }

// ================= 스스로 노는 친구들 =================

// 심심한 친구가 마당 장난감으로 가요: 트램펄린, 떨어진 장식 줍기, 상자, 젖었으면 빨랫줄, 객차, 종
export function toysLure(p, f) {
  const q = p.T, X = p.X; if (q.lureT > W.t || f.busy || f.x < p.x - 60 || f.x > p.x + p.w + 60) return null; const L = [], t = q.tramp, b = q.parcel, l = q.line, go = (x, lane, done, wait) => { L.push({ x, lane, done, wait }); }, sd = x => f.x < x ? -1 : 1;
  if (f.skin.much('wet') > .22 && l.L.length < 2) go(X(1085) + sd(X(1085)) * 60, 712, f => { f.hop(0, 1); W.after(.35, () => { if (!f.busy && l.L.length < 2) { f.s.push(0, -300); f.put(l.sl); } }, f); }, 14);
  const it = q.deco.find(it => !it.host && !it.wear && !it.held && !it.fly && it.on && !(it.busyT > W.t)); if (it && q.tree.mode === 'xmas' && Math.abs(it.x - f.x) < 900) { go(it.x + sd(it.x) * 60, clamp(it.lane - 6, 704, 770), f => pickUp(q.tree, f, it), 5); }
  if (t.L.length < 2 && !(f.trOff > W.t)) go(t.cx + sd(t.cx) * 205, 708, f => { if (t.L.length < 2) t.hopOn(f); }, 24);
  if (b.st === 'open' && !b.sl.in && !b.held && W.t - b.openT > 9 && chance(.6)) go(b.x + sideOf(p, b, f) * 190, clamp(b.lane - 4, 704, 772), f => { if (b.sl.in || b.held || f.busy) return; f.launch((b.x - f.s.cx) / .62, -900); S.play('hop', { x: f.x, v: .4 * f.loud }); }, 30);
  if (b.st === 'here' && b.f && chance(.7)) go(b.x + sideOf(p, b, f) * 165, clamp(b.lane - 10, 704, 768), f => knock(p, f), 16);
  if (q.train.st === 'home' && !q.train.L.length && !q.train.coming && q.train.tx === 0 && chance(.35)) go(q.train.cx + sd(q.train.cx) * 60 + 120, 712, f => { if (q.train.L.length || q.train.st !== 'home' || f.busy) return; f.hop(0, 1.6); W.after(.4, () => { if (!f.busy && !q.train.L.length && q.train.st === 'home') f.put(q.train.sl); }, f); }, 40);
  if (chance(.4)) go(q.bell.px + sd(q.bell.px) * 70, 712, f => { if (f.busy) return; f.lookAt = { x: q.bell.bx, y: q.bell.by }; f.hop(0, 2); W.after(.35, () => { q.bell.vy += 500; q.bell.soft(); }, f); W.after(1.2, () => { f.lookAt = null; }, f); }, 26);
  if (!L.length) return null; const o = L[Math.random() * L.length | 0]; q.lureT = W.t + rnd(.4, .8) * o.wait; return o;
}
// 소포를 똑똑 두드려 보는 친구. 속에서 꿈틀꿈틀 대답해요
function knock(p, f) { const b = p.T.parcel; f.lookAt = b; for (let i = 0; i < 3; i++) W.after(.2 + i * .22, () => { if (b.st !== 'here' || f.busy) return; f.s.wobble(b.x > f.x ? 260 : -260); S.play('tok', { x: b.x, v: .16, p: .9 }); b.wv += (b.x > f.x ? 1 : -1) * 1.4; }, f); W.after(1.15, () => { if (b.st === 'here') b.wiggle(1); }, f); W.after(1.5, () => { if (f.busy) return; f.hop(0, 1.5); f.laugh(); }, f); W.after(2.6, () => { f.lookAt = null; }, f); }
// 가만히 있을 때 "여기 봐!" 하고 장난감이나 친구가 먼저 움직여 보여 주기
export function toysHint(p, L) {
  const q = p.T, on = x => W.seen(x, -70), C = [], b = q.parcel, near = x => L.filter(f => f.x > p.x && f.x < p.x + p.w && !f.busy && !f.air).sort((a, c) => Math.abs(a.x - x) - Math.abs(c.x - x))[0]; if (b.st === 'here' && on(b.x)) C.push(() => { const f = near(b.x); if (f && Math.abs(f.x - b.x) < 560) f.walk(b.x + sideOf(p, b, f) * 165, f => knock(p, f), clamp(b.lane - 10, 704, 744)); else b.wiggle(1.2); }, () => b.wiggle(1.3));
  const s = q.deco.find(d => d.star); if (s && !q.tree.star && on(q.tree.x)) C.push(() => { const t = q.tree.at(.5, .02, P1), x = t.x, y = t.y; s.boing(8); s.swv += 8; FX.sparkle(s.x, s.y - 40, 7, 50); S.play('sparkle', { x: s.x, v: .16 }); for (let i = 0; i < 4; i++) W.after(.5 + i * .35, () => { FX.ring(x, y, 120, [1, .95, .6], .5, .7); FX.sparkle(x, y, 3, 30); }); });
  if (on(q.tramp.x)) C.push(() => { const f = near(q.tramp.cx), t = q.tramp; if (!f || t.L.length || Math.abs(f.x - t.cx) > 700) { t.kick(t.cx, 420, .3); t.dent(t.cx, 30); return; } f.walk(t.cx + (f.x < t.cx ? -205 : 205), f => t.hopOn(f), 708); });
  if (on(q.bell.px)) C.push(() => { q.bell.vy += 700; q.bell.boing(8); q.bell.soft(); }); const t = q.train; if (t.st === 'home' && on(t.loco.x) && !t.coming) C.push(() => t.toot(.5, .35), () => { t.tv -= 170; t.rest = 1.6; }); if (!C.length) return false; C[Math.random() * C.length | 0](); return true;
}

// 날아온 눈덩이에 맞은 장난감이 제 소리로 대답해요(맞았으면 true). 친구를 겨눈 눈덩이는 나무와 역을 그냥 지나가요
export function toysBonk(p, x, y, r, vx, v, aimed, loud = 1) {
  const q = p.T, b = q.bell, t = q.train, l = q.line, d = Math.sign(vx) || 1; if (near(x, y, b.bx, b.by, 40 + r) || Math.abs(x - b.px) < b.bw * .5 + r * .6 && y > b.top && y < b.top + b.bh + r * .5) { b.boing(6); b.vx += d * 420; b.ring(clamp(v / 1500, .45, .95), d, loud); return true; }
  if (aimed) return false; if (t.st === 'home' && Math.abs(x - t.loco.x) < 80 && y > RY - 128 && y < RY - 20) { t.tap(t.loco); t.tv += d * 120; t.rest = 1.6; return true; } if (y < 600 && q.tree.hit(x, y)) { q.tree.bv += d * 420; q.tree.shake(x, y, 1); return true; }
  if (y > 400 && y < 560 && Math.abs(x - q.train.stT.x) < 150) { t.stT.tap(); return true; } if (l.hit(x, y)) { l.kick(l.tOf(x), 900); l.fan = Math.min(1.5, l.fan + .9); for (const it of HANG) if (it.host === l) { it.fl = 1.2; it.swv += d * 5; } for (const g of l.G) g.swv += d * 5; S.play('flap', { x, v: .5 }); return true; }
  if (q.parcel.st === 'here' && Math.abs(x - q.parcel.x) < 70 && y > q.parcel.lane - 130) { q.parcel.wiggle(1.3); S.play('tok', { x, v: .6, p: .9 }); return true; } return false;
}
const fanAt = (p, x, y) => x > p.X(850) && x < p.X(1320) && y > 170 && y < 690;
export const toysOn = {
  drop: (p, t) => { if (t.isFriend) t.dropT = W.t; }, splash: (p, w, x, k, t) => { if (t && !t.isFriend && t.kind) t.wetU = W.t + 20; }, lift: (p, t) => { if (!t.isFriend && t.kind && inWet(t)) t.wetU = W.t + 40; },
  // 줄과 나무에 매달린 음식·장난감은 톡하면 제 소리를 내며 대롱대롱
  tap: (p, t, q) => { if (t.isFriend || !t.slot) return; const g = guestOf(p, t); if (g) g.swv += (q.x < g.hx ? 6 : -6); },
  // 마구 흔들린 친구에게서 붙어 있던 장식이 우수수
  shaken: (p, f) => { for (const k of f.stick.slice()) if (k.it) { const a = f.s.at(clamp(k.u, 0, 1), clamp(k.v, 0, 1), P1), x = a.x, y = a.y; k.it.fall(x, y, rnd(-420, 420), rnd(-520, -200)); S.play('pop', { x, v: .5, p: 1.3 }); } },
  wind: (p, x, y, dir, k, dt) => { const l = p.T.line; if (Math.abs(x + dir * 200 - l.x) < 420) l.gust(dir, k, dt); },
  blow: (p, x, y, dir, k) => { const l = p.T.line; if (Math.abs(x - l.x) < 460) l.gust(dir, Math.min(1.5, k), .25); },
  // 빨랫줄 둘레의 빈 곳을 왔다 갔다 문지르면 바람이 일어요
  stroke: (p, q, dt) => { if (!fanAt(p, q.x, q.y) || Math.abs(q.vx) < 260) return; W.rubbed(); const d = Math.sign(q.vx), k = clamp(Math.abs(q.vx) / 1600, .3, 1); blow(q.x - d * 40, q.y, d, k, dt); S.keep('fan', 'wind', .35 * k, 1 + k * .2, q.x); },
};
export function toysArrived(p, ids) { p.T.train.arrive(ids); }

// 소포: 날마다 하나, 속에는 오늘의 손님. 풍선에 매달려 내려오고, 가끔 꿈틀거려요.
// 문지르면 포장지가 손가락을 따라 북북 찢기고 구멍으로 친구가 보여요. 반쯤 뜯으면 두구두구 펑!
// 빈 상자는 남아서 친구가 들어가 까꿍 놀이를 하고, 장난감도 담을 수 있어요.
import { W, Thing, Item, clamp, lerp, rnd, pick, chance } from './core/world.js';
import { FX, K } from './core/fx.js';
import { S } from './core/sound.js';
import { V, J } from './core/voice.js';
import { col } from './core/gl.js';
import { Friend, CAST } from './core/friend.js';
import { Dir } from './director.js';

const P1 = {}, P2 = {}, canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d', { willReadFrequently: true }), w, h); return c; };
// 그림 파일을 받아 손질해서 텍스처로(구멍 뚫기, 색 입히기). f(그리개, 폭, 높이, 그림)
export function paintTex(url, f, o = {}) { const t = { id: null, w: 1, h: 1, ready: false }, im = new Image(); im.onload = () => { try { const c = canvas(im.width, im.height, (g, w, h) => f(g, w, h, im)), n = W.R.fromSource(c, { mip: true, ...o }); t.id = n.id; t.w = im.width; t.h = im.height; t.ready = true; } catch (e) { console.warn('그림 손질 실패', url, e); } }; im.src = url; return t; }

// ---------- 날마다 다른 포장지 ---------- [바탕색, 무늬색, 무늬]
const WRAP = [['#5cb8f5', '#ffffff', 'star'], ['#ff9cc4', '#fff3f8', 'heart'], ['#7fd6a4', '#ffffff', 'dot'], ['#ffd45c', '#ff9d3f', 'line'], ['#b79bf2', '#fff6c9', 'star'], ['#7adbe0', '#ffffff', 'snow'], ['#ffb27a', '#fff4e2', 'dot']];
const rgb = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
function pattern(g, w, h, [bg, fg, kind]) {
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = g.strokeStyle = fg; g.lineCap = g.lineJoin = 'round'; if (kind === 'line') { g.lineWidth = 17; for (let i = -h; i < w; i += 52) { g.beginPath(); g.moveTo(i, h + 20); g.lineTo(i + h, -20); g.stroke(); } return; }
  for (let j = 0, y = 14; y < h + 30; y += 47, j++) for (let x = j % 2 ? 0 : 29; x < w + 30; x += 58) {
    g.save(); g.translate(x, y); g.rotate((j * 7 + x) % 5 * .12 - .24); g.beginPath(); if (kind === 'dot') g.arc(0, 0, 11, 0, 7); else if (kind === 'heart') { g.moveTo(0, 13); g.bezierCurveTo(-22, -3, -11, -18, 0, -7); g.bezierCurveTo(11, -18, 22, -3, 0, 13); }
    else if (kind === 'star') { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 6 : 13; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.lineWidth = 4; g.stroke(); } else { g.lineWidth = 4.5; for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; g.moveTo(Math.cos(a) * 13, Math.sin(a) * 13); g.lineTo(-Math.cos(a) * 13, -Math.sin(a) * 13); } g.stroke(); } if (kind !== 'snow') g.fill(); g.restore();
  }
}
// 자리에 앉은 친구를 자리와 함께 옮기기(바닥도 같이)
export function seatTo(f, x, y) { const g = f.s.grabs.find(q => q.id === 'seat'), s = f.seat; if (g) g.tx = x; if (s) { s.x = x; s.y = y; if (s.floor !== undefined) s.floor = y; } return g; }
const step = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// 갈색 상자 그림의 상자 부분만 포장지로 바꿔 입혀요(빨간 리본은 그대로)
function wrap(g, w, h, im, q) {
  g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, w, h), a = d.data, b = canvas(w, h, (c, w, h) => pattern(c, w, h, q)).getContext('2d').getImageData(0, 0, w, h).data;
  for (let i = 0; i < a.length; i += 4) { if (!a[i + 3]) continue; const r = a[i], gg = a[i + 1], bb = a[i + 2], m = step(.40, .56, gg / (r + 1)) * (1 - step(.80, .92, bb / (gg + 1))); if (m <= 0) continue; const l = (r * .45 + gg * .55) / 186, s = Math.max(0, l - 1) * 150; for (let c = 0; c < 3; c++) a[i + c] = clamp(lerp(a[i + c], b[i + c] * Math.min(1.06, l) + s, m), 0, 255); }
  g.putImageData(d, 0, 0);
}
let RIM, INS, TEAR;
function arts() {
  if (RIM) return; RIM = paintTex('world/art/parcel.webp', (g, w, h, im) => { g.drawImage(im, 0, 0); g.globalCompositeOperation = 'source-in'; const q = g.createLinearGradient(0, 0, w * .3, h); q.addColorStop(0, '#ffffff'); q.addColorStop(1, '#efe7dc'); g.fillStyle = q; g.fillRect(0, 0, w, h); });
  INS = paintTex('world/art/parcel.webp', (g, w, h, im) => { g.drawImage(im, 0, 0); g.globalCompositeOperation = 'source-in'; const q = g.createRadialGradient(w * .5, h * .72, 10, w * .5, h * .66, w * .62); q.addColorStop(0, '#d99a66'); q.addColorStop(.55, '#a0633f'); q.addColorStop(1, '#5f3426'); g.fillStyle = q; g.fillRect(0, 0, w, h); });
  // 들쭉날쭉 찢긴 구멍 한 조각
  TEAR = W.R.fromSource(canvas(128, 128, (g, w) => { const n = 19; g.beginPath(); for (let i = 0; i < n; i++) { const a = i / n * 6.283, r = 60 * (.74 + .26 * (((i * 7919) % 13) / 12)) * (i % 2 ? .9 : 1); g.lineTo(w / 2 + Math.cos(a) * r, w / 2 + Math.sin(a) * r); } g.closePath(); g.fillStyle = '#fff'; g.fill(); }), { mip: true });
}
// 찢긴 포장지 조각(던지고 씌울 수 있어요)
const scrapTex = q => W.R.fromSource(canvas(160, 150, (g, w, h) => {
  const c = canvas(w, h, (c, w, h) => pattern(c, w, h, q)), E = [[10, 26], [44, 9], [70, 20], [104, 6], [150, 22], [142, 54], [153, 84], [138, 104], [146, 134], [110, 128], [86, 143], [58, 130], [24, 140], [18, 104], [6, 84], [17, 56]], path = k => { g.beginPath(); for (const [x, y] of E) g.lineTo(w / 2 + (x - w / 2) * k, h / 2 + (y - h / 2) * k); g.closePath(); };
  g.lineJoin = 'round'; path(1); g.fillStyle = '#fffdf8'; g.fill(); path(.91); g.save(); g.clip(); g.drawImage(c, 0, 0); const s = g.createLinearGradient(0, 0, w, h); s.addColorStop(0, 'rgba(255,255,255,.28)'); s.addColorStop(.5, 'rgba(255,255,255,0)'); s.addColorStop(1, 'rgba(30,20,60,.20)'); g.fillStyle = s; g.fillRect(0, 0, w, h); g.restore();
}), { mip: true });
export const PW = 188;   // 소포 너비
const NU = 12, NV = 13, OB = { ax: .5, ay: 1, rot: 0, uv: null }, OT = { rot: 0 }, OBF = { ax: .5, ay: 1, rot: 0, uv: [0, .51, 1, 1] };

export class Parcel extends Item {
  // o: {x, lane, day 날짜 수, kind 포장지 번호, lid(그림, x, y) 뚜껑이 날아갈 때 부름}
  constructor(p, o) {
    const w = PW; super({ x: o.x, y: o.lane, lane: o.lane, w, h: w * 447 / 401, wt: .8, bounce: .22, snd: 'thud', floats: false, raise: 10, slop: 6 }); arts(); this.p = p; this.o = o; this.kind = 'parcel'; this.noCar = true; this.st = 'wait'; this.f = null; this.id = null; this.torn = 0; this.holes = 0; this.wr = 0; this.wv = 0; this.tw = rnd(3, 5); this.cell = new Uint8Array(NU * NV); this.ta = 0; this.sc = 0; this.q = WRAP[o.kind % WRAP.length]; this.cs = [rgb(this.q[0]), rgb(this.q[0]), rgb(this.q[1]), [1, 1, 1]];
    this.paper = paintTex('world/art/parcel.webp', (g, w, h, im) => { wrap(g, w, h, im, this.q); const n = W.R.fromSource(canvas(w, Math.round(h * .567), c => c.drawImage(g.canvas, 0, 0)), { mip: true }); this.lidT = n; }); this.scrT = scrapTex(this.q); this.boxT = W.tex('box_open'); this.balT = W.tex('chars/tr_balloons.webp'); this.bal = null; this.tx = this.paper; this.sized = true; this.hide = true;
    const mk = (a, b) => W.R.target(a, b); this.A = mk(160, 178); this.B = mk(160, 178); this.Pw = mk(360, 401); this.Pp = mk(360, 401); this.wipe();
    // 빈 상자: 친구 자리와 장난감 담는 곳
    this.sl = W.slot({ key: 'box', x: 0, y: 0, w: 170, h: 300, pad: 10, pri: .5, noSh: true, solo: true, off: true, z: 762, accept: f => f.isFriend && this.st === 'open' && !(f.boxOff > W.t), put: f => this.sit(f), out: f => { this.peek = 0; this.boing(6); S.play('tok', { x: this.x, v: .4 * f.loud, p: .7 }); }, tap: (f, z, q) => this.boo(f, q) });
    this.bin = W.bin({ x0: 0, x1: 0, mouth: 0, bottom: 0, z: 762, shut: true, slot: this.sl, take: t => this.st === 'open' && !this.held && (t.isFriend ? !this.sl.in && !(t.boxOff > W.t) && (W.t - this.openT > 7 || W.t - (t.tchT || -9) < 2) : t !== this && t.w < 130 && !t.isParcel), got: t => { this.boing(-4); S.play('tok', { x: t.x, v: .5, p: .8 }); } }); this.isParcel = true;
    this.lay = W.add(new Front(this), p);
  }
  // ---------- 저장 ----------
  save() { return { day: this.o.day, id: this.id || undefined, open: this.st === 'open' ? 1 : undefined, x: Math.round(this.x - this.p.x), l: Math.round(this.lane), here: this.st === 'here' ? 1 : undefined }; }
  // 저장된 것 되살리기: 뜯은 날이면 빈 상자, 아직이면 그 자리에
  load(d) { if (typeof d.x === 'number' && isFinite(d.x)) { this.x = this.p.X(clamp(d.x, 90, this.p.w - 90)); this.y = this.lane = this.z = clamp(+d.l || 684, 684, 776); } if (typeof d.id === 'string' && CAST[d.id]) this.id = d.id; if (d.open) this.opened(); else if (d.here) { this.st = 'here'; this.hide = false; } }
  // 날이 바뀌어 새 소포가 올 때 헌 상자 치우기
  gone() { for (const t of W.things) if (t.ins === this.bin) t.ins = null; for (const [L, o] of [[W.slots, this.sl], [W.bins, this.bin]]) { const i = L.indexOf(o); if (i >= 0) L.splice(i, 1); } FX.poof(this.x, this.y - 60, 1.2); W.remove(this.lay); if (this.balTh) W.remove(this.balTh); W.remove(this); }
  // ---------- 오늘의 손님 ----------
  async guest() {
    if (this.f || this.wait) return; this.wait = true; const on = id => W.friends.some(f => f.id === id); if (!this.id || on(this.id)) this.id = Dir.guest && CAST[Dir.guest] && !on(Dir.guest) ? Dir.guest : pick(Dir.away()); if (!this.id) { this.wait = false; return; }
    try { const f = await Friend.make(this.id, this.x, this.lane); if (this.st === 'open' || this.dead) { f.free(); this.wait = false; return; } this.f = f; f.temp = true; f.hide = true; f.top.off = true; const k = this.fk = Math.min(152 / f.H0, 158 / f.W0); f.sizeTo = k; f.applySize(k); f.mode = 'slot'; f.slot = { z: 0, noSh: true, dry: true, solo: true }; f.s.stand(this.x, this.y - 8); f.sitAt(this.x, this.y - 8, { floor: this.y - 8, k: .2 }); if (this.st === 'here') this.check(); } catch (e) { console.warn('소포 속 친구를 못 불렀어요', this.id, e); this.id = null; } this.wait = false;
  }
  inside(dt) {
    const f = this.f; if (!f) return; seatTo(f, this.x + Math.sin(this.wr + this.rot) * 60, this.y - 8); if (Math.abs(f.s.cx - this.x) > 90 || Math.abs(f.s.cy - this.y + 80) > 110) f.s.stand(this.x, this.y - 8); f.look = this.ptr || null; f.update(dt); f.top.off = true; const n = clamp(Math.round(dt * 120), 1, 6); for (let i = 0; i < n; i++) f.phys(1 / 120);
  }
  // 속에서 꿈틀
  wiggle(k = 1) { this.wv += (chance(.5) ? 1 : -1) * 3.4 * k; this.kv += 3 * k; if (this.on && !this.held && k > .6) { this.vy = -210 * k; this.on = false; this.sleep = 0; } S.play('paper', { x: this.x, v: .22 * k, gap: .3 }); const f = this.f; if (f) { f.s.squash(-300 * k); f.s.wobble(rnd(-300, 300)); if (chance(.75)) f.cry(.30); } }
  // ---------- 손 ---------- 위에서 문지르면 찢기, 밖으로 끌면 들기
  down(p) { this.boing(-3); if (this.st === 'sky') this.land1(); }
  dragStart(p) { p.wp = 0; p.outT = 0; p.lx0 = p.x; p.ly0 = p.y; if (this.st !== 'here' || p.again) { if (this.st === 'roll') { p.rub = true; return; } p.rub = false; super.dragStart(p); return; } p.rub = true; }
  dragging(p, dt) {
    if (!p.rub) { super.dragging(p, dt); return; } if (this.st !== 'here') return; const l = Math.hypot(p.dx, p.dy); p.wp += l; const ox = Math.abs(p.x - this.x) - this.w * .5, up = this.y - this.h - p.y, st = Math.hypot(p.x - p.x0, p.y - p.y0) / Math.max(1, p.wp); p.outT = ox > 26 || up > 22 || (p.y0 - p.y > this.h * .75 && st > .85) ? p.outT + dt : 0;
    if (p.outT > .13) { p.rub = false; super.dragStart(p); return; } if (l > .5) this.tear(p, l);
  }
  dragEnd(p, c) { if (p.rub) return; super.dragEnd(p, c); }
  onDrag(p, dt) {   // 들고 흔들면 속에서 데굴데굴
    const v = Math.hypot(p.vx, p.vy); if (v < 520) return; if (this.st === 'open') { const f = this.sl.in; if (f) { f.s.wobble(rnd(-140, 140)); if (chance(dt * 2)) f.laugh(true); } return; } S.play('tumble', { x: this.x, v: clamp(v / 2600, .15, .5), gap: .5 }); if (this.f) { this.f.s.push(-p.vx * .25, rnd(-160, 60)); this.f.s.spin(rnd(-2, 2)); if (chance(dt * 2.4)) this.f.cry(.35); }
  }
  tap(p) {
    this.vy = this.on ? -220 : this.vy; this.sleep = 0; this.wv += (p.x < this.x ? 1 : -1) * 3; this.boing(6); if (this.st === 'open') { S.play('tok', { x: this.x, v: .7, p: .7 }); const f = this.sl.in; if (f) this.boo(f, p); else for (const t of W.things) if (t.ins === this.bin) { t.vy = -460; t.on = false; t.sleep = 0; } return; } if (this.st !== 'here') return;
    // 톡톡 두드리면 구멍이 퐁 뚫리고 속에서 대답해요
    S.play('tok', { x: this.x, v: .6, p: .8 }); this.wk += 300; const q = this.uv(p.x, p.y); this.cut(q.u, q.v, .085, rnd(6), 1); S.play('paper', { x: this.x, v: .4 }); this.scrap(p.x, p.y, 0, -200); W.after(.35, () => { if (this.st === 'here') { this.wiggle(.8); if (chance(.35)) V.say(['누구일까요?'], { again: 50, pri: 0 }); } }, this); this.check();
  }
  uv(x, y) { const c = Math.cos(-this.rot - this.wr), s = Math.sin(-this.rot - this.wr), dx = x - this.x, dy = y - this.y; P1.u = (dx * c - dy * s) / this.w + .5; P1.v = (dx * s + dy * c) / this.h + 1; return P1; }
  // ---------- 찢기 ----------
  tear(p, l) {
    W.rubbed(); const a = Math.atan2(p.dy, p.dx), n = clamp(Math.ceil(l / 13), 1, 6); for (let i = 0; i < n; i++) { const t = (i + 1) / n, q = this.uv(lerp(p.lx0, p.x, t), lerp(p.ly0, p.y, t)); this.cut(q.u, q.v, .122, a, 1.35, true); } p.lx0 = p.x; p.ly0 = p.y; this.wv += clamp(p.dx * .012, -.5, .5); this.compose();
    this.ta += l; this.sc += l; this.wk += l; if (this.ta > 34) { this.ta = 0; S.play('rip', { x: p.x, v: .5, p: rnd(.92, 1.15), gap: .19 }); S.play('paper', { x: p.x, v: .4, gap: .26 }); this.scrap(p.x, p.y, p.vx * .3, p.vy * .2 - 160); } if (this.sc > 260) { this.sc = 0; if (this.f) { this.f.s.squash(-260); if (chance(.5)) this.f.laugh(); else this.f.cry(.45); } } this.check();
  }
  // (u,v)에 구멍. asp: 손가락 방향으로 길쭉하게
  cut(u, v, r, rot, asp, wait) {
    if (u < -.1 || u > 1.1 || v < -.1 || v > 1.1 || !TEAR) return; this.holes++; const R = W.R, gl = R.gl, k = this.w / this.h; for (const [M, s] of [[this.A, 1], [this.B, .80]]) { R.into(M, 1, 1); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); OT.rot = 0; const c = Math.cos(rot), n = Math.sin(rot), L = r * s; R.use(TEAR); R.room(4, 6); const b = R.nv; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const x = i * L * asp, y = j * L; R.v(u + x * c - y * n, v + (x * n + y * c) * k, i * .5 + .5, j * .5 + .5, 0xffffffff); } R.quadI(b); R.flush(); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); R.out(); }
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const x = (i + .5) / NU - u, y = ((j + .5) / NV - v) / k; if (x * x + y * y < r * r * 1.25) this.cell[j * NU + i] = 1; } if (!wait) this.compose();
  }
  wipe() { const R = W.R; for (const M of [this.A, this.B]) { R.into(M, 1, 1, [1, 1, 1, 1]); R.out(); } this.cell.fill(0); this.holes = 0; this.torn = this.wk = 0; }
  compose() {
    const R = W.R, gl = R.gl; if (!RIM.ready || !this.paper.ready) { this.dirty = true; return; } this.dirty = false; for (const [T, im, M] of [[this.Pw, RIM, this.B], [this.Pp, this.paper, this.A]]) { R.into(T, 1, 1, [0, 0, 0, 0]); R.spr(im, .5, .5, 1, 1); R.flush(); gl.blendFunc(gl.ZERO, gl.SRC_ALPHA); R.spr(M, .5, .5, 1, 1); R.flush(); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); R.out(); }
  }
  scrap(x, y, vx, vy) { for (let i = 0; i < 2; i++) FX.add({ k: chance(.6) ? K.paper : K.crumb, x: x + rnd(-14, 14), y: y + rnd(-14, 14), vx: vx + rnd(-170, 170), vy: vy + rnd(-190, 40), g: 760, dr: 1.3, s0: rnd(18, 38), s1: 20, life: rnd(1, 1.7), rot: rnd(6), vr: rnd(-9, 9), wob: 22, asp: rnd(.6, 1.1), c: pick(this.cs), floor: this.lane + rnd(0, 14), fout: .25 }); }
  // 많이 찢겼거나, 한자리만이라도 한참 문지르고 두드렸으면 열려요
  check() { let n = 0, m = 0; for (let j = 3; j < NV; j++) for (let i = 1; i < NU - 1; i++) { m++; n += this.cell[j * NU + i]; } this.torn = n / m; if ((this.torn > .54 || this.wk > 2600) && this.st === 'here' && this.f) this.drum(); }
  // ---------- 두구두구 펑 ----------
  drum() { this.st = 'roll'; this.T = 0; if (this.held && this.ptr) { const p = this.ptr; this.ptr = null; p.thing = null; super.dragEnd(p, true); } S.play('drumroll', { x: this.x, v: .8 }); V.say(['누구일까요?'], { again: 30, pri: 0 }); for (const f of W.friends) if (!f.busy && Math.abs(f.x - this.x) < 640) { f.lookAt = this; W.after(2.6, () => { if (f.lookAt === this) f.lookAt = null; }, f); } }
  burst() {
    const f = this.f, x = this.x, y = this.y, h = this.h; S.play('lidopen', { x, v: .8 }); S.play('poof', { x, v: 1, p: .8 }); S.play('tada', { x, v: .8, d: .15 }); W.shake(7); FX.poof(x, y - h * .5, 1.6, [1, 1, 1]); FX.confetti(x, y - h * .6, 34); FX.stars(x, y - h * .6, 8); for (let i = 0; i < 7; i++) this.scrap(x + rnd(-60, 60), y - rnd(20, 150), rnd(-260, 260), -260); if (this.o.made && this.lidT) this.o.made(this.lidT, this.scrT, x, y - h * .43, f);
    this.opened(); if (!f) return; this.f = null; f.slot = null; f.seat = null; f.s.drop('seat'); f.s.want = 0; f.mode = 'free'; f.temp = false; f.hide = false; f.look = null; if (W.friends.length >= 9) Dir.home1(); W.add(f, this.p); Dir.met[f.id] = (Dir.met[f.id] || 0) + 1; f.lane = 772; f.z = 772; f.pausedMind = false; f.s.stand(x, y - 40); f.syncXY(); f.grow(1); f.boxOff = W.t + 2.6; f.trOff = W.t + 2; f.launch(W.cam.x + W.vw / 2 > x ? rnd(410, 460) : -rnd(370, 430), -1080, rnd(-3, 3)); f.s.squash(-700); f.calm = W.t + 30; W.lead = f; S.play('whee', { x, v: .32, p: f.low });
    W.after(.55, () => { f.say(['유주야! 나랑 놀자!'], { again: 0, p: 1 }) || f.cry(1); FX.hearts(f.s.cx, f.headY, 5); }, f); W.after(1.7, () => { f.hop(0, 1.7); V.say([`와! ${J(f.name, '이에요')}!`], { again: 0, pri: 1, gap: 1 }); FX.stars(f.s.cx, f.headY, 6); }, f); W.after(2.5, () => { for (const o of W.friends) if (o !== f && !o.busy && Math.abs(o.x - f.x) < 700 && chance(.6)) { o.hop(0, 1.4); o.lookAt = f; W.after(2, () => { o.lookAt = null; }, o); } }, f); W.emit('guest', f);
  }
  // 빈 상자가 됨
  opened() { this.st = 'open'; this.hide = false; this.openT = W.t; this.tx = this.boxT; this.w = 252; this.h = 252 * 411 / 516; this.bin.shut = false; this.sl.off = false; this.kv += 9; this.snd = 'tok'; this.wt = .5; this.bounce = .3; for (const t of [this.A, this.B, this.Pw, this.Pp]) W.R.free(t); }
  // ---------- 까꿍 상자 ----------
  sit(f) { const k = clamp(178 / Math.max(f.H0, f.W0 * .92), .5, .82); f.sitAt(this.x, this.y - 18, { floor: this.y - 18, big: k / f.sizeTo, k: .24 }); this.peek = 1; this.pT = rnd(1.4, 2.4); this.pk = k; this.boing(-7); S.play('tok', { x: this.x, v: .15 + .45 * f.loud, p: .7 }); f.laugh(); }
  boo(f, p) { if (this.peek) { this.hideIn(f); this.pT = rnd(1.2, 2); } else this.popUp(f, true); return true; }
  hideIn(f) { this.peek = 0; f.sizeTo = Math.max(.36, this.pk * .54); S.play('zip', { x: this.x, v: .08 + .3 * f.loud, p: .8 }); this.boing(-4); f.shut = .3; }
  popUp(f, by) { this.peek = 1; f.sizeTo = this.pk * 1.12; S.play('boing', { x: this.x, v: by ? .6 : .1, p: f.low * 1.15 }); f.s.squash(-520); this.boing(7); this.wv += rnd(-2, 2); FX.stars(this.x, this.y - this.h * .8, 5); if (by) { f.laugh(true); V.say([`까꿍! ${J(f.name, '을')} 찾았어요!`], { again: 25, pri: 0 }); } else f.cry(.6); }
  // ---------- 하늘에서 내려오기 ----------
  come() { this.st = 'sky'; this.T = 0; this.hide = false; this.fixed = true; this.X0 = this.x; this.y = -30; this.bal = { x: this.x, y: 0, vy: 0, on: true, pop: false }; if (!this.balTh) this.balTh = W.add(new Balloons(this), this.p); S.play('magic', { x: this.x, v: .16 }); }
  land1() { if (this.st !== 'sky') return; this.st = 'here'; this.fixed = false; this.x = clamp(this.x, 60, W.len - 60); this.vy = Math.max(60, this.vv || 0); this.sleep = 0; this.on = false; if (this.bal) this.bal.on = false; this.tw = 1.2; }
  // ---------- 매 장면 ----------
  tick(dt) {
    const h = Math.min(dt, .033); this.wv += (-this.wr * 170 - this.wv * 5) * h; this.wr = clamp(this.wr + this.wv * h, -.22, .22); if (this.dirty && this.st !== 'open') this.compose(); const near = W.seen(this.x, 500);
    if (this.st === 'open') { const b = this.bin, s = this.sl, f = s.in, y = this.y; b.x0 = this.x - 78; b.x1 = this.x + 78; b.mouth = y - 104; b.bottom = y - 15; b.z = this.z + .2; b.shut = this.held || !!f; b.vx = this.vx; s.x = this.x - 85; s.y = y - 338; s.z = this.z + .25; s.off = this.held && !f; if (f) { seatTo(f, this.x, y - 18); if (!this.held && !f.ptr && f.mode === 'slot') { this.pT -= dt; if (this.pT < 0) { if (this.peek) { this.hideIn(f); this.pT = rnd(1.6, 3.2); } else { this.popUp(f); this.pT = rnd(2.4, 5); } } } } return; }
    // 속에 든 친구가 그새 기차로 와 버렸으면 다른 친구로 바꿔요
    if (this.f && this.st === 'here' && chance(dt) && W.friends.some(f => f.id === this.id)) { this.f.free(); this.f = null; this.id = null; }
    if (near && this.st !== 'wait' && !this.f) this.guest(); if (this.st === 'wait') { if (W.t > (Dir.days > 1 ? 13 : 24) + (Dir.sc ? 12 : 0) && W.seen(this.x, -30)) { this.guest(); this.come(); } return; }   // 아침 장면이 끝난 뒤에(첫날은 더 천천히)
    if (this.f && near) this.inside(dt);
    if (this.st === 'sky') { this.T += dt; const v = this.vv = lerp(300, 95, clamp((this.y - 60) / 480, 0, 1)); this.y += v * dt; const q = clamp((this.lane - this.y) / 240, 0, 1); this.x = this.X0 + Math.sin(this.T * 1.5) * 26 * q; this.wr = Math.cos(this.T * 1.5) * .07 * q; const b = this.bal; b.x = this.x + Math.sin(this.wr) * this.h; b.y = this.y - this.h * .93; if (this.y >= this.lane) { this.y = this.lane; this.land1(); S.play('thud', { x: this.x, v: .2, p: 1.3 }); FX.dust(this.x, this.lane, .9, [1, 1, 1]); this.boing(-9); W.after(.5, () => this.wiggle(1), this); V.say(['선물이에요!'], { again: 90, pri: 0 }); } this.z = this.lane; return; }
    if (this.st === 'roll') { this.T += dt; this.wv += rnd(-1, 1) * 130 * dt * (1 + this.T * 3); this.kv += rnd(-1, 1) * 40 * dt; if (chance(dt * 22)) { this.cut(rnd(.06, .94), rnd(.28, .97), .13, rnd(6), 1.2); this.scrap(this.x + rnd(-80, 80), this.y - rnd(10, 160), 0, -180); } if (this.f && chance(dt * 9)) this.f.s.squash(rnd(-420, 200)); if (this.T > 1.22) this.burst(); return; }
    if (near && chance(dt * .8)) FX.add({ k: K.spark, x: this.x + rnd(-100, 100), y: this.y - rnd(10, 200), s0: 6, s1: 30, life: .6, c: [1, .97, .7], add: true, a: .9, fin: .3, fout: .6, rot: rnd(1), vr: 2 });
    if (!this.ptr && near) { this.tw -= dt; if (this.tw < 0) { this.tw = rnd(4.5, 9); this.wiggle(rnd(.6, 1)); } }
  }
  hit(x, y) {
    if (this.st === 'wait') return false; const o = this.st === 'open'; if (Math.abs(x - this.x) > (o ? this.w * .42 : this.w * .54) || y < this.y - (o ? 118 : this.h + 6) || y > this.y + 12) return false;
    return o && this.sl.in && y > this.y - 92 ? 60 : true;   // 친구가 들어 있을 때 상자 앞면을 쥐면 상자째 들려요
  }
  // ---------- 그리기 ----------
  paint(R) {
    const k = this.k, w = this.w * (2 - k), h = this.h * k, x = this.x, y = this.y; OB.rot = this.rot + this.wr * (this.st === 'open' ? .3 : 1); if (this.st === 'open') { R.spr(this.boxT, x, y, w, h, OB); return; } if (!this.holes || this.dirty) { R.spr(this.paper, x, y, w, h, OB); return; }
    R.spr(INS, x, y, w * .985, h * .985, OB); const f = this.f; if (f) { f.hide = false; f.draw(R); f.hide = true; } R.spr(this.Pw, x, y, w, h, OB); R.spr(this.Pp, x, y, w, h, OB);
  }
}
// 열린 상자의 앞면(속에 든 친구와 장난감을 가려요)
class Front extends Thing {
  constructor(b) { super({ ghost: true, drag: false, w: 10, h: 10, x: b.x }); this.b = b; }
  update() { this.x = this.b.x; this.z = this.b.z + .4; }
  draw(R) { const b = this.b; if (b.st !== 'open' || !b.boxT.ready) return; const k = b.k; OBF.rot = b.rot + b.wr * .3; R.spr(b.boxT, b.x, b.y, b.w * (2 - k), b.h * k * .49, OBF); }
}
// 소포를 데려온 풍선: 내려 주고 두둥실 날아가요. 톡하면 펑!
class Balloons extends Thing {
  constructor(b) { super({ w: 150, h: 192, drag: false, x: b.x, y: 0, z: 761 }); this.b = b; }
  hit(x, y) { const q = this.b.bal; return q && !q.pop && Math.abs(x - this.x) < 84 && y > this.y - 200 && y < this.y - 60; }
  update(dt) { this.spring(dt); const q = this.b.bal; if (!q) return; if (q.on) { this.x = q.x; this.y = q.y + 6; this.rot = this.b.wr * .6; this.z = this.b.z - .1; } else if (!q.pop) { q.vy += (-260 - q.vy) * dt * 1.4; this.y += q.vy * dt; this.x += Math.sin(W.t * 1.8) * 40 * dt; this.rot = Math.sin(W.t * 1.8) * .08; this.z = 4300; if (this.y < -60) { this.b.bal = null; this.b.balTh = null; W.remove(this); } } }
  tap() { const q = this.b.bal; if (!q) return; q.pop = true; q.on = false; const x = this.x, y = this.y - 135; for (let i = 0; i < 3; i++) W.after(i * .09, () => { S.play('pop', { x, v: 1, p: 1 + i * .15, gap: 0 }); FX.burst([K.paper, K.ball], x + (i - 1) * 44, y + rnd(-20, 20), 9, { sp: 420, s: 18, g: 700, life: .8, c: [[1, .36, .42], [1, .84, .25], [.3, .66, 1]][i] }); }); this.b.land1(); this.b.bal = null; this.b.balTh = null; W.remove(this); }
  draw(R) { const t = this.b.balT, q = this.b.bal; if (!q || q.pop || !t.ready) return; OBA.rot = this.rot; R.spr(t, this.x, this.y, 150 * (2 - this.k), 192 * this.k, OBA); }
}
const OBA = { ax: .5, ay: .98, rot: 0 };

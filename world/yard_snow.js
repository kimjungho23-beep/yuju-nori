// 마당의 눈밭 놀이: 밀면 걷히는 눈, 뭉쳐서 굴리는 눈덩이, 얼굴을 붙이면 살아나는 눈사람, 눈 밑에서 자는 친구들.
// 겨울이 아닌 달에는 표(SE)만 바꿔서 모래로 똑같이 놀아요(시험: ?season=g 또는 w).
import { W, Thing, Item, clamp, lerp, rnd, pick, chance, smooth, G } from './core/world.js';
import { FX, K } from './core/fx.js';
import { S } from './core/sound.js';
import { V } from './core/voice.js';
import { Sky } from './core/sky.js';
import { Glass } from './core/glass.js';
import { Cover } from './core/cover.js';
import { col } from './core/gl.js';
import { paintTex } from './parcel.js';

const Q = new URLSearchParams(location.search).get('season'), MON = new Date().getMonth(), P1 = {}, P2 = {};
export const WIN = Q ? Q !== 'g' : MON === 11 || MON < 2;
export const MUD = { x: 1330, y: 738, w: 452, h: 112 };      // 진흙 웅덩이(장소 안 자리)
export const DIRT = [.62, .30, .15];
// 계절마다 다른 색·소리·그림
export const SE = WIN
  ? { bg: 'yard_w', rub: 'snowrub', rp: 1.22, step: 'snowstep', hit: 'snowhit', tint: [1, 1, 1], puff: [.96, .985, 1], dent: [.62, .74, .95], cover: { c: [1, 1, 1], s: [.63, .77, .97], shine: .05 }, skin: (f, u, v, r, a) => f.skin.put('snow', u, v, r, a), brr: ['으악, 차가워!', '깜짝이야, 히히!'] }
  : { bg: 'yard_g', rub: 'snowrub', rp: .8, step: 'dig', hit: 'flop', tint: [1, .87, .60], puff: [.97, .87, .64], dent: [.70, .52, .30], cover: { c: [.975, .875, .645], s: [.82, .67, .44], shine: .09, grain: .46 }, skin: (f, u, v, r, a) => f.skin.put('paint', u, v, r * .8, a * .8, [.95, .83, .56]), brr: ['깜짝이야, 히히!', '히히히, 간지러워!'] };
// 눈 그림을 마당에 맞게 다시 칠하기: 겨울이 아니면 모래 빛깔로(파란 그늘에 모래색을 곱하면 풀빛이 돌아요), 눈 더미는 반듯하게 잘린 밑동을 둥글게
const TX = {}, snT = n => TX[n] || (TX[n] = WIN && n !== 'sn_mound' ? W.tex(n) : paintTex(`world/art/${n}.webp`, (g, w, h, im) => {
  g.drawImage(im, 0, 0); const I = g.getImageData(0, 0, w, h), d = I.data;
  if (!WIN) for (let i = 0; i < d.length; i += 4) { const l = d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11, t = smooth(178, 246, l), z = smooth(246, 255, l); d[i] = lerp(200, 249, t) + 6 * z; d[i + 1] = lerp(156, 223, t) + 16 * z; d[i + 2] = lerp(98, 164, t) + 34 * z; }
  if (n === 'sn_mound') for (let x = 0; x < w; x++) { const u = Math.abs(2 * x / w - 1), b = h * (.62 + .35 * Math.sqrt(1 - Math.min(1, u) ** 6) + .012 * Math.sin(x * .045)); for (let y = Math.floor(b - 7); y < h; y++) d[(y * w + x) * 4 + 3] *= 1 - smooth(b - 7, b, y); }
  g.putImageData(I, 0, 0);
}));
const T0 = 20, TOP = 540, VOL = 13, CLV = 3.7, RMAX = 100;   // 눈 두께, 덮개 위 끝, 걷힌 넓이 → 공 부피, 가장 큰 공
// 언 웅덩이(그림 ground_w 속 얼음 자리): 눈이 걷히면 친구가 미끄러져요
const ICE = [[548, 556, 105, 36], [130, 691, 76, 34], [479, 703, 184, 72], [987, 627, 130, 57], [930, 790, 76, 30]];
let P = null, C = null;
const inYard = x => x > P.x && x < P.x + P.w, gyOf = y => Math.max(y + T0 * .5, TOP + 32), mudAt = (x, y, k = 1) => ((x - P.x - MUD.x) / (MUD.w * .5 * k)) ** 2 + ((y - MUD.y) / (MUD.h * .5 * k)) ** 2 < 1;
const iceAt = (x, y) => { if (!WIN) return false; const u = x - P.x; for (const e of ICE) if (((u - e[0]) / e[2]) ** 2 + ((y - e[1]) / e[3]) ** 2 < 1) return true; return false; };
export function crumbs(x, y, n = 6, sp = 220, o) { FX.burst(K.ball, x, y, n, { sp, wd: 2.4, s: 13, s1: 5, g: 1100, life: .5, c: SE.puff, ...o }); }
export function powder(x, y, s = 1) { for (let i = 0; i < 3 + s * 3; i++) FX.add({ k: K.puff, x: x + rnd(-24, 24) * s, y: y - rnd(8) * s, vx: rnd(-130, 130) * s, vy: -rnd(20, 110) * s, dr: 3.4, s0: 18 * s, s1: 62 * s, life: rnd(.4, .7), c: SE.puff, a: .8, rot: rnd(6), fout: .7 }); }

// 몸을 웅크리고 자는 친구 몸의 자리(u,v)가 앉은 모습에서는 어디인지(f.uv의 거꾸로). 붙이는 것은 앉은 자리로 적어 두어야 깨어나도 제자리에 있어요
export function seatUV(f, u, v) { if (!f.curled || !f.m.nap) return { u, v }; const A = f.m.an, B = f.m.nap.an, q = f.H1 / f.H0; let k = 'o', d = 9; for (const i in B) { const e = Math.hypot((B[i][0] - u) * f.m.nap.ar, B[i][1] - v); if (e < d) { d = e; k = i; } } return { u: A[k][0] + (u - B[k][0]) * f.m.nap.ar / (q * f.m.ar), v: A[k][1] + (v - B[k][1]) / q }; }
// ================= 눈덩이 =================
// 땅 가까이에서 끌면 구르며 커지고, 위로 들면 던질 수 있어요. 다른 눈덩이 위에 놓으면 착 쌓이고, 얼굴이 생기면 살아나요
export class Ball extends Item {
  constructor(o) {
    super({ art: 'sn_ball', w: o.R * 2, h: o.R * 2, wt: .5, bounce: .10, roll: true, slop: 5, snd: SE.hit, ...o }); this.kind = 'snow'; this.sized = true; this.tx = snT('sn_ball'); this.vol = o.R ** 3; this.mk = Array.from({ length: 11 }, (_, i) => { const a = rnd(6.28), z = rnd(-1, 1), q = Math.sqrt(1 - z * z); return { x: Math.cos(a) * q, y: Math.sin(a) * q, z, s: rnd(.2, .5), k: i < 6 ? 0 : i < 9 ? 1 : 2 }; });
    this.up = this.dn = null; this.face = null; this.sw = this.swv = this.lk = this.ly = 0; this.melt = 0; this.hap = 0; this.bl = rnd(1, 4); this.idT = rnd(3, 6); this.px = this.x; this.n = 0; this.fly = 0; this.grow(0); this.r = this.R;
  }
  get root() { let b = this; while (b.dn) b = b.dn; return b; }
  get alive() { for (let b = this.root; b; b = b.up) if (b.face) return b; return null; }
  get count() { let n = 0; for (let b = this.root; b; b = b.up) n++; return n; }
  get loud() { return this.by ? this.by.loud : W.t - (this.root.tch || -9) < 4 ? 1 : .22; }          // 유주가 만진 것은 또렷하게, 저 혼자 노는 소리는 작게
  get e() { return this.R * (1 - .72 * this.root.melt); }          // 녹은 만큼 작아진 반지름
  grow(v) { this.vol = clamp(this.vol + v, 8, RMAX ** 3); this.R = Math.cbrt(this.vol); this.wt = .3 + this.R * this.R / 6500; }
  hit(x, y) { const r = this.e; return Math.hypot(x - this.x, y - this.y + r) < r + Math.max(4, 40 - r); }
  // ---- 잡기 ----
  dragStart(p) {
    const g = this.root; g.tch = W.t; this.by = null; if (g !== this && (g.alive || this.up)) { W.give(p, g); return; } if (this.dn) { this.dn.up = null; this.dn = null; this.fixed = false; S.play(SE.hit, { x: this.x, v: .6, p: 1.15 }); crumbs(this.x, this.y, 8); }
    super.dragStart(p); this.kv += 2; this.low = false; this.mag = null; this.fly = 0; this.aimed = false; if (this.alive) { this.hap = .8; S.play('giggle', { x: this.x, v: .35, p: 1.15 }); }
  }
  dragging(p, dt) {
    if (this.dn) return; this.tch = W.t; const r = this.e, one = !this.up && !this.face; this.lift = Math.min(1, this.lift + dt * 6); let tx = p.x + this.gx * (one ? 1 - this.lift : 1), ty = one ? lerp(p.y + this.gy, p.y + r - Math.max(0, 50 - r), this.lift) : p.y + this.gy; const low = this.low = inYard(tx) && ty > 646 && !mudAt(tx, ty, .8); if (low) ty = Math.min(ty, 790);
    const m = this.mag = this.magnet(tx, ty - r); if (m) { tx = lerp(tx, m.x, .85); ty = lerp(ty, m.y - m.e * 1.76, .85); m.kv += (.5 - (m.k - 1)) * dt * 6; }
    const k = 1 - Math.exp(-(low ? 24 - r * .10 : 30) * dt), ox = this.x, oy = this.y, ix = 1 / Math.max(dt, .004); this.x += (tx - ox) * k; this.y += (ty - oy) * k; const dx = this.x - ox, dy = this.y - oy, l = Math.hypot(dx, dy); this.vx = lerp(this.vx, dx * ix, .35); this.vy = lerp(this.vy, dy * ix, .35); this.lane = low ? this.y : W.laneFor(this.x, this.y, this); this.z = low && !m ? this.lane : 5000;
    if (one) this.spin(dx, dy); if (low && !m && l > .3) this.plow(dx, dy, l); else if (one && !m) this.rubOn(p, l); const s = W.slotFor(this, this.x, this.y - r); if (s) s.want = true;
  }
  // 구르면서 지나간 자리의 눈을 묻혀 커져요
  plow(dx, dy, l) {
    const r = this.e, n = Math.min(8, Math.ceil(l / (r * .22))), a = (.10 + .30 * Math.abs(dx) / l) * clamp(l / n / (r * .22), .3, 1.6); let v = 0; for (let i = 1; i <= n; i++) { C.rub(this.x - dx * (1 - i / n), this.y - dy * (1 - i / n) - 3, clamp(r * .74, 22, 80), a, dx, dy, .46); v += C.took; } const b = this.R; this.grow(v * VOL * (this.up || this.face ? .5 : 1)); if (l > .8) S.keep('roll' + (this.held ? '' : 'f'), SE.rub, clamp(l / 18, .1, .75) * (v > 30 ? 1 : .3), SE.rp * clamp(1.3 - r / 170, .72, 1.2), this.x);
    if (v > 60 && chance(.25)) crumbs(this.x + Math.sign(dx) * r * .6, this.y - 6, 1, 160, { vx: dx * 9 }); if (b < 99 && this.R >= 99) { S.play('grow', { x: this.x, v: .3 }); FX.sparkle(this.x, this.y - r, 8, r); V.say(['엄청 크다!', '커졌다!'], { pri: 0 }); }
  }
  // 겉에 묻은 자국들이 공을 따라 돌아요
  spin(dx, dy) { const r = Math.max(14, this.e), a = dx / r, b = dy / r, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b); for (const m of this.mk) { const x = m.x * ca - m.y * sa, y = m.x * sa + m.y * ca; m.x = x; m.y = y * cb + m.z * sb; m.z = m.z * cb - y * sb; } this.rot = (this.rot + a) % 6.2832; }
  // 손에 들고 친구에게 문지르면 눈이 옮겨 묻어요
  rubOn(p, l) {
    const r = this.e, f = W.friendAt(this.x, this.y - r); if (!f || l < .7) return; const u = f.s.inv(this.x, this.y - r, P1), a = Math.min(.6, l * .035); SE.skin(f, u.u, u.v, clamp(r / f.w * .8, .10, .24), a); f.s.poke(this.x, this.y - r, 30 + l * 3, .2); f.shut = Math.max(f.shut || 0, .2); S.keep('snowon', SE.rub, clamp(l / 16, .15, .7), clamp(1 + l / 60, 1, 1.4), this.x); if (chance(.3)) crumbs(this.x, this.y - r, 1, 200); this.grow(-l * (60 + this.vol * .0012)); this.brr(f); if (this.R < 20) { powder(this.x, this.y - r, .8); W.remove(this); }
  }
  brr(f) { if (f.brT > W.t) return; f.brT = W.t + rnd(3.5, 6); f.s.wobble(320); f.say(SE.brr, { again: 8 }) || f.laugh(true); }
  // 어느 눈덩이 위에 쌓일지: 가까이 가져가기만 해도 착 달라붙을 자리로 끌려가요
  // 얼굴이 있는 머리는 넉넉하게: 몸 옆으로 굴려 가기만 해도 위로 폴짝 올라가요
  magnet(x, y) { if (!this.held) return null; const n = this.count, F = !!this.alive; let b = null, bd = 1; for (const t of W.things) { if (!(t instanceof Ball) || t.up || t.ghost || t.root === this || t.held || t.ins || t.slot || t.hide || t.count + n > 3) continue; const R = t.e + this.e, f = F && !t.alive, dy = y - (t.y - t.e * 1.5), d = Math.hypot((x - t.x) / (R * (f ? 1.2 : .72)), dy / (R * (f ? dy < 0 ? 1.6 : 1.25 : .85))); if (d < bd) { bd = d; b = t; } } return b; }
  // 놓친 눈덩이도 다른 눈덩이 위로 떨어지면 저절로 착
  perch() { if (this.noJ > W.t || this.vy < 60 || this.on || this.ins || this.slot || Math.abs(this.vx) > 620) return false; const n = this.count; for (const t of W.things) if (t instanceof Ball && t !== this && !t.up && !t.ghost && !t.held && !t.ins && !t.slot && !t.hide && t.root !== this && t.on && t.count + n <= 3 && Math.abs(t.lane - this.lane) < 110 && Math.abs(this.x - t.x) < (t.e + this.e) * .56 && this.y > t.y - t.e * 2 && this.y < t.y - t.e * .7) { this.vx = this.vy = 0; this.join(t); return true; } return false; }
  dragEnd(p, c) {
    if (this.dn) return; const low = this.low, m = this.mag, y = this.y, r = this.e; this.low = false; this.mag = null; if (m && !m.dead && !m.up && !m.held && !m.ins && !m.slot && !m.hide && m.root !== this.root && m.count + this.count <= 3) { this.held = false; this.vx = this.vy = 0; this.join(m); return; }
    super.dragEnd(p, c); if (this.slot || this.ins || this.dead) return; if (low && p.vy > -650) { this.lane = this.z = y; this.vy = 0; this.vx = clamp(this.vx, -620, 620); return; }
    if (!c && r < 64 && !this.alive && p.vy > 1050 && p.vy > Math.abs(p.vx) * 1.2) { this.toGlass(); return; } this.fly = W.t + 2.5; if (Math.hypot(this.vx, this.vy) > 500) { S.play('whoosh', { x: this.x, v: .4, p: 1.2 }); this.aim(); }
  }
  // 던진 쪽에 친구가 있으면 살짝 도와서 그 친구에게 날아가요
  aim() {
    const v = Math.hypot(this.vx, this.vy), x = this.x, y = this.y - this.e, a0 = Math.atan2(this.vy, this.vx); let b = null, bd = .95; for (const f of W.friends) { if (f.hide || f.glass || f.mode === 'held') continue; const d = Math.hypot(f.s.cx - x, f.s.cy - y); if (d < 90 || d > 1100) continue; let a = Math.abs(Math.atan2(f.s.cy - y, f.s.cx - x) - a0); if (a > Math.PI) a = 6.2832 - a; if (a + d / 2600 < bd) { bd = a + d / 2600; b = f; } }
    this.aimed = !!b; const q = P.T && P.T.bell; if (!b && q) { let a = Math.abs(Math.atan2(q.py + 60 - y, q.px - x) - a0); if (a > Math.PI) a = 6.2832 - a; if (a > .5 || Math.hypot(q.px - x, q.py + 60 - y) > 1000) return; } else if (!b) return; const dx = (b ? b.s.cx : q.px) - x, dy = (b ? b.s.cy : q.py + 60) - y, T = clamp(Math.hypot(dx, dy) / clamp(v, 800, 1600), .16, .7); this.vx = dx / T; this.vy = dy / T - .5 * G * T;
  }
  // 착! 위에 쌓이기. 훨씬 큰 공을 작은 공 위에 놓으면 작은 공이 폴짝 위로 올라가요
  join(t) {
    if (!this.up && !t.dn && !t.up && this.R > t.R * 1.22) { const b = this; b.x = t.x; b.y = b.lane = b.z = t.y; t.y -= 40; t.join(b); return; }
    const F0 = this.alive, F1 = t.alive; this.dn = t; t.up = this; this.fixed = true; for (const q of W.things) if (q instanceof Part && q.n === 'scarf' && q.host === t) q.hv = neck(t); const g = this.root; g.tch = Math.max(g.tch || -9, this.tch || -9); this.rot = 0; g.swv += rnd(-1, 1) * 2 + 1.4; for (let b = g; b; b = b.up) b.kv -= 5; S.play(SE.hit, { x: this.x, v: .9 * g.loud }); S.play(SE.step, { x: this.x, v: .5 * g.loud, p: .8 }); g.lay(); crumbs(this.x, t.y - t.e * 1.7, 12, 260); powder(this.x, t.y - t.e * 1.7, .8); W.shake(3); if (F0 && !F1) F0.yay(); else if (g.alive) g.joy(); else for (const q of W.things) if (q instanceof Part && !q.host && !q.hide && !q.held && W.seen(q.x, 0)) { q.boing(rnd(6, 11)); q.vy = -rnd(260, 420); q.on = false; q.sleep = 0; }
  }
  // ---- 부딪히기 ----
  smash(f) {
    const r = this.e, x = this.x, y = this.y - r, d = Math.sign(this.vx) || 1, sp = Math.hypot(this.vx, this.vy); this.fly = 0; if (r > 66 || this.up || this.face) { f.launch(clamp(this.vx * .7, -700, 700) + d * 160, -420, d * 3); SE.skin(f, d > 0 ? .15 : .85, .6, .25, .8); S.play('thud', { x, v: .7 * this.loud }); this.vx *= -.25; powder(x, y, 1.2); this.brr(f); return; }
    const u = f.s.inv(x, y, P1), U = clamp(u.u, .1, .9), Vv = clamp(u.v, .05, .92); SE.skin(f, U, Vv, clamp(r / f.w * 1.25, .16, .32), 1); for (let i = 0; i < 4; i++) SE.skin(f, clamp(U + rnd(-.22, .22), .05, .95), clamp(Vv + rnd(-.2, .2), .05, .95), .08, .9); f.s.push(clamp(this.vx * .35, -420, 420), -120); f.s.poke(x, y, 520); f.shut = .7; const L = Math.max(f.loud, this.loud); S.play(SE.hit, { x, v: L }); S.play('splat', { x, v: .35 * L, p: 1.3 }); crumbs(x, y, 14, 380); powder(x, y, 1); FX.ring(x, y, 130, SE.puff, .3, .7); W.remove(this); C.put(x, clamp(f.lane + 6, TOP + 40, 790), 50, .2); this.brr(f); W.emit('snowed', f, this.by || null);
    // 맞은 친구가 되던지기: 옆 친구에게, 아니면 화면 유리에 철퍽
    if (sp > 260 && chance(.55)) W.after(rnd(.9, 1.5), () => throwBack(f), f);
  }
  // 날아가던 눈덩이가 종·트리·기차·눈사람에 맞으면 그것도 제 소리로 대답해요
  bonk() {
    const v = Math.hypot(this.vx, this.vy), r = this.e, x = this.x, y = this.y - r; if (v < 340 || this.up || this.face || this.ins) return false; let hit = P.bonk && P.bonk(P, x, y, r, this.vx, v, this.aimed || !!this.by, this.loud);
    if (!hit) for (const t of W.things) if (t instanceof Ball && t.root !== this && t.face && Math.hypot(x - t.x, y - t.y + t.e) < t.e + r * .7) { const g = t.root, h = part1(g, 'hat'); if (h && !h.jump) h.jump = .01; if (!this.by) g.tch = W.t; t.joy(); g.swv += Math.sign(this.vx) * 5; g.hopUp(240); hit = true; break; }
    if (!hit) return false; S.play(SE.hit, { x, v: .9 * this.loud }); crumbs(x, y, 14, 380); powder(x, y, 1); FX.ring(x, y, 130, SE.puff, .3, .7); W.remove(this); return true;
  }
  toGlass() { const x = this.x - W.cam.x, y = this.y - this.e, r = this.e; W.remove(this); S.play('whoosh', { v: .5, p: 1.2 }); P.flies.push({ x: this.x, y, x1: W.cam.x + clamp(x, 120, W.vw - 120), y1: clamp(y - 60, 180, 560), r, t: 0 }); }
  land(v) { const r = this.e; if (this.up || this.face) { if (v > 1080) this.crash(); else if (v > 260) { S.play(SE.step, { x: this.x, v: .4 * this.loud, p: .8 }); this.swv += rnd(-2, 2); } return; } if (inYard(this.x) && this.on && !this.rest) C.press(this.x, this.lane, r * .8, r * .3, .6); if (v > 620 && r < 70 && !this.ins) { S.play(SE.hit, { x: this.x, v: .8 * this.loud }); crumbs(this.x, this.y - 8, 12, 330); powder(this.x, this.y - 8, .9); if (inYard(this.x)) C.put(this.x, clamp(this.lane, TOP + 40, 790), r * 1.5, .3); W.remove(this); } }
  // 우르르 무너지기: 공은 공대로, 부품은 부품대로. 다시 쌓으면 돼요
  crash() { S.play('thud', { x: this.x, v: .7 }); S.play(SE.hit, { x: this.x, v: 1 }); powder(this.x, this.y - 60, 1.8); crumbs(this.x, this.y - 90, 16, 420); W.shake(6); if (W.seen(this.x, 0)) V.say('와르르! 무너졌다!', { pri: 0 }); let i = 0; for (let b = this, n; b; b = n, i++) { n = b.up; b.up = b.dn = null; b.fixed = false; b.held = false; b.noJ = W.t + 1.6; if (i) { b.lane = clamp(this.lane + rnd(-24, 24), 620, 786); b.vx = (i % 2 ? 1 : -1) * rnd(170, 330); b.vy = -rnd(240, 420); b.on = false; b.sleep = 0; } for (const q of W.things) if (q instanceof Part && q.host === b && !(b.face && (q.n === 'nose' || q.n === 'eyes'))) q.off(rnd(-320, 320), -rnd(420, 720)); } }
  // ---- 매 장면 ----
  tick(dt) {
    if (this.ghost) return; const r = this.e; this.w = this.h = r * 2; this.r = r; if (this.dn) { this.z = this.root.z + .02 * (this.lv || 1); this.hide = this.root.hide; if (this.dn.dead) { this.dn = null; this.fixed = this.hide = false; } return; }   // 밑동이 통이나 작은 기차 속에 숨으면 위의 공도 함께
    const vx = this.x - this.px; this.px = this.x; if (!this.held && Math.abs(vx) > .25 && Math.abs(vx) < 60) { if (!this.face && !this.up) this.spin(vx, 0); if (this.on && !this.rest && !this.ins && inYard(this.x)) this.plow(vx, 0, Math.abs(vx)); }
    if (!this.held && this.fly > W.t) { const y = this.y - r; for (const f of W.friends) if (!f.hide && f !== this.by && !f.glass && Math.hypot((this.x - f.s.cx) / (f.w * .40 + r * .8), (y - f.s.cy) / (f.h * .43 + r * .8)) < 1 && Math.hypot(this.vx, this.vy) > 200) { this.smash(f); return; } if (this.bonk()) return; }
    if (!this.held && !this.fixed && this.perch()) return;
    this.warm(dt); if (this.dead) return; const F = this.alive, a = -(this.vx - (this.vx0 || 0)) * .0035; this.vx0 = this.vx; this.swv += a + (-this.sw * 120) * dt; this.swv *= Math.exp(-3.4 * dt); this.sw = clamp(this.sw + this.swv * dt, -.34, .34); this.lay(); if (F) this.live(F, dt);
  }
  // 위에 쌓인 공들의 자리
  lay() { let x = this.x, y = this.y - this.e * this.k, i = 0; for (let b = this; b.up; b = b.up) { const t = b.up, d = (b.e * .78 + t.e * .74); i++; const a = this.sw * i * 1.1; x += Math.sin(a) * d; y -= Math.cos(a) * d * this.k; t.x = x; t.y = y + t.e; t.lv = i; t.tilt = a; t.lane = this.lane; } this.tilt = this.sw * .5; }
  // 녹기와 다시 통통해지기. 따뜻한 방에서는 30초, 욕조에서는 7초. 마당에서는 오래 두어야 조금
  warm(dt) {
    const p = W.placeAt(this.x), wet = this.ins && this.ins.wet && !this.ins.off, out = p.def.out; this.hotT = (this.hotT || 0) - dt; if (this.hotT < 0) { this.hotT = .5; this.hot = W.friends.some(f => f.has('fire') && Math.abs(f.s.cx - this.x) < 340); } const cold = out && Sky.snowN > .3 && WIN; this.melt = clamp(this.melt + dt * (!WIN && !wet ? 0 : wet ? 1 / 7 : this.hot ? 1 / 5 : !out ? 1 / 30 : cold ? -1 / 9 : this.melt < .24 ? 1 / 900 : -1 / 24), 0, 1); if (cold) this.grow(this.R < 60 ? dt * 900 : 0);
    if ((wet || this.hot || !out) && !(this.drT > W.t)) { this.drT = W.t + rnd(.1, .35); FX.add({ k: K.drop, x: this.x + rnd(-.7, .7) * this.e, y: this.y - rnd(this.e * 1.4), vy: 20, g: 700, s0: 12, s1: 9, life: .5, c: WIN ? [.7, .9, 1] : SE.puff, a: .85 }); if (wet) { this.ins.dye && this.ins.dye(this.x, this.y - 20, 30, WIN ? [.90, .97, 1] : [.90, .78, .50], .10); FX.bubbles(this.x, this.y - 10, 1, { life: .8 }); S.keep('melt', 'fizz', .25, 1.2, this.x); } }
    if (this.melt >= 1) this.gone();
  }
  // 다 녹으면 웅덩이에 웃는 얼굴만 남았다가 찡긋하고 사라져요. 부품은 그대로 둥실
  gone() { const F = this.alive, T = this.ins && this.ins.wet ? this.ins : null; S.play('plop', { x: this.x, v: .5 }); if (F && W.seen(this.x, 0)) V.say('스르르 녹았네!', { pri: 0, again: 60 }); FX.splash(this.x, this.y - 6, .5); FX.sparkle(this.x, this.y - 20, 8, 60); if (!this.ins) W.add(new Puddle({ x: this.x, y: this.y, lane: this.lane, R: this.R, face: !!F })); for (let b = this, n; b; b = n) { n = b.up; for (const q of W.things.slice()) if (q instanceof Part && q.host === b) { q.off(rnd(-140, 140), -rnd(200, 360)); if (T) { q.into(T); q.y = Math.max(this.y, T.y + 30); q.vx = rnd(-80, 80); q.vy = -40; q.lane = q.z = this.z; } } W.remove(b); } }
  // ---- 살아 있는 눈사람 ----
  wake(u, v) {
    if (this.face) { this.face.u = u; this.face.v = v; return; } this.face = { u, v, t: W.t }; this.rot = 0; this.yay();
  }
  // 완성! 폴짝 뛰고, 둘레 친구들도 돌아보며 폴짝
  yay() {
    const g = this.root; S.play('magic', { x: this.x, v: .5 }); S.play('giggle', { x: this.x, v: .45, p: 1.15, d: .45 }); FX.stars(this.x, this.y - this.e, 10); FX.sparkle(this.x, this.y - this.e, 12, this.e * 1.3); g.hap = 1.6; W.after(.35, () => { g.hopUp(420); }, g); V.say([WIN ? '눈사람이다!' : '모래 친구다!', '짠!', '우와!'], { pri: 0, again: 20 });
    for (const f of W.friends) if (!f.busy && Math.abs(f.x - this.x) < 620) { f.lookAt = this; W.after(rnd(.3, .8), () => { if (!f.busy) { f.hop(0, 1.3); f.joy = 1; } }, f); W.after(3, () => { if (f.lookAt === this) f.lookAt = null; }, f); }
  }
  hopUp(v = 300) { if (this.held || !this.on && !this.rest && !this.ins) return; this.vy = -v; this.on = false; this.sleep = 0; for (let b = this; b; b = b.up) b.kv += 5; S.play('hop', { x: this.x, v: .4 * this.loud, p: .8 }); }
  joy(t = 1.4) { const g = this.root; g.hap = t; S.play('giggle', { x: this.x, v: .42 * g.loud, p: 1.15 }); for (let b = g; b; b = b.up) b.kv += rnd(4, 8); g.swv += rnd(-1, 1) * 3; }
  live(F, dt) {
    this.hap = Math.max(0, this.hap - dt); this.bl -= dt; if (this.bl < -.13) this.bl = rnd(1.6, 4.5); let L = null; if (W.gaze && W.t - W.gaze.t < 2) L = W.gaze; for (const q of W.ptr.values()) L = q; if (!L && !(this.laT > W.t)) { this.laT = W.t + rnd(1.4, 3.4); this.la = chance(.3) ? null : pick(W.friends); } if (!L) L = this.la; const x = L ? (L.s ? L.s.cx : L.x) : this.x + Math.sin(W.t * .8) * 200, y = L ? (L.s ? L.s.cy : L.y) : F.y - F.e, k = Math.min(1, dt * 5); this.lk += (clamp((x - F.x) / 360, -1, 1) - this.lk) * k; this.ly += (clamp((y - F.y + F.e) / 360, -1, 1) - this.ly) * k; this.idT -= dt;
    if (this.idT < 0 && !this.held && this.melt < .5) { this.idT = rnd(3.5, 8); const q = Math.random(); if (q < .5) { this.hopUp(rnd(240, 340)); if (q < .2) W.after(.5, () => this.hopUp(300), this); } else if (q < .8) this.swv += (chance(.5) ? 1 : -1) * 4; else this.hap = 1; }
  }
  // 톡하면 까르르. 여러 번 누르면 커지는 장난: 모자가 뿅, 에취 하고 코가 날아가요
  tap(p) {
    const g = this.root, F = this.alive; g.tch = W.t; for (let b = g; b; b = b.up) b.kv -= b === this ? 7 : 3; crumbs(p.x, p.y, 5, 200); if (!F) { S.play(SE.hit, { x: this.x, v: .6, p: 1.1 }); if (g === this && this.on) { this.vy = -260; this.on = false; this.sleep = 0; } this.n++; if (this.n % 5 === 0 && !this.up && !this.dn && this.e < 62) this.toGlass(); return; }
    g.n = W.t - (g.tpT || -9) < 4 ? g.n + 1 : 1; g.tpT = W.t; g.joy(); FX.ring(p.x, p.y, 80, [1, 1, 1], .3, .5); if (this.leap(g.n)) return; if (g.n === 3) { const h = part1(g, 'hat'); if (h) { h.jump = .01; S.play('hop', { x: h.x, v: .7, p: 1.2 }); } else g.hopUp(460); } else if (g.n === 5) { g.n = 0; const o = part1(g, 'nose'); if (o) F.sneeze(o); else { g.hopUp(620); S.play('boing', { x: g.x, v: .6 }); } } else if (chance(.5)) g.hopUp(260);
  }
  // 몸이 없는 머리를 톡하면 가까운 몸 쪽으로 콩, 한 번 더 톡하면 그 위로 폴짝
  leap(n) { if (this.up || this.dn || this.ins || !this.on || this.rest) return false; let b = null, bd = 380; for (const t of W.things) if (t instanceof Ball && t !== this && !t.up && !t.dn && !t.held && !t.ins && !t.face && t.on && t.R > this.R * .8) { const d = Math.abs(t.x - this.x); if (d < bd) { bd = d; b = t; } } if (!b) return false; const dx = b.x - this.x; this.on = false; this.sleep = 0; this.kv += 6; S.play('hop', { x: this.x, v: .5, p: .8 }); if (n < 2) { this.vx = Math.sign(dx) * Math.min(150, bd * .5); this.vy = -330; return true; } const T = .72; this.lane = b.lane; this.y = Math.min(this.y, b.lane - 2); this.vx = dx / T; this.vy = (b.y - b.e * 1.9 - this.y) / T - .5 * G * T; return true; }
  sneeze(o) { const g = this.root; g.hap = .5; S.play('ah', { x: this.x, v: .5, p: 1.1 }); for (let b = g; b; b = b.up) b.kv += 6; W.after(.5, () => { if (o.host !== this) return; const d = this.lk >= 0 ? 1 : -1; S.play('sneeze', { x: this.x, v: .7, p: 1.1 }); o.off(d * rnd(420, 620), -rnd(420, 620)); crumbs(this.x + d * 30, this.y - this.e, 12, 420, { an: d > 0 ? 0 : Math.PI, wd: .9 }); W.emit('blow', this.x, this.y - this.e, d, .7, null); g.swv -= d * 4; g.hap = 0; }, this); }
  // ---- 그리기 ----
  draw(R) {
    const g = this.root, r = this.e, k = this.k, x = this.x; if (g === this) { this.lay(); if (!this.ins && !this.slot && !this.inW && !this.ghost) { const gy = this.low ? this.y : this.on ? this.y : W.under(x, this.y, this.lane, this).y; W.shadow(x, gy - 3, r * 1.9, .28 * Math.max(.15, 1 - (gy - this.y) / 500), r * .44); } }
    const y = this.y - r * (this.dn ? 1 : k), t = this.tx, c = SE.tint, w = r * 2 * (2 - k), h = r * 2 * k; if (this.melt > .05 && !this.ins) FX.icon(K.ball, x, this.y - 2, r * 2.3 * (1 + this.melt), WIN ? [.72, .90, 1] : SE.puff, .55 * Math.min(1, this.melt * 3), 0, false, .16); if (!t.ready) return; R.spr(t, x, y, w, h);
    if (this.dn) FX.icon(K.dot, x, y + r * .92, r * 1.7, SE.dent, .34, 0, false, .34); for (const m of this.mk) if (m.z > .08) { const X = x + m.x * w * .45, Y = y + m.y * h * .45, z = r * m.s * (.5 + .5 * m.z); if (m.k === 0) FX.icon(K.dot, X, Y, z * 2.1, SE.dent, .30 * m.z, 0, false, .7); else if (m.k === 1) FX.icon(K.ball, X, Y, z * .62, c, .75 * m.z); else FX.icon(WIN ? K.leaf : K.crumb, X, Y, Math.min(20, z * .8), WIN ? [.62, .80, .50] : [.86, .66, .42], .9 * m.z, Math.atan2(m.y, m.x)); }
    if (this.face) this.drawFace(R, x, y, r, k, g);
  }
  drawFace(R, x, y, r, k, g) {
    const f = this.face, q = clamp((W.t - f.t) * 3, 0, 1), pop = q < 1 ? q * (1 + Math.sin(q * Math.PI) * .5) : 1, L = g.lk * .15 * r, M = g.ly * .10 * r, X = x + f.u * r + L, Y = y + f.v * r + M, lau = g.hap > 0, shut = lau || g.bl < 0; const ck = W.tex('fc_cheeks'), ey = W.tex(shut ? 'fc_happy' : 'fc_eyes'), mo = W.tex(lau ? 'fc_mouth' : 'fc_smile');
    if (ck.ready) R.spr(ck, X, Y + r * .12, r * 1.36 * pop, r * .36 * pop, { c: col(1, 1, 1, .72) }); if (ey.ready && !f.eyes) R.spr(ey, X, Y - r * .33, r * 1.04 * pop, r * 1.04 * pop * ey.h / ey.w * k, { rot: this.tilt || 0 }); if (mo.ready) R.spr(mo, X, Y + r * (lau ? .42 : .38), r * (lau ? .50 : .52) * pop, r * (lau ? .50 : .52) * pop * mo.h / mo.w, { rot: this.tilt || 0 });
  }
}
const neck = b => clamp(.02 - .26 * b.up.R / b.R, -.24, -.06);          // 목도리 높이: 위에 앉은 머리의 웃는 입을 가리지 않게
const part1 = (g, n) => { for (const q of W.things) if (q instanceof Part && q.n === n && q.host && q.host.root === g) return q; return null; };
// 눈덩이가 날아가 화면 유리에 철퍽
function throwBack(f) {
  if (f.busy || f.air || W.friends.indexOf(f) < 0 || !inYard(f.x)) return; f.s.squash(260); f.look = null; C.rub(f.x + f.w * .3, f.lane, 40, .7); S.play(SE.step, { x: f.x, v: .6 * f.loud }); const t = pick(W.friends.filter(o => o !== f && !o.busy && Math.abs(o.x - f.x) < 620 && Math.abs(o.x - f.x) > 120)); f.lookAt = t || null;
  W.after(.45, () => { if (f.busy) return; f.s.squash(-300); f.gape(.4, 1.3); f.say(['히히, 장난이야!', '히히!'], { again: 6 }); S.play('whoosh', { x: f.x, v: .5 * f.loud, p: 1.3 }); if (t && chance(.6)) toss(f, t); else { const x = f.s.cx, y = f.s.cy - f.h * .3; P.flies.push({ x, y, x1: clamp(x + rnd(-160, 160), W.cam.x + 200, W.cam.x + W.vw - 200), y1: rnd(230, 480), r: 26, t: 0 }); } W.after(1.4, () => { f.lookAt = null; }, f); }, f);
}
export function toss(f, t) { const x = f.s.cx, y = f.s.cy - f.h * .35, T = clamp(Math.abs(t.s.cx - x) / 620, .42, .8), b = W.add(new Ball({ x, y: y + 28, lane: t.lane, R: 28 })); b.by = f; b.vx = (t.s.cx - x) / T; b.vy = (t.s.cy - y) / T - .5 * G * T; b.fly = W.t + 2.5; b.z = 2500; return b; }
// 녹은 자리의 웅덩이
class Puddle extends Thing { constructor(o) { super({ w: 100, h: 30, ghost: true, ...o }); this.z = o.lane - 8; this.t = 0; } update(dt) { this.t += dt; if (this.t > 9) W.remove(this); } draw(R) { const k = Math.min(1, this.t * 3) * smooth(9, 5, this.t), w = this.R * 3.3 * (.6 + .4 * k); FX.icon(K.ball, this.x, this.y - 4, w, WIN ? [.70, .89, 1] : SE.puff, .72 * k, 0, false, .24);
  FX.icon(K.streak, this.x - w * .2, this.y - 9, w * .30, [1, 1, 1], .5 * k, 1.5); if (this.face && this.t < 4) { const a = smooth(4, 3, this.t), e = W.tex(this.t > 1 && this.t < 1.35 || this.t > 2.3 ? 'fc_happy' : 'fc_eyes'), m = W.tex('fc_smile'); if (e.ready && m.ready) { R.spr(e, this.x, this.y - 13, 62, 62 * e.h / e.w * .8, { c: col(1, 1, 1, a) }); R.spr(m, this.x, this.y + 3, 34, 9, { c: col(1, 1, 1, a) }); } } } }

// ================= 눈사람 부품 ================= 눈덩이든 친구든 갖다 대면 그 자리에 척 붙어요
// 목이 없는 친구의 목도리는 입 바로 아래에 작게(얼굴을 덮지 않게): 몸 폭에 대한 너비, 목도리 윗단 높이
const NONECK = new Set(['crab', 'fish', 'whale', 'dolphin', 'shark', 'octo', 'chick', 'penguin', 'turtle']);
export const chin = f => NONECK.has(f.id) ? { w: Math.min(.46, .47 / (1.11 * f.m.ar)), v: Math.min(.60, f.m.an.m[1] + .075) } : null;
const PART = { nose: { art: 'sn_nose', w: 98, h: 56, k: .70 }, hat: { art: 'sn_hat', w: 118, h: 103, k: 1.56 }, scarf: { art: 'sn_scarf', w: 134, h: 149, k: 1.44 }, arm: { art: 'sn_arm', w: 112, h: 97, k: 1.2 }, eyes: { art: 'fc_eyes', w: 112, h: 60, k: 1.06 } };
export class Part extends Item {
  constructor(o) { const q = PART[o.n]; super({ art: q.art, w: q.w, h: q.h, wt: .15, bounce: .3, snd: 'tok', ...o }); this.kind = 'part'; this.w0 = q.w; this.h0 = q.h; this.sized = true; this.host = null; this.hu = this.hv = this.hr = 0; this.jump = 0; this.jy = 0; this.alone = 0; }
  size() { }
  hit(x, y) { if (this.n === 'eyes' && this.host && !this.host.isFriend) return false; const m = this.host ? Math.max(0, (Math.min(64, (this.host.e || 80) * .95) - Math.min(this.w, this.h)) / 2) : Math.max(8, (84 - Math.min(this.w, this.h)) / 2); return Math.abs(x - this.x) < this.w / 2 + m && Math.abs(y - this.y + this.h / 2) < this.h / 2 + m ? (this.host ? 1 : 0) : false; }
  dragStart(p) { if (this.host) this.off(); super.dragStart(p); this.fixed = false; S.play('tok', { x: this.x, v: .5, p: 1.3 }); }
  tap(p) { const b = this.host; if (b && b.isFriend) { this.boing(8); b.laugh(true); return; } if (b) { this.boing(8); if (this.n === 'nose' && b.face && chance(.5)) b.sneeze(this); else b.tap(p); return; } super.tap(p); }
  // 떼어지기(날아가는 빠르기를 줄 수 있어요)
  off(vx = 0, vy = 0) { const b = this.host; this.host = null; this.fixed = false; this.w = this.w0; this.h = this.h0; this.flip = false; this.hide = false; this.jump = this.jy = 0; if (b && b.face && this.n === 'eyes') b.face.eyes = false; if (vx || vy) { this.vx = vx; this.vy = vy; this.vr = vx * .012; this.on = false; this.sleep = 0; this.offT = W.t + 1.1; this.lane = clamp((b && b.lane || 750) + rnd(-10, 26), 640, 786); this.z = this.lane; } if (b && b.isFriend && b.mode !== 'sleep') b.laugh(); }
  onDrop() {
    const x = this.x, y = this.y - this.h / 2; let b = null, bd = 1.28; for (const t of W.things) if (t instanceof Ball && !t.ghost && !t.hide) { const d = Math.hypot(x - t.x, y - t.y + t.e) / Math.max(40, t.e); if (d < bd) { bd = d; b = t; } } if (b) { this.stickOn(b, (x - b.x) / b.e, (y - b.y + b.e) / b.e); return true; }
    const f = W.friendAt(x, y) || W.friendAt(x, y + 24); if (!f) return false; const i = f.s.inv(x, y, P1), u = seatUV(f, i.u, i.v), zz = f.mode === 'sleep'; if (this.n === 'nose' && !zz && f.c.love.includes('carrot') && Math.hypot(u.u - f.m.an.m[0], u.v - f.m.an.m[1]) < .24) { this.eaten(f); return true; } this.wear(f, clamp(u.u, .05, .95), clamp(u.v, 0, .97)); if (zz) return true; f.say(['히히, 장난이야!', '히히!'], { again: 5 }) || f.laugh(true); f.joy = 1; return true;
  }
  // 떨어지다가 눈사람이나 친구 머리에 닿으면 저절로 척
  grab() {
    const x = this.x, y = this.y - this.h / 2; if (W.t < (this.offT || 0)) return false; for (const t of W.things) if (t instanceof Ball && !t.ghost && !t.held && Math.abs(x - t.x) < t.e * .85 && Math.hypot(x - t.x, y - t.y + t.e) < t.e * 1.05 + (this.n === 'hat' ? 24 : 0)) { this.stickOn(t, (x - t.x) / t.e, (y - t.y + t.e) / t.e); return true; }
    if (this.n !== 'hat') return false; for (const f of W.friends) if (!f.hide && !f.glass && Math.abs(x - f.s.cx) < f.w * .3 && Math.abs(this.y - f.headY - 14) < 26) { this.wear(f, .5, .02); if (f.mode === 'sleep') return true; f.laugh(true); f.joy = 1; return true; } return false;
  }
  stickOn(b, u, v, quiet) {
    const n = this.n, r = b.R; this.flip = false; this.hr = 0; if (n === 'hat') { if (b.up && v < 0) b = b.up; if (v < -.25 || b.up) { u *= .3; v = -1.16; this.hr = u * .5; } } else if (n === 'scarf') { if (b.dn && !(b.up && v < 0)) b = b.dn; u = 0; v = b.up ? neck(b) : -.42; } else if (n === 'arm') { const s = u < 0 ? -1 : 1; this.flip = s < 0; u = s * 1.18; v = clamp(v, -.55, .35) - .22; } else { u = clamp(u, -.58, .58); v = clamp(v, n === 'eyes' ? -.62 : -.5, b.dn ? (n === 'eyes' ? -.27 : .02) : .55); if (n === 'nose') this.flip = u < -.12; }
    this.host = b; this.hu = u; this.hv = v; this.fixed = true; this.held = false; this.vx = this.vy = 0; this.ins = null; this.fit(); this.follow(); if (quiet) return; S.play('stick', { x: this.x, v: .7 }); this.boing(9); b.kv -= 4; FX.sparkle(this.x, this.y - this.h / 2, 5, 40); if (n === 'nose') b.wake(u, v); else if (n === 'eyes') { b.wake(u, clamp(v + .33, -.4, .5)); b.face.eyes = true; } else if (b.alive) b.joy(1); else b.root.swv += u * 2;
  }
  wear(f, u, v, quiet) { const n = this.n, a = f.m.an; this.flip = false; this.hr = 0; if (n === 'hat' && v < .34) { u = lerp(u, .5, .7); v = .02; this.hr = (u - .5) * .6; } else if (n === 'scarf') { const c = chin(f); u = lerp(a.m[0], .5, .4); v = c ? c.v + c.w * f.m.ar * .555 : Math.min(.8, a.m[1] + .15); } else if (n === 'nose') { if (Math.hypot(u - a.o[0], v - a.o[1]) < .2) { u = a.o[0]; v = a.o[1]; } this.flip = u < .45; } else if (n === 'arm') this.flip = u < .5; this.host = f; this.hu = u; this.hv = v; this.fixed = true; this.held = false; this.vx = this.vy = 0; this.ins = null; this.fit(); this.follow(); if (quiet) return; if (f.mode === 'sleep') { S.play('cloth', { x: this.x, v: .22 }); S.play('snort', { x: this.x, v: .10, p: f.low * 1.2, d: .2 }); this.boing(4); f.s.squash(80); return; } S.play('stick', { x: this.x, v: .7 }); this.boing(9); f.s.squash(180); }   // 자는 친구에게는 살그머니
  eaten(f) { this.hide = true; this.fixed = true; const m = f.pt('m', P2); this.x = m.x; let n = 0; const c = () => { if (n++ < 4) { f.gape(.14, 1.5); f.s.squash(120); S.play('munch', { x: f.x, v: .5 }); FX.crumbs(f.pt('m', P2).x, P2.y, 4, [1, .56, .12]); W.after(.26, c, f); } else { f.love(true); f.tum = Math.min(1, f.tum + .15); } }; c(); W.after(9, () => this.back(), this); }
  fit() { const b = this.host, k = PART[this.n].k, w = b.isFriend ? clamp((b.curled ? b.H1 * b.m.ar * b.size : b.w) * (this.n === 'hat' ? .52 : this.n === 'scarf' ? (chin(b) || { w: .56 }).w : .40), this.n === 'scarf' ? 56 : 74, 190) : clamp(b.e * k, 36, 190); this.h = this.h0 * w / this.w0; this.w = w; }
  follow() {
    const b = this.host; if (b.isFriend) { const q = b.uv(this.hu, this.hv), a = b.s.at(q.u, q.v, P1), hat = this.n === 'hat' && this.hv < .1; this.rot = b.s.a + this.hr; this.x = a.x; this.y = a.y + this.h * (hat ? .16 : .5) - this.jy; this.z = b.z + .5; this.hide = !!b.hide; this.lane = b.lane; return; }
    this.hide = !!b.hide; const g = b.root, r = b.e, f = this.n === 'nose' && b.face && Math.abs(this.hu - b.face.u) < .1, t = (b.tilt || 0) + (b.up || b.dn || b.face ? 0 : b.rot), c = Math.cos(t), s = Math.sin(t), u = this.hu * r + (f ? g.lk * .21 * r : this.n === 'eyes' ? g.lk * .15 * r : 0), v = this.hv * r + (f ? g.ly * .13 * r : 0); this.x = b.x + u * c - v * s; this.y = b.y - r * (b.dn ? 1 : b.k) + u * s + v * c + this.h / 2 - this.jy; this.rot = t + this.hr; this.lane = b.lane; this.z = this.n === 'arm' ? b.z - .005 : g.z + (this.n === 'scarf' ? .10 : this.n === 'nose' ? .14 : .12);
  }
  // 옆 방에 두고 온 부품은 한참 뒤 마당 제자리로 돌아가요
  back() { const h = this.home; if (this.slot) this.leave(); if (this.ins) this.outof(); FX.poof(h.x, h.y - 30, .7); this.host = null; this.hide = false; this.fixed = false; this.held = false; this.ins = null; this.inW = null; this.wasIn = false; this.w = this.w0; this.h = this.h0; this.flip = false; this.x = h.x; this.y = h.y - 2; this.lane = this.z = h.lane; this.vx = this.vy = this.rot = this.vr = 0; this.on = false; this.sleep = 0; this.k = .2; S.play('poof', { x: h.x, v: .4 }); }
  tick(dt) {
    const o = this.pend; if (o) { const f = W.friends.find(f => f.id === o.id); if (f) { this.pend = null; this.hide = false; this.wear(f, o.u, o.v, true); } else if ((o.t += dt) > 4) { this.pend = null; this.back(); } return; }   // 어제 친구에게 씌운 모자·목도리: 그 친구가 오면 그대로 다시
    const b = this.host; if (this.jump) { this.jump += dt; this.jy = Math.sin(Math.min(1, this.jump / .7) * Math.PI) * 130; if (this.jump > .7) { this.jump = this.jy = 0; this.boing(-8); S.play('tok', { x: this.x, v: .5 }); } } if (b) { this.alone = 0; if (b.dead) { this.host = null; if (b.isFriend) this.back(); else this.off(1, -200); return; } this.fit(); this.follow(); return; }
    if (!this.held && !this.fixed && !this.on && !this.ins && this.vy > 60 && this.grab()) return; if (!this.held && !this.fixed && !this.slot && !inYard(this.x)) { this.alone += dt; if (this.alone > 34) { this.alone = 0; this.back(); } } else this.alone = 0;
  }
  draw(R) { const b = this.host; if (!b) { if (!this.on) return super.draw(R); const t = this.tx; if (!t.ready) return; W.shadow(this.x, this.y - 2, this.w * .85, .22); R.spr(t, this.x, this.y - this.h / 2 * this.k, this.w * (this.flip ? -1 : 1) * (2 - this.k), this.h * this.k, { rot: this.rot }); return; } if (this.hide || !this.tx.ready) return; this.follow(); let t = this.tx, h = this.h; if (this.n === 'eyes' && !b.isFriend && (b.root.hap > 0 || b.root.bl < 0)) { const z = W.tex('fc_happy'); if (z.ready) { t = z; h = this.w * t.h / t.w; } } R.spr(t, this.x, this.y - this.h / 2, this.w * (this.flip ? -1 : 1) * (2 - this.k), h * this.k, { rot: this.rot }); }
}

// ================= 눈 밑에서 자는 친구들 =================
// 눈을 걷으면 새근새근 자는 모습이 보이고, 톡하면 깨서 놀다가 스스로 눈 이불 속으로 돌아가요. 눈을 덮어 주면 도로 쿨쿨
const CRIT = { frog: { w: 106, k: 1.04 }, hedgehog: { w: 118, k: .94 }, snail: { w: 108, k: 1 } };
export class Critter extends Item {
  constructor(o) {
    const c = CRIT[o.n]; super({ art: o.n, w: c.w, h: c.w * .9, wt: .35, bounce: .2, snd: 'squish', ...o }); this.kind = 'critter'; this.tz = W.tex(o.n + '_z'); this.md = 'snow'; this.hide = this.fixed = true;
    this.t = this.act = this.shv = this.rl = this.alone = 0; this.br = rnd(6); this.dir = 1; this.ck = rnd(.2); this.zz = rnd(.5, 2.5); this.hx = this.x; this.hl = this.lane; this.zw = c.w * c.k;
  }
  get zh() { const t = this.tz; return this.zw * (t.ready ? t.h / t.w : .8); }
  cov(k = .3) { return C.mean(this.x, this.lane - this.zh * .45 + 8, this.zw * k); }
  under(R) { const t = this.tz; if (this.md !== 'snow' || !t.ready) return; const b = Math.sin(this.br) * .03; R.spr(t, this.x, this.lane, this.zw * (1 - b * .5), this.zh * (1 + b), { ay: 1 }); }
  mound(a = .2) { C.put(this.x, this.lane - this.zh * .4 + 10, 66, a, .5); }
  found() {
    this.md = 'nap'; this.t = 0; this.hide = false; this.y = this.lane; this.z = this.lane; this.kv = 5; S.play('sparkle', { x: this.x, v: .55 }); FX.sparkle(this.x, this.y - 40, 7, 50); if (W.seen(this.x, 0)) V.say([{ frog: '개구리가 자고 있었네!', hedgehog: '고슴도치가 자고 있었네!', snail: '달팽이가 자고 있었네!' }[this.n], '찾았다!', '여기 있었네!', '쉿, 잠들었네!'], { pri: 0, again: 14 }); W.emit('found', this);
    for (const f of W.friends) if (!f.busy && Math.abs(f.x - this.x) < 420) { f.lookAt = this; W.after(rnd(1.5, 2.5), () => { if (f.lookAt === this) f.lookAt = null; }, f); if (chance(.5)) W.after(rnd(.2, .6), () => !f.busy && f.hop(0, 1), f); }
  }
  wake(v = 520) { this.md = 'up'; this.t = 0; this.fixed = this.hide = false; this.vy = -v; this.on = false; this.sleep = 0; this.act = .8; this.kv = 7; const q = W.idle < 2 ? 1 : .25; S.play('hop', { x: this.x, v: .7 * q, p: 1.1 }); S.play('yawn', { x: this.x, v: .3 * q, p: 1.5 }); FX.stars(this.x, this.y - 60, 6); crumbs(this.x, this.y - 10, 8, 260); }
  dragStart(p) { if (this.md !== 'up') this.wake(0); this.t = 0; super.dragStart(p); }
  onDrop() { this.t = Math.min(this.t, 6); const f = W.friendAt(this.x, this.y - this.h / 2); if (f && f.mode !== 'sleep') { f.tickle(); f.joy = 1; } return false; }
  onTap() { }
  tap(p) {
    FX.ring(p.x, p.y, 76, [1, 1, 1], .3, .5); if (this.md === 'nap') { this.wake(); return; } this.t = Math.min(this.t, 8); this.boing(7); S.play('giggle', { x: this.x, v: .3, p: 1.35 });
    if (this.n === 'frog') { this.vy = -rnd(760, 940); this.on = false; this.sleep = 0; S.play('boing', { x: this.x, v: .5, p: 1.2 }); } else if (this.n === 'hedgehog') this.roll1(chance(.5) ? 1 : -1, 420); else { this.rl = 1.1; S.play('squish', { x: this.x, v: .5 }); }
  }
  roll1(d, v) { this.dir = d; this.rl = 1; this.vx = d * v; this.vy = -170; this.on = false; this.sleep = 0; S.play('slide', { x: this.x, v: v > 400 ? .3 : .1, p: 1.3 }); }
  // 깨어 있을 때 하는 일: 개구리는 폴짝, 고슴도치는 데굴데굴, 달팽이는 느릿느릿
  step() {
    const d = this.dir = Math.abs(this.x - this.hx) > 260 ? Math.sign(this.hx - this.x) : this.x < P.x + 90 ? 1 : this.x > P.x + P.w - 90 ? -1 : chance(.5) ? 1 : -1, n = this.n; this.flip = n === 'snail' ? d > 0 : d < 0;
    if (n === 'frog') { const k = chance(.3) ? 1.35 : 1; this.vx = d * rnd(110, 230); this.vy = -rnd(430, 600) * k; this.on = false; this.sleep = 0; this.kv += 5; S.play(k > 1 ? 'boing' : 'hop', { x: this.x, v: .14, p: 1.3 }); this.act = rnd(.8, 1.5); } else if (n === 'hedgehog') { if (chance(.5)) this.roll1(d, rnd(200, 330)); else { this.vx = d * 90; this.vy = -230; this.on = false; this.sleep = 0; } this.act = rnd(1.2, 2.2); } else { this.crawl = 1.6; this.act = rnd(1.8, 2.8); }
  }
  // 다시 눈 이불 속으로 퐁
  dig() { this.md = 'dig'; this.t = 0; this.lane = this.hl; this.vx = clamp((this.hx - this.x) / .5, -700, 700); this.vy = -640; this.on = false; this.sleep = 0; this.rl = 0; this.kv = 6; S.play('hop', { x: this.x, v: .14, p: 1.2 }); }
  bury(quiet) {
    this.md = 'snow'; this.hide = this.fixed = true; this.held = false; this.x = this.hx; this.lane = this.z = this.y = this.hl; this.vx = this.vy = this.rot = this.rl = this.alone = 0; this.ins = this.inW = null; this.wasIn = false; const y = this.lane - this.zh * .42 + 8; C.put(this.x, y, 86, .5, .6); C.put(this.x, y, 86, .3, .6); if (quiet) return;
    S.play(SE.hit, { x: this.x, v: .2 }); crumbs(this.x, this.y - 10, 14, 340); powder(this.x, this.y - 14, 1);
  }
  land() { if (this.md === 'dig') this.bury(); else if (inYard(this.x) && !this.ins && !this.rest) C.press(this.x, this.lane + 4, 30, 11, .7); }
  tick(dt) {
    this.br += dt * 2.2; this.ck -= dt; if (this.rl > 0) this.rl -= dt; if (this.shv > 0) this.shv -= dt; const m = this.md;
    if (m === 'snow') {
      if (this.ck < 0) { this.ck = .12; if (this.cov() < .44) { this.found(); return; } if (C.at(this.x, this.lane - this.zh * .4 + 10) < .60 && this.cov() > .9) this.mound(.02); }
      if ((this.zz -= dt) < 0) { this.zz = rnd(1.8, 3.2); if (W.seen(this.x, 0)) this.zzz(); } return;
    }
    if (m === 'nap') {
      this.t += dt; if ((this.zz -= dt) < 0) { this.zz = rnd(1.1, 1.8); this.zzz(); }
      if (this.ck < 0) { this.ck = .15; if (this.t > 1 && this.cov(.4) > .72) { this.bury(true); S.play('hum', { x: this.x, v: .5, p: 1.3 }); FX.hearts(this.x, this.y - 50, 4); V.say('꼭꼭 숨었네!', { pri: 0, again: 30 }); return; } }
      if (this.t > 9 && !this.cold) { this.cold = true; this.shv = 1.2; W.after(1.1, () => { this.cold = false; if (this.md !== 'nap') return; S.play('sneeze', { x: this.x, v: .35, p: 1.5 }); crumbs(this.x, this.y - 40, 6, 260); this.wake(380); }, this); } return;
    }
    if (this.held) { this.holdRot = Math.sin(W.t * 11) * .16; this.alone = 0; return; }
    if (!inYard(this.x)) { if ((this.alone += dt) > 26) { FX.poof(this.x, this.y - 40, .7); S.play('poof', { x: this.x, v: .4 }); this.bury(true); } return; } this.t += dt; const down = this.on && !this.rest; if (this.n === 'hedgehog' && this.rl > 0) this.vr = 0;
    if (m === 'dig') { if (this.t > 2) this.bury(true); return; } if (this.crawl > 0) { this.crawl -= dt; if (down) { this.vx = this.dir * 62; this.sleep = 0; this.k = 1 + Math.sin(W.t * 9) * .05; if (chance(dt * 9)) FX.add({ k: K.spark, x: this.x - this.dir * 40, y: this.y - 4, s0: 12, s1: 4, life: .8, c: [.9, 1, .95], a: .8, add: true, z: 0 }); } }
    this.act -= dt; if (this.act < 0 && (down || this.rest)) { if (this.t > 15 && down) this.dig(); else this.step(); }
  }
  zzz() { const L = P.zs, q = L.length > 11 ? L.shift() : {}; q.x = this.x + this.zw * .3; q.y = this.lane - this.zh * .7; q.t = 0; q.p = rnd(6); L.push(q); }
  draw(R) {
    const nap = this.md === 'nap', ball = this.n === 'hedgehog' && this.rl > 0 || this.md === 'dig', t = nap || ball ? this.tz : this.tx; if (!t.ready) return; const w = nap || ball ? this.zw : this.w, h = w * t.h / t.w, x = this.x + (this.shv > 0 ? Math.sin(W.t * 60) * 3 : 0);
    if (!this.ins && !this.inW) { const gy = nap || this.on ? this.y : W.under(this.x, this.y, this.lane, this).y; W.shadow(x, gy - 2, w * .85, .22 * Math.max(.15, 1 - (gy - this.y) / 500)); }
    const b = nap ? Math.sin(this.br) * .03 : 0, hid = this.n === 'snail' && this.rl > 0 && !nap ? .72 : 1, k = this.k * hid; if (ball) this.spn = (this.spn || 0) + this.vx * W.dt / (h * .5); else this.spn = 0; R.spr(t, x, this.y - h / 2 * k, w * (this.flip ? -1 : 1) * (2 - k) * (1 - b * .5), h * k * (1 + b), { rot: this.rot + this.spn });
  }
}

// ================= 눈밭 =================
// 숨은 것이 놓일 자리(장소 안 x, y). 맨 앞은 첫 화면에서도 보이는 곳이라 동물 하나가 늘 자고, 맨 끝 둘은 당근과 모자
const SPOT = [[1312, 672], [1160, 684], [66, 776], [176, 790], [282, 772], [388, 790], [500, 778], [1092, 794]], SPN = [700, 792], SPH = [604, 784];
const FOOD = ['star', 'goguma', 'cookie', 'corn', 'lolly', 'star', 'melon']; let mk = null; import('./foods.js').then(m => { mk = m.makeFood; }).catch(() => { });
export function candy(name, x, y, lane) { const t = mk ? mk(name, x, y, { lane }) : W.add(new Item({ art: 'fo_' + name, x, y, lane, w: 104, h: 98, kind: 'food', food: name, wt: .25, bounce: .4, snd: 'tok' })); t.lane = t.z = lane; t.on = false; return t; }
const GOOD = { nose: [96, -.35, 'sn_nose'], hat: [112, .12, 'sn_hat'], ball: [92, 0, 'ball'], food: [104, .12] };
// 손가락 앞에 뭉쳐지는 눈
class Clump {
  constructor() { this.on = false; this.x = this.y = this.vol = this.r = this.rot = 0; this.z = 700; }
  draw(R) { const t = snT('sn_ball'), r = this.r; if (r < 9 || !t.ready) return; W.shadow(this.x, this.y - 2, r * 1.9, .24, r * .42); R.spr(t, this.x, this.y - r * .74, r * 2.04, r * 1.86, { rot: this.rot }); FX.icon(K.dot, this.x + Math.cos(this.rot) * r * .4, this.y - r * .74 + Math.sin(this.rot) * r * .4, r * .6, SE.dent, .3); }
}
// 발치 앞쪽 눈: 물건마다 하나씩 돌려써요
class Front { constructor() { this.z = this.x0 = this.x1 = this.line = this.n = 0; this.mud = false; this.sh = new Float32Array(20); } draw(R) { const e = this.mud ? 60 : 0; if (e) { P.mudC.front(R, this.x0, this.x1, this.line, this.sh, this.n); P.def.mudEdge(P, R); } C.front(R, this.x0 - e, this.x1 + e, this.line, this.sh, this.n); } }
const FR = [], SS = new Float32Array(6 * 48); let nF = 0, nS = 0;
// 친구를 파묻은 눈 더미
class Heap { constructor() { this.f = null; this.z = 0; } draw(R) { const f = this.f, t = snT('sn_mound'), k = f.burK || 0; if (!t.ready || k < .02) return; const w = f.w * (1 + .5 * k), h = f.h * (.08 + .44 * k); W.shadow(f.s.cx, f.lane + 6 - h * .1, w * 1.02, .2 * k, h * .34); R.spr(t, f.s.cx, f.lane + 14, w, h, { ay: 1 }); } }
const HP = [];
// 눈 구멍에 꽂혀 빼꼼 나온 당근과 모자: 눈 위에 그리고 발치 앞쪽 눈을 다시 덮어서, 반 넘게 또렷이 보여요
const peek = h => !h.got && !h.th && (h.n === 'nose' || h.n === 'hat') && h.tx.ready;
class Peek { constructor() { this.h = null; this.z = 0; } draw(R) { const h = this.h; R.spr(h.tx, h.x, h.y - h.w * PK[h.n], h.w, h.w * h.tx.h / h.tx.w, { ay: 1, rot: h.rot }); } }
const PP = [new Peek(), new Peek()], PK = { nose: .10, hat: .10 };
// 눈 밑에서 자는 동물의 z 글자: 서 있는 친구들보다 뒤에 그려서 얼굴을 가리지 않아요
const ZC = [.62, .76, 1], zDraw = R => { for (const q of P.zs) { const k = q.t / 1.8; FX.icon(K.zzz, q.x + 16 * q.t + Math.sin(q.p + W.t * 3) * 5, q.y - 44 * q.t, lerp(12, 36, k), ZC, .95 * Math.min(1, k / .2, (1 - k) / .4)); } };
// 눈 구멍 속 둥근 그늘: 숨은 것이 바닥 풀·돌과 섞이지 않고 또렷하게 보여요
let HOLE = null; const holeTex = () => { const c = document.createElement('canvas'); c.width = 200; c.height = 120; const g = c.getContext('2d'); g.translate(100, 60); g.scale(1, .6); const q = g.createRadialGradient(0, -26, 8, 0, 0, 99), a = WIN ? ['145,185,222', '176,209,238', '220,238,255'] : ['190,146,92', '214,176,118', '240,216,164']; q.addColorStop(0, `rgba(${a[0]},1)`); q.addColorStop(.55, `rgba(${a[1]},1)`); q.addColorStop(.86, `rgba(${a[2]},.95)`); q.addColorStop(1, `rgba(${a[2]},0)`); g.fillStyle = q; g.fillRect(-100, -100, 200, 200); return W.R.fromSource(c, { mip: true }); };

// 바닥이 드러난 구멍 둘레에서는 갈색이 옅어져요(녹은 자리에 갈색 톱니 조각이 남지 않게)
function thinMud(x, y, rx, ry) { const m = C.m, B = m && C._cells(x, y, rx, ry); if (!B) return; const { gw, g, cut } = C; for (let j = B[1]; j <= B[3]; j++) for (let k = j * gw + B[0], e = j * gw + B[2]; k <= e; k++) { if (!(m[k] > .02)) continue; let d = 30; for (let b = -4; b < 5; b++) for (let a = -5; a < 6; a++) { const q = k + b * gw + a, l = a * a + b * b * 1.5; if (l < d && g[q] < cut + .015) d = l; } if (d < 30) m[k] = Math.min(m[k], smooth(1, 5.4, Math.sqrt(d)) * .9); } }
const ball = (x, y, R) => W.add(new Ball({ x: P.X(x), y, lane: y, R }));
const part = (n, x, y, o) => { const q = W.add(new Part({ n, x: P.X(x), y, lane: y, ...o })); P.parts.push(q); return q; };
export function snowInit(p) {
  P = p; const X = p.X; for (const n of ['fc_happy', 'fc_eyes', 'fc_mouth', 'fc_smile', 'fc_cheeks', 'sn_cap', 'mudpool']) W.tex(n); snT('sn_ball'); snT('sn_mound'); p.flies = []; p.zs = []; HOLE = HOLE || holeTex(); p.fixL.push({ z: 699.4, draw: zDraw }); p.hid = []; p.parts = []; p.clumps = [new Clump(), new Clump(), new Clump()]; p.today = new Date().toDateString(); p.fallT = 0;
  const e = (x, y) => Math.hypot((x - X(MUD.x)) / (MUD.w * .5), (y - MUD.y) / (MUD.h * .5)) + .02 * Math.sin(x * .045) + .015 * Math.sin(x * .019 + 1) + .07 * smooth(MUD.y, MUD.y - 44, y);
  C = p.snow = new Cover({ x: p.x, y: TOP, w: p.w, h: 840 - TOP, cell: 4, thick: T0, base: .5, cut: .13, wave: .07, dirtC: DIRT, tx: WIN ? W.tex(SE.bg) : null, at0: [p.x, 0, 1600, 800], ...SE.cover, mask: (x, y) => (smooth(.82, 1.14, e(x, y)) * .5 + smooth(.98, 1.42, e(x, y)) * .5) * (1 + .5 * smooth(1560, 1592, x - p.x + 7 * Math.sin(y * .07))) * (WIN ? 1 : smooth(0, 16, y - 596 - 13 * Math.sin(x * .011) - 7 * Math.sin(x * .029 + 1))) }); C.fill();
  for (const [n, k] of [['stain', 1], ['press', 1.6], ['rub', 1]]) { const f = C[n]; C[n] = function (x, y, rx, ry, ...a) { const v = f.call(this, x, y, rx, ry, ...a); thinMud(x, y, rx * k, n === 'rub' ? rx * .7 : ry * k); return v; }; }
  // 처음 만나는 눈사람: 웃고 있는 눈덩이 머리를 몸에 올리기만 하면 완성돼요. 집 앞에는 벌써 살아 있는 꼬마 눈사람
  const b = ball(1040, 764, 66), h = ball(902, 782, 45); part('arm', 1120, 780).stickOn(b, 1, -.2, true); part('arm', 960, 784).stickOn(b, -1, -.2, true); part('scarf', 1010, 786).stickOn(b, 0, 0, true); part('eyes', 900, 784).stickOn(h, 0, -.3, true); h.face = { u: 0, v: .03, t: -9, eyes: true }; for (const n of ['nose', 'hat']) { const q = part(n, n === 'hat' ? 1190 : 830, 784); q.hide = q.fixed = true; }
  const m = ball(1552, 678, 46), n = ball(1552, 600, 37); n.dn = m; m.up = n; n.fixed = true; const c = part('nose', 1480, 700); c.stickOn(n, .04, .02, true); n.face = { u: .04, v: .02, t: -9 }; m.lay();
  hideAll(p, []); W.surfs.push(p.sf = surf());
}
// 날마다 다른 자리에 숨기기
function hideAll(p, got, same) {
  let s = 7; for (const c of p.today) s = (s * 31 + c.charCodeAt(0)) >>> 0; const r = n => { s = (s * 1103515245 + 12345) >>> 0; return (s >>> 9) % n; }, L = SPOT.map((_, i) => i), take = n => L.splice(r(Math.min(n, L.length)), 1)[0]; for (const h of p.hid) if (h.th) W.remove(h.th); p.hid.length = 0;
  const A = ['frog', 'hedgehog', 'snail'], a = A.splice(r(3), 1)[0], at = [[a, SPOT[take(1)]], [A[0], SPOT[take(3)]], [A[1], SPOT[take(9)]], ['food', SPOT[take(9)]], ['ball', SPOT[take(9)]]]; for (const [n, q] of [['nose', SPN], ['hat', SPH]]) if (lost(p, n)) at.push([n, q]);
  at.forEach(([n, q]) => { const x = p.X(q[0]), y = q[1], g = got.includes(n) && n !== 'nose' && n !== 'hat'; if (GOOD[n]) { const f = n === 'food' ? FOOD[r(FOOD.length)] : n; p.hid.push({ n, f, x, y, got: g, w: GOOD[n][0], rot: GOOD[n][1], tx: W.tex(GOOD[n][2] || 'fo_' + f), th: null, t: rnd(.14) }); if (!g && !same) C.put(x, y - 20, 58, .16, .5); return; } const th = W.add(new Critter({ n, x, y, lane: y })); if (!same) th.mound(.24); p.hid.push({ n, x, y, th, got: false }); });
  if (!same) for (const h of p.hid) if (h.n === 'nose' || h.n === 'hat') for (let i = 0; i < 3; i++) C.rub(h.x + (h.n === 'nose' ? 10 : -6), h.y - (h.n === 'nose' ? 14 : 36), 42 - i * 3, 1, 0, 0, .58);   // 당근과 모자는 끝이 살짝 보여요
  for (const h of p.hid) if (!h.th) h.c0 = Math.max(.12, C.mean(h.x, h.y - h.w * .36 + 8, h.w * .27));   // 처음보다 뚜렷이 걷히면 나와요
}
const lost = (p, n) => p.parts.find(q => q.n === n && q.hide && !q.host && !q.pend);
function reveal(h) {
  h.got = true; const x = h.x, y = h.y, q = W.idle < 2 ? 1 : .25; S.play(SE.hit, { x, v: .7 * q, p: 1.2 }); S.play('sparkle', { x, v: .6 * q, d: .08 }); FX.stars(x, y - 40, 9); crumbs(x, y - 10, 10, 320); if (W.seen(x, 0)) V.say(h.n === 'food' ? ['우와, 보물이다!', '찾았다!'] : ['찾았다!', '여기 있었네!'], { pri: 0, again: 12 }); let t;
  if (h.n === 'nose' || h.n === 'hat') { t = lost(P, h.n); if (!t) return; t.hide = t.fixed = false; t.x = x; t.y = y; t.lane = y; } else if (h.n === 'food') t = candy(h.f, x, y, y); else t = toyBall(x, y); t.vy = -720; t.vx = rnd(-60, 60); t.on = false; t.sleep = 0; t.vr = rnd(-4, 4); t.kv = 6; W.emit('found', t);
}
const toyBall = (x, y) => { const t = W.add(new Item({ art: 'ball', x, y, lane: y, w: 92, h: 93, wt: .2, bounce: .74, roll: true, snd: 'boing', sp: 1.3 })); t.yb = true; t.land = v => { if (inYard(t.x) && !t.rest && !t.ins) C.press(t.x, t.lane, 34, 13, .8); }; return t; };

// ---- 손가락으로 눈밭 만지기 ----
function surf() {
  return {
    hit: (x, y) => inYard(x) && y > (WIN ? TOP + 4 : 600) && !mudAt(x, y, .95),
    down(q) { const y = gyOf(q.y); q.sq = 0; q.hx = q.hy = 0; q.cl = null; for (const h of P.hid) if (peek(h) && Math.abs(q.x - h.x) < h.w * .52 && Math.abs(q.y - h.y + h.w * .4) < h.w * .5) reveal(h);   // 보이는 것은 만지면 뽁 나와요
      C.press(q.x, y, 26, 14, .6); S.play(SE.step, { x: q.x, v: .45 }); crumbs(q.x, q.y, 3, 150); if (P.handT > W.t) C.stain(q.x, y, 26, 13, .5); },
    tap(q) { const y = gyOf(q.y); C.rub(q.x, y, 32, .85, 0, 0, .56); powder(q.x, q.y, .5); S.play(SE.hit, { x: q.x, v: .3, p: 1.35 }); for (const h of P.hid) { const c = h.th; if (c && c.md === 'snow' && Math.hypot(q.x - c.x, q.y - c.y + 30) < 80) { c.zzz(); S.play('snore', { x: c.x, v: .2, p: 1.4 }); } } if (q.cl) spill(q); },
    move(q, dt) {
      W.rubbed(); const l = Math.hypot(q.dx, q.dy); if (l < .4) return; const sp = Math.hypot(q.vx, q.vy), r = clamp(48 - sp * .006, 36, 46), n = Math.min(9, Math.ceil(l / 9)); let v = 0; for (let i = 1; i <= n; i++) { const k = 1 - i / n; C.rub(q.x - q.dx * k, gyOf(q.y - q.dy * k), r, clamp(l / n * .052, .10, .5), q.dx, q.dy, .54); v += C.took; }
      S.keep('snow' + q.id, SE.rub, clamp(.10 + l / 24, .12, .9) * (v > 14 ? 1 : .3), SE.rp * clamp(.80 + l / 50, .80, 1.45), q.x); q.sq = 0; if (v > 30 && chance(clamp(l / 26, .08, .8))) FX.burst(K.ball, q.x + q.dx, q.y, 1 + (l > 16), { sp: 90 + l * 9, an: Math.atan2(q.dy - Math.abs(q.dx) * .7 - 4, q.dx), wd: 1.1, s: 15, s1: 6, g: 1000, life: .5, c: SE.puff }); if (P.handT > W.t) C.stain(q.x, gyOf(q.y), 22, 11, .4);
      if (l > 26 && v > 60 && chance(.3)) powder(q.x + q.dx, q.y, .6); gather(q, v, l, dt); burying(q, v);
    },
    up(q) { if (q.cl) { if (q.cl.r > 21) rollOut(q); else spill(q); } },
  };
}
// 미는 쪽으로 눈이 뭉쳐요. 방향을 바꾸면 그 자리에 내려놓고 새로 모아요
function gather(q, v, l, dt) {
  const ux = q.dx / l, uy = q.dy / l, h = Math.hypot(q.hx, q.hy); if (h > .45 && ux * q.hx + uy * q.hy < -.15) { spill(q); q.hx = ux * .5; q.hy = uy * .5; return; } const k = 1 - Math.exp(-l / 40); q.hx = lerp(q.hx, ux, k); q.hy = lerp(q.hy, uy, k); let c = q.cl; if (!c) { if (v < 8) return; c = P.clumps.find(c => !c.on); if (!c) return; q.cl = c; c.on = true; c.vol = c.r = c.rot = 0; c.x = q.x; c.y = gyOf(q.y) + 6; }
  c.vol += v * CLV; c.r = Math.cbrt(c.vol); const m = 1 - Math.exp(-l / 14), r = c.r; c.x = lerp(c.x, q.x + q.hx * (r * .5 + 24), m); c.y = lerp(c.y, gyOf(q.y) + q.hy * (r * .2 + 10) + 7, m); c.z = c.y; c.rot += (q.dx + q.dy * .4) / Math.max(12, r); if (r > 32) rollOut(q, true);
}
function rollOut(q, give) { if (!tidy()) { spill(q); return null; } const c = q.cl, r = c.r; q.cl = null; c.on = false; const b = W.add(new Ball({ x: c.x, y: c.y, lane: clamp(c.y, 560, 790), R: r })); b.rot = c.rot; b.kv = 6; S.play(SE.hit, { x: c.x, v: .6, p: 1.15 }); FX.sparkle(c.x, c.y - r, 5, r); if (give) { W.give(q, b); S.play('grow', { x: c.x, v: .2, p: 1.3 }); } else b.vx = clamp(q.vx * .4, -420, 420); return b; }
function spill(q) { const c = q.cl; q.cl = null; if (!c) return; c.on = false; if (c.r > 9) { C.put(c.x, c.y - 4, clamp(c.r * 1.7, 24, 60), clamp(c.r / 60, .12, .5), .55); if (c.r > 16) S.play(SE.step, { x: c.x, v: .3 }); } }
// 눈덩이가 너무 많으면 안 보이는 작은 것부터 사르르
function tidy() { let n = 0, b = null; for (const t of W.things) if (t instanceof Ball) { n++; if (!t.up && !t.dn && !t.held && !t.face && (!b || t.R < b.R)) b = t; } if (n > 9 && b) { powder(b.x, b.y - b.R, .8); W.remove(b); n--; } return n < 14; }
// 꾹 누르고 있으면 손안에서 눈이 뭉쳐요
function squeeze(q, dt) { if (q.mode !== 'surf' || q.sf !== P.sf || !(q.still > .32) || C.mean(q.x, gyOf(q.y), 60) < .15 && !q.cl) return; q.sq += dt; let c = q.cl; if (!c) { c = P.clumps.find(c => !c.on); if (!c) return; q.cl = c; c.on = true; c.vol = c.rot = 0; c.x = q.x; c.y = gyOf(q.y) + 8; } c.vol += dt * 52000; c.r = Math.cbrt(c.vol); c.z = c.y; c.x = q.x + Math.sin(W.t * 40) * 1.6;
  c.rot += dt * 2; C.rub(q.x, gyOf(q.y), 40 + q.sq * 40, .05, 0, 0, .5); S.keep('sqz', SE.rub, .5, .75 + c.r / 50, q.x); if (chance(dt * 26)) { const a = rnd(6.28); FX.add({ k: K.ball, x: q.x + Math.cos(a) * 80, y: q.y + Math.sin(a) * 46, vx: -Math.cos(a) * 210, vy: -Math.sin(a) * 120, s0: 15, s1: 7, life: .34, c: SE.puff }); } if (c.r > 33) rollOut(q, true); }

// ---- 친구와 눈 ----
// 눈을 친구 발치로 밀면 폭 파묻혔다가 짠! 하고 튀어나와요
function burying(q, v) { if (v < 10) return; for (const f of W.friends) { if (f.mode !== 'free' || f.air > .1 || !inYard(f.x) || Math.abs(q.x - f.s.cx) > f.w * .72 || Math.abs(gyOf(q.y) - f.lane) > 62) continue; const b0 = f.bur || 0; f.bur = Math.min(1, b0 + v * .00012); f.burT = Math.max(f.burT || 0, W.t + 5); if (f.bur > .25) { f.pausedMind = true; f.burP = true; f.act = null; } if (b0 < 1 && f.bur >= 1) { f.burT = W.t + 7; S.play(SE.step, { x: f.x, v: .6, p: .8 }); f.laugh(true); V.say('꼭꼭 숨었네!', { pri: 0, again: 40 }); } } }
function burst(f) { if (!(f.bur > 0)) return; const k = f.burK || 0; f.bur = 0; if (f.burP) { f.burP = false; f.pausedMind = false; } if (k < .22) return; powder(f.s.cx, f.lane - f.h * .25 * k, 1 + k); crumbs(f.s.cx, f.lane - f.h * .3 * k, 8 + k * 14 | 0, 460); S.play(SE.hit, { x: f.x, v: .8 }); S.play('poof', { x: f.x, v: .5 }); C.put(f.s.cx - f.w * .5, f.lane, 60, .3 * k); C.put(f.s.cx + f.w * .5, f.lane, 60, .3 * k); for (let i = 0; i < 8; i++) SE.skin(f, rnd(.1, .9), rnd(.45, .95), .11, .6); if (f.mode === 'free') f.hop(0, 1.5); f.say(['깜짝이야, 히히!', '히히!'], { again: 4 }) || f.laugh(true); if (k > .8) V.say('폴짝! 나왔다!', { pri: 0, again: 20 }); }
// 걸은 만큼 왼발 오른발 자국(바닥이 다 드러나지는 않게), 진흙 발이면 갈색으로
function stepOn(f) {
  const x = f.s.cx, w = f.w; if (f.stX === undefined || Math.abs(x - f.stX) > w * 3) { f.stX = x; return; } if (Math.abs(x - f.stX) < w * .34) return; const d = f.stD = f.stD > 0 ? -1 : 1, fx = (x + f.stX) / 2 + d * w * .03, fy = f.lane + 4 + d * 6, u = C.up(fx, fy), wt = f.c.wt * f.size; f.stX = x;
  if (u > 8) { C.press(fx, fy, clamp(w * .125, 13, 34), clamp(w * .06, 8, 15), clamp(.52 + wt * .10, .52, .88)); S.play(SE.step, { x, v: clamp(.05 + wt * .035, .05, .17) * (1 + f.loud), p: clamp(1.3 / Math.sqrt(wt + .35), .7, 1.5), gap: .08 }); if (chance(.35)) crumbs(fx, fy - 4, 2, 120); }
  if (f.mudF > .04 || f.mud > .3) { C.stain(fx, fy, w * .11, 9, clamp(Math.max(f.mudF || 0, f.mud * .6) * 1.2, .25, .9)); if (f.mudF > 0) f.mudF = Math.max(0, f.mudF - .05); }
}
function friendTick(f, dt) {
  const y = inYard(f.x), sn = f.skin.much('snow'); f.burK = (f.burK || 0) + ((f.bur || 0) - (f.burK || 0)) * Math.min(1, dt * 7); if (f.bur > 0 && (f.burT < W.t || f.mode !== 'free' || f.air > .14 || !y)) burst(f);
  // 녹은 얼음판 위에서는 쭈르륵
  const ice = y && f.mode === 'free' && !f.sup && !f.ins && iceAt(f.s.cx, f.lane) && C.up(f.s.cx, f.lane) < 5; if (ice) { f.slip = true; f.ice1 = true; if (!f.air && Math.abs(f.s.vcx) > 90 && !(f.icT > W.t)) { f.icT = W.t + 3; f.s.push(Math.sign(f.s.vcx) * 420, 0); f.s.wobble(300); f.dizzy = Math.max(f.dizzy, .35); S.play('slide', { x: f.x, v: .1 + .24 * f.loud }); f.laugh(true); } } else if (f.ice1) { f.ice1 = false; f.slip = false; }
  if (y && f.mode === 'free' && !f.sup && !f.ins && f.air < .12) stepOn(f);
  if (!WIN) return; // 눈을 많이 묻히면 친구가 눈사람처럼. 한참 뽐내다가 푸르르 털어 내요
  if (sn > .40 && !f.sman && !f.busy) { f.sman = W.t + 9; S.play('magic', { x: f.x, v: .5 }); FX.sparkle(f.s.cx, f.s.cy, 14, f.w * .7); f.joy = 1; f.laugh(true); f.hop(0, 1.2); V.say(['짠!', '우와!'], { pri: 0, again: 25 }); } else if (f.sman) { if (!f.air && chance(dt * 1.6)) f.s.wobble(rnd(-260, 260)); if (sn < .2) f.sman = 0; else if (f.sman < W.t && f.mode === 'free') { f.sman = 0; shakeSnow(f); } }
}
export function shakeSnow(f) { S.play('shake', { x: f.x, v: .8 }); let n = 0; const g = () => { if (n++ > 11 || f.mode === 'held') return; f.s.wobble(n % 2 ? 620 : -620); f.skin.fade('snow', .11); const d = n % 2 ? 1 : -1; for (let i = 0; i < 2; i++) FX.add({ k: K.ball, x: f.s.cx + d * f.w * rnd(.2, .5), y: f.s.cy + rnd(-.4, .3) * f.h, vx: d * rnd(160, 520), vy: -rnd(60, 380), g: 1200, s0: rnd(12, 24), s1: 8, life: .7, c: SE.puff }); W.after(.055, g, f); }; g(); f.shut = .8; W.after(.8, () => { f.laugh(true); if (inYard(f.x)) { C.put(f.s.cx - f.w * .7, f.lane, 56, .25); C.put(f.s.cx + f.w * .7, f.lane, 56, .25); } }, f); }
// 진흙 묻은 친구가 눈밭에서 데굴데굴: 갈색 자국이 남고, 구를 때마다 깨끗해져요
export function mudRoll(f, d) {
  const ok = () => !f.busy && !f.ptr && !f.dead && inYard(f.x) && !f.sup; if (!ok() || f.air || f.rolT > W.t || f.mud < .05 || C.up(f.s.cx, f.lane) < 4) return false; const x0 = f.x - P.x; d = x0 < 260 ? 1 : x0 > 1500 ? -1 : d || (chance(.5) ? 1 : -1); if (mudAt(f.x + d * 300, f.lane, 1.2) || mudAt(f.x + d * 160, f.lane, 1.2)) d = -d; f.rolT = W.t + 3.4; f.shut = .5; f.laugh(true); let n = 0;
  const smear = () => { const x = f.s.cx, y = clamp(f.lane, TOP + 40, 786), w = f.w; C.press(x, y - 4, w * .42, 18, .8); for (let i = 0; i < 4; i++) C.stain(x + rnd(-.4, .4) * w, y + rnd(-9, 7), rnd(16, 34), rnd(7, 12), .9); powder(x, y - 6, .9); crumbs(x, y - 8, 7, 300); S.play(SE.hit, { x, v: .1 + .5 * f.loud, p: .95 }); S.keep('mrol' + f.id, SE.rub, .5 * f.loud, 1.3, x); f.skin.thin(.36); for (let i = 0; i < 3; i++) SE.skin(f, rnd(.1, .9), rnd(.1, .9), .12, .5); };
  const go = () => { if (!ok()) return; if (n) smear(); if (n++ > 2) { f.skin.thin(.7); W.after(.35, () => ok() && shakeSnow(f), f); return; } f.launch(d * 235, -470, d * 16); f.lane = clamp(f.lane, 712, 776); W.after(.42, go, f); }; f.s.squash(280); W.after(.14, go, f); return true;
}
// 종소리·기적 소리에 눈사람이 폴짝 대답하고, 크게 울리면 눈 밑에서 자던 친구가 쏙 나와요
export function snowHey(x, k = 1) {
  for (const t of W.things) { const d = Math.abs(t.x - x); if (t instanceof Ball && t.face && d < 1100) W.after(.12 + d / 1500, () => { const g = t.root; if (g.held || t.dead) return; g.hap = 1; g.swv += (t.x < x ? 1 : -1) * (2 + 3 * k); g.hopUp(200 + 190 * k); S.play('giggle', { x: t.x, v: .10 + .14 * k, p: 1.2 }); }, t);
    else if (k > .5 && t instanceof Critter && t.md === 'snow' && d < 380 && W.seen(t.x, 0)) W.after(.5, () => { if (t.md !== 'snow') return; C.rub(t.x, t.lane - t.zh * .45 + 8, 62, 1, 0, 0, .6); t.found(); W.after(.6, () => t.md === 'nap' && t.wake(560), t); }, t); }
}
// 눈 위에 벌러덩 누워 팔을 휘저으면 눈 천사 자국
function angel(f) { if (f.busy || f.air || !inYard(f.x)) return; f.flopOver(); const x = f.s.cx, y = clamp(f.lane + 6, TOP + 40, 780); let n = 0; const g = () => { if (n++ > 8 || f.mode !== 'free') return; const d = n % 2 ? 1 : -1; C.rub(x + d * f.w * .4, y, f.w * .30, .5, 0, d, .42); C.rub(x, y, f.w * .34, .3, 0, 0, .4); S.play(SE.step, { x, v: .4 * f.loud }); crumbs(x + d * f.w * .5, y - 6, 2, 240); W.after(.24, g, f); }; W.after(.5, g, f); }

// ================= 매 장면 =================
export function snowUpdate(p, dt) {
  // 눈이 내리면 파인 곳부터 다시 덮여요. 모래밭은 바람에 조금씩 고르게
  //  눈밭 전체를 한 장면에 셈하면 그 장면만 멈칫해서, 세로로 여섯 토막 내어 번갈아 셈해요
  const sn = WIN ? Sky.snowN : .10; if (sn > .08 && (p.fallT -= dt) < 0) { const k = p.fallK = ((p.fallK || 0) + 1) % 6; p.fallT = (WIN ? .18 : .5) / 6; C.fall(WIN ? .0062 * sn : .0022, p.x, p.x + p.w, 1, k / 6, (k + 1) / 6); if (WIN && !k) for (const f of W.friends) if (inYard(f.x) && !f.ins && f.mode !== 'held' && Math.abs(f.s.vcx) < 60 && chance(.3)) SE.skin(f, rnd(.2, .8), rnd(.02, .14), .10, .16); }
  // 다 치운 채로 한참 두면 구름이 알아서 눈을 데려와요
  if ((p.lowT = (p.lowT || 9) - dt) < 0) { p.lowT = 6; const m = p.vis ? C.much(W.cam.x, W.cam.x + W.vw, 690, 790) : C.much(); if (WIN && m < .64 && W.idle > 8 && !Sky.snowTo) { Sky.snowfall(true, 20); if (p.vis && !(W.t < p.snowS)) { p.snowS = W.t + 300; V.say(['눈이 온다!', '하얀 눈이다!'], { pri: 0, again: 300 }); } } }
  for (const q of W.ptr.values()) squeeze(q, dt); for (const f of W.friends) friendTick(f, dt); C.settle(dt); for (let i = p.zs.length - 1; i >= 0; i--) if ((p.zs[i].t += dt) > 1.8) p.zs.splice(i, 1);
  for (const h of p.hid) if (!h.got && !h.th && (h.t -= dt) < 0) { h.t = .14; const w = h.w, c = C.mean(h.x, h.y - w * .36 + 8, w * .27); if (c < Math.min(.46, h.c0 * .66)) reveal(h); else if (chance(.035) && W.seen(h.x, 0)) FX.sparkle(h.x + rnd(-26, 26), h.y - 34 + rnd(-10, 10), 1, 4); }
  for (let i = p.flies.length - 1; i >= 0; i--) { const q = p.flies[i]; q.t += dt / .46; if (q.t >= 1) { p.flies.splice(i, 1); Glass.splat(q.x1 - W.cam.x, q.y1, { r: 74 + q.r * .9, c: SE.puff, k: 'snow', drip: 3, snd: SE.hit }); W.shake(6); for (const f of W.friends) if (W.seen(f.x, 0) && !f.busy && chance(.6)) W.after(.3, () => f.laugh(), f); } }
}
// 숨은 것들: 눈 덮개보다 먼저
export function snowUnder(p, R) { for (const h of p.hid) { if (h.got) continue; if (h.th) h.th.under(R); else if (h.tx.ready) { R.spr(HOLE, h.x, h.y - 30, h.w * 2, h.w * 1.15); if (!peek(h)) R.spr(h.tx, h.x, h.y - h.w * .15, h.w, h.w * h.tx.h / h.tx.w, { ay: 1, rot: h.rot }); } } }
// 물건 발치의 그림자를 모으고, 그 앞쪽 눈을 다시 그릴 자리를 정해요
function shade(x, y, w, h, a, z) { if (nS >= 48 || a < .015) return; const i = nS++ * 6; SS[i] = x; SS[i + 1] = y; SS[i + 2] = w / 2; SS[i + 3] = h / 2; SS[i + 4] = a; SS[i + 5] = z; }
function front(L, x, w, lane, sink, z) { if (lane < TOP + 24) return; const f = FR[nF] || (FR[nF] = new Front()); nF++; f.x0 = x - w * .5 - 36; f.x1 = x + w * .5 + 36; f.mud = mudAt(x, lane, .92); f.line = f.mud ? lane - Math.min(10, sink * .5) : lane + Math.max(0, C.up(x, Math.min(797, lane + 6)) - sink); f.z = z + .4; f.n = 0; L.push(f); }
export function snowLayers(p, L) {
  nF = nS = 0; let nh = 0; const x0 = Math.max(p.x - 60, W.cam.x - 340), x1 = Math.min(p.x + p.w + 60, W.cam.x + W.vw + 340); for (const t of W.things) {
    const x = t.x; if (x < x0 || x > x1 || t.hide || t.dead) continue;
    if (t.isFriend) {
      if (t.ins || t.glass || t.inW || t.slot && t.slot.noSh) continue; const s = t.s, held = t.mode === 'held', gy = !held && t.sup ? (t.sup.fy ? t.sup.fy(s.cx) : t.sup.y) : t.below().y, up = Math.max(0, gy - s.cy - s.foot); shade(s.cx, gy - 3, t.w * (.92 + up / 1100), t.h * .17, .33 * Math.max(.12, 1 - up / 560), t.z);
      if (!held && !t.slot && !t.sup && up < 90) front(L, s.cx, t.w * .9, t.lane, clamp(12 + t.c.wt * 4, 13, 24), t.z); if (t.burK > .02) { const h = HP[nh] || (HP[nh] = new Heap()); nh++; h.f = t; h.z = t.z + .6; L.push(h); } continue;
    }
    if (t instanceof Ball) { if (t.dn || t.ins || t.slot || t.inW) continue; const r = t.e, up = Math.max(0, (t.low || t.on ? t.y : W.under(t.x, t.y, t.lane, t).y) - t.y); shade(t.x, t.y + up - 3, r * 1.9, r * .44, .28 * Math.max(.15, 1 - up / 500), t.z); if (up < 40 && !t.rest && !t.mag && (!t.held || t.low)) front(L, t.x, r * 2, t.low ? t.y : t.lane, r * .24, t.z); continue; }
    if (t.kind === 'part' && t.host) continue; if (t.drag && t.on !== undefined && t.kind) { if (t.held || t.slot || t.ins || t.inW || t.sh === false) continue; const gd = t.on || t.fixed && t.y > t.lane - 50, gy = gd ? t.y : W.under(t.x, t.y, t.lane, t).y, up = Math.max(0, gy - t.y); shade(t.x, gy - 2, t.w * .85, Math.max(14, t.w * .17), .24 * Math.max(.15, 1 - up / 500), t.z); if (up < 40 && !t.rest && gd) front(L, t.x, t.w * .8, t.lane, t.sink || 7, t.z); continue; }
    if (t.sh && t.y > TOP + 24) { const w = t.w * (t.sh === true ? .95 : t.sh); shade(t.x, t.y - 2, w, Math.max(14, w * .2), .26, t.z); if (t.sink !== 0) front(L, t.x, t.w, t.y, t.sink || 9, t.z); }
  }
  let np = 0; for (const h of p.hid) if (np < 2 && peek(h)) { const q = PP[np++]; q.h = h; q.z = h.y - h.w * PK[h.n]; L.push(q); front(L, h.x, h.w, q.z, 5, q.z); }
  for (const c of p.clumps) if (c.on) { shade(c.x, c.y - 2, c.r * 1.9, c.r * .42, .24, c.z); L.push(c); front(L, c.x, c.r * 2, c.y, c.r * .3, c.z); }
  for (let i = 0; i < nF; i++) { const f = FR[i]; for (let k = 0; k < nS && f.n < 4; k++) { const q = k * 6; if (SS[q + 5] > f.z || SS[q] + SS[q + 2] < f.x0 || SS[q] - SS[q + 2] > f.x1 || SS[q + 1] + SS[q + 3] < f.line - 44 || SS[q + 1] - SS[q + 3] > f.line + 46) continue; const o = f.n++ * 5; for (let j = 0; j < 5; j++) f.sh[o + j] = SS[q + j]; } }
}
// 화면으로 날아오는 눈덩이
export function snowFront(p, R) { const t = snT('sn_ball'); if (t.ready) for (const q of p.flies) { const k = q.t, r = q.r * lerp(1, 4.2, k * k); R.spr(t, lerp(q.x, q.x1, k), lerp(q.y, q.y1, k) - Math.sin(k * Math.PI) * 90, r * 2, r * 2, { rot: k * 9 }); } }

// ================= 사건 =================
export function snowLand(p, th, v) {
  if (!inYard(th.x) || th.ins || th.slot) return; if (!th.isFriend) { if (th.kind && th.kind !== 'snow' && th.kind !== 'critter' && !th.rest && !th.yb) { C.press(th.x, th.lane + 4, clamp(th.w * .36, 14, 60), 10, clamp(v / 700, .3, .9)); if (v > 350) crumbs(th.x, th.lane, 4, 200); } return; }
  if (th.sup) return; const f = th, x = f.s.cx, y = f.lane + 5, w = f.w, wt = f.c.wt * f.size, k = clamp(v / 900, .15, 1), u = C.up(x, y);
  if (v > 780) { C.press(x, y - 4, w * .47, clamp(w * .15, 18, 42), 1); powder(x, y - 6, clamp(.8 + wt * .25, .8, 1.6)); crumbs(x, y - 8, 12, 420); S.play(SE.hit, { x, v: .9 * f.loud, p: 1.15 / Math.sqrt(wt + .3) }); for (let i = 0; i < 5; i++) SE.skin(f, rnd(.1, .9), rnd(.55, .95), .10, .7); if (v > 1150) W.emit('poom', f); if (f.mud > .2) { C.stain(x, y - 4, w * .42, 16, .8); f.skin.thin(.2); } } else if (u > 7) for (let d = -1; d < 2; d += 2) C.press(x + d * w * .17, y, w * (.11 + .03 * k), 9 + 5 * k, clamp(.45 + k * .5 + wt * .05, .45, 1)); f.stX = x;
  if (f.mudF > .04 || f.mud > .3) { const a = Math.max(f.mudF || 0, f.mud * .6); for (const d of [-1, 1]) C.stain(x + d * w * .17, y, w * .13, 11, clamp(a * 1.3, .25, .95)); if (f.mudF > 0) f.mudF = Math.max(0, f.mudF - .085); }
  if (u > 4 && v <= 780) { S.play(SE.step, { x, v: clamp(.14 + k * .4, .14, .6) * (.1 + .9 * f.loud), p: clamp(1.25 / Math.sqrt(wt + .35), .7, 1.45) }); if (v > 260) crumbs(x, y - 4, 3, 170); }
}
// 방귀·재채기·바람: 눈가루가 화르르
export function snowBlow(p, x, y, d, k) { if (!inYard(x)) return; const Y = clamp(y + 130, TOP + 44, 780); for (let i = 0; i < 6; i++) W.after(i * .04, () => { C.rub(x + d * (50 + i * 44), Y, 34, .5 * Math.min(1.4, k), d, 0); if (i % 2) powder(x + d * (60 + i * 50), Y - 6, .5 + k * .3); }); for (const t of W.things) if (t instanceof Ball && !t.dn && !t.held && Math.sign(t.x - x) === d && Math.abs(t.x - x) < 420) { t.vx += d * 260 * k; t.sleep = 0; } S.play('whoosh', { x, v: .3 }); }
export function snowToot(p, f, k) { if (!inYard(f.x) || f.slot || f.sup) return; C.rub(f.s.cx, f.lane, 70 + 70 * k, 1, 0, 0, .46); powder(f.s.cx, f.lane - 6, 1.2 + k * .6); crumbs(f.s.cx, f.lane - 8, 14, 460); S.play(SE.hit, { x: f.x, v: .7 }); }
export const snowBurst = burst;
// 친구가 스스로 하는 눈놀이
export function snowPlay(p, f) { if (f.mud > .3 && chance(.4)) return { x: clamp(f.x + rnd(-260, 120), p.x + 420, p.x + 1040), lane: rnd(730, 770), done: f => mudRoll(f) }; const r = Math.random(), m = W.things.find(t => t instanceof Ball && !t.dn && !t.held && inYard(t.x) && t.alive); if (r < .34 && m) return { x: m.x + (f.x > m.x ? 1 : -1) * (m.e + f.w * .5), lane: clamp(m.lane + 6, 700, 776), done: f => { f.lookAt = m.alive || m; f.hop(0, 1.2); f.love(true); if (!m.dead && m.alive) W.after(.5, () => { m.joy(); m.hopUp(280); }, m); W.after(2, () => { f.lookAt = null; }, f); } }; if (r < .62) return { x: clamp(f.x + rnd(-220, 220), p.x + 100, p.x + 1080), lane: rnd(720, 772), done: angel }; return null; }
export function snowHint(p, L) { const f = pick(L); if (!f || f.busy || f.air || !inYard(f.x)) return false; if (chance(.5)) throwBack(f); else { const m = W.things.find(t => t instanceof Ball && !t.dn && t.alive && W.seen(t.x, -60)); if (m) { m.joy(); m.hopUp(420); } else angel(f); } return true; }

// ================= 저장 =================
const n1 = (v, a, b, d = a) => { v = +v; return Number.isFinite(v) ? clamp(v, a, b) : d; }, r2 = v => Math.round(v * 100) / 100;
export function snowSave(p) {
  const st = [], at = new Map(); for (const t of W.things) if (t instanceof Ball && !t.dn && st.length < 9) { const a = []; for (let b = t; b; b = b.up) { at.set(b, [st.length, a.length]); a.push(b); } const F = t.alive; st.push({ x: Math.round(t.x - p.x), l: Math.round(t.lane), m: r2(t.melt), r: a.map(b => Math.round(b.R)), f: F ? [a.indexOf(F), r2(F.face.u), r2(F.face.v)] : undefined, f2: a.some(b => b.face && b !== F) ? a.map((b, i) => b.face && b !== F ? [i, r2(b.face.u), r2(b.face.v)] : 0).filter(v => v) : undefined }); }
  const q = p.parts.map(q => { const b = q.host, o = b ? [r2(q.hu), r2(q.hv), q.flip ? 1 : 0, r2(q.hr)] : null; return b && b.isFriend ? [q.n, b.id, 0, ...o] : b && at.has(b) ? [q.n, ...at.get(b), ...o] : q.pend ? [q.n, q.pend.id, 0, q.pend.u, q.pend.v] : [q.n, !b && q.hide ? -1 : -2, Math.round((q.held ? q.home.x : q.x) - p.x), Math.round(q.lane)]; });
  const tb = W.things.filter(t => t.yb && inYard(t.x)).slice(0, 3).map(t => [Math.round(t.x - p.x), Math.round(t.lane)]); return { s: C.save(), sm: C.saveStain(), st, q, tb: tb.length ? tb : undefined, d: p.today, got: p.hid.filter(h => h.got).map(h => h.n) };
}
export function snowLoad(p, d, night) {
  if (!d || typeof d !== 'object') return; const same = d.d === p.today; if (C.load(d.s)) { C.loadStain(d.sm); if (night || !same) for (let i = 0; i < 40; i++) C.fall(.02); }
  if (Array.isArray(d.st)) {
    for (const t of W.things.slice()) if (t instanceof Ball) W.remove(t); for (const q of p.parts) { q.host = null; q.fixed = q.hide = false; q.w = q.w0; q.h = q.h0; } const L = d.st.slice(0, 9).map(s => { const o = s && typeof s === 'object' ? s : {}, y = n1(o.l, 600, 790, 740), a = (Array.isArray(o.r) && o.r.length ? o.r : [50]).slice(0, 3).map(r => ball(n1(o.x, 40, W.len - p.x - 40, 400), y, n1(r, 20, RMAX, 40)));
      for (let i = 1; i < a.length; i++) { a[i].dn = a[i - 1]; a[i - 1].up = a[i]; a[i].fixed = true; } a[0].melt = night ? 0 : n1(o.m, 0, .8, 0); if (Array.isArray(o.f) && a[o.f[0] | 0]) a[o.f[0] | 0].face = { u: n1(o.f[1], -.6, .6, 0), v: n1(o.f[2], -.5, .55, 0), t: -9 }; if (Array.isArray(o.f2)) for (const g of o.f2) if (Array.isArray(g) && a[g[0] | 0]) a[g[0] | 0].face = { u: n1(g[1], -.6, .6, 0), v: n1(g[2], -.5, .55, 0), t: -9 }; a[0].lay(); return a; });
    if (Array.isArray(d.q)) d.q.slice(0, p.parts.length).forEach(k => { const q = Array.isArray(k) && p.parts.find(q => q.n === k[0] && !q.ld); if (!q) return; q.ld = true; if (typeof k[1] === 'string') { q.pend = { id: k[1], u: n1(k[3], 0, 1, .5), v: n1(k[4], -.4, 1, .3), t: 0 }; q.hide = q.fixed = true; return; } const b = k[1] >= 0 && L[k[1]] && L[k[1]][k[2] | 0];
      if (b) { q.stickOn(b, 0, 0, true); q.host = b; q.hu = n1(k[3], -1.6, 1.6, 0); q.hv = n1(k[4], -1.6, 1.6, 0); q.flip = !!k[5]; q.hr = n1(k[6], -2, 2, 0); if (q.n === 'eyes' && b.face) b.face.eyes = true; } else if (k[1] === -1 && (q.n === 'nose' || q.n === 'hat')) q.hide = q.fixed = true; else { q.x = p.x + n1(k[2], 40, p.w - 40, 500); q.y = q.lane = q.z = n1(k[3], 640, 786, 740); } }); for (const q of p.parts) if (!q.ld) { if (q.n === 'nose' || q.n === 'hat') q.hide = q.fixed = true; else { q.x = q.home.x; q.y = q.lane = q.z = q.home.lane; } }
  }
  if (Array.isArray(d.tb)) for (const b of d.tb.slice(0, 3)) if (Array.isArray(b)) toyBall(p.x + n1(b[0], 60, p.w - 60, 600), n1(b[1], 640, 786, 740)); hideAll(p, same && Array.isArray(d.got) ? d.got : [], same);
}

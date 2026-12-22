// 깨어나는 물건의 성격: 침실. 엔진과 쓰는 법은 wake.js 맨 위
//  짜임: 그림 휘기(bend) → 인형(Rig: 장난치는 동안의 자세) → 손재주 → 물건마다 얼굴 자리와 장난
//  물건이 스스로 그리는 코드는 그대로 두고 찍힌 점만 옮겨요. 그래서 방 쪽 그림이나 기능이 바뀌어도 함께 따라가고, 다시 잠들면 흔적 없이 돌아와요
import { W, Thing, Item, clamp, lerp, rnd, pick, chance, smooth } from './core/world.js';
import { FX, K, uvOf } from './core/fx.js';
import { S } from './core/sound.js';
import { col } from './core/gl.js';
import { toysOut } from './toys.js';
import { Bubble } from './items.js';
import { wakes, lip, grin, dizzy, blink, bump } from './wake.js';

const TAU = Math.PI * 2, B = () => W.P.bed, O = { x: 0, y: 0 }, M = { x: 0, y: 0, w: 1, h: 1 };
const env = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t)), hz = m => 440 * 2 ** ((m - 69) / 12);

// ================= 그림 휘기 =================
// 물건이 그리는 동안만 붓(R)을 살짝 바꿔서, 그림은 잘게 나눠 찍고 찍힌 점은 지금 자세의 자리로 옮겨요
let GL = null, A = null, n0 = 0;
const moved = R => { const f = R.f32, e = R.nv * 5; for (let i = n0 * 5; i < e; i += 5) { artF(f[i], f[i + 1]); f[i] = O.x; f[i + 1] = O.y; } n0 = R.nv; };
function flushB() { if (this.ni) moved(this); GL.flush.call(this); n0 = 0; }
function sprB(t, x, y, w, h, o) {
  if (!t.ready) return; if (t === W.shTex) { plain(this, t, x + A.C.x * .8, y, w * clamp(1 + A.C.y / 320, .4, 1), h, o); return; } if (A.o.cut && A.o.cut(this, t, x, y, w, h, o, A)) return; grid(this, t, x, y, w, h, o, A.o.n || 4, A.o.m || 4);
}
// 이미 옮긴 자리에 그대로 찍기(바닥 그림자, 불빛)
const plain = (R, t, x, y, w, h, o) => { R.use(t); R.room(4, 6); moved(R); GL.spr.call(R, t, x, y, w, h, o); n0 = R.nv; };
function grid(R, t, x, y, w, h, o, n, m, c) {
  const ax = o && o.ax !== undefined ? o.ax : .5, ay = o && o.ay !== undefined ? o.ay : .5, r = o && o.rot || 0, cs = Math.cos(r), sn = Math.sin(r), uv = o && o.uv, u0 = uv ? uv[0] : 0, v0 = uv ? uv[1] : 0, u1 = uv ? uv[2] : 1, v1 = uv ? uv[3] : 1; if (c === undefined) c = o && o.c !== undefined ? o.c : 0xffffffff;
  R.use(t); R.room((n + 1) * (m + 1), n * m * 6); const b = R.nv; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const X = (i / n - ax) * w, Y = (j / m - ay) * h; R.v(x + X * cs - Y * sn, y + X * sn + Y * cs, lerp(u0, u1, i / n), lerp(v0, v1, j / m), c); } web(R, b, n, m);
}
const web = (R, b, n, m) => { const I = R.idx, w = n + 1; let k = R.ni; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = b + j * w + i; I[k++] = a; I[k++] = a + 1; I[k++] = a + w; I[k++] = a + 1; I[k++] = a + w + 1; I[k++] = a + w; } R.ni = k; };
function bend(R, a, f, x) { GL = GL || Object.getPrototypeOf(R); A = a; n0 = R.nv; R.flush = flushB; R.spr = sprB; try { f.call(a.t, R, x); } finally { moved(R); R.flush = GL.flush; R.spr = GL.spr; } }
// 물건 속 자리(바닥 가운데가 0,0) → 지금 자세의 세상 자리(O). 기울면 기운 쪽 발을 딛고, p가 1이면 몸 가운데로 돌아요
function pose(X, Y) {
  const C = A.C, H = A.H; if (A.o.part) { O.x = X; O.y = Y; A.o.part(C, O, A); X = O.x; Y = O.y; } const v = clamp(-Y / H, 0, 1.3);
  X = X * (1 + C.sx + C.f * Math.sin(Math.PI * Math.min(1, v))) + C.b * H * v * v; Y *= 1 + C.sy; const r = C.r + A.tw, c = Math.cos(r), s = Math.sin(r), px = r > 0 ? A.hw * (1 - C.p) : -A.hw * (1 - C.p), py = -H * .5 * C.p; X -= px; Y -= py; O.x = A.x + C.x + px + X * c - Y * s; O.y = A.y + C.y + py + X * s + Y * c;
}
// 그려진 점: 깨우는 엔진의 통통·흔들까지 얹어서
function artF(x, y) { const h = A.h; let X = x - A.x, Y = y - A.y; if (h) { const k = h.k, c = Math.cos(h.rot), s = Math.sin(h.rot), a = X * (2 - k), b = Y * k; X = a * c - b * s; Y = a * s + b * c; } pose(X, Y); }

// ================= 인형 =================
// 자세: x y 옮기기, r 기울기, p 도는 가운데, sx sy 늘이기, f 배불뚝이, b 휘기, a c d e 물건마다 다른 곳(뚜껑·서랍·목…)
const KEYS = ['x', 'y', 'r', 'p', 'sx', 'sy', 'f', 'b', 'a', 'c', 'd', 'e'], rigs = [], own = (t, m) => Object.prototype.hasOwnProperty.call(t, m); let stage = null;
class Rig {
  constructor(t, o) {
    Object.assign(this, { t, o, h: null, q: null, run: null, z: 1, C: {}, T: {}, old: {}, x: 0, y: 0, H: o.h, hw: o.w * .36, still: true, stay: false, face: false, spin: 0, tw: 0 }); for (const k of KEYS) this.C[k] = this.T[k] = 0; t.rig = this; rigs.push(this); if (!stage || stage.dead) stage = W.add(new Stage(), W.places[0]);
    for (const m of o.draws || ['draw']) { const f = t[m]; this.keep(m, (R, x) => { this.at0(); if (this.still && !o.cut && !(this.h && Math.abs(this.h.k - 1) + Math.abs(this.h.rot) > .002)) f.call(t, R, x); else bend(R, this, f, x); }); }
    this.cl = (u, v, q) => { A = this; this.at0(); this.face = true; if (o.own) o.own(q, t, this, u, v); pose(q.x - this.x, q.y - this.y); this.face = false; q.x = O.x; q.y = O.y; }; if (o.on) o.on(this, t);
  }
  // 물건의 함수 하나를 깨어 있는 동안만 바꿔 두기
  keep(m, f) { const t = this.t; if (!(m in this.old)) this.old[m] = own(t, m) ? t[m] : null; t[m] = f; }
  at0() { const t = this.t; this.x = this.o.x ? this.o.x(t) : t.x; this.y = this.o.y ? this.o.y(t) : t.y; }
  off() { const t = this.t; for (const m in this.old) if (this.old[m]) t[m] = this.old[m]; else delete t[m]; if (this.o.off) this.o.off(this, t); t.rig = null; rigs.splice(rigs.indexOf(this), 1); }
  play(d, f, o = {}) { this.halt(); const z = calm(); this.z = z ? .5 : 1; this.at0(); return this.run = { t: 0, o: -1, n: 0, len: d, f, s: z ? 1.4 : 1, end: o.end, rate: o.rate || 24, at(s) { return this.o < s && this.t >= s; } }; }
  halt() { const r = this.run; this.run = null; if (r && r.end) r.end(r, this); }
  tick(dt) {
    const { T, C, t } = this, r = this.run, q = t.wk, up = q && q.on; if (!up) { this.h = null; if (r && !r.lone) this.halt(); } else if (r && t.ptr && t.ptr.mode === 'drag') this.halt();   // 손으로 끌면 장난을 멈추고 손을 따라가요
    for (const k of KEYS) T[k] = 0; this.at0(); if (r && this.run === r) { r.o = r.n++ ? r.t : -1; r.t += dt / r.s; try { r.f(r, T, this, dt); } catch (e) { console.warn('장난 오류', e && e.message); if (this.run === r) this.halt(); } if (r.t >= r.len && this.run === r) this.halt(); }
    let m = 0; const e = 1 - Math.exp(-(r ? r.rate : 20) * dt); for (const k of KEYS) { C[k] += (T[k] * this.z - C[k]) * e; m = Math.max(m, Math.abs(C[k])); } this.still = !this.run && m < .002; if (this.still) for (const k of KEYS) C[k] = 0; if (this.o.tick) this.o.tick(this, t, dt); if (this.still && !up && !this.stay) this.off();
  }
}
class Stage extends Thing { constructor() { super({ ghost: true, w: 1, h: 1, x: 0, y: 0 }); this.c = 0; } update(dt) { if ((this.c -= dt) < 0) { this.c = .5; const z = calm(); NO.length = 0; NOP.length = 1; if (z) { NO.push(...ALL); NOP.push(...ALL); } } dt = Math.min(dt, .04); for (let i = rigs.length - 1; i >= 0; i--) if (rigs[i].t.dead) rigs.splice(i, 1); else rigs[i].tick(dt); } }

// 물건마다 섞여 나오는 엔진의 공통 장난(까르르·재채기·뽀뽀…)은 소리가 커서, 밤이나 자는 친구 옆에서는 쉬게 하고 밤 장난(hushed)이 대신해요
const ALL = ['laugh', 'sneeze', 'kiss', 'tongue', 'hop', 'dizzy', 'peek', 'yawn', 'toot'], NO = [], NOP = ['sneeze'];

// ================= 손재주 =================
const awk = f => f.mode !== 'sleep' && f.mode !== 'held', inn = f => { const p = B(), x = f.s.cx - p.x; return x > 0 && x < p.w && !f.hide && !f.glass; };
// 재우는 방: 밤이거나 누가 자고 있으면 장난도 속삭이듯(소리 .15, 움직임 절반, 느리게)
const calm = () => W.night > .55 || W.friends.some(f => f.mode === 'sleep' && inn(f));
const snd = (a, n, v = .5, p = 1, d = 0) => S.play(n, { x: a.x, v: a.z < 1 ? Math.min(.15, v * .35) : Math.min(.58, v), p, d, gap: .03 }), hum1 = (a, n, v = .5, p = 1) => S.keep('wk' + n, n, a.z < 1 ? Math.min(.12, v * .4) : v, p, a.x);
// 방 물건이나 친구가 원래 내는 소리도 밤에는 작게
const hush = (f, k = .2) => { const s = S.soft; if (calm()) S.soft = s * k; try { f(); } finally { S.soft = s; } };
// 장난 하나: d초 동안 f(r, T, a, dt)가 매 장면 자세(T)를 정해요. r.at(초)는 그때 한 번만 참. 시작하자마자 또 톡하면 하던 장난을 마저 하고, 그 장난은 다음 차례로
// 지금 못 하는 장난(loud는 밤, ok는 조건)은 건너뛰고, 주머니에 못 하는 것만 남았으면 할 수 있는 것 가운데 하나를 대신 해서 톡이 헛되지 않게 해요
const act = (d, f, o = {}) => {
  const F = (t, q, p) => {
    const a = t.rig || (o.rig ? new Rig(t, o.rig) : null); if (!a) return false; if (a.run && a.run.t < .5) { q.bag.push(q.was); bump(q, 5); grin(q, .5); snd(a, 'giggle', .28, 1.2); return; }
    // can은 짝꿍(pal)과 삼킬 것(eat)을 새로 골라 적어요. 하고 있던 장난은 제 짝꿍으로 끝내야 하니 되돌려 놓고 나서 멈춰요
    const P = a.pal, E = a.eat, back = () => { a.pal = P; a.eat = E; }; if (!F.can(t, q, p, a)) { const L = q.bag.length ? [] : q.b.acts.filter(g => g !== a.did && g.can && g.can(t, q, p, a)); back(); return L.length ? (q.was = pick(L))(t, q, p) : false; }
    const P1 = a.pal, E1 = a.eat; back(); a.halt(); a.pal = P1; a.eat = E1; a.q = q; a.did = F; const r = a.play(d, f, o); r.px = p.x; r.py = p.y;
  };
  F.can = (t, q, p, a) => !(o.loud && calm()) && (!o.ok || !!o.ok(t, q, p, a)); return F;
};
// 방 안에서 깨어 있는 친구들을 가까운 차례로
const crew = (x, r = 2000) => W.friends.filter(f => inn(f) && awk(f) && !f.under && !f.ptr && Math.abs(f.s.cx - x) < r).sort((a, b) => Math.abs(a.s.cx - x) - Math.abs(b.s.cx - x));
const jog = (f, k = 1) => { if (f.slot) f.s.push(0, -260 * k); else if (f.mode === 'free' && !f.air) f.hop(0, k); }, ha = (f, d = 0, big) => W.after(d, () => { if (awk(f)) hush(() => f.laugh(big), .5); }, f), eye = (f, x, y, s = 1.2) => { const o = { x, y }; f.lookAt = o; W.after(s, () => { if (f.lookAt === o) f.lookAt = null; }, f); };

// ================= 물건마다 =================
// 방에 있는 물건은 이름(clock, orgel …)으로 찾아요. 협탁만 이름표가 없어서 그림으로
const nst = () => { const p = B(); return p.nst0 && !p.nst0.dead ? p.nst0 : p.nst0 = W.things.find(t => t.place === p && t.tx && /nstand/.test(t.tx.url || '')); }, get = k => { const p = B(); return p && (k === 'nst' ? nst() : p[k]); };
const RIG = {}, rigOf = k => { const t = get(k); return t.rig || new Rig(t, RIG[k]); };
// 얼굴 자리와 장난 적기. o는 자세(Rig)에 쓰는 것과 wakes에 넘기는 것을 함께(gap 두 눈 벌리기, cap 통통거리는 폭: 아무리 빨리 톡해도 이만큼만)
const live = (k, o) => { RIG[k] = o; wakes(t => { const p = B(); return !!p && t.place === p && t === get(k); }, { box: o.box || (t => { const g = o.gap && t.wk && t.wk.pk; if (g && !g.two) halfEye(g, o.gap); M.x = o.x ? o.x(t) : t.x; M.y = o.y ? o.y(t) : t.y; M.w = o.w; M.h = o.h; return M; }), ...o.face, no: NO, acts: [...(o.acts || []), ...hushed()], feel: (t, h, dt) => { const a = t.rig || new Rig(t, o); a.h = h; a.q = t.wk; h.cling = a.cl; const m = o.cap || .2; h.kv = clamp(h.kv, -m * 20, m * 20); h.k = clamp(h.k, 1 - m, 1 + m); if (o.gap !== undefined && t.wk.e) apart(t.wk.e, h, o.gap); if (o.feel) o.feel(a, t, h, dt); } }); };
// 밤이거나 누가 자고 있을 때만 하는 두 가지
const LULLA = [76, 76, 79, 76, 76, 79], hushed = rig => [
  // 옮아가는 하품: 쭈욱 기지개를 켜며 하아암. 깨어 있는 친구들도 차례로 하아암
  act(3, (r, T, a) => { const t = r.t, k = env(t, .1, .8, 1.3, 1.9); if (a.o.sleepy) a.o.sleepy(T, k, 0); else { T.sy = .30 * k; T.sx = -.10 * k; T.r = .12 * Math.sin(t * 2.2) * k * Math.min(1, 60 / a.hw); } if (t > .35 && t < 1.8) blink(a.q, .12); if (r.at(.1)) { lip(a.q, 'mo_o', 2, .95); snd(a, 'yawn', .4, 1.2); } if (r.at(1.5)) FX.add({ k: K.zzz, x: a.x + 34, y: a.y - Math.min(a.H, 190), vx: 18, vy: -46, s0: 12, s1: 42, life: 2, c: [.80, .84, 1], wob: 12, fout: .4 }); if (r.at(1)) crew(a.x, 1400).slice(0, 3).forEach((f, i) => W.after(.4 * i, () => { if (awk(f)) { f.gape(1.1, 1.5); f.shut = 1; f.s.squash(-170); } }, f)); }, { rig, rate: 12, ok: calm }),
  // 자장자장: 요람처럼 천천히 기우뚱기우뚱하며 자장가 한 소절
  act(3.4, (r, T, a) => { const t = r.t, n = t / .5 | 0, k = env(t, 0, .3, 2.8, 3.3), s = Math.sin(t * Math.PI); if (a.o.sleepy) a.o.sleepy(T, 0, s * k); else { T.r = .26 * s * k * Math.min(1, 60 / a.hw); T.x = 16 * s * k; T.sx = .06 * Math.abs(s) * k; T.sy = -.08 * Math.abs(s) * k; } if (n !== r.k && n < 6) { r.k = n; note(LULLA[n], .12, n % 3 === 2 ? 1.4 : .7); if (n % 3 === 0) FX.notes(a.x + rnd(-30, 30), a.y - Math.min(a.H, 200), 1); for (const f of crew(a.x, 1400)) f.s.wobble(n % 2 ? 130 : -130); } if (r.at(2.7)) grin(a.q, 1); }, { rig, rate: 14, ok: calm }),
];
// 제 몸의 통통·기울기(바닥 가운데가 축)를 얼굴에도
const turn = (q, a, sx, sy, r) => { const X = (q.x - a.x) * sx, Y = (q.y - a.y) * sy, c = Math.cos(r), s = Math.sin(r); q.x = a.x + X * c - Y * s; q.y = a.y + X * s + Y * c; };
// 두 눈을 코(하트·별) 양옆으로 벌려 붙이기 / 한쪽 눈만 찡긋(wl 왼쪽, wr 오른쪽: 남은 초). 떼어 가면 보통 눈으로 돌아가요
const apart = (e, h, d) => { if (e.ap) return; e.ap = true; const P = Object.getPrototypeOf(e); e.patch = function (R, tx, u0, v0, u1, v1, x0, y0, x1, y1, n, m, c) { if (!this.to || this.to.t !== h) { P.patch.call(this, R, tx, u0, v0, u1, v1, x0, y0, x1, y1, n, m, c); return; } const l = x0 + x1 < 0, s = l ? -d : d; if ((l ? this.wl : this.wr) > W.t && tx !== this.tx2) { if (n === 3) P.arc.call(this, R, l ? 0 : 1, (l ? -.2575 : .263) * this.w, this.h * .12, this.w * .224, false, .9); return; } P.patch.call(this, R, tx, u0, v0, u1, v1, x0 + s, y0, x1 + s, y1, n, m, c); }; };
// 두 번째 톡의 졸린 눈도 반으로 갈라 코 양옆에
const HALF = [{ uv: [0, 0, .5, 1] }, { uv: [.5, 0, 1, 1] }], halfEye = (g, d) => { g.two = true; g.draw = function (R) { const t = this.tx, q = this.sq || 0; if (!t.ready) return; const k = Math.min(clamp(this.T / .13, 0, 1), clamp((this.life - this.T) / .16, 0, 1)), w = this.pw * (1 + q), h = this.pw * t.h / t.w * (1 - q) * k; if (k > 0) for (let i = 0; i < 2; i++) R.spr(t, this.x + (i ? 1 : -1) * (w * .25 + d), this.y, w * .5, h, HALF[i]); }; };
// 깨어날 때 한 번. 입 모양을 바꾸는 동안 원래 입이 뒤에 비치지 않게 감추고, 열린 상자는 벌어진 속이 입이라 늘 감춰요
// 끌기가 제 일인 물건(시계 바늘, 태엽, 이불, 커튼, 베개)은 얼굴을 잡고 끌어도 물건이 움직여요. 0.45초 꾹 누른 뒤에 끌면 원래대로 눈이 떼어지고요
const veil = (e, f) => { let v = !!e.hide; Object.defineProperty(e, 'hide', { configurable: true, get: () => v || f(e), set: x => { v = x; } }); }, PULL = ['clock', 'orgel', 'quilt', 'dl', 'dr', 'pil'];
W.on('woke', t => {
  const p = B(), q = t.wk, k = p && (p.pils.includes(t) ? 'pil' : Object.keys(RIG).find(k => get(k) === t)); if (!k) return;
  if (q.m) veil(q.m, e => !!e.to && e.to.t === q.h && (!!q.lip && !q.lip.dead || k === 'box' && !!t.rig && t.rig.op > .5));
  if (PULL.includes(k)) for (const e of [q.e, q.m]) if (e) { const D = e.dragStart; e.dragStart = function (g) { if (this.to && this.to.t === q.h && g.t < .45) { g.mode = 'press'; W.give(g, t); } else D.call(this, g); }; }
});
// 잠깐 날아다니는 그림 한 장(오르골 별, 해님, 무당벌레…). go(f, dt)가 자리를 정하고 거짓이면 사라져요
class Fly extends Thing {
  constructor(o) { super({ ghost: true, z: 2950, ...o }); if (o.art) this.tx = W.tex(o.art); this.op = { uv: o.uv, rot: 0 }; this.T = 0; }
  update(dt) { this.T += dt; if (this.T > 9 || this.go(this, dt) === false) W.remove(this); }
  draw(R) { const k = this.k, t = this.tx, r = t.ready; if (!t.id && !r || k < .03) return; t.ready = true; this.op.rot = this.rot; R.spr(t, this.x, this.y, this.w * k * (this.flip ? -1 : 1), this.h * k, this.op); t.ready = r; }
}
const fly = o => W.add(new Fly(o), B());
// 밤에는 먹을 것 대신 작은 별빛 하나가 살랑살랑 떠올라 친구 머리 위에서 반짝이다 사라져요
const glow = (x, y) => { const f = crew(x, 900)[0], X = f ? f.s.cx + 10 : x + rnd(-80, 80), Y = f ? f.headY - 62 : y - 170; fly({ tx: B().orgel.tx, uv: STAR, w: 58, h: 50, x, y, k: .2, go: s => { const u = smooth(0, 2, s.T); s.k = Math.min(1, .2 + s.T * 2.4) * (1 - smooth(4.2, 4.8, s.T)) * (1 + .08 * Math.sin(s.T * 6)); s.x = lerp(x, X, u) + 24 * Math.sin(s.T * 2.4) * (1 - u); s.y = lerp(y, Y, u) - 50 * Math.sin(Math.PI * u) + 5 * Math.sin(s.T * 3); s.rot = .3 * Math.sin(s.T * 1.7); W.light(s.x, s.y, 190, [.5, .42, .2], .9 * s.k); return s.T < 4.8; } }); note(84, .1, 1.2); note(91, .07, 1.4, .3); if (f) eye(f, X, Y, 3); }, STAR = [117 / 406, 0, 214 / 406, 84 / 355];
// 진짜 먹을 것 하나 퐁: 가까운 깬 친구 앞이나 바닥으로. 방에 벌써 셋이면 그 장난은 건너뛰어요
const few = () => calm() || B().treats.filter(t => !t.dead && !t.uv).length < 3;
const gift = (name, x, y, T = .62, h = 90) => { if (calm()) { glow(x, y); return null; } const p = B(), t = p.def.treat(p, name, x, y - 24); if (!t) return null; const f = crew(x, 900)[0], X = x + (f ? clamp(f.s.cx + (x > f.s.cx ? 1 : -1) * f.w * .45 - x, -430, 430) : rnd(-90, 90)), on = X > p.top.x0 && X < p.top.x1; t.flyTo(X, on ? p.top.y - 3 : t.lane - 3, T, h); if (f) { f.lookAt = t; W.after(1.4, () => { if (f.lookAt === t) f.lookAt = null; }, f); } return t; };
const note = (m, v = .12, len = .5, d = 0) => S.tone(hz(m), { v: calm() ? v * .4 : v, len, d, rev: .3, parts: BELL }), BELL = [[1, 1, 'sine'], [4.02, .20, 'sine'], [9.2, .05, 'sine']], puff = (x, y, vx, vy, s = 40, c = [1, 1, 1], a = .7) => FX.add({ k: K.puff, x, y, vx, vy, dr: 2.6, s0: s * .35, s1: s, life: rnd(.4, .7), c, a, fout: .7 });

// ---- 자명종 시계 ---- 바늘은 콧수염, 두 종은 귀. 깨어 있는 동안 따르릉은 짧게(친구를 깨우는 일은 그대로), 문지르면 다시 진짜 바늘
const ST = new Float32Array(14), INK = col(.25, .20, .27);
// 콧수염 반쪽(s -1 왼쪽, 1 오른쪽): 코에서 축 처졌다가 끝이 말려 올라가요
const stache = (R, x, y, s, r, up) => { const c = Math.cos(r), n = Math.sin(r); for (let i = 0; i < 7; i++) { const u = i / 6, X = s * (1 + 27 * u), Y = 6 * Math.sin(Math.PI * Math.min(1, u * 1.2)) - (8 + up * 12) * u * u; ST[i * 2] = x + X * c - Y * n; ST[i * 2 + 1] = y + X * n + Y * c; } R.line(ST, 7, 10, INK, 3.5); };
live('clock', {
  w: 106, h: 140, n: 12, m: 16, face: { at: [.5, .507], w: 58, my: .64, mw: .5, low: 1.35 }, own(q, t, a) { turn(q, a, 2 - t.k, t.k, t.rot); q.y -= t.up || 0; },
  // 종만 파닥: a 왼쪽 각도, d 오른쪽 각도, c 크기
  part(C, O) { const s = O.x < 0 ? -1 : 1, X = O.x * s, Y = O.y; if (X < 9 || !(C.a || C.c || C.d)) return; const w = smooth(-1, 5, -86 - .58 * (46 - X) - Y) * (1 - smooth(120, 126, -Y)); if (!w) return; const g = 1 + C.c * w, r = (s < 0 ? C.a : C.d) * w, c = Math.cos(r), n = Math.sin(r), x = (X - 17) * g, y = (Y + 97) * g; O.x = s * (17 + x * c - y * n); O.y = -97 + x * n + y * c; },
  on(a, t) {
    const hand = t.hand; a.curl = 0; a.keep('hand', (R, x, y, r, l, w, c) => { if (t.ptr && t.ptr.mode === 'drag') hand.call(t, R, x, y, r, l, w, c); else stache(R, x, y + 5, l < 20 ? -1 : 1, a.spin + t.rot + Math.sin(W.t * 2.3) * .05, a.curl); });
    a.keep('tap', () => { t.ring = .4; t.boing(5); const h = S.play('alarm', { x: t.x, v: calm() ? .15 : .55 }); W.after(.45, () => { if (h && h.stop) h.stop(.2); }); t.p.def.alarm(t.p); });
  },
  acts: [
    // 콧수염 헬리콥터: 콧수염이 프로펠러처럼 돌아 붕 떴다가 어질어질 내려앉아요
    act(2.9, (r, T, a, dt) => {
      const t = r.t, k = env(t, .3, .75, 1.75, 2.15), q = (t - .3) * 2.7; a.spin += dt * 38 * env(t, 0, .4, 1.9, 2.5); T.p = 1; T.sy = -.2 * env(t, 0, .14, .2, .34) + .1 * k - .2 * env(t, 2.1, 2.18, 2.2, 2.4); T.y = -(74 + 14 * Math.sin(t * 9)) * k; T.x = -78 * Math.sin(q) * k; T.r = -.30 * Math.cos(q) * k;
      if (k > .05) { hum1(a, 'windupL', .4 * k, 1.1 + .7 * k); if (chance(dt * 16)) puff(a.x + a.C.x + rnd(-24, 24), a.y + a.C.y - 4, rnd(-150, 150), rnd(60, 160), 44, [1, 1, 1], .5); }
      if (r.at(.35)) { snd(a, 'whoosh', .4, 1.2); lip(a.q, 'mo_o', 1.4, .55); for (const f of crew(a.x, 900)) eye(f, a.x, 190, 1.7); } if (r.at(2.12)) { snd(a, 'wood', .5, 1.2); FX.dust(a.x, a.y, .6); dizzy(a.q, 1.1); for (const f of crew(a.x, 900).slice(0, 2)) ha(f, rnd(.1, .4)); }
    }, { end: (r, a) => { a.spin = 0; } }),
    // 종 귀 팔랑팔랑: 귀가 커져서 번갈아 펄럭, 딩 동 딩 동 한 가락
    act(2.3, (r, T, a) => {
      const t = r.t, k = env(t, 0, .12, 1.95, 2.25), n = t / .24 | 0, b = Math.sin(t / .24 * Math.PI); T.c = .55 * k; T.a = (n % 2 ? -.95 : .35) * Math.abs(b) * k; T.d = (n % 2 ? .35 : -.95) * Math.abs(b) * k; T.r = (n % 2 ? -.11 : .11) * Math.abs(b) * k; T.sy = .10 * Math.abs(b) * k;
      if (n !== r.k && n < 8) { r.k = n; note([72, 76, 79, 76, 72, 79, 76, 84][n], .13, .6); snd(a, 'ding', .22, [1, 1.26, 1.5, 1.26, 1, 1.5, 1.26, 2][n]); FX.add({ k: K.ring, x: a.x + (n % 2 ? -46 : 46), y: a.y - 112, s0: 16, s1: 92, life: .4, c: [1, .88, .4], a: .85 }); FX.notes(a.x + (n % 2 ? -60 : 60), a.y - 130, 1); const L = crew(a.x, 1100); if (L.length) jog(L[n % L.length], .6); }
    }, { rate: 34 }),
    // 째깍째깍 고개: 딱딱 박자에 맞춰 이쪽저쪽, 점점 빨라지다가 땡! 친구들도 따라 갸웃
    act(2.6, (r, T, a) => {
      const t = r.t, n = TICK.findIndex(v => v > t), i = n < 0 ? 99 : n, s = i % 2 ? 1 : -1; if (i > 0 && i < 10) { T.r = .42 * s; a.curl = .8; if (i !== r.k) { r.k = i; snd(a, 'tok', .5, s > 0 ? 1.45 : 1.05); const L = a.h && a.h.soul; if (L) { L.look.x = a.x + s * 500; L.look.y = a.y; } for (const f of crew(a.x, 1200)) f.s.wobble(s * 240); } }
      if (r.at(2.02)) { note(84, .16, 1); note(88, .1, 1); snd(a, 'ding', .5); FX.stars(a.x, a.y - 120, 8); grin(a.q, 1); for (const f of crew(a.x, 1200)) { jog(f); ha(f, rnd(.1, .3)); } } T.sy += .26 * env(t, 2, 2.08, 2.12, 2.4); a.curl = lerp(a.curl, i < 10 ? .8 : 0, .1);
    }, { rate: 40 }),
    // 하루가 휙: 콧수염을 한 바퀴 돌리면 창밖이 밤이 됐다가 다시 아침
    act(3.1, (r, T, a, dt) => {
      const t = r.t, u = smooth(.15, 2.6, t), H = B(); if (r.at(0)) { r.h = W.hour; snd(a, 'magic', .35, 1.1); lip(a.q, 'mo_o', 2.2, .6); } if (a.t.ptr && a.t.ptr.mode === 'drag') { r.h = null; a.halt(); return; } W.hour = (r.h + 24 * u) % 24; a.spin = u * TAU * 4; T.r = Math.sin(t * 24) * .05 * env(t, .1, .3, 2.3, 2.6); T.sy = .12 * env(t, .1, .4, 2.3, 2.6) - .16 * env(t, 2.6, 2.68, 2.7, 2.9); hum1(a, 'windupL', .32 * env(t, .1, .4, 2.3, 2.6), .9 + .8 * Math.sin(Math.PI * u));
      if (W.night > .5 && chance(dt * 22)) FX.add({ k: K.star, x: H.X(rnd(60, 1340)), y: rnd(20, 330), s0: 8, s1: rnd(22, 40), life: .7, c: [1, .95, .6], z: 2, vr: 2, fin: .3 }); if (!r.k && W.night > .8) { r.k = 1; for (const f of crew(a.x)) { f.shut = .7; f.gape(.6, 1.5); } snd(a, 'yawn', .2, 1.3); } if (r.at(2.6)) { snd(a, 'ding', .5); dizzy(a.q, 1); S.play('birds', { x: H.X(450), v: .25 }); for (const f of crew(a.x)) { jog(f); ha(f, .3); } }
    }, { loud: 1, ok: () => W.hourTo === undefined && B().shutK < .6, end: (r, a) => { if (r.h !== null && r.h !== undefined) W.hour = r.h; a.spin = 0; } }),
    // 이마 콩: 옆자리 오르골에게 기대서 쪽! 오르골은 부끄러워 갸웃하며 딩동
    act(2.2, (r, T, a) => {
      const t = r.t; T.r = -.16 * env(t, 0, .12, .16, .3) + .40 * env(t, .2, .42, 1.1, 1.6); T.x = 10 * env(t, .2, .42, 1.1, 1.6); T.sy = .06 * env(t, .2, .42, 1.1, 1.6); if (r.at(.22)) lip(a.q, 'mo_kiss', .9, .62); if (!r.at(.44)) return; const o = B().orgel, x = a.x + 66, y = a.y - 128; snd(a, 'kiss', .7, 1.2); snd(a, 'tok', .3, 1.5); FX.hearts(x, y, 6); grin(a.q, 1.2); note(79, .13, .8, .12); note(84, .13, 1, .3);
      if (o.wk && o.wk.on) grin(o.wk, 1.3); const m = rigOf('orgel'); if (!m.run) m.play(1.3, (r, T) => { const t = r.t; T.r = .20 * env(t, 0, .08, .3, .5) - .16 * env(t, .45, .6, .9, 1.2); T.a = 12 * env(t, .05, .12, .2, .35); }, { rate: 34 }).lone = 1; for (const f of crew(a.x, 1100).slice(0, 2)) { eye(f, x, y); ha(f, .4); }
    }, { rate: 30 }),
  ],
});
const TICK = [.05, .4, .75, 1.05, 1.3, 1.5, 1.67, 1.8, 1.91, 2.02];

// ---- 오르골 ---- 뚜껑에 눈, 금빛 음표는 코. a 뚜껑이 들리는 높이, c 왼쪽 경첩으로 젖히는 각도, phi 빙그르르 도는 각도
const lidUp = C => C.a > 2.5 || C.c < -.025;   // 실낱같이 벌어진 틈은 점선처럼 보여서 닫힌 것으로 그려요
const OS = 184 / 406, rim = u => 184 - 21 * ((u - 166) / 156) ** 2, EL = new Float32Array(40), DARK = col(.42, .10, .24), wrap = v => v - TAU * Math.round(v / TAU), piece = (R, a, n) => { moved(R); a.pc = n; };
// 도는 몸통: 윤곽은 그대로 두고 무늬(크림·음표)만 둥글게 흘러가요(뒷면은 거울). 다리 넷은 따로 빙빙. bot는 그림에서 잰 아래 윤곽
const BOT = [[0, 328], [65, 324], [85, 320], [110, 313], [125, 306], [135, 300], [145, 292], [155, 277], [163, 245]], bot = x => { const d = Math.min(163, Math.abs(x - 165)); let i = 1; while (d > BOT[i][0]) i++; const p = BOT[i - 1], q = BOT[i]; return lerp(p[1], q[1], (d - p[0]) / (q[0] - p[0])); }, LEG = { uv: [39 / 406, 312 / 355, 93 / 406, 354 / 355], c: 0 }, SHADE = [col(.93, .88, .88), 0xffffffff];
function spinBody(R, t, x, Y, phi) {
  for (let f = 0; f < 2; f++) for (let i = 0; i < 4; i++) { const q = (i % 2 ? 1.1 : -1.1) + (i > 1 ? Math.PI : 0) + phi, z = Math.cos(q); if (z > 0 === !f) continue; LEG.c = SHADE[f]; R.spr(t, x + (165 + 113 * Math.sin(q)) * OS, Y(331 + 5 * z), 54 * OS, 42 * OS, LEG); }
  const N = 24, H = Math.PI / 2; R.use(t); R.room((N + 1) * 5, N * 24); const b = R.nv; for (let j = 0; j < 5; j++) for (let i = 0; i <= N; i++) { const q = -H + i / N * Math.PI, X = 165 + 161 * Math.sin(q), U = 165 + 156 * Math.sin(q - phi); R.v(x + X * OS, Y(lerp(rim(X), bot(X), j / 4)), U / 406, lerp(rim(U), bot(U), j / 4) / 355, 0xffffffff); } web(R, b, N, 4);
}
live('orgel', {
  x: t => t.x - 17.2, w: 150, h: 126, face: { at: [.5, .19], w: 78, my: 1.07, mw: .48, low: 1.25 }, own(q, t, a) { turn(q, a, 1, t.k, 0); },
  part(C, O, a) { if (a.face && a.phi) O.x = 72 * Math.sin(clamp(Math.asin(clamp(O.x / 72, -1, 1)) + a.phi, -1.57, 1.57)); if (!lidUp(C) || !(a.pc === 1 || a.pc !== 2 && O.y < (a.face ? -52 : -80))) return; const c = Math.cos(C.c), s = Math.sin(C.c), X = O.x + 68, Y = O.y + 84; O.x = -68 + X * c - Y * s; O.y = -84 - C.a + X * s + Y * c; },
  cut(R, t, x, y, w, h, o, a) {
    const g = a.t; if (t !== g.tx) return false; if (a.star && o.ay === 1) return true;   // 별은 지금 날아다니는 중
    if (o.uv[0] > .5) { const c = Math.cos(a.phi || 0); piece(R, a, 2); grid(R, t, a.x + (x - a.x) * c, y, w * c, h, o, 2, 2); piece(R, a, 0); return true; } if (o.uv[0] !== 0) return false;
    // 몸통 뒤쪽 테두리와 까만 속 → 몸통(돌면 무늬가 둥글게 흘러가요) → 뚜껑
    const C = a.C, k = g.k * OS, Y = v => y + (v - 78) * k, open = lidUp(C); piece(R, a, 2); if (open) { for (let i = 0; i < 20; i++) { const b = i / 20 * TAU; EL[i * 2] = x + (166 + Math.cos(b) * 152) * OS; EL[i * 2 + 1] = Y(164 + Math.sin(b) * 20); } R.fan(R.white, EL, 20, 0, 0, 1, 1, DARK); }
    if (a.phi) spinBody(R, t, x, Y, a.phi); else { R.use(t); R.room(52, 216); const b = R.nv; for (let j = 0; j < 4; j++) for (let i = 0; i < 13; i++) { const X = 330 * i / 12, v = lerp(rim(X), 355, j / 3); R.v(x + X * OS, Y(v), X / 406, v / 355, 0xffffffff); } web(R, b, 12, 3); }
    piece(R, a, 1); R.use(t); R.room(65, 288); const b = R.nv; for (let j = 0; j < 5; j++) for (let i = 0; i < 13; i++) { const X = 330 * i / 12, v = lerp(78, rim(X) + 1, j / 4); R.v(x + X * OS, Y(v), X / 406, v / 355, 0xffffffff); } web(R, b, 12, 4); piece(R, a, 0); return true;
  },
  tick(a, t) { if (a.h) a.h.away = !!a.phi && Math.cos(a.phi) < .1; }, on(a) { a.phi = 0; a.pc = 0; a.star = null; }, off(a) { if (a.star) { W.remove(a.star); a.star = null; } },
  acts: [
    // 별사탕 퐁: 뚜껑이 덜그럭덜그럭, 활짝 열리며 별사탕이 튀어나와 친구에게
    act(2.1, (r, T, a) => {
      const t = r.t; T.a = 15 * Math.abs(Math.sin(t * 16)) * env(t, 0, .04, .5, .6); T.r = .05 * Math.sin(t * 32) * env(t, 0, .04, .5, .6); T.c = -1.05 * env(t, .6, .7, 1.4, 1.62); T.sy = -.16 * env(t, .42, .56, .58, .66) + .12 * env(t, .62, .7, .85, 1.1) - .12 * env(t, 1.56, 1.62, 1.64, 1.8); for (const s of [0, .2, .4]) if (r.at(s)) snd(a, 'lid', .4, 1.15 + s * .5);
      if (r.at(.64)) { snd(a, 'lidopen', .5, 1.2); snd(a, 'star', .6); gift('star', a.x + 10, a.y - 96, .8, 70); FX.sparkle(a.x, a.y - 120, 8, 50); FX.ring(a.x, a.y - 110, 150, [1, .92, .5], .4, .7); } if (r.at(1.6)) { snd(a, 'lid', .5, 1); grin(a.q, .8); }
    }, { rate: 42, ok: few }),
    // 팽이처럼 빙그르르: 얼굴이 옆으로 돌아 숨었다가 다시 나와요
    act(2.9, (r, T, a) => {
      const t = r.t, u = smooth(.1, 1.85, t), k = env(t, .1, .5, 1.4, 1.85), w = clamp((t - 1.85) / .9, 0, 1); a.phi = u < 1 ? wrap(u * TAU * 4) : 0; T.y = -30 * k; T.sy = -.14 * env(t, 0, .08, .1, .2) + .16 * k - .2 * env(t, 1.8, 1.88, 1.9, 2.05); T.sx = -.10 * k; T.p = k; T.r = w > 0 ? Math.sin((t - 1.85) * 17) * .22 * (1 - w) : .05 * Math.sin(t * 13) * k; a.t.sv = Math.max(a.t.sv, 9 * k); const n = (t - .1) / .125 | 0; if (n !== r.k && n > -1 && n < 14) { r.k = n; note([72, 74, 76, 79, 81, 84, 86, 88, 91, 93, 96, 98, 100, 103][n], .09, .5); if (n % 2) FX.notes(a.x + rnd(-70, 70), a.y - 110, 1); }
      if (a.t.on) a.t.nt = Math.max(a.t.nt, .3); if (r.at(.1)) { snd(a, 'whoosh', .35, 1.4); for (const f of crew(a.x, 1000)) f.s.wobble(rnd(-1, 1) * 300); } if (r.at(1.85)) { snd(a, 'clink', .5); dizzy(a.q, 1.2); for (const f of crew(a.x, 1000).slice(0, 2)) ha(f, rnd(.2, .5)); }
    }, { end: (r, a) => { a.phi = 0; } }),
    // 아~ 노래: 숨을 흡 들이마시고 쭉쭉 늘어나며 도 미 솔 도. 친구들도 입을 벌려 같이
    act(3.1, (r, T, a) => {
      const t = r.t, n = t < .42 ? -1 : (t - .42) / .4 | 0, k = env(t, .42, .5, 2.5, 2.7), i = Math.min(3, n); T.sy = -.18 * env(t, 0, .2, .3, .42) + (.08 + .09 * i) * k; T.f = .14 * env(t, 0, .2, .3, .42); T.sx = -.05 * i * k; T.a = (16 + 7 * i + 4 * Math.sin(t * 44)) * k; T.r = (n % 2 ? .07 : -.07) * k; if (a.t.on) a.t.nt = Math.max(a.t.nt, .3);
      if (n !== r.k && n >= 0 && n < 4) { r.k = n; const m = [60, 64, 67, 72][n], len = n === 3 ? 1.5 : .55, v = calm() ? .05 : .15; S.tone(hz(m + 12), { v, len, bus: 'band', rev: .35, parts: [[1, 1, 'triangle'], [2, .22, 'sine'], [3, .08, 'sine']] }); S.tone(hz(m), { v: v * .5, len, bus: 'band', rev: .3, parts: [[1, 1, 'triangle']] }); lip(a.q, 'mo_o', n === 3 ? 1 : .42, .6 + n * .12); FX.notes(a.x + rnd(-30, 30), a.y - 150, n === 3 ? 4 : 1); for (const f of crew(a.x, 1200)) { f.gape(n === 3 ? .9 : .32, 1.5); f.s.wobble(n % 2 ? 200 : -200); } } if (r.at(2.75)) { grin(a.q, 1); FX.hearts(a.x, a.y - 130, 3); }
    }),
    // 별 요요: 꼭대기 별이 휭 날아가 친구 머리에 통, 다시 돌아와 딸깍
    act(2.2, (r, T, a) => {
      const t = r.t, f = a.pal; T.sy = -.16 * env(t, 0, .14, .22, .32) + .14 * env(t, .28, .36, .4, .6) - .18 * env(t, 1.58, 1.64, 1.66, 1.85); T.r = -.12 * env(t, .28, .36, .5, .7);
      if (r.at(.3)) { snd(a, 'whoosh', .4, 1.3); const x0 = a.x, y0 = a.y - 142; eye(f, x0, y0, .5); a.star = fly({ tx: a.t.tx, uv: [117 / 406, 0, 214 / 406, 84 / 355], w: 46, h: 40, x: x0, y: y0, go: s => { const u = clamp((t0() - .3) / .55, 0, 1), b = clamp((t0() - .9) / .68, 0, 1), k = b ? 1 - b * b * (3 - 2 * b) : u * u * (3 - 2 * u), hx = f.s.cx, hy = f.headY - 6; s.x = lerp(x0, hx, k); s.y = lerp(y0, hy, k) - Math.sin(Math.PI * k) * (b ? 170 : 90); s.rot = k * TAU * (b ? -2 : 2); s.k = 1 + .5 * Math.sin(Math.PI * k); if (chance(.4)) FX.add({ k: K.spark, x: s.x, y: s.y, s0: 16, s1: 4, life: .4, c: [1, .95, .7], add: true }); return a.star === s; } }); }
      const t0 = () => a.run === r ? r.t : 9; if (r.at(.86) && awk(f)) { snd(a, 'ding', .4, 1.5); f.s.squash(330); f.shut = .4; FX.stars(f.s.cx, f.headY, 8); ha(f, .15, true); } if (r.at(1.6)) { if (a.star) W.remove(a.star); a.star = null; snd(a, 'clink', .5, 1.3); note(91, .1, .7); grin(a.q, .9); }
    }, { rate: 30, ok: (t, q, p, a) => !!(a.pal = crew(t.x, 1100)[0]), end: (r, a) => { if (a.star) W.remove(a.star); a.star = null; } }),
  ],
});

// ---- 협탁 ---- 하얀 판에 눈, 금빛 손잡이는 코, 서랍은 쑥 나오는 주둥이. a 서랍이 나온 만큼(0~1), c 옆으로 흔들리는 px
const DRW = [], DP = new Float32Array(40), HOLE = col(.33, .19, .40), WALL = col(.60, .40, .66), FT = { uv: null, c: 0, rot: 0 }; for (const [x, y, a] of [[344, 137, -.25], [344, 214, 0], [74, 214, .25], [74, 137, .5]]) for (let i = 0; i < 5; i++) DRW.push(x + Math.cos((a + i / 16) * TAU) * 26, y + Math.sin((a + i / 16) * TAU) * 26);
live('nst', {
  w: 146, h: 109, face: { at: [.5, .185], w: 62, my: 1.0, mw: .55, z: 599.5, low: 1.15 }, own(q, t, a) { turn(q, a, 2 - t.k, t.k, t.rot); },
  part(C, O, a) { if (!a.face || C.a < .01 || O.y < -42) return; const g = 1 + .2 * C.a; O.x = O.x * g + C.c * C.a; O.y = -47.7 + (O.y + 47.7) * g + 30 * C.a; },
  cut(R, t, x, y, w, h, o, a) {
    if (t !== a.t.tx) return false; grid(R, t, x, y, w, h, o, 4, 3); const d = a.C.a; if (d < .02) return true; const sx = w / 420, sy = h / 313, X = x - 210 * sx, Y = y - h, g = 1 + .2 * d, fx = X + 209 * sx + a.C.c * d, fy = Y + 176 * sy + 30 * d;
    for (let i = 0; i < 20; i++) { DP[i * 2] = X + DRW[i * 2] * sx; DP[i * 2 + 1] = Y + DRW[i * 2 + 1] * sy; } R.fan(R.white, DP, 20, 0, 0, 1, 1, HOLE);
    DP[0] = X + 64 * sx; DP[1] = Y + 126 * sy; DP[2] = X + 354 * sx; DP[3] = DP[1]; DP[4] = fx + 150 * sx * g; DP[5] = fy; DP[6] = fx - 150 * sx * g; DP[7] = fy; R.fan(R.white, DP, 4, 0, 0, 1, 1, WALL);
    for (let i = 0; i < 20; i++) { DP[i * 2] = fx + (DRW[i * 2] - 209) * sx * g; DP[i * 2 + 1] = fy + (DRW[i * 2 + 1] - 176) * sy * g; } R.fan(t, DP, 20, fx - 209 * sx * g, fy - 176 * sy * g, 420 * sx * g, 313 * sy * g); return true;
  },
  acts: [
    // 서랍 메롱: 주둥이가 쑥 나와 좌우로 흔들흔들
    act(2.1, (r, T, a) => {
      const t = r.t, k = env(t, .12, .22, 1.55, 1.7); T.a = 1.25 * k; T.c = 22 * Math.sin(t * 21) * env(t, .3, .4, 1.25, 1.5); T.r = .10 * Math.sin(t * 10.5) * k; T.sy = -.12 * env(t, 0, .08, .1, .2) + .07 * k; if (r.at(.12)) { snd(a, 'slide', .3, 1.4); lip(a.q, 'mo_lick', 1.35, 1.1); } if (r.at(.34)) { snd(a, 'fart', .28, 1.7); for (const f of crew(a.x, 900).slice(0, 2)) { eye(f, a.x, a.y - 50); ha(f, .4); } } if (r.at(1.6)) { snd(a, 'wood', .45, 1.3); a.t.boing(4); grin(a.q, .8); }
    }, { rate: 34 }),
    // 서랍 뒤적뒤적 쿠키: 달칵 달칵 찾다가 하나 퐁
    act(2.2, (r, T, a) => {
      const t = r.t; T.a = .5 * env(t, .02, .1, .16, .26) + .6 * env(t, .32, .4, .46, .56) + 1.2 * env(t, .72, .8, 1.5, 1.68); T.sy = -.14 * env(t, .56, .7, .72, .8) + .14 * env(t, .76, .84, .95, 1.15); T.r = .06 * Math.sin(t * 26) * env(t, 0, .05, .5, .6); if (r.at(.02) || r.at(.32)) { snd(a, 'slide', .22, 1.6); snd(a, 'tok', .4, 1.3, .08); }
      if (r.at(.76)) { snd(a, 'slide', .3, 1.2); snd(a, 'jingle', .4, 1.2); gift(pick(['cookie', 'lolly', 'jelly']), a.x, a.y - 40, .75, 150); FX.stars(a.x, a.y - 70, 6); lip(a.q, 'mo_o', .5, .7); } if (r.at(1.6)) { snd(a, 'wood', .4, 1.3); grin(a.q, .8); }
    }, { rate: 34, ok: few }),
    // 전등 던져 받기: 머리 위의 등을 휙 던져 한 바퀴 돌리고 착
    act(2.1, (r, T, a) => {
      const t = r.t; T.sy = -.26 * env(t, 0, .2, .24, .32) + .24 * env(t, .26, .34, .5, .9) - .30 * env(t, 1.2, 1.27, 1.3, 1.5) + .1 * env(t, 1.45, 1.52, 1.55, 1.8); if (r.at(.28)) { snd(a, 'whoosh', .4, .9); for (const f of crew(a.x, 900)) eye(f, a.x, 250, 1.2); const L = rigOf('lamp'); if (L.run && !L.run.lone) return; L.play(1.35, (q, T, b) => { const s = q.t, u = clamp(s / .95, 0, 1); T.p = 1; T.y = -640 * u * (1 - u); b.tw = u * TAU; T.sy = .1 * env(s, 0, .06, .7, .9) - .22 * env(s, .93, .98, 1, 1.15); T.r = .2 * Math.sin((s - .95) * 22) * env(s, .94, 1, 1.05, 1.35); }, { rate: 60, end: (q, b) => { b.tw = 0; } }).lone = 1; }
      if (r.at(1.23)) { snd(a, 'clink', .5, .9); snd(a, 'wood', .4); FX.stars(a.x, a.y - 120, 5); grin(a.q, .9); for (const f of crew(a.x, 900).slice(0, 2)) { jog(f); ha(f, .2); } }
    }, { loud: 1, rate: 34 }),
    // 무당벌레: 서랍에서 기어 나온 무당벌레가 친구 코에 앉아서 에취
    act(2.6, (r, T, a) => {
      const t = r.t, f = a.pal; T.a = .75 * env(t, .05, .16, 1.1, 1.3); T.sy = .05 * Math.sin(t * 9) * env(t, .1, .3, 2, 2.4); if (a.q.h.soul && a.bug && !a.bug.dead) { a.q.h.soul.look.x = a.bug.x; a.q.h.soul.look.y = a.bug.y; } if (r.at(.06)) snd(a, 'slide', .2, 1.7); if (r.at(1.15)) snd(a, 'tok', .35, 1.4);
      if (r.at(.25)) { snd(a, 'flap', .3, 1.7); const x0 = a.x, y0 = a.y - 40; let st = 0, P = {}; a.bug = fly({ art: 'ladybug', w: 44, h: 38, x: x0, y: y0, k: .3, go: s => {
        const q = s.T; if (f.dead || f.mode === 'held') st = 2; const N = f.pt('o', P); if (!st) { const u = clamp(q / 1.15, 0, 1), k = u * u * (3 - 2 * u); s.k = Math.min(1, .3 + q * 4); s.x = lerp(x0, N.x, k) + Math.sin(q * 11) * 26 * (1 - k); s.y = lerp(y0, N.y, k) - Math.sin(Math.PI * k) * 130 + Math.cos(q * 9) * 12 * (1 - k); s.rot = Math.sin(q * 20) * .25; if (u >= 1) { st = 1; s.t1 = q; if (awk(f)) { f.s.squash(120); f.shut = .15; snd(a, 'pop', .2, 1.8); f.sneeze(); } } } else if (st === 1) { s.x = N.x; s.y = N.y - 8; s.rot = Math.sin(q * 16) * .12; if (q - s.t1 > .52) { st = 2; s.vx = (N.x < x0 + 300 ? 1 : -1) * 520; s.vy = -560; } } else { s.x += (s.vx || 300) * W.dt; s.y += (s.vy || -400) * W.dt; s.rot += 14 * W.dt; if (s.y < -60 || Math.abs(s.x - N.x) > 900) return false; }
      } }); eye(f, x0 + 60, y0 - 60, .7); W.after(.8, () => { if (a.bug && !a.bug.dead) { f.lookAt = a.bug; W.after(1.1, () => { f.lookAt = null; }, f); } }, f); } if (r.at(2.1)) grin(a.q, 1);
    }, { ok: (t, q, p, a) => !calm() && !!(a.pal = crew(t.x, 1000).find(f => f.m.an.o)) }),
  ],
});

// ---- 전등 ---- a 목이 늘어난 px, c 옆으로 휜 px, d 머리가 떠오른 px, e 머리가 도는 각도. tint는 불빛 색(방까지 물들어요)
const LF = 193 / 437, LB = { ay: 1, rot: 0, uv: [0, LF, 1, 1], c: 0 }, LH = { ay: 1 / LF, rot: 0, uv: [0, 0, 1, LF], c: 0 }, TB = { uv: uvOf(K.ball), c: 0 }, HUES = [[1, .52, .72], [.55, 1, .72], [.50, .78, 1], [.80, .58, 1], [1, .78, .42]], WHITE = [1, 1, 1], mulC = (c, q) => ((c & 0xff000000) | ((((c >>> 16) & 255) * q[2] | 0) << 16) | ((((c >>> 8) & 255) * q[1] | 0) << 8) | ((c & 255) * q[0] | 0)) >>> 0;
live('lamp', {
  w: 104, h: 199, gap: 0, face: { at: [.5, .21], w: 66, my: .5, mw: .5, low: 1.3 }, own(q, t, a) { turn(q, a, 2 - t.k, t.k, t.rot); },
  part(C, O, a) {
    if (O.y > -26 || !(C.a || C.c || C.d || C.e)) return; const L = 72, s = (-26 - O.y) / L, up = L + C.a; if (s < 1 && a.pc !== 1) { O.x = O.x * (1 - .2 * clamp(C.a / 150, 0, 1)) + C.c * s * s; O.y = -26 - up * s; return; }
    const th = Math.atan2(1.7 * C.c, up), c = Math.cos(th), n = Math.sin(th); let X = O.x, Y = O.y + 98; if (a.pc !== 2) { const e = C.e + a.eT; if (e) { const q = Math.cos(e), w = Math.sin(e), y = Y + 57; Y = X * w + y * q - 57; X = X * q - y * w; } Y -= C.d; } O.x = C.c + X * c - Y * n; O.y = -26 - up + X * n + Y * c;
  },
  cut(R, t, x, y, w, h, o, a) {
    if (t === FX.tex) { a.pc = 1; artF(x, y); a.pc = 0; FT.uv = o.uv; FT.c = mulC(o.c, a.tint); plain(R, t, O.x, O.y, w, h, FT); return true; } if (t !== a.im) return false;
    LB.rot = LH.rot = o.rot || 0; LB.c = o.c; LH.c = o.c; const m = 1 - Math.min(a.tint[0], a.tint[1], a.tint[2]); piece(R, a, 2); grid(R, t, x, y, w, h * (1 - LF), LB, 3, 10); piece(R, a, 1); grid(R, t, x, y, w, h * LF, LH, 6, 5); if (m > .03) { TB.c = col(a.tint[0], a.tint[1], a.tint[2], Math.min(.72, m * 1.5) * lerp(.4, 1, B().lampK)); grid(R, FX.tex, x, y - 153, 116, 116, TB, 4, 4); } piece(R, a, 0); return true;
  },
  on(a, t) { a.pc = 0; a.eT = 0; a.tint = [1, 1, 1]; a.tg = WHITE; a.tT = 0; a.fl = 0; a.im = W.tex('lamp'); a.z0 = t.z; }, off(a, t) { t.z = a.z0; },
  tick(a, t, dt) { const p = B(), q = a.tint; if (a.tT > 0 && (a.tT -= dt) <= 0) a.tg = WHITE; let d = 0; for (let i = 0; i < 3; i++) { q[i] += (a.tg[i] - q[i]) * Math.min(1, dt * 7); d = Math.max(d, 1 - q[i]); p.amb[i] *= lerp(1, q[i], .62 * p.lampK) * (1 - .24 * Math.min(1, a.fl)); } a.stay = d > .01; if (a.fl > .01) { a.fl *= Math.exp(-6 * dt); const b = p.lampOn ? 1 : 0; p.lampK = lerp(b, 1 - b, Math.min(.9, a.fl)); } },
  acts: [
    // 윙크 깜빡: 한쪽씩 찡긋할 때마다 방 불도 깜빡
    act(2.4, (r, T, a) => {
      const t = r.t, i = WINK.findIndex(v => t < v + .26 && t >= v), s = i < 0 ? 0 : i === 3 ? 0 : i % 2 ? 1 : -1; T.r = .17 * s; T.x = 6 * s; T.sy = i === 3 ? -.16 : i < 0 ? .03 : -.05; if (i >= 0 && i !== r.k) { r.k = i; const e = a.q.e; if (e) { if (s <= 0) e.wl = W.t + .27; if (s >= 0) e.wr = W.t + .27; } a.fl = calm() ? .5 : 1; snd(a, 'click', .5, 1.1 + i * .12); snd(a, 'ding', .22, [1, 1.26, 1, 1.5][i]); for (const f of crew(a.x)) { f.shut = .22; if (i === 3) { jog(f, .7); ha(f, .15); } } if (i === 3) FX.sparkle(a.x, a.y - 155, 9, 70); }
    }, { rate: 34 }),
    // 기린 목: 목이 천장까지 쭈욱, 두리번거리다가 휘어 내려와 가까운 친구 볼에 쪽
    act(3, (r, T, a) => {
      const t = r.t, f = a.pal, k = env(t, .08, .42, 2.05, 2.35), c = env(t, .8, 1.2, 1.75, 2.1); let gx = 0, up = 0; if (f) { const m = f.pt('m', r.P = r.P || {}); gx = m.x - f.w * .40 - a.x; up = clamp(a.y - f.headY - 104, 70, 330) - 72; } T.a = (lerp(165 + 10 * Math.sin(t * 9), f ? up : 165, c)) * k; T.c = f ? (gx - 30) * c + 26 * Math.sin(t * 11) * env(t, .35, .5, .7, .85) : 120 * Math.sin((t - .35) * 4.6) * env(t, .35, .6, 1.8, 2.1); T.sy = -.16 * env(t, 0, .06, .08, .16) - .14 * env(t, 2.3, 2.38, 2.4, 2.65); if (t < .45 || t > 2.05 && t < 2.3) S.keep('neck', 'stretchL', a.z < 1 ? .07 : .3, .7 + k * .8, a.x);
      if (r.at(0) && f) a.t.z = Math.max(a.z0, f.z + 3); if (r.at(.5) && f) eye(f, a.x, a.y - 330, .6); if (r.at(1.05)) lip(a.q, 'mo_kiss', .9, .8); if (r.at(1.3)) { if (f && awk(f)) { snd(a, 'kiss', .7); FX.hearts(r.P.x - f.w * .3, f.headY + 10, 7); f.s.poke(r.P.x - f.w * .32, f.headY + 40, 420); f.shut = .5; ha(f, .15); } else snd(a, 'hum', .4, 1.2); grin(a.q, 1); } if (r.at(2.34)) { snd(a, 'boing', .35, 1.3); FX.dust(a.x, a.y, .5); }
    }, { rate: 26, ok: (t, q, p, a) => { a.pal = crew(t.x, 400).find(f => f.slot && f.s.cx > t.x) || null; return true; }, end: (r, a) => { a.t.z = a.z0; } }),
    // 빛깔 잔치: 통통 뛸 때마다 분홍 → 민트 → 하늘 → 보라. 마지막 빛깔이 방에 한참 남아요
    act(2.4, (r, T, a) => {
      const t = r.t, n = Math.min(4, t / .42 | 0), u = (t / .42) % 1, p = B(); if (t < 2.1) { T.d = 46 * Math.sin(Math.PI * u) * (n < 4 ? 1 : 0); T.sy = u < .16 ? -.13 : .05; T.r = (n % 2 ? .08 : -.08) * Math.sin(Math.PI * u); } if (n !== r.k) { r.k = n; a.hi = ((a.hi === undefined ? -1 : a.hi) + 1) % HUES.length; a.tg = HUES[a.hi]; a.tT = 11; note([72, 76, 79, 84, 88][n], .13, .7); snd(a, 'click', .3, 1.3); FX.ring(a.x, a.y - 155, 260, HUES[a.hi], .5, .8); for (let i = 0; i < 5; i++) FX.add({ k: K.ball, x: a.x + rnd(-40, 40), y: a.y - 155, vx: rnd(-220, 220), vy: rnd(-260, -60), g: 420, s0: 16, s1: 5, life: .8, c: HUES[a.hi], a: .9 }); if (n === 4) { grin(a.q, 1); for (const f of crew(a.x)) { eye(f, a.x, a.y - 150); ha(f, rnd(.1, .5)); } } } if (!p.lampOn) a.fl = Math.max(a.fl, .55 * env(t, 0, .2, 2, 2.4));
    }, { rate: 34 }),
    // 머리 퐁퐁: 동그란 머리가 목 위에서 공처럼 통, 통, 토옹 한 바퀴 돌고 쏙
    act(2.5, (r, T, a) => {
      const t = r.t, i = t < .2 ? -1 : t < .62 ? 0 : t < 1.12 ? 1 : t < 1.95 ? 2 : 3; if (i >= 0 && i < 3) { const s = [.2, .62, 1.12][i], d = [.42, .5, .83][i], u = (t - s) / d; T.d = [44, 78, 170][i] * 4 * u * (1 - u); T.e = i === 2 ? 0 : (i ? .5 : -.5) * Math.sin(Math.PI * u); a.eT = i === 2 ? TAU * smooth(.08, .92, u) : 0; } T.sy = -.18 * env(t, 0, .1, .18, .24) - .13 * (env(t, .6, .63, .64, .74) + env(t, 1.1, 1.13, 1.14, 1.24)) - .22 * env(t, 1.93, 1.97, 1.99, 2.2);
      if (i !== r.k && i >= 0) { r.k = i; snd(a, i === 3 ? 'clink' : 'lid', .45, 1.25 - i * .1); if (i < 3) snd(a, 'whoosh', .15 + i * .08, 1.6 - i * .2); if (i === 2) for (const f of crew(a.x, 1000)) eye(f, a.x, 230, .9); if (i === 3) { a.eT = 0; FX.stars(a.x, a.y - 200, 7); dizzy(a.q, .9); for (const f of crew(a.x, 1000).slice(0, 2)) ha(f, .15, true); } }
    }, { rate: 50, end: (r, a) => { a.eT = 0; } }),
  ],
});
const WINK = [.1, .6, 1.05, 1.6];

// ---- 창문 ---- 위쪽 유리 두 칸에 눈 하나씩. 창틀이 통째로 말랑하게 늘고, 유리에는 입김이 서려요
const PANE = new Float32Array(34), ROSE = [1, .50, .66], WINU = { uv: [0, 0, 1, .83] }, HEART = t => { const s = Math.sin(t); O.x = 16 * s * s * s; O.y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)); };
// 입김 판에 문질러 지우기(c를 주면 그 색으로 그리기): 지난 자리에서 지금 자리까지 동글동글
const wipe = (a, x0, y0, x1, y1, s, c) => { const R = W.R, gl = R.gl, n = Math.max(1, Math.hypot(x1 - x0, y1 - y0) / (s * .22) | 0); R.into(a.fT, 200, 200); if (!c) gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); for (let i = 1; i <= n; i++) FX.icon(K.dot, lerp(x0, x1, i / n), lerp(y0, y1, i / n), s, c); R.flush(); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); R.out(); };
live('wind', {
  draws: [], w: 230, h: 237, cap: .16, face: { at: [.5, .36], w: 118, my: .62, mw: .5, low: .95 },
  on(a) {
    const p = B(), w = a.win = p.room.win; a.w0 = { x: w.x, y: w.y, w: w.w, h: w.h }; a.af = w.after; a.fog = 0; a.sun = W.tex('sky_sun'); a.out = a.hid = false; w.after = R => { if (a.af) a.af(R); if (a.fog < .02) return; const n = 15, W2 = w.w * .86, H2 = w.h * .78, X = p.X(w.x) - W2 / 2, Y = w.y + w.h * .05, r = W2 / 2; for (let i = 0; i < n; i++) { const b = Math.PI + Math.PI * i / (n - 1); PANE[i * 2] = X + r + Math.cos(b) * r; PANE[i * 2 + 1] = Y + r + Math.sin(b) * r * .98; } PANE[30] = X + W2; PANE[31] = Y + H2; PANE[32] = X; PANE[33] = Y + H2; R.fan(a.fT, PANE, 17, X, Y, W2, H2, col(1, 1, 1, a.fog)); if (p.winT.ready) R.spr(p.winT, p.X(w.x), w.y + w.h * .415, w.w, w.h * .83, WINU); };
  },
  off(a) { Object.assign(a.win, a.w0); a.win.after = a.af; if (a.hid) a.sun.ready = !!a.sun.id; if (a.fT) W.R.free(a.fT); a.fT = null; },
  tick(a, t, dt) {
    const C = a.C, w = a.win, o = a.w0, k = a.h ? a.h.k : 1, p = B(); w.w = o.w * (1 + C.sx) * (2 - k); w.h = o.h * (1 + C.sy) * k; w.x = o.x + C.x; w.y = o.y + o.h - w.h + C.y; if ((a.out && p.vis) !== a.hid) { a.hid = !a.hid; a.sun.ready = !a.hid && !!a.sun.id; } a.stay = a.fog > .02 || a.out; if (a.fog < .02) return; if ((a.fT0 -= dt) < 0) a.fog = Math.max(0, a.fog - dt * .8);
    // 김 서린 유리를 유주 손가락으로도 문질러 그려요
    for (const q of W.ptr.values()) { const x = (q.x - p.X(w.x)) / (w.w * .86) * 200 + 100, y = (q.y - w.y - w.h * .05) / (w.h * .78) * 200; if (x < -20 || x > 220 || y < -20 || y > 220 || q.mode === 'ui') { q.fg = 0; continue; } if (q.fg) { const l = Math.hypot(x - q.fx, y - q.fy); if (l <= 1.5) continue; wipe(a, q.fx, q.fy, x, y, 26); a.fT0 = Math.max(a.fT0, 3.5); if (t.wk) t.wk.last = W.t; S.keep('fog', 'wipe', clamp(l / 30, .05, .25), 1.2, q.x); W.rubbed(); } q.fg = 1; q.fx = x; q.fy = y; }
  },
  acts: [
    // 입김 호~ 하트: 유리에 김이 하얗게 서리고 양 볼에 하트가 스르륵 그려져요. 손가락으로 더 그려도 돼요
    act(3, (r, T, a) => {
      const t = r.t, R = W.R; if (r.at(0)) { if (!a.fT) a.fT = R.target(256, 256); R.into(a.fT, 200, 200, [0, 0, 0, 0]); R.out(); a.fog = .92; a.fT0 = 7; } T.sx = .09 * env(t, 0, .22, .3, .42) - .04 * env(t, .36, .46, .8, 1.1); T.sy = .05 * env(t, 0, .22, .3, .42);
      if (r.at(.32)) { lip(a.q, 'mo_o', .8, .7); snd(a, 'blow', .4, .8); snd(a, 'ah', .25, .8); } if (t > .34 && t < 1.2) { const u = (t - .34) / .86; R.into(a.fT, 200, 200); for (let i = 0; i < 6; i++) { const b = rnd(TAU), q = Math.sqrt(Math.random()) * (20 + 130 * u); FX.icon(K.puff, 100 + Math.cos(b) * q, 146 + Math.sin(b) * q * 1.1 - 34 * u, 66, [1, 1, 1], .30); } R.out(); }
      if (t > 1.25 && t < 2.35) { const u = (t - 1.25) / 1.1 * TAU; if (r.hu !== undefined) { HEART(r.hu); const x = O.x, y = O.y; HEART(u); for (const c of [47, 153]) wipe(a, c + x * 1.6, 146 + y * 1.6, c + O.x * 1.6, 146 + O.y * 1.6, 16, ROSE); } r.hu = u; S.keep('fog', 'wipe', a.z < 1 ? .06 : .18, 1 + .3 * Math.sin(u), a.x); } if (r.at(1.2)) grin(a.q, 1.6); if (r.at(2.4)) { snd(a, 'ding', .3, 1.3); FX.hearts(a.x, a.y - 120, 5); for (const f of crew(a.x, 1100).slice(0, 2)) { eye(f, a.x, 140, 1.5); ha(f, .3); } }
    }),
    // 바람 후우: 볼록 부풀었다가 후~ 커튼이 날리고 이불이 붕. 창밖에서 꽃잎이나 눈송이가 쏟아져 들어와요
    act(2.4, (r, T, a) => {
      const t = r.t, p = B(), k = env(t, .55, .65, 1.6, 1.9); T.sx = .20 * env(t, 0, .4, .5, .62) - .10 * k; T.sy = .11 * env(t, 0, .4, .5, .62) - .07 * k; T.x = 3 * Math.sin(t * 60) * k; if (r.at(.02)) { snd(a, 'stretch', .3, .8); blink(a.q, .5); } if (r.at(.56)) { lip(a.q, 'mo_o', 1.2, .8); snd(a, 'blow', .55, .9); snd(a, 'whoosh', .4, .7); W.emit('blow', a.x, 160, 1, .85); for (const f of crew(a.x, 1200)) { f.s.wobble(420); f.shut = .8; ha(f, rnd(.9, 1.3), true); } }
      if (k > .3 && chance(.9)) for (let i = 0; i < 2; i++) FX.add({ k: BLOW.k, x: a.x + rnd(-60, 60), y: rnd(80, 190), vx: rnd(300, 900), vy: rnd(60, 420), g: 60, dr: .7, s0: rnd(26, 50), s1: 34, life: rnd(1.1, 2), c: pick(BLOW.c), vr: rnd(-5, 5), wob: 26, fout: .3 }); if (r.at(0)) { const s = new Date().getMonth(), w = s === 11 || s < 2; BLOW.k = w ? K.snow : K.petal; BLOW.c = w ? [[1, 1, 1], [.88, .95, 1]] : [[1, .72, .82], [1, .86, .92], [1, .93, .70]]; } if (r.at(1.9)) grin(a.q, .9);
    }, { loud: 1, rate: 30 }),
    // 커튼 눈꺼풀: 양쪽 커튼을 눈꺼풀처럼 닫았다 열었다, 마지막엔 까꿍
    act(2.9, (r, T, a) => {
      const t = r.t, p = B(); if (r.at(0)) r.c = [p.dl.c, p.dr.c]; const go = k => hush(() => { p.dl.go(k); p.dr.go(k); }); if (r.at(.02) || r.at(1.5)) go(1); if (r.at(.75)) { go(.35); snd(a, 'giggle', .3, 1.1); } if (r.at(2.1)) { go(0); T.sy = .1; lip(a.q, 'mo_o', .5, .8); snd(a, 'ah', .5, 1.1); snd(a, 'ding', .4, 1.2); FX.ring(a.x, 140, 330, [1, .95, .7], .5, .8); FX.stars(a.x, 130, 9); for (const f of crew(a.x, 1100)) { eye(f, a.x, 140); jog(f, .8); ha(f, .25, true); } } T.sy += .12 * env(t, 2.1, 2.2, 2.25, 2.5); T.sx = .07 * env(t, 2.1, 2.2, 2.25, 2.5); if (r.at(2.5)) grin(a.q, .9);
    }, { ok: () => !B().autoC, end: (r, a) => { const p = B(); if (r.c) hush(() => { p.dl.go(r.c[0]); p.dr.go(r.c[1]); }); } }),
    // 해님(밤에는 달님)이 창문에서 퐁 나와 침대와 바닥에서 통통 튀고 돌아가요
    act(3.4, (r, T, a) => {
      const t = r.t, p = B(), X = p.X; T.sy = -.12 * env(t, 0, .14, .2, .3) + .10 * env(t, .24, .32, .36, .6) + .08 * env(t, 2.85, 2.92, 2.95, 3.2); if (!r.at(.24)) return; const night = W.night > .5, f = crew(X(560), 520)[0], P = [[a.x, 110], [X(400), 500], [f ? f.s.cx : X(700), f ? f.headY - 30 : 560], [X(1080), 690], [a.x, 110]], D = [.62, .5, .55, .85], H = [70, 190, 230, 250]; a.out = !night; snd(a, 'grow', .3, 1.3); snd(a, 'magic', .3, 1.2); lip(a.q, 'mo_o', .7, .8); for (const g of crew(a.x)) eye(g, X(500), 420, 1.6);
      let i = 0, u = 0; r.ball = fly({ art: night ? 'moonpil' : 'sky_sun', w: 136, h: 136, x: a.x, y: 110, k: .5, z: 2940, go: (s, dt) => { if (s.dying) return false; s.h = s.w * (s.tx.h / s.tx.w || 1); u += dt / D[i] / (a.z < 1 ? 1.4 : 1); const A = P[i], E = P[i + 1], q = Math.min(1, u); s.x = lerp(A[0], E[0], q); s.y = lerp(A[1], E[1], q) - H[i] * 4 * q * (1 - q) * .55; s.rot = (i === 3 ? -1 : 1) * .5 * Math.sin(q * Math.PI) + Math.sin(s.T * 9) * .1; s.k += ((i === 3 && q > .6 ? .65 : 1) - s.k) * Math.min(1, dt * 9); W.light(s.x, s.y, 260, [.5, .42, .2], .8); if (chance(.35)) FX.add({ k: K.spark, x: s.x + rnd(-40, 40), y: s.y + rnd(-40, 40), s0: 20, s1: 4, life: .5, c: [1, .95, .6], add: true });
        if (u < 1) return; u = 0; if (++i > 3) { a.out = false; snd(a, 'ding', .4, 1.4); FX.ring(a.x, 110, 190, [1, .95, .6], .4, .8); grin(a.q, 1); return false; } s.k = .72; snd(a, 'boing', .3, 1 + i * .16); note([72, 76, 79][i - 1], .12, .6); FX.stars(s.x, s.y + 40, 6); if (i === 1) p.quilt.push(s.x, 460, 80); if (i === 2 && f && awk(f)) { f.s.squash(360); f.shut = .3; ha(f, .1, true); } if (i === 3) FX.dust(s.x, s.y + 46, .8); } });
    }, { ok: () => B().shutK < .5 && (W.night > .5 || W.hour > 6 && W.hour < 18), end: (r, a) => { a.out = false; if (r.ball && !r.ball.dead) r.ball.dying = 1; } }),
  ],
});
const BLOW = { k: 0, c: [[1, 1, 1]] };

// ---- 커튼 둘 ---- 아래쪽이 팔이 돼요. a 팔처럼 모이는 만큼, c 팔이 휘는 각도, e 길어지는 만큼, d 배배 꼬이는 각도
const DN = 10, DM = 14, hang = (a, t, u, v) => {
  const C = a.C, d = -t.side, w = t.wd * (1 + C.sx), sw = clamp(t.sw, -1.2, 1.2), mid = t.far + d * t.wd * .5; let x = t.far + d * w * u * (1 + v * (.02 + .05 * (1 - t.c))) - sw * 26 * (.35 + .65 * u) * v, y = 22 + (260 * (1 + C.sy) + Math.sin(u * 5 + W.t * 1.3) * 1.6 - Math.abs(sw) * 8 * u) * v; if (C.d) { const c = Math.cos(C.d * (.12 + .88 * v)); x = mid + (x - mid) * (a.face ? Math.max(.02, c) : c); a.sh = Math.abs(c); } else a.sh = 1;
  if (v > .4 && (C.a > .004 || Math.abs(C.c) > .004 || Math.abs(C.e) > .004)) { const s = (v - .4) / .6, L = 156 * (1 + C.e), k = C.c, th = k * s, z = Math.abs(k) < .02, n = lerp(1, s < .45 ? lerp(1, .36, smooth(0, .45, s)) : lerp(.36, .95, smooth(.45, .9, s)), C.a), off = (x - mid) * n; x = mid + (z ? L * k * s * s / 2 : L * (1 - Math.cos(th)) / k) + off * Math.cos(th); y = 126 + (z ? L * s : L * Math.sin(th) / k) - off * Math.sin(th); } O.x = x + C.x; O.y = y + C.y;
};
const clap = (t, T, s) => { const n = (t - .35) / .36, k = env(t, .05, .3, 1.8, 2.1); T.a = k; T.e = .38 * k; T.c = -s * (1.52 - 1.0 * (t > .35 && t < 1.8 ? Math.sin(Math.PI * (n - Math.floor(n))) : 0)) * k; };
const drape = {
  draws: [], x: t => t.far - t.side * t.wd / 2, y: () => 282, w: 100, h: 262, box: t => { M.x = t.far - t.side * t.wd / 2; M.y = 282; M.w = lerp(112, 160, t.c); M.h = 262; return M; }, face: { at: [.5, .27], w: .47, my: .48, mw: .56, low: 1.2 },
  on(a, t) {
    const f = t.draw; a.sh = 1; a.keep('draw', R => { if (a.still || !t.tx.ready) { f.call(t, R); return; } R.use(t.tx); R.room((DN + 1) * (DM + 1), DN * DM * 6); const b = R.nv; for (let j = 0; j <= DM; j++) for (let i = 0; i <= DN; i++) { const u = i / DN; hang(a, t, u, j / DM); const l = .62 + .38 * a.sh; const q = t.fold(u); R.v(O.x, O.y, t.side < 0 ? q : 1 - q, j / DM, col(l, l * .97, l)); } web(R, b, DN, DM); });
    a.cl = (u, v, q) => { a.at0(); a.face = true; hang(a, t, .5 + (q.x - a.x) * -t.side / t.wd / (1 + .72 * Math.max(0, a.C.sx)), (q.y - 20) / 262); a.face = false; q.x = O.x; q.y = O.y; };
  },
  acts: [
    // 손 흔들어 안녕: 끝자락이 팔처럼 번쩍 올라가 살랑살랑
    act(2.3, (r, T, a) => { const t = r.t, s = a.t.side, k = env(t, .05, .32, 1.8, 2.1); T.a = k; T.c = s * (2.25 + .55 * Math.sin((t - .3) * 15) * env(t, .3, .4, 1.6, 1.8)) * k; T.e = .22 * k; if (r.at(.05)) { snd(a, 'cloth', .4, 1.2); snd(a, 'hum', .3, 1.4, .25); } for (const c of [.5, .92, 1.34]) if (r.at(c)) snd(a, 'flap', .3, 1.4); if (r.at(.6)) { grin(a.q, 1); for (const f of crew(a.x, 1100)) { eye(f, a.x, 200, 1.4); W.after(rnd(.1, .5), () => { if (awk(f)) { jog(f, .7); f.gape(.5, 1.4); } }, f); } } }, { rate: 26 }),
    // 망토 휘리릭: 몸을 배배 감아 숨었다가 창문을 다 덮을 만큼 활짝, 짠!
    act(2.4, (r, T, a) => {
      const t = r.t; T.d = 11 * env(t, .05, .6, 1.12, 1.36); T.sx = -.30 * env(t, .1, .5, 1.1, 1.25) + 1.75 * env(t, 1.2, 1.32, 1.6, 2.05); T.sy = -.05 * env(t, .1, .5, 1.1, 1.25) + .07 * env(t, 1.2, 1.32, 1.5, 1.9); if (a.h) a.h.away = t > .35 && t < 1.2; if (r.at(.05)) snd(a, 'whoosh', .3, 1.3); if (r.at(.35)) snd(a, 'cloth', .4, .9); if (r.at(.8)) snd(a, 'giggle', .25, 1.2); if (!r.at(1.22)) return; snd(a, 'flap', .6, .9); snd(a, 'tada', .4, 1.15); FX.ring(a.x, 150, 300, [1, .9, .95], .45, .8); FX.confetti(a.x, 150, a.z < 1 ? 5 : 14, { sp: 420 }); lip(a.q, 'mo_o', .5, .8); W.after(.5, () => { if (a.q.on) grin(a.q, .8); }, a.t); for (const f of crew(a.x, 1100)) { eye(f, a.x, 150); jog(f, .8); ha(f, .25); }
    }, { rate: 30, end: (r, a) => { if (a.h) a.h.away = false; } }),
    // 간질간질 손: 팔이 쭈욱 내려와 침대에 앉은 친구 머리를 간질
    act(2.5, (r, T, a) => {
      const t = r.t, f = a.pal, k = env(t, .1, .5, 1.8, 2.15), X = f.s.cx - a.x, Y = Math.max(60, f.headY + 14 - 126), L = Math.hypot(X, Y); T.a = k; T.c = 1.75 * Math.atan2(X, Y) * k + .26 * Math.sin(t * 24) * env(t, .5, .6, 1.6, 1.8); T.e = (L / 156 - 1 + .05 * Math.sin(t * 24)) * k; if (r.at(.1)) snd(a, 'stretch', .3, 1.3); if (r.at(.55) && awk(f)) { f.tickle(); f.s.wobble(260); } if (r.at(.6) || r.at(.95) || r.at(1.3)) { snd(a, 'cloth', .35, 1.5); f.s.wobble(rnd(-1, 1) * 380); FX.hearts(f.s.cx, f.headY, 1); } if (r.at(.7)) grin(a.q, 1.3); if (r.at(1.85)) snd(a, 'flap', .3, 1.3);
    }, { rate: 26, ok: (t, q, p, a) => { a.at0(); a.pal = crew(a.x, 210).find(f => f.headY > 250 && f.headY < 560); return !!a.pal; } }),
    // 둘이 짝짝짝: 짝꿍 커튼과 팔을 뻗어 창문 가운데서 손뼉
    act(2.4, (r, T, a) => {
      const t = r.t, n = (t - .35) / .36; clap(t, T, a.t.side); if (r.at(0)) { const m = rigOf(a.t.side < 0 ? 'dr' : 'dl'); if (!m.run) m.play(2.4, (q, T) => clap(q.t, T, m.t.side), { rate: 34 }).lone = 1; snd(a, 'cloth', .35, 1.1); }
      const i = Math.floor(n); if (i !== r.k && i >= 0 && i < 5) { r.k = i; snd(a, 'flap', .45, 1.5); snd(a, 'clack', .22, 1.5); FX.stars(B().X(450), 200, 4, { sp: 260 }); FX.ring(B().X(450), 200, 120, [1, 1, .85], .3, .8); const L = crew(a.x); for (const f of L) f.s.squash(150); } if (r.at(1.85)) { grin(a.q, .9); for (const f of crew(a.x)) { jog(f); ha(f, rnd(.1, .4)); } }
    }, { rate: 34 }),
  ],
};
live('dl', drape); live('dr', drape);

// ---- 침대 ---- 발치 판이 얼굴. a 머리가 늘어나는 px, c 옆으로 기웃 px, d 머리가 부푸는 만큼. 이불·베개·친구도 함께 움직여요
// 머리판과 발판을 톡해도 침대가 잡히게 하는 투명한 손잡이(침대는 배경이라 가까운 이불이나 상자가 대신 잡혔어요)
class Grip extends Thing { constructor(t) { super({ x: t.x, y: t.y, w: 1, h: 1, z: t.z + .1, drag: false, noStick: true, of: t }); } hit(x, y) { const t = this.of, u = x - t.x + 330; return (u < 100 || u > 586) && t.hit(x, y); } down(p) { this.of.down(p); } tap(p) { this.of.tap(p); } }
const grip = () => { const p = B(); if (!p || !p.frame || !p.quilt) { W.after(.5, grip); return; } if (!p.grip) p.grip = W.add(new Grip(p.frame), p); }; W.after(.1, grip);
const hop = (t, t0, d) => { const u = (t - t0) / d; return u > 0 && u < 1 ? 4 * u * (1 - u) : 0; };
// 침대가 움직일 때 이불과 머리맡 베개도 같이(이불이 제 장난을 하는 중이면 그대로)
const along = (r, a, d, f) => { const m = rigOf('quilt'), p = B(), b = p.pils[0], ok = b.slot === p.nest && !b.held; r.pil = ok ? b : null; if (!m.run) m.play(d, f, { rate: 60 }).lone = 1; };
const nestle = r => { const b = r.pil, p = B(); if (b && b.slot === p.nest) { b.y = 590; b.rot = -.16; } };
live('frame', {
  w: 660, h: 321, n: 30, m: 10, cap: .08, sleepy(T, k, s) { T.a = 90 * k + 20 * Math.abs(s); T.d = .2 * k; T.c = -56 * s; }, face: { at: [.944, .455], w: 66, my: .6, mw: .58, z: 650.4, low: .8 }, own(q, t, a) { turn(q, a, 2 - t.k, t.k, t.rot); },
  part(C, O) { if (O.x < 225 || !(C.a || C.c || C.d)) return; const s = clamp((-78 - O.y) / 110, 0, 1.2), w = smooth(228, 262, O.x); if (!s || !w) return; O.x = lerp(O.x, 290 + (O.x - 290) * (1 + C.d * Math.min(1, s * 2)), w) + C.c * s * s * w; O.y -= (C.a * s + C.d * 26 * s) * w; },
  acts: [
    // 방방 점프: 웅크렸다가 침대째 껑충! 친구도 베개도 이불도 붕 떴다가 쿵
    act(2.4, (r, T, a) => {
      const t = r.t, p = B(), y = 92 * hop(t, .36, .62) + 34 * hop(t, 1.06, .36); T.sy = -.17 * env(t, 0, .24, .3, .4) + .08 * env(t, .36, .44, .6, .9) - .16 * env(t, .97, 1.0, 1.02, 1.16) - .08 * env(t, 1.41, 1.44, 1.46, 1.6); T.y = -y; T.a = 34 * env(t, .3, .42, .8, 1); if (r.at(0)) along(r, a, 2.4, (q, T) => { const t = q.t; T.y = -(92 * hop(t, .36, .62) + 34 * hop(t, 1.06, .36)) + 30 * env(t, 0, .24, .3, .4); T.a = 60 * env(t, .36, .5, .7, 1); });
      if (r.pil && r.pil.slot === p.nest) { r.pil.y = 590 - 210 * hop(t, .38, .72); r.pil.rot = -.16 + 1.2 * Math.sin(Math.PI * clamp((t - .38) / .72, 0, 1)); } if (r.at(.36)) { snd(a, 'tramp', .6, .8); lip(a.q, 'mo_o', .6, .8); for (const f of p.list()) if (awk(f)) { f.s.push(rnd(-60, 60), -760); f.gape(.7, 1.6); ha(f, .3, true); } } if (r.at(.98)) { snd(a, 'thud', .7, .8); W.shake(5); p.def.jump(p, p.X(520), 700); FX.dust(p.X(250), 716, 1.1); FX.dust(p.X(780), 716, 1.1); for (const f of crew(a.x)) if (!f.slot) jog(f, 1.1); } if (r.at(1.42)) { snd(a, 'thud', .35, 1); grin(a.q, 1); }
    }, { loud: 1, rate: 60, end: nestle }),
    // 드르렁 쿨: 눈을 감고 코를 골면 이불이 산처럼 부풀었다 푸우. 콧방울이 커지다 톡 터져서 깜짝
    act(3.4, (r, T, a) => {
      const t = r.t, q = env(t, .1, .85, .95, 1.45) + env(t, 1.55, 2.3, 2.4, 2.8); T.a = 44 * q; T.d = .22 * q; T.c = -16 * q; if (t < 2.75) blink(a.q, .12); if (r.at(0)) { along(r, a, 2.85, (r, T) => { const t = r.t; T.a = 130 * (env(t, .1, .85, .95, 1.45) + env(t, 1.55, 2.3, 2.4, 2.8)); }); r.q = fly({ tx: FX.tex, uv: [5 / 8 + .001, .001, 6 / 8 - .001, 1 / 8 - .001], w: 78, h: 78, x: 0, y: 0, k: 0, go: s => { if (a.run !== r) return false; const m = a.q.m; if (!m) return false; s.x = m.x - 34; s.y = m.y - m.h - 6; s.k = (.25 + .95 * r.b) * (r.t < 2.72 ? 1 : 0); } }); } r.b = q;
      if (r.at(.12) || r.at(1.57)) snd(a, 'snore', .45, .85); if (r.at(.95) || r.at(2.4)) { snd(a, 'blow', .25, .7); FX.add({ k: K.zzz, x: a.x + 300, y: a.y - 210, vx: 26, vy: -60, s0: 16, s1: 52, life: 1.8, c: [.72, .82, 1], wob: 14, fout: .4 }); for (const f of B().list()) if (awk(f)) { f.s.push(0, -150); } } if (r.at(2.72)) { snd(a, 'bubpop', .5, 1.1); FX.ring(r.q.x, r.q.y, 130, [1, 1, 1], .25, .8); FX.burst(K.drop, r.q.x, r.q.y, 7, { sp: 200, s: 11, s1: 4, g: 500, life: .4, c: [.85, .95, 1] }); lip(a.q, 'mo_o', .5, .7); a.t.kv += 2; for (const f of B().list()) ha(f, .2); } T.y = -20 * hop(t, 2.74, .3); T.sy = .10 * env(t, 2.72, 2.78, 2.85, 3.1);
    }, { rate: 14 }),
    // 다그닥다그닥: 말이 된 침대. 앞뒤로 흔들흔들 달리면 탄 친구들이 들썩들썩
    act(2.8, (r, T, a) => {
      const t = r.t, p = B(), g = (q, T) => { const k = env(q.t, .05, .25, 2.2, 2.5), w = q.t * 12.5; T.p = 1; T.r = .062 * Math.sin(w) * k; T.y = -26 * Math.abs(Math.cos(w)) * k; }; g(r, T); const w = t * 12.5, k = env(t, .05, .25, 2.2, 2.5); T.a = (30 + 14 * Math.sin(w + 1)) * k; T.c = -22 * Math.sin(w + .5) * k; if (r.at(0)) { along(r, a, 2.8, g); lip(a.q, 'mo_teeth', 1.6, .8); } if (r.pil && r.pil.slot === p.nest) { r.pil.y = 590 - 258 * Math.sin(a.C.r) + a.C.y; r.pil.rot = -.16 + a.C.r * 2; }
      const n = w / Math.PI | 0; if (n !== r.k && t < 2.25) { r.k = n; snd(a, 'clack', .4, n % 2 ? 1 : .8); snd(a, 'wood', .3, n % 2 ? 1.5 : 1.2, .1); FX.dust(p.X(n % 2 ? 250 : 790), 716, .5); p.list().forEach((f, i) => { if (awk(f)) f.s.push((n % 2 ? 1 : -1) * 60, -280); }); } if (r.at(.3)) for (const f of p.list()) ha(f, rnd(.1, .4), true); if (r.at(2.3)) { grin(a.q, 1); snd(a, 'giggle', .35, .9); }
    }, { loud: 1, rate: 40, end: nestle }),
    // 발가락 간질간질: 불룩한 것이 이불 속을 쪼르르 기어가 친구 발을 간질이고 돌아와요
    act(2.9, (r, T, a) => {
      const t = r.t, f = a.pal, X = f.s.cx - a.x, k = smooth(.1, .95, t) * (1 - smooth(1.9, 2.65, t)); T.c = -30 * env(t, .05, .3, 2.3, 2.7); T.a = 14 * Math.sin(t * 9) * env(t, .1, .3, 2.3, 2.7); if (r.at(0)) { r.d = X; const m = rigOf('quilt'); if (!m.run) m.play(2.9, (q, T, b) => { const t = q.t, k = smooth(.1, .95, t) * (1 - smooth(1.9, 2.65, t)); b.lx = lerp(265, r.d, k) + 24 * Math.sin(t * 17) * env(t, .95, 1.05, 1.8, 1.9); T.d = (66 + 12 * Math.sin(t * 22)) * env(t, .06, .18, 2.45, 2.7); }, { rate: 40 }).lone = 1; } if (t < 1 || t > 1.9 && t < 2.6) S.keep('toe', 'clothL', a.z < 1 ? .06 : .22, 1.3, a.x + lerp(265, X, k)); if (r.at(1) && awk(f)) { f.toeW = 1.6; f.tickle(); lip(a.q, 'mo_lick', .8, .8); } for (const s of [1.05, 1.3, 1.55]) if (r.at(s) && awk(f)) { f.s.wobble(rnd(-1, 1) * 420); f.s.push(0, -130); FX.hearts(f.s.cx, f.headY, 1); } if (r.at(2.6)) { grin(a.q, .9); snd(a, 'giggle', .35, .9); }
    }, { ok: (t, q, p, a) => !!(a.pal = B().list().find(f => awk(f) && !f.under)) }),
  ],
});

// ---- 이불 ---- a 산처럼 솟는 px, d 불룩한 것의 높이(자리는 lx), e 혀처럼 늘어지는 px, c 물결 높이(ph는 흐름), rl 돌돌 말린 자리
// 말린 이불은 롤케이크: 앞에서 보이는 동그란 단면. rw 반지름, rolA 굴러간 각도(얼굴 자리 20에서 0, 다 말리면 딱 한 바퀴)
const RS = new Float32Array(92), CREAM = col(1, .98, .93), HONEY = [1, .80, .17], F0 = { x: 0, y: 0 }, rolW = a => 24 + 62 * clamp((286 - a.rl) / 501, 0, 1), rolA = a => TAU * (a.rl - 20) / 235;
function rollCake(R, a) { const w = rolW(a), x = a.x + a.rl + a.C.x, y = a.y - 66, r = rolA(a); FX.icon(K.ball, x, y, w * 2.42, HONEY); for (let i = 0; i < 46; i++) { const u = i / 45, b = r + u * TAU * 2.35, q = w * (.08 + .72 * u); RS[i * 2] = x + Math.cos(b) * q; RS[i * 2 + 1] = y + Math.sin(b) * q; } R.line(RS, 46, w * .13, CREAM); }
live('quilt', {
  w: 572, h: 308, cap: .06, sleepy(T, k, s) { T.a = 190 * k + 70 * Math.abs(s); }, box: t => { t.cling(.535, .79, O); M.x = O.x - .035 * 572; M.y = O.y + .21 * 308; M.w = 572; M.h = 308; return M; }, face: { at: [.535, .79], w: 122, my: .42, mw: .5, low: .95 }, own(q, t, a, u, v) { const h = a.h, x = q.x - h.x, y = q.y - h.y; t.cling(u, v, q); q.x += x - (u - .5) * 572; q.y += y - (v - 1) * 308; if (a.rl === null) return; const w = rolW(a), k = smooth(60 + w, 16, a.rl); if (k <= 0) return; t.cling(.535, .79, F0); const m = Math.min(1.05, w / 58), X = (q.x - F0.x) * m, Y = (q.y - F0.y - 17) * m, r = rolA(a), c = Math.cos(r), s = Math.sin(r); q.x = lerp(q.x, a.x + a.rl + X * c - Y * s, k); q.y = lerp(q.y, a.y - 66 + X * s + Y * c, k); },
  on(a, t) { a.lx = 0; a.ph = 0; a.gw = 0; a.tg = 0; a.rl = null; const f = t.draw; a.keep('draw', (R, x) => { f.call(t, R, x); if (a.rl !== null) rollCake(R, a); }); },
  tick(a) { if (a.C.a < 2) a.gw = 0; },   // 유령 모양(좁은 산)이 다음 장난까지 남지 않게
  part(C, O, a) {
    const X = O.x, v = -O.y; if (a.rl !== null) { if (X > a.rl && !a.face) { const w = rolW(a); O.x = a.rl + w * .6 * Math.sin((X - a.rl) / w); O.y = -(66 + clamp((v - 70) / 85, -1, 1) * w * .72); } return; }
    let y = 0; if (C.a) y -= C.a * (a.gw ? Math.exp(-(((X - 20) / a.gw) ** 2)) : Math.sin(Math.PI * clamp(X / 572 + .5, 0, 1))) * smooth(a.gw ? -30 : -5, a.gw ? 110 : 75, v); if (C.d) y -= C.d * Math.exp(-(((X - a.lx) / 52) ** 2)) * smooth(-5, 55, v); if (C.c) y -= C.c * Math.max(0, Math.sin(X * .0125 - a.ph)) ** 2 * smooth(-40, 60, v); if (C.e) { const g = (X - 20 - a.tg * smooth(40, 0, v)) / 62, w = Math.exp(-(g * g * g * g)) * smooth(46, 0, v); y += C.e * w; O.x += a.tg * w; } O.y += y;
  },
  acts: [
    // 혀처럼 낼름: 가운데 끝자락이 쭈욱 늘어나 바닥을 핥고 쏙
    act(2.3, (r, T, a) => {
      const t = r.t; T.e = 74 * env(t, .06, .2, .42, .56) + 100 * env(t, .7, .84, 1.6, 1.78); a.tg = 30 * Math.sin(t * 15) * env(t, .85, .95, 1.45, 1.6); if (r.at(.06) || r.at(.7)) { lip(a.q, 'mo_o', r.t < .5 ? .4 : 1, .85); snd(a, 'slurp', .5, r.t < .5 ? 1.2 : .9); } if (r.at(1)) { const f = W.friends.find(f => f.mode === 'free' && inn(f) && Math.abs(f.s.cx - a.x - 20) < 170); if (f) { f.s.poke(a.x + 40, f.s.cy + f.h * .2, 420); f.tickle(); FX.hearts(f.s.cx, f.headY, 3); } else FX.sparkle(a.x + 20, 764, 5, 50); } if (r.at(1.7)) { grin(a.q, .9); for (const f of crew(a.x, 900).slice(0, 2)) ha(f, rnd(0, .3)); }
    }, { rate: 30 }),
    // 이불 유령 우~: 가운데가 벌떡 일어나 흔들흔들하다가 폭삭
    act(2.9, (r, T, a) => {
      const t = r.t, k = env(t, .1, .5, 1.95, 2.2); a.gw = 175; T.a = (215 + 14 * Math.sin(t * 7)) * k; T.b = .24 * Math.sin(t * 5.4) * k; if (r.at(.1)) { snd(a, 'flap', .5, .8); snd(a, 'whoosh', .3, .7); } if (r.at(.45)) { lip(a.q, 'mo_o', 1.4, 1); snd(a, 'hum', .5, .7); snd(a, 'hum', .5, .85, .55); for (const f of crew(a.x, 1100)) { eye(f, a.x, 380, 1.3); f.gape(.7, 1.5); if (!f.slot) f.s.wobble(260); } } if (r.at(2.12)) { snd(a, 'flop', .6, .8); FX.dust(a.x - 60, 600, .8); FX.dust(a.x + 100, 600, .8); grin(a.q, 1); snd(a, 'giggle', .4, 1, .1); for (const f of crew(a.x, 1100)) { jog(f, .8); ha(f, rnd(.1, .4), true); } }
    }, { rate: 26, ok: () => B().list().every(f => awk(f)), end: (r, a) => { r.done = 1; W.after(.4, () => { if (!a.run) a.gw = 0; }, a.t); } }),
    // 물결타기: 큰 물결이 이불 위를 지나가고 앉은 친구들이 차례로 붕
    act(2.6, (r, T, a) => {
      const t = r.t, p = B(), k = env(t, .02, .18, 1.9, 2.3); T.c = 78 * k; a.ph = t * 7.4 - 4.2; if (r.at(.05) || r.at(.9)) { snd(a, 'cloth', .5, .8); snd(a, 'whoosh', .22, .8); } for (const s of p.seats) { const f = s.in; if (!f || !awk(f)) continue; const w = Math.sin((f.s.cx - a.x) * .0125 - a.ph); if (w > .86 && !(f.wvT > W.t)) { f.wvT = W.t + .5; f.s.push(0, -430); f.gape(.4, 1.5); ha(f, .1); } } for (const o of W.things) if (o.rest === p.top && o.on && !o.isFriend && Math.sin((o.x - a.x) * .0125 - a.ph) > .9) { o.vy = -420; o.on = false; o.sleep = 0; } if (r.at(2)) grin(a.q, .8);
    }, { rate: 26 }),
    // 돌돌 김밥: 오른쪽 끝부터 돌돌 말려 롤케이크가 되고, 얼굴까지 데굴데굴 한 바퀴 돌았다가 촤르륵 펴져요
    act(2.8, (r, T, a) => {
      const t = r.t, u = smooth(.05, .95, t) * (1 - smooth(1.5, 1.86, t)); a.rl = u > .002 ? lerp(286, -215, u) : null; if (t < .95) S.keep('roll', 'clothL', a.z < 1 ? .07 : .3, .8 + u * .6, a.x); if (r.at(.55)) { lip(a.q, 'mo_o', .6, .8); for (const f of B().list()) { eye(f, a.x, 560, .8); f.gape(.4, 1.5); } } if (r.at(1.02)) { snd(a, 'giggle', .3, 1.1); dizzy(a.q, .45); } T.x = 5 * Math.sin(t * 40) * env(t, 1, 1.05, 1.4, 1.45); if (r.at(1.52)) { snd(a, 'flap', .6, .8); snd(a, 'whoosh', .4, 1); } if (r.at(1.84)) { lip(a.q, 'mo_o', .4, .8); snd(a, 'ding', .35, 1.2); FX.ring(a.x + 20, 620, 260, [1, .95, .6], .4, .8); FX.stars(a.x + 20, 600, 7); W.after(.4, () => { if (a.q.on) grin(a.q, .8); }, a.t); for (const f of crew(a.x, 1100)) { jog(f, .7); ha(f, .2); } }
    }, { rate: 30, ok: () => B().list().every(f => awk(f) && !f.under), end: (r, a) => { a.rl = null; } }),
  ],
});

// ---- 옷장 ---- 하트가 코, 두 눈은 그 양옆. 두 문은 귀이자 날개
// 옷장이 뱉은 양말과 모자: 진짜 물건이라 집어서 친구에게 놓으면 머리에 써요. 45초 가만두면 사라져요. 밤에는 깃털처럼 사르르 내려앉아요
// [그림, 머리에 쓴 폭, 닿는 높이(그림 속), 바닥 물건의 폭, 높이, 기울기, 머리 꼭대기에서 내려온 만큼, 옆으로]. 양말은 뒤집어서 고깔모자로
const WEAR = { sock: ['xm_sock', .44, .20, 84, 102, Math.PI + .12, .05, 0], hat: ['acc_hat', .80, .66, 118, 51, 0, .06, 0], crown: ['acc_crown', .52, .93, 92, 56, 0, .05, 0], flower: ['acc_flower', .72, .40, 112, 64, 0, .05, 0], bow: ['acc_bow', .46, .62, 88, 68, 0, .05, .16] }, garbs = [];
const don = (f, n) => { const g = WEAR[n], u = .5 + g[7]; f.stick = f.stick.filter(k => !k.wear); f.stick.push({ tx: W.tex('chars/' + g[0] + '.webp'), w: g[1], ay: g[2], u, v: f.skin.topAt(u) + g[6], rot: g[5], t: 40, wear: 1 }); S.play('cloth', { x: f.x, v: calm() ? .15 : .4, p: 1.3 }); FX.stars(f.s.cx, f.headY, 5); f.s.squash(200); f.shut = .3; ha(f, 0, true); };
class Garb extends Item {
  constructor(n, x, y, o) { const g = WEAR[n]; super({ kind: 'garb', art: 'chars/' + g[0] + '.webp', x, y, w: g[3], h: g[4], wt: .12, bounce: .18, snd: 'cloth', sndUp: 'cloth', slop: 6, raise: 34, ...o }); this.n = n; this.t0 = W.t; garbs.push(this); }
  free() { const i = garbs.indexOf(this); if (i >= 0) garbs.splice(i, 1); }
  onDrop(p) { const f = W.friendAt(this.x, this.y - this.h / 2); if (!f || f.hide || f.under) return false; don(f, this.n); W.remove(this); return true; }
  tick() { const f = this.pal; if (this.held || this.ptr) { this.t0 = W.t; this.pal = null; return; } if (f && (this.on || this.vy > 0) && Math.abs(f.s.cx - this.x) < f.w * .55 && this.y > f.headY - 26 && this.y < f.headY + 90) { this.pal = null; don(f, this.n); W.remove(this); return; } if (this.on) this.pal = null; else if (this.vy > 170 && calm() && !(f && this.y < f.headY + 90)) { this.vy = 170; this.vx *= .95; } if (W.t - this.t0 > 45) { FX.poof(this.x, this.y - 30, .7); W.remove(this); } }
}
const loose = t => W.things.filter(o => o instanceof Item && !(o instanceof Garb) && o.on && !o.held && !o.ptr && !o.slot && !o.fixed && !o.ins && !o.to && !o.by && !o.hide && !o.isFriend && o.w < 170 && o.h < 170 && !(o.gone > 0) && !(o.wk && o.wk.on) && Math.abs(o.x - t.x) < 560).sort((a, b) => Math.abs(a.x - t.x) - Math.abs(b.x - t.x))[0];
const spitOut = (o, x, y, vx, vy) => { if (!o || o.dead) return; o.hide = false; o.fixed = false; o.k = .5; o.x = x; o.y = y; o.vx = vx; o.vy = vy; o.vr = rnd(-6, 6); o.lane = rnd(736, 764); o.z = 2000; o.on = false; o.sleep = 0; o.rest = null; };
live('robe', {
  draws: ['draw', 'doors'], w: 310, h: 474, n: 8, m: 14, gap: 27, cap: .15, face: { at: [.5, .078], w: 84, my: .46, mw: .62, low: .72 }, own(q, t, a) { turn(q, a, 1, t.k, 0); q.x += t.px(327) - t.x; },
  acts: [
    // 문 날갯짓: 두 문을 날개처럼 퍼덕퍼덕, 커다란 옷장이 붕 떴다가 쿵
    act(2.7, (r, T, a) => {
      const t = r.t, g = a.t, n = (t - .1) / .5, u = n - Math.floor(n), i = Math.floor(n), on = n >= 0 && i < 4; if (on) { g.o = .06 + .98 * Math.sin(Math.PI * u); g.v = 0; g.gap = 0; T.y = g.f ? 0 : -(40 + i * 16) * hop(u, .22, .7); T.sy = -.08 * env(u, 0, .06, .1, .26) - .09 * env(u, .9, .95, .97, 1); T.r = (i % 2 ? .035 : -.035) * hop(u, .22, .7); } if (i !== r.k && on) { r.k = i; snd(a, 'creak', .22, 1.5); snd(a, 'flap', .5, .7); if (i) { snd(a, 'thud', .5, .8); FX.dust(a.x - 110, a.y, 1); FX.dust(a.x + 110, a.y, 1); W.shake(a.z < 1 ? 0 : 3); for (const f of crew(a.x, 1000)) { if (!f.slot) jog(f, .8); f.shut = .2; } } } if (r.at(.2)) { lip(a.q, 'mo_o', 1.4, .8); for (const f of crew(a.x, 1100)) eye(f, a.x, 300, 1.6); }
      if (r.at(2.1)) { snd(a, 'thud', .7, .7); W.shake(a.z < 1 ? 0 : 5); FX.dust(a.x - 110, a.y, 1.3); FX.dust(a.x + 110, a.y, 1.3); dizzy(a.q, .9); for (const f of crew(a.x, 1000).slice(0, 2)) ha(f, .2, true); } T.sy -= .12 * env(t, 2.08, 2.13, 2.15, 2.4);
    }, { rate: 44, loud: 1 }),
    // 양말 모자 퉤: 덜컹덜컹하다가 문이 벌컥, 양말이나 모자가 날아가 친구 머리에 쏙
    act(2.3, (r, T, a) => {
      const t = r.t, g = a.t; T.r = .03 * Math.sin(t * 34) * env(t, .02, .1, .6, .7); T.f = .10 * env(t, .1, .6, .7, .76); T.sy = -.05 * env(t, .3, .6, .7, .74) + .05 * env(t, .74, .8, .9, 1.2); T.b = .05 * env(t, .74, .8, .95, 1.3); if (t > .02 && t < .72) { g.o = Math.max(0, .09 * Math.sin(t * 40)); g.v = 0; } if (t > .74 && t < 1.5) { g.o = a.z < 1 ? .42 : .9; g.v = 0; } if (r.at(.02) || r.at(.32)) snd(a, 'tumble', .4, r.t < .2 ? 1.1 : .9); if (r.at(1.5)) { snd(a, 'doorclose', .4, 1.1); grin(a.q, .9); }
      if (!r.at(.76)) return; snd(a, 'spit', .6, .8); snd(a, 'dooropen', .4, 1.2); lip(a.q, 'mo_o', .6, .9); for (let i = 0; i < 6; i++) puff(a.x + rnd(-60, 60), a.y - 240, rnd(-420, -60), rnd(-160, 60), 70); const f = crew(a.x, 900).find(f => f.headY > 120 && !f.stick.some(k => k.wear)), n = pick(Object.keys(WEAR).filter(n => !garbs.some(q => q.n === n))) || 'sock', c = W.add(new Garb(n, a.x, a.y - 200, { lane: 752 }), B()), D = .85; if (f) { c.pal = f; c.vx = (f.s.cx - a.x) / D; c.vy = (f.headY + 20 - (a.y - 200)) / D - 1250 * D; eye(f, a.x, 380, .8); } else { c.vx = -rnd(120, 420); c.vy = -760; } c.vr = rnd(-7, 7); c.z = 2000;
    }, { rate: 34, ok: () => garbs.length < 3 }),
    // 똑똑똑: 안에서 문을 두드리는 소리. 문이 배시시 열렸다 닫혔다 하다가 활짝, 누가 나왔을까
    act(2.6, (r, T, a) => {
      const t = r.t, g = a.t, p = B(); if (r.at(0)) { const c = p.def.stranger(p); if (c && !g.f && g.o < .03) { r.pal = c; c.act = null; c.s.stand(p.X(1172), 600); c.syncXY(); c.put(p.robeS); g.dress(c); c.hide = true; g.o = g.v = g.was = g.to = 0; } } if (t > 1.5 && !g.f) { g.o = Math.max(g.o, .92 * smooth(1.5, 1.62, t)); g.v = 0; } for (const s of [.15, .38, .61]) if (r.at(s)) { snd(a, 'wood', .6, .75); snd(a, 'tok', .4, .8); r.b = s; FX.ring(a.x, a.y - 230, 150, [1, .9, .95], .25, .6); for (const f of crew(a.x, 1100)) eye(f, a.x, 440, 1.4); } const k = r.b === undefined ? 0 : Math.exp(-(t - r.b) * 13); T.sx = .035 * k; T.x = 7 * k * (r.b === .38 ? -1 : 1); if (t < .8) { g.o = Math.max(.0, .10 * k); g.v = 0; } if (t > .85 && t < 1.5) { g.o = .20 * Math.abs(Math.sin((t - .85) * 7.2)); g.v = 0; } if (r.at(.7)) lip(a.q, 'mo_o', .5, .7); if (r.at(.86)) { snd(a, 'creak', .3, 1.2); snd(a, 'giggle', .3, 1.2, .2); }
      T.sy = .06 * env(t, 1.5, 1.58, 1.7, 2) - .05 * env(t, 1.35, 1.46, 1.48, 1.55); if (!r.at(1.5)) return; if (r.pal && g.f === r.pal) { g.was = 0; g.swing(1); } else { snd(a, 'dooropen', .5, 1.1); snd(a, 'tada', .4); FX.confetti(a.x, a.y - 260, 18); for (let i = 0; i < 9; i++) FX.add({ k: i % 3 ? K.heart : K.petal, x: a.x + rnd(-60, 60), y: a.y - rnd(120, 300), vx: rnd(-300, 60), vy: rnd(-260, -60), g: -20, dr: 1, s0: 16, s1: rnd(26, 44), life: rnd(1.4, 2.2), c: pick([[1, .5, .66], [1, .78, .85], [1, .85, .5]]), wob: 34, vr: rnd(-2, 2) }); } grin(a.q, 1); for (const f of crew(a.x, 1100)) { jog(f, .8); ha(f, rnd(.2, .5)); }
    }, { loud: 1, rate: 34, ok: (t, q, p, a) => !a.t.f }),
    // 흡 꿀꺽 끄억 퉤: 바닥의 물건을 빨아들였다가 돌려줘요
    act(3.1, (r, T, a) => {
      const t = r.t, g = a.t, o = a.eat; T.sy = .05 * env(t, .05, .2, .7, .8) - .08 * env(t, .86, .92, .95, 1.1); T.f = -.06 * env(t, .05, .2, .7, .8) + .13 * env(t, .92, 1.05, 2.1, 2.3) * (1 + .3 * Math.sin(t * 19)); T.b = -.05 * env(t, 2.2, 2.3, 2.35, 2.42) + .06 * env(t, 2.4, 2.46, 2.6, 2.9); g.v = 0; if (t < .82) g.o = .92 * smooth(.02, .2, t); else if (t < 2.4) g.o = Math.max(0, .92 * (1 - smooth(.82, .92, t)) + .10 * Math.max(0, Math.sin((t - 1.1) * 15)) * env(t, 1.1, 1.15, 1.8, 1.9)); else if (t < 2.8) g.o = .95;
      if (r.at(.03)) { snd(a, 'dooropen', .4, 1.3); snd(a, 'whoosh', .5, .6); lip(a.q, 'mo_o', .8, .9); } if (r.at(0) && o) { r.x = o.x; r.y = o.y; o.fixed = true; o.leave && o.slot && o.leave(); } if (o && !o.dead && t < .82 && !o.held && !o.ptr) { const k = smooth(.16, .8, t); o.x = lerp(r.x, a.x, k); o.y = lerp(r.y, a.y - 170, k) - 90 * Math.sin(Math.PI * k); o.rot += 9 * W.dt; o.k = 1 - .45 * k; o.z = 2000; if (chance(.5)) puff(lerp(o.x, a.x, .2) + rnd(-90, 20), o.y + rnd(-60, 60), 380 * Math.sign(a.x - o.x), rnd(-80, 0), 34); } else if (o && (o.held || o.ptr)) { o.fixed = false; a.eat = null; }
      if (r.at(.84)) { snd(a, 'doorclose', .6, 1); snd(a, 'gulp', .5, .7, .15); W.shake(a.z < 1 ? 0 : 2); if (a.eat) { a.eat.hide = true; a.eat.rot = 0; } } if (r.at(1.2) || r.at(1.6)) snd(a, 'munch', .4, .7); if (r.at(2.3)) snd(a, 'burp', .5, .7); if (r.at(2.42)) { lip(a.q, 'mo_o', .6, .9); snd(a, 'spit', .5, .8); r.end(r, a); for (let i = 0; i < 6; i++) puff(a.x + rnd(-60, 60), a.y - 200, rnd(-420, 0), rnd(-160, 60), 70); for (const f of crew(a.x, 1100)) ha(f, rnd(.1, .4), true); } if (r.at(2.8)) { grin(a.q, .9); snd(a, 'doorclose', .3, 1.2); }
    }, { loud: 1, rate: 34, ok: (t, q, p, a) => !t.f && !!(a.eat = loose(a)), end: (r, a) => { const o = a.eat; a.eat = null; if (o && !o.held && !o.ptr) spitOut(o, o.hide ? a.x : o.x, o.hide ? a.y - 180 : o.y, o.hide ? -rnd(220, 520) : 0, o.hide ? -820 : 0); } }),
  ],
});

// ---- 장난감 상자 ---- 별이 코. 닫혀 있으면 뚜껑에 얼굴, 열리면 눈이 뚜껑 테로 올라가고 벌어진 속이 커다란 입이 돼요
class Spring extends Fly { draw(R) { const n = 17, x0 = this.x0, y0 = this.y0, x1 = this.x, y1 = this.y + this.h * .30 * this.k; for (let i = 0; i < n; i++) { const u = i / (n - 1), s = i === 0 || i === n - 1 ? 0 : i % 2 ? 1 : -1; SP[i * 2] = lerp(x0, x1, u) + s * 17; SP[i * 2 + 1] = lerp(y0, y1, u); } R.line(SP, n, 11, SPC[0]); R.line(SP, n, 6, SPC[1]); super.draw(R); } }
class Tongue extends Fly { constructor(o) { super({ tx: FX.tex, ...o }); this.tx = FX.tex; } draw(R) { const n = this.n || 0; if (n < .02) return; const N = 17, X = lerp(this.x0, this.x1, n), Y = lerp(this.y0, this.y1, n); for (let i = 0; i < N; i++) { const u = i / (N - 1); SP[i * 2] = lerp(this.x0, X, u); SP[i * 2 + 1] = lerp(this.y0, Y, u) - this.arc * n * Math.sin(Math.PI * u) * (1 - .35 * u); } R.line(SP, N, 40, TNG[0], 30); R.line(SP, N, 28, TNG[1], 20); FX.icon(K.ball, X, Y, 68, [1, .50, .60]); } }
const TNG = [col(.86, .30, .42), col(1, .54, .64)], SP = new Float32Array(34), SPC = [col(.50, .42, .58), col(.86, .84, .92)];
live('box', {
  draws: ['draw'], w: 212, h: 182, n: 6, m: 8, gap: 26, face: { at: [.5, .17], w: 88, my: .60, mw: .56, low: .9 }, own(q, t, a, u, v) { if (v < .4) q.y -= 75 * a.op; turn(q, a, 2 - t.k, t.k, 0); if (t.shk > 0) q.x += Math.sin(W.t * 55) * 5; },
  on(a, t) { a.vis = t.open; a.op = t.open ? 1 : 0; const f = t.draw; a.keep('draw', (R, x) => { const o = t.open; t.open = a.vis; f(R, x); t.open = o; }); },
  tick(a, t, dt) { if (!a.run || a.run.t < 0 || !a.run.chew) a.vis = t.open; a.op += ((a.vis ? 1 : 0) - a.op) * Math.min(1, dt * 24); },
  acts: [
    // 냠냠 쩝쩝: 뚜껑을 입처럼 딱딱딱 씹다가 꿀꺽, 끄억 하면 비눗방울이 뽀글뽀글
    act(2.9, (r, T, a) => {
      const t = r.t; r.chew = t < 1.98; const n = t / .13 | 0; if (t < 1.24) { a.vis = n % 2 === 0; T.sy = a.vis ? .09 : -.13; T.sx = a.vis ? -.04 : .06; if (n !== r.k) { r.k = n; if (n % 2) { snd(a, 'wood', .45, 1.2 + rnd(-.1, .1)); snd(a, 'munch', .25, .8); FX.crumbs(a.x + rnd(-50, 50), a.y - 120, 4, pick([[1, .8, .3], [1, .5, .6], [.5, .8, 1]])); } } } else if (t < 1.98) { a.vis = false; T.f = .16 * env(t, 1.26, 1.45, 1.8, 1.95); T.sy = -.10 * env(t, 1.26, 1.34, 1.4, 1.6) + .12 * env(t, 1.6, 1.9, 1.94, 1.98); } T.r = .035 * Math.sin(t * 24) * (t < 1.24 ? 1 : 0);
      if (r.at(1.28)) snd(a, 'gulp', .5, .8); if (r.at(1.98)) { hush(() => a.t.lid(true)); snd(a, 'burp', .6, .75); W.shake(a.z < 1 ? 0 : 3); for (let i = 0; i < (a.z < 1 ? 3 : 6); i++) W.after(i * .09, () => W.add(new Bubble(a.x + rnd(-50, 50), a.y - 130, rnd(17, 34), rnd(-130, 130), rnd(-240, -130)), B()), a.t); for (const f of crew(a.x, 1100)) { eye(f, a.x, 460, 1.3); ha(f, rnd(.1, .4), true); } } T.sy += .10 * env(t, 1.98, 2.04, 2.1, 2.4);
    }, { rate: 50, ok: (t) => !t.f }),
    // 개구리 혀: 뚜껑이 쩍 벌어지며 긴 혀가 휙! 친구 볼에 철썩 붙었다가 뽁
    act(2.3, (r, T, a) => {
      const t = r.t, f = a.pal; r.chew = t < 1.9; a.vis = t > .14 && t < 1.36 || t > 1.5 && t < 1.62 || t > 1.76; T.sy = -.18 * env(t, 0, .1, .12, .17) + .15 * env(t, .14, .2, 1.1, 1.3) - .14 * env(t, 1.34, 1.4, 1.44, 1.52) - .1 * env(t, 1.6, 1.66, 1.68, 1.78); if (f.dead || f.mode === 'held') { if (r.tg) r.tg.off = 1; a.halt(); return; } const d = Math.sign(f.s.cx - a.x) || -1; T.r = d * (.09 * env(t, .16, .24, .3, .5) + .05 * env(t, .5, .7, 1.1, 1.2));
      if (r.at(.14)) { snd(a, 'lidopen', .3, 1.4); snd(a, 'slurp', .55, 1.3); r.P = {}; eye(f, a.x, a.y - 150, 1.2); r.tg = W.add(new Tongue({ x: a.x, y: a.y, z: Math.max(707.3, f.z + 2), go: g => { if (a.run !== r || g.off) return false; const s = r.t, m = f.pt('m', r.P); g.n = smooth(.14, .32, s) * (1 - smooth(1.16, 1.34, s)); g.x0 = a.x + a.C.x; g.y0 = a.y - 132; g.x1 = m.x - d * f.w * .30; g.y1 = m.y - f.h * .04 + 5 * Math.sin(s * 30); g.arc = 150 * (1 - .75 * smooth(.3, .5, s)); return s < 1.4; } }), B()); }
      if (r.at(.32)) { snd(a, 'splat', .35, 1.5); f.s.poke(r.P.x - d * f.w * .30, r.P.y, 520); f.s.squash(200); f.shut = .5; f.gape(.7, 1.3); FX.burst(K.drop, r.P.x - d * f.w * .3, r.P.y, 7, { sp: 260, s: 12, s1: 4, g: 700, life: .45, c: [.85, .95, 1] }); } for (const s of [.5, .68, .86, 1.02]) if (r.at(s)) f.s.wobble(-d * 260); if (r.at(1.16)) { snd(a, 'pop', .5, .8); f.s.wobble(d * 620); FX.hearts(f.s.cx, f.headY, 3); if (awk(f)) { f.tickle(); } } if (r.at(1.4) || r.at(1.64)) { snd(a, 'wood', .4, 1.2); snd(a, 'munch', .3, .9); } if (r.at(1.8)) grin(a.q, .9);
    }, { rate: 50, ok: (t, q, p, a) => !t.f && !!(a.pal = crew(t.x, 900).find(f => Math.abs(f.s.cx - t.x) > 130)) }),
    // 깜짝 스프링: 닫힌 채 부들부들 떨다가 뿅! 곰인형이 용수철에 매달려 띠용띠용
    act(3, (r, T, a) => {
      const t = r.t; r.chew = t < .62; if (t < .62) { a.vis = false; T.x = 4 * Math.sin(t * 60); T.sy = -.16 * smooth(.1, .55, t); T.sx = .08 * smooth(.1, .55, t); } if (r.at(.05) || r.at(.3)) snd(a, 'tumble', .35, 1.2); T.sy += .16 * env(t, .62, .68, .72, 1); if (r.at(2.5)) { snd(a, 'tumble', .3, 1.1); T.sy = -.1; } if (!r.at(.62)) return;
      a.t.lid(true); snd(a, 'boing', .55, .9); snd(a, 'ah', .4, 1.2); FX.stars(a.x, a.y - 230, 10); FX.ring(a.x, a.y - 220, 260, [1, .95, .6], .4, .8); const z = a.z, y0 = a.y - 118; let y = 0, v = 0, w = 0, wv = 7; r.sp = W.add(new Spring({ art: 'teddy', w: 104, h: 118, x: a.x, y: y0, x0: a.x, y0, z: 707.3, k: .4, go: (s, dt) => { const out = a.run === r && r.t < 2.45, H = out ? 215 * (z < 1 ? .7 : 1) : -30; v += ((H - y) * 95 - v * 3.1) * dt; y += v * dt; wv += (-w * 60 - wv * 1.3) * dt; w += wv * dt; s.k += ((out ? 1 : .5) - s.k) * Math.min(1, dt * 12); s.x = a.x + Math.sin(w) * y * .55; s.y = y0 - y; s.rot = w * 1.1; return out || y > 6; } }), B()); for (const f of crew(a.x, 1100)) { eye(f, a.x, 380, 1.5); f.shut = .15; f.gape(.5, 1.6); jog(f, 1.1); ha(f, rnd(.35, .7), true); }
    }, { loud: 1, rate: 40, ok: t => !t.f && !toysOut('teddy').length }),
    // 폴짝폴짝 캥거루: 상자가 바닥을 콩콩 뛰어 한 바퀴 다녀와요. 속에서 장난감이 달그락
    act(3, (r, T, a) => {
      const t = r.t, n = (t - .06) / .46, i = Math.floor(n), u = n - i, on = n >= 0 && i < 6, X = [0, -78, -150, -60, 40, 90, 0]; if (on) { T.x = lerp(X[i], X[i + 1], smooth(.16, .86, u)); T.y = -86 * hop(u, .16, .7); T.sy = -.17 * env(u, 0, .06, .1, .2) + .10 * hop(u, .2, .5) - .16 * env(u, .84, .9, .94, 1); T.r = .13 * Math.sign(X[i + 1] - X[i]) * hop(u, .16, .7); T.p = 1; } if (i !== r.k && i >= 0 && i < 7) { r.k = i; if (i) { snd(a, 'thud', .5, 1.2); snd(a, 'tumble', .3, 1.3); FX.dust(a.x + a.C.x, a.y, 1); W.shake(a.z < 1 ? 0 : 2); for (const o of W.things) if (o instanceof Item && o.on && !o.held && !o.slot && !o.fixed && !o.to && Math.abs(o.x - a.x - a.C.x) < 330) { o.vy = -rnd(160, 300); o.on = false; o.sleep = 0; } for (const f of crew(a.x, 700)) if (!f.slot && chance(.6)) jog(f, .6); } if (i < 6) snd(a, 'boing', .16, 1.3); if (i === 6) { grin(a.q, 1); dizzy(a.q, .5); } }
    }, { loud: 1, rate: 44, ok: t => !t.f }),
  ],
});
// 상자를 톡톡톡 할 때 막 튀어나오는 장난감이 손가락 앞을 지나가면, 그 톡도 상자를 두드린 것으로 쳐요
W.on('tap', (t, p) => { const b = B() && B().box, q = b && b.wk; if (q && !q.on && t !== b && t.kind === 'toy' && W.t - t.born < 1.2 && W.t - q.at < 1.2 && !b.f && b.hit(p.x, p.y)) W.emit('tap', b, p); });

// ---- 베개 ---- 들고 다닐 수 있는 물건이라 엔진 말고 제 몸(w, h)을 그대로 부풀리고 눌러요
const PIL = { draws: [], w: 116, h: 112, tick(a, t) { t.w = 116 * (1 + a.C.sx); t.h = 112 * (1 + a.C.sy); }, off(a, t) { t.w = 116; t.h = 112; } }, plume = (x, y, n, sp, a = -1.6, wd = 6.3) => { for (let i = 0; i < n; i++) { const b = a + rnd(-wd, wd) / 2, v = rnd(.4, 1.1) * sp; FX.add({ k: K.feather, x: x + rnd(-24, 24), y: y + rnd(-18, 18), vx: Math.cos(b) * v, vy: Math.sin(b) * v, g: 62, dr: 1.7, wob: rnd(22, 48), s0: rnd(34, 56), s1: 38, life: rnd(3.4, 5.6), vr: rnd(-1.6, 1.6), rot: rnd(6), c: pick([[1, 1, 1], [1, .95, 1], [.93, .90, 1]]), wind: 1, fout: .18, floor: rnd(706, 776) }); } };
const drop1 = t => { t.fixed = false; t.on = false; t.sleep = 0; t.rest = null; t.lane = W.laneFor(t.x, 0, null); }, mine = t => !t.held && !t.ptr && !t.up && !t.gl && !t.hide;
wakes('pillow', {
  at: [.5, .40], w: 62, my: .46, mw: .6, low: 1.3, no: NOP, acts: [
    // 깃털 재채기: 흐읍 흐읍 부풀었다가 에취! 깃털이 온 방에 폴폴 내려앉고 친구도 따라 에취
    act(2.6, (r, T, a) => {
      const t = r.t, k = a.t; T.sx = .20 * env(t, 0, .22, .26, .36) + .46 * env(t, .32, .6, .7, .76) + .34 * env(t, .74, .78, .84, 1.05); T.sy = .24 * env(t, 0, .22, .26, .36) + .54 * env(t, .32, .6, .7, .76) - .52 * env(t, .74, .78, .84, 1.05) + .16 * env(t, 1.02, 1.1, 1.14, 1.4); if (r.at(.02)) { snd(a, 'ah', .35, 1.3); lip(a.q, 'mo_o', .7, .7); } if (r.at(.34)) snd(a, 'ah', .45, 1.5); if (r.at(1.05)) snd(a, 'poof', .3, 1.4); if (!r.at(.74)) return;
      const y = k.y - 50, d = k.x > W.cam.x + W.vw / 2 ? -1 : 1; snd(a, 'sneeze', .6, 1.3); snd(a, 'poof', .5, 1.1); blink(a.q, .4); plume(k.x, y, a.z < 1 ? 7 : 26, a.z < 1 ? 220 : 620, d > 0 ? -.5 : -2.6, 2.4); puff(k.x, y, d * 300, 0, 110); if (mine(k) && !k.slot) { k.vx = -d * 300; k.vy = -300; k.on = false; k.sleep = 0; } const L = crew(k.x, 800); if (L[0] && !calm()) W.after(.8, () => { if (awk(L[0])) L[0].sneeze(); }, L[0]); for (const f of L) { f.s.wobble(d * 380); f.shut = .4; } if (L[1]) ha(L[1], 1.4, true);
    }, { rig: PIL, rate: 34 }),
    // 풍선 뿌우우: 빵빵하게 부풀었다가 바람이 빠지며 온 방을 휘젓고 털썩
    act(3.5, (r, T, a, dt) => {
      const t = r.t, k = a.t; if (k.held || k.ptr) { r.lost = 1; a.halt(); return; } T.sx = .72 * smooth(0, .62, t) * (1 - smooth(.8, 2.55, t)) - .30 * env(t, 2.1, 2.5, 2.7, 2.9) + .22 * env(t, 2.7, 2.78, 2.84, 3.1); T.sy = .72 * smooth(0, .62, t) * (1 - smooth(.8, 2.55, t)) - .26 * env(t, 2.1, 2.5, 2.6, 2.7) - .5 * env(t, 2.64, 2.72, 2.8, 2.98) + .2 * env(t, 2.95, 3.03, 3.08, 3.3); if (t < .62) S.keep('pil', 'stretchL', a.z < 1 ? .07 : .28, .7 + t, k.x); if (r.at(0)) { if (k.slot) k.leave(); k.fixed = true; r.x = k.x; r.y = k.y; r.h = -1.57; r.v = 0; k.z = 2940; } if (t < .78) { k.x = r.x + 3 * Math.sin(t * 50) * smooth(.4, .7, t); k.y = r.y - 60 * smooth(.1, .7, t); return; }
      if (r.at(.78)) { snd(a, 'fart', .5, 1.5); lip(a.q, 'mo_o', 1.6, .8); for (const f of crew(k.x, 1200)) { f.lookAt = k; W.after(1.8, () => { if (f.lookAt === k) f.lookAt = null; }, f); } } if (r.at(1.3)) snd(a, 'fart', .45, 1.9); if (r.at(1.85)) snd(a, 'fart', .35, 2.4); if (t < 2.55) { const c = W.cam.x, L = c + 150, R = c + W.vw - 150, q = k.y - k.h / 2; r.v = 980 * (1 - smooth(2, 2.55, t)) * a.z + 120; r.h += (6.5 * Math.sin(t * 5.2) + 3) * dt; let vx = Math.cos(r.h), vy = Math.sin(r.h); if (k.x < L && vx < 0 || k.x > R && vx > 0) { vx = -vx; r.h = Math.atan2(vy, vx); } if (q < 120 && vy < 0 || q > 600 && vy > 0) { vy = -vy; r.h = Math.atan2(vy, vx); } k.x += vx * r.v * dt; k.y += vy * r.v * dt; k.rot = Math.sin(r.h) * .5 + .25 * Math.sin(t * 40); if (chance(.7)) puff(k.x - vx * 50, k.y - 50 - vy * 50, -vx * 260, -vy * 260, 40); if (chance(.12)) plume(k.x, k.y - 50, 1, 90); return; }
      if (r.at(2.55)) { k.rot = 0; k.vx = k.vy = 0; drop1(k); snd(a, 'flop', .5, 1); } if (r.at(3)) { snd(a, 'poof', .3, 1.4); dizzy(a.q, .8); for (const f of crew(k.x, 1200).slice(0, 3)) ha(f, rnd(0, .3), true); }
    }, { rig: PIL, loud: 1, rate: 34, ok: mine, end: (r, a) => { const k = a.t; if (!r.lost && k.fixed) { k.rot = 0; drop1(k); } else k.fixed = false; } }),
    // 엉덩이 밑에 쏙: 데굴데굴 굴러가 친구 밑으로 파고들어 방석이 됐다가 뽕! 튕겨 올려요
    act(3.1, (r, T, a, dt) => {
      const t = r.t, k = a.t, f = a.pal; if (k.held || k.ptr || f.dead || f.mode !== 'free' || f.ptr) { r.lost = 1; a.halt(); return; } if (r.at(0)) { if (k.slot) k.leave(); k.fixed = true; r.x = k.x; r.y = k.y; r.w = Math.sign(f.s.cx - k.x) || 1; f.calm = W.t + 4; f.act = null; snd(a, 'cloth', .4, 1); } const u = clamp(t / .85, 0, 1), Y = f.lane + 4; if (u < 1) { const q = u * u * (3 - 2 * u); k.x = lerp(r.x, f.s.cx, q); k.y = lerp(r.y, Y, Math.min(1, u * 1.6)) - 34 * Math.abs(Math.sin(u * 9)) * (1 - u); k.rot = r.w * q * TAU * Math.max(1, Math.round(Math.abs(f.s.cx - r.x) / 330)); k.z = f.z + .6; if ((u * 6 | 0) !== r.k) { r.k = u * 6 | 0; snd(a, 'flop', .28, 1.3); } }
      if (r.at(.72)) f.hop(0, 1.5); if (r.at(.86)) { k.rot = 0; k.x = f.s.cx; k.y = Y; k.z = f.z + .6; r.top = W.top({ x0: k.x - 60, x1: k.x + 60, y: Y - 46, z: f.z, tol: 40, no: q => q !== f }); } T.sx = .40 * env(t, 1.0, 1.1, 1.95, 2.0); T.sy = -.46 * env(t, 1.0, 1.1, 1.95, 2.0) + .34 * env(t, 1.98, 2.06, 2.14, 2.5); if (r.at(1.05)) { snd(a, 'flop', .6, .8); plume(k.x - 78, k.y - 24, 3, 260, -2.7, 1); plume(k.x + 78, k.y - 24, 3, 260, -.45, 1); f.shut = .5; f.gape(.6, 1.4); blink(a.q, .5); ha(f, .25); } if (r.at(1.5)) snd(a, 'giggle', .3, 1.4);
      if (r.at(1.98)) { if (r.top) W.untop(r.top); r.top = null; snd(a, 'poof', .5, 1.2); snd(a, 'boing', .3, 1.2); plume(k.x, k.y - 40, 6, 420); f.s.push(0, -980); f.gape(.7, 1.6); ha(f, .2, true); FX.stars(k.x, k.y - 80, 7); grin(a.q, 1); } if (r.at(2.15)) { k.vx = -r.w * 330; k.vy = -420; drop1(k); }
    }, { rig: PIL, rate: 38, ok: (t, q, p, a) => mine(t) && !!(a.pal = crew(t.x, 760).find(f => f.mode === 'free' && !f.busy && f.y > 690)), end: (r, a) => { if (r.top) W.untop(r.top); const k = a.t; if (k.fixed) { k.rot = 0; if (r.lost) k.fixed = false; else drop1(k); } } }),
    // 돌격 베개싸움: 뒤로 웅크렸다가 스스로 휙! 친구에게 퍽. 맞은 친구가 되던지는 것은 원래 베개싸움 그대로
    act(1.6, (r, T, a) => {
      const t = r.t, k = a.t, f = a.pal; if (k.held || k.ptr || f.dead || f.mode === 'held') { r.lost = 1; a.halt(); return; } if (r.at(0)) { if (k.slot) k.leave(); k.fixed = true; r.x = k.x; r.y = k.y; r.w = Math.sign(f.s.cx - k.x) || 1; f.lookAt = k; W.after(1.1, () => { if (f.lookAt === k) f.lookAt = null; }, f); } T.sx = .26 * env(t, 0, .2, .28, .36) - .12 * env(t, .34, .4, .7, .8); T.sy = -.34 * env(t, 0, .2, .28, .36) + .22 * env(t, .34, .4, .7, .8); if (r.at(.04)) { snd(a, 'windup', .3, 1.3); grin(a.q, .3); } if (r.gone) return;
      if (t < .34) { const q = smooth(0, .28, t); k.x = r.x - r.w * 46 * q; k.rot = -r.w * .4 * q; return; } if (r.at(.34)) { snd(a, 'whoosh', .4, 1.1); lip(a.q, 'mo_teeth', .5, .8); } const D = clamp(Math.abs(f.s.cx - r.x) / 1500, .26, .5), u = Math.min(1, (t - .34) / D); k.x = lerp(r.x - r.w * 46, f.s.cx - r.w * f.w * .2, u); k.y = lerp(r.y, f.s.cy + 46, u) - 130 * 4 * u * (1 - u) * (1 - .4 * u); k.rot = r.w * (-.4 + (TAU + .4) * u); k.z = 2000; if (u < .94) return;
      r.gone = 1; k.rot = 0; k.fixed = false; k.on = false; k.rest = null; k.sleep = 0; k.cool = 0; k.by = null; k.vx = r.w * 880; k.vy = 60; k.vr = r.w * 5; k.lane = Math.max(f.lane || 740, 730); plume(k.x, k.y - 40, 6, 420);
    }, { rig: PIL, loud: 1, rate: 40, ok: (t, q, p, a) => mine(t) && t.hp > 1 && !!(a.pal = crew(t.x, 1000).find(f => Math.abs(f.s.cx - t.x) > 150 && !f.glass)), end: (r, a) => { const k = a.t; if (!r.gone) { if (r.lost) k.fixed = false; else drop1(k); } } }),
    // 드르렁 깃털: 납작 엎드려 코를 골면 깃털 하나가 숨에 오르락내리락, 코에 앉으면 에취
    act(3.4, (r, T, a) => {
      const t = r.t, k = a.t, q = env(t, .1, .75, .85, 1.3) + env(t, 1.4, 2.05, 2.15, 2.6); T.sx = .10 + .06 * q; T.sy = -.24 + .40 * q; if (t > 2.75) T.sx = T.sy = 0; if (t < 2.7) blink(a.q, .12); if (r.at(.1) || r.at(1.4)) snd(a, 'snore', .4, 1.4); if (r.at(.85) || r.at(2.15)) { snd(a, 'blow', .2, 1.3); FX.add({ k: K.zzz, x: k.x + 40, y: k.y - 100, vx: 22, vy: -56, s0: 14, s1: 44, life: 1.7, c: [.80, .74, 1], wob: 12, fout: .4 }); }
      if (r.at(0)) { r.fl = fly({ tx: FX.tex, uv: [3 / 8 + .001, 3 / 8 + .001, 4 / 8 - .001, 4 / 8 - .001], w: 80, h: 80, x: k.x, y: k.y - 170, k: .2, go: s => { if (a.run !== r || r.t > 2.8) return false; const m = a.q.m || k, my = m === k ? k.y - 50 : m.y - m.h; s.k = Math.min(1, s.k + .1); s.x = k.x + Math.sin(r.t * 2.4) * 22; s.y = my - 6 - (r.t < 2.6 ? 20 + 120 * (1 - (env(r.t, .1, .75, .85, 1.3) + env(r.t, 1.4, 2.05, 2.15, 2.6))) : 0); s.rot = Math.sin(r.t * 3) * .5; } }); } if (r.at(2.72)) { snd(a, 'sneeze', .4, 1.6); plume(k.x, k.y - 60, 4, 260); a.t.kv += 6; for (const f of crew(k.x, 700).slice(0, 1)) ha(f, .2); }
    }, { rig: PIL, rate: 16 }),
    ...hushed(PIL),
  ],
});

// 침실: 이불 까꿍, 토닥토닥 자장가, 통통 침대. 불을 끄면 천장에 별이 흐르고 자는 친구 위에는 꿈 방울이 떠요.
//  왼쪽: 협탁 등, 침대(친구 셋)와 이불, 창문과 커튼 / 가운데: 선반(따르릉 시계, 태엽 오르골), 장난감 상자 / 오른쪽: 옷장, 블록 놀이 자리
import { W, Thing, Prop, Item, clamp, lerp, rnd, pick, chance, smooth, G } from '../core/world.js';
import { FX, K } from '../core/fx.js';
import { S, Music } from '../core/sound.js';
import { V, J } from '../core/voice.js';
import { Sky } from '../core/sky.js';
import { col } from '../core/gl.js';
import { Dir } from '../director.js';
import { roomInit, roomUpdate, roomBack, wallEdge, lampLight } from './room.js';
import { TOYS, warmToy, makeToy, toysTick, saveToys, loadToys, toysOut } from '../toys.js';
import { makeFood, NAMES } from '../foods.js';

const BX = 190, BW = 660, BK = BW / 1300, BB = 716, BT = BB - 633 * BK, MY = BT + 372 * BK;   // 침대: 왼쪽, 폭, 배율, 바닥, 머리판 위, 매트리스 앞 모서리
const SEAT = [334, 502, 668], SY = 594;                                                      // 친구 자리 셋과 앉는 높이
const QX = 234, QW = 572, QH = QW * .539, NX = 34, NY = 11, FLAT = 546, HEM = 690;            // 이불: 왼쪽, 폭, 다 편 길이, 칸 수, 빈 침대에서 윗단·아랫단
const LX = 118, WX = 450, WW = 230, WY = 20, SHY = 300, CLX = 742, MBX = 896;                 // 협탁 등, 창문, 선반 높이, 시계, 오르골
const TBX = 956, TBY = 714, RBX = 1172, RBY = 672, RW = 310, RS = RW / 654, RH = 1000 * RS;   // 장난감 상자, 옷장(배율)
const LEAN = [-.20, -.15, -.10], P1 = {}, P2 = {}, P3 = {}, TAU = Math.PI * 2;

// 옛날 자장가(모두 저작권이 끝난 노래): [음, 박, 음, 박 …] 브람스 자장가 / 작은 별 / 달빛 아래서
const SONGS = [
  [64, .5, 64, .5, 67, 1.5, 64, .5, 64, 1, 67, 2, 64, .5, 67, .5, 72, 1, 71, 1.5, 69, .5, 69, 1, 67, 1, 62, .5, 64, .5, 65, 1, 62, 1, 62, .5, 64, .5, 65, 2, 62, .5, 65, .5, 71, .5, 69, .5, 67, 1, 71, 1, 72, 2, 60, .5, 60, .5, 72, 2, 69, .5, 65, .5, 67, 2, 64, .5, 60, .5, 65, 1, 67, 1, 69, 1, 67, 2, 60, .5, 60, .5, 72, 2, 69, .5, 65, .5, 67, 2, 64, .5, 60, .5, 65, 1, 64, 1, 62, 1, 60, 3],
  [60, 1, 60, 1, 67, 1, 67, 1, 69, 1, 69, 1, 67, 2, 65, 1, 65, 1, 64, 1, 64, 1, 62, 1, 62, 1, 60, 2, 67, 1, 67, 1, 65, 1, 65, 1, 64, 1, 64, 1, 62, 2, 67, 1, 67, 1, 65, 1, 65, 1, 64, 1, 64, 1, 62, 2],
  [67, 1, 67, 1, 67, 1, 69, 1, 71, 2, 69, 2, 67, 1, 71, 1, 69, 1, 69, 1, 67, 3],
];
const hz = m => 440 * 2 ** ((m - 69) / 12);
// 벽의 별: 높은 곳일수록 높은 소리
const twinkle = (x, y, v) => S.play('star', { x, v, p: 2 ** ((PENTA[clamp((620 - y) / 60 | 0, 0, 9)] - 71) / 12), rnd: 0, gap: .05 });
// 콧노래 한 음: 부드럽게 열리는 둥근 소리(떨림 조금)
const HUM = [[1, 1, 'sine'], [2, .20, 'triangle'], [.5, .28, 'sine']];
function hum(m, len = 1.1, v = .17) {
  const c = S.ctx; if (!S.ok || !c || !S.bus) return; const t = c.currentTime, f = hz(m), g = c.createGain(), b = c.createOscillator(), bg = c.createGain(); b.frequency.value = 5; bg.gain.value = f * .005; b.connect(bg); b.start(t); b.stop(t + len + .1);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .06); g.gain.setValueAtTime(v, t + len * .3); g.gain.exponentialRampToValueAtTime(.0008, t + len);
  for (const [k, a, ty] of HUM) { const o = c.createOscillator(), q = c.createGain(); o.type = ty; o.frequency.value = f * k; bg.connect(o.frequency); q.gain.value = a; o.connect(q); q.connect(g); o.start(t); o.stop(t + len + .1); }
  g.connect(S.bus.sfx); if (S.rev) { const r = c.createGain(); r.gain.value = .3; g.connect(r); r.connect(S.rev); }
}
// 두 눈의 자리. 그림에 눈이 하나만 적힌 친구는 코를 가운데로 접어서 찾아요
const eyeUV = f => f.eyUV || (f.eyUV = (() => { const E = f.m.eyes || [], a = f.m.an, o = a.o[0]; if (E.length > 1) return [E[0][0], E[0][1], E[1][0], E[1][1]]; if (E.length) { const u = E[0][0], v = E[0][1], w = clamp(2 * o - u, .06, .94); return u < o ? [u, v, w, v] : [w, v, u, v]; } const v = (a.f[1] + a.o[1]) / 2 + .02; return [o - .17, v, o + .17, v]; })());
const awake = f => f.mode !== 'sleep' && f.mode !== 'held', hid = f => f && f.under && (awake(f) || f.lazy);
// 졸린 눈꺼풀: 감은 눈 그림을 눈 위쪽부터 조금씩 덧그려서 스르르 내려와요. lidK 0 뜬 눈 ~ 1 감은 눈, 세로 조각 스물다섯으로 둥글게 휘고(눈 바깥은 눈꺼풀 끝 높이로 평평하게) 끝에는 속눈썹 한 줄
const LN = 25, LD = new Float32Array(18), LA = {}, NI = 18 * 18 * 6, lidY = (f, a, e, s, k, q) => { const c = clamp(q, -1.1, 1.1); return e[3] * f.h * (-.67 + 1.16 * k + .27 * c * c + .17 * c * s) + Math.tan(a) * q * e[2] * f.w * .5; };
// 남이 먼저 씌운 그리기(dr0)는 그대로 불러요. 그쪽이 다시 나를 부르면(기린 목) 맨 처음 그리기로 끝내서 돌고 돌지 않아요
function bare(b, L) { const d = this.dr0; if (!d || this.dz) { Object.getPrototypeOf(this).draw.call(this, b, L); return; } this.dz = true; try { d.call(this, b, L); } catch (e) { this.dr0 = null; throw e; } finally { this.dz = false; } }
function lidDraw(b, L) {
  if (this.dz) { bare.call(this, b, L); return; }
  const sk = this, f = sk.who, k = f.lidK, R = W.R, gl = R.gl, D = bare, E = f.m.eyes; D.call(sk, b, L); if (!(k > .03) || sk.f.blink > .5 || sk.f.nap || R.fbNow || !E || E.length < 2) return; const V = R.view, vx = V[2] * .5 * R.pw, vy = V[3] * .5 * R.ph, ox = R.pw * .5 - V[0] * vx, oy = R.ph * .5 - V[1] * vy, b0 = sk.f.blink; let n = 0;
  sk.f.blink = 1; gl.enable(gl.SCISSOR_TEST); for (let i = 0; i < 2; i++) { const e = E[i], hw = e[2] * f.w * .95, h = e[3] * f.h; b.at(e[0], e[1], LA); for (let j = 0; j < LN; j++) { const q = j / LN * 2 - 1, Q = (q + 1 / LN) * 1.9, lv = lidY(f, b.a, e, i ? 1 : -1, k, Q), y = Math.abs(Q) > 1.1 && k < .22 ? lerp(-h * 1.1, lv, k / .22) : lv, x0 = Math.round((LA.x + q * hw) * vx + ox), x1 = Math.round((LA.x + (q + 2 / LN) * hw) * vx + ox), y0 = Math.round((LA.y + y) * vy + oy), y1 = Math.round((LA.y - h * 1.15) * vy + oy); gl.scissor(x0, y0, x1 - x0, Math.max(0, y1 - y0)); if (n++) gl.drawElements(gl.TRIANGLES, NI, gl.UNSIGNED_SHORT, 0); else D.call(sk, b, L); } }
  gl.disable(gl.SCISSOR_TEST); sk.f.blink = b0; const a = clamp((k - .1) / .14, 0, 1) * (1 - clamp((k - .46) / .14, 0, 1)); if (a < .02) return; const v = Math.min(.96, Math.abs(2 * k - 1)), w = Math.sqrt(1 - v * v * .7) * .98, lw = Math.max(3, f.w * .019), c = col(.22, .11, .15, a), c1 = col(.22, .11, .15, a * .34);
  for (let i = 0; i < 2; i++) { const e = E[i]; b.at(e[0], e[1], LA); for (let j = 0; j < 9; j++) { const t = j / 4 - 1, q = t * w * ((i ? t : -t) > 0 ? 1.4 : 1); LD[j * 2] = LA.x + q * e[2] * f.w * .5; LD[j * 2 + 1] = LA.y + lidY(f, b.a, e, i ? 1 : -1, k, q) + .5; } R.line(LD, 9, lw + 3, c1); R.line(LD, 9, lw, c); }
}
// 자는 친구를 만지면 깔깔대는 말랑 소리 대신 숨소리와 이불 소리(nudge). 깨면 스스로 벗겨져요(지우지(delete) 않고 원래 것으로 되돌려요: 칸을 지우면 엔진이 그 친구를 느린 꼴로 바꿔요)
function hush(p, f) { const P = Object.getPrototypeOf(f), off = () => { f.down = P.down; f.tap = P.tap; }; f.down = q => { if (f.mode !== 'sleep') off(); else S.play('squish', { x: f.x, v: 0 }); P.down.call(f, q); }; f.tap = q => { if (f.mode === 'sleep') p.def.nudge(p, f, q); else { off(); P.tap.call(f, q); } }; }

// ================= 이불 =================
// 세로줄마다 윗단(e)과 아랫단(q)이 따로 출렁이는 천. 매트리스 위에 누운 부분은 납작하게, 앞으로 늘어진 부분은 제 크기로 펴요
// 이불 그림의 둥근 모서리: 칸마다 천이 시작되는 높이(세로 비율). 그림자가 모서리를 따라 돌아요
const CUT = new Float32Array(NX + 1); [.36, .16, .08, .04, .016].forEach((v, i) => { CUT[i] = v; }); [.018, .03, .056, .11, .3].forEach((v, i) => { CUT[NX - 4 + i] = v; });
class Quilt extends Thing {
  constructor(p) {
    super({ x: p.X(QX + QW / 2), y: HEM, w: QW, h: HEM - FLAT, gh: QH, z: 650, slop: 4, carry: false }); this.p = p; this.folds = true; this.tx = W.tex('blanket'); this.bT = W.tex('bum'); this.X0 = p.X(QX); for (const k of ['e', 'ev', 'q', 'qv', 'te', 'tq', 'r', 'rv', 'b', 'hk']) this[k] = new Float32Array(NX + 1); this.sT = new Float32Array(NX * 2 + 2); this.sB = new Float32Array(NX * 2 + 2); this.px = new Float32Array((NX + 1) * (NY + 1)); this.py = new Float32Array((NX + 1) * (NY + 1));
    this.e.fill(FLAT); this.q.fill(HEM); this.L = [1, 1, 1]; this.hands = new Map(); this.puff = this.puffT = 0; this.use = 0; this.ft = [0, 1, 2].map(() => W.R.target(192, 80));
  }
  at(a, x) { const u = clamp((x - this.X0) / QW * NX, 0, NX - .001), i = u | 0; return lerp(a[i], a[i + 1], u - i); }
  hit(x, y) { if (x < this.X0 - 8 || x > this.X0 + QW + 8 || y > this.at(this.q, x) + 30) return false; const e = this.at(this.e, x); if (y > e - 14) return true; for (const s of this.p.seats) if (s.in && s.in.bum && Math.abs(x - s.in.s.cx) < 104 && y > e - 116) return true; return false; }
  // 붙은 눈과 반창고는 천을 따라 움직여요: 그린 그물에서 그 자리를 찾아요(거꾸로는 세로줄을 훑어서)
  cling(u, v, o) { const n = NX + 1, i = clamp(u * NX | 0, 0, NX - 1), j = clamp(v * NY | 0, 0, NY - 1), x = u * NX - i, y = v * NY - j, m = j * n + i, { px, py } = this; o.x = lerp(lerp(px[m], px[m + 1], x), lerp(px[m + n], px[m + n + 1], x), y); o.y = lerp(lerp(py[m], py[m + 1], x), lerp(py[m + n], py[m + n + 1], x), y); }
  clingAt(x, y, o) { const n = NX + 1, u = clamp((x - this.X0) / QW, 0, .9999), i = u * NX | 0, k = u * NX - i, py = this.py; o.u = u; for (let j = 0, m = i; ; j++, m += n) { const a = lerp(py[m], py[m + 1], k), b = lerp(py[m + n], py[m + n + 1], k); if (y < b || j === NY - 1) { o.v = (j + clamp((y - a) / (b - a || 1), 0, 1)) / NY; return o; } } }
  who(x) { let b = null, d = 160; for (const s of this.p.seats) if (s.in && Math.abs(s.in.s.cx - x) < d) { d = Math.abs(s.in.s.cx - x); b = s.in; } return b; }
  // 천을 한 번 건드리기: 그 자리에서 물결이 양옆으로 퍼져요
  push(x, v, w = 46) { const X = this.X0, a = this.rv; for (let i = 0; i <= NX; i++) { const d = (X + QW * i / NX - x) / w; if (d > -3 && d < 3) a[i] += v * Math.exp(-d * d); } }
  // ---- 손 ---- 잡은 곳이 손을 따라 올라오고, 옆으로 문지르면 이불 밑이 간질간질, 톡톡은 토닥토닥
  down(q) { this.hands.set(q.id, { q, e0: this.at(this.e, q.x), y0: q.y, on: false, tk: 0, st: 0 }); this.push(q.x, 70); S.play('cloth', { x: q.x, v: .35, gap: .07 }); }
  dragging(q, dt) {
    W.rubbed(); const h = this.hands.get(q.id), p = this.p; if (!h) return; const l = Math.hypot(q.dx, q.dy), sp = Math.hypot(q.vx, q.vy), f = this.who(q.x); if (l > .6) { S.keep('quilt', 'clothL', clamp(l / 30, .06, .34), .8, q.x); this.push(q.x, clamp(q.dx * 3, -60, 60), 60); }
    if (!h.on && Math.abs(q.y - h.y0) > 24) { h.on = true; h.y0 = q.y - Math.sign(q.y - h.y0) * 8; } if (h.on && Math.abs(q.dy) > Math.abs(q.dx)) return;
    if (sp < 420 && !hid(f)) { h.st += l; if (h.st > 118 && W.t - p.beat.t > .42) { h.st = 0; p.def.pat(p, f, q.x, q.y); } } else if (f) { h.tk += l; f.toeW = 1; if (h.tk > 60) this.push(f.s.cx, rnd(-90, 90)); if (h.tk > 260) { h.tk = 0; p.def.tickleIn(p, f, q); } }
  }
  up(q, cancel) { const h = this.hands.get(q.id); this.hands.delete(q.id); if (h && h.on) this.settle(cancel ? 0 : q.vy); }
  tap(q) { const f = this.who(q.x), p = this.p; hid(f) ? p.def.poke(p, f, q) : p.def.pat(p, f, q.x, q.y); }
  // 놓은 자리에서 가장 가까운 모습으로: 2 얼굴까지 쏙 / 1 가슴까지 / 0 발치로 걷음. 확 걷으면 자던 친구가 차례로 벌떡
  settle(vy) {
    const p = this.p; let n = 0, j = 0; for (let k = 0; k < 3; k++) { const f = p.seats[k].in; if (!f) { this.L[k] = 1; continue; } const e = this.at(this.e, f.s.cx) + clamp(vy, -900, 900) * .10, a = f.pt('f', P1).y, b = f.pt('m', P2).y; this.L[k] = f.bum ? (e < 512 ? 2 : 1) : f.gUp ? (e < SY - f.h * .4 ? 2 : 1) : e < lerp(a, b, .45) ? 2 : e < b + 78 ? 1 : 0; n += this.L[k] === 2;
      if (vy > 420 && !this.L[k] && f.mode === 'sleep') { p.alT = W.t + 2; W.after(.1 + j++ * .24, () => f.wake(), f); } }
    S.play('flap', { x: this.x, v: .5, p: .7 }); if (n > 1) this.L.forEach((v, k) => { if (v !== 2 && p.seats[k].in && this.at(this.e, p.seats[k].in.s.cx) < p.seats[k].in.pt('m', P2).y + 10) this.L[k] = 2; });
  }
  // ---- 매 장면 ----
  update(dt) {
    dt = Math.min(dt, .034); const p = this.p, X = this.X0, { e, ev, q, qv, te, tq, r, rv, b, hk } = this; this.puffT = Math.max(0, this.puffT - dt); this.puff += ((this.puffT > 0 ? 1 : 0) - this.puff) * Math.min(1, dt * (this.puffT > 0 ? 9 : 3.4)); let on = 0;
    for (let i = 0; i <= NX; i++) { te[i] = FLAT + Math.sin(i) * 2.5; tq[i] = HEM + Math.sin(i * .69 + 1) * 4; b[i] = hk[i] = 0; }
    for (let k = 0; k < 3; k++) { const f = p.seats[k].in; if (f) { on++; this.body(f, k); } } for (let k = 0; k < 3; k++) { const f = p.seats[k].in; if (f && f.curled && this.L[k] < 2) this.chin(f); } this.use += ((on ? 1 : 0) - this.use) * Math.min(1, dt * 5);
    for (const h of this.hands.values()) if (h.on) { const Y = clamp(h.e0 + h.q.y - h.y0, 170, 640), s = 205 + Math.max(0, h.e0 - Y) * .4; for (let i = 0; i <= NX; i++) { const d = (X + QW * i / NX - h.q.x) / s, w = Math.exp(-d * d); te[i] = lerp(te[i], Y + Math.abs(d) * 22, w); tq[i] = lerp(tq[i], clamp(HEM + (Y - 500) * .42, 606, 708), w); hk[i] = Math.max(hk[i], w); } }
    if (this.puff > .01) for (let i = 0; i <= NX; i++) { const s = Math.sqrt(Math.sin(Math.PI * clamp(i / NX, .001, .999))); te[i] = lerp(te[i], 400 - 60 * s, this.puff * s); tq[i] += this.puff * 10 * s; }
    if (!p.vis && !on && !this.hands.size) return;   // 침실이 안 보이고 덮은 친구도 없으면 천 셈은 쉬어요
    const n = Math.ceil(dt / .012), h = dt / n; for (let s = 0; s < n; s++) {
      for (let i = 0; i <= NX; i++) {
        const a = i ? i - 1 : 0, c = i < NX ? i + 1 : NX, w = hk[i], kk = lerp(46, 560, w), cc = lerp(9.5, 35, w); ev[i] += ((te[i] - e[i]) * kk + (e[a] + e[c] - 2 * e[i]) * 255 - ev[i] * cc) * h; if (w < .2 && ev[i] > 400) ev[i] = 400; qv[i] += ((tq[i] - q[i]) * (kk * .6 + 20) + (q[a] + q[c] - 2 * q[i]) * 190 - qv[i] * (cc * .7 + 3)) * h;
        rv[i] += ((r[a] + r[c] - 2 * r[i]) * 1450 - r[i] * 70 - rv[i] * 3.4 + ev[i] * .25 * Math.sin(i * 1.6 + W.t * 9)) * h;
      }
      for (let i = 0; i <= NX; i++) { e[i] += ev[i] * h; q[i] += qv[i] * h; r[i] = clamp(r[i] + rv[i] * h, -26, 26); }
    }
  }
  // 친구 하나가 이불을 얼마나 밀어 올리는지: 덮은 높이(L)마다 윗단 모양이 달라요
  body(f, k) {
    const L = this.L[k]; if (f.bum && L === 2) { this.buns(f); return; } const X = this.X0, { te, tq, b } = this, F = f.pt('f', P1), M = f.pt('m', P2), fx = F.x, my = M.y, cx = f.s.cx, nap = f.curled, rx = L === 2 ? Math.max(100, f.w * .5) : f.w * .5, ov = f.gUp ? SY - f.h * .73 : f.pkT > 0 ? lerp(F.y, my, .72) : nap ? F.y - f.h * .17 : Math.min(F.y - 14, my - 66), mx = L === 2 && !nap ? lerp(cx, fx, .6) : cx;
    for (let i = 0; i <= NX; i++) {
      const x = X + QW * i / NX, d = Math.abs(x - mx) / rx; if (d > 2) continue; b[i] = Math.max(b[i], Math.exp(-d * d * 2.4) * (L ? 1 : .35)); const w = 1 - smooth(.7, 1.7, d);
      if (L === 2) { te[i] = Math.min(te[i], ov + Math.pow(d, 2.6) * (k === 0 && x < mx || k === 2 && x > mx ? 26 : 74)); tq[i] = Math.min(tq[i], lerp(HEM, 628, w)); }
      else if (L === 1) te[i] = Math.min(te[i], nap ? SY - f.h * .58 + d * d * 34 - Math.sin(f.breath) * 7 : my + f.h * .085 + 6 + d * d * 46);
      else { te[i] = lerp(te[i], 612, w); tq[i] = lerp(tq[i], 706, w); }
    }
  }
  // 엉덩이만 쏙: 물방울무늬 속바지가 이불 밖으로 봉긋 나와 씰룩씰룩
  buns(f) {
    const X = this.X0, { te, tq, b } = this, c = f.s.cx + Math.sin(W.t * 9) * 10; for (let i = 0; i <= NX; i++) { const d = Math.abs(X + QW * i / NX - c) / 98; if (d > 2) continue; const w = 1 - smooth(.7, 1.7, d); te[i] = Math.min(te[i], 480 + Math.pow(d, 2.6) * 34); b[i] = Math.max(b[i], Math.exp(-d * d * 1.8)); tq[i] = Math.min(tq[i], lerp(HEM, 640, w)); }
  }
  bum(R) {
    const T = this.bT; if (!T.ready) return; for (const s of this.p.seats) {
      const f = s.in; if (!f || !f.bum) continue; f.bm = Math.min(1, (f.bm || 0) + W.dt * 5); f.bp = Math.max(0, (f.bp || 0) - W.dt * 3); const w = Math.sin(W.t * 9), x = f.s.cx + w * 14, k = Math.sin(Math.min(1, f.bm) * 1.9) / Math.sin(1.9), z = 204 * (1 + f.bp * .22); R.spr(T, x, this.at(this.e, x) + 34 + (1 - k) * 130, z * (1 + Math.abs(w) * .04), z * T.h / T.w * (1.03 - Math.abs(w) * .07), { ay: 1, rot: w * .15 });
    }
  }
  // 웅크리고 자는 친구의 얼굴은 이불 밖으로: 턱 아래로 내려요
  chin(f) { const M = f.pt('m', P2), X = this.X0, y = M.y + f.h * .15, w = f.w * .23; for (let i = 0; i <= NX; i++) { const d = Math.abs(X + QW * i / NX - M.x + f.w * .02) / w; if (d < 1.5) this.te[i] = Math.max(this.te[i], y - Math.pow(d, 4) * 46); } }
  // 발: 덮는 순간 친구의 발치를 한 장 찍어 두었다가 이불 끝 밑으로 쏙 내밀어요. 출렁이는 몸 말고 반듯한 모양으로 찍어야 옆이 안 잘려요
  shoot(f, k) { const R = W.R, T = this.ft[k], s = Object.assign(Object.create(f.s), { x: f.s.qx.slice(), y: f.s.qy.slice(), a: 0, cx: 0, cy: 0 }), q = s.at(.5, 1, P1), w = f.w * 1.04, h = w * 80 / 192; R.into(T, 192, 80, [0, 0, 0, 0]); R.setView(q.x - w / 2, q.y - h + 3, w, h, true); f.skin.draw(s, SOFT); R.out(); f.ftW = w; }
  feet(R) { for (let k = 0; k < 3; k++) { const f = this.p.seats[k].in; if (!f || !(f.toeK > .03) || !f.ftW || f.curled) continue; const x = f.s.cx, y = this.at(this.q, x) - 30 - (1 - f.toeK) * 34, a = Math.sin(W.t * 19) * f.toeW; R.spr(this.ft[k], x + a * 5, y, f.ftW * .82, f.ftW * .82 * 80 / 192, { ay: 0, rot: a * .07 }); } }
  draw(R) {
    const T = this.tx, X = this.X0, { e, q, r, b, sT, sB, px, py } = this, U = this.use, pf = this.puff, n = NX + 1; if (!T.ready) return;
    for (let i = 0; i <= NX; i++) { const x = X + QW * i / NX, g = CUT[i] * NY, j = g | 0, y = py[i] ? lerp(py[j * n + i], py[j * n + n + i], g - j) : e[i]; sT[i * 2] = sB[i * 2] = x; sT[i * 2 + 1] = y - 15; sB[i * 2 + 1] = y + 12; } veil(R, sT, sB, n, .25, .12, .15, 0, .30);
    for (let i = 0; i <= NX; i++) { sT[i * 2 + 1] = q[i] - 32; sB[i * 2 + 1] = q[i] + 15; } veil(R, sT, sB, n, .08, .08, .25, .5, 0, 2.5);
    R.use(T); R.room(n * (NY + 1), NX * NY * 6); let o = R.nv, m = 0;
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++, m++) {
      const v = j / NY, u = i / NX, E = e[i], lip = Math.max(MY + 6 - b[i] * 8, E + 16), hv = clamp((q[i] - lip) / QH, .10, .82), t = v / (1 - hv), a = i ? i - 1 : 0, c = i < NX ? i + 1 : NX, bs = b[c] - b[a], rs = r[c] - r[a]; let y, l;
      if (t < 1) { y = E + (lip - E) * t * (1.32 - .32 * t); l = 1.02 - .05 * t; } else { const g = (v - 1 + hv) / hv; y = lip + (q[i] - lip) * g; l = .97 - .10 * g + Math.sin(i * 1.34 + .5) * .03 * g; }
      const sn = Math.sin(Math.PI * Math.min(1, v * 1.1)); y += r[i] * Math.sin(v * 2.9 + .12) - pf * 34 * Math.sin(Math.PI * u) * sn; l += bs * (v < .22 ? .16 : .42) * (1 - .55 * v) + rs * .010 - (1 - b[i]) * (v < .22 ? .07 : .15) * U * (1 - v * .6) + pf * (.5 - u) * .25; l = l > 1 ? 1 : l < .5 ? .5 : l;
      px[m] = X + QW * u + (u - .5) * (v * 12 + pf * 46 * sn) + rs * .4; py[m] = y; R.v(px[m], y, u, v, col(l, l * (.92 + .08 * l), l * (.84 + .16 * l)));
    } this.web(R, o);
    // 어두운 방에서 노란 천이 칙칙해 보이지 않게 보랏빛을 얇게 한 겹, 침대 둘레에는 은은한 온기
    const D = this.p.darkK * .30; if (D < .02) return; W.light(X + QW * .5, 570, 470, [.36, .19, .08], this.p.darkK); for (let i = 1; i < 6; i++) W.light(X + QW * i / 6, 622, 118, [.30, .27, .04], this.p.darkK); R.use(R.white); R.room(n * (NY + 1), NX * NY * 6); o = R.nv; m = 0; for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++, m++) { const k = Math.min(1, i / 2.6, (NX - i) / 2.6, (j + .4) / 1.4, (NY - j) / 1.5); R.v(px[m], py[m], 0, 0, col(1, .9, .72, D * k)); } this.web(R, o);
  }
  web(R, o) { const I = R.idx, n = NX + 1; let m = R.ni; for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = o + j * n + i; I[m++] = a; I[m++] = a + 1; I[m++] = a + n; I[m++] = a + 1; I[m++] = a + n + 1; I[m++] = a + n; } R.ni = m; }
}
// 양 끝이 스르르 사라지는 띠(그림자·물빛). 위 점 n개, 아래 점 n개
function veil(R, top, bot, n, r, g, b, a0, a1, s = 0) { R.use(R.white); R.room(n * 2, (n - 1) * 6); const o = R.nv; for (let i = 0; i < n; i++) { const e = clamp(Math.min(i - s, n - 1 - i) / 3, 0, 1); R.v(top[i * 2], top[i * 2 + 1], 0, 0, col(r, g, b, a0 * e)); R.v(bot[i * 2], bot[i * 2 + 1], 0, 0, col(r, g, b, a1 * e)); } quads(R, o, n); }
const SOFT = { x: -.4, y: -.8, r: 1, g: 1, b: 1, rim: .2, spec: .06 };

// ================= 커튼 =================
const CW = 152, FAR = -400;     // FAR: 벽에 붙은 물건은 딱 맞게 눌러야 잡혀요(가까이 스친 손가락이 끌어가지 않게)
class Drape extends Thing {
  constructor(p, side) { super({ x: p.X(WX + side * CW), y: WY, w: FAR, h: FAR, z: 566, slop: 3, carry: false, gh: 262, ax: side < 0 ? 0 : 1, ay: 0 }); Object.assign(this, { p, side, c: 0, to: null, sw: 0, swv: 0, ck: 0, tx: W.tex('curtain_p'), T: new Float32Array(18), B: new Float32Array(18) }); }
  get far() { return this.x; }
  get wd() { return lerp(48, CW + 6, this.c); }
  get gw() { return this.wd; }
  cling(u, v, o) { o.x -= clamp(this.sw, -1.2, 1.2) * 26 * (.35 + .65 * (this.side < 0 ? u : 1 - u)) * v; }
  hit(x, y) { const a = (this.far - x) * this.side; return a > -16 && a < this.wd + 14 && y > WY - 12 && y < WY + 272; }
  down(q) { this.to = null; S.play('cloth', { x: q.x, v: .3 }); this.swv += rnd(-1, 1); }
  dragging(q) { W.rubbed(); const o = this.c; this.c = clamp(this.c - this.side * q.dx / (CW - 42), 0, 1); this.swv -= q.dx * .05; this.ck += Math.abs(this.c - o); if (this.ck > .16) { this.ck = 0; S.play('cloth', { x: q.x, v: .2, p: rnd(1.05, 1.3), gap: .12 }); } }
  dragEnd(q) { const v = -this.side * q.vx; this.go(v > 260 ? 1 : v < -260 ? 0 : this.c < .25 ? 0 : this.c > .75 ? 1 : this.c); }
  tap() { this.go(this.c > .5 ? 0 : 1); }
  go(to) { if (Math.abs(to - this.c) < .01) return; this.to = to; S.play('cloth', { x: this.x, v: .32, p: 1.05, gap: .1 }); S.play('slide', { x: this.x, v: .12, p: 1.2, gap: .1 }); }
  update(dt) { if (this.to !== null) { const d = clamp(this.to - this.c, -dt * 1.9, dt * 1.9); this.c += d; this.swv += -this.side * d * 9; if (Math.abs(this.to - this.c) < .004) { this.c = this.to; this.to = null; } } this.swv += (-this.sw * 34 - this.swv * 2.6) * dt; this.sw += this.swv * dt; }
  // 주름 수: 걷으면 굵은 둘, 치면 다섯(그림에는 여섯). 다 못 펴진 마지막 주름은 가늘게 접혀 있다가 펴져요. fold(u 벽 쪽 0 ~ 창 쪽 1) → 그림의 가로 자리
  fold(u) { const n = 2 + 3 * this.c, m = Math.floor(n + .001), k = u * n; return (k <= m ? k : m + (k - m) / (n - m)) / 6; }
  draw(R) { const n = 2 + 3 * this.c, m = Math.floor(n + .001); this.part(R, 0, Math.min(1, m / n), 0, m / 6); if (n - m > .02) this.part(R, m / n, 1, m / 6, (m + 1) / 6); }
  part(R, u0, u1, a0, a1) { const w = this.wd, d = -this.side, { T, B } = this, a = clamp(this.sw, -1.2, 1.2); for (let i = 0; i < 9; i++) { const k = lerp(u0, u1, i / 8), x = this.far + d * w * k; T[i * 2] = x; T[i * 2 + 1] = WY + 2; B[i * 2] = this.far + d * w * k * (1.02 + .05 * (1 - this.c)) - a * 26 * (.35 + .65 * k); B[i * 2 + 1] = WY + 262 + Math.sin(k * 5 + W.t * 1.3) * 1.6 - Math.abs(a) * 8 * k; } R.strip(this.tx.ready ? this.tx : null, T, B, 9, 0xffffffff, 0xffffffff, this.side < 0 ? a0 : 1 - a0, this.side < 0 ? a1 : 1 - a1); }
}

// ================= 따르릉 시계 ================= 톡하면 따르릉! 문지르면 바늘이 쌩쌩 돌아 해와 달이 바뀌어요
class Clock extends Thing {
  constructor(p) { super({ x: p.X(CLX), y: SHY + 1, w: FAR, h: FAR, z: 611, slop: 5, carry: false, gw: 106, gh: 140, ay: 1, alive1: true }); Object.assign(this, { p, tx: W.tex('clock'), ring: 0, L: new Float32Array(4), D: new Float32Array(56) }); }
  hit(x, y) { return Math.abs(x - this.x) < 60 && y > this.y - 150 && y < this.y + 8; }
  cling(u, v, o) { o.y -= this.up || 0; }
  down() { this.boing(-4); }
  tap() { this.ring = 1.7; this.boing(6); S.play('alarm', { x: this.x, v: .5, p: .94 }); this.p.def.alarm(this.p); }
  dragging(q) { W.rubbed(); const l = Math.hypot(q.dx, q.dy); if (l < .4) return; W.hour = (W.hour + l * .0052) % 24; W.hourTo = undefined; this.p.clk = 1; this.rot += clamp(q.dx, -9, 9) * .002; S.keep('clk', 'windupL', clamp(l / 30, .10, .42), clamp(1 + l / 60, 1, 1.6), this.x); if (chance(l * .006)) FX.add({ k: W.night > .5 ? K.star : K.spark, x: this.x + rnd(-50, 50), y: this.y - rnd(20, 120), vy: -50, s0: 8, s1: 22, life: .6, c: [1, .92, .5], z: 2 }); }
  update(dt) { this.kv = clamp(this.kv, -7, 7); this.spring(dt); if (this.ring > 0) { this.ring -= dt; this.rot = Math.sin(W.t * 58) * .09 * Math.min(1, this.ring); this.up = Math.abs(Math.sin(W.t * 17)) * 13 * Math.min(1, this.ring); if (chance(dt * 9)) FX.add({ k: K.ring, x: this.x + pick([-34, 34]), y: this.y - 118, s0: 12, s1: 70, life: .35, c: [1, .9, .4], a: .7 }); } else { this.up = 0; this.rot *= Math.exp(-9 * dt); } }
  draw(R) {
    const k = this.k, a = this.rot, y = this.y - (this.up || 0), h = 140 * k; W.shadow(this.x, this.y - 2, 92, .22, 12); R.spr(this.tx, this.x, y, 106 * (2 - k), h, { ay: 1, rot: a }); if (!this.tx.ready) return;
    const cx = this.x + h * .393 * Math.sin(a), cy = y - h * .393 * Math.cos(a), D = this.D, C = Math.cos(a), S = Math.sin(a), rx = 33 * (2 - k), ry = 33 * k; for (let i = 0; i < 28; i++) { const u = Math.cos(i / 28 * TAU) * rx, v = Math.sin(i / 28 * TAU) * ry; D[i * 2] = cx + u * C - v * S; D[i * 2 + 1] = cy + u * S + v * C; } R.fan(R.white, D, 28, cx, cy, 1, 1, FACE); for (let i = 0; i < 12; i += 3) { const b = i / 12 * TAU + a; R.spr(FX.tex, cx + Math.cos(b) * 28, cy + Math.sin(b) * 28, 9, 9, DOT); }
    this.hand(R, cx, cy, W.hour / 12 * TAU + a, 17, 8, HAND1); this.hand(R, cx, cy, W.hour % 1 * TAU + a, 27, 6, HAND2); FX.icon(K.ball, cx, cy, 14, CAP);
  }
  hand(R, x, y, a, l, w, c) { const L = this.L, s = Math.sin(a), k = Math.cos(a); L[0] = x - s * 4; L[1] = y + k * 4; L[2] = x + s * l; L[3] = y - k * l; R.line(L, 2, w, c); }
}
const FACE = col(.955, .915, .90), HAND1 = col(.22, .20, .26), HAND2 = col(.30, .27, .34), CAP = [.95, .35, .38];
const DOT = { uv: [1 / 8 + .002, .002, 2 / 8 - .002, 1 / 8 - .002], c: col(.95, .72, .30) };

// ================= 태엽 오르골 ================= 빙글빙글 문지르면 감기고, 놓으면 별이 돌며 자장가. 많이 감을수록 오래
const MBP = [[1, 1, 'sine'], [1.004, .35, 'sine'], [2, .10, 'sine'], [6.27, .16, 'sine']];   // 오르골 빗살: 6.27배 울림은 뜯는 순간에만 살짝
class Orgel extends Thing {
  constructor(p) { super({ x: p.X(MBX), y: SHY + 1, w: FAR, h: FAR, z: 612, slop: 3, carry: false, gw: 150, gh: 128, ax: .613, ay: 1, alive1: true }); Object.assign(this, { p, tx: W.tex('musicbox'), wind: 0, key: .6, kv: 0, k: 1, ks: 0, star: 0, sv: 0, on: false, i: 0, song: -1, nt: 0, jig: 0 }); }
  hit(x, y) { return x > this.x - 98 && x < this.x + 116 && y > this.y - 176 && y < this.y + 8; }
  down(q) { this.boing(-3); S.play('tok', { x: this.x, v: .4, p: 1.3 }); }
  dragStart() { this.on = false; }
  dragging(q) { W.rubbed(); const l = Math.hypot(q.dx, q.dy); if (l < .4) return; this.wind = Math.min(48, this.wind + l / 32); this.key += l * .045; this.jig = Math.min(1, this.jig + l * .02); S.keep('wind', 'windupL', clamp(l / 20, .14, .6), .8 + this.wind * .014, this.x); }
  dragEnd() { if (this.wind > .8) this.play(); }
  tap() { this.boing(5); this.wind = Math.min(48, this.wind + 7); this.key += 2; S.play('windup', { x: this.x, v: .5 }); this.play(); }
  play() { if (!this.on) { if (this.i === 0) this.song = (this.song + 1) % SONGS.length; this.nt = .22; } this.on = true; this.wind = Math.max(3, this.wind); }
  update(dt) {
    this.spring(dt); this.jig = Math.max(0, this.jig - dt * 4); this.sv += ((this.on ? 4.2 : 0) - this.sv) * Math.min(1, dt * 3); this.star += this.sv * dt; const p = this.p; if (!this.on) return; this.key -= dt * 2.6; p.tune = W.t + 2.4; this.nt -= dt; if (this.nt > 0) return;
    const T = SONGS[this.song], m = T[this.i], b = T[this.i + 1], slow = this.wind < 6 ? 1 + (6 - this.wind) * .10 : 1; this.i = (this.i + 2) % T.length; this.nt += b * .46 * slow; this.wind--; S.tone(hz(m), { x: this.x, v: .15, len: 1.25, parts: MBP, rev: .3 }); if (b >= 1) S.tone(hz(m - 17 - (m % 2)), { x: this.x, v: .035, len: 1.2, parts: MBP, rev: .3 });
    this.boing(1.6); FX.notes(this.x, this.y - 170, 1); p.def.sway(p, b); if (this.wind <= 0 || this.i === 0 && this.wind < 10) { this.on = false; this.wind = 0; this.i = 0; S.play('click', { x: this.x, v: .3 }); }
  }
  draw(R) {
    const T = this.tx, s = 184 / 406, k = this.k, x0 = this.x - 92 + (this.jig ? Math.sin(W.t * 50) * 1.6 * this.jig : 0), y = this.y, Y = v => y - (355 - v) * s * k; if (!T.ready) return; W.shadow(x0 + 163 * s, y - 2, 150, .22, 12);
    const kc = Math.cos(this.key), kh = Math.max(.14, Math.abs(kc)) * 98 * s; R.spr(T, x0 + 325 * s, Y(216), 80 * s, kh, KEY); R.spr(T, x0, Y(78), 330 * s, 277 * s * k, BODY); const c = Math.cos(this.star), g = 4 * Math.abs(Math.sin(this.star * 2)) * Math.min(1, this.sv);
    FX.icon(K.ball, x0 + 166 * s, Y(83), 70 * s, [1, .80, .30], 1, 0, false, .34); R.spr(T, x0 + 165.5 * s, Y(84) - g, 97 * s * (Math.abs(c) < .16 ? .16 : c), 84 * s, STAR); if (this.sv > .5) W.light(this.x, this.y - 150, 190, [1, .8, .5], .35 * p01(this.sv / 4) * this.p.darkK);
  }
}
const KEY = { uv: [325 / 406, 167 / 355, 405 / 406, 265 / 355], ax: 0, c: 0xffffffff }, BODY = { uv: [0, 78 / 355, 330 / 406, 1], ax: 0, ay: 0 }, STAR = { uv: [117 / 406, 0, 214 / 406, 84 / 355], ay: 1 }, p01 = v => clamp(v, 0, 1);

// ================= 베개 ================= 던지거나 휘둘러서 퍽! 깃털이 폴폴. 두 번에 한 번은 맞은 친구가 되던져요
const plume = (x, y, n, sp = 240) => { for (let i = 0; i < n; i++) FX.add({ k: K.feather, x: x + rnd(-30, 30), y: y + rnd(-24, 24), vx: rnd(-sp, sp), vy: rnd(-sp * 1.1, sp * .1), g: 90, dr: 1.9, wob: rnd(20, 46), s0: rnd(20, 32), s1: 24, life: rnd(1.8, 3.4), vr: rnd(-1.6, 1.6), rot: rnd(6), c: pick([[1, 1, 1], [1, .97, .9], [.95, .93, 1]]), wind: 1, fout: .25 }); };
class Pillow extends Item {
  constructor(o) { super({ kind: 'pillow', art: 'pillow', w: 116, h: 112, wt: .22, bounce: .2, snd: 'flop', slop: 6, raise: 34, ...o }); Object.assign(this, { hp: 8, hits: 0, cool: 0, by: null, byT: 0, up: null, gl: null }); }
  onLift() { this.up = null; this.by = null; this.fixed = false; }
  tap() { this.boing(-7); S.play('flop', { x: this.x, v: .42, p: .95 }); plume(this.x, this.y - this.h / 2, 1, 120); if (this.on) this.vy = -300; this.sleep = 0; }
  tick(dt) {
    this.cool -= dt; if (this.gl) { this.glass(dt); return; } if (this.up) { this.carry1(dt); return; } if (this.cool > 0 || this.slot || this.ins || this.on && !this.held) return; const v = Math.hypot(this.vx, this.vy); if (v < (this.held ? 620 : 330)) return;
    for (const f of W.friends) { if (f.hide || f.glass || f.mode === 'held' || f.under || f === this.by && this.byT > W.t) continue; const dx = (f.s.cx - this.x) / (f.w * .42 + 44), dy = (f.s.cy - this.y + this.h / 2) / (f.h * .46 + 40); if (dx * dx + dy * dy < 1) { this.whack(f, v); return; } }
  }
  whack(f, v) {
    const d = Math.sign(this.vx) || 1, k = clamp(v / 1300, .35, 1), x = (this.x + f.s.cx) / 2, y = this.y - this.h / 2; this.cool = .42; S.play('poof', { x, v: .34 + .22 * k, p: .85 }); S.play('flop', { x, v: .4, p: .9 }); FX.add({ k: K.bang, x, y, s0: 30, s1: 120, life: .2, c: [1, .97, .75], a: .95 }); plume(x, y, 3 + 4 * k | 0); W.shake(2 + 3 * k); this.boing(-8);
    if (f.mode === 'sleep') f.wake(true); f.s.poke(this.x, y, 620 * k); if (f.slot) f.s.wobble(d * 420 * k); else f.s.push(d * 330 * k, -190 * k); f.shut = .5; f.gape(.5, 1.6); W.after(.32, () => { if (f.mode !== 'held') f.laugh(true); }, f); this.hits++; this.hp--; if (!this.held) { this.vx *= -.3; this.vy = -250; this.vr = -d * 3; }
    if (this.hp <= 0) { this.burst(); return; } if (!this.held && this.hits % 2 === 0) W.after(.95, () => this.grab(f), this);
  }
  // 맞은 친구가 베개를 머리 위로 번쩍 들었다가 휙
  grab(f) { if (this.held || this.hide || this.up || this.slot || f.dead || f.hide || f.under || !awake(f) || Math.abs(f.s.cx - this.x) > 620 || !W.seen(f.s.cx, -40)) return; this.up = { f, t: 0 }; this.by = f; this.fixed = true; S.play('pick', { x: f.x }); f.s.squash(260); }
  carry1(dt) {
    const u = this.up, f = u.f; u.t += dt; if (f.dead || !awake(f) || f.hide) { this.up = null; this.fixed = false; return; } const h = f.s.at(.5, .03, P1), k = 1 - Math.exp(-13 * dt); this.x += (h.x - this.x) * k; this.y += (h.y + 10 - this.y) * k; this.rot += -this.rot * k; this.z = f.z + 2; if (u.t < .75) return;
    this.up = null; this.fixed = false; this.on = false; this.sleep = 0; this.byT = W.t + .55; f.s.squash(-360); f.gape(.4, 1.6); S.play('whoosh', { x: this.x, v: .35 }); this.thrown = (this.thrown || 0) + 1; if (this.thrown % 2 === 0) { this.gl = { t: 0, x0: this.x, y0: this.y, x: clamp(this.x, W.cam.x + 300, W.cam.x + W.vw - 300) }; this.fixed = true; return; }
    const o = pick(W.friends.filter(o => o !== f && !o.hide && !o.under && o.mode !== 'held' && W.seen(o.s.cx, -60))), tx = o ? o.s.cx : clamp(f.s.cx + pick([-1, 1]) * rnd(260, 420), W.cam.x + 120, W.cam.x + W.vw - 120), ty = o ? o.s.cy : 700, T = .62; this.vx = (tx - this.x) / T; this.vy = (ty - this.y) / T - 1250 * T; this.vr = Math.sign(this.vx) * 5; this.lane = o ? Math.max(o.lane || 740, 730) : 748;
  }
  // 화면 유리에 퍽! 하고 붙었다가 주르륵
  glass(dt) { const g = this.gl; g.t += dt; this.z = 9000; if (g.t > .3 && !g.hit) { g.hit = 1; S.play('splat', { v: .5 }); S.play('poof', { v: .9, p: .8 }); W.shake(8); plume(g.x, 380, 8, 420); for (const f of W.friends) if (awake(f) && W.seen(f.s.cx, 0)) W.after(rnd(.1, .4), () => f.laugh(true), f); } const q = p01(g.t / .3), e = g.t > .8 ? (g.t - .8) ** 2 * 900 : 0; this.x = lerp(g.x0, g.x, q); this.y = lerp(g.y0, 460, q) + e; this.S = 1 + 2.9 * q * q; if (this.y > 1150) { this.gl = null; this.S = 1; this.fixed = false; this.x = g.x; this.y = -30; this.vx = rnd(-60, 60); this.vy = 200; this.lane = 748; this.on = false; this.sleep = 0; } }
  // 터지면 깃털이 방 가득. 조금 뒤 새 베개가 위에서 폭
  burst() { const x = this.x, y = this.y - this.h / 2; S.play('poof', { x, v: 1, p: .75 }); S.play('rip', { x, v: .5 }); S.play('tada', { x, v: .5, d: .1 }); W.shake(6); plume(x, y, 18, 560); FX.poof(x, y, 1.6); if (this.held && this.ptr) { this.ptr.thing = null; this.ptr = null; } this.held = false; this.hide = true; this.hp = 8; this.hits = 0;
    for (const f of W.friends) if (f.mode !== 'held' && Math.abs(f.s.cx - x) < 460 && (f.mode === 'sleep' || chance(.6))) W.after(rnd(1, 2), () => { if (f.mode === 'sleep') { f.softUp = W.t + 1; f.wake(true); } if (awake(f) && !f.under) f.sneeze(); }, f); W.after(5, () => { this.hide = false; this.x = clamp(x, W.cam.x + 120, W.cam.x + W.vw - 120); this.y = -40; this.vx = 0; this.vy = 100; this.lane = 748; this.on = false; this.sleep = 0; this.fixed = false; S.play('cloth', { x, v: .3 }); }, this); }
  paint(R) { const k = this.k, z = this.S || 1, w = this.w * z, h = this.h * z; this.sh = this.up || this.gl ? false : undefined; R.spr(this.tx, this.x, this.y - this.h / 2 * k, w * (2 - k), h * k, { rot: this.rot, c: this.tint || 0xffffffff }); }
}

// ================= 옷장 ================= 숨은 친구가 덜컹덜컹, 열면 엉뚱한 차림으로 까꿍
const DOOR = [62, 218, 80, 212, 120, 197, 160, 186, 200, 177, 240, 171, 280, 167, 327, 166], doorTop = x => { const a = x > 327 ? 654 - x : x; for (let i = 2; i < DOOR.length; i += 2) if (a <= DOOR[i]) return lerp(DOOR[i - 1], DOOR[i + 1], (a - DOOR[i - 2]) / (DOOR[i] - DOOR[i - 2])); return 166; };
// [그림, 어디에(h 머리 위, e 눈, c 목), 폭]
const GEAR = [['hat', 'h', .54, .74], ['hglass', 'e', .62], ['crown', 'h', .44, .86], ['rglass', 'e', .60], ['ears', 'h', .56, .92], ['flower', 'h', .60, .62], ['bowtie', 'c', .34], ['bow', 'h', .40, .78]];
// 엉뚱한 차림 입히기: 모자·안경·왕관·귀… 40초 뒤에 저절로 떨어져요
function wear(f, i) {
  f.stick = f.stick.filter(k => !k.wear); const [n, at, w, ay] = GEAR[i % GEAR.length], a = f.m.an, E = eyeUV(f), k = { tx: W.tex('chars/acc_' + n + '.webp'), w, t: 40, wear: 1 };
  if (at === 'h') { k.u = a.f[0]; k.v = a.f[1] - .035; k.ay = ay; } else if (at === 'e') { k.u = (E[0] + E[2]) / 2; k.v = (E[1] + E[3]) / 2; k.w = Math.max(.42, Math.abs(E[2] - E[0]) * 1.95); } else { k.u = a.m[0]; k.v = a.m[1] + .11; } f.stick.push(k);
}
class Robe extends Thing {
  constructor(p) { super({ x: p.X(RBX), y: RBY, w: FAR, h: FAR, z: 600, slop: 8, carry: false, gw: RW, gh: RH, ay: 1, alive1: true }); Object.assign(this, { p, A: W.tex('wardrobe'), B: W.tex('wardrobe_in'), o: 0, to: 0, v: 0, was: 0, rt: 1, rn: 0, gap: 0, shk: 0, gi: 0, dr: 0 }); }
  hit(x, y) { return Math.abs(x - this.x) < RW * .5 && y > this.y - RH + 12 && y < this.y + 4; }
  get f() { return this.p.robeS.in; }
  get away() { return this.o > .66; }
  cling(u, v, o) { if (this.o < .02) return; const s = u < .5 ? -1 : 1, x = u * 654, k = (s < 0 ? x - 62 : 592 - x) / 265; if (k < 0) return; const a = this.o * 2.12; o.x = this.px(s < 0 ? 62 : 592) - s * 265 * RS * k * Math.cos(a); o.y = this.py(545 + (v * 1000 - 545) * (1 + k * .16 * Math.sin(a))); }
  down(q) { this.shk = .12; S.play('tok', { x: q.x, v: .3 }); }
  tap() { this.swing(this.to > .5 ? 0 : 1); }
  dragStart(q) { q.dr = q.x0 < this.x ? -1 : 1; this.dr++; S.play('creak', { x: this.x, v: .3 }); }   // 두 손으로 양쪽 문을 함께 열 수 있게 방향은 손가락마다
  dragging(q) { W.rubbed(); this.o = clamp(this.o + q.dx * q.dr / 120, 0, 1); this.to = this.o; this.v = 0; }
  dragEnd(q) { const v = q.vx * q.dr; this.dr = Math.max(0, this.dr - 1); if (!this.dr) this.swing(v > 220 ? 1 : v < -220 ? 0 : this.o > .4 ? 1 : 0); }
  swing(to) { this.to = to; this.gap = 0; S.play(to ? 'dooropen' : 'doorclose', { x: this.x, v: .7 }); this.idle = 0; }
  update(dt) {
    this.kv = clamp(this.kv, -2.2, 2.2); this.spring(dt); this.shk = Math.max(0, this.shk - dt); const f = this.f; if (!this.dr) { this.gap = Math.max(0, this.gap - dt); const to = this.gap > 0 && this.to < .5 ? .33 : this.to; this.v += ((to - this.o) * 95 - this.v * 12) * dt; this.o = clamp(this.o + this.v * dt, 0, 1.05); if (this.o === 0) this.v = 0; }
    if (f) f.hide = this.o < .035; if (this.o > .45 && !this.was) { this.was = 1; this.shown(f); } else if (this.o < .03 && this.was) { this.was = 0; S.play('door', { x: this.x, v: .5 }); this.shk = .2; if (f) this.dress(f); }
    if (f && f.mode === 'sleep') { this.fresh = false; if (this.to < .5 && !this.dr) this.swing(1); return; }   // 옷장 속에서 잠들면 문을 열어 둬요
    if (this.was) { this.idle = (this.idle || 0) + dt; if (f && this.fresh && this.idle > 3.4 && !this.dr) { this.fresh = false; this.swing(0); f.laugh(); } else if (!f && this.idle > 14) this.swing(0); return; }
    if (!f) return; this.rt -= dt; if (this.rt > 0) return; this.rt = rnd(1, 1.9); this.rn++; if (this.rn > 6) { this.swing(1); return; } if (this.rn % 3 === 2) { this.gap = 1.15; S.play('creak', { x: this.x, v: .35 }); S.play('giggle', { x: this.x, v: .3, p: f.low, d: .3 }); f.lookAt = null; return; } this.shk = .5; S.play('tumble', { x: this.x, v: .5, p: rnd(.9, 1.2) }); if (chance(.5)) S.play('giggle', { x: this.x, v: .2, p: f.low, d: .25 });
  }
  dress(f) { this.rn = 0; this.rt = .9; this.worn = true; wear(f, this.gi++); }
  shown(f) { this.idle = 0; if (!f || !this.worn) return; this.worn = false; f.hide = false; const x = f.s.cx, y = f.s.cy - f.h * .2; f.shut = 0; f.gape(.9, 1.7); f.s.squash(-420); FX.stars(x, y, 8); FX.ring(x, y, 240, [1, .95, .7], .45, .7); S.play('tada', { x, v: .6 }); V.say(`까꿍! ${J(f.name, '을')} 찾았어요!`, { again: 30, gap: 1 }) || f.say(['까꿍!', '히히!'], { again: 3 }); W.after(.5, () => f.laugh(true), f); W.after(2.3, () => { if (this.f !== f || this.to < .5 || !awake(f)) return; f.leave(); f.hide = false; f.bedOk = 0; f.lane = 736; f.launch(rnd(-190, -110), -620); f.lane = 740; S.play('boing', { x, v: .5, p: f.low }); }, f); }
  // ---- 그리기 ---- 문이 열리면 문 모양대로 속을 그리고, 문짝은 경첩을 따라 돌려요
  px(v) { return this.x + (v - 327) * RS + (this.shk > 0 ? Math.sin(W.t * 62) * 3.4 * Math.min(1, this.shk * 4) : 0); }
  py(v) { return this.y - (1000 - v) * RS * this.k; }
  draw(R) {
    if (!this.A.ready) return; W.shadow(this.x, this.y - 6, RW * .96, .26, 34); R.spr(this.A, this.px(327), this.y, RW, RH * this.k, { ay: 1 }); if (this.o < .02 || !this.B.ready) return;
    const n = 15; R.use(this.B); R.room(n * 2, (n - 1) * 6); const b = R.nv, c = col(.96, .94, .96); for (let i = 0; i < n; i++) { const x = lerp(62, 592, i / (n - 1)), t = doorTop(x) + 2, u = lerp(64, 580, i / (n - 1)) / 646; R.v(this.px(x), this.py(t), u, (t + 34) / 1000, c); R.v(this.px(x), this.py(880), u, .872, c); } quads(R, b, n);
  }
  // 문짝 하나. (k0,k1)은 경첩에서 떨어진 정도, (v0,v1)은 위아래에서 안으로 들어간 길이
  leaf(R, s, cs, sn, k0, k1, m0, m1, T, c0, c1) {
    const n = 8, hx = s < 0 ? 62 : 592; R.use(T || R.white); R.room(n * 2, (n - 1) * 6); const b = R.nv; for (let i = 0; i < n; i++) { const q = i / (n - 1), k = lerp(k0, k1, q), x = hx - s * 265 * k, X = this.px(hx) - s * 265 * RS * k * cs, z = 1 + k * .16 * sn, t = doorTop(x), c = q < .5 ? c0 : c1; R.v(X, this.py(545 + (t + m0 - 545) * z), T ? x / 654 : 0, T ? t / 1000 : 0, c); R.v(X, this.py(545 + (879 - m1 - 545) * z), T ? x / 654 : 0, T ? .879 : 0, c); } quads(R, b, n);
  }
  doors(R) {
    if (this.o < .02 || !this.A.ready) return; const th = this.o * 2.12, cs = Math.cos(th), sn = Math.sin(th), l = 1 - .09 * sn; for (let s = -1; s < 2; s += 2) {
      if (cs > .16) { const c = col(l, l * .98, l * .99); this.leaf(R, s, cs, sn, 0, 1, 0, 0, this.A, c, c); continue; } const e = Math.abs(cs) < .1 ? .1 * (cs < 0 ? -1 : 1) : cs, m = s < 0 ? 1 : .94; this.leaf(R, s, e, sn, 0, 1, 0, 0, null, col(.80 * m, .40 * m, .57 * m), col(.95 * m, .57 * m, .73 * m)); this.leaf(R, s, e, sn, .12, .88, 34, 34, null, col(1 * m, .93 * m, .94 * m), col(1 * m, .93 * m, .94 * m)); this.leaf(R, s, e, sn, .17, .83, 46, 46, null, col(.90 * m, .49 * m, .66 * m), col(.99 * m, .63 * m, .78 * m));
    }
  }
}
// 위아래로 짝지은 점 n쌍을 띠로 잇기
function quads(R, b, n) { const I = R.idx; let k = R.ni; for (let i = 0; i < n - 1; i++) { const a = b + i * 2; I[k++] = a; I[k++] = a + 2; I[k++] = a + 1; I[k++] = a + 2; I[k++] = a + 3; I[k++] = a + 1; } R.ni = k; }

// ================= 장난감 상자 ================= 톡하면 뚜껑이 활짝, 장난감이 퐁퐁. 친구를 넣으면 덜컹덜컹 → 스프링처럼 뿅
const SPIT = ['toy', 'food', 'snow', 'part', 'bomb', 'pillow', 'tool', 'lump', 'scrap'];
const SPOT = [890, 960, 1040, 1100, 1160, 1220, 1275, 1325];   // 침대 위로 떨어지면 누운 친구를 가려서 상자 오른쪽 바닥으로만
class Box extends Thing {
  constructor(p) { super({ x: p.X(TBX), y: TBY, w: 212, h: 182, z: 706, slop: 8, carry: false }); Object.assign(this, { p, A: W.tex('toybox'), B: W.tex('toybox_open'), open: false, bag: [], shk: 0, idle: 0, fly: [], ft: 0, n: 0, put: 0 }); this.fill(); }
  fill() { this.bag = TOYS.slice().sort(() => Math.random() - .5); this.warm(); }
  // 다음 차례 셋은 그림을 미리 읽어 둬요: 튀어나올 때 늦게 나타나지 않게
  warm() { for (const n of this.bag.slice(-3)) warmToy(n); }
  hit(x, y) { return Math.abs(x - this.x) < 106 && y > this.y - (this.open ? 236 : 184) && y < this.y + 6; }
  get f() { return this.p.boxS.in && this.p.boxS.in.isFriend ? this.p.boxS.in : null; }
  down(q) { this.boing(-5); S.play('tok', { x: q.x, v: .4, p: .8 }); }
  tap() { if (this.f) { this.burst(); return; } if (!this.open) this.lid(true); this.pop(this.n++ ? 1 : 2); }
  dragEnd(q) { if (q.y - q.y0 > 40 && this.open && !this.f) this.lid(false); else this.tap(); }
  // 깨어난 상자의 입에 장난감을 대면 우물우물하다가 꿀꺽 넣어요: 뱉으면 닫힌 상자를 정리할 수 없어서
  gulp(t) { if (this.f || !t.toy || t.kind !== 'toy') return false; t.leave(); t.hide = false; this.p.def.boxIn(this.p, t); return true; }
  lid(on) { if (this.open === on) return; this.open = on; this.idle = 0; this.kv += on ? 8 : -7; S.play(on ? 'lidopen' : 'doorclose', { x: this.x, v: .8 }); if (on) FX.sparkle(this.x, this.y - 150, 6, 70); else FX.dust(this.x, this.y, .6); }
  toys(all) { const p = this.p; return W.things.filter(t => t.kind === 'toy' && t.toy && !t.dead && !t.ghost && (all || t.x > p.x && t.x < p.x + p.w)); }
  next() { const has = new Set(W.things.filter(t => t.toy && !t.ghost).map(t => t.toy)); for (let n = 0; n < 2; n++) { while (this.bag.length) { const a = this.bag.pop(); if (!has.has(a)) return a; } this.fill(); } return this.bag.pop(); }
  pop(n) { for (let i = 0; i < n; i++) W.after(.12 + i * .26, () => { if (this.open && !this.f) this.one(); }, this); }
  one(name) {
    const L = this.toys(true), old = L.filter(t => !t.held && !t.to && !t.slot && !t.ptr); if (L.length >= 9 && old.length) this.back(old.reduce((a, b) => (a.born || 0) <= (b.born || 0) ? a : b)); name = name || this.next(); if (!name) return null; const x = this.x + rnd(-34, 34), to = this.spot(L), t = makeToy(name, x, this.y - 104, { vx: (to - x) / 1.02, vy: -rnd(930, 1060), lane: rnd(728, 768) }); if (!t) return null;
    this.warm(); t.born = W.t; t.boxT = W.t + 3; t.k = .3; t.z = 707; t.vr = rnd(-4, 4); this.boing(6); S.play(t.snd || 'tok', { x, v: .6, p: rnd(.95, 1.15) }); S.play('tumble', { x, v: .3, p: 1.3 }); FX.stars(x, this.y - 170, 3); this.idle = 0; for (const f of W.friends) if (awake(f) && !f.lookAt && Math.abs(f.s.cx - x) < 600) { f.lookAt = t; W.after(1.5, () => { if (f.lookAt === t) f.lookAt = null; }, f); } return t;
  }
  // 떨어질 자리: 장난감과 친구가 가장 적은 곳으로. 겹치지 않아야 하나하나 잡기 쉬워요
  spot(L) { let b = 0, v = 1e9; for (const s of SPOT) { const x = this.p.X(s); let n = Math.random() * .7; for (const t of L) if (!t.slot && !t.to) n += Math.max(0, 1 - Math.abs(t.x - x) / 130); for (const f of W.friends) if (f.mode === 'free') n += Math.max(0, 1.6 - Math.abs(f.s.cx - x) / 90); if (n < v) { v = n; b = x; } } return b + rnd(-22, 22); }
  back(t) { if (!W.seen(t.x, 100)) { W.remove(t); return; } t.fixed = t.ghost = true; this.fly.push({ t, x: t.x, y: t.y, k: 0 }); }
  // 다른 방에서 온 것(오리·음식·눈덩이…)은 상자 것이 아니라서 우물우물하다가 퉤! 음식은 깨어 있는 친구 입 쪽으로 날아가요
  spit(t) {
    if (t.kind === 'lump') { W.remove(t); this.lid(true); this.idle = 0; this.shk = .5; S.play('foampop', { x: this.x, v: .5 }); for (let i = 0; i < 8; i++) W.after(.3 + i * .13, () => { FX.bubbles(this.x + rnd(-50, 50), this.y - 130, 1, { life: 1.8 }); if (i % 3 === 0) { this.boing(4); S.play('foampop', { x: this.x, v: .2, p: 1.2 }); } }, this); return; }
    this.lid(true); this.idle = 0; this.shk = .5; this.boing(-6); S.play('tumble', { x: this.x, v: .45, p: 1.2 }); t.hide = true; t.vx = t.vy = 0; W.after(.55, () => {
      const x = this.x, y = this.y - 104; let f = null, bd = 700; t.hide = false; for (const q of W.friends) { const d = Math.abs(q.s.cx - x); if (awake(q) && !q.hide && d < 700) { q.lookAt = t; W.after(1.2, () => { if (q.lookAt === t) q.lookAt = null; if (awake(q) && !q.chew) q.laugh(true); }, q); if (d < bd && d > 70 && t.kind === 'food') { bd = d; f = q; } } }
      const m = f && f.pt('m', P2); t.x = x; t.y = y; t.z = 707; t.boxT = W.t + 3; t.lane = rnd(744, 762); t.on = false; t.sleep = 0; t.rest = null; t.k = .4; t.vr = rnd(-5, 5); t.vx = f ? (m.x - x) / .8 : (this.spot(this.toys(true)) - x) / 1.02; t.vy = f ? (m.y + t.h / 2 - y) / .8 - 1000 : -rnd(930, 1040); this.boing(10); S.play('spit1', { x, v: .6, p: .7 }); FX.stars(x, this.y - 170, 3);
    }, t);
  }
  // 장난감을 모두 넣으면: 뚜껑이 탁 닫히고 다 같이 신나요
  tidy() { this.put = 0; W.after(.35, () => { if (this.f || this.fly.length || this.toys().length) return; this.lid(false); S.play('tada', { x: this.x, v: .7 }); FX.confetti(this.x, this.y - 150, 16); FX.stars(this.x, this.y - 150, 8); V.say(['와, 멋져요!', '최고예요!'], { again: 40, gap: 1 }); for (const f of this.p.def.here(this.p)) if (awake(f)) W.after(rnd(.1, .6), () => { if (!awake(f)) return; if (f.slot) f.s.push(0, -300); else f.hop(0, 1.2); f.laugh(true); }, f); }, this); }
  burst() { const f = this.f; if (!f) return; this.lid(true); f.leave(); f.hide = false; f.lane = 746; f.bedOk = W.t + 5; f.launch(rnd(-360, 200), -1260, rnd(-6, 6)); this.boing(12); S.play('boing', { x: this.x, v: .9, p: f.low }); S.play('whee', { x: this.x, v: .33, p: f.low }); FX.confetti(this.x, this.y - 170, 12); W.shake(4); this.pop(1); f.say(['여기 숨었지롱!', '까꿍!', '히히, 장난이야!'], { again: 6 }); V.say(`${J(f.name, '이')} 나왔어요! 고마워요!`, { again: 90, gap: 2 }); }
  update(dt) {
    this.spring(dt); this.shk = Math.max(0, this.shk - dt); const f = this.f; for (let i = this.fly.length - 1; i >= 0; i--) { const q = this.fly[i], t = q.t; q.k += dt * 1.5; const k = smooth(0, 1, q.k); t.x = lerp(q.x, this.x, k); t.y = lerp(q.y, this.y - 110, k) - Math.sin(Math.PI * k) * 190; t.z = q.k > .6 ? 707 : 3000; t.k = 1 - .6 * k; t.rot += dt * 7; if (q.k >= 1) { this.fly.splice(i, 1); W.remove(t); S.play('tok', { x: this.x, v: .4, p: .8 }); this.boing(-3); if (this.put > 2 && !this.fly.length && !this.toys().length) this.tidy(); } }
    if (!f) { if (this.open && (this.idle += dt) > 16 && !this.fly.length) this.lid(false); return; } const o = this.ft, t = this.ft += dt, at = s => o < s && t >= s; if (at(.35)) f.laugh(); if (at(1.15)) { this.lid(false); f.hide = true; } if (at(1.6) || at(2.15) || at(2.7)) { this.shk = .42; this.boing(4); S.play('tumble', { x: this.x, v: .6, p: rnd(.9, 1.2) }); } if (at(1.9)) S.play('giggle', { x: this.x, v: .3, p: f.low }); if (at(3.2)) this.burst();
  }
  draw(R, rim) {
    const T = this.open ? this.B : this.A; if (!T.ready || rim && !this.open) return; const s = this.w / 587 * (this.open ? 1.053 : 1), k = this.k, x = this.x + (this.shk > 0 ? Math.sin(W.t * 55) * 5 : 0), w = T.w * s * (2 - k), r = this.shk > 0 ? Math.sin(W.t * 41) * .03 : 0; if (!rim) W.shadow(this.x, this.y - 4, 214, .28, 30); if (rim) R.spr(T, x, this.y, w, 282 * s * k, RIM); else R.spr(T, x, this.y, w, T.h * s * k, { ay: 1, rot: r });
  }
}
const RIM = { ay: 1, uv: [0, 358 / 640, 1, 1] };

// ================= 꿈 방울 ================= 자는 친구 위에 둥실. 오늘 먹은 것, 같이 논 친구, 별과 달이 보여요
class Dream extends Thing {
  constructor(p, n) { super({ w: 112, h: 112, z: 2800, hide: true, drag: false }); Object.assign(this, { p, T: W.R.target(160, 160), f: null, g: 0, wait: 0, tx: null, fr: null, t: 0, n }); }
  hit(x, y) { return this.g > .4 && Math.hypot(x - this.x, y - this.y + 56) < 68; }
  start(f) { this.f = f; this.hide = false; this.g = 0; this.wait = rnd(1.4, 2.4); }
  // 무슨 꿈을 꿀까: 방금 먹은 것 → 옆 친구 → 별·달·곰인형
  next() { const m = this.p.menu, n = this.n++, o = W.friends.filter(o => o !== this.f && !o.hide && !o.under && !o.glass); this.fr = null; if (n % 3 === 1 && o.length) { this.fr = pick(o); this.shot(this.fr); return; } this.nm = n % 3 === 0 && m.length ? m[(n / 3 | 0) % m.length] : DREAMS[(this.p.dn = (this.p.dn === undefined ? Math.random() * 6 | 0 : this.p.dn + 1)) % DREAMS.length]; this.tx = W.tex(this.nm); if (!this.tx.ready) this.tx = W.tex(this.nm = 'sky_moon'); }
  shot(f) { const R = W.R, z = Math.max(f.w, f.h) * 1.06; R.into(this.T, 160, 160, [0, 0, 0, 0]); R.setView(f.s.cx - z / 2, f.s.cy - z / 2, z, z, true); f.skin.draw(f.s, SOFT); R.out(); }
  update(dt) {
    const f = this.f; if (!f) return; if (f.under && f.mode === 'sleep' && !f.dead && !f.hide) { this.g = Math.max(0, this.g - dt * 5); return; } if (f.dead || f.mode !== 'sleep' || f.hide) { this.g -= dt * 5; if (this.g <= 0) { this.f = null; this.hide = true; } return; } if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) { this.next(); this.t = rnd(9, 13); S.play('bubble', { x: this.x, v: .2, p: 1.3 }); } }
    else { this.g += ((this.t > .4 ? 1 : 0) - this.g) * Math.min(1, dt * 5); this.t -= dt; if (this.t <= 0) { this.next(); this.t = rnd(9, 13); } } const h = f.s.at(f.curled ? .34 : .5, .02, P1), k = Math.min(1, dt * 4); this.hx = h.x; this.hy = h.y; const x = h.x + 6 + Math.sin(W.t * .8 + this.n) * 7, y = h.y - 34 + Math.sin(W.t * 1.3) * 6; if (this.g < .05) { this.x = x; this.y = y; } this.x += (x - this.x) * k; this.y += (y - this.y) * k;
  }
  tap() {
    const f = this.f, x = this.x, y = this.y - 56; if (!f) return; S.play('bubpop', { x, v: .4 }); S.play('star', { x, v: .4, d: .05 }); FX.ring(x, y, 170, [1, 1, 1], .35, .9); FX.stars(x, y, 9, { sp: 260, g: 190, life: 1.4, z: 2 }); FX.sparkle(x, y + 30, 5, 50, { z: 2 }); this.g = 0; this.wait = rnd(4, 6); f.s.squash(-170); f.gape(.35, 1.25);
    this.p.def.real(this.p, f, this.fr, this.nm, x, y); W.after(.4, () => { if (f.mode === 'sleep') { const h = f.pt('f', P1); FX.hearts(h.x, h.y, 2); } }, f);
  }
  draw() { }
  over(R) {
    const g = this.g; if (g < .03) return; const x = this.x, y = this.y - 56, s = 118 * g * (1 + Math.sin(W.t * 2.1) * .02), hx = this.hx, hy = this.hy; for (let i = 1; i < 3; i++) FX.icon(K.ball, lerp(hx, x, i * .30), lerp(hy + 12, y + 50, i * .36), (7 + i * 6) * g, [.93, .96, 1], .85);
    FX.icon(K.glow, x, y, s * 1.7, [.75, .85, 1], .30, 0, true); FX.icon(K.ball, x, y, s, [.90, .94, 1], .62); const T = this.fr ? this.T : this.tx; if (T && (this.fr || T.ready)) { const m = s * .60, r = T.h / T.w || 1; R.spr(T, x, y + 2, r > 1 ? m / r : m, r > 1 ? m : m * r, { rot: Math.sin(W.t * 1.7) * .10 }); } FX.icon(K.bubble, x, y, s * 1.06, [1, 1, 1], .95);
  }
}
const DREAMS = ['fo_star', 'sky_moon', 'teddy', 'fo_cake', 'fo_lolly', 'fo_cotton'];

const LIT = [.93, .85, .80];     // 등불만 켠 방의 밝기
export default {
  id: 'bed', name: '침실', w: 1400, band: [716, 772], music: 'bed', get stops() { return W.vw < 1200 ? [560, 860] : [700]; }, avoid: [[40, TBX + 122, 0], [TBX + 122, 1330, 2]],
  lamp: (p, f) => p.sunK > .5 ? null : lampLight(p, f),
  bandAt(x) { const u = x - this.x; return u > BX - 40 && u < BX + BW + 30 ? [746, 776] : this.band; },
  // 어두워지면 하나둘 침대로 올라가요
  lure(p, f) { const dark = W.night > .55 || p.darkK > .6; if (p.morn || f.mud > .1 || !dark && !chance(.10) || p.seats.some(s => s.in && s.in.under)) return null; const s = p.seats.find(s => !s.in && !(s.hold > W.t)); if (!s) return null; s.hold = W.t + 9; return { x: s.cx, lane: 718, done: f => this.climb(p, f, s) }; },
  climb(p, f, s) { if (s.in || f.busy) return; f.s.squash(320); W.after(.12, () => { if (f.mode !== 'free' || s.in) return; f.bedOk = W.t + 3; f.s.push(0, -800); S.play('hop', { x: f.x, v: .5 }); W.after(.26, () => { if (f.mode === 'free' && !s.in) f.put(s); }, f); }, f); },
  // 바닥이 붐비면 셋째부터는 스스로 침대로 올라가고, 침대나 상자를 막아선 친구는 오른쪽 빈자리로 비켜요(방금 만진 친구는 그대로). 오른쪽에 몸이 안 들어가면 침대 앞으로, 침대까지 가득 차면 하나만 오른쪽에 있으면 돼요
  // 침대로는 가장 가까운 친구가 뒷줄(718)로, 오른쪽으로는 가장 오른쪽 친구가 앞줄(770)로 가서 서로 막히지 않아요(friend.js bump는 줄이 46 넘게 다르면 안 밀어요). 한 번 옮긴 친구는 10초쯤 쉬어요. 침대도 오른쪽도 다 찼는데 등이나 누운 친구를 가리고 선 친구(z)는 부엌으로 놀러 가요
  // avoid 첫 칸의 셋째 수에는 지금 거기 선 수를 적어 둬요: 안에 있는 친구는 여기서만 옮기고, 밖에 있는 친구는 새로 들어오지 않아요
  host(p, dt) {
    if (W.ask || (p.hoT = (p.hoT || 1.5) - dt) > 0) return; p.hoT = 1.1; if (Dir.nap || p.napOn || p.morn || W.cam.to || W.focus || !W.seen(p.X(700), 0)) return;
    const E = TBX + 122, L = p.seats.filter(s => !s.in && !(s.hold > W.t)), F = W.friends.filter(f => f.mode === 'free' && !f.hide && f.s.cx > p.x && f.s.cx < p.x + p.w), R = F.filter(f => f.s.cx - p.x >= E), n = this.avoid[0][2] = F.length - R.length, ok = p.seats.every(s => s.in) ? F.length - 1 : 0; let b = null, s = null, r = null, z = null, v = 1e4;
    for (const f of F) {
      if (f.act || f.ptr || f.air || f.hid || f.sup || f.pausedMind || f.hoU > W.t || W.t - f.tchT < 14 || f.down2 > W.t) continue; const x = f.s.cx - p.x, l = x < E; if (x - f.w * .42 < LX + 40 || l && ok && R[1]) z = f;
      if (l && (x > TBX - 106 || n > ok || z === f) && (!r || f.s.cx > r.s.cx)) r = f; if ((l || F.length > 2) && !(f.mud > .1)) for (const q of L) { const d = Math.abs(f.s.cx - q.cx) + rnd(60); if (d < v) { v = d; b = f; s = q; } }
    }
    const fit = r && (!R.length || !R[1] && (R[0].w + r.w) * .36 < p.w - E - Math.max(R[0].w, r.w) * .5); if (b && (F.length > 2 || L.length > 1 || r && !fit)) { s.hold = W.t + 9; b.walk(s.cx, f => this.climb(p, f, s), 718); b.hoU = W.t + 10; return; } if (z && !fit) { z.walk(p.x - z.w * .5 - 110, null, 750); z.hoU = W.t + 10; return; } if (!r || !fit && r.s.cx - p.x < TBX - 106) return;
    let X = 0, m = -1; for (const x of fit ? ROOMY : FRONT) { let e = 1e4; for (const o of F) if (o !== r) e = Math.min(e, Math.abs((o.act && o.act.x || o.s.cx) - p.X(x))); if (e > m) { m = e; X = x; } } r.walk(p.X(X), null, 770); r.hoU = W.t + 10;
  },
  // 침실로 넘어오는 동안 둘쯤 먼저 침대에 올라가 있어요: 하나는 이불 속에 숨고 하나는 앉아서(불을 껐으면 쌔근쌔근). 한 자리는 유주 몫으로 비워 둬요
  greet(p) {
    if (W.ask || Dir.nap || p.napOn || p.morn || W.seen(p.X(QX), 60) || W.seen(p.X(QX + QW), 60)) return; let n = 2 - p.list().length; if (n <= 0) return; const Z = p.seats.filter(s => !s.in).sort(() => Math.random() - .5);
    for (const f of W.friends.filter(f => f.mode === 'free' && f.id !== 'yuju' && !f.hide && !f.air && !f.hid && !f.ptr && !f.temp && !f.pausedMind && !(f.mud > .1) && !W.seen(f.s.cx, 140)).sort(() => Math.random() - .5)) { if (n-- <= 0) return; const s = Z.pop(); f.act = null; f.s.stand(s.cx, SY); f.syncXY(); f.put(s); if (p.darkK > .45) f.sleep(true); else if (n) p.quilt.L[s.k] = 2; }
  },
  // 가득 찬 침대에 또 올라오면: 가장 오래 안 만진 친구가 폴짝 내려와 자리를 내줘요
  yield1(p, f) {
    let b = null, m = 1e9; for (const s of p.seats) { const o = s.in; if (!o || !awake(o) || o.under || o.ptr || W.t - o.tchT < 4) continue; const t = o.tchT || 0; if (t < m) { m = t; b = o; } } if (!b) return false; const s = b.slot, q = this.calm(p);
    b.offT = W.t + 1.6; b.launch((p.X(1150) - b.s.cx) / .92, -960); b.bedOk = 0; b.lane = 756; b.gape(.6, 1.5); S.play('hop', { x: b.x, v: q ? .2 : .5 }); if (!q) b.say('히히, 비켜줄게!', { again: 6 }) || b.laugh(); f.put(s); return true;
  },
  init(p) {
    roomInit(p, { bg: 'bg_bed', lamp: { x: LX, y: 440 }, win: { x: WX, y: WY, w: WW, h: WW * 640 / 622, tap: q => this.sky(p, q), after: R => this.moon(p, R) }, dark: [.31, .35, .66], auto: false }); p.wind.bg = true;
    Object.assign(p, { lampOn: true, lampK: 1, autoWas: false, darkK: 0, sunK: 1, shutK: 0, beat: { t: -9, n: 0, i: 0, q: 0 }, tune: 0, peeks: 0, cov: 0, gag: null, menu: [], treats: [], fling: [], drawn: 0, moonT: 0, moonN: 0, sw: 1, clk: 0 });
    this.lampInit(p); this.bedInit(p); p.dl = W.add(new Drape(p, -1), p); p.dr = W.add(new Drape(p, 1), p); p.clock = W.add(new Clock(p), p); p.orgel = W.add(new Orgel(p), p); p.dreams = [0, 1, 2].map(i => W.add(new Dream(p, i), p));
    p.robeS = W.slot({ key: 'robe', tug: true, x: p.X(RBX - 92), y: 360, w: 184, h: 240, pad: 6, z: 600.5, noSh: true, accept: t => t.isFriend, put: f => { const r = p.robe, y = RBY - 122 * RS; f.sitAt(p.X(RBX), y, { floor: y, k: .12, big: clamp(258 / (f.H1 * f.sizeTo), .6, 1.02) }); f.hide = false; r.fresh = true; r.idle = 0; if (r.to < .5) r.swing(1); S.play('tumble', { x: r.x, v: .5 }); }, out: f => { f.hide = false; p.robe.worn = false; if (p.robe.to < .5) p.robe.swing(1); } }); p.robe = W.add(new Robe(p), p);
    const fits = t => !p.box.f && (t.toy ? t.kind === 'toy' : SPIT.includes(t.kind) && !t.hook && !t.up && t.w < 190); W.bin({ x0: p.X(TBX - 88), x1: p.X(TBX + 88), mouth: 548, bottom: 690, z: 706.4, take: t => !t.isFriend && !(t.boxT > W.t) && fits(t), got: t => { t.ins = null; this.boxIn(p, t); } });   // 위에서 떨어뜨려도 쏙
    p.boxS = W.slot({ key: 'box', x: p.X(TBX - 86), y: 470, w: 172, h: 220, pad: 6, z: 706.4, noSh: true, accept: t => t.isFriend ? !p.boxS.in : fits(t), put: t => this.boxIn(p, t), out: t => { if (t.isFriend) { t.hide = false; p.box.ft = 0; } } }); p.box = W.add(new Box(p), p);
    p.layers = [{ z: 565, draw: R => this.rod(p, R) }, { z: 601, draw: R => p.robe.doors(R) }, { z: 649, draw: R => { p.quilt.feet(R); p.quilt.bum(R); } }, { z: 707.6, draw: R => p.box.draw(R, true) }]; p.rugT = W.tex('rug'); DREAMS.forEach(n => W.tex(n)); GEAR.forEach(g => W.tex('chars/acc_' + g[0] + '.webp')); this.rodT = W.tex('curtains'); this.moonA = W.tex('moonpil'); this.moonB = W.tex('fc_happy'); this.moonC = W.tex('fc_mouth'); this.moonD = W.tex('fc_cheeks');
    // 별: 어두울 때 벽과 천장을 천천히 흘러가요 [x, y, 크기, 빠르기, 박자]
    p.stars = new Float32Array(34 * 5); for (let i = 0; i < 34; i++) { const s = p.stars, k = i * 5; s[k] = i / 34 * 1500 + rnd(-30, 30); s[k + 1] = 16 + Math.pow(Math.random(), 1.25) * 330; s[k + 2] = rnd(9, 27); s[k + 3] = rnd(9, 24); s[k + 4] = rnd(6); }
    p.mine = new Float32Array(60 * 4); p.mineN = 0;   // 유주가 그린 별 [x, y, 크기, 태어난 때]
    W.on('toymore', (n) => { W.after(1.2, () => { if (!p.box.f) { p.box.lid(true); p.box.one(n); } }, p.box); });
  },
  boxIn(p, t) {
    const b = p.box, y = TBY - 18; if (!t.isFriend && !t.toy) { t.slot = null; p.boxS.in = null; b.spit(t); return; } if (!t.isFriend) { t.ghost = true; S.play('tumble', { x: b.x, v: .5, p: 1.2 }); b.boing(-5); b.lid(true); b.idle = 9; b.put++; t.slot = null; p.boxS.in = null; b.back(t); return; }
    b.lid(true); b.ft = 0; t.sitAt(b.x, y, { floor: y, k: .13, big: clamp(208 / (t.H1 * t.sizeTo), .45, .95) }); S.play('tumble', { x: b.x, v: .6 }); b.boing(-6);
  },

  // ================= 등 =================
  lampInit(p) {
    const L = p.lamp, T = W.tex('lamp'), x = p.X(LX); W.add(new Prop({ art: 'nstand', x, y: 702, w: 146, h: 109, z: 597, sh: 1, snd: 'wood', jig: 4 }), p); Object.assign(L, { x, y: 607, w: 104, h: 199, z: 599, ay: 1, pad: 0 }); L.hit = (a, b) => Math.abs(a - x) < 60 && b > 398 && b < 604; L.tap = () => this.click(p);
    L.draw = R => { const k = p.lampK, d = 1 - p.sunK * .7, y = L.y; if (!T.ready) return; const g = lerp(.82, 1, k), X = x + Math.sin(L.rot) * 150; if (k > .03) FX.icon(K.glow, X, y - 155, 330, [1, .80, .45], .42 * k * d, 0, true); W.shadow(x, y - 3, 74, .25, 12); R.spr(T, x, y, 104 * (2 - L.k), 199 * L.k, { ay: 1, rot: L.rot, c: col(g, g * lerp(.97, 1, k), lerp(.92, 1, k)) }); if (k > .03) { FX.icon(K.glow, X, y - 155, 150, [1, .93, .66], .75 * k, 0, true); W.light(x, y - 150, 720, [.42, .30, .14], k * (1 - p.sunK)); W.light(x, y - 150, 260, [.5, .42, .3], k * (1 - p.sunK)); } };
  },
  // 톡: 꺼지면 방이 남색이 되고 천장에 별이 흘러요. 낮이면 커튼도 저절로 스르륵 닫혀요
  click(p, by) {
    p.lampOn = !p.lampOn; p.lampBy = W.t; p.lamp.vr = 1.3; p.lamp.boing(-5); S.play('click', { x: p.lamp.x }); W.emit('lamp', p, p.lampOn);
    if (p.lampOn) { S.play('ding', { x: p.lamp.x, v: .2, p: .8 }); if (p.autoC) { p.autoC = 0; p.dl.go(0); p.dr.go(0); } return; } if (W.night < .5 && p.shutK < .7) { p.autoC = 1; p.dl.go(1); p.dr.go(1); }
    if (!by) W.gaze = { x: p.X(700), y: 60, t: W.t + .3 }; for (const f of this.here(p)) if (awake(f)) W.after(rnd(1.2, 3), () => { if (p.darkK > .5 && awake(f) && !f.under) { f.gape(.9, 1.6); f.shut = 1; f.lidT = 2; f.slp = Math.max(f.slp || 0, .1); S.play('yawn', { x: f.x, v: .16, p: f.low }); } }, f);
  },
  here: p => W.friends.filter(f => f.s.cx > p.x && f.s.cx < p.x + p.w && !f.hide && !f.glass),

  // ================= 침대 =================
  bedInit(p) {
    const X = p.X, b = p.frame = W.add(new Prop({ art: 'bed', x: X(BX + BW / 2), y: BB, w: BW, h: 633 * BK, z: 600, sh: 1, bg: true }), p); b.hit = (x, y) => { const u = x - X(BX); return u > 0 && u < BW && y < BB && y > (u < 100 ? BT : u > 586 ? BT + 133 : MY - 14); };
    b.tap = q => { const z = this.calm(p); this.jump(p, q.x, 520); for (const f of p.list()) if (f.mode === 'slot') { f.s.push(rnd(-40, 40), z ? -150 : -430); if (!z && chance(.5)) f.laugh(); } }; p.list = () => p.seats.map(s => s.in).filter(Boolean);
    p.seats = SEAT.map((c, k) => W.slot({ key: 'bed' + k, bed: true, tug: true, k, cx: X(c), sx: X(c), x: X(c - 84), y: 396, w: 168, h: 236, pad: 22, z: 640 + k, noSh: true, accept: t => t.isFriend, put: f => this.lie(p, p.seats[k], f), out: f => this.off(p, p.seats[k], f), tap: (f, z, q) => this.touch(p, f, z, q), rub: (f, u, v, l, q, tool) => this.stroke(p, f, l, q, tool) })); p.quilt = W.add(new Quilt(p), p);
    // 매트리스는 트램펄린: 놓인 높이만큼 통통 튀다가 이불 속으로 쏙
    p.top = W.top({ x0: X(BX + 44), x1: X(BX + BW - 40), y: MY + 2, z: 655, tol: 42, no: t => !!t && t.isFriend && (!!t.slot || t.offT > W.t || !(t.mode === 'held' || t.thrown || t.flew || t.bedOk > W.t || t.sup === p.top)), hit: (t, v) => this.jump(p, t.isFriend ? t.s.cx : t.x, v, t) });
    p.nest = W.slot({ x: X(208), y: 486, w: 110, h: 100, pad: 12, accept: t => t.kind === 'pillow', put: t => { t.x = X(262); t.y = 590; t.rot = -.16; t.z = 611; S.play('flop', { x: t.x, v: .5 }); } }); p.pils = [W.add(new Pillow({ x: X(262), y: 590, lane: 748 }), p), W.add(new Pillow({ x: X(1128), y: 752, lane: 752, tint: col(1, .90, .97) }), p)]; p.pils[0].put(p.nest);
  },
  // 조용히 해야 하는 때: 불이 꺼졌거나 누가 자고 있어요
  calm: (p, t) => p.darkK > .45 || p.seats.some(s => s.in && s.in !== t && s.in.mode === 'sleep'),
  // 낮에 던지거나 뛰어오르면 통통! 살살 눕히거나 조용한 때는 이불만 폭 꺼져요
  jump(p, x, v, t) {
    const b = p.frame, k = clamp(v / 1300, .1, 1), soft = !(t && t.hopB > W.t) && (this.calm(p, t) || !!t && !t.thrown && !t.flew && v < 820); b.boing(-1 - 3 * k); p.quilt.push(x, 150 + 420 * k, 70); if (soft) S.play('cloth', { x, v: .25 + .3 * k, p: .8, gap: .1 }); else S.play('tramp', { x, v: .2 + .6 * k, p: rnd(.95, 1.1), gap: .06 }); for (const s of p.seats) if (s.in && s.in !== t && v > 300) { const f = s.in; f.s.push(0, -clamp(v * .32, 60, 420) * (soft ? .35 : 1) * (1 - Math.min(.7, Math.abs(f.s.cx - x) / 700))); if (!soft && f.mode !== 'sleep' && chance(.4)) f.laugh(); }
    for (const o of W.things) if (o.rest === p.top && o !== t && o.on && v > 300 && !soft) { o.vy = -v * .4; o.on = false; o.sleep = 0; } if (!t || t.slot) return; if (!t.isFriend) { if (v > 260) t.vy = -v * (soft || t.kind === 'food' ? .16 : .62); return; } if (soft) { t.thrown = t.flew = false; t.bedOk = W.t + 2; return; } if (v > 340) { t.s.setV(clamp(t.s.vcx, -260, 260) * .8, -v * .72); t.bedOk = W.t + 2; if (v > 560) t.laugh(true); }
  },
  lie(p, s, f) {
    const Q = p.quilt; const H = f.H1 * f.sizeTo; f.sitAt(s.cx, SY, { floor: SY, lean: LEAN[s.k], k: .11, big: clamp(Math.min(Math.sqrt(50000 / (H * H * f.m.ar)), 252 / H), .6, 1.15) }); Object.assign(f, { bedT: 0, slp: 0, under: false, hidT: 0, toeK: 0, toeW: 0, gUp: false, bum: false, pkT: 0, tnT: 0, rtT: 0, yw: 0, lazy: 0, lidK: 0, lidT: 0, ftW: 0, layT: W.t + .7, thrown: false, flew: false, lane: 696 }); const K = f.skin; K.who = f; if (K.draw !== lidDraw) { K.dr0 = Object.hasOwn(K, 'draw') ? K.draw : null; K.draw = lidDraw; } Q.L[s.k] = 1;
    for (let i = 0; i <= NX; i++) { const d = Math.abs(Q.X0 + QW * i / NX - s.cx) / (f.w * .5); if (d < 1.2) { Q.e[i] = Math.max(Q.e[i], lerp(646, Q.e[i], smooth(.7, 1.2, d))); Q.ev[i] = 0; } } this.arrange(p); if (!W.seen(s.cx, 40) || W.n < 9) { f.applySize(f.sizeTo); f.s.set(s.sx, SY - f.s.foot, f.curled ? 0 : LEAN[s.k]); f.syncXY(); Q.e.fill(560); return; } S.play('cloth', { x: f.x, v: .5, p: .85 }); S.play('flop', { x: f.x, v: .2, p: f.low * .8, d: .1 }); p.frame.boing(-2); if (f.mode !== 'sleep') W.after(.4, () => { if (f.slot === s && awake(f)) { f.say('따뜻해졌어!', { again: 60 }) || S.play('hum', { x: f.x, v: .35, p: f.low }); f.shut = .7; } }, f);
  },
  // 넓은 친구와 홀쭉한 친구가 서로 가리지 않게 조금씩 비켜 앉아요
  arrange(p) {
    const L = p.seats.filter(s => s.in), n = L.length, w = L.map(s => s.in.H1 * s.in.m.ar * s.in.sizeTo), x = L.map(s => s.cx - p.x); if (!n) return;
    for (let t = 0; t < 14; t++) { for (let i = 1; i < n; i++) { const d = (w[i - 1] + w[i]) * .47 - x[i] + x[i - 1]; if (d > 0) { x[i - 1] -= d / 2; x[i] += d / 2; } } x[0] = Math.max(x[0], QX + w[0] * .5 + 8); x[n - 1] = Math.min(x[n - 1], QX + QW - w[n - 1] * .5 + 4); } L.forEach((s, i) => { s.sx = p.x + x[i]; if (!s.in.gUp && s.in.seat) s.in.sitAt(s.in.under ? this.inX(p, s.in) : s.sx, SY, s.in.seat); });
  },
  off(p, s, f) { if (f.gUp) f.s.want = 0; if (f.bum) f.hide = false; Object.assign(f, { under: false, gUp: false, bum: false, pkT: 0, slp: 0, glowT: 0, tnT: 0, lazy: 0, lidK: 0, lane: 748 }); const K = f.skin; if (K.draw === lidDraw) { if (K.dr0) K.draw = K.dr0; else delete K.draw; } K.dr0 = null; if (p.gag && p.gag.f === f) p.gag = null; if (p.quilt.L[s.k] === 2) p.quilt.L[s.k] = 1; p.quilt.push(s.cx, -160, 70); W.after(.05, () => this.arrange(p), p.quilt); },
  // 몸을 톡: 배와 몸은 토닥토닥, 얼굴은 엔진의 반응 그대로
  touch(p, f, z, q) { if (f.under) { this.poke(p, f, q); return true; } if (z === 'nose' || z === 'mouth' || z === 'head') return false; f.s.poke(q.x, q.y, 160); this.pat(p, f, q.x, q.y); return true; },
  // 살살 쓸면 한 번 쓸 때마다 한 박, 빠르게 문지르면 간질간질(엔진)
  stroke(p, f, l, q, tool) { if (tool) return false; if (f.under) { f.toeW = 1; f.tkA = (f.tkA || 0) + l; if (f.tkA > 170) { f.tkA = 0; this.poke(p, f, q); } return true; } if (Math.hypot(q.vx, q.vy) > 460) return false; f.rubA = Math.min(f.rubA, 200); f.stA = (f.stA || 0) + l; if (f.stA > 120 && W.t - p.beat.t > .42) { f.stA = 0; this.pat(p, f, q.x, q.y); } return true; },

  // ================= 토닥토닥 =================
  // 0.35~1.3초 사이로 톡톡(또는 살살 쓸기) = 한 박마다 자장가 한 음, 눈꺼풀이 조금씩 무거워져요. 빠르게 두드리면 간지러워서 번쩍
  pat(p, f, x, y) {
    const B = p.beat, g = W.t - B.t; B.t = W.t; p.quilt.push(x, 110); S.play('flop', { x, v: .26, p: 1.3, gap: .05 }); FX.ring(x, y, 66, [1, 1, .9], .3, .35); if (g < .29) { if (++B.q >= 3) { B.q = 0; B.n = 0; if (f) this.fast(p, f); } return; } B.q = 0; B.n = g < 1.35 ? B.n + 1 : 1; if (g > 8) B.i = 0;
    const T = SONGS[0], m = T[B.i]; B.i = (B.i + 2) % T.length; p.tune = W.t + 5; hum(m, 1.15, .17); if (B.n % 3 === 1) hum(m > 66 ? 48 : 52, 1.6, .06); FX.notes(x, y - 50, 1); if (B.n === 3) V.say(['자장자장', '토닥토닥'], { again: 90, gap: 2 }); const dk = p.darkK > .45, side = B.n % 2 ? 1 : -1;
    for (const o of p.list()) { o.s.wobble(side * (o === f ? 80 : 46)); if (o.mode === 'sleep') { if (o === f && B.n % 4 === 3) { const h = o.pt('f', P1); FX.hearts(h.x, h.y - 10, 1); } continue; } if (!awake(o) || o.under) continue; o.lidT = .35 + (o.slp || 0) * 1.1; this.sleepy(p, o, (o === f ? 1 : .72) * (B.n > 1 ? 1 : .5) * (dk ? .15 : .11), o === f ? .4 : .16); }
  },
  // 졸음 한 눈금: 반쯤 졸리면 하품, 다 차면 스르르 잠들어요
  sleepy(p, f, d, v) { f.slp = (f.slp || 0) + d; if (f.slp > .56 && !f.yw) { f.yw = 1; f.gape(1, 1.7); f.shut = 1.1; S.play('yawn', { x: f.x, v, p: f.low }); } else if (f.slp >= 1) this.doze(p, f); },
  // 눈꺼풀이 무거워져서 스르르 감겼다가 느릿느릿 다시 떠지고, 고개도 꾸벅. 불을 끄고 가만히 두면 혼자서도 조금씩 졸려요
  drowse(p, k, f, dt) {
    const up = awake(f) && !f.under, z = up ? f.slp || 0 : 0, o = f.lidK || 0, to = !up ? 0 : f.lidT > 0 ? z > .5 ? 1 : .22 + z * .4 : z * .42, v = (o > .44 ? 8 : to > o ? 1.6 : .55) * dt; f.lidT = Math.max(0, (f.lidT || 0) - dt); f.lidK = o + clamp(to - o, -v, v); if (f.lidK > .97) f.shut = Math.max(f.shut || 0, .06); if (f.lidK > .05) f.tBlink = Math.max(f.tBlink, .3);
    if (up && !f.gUp && !f.bum && !(f.dizzy > 0) && (z > .3 || f.nod)) { f.nod = z > .3; f.s.want = LEAN[k] - (f.nod && f.lidK > .3 ? .05 + z * .10 : 0); } if (!up || !(p.darkK > .6) || f.ptr || W.t - p.beat.t < 3 || W.t - f.tchT < 6) return;
    if (z > .3 && !(f.lidT > 0) && chance(dt * .5)) f.lidT = .5 + z; this.sleepy(p, f, dt * (.038 + k * .008), .14);
  },
  doze(p, f) { f.slp = 0; f.yw = 0; S.play('yawn', { x: f.x, v: 0 }); f.sleep(); f.aahT = 0; f.s.want = LEAN[f.slot ? f.slot.k : 0] - .16; S.play('hum', { x: f.x, v: .2, p: f.low * .85 }); W.after(1.6, () => { if (f.mode !== 'sleep') return; V.say([`잘 자요, ${f.name}!`, '쉿, 잠들었네!'], { again: 60, gap: 2 }); const L = p.list(); if (L.length && L.every(o => o.mode === 'sleep') && p.lampOn && p.sunK < .4) W.after(1.8, () => { if (p.lampOn && f.mode === 'sleep') this.click(p, true); }, f); }, f); },
  fast(p, f) { if (f.mode === 'sleep') { f.wake(); return; } f.slp = 0; f.yw = 0; f.tickle(); f.toeW = 1; p.quilt.push(f.s.cx, 300); },
  // 이불 위로 빠르게 문지름: 이불 속 간질간질. 두 번이면 못 참고 튀어나와요
  tickleIn(p, f, q) { if (f.lazy) { p.quilt.L[f.slot.k] = 1; return; } if (f.mode === 'sleep') { f.wake(); return; } f.slp = 0; f.toeW = 1.6; f.tickle(); p.quilt.push(f.s.cx, 260); FX.hearts(q.x, q.y - 40, 1); if (f.under && (f.tkN = (f.tkN || 0) + 1) >= 2) { f.tkN = 0; p.quilt.L[f.slot.k] = 1; f.s.push(0, -300); } },

  // 숨은 친구를 톡: 장난마다 다르게 대답해요. 엉덩이는 뿡, 눈은 찡긋, 발은 파닥. 세 번이면 못 참고 까꿍
  poke(p, f, q) {
    const Q = p.quilt, x = f.s.cx, n = f.tkN = (f.tkN || 0) + 1; f.hidT = Math.min(f.hidT, 6); f.toeW = 1.6; Q.push(x, 300); if (f.lazy) { f.s.wobble(rnd(-1, 1) * 300); FX.ring(q.x, q.y, 80, [1, 1, .9], .3, .5); S.play('cloth', { x, v: .45, gap: .05 }); S.play('snort', { x, v: .25, p: f.low * 1.1 }); if (n > 1) { f.tkN = 0; Q.L[f.slot.k] = 1; } return; } f.s.wobble(rnd(-1, 1) * 260); FX.ring(q.x, q.y, 80, [1, 1, .9], .3, .5);
    if (f.bum) { f.bp = 1; S.play('fart', { x, v: .8, p: rnd(.85, 1.25) }); FX.poof(x, 372, 1.3, [.86, 1, .66]); Q.push(x, -420, 60); } else if (f.glowT > 0) { f.wink = .32; S.play('star', { x, v: .5, p: f.low }); FX.stars(x, q.y - 30, 4); } else { S.play('squeak', { x, v: .4, p: rnd(1, 1.2) }); FX.hearts(q.x, q.y - 30, 1); }
    S.play('giggle', { x, v: .4, p: f.low, d: .16 }); if (n >= 3) W.after(.5, () => { if (f.under && f.slot) { f.tkN = 0; Q.L[f.slot.k] = 1; f.s.push(0, -300); } }, f);
  },

  // 자는 친구를 톡: 작은 숨소리 → 뒤척 → 이불 속으로 쏙(잠꾸러기) → 깨요
  nudge(p, f, q) {
    const n = f.combo = (W.t - f.comboT < 6 ? f.combo : 0) + 1, s = f.slot && f.slot.bed ? f.slot : null, d = q.x < f.s.cx ? 1 : -1, x = f.s.cx; f.comboT = W.t; FX.ring(q.x, q.y, 66, [1, 1, .95], .3, .4); f.s.poke(q.x, q.y, 260); S.play('cloth', { x, v: .35, gap: .05 }); if (s) p.quilt.push(x, 170);
    if (n === 1) { S.play('snort', { x, v: .18, p: f.low }); f.s.squash(-360); f.s.wobble(-d * 180); this.snot(f); } else if (n === 2) { S.play('hum', { x, v: .3, p: f.low * .9 }); f.s.wobble(d * 460); f.s.push(d * 70, -150); const h = f.pt('f', P1); FX.hearts(h.x, h.y - 10, 1); } else if (n === 3) { if (s) this.lazy(p, f); else { S.play('snort', { x, v: .25, p: f.low * 1.1 }); f.s.wobble(-d * 520); f.s.squash(260); } } else f.wake();
  },
  // 콧방울: 코끝에서 뽀옹 부풀었다가 톡
  snot(f) {
    const s = f.w * .28, at = q => { const m = f.pt('m', P1); q.x = m.x + s * .30; q.y = m.y - f.h * .05 - s * .22; }; f.zT = 1.6; FX.add({ k: K.bubble, x: 0, y: 0, s0: s * .3, s1: s, life: .95, c: [.86, .94, 1], a: .95, fout: .02, z: 2, fn: at });
    W.after(.95, () => { if (f.mode !== 'sleep') return; at(P2); FX.ring(P2.x, P2.y, s * 1.5, [.9, .96, 1], .22, .8); FX.burst(K.drop, P2.x, P2.y, 5, { sp: 130, s: 9, s1: 4, g: 500, life: .35, c: [.75, .9, 1] }); S.play('bubpop', { x: P2.x, v: .12 }); f.s.squash(170); }, f);
  },
  // 잠꾸러기: 이불을 머리끝까지 뒤집어써요. 톡톡하거나 걷어 주면 까꿍, 가만두면 조금 뒤에 스스로 나와요
  lazy(p, f) { if (f.mode !== 'sleep' || !f.slot || !f.slot.bed || f.under) return; f.lazy = 1; f.tkN = 0; p.quilt.L[f.slot.k] = 2; this.tuck(p, f); S.play('cloth', { x: f.x, v: .45, p: .8, gap: .05 }); f.s.squash(-220); if (p.lampOn || p.sunK > .4) f.say(['조금만 더…', '히히, 장난이야!', '음~ 좋아!'], { again: 20 }); },

  // ================= 이불 까꿍 =================
  seatTick(p, dt) {
    const Q = p.quilt; for (let k = 0; k < 3; k++) {
      const f = p.seats[k].in; if (!f) continue; if (f.layT > W.t) f.air = 0; if (f.mode === 'sleep') this.roll(f.s); this.drowse(p, k, f, dt); if (f.mode === 'sleep' && !Q.L[k] && !Q.hands.size) this.chilly(k, f, Q, dt); else f.cold = 0;
      const O = f.pt('o', P1).x, F = f.pt('f', P2).y, M = f.pt('m', P3).y, e = Q.at(Q.e, O), nap = f.mode === 'sleep', cov = nap && Q.L[k] < 2 || f.rtT > W.t ? false : f.gUp ? e < SY - f.h * .36 : e < lerp(F, M, f.pkT > 0 ? .9 : .34), open = nap && Q.L[k] < 2 ? true : f.bum ? Q.L[k] < 2 || e > 526 : f.gUp ? e > SY - f.h * .30 || Q.L[k] < 2 && e > Q.at(Q.te, O) - 16 : e > M - 8 && (Q.L[k] < 2 || Q.at(Q.hk, O) > .1);
      if (!f.under && cov) { f.under = true; f.hidT = 0; f.wig = .3; f.tkN = 0; this.covered(p, k, f); } else if (f.under && open) { f.under = false; f.rtT = W.t + .4; this.peek(p, k, f, Q.at(Q.ev, O)); } if (f.under) this.hiding(p, k, f, dt); else if (f.tnT > 0 && (f.tnT -= dt) <= 0) this.regrow(p, f); if ((f.gUp || f.bum) && !(p.gag && p.gag.f === f)) this.right(p, f);
      f.toeK += ((f.under && !f.gUp && !f.bum ? 1 : 0) - f.toeK) * Math.min(1, dt * 6); f.toeW = Math.max(0, f.toeW - dt * 1.7); f.pkT = Math.max(0, f.pkT - dt); f.glowT = Math.max(0, (f.glowT || 0) - dt);
      if (awake(f) && f.slp > 0) { if (W.t - p.beat.t > 4 && W.t > p.tune && p.darkK < .6) f.slp = Math.max(0, f.slp - dt * .09); }
    }
  },
  // 뒤집힌 채 잠들었으면 뒤척이며 바로 누워요
  roll(s) { const e = Math.atan2(Math.sin(s.a), Math.cos(s.a)); if (Math.abs(e) > .6) { s.w0 = -e * 9; s.vcy = Math.min(s.vcy, -120); } },
  // 살살 걷으면 계속 자요. 추워서 오들오들 떨다가 잠결에 이불을 끌어올려요
  chilly(k, f, Q, dt) { const o = f.cold || 0, t = f.cold = o + dt; if (t > 1.4 && (t * 11 | 0) !== (o * 11 | 0)) f.s.wobble((t * 11 | 0) % 2 ? 150 : -150); if (o < 1.4 && t >= 1.4) S.play('snort', { x: f.x, v: .15, p: f.low }); if (t < 3) return; f.cold = 0; Q.L[k] = 1; S.play('cloth', { x: f.x, v: .2 }); f.s.squash(-160); },
  // 이불 속에서는 왼쪽 끝 친구가 조금 안쪽으로(이불 옆 틈으로 얼굴이 새어 나오지 않게)
  tuck(p, f) { f.sitAt(this.inX(p, f), SY, f.seat); },
  inX: (p, f) => f.slot.k ? f.slot.sx : Math.max(f.slot.sx + 20, p.quilt.X0 + 46 + f.w * .5),
  covered(p, k, f) { p.cov++; S.play('cloth', { x: f.x, v: .45 }); f.ftW = 0; if (f.mode === 'sleep') return; if (p.cov === 1 || chance(.3)) V.say(['어디 숨었을까요?', '누구일까요?', '꼭꼭 숨었네!', '어디 갔지?'], { again: 50, gap: 2 }); f.seat.lean = 0; this.tuck(p, f); W.after(.16, () => { if (f.under && f.slot && f.slot.bed && !f.gUp) p.quilt.shoot(f, f.slot.k); }, f); W.after(.22, () => { if (f.under) S.play('giggle', { x: f.x, v: .3, p: f.low * 1.05 }); }, f); if (!p.gag) p.gag = { f, k, name: this.nextGag(p, f), t: 0 }; },
  // 되풀이할수록 다르게: 그냥 까꿍 → 거꾸로 발만 → 엉뚱한 차림 → 빛나는 눈 → 자리 바꾸기 → 뿡 풍선 → 꼬마 되기 → 엉덩이 씰룩 → 불쑥 새 친구
  nextGag(p, f) { const G = GAGS, ok = { swap: () => p.list().some(o => o !== f && awake(o)), guest: () => p.seats.some(s => !s.in) && this.stranger(p) }; for (let n = 0; n < G.length; n++) { const g = G[(p.gi = ((p.gi === undefined ? -1 : p.gi) + 1) % G.length)]; if (!ok[g] || ok[g]()) return g; } return ''; },
  stranger: p => W.friends.find(f => f.mode === 'free' && !f.hide && !W.seen(f.s.cx, 160)),
  gagTick(p, dt) {
    const G = p.gag; if (!G) return; const f = G.f, o = G.t, t = G.t += dt, at = s => o < s && t >= s, Q = p.quilt, s = f.slot; if (!s || !s.bed || !f.under || f.mode === 'sleep') { if (s && s.bed && (f.gUp || f.bum)) this.right(p, f); if (t > .4) p.gag = null; return; }
    if (G.name === 'feet' && at(.45)) { f.gUp = true; f.sitAt(this.inX(p, f), SY + f.h * .66, { u: .5, v: .12, lean: Math.PI, k: .15 }); S.play('tumble', { x: f.x, v: .5 }); Q.push(s.cx, 300); }
    else if (G.name === 'swap' && at(.5)) { const b = p.list().find(b => b !== f && awake(b)); if (!b) return; const q = b.slot; Q.L[s.k] = Q.L[q.k] = 2; W.after(.35, () => { if (p.gag !== G || !f.under || f.slot !== s || b.slot !== q) return; s.in = b; q.in = f; f.slot = q; b.slot = s; const T = Q.ft[s.k]; Q.ft[s.k] = Q.ft[q.k]; Q.ft[q.k] = T; for (const c of [f, b]) c.seat.lean = 0; this.arrange(p); G.swap = b; s.solo = q.solo = true; W.after(1, () => { s.solo = q.solo = false; }, Q); S.play('tumble', { x: f.x, v: .6 }); Q.push(s.cx, 320); Q.push(q.cx, -320); }, f); }
    else if (G.name === 'gear' && at(.5)) { wear(f, p.gear = (p.gear || 0) + 1); S.play('tumble', { x: f.x, v: .5 }); Q.push(s.cx, 320); f.s.wobble(260); } else if (G.name === 'tiny' && at(.5)) { f.grow(f.sizeTo * .54); f.tnT = 2.4; S.play('shrink', { x: f.x, v: .7 }); FX.poof(s.sx, 560, .9); }
    else if (G.name === 'eyes' && at(.6)) { f.glowT = 5; S.play('magic', { x: f.x, v: .4, p: .7 }); } else if (G.name === 'butt' && at(.4)) { f.bum = f.hide = true; f.bm = f.bp = 0; S.play('tumble', { x: f.x, v: .5 }); Q.push(s.cx, 300); } else if (G.name === 'butt' && f.bum) { if ((t * 3.2 | 0) !== (o * 3.2 | 0)) S.play('squeak', { x: f.x, v: .28, p: (t * 3.2 | 0) % 2 ? 1.15 : .9 }); if (at(7.5)) { f.tkN = 2; this.poke(p, f, { x: s.cx, y: 470 }); } }
    else if (G.name === 'fart' && at(.75)) { S.play('fart', { x: f.x, v: .9, p: .8 }); Q.puffT = 1.1; Q.push(s.cx, -300); FX.poof(s.sx, 676, 1.5, [.86, 1, .66]); f.s.squash(-500); for (const c of p.list()) c.toeW = 1.5; } else if (G.name === 'fart' && at(1.9)) { S.play('flap', { x: f.x, v: .8 }); Q.L.fill(1); W.after(.5, () => f.say(['히히, 장난이야!', '히히!'], { again: 4 }), f); }
    else if (G.name === 'guest' && at(.4)) { const c = this.stranger(p), q = p.seats.find(q => !q.in); if (!c || !q) return; Q.L[q.k] = 2; W.after(.45, () => { if (p.gag !== G || !f.under || q.in || c.mode !== 'free' || c.hide) return; c.s.stand(q.cx, SY + 20); c.lane = 750; c.syncXY(); c.put(q); Q.L[q.k] = 2; c.under = true; c.hidT = .4; c.wig = .3; c.seat.lean = 0; W.after(.16, () => { if (c.under && c.slot === q && !c.gUp) Q.shoot(c, q.k); }, c); G.guest = c; S.play('giggle', { x: q.cx, v: .35, p: c.low }); }, f); }
  },
  right(p, f) { f.gUp = f.bum = f.hide = false; f.rtT = W.t + .7; const s = f.slot; if (s && s.bed) f.sitAt(s.sx, SY, { floor: SY, lean: LEAN[s.k], k: .11 }); },
  // 이불 속: 꼼지락, 킥킥, 발가락. 오래 두면 눈만 빼꼼 내밀었다가, 끝내는 스스로 까꿍
  hiding(p, k, f, dt) {
    const o = f.hidT, t = f.hidT += dt, at = s => o < s && t >= s, Q = p.quilt; if (f.mode === 'sleep') { if (f.lazy && (t * .9 | 0) !== (o * .9 | 0)) { f.s.squash(-170); f.toeW = .8; Q.push(f.s.cx, -90); } if (t > (f.lazy ? 6.5 : 5)) Q.L[k] = 1; return; } f.wig -= dt; if (f.wig < 0) { f.wig = rnd(.45, 1.1); const d = chance(.5) ? 1 : -1; f.s.wobble(d * rnd(90, 230)); f.s.squash(rnd(-120, 60)); Q.push(f.s.cx + d * 30, -rnd(70, 170)); f.toeW = 1; S.play(chance(.45) ? 'giggle' : 'cloth', { x: f.x, v: rnd(.08, .20), p: f.low, gap: .35 }); }
    if (Q.hands.size || p.gag && p.gag.f === f && p.gag.name) { if (t > 12 + k) Q.L[k] = 1; return; } if (at(3.6 + k * .7) || at(6.2 + k * .5)) { f.pkT = 1.1; f.s.want = k % 2 ? .10 : -.10; f.say(['여기야, 여기!', '여기 숨었지롱!'], { again: 25 }) || S.play('giggle', { x: f.x, v: .2, p: f.low * 1.1 }); } if (t > 9.5 + k * .8) Q.L[k] = 1;
  },
  // 까꿍! v는 이불이 내려간 빠르기: 확 걷으면 크게, 살살 내리면 배시시
  peek(p, k, f, v) {
    const t = f.hidT, big = v > 430, x = f.s.cx, G = p.gag, up = f.gUp || f.bum; if (f.seat && !up) { f.seat.lean = f.curled ? 0 : LEAN[k]; f.sitAt(p.seats[k].sx, SY, f.seat); } if (up) this.right(p, f); if (f.mode === 'sleep') { if (!f.lazy) { f.s.squash(-120); return; } f.lazy = 0; f.softUp = W.t + 1; f.wake(true); f.seat.lean = f.s.want = LEAN[k]; } if (t < .28) return; p.peeks++; f.glowT = 0; f.slp = 0; f.shut = 0; const y = f.s.cy - f.h * .40;
    f.gape(.85, 1.7); f.s.push(0, big ? -430 : -170); f.s.squash(big ? -480 : -240); FX.stars(x, y, big ? 8 : 3); FX.hearts(x, y - 40, big ? 3 : 1); if (big) { FX.ring(x, y + 60, 360, [1, .95, .7], .45, .45); S.play('tada', { x, v: .5, gap: .3 }); W.shake(3); } else S.play('ding', { x, v: .4, gap: .2 });
    const g = G && (G.guest === f || G.f === f) ? G.name : ''; p.pn = W.t - (p.pt || -9) < .35 ? p.pn + 1 : 1; p.pt = W.t; if (g === 'tiny' && V.say(['꼬마가 됐네!', '작아졌다!'], { again: 60, gap: 1 })); else if (G && G.guest === f) V.say(`와! ${J(f.name, '이에요')}!`, { again: 20, gap: 1 }); else if (p.pn === 3 && p.peeks > 8 && V.say('와! 다 찾았어요!', { again: 120, gap: 1 })); else if (p.peeks % 5 === 1) V.say(`까꿍! ${J(f.name, '을')} 찾았어요!`, { again: 40, gap: 1 }); f.say(big ? ['까꿍!', '들켰다!', '깜짝이야, 히히!', '히히, 잡혔다!'] : ['까꿍!', '여기 숨었지롱!', '히히!'], { again: 5 });
    this.again(p, k, f);
    if (g === 'swap' && G.swap && G.swap.slot) { const b = G.swap; f.lookAt = b; b.lookAt = f; W.after(1.4, () => { f.lookAt = b.lookAt = null; }, f); } W.after(.34, () => { if (awake(f)) f.laugh(big); }, f); for (const o of p.list()) if (o !== f && !o.under && awake(o)) W.after(rnd(.1, .4), () => { if (awake(o)) o.laugh(); }, o);
  },

  // 꼬마가 됐던 친구가 뿅! 하고 다시 커져요
  regrow(p, f) { if (!f.front) return; f.grow(f.base * f.front); W.after(.3, () => this.arrange(p), p.quilt); if (!awake(f)) return; const x = f.s.cx; S.play('grow', { x, v: .35 }); V.say('커졌다!', { again: 60, gap: 1 }); f.s.squash(-420); FX.stars(x, f.s.cy, 6); f.gape(.8, 1.6); W.after(.4, () => f.laugh(true), f); },

  // 들킨 친구가 신이 나서 스스로 또 숨어요(손이 쉬고 있을 때만, 두 번까지)
  again(p, k, f) { if (W.ask) return; if (W.t - (p.agT || -99) > 14) p.ag = 0; p.agT = W.t; if (p.agOn || p.darkK > .45) return; p.agOn = true; W.after(3.4, () => { p.agOn = false; if (p.ag > 1 || f.under || !f.slot || !f.slot.bed || !awake(f) || W.ptr.size || W.idle < 1.6 || p.napOn) return; p.ag++; f.say(['히히, 다시 숨을게!', '나도 숨을게!'], { again: 8 }) || S.play('giggle', { x: f.x, v: .2, p: f.low }); for (let i = 0; i < 3; i++) if (p.seats[i].in && awake(p.seats[i].in)) p.quilt.L[i] = 2; }, p.quilt); },

  // ================= 깨우기 =================
  // 따르릉! 차례로 벌떡. 둘 이상 자고 있으면 두 번에 한 번은 하나가 이불을 뒤집어쓰고 버텨요. 그래도 어두우면 커튼이 열리거나 등이 켜져요
  alarm(p) {
    let n = null; p.alT = W.t + 3; p.quilt.push(p.X(500), 200, 200); const L = this.here(p), Z = L.filter(f => f.mode === 'sleep'), z = Z.length > 1 && (p.lzN = (p.lzN || 0) + 1) % 2 ? Z.find(f => f.slot && f.slot.bed && !f.under) : null; for (const f of L) { if (f === z) W.after(.5, () => this.lazy(p, f), f); else if (f.mode === 'sleep') { n = f; W.after(rnd(.35, 1.2), () => f.wake(), f); } else if (awake(f)) W.after(rnd(.1, .6), () => { if (!awake(f)) return; f.shut = .3; f.gape(.4, 1.5); if (f.slot) f.s.push(0, -320); else f.hop(0, 1.3); if (chance(.5)) W.after(.3, () => f.laugh(), f); }, f); }
    if (n && W.night < .4) W.after(1.6, () => V.say(`좋은 아침, ${n.name}!`, { again: 40, gap: 1 }), n);
    if (p.darkK > .45) W.after(1.5, () => { if (p.darkK < .45) return; if (W.night < .5) { p.autoC = 0; p.dl.go(0); p.dr.go(0); p.sunT = 1.6; S.play('birds', { x: p.X(WX), v: .3 }); } else if (!p.lampOn) this.click(p, true); }, p.clock);
  },
  // 방이 환해지면(등, 커튼, 시계): 자던 친구들이 꼼지락거리다가 차례로 기지개. 하나는 이불을 뒤집어써요
  bright(p) {
    if (Dir.nap || p.napOn || p.morn) return; const L = this.here(p).filter(f => f.mode === 'sleep' && !f.lazy && !(f.softUp > W.t)), z = L.length > 1 ? L.find(f => f.slot && f.slot.bed && !f.under && f !== p.lz) : null; let i = 0; p.lz = z;
    for (const f of L) { W.after(.15 + i * .14, () => { if (f.mode !== 'sleep') return; f.s.wobble(pick([-1, 1]) * 300); f.s.squash(-170); S.play('cloth', { x: f.x, v: .18, gap: .1 }); }, f); W.after(f === z ? .7 : 1 + i * .8, () => { if (f.mode !== 'sleep' || p.darkK > .5) return; if (f === z) this.lazy(p, f); else this.rise(p, f); }, f); i++; }
  },
  // 기지개 쭉, 눈을 반쯤 떴다가 폴짝
  rise(p, f, say) { if (f.mode !== 'sleep') return; f.softUp = W.t + 1; f.wake(true); this.stretch(f, say); },
  stretch(f, say) { S.play('stretch', { x: f.x, v: .4, p: f.low }); f.s.squash(-620); f.gape(.9, 1.7); f.shut = .9; f.lidK = .44; W.after(1, () => { if (!awake(f)) return; if (f.slot) f.s.push(0, -300); else f.hop(0, 1); FX.hearts(f.s.cx, f.s.cy - f.h * .4, 2); if (say) f.say(say, { again: 2 }); }, f); },
  leap(p, f) { if (!f.slot || !f.slot.bed || f.mode !== 'slot' || f.under) return; f.leave(); f.bedOk = W.t + 5; f.hopB = W.t + 4; f.launch(rnd(-60, 60), -rnd(800, 960), 0); f.gape(.8, 1.7); S.play('boing', { x: f.x, v: .6, p: f.low }); p.quilt.push(f.s.cx, -420, 80); FX.stars(f.s.cx, f.s.cy, 5); },
  on: {
    // 휙 던진 것은 가구에 맞는지 지켜봐요(flyTick). 친구를 조용한 때 침대 위에서 놓으면 철퍽 대신 폭
    drop(p, t) { if ((t.isFriend ? t.s.speed : Math.hypot(t.vx, t.vy)) > 380 && p.fling.length < 4) p.fling.push({ t, at: W.t }); if (!t.isFriend) return; t.bedOk = W.t + 4; const u = t.s.cx - p.x; if (u < 0 || u > p.w) return; if (u > BX + 30 && u < BX + BW - 30 && t.s.cy > 340 && t.s.cy < 660 && t.s.speed < 900 && p.seats.every(s => s.in)) W.after(.04, () => { if (t.mode === 'free' && !t.slot) p.def.yield1(p, t); }, t); if (!p.def.calm(p, t)) return; t.landed = v => { t.landed = Object.getPrototypeOf(t).landed; if (t.sup !== p.top) { t.landed(v); return; } t.thrown = t.flew = false; S.play('flop', { x: t.x, v: .2, p: t.low * .8 }); p.def.jump(p, t.s.cx, v, t); }; },
    go(p, n) { if (n.p === p) p.def.greet(p); },
    eat(p, f, n) { const a = 'fo_' + n; if (typeof n === 'string' && FOODS.includes(n)) { p.menu = [a, ...p.menu.filter(b => b !== a)].slice(0, 4); } },
    // 잠들면 꿈 방울. 숨은 채 잠들었으면 얼굴이 나오게 이불을 내려 준 다음에
    sleep(p, f) {
      if (f.s.cx < p.x || f.s.cx > p.x + p.w) return; f.lazy = 0; hush(p, f); const dream = () => { if (f.mode !== 'sleep' || p.dreams.some(d => d.f === f)) return; const d = p.dreams.find(d => !d.f); if (d) d.start(f); };
      dream(); W.after(1, () => { if (f.mode === 'sleep' && f.slot && f.slot.bed && !p.quilt.hands.size) p.quilt.L[f.slot.k] = 1; }, f); W.after(2.4, dream, f);
    },
    // 깨면 신나서 폴짝! 불이 꺼졌거나 옆에서 자고 있거나 먹을 것이 코앞이면 조용히 기지개만
    wake(p, f) { f.lazy = 0; if (!f.slot || !f.slot.bed || p.morn || f.softUp > W.t) return; const e = f.eff.get('meal'); W.after(.16, () => { if (e && e.seen > 0) f.lidK = .44; else if (!(p.alT > W.t) && p.def.calm(p, f)) p.def.stretch(f); else p.def.leap(p, f); }, f); },
    toot(p, f, k) { if (!f.slot || !f.slot.bed) return; const Q = p.quilt; Q.puffT = .5 + k * .5; Q.push(f.s.cx, -400); S.play('flap', { x: f.x, v: .7, d: .1 }); for (const o of p.list()) if (o !== f) W.after(rnd(.3, .8), () => { if (o.mode === 'sleep') o.wake(); else o.laugh(true); }, o); },
    // 바람: 이불이 물결치고 커튼이 펄럭. 세게 후~ 불면 이불이 붕 떠서 친구가 가려졌다가 까꿍!('wind'는 바람이 부는 동안 매 장면 와요)
    blow(p, x, y, d, k) { if (x < p.x - 200 || x > p.x + p.w + 200) return; const Q = p.quilt; k = Math.min(1, k); if (k > .45) Q.puffT = Math.max(Q.puffT, .16 + .34 * k); for (let i = 0; i < 6; i++) W.after(i * .07, () => Q.push(p.X(QX + QW * (d > 0 ? i + .5 : 5.5 - i) / 6), -900 * k, 70), Q); p.dl.swv += d * 6 * k; p.dr.swv += d * 6 * k; S.play('flap', { x: p.X(WX), v: .35 * k, gap: .3 }); },
    wind(p, x, y, d, k, dt) { const u = (p.X(WX) - x) * d; if (y < 340) { if (u > -160 && u < 480) { p.dl.swv += d * 26 * k * dt; p.dr.swv += d * 26 * k * dt; } } else if (y < 720) p.quilt.push(x + d * 170, -4200 * k * dt * (1 + Math.sin(W.t * 23)), 70); },
    // 어두운 벽을 문지르면 손끝에서 별이 태어나고 소리가 나요
    stroke(p, q, dt) { if (p.darkK < .4 || q.x < p.x || q.x > p.x + p.w) return; W.rubbed(); q.sk = (q.sk || 0) + Math.hypot(q.dx, q.dy); if (q.sk < 28) return; q.sk = 0; if (++p.drawn % 2) twinkle(q.x, q.y, .36); if (p.drawn % 26 === 0) p.def.meteor(p, q.x, q.y); const A = p.mine, k = p.mineN++ % 60 * 4; A[k] = q.x + rnd(-6, 6); A[k + 1] = q.y + rnd(-6, 6); A[k + 2] = rnd(26, 46); A[k + 3] = W.t; FX.add({ k: K.spark, x: q.x, y: q.y, vx: rnd(-30, 30), vy: rnd(20, 90), s0: 16, s1: 4, life: .7, c: ST1, add: true, z: 2 }); },
    // 손전등으로 어두운 벽을 비추고 지나가도 별이 남아요
    shine(p, x, y) { if (p.darkK < .4 || x < p.x || x > p.x + p.w || y > 560) return; p.def.born(p, x, y); twinkle(x, y, .18); if (++p.drawn % 26 === 0) p.def.meteor(p, x, y); },
    // 그린 별을 톡하면 별사탕이 되어 떨어져요. 먹은 친구는 반짝반짝 밤 등불. 빈 벽을 톡하면 별이 하나 태어나요
    tapEmpty(p, x, y) {
      if (p.darkK < .4 || x < p.x || x > p.x + p.w) return; const A = p.mine; let b = -1, d = 72; for (let k = 0; k < A.length; k += 4) if (A[k + 2] && W.t - A[k + 3] < 24) { const e = Math.hypot(x - A[k], y - A[k + 1]); if (e < d) { d = e; b = k; } } twinkle(x, y, .5); FX.stars(x, y, 5, { z: 2, sp: 150, g: 60, life: 1.5 }); if (b < 0) { p.def.born(p, x, y); return; }
      const t = p.def.treat(p, 'star', A[b], A[b + 1]); if (!t) { A[b + 2] = 44; A[b + 3] = W.t; return; } A[b + 2] = 0; let f = null, m = 700; for (const o of p.def.here(p)) { const e = Math.abs(o.s.cx - t.x); if (e < m && !o.under && W.seen(o.s.cx, -40)) { m = e; f = o; } }
      const X = t.x + (f ? clamp(f.s.cx + (t.x > f.s.cx ? 1 : -1) * f.w * .5 - t.x, -190, 190) : 0), on = X > p.top.x0 && X < p.top.x1; t.flyTo(X, on ? p.top.y - 3 : t.lane - 3, .55, 26);
    },
  },
  // 던진 것이 가구에 맞으면: 등은 딸깍, 시계는 따르릉(자던 친구가 벌떡), 오르골은 한 소절, 옷장 문은 덜컹, 커튼은 스르륵, 창밖 해와 달은 깜짝, 꿈은 톡 터져 진짜로
  flyTick(p) {
    for (let i = p.fling.length - 1; i >= 0; i--) {
      const q = p.fling[i], t = q.t, f = t.isFriend, x = f ? t.s.cx : t.x, y = f ? t.s.cy : t.y - t.h / 2, vx = f ? t.s.vcx : t.vx, vy = f ? t.s.vcy : t.vy; if (W.t - q.at > 1.4 || t.dead || t.held || t.slot || t.hide || (f ? t.mode !== 'free' : t.by || t.to || t.ins)) { p.fling.splice(i, 1); continue; } if (Math.hypot(vx, vy) < 300 || !this.struck(p, x, y, f)) continue;
      p.fling.splice(i, 1); FX.add({ k: K.bang, x, y, s0: 24, s1: 110, life: .2, c: [1, .97, .75], a: .9, z: 2 }); W.shake(2); if (f) { t.s.setV(-vx * .4, -240); t.laugh(true); } else { t.vx = -vx * .45; t.vy = -190; t.vr = -Math.sign(vx) * 4; t.boing(-6); }
    }
  },
  struck(p, x, y, f) {
    for (const d of p.dreams) if (d.f && d.hit(x, y)) { d.tap(); return true; } const a = p.clock.hit(x, y) ? p.clock : p.orgel.hit(x, y) ? p.orgel : null; if (a) { a.tap(); a.boing(8); return true; }
    if (p.lamp.hit(x, y)) { p.lamp.tap(); p.lamp.vr += 4; return true; } const d = p.dl.hit(x, y) ? p.dl : p.dr.hit(x, y) ? p.dr : null; if (d) { d.swv += 4 * d.side; d.tap(); return true; } if (Math.abs(x - p.X(WX)) < WW * .42 && y > WY && y < WY + 240) { S.play('clink', { x, v: .5, p: .9 }); this.sky(p, { x, y }); return true; }
    if (!f && p.robe.hit(x, y)) { p.robe.shk = .5; p.robe.tap(); return true; } return false;
  },
  // 벽에 별 하나(24초 동안 반짝)
  born(p, x, y) { const A = p.mine, k = p.mineN++ % 60 * 4; A[k] = x; A[k + 1] = y; A[k + 2] = rnd(22, 38); A[k + 3] = W.t; },
  // 꿈이나 별에서 나온 먹을 것: 한꺼번에 셋까지. 넘치면 가장 오래된 것이 반짝 사라져요
  treat(p, name, x, y) {
    const L = p.treats; for (let i = L.length - 1; i >= 0; i--) if (L[i].dead || L[i].uv) L.splice(i, 1); if (L.length > 2) { const i = L.findIndex(t => !t.held && !t.auto && !t.ptr); if (i < 0) return null; const o = L.splice(i, 1)[0]; FX.sparkle(o.x, o.y - o.h / 2, 5, 34); W.remove(o); }
    const t = makeFood(name, x, y + 24, { w: 44, lane: rnd(744, 762), ...(name === 'star' ? { snd: 'star' } : null) }); L.push(t); return t;
  },
  // 꿈이 진짜로: 먹을 것은 이불 위로 톡(냄새에 깨서 냠냠), 곰인형은 품으로, 꿈에 나온 친구는 달려와 옆자리로, 달과 별은 벽에 뿌려져요
  real(p, f, o, n, x, y) {
    if (o) { const s = p.seats.find(s => !s.in && !(s.hold > W.t)); S.play('giggle', { x, v: .2, p: f.low, d: .3 }); if (!s || o.mode !== 'free' || o.air || o.ptr || o.hide || o.mud > .1) { if (awake(o)) { FX.hearts(o.s.cx, o.headY, 3); o.s.squash(-240); } return; } s.hold = W.t + 9; Dir.free1(o); o.act = null; if (!W.seen(o.s.cx, 60)) this.enter(p, o, 750); o.walk(s.cx, o => this.climb(p, o, s), 750); return; }
    const m = n.startsWith('fo_') && n.slice(3); if (m && NAMES.includes(m)) { const t = this.treat(p, m, x, y); if (t) { t.who = f; t.flyTo(clamp(f.s.cx + f.w * .34, p.X(BX + 90), p.X(BX + BW - 100)), p.top.y - 3, .75, 60); S.play('munch', { x, v: .25, p: f.low, d: .3 }); return; } }
    if (n === 'teddy' && !toysOut('teddy').length) { const t = makeToy('teddy', x, y + 40, { vx: 0, vy: -200, lane: 748 }); if (t) { t.born = W.t; W.after(.35, () => { if (f.mode === 'sleep' && !t.dead && !t.held && !t.by) t.hug(f); }, t); return; } }
    S.play('hum', { x, v: .3, p: f.low, d: .25 }); if (p.darkK > .4) for (let i = 0; i < 6; i++) W.after(.05 + i * .07, () => { const a = -Math.PI * (.08 + .84 * i / 5), r = rnd(120, 200), k = p.mineN % 60 * 4; this.born(p, x + Math.cos(a) * r * 1.4, clamp(y + Math.sin(a) * r, 24, 420)); p.mine[k + 2] = rnd(36, 54); twinkle(x, 420 - i * 60, .2); }, f); else this.meteor(p, x, y, f);
  },
  // 침대 위 먹을 것: 앉은 친구는 집어 먹고, 자는 친구는 킁킁거리다가 살며시 깨서 먹어요
  snackTick(p, dt) {
    if ((p.snT = (p.snT || 0) - dt) > 0) return; p.snT = .45; for (const t of W.things) {
      if (t.kind !== 'food' || t.rest !== p.top || !t.on || t.held || t.auto || t.ptr || t.gone > 0) continue; let b = null, d = 340; for (const s of p.seats) { const f = s.in, e = f && !f.under && !f.ptr ? f === t.who ? 0 : Math.abs(f.s.cx - t.x) : 1e4; if (e < d) { d = e; b = f; } } const n = t.bedN = b ? (t.bedN || 0) + 1 : 0; if (n < 3) continue;
      if (b.mode !== 'sleep') t.start(b); else if (n < 6) { S.play('snort', { x: b.x, v: .16, p: b.low * 1.3, gap: .1 }); b.s.squash(-230); b.s.wobble(Math.sign(t.x - b.s.cx) * 150); b.gape(.2, 1.25); } else { b.softUp = W.t + 1; b.wake(true); b.lidK = .44; t.bedN = 1; }
    }
  },
  sway(p, b) { p.sw = -p.sw; for (const f of W.friends) { if (f.hide || f.mode === 'held' || !W.seen(f.s.cx, 0)) continue; f.s.wobble(p.sw * (50 + 40 * b)); if (f.slot && f.slot.bed && p.darkK > .45 && awake(f) && !f.under) { f.lidT = .4 + (f.slp || 0); this.sleepy(p, f, .045 * b, .16); } } },

  // ================= 창밖 하늘 =================
  sky(p, q) {
    if (W.night > .45) { p.moonT = 3; p.moonN++; S.play('magic', { x: q.x, v: .35, p: .75 }); S.play('giggle', { x: q.x, v: .4, p: .72, d: .25 }); V.say('달님, 안녕!', { again: 30 }); if (p.moonN % 3 === 0) W.after(.5, () => this.meteor(p), p.clock); return; }
    if (p.sunK > .3) { p.sunT = 1.6; S.play('birds', { x: q.x, v: .5 }); FX.sparkle(q.x, q.y, 5, 40); }
  },
  // 별똥별: 창문에서 방 안으로 쏟아져 친구 머리 위에 반짝
  meteor(p, x0 = p.X(WX), y0 = 120, to) { S.play('star', { x: x0, v: .6, p: 1.3 }); const L = this.here(p).filter(f => !f.under), f = to || (L.length ? pick(L) : null), x1 = f ? f.s.cx : p.X(1100), y1 = f ? f.headY : 640; FX.add({ k: K.star, x: x0, y: y0, vx: (x1 - x0) / .9, vy: (y1 - y0) / .9, s0: 26, s1: 40, life: .9, vr: 7, c: [1, .95, .6], z: 2, fn: (q, dt) => { if (chance(dt * 26)) FX.add({ k: K.spark, x: q.x, y: q.y, s0: 18, s1: 4, life: .5, c: [1, .95, .7], add: true, z: 2 }); }, end: q => { FX.stars(q.x, q.y, 7, { z: 2 }); S.play('star', { x: q.x, v: .4 }); if (!f) return; if (awake(f)) f.laugh(true); else { f.s.squash(-200); FX.hearts(q.x, q.y, 2); } } }); },
  moon(p, R) {
    const m = Sky.moon(), t = p.moonT, A = this.moonA; if (t > 0 && m.on && A.ready) { const w = WW * .86, h = WW * 640 / 622 * .85, x0 = p.X(WX) - w / 2, y0 = WY + WW * 640 / 622 * .05, k = smooth(0, .35, 3 - t) * smooth(0, .4, t), s = lerp(46, 118, k), x = clamp(x0 + m.u * w, x0 + s * .56, x0 + w - s * .56), y = clamp(y0 + clamp(m.v, .16, 1.2) * h, y0 + s * .56, y0 + h - s * .56), r = Math.sin(W.t * 9) * .10 * k; FX.icon(K.glow, x, y, s * 2.1, [1, .95, .7], .5 * k, 0, true);
      R.spr(A, x, y, s, s * A.h / A.w, { rot: r, c: k < 1 ? col(1, 1, 1, Math.min(1, k * 2)) : undefined }); const q = (T, u, v, z) => { if (T.ready) R.spr(T, x + (u * Math.cos(r) - v * Math.sin(r)) * s, y + (u * Math.sin(r) + v * Math.cos(r)) * s, z * s, z * s * T.h / T.w, { rot: r }); }; if (k > .5) { q(this.moonD, -.20, .10, .46); q(this.moonB, -.20, -.02, .36); q(this.moonC, -.19, .20, .24 * (1 + Math.sin(W.t * 16) * .12)); } if (p.winT.ready) R.spr(p.winT, p.X(WX), WY + WW * 640 / 622 / 2, WW, WW * 640 / 622); }
  },

  // ================= 하루 끝과 아침 =================
  // 해가 지면(Dir.nap) 안 보이는 친구는 미리 자리로, 보이는 친구는 총총 걸어서 침대와 바닥으로 모여요
  gather(p) {
    p.quilt.L.fill(1); if (p.robe.f) p.robe.swing(1); if (p.dl.c > .4) { p.dl.go(0); p.dr.go(0); } const far = f => f.id === 'yuju' ? 0 : Math.abs(f.s.cx - p.X(500)) + (f.slot ? 9e4 : 0), free = W.friends.filter(f => !f.hide && !f.glass && (f.mode === 'free' || f.mode === 'slot' && !W.seen(f.s.cx, 60) && W.placeAt(f.s.cx) !== p)).sort((a, b) => far(a) - far(b)); let i = 0;
    for (const s of p.seats) { s.wait = null; if (!s.in && free.length) this.send(p, free.shift(), s, .25 + i++ * .4); }
    p.late = []; const U = W.friends.filter(f => f.mode === 'sleep' && !f.slot).map(f => f.s.cx); for (const f of W.friends) f.nodM = 0;
    const G = []; for (const f of free) if (!f.slot && (G.length < 3 || G.length < 5 && W.placeAt(f.s.cx) === p)) G.push(f); G.sort((a, b) => b.h - a.h);   // 몸집 큰 친구부터 골라요
    for (const f of G) { const x = this.floor(p, f, U); if (x === null) break; U.push(x); p.late.push({ f, x, l: 772 }); f.nap1 = true; }
  },
  // 바닥 잠자리 다섯 곳(침대 앞에 한 줄) 가운데, 누운 친구나 누울 친구(U)와 넉넉히 떨어진 가까운 곳. 겹쳐 누우면 뒤 친구 얼굴이 가려져요. 코끼리와 기린처럼 큰 친구는 침대 속 얼굴을 가려서 되도록 오른쪽에
  floor(p, f, U) { let b = null, m = 1e9; for (const v of [1255, 1020, 785, 550, 315]) { const x = p.X(v), d = Math.abs(x - f.s.cx) + (v < 800 ? Math.max(0, f.h - 300) * 20 : 0); if (d < m && U.every(u => Math.abs(u - x) > 195)) { m = d; b = x; } } return b; },
  // 친구 하나를 빈자리로: 멀면 휙 날아서, 가까우면 폴짝. 이불에 들어가기 전에는 감독이 재우지 않게 해 두고(nap1), 들어가면 차례로 스르르
  send(p, f, s, w) {
    const see = x => W.seen(x, 60), bed = () => { if (f.mode === 'free' && !s.in) f.put(s); this.nod(f, .5 + s.k * .55); }; if (f.slot) f.leave(); f.act = null; f.nap1 = true; s.wait = f; if (!see(s.cx) && !see(f.s.cx)) { f.s.stand(s.cx, SY); f.syncXY(); bed(); return; } if (!see(f.s.cx)) this.enter(p, f, 750);
    W.after(w, () => { if (f.mode !== 'free' || s.in) { f.nap1 = false; return; } const d = s.cx - f.s.cx; if (Math.abs(d) < 150) this.climb(p, f, s); else { f.bedOk = W.t + 3; f.s.setV(d / .62, -1000); f.thrown = true; S.play('hop', { x: f.x, v: .5 }); } W.after(.5, bed, f); }, f);
  },
  nod(f, w) { W.after(w, () => { if (Dir.nap && f.mode === 'free' && f.bedT) { this.nod(f, .5); return; } f.nap1 = false;   // 자리가 찬 침대 위에 올라섰으면 내려온 다음에(친구 얼굴을 깔고 자지 않게)
    // 막 누우려는데 바로 곁에 자는 친구가 있으면, 한 번은 빈자리로 옮겨서
    if (Dir.nap && f.mode === 'free' && !f.nodM && W.placeAt(f.s.cx).def === this) { const p = W.placeAt(f.s.cx), U = W.friends.filter(b => b !== f && b.mode === 'sleep' && !b.slot).map(b => b.s.cx), x = U.some(u => Math.abs(u - f.s.cx) < 170) ? this.floor(p, f, U) : null; if (x !== null && Math.abs(x - f.s.cx) < 700) { f.nodM = 1; f.nap1 = true; f.walk(x, f => this.nod(f, .3), 772); return; } }
    if (Dir.nap && (f.mode === 'slot' || f.mode === 'free')) f.sleep(); }, f); },
  // 오기로 한 친구가 못 오면 다른 친구를 불러요(방 안에 서 있는 친구 → 다른 방 의자에 앉은 친구)
  refill(p) {
    for (const s of p.seats) {
      if (s.in || s.wait && s.wait.mode === 'free') continue; const f = W.friends.find(f => f.mode === 'free' && !f.hide && !f.glass && !p.seats.some(q => q.wait === f)) || W.friends.find(f => f.mode === 'slot' && !f.hide && W.placeAt(f.s.cx) !== p && !W.seen(f.s.cx, 60)); if (!f) return; const i = p.late.findIndex(q => q.f === f); if (i >= 0) p.late.splice(i, 1); this.send(p, f, s, .1);
    }
  },
  // 화면 밖 가까운 끝에 세워서 걸어 들어오게
  enter(p, f, l) { const x = W.view.x + (f.s.cx < W.view.x + W.vw / 2 ? -90 : W.view.w + 90); f.s.stand(clamp(x, 60, W.len - 60), l); f.lane = l; f.syncXY(); },
  // 바닥에서 잘 친구들: 침대를 훌쩍 넘어 러그 쪽으로 통! 가까우면 총총 걸어서
  lateTick(p) {
    for (let i = p.late.length - 1; i >= 0; i--) {
      const q = p.late[i], f = q.f; if (f.dead || f.mode !== 'free' || !Dir.nap) { f.nap1 = false; p.late.splice(i, 1); continue; } if (p.napT < 1.5 + i * .4 || f.air) continue; p.late.splice(i, 1); const see = W.seen(f.s.cx, 60);
      if (!see && !W.seen(q.x, 60)) { f.s.stand(q.x, q.l); f.lane = q.l; f.syncXY(); this.nod(f, rnd(.6, 1.8)); continue; } if (!see) this.enter(p, f, q.l); const d = q.x - f.s.cx, T = .95; if (Math.abs(d) < 330) { f.walk(q.x, f => this.nod(f, rnd(.3, .9)), q.l); continue; }
      f.offT = W.t + 1.4; f.bedOk = 0; f.lane = q.l; f.launch(d / T, -G * T / 2); f.gape(.7, 1.5); S.play('hop', { x: f.x, v: .5 }); S.play('whee', { x: f.x, v: .3, p: f.low }); this.nod(f, rnd(1.6, 2.2));
    }
  },
  dayTick(p, dt) {
    if (Dir.nap && !p.napOn && W.seen(p.X(500), 0)) { p.morn = 0; p.napOn = true; p.napT = 0; this.gather(p); } if (p.napOn) { const o = p.napT, t = p.napT += dt; if (p.late.length) this.lateTick(p); if (t > .9 && t < 3.2) this.refill(p); if (o < 6.5 && t >= 6.5) for (const f of W.friends) if (f.nap1) this.nod(f, 0); if (o < 4.1 && t >= 4.1 && p.lampOn) this.click(p, true); if (!Dir.nap) { p.napOn = false; if (!p.lampOn) this.click(p, true); p.dl.go(0); p.dr.go(0); for (const f of this.here(p)) f.softUp = W.t + 4; } }
    if (p.morn) this.morning(p, dt);
  },
  // 하룻밤 자고 다시 켠 날: 어두운 방, 커튼 틈으로 햇살이 새어 들어요. 커튼을 걷거나 등을 켜거나 아무나 깨우면 아침! 가만두면 저절로 열려요
  morning(p, dt) {
    if (p.morn === 1) {
      p.morn = 2; p.mo = p.mk = 0; const L = p.list(); for (const f of L) if (f.mode === 'slot') f.sleep(true);
      if (!L.length) for (const f of W.friends.filter(f => f.mode === 'free' && !f.hide && !f.pausedMind && !W.seen(f.s.cx, 120)).slice(0, 2)) { const s = p.seats.find(s => !s.in); f.s.stand(s.cx, SY); f.syncXY(); f.put(s); f.sleep(true); }
    }
    if (!p.mo) {
      if (!W.seen(p.X(500), -60)) return; const o = p.mk, t = p.mk += S.ok ? dt : dt * .6; if ((o / 1.7 | 0) !== (t / 1.7 | 0)) { p.dl.swv -= .9; p.dr.swv += .9; S.play('cloth', { x: p.X(WX), v: .3 }); if (t < 2) S.play('birds', { x: p.X(WX), v: .3 }); }
      if (p.shutK > .55 && !p.lampOn && t < 6 && !p.seats.some(s => s.in && awake(s.in))) return; p.mo = .001; p.dl.go(0); p.dr.go(0); p.sunT = 1.6; S.play('birds', { x: p.X(WX), v: .6 }); S.play('magic', { x: p.X(WX), v: .3, p: 1.2 });
    }
    const o = p.mo, t = p.mo += dt, at = s => o < s && t >= s; if (at(.9)) { p.lampOn = true; p.lampBy = W.t; }
    if (at(1)) { let i = 0; for (const f of p.list()) W.after(i++ * .9, () => this.rise(p, f, ['유주야! 또 만났네!', '유주야, 왔구나!', '히히!']), f); }
    if (at(2.4)) { const f = p.list()[0]; if (f) V.say(`좋은 아침, ${f.name}!`, { again: 20, gap: 1 }); } if (t > 7) p.morn = 0;
  },
  // 침대 위에 서 있는 친구: 빈자리로 쏙, 자리가 없으면 폴짝 내려가요
  onBed(p, dt) { for (const f of W.friends) { if (f.mode !== 'free' || f.sup !== p.top || f.air || f.slot) { if (f.bedT) f.bedT = 0; continue; } f.bedT = (f.bedT || 0) + dt; if (f.bedT < .3) continue; let b = null, d = 1e9; for (const s of p.seats) if (!s.in && Math.abs(s.cx - f.s.cx) < d) { d = Math.abs(s.cx - f.s.cx); b = s; } if (b) { f.bedT = 0; f.put(b); } else if (this.yield1(p, f)) f.bedT = 0; else if (f.bedT > 2.2) { f.bedT = 0; f.offT = W.t + 1.6; f.bedOk = 0; f.lane = 756; f.launch((p.X(1150) - f.s.cx) / .92, -960); if (!this.calm(p)) f.laugh(); } } },
  update(p, dt) {
    roomUpdate(p, dt); const n = W.night, k = p.lampK, du = clamp(W.dusk, 0, 1) * (1 - n), D = p.room.dark; p.shutK = (p.dl.c + p.dr.c) / 2; const sun = p.sunK = (1 - n) * (1 - .94 * p.shutK); p.darkK = (1 - sun) * (1 - k); for (let i = 0; i < 3; i++) p.amb[i] = lerp(lerp(D[i], LIT[i], k), i === 1 ? 1 - du * .06 : i === 2 ? 1 - du * .14 : 1, sun);
    toysTick(dt); this.dayTick(p, dt); this.seatTick(p, dt); this.gagTick(p, dt); this.onBed(p, dt); this.host(p, dt); this.snackTick(p, dt); if (p.fling.length) this.flyTick(p); if (p.darkK > .6) p.was = true; else if (p.was && p.darkK < .3) { p.was = false; this.bright(p); } p.moonT = Math.max(0, p.moonT - dt); p.sunT = Math.max(0, (p.sunT || 0) - dt); const h = p.tune > W.t; if (h !== !!p.hush) { p.hush = h; Music.pause(h); }
    if (p.vis && n > .52 && p.shutK < .75 && !h) S.keep('bed_night', 'crickets', .07 * (1 - p.shutK * .6), .95, p.X(WX), { bus: 'amb' });
  },
  // 가만히 있으면 방 안에서 먼저 일이 벌어져요. 이불 속으로 숨기 → 상자 덜컹 → 오르골 한 소절
  hint(p, L) {
    const n = p.hn = (p.hn || 0) + 1, f = p.list().find(f => awake(f) && !f.under); if (f && n % 2) { p.quilt.L[f.slot.k] = 2; S.play('giggle', { x: f.x, v: .2, p: f.low }); return true; } if (n % 4 === 2 && !p.box.f) { p.box.shk = .6; p.box.boing(6); S.play('tumble', { x: p.box.x, v: .25 }); if (p.box.toys().length < 5) W.after(.7, () => { p.box.lid(true); p.box.one(); }, p.box); return true; }
    const g = L.find(f => f.mode === 'free' && !(f.mud > .1) && W.placeAt(f.s.cx) === p), s = p.seats.find(s => !s.in); if (g && s) { g.walk(s.cx, f => this.climb(p, f, s), 750); return true; } if (!p.orgel.on) { p.orgel.wind = 6; p.orgel.play(); return true; } return false;
  },
  save: p => ({ L: p.quilt.L.map(v => v > 1 ? 1 : v), on: p.lampOn ? 1 : 0, c: [+p.dl.c.toFixed(2), +p.dr.c.toFixed(2)], k: p.clk && W.night > .3 ? 1 : undefined, t: saveToys() }),
  load(p, d, night) {
    if (!d || typeof d !== 'object') d = {}; const num = (v, a, b, z) => typeof v === 'number' && isFinite(v) ? clamp(v, a, b) : z; if (Array.isArray(d.L)) p.quilt.L = [0, 1, 2].map(i => Math.round(num(d.L[i], 0, 1, 1))); if (Array.isArray(d.t)) loadToys(d.t);
    if (night) { p.morn = 1; p.lampOn = false; p.lampK = 0; p.dl.c = p.dr.c = 1; p.quilt.L.fill(1); return; } p.lampOn = d.on !== 0; p.lampK = p.lampOn ? 1 : 0; if (Array.isArray(d.c)) { p.dl.c = num(d.c[0], 0, 1, 0); p.dr.c = num(d.c[1], 0, 1, 0); } if (d.k) W.hourTo = 10;   // 시계를 돌려 밤으로 만들어 두었으면, 다시 켤 때는 아침부터
  },

  // ================= 그리기 =================
  back(p, R) {
    roomBack(p, R); const X = p.X, a = 676, b = 1012, y = SHY, x0 = X(a), w = b - a; if (p.rugT.ready) R.spr(p.rugT, X(1196), 752, 330, 330 * p.rugT.h / p.rugT.w * .56);
    R.grad(x0 + 6, y + 16, w - 12, 28, col(.25, .2, .4, .20), col(.25, .2, .4, 0)); for (let i = 0; i < 2; i++) FX.icon(K.ball, X(i ? b - 30 : a + 30), y + 15, 28, [1, .80, .42]); R.grad(x0, y - 2, w, 9, col(1, .98, .96), col(.98, .94, .92)); R.grad(x0, y + 7, w, 11, col(.93, .84, .80), col(.85, .74, .72));
  },
  rod(p, R) { const T = this.rodT; if (T.ready) R.spr(T, p.X(WX), WY - 2, CW * 2 + 46, 54 / 760 * (CW * 2 + 46), ROD); },
  front(p, R) { wallEdge(R, p.x); },
  glow(p, R) {
    const D = p.darkK, X = p.X, t = W.t, n0 = W.night, op = 1 - p.shutK, sun = p.sunK * op * (1 - clamp(W.dusk, 0, 1) * .4); if (sun > .1) this.beam(p, R, .085 * sun, 1, .96, .78); if (W.night > .3 && op > .1) this.beam(p, R, .10 * op * W.night * (1 - p.lampK * .7), .62, .74, 1); if (p.sunT > 0) FX.icon(K.glow, X(WX), 130, 420, [1, .9, .55], .5 * Math.min(1, p.sunT), 0, true);
    if (p.morn && !p.mo && p.shutK > .4) { const k = (.55 + .35 * Math.sin(t * 2.2)) * p.shutK; FX.icon(K.glow, X(WX), 165, 420, LEAK, .50 * k, 0, true); FX.icon(K.glow, X(WX), 160, 74, LEAK, .95 * k, 0, true, 4.2); FX.icon(K.glow, X(WX), 300, 460, LEAK, .34 * k, 0, true, .28); }
    if (D > .04) {
      const s = p.stars; for (let i = 0; i < s.length; i += 5) { const x = p.x - 50 + (s[i] + t * s[i + 3]) % 1500, y = s[i + 1] + Math.sin(t * .35 + s[i + 4]) * 9, w = .55 + .45 * Math.sin(t * 1.9 + s[i + 4] * 3), z = s[i + 2]; FX.icon(K.glow, x, y, z * 3.4, ST0, .20 * D * w, 0, true); FX.icon(i % 3 ? K.star : K.spark, x, y, z, i % 2 ? ST1 : ST2, D * (.35 + .6 * w), Math.sin(t * .4 + i) * .4); }
      const A = p.mine; for (let k = 0; k < A.length; k += 4) { const g = t - A[k + 3]; if (!A[k + 2] || g > 24) continue; const a = D * Math.min(1, g * 6) * Math.min(1, (24 - g) / 5), w = .75 + .25 * Math.sin(t * 3 + k), z = A[k + 2] * (1 + 1.1 * Math.exp(-g * 7)); FX.icon(K.glow, A[k], A[k + 1], z * 3, ST0, .24 * a * w, 0, true); FX.icon(K.star, A[k], A[k + 1], z, MINE[k / 4 % 3], a * w, Math.sin(t * .8 + k) * .3); }
      // 얼굴은 밤에도 밝게(누워 자는 얼굴은 조금 더). 별사탕은 어둠 속에서 은은히 빛나요
      for (const f of W.friends) { if (f.hide || f.under || f.mode === 'held' || f.s.cx < p.x || f.s.cx > p.x + p.w || !W.seen(f.s.cx, 90)) continue; const q = f.pt('o', P1); W.light(q.x, q.y, f.w * .66, FACE1, D * (f.mode === 'sleep' ? .9 : .55)); if (n0 <= .25 && f.has('glow')) W.light(f.s.cx, f.s.cy, 420, FACE1, D * 1.6); }
      for (const t of p.treats) if (!t.dead && !t.uv && !t.hide) { const g = t.name === 'star' ? 1 : .4; W.light(t.x, t.y - t.h / 2, 150, FACE1, D * 1.6 * g); FX.icon(K.glow, t.x, t.y - t.h / 2, 150, ST1, .30 * D * g, 0, true); }
      // 어둠 속 친구 눈에 별이 비쳐요
      for (const f of W.friends) { if (f.hide || f.under || f.gUp || !awake(f) || f.shut > 0 || f.lidK > .12 || f.skin.f.blink > .4 || f.skin.f.big > .3 || !W.seen(f.s.cx, 60) || f.s.cx < p.x || f.s.cx > p.x + p.w) continue; const E = eyeUV(f), z = f.w * .10; for (let i = 0; i < 4; i += 2) { const q = f.s.at(E[i] + .022, E[i + 1] - .03, P1); FX.icon(K.star, q.x, q.y, z * (1 + .16 * Math.sin(t * 5 + i)), ST1, .9 * D, t * .6); FX.icon(K.glow, q.x, q.y, z * 2.6, ST0, .35 * D, 0, true); } }
    }
    // 이불 귀신: 이불에 동그란 눈이 떠서 두리번두리번, 깜빡
    for (const s of p.seats) {
      const f = s.in; if (!f || !f.under || !(f.glowT > 0) || f.gUp || f.bum) continue; f.wink = Math.max(0, (f.wink || 0) - W.dt); const a = clamp(Math.min(f.glowT * 3, (5 - f.glowT) * 4), 0, 1), x = f.s.cx + Math.sin(t * 1.4) * 8, y = p.quilt.at(p.quilt.e, f.s.cx) + 90 + Math.sin(t * 6) * 2, z = 62 * (.5 + .5 * a), lk = Math.sin(t * 2.3) * 9, bl = (t * .9 + s.k) % 1.7 < .13;
      for (let i = -1; i < 2; i += 2) { const X = x + i * 36; FX.icon(K.glow, X, y, z * 2.7, EYE0, .5 * a, 0, true); if (bl || i > 0 && f.wink > 0) { for (let j = 0; j < 5; j++) { LID[j * 2] = X + (j - 2) * 11; LID[j * 2 + 1] = y + 6 - Math.sin(Math.PI * j / 4) * 15; } R.line(LID, 5, 7, col(.34, .21, .10, a)); continue; } FX.icon(K.ball, X, y, z * 1.14, EYE1, a, 0, false, 1.08); FX.icon(K.ball, X, y, z, EYE2, a, 0, false, 1.1); FX.icon(K.ball, X + lk, y + 2, z * .52, EYE3, a); FX.icon(K.ball, X + lk - 5, y - 5, z * .17, EYE2, a); }
    }
  },
  // 창문에서 침대로 비스듬히 떨어지는 빛. 가장자리는 스르르 옅어져요
  beam(p, R, a, r, g, b) { const x = p.X(WX), n = 9; R.use(R.white); R.room(n * 4, (n - 1) * 18); const o = R.nv, I = R.idx; for (let j = 0; j < 4; j++) for (let i = 0; i < n; i++) { const u = i / (n - 1), y = 150 + j * 185, l = lerp(-96, -70, j / 3), w = lerp(192, 470, j / 3); R.v(x + l + w * u + j * 26, y, 0, 0, col(r, g, b, a * BEAM[j] * Math.sin(Math.PI * u) ** 1.5, true)); } let k = R.ni; for (let j = 0; j < 3; j++) for (let i = 0; i < n - 1; i++) { const q = o + j * n + i; I[k++] = q; I[k++] = q + 1; I[k++] = q + n; I[k++] = q + 1; I[k++] = q + n + 1; I[k++] = q + n; } R.ni = k; },
};
const GAGS = ['', 'feet', 'gear', 'eyes', 'swap', 'fart', 'tiny', 'butt', 'guest'];
const ROOMY = [1225, 1130, 1310], FRONT = [740, 540, 340], FACE1 = [.34, .29, .20];   // 바닥 빈자리, 얼굴에 얹는 빛
const ST0 = [.75, .82, 1], ST1 = [1, .97, .78], ST2 = [.86, .92, 1], LEAK = [1, .82, .42];
const MINE = [[1, .93, .55], [.80, .92, 1], [1, .80, .90]];
const EYE0 = [1, .95, .6], EYE1 = [.45, .30, .12], EYE2 = [1, 1, 1], EYE3 = [.22, .14, .30], LID = new Float32Array(10);     // 이불 귀신의 눈 빛깔
const ROD = { uv: [0, 14 / 684, 1, 68 / 684] }, BEAM = [0, 1, .7, 0], PENTA = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81];
const FOODS = ['garlic', 'melon', 'star', 'corn', 'fish', 'goguma', 'meat', 'cola', 'cookie', 'gum', 'rice', 'jelly', 'cheese', 'tteok', 'milk', 'popcorn', 'cotton', 'pepper', 'lolly', 'cake', 'honey', 'cone'];

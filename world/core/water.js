// 물: 출렁이는 수면(1차원 물결) + 물속 색(작은 유체 계산: 색이 퍼지고 휘저으면 섞여요) + 물 위 거품 더미
import { W, clamp, lerp, rnd, chance, smooth, spare } from './world.js';
import { FX, K } from './fx.js';
import { S } from './sound.js';
import { col } from './gl.js';

const DX = 12, EX = new Float64Array(256);
export class Water {
  // x0,x1 물통 안쪽, bottom 바닥 y, level 물 깊이(0이면 빈 통), max 가장 깊을 때. gx,gy 색 계산 칸 수
  // 색 섞기 셈은 처음 몇 번이 스무 배쯤 느려서(엔진이 아직 안 익힘) 물감을 처음 푸는 순간 멈칫해요. 켠 뒤 쉬는 틈에 빈 물로 미리 돌려 익혀 둬요
  heat() { if (this.dyed) return; const m = this.moving; this.dyed = true; this.flow1(.016); this.flow2(.016); this.dyed = false; this.moving = m; }
  constructor(o) {
    Object.assign(this, { color: [.42, .80, .98], deep: [.16, .52, .90], a: .42, level: 0, max: 200, wet: true, back: .55, damp: .9985, c: 520, gx: 64, gy: 22, foam: [], foamMax: 60, foamY: 0, bits: [], lip: true }, o); const n = this.n = Math.max(8, Math.round((this.x1 - this.x0) / DX) + 1); this.dx = (this.x1 - this.x0) / (n - 1); this.h = new Float32Array(n); this.v = new Float32Array(n); this.to = this.level; this.tp = new Float32Array(n * 2); this.bt = new Float32Array(n * 2); this.off = this.level < 6; this.t = rnd(9); this.calm = 0; this.disp = 0; this.dispTo = 0; this.over = 0;
    const N = this.gx * this.gy; this.D = [new Float32Array(N), new Float32Array(N), new Float32Array(N), new Float32Array(N)]; this.U = new Float32Array(N); this.Vy = new Float32Array(N); this.U2 = new Float32Array(N); this.V2 = new Float32Array(N); this.P = new Float32Array(N); this.dv = new Float32Array(N); this.px = new Uint8Array(N * 4); this.tex = null; this.dyed = false; this.moving = 0;
    if (!Water.hot) { Water.hot = true; for (let i = 0; i < 12; i++) spare(() => this.heat()); }
    this.enter = (th, v, x) => this.plunge(th, v, x); this.top = x => this.surf(x); this.flow = x => this.pull ? clamp((this.pull - x) * 9, -900, 900) : 0;
    this.tilt = x => { const k = clamp((x - this.x0) / this.dx, 1, this.n - 2) | 0; return (this.h[k + 1] - this.h[k - 1]) / (2 * this.dx); };
  }
  // lv: 지금 물 높이 = 받은 물 + 들어온 몸집만큼
  get lv() { return this.level < 6 ? this.level : Math.min(this.max + 7, this.level + this.disp); }
  get y() { return this.bottom - this.lv; }
  surf(x) { const f = clamp((x - this.x0) / this.dx, 0, this.n - 1.001), i = f | 0, t = f - i; return this.bottom - this.lv + this.h[i] * (1 - t) + this.h[i + 1] * t; }
  // 수면을 누르기(양수=아래로)
  poke(x, v, r = 40) { for (let i = 0; i < this.n; i++) { const d = (this.x0 + i * this.dx - x) / r; if (d * d < 9) this.v[i] += v * Math.exp(-d * d); } this.calm = 0; }
  plunge(th, v, x) {
    const p = clamp((v - 60) / 900, 0, 1.6) * Math.min(1.5, .35 + (th.wt || (th.c && th.c.wt) || .3) * .45), y = this.surf(x); if (v < 60 || this.off) return; this.poke(x, v * .9, 26 + (th.w || 60) * .36); if (p > .08) { const c = this.tint(x, y + 20); FX.splash(x - (th.w || 60) * .3, y, p, c); FX.splash(x + (th.w || 60) * .3, y, p, c); FX.bubbles(x, y + 50, 4 + p * 6 | 0, { life: .8 }); S.play(p > .55 ? 'splashB' : 'splash', { x, v: clamp(.3 + p * .7, 0, 1), p: clamp(1.25 - p * .3, .7, 1.4) }); } this.stir(x, y + 40, 0, v * .5, 60); W.emit('splash', this, x, p, th);
  }
  // ---- 색 ----
  cell(x, y) { return [clamp((x - this.x0) / (this.x1 - this.x0) * this.gx, .5, this.gx - 1.5), clamp((y - this.y) / Math.max(20, this.level) * this.gy, .5, this.gy - 1.5)]; }
  dye(x, y, r, c, a) { const [cx, cy] = this.cell(x, y), rx = r / (this.x1 - this.x0) * this.gx + .6, ry = r / Math.max(40, this.level) * this.gy + .6; for (let j = Math.max(0, cy - ry * 2 | 0); j < Math.min(this.gy, cy + ry * 2 + 1); j++) for (let i = Math.max(0, cx - rx * 2 | 0); i < Math.min(this.gx, cx + rx * 2 + 1); i++) { const d = ((i - cx) / rx) ** 2 + ((j - cy) / ry) ** 2, w = Math.exp(-d) * a, k = j * this.gx + i, A = this.D[3], o = A[k], n = Math.min(1.6, o + w); for (let q = 0; q < 3; q++) this.D[q][k] = (this.D[q][k] * o + c[q] * w) / (o + w + 1e-6); A[k] = n; } this.dyed = this.up = true; this.moving = 3; }
  stir(x, y, vx, vy, r = 50) { if (!this.dyed) return; const [cx, cy] = this.cell(x, y), sx = this.gx / (this.x1 - this.x0), sy = this.gy / Math.max(60, this.level), rx = r * sx + .8, ry = r * sy + .8, i0 = Math.max(1, cx - rx * 2 | 0), i1 = Math.min(this.gx - 1, cx + rx * 2 + 1), j1 = Math.min(this.gy - 1, cy + ry * 2 + 1), a = clamp(vx * sx, -60, 60) * .5, b = clamp(vy * sy, -40, 40) * .5, { U, Vy } = this; for (let i = i0; i < i1; i++) EX[i] = Math.exp(-(((i - cx) / rx) ** 2)); for (let j = Math.max(1, cy - ry * 2 | 0); j < j1; j++) { const e = Math.exp(-(((j - cy) / ry) ** 2)); for (let i = i0, k = j * this.gx + i0; i < i1; i++, k++) { const w = e * EX[i]; U[k] += a * w; Vy[k] += b * w; } } this.moving = 3; }
  tint(x, y) { const c = this.color; if (!this.dyed) return [Math.min(1, c[0] + .35), Math.min(1, c[1] + .15), 1]; const [i, j] = this.cell(x, y), k = (j | 0) * this.gx + (i | 0), a = Math.min(1, this.D[3][k]); return [0, 1, 2].map(q => lerp(Math.min(1, c[q] + .25), Math.min(1, this.D[q][k] + .15), a)); }
  // 그 자리의 물색(색이 옅으면 null)
  near(x, y) { const [i, j] = this.cell(x, y), k = (j | 0) * this.gx + (i | 0); return this.D[3][k] > .3 ? [this.D[0][k], this.D[1][k], this.D[2][k]] : null; }
  // 물 전체에 색이 얼마나 짙은지, 평균 색
  mix() { const A = this.D[3]; let a = 0, r = 0, g = 0, b = 0; for (let k = 0; k < A.length; k += 3) { a += A[k]; r += this.D[0][k] * A[k]; g += this.D[1][k] * A[k]; b += this.D[2][k] * A[k]; } const n = Math.ceil(A.length / 3); return { a: a / n, c: a > .01 ? [r / a, g / a, b / a] : this.color }; }
  clean(k = 1) { this.up = true; const A = this.D[3]; let m = 0; for (let i = 0; i < A.length; i++) { A[i] *= 1 - k; m = Math.max(m, A[i]); } if (m < .01) { this.dyed = false; this.U.fill(0); this.Vy.fill(0); this.P.fill(0); } }
  //  장면마다 도는 가장 무거운 셈이라 가장자리 칸만 따로 다루고, 색 넷과 흐름 둘은 온 자리를 한 번만 찾아서 함께 옮겨요
  fluid(dt) { this.flow1(dt); this.flow2(dt); }
  flow1(dt) {
    const { gx, gy, U, Vy, P, dv } = this; this.moving -= dt;
    for (let j = 1; j < gy - 1; j++) for (let i = 1; i < gx - 1; i++) { const k = j * gx + i; dv[k] = -.5 * (U[k + 1] - U[k - 1] + Vy[k + gx] - Vy[k - gx]); P[k] *= .6; }
    for (let n = 0; n < 10; n++) for (let j = 1; j < gy - 1; j++) { const u = j > 1 ? gx : 0, w = j < gy - 2 ? gx : 0, e = j * gx + gx - 2; let k = j * gx + 1, p = P[k], l = P[k] = (dv[k] + p + P[k + 1] + P[k - u] + P[k + w]) * .25; for (k++; k < e; k++) l = P[k] = (dv[k] + Math.fround(l) + P[k + 1] + P[k - u] + P[k + w]) * .25; P[k] = (dv[k] + Math.fround(l) + P[k] + P[k - u] + P[k + w]) * .25; }
    for (let j = 1; j < gy - 1; j++) for (let i = 1; i < gx - 1; i++) { const k = j * gx + i; U[k] -= .5 * (P[k + 1] - P[k - 1]); Vy[k] -= .5 * (P[k + gx] - P[k - gx]); }
  }
  flow2(dt) {
    const { gx, gy, U, Vy, U2, V2 } = this, N = gx * gy, d = Math.min(dt, .033), f = Math.exp(-1.1 * d), dye = this.dyed; this.up = true; const [C0, C1, C2, A] = this.D, E = this.E || (this.E = [0, 1, 2, 3].map(() => new Float32Array(N))), [R0, R1, R2, R3] = E, mx = gx - 1.001, my = gy - 1.001; if (dye) for (let k = 0; k < N; k++) { const a = A[k]; C0[k] *= a; C1[k] *= a; C2[k] *= a; }
    for (let j = 0, k = 0; j < gy; j++) for (let i = 0; i < gx; i++, k++) {
      const x = clamp(i - U[k] * d, 0, mx), y = clamp(j - Vy[k] * d, 0, my), a = x | 0, b = y | 0, u = x - a, v = y - b, q = b * gx + a, r = q + 1, s = q + gx, t = s + 1, m = 1 - u, n = 1 - v; U2[k] = ((U[q] * m + U[r] * u) * n + (U[s] * m + U[t] * u) * v) * f; V2[k] = ((Vy[q] * m + Vy[r] * u) * n + (Vy[s] * m + Vy[t] * u) * v) * f;
      if (dye) { R0[k] = (C0[q] * m + C0[r] * u) * n + (C0[s] * m + C0[t] * u) * v; R1[k] = (C1[q] * m + C1[r] * u) * n + (C1[s] * m + C1[t] * u) * v; R2[k] = (C2[q] * m + C2[r] * u) * n + (C2[s] * m + C2[t] * u) * v; R3[k] = (A[q] * m + A[r] * u) * n + (A[s] * m + A[t] * u) * v; }
    }
    if (dye) { for (let q = 0; q < 4; q++) { const C = this.D[q], R = E[q]; for (let j = 0, k = 0; j < gy; j++) { const u = j ? gx : 0, w = j < gy - 1 ? gx : 0, e = k + gx - 1; C[k] = R[k] + (R[k] + R[k + 1] + R[k - u] + R[k + w] - 4 * R[k]) * .035; for (k++; k < e; k++) C[k] = R[k] + (R[k - 1] + R[k + 1] + R[k - u] + R[k + w] - 4 * R[k]) * .035; C[k] = R[k] + (R[k - 1] + R[k] + R[k - u] + R[k + w] - 4 * R[k]) * .035; k++; } } for (let k = 0; k < N; k++) { const a = A[k]; if (a > .002) { C0[k] /= a; C1[k] /= a; C2[k] /= a; } else C0[k] = C1[k] = C2[k] = 0; } }
    U.set(U2); Vy.set(V2);
  }
  // 그림 세 벌을 돌려써요(칩이 아직 읽는 그림에 덮어쓰면 통째로 베끼느라 멈칫해요)
  // 옅게 퍼진 색은 우유를 탄 듯 뽀얗게(파란 물에 섞여 칙칙해지지 않게)
  upload(R) { if (!this.up && this.tex) return; this.up = false; const px = this.px, [r, g, b, a] = this.D; for (let k = 0; k < a.length; k++) { const A = Math.min(.86, a[k] * .86), q = k * 4, w = Math.max(0, 1 - a[k]) * .55, z = A * 255; px[q] = (r[k] + (1 - r[k]) * w) * z; px[q + 1] = (g[k] + (1 - g[k]) * w) * z; px[q + 2] = (b[k] + (1 - b[k]) * w) * z; px[q + 3] = z; } const gl = R.gl, L = this.txs || (this.txs = []), i = this.ti = ((this.ti | 0) + 1) % 3; this.tex = L[i]; if (!this.tex) this.tex = L[i] = R.fromPixels(px, this.gx, this.gy); else { R.flush(); gl.bindTexture(gl.TEXTURE_2D, this.tex.id); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.gx, this.gy, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); R.cur = null; } }
  // ---- 거품 더미 ----
  addFoam(x, n = 1, s = 34) { for (let i = 0; i < n; i++) { if (this.foam.length >= this.foamMax) { const f = this.foam[Math.random() * this.foam.length | 0]; f.s = Math.min(70, f.s + 2); continue; } this.foam.push({ x: clamp(x + rnd(-40, 40), this.x0 + 14, this.x1 - 14), s: 4, S: s * rnd(.7, 1.35), r: rnd(6.28), o: rnd(6.28), l: rnd(60, 140), h: 0 }); } }
  // ---- 물 위에 둥둥 뜨는 작은 조각(씨·부스러기·밥알) ---- k 그림, s 크기, c 색
  addBits(k, x, n, s, c, l = 12) { for (let i = 0; i < n; i++) { if (this.bits.length > 44) this.bits.shift(); this.bits.push({ k, x: clamp(x + rnd(-26, 26), this.x0 + 14, this.x1 - 14), y: this.surf(x) - 4, vx: rnd(-120, 120), vy: -rnd(60, 230), s: s * rnd(.75, 1.2), c, r: rnd(6.28), vr: rnd(-5, 5), l: l * rnd(.7, 1.2) }); } }
  // 물 위에 뜬 거품과 조각을 손으로 쓸기
  sweep(x, y, dx, r = 70) { for (const L of [this.foam, this.bits]) for (const f of L) { const d = Math.hypot(f.x - x, this.surf(f.x) - (f.h || 0) - y); if (d < r) f.x = clamp(f.x + dx * .7 * (1 - d / r), this.x0 + 14, this.x1 - 14); } }
  update(dt) {
    this.t += dt; const L = this.level; if (this.to !== L) { const d = clamp(this.to - L, -this.rate * dt || -90 * dt, this.rate * dt || 90 * dt); this.level += d; if (Math.abs(this.to - this.level) < .5) this.level = this.to; } this.disp += (this.dispTo - this.disp) * Math.min(1, dt * 5); this.over = Math.max(0, this.level + this.disp - this.max); if (this.over > 2 && this.level > 12) { this.level -= Math.min(this.over, dt * (24 + this.over * 1.2)); this.to = Math.min(this.to, Math.max(this.level, this.filling ? this.to : this.level)); } this.off = this.level < 6; if (this.off) { this.h.fill(0); this.v.fill(0); this.foam.length = this.bits.length = 0; if (this.dyed) this.clean(1); return; }
    // 물결(파동 방정식)
    const n = this.n, h = this.h, v = this.v, k = (this.c / this.dx) ** 2, sub = Math.max(1, Math.ceil(dt / .006)), s = dt / sub, dm = Math.pow(this.damp, dt * 60 / sub), dep = Math.min(1, this.level / 60), low = this.lv * .95; for (let q = 0; q < sub; q++) { for (let i = 0; i < n; i++) { const l = h[i ? i - 1 : 0], r = h[i < n - 1 ? i + 1 : n - 1]; v[i] = (v[i] + ((l + r - 2 * h[i]) * k * dep - h[i] * 26) * s) * dm; } let m = 0; for (let i = 0; i < n; i++) { h[i] = clamp(h[i] + v[i] * s, -this.level * .8, this.level * .8 + 20); m += h[i]; } m /= n; for (let i = 0; i < n; i++) h[i] = Math.min(h[i] - m, low); }   // 얕은 물을 세게 때려도 수면이 바닥 밑으로 꺼지지 않게
    for (let i = 1; i < n - 1; i++) v[i] += (v[i - 1] + v[i + 1] - 2 * v[i]) * .06;
    if (this.swell) for (let i = 0; i < n; i++) v[i] += Math.sin(this.t * 1.7 + i * .16) * this.swell * dt;
    if (this.rest) { /* 화면에 안 보이는 동안은 색 섞기를 쉬어요(태블릿 힘 아끼기) */ } else if (this.dyed && (this.sl = (this.sl || 0) + 1) % (this.moving > 0 ? 2 : 3) === 0) { this.flow1(dt * 2); this.f2 = dt * 2; } else if (this.f2) { this.flow2(this.f2); this.f2 = 0; }   // 한 번 셈을 두 장면에 나눠서 한 장면만 무거워지지 않게
    const F = this.foam; for (let i = F.length - 1; i >= 0; i--) { const f = F[i]; f.l -= dt; f.s += ((f.l < 0 ? 0 : f.S) - f.s) * Math.min(1, dt * 4); const u = clamp((f.x - this.x0) / this.dx, 1, n - 2) | 0; f.x += (-(h[u + 1] - h[u - 1]) * 1.6 + Math.sin(this.t * .7 + f.o) * 3 + (this.pull ? (this.pull - f.x) * 1.4 : 0)) * dt; f.x = clamp(f.x, this.x0 + f.s * .4, this.x1 - f.s * .4); if (f.l < 0 && f.s < 3) F.splice(i, 1); }
    const T = this.bits; for (let i = T.length - 1; i >= 0; i--) { const b = T[i], y = this.surf(b.x); b.l -= dt; b.vy += 1100 * dt; b.y += b.vy * dt; if (b.y > y) { b.y = y; b.vy = 0; b.vx *= Math.exp(-1.6 * dt); b.vr *= Math.exp(-2 * dt); if (this.pull) b.x += (this.pull - b.x) * 1.4 * dt; } b.x += (b.vx - this.tilt(b.x) * 60) * dt; b.r += b.vr * dt; if (b.x < this.x0 + 12 || b.x > this.x1 - 12) { b.x = clamp(b.x, this.x0 + 12, this.x1 - 12); b.vx *= -.6; } if (b.l < 0) T.splice(i, 1); }
    // 서로 겹치면 살짝 밀고 위로 쌓여요
    if ((this.fn = (this.fn || 0) + 1) % 2 === 0) for (let i = 0; i < F.length; i++) { const a = F[i]; let up = 0; for (let j = 0; j < i; j++) { const b = F[j], d = a.x - b.x, m = (a.s + b.s) * .36; if (Math.abs(d) < m) { const p = (m - Math.abs(d)) * .02 * (d < 0 ? -1 : 1); a.x += p; b.x -= p; up = Math.max(up, b.h + (m - Math.abs(d)) * .55); } } a.h += (Math.min(up, 90) - a.h) * .12; }
  }
  // x 자리에 거품이 얼마나 높이 쌓였는지, 한 움큼 떠내기(떠낸 수)
  foamAt(x, y) { for (const f of this.foam) if (f.S && Math.hypot(f.x - x, this.surf(f.x) - f.h - f.s * .12 - y) < f.s * .42) return true; return false; }
  pileAt(x) { let m = 0; for (const f of this.foam) if (Math.abs(f.x - x) < f.s * .5) m = Math.max(m, f.h + f.s * .5); return m; }
  scoop(x, y, r = 60) { let n = 0; for (let i = this.foam.length - 1; i >= 0 && n < 5; i--) { const f = this.foam[i], fy = this.surf(f.x) - f.h; if (f.S && Math.hypot(f.x - x, fy - y) < r) { this.foam.splice(i, 1); n++; } } return n; }
  popFoam(x, y, r = 40) { let n = 0; for (let i = this.foam.length - 1; i >= 0; i--) { const f = this.foam[i], fy = this.surf(f.x) - f.h; if (f.S && Math.hypot(f.x - x, fy - y) < r + f.s * .5) { FX.bubbles(f.x, fy, 2, { life: .7 }); f.l = -1; f.S = 0; n++; } } if (n) S.play('foampop', { x, v: Math.min(1, .3 + n * .15) }); return n; }
  // 물 채우기: 통 옆이 휘어 있으면(side) 여러 겹으로 나눠 모양을 맞춰요
  fill(R, tex, c0, c1, pad = 0) {
    const { n, tp, bt } = this, rows = this.side ? 6 : 1, L = (a, b, t) => a + (b - a) * t, C = t => col(L(c0[0], c1[0], t), L(c0[1], c1[1], t), L(c0[2], c1[2], t), L(c0[3], c1[3], t));
    for (let r = 0; r < rows; r++) { const t0 = r / rows, t1 = (r + 1) / rows; for (let i = 0; i < n; i++) { const X = this.x0 + i * this.dx, Y = this.bottom - this.lv + this.h[i] + pad, B = this.bottomAt ? this.bottomAt(X) : this.bottom, ya = L(Y, B, t0), yb = L(Y, B, t1); tp[i * 2] = this.side ? this.side(X, ya) : X; tp[i * 2 + 1] = ya; bt[i * 2] = this.side ? this.side(X, yb) : X; bt[i * 2 + 1] = yb; } if (tex) R.strip(tex, tp, bt, n, 0xffffffff, 0xffffffff, .5 / this.gx, 1 - .5 / this.gx, L(.5 / this.gy, 1 - .5 / this.gy, t0), L(.5 / this.gy, 1 - .5 / this.gy, t1)); else R.strip(null, tp, bt, n, C(t0), C(t1)); }
  }
  // 뒤쪽 물(친구들 뒤)
  drawBack(R) { if (this.off) return; const c = this.color, d = this.deep; this.fill(R, null, [...c, this.back], [...d, this.back + .12], -9); }
  // 앞쪽 물(친구들 앞): 비치는 색 + 섞인 색 + 반짝이는 수면
  drawFront(R) {
    if (this.off) return; const c = this.color, d = this.deep; this.fill(R, null, [...c, this.a], [...d, this.a + .1]); if (this.dyed) { this.upload(R); this.fill(R, this.tex); }
    const q = Water.q || (Water.q = new Float32Array(2048)), n = this.n; for (let i = 0; i < n; i++) { const X = this.x0 + i * this.dx, Y = this.bottom - this.lv + this.h[i]; q[i * 2] = this.side ? this.side(X, Y) : X; q[i * 2 + 1] = Y + 2; } R.line(q, n, 6, col(1, 1, 1, .62)); for (let i = 0; i < n; i++) q[i * 2 + 1] += 8; R.line(q, n, 9, col(1, 1, 1, .15));
    // 물속에 어른거리는 빛
    for (let i = 0; i < 7; i++) { const u = ((i * .61803 + this.t * .013 * (i % 2 ? 1 : -1)) % 1 + 1) % 1, x = lerp(this.x0 + 40, this.x1 - 40, u), y = this.surf(x) + 26 + (i * 37 % 60) * this.level / 160; if (y < this.bottom - 10) FX.icon(K.ring, x, y, 60 + (i * 13 % 40), [1, 1, 1], .10 + .06 * Math.sin(this.t * 2 + i), 0, true, .3); }
    for (const b of this.bits) FX.icon(b.k, b.x, b.y - b.s * .12, b.s, b.c, Math.min(1, b.l * 1.5), b.r); this.drawFoam(R);
  }
  drawFoam(R) { for (const f of this.foam) { const y = this.surf(f.x) - f.h - f.s * .12 + this.foamY; FX.icon(K.foam, f.x, y, f.s * (1 + Math.sin(this.t * 2 + f.o) * .03), [1, 1, 1], .97, f.r); } }
}

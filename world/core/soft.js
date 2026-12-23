// 말랑한 몸: 몸은 단단한 덩어리로 움직이고(자리·각도), 그 위에 눌림·늘어남·휘청·출렁임을 정해진 만큼만 더해요.
// 그물점이 따로 밀리지 않아서 아무리 던지고 흔들어도 얼굴이 접히거나 찢어지지 않아요.

export const NX = 7, NY = 7, N = NX * NY;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// 그림의 모양(알파)에서 그물 무게와 바깥 테두리 점을 뽑아요. a: 64×64 알파(0~255)
export function shapeOf(a, S = 64) {
  const at = (u, v) => a[Math.min(S - 1, Math.max(0, v * S | 0)) * S + Math.min(S - 1, Math.max(0, u * S | 0))];
  const mass = new Float32Array(N);
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    let s = 0, n = 0; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const u = i / (NX - 1) + x * .035, v = j / (NY - 1) + y * .035; if (u < 0 || v < 0 || u > 1 || v > 1) continue; n++; if (at(u, v) > 100) s++; }
    mass[j * NX + i] = .04 + (n ? s / n : 0);
  }
  // 테두리: 가운데(무게중심)에서 바깥으로 28방향으로 쏴서 마지막으로 닿는 곳
  let cx = 0, cy = 0, c = 0; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (a[y * S + x] > 100) { cx += x; cy += y; c++; }
  cx = c ? cx / c / S : .5; cy = c ? cy / c / S : .5;
  const hull = []; const K = 28;
  for (let k = 0; k < K; k++) { const t = k / K * Math.PI * 2, dx = Math.cos(t), dy = Math.sin(t); let bu = cx, bv = cy; for (let r = 0; r < .9; r += .008) { const u = cx + dx * r, v = cy + dy * r; if (u < 0 || v < 0 || u > 1 || v > 1) break; if (at(u, v) > 100) { bu = u; bv = v; } } hull.push(bu, bv); }
  // 발판: 맨 아래에 닿는 폭. 발이 좁은 친구(유주·병아리)도 넘어지지 않게 보이지 않는 넓은 발판을 대요
  let low = 0; for (let y = S - 1; y >= 0 && !low; y--) for (let x = 0; x < S; x++) if (a[y * S + x] > 100) { low = (y + 1) / S; break; }
  let l = 1, r = 0; for (let y = Math.max(0, (low - .07) * S | 0); y < low * S; y++) for (let x = 0; x < S; x++) if (a[y * S + x] > 100) { l = Math.min(l, x / S); r = Math.max(r, (x + 1) / S); }
  l = clamp(Math.min(l + .02, cx - .27), 0, 1); r = clamp(Math.max(r - .02, cx + .27), 0, 1); hull.push(l, low, r, low, cx, low);
  return { mass, hull: new Float32Array(hull), cx, cy, low };
}

const HX = new Float64Array(64), HY = new Float64Array(64), NR = new Uint8Array(64);   // 바닥 셈에 잠깐 쓰는 칸(테두리 점은 서른하나). NR은 바닥에 가까운 점들: 첫 바퀴에서 적어 두고 다음 바퀴부터는 그 점들만 봐요
export class Soft {
  constructor(sh, x, y, w, h) {
    this.sh = sh; this.m = sh.mass; const F = () => new Float32Array(N);
    this.x = F(); this.y = F(); this.qx = F(); this.qy = F(); this.ax = F(); this.ay = F(); this.avx = F(); this.avy = F(); this.dx = F(); this.dy = F(); this.dvx = F(); this.dvy = F(); this.fw = F(); this.lm = F(); this.face = F();
    this.mid();
    this.hn = sh.hull.length / 2; this.hx = new Float32Array(this.hn); this.hy = new Float32Array(this.hn); this.hpy = new Float32Array(this.hn);
    // 상태: 자리·각도·빠르기, 눌림(e1: +납작 −길쭉, e2: 비스듬), 휘청(sw)
    this.cx = x; this.cy = y; this.a = 0; this.vcx = 0; this.vcy = 0; this.w0 = 0; this.e1 = this.e2 = this.u1 = this.u2 = 0; this.sw = this.swv = 0; this.s00 = this.s11 = 1; this.s01 = 0;
    this.air = true; this.gr = 0; this.hitV = 0; this.stretch = 0;
    // 나중에 생기는 칸도 여기서 미리: 친구마다 칸이 다르면 엔진이 같은 셈을 못 묶어서 느려지고 쓰레기(메모리)가 잔뜩 나와요. step·lay·inv는 재주(powers_b)가 바꿔 끼워요
    this.w = this.h = this.foot = this.I = this.gu = this.gv = this.gru = this.grv = this.lx = this.ly = this.flatY = this.pull = this.wallHit = this.qn = 0; this.okx = x; this.oky = y; this.fresh = true; this.still = this.quiet = false; this.flatF = this.wp = null; this.step = this.step; this.lay = this.lay; this.inv = this.inv;
    this.k = 1; this.grav = 2500; this.want = 0; this.right = 1; this.fric = 1; this.up = 620; this.press = 0; this.lag = .55; this.floorVX = 0;
    this.pose = { sx: 1, sy: 1, lean: 0, bend: 0, wave: 0, wt: 0, puff: 0 };
    this.grabs = []; this.floor = null; this.wallL = -1e9; this.wallR = 1e9; this.roof = -1e9; this.guard(.5, .4, .3, .22); this.resize(w, h); this.set(x, y);
  }
  mid() { let M = 0, cu = 0, cv = 0; for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const m = this.m[j * NX + i]; M += m; cu += i / (NX - 1) * m; cv += j / (NY - 1) * m; } this.M = M; this.ccx = cu / M; this.ccy = cv / M; }
  // 다른 모양으로 바꾸기(앉은 모습 ↔ 웅크린 모습). 발 닿은 자리와 빠르기는 그대로. f: 얼굴 자리 [u,v,ru,rv]
  reshape(sh, w, h, f) { const y = this.cy + this.foot; this.sh = sh; this.m = sh.mass; this.mid(); this.w = this.h = 0; this.guard(...f); this.resize(w, h); this.cy = y - this.foot; this.dx.fill(0); this.dy.fill(0); this.dvx.fill(0); this.dvy.fill(0); for (const g of this.grabs) { g.ox = g.oy = 0; for (let k = 0; k < N; k++) { const ex = this.qx[k] - g.gx, ey = this.qy[k] - g.gy, R = w * .3; g.w[k] = Math.exp(-(ex * ex + ey * ey) / (2 * R * R)); } } this.fresh = true; this.lay(0); }
  // 얼굴 자리(단단하게 지킬 곳): 가운데(u,v)와 반지름(그림 비율)
  guard(u, v, ru, rv) { for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const d = Math.hypot((i / (NX - 1) - u) / ru, (j / (NY - 1) - v) / rv), k = j * NX + i; this.face[k] = clamp((1.75 - d) / .75, 0, 1); } this.gu = u; this.gv = v; this.gru = ru; this.grv = rv; if (this.w) this.resize(this.w, this.h); }
  faceAt(u, v) { return clamp((2.1 - Math.hypot((u - this.gu) / this.gru, (v - this.gv) / this.grv)) / 1.1, 0, 1); }
  resize(w, h) {
    const rx = this.w ? w / this.w : 1, ry = this.h ? h / this.h : 1; this.w = w; this.h = h; this.foot = (this.sh.low - this.ccy) * h; this.I = (w * w + h * h) / 12;
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const k = j * NX + i, X = (i / (NX - 1) - this.ccx) * w, Y = (j / (NY - 1) - this.ccy) * h; this.qx[k] = X; this.qy[k] = Y;
      const far = clamp((Math.hypot(X / w, Y / h) - .16) / .36, 0, 1), f = (1 - this.face[k]) * far * (Y > this.foot * .7 ? .45 : 1); this.fw[k] = f; this.lm[k] = w * (.012 + .115 * f);
    }
    const H = this.sh.hull; for (let n = 0; n < this.hn; n++) { this.hx[n] = (H[n * 2] - this.ccx) * w; this.hy[n] = (H[n * 2 + 1] - this.ccy) * h; }
    for (const g of this.grabs || []) { g.gx *= rx; g.gy *= ry; } if (rx !== 1) for (let k = 0; k < N; k++) { this.dx[k] *= rx; this.dy[k] *= ry; }
  }
  // 무게중심을 (x,y)에 똑바로 놓기
  set(x, y, a = 0) { this.cx = x; this.cy = y; this.a = a; this.vcx = this.vcy = this.w0 = 0; this.e1 = this.e2 = this.u1 = this.u2 = this.sw = this.swv = 0; this.dx.fill(0); this.dy.fill(0); this.dvx.fill(0); this.dvy.fill(0); this.s00 = this.s11 = 1; this.s01 = 0; this.fresh = true; this.lay(0); }
  stand(x, floorY) { this.set(x, floorY - this.foot); }
  push(vx, vy) { this.vcx += vx; this.vcy += vy; }
  setV(vx, vy) { this.vcx = vx; this.vcy = vy; }
  spin(w) { this.w0 += w; }
  // 콕 찌르기: 누른 곳이 안쪽으로 들어가고, 몸이 반대쪽으로 휘청
  poke(x, y, s = 420, r = .26) {
    const R = this.w * r, X = this.x, Y = this.y; let nx = this.cx - x, ny = this.cy - y; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l; const g = Math.min(1, l / (this.w * .2));
    for (let k = 0; k < N; k++) { const ex = X[k] - x, ey = Y[k] - y, d = Math.exp(-(ex * ex + ey * ey) / (2 * R * R)) * (.35 + .65 * (1 - this.face[k])); this.dvx[k] += (nx * g + ex / R * .3 * (1 - g)) * s * d; this.dvy[k] += (ny * g + ey / R * .3 * (1 - g)) * s * d; }
    const c = s / (this.h * .5) * .34 * (.4 + .6 * g); this.u1 += (ny * ny - nx * nx) * c; this.u2 -= 2 * nx * ny * c * .6; this.swv += nx * g * s / (this.h * .5) * .55;
  }
  // 꾹 눌렀다 놓은 것처럼: s>0 납작, s<0 길쭉
  squash(s = 300) { this.u1 += s / (this.h * .5) * 1.15; }
  // 흔들흔들
  wobble(s = 260) { this.swv += s / (this.h * .5) * 1.05; }
  // 잡기: id는 손가락. r: 함께 늘어나는 둘레(몸 폭의 비율). 돌려준 것의 tx,ty를 옮기면 따라와요. k: 따라오는 힘
  grab(id, x, y, r = .3) {
    const u = this.inv(x, y), gx = clamp((u.u - this.ccx) * this.w, -this.ccx * this.w, (1 - this.ccx) * this.w), gy = clamp((u.v - this.ccy) * this.h, -this.ccy * this.h, (1 - this.ccy) * this.h), w = new Float32Array(N), R = this.w * r;
    for (let k = 0; k < N; k++) { const ex = this.qx[k] - gx, ey = this.qy[k] - gy; w[k] = Math.exp(-(ex * ex + ey * ey) / (2 * R * R)); }
    const g = { id, x, y, tx: x, ty: y, gx, gy, w, k: .3, ox: 0, oy: 0, lim: this.w * .17 * (1 - .72 * this.faceAt(u.u, u.v)), slack: 1 }; this.grabs = this.grabs.filter(o => o.id !== id); this.grabs.push(g); return g;
  }
  let(g) { for (let k = 0; k < N; k++) { this.dx[k] += g.w[k] * g.ox; this.dy[k] += g.w[k] * g.oy; } }   // 놓으면 늘어났던 곳이 튕겨 돌아와요
  drop(id) { this.grabs = this.grabs.filter(o => { if (o.id !== id) return true; this.let(o); return false; }); }
  dropAll() { for (const g of this.grabs) this.let(g); this.grabs.length = 0; }
  get held() { return this.grabs.length > 0; }
  // 손가락에 잡혔는지(의자·욕조에 앉힌 것은 빼고)
  get byHand() { for (const g of this.grabs) if (g.id !== 'seat') return true; return false; }
  get speed() { return Math.hypot(this.vcx, this.vcy); }
  // 그림 안의 자리(u,v 0~1)가 지금 세상 어디인지
  at(u, v, out) { const fx = clamp(u * (NX - 1), 0, NX - 1.001), fy = clamp(v * (NY - 1), 0, NY - 1.001), i = fx | 0, j = fy | 0, a = fx - i, b = fy - j, k = j * NX + i, w0 = (1 - a) * (1 - b), w1 = a * (1 - b), w2 = (1 - a) * b, w3 = a * b; out = out || {}; out.x = this.x[k] * w0 + this.x[k + 1] * w1 + this.x[k + NX] * w2 + this.x[k + NX + 1] * w3; out.y = this.y[k] * w0 + this.y[k + 1] * w1 + this.y[k + NX] * w2 + this.y[k + NX + 1] * w3; return out; }
  // 세상의 자리 → 그림 안의 자리
  inv(x, y, out) { const dx = x - this.cx, dy = y - this.cy, id = 1 / (this.s00 * this.s11 - this.s01 * this.s01), X = (dx * this.s11 - dy * this.s01) * id, Y = (dy * this.s00 - dx * this.s01) * id, c = Math.cos(this.a), s = Math.sin(this.a); out = out || {}; out.u = (X * c + Y * s) / this.w + this.ccx; out.v = (Y * c - X * s) / this.h + this.ccy; return out; }

  step(h) {
    const P = this.pose, G = this.grabs, I = this.I, hh = this.h * .5; const px = this.cx, py = this.cy, pa = this.a, ovx = this.vcx, ovy = this.vcy; let seat = false; for (const g of G) if (g.id === 'seat') seat = true; const held = G.length > 0;
    // ---- 힘 ----
    this.vcy += this.grav * h; const dr = Math.exp(-.3 * h); this.vcx *= dr; this.vcy *= dr;
    if (this.right) { let d = this.want - this.a; d -= Math.PI * 2 * Math.round(d / (Math.PI * 2)); const kr = (seat ? 150 : held ? 19 : this.air ? 22 : 120) * this.right, cr = seat ? 16 : held ? 3.4 : this.air ? 1.2 : 7; this.w0 += (kr * clamp(d, -1.3, 1.3) - cr * this.w0) * h; }
    this.w0 = clamp(this.w0, -24, 24); const sp0 = Math.sqrt(this.vcx * this.vcx + this.vcy * this.vcy); if (sp0 > 3600) { this.vcx *= 3600 / sp0; this.vcy *= 3600 / sp0; }
    this.cx += this.vcx * h; this.cy += this.vcy * h; this.a += this.w0 * h;
    // ---- 눌림·늘어남 ----
    const s00 = this.s00, s01 = this.s01, s11 = this.s11; let c = Math.cos(this.a), s = Math.sin(this.a), t1 = this.press * .55, t2 = 0;
    const along = (x, y, m) => { const l = x * x + y * y; if (l < 1e-6) return; t1 += m * (x * x - y * y) / l; t2 += m * 2 * x * y / l; };
    if (this.air && !held) { const v = Math.sqrt(this.vcx * this.vcx + this.vcy * this.vcy); if (v > 420) along(this.vcx, this.vcy, Math.min(.15, (v - 420) / 6500)); }
    // ---- 손가락 ----
    let gv = 0; for (let it = 0; it < (G.length > 1 ? 3 : 1); it++) for (const g of G) {
      if (!it) { const q = g.lag || this.lag; gv += (g.tx - g.x) * q / G.length; g.x += (g.tx - g.x) * q; g.y += (g.ty - g.y) * q; if (g.lag) g.lag = g.lag > .5 ? 0 : g.lag + h * 1.6; } const X = g.gx * c - g.gy * s, Y = g.gx * s + g.gy * c, rx = s00 * X + s01 * Y, ry = s01 * X + s11 * Y; let ex = g.x - this.cx - rx, ey = g.y - this.cy - ry; const e = Math.sqrt(ex * ex + ey * ey), lim = g.lim * g.slack, k = e > lim ? Math.max(g.k, 1 - lim / e) : g.k; g.e = e;
      ex *= k; ey *= k; const k00 = 1 + ry * ry / I, k01 = -rx * ry / I, k11 = 1 + rx * rx / I, id = 1 / (k00 * k11 - k01 * k01), lx = (k11 * ex - k01 * ey) * id, ly = (k00 * ey - k01 * ex) * id; this.cx += lx; this.cy += ly; this.a += (rx * ly - ry * lx) / I; c = Math.cos(this.a); s = Math.sin(this.a);
    }
    // 두 곳을 잡고 당기면 그쪽으로 쭈욱, 한 곳만 잡으면 매달린 쪽으로 살짝
    let pull = 0; if (G.length > 1) { const a = G[0], b = G[G.length - 1], L = Math.max(this.w * .22, Math.hypot(a.gx - b.gx, a.gy - b.gy)), D = Math.hypot(a.x - b.x, a.y - b.y), m = clamp(Math.log(Math.max(.2, D / L)) * .85, -.24, .36); along(b.x - a.x, b.y - a.y, m); pull = Math.max(0, D - L); } else if (held && !seat) { const g = G[0]; if (this.air) along(this.cx - g.x, this.cy - g.y, .05); }
    this.pull = pull; const w2 = 340 * this.k, me = this.foot * this.foot * .42, gr = this.gr += ((this.air ? 0 : 1) - this.gr) * .12, dm = (held ? 9 : 4.4 + 11 * gr) * Math.sqrt(this.k), e10 = this.e1; t1 -= this.grav * this.foot / (me * w2) * gr;   // 서 있을 때 제 무게로 주저앉지 않게
    this.u1 += ((t1 - this.e1) * w2 - this.u1 * dm) * h; this.u2 += ((t2 - this.e2) * w2 - this.u2 * dm) * h; this.u1 = clamp(this.u1, -14, 14); this.u2 = clamp(this.u2, -10, 10); this.e1 += this.u1 * h; this.e2 += this.u2 * h; this.form();
    // ---- 바닥: 몸 전체가 올라오고, 돌고, 눌리면서 나눠 받아요 ----
    const F = this.floor, pf = 1 + P.puff, sx = P.sx * pf, sy = P.sy * pf, fo = (1 - P.sy) * this.foot, n0 = this.hn, { hx, hy, hpy } = this, flat = F === this.flatF, FY = this.flatY, X_ = HX, Y_ = HY, mg = this.h * .4; for (let n = 0; n < n0; n++) { X_[n] = hx[n] * sx; Y_[n] = hy[n] * sy + fo; } let nl = n0, hit = 0, crx = 0, cry = 0, cn = 0, wall = 0; this.hitV = 0;   // flatF: 평평한 바닥이면 높이(flatY)를 점마다 다시 묻지 않아요
    if (F) for (let it = 0; it < 4; it++) {
      let any = false, m = 0; c = Math.cos(this.a); s = Math.sin(this.a); const S00 = this.s00, S01 = this.s01, S11 = this.s11, sat = 1 - this.stretch * this.stretch;
      for (let q = 0; q < nl; q++) {
        const n = it ? NR[q] : q, X0 = X_[n], Y0 = Y_[n], X = X0 * c - Y0 * s, Y = X0 * s + Y0 * c, rx = S00 * X + S01 * Y, ry = S01 * X + S11 * Y, wy = this.cy + ry, pen = wy - (flat ? FY : F(this.cx + rx, this)); if (!it && pen > -mg) NR[m++] = n; if (pen <= -.35) continue; if (!it) cn++; if (pen <= 0) { if (!it) { crx += rx; cry += ry; } continue; } any = true;
        if (!it) { const vn = this.fresh ? ovy : (wy - hpy[n]) / h; if (vn > hit) hit = vn; crx += rx; cry += ry; } const je = ry * sat, l = pen * .8 / (1 + rx * rx / I + je * je / me); this.cy -= l; this.a -= rx * l / I; this.e1 += je * l / me;
      } if (!any) break; if (!it) nl = m; this.form();
    }
    this.u1 = clamp((this.e1 - e10) / h, -14, 14);
    if (this.wallL > -1e8 || this.wallR < 1e8) { let lo = 1e9, hi = -1e9; c = Math.cos(this.a); s = Math.sin(this.a); for (let n = 0; n < n0; n++) { const X0 = X_[n], Y0 = Y_[n], X = X0 * c - Y0 * s, Y = X0 * s + Y0 * c, x = this.cx + this.s00 * X + this.s01 * Y; if (x < lo) lo = x; if (x > hi) hi = x; } const a = this.wallL - lo, b = hi - this.wallR, cx0 = this.cx; if (a > 0 && b > 0) this.cx += (a - b) * .5; else if (a > 0) { this.cx += a; if (ovx < -260) { this.u1 += ovx / hh * .35; this.wallHit = -ovx; } } else if (b > 0) { this.cx -= b; if (ovx > 260) { this.u1 -= ovx / hh * .35; this.wallHit = ovx; } } wall = this.cx - cx0; }
    if (this.cy - this.foot < this.roof) this.cy = this.roof + this.foot;
    c = Math.cos(this.a); s = Math.sin(this.a); for (let n = 0; n < n0; n++) { const X0 = X_[n], Y0 = Y_[n]; hpy[n] = this.cy + this.s01 * (X0 * c - Y0 * s) + this.s11 * (X0 * s + Y0 * c); }
    // ---- 빠르기 ----
    const ih = 1 / h; this.vcx = (this.cx - wall - px) * ih; if (wall && this.vcx * wall < 0) this.vcx = -.4 * (held ? gv * wall < 0 ? gv * ih : 0 : this.vcx); /* 든 채로 벽에 눌린 것은 손이 움직인 만큼만 튕겨요 */ this.vcy = (this.cy - py) * ih; this.w0 = clamp((this.a - pa) * ih, -24, 24); this.air = !cn; this.hitV = hit; if (cn) { const m = Math.min(ovy, -this.up); if (this.vcy < m) this.vcy = m; }   // 바닥에 세게 부딪혀도 튀어 오르는 빠르기는 여기까지(첫 계산에서 눌러 둔 것이 다음 계산에서 풀리지 않게)
    if (cn && gr > .35 && Math.abs(this.vcy) < 90 && Math.abs(this.u1) < 1.6) { this.vcy *= .55; this.u1 *= .72; }   // 가만히 서면 잔떨림 없이
    if (cn) { crx /= cn; cry /= cn; const st = this.vcx - this.w0 * cry - this.floorVX, j = -st * (1 - Math.exp(-13 * this.fric * h)) / (1 + cry * cry / I); this.vcx += j; this.w0 -= cry * j / I * .55; }
    // ---- 휘청(옆으로 빨라지거나 멈출 때) ----
    this.swv += -(this.vcx - ovx) / hh * .42 + (-this.sw * 190 - this.swv * 4.6) * h; this.swv = clamp(this.swv, -8, 8); this.sw = clamp(this.sw + this.swv * h, -.42, .42);
    if (this.a > 40 || this.a < -40) { const t = Math.round(this.a / (Math.PI * 2)) * Math.PI * 2; this.a -= t; }
    this.lay(h); if (!(Math.abs(this.cx + this.cy + this.a + this.x[0] + this.y[N - 1] + this.dx[N >> 1]) < 1e7)) this.heal(px, py); else { this.okx = this.cx; this.oky = this.cy; }
  }
  // 숫자가 깨지면(NaN) 마지막으로 멀쩡하던 자리에 새로 세워요. 부딪힌 친구에게 번져 함께 사라지지 않게
  heal() { const P = this.pose; for (const k in P) if (!isFinite(P[k])) P[k] = k === 'sx' || k === 'sy' ? 1 : 0; for (const g of this.grabs.slice()) if (!isFinite(g.x + g.y + g.tx + g.ty + g.gx + g.gy + g.k + g.slack + g.lim)) this.drop(g.id); else g.ox = g.oy = 0; this.press = this.want = 0; this.right = 1; this.gr = 0; if (!isFinite(this.grav)) this.grav = 2500; if (!isFinite(this.wallL)) this.wallL = -1e9; if (!isFinite(this.wallR)) this.wallR = 1e9; this.set(isFinite(this.okx) ? this.okx : 640, isFinite(this.oky) ? this.oky : 400); console.warn('몸 숫자가 깨져서 다시 세움'); }
  // 그물점 놓기: 몸(자리·각도·눌림) + 자세 + 귀·꼬리·배의 출렁임 + 잡아당긴 곳
  //  quiet: 멀리 화면 밖에 있는 친구는 출렁임을 쉬어요(자리와 자세는 그대로 셈해요). 돌아오면 가만한 몸에서 다시 시작해요
  lay(h) {
    const lx = this.cx - this.lx, ly = this.cy - this.ly; this.lx = this.cx; this.ly = this.cy;
    if (this.quiet && h && !this.byHand) {
      if (!this.still) this.still = this.fresh = true; else if ((this.qn = (this.qn | 0) + 1) & 3 && !this.grabs.length) { const { x, y } = this; for (let k = 0; k < N; k++) { x[k] += lx; y[k] += ly; } return; }   // 안 보이는 동안은 네 번에 한 번만 모양을 다시 놓고, 그 사이에는 자리만 옮겨요
      h = 0; }
    if (this.still && (h || !this.quiet)) { this.still = false; this.dx.fill(0); this.dy.fill(0); this.dvx.fill(0); this.dvy.fill(0); }
    const P = this.pose, { x, y, qx, qy, ax, ay, avx, avy, dx, dy, dvx, dvy, fw, lm } = this, hh = this.h * .5, hw = this.w * .5, c = Math.cos(this.a), s = Math.sin(this.a), S0 = this.s00, S1 = this.s01, S2 = this.s11, pf = 1 + P.puff, bd = P.bend + this.sw, lean = P.lean, fo = (1 - P.sy) * this.foot, ih = h ? 1 / h : 0, fq = this.face, Fx = (this.gu - this.ccx) * this.w, Fy = (this.gv - this.ccy) * this.h, FU = Fx * c - Fy * s, FV = Fx * s + Fy * c;
    for (let k = 0; k < N; k++) {
      let X = qx[k] * P.sx * pf, Y = qy[k] * P.sy * pf + fo; const t = -qy[k] / hh; if (lean) X += lean * (t + .6) * hh * .7; if (bd) { const b = bd * clamp(t + .55, 0, 1.6); X += b * hh * .62; Y += b * qx[k] * .42; } if (P.wave) Y += Math.sin(qx[k] / hw * 2.2 - P.wt) * P.wave * hh * (.35 + .65 * Math.abs(qx[k] / hw));
      const U = X * c - Y * s, V = X * s + Y * c; let wx = this.cx + S0 * U + S1 * V, wy = this.cy + S1 * U + S2 * V; if (fq[k]) { const f = fq[k] * .66, a = U - FU, b = V - FV; wx += f * (a - S0 * a - S1 * b); wy += f * (b - S1 * a - S2 * b); }
      if (h) { if (this.fresh) { avx[k] = this.vcx; avy[k] = this.vcy; } else { const nx = (wx - ax[k]) * ih, ny = (wy - ay[k]) * ih, f = fw[k] * .95; dvx[k] -= (nx - avx[k]) * f; dvy[k] -= (ny - avy[k]) * f; avx[k] = nx; avy[k] = ny; } } ax[k] = wx; ay[k] = wy;
    }
    if (h) {
      this.fresh = false; const kc = 420 * h;
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
        const k = j * NX + i; let sx = 0, sy = 0, n = 0; if (i) { sx += dx[k - 1]; sy += dy[k - 1]; n++; } if (i < NX - 1) { sx += dx[k + 1]; sy += dy[k + 1]; n++; } if (j) { sx += dx[k - NX]; sy += dy[k - NX]; n++; } if (j < NY - 1) { sx += dx[k + NX]; sy += dy[k + NX]; n++; }
        const w = (430 - 200 * fw[k]) * this.k, d = 1 - (4.6 + 7 * this.face[k]) * h; dvx[k] = (dvx[k] + (sx / n - dx[k]) * kc - dx[k] * w * h) * d; dvy[k] = (dvy[k] + (sy / n - dy[k]) * kc - dy[k] * w * h) * d;
      }
      for (let k = 0; k < N; k++) { dx[k] += dvx[k] * h; dy[k] += dvy[k] * h; const l = dx[k] * dx[k] + dy[k] * dy[k], m = lm[k]; if (l > m * m) { const q = m / Math.sqrt(l); dx[k] *= q; dy[k] *= q; dvx[k] *= .6; dvy[k] *= .6; } }
      // 이웃한 점끼리 너무 가까워지지 않게
      const MX = this.w / (NX - 1), MY = this.h / (NY - 1); for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const k = j * NX + i; if (i) { const a = k - 1, mx = MX * (.36 - .29 * Math.max(fq[k], fq[a])), ex = dx[k] - dx[a], ey = dy[k] - dy[a], e = ex * ex + ey * ey; if (e > mx * mx) { const q = (1 - mx / Math.sqrt(e)) * .5, u = ex * q, v = ey * q; dx[k] -= u; dy[k] -= v; dx[a] += u; dy[a] += v; } } if (j) { const a = k - NX, my = MY * (.36 - .29 * Math.max(fq[k], fq[a])), ex = dx[k] - dx[a], ey = dy[k] - dy[a], e = ex * ex + ey * ey; if (e > my * my) { const q = (1 - my / Math.sqrt(e)) * .5, u = ex * q, v = ey * q; dx[k] -= u; dy[k] -= v; dx[a] += u; dy[a] += v; } } }
    }
    for (let k = 0; k < N; k++) { x[k] = ax[k] + dx[k]; y[k] = ay[k] + dy[k]; }
    for (const g of this.grabs) {
      if (!g.slack) continue; const X = g.gx * c - g.gy * s, Y = g.gx * s + g.gy * c; let ex = g.x - this.cx - S0 * X - S1 * Y, ey = g.y - this.cy - S1 * X - S2 * Y; const e = Math.sqrt(ex * ex + ey * ey), lim = g.lim * g.slack; if (e > lim) { ex *= lim / e; ey *= lim / e; } if (h) { g.ox += (ex - g.ox) * .5; g.oy += (ey - g.oy) * .5; }
      const ox = g.ox, oy = g.oy; for (let k = 0; k < N; k++) { const w = g.w[k]; x[k] += ox * w; y[k] += oy * w; }
    }
  }
  // 눌림(e1,e2) → 늘어난 모양. 아무리 세게 눌러도 납작은 1.28배, 길쭉은 1.4배쯤까지(너무 납작하면 얼굴이 뭉개져 보여요)
  form() { let m = Math.sqrt(this.e1 * this.e1 + this.e2 * this.e2); if (m > .75) { this.e1 *= .75 / m; this.e2 *= .75 / m; m = .75; } const L = m > 1e-5 ? .29 - .045 * this.e1 / m : .29, q = m > 1e-5 ? L * Math.tanh(m / L) / m : 1, p1 = this.e1 * q, p2 = this.e2 * q, mm = m * q, ch = Math.cosh(mm), sh = mm > 1e-5 ? Math.sinh(mm) / mm : 1; this.s00 = ch + sh * p1; this.s11 = ch - sh * p1; this.s01 = sh * p2; this.stretch = mm / L; }
  // 물속: 잠긴 만큼 떠오르고 느려져요. top(x): 물 높이, lift: 뜨는 힘(1이면 겨우 뜸), 돌려주는 값은 잠긴 비율
  buoy(top, h, lift = 1.5, flow = 0) {
    let sub = 0, fx = 0; const { x, y, m } = this, dp = this.h * .16; for (let k = 0; k < N; k++) { const d = clamp((y[k] - top(x[k])) / dp, 0, 1) * m[k]; if (d <= 0) continue; sub += d; fx += (x[k] - this.cx) * d; } sub /= this.M; fx /= this.M; if (sub <= 0) return 0;
    this.vcy -= this.grav * lift * sub * h; this.w0 -= fx * this.grav * lift * h / this.I * .5; const r = Math.exp(-4.6 * sub * h); this.vcy *= r; this.vcx = this.vcx * Math.exp(-2.2 * sub * h) + flow * sub * h; this.w0 *= Math.exp(-3.4 * sub * h); return sub;
  }
}

// 그물을 부드럽게 늘려 그릴 점으로(가로세로 3배). out: x,y가 번갈아
export const SUB = 3, GX = (NX - 1) * SUB + 1, GY = (NY - 1) * SUB + 1, GN = GX * GY;
const CR = []; for (let s = 0; s < SUB; s++) { const t = s / SUB, t2 = t * t, t3 = t2 * t; CR.push([-.5 * t3 + t2 - .5 * t, 1.5 * t3 - 2.5 * t2 + 1, -1.5 * t3 + 2 * t2 + .5 * t, .5 * t3 - .5 * t2]); }
const tx = new Float32Array(GX * NY), ty = new Float32Array(GX * NY);
// 원래 점(s 0)은 그대로, 사이 두 점은 둘레 네 점을 정해진 무게로. 가장자리에서는 한 칸 더 있는 것처럼 곧게 이어서, 끝이 휘지 않게
const [[A0, A1, A2, A3], [B0, B1, B2, B3]] = [CR[1], CR[2]];
export function refine(b, out) {
  const X = b.x, Y = b.y;
  for (let j = 0, o = 0, p = 0; j < NY; j++) {
    for (let c = 0; c < NX - 1; c++, p++, o += 3) {
      const x1 = X[p], x2 = X[p + 1], x0 = c ? X[p - 1] : 2 * x1 - x2, x3 = c < NX - 2 ? X[p + 2] : 2 * x2 - x1, y1 = Y[p], y2 = Y[p + 1], y0 = c ? Y[p - 1] : 2 * y1 - y2, y3 = c < NX - 2 ? Y[p + 2] : 2 * y2 - y1;
      tx[o] = x1; ty[o] = y1; tx[o + 1] = x0 * A0 + x1 * A1 + x2 * A2 + x3 * A3; ty[o + 1] = y0 * A0 + y1 * A1 + y2 * A2 + y3 * A3; tx[o + 2] = x0 * B0 + x1 * B1 + x2 * B2 + x3 * B3; ty[o + 2] = y0 * B0 + y1 * B1 + y2 * B2 + y3 * B3;
    }
    tx[o] = X[p]; ty[o] = Y[p]; p++; o++;
  }
  const J = GX * 2; let p = 0, o = 0;
  for (let c = 0; c < NY - 1; c++, o += J * 2) for (let i = 0; i < GX; i++, p++, o += 2) {
    const q = p + GX, x1 = tx[p], x2 = tx[q], x0 = c ? tx[p - GX] : 2 * x1 - x2, x3 = c < NY - 2 ? tx[q + GX] : 2 * x2 - x1, y1 = ty[p], y2 = ty[q], y0 = c ? ty[p - GX] : 2 * y1 - y2, y3 = c < NY - 2 ? ty[q + GX] : 2 * y2 - y1;
    out[o] = x1; out[o + 1] = y1; out[o + J] = x0 * A0 + x1 * A1 + x2 * A2 + x3 * A3; out[o + J + 1] = y0 * A0 + y1 * A1 + y2 * A2 + y3 * A3; out[o + J * 2] = x0 * B0 + x1 * B1 + x2 * B2 + x3 * B3; out[o + J * 2 + 1] = y0 * B0 + y1 * B1 + y2 * B2 + y3 * B3;
  }
  for (let i = 0; i < GX; i++, p++, o += 2) { out[o] = tx[p]; out[o + 1] = ty[p]; }
}

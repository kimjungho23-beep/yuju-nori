// 화면 유리: 튄 진흙·물방울·김이 화면에 묻고, 손으로 문질러 닦아요. 25초가 지나면 저절로 옅어져요.
// 묻은 것은 '두께'로 기억해요(그림판의 알파). 그릴 때 두께가 문턱을 넘는 곳만 물컹한 덩어리로 보여서, 방울끼리 저절로 엉겨 붙어요.
import { W, clamp, lerp, rnd, pick, chance } from './world.js';
import { FX, K } from './fx.js';
import { S } from './sound.js';
import { col } from './gl.js';
import { dot } from './skin.js';

const GW = 32, GH = 20, TW = 800, TH = 500, SD = .57;
const VS = `#version 300 es
layout(location=0) in vec2 aP; uniform vec4 uQ; out highp vec2 vT; void main(){ vT=mix(uQ.xy,uQ.zw,aP); gl_Position=vec4(vT.x*2.-1.,1.-vT.y*2.,0.,1.); }`;
const FS = `#version 300 es
precision highp float; in highp vec2 vT; out vec4 o; uniform sampler2D uT; uniform float uW;
float A(vec2 d){ return texture(uT,vT+d*vec2(1./800.,1./500.)).a; }
void main(){
  vec4 t=texture(uT,vT); float h=t.a; if(h<=.34&&(uW>.5||A(vec2(-3.,-6.))<=.2)){ o=vec4(0.); return; }   // 묻지 않은 자리(화면 거의 전부)는 여기서 끝
  float hx=A(vec2(2.4,0.))-A(vec2(-2.4,0.)), hy=A(vec2(0.,2.4))-A(vec2(0.,-2.4)), e=smoothstep(.34,.42,h), up=smoothstep(.34,.98,h);
  vec3 n=normalize(vec3(-hx,-hy,.14+.26*up)), L=vec3(-.46,-.66,.60); float d=max(0.,dot(n,L)), s=max(0.,dot(n,normalize(L+vec3(0.,0.,1.))));
  if(uW<.5){
    // 진흙·눈·꿀: 도톰하고 반들반들하게
    vec3 c=t.rgb/max(h,.01); float lum=dot(c,vec3(.333)), gl=mix(1.,.6,smoothstep(.72,.95,lum)); vec3 sd=mix(vec3(.84),vec3(.72,.86,1.),smoothstep(.6,.9,lum)); c*=mix(1.,.95,smoothstep(.85,1.,lum));
    c*=mix(sd,vec3(1.10),smoothstep(.05,.85,d)); c+=(pow(s,48.)*.75+pow(s,8.)*.10)*gl;
    float k=smoothstep(.20,.5,A(vec2(-3.,-6.)))*(1.-e)*.12, a=e*.98; o=vec4(c*a,a+k*(1.-a));
  } else {
    // 물방울: 속은 비치고 가장자리만 살짝 진하고, 왼쪽 위와 오른쪽 아래가 반짝
    float rim=1.-smoothstep(.40,.86,h), a=e*(.08+.40*rim*(1.-.7*d)), sp=(pow(s,40.)*.95+pow(max(0.,dot(n,normalize(vec3(.5,.72,.5)))),7.)*.34)*e; o=vec4(vec3(.42,.70,.92)*a+vec3(sp),a+sp*.9);
  }
}`;
let P = null, vao = null;
export const Glass = {
  T: null, D: null, F: null, g: new Float32Array(GW * GH), wg: new Float32Array(GW * GH), fog: new Float32Array(GW * GH), drips: [], n: 0, dn: 0, t: 0,
  init() {
    const R = W.R, gl = R.gl; this.T = R.target(TW, TH); this.D = R.target(TW, TH); this.F = R.target(256, 160); this.soft = R.fromPixels(dot(64), 64, 64); W.grabber = this; W.glass = this; this.g.fill(0); this.wg.fill(0); this.fog.fill(0); this.drips.length = 0; this.n = this.dn = this.fn = 0;
    P = R.prog(VS, FS, ['uQ', 'uT', 'uW']); vao = gl.createVertexArray(); gl.bindVertexArray(vao); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
  },
  get dirty() { return this.n > 0 || this.dn > 0 || this.fn > 0; },
  // 두께 q만 한 덩이 하나
  blob(x, y, q, c, a = 1, w = 1, g = this.g) { W.R.spr(this.soft, x, y, q * 2 / SD, q * 2 / SD, { c: col(c[0], c[1], c[2], a) }); this.count(x, y, q * 1.05, w, g); },
  // 화면 좌표(ux 0~화면폭, uy 0~800)에 철퍽. o: r 크기, c 색, drip 흘러내림 수, snd 소리
  splat(ux, uy, o = {}) {
    if (this.much() > .30) return false; const R = W.R, r = Math.min(66, (o.r || rnd(70, 120)) * .62), c = o.c || [.45, .29, .18], n = 7 + Math.random() * 4 | 0, ph = rnd(6.28), B = (x, y, q, a = .92) => this.blob(ux + x, uy + y, q, c, a); R.into(this.T, W.vw, 800);
    // 울퉁불퉁한 가운데 덩어리에서 갈래가 가늘어지며 뻗고, 끝에 방울이 맺히고, 작은 방울이 멀리 튀어요
    B(0, 0, r * .60); for (let i = 0; i < 4; i++) B(rnd(-.32, .32) * r, rnd(-.32, .32) * r, r * rnd(.26, .42), .6);
    for (let i = 0; i < n; i++) { const an = ph + i / n * 6.283 + rnd(-.24, .24), l = r * rnd(.72, 1.22) * (Math.sin(an) > .3 ? 1.12 : 1), w = rnd(.14, .23), X = Math.cos(an), Y = Math.sin(an) * .95; for (let k = 0; k < 6; k++) { const t = k / 5, d = r * .42 + (l - r * .42) * t; B(X * d, Y * d, r * w * (1.15 - .72 * t)); } if (chance(.75)) B(X * l * 1.04, Y * l * 1.04, r * w * rnd(.7, 1)); }
    for (let i = 0; i < 7; i++) { const an = rnd(6.28), d = r * rnd(1.25, 1.95); B(Math.cos(an) * d, Math.sin(an) * d, r * rnd(.04, .10)); } R.out();
    for (let i = 0; i < (o.drip === undefined ? 3 : o.drip); i++) this.drips.push({ x: ux + rnd(-r * .55, r * .55), y: uy + rnd(0, r * .5), r: rnd(9, 16) * clamp(r / 90, .6, 1.3), l: rnd(60, 240), v: rnd(24, 60), c }); this.n = 1; this.t = 25; S.play(o.snd || 'splat', { v: .7, p: rnd(.9, 1.1) }); return true;
  },
  // 물방울 여러 개
  drops(n = 12, c = [.8, .93, 1]) { const R = W.R; R.into(this.D, W.vw, 800); for (let i = 0; i < n; i++) { const x = rnd(W.vw), y = rnd(700), r = rnd(8, 21); this.blob(x, y, r, c, .95, .5, this.wg); if (chance(.5)) this.blob(x + rnd(-r, r) * .5, y + r * .5, r * .8, c, .7, .3, this.wg); if (chance(.4)) this.drips.push({ x, y, r: r * .5, l: rnd(40, 200), v: rnd(60, 160), c, w: 1 }); } R.out(); this.dn = 1; this.dt = 9; },
  // 김: a만큼 뿌옇게
  steam(a = .1, x, y) { if (this.fogMuch() > .75) return; const R = W.R; R.into(this.F, W.vw, 800); for (let i = 0; i < 5; i++) { const X = x === undefined ? rnd(W.vw) : x + rnd(-160, 160), Y = y === undefined ? rnd(800) : y + rnd(-120, 120), r = rnd(120, 220); FX.icon(K.puff, X, Y, r * 2, [.95, .98, 1], a, rnd(6)); this.count(X, Y, r * .8, a * .8, this.fog); } R.out(); this.fn = 1; this.ft = 14; },
  count(x, y, r, a, g) { const cw = W.vw / GW, ch = 800 / GH; let d = 0; for (let j = Math.max(0, (y - r) / ch | 0); j < GH && j * ch < y + r; j++) for (let i = Math.max(0, (x - r) / cw | 0); i < GW && i * cw < x + r; i++) { const q = Math.hypot((i + .5) * cw - x, (j + .5) * ch - y) / r; if (q > 1.15) continue; const k = j * GW + i, o = g[k]; g[k] = a > 0 ? Math.min(1, o + a * (1 - q * .5)) : o * (1 + a * (1 - q * .6)); if (g[k] < .03) g[k] = 0; d += Math.abs(g[k] - o); } if (a > 0 && x >= 0 && y >= 0 && x < W.vw && y < 800) { const k = (y / ch | 0) * GW + (x / cw | 0); if (g[k] < .05) g[k] = .05; } return d; },   // 칸보다 작은 방울도 제 칸에는 적어 둬요(안 적힌 칸은 안 그려져서 잘려 보여요)
  at(ux, uy, g = this.g) { return g[clamp(uy / 800 * GH | 0, 0, GH - 1) * GW + clamp(ux / W.vw * GW | 0, 0, GW - 1)]; },
  much() { let s = 0; for (const v of this.g) s += v; return s / this.g.length; }, fogMuch() { let s = 0; for (const v of this.fog) s += v; return s / this.fog.length; },
  // ---- 손가락 ---- 얼룩 위에서 시작한 손가락은 닦기. 비쳐 보이는 물방울뿐이면 물방울만 닦이고, 손가락은 그 뒤의 친구에게 그대로 가요
  down(p) { if (!this.dirty || W.focus) return false; const m = this.at(p.ux, p.uy) > .30, fog = this.at(p.ux, p.uy, this.fog) > .42; if (!m && !fog && this.dn && this.at(p.ux, p.uy, this.wg) > .04) { this.wipe(p.ux, p.uy, 0); return false; } if (m || fog) { p.gx = p.ux; p.gy = p.uy; this.wipe(p.ux, p.uy, 0); return true; } return false; },
  move(p) { const l = Math.hypot(p.ux - p.gx, p.uy - p.gy), n = Math.ceil(l / 14); for (let i = 1; i <= n; i++) this.wipe(lerp(p.gx, p.ux, i / n), lerp(p.gy, p.uy, i / n), l / n); p.gx = p.ux; p.gy = p.uy; W.rubbed(); },
  up(p) { if (!p.moved && Math.hypot(p.ux - p.ux0, p.uy - p.uy0) < 12) S.keep('glw', 'wipe', .4, 1.1); },
  wipe(x, y, l) {
    const R = W.R, gl = R.gl, r = 62; for (const T of [this.n && this.T, this.dn && this.D, this.fn && this.F]) { if (!T) continue; R.into(T, W.vw, 800); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); R.spr(this.soft, x, y, r * 2.5, r * 2.5, { c: col(1, 1, 1, .85) }); R.out(); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); } const d = this.count(x, y, r, -.8, this.g) + this.count(x, y, r, -.8, this.wg) + this.count(x, y, r, -.8, this.fog); for (const q of this.drips) if (Math.hypot(q.x - x, q.y - y) < r) q.l = q.cut = 0;
    if (l > 1) S.keep('glw', d > .02 ? 'wipe' : 'squeakL', clamp(l / 16, .2, .8), clamp(.85 + l / 50, .85, 1.3)); if (d > .02) { this.got = (this.got || 0) + d; if (this.got > 3) { this.got = 0; if (this.much() < .004 && this.fogMuch() < .06) { FX.sparkle(W.cam.x + x, y, 8, 90, { z: 2 }); S.play('sparkle', { v: .6 }); this.clear(); W.emit('glassclean'); } } }
  },
  clear() { const R = W.R; for (const T of [this.T, this.D, this.F]) { R.into(T, 1, 1, [0, 0, 0, 0]); R.out(); } this.g.fill(0); this.wg.fill(0); this.fog.fill(0); this.drips.length = 0; this.n = this.dn = this.fn = 0; },
  // 지금부터 저절로 옅어지게(해가 질 때)
  dry() { this.t = Math.min(this.t, 0); this.dt = Math.min(this.dt || 0, 0); this.ft = Math.min(this.ft || 0, 0); },
  // 얼룩: 얇아지면서 스르르 줄어들어요. 김: 고르게 옅어져요
  thin(T) { const R = W.R, gl = R.gl; R.into(T, 1, 1); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); R.rect(0, 0, 1, 1, col(0, 0, 0, .035)); R.out(); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); },
  fade(T, g, q) { const R = W.R, gl = R.gl, c = q / 255 + 1e-4; R.into(T, 1, 1); gl.blendEquation(gl.FUNC_REVERSE_SUBTRACT); gl.blendFunc(gl.ONE, gl.ONE); R.rect(0, 0, 1, 1, col(c, c, c, 1) & 0xffffff | (Math.max(1, Math.round(c * 255)) << 24) >>> 0); R.out(); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); let s = 0; for (let i = 0; i < g.length; i++) { g[i] = Math.max(0, g[i] - c); s += g[i]; } return s; },
  update(dt) {
    if (!this.dirty) return; for (const w of [0, 1]) { if (!this.drips.some(d => !!d.w === !!w)) continue; W.R.into(w ? this.D : this.T, W.vw, 800); for (let i = this.drips.length - 1; i >= 0; i--) { const d = this.drips[i]; if (!!d.w !== !!w) continue; const m = Math.min(d.l, d.v * dt * (.5 + .5 * Math.sin(W.t * 3 + d.x))); if (m > 0) { d.y += m; d.l -= m; this.blob(d.x + Math.sin(d.y * .05) * 2, d.y, d.r, d.c, .8, w ? .1 : .25, w ? this.wg : this.g); } if (d.l <= 1 || d.y > 790) { if (d.cut === undefined) this.blob(d.x + Math.sin(d.y * .05) * 2, d.y + d.r * .3, d.r * 1.35, d.c, .9, .2, w ? this.wg : this.g); this.drips.splice(i, 1); } } W.R.out(); }
    this.q = (this.q || 0) + dt; const tick = this.q > .05; if (this.n) { this.t -= dt; if (this.t < 0 && tick) { this.thin(this.T); for (let i = 0; i < this.g.length; i++) this.g[i] = this.g[i] < .04 ? 0 : this.g[i] * .965; if (this.t < -2.2) { this.n = 0; this.g.fill(0); this.drips = this.drips.filter(d => d.w); W.R.into(this.T, 1, 1, [0, 0, 0, 0]); W.R.out(); } } }
    if (this.dn) { this.dt -= dt; if (this.dt < 0 && tick) { this.thin(this.D); if (this.dt < -2.2) { this.dn = 0; this.wg.fill(0); this.drips = this.drips.filter(d => !d.w); W.R.into(this.D, 1, 1, [0, 0, 0, 0]); W.R.out(); } } }
    if (this.fn) { this.ft -= dt; if (this.ft < 0 && tick) { if (this.fade(this.F, this.fog, 2) <= 0 && this.ft < -9) this.fn = 0; } } if (tick) this.q = 0;
  },
  draw(R) {
    if (this.fn) R.spr(this.F, W.vw / 2, 400, W.vw, 800, { c: col(1, 1, 1, .92) }); if (!this.n && !this.dn) return; R.flush(); const gl = R.gl; gl.useProgram(P.p); gl.bindVertexArray(vao); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(P.u.uT, 0);
    // 묻은 칸이 있는 네모만 그려요
    let a = GW, b = GH, c = -1, d = -1; const g = this.g, g2 = this.wg; for (let k = 0; k < g.length; k++) if (g[k] > 0 || g2[k] > 0) { const i = k % GW, j = k / GW | 0; if (i < a) a = i; if (i > c) c = i; if (j < b) b = j; if (j > d) d = j; } if (c >= 0) { gl.uniform4f(P.u.uQ, Math.max(0, (a - 1.5) / GW), Math.max(0, (b - 1.5) / GH), Math.min(1, (c + 2.5) / GW), Math.min(1, (d + 2.5) / GH)); for (const [on, T, w] of [[this.dn, this.D, 1], [this.n, this.T, 0]]) if (on) { gl.bindTexture(gl.TEXTURE_2D, T.id); gl.uniform1f(P.u.uW, w); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } } gl.bindVertexArray(null); R.cur = null;
  },
};

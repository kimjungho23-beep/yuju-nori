// 그리기 엔진 (WebGL2)
// 좌표: 세상 높이는 언제나 800, 아래로 갈수록 y가 커져요. 가로는 화면 비율만큼 보여요.
// 색은 모두 '알파를 미리 곱한' 색으로 섞고, 알파를 0으로 주면 빛처럼 더해져요(add).

export const H = 800;

const VS = `#version 300 es
layout(location=0) in vec2 aP; layout(location=1) in vec2 aT; layout(location=2) in vec4 aC;
uniform vec4 uV; out vec2 vT; out vec4 vC;
void main(){ vT=aT; vC=aC; gl_Position=vec4((aP-uV.xy)*uV.zw,0.,1.); }`;
const FS = `#version 300 es
precision highp float; in highp vec2 vT; in vec4 vC; uniform sampler2D uT; out vec4 o;
void main(){ o=texture(uT,vT)*vC; }`;

const MAXV = 12000, MAXI = 24000;

export class GLR {
  constructor(canvas) {
    this.cv = canvas;
    const gl = this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no-webgl2');
    this.lost = false;
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; this.onlost && this.onlost(); });
    this.texs = new Map(); this.calls = 0; this.pending = 0;
    this.basic = this.prog(VS, FS, ['uV', 'uT']);
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    this.vb = gl.createBuffer(); this.ib = gl.createBuffer();
    this.vd = new ArrayBuffer(MAXV * 20); this.f32 = new Float32Array(this.vd); this.u32 = new Uint32Array(this.vd);
    this.idx = new Uint16Array(MAXI); this.nv = 0; this.ni = 0;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferData(gl.ARRAY_BUFFER, this.vd.byteLength, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.idx.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 8);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 20, 16);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    this.white = this.fromPixels(new Uint8Array([255, 255, 255, 255]), 1, 1);
    this.cur = null; this.view = new Float32Array(4); this.dpr = 1;
    this.resize(1);
  }
  // 화면 크기에 맞추기. q는 화질(1 = 기기 그대로)
  resize(q = this.q || 1) {
    this.q = q; const c = this.cv, r = c.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3.4e6 / Math.max(1, (r.width || innerWidth) * (r.height || innerHeight)))) * q;
    const w = Math.max(2, Math.round((r.width || innerWidth) * d)), h = Math.max(2, Math.round((r.height || innerHeight) * d));
    // 그림판(캔버스) 크기는 begin에서: 바꾸는 순간 화면이 비어서, 그리기 직전에 바꿔야 까맣게 깜빡이지 않아요
    this.pw = w; this.ph = h; this.vw = H * w / h; this.scale = h / H; this.dpr = d;
  }
  prog(vs, fs, us) {
    const gl = this.gl, mk = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(o) + '\n' + s.split('\n').map((l, i) => (i + 1) + ' ' + l).join('\n')); return o; };
    const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (const n of us || []) u[n] = gl.getUniformLocation(p, n);
    return { p, u };
  }
  // ---- 그림(텍스처) ----
  // 줄 서 있던 그림을 먼저 그려요(안 그러면 그것들이 흰 네모로 나와요)
  mk(w, h, o = {}) {
    if (this.ni) this.flush(); const gl = this.gl, id = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, id);
    const wr = o.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wr); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wr);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, o.near ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.mip ? gl.LINEAR_MIPMAP_LINEAR : o.near ? gl.NEAREST : gl.LINEAR);
    this.cur = null; return { id, w, h, ready: true };
  }
  fromPixels(px, w, h, o) { const t = this.mk(w, h, o), gl = this.gl; gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); if (o && o.mip) gl.generateMipmap(gl.TEXTURE_2D); return t; }
  fromSource(src, o = { mip: true }) { const t = this.mk(src.width, src.height, o), gl = this.gl; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); if (o.mip) gl.generateMipmap(gl.TEXTURE_2D); return t; }
  updateSource(t, src, mip) { if (this.ni) this.flush(); const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, t.id); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); if (mip) gl.generateMipmap(gl.TEXTURE_2D); t.w = src.width; t.h = src.height; this.cur = null; }
  // 주소로 그림 부르기. 아직 안 왔으면 ready=false라 안 그려져요.
  tex(url, o = { mip: true }) {
    let t = this.texs.get(url); if (t) return t;
    t = { id: null, w: 1, h: 1, ready: false, url }; this.texs.set(url, t); const go = () => { this.pending++;   // 못 받으면 같은 t로 다시 불러요
    t.load = loadBitmap(url).then(bm => { if (this.texs.get(url) !== t || this.gl.isContextLost()) { bm.close && bm.close(); return t; } const n = this.fromSource(bm, o); t.id = n.id; t.w = bm.width; t.h = bm.height; t.ready = true; bm.close && bm.close(); return t; })
      .catch(e => { t.err = e; if (!t.no) console.warn('그림을 못 읽음', url); t.no = (t.no || 0) + 1; if (t.no < 6) setTimeout(() => { if (this.texs.get(url) === t && !t.ready) go(); }, 3000 * t.no); return t; }).finally(() => { this.pending--; }); }; go();
    return t;
  }
  // 그림을 그려 넣을 판(FBO)
  target(w, h, o = {}) {
    const gl = this.gl, t = this.mk(w, h, o);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    t.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.id, 0);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return t;
  }
  free(t) { const gl = this.gl; if (!t) return; if (this.ni) this.flush(); if (t.fb) gl.deleteFramebuffer(t.fb); if (t.id) gl.deleteTexture(t.id); t.id = null; t.ready = false; if (t.url) this.texs.delete(t.url); this.cur = null; }
  // ---- 한 장면 ----
  // 화면 전체(카메라 왼쪽 위 = x,y)를 그리기 시작
  begin(x, y, r = 0, g = 0, b = 0) {
    const gl = this.gl, cv = this.cv; if (cv.width !== this.pw || cv.height !== this.ph) { cv.width = this.pw; cv.height = this.ph; } this.ni = this.nv = 0; this.keep = []; this.fbNow = null; this.cur = null; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.colorMask(true, true, true, true); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.viewport(0, 0, this.pw, this.ph); gl.clearColor(r, g, b, 1); gl.clear(gl.COLOR_BUFFER_BIT); this.calls = 0; this.setView(x, y, this.vw, H);
  }
  setView(x, y, w, h, flip) { this.flush(); this.view[0] = x + w / 2; this.view[1] = y + h / 2; this.view[2] = 2 / w; this.view[3] = (flip ? 2 : -2) / h; }
  // 판에 그리기: into(target, 폭, 높이) ... out()
  into(t, w = t.w, h = t.h, clear) { const gl = this.gl; this.flush(); this.keep = this.keep || []; this.keep.push([this.fbNow || null, this.view.slice(), this.vpw, this.vph]); this.fbNow = t.fb; gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, t.w, t.h); this.vpw = t.w; this.vph = t.h; if (clear) { gl.clearColor(...clear); gl.clear(gl.COLOR_BUFFER_BIT); } this.setView(0, 0, w, h, true); }
  out() { const gl = this.gl; this.flush(); const [fb, v, w, h] = this.keep.pop(); this.fbNow = fb; gl.bindFramebuffer(gl.FRAMEBUFFER, fb); this.view.set(v); this.vpw = w; this.vph = h; if (fb) gl.viewport(0, 0, w, h); else gl.viewport(0, 0, this.pw, this.ph); this.cur = null; }
  use(t) { if (this.cur !== t) { this.flush(); this.cur = t; } }
  room(v, i) { if (this.nv + v > MAXV || this.ni + i > MAXI) this.flush(); }
  flush() {
    if (!this.ni) { this.nv = 0; return; }
    const gl = this.gl, B = this.basic; gl.useProgram(B.p); gl.bindVertexArray(this.vao); gl.uniform4fv(B.u.uV, this.view); gl.uniform1i(B.u.uT, 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, (this.cur || this.white).id);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.f32, 0, this.nv * 5);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib); gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, this.idx, 0, this.ni);
    gl.drawElements(gl.TRIANGLES, this.ni, gl.UNSIGNED_SHORT, 0); this.nv = 0; this.ni = 0; this.calls++;
  }
  v(x, y, u, w, c) { const k = this.nv++ * 5, f = this.f32; f[k] = x; f[k + 1] = y; f[k + 2] = u; f[k + 3] = w; this.u32[k + 4] = c; }
  // 그림 한 장: (x,y)는 기준점 자리, ax·ay는 기준점(0~1), rot는 라디안
  spr(t, x, y, w, h, o) {
    if (!t.ready) return; this.use(t); this.room(4, 6);
    const ax = o && o.ax !== undefined ? o.ax : .5, ay = o && o.ay !== undefined ? o.ay : .5, r = o && o.rot || 0, c = o && o.c !== undefined ? o.c : 0xffffffff, uv = o && o.uv;
    const u0 = uv ? uv[0] : 0, v0 = uv ? uv[1] : 0, u1 = uv ? uv[2] : 1, v1 = uv ? uv[3] : 1, sk = o && o.skew || 0;
    const x0 = -ax * w, x1 = x0 + w, y0 = -ay * h, y1 = y0 + h, b = this.nv;
    if (r) { const cs = Math.cos(r), sn = Math.sin(r); this.v(x + (x0 + sk * y0) * cs - y0 * sn, y + (x0 + sk * y0) * sn + y0 * cs, u0, v0, c); this.v(x + (x1 + sk * y0) * cs - y0 * sn, y + (x1 + sk * y0) * sn + y0 * cs, u1, v0, c); this.v(x + (x1 + sk * y1) * cs - y1 * sn, y + (x1 + sk * y1) * sn + y1 * cs, u1, v1, c); this.v(x + (x0 + sk * y1) * cs - y1 * sn, y + (x0 + sk * y1) * sn + y1 * cs, u0, v1, c); }
    else { this.v(x + x0 + sk * y0, y + y0, u0, v0, c); this.v(x + x1 + sk * y0, y + y0, u1, v0, c); this.v(x + x1 + sk * y1, y + y1, u1, v1, c); this.v(x + x0 + sk * y1, y + y1, u0, v1, c); }
    this.quadI(b);
  }
  quadI(b) { const I = this.idx; let n = this.ni; I[n] = b; I[n + 1] = b + 1; I[n + 2] = b + 2; I[n + 3] = b; I[n + 4] = b + 2; I[n + 5] = b + 3; this.ni = n + 6; }
  rect(x, y, w, h, c) { this.use(this.white); this.room(4, 6); const b = this.nv; this.v(x, y, 0, 0, c); this.v(x + w, y, 0, 0, c); this.v(x + w, y + h, 0, 0, c); this.v(x, y + h, 0, 0, c); this.quadI(b); }
  // 위아래 색이 다른 네모
  grad(x, y, w, h, c0, c1) { this.use(this.white); this.room(4, 6); const b = this.nv; this.v(x, y, 0, 0, c0); this.v(x + w, y, 0, 0, c0); this.v(x + w, y + h, 0, 0, c1); this.v(x, y + h, 0, 0, c1); this.quadI(b); }
  // 좌우 색이 다른 네모
  gradX(x, y, w, h, c0, c1) { this.use(this.white); this.room(4, 6); const b = this.nv; this.v(x, y, 0, 0, c0); this.v(x + w, y, 0, 0, c1); this.v(x + w, y + h, 0, 0, c1); this.v(x, y + h, 0, 0, c0); this.quadI(b); }
  // 두 줄(위 점들·아래 점들) 사이를 띠로 채우기: 물, 언덕, 천
  strip(t, top, bot, n, c0, c1, u0 = 0, u1 = 1, v0 = 0, v1 = 1) {
    if (t && !t.ready) return; this.use(t || this.white); this.room(n * 2, (n - 1) * 6); const b = this.nv;
    for (let i = 0; i < n; i++) { const u = u0 + (u1 - u0) * i / (n - 1); this.v(top[i * 2], top[i * 2 + 1], u, v0, c0); this.v(bot[i * 2], bot[i * 2 + 1], u, v1, c1); }
    const I = this.idx; for (let i = 0; i < n - 1; i++) { let k = this.ni; const a = b + i * 2; I[k] = a; I[k + 1] = a + 2; I[k + 2] = a + 1; I[k + 3] = a + 2; I[k + 4] = a + 3; I[k + 5] = a + 1; this.ni = k + 6; }
  }
  // 볼록한 모양(점 n개)을 그림으로 채우기. (bx,by,bw,bh)는 그림이 놓이는 네모
  fan(t, pts, n, bx, by, bw, bh, c = 0xffffffff) { if (t && !t.ready) return; this.use(t); this.room(n, (n - 2) * 3); const b = this.nv; for (let i = 0; i < n; i++) this.v(pts[i * 2], pts[i * 2 + 1], (pts[i * 2] - bx) / bw, (pts[i * 2 + 1] - by) / bh, c); for (let i = 1; i < n - 1; i++) { const k = this.ni; this.idx[k] = b; this.idx[k + 1] = b + i; this.idx[k + 2] = b + i + 1; this.ni = k + 3; } }
  // 굵은 선(끝이 둥근 곡선): pts = [x,y,x,y...]
  line(pts, n, w, c, w1 = w) {
    this.use(this.white); this.room(n * 2, (n - 1) * 6); const b = this.nv;
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), d = Math.min(n - 1, i + 1); let dx = pts[d * 2] - pts[a * 2], dy = pts[d * 2 + 1] - pts[a * 2 + 1]; const l = Math.hypot(dx, dy) || 1, ww = (w + (w1 - w) * i / (n - 1)) / 2; dx = -dy / l * ww; dy = (pts[d * 2] - pts[a * 2]) / l * ww; this.v(pts[i * 2] + dx, pts[i * 2 + 1] + dy, 0, 0, c); this.v(pts[i * 2] - dx, pts[i * 2 + 1] - dy, 0, 0, c); }
    const I = this.idx; for (let i = 0; i < n - 1; i++) { let k = this.ni; const a = b + i * 2; I[k] = a; I[k + 1] = a + 2; I[k + 2] = a + 1; I[k + 3] = a + 2; I[k + 4] = a + 3; I[k + 5] = a + 1; this.ni = k + 6; }
  }
}

export function loadBitmap(url) {
  return fetch(url).then(r => { if (!r.ok) throw new Error(r.status + ' ' + url); return r.blob(); }).then(b => createImageBitmap(b, { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' }));
}

// 색 만들기: rgba(0~1). 알파는 미리 곱해요. add=true면 빛처럼 더하기
export function col(r, g, b, a = 1, add = false) { a = a > 1 ? 1 : a < 0 ? 0 : a; if (r > 1) r = 1; if (g > 1) g = 1; if (b > 1) b = 1; const k = a * 255; return (((add ? 0 : a * 255 | 0) << 24) | ((b * k | 0) << 16) | ((g * k | 0) << 8) | (r * k | 0)) >>> 0; }
export function hex(h, a = 1, add) { const n = parseInt(h[0] === '#' ? h.slice(1) : h, 16); return col((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255, a, add); }
export const alpha = a => col(1, 1, 1, a);

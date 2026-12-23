// 덮개: 눈밭·모래·밀가루처럼 두께가 있는 것. 손으로 밀면 걷히고, 밀린 만큼 옆에 도톰하게 쌓여요.
//  - 높이(0~1)는 칸마다 숫자로 세고(g), 그릴 때는 셰이더가 앞에서 뒤로 훑어 두께·단면·그늘을 보여 줘요.
//  - base 고르게 덮인 높이, cut 이보다 낮으면 바닥이 보임. (높이-cut)/(base-cut)가 1이면 두께 thick(px)
//  - front(): 물건을 그린 다음 부르면 그 발치 앞쪽 눈만 다시 그려서, 발이 눈에 폭 파묻혀 보여요.
import { W, clamp, lerp } from './world.js';
import { H } from './gl.js';
//  - 훑는 셈은 무거워서 장면마다 하지 않아요. 덮개마다 다 그린 모습을 판(k) 두 장에 구워 두고(색, 높이·덮인 정도·그늘), 바뀐 자리만 다시 구워요.
//    draw()와 front()는 구운 것을 베끼기만 해요. 화면을 당겨 볼 때(zoom)만 예전처럼 바로 그려요

const VS = `#version 300 es
layout(location=0) in vec2 aP; uniform vec4 uV,uQ; out highp vec2 vW;
void main(){ vW=mix(uQ.xy,uQ.zw,aP); gl_Position=vec4((vW-uV.xy)*uV.zw,0.,1.); }`;
const FS = bake => `#version 300 es
${bake ? '#define BAKE' : ''}
precision highp float; in highp vec2 vW; layout(location=0) out vec4 o;
#ifdef BAKE
layout(location=1) out vec4 o1;
#endif
uniform sampler2D uT,uN,uA; uniform vec4 uQ,uB,uC,uS,uG,uP,uM,uK,uF,uD,uHA,uH[4];
// uB 자리와 크기 · uC 밝은 색(a 투명도) · uS 그늘 색(a 볼록함) · uG 무늬 크기, 거칠기, cut, 1/(base-cut) · uP 칸 크기 x,y, 두께, 가장 높은 비율
// uM 겉그림 자리(왼쪽, 위, 1/폭, 1/높이) · uK 반짝임, 광택, 단면 밝기, 바닥 그늘 · uF 이 줄보다 앞만(y, 켜짐 1·웅덩이처럼 가운데가 처진 줄 2, 그림자 수, 들쭉날쭉 또는 처진 깊이) · uD 얼룩 색 · uH·uHA 물건 그림자들
float V(vec2 w){ vec2 q=texture(uT,(w-uB.xy)/uB.zw).rg; return (q.r+q.g*.00392157-uG.z)*uG.w; }
float r0; float E(float v){ return v+r0*smoothstep(.03,.4,abs(v-1.))*smoothstep(0.,.5,v); }   // 얇은 가장자리는 매끈하게
float P(vec2 w){ return max(0.,V(w)); }
void main(){
#ifdef BAKE
  o1=vec4(0.);
#endif
  float n=texture(uN,vW*uG.x).r-.5, n2=texture(uN,vW*uG.x*2.9+.37).r-.5; r0=(n*.8+n2*.2)*uG.y*.4;
  // 눈에 가까운 쪽(앞)부터 뒤로 훑어 처음 만나는 눈. m은 가장 아깝게 스친 높이(가장자리를 매끈하게)
  float T=uP.z, D=T*uP.w, hit=-1., pd=D, m=-99., dm=0., al=1.;
  float v1=-99., v2=-99.; for(int i=0;i<18;i++){ float d=D*(1.-(float(i)+.5)/18.), v=E(V(vW+vec2(0.,d)))*T-d; if(v>=0.){ hit=d; break; }
    if(v1>v2&&v1>v&&v1>-2.){ float k=v2-2.*v1+v; if(v1-(v2-v)*(v2-v)/(8.*k)>=0.){ hit=pd=pd-(v2-v)/(2.*k)*D/18.; break; } } if(v>m){ m=v; dm=d; } pd=d; v2=v1; v1=v; }   // 걸음 사이로 빠져나갈 뻔한 얇은 등성이도 잡기
  // w: 한 점 옮길 때 높이가 얼마나 바뀌는지. 가파른 앞면도 똑같이 한 점 남짓한 폭으로 흐려져서 계단이 안 보여요
  if(hit<0.&&m>-9.){ float h=D/18.; for(int i=0;i<5;i++){ h*=.55; for(int k=-1;k<2;k+=2){ float d=max(0.,dm+h*float(k)), v=E(V(vW+vec2(0.,d)))*T-d; if(v>m){ m=v; dm=d; } } } vec2 e=uP.xy, q=vW+vec2(0.,dm); float w=1.3*max(1.,T*length(vec2(V(q+vec2(e.x,0.))-V(q-vec2(e.x,0.)),V(q+vec2(0.,e.y))-V(q-vec2(0.,e.y)))/(2.*e))); if(m>-w){ hit=pd=dm; al=min(1.,1.+m/w); } }
  // 드러난 바닥에는 눈 둔덕의 그늘만
  vec4 b=vec4(0.); if(al<1.||hit<0.){ if(uF.y<.5){ float a=min(1.2,P(vW+vec2(-4.,-6.)))*.46+min(1.2,P(vW+vec2(-11.,-9.)))*.30+min(1.2,P(vW+vec2(4.,-15.)))*.16+min(1.2,P(vW+vec2(5.,2.)))*.12; a=min(1.,a*uK.w)*uC.a; b=vec4(uS.rgb*vec3(.20,.24,.34)*a,a); } if(hit<0.){ o=b; return; } }
  if(hit<pd) for(int i=0;i<4;i++){ float h=(hit+pd)*.5; if(E(V(vW+vec2(0.,h)))*T>=h) hit=h; else pd=h; }
  vec2 q=vW+vec2(0.,hit); if(q.y<uB.y){ o=b; return; } if(uF.y>.5){ float u=abs(vW.x*2.-uQ.x-uQ.z)/(uQ.z-uQ.x); u*=u; float sf=uF.y>1.5?2.4:mix(2.4,30.,smoothstep(.5,1.,u)), nl=texture(uN,vec2(vW.x*uG.x*.55,uF.x*.0137)).r-.5; al*=smoothstep(-sf,sf,q.y-uF.x-(uF.y>1.5?uF.w*sqrt(max(0.,1.-u)):(nl*1.5+n*.2)*uF.w+D*1.25*u*u))*smoothstep(0.,uF.y>1.5?18.:36.,min(vW.x-uQ.x,uQ.z-vW.x))*smoothstep(0.,26.,uQ.w-vW.y); if(al<.01){ o=vec4(0.); return; } }
  float vq=V(q); vec2 e=uP.xy*1.3; vec2 g=vec2(V(q+vec2(e.x,0.))-V(q-vec2(e.x,0.)),V(q+vec2(0.,e.y))-V(q-vec2(0.,e.y)))/(2.*e)*T; float ru=smoothstep(.03,.4,abs(vq-1.));
  vec3 N=normalize(vec3(-g*uS.a-vec2(n2,n)*uG.y*.9*ru,1.)); const vec3 L=vec3(-.4207,-.6210,.6611); float l=dot(N,L)/L.z, s=E(vq)*T-hit, wall=max(smoothstep(.8,5.5,s),smoothstep(.40,1.15,length(g))), k=smoothstep(-.25,1.,l);
  vec3 ab=uC.rgb; if(uM.z>0.) ab*=texture(uA,(vW-uM.xy)*uM.zw).rgb;
  vec3 c=ab*mix(uS.rgb,vec3(1.),k); c+=max(0.,l-1.)*uK.x; float t=clamp(hit/T,0.,1.); c=mix(c,ab*mix(uS.rgb*uK.z,mix(uS.rgb,vec3(1.),.80),smoothstep(0.,1.,t+n*.35))*mix(.95,1.03,smoothstep(-.6,.8,-N.x)),wall);
  // 묻은 진흙: 젖어서 도톰하고 반질반질
  vec2 su=(q-uB.xy)/uB.zw; float st=texture(uT,su).b; if(st>.02){ vec2 h=uP.xy*1.3/uB.zw; float sv=st+n2*.22, d=smoothstep(.20,.36,sv)*(1.-smoothstep(.0,.55,wall));
    vec2 sg=vec2(texture(uT,su+vec2(h.x,0.)).b-texture(uT,su-vec2(h.x,0.)).b,texture(uT,su+vec2(0.,h.y)).b-texture(uT,su-vec2(0.,h.y)).b); vec3 M=normalize(vec3(-sg*.75-vec2(n,n2)*.5,1.));
    vec3 mc=uD.rgb*mix(.50,1.10,clamp(dot(M,L)/L.z*(.55+.45*k),0.,1.25))*mix(.80,1.,smoothstep(.28,.55,sv)); mc+=pow(max(0.,dot(M,vec3(-.2309,-.3408,.9113))),34.)*.30*smoothstep(.32,.55,sv); c=mix(c,mc,d*.97); }
  if(uK.y>0.) c+=pow(max(0.,dot(N,vec3(-.2309,-.3408,.9113))),46.)*uK.y*(1.-wall)*ru;
  for(int i=0;i<4;i++){ if(float(i)>=uF.z) break; float z=min(1.,length((q-uH[i].xy)/uH[i].zw)); z=pow(max(0.,.5+.5*cos(3.14159*z)),1.5)*uHA[i]; c=mix(c,vec3(.02,.05,.12),z); }
  o=mix(b,vec4(c*uC.a,uC.a),al);
#ifdef BAKE
  o1=vec4(hit/D,al,b.a,1.);
#endif
}`;
// 구운 것으로 발치 앞쪽만 다시 그리기: 앞줄 자르기와 물건 그림자는 위의 셰이더와 똑같은 셈
const FF = `#version 300 es
precision highp float; in highp vec2 vW; out vec4 o;
uniform sampler2D uT,uN,uA; uniform vec4 uQ,uB,uS,uG,uP,uF,uHA,uH[4];
// uB 구운 판의 자리(왼쪽, 위, 1/폭, 1/높이) · uP 가장 두꺼운 높이, 투명도, 판을 화면 점에 맞추는 가로 어긋남
void main(){
  vec2 t=(vW-uB.xy)*uB.zw+vec2(uP.z,0.); vec4 x=texture(uA,t); float al=x.g; if(al<.004){ o=vec4(0.); return; }
  float D=uP.x, hit=x.r*D, n=texture(uN,vW*uG.x).r-.5; vec2 q=vW+vec2(0.,hit); float u=abs(vW.x*2.-uQ.x-uQ.z)/(uQ.z-uQ.x); u*=u; float sf=uF.y>1.5?2.4:mix(2.4,30.,smoothstep(.5,1.,u)), nl=texture(uN,vec2(vW.x*uG.x*.55,uF.x*.0137)).r-.5;
  float m=smoothstep(-sf,sf,q.y-uF.x-(uF.y>1.5?uF.w*sqrt(max(0.,1.-u)):(nl*1.5+n*.2)*uF.w+D*1.25*u*u))*smoothstep(0.,uF.y>1.5?18.:36.,min(vW.x-uQ.x,uQ.z-vW.x))*smoothstep(0.,26.,uQ.w-vW.y); if(al*m<.01){ o=vec4(0.); return; }
  vec3 c=max(vec3(0.),texture(uT,t).rgb-uS.rgb*vec3(.20,.24,.34)*x.b*(1.-al)); float k=1.; for(int i=0;i<4;i++){ if(float(i)>=uF.z) break; float z=min(1.,length((q-uH[i].xy)/uH[i].zw)); k*=1.-pow(max(0.,.5+.5*cos(3.14159*z)),1.5)*uHA[i]; }
  o=vec4(c*k+vec3(.02,.05,.12)*al*uP.y*(1.-k),al*uP.y)*m;
}`;
let P = null, PB, PF, vao, noise; const TW = 100, EX = new Float64Array(640);   // TW 다시 굽는 칸의 폭
const SH = new Float32Array(16), SA = new Float32Array(4), NZ = Float32Array.from({ length: 1021 }, () => .4 + 1.2 * Math.random());
function init(R) {
  const gl = R.gl, U = ['uV', 'uQ', 'uB', 'uT', 'uN', 'uA', 'uC', 'uS', 'uG', 'uP', 'uM', 'uK', 'uF', 'uD', 'uH', 'uHA']; P = R.prog(VS, FS(false), U); PB = R.prog(VS, FS(true), U); PF = R.prog(VS, FF, U); vao = gl.createVertexArray(); gl.bindVertexArray(vao); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
  // 이어 붙는 구름 무늬
  const N = 128, px = new Uint8Array(N * N * 4), f = new Float32Array(N * N); let s = 11; const r = () => (s = s * 16807 % 2147483647) / 2147483647; for (const [c, a] of [[8, .5], [16, .28], [32, .16], [64, .1]]) { const g = Array.from({ length: c * c }, r), st = N / c;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / st, v = y / st, i = u | 0, j = v | 0, p = (u - i) ** 2 * (3 - 2 * (u - i)), q = (v - j) ** 2 * (3 - 2 * (v - j)), G = (a, b) => g[(b % c) * c + a % c]; f[y * N + x] += a * lerp(lerp(G(i, j), G(i + 1, j), p), lerp(G(i, j + 1), G(i + 1, j + 1), p), q); } } for (let i = 0; i < N * N; i++) { px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = clamp((f[i] - .2) * 1.5, 0, 1) * 255; px[i * 4 + 3] = 255; } noise = R.fromPixels(px, N, N, { repeat: true, mip: true });
}
export class Cover {
  // x,y,w,h 세상 자리. c 밝은 색, s 그늘 색, thick 두께(px), grain 거칠기, relief 볼록함, pile 밀린 것이 옆에 쌓이는 비율, tx·at0 겉그림(바탕과 똑같은 색으로 덮을 때)과 그 자리 [x,y,w,h], mask(x,y) 덮일 자리(0~1), wave 완만한 굴곡
  constructor(o) {
    Object.assign(this, { w: 400, h: 120, cell: 4, c: [.98, .99, 1], s: [.70, .80, .95], a: 1, thick: 9, relief: 1, shine: .10, gloss: 0, deep: .92, shade: .46, grain: .34, cut: .36, base: .66, nz: 1 / 210, wave: 0, rag: 9, mask: null, tx: null, box: null, dirtC: [.45, .29, .18] }, o); if (!P) init(W.R);
    const gw = this.gw = clamp(Math.round(this.w / this.cell), 8, 640), gh = this.gh = clamp(Math.round(this.h / this.cell), 6, 200), n = gw * gh; this.cw = this.w / gw; this.ch = this.h / gh; this.g = new Float32Array(n); this.F = new Float32Array(n); this.px = new Uint8Array(n * 4); this.m = null; this.took = 0; this.lift = (1 - this.cut) / (this.base - this.cut); this.d0 = [0, 0, gw - 1, gh - 1]; this.s0 = [0, 0, 0, 0]; this.sn = this.st = this.calm = 0; this.k = null; this.kt = new Uint8Array(Math.ceil(this.w / TW)); this.q0 = [0, 0, 0, 0]; this.fq = false; W.covers.push(this); this.remask(); this.Ts = [0, 1, 2].map(() => W.R.fromPixels(this.px, gw, gh)); this.Td = [0, 1, 2].map(() => [0, 0, gw - 1, gh - 1, true]); this.ti = 0; this.T = this.Ts[0]; this.all();
  }
  remask() { const { gw, gh, F } = this; for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const x = this.x + (i + .5) * this.cw, y = this.y + (j + .5) * this.ch; F[j * gw + i] = this.base * (this.mask ? clamp(this.mask(x, y), 0, 1.4) : 1) * (1 + this.wave * (Math.sin(x * .021 + y * .013) * .5 + Math.sin(x * .0083 - y * .031 + 2) * .5) * clamp(j / gh * 5, 0, 1)); } }
  free() { for (const t of this.Ts) W.R.free(t); this._drop(W.R); const i = W.covers.indexOf(this); if (i >= 0) W.covers.splice(i, 1); }
  has(x, y) { return x >= this.x && x <= this.x + this.w && y >= this.y && y <= this.y + this.h; }
  all() { const d = this.d0; d[0] = d[1] = 0; d[2] = this.gw - 1; d[3] = this.gh - 1; this.dirty = true; this._old(this.x, this.x + this.w); }
  // 천천히 다시 구워도 되는 자리(눈이 조금씩 쌓일 때)
  _old(x0, x1) { const T = this.kt; for (let i = Math.max(0, Math.floor((x0 - this.x - 30) / TW)), e = Math.min(T.length - 1, Math.floor((x1 - this.x + 30) / TW)); i <= e; i++) if (!T[i]) T[i] = 1; }
  // 고르게 덮기(a 높이)
  fill(a = this.base) { const k = a / this.base, { g, F } = this; for (let i = 0; i < g.length; i++) g[i] = Math.min(1, F[i] * k); if (this.m) this.m.fill(0); this.calm = 0; this.all(); }
  // (x,y) 둘레 타원 안의 칸들(여유 k배)
  _cells(x, y, rx, ry) { const R = Cover.B || (Cover.B = [0, 0, 0, 0]); R[0] = Math.max(0, Math.floor((x - rx - this.x) / this.cw)); R[1] = Math.max(0, Math.floor((y - ry - this.y) / this.ch)); R[2] = Math.min(this.gw - 1, Math.ceil((x + rx - this.x) / this.cw)); R[3] = Math.min(this.gh - 1, Math.ceil((y + ry - this.y) / this.ch)); if (R[2] < R[0] || R[3] < R[1]) return null; this.calm = 0; this._join(this.d0, R, this.dirty); this.dirty = true; this._join(this.q0, R, this.fq); this.fq = true; return R; }
  _join(d, R, on) { if (!on) { d[0] = R[0]; d[1] = R[1]; d[2] = R[2]; d[3] = R[3]; } else { d[0] = Math.min(d[0], R[0]); d[1] = Math.min(d[1], R[1]); d[2] = Math.max(d[2], R[2]); d[3] = Math.max(d[3], R[3]); } }
  // 방금 문지르거나 누른 자리에 남은 뾰족한 모서리는 스르르 둥글게, 실금은 메워요(완만한 곳은 그대로). 매 장면 불러요
  settle(dt) {
    if (!this.sn || (this.st -= dt) > 0) return; this.st = .07; this.sn--; const { gw, gh, g, s0, cut } = this, i0 = Math.max(1, s0[0]), i1 = Math.min(gw - 2, s0[2]), j0 = Math.max(1, s0[1]), j1 = Math.min(gh - 2, s0[3]);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = j * gw + i, d = (g[q - 1] + g[q + 1] + g[q - gw] + g[q + gw]) * .25 - g[q]; if (d < -.025) g[q] += (d + .025) * .6; else if (d > .045) g[q] += (d - .045) * .4;
      if (g[q] < cut && (g[q - gw] > cut || g[q - gw * 2] > cut) && (g[q + gw] > cut || g[q + gw * 2] > cut) || g[q] < cut && g[q - 1] > cut && g[q + 1] > cut) g[q] += (cut + .03 - g[q]) * .5; } this._join(this.d0, s0, this.dirty); this.dirty = true; this._join(this.q0, s0, this.fq); this.fq = true;
  }
  // 문지르기: 걷힌 양(전체를 1로)을 돌려줘요. took에는 걷힌 눈의 넓이(px²)가 남아요. (dx,dy)로 밀면 양옆에 많이, 앞에 조금 쌓여요
  rub(x, y, r, a = .5, dx = 0, dy = 0, sq = .55) {
    const ry = r * sq, B = this._cells(x, y, r * 1.55, ry * 1.55); this.took = 0; if (!B) return 0; this._join(this.s0, B, this.sn); this.sn = 8; const { gw, g, m, cw, ch } = this, l = Math.hypot(dx, dy / sq), ux = l > .5 ? dx / l : 0, uy = l > .5 ? dy / sq / l : 0, [i0, j0, i1, j1] = B; let V = 0, S = 0;
    for (let j = j0; j <= j1; j++) { const ey = (this.y + (j + .5) * ch - y) / ry; for (let i = i0; i <= i1; i++) { const ex = (this.x + (i + .5) * cw - x) / r, q = ex * ex + ey * ey, k = j * gw + i; if (q < 1) { const f = Math.min(1, (1 - q) * 2.1) * a, o = g[k]; g[k] = Math.max(0, o - f * (o + .03)); V += o - g[k]; if (m) m[k] *= 1 - f; } else if (q < 2.4) S += this._ring(q, ex, ey, ux, uy); } }
    const D = V * (this.pile === undefined ? .5 : this.pile) / Math.max(1e-6, S); if (V > .004 && S > 0) for (let j = j0; j <= j1; j++) { const ey = (this.y + (j + .5) * ch - y) / ry; for (let i = i0; i <= i1; i++) { const ex = (this.x + (i + .5) * cw - x) / r, q = ex * ex + ey * ey; if (q < 1 || q >= 2.4) continue; const k = j * gw + i, w = this._ring(q, ex, ey, ux, uy); if (w > 0) g[k] = Math.min(1, g[k] + Math.min(.16, D * w) * (1 - g[k] * .8)); } }
    this.took = V * cw * ch / this.base; return V / g.length;
  }
  _ring(q, ex, ey, ux, uy) { const s = Math.sqrt(q), b = Math.sin((s - 1) / .55 * Math.PI); if (b <= 0) return 0; if (!ux && !uy) return b; const c = (ex * ux + ey * uy) / s; return b * (c < -.2 ? .04 : c > 0 ? (1 - c * c) + c * .35 : 1 - c * c); }
  // 볼록하게 쌓기 / 발자국처럼 꾹 누르기(둘레가 살짝 솟음)
  put(x, y, r, a = .3, sq = .55) { const B = this._cells(x, y, r, r * sq); if (!B) return 0; const { gw, g, cw, ch } = this; let V = 0; for (let j = B[1]; j <= B[3]; j++) for (let i = B[0]; i <= B[2]; i++) { const ex = (this.x + (i + .5) * cw - x) / r, ey = (this.y + (j + .5) * ch - y) / (r * sq), q = ex * ex + ey * ey; if (q >= 1) continue; const k = j * gw + i, o = g[k]; g[k] = Math.min(1, o + a * (1 - q) * (1 - q)); V += g[k] - o; } return V / g.length; }
  press(x, y, rx, ry, a = .6) { const B = this._cells(x, y, rx * 1.6, ry * 1.6); if (!B) return 0; this._join(this.s0, B, this.sn); this.sn = 8; const { gw, g, cw, ch } = this; let V = 0; for (let j = B[1]; j <= B[3]; j++) for (let i = B[0]; i <= B[2]; i++) { const ex = (this.x + (i + .5) * cw - x) / rx, ey = (this.y + (j + .5) * ch - y) / ry, q = ex * ex + ey * ey; if (q >= 2.5) continue; const k = j * gw + i, o = g[k]; if (o < .02) continue; g[k] = q < 1 ? o * (1 - a * Math.min(1, (1 - q) * 2.4)) : Math.min(1, o + a * .16 * Math.sin((Math.sqrt(q) - 1) / .58 * Math.PI) * o / this.base); V += Math.max(0, o - g[k]); } return V / g.length; }
  // 얼룩(진흙 발자국). 눈이 새로 덮이면 사라져요
  stain(x, y, rx, ry, a = .6) { const B = this._cells(x, y, rx, ry); if (!B) return; const m = this.m || (this.m = new Float32Array(this.g.length)), { gw, cw, ch } = this; for (let j = B[1]; j <= B[3]; j++) for (let i = B[0]; i <= B[2]; i++) { const ex = (this.x + (i + .5) * cw - x) / rx, ey = (this.y + (j + .5) * ch - y) / ry, q = ex * ex + ey * ey; if (q < 1) { const k = j * gw + i; m[k] = Math.min(1, m[k] + a * Math.min(1, (1 - q) * 2)); } } }
  // 내려 쌓이기: x0~x1 사이를 고른 높이(over배)까지 a만큼. 파인 곳부터 메워지고 솟은 곳은 조금씩 가라앉아요
  //  u0~u1: 그 가운데 이만큼만(0~1). 넓은 눈밭은 여러 장면에 나눠 셈해요. 벌써 고른 칸은 건너뛰고, 바뀐 칸이 있을 때만 다시 구워요
  fall(a, x0 = this.x, x1 = this.x + this.w, over = 1, u0 = 0, u1 = 1) {
    if (this.calm > 90) return; const { gw, gh, g, F, m, cut, cw } = this, md = (x0 + x1) / 2, hw = Math.max(1, (x1 - x0) / 2), o = Math.random() * 1021 | 0, at = u => (lerp(x0, x1, u) - this.x) / cw + 1e-6, i0 = Math.max(0, Math.floor(at(u0))), i1 = Math.min(gw - 1, u1 < 1 ? Math.floor(at(u1)) - 1 : Math.ceil(at(1))); if (i1 < i0) return; let c0 = gw, c1 = -1, r0 = gh, r1 = -1;
    for (let i = i0; i <= i1; i++) EX[i] = a * Math.min(1, (1 - Math.abs(this.x + (i + .5) * cw - md) / hw) * 2.4);
    for (let j = 0; j < gh; j++) for (let i = i0, k = j * gw + i0; i <= i1; i++, k++) {
      const t = Math.min(1, F[k] * over), v0 = EX[i], h = g[k], st = m !== null && m[k] > 0; if (v0 <= 0 || !st && h - t < 2e-4 && t - h < 2e-4) continue; let v = v0 * NZ[(k + o) % 1021]; if (h < cut && g[k - gw * 2] > cut && g[k + gw * 2] > cut) v *= 5;   // 실금은 얼른 메워요
      if (h < t) g[k] = Math.min(t, h + v); else g[k] += (t - h) * Math.min(1, v * 1.5); if (st) m[k] = Math.max(0, m[k] - v * 2.4); if (i < c0) c0 = i; if (i > c1) c1 = i; if (j < r0) r0 = j; if (j > r1) r1 = j;
    }
    if (c1 < 0) return; const R = Cover.B || (Cover.B = [0, 0, 0, 0]); R[0] = c0; R[1] = r0; R[2] = c1; R[3] = r1; this._join(this.d0, R, this.dirty); this.dirty = true; this._old(this.x + c0 * cw, this.x + (c1 + 1) * cw);
  }
  // 울퉁불퉁한 것을 조금 고르기(k 0~1)
  //  한참(아흔 번) 아무도 안 건드린 진흙은 벌써 고르니까 쉬어요
  relax(k = .2) { if (++this.calm > 90) return; const { gw, gh, g } = this; for (let j = 1; j < gh - 1; j++) for (let i = 1; i < gw - 1; i++) { const q = j * gw + i; g[q] += ((g[q - 1] + g[q + 1] + g[q - gw] + g[q + gw]) * .25 - g[q]) * k; } this.all(); }
  // 그 자리의 높이(0~1), 덮였는지, 두께(px), 둘레 평균(1이면 고르게 덮임)
  at(x, y) { if (!this.has(x, y)) return 0; return this.g[Math.min(this.gh - 1, (y - this.y) / this.ch | 0) * this.gw + Math.min(this.gw - 1, (x - this.x) / this.cw | 0)]; }
  on(x, y) { return this.at(x, y) > this.cut; }
  up(x, y) { return Math.max(0, (this.at(x, y) - this.cut) / (this.base - this.cut)) * this.thick; }
  mean(x, y, r) { let s = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += clamp((this.at(x + i * r, y + j * r * .5) - this.cut) / (this.base - this.cut), 0, 1); return s / 9; }
  much(x0 = -9e9, x1 = 9e9, y0 = -9e9, y1 = 9e9) { const { g, F, gw, gh, cw, ch, cut } = this, i0 = Math.max(0, Math.floor((x0 - this.x) / cw)), i1 = Math.min(gw, Math.ceil((x1 - this.x) / cw)), j0 = Math.max(0, Math.floor((y0 - this.y) / ch)), j1 = Math.min(gh, Math.ceil((y1 - this.y) / ch)); let n = 0, t = 0; for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const k = j * gw + i; if (F[k] > cut) { t++; if (g[k] > cut) n++; } } return t ? n / t : 1; }
  // 저장: 5×5칸을 하나로 묶은 높이 글자. 같은 글자가 이어지면 대문자로 줄여 써요(A 두 번 더 … Z 스물일곱 번 더)
  get sw() { return Math.ceil(this.gw / 5); } get sh() { return Math.ceil(this.gh / 5); }
  save(src = this.g) { const { gw, gh, sw, sh } = this; let s = ''; for (let b = 0; b < sh; b++) for (let a = 0; a < sw; a++) { let v = 0, n = 0; for (let j = b * 5; j < Math.min(gh, b * 5 + 5); j++) for (let i = a * 5; i < Math.min(gw, a * 5 + 5); i++) { v += src[j * gw + i]; n++; } s += Math.min(35, Math.round(v / n * 35)).toString(36); } return s.replace(/(.)\1{2,27}/g, (t, c) => c + String.fromCharCode(62 + t.length)); }
  load(s, dst = this.g) {
    const { gw, gh, sw, sh } = this; if (typeof s !== 'string' || s.length > sw * sh) return false; this.calm = 0; s = s.replace(/([0-9a-z])([A-Z])/g, (t, c, n) => c.repeat(n.charCodeAt(0) - 62)); if (s.length !== sw * sh) return false; const v = new Float32Array(sw * sh); for (let i = 0; i < v.length; i++) v[i] = clamp(parseInt(s[i], 36) / 35 || 0, 0, 1);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const x = clamp((i - 2) / 5, 0, sw - 1), y = clamp((j - 2) / 5, 0, sh - 1), a = Math.min(sw - 2, x | 0), b = Math.min(sh - 2, y | 0), p = x - a, q = y - b, z = b * sw + a; dst[j * gw + i] = sw < 2 || sh < 2 ? v[0] : lerp(lerp(v[z], v[z + 1], p), lerp(v[z + sw], v[z + sw + 1], p), q); } this.all(); return true;
  }
  saveStain() { if (!this.m) return undefined; for (const v of this.m) if (v > .2) return this.save(this.m); return undefined; }
  loadStain(s) { if (typeof s === 'string') { if (!this.m) this.m = new Float32Array(this.g.length); this.load(s, this.m); } }
  // 그림은 세 벌을 돌려써요: 칩이 아직 읽고 있는 그림에 덮어쓰면 태블릿은 그림을 통째로 베끼느라 멈칫해요. 벌마다 아직 못 받은 자리(Td, 끝 칸은 있는지)를 적어 두고 그만큼 올려요
  // 바뀐 칸만 그림으로 올리기. 이웃 칸과 섞어서(1·2·1) 네모 계단이 안 보이고, 높이를 두 칸에 나눠 담아 매끈해요
  _send(R) {
    this.dirty = false; const { gw, gh, g, m, px } = this, d = this.d0, gl = R.gl, i0 = Math.max(0, d[0] - 1), j0 = Math.max(0, d[1] - 1), i1 = Math.min(gw - 1, d[2] + 1), j1 = Math.min(gh - 1, d[3] + 1);
    for (let j = j0; j <= j1; j++) {
      const a = (j ? j - 1 : 0) * gw, b = j * gw, c = (j < gh - 1 ? j + 1 : j) * gw;
      // 세로 셋을 먼저 더한 값(l 왼쪽, o 지금, r 오른쪽)을 한 칸씩 밀며 써요
      const e = i0 ? i0 - 1 : 0; let l = g[a + e] + 2 * g[b + e] + g[c + e], o = g[a + i0] + 2 * g[b + i0] + g[c + i0], ml = m ? m[a + e] + 2 * m[b + e] + m[c + e] : 0, mo = m ? m[a + i0] + 2 * m[b + i0] + m[c + i0] : 0;
      for (let i = i0, q = (b + i0) * 4; i <= i1; i++, q += 4) {
        const n = i < gw - 1 ? i + 1 : i, r = g[a + n] + 2 * g[b + n] + g[c + n], v = (l + 2 * o + r) * 15.9375, u = v | 0; px[q] = u; px[q + 1] = (v - u) * 255; l = o; o = r;
        if (m) { const w = m[a + n] + 2 * m[b + n] + m[c + n]; px[q + 2] = (ml + 2 * mo + w) * 15.9375; ml = mo; mo = w; } else px[q + 2] = 0; px[q + 3] = 255;
      }
    }
    const N = [i0, j0, i1, j1]; for (const t of this.Td) { this._join(t, N, t[4]); t[4] = true; } this.ti = (this.ti + 1) % 3; this.T = this.Ts[this.ti]; const D = this.Td[this.ti], [a0, b0, a1, b1] = D; D[4] = false;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.T.id); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, gw); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, a0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, b0); gl.texSubImage2D(gl.TEXTURE_2D, 0, a0, b0, a1 - a0 + 1, b1 - b0 + 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); R.cur = null;
  }
  // ---- 구워 두기 ---- 장면을 그리기 전에 world.js가 불러요. x,w는 보이는 가로 자리
  _drop(R) { const k = this.k; if (!k) return; R.gl.deleteFramebuffer(k.fb); R.gl.deleteTexture(k.a.id); R.gl.deleteTexture(k.b.id); this.k = null; }
  _make(R, s, t) {
    this._drop(R); const gl = R.gl, D = this.thick * this.lift, x0 = Math.floor(this.x * s), y0 = Math.floor((this.y - D) * s), w = Math.ceil((this.x + this.w) * s) - x0, h = Math.ceil(Math.min(this.y + this.h, H + 2) * s) - y0, a = R.mk(w, h), tx = o => { gl.bindTexture(gl.TEXTURE_2D, o.id); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); return o; }; tx(a); const c = tx(R.mk(w, h)), fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, a.id, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, c.id, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.bindFramebuffer(gl.FRAMEBUFFER, null); R.cur = null;
    this.k = { a, b: c, fb, s, t, ok, w, h, x: x0 / s, y: y0 / s, v: new Float32Array([(x0 + w / 2) / s, (y0 + h / 2) / s, 2 * s / w, 2 * s / h]), vx: NaN, ox: 0 }; this.kt.fill(2); this.fq = false;
  }
  bake(R, x, w) {
    if (x + w < this.x - 40 || x > this.x + this.w + 40) return; const s = R.ph / H, t = this.tx && this.tx.ready ? this.tx : null; if (!this.k || this.k.s !== s || this.k.t !== t) this._make(R, s, t); const k = this.k, T = this.kt; if (!k.ok) return; if (this.dirty) this._send(R);
    // scissor: 이 네모만 고친다고 알려 줘요(판 전체를 읽었다 쓰지 않아도 되게)
    let on = false; const cook = (x0, y0, x1, y1) => { const X0 = Math.max(0, Math.floor((x0 - k.x) * s)), Y0 = Math.max(0, Math.floor((y0 - k.y) * s)), X1 = Math.min(k.w, Math.ceil((x1 - k.x) * s)), Y1 = Math.min(k.h, Math.ceil((y1 - k.y) * s)); if (X1 <= X0 || Y1 <= Y0) return; const gl = R.gl; gl.scissor(X0, Y0, X1 - X0, Y1 - Y0); if (!on) { on = true; R.flush(); gl.enable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, k.fb); gl.viewport(0, 0, k.w, k.h); gl.disable(gl.BLEND); this._set(R, PB, k.v, null, 0); } gl.uniform4f(PB.u.uQ, k.x + X0 / s, k.y + Y0 / s, k.x + X1 / s, k.y + Y1 / s); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
    // 손이나 발이 닿은 자리는 바로, 처음 보이는 칸도 바로. 저절로 쌓이는 것은 한 장면에 세 칸씩, 곧 보일 옆 칸은 하나씩 미리
    if (this.fq) { this.fq = false; const q = this.q0, D = this.thick * this.lift, a = this.x + q[0] * this.cw - 34, b = this.x + (q[2] + 1) * this.cw + 34; if (b - a > TW * 6) for (let i = Math.max(0, Math.floor((a - this.x) / TW)), e = Math.min(T.length - 1, Math.floor((b - this.x) / TW)); i <= e; i++) T[i] = 2; else cook(a, this.y + q[1] * this.ch - D - 26, b, this.y + (q[3] + 1) * this.ch + 38); }
    let n = 3; const N = T.length, i0 = Math.max(0, Math.floor((x - 4 - this.x) / TW)), i1 = Math.min(N - 1, Math.floor((x + w + 4 - this.x) / TW)), tile = i => { T[i] = 0; cook(this.x + i * TW, k.y, i === N - 1 ? 9e9 : this.x + (i + 1) * TW, 9e9); }; for (let i = i0; i <= i1; i++) if (T[i] === 2) tile(i);
    for (let j = 0, m = i1 - i0 + 1; j < m && n > 0; j++) { const i = i0 + (j + (this.ki | 0)) % m; if (T[i]) { tile(i); n--; if (!n) this.ki = i - i0 + 1; } } if (n === 3) for (const i of [i0 - 1, i1 + 1, i0 - 2, i1 + 2, i0 - 3, i1 + 3]) if (T[i]) { tile(i); break; }
    if (on) { const gl = R.gl; gl.disable(gl.SCISSOR_TEST); gl.enable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, R.pw, R.ph); R.cur = null; }
  }
  // 구운 것을 그대로 쓸 수 있는지(당겨 보지 않고 화면에 그릴 때). 화면이 멈춰 있으면 판의 점과 화면의 점을 딱 맞춰서 또렷하게
  _kok(R) { const k = this.k, V = R.view; if (!k || !k.ok || this.fq || R.fbNow || k.s !== R.ph / H || Math.abs(R.pw * V[2] / 2 - k.s) > .0005 || Math.abs(R.ph * V[3] / -2 - k.s) > .0005) return null; return k; }
  _set(R, P, view, line, n, flat) {
    const gl = R.gl, U = P.u, t = this.tx && this.tx.ready ? this.tx : null, M = this.at0; gl.useProgram(P.p); gl.bindVertexArray(vao); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, (t || noise).id); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, noise.id); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.T.id); gl.uniform1i(U.uT, 0); gl.uniform1i(U.uN, 1); gl.uniform1i(U.uA, 2);
    const c = this.c, s = this.s; gl.uniform4fv(U.uV, view); gl.uniform4f(U.uB, this.x, this.y, this.w, this.h); gl.uniform4f(U.uC, c[0], c[1], c[2], this.a); gl.uniform4f(U.uS, s[0], s[1], s[2], this.relief); gl.uniform4f(U.uG, this.nz, this.grain, this.cut, 1 / (this.base - this.cut)); gl.uniform4f(U.uP, this.cw, this.ch, this.thick, this.lift);
      gl.uniform4f(U.uK, this.shine, this.gloss, this.deep, this.shade); gl.uniform4f(U.uF, line === null ? 0 : line, line === null ? 0 : flat ? 2 : 1, n, flat || this.rag); gl.uniform4f(U.uD, this.dirtC[0], this.dirtC[1], this.dirtC[2], 1); if (t && M) gl.uniform4f(U.uM, M[0], M[1], 1 / M[2], 1 / M[3]); else gl.uniform4f(U.uM, 0, 0, 0, 0); if (n) { gl.uniform4fv(U.uH, SH); gl.uniform4fv(U.uHA, SA); }
  }
  _draw(R, x0, y0, x1, y1, line, n, flat) { R.flush(); if (this.dirty) this._send(R); this._set(R, P, R.view, line, n, flat); const gl = R.gl; gl.uniform4f(P.u.uQ, x0, y0, x1, y1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); R.calls++; R.cur = null; }
  _ff(R, k, x0, y0, x1, y1, line, n, flat) {
    R.flush(); const gl = R.gl, U = PF.u, s = this.s; gl.useProgram(PF.p); gl.bindVertexArray(vao); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, k.b.id); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, noise.id); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, k.a.id); gl.uniform1i(U.uT, 0); gl.uniform1i(U.uN, 1); gl.uniform1i(U.uA, 2);
    gl.uniform4fv(U.uV, R.view); gl.uniform4f(U.uQ, x0, y0, x1, y1); gl.uniform4f(U.uB, k.x, k.y, k.s / k.w, k.s / k.h); gl.uniform4f(U.uS, s[0], s[1], s[2], 0); gl.uniform4f(U.uG, this.nz, 0, 0, 0); gl.uniform4f(U.uP, this.thick * this.lift, this.a, k.ox, 0); gl.uniform4f(U.uF, line, flat ? 2 : 1, n, flat || this.rag); if (n) { gl.uniform4fv(U.uH, SH); gl.uniform4fv(U.uHA, SA); } gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); R.calls++; R.cur = null;
  }
  draw(R) {
    const k = this._kok(R); if (k) { const V = R.view, l = V[0] - 1 / V[2], q = (l - k.x) * k.s; k.ox = l === k.vx ? (Math.round(q) - q) / k.w : 0; k.vx = l; const y = this.y - this.thick * this.lift, h = Math.min(this.y + this.h, H + 1) - y, a = k.s / k.w, b = k.s / k.h; R.spr(k.a, this.x, y, this.w, h, { ax: 0, ay: 0, uv: [(this.x - k.x) * a + k.ox, (y - k.y) * b, (this.x + this.w - k.x) * a + k.ox, (y + h - k.y) * b] }); return; }
    this._draw(R, this.x, this.y - this.thick * this.lift, this.x + this.w, this.y + this.h, null, 0); }
  // 물건 발치 앞쪽만 다시 그리기. sh: [x, y, 반폭, 반높이, 진하기, ...] 물건들의 그림자(넷까지), n 개수, flat 웅덩이 앞 둑처럼 가운데가 이만큼 처진 줄로
  front(R, x0, x1, line, sh, n = 0, flat) { n = Math.min(4, n); for (let i = 0; i < n; i++) { SH[i * 4] = sh[i * 5]; SH[i * 4 + 1] = sh[i * 5 + 1]; SH[i * 4 + 2] = sh[i * 5 + 2]; SH[i * 4 + 3] = sh[i * 5 + 3]; SA[i] = sh[i * 5 + 4]; } x0 = Math.max(x0, this.x); x1 = Math.min(x1, this.x + this.w); const y1 = Math.min(this.y + this.h, line + (flat ? 90 : 60)); if (!(x1 > x0 && y1 > line - 60)) return; const y0 = line - this.thick * this.lift, k = this._kok(R), V = R.view; if (V[2] > 0 && (Math.abs((x0 + x1) / 2 - V[0]) - (x1 - x0) / 2) * V[2] > 1) return; if (k) this._ff(R, k, x0, y0, x1, y1, line, n, flat); else this._draw(R, x0, y0, x1, y1, line, n, flat); }
}

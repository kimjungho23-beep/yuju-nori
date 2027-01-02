// 친구의 피부: 표정 섞기 + 몸에 묻는 것(진흙·물감·거품·물기·눈)과 빛
import { loadBitmap, col } from './gl.js';
import { shapeOf, refine, GX, GY, GN, N } from './soft.js';

const MS = 192;               // 묻은 것 그림판 크기
export const CG = 16;         // 얼마나 묻었는지 세는 칸(16×16)

const VS = `#version 300 es
layout(location=0) in vec2 aP; layout(location=1) in vec2 aT; uniform vec4 uV; out vec2 vT;
void main(){ vT=aT; gl_Position=vec4((aP-uV.xy)*uV.zw,0.,1.); }`;
// 두 벌로 만들어요: 아무것도 안 묻은 친구(CLEAN)는 묻은 것 계산을 통째로 빼서 태블릿이 훨씬 가벼워요. 값은 한 묶음(U)으로 한 번에 보내요
const FS = clean => `#version 300 es
${clean ? '#define CLEAN' : ''}
precision highp float; precision mediump sampler2DArray;
in highp vec2 vT; out vec4 o;
uniform sampler2DArray uA, uN; uniform sampler2D uP, uX, uC;
uniform highp vec4 U[12];
#define uF U[0]
#define uL U[1]
#define uT U[2]
#define uM U[3]
#define uB U[4]
#define uE1 U[5]
#define uE2 U[6]
#define uMo U[7]
#define uFb U[8]
#define uLC U[9].rgb
#define uRot U[9].a
#define uLk U[10].xy
#define uK U[10].zw
#define uFo U[11].xyz
#ifndef CLEAN
// 둥근 방울 한 겹: 이 자리에서 맨 위에 보이는 방울을 골라요. 방울 가운데의 두께로 크기를 정해서 언제나 동그래요. s 촘촘함, a~b 크기, k 드문드문한 정도, ch 거품(1,0)인지 물기(0,1)인지
//  돌려주는 값: 방울 가운데에서 본 자리 xy(가장자리가 1), 크기, 가운데의 두께
vec4 bub(highp vec2 pT,float s,float m,float a,float b,float k,vec2 ch,highp uint sd){
  highp vec2 S=vec2(uFo.z*s,s),p=pT*S,c=floor(p); vec2 f=vec2(p-c); float top=0.; vec4 r=vec4(9.);
  for(int j=-1;j<2;j++) for(int i=-1;i<2;i++){
    highp uvec2 q=uvec2(ivec2(c)+ivec2(i+512,j+512)); highp uint h=(q.x*1597334677u)^(q.y*3812015801u)^sd; h=(h^(h>>15u))*2654435769u; h^=h>>13u;
    vec4 n=vec4(uvec4(h,h>>8u,h>>16u,h>>24u)&255u)/255.; vec2 o=f-vec2(float(i),float(j))-.5-(n.xy-.5)*.8; float R=mix(a,b,n.z*n.z),H=R*R-dot(o,o); if(H>top){ float t=dot(texture(uX,pT-o/S).rg,ch)*m; R*=smoothstep(n.w*k,n.w*k+.25,t); H=R*R-dot(o,o); if(H>top){ top=H; r=vec4(o/R,R,t); } }
  } return r; }
// 방울 색: 왼쪽 위는 하얗게, 오른쪽 아래와 가장자리는 하늘빛으로
vec3 bcol(vec2 v,float df){ float e=dot(v,v); return min(vec3(1.),mix(vec3(.985,.995,1.),vec3(.76,.88,.985),smoothstep(-.10,1.15,dot(v,vec2(.30,.50))+e*.55))-smoothstep(.62,1.,e)*vec3(.17,.085,.02)+(1.-smoothstep(.08,.40,length(v-vec2(-.32,-.38))))*.12)*(.935+.08*df); }
// 묻은 것의 높이와 도톰한 옆모습
float PH(highp vec2 t,float m){ float a=textureLod(uP,t,0.).a*m; return a+(textureLod(uC,t*1.6,1.).r-.5)*.13*min(1.,a*5.); }
float SH(highp vec2 t,float m){ float a=textureLod(uX,t,0.).b*m; return a+(textureLod(uC,t*2.3+.21,1.).r-.5)*.30*min(1.,a*4.); }
float TH(float h){ float k=1.-clamp((h-.20)*1.75,0.,1.); return 1.-k*k*k; }
#endif
void main(){
  // uF: 감은 눈, 크게 벌린 입, 입 벌림(1이 그대로, 작으면 다문 입), 웅크리고 자는 그림
  // 눈동자는 보는 쪽으로 살짝 밀고, 입은 윗입술은 그대로 두고 아래턱만 올리고 내려요(위까지 당기면 눈과 코가 늘어나요)
  highp vec2 q=vT; vec2 d1=(vT-uE1.xy)/uE1.zw,d2=(vT-uE2.xy)/uE2.zw; q-=uLk*(max(0.,1.-dot(d1,d1))+max(0.,1.-dot(d2,d2)));
  //  오물오물할 때는 입 둘레만 옆으로 살짝 밀어요(U[11].w)
  highp vec2 mv=vT-uMo.xy; { vec2 ms=mv/(uMo.zw*vec2(2.3,2.5)); float mw=max(0.,1.-dot(ms,ms)); mw*=mw*U[11].w; q.x-=mw; mv.x-=mw; } highp float mh=uMo.w*1.72,mr=mh*2.,my=mv.y+mh*.5,mk=mix(1.,uF.z,1.-smoothstep(.95,1.8,abs(mv.x)/uMo.z)),md=mh*mk,dy=my>0.&&my<mr?(my<md?my/mk:mh+(my-md)*(mr-mh)/(mr-md))-my:0.; q.y+=dy;
  vec4 b=texture(uA,vec3(q,uF.w)); highp vec2 fv=(vT-uFb.xy)*uFb.zw;
  // 눈꺼풀은 위에서 아래로 내려와요(le 눈꺼풀 끝 높이). 반쯤 감아도 속이 비치지 않고, 끝에는 속눈썹 줄
  //  반쯤 내려왔을 때는 끝이 둥글고 바깥쪽이 살짝 처져요(반듯하면 심술 난 눈처럼 보여요)
  bool le1=abs(vT.x-uE1.x)<abs(vT.x-uE2.x); vec2 ld=le1?d1:d2; float lx=min(1.,ld.x*ld.x),le=mix(-.86,1.02,uF.x)-.30*(1.-2.*uF.x)*(1.-lx)+4.*uF.x*(1.-uF.x)*(.60*lx+.28*clamp(le1==(uE1.x>uE2.x)?ld.x:-ld.x,-1.,1.)),lk=uF.x>.99?1.:uF.x<.01?0.:(1.-smoothstep(le-.10,le+.10,ld.y));
  vec4 e; if(uF.x>=.01){ e=texture(uN,vec3(fv.x,fv.y+dy*uFb.w,0.))*lk; b=e+b*(1.-e.a); } if(uF.x>.03&&uF.x<.97) b.rgb=mix(b.rgb,vec3(.34,.20,.16)*b.a,(1.-smoothstep(.05,.16,abs(ld.y-le)))*(1.-smoothstep(.34,.48,dot(ld,ld)))*.85); if(uF.y>0.){ e=texture(uN,vec3(fv,1.))*uF.y; b=e+b*(1.-e.a); }
  float A=b.a; vec3 c=b.rgb/max(A,.004);
  vec4 nh=texture(uN,vec3(vT,2.+uF.w)); vec2 nn=nh.rg*2.-1.; float cs=cos(uRot),sn=sin(uRot); nn=vec2(nn.x*cs-nn.y*sn,nn.x*sn+nn.y*cs);
  vec3 n=vec3(nn,sqrt(max(0.,1.-dot(nn,nn)))); float face=nh.b;
  // 묻은 것은 앉은 몸 자리로 기억해요. 웅크리면 같은 크기로 옮겨 그려서(넘치면 접어서) 늘어나 보이지 않아요
#ifndef CLEAN
  highp vec2 pT=vec2(1.-abs(1.-abs(.5+(vT.x-.5)*uK.x)),1.-(1.-vT.y)*uK.y);
  vec4 p=texture(uP,pT), x=texture(uX,pT); float cell=texture(uC,pT*2.6).r, cel2=texture(uC,pT*5.3+.37).r;
#endif
  vec3 L=normalize(vec3(uL.xy,.8)); float df=max(0.,dot(n,L)), sh=.60+.46*df;
  vec3 hv=normalize(L+vec3(0.,0.,1.)); float hs=max(0.,dot(n,hv));
#ifndef CLEAN
  // 물감·진흙: 도톰하고 매끈한 덩어리. 높이의 기울기로 볼록한 빛을 만들고, 가장자리 밖에는 그림자를 살짝 깔아요. 눈과 입은 둘레까지 비켜 가요
  float wet=max(x.g,uM.w); vec2 lr=vec2(uL.x*cs+uL.y*sn,uL.y*cs-uL.x*sn);
  float pk=1.-uM.z, pw=textureLod(uP,pT+lr*.011,0.).a, fm=face; const float pe=1.7/192.;
  if(max(p.a,pw)>.02||x.b>.02){ vec2 fe=vec2(.016,.013); fm=max(face,.9*max(max(textureLod(uN,vec3(vT+vec2(fe.x,0.),2.+uF.w),0.).b,textureLod(uN,vec3(vT-vec2(fe.x,0.),2.+uF.w),0.).b),max(textureLod(uN,vec3(vT+vec2(0.,fe.y),2.+uF.w),0.).b,textureLod(uN,vec3(vT-vec2(0.,fe.y),2.+uF.w),0.).b))); }
  if(max(p.a,pw)>.02){
    float m=pk*(1.-.94*fm), h0=PH(pT,m), pc=smoothstep(.23,.34,h0), dk=smoothstep(.20,.46,PH(pT+lr*.011,m))*(1.-pc);
    c*=1.-.26*dk; vec2 g=vec2(TH(PH(pT+vec2(pe,0.),m))-TH(PH(pT-vec2(pe,0.),m)),TH(PH(pT+vec2(0.,pe),m))-TH(PH(pT-vec2(0.,pe),m))); g=vec2(g.x*cs-g.y*sn,g.x*sn+g.y*cs);
    vec3 n2=normalize(vec3(n.xy*.8-g*1.25,n.z+.25)); float d2=max(0.,dot(n2,L)), s2=max(0.,dot(n2,hv)), form=clamp(dot(c,vec3(.3,.59,.11))*1.1+.16,.55,1.06);
    vec3 pr=p.rgb/max(p.a,.01), pcol=pr*(.60+.50*d2)*mix(1.,form,.5); pcol+=pow(s2,52.)*(.54+.3*wet)*mix(vec3(1.),pr,.1)+pow(s2,6.)*.05;
    c=mix(c,pcol,pc);
  }
  // 물에 젖으면 진해지고 반짝이고, 물방울이 송골송골 맺혀요
  c*=1.-.13*wet; c+=pow(hs,34.)*wet*.42;
  if(uFo.y>0.&&wet>.02){ vec4 w=bub(pT,12.5,1.-.85*face,.12,.40,1.3,vec2(0.,1.),77u); float e=dot(w.xy,w.xy),k=(1.-smoothstep(.70,1.,e)); c=mix(c,c*(.74+.40*(w.y*.5+.5))+.13*(w.y*.5+.5),k); c+=k*(1.-smoothstep(.12,.40,length(w.xy-vec2(-.30,-.36))))*.9; }
  // 눈·얼음 가루: 눈과 입은 비켜 가고, 그늘은 푸르스름하게
  if(x.b>.02){
    float m=1.-.94*fm, h0=SH(pT,m), pc=smoothstep(.26,.40,h0); const float se=2.2/192.; vec2 g=vec2(TH(SH(pT+vec2(se,0.),m))-TH(SH(pT-vec2(se,0.),m)),TH(SH(pT+vec2(0.,se),m))-TH(SH(pT-vec2(0.,se),m))); g=vec2(g.x*cs-g.y*sn,g.x*sn+g.y*cs);
    vec3 n2=normalize(vec3(n.xy*.7-g*1.25,n.z+.2)); float d2=max(0.,dot(n2,L)); vec3 sc=mix(vec3(.66,.80,.99),vec3(1.),smoothstep(.10,.78,d2))+pow(max(0.,dot(n2,hv)),22.)*.10+pow(cel2,8.)*.10; c=mix(c,sc,pc*.98);
  }
  // 거품: 둥근 방울이 하나씩 늘어나 몽글몽글 덮고, 꺼질 때도 하나씩 사라져요. 눈과 입은 언제나 보이게
  float fz=x.r*max(0.,1.-1.25*face); if(uFo.x>0.){ float m=max(0.,1.-1.25*face); c=mix(c,vec3(.87,.945,1.)*(.90+.11*df),smoothstep(.28,.55,fz)*.96); for(int q=0;q<2;q++){ vec4 b=q==0?bub(pT,19.,m,.46,.80,.30,vec2(1.,0.),5u):bub(pT,11.,m,.20,.62,1.,vec2(1.,0.),91u); float e=dot(b.xy,b.xy); c=mix(c,bcol(b.xy,df),(1.-smoothstep(.82,1.,e))*mix(.78,1.,min(1.,b.w*2.+e*.4))); } }
#endif
  // 몸 색이 잠깐 변하는 것(매워서 빨강, 얼어서 파랑)
  c=mix(c,(c*.45+vec3(dot(c,vec3(.33)))*.55)*uT.rgb*1.55,uT.a*(1.-.55*face));
  // 배 속이 비칠 때(uB: 가운데 u,v, 크기, 세기)
  float bl=uB.w*exp(-dot((vT-uB.xy)/uB.z,(vT-uB.xy)/uB.z)); c+=vec3(1.,.55,.18)*bl;
  // 가장자리 빛
  float rim=pow(1.-n.z,2.2)*max(0.,dot(normalize(nn+1e-4),uL.xy))*uL.w; c+=uLC*rim+uLC*pow(hs,18.)*uL.z;
  c=mix(c,vec3(1.),uM.y);
  float a=A*uM.x; o=vec4(c*a,a);
}`;

let R = null, P = null, PC = null, vbT, vi = 0, posBuf = new Float32Array(GN * 2), cellTex = null, softDot = null; const RING = [], UB = new Float32Array(48), CN = GX - 1;
export const skinCache = new Map();

export function initSkin(r) {
  R = r; const gl = R.gl; [P, PC] = [false, true].map(c => { const p = R.prog(VS, FS(c), ['uV', 'uA', 'uN', 'uP', 'uX', 'uC', 'U']); gl.useProgram(p.p); gl.uniform1i(p.u.uA, 4); gl.uniform1i(p.u.uN, 5); gl.uniform1i(p.u.uP, 1); gl.uniform1i(p.u.uX, 2); gl.uniform1i(p.u.uC, 3); return p; });
  const uv = new Float32Array(GN * 2); for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) { uv[(j * GX + i) * 2] = i / (GX - 1); uv[(j * GX + i) * 2 + 1] = j / (GY - 1); }
  vbT = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbT); gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW); RING.length = 0; vi = 0;
  // 몸 점을 올리는 곳은 마흔여덟 벌을 돌려써요(칩이 읽는 중인 곳에 덮어쓰지 않게)
  for (let i = 0; i < 48; i++) { const o = { vao: gl.createVertexArray(), vb: gl.createBuffer(), ib: null }; gl.bindVertexArray(o.vao); gl.bindBuffer(gl.ARRAY_BUFFER, o.vb); gl.bufferData(gl.ARRAY_BUFFER, posBuf.byteLength, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, vbT); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0); RING.push(o); } gl.bindVertexArray(null);
  cellTex = R.fromPixels(cells(256, 90), 256, 256, { repeat: true, mip: true });
  softDot = R.fromPixels(dot(64), 64, 64);
}
// 이어 붙는 방울 무늬: 방울마다 가운데가 밝고 가장자리가 어두움
function cells(S, n) {
  const px = new Uint8Array(S * S * 4), pts = []; let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < n; i++) pts.push([rnd() * S, rnd() * S, 10 + rnd() * 17]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let v = 0; for (const p of pts) { let dx = Math.abs(x - p[0]), dy = Math.abs(y - p[1]); if (dx > S / 2) dx = S - dx; if (dy > S / 2) dy = S - dy; const d = Math.sqrt(dx * dx + dy * dy) / p[2]; if (d < 1) { const h = Math.sqrt(1 - d * d); if (h > v) v = h; } } const k = (y * S + x) * 4; px[k] = px[k + 1] = px[k + 2] = v * 255; px[k + 3] = 255; } return px;
}
export function dot(S, pw = 1) { const px = new Uint8Array(S * S * 4); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const d = Math.min(1, Math.hypot(x + .5 - S / 2, y + .5 - S / 2) / (S / 2)), v = Math.pow(.5 + .5 * Math.cos(Math.PI * d), pw) * 255, k = (y * S + x) * 4; px[k] = px[k + 1] = px[k + 2] = px[k + 3] = v; } return px; }

// 그물 칸 가운데 그림이 있는 칸을 앞에, 텅 빈 칸을 뒤에 두고 앞쪽만 그려요(투명한 칸을 칠하느라 힘쓰지 않게). src의 (x,y)에서 S칸짜리 그림. 빈 칸도 뒤에 넣어 두어요: 눈꺼풀(bed.js)은 칸을 모두 그려요
function webOf(src, x, y, S) {
  const Q = CN * 4, c = new OffscreenCanvas(Q, Q), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'medium'; g.drawImage(src, x, y, S, S, 0, 0, Q, Q); const d = g.getImageData(0, 0, Q, Q).data, a = [], b = [];
  for (let j = 0; j < CN; j++) for (let i = 0; i < CN; i++) { let on = false; for (let v = Math.max(0, j * 4 - 1); v < Math.min(Q, j * 4 + 5) && !on; v++) for (let u = Math.max(0, i * 4 - 1); u < Math.min(Q, i * 4 + 5); u++) if (d[(v * Q + u) * 4 + 3] > 1) { on = true; break; } const k = j * GX + i; (on ? a : b).push(k, k + 1, k + GX, k + 1, k + GX + 1, k + GX); }
  const gl = R.gl, ib = gl.createBuffer(), n = a.length; gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(a.concat(b)), gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null); return { ib, n };
}
// 친구 그림 묶음(1536×1152)을 불러 층으로 쌓기. 같은 친구는 한 번만.
//  윗줄 768칸: 앉은 그림, 웅크리고 자는 그림 / 아랫줄 384칸: 감은 눈 조각, 크게 벌린 입 조각, 앉은 볼록함, 자는 볼록함
export const SA = 768; const SN = 384;
const grab = (url, n = 0) => fetch(url).then(r => { if (!r.ok) throw new Error(r.status + ' ' + url); return r.blob(); }).catch(e => { if (n > 2) throw e; return new Promise(r => setTimeout(r, 600 * (n + 1))).then(() => grab(url, n + 1)); });   // 잠깐 끊긴 것이면 네 번까지 다시 받아요
export function loadSheet(url) {
  let s = skinCache.get(url); if (s) return s;
  s = { ready: false, a: null, n: null, sh: null, nsh: null }; skinCache.set(url, s);
  s.load = grab(url).then(async bl => {
    const bm = await createImageBitmap(bl, { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' }), gl = R.gl, c = new OffscreenCanvas(64, 64), g = c.getContext('2d', { willReadFrequently: true }), small = x => { g.clearRect(0, 0, 64, 64); g.drawImage(bm, x, 0, SA, SA, 0, 0, 64, 64); const d = g.getImageData(0, 0, 64, 64).data, a = new Uint8Array(4096); for (let i = 0; i < 4096; i++) a[i] = d[i * 4 + 3]; return a; }, a0 = small(0), a1 = small(SA);
    s.sh = shapeOf(a0); s.inside = insideGrid(a0); s.nsh = shapeOf(a1); s.insideN = insideGrid(a1); store(s); s.web = webOf(bm, 0, 0, SA); s.webN = webOf(bm, SA, 0, SA); let k = 0;
    for (const [T, l, x, y, S] of [['a', 0, 0, 0, SA], ['a', 1, SA, 0, SA], ['n', 0, 0, SA, SN], ['n', 1, SN, SA, SN], ['n', 2, SN * 2, SA, SN], ['n', 3, SN * 3, SA, SN]]) { if (k++) await turn(); if (!s[T]) return s; gl.bindTexture(gl.TEXTURE_2D_ARRAY, s[T]); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, l, S, S, 1, gl.RGBA, gl.UNSIGNED_BYTE, bm); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); }
    await turn(); for (const T of ['a', 'n']) if (s[T]) { gl.bindTexture(gl.TEXTURE_2D_ARRAY, s[T]); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); } bm.close(); s.ready = !!s.a; return s;
  }).catch(e => { s.err = e; console.warn('친구 그림을 못 읽음', url, e); skinCache.delete(url); return s; });
  return s;
}
// 여러 친구를 한꺼번에 불러도 한 장면에 한 층만 올려요(멈칫하지 않게)
const queue = []; const turn = () => new Promise(r => { queue.push(r); if (queue.length === 1) next(); }), next = () => (document.hidden ? f => setTimeout(f, 4) : requestAnimationFrame)(() => { const r = queue.shift(); if (r) r(); if (queue.length) next(); });
export function freeSheet(url) { const s = skinCache.get(url); if (s) { for (const T of ['a', 'n']) if (s[T]) { R.gl.deleteTexture(s[T]); s[T] = null; } for (const w of [s.web, s.webN]) if (w) { for (const o of RING) if (o.ib === w.ib) o.ib = null; R.gl.deleteBuffer(w.ib); } s.web = s.webN = null; s.ready = false; } skinCache.delete(url); }
function store(s) {
  const gl = R.gl; for (const [T, S, L, m] of [['a', SA, 2, 10], ['n', SN, 4, 9]]) {
    s[T] = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, s[T]); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, m, gl.RGBA8, S, S, L);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
}
function insideGrid(a) { const g = new Float32Array(CG * CG); let n = 0; for (let j = 0; j < CG; j++) for (let i = 0; i < CG; i++) { let s = 0; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (a[(j * 4 + y) * 64 + i * 4 + x] > 100) s++; g[j * CG + i] = s / 16; n += s / 16; } g.sum = n; return g; }
// 아이가 그린 그림(캔버스)으로 친구 만들기: 표정 층은 비우고 볼록함만 만들어요
export async function sheetFromCanvas(cv) {
  const S = SA, mk = S => { const c = new OffscreenCanvas(S, S); return [c, c.getContext('2d', { willReadFrequently: true })]; }, [b, g] = mk(SA); g.imageSmoothingQuality = 'high'; g.drawImage(cv, 0, 0, S, S); const [n, ng] = mk(SN);
  const q = 64, a = new Uint8Array(4096); { const [c2] = [new OffscreenCanvas(q, q)], g2 = c2.getContext('2d', { willReadFrequently: true }); g2.drawImage(b, 0, 0, q, q); const z = g2.getImageData(0, 0, q, q).data; for (let i = 0; i < 4096; i++) a[i] = z[i * 4 + 3]; }
  // 테두리에서 먼 만큼 볼록하게(64칸에서 대충 재고 부드럽게)
  let f = new Float32Array(4096); for (let i = 0; i < 4096; i++) f[i] = a[i] > 100 ? 1 : 0; const h = new Float32Array(4096); let cur = f; for (let r = 0; r < 9; r++) { const o = new Float32Array(4096); for (let y = 0; y < q; y++) for (let x = 0; x < q; x++) { let s = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += cur[Math.min(63, Math.max(0, y + j)) * q + Math.min(63, Math.max(0, x + i))]; o[y * q + x] = s / 9 * f[y * q + x]; } cur = o; for (let i = 0; i < 4096; i++) h[i] += o[i]; }
  const im = new ImageData(q, q); for (let y = 0; y < q; y++) for (let x = 0; x < q; x++) { const H = (X, Y) => h[Math.min(63, Math.max(0, Y)) * q + Math.min(63, Math.max(0, X))], gx = (H(x + 1, y) - H(x - 1, y)) * .55, gy = (H(x, y + 1) - H(x, y - 1)) * .55, l = Math.hypot(gx, gy, 1), k = (y * q + x) * 4; im.data[k] = (-gx / l * .5 + .5) * 255; im.data[k + 1] = (-gy / l * .5 + .5) * 255; im.data[k + 2] = 0; im.data[k + 3] = 255; }
  const [s1, sg] = [new OffscreenCanvas(q, q)].map(c => [c, c.getContext('2d')])[0]; sg.putImageData(im, 0, 0); ng.imageSmoothingQuality = 'high'; ng.drawImage(s1, 0, 0, SN, SN);
  const s = { ready: false, own: true, nsh: null }, gl = R.gl, bm = o => createImageBitmap(o, { premultiplyAlpha: 'premultiply' }), B = await bm(b), M = await bm(n), put = (T, l, S, p) => { gl.bindTexture(gl.TEXTURE_2D_ARRAY, s[T]); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, l, S, S, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); }; store(s); for (const l of [0, 1]) { put('a', l, SA, B); put('n', l, SN, new Uint8Array(SN * SN * 4)); put('n', l + 2, SN, M); } for (const T of ['a', 'n']) { gl.bindTexture(gl.TEXTURE_2D_ARRAY, s[T]); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); } s.sh = shapeOf(a); s.inside = s.insideN = insideGrid(a); s.web = s.webN = webOf(b, 0, 0, S); s.ready = true; return s;
}

const OFF = [[9, 9, .01, .01], [9, 9, .01, .01]], Q = { u: 0, v: 0, r: 0 };
export class Skin {
  constructor(sheet) {
    this.s = sheet; this.paint = null; this.aux = null;             // 처음 묻을 때 만들어요
    this.cov = { mud: new Float32Array(CG * CG), foam: new Float32Array(CG * CG), wet: new Float32Array(CG * CG), snow: new Float32Array(CG * CG) };
    this.f = { blink: 0, big: 0, mouth: 1, nap: 0, side: 0, shut: 0 }; this.look = [0, 0]; this.eyes = OFF; this.mo = OFF[0]; this.fb = [9, 9, 1, 1]; this.melt = 0; this.melting = false; this.fq = {}; this.dirt = {}; this.tint = [1, 1, 1, 0]; this.flash = 0; this.alpha = 1; this.wetAll = 0; this.on = { foam: 0, wet: 0, snow: 0 }; this.belly = [.5, .75, .16, 0]; this.pk = [1, 1];
  }
  ensure() { if (this.paint) return; this.blank = true; this.paint = R.target(MS, MS); this.aux = R.target(MS, MS); }
  get inside() { return this.f.nap ? this.s.insideN : this.s.inside; }        // 지금 모습의 몸 자리(16×16 칸)
  free() { R.free(this.paint); R.free(this.aux); this.paint = this.aux = null; }
  // 지금 모습의 자리(u,v,r) → 묻은 것을 적어 두는 자리(앉은 몸)
  at(u, v, r) { const k = this.pk; Q.u = k[0] === 1 && k[1] === 1 ? u : 1 - Math.abs(1 - Math.abs(.5 + (u - .5) * k[0])); Q.v = 1 - (1 - v) * k[1]; Q.r = r * k[0]; return Q; }
  // 묻히기. what: 'paint'(색), 'foam', 'wet', 'snow'. (u,v)는 그림 안 자리, r은 폭에 대한 크기
  put(what, u, v, r, a = 1, c = [.60, .315, .165], tex = null, rot = 0) {
    this.ensure(); this.at(u, v, r); u = Q.u; v = Q.v; r = Q.r; const gl = R.gl, T = what === 'paint' ? this.paint : this.aux, ar = this.ar0 || this.ar || 1; if (what === 'paint') { this.blank = false; this.lastC = c; if (this.melting) { this.melting = false; this.melt = 0; } }
    R.into(T, 1, 1); if (what === 'paint') { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); R.spr(tex || softDot, u, v, r * 2, r * 2 * ar, { c: col(c[0], c[1], c[2], a), rot }); }
    else { this.on[what] = 1; gl.colorMask(what === 'foam', what === 'wet', what === 'snow', false); gl.blendFunc(gl.ONE, gl.ONE); R.spr(tex || softDot, u, v, r * 2, r * 2 * ar, { c: col(1, 1, 1, a), rot }); }
    R.out(); gl.colorMask(true, true, true, true); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.count(what === 'paint' ? 'mud' : what, u, v, r, a, ar, 1);
  }
  // 지우기
  wipe(what, u, v, r, a = 1) {
    if (!this.paint) return 0; this.at(u, v, r); u = Q.u; v = Q.v; r = Q.r; const gl = R.gl, T = what === 'paint' ? this.paint : this.aux, ar = this.ar0 || this.ar || 1;
    R.into(T, 1, 1); if (what !== 'paint') gl.colorMask(what === 'foam', what === 'wet', what === 'snow', false); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); R.spr(softDot, u, v, r * 2, r * 2 * ar, { c: col(1, 1, 1, a) }); R.out(); gl.colorMask(true, true, true, true); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    return this.count(what === 'paint' ? 'mud' : what, u, v, r, a, ar, -1);
  }
  // 얼굴 자리 알려 주기(눈 두 개, 입): 눈동자가 따라오고 입이 커져요
  setFace(m) { const e = (m.eyes || []).map(q => [q[0], q[1], Math.max(.02, q[2] * .74), Math.max(.02, q[3] * .74)]); this.eyes = [e[0] || OFF[0], e[1] || OFF[1]]; if (m.mouth) { this.mo = [m.mouth[0], m.mouth[1], m.mouth[2] * .56, m.mouth[3] * .58]; this.moK = Math.max(0, Math.min(.5, .16 + (m.mouth[3] - .09) * 4.5)); }   // 입이 큰 친구는 조금 덜 다물어요(턱이 딸려 올라오지 않게)
    if (m.fb) this.fb = m.fb;
    if (e[0] && m.mouth) { const L = [...e, this.mo], x0 = Math.min(...L.map(q => q[0] - q[2])), x1 = Math.max(...L.map(q => q[0] + q[2])), y0 = Math.min(...L.map(q => q[1] - q[3])), y1 = Math.max(...L.map(q => q[1] + q[3])); this.fz = { u: (x0 + x1) / 2, v: (y0 + y1) / 2, a: (x1 - x0) / 2, b: (y1 - y0) / 2 }; } }   // 눈과 입을 감싸는 동그라미
  // ---- 거품 덩이가 앉을 자리 ---- 세로줄 u에서 몸이 시작되는 높이(몸이 없는 줄은 1)
  topAt(u) { const I = this.s.inside, x = Math.max(0, Math.min(CG - 1, u * CG - .5)), i = x | 0, t = x - i, g = i => { for (let j = 0; j < CG; j++) if (I[j * CG + i] > .3) return (j + 1 - I[j * CG + i]) / CG; return 1; }; return g(i) * (1 - t) + g(Math.min(CG - 1, i + 1)) * t; }
  // 폭 S인 덩이 q{u,v}가 눈과 입을 가리면 얼굴 둘레로 밀어내요(갈기·수염처럼 둘러져요)
  offFace(q, S) { const F = this.fz; if (!F) return q; const a = F.a + S * .34, b = F.b + S * .34 * (this.ar0 || 1), x = (q.u - F.u) / a, y = (q.v - F.v) / b, d = Math.hypot(x, y); if (d < 1) { const k = 1 / Math.max(.05, d); q.u = F.u + (d < .05 ? 0 : x * k) * a; q.v = F.v + (d < .05 ? 1 : y * k) * b; } return q; }
  // 덩이가 몸에 닿아 있는지(닿지 않은 덩이는 옆 덩이에 붙어 있어야 해요)
  onBody(q) { const I = this.s.inside, r = q.S * .34, ar = this.ar0 || 1; for (let i = 0; i < 5; i++) { const x = (q.u + (i === 1 ? r : i === 2 ? -r : 0)) * CG | 0, y = (q.v + (i === 3 ? r * ar : i === 4 ? -r * ar : 0)) * CG | 0; if (x >= 0 && y >= 0 && x < CG && y < CG && I[y * CG + x] > .4) return true; } return false; }
  // 문지른 자리에 덩이를 놓을 곳: 머리는 윗선에 붙여 둥근 모자처럼 층층이, 얼굴은 비켜서, 몸 밖이면 없음. L은 이미 얹힌 덩이들
  sudSpot(u, v, S, L) {
    if (!this.s.inside) return null; const q = { u, v }, r = () => (Math.random() - .5); let t = this.topAt(u); if (v < Math.max(.26, t + .08)) { for (let i = 0; i < 9 && t > .36; i++) { u += (.5 - u) * .28; t = this.topAt(u); }
      // 손 둘레에서 가장 낮은 자리부터 메워서 둥근 언덕이 되게(국수 가락처럼 한 줄로 솟지 않게)
      let bs = -9; for (let i = -3; i < 4; i++) { const x = u + i * .07 + r() * .04, T = x > .04 && x < .96 ? this.topAt(x) : 1; if (T > .42) continue; let h = -.06; for (const o of L) if (Math.abs(o.u - x) < .085) h = Math.max(h, T - o.v); h += .040 + r() * .016; const s = T - h - Math.abs(x - u) * .30; if (s > bs && h < .25 * (1 - ((x - .5) / .47) ** 2)) { bs = s; q.u = x; q.v = T - h; } } return bs > -9 ? this.offFace(q, S) : null; }
    q.u += r() * .08; q.v += r() * .07; this.offFace(q, S); const k = Math.max(0, Math.min(CG - 1, q.v * CG | 0)) * CG + Math.max(0, Math.min(CG - 1, q.u * CG | 0)); return this.s.inside[k] < .3 ? null : q;
  }
  // 저절로 마르기·꺼지기(거품·물기·눈). 정해진 양만큼 빼서 끝까지 깨끗이 없어져요. 물감·진흙은 문질러야만 지워져요
  fade(what, a) {
    if (!this.paint || what === 'paint') return; const g = this.cov[what]; this.fq[what] = (this.fq[what] || 0) + a * 255; const q = this.fq[what] | 0; if (q < 1) return; this.fq[what] -= q;
    let any = false; for (let i = 0; i < g.length; i++) if (g[i] > 0) { any = true; g[i] = Math.max(0, g[i] - q / 255); } if (!any && !(this.dirt[what] > 0)) { this.on[what] = 0; return; } this.dirt[what] = any ? 260 : this.dirt[what] - q;
    const gl = R.gl, c = q / 255 + 1e-4; R.into(this.aux, 1, 1); gl.colorMask(what === 'foam', what === 'wet', what === 'snow', false); gl.blendEquation(gl.FUNC_REVERSE_SUBTRACT); gl.blendFunc(gl.ONE, gl.ONE); R.rect(0, 0, 1, 1, col(c, c, c, 1)); R.out(); gl.blendEquation(gl.FUNC_ADD); gl.colorMask(true, true, true, true); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  // 온몸의 때를 조금씩 옅게(얼마 안 남았을 때 마지막 얼룩을 찾아다니지 않게)
  thin(a) { if (!this.paint) return; const gl = R.gl, g = this.cov.mud; for (let i = 0; i < g.length; i++) g[i] *= 1 - a; R.into(this.paint, 1, 1); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); R.rect(0, 0, 1, 1, col(1, 1, 1, a)); R.out(); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
  // 거의 다 지워졌을 때 남은 얼룩을 스르륵 없애기
  vanish() { if (this.paint) this.melting = true; }
  tick(dt) { if (!this.melting) return; this.melt = Math.min(1, this.melt + dt * 2.2); if (this.melt >= 1) { this.melting = false; this.melt = 0; if (this.paint) { R.into(this.paint, 1, 1, [0, 0, 0, 0]); R.out(); this.blank = true; } this.cov.mud.fill(0); } }
  // 묻은 것을 작은 글자로 저장하고 되살리기(칸마다 얼마나 묻었는지만)
  save() { const o = {}; for (const k in this.cov) { let s = '', n = 0; for (const v of this.cov[k]) { const q = Math.min(35, Math.round(v * 35)); n += q; s += q.toString(36); } if (n > 6) o[k] = s; } if (this.lastC) o.c = this.lastC; return o; }
  load(o, k = 1) { if (!o) return; for (const n of ['mud', 'foam', 'wet', 'snow']) { const s = o[n]; if (typeof s !== 'string' || s.length !== CG * CG) continue; for (let i = 0; i < s.length; i++) { const v = parseInt(s[i], 36) / 35 * k; if (v > .10) this.put(n === 'mud' ? 'paint' : n, (i % CG + .5 + (Math.random() - .5) * .7) / CG, ((i / CG | 0) + .5 + (Math.random() - .5) * .7) / CG, .078 + Math.random() * .03, Math.min(1, v * (n === 'mud' ? .72 : .62)), o.c || undefined); } } }
  clear() { if (!this.paint) return; for (const T of [this.paint, this.aux]) { R.into(T, 1, 1, [0, 0, 0, 0]); R.out(); } this.blank = true; for (const k in this.cov) this.cov[k].fill(0); }
  count(k, u, v, r, a, ar, s) { const g = this.cov[k], I = this.s.inside; let d = 0; for (let j = 0; j < CG; j++) for (let i = 0; i < CG; i++) { const x = ((i + .5) / CG - u) / r, y = ((j + .5) / CG - v) / (r * ar), q = x * x + y * y; if (q > 1) continue; const f = (.5 + .5 * Math.cos(Math.PI * Math.sqrt(q))) * a, n = j * CG + i, o = g[n]; g[n] = s > 0 ? Math.min(1, k === 'mud' ? o + f * (1 - o) : o + f) : o * (1 - f); if (g[n] < .02) g[n] = 0; d += Math.abs(g[n] - o) * I[n]; } return d / (I.sum || 1); }
  // 몸에서 얼마나 덮였는지 0~1
  much(k) { const g = this.cov[k], I = this.s.inside; if (!I || !this.paint) return 0; let s = 0; for (let i = 0; i < g.length; i++) s += g[i] * I[i]; return s / (I.sum || 1); }
  draw(body, L) {
    const s = this.s; if (!s.ready) return; const gl = R.gl, on = this.on, clean = !(this.wetAll > 0) && (!this.paint || this.blank && !on.foam && !on.wet && !on.snow), G = clean ? PC : P;
    // 화면 밖이면 안 그려요(그물점의 둘레에 넉넉히 여유). 그리기를 덮어쓴 친구(눈꺼풀·기린 목)는 이어서 제 것을 더 그리니까 그대로 둬요
    { const X = body.x, Y = body.y, V = R.view; let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let k = 0; k < N; k++) { const x = X[k], y = Y[k]; if (x < a) a = x; if (x > b) b = x; if (y < c) c = y; if (y > d) d = y; } const mx = (b - a) * .06 + 4, my = (d - c) * .06 + 4; if (this.draw === Skin.prototype.draw && ((Math.abs((a + b) / 2 - V[0]) - (b - a) / 2 - mx) * Math.abs(V[2]) > 1 || (Math.abs((c + d) / 2 - V[1]) - (d - c) / 2 - my) * Math.abs(V[3]) > 1)) return; }
    R.flush(); refine(body, posBuf); const q = RING[vi], w = this.f.nap ? s.webN : s.web; vi = (vi + 1) % RING.length; gl.useProgram(G.p); gl.bindVertexArray(q.vao); if (q.ib !== w.ib) { q.ib = w.ib; gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, w.ib); } gl.bindBuffer(gl.ARRAY_BUFFER, q.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, posBuf);
    if (!clean) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, (this.paint || R.clear || (R.clear = R.fromPixels(new Uint8Array(4), 1, 1))).id); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, (this.aux || R.clear).id); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, cellTex.id); }
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D_ARRAY, s.a); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D_ARRAY, s.n); gl.activeTexture(gl.TEXTURE0);
    const f = this.f, op = f.nap ? 0 : 1, ey = op * (1 - f.blink), u = UB, P4 = (k, a) => { u[k] = a[0]; u[k + 1] = a[1]; u[k + 2] = a[2]; u[k + 3] = a[3]; };
    u[0] = f.blink * op; u[1] = f.big * op; u[2] = op ? Math.max(f.mouth, (this.moK || 0) * (1 - .55 * f.shut)) : 1; u[3] = f.nap; u[4] = L.x; u[5] = L.y; u[6] = L.spec; u[7] = L.rim; P4(8, this.tint); u[12] = this.alpha; u[13] = this.flash; u[14] = this.melt; u[15] = this.wetAll; P4(16, this.belly); P4(20, this.eyes[0]); P4(24, this.eyes[1]); P4(28, this.mo); P4(32, this.fb);
    u[36] = L.r; u[37] = L.g; u[38] = L.b; u[39] = body.a || 0; u[40] = this.look[0] * ey; u[41] = this.look[1] * ey; u[42] = this.pk[0]; u[43] = this.pk[1]; u[44] = on.foam; u[45] = on.wet + this.wetAll; u[46] = this.ar0 || this.ar || 1; u[47] = f.side * op;
    gl.uniform4fv(G.u.uV, R.view); gl.uniform4fv(G.u.U, u); gl.drawElements(gl.TRIANGLES, w.n, gl.UNSIGNED_SHORT, 0); R.calls++; R.cur = null;
  }
}

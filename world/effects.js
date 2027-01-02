// 먹으면 몸이 바뀌는 효과 열세 가지와, 서로 만났을 때 저절로 벌어지는 일들
//  applyEffect(친구, 이름, 세기=1)      이름: fire ice gas big small float sticky glow color jelly pop seeds beard
//  breath(친구, 종류, 손가락, 세기=1)   입에서 뿜기(fire ice seeds pop). 손이 움직이는 쪽으로 나가요. 뿜는 동안 매 장면 부르기
//  prepare() 미리 준비 · freeze(물건) 얼음에 가두기 · warm(물, 더하기) 물 온도(뜨거우면 보글보글, 차면 얼음판) · ignite(친구) 불꽃 로켓
//  알림(W.on): effect(친구,이름,세기) breath(종류,x,y,dx,dy,친구,세기) roast(옥수수,친구) iced·melted(물건) frozen(물,켜짐) stuck(물건,친구) seed(맞은 친구,쏜 친구) marble(구슬) eat(친구,'popcorn')
//  하나씩 짝지어 만들지 않고 성질끼리(뜨겁다·차갑다·끈끈하다·가볍다·말랑하다) 만나는 규칙만 적어서, 조합은 저절로 나와요.
//  그리기와 손짓은 f.pow(재주)를 얇게 감싼 '겉옷' 하나로 모아 걸고, 남은 효과가 없으면 원래대로 풀어요.
import { W, Thing, Item, clamp, lerp, rnd, pick, chance, smooth, G } from './core/world.js';
import { FX, K } from './core/fx.js';
import { S } from './core/sound.js';
import { V } from './core/voice.js';
import { Glass } from './core/glass.js';
import { col } from './core/gl.js';
import { refine, GX, GY, GN } from './core/soft.js';
import { Bubble } from './items.js';
import { crunch } from './foods.js';
import { quiet } from './core/friend.js';

const TAU = Math.PI * 2, A = {}, B = {}, C3 = [1, 1, 1], WHITE = [1, 1, 1], ICY = [.80, .94, 1], AMBER = [1, .74, .18];
const has = (f, n) => f.eff.has(n), zz = f => f.mode === 'held' || f.z > 2000 ? 2 : 1;                     // zz: 들고 있으면 알갱이도 맨 앞에
const loose = f => f.mode === 'free' && !f.slot && !f.glass && !f.hide && !f.inBub && !f.dead;               // 바닥에서 혼자 노는 중
const to = (v, t, d) => v < t ? Math.min(t, v + d) : Math.max(t, v - d);                                      // 목표로 곧게 다가가기
const hue = (h, o = [0, 0, 0]) => { for (let i = 0; i < 3; i++) { const p = clamp(Math.abs((((h + (i === 1 ? .667 : i ? .333 : 0)) % 1 + 1) % 1) * 6 - 3) - 1, 0, 1); o[i] = .26 + .74 * p * p * (3 - 2 * p); } return o; };
const say = (L, again = 80) => V.say(L, { pri: 0, again });
const puff = (x, y, vx, vy, s0, s1, life, c = WHITE, a = .8, z = 1) => FX.add({ k: K.puff, x, y, vx, vy, dr: 1.7, s0, s1, life, c, a, fin: .06, fout: .7, vr: rnd(-1, 1), rot: rnd(6), z });
const around = (f, r, fn) => { for (const g of W.friends) if (g !== f && !g.hide && !g.glass && g.mode !== 'sleep' && Math.abs(g.s.cx - f.s.cx) < r && Math.abs(g.s.cy - f.s.cy) < r) fn(g); };
const step = (f, e, d) => { if (e.lx === undefined || f.mode !== 'free' || f.slot || f.air > .1) { e.lx = f.s.cx; return false; } if (Math.abs(f.s.cx - e.lx) < d) return false; e.lx = f.s.cx; return true; };
// 옆 친구들이 "우와" 하고 바라봐요
const gaze = (f, r = 560, big) => around(f, r, g => { if (g.lookAt || g.held) return; g.lookAt = f; W.after(rnd(.05, .3), () => { g.gape(.7, 1.5); g.s.squash(-170); if (big && loose(g) && !g.air) g.hop(0, .9); }, g); W.after(rnd(1.7, 2.5), () => { if (g.lookAt === f) g.lookAt = null; }, g); });
const untint = (f, dt) => { const t = f.skin.tint; if (!(f.chg > 0) && t[3] > 0) t[3] = Math.max(0, t[3] - dt * 1.5); };   // 엔진은 불·얼음 동안 물든 몸을 안 돌려놔서 대신 해요
// 손에서 놓아주기(제 힘으로 날아갈 때)
const letGo = f => { let n = 0; for (const p of [...W.ptr.values()]) if (p.thing === f) { n++; f.s.drop(p.id); p.thing = null; if (f.look === p) f.look = null; } if (!n && !f.ptr) return; if (f.ptr) f.s.drop(f.ptr.id); f.ptr = null; f.s.press = 0; f.chg = 0; if (f.mode === 'held') f.mode = 'free'; };

// ================= 겉옷 그리기 =================
// 친구 그림과 똑같이 말랑거리는 그물 위에 한 겹 더: 불기운·서리·꿀·빛·무지개·솜사탕·젤리·배 속 가스
const VS = `#version 300 es
layout(location=0) in vec2 aP; layout(location=1) in vec2 aT; uniform vec4 uV; out vec2 vT;
void main(){ vT=aT; gl_Position=vec4((aP-uV.xy)*uV.zw,0.,1.); }`;
const FS = `#version 300 es
precision highp float; precision mediump sampler2DArray;
in vec2 vT; out vec4 o; uniform sampler2DArray uA,uNm; uniform sampler2D uN,uBt; uniform float uT,uAr,uAl,uSd,uBa;
uniform vec4 uF,uMo,uFb,uAh,uBd,uFi,uIc,uHo,uGl,uCo,uEt; uniform vec2 uBe; uniform vec4 uTr[6];
// uFi 불(켜짐,높이,맥박,검댕) uIc 얼음(세기,높이,서리,0) uHo 꿀(켜짐,아래끝,위끝,하얀 떡) uGl 빛(세기,u,v,노란 치즈) uCo 색(켜짐,번짐,빠짐,돌기) uEt 솜사탕,젤리,가스,출렁
vec4 O=vec4(0.);
void lay(vec3 c,float a){ a=clamp(a,0.,1.); O=vec4(c*a,a)+O*(1.-a); }
vec3 hue(float h){ vec3 p=clamp(abs(fract(h+vec3(0.,.667,.333))*6.-3.)-1.,0.,1.); return mix(vec3(1.),p*p*(3.-2.*p),.70); }
float smin(float a,float b,float k){ float h=clamp(.5+.5*(b-a)/k,0.,1.); return mix(b,a,h)-k*h*(1.-h); }
// 꿀 끝자락: 물결치는 막 + 길이가 저마다 다른 둥근 방울
float drops(vec2 q,float e){ float s=q.y-e-.018*sin(q.x*13.+uSd*20.); for(int i=0;i<2;i++){ float k=i==0?4.6:6.3,c=q.x*k+uSd*(3.+5.*float(i)),n=floor(c),h=fract(sin(n*7.13+uSd*31.+float(i))*43.7),x=(fract(c)-.5)/k; s=smin(s,length(vec2(x,max(0.,q.y-e-(.05+.24*h)*min(1.,e*1.7))))-(.030+.016*h),.06); } return s; }
void main(){
  // 눈·입은 살갗 그림과 똑같이 움직여요: 감은 눈꺼풀까지 물들고, 눈동자와 입 속은 비켜 가요
  vec2 q0=vT,mv=vT-uMo.xy; float mr=uMo.w*2.,ay=abs(mv.y),mk=mix(1.,uF.z,1.-smoothstep(.95,1.8,abs(mv.x)/uMo.z)),mh=uMo.w*mk; if(ay<mr) q0.y=uMo.y+sign(mv.y)*(ay<mh?ay/mk:uMo.w+(ay-mh)*(mr-uMo.w)/(mr-mh));
  vec4 b=texture(uA,vec3(q0,uF.w)); if(b.a<.02) discard; vec2 fv=(vT-uFb.xy)*uFb.zw; vec4 e=texture(uNm,vec3(fv,0.))*uF.x; b=e+b*(1.-e.a); float lid=e.a; e=texture(uNm,vec3(fv,1.))*uF.y; b=e+b*(1.-e.a); lid=max(lid,e.a); vec3 c=b.rgb/b.a; float lum=dot(c,vec3(.34,.5,.16));
  vec4 nh=texture(uNm,vec3(vT,2.+uF.w)); vec2 n=nh.rg*2.-1.; float z=sqrt(max(0.,1.-dot(n,n))),ml=length((q0-uMo.xy)/uMo.zw),im=(1.-smoothstep(1.1,1.6,ml)),ah=uF.y*(1.-smoothstep(1.,1.16,length((vT-uAh.xy)/uAh.zw))),face=max(smoothstep(mix(.52,.28,im),mix(.93,.68,im),texture(uNm,vec3(q0,2.+uF.w)).b)*(1.-lid),ah);
  // 가리개가 조금 넓어서 새어 나온 살갗은 빛깔로 가려내요: 파랗고 푸른 곳, 그리고 입 밖의 밝고 진한 곳(눈은 희거나 어둡고, 입 속은 붉어요)
  float hi=max(c.r,max(c.g,c.b)); face*=1.-max(smoothstep(.04,.14,max(c.g,c.b)-c.r)*smoothstep(mix(.50,.38,im),mix(.62,.50,im),lum),smoothstep(.85,1.1,ml)*(1.-ah)*smoothstep(.18,.34,hi-min(c.r,min(c.g,c.b)))*smoothstep(.55,.70,lum)); float keep=1.-face,rim=pow(1.-z,1.5);
  vec2 q=vec2(vT.x*uAr,vT.y); vec4 N=texture(uN,q*.85+uSd),M=texture(uN,q*2.1+uSd*3.); float ns=N.r-.5;
  if(uEt.x>.003){ float s=smoothstep(.26,.74,N.r+(vT.x-.5)*.55+.10*sin(uT*.9+vT.y*8.)); lay(mix(vec3(1.,.66,.84),vec3(.56,.80,1.),s)*(.66+.46*lum),uEt.x*(.86-.82*face)); float fz=smoothstep(.30,.95,rim*1.1+M.a*.55-.12); lay(mix(vec3(1.,.88,.95),vec3(.88,.96,1.),s),fz*uEt.x*.8*(1.-.92*face)); }
  float cv=0.; vec3 rc=vec3(0.);
  if(uCo.x>.003){ float h=uCo.w+vT.y*.62+vT.x*.24+ns*.34,bz=vT.y*5.+ns*.7,gl=0.; h=mix(h,uCo.w+(floor(bz)+smoothstep(.40,.60,fract(bz)))*.17,uHo.w*min(1.,uHo.x)); for(int i=0;i<6;i++){ vec2 d=(vT-uTr[i].xy)*vec2(uAr,1.); float w=exp(-dot(d,d)/.020)*uTr[i].w; h+=uTr[i].z*w; gl=max(gl,w); } vec2 d=(vT-vec2(.5,.72))*vec2(uAr,1.); float r=length(d)+ns*.14,e=(1.-smoothstep(uCo.y-.10,uCo.y,r))*smoothstep(uCo.z-.05,uCo.z+.05,vT.y+ns*.12); rc=hue(h)*(.40+.80*lum); lay(rc,e*(.86-.80*face)); cv=e; O.rgb+=vec3(1.)*(gl*.16+exp(-(((r-uCo.y)/.05)*((r-uCo.y)/.05)))*.35)*keep; }
  if(uEt.y>.003){ float w=sin(vT.y*24.-uT*19.+ns*3.)*uEt.w; float ch=uGl.w; lay(mix(mix(vec3(1.,.16,.33),vec3(1.,.74,.08),ch)*(.36+.82*lum),rc*1.06,.88*cv),uEt.y*(.68+.20*ch-(.64+.18*ch)*face)); O.rgb+=mix(vec3(1.,.40,.48),vec3(1.,.72,.20),ch)*smoothstep(.30,1.,vT.y+w*.06)*uEt.y*.24*keep; if(ch>.01){ float o=texture(uN,q*.72+uSd*2.).b,r=.62+ns*.45; lay(mix(vec3(.94,.58,.05)*(.44+.66*lum),rc*.70,cv),smoothstep(r-.03,r+.04,o)*uEt.y*ch*(.82-.82*face)); O.rgb+=vec3(1.,.88,.45)*smoothstep(r-.12,r-.05,o)*(1.-smoothstep(r-.04,r,o))*.30*uEt.y*ch*keep; } else O.rgb+=vec3(1.,.62,.70)*smoothstep(.55,.95,N.b)*.16*uEt.y*keep; }
  if(uEt.z>.003){ vec2 d=(vT-uBe)*vec2(uAr,1.),vq=q*1.75+vec2(sin(uT*1.3)*.02,uT*.22); float g=exp(-dot(d,d)/.026)*uEt.z,cb=texture(uN,vq).b,bb=smoothstep(.42,.50,cb)*(.55+.8*(1.-smoothstep(.48,.66,cb)))+1.5*smoothstep(.74,.84,texture(uN,vq+vec2(.022,.030)).b)*smoothstep(.5,.6,cb); lay(vec3(.52,.82,.18)*(.44+.68*lum),g*.74*(1.-.95*face)); O.rgb+=vec3(.55,.74,.34)*bb*g*.30*keep; }
  if(uFi.x>.003){ float h=1.-vT.y,L=uFi.y+ns*.16,f=(1.-smoothstep(L-.08,L+.05,h)); lay(mix(mix(vec3(1.,.42,.10),vec3(1.,.16,.12),h)*(.26+.98*lum),rc,.70*cv),f*(.80-.76*face)); O.rgb+=vec3(1.,.66,.18)*(exp(-(((h-L)/.040)*((h-L)/.040)))*.75+rim*f*(.34+.30*uFi.z))*keep; }
  if(uFi.w>.003){ float k=(1.-smoothstep(.34,.66,vT.y+ns*.7))*(.16+.84*smoothstep(.44,.58,M.r+ns*.35)); lay(vec3(.33,.28,.29)*(.55+.62*lum),k*uFi.w*.80*(1.-.97*face)); }
  if(uIc.x>.003){ float L=uIc.y+ns*.20,f=(1.-smoothstep(L-.05,L+.05,vT.y))*uIc.x; lay(mix(vec3(.42,.76,1.)*(.56+.58*lum),mix(rc,vec3(.84,.94,1.),.26),.72*cv),f*(.84-.80*face)); float cr=(1.-smoothstep(.015,.06,N.g))*.62; float fr=smoothstep(.60,.86,rim*1.05+ns*.8+(.34-vT.y)*.25+M.a*.30)*uIc.z; lay(vec3(.93,.985,1.),clamp(fr*.92+cr*.42*uIc.z,0.,1.)*f*(1.-.94*face)); O.rgb+=vec3(.75,.92,1.)*pow(max(0.,1.-length(n-vec2(-.36,-.46))*1.1),5.)*.55*f*keep; O.rgb+=vec3(1.)*max(0.,sin(uT*2.4+N.r*44.))*smoothstep(.80,.95,M.b)*.85*f*keep; }
  if(uHo.x>.003){ float d=-drops(q,uHo.y),f=smoothstep(-.004,.010,d)*smoothstep(uHo.z-.03,uHo.z+.03,vT.y+(M.r-.5)*.16),th=smoothstep(0.,.11,d); lay(mix(mix(mix(vec3(.90,.46,.02),vec3(1.,.75,.15),th*.75+ns*.6),mix(vec3(.93,.60,.64),vec3(1.,.95,.93),th*.85+ns*.4),uHo.w)*(mix(.44,.74,uHo.w)+mix(.72,.38,uHo.w)*lum),mix(rc*1.05,vec3(1.,.97,.97)*(.76+.28*lum),.46*uHo.w),.86*cv),f*(.90+ns*.2*(1.-uIc.x)+.08*uIc.x-.84*face)*(1.-.30*uEt.y*(1.-cv))); vec2 g=n+vec2(M.r-.5,N.r-.5)*.55; O.rgb+=vec3(1.,.96,.80)*pow(max(0.,1.-length(g-vec2(-.34,-.44))*1.12),6.)*f*.95*keep; O.rgb+=mix(vec3(1.,.82,.36),vec3(1.,.90,.92),uHo.w)*exp(-(((d-.034)/.016)*((d-.034)/.016)))*.42*f*keep; }
  if(uEt.y>.003){ vec2 g=n+vec2(sin(vT.y*24.-uT*19.),0.)*uEt.w*.4; O.rgb+=vec3(1.)*(pow(max(0.,1.-length(g-vec2(-.40,-.50))*1.15),5.)+pow(max(0.,1.-length(g-vec2(.52,.40))*1.5),5.)*.5)*uEt.y*.95*(1.-.85*face); }
  if(uGl.x>.003){ vec2 d=(vT-uGl.yz)*vec2(uAr,1.); lay(vec3(1.,.77,.22)*(.20+.88*lum),uGl.x*(.62-.58*face)*(1.-.94*min(1.,max(max(uCo.x,uHo.w*uHo.x*.9),max(uEt.x*1.1,uIc.x))))); O.rgb+=(vec3(1.,.66,.18)*exp(-dot(d,d)/.075)*.15+vec3(1.,.86,.46)*(.02+rim*.60))*uGl.x*(1.-.80*face); O.rgb+=vec3(1.,.95,.7)*max(0.,sin(uT*3.2+N.r*44.))*smoothstep(.78,.94,M.b)*uGl.x*.9*keep; }
  // 우유 수염: 살갗에 붙어 함께 말랑거리고, 눈은 언제나 수염 앞에 보여요
  if(uBd.z>.001){ vec2 p=(vT-uBd.xy)/uBd.zw+.5,s=p-vec2(0.,.05); float ey=(1.-smoothstep(.76,.93,nh.b))*uBa; if(all(lessThan(abs(s-.5),vec2(.5)))){ float a=texture(uBt,s).a*.26*ey; O=vec4(vec3(.20,.26,.38)*a,a)+O*(1.-a); } if(all(lessThan(abs(p-.5),vec2(.5)))){ vec4 t=texture(uBt,p)*ey; O=t+O*(1.-t.a); } }
  o=O*(b.a*uAl);
}`;
// 입에서 나오는 불길·입김: 굽은 선에서 얼마나 떨어졌는지로 모양을 만들고, 흐르는 무늬로 층층이. 매끈한 장난감 불꽃처럼 노랑·주황·다홍
const JVS = `#version 300 es
layout(location=0) in vec4 aP; uniform vec4 uV; out vec2 vT;
void main(){ vT=aP.zw; gl_Position=vec4((aP.xy-uV.xy)*uV.zw,0.,1.); }`;
const JFS = `#version 300 es
precision highp float; in vec2 vT; out vec4 o; uniform sampler2D uN; uniform vec4 uJ,uB; uniform vec2 uL; uniform float uT;
// uJ 종류(0 불,1 입김) 세기 씨 뿌리굵기, uB 굽은 선(가운데 끄는 점, 끝), uL 길이와 반폭(px). 동글동글한 덩이 무늬가 앞으로 흘러가요
void main(){
  float u=0.,bd=1e9,s=uJ.z; vec2 E=2.*uB.zw-4.*uB.xy,X,D; for(int i=0;i<6;i++){ float q=float(i)*.2; X=(2.*(1.-q)*q)*uB.xy+q*q*uB.zw-vT; float d=dot(X,X); if(d<bd){ bd=d; u=q; } }
  for(int i=0;i<3;i++){ X=(2.*(1.-u)*u)*uB.xy+u*u*uB.zw-vT; D=2.*(1.-2.*u)*uB.xy+2.*u*uB.zw; u=clamp(u-dot(X,D)/max(1.,dot(D,D)+dot(X,E)),0.,1.); }
  X=vT-(2.*(1.-u)*u)*uB.xy-u*u*uB.zw; D=2.*(1.-2.*u)*uB.xy+2.*u*uB.zw; float y=length(X)*sign(D.x*X.y-D.y*X.x); vec2 p=vec2(u*uL.x,y),q=vec2(p.x*.0017+p.y*.0010-uT*1.35,p.y*.0021-p.x*.0006+s); float wv=texture(uN,vec2(p.x*.0011-uT*.6,s*3.)).r-.5,v=y/uL.y+wv*.7*u,a=abs(v),m=texture(uN,q*2.1+s).r-.5;
  if(uJ.x<.5){
    float b=texture(uN,q).b,r=u/clamp(.80+.24*b+m*.28,.5,1.),w=r<.60?mix(uJ.w,.90,pow(r/.60,.80)):.90*sqrt(max(0.,1.-(((r-.60)/.40)*((r-.60)/.40)))),e=1.-a/max(.001,w*(.60+.62*b*(.4+.6*u)+m*.55*(.2+u))),k=fwidth(e)*1.3; if(e<=0.) discard; float h=e-.30*smoothstep(.45,1.,u);
    vec3 c=vec3(1.,.40,.13); c=mix(c,vec3(1.,.62,.14),smoothstep(.17,.17+k,e)); c=mix(c,vec3(1.,.81,.21),smoothstep(.38,.38+k,h)); c=mix(c,vec3(1.,.95,.62),smoothstep(.62,.62+k,h));
    if(uJ.x>.1){ const vec3 P[6]=vec3[6](vec3(1.,.38,.46),vec3(1.,.62,.26),vec3(1.,.87,.32),vec3(.50,.87,.46),vec3(.40,.78,1.),vec3(.80,.62,1.)); float z=clamp(e*1.06-.10*smoothstep(.5,1.,u),0.,.999)*6.; int n=int(z); c=mix(P[max(n-1,0)],P[n],smoothstep(0.,max(1e-4,fwidth(e)*9.),fract(z))); }
    c+=vec3(.9,.75,.4)*(exp(-(((e-.22)/.045)*((e-.22)/.045)))*.24+exp(-(((h-.43)/.045)*((h-.43)/.045)))*.22)*(1.-smoothstep(-.3,.3,v)); o=vec4(min(c,1.),1.)*smoothstep(0.,k,e)*uJ.y;
  } else {
    float b=texture(uN,q*.9).b,w=mix(uJ.w,1.,pow(u,.75)),e=1.-a/max(.001,w*(.62+.55*b+m*.5)); if(e<=0.) discard; float A=smoothstep(0.,.42,e)*(1.-smoothstep(.45,1.,u))*.96;
    vec3 c=mix(vec3(.60,.85,1.),vec3(1.),smoothstep(.05,.50,e*.6+b*.55)); o=vec4(c,1.)*A*uJ.y;
  }
}`;
// 꿀 빛깔: 가장자리는 짙고 왼쪽 위에 반짝임(d 겉에서 잰 거리, w 두께). uM 1이면 하얀 떡
const HNY = `uniform float uM; vec4 honey(float d,float w){ float k=fwidth(d),e=clamp(-d/w,0.,1.),a=(1.-smoothstep(-k,k,d)); vec2 g=vec2(dFdx(d),-dFdy(d))/max(k*.72,1e-4); vec3 c=mix(mix(vec3(.88,.45,.03),vec3(1.,.76,.17),e*.85+.15),mix(vec3(.90,.62,.65),vec3(1.,.95,.94),e*.85+.15),uM); c+=vec3(1.,.95,.78)*smoothstep(.70,.98,dot(g,vec2(-.50,-.86)))*smoothstep(.10,.40,e)*(1.-smoothstep(.55,.95,e))*.85+vec3(1.,.8,.35)*smoothstep(.6,1.,dot(g,vec2(.5,.86)))*(1.-smoothstep(.5,.95,e))*.22; return vec4(min(c,1.),1.)*a; }`;
// 늘어난 꿀 실: 양 끝은 넓고 가운데는 가늘게. uJ 끊김(0~1)·세기·끝 굵기·가운데 굵기, uB 굽은 선(가운데 끄는 점, 끝)
const TFS = `#version 300 es
precision highp float; in vec2 vT; out vec4 o; uniform vec4 uJ,uB; ${HNY}
void main(){
  float u=0.,bd=1e9,l=.5*(1.-uJ.x); vec2 E=2.*uB.zw-4.*uB.xy,X,D; for(int i=0;i<9;i++){ float q=float(i)*.125; X=(2.*(1.-q)*q)*uB.xy+q*q*uB.zw-vT; float d=dot(X,X); if(d<bd){ bd=d; u=q; } }
  for(int i=0;i<3;i++){ X=(2.*(1.-u)*u)*uB.xy+u*u*uB.zw-vT; D=2.*(1.-2.*u)*uB.xy+2.*u*uB.zw; u=clamp(u-dot(X,D)/max(1.,dot(D,D)+dot(X,E)),0.,1.); }
  if(uJ.x>0.) u=u<.5?min(u,l):max(u,1.-l); X=vT-(2.*(1.-u)*u)*uB.xy-u*u*uB.zw; float t=abs(2.*u-1.),w=mix(uJ.w,uJ.z,t*t*t),d=length(X)-w; if(d>2.) discard; o=honey(d,w*1.1)*uJ.y;
}`;
// 벽·천장에 묻은 꿀: 퍼진 덩이에서 길이가 저마다 다른 방울 다섯 줄이 흘러내려요. uJ 씨·세기, uL 반지름·흘러내린 길이
const WFS = `#version 300 es
precision highp float; in vec2 vT; out vec4 o; uniform sampler2D uN; uniform vec4 uJ; uniform vec2 uL; ${HNY}
float smin(float a,float b,float k){ float h=clamp(.5+.5*(b-a)/k,0.,1.); return mix(b,a,h)-k*h*(1.-h); }
void main(){
  vec2 p=vT/uL.x; float h=uL.y/uL.x,d=length(p*vec2(1.,1.5))-.84-(texture(uN,p*.10+uJ.x).r-.5)*.5;
  for(int i=0;i<5;i++){ float q=float(i)-2.,r=fract(sin(q*12.9+uJ.x*71.)*43.7),x=q*.34+(r-.5)*.14,L=(h+.42)*(1.-.17*abs(q))*(.62+.38*fract(r*7.3)),y=clamp(p.y,0.,L),t=y/max(.01,L); d=smin(d,length(p-vec2(x,y))-mix(.10,.085+.05*fract(r*3.7),t*t),.17); }
  if(d>.05) discard; o=honey(d,.17)*uJ.y;
}`;
let PG = null, PJ = null, PW = null, PH = null, jao, jb, vao, vb, noise, idxN = 0, back = null, top = null, seedT = null; const T = {};
const SX = new Float32Array(49), SY = new Float32Array(49), PB = new Float32Array(GN * 2), TP = new Float32Array(96), BT = new Float32Array(96), LN = new Float32Array(96);
// 이어 붙는 무늬 한 장: 구름(r) · 갈라진 금(g) · 동글 방울(b) · 고운 가루(a)
function pattern() {
  const N = 128, px = new Uint8Array(N * N * 4), f = new Float32Array(N * N), h = new Float32Array(N * N); let s = 23; const r = () => (s = s * 16807 % 2147483647) / 2147483647, e = t => t * t * (3 - 2 * t);
  const oct = (o, c, a) => { const g = Array.from({ length: c * c }, r), st = N / c; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / st, v = y / st, i = u | 0, j = v | 0, p = e(u - i), q = e(v - j), q0 = j % c * c, q1 = (j + 1) % c * c, i1 = (i + 1) % c; o[y * N + x] += a * lerp(lerp(g[q0 + i], g[q0 + i1], p), lerp(g[q1 + i], g[q1 + i1], p), q); } };
  oct(f, 4, .5); oct(f, 8, .3); oct(f, 16, .2); oct(h, 32, .6); oct(h, 64, .4); const P = Array.from({ length: 34 }, () => [r() * N, r() * N]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let a = 1e9, b = 1e9; for (const p of P) { let dx = Math.abs(x - p[0]), dy = Math.abs(y - p[1]); if (dx > N / 2) dx = N - dx; if (dy > N / 2) dy = N - dy; const d = Math.sqrt(dx * dx + dy * dy); if (d < a) { b = a; a = d; } else if (d < b) b = d; } const k = y * N + x, q = k * 4; px[q] = clamp((f[k] - .5) * 1.7 + .5, 0, 1) * 255; px[q + 1] = clamp((b - a) / 14, 0, 1) * 255; px[q + 2] = clamp(1 - a / 13, 0, 1) * 255; px[q + 3] = h[k] * 255; } return px;
}
function init() {
  if (PG) return; const R = W.R, gl = R.gl; PG = R.prog(VS, FS, ['uV', 'uA', 'uNm', 'uN', 'uBt', 'uF', 'uMo', 'uFb', 'uAh', 'uBd', 'uBa', 'uT', 'uAr', 'uAl', 'uSd', 'uFi', 'uIc', 'uHo', 'uGl', 'uCo', 'uEt', 'uBe', 'uTr']); vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, PB.byteLength, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const uv = new Float32Array(GN * 2), ix = []; for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) { const a = j * GX + i; uv[a * 2] = i / (GX - 1); uv[a * 2 + 1] = j / (GY - 1); if (i < GX - 1 && j < GY - 1) ix.push(a, a + 1, a + GX, a + 1, a + GX + 1, a + GX); } idxN = ix.length;
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW); gl.bindVertexArray(null); noise = R.fromPixels(pattern(), 128, 128, { repeat: true, mip: true });
  for (const [k, n] of [['cheek', 'fc_cheeks'], ['icicle', 'icicles'], ['cube', 'icecube'], ['milk', 'milkbeard'], ['cotton', 'cottoncloud'], ['stink', 'cloud_face'], ['cup', 'cup']]) T[k] = W.tex(n);
  PJ = R.prog(JVS, JFS, ['uV', 'uN', 'uJ', 'uB', 'uL', 'uT']); jao = gl.createVertexArray(); gl.bindVertexArray(jao); jb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, jb); gl.bufferData(gl.ARRAY_BUFFER, JB.byteLength, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
  PH = R.prog(JVS, TFS, ['uV', 'uJ', 'uB', 'uM']); PW = R.prog(JVS, WFS, ['uV', 'uN', 'uJ', 'uL', 'uM']); back = W.add(new Lay(613)); back.draw = drawBack; top = W.add(new Lay(5200)); top.update = dt => { top.x = W.cam.x + W.vw / 2; tickAll(dt); }; top.draw = drawTop; top.over = drawOver;
}
W.on('down', init); export { init as prepare };            // 첫 손길에 미리 준비해 두면 먹일 때 멈칫하지 않아요
class Lay extends Thing { constructor(z) { super({ z, w: 10, h: 10, ghost: true, drag: false }); } hit() { return false; } update() { this.x = W.cam.x + W.vw / 2; } }

function dress(R, c) {
  const f = c.f, sk = f.skin, s = sk.s, gl = R.gl, U = PG.u, b = f.an.b; if (!s.ready) return; R.flush(); refine(f.s, PB); gl.useProgram(PG.p); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, PB);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, noise.id); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D_ARRAY, s.a); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D_ARRAY, s.n); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(U.uN, 1); gl.uniform1i(U.uA, 4); gl.uniform1i(U.uNm, 5); gl.uniform4fv(U.uV, R.view); gl.uniform1f(U.uT, W.t % 1000); gl.uniform1f(U.uAr, sk.ar); gl.uniform1f(U.uAl, sk.alpha); gl.uniform1f(U.uSd, c.seed);
  gl.uniform4f(U.uFi, c.fire, c.fireL, .5 + .5 * Math.sin(W.t * 7), c.soot); gl.uniform4f(U.uIc, c.ice, c.iceL, c.frost, 0); gl.uniform4f(U.uHo, c.honey, c.honL, c.honT, c.mo); gl.uniform4f(U.uGl, c.glow * (.86 + .14 * Math.sin(W.t * 2.6)), b[0], b[1], c.ch); gl.uniform4f(U.uCo, c.color, c.colR, c.colT, c.hue); gl.uniform4f(U.uEt, c.cotton, c.jelly, c.gas, Math.min(1, c.jig)); gl.uniform2f(U.uBe, b[0], b[1]); gl.uniform4fv(U.uTr, c.tr);
  const F = sk.f, op = F.nap ? 0 : 1, m = sk.mo, q = sk.fb, h = f.m.aah, e = f.eff.get('beard'), on = e && e.ink && !f.curled; gl.uniform4f(U.uF, F.blink * op, F.big * op, op ? F.mouth : 1, F.nap); gl.uniform4f(U.uMo, m[0], m[1], m[2], m[3]); gl.uniform4f(U.uFb, q[0], q[1], q[2], q[3]); if (h) gl.uniform4f(U.uAh, h[0], h[1] + h[3] * .03, h[2] * .52, h[3] * .57); else gl.uniform4f(U.uAh, 9, 9, 1, 1);
  gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, on ? e.fb.id : noise.id); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(U.uBt, 6); if (on) { beardBox(f, e); const k = smooth(.15, .55, e.T), z = .7 + .3 * k; gl.uniform4f(U.uBd, e.bu, e.bv, e.bw * z, e.bh * z); gl.uniform1f(U.uBa, k * Math.min(1, e.t * 1.5)); } else gl.uniform4f(U.uBd, 0, 0, 0, 0);
  gl.drawElements(gl.TRIANGLES, idxN, gl.UNSIGNED_SHORT, 0); R.calls++; R.cur = null;
}
// 수염 자리: 윗입술에 얹고, 활짝 웃으면 입술을 따라 들려요
function beardBox(f, e) { const m = f.m, a = f.an, y = m.eyes, s = f.skin, h = m.aah, d = y && y.length > 1 ? Math.abs(y[1][0] - y[0][0]) : .32; e.bw = clamp(d * 1.4, .30, .50); e.bh = e.bw * m.ar * 76 / 160; e.bu = a.m[0]; let v = lerp(a.o[1], a.m[1], .72); if (h) v = lerp(v, h[1] - h[3] * .5, s.f.big * .6); e.bv = v - (s.f.mouth - 1) * s.mo[3] * .5; }

// ================= 겉옷 하나(친구마다) =================
const coats = [], ORDER = ['fire', 'ice', 'gas', 'float', 'sticky', 'seeds', 'pop', 'jelly', 'color', 'glow', 'beard', 'big', 'small', 'rocket'];
const coat = f => f.coat || new Coat(f), JN = 13, JB = new Float32Array(16);
class Coat {
  constructor(f) {
    init(); Object.assign(this, { f, seed: rnd(1), fire: 0, fireL: -.25, soot: 0, ice: 0, iceL: -.2, frost: 1, honey: 0, honL: 0, honT: -.3, mo: 0, ch: 0, glow: 0, color: 0, colR: 0, colT: -.3, hue: rnd(1), cotton: 0, jelly: 0, gas: 0, belly: 0, bellyV: 0, bellyTo: 0, cheek: 0, cheekTo: 0, jig: 0, shiver: 0, puff: 0, puffTo: 0, ax: 1, ay: 0, cx: 0, cy: 0, tx: 0, ty: 0, jk: null, jt: 0, jw: 0, jp: 0, hn: 0, foot: false, tl: 0, ln: 0, hitT: 0, gapT: 0, st: [], icl: 0, hp: 5, ti: 0, str: 0, sw: 0, sb: 0, lean: 0, an: null });
    this.tr = new Float32Array(24); this.hist = new Float32Array(100); this.bump = new Float32Array(9); this.nx = new Float32Array(JN); this.ny = new Float32Array(JN); f.coat = this; coats.push(this); this.hook();
  }
  // 재주를 감싸기: 효과가 먼저 대답하고, 대답이 없으면 원래 재주로 넘겨요
  hook() {
    const c = this, f = this.f, o = this.o = f.pow, w = this.w = Object.create(o); w.tap = (f, z, p, n) => c.ask('tap', z, p, n) || !!(o.tap && o.tap(f, z, p, n)); w.hold = (f, z, p) => c.ask('hold', z, p) || !!(o.hold && o.hold(f, z, p));
    w.rub = (f, u, v, l, p, t) => c.ask('rub', u, v, l, p, t) || !!(o.rub && o.rub(f, u, v, l, p, t)); w.land = (f, v) => c.ask('land', v) || !!(o.land && o.land(f, v)); w.thrown = (f, p) => c.ask('thrown', p) || !!(o.thrown && o.thrown(f, p)); w.picked = (f, p) => { c.ask('picked', p); if (o.picked) o.picked(f, p); };
    w.wet = (f, u, v) => { c.ask('wet', u, v); if (o.wet) o.wet(f, u, v); }; w.water = (f, q, h) => { if (c.wn !== W.n) { c.wn = W.n; c.ask('water', q); } if (o.water) o.water(f, q, h); };
    w.under = (f, R) => { c.under(R); if (o.under) o.under(f, R); }; w.draw = (f, R) => { if (o.draw) o.draw(f, R); c.over(R); }; f.pow = w;
  }
  ask(ev, a, b, c, d, g) { let r = false; const L = this.f.eff; for (const n of ORDER) { const e = L.get(n); if (e && e.x === n && E[n][ev] && E[n][ev](this.f, e, this, a, b, c, d, g) === true) r = true; } return r; }
  off() { const f = this.f, i = coats.indexOf(this); if (this.lean > 0) f.s.want = 0; if (i >= 0) coats.splice(i, 1); while (this.st.length) unstick(this, this.st[0]); if (f.pow === this.w) f.pow = this.o; f.coat = null; }
  // 보이는 세기는 언제나 부드럽게 따라와요. 다 사라지면 겉옷을 벗어요
  tick(dt) {
    const f = this.f, L = f.eff, k = Math.min(1, dt * 5), on = n => L.has(n); if (f.dead) { this.off(); return; } if (this.lean > 0 && ((this.lean -= dt) <= 0 || f.mode !== 'held')) { this.lean = 0; f.s.want = 0; }
    this.fireL = to(this.fireL, on('fire') ? 1.3 : -.25, dt * (on('fire') ? 1.2 : 1.5)); this.fire = this.fireL > -.24 ? 1 : 0; const cd = f.frzT > W.t ? f.frz : 0; this.ice += ((on('ice') ? 1 : cd > 0 ? .9 : 0) - this.ice) * k; this.iceL = on('ice') ? to(this.iceL, 1.3, dt * 1.5) : cd > 0 ? to(this.iceL, -.1 + cd * 1.1, dt * 1.5) : this.ice < .02 ? -.2 : this.iceL;
    if (on('sticky')) { this.honey = 1; this.honL = to(this.honL, 2.2, dt * 1.25); } else if (this.honey) { this.honT += dt * 1.3; if (this.honT > 1.25) { this.honey = 0; this.honL = 0; this.honT = -.3; } }
    this.hue = (this.hue + dt * .11) % 1; if (on('color')) { this.color = 1; this.colR = to(this.colR, 1.7, dt * 1.7); this.colT = -.3; } else if (this.color) { this.colT += dt * 1.2; if (this.colT > 1.25) { this.color = 0; this.colR = 0; } }
    this.glow += ((on('glow') ? 1 : 0) - this.glow) * k; this.cotton += ((on('float') ? 1 : 0) - this.cotton) * k; this.jelly += ((on('jelly') ? 1 : 0) - this.jelly) * k; this.gas += ((on('gas') ? 1 : 0) - this.gas) * k; if (this.soot > 0 && this.sootT < W.t) this.soot = Math.max(0, this.soot - dt * 2);
    this.bellyV += (this.bellyTo - this.belly) * 190 * dt; this.bellyV *= Math.exp(-9 * dt); this.belly += this.bellyV * dt; this.cheek += (this.cheekTo - this.cheek) * Math.min(1, dt * 12); this.puff += (this.puffTo - this.puff) * k; this.jig *= Math.exp(-1.25 * dt); this.sb += ((on('jelly') ? this.sw : 0) - this.sb) * Math.min(1, dt * (this.sw > this.sb ? 24 : 15)); this.shiver *= Math.exp(-7 * dt); for (let i = 2; i < 9; i += 3) this.bump[i] *= Math.exp(-11 * dt); for (let i = 3; i < 24; i += 4) this.tr[i] = Math.max(0, this.tr[i] - dt * .75);
    this.jet(dt); for (let i = this.st.length - 1; i >= 0; i--) keepStuck(this, this.st[i], dt);
    if (L.size) for (const n of ORDER) if (on(n)) return; if (this.sz || cd > 0 || this.fire || this.honey || this.color || this.ice > .02 || this.glow > .02 || this.cotton > .02 || this.jelly > .02 || this.gas > .02 || this.soot > .01 || Math.abs(this.belly) > .01 || this.cheek > .01 || this.puff > .01 || this.jk || this.jig > .02) return; this.off();
  }
  // ---- 그리기 ---- 몸을 잠깐 부풀리고 떨리게 한 채로 그린 다음 제자리로 돌려놔요
  under(R) { const s = this.f.s; SX.set(s.x); SY.set(s.y); this.warp(s); for (const n of ORDER) { const e = this.f.eff.get(n); if (e && e.x === n && E[n].under) E[n].under(this.f, e, this, R); } }
  over(R) {
    const s = this.f.s, f = this.f; if (this.fire || this.soot > .01 || this.ice > .01 || this.honey || this.color || this.glow > .01 || this.cotton > .01 || this.jelly > .01 || this.gas > .01 || f.eff.has('beard')) dress(R, this);
    for (const n of ORDER) { const e = f.eff.get(n); if (e && e.x === n && E[n].over) E[n].over(f, e, this, R); } s.x.set(SX); s.y.set(SY);
  }
  mag(s, bx, by, r, a, ky = 1, up = 0) { const { x, y } = s, q = 1 / (r * r); for (let k = 0; k < 49; k++) { const dx = x[k] - bx, dy = y[k] - by, w = Math.exp(-(dx * dx + dy * dy) * q) * a; x[k] += dx * w; if (up && dy < -up) y[k] -= up * Math.exp(-(dx * dx * .3 + up * up) * q) * a * ky; else y[k] += dy * w * ky; } }
  warp(s) {
    const { x, y } = s, f = this.f, w = f.w, h = f.h, an = f.an, t = W.t; if (this.puff > .004) { const p = 1 + this.puff; for (let k = 0; k < 49; k++) { x[k] = s.cx + (x[k] - s.cx) * p; y[k] = s.cy + (y[k] - s.cy) * p; } }
    if (Math.abs(this.belly) > .004) { s.at(an.b[0], an.b[1] - .04, A); this.mag(s, A.x, A.y, w * .44, this.belly, .5, w * .22); } if (this.cheek > .01) { const M = an.m; for (let d = -1; d < 2; d += 2) { s.at(M[0] + d * .23, M[1] - .01, A); this.mag(s, A.x - d * w * .09, A.y, w * .17, this.cheek, .7); } }
    for (let i = 0; i < 9; i += 3) if (Math.abs(this.bump[i + 2]) > .02) { s.at(this.bump[i], this.bump[i + 1], A); this.mag(s, A.x, A.y, w * .20, this.bump[i + 2]); }
    if (this.jig > .02) { const a = Math.min(1.2, this.jig); for (let k = 0; k < 49; k++) { const j = k / 7 | 0, i = k % 7, e = (.35 + .65 * Math.abs(i - 3) / 3) * a; x[k] += Math.sin(j * 1.25 - t * 21) * w * .045 * e; y[k] += Math.sin(i * 1.4 + j - t * 18) * h * .026 * a * (j < 6 ? 1 : .2); } }
    if (this.shiver > .02) { const d = Math.sin(t * 88) * w * .011 * Math.min(2, this.shiver); for (let k = 0; k < 49; k++) x[k] += d * ((k / 7 | 0) < 6 ? 1 : .4); }
    if (this.jelly > .3 || this.sb > .01) stretch(f, s, this);
  }

  // ---- 입에서 뿜기 ---- 겨눈 쪽(ax,ay)으로 뻗고, 손을 흔들면 리본처럼 휘어요
  aim(x, y, k = 1) { const a = Math.atan2(this.ay, this.ax); let d = Math.atan2(y, x) - a; d -= TAU * Math.round(d / TAU); if (k >= 1 && Math.abs(d) > .9) { this.hn = 0; this.jp *= .3; } const q = a + d * Math.min(1, k); this.ax = Math.cos(q); this.ay = Math.sin(q); }
  // 스스로 뿜을 때: 꽁꽁 얼었거나 눈을 뒤집어쓴 친구를 먼저 녹여 주고, 아니면 가까운 친구나 물건 쪽, 없으면 넓은 쪽
  seek(r = 480) { const f = this.f, m = f.pt('m', A), mx = m.x, my = m.y, hot = has(f, 'fire'); let bx = 0, by = 0, bd = r, bl = 0; for (const g of W.friends) if (g !== f && !g.hide && !g.glass) { const l = Math.hypot(g.s.cx - mx, (g.s.cy - my) * 1.6), d = l * (hot && l < 470 && (has(g, 'ice') || g.skin.much('snow') > .12) ? .3 : 1); if (d < bd) { bd = d; bl = l; bx = g.s.cx - mx; by = g.s.cy - g.h * .2 - my; } } for (const t of W.things) if (t instanceof Bubble || cob(t)) { const d = Math.hypot(t.x - mx, t.y - my) + 60; if (d < bd) { bd = bl = d; bx = t.x - mx; by = t.y - (cob(t) ? t.h / 2 : 0) - my; } } this.tl = bd < r ? bl : 0; if (bd < r) this.aim(bx, by); else { const v = W.view; this.aim(mx < v.x + v.w / 2 ? 1 : -1, -.14); } }
  // 손에 들고 있을 때 살짝 거들기: 겨눈 쪽 가까이에 친구나 방울·얼음이 있으면 그리로 조금씩 달라붙어요
  assist(dt, still) {
    const f = this.f, m = f.pt('m', A), mx = m.x, my = m.y, a0 = Math.atan2(this.ay, this.ax), lim = still ? 1.5 : .55; let bs = 1e9, bx = 0, by = 0, bl = 0; const see = (x, y, w) => { const dx = x - mx, dy = y - my, d = Math.hypot(dx, dy); if (d > 470 || d < 30) return; let q = Math.atan2(dy, dx) - a0; q = Math.abs(q - TAU * Math.round(q / TAU)); if (q > lim) return; const s = d * (.5 + q) * w; if (s < bs) { bs = s; bx = dx; by = dy; bl = d; } };
    for (const g of W.friends) if (g !== f && !g.hide && !g.glass) see(g.s.cx, g.s.cy - g.h * .12, 1); for (const t of W.things) if (t instanceof Bubble || cob(t) || t.icy || t.melt !== undefined) see(t.x, t instanceof Bubble ? t.y : t.y - (t.h || 0) / 2, .8);
    this.tl = bl; if (bs < 1e9) this.aim(bx, by, dt * (still ? 6 : 3.5));
  }
  jet(dt) {
    const f = this.f, H = this.hist; this.jt -= dt; const on = this.jt > 0; this.jp += ((on ? this.jw : 0) - this.jp) * Math.min(1, dt * (on ? 16 : 11)); if (!on && this.jp < .05) { if (this.jk) { this.jk = null; this.hn = 0; this.jp = this.ln = this.tl = 0; } return; } if (this.jk !== 'fire' && this.jk !== 'ice') return;
    if (this.foot) f.s.at(.5, .93, A); else f.pt('m', A); H.copyWithin(4, 0, 96); H[0] = A.x; H[1] = A.y; H[2] = this.ax; H[3] = this.ay; this.hn = Math.min(24, this.hn + 1); const l0 = 330 * this.jp * Math.pow(f.size, .7), l1 = !this.foot && this.tl > 0 ? Math.min(450, this.tl + 40) * Math.min(1, this.jp * 1.6) : 0; this.ln += (Math.max(l0, l1) - this.ln) * Math.min(1, dt * 14); const len = this.len = this.ln * (1 + .05 * Math.sin(W.t * 43) + .04 * Math.sin(W.t * 71)), nx = this.nx, ny = this.ny, m = this.hn - 1;
    const g = Math.min(m, 10) * 4, L2 = len * Math.min(1, (m + 2) / 9); this.cx = this.ax * L2 * .5; this.cy = this.ay * L2 * .5; this.tx = (H[g] - A.x) * .32 + H[g + 2] * L2; this.ty = (H[g + 1] - A.y) * .32 + H[g + 3] * L2; for (let i = 0; i < JN; i++) { const u = i / (JN - 1), a = 2 * (1 - u) * u, b = u * u; nx[i] = A.x + a * this.cx + b * this.tx; ny[i] = A.y + a * this.cy + b * this.ty; }
    this.hitT -= dt; if (this.hitT <= 0 && this.jp > .34) { this.hitT = .05; reach(this); }
  }
  drawJet(R) {
    const k = this.jk; if (k !== 'fire' && k !== 'ice' || this.hn < 3) return; const x = this.nx, y = this.ny, gl = R.gl, fire = k === 'fire', hw = this.len * (fire ? .37 : .40) * Math.min(1, (this.hn + 3) / 10) * Math.min(1, .25 + this.jp * 1.7);
    if (fire) { FX.icon(K.glow, x[7], y[7], this.len * 1.5, [1, .62, .22], .34 * Math.min(1, this.jp), 0, true); } FX.icon(K.glow, x[0], y[0], 120 * Math.min(1, this.jp + .3), fire ? [1, .7, .25] : [.8, .95, 1], .5, 0, true);
    const { cx, cy, tx, ty } = this, m = hw * 1.25, x0 = Math.min(0, cx, tx) - m, x1 = Math.max(0, cx, tx) + m, y0 = Math.min(0, cy, ty) - m, y1 = Math.max(0, cy, ty) + m; for (let i = 0; i < 4; i++) { const px = i & 1 ? x1 : x0, py = i & 2 ? y1 : y0; JB[i * 4] = x[0] + px; JB[i * 4 + 1] = y[0] + py; JB[i * 4 + 2] = px; JB[i * 4 + 3] = py; }
    R.flush(); const U = PJ.u; gl.useProgram(PJ.p); gl.bindVertexArray(jao); gl.bindBuffer(gl.ARRAY_BUFFER, jb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, JB); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, noise.id); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(U.uN, 1); gl.uniform4fv(U.uV, R.view); gl.uniform4f(U.uJ, fire ? this.color > .5 && this.colT < .5 ? .3 : 0 : 1, Math.min(1, this.jp * (fire ? 9 : 3)), this.seed, this.foot ? .36 : .14); gl.uniform4f(U.uB, cx, cy, tx, ty); gl.uniform2f(U.uL, this.len, hw); gl.uniform1f(U.uT, W.t % 1000); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); R.calls++; R.cur = null;
  }
}
// 당긴 젤리. 두 손이면 손이 몸 끝으로 미끄러져 귀와 팔이 엿가락이 되고, 한 손이면 바닥에 붙은 발(c.an)과 손가락 사이에서 배가 쭈우욱. 얼굴은 언제나 통통하게 남아요
function stretch(f, s, c) {
  let a = null, b = null; for (const g of s.grabs) if (typeof g.id === 'number') { if (!a) a = g; else b = g; } const Q = c.tf || (c.tf = new Float32Array(98)), { x, y } = s, w = f.w, h = f.h, n = a && !b ? c.an : null; if (n) { n.gx = (.5 - s.ccx) * w; n.gy = (.95 - s.ccy) * h; b = n; }
  if (b) {
    let ex = b.gx - a.gx, ey = b.gy - a.gy, L = Math.hypot(ex, ey), by = b.y; if (L < 8) { ex = L = 1; ey = 0; } ex /= L; ey /= L; const L1 = Math.max(L, w * .45), fx = b.x - a.x; if (n && !n.slot) by -= w * .32 * Math.abs(fx) / Math.max(1, Math.hypot(fx, by - a.y)); const fy = by - a.y, D = Math.hypot(fx, fy) || 1, nx = fx / D, ny = fy / D; c.str = clamp(D / L1, .8, 3.4); c.sw = n ? clamp((D / h - .35) * 5, 0, 1) : clamp((c.str - 1.08) / .35, 0, 1);
    const k0 = smooth(1, 1.9, c.str), P = lerp(L1 / 2, Math.max(L1 / 2, Math.hypot(w * .43 * ex, h * .43 * ey)), k0); let cx = (a.gx + b.gx) / 2, cy = (a.gy + b.gy) / 2; const o = (((.5 - s.ccx) * w - cx) * ex + ((.5 - s.ccy) * h - cy) * ey) * k0; cx += ex * o; cy += ey * o;
    const r = clamp(D / (2 * P), .8, 2.5), ra = n ? 1 + (r - 1) * .4 : r, rb = 2 * r - ra, r0 = 1 + (ra - 1) * .30, mx = (n ? b.x - nx * P * rb : (a.x + b.x) / 2) - s.cx, my = (n ? by - ny * P * rb : (a.y + b.y) / 2) - s.cy, C = f.an.c, qc = n ? clamp((((C[0] - s.ccx) * w - cx) * ex + ((C[1] - s.ccy) * h - cy) * ey) / P, .1, .5) : 0;
    for (let k = 0; k < 49; k++) {
      const rx = (k % 7 / 6 - s.ccx) * w - cx, ry = ((k / 7 | 0) / 6 - s.ccy) * h - cy, p = rx * ex + ry * ey, q = Math.abs(p) / P, q2 = Math.min(1, q * q), leg = n && p > 0, R = p > 0 ? rb : ra, l = Math.sign(p) * P * (q < 1 ? r0 * q + (R - r0) * (leg ? smooth(qc, qc + .5, q) : q * q2) : R + q - 1);
      const t = (ry * ex - rx * ey) * (1 - (R - 1) * (leg ? .60 * Math.max(0, q - Math.max(q2, qc)) : .08 + .34 * q2 - .5 * Math.max(0, q - 1))); Q[k * 2] = mx + nx * l - ny * t; Q[k * 2 + 1] = my + ny * l + nx * t;
    }
  } else c.str = c.sw = 0;
  const z = c.sb; if (z > .01) for (let k = 0; k < 49; k++) { x[k] = lerp(x[k], s.cx + Q[k * 2], z); y[k] = lerp(y[k], s.cy + Q[k * 2 + 1], z); }
}
// 입에서 뿜기. p: 손가락(Ptr) 또는 방향 {dx,dy} 또는 없음(지금 겨눈 쪽). pw 세기 1쯤
export function breath(f, kind, p, pw = 1) {
  if (!f || f.dead || f.hide) return false; const c = coat(f); let w = 1; if (p && p.vx !== undefined) { const v = Math.hypot(p.vx, p.vy); if (c.jt <= 0 && !c.jk) c.seek(); if (v > 60) c.aim(p.vx / v, p.vy / v, W.dt * 11); c.assist(W.dt, v < 90); w = clamp(.64 + v / 1100, .64, 1.14); } else if (p && (p.dx || p.dy)) c.aim(p.dx, p.dy);
  c.jk = kind; c.jw = pw * w; c.jt = .1; f.want1 = 1.4 + .7 * w; const s = f.s; if (f.mode === 'held') { s.want = clamp(c.ax * .34, -.34, .34); c.lean = .15; } f.eyeT = W.t + .2;
  if (kind === 'fire') { S.keep('jf' + f.id, 'fire', .34 + .5 * w * pw, .9 + .3 * w, f.x); if (chance(W.dt * 16 * w * pw)) { const i = 5 + Math.random() * 5 | 0, q = FX.add({ k: chance(.6) ? K.flame : K.spark, x: c.nx[i] || f.x, y: c.ny[i] || f.y, vx: c.ax * 220 + rnd(-70, 70), vy: c.ay * 220 - rnd(20, 110), dr: 2, s0: rnd(16, 34), s1: 6, life: rnd(.3, .55), c: pick(EMBER), a: .95, rot: rnd(-.4, .4), z: 2 }); if (c.hn < 8 && q) q.life = 0; } }
  else if (kind === 'ice') { S.keep('jf' + f.id, 'wind', .4 + .7 * w * pw, 1.25, f.x); if (chance(W.dt * 13 * w * pw)) { const i = 4 + Math.random() * 6 | 0; FX.add({ k: chance(.6) ? K.snow : K.puff, x: c.nx[i] || f.x, y: c.ny[i] || f.y, vx: c.ax * 170 + rnd(-60, 60), vy: c.ay * 170 + rnd(-30, 60), dr: 1.4, g: 60, s0: rnd(12, 24), s1: 8, life: rnd(.5, .9), c: WHITE, a: .95, vr: 3, z: 2 }); } }
  return true;
}
const EMBER = [[1, .86, .30], [1, .62, .16], [1, .45, .12]];

// ================= 닿으면 생기는 일 =================
// 치익: 하얀 김이 뭉게뭉게
function hiss(x, y, k = 1, z = 1) { S.play('sizzle', { x, v: clamp(.45 * k, .15, .9), p: rnd(.95, 1.15), gap: .13 }); const q = Math.sqrt(k); for (let i = 0; i < 3 + k * 6; i++) puff(x + rnd(-44, 44) * q, y + rnd(-22, 22) * q, rnd(-130, 130) * q, -rnd(50, 250) * q, rnd(16, 30) * q, rnd(60, 120) * q, rnd(.5, 1), WHITE, .72, z); }
// 물·우유·얼음이 닿으면 매운 불이 치익 꺼지고 시원해져요
function douse(f, k = 1) { const e = f.eff.get('fire'); if (!e || e.x !== 'fire' || e.cold) return; e.cold = 1; e.t = 0; hiss(f.s.cx, f.s.cy - f.h * .15, 1.7 * k, zz(f)); f.shut = 1; f.gape(.7, 1.4); f.s.squash(-300); W.after(.55, () => { if (!f.say(['꺼억! 아이, 시원해!', '음~ 좋아!'], { again: 9 })) f.laugh(); }, f); }
// 불길이 친구에게: 언 몸은 녹고, 눈은 사라지고, 젖은 몸은 보송하게 마르고, 배에 가스가 찼으면 로켓! 나머지는 머리만 새까매져요(아프지 않게)
function scorch(c, g, x, y, pw) {
  const e = g.eff.get('ice'), k = g.skin; if (e && e.x) { e.t -= .22 * pw; if (e.t <= 0 && !e.thx && !c.f.dead) { e.thx = 1; const f = c.f; W.after(1.2, () => { if (g.held || g.mode === 'sleep') return; g.lookAt = f; if (!g.say('따뜻해졌어!', { again: 12 })) g.love(true); FX.hearts((g.s.cx + f.s.cx) / 2, Math.min(g.headY, f.headY), 5); W.after(1.8, () => { if (g.lookAt === f) g.lookAt = null; }, g); }, g); } if (!(g.hzT > W.t)) { g.hzT = W.t + .2; hiss(x, y, .4, 2); crack(g, e, 1); } return; } if (has(g, 'gas')) { ignite(g); return; } if (has(g, 'fire') || has(g, 'rocket')) return;
  g.shut = Math.max(g.shut || 0, .16); if (g.mode !== 'held' && !g.slot) g.s.push(c.ax * 20 * pw, 0); if (k.much('snow') > .02) { k.fade('snow', .14); if (chance(.6)) puff(x, y, rnd(-60, 60), -150, 18, 70, .6, WHITE, .7, 2); return; }
  if (k.much('wet') > .04) { k.fade('wet', .05); g.wasWet = true; g.s.pose.bend += (c.ax * .14 - g.s.pose.bend) * .4; S.keep('dry' + g.id, 'sizzle', .22, 1.4, x); if (chance(.7)) puff(x, y, c.ax * 60, -rnd(90, 170), 16, 64, .6, WHITE, .6, 2); if (k.much('wet') < .05) g.fluff(); return; }
  g.toa = (g.toaT > W.t ? g.toa : 0) + pw; g.toaT = W.t + 2.5; if (g.toa < 2.4) return; const gc = coat(g); gc.soot = Math.min(1, gc.soot + .17 * pw); gc.sootT = W.t + 7; if (chance(.3)) puff(x, y - 20, rnd(-40, 40), -rnd(60, 120), 12, 44, .6, SMOKE, .5, 2);
  if (g.cgT > W.t) return; g.cgT = W.t + 5; const d = c.ax < 0 ? .72 : .28; for (let i = 0; i < 2; i++) k.put('paint', clamp(g.m.an.o[0] + (i ? .24 : -.24) * rnd(.8, 1.2), .1, .9), g.m.an.o[1] + rnd(.02, .12), .07, .55, SMOKE); k.put('paint', d, .55, .08, .4, SMOKE); W.after(1.5, () => cough(g), g);
}
const SMOKE = [.25, .23, .25];
// 콜록! 재채기 한 번에 검댕이 훅 날아가요
function cough(g) { g.sneeze(); W.after(.52, () => { const h = g.s.at(.5, .06, {}); for (let i = 0; i < 9; i++) puff(h.x + rnd(-40, 40), h.y + rnd(-10, 30), rnd(-150, 150), -rnd(40, 170), 18, 70, rnd(.5, .9), SMOKE, .55); g.toa = 0; if (g.coat) g.coat.sootT = 0; W.after(.7, () => g.laugh(true), g); }, g); }
// 찬 입김이 친구에게: 불은 꺼지고, 하얀 서리가 앉다가 1초쯤이면 꽁꽁
function chill(c, g, x, y, pw) {
  const e = g.eff.get('fire'); if (e && e.x) { e.w += .10 * pw; if (chance(.4)) hiss(x, y, .3, 2); if (e.w > 1) douse(g); return; } if (has(g, 'ice')) { g.eff.get('ice').t = Math.max(g.eff.get('ice').t, 4); return; }
  const u = g.s.inv(x, y, B); if (chance(.5)) g.skin.put('snow', clamp(u.u + rnd(-.16, .16), .08, .92), clamp(u.v + rnd(-.16, .16), .05, .95), .11, .26 * pw); g.frz = Math.min(1, (g.frzT > W.t ? g.frz : 0) + .085 * pw); g.frzT = W.t + 1.6; coat(g); g.s.wobble(rnd(-110, 110)); g.shut = Math.max(g.shut || 0, .15); if (g.mode !== 'held' && !g.slot) g.s.push(c.ax * 16 * pw, 0); if (g.frz > .95) { g.frz = 0; applyEffect(g, 'ice', .6); }
}
// 물건마다: 뜨거우면(h) 녹고 터지고 구워지고, 차가우면 얼어요
function touchItem(c, t, x, y, h, pw) {
  if (t.fume) { if (h) t.bang(c.f); else t.vx += c.ax * 60; return; } if (t instanceof Bubble) { if (h) t.pop(); else marble(t); return; } const o = iced.get(t);
  if (h && o) { o.left -= .5 * pw; if (chance(.5)) { puff(x, y, 0, -130, 14, 56, .5, WHITE, .7, 2); drip(t.x + rnd(-.4, .4) * t.w, t.y - rnd(t.h)); } S.keep('mlt', 'sizzle', .3, 1.2, x); return; } if (h && t.icy) { t.left -= .5 * pw; if (chance(.4)) drip(t.x, t.y); return; }
  if (!h && t.melt !== undefined) { t.melt = Math.max(0, t.melt - .05 * pw); if (chance(.4)) FX.add({ k: K.snow, x: t.x + rnd(-.5, .5) * t.w, y: t.y - rnd(t.h), s0: 6, s1: 22, life: .5, vr: 2, z: 2 }); if (t.shove && !t.fixed) t.shove(c.ax, c.ax * 9 * pw); return; }
  if (h && t.melt !== undefined && t.warm) { t.melt = Math.min(1, t.melt + .03 * pw); if (chance(.5)) { drip(x, y); puff(x, y, 0, -120, 16, 60, .6, WHITE, .7, 2); } S.keep('mlt', 'sizzle', .3, 1.1, x); return; }                 // 눈덩이·눈사람
  if (h && cob(t) && !t.roasted && !t.fixed) {
    t.roast = (t.roast || 0) + .05 * pw; t.k += rnd(-.05, .05); S.keep('rst', 'popcorn', .3, 1.1, x); if (chance(.3)) FX.add({ k: K.spark, x: t.x + rnd(-.4, .4) * t.w, y: t.y - rnd(t.h), vy: -90, s0: 10, s1: 26, life: .3, c: EMBER[0], add: true, z: 2 });
    if (t.roast > .45) { t.roasted = true; W.emit('roast', t, c.f); W.after(.2, () => { if (t.dead || !cob(t)) return; FX.poof(t.x, t.y - t.h / 2, 1, CORN); S.play('popcorn', { x: t.x, v: .7 }); for (let i = 0; i < 8; i++) cornAt(t.x + rnd(-20, 20), t.y - t.h * .5, rnd(-320, 320), -rnd(420, 760), null, i * .04); W.remove(t); }, t); for (let i = 0; i < 7; i++) cornAt(t.x + rnd(-20, 20), t.y - t.h * .5, rnd(-260, 260), -rnd(380, 640), null, i * .05); S.play('popone', { x: t.x }); } return;
  }
  if (!h && !o && !t.icy && t.kind !== 'lump' && !t.fixed && !t.slot && t.w < 190) { t.chill = (t.chT > W.t ? t.chill : 0) + .05 * pw; t.chT = W.t + 1; if (chance(.4)) FX.add({ k: K.snow, x: t.x + rnd(-.5, .5) * t.w, y: t.y - rnd(t.h), s0: 6, s1: 22, life: .5, vr: 2, z: 2 }); if (t.chill > .32) { t.chill = 0; freeze(t); } } if (t.shove && !t.fixed) t.shove(c.ax, c.ax * 15 * pw / (.4 + (t.wt || .3)));
}
const cob = t => t.food === 'corn' || t.kind === 'food' && t.name === 'corn';
const drip = (x, y, c = [.72, .90, 1]) => FX.add({ k: K.drop, x, y, vx: rnd(-20, 20), vy: 30, g: 900, s0: 13, s1: 9, life: .5, c, a: .85 });
// 뿜은 불·입김이 지나가는 자리에 닿은 것 모두(1초에 스무 번)
function reach(c) {
  const f = c.f, h = c.jk === 'fire', { nx, ny } = c, pw = c.jp; let n = 0; for (const g of W.friends) { if (g === f || g.hide || g.glass || g.mode === 'bubble') continue; for (let j = 3; j < JN; j += 2) { const r = 10 + j * 4 * pw; if (Math.abs(nx[j] - g.s.cx) < g.w * .40 + r && Math.abs(ny[j] - g.s.cy) < g.h * .42 + r) { (h ? scorch : chill)(c, g, nx[j], ny[j], pw); n++; break; } } }
  for (let i = W.things.length - 1; i >= 0; i--) { const t = W.things[i]; if (!t || t.isFriend || t.hide || !(t.fume || t instanceof Item || t instanceof Bubble)) continue; const b = t instanceof Bubble, ty = b || t.fume ? t.y : t.y - t.h / 2, m = b ? t.r : t.fume ? t.s * .4 : Math.min(t.w, t.h) * .42; if (Math.abs(t.x - nx[5]) > 420) continue; for (let j = 3; j < JN; j += 2) { const r = 6 + j * 4 * pw; if (Math.hypot(nx[j] - t.x, ny[j] - ty) < m + r) { touchItem(c, t, nx[j], ny[j], h, pw); n++; break; } } }
  for (const L of WS) for (const w of L) if (w.wet && !w.off && w.surf) for (let j = 5; j < JN; j += 2) if (nx[j] > w.x0 && nx[j] < w.x1 && ny[j] > w.surf(nx[j]) - 14 && ny[j] < w.bottom) { warm(w, h ? .055 * pw : -.075 * pw); w.poke(nx[j], h ? 40 : 20, 20); if (h && chance(.5)) hiss(nx[j], w.surf(nx[j]), .3); break; }
  // 눈밭: 불길 바로 아래 눈이 사르르 녹아요
  const cv = h && snow(nx[5]); if (cv) for (let j = 5; j < JN; j += 2) { const x = nx[j], y = Math.max(ny[j], Math.min(cv.y + cv.h - 4, f.lane)); if (y - ny[j] < 90 && cv.has(x, y) && cv.rub(x, y, 40 + j * 4, .5 * pw, c.ax * 20, 0) > 0) { if (chance(.4)) puff(x, y, 0, -120, 18, 76, .7, WHITE, .7, 2); S.keep('mlt', 'sizzle', .35, 1, x); } }
  W.emit('breath', c.jk, nx[7], ny[7], c.ax, c.ay, f, pw); c.touched = n;
}
const WS = [W.bins, W.waters];
// 장소가 가진 눈 덮개(Cover)
function snow(x) { const p = W.placeAt(x); if (!p) return null; if (p._cv === undefined || p._cvT < W.t) { p._cvT = W.t + 5; const v = p.snow || p.cover; p._cv = v && typeof v.rub === 'function' && typeof v.has === 'function' ? v : null; } return p._cv; }

// ---- 물건이 꽁꽁 ---- 얼음 속에 갇혀 바닥에서 쭈욱 미끄러지고, 세 번 톡하거나 따뜻해지면 쨍그랑
const iced = new Map();
export function freeze(t, k = 1) {
  if (!t || t.dead || t.icy) return; const q = iced.get(t); if (q) { q.left = 9 * k; return; } const own = Object.prototype.hasOwnProperty, o = { t, left: 9 * k, hp: 3, a: 0, r: rnd(6), draw: own.call(t, 'draw') ? t.draw : null, tap: own.call(t, 'tap') ? t.tap : null }, d = t.draw, tp = t.tap; init();
  t.draw = R => { d.call(t, R); shell(R, t, o); }; t.tap = p => { if (!iced.has(t)) return tp.call(t, p); o.hp--; t.boing(-5); t.vx += (t.x < p.x ? -1 : 1) * 260; t.sleep = 0; S.play('icecrack', { x: t.x, v: .8, p: 1.5 - o.hp * .12 }); shards(p.x, p.y, 5); if (o.hp <= 0) o.left = 0; }; iced.set(t, o); S.play('freeze', { x: t.x, v: .6, p: 1.25 }); shards(t.x, t.y - t.h / 2, 5); t.boing(4); t.sleep = 0; if (t.on) t.vy = -240; W.emit('iced', t);
}
const shards = (x, y, n, z = 1) => FX.burst([K.tri, K.crumb], x, y, n, { sp: 330, s: 21, s1: 11, g: 1300, life: .7, vr: 9, cs: [[.80, .94, 1], [1, 1, 1], [.62, .85, 1]], z });
function shell(R, t, o) { const q = T.cube; if (!q || !q.ready) return; const a = Math.min(1, o.left / 1.2), w = Math.max(t.w * 1.22, t.h * 1.14) * (.55 + .45 * o.a), y = t.y - t.h / 2 * t.k; R.spr(q, t.x, y, w * (2 - t.k), w * q.h / q.w * t.k, { rot: t.rot * .6, c: col(1, 1, 1, .66 * Math.min(1, o.a * 1.5) * (.4 + .6 * a)) }); for (let i = o.hp; i < 3; i++) for (let j = 0; j < 3; j++) FX.icon(K.streak, t.x + Math.cos(o.r + i * 2.1) * w * .14, y + Math.sin(o.r + i * 2.1) * w * .14, w * (.5 - j * .1), WHITE, .8 * a, o.r + i * 2 + j * 1.05); }
function icedTick(o, dt) {
  const t = o.t; o.a = Math.min(1, o.a + dt * 6); const w = t.ins || t.inW; o.left -= dt * (w && w.wet && !w.off ? 1.6 : 1); if (t.on && !t.held && !t.slot && !t.roll) { t.vx *= Math.exp(5.7 * dt); if (Math.abs(t.vx) > 60) { t.sleep = 0; if (chance(dt * 16)) FX.add({ k: K.snow, x: t.x - Math.sign(t.vx) * t.w * .4, y: t.y - 6, vy: -30, s0: 14, s1: 6, life: .5, a: .8 }); } }
  if (o.left < 2 && chance(dt * 9)) drip(t.x + rnd(-.4, .4) * t.w, t.y - rnd(t.h * .6)); if (o.left > 0 && !t.dead) return; iced.delete(t); if (o.draw) t.draw = o.draw; else delete t.draw; if (o.tap) t.tap = o.tap; else delete t.tap; if (!t.dead) { S.play(o.hp <= 0 ? 'icecrack' : 'plop', { x: t.x, v: .8 }); shards(t.x, t.y - t.h / 2, o.hp <= 0 ? 14 : 6); t.boing(9); if (t.on) { t.vy = -340; t.vx *= .3; } t.sleep = 0; W.emit('melted', t); }
}
// 비눗방울이 얼면 유리구슬: 또르르 굴러다니다 녹으면 다시 방울로 두둥실
class Marble extends Item {
  constructor(x, y, r) { super({ x, y: y + r, w: r * 2, h: r * 2, r, roll: true, bounce: .55, wt: .25, snd: 'clink', kind: 'marble', lane: W.laneFor(x, y, null) }); this.icy = this.sized = true; this.left = 16; this.sp = clamp(1.7 - r / 80, .8, 1.6); this.vy = -90; }
  onTap() { this.vx += rnd(260, 420) * (chance(.5) ? 1 : -1); FX.sparkle(this.x, this.y - this.r, 3, this.r); }
  tick(dt) { this.left -= dt; if (this.on && Math.abs(this.vx) > 40) S.keep('mrb' + (this.id0 || (this.id0 = rnd())), 'ice', clamp(Math.abs(this.vx) / 900, .04, .22), 1.6, this.x); if (this.left <= 0 && !this.held) { const r = this.r; FX.sparkle(this.x, this.y - r, 5, r); S.play('blowbub', { x: this.x, v: .5 }); W.remove(this); W.add(new Bubble(this.x, this.y - r, r, 0, -60)).r = r; } }
  paint(R) { const r = this.r * clamp(.6 + this.left * .3, .6, 1), y = this.y - this.r * this.k, s = r * 2 * this.k; FX.icon(K.ball, this.x, y, s * 1.17, [.70, .89, 1], .72); FX.icon(K.snow, this.x, y, s * .72, WHITE, .85, this.rot); FX.icon(K.bubble, this.x, y, s * 1.12, WHITE, 1); FX.icon(K.dot, this.x - r * .34, y - r * .42, s * .34, WHITE, .95); }
}
function marble(b) { if (b.dead) return; const f = b.in, { x, y } = b, r = clamp(b.r, 20, 58), vx = b.vx; if (f) { b.pop(true); f.skin.put('snow', .5, .4, .5, .7); f.flew = true; } else W.remove(b); const m = W.add(new Marble(x, y, r)); m.vx = vx * 1.5 + rnd(-60, 60); S.play('freeze', { x, v: .5, p: 1.5 }); FX.sparkle(x, y, 4, r); W.emit('marble', m); }

// ================= 물 온도 ================= 따뜻하면 보글보글 끓어 유리에 김이 서리고, 차가우면 얼음판이 되어 모두 쭈르륵
const temps = new Map(), mist = (a, x, y) => { if (Glass.fogMuch() < .26) Glass.steam(a, clamp(x - W.cam.x, 0, W.vw), y); };   // 유리 김은 친구들이 비쳐 보일 만큼만
export const heat = w => { const s = temps.get(w); return s ? s.ice ? -2 : s.t : 0; };   // 지금 물이 얼마나 따뜻한지(-2 얼음판, 0 그대로, 1쯤이면 보글보글)
export function warm(w, d) { if (!w || !w.wet || !w.surf || w.off) return; let s = temps.get(w); if (!s) temps.set(w, s = { w, t: 0, ice: 0, a: 0, q: 0, hp: 5, cr: [], lay: null, lay0: null, sd: rnd(6), b: 0 }); s.t = clamp(s.t + d, -1.5, 1.5); if (d > 0 && s.ice) { s.t += d * .8; if (chance(.3)) hiss(rnd(w.x0 + 40, w.x1 - 40), w.y, .4); } }
const inside = (w, f) => (f.ins === w || f.inW === w) && !f.hide && !f.glass;
function waterTick(s, dt) {
  const w = s.w; s.q -= dt; if (w.off) { if (s.ice) thaw(s, false); temps.delete(w); return; } s.t = to(s.t, 0, dt * (s.t > 0 ? .075 : s.ice ? .085 : .12)); const cx = (w.x0 + w.x1) / 2; if (!s.ice && s.t < -.7) iceOver(s); else if (s.ice && s.t > -.12) thaw(s, false); if (s.ice) { iceTick(s, dt); return; }
  const b = s.b = clamp((s.t - .22) / .7, 0, 1); if (b <= 0) { if (Math.abs(s.t) < .01) temps.delete(w); return; } S.keep('boil', 'boil', .25 + .6 * b, .9 + .25 * b, cx);
  for (let i = 0; i < 2; i++) if (chance(dt * 34 * b)) { const x = rnd(w.x0 + 30, w.x1 - 30), y = w.surf(x); w.poke(x, -rnd(70, 190) * b, 16); FX.add({ k: K.bubble, x, y: y + rnd(6, 60), vy: -rnd(60, 120), g: -60, s0: 8, s1: rnd(18, 34), life: rnd(.35, .6), a: .9, wob: 6, z: 0 }); if (chance(.5)) FX.add({ k: K.bubble, x, y: y - 2, vy: -14, s0: 10, s1: rnd(26, 44), life: rnd(.25, .5), a: .95, fout: .1 }); }
  if (chance(dt * 9 * b)) FX.steam(rnd(w.x0 + 40, w.x1 - 40), w.y - 10, 1.7 + b); if (s.q < 0) { s.q = .3; if (b > .35 && W.seen(cx, 0)) mist(.075 * b, cx + rnd(-420, 420), rnd(330, 800)); for (const f of W.friends) if (inside(w, f) && !f.s.byHand) { f.s.wobble(rnd(-70, 70)); f.skin.tint[0] = 1; f.skin.tint[1] = .52; f.skin.tint[2] = .46; f.skin.tint[3] = Math.max(f.skin.tint[3], .30 * b); if (b > .5 && !(f.warmT > W.t)) { f.warmT = W.t + rnd(5, 8); f.love(true); } } }
}
// 욕조가 얼음판으로: 친구들이 위로 올라와 서로 부딪히며 미끄러져요. 얼음을 톡톡 치면 금이 가다 와장창
function iceOver(s) {
  const w = s.w; s.ice = 1; s.a = 0; s.hp = 5; s.t = -1.3; s.cr.length = 0; s.enter = w.enter; s.floor = w.floorFor; s.own = Object.prototype.hasOwnProperty.call(w, 'floorFor');
  w.floorFor = f => lerp(s.floor ? Math.min(w.bottom, s.floor(f)) : w.bottom, w.y - 5, Math.min(1, s.a * 1.5));
  w.enter = (th, v, x) => { if (v < 60) return; S.play('ice', { x, v: clamp(v / 900, .2, .8) }); S.play('bonk', { x, v: clamp(v / 1500, .1, .5), p: 1.3 }); shards(x, w.y - 6, 4); if (th.isFriend) { th.s.push(0, -v * .3); th.icv = (chance(.5) ? 1 : -1) * rnd(260, 420); } };
  const cx = (w.x0 + w.x1) / 2; S.play('freeze', { x: cx, v: 1 }); S.play('ice', { x: cx, v: .8, d: .15 }); for (let i = 0; i < 9; i++) FX.add({ k: K.snow, x: rnd(w.x0, w.x1), y: w.y - rnd(20), vy: -rnd(30, 120), dr: 1, s0: 8, s1: 30, life: rnd(.6, 1.1), vr: 3 });
  s.lay = W.add(new Lay((w.z || 700) + .6)); s.lay.draw = R => sheet(R, s, 1); s.lay0 = W.add(new Lay((w.z || 700) - .6)); s.lay0.draw = R => sheet(R, s, 0); for (const f of W.friends) if (inside(w, f)) { f.icv = (chance(.5) ? 1 : -1) * rnd(260, 400); f.gape(.7, 1.6); f.s.squash(-420); f.say(['으악, 차가워!', '깜짝이야, 히히!'], { again: 5 }); } W.emit('frozen', w, true);
}
function thaw(s, crash) {
  const w = s.w; s.ice = 0; if (s.own) w.floorFor = s.floor; else delete w.floorFor; w.enter = s.enter; W.remove(s.lay); W.remove(s.lay0);
  if (!w.off) for (const f of W.friends) if (inside(w, f) && f.mode !== 'held') { f.s.vcy = Math.max(f.s.vcy, 200); w.enter(f, crash ? 620 : 380, f.s.cx); f.s.squash(-300); if (crash) f.laugh(true); } for (const f of W.friends) if (f.icv !== undefined) { f.icv = undefined; f.s.want = 0; }
  if (!w.off) { w.poke((w.x0 + w.x1) / 2, 160, 200); if (crash) for (let i = 0; i < 4; i++) { const x = lerp(w.x0 + 70, w.x1 - 70, i / 3), q = W.add(new Chunk(x, w.y - 30)); q.ins = w; q.vx = rnd(-260, 260); q.vy = -rnd(420, 640); q.vr = rnd(-5, 5); } } s.t = crash ? -.3 : Math.max(s.t, -.05); S.play(crash ? 'icecrack' : 'drip', { x: (w.x0 + w.x1) / 2, v: 1, p: .8 }); W.emit('frozen', w, false);
}
function iceTick(s, dt) {
  const w = s.w; s.a = Math.min(1, s.a + dt * 1.6); const { h, v } = w; for (let i = 0; i < h.length; i++) { h[i] *= Math.exp(-9 * dt); v[i] *= Math.exp(-12 * dt); } if (chance(dt * 2.2)) FX.sparkle(rnd(w.x0 + 30, w.x1 - 30), w.y - 4, 1, 6);
  for (const f of W.friends) { if (!inside(w, f)) { if (f.icv !== undefined && f.mode === 'held') f.icv = undefined; continue; } if (f.s.byHand) { f.icv = undefined; continue; } if (f.icv === undefined) f.icv = clamp(f.s.vcx, -500, 500) || rnd(-300, 300); const m = f.w * .50 + 5, x = f.s.cx, st = Math.abs(f.icv); f.icv = clamp(f.icv, -640, 640); f.icv *= Math.exp(-.10 * dt); if (st < 90 && chance(dt * .9)) { f.icv = (chance(.5) ? 1 : -1) * rnd(280, 460); f.s.squash(200); S.play('slide', { x, v: .18, p: f.low }); f.laugh(); }
    if (x < w.x0 + m && f.icv < 0 || x > w.x1 - m && f.icv > 0) { f.icv *= -.94; f.s.wobble(f.icv * .8); S.play('ice', { x, v: .2, p: 1.2 }); if (chance(.4)) f.laugh(); } for (const g of W.friends) { if (g === f || !inside(w, g) || g.icv === undefined) continue; const dx = g.s.cx - x, lm = (f.w + g.w) * .24; if (Math.abs(dx) < lm) f.icv -= (Math.sign(dx) || 1) * (1 - Math.abs(dx) / lm) * 1500 * dt; if (dx * f.icv > 0 && Math.abs(g.s.cx - x) < lm && (f.icv - g.icv) * Math.sign(g.s.cx - x) > 40) { const q = f.icv; f.icv = g.icv * .95; g.icv = q * .95; S.play('squish', { x, v: .2, gap: .2 }); f.shut = g.shut = .25; } }
    if (f.air < .25) f.s.vcx = f.icv; f.s.want = clamp(-f.icv * .0006, -.24, .24); if (st > 150 && chance(dt * 12)) FX.add({ k: K.snow, x: x - Math.sign(f.icv) * f.w * .3, y: w.y - 4, vx: -f.icv * .2, vy: -rnd(30, 90), g: 200, s0: 16, s1: 6, life: .5, a: .9 }); }
}
// 얼음판 그림: 물 높이에 얹힌 두툼한 얼음 한 장 + 금 + 반짝임
function sheet(R, s, front) {
  const w = s.w, n = 24, a = s.a, y = w.y, k = i => w.side ? w.side(w.x0 + (w.x1 - w.x0) * i / (n - 1), y) : w.x0 + (w.x1 - w.x0) * i / (n - 1);
  const band = (y0, y1, c0, c1, bow = 0, jag = 0) => { for (let i = 0; i < n; i++) { const e = i / (n - 1) * 2 - 1, b = (1 - e * e) * bow; TP[i * 2] = BT[i * 2] = k(i); TP[i * 2 + 1] = y0 - b; BT[i * 2 + 1] = y1 + jag * (Math.sin(i * 2.4 + s.sd) * .6 + Math.sin(i * 1.1 + s.sd * 3) * .7); } R.strip(null, TP, BT, n, c0, c1); };
  if (!front) { band(y - 13 * a, y + 6, col(.86, .95, 1, .96 * a), col(.97, .995, 1, .98 * a), 9 * a); for (let i = 0; i < 5; i++) FX.icon(K.streak, lerp(w.x0 + 70, w.x1 - 70, (i * .618 + .2) % 1), y - 7, 90 + i * 14, WHITE, .75 * a, 1.52); return; }
  band(y - 1, y + 52 * a, col(.95, .985, 1, .98 * a), col(.70, .89, 1, .95 * a), 0, 7 * a); for (let i = 0; i < n; i++) { LN[i * 2] = BT[i * 2]; LN[i * 2 + 1] = BT[i * 2 + 1] - 2; } R.line(LN, n, 6, col(1, 1, 1, .85 * a)); band(y - 4, y + 7, col(1, 1, 1, .98 * a), col(.96, .99, 1, .85 * a), 0, 1.5);
  for (let i = 0; i < 9; i++) { const x = lerp(w.x0 + 34, w.x1 - 34, (i + .5) / 9 + Math.sin(i * 7 + s.sd) * .03), h = 34 + 9 * Math.sin(i * 3 + s.sd); FX.icon(K.streak, x, y + 27, h * 1.6, WHITE, .62 * a, i % 2 ? .5 : -.35, false, .8); FX.icon(K.bubble, x + 24, y + 22 + (i * 5 % 17), 9 + i % 3 * 4, WHITE, .75 * a); }
  for (const q of s.cr) for (let j = 0; j < 5; j++) { const r = q.r + j * 1.26; FX.icon(K.streak, q.x + Math.cos(r) * 22, y + 20 + Math.sin(r) * 13, 66, [.35, .62, .88], .75, r + 1.57, false, .9); FX.icon(K.streak, q.x + Math.cos(r) * 22 + 2, y + 21 + Math.sin(r) * 13, 60, WHITE, .95, r + 1.57, false, .9); }
}
W.on('down', (p, t) => { for (const s of temps.values()) { const w = s.w; if (!s.ice || t && t.isFriend || p.x < w.x0 || p.x > w.x1 || p.y < w.y - 40 || p.y > w.bottom + 30) continue; s.hp--; s.cr.push({ x: p.x, r: rnd(3) }); S.play('icecrack', { x: p.x, v: .6 + (5 - s.hp) * .08, p: 1.4 - (5 - s.hp) * .1 }); shards(p.x, w.y - 6, 6); for (const f of W.friends) if (inside(w, f)) { f.s.push(0, -220); f.icv = (f.icv || 0) + (f.s.cx < p.x ? -160 : 160); } if (s.hp <= 0) thaw(s, true); } });
// 깨진 얼음 조각: 집어서 친구에게 대면 앗 차가워, 불을 문 친구에게 대면 치익
class Chunk extends Item {
  constructor(x, y) { super({ art: 'icecube', x, y, w: 74, h: 76, wt: .3, snd: 'clink', kind: 'ice', lane: W.laneFor(x, y, null) }); this.icy = true; this.left = 16; }
  use(p, dt) { this.ct = (this.ct || 0) - dt; if (this.ct > 0) return; const y = this.y - this.h / 2, f = W.friendAt(this.x, y); if (!f) return; this.ct = .06; const u = f.s.inv(this.x, y, B); this.left -= .06; f.skin.put('snow', clamp(u.u, .05, .95), clamp(u.v, .05, .95), .09, .3); S.keep('chk', 'ice', .3, 1.3, this.x); const e = f.eff.get('fire'); if (e && e.x) { e.w += .2; hiss(this.x, y, .3, 2); if (e.w > 1) douse(f); } else if (!(f.brrT > W.t)) { f.brrT = W.t + 4; f.say('으악, 차가워!', { again: 4 }); f.s.wobble(320); f.shut = .5; } }
  tick(dt) { this.left -= dt; const k = clamp(this.left / 6, .25, 1); this.w = 74 * k; this.h = 76 * k; if (this.left < 8 && chance(dt * 4)) drip(this.x, this.y); if (this.left <= 0) { FX.splash(this.x, this.y, .2); S.play('drip', { x: this.x }); W.remove(this); } }
}

// ================= 방귀 구름 ================= 떠다니다 코에 닿으면 킁킁 에취. 손으로 휘저으면 흩어지고, 불을 만나면 펑
const clouds = [];
class Stink extends Thing {
  constructor(x, y, s, own) { super({ x, y, w: 10, h: 10, vx: rnd(-60, 60), vy: -rnd(20, 70), z: 2940, ghost: true, drag: false }); this.fume = true; this.S = s; this.s = s * .25; this.own = own; this.q = rnd(6); this.life = rnd(8, 11); this.t = 0; clouds.push(this); if (clouds.length > 6) clouds[0].life = Math.min(clouds[0].life, .4); }
  free() { const i = clouds.indexOf(this); if (i >= 0) clouds.splice(i, 1); }
  update(dt) {
    this.t += dt; this.life -= dt; this.q += dt; this.s += ((this.life < .5 ? this.S * 1.6 : this.S) - this.s) * Math.min(1, dt * 4); if (this.life <= 0) { W.remove(this); return; } const v = W.view, r = this.s * .5;
    for (const p of W.ptr.values()) { const l = Math.hypot(p.dx, p.dy); if (l > 2 && Math.hypot(p.x - this.x, (p.y - this.y) * 1.25) < r + 34) { this.vx += clamp(p.vx, -1100, 1100) * dt * 5; this.vy += clamp(p.vy, -1100, 1100) * dt * 4; this.S -= l * .11; W.rubbed(); S.keep('fan', 'whoosh', .25, 1.5, this.x); if (chance(.35)) puff(this.x + rnd(-r, r), this.y + rnd(-r, r) * .6, p.vx * .3, p.vy * .3, 20, 54, .5, GREEN, .5); if (this.S < 50) this.life = Math.min(this.life, .3); } }
    if (this.t > .7 && this.life > 1.4 && !this.nose) { let g = null, bd = 460; for (const f of W.friends) { if (f === this.own && this.t < 4 || f.hide || f.glass || f.mode === 'sleep' || f.snfT > W.t) continue; const d = Math.hypot(f.s.cx - this.x, f.s.cy - f.h * .2 - this.y); if (d < bd) { bd = d; g = f; } } if (g) { const o = g.pt('o', A), dx = o.x - this.x, dy = o.y - 10 - this.y, l = Math.hypot(dx, dy) || 1; this.vx += dx / l * 120 * dt; this.vy += dy / l * 90 * dt; if (l < r + 26) sniff(g, this); } }
    const k = Math.exp(-1.3 * dt); this.vx = this.vx * k + Math.sin(this.q * 1.3) * 10 * dt; this.vy = this.vy * k + Math.cos(this.q * 1.7) * 14 * dt; this.x += this.vx * dt; this.y = clamp(this.y + this.vy * dt, 60, 700); if (this.x < v.x + r) this.vx += 200 * dt; if (this.x > v.x + v.w - r) this.vx -= 200 * dt;
  }
  bang(by) {
    if (this.dead) return; const { x, y } = this; W.remove(this); S.play('poof', { x, v: 1, p: .7 }); S.play('firework', { x, v: .5, p: 1.35 }); FX.add({ k: K.bang, x, y, s0: 40, s1: this.S * 2, life: .28, c: [1, .84, .36], a: .95, rot: rnd(3), z: 2 }); FX.ring(x, y, this.S * 3, [1, .9, .6], .4, .9); FX.stars(x, y, 9, { z: 2 }); for (let i = 0; i < 6; i++) puff(x, y, rnd(-260, 260), rnd(-220, 90), 30, 96, rnd(.4, .7), pick([WHITE, GREEN, EMBER[0]]), .75);
    for (const g of W.friends) { const dx = g.s.cx - x; if (g !== by && Math.abs(dx) < 240 && Math.abs(g.s.cy - y) < 260 && loose(g)) { g.s.push((Math.sign(dx) || 1) * 300, -560); g.flew = true; g.laugh(true); } } for (const c of clouds.slice()) if (Math.hypot(c.x - x, c.y - y) < 260) W.after(.12, () => c.bang(by), c); W.emit('blow', x, y, chance(.5) ? 1 : -1, .6, by);
  }
  draw(R) { const t = T.stink, a = Math.min(1, this.life * 2, this.t * 5) * .88, w = this.s * (1 + Math.sin(this.q * 2.4) * .04), h = w * t.h / t.w * (1 + Math.cos(this.q * 2.4) * .05); if (t.ready) { R.spr(t, this.x, this.y + 5, w * 1.06, h * 1.06, { rot: Math.sin(this.q) * .08, c: col(.34, .52, .12, a * .5) }); R.spr(t, this.x, this.y, w, h, { rot: Math.sin(this.q) * .08, c: col(.78, .95, .45, a), }); } }
}
const GREEN = [.74, .92, .42];
function sniff(g, c) { g.snfT = W.t + 10; c.nose = g; c.vx *= .2; c.vy *= .2; if (g.slot || !g.held) g.lookAt = c; let n = 0; const s = () => { if (n++ < 3) { S.play('snort', { x: g.x, v: .2, p: 1.7 * g.low }); g.s.squash(-170); g.s.poke(g.pt('o', A).x, A.y, 150, .12); W.after(.2, s, g); } }; s(); g.say(['킁킁!'], { again: 20 }); W.after(.95, () => { g.sneeze(); W.after(.55, () => { if (g.lookAt === c) g.lookAt = null; if (c.dead) return; const o = g.pt('o', A); c.vx = Math.sign(c.x - o.x || 1) * 520; c.vy = -160; c.life = Math.min(c.life, 1.3); }, g); }, g); }
W.on('blow', (x, y, d, k) => { for (const c of clouds) if (Math.hypot(c.x - x, c.y - y) < 300) c.vx += d * 380 * Math.min(1.5, k); });
W.on('tapEmpty', (x, y) => { for (const c of clouds) if (Math.hypot(c.x - x, c.y - y) < c.s * .5 + 14) { c.life = Math.min(c.life, .3); S.play('poof', { x, v: .5 }); FX.poof(x, y, .8, GREEN); } });
// 물속 방귀: 방울이 뽀로로록 올라와 물 위에서 하나씩 뿡. 큰 것 하나는 초록 방울이 되어 떠올라요
const rise = q => { const w = W.waterAt(q.x, q.y + 6); if (w && q.y < w.bottom) return; q.life = 0; S.play('fart', { x: q.x, v: .26, p: rnd(1.35, 1.9), gap: .06 }); FX.ring(q.x, q.y, 70, GREEN, .3, .8); puff(q.x, q.y, 0, -90, 16, 60, .6, GREEN, .6); const u = W.waterAt(q.x, q.y + 20); if (u && u.poke) u.poke(q.x, -190, 22); };
class StinkBub extends Bubble { pop(q) { const d = this.dead, { x, y, r } = this; super.pop(q); if (d || q) return; S.play('fart', { x, v: .7, p: 1.15 }); W.add(new Stink(x, y, clamp(r * 2, 80, 130), null)); } draw(R) { FX.icon(K.ball, this.x, this.y, this.r * 2.1, [.70, .95, .35], .30); super.draw(R); } }
W.on('toot', (f, k) => {
  const w = f.inW && !f.inW.off ? f.inW : null, e = f.eff.get('gas'), y = f.s.cy + f.h * .3; if (w) { const n = 4 + k * 5 | 0; S.play('bubble', { x: f.x, v: .7, p: .9 }); for (let i = 0; i < n; i++) { const q = FX.add({ k: K.bubble, x: f.s.cx + rnd(-.42, .42) * f.w, y: Math.min(f.s.cy + f.h * .3, w.bottom - 16), vy: -rnd(110, 170), g: -90, s0: 12, s1: rnd(26, 50), life: 3, c: e ? [.78, 1, .5] : WHITE, st: i * .11, wob: 12, fout: 0, fn: rise }); if (q) q.z = 1; } if (e) W.after(.5, () => { const b = W.add(new StinkBub(f.s.cx + rnd(-90, 90), w.surf(f.s.cx) - 10, rnd(48, 70), rnd(-30, 30), -50)); b.life = 9; }, f); }
  if (!e) return; if (has(f, 'fire')) { ignite(f); return; } W.after(0, () => { const m = Math.sqrt(2 * G * Math.max(240, f.s.cy + 50)); if (f.mode === 'free' && f.s.vcy < -m) f.s.setV(f.s.vcx, -m); }, f); e.jet = .55; e.up = 0; f.coat && (f.coat.belly = .1); const bg = has(f, 'big') && k > .5; if (bg) king(f, y); if (has(f, 'pop')) { S.play('popcorn', { x: f.x, v: .7 }); for (let i = 0; i < 11; i++) cornAt(f.s.cx + rnd(-40, 40), y, rnd(-560, 560), -rnd(140, 620), f, i * .025); } if (w) return; const m = bg ? 3 : k > 1.1 ? 2 : 1; for (let i = 0; i < m; i++) W.after(.06 + i * .16, () => { const c = W.add(new Stink(f.s.cx + rnd(-30, 30), Math.min(690, y + i * 20), (rnd(96, 118) + 34 * Math.min(2, k)) * (bg ? 1.5 : 1), f)); c.vx += rnd(-90, 90); }, f);
});

// 커짐 + 방귀 = 대왕 방귀: 온 방이 부르르, 친구들이 붕 떴다가 까르르
function king(f, y) {
  const x = f.s.cx; W.shake(9); S.play('fart', { x, v: .95, p: .5, d: .03, gap: 0 }); S.play('thud', { x, v: .6, p: .7 }); FX.ring(x, y, 1000, GREEN, .6, .8); FX.ring(x, y, 620, WHITE, .45, .7); for (let i = 0; i < 10; i++) { const d = i % 2 ? 1 : -1; puff(x + d * 60, y + rnd(-20, 40), d * rnd(300, 760), -rnd(10, 160), 40, rnd(120, 200), rnd(.6, 1.1), i % 3 ? GREEN : [.92, 1, .75], .8); }
  around(f, 900, g => { const d = Math.sign(g.s.cx - x) || 1; if (loose(g) && !g.air) { g.s.push(d * rnd(180, 380), -rnd(320, 520)); g.flew = true; } else { g.s.wobble(d * 420); g.s.push(d * 90, -160); } g.gape(.7, 1.8); W.after(rnd(.9, 1.3), () => g.laugh(true), g); }); for (const t of W.things) if (!t.isFriend && t.on && !t.slot && !t.held && Math.abs(t.x - x) < 900) { t.vy = -rnd(260, 420); t.on = false; t.sleep = 0; } f.say(['대왕 방귀다!', '쿠웅! 깜짝 놀랐지?', '깜짝이야, 히히!'], { again: 12 });
}

// ================= 붙잡기 ================= 매달리기(hang)·꿀로 붙기(glue): 다른 친구의 몸 한 곳을 붙들고 따라다녀요
const links = [];
const linked = f => { for (const L of links) if (L.b === f || L.a === f) return true; return false; };
function link(a, b, kind, u, v, life = 9) { const s = b.s, d = Math.sign(b.s.cx - a.s.cx) || 1; if (b.act) b.act = null; const p = kind === 'hang' ? s.at(.5, .08, A) : s.at(.5 - d * .34, .5, A), g = s.grab('lk', p.x, p.y, .28); g.k = .16; g.slack = .8; const L = { a, b, g, kind, u, v, t: life, d, q: rnd(6), n: 0, ox: 0 }; links.push(L); b.calm = W.t + 30; return L; }
function unlink(L, how) { const i = links.indexOf(L); if (i < 0) return; links.splice(i, 1); const b = L.b; b.s.drop('lk'); b.s.want = 0; b.s.right = 1; if (b.mode === 'free') b.lane = W.laneFor(b.s.cx, b.s.cy + b.s.foot, b); if (how) { S.play('pop', { x: b.x, v: .6, p: rnd(1.1, 1.5) }); if (L.kind === 'glue') { FX.burst(K.drop, b.s.cx - L.d * b.w * .3, b.s.cy, 6, { sp: 260, s: 15, g: 1100, life: .5, c: gooC(L.a) }); b.s.wobble(L.d * 380); } if (b.mode === 'free' && !b.s.byHand) b.s.push(L.d * rnd(120, 240), -rnd(160, 300)); } }
function linkTick(L, dt) {
  const { a, b, g } = L; L.t -= dt; L.n += dt; const on = q => q.b === a && q.kind === 'glue', st = has(a, 'sticky') || has(b, 'sticky') || links.some(on), up = has(a, 'float') || a.mode === 'held' || links.some(on); if (a.dead || b.dead || a.hide || a.glass || b.glass || b.mode !== 'free' && b.mode !== 'held' || b.slot || a.mode === 'bubble') { unlink(L, 0); return; } if (b.mode === 'held' || L.t <= 0 || L.kind === 'hang' && (!has(a, 'float') || a.slot) || L.kind === 'glue' && !st) { unlink(L, 1); return; }
  if (L.kind === 'glue' && !up) { L.gr = (L.gr || 0) + dt; if (L.gr > 2.4) { unlink(L, 1); return; } } else L.gr = 0; if (L.kind === 'glue') { let hit = false; for (const M of links) { if (M === L) break; if (M.kind === 'glue' && Math.abs(b.s.cx - M.b.s.cx) < (b.w + M.b.w) * .30 && Math.abs(b.s.cy - M.b.s.cy) < (b.h + M.b.h) * .28) hit = true; } if (hit) L.ox = Math.min(b.w * .8, L.ox + dt * 190); } const p = a.s.at(L.u, L.v, A); g.tx = p.x + (L.kind === 'hang' ? 0 : L.d * (b.w * .10 + L.ox)); if (L.kind === 'glue') g.tx = L.d > 0 ? Math.min(g.tx, W.view.x + W.view.w - b.w * .84) : Math.max(g.tx, W.view.x + b.w * .84);
  g.ty = p.y + (L.kind === 'hang' ? 58 : 0); b.lane = a.lane; b.z = Math.max(b.lane, a.z - 1 - L.n * .001); b.s.want = L.kind === 'hang' ? clamp(-b.s.vcx * .0008, -.4, .4) + Math.sin(W.t * 2.2 + L.q) * .10 : L.d * .12; if (L.kind === 'glue') { const q = b.s.a - TAU * Math.round(b.s.a / TAU); b.s.w0 += (-q * 150 - b.s.w0 * 9) * dt; }
  if (L.kind === 'hang') { const q = b.s.a - TAU * Math.round(b.s.a / TAU); b.s.w0 += ((b.s.want - q) * 70 - b.s.w0 * 5) * dt; b.want1 = Math.max(b.want1 || 1, 1.5); if (L.n > .5 && b.s.cy + b.s.foot > b.lane - 10) { unlink(L, 0); S.play('hop1', { x: b.x, v: .2 }); b.s.setV((L.u < .5 ? -1 : 1) * 260, -330); b.unT = W.t + 3; b.laugh(true); return; } }
}
W.on('pick', f => { for (const L of links.slice()) if (L.b === f) unlink(L, 1); });

// ================= 꿀 실 =================
const threads = Array.from({ length: 16 }, () => ({ on: false, f: null, g: null, u: 0, v: 0, gu: 0, gv: 0, x: 0, y: 0, lim: 110, w: 9, sn: 0 }));
function thread(f, u, v, x, y, lim, g, gu, gv, w = 9) { let q = null; for (const t of threads) if (!t.on) { q = t; break; } if (!q) return; q.on = true; q.sn = 0; q.t = q.age = 0; q.f = f; q.g = g || null; q.u = u; q.v = v; q.gu = gu || .5; q.gv = gv || .5; q.x = x; q.y = y; q.lim = lim; q.w = w; }
function threadTick(q, dt) {
  if (q.sn > 0) { q.sn += dt * 5.5; if (q.sn >= 1) q.on = false; return; } if (q.f.dead || q.f.glass || q.f.hide || q.f.slot && !q.g || q.g && q.g.dead) { q.on = false; return; } const a = q.f.s.at(q.u, q.v, A), b = q.g ? q.g.s.at(q.gu, q.gv, B) : null, x = b ? b.x : q.x, y = b ? b.y : q.y, d = Math.hypot(a.x - x, a.y - y); q.t = d < 44 ? q.t + dt : 0; if (q.t > (b ? 3 : 1)) { q.on = false; return; } if ((q.age += dt) > 8 || !b && !(q.f.coat && q.f.coat.honey)) { q.sn = .01; return; } if (d < q.lim) return;   // 꿀이 다 떨어졌거나 오래된 실은 조용히 줄어들어요
  q.sn = .01; S.play('popone', { x, v: .4, p: rnd(1.2, 1.8), gap: .03 }); FX.burst(K.ball, (a.x + x) / 2, (a.y + y) / 2, 3, { sp: 170, s: 12, s1: 9, g: 900, life: .45, c: gooC(q.f) }); q.f.s.wobble(clamp(a.x - x, -40, 40) * 2.4);
}
// 양 끝은 굵고 가운데는 가늘게. 끊긴 뒤에는 남은 반쪽이 동그란 끝을 달고 줄어들어요
function drawThread(R, q) {
  const a = q.f.s.at(q.u, q.v, A), b = q.g ? q.g.s.at(q.gu, q.gv, B) : null, ex = (b ? b.x : q.x) - a.x, ey = (b ? b.y : q.y) - a.y, d = Math.hypot(ex, ey), k = clamp(d / q.lim, 0, 1), r = q.sn, al = r ? 1 : clamp((d - 24) / 26, 0, 1); if (al <= 0) return;
  const w0 = q.w * lerp(.9, .72, k) * (1 - r * .4), w1 = lerp(q.w * .55, 2.6, Math.sqrt(k)) + r * 3, cx = ex / 2, cy = Math.min(ey / 2 + (1 - k) * 52, 2 * Math.max(0, ey) + 6 - ey / 2), m = w0 + 4, x0 = Math.min(0, cx, ex) - m, x1 = Math.max(0, cx, ex) + m, y0 = Math.min(0, cy, ey) - m, y1 = Math.max(0, cy, ey) + m;
  quad(R, PH, a.x, a.y, x0, y0, x1, y1); const gl = R.gl, U = PH.u; gl.uniform1f(U.uM, gooC(q.f) === MOCHI ? 1 : 0); gl.uniform4f(U.uJ, r, al, w0, w1); gl.uniform4f(U.uB, cx, cy, ex, ey); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); R.calls++; R.cur = null;
}
// 네모 한 장 깔고 그림 만드는 프로그램 켜기(실·벽 꿀이 함께 써요)
function quad(R, P, x, y, x0, y0, x1, y1) { const gl = R.gl; for (let i = 0; i < 4; i++) { const u = i & 1 ? x1 : x0, v = i & 2 ? y1 : y0; JB[i * 4] = x + u; JB[i * 4 + 1] = y + v; JB[i * 4 + 2] = u; JB[i * 4 + 3] = v; } R.flush(); gl.useProgram(P.p); gl.bindVertexArray(jao); gl.bindBuffer(gl.ARRAY_BUFFER, jb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, JB); gl.uniform4fv(P.u.uV, R.view); }
// 바닥·벽에 남는 자국: 색 발자국, 꿀 자국, 서리 자국
const stains = []; let stI = 0;
function stain(x, y, r, c, life = 9, o) { const q = stains.length < 24 ? stains[stains.push({}) - 1] : stains[stI++ % 24]; q.x = x; q.y = y; q.r = r; q.c = c; q.t = q.T = life; q.k = 0; q.rot = rnd(6); q.wall = o ? o.wall : 0; q.y1 = o ? o.y1 : y; q.asp = o && o.asp || .34; q.pud = o ? o.pud : 0; return q; }

// ================= 효과 정하기 =================
const E = {}, D = {}; let KK = 1, KF = null;   // 세기, 어느 음식에서 왔는지(떡·치즈·옥수수·밥은 꿀·젤리·팝콘·케이크와 조금 달라요)
function def(n, o) { E[n] = o; D[n] = { dur: o.dur, start(f, e) { e.x = n; e.k = KK; e.from = KF; e.T = 0; o.start(f, e, coat(f)); }, tick(f, dt, e) { e.T += dt; if (f.coat) o.tick(f, e, f.coat, dt); }, end(f, e) { if (o.end) o.end(f, e, coat(f)); }, again(f, e) { e.from = KF; e.k = Math.min(2.4, Math.max(e.k, KK) + .35); if (o.again) o.again(f, e, coat(f)); } }; }
const LONG = { fire: 11, ice: 12, gas: 17, big: 24, small: 24, float: 15, sticky: 17, glow: 20, color: 19, jelly: 15, pop: 9, seeds: 11, beard: 16 };

// ---- 1. 고추: 불 ---- 아래에서 얼굴까지 빨개지고 귀에서 김이 칙칙 → 푸슈욱! 손에 들면 손이 가는 쪽으로 뿜어요
def('fire', {
  dur: 11, start(f, e) { e.w = 0; e.b = 0; e.nb = 1; e.q = 0; e.n = 0; f.gape(.4, 1.5); S.play('matchlit', { x: f.x, v: .6 }); f.s.squash(-220); },
  again(f, e, c) { if (e.T > 1) { c.tl = 0; c.aim(0, -1); e.b = 1.2; e.big = 1; S.play('firework', { x: f.x, v: .5, p: .8 }); } },
  tick(f, e, c, dt) {
    untint(f, dt); if (f.glass || f.mode === 'bubble' || has(f, 'rocket')) return; const z = zz(f);
    if (e.T < 1.05) { c.shiver = Math.max(c.shiver, .3 + e.T); f.want1 = 1 + .34 * e.T; c.cheekTo = .3 * e.T; if (e.T > .4) { S.keep('ear' + f.id, 'spray', .5, 1.5, f.x); if ((e.q -= dt) < 0) { e.q = .055; for (const d of [-1, 1]) { f.s.at(.5 + d * .30, .10, A); puff(A.x + d * 10, A.y, d * rnd(150, 300), -rnd(70, 170), 12, 48, .48, WHITE, .9, z); } } } return; }
    if (!e.go) { e.go = 1; e.b = 1; c.cheekTo = 0; c.seek(); f.say(['앗, 매워 매워!', '입에서 불이 나와!', '화르르! 불이다!', '매워! 물을 줘요!', '깜짝이야!'], { again: 25 }); gaze(f); f.s.squash(-320); }
    const last = e.t < 1.2 ? .6 : 1, pw = (.80 + .16 * e.k) * last; e.wt = (e.wt || 0) - dt; if (e.w > 0 && e.wt < 0) { e.wt = .4; e.w = Math.max(0, e.w - .05); }
    if (f.mode === 'held') { breath(f, 'fire', f.ptr, pw); e.nb = .8; e.b = 0; } else if (e.b > 0) { e.b -= dt; breath(f, 'fire', null, pw * (e.big ? 1.25 : 1)); if (e.b <= 0) e.big = 0; } else if ((e.nb -= dt) < 0) { e.nb = rnd(1.2, 2); e.b = rnd(.6, .95); c.seek(); S.play('matchlit', { x: f.x, v: .2, p: 1.2 }); f.s.squash(-260); f.s.wobble(-c.ax * 200); }
    else if ((e.q -= dt) < 0) { e.q = .1; f.pt('m', A); FX.add({ k: K.flame, x: A.x + rnd(-6, 6), y: A.y + 4, vy: -rnd(50, 110), s0: 20, s1: 6, life: .3, c: pick(EMBER), a: .95, rot: rnd(-.3, .3), z }); if (chance(.3)) puff(A.x, A.y - 14, rnd(-20, 20), -70, 10, 40, .7, [.9, .9, .92], .45, z); }
  },
  // 톡: 왼쪽·오른쪽으로 번갈아 푸슉, 세 번째는 화산처럼 위로
  tap(f, e, c) { if (e.T < 1) return true; const n = ++e.n % 3; c.tl = 0; c.aim(n === 1 ? 1 : n ? -1 : 0, n ? -.12 : -1); e.b = n ? .5 : .9; e.big = !n; S.play('matchlit', { x: f.x, v: .5, p: 1.1 }); f.s.squash(-300); return true; },
  // 문지르면 그쪽으로 불이 따라 나와요
  rub(f, e, c, u, v, l, p, t) { if (t || e.T < 1 || f.mode === 'held') return; breath(f, 'fire', p, .75); e.nb = 1; },
  wet(f, e) { if (e.wn === W.n) return; e.wn = W.n; e.w += W.dt * 1.9; if (chance(.4)) hiss(f.s.cx + rnd(-.3, .3) * f.w, f.s.cy - f.h * .3, .3, 2); if (e.w > 1) douse(f); },
  water(f, e, c, w) { if (e.T < .3) return; warm(w, W.dt * (e.wet ? .62 : 0) + (e.wet ? 0 : .35)); if (!e.wet) { hiss(f.s.cx, w.y, 1.6); e.t = Math.min(e.t, 2.2); } e.wet = 1; if (chance(W.dt * 8)) hiss(f.s.cx + rnd(-.5, .5) * f.w, w.y, .5); },
  end(f, e, c) { c.jt = 0; c.cheekTo = 0; if (e.quiet) return; f.pt('m', A); if (e.wet) { douse(f); f.shut = 1.2; W.after(.5, () => f.laugh(true), f); return; } if (e.cold) return; f.gape(.5, 1.5); S.play('burp', { x: f.x, p: 1.1 * f.low }); for (let i = 0; i < 3; i++) FX.add({ k: K.ring, x: A.x, y: A.y - 10, vy: -90 - i * 26, vx: rnd(-10, 10), s0: 16, s1: 80 - i * 14, life: 1.1, c: [.86, .86, .9], a: .7, asp: .6, st: i * .16, z: zz(f) }); f.s.squash(-200); },
});

// ---- 2. 아이스크림: 얼음 ---- 머리부터 서리가 내려와 덜덜. 바닥에서는 쭈르륵, 톡하면 고드름이 똑, 문지르면 사르르
function crack(f, e, n) { const c = f.coat; if (!c || !e) return; if (c.icl > 0) { c.icl--; const a = f.an, u = ICL[c.icl][0] / 480 + ICL[c.icl][1] / 960; f.s.at(a.f[0] + (u - .5) * .56, a.f[1], A); FX.add({ k: K.tri, x: A.x, y: A.y + f.h * .10, vx: rnd(-120, 120), vy: -120, g: 1500, rot: 3.14, vr: rnd(-6, 6), s0: 34, s1: 26, life: .9, c: [.76, .92, 1], floor: f.lane, bn: .4, z: zz(f) }); } c.frost = Math.max(0, c.frost - .16 * n); shards(f.s.cx + rnd(-.3, .3) * f.w, f.s.cy - rnd(.3) * f.h, 5, zz(f)); }
const ICL = [[34, 66], [122, 74], [200, 86], [314, 82], [414, 66]];     // 고드름 다섯 개가 그림에서 있는 자리(왼쪽, 폭)
def('ice', {
  dur: 12, start(f, e, c) { e.hp = 6; e.sh = 1; e.rb = 0; e.w = 0; e.sl = rnd(1.4, 2.2); e.br = 1; c.frost = 1; c.icl = 5; f.slip = true; S.play('freeze', { x: f.x, v: .8 }); f.gape(.6, 1.35); f.s.squash(-200); W.after(1, () => has(f, 'ice') && f.say(['오들오들, 추워!', '으악, 차가워!'], { again: 20 }), f); }, again(f, e, c) { e.hp = 6; c.icl = 5; c.frost = 1; e.T = .4; S.play('freeze', { x: f.x, v: .7 }); },
  tick(f, e, c, dt) {
    untint(f, dt); f.slip = true; const s = f.s, z = zz(f); if (f.glass || f.mode === 'bubble') return; e.sh -= dt; if (e.sh < -.7) { e.sh = rnd(.5, 1.1); if (e.T > 1) S.play('ice', { x: f.x, v: .16, p: 1.7 }); } if (e.sh > 0) { c.shiver = Math.max(c.shiver, 1); if (chance(dt * 11)) S.play('clack1', { x: f.x, v: .13, p: 1.9, gap: .07 }); }
    if (e.T > .8) { if (f.mode === 'held') { breath(f, 'ice', f.ptr, .84 + .14 * e.k); e.br = 1; } else if ((e.br -= dt) < 0) { e.br = rnd(1.3, 2); f.gape(.3, 1.3); f.pt('m', A); const d = f.an.m[0] > .5 ? 1 : -1; for (let i = 0; i < 4; i++) puff(A.x + d * 8, A.y, d * rnd(50, 130), -rnd(10, 50), 10, 46, rnd(.6, 1), WHITE, .85, z); } }
    // 바닥이 얼음판이라도 된 듯 이따금 쭈르륵
    if (loose(f) && !f.air && e.T > 1 && !linked(f)) { if ((e.sl -= dt) < 0) { e.sl = rnd(2.2, 3.6); const v = W.view, h = W.friends.find(g => has(g, 'fire') && Math.abs(g.s.cx - f.s.cx) < 1000 && Math.abs(g.s.cx - f.s.cx) > 260), d = h ? Math.sign(h.s.cx - f.s.cx) : f.s.cx < v.x + v.w * .3 ? 1 : f.s.cx > v.x + v.w * .7 ? -1 : chance(.5) ? 1 : -1;   // 불 뿜는 친구가 있으면 그 곁으로
      s.push(d * rnd(420, 620), 0); e.gl = .9; S.play('slide', { x: f.x, v: .2, p: 1.1 * f.low }); f.gape(.7, 1.6); } if (Math.abs(s.vcx) > 140) { s.want = clamp(-s.vcx * .0007, -.3, .3); if (chance(dt * 22)) FX.add({ k: K.snow, x: s.cx - Math.sign(s.vcx) * f.w * .35, y: f.lane - 4, vx: s.vcx * .1, vy: -rnd(30, 90), g: 160, s0: 17, s1: 7, life: .55, a: .9, vr: 3 }); } else if (e.gl > 0) { e.gl = 0; s.want = 0; } }
  },
  tap(f, e, c, z, p) { if (e.T < .6) return true; S.play('icecrack', { x: f.x, v: .5, p: 1.6 - (6 - e.hp) * .1 }); crack(f, e, 1); shards(p.x, p.y, 4, zz(f)); f.s.wobble(rnd(-200, 200)); if (--e.hp <= 0) { e.broke = 1; e.t = 0; } return true; },
  rub(f, e, c, u, v, l) { e.rb += l; e.ra = (e.ra || 0) + l; S.keep('rubsnow', 'snowrub', clamp(l / 20, .1, .5), 1.1, f.x); c.frost = Math.max(.15, c.frost - l * .0011); if (e.ra > 110) { e.ra = 0; const q = f.s.at(clamp(u, 0, 1), clamp(v, 0, 1), {}); drip(q.x, q.y); FX.burst(K.dot, q.x, q.y, 3, { sp: 190, s: 13, g: 700, life: .45, c: [.94, .98, 1], z: zz(f) }); crack(f, e, .6); } if (e.rb > 760) { e.melt = 1; e.t = 0; } },
  land(f, e, c, v) { if (v > 420) { shards(f.x, f.lane - 10, 5); S.play('ice', { x: f.x, v: .4 }); } }, wet(f, e, c) { if (e.wn === W.n) return; e.wn = W.n; e.w += W.dt * .85; c.frost = Math.max(.15, c.frost - .03); if (e.w > 1) { e.melt = 1; e.t = 0; } }, water(f, e, c, w) { if (e.T > .4) warm(w, -W.dt * .85); }, picked(f, e) { e.gl = 0; },
  end(f, e, c) { f.slip = false; f.s.want = 0; const n = c.icl; if (e.quiet) { c.icl = 0; return; } for (let i = 0; i < n; i++) crack(f, e, 0); c.icl = 0; if (e.broke) { S.play('icecrack', { x: f.x, v: 1, p: .85 }); shards(f.s.cx, f.s.cy, 16, zz(f)); f.s.squash(-420); f.s.wobble(420); } else { S.play('drip', { x: f.x, v: .7 }); for (let i = 0; i < 8; i++) drip(f.s.cx + rnd(-.45, .45) * f.w, f.s.cy + rnd(-.4, .3) * f.h); f.skin.put('wet', .5, .4, .3, .5); f.s.wobble(260); } W.after(.3, () => { if (loose(f)) f.hop(0, 1.4); f.laugh(true); }, f); },
  over(f, e, c, R) {
    const t = T.icicle, k = smooth(.35, .95, e.T); if (!t.ready || !c.icl && k < .1) return; const a = f.an, w = f.w * .54, h = w * t.h / t.w; f.s.at(a.f[0] - .08, a.f[1] - .10, A); f.s.at(a.f[0] + .08, a.f[1] - .10, B); if (!e.ik) { const y = f.m.eyes; let v = a.f[1] + .08; if (y) for (const q of y) v = Math.min(v, q[1] - q[3] / 2); e.ik = clamp((v + .21 - a.f[1]) * f.h / h, .5, 1); } const x = (A.x + B.x) / 2, y = (A.y + B.y) / 2, r = Math.atan2(B.y - A.y, B.x - A.x), cs = Math.cos(r), sn = Math.sin(r), al = Math.min(1, k * 1.4) * (.35 + .65 * c.frost);
    for (let i = 0; i < c.icl; i++) { const q = ICL[i], L = k * (1 + .12 * Math.sin(W.t * 40 + i) * Math.min(1, c.shiver)), ox = ((q[0] + q[1] / 2) / 480 - .5) * w, oy = h * .04; UVI[0] = q[0] / 480; UVI[2] = (q[0] + q[1]) / 480; SPO.rot = r; SPO.c = col(1, 1, 1, Math.min(1, k * 1.4)); R.spr(t, x + ox * cs - oy * sn, y + ox * sn + oy * cs, q[1] / 480 * w, h * (i === 2 ? .54 : .56) * L * e.ik, SPO); } SPR.rot = r; SPR.c = col(1, 1, 1, al); R.spr(t, x + h * .26 * sn, y - h * .26 * cs, w, h * .37 * (.4 + .6 * k), SPR);
  },
});
const UVI = [0, .30, 1, 1], SPO = { ay: 0, uv: UVI, rot: 0, c: 0 }, SPR = { ay: 0, uv: [0, 0, 1, .37], rot: 0, c: 0 };

// ---- 3. 고구마: 방귀 ---- 배가 부글부글. 걸을 때마다 뿡, 톡하면 뿡 하고 붕, 꾹 눌렀다 떼면 로켓처럼
const mini = (f, v = .5) => { S.play('fart', { x: f.x, v, p: clamp(rnd(1.2, 1.7) * f.low, .8, 2), gap: .12 }); const x = f.s.cx + rnd(-20, 20), y = f.s.cy + f.h * .34; for (let i = 0; i < 3; i++) puff(x, y, rnd(-130, 130), rnd(-40, 30), 16, 58, .5, GREEN, .7, zz(f)); };
def('gas', {
  dur: 17, start(f, e) { e.up = 0; e.rb = 0; e.st = 0; e.jet = 0; f.effect('fart', { dur: 17 }); S.play('tummy', { x: f.x, v: .9 }); f.shut = .5; }, again(f, e, c) { e.up = Math.min(.4, e.up + .2); f.effect('fart', { dur: 17 }); S.play('tummy', { x: f.x, v: .9, p: .8 }); c.bellyV += 5; },
  tick(f, e, c, dt) {
    // 꼬륵, 꼬르륵, 꾸르르륵: 세 번에 나눠 볼록해져요
    const n = Math.min(3, e.T / .42 | 0); if (n > e.st) { e.st = n; c.bellyV += 4.5; S.play('bubble', { x: f.x, v: .5, p: 1.3 - n * .2 }); f.s.squash(-150); if (n === 3) f.gape(.4, 1.4); } const g = f.chg > 0 ? f.chg : 0; c.bellyTo = e.st * .23 + e.up * 1.2 + g * .40 + .04 * Math.sin(W.t * 6); c.cheekTo = g * .32; if (g > .1) { c.shiver = Math.max(c.shiver, g * .8); if (!f.inW && chance(dt * 20 * g)) puff(f.s.cx + rnd(-.3, .3) * f.w, f.s.cy + f.h * .36, rnd(-90, 90), -20, 10, 34, .4, GREEN, .6, zz(f)); }
    if (e.T > 1.4 && chance(dt * .5) && f.mode !== 'held') { S.play('tummy', { x: f.x, v: .2, p: rnd(.9, 1.3), gap: 1.5 }); c.bellyV += 3; } if (e.jet > 0) { e.jet -= dt; f.s.at(.5, .96, A); if (!f.inW && (f.s.vcy < 60 || f.slot)) for (let i = 0; i < 2; i++) puff(A.x + rnd(-14, 14), A.y, rnd(-70, 70), rnd(120, 300), 24, 78, .45, i ? GREEN : [.92, 1, .75], .8, zz(f)); }
    if (step(f, e, 74) && e.T > 1.3 && f.act) { mini(f, .32); c.bellyV += 4; f.s.push(Math.sign(f.act.x - f.x || 0) * 80, -90); } if (e.up > .30 && !(f.chg > 0) && e.T > 2) { e.up = 0; f.chg = 1.4; f.toot(); }
  },
  land(f, e, c, v) { if (e.T > 1.3 && !(f.mode === 'held')) { mini(f, clamp(.25 + v / 1600, .25, .6)); c.bellyV += 4; if (f.act) f.s.push(Math.sign(f.act.x - f.x || 0) * 90, 0); } },
  tap(f, e, c) { if (e.T < 1.2) { c.bellyV += 6; S.play('tummy', { x: f.x, v: .5, p: 1.2 }); return true; } f.chg = .62 + .16 * e.k; f.toot(); c.bellyV -= 6; return true; }, hold(f, e) { if (e.T < 1.2) return true; f.chg = .01; return true; },
  // 배를 문지르면 꾸르륵 점점 차올라 저절로 뿌웅
  rub(f, e, c, u, v, l, p, t) { if (t || v < .4 || e.T < 1.2) return; e.rb += l; if (e.rb > 120) { e.rb = 0; e.up += .055; c.bellyV += 5; S.play('tummy', { x: f.x, v: .5, p: 1.35 - e.up, gap: .25 }); f.s.wobble(rnd(-90, 90)); } },
  picked(f, e) { if (e.T > 1.3) mini(f, .5); }, end(f, e, c) { f.uneffect('fart'); c.bellyTo = c.cheekTo = 0; if (e.quiet) return; mini(f, .35); f.shut = .8; W.after(.25, () => f.laugh(), f); },
});

// ---- 4. 케이크·쿠키: 커지기·작아지기 ---- 세 번에 나눠 쑥쑥쑥, 뿅뿅뿅. 몸무게도 함께 바뀌어요
const BASE = f => f.c0 || f.c;
function setSize(f, k) { if (!f.front) { f.grow(k); return; } const o = f.sizeTo, up = k > f.base; f.base = k; if (f.slot && f.slot.key === 'tub') f.front = clamp(350 / (f.H0 * k), 1, 1.28); const t = Math.max(k * .8, Math.min(k * f.front, 520 / f.H0)); f.grow(up ? t : Math.min(t, o)); }
const sizeNow = f => f.front ? f.base : f.sizeTo;
function weigh(f, k) { const c = BASE(f); if (Math.abs(k - 1) < .03) { f.c = c; f.c0 = null; } else { f.c0 = c; f.c = { ...c, wt: c.wt * Math.pow(k, 2.2), hop: c.hop * (k > 1 ? .8 : 1.15), sp: c.sp * (k > 1 ? .78 : 1.6) }; } f.s.lag = clamp(.62 / Math.sqrt(f.c.wt), .28, .85); }
// 커진 채로 앉은 친구는 자리에 맞춘 배율이 작아져 있어요. 제 크기로 돌아올 때 쪼그라들지 않게 고쳐 둬요
function sizer(c, b, n = 3) { const f = c.f; if (f.front && f.front !== c.fr) { if (f.slot && f.slot.fit1) f.front = f.slot.fit1(f); else if (f.base > 1.05) f.front = clamp(f.front * f.base, .4, 1.3); c.fr = f.front; } c.sz = { a: sizeNow(f), b, i: 0, n, t: .02 }; }
function sizeTick(c, dt) { const f = c.f, z = c.sz; z.t -= dt; if (z.t > 0) return; z.t = .36; const k = lerp(z.a, z.b, ++z.i / z.n), up = z.b > z.a; setSize(f, k); weigh(f, k); S.play(up ? 'grow' : 'shrink', { x: f.x, v: up ? .33 : .5, p: (up ? 1.15 - z.i * .13 : .9 + z.i * .16) }); f.s.squash(up ? -460 : 420); FX.ring(f.s.cx, f.s.cy, f.h * (up ? 1.5 : 1.1), up ? [1, .92, .6] : [.75, .9, 1], .35, .85); for (let i = 0; i < 4; i++) puff(f.s.cx + rnd(-.5, .5) * f.w, f.s.cy + rnd(-.4, .4) * f.h, rnd(-90, 90), rnd(-90, 30), 18, 60, .45, WHITE, .75, zz(f)); if (up && f.inBub) f.inBub.R = Math.max(f.inBub.R, f.H0 * k * .60); if (up && z.i > 1) room(f, k); if (z.i >= z.n) c.sz = null; }
// 커지는 친구 옆에서는 폴짝 비켜나 자리를 내줘요
function room(f, k) { const v = W.view, w = f.W0 * k; for (const g of W.friends) { if (g === f || !loose(g) || Math.abs(g.lane - f.lane) > 110) continue; const d = g.s.cx < f.s.cx ? -1 : 1, n = (w + g.w) * .46 - Math.abs(g.s.cx - f.s.cx); if (n < 12) continue; g.act = null; if (g.s.cx + d * n < v.x + 60 || g.s.cx + d * n > v.x + v.w - 60) continue; g.s.push(d * clamp(n * 3, 130, 460), -340); g.gape(.4, 1.5); S.play('hop1', { x: g.x, v: .2, gap: .1 }); } }
// 쿵! 커다란 발걸음에 옆 친구와 물건이 들썩
function quake(f, v) { if (f.qkT > W.t) return; f.qkT = W.t + .22; const k = clamp(.35 + v / 900, .35, 1.3); W.shake(3 + 4 * k); S.play('thud', { x: f.x, v: v < 100 ? .2 : .35 + .4 * k, p: .85 }); FX.dust(f.x, f.lane - 3, .8 + k); for (const t of W.things) { if (t === f || t.held || Math.abs(t.x - f.x) > 520) continue; if (t.isFriend) { if (loose(t) && !t.air && !has(t, 'big')) { t.s.push(0, -170 - 190 * k); t.shut = .3; } } else if (t.on && !t.slot) { t.vy = -130 - 190 * k; t.on = false; t.sleep = 0; } } }
def('big', { dur: 24, start(f, e, c) { e.K = clamp(1.30 + .30 * e.k, 1.45, 1.7); sizer(c, e.K); if (e.from === 'rice') { S.play('thud', { x: f.x, v: .5, p: 1.25 }); S.play('tummy', { x: f.x, v: .45, p: .7, d: .12 }); } else S.play('boing', { x: f.x, v: .7, p: .55 }); f.gape(1.2, 1.6); W.after(1.15, () => { if (!has(f, 'big')) return; gaze(f, 640, true); quake(f, 500); f.say(['커졌다!', '엄청 크다!', '쿠웅! 깜짝 놀랐지?'], { again: 25 }); }, f); }, again(f, e, c) { e.K = 1.7; c.bellyTo = c.cheekTo = 0; sizer(c, e.K, 1); quake(f, 300); }, tick(f, e, c) { const r = e.from === 'rice'; if (r && !has(f, 'gas')) { c.bellyTo = .62 * Math.min(1, e.T); if (!has(f, 'seeds')) c.cheekTo = .34 * Math.min(1, e.T); } if (step(f, e, 96) && e.T > 1.2 && !f.inW) { quake(f, 40); if (r) c.bellyV += 5; } }, land(f, e, c, v) { if (e.T > 1 && !f.slot) quake(f, v); if (e.from === 'rice') c.bellyV += 6; }, tap(f, e, c, z, p, n) { if (e.from === 'rice') c.bellyV -= 9; c.jig = Math.max(c.jig, .3); S.play('boing', { x: f.x, v: .35, p: e.from === 'rice' ? .8 : .6 }); if (n % 4 === 0 && loose(f) && !f.air) { f.hop(0, 1.6); return true; } }, end(f, e, c) { c.bellyTo = c.cheekTo = 0; if (e.quiet) return; sizer(c, 1); f.shut = .5; } });
def('small', {
  dur: 24, start(f, e, c) { e.K = clamp(.62 - .10 * e.k, .5, .58); sizer(c, e.K); f.gape(.8, 1.4); W.after(1.15, () => { if (has(f, 'small')) { f.say(['작아졌다!', '꼬마가 됐네!', '깜짝이야, 히히!'], { again: 25 }); around(f, 460, g => { if (!g.held) { g.lookAt = f; W.after(1.6, () => { if (g.lookAt === f) g.lookAt = null; }, g); } }); } }, f); }, again(f, e, c) { e.K = .5; sizer(c, e.K, 1); },
  // 총총총: 가만히 못 있고 여기저기 뛰어다녀요
  tick(f, e, c, dt) { if (e.T > .5 && f.air && f.mode === 'free' && !f.slot && !f.glass && f.s.vcy > 60) cupFor(f, true); if (e.T > 1.2 && loose(f) && !f.air && !f.act && !(f.look) && (e.q = (e.q || 0) - dt) < 0) { e.q = rnd(1, 2.4); const v = W.view, d = f.x < v.x + 260 ? 1 : f.x > v.x + v.w - 260 ? -1 : chance(.5) ? 1 : -1; f.walk(clamp(f.x + d * rnd(120, 300), v.x + 90, v.x + v.w - 90)); } },
  tap(f) { S.play('squeak', { x: f.x, v: .6, p: 1.35 }); if (loose(f)) f.launch(rnd(-120, 120), -620, chance(.5) ? 7 : -7); f.laugh(); return true; }, end(f, e, c) { if (e.quiet) return; sizer(c, 1); },
});

// ---- 5. 솜사탕: 뜨기 ---- 몸이 폭신한 구름빛이 되어 두둥실. 손에 들면 실에 묶은 풍선처럼 따라오고, 친구가 발을 잡고 함께 떠요
def('float', {
  dur: 15, start(f, e, c) { e.p = rnd(6); e.hx = f.s.cx; e.vx = 0; e.rd = rnd(1.6, 2.4); e.sl = 0; S.play('blow', { x: f.x, v: .8, p: .85 }); S.play('magic', { x: f.x, v: .25, p: 1.5, d: .25 }); f.gape(.7, 1.5); for (let i = 0; i < 6; i++) puff(f.s.cx + rnd(-.5, .5) * f.w, f.s.cy + rnd(-.4, .4) * f.h, rnd(-60, 60), -rnd(30, 90), 30, 90, rnd(.6, 1), i % 2 ? [1, .80, .91] : [.80, .91, 1], .85, zz(f)); W.after(1.1, () => { if (has(f, 'float')) { f.say(['둥실둥실!', '풍선 같아!', '둥둥 떠오른다!', '으아~ 간지러워! 빙글빙글~', '히히!'], { again: 25 }); gaze(f); } }, f); }, again(f, e) { e.rd = Math.min(e.rd, .4); S.play('magic', { x: f.x, v: .5, p: 1.2 }); },
  tick(f, e, c, dt) {
    const s = f.s, big = has(f, 'big'); c.puffTo = big ? .12 : .05; if (f.glass || f.mode === 'bubble' || has(f, 'rocket')) return; if (e.T < .6) { c.puffTo = -.03; return; }
    if (f.slot) { e.sl += dt; s.grav = G; if (s.vcy > -240) s.push(0, -G * 1.15 * dt); if (e.sl > 1) { const q = f.slot; f.leave(); e.sl = 0; s.push(0, -420); S.play('pop', { x: f.x, v: .35 }); if (q.key === 'tub') f.skin.put('wet', .5, .8, .4, .4); } return; } e.sl = 0; const p = f.ptr;
    if (f.mode === 'held' && p) {
      // 풍선 줄: 발목을 실에 매달고 손가락 위에 둥둥. 손이 가면 뒤늦게 기울며 따라와요
      s.grav = 0; e.vx += ((p.x - e.hx) * 46 - e.vx * 6.5) * dt; e.hx += e.vx * dt; e.ln = Math.min(1, (e.ln || 0) + dt * 2.5); const L = (118 + 26 * Math.sin(W.t * 1.7 + e.p) * .3) * e.ln; for (const g of s.grabs) if (g.id === p.id) { if (!g.f0) g.f0 = [g.k, g.slack, g.gx / f.w, g.gy / f.h]; g.k = .09; g.slack = .3; g.gx = 0; g.gy = s.foot * .86; g.tx = e.hx + Math.sin(W.t * 1.3 + e.p) * 9; g.ty = p.y - L - 16 + Math.sin(W.t * 2.1 + e.p) * 6; } s.want = clamp((e.hx - p.x) * .0042 + e.vx * .0002, -.62, .62); return;
    }
    e.ln = 0; s.grav = 0; e.hx = s.cx; e.vx = 0; f.z = 2400; const v = W.view, land = e.t < 2.4, top = Math.max(f.h * .5 + 34, 218), fl = f.lane - s.foot; let y = top + Math.sin(W.t * 1.5 + e.p) * 16, x = Math.sin(W.t * .5 + e.p) * 34;
    // 끝날 때는 낙엽처럼 살랑살랑
    if (land) { const k = 1 - e.t / 2.4; y = lerp(top, fl - 6, k * k * (3 - 2 * k)); x = Math.cos(k * 11 + e.p) * 230 * (1 - k * .5); s.want = Math.cos(k * 11 + e.p) * .34; } else s.want = Math.sin(W.t * 1.1 + e.p) * .10; const kv = Math.min(1, dt * (land ? 5 : 2.2)); s.vcy += (clamp((y - s.cy) * 2.2, -330, 420) - s.vcy) * kv; let tx = x; if (s.cx < v.x + f.w * .5 + 20) tx = 130; if (s.cx > v.x + v.w - f.w * .5 - 20) tx = -130; s.vcx += (tx - s.vcx) * Math.min(1, dt * (Math.abs(s.vcx) > 300 ? .9 : 1.8));
    if (!e.bb && e.T > 1.7 && !land && !linked(f) && has(f, 'small')) { e.bb = 1; const b = W.add(new Bubble(s.cx, s.cy, f.h * .72)); b.capture(f); b.r = f.h * .3; FX.sparkle(s.cx, s.cy, 10, f.h * .6, { z: 2 }); gaze(f, 700, true); f.say(['비눗방울 속에 쏙!', '여기야, 여기!', '깜짝이야, 히히!'], { again: 25 }); return; } if (has(f, 'ice')) snowing(f, e, dt);
    if (s.cy < f.h * .5 && s.vcy < 0) { if (s.vcy < -120) { S.play('boing', { x: f.x, v: .2, p: 1.4 }); c.jig = Math.max(c.jig, .5); s.squash(260); } s.vcy *= -.35; } if (chance(dt * 2.4)) puff(s.cx + rnd(-.4, .4) * f.w, s.cy + f.h * .4, rnd(-20, 20), rnd(20, 60), 16, 46, .9, chance(.5) ? [1, .84, .93] : [.84, .93, 1], .6);
    if (land || (e.rd -= dt) > 0 || !e.T) return; e.rd = rnd(3, 5); let g = null, d = 420; for (const o of W.friends) if (o !== f && loose(o) && !o.air && !linked(o) && !(o.unT > W.t) && !has(o, 'float') && !(o.look && o.look !== f) && Math.abs(o.s.cx - s.cx) < d) { d = Math.abs(o.s.cx - s.cx); g = o; } let n = 0; for (const L of links) if (L.a === f) n++; if (g && n < 2 && s.cy < fl - 120) hang(f, g, n);
  },
  tap(f, e, c, z, p) { if (f.slot) return; S.play('boing', { x: f.x, v: .4, p: 1.3 }); if (has(f, 'big')) S.keep('sq' + f.id, 'squeakL', .5, 1.4, f.x); f.s.push((f.s.cx - p.x) * 3.4 + rnd(-60, 60), (f.s.cy - p.y) * 3 - 60); f.s.spin(rnd(-3, 3)); c.jig = Math.max(c.jig, .5); f.laugh(); return true; }, thrown() { return true; }, picked(f, e) { e.hx = f.s.cx; e.vx = 0; e.ln = 0; },
  // 발밑에 솜사탕 구름 방석
  over(f, e, c, R) { const t = T.cotton, k = smooth(.45, 1.1, e.T) * Math.min(1, e.t * 2); if (!t.ready || k < .02 || f.slot || f.curled) return; const q = Math.sin(W.t * 2.2 + e.p), a = f.s.at(.5, .93, A), w = f.w * 1.24 * k * (1 + .03 * q), h = w * t.h / t.w * (1 - .05 * q); R.spr(t, a.x, a.y + h * .10, w, h, { rot: (f.s.a - TAU * Math.round(f.s.a / TAU)) * .7 }); },
  // 손에 든 채로 끝나면 발목이 아니라 처음 쥔 자리로 다시 매달려요
  end(f, e, c) { const s = f.s; c.puffTo = 0; s.want = 0; if (f.mode !== 'bubble') s.grav = G; for (const g of s.grabs) if (g.f0) { const q = g.f0; g.k = q[0]; g.slack = q[1]; g.gx = q[2] * f.w; g.gy = q[3] * f.h; g.f0 = null; } for (const L of links.slice()) if (L.a === f && L.kind === 'hang') unlink(L, 1); if (e.quiet) return; if (has(f, 'big') && loose(f)) { deflate(f); return; } if (!f.slot && f.mode !== 'held') { S.play('poof', { x: f.x, v: .5 }); f.laugh(); } },
});
// 얼음 + 둥둥 = 눈구름: 떠다니는 자리마다 눈이 펄펄, 밑에 있던 친구 머리에 소복소복
function snowing(f, e, dt) {
  const s = f.s; if (chance(dt * 26)) FX.add({ k: K.snow, x: s.cx + rnd(-.62, .62) * f.w, y: s.cy + f.h * .46, vx: rnd(-24, 24), vy: rnd(70, 130), g: 26, s0: 10, s1: rnd(20, 34), life: 3.4, a: .95, vr: rnd(-2, 2), wob: 14, floor: f.lane + rnd(-6, 20), bn: 0, fout: .25 });
  if ((e.sw = (e.sw || 0) - dt) > 0) return; e.sw = .3; for (const g of W.friends) { if (g === f || g.hide || g.glass || g.mode === 'held' || g.s.cy < s.cy + 60 || Math.abs(g.s.cx - s.cx) > (f.w + g.w) * .42) continue; if (g.skin.much('snow') < .16) { g.skin.put('snow', rnd(.24, .76), rnd(.02, .16), rnd(.07, .11), .7); if (chance(.3)) { g.s.wobble(rnd(-140, 140)); g.shut = Math.max(g.shut || 0, .2); } } if (!(g.snwT > W.t)) { g.snwT = W.t + 8; g.lookAt = f; g.gape(.6, 1.6); W.after(2.4, () => { if (g.lookAt === f) g.lookAt = null; g.laugh(true); }, g); } } if (!e.sn1) { e.sn1 = 1; S.play('jingle', { x: f.x, v: .45, p: 1.2 }); f.say(['눈이 온다!', '눈이다!', '으악, 차가워!'], { again: 25 }); }
}
// 다른 친구가 폴짝 뛰어올라 발을 잡아요
function hang(f, g, n) { const t = .5, x = f.s.cx + (n ? .22 : -.12) * f.w, y = f.s.cy + f.h * .5 + g.h * .5; g.lookAt = f; g.act = null; g.calm = W.t + 20; g.s.squash(320); W.after(.14, () => { if (!loose(g) || !has(f, 'float')) { g.lookAt = null; return; } const dy = Math.min(-60, y - g.s.cy); g.s.setV((x - g.s.cx) / t, dy / t - G * t * .5); S.play('hop1', { x: g.x, v: .2 }); g.s.squash(-300); W.after(t * .9, () => { g.lookAt = null; if (loose(g) && !linked(g) && has(f, 'float') && !f.slot && f.mode !== 'held' && Math.hypot(g.s.cx - f.s.cx, 0) < 260) { link(f, g, 'hang', n ? .68 : .38, .97, 6); g.laugh(true); S.play('stretch', { x: g.x, v: .2 }); f.s.squash(-160); } }, g); }, g); }
// 커다란 풍선은 바람이 빠지면서 푸르르르 날아다녀요
function deflate(f) {
  let t = 0, a = rnd(6); const s = f.s, d = chance(.5) ? 1 : -1; s.grav = 300;
  const go = () => { t += .03; if (t > 1.7 || !loose(f) || f.dead) { if (f.mode !== 'bubble' && !has(f, 'float')) s.grav = G; s.right = 1; return; } a += d * rnd(.05, .42); const v = W.view; if (s.cx < v.x + 160) a = rnd(-.6, .3); if (s.cx > v.x + v.w - 160) a = Math.PI + rnd(-.3, .6); if (s.cy < 160) a = 1.2; if (s.cy > 520) a = -1.4; s.setV(Math.cos(a) * 820, Math.sin(a) * 640); s.spin(d * .8); f.s.at(.5, .95, A); puff(A.x, A.y, -Math.cos(a) * 260, -Math.sin(a) * 260, 18, 60, .4, WHITE, .8); S.keep('defl', 'fart1', .6, 1.7 - t * .5, f.x); W.after(.03, go, f); }; go(); const e = f.eff.get('big'); if (e) e.t = Math.min(e.t, 1);
}

// ---- 6. 꿀 ---- 머리에서 꿀이 주르륵. 걸으면 쩍쩍, 작은 물건이 척, 친구도 척, 던지면 벽에 척 붙어 주욱
const GLUE = { many: true, solo: true, glued: true, out(t) { for (const c of coats) for (const s of c.st) if (s.t === t) { drop1(c, s); S.play('pop', { x: t.x, v: .6, p: 1.3 }); thread(c.f, s.u, s.v, t.x, t.y, 120); c.f.s.wobble(180); return; } } };
const SPOT = [[.14, .66], [.86, .66], [.5, .84], [.5, .02]];           // 옆구리 둘, 배, 머리 위
const drop1 = (c, s) => { const i = c.st.indexOf(s); if (i >= 0) c.st.splice(i, 1); };
function stickItem(c, t) { const f = c.f; if (t.ins) t.outof(); t.inW = null; t.wasIn = false; t.rest = null; t.on = false; t.slot = GLUE; t.vx = t.vy = t.vr = 0; const u = f.s.inv(t.x, t.y - t.h / 2, B); let q = null, bd = 9; for (const p of SPOT) { if (c.st.some(s => s.p === p)) continue; const l = Math.hypot(p[0] - u.u, p[1] - u.v); if (l < bd) { bd = l; q = p; } } if (!q) q = SPOT[0]; const d = q[0] < .5 ? -1 : q[0] > .5 ? 1 : 0; c.st.push({ t, p: q, u: q[0], v: q[1], r: d * rnd(.15, .4), k: 0, x: t.x, y: t.y }); S.play('squish', { x: t.x, v: .7, p: 1.3 }); S.play('honey', { x: t.x, v: .3, p: 1.3 }); t.boing(-6); f.s.wobble(-d * 160); if (chance(.5)) f.laugh(); W.emit('stuck', t, f); }
function unstick(c, s) { const t = s.t, f = c.f; drop1(c, s); if (t.slot === GLUE) { t.slot = null; t.hide = false; } t.on = false; t.sleep = 0; t.lane = f.lane; t.z = f.lane; if (!t.dead) { t.vx = (s.u - .5) * 420 + rnd(-40, 40); t.vy = -rnd(160, 300); t.vr = rnd(-4, 4); } }
function keepStuck(c, s, dt) { const t = s.t, f = c.f; if (t.dead || t.held || t.slot !== GLUE) { drop1(c, s); return; } s.k = Math.min(1, s.k + dt * 7); const a = f.s.at(s.u, s.v, A), r = f.s.a, q = s.k * s.k * (3 - 2 * s.k); s.x = lerp(s.x, a.x, q); s.y = lerp(s.y, a.y + t.h * .5, q); t.x = s.x; t.y = s.y; t.rot = s.r + r; t.z = f.z + .4; t.vx = f.s.vcx; t.vy = f.s.vcy; t.hide = f.hide; }
const MOCHI = [1, .90, .90], gooC = f => f.coat && f.coat.mo > .5 ? MOCHI : AMBER;
// 꿀은 끈적, 떡은 말랑 쫀득
const gooSnd = (f, v, p = 1) => { if (f.coat && f.coat.mo > .5) { S.play('squish', { x: f.x, v, p: .68 * p }); S.play('stretch', { x: f.x, v: v * .6, p: .85 * p, d: .1 }); } else { S.play('honey', { x: f.x, v, p }); if (p > 1) S.play('squish', { x: f.x, v, p: .9 }); } };
const wash = (f, e, k) => { e.w += k; if (e.w > 1 && !e.off) { e.off = 1; e.t = 0; } };
def('sticky', {
  dur: 17, start(f, e, c) { e.w = 0; e.q = 0; e.sq = 0; e.wl = 0; e.lx = f.s.cx; c.honL = 0; c.honT = -.3; c.honey = 1; c.mo = e.from === 'tteok' ? 1 : 0; gooSnd(f, .9); f.gape(.5, 1.3); f.shut = .5; const h = f.s.at(.5, 0, A); for (let i = 0; i < 5; i++) FX.add({ k: K.drop, x: h.x + rnd(-30, 30), y: h.y - rnd(40, 110), vy: 120, g: 700, s0: 26, s1: 22, life: .3, c: gooC(f), a: .95, z: zz(f) }); W.after(1.3, () => has(f, 'sticky') && f.say(c.mo ? has(f, 'color') ? ['무지개떡이다!', '와, 잘한다!', '음~ 좋아!'] : ['쫀득쫀득!', '음~ 좋아!'] : ['끈적끈적!', '달콤해!', '음~ 좋아!'], { again: 25 }), f); }, again(f, e, c) { e.w = 0; c.mo = e.from === 'tteok' ? 1 : 0; c.honL = Math.min(c.honL, .5); gooSnd(f, .7); },
  tick(f, e, c, dt) {
    const s = f.s, z = zz(f); if (f.glass || f.mode === 'bubble' || e.T < .7) return; if (chance(dt * 1.6)) { const q = s.at(rnd(.2, .8), rnd(.5, .95), A); FX.add({ k: K.drop, x: q.x, y: q.y, vy: 20, g: 260, s0: 12, s1: 15, life: .9, c: gooC(f), a: .95, floor: f.lane + 4, z }); }
    // 벽·천장에 척
    if (e.wl > 0) { wallTick(f, e, c, dt); return; } if (f.mode === 'held') e.hd = 1; else if (e.hd) { e.hd = 0; e.fly = 1; e.hi = .30; } if (e.hi > 0) e.hi -= dt; if (e.fly && !f.slot) { const v = W.view, d = s.cx < v.x + f.w * .46 ? -1 : s.cx > v.x + v.w - f.w * .46 ? 1 : 0, up = s.cy < f.h * (e.hi > 0 ? .66 : .46); if ((d || up) && !s.byHand) { wallOn(f, e, d, up); return; } if (!f.air || f.slot) e.fly = 0; } if (f.slot) return;
    // 걸음마다 바닥에 꿀 발자국이 남고, 발바닥에서 꿀 실이 쭈욱 늘어나요
    if (f.mode === 'free' && !f.air && Math.abs(s.cx - e.lx) > 50) { e.lx = s.cx; e.ft = !e.ft; const u = e.ft ? .28 : .72, x = s.at(u, .97, A).x; stain(x, f.lane + 1, 25, gooC(f), 5, { pud: 1 }); thread(f, u, .95, x, f.lane - 2, rnd(120, 200), null, 0, 0, 12); S.play('squish', { x, v: .18, p: rnd(.8, 1.1), gap: .12 }); }
    // 지나가던 작은 물건이 척
    if ((e.q -= dt) < 0) { e.q = .08; if (c.st.length < 4) for (const t of W.things) if (!t.isFriend && t instanceof Item && !t.held && !t.slot && !t.fixed && !t.hide && !t.hook && t.kind !== 'tool' && t.kind !== 'lump' && t.w < 170 && !t.nostick && !(t.stT > W.t) && Math.abs(t.x - s.cx) < f.w * .42 + t.w * .3 && Math.abs(t.y - t.h / 2 - s.cy) < f.h * .46 + t.h * .2 && (f.mode === 'held' || Math.abs(t.z - f.lane) < 90 || f.air)) { t.stT = W.t + 3; stickItem(c, t); break; }
      // 들고 다른 친구에게 대면 그 친구도 척(다섯까지)
      if ((f.mode === 'held' || has(f, 'float')) && links.length < 6) for (const g of W.friends) {
        const q = seatOf(g); if (g === f || !q && !loose(g) && !(g.mode === 'free' && !g.slot) || g.hide || g.glass || linked(g) && links.some(L => L.b === g) || g.unT > W.t) continue; let a = null; for (const h of W.friends) if ((h === f || links.some(L => L.b === h && L.kind === 'glue')) && h !== g && !links.some(L => L.a === g && L.b === h) && Math.abs(h.s.cx - g.s.cx) < (h.w + g.w) * .40 && Math.abs(h.s.cy - g.s.cy) < (h.h + g.h) * .40) { a = h; break; }
        if (a) { if (q) { g.leave(); S.play('pop', { x: g.x, v: .7, p: .9 }); } const d = Math.sign(g.s.cx - a.s.cx) || 1, L = link(a, g, 'glue', .5 + d * .40, clamp(.5 + (g.s.cy - a.s.cy) / a.h, .25, .85), 14); g.unT = W.t + 3; S.play('squish', { x: g.x, v: .8, p: .9 }); S.play('honey', { x: g.x, v: .4 }); for (let i = 0; i < 3; i++) thread(a, .5 + d * .34, .3 + i * .2, 0, 0, 150, g, .5 - d * .34, .3 + i * .2, 11); g.skin.put('paint', .5 - d * .36, .5, .12, .7, a.coat && a.coat.mo > .5 ? MOCHI : HONEY); g.shut = .4; g.laugh(true); L.q = rnd(6); break; } }
      }
  },
  land(f, e, c, v) { if (e.T < .8) return; S.play('squish', { x: f.x, v: .4, p: .8 }); for (let i = 0; i < 3; i++) thread(f, .28 + i * .22, .97, f.s.cx + (i - 1) * f.w * .30 + rnd(-10, 10), f.lane, rnd(90, 170), null, 0, 0, 12); e.lx = f.s.cx; },
  picked(f, e) { if (e.wl > 0) wallOff(f, e); if (e.T < .8) return; S.play('stretch', { x: f.x, v: .7, p: .85 }); for (let i = 0; i < 5; i++) thread(f, .18 + i * .16, .96, f.s.cx + (i - 2) * f.w * .19 + rnd(-8, 8), f.lane - rnd(4), 190 + i * 53 % 5 * 50 + rnd(40), null, 0, 0, 15); }, thrown(f, e) { e.fly = 1; return true; },
  tap(f, e, c, z, p) { gooSnd(f, .55, 1.25); FX.burst(K.drop, p.x, p.y, 6, { sp: 260, s: 17, g: 1100, life: .5, c: gooC(f), z: zz(f) }); c.jig = Math.max(c.jig, .35); }, rub(f, e, c, u, v, l, p, t) { if (t) return; S.keep('hon' + f.id, 'honey', clamp(l / 26, .1, .5), 1.2, f.x); e.sq += l; if (e.sq > 60) { e.sq = 0; FX.add({ k: K.drop, x: p.x, y: p.y, vy: 40, g: 700, s0: 20, s1: 14, life: .6, c: gooC(f), z: zz(f) }); } },
  wet(f, e, c) { if (e.wn === W.n) return; e.wn = W.n; wash(f, e, W.dt * .60); c.honT = Math.max(c.honT, e.w * .8 - .3); if (chance(.3)) drip(f.s.cx + rnd(-.4, .4) * f.w, f.s.cy + f.h * .4, gooC(f)); }, water(f, e, c, w) { if (w.dye && chance(W.dt * 14)) w.dye(f.s.cx + rnd(-.4, .4) * f.w, w.y + rnd(30, 80), 36, gooC(f), .22); wash(f, e, W.dt * .8); },
  end(f, e, c) { if (e.wl > 0) wallOff(f, e); e.wl = 0; c.honT = Math.max(c.honT, -.05); for (const s of c.st.slice()) unstick(c, s); for (const L of links.slice()) if (L.kind === 'glue' && (L.a === f || L.b === f)) W.after(rnd(.05, .5), () => unlink(L, 1), L.b); if (e.quiet) return; S.play('pop', { x: f.x, v: .6 }); f.s.wobble(300); },
});
const HONEY = [.98, .66, .12];
function wallOn(f, e, d, up) { const s = f.s; e.fly = 0; e.wl = up ? 1.1 : .9; e.wd = d; e.up = up; e.wx = s.cx + d * f.w * .02; e.wy = Math.max(s.cy, f.h * .44); e.sm = stain(up ? s.cx : s.cx + d * f.w * .34, up ? -4 : s.cy, f.w * .5, gooC(f), 10, { wall: 1, y1: up ? 0 : s.cy }); const g = s.grab('wall', s.cx, s.cy, .5); g.k = .5; g.slack = 1; s.setV(0, 0); s.w0 *= .2; s.want = d * -.10; S.play('splat', { x: f.x, v: .8, p: .9 }); S.play('squish', { x: f.x, v: .7 }); W.shake(4); f.s.squash(up ? 420 : -420); f.shut = .4; FX.burst(K.drop, s.cx + d * f.w * .4, s.cy, 9, { sp: 320, s: 18, g: 900, life: .5, c: gooC(f) }); f.laugh(true); }
function wallTick(f, e, c, dt) {
  const s = f.s; let g = null; for (const q of s.grabs) if (q.id === 'wall') g = q; if (!g || f.mode !== 'free' || f.slot) { wallOff(f, e); return; } e.wl += e.wl < 1.2 ? dt : 0; f.air = 0; f.thrown = false; const hold = e.up ? 2 : 1.8;
  if (e.wl >= 1.2) { e.sv = Math.min(150, (e.sv || 0) + dt * (e.up ? 420 : 110)); e.wy += e.sv * dt; S.keep('slip' + f.id, 'stretch', .35, .7 + e.sv / 300, f.x); if (e.sm) { e.sm.y1 = e.up ? Math.max(0, s.cy - f.h * .55) : s.cy; e.sm.t = Math.max(e.sm.t, 5); } if (e.up && e.wy > f.h * .44 + 90) { for (let i = 0; i < 3; i++) thread(f, .3 + i * .2, .06, s.cx + (i - 1) * 50, 4, 330, null, 0, 0, 14); wallOff(f, e); return; } } g.tx = e.wx; g.ty = e.wy; if (e.wy + s.foot > f.lane - 8 || hold < 0) wallOff(f, e);
}
function wallOff(f, e) { f.s.drop('wall'); f.s.want = 0; e.wl = 0; e.sv = 0; f.flew = true; }

// ---- 7. 별사탕: 빛 ---- 몸속부터 빛나고 별가루가 솔솔. 문지르면 높이에 따라 맑은 음이 나고, 밤에는 등불이 돼요
const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];
def('glow', {
  dur: 20, start(f, e) { e.q = 0; e.nt = -1; S.play('jingle', { x: f.x, v: quiet(f.x) < 1 ? .25 : .7 * Math.max(.3, f.loud) }); f.s.squash(-260); f.gape(.6, 1.4); for (let i = 0; i < 4; i++) S.tone(PENTA[i * 2 % 8], { x: f.x, v: .09, len: .7, d: .1 * i, rev: .4 }); W.after(.9, () => { if (!has(f, 'glow')) return; FX.ring(f.s.cx, f.s.cy, f.h * 1.9, [1, .93, .6], .6, .9); FX.stars(f.s.cx, f.s.cy, 12, { z: 2 }); f.say(['반짝반짝!', '와, 잘한다!', '음~ 좋아!'], { again: 20 }); gaze(f, 640, true); }, f); }, again(f, e) { FX.stars(f.s.cx, f.s.cy, 14, { z: 2 }); S.play('sparkle', { x: f.x }); gaze(f, 640); },
  tick(f, e, c, dt) { const sp = Math.hypot(f.s.vcx, f.s.vcy), z = zz(f), rb = has(f, 'color'); e.q = Math.min(12, e.q + dt * (5 + sp * .022) * (rb ? 1.8 : 1)) || 0; while (e.q > 1) { e.q--; const q = f.s.at(rnd(.05, .95), rnd(.05, .9), A); FX.add({ k: chance(.45) ? K.star : K.spark, x: q.x, y: q.y, vx: f.s.vcx * .12 + rnd(-40, 40), vy: f.s.vcy * .12 - rnd(10, 70), g: 90, dr: .8, s0: 6, s1: rnd(14, 28), life: rnd(.6, 1.3), c: pick(rb ? RAIN : STAR), a: .95, add: !rb && chance(.5), vr: rnd(-3, 3), fin: .2, fout: .5, z }); } if (sp > 700 && f.mode === 'held') S.keep('tw' + f.id, 'sparkle', .25, 1.1, f.x); if (e.t < 1.4 && !e.bye) { e.bye = 1; S.play('magic', { x: f.x, v: .2, p: .8 }); } },
  tap(f, e, c, z, p, n) { S.tone(PENTA[(n * 2) % 8], { v: .14, len: .8, rev: .4 }); S.tone(PENTA[(n * 2 + 2) % 8], { v: .10, len: .8, d: .07, rev: .4 }); FX.stars(p.x, p.y, 7, { z: 2 }); FX.ring(p.x, p.y, 150, [1, .92, .55], .4, .9); c.glow = 1.7; },
  rub(f, e, c, u, v, l, p, t) { if (t) return; const n = clamp((1 - v) * 8 | 0, 0, 7); e.nl = (e.nl || 0) + l; if (n !== e.nt || e.nl > 90) { e.nt = n; e.nl = 0; S.tone(PENTA[n], { v: .12, len: .6, rev: .4 }); FX.add({ k: K.note, x: p.x, y: p.y - 20, vy: -110, vx: rnd(-40, 40), s0: 16, s1: 34, life: .9, c: pick(STAR), wob: 16, z: 2 }); } c.glow = Math.min(1.7, c.glow + l * .004); if (chance(l * .05)) FX.sparkle(p.x, p.y, 1, 20, { z: 2 }); }, end(f, e) { if (!e.quiet) { FX.sparkle(f.s.cx, f.s.cy, 8, f.w * .5); } },
  under(f, e, c) { const k = c.glow, r = W.night, rb = has(f, 'color'), L = rb ? hue(W.t * .22, GC) : GOLD; if (rb) for (let i = 0; i < 6; i++) { const a = W.t * .7 + i * 1.047; FX.icon(K.glow, f.s.cx + Math.cos(a) * f.h * .58, f.s.cy + Math.sin(a) * f.h * .52, f.h * 1.05, hue(i / 6, GD), (r > .5 ? .5 : .8) * k, 0, r > .5); } else FX.icon(K.glow, f.s.cx, f.s.cy, f.h * (2.1 + .08 * Math.sin(W.t * 2.6)), L, .55 * k, 0, true); if (r > .25) { W.light(f.s.cx, f.s.cy, 460 * (.7 + .3 * k), rb ? L : GOLD2, Math.min(1, k) * r * .95); W.light(f.s.cx, f.s.cy, 190, [1, .95, .8], Math.min(1, k) * r * .6); } },
});
const GOLD = [1, .86, .42], GOLD2 = [1, .86, .55], GC = [0, 0, 0], GD = [0, 0, 0];   // 빛 + 무지개 = 무지개 등불(여섯 빛깔이 둘레를 빙글빙글)
const STAR = [[1, .90, .40], [1, .97, .72], [1, .76, .42], [.86, .92, 1]];

// ---- 8. 막대사탕: 색 ---- 무지개가 배에서 번져 온몸을 돌고, 문지르면 손가락을 따라 물들어요. 발자국도 목욕물도 알록달록
def('color', {
  dur: 19, start(f, e, c) { e.q = 0; e.hn = 0; e.h = e.h || new Float32Array(44); e.lx = f.s.cx; c.colR = 0; c.tr.fill(0); S.play('magic', { x: f.x, v: .8 }); f.gape(.6, 1.4); f.s.squash(-240); FX.burst(K.ball, f.s.cx, f.s.cy, 12, { sp: 420, s: 20, s1: 8, g: 500, life: .7, cs: RAIN }); W.after(1, () => { if (has(f, 'color')) { f.say(c.honey > .5 && c.mo > .5 ? ['무지개떡이다!', '와, 잘한다!'] : has(f, 'fire') ? ['무지개 불이다!', '깜짝이야, 히히!'] : ['알록달록해졌네!', '색이 바뀌었다!', '나도 빨개졌어!', '나도 노래졌어!', '나도 파래졌어!', '나도 보라색이 됐어!', '나도 분홍색이 됐어!'], { again: 25 }); gaze(f); } }, f); }, again(f, e, c) { c.hue += .5; FX.burst(K.ball, f.s.cx, f.s.cy, 12, { sp: 480, s: 22, s1: 8, g: 500, life: .7, cs: RAIN }); S.play('magic', { x: f.x, v: .6, p: 1.2 }); },
  tick(f, e, c, dt) {
    const s = f.s, sp = Math.hypot(s.vcx, s.vcy), H = e.h; e.q -= dt; if (e.q < 0) { e.q = .026; if (sp > 240 || e.hn > 1) { H.copyWithin(2, 0, 42); H[0] = s.cx; H[1] = s.cy + f.h * .06; e.hn = sp > 240 ? Math.min(22, e.hn + 1) : Math.max(0, e.hn - 2); } else e.hn = 0; } if (loose(f) && !f.air && !f.onTop && Math.abs(s.cx - e.lx) > 46) { e.lx = s.cx; e.ft = !e.ft; stain(s.at(e.ft ? .28 : .72, .97, A).x, f.lane + 2, f.w * .13, hue(c.hue + rnd(.25), []), 10, { pud: 2 }); }
    if (sp > 500 && chance(dt * 22)) FX.add({ k: pick(CONF), x: s.cx + rnd(-60, 60), y: s.cy + rnd(-60, 60), vx: s.vcx * .15, vy: s.vcy * .15, g: 160, s0: 20, s1: 8, life: .7, c: hue(rnd(1), []), z: zz(f) });
  },
  rub(f, e, c, u, v, l, p, t) { const T = c.tr; e.l = (e.l || 0) + l; if (e.l > 34 || !e.on) { e.on = 1; e.l = 0; c.ti = (c.ti + 1) % 6; const i = c.ti * 4; T[i] = u; T[i + 1] = v; T[i + 2] = .22 + .5 * ((c.ti * .37) % 1); T[i + 3] = 1; if (chance(.6)) FX.add({ k: K.ball, x: p.x, y: p.y, vx: rnd(-90, 90), vy: -rnd(40, 150), g: 600, s0: 16, s1: 7, life: .6, c: hue(c.hue + v * .62 + T[i + 2], []), z: 2 }); S.play('squish', { x: f.x, v: .18, p: 1.5, gap: .18 }); } else { const i = c.ti * 4; T[i] = lerp(T[i], u, .5); T[i + 1] = lerp(T[i + 1], v, .5); T[i + 3] = 1; } },
  tap(f, e, c, z, p) { const u = f.s.inv(p.x, p.y, B), i = (c.ti = (c.ti + 1) % 6) * 4; c.tr[i] = u.u; c.tr[i + 1] = u.v; c.tr[i + 2] = .5; c.tr[i + 3] = 1.4; FX.burst(K.splat, p.x, p.y, 4, { sp: 240, s: 26, s1: 10, g: 700, life: .5, cs: RAIN, z: 2 }); S.play('squish', { x: f.x, v: .4, p: 1.3 }); },
  land(f, e, c, v) { if (f.ins || f.onTop || e.T < .6) return; const r = f.w * .13; if (v > 700) stain(f.s.cx, f.lane - 2, f.w * clamp(v / 2600, .3, .55), hue(c.hue + .3, []), 9, { pud: 1 }); else for (let i = 0; i < 2; i++) stain(f.s.at(i ? .72 : .28, .97, A).x, f.lane + 2, r, hue(c.hue + i * .28 + rnd(.1), []), 10, { pud: 2 }); e.lx = f.s.cx; }, wet(f, e, c) { if (chance(.4)) drip(f.s.cx + rnd(-.4, .4) * f.w, f.s.cy + rnd(-.2, .4) * f.h, hue(rnd(1), [])); },
  water(f, e, c, w) { if (w.dye && chance(W.dt * 11)) { const x = f.s.cx + rnd(-.5, .5) * f.w; w.dye(x, w.surf(x) + rnd(20, 90), 40, hue(c.hue + (x - f.s.cx) / f.w * .5, []), .42); if (w.stir) w.stir(x, w.y + 50, rnd(-300, 300), rnd(-90, 90), 50); } }, end(f, e) { if (!e.quiet) FX.burst(K.ball, f.s.cx, f.s.cy + f.h * .3, 8, { sp: 240, s: 14, s1: 6, g: 700, life: .5, cs: RAIN }); },
  under(f, e, c, R) {
    const n = e.hn, H = e.h; if (n < 4) return; if (!T.rain) T.rain = rainbow(); for (let i = 0; i < n; i++) { let x = 0, y = 0, w = 0; for (let j = -3; j < 4; j++) { const q = i + j; if (q < 0 || q >= n) continue; const k = 4 - Math.abs(j); x += H[q * 2] * k; y += H[q * 2 + 1] * k; w += k; } PH1[i * 2] = i ? x / w : H[0]; PH1[i * 2 + 1] = i ? y / w : H[1]; }
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1) * 2, b = Math.min(n - 1, i + 1) * 2, j = i * 2; let dx = PH1[b] - PH1[a], dy = PH1[b + 1] - PH1[a + 1]; const l = Math.hypot(dx, dy) || 1, k = f.h * .30 * Math.pow(1 - i / (n - 1), .7); dx /= l; dy /= l; TP[j] = PH1[j] + dy * k; TP[j + 1] = PH1[j + 1] - dx * k; BT[j] = PH1[j] - dy * k; BT[j + 1] = PH1[j + 1] + dx * k; } R.strip(T.rain, TP, BT, n, col(1, 1, 1, .85), col(1, 1, 1, .85));
  },
});
const PH1 = new Float32Array(48), RAIN = Array.from({ length: 7 }, (_, i) => hue(i / 7)), CONF = [K.ball, K.star, K.heart];
function rainbow() { const px = new Uint8Array(64 * 4), c = [0, 0, 0]; for (let i = 0; i < 64; i++) { hue(i / 64 * .82, c); const a = Math.min(1, i / 5, (63 - i) / 5); for (let k = 0; k < 3; k++) px[i * 4 + k] = Math.min(1, c[k] * .86 + .14) * a * 255; px[i * 4 + 3] = a * 255; } return W.R.fromPixels(px, 1, 64); }

// ---- 9. 젤리 ---- 말랑말랑 투명해져서, 떨어지면 통통통, 톡하면 오래 부들부들, 던지면 핀볼, 당기면 쭈우욱(한 손이든 두 손이든)
const BOING = [1, 1.12, 1.26, 1.33, 1.5, 1.68, 1.89, 2];
def('jelly', {
  dur: 15, start(f, e, c) { e.k0 = BASE(f).kk / .085; e.n = 0; c.ch = e.from === 'cheese' ? 1 : 0; c.jig = 1.2; if (c.ch) S.play('stretch', { x: f.x, v: .85, p: 1.15 }); else { S.play('boing', { x: f.x, v: .6, p: .7 }); S.play('squish', { x: f.x, v: .6 }); } W.after(.5, () => { if (has(f, 'jelly')) { c.jig = 1; f.s.squash(400); S.play('boing', { x: f.x, v: c.ch ? .3 : .5, p: c.ch ? .6 : .9 }); f.say(c.ch ? ['구멍이 송송!', '히히!', '히히, 장난이야!'] : ['말랑말랑!', '흐물흐물!', '히히히, 간지러워!'], { again: 25 }); } }, f); }, again(f, e, c) { c.jig = 1.4; c.ch = e.from === 'cheese' ? 1 : 0; e.pin = 0; S.play(c.ch ? 'stretch' : 'boing', { x: f.x, v: .6, p: c.ch ? 1.15 : .6 }); },
  tick(f, e, c, dt) {
    const s = f.s; s.k += (.34 - s.k) * Math.min(1, dt * 4); taffy(f, e, c); if (f.glass || f.mode === 'bubble') return; if (s.grabs.length > 1 && s.byHand) { if (c.str > 1.05) { S.keep('jst' + f.id, 'stretchL', clamp(c.str - .9, .1, .7), .7 + c.str * .28, f.x); f.want1 = 1 + .4 * (Math.min(2.6, c.str) - 1); if (c.str > 1.25) f.shut = 0; e.st = c.str; } if (s.pull < f.w * 1.5) f.popT = W.t; } else if (e.st > 1.15) { S.play('boing', { x: f.x, v: .9, p: 1.1 }); c.jig = 1.4; s.squash(300); f.laugh(true); e.st = 0; }
    // 핀볼: 벽·천장·친구에 부딪힐 때마다 통! 음이 하나씩 올라가요
    if (!(e.pin > 0)) return; e.pin -= dt; if (f.mode !== 'free' || f.slot) { e.pin = 0; return; } const v = W.view, m = f.w * .42, sp = Math.hypot(s.vcx, s.vcy); let hx = 0, hy = 0; if (s.cx < v.x + m && s.vcx < 0) hx = 1; else if (s.cx > v.x + v.w - m && s.vcx > 0) hx = -1; if (s.cy < f.h * .42 && s.vcy < 0) hy = 1; if (hx) s.vcx = hx * Math.max(520, Math.abs(s.vcx) * .96); if (hy) s.vcy = Math.abs(s.vcy) * .7 + 120;
    for (const g of W.friends) if (g !== f && !g.hide && !g.glass && g.mode !== 'held' && !(g.pinT > W.t) && Math.abs(g.s.cx - s.cx) < (f.w + g.w) * .36 && Math.abs(g.s.cy - s.cy) < (f.h + g.h) * .38) { g.pinT = W.t + .4; hx = Math.sign(s.cx - g.s.cx) || 1; s.vcx = hx * Math.max(620, Math.abs(s.vcx)); s.vcy = -Math.max(420, Math.abs(s.vcy) * .7); if (loose(g)) { g.s.push(-hx * 320, -360); g.flew = true; } else g.s.wobble(-hx * 400); g.laugh(true); } e.sl = sp < 210 ? (e.sl || 0) + dt : 0; if (e.sl > .3 && e.pin > .6 && !s.byHand) { e.sl = 0; hx = s.cx < v.x + v.w / 2 ? 1 : -1; hy = .1; s.setV(hx * 640, -660); }
    if (hx || hy) this.ping(f, e, s.cx - hx * m, s.cy - hy * f.h * .4); if (sp > 300 && chance(dt * 20)) FX.add({ k: K.ball, x: s.cx, y: s.cy, s0: f.w * .30, s1: 10, life: .35, c: [1, .45, .55], a: .35 });
  },
  ping(f, e, x, y) { const n = e.n++; S.play('boing', { x: f.x, v: .7, p: BOING[n % 8] * .8, gap: .04 }); f.s.squash(260); f.coat.jig = 1; FX.add({ k: K.bang, x, y, s0: 24, s1: 96, life: .25, c: [1, .85, .9], a: .95, rot: rnd(3) }); FX.burst(K.star, x, y, 5, { sp: 360, s: 20, g: 600, life: .6, cs: STAR }); },
  tap(f, e, c, z, p) { c.jig = Math.min(1.5, c.jig + .8); S.play('squish', { x: f.x, v: .6, p: .9 }); S.play('boing', { x: f.x, v: .35, p: rnd(.8, 1.2) }); f.s.poke(p.x, p.y, 700); if (loose(f) && !f.air) f.s.push(0, -300); return true; }, rub(f, e, c, u, v, l) { c.jig = Math.min(1, c.jig + l * .006); }, thrown(f, e, c) { if (!(Math.hypot(f.s.vcx, f.s.vcy) > 1)) return false; c.an = null; e.pin = 5; e.n = 0; const s = f.s, v = Math.hypot(s.vcx, s.vcy); if (v < 1250) { s.vcx *= 1250 / v; s.vcy *= 1250 / v; } return true; },
  land(f, e, c, v) {
    const s = f.s; const pin = e.pin > 0, k = pin ? .86 : .85; if (f.slot || f.mode !== 'free' || v < 190 && !pin) return; if (pin) { v = Math.max(v, 620); if (f.onTop) { s.vcx = (s.cx < W.view.x + W.view.w / 2 ? 1 : -1) * rnd(560, 760); f.onTop.s.squash(420); f.onTop.laugh(true); } } c.jig = Math.max(c.jig, clamp(v / 900, .3, 1.1)); s.squash(clamp(v * .5, 120, 620)); W.after(.05, () => { if (f.mode === 'free' && !f.slot) s.setV(s.vcx || 0, -v * k); }, f); s.vcx *= pin ? 1 : .92; if (pin && Math.abs(s.vcx) < 420) s.vcx = (s.vcx < 0 ? -1 : 1) * 520;
    S.play('boing', { x: f.x, v: clamp(v / 1100, .2, .8), p: pin ? BOING[e.n++ % 8] * .8 : clamp(1.5 - v / 1600, .7, 1.5) }); FX.dust(f.x, f.lane - 3, .5, [1, .75, .8]); f.thrown = false; return true;
  },
  // 바닥이나 자리에서 집히면 엉덩이가 딱 붙어요(불·얼음·꿀처럼 손에 들고 노는 효과와 겹치면 그냥 들려요)
  picked(f, e, c, p) { const s = f.s, g = s.grabs.length === 1 ? s.grabs[0] : null; if (!g || g.id !== p.id || !(W.t - e.gT < .15) || g.gy / f.h + s.ccy > .8 || STUCK.some(n => has(f, n))) return; c.an = { x: e.gx, y: e.gy, lane: e.gl, slot: e.sl, z: e.sz, gx: 0, gy: 0, r: 0, dx: 0 }; },
  under(f, e, c) { if (c.an && !c.an.slot) FX.icon(K.ball, c.an.x, c.an.y, f.w * .74, [.30, .16, .14], .26 * c.sb, 0, false, .24); },
  end(f, e, c) { f.s.k = e.k0; c.an = null; c.str = 0; if (!e.quiet) { S.play('boing', { x: f.x, v: .2, p: 1.3 }); c.jig = .8; } },
});

const STUCK = ['fire', 'ice', 'seeds', 'sticky', 'float', 'pop', 'rocket'], seatOf = f => { const q = f.slot; return q && f.mode === 'slot' && !f.curled && (q.key === 'tub' || q.key === 'wc' || q.key === 'sink' || String(q.key).startsWith('seat')) ? q : null; };
// 한 손 엿가락: 바닥이든 의자·욕조든 엉덩이가 붙은 채 쭈우욱, 너무 당기면 뽁! 놓으면 제자리로 뽀용. 바닥에서는 고무줄처럼 반대쪽으로 슝(멀리 당겼으면 핀볼)
function taffy(f, e, c) {
  const s = f.s, n = c.an; if (!n) { const q = seatOf(f); if (q || loose(f) && !f.air && !f.onTop && !f.ins) { s.at(.5, .95, A); e.gT = W.t; e.gx = A.x; e.gy = q ? A.y : s.cy + s.foot; e.gl = f.lane; e.sl = q; e.sz = f.z; } return; }
  const g = f.mode === 'held' && s.grabs.length === 1 ? s.grabs[0] : null; if (g) {
    for (const q of STUCK) if (has(f, q)) { c.an = null; return; } if (n.slot) f.z = n.z;                      // 앉아 있던 자리에서는 식탁·욕조 뒤에 그대로
    const r = n.r = Math.hypot(g.x - n.x, g.y - n.y) / f.h; n.dx = n.x - g.x; if (r > .8) { S.keep('jst' + f.id, 'stretchL', clamp(r * .5 - .2, .1, .7), .7 + r * .45, f.x); f.want1 = 1 + .4 * r; f.shut = 0; } if (r < 1.95) return;
    c.an = null; c.jig = 1.5; S.play('pop', { x: f.x, v: .9, p: .8 }); S.play('boing', { x: f.x, v: .8, p: 1.2 }); FX.add({ k: K.bang, x: n.x, y: n.y - 14, s0: 30, s1: 120, life: .25, c: [1, .8, .86], a: .95, rot: rnd(3), z: 2 }); f.laugh(true); return;
  }
  c.an = null; const q = n.slot, k = clamp(n.r - .7, 0, 1.2); if (s.byHand || !loose(f) || (q ? q.off || q.in && q.in !== f && !q.many : f.ins || !(n.r > .55))) return; const x = s.cx, y = s.cy, Q = c.tf; s.stand(n.x, q ? n.y + f.h * .05 : n.y); f.lane = f.z = n.lane; if (Q) for (let i = 0; i < 98; i += 2) { Q[i] += x - s.cx; Q[i + 1] += y - s.cy; }
  c.jig = 1.4; S.play('boing', { x: f.x, v: .9, p: 1.1 }); f.laugh(true); if (q) { f.ins = null; f.put(q); s.squash(320); return; } s.setV(clamp(n.dx * 3.8, -1350, 1350) * Math.min(1, k * 1.6), -200 - 560 * k); f.flew = true; if (Math.abs(s.vcx) > 460) { e.pin = 3.2; e.n = 0; S.play('whee', { x: f.x, v: .33, p: f.low }); }
}

// ---- 10. 팝콘 ---- 뱃속에서 토도독. 몸 여기저기가 톡톡 튀어나오고 입에서 퐁퐁. 옆 친구가 입으로 받아먹어요
// 팝콘 알갱이(미리 만들어 둔 스물여섯 개를 돌려써요): 통통 튀어 바닥에 앉고, 톡하면 가까운 친구 입으로 쏙, 쓸면 와르르
const CRISP = { q: 1 }, CORN = [1, .97, .84], CN = Array.from({ length: 26 }, () => ({ on: false })), CUV = [[0, 0, .25, 1], [.25, 0, .5, 1], [.5, 0, .75, 1], [.75, 0, 1, 1]], CO = { uv: null, rot: 0, c: 0 }; let CT = null, cnI = 0;
function cornTex() {
  const cv = document.createElement('canvas'); cv.width = 384; cv.height = 96; const g = cv.getContext('2d'), SH = [[[34, 36, 22], [60, 32, 21], [66, 58, 20], [40, 62, 23], [50, 48, 20]], [[48, 28, 22], [28, 52, 20], [68, 50, 22], [48, 66, 21], [49, 48, 18]], [[32, 48, 23], [54, 30, 20], [70, 48, 18], [54, 64, 22], [50, 48, 16]]];
  SH.forEach((L, k) => {
    const ox = k * 96; for (const [x, y, r] of L) { g.beginPath(); g.arc(ox + x, y + 1.5, r + 2.5, 0, 7); g.fillStyle = '#e3b85c'; g.fill(); } for (const [x, y, r] of L) { const q = g.createRadialGradient(ox + x - r * .35, y - r * .45, r * .1, ox + x, y, r * 1.05); q.addColorStop(0, '#fffef6'); q.addColorStop(.45, '#fff6cf'); q.addColorStop(.85, '#fbe39a'); q.addColorStop(1, '#efc96c'); g.beginPath(); g.arc(ox + x, y, r, 0, 7); g.fillStyle = q; g.fill(); } const z = g.createRadialGradient(ox + 50, 52, 1, ox + 50, 52, 11); z.addColorStop(0, 'rgba(214,146,52,.75)'); z.addColorStop(1, 'rgba(214,146,52,0)'); g.fillStyle = z;
    g.beginPath(); g.arc(ox + 50, 52, 11, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.9)'; for (const [x, y, r] of L.slice(0, 3)) { g.beginPath(); g.ellipse(ox + x - r * .36, y - r * .46, r * .24, r * .15, -.6, 0, 7); g.fill(); }
  });
  g.translate(336, 48); g.beginPath(); g.moveTo(0, 34); g.bezierCurveTo(-14, 26, -32, 4, -26, -16); g.bezierCurveTo(-20, -36, 20, -36, 26, -16); g.bezierCurveTo(32, 4, 14, 26, 0, 34); const y = g.createLinearGradient(0, -34, 0, 36); y.addColorStop(0, '#ffd943'); y.addColorStop(.6, '#ffc21f'); y.addColorStop(1, '#fff2c8'); g.fillStyle = y; g.fill(); g.lineWidth = 4; g.strokeStyle = '#e39a12'; g.stroke(); g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.ellipse(-10, -16, 7, 4.5, -.6, 0, 7); g.fill();   // 노란 옥수수알
  return CT = W.R.fromSource(cv, { mip: true });
}
function cornAt(x, y, vx, vy, own, st = 0) { let q = null; for (const c of CN) if (!c.on) { q = c; break; } if (!q) q = CN[cnI++ % 26]; q.on = true; q.st = st; q.x = x; q.y = y; q.vx = vx; q.vy = vy; q.own = own; q.rot = rnd(6); q.vr = rnd(-8, 8); q.k = .35; q.S = rnd(48, 60); q.t = 0; q.left = rnd(8, 11); q.fl = rnd(772, 790); q.v = Math.random() * 3 | 0; q.rest = false; q.to = null; q.kn = q.hd = 0; return q; }
// 옥수수를 먹은 친구가 뱉은 것은 노란 알(kn): 톡톡 떨어졌다가 하나씩 퐁 하고 팝콘이 돼요
function corn(f, dx, dy, sp, st = 0) { const m = f.pt('m', A), e = f.eff.get('pop'), q = cornAt(m.x + dx * 18, m.y + dy * 18, dx * sp + rnd(-70, 70), dy * sp + rnd(-90, 40), f, st); if (e && e.from === 'corn') { q.kn = rnd(.8, 2.6); q.k = 1; } }
function kernel(q, v = .3) { q.kn = 0; q.k = .3; q.t = 0; q.rest = false; q.vy = -rnd(380, 620); q.vx = q.vx * .4 + rnd(-110, 110); q.vr = rnd(-9, 9); q.left = Math.max(q.left, 6); S.play('popone', { x: q.x, v, p: rnd(1, 1.6), gap: .04 }); FX.ring(q.x, q.y, 70, CORN, .22, .9); }
function munch(q, g) { q.on = false; g.mnT = W.t + .85; g.joy = 1; if (q.hd) g.nibble(); else { W.munch(g, .9, null, .3); g.s.squash(-110); if (chance(.25)) g.laugh(); } crunch(CRISP, g.x, 1.25, q.hd ? .6 : .2); FX.crumbs(q.x, q.y, 3, CORN); if (chance(.3)) FX.hearts(g.s.cx, g.s.cy - g.h * .4, 2); W.emit('eat', g, 'popcorn'); }
function cornTick(q, dt) {
  if (q.st > 0) { q.st -= dt; return; } q.t += dt; q.left -= dt; if (q.kn > 0 && (q.kn -= dt) <= 0) kernel(q); q.k += (1 - q.k) * Math.min(1, dt * 16); if (q.left <= 0) { q.on = false; return; }
  if (q.to) { const g = q.to, m = g.pt('m', B); if (g.dead || g.hide || g.glass) { q.to = null; q.rest = false; return; } q.tt -= dt; const p = clamp(1 - q.tt / q.T, 0, 1); q.x = lerp(q.x0, m.x, p); q.y = lerp(q.y0, m.y, p) - Math.sin(p * Math.PI) * q.up; q.rot += q.vr * dt; g.want1 = 1.9; if (p >= 1) munch(q, g); return; }
  if (q.rest) return; const v = W.view; q.vy += 1080 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt; if (q.x < v.x + 24 && q.vx < 0 || q.x > v.x + v.w - 24 && q.vx > 0) q.vx *= -.6; if (q.y > q.fl) { q.y = q.fl; if (q.vy > 110) { S.play(q.kn > 0 ? 'tok' : 'popone', { x: q.x, v: .10, p: q.kn > 0 ? 2 : 1.7, gap: .05 }); q.vy *= -.42; q.vx *= .6; q.vr *= .5; } else { q.rest = true; q.vy = 0; } }
  if (q.t < .10 || q.vy < -260 || q.kn > 0) return; for (const g of W.friends) { if (g === q.own && q.t < .8 || g.hide || g.glass || g.mode === 'sleep') continue; const m = g.pt('m', B), d = Math.hypot(m.x - q.x, m.y - q.y); if (d > 240 || g.mnT > W.t) continue; g.want1 = 1.75; if (d < 120) { g.mnT = W.t + 1; feed(q, g, .15, 0); return; } }
}
const feed = (q, g, T, up) => { q.to = g; q.T = q.tt = T; q.up = up; q.x0 = q.x; q.y0 = q.y; };
const nearF = (x, r) => { let g = null; for (const f of W.friends) if (!f.hide && !f.glass && f.mode !== 'sleep' && Math.abs(f.s.cx - x) < r) { r = Math.abs(f.s.cx - x); g = f; } return g; };
W.on('tapEmpty', (x, y) => { let q = null, d = 62; for (const c of CN) if (c.on && c.rest) { const l = Math.hypot(c.x - x, c.y - y); if (l < d) { d = l; q = c; } } if (!q) return; if (q.kn > 0) { kernel(q, .7); return; } const g = nearF(q.x, 900); S.play('popone', { x: q.x, v: .7, p: 1.35 }); if (g) { q.rest = false; q.left = 3; q.vr = 12; q.hd = 1; feed(q, g, .5, 150); g.lookAt = q; W.after(.6, () => { if (g.lookAt === q) g.lookAt = null; }, g); } });
W.on('stroke', p => { for (const c of CN) if (c.on && !c.to && Math.hypot(c.x - p.x, c.y - p.y) < 66) { W.rubbed(); c.rest = false; c.vx = clamp(p.vx, -900, 900) * .7 + rnd(-60, 60); c.vy = -rnd(120, 300); c.vr = c.vx * .02; } });
function drawCorns(R) { if (!CT) cornTex(); for (const q of CN) { if (!q.on || q.st > 0) continue; const s = q.S * q.k * Math.min(1, q.left * 3) * (q.kn > 0 ? .62 : 1); if (q.rest) FX.icon(K.ball, q.x, q.y + s * .30, s * .9, [.36, .24, .12], .20, 0, false, .34); CO.uv = CUV[q.kn > 0 ? 3 : q.v]; CO.rot = q.rot; CO.c = 0xffffffff; R.spr(CT, q.x, q.y, s, s, CO); } }
def('pop', {
  dur: 9, start(f, e) { e.q = 0; e.n = 0; if (e.from === 'corn') for (let i = 0; i < 5; i++) S.play('tok', { x: f.x, v: .4, p: 1.5 + i * .12, d: i * .07, gap: 0 }); else S.play('tummy', { x: f.x, v: .7, p: 1.2 }); }, again(f, e) { e.q = 0; e.n = 0; },
  tick(f, e, c, dt) {
    if (f.glass || f.mode === 'bubble') return; const s = f.s, warmup = e.T < 1.1, held = f.mode === 'held'; if (warmup) S.keep('pc' + f.id, 'popcorn', (.2 + .4 * e.T) * (e.from === 'corn' ? .3 : 1), 1, f.x); if ((e.q -= dt) > 0) return; e.q = warmup ? lerp(.26, .10, e.T) : rnd(.10, .30) / (.7 + .3 * e.k) * (e.t < 1.5 ? 2.2 : 1); this.one(f, e, c, warmup ? .55 : 1); if (warmup) return; if (!e.go) { e.go = 1; f.say(['펑펑! 팝콘이다!', '선물이야!', '깜짝이야, 히히!'], { again: 25 }); gaze(f, 640, true); S.play('popcorn', { x: f.x, v: e.from === 'corn' ? .25 : .7 }); }
    const p = f.ptr; if (held && p && p.vx !== undefined) { const v = Math.hypot(p.vx, p.vy); if (v > 60) c.aim(p.vx / v, p.vy / v, .7); c.assist(.12, v < 90); corn(f, c.ax, c.ay - .25, 620); if (chance(.5)) corn(f, c.ax, c.ay, 760); f.want1 = 2; } else { corn(f, rnd(-.7, .7), -1, rnd(420, 700)); if (loose(f) && !f.air && chance(.55)) { s.push(rnd(-130, 130), -rnd(230, 430)); s.spin(rnd(-3, 3)); } } f.gape(.12, 1.9);
  },
  one(f, e, c, k, hv = 0) { const i = e.n++ % 3 * 3, u = rnd(.16, .84), v = rnd(.40, .88), a = f.s.at(u, v, A); c.bump[i] = u; c.bump[i + 1] = v; c.bump[i + 2] = .85 * k; S.play(e.from === 'corn' ? 'tok' : 'popone', { x: f.x, v: hv || (e.from === 'corn' ? .1 : .15) + .15 * k, p: rnd(.9, 1.4) * (e.from === 'corn' ? 1.5 : 1), gap: .04 }); f.s.poke(a.x, a.y, 240 * k, .2); if (f.slot) f.s.squash(-200 * k); },
  tap(f, e, c, z, p) { for (let i = 0; i < 4; i++) { this.one(f, e, c, 1, .6); corn(f, rnd(-.8, .8), -1, rnd(480, 760), i * .05); } S.play('popcorn', { x: f.x, v: .6 }); f.gape(.3, 2); if (loose(f) && !f.air) f.s.push(rnd(-80, 80), -480); return true; }, end(f, e) { if (e.quiet) return; corn(f, 0, -1, 640); S.play('burp', { x: f.x, p: 1.2 * f.low, v: .3 }); f.gape(.4, 1.5); },
});

// ---- 11. 수박씨 ---- 볼이 빵빵. 퉤퉤퉤 쏘면 옆 친구 이마에도, 화면 유리에도 착. 들고 있으면 손이 가는 쪽으로
function seedTex() { if (seedT) return seedT; const cv = document.createElement('canvas'); cv.width = 48; cv.height = 72; const g = cv.getContext('2d'); g.translate(24, 36); g.beginPath(); g.moveTo(0, -32); g.bezierCurveTo(20, -12, 21, 28, 0, 32); g.bezierCurveTo(-21, 28, -20, -12, 0, -32); g.fillStyle = '#2b1a16'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#140b09'; g.stroke(); g.fillStyle = 'rgba(255,235,215,.75)'; g.beginPath(); g.ellipse(-7, -4, 3.6, 11, .16, 0, 7); g.fill(); return seedT = W.R.fromSource(cv, { mip: true }); }
let glsT = 0; const CKUV = [[0, 0, .455, 1], [.545, 0, 1, 1]];
const seedHit = (q, dt) => {
  if ((q.n = (q.n || 0) + 1) < 4) return; const v = W.view, t = q.max - q.life; if (q.fl) { if (t < .26) return; const x = q.x - W.cam.x, y = q.y, G2 = Glass; if (x > 60 && x < W.vw - 60 && y > 60 && y < 640 && G2.T) { const R = W.R; R.into(G2.T, W.vw, 800); R.spr(seedTex(), x, y, 27, 40, { rot: rnd(-.6, .6) }); R.out(); G2.count(x, y, 15, .25, G2.g); G2.n = 1; G2.t = Math.max(G2.t, 11); S.play('tok', { v: .2, p: 1.7 }); FX.ring(q.x, y, 60, WHITE, .25, .7); q.life = 0; q.own = null; } else q.fl = false; return; }
  const g = W.friendAt(q.x, q.y, q.own); if (g && !g.glass && (q.dp = (q.dp === undefined ? rnd(0, .19) : q.dp) - dt) <= 0) { const u = g.s.inv(q.x, q.y, B); let n = 0; for (const k of g.stick) if (k.tx === seedT) n++; if (n < 7) g.stick.push({ tx: seedTex(), u: clamp(u.u, .08, .92), v: clamp(u.v, .04, .92), w: 20 / g.w, rot: rnd(-.7, .7), t: 12 }); g.s.poke(q.x, q.y, 260, .14); g.shut = Math.max(g.shut || 0, .3); S.play('tap', { x: g.x, v: .25, p: rnd(1.3, 1.6) }); if (!(g.sdT > W.t)) { g.sdT = W.t + 2.5; W.after(.2, () => g.laugh(), g); } W.emit('seed', g, q.own); q.life = 0; q.own = null; return; }
  if (q.x < v.x + 10 && q.vx < 0 || q.x > v.x + v.w - 10 && q.vx > 0) { q.vx *= -.5; S.play('tok', { x: q.x, v: .15, p: 1.6 }); } if (q.y > q.fy) { q.fn = null; q.own = null; q.aim = false; q.rot = rnd(6); q.floor = q.fy; q.bn = .4; q.vy *= -.35; S.play('tok', { x: q.x, v: .15, p: 1.9, gap: .06 }); return; } if (q.n % 3 === 0) { const w = W.waterAt(q.x, q.y); if (w) { if (w.poke) w.poke(q.x, 90, 16); S.play('drip', { x: q.x, v: .2, p: 1.3 }); q.life = 0; } }
};
function spitSeed(f, c, k = 1, sv = .6) {
  const m = f.pt('m', A), a = Math.atan2(c.ay, c.ax) + rnd(-.15, .15), v = rnd(820, 1020) * k, x = Math.cos(a), y = Math.sin(a), q = FX.add({ k: K.seed, x: m.x + x * 22, y: m.y + y * 22, vx: x * v, vy: y * v - 60, g: 820, s0: 30, s1: 30, life: 1.7, c: [.24, .14, .12], aim: true, fout: .08, z: 2, fn: seedHit }); if (q) { q.own = f; q.n = 0; q.dp = undefined; q.fl = !(glsT > W.t) && chance(.2) && c.ay < .2; if (q.fl) { q.s1 = 70; glsT = W.t + 1.3; q.vx += rnd(-160, 160); q.vy += rnd(-220, 120); } q.fy = f.lane + rnd(-8, 26); } S.play('spit', { x: f.x, v: sv, p: rnd(1.05, 1.35), gap: .05 });
  FX.add({ k: K.drop, x: m.x + x * 20, y: m.y, vx: x * 260, vy: y * 260 - 60, g: 900, s0: 11, s1: 6, life: .3, a: .8, z: 2 }); f.gape(.09, 1.5); f.s.poke(m.x, m.y, 170, .14); c.cheek *= .72; if (f.mode !== 'held' && !f.slot && !f.air) f.s.push(-x * 40, 0);
}
def('seeds', {
  dur: 11, start(f, e) { e.q = 1; e.n = 0; S.play('munch', { x: f.x, v: .5 }); f.shut = .3; }, again(f, e) { e.q = 0; e.n = 0; },
  tick(f, e, c, dt) {
    if (f.glass || f.mode === 'bubble') return; c.cheekTo = e.T < .25 ? .2 : .85; if (!(f.aahT > 0) && f.mode !== 'held') { f.skin.f.mouth = Math.min(f.skin.f.mouth, .62); f.skin.f.big = 0; } if (e.T < .9) return; if (!e.go) { e.go = 1; f.say(['퉤퉤! 수박씨다!', '퉤!', '히히!', '히히, 장난이야!'], { again: 25 }); } const p = f.ptr; e.q -= dt;
    if (f.mode === 'held' && p && p.vx !== undefined) { const v = Math.hypot(p.vx, p.vy); if (v > 60) c.aim(p.vx / v, p.vy / v, dt * 12); c.assist(dt, v < 90); f.s.want = clamp(c.ax * .3, -.3, .3); c.lean = .15; if (e.q < 0) { e.q = .13; spitSeed(f, c, .9 + Math.min(.4, v / 2600)); } return; }
    // 혼자서는 하나, 둘, 셋 연발
    if (e.q < 0) { if (e.n % 3 === 0) { let g = null, d = 620; for (const o of W.friends) if (o !== f && !o.hide && !o.glass) { const l = Math.abs(o.s.cx - f.s.cx); if (l < d) { d = l; g = o; } } if (g) { g.pt('o', B); f.pt('m', A); const dx = B.x - A.x, dy = B.y - 30 - A.y - Math.abs(dx) * .42; const l = Math.hypot(dx, dy) || 1; c.ax = dx / l; c.ay = dy / l; } else { c.seek(); c.ay = -.4; } } spitSeed(f, c, 1, .3); e.n++; e.q = e.n % 3 ? .15 : rnd(.8, 1.3); }
  },
  tap(f, e, c, z, p) { if (e.T < .9) return true; if (e.n % 3 === 0) c.seek(620); c.ay = Math.min(c.ay, -.2); spitSeed(f, c, 1.1); e.n++; W.after(.09, () => f.coat && spitSeed(f, f.coat, 1), f); return true; }, end(f, e, c) { c.cheekTo = 0; if (!e.quiet) { S.play('gulp', { x: f.x, v: .2 }); f.laugh(); } },
  // 씨를 가득 문 볼따구니
  over(f, e, c, R) { const t = T.cheek, k = c.cheek, M = f.m.mouth; if (!t.ready || k < .06 || f.curled || !M) return; const z = f.w * (.10 + .13 * k); CO.c = col(1, 1, 1, Math.min(1, k * 2.4)); CO.rot = f.s.a; for (let i = 0; i < 2; i++) { const a = f.s.at(M[0] + (i ? 1 : -1) * (M[2] * .5 + .095), M[1] + .012, A), b = 1 + .05 * Math.sin(W.t * 11 + i * 2.4); CO.uv = CKUV[i]; R.spr(t, a.x, a.y, z * b, z * .93 * b, CO); } },
});

// ---- 12. 우유 ---- 하얀 우유 수염이 척, 하아 시원한 한숨. 문지르면 지워지고 옆 친구가 보고 깔깔
const INK = [.3, .8, .9, .9, .9, .9, .8, .3, .8, 1, 1, 1, 1, 1, 1, .8, .3, .9, 1, 1, 1, 1, .9, .3, 0, .2, .2, .3, .3, .2, .2, 0];      // 수염이 있는 자리(8×4칸)
def('beard', {
  dur: 18, start(f, e) { e.fb = W.R.target(160, 76); const t = T.milk; e.g = Float32Array.from(INK); e.dr = rnd(1, 2); e.lf = .9; e.ink = false; e.tex = t; f.beard = true; S.play('glug', { x: f.x, v: .5 }); W.after(.55, () => { if (!has(f, 'beard')) return; S.play('ah', { x: f.x, v: .7, p: f.low }); f.shut = 1; f.gape(.7, 1.3); f.pt('m', A); const d = f.an.m[0] > .5 ? 1 : -1; for (let i = 0; i < 4; i++) puff(A.x + d * 12, A.y, d * rnd(60, 150), rnd(-40, 10), 14, 60, rnd(.7, 1.1), WHITE, .85, zz(f)); }, f); }, again(f, e) { e.ink = false; e.g.set(INK); S.play('glug', { x: f.x, v: .5 }); },
  tick(f, e, c, dt) {
    f.beard = true; if (has(f, 'fire')) douse(f); if (!e.ink && T.milk.ready) { const R = W.R; e.ink = true; R.into(e.fb, 1, 1, [0, 0, 0, 0]); R.spr(T.milk, .5, .5, 1, 1); R.out(); } if ((e.dr -= dt) < 0) { e.dr = rnd(1.8, 3.4); const q = f.s.at(f.an.m[0] + rnd(-.12, .12), f.an.m[1] + .05, A); FX.add({ k: K.drop, x: q.x, y: q.y, vy: 10, g: 420, s0: 10, s1: 13, life: .8, c: WHITE, a: .95, z: zz(f), floor: f.lane }); }
    if ((e.lf -= dt) < 0) { e.lf = rnd(3.5, 6); let g = null, d = 560; for (const o of W.friends) if (o !== f && !o.hide && !o.glass && !o.held && o.mode !== 'sleep' && Math.abs(o.s.cx - f.s.cx) < d) { d = Math.abs(o.s.cx - f.s.cx); g = o; } if (g) { g.lookAt = f; W.after(.4, () => { g.laugh(true); g.s.wobble(260); }, g); W.after(2, () => { if (g.lookAt === f) g.lookAt = null; }, g); if (!e.said) { e.said = 1; g.say(['우유 수염이다!', '히히!', '히히, 장난이야!'], { again: 30 }); } } }
  },
  rub(f, e, c, u, v, l, p) {
    if (f.curled) return; beardBox(f, e); const X = (u - e.bu) / e.bw + .5, Y = (v - e.bv) / e.bh + .5; if (X < -.1 || X > 1.1 || Y < -.35 || Y > 1.35 || l < .4) return; const R = W.R, gl = R.gl; R.into(e.fb, 1, 1); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); FX.icon(K.ball, X, Y, .22, WHITE, Math.min(.42, l * .022), 0, false, 160 / 76); R.out(); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); let s = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) { const d = Math.hypot((i + .5) / 8 - X, ((j + .5) / 4 - Y) * .48), n = j * 8 + i; if (d < .10) e.g[n] *= 1 - Math.min(.36, l * .018); s += e.g[n]; }
    S.keep('mlkw', 'wipe', clamp(l / 18, .1, .5), 1.2, p.x); if (chance(l * .02)) FX.burst(K.ball, p.x, p.y, 1, { sp: 170, s: 12, g: 800, life: .45, c: WHITE, z: zz(f) }); f.shut = Math.max(f.shut || 0, .1); if (s < 8) { e.t = 0; e.wiped = 1; }
  },
  wet(f, e) { if (e.wn === W.n) return; e.wn = W.n; e.w = (e.w || 0) + W.dt; if (e.w > 1) e.t = Math.min(e.t, .4); }, end(f, e) { f.beard = e.ink = false; W.R.free(e.fb); if (e.quiet) return; if (e.wiped) { f.pt('m', A); FX.sparkle(A.x, A.y, 6, 40, { z: zz(f) }); S.play('sparkle', { x: f.x, v: .6 }); f.laugh(true); } },
});

// ================= 조합 ================= 불 + 방귀 = 불꽃 로켓
export function ignite(f) { if (f.dead || has(f, 'rocket') || f.glass || f.mode === 'bubble') return; for (const n of ['gas', 'fire', 'float']) { const e = f.eff.get(n); if (e && e.x) { e.quiet = 1; f.uneffect(n); } } KK = 1; f.effect('rocket', D.rocket); }
def('rocket', {
  dur: 6, start(f, e, c) { e.go = 0; e.a = -Math.PI / 2; e.tr = 0; e.q = 0; f.chg = 0; S.play('matchlit', { x: f.x }); S.play('tummy', { x: f.x, v: .8, p: 1.3 }); f.gape(1, 1.6); c.bellyTo = .5; gaze(f, 700); f.say(['로켓이다! 슈우웅!', '쿠웅! 깜짝 놀랐지?', '깜짝이야, 히히!'], { again: 25 }); },
  tick(f, e, c, dt) {
    const s = f.s, v = W.view; if (e.done) { c.jt = 0; if (e.T > e.done + .25 && (!f.air || f.slot || f.mode !== 'free') || e.T > e.done + 3) e.t = 0; return; }
    // 부글부글 떨다가
    if (e.T < .8) { c.shiver = 1.7; c.bellyTo = .4 + .3 * e.T; s.press = Math.max(s.press, f.mode === 'held' ? 0 : .35); S.keep('rk' + f.id, 'fizz', .4 + e.T * .5, .9 + e.T, f.x); f.s.at(.5, .95, A); if (chance(dt * 40)) FX.add({ k: chance(.5) ? K.flame : K.spark, x: A.x + rnd(-22, 22), y: A.y, vx: rnd(-150, 150), vy: rnd(-20, 90), s0: 24, s1: 8, life: .3, c: pick(EMBER), z: zz(f) }); return; }
    if (!e.go) { e.go = 1; e.t0 = e.T; s.press = 0; letGo(f); if (f.slot) f.leave(); f.mode = 'free'; f.thrown = false; e.sd = s.cx < v.x + v.w / 2 ? 1 : -1; e.v = 700; s.grav = 0; s.right = 0; c.bellyTo = 0; S.play('whoosh', { x: f.x, v: 1, p: .7 }); S.play('firework', { x: f.x, v: .8, p: .7 }); FX.poof(s.cx, s.cy + f.h * .4, 2, [1, .92, .8]); for (const g of W.friends) if (loose(g) && g !== f && !g.air) g.hop(0, 1.2); }
    if (f.mode !== 'free' || f.slot) { this.land1(f, e, c); return; } const t = e.T - e.t0; e.v = Math.min(1080, e.v + dt * 1500); f.z = 2600;
    // 솟구쳤다가 한 바퀴 반 빙글, 마지막에 위로 슈웅 → 불꽃놀이
    if (t > .26 && e.tr < TAU) { const w = e.sd * 5.1 * dt; e.a += w; e.tr += Math.abs(w); } let nx = Math.cos(e.a), ny = Math.sin(e.a); const m = f.w * .4; if (s.cx < v.x + m && nx < 0 || s.cx > v.x + v.w - m && nx > 0) { nx = -nx; e.a = Math.atan2(ny, nx); e.sd = -e.sd; f.s.wobble(300); S.play('boing', { x: f.x, v: .5 }); } let fl = f.lane - s.foot - 20; for (const b of W.bins) if (!b.shut && s.cx > b.x0 - 20 && s.cx < b.x1 + 20 && s.cy + s.foot * .5 < b.mouth + 8) fl = Math.min(fl, b.mouth - s.foot * .5 - 40); if (s.cy > fl && ny > 0) { ny = -Math.abs(ny); e.a = Math.atan2(ny, nx); S.play('boing', { x: f.x, v: .4, p: 1.2, gap: .2 }); }
    s.setV(nx * e.v, ny * e.v); let d = e.a + Math.PI / 2 - s.a; d -= TAU * Math.round(d / TAU); s.a += d * Math.min(1, dt * 16); s.w0 = 0; c.foot = true; c.ax = -Math.sin(s.a); c.ay = Math.cos(s.a); c.jk = 'fire'; c.jw = 1.05; c.jt = .1; f.want1 = 2; S.keep('rk' + f.id, 'fire', .9, 1.2, f.x);
    e.q -= dt; if (e.q < 0) { e.q = .03; f.s.at(.5, .96, A); FX.add({ k: K.star, x: A.x, y: A.y, vx: -nx * 160 + rnd(-90, 90), vy: -ny * 160 + rnd(-90, 90), g: 240, s0: 14, s1: rnd(18, 34), life: rnd(.5, .9), c: pick(STAR), vr: 5, fout: .5 }); puff(A.x, A.y, -nx * 120, -ny * 120, 26, 80, .7, [.96, .94, .92], .55); }
    if (e.tr >= TAU && (s.cy < f.h * .55 || t > 2.6)) { FX.confetti(s.cx, s.cy, 26, { z: 2, sp: 620, wd: TAU }); FX.stars(s.cx, s.cy, 14, { z: 2, sp: 560 }); FX.ring(s.cx, s.cy, 420, [1, .9, .5], .5, .9); S.play('firework', { x: f.x, v: 1 }); S.play('yay', { x: f.x, v: .5 }); this.land1(f, e, c); s.setV(e.sd * 90, -240); s.spin(e.sd * 5); }
  },
  land1(f, e, c) { const s = f.s; e.done = e.T; s.grav = f.mode === 'bubble' ? 0 : G; s.right = 1; c.foot = false; c.jt = 0; c.jk = null; c.jp = 0; c.hn = 0; c.bellyTo = 0; f.flew = true; c.soot = .9; c.sootT = W.t + 3; }, tap(f, e) { return !e.done; }, thrown() { return true; },
  end(f, e, c) { if (!e.done) this.land1(f, e, c); if (f.mode !== 'bubble' && !has(f, 'float')) f.s.grav = G; f.s.right = 1; c.bellyTo = 0; f.dizzy = Math.max(f.dizzy, .9); if (!e.quiet) { W.after(.5, () => cough(f), f); } },
});
// 꼬마가 된 친구를 컵·그릇에 놓으면 쏙 들어가 머리만 쏙
const HOLE = { cup: [.80, .66], bowl: [.86, .50], cookpot: [.80, .60] }, nests = [];
W.on('drop', f => { if (f.isFriend && has(f, 'small') && !f.slot && (f.mode === 'free' || f.mode === 'held')) cupFor(f); });
function cupFor(f, fall) {
  const y = f.s.cy + f.s.foot; for (const t of W.things) { const h = t.art && HOLE[t.art]; if (!h || t.hide || t.slot || t.dead || nests.some(n => n.t === t) || back0.some(n => n.t === t)) continue; const dx = Math.abs(t.x - f.s.cx), r = t.y - t.h; if (fall ? dx < t.w * .66 && y > r - 30 && y < r + 70 : dx < 90 && y > r - 130 && y < t.y + 60) { W.after(0, () => nest(f, t, h), f); return; } }
}
function nest(f, t, h) {
  if (f.slot || f.mode !== 'free' || t.dead || t.hide || nests.some(n => n.t === t) || back0.some(n => n.t === t)) return; const n = { f, t, w0: t.w, h0: t.h, h, sl: null, k: 0, fl: 0 };
  n.sl = { many: true, solo: true, noSh: true, dry: true, z: t.z + .2, tap() { t.boing(5); f.s.squash(-420); S.play('squeak', { x: f.x, v: .6, p: 1.3 }); f.laugh(); return true; }, out() { const i = nests.indexOf(n); if (i >= 0) nests.splice(i, 1); f.seat = null; f.hit = Object.getPrototypeOf(f).hit; n.w1 = t.w; n.k = 1; back0.push(n); S.play('pop', { x: f.x, v: .7, p: 1.2 }); const e = f.eff.get('small'); if (e) setSize(f, e.K); } };
  f.put(n.sl); nests.push(n); f.grow(.4); f.hit = (x, y) => y < t.y - t.h * .92 && Object.getPrototypeOf(f).hit.call(f, x, y); f.sitAt(t.x, t.y, { floor: t.y - 6, u: .5 }); S.play('plop', { x: t.x, v: .8 }); S.play('clink', { x: t.x, v: .4 }); f.laugh(true); f.s.squash(500);
}
const back0 = [];
function nestTick(dt) {
  for (let i = nests.length - 1; i >= 0; i--) {
    const n = nests[i], { f, t } = n; if (t.dead || !has(f, 'small') || f.slot !== n.sl) { if (f.slot === n.sl) f.launch(rnd(-140, 140), -620, 3); continue; } n.k = Math.min(1, n.k + dt * 5);
    const w = lerp(n.w0, Math.max(n.w0, f.w * .60 / n.h[0]), n.k); t.sized = true; t.w = w; t.h = n.h0 * w / n.w0; const fl = Math.min(t.y - 4, t.y - t.h + f.h * .40); if (f.seat) { f.seat.x = t.x; f.seat.y = f.seat.floor = fl; for (const g of f.s.grabs) if (g.id === 'seat') g.tx = t.x; } n.sl.z = t.held ? 5000 : t.z + .2; if (t.held) f.s.want = clamp(t.rot, -.4, .4);
  }
  for (let i = back0.length - 1; i >= 0; i--) { const n = back0[i]; n.k -= dt * 4; const k = Math.max(0, n.k); n.t.w = lerp(n.w0, n.w1, k); n.t.h = n.h0 * n.t.w / n.w0; if (k <= 0) back0.splice(i, 1); }
}

// ================= 매 장면 =================
function tickAll(dt) {
  for (let i = coats.length - 1; i >= 0; i--) { const c = coats[i]; if (c.sz && !c.f.glass) sizeTick(c, dt); c.tick(dt); } for (let i = links.length - 1; i >= 0; i--) if (links[i]) linkTick(links[i], dt); for (const q of threads) if (q.on) threadTick(q, dt); for (const q of CN) if (q.on) cornTick(q, dt); for (const o of iced.values()) icedTick(o, dt); for (const s of temps.values()) waterTick(s, dt); for (const q of stains) if (q.t > 0) { q.t -= dt; q.k = Math.min(1, q.k + dt * 5); } if (nests.length || back0.length) nestTick(dt);
}
// 바닥과 벽의 자국(친구들 뒤)
function drawBack(R) {
  for (const q of stains) {
    if (q.t <= 0 || !W.seen(q.x, 200)) continue; const a = Math.min(1, q.t / 2.5) * (q.wall ? .82 : .62), s = q.r * 2 * q.k;
    if (q.wall) { goo(R, q, a); continue; }
    // 발자국(동그란 발바닥에 발가락 셋), 고인 웅덩이, 흩어진 얼룩
    if (q.pud === 2) { FX.icon(K.ball, q.x, q.y, s, q.c, a * 1.3, 0, false, .52); for (let i = -1; i < 2; i++) FX.icon(K.ball, q.x + i * s * .42, q.y - s * (i ? .34 : .43), s * .36, q.c, a * 1.3, 0, false, .7); continue; }
    if (q.pud) { FX.icon(K.ball, q.x, q.y, s * 1.1, q.c, a * 1.3, 0, false, .30); FX.icon(K.ball, q.x + s * .62 * Math.cos(q.rot * 9), q.y + s * .10, s * .34, q.c, a * 1.3, 0, false, .34); FX.icon(K.ball, q.x - s * .14, q.y - s * .05, s * .42, WHITE, a * .5, 0, false, .20); continue; }
    FX.icon(K.splat, q.x, q.y, s, q.c, a, 0, false, q.asp); FX.icon(K.ball, q.x - s * .12, q.y - s * .03, s * .5, WHITE, a * .22, 0, false, q.asp);
  }
}
function goo(R, q, a) {
  const gl = R.gl, U = PW.u, r = q.r * q.k, h = Math.max(0, q.y1 - q.y); if (r < 4) return; quad(R, PW, q.x, q.y, -r * 1.4, -r, r * 1.4, h + r * 1.2);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, noise.id); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(U.uN, 1); gl.uniform1f(U.uM, q.c === MOCHI ? 1 : 0); gl.uniform4f(U.uJ, q.rot, a, 0, 0); gl.uniform2f(U.uL, r, h); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); R.calls++; R.cur = null;
}
// 꿀 실과 풍선 줄(친구들 앞)
function drawTop(R) {
  for (const q of threads) if (q.on) drawThread(R, q); for (const c of coats) { const f = c.f, e = f.eff.get('float'), p = f.ptr; if (e && f.mode === 'held' && p && e.ln > .02 && e.x) { f.s.at(.5, .95, A); const n = 12; for (let i = 0; i < n; i++) { const t = i / (n - 1), s = Math.sin(t * Math.PI); LN[i * 2] = lerp(A.x, p.x, t) + Math.sin(t * 7 - W.t * 3) * 5 * s - e.vx * .02 * s; LN[i * 2 + 1] = lerp(A.y - 4, p.y, t) + s * 6; } R.line(LN, n, 7, col(.92, .42, .62)); R.line(LN, n, 3, col(1, .80, .90)); FX.icon(K.heart, A.x, A.y + 2, 30, [1, .48, .66], 1, Math.sin(W.t * 3) * .2); FX.icon(K.ball, p.x, p.y, 26, [1, .50, .68], 1); }
    if (c.jk === 'fire' && c.hn > 5 && W.night > .25) W.light(c.nx[6], c.ny[6], 330, [1, .66, .30], W.night * .9 * Math.min(1, c.jp)); }
  for (const q of CN) if (q.on) { drawCorns(R); break; }
  // 쏙 들어간 컵은 친구 앞에 한 번 더
  for (const n of nests) { const t = n.t; if (t.tx && t.tx.ready) { R.spr(t.tx, t.x, t.y - t.h / 2 * t.k, t.w * (2 - t.k), t.h * t.k, { rot: t.rot }); } }
}
// 불길·입김은 어두운 밤에도 환하게(어둠 위에)
function drawOver(R) { for (const c of coats) if (c.jk && !c.f.hide) c.drawJet(R); }

// ================= 효과 걸기 =================
// 성질끼리 만나는 규칙: 뜨겁다↔차갑다, 크다↔작다는 서로 지우고, 불+가스는 로켓. 나머지는 겹쳐서 함께 살아요
export function applyEffect(f, name, k = 1, from = null) {
  if (!f || f.dead || !E[name] || !f.s) return null; init(); k = clamp(+k || 1, .4, 2.4); const c = coat(f), end = (n, q) => { const e = f.eff.get(n); if (e && e.x) { if (q) e.quiet = 1; f.uneffect(n); return e; } return null; };
  if (f.mode === 'sleep' && name !== 'beard') f.wake(true); if (f.glass) { W.after(2.2, () => applyEffect(f, name, k, from), f); return null; } if (has(f, 'rocket') && (name === 'fire' || name === 'gas')) return null;
  if (name === 'ice' && has(f, 'fire') || name === 'fire' && has(f, 'ice')) { end('ice', 1); end('fire', 1); clash(f); return null; } if (name === 'beard' && has(f, 'fire')) douse(f); if (name === 'fire' && has(f, 'beard')) end('beard', 1);
  if (name === 'big' && has(f, 'small') || name === 'small' && has(f, 'big')) { end('big'); end('small'); f.gape(.6, 1.5); return null; } if (name === 'fire' && has(f, 'gas') || name === 'gas' && has(f, 'fire')) { ignite(f); return f.eff.get('rocket'); }
  if (name === 'fire' && f.inW && !f.inW.off) f.inW.poke && f.inW.poke(f.x, 200, 60); KK = k; KF = from; const e = f.effect(name, D[name], (LONG[name] || 10) * (.7 + .3 * k)); KK = 1; KF = null; W.emit('effect', f, name, k); return e;
}
// 불 + 얼음: 펄펄 김이 솟고 온몸이 흠뻑 젖어 푸르르르
function clash(f) {
  const s = f.s, z = zz(f); hiss(s.cx, s.cy, 2.6, z); S.play('fizz', { x: f.x, v: .8 }); f.shut = 1; f.gape(.8, 1.5); s.squash(-480); s.wobble(420); let n = 0; const go = () => { if (n++ > 12) return; for (let i = 0; i < 2; i++) puff(s.cx + rnd(-.5, .5) * f.w, s.cy + rnd(-.45, .3) * f.h, rnd(-70, 70), -rnd(120, 300), 26, rnd(90, 150), rnd(.7, 1.2), WHITE, .8, z); if (W.seen(s.cx, 0) && n % 3 === 0) mist(.06, s.cx, 300); W.after(.07, go, f); }; go(); for (let i = 0; i < 4; i++) f.skin.put('wet', rnd(.2, .8), rnd(.1, .9), .34, .8);
  for (let i = 0; i < 12; i++) drip(s.cx + rnd(-.5, .5) * f.w, s.cy + rnd(-.4, .3) * f.h); if (loose(f)) f.hop(0, 1.6); f.shk = 0; W.after(1.1, () => { f.shk = 0; f.shakeOff(); }, f); W.after(2, () => f.laugh(true), f); W.emit('effect', f, 'steam', 1);
}
export const effects = Object.keys(LONG);
// 커지거나 작아진 채로 껐다 켠 친구는, 이어서 놀다가 때가 되면 제 크기로 돌아와요
W.on('down', () => { if (resumed) return; resumed = true; for (const f of W.friends) { const k = sizeNow(f); if (f.drawn || !(Math.abs(k - 1) > .08) || has(f, 'big') || has(f, 'small')) continue; const n = k > 1 ? 'big' : 'small'; const e = { d: D[n], t: 14, n: 1, x: n, k: 1, T: 2, K: k }; f.eff.set(n, e); coat(f); weigh(f, k); } });
let resumed = false;

// 약한 태블릿 흉내: 그래픽 카드 없이(SwiftShader) 방마다 1초에 몇 장 그리나. node weak.mjs [포트=8791] [이름]
// 시험 컴퓨터는 빨라서 버벅임이 안 보여요. 앞뒤를 견줄 때만 쓰고, 태블릿 값이라고 믿지는 않기(v84 마당 15장, v85 60장)
import { launch, sleep } from './cdp.mjs';
const [port = '8791', name = ''] = process.argv.slice(2), b = await launch({ w: 1280, h: 800, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu'] });
try { await b.go(`http://localhost:${port}/index.html#town`, 500); const t0 = Date.now(); while (Date.now() - t0 < 40000 && !await b.ev('!!(window.YJ&&YJ.shown&&window.__w)')) await sleep(200); await sleep(4000); const o = [];
  for (const r of ['yard', 'bath', 'kit', 'bed']) { await b.ev(`(()=>{const W=__w.W,P=W.P['${r}'];W.cam.to=null;W.cam.x=W.stopNear(P.x0!==undefined?P.x0:P.X(0));W.R.resize(1);W.vw=W.R.vw;})()`); await sleep(1200); o.push(r + ' ' + await b.ev(`(async()=>{const W=__w.W;let n=0;const d=W.draw;W.draw=function(){n++;W.idle=0;return d.apply(this,arguments)};const t=performance.now();await new Promise(r=>setTimeout(r,3500));delete W.draw;if(W.draw!==d)W.draw=d;return (n*1000/(performance.now()-t)).toFixed(1)+'장(화질 '+W.R.q+', 친구 '+W.friends.length+')'})()`)); }
  console.log(name, o.join(' · ')); } catch (e) { console.log(name, '실패', e.message); } await b.close(); process.exit(0);

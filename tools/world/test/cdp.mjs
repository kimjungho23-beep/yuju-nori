// 소리 끈 숨은 크롬 조종 도구
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const CH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
export const sleep = ms => new Promise(r=>setTimeout(r,ms));
export async function launch({w=1280,h=800,dpr=1,port=0,args=[],touch=true}={}) {
  // 한꺼번에 뜨는 시험용 크롬은 온 컴퓨터에서 열두 개까지(넘으면 자리가 날 때까지 기다림). 자리표는 locks/<노드번호>-<순번>
  const LK = path.join(path.dirname(decodeURIComponent(new URL(import.meta.url).pathname).replace(/^\/([A-Za-z]:)/,'$1')),'locks'); fs.mkdirSync(LK,{recursive:true});
  const live = () => fs.readdirSync(LK).filter(n => { try { process.kill(+n.split('-')[0],0); return true; } catch (e) { if (e.code==='EPERM') return true; try { fs.unlinkSync(path.join(LK,n)); } catch {} return false; } }).length;
  for (let i=0;i<400 && live()>=12;i++) await sleep(250+Math.random()*200); const lock = path.join(LK,process.pid+'-'+(launch.n=(launch.n||0)+1)); fs.writeFileSync(lock,''); const unlock=()=>{ try { fs.unlinkSync(lock); } catch {} }; process.setMaxListeners(0); process.once('exit',unlock);
  // 크롬 임시 폴더는 한 곳(yjchrome)에 모으고, 도구가 억지로 끊겨 남은 것(주인 노드가 이미 없는 것)은 다음에 켤 때 치워요
  const ROOT = path.join(os.tmpdir(),'yjchrome'); fs.mkdirSync(ROOT,{recursive:true}); let left=8; for (const n of fs.readdirSync(ROOT)) { if (!left) break; const m=n.match(/^(\d+)-[A-Za-z0-9]{6}$/); if (!m) continue; try { process.kill(+m[1],0); continue; } catch (e) { if (e.code==='EPERM') continue; } try { if (Date.now()-fs.statSync(path.join(ROOT,n)).mtimeMs<120000) continue; left--; fs.rmSync(path.join(ROOT,n),{recursive:true,force:true}); } catch {} }
  const prof = fs.mkdtempSync(path.join(ROOT,process.pid+'-'));
  const p = spawn(CH,['--headless=new','--mute-audio',`--remote-debugging-port=${port}`,`--user-data-dir=${prof}`,`--window-size=${w},${h}`,'--no-first-run','--no-default-browser-check','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--autoplay-policy=no-user-gesture-required','--hide-scrollbars',...args,'about:blank'],{stdio:'ignore'}); p.once('exit',unlock); p.once('error',unlock);
  let ver; for (let i=0;i<200;i++){ try { if (!port) port = +fs.readFileSync(path.join(prof,'DevToolsActivePort'),'utf8').split('\n')[0]; ver = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); if (ver.find(t=>t.type==='page')) break; } catch{} await sleep(150); }
  const ws = new WebSocket(ver.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise(r=>ws.onopen=r);
  let id=0; const wait=new Map(), logs=[], net=[]; const on=[];
  ws.onmessage = e => { const m=JSON.parse(e.data);
    if (m.id) { const w=wait.get(m.id); wait.delete(m.id); m.error ? w.rej(new Error(JSON.stringify(m.error))) : w.res(m.result); return; }
    if (m.method==='Runtime.consoleAPICalled') logs.push({t:m.params.type,s:m.params.args.map(a=>a.value??a.description??'').join(' ').slice(0,600)});
    if (m.method==='Runtime.exceptionThrown') logs.push({t:'EXC',s:(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text||'').slice(0,900)+' @'+(m.params.exceptionDetails.url||'')+':'+m.params.exceptionDetails.lineNumber});
    if (m.method==='Network.responseReceived' && m.params.response.status>=400) net.push(m.params.response.status+' '+decodeURIComponent(m.params.response.url));
    on.forEach(f=>f(m)); };
  const send=(method,params={})=>new Promise((res,rej)=>{ const i=++id; wait.set(i,{res,rej}); ws.send(JSON.stringify({id:i,method,params})); });
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:dpr,mobile:touch});
  if (touch) await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  const b = { send, logs, net, on, sleep, w, h,
    async go(url,ms=1500){ await send('Page.navigate',{url}); await sleep(ms); },
    async pre(src){ await send('Page.addScriptToEvaluateOnNewDocument',{source:src}); },
    async ev(expr){ const r=await send('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true,userGesture:true}); if (r.exceptionDetails) throw new Error('EV '+(r.exceptionDetails.exception?.description||r.exceptionDetails.text)+' :: '+expr.slice(0,160)); return r.result.value; },
    async tp(type,pts){ await send('Input.dispatchTouchEvent',{type,touchPoints:pts.map((p,i)=>({x:p[0],y:p[1],id:p[2]??i,radiusX:12,radiusY:12,force:.6}))}); },
    async tap(x,y,ms=70){ await b.tp('touchStart',[[x,y]]); await sleep(ms); await b.tp('touchEnd',[]); },
    async drag(pts,step=16,hold=30){ await b.tp('touchStart',[pts[0]]); await sleep(hold); for (let i=1;i<pts.length;i++){ const [x0,y0]=pts[i-1],[x1,y1]=pts[i]; const n=Math.max(1,Math.round(Math.hypot(x1-x0,y1-y0)/22)); for(let k=1;k<=n;k++){ await b.tp('touchMove',[[x0+(x1-x0)*k/n,y0+(y1-y0)*k/n]]); await sleep(step);} } await sleep(hold); await b.tp('touchEnd',[]); },
    async shot(file,clip,q){ const jpg=/\.jpe?g$/.test(file); const r=await send('Page.captureScreenshot',{format:jpg?'jpeg':'png',...(jpg?{quality:q||80}:{}),...(clip?{clip:{...clip,scale:clip.scale||1}}:{})}); fs.mkdirSync(path.dirname(file),{recursive:true}); fs.writeFileSync(file,Buffer.from(r.data,'base64')); return file; },
    async close(){ try{ await Promise.race([send('Browser.close'), sleep(700)]); }catch{} try{ws.close();}catch{} p.kill(); await sleep(300); try{ fs.rmSync(prof,{recursive:true,force:true,maxRetries:4}); }catch{} } };
  return b;
}

import { mkdirSync } from 'node:fs'; mkdirSync('shots', { recursive: true });

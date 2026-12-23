// 진짜 앱을 진짜 손가락 신호와 진짜 시간으로: node real.mjs [초=45] [동시=3] [포트=8791] → 오류·끊김·못 받은 파일·사진(shots/real_번호_n.jpg)
import { launch, sleep } from './cdp.mjs'; import fs from 'node:fs';
const [, , SEC = '45', N0 = '3', PORT = '8791', Q = ''] = process.argv, N = Math.min(4, +N0 || 1), GPU = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const one = async k => {
  await sleep(k * 400); const b = await launch({ w: 1280, h: 800, dpr: 1.5, args: GPU }); let s = k * 7919 + 77; const R = (a = 1, c) => { s = (s * 1103515245 + 12345) >>> 0; const v = (s >>> 8) / 16777216; return c === undefined ? v * a : a + v * (c - a); };
  let live = []; const T = (type, pts) => b.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: p[0], y: p[1], id: p[2] || 0, radiusX: 14, radiusY: 14, force: .6 })) });
  const shot = async n => { const r = await b.send('Page.captureScreenshot', { format: 'jpeg', quality: 80 }); fs.writeFileSync(`shots/real_${k}_${n}.jpg`, Buffer.from(r.data, 'base64')); };
  try {
    await b.go(`http://localhost:${PORT}/index.html${Q}#town`, 2600); await b.ev(`(() => { const F = window.__f = { n: 0, slow: 0, max: 0, L: [] }; let p = performance.now(); const go = t => { const d = t - p; p = t; F.n++; if (d > 34) F.slow++; if (d > F.max) F.max = d; F.L.push(d); requestAnimationFrame(go); }; requestAnimationFrame(go); return 1; })()`);
    const t0 = Date.now(), acts = {}; let n = 0, ns = 0; while (Date.now() - t0 < +SEC * 1000) {
      const q = R(), x = R(60, 1220), y = R(R() < .3 ? 60 : 330, 770); let a;
      if (q < .38) { a = '톡'; await T('touchStart', [[x, y]]); await sleep(R(40, 110)); await T('touchEnd', []); await sleep(R(80, 300)); }
      else if (q < .60) { a = '문지르기'; await T('touchStart', [[x, y]]); for (let i = 0; i < 22; i++) { await T('touchMove', [[x + Math.sin(i * .9) * R(50, 120), y + Math.cos(i * .4) * 40]]); await sleep(24); } await T('touchEnd', []); }
      else if (q < .85) { a = '끌어 옮기기'; const X = R(60, 1220), Y = R(180, 760); await T('touchStart', [[x, y]]); await sleep(60); for (let i = 1; i <= 18; i++) { const u = i / 18; await T('touchMove', [[x + (X - x) * u, y + (Y - y) * u - Math.sin(u * 3.14) * 90]]); await sleep(20); } await sleep(R(20, 300)); await T('touchEnd', []); }
      else if (q < .92) { a = '던지기'; const dx = R(-600, 600); await T('touchStart', [[x, y]]); for (let i = 1; i <= 6; i++) { await T('touchMove', [[x + dx * i / 6, y - 60 * i]]); await sleep(14); } await T('touchEnd', []); await sleep(400); }
      else if (q < .97) { a = '옆으로 쓸기'; const d = R() < .5 ? 1 : -1; await T('touchStart', [[640, 70]]); for (let i = 1; i <= 10; i++) { await T('touchMove', [[640 + d * 42 * i, 70]]); await sleep(14); } await T('touchEnd', []); await sleep(700); }
      else { a = '두 손'; await T('touchStart', [[x, y, 1], [Math.min(1220, x + 80), y, 2]]); for (let i = 1; i <= 12; i++) { await T('touchMove', [[x - i * 9, y - i * 4, 1], [Math.min(1230, x + 80 + i * 9), y - i * 4, 2]]); await sleep(22); } await T('touchEnd', []); }
      acts[a] = (acts[a] || 0) + 1; n++; if (Date.now() - t0 > (ns + 1) * (+SEC * 1000 / 4)) await shot(++ns);
    }
    const f = JSON.parse(await b.ev(`(() => { const F = window.__f, L = F.L.slice(10).sort((a, b) => a - b), q = p => +L[Math.floor(L.length * p)].toFixed(1); return JSON.stringify({ 장면수: L.length, 가운데ms: q(.5), 느린5: q(.95), 느린1: q(.99), 가장느림: +L[L.length - 1].toFixed(0), 끊김비율: +(F.slow / F.n * 100).toFixed(1) + '%' }); })()`));
    const ex = b.logs.filter(l => l.t === 'EXC' || l.t === 'error'), wn = b.logs.filter(l => l.t === 'warning' || l.t === 'warn'); console.log(`■ ${k} 손짓 ${n} ${JSON.stringify(acts)}\n   ${JSON.stringify(f)}\n   주소 ${await b.ev('location.pathname')} 오류 ${ex.length} ${[...new Set(ex.map(l => l.s.slice(0, 260)))].slice(0, 4).join(' | ')} 경고 ${wn.length} ${[...new Set(wn.map(l => l.s.slice(0, 160)))].slice(0, 4).join(' | ')} 못받음 ${[...new Set(b.net)].slice(0, 5).join(' ')}`);
  } catch (e) { console.log('■', k, '실패', e.message); } finally { await b.close(); } };
await Promise.all(Array.from({ length: +N }, (_, k) => one(k))); process.exit(0);

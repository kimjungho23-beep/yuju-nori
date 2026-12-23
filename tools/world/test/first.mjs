// 진짜 앱(index.html)을 처음 켠 모습: node first.mjs [포트=8791]
import { launch, sleep } from './cdp.mjs'; import fs from 'node:fs';
const port = process.argv[2] || '8791', GPU = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];
const b = await launch({ w: 1280, h: 800, args: GPU }); const shot = async n => { const r = await b.send('Page.captureScreenshot', { format: 'jpeg', quality: 85 }); fs.writeFileSync(`shots/first_${n}.jpg`, Buffer.from(r.data, 'base64')); };
try { const t0 = Date.now(); b.go(`http://localhost:${port}/index.html#town`, 10); for (const [ms, n] of [[500, 1], [1500, 2], [3000, 3]]) { await sleep(Math.max(0, ms - (Date.now() - t0))); await shot(n); }
  for (let i = 0; i < 40 && !(await b.ev('!!(document.querySelector("#start,.start,[data-start]")||document.querySelector("canvas"))')); i++) await sleep(150); await sleep(800); await shot(4);
  await b.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 640, y: 560 }] }); await sleep(60); await b.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(1500); await shot(5); await sleep(3500); await shot(6);
  console.log('기록', b.logs.slice(0, 12).map(l => l.t + ' ' + l.s).join('\n').slice(0, 1200), '\n못 받은 것', b.net.slice(0, 8).join(' '), '\n', await b.ev('document.title + " / " + location.pathname')); } catch (e) { console.log('시험 실패', e); process.exitCode = 1; } finally { await b.close(); process.exit(); }

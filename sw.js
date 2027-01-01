// 유주 놀이터 서비스워커: 앱을 통째로 태블릿에 저장해 두고, 인터넷이 없어도 열리게 해요.
//
// 버전 올리기: node tools/world/list.mjs v83
//   → 아래 VERSION과 index.html의 APP_VERSION을 함께 바꾸고, 파일 목록 world/files.js를 새로 만들어요.
//   버전 이름을 안 바꿔도, 파일을 하나라도 고쳤으면 node tools/world/list.mjs 를 꼭 다시 돌려요(목록의 해시와 다르면 새 버전이 설치되지 않아요).
//
// 지키는 것
//   1. 목록(world/files.js)에 파일마다 내용 해시가 있고, 저장도 꺼내기도 해시로 해요. 화면이 해시를 못 박아 부르면(?h=) 꼭 그것만 줘요.
//      그래서 화면과 코드가 다른 버전끼리 붙는 일이 없어요. 바뀌는 참에 켜지던 지난 버전 화면도 제 짝을 받아요.
//   2. 다 받고 하나하나 맞춰 본 뒤에야 새 버전이 설치돼요. 받다가 끊기면 쓰던 버전이 그대로 남고, 받은 것은 다음에 이어 써요.
//   3. 새 버전은 기다렸다가 아무도 안 볼 때만 바뀌어요. 화면이 'go'를 보내야 넘어가요(index.html의 지킴이, world/shell.js의 swap, classic.html).
//   4. 앱은 늘 저장본으로 열어요. 인터넷을 기다리지 않아요.
const VERSION = 'v118';
importScripts('./world/files.js');   // self.YJ_FILES = { v: 버전, f: { '경로': '해시' } }

const STORE = 'yuju-files-1', FONT = 'yuju-font-1', OLD = /^yuju-(v\d+|music-2)$/;   // OLD: v81까지 쓰던 저장소
const FILES = self.YJ_FILES.f, BASE = new URL('./', location.href), abs = p => new URL(p, BASE).href, own = p => Object.prototype.hasOwnProperty.call(FILES, p);
const keyOf = p => abs(p) + '?h=' + FILES[p], MARK = abs('world/-ver'), MESS = abs('world/-old');   // MARK: 지금 쓰는 버전 이름을 적어 두는 자리(index.html과 shell.js도 읽어요) · MESS: 지난 버전 파일을 아직 안 비웠다는 표시
const nap = ms => new Promise(r => setTimeout(r, ms));
const till = ms => AbortSignal.timeout ? { signal: AbortSignal.timeout(ms) } : {};   // 대답을 끝내지 않는 서버를 한없이 기다리지 않게(이 기능이 없는 옛 브라우저에서는 그냥 기다려요)
const TEXT = /\.(html|js|mjs|css|json|svg|txt)$/, CODE = /\.(html|js|mjs|css|json)$/;
const TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8', svg: 'image/svg+xml', txt: 'text/plain; charset=utf-8',
  webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4', woff2: 'font/woff2' };

// 내용 해시: 글 파일은 줄바꿈(CRLF)을 LF로 맞춘 뒤 SHA-256의 앞 12자. tools/world/list.mjs와 똑같아야 해요
async function hash(p, buf) {
  let b = new Uint8Array(buf);
  if (TEXT.test(p)) { const o = new Uint8Array(b.length); let n = 0; for (let i = 0; i < b.length; i++) if (b[i] !== 13 || b[i + 1] !== 10) o[n++] = b[i]; b = o.subarray(0, n); }
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', b)).subarray(0, 6)].map(x => x.toString(16).padStart(2, '0')).join('');
}
const answer = (p, buf) => new Response(buf, { headers: { 'Content-Type': TYPE[p.split('.').pop().toLowerCase()] || 'application/octet-stream', 'Content-Length': String(buf.byteLength), 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' } });   // no-cache: 브라우저가 지난 버전 것을 기억해 쓰지 않고 늘 여기에 물어보게
// 해시가 맞을 때만 저장
async function keepBytes(c, p, buf) {
  if (await hash(p, buf) !== FILES[p]) return false;
  await c.put(keyOf(p), answer(p, buf)); return true;
}
async function keep(c, p, res) {
  return !!res && res.status === 200 && keepBytes(c, p, await res.arrayBuffer());
}
// 작은 파일마다 연결을 기다리지 않게 묶어서 받아요. 묶음 원본은 브라우저나 앱에 남기지 않아요.
// 묶음 내용과 파일별 해시를 모두 확인하고 원래 주소에 하나씩 저장하므로 다음 업데이트는 달라진 파일만 받으면 돼요.
async function keepBatch(c, name, h, parts, paths) {
  const r = await fetch(abs(name) + '?h=' + h, { cache:'no-store', priority:'low', ...till(45000) });
  if (r.status !== 200) return false;
  const data = await r.arrayBuffer();
  if (await hash(name, data) !== h || data.byteLength !== parts.reduce((sum, [, n]) => sum + n, 0)) return false;
  let at = 0;
  for (const [i, n] of parts) {
    if (!await keepBytes(c, paths[i], data.slice(at, at + n))) return false;
    at += n;
  }
  return true;
}

// v81에서 처음 넘어올 때는 화면이 먼저 켜지게 비켜 줘요. 화면이 받는 새 파일(world/)이 1.5초 동안 늘지 않으면 받기 시작해요(늦어도 12초 뒤).
// 화면이 받은 것은 옛 저장소에 들어 있어서, 다시 받지 않고 옮겨 와요
async function aside(olds) {
  for (let i = 0, was = -1, same = 0; i < 24 && same < 3; i++) { let n = 0; for (const o of olds) n += (await o.keys()).filter(r => r.url.startsWith(abs('world/'))).length; same = n === was ? same + 1 : 0; was = n; await nap(500); }
}
// 목록에 있는 것을 모두 갖추기: 이미 있는 것은 건너뛰고, 옛 저장소에 같은 내용이 있으면 옮기고, 없는 것만 받아요
async function fill() {
  const c = await caches.open(STORE), have = new Set((await c.keys()).map(r => r.url)), paths = Object.keys(FILES);
  const missing = new Set(paths.filter(p => !have.has(keyOf(p))));
  const olds = await Promise.all((await caches.keys()).filter(k => OLD.test(k)).map(k => caches.open(k))); if (olds.length && missing.size) await aside(olds);
  // 지난 버전이 받아 둔 녹음을 그대로 쓸 수 있으면 서버에 다시 요청하지 않아요.
  const recorded = new Map();
  for (const pack of ['g5', 'f1']) {
    const saved = await caches.open('yuju-voice-' + pack);
    for (const r of await saved.keys()) recorded.set(r.url, saved);
  }
  // 일부만 비었거나 전 버전 녹음이 있으면 해당 묶음을 건너뛰고 없는 파일만 받아요.
  const batches = [];
  if (!olds.length) for (const [name, h, parts] of self.YJ_FILES.b || []) {
    if (!parts.every(([i]) => missing.has(paths[i]) && !recorded.has(abs(paths[i])))) continue;
    for (const [i] of parts) missing.delete(paths[i]);
    batches.push([name, h, parts]);
  }
  const todo = [...missing];
  let i = 0, fail = null, next = 0;
  const batch = async () => {
    while (next < batches.length && !fail) {
      const [name, h, parts] = batches[next++];
      try { if (await keepBatch(c, name, h, parts, paths)) continue; } catch { /* 원본으로 다시 시도 */ }
      for (const [id] of parts) todo.push(paths[id]);
    }
  };
  const run = async () => {
    while (i < todo.length && !fail) {
      const p = todo[i++]; let ok = false;
      if (p.startsWith('voice/') && recorded.has(abs(p))) ok = await keep(c, p, await recorded.get(abs(p)).match(abs(p)));
      for (const o of olds) for (const u of [abs(p), keyOf(p)]) if (!ok) ok = await keep(c, p, await o.match(u, { ignoreVary: true }));
      for (let n = 0; !ok && n < 3 && !fail; n++) {
        if (n) await nap(700 * n);
        try { ok = await keep(c, p, await fetch(keyOf(p), { cache: 'reload', priority: 'low', ...till(120000) })); } catch (e) { /* 끊김: 조금 뒤 다시 */ }   // 주소 끝의 해시 덕분에 중간 서버의 묵은 사본을 받지 않아요
      }
      if (!ok) fail = p;
    }
  };
  // 작은 그림과 녹음이 많아요. 느린 망과 데이터 절약 모드에서는 한꺼번에 받는 수를 줄여요.
  const net = self.navigator.connection;
  const lanes = net?.saveData || /2g|3g/.test(net?.effectiveType || '') ? 4 : 12;
  const together = Math.min(batches.length, lanes === 4 ? 1 : 3);
  await Promise.all([...Array.from({length: lanes - together}, run), ...Array.from({length: together}, batch)]);
  // 개별 파일이 먼저 끝난 다음 묶음이 실패한 경우도 원본으로 복구해요.
  if (!fail && i < todo.length) await Promise.all(Array.from({length: lanes}, run));
  if (fail) throw Error('받지 못했거나 목록과 내용이 다름: ' + fail);
  const now = new Set((await c.keys()).map(r => r.url)); for (const p in FILES) if (!now.has(keyOf(p))) throw Error('저장되지 않음: ' + p);
}

self.addEventListener('install', e => e.waitUntil((async () => {
  if (self.YJ_FILES.v !== VERSION) throw Error(`버전이 서로 달라요: sw.js ${VERSION}, world/files.js ${self.YJ_FILES.v}`);
  await fill();
  // 옛 저장소에 있던 글씨체(예전 놀이터가 씀)도 옮겨요
  const f = await caches.open(FONT); for (const k of await caches.keys()) if (OLD.test(k)) { const o = await caches.open(k); for (const r of await o.keys()) if (/^https:\/\/fonts\./.test(r.url) && !await f.match(r.url, { ignoreVary: true })) { const h = await o.match(r, { ignoreVary: true }); if (h) await f.put(r.url, h); } }
  // v81까지의 서비스워커에서 넘어올 때는 기다리지 않아요(그 방식은 화면과 코드가 섞일 수 있어서 빨리 끝내요. 화면을 새로 여는 때는 화면이 정해요).
  // 그다음부터는 'go'가 올 때까지 기다려요
  if (!await (await caches.open(STORE)).match(MARK)) await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (OLD.test(k)) await caches.delete(k);
  const c = await caches.open(STORE); await c.put(MARK, new Response(VERSION)); await c.put(MESS, new Response('1'));
  await self.clients.claim();
})()));
// 이 버전이 안 쓰는 파일 비우기. 바뀌자마자 지우면 그 참에 켜지던 지난 버전 화면이 제 짝을 못 찾아서, 이 버전 화면이 다 켜진 뒤에 한 번만 해요.
// 더 새 버전이 받는 중이거나 다른 창이 더 있으면 다음으로 미뤄요
async function tidy() {
  const c = await caches.open(STORE); if (!await c.match(MESS) || self.registration.installing || self.registration.waiting || (await wins()).length > 1) return;
  const mine = new Set(Object.keys(FILES).map(keyOf)); mine.add(MARK); for (const r of await c.keys()) if (!mine.has(r.url)) await c.delete(r);
}

// 화면이 보내는 말. 'go': 지금 바꿔도 돼요 · {tidy: 버전}: 다 켜졌어요
// 떠나는 화면도 '가려졌다'며 'go'를 보낼 수 있어요. 그때 바꾸면 막 열리는 다음 화면에서 버전이 섞이니까, 조금 뒤에도 그 화면이 그대로 있고 다른 창이 안 보일 때만 바꿔요
const wins = async () => (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter(c => c.frameType !== 'nested');
async function go(id) { await nap(300); const L = await wins(); if (L.some(c => c.id === id) && !L.some(c => c.id !== id && c.visibilityState === 'visible')) await self.skipWaiting(); }
self.addEventListener('message', e => {
  if (e.data === 'go' && e.source) e.waitUntil(go(e.source.id)); else if (e.data && e.data.tidy === VERSION) e.waitUntil(tidy());
});

// 일부분만 달라는 요청(소리·음악)은 저장본에서 그만큼만 잘라 206으로. 통째로 주면 크롬이 곡 안에서 위치를 못 옮겨요
async function part(req, res) {
  const m = /^bytes=(\d*)-(\d*)$/.exec((req.headers.get('range') || '').trim()); if (!m || res.status !== 200 || (m[1] === '' && m[2] === '')) return res;
  const buf = await res.arrayBuffer(), n = buf.byteLength, s = m[1] === '' ? Math.max(0, n - +m[2]) : +m[1], e = m[1] === '' || m[2] === '' ? n - 1 : Math.min(+m[2], n - 1);
  if (s >= n || s > e) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${n}` } });
  return new Response(buf.slice(s, e + 1), { status: 206, headers: { 'Content-Type': res.headers.get('Content-Type') || 'audio/mpeg', 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${s}-${e}/${n}`, 'Content-Length': String(e - s + 1) } });
}

let bare = false;   // 저장소가 통째로 비어 있어서 이번에는 인터넷에서 바로 여는 중
async function file(p, req, ev) {
  const c = await caches.open(STORE), hit = await c.match(keyOf(p)); if (hit) return part(req, hit);
  // 있어야 할 저장본이 없을 때(태블릿이 자리를 비우며 지운 때): 앱 화면이면 이번에는 전부 인터넷에서 열고, 뒤에서 다시 채워요. 인터넷도 없으면 남아 있는 예전 놀이터라도 열어요
  if (req.mode === 'navigate') {
    bare = true; self.registration.update().catch(() => { });
    // 다 채울 때까지 서비스워커를 재우지 말고(waitUntil), 다 채웠으면 '이 버전이 다 있다'는 표시도 되살려요. 못 채웠어도 다음 요청부터는 남은 저장본을 써요
    ev.waitUntil(fill().then(() => c.put(MARK, new Response(VERSION))).catch(x => console.warn('저장본을 다시 채우지 못함', x)).then(() => { bare = false; }));
    let res = null; try { res = await fetch(req.url, { cache: 'no-cache' }); if (res.ok) return res; } catch { }   // 서버가 오류 화면을 줄 때도 예전 놀이터가 남아 있으면 그것을 열어요
    bare = false; return await c.match(keyOf('classic.html')) || res || Response.error();
  }
  const res = await fetch(keyOf(p), { cache: 'reload' }); if (res.status !== 200) return res; const buf = await res.arrayBuffer();
  if (await hash(p, buf) === FILES[p]) await c.put(keyOf(p), answer(p, buf)).catch(() => { });
  else if (CODE.test(p)) { self.registration.update().catch(() => { }); return Response.error(); }   // 서버에 더 새 코드가 있음: 섞느니 못 준다고 하고 새 버전을 받아요
  return part(req, answer(p, buf));
}
// 화면이 못 박은 해시가 이 버전 것과 다를 때(버전이 바뀌는 참에 켜지던 화면)와 저장본을 다시 채우는 중(bare)일 때: 해시가 똑같은 것만 찾아 주고, 없으면 못 준다고 해요
async function pinned(p, h, req) {
  const u = abs(p) + '?h=' + h, hit = await (await caches.open(STORE)).match(u); if (hit) return part(req, hit);
  const res = await fetch(u, { cache: 'reload' }), buf = await res.arrayBuffer(); return res.status === 200 && await hash(p, buf) === h ? answer(p, buf) : Response.error();
}
// 설치 목록에 없는 나머지 녹음 목소리(voice/<목소리>/<번호>.mp3). 한 번 받으면 계속 저장본으로(번호가 문장마다 달라서 내용이 바뀌지 않아요). 30초 넘게 안 끝나면 그만둬요(받는 중에는 새 버전으로 못 바뀌어요)
async function voice(id, req, url) {
  const c = await caches.open('yuju-voice-' + id), hit = await c.match(url); if (hit) return part(req, hit);
  const res = await fetch(url, till(30000)); if (res.status === 200) { await c.put(url, res.clone()).catch(() => { }); return part(req, res); } return res;
}
async function font(req) { const c = await caches.open(FONT), hit = await c.match(req.url, { ignoreVary: true }); if (hit) return hit; const res = await fetch(req); if (res.ok || res.type === 'opaque') await c.put(req.url, res.clone()).catch(() => { }); return res; }

self.addEventListener('fetch', e => {
  const req = e.request, u = new URL(req.url); if (req.method !== 'GET') return;
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) { e.respondWith(font(req)); return; }
  if (u.origin !== BASE.origin || !u.pathname.startsWith(BASE.pathname)) return;
  let p; try { p = decodeURIComponent(u.pathname.slice(BASE.pathname.length)); } catch { return; } if (!p || p.endsWith('/')) p += 'index.html';
  const h = u.searchParams.get('h'); if (h && (bare || FILES[p] !== h)) { e.respondWith(pinned(p, h, req)); return; }
  if (own(p)) { if (!bare) e.respondWith(file(p, req, e)); return; }
  const v = /^voice\/([^/]+)\/[^/]+\.\w+$/.exec(p); if (v) e.respondWith(voice(v[1], req, u.origin + u.pathname));
  // 목록에 없는 것은 인터넷으로. 다만 지난 버전 화면이 아직 떠 있으면서 이제는 없어진 그림이나 소리를 찾는 것일 수 있어서, 안 비운 저장본이 있으면 그것을 줘요
  else if (/^(world|train|chars|sfx|music)\//.test(p)) e.respondWith(caches.open(STORE).then(c => c.match(u.origin + u.pathname, { ignoreSearch: true })).then(hit => hit ? part(req, hit) : fetch(req)));
});

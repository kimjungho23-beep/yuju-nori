// 껍데기: 마을(world/main.js)을 켜고, 마을 바깥일을 맡아요.
//   집·음표 단추 / 부모 메뉴 / 하루 놀이 시간과 밤 / 기차(train/) 띄우기 / 후~ 마이크
//   숨기고 보이기, 뒤로 가기, 그래픽을 잃었을 때 다시 켜기 / 새 버전 받기
// 켜다 막히면 index.html의 지킴이(window.YJ)가 예전 놀이터(classic.html)로 보내요.
//
// 마을과의 약속: boot(canvas, {q, night, first}) → game
//   꼭 있어야 함  pause(참/거짓) home() sunset(끝나면) sunrise() save() reset() arrived(ids, {done, met}) music(참/거짓) sound(참/거짓) blow(세기 0~1)
//                 onTrain은 껍데기가 넣어 줘요: 아이가 기차를 출발시키면 마을이 game.onTrain(ids)
//                 arrived의 ids는 태웠던 친구들이고, 끝까지 다녀왔으면 맨 뒤에 새로 만난 친구가 하나 더 있어요
//   있으면 씀     hush(x, y)     밤에 손이 닿았을 때 「쉿, 코 자요」. 없으면 껍데기가 녹음된 말 가운데 골라 말함
//                 blowable       지금 후~ 할 것이 있는지(값이나 함수). 없으면 노는 동안 늘 들음
//                 musicVol(크기) 배경음악 크기(예전과 같은 .05 .12 .22 .35). 없으면 Music.setVol로 맞춤
//   boot의 덤     q 화질(1 또는 .7) · night 이미 시간이 다 된 채 켜졌는지 · first() 첫 장면을 그린 뒤 부르면 토끼 화면을 바로 걷음

const Y = window.YJ, VER = window.APP_VERSION, SHOWN = 'v' + window.APP_RELEASE, $ = id => document.getElementById(id);
// 출시판(js/app_mode.js)일 때만 달라지는 것: 화면 글(T), 부모 확인(adult), 앱 안에 파일이 다 들어 있음(BUNDLED). 개인용에서는 T가 원래 글을 그대로 주고 adult가 바로 지나가요
const APP = window.APP || null, STORE = !!(APP && APP.store), BUNDLED = !!(APP && APP.bundled), T = (k, d, v) => STORE ? APP.t(k, v) : d;
const adult = fn => STORE ? APP.gate(fn, { open() { micClose(); hold('gate', true); railRest(true); }, close() { hold('gate', false); if ($('menu').hidden) railRest(false); } }) : fn();
// 저장: 태블릿이 저장을 막으면(자리가 없을 때 등) 메모리에 들고 있어서, 앱이 켜져 있는 동안은 놀이 시간도 설정도 그대로 돌아가요
const MEM = {};
const get = (k, d) => { if (k in MEM) return MEM[k]; try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } };
const set = (k, v) => { for (const more of [true, false]) try { localStorage.setItem(k, v); delete MEM[k]; return true; } catch { if (more) try { localStorage.removeItem('yj_spare'); } catch { } } MEM[k] = v; return false; };
// 비상용 빈자리: 저장 칸이 꽉 차도 이 자리를 비우면 놀이 시간 같은 몇 글자는 적을 수 있어요(안 그러면 앱을 껐다 켤 때마다 논 시간이 0이 됨)
const spare = () => { try { if (!localStorage.getItem('yj_spare')) localStorage.setItem('yj_spare', '-'.repeat(3000)); } catch { } };
const drop = k => { delete MEM[k]; try { localStorage.removeItem(k); } catch { } };
const wait = ms => new Promise(r => setTimeout(r, ms));

let game = null, S = null, V = null, Music = null;   // 마을, 그리고 마을의 소리·목소리·배경음악
let touched = false, lastUse = 0;                    // 첫 손길이 있었는지, 마지막 손길(또는 후~)이 언제였는지
let shownAt = 0, leaving = false;                    // 화면이 마지막으로 보이기 시작한 때, 다른 화면으로 떠나는 중인지

// 마을 부르기: 없는 함수는 지나가고, 안에서 오류가 나도 껍데기는 멈추지 않아요
const has = f => !!game && typeof game[f] === 'function';
const call = (f, ...a) => { if (has(f)) try { return game[f](...a); } catch (e) { console.error('마을.' + f, e); } };

// 마을 멈추기: 멈출 까닭이 하나라도 있으면 멈추고, 다 없어지면 다시 움직여요
const why = new Set(); let held = false;
function hold(k, on) {
  on ? why.add(k) : why.delete(k); const h = why.size > 0; if (h === held) return; held = h;
  if (h) { applyMusic(); call('pause', true); } else { call('pause', false); applyMusic(); }   // 멈춘 동안에는 배경음악도 쉬어요
}

// 토끼 화면: 켜질 때, 기차를 부를 때, 다시 열 때 덮어요
function cover(on) {
  const L = $('load'); clearTimeout(cover.t);
  if (on) { L.hidden = false; L.classList.remove('off'); } else { L.classList.add('off'); cover.t = setTimeout(() => { L.hidden = true; }, 450); }
}

// ================= 소리 =================
let music = true, breeze = false;   // 고른 것(음표 단추, 부모 메뉴), 후~를 듣느라 잠깐 쉬는 중인지
const readMusic = () => !/^(0|false)$/.test(get('yj_music', music ? '1' : '0')), soundOn = () => get('yj_sound', '1') !== '0', bgm = () => get('yj_bgmvol', '.12');
music = readMusic();
function applyMusic() {
  const v = +bgm() || .12;
  if (has('musicVol')) call('musicVol', v);
  else if (Music && Music.setVol && Music.gain) { const M = Music, o = M.vol; M.vol = 0; const a = M.gain(); M.vol = 1; const b = M.gain(); M.vol = o; if (b > a) M.setVol((v - a) / (b - a)); }   // 예전과 같은 크기가 되게
  call('music', music);
  call('musicHold', held || breeze, 'shell');
  set('yj_music', music ? '1' : '0');   // 마을이 true/false로 적었어도 예전 놀이터가 읽는 1/0으로
  $('note').classList.toggle('off', !music);
}
// 단추 소리와 마이크 시험의 뽁: 마을이 멈춰 있을 때도 나야 해서 따로 내요
let AC = null;
function audio() { const C = window.AudioContext; if (!AC && C) AC = new C(); if (AC && AC.state !== 'running' && AC.state !== 'closed' && !document.hidden) AC.resume().catch(() => { }); return AC; }
window.addEventListener('yj-fx-volume', () => S?.effectsVolume?.(window.APP.effects.value));
let notes = 0;   // 소리 장치가 아직 안 깨어났을 때 두드린 소리가 쌓였다가 한꺼번에 나지 않게 여섯 개까지만
function tone(f, f2, d, v, t = 0) {
  const c = soundOn() && audio(); if (!c || notes > 5) return; notes++; const s = c.currentTime + t, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(f2, s + d * .8);
  g.gain.setValueAtTime(.0001, s); g.gain.exponentialRampToValueAtTime(v * (window.APP?.effects?.value ?? 1), s + .006); g.gain.exponentialRampToValueAtTime(.0001, s + d); o.connect(g); g.connect(c.destination); o.onended = () => { notes--; try { g.disconnect(); } catch { } }; o.start(s); o.stop(s + d + .05);
}
const tick = () => { tone(660, 990, .1, .18); tone(1320, 1320, .07, .06, .04); };

// ================= 누르기 =================
// 꾹 누르기: ms만큼 누르면 done, 그 전에 떼면 tap. 40px 넘게 움직이면 그만둬요.
// solo: 누르는 동안 다른 손가락이 새로 닿거나 움직이면 done은 없어요(한 손을 단추에 얹은 채 다른 손으로 노는 아이. 기차 안의 손가락도 봐요). 짧은 톡은 그대로 들어요
// first: 다른 손가락이 먼저 닿아 있으면 아예 안 들어요
function press(el, ms, done, { tap, ring = el, solo, first } = {}) {
  let id = null, x = 0, y = 0, at = 0, t = 0, busy = false, far = null, docs = [];
  const other = e => { const k = (e.view === window ? '' : '기차') + e.pointerId; if (k === '' + id) return; const q = far.get(k); if (e.type === 'pointerdown' || q && Math.hypot(e.clientX - q[0], e.clientY - q[1]) > 12) { busy = true; stop(); } else if (!q) far.set(k, [e.clientX, e.clientY]); };
  const hear = f => { for (const d of docs) for (const n of ['pointerdown', 'pointermove']) d[f](n, other, true); }, stop = () => { clearTimeout(t); ring.classList.remove('ing'); hear('removeEventListener'); docs = []; }, end = () => { stop(); id = null; };
  el.addEventListener('pointerdown', e => {
    if (id !== null || e.button > 0 || first && !e.isPrimary) return; e.preventDefault(); id = e.pointerId; x = e.clientX; y = e.clientY; at = performance.now(); busy = false; far = new Map(); try { el.setPointerCapture(id); } catch { }
    ring.classList.add('ing'); t = setTimeout(() => { end(); done(); }, ms); if (solo) { const w = train(); docs = w ? [document, w.document] : [document]; hear('addEventListener'); }
  });
  el.addEventListener('pointermove', e => { if (e.pointerId === id && Math.hypot(e.clientX - x, e.clientY - y) > 40) end(); });
  el.addEventListener('pointerup', e => { if (e.pointerId !== id) return; const ok = !busy || performance.now() - at < 700; end(); if (ok && tap) tap(e); });
  for (const n of ['pointercancel', 'lostpointercapture']) el.addEventListener(n, e => { if (e.pointerId === id) end(); });
  return end;   // 누르던 것을 밖에서 그만두게 할 때
}
// 빠른 누르기(예전 놀이터 그대로): click은 펜이 조금만 흔들려도 취소돼요. 뗀 곳이 누른 단추 가까이(28px)면 직접 눌러 주고, 뒤늦게 오는 click은 막아요
// 부모 메뉴의 고르는 단추는 또박또박 누를 때만 들어요. 앞의 손이 닿거나 떨어진 지 0.35초가 안 되어 또 두드린 것(아이 손)은 못 들은 척해요. 닫기와 「그만두기」는 언제나 돼요
let handAt = 0, messy = false;   // handAt: 마지막으로 손이 닿거나 떨어진 때
const hand = () => { const now = performance.now(), gap = now - handAt; handAt = Math.max(handAt, now); return gap; };
function fastTap() {
  let p = null, firing = false, at = 0, fx = 0, fy = 0; const btn = e => e.target.closest && e.target.closest('#note,#menu button');
  // 방침 열기는 기본 클릭으로만 처리해요. 손을 뗄 때 미리 열면 같은 탭이 새 숫자판을 눌러요.
  document.addEventListener('pointerdown', e => { messy = hand() < 350; const b = btn(e); p = b && !b.closest('#appPolicy') && !(e.button > 0) ? { b, id: e.pointerId, x: e.clientX, y: e.clientY, r: b.getBoundingClientRect() } : null; }, true);
  document.addEventListener('pointerup', e => {
    const t = p; if (!t || t.id !== e.pointerId) return; p = null; const T = 28, r = t.r;
    if (e.clientX < r.left - T || e.clientX > r.right + T || e.clientY < r.top - T || e.clientY > r.bottom + T || Math.hypot(e.clientX - t.x, e.clientY - t.y) > 40 || !t.b.getClientRects().length) return;   // 그사이 메뉴가 닫혀 안 보이는 단추는 안 눌러요
   
    at = Date.now(); fx = e.clientX; fy = e.clientY; firing = true; try { t.b.click(); } finally { firing = false; }
  }, true);
  document.addEventListener('pointercancel', e => { if (p && p.id === e.pointerId) p = null; }, true); for (const n of ['pointerup', 'pointercancel']) document.addEventListener(n, hand, true);
  document.addEventListener('click', e => { if (messy && btn(e) && btn(e).id !== 'mNo' && btn(e).closest('.rows')) { e.stopPropagation(); e.preventDefault(); return; } if (!firing && btn(e) && Date.now() - at < 700 && Math.hypot(e.clientX - fx, e.clientY - fy) < 40) { e.stopPropagation(); e.preventDefault(); } }, true);
  document.addEventListener('contextmenu', e => e.preventDefault());
}
// 첫 손길 적기와 소리 깨우기. 크롬은 손가락을 뗄 때부터 소리를 허락해서, 누를 때도 뗄 때도 깨워요.
// 소리 장치는 한 박자 늦게 깨어나서, 깨어난 바로 뒤에 배경음악을 한 번 더 불러 줘요(안 그러면 두 번째 손길부터 음악이 나옴)
let heard = null;
function wake() {
  if (held || document.hidden) return; try { if (S && S.kick) S.kick(); if (Music && Music.kick) Music.kick(); } catch { }
  const c = S && S.ctx; if (c && c !== heard) { heard = c; c.addEventListener('statechange', () => { if (c.state === 'running') wake(); }); }
}
function watchTouch() { for (const n of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(n, () => { if (n === 'pointerdown') use(); wake(); }, true); }
function use() { if (!touched) { touched = true; if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { }); } lastUse = Date.now(); }

// ================= 하루 놀이 시간과 밤 =================
// 첫 손길 뒤, 화면이 보일 때만 10초마다 세요. 기차 놀이도 세요. 저장이 막혀도 메모리로 계속 세요(위의 get·set)
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }, bornDay = today();   // bornDay: 이 화면을 켠 날
function played() { const d = today(); let r = null; try { r = JSON.parse(get('yj_time', 'null')); } catch { } return r && r.d === d ? { d, s: +r.s || 0, extra: +r.extra || 0 } : { d, s: 0, extra: 0 }; }   // 날이 바뀌면 0부터
const keep = r => set('yj_time', JSON.stringify(r));
const limit = () => +get('yj_limit', '0') || 0;
const over = () => { const L = limit(); if (!L) return false; const r = played(); return r.s >= (L + r.extra) * 60; };
function count() {
  if (night) { if (!over()) dawn(); return; }
  if (document.hidden || !touched || !$('menu').hidden || STORE && APP.gateOpen()) return;   // 부모 메뉴가 떠 있는 동안은 놀이가 멈춰 있으니 세지 않아요
  const r = played(); r.s += 10; keep(r); if (over()) dusk();
}
function more() {   // 부모님이 주는 10분 더. 한도를 줄여 이미 넘긴 시간이 있으면 그만큼도 더해서, 언제 눌러도 지금부터 10분쯤 놀 수 있게
  const r = played(); r.extra = Math.max(r.extra, Math.ceil(r.s / 60 - limit())) + 10; keep(r); tick(); dawn();
}
// 손바닥이 놓여서 밤이 풀리지 않게 두 번에 나눠요: 위쪽 가운데를 3초 누르면 그 아래에 「10분 더」 단추가 8초 동안 뜨고, 그것까지 톡 눌러야 늘어나요
let plusT = 0;
function plus(on) { clearTimeout(plusT); $('plus').hidden = !on; if (on) plusT = setTimeout(plus, 8000, false); }
function plusInit() {
  const M = $('more'), B = document.createElement('div'), at = 'right:auto;bottom:auto;left:50%;transform:translateX(-50%);white-space:nowrap;top:calc(max(16px,env(safe-area-inset-top)) + '; B.id = 'plus'; B.hidden = true; B.setAttribute('role', 'button'); B.textContent = T('sleep.more', '10분 더'); M.after(B);
  M.lastElementChild.textContent = T('sleep.hold2', '부모님: 여기를 3초 꾹 누르면 「10분 더」 단추가 나와요'); M.style.cssText = at + '0px);opacity:1;color:#ffffff90;border-color:#ffffff50;background:#0d163f'; B.style.cssText = at + '66px);position:absolute;padding:20px 44px;border:1px solid #ffffff80;border-radius:18px;background:#2f3962;touch-action:none;color:#fff;font:600 18px/1.2 system-ui,"Noto Sans KR","Malgun Gothic",sans-serif';
  press(M, 3000, () => plus(true), { solo: true, first: true, tap: e => hush(e.clientX, e.clientY) }); press(B, 1500, () => { }, { solo: true, first: true, tap: () => adult(more) });   // 잠깐 톡 한 것은 별과 똑같이 대답해요
}

let night = 0, nightNo = 0, restT = 0, shhT = 0;   // 0 낮 · 1 해가 지는 중 · 2 밤
function dusk(now = false) {   // now: 시간이 이미 다 된 채 켜졌을 때. 해 지는 것을 기다리지 않고 곧바로 밤
  if (night || !game) return; night = 1; const no = ++nightNo; if (rail.f) railClose({ done: false }); micClose(); call('save'); document.body.classList.add('dark'); if (now) nightOn(true);
  const done = () => { if (night !== 1 || no !== nightNo) return; night = 2; if (!now) nightOn(); rest(); setTimeout(() => { if (night === 2 && touched && !held && V && V.say) V.say('오늘은 여기까지! 내일 또 같이 놀자', { pri: 2 }); setTimeout(() => { if (night === 2 && no === nightNo && touched && !held && V && V.say) V.say('잘 자요, 유주!', { pri: 1 }); }, 5600); }, 900); };
  if (has('sunset')) { call('sunset', done); setTimeout(done, 12000); } else done();   // 마을이 끝났다고 안 알려 줘도 밤은 와요
}
function nightOn(now) {
  plus(false); const N = $('night'), P = $('stars'); if (!P.firstChild) for (let i = 0; i < 74; i++) {
    const s = document.createElement('i'), z = (1.5 + Math.random() ** 3 * 4.5).toFixed(1), y = Math.random() ** 1.3 * 45, x = Math.random() * (y < 19 ? 89 : 99) + (y < 19 ? 10 : 0); s.style.cssText = `left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;width:${z}px;height:${z}px;opacity:${(.4 + Math.random() * .6).toFixed(2)}`;
    if (i % 5 === 0) { s.className = 'tw'; s.style.animationDelay = `-${(Math.random() * 3.6).toFixed(1)}s`; } P.append(s);
  }
  N.hidden = false; N.style.transition = now ? 'none' : ''; void N.offsetWidth; N.classList.add('on'); if (now) { void N.offsetWidth; N.style.transition = ''; }   // now면 서서히 말고 처음부터 밤
}
// 밤에 45초 동안 아무도 안 만지면 마을과 별도 쉬어요(태블릿이 식게)
function rest() { clearTimeout(restT); $('night').classList.remove('still'); hold('rest', false); if (night === 2) restT = setTimeout(() => { if (night === 2) { hold('rest', true); $('night').classList.add('still'); } }, 45000); }
function hush(x, y) {
  if (night !== 2) return; rest(); const P = document.createElement('i'), M = $('moon'); P.className = 'pop'; P.style.left = x + 'px'; P.style.top = y + 'px'; $('night').append(P); setTimeout(() => P.remove(), 950);
  if (M) { M.classList.remove('hey'); void M.offsetWidth; M.classList.add('hey'); M.onanimationend = () => M.classList.remove('hey'); } if (Date.now() - shhT < 2500) return; shhT = Date.now();
  if (has('hush')) call('hush', x, y); else if (V && V.say) V.say(['잘 자요, 유주!', '오늘은 여기까지! 내일 또 같이 놀자'], { pri: 1, again: 15, gap: 0 });   // 이 가운데 녹음된 것만 말해요
}
function dawn() {
  if (!night) return; night = 0; plus(false); clearTimeout(restT); hold('rest', false); document.body.classList.remove('dark'); const N = $('night'); N.classList.remove('on', 'still'); setTimeout(() => { if (!night) N.hidden = true; }, 1800); call('sunrise');
}

// ================= 기차 (train/) =================
// 「#party」로 열어요: 역에 도착하면 {yjTrain:'done', pals}를 보내 와서 저절로 마을로 돌아올 수 있어요(「#app」은 도착해도 알려 주지 않음)
const rail = { f: null, ids: [], t: 0, done: false };
// 기차가 부르는 두 함수: 마을이 아직 말하는 중인지, 말을 멈추기
const talking = () => { try { return !!(V && (V.now || V.next)); } catch { return false; } };
const quiet = () => { try { if (V) { V.next = null; if (V.cut) V.cut(); } } catch { } };
window.railTalk = talking; window.sayStop = quiet;

// 기차에는 소리 끄기도 멈추기도 부탁할 길이 없어서, 기차 안의 스위치를 대신 만져요(train/의 파일은 고치지 않아요)
//   소리: 기차의 시험판에 숨어 있는 「소리 끄기 / 소리 켜기」 단추 · 멈추기: 기차 화면이 가려진 것처럼 알려 주면 그림도 소리도 스스로 쉬어요
const train = () => { try { const w = rail.f && rail.f.contentWindow; return w && w.__train ? w : null; } catch { return null; } };
function railSound() { const w = train(), b = w && w.document.querySelector('[data-t="mute"]'); if (b && b.textContent.includes('켜기') === soundOn()) b.click(); }   // 단추 글이 「소리 켜기」면 지금 꺼져 있는 것
function railRest(on) { const w = train(); if (!w) return; const d = w.document; try { if (on) Object.defineProperty(d, 'hidden', { configurable: true, get: () => true }); else delete d.hidden; d.dispatchEvent(new w.Event('visibilitychange')); } catch (e) { console.warn(e); } }

async function railOpen(ids) {
  if (rail.f) return; ids = (Array.isArray(ids) ? ids : []).slice(0, 3); if (night || leaving || !$('menu').hidden) { setTimeout(() => call('arrived', ids, { done: false, met: null }), 300); return; }   // 못 떠나면 친구를 바로 돌려보내요
  call('save'); micClose(); if (S && S.hush) S.hush(); call('musicHold', true, 'train');
  const f = document.createElement('iframe'), R = $('rail'), t0 = performance.now(); Object.assign(rail, { f, ids, done: false }); f.title = '기차'; f.allow = 'autoplay'; f.style.pointerEvents = 'none'; f.src = 'train/index.html?pals=' + ids.slice(0, 2).map(encodeURIComponent).join(',') + '#party';   // 유주가 태운 친구 둘은 기차에도 앉아 있어요(train/train.js의 GUEST)
  const look = () => {
    if (rail.f !== f) return; clearTimeout(rail.t); f.style.pointerEvents = ''; let w = null; try { w = f.contentWindow; if (!w.__train) w = null; } catch { w = null; } if (!w) { console.warn('기차를 못 열었어요'); railClose({ done: false }); return; }
    w.addEventListener('pointerdown', use, true); railSound(); if (!$('menu').hidden || talking()) railRest(true);   // 기차 안의 손길은 바깥에서 안 보여서 따로 들어요
    (function go() { if (rail.f !== f) return; const s = w.document.getElementById('start'), t = performance.now() - t0; if (t > 700 && (!s || s.hidden || t > 5200)) cover(false); else setTimeout(go, 60); })();   // 기차가 달릴 준비가 되면 토끼 화면을 걷음(너무 빨리 걷어 깜빡이지 않게 0.7초는 보여 줌)
  };
  f.onload = look; rail.t = setTimeout(look, 12000); cover(true); R.classList.remove('off'); R.replaceChildren(f); R.hidden = false; document.body.classList.add('ride');
  if (V && V.say && !talking()) V.say('출발! 칙칙폭폭!', { pri: 1, again: 20, gap: 0 });
  for (let i = 0; i < 26 && rail.f === f && talking(); i++) await wait(100);   // 하던 말은 마저 듣고(길어도 2.6초) 마을을 멈춰요
  if (rail.f === f) { quiet(); if ($('menu').hidden) railRest(false); hold('train', true); }
}
function railClose(info) {
  const f = rail.f, R = $('rail'); if (!f) return;
  try { const w = train(); if (w && w.__train && w.__train.hush) w.__train.hush(); if (w && w.__held) w.__held.forEach((el, id) => { for (let n = el; n && n.hasPointerCapture; n = n.parentElement) try { if (n.hasPointerCapture(id)) n.releasePointerCapture(id); } catch { } }); } catch { }
  railRest(true); rail.f = null; clearTimeout(rail.t); cover(false); document.body.classList.remove('ride'); call('musicHold', false, 'train'); hold('train', false);
  const met = info && info.met || null; call('arrived', met && !rail.ids.includes(met) ? [...rail.ids, met] : rail.ids, { done: !!(info && info.done), met });   // 끝까지 다녀왔으면 기차길에서 새로 만난 친구도 함께 내려요
  R.classList.add('off'); setTimeout(() => { f.remove(); if (!rail.f) R.hidden = true; }, 450); if (lost) reboot('기차를 타는 동안 그래픽을 잃음');
}
addEventListener('message', e => {
  const f = rail.f, d = e.data; if (!f || rail.done || e.source !== f.contentWindow || e.origin !== location.origin || !d || d.yjTrain !== 'done') return;
  rail.done = true; const met = Array.isArray(d.pals) ? d.pals[2] : null; setTimeout(() => { if (rail.f === f) railClose({ done: true, met: typeof met === 'string' ? met : null }); }, 500);
});

// ================= 후~ 마이크 =================
// 소리 크기(RMS)만 재요. 녹음도 저장도 보내기도 안 해요. 부모님이 켰을 때만 열어요. 숫자는 예전 놀이터에서 맞춰 둔 그대로예요
const MIC = { st: null, an: null, buf: null, raf: 0, job: null, tok: 0, floor: .02, t0: 0, hot: 0, last: 0, lv: 0, bad: false, own: null, fx: 0, talk: 0, perm: '', cut: 0 };
const micOK = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
const loud = (an, b) => { an.getFloatTimeDomainData(b); let q = 0; for (let i = 0; i < b.length; i++) q += b[i] * b[i]; return Math.sqrt(q / b.length); };
async function micStart(tok) {
  const c = audio(); if (!c || !micOK()) return false; let st = null;
  try {
    st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });   // 셋 다 꺼야 바람 소리가 크게 들려요
    if (tok !== MIC.tok) throw 0; const an = c.createAnalyser(); an.fftSize = 1024; c.createMediaStreamSource(st).connect(an); MIC.st = st; MIC.an = an; MIC.buf = new Float32Array(1024);
    for (const k of st.getTracks()) k.onended = () => { if (tok !== MIC.tok) return; if (++MIC.cut > 3) MIC.bad = true; MIC.job && MIC.job.test ? micEnd('마이크 연결이 끊겼어요') : micClose(); };   // 기기가 마이크를 끊으면 닫아 두고, 조금 뒤 다시 열어 봐요(세 번 넘게 끊기면 그만)
    return true;   // 스피커로는 잇지 않아요
  } catch (e) { if (st) st.getTracks().forEach(t => t.stop()); return false; }
}
// 마을이 내는 효과음의 크기: 그동안은 문턱을 올려 내 소리를 바람으로 안 들어요
function ownFx() {
  try { if (!S || !S.ctx || !S.bus || !S.bus.sfx) return 0; if (!MIC.own) { const an = S.ctx.createAnalyser(); an.fftSize = 512; for (const k of ['sfx', 'band']) if (S.bus[k]) S.bus[k].connect(an); MIC.own = { an, b: new Float32Array(512) }; } return loud(MIC.own.an, MIC.own.b); } catch { return 0; }
}
// job: {blow(세기), level(0~1), rep 계속 불 때 다시 부르는 간격, ready(), fail(), test 설정 창 시험, rest 듣는 동안 배경음악 쉬기}
function listen(job) {
  micClose(); const tok = ++MIC.tok; MIC.job = job; $('mic').style.setProperty('--lv', '0'); $('mic').classList.remove('puff'); if (job.rest) { breeze = true; applyMusic(); }
  micStart(tok).then(ok => {
    if (tok !== MIC.tok) return; if (!ok) { if (!job.test) MIC.bad = true; micClose(); if (job.fail) job.fail(); return; }
    Object.assign(MIC, { t0: performance.now(), floor: .02, hot: 0, last: 0, lv: 0, fx: 0, talk: 0 }); if (!job.test) $('mic').hidden = false; if (job.ready) job.ready();
    const step = () => {
      if (tok !== MIC.tok) return; MIC.raf = requestAnimationFrame(step); const now = performance.now(); if (AC.state !== 'running') { MIC.t0 = now; MIC.hot = 0; return; } const rms = loud(MIC.an, MIC.buf);   // 소리 장치가 멈춰 있으면 옛 소리만 되풀이해 들려서 기다려요
      if (talking()) MIC.talk = now + 250; if (ownFx() > .02) MIC.fx = now + 120;
      if (now - MIC.t0 < 450) { MIC.floor += (rms - MIC.floor) * .25; return; }   // 처음 0.45초는 방이 얼마나 조용한지만 재요
      const talk = now < MIC.talk, fx = now < MIC.fx, thr = Math.max(.07, MIC.floor * 3.5) * (fx ? 2.4 : 1); if (!talk && !fx && rms < thr) MIC.floor = Math.min(.12, MIC.floor + (rms - MIC.floor) * (rms > MIC.floor ? .01 : .08));
      const v = talk ? 0 : Math.max(0, Math.min(1, (rms - MIC.floor * 1.5) / (thr * 3))); MIC.lv = MIC.lv * .6 + v * .4; $('mic').style.setProperty('--lv', MIC.lv.toFixed(3)); if (job.level) job.level(MIC.lv);
      if (talk || rms < thr) { MIC.hot = 0; return; } if (!MIC.hot) MIC.hot = now;
      if (now - MIC.hot >= 160 && now - MIC.last >= (job.rep || 650)) { MIC.last = now; lastUse = Date.now(); const b = $('mic'); b.classList.remove('puff'); void b.offsetWidth; b.classList.add('puff'); job.blow(Math.min(1, rms / (thr * 3))); }
    }; step();
  });
}
function micClose() {
  const j = MIC.job; if (!j && !MIC.st) return; MIC.tok++; MIC.job = null; cancelAnimationFrame(MIC.raf); if (MIC.st) MIC.st.getTracks().forEach(t => t.stop()); MIC.st = MIC.an = null; $('mic').hidden = true; if (breeze) { breeze = false; applyMusic(); }
}
// 놀 때 듣기: 마을이 blowable로 '지금 후~ 할 것이 있다'고 알려 주면 그동안만(배경음악도 쉬고), 알려 주지 않으면 노는 동안 들어요.
// 30초 동안 손길도 후~도 없으면 닫아요. 허락이 풀려 있으면 아이 앞에 허락 창이 뜨지 않게 열지 않아요
function ear() {
  if (MIC.job && MIC.job.test) return; const b = game ? game.blowable : null, ask = typeof b === 'function' ? call('blowable') : b;
  const on = get('yj_mic', '0') === '1' && micOK() && !MIC.bad && MIC.perm === 'granted' && touched && !held && !rail.f && !night && !leaving && (ask === undefined || !!ask) && Date.now() - lastUse < 30000;
  if (on && !MIC.job) listen({ rep: 420, rest: ask !== undefined, blow: v => call('blow', v) }); else if (!on && MIC.job) micClose();
}
function micPerm() { if (STORE) return; try { navigator.permissions.query({ name: 'microphone' }).then(p => { if (MIC.ps) MIC.ps.onchange = null; MIC.ps = p; MIC.perm = p.state; p.onchange = () => { MIC.perm = p.state; MIC.bad = false; }; }, () => { }); } catch { } }

// ================= 부모 메뉴 =================
const OFF = T('off', '끄기'), LIMITS = [['0', OFF], ...['15', '20', '30', '45'].map(n => [n, T('min', n + '분', { n })])], LOUD = [['0', OFF], ['.05', '아주 작게'], ['.12', '작게'], ['.22', '보통'], ['.35', '크게']], ONOFF = [['0', OFF], ['1', T('on', '켜기')]];
let demo = null, demoT = 0, micT = 0, sureT = 0, redo = false; const MICTIP = '마이크로 바람 소리 크기만 들어요. 녹음하거나 보내지 않아요';
function seg(id, list, cur, pick) {
  $(id).replaceChildren(...list.map(([v, t]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.className = v === cur ? 'on' : ''; b.setAttribute('aria-pressed', v === cur); b.onclick = () => { pick(v); tick(); draw(); }; return b; }));
}
function draw() {
  const r = played(); $('mVer').textContent = SHOWN; $('mNew').hidden = !(fresh || (reg && reg.waiting));
  $('mLimit').parentNode.querySelector('small').textContent = T('parent.limitHint', '다 되면 해가 지고 친구들이 잠들어요') + (limit() ? T('parent.limitMore', '. 그때 별 화면 위쪽을 3초 누르고 「10분 더」를 톡 하면 더 놀 수 있어요') : '');
  seg('mLimit', LIMITS, String(limit()), v => set('yj_limit', v)); $('mToday').textContent = Math.floor(r.s / 60) + '분'; $('mExtra').textContent = r.extra ? `오늘은 ${r.extra}분 더 놀 수 있게 했어요` : '';
  seg('mMusic', LOUD, music ? bgm() : '0', v => { music = v !== '0'; if (music) set('yj_bgmvol', v); applyMusic(); music ? sample(+v) : sampleOff(); });
  seg('mSound', ONOFF, soundOn() ? '1' : '0', v => { set('yj_sound', v); call('sound', v === '1'); railSound(); if (v === '0') sampleOff(); });
  if ($('mEffects')) {
    const fx = window.APP?.effects;
    $('mEffects').parentElement.hidden = !fx;
    if (fx) seg('mEffects', fx.levels, fx.key, v => fx.set(v));
  }
  const vibration = window.APP?.vibration;
  if ($('mVibration') && vibration?.supported) {
    $('mVibration').parentElement.hidden = false;
    seg('mVibration', ONOFF, vibration.enabled ? '1' : '0', v => vibration.set(v === '1'));
  }
  if ($('mPranks')) {
    $('mPranks').parentElement.hidden = !window.APP?.pranks;
    if (window.APP?.pranks) seg('mPranks', [['0', OFF], ['1', T('sometimes', '가끔')]], window.APP.pranks.enabled ? '1' : '0', v => window.APP.pranks.set(v === '1'));
  }
  seg('mMic', ONOFF, get('yj_mic', '0'), v => { if (v === '1') micTry(); else { set('yj_mic', '0'); micEnd(MICTIP); } });
  $('mLow').hidden = quality() >= 1;
  const lg = call('log', 7), st = call('stat'), tm = s => s < 60 ? Math.round(s) + '초' : Math.round(s / 60) + '분'; $('mLikeRow').hidden = !(lg && lg.things.length > 2);
  if (lg) { $('mLike').textContent = lg.things.map(q => q[0] + ' ' + tm(q[1])).join(' · '); $('mRoom').textContent = '머문 곳: ' + lg.rooms.map(q => q[0] + ' ' + tm(q[1])).join(' · '); }
  $('mRun').textContent = st && st.fps ? `화면 1초에 ${Math.round(st.fps)}장 · 버벅임 ${(st.slow * 100).toFixed(1)}% · 화질 ${Math.round(st.q * 100)}% · 셈 ${Math.round(st.step)} · 그리기 ${Math.round(st.draw)} · 느린 1% ${Math.round(st.step99 + st.draw99)} · 화면 ${st.hz}${st.lite ? ' · 가볍게' : ''}` : '';
}
// 메뉴에서는 마을이 멈춰 있어서, 고른 음악 크기를 한 곡 잠깐 틀어 들려줘요
function sample(v) { if (!soundOn()) return; if (!demo) demo = new Audio('music/sunshine.mp3'); demo.volume = v; demo.play().catch(() => { }); clearTimeout(demoT); demoT = setTimeout(sampleOff, 6000); }
function sampleOff() { clearTimeout(demoT); if (demo) demo.pause(); }
function micEnd(t) { clearTimeout(micT); if (MIC.job && MIC.job.test) micClose(); $('mBar').hidden = true; if (t) $('mMicMsg').textContent = t; }
function micTry() {   // 실제로 열린 뒤에만 켜짐으로 저장해요
  const say = t => { $('mMicMsg').textContent = t; }; if (!micOK()) { say('이 기기에서는 마이크를 쓸 수 없어요'); return; } clearTimeout(micT); sampleOff(); say('마이크를 여는 중이에요');
  listen({
    test: true, rep: 500, level: v => $('mBar').style.setProperty('--lv', v.toFixed(3)), blow: () => { tone(1400, 320, .12, .2); say('후~ 잘 들려요!'); }, fail: () => { set('yj_mic', '0'); draw(); $('mBar').hidden = true; say('마이크를 열지 못했어요. 브라우저의 마이크 허락을 확인해 주세요'); },
    ready: () => { MIC.bad = false; MIC.cut = 0; MIC.perm = 'granted'; set('yj_mic', '1'); micPerm(); draw(); $('mBar').hidden = false; say('입으로 후~ 불어 보세요. 막대가 움직이고 뽁 소리가 나요'); micT = setTimeout(() => micEnd('켜졌어요! 마을에서도 후~ 불 수 있어요'), 12000); },
  });
}
// 마을 처음부터: 되돌릴 수 없어서, 단추를 누르면 아래에 한 번 더 묻는 줄이 나오고 거기서 2초를 꾹 눌러야 돼요(마구 두드려서는 안 됨)
let unpress = () => { };
function sure(on) { clearTimeout(sureT); if (!on) unpress(); $('mSure').hidden = !on; $('mReset').disabled = on; if (on) { $('mSure').scrollIntoView({ block: 'nearest' }); sureT = setTimeout(sure, 12000, false); } }
// 60초 동안 손이 안 닿으면 메뉴가 저절로 닫혀요. 손이 닿거나 글을 넘기면 다시 세요
let stayT = 0;
function stay() { clearTimeout(stayT); if (!$('menu').hidden) stayT = setTimeout(() => { document.hidden ? stay() : closeMenu(); }, 60000); }
function openMenu() {
  if (!$('menu').hidden || leaving) return; micClose(); $('mFull').hidden = call('save') !== false; hold('menu', true); railRest(true); handAt = performance.now() + 250; tick();   // 열린 뒤 0.6초 동안은 고르는 단추가 안 눌려요
  $('mMicMsg').textContent = get('yj_mic', '0') === '1' && (MIC.bad || MIC.perm === 'prompt' || MIC.perm === 'denied') ? '마이크 허락이 풀렸어요. 켜기를 한 번 더 눌러 주세요' : MICTIP; draw(); $('menu').hidden = false; stay();
  APP?.offline?.watch($('offlineState'), VER);
}
function closeMenu() {
  if ($('menu').hidden) return; $('menu').hidden = true; stay(); micEnd(); sampleOff(); sure(false); if (redo) { reload(); return; } railRest(false); hold('menu', false);
  if (night) { if (!over()) dawn(); } else if (touched && over()) dusk();   // 시간을 고쳤으면 바로 따라요
}
// 늘 하던 놀이터로 돌아가기: 마을을 저장하고 덮은 뒤에 가요. 마을은 다음에 와도 그대로예요
function leave() { if (leaving) return; leaving = true; cover(true); call('save'); Y.classic(); }
function menu() {
  $('mX').onclick = $('mClose').onclick = () => { tick(); closeMenu(); }; let out = null; $('menu').addEventListener('pointerdown', e => { if (e.target === $('menu')) out = [e.pointerId, performance.now()]; }); $('menu').addEventListener('pointerup', e => { if (e.target === $('menu') && out && out[0] === e.pointerId && performance.now() - out[1] < 1000) closeMenu(); });   // 바깥은 톡 눌렀을 때만(태블릿을 쥔 엄지가 떨어질 때 닫히지 않게)
  $('mZero').onclick = () => { keep({ d: today(), s: 0, extra: 0 }); tick(); draw(); };
  $('mReset').onclick = () => { tick(); sure(true); }; $('mNo').onclick = () => { tick(); sure(false); };
  for (const n of ['pointerdown', 'pointermove', 'pointerup', 'scroll', 'wheel']) $('menu').addEventListener(n, stay, { capture: true, passive: true });
  const yes = press($('mYes'), 2000, () => { sure(false); leaving = true; cover(true); call('reset'); location.reload(); }, { solo: true });   // 새로 켜야 모든 것이 확실히 처음부터예요
  $('mOld').onclick = () => { tick(); leave(); }; unpress = yes;
  $('mHigh').onclick = () => { drop('q'); drop('yj_q'); again(0); redo = true; tick(); draw(); };   // 메뉴를 닫을 때 다시 켜요
  $('mSwap').onclick = () => { tick(); must = true; if (rail.f) railClose({ done: false }); cover(true); swap(); setTimeout(() => { if (!leaving) { must = false; cover(false); } }, 8000); };
}

// ================= 다시 켜기: 새 버전, 그래픽을 잃었을 때 =================
let reg = null, fresh = false, must = false, lost = false;   // fresh: 새 버전이 이미 넘겨받아서 다시 열기만 하면 됨 · must: 부모님이 '지금 바꾸기'를 누름
const inUse = async () => { const m = window.caches && await caches.match('world/-ver', { cacheName: 'yuju-files-1' }); return m ? m.text() : ''; };   // 지금 앱을 맡은 서비스워커의 버전(sw.js가 넘겨받을 때 적어 둠)
const saved = async () => await inUse() === VER, num = v => +String(v).slice(1) || 0;   // saved: 이 버전이 태블릿에 다 저장됐는지
const quality = () => Math.min(+get('q', '1') || 1, +get('yj_q', '1') || 1);
function reload() { if (leaving) return; leaving = true; cover(true); call('save'); location.reload(); }
// 새 버전으로 바꾸는 때: 화면이 가려졌거나, 막 돌아왔거나, 아직 아무도 안 만졌을 때만. 노는 중에는 절대 안 바꿔요
const calmNow = () => document.hidden || !touched || (shownAt && performance.now() - shownAt < 1500 && lastUse < Date.now() - (performance.now() - shownAt));
function swap() {
  if (leaving || (!must && (rail.f || (!document.hidden && (!$('menu').hidden || !calmNow()))))) return;
  if (fresh) reload(); else if (reg && reg.waiting) { warm.off = true; if (warm.cut) warm.cut.abort(); reg.waiting.postMessage('go'); }   // 목소리를 받는 중이면 지난 서비스워커가 바빠서 안 넘어가요. 받던 것을 그만둬요
}
// 가려져 있는 동안 .4초 뒤에 한 번, 그 뒤로 1.5초마다 네 번 더 바꿔 봐요. 떠나는 화면도 '가려졌다'고 하는데 그때 바꾸면 다음 화면에서 버전이 섞여서, 조금 뒤에도 가려져 있을 때만 해요
let goT = 0; function goes(n = 0) { clearTimeout(goT); if (document.hidden && !leaving) goT = setTimeout(() => { if (!document.hidden || leaving) return; swap(); if (n < 4) goes(n + 1); }, n ? 1500 : 400); }
// 서버에 새 버전이 있는지 묻고, 이 화면이 지난 버전인데 바뀌었다는 소식을 놓친 것은 아닌지도 봐요
function look() { if (!reg) return; reg.update().catch(() => { }); inUse().then(v => { if (!fresh && num(v) > num(VER)) { fresh = true; swap(); } }, () => { }); }
function watchSW() {
  if (BUNDLED) return;   // 앱 안에 파일이 다 들어 있으면 저장본도 새 버전 확인도 필요 없어요
  const sw = navigator.serviceWorker; if (!sw || (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && get('yj_sw', '') !== '1')) return;   // 개발용 주소에서는 저장본 때문에 헷갈리지 않게 끔(켜기: localStorage.yj_sw='1')
  let had = !!sw.controller; sw.addEventListener('controllerchange', () => { if (!had) { had = true; setTimeout(warm, 3000); return; } if (Y.old) { Y.old = false; setTimeout(look, 3000); return; } fresh = true; swap(); });
  // 맨 처음 설치면(had가 거짓) 바꿀 것이 없고, 이제부터 목소리를 받아 둘 수 있어요. v81까지의 서비스워커에서 넘어온 것이면(Y.old) 화면은 이미 이 버전이라 다시 열지 않아요
  setTimeout(() => { if (sw.controller) sw.controller.postMessage({ tidy: VER }); }, 10000); addEventListener('online', look);   // 잘 켜졌으니 지난 버전 파일은 비워도 된다고 알려요
  sw.register('sw.js', { updateViaCache: 'none' }).then(r => {
    if (!r) return; reg = r; const see = w => { if (w) w.addEventListener('statechange', () => { if (w.state === 'installed') { swap(); goes(); } }); }; see(r.installing); r.addEventListener('updatefound', () => see(r.installing)); swap(); setTimeout(look, 4000);   // 지난번에 받다 만 것이 있으면 이어 받게, 켜진 뒤에 한 번 물어봐요
  }).catch(e => console.warn('서비스워커를 켜지 못함', e));
}
// 다시 켜기: 그래픽을 1분에 세 번 넘게 잃으면 화질을 낮추고, 무슨 까닭이든 여섯 번 넘게 되풀이되면 예전 놀이터로
// 1분 안에 몇 번째인지는 sessionStorage에 적고, 저장이 막힌 기기에서는 창 이름에 적어요(둘 다 다시 켜도 남아요)
function again(add = 1) {
  let a = []; for (const g of [() => sessionStorage.getItem('rb'), () => window.name]) try { const b = JSON.parse(g() || '[]'); if (Array.isArray(b) && b.length > a.length) a = b; } catch { }   // 한쪽 저장만 막힌 기기도 있어서 둘 다 봐요
  a = add ? [...a.filter(t => Date.now() - t < 60000), Date.now()] : []; const s = JSON.stringify(a); try { sessionStorage.setItem('rb', s); window.name = ''; } catch { window.name = s; } return a.length;
}
function reboot(msg) {
  if (leaving) return; leaving = true; cover(true); console.warn('다시 켜요:', msg); const n = again();
  if (lost && n > 3) { set('q', '.7'); set('yj_q', '.7'); } if (n > 6) { again(0); Y.on = true; Y.shown = false; Y.fail(msg); return; } location.reload();
}
function watchGL(cv) {
  // 마을이 켜진 뒤에만 물어봐요(먼저 물으면 마을이 원하는 설정이 아닌 그래픽이 만들어짐)
  const gone = () => { try { const g = game && cv.getContext('webgl2'); return !!g && g.isContextLost(); } catch { return false; } }, redraw = () => { lost = lost || gone(); if (lost && !document.hidden && !rail.f) reboot('그래픽을 잃음'); };
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; if (!document.hidden && !rail.f) { cover(true); setTimeout(redraw, 1500); } });   // 되찾았다는 소식이 안 오는 기기도 있어서 1.5초까지만 기다림
  cv.addEventListener('webglcontextrestored', redraw); watchGL.look = redraw;
  // 장면마다 오류가 나서 화면이 굳었을 때도 다시 켜요 (4초 안에 90번)
  const E = []; addEventListener('error', () => { const n = performance.now(); E.push(n); if (E.length > 90) E.shift(); if (E.length === 90 && n - E[0] < 4000 && !document.hidden && !rail.f) reboot('오류가 되풀이됨'); });
}

// ================= 숨기고 보이기, 뒤로 가기 =================
function watchPage() {
  document.addEventListener('visibilitychange', () => {
    clearTimeout(goT); if (document.hidden) { micEnd(); micClose(); sampleOff(); call('save'); hold('hidden', true); for (const c of [AC, S && S.ctx]) try { if (c) c.suspend().catch(() => { }); } catch { } goes(); return; }
    if (today() !== bornDay && game && !rail.f && $('menu').hidden) { reload(); return; }   // 켜 둔 채 밤이 지났으면 새로 켜서 새 아침부터(어제 것은 저장돼 있어요)
    shownAt = performance.now(); if (!leaving) { hold('hidden', false); if (!held) for (const c of [AC, S && S.ctx]) try { if (c && c.state === 'suspended') c.resume().catch(() => { }); } catch { } if (night) { over() ? rest() : dawn(); } }
    setTimeout(() => watchGL.look && watchGL.look(), 800); look(); swap(); setTimeout(warm, 5000);
  });
  addEventListener('pagehide', () => { if (!leaving) call('save'); });
  // 뒤로 가기(단추, 가장자리 밀기)를 해도 앱이 꺼지지 않게: 켤 때 세 칸을 쌓아 두고, 뒤로 가면 곧바로 맨 위 칸으로 돌아와요. 위에 뜬 것이 있으면 하나씩 닫아요.
  // (뒤로 갈 때마다 새 칸을 쌓으면, 크롬이 손길 없이 쌓은 칸이라고 건너뛰어서 잇달아 두 번 만에 앱이 꺼졌어요. 첫 손길 전의 뒤로 가기는 크롬이 못 막게 해요)
  const TOP = 3, step = () => history.state && +history.state.yj || 0; for (let i = step(); i < TOP; i++) history.pushState({ yj: i + 1 }, ''); let up = 0;
  addEventListener('popstate', () => {
    if (step() >= TOP) return; clearTimeout(up); up = setTimeout(() => { if (step() < TOP) history.go(TOP - step()); }, 30);
    if (leaving || STORE && APP.gateClose()) return; if (!$('menu').hidden) closeMenu(); else if (rail.f) railClose({ done: false });
  });
  addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
}

// 목소리를 한가할 때 세 개씩 받아 둬요(인터넷이 없어도 나오게). 받기만 하면 sw.js가 저장하고, 이미 있는 것은 안 받아요
const giveWay = () => document.hidden && reg && reg.waiting;   // 새 버전이 기다리고 아무도 안 보는 때: 받기를 쉬어야 지난 서비스워커가 물러나요
async function warm() {
  const P = [window.VOICE_PACK, window.FRIEND_PACK].filter(p => p && p.id && p.h); if (BUNDLED || warm.on || giveWay() || !P.length || !window.caches || !navigator.onLine || !(navigator.serviceWorker && navigator.serviceWorker.controller)) return; warm.on = true; warm.off = false; const cut = warm.cut = new AbortController();
  try {
    const installed = APP?.offline ? await APP.offline.installedClips() : new Set();
    const todo = []; for (const p of P) { const have = new Set((await (await caches.open('yuju-voice-' + p.id)).keys()).map(r => r.url)); for (const n of p.h.trim().split(/\s+/)) { const u = new URL(`voice/${p.id}/${n}.${p.ext || 'mp3'}`, location.href).href; if (!have.has(u) && !installed.has(u)) todo.push(u); } }
    let i = 0, bad = 0; const run = async () => { while (i < todo.length && bad < 3 && navigator.onLine && !leaving && !warm.off && !giveWay()) { const r = await fetch(todo[i++], { priority: 'low', signal: cut.signal }).catch(() => null); if (!r || !r.ok || !await r.arrayBuffer().then(() => 1, () => 0)) bad++; } }; await Promise.all([run(), run(), run()]);
    if (!bad && i >= todo.length) for (const k of await caches.keys()) if (k.startsWith('yuju-voice-') && !P.some(p => k === 'yuju-voice-' + p.id)) await caches.delete(k);   // 새 목소리로 바뀌었으면 옛 목소리는 비워요
  } catch { } warm.on = false;
}

// ================= 켜기 =================
// 첫 장면이 정말 그려졌는지: 마을 화면을 아주 작게 옮겨 그려 밝고 어두운 곳이 있는지 봐요. 읽을 수 없는 기기면 1.5초 뒤 마을을 믿어요
async function firstScene(cv, seen) {
  const c = document.createElement('canvas'), W = c.width = 24, H = c.height = 15, x = c.getContext('2d', { willReadFrequently: true }), t0 = performance.now(); let any = false;
  while (Y.on && !seen()) {
    await new Promise(r => setTimeout(() => requestAnimationFrame(r)));   // 마을이 그린 바로 뒤에 봐야 보여서, 늘 마을보다 늦게 줄을 서요
    x.clearRect(0, 0, W, H); try { x.drawImage(cv, 0, 0, W, H); } catch { } const d = x.getImageData(0, 0, W, H).data; let hi = 0, lo = 765;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { any = true; const v = d[i] + d[i + 1] + d[i + 2]; if (v > hi) hi = v; if (v < lo) lo = v; }
    if (hi - lo > (night ? 24 : 60) || (!any && performance.now() - t0 > 1500)) return;
  }
}
async function main() {
  Y.up = true; spare();
  if (document.readyState === 'loading') await new Promise(r => document.addEventListener('DOMContentLoaded', r, { once: true }));
  const cv = $('world'); let seen = false; $('ver').innerHTML = '<b></b>'; $('ver').firstChild.textContent = SHOWN; watchTouch(); fastTap(); watchPage(); watchGL(cv); menu(); micPerm();
  press($('home'), 3000, () => adult(openMenu), { solo: true, tap() { tick(); if (rail.f) railClose({ done: false }); else if (night) hush(innerWidth * .8, innerHeight * .2); else leave(); } }); press($('ver'), 3000, () => adult(openMenu), { solo: true, ring: $('home') }); plusInit();
  $('note').onclick = () => { music = !readMusic(); applyMusic(); tick(); }; $('night').addEventListener('pointerdown', e => { if (e.isPrimary && e.target.closest('#more,#plus')) return; plus(false); hush(e.clientX, e.clientY); });
  try {
    const m = await import('./main.js'); for (const p of ['./core/sound.js', './core/voice.js']) try { const c = await import(p); S = c.S || S; Music = c.Music || Music; V = c.V || V; } catch (e) { console.warn(e); }
    game = await m.boot(cv, { q: quality(), night: over(), first: () => { seen = true; } }); if (!game) throw Error('boot가 마을을 돌려주지 않음');
  } catch (e) { console.error(e); Y.fail(e && e.message || e); return; }
  if (!Y.on) return; game.onTrain = railOpen; try { if (game.W.R.onlost) game.W.R.onlost = null; } catch { }   // 그래픽을 잃었을 때 다시 켜는 일은 껍데기 한 곳에서만(기차를 타는 중에 갑자기 새로 켜지지 않게)
  if (held) call('pause', true); call('sound', soundOn()); applyMusic(); if (over()) dusk(true);
  await firstScene(cv, () => seen); await Promise.race([Y.css, wait(2500)]); await Y.turn; if (!Y.on || leaving) return; Y.ok(); $('hud').hidden = false; cover(false);
  // 출시판은 처음에 지도에서 시작을 눌렀어요. 마을에 들어와도 소리와 시간이 바로 이어져요.
  if (STORE && !night && !document.hidden) { use(); wake(); }
  setInterval(count, 10000); setInterval(ear, 500); watchSW(); setTimeout(warm, 8000); addEventListener('online', warm);
}
if (Y && Y.on) main().catch(e => { console.error(e); if (!Y.shown) Y.fail(e && e.message || e); });   // 켜다가 껍데기에서 오류가 나도 12초를 기다리지 않아요

// 시험 도구용 (화면에는 영향 없음)
window.__shell = { get game() { return game; }, get night() { return night; }, get held() { return [...why]; }, get reg() { return reg; }, get fresh() { return fresh; }, get touched() { return touched; }, get mic() { return MIC; }, get music() { return music; }, rail, count, played, over, openMenu, closeMenu, railOpen, railClose, reboot, swap, warm, saved };

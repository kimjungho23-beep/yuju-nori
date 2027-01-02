/* 새 기차 3단계 시험판 — Canvas 2D 원근 선로
   1) 설정  2) 선로 만들기(여행·갈림길·사건 자리)  3) 그리기(하늘·날씨·선로·풍경·터널)  4) 운전(레버·속도·정차)
   5) 소리·목소리  6) 갈림길 화면·도착  7) 사건·날씨·친구  8) 화면 연결 */
{
'use strict';

// 지금 이 창에 닿아 있는 손가락. 앱이 기차 창을 닫기 전에 놓아 줘요 (classic.html의 railClose)
const onGlass = window.__held = new Map();
for (const n of ['pointerdown', 'gotpointercapture']) window.addEventListener(n, e => onGlass.set(e.pointerId, e.target), true);
for (const n of ['pointerup', 'pointercancel']) window.addEventListener(n, e => onGlass.delete(e.pointerId), true);
if (window.frameElement) window.frameElement.style.pointerEvents = '';   // 이제 손을 받아도 돼요 (앱이 창을 만들 때 막아 둬요)

// ---------- 1) 설정 ----------
const SEG = 200;              // 선로 한 구간 길이 (세계 단위)
let DRAW = 150;               // 앞으로 그리는 구간 수 (폰이 느리면 저절로 줄임)
const CAM_H = 820;            // 기관사 눈높이
const FOV = 100;
const DEPTH = 1 / Math.tan(FOV / 2 * Math.PI / 180);
const NEAR = 30;
const BALLAST = 560, RAIL = 290, RAIL_W = 30, SLEEPER = 440, SLEEPER_T = 0.42;
const MAX_V = SEG * 15;       // 최고 속도: 1초에 15구간
const ACC = SEG * 3.2;        // 레버 당겼을 때 가속
const BRAKE = SEG * 5;        // 레버 올렸을 때 감속
const A_ST = SEG * 2.6;       // 역에 저절로 설 때 감속
const RUMBLE = 3;
const FOG_D = 3.4;
const TUN_W = 900, TUN_H = 1300;
const STOP_SEG = 30;          // 역에서 서는 자리
const HINT_IDLE = 3;          // 멈춘 채 몇 초 지나면 레버가 커지며 빛남
const HAND_IDLE = 7;          // 그래도 가만히 있으면 손이 나와 당기는 시범
const URGE_IDLE = 14;         // 그래도 가만히 있으면 탄 친구가 폴짝거리며 재촉
const AUTO_GO = 26;           // 다 보고도 이만큼 가만히 있으면 저절로 출발

const C = {
  grass1: [156, 214, 112], grass2: [143, 204, 101],
  ballast1: [205, 190, 170], ballast2: [192, 177, 157],
  sleeper: [156, 104, 66], rail: [150, 160, 176], railHi: [232, 238, 246],
  plat: [234, 228, 216], platEdge: [255, 210, 80], platSide: [176, 166, 154],
  tunFloor: [74, 66, 62], tunBallast: [96, 88, 84], tunWall1: [112, 98, 90], tunWall2: [96, 84, 77],
  trunk: [150, 100, 64], leaf: [98, 180, 88], leaf2: [122, 198, 100], bush: [110, 190, 96],
  pole: [146, 104, 72],
  house: [[255, 214, 170], [190, 226, 255], [255, 236, 170]], roof: [[232, 92, 74], [96, 140, 220], [240, 150, 60]],
  door: [196, 120, 80], win: [170, 220, 255],
  cow: [252, 248, 240], cowSpot: [120, 80, 60], nose: [255, 182, 172],
  station: [255, 236, 200], stRoof: [226, 72, 60], clock: [255, 250, 236], ink: [70, 50, 44],
  mound: [120, 196, 96], stone: [178, 172, 168], rock: [170, 164, 160],
  flower: [[255, 140, 180], [255, 220, 80], [255, 255, 255]], stem: [90, 160, 80],
  water1: [70, 160, 220], water2: [80, 170, 228], foam: [240, 250, 255],
  deck1: [214, 160, 104], deck2: [200, 146, 92], deckEdge: [150, 98, 60], railing: [236, 84, 66], railKnob: [255, 206, 70],
  snowy: [240, 246, 252],
};
const DAY = { top: [110, 196, 250], hz: [214, 240, 255], fog: [214, 240, 255], light: 1,
  far: [150, 190, 222], near: [126, 196, 120] };
const NIGHT = { top: [10, 18, 56], hz: [46, 60, 112], fog: [38, 50, 98], light: 0.42,
  far: [42, 54, 96], near: [34, 62, 56] };
const RAINY = { top: [122, 152, 184], hz: [200, 214, 226], fog: [198, 212, 224], light: 0.9,
  far: [138, 164, 188], near: [108, 168, 116] };
const SNOWY = { top: [150, 192, 230], hz: [230, 240, 250], fog: [232, 241, 250], light: 1,
  far: [176, 200, 224], near: [168, 206, 184] };
const TUN_FOG = [16, 14, 14], TUN_FAR = [58, 62, 58];   // 터널 안에서 먼 곳, 밖에서 본 먼 터널 속

// ---------- 2) 선로 만들기 ----------
// 한 번 여행 = 출발역 → 동네 두 곳(숲엔 터널) → 갈림길 1~2번 → 도착역.
// 갈림길에서 고르면 그 뒤만 다시 만든다(같은 여행의 같은 갈래는 늘 같은 모양).
const segs = [];
const lastY = () => segs.length ? segs[segs.length - 1].p2.y : 0;
let zoneNow = 'station';
function addSeg(curve, y) {
  const i = segs.length;
  segs.push({ i, curve, n: 0, d: 0, fog: 0, clip: 0,
    p1: { y: lastY(), z: i * SEG, sx: 0, sy: 0, ss: 0, cz: 0 },
    p2: { y, z: (i + 1) * SEG, sx: 0, sy: 0, ss: 0, cz: 0 },
    spr: [], tun: false, ring: 0, plat: false, zone: zoneNow, g1: null,
    stn: false, nospr: false, clr: 0, riv: 0, camTun: false, dark: false, calm: false, br: null, br2: 0, water: 0, w2: 0 });
}
const easeIn = (a, b, p) => a + (b - a) * p * p;
const easeInOut = (a, b, p) => a + (b - a) * (-Math.cos(p * Math.PI) / 2 + 0.5);
function road(enter, hold, leave, curve, dy) {
  const y0 = lastY(), y1 = y0 + dy, tot = enter + hold + leave;
  for (let n = 0; n < enter; n++) addSeg(easeIn(0, curve, n / enter), easeInOut(y0, y1, (n + 1) / tot));
  for (let n = 0; n < hold; n++) addSeg(curve, easeInOut(y0, y1, (enter + n + 1) / tot));
  for (let n = 0; n < leave; n++) addSeg(easeInOut(curve, 0, n / leave), easeInOut(y0, y1, (enter + hold + n + 1) / tot));
}

let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const seedOf = n => 1 + Math.abs(Math.floor(n)) % 2147483646;
const sideOf = () => (rnd() < 0.5 ? -1 : 1);
const pick = a => a[(rnd() * a.length) | 0];
const range = (a, b) => a + ((rnd() * (b - a + 1)) | 0);
const sz = (a, b) => ({ s: a + rnd() * (b - a) });
function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// 동네: 땅색(g)·먼 산색(m). 갈림길 너머 네 곳(바다·눈나라·공룡나라·들판)엔 역이 있음
const ZT = {
  station: { g: [156, 214, 112], m: [126, 196, 120] },
  farm: { g: [160, 216, 108], m: [132, 200, 118] },
  hill: { g: [182, 218, 104], m: [150, 204, 112] },
  village: { g: [150, 212, 116], m: [128, 194, 126] },
  autumn: { g: [184, 200, 102], m: [178, 168, 104] },
  forest: { g: [112, 178, 92], m: [84, 150, 96] },
  dino: { g: [196, 204, 112], m: [170, 150, 110] },
  home: { g: [158, 216, 110], m: [126, 196, 120] },
  sea: { g: [236, 220, 170], m: [120, 180, 200] },
  snow: { g: [238, 244, 250], m: [200, 214, 232] },
  field: { g: [170, 220, 100], m: [140, 204, 112] },
};
// 12~2월엔 유주네 집 앞 역과 그 동네도 눈 풍경 (앱의 다른 놀이와 같은 달. 시험할 땐 window.__winter)
const WINTER = window.__winter ?? [11, 0, 1].includes(new Date().getMonth());
if (WINTER) for (const z of ['station', 'home']) ZT[z] = { g: [236, 243, 250], m: [200, 214, 232] };
const icy = z => z === 'snow' || WINTER && (z === 'station' || z === 'home');
const KINDS = ['sea', 'snow', 'dino', 'field'];
const SCENIC = ['farm', 'hill', 'village', 'autumn', 'forest'];
const NAME = { sea: '바다', snow: '눈나라', dino: '공룡나라', field: '들판' };
// 역 친구 [큰 친구, 크기, 작은 친구, 크기] — 역 건물이 다 보이도록 큰 친구는 건물 왼쪽, 작은 친구는 앞쪽
const FRIENDS = { sea: ['deer', 1, 'rabbit', 1], snow: ['deer', 1, 'rabbit', 1], dino: ['dino', 0.6, 'egg', 0.85], field: ['cow', 0.95, 'rabbit', 1] };

// 사건 열일곱 가지: 할 일 열하나, 구경 여섯. 한 여행에 3~4개(생일 파티는 1개), 지난 여행에 나온 것은 뺌
const DO = ['cow', 'red', 'tunnel', 'tree', 'duck', 'mud', 'leaf', 'ice', 'snowman', 'cloud', 'feed'], SEE = ['balloon', 'whale', 'wave', 'birds', 'bridge', 'gift'];
// 구름(cloud)이 놓이는 자리: [그림, x, y, 폭]
const PUFFS = [['cloud_wide', 0.27, 0.3, 0.4], ['cottoncloud', 0.52, 0.2, 0.4], ['cloud_small', 0.76, 0.32, 0.32], ['cloud_face', 0.42, 0.5, 0.34], ['cloud_wide', 0.66, 0.52, 0.38]];
// 손으로 하는 사건(빵빵·톡톡·쓱쓱)과 나머지. 갈림길 앞 두 사건 중 하나는 꼭 손으로 하는 것
// 서서 구경하는 것 (v93): 갈림길을 지난 동네마다 하나. 기차가 스스로 서고, 톡톡 누르면 더 신나게 움직임. 보다가 레버를 당기면 언제든 떠남(행진만 다 건널 때까지 기다림)
const SHOW = { leap: ['sea'], egg: ['dino'], march: ['field', 'snow', 'dino'], fire: ['snow', 'field', 'sea'] };
const HAND = ['cow', 'tree', 'duck', 'mud', 'leaf', 'ice', 'snowman', 'cloud', 'feed'], REST = [...DO, ...SEE].filter(k => !HAND.includes(k));
const NOT_IN = { cow: ['sea', 'snow', 'dino'], tree: ['sea'], bridge: ['sea'], leaf: ['sea', 'snow', 'dino'], cloud: ['snow'] };   // 안 어울리는 동네
// 갈림길 뒤 동네에서 서서 구경하는 것 대신 가끔 나오는 사건 (ice·snowman은 눈나라에서만)
const THERE = { snow: ['ice', 'snowman'], field: ['feed', 'gift'], dino: ['feed', 'gift'], sea: ['cloud', 'gift'] };
// 배고픈 친구(feed)에게 줄 것: 먹으면 저마다 다른 일이 생기는 것 둘과 그냥 맛있는 것 하나
const FEED_S = 1.25, ODD = ['pepper', 'cone', 'popcorn', 'milk', 'lolly'], YUM = ['cake', 'cookie', 'corn', 'cotton', 'goguma', 'honey', 'jelly', 'melon', 'rice', 'tteok', 'cheese', 'star'];
const PALS = ['rabbit', 'puppy', 'tiger', 'giraffe', 'raccoon', 'penguin'];        // 같이 타는 친구
// 마을(world/)에서 태우고 온 친구: 주소의 ?pals=panda,cat. 앞의 둘까지 처음부터 앉아 있음. 그림은 img/p_<이름>.webp(tools/world/train_pals.py)
const TOWN = { bear: '곰이', cat: '고양이가', chick: '병아리가', crab: '꽃게가', deer: '사슴이', dolphin: '돌고래가', elephant: '코끼리가', fish: '물고기가', fox: '여우가', koala: '코알라가', lion: '사자가',
  monkey: '원숭이가', octo: '문어가', panda: '판다가', pig: '돼지가', shark: '상어가', sheep: '양이', squirrel: '다람쥐가', turtle: '거북이가', whale: '고래가', yuju: '유주가' };
const GUEST = [...new Set((new URLSearchParams(location.search).get('pals') || '').split(','))].filter(p => PALS.includes(p) || Object.hasOwn(TOWN, p)).slice(0, 2);
const ASKED = new URLSearchParams(location.search), FROM = KINDS.includes(ASKED.get('from')) ? ASKED.get('from') : '';
let quick = !!FROM;                                    // 놀이를 하고 다시 탄 첫 여행은 짧게 (다음 놀이가 빨리 나오게)
// 역마다 기다리는 놀이의 그림: 앱이 정해 준 것만(모르는 이름은 무시), 없으면 「다른 길로」「처음부터」
const PLAY_ART = { party: 'ic_cake', bubble: 'ic_bubble', tree: 'ic_xmas', wand: 'sh_wand', hide: 'p_shell', dig: 'pk_leaf1', night: 'pk_torch' }, PLAY = {};
for (const p of (ASKED.get('go') || '').split(',')) { const [k, id] = p.split('.'); if (KINDS.includes(k) && Object.hasOwn(PLAY_ART, id)) PLAY[k] = PLAY_ART[id]; }
// 갈림길에서 목적지가 바뀌면 도착 전에 그 역의 놀이 그림 한 장만 미리 준비해요.
const playEl = document.getElementById('ask-play'), playPic = playEl.querySelector('img');
playPic.addEventListener('load', () => playEl.classList.remove('waiting-art'));
function preparePlay(kind) {
  const art = PLAY[kind];
  if (!art) return;
  const src = '../chars/' + art + '.webp';
  if (playPic.getAttribute('src') === src && (playPic.naturalWidth || !playPic.complete)) return;
  playEl.classList.add('waiting-art');
  playPic.src = src;
  playPic.decode?.().catch(() => {});   // 길을 바꿔 앞의 그림 읽기가 취소돼도 괜찮아요.
}
const picOf = who => Object.hasOwn(TOWN, who) ? 'p_' + who : who;
const WX = ['sunny', 'rain', 'snow', 'night', 'rainbow'];

let tunnels = [], stops = [], forks = [], stopIdx = 0, trip = {};
let evs = [], lastEvs = [], lastWx = 'sunny', lastPals = [], palSps = [];

// 안 고른 갈래: 고른 길에서 옆으로 얼마나 벌어지나 (왼쪽으로 굽는 길과 곧은 길의 차이)
const BR_LEN = 100;
const BR_CURVE = [];
for (let n = 0; n < 15; n++) BR_CURVE.push(easeIn(0, -2.6, n / 15));
for (let n = 0; n < 30; n++) BR_CURVE.push(-2.6);
for (let n = 0; n < 15; n++) BR_CURVE.push(easeInOut(-2.6, 0, n / 15));
while (BR_CURVE.length < BR_LEN + 3) BR_CURVE.push(0);
const BR_X = [];
{ let x = 0, dx = 0; for (const c of BR_CURVE) { BR_X.push(x); x += dx; dx += c; } }

// 풍경 하나 놓기: 터널 안·터널 입구·플랫폼 위·안 고른 갈래 위·바닷물 속엔 안 놓음 (일부러 놓는 것만 예외)
function put(i, k, x, o) {
  const s = segs[i];
  if (!s || s.tun || s.nospr || Math.abs(x) < s.clr) return;
  if (s.plat && x > 0 && x < 2700 && k !== 'station' && !(o && o.onPlat)) return;
  if (s.br !== null && Math.abs(x - s.br) < 1300 && !(o && o.onBr)) return;
  if (s.water && x < s.water + 300 && !(o && o.wet)) return;
  if (s.calm && o && o.wet) return;                    // 고래가 나오는 바다엔 바위를 안 놓음 (얼굴을 가리지 않게)
  s.spr.push(Object.assign({ k, x, s: 1, v: 0 }, o));
}
// 나무 한 그루: 색·크기·좌우뒤집기가 다 다르게
const tree = (i, x, tints, a = 0.75, b = 1.35) => put(i, 'tree', x, { t: pick(tints), f: rnd() < 0.5, ...sz(a, b) });
// 무리: 한 자리에 몇 개를 모아 둠 (똑같은 간격으로 하나씩 나오지 않게)
function clump(i, side, x0, n, fn) {
  for (let k = 0; k < n; k++) fn(i + ((rnd() * 6) | 0), side * (x0 + rnd() * 900));
}
const animal = (i, k, x) => put(i, k, x, { f: rnd() < 0.5, ...sz(0.85, 1.15) });
let nextBig = 0;
// 소 떼: 서 있는 소·누운 소가 섞여 2~3마리
function herd(i, side) {
  if (i < nextBig || rnd() >= 0.04) return;
  const n = rnd() < 0.5 ? 2 : 3;
  for (let k = 0; k < n; k++) animal(i + k * 3, rnd() < 0.35 ? 'cowz' : 'cow', side * (1500 + k * 700 + rnd() * 300));
  nextBig = i + 30;
}

// 역 하나(50구간): 30번째 구간에 서고, 46번째에 역 건물, 그 앞 플랫폼에 친구 둘.
// 출발역(going)이면 둘 다 이번에 태울 수 있는 친구, 도착역이면 반겨 주는 친구
function stationBlock(kind, going) {
  zoneNow = kind === 'home' ? 'station' : kind;
  const b = segs.length;
  road(0, 50, 0, 0, 0);
  for (let i = b; i < b + 50; i++) segs[i].stn = true;
  for (let i = b + 4; i <= b + 48; i++) segs[i].plat = true;
  put(b + 46, 'station', 2750, { v: kind });
  // 앞쪽 친구까지 창틀과 레버 안쪽에 서도록 플랫폼을 두 칸 물려요.
  // 실제 서 있는 자리를 옮겨서 손가락, 흰 고리, 타는 동작이 같이 따라가요.
  const near = b + 39, far = b + 43;
  if (going) { palSps = trip.pals.map((who, k) => actor(k ? far : near, 'friend', k ? 1040 : 1450, { who, hop: true, ph: k ? 0 : 1.3, s: k ? 1.32 : 1.1 })); return b; }
  clearSide(b + 31, b + 36, 2400);                     // 내린 친구가 설 자리
  const [big, bs, small, ss] = FRIENDS[kind];
  put(far, big, 1040, { onPlat: true, hop: true, ph: 0, s: bs });
  if (trip.pals.includes(small) || (HOST && small === 'egg') || rnd() < 0.6) actor(near, 'friend', 1450, { who: pick(['tiger', 'giraffe', 'penguin', 'raccoon', 'puppy'].filter(p => !trip.pals.includes(p))), hop: true, ph: 1.3 });   // 마중 친구도 그때그때 다르게
  else put(near, small, 1450, { onPlat: true, hop: true, ph: 1.3, s: ss });
  return b;
}
// 굽이굽이 오르내리는 길 n구간 (30~55구간마다 굽이·언덕이 바뀜). 언덕은 가장 가파른 곳도 100m에 6m쯤만 오름
function wander(n) {
  while (n > 0) {
    const len = n < 46 ? n : range(30, Math.min(55, n - 15)), e = Math.floor(len / 3);
    const c = rnd() < 0.3 ? 0 : sideOf() * (1.8 + rnd() * 1.2);
    let dy = rnd() < 0.4 ? 0 : sideOf() * len * (4 + rnd() * 3.5);
    if (Math.abs(lastY() + dy) > 700) dy = -dy;
    road(e, len - 2 * e, e, c, dy);
    n -= len;
  }
}
// 터널: 앞 30구간은 곧게, 안 70구간, 나와서 25구간
function tunnel() {
  road(0, 30, 0, 0, 0);
  const a = segs.length;
  road(0, 70, 0, 0, 0);
  const b = segs.length;
  road(0, 25, 0, 0, 0);
  for (let i = a; i < b; i++) segs[i].tun = true;
  segs[a].ring = 2;                                    // 입구
  for (let i = a - 3; i <= a; i++) segs[i].nospr = true;
  segs[a - 1].camTun = true;                           // 입구 바로 앞부터 터널 안처럼 보임
  for (let i = a - 30; i <= b + 1; i++) segs[i].dark = true;   // 전조등 단추가 나오는 곳
  put(a - 8, 'rock', -1500); put(a - 14, 'rock', 1750, { s: 1.3 });
  tunnels.push({ a, b });
}
// 사건의 주인공: 놓는 규칙과 상관없이 그 자리에 바로 세움
// 마을 그림(world/art)과 친구 그림(chars)을 함께 씀. 여행에 나올 때만 받음
function need(name) { setTimeout(() => loadImg(name), 0); return name; }
function art(n) { return '../../world/art/' + n; }
function charPic(n) { return '../../chars/' + n; }
function picActor(i, name, x, o) { return actor(i, 'pic', x, { pic: need(name), ...o }); }
function actor(i, k, x, o) { const sp = Object.assign({ k, x, s: 1, v: 0, ev: true }, o); segs[i].spr.push(sp); return sp; }
function clearSide(a, b, w) { for (let i = a; i <= b; i++) segs[i].clr = w; }
function canEv(k, zone, pre) {
  if (evs.some(e => e.k === k)) return false;
  if (k === 'tunnel') return pre;                      // 터널은 갈림길 앞 숲에만
  if (k === 'whale') return zone === 'sea';
  if (k === 'ice' || k === 'snowman') return zone === 'snow';
  if (k === 'birds' && trip.wx === 'night') return false;
  if (k === 'cloud' && (trip.wx === 'night' || trip.wx === 'rainbow')) return false;   // 구름을 치우면 무지개가 뜸
  return !(NOT_IN[k] && NOT_IN[k].includes(zone));
}
const fresh = (zone, list = [...DO, ...SEE]) => list.filter(k => canEv(k, zone, false) && !lastEvs.includes(k)).length;
function firstTwo(types) {
  let ks = [];
  for (let n = 0; n < 80; n++) {
    if (n === 40) trip.nJ = 1;                          // 새 사건이 모자라는 드문 날은 갈림길을 하나만
    evs = []; ks = types.map(t => { const k = chooseEv(t, '', true); evs.push({ k }); return k; });
    if (KINDS.every(z => z === trip.from || (fresh(z) >= trip.nJ && (n > 25 || fresh(z, HAND))))) break;   // 갈림길 뒤에 할 새 손 사건도 되도록 남겨 둠
  }
  evs = []; return ks;
}
function chooseEv(kind, zone, pre) {
  const want = trip.force && trip.force[evs.length];
  if (want && canEv(want, zone, pre)) return want;
  if (zone === 'sea' && canEv('whale', zone, pre) && !lastEvs.includes('whale') && rnd() < 0.4) return 'whale';   // 고래는 바다에서만 나오니 더 자주
  for (const [list, strict] of kind === 'hand' ? [[HAND, true], [HAND, false], [REST, true]] : [[REST, true], [HAND, true], [REST, false]]) {
    const c = list.filter(k => canEv(k, zone, pre) && !(strict && lastEvs.includes(k)));
    if (c.length) return pick(c);
  }
  return 'red';
}
function chooseShow(zone) {
  const want = trip.force && trip.force[evs.length]; if (Object.hasOwn(SHOW, want || '')) return want;
  const c = Object.keys(SHOW).filter(k => SHOW[k].includes(zone) && !(k === 'leap' && evs.some(e => e.k === 'whale'))), n = c.filter(k => !lastEvs.includes(k));
  return pick(n.length ? n : c);
}
// 사건 자리 만들기. 멈추는 사건은 20번째 구간에 서고 주인공은 7구간 앞, 구경은 천천히 지나가며 봄
function evBlock(k) {
  const b = segs.length, e = { k, at: b, seg: b, end: b, on: false, over: false, ok: false, wait: false, rel: false, t: 0, wt: 0, n: 0, nag: 0, nagT: 0, p: 0, act: [] };
  if (k === 'tunnel') {
    tunnel();
    const t = tunnels[tunnels.length - 1]; e.at = t.a - 26; e.seg = t.a; e.end = t.b;
  } else if (DO.includes(k) || SHOW[k]) {
    road(0, 36, 0, 0, 0);
    const q = b + 20; e.at = e.seg = q; e.end = b + 32;
    clearSide(b + 18, b + 33, 2300);
    if (k === 'cow') e.act.push(actor(q + 7, 'cowz', 1, { f: true, s: 1.1 }));
    else if (k === 'red') { e.act.push(actor(q + 8, 'signal', 820)); }
    else if (k === 'tree') e.act.push(actor(q + 7, 'fallen', 0));
    else if (k === 'leaf') {
      e.who = pick(['frog', 'hedgehog', 'snail']); need(art(e.who));
      e.act.push(picActor(q + 7, 'tn_leaves', 0, { s: 1.7 }), picActor(q + 8, art(e.who + '_z'), -420, { s: 0.62, ph: 0 }), picActor(q + 8, art(e.who + '_z'), 420, { s: 0.42, ph: 1.4 }));
    } else if (k === 'ice') {
      e.what = pick(['frog', 'gift', 'cake']);
      e.act.push(picActor(q + 7, art('icecube'), 0, { s: 1.3 }), picActor(q + 8, art({ frog: 'frog', gift: 'xm_gift1', cake: 'fo_cake' }[e.what]), 0, { s: 0.62, ph: 0 }));
    } else if (k === 'snowman') { need(charPic('xm_snowman')); e.act.push(picActor(q + 7, art('sn_ball'), 0, { s: 0.55 })); }
    else if (k === 'cloud') PUFFS.forEach(p => need(art(p[0])));
    else if (k === 'feed') {
      e.who = pick(PALS.filter(w => !trip.pals.includes(w))); need('oh_' + e.who); need('yay_' + e.who);
      e.act.push(picActor(q + 10, e.who, 0, { s: FEED_S, ph: 0 }));
      e.food = shuffle([...shuffle([...ODD]).slice(0, 2), pick(YUM)]).map(n => ({ n, pic: need(art('fo_' + n)) }));
    }
    else if (k === 'duck') for (let n = 0; n < 5; n++) e.act.push(actor(q + 7 - (n % 2), 'duck', 2100 + (n ? 250 : 0) + n * 400, { s: n ? 0.55 : 1, ph: n * 1.7 }));
    else if (k === 'leap') {
      for (let i = b; i < segs.length; i++) segs[i].calm = true;
      e.act.push(actor(q + 13, 'whale', -3300, { wet: true, y: -9999, ph: 0, dir: 1 }), actor(q + 11, 'whale', -1900, { wet: true, y: -9999, s: 0.5, ph: 1.6, dir: -1 }));
    } else if (k === 'egg') {
      clearSide(b + 18, b + 34, 3200);
      e.act.push(actor(q + 8, 'egg', -1050, { s: 1.75 }), actor(q + 10, 'dino', 1500, { s: 1.15, ph: 0 }));
      for (let n = 0; n < 3; n++) e.act.push(actor(q + 7 + (n % 2), 'dino', -1500 + n * 480, { s: 0.42 + n * 0.04, hide: true, ph: n * 1.1 }));
    } else if (k === 'march') {
      shuffle([...Object.keys(TOWN).filter(w => w !== 'fish' && w !== 'whale'), ...PALS].filter(w => !trip.pals.includes(w))).slice(0, 7).forEach((who, n) => { setTimeout(() => loadImg(picOf(who)), 0); e.act.push(actor(q + 7, 'friend', 1750 + n * 700, { who, s: n ? 1.05 : 1.4, ph: n * 0.9 })); });
    }
    stops.push({ seg: q, kind: 'event', e });           // 진흙(mud)은 앞유리에 붙으므로 길에는 아무것도 안 놓음
  } else if (k === 'bridge') {
    road(0, 66, 0, 0, 0);
    for (let i = b + 22; i < b + 54; i++) { segs[i].riv = i === b + 22 || i === b + 53 ? 2 : 1; segs[i].nospr = true; }
    for (let n = 0; n < 9; n++) e.act.push(actor(b + 25 + n * 3, 'fish', (n % 2 ? -1 : 1) * (1150 + rnd() * 900), { v: n % 4, wet: true, y: -9999, ph: rnd(), sp: 0.5 + rnd() * 0.2 }));
    e.end = b + 52;
  } else {
    road(0, 70, 0, 0, 0);
    e.end = b + 56;
    if (k === 'balloon') {
      e.act.push(actor(b + 50, 'hab', -2500, { y: 300, glow: true, ph: 0 }), actor(b + 58, 'hab', 2700, { y: 700, glow: true, s: 1.2, ph: 2 }), actor(b + 66, 'hab', -900, { y: 2300, glow: true, s: 0.9, ph: 4 }));
    } else if (k === 'whale') {
      for (let i = b; i < segs.length; i++) segs[i].calm = true;
      e.act.push(actor(b + 56, 'whale', -3500, { wet: true, y: -9999, ph: 0 }), actor(b + 64, 'whale', -5600, { wet: true, y: -9999, s: 0.6, ph: 1.6 }));
    } else if (k === 'wave') {
      clearSide(b + 46, b + 62, 2000);
      e.act.push(actor(b + 57, 'friend', 1100, { who: pick(['puppy', 'tiger', 'rabbit', 'penguin'].filter(p => !trip.pals.includes(p))), s: 1.5, ph: 0 }));
    } else if (k === 'gift') {
      e.end = b + 63;
      [[b + 50, -1500, 1500], [b + 57, 1650, 1900], [b + 64, -500, 2300]].forEach(([i, x, y], n) => {
        const bal = picActor(i, charPic('tr_balloons'), x, { y: y + 600, s: 0.9, glow: true });
        const g = picActor(i, art('xm_gift' + (n + 1)), x, { y, s: 0.6, glow: true, bal, x0: x, y0: y, ph: n * 2, inn: need(art('fo_' + pick(['lolly', 'star', 'cake', 'cookie']))) });
        bal.box2 = g; e.act.push(bal, g);
      });
    } else e.at = b + 6;                                 // 새 떼는 하늘에 따로 그림
  }
  evs.push(e);
}
function gate() { road(0, 12, 0, 0, 0); put(segs.length - 6, 'gate', 0); }   // 선로 위 아치 문
// 동네 들머리의 큰 것들: 공룡나라는 표지판과 화산, 들판은 표지판
function landmarks(kind, at) {
  if (kind === 'dino') {
    put(at + 6, 'sign', 1100);
    [[25, -9000], [60, 11000], [95, -12000]].forEach(([d, x]) => put(at + d, 'volcano', x, { f: x > 0 }));
  } else if (kind === 'field') put(at + 6, 'sign', -1100, { v: 1 });
}

// 새 여행. from = 출발역('home'은 집 앞 역), nJ = 갈림길 수, first = 맨 처음 여행(맑은 날, 열기구와 소), test = 시험 여행
function buildTrip(from, nJ, first, test) {
  if (evs.length) lastEvs = evs.map(e => e.k);
  evs = [];
  segs.length = 0; tunnels = []; stops = []; forks = []; stopIdx = 0; nextBig = 0;
  trip = { from, nJ, seed: seedOf(Date.now() + Math.random() * 1e9), bowAt: 0, wxOn: false };
  seed = trip.seed;
  const one = trip.one = (HOST === 'party' || quick) && !test;    // 마을 기차와, 놀이를 하고 다시 탄 기차는 짧게: 사건은 갈림길 앞에 하나, 꼭 손으로 하는 것
  trip.force = test ? test.force : first ? (one ? ['cow'] : ['balloon', 'cow']) : null;
  trip.pals = [...new Set([...GUEST, ...(first ? ['rabbit', 'puppy'] : shuffle(PALS.filter(p => !GUEST.includes(p) && !lastPals.includes(p)))), ...PALS])].slice(0, 2); lastPals = trip.pals;
  trip.wx = test ? test.wx : first ? 'sunny' : pick(WX.filter(w => w !== lastWx)); lastWx = trip.wx;
  stationBlock(from, true);
  zoneNow = from === 'home' ? 'home' : from;
  road(0, 30, 0, 0, 0);
  const ks = firstTwo(one ? ['hand'] : shuffle(['hand', 'rest'])); let z0 = '';
  for (let n = 0; n < ks.length; n++) {                // 동네 두 곳, 동네마다 사건 하나 (손으로 하는 것 하나·나머지 하나)
    const k = ks[n];
    zoneNow = k === 'tunnel' ? 'forest' : k === 'leaf' ? 'autumn' : pick(SCENIC.filter(z => z !== z0 && (n || z !== 'forest')));
    z0 = zoneNow;
    wander(n ? range(50, 62) : one ? range(48, 56) : range(62, 72));   // 첫 동네는 날씨 말이 끝날 만큼 길게
    evBlock(k);
    if (!n) trip.bowAt = segs.length + 4;              // 무지개 날: 비가 오다 첫 사건을 지나면 갬
    if (rnd() < 0.35) gate();
    wander(range(30, 44));
  }
  road(0, 40, 0, 0, 0);                                // 갈림길 앞 곧은 길
  const J = segs.length, [a, b] = test && test.a ? [test.a, pick(KINDS.filter(k => k !== test.a))] : shuffle(KINDS.filter(k => k !== from));
  forks.push({ J, a, b, choice: 'A' });
  stops.push({ seg: J - 8, kind: 'fork', fi: 0 });
  paint(0); dress(0, J);
  buildAfter(0, 'A');                                  // 고르지 않으면 곧은 길(A)
}
// 갈림길 fi에서 'A'(곧은 길) 또는 'B'(왼쪽으로 굽는 길)를 고르면 그 뒤를 새로 만듦
function buildAfter(fi, choice) {
  const J = forks[fi].J;
  forks[fi].choice = choice;
  segs.length = J; forks.length = fi + 1;
  stops = stops.filter(s => s.seg < J); tunnels = tunnels.filter(t => t.a < J); evs = evs.filter(e => e.seg < J);
  nextBig = J;
  const marks = [];
  let B = choice === 'B';
  for (;;) {
    const f = forks[forks.length - 1], kind = B ? f.b : f.a;
    seed = seedOf(trip.seed * 7 + (forks.length - 1) * 101 + (B ? 13 : 0));
    zoneNow = kind;
    if (B) { road(15, 30, 15, -2.6, 0); road(0, 10, 0, 0, 0); } else road(0, 70, 0, 0, 0);
    marks.push([f.J, B]);
    road(0, 30, 0, 0, 0);
    const leg = segs.length;
    wander(range(40, 54));
    if (!trip.one || HOST !== 'party') {
      const w = trip.force && trip.force[evs.length];    // 시험 여행이 다른 사건을 정했으면 그것
      const h = THERE[kind].filter(k => canEv(k, kind, false) && !lastEvs.includes(k));
      evBlock(w && !SHOW[w] ? chooseEv('rest', kind, false) : !w && h.length && rnd() < 0.5 ? pick(h) : chooseShow(kind));
      wander(range(38, 50));
    }
    landmarks(kind, leg);
    if (forks.length < trip.nJ) {                      // 갈림길 하나 더: 그대로 가거나 다른 곳으로
      road(0, 40, 0, 0, 0);
      const J2 = segs.length;
      forks.push({ J: J2, a: kind, b: pick(KINDS.filter(k => k !== kind && k !== trip.from)), choice: 'A' });
      stops.push({ seg: J2 - 8, kind: 'fork', fi: forks.length - 1 });
      B = false;
      continue;
    }
    if (rnd() < 0.5) gate();
    road(0, 30, 0, 0, 0);
    const st = stationBlock(kind);
    stops.push({ seg: st + STOP_SEG, kind: 'station', st: kind });
    preparePlay(kind);
    zoneNow = kind;
    road(0, 40, 0, 0, 0);
    wander(150);
    break;
  }
  marks.forEach(([j, b]) => markBranch(j, b));
  paint(Math.max(0, J - 30));
  dress(J, segs.length);
}
// 안 고른 갈래: 고른 길 옆으로 벌어지는 선로, 끝은 덤불과 나무로 가림
function markBranch(J, B) {
  const sg = B ? -1 : 1;
  for (let n = 0; n <= BR_LEN; n++) {
    const s = segs[J + n]; if (!s) break;
    s.br = sg * BR_X[n]; s.br2 = sg * BR_X[n + 1];
  }
  put(J + BR_LEN + 1, 'bush', sg * BR_X[BR_LEN + 1], { onBr: true, s: 1.9 });
  put(J + BR_LEN + 4, 'tree', sg * (BR_X[BR_LEN + 1] - 600), { t: 'deep', s: 1.4, onBr: true });
}
// 땅색: 앞뒤 10구간씩 섞어 동네 경계가 천천히 바뀜. 바다 동네는 왼쪽이 바다(물가가 차츰 다가옴)
function paint(a) {
  const L = segs.length, end = stops.find(q => q.kind === 'station');
  for (let i = a; i < L; i++) {
    const s = segs[i];
    let r = 0, g = 0, b = 0, n = 0;
    for (let j = Math.max(0, i - 10); j <= Math.min(L - 1, i + 10); j++) { const c = ZT[segs[j].zone].g; r += c[0]; g += c[1]; b += c[2]; n++; }
    s.g1 = [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
    s.water = 0;
    if (s.zone === 'sea' && s.br === null && !s.tun) {
      let d = 1;
      for (; d < 24; d++) {
        const p = segs[i - d], q = segs[i + d];
        if (!p || p.zone !== 'sea' || p.br !== null || !q || q.zone !== 'sea' || q.br !== null) break;
      }
      s.water = -1500 - Math.max(0, 24 - d) * 1500;
      if (end) { const q = (i - end.seg - 6) / 36; if (q > -1 && q < 1) s.water -= 1200 * soft(1 - Math.abs(q)); }   // 내린 친구가 설 모래밭
    }
  }
  for (let i = Math.max(0, a - 1); i < L; i++) { const nx = segs[i + 1]; segs[i].w2 = nx && nx.water ? nx.water : -60000; }
}
// 동네마다 풍경 놓기 (구간 a부터 b 앞까지)
function dress(a, b) {
  for (let i = a; i < b; i++) {
    const s = segs[i], z = s.zone, side = sideOf();
    if (s.stn) {                                       // 역 앞: 왼쪽에 나무·꽃
      const tr = icy(z) ? 'snowtree' : z === 'sea' || z === 'dino' ? 'palm' : '';
      if (rnd() < 0.12) {
        if (tr) put(i, tr, -(1500 + rnd() * 3000), { f: rnd() < 0.5, ...sz(0.8, 1.2) });
        else tree(i, -(1500 + rnd() * 3000), ['', 'lime']);
      }
      if (!icy(z) && rnd() < 0.12) put(i, 'flower', -(720 + rnd() * 400), { v: (rnd() * 3) | 0 });
      if (s.water && rnd() < 0.05) put(i, 'rock', Math.min(-(2400 + rnd() * 5000), s.water - 700), { wet: true, ...sz(0.7, 1.3) });
    } else if (z === 'farm') {
      if (i % 9 === 0) put(i, 'pole', -860);
      if (rnd() < 0.08) tree(i, side * (2200 + rnd() * 3500), ['', '', 'lime']);
      if (rnd() < 0.1) put(i, 'flower', side * (720 + rnd() * 380), { v: (rnd() * 3) | 0 });
      if (rnd() < 0.05) put(i, 'hay', side * (1300 + rnd() * 1600), { f: rnd() < 0.5, ...sz(0.8, 1.2) });
      herd(i, side);
    } else if (z === 'hill') {
      if (rnd() < 0.16) tree(i, side * (1500 + rnd() * 3800), ['lime', 'gold', '']);
      if (rnd() < 0.28) put(i, 'flower', side * (700 + rnd() * 900), { v: (rnd() * 3) | 0, ...sz(0.8, 1.3) });
      if (rnd() < 0.08) put(i, 'bush', side * (950 + rnd() * 900), sz(0.7, 1.3));
      if (i >= nextBig && rnd() < 0.05) { animal(i, 'rabbit', side * (1000 + rnd() * 600)); if (rnd() < 0.5) animal(i + 2, 'rabbit', side * (1600 + rnd() * 400)); nextBig = i + 25; }
    } else if (z === 'village') {
      if (i % 10 === 0) put(i, 'pole', 860);
      if (i % 12 === 0) put(i, 'house', side * (1900 + rnd() * 1400), { v: (rnd() * 3) | 0, f: rnd() < 0.5 });
      if (rnd() < 0.14) tree(i, side * (1500 + rnd() * 3600), ['pink', 'pink', '', 'lime']);
      if (rnd() < 0.12) put(i, 'bush', side * (950 + rnd() * 700), sz(0.8, 1.3));
      if (rnd() < 0.12) put(i, 'flower', side * (720 + rnd() * 380), { v: (rnd() * 3) | 0 });
    } else if (z === 'autumn') {
      if (rnd() < 0.3) tree(i, side * (1500 + rnd() * 3400), ['autumn', 'gold', 'autumn']);
      if (rnd() < 0.06) put(i, 'stump', side * (1000 + rnd() * 800), { f: rnd() < 0.5, ...sz(0.8, 1.2) });
      if (rnd() < 0.08) put(i, 'mush', side * (850 + rnd() * 500), sz(0.7, 1.3));
      if (rnd() < 0.04) put(i, 'hay', side * (1500 + rnd() * 1500), sz(0.8, 1.2));
    } else if (z === 'forest' && !s.tun) {
      if (rnd() < 0.6) tree(i, side * (1400 + rnd() * 2600), ['deep', 'deep', '', 'lime'], 0.8, 1.6);
      if (rnd() < 0.16) put(i, 'fern', side * (900 + rnd() * 700), { f: rnd() < 0.5, ...sz(0.7, 1.3) });
      if (rnd() < 0.06) put(i, 'stump', side * (1000 + rnd() * 900), sz(0.8, 1.2));
      if (rnd() < 0.1) clump(i, side, 800, 2, (j, x) => put(j, 'mush', x, sz(0.6, 1.2)));
      if (i >= nextBig && rnd() < 0.05) { animal(i, 'deer', side * (1500 + rnd() * 800)); nextBig = i + 30; }
    } else if (z === 'dino') {
      if (rnd() < 0.2) put(i, 'palm', side * (1500 + rnd() * 3200), { f: rnd() < 0.5, ...sz(0.8, 1.4) });
      if (rnd() < 0.18) put(i, 'fern', side * (900 + rnd() * 1400), { f: rnd() < 0.5, ...sz(0.8, 1.6) });
      if (rnd() < 0.04) put(i, 'rock', side * (1300 + rnd() * 1500), sz(0.8, 1.6));
      if (i >= nextBig && rnd() < 0.07) {
        if (rnd() < 0.6) { animal(i, 'dino', side * (1700 + rnd() * 900)); if (rnd() < 0.5) put(i + 3, 'egg', side * (1200 + rnd() * 300), sz(0.8, 1.1)); }
        else put(i, 'egg', side * (1200 + rnd() * 600), sz(0.9, 1.2));
        nextBig = i + 24;
      }
    } else if (z === 'home') {
      if (i % 8 === 0) put(i, 'pole', -860);
      if (WINTER) {
        if (rnd() < 0.22) put(i, 'snowtree', side * (1600 + rnd() * 3200), { f: rnd() < 0.5, ...sz(0.75, 1.3) });
        if (i >= nextBig && rnd() < 0.05) { animal(i, rnd() < 0.5 ? 'rabbit' : 'deer', side * (1400 + rnd() * 1000)); nextBig = i + 26; }
        continue;
      }
      if (rnd() < 0.12) tree(i, side * (1600 + rnd() * 3800), ['', 'lime', 'pink']);
      if (rnd() < 0.2) put(i, 'flower', side * (720 + rnd() * 700), { v: (rnd() * 3) | 0, ...sz(0.8, 1.2) });
      if (rnd() < 0.06) put(i, 'bush', side * (950 + rnd() * 700), sz(0.8, 1.3));
      if (i >= nextBig && rnd() < 0.05) { animal(i, pick(['rabbit', 'cowz', 'cow']), side * (1400 + rnd() * 1200)); nextBig = i + 26; }
    } else if (z === 'sea') {                          // 오른쪽은 야자수 모래밭, 왼쪽은 바다(물속 바위)
      if (rnd() < 0.2) put(i, 'palm', 1500 + rnd() * 3000, { f: rnd() < 0.5, ...sz(0.8, 1.4) });
      if (rnd() < 0.1) put(i, 'flower', 720 + rnd() * 500, { v: (rnd() * 3) | 0 });
      if (rnd() < 0.08) put(i, rnd() < 0.5 ? 'rock' : 'bush', -(800 + rnd() * 400), sz(0.5, 0.8));
      if (s.water && rnd() < 0.04) put(i, 'rock', Math.min(-(2400 + rnd() * 5000), s.water - 700), { wet: true, ...sz(0.8, 1.6) });
    } else if (z === 'snow') {
      if (rnd() < 0.3) put(i, 'snowtree', side * (1400 + rnd() * 3000), { f: rnd() < 0.5, ...sz(0.75, 1.4) });
      if (rnd() < 0.04) put(i, 'rock', side * (1300 + rnd() * 1500), sz(0.8, 1.4));
      if (i >= nextBig && rnd() < 0.05) { animal(i, rnd() < 0.5 ? 'rabbit' : 'deer', side * (1300 + rnd() * 900)); nextBig = i + 28; }
    } else if (z === 'field') {
      if (i % 9 === 0) put(i, 'pole', -860);
      if (rnd() < 0.3) put(i, 'flower', side * (720 + rnd() * 1200), { v: (rnd() * 3) | 0, ...sz(0.8, 1.3) });
      if (rnd() < 0.05) put(i, 'hay', side * (1300 + rnd() * 1600), { f: rnd() < 0.5, ...sz(0.8, 1.2) });
      if (rnd() < 0.06) put(i, 'bush', side * (950 + rnd() * 700), sz(0.8, 1.3));
      if (rnd() < 0.08) tree(i, side * (2000 + rnd() * 3500), ['lime', '', 'gold']);
      herd(i, side);
    }
  }
}
// 앱 안에서 열렸을 때: '#app' = 홈의 「기차」, '#party' = 마을의 기차. 따로 열면 '' (시험판)
// #app은 역마다 기다리는 놀이(go=sea.bubble,…)와 떠나는 역(from=, 놀이를 하고 다시 탈 때)을 주소로 받음
const HOST = window.parent !== window && { '#app': 'app', '#party': 'party' }[location.hash] || '';
// 앱에서는 열 때마다 새로 시작하므로, 지난 여행(사건·친구·날씨)을 적어 두고 다음엔 다른 것이 나오게 함
const MEM = 'yj_rail';
function remember() {
  if (!HOST) return;
  try { localStorage.setItem(MEM, JSON.stringify({ evs: evs.map(e => e.k), pals: trip.pals, wx: trip.wx })); } catch (e) { /* 저장이 막힌 곳 */ }
}
function recall() {
  if (!HOST) return false;
  try {
    const m = JSON.parse(localStorage.getItem(MEM)); if (!m || !Array.isArray(m.evs) || !Array.isArray(m.pals)) return false;
    lastEvs = m.evs; lastPals = m.pals; lastWx = m.wx; return true;
  } catch (e) { return false; }
}
{ const known = recall(); buildTrip(FROM || 'home', 1, !known && !FROM); quick = false; }

// ---------- 3) 그리기 ----------
const app = document.getElementById('app');
const cv = document.getElementById('world');
const leverEl = document.getElementById('lever'), hornBtn = document.getElementById('horn');
const testBtn = document.getElementById('testbtn'), testPanel = document.getElementById('test'), fpsEl = document.getElementById('fps');
const ctx = cv.getContext('2d', { alpha: false });
let W = 0, H = 0, VH = 0, U = 0, W2 = 0, HZ = 0, dpr = 1;
const mNear = DAY.near.slice();
const sky = JSON.parse(JSON.stringify(DAY));           // 지금 하늘색 (날씨가 바뀌면 천천히 옮겨 감)
let skyGrad = null, F = 0, FA = 1, FT = 0, LT = 1;      // F = 먼 정도, FA = 맨 끝에서 나타나는 중, FT = 먼 그림에 덮는 아지랑이, LT = 밝기
let beam = 0;                            // 전조등 밝기 0~1 (켜고 끌 때 천천히)
let tunMix = 0; const tunFC = TUN_FAR.slice();          // 터널에 들어온 정도 0~1, 그에 맞춘 먼 벽 색
let haze = DAY.near.slice(), hazeKey = '', hazeAt = 0, FC = haze;   // 먼 땅·먼 그림이 물드는 색 = 먼 산 아래쪽 색
let night = false, headOn = false, inTunnel = false, skyX = 0, clock = 0;
let cheer = false;                       // 역 친구들이 폴짝폴짝 반기는 중
// 날씨 세기(0~1): 해·별·비·눈·무지개·큰 구름·땅에 쌓인 눈. here = 눈나라 안에 있는 정도
const wx = { now: 'sunny', sun: 1, star: 0, rain: 0, snow: 0, bow: 0, cloud: 0, cover: 0, here: 0 };
const hits = [];                         // 이번 장면에서 누를 수 있는 것들 (화면 네모)

function col(c, a) {
  const l = LT, f = F;
  const r = c[0] * l * (1 - f) + FC[0] * f, g = c[1] * l * (1 - f) + FC[1] * f, b = c[2] * l * (1 - f) + FC[2] * f;
  return a === undefined ? `rgb(${r | 0},${g | 0},${b | 0})` : `rgba(${r | 0},${g | 0},${b | 0},${a})`;
}
function soft(q) { return q <= 0 ? 0 : q * q * (3 - 2 * q); }
function setShade(n, tun, fog) {                       // n = 앞으로 몇 구간 떨어졌나 (소수까지: 밝기가 계단처럼 바뀌지 않게)
  F = fog; FA = Math.max(0, Math.min(1, (DRAW - 1 - n) / (DRAW * 0.06)));
  FT = F * 0.68; FT += (1 - FT) * Math.max(0, Math.min(1, (n - DRAW * 0.78) / (DRAW * 0.145)));   // 맨 끝에선 아지랑이 색으로만 나타나 차츰 또렷해짐
  if (tun) { FC = tunFC; LT = 0.35 + beam * soft(1 - n / 38) * 0.57; }
  else { FC = haze; LT = sky.light + (night ? beam * soft(1 - n / 32) * 0.5 : 0); }
}
function rrPath(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function project(p, x, camY, camZ) {
  p.cz = p.z - camZ;
  const sc = DEPTH / Math.max(p.cz, NEAR);
  p.ss = sc; p.sx = W2 + sc * x * U; p.fy = HZ - sc * (p.y - camY) * U; p.sy = Math.round(p.fy * dpr) / dpr;   // 화소에 딱 맞춰야 땅 조각 사이에 줄이 안 생김
}
function poly(a, b, c, d, e, f, g, h, fill) {
  ctx.fillStyle = fill; ctx.beginPath();
  ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.lineTo(e, f); ctx.lineTo(g, h); ctx.closePath(); ctx.fill();
}
function band(p1, p2, a, b, fill, o1 = 0, o2 = 0) {   // o1·o2 = 옆으로 비킨 만큼(갈래·물가)
  const k1 = p1.ss * U, k2 = p2.ss * U;
  poly(p1.sx + (o1 + a) * k1, p1.sy, p1.sx + (o1 + b) * k1, p1.sy, p2.sx + (o2 + b) * k2, p2.sy, p2.sx + (o2 + a) * k2, p2.sy, fill);
}
function rail(p1, p2, c, w, fill, o1 = 0, o2 = 0) {
  const k1 = p1.ss * U, k2 = p2.ss * U;
  const h1 = Math.max(w * k1, 0.9) / 2, h2 = Math.max(w * k2, 0.9) / 2;
  const x1 = p1.sx + (c + o1) * k1, x2 = p2.sx + (c + o2) * k2;
  poly(x1 - h1, p1.sy, x1 + h1, p1.sy, x2 + h2, p2.sy, x2 - h2, p2.sy, fill);
}

function drawSeg(s, maxy, from) {                      // from = 앞에서 너무 얇아 건너뛴 구간의 시작점
  const p1 = from || s.p1, p2 = s.p2, b1 = from ? from.br : s.br, w1 = from ? from.water : s.water;
  const clip = p1.sy > maxy + 0.5;
  if (clip) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, maxy); ctx.clip(); }
  const alt = Math.floor(s.i / RUMBLE) % 2, dim = alt ? 0 : Math.max(0, 1 - s.n / 60);   // 어두운 줄은 멀수록 옅게 (먼 땅이 자글거리지 않게)
  const two = (a, b) => dim ? a.map((v, i) => v + (b[i] - v) * dim) : a;
  // 터널 구간을 밖에서 볼 때: 양옆은 풀밭(언덕 뒤라 안 보임), 가운데만 어두운 바닥
  setShade(s.d, s.tun && inTunnel, s.fog);
  let gc = s.tun && inTunnel ? C.tunFloor : dim ? s.g1.map(v => v - 8 * dim) : s.g1;
  if (s.riv) gc = s.riv === 2 ? C.foam : two(C.water1, C.water2);                 // 다리 밑 강물
  else if (wx.cover > 0.01 && !s.tun && s.zone !== 'snow') gc = gc.map((c, i) => c + (C.snowy[i] - c) * wx.cover);   // 눈이 쌓임
  ctx.fillStyle = col(gc);
  ctx.fillRect(0, p2.sy, W, p1.sy - p2.sy);
  if (s.water && !s.tun) {                             // 바다: 왼쪽은 물, 물가엔 하얀 거품
    band(p1, p2, -60000, 0, col(two(C.water1, C.water2)), w1, s.w2);
    band(p1, p2, -40, 110, col(C.foam), w1, s.w2);
  }
  const br = s.br !== null && !s.tun;                  // 안 고른 갈래
  if (br) band(p1, p2, -BALLAST, BALLAST, col(two(C.ballast1, C.ballast2)), b1, s.br2);
  if (s.tun && !inTunnel) { setShade(s.d, true, s.fog); band(p1, p2, -TUN_W * 3, TUN_W * 3, col(C.tunFloor)); }
  if (s.riv) { band(p1, p2, -DECK, DECK, col(C.deckEdge)); band(p1, p2, -DECK + 50, DECK - 50, col(s.i % 2 ? C.deck1 : C.deck2)); }
  else band(p1, p2, -BALLAST, BALLAST, col(s.tun ? C.tunBallast : two(C.ballast1, C.ballast2)));
  if (s.plat) {
    band(p1, p2, 760, 1800, col(C.plat));
    band(p1, p2, 760, 800, col(C.platSide));
    band(p1, p2, 800, 880, col(C.platEdge));
  }
  if (s.n < 50) {
    const t = SLEEPER_T, q = { sx: p1.sx + (p2.sx - p1.sx) * t, sy: p1.sy + (p2.sy - p1.sy) * t, ss: p1.ss + (p2.ss - p1.ss) * t };
    if (br) band(p1, q, -SLEEPER, SLEEPER, col(C.sleeper), b1, b1 + (s.br2 - b1) * t);
    band(p1, q, -SLEEPER, SLEEPER, col(C.sleeper));
  }
  const rc = col(C.rail);
  if (br) {
    for (const x of [-RAIL, RAIL]) {
      rail(p1, p2, x, RAIL_W, rc, b1, s.br2);
      if (s.n < 40) rail(p1, p2, x, RAIL_W * 0.3, col(C.railHi), b1, s.br2);
    }
  }
  rail(p1, p2, -RAIL, RAIL_W, rc); rail(p1, p2, RAIL, RAIL_W, rc);
  if (s.n < 40) { const rh = col(C.railHi); rail(p1, p2, -RAIL, RAIL_W * 0.3, rh); rail(p1, p2, RAIL, RAIL_W * 0.3, rh); }
  if (clip) ctx.restore();
}

// 다리 난간: 양쪽에 빨간 손잡이 줄과 기둥
const DECK = 800;
function drawRailing(s) {
  const a = s.p1, b = s.p2, ka = a.ss * U, kb = b.ss * U;
  if (a.sy > s.clip + 2) return;
  setShade(s.d, false, s.fog);
  for (const x of [-DECK + 30, DECK - 30]) {
    const xa = a.sx + x * ka, xb = b.sx + x * kb;
    ctx.fillStyle = col(C.railing);
    if (s.i % 2 === 0) ctx.fillRect(xa - 22 * ka, a.sy - 330 * ka, 44 * ka, 330 * ka);
    for (const h of [330, 180]) poly(xa, a.sy - h * ka, xa, a.sy - (h - 48) * ka, xb, b.sy - (h - 48) * kb, xb, b.sy - h * kb, col(C.railing));
    if (s.i % 2 === 0 && ka > 0.03) circ(xa, a.sy - 350 * ka, 42 * ka, C.railKnob);
  }
}

// 터널 입구: 풀 언덕 모양 판에 아치 구멍과 돌 테두리
function dome(cx, gy, a, h) {
  ctx.moveTo(cx - a, gy);
  ctx.bezierCurveTo(cx - a, gy - h * 0.92, cx - a * 0.5, gy - h, cx, gy - h);
  ctx.bezierCurveTo(cx + a * 0.5, gy - h, cx + a, gy - h * 0.92, cx + a, gy);
  ctx.closePath();
}
function arch(cx, gy, w, h) {
  const top = gy - (h - w);
  ctx.moveTo(cx - w, gy); ctx.lineTo(cx - w, top);
  ctx.arc(cx, top, w, Math.PI, 0, false);
  ctx.lineTo(cx + w, gy); ctx.closePath();
}
// 터널 벽: s의 앞쪽 아치부터 e의 뒤쪽 아치까지를 이어서 채움. 가까울수록 잘게 나눠 밝기가 이어져 보이게 (띠가 안 보임)
function drawTube(s, e) {
  const a = s.p1, b = e.p2; if (b.cz <= NEAR) return;
  const clip = s.clip + 3 < a.sy && !inTunnel;
  if (clip) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, s.clip + 3); ctx.clip(); }
  const za = Math.max(a.cz, NEAR), zb = b.cz, xa = (a.sx - W2) / a.ss, xb = (b.sx - W2) / b.ss, ya = (a.fy - HZ) / a.ss, yb = (b.fy - HZ) / b.ss;
  const m = Math.max(1, Math.ceil(Math.log(zb / za) / (DRAW > 100 ? 0.07 : 0.11))), step = (zb / za) ** (1 / m);
  const at = z => { const t = (z - za) / (zb - za), k = DEPTH / z; return { x: W2 + (xa + (xb - xa) * t) * k, y: HZ + (ya + (yb - ya) * t) * k, w: TUN_W * k * U, h: (TUN_H - TUN_W) * k * U }; };
  let z = zb, q = at(zb), p;
  for (let i = m - 1; i >= 0; i--, q = p) {
    z = i ? z / step : za; p = at(z);
    const top = q.y - q.h, qw = Math.max(0, q.w - 0.8);   // 뒤 조각과 조금 겹쳐야 틈이 안 생김
    if (q.x <= qw && W - q.x <= qw && (top <= 0 || Math.hypot(Math.max(q.x, W - q.x), top) <= qw)) continue;   // 화면 밖
    setShade(z / SEG, true, s.fog);
    const r = 0.5 + 0.5 * Math.cos((s.i + (z - a.cz) / SEG) * Math.PI / 5), c1 = C.tunWall1, c2 = C.tunWall2;
    ctx.fillStyle = col([c1[0] + (c2[0] - c1[0]) * r, c1[1] + (c2[1] - c1[1]) * r, c1[2] + (c2[2] - c1[2]) * r]); ctx.beginPath();
    ctx.moveTo(p.x - p.w, p.y); ctx.lineTo(p.x - p.w, p.y - p.h); ctx.arc(p.x, p.y - p.h, p.w, Math.PI, 0, false); ctx.lineTo(p.x + p.w, p.y);
    ctx.lineTo(q.x + q.w, q.y); ctx.lineTo(q.x + qw, top + 0.4); ctx.arc(q.x, top + 0.4, qw, 0, Math.PI, true); ctx.lineTo(q.x - q.w, q.y); ctx.closePath(); ctx.fill();
  }
  if (clip) ctx.restore();
}
// 전조등 불빛: 가장자리로 갈수록 스르르 사라지는 타원. 터널을 드나들 때는 세기와 모양이 tunMix를 따라 천천히 바뀜
let beamGrad = null;
function drawBeam() {
  const q = soft(tunMix), m = night ? q : 1, a = beam * (0.2 * q + (night ? 0.25 * (1 - q) : 0));
  if (a < 0.004) return;
  if (!beamGrad) {
    beamGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (let i = 0; i <= 10; i++) beamGrad.addColorStop(i / 10, `rgba(255,236,170,${(1 - (i / 10) ** 2) ** 2})`);
  }
  const L = VH - HZ, mix = (o, i) => o + (i - o) * m;
  ctx.save(); ctx.translate(W2, HZ + L * mix(0.64, 0.3)); ctx.scale(W * mix(0.5, 0.62), mix(L * 0.74, VH * 0.85));
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a; ctx.fillStyle = beamGrad; ctx.fillRect(-1, -1, 2, 2); ctx.restore();
}
function drawRing(s) {
  const p = s.p1, k = p.ss * U, cx = p.sx, gy = p.sy + 2;
  const clip = s.clip + 3 < gy;   // 앞 언덕에 가릴 때만 자름
  if (clip) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, s.clip + 3); ctx.clip(); }
  setShade(s.d, false, s.fog);
  ctx.beginPath(); dome(cx, gy, TUN_W * 3.4 * k, TUN_H * 2.1 * k); arch(cx, gy, TUN_W * k, TUN_H * k);
  const sh = (c, top, h) => { const g = ctx.createLinearGradient(0, gy - h, 0, gy); g.addColorStop(0, col(c.map(v => Math.min(255, v * top)))); g.addColorStop(0.5, col(c)); g.addColorStop(1, col(c.map(v => v * 0.86))); return g; };
  ctx.fillStyle = sh(C.mound, 1.16, TUN_H * 2.1 * k); ctx.fill('evenodd');
  ctx.beginPath(); arch(cx, gy, TUN_W * 1.24 * k, TUN_H * 1.17 * k); arch(cx, gy, TUN_W * k, TUN_H * k);
  ctx.fillStyle = sh(C.stone, 1.16, TUN_H * 1.17 * k); ctx.fill('evenodd');
  if (clip) ctx.restore();
}

// 점토 그림: 불러오면 작은 사본(먼 곳용)과 검은 그림자판(밤·터널 어둡게)을 미리 만들어 둠
const IMG = {};
function bake(src, w, h, black) {
  const c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0);
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height);
  if (black) { g.globalCompositeOperation = 'source-in'; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); }
  return c;
}
// 같은 나무 그림을 잎 색만 바꿔 여러 그루로: 초록 잎(g가 r보다 큰 곳)만 바꾸고 줄기는 그대로
const TINT = {
  deep: (r, g, b) => [r * 0.42, g * 0.68, b * 0.64 + 8],                         // 짙은 숲
  lime: (r, g, b) => [Math.min(255, r * 1.25 + 30), Math.min(255, g * 1.06), b * 0.7], // 연두
  gold: (r, g, b) => [Math.min(255, g * 1.08), g * 0.86, b * 0.45],          // 노란 잎
  autumn: (r, g, b) => [Math.min(255, g * 1.12 + 20), g * 0.58 + r * 0.1, b * 0.4], // 단풍
  pink: (r, g, b) => [Math.min(255, g * 1.05 + 50), g * 0.72 + 40, Math.min(255, g * 0.82 + 40)], // 꽃나무
};
function tinted(im, fn) {
  const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
  const g = c.getContext('2d'); g.drawImage(im, 0, 0);
  try {
    const d = g.getImageData(0, 0, c.width, c.height), a = d.data;
    for (let i = 0; i < a.length; i += 4) {
      const r = a[i], gg = a[i + 1], b = a[i + 2];
      const leaf = Math.max(0, Math.min(1, (gg - r) / 40));   // 잎일수록 1
      if (!leaf || !a[i + 3]) continue;
      const t = fn(r, gg, b);
      a[i] = r + (t[0] - r) * leaf; a[i + 1] = gg + (t[1] - gg) * leaf; a[i + 2] = b + (t[2] - b) * leaf;
    }
    g.putImageData(d, 0, 0);
  } catch (e) { /* 파일로 열면 막힐 수 있음: 원래 색 그대로 */ }
  c.naturalWidth = c.width; c.naturalHeight = c.height;
  return c;
}
// 들판역·집 앞 역: 바다역 그림의 파란 지붕만 다른 색으로
const RECOL = { field: [250, 190, 60], home: [232, 92, 70] };
function recolored(im, rgb) {
  const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
  const g = c.getContext('2d'); g.drawImage(im, 0, 0);
  try {
    const d = g.getImageData(0, 0, c.width, Math.round(c.height * 0.465)), a = d.data;
    for (let i = 0; i < a.length; i += 4) {
      const r = a[i], gg = a[i + 1], b = a[i + 2];
      if (!a[i + 3] || b <= r + 30 || b <= gg + 10) continue;
      const k = b / 220;
      a[i] = Math.min(255, rgb[0] * k); a[i + 1] = Math.min(255, rgb[1] * k); a[i + 2] = Math.min(255, rgb[2] * k);
    }
    g.putImageData(d, 0, 0);
  } catch (e) { /* 파일로 바로 열면 색을 못 바꿈 — 원래 그림 그대로 */ }
  c.naturalWidth = c.width; c.naturalHeight = c.height;
  return c;
}
// 하늘 그림: 해·구름은 마을(world/art/)과 같이 씀. 언덕 띠는 좌우로 뒤집어 번갈아 붙이면 이음새가 없음
const SUN = '../../world/art/sky_sun', CLOUDS = ['../../world/art/cloud_wide', '../../world/art/cloud_small'];
const HILLS = { green: 'tn_hills', fall: 'tn_hills_fall', dino: 'tn_hills_dino', snow: 'tn_hills_snow' };
const STATION_IMG = { sea: 'tn_st_sea', snow: 'tn_st_snow', dino: 'tn_st_dino', field: 'tn_st_sea:field', home: WINTER ? 'tn_st_home_snow' : 'tn_st_sea:home' };
// 꼭 눌러야 하는 쓰러진 나무는 그림이 오기 전에도 보이게 임시로 그려 둠
const STAND_IN = { tr_fallen() {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.naturalWidth = 640; c.height = c.naturalHeight = 360;
  g.fillStyle = '#9a6238'; g.beginPath(); g.ellipse(210, 250, 200, 44, 0, 0, 6.2832); g.fill();
  for (const [x, y, r, f] of [[400, 230, 105, '#4c9a46'], [500, 160, 110, '#62b458'], [520, 250, 100, '#4c9a46'], [410, 140, 90, '#7ac664']]) { g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill(); }
  return c;
} };
const lost = new Set();
function findLost() { const l = [...lost]; lost.clear(); l.forEach(f => f()); }
window.addEventListener('online', findLost);
const SHARED_CHARS = new Set('deer duck fish0 fish1 fish2 fish5 giraffe l_bush l_flowers l_hay l_mushroom l_rock l_stump penguin puppy rabbit raccoon rd_night rd_rain rd_rainbow rd_snow tiger tr_cow_sleep tr_cow_up tr_fallen tr_signal_green tr_signal_red tree whale zz_giraffe zz_penguin zz_puppy zz_rabbit zz_raccoon zz_tiger'.split(' '));
const ROOT_PREFIX = location.pathname.includes('/train/') ? '../' : '';
const imgUrl = file => (SHARED_CHARS.has(file) ? ROOT_PREFIX + 'chars/' : 'img/') + file + '.webp';
function loadImg(name) {
  if (IMG[name]) return IMG[name];
  const o = IMG[name] = { ok: false, ar: 1 };
  const [file, tint] = name.split(':');
  const im0 = new Image();
  const use = im => {
    const w = im.naturalWidth, h = im.naturalHeight;
    o.ar = h / w; o.big = im; o.lv = []; o.lw = [40, 80, 160, 320, w]; o.blk = []; o.hz = [];
    for (let l = 3, from = im; l >= 0; l--) from = o.lv[l] = bake(from, o.lw[l], o.lw[l] * o.ar);   // 반씩 줄여야 먼 그림이 안 자글거림
    o.lv[4] = im; o.mid = o.lv[3]; o.small = o.lv[2];
    o.ok = true;
  };
  if (STAND_IN[name]) use(STAND_IN[name]());
  im0.onload = () => use(tint ? (RECOL[tint] ? recolored(im0, RECOL[tint]) : tinted(im0, TINT[tint])) : im0);
  let tries = 0;                                       // 못 받으면 조금 뒤 다시 다섯 번, 그래도 안 되면 다음 여행 때나 인터넷이 돌아왔을 때
  const base = imgUrl(file);
  const again = () => { im0.src = base + '?r=' + tries; };
  im0.onerror = () => { if (++tries % 6) setTimeout(again, 800 * (tries % 6)); else lost.add(again); };
  im0.src = base;
  return o;
}
// 화면 크기에 맞는 사본으로 그림. 어둠은 검은 판, 먼 느낌은 아지랑이 색 판을 위에 덮음 (그림 자체는 비치지 않게)
function drawImg(o, x, y, w, h, pxW) {
  const px = pxW * dpr * 0.9; let l = 0; while (l < 4 && o.lw[l] < px) l++;
  const q = Math.min(l, 3), d = 1 - Math.min(1, LT), t = FT, only = t > 0.999;   // only = 맨 끝에서 나타나는 중: 아지랑이 판 하나만 (원래 색이 안 비치게)
  if (!only) { ctx.globalAlpha = FA; ctx.drawImage(o.lv[l], x, y, w, h); }
  if (d > 0.02 && !only) { ctx.globalAlpha = d * FA; ctx.drawImage(o.blk[q] || (o.blk[q] = bake(o.lv[q], o.lv[q].width, o.lv[q].height, true)), x, y, w, h); }
  if (t > 0.02) {
    const c = o.hz[q] || (o.hz[q] = bake(o.lv[q], o.lv[q].width, o.lv[q].height, true));
    if (c.key !== hazeKey) { const g = c.getContext('2d'); g.fillStyle = hazeKey; g.fillRect(0, 0, c.width, c.height); c.key = hazeKey; }   // 판 색만 바꿔 칠함 (source-in)
    ctx.globalAlpha = t * FA; ctx.drawImage(c, x, y, w, h);
  }
  ctx.globalAlpha = 1;
}

// 도형 도우미 (그림이 아직 안 왔을 때). 단위는 세계 단위, 원점은 땅 위 가운데.
function circ(x, y, r, c) { ctx.fillStyle = col(c); ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill(); }
function ell(x, y, rx, ry, c) { ctx.fillStyle = col(c); ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 6.2832); ctx.fill(); }
function box(x, y, w, h, r, c) { ctx.fillStyle = col(c); ctx.beginPath(); rrPath(x, y, w, h, r); ctx.fill(); }
function shadow(rx) { ctx.fillStyle = `rgba(0,0,0,${0.16 * (1 - F) * FA})`; ctx.beginPath(); ctx.ellipse(0, 0, rx, rx * 0.2, 0, 0, 6.2832); ctx.fill(); }
function shine(x, y, r) { ctx.fillStyle = `rgba(255,255,255,${0.3 * (1 - F) * Math.min(1, LT)})`; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill(); }

const SPR = {
  tree: { img: o => (o.t ? 'tree:' + o.t : 'tree'), iw: 1250, sh: 0.3, w: 640, h: 1500, draw() {
    shadow(340); box(-60, -600, 120, 600, 40, C.trunk);
    circ(-220, -840, 250, C.leaf); circ(220, -870, 260, C.leaf); circ(0, -1120, 320, C.leaf2); shine(-100, -1240, 110);
  } },
  bush: { img: 'l_bush', iw: 520, sh: 0.42, w: 360, h: 320, draw() {
    shadow(230); circ(-110, -110, 120, C.bush); circ(110, -110, 120, C.bush); circ(0, -180, 150, C.leaf2); shine(-40, -240, 50);
  } },
  flower: { img: 'l_flowers', iw: 400, sh: 0, w: 120, h: 260, draw(o) {
    box(-10, -200, 20, 200, 8, C.stem); circ(0, -220, 60, C.flower[o.v]); circ(0, -220, 24, [255, 200, 60]);
  } },
  pole: { img: 'tn_pole', iw: 820, sh: 0.1, w: 240, h: 1700, draw() {
    shadow(80); box(-28, -1700, 56, 1700, 20, C.pole); box(-120, -1580, 240, 44, 16, C.pole);
  } },
  house: { img: o => (o.v % 2 ? 'tn_house2' : 'tn_house1'), iw: 1300, sh: 0.44, w: 1000, h: 1250, draw(o) {
    shadow(560); box(-420, -720, 840, 720, 50, C.house[o.v]);
    ctx.fillStyle = col(C.roof[o.v]); ctx.beginPath();
    ctx.moveTo(-520, -700); ctx.quadraticCurveTo(0, -1320, 520, -700); ctx.closePath(); ctx.fill();
    box(-90, -340, 180, 340, 80, C.door); circ(-250, -470, 80, C.win); circ(250, -470, 80, C.win); shine(-260, -650, 70);
  } },
  cow: { img: 'tr_cow_up', iw: 900, sh: 0.36, w: 760, h: 720, flip: true, draw() {
    shadow(330);
    for (const lx of [-190, -80, 90, 190]) box(lx - 34, -260, 68, 260, 30, C.cow);
    ell(0, -360, 300, 190, C.cow); circ(-90, -400, 70, C.cowSpot); circ(110, -300, 55, C.cowSpot);
    circ(280, -470, 140, C.cow); ell(330, -420, 90, 62, C.nose); circ(250, -500, 18, C.ink); shine(-120, -470, 60);
  } },
  rock: { img: 'l_rock', iw: 700, sh: 0.4, w: 560, h: 380, draw() {
    shadow(300); ell(0, -170, 280, 190, C.rock); ell(-140, -120, 160, 120, C.rock); shine(-60, -260, 70);
  } },
  station: { img: o => STATION_IMG[o.v || 'home'], iw: 2600, sh: 0.46, w: 1800, h: 1650, draw() {
    shadow(900);
    box(-700, -1000, 1400, 1000, 90, C.station);
    box(-820, -1260, 1640, 340, 160, C.stRoof);
    circ(0, -1330, 200, C.clock); box(-10, -1460, 20, 130, 8, C.ink); box(-10, -1340, 100, 20, 8, C.ink);
    box(-170, -580, 340, 580, 150, C.door);
    circ(-430, -620, 120, C.win); circ(430, -620, 120, C.win); shine(-480, -1180, 90);
  } },
  gate: { img: 'tn_bridge', iw: 2500, sh: 0, w: 2500, h: 2300 },   // 선로 위 아치 문
  // 그림만 있는 것들 (안 오면 안 그림)
  cowz: { img: 'tr_cow_sleep', iw: 1050, sh: 0.38, flip: true },     // 누워 쉬는 소
  hay: { img: 'l_hay', iw: 620, sh: 0.4 },
  stump: { img: 'l_stump', iw: 520, sh: 0.4 },
  mush: { img: 'l_mushroom', iw: 380, sh: 0.36 },
  deer: { img: 'deer', iw: 820, sh: 0.32, flip: true },
  rabbit: { img: 'rabbit', iw: 460, sh: 0.3, flip: true },
  fern: { img: 'tn_fern', iw: 760, sh: 0.3 },
  palm: { img: 'tn_palm', iw: 1300, sh: 0.22 },
  snowtree: { img: 'tn_snowtree', iw: 1100, sh: 0.3 },
  dino: { img: 'tn_dino', iw: 1150, sh: 0.32, flip: true },
  egg: { img: 'tn_dino_egg', iw: 640, sh: 0.38 },
  volcano: { img: 'tn_volcano', iw: 5200, sh: 0 },
  sign: { img: o => (o.v ? 'tn_sign_field' : 'tn_sign_dino'), iw: 560, sh: 0.15 },
  // 사건 주인공들과 친구
  signal: { img: o => (o.v ? 'tr_signal_green' : 'tr_signal_red'), iw: 430, sh: 0.4 },
  fallen: { img: 'tr_fallen', iw: 1700, sh: 0.4 },
  duck: { img: 'duck', iw: 620, sh: 0.34 },
  hab: { img: 'tn_balloon', iw: 1500, sh: 0 },
  whale: { img: 'whale', iw: 2200, sh: 0 },
  fish: { img: o => 'fish' + [0, 1, 2, 5][o.v], iw: 640, sh: 0 },
  friend: { img: o => picOf(o.who || 'puppy'), iw: 600, sh: 0.28 },
  pic: { img: o => o.pic, iw: 1000, sh: 0.34 },         // 사건에만 나오는 그림 (sp.pic = 그림 이름)
};
// 톡 누르면 폴짝 뛰며 소리 내는 것들
const TAP = { cow: 'moo', cowz: 'moo', duck: 'quack', whale: 'spout', fish: 'plop', hab: 'boing', deer: 'friend', rabbit: 'friend', friend: 'friend', dino: 'roar', egg: 'boing', pic: 'pop' };
// 풍경도 톡 하면 흔들흔들·폴짝. 앞을 가리는 큰 나무가 뒤의 친구를 가로채지 않게 TAP을 먼저 찾고 없을 때만, 화면을 크게 덮는 것(BIG)은 맨 나중에 찾음
const LAND = { tree: 'leaves', bush: 'leaves', fern: 'leaves', palm: 'leaves', snowtree: 'leaves', house: 'boing', flower: 'pop', mush: 'pop', hay: 'pop', stump: 'pop', sign: 'pop', rock: 'pop', pole: 'pop' }, BIG = { station: 'boing', volcano: 'eruption' };
const SLIM = { tree: 0.12, palm: 0.16, snowtree: 0.14, pole: 0.34 };   // 그림 네모보다 실제 모습이 홀쭉한 것들: 양옆을 이만큼 뺌
for (const k in SPR) {
  const d = SPR[k];
  if (!d.img) continue;
  const names = typeof d.img === 'function' ? [d.img({ v: 0 }), d.img({ v: 1 })] : [d.img];
  names.filter(Boolean).forEach(loadImg);
}
Object.keys(TINT).forEach(t => loadImg('tree:' + t));
[SUN, ...CLOUDS, ...Object.values(HILLS)].forEach(loadImg);
loadImg('tn_balloon'); ['tn_bird1', 'tn_bird2', 'tn_bird3'].forEach(loadImg);
Object.values(STATION_IMG).forEach(loadImg);
['tn_board', 'tn_piece_straight', 'tn_piece_curve', 'tree'].forEach(loadImg);   // 갈림길 화면
// 앞유리에 붙는 얼룩: 앱의 다른 놀이(chars/)와 같이 쓰는 그림. 가을엔 낙엽, 눈나라엔 눈, 나머지는 진흙
const MUD = { autumn: ['pk_leaf1', 'pk_leaf2', 'pk_leaf3'].map(n => '../../chars/' + n), snow: ['rd_snow'], '': ['ba_mud1', 'ba_mud2', 'ba_mud3'].map(n => '../../chars/' + n) };
Object.values(MUD).flat().forEach(loadImg);
[...PALS, ...GUEST.map(picOf), 'fish2', 'fish5', 'rd_rain', 'rd_snow', 'rd_rainbow', 'rd_night'].forEach(loadImg);       // 친구·물고기·날씨

function drawSprite(s, sp) {
  const def = SPR[sp.k], p = s.p1;
  const k = p.ss * U * sp.s;
  const io = def.img && IMG[typeof def.img === 'function' ? def.img(sp) : def.img];
  if (io && io.ok) return drawImgSprite(s, sp, def, io, k);
  if (!def.draw) return;
  const wpx = def.w * k;
  if (wpx < 1.4) return;
  const sx = p.sx + sp.x * p.ss * U, sy = p.fy;
  if (sx + wpx < 0 || sx - wpx > W) return;
  if (sy - def.h * k > s.clip) return;
  setShade(s.d, false, s.fog);
  const clip = s.clip < sy - 0.6 / dpr;                // 화소 맞춤 때문에 생긴 반 화소 차이는 가림이 아님
  if (clip) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, s.clip); ctx.clip(); }
  ctx.save(); ctx.translate(sx, sy); ctx.scale(!!(def.flip && sp.x > 0) !== !!sp.f ? -k : k, k);
  def.draw(sp);
  ctx.restore();
  if (clip) ctx.restore();
}

// sp.y = 떠 있는 높이, sp.r = 기울기, sp.wet = 물에 잠긴 아래쪽은 안 보임, sp.jt = 폴짝 뛴 때, sp.ring = 눌러 보라는 고리
function drawImgSprite(s, sp, def, o, k) {
  const p = s.p1, w = def.iw, h = w * o.ar, wpx = w * k;
  if (wpx < 1.4 || sp.hide) return;
  const sx = p.sx + sp.x * p.ss * U, sy = p.fy;
  if (sx + wpx < 0 || sx - wpx > W) return;
  let up = sp.y || 0;
  if (sp.jt) { const q = (clock - sp.jt) / 0.55; if (q < 1) up += Math.sin(q * Math.PI) * h * 0.3; else sp.jt = 0; }
  if (sp.glad && clock - sp.glad < 1.8) up += Math.abs(Math.sin((clock - sp.glad) / 1.8 * Math.PI * 3)) * h * 0.42;   // 가고 싶던 곳에 온 친구: 크게 세 번
  else if (sp.hop && cheer) up += Math.abs(Math.sin(clock * 7 + sp.ph)) * h * 0.14;
  if (sp.wet && up < -h) return;
  if (sy - (h + up) * k > s.clip) return;
  setShade(s.d, false, s.fog);
  if (sp.glow) LT = 1; else if (sp.ev && LT < 0.72) LT = 0.72;      // 밤에도 사건 주인공은 잘 보이게
  const cut = sp.wet ? Math.min(s.clip, sy) : s.clip, clip = cut < sy - 0.6 / dpr || sp.wet;
  if (clip) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, cut); ctx.clip(); }
  ctx.save(); ctx.translate(sx, sy); ctx.scale(!!(def.flip && sp.x > 0) !== !!sp.f ? -k : k, k);
  if (def.sh && !sp.wet) shadow(w * def.sh * Math.max(0.4, 1 - up / h * 0.5));
  if (up) ctx.translate(0, -up);
  const rot = sp.sh && !sp.ev ? jiggle(sp) * (BIG[sp.k] ? 0.25 : 1) : sp.r;
  if (rot) { const c = -h * (sp.pv || 0); ctx.translate(0, c); ctx.rotate(rot); ctx.translate(0, -c); }
  drawImg(o, -w / 2, -h * 0.97, w, h, wpx);
  ctx.restore();
  if (sp.k === 'whale' && up < 0) {                    // 물에 잠긴 자리에 하얀 물거품
    ctx.fillStyle = col(C.foam, 0.75 * (1 - F));
    for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.ellipse(sx + i * wpx * 0.125, sy - wpx * 0.004, wpx * 0.085, wpx * (0.026 + 0.008 * Math.sin(clock * 3 + i)), 0, 0, 6.2832); ctx.fill(); }
  }
  if (clip) ctx.restore();
  if (TAP[sp.k] || sp.ev || ((LAND[sp.k] || BIG[sp.k]) && wpx > 36)) {
    const b = sp.box || (sp.box = {}); b.x = sx - wpx / 2; b.y = sy - (h * 0.97 + up) * k; b.w = wpx; b.h = h * k; b.at = clock;
    if (wpx > 28) hits.push(sp);
  }
  if (sp.ring) {
    const rw = Math.max(5, wpx * 0.045);   // 지금 누를 친구: 흰 테두리 + 주황
    ctx.beginPath(); ctx.arc(sx, sy - (h * 0.5 + up) * k, Math.max(wpx, h * k) * (0.58 + 0.06 * Math.sin(clock * 5)), 0, 6.2832);
    ctx.strokeStyle = '#ff8a00'; ctx.lineWidth = rw * 2.2; ctx.stroke(); ctx.strokeStyle = '#fff'; ctx.lineWidth = rw; ctx.stroke();
  }
}

// 하늘과 먼 산
const stars = Array.from({ length: 70 }, () => [rnd(), rnd() * 0.9, rnd() < 0.2 ? 2 : 1.2]);
// 하늘 물건(구름·열기구·새)은 깊이 z를 가짐: 기차가 앞으로 가면 z가 줄어 커지면서 화면 가장자리로 벌어짐
// 화면 위치 = 가운데 + wx/z, 높이 = 지평선 위 wy/z, 크기 ∝ 1/z (z=3일 때 원래 크기)
const SKY_K = 0.00009;        // 기차 1단위 갈 때 z가 줄어드는 양 (최고 속도에서 구름 하나가 20초쯤 걸려 지나감)
const SKY_FAR = 6;
const newCloud = (z) => ({ z, wx: (rnd() * 2 - 1) * z * 1.1, wy: 0.25 + rnd() * 0.55, s: 0.6 + rnd() * 0.6, v: rnd() < 0.6 ? 0 : 1, f: rnd() < 0.5 });
const clouds = Array.from({ length: 8 }, (_, i) => newCloud(1.2 + (SKY_FAR - 1.2) * (i + rnd() * 0.5) / 8));
const balloon = { z: 4, wx: -1.2, wy: 0.5 };
const bird = { z: 0, wx: 0, wy: 0, t: 0 };
const skyPt = (o) => [W / 2 + o.wx * W * 0.5 / o.z, HZ - o.wy * HZ / o.z];
const farFade = (z) => Math.min(1, (SKY_FAR - z) / 0.8); // 멀리서 생길 때 갑자기 튀어나오지 않게
const frac = x => x - Math.floor(x);
function layer(offPx, by, h, per, c, foot) {            // 산: 위는 제 색, 아래는 아지랑이 색(foot)으로 스며듦
  const g = ctx.createLinearGradient(0, by - h, 0, by), hi = c.map(v => Math.min(255, v * 1.07 + 5));
  g.addColorStop(0, `rgb(${hi.map(Math.round)})`); g.addColorStop(0.45, `rgb(${c.map(Math.round)})`); g.addColorStop(1, `rgb(${foot.map(Math.round)})`);
  ctx.fillStyle = g;
  ctx.beginPath();
  const shift = ((offPx % per) + per) % per;
  let x = -shift - per, idx = Math.floor(offPx / per) - 1;
  ctx.moveTo(x, VH); ctx.lineTo(x, by);
  for (; x < W + per; x += per, idx++) {
    const hh = h * (0.6 + 0.4 * frac(Math.sin(idx * 12.9898) * 43758.5));
    ctx.bezierCurveTo(x + per * 0.12, by - hh * 1.3, x + per * 0.88, by - hh * 1.3, x + per, by);
  }
  ctx.lineTo(x, VH); ctx.closePath(); ctx.fill();
}
// 먼 언덕 그림 두 겹. 동네가 바뀌면 그림이 천천히 바뀌고, 밤빛·아지랑이까지 입힌 한 장을 미리 만들어 둠 (색이 바뀔 때만 다시 만듦)
const hillOf = z => icy(z) ? 'snow' : z === 'autumn' ? 'fall' : z === 'dino' ? 'dino' : 'green';
const hillMix = { green: 0, fall: 0, dino: 0, snow: 0 }, HILL_CUT = 0.72;   // 그림 위쪽 72%만 땅 위로 나옴
const ridge = [0, 1].map(() => ({ c: null, key: '', at: -9 }));
let hillAt = 0;
function ridgeCv(n, far) {
  const o = ridge[n], q = k => Math.round(hillMix[k] * 20), dark = Math.round((1 - sky.light) * 20), key = [q('green'), q('fall'), q('dino'), q('snow'), dark, hazeKey, Math.round(wx.cloud * 8)].join();
  if (o.key === key || o.c && clock - o.at < 0.12) return o.c;
  if (!o.c) { o.c = document.createElement('canvas'); o.c.width = far ? 1000 : 1400; o.c.height = Math.round(o.c.width * 0.2); }
  const w = o.c.width, h = o.c.height, g = o.c.getContext('2d');
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, w, h);
  for (const k in HILLS) {
    const im = IMG[HILLS[k]], a = Math.min(1, hillMix[k] * 2); if (!im.ok || a < 0.02) continue;
    g.globalAlpha = a; g.drawImage(im.big, 0, 0, im.big.naturalWidth, im.big.naturalHeight * HILL_CUT, 0, h - w * im.ar * HILL_CUT, w, w * im.ar * HILL_CUT);
  }
  g.globalCompositeOperation = 'source-atop';
  const veil = (c, a) => { if (a > 0.01) { g.globalAlpha = a; g.fillStyle = `rgb(${c.map(Math.round)})`; g.fillRect(0, 0, w, h); } };
  veil([14, 22, 62], dark / 20 * 1.1); veil(sky.fog, wx.cloud * 0.16); if (far) veil(sky.far, 0.5);
  const foot = g.createLinearGradient(0, h * 0.35, 0, h), hz = haze.map(Math.round);      // 아래로 갈수록 먼 땅 색으로 스며듦
  foot.addColorStop(0, `rgba(${hz},0)`); foot.addColorStop(0.97, `rgb(${hz})`);
  g.globalAlpha = 1; g.fillStyle = foot; g.fillRect(0, 0, w, h);
  o.key = key; o.at = clock; return o.c;
}
function drawRidge(c, tw, off) {
  const th = tw * c.height / c.width, y = HZ + 5 - th;
  for (let n = Math.floor(off / tw), x = n * tw - off; x < W; n++, x += tw) {
    if (n & 1) { ctx.save(); ctx.translate(x + tw, y); ctx.scale(-1, 1); ctx.drawImage(c, 0, 0, tw + 0.7, th); ctx.restore(); }
    else ctx.drawImage(c, x, y, tw + 0.7, th);
  }
}
const sunGlow = (() => {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 192;
  const r = g.createRadialGradient(96, 96, 20, 96, 96, 96); r.addColorStop(0, 'rgba(255,240,170,.75)'); r.addColorStop(1, 'rgba(255,240,170,0)');
  g.fillStyle = r; g.fillRect(0, 0, 192, 192); return c;
})();
const pxOf = (o, w) => { const px = w * dpr * 0.9; let l = 1; while (l < 4 && o.lw[l] < px) l++; return l; };
function drawSky() {
  if (!skyGrad) {
    skyGrad = ctx.createLinearGradient(0, 0, 0, HZ);
    skyGrad.addColorStop(0, `rgb(${sky.top})`); skyGrad.addColorStop(1, `rgb(${sky.hz})`);
  }
  ctx.fillStyle = skyGrad; ctx.fillRect(0, 0, W, VH);
  const m = Math.min(W, VH);
  if (wx.star > 0.02) {
    ctx.globalAlpha = wx.star; ctx.fillStyle = 'rgba(255,255,240,.85)';
    for (const [x, y, r] of stars) ctx.fillRect(frac(x - skyX * 0.05) * W, y * HZ, r, r);
    const mo = IMG.rd_night, mw = m * 0.2;             // 달과 별 그림
    if (mo.ok) ctx.drawImage(mo.big, W * 0.2 - mw / 2, HZ * 0.34 - mw * mo.ar / 2, mw, mw * mo.ar);
    ctx.globalAlpha = 1;
  }
  const day = 1 - wx.star;
  if (day > 0.02) {
    const up = soft(Math.min(1, day * wx.sun * 1.05)), su = IMG[SUN];                       // 해: 흐린 날과 밤엔 언덕 뒤로 내려가 있음
    if (up > 0.02) {
      const sw = m * 0.18, sy = HZ * (0.33 + (1 - up) * 1.1);
      ctx.globalAlpha = up; ctx.drawImage(sunGlow, W * 0.8 - sw, sy - sw, sw * 2, sw * 2); ctx.globalAlpha = 1;
      if (su.ok) { ctx.save(); ctx.translate(W * 0.8, sy); ctx.rotate(Math.sin(clock * 0.5) * 0.1); ctx.drawImage(su.big, -sw / 2, -sw * su.ar / 2, sw, sw * su.ar); ctx.restore(); }
      else { ctx.fillStyle = '#ffe98a'; ctx.beginPath(); ctx.arc(W * 0.8, sy, m * 0.06, 0, 6.2832); ctx.fill(); }
    }
    const bow = IMG.rd_rainbow;
    if (wx.bow > 0.02 && bow.ok) {                     // 무지개: 양 끝은 산 뒤로 숨음
      const bw = HZ * 2.5 * (0.8 + 0.2 * wx.bow), bh = bw * bow.ar;
      ctx.globalAlpha = wx.bow * day; ctx.drawImage(bow.big, W * 0.36 - bw / 2, HZ + bh * 0.26 - bh, bw, bh);
    }
    const gray = wx.cloud * 34 | 0;
    // 먼 것부터 그림
    const items = clouds.map(c => [c.z, 0, c]);
    if (IMG.tn_balloon && IMG.tn_balloon.ok) items.push([balloon.z - 90, 1, balloon]);      // 열기구는 구름에 가리지 않게 맨 나중에
    if (bird.z > 0) items.push([bird.z, 2, bird]);
    items.sort((p, q) => q[0] - p[0]);
    for (const [, kind, o] of items) {
      const z = o.z, [x, y] = skyPt(o);
      ctx.globalAlpha = farFade(z) * day;
      if (kind === 0) {
        const r = m * 0.05 * o.s * 3 / z;
        const cl = IMG[CLOUDS[o.v]];
        if (cl.ok) {
          const cw = r * (o.v ? 3.4 : 4.4), ch = cw * cl.ar, l = pxOf(cl, cw), a = ctx.globalAlpha, q = Math.min(l, 3);
          if (x + cw < 0 || x - cw > W) continue;
          ctx.save(); ctx.translate(x, y); if (o.f) ctx.scale(-1, 1);
          ctx.drawImage(cl.lv[l], -cw / 2, -ch / 2, cw, ch);
          if (gray) { ctx.globalAlpha = a * gray / 200; ctx.drawImage(cl.blk[q] || (cl.blk[q] = bake(cl.lv[q], cl.lv[q].width, cl.lv[q].height, true)), -cw / 2, -ch / 2, cw, ch); }
          ctx.restore(); continue;
        }
        ctx.fillStyle = `rgba(${255 - gray},${255 - gray * 0.8 | 0},${255 - gray * 0.5 | 0},.92)`;
        ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.arc(x + r * 1.1, y + r * 0.2, r * 0.8, 0, 6.2832); ctx.arc(x - r * 1.1, y + r * 0.25, r * 0.7, 0, 6.2832); ctx.fill();
      } else if (kind === 1) {
        // 열기구: 살짝 오르내림
        const bl = IMG.tn_balloon, bw = m * 0.13 * 3 / z, yy = y + Math.sin(clock * 0.6) * m * 0.012 * 3 / z;
        ctx.drawImage(bl.mid, x - bw / 2, yy - bw * bl.ar / 2, bw, bw * bl.ar);
      } else {
        // 새: 날개 위·중간·아래 그림 3장을 번갈아 (위→중간→아래→중간)
        const ph = Math.floor(clock * 8) % 4, bd = IMG['tn_bird' + [1, 2, 3, 2][ph]];
        if (bd && bd.ok) {
          const ww = m * 0.075 * 3 / z, lift = [0, 0.5, 1, 0.5][ph] * ww * 0.05; // 날개를 내리칠 때 몸이 살짝 떠오름
          ctx.drawImage(bd.mid, x - ww / 2, y - lift - ww * bd.ar / 2, ww, ww * bd.ar);
        }
      }
    }
    ctx.globalAlpha = 1;
  }
  const rc = IMG.rd_rain;
  if (wx.cloud > 0.02 && rc.ok) {                      // 비·눈 오는 날 위쪽을 덮는 큰 구름
    const cw = Math.max(W * 0.3, HZ * 1.1), ch = cw * rc.ar, span = W + cw;
    ctx.globalAlpha = wx.cloud * 0.95;
    for (let i = 0; i < 5; i++) ctx.drawImage(rc.big, frac(i * 0.2 + clock * 0.004 - skyX * 0.04) * span - cw, -ch * (0.42 - (i % 2) * 0.16) - (1 - wx.cloud) * ch, cw, ch);
    ctx.globalAlpha = 1;
  }
  // 산 색: 앞으로 갈 동네 색으로 천천히 물듦 (공룡 나라는 갈색 산)
  const want = ZT[segs[Math.min(segs.length - 1, Math.floor(pos / SEG) + 25)].zone].m;
  for (let n = 0; n < 3; n++) mNear[n] += (want[n] - mNear[n]) * 0.02;
  const nc = mNear.map((v, n) => { const c = Math.min(255, v * sky.near[n] / DAY.near[n]); return c + (sky.near[n] - c) * wx.cover; });   // 눈이 쌓이면 산도 눈빛
  const fc = sky.far.map((v, n) => v + (nc[n] - sky.near[n]) * 0.25);
  haze = nc.map((v, n) => v * 0.62 + sky.fog[n] * 0.38);
  if (!hazeKey || Math.abs(clock - hazeAt) > 0.25) { hazeKey = `rgb(${haze.map(v => Math.round(v / 6) * 6)})`; hazeAt = clock; }
  const zn = hillOf(segs[Math.min(segs.length - 1, Math.floor(pos / SEG) + 25)].zone);
  if (!IMG[HILLS[zn]].ok) {                            // 그림이 아직 안 왔으면 도형 산
    layer(skyX * W * 0.25, HZ + 4, VH * 0.17, W * 0.62, fc, fc.map((v, n) => v * 0.5 + haze[n] * 0.5));
    layer(skyX * W * 0.5, HZ + 4, VH * 0.085, W * 0.34, nc, haze);
    return;
  }
  const step = ridge[0].c ? Math.min(0.1, clock - hillAt) * 1.6 : 1; hillAt = clock;
  for (const k in hillMix) hillMix[k] += ((k === zn ? 1 - wx.cover : 0) + (k === 'snow' ? wx.cover : 0) - hillMix[k]) * step;
  drawRidge(ridgeCv(0, true), Math.max(W * 0.58, VH * 0.9), skyX * W * 0.25 + W * 0.4);
  drawRidge(ridgeCv(1, false), Math.max(W * 0.4, VH * 0.62), skyX * W * 0.5);
  ctx.fillStyle = `rgb(${haze.map(Math.round)})`; ctx.fillRect(0, HZ + 4, W, VH - HZ);      // 언덕 밑은 먼 땅 색
}

function render() {
  const L = segs.length;
  const base = segs[Math.min(Math.floor(pos / SEG), L - 1)];
  const pct = Math.min(1, (pos - base.i * SEG) / SEG);
  const camY = CAM_H + base.p1.y + (base.p2.y - base.p1.y) * pct;
  inTunnel = base.tun || base.camTun; hits.length = 0;
  for (let n = 0; n < 3; n++) tunFC[n] = TUN_FAR[n] + (TUN_FOG[n] - TUN_FAR[n]) * tunMix;
  drawSky();
  let x = 0, dx = -base.curve * pct, maxy = VH, from = null;
  for (let n = 0; n < DRAW; n++) {
    const s = segs[base.i + n]; if (!s) break;
    project(s.p1, x, camY, pos);
    project(s.p2, x + dx, camY, pos);
    x += dx; dx += s.curve;
    s.n = n; s.d = Math.max(0, n - pct); s.fog = 1 - Math.exp(-((s.d / DRAW) ** 2) * FOG_D); s.clip = maxy;
    if (s.p2.cz <= NEAR || s.p2.sy >= s.p1.sy || s.p2.sy >= maxy) {
      if (s.p2.cz <= NEAR || s.p2.sy !== s.p1.sy || s.p1.sy > maxy) from = null;
      else if (!from) from = { sx: s.p1.sx, sy: s.p1.sy, ss: s.p1.ss, br: s.br, water: s.water };
      continue;
    }
    if (from) {                                        // 갈래·물가가 여기서 생기거나 끝나면 그것만 이 구간부터
      if ((from.br === null) !== (s.br === null)) from.br = s.br;
      if (!from.water !== !s.water) from.water = s.water;
    }
    drawSeg(s, maxy, from); from = null;
    maxy = s.p2.sy;
  }
  for (let n = DRAW - 1; n >= 0; n--) {
    const s = segs[base.i + n];
    if (s && s.tun) {                                  // 먼 벽은 아주 얇으니 두 구간씩 묶음
      const far = n >= 28, nx = segs[s.i + 1];
      if (!(far && n > 28 && s.i % 2 && segs[s.i - 1].tun)) drawTube(s, far && !(s.i % 2) && n + 1 < DRAW && nx && nx.tun ? nx : s);
    }
    if (!s || !n || s.p1.cz < NEAR * 3) continue;
    if (s.ring) drawRing(s);
    if (s.riv) drawRailing(s);
    for (const sp of s.spr) drawSprite(s, sp);
  }
  drawBeam();
  if (!inTunnel) { drawFlock(); drawBooms(); drawFall(); }
  drawMud(); drawHandEv(); drawFx(); drawGlass();
}
// 운전석(창틀·차양·앞머리·종·전구)은 캔버스가 아니라 #cab·#bell·#dash 요소. 여기선 칙마다 들썩이고, 굽은 길에 종이 흔들리고, 속도만큼 전구가 켜짐
const CABS = ['red', 'blue', 'green', 'pink'];
{ // 탈 때마다 기차 색이 바뀜. 놀이를 하고 다시 탄 기차는 그 색 그대로
  let i = -1; try { i = parseInt(localStorage.getItem('yj_trcol'), 10); } catch (e) { /* 저장 못 하는 곳 */ }
  i = i >= 0 ? (i + (FROM ? 0 : 1)) % CABS.length : 0;
  try { localStorage.setItem('yj_trcol', i); } catch (e) { /* 그대로 */ }
  document.documentElement.dataset.cab = CABS[i];
}
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const noseEl = document.querySelector('#cab .nose'), smks = [...document.querySelectorAll('#cab .smk')], bellEl = document.getElementById('bell'), clapEl = bellEl.querySelector('.clap');
const bulbs = [[], [], []]; document.querySelectorAll('.bulbs').forEach(g => [...g.children].forEach((b, i) => bulbs[i].push(b)));
let smkN = 0, bellA = 0, bellW = 0, bellS = '', bulbN = 0, bellV = 0;
// 칙! 굴뚝에서 연기 한 뭉치, 앞머리가 살짝 들썩
function puff(big) {
  if (calm || !noseEl.animate) return;
  const k = big ? 1.25 : 1, x = (Math.random() - 0.5) * 60;
  noseEl.animate([{ transform: 'none' }, { transform: `translateY(${-3 * k}px) scale(${1 + 0.012 * k})` }, { transform: 'none' }], { duration: 230, easing: 'ease-out' });
  smks[smkN++ % smks.length].animate([
    { transform: 'scale(.35)', opacity: 0.95 }, { transform: `translate(${x * 0.4}px,-30px) scale(${0.95 * k})`, opacity: 0.8, offset: 0.35 }, { transform: `translate(${x}px,-84px) scale(${1.75 * k})`, opacity: 0 }],
    { duration: big ? 1150 : 950, easing: 'cubic-bezier(.2,.6,.5,1)' });
}
function cabTick(dt) {
  const a0 = dt > 0 ? (v - bellV) / dt : 0; bellV = v;      // 굽은 길·출발·정차에 종이 기움
  const c = segs[Math.min(Math.floor(pos / SEG), segs.length - 1)], push = clamp((c ? c.curve : 0) * v * BELL_K, -5, 5) + (Math.abs(a0) > 1 && Math.abs(a0) < 1e5 ? Math.sign(a0) * 0.9 : 0);
  bellW += (-bellA * 42 - bellW * 1.5 + push) * dt; bellA += bellW * dt;
  const t = Math.abs(bellA) < 0.004 && Math.abs(bellW) < 0.02 ? '' : (bellA * 57.3).toFixed(1);
  if (t !== bellS) { bellS = t; bellEl.style.transform = t ? `rotate(${t}deg)` : ''; clapEl.setAttribute('transform', t ? `rotate(${(-bellA * 40).toFixed(1)} 50 26)` : ''); }
  const n = v < 5 ? 0 : Math.min(3, 1 + Math.floor(v / MAX_V * 2.9));
  if (n !== bulbN) { bulbN = n; bulbs.forEach((g, i) => g.forEach(b => b.classList.toggle('on', i < n))); }
}
const BELL_K = 0.0004;
let bellAt = 0;
bellEl.addEventListener('pointerdown', e => {
  e.preventDefault(); if (!running) return;
  const now = performance.now(); if (now - bellAt < 180) return; bellAt = now;
  bellW += (bellA > 0 ? -1 : 1) * 3.4; snd.bell(0.34, [988, 1319]); buzz(8);
});

// ---------- 4) 운전 ----------
let pos = STOP_SEG * SEG, v = 0, lever = 'up', locked = false, arriving = false;
let idle = 0, running = false, lastSegIdx = STOP_SEG;
let nextHint = 12, unlockAt = 0, cheerOff = Infinity;   // 다음 레버 안내 때, 레버 잠금 풀 때, 친구들 인사 끝낼 구간

// 하늘 물건 움직이기: 앞으로 가면 다가오고(z 감소), 굽은 길에선 옆으로 밀리고, 바람에 조금씩 흘러감
function moveSky(dt, step, dSky) {
  const dz = step * SKY_K;
  const side = (o) => { o.wx -= dSky * 0.24 * o.z; };   // 굽은 길: 화면에서 같은 만큼 옆으로
  const gone = (o, r) => { const [x, y] = skyPt(o); return o.z < 0.7 || x < -r || x > W + r || y < -r; };
  for (let i = 0; i < clouds.length; i++) {
    const c = clouds[i];
    c.z -= dz; c.wx += dt * 0.012 * c.z; side(c);
    if (gone(c, m0() * 0.2 * c.s * 3 / Math.max(c.z, 0.1))) clouds[i] = newCloud(SKY_FAR - rnd() * 0.3);
  }
  balloon.z -= dz * 0.8; balloon.wx += dt * 0.01 * balloon.z; side(balloon);
  if (gone(balloon, m0() * 0.4 * 3 / Math.max(balloon.z, 0.1))) Object.assign(balloon, { z: SKY_FAR - 0.2, wx: (rnd() * 2 - 1) * 4, wy: 0.4 + rnd() * 0.3 });
  // 새: 22초마다 왼쪽 앞쪽에서 나와 오른쪽으로 가로질러 날아감
  bird.t += dt;
  if (bird.z === 0 && bird.t > 15) Object.assign(bird, { z: 3.2, wx: -3.4, wy: 0.6, t: 0 });
  if (bird.z > 0) {
    bird.z = Math.max(0.9, bird.z - dz); side(bird);
    bird.wx += dt * 1.0 * bird.z / 3;            // 화면에서 7초쯤 걸려 가로지름
    bird.wy = 0.6 + 0.12 * Math.sin(bird.t * 0.45);
    if (gone(bird, m0() * 0.3 * 3 / bird.z)) { bird.z = 0; bird.t = 0; }
  }
}
const m0 = () => Math.min(W, VH);

function update(dt) {
  clock += dt; beam += ((headOn ? 1 : 0) - beam) * Math.min(1, dt * 9); tunMix += ((inTunnel ? 1 : 0) - tunMix) * Math.min(1, dt * 5);
  while (stopIdx < stops.length && stops[stopIdx].seg * SEG < pos - 1) stopIdx++;
  const st = stops[stopIdx], d = st ? st.seg * SEG - pos : Infinity;   // 다음 정차 자리(갈림길·역)까지 남은 거리
  if (st && !arriving && !locked && v > 0 && d < v * v / (2 * A_ST) + SEG * 6) startArrive(st);
  if (arriving) {
    const vt = Math.min(Math.sqrt(2 * A_ST * Math.max(d - 2, 0)), MAX_V * 0.6);
    v = v > vt ? Math.max(vt, v - A_ST * 2 * dt) : Math.min(vt, v + ACC * dt);
  } else if (lever === 'down') {
    const pow = clock < boost ? 1.25 : 1, top = MAX_V * pow * (evs.some(e => e.on && (e.k === 'tunnel' || !DO.includes(e.k))) ? 0.6 : 1);   // 구경할 때와 터널은 천천히
    v = v > top ? Math.max(top, v - BRAKE * 0.5 * dt) : Math.min(top, v + ACC * (pow > 1 ? 1.9 : 1) * dt);
  } else v = Math.max(0, v - BRAKE * dt);

  const step = v * dt;
  if (arriving && (step >= d || d < 3)) { pos = st.seg * SEG; v = 0; arrive(st); }
  else {
    const end = (segs.length - DRAW - 2) * SEG;        // 만들어 둔 길 끝은 넘지 않음
    pos += step;
    if (pos >= end) { pos = end; v = 0; }
  }
  const segIdx = Math.min(Math.floor(pos / SEG), segs.length - 1);
  const dSky = segs[segIdx].curve * (step / SEG) * 0.0016;
  skyX += dSky;
  moveSky(dt, step, dSky);
  wxTick(dt, segIdx); evTick(dt, segIdx); palTick(dt); fxTick(dt, step);

  // 터널 앞·나온 뒤 안내
  for (const t of tunnels) {
    if (lastSegIdx < t.a - 26 && segIdx >= t.a - 26) { cue('tunnel'); feel('oh', 1.6, 'yay'); nightAt = 0; say(600, 'tunnel_in', headOn ? null : 'light'); }
    if (lastSegIdx < t.b && segIdx >= t.b) say('tunnel_out');
  }
  lastSegIdx = segIdx;

  // 전조등: 밤이거나 터널 앞·안일 때만 (갈림길 화면에선 숨김)
  const need = (night && !evs.some(e => e.k === 'fire' && e.on)) || segs[segIdx].dark;
  if (!need && headOn) headOn = false;
  const showL = need && !fork.open;
  lightBtn.classList.toggle('show', showL);
  lightBtn.classList.toggle('blink', showL && !headOn);
  lightBtn.classList.toggle('on', headOn);

  // 갈림길에서 잠깐 잠근 레버 풀기
  if (locked && !arriving && clock >= unlockAt) unlock();
  // 멈춘 채 가만히 있으면 레버 힌트 (갈림길에서 아직 안 골랐으면 조각 고르기 안내가 먼저). 그래도 가만히 있으면 레버가 저절로 내려감
  const waiting = v === 0 && lever === 'up' && !locked && !(fork.open && !fork.pick) && !showNow();
  if (waiting) idle += dt; else { idle = 0; nextHint = 8; urged = false; }
  const more = pals.some(p => p.st === 'wait') ? 5 : 0;   // 아직 안 탄 친구가 있으면 태우는 것이 먼저
  leverEl.classList.toggle('hint', idle > HINT_IDLE + more);
  leverEl.classList.toggle('show', idle > HAND_IDLE + more);
  if (idle > URGE_IDLE + more && !urged) { urged = true; palHop(); if (!voice.busy) cryPal(pick(trip.pals)); }
  if (idle > nextHint && nextHint < 60 && !voice.busy) {
    say(pos > STOP_SEG * SEG + 1 ? 'lever_again' : pals.some(p => p.st === 'wait') && nextHint < 20 ? 'ride' : 'lever');
    nextHint = idle + 16;
  }
  if (idle > AUTO_GO) { letGo(); setLever('down'); }
  if (cheer && pos > cheerOff * SEG) cheer = false;
  forkTick(dt); askTick(dt);
}
function unlock() {                                     // 잠긴 동안 레버를 쥐고 있던 손은 없던 걸로 (다른 손가락으로 바로 당길 수 있게)
  locked = false; unlockAt = 0; leverEl.classList.remove('locked');
  if (grips.size) { letGo(); knobTo(lever === 'down' ? 1 : 0, true); }
}
function startArrive(st) {
  arriving = true; locked = true; unlockAt = Infinity;
  letGo();                                             // 레버를 쥔 채 도착해도 손을 놓은 걸로 침 (저절로 다시 출발하지 않게)
  setLever('up', true); leverEl.classList.add('locked');
  if (st.kind === 'station') { cue('arrive'); say(700, 'next_' + st.st); }
  else if (st.kind === 'event') evStart(st.e);
  else say('stop');
}
function arrive(st) {
  stopIdx++; arriving = false; v = 0;
  snd.hiss();
  if (st.kind === 'fork') { unlockAt = clock + 3; openFork(st.fi); }   // 화면이 열리자마자 레버가 당겨지지 않게 3초 잠금
  else if (st.kind === 'event') { unlockAt = SHOW[st.e.k] && st.e.k !== 'march' ? clock + 2.5 : Infinity; st.e.wait = true; }   // 사건이 풀리면 잠금도 풀림. 구경은 보다가 언제든 떠날 수 있음
  else { unlockAt = Infinity; arriveStation(st.st); }                  // 역에선 다음 여행을 고를 때까지 잠금
}
// 출발역 정차 자리로 되돌리기
function restart() {
  pos = STOP_SEG * SEG; v = 0; arriving = false; locked = false; unlockAt = 0; headOn = false; beam = tunMix = 0; inTunnel = false;
  idle = 0; nextHint = 8; urged = false; boost = 0; booms.length = 0; lastSegIdx = STOP_SEG; cheer = false; cheerOff = Infinity;
  letGo(); leverEl.classList.remove('locked'); setLever('up', true);
  setWx('sunny', true); flock.on = false; fx.length = 0; tossed.length = 0; glass.length = 0; glassT = 0; wipe.t = 0; rubs.clear(); soon = null; fastT = 0; fastSaid = false;
  palReset(); findLost();
}
function reset(test) {
  closeFork(true); hideAsk(); ask.tok++; fadeEl.classList.remove('on'); say();
  buildTrip('home', 1, !test, test); restart();
}

// ---------- 5) 소리·목소리 (Web Audio 효과음 + 녹음 대사) ----------
const snd = (() => {
  let ac = null, out = null, fx = null, noise = null, rumbleG = null, hornCur = null;
  const HORNV = 0.42;
  function effectLevel() {
    try {
      const v = localStorage.getItem('yj_fxvol');
      return v === '.32' || v === '.6' ? +v : 1;
    } catch { return 1; }
  }
  // 마을에서 기차를 잠시 멈춘 채 부모님이 소리를 바꾼 경우에도 바로 따라가요.
  addEventListener('storage', e => {
    if (!fx || e.key !== null && e.key !== 'yj_fxvol') return;
    const g = fx.gain, t = ac.currentTime; g.cancelScheduledValues(t);
    if (ac.state === 'running') g.setTargetAtTime(effectLevel(), t, .015); else g.value = effectLevel();
  });
  let muted = (() => { try { return localStorage.getItem('yj_sound') === '0'; } catch (e) { return false; } })();
  const CRYV = { bear: 1.06, cat: 1.22, chick: .75, cow: 1.12, crab: .85, deer: 1.24, dolphin: 1.22, duck: 1.06, elephant: 1.26, fish: 1.06, fox: 1.12, lion: .75, monkey: .79, octo: 1.33, panda: .42, penguin: 1.12, pig: 1.06, puppy: .88, rabbit: 1, raccoon: 1.18, shark: 1.33, sheep: .84, squirrel: .82, tiger: .94, turtle: 1.33, whale: 1.32 };
  // 기차 전용 잔잔한 배경음악(이미 캐시된 music/*.mp3 활용) + 날씨 환경음(world/sfx/rain.mp3, crickets.mp3)
  const BGM_SONGS = ['picnic', 'hopscotch', 'sunshine'];
  let bgmEl = null, bgmIdx = Math.floor(Math.random() * BGM_SONGS.length), bgmCurV = 0;
  const musicOn = () => { try { return localStorage.getItem('yj_music') !== '0'; } catch (e) { return true; } };
  const bgmBase = () => { try { const v = parseFloat(localStorage.getItem('yj_bgmvol')); return isFinite(v) ? Math.max(0.04, Math.min(0.30, v * 0.72)) : 0.095; } catch (e) { return 0.095; } };
  function bgmStart() {
    if (muted || !musicOn() || document.hidden || !running) return;
    if (!bgmEl) {
      bgmEl = new Audio(); bgmEl.preload = 'auto'; bgmEl.volume = 0;
      bgmEl.src = ROOT_PREFIX + 'music/' + BGM_SONGS[bgmIdx] + '.mp3';
      bgmEl.addEventListener('ended', () => {
        bgmIdx = (bgmIdx + 1) % BGM_SONGS.length;
        bgmEl.src = ROOT_PREFIX + 'music/' + BGM_SONGS[bgmIdx] + '.mp3';
        if (!muted && musicOn() && !document.hidden && running) bgmEl.play().catch(() => {});
      });
    }
    if (bgmEl.paused) bgmEl.play().catch(() => {});
  }
  function bgmStop() { if (bgmEl) { bgmEl.pause(); bgmEl.volume = 0; bgmCurV = 0; } }
  function bgmTick(dt, dk, inTun) {
    if (!bgmEl || muted || !musicOn() || document.hidden || !running) { if (bgmEl && !bgmEl.paused) bgmStop(); return; }
    if (bgmEl.paused) bgmEl.play().catch(() => {});
    const target = bgmBase() * (dk < 1 ? 0.38 : 1) * (inTun ? 0.72 : 1);
    bgmCurV += (target - bgmCurV) * Math.min(1, dt * (target < bgmCurV ? 6 : 2.2));
    try { bgmEl.volume = Math.max(0, Math.min(1, bgmCurV)); } catch (e) {}
  }
  // 날씨 환경음(비/밤) 루프
  const ambBufs = {}, ambLoad = {};
  let ambKey = '', ambNode = null, ambG = null;
  function loadAmb(k) {
    if (ambBufs[k] || ambLoad[k] || !ac) return;
    ambLoad[k] = fetch(ROOT_PREFIX + 'world/sfx/' + k + '.mp3').then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer(); })
      .then(b => new Promise((ok, no) => { const p = ac.decodeAudioData(b, ok, no); if (p && p.catch) p.catch(no); }))
      .then(d => { delete ambLoad[k]; if (d) ambBufs[k] = d; }).catch(() => { delete ambLoad[k]; });
  }
  function ambStop() {
    ambKey = '';
    if (ambNode) {
      const s = ambNode, g = ambG; ambNode = null; ambG = null;
      try {
        if (g && ac && ac.state === 'running') { const t = ac.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.setTargetAtTime(0.0001, t, 0.08); s.stop(t + 0.35); }
        else s.stop();
      } catch (e) {}
    }
  }
  function wxAmb(w, dk) {
    if (!ac || muted || document.hidden || !running) { if (ambNode) ambStop(); return; }
    const want = w === 'rain' ? 'rain' : w === 'night' ? 'crickets' : '';
    if (!want) { if (ambNode) ambStop(); return; }
    if (!ambBufs[want]) { loadAmb(want); return; }
    if (ambKey !== want || !ambNode) {
      ambStop(); ambKey = want;
      const s = ac.createBufferSource(), g = ac.createGain();
      s.buffer = ambBufs[want]; s.loop = true; g.gain.value = 0.0001;
      s.connect(g); g.connect(fx); s.start();
      s.onended = () => { try { g.disconnect(); } catch (e) {} };
      ambNode = s; ambG = g;
    }
    const target = (want === 'rain' ? 0.19 : 0.13) * dk;
    ambG.gain.setTargetAtTime(target, ac.currentTime, 0.25);
  }
  function init() {
    if (ac) { if (ac.state === 'suspended' && !document.hidden) ac.resume && ac.resume().catch(() => {}); bgmStart(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { ac = new AC(); } catch (e) { return; }
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -9; comp.knee.value = 8; comp.ratio.value = 8; comp.attack.value = 0.003; comp.release.value = 0.16;
    const end = ac.createGain(); end.gain.value = 0.86;
    out = ac.createGain(); out.gain.value = muted ? 0 : 0.9;
    fx = ac.createGain(); fx.gain.value = effectLevel(); fx.connect(out);
    out.connect(comp); comp.connect(end); end.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource(); src.buffer = noise; src.loop = true;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 270;   // 태블릿 스피커에서도 진동감이 들리게 270Hz까지 배음 확보
    rumbleG = ac.createGain(); rumbleG.gain.value = 0;
    src.connect(lp); lp.connect(rumbleG); rumbleG.connect(fx); src.start();
    bgmStart();
  }
  function env(g, t, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }
  function burst(freq, q, type, peak, dec, off) {
    if (!ac || muted || document.hidden) return; const t = ac.currentTime + (off || 0);
    const s = ac.createBufferSource(); s.buffer = noise; s.loop = true;
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ac.createGain(); env(g, t, 0.01, peak, dec);
    s.connect(f); f.connect(g); g.connect(fx);
    s.onended = () => { try { f.disconnect(); g.disconnect(); } catch (e) {} };
    s.start(t, Math.random() * 0.5); s.stop(t + dec + 0.08);
  }
  function tone(freq, type, peak, dec, off) {
    if (!ac || muted || document.hidden) return; const t = ac.currentTime + (off || 0);
    const o = ac.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = ac.createGain(); env(g, t, 0.006, peak, dec);
    o.connect(g); g.connect(fx);
    o.onended = () => { try { g.disconnect(); } catch (e) {} };
    o.start(t); o.stop(t + dec + 0.05);
  }
  // 미끄러지는 소리: f0에서 f1로. lp를 주면 뭉툭하게
  function glide(type, f0, f1, peak, dec, off, lp) {
    if (!ac || muted || document.hidden) return; const t = ac.currentTime + (off || 0);
    const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dec);
    const g = ac.createGain(); env(g, t, 0.02, peak, dec);
    let fl = null;
    if (lp) { fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; o.connect(fl); fl.connect(g); } else o.connect(g);
    g.connect(fx);
    o.onended = () => { try { if (fl) fl.disconnect(); g.disconnect(); } catch (e) {} };
    o.start(t); o.stop(t + dec + 0.08);
  }
  // 진짜 동물 소리(앱과 같이 쓰는 sfx/cry_<이름>.mp3): 한 번 받으면 풀어서 기억. 같은 동물이 다시 울면 앞의 소리는 그침
  const REAL = ['cow', 'duck', 'whale', 'fish', 'deer', 'rabbit', 'puppy', 'tiger', 'raccoon', 'penguin'], reals = {}, now = {};
  for (const g of GUEST) if (!REAL.includes(g) && !['giraffe', 'koala', 'yuju'].includes(g)) REAL.push(g);   // 기린·코알라·유주는 녹음이 없어 뾱뾱
  const SFX = location.pathname.includes('/train/') ? '../sfx/' : 'sfx/';
  function real(id) {
    return reals[id] || (reals[id] = fetch(SFX + 'cry_' + id + '.mp3').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(b => new Promise((ok, no) => { const p = ac.decodeAudioData(b, ok, no); if (p && p.catch) p.catch(no); }))
      .catch(() => { delete reals[id]; return null; }));
  }
  function animal(id) {
    if (!REAL.includes(id)) return null;
    if (!ac || muted || document.hidden) return Promise.resolve();
    hush(id); const t0 = performance.now(), my = now[id] = {};
    let waitT = 0;
    return Promise.race([real(id), new Promise(ok => { waitT = setTimeout(ok, 900); })]).then(b => {   // 늦게 오는 소리는 기다리지도 내지도 않음
      clearTimeout(waitT);
      if (!b || muted || document.hidden || now[id] !== my || performance.now() - t0 > 900) return;
      const g = my.g = ac.createGain(); g.gain.value = CRYV[id] || 1;
      const s = my.s = ac.createBufferSource(); s.buffer = b; s.connect(g); g.connect(fx); s.start();
      return new Promise(done => {
        let endT = 0;
        const fin = () => { clearTimeout(endT); try { g.disconnect(); } catch (e) {} done(); };
        s.onended = fin; endT = setTimeout(fin, b.duration * 1000 + 500);
      });
    });
  }
  function hush(id) {
    const q = now[id]; delete now[id];
    if (q && q.s) try {
      if (q.g && ac && ac.state === 'running') { const t = ac.currentTime; q.g.gain.cancelScheduledValues(t); q.g.gain.setValueAtTime(q.g.gain.value, t); q.g.gain.setTargetAtTime(0, t, 0.025); q.s.stop(t + 0.09); }
      else q.s.stop();
    } catch (e) { /* 이미 끝남 */ }
  }
  function hushAll() { Object.keys(now).forEach(hush); for (const p of [...trLive]) cut(p, 0.02); hornCur = null; }
  // 진짜 옛날 증기 기차 소리(sfx/tr_*.mp3). 아직 못 받았거나 못 읽으면 아래 만든 소리가 대신함
  const TR = ['chik1', 'chik2', 'chik3', 'chik4', 'pok1', 'pok2', 'pok3', 'pok4', 'clack1', 'clack2', 'clack3', 'clack4', 'toot', 'whistle', 'hiss', 'bell'];
  const trs = {}, trLive = new Set();
  let trG = null, chuffLast = 0, clackN = 0;   // chik=김 빠지는 칙, pok=굴뚝이 울리는 폭
  function loadTrain() {
    if (!ac) return;
    for (const n of TR) if (!trs[n]) {
      const o = trs[n] = { b: null };
      fetch(SFX + 'tr_' + n + '.mp3').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(b => new Promise((ok, no) => { const p = ac.decodeAudioData(b, ok, no); if (p && p.catch) p.catch(no); }))
        .then(b => { o.b = b; }).catch(() => { delete trs[n]; });
    }
  }
  // off초 뒤에 냄. len을 주면 그만큼만 내고 짧게 잦아듦
  function smp(n, vol, off = 0, len = 0) {
    const b = trs[n] && trs[n].b; if (!b || !ac) return null;
    if (!trG) {
      // 증기와 역 종의 높은 쇳소리만 살짝 누른다. 안내와 동물 울음은 원래 통로로 간다.
      const shelf = ac.createBiquadFilter();
      shelf.type = 'highshelf'; shelf.frequency.value = 3400; shelf.gain.value = -4;
      trG = ac.createGain(); trG.connect(shelf); shelf.connect(fx);
    }
    const t = ac.currentTime + off, s = ac.createBufferSource(), g = ac.createGain(), p = { s, g };
    s.buffer = b; g.gain.value = vol;
    if (len && len < b.duration) { g.gain.setValueAtTime(vol, t + Math.max(0, len - 0.06)); g.gain.linearRampToValueAtTime(0, t + len); }
    s.connect(g); g.connect(trG); trLive.add(p);
    s.onended = () => { trLive.delete(p); try { g.disconnect(); } catch (e) {} };
    s.start(t); if (len && len < b.duration) s.stop(t + len + 0.02);
    return p;
  }
  function cut(p, sec) {
    if (!p || !trLive.has(p)) return;
    try { const t = ac.currentTime; p.g.gain.cancelScheduledValues(t); p.g.gain.setValueAtTime(p.g.gain.value, t); p.g.gain.linearRampToValueAtTime(0, t + sec); p.s.stop(t + sec + 0.02); } catch (e) { /* 이미 끝남 */ }
  }
  const quiet = () => !ac || muted || document.hidden;
  // 동물·물건 소리
  const cry = {
    moo() { animal('cow'); },
    quack() { animal('duck'); },
    // 친구 울음. 다 울면(못 냈으면 바로) 끝나는 약속을 돌려줌. 기린은 녹음이 없어 뾱뾱
    friend(who) {
      const p = animal(who); if (p) return p;
      glide('triangle', 720, 1080, 0.22, 0.11); glide('triangle', 864, 1296, 0.22, 0.14, 0.14); return new Promise(ok => setTimeout(ok, 400));
    },
    hush,
    roar() { glide('sawtooth', 145, 88, 0.28, 0.58, 0, 560); glide('triangle', 290, 176, 0.12, 0.48, 0.02, 700); burst(340, 1, 'lowpass', 0.24, 0.48); },
    eruption() { burst(240, 0.7, 'lowpass', 0.42, 0.85); burst(680, 0.9, 'bandpass', 0.24, 0.55, 0.08); glide('triangle', 170, 82, 0.24, 0.65, 0, 480); glide('sine', 240, 115, 0.16, 0.55, 0.05); },
    boing() { glide('sine', 240, 620, 0.3, 0.18); glide('sine', 560, 380, 0.2, 0.2, 0.16); },
    plop() { animal('fish'); },
    spout() { burst(1500, 0.8, 'bandpass', 0.24, 0.78); glide('sine', 300, 540, 0.16, 0.48); animal('whale'); },
    leaves() { burst(1750, 0.9, 'bandpass', 0.22, 0.15); burst(1350, 0.9, 'bandpass', 0.18, 0.16, 0.09); },
    roll() { for (let i = 0; i < 5; i++) burst(280, 1, 'lowpass', 0.34, 0.12, i * 0.15); },
    chirp() { for (const o of [0, 0.12, 0.3, 0.42]) glide('sine', 1950, 2650, 0.09, 0.07, o); },
    pop() { glide('sine', 380, 900, 0.28, 0.1); },
    splat() { burst(420, 0.8, 'lowpass', 0.48, 0.14); glide('sine', 260, 120, 0.22, 0.12); },     // 철퍽
    wipe() { burst(1650, 0.8, 'bandpass', 0.13, 0.12); },                                         // 쓱
    squeak() { glide('sine', 850, 1550, 0.14, 0.1); },                                            // 뽀득
    tada() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 'triangle', 0.2, 0.22, i * 0.09)); },
  };
  return {
    init, cry, hushAll, bgmStart, bgmStop, bgmTick, wxAmb, ambStop, loadCries() { if (ac) { loadTrain(); REAL.forEach(real); } },
    get on() { return !!ac && !muted; },
    get muted() { return muted; },
    mute(m) {
      muted = m; if (m) { hushAll(); bgmStop(); ambStop(); } else bgmStart();
      if (out && ac) {
        const t = ac.currentTime; out.gain.cancelScheduledValues(t);
        if (ac.state === 'running') { out.gain.setValueAtTime(out.gain.value, t); out.gain.setTargetAtTime(m ? 0 : 0.9, t, 0.02); }
        else out.gain.value = m ? 0 : 0.9;
      }
    },
    get ctx() { return ac; }, get out() { return out; },
    // 말할 땐 기차 소리를 줄임
    duck(k) { if (trG) trG.gain.setTargetAtTime(k, ac.currentTime, 0.09); },
    // beat 0~3 = 칙·칙·폭·폭. gap = 다음 박까지 몇 초: 빠를수록 꼬리를 짧게 끊어 뭉치지 않게. 같은 소리가 이어 나오지 않게
    chuff(vol, beat, gap = 1) {
      if (quiet()) return; const accent = beat % 2 === 0;
      let i = 1 + Math.floor(Math.random() * 3); if (i >= chuffLast) i++;
      if (smp((beat < 2 ? 'chik' : 'pok') + i, vol * [0.84, 0.64, 1.38, 1.14][beat], 0, gap * 1.4)) { chuffLast = i; return; }
      const j = 0.92 + Math.random() * 0.16; burst((accent ? 520 : 650) * j, 0.9, 'bandpass', vol * 0.4, accent ? 0.2 : 0.13);
    },
    boom() { burst(520, 0.9, 'bandpass', 0.3, 0.2); },   // 불꽃 펑
    // 선로 이음새: 덜컹
    clack(sp = 0.5) {
      if (quiet()) return;
      const gap = 0.17 - 0.07 * Math.min(1, sp), i = 1 + clackN++ % 4;
      if (smp('clack' + i, 0.24)) { smp('clack' + (1 + clackN % 4), 0.17, gap); return; }
      const j = 0.93 + Math.random() * 0.14; burst(1800 * j, 1.3, 'bandpass', 0.09, 0.05); burst(2100 * j, 1.3, 'bandpass', 0.075, 0.05, 0.09);
    },
    // 기적: 톡 치면 「뿌!」, 꾹 누르고 있으면 「뿌우우—」(손을 떼면 잦아듦)
    toot(vol = 0.3) { if (!quiet() && !smp('toot', vol)) tone(880, 'sine', 0.3, 0.58); },
    hornOff() { if (hornCur && hornCur.w) { cut(hornCur.w, 0.18); hornCur.w = null; } },
    horn(hold) {
      if (quiet()) return; const t = ac.currentTime;
      if (hornCur && hornCur.a) { cut(hornCur.a, 0.04); cut(hornCur.w, 0.04); hornCur = null; }
      const a = smp('toot', HORNV);
      if (a) { hornCur = { a, w: hold ? smp('whistle', HORNV * 0.9, 0.5) : null }; return; }
      if (hornCur) {   // 연타 시 이전 기적을 부드럽게 끊어 컴프레서 펌핑 방지
        try { const prev = hornCur; prev.g.gain.cancelScheduledValues(t); prev.g.gain.setValueAtTime(prev.g.gain.value, t); prev.g.gain.setTargetAtTime(0.0001, t, 0.015); prev.os.forEach(o => o.stop(t + 0.06)); } catch (e) {}
        hornCur = null;
      }
      const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.28, t + 0.04);
      g.gain.setValueAtTime(0.28, t + 0.42); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.62);
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 980; lp.connect(g); g.connect(fx);
      const os = [];
      for (const f of [330, 415]) {
        const o = ac.createOscillator(); o.type = 'sawtooth';
        o.frequency.setValueAtTime(f * 0.96, t); o.frequency.linearRampToValueAtTime(f, t + 0.06);
        o.connect(lp); os.push(o); o.start(t); o.stop(t + 0.66);
      }
      const cur = hornCur = { g, os };
      if (os[0]) os[0].onended = () => { if (hornCur === cur) hornCur = null; try { lp.disconnect(); g.disconnect(); } catch (e) {} };
    },
    chime(notes) { notes.forEach((f, i) => tone(f, 'sine', 0.30, 0.58, i * 0.25)); },
    clunk(k = 1) { burst(680, 1, 'lowpass', 0.36 * k, 0.06); tone(110, 'sine', 0.24 * k, 0.12); tone(220, 'triangle', 0.16 * k, 0.09); tone(330, 'sine', 0.08 * k, 0.06); },
    click() { tone(1320, 'triangle', 0.14, 0.055); },
    hiss() { if (!quiet() && !smp('hiss', 0.18)) burst(1350, 0.7, 'bandpass', 0.15, 0.65); },
    bell(vol, notes) { if (!quiet() && !smp('bell', vol)) notes.forEach((f, i) => tone(f, 'sine', 0.30, 0.58, i * 0.25)); },
    snap() { burst(1700, 1.8, 'bandpass', 0.32, 0.05); tone(900, 'triangle', 0.12, 0.04); burst(500, 1, 'lowpass', 0.28, 0.08, 0.05); },   // 선로 조각 찰칵
    rumble(level) { if (rumbleG && ac) rumbleG.gain.setTargetAtTime(muted || document.hidden ? 0 : level, ac.currentTime, 0.15); },
    suspend() { bgmStop(); ambStop(); ac && ac.suspend && ac.suspend().catch(() => {}); },
    resume() { ac && ac.resume && !document.hidden && ac.resume().catch(() => {}); if (!document.hidden && running) bgmStart(); },
  };
})();
// 안내 소리(종·기적) — 말은 아래 목소리가 맡음
function cue(kind) {
  if (kind === 'depart') { snd.bell(0.3, [784, 988, 1175]); chuffPh = 0.6; chuffN = 0; }   // 댕댕— 하고 칙부터
  else if (kind === 'arrive') snd.bell(0.27, [1175, 932]);
  else if (kind === 'tunnel') snd.toot(0.22);
}
// 녹음 대사: voice_lines.json(키→글)의 글을 FNV-1a로 바꾼 이름의 mp3를 차례로 들려줌. 숫자는 쉼(ms)
const voice = (() => {
  const BASES = location.pathname.includes('/train/') ? ['../voice/', 'voice/'] : ['voice/', '../voice/'];
  let lines = null, base = null, gen = 0, busy = false, left = [], cur = null, curG = null, curFin = null, curKey = '', curP = null, vg = null, crying = '', run = null;
  const bytes = {}, loading = {}, opening = {}, buf = new Map();
  const voiceRate = () => { try { const r = localStorage.getItem('yj_rate'); return r === '.8' ? 0.95 : r === '1' ? 1.25 : 1.1; } catch (e) { return 1.1; } };
  const voiceMix = b => {
    const x = b.getChannelData(0), n = 512, e = []; let m = 0;
    for (let i = 0; i + n <= x.length; i += n) { let s = 0; for (let j = 0; j < n; j += 2) s += x[i + j] * x[i + j]; s = Math.sqrt(s * 2 / n); e.push(s); if (s > m) m = s; }
    let a = 0, c = 0; for (const v of e) if (v > m * 0.12) { a += v * v; c++; }
    // 앞에 긴 정적이 있는 대사도 레버를 당기면 곧바로 대답하게. 작은 첫 자음은 남긴다.
    const first = e.findIndex(v => v >= Math.min(.01, m * .09)) * n / b.sampleRate;
    return { offset: first >= .25 ? first - .15 : 0, level: c ? Math.max(0.42, Math.min(1.8, 0.15 / Math.sqrt(a / c))) : 1 };
  };
  const fnv = s => {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, '0');
  };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const get = u => fetch(u, window.AbortSignal && AbortSignal.timeout ? { signal: AbortSignal.timeout(20000) } : undefined);   // 받다 멈추면 20초 뒤 그만두고 다음에 다시
  // 친구 태우기 말: 앱의 다른 놀이에서 이미 녹음해 둔 것을 그대로 씀 (voice_lines.json은 그대로 둠)
  const MORE = { ride: '기차에 태워 줘요!', play: '같이 놀자!', wow: '와, 멋져요!', off: '친구를 톡 눌러서 내려 줘요!', quack: '꽥꽥!', bye: '안녕!',
    wipe: '쓱쓱 문질러서 닦아 줘요!', wipe_more: '조금만 더 쓱쓱!', wipe_ok: '뽀득! 깨끗해졌다!', duck_go: '앗, 오리 가족이 기찻길을 건너요! 오리를 톡 눌러서 건너게 도와줘요!', on_rabbit: '토끼가 탔어요!', on_puppy: '강아지가 탔어요!',
    on_tiger: '호랑이가 탔어요!', on_giraffe: '기린이 탔어요!', on_raccoon: '라쿤이 탔어요!', on_penguin: '펭귄이 탔어요!',
  n_hide: '어디 숨었을까요?', n_rub: '쓱쓱 문질러요!', n_leaf_frog: '개구리가 자고 있었네!', n_leaf_hedgehog: '고슴도치가 자고 있었네!', n_leaf_snail: '달팽이가 자고 있었네!', n_slept: '잘 잤다! 비켜 줄게!',
  n_ice: '꽁꽁! 쓱쓱 문질러요!', n_ice_ok: '스르르 녹았네!', n_frog: '개구리다!', n_gift: '선물이에요!', n_wow: '우와!', n_snow: '하얀 눈이다!', n_snowman: '눈사람이다!',
  n_cloud: '구름', n_rainbow: '무지개가 떴어요!', n_feed: '배고픈가 봐! 뭘 줄까?', n_yum: '냠냠, 맛있어요!', n_cold: '으악, 차가워!', n_thanks: '고마워!', n_bal: '와, 풍선이에요!' };
  for (const g of GUEST) if (TOWN[g]) MORE['on_' + g] = TOWN[g] + ' 탔어요!';
  lines = MORE;
  const ready = new Promise(done => {                  // 못 받으면 여러 번 다시, 내내 안 되면 뒤에서 천천히 계속
    (async () => {
      for (let n = 1;; n++) {
        try { const r = await get('voice_lines.json'); if (r.ok) { lines = Object.assign({}, MORE, await r.json()); done(); return; } } catch (e) { /* 다시 */ }
        if (n === 8) done();
        await sleep(n < 8 ? 700 * n : 20000);
      }
    })();
  });
  function getBytes(key) {
    if (bytes[key]) return Promise.resolve(bytes[key]);
    if (loading[key]) return loading[key];
    const p = (async () => {
      const [k, who] = key.split(':');                  // 'ride:rabbit' = 토끼 목소리(f1). 없으면 load가 안내 목소리(g5)로
      if (!MORE[k]) await ready;
      const text = lines[k]; if (!text) throw new Error('no line: ' + key);
      const name = who ? 'f1/' + fnv(who + '|' + text) : 'g5/' + fnv(text);
      for (const b of base ? [base, ...BASES.filter(x => x !== base)] : BASES) {
        try {
          const r = await get(b + name + '.mp3');
          if (r.ok) { const ab = await r.arrayBuffer(); base = b; bytes[key] = ab; return ab; }
        } catch (e) { /* 다음 자리에서 찾음 */ }
      }
      throw new Error('no file: ' + key);
    })();
    loading[key] = p;
    p.then(() => { delete loading[key]; }, () => { delete loading[key]; });
    return p;
  }
  function decode(ab) {
    const ac = snd.ctx; if (!ac) return Promise.resolve(null);
    return new Promise(res => {
      try { const p = ac.decodeAudioData(ab.slice(0), res, () => res(null)); if (p && p.catch) p.catch(() => res(null)); }
      catch (e) { res(null); }
    });
  }
  async function getBuf(key) {   // 풀어 둔 소리는 16개까지만 기억
    if (buf.has(key)) { const b = buf.get(key); buf.delete(key); buf.set(key, b); return b; }
    if (!opening[key]) opening[key] = getBytes(key).then(decode).then(b => {
      if (b) { buf.set(key, b); if (buf.size > 16) buf.delete(buf.keys().next().value); }
      return b;
    }).finally(() => { delete opening[key]; });
    return opening[key];
  }
  function stop() {
    run = null; curKey = ''; curP = null;
    if (crying) { snd.cry.hush(crying); crying = ''; }
    let fading = false;
    if (cur) {
      try {
        if (curG && snd.ctx && snd.ctx.state === 'running') {
          const t = snd.ctx.currentTime, g = curG.gain, v = g.value;
          g.cancelScheduledValues(t); g.setValueAtTime(v, t); g.linearRampToValueAtTime(0, t + .035);
          cur.stop(t + .04); fading = true;
        }
        else cur.stop();
      } catch (e) { /* 이미 끝남 */ }
    }
    // 잦아드는 도중에 연결을 끊지 않고 onended에서 정리한다.
    const f = curFin; cur = null; curG = null; curFin = null; if (f && !fading) f();
  }
  function play(b) {
    const ac = snd.ctx;
    return new Promise(res => {
      if (!ac || !snd.out || document.hidden) { res(); return; }
      if (!vg) { vg = ac.createGain(); vg.gain.value = 1; vg.connect(snd.out); }
      const rate = voiceRate(), { level: lv, offset } = voiceMix(b), t0 = ac.currentTime;
      const g = ac.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(lv, t0 + 0.01);
      const src = ac.createBufferSource(); src.buffer = b; src.playbackRate.value = rate; src.connect(g); g.connect(vg);
      let done = false, tm = 0;
      const fin = () => {
        if (done) return; done = true; clearTimeout(tm);
        try { src.disconnect(); g.disconnect(); } catch (e) { /* 이미 끊김 */ }
        if (cur === src) { cur = null; curG = null; curFin = null; }
        res();
      };
      const dur = (b.duration - offset) / rate, end = t0 + dur;
      if (dur > .04) { g.gain.setValueAtTime(lv, end - .012); g.gain.linearRampToValueAtTime(0, end); }
      let seen = -1, still = 0;
      const guard = () => {                // onended가 안 오거나 소리가 멈춰 버린 폰 대비
        if (done) return;
        if (document.hidden) { document.addEventListener('visibilitychange', guard, { once: true }); return; }   // 안 보이는 동안은 소리도 멈춰 있음
        still = ac.currentTime !== seen ? 0 : still + 1; seen = ac.currentTime;
        if (ac.currentTime > end + 0.5 || still > 5) fin(); else tm = setTimeout(guard, 500);
      };
      src.onended = fin; cur = src; curG = g; curFin = fin;
      tm = setTimeout(guard, dur * 1000 + 600);
      src.start(t0, offset);
    });
  }
  function tell(key, b) {   // 한 마디. '토끼가 탔어요!'는 이어서 토끼가 우는 것까지 한 묶음
    const my = run = {}, on = /^on_(\w+)/.exec(key);
    return play(b).then(async () => {
      if (!on || run !== my) return;
      crying = on[1]; await snd.cry.friend(crying); if (run === my) crying = '';
    });
  }
  // 새 말이 오면 하던 말은 멈춤. 맨 앞에 정규식을 주면 거기 맞는 중요한 말은 안 버림: 하던 중이면 끝까지, 아직 못 했으면 이어서
  async function say(...keys) {
    const re = keys[0] instanceof RegExp ? keys.shift() : null;
    keys = keys.flat().filter(Boolean);
    const hold = re && (cur || crying) && re.test(curKey) ? curP : null;
    if (re && busy) keys.splice(typeof keys[0] === 'number' ? 1 : 0, 0, ...left.filter(k => re.test(k)));
    const my = ++gen; if (!hold || snd.muted) stop();
    if (!keys.length || snd.muted) { busy = false; left = []; return; }
    busy = true; left = keys.filter(k => typeof k === 'string');
    const one = (k, ms) => Promise.race([getBuf(k).catch(() => null), sleep(ms)]);
    const load = k => k.includes(':') ? one(k, 3000).then(b => b || one(k.split(':')[0], 5000)) : one(k, 8000);   // 친구 목소리가 안 되면 안내 목소리로. 8초 안에 못 받으면 건너뜀
    const items = keys.map(k => typeof k === 'number' ? k : k === 'ride' ? null : load(k));
    try {
      if (hold) { await hold; await sleep(150); if (my !== gen) return; }
      for (let i = 0; i < items.length; i++) {
        const b = await (items[i] || load(rideKey())); if (my !== gen) return;   // '태워 줘요'는 말할 때 기다리는 친구의 목소리로
        if (typeof b === 'number') { await sleep(b); if (my !== gen) return; continue; }
        left = left.slice(1);
        if (!b || (keys[i] === 'light_on' && !headOn)) continue;   // 그새 전조등을 껐으면 켰다는 말은 안 함
        curKey = keys[i]; curP = tell(curKey, b);
        await curP; if (my !== gen) return;
        if (i < items.length - 1) { await sleep(150); if (my !== gen) return; }
      }
    } finally { if (my === gen) busy = false; }
  }
  async function pre() {   // 대사 파일을 미리 받아 둠 (한 번에 4개씩)
    await ready;
    const keys = [...Object.keys(lines), ...PALS.map(w => 'ride:' + w)]; let i = 0;
    const worker = async () => { while (i < keys.length) { const k = keys[i++]; try { await getBytes(k); } catch (e) { /* 없는 파일 */ } } };
    await Promise.all([worker(), worker(), worker(), worker()]);
  }
  return { say, pre, stop, get busy() { return busy; }, 
    due: w => crying === w || (cur && curKey === 'on_' + w) || (busy && left.includes('on_' + w)) };   // 이 친구가 「탔어요」 하고 울 차례인지
})();
// 앱 안에서는 앱도 말을 함(생일 파티 안내). 기차가 말하면 앱 말은 멈추고, 첫인사는 앱 말이 끝난 뒤에
let said = false;
const hostTalk = () => { try { return !!HOST && window.parent.railTalk(); } catch (e) { return false; } };
const say = (...k) => {
  if (k.length) { said = true; if (hostTalk()) window.parent.sayStop(); }
  voice.say(...k).catch(() => {});
};

const CHUFFV = 0.62;
let chuffPh = 0, chuffN = 0, clackIdx = -1;
function audioTick(dt) {
  const sp = v / MAX_V;
  if (v > SEG * 0.3) {                       // 칙칙폭폭: 떠날 땐 느리고 무겁게, 달릴수록 빠르고 가볍게
    const r = 0.9 + sp * 4;
    chuffPh += dt * r;
    if (chuffPh >= 1) { chuffPh %= 1; const b = chuffN++ % 4; puff(b === 2); snd.chuff(CHUFFV * (1 - 0.2 * Math.min(1, sp)), b, 1 / r); }
  }
  if (!snd.on) return;
  const dk = voice.busy ? 0.5 : 1;         // 말할 땐 기차 소리를 줄임
  snd.duck(dk);
  snd.bgmTick(dt, dk, inTunnel);
  snd.wxAmb(wx.now, dk);
  snd.rumble(v > 1 ? (0.04 + 0.1 * sp) * (inTunnel ? 1.7 : 1) * dk : 0);
  const ci = Math.floor(pos / (SEG * 6));
  if (ci !== clackIdx) { if (v > SEG * 2 && clackIdx !== -1) snd.clack(sp); clackIdx = ci; }
}

// ---------- 6) 갈림길 화면·도착 ----------
// 갈림길: 위에서 내려다본 장난감 선로. 가상 1280×620 판에 그리고 화면에 맞춰 늘림
const awnEl = document.querySelector('#cab .awn'), forkEl = document.getElementById('fork'), forkCv = document.getElementById('forkcv'), fctx = forkCv.getContext('2d');
const fork = { open: false, closing: false, fi: 0, pick: '', t: 0, nag: 0, nagT: 0, popT: 0, gapA: 1, gapB: 1, sc: 1, ox: 0, oy: 0, tok: 0, spark: [], vig: null, hopT: 0, hopH: 0, callT: 0 };
const PILL = { sea: '#3a9bdc', snow: '#8fb4d9', dino: '#5aa83a', field: '#f0a830' };
const THEME = { sea: 'tn_palm', snow: 'tn_snowtree', dino: 'tn_fern', field: 'l_hay' };
const KS = 0.40, KC = 0.537;            // 곧은 조각(378×640)·굽은 조각(640×635) 줄임 비율
const FX = 400, FY = 500, FR = 253;     // 갈라지는 곳, 굽은 길 반지름
const WX0 = 300, WY0 = 208, WR = 98;    // 기차에 탄 친구의 생각 풍선 자리
function sizeFork() {
  forkCv.width = Math.round(W * dpr); forkCv.height = Math.round(VH * dpr);
  const top = awnEl ? awnEl.offsetHeight : 0, room = VH - 26 - top;   // 위쪽 차양에 역 이름표가 가려지지 않게 그 아래에 맞춤
  fork.sc = Math.max(0.05, Math.min(W / 1280, room / 620));
  fork.ox = (W - 1280 * fork.sc) / 2; fork.oy = top + (room - 620 * fork.sc) / 2; fork.vig = null;
}
function fRect(x, y, w, h, r) {
  const g = fctx; r = Math.min(r, w / 2, h / 2);
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function fDot(x, y, r, fill) { fctx.fillStyle = fill; fctx.beginPath(); fctx.arc(x, y, r, 0, Math.PI * 2); fctx.fill(); }
function fShadow(x, y, rx, ry) { fctx.fillStyle = 'rgba(0,60,0,.18)'; fctx.beginPath(); fctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); fctx.fill(); }
// 그림 하나: 바닥 가운데가 (x, y), 높이 h
function fPic(name, x, y, h) {
  const o = IMG[name]; if (!o || !o.ok) return;
  const w = h / o.ar;
  fShadow(x, y - h * 0.03, w * 0.36, h * 0.07);
  fctx.drawImage(o.big, x - w / 2, y - h * 0.97, w, h);
}
function fStraight(cx, cy) {
  const o = IMG.tn_piece_straight; if (!o || !o.ok) return;
  fctx.save(); fctx.translate(cx, cy); fctx.rotate(Math.PI / 2);
  fctx.drawImage(o.big, -189 * KS, -320 * KS, 378 * KS, 640 * KS); fctx.restore();
}
function fCurve(x, y) {
  const o = IMG.tn_piece_curve; if (!o || !o.ok) return;
  fctx.save(); fctx.translate(x, y); fctx.rotate(Math.PI / 2); fctx.scale(-1, 1);
  fctx.drawImage(o.big, -150 * KC, -615 * KC, 640 * KC, 635 * KC); fctx.restore();
}
function fPill(kind, x, y) {
  const g = fctx, t = NAME[kind];
  g.font = '800 34px system-ui, -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
  const w = g.measureText(t).width + 48;
  fRect(x - w / 2, y - 23, w, 54, 27); g.fillStyle = 'rgba(0,0,0,.2)'; g.fill();
  fRect(x - w / 2, y - 27, w, 54, 27); g.fillStyle = PILL[kind]; g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 4; g.stroke();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y + 2);
}
function fStation(kind, x, y, k) {
  const g = fctx, o = IMG[STATION_IMG[kind]], w = 300;
  g.save(); g.translate(x, y); g.scale(k, k);
  if (o && o.ok) {
    const h = w * o.ar;
    fShadow(0, -h * 0.05, w * 0.48, h * 0.1);
    g.drawImage(o.big, -w / 2, -h * 0.97, w, h);
  } else {                               // 그림이 아직 없으면 간단한 집
    g.fillStyle = '#fff4dc'; fRect(-110, -120, 220, 120, 10); g.fill();
    g.fillStyle = PILL[kind]; g.beginPath(); g.moveTo(-135, -112); g.lineTo(0, -195); g.lineTo(135, -112); g.closePath(); g.fill();
    g.fillStyle = '#8a5a3a'; fRect(-24, -70, 48, 70, 8); g.fill();
  }
  g.restore();
}
// 장난감 기관차 (오른쪽을 봄, 바퀴 바닥 가운데가 (x, y))
function fLoco(x, y, t) {
  const g = fctx;
  g.save(); g.translate(x, y);
  fShadow(4, 2, 92, 12);
  for (let i = 0; i < 3; i++) {          // 굴뚝 김
    const p = (t / 2.4 + i / 3) % 1;
    g.globalAlpha = (1 - p) * 0.85; fDot(62 - p * 46, -122 - p * 62, 8 + p * 15, '#fff');
  }
  g.globalAlpha = 1;
  g.translate(0, Math.sin(t * 3) * 1.5);
  g.fillStyle = '#ffc93c'; g.beginPath(); g.moveTo(74, -30); g.lineTo(100, -3); g.lineTo(70, -3); g.closePath(); g.fill();
  g.fillStyle = '#7d1f1a'; fRect(-80, -38, 158, 18, 6); g.fill();
  const b = g.createLinearGradient(0, -84, 0, -34); b.addColorStop(0, '#ff7d6a'); b.addColorStop(1, '#d8322a');
  g.fillStyle = b; fRect(-30, -84, 96, 50, 16); g.fill();
  g.fillStyle = '#ffc93c'; g.beginPath(); g.arc(18, -82, 13, Math.PI, 0); g.closePath(); g.fill();
  g.fillRect(40, -84, 6, 50);
  g.fillStyle = '#4a4f57'; fRect(52, -86, 28, 54, 9); g.fill();
  g.beginPath(); g.moveTo(58, -84); g.lineTo(54, -114); g.lineTo(76, -114); g.lineTo(72, -84); g.closePath(); g.fill();
  g.fillStyle = '#2f333a'; fRect(50, -120, 30, 9, 4); g.fill();
  fDot(82, -64, 9, '#fff'); fDot(82, -64, 7, '#ffe066');
  g.fillStyle = '#d8322a'; fRect(-80, -110, 56, 78, 7); g.fill();
  g.fillStyle = '#bfe6ff'; fRect(-69, -98, 34, 30, 6); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 4; g.stroke();
  g.beginPath(); g.moveTo(-60, -76); g.lineTo(-48, -92); g.stroke();
  g.fillStyle = '#8e1f18'; fRect(-90, -124, 76, 17, 8); g.fill();
  for (const [wx, r] of [[-56, 17], [-16, 17], [24, 17], [61, 12]]) { fDot(wx, -r, r, '#3a3f47'); fDot(wx, -r, r * 0.66, '#c9ced6'); fDot(wx, -r, r * 0.26, '#3a3f47'); }
  g.strokeStyle = '#ffc93c'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(-56, -14); g.lineTo(24, -14); g.stroke();
  g.restore();
}
// 기차에 탄 친구와 생각 풍선: 가고 싶은 곳의 그림(역 옆에 있는 것과 같은 그림). 길을 고르면 고른 곳의 그림으로 바뀜
function fWish(f, t) {
  const g = fctx, w = f.want, o = IMG[picOf(w.who)], q = fork.hopT > 0 ? 1 - fork.hopT / fork.hopH : 1;
  const up = q < 1 ? Math.abs(Math.sin(q * Math.PI * (fork.hopH > 0.8 ? 2 : 1))) * 58 : Math.abs(Math.sin(t * 2.2)) * 5;
  if (o && o.ok) { const h = 150, wd = h / o.ar; g.drawImage(o.big, 146 - wd / 2, 462 - h - up, wd, h); }
  const kind = fork.pick ? (fork.pick === 'B' ? f.b : f.a) : w.kind, glad = fork.pick && kind === w.kind;
  const k = 1 + 0.02 * Math.sin(t * 2.6) + (q < 1 ? 0.1 * Math.sin(q * Math.PI) : 0);
  fDot(196, 330, 9, '#fff'); fDot(220, 304, 14, '#fff');
  g.save(); g.translate(WX0, WY0); g.scale(k, k);
  g.fillStyle = 'rgba(0,60,0,.18)'; g.beginPath(); g.ellipse(4, 9, WR, WR * 0.9, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.ellipse(0, 0, WR, WR * 0.9, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = glad ? '#ff8fb1' : PILL[kind]; g.lineWidth = 6; g.stroke();
  const im = IMG[THEME[kind]]; if (im && im.ok) { const h = Math.min(132, 128 * im.ar), wd = h / im.ar; g.drawImage(im.big, -wd / 2, -h / 2, wd, h); }
  g.restore();
  if (!fork.pick) {                       // 깜빡 고리는 풍선 하나에만
    g.beginPath(); g.ellipse(WX0, WY0, WR + 17 + 7 * Math.sin(t * 4), WR * 0.9 + 17 + 7 * Math.sin(t * 4), 0, 0, Math.PI * 2);
    g.strokeStyle = '#ff8a00'; g.lineWidth = 18; g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 9; g.stroke();
  }
}
// 친구나 풍선을 톡: 친구가 폴짝 울고, 가고 싶은 역이 한 번 크게 통 튐
function wishTap(f) { fork.hopT = fork.hopH = 0.55; fork.callT = 0.5; fork.nagT = 0; buzz(10); cryPal(f.want.who); }
function drawFork() {
  const g = fctx, f = forks[fork.fi], t = fork.t, pickd = fork.pick; if (!f) return;
  // 바탕 판 + 가장자리 살짝 어둡게
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1;
  const bo = IMG.tn_board;
  if (bo && bo.ok) { const w = Math.max(W, VH / bo.ar), h = w * bo.ar; g.drawImage(bo.big, (W - w) / 2, (VH - h) / 2, w, h); }
  else { g.fillStyle = '#7cc35a'; g.fillRect(0, 0, W, VH); }
  if (!fork.vig) {
    fork.vig = g.createRadialGradient(W / 2, VH / 2, Math.min(W, VH) * 0.45, W / 2, VH / 2, Math.max(W, VH) * 0.7);
    fork.vig.addColorStop(0, 'rgba(0,40,0,0)'); fork.vig.addColorStop(1, 'rgba(0,40,0,.25)');
  }
  g.fillStyle = fork.vig; g.fillRect(0, 0, W, VH);
  g.setTransform(dpr * fork.sc, 0, 0, dpr * fork.sc, dpr * fork.ox, dpr * fork.oy);
  // 둘레 장식
  fPic('l_mushroom', 60, 190, 60); fPic('tree', 48, 345, 150); fPic('l_bush', 330, 405, 70);
  fPic('tree', 1080, 190, 155); fPic('l_bush', 1210, 250, 90); fPic('l_flowers', 900, 330, 52);
  // 선로: 들어오는 길(고정) + 조각 둘. 안 고른 조각은 위·아래로 떨어져 있다가 고르면 찰칵 붙음
  for (let x = 278; x > -fork.ox / fork.sc - 125; x -= 241) fStraight(x, FY);   // 화면 왼쪽 끝까지
  const drawA = () => {
    const dx = fork.gapA * 34, dy = fork.gapA * 26;
    g.globalAlpha = pickd === 'B' ? 0.4 : 1;
    fStraight(521 + dx, FY + dy); fStraight(762 + dx, FY + dy); g.globalAlpha = 1;
  };
  const drawB = () => { g.globalAlpha = pickd === 'A' ? 0.4 : 1; fCurve(FX + fork.gapB * 16, FY - fork.gapB * 62); g.globalAlpha = 1; };
  if (pickd === 'B') { drawA(); drawB(); } else { drawB(); drawA(); }
  // 역 두 곳: 고르기 전엔 번갈아 두근두근, 고르면 통 튀고, 안 고른 쪽은 흐려짐
  for (const [opt, kind, x, y, py, dx, dy] of [['B', f.b, 650, 262, 34, 835, 258], ['A', f.a, 1010, 575, 350, 1215, 565]]) {
    const pop = fork.popT / 0.3;
    const call = fork.callT > 0 && f.want && f.want.kind === kind ? 0.16 * Math.sin((1 - fork.callT / 0.5) * Math.PI) : 0;
    const k = (!pickd ? 1 + 0.035 * Math.sin(t * 5 + (opt === 'A' ? Math.PI : 0)) : pickd === opt ? 1 + 0.12 * pop : 1) + call;
    g.globalAlpha = pickd && pickd !== opt ? 0.4 : 1;
    fPic(THEME[kind], dx, dy, 130);
    fStation(kind, x, y, k); fPill(kind, x, py);
    g.globalAlpha = 1;
  }
  if (f.want) fWish(f, t);
  fLoco(200, FY + 26, t);
  for (const s of fork.spark) {
    g.globalAlpha = Math.min(1, s.life * 2); g.fillStyle = s.c; g.beginPath();
    if (s.heart) heartPath(g, s.x, s.y, 13); else for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + s.life * 4, r = i % 2 ? 5 : 14; g.lineTo(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r); }
    g.closePath(); g.fill();
  }
  g.globalAlpha = 1;
}
forkCv.addEventListener('pointerdown', e => {
  if (!fork.open || fork.closing) return;
  e.preventDefault();
  if (fork.popT > 0) return;             // 손가락 둘이 한꺼번에 닿아도 한 번만 고름
  const r = forkCv.getBoundingClientRect(), x = (e.clientX - r.left - fork.ox) / fork.sc, y = (e.clientY - r.top - fork.oy) / fork.sc;
  if (forks[fork.fi].want && (Math.hypot(x - WX0, y - WY0) < WR + 22 || (x > 50 && x < 305 && y > 290 && y < 545))) { wishTap(forks[fork.fi]); return; }
  if (Math.hypot(x - FX, y - FY) < 90) { pickFork(fork.pick === 'B' ? 'A' : 'B'); return; }   // 갈라지는 곳 = 바꾸기
  const boxD = (l, t, rr, b) => Math.hypot(Math.max(l - x, 0, x - rr), Math.max(t - y, 0, y - b));
  const dA = Math.min(x < FX ? Math.hypot(x - FX, y - FY) : x > FX + 512 ? Math.hypot(x - FX - 512, y - FY) : Math.abs(y - FY), boxD(860, 325, 1160, 575));
  const ax = x - FX, ay = y - (FY - FR);
  const dArc = ax >= 0 && ay >= 0 ? Math.abs(Math.hypot(ax, ay) - FR) : Math.min(Math.hypot(x - FX, y - FY), Math.hypot(x - FX - FR, y - FY + FR));
  const dB = Math.min(dArc, boxD(500, 7, 800, 262));
  if (Math.min(dA, dB) < 170) pickFork(dA <= dB ? 'A' : 'B');
  else if (!voice.busy) say('fork_tap');
});
function openFork(fi) {
  const f = forks[fi];
  fork.tok++; forkEl.classList.remove('bye'); forkEl.hidden = false;
  Object.assign(fork, { open: true, closing: false, fi, pick: '', t: 0, nag: 0, nagT: 0, popT: 0, gapA: 1, gapB: 1, spark: [], hopT: 0, callT: 0 });
  f.want = f.want || { who: trip.pals[fi % trip.pals.length], kind: Math.random() < 0.5 ? f.a : f.b };   // 탄 친구가 가고 싶은 곳 (둘째 갈림길에선 다른 친구)
  sizeFork();
  say('fork', 'fork_' + f.a + '_' + f.b, 'fork_tap');
}
function pickFork(opt) {
  if (!fork.open || fork.closing) return;
  const f = forks[fork.fi], kind = opt === 'B' ? f.b : f.a, same = fork.pick === opt, first = !fork.pick;
  fork.pick = opt; fork.popT = 0.3;
  if (!same) buildAfter(fork.fi, opt);   // 앞길을 고른 쪽으로 다시 만듦
  snd.snap(); buzz(15); say('click', 'to_' + kind);
  const glad = !!f.want && f.want.kind === kind;       // 가고 싶던 곳이면 두 번 폴짝·하트, 아니어도 한 번 통 튀고 신나게 감
  if (!same) { fork.hopT = fork.hopH = glad ? 1 : 0.5; if (glad) snd.cry.tada(); else snd.cry.boing(); }
  if (glad && !same) for (let i = 0; i < 9; i++) fork.spark.push({ x: 150 + Math.random() * 60, y: 330, vx: (Math.random() - 0.5) * 240, vy: -190 - Math.random() * 160, life: 1.1, c: HEART[i % 2], heart: true });
  const cx = opt === 'B' ? 650 : 1010, cy = opt === 'B' ? 160 : 475;
  for (let i = 0; i < 10; i++) {
    const a = Math.random() * Math.PI * 2, sp = 160 + Math.random() * 140;
    fork.spark.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, life: 0.8, c: i % 2 ? '#fff' : '#ffe14a' });
  }
  if (locked && !arriving) unlock();
  if (first || (!same && fork.t < 60)) { idle = HINT_IDLE - 2; nextHint = HINT_IDLE + 4; }   // 조금 뒤 레버 힌트. 고른 역을 또 누르거나 1분 넘게 바꿔 골라도 저절로 떠나는 때는 안 밀림
}
function forkTick(dt) {
  if (!fork.open && !fork.closing) return;
  fork.t += dt; for (const k of ['popT', 'hopT', 'callT']) fork[k] = Math.max(0, fork[k] - dt);
  const go = (g, on) => on ? Math.max(0, g - dt / 0.12) : Math.min(1, g + dt / 0.2);
  fork.gapA = go(fork.gapA, fork.pick === 'A'); fork.gapB = go(fork.gapB, fork.pick === 'B');
  for (const s of fork.spark) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 300 * dt; s.life -= dt; }
  fork.spark = fork.spark.filter(s => s.life > 0);
  if (fork.open && !fork.pick) {
    fork.nagT += dt;
    const long = fork.t > 60;                          // 친구만 톡톡 하느라 안 고르고 있어도 1분이면 저절로
    if (long || (fork.nagT > 14 && !voice.busy)) {
      fork.nagT = 0;
      if (!long && fork.nag++ < 2) say('fork_tap');
      else { const f = forks[fork.fi]; pickFork(f.want && f.want.kind === f.b ? 'B' : 'A'); idle = AUTO_GO - 9; nextHint = idle + 4; }   // 내내 가만히 있으면 친구가 가고 싶은 길로
    }
  }
}
function closeFork(instant) {
  fork.open = false; const tok = ++fork.tok;
  if (instant) { fork.closing = false; forkEl.hidden = true; forkEl.classList.remove('bye'); return; }
  fork.closing = true; forkEl.classList.add('bye');
  setTimeout(() => { if (tok !== fork.tok) return; fork.closing = false; forkEl.hidden = true; forkEl.classList.remove('bye'); }, 300);
}
// 레버를 당겨 떠나기. 안 골랐으면 곧은 길로 그냥 감
function leaveFork() {
  cue('depart');
  if (!fork.pick) { fork.pick = 'A'; say(550, 'straight', 'to_' + forks[fork.fi].a); } else say(/^to_/, 550, 'go');
  closeFork();
}

// 도착: 탄 친구를 톡 해서 내려 주면(5초 동안 안 누르면 저절로) 「다른 길로」「처음부터」가 나옴. 고르는 것은 아이가 (저절로 넘어가지 않음)
const askEl = document.getElementById('ask'), fadeEl = document.getElementById('fade');
const ask = { open: false, wait: false, kind: 'sea', t: 0, nag: 0, tok: 0, offBy: 0, doneAt: 0, glad: '', heart: null };
function arriveStation(k) {
  remember();
  ask.kind = k; ask.wait = true; ask.t = 0; ask.nag = 0; cheer = true; cheerOff = Infinity;
  const w = forks.map(f => f.want).filter(w => w && w.kind === k).pop(); ask.glad = w ? w.who : '';   // 가고 싶던 곳에 온 친구
  ask.offBy = clock + 5; ask.doneAt = clock + 3; ask.heart = null;
  if (HOST === 'party') say('arrive_' + k, 'off'); else say('arrive_' + k, 'greet', 'off');
}
// 아직 안 내린 친구. 가고 싶던 곳에 온 친구가 먼저
const offList = () => pals.filter(p => p.st === 'in').sort((a, b) => (b.who === ask.glad) - (a.who === ask.glad));
function askTick(dt) {
  if (ask.wait) {
    ask.t += dt;
    const on = offList();
    for (const p of pals) p.el.classList.toggle('off', p === on[0]);   // 하얀 고리는 한 번에 한 친구만
    if (on.length) { if (clock > ask.offBy || ask.t > 14) palOff(on[0], true); }
    else if (clock > ask.doneAt) {
      ask.wait = false; ask.t = 0;
      if (HOST === 'party') { partyDone(); return; }
      const play = PLAY[ask.kind];
      playEl.hidden = !play;
      document.getElementById('ask-home').hidden = !!play;
      ask.open = true; askEl.hidden = false; say('look_' + ask.kind, play ? 'play' : 'again_ask');
    }
    if (ask.heart && ask.heart.box) { const [x, y] = mid(ask.heart); ask.heart = null; burstFx(x, y, 14, HEART, { k: 'heart', r: 12, g: -60, up: 90, d: 1.3 }); }
  } else if (ask.open) {
    ask.t += dt;
    if (ask.t > 18 && !voice.busy && ask.nag < 2) { ask.nag++; ask.t = 0; say(PLAY[ask.kind] ? 'play' : 'again_ask'); }
  }
}
// 타고 온 둘과 마중 나온 친구 하나를 앱에 알려 다음 순서로 넘어감. 마을(#party)은 도착하면 바로, 앱(#app)은 놀이 단추를 눌렀을 때
function partyDone(msg = { yjTrain: 'done' }) {
  const at = Math.floor(pos / SEG), met = [];
  for (let i = at; i < Math.min(segs.length, at + 30); i++) for (const sp of segs[i].spr) {
    const w = sp.k === 'friend' ? sp.who : sp.k;
    if (['deer', 'penguin', ...PALS].includes(w) && !trip.pals.includes(w) && !met.includes(w)) met.push(w);
  }
  const who = met[Math.floor(Math.random() * met.length)] || pick(PALS.filter(p => !trip.pals.includes(p)));
  running = false; cancelAnimationFrame(raf); soon = null; say(); snd.hushAll(); snd.rumble(0); snd.suspend();
  window.parent.postMessage({ ...msg, pals: [...trip.pals, who] }, location.origin);
}
function pickPlay() {
  if (!ask.open) return;
  const kind = ask.kind; hideAsk(); snd.click(); buzz(15); partyDone({ yjTrain: 'play', kind });
}
function hideAsk() { ask.open = false; ask.wait = false; askEl.hidden = true; pals.forEach(p => p.el.classList.remove('off')); }
let turn = null;                                    // 새 길 깔기가 아직 남아 있으면 그 할 일
function pickAgain(other) {
  if (!ask.open) return;
  hideAsk(); snd.click(); buzz(15);
  say(other ? 'again_other' : 'again_start', 'ride');
  fadeEl.classList.add('on');
  const tok = ++ask.tok, job = turn = () => {
    turn = null;
    if (tok !== ask.tok) return;
    if (other) buildTrip(ask.kind, Math.random() < 0.5 ? 1 : 2, false); else buildTrip('home', 1, false);
    restart(); cheer = true; cheerOff = 70;
    fadeEl.classList.remove('on');
  };
  setTimeout(() => { if (turn === job) job(); }, 380);
}
// 마지막 친구가 내린 뒤 최소 0.9초는 이미 기다렸어요(palOff → doneAt).
// 보이는 순간부터 새로 누른 손과 키보드만 받아요. 앞서 누르던 손을 떼며 생긴 click은 건너뛰어요.
for (const [id, go] of [['ask-play', pickPlay], ['ask-other', () => pickAgain(true)], ['ask-home', () => pickAgain(false)]]) for (const n of ['pointerdown', 'click'])
  document.getElementById(id).addEventListener(n, e => { e.preventDefault(); if (n === 'click' && e.detail) return; go(); });

// ---------- 7) 사건·날씨·친구 ----------
// 말이 겹치지 않게: 하던 말이 끝나면 하고, ttl초 안에 틈이 없으면 그냥 넘김
let soon = null;
function saySoon(ttl, ...keys) { if (voice.busy) soon = { keys, until: clock + ttl }; else say(...keys); }

// 반짝이·나뭇잎·물방울·하트
const fx = [];
function burstFx(x, y, n, colors, o = {}) {
  for (let i = 0; i < n && fx.length < 160; i++) {
    const a = Math.random() * 6.2832, sp = (o.sp || 220) * (0.5 + Math.random() * 0.8);
    fx.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (o.up || 100), r: (o.r || 8) * (0.6 + Math.random() * 0.8), g: o.g === undefined ? 420 : o.g, life: 1, d: o.d || 0.9, k: o.k || 'star', c: colors[i % colors.length], a });
  }
}
const GOLD = ['#ffe14a', '#fff', '#ffb13d'], LEAF = ['#62b458', '#7ac664', '#4c9a46'], DROP = ['#bfe6ff', '#fff', '#8fd0f5'], HEART = ['#ff7d9c', '#ffb3c6'];
const mid = sp => sp.box ? [sp.box.x + sp.box.w / 2, sp.box.y + sp.box.h / 2] : [W2, HZ];
let fastT = 0, fastSaid = false;
// 불꽃놀이: 아래에서 쏘아 올라가 펑. 자리는 식으로 셈해서 한 송이에 두 번만 칠함
const booms = [], BOOM = [['#ffd84a', '#fff6c8'], ['#ff6f96', '#ffd6e1'], ['#5cc8ff', '#dcf4ff'], ['#7fe05c', '#e6ffd6'], ['#c08cff', '#f1e4ff'], ['#ff9d3c', '#ffe8c8']], BOOM_K = ['round', 'heart', 'round', 'star', 'flower'];
let boomN = 0;
function boom(x, y, big, now) {   // now = 손가락 자리에서는 기다리지 않고 바로 펑
  if (booms.length > 9) booms.shift();
  boomN++;
  booms.push({ x: clamp(x, W * 0.06, W * 0.94), y: clamp(y, VH * 0.09, HZ * 0.86), c: BOOM[boomN % BOOM.length], k: BOOM_K[boomN % BOOM_K.length], t: now ? -0.07 : -0.4, R: Math.min(W, VH) * (0.23 + Math.random() * 0.06) * (big ? 1.3 : 1), a: Math.random() * 6.2832 });
}
function boomTick(dt) {
  for (const b of booms) { const t0 = b.t; b.t += dt; if (t0 < 0 && b.t >= 0) { snd.boom(); snd.cry.pop(); feel('yay', 1.5); } }
  for (let i = booms.length - 1; i >= 0; i--) if (booms[i].t > 1.7) booms.splice(i, 1);
}
const BOOM_R = { round: () => 1, flower: a => 0.62 + 0.38 * Math.abs(Math.cos(a * 2.5)), star: a => 0.5 + 0.5 * Math.abs(((a * 5 / 6.2832) % 1) * 2 - 1) };
function drawBooms() {
  for (const b of booms) {
    if (b.t < 0) {                                       // 쏘아 올라가는 꼬리
      const q = 1 - (b.t / -0.4) ** 2, y0 = HZ * 1.15, y = y0 + (b.y - y0) * q;
      ctx.strokeStyle = b.c[1]; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(3, b.R * 0.05); ctx.globalAlpha = 0.9;
      ctx.beginPath(); ctx.moveTo(b.x, y); ctx.lineTo(b.x, Math.min(y0, y + b.R * 0.5)); ctx.stroke(); continue;
    }
    const q = b.t / 1.7, e = 1 - (1 - q) ** 3, drop = q * q * b.R * 0.45, r = b.R * 0.068 * (1 - q * 0.5), n = 22;
    if (b.t < 0.14) { ctx.globalAlpha = 0.5 * (1 - b.t / 0.14); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(b.x, b.y, b.R * 0.6, 0, 6.2832); ctx.fill(); }
    if (q < 0.7) { ctx.globalAlpha = 0.2 * (1 - q / 0.7); ctx.fillStyle = b.c[0]; ctx.beginPath(); ctx.arc(b.x, b.y, b.R * (0.7 + e * 0.6), 0, 6.2832); ctx.fill(); }   // 둘레가 환해짐
    ctx.globalAlpha = 1 - q ** 3;
    ctx.lineWidth = r * 0.9; ctx.lineCap = 'round';
    for (let ring = 0; ring < 2; ring++) {
      ctx.fillStyle = ctx.strokeStyle = b.c[ring]; ctx.beginPath();
      const s = b.R * e * (ring ? 0.55 : 1);
      for (let i = 0; i < n; i++) {
        const a = i / n * 6.2832; let x, y;
        if (b.k === 'heart') { x = 16 * Math.sin(a) ** 3 / 16; y = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16; }
        else { const m = BOOM_R[b.k](a); x = Math.cos(a - 1.5708) * m; y = Math.sin(a - 1.5708) * m; }
        const px = b.x + x * s, py = b.y + y * s + drop, rr = r * (ring ? 0.8 : 1) * (1 + 0.35 * Math.sin(b.t * 22 + i * 2));
        if (!ring && q < 0.6) { const k = 0.62 + q * 0.6; ctx.moveTo(b.x + x * s * k, b.y + y * s * k + drop * 0.6); ctx.lineTo(px, py); }   // 꼬리
        ctx.moveTo(px + rr, py); ctx.arc(px, py, rr, 0, 6.2832);
      }
      if (!ring && q < 0.6) ctx.stroke();
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}
function fxTick(dt, step) {
  boomTick(dt); tossTick(dt);
  for (const p of fx) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; p.life -= dt / p.d; p.a += dt * 4; }
  for (let i = fx.length - 1; i >= 0; i--) if (fx[i].life <= 0) fx.splice(i, 1);
  if (soon) { if (clock > soon.until) soon = null; else if (!voice.busy) { const k = soon.keys; soon = null; say(...k); } }
  // 비·눈: 기차가 달리는 만큼 다가옴
  const rain = wx.rain * (1 - wx.here), snow = Math.max(wx.snow, wx.here);
  if (rain > 0.02 || snow > 0.02) for (const f of falls) {
    f.z -= step + 60 * dt; f.y -= (rain > snow ? 3400 : 520) * f.s * dt; f.x += Math.sin(clock * 1.3 + f.p) * 60 * dt * (rain > snow ? 0 : 1);
    if (f.z < 160) { f.z += 4800; f.x = (Math.random() * 2 - 1) * 4200; }
    if (f.y < 0) f.y += 3000;
  }
  // 앞유리 빗방울과 와이퍼
  if (rain > 0.4 && !inTunnel) { glassT += dt * 9 * rain; while (glassT > 1) { glassT--; if (glass.length >= 40) glass.shift(); glass.push({ x: Math.random() * W, y: Math.random() * VH * 0.92, r: 3 + Math.random() * 6 }); } }
  const mud = mudOn();
  if ((rain > 0.3 && !mud) || wipe.t > 0) {
    const a0 = wipeA(wipe.t); wipe.t += dt; if (wipe.t > 4.2) wipe.t = 0;
    const a1 = wipeA(wipe.t), lo = Math.min(a0, a1), hi = Math.max(a0, a1), len = wipeLen();
    if (hi > lo) for (let i = glass.length - 1; i >= 0; i--) {
      const dx = glass[i].x - W2, dy = VH + 10 - glass[i].y, a = Math.atan2(dx, dy);
      if (a >= lo - 0.03 && a <= hi + 0.03 && Math.hypot(dx, dy) < len) glass.splice(i, 1);
    }
    if (hi > lo && mud && mud.helped) for (const b of mud.blots) { const a = Math.atan2(b.x * W - W2, VH + 10 - b.y * VH); if (!b.gone && a >= lo && a <= hi) blotGone(b); }
  }
  if (rain < 0.1 && glass.length) glass.shift();
  // 쌩쌩 달릴 때 한 여행에 한 번
  fastT = v > MAX_V * 0.97 ? fastT + dt : 0;
  const st = stops[stopIdx];
  if (!fastSaid && fastT > 2 && !voice.busy && st && st.seg * SEG - pos > SEG * 90 && !evs.some(e => !e.over && e.at * SEG > pos && e.at * SEG - pos < SEG * 45)) { fastSaid = true; say('fast'); feel('yay', 2.2); }
}
const heartPath = (g, x, y, r) => { g.moveTo(x, y + r); g.bezierCurveTo(x - r * 2, y - r * 0.5, x - r * 0.7, y - r * 1.7, x, y - r * 0.5); g.bezierCurveTo(x + r * 0.7, y - r * 1.7, x + r * 2, y - r * 0.5, x, y + r); };
function drawFx() {
  for (const p of fx) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2)); ctx.fillStyle = p.c; ctx.beginPath();
    if (p.k === 'star') { for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + p.a, r = i % 2 ? p.r * 0.45 : p.r * 1.3; ctx.lineTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r); } ctx.closePath(); }
    else if (p.k === 'leaf') ctx.ellipse(p.x, p.y, p.r * 1.3, p.r * 0.6, p.a, 0, 6.2832);
    else if (p.k === 'heart') heartPath(ctx, p.x, p.y, p.r);
    else if (p.k === 'note') { const r = p.r, x = p.x + Math.sin(p.a) * r * 0.5; ctx.ellipse(x, p.y, r * 0.62, r * 0.46, -0.4, 0, 6.2832); ctx.rect(x + r * 0.36, p.y - r * 2, r * 0.24, r * 2); ctx.ellipse(x + r * 0.78, p.y - r * 1.75, r * 0.5, r * 0.24, 0.6, 0, 6.2832); }
    else ctx.arc(p.x, p.y, p.r, 0, 6.2832);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// 날씨
const SKIES = { sunny: DAY, rainbow: DAY, rain: RAINY, snow: SNOWY, night: NIGHT };
const WXT = { sunny: { sun: 1 }, rain: { rain: 1, cloud: 1 }, snow: { snow: 1, cloud: 0.75, cover: 0.72, sun: 0.2 }, night: { star: 1 }, rainbow: { sun: 1, bow: 1 } };
const WXN = { sunny: '맑음', rain: '비', snow: '눈', night: '밤', rainbow: '무지개' };
const falls = Array.from({ length: 240 }, () => ({ x: (Math.random() * 2 - 1) * 4200, y: Math.random() * 3000, z: 160 + Math.random() * 4800, s: 0.7 + Math.random() * 0.6, p: Math.random() * 6 }));
const glass = [], wipe = { t: 0 };
let glassT = 0, skyMove = false, nightAt = 0;
const wipeLen = () => Math.min(VH * 0.86, W * 0.45);
const wipeA = t => { const q = t < 0.75 ? t / 0.75 : t < 1.5 ? (1.5 - t) / 0.75 : 0; return -1.62 + 3.0 * (0.5 - Math.cos(q * Math.PI) / 2); };
function setWx(w, instant) {
  wx.now = w; night = w === 'night'; skyMove = true; app.classList.toggle('night', night);
  testPanel.querySelector('[data-t=wx]').textContent = '날씨: ' + WXN[w];
  if (instant) {
    const t = WXT[w]; for (const n of ['sun', 'star', 'rain', 'snow', 'bow', 'cloud', 'cover']) wx[n] = t[n] || 0;
    wx.here = segs[Math.min(segs.length - 1, Math.floor(pos / SEG))].zone === 'snow' ? 1 : 0; skyLerp(1);
  }
}
function skyLerp(k) {
  const to = SKIES[wx.now]; let far = 0;
  for (const n of ['top', 'hz', 'fog', 'far', 'near']) for (let i = 0; i < 3; i++) {
    const d = to[n][i] - sky[n][i]; far = Math.max(far, Math.abs(d)); sky[n][i] = k >= 1 || Math.abs(d) < 0.6 ? to[n][i] : sky[n][i] + d * k;
  }
  sky.light += (to.light - sky.light) * k; skyGrad = null;
  if (far < 0.6) { sky.light = to.light; skyMove = false; }
}
function wxTick(dt, seg) {
  const t = WXT[wx.now], k = Math.min(1, dt * 1.1);
  for (const n of ['sun', 'star', 'rain', 'snow', 'bow', 'cloud', 'cover']) { const d = (t[n] || 0) - wx[n]; wx[n] = Math.abs(d) < 0.004 ? t[n] || 0 : wx[n] + d * k; }
  wx.here += ((segs[seg].zone === 'snow' ? 1 : 0) - wx.here) * k;      // 눈나라에선 언제나 눈이 내림
  if (skyMove) skyLerp(k);
  if (!trip.wxOn && seg >= 45) {                       // 역을 떠나면 오늘 날씨가 찾아옴
    trip.wxOn = true; const w = trip.wx === 'rainbow' ? 'rain' : trip.wx;
    if (w !== 'sunny') setWx(w);
    saySoon(4, w === 'sunny' ? 'sunny' : 'w_' + w); nightAt = w === 'night' ? clock + 9 : 0;
  }
  if (trip.wx === 'rainbow' && wx.now === 'rain' && trip.wxOn && seg >= trip.bowAt) { setWx('rainbow'); snd.cry.tada(); saySoon(5, 'w_rainbow'); }
  if (nightAt && clock > nightAt && !voice.busy && v > 0 && !arriving) { nightAt = 0; if (night && !headOn) say('light'); }
}
// 떨어지는 비·눈 (세계 자리에서 화면으로)
function drawFall() {
  const rain = wx.rain * (1 - wx.here), snow = Math.max(wx.snow, wx.here);
  if (rain > 0.02) {
    ctx.strokeStyle = `rgba(225,240,255,${0.6 * rain})`; ctx.lineCap = 'round';
    for (const [lo, hi, lw] of [[160, 1500, 3], [1500, 5000, 1.4]]) {
      ctx.lineWidth = lw; ctx.beginPath();
      for (const f of falls) {
        if (f.z < lo || f.z >= hi || f.p > 3.4) continue;   // 비는 눈의 절반만
        const a = DEPTH / f.z * U, b = DEPTH / (f.z + 30 + v * 0.02) * U;
        ctx.moveTo(W2 + f.x * a, HZ - (f.y - CAM_H) * a); ctx.lineTo(W2 + f.x * b, HZ - (f.y + 190 - CAM_H) * b);
      }
      ctx.stroke();
    }
  }
  if (snow > 0.02) {
    const im = IMG.rd_snow; ctx.globalAlpha = 0.92 * snow; ctx.fillStyle = '#fff';
    ctx.beginPath();
    for (const f of falls) {
      const a = DEPTH / f.z * U, x = W2 + f.x * a, y = HZ - (f.y - CAM_H) * a, r = Math.max(1.7, 17 * f.s * a);
      if (x < -20 || x > W + 20 || y > VH || y < -20) continue;
      if (r > 8 && im.ok) { const q = Math.min(r * 2.6, 46); ctx.drawImage(im.small, x - q / 2, y - q / 2, q, q * im.ar); }
      else { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.2832); }
    }
    ctx.fill(); ctx.globalAlpha = 1;
  }
}
function drawGlass() {
  for (const g of glass) {
    ctx.fillStyle = 'rgba(190,220,245,.5)'; ctx.beginPath(); ctx.ellipse(g.x, g.y, g.r * 0.85, g.r * 1.1, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.arc(g.x - g.r * 0.25, g.y - g.r * 0.35, g.r * 0.28, 0, 6.2832); ctx.fill();
  }
  if (wipe.t > 0 && wipe.t < 1.5) {
    const len = wipeLen();
    ctx.save(); ctx.translate(W2, VH + 10); ctx.rotate(wipeA(wipe.t)); ctx.lineCap = 'round';
    ctx.strokeStyle = '#5a3a33'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -len * 0.6); ctx.stroke();
    ctx.strokeStyle = '#3a2a28'; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(0, -len * 0.35); ctx.lineTo(0, -len); ctx.stroke();
    ctx.restore();
  }
}
// 손가락으로 유리를 문질러도 빗방울이 닦임
function rubGlass(x, y) { for (let i = glass.length - 1; i >= 0; i--) if (Math.hypot(glass[i].x - x, glass[i].y - y) < 55) glass.splice(i, 1); }

// 앞유리 얼룩(진흙·낙엽·눈): 얼룩마다 작은 판을 따로 두고 손가락이 지나간 자리를 지움. 반 넘게 닦이면 통째로 사라짐
const MUD_AT = [[0.21, 0.32], [0.4, 0.2], [0.6, 0.2], [0.79, 0.32], [0.33, 0.6], [0.5, 0.52], [0.67, 0.6]];   // 집 단추와 앉은 친구를 피한 자리
const MUD_PAD = 1.4;                                     // 비스듬히 돌린 그림의 귀퉁이가 안 잘리게 판을 넉넉히
const mudOn = () => evs.find(e => e.k === 'mud' && e.on && !e.rel && e.blots);
const HAND_PIC = [new Path2D('M34 52 V14 Q34 5 41 5 Q48 5 48 14 V44 Q50 37 57 38 Q63 39 63 46 Q66 41 72 43 Q77 45 77 52 Q80 49 85 51 Q90 54 89 61 L86 78 Q82 94 64 95 L50 95 Q36 94 30 82 L19 64 Q15 56 21 53 Q28 50 34 58 Z'), new Path2D('M41 12 V30')];   // 앱의 손 힌트와 같은 손
function mudSplat(e) {
  const z = segs[Math.min(segs.length - 1, Math.floor(pos / SEG) + 8)].zone, pics = MUD[z] || MUD[''], big = m0();
  e.blots = shuffle(MUD_AT).map(([x, y], i) => {
    const r = big * (0.168 + Math.random() * 0.03), n = Math.ceil(r * 2 * MUD_PAD * Math.min(dpr, 1.5)), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = n;
    g.translate(n / 2, n / 2); g.scale(n / 2 / MUD_PAD, n / 2 / MUD_PAD);    // 가운데가 (0,0), 얼룩 반지름이 1
    let drawn = false;
    const put1 = (name, px, py, s, a) => { const o = IMG[name]; if (!o || !o.ok) return; drawn = true; const w = o.ar > 1 ? s / o.ar : s, h = w * o.ar; g.save(); g.translate(px, py); g.rotate(a); g.drawImage(o.big, -w / 2, -h / 2, w, h); g.restore(); };
    if (pics === MUD.snow) {                             // 유리에 달라붙은 눈: 하얀 뭉치 위에 눈송이 (하얀 풍경에서도 보이게 아래쪽에 파란 그늘)
      g.fillStyle = '#a9c8ea'; for (let k = 0; k < 7; k++) { const a = k * 0.9, q = k ? 0.5 : 0; g.beginPath(); g.arc(Math.cos(a) * q, Math.sin(a) * q + 0.07, k ? 0.43 : 0.62, 0, 6.2832); g.fill(); }
      for (let k = 0; k < 7; k++) { const a = k * 0.9, q = k ? 0.5 : 0; g.fillStyle = k % 2 ? 'rgba(236,246,255,.96)' : 'rgba(222,238,252,.96)'; g.beginPath(); g.arc(Math.cos(a) * q, Math.sin(a) * q, k ? 0.4 : 0.62, 0, 6.2832); g.fill(); }
      put1(pics[0], 0, 0, 1.15, Math.random() * 0.8);
    } else if (pics === MUD.autumn) for (let k = 0; k < 4; k++) { const a = k * 1.57 + Math.random() * 0.6; put1(pics[(i + k) % 3], Math.cos(a) * 0.4, Math.sin(a) * 0.4, 1.12, Math.random() * 6.28); }
    else { put1(pics[i % 3], 0, 0, 1.94, i % 3 === 2 ? (Math.random() - 0.5) * 0.8 : Math.random() * 6.28); if (i % 3 === 1) put1(pics[0], 0.1, 0.12, 1.3, Math.random() * 6.28); }
    if (!drawn && pics !== MUD.snow) {                   // 그림을 못 받았어도 닦을 것이 보이게
      g.fillStyle = pics === MUD.autumn ? '#db8b37' : '#8a5a3c';
      for (let k = 0; k < 8; k++) { const a = k * 0.9, q = k ? 0.56 : 0; g.beginPath(); g.arc(Math.cos(a) * q, Math.sin(a) * q, k ? 0.26 + k % 3 * 0.07 : 0.62, 0, 6.2832); g.fill(); }
    }
    const dots = [];                                     // 얼마나 닦였는지 세는 점들 (그림을 읽지 않음)
    for (let gx = -3; gx <= 3; gx++) for (let gy = -3; gy <= 3; gy++) if (Math.hypot(gx, gy) < 3.3) dots.push([gx * 0.24, gy * 0.24]);
    return { x: x + (Math.random() - 0.5) * 0.04, y: y + (Math.random() - 0.5) * 0.04, r, c, g, dots, all: dots.length, taps: 0, at: clock + i * 0.13, hit: false, gone: 0 };
  });
}
function blotGone(b) {
  b.gone = clock; snd.cry.squeak(); burstFx(b.x * W, b.y * VH, 9, GOLD, { r: 9, sp: 210 });
}
// 손가락이 (x0,y0)에서 (x1,y1)로 지나감. tap이면 톡: 같은 얼룩을 두 번 톡 하면 닦임. 얼룩에 닿았으면 true
function rubMud(x0, y0, x1, y1, tap) {
  const e = mudOn(); if (!e) return false;
  const R = Math.max(38, m0() * 0.08); let hit = false;
  for (const b of e.blots) {
    if (b.gone || clock < b.at) continue;
    const bx = b.x * W, by = b.y * VH, ax = (x0 - bx) / b.r, ay = (y0 - by) / b.r, cx = (x1 - bx) / b.r, cy = (y1 - by) / b.r;
    const near1 = (px, py) => { const dx = cx - ax, dy = cy - ay, L = dx * dx + dy * dy, t = L ? clamp(((px - ax) * dx + (py - ay) * dy) / L, 0, 1) : 0; return Math.hypot(px - ax - dx * t, py - ay - dy * t); };
    if (near1(0, 0) > 0.95 + (tap ? 0.15 : 0)) continue;
    hit = true; if (tap) b.taps++;
    const w = R / b.r * (b.taps > 1 && tap ? 1.6 : 1);
    b.g.globalCompositeOperation = 'destination-out'; b.g.lineCap = b.g.lineJoin = 'round'; b.g.lineWidth = w * 2;
    b.g.beginPath(); b.g.moveTo(ax, ay); b.g.lineTo(cx + 0.001, cy); b.g.stroke();
    b.dots = b.dots.filter(([px, py]) => near1(px, py) > w);
    if (b.dots.length < b.all * 0.32 || (tap && b.taps > 1)) blotGone(b);
  }
  if (hit) { e.rubAt = clock; e.nagT = 0; e.n++; }
  return hit;
}
function drawMud() {
  const e = mudOn(); if (!e) return;
  let first = null;
  for (const b of e.blots) {
    if (clock < b.at) continue;
    if (!b.hit) { b.hit = true; if (e.blots.indexOf(b) % 2 === 0) snd.cry.splat(); }
    const q = Math.min(1, (clock - b.at) / 0.16), out = b.gone ? (clock - b.gone) / 0.32 : 0; if (out >= 1) continue;
    const sh = e.shake ? jiggle({ sh: e.shake }) * 1.6 : 0, r = b.r * MUD_PAD * (1.5 - 0.5 * q) * (1 + out * 0.16);
    ctx.save(); ctx.translate(b.x * W, b.y * VH + out * 26); ctx.rotate(sh); ctx.globalAlpha = q * (1 - out);
    ctx.drawImage(b.c, -r, -r, r * 2, r * 2); ctx.restore();
    if (!b.gone && (!first || b.dots.length < first.dots.length)) first = b;   // 닦다 만 것부터
  }
  if (!first || !e.wait || e.helped) return;
  const x = first.x * W, y = first.y * VH, still = clock - Math.max(e.rubAt || 0, e.stopAt || 0);
  ringAt(x, y, first.r * (1.1 + 0.07 * Math.sin(clock * 5))); handAt(x, y, first.r, still);
}
function ringAt(x, y, r) {                               // 지금 만질 곳: 흰 테두리 + 주황
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832);
  ctx.strokeStyle = '#ff8a00'; ctx.lineWidth = 17; ctx.stroke(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 8; ctx.stroke();
}
function handAt(x, y, r, still, up) {                    // 가만히 있으면 손이 나와 쓱쓱 문지르는 시늉 (up = 위로 밀어 올리는 시늉)
  if (still < 4) return;
  const z = m0() * 0.17, a = Math.min(1, (still - 4) * 3), t = clock * 4.2, q = (clock * 0.7) % 1;
  ctx.save(); ctx.globalAlpha = a;
  ctx.translate(x + (up ? 0 : Math.sin(t) * r * 0.62) - z * 0.41, y + (up ? -Math.sin(Math.min(1, q * 1.5) * Math.PI / 2) * r * 2.2 : Math.sin(t * 2) * r * 0.1) - z * 0.08); ctx.scale(z / 100, z / 100);
  ctx.fillStyle = '#ffe0cc'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.fill(HAND_PIC[0]); ctx.stroke(HAND_PIC[0]);
  ctx.strokeStyle = '#f5c6ad'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.stroke(HAND_PIC[1]); ctx.restore();
}

// ---- 문지르고 · 밀고 · 먹여 주는 사건들이 함께 쓰는 것 ----
function pic2(name, x, y, w, r = 0) {                    // 화면에 바로 그리는 그림 (가운데가 x, y)
  const o = loadImg(name), h = w * o.ar;
  ctx.save(); ctx.translate(x, y); if (r) ctx.rotate(r);
  if (o.ok) ctx.drawImage(w * dpr > 340 ? o.big : o.mid, -w / 2, -h / 2, w, h);
  else { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(0, 0, w * 0.42, w * 0.3, 0, 0, 6.2832); ctx.fill(); }
  ctx.restore();
}
// 휙 날아가는 것: to() = 지금 닿을 자리, z0 → z1 = 크기
const tossed = [];
function toss(pic, x0, y0, to, z0, z1, done) { tossed.push({ pic, x0, y0, to, z0, z1, t: 0, done }); }
function tossTick(dt) { for (let i = tossed.length - 1; i >= 0; i--) { const o = tossed[i]; if ((o.t += dt / 0.7) >= 1) { tossed.splice(i, 1); o.done(...o.to()); } } }
function drawToss() {
  for (const o of tossed) {
    const q = Math.min(1, o.t), [x, y] = o.to();
    pic2(o.pic, o.x0 + (x - o.x0) * q, o.y0 + (y - o.y0) * q - 4 * q * (1 - q) * m0() * 0.22, o.z0 + (o.z1 - o.z0) * q, Math.sin(q * 6.2832) * 0.25);
  }
}
const palAt = p => { const r = p.el.getBoundingClientRect(), q = app.getBoundingClientRect(); return [r.left - q.left + r.width / 2, r.top - q.top + r.height * 0.06]; };
function toPal(pic, x, y, z) {                           // 탄 친구 하나가 받음
  const on = pals.filter(p => p.st === 'in'), p = on[Math.floor(Math.random() * on.length)]; if (!p) return;
  toss(pic, x, y, () => palAt(p), z, m0() * 0.12, (x1, y1) => { hop([p]); feel('yay', 2, '', [p]); snd.cry.pop(); burstFx(x1, y1, 12, HEART, { k: 'heart', r: 11, g: -60, up: 120, sp: 170 }); });
}
// 쓱쓱 문질러 푸는 사건: e.p가 1이 되면 EV의 open. 톡톡 두드려도 조금씩 됨
const RUB = ['leaf', 'ice', 'snowman'];
const live = k => evs.find(e => e.k === k && e.on && !e.over && !e.got);
function rubOn(x0, y0, x1, y1, tap) {
  const e = evs.find(q => RUB.includes(q.k) && q.on && !q.over && !q.got); if (!e) return false;
  const c = e.act[0]; if (!near(e.box0 || c.box, x1, y1, 50)) return false;
  const d = Math.hypot(x1 - x0, y1 - y0);
  if (!e.dir) e.dir = tap ? 0 : Math.abs(x1 - x0) > 2 ? Math.sign(x1 - x0) : 0;
  if (tap) e.taps = (e.taps || 0) + 1;
  e.p = Math.min(1, e.p + (tap ? 0.14 : d / (m0() * 2.2))); e.rubAt = clock; e.nagT = 0; e.rubD = (e.rubD || 0) + d;
  if (tap || e.rubD > 130) { e.rubD = 0; c.sh = clock; buzz(10); EV[e.k].rub(e, x1, y1); }
  return true;
}
function rubTick(e, dt) {
  const c = e.act[0];
  if (e.wait && !e.stopAt) e.stopAt = clock;
  if (e.wait && !e.box0 && e.k !== 'snowman' && c.box && v < 1) e.box0 = { ...c.box, at: Infinity };   // 작아져도 처음 자리를 그대로 문지를 수 있음
  if (e.auto && !e.got) e.p = Math.min(1, e.p + dt * 0.6);
  if (!e.got && e.p >= 1) { e.got = clock; EV[e.k].open(e); }
}
function aside(e, list, dt, wait) {                      // 깡충깡충 옆으로 비켜 줌
  if (!e.got || e.ok || clock - e.got < wait) return;
  for (const a of list) {
    if (!a.dir) a.dir = a.x < 0 ? -1 : 1;
    if (Math.abs(a.x) >= 1500) { a.y = a.r = 0; continue; }
    a.x += a.dir * 820 * dt; a.y = Math.abs(Math.sin(clock * 9 + a.ph)) * 45; a.r = Math.sin(clock * 9 + a.ph) * 0.05;
  }
  if (list.every(a => Math.abs(a.x) >= 1500)) { for (const a of list) a.y = a.r = 0; e.ok = true; }
}
// 앞을 가린 구름: [그림, x, y, 폭] (화면에서 차지하는 비율)
function puffBox(b) { const w = Math.min(W, VH * 1.7) * b.w, q = 1 - (1 - b.in) ** 3; return [b.hx * W + (b.hx < 0.5 ? -1 : 1) * (1 - q) * W + b.dx, b.hy * VH + b.dy + Math.sin(clock * 1.3 + b.ph) * m0() * 0.012, w]; }
function puffAt(e, x, y) { for (let i = e.puffs.length - 1; i >= 0; i--) { const b = e.puffs[i], [bx, by, w] = puffBox(b); if (!b.off && ((x - bx) / (w * 0.52)) ** 2 + ((y - by) / (w * 0.4)) ** 2 < 1) return b; } }
function puffPush(e, b, dx, dy) {                        // 제자리에서 이만큼 밀리면 스르르 떠나감
  b.dx += dx; b.dy += dy; const l = Math.hypot(b.dx, b.dy); if (b.off || l < m0() * 0.2) return;
  b.off = clock; b.vx = b.dx / l; b.vy = b.dy / l * 0.5; const [x, y] = puffBox(b); snd.cry.pop(); buzz(12); burstFx(x, y, 10, ['#fff', '#eaf4ff'], { k: 'dot', r: 13, sp: 260, up: 60, g: 60 });
}
// 배고픈 친구에게 줄 것이 놓인 접시
const foodBox = f => [f.x * W, f.y * VH + (1 - f.up) * VH * 0.4, m0() * 0.1];
function foodGo(e, f) {
  if (f.used || !e.wait || e.got) return;
  const c = e.act[0], [x, y, r] = foodBox(f); f.used = clock; f.hold = false; e.fly = (e.fly || 0) + 1; e.rubAt = clock; snd.cry.boing(); buzz(12);
  toss(f.pic, x, y, () => { const [cx, cy] = mid(c); return [cx, cy + c.box.h * 0.08]; }, r * 1.7, r * 0.8, () => { e.fly--; e.q.push(f.n); snd.cry.pop(); });
}
function eatTick(e) {                                    // 천천히 오물오물 → 먹은 것마다 다른 일 → 다음 것
  const c = e.act[0], m = e.eat, t = m ? clock - m.at : 0;
  if (!m) { c.s = FEED_S; c.r = 0; c.pic = e.fly ? 'oh_' + e.who : e.got ? 'yay_' + e.who : e.who; if (e.q.length) e.eat = { n: e.q.shift(), at: clock }; return; }
  if (t < 1.2) { c.pic = e.who; c.s = FEED_S * (1 + 0.025 * Math.sin(t * 10)); c.r = Math.sin(t * 5) * 0.035; return; }
  const [x, y] = mid(c), q = (t - 1.2) / 1.5;
  if (!m.done) {
    m.done = true; c.pic = (m.n === 'pepper' || m.n === 'cone' ? 'oh_' : 'yay_') + e.who;
    say(m.n === 'pepper' ? 'n_wow' : m.n === 'cone' ? 'n_cold' : 'n_yum'); c.pv = m.n === 'lolly' ? 0.5 : 0;
    if (m.n === 'pepper') { c.glad = clock; burstFx(x, y, 26, ['#ff5a3c', '#ff8a2b', '#ffc23d'], { k: 'leaf', r: 14, sp: 380, up: 220, g: 160, d: 1.2 }); snd.cry.boing(); }
    else if (m.n === 'cone') burstFx(x, y, 22, LEAVES.snow.concat(DROP), { k: 'dot', r: 9, sp: 260, up: 160 });
    else if (m.n === 'lolly') burstFx(x, y, 20, GOLD, { r: 13, sp: 330 });
    else if (!ODD.includes(m.n)) { c.jt = clock; burstFx(x, y, 14, HEART, { k: 'heart', r: 12, g: -60, up: 120 }); }
  }
  c.s = FEED_S; c.r = 0;
  if (m.n === 'cone') c.r = Math.sin(t * 26) * 0.03 * (1 - Math.min(1, q));
  else if (m.n === 'milk') c.s = FEED_S * (1 + 0.4 * Math.sin(Math.min(1, q) * Math.PI));
  else if (m.n === 'lolly') c.r = (1 - (1 - Math.min(1, q)) ** 2) * 6.2832;
  else if (m.n === 'popcorn' && Math.floor(t / 0.3) !== m.pop) { m.pop = Math.floor(t / 0.3); burstFx(x + (Math.random() - 0.5) * c.box.w * 0.6, y - c.box.h * 0.3, 7, ['#fff', '#fff3c4', '#ffe08a'], { k: 'dot', r: 12, sp: 240, up: 320, g: 700 }); snd.cry.pop(); }
  if (q >= 1) { c.r = c.pv = 0; c.s = FEED_S; e.eat = null; e.ate = clock; }
}
function drawHandEv() {
  for (const e of evs) {
    if (!e.on || e.over) continue;
    const still = e.wait && e.stopAt && !e.got && !e.helped ? clock - Math.max(e.rubAt || 0, e.stopAt) : 0;
    if (RUB.includes(e.k)) { const b = e.act[0].box; if (still && b) { const r = Math.min(b.w, b.h, m0() * 0.6) * 0.4, x = b.x + b.w / 2, y = b.y + b.h * 0.55; if (still > 1) ringAt(x, y, r * (1 + 0.05 * Math.sin(clock * 5))); handAt(x, y, r, still); } }
    else if (e.k === 'cloud') {
      for (const b of e.puffs) if (!b.gone) { const [x, y, w] = puffBox(b); pic2(art(b.n), x, y, w, Math.sin(clock * 0.9 + b.ph) * 0.02); }
      const b = still && e.puffs.findLast(q => !q.off); if (b) { const [x, y, w] = puffBox(b); if (still > 1.5) ringAt(x, y, w * 0.34 + Math.sin(clock * 5) * 8); handAt(x, y, w * 0.3, still); }
    } else if (e.k === 'feed') {
      const first = e.food.find(f => !f.used), idleNow = e.wait && !e.fly && !e.eat && !e.q.length;
      for (const f of e.food) {
        if (f.up < 0.01) continue;
        const [x, y, r] = foodBox(f), py = f.hy * VH + (1 - f.up) * VH * 0.4;
        ctx.fillStyle = 'rgba(40,50,80,.22)'; ctx.beginPath(); ctx.ellipse(f.hx * W, py + r * 0.66, r * 1.12, r * 0.42, 0, 0, 6.2832); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(f.hx * W, py + r * 0.56, r * 1.12, r * 0.42, 0, 0, 6.2832); ctx.fill();
        ctx.fillStyle = '#e6eefb'; ctx.beginPath(); ctx.ellipse(f.hx * W, py + r * 0.52, r * 0.8, r * 0.27, 0, 0, 6.2832); ctx.fill();
        if (f.used) continue;
        if (f === first && idleNow && still > 1.5) ringAt(x, y, r * (1.28 + 0.06 * Math.sin(clock * 5)));
        pic2(f.pic, x, y - (f.hold ? r * 0.25 : Math.abs(Math.sin(clock * 2 + f.hx * 9)) * r * 0.08), r * (f.hold ? 1.95 : 1.7));
      }
      if (first && idleNow) { const [x, y, r] = foodBox(first); handAt(x, y, r, still, true); }
    }
  }
  drawToss();
}
// 손가락 하나가 닿고 · 움직이고 · 떨어질 때. 처리했으면 true
function handDown(rub, x, y) {
  if (rubOn(x, y, x, y, true)) return true;
  const c = live('cloud'), b = c && puffAt(c, x, y);
  if (b) { rub.hold = { e: c, b, m: 0 }; c.rubAt = clock; c.nagT = 0; buzz(10); return true; }
  const d = live('feed'), f = d && d.wait && d.food.find(q => { const [fx, fy, r] = foodBox(q); return !q.used && !q.hold && Math.hypot(x - fx, y - fy) < r * 1.35; });
  if (f) { f.hold = true; rub.hold = { e: d, f, m: 0 }; d.rubAt = clock; d.nagT = 0; buzz(10); return true; }
  return false;
}
function handMove(rub, x, y) {
  if (rubOn(rub.x, rub.y, x, y)) return true;
  const dx = x - rub.x, dy = y - rub.y; let h = rub.hold;
  if (!h || (h.b && h.b.off)) { const c = live('cloud'), b = c && puffAt(c, x, y); if (!b) return !!h; h = rub.hold = { e: c, b, m: 99 }; }   // 쓱 훑으면 지나가는 구름마다 밀림
  h.m += Math.hypot(dx, dy); h.e.rubAt = clock; h.e.nagT = 0;
  if (h.b) puffPush(h.e, h.b, dx, dy); else if (!h.f.used) { h.f.x += dx / W; h.f.y += dy / VH; }
  return true;
}
function handUp(rub) {
  const h = rub && rub.hold; if (!h) return; rub.hold = null;
  if (h.b) { if (h.m < 16 && !h.b.off) { h.b.tx = (h.b.hx < 0.5 ? -1 : 1) * m0() * 0.13; snd.cry.boing(); } return; }   // 톡: 바깥쪽으로 둥실
  h.f.hold = false; if (h.m < 16 || h.f.y < h.f.hy - 0.08) foodGo(h.e, h.f);   // 톡 하거나 위로 밀어 올리면 친구에게 휙
}

// 새 떼: V자로 하늘을 가로지름
const flock = { on: false, t: 0, jt: 0 };
const VEE = [[0, 0], [-1, -0.55], [-1, 0.55], [-2, -1.05], [-2, 1.05], [-3, -1.5], [-3, 1.5]];
const flockLead = () => { const z = Math.min(W, VH) * 0.15; return [flock.t / 8.5 * (W + z * 5) - z, HZ * 0.62 + Math.sin(flock.t * 1.1) * HZ * 0.1, z]; };
function drawFlock() {
  if (!flock.on) return;
  const [x, y, z] = flockLead(), q = flock.jt ? (clock - flock.jt) / 0.9 : 1;
  VEE.forEach(([a, b], i) => {
    const ph = Math.floor(clock * 8 + i * 1.3) % 4, im = IMG['tn_bird' + [1, 2, 3, 2][ph]]; if (!im.ok) return;
    const px = x + a * z * 0.85, py = y + b * z * 0.62 + Math.sin(clock * 2 + i) * z * 0.05 - (q < 1 ? Math.sin(q * Math.PI) * z * 0.7 : 0);
    ctx.drawImage(im.mid, px - z / 2, py - z * im.ar / 2, z, z * im.ar);
  });
}

// 사건마다: on = 시작, tick = 움직임, horn = 경적을 들었을 때, tap = 주인공을 눌렀을 때, help = 오래 못 하면 저절로 풀기
const wakeCow = e => { const c = e.act[0]; c.k = 'cow'; c.jt = clock; snd.cry.moo(); };
const treeHit = e => {
  const c = e.act[0]; if (c.roll || e.ok) return;
  e.n++; c.sh = clock; snd.cry.leaves(); buzz(15); const [x, y] = mid(c); burstFx(x, y, 12, LEAF, { k: 'leaf', r: 11 });
  if (e.n >= 3) { c.roll = true; snd.cry.roll(); }
};
const jiggle = sp => { const q = sp.sh ? (clock - sp.sh) / 0.4 : 1; return q < 1 ? Math.sin(q * 25) * 0.09 * (1 - q) : 0; };
const bye = (e, n) => { for (const a of e.act) a.jt = clock + Math.random() * 0.1; const [x, y] = mid(e.act[0]); burstFx(x, y, n || 12, HEART, { k: 'heart', r: 11, g: -60, up: 60 }); };
// 서서 구경하는 것들이 함께 쓰는 것
const NOTE = ['#ff6f96', '#5b8def', '#ffb02e', '#58b368', '#a56be0'], SHELL = ['#f6edd2', '#e9dcb4', '#8fc95a'];
const showNow = () => evs.find(e => SHOW[e.k] && e.on && !e.rel);
const fireOn = () => evs.find(e => e.k === 'fire' && e.on && e.wait && v < 5);
function showOk(e, sec) { if (e.wait && !e.ok && ((e.wt > sec && clock - (e.tapAt || 0) > 2.2) || e.wt > 30)) e.ok = true; }   // 유주가 누르며 노는 동안은 더 이어짐
function leapFx(a, n) { if (a.box && clock - a.box.at < 0.3) burstFx(a.box.x + a.box.w / 2, a.box.y + a.box.h * 0.6, n, DROP, { k: 'dot', r: 9, sp: 330, up: 260 }); }
function leapGo(a) { a.j = 0; a.spin = false; leapFx(a, 14); snd.cry.spout(); }
function eggHit(e) {
  const c = e.act[0]; if (e.hat || !e.wait) return;
  e.n++; e.nx = clock + 2.4; c.sh = clock; buzz(12); snd.cry.pop(); const [x, y] = mid(c); burstFx(x, y, 8, SHELL, { k: 'leaf', r: 9, sp: 200 });
  if (e.n < 4) return;
  e.hat = clock; c.hide = true; c.ring = false; snd.cry.tada(); snd.cry.roar(); buzz(30); burstFx(x, y, 34, [...SHELL, ...GOLD], { k: 'leaf', r: 13, sp: 420 });
  e.act.slice(1).forEach((a, i) => { a.hide = false; a.jt = clock + i * 0.08; });
}
const EV = {
  cow: { say: 'cow', nag: ['horn', 'cow'], ok: ['cow_ok', 'lever_again'], wait: 16,   // wait = 이만큼 못 하면 저절로 풀림 (없으면 32초)
    tick(e, dt) {                                      // 첫 경적에 벌떡, 두 번째에 옆으로 비켜 줌
      const c = e.act[0]; if (e.n < 2) c.r = jiggle(c); if (e.n === 1 && e.wait && clock - c.hAt > 6) e.n = 2;   // 한 번만 울려도 조금 뒤 비켜 줌
      if (e.n < 2 || e.ok) return;
      c.x += 820 * dt; c.r = Math.sin(clock * 13) * 0.05; c.y = Math.abs(Math.sin(clock * 9)) * 45;
      if (c.x > 1300) { c.r = c.y = 0; e.ok = true; }
    },
    horn(e) { if (e.n >= 2) return; if (!e.n) { e.n = 1; wakeCow(e); } else if (clock - e.act[0].hAt > 0.45) { e.n = 2; snd.cry.moo(); } e.act[0].hAt = e.act[0].hAt || clock; },
    help(e) { if (!e.n) wakeCow(e); e.n = 2; } },
  red: { say: 'red', nag: ['red'], ok: ['green'],
    tick(e) {
      const c = e.act[0]; c.r = jiggle(c);
      if (!e.ok && e.wait && e.wt > 4.5 && (!voice.busy || e.wt > 9)) { c.v = 1; c.jt = clock; e.ok = true; snd.chime([988, 1319]); }
    },
    horn(e) { e.act[0].sh = clock; } },
  tree: { say: 'tree', nag: ['tree'], ok: ['tree_ok', 'lever_again'],
    tick(e, dt) {
      const c = e.act[0]; c.pv = 0.5; c.ring = e.wait && !c.roll && !e.ok;
      if (!c.roll) { c.r = jiggle(c); return; }
      if (e.ok) return;
      c.x += 1500 * dt; c.r += 3.4 * dt; c.y = Math.abs(Math.sin(c.x / 260)) * 110;
      if (c.x > 2000) { c.y = 0; c.r = 6.2832; e.ok = true; }
    },
    horn(e) { if (!e.act[0].roll) { e.act[0].sh = clock; snd.cry.leaves(); } },
    help(e) { e.n = 2; treeHit(e); } },
  duck: { say: 'duck_go', nag: ['duck_go'], ok: ['duck_ok'],
    on() { snd.cry.quack(); },
    tick(e, dt) {                                      // 가만히 두면 천천히, 톡 하면 그 오리가 폴짝 뛰며 성큼
      let last = null;
      for (const a of e.act) {
        const go = Math.min(a.go || 0, 1500 * dt); a.go = (a.go || 0) - go; a.x -= go; a.ring = false;
        if (a.x > -850 && a.box && clock - a.box.at < 0.3 && mid(a)[0] < W * 0.8 && (!last || a.x > last.x)) last = a;
      }
      if (last && e.wait) last.ring = true;             // 아직 못 건넌 맨 뒤의 오리 (오른쪽에 앉은 친구에게 가리지 않는 것 중에서)
      for (const a of e.act) { a.x -= 440 * dt; a.y = Math.abs(Math.sin(clock * 8 + a.ph)) * 34; a.r = Math.sin(clock * 8 + a.ph) * 0.07; if (a.x < -3200) a.hide = true; }
      if (!e.ok && e.act.every(a => a.x < -850)) e.ok = true;
    },
    tap(e, a) { a.go = Math.min(1100, (a.go || 0) + 560); },
    horn(e) { for (const a of e.act) a.jt = clock; snd.cry.quack(); } },
  mud: { say: 'wipe', nag: e => (e.blots.some(b => b.gone || b.taps || b.dots.length < b.all) ? 'wipe_more' : 'wipe'), ok: ['wipe_ok', 'lever_again'],
    on(e) { mudSplat(e); },
    tick(e) {
      if (e.wait && !e.stopAt) e.stopAt = clock;
      if (!e.ok && e.blots.every(b => b.gone && clock - b.gone > 0.3)) e.ok = true;
    },
    horn(e) { e.shake = clock; },
    help() { wipe.t = 0.001; } },                       // 와이퍼가 대신 쓱
  leaf: { say: ['n_hide', 'n_rub'], nag: ['n_rub'], ok: ['lever_again'], wait: 24,   // 낙엽 더미를 쓱쓱 헤치면 자던 친구 둘이 깨서 비켜 줌
    tick(e, dt) { const c = e.act[0]; rubTick(e, dt); c.s = 1.7 * (1 - 0.6 * e.p); c.r = jiggle(c); aside(e, e.act.slice(1), dt, 2.4); },
    rub(e, x, y) { snd.cry.leaves(); burstFx(x, y, 11, [...LEAVES.autumn, ...LEAVES.gold], { k: 'leaf', r: 13, sp: 300, up: 200, g: 380, d: 1.1 }); },
    open(e) {
      const c = e.act[0], [x, y] = mid(c); c.hide = true; burstFx(x, y, 40, [...LEAVES.autumn, ...LEAVES.gold], { k: 'leaf', r: 15, sp: 520, up: 260, g: 360, d: 1.4 });
      for (const a of e.act.slice(1)) { a.pic = art(e.who); a.glad = clock; }
      snd.cry.boing(); say('n_leaf_' + e.who, 'n_slept');
    },
    horn(e) { if (!e.got) { e.act[0].sh = clock; snd.cry.leaves(); } },
    help(e) { e.auto = true; } },
  ice: { say: 'n_ice', nag: ['n_ice'], ok: ['lever_again'], wait: 24,   // 얼음을 쓱쓱 문지르면 스르르 녹고 안에 있던 것이 나옴
    tick(e, dt) {
      const [c, a] = e.act; rubTick(e, dt); c.s = 1.3 - 0.95 * e.p; c.r = jiggle(c) * 0.5;
      if (!e.got) return;
      if (e.what === 'frog') { aside(e, [a], dt, 2.2); return; }
      if (!a.hide && clock - e.got > 1.3) { a.hide = true; toPal(a.pic, ...mid(a), a.box.w); }
      if (clock - e.got > 2.5) e.ok = true;
    },
    rub(e, x, y) { snd.cry.squeak(); burstFx(x, y, 9, DROP, { k: 'dot', r: 9, sp: 230, up: 120 }); },
    open(e) { const [c, a] = e.act, [x, y] = mid(c); c.hide = true; a.glad = clock; burstFx(x, y, 30, [...DROP, '#fff'], { k: 'dot', r: 11, sp: 420, up: 240 }); snd.cry.splat(); say('n_ice_ok', { frog: 'n_frog', gift: 'n_gift', cake: 'n_wow' }[e.what]); },
    horn(e) { if (!e.got) { e.act[0].sh = clock; snd.cry.squeak(); } },
    help(e) { e.auto = true; } },
  snowman: { say: ['n_snow', 'n_rub'], nag: ['n_rub'], ok: ['lever_again'], wait: 24,   // 눈덩이를 미는 쪽으로 데굴데굴 굴리면 커져서 눈사람이 됨
    tick(e, dt) {
      const c = e.act[0]; rubTick(e, dt);
      if (e.got) { if (clock - e.got > 2.2) e.ok = true; return; }
      if (!e.dir && e.p > 0) e.dir = 1;
      const q = e.p; e.sp = (e.sp || 0) + (q - (e.sp || 0)) * Math.min(1, dt * 9);   // 톡 해도 뚝 끊기지 않고 스르르 구름
      c.pv = 0.5; c.x = (e.dir || 1) * 1250 * e.sp; c.s = 0.55 + 0.6 * e.sp; c.r = (e.dir || 1) * e.sp * 9 + jiggle(c) * 0.4;
    },
    rub(e, x, y) { snd.cry.wipe(); burstFx(x, y, 9, LEAVES.snow, { k: 'dot', r: 10, sp: 230, up: 120 }); },
    open(e) { const c = e.act[0], [x, y] = mid(c); c.pic = charPic('xm_snowman'); c.s = 0.95; c.r = c.pv = 0; c.x = (e.dir || 1) * 1250; c.glad = clock; burstFx(x, y, 34, LEAVES.snow, { k: 'dot', r: 13, sp: 420, up: 260 }); snd.cry.boing(); say('n_snowman'); },
    horn(e) { if (!e.got) e.act[0].sh = clock; },
    help(e) { e.auto = true; } },
  cloud: { say: ['n_cloud', 'n_rub'], nag: ['n_rub'], ok: ['lever_again'], wait: 24,   // 앞을 가린 구름을 밀어 치우면 무지개
    on(e) { e.puffs = PUFFS.map(([n, hx, hy, w], i) => ({ n, hx, hy, w, ph: i * 1.3, in: -i * 0.12, dx: 0, dy: 0, tx: 0 })); },
    tick(e, dt) {
      if (e.wait && !e.stopAt) e.stopAt = clock;
      for (const b of e.puffs) {
        if (b.in < 1) b.in = Math.min(1, b.in + dt / 0.9);
        if (b.off) { const s = W * Math.min(1.1, 0.25 + (clock - b.off) * 0.9) * dt; b.dx += b.vx * s; b.dy += b.vy * s; if (clock - b.off > 2.5) b.gone = true; }
        else if (b.tx) { const s = b.tx * Math.min(1, dt * 8); b.tx = Math.abs(b.tx) < 2 ? 0 : b.tx - s; puffPush(e, b, s, 0); }
      }
      if (e.auto && !e.got && clock > e.auto) { const b = e.puffs.find(q => !q.off); e.auto = clock + 0.35; if (b) puffPush(e, b, (b.hx < 0.5 ? -1 : 1) * m0() * 0.21, 0); }
      if (!e.got && e.puffs.every(b => b.off && clock - b.off > 0.5)) { e.got = clock; setWx('rainbow'); snd.chime([784, 988, 1175, 1568]); say('n_rainbow'); }
      if (e.got && clock - e.got > 1.8) e.ok = true;
    },
    horn(e) { for (const b of e.puffs) if (!b.off) b.tx += (b.hx < 0.5 ? -1 : 1) * m0() * 0.03; },
    off(e) { for (const b of e.puffs) b.gone = true; },
    help(e) { if (!e.got) e.auto = clock; } },
  feed: { say: 'n_feed', nag: ['n_feed'], ok: ['lever_again'], wait: 24,   // 셋 중에 골라 주면 먹은 것마다 다른 일이 생김. 틀린 것은 없음
    on(e) { e.q = []; e.food.forEach((f, i) => { f.hx = f.x = 0.33 + i * 0.17; f.hy = f.y = 0.69; f.up = 0; }); },
    tick(e, dt) {
      if (e.wait && !e.stopAt) e.stopAt = clock;
      const s = Math.min(1, dt * 10);
      for (const f of e.food) { f.up += ((e.wait && !e.got ? 1 : 0) - f.up) * Math.min(1, dt * 7); if (!f.hold) { f.x += (f.hx - f.x) * s; f.y += (f.hy - f.y) * s; } }
      eatTick(e);
      if (!e.got && e.ate && !e.eat && !e.fly && !e.q.length && !e.food.some(f => f.hold) && clock - Math.max(e.ate, e.rubAt || 0) > (e.helped || e.food.every(f => f.used) ? 0.3 : 2.6)) { e.got = clock; e.act[0].jt = clock; say('n_thanks'); }
      if (!e.eat) aside(e, e.act, dt, 1.2);
    },
    tap(e) { e.nagT = 0; },
    horn(e) { e.act[0].jt = clock; },
    help(e) { const f = e.food.find(q => !q.used); if (f) foodGo(e, f); } },
  balloon: { say: 'balloon',
    tick(e, dt) { for (const a of e.act) { a.y += 150 * dt; a.r = Math.sin(clock * 0.9 + a.ph) * 0.06; a.x += Math.sin(clock * 0.5 + a.ph) * 60 * dt; } },
    horn(e) { for (const a of e.act) a.jt = clock; } },
  whale: { say: 'whale',
    on(e) { for (const a of e.act) a.up = 0; snd.cry.spout(); },
    tick(e, dt) { for (const a of e.act) { a.up = Math.min(1, a.up + dt * 0.8); a.y = -2200 + 1950 * (1 - (1 - a.up) ** 3) + Math.sin(clock * 1.8 + a.ph) * 90; a.r = Math.sin(clock * 1.2 + a.ph) * 0.05; } },
    horn(e) { for (const a of e.act) a.jt = clock; snd.cry.spout(); } },
  wave: { say: 'wave',
    tick(e) { e.act[0].r = Math.sin(clock * 6) * 0.09; },
    horn(e) { if (e.n++) { e.act[0].jt = clock; return; } bye(e); saySoon(2, 'wave_ok'); } },
  birds: { say: 'birds', on() { flock.on = true; flock.t = 0; flock.jt = 0; snd.cry.chirp(); }, tick() {}, horn() { flock.jt = clock; snd.cry.chirp(); } },
  gift: { say: 'n_bal',                                  // 풍선에 매달린 선물. 톡 하면 풍선은 날아가고 선물은 떨어져 열림
    tick(e, dt) {
      for (const g of e.act) {
        if (!g.bal) continue;
        const b = g.bal, w = Math.sin(clock * 1.1 + g.ph);
        if (!g.cut) { g.x = b.x = g.x0 + w * 70; g.y = g.y0 + Math.sin(clock * 1.5 + g.ph) * 90; b.y = g.y + 560; g.r = -w * 0.08; b.r = w * 0.05; continue; }
        if (!b.hide) { b.y += 1500 * dt; b.r = Math.sin(clock * 5) * 0.1; if (b.y > 9000) b.hide = true; }
        if (g.hide) continue;
        g.vy -= 6000 * dt; g.y += g.vy * dt; g.r += 1.2 * dt;
        if (g.y > 0) continue;
        g.y = 0; g.hide = true; const [x, y] = mid(g); snd.cry.tada(); buzz(20); burstFx(x, y, 30, [...NOTE, ...GOLD], { k: 'leaf', r: 13, sp: 430, up: 260, g: 420, d: 1.3 }); toPal(g.inn, x, y, Math.max(m0() * 0.1, g.box ? g.box.w * 0.7 : 0));
      }
    },
    tap(e, a) { const g = a.bal ? a : a.box2; if (g.cut) return; g.cut = clock; g.vy = 700; if (!e.n++) say('n_gift'); },
    horn(e) { for (const a of e.act) a.jt = clock; } },
  // ---- 서서 구경 ----
  leap: { say: 'whale', ok: ['wow', 'lever_again'],      // 고래들이 번갈아 풀쩍. 톡 하면 바로 뛰고, 뛰는 중에 톡 하면 한 바퀴 돎
    on(e) { e.act.forEach((a, i) => { a.up = 0; a.j = -1; a.nx = clock + 2 + i * 1.6; }); snd.cry.spout(); },
    tick(e, dt) {
      for (const a of e.act) {
        if (a.up < 1) a.up = Math.min(1, a.up + dt * 0.8);
        const lie = -1300 * a.s - 1200 * (1 - a.up) + Math.sin(clock * 1.8 + a.ph) * 80;
        if (a.j < 0) { a.y = lie; a.r = Math.sin(clock * 1.2 + a.ph) * 0.05; if (e.wait && clock > a.nx) leapGo(a); continue; }
        const q0 = a.j; a.j += dt / 1.45; const q = Math.min(1, a.j);
        a.x += a.dir * 1500 * (q - q0) * (0.6 + a.s * 0.4); a.y = lie + 4 * q * (1 - q) * (1350 + 850 * a.s);
        a.r = (q - 0.5) * 1.1 * a.dir + (a.spin ? q * 6.2832 * a.dir : 0);
        if (a.j >= 1) { a.j = -1; a.dir = -a.dir; a.spin = false; a.nx = clock + 1.6 + Math.random() * 1.6; leapFx(a, 22); snd.cry.splat(); }
      }
      showOk(e, 11);
    },
    tap(e, a) { e.tapAt = clock; a.jt = 0; if (a.j < 0) leapGo(a); else if (a.j < 0.6) a.spin = true; },
    horn(e) { for (const a of e.act) if (a.j < 0) leapGo(a); } },
  egg: { say: 'stop', ok: ['wow', 'lever_again'],        // 알 둥지가 들썩들썩. 톡톡 하면 금이 가고 네 번이면 아기 공룡 셋이 짠
    on(e) { e.nx = Infinity; },
    tick(e) {
      const [nest, mom, ...kids] = e.act;
      if (e.wait && e.nx === Infinity) e.nx = clock + 1.8;
      nest.r = jiggle(nest) * 1.6; nest.ring = !!e.wait && !e.hat; mom.r = Math.sin(clock * 2) * 0.04;
      if (!e.hat && clock > e.nx) eggHit(e);
      if (e.hat) { kids.forEach(a => { a.y = Math.abs(Math.sin(clock * 6 + a.ph)) * 130; a.r = Math.sin(clock * 6 + a.ph) * 0.1; }); mom.y = Math.abs(Math.sin(clock * 4)) * 70; if (clock - e.hat > 5 && clock - (e.tapAt || 0) > 2) e.ok = true; }
    },
    tap(e, a) { e.tapAt = clock; if (a === e.act[0] && clock - (a.sh || -1) > 0.16) eggHit(e); },
    horn(e) { if (!e.hat && e.wait) eggHit(e); } },
  march: { say: 'stop', ok: ['wow', 'lever_again'],      // 동물 친구들이 쿵짝쿵짝 줄지어 건너감. 톡 하면 한 바퀴 돌며 폴짝
    tick(e, dt) {
      const go = e.wait ? 640 : 0, bt = Math.floor(clock * 7 / Math.PI);
      for (const a of e.act) {
        a.x -= go * dt; const q = a.tw ? (clock - a.tw) / 0.55 : 1;
        a.y = Math.abs(Math.sin(clock * 7 + a.ph)) * 95; a.r = Math.sin(clock * 7 + a.ph) * 0.09 - (q < 1 ? q * 6.2832 : 0); a.pv = q < 1 ? 0.5 : 0;
        if (a.x < -4200) a.hide = true;
      }
      if (e.bt !== bt && !e.rel && e.wait) {
        e.bt = bt; snd.clunk(bt % 2 ? 0.2 : 0.38);
        const L = e.act.filter(a => a.box && clock - a.box.at < 0.2 && a.box.x > 0 && a.box.x + a.box.w < W); if (L.length && bt % 2) { const a = L[bt % L.length]; burstFx(a.box.x + a.box.w / 2, a.box.y, 1, NOTE, { k: 'note', r: 17, sp: 70, up: 150, g: -40, d: 1.3 }); }
      }
      if (!e.ok && e.act.every(a => a.x < -1000)) e.ok = true;
    },
    tap(e, a) { a.tw = clock; burstFx(mid(a)[0], mid(a)[1], 4, NOTE, { k: 'note', r: 17, sp: 160, up: 180, g: -30, d: 1.2 }); },
    horn(e) { for (const a of e.act) a.jt = clock; } },
  fire: { say: 'stop', ok: ['wow', 'lever_again'],       // 하늘이 어두워지고 불꽃이 펑펑. 누른 자리에서 터지고, 문지르면 줄줄이
    on(e) { e.wx = wx.now; setWx('night'); e.nx = Infinity; },
    tick(e) {
      if (!e.wait || v > SEG) return;
      if (e.nx === Infinity) e.nx = clock + 0.5;
      if (clock > e.nx && clock - (e.tapAt || -9) > 1.1) { e.nx = clock + (e.rel ? 2.4 : 0.95 + Math.random() * 0.5); boom(W * (0.2 + Math.random() * 0.6), HZ * (0.25 + Math.random() * 0.5)); }
      showOk(e, 10);
    },
    fin() { for (let i = 0; i < 5; i++) boom(W * (0.14 + i * 0.18), HZ * (0.3 + (i % 2) * 0.25), true); },
    off(e) { setWx(e.wx); },
    horn(e) { if (e.wait) { e.tapAt = clock; boom(W * (0.25 + Math.random() * 0.5), HZ * 0.4, true); } } },
  bridge: { say: 'bridge',
    tick(e, dt) {
      for (const a of e.act) {
        const p0 = a.ph; a.ph = (a.ph + dt * a.sp) % 1; const q = a.ph * 1.6;   // 뛰었다가 잠깐 쉼
        a.y = q < 1 ? 4 * q * (1 - q) * 1500 - 560 : -9999; a.r = (q - 0.5) * 2.2 * (a.x < 0 ? -1 : 1);
        if (a.ph < p0 && a.box && clock - a.box.at < 2 && a.box.w > 60) { snd.cry.plop(); burstFx(a.box.x + a.box.w / 2, a.box.y + a.box.h, 5, DROP, { k: 'dot', r: 5, sp: 120, up: 150 }); }
      }
    } },
};
function evStart(e) { e.on = true; const d = EV[e.k]; feel('oh', 1.6, 'yay'); if (d.on) d.on(e); say(...[d.say].flat()); }
function evTick(dt, seg) {
  if (flock.on) { flock.t += dt; if (flock.t > 12) flock.on = false; }
  let horn = false;
  for (const e of evs) {
    if (e.over) continue;
    if (e.k === 'tunnel') { e.on = seg >= e.at && seg <= e.end; if (seg > e.end) e.over = true; continue; }       // 터널 안내는 운전 쪽에서
    if (!e.on) {
      if (DO.includes(e.k) || SHOW[e.k] || seg < e.at) continue;
      e.on = true; const d = EV[e.k]; feel('oh', 1.4, 'yay'); if (d.on) d.on(e); saySoon(3, d.say);
    }
    const d = EV[e.k]; e.t += dt; d.tick(e, dt);
    if (SHOW[e.k] && e.wait && !e.rel && v > SEG * 0.5) e.rel = true;   // 보다가 먼저 떠남
    if (e.wait && !e.rel) {
      e.wt += dt; e.nagT += dt;
      if (e.ok) evDone(e);
      else if (e.wt > (d.wait || 32) && d.help && !(e.rubAt && clock - e.rubAt < 5 && e.wt < 90)) { if (!e.helped) { e.helped = true; d.help(e); } }      // 오래 못 하면 저절로 풀림 (열심히 닦는 중이면 조금 더 기다림)
      else if (d.nag && e.nagT > 9 && !voice.busy && e.nag < 4) { e.nagT = 0; const n = e.nag++; say(typeof d.nag === 'function' ? d.nag(e) : d.nag[n % d.nag.length]); }
    }
    if ((e.k === 'cow' && e.n < 2 && e.wait) || (e.k === 'wave' && !e.n)) horn = true;
    if (seg > e.end) { e.on = false; e.over = true; if (d.off) d.off(e); }
  }
  hornBtn.classList.toggle('hint', horn);
}
let evDoneCount = 0;
function evDone(e) {
  e.rel = true; unlock(); evDoneCount++;
  const extra = !e.helped && !SHOW[e.k] && evDoneCount % 2 === 0 ? ['good'] : [];
  if (EV[e.k].fin) EV[e.k].fin(e);
  const line = [...EV[e.k].ok, ...extra]; if (e.got) saySoon(6, ...line); else say(...line);   // 친구가 하던 말은 끊지 않음
  palHop(); feel('yay', 2.4); if (e.k !== 'red') snd.cry.tada();
  burstFx(W2, HZ + (VH - HZ) * 0.35, 14, GOLD, { r: 11, sp: 320 });
  idle = HINT_IDLE - 2.5; nextHint = HINT_IDLE + 8;
  if (e.helped) { idle = AUTO_GO - 9; nextHint = idle + 60; }   // 저절로 풀어 준 뒤에도 가만히 있으면 금방 저절로 출발
}
function evHorn() { for (const e of evs) if (e.on && !e.over && EV[e.k] && EV[e.k].horn) EV[e.k].horn(e); }

// 같이 타는 친구 둘: 출발역에서 톡 누르면(또는 출발하면) 운전석 왼쪽·오른쪽에 탐
const pals = ['pal', 'pal2'].map((id, k) => { const el = document.getElementById(id); return { k, el, face: el.firstElementChild, right: !!k, who: '', st: 'wait', t: 0, x0: 0, sp: null }; });
// 탄 친구 표정: oh 놀람 · yay 신남 · zz 졸림 (빈 글이면 평소 얼굴). 마을 친구(p_)는 얼굴 그림이 하나뿐이라 몸짓만 바뀜
const MOODS = ['oh', 'yay', 'zz'], DOZE = [10, 15];      // 밤길을 조용히 이만큼 가면 차례로 꾸벅꾸벅
let moodPic = {}, dozeT = 0;
function loadMoods() {                                   // 지금 탄 둘의 얼굴만 들고 있음
  const old = moodPic; moodPic = {};
  for (const w of trip.pals) if (PALS.includes(w)) for (const m of MOODS) { const k = m + '_' + w; moodPic[k] = old[k] || Object.assign(new Image(), { src: imgUrl(k) }); }
}
function feel(m, sec, then = '', list = pals) { dozeT = 0; for (const p of list) { p.m = m; p.mT = clock + sec; p.then = then; } }
function palMood(p) {
  if (p.st !== 'in') return '';
  if (p.m && clock >= p.mT) { p.m = p.then; p.then = ''; p.mT = clock + 1.5; }   // 놀란 다음엔 신남
  return p.m || (ask.wait ? 'yay' : dozeT > DOZE[p.right ? 1 : 0] ? 'zz' : '');
}
function palFace(p) {
  const m = palMood(p); if (m === p.mood) return;
  const i = m && moodPic[m + '_' + p.who]; if (i && !(i.complete && i.naturalWidth)) return;   // 아직 덜 받은 얼굴이면 평소 얼굴 그대로
  p.mood = m; p.el.dataset.mood = m; p.face.style.backgroundImage = `url(${i ? i.src : imgUrl(picOf(p.who))})`;
}
function palReset() { for (const p of pals) { p.who = trip.pals[p.k]; p.sp = palSps[p.k]; p.st = 'wait'; p.t = 0; p.x0 = p.sp.x; p.el.classList.remove('in', 'hop', 'off'); p.m = p.then = p.mood = p.el.dataset.mood = ''; p.mT = 0; } dozeT = 0; loadMoods(); }
palReset();
for (const p of pals) if (GUEST.includes(p.who)) { p.st = 'in'; p.sp.hide = true; p.sp.ring = false; p.face.style.backgroundImage = `url(${imgUrl(picOf(p.who))})`; p.el.classList.add('in'); }   // 마을에서 태우고 온 친구는 처음부터 앉아 있음
function palBoard(p) {
  if (p.st !== 'wait') return false;
  const o = pals[1 - p.k];                             // 먼저 탄 친구가 왼쪽 자리 (오른쪽에 앉으면 기다리는 친구를 가릴 수 있음)
  if (o.st === 'wait' && p.right) { [p.el, o.el] = [o.el, p.el]; [p.face, o.face] = [o.face, p.face]; p.right = false; o.right = true; }
  p.st = 'board'; p.t = 0; p.sp.ring = false; p.sp.hop = false; p.sp.jt = 0; snd.cry.boing();
  p.face.style.backgroundImage = `url(${imgUrl(picOf(p.who))})`;
  return true;
}
const palAll = () => pals.filter(palBoard).map(p => 'on_' + p.who);   // 아직 안 탄 친구 모두 태우고 그 이름 말을 돌려줌
// 「탔어요」 하고 울 차례인 친구를 누르면 폴짝 뛰기만(여기서 또 울리면 말과 겹침)
function cryPal(who) { if (!voice.due(who)) snd.cry.friend(who); }
function palTap(p) { if (!palBoard(p)) return; buzz(15); say(/^on_/, 'on_' + p.who, pals.some(q => q.st === 'wait') ? 'ride' : 'lever'); }
function hop(list) {
  const on = list.filter(p => p.st === 'in'); if (!on.length) return;
  const zz = on.filter(p => p.mood === 'zz'); if (zz.length) feel('oh', 0.9, '', zz);   // 자다가 폴짝 뛰면 깜짝 깸
  on.forEach(p => p.el.classList.remove('hop')); void app.offsetWidth; on.forEach(p => p.el.classList.add('hop'));
}
const palHop = () => hop(pals);
const rideKey = () => { const p = pals.find(q => q.st === 'wait'); return p ? 'ride:' + p.who : 'ride'; };
// 도착: 내려서 플랫폼 친구들과 함께 폴짝. 아이가 톡 하거나, 5초 동안 안 누르면 저절로(self). 가고 싶던 곳에 온 친구는 크게 세 번 뛰고 하트
function palOff(p, self) {
  if (p.st !== 'in') return;
  const glad = p.who === ask.glad;
  p.st = 'off'; p.el.classList.remove('in', 'hop', 'off'); snd.cry.boing(); if (!self) buzz(15);
  const left = -Math.min(1750, W2 * 0.74 / (DEPTH / (6 * SEG) * U));   // 왼쪽 친구는 고르기 단추에 안 가리는 자리
  const off = actor(Math.min(segs.length - 1, Math.floor(pos / SEG) + 6), 'friend', p.right ? 800 : left, { who: p.who, hop: true, ph: p.right ? 2 : 0.7 }); off.jt = clock;
  if (glad) { off.jt = 0; off.glad = clock; ask.heart = off; snd.cry.tada(); }
  ask.offBy = clock + (self ? 0.7 : 5); ask.doneAt = Math.max(ask.doneAt, clock + (glad ? 1.5 : 0.9) + (HOST === 'party' ? 0.6 : 0));   // 둘을 빨리 내려도 도착 인사와 폴짝이 안 잘리게
}
function palTick(dt) {
  dozeT = night && !ask.wait && !fork.open && !evs.some(e => e.on && !e.over) ? dozeT + dt : 0;
  for (const p of pals) {
    const sp = p.sp;
    if (p.st === 'wait') { sp.ring = v === 0; if (v > SEG * 0.4) palBoard(p); }
    else if (p.st === 'board') {
      p.t += dt / 0.6; const q = Math.min(1, p.t), to = p.right ? 420 : -260;
      sp.x = p.x0 + (to - p.x0) * q; sp.y = Math.sin(q * Math.PI) * 520 + q * 240; sp.r = -q * 0.35;
      if (q >= 1) { sp.hide = true; p.st = 'in'; p.el.classList.add('in'); snd.cry.pop(); if (v === 0 && pals.every(x => x.st === 'in')) { idle = HINT_IDLE - 1; nextHint = HINT_IDLE + 9; } }
    }
    p.el.classList.toggle('run', v > SEG * 2); palFace(p);
  }
}
for (const { el, face } of pals.map(p => ({ el: p.el, face: p.face }))) {   // 자리는 그대로, 앉은 친구는 바뀔 수 있음
  face.addEventListener('animationend', () => el.classList.remove('hop'));
  el.addEventListener('pointerdown', e => {
    const p = pals.find(x => x.el === el);
    e.preventDefault(); if (p.st !== 'in') return;
    if (ask.wait) { palOff(p); return; }                 // 도착: 톡 하면 내림
    hop([p]); feel('yay', 1.3, '', [p]); cryPal(p.who); buzz(10);
    const r = el.getBoundingClientRect(), q = app.getBoundingClientRect();
    burstFx(r.left - q.left + r.width / 2, r.top - q.top + r.height * 0.3, 8, HEART, { k: 'heart', r: 10, g: -80, up: 120, sp: 130 });
  });
}

// 풍경 누르기: 친구 태우기, 쓰러진 나무 치우기, 동물·열기구·물고기는 폴짝, 나무·집·꽃은 흔들. 문지르면 빗방울과 앞유리 얼룩이 닦임
const rubs = new Map();                                  // 손가락마다 마지막 자리를 따로 기억
const LEAVES = { gold: ['#f2c53d', '#e0a92e'], autumn: ['#f0913a', '#d9632c'], pink: ['#ffa9c6', '#ffd0de'], snow: ['#fff', '#dcefff'] };
let landAt = 0;
function hitOf(list, x, y) {                             // 가까이 있는 것부터
  for (let i = hits.length - 1; i >= 0; i--) {
    const sp = hits[i], b = sp.box, cut = (SLIM[sp.k] || 0) * b.w;
    if (list[sp.k] && near(b, x, y, sp.ev ? 34 : 14) && x > b.x + cut - 14 && x < b.x + b.w - cut + 14) return sp;
  }
}
function landTap(sp, c, x, y) {
  sp.sh = clock; buzz(8);
  if (clock - landAt > 0.15) { landAt = clock; snd.cry[c](); }
  if (c === 'leaves') burstFx(x, y, 7, sp.k === 'snowtree' ? LEAVES.snow : LEAVES[sp.t] || LEAF, { k: 'leaf', r: 10, sp: 130, up: 60, g: 260, d: 1.2 });
  else { if (LAND[sp.k]) sp.jt = clock; burstFx(x, y, 7, GOLD); }
}
const onTree = (tr, x, y) => tr && near(tr.act[0].box, x, y, 60);
const near = (b, x, y, m) => !!b && clock - b.at < 0.3 && x > b.x - m && x < b.x + b.w + m && y > b.y - m && y < b.y + b.h + m;
const treeOn = () => evs.find(e => e.k === 'tree' && e.on && !e.over && !e.ok);
cv.addEventListener('pointerdown', e => {
  if (!running) return;
  e.preventDefault();
  const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  rubs.set(e.pointerId, { x, y, d: 0, type: e.pointerType }); rubGlass(x, y);
  if (rubMud(x, y, x, y, true)) { snd.cry.wipe(); buzz(10); return; }
  if (handDown(rubs.get(e.pointerId), x, y)) return;
  const tr = treeOn();
  if (onTree(tr, x, y)) { if (clock - (tr.act[0].sh || -1) > 0.16) treeHit(tr); return; }
  if (evs.some(q => SHOW[q.k] && q.on && q.rel)) idle = Math.min(idle, HINT_IDLE);   // 구경거리와 더 노는 중이면 재촉하지 않음
  const fw = fireOn(); if (fw) { fw.tapAt = clock; boom(x, y, false, true); buzz(10); return; }
  const wait = pals.filter(p => p.st === 'wait' && near(p.sp.box, x, y, 40)).sort((a, b) => Math.abs(mid(a.sp)[0] - x) - Math.abs(mid(b.sp)[0] - x))[0];
  if (wait) { palTap(wait); return; }
  if (flock.on) { const [fx0, fy0, z] = flockLead(); if (x > fx0 - z * 3.4 && x < fx0 + z && Math.abs(y - fy0) < z * 1.6) { flock.jt = clock; snd.cry.chirp(); burstFx(x, y, 8, GOLD); return; } }
  const sp = hitOf(TAP, x, y);
  if (sp) {
    const c = TAP[sp.k]; sp.jt = clock; buzz(10);
    if (sp.ev) for (const q of evs) if (q.on && !q.over && EV[q.k] && EV[q.k].tap && q.act.includes(sp)) EV[q.k].tap(q, sp);
    if (c === 'friend') cryPal(sp.who || sp.k); else snd.cry[c](sp.who || sp.k);
    burstFx(x, y, 8, c === 'spout' || c === 'plop' ? DROP : GOLD, { k: c === 'spout' || c === 'plop' ? 'dot' : 'star' });
    return;
  }
  const s1 = hitOf(LAND, x, y), s2 = s1 || hitOf(BIG, x, y);
  leverCall();
  if (s2) landTap(s2, LAND[s2.k] || BIG[s2.k], x, y);
  else burstFx(x, y, 4, ['#fff', '#fff6c8'], { k: 'dot', r: 6, sp: 95, up: 30, g: 120, d: 0.5 });   // 빈 곳은 손끝에 조용히 톡
});
cv.addEventListener('pointermove', e => {
  const rub = rubs.get(e.pointerId); if (!rub) return;
  const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  const wet = rubMud(rub.x, rub.y, x, y); if (!wet) { rubGlass(x, y); handMove(rub, x, y); }
  rub.d += Math.hypot(x - rub.x, y - rub.y); rub.x = x; rub.y = y;
  const tr = treeOn();                                 // 톡톡 대신 문질러도 나무가 치워짐
  if (rub.d > 130) { rub.d = 0; const fw = fireOn(); if (fw) { fw.tapAt = clock; boom(x, y, false, true); } else if (wet) { snd.cry.wipe(); buzz(8); } else if (onTree(tr, x, y)) treeHit(tr); }
});
for (const n of ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture']) cv.addEventListener(n, e => { handUp(rubs.get(e.pointerId)); rubs.delete(e.pointerId); });

// 시험 여행: 여섯 번이면 사건 열일곱 가지와 날씨를 다 볼 수 있음
const TOUR = [
  { force: ['cow', 'balloon', 'red'], wx: 'rain' }, { force: ['tree', 'wave', 'duck'], wx: 'snow' },
  { force: ['tunnel', 'bridge', 'whale'], wx: 'night', a: 'sea' }, { force: ['birds', 'mud', 'cow'], wx: 'rainbow', a: 'field' },
  { force: ['leaf', 'cloud', 'ice'], wx: 'sunny', a: 'snow' }, { force: ['feed', 'gift', 'snowman'], wx: 'snow', a: 'snow' },
];
let tourN = 0;

// ---------- 8) 화면 연결 ----------
const knob = leverEl.querySelector('.knob');
const lightBtn = document.getElementById('light');
const needle = document.getElementById('needle');
let lvRange = 100, drag = null, needleA = -95;
const grips = new Map();                                 // 레버에 닿은 손마다 따로 기억. drag = 그중 지금 레버를 움직이는 손
function letGo() { drag = null; grips.clear(); }
let hot = 0, hotAt = -9, boost = 0, urged = false, starAt = -9;   // hot = 이어서 두드린 횟수, boost = 힘내서 달리는 때까지
// 엉뚱한 곳을 눌러 보는 아이: 출발할 때면 레버가 바로 빛나서 알려 줌
function leverCall() { if (v === 0 && lever === 'up' && !locked && !fork.open && !showNow() && !pals.some(p => p.st === 'wait')) idle = Math.max(idle, HINT_IDLE + 0.01); }
// 달리는 중에 레버를 두드리면 멈추지 않고 칙칙폭폭 힘내서 더 빨리
function chugga() {
  boost = clock + 1.3; snd.chuff(CHUFFV, hot % 4, 0.3); chuffPh = 0; puff(true); buzz(12); knobPoke(1);
  for (const x of [0.36, 0.64]) burstFx(W * x, VH * 0.97, 4, ['#fff', '#eef4fa', '#dfe9f2'], { k: 'dot', r: 17, sp: 130, up: 170, g: -90, d: 0.8 });
  if (hot % 4 === 0) palHop();
  if (hot === 8) { snd.horn(); burstFx(W2, HZ, 16, GOLD, { r: 12, sp: 340 }); feel('yay', 2); if (!voice.busy && !fastSaid) { fastSaid = true; say('fast'); } }
}
function knobPoke(p) { knobTo(p ? 0.8 : 0.2, true); setTimeout(() => { if (!drag) knobTo(lever === 'down' ? 1 : 0, true); }, 110); }
// 잠긴 레버를 두드리면 별이 지금 할 일로 날아가 알려 줌
function pointTo() {
  if (clock - starAt < 0.9) return;
  const c = cv.getBoundingClientRect(), mid2 = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, on = ([x, y]) => [x + c.left, y + c.top];
  let t = null;
  if (ask.wait) { const p = offList()[0]; t = p && mid2(p.el); }
  else if (ask.open) t = mid2(document.getElementById(ask.kind ? 'ask-play' : 'ask-other'));
  else {
    const w = evs.find(q => q.wait && !q.ok); if (!w || w.k === 'red') return;
    if (w.k === 'cow') t = mid2(hornBtn);
    else if (w.k === 'cloud') { const b = w.puffs.findLast(q => !q.off); t = b && on(puffBox(b)); }
    else if (w.k === 'feed') { const f = w.food.find(q => !q.used); t = f && on(foodBox(f)); }
    else if (w.k === 'mud') { const b = w.blots.find(q => !q.gone); t = b && on([b.x * W, b.y * VH]); }
    else { const a = w.act.find(q => q.ring) || w.act.find(q => q.box && q.box.x > 0 && q.box.x + q.box.w < W); t = a && on(mid(a)); }
  }
  if (!t) return;
  starAt = clock; const [x0, y0] = mid2(knob), el = document.createElement('div'); el.className = 'flystar';
  el.innerHTML = '<svg viewBox="0 0 100 100"><path d="M50 6l13 28 31 4-23 21 6 31-27-15-27 15 6-31L6 38l31-4z" fill="#ffe14a" stroke="#fff" stroke-width="7" stroke-linejoin="round"/></svg>';
  app.appendChild(el);
  const at = (x, y, s, r) => `translate(${x}px,${y}px) translate(-50%,-50%) scale(${s}) rotate(${r}deg)`;
  const an = el.animate([{ transform: at(x0, y0, 0.4, 0) }, { transform: at((x0 + t[0]) / 2, Math.min(y0, t[1]) - 70, 1.1, 200), offset: 0.5 }, { transform: at(t[0], t[1], 1.5, 360), offset: 0.85 }, { transform: at(t[0], t[1], 2.1, 380), opacity: 0 }], { duration: 850, easing: 'ease-in-out' });
  const end = () => el.remove(); an.onfinish = end; an.oncancel = end;
}
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const buzz = ms => {
  try {
    const feedback = HOST && window.parent.APP?.vibration;
    if (feedback) return feedback.pulse(Math.min(55, ms * 3));
    navigator.vibrate?.(ms);
  } catch (e) { /* 안 되는 폰 */ }
};

function knobTo(p, anim) {
  knob.style.transition = anim ? 'transform .18s cubic-bezier(.3,1.4,.5,1)' : 'none';
  knob.style.transform = `translateY(${p * lvRange}px)`;
  knob.dataset.p = p;
}
function setLever(s, auto) {
  if (lever === s) { if (!drag) knobTo(s === 'down' ? 1 : 0, true); return; }
  const wasStopped = v < 5;
  lever = s; leverEl.classList.toggle('go', s === 'down');
  if (!auto) { snd.clunk(); buzz(15); }
  if (s === 'down' && !auto && wasStopped && Math.abs(pos - STOP_SEG * SEG) < 1) remember();   // 도착 전에 나가도 다음엔 다른 여행이 나오게, 떠날 때도 적어 둠
  if (s === 'down' && !auto) { if (fork.open) leaveFork(); else if (wasStopped) { cue('depart'); say(/^on_/, 550, ...palAll(), 'go'); } }
  if (!drag) knobTo(s === 'down' ? 1 : 0, true);
  idle = 0;
}
leverEl.addEventListener('pointerdown', e => {
  if (!running) return;
  e.preventDefault();
  try { leverEl.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
  hot = clock - hotAt < 0.9 ? hot + 1 : 1; hotAt = clock;
  const g = { flip: 0, type: e.pointerType, y0: e.clientY, y: e.clientY, p0: Number(knob.dataset.p || 0), moved: false, dead: locked, tug: false, ask: ask.open && clock - ask.at > 0.7 };   // 잠긴 동안 잡은 손은 풀린 뒤에도 출발시키지 않음
  grips.set(e.pointerId, g);
  if (!drag || Math.abs(drag.y - drag.y0) < 24) { if (drag) drag.y0 = drag.y; drag = g; }   // 다른 손이 얹혀만 있으면 새로 잡은 손이 이어받고, 끌고 있는 중이면 그 손을 그대로 둠
  idle = 0;
});
leverEl.addEventListener('pointermove', e => {
  const g = grips.get(e.pointerId); if (!g) return;
  g.y = e.clientY;
  if (g !== drag) {                                    // 다른 손도 8px 넘게 움직이면 이어받음 (얹혀 있는 손바닥의 떨림은 무시)
    const far = Math.abs(g.y - g.y0); if (far <= 8) return;
    if (locked) { if (drag && far < Math.abs(drag.y - drag.y0)) return; }   // 잠겨 있을 땐 더 멀리 당긴 손
    else { if (drag) drag.y0 = drag.y; g.p0 = Number(knob.dataset.p || 0); }   // 지금 손잡이 자리에서부터 이어서
    drag = g;
  }
  const dy = drag.y - drag.y0;
  if (Math.abs(dy) > 8) drag.moved = true;
  if (locked || drag.dead) {                           // 잠겨 있으면 조금만 따라오다가 놓으면 통 튕겨 돌아감. 고르기 단추가 나온 뒤에 새로 잡아 끝까지 당기면 다른 길로 떠남
    const down = lever === 'down', q = clamp((down ? -dy : dy) / lvRange, 0, 1), part = drag.ask ? 1 : 0.25;
    knobTo(down ? 1 - q * part : q * part, false);
    if (q > 0.35 && !drag.tug) { drag.tug = true; snd.clunk(0.45); buzz(10); }
    if (drag.ask && q > 0.85) pickAgain(true);
    return;
  }
  const p = clamp(drag.p0 + dy / lvRange, 0, 1);
  knobTo(p, false);
  if (p > 0.6 && lever === 'up') { drag.flip++; setLever('down'); }
  else if (p < 0.4 && lever === 'down' && hot < 3 && drag.flip < 3) { drag.flip++; setLever('up'); }   // 마구 두드리거나 위아래로 흔드는 중에는 멈추지 않음
});
// 잠긴 레버를 톡 하거나 당겼을 때: 지금 무엇을 할지 다시 알려 줌
function leverAsk() {
  pointTo();
  if (ask.wait) { hop(offList().slice(0, 1)); if (!voice.busy) say('off'); return; }
  if (ask.open) { if (!voice.busy) say(ask.kind ? 'play' : 'again_ask'); return; }   // 도착해선 먼저 다음 여행을 골라야 함
  const w = evs.find(q => q.wait && !q.ok); if (!w) return;
  for (const a of w.act) if (w.k === 'duck') a.jt = clock; else a.sh = clock;
  if (w.k === 'mud') w.shake = clock;
  if (!voice.busy) { w.nagT = 0; say(EV[w.k].say); }
}
function leverEnd(e) {
  const g = grips.get(e.pointerId); grips.delete(e.pointerId);
  if (!g || g !== drag) return;
  const up = e.type === 'pointerup', tap = !drag.moved && up, held = drag.dead || locked, wild = hot > 2 || drag.flip > 2;   // 취소된 손길은 누른 걸로 치지 않음
  drag = null;
  if (tap && !held) { if (lever === 'up') setLever('down'); else { chugga(); return; } }   // 톡은 언제나 '가자!'. 멈추는 것은 위로 밀어 올릴 때만
  else if (up && held) { leverAsk(); if (tap) { snd.clunk(0.4); knobPoke(lever === 'down' ? 1 : 0); return; } }
  else if (up && wild && lever === 'up') setLever('down');
  else if (up && wild) { chugga(); return; }
  knobTo(lever === 'down' ? 1 : 0, true);
}
leverEl.addEventListener('pointerup', leverEnd);
leverEl.addEventListener('pointercancel', leverEnd);
leverEl.addEventListener('lostpointercapture', leverEnd);
leverEl.addEventListener('keydown', e => {
  if (!running || locked) return;
  if (e.key === 'ArrowDown') setLever('down');
  else if (e.key === 'ArrowUp') setLever('up');
  else if (e.key === ' ' || e.key === 'Enter') setLever(lever === 'up' ? 'down' : 'up');
  else return;
  e.preventDefault();
});

let hornAt = 0;
hornBtn.addEventListener('pointerdown', e => {
  e.preventDefault();
  if (!running) return;
  const now = performance.now(); if (now - hornAt < 250) return; hornAt = now;
  snd.horn(true); buzz(10); feel('yay', 0.9); evHorn(); palHop(); puff(true);
  hornBtn.classList.add('on'); clearTimeout(hornT); hornT = setTimeout(hornUp, 3400);   // 손 떼는 걸 놓쳐도 저절로 풀림
});
let hornT = 0;
function hornUp() {
  snd.hornOff(); clearTimeout(hornT);
  hornT = setTimeout(() => hornBtn.classList.remove('on'), Math.max(0, hornAt + 260 - performance.now()));
}
for (const n of ['pointerup', 'pointercancel', 'pointerleave']) hornBtn.addEventListener(n, hornUp);
lightBtn.addEventListener('pointerdown', e => {
  e.preventDefault();
  if (!running || !lightBtn.classList.contains('show')) return;
  headOn = !headOn; snd.click(); buzz(10);
  if (headOn && !arriving && !ask.wait && !ask.open) say(/^tunnel_in$/, 'light_on');   // 도착 인사는 끊지 않음
});
// 첫 손가락(isPrimary)인데 같은 종류의 옛 기록이 남아 있으면, 떼는 걸 놓친 유령이라 지움 (기차는 따로 열린 문서라 앱의 손가락 정리가 닿지 않음)
document.addEventListener('pointerdown', e => {
  if (!e.isPrimary) return;
  for (const [id, r] of rubs) if (r.type === e.pointerType) rubs.delete(id);
  for (const [id, g] of grips) if (g.type === e.pointerType) { grips.delete(id); if (g === drag) { drag = null; knobTo(lever === 'down' ? 1 : 0, true); } }
}, true);
document.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('gesturestart', e => e.preventDefault());

// 시험용 패널
testBtn.addEventListener('click', () => { testPanel.hidden = !testPanel.hidden; });
testPanel.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.t === 'wx') { trip.wxOn = true; trip.wx = WX[(WX.indexOf(wx.now) + 1) % WX.length]; setWx(trip.wx); }
  else if (t.dataset.t === 'tour') {
    if (!running) return;
    reset(TOUR[tourN]); tourN = (tourN + 1) % TOUR.length; t.textContent = `시험 여행 ${tourN + 1}/${TOUR.length}`; testPanel.hidden = true; say('ride');
  }
  else if (t.dataset.t === 'reset') reset();
  else if (t.dataset.t === 'mute') { snd.mute(!snd.muted); if (snd.muted) say(); t.textContent = snd.muted ? '소리 켜기' : '소리 끄기'; }
});
{ const mb = testPanel.querySelector('[data-t="mute"]'); if (mb && snd.muted) mb.textContent = '소리 켜기'; }

function begin() {
  snd.init();
  document.getElementById('start').hidden = true;
  running = true; idle = 0; cheer = true; cheerOff = 70;
  last = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);   // 그림을 기다리는 사이 앱을 나갔다 오면 그리기가 꺼져 있음
  const t0 = performance.now();
  (function hi() {
    if (said) return;                                  // 그새 아이가 친구를 눌러 다른 말을 했으면 인사는 안 함
    if (hostTalk() && performance.now() - t0 < 12000) setTimeout(hi, 150);
    else if ((HOST === 'party' && !GUEST.length) || FROM) say('ride'); else say('hello', pals.some(p => p.st === 'wait') ? 'ride' : 'lever');   // 마을에서 온 친구가 다 앉아 있으면 곧바로 레버 이야기
  })();
  snd.loadCries(); voice.pre().catch(() => {});
}
document.getElementById('go').addEventListener('click', () => {
  try { const fs = app.requestFullscreen && app.requestFullscreen(); if (fs && fs.catch) fs.catch(() => {}); } catch (e) { /* 안 되면 그대로 */ }
  begin();
});
// 앱 안에서는 「눌러서 시작」과 시험 단추 없이, 그림이 다 오면(늦어도 4초) 바로 시작
if (HOST) {
  document.documentElement.classList.add('host');
  for (const n of ['pointerdown', 'pointerup', 'touchend', 'click']) document.addEventListener(n, () => { if (running) snd.init(); }, true);   // 소리가 막혀 있었으면 손길에 깨움 (크롬은 손을 뗄 때 허락함)
  const t0 = performance.now();
  (function wait() {
    if (document.hidden) { document.addEventListener('visibilitychange', wait, { once: true }); return; }   // 안 보이는 동안 뒤에서 혼자 말하지 않게
    if (performance.now() - t0 > 4000 || Object.values(IMG).every(o => o.ok)) begin(); else setTimeout(wait, 60);
  })();
}

function resize() {
  const r = app.getBoundingClientRect();
  W = Math.max(1, r.width); H = Math.max(1, r.height);
  const land = W > H;
  const d = clamp(land ? H * 0.36 : H * 0.3, land ? 120 : 170, land ? 190 : 260);
  document.documentElement.style.setProperty('--d', d + 'px');
  VH = Math.max(80, Math.ceil(H - d + 26));            // 화면이 잠깐 아주 작아져도 그림이 깨지지 않게
  dpr = Math.min(window.devicePixelRatio || 1, dprCap);
  cv.width = Math.round(W * dpr); cv.height = Math.round(VH * dpr);
  cv.style.width = W + 'px'; cv.style.height = VH + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  W2 = W / 2; U = Math.min(W / 2, VH * 0.9); HZ = (VH - 26) * 0.42;
  skyGrad = null; sizeFork();
  requestAnimationFrame(() => {
    lvRange = Math.max(20, leverEl.clientHeight - knob.offsetHeight); leverEl.style.setProperty('--lv', lvRange + 'px');
    knobTo(lever === 'down' ? 1 : 0, false);
  });
}
window.addEventListener('resize', resize);

// 폰이 버거워하면 그림 정밀도를 두 단계까지 낮춤
let last = 0, raf = 0, fpsN = 0, fpsT = 0, slow = 0, quality = 0, dprCap = 2;
function lowerQuality() {
  quality++;
  if (quality === 1) { DRAW = 110; dprCap = 1.5; }
  else { DRAW = 80; dprCap = 1; }
  resize();
}
function frame(ts) {
  raf = requestAnimationFrame(frame);      // 먼저 다음 장면을 예약: 한 장면이 잘못돼도 멈추지 않음
  const real = last ? (ts - last) / 1000 : 0.016, dt = Math.min(0.05, real); last = ts;
  if (running) update(dt);
  const seen = W > 40 && H > 40;           // 화면이 잠깐 거의 없어지면 그리기는 쉼
  if (seen && !fork.open) render();        // 갈림길 화면이 덮고 있을 땐 바깥은 안 그림
  if (seen && (fork.open || fork.closing)) drawFork();
  const target = -95 + 185 * (v / MAX_V);
  needleA += (target - needleA) * Math.min(1, dt * 8);
  needle.setAttribute('transform', `rotate(${needleA.toFixed(1)} 50 56)`);
  audioTick(dt); cabTick(dt);
  fpsN++; fpsT += real;
  if (fpsT >= 1) {
    if (!testPanel.hidden) fpsEl.textContent = `초당 ${fpsN}장 · 화질 ${['높음', '보통', '낮음'][quality]}`;
    slow = running && fpsN < 45 ? slow + 1 : 0;
    if (slow >= 3 && quality < 2) { slow = 0; lowerQuality(); }
    fpsN = 0; fpsT = 0;
  }
}
const trainHush = () => { running = false; cancelAnimationFrame(raf); ask.tok++; fadeEl.classList.remove('on'); soon = null; say(); snd.hushAll(); snd.rumble(0); snd.suspend(); };
document.addEventListener('visibilitychange', () => {
  cancelAnimationFrame(raf);
  if (document.hidden) { if (turn) turn();              // 「다른 길로」를 누르자마자 가려지면 새 길을 바로 깔아 둠 (안 그러면 단추 없는 역에 갇힘)
    letGo(); rubs.clear(); knobTo(lever === 'down' ? 1 : 0, false); ask.tok++; fadeEl.classList.remove('on'); soon = null; say(); snd.hushAll(); snd.rumble(0); snd.suspend(); }
  else { last = 0; snd.resume(); if (running) raf = requestAnimationFrame(frame); }
});
window.addEventListener('pagehide', trainHush);

resize();
raf = requestAnimationFrame(frame);

// 시험 도구용 (화면에는 영향 없음)
window.__train = {
  update, render, reset, setLever, setWx, buildTrip, openFork, chooseFork: pickFork, pickAgain, pickPlay, say, evHorn, treeHit, palAll, TOUR, wx, fx, glass, flock, pals, pal: pals[0], hush: trainHush,
  get segs() { return segs; }, get evs() { return evs; }, get hits() { return hits; }, get palSp() { return palSps[0]; },
  jump: (n, sp) => { n = clamp(Math.floor(n) || 0, 0, segs.length - DRAW - 3); arriving = false; closeFork(true); hideAsk(); ask.tok++; if (locked) unlock(); evs.forEach(e => { e.wait = false; if (e.at < n) { e.on = false; e.over = true; } }); pos = n * SEG; v = sp || 0; stopIdx = stops.findIndex(s => s.seg * SEG >= pos - 1); if (stopIdx < 0) stopIdx = stops.length; lastSegIdx = n; },
  state: () => ({ pos, v, lever, arriving, locked, headOn, inTunnel, seg: Math.floor(pos / SEG), len: segs.length, trip, stops, stopIdx, forks, tunnels, forkOpen: fork.open, pick: fork.pick, ask: ask.open, cheer, voiceBusy: voice.busy }),
};
}

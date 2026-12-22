/* 새 기차 3단계 시험판 — Canvas 2D 원근 선로
   1) 설정  2) 선로 만들기(여행·갈림길·사건 자리)  3) 그리기(하늘·날씨·선로·풍경·터널)  4) 운전(레버·속도·정차)
   5) 소리·목소리  6) 갈림길 화면·도착  7) 사건·날씨·친구  8) 화면 연결 */
{
'use strict';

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
const HINT_IDLE = 6;          // 멈춘 채 몇 초 지나면 레버 힌트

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
const KINDS = ['sea', 'snow', 'dino', 'field'];
const SCENIC = ['farm', 'hill', 'village', 'autumn', 'forest'];
const NAME = { sea: '바다', snow: '눈나라', dino: '공룡나라', field: '들판' };
// 역 친구 [큰 친구, 크기, 작은 친구, 크기] — 역 건물이 다 보이도록 큰 친구는 건물 왼쪽, 작은 친구는 앞쪽
const FRIENDS = { sea: ['deer', 1, 'rabbit', 1], snow: ['deer', 1, 'rabbit', 1], dino: ['dino', 0.6, 'egg', 0.85], field: ['cow', 0.95, 'rabbit', 1] };

// 사건 열 가지: 할 일 다섯, 구경 다섯. 한 여행에 3~4개, 지난 여행에 나온 것은 뺌
const DO = ['cow', 'red', 'tunnel', 'tree', 'duck'], SEE = ['balloon', 'whale', 'wave', 'birds', 'bridge'];
const NOT_IN = { cow: ['sea', 'snow', 'dino'], tree: ['sea'], bridge: ['sea'] };   // 안 어울리는 동네
const PALS = ['rabbit', 'puppy', 'tiger', 'giraffe', 'raccoon', 'penguin'];        // 같이 타는 친구
// 마을(world/)에서 태우고 온 친구: 주소의 ?pals=panda,cat. 앞의 둘까지 처음부터 앉아 있음. 그림은 img/p_<이름>.webp(tools/world/train_pals.py)
const TOWN = { bear: '곰이', cat: '고양이가', chick: '병아리가', crab: '꽃게가', deer: '사슴이', dolphin: '돌고래가', elephant: '코끼리가', fish: '물고기가', fox: '여우가', koala: '코알라가', lion: '사자가',
  monkey: '원숭이가', octo: '문어가', panda: '판다가', pig: '돼지가', shark: '상어가', sheep: '양이', squirrel: '다람쥐가', turtle: '거북이가', whale: '고래가', yuju: '유주가' };
const GUEST = [...new Set((new URLSearchParams(location.search).get('pals') || '').split(','))].filter(p => PALS.includes(p) || Object.hasOwn(TOWN, p)).slice(0, 2);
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
  if (going) { palSps = trip.pals.map((who, k) => actor(b + (k ? 40 : 37), 'friend', k ? 1080 : 1440, { who, hop: true, ph: k ? 0 : 1.3, s: k ? 1.15 : 1 })); return b; }
  clearSide(b + 31, b + 36, 2400);                     // 내린 친구가 설 자리
  const [big, bs, small, ss] = FRIENDS[kind];
  put(b + 40, big, 1100, { onPlat: true, hop: true, ph: 0, s: bs });
  if (trip.pals.includes(small)) actor(b + 37, 'friend', 1420, { who: ['tiger', 'giraffe', 'penguin'].find(p => !trip.pals.includes(p)), hop: true, ph: 1.3 });
  else put(b + 37, small, 1420, { onPlat: true, hop: true, ph: 1.3, s: ss });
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
function actor(i, k, x, o) { const sp = Object.assign({ k, x, s: 1, v: 0, ev: true }, o); segs[i].spr.push(sp); return sp; }
function clearSide(a, b, w) { for (let i = a; i <= b; i++) segs[i].clr = w; }
function canEv(k, zone, pre) {
  if (evs.some(e => e.k === k)) return false;
  if (k === 'tunnel') return pre;                      // 터널은 갈림길 앞 숲에만
  if (k === 'whale') return zone === 'sea';
  if (k === 'birds' && trip.wx === 'night') return false;
  return !(NOT_IN[k] && NOT_IN[k].includes(zone));
}
const fresh = zone => [...DO, ...SEE].filter(k => canEv(k, zone, false) && !lastEvs.includes(k)).length;
function firstTwo(types) {
  let ks = [];
  for (let n = 0; n < 80; n++) {
    if (n === 40) trip.nJ = 1;                          // 새 사건이 모자라는 드문 날은 갈림길을 하나만
    evs = []; ks = types.map(t => { const k = chooseEv(t, '', true); evs.push({ k }); return k; });
    if (KINDS.every(z => z === trip.from || fresh(z) >= trip.nJ)) break;
  }
  evs = []; return ks;
}
function chooseEv(kind, zone, pre) {
  const want = trip.force && trip.force[evs.length];
  if (want && canEv(want, zone, pre)) return want;
  const a = kind === 'do' ? DO : SEE, b = kind === 'do' ? SEE : DO;
  for (const [list, strict] of [[a, true], [b, true], [a, false], [b, false]]) {
    const c = list.filter(k => canEv(k, zone, pre) && !(strict && lastEvs.includes(k)));
    if (c.length) return c.includes('whale') && rnd() < 0.5 ? 'whale' : pick(c);   // 고래는 바다에서만 나오니 더 자주
  }
  return 'red';
}
// 사건 자리 만들기. 멈추는 사건은 20번째 구간에 서고 주인공은 7구간 앞, 구경은 천천히 지나가며 봄
function evBlock(k) {
  const b = segs.length, e = { k, at: b, seg: b, end: b, on: false, over: false, ok: false, wait: false, rel: false, t: 0, wt: 0, n: 0, nag: 0, nagT: 0, act: [] };
  if (k === 'tunnel') {
    tunnel();
    const t = tunnels[tunnels.length - 1]; e.at = t.a - 26; e.seg = t.a; e.end = t.b;
  } else if (DO.includes(k)) {
    road(0, 36, 0, 0, 0);
    const q = b + 20; e.at = e.seg = q; e.end = b + 32;
    clearSide(b + 18, b + 33, 2300);
    if (k === 'cow') e.act.push(actor(q + 7, 'cowz', 1, { f: true, s: 1.1 }));
    else if (k === 'red') { e.act.push(actor(q + 8, 'signal', 820)); }
    else if (k === 'tree') e.act.push(actor(q + 7, 'fallen', 0));
    else for (let n = 0; n < 5; n++) e.act.push(actor(q + 7 - (n % 2), 'duck', 2100 + (n ? 250 : 0) + n * 400, { s: n ? 0.55 : 1, ph: n * 1.7 }));
    stops.push({ seg: q, kind: 'event', e });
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

// 새 여행. from = 출발역('home'은 집 앞 역), nJ = 갈림길 수, first = 맨 처음 여행(맑은 날, 열기구와 터널), test = 시험 여행
function buildTrip(from, nJ, first, test) {
  if (evs.length) lastEvs = evs.map(e => e.k);
  evs = [];
  segs.length = 0; tunnels = []; stops = []; forks = []; stopIdx = 0; nextBig = 0;
  trip = { from, nJ, seed: seedOf(Date.now() + Math.random() * 1e9), bowAt: 0, wxOn: false };
  seed = trip.seed;
  trip.force = test ? test.force : first ? ['balloon', 'tunnel', 'cow'] : null;
  trip.pals = [...new Set([...GUEST, ...(first ? ['rabbit', 'puppy'] : shuffle(PALS.filter(p => !GUEST.includes(p) && !lastPals.includes(p)))), ...PALS])].slice(0, 2); lastPals = trip.pals;
  trip.wx = test ? test.wx : first ? 'sunny' : pick(WX.filter(w => w !== lastWx)); lastWx = trip.wx;
  trip.legs = first ? ['do', 'see'] : shuffle(['do', 'see']);
  stationBlock(from, true);
  zoneNow = from === 'home' ? 'home' : from;
  road(0, 30, 0, 0, 0);
  const ks = firstTwo(shuffle(['do', 'see'])); let z0 = '';
  for (let n = 0; n < 2; n++) {                        // 동네 두 곳, 동네마다 사건 하나 (할 일 하나·구경 하나)
    const k = ks[n];
    zoneNow = k === 'tunnel' ? 'forest' : pick(SCENIC.filter(z => z !== z0 && (n || z !== 'forest')));
    z0 = zoneNow;
    wander(n ? range(50, 62) : range(62, 72));         // 첫 동네는 날씨 말이 끝날 만큼 길게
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
    evBlock(chooseEv(trip.legs[(forks.length - 1) % 2], kind, false));
    wander(range(38, 50));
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
      const tr = z === 'snow' ? 'snowtree' : z === 'sea' || z === 'dino' ? 'palm' : '';
      if (rnd() < 0.12) {
        if (tr) put(i, tr, -(1500 + rnd() * 3000), { f: rnd() < 0.5, ...sz(0.8, 1.2) });
        else tree(i, -(1500 + rnd() * 3000), ['', 'lime']);
      }
      if (z !== 'snow' && rnd() < 0.12) put(i, 'flower', -(720 + rnd() * 400), { v: (rnd() * 3) | 0 });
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
// 앱 안에서 열렸을 때: '#app' = 홈의 「기차」, '#party' = 생일 파티의 첫 순서. 따로 열면 '' (시험판)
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
buildTrip('home', 1, !recall());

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
const STATION_IMG = { sea: 'tn_st_sea', snow: 'tn_st_snow', dino: 'tn_st_dino', field: 'tn_st_sea:field', home: 'tn_st_sea:home' };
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
  const again = () => { im0.src = 'img/' + file + '.webp?r=' + tries; };
  im0.onerror = () => { if (++tries % 6) setTimeout(again, 800 * (tries % 6)); else lost.add(again); };
  im0.src = 'img/' + file + '.webp';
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
};
// 톡 누르면 폴짝 뛰며 소리 내는 것들
const TAP = { cow: 'moo', cowz: 'moo', duck: 'quack', whale: 'spout', fish: 'plop', hab: 'boing', deer: 'friend', rabbit: 'friend', friend: 'friend', dino: 'roar', egg: 'boing' };
for (const k in SPR) {
  const d = SPR[k];
  if (!d.img) continue;
  const names = typeof d.img === 'function' ? [d.img({ v: 0 }), d.img({ v: 1 })] : [d.img];
  names.filter(Boolean).forEach(loadImg);
}
Object.keys(TINT).forEach(t => loadImg('tree:' + t));
loadImg('tn_balloon'); ['tn_bird1', 'tn_bird2', 'tn_bird3'].forEach(loadImg);
Object.values(STATION_IMG).forEach(loadImg);
['tn_board', 'tn_piece_straight', 'tn_piece_curve', 'tree'].forEach(loadImg);   // 갈림길 화면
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
  if (sp.hop && cheer) up += Math.abs(Math.sin(clock * 7 + sp.ph)) * h * 0.14;
  if (sp.wet && up < -h) return;
  if (sy - (h + up) * k > s.clip) return;
  setShade(s.d, false, s.fog);
  if (sp.glow) LT = 1; else if (sp.ev && LT < 0.72) LT = 0.72;      // 밤에도 사건 주인공은 잘 보이게
  const cut = sp.wet ? Math.min(s.clip, sy) : s.clip, clip = cut < sy - 0.6 / dpr || sp.wet;
  if (clip) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, cut); ctx.clip(); }
  ctx.save(); ctx.translate(sx, sy); ctx.scale(!!(def.flip && sp.x > 0) !== !!sp.f ? -k : k, k);
  if (def.sh && !sp.wet) shadow(w * def.sh * Math.max(0.4, 1 - up / h * 0.5));
  if (up) ctx.translate(0, -up);
  if (sp.r) { const c = -h * (sp.pv || 0); ctx.translate(0, c); ctx.rotate(sp.r); ctx.translate(0, -c); }
  drawImg(o, -w / 2, -h * 0.97, w, h, wpx);
  ctx.restore();
  if (sp.k === 'whale' && up < 0) {                    // 물에 잠긴 자리에 하얀 물거품
    ctx.fillStyle = col(C.foam, 0.75 * (1 - F));
    for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.ellipse(sx + i * wpx * 0.125, sy - wpx * 0.004, wpx * 0.085, wpx * (0.026 + 0.008 * Math.sin(clock * 3 + i)), 0, 0, 6.2832); ctx.fill(); }
  }
  if (clip) ctx.restore();
  if (TAP[sp.k] || sp.ev) {
    sp.box = { x: sx - wpx / 2, y: sy - (h * 0.97 + up) * k, w: wpx, h: h * k, at: clock };
    if (wpx > 28) hits.push(sp);
  }
  if (sp.ring) {
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = Math.max(4, wpx * 0.035);
    ctx.beginPath(); ctx.arc(sx, sy - (h * 0.5 + up) * k, Math.max(wpx, h * k) * (0.56 + 0.05 * Math.sin(clock * 5)), 0, 6.2832); ctx.stroke();
  }
}

// 하늘과 먼 산
const stars = Array.from({ length: 70 }, () => [rnd(), rnd() * 0.9, rnd() < 0.2 ? 2 : 1.2]);
// 하늘 물건(구름·열기구·새)은 깊이 z를 가짐: 기차가 앞으로 가면 z가 줄어 커지면서 화면 가장자리로 벌어짐
// 화면 위치 = 가운데 + wx/z, 높이 = 지평선 위 wy/z, 크기 ∝ 1/z (z=3일 때 원래 크기)
const SKY_K = 0.00009;        // 기차 1단위 갈 때 z가 줄어드는 양 (최고 속도에서 구름 하나가 20초쯤 걸려 지나감)
const SKY_FAR = 6;
const newCloud = (z) => ({ z, wx: (rnd() * 2 - 1) * z * 1.1, wy: 0.25 + rnd() * 0.55, s: 0.6 + rnd() * 0.6 });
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
    ctx.globalAlpha = day * wx.sun; ctx.fillStyle = 'rgba(255,240,170,.35)'; ctx.beginPath(); ctx.arc(W * 0.8, HZ * 0.32, m * 0.09, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#ffe98a'; ctx.beginPath(); ctx.arc(W * 0.8, HZ * 0.32, m * 0.06, 0, 6.2832); ctx.fill();
    const bow = IMG.rd_rainbow;
    if (wx.bow > 0.02 && bow.ok) {                     // 무지개: 양 끝은 산 뒤로 숨음
      const bw = HZ * 2.5 * (0.8 + 0.2 * wx.bow), bh = bw * bow.ar;
      ctx.globalAlpha = wx.bow * day; ctx.drawImage(bow.big, W * 0.36 - bw / 2, HZ + bh * 0.26 - bh, bw, bh);
    }
    const gray = wx.cloud * 34 | 0;
    // 먼 것부터 그림
    const items = clouds.map(c => [c.z, 0, c]);
    if (IMG.tn_balloon && IMG.tn_balloon.ok) items.push([balloon.z, 1, balloon]);
    if (bird.z > 0) items.push([bird.z, 2, bird]);
    items.sort((p, q) => q[0] - p[0]);
    for (const [z, kind, o] of items) {
      const [x, y] = skyPt(o);
      ctx.globalAlpha = farFade(z) * day;
      if (kind === 0) {
        const r = m * 0.05 * o.s * 3 / z;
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
  layer(skyX * W * 0.25, HZ + 4, VH * 0.17, W * 0.62, fc, fc.map((v, n) => v * 0.5 + haze[n] * 0.5));
  layer(skyX * W * 0.5, HZ + 4, VH * 0.085, W * 0.34, nc, haze);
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
  if (!inTunnel) { drawFlock(); drawFall(); }
  drawFx(); drawGlass();
  drawCab();
}
// 앞유리 테두리
function drawCab() {
  const t = Math.max(10, Math.min(W, VH) * 0.035);
  ctx.beginPath(); ctx.rect(0, 0, W, VH); rrPath(t, t, W - 2 * t, VH + 40, 26);
  ctx.fillStyle = night ? '#b04a3a' : '#e0644a'; ctx.fill('evenodd');
  ctx.beginPath(); rrPath(t, t, W - 2 * t, VH + 40, 26);
  ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(0, 0, W, 3);
}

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
    const top = MAX_V * (evs.some(e => e.on && (e.k === 'tunnel' || !DO.includes(e.k))) ? 0.6 : 1);   // 구경할 때와 터널은 천천히
    v = v > top ? Math.max(top, v - BRAKE * 0.5 * dt) : Math.min(top, v + ACC * dt);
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
    if (lastSegIdx < t.a - 26 && segIdx >= t.a - 26) { cue('tunnel'); nightAt = 0; say(600, 'tunnel_in', headOn ? null : 'light'); }
    if (lastSegIdx < t.b && segIdx >= t.b) say('tunnel_out');
  }
  lastSegIdx = segIdx;

  // 전조등: 밤이거나 터널 앞·안일 때만 (갈림길 화면에선 숨김)
  const need = night || segs[segIdx].dark;
  if (!need && headOn) headOn = false;
  const showL = need && !fork.open;
  lightBtn.classList.toggle('show', showL);
  lightBtn.classList.toggle('blink', showL && !headOn);
  lightBtn.classList.toggle('on', headOn);

  // 갈림길에서 잠깐 잠근 레버 풀기
  if (locked && !arriving && clock >= unlockAt) unlock();
  // 멈춘 채 가만히 있으면 레버 힌트 (갈림길에서 아직 안 골랐으면 조각 고르기 안내가 먼저)
  const waiting = v === 0 && lever === 'up' && !locked && !(fork.open && !fork.pick && fork.nag < 3);
  if (waiting) idle += dt; else { idle = 0; nextHint = 12; }
  leverEl.classList.toggle('hint', idle > HINT_IDLE);
  if (idle > nextHint && nextHint < 60 && !voice.busy) {
    say(pos > STOP_SEG * SEG + 1 ? 'lever_again' : pals.some(p => p.st === 'wait') && nextHint < 20 ? 'ride' : 'lever');
    nextHint = idle + 16;
  }
  if (cheer && pos > cheerOff * SEG) cheer = false;
  forkTick(dt); askTick(dt);
}
function unlock() {                                     // 잠긴 동안 레버를 쥐고 있던 손은 없던 걸로 (다른 손가락으로 바로 당길 수 있게)
  locked = false; unlockAt = 0; leverEl.classList.remove('locked');
  if (drag && drag.dead) { drag = null; knobTo(lever === 'down' ? 1 : 0, true); }
}
function startArrive(st) {
  arriving = true; locked = true; unlockAt = Infinity;
  drag = null;                                         // 레버를 쥔 채 도착해도 손을 놓은 걸로 침 (저절로 다시 출발하지 않게)
  setLever('up', true); leverEl.classList.add('locked');
  if (st.kind === 'station') { cue('arrive'); say(700, 'next_' + st.st); }
  else if (st.kind === 'event') evStart(st.e);
  else say('stop');
}
function arrive(st) {
  stopIdx++; arriving = false; v = 0;
  snd.hiss();
  if (st.kind === 'fork') { unlockAt = clock + 3; openFork(st.fi); }   // 화면이 열리자마자 레버가 당겨지지 않게 3초 잠금
  else if (st.kind === 'event') { unlockAt = Infinity; st.e.wait = true; }             // 사건이 풀리면 잠금도 풀림
  else { unlockAt = Infinity; arriveStation(st.st); }                  // 역에선 다음 여행을 고를 때까지 잠금
}
// 출발역 정차 자리로 되돌리기
function restart() {
  pos = STOP_SEG * SEG; v = 0; arriving = false; locked = false; unlockAt = 0; headOn = false; beam = tunMix = 0; inTunnel = false;
  idle = 0; nextHint = 12; lastSegIdx = STOP_SEG; cheer = false; cheerOff = Infinity;
  drag = null; leverEl.classList.remove('locked'); setLever('up', true);
  setWx('sunny', true); flock.on = false; fx.length = 0; glass.length = 0; glassT = 0; wipe.t = 0; rubs.clear(); soon = null; fastT = 0; fastSaid = false;
  palReset(); findLost();
}
function reset(test) {
  closeFork(true); hideAsk(); ask.tok++; fadeEl.classList.remove('on'); say();
  buildTrip('home', 1, !test, test); restart();
}

// ---------- 5) 소리·목소리 (Web Audio 효과음 + 녹음 대사) ----------
const snd = (() => {
  let ac = null, out = null, noise = null, rumbleG = null, muted = false;
  function init() {
    if (ac) { ac.resume && ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { ac = new AC(); } catch (e) { return; }
    out = ac.createGain(); out.gain.value = muted ? 0 : 0.9; out.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource(); src.buffer = noise; src.loop = true;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180;
    rumbleG = ac.createGain(); rumbleG.gain.value = 0;
    src.connect(lp); lp.connect(rumbleG); rumbleG.connect(out); src.start();
  }
  function env(g, t, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }
  function burst(freq, q, type, peak, dec, off) {
    if (!ac || muted) return; const t = ac.currentTime + (off || 0);
    const s = ac.createBufferSource(); s.buffer = noise;
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ac.createGain(); env(g, t, 0.01, peak, dec);
    s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + dec + 0.08);
  }
  function tone(freq, type, peak, dec, off) {
    if (!ac || muted) return; const t = ac.currentTime + (off || 0);
    const o = ac.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = ac.createGain(); env(g, t, 0.006, peak, dec);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dec + 0.05);
  }
  // 미끄러지는 소리: f0에서 f1로. lp를 주면 뭉툭하게
  function glide(type, f0, f1, peak, dec, off, lp) {
    if (!ac || muted) return; const t = ac.currentTime + (off || 0);
    const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dec);
    const g = ac.createGain(); env(g, t, 0.02, peak, dec);
    if (lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); f.connect(g); } else o.connect(g);
    g.connect(out); o.start(t); o.stop(t + dec + 0.08);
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
    if (!ac || muted) return Promise.resolve();
    hush(id); const t0 = performance.now(), my = now[id] = {};
    return Promise.race([real(id), new Promise(ok => setTimeout(ok, 900))]).then(b => {   // 늦게 오는 소리는 기다리지도 내지도 않음
      if (!b || muted || now[id] !== my || performance.now() - t0 > 900) return;
      const s = my.s = ac.createBufferSource(); s.buffer = b; s.connect(out); s.start();
      return new Promise(done => { s.onended = done; setTimeout(done, b.duration * 1000 + 500); });
    });
  }
  function hush(id) { const q = now[id]; delete now[id]; if (q && q.s) try { q.s.stop(); } catch (e) { /* 이미 끝남 */ } }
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
    roar() { glide('sawtooth', 130, 80, 0.3, 0.6, 0, 520); burst(300, 1, 'lowpass', 0.25, 0.5); },
    boing() { glide('sine', 240, 620, 0.3, 0.18); glide('sine', 560, 380, 0.2, 0.2, 0.16); },
    plop() { animal('fish'); },
    spout() { burst(2600, 0.6, 'bandpass', 0.3, 0.9); glide('sine', 300, 520, 0.16, 0.5); animal('whale'); },
    leaves() { burst(3800, 0.8, 'bandpass', 0.24, 0.16); burst(2900, 0.8, 'bandpass', 0.2, 0.18, 0.1); },
    roll() { for (let i = 0; i < 5; i++) burst(260, 1, 'lowpass', 0.34, 0.12, i * 0.15); },
    chirp() { for (const o of [0, 0.12, 0.3, 0.42]) glide('sine', 2300, 3100, 0.1, 0.07, o); },
    pop() { glide('sine', 380, 900, 0.28, 0.1); },
    tada() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 'triangle', 0.2, 0.22, i * 0.09)); },
  };
  return {
    init, cry, loadCries() { if (ac) REAL.forEach(real); },
    get on() { return !!ac && !muted; },
    get muted() { return muted; },
    mute(m) { muted = m; if (m) Object.keys(now).forEach(hush); if (out) out.gain.value = m ? 0 : 0.9; },
    get ctx() { return ac; }, get out() { return out; },
    chuff(vol, accent) { burst(accent ? 520 : 650, 0.9, 'bandpass', vol, accent ? 0.2 : 0.13); },
    clack() { burst(2600, 1.2, 'bandpass', 0.1, 0.05); burst(2900, 1.2, 'bandpass', 0.08, 0.05, 0.09); },
    horn() {
      if (!ac || muted) return; const t = ac.currentTime;
      const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.04);
      g.gain.setValueAtTime(0.3, t + 0.42); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.62);
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1600; lp.connect(g); g.connect(out);
      for (const f of [330, 415]) {
        const o = ac.createOscillator(); o.type = 'sawtooth';
        o.frequency.setValueAtTime(f * 0.96, t); o.frequency.linearRampToValueAtTime(f, t + 0.06);
        o.connect(lp); o.start(t); o.stop(t + 0.66);
      }
    },
    chime(notes) { notes.forEach((f, i) => tone(f, 'sine', 0.32, 0.6, i * 0.26)); },
    clunk() { burst(700, 1, 'lowpass', 0.4, 0.06); tone(110, 'sine', 0.3, 0.12); },
    click() { tone(1400, 'triangle', 0.15, 0.06); },
    hiss() { burst(4200, 0.7, 'highpass', 0.12, 0.9); },
    snap() { burst(1800, 2, 'bandpass', 0.35, 0.05); tone(900, 'square', 0.12, 0.04); burst(500, 1, 'lowpass', 0.3, 0.08, 0.05); },   // 선로 조각 찰칵
    rumble(level) { if (rumbleG) rumbleG.gain.setTargetAtTime(muted ? 0 : level, ac.currentTime, 0.15); },
    suspend() { ac && ac.suspend && ac.suspend(); },
    resume() { ac && ac.resume && ac.resume(); },
  };
})();
// 안내 소리(딩동) — 말은 아래 목소리가 맡음
function cue(kind) {
  if (kind === 'depart') snd.chime([784, 988, 1175]);
  else if (kind === 'arrive') snd.chime([1175, 932]);
  else if (kind === 'tunnel') snd.chime([880, 1109, 880]);
}
// 녹음 대사: voice_lines.json(키→글)의 글을 FNV-1a로 바꾼 이름의 mp3를 차례로 들려줌. 숫자는 쉼(ms)
const voice = (() => {
  const BASES = location.pathname.includes('/train/') ? ['../voice/', 'voice/'] : ['voice/', '../voice/'];
  let lines = null, base = null, gen = 0, busy = false, left = [], cur = null, curFin = null, curKey = '', curP = null, vg = null, crying = '', run = null;
  const bytes = {}, loading = {}, opening = {}, buf = new Map();
  const fnv = s => {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, '0');
  };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const get = u => fetch(u, window.AbortSignal && AbortSignal.timeout ? { signal: AbortSignal.timeout(20000) } : undefined);   // 받다 멈추면 20초 뒤 그만두고 다음에 다시
  // 친구 태우기 말: 앱의 다른 놀이에서 이미 녹음해 둔 것을 그대로 씀 (voice_lines.json은 그대로 둠)
  const MORE = { ride: '기차에 태워 줘요!', quack: '꽥꽥!', bye: '안녕!', on_rabbit: '토끼가 탔어요!', on_puppy: '강아지가 탔어요!',
    on_tiger: '호랑이가 탔어요!', on_giraffe: '기린이 탔어요!', on_raccoon: '라쿤이 탔어요!', on_penguin: '펭귄이 탔어요!' };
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
    run = null;
    if (crying) { snd.cry.hush(crying); crying = ''; }
    if (cur) { cur.onended = null; try { cur.stop(); } catch (e) { /* 이미 끝남 */ } }
    const f = curFin; cur = null; curFin = null; if (f) f();
  }
  function play(b) {
    const ac = snd.ctx;
    return new Promise(res => {
      if (!ac || !snd.out) { res(); return; }
      if (!vg) { vg = ac.createGain(); vg.gain.value = 1; vg.connect(snd.out); }
      const src = ac.createBufferSource(); src.buffer = b; src.connect(vg);
      let done = false, tm = 0;
      const fin = () => {
        if (done) return; done = true; clearTimeout(tm);
        try { src.disconnect(); } catch (e) { /* 이미 끊김 */ }
        if (cur === src) { cur = null; curFin = null; }
        res();
      };
      const end = ac.currentTime + b.duration;
      let seen = -1, still = 0;
      const guard = () => {                // onended가 안 오거나 소리가 멈춰 버린 폰 대비
        if (done) return;
        still = document.hidden || ac.currentTime !== seen ? 0 : still + 1; seen = ac.currentTime;
        if (ac.currentTime > end + 0.5 || still > 5) fin(); else tm = setTimeout(guard, 500);
      };
      src.onended = fin; cur = src; curFin = fin;
      tm = setTimeout(guard, b.duration * 1000 + 600);
      src.start();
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

let chuffPh = 0, chuffN = 0, clackIdx = -1;
function audioTick(dt) {
  if (!snd.on) return;
  const sp = v / MAX_V;
  const dk = voice.busy ? 0.5 : 1;         // 말할 땐 기차 소리를 줄임
  snd.rumble(v > 1 ? (0.05 + 0.14 * sp) * (inTunnel ? 1.7 : 1) * dk : 0);
  if (v > SEG * 0.3) {
    chuffPh += dt * (1.2 + sp * 6.5);
    if (chuffPh >= 1) { chuffPh %= 1; chuffN++; snd.chuff((0.1 + 0.22 * sp) * dk, chuffN % 4 === 0); }
  }
  const ci = Math.floor(pos / (SEG * 6));
  if (ci !== clackIdx) { if (v > SEG * 2 && clackIdx !== -1) snd.clack(); clackIdx = ci; }
}

// ---------- 6) 갈림길 화면·도착 ----------
// 갈림길: 위에서 내려다본 장난감 선로. 가상 1280×620 판에 그리고 화면에 맞춰 늘림
const forkEl = document.getElementById('fork'), forkCv = document.getElementById('forkcv'), fctx = forkCv.getContext('2d');
const fork = { open: false, closing: false, fi: 0, pick: '', t: 0, nag: 0, nagT: 0, popT: 0, gapA: 1, gapB: 1, sc: 1, ox: 0, oy: 0, tok: 0, spark: [], vig: null };
const PILL = { sea: '#3a9bdc', snow: '#8fb4d9', dino: '#5aa83a', field: '#f0a830' };
const THEME = { sea: 'tn_palm', snow: 'tn_snowtree', dino: 'tn_fern', field: 'l_hay' };
const KS = 0.40, KC = 0.537;            // 곧은 조각(378×640)·굽은 조각(640×635) 줄임 비율
const FX = 400, FY = 500, FR = 253;     // 갈라지는 곳, 굽은 길 반지름
function sizeFork() {
  forkCv.width = Math.round(W * dpr); forkCv.height = Math.round(VH * dpr);
  fork.sc = Math.max(0.05, Math.min(W / 1280, (VH - 26) / 620));
  fork.ox = (W - 1280 * fork.sc) / 2; fork.oy = (VH - 26 - 620 * fork.sc) / 2; fork.vig = null;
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
  fPic('l_mushroom', 60, 190, 60); fPic('tree', 290, 225, 135); fPic('tree', 140, 310, 175); fPic('l_bush', 262, 405, 80);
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
    const k = !pickd ? 1 + 0.035 * Math.sin(t * 5 + (opt === 'A' ? Math.PI : 0)) : pickd === opt ? 1 + 0.12 * pop : 1;
    g.globalAlpha = pickd && pickd !== opt ? 0.4 : 1;
    fPic(THEME[kind], dx, dy, 130);
    fStation(kind, x, y, k); fPill(kind, x, py);
    g.globalAlpha = 1;
  }
  fLoco(200, FY + 26, t);
  if (!pickd) {                           // 갈라지는 곳 깜빡 고리
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 7;
    g.beginPath(); g.arc(FX + 20, FY - 10, 80 + 8 * Math.sin(t * 4), 0, Math.PI * 2); g.stroke();
  }
  for (const s of fork.spark) {
    g.globalAlpha = Math.min(1, s.life * 2); g.fillStyle = s.c; g.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + s.life * 4, r = i % 2 ? 5 : 14; g.lineTo(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r); }
    g.closePath(); g.fill();
  }
  g.globalAlpha = 1;
}
forkCv.addEventListener('pointerdown', e => {
  if (!fork.open || fork.closing) return;
  e.preventDefault();
  if (fork.popT > 0) return;             // 손가락 둘이 한꺼번에 닿아도 한 번만 고름
  const r = forkCv.getBoundingClientRect(), x = (e.clientX - r.left - fork.ox) / fork.sc, y = (e.clientY - r.top - fork.oy) / fork.sc;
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
  Object.assign(fork, { open: true, closing: false, fi, pick: '', t: 0, nag: 0, nagT: 0, popT: 0, gapA: 1, gapB: 1, spark: [] });
  sizeFork();
  say('fork', 'fork_' + f.a + '_' + f.b, 'fork_tap');
}
function pickFork(opt) {
  if (!fork.open || fork.closing) return;
  const f = forks[fork.fi], kind = opt === 'B' ? f.b : f.a, same = fork.pick === opt;
  fork.pick = opt; fork.popT = 0.3;
  if (!same) buildAfter(fork.fi, opt);   // 앞길을 고른 쪽으로 다시 만듦
  snd.snap(); buzz(15); say('click', 'to_' + kind);
  const cx = opt === 'B' ? 650 : 1010, cy = opt === 'B' ? 160 : 475;
  for (let i = 0; i < 10; i++) {
    const a = Math.random() * Math.PI * 2, sp = 160 + Math.random() * 140;
    fork.spark.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, life: 0.8, c: i % 2 ? '#fff' : '#ffe14a' });
  }
  if (locked && !arriving) unlock();
  idle = HINT_IDLE - 2; nextHint = HINT_IDLE + 4;   // 조금 뒤 레버 힌트
}
function forkTick(dt) {
  if (!fork.open && !fork.closing) return;
  fork.t += dt; fork.popT = Math.max(0, fork.popT - dt);
  const go = (g, on) => on ? Math.max(0, g - dt / 0.12) : Math.min(1, g + dt / 0.2);
  fork.gapA = go(fork.gapA, fork.pick === 'A'); fork.gapB = go(fork.gapB, fork.pick === 'B');
  for (const s of fork.spark) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 300 * dt; s.life -= dt; }
  fork.spark = fork.spark.filter(s => s.life > 0);
  if (fork.open && !fork.pick) {
    fork.nagT += dt;
    if (fork.nagT > 14 && !voice.busy && fork.nag < 3) { fork.nag++; fork.nagT = 0; say('fork_tap'); }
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

// 도착: 친구들이 반겨 준 뒤 「다른 길로」「처음부터」를 아이가 고름 (저절로 넘어가지 않음)
const askEl = document.getElementById('ask'), fadeEl = document.getElementById('fade');
const ask = { open: false, wait: false, kind: 'sea', t: 0, nag: 0, tok: 0 };
function arriveStation(k) {
  remember();
  ask.kind = k; ask.wait = true; ask.t = 0; ask.nag = 0; cheer = true; cheerOff = Infinity;
  pals.forEach((p, k) => { p.offAt = clock + 0.9 + k * 0.5; });   // 같이 온 친구들이 내려서 함께 반김
  say('arrive_' + k, 'look_' + k, 'greet', 'good');
}
function askTick(dt) {
  if (ask.wait) {
    ask.t += dt;
    if ((ask.t > 3 && !voice.busy) || ask.t > 14) {
      ask.wait = false; ask.t = 0;
      if (HOST === 'party') { partyDone(); return; }
      ask.open = true; askEl.hidden = false; say('again_ask');
    }
  } else if (ask.open) {
    ask.t += dt;
    if (ask.t > 18 && !voice.busy && ask.nag < 2) { ask.nag++; ask.t = 0; say('again_ask'); }
  }
}
// 생일 파티: 다른 길로·처음부터를 묻지 않고, 타고 온 둘과 마중 나온 친구 하나를 앱에 알려 다음 순서로 넘어감
function partyDone() {
  const at = Math.floor(pos / SEG), met = [];
  for (let i = at; i < Math.min(segs.length, at + 30); i++) for (const sp of segs[i].spr) {
    const w = sp.k === 'friend' ? sp.who : sp.k;
    if (['deer', 'penguin', ...PALS].includes(w) && !trip.pals.includes(w) && !met.includes(w)) met.push(w);
  }
  const who = met[0] || pick(PALS.filter(p => !trip.pals.includes(p)));
  say();
  window.parent.postMessage({ yjTrain: 'done', pals: [...trip.pals, who] }, location.origin);
}
function hideAsk() { ask.open = false; ask.wait = false; askEl.hidden = true; }
function pickAgain(other) {
  if (!ask.open) return;
  hideAsk(); snd.click(); buzz(15);
  say(other ? 'again_other' : 'again_start', 'ride');
  fadeEl.classList.add('on');
  const tok = ++ask.tok;
  setTimeout(() => {
    if (tok !== ask.tok) return;
    if (other) buildTrip(ask.kind, Math.random() < 0.5 ? 1 : 2, false); else buildTrip('home', 1, false);
    restart(); cheer = true; cheerOff = 70;
    fadeEl.classList.remove('on');
  }, 380);
}
document.getElementById('ask-other').addEventListener('click', () => pickAgain(true));
document.getElementById('ask-home').addEventListener('click', () => pickAgain(false));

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
function fxTick(dt, step) {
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
  if (rain > 0.3 || wipe.t > 0) {
    const a0 = wipeA(wipe.t); wipe.t += dt; if (wipe.t > 4.2) wipe.t = 0;
    const a1 = wipeA(wipe.t), lo = Math.min(a0, a1), hi = Math.max(a0, a1), len = wipeLen();
    if (hi > lo) for (let i = glass.length - 1; i >= 0; i--) {
      const dx = glass[i].x - W2, dy = VH + 10 - glass[i].y, a = Math.atan2(dx, dy);
      if (a >= lo - 0.03 && a <= hi + 0.03 && Math.hypot(dx, dy) < len) glass.splice(i, 1);
    }
  }
  if (rain < 0.1 && glass.length) glass.shift();
  // 쌩쌩 달릴 때 한 여행에 한 번
  fastT = v > MAX_V * 0.97 ? fastT + dt : 0;
  const st = stops[stopIdx];
  if (!fastSaid && fastT > 2 && !voice.busy && st && st.seg * SEG - pos > SEG * 90 && !evs.some(e => !e.over && e.at * SEG > pos && e.at * SEG - pos < SEG * 45)) { fastSaid = true; say('fast'); }
}
function drawFx() {
  for (const p of fx) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2)); ctx.fillStyle = p.c; ctx.beginPath();
    if (p.k === 'star') { for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + p.a, r = i % 2 ? p.r * 0.45 : p.r * 1.3; ctx.lineTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r); } ctx.closePath(); }
    else if (p.k === 'leaf') ctx.ellipse(p.x, p.y, p.r * 1.3, p.r * 0.6, p.a, 0, 6.2832);
    else if (p.k === 'heart') { const r = p.r; ctx.moveTo(p.x, p.y + r); ctx.bezierCurveTo(p.x - r * 2, p.y - r * 0.5, p.x - r * 0.7, p.y - r * 1.7, p.x, p.y - r * 0.5); ctx.bezierCurveTo(p.x + r * 0.7, p.y - r * 1.7, p.x + r * 2, p.y - r * 0.5, p.x, p.y + r); }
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

// 사건마다: on = 시작, tick = 움직임, horn = 경적을 들었을 때, tap = 눌렀을 때
const wakeCow = e => { const c = e.act[0]; c.k = 'cow'; c.jt = clock; snd.cry.moo(); };
const treeHit = e => {
  const c = e.act[0]; if (c.roll || e.ok) return;
  e.n++; c.sh = clock; snd.cry.leaves(); buzz(15); const [x, y] = mid(c); burstFx(x, y, 12, LEAF, { k: 'leaf', r: 11 });
  if (e.n >= 3) { c.roll = true; snd.cry.roll(); }
};
const jiggle = sp => { const q = sp.sh ? (clock - sp.sh) / 0.4 : 1; return q < 1 ? Math.sin(q * 25) * 0.09 * (1 - q) : 0; };
const bye = (e, n) => { for (const a of e.act) a.jt = clock + Math.random() * 0.1; const [x, y] = mid(e.act[0]); burstFx(x, y, n || 12, HEART, { k: 'heart', r: 11, g: -60, up: 60 }); };
const EV = {
  cow: { say: 'cow', nag: ['horn', 'cow'], ok: ['cow_ok', 'lever_again'],
    tick(e, dt) {                                      // 첫 경적에 벌떡, 두 번째에 옆으로 비켜 줌
      const c = e.act[0]; if (e.n < 2 || e.ok) return;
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
  duck: { say: 'duck', nag: ['duck'], ok: ['duck_ok'],
    on() { snd.cry.quack(); },
    tick(e, dt) {
      for (const a of e.act) { a.x -= 440 * dt; a.y = Math.abs(Math.sin(clock * 8 + a.ph)) * 34; a.r = Math.sin(clock * 8 + a.ph) * 0.07; if (a.x < -3200) a.hide = true; }
      if (!e.ok && e.act[4].x < -850) e.ok = true;
    },
    horn(e) { for (const a of e.act) a.jt = clock; snd.cry.quack(); } },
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
  bridge: { say: 'bridge',
    tick(e, dt) {
      for (const a of e.act) {
        const p0 = a.ph; a.ph = (a.ph + dt * a.sp) % 1; const q = a.ph * 1.6;   // 뛰었다가 잠깐 쉼
        a.y = q < 1 ? 4 * q * (1 - q) * 1500 - 560 : -9999; a.r = (q - 0.5) * 2.2 * (a.x < 0 ? -1 : 1);
        if (a.ph < p0 && a.box && clock - a.box.at < 2 && a.box.w > 60) { snd.cry.plop(); burstFx(a.box.x + a.box.w / 2, a.box.y + a.box.h, 5, DROP, { k: 'dot', r: 5, sp: 120, up: 150 }); }
      }
    } },
};
function evStart(e) { e.on = true; const d = EV[e.k]; if (d.on) d.on(e); say(d.say); }
function evTick(dt, seg) {
  if (flock.on) { flock.t += dt; if (flock.t > 12) flock.on = false; }
  let horn = false;
  for (const e of evs) {
    if (e.over) continue;
    if (e.k === 'tunnel') { e.on = seg >= e.at && seg <= e.end; if (seg > e.end) e.over = true; continue; }       // 터널 안내는 운전 쪽에서
    if (!e.on) {
      if (DO.includes(e.k) || seg < e.at) continue;
      e.on = true; const d = EV[e.k]; if (d.on) d.on(e); saySoon(3, d.say);
    }
    const d = EV[e.k]; e.t += dt; d.tick(e, dt);
    if (e.wait && !e.rel) {
      e.wt += dt; e.nagT += dt;
      if (e.ok) evDone(e);
      else if (e.wt > 40 && d.help) { if (!e.helped) { e.helped = true; d.help(e); } }      // 오래 못 하면 저절로 풀림
      else if (e.nagT > 9 && !voice.busy && e.nag < 4) { e.nagT = 0; say(d.nag[e.nag++ % d.nag.length]); }
    }
    if ((e.k === 'cow' && e.n < 2 && e.wait) || (e.k === 'wave' && !e.n)) horn = true;
    if (seg > e.end) { e.on = false; e.over = true; }
  }
  hornBtn.classList.toggle('hint', horn);
}
function evDone(e) {
  e.rel = true; unlock();
  say(...EV[e.k].ok); palHop(); if (e.k !== 'red') snd.cry.tada();
  burstFx(W2, HZ + (VH - HZ) * 0.35, 14, GOLD, { r: 11, sp: 320 });
  idle = HINT_IDLE - 2.5; nextHint = HINT_IDLE + 8;
}
function evHorn() { for (const e of evs) if (e.on && !e.over && EV[e.k] && EV[e.k].horn) EV[e.k].horn(e); }

// 같이 타는 친구 둘: 출발역에서 톡 누르면(또는 출발하면) 운전석 왼쪽·오른쪽에 탐
const pals = ['pal', 'pal2'].map((id, k) => { const el = document.getElementById(id); return { k, el, face: el.firstElementChild, right: !!k, who: '', st: 'wait', t: 0, offAt: 0, x0: 0, sp: null }; });
function palReset() { for (const p of pals) { p.who = trip.pals[p.k]; p.sp = palSps[p.k]; p.st = 'wait'; p.t = 0; p.offAt = 0; p.x0 = p.sp.x; p.el.classList.remove('in', 'hop'); } }
palReset();
for (const p of pals) if (GUEST.includes(p.who)) { p.st = 'in'; p.sp.hide = true; p.sp.ring = false; p.face.style.backgroundImage = `url(img/${picOf(p.who)}.webp)`; p.el.classList.add('in'); }   // 마을에서 태우고 온 친구는 처음부터 앉아 있음
function palBoard(p) {
  if (p.st !== 'wait') return false;
  const o = pals[1 - p.k];                             // 먼저 탄 친구가 왼쪽 자리 (오른쪽에 앉으면 기다리는 친구를 가릴 수 있음)
  if (o.st === 'wait' && p.right) { [p.el, o.el] = [o.el, p.el]; [p.face, o.face] = [o.face, p.face]; p.right = false; o.right = true; }
  p.st = 'board'; p.t = 0; p.sp.ring = false; p.sp.hop = false; p.sp.jt = 0; snd.cry.boing();
  p.face.style.backgroundImage = `url(img/${picOf(p.who)}.webp)`;
  return true;
}
const palAll = () => pals.filter(palBoard).map(p => 'on_' + p.who);   // 아직 안 탄 친구 모두 태우고 그 이름 말을 돌려줌
// 「탔어요」 하고 울 차례인 친구를 누르면 폴짝 뛰기만(여기서 또 울리면 말과 겹침)
function cryPal(who) { if (!voice.due(who)) snd.cry.friend(who); }
function palTap(p) { if (!palBoard(p)) return; buzz(15); say(/^on_/, 'on_' + p.who, pals.some(q => q.st === 'wait') ? 'ride' : 'lever'); }
function hop(list) {
  const on = list.filter(p => p.st === 'in'); if (!on.length) return;
  on.forEach(p => p.el.classList.remove('hop')); void app.offsetWidth; on.forEach(p => p.el.classList.add('hop'));
}
const palHop = () => hop(pals);
const rideKey = () => { const p = pals.find(q => q.st === 'wait'); return p ? 'ride:' + p.who : 'ride'; };
function palTick(dt) {
  for (const p of pals) {
    const sp = p.sp;
    if (p.st === 'wait') { sp.ring = v === 0; if (v > SEG * 0.4) palBoard(p); }
    else if (p.st === 'board') {
      p.t += dt / 0.6; const q = Math.min(1, p.t), to = p.right ? 420 : -260;
      sp.x = p.x0 + (to - p.x0) * q; sp.y = Math.sin(q * Math.PI) * 520 + q * 240; sp.r = -q * 0.35;
      if (q >= 1) { sp.hide = true; p.st = 'in'; p.el.classList.add('in'); snd.cry.pop(); if (v === 0 && pals.every(x => x.st === 'in')) { idle = HINT_IDLE - 1; nextHint = HINT_IDLE + 9; } }
    }
    if (p.offAt && clock > p.offAt) {                  // 도착: 내려서 플랫폼 친구들과 함께 폴짝
      p.offAt = 0;
      if (p.st === 'in') {
        p.st = 'off'; p.el.classList.remove('in', 'hop'); snd.cry.boing();
        const left = -Math.min(1750, W2 * 0.74 / (DEPTH / (6 * SEG) * U));   // 왼쪽 친구는 고르기 단추에 안 가리는 자리
        const off = actor(Math.min(segs.length - 1, Math.floor(pos / SEG) + 6), 'friend', p.right ? 800 : left, { who: p.who, hop: true, ph: p.right ? 2 : 0.7 }); off.jt = clock;
      }
    }
    p.el.classList.toggle('run', v > SEG * 2);
  }
}
for (const { el, face } of pals.map(p => ({ el: p.el, face: p.face }))) {   // 자리는 그대로, 앉은 친구는 바뀔 수 있음
  face.addEventListener('animationend', () => el.classList.remove('hop'));
  el.addEventListener('pointerdown', e => {
    const p = pals.find(x => x.el === el);
    e.preventDefault(); if (p.st !== 'in') return;
    hop([p]); cryPal(p.who); buzz(10);
    const r = el.getBoundingClientRect(), q = app.getBoundingClientRect();
    burstFx(r.left - q.left + r.width / 2, r.top - q.top + r.height * 0.3, 8, HEART, { k: 'heart', r: 10, g: -80, up: 120, sp: 130 });
  });
}

// 풍경 누르기: 친구 태우기, 쓰러진 나무 치우기, 동물·열기구·물고기는 폴짝. 문지르면 빗방울이 닦임
const rubs = new Map();
const onTree = (tr, x, y) => tr && near(tr.act[0].box, x, y, 60);
const near = (b, x, y, m) => !!b && clock - b.at < 0.3 && x > b.x - m && x < b.x + b.w + m && y > b.y - m && y < b.y + b.h + m;
const treeOn = () => evs.find(e => e.k === 'tree' && e.on && !e.over && !e.ok);
cv.addEventListener('pointerdown', e => {
  if (!running) return;
  e.preventDefault();
  const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  rubs.set(e.pointerId, { x, y, d: 0 }); rubGlass(x, y);
  const tr = treeOn();
  if (onTree(tr, x, y)) { if (clock - (tr.act[0].sh || -1) > 0.16) treeHit(tr); return; }
  const wait = pals.filter(p => p.st === 'wait' && near(p.sp.box, x, y, 40)).sort((a, b) => Math.abs(mid(a.sp)[0] - x) - Math.abs(mid(b.sp)[0] - x))[0];
  if (wait) { palTap(wait); return; }
  if (flock.on) { const [fx0, fy0, z] = flockLead(); if (x > fx0 - z * 3.4 && x < fx0 + z && Math.abs(y - fy0) < z * 1.6) { flock.jt = clock; snd.cry.chirp(); burstFx(x, y, 8, GOLD); return; } }
  for (let i = hits.length - 1; i >= 0; i--) {
    const sp = hits[i]; if (!TAP[sp.k] || !near(sp.box, x, y, 14)) continue;
    const c = TAP[sp.k]; sp.jt = clock; buzz(10);
    if (c === 'friend') cryPal(sp.who || sp.k); else snd.cry[c](sp.who || sp.k);
    burstFx(x, y, 8, c === 'spout' || c === 'plop' ? DROP : GOLD, { k: c === 'spout' || c === 'plop' ? 'dot' : 'star' });
    return;
  }
});
cv.addEventListener('pointermove', e => {
  const rub = rubs.get(e.pointerId); if (!rub) return;
  const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  rub.d += Math.hypot(x - rub.x, y - rub.y); rub.x = x; rub.y = y; rubGlass(x, y);
  const tr = treeOn();                                 // 톡톡 대신 문질러도 나무가 치워짐
  if (rub.d > 130) { rub.d = 0; if (onTree(tr, x, y)) treeHit(tr); }
});
for (const n of ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture']) cv.addEventListener(n, e => rubs.delete(e.pointerId));

// 시험 여행: 네 번이면 사건 열 가지와 날씨를 다 볼 수 있음
const TOUR = [
  { force: ['cow', 'balloon', 'red'], wx: 'rain' }, { force: ['tree', 'wave', 'duck'], wx: 'snow' },
  { force: ['tunnel', 'bridge', 'whale'], wx: 'night', a: 'sea' }, { force: ['birds', 'duck', 'cow'], wx: 'rainbow', a: 'field' },
];
let tourN = 0;

// ---------- 8) 화면 연결 ----------
const knob = leverEl.querySelector('.knob');
const lightBtn = document.getElementById('light');
const needle = document.getElementById('needle');
let lvRange = 100, drag = null, needleA = -95;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { /* 안 되는 폰 */ } };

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
  if (s === 'down' && !auto) { if (fork.open) leaveFork(); else if (wasStopped) { cue('depart'); say(/^on_/, 550, ...palAll(), 'go'); } }
  if (!drag) knobTo(s === 'down' ? 1 : 0, true);
  idle = 0;
}
leverEl.addEventListener('pointerdown', e => {
  if (drag || !running) return;
  e.preventDefault();
  try { leverEl.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
  drag = { id: e.pointerId, y0: e.clientY, p0: Number(knob.dataset.p || 0), moved: false, dead: locked };   // 잠긴 동안 잡은 손은 풀린 뒤에도 출발시키지 않음
  idle = 0;
});
leverEl.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const dy = e.clientY - drag.y0;
  if (Math.abs(dy) > 8) drag.moved = true;
  if (locked || drag.dead) return;
  const p = clamp(drag.p0 + dy / lvRange, 0, 1);
  knobTo(p, false);
  if (p > 0.6 && lever === 'up') setLever('down');
  else if (p < 0.4 && lever === 'down') setLever('up');
});
function leverEnd(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const tap = !drag.moved && e.type === 'pointerup', dead = drag.dead;   // 취소된 손길은 누른 걸로 치지 않음
  drag = null;
  if (tap && !locked && !dead) setLever(lever === 'up' ? 'down' : 'up');
  else if (tap && ask.open && !voice.busy) say('again_ask');   // 도착해선 먼저 다음 여행을 골라야 함
  else if (tap) {                                      // 사건이 풀리기 전엔 무엇을 할지 다시 알려 줌
    const w = evs.find(q => q.wait && !q.ok); if (w) { w.act[0].sh = clock; if (!voice.busy) { w.nagT = 0; say(EV[w.k].say); } }
  }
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
  snd.horn(); buzz(10); evHorn(); palHop();
  hornBtn.classList.add('on'); setTimeout(() => hornBtn.classList.remove('on'), 260);
});
lightBtn.addEventListener('pointerdown', e => {
  e.preventDefault();
  if (!running || !lightBtn.classList.contains('show')) return;
  headOn = !headOn; snd.click(); buzz(10);
  if (headOn && !arriving && !ask.wait && !ask.open) say(/^tunnel_in$/, 'light_on');   // 도착 인사는 끊지 않음
});
document.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('gesturestart', e => e.preventDefault());

// 시험용 패널
testBtn.addEventListener('click', () => { testPanel.hidden = !testPanel.hidden; });
testPanel.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.t === 'wx') { trip.wxOn = true; trip.wx = WX[(WX.indexOf(wx.now) + 1) % WX.length]; setWx(trip.wx); }
  else if (t.dataset.t === 'tour') {
    if (!running) return;
    reset(TOUR[tourN]); tourN = (tourN + 1) % TOUR.length; t.textContent = `시험 여행 ${tourN + 1}/4`; testPanel.hidden = true; say('ride');
  }
  else if (t.dataset.t === 'reset') reset();
  else if (t.dataset.t === 'mute') { snd.mute(!snd.muted); if (snd.muted) say(); t.textContent = snd.muted ? '소리 켜기' : '소리 끄기'; }
});

function begin() {
  snd.init();
  document.getElementById('start').hidden = true;
  running = true; idle = 0; cheer = true; cheerOff = 70;
  const t0 = performance.now();
  (function hi() {
    if (said) return;                                  // 그새 아이가 친구를 눌러 다른 말을 했으면 인사는 안 함
    if (hostTalk() && performance.now() - t0 < 12000) setTimeout(hi, 150);
    else if (HOST === 'party' && !GUEST.length) say('ride'); else say('hello', pals.some(p => p.st === 'wait') ? 'ride' : 'lever');   // 마을에서 온 친구가 다 앉아 있으면 곧바로 레버 이야기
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
    lvRange = Math.max(20, leverEl.clientHeight - knob.offsetHeight);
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
  audioTick(dt);
  fpsN++; fpsT += real;
  if (fpsT >= 1) {
    if (!testPanel.hidden) fpsEl.textContent = `초당 ${fpsN}장 · 화질 ${['높음', '보통', '낮음'][quality]}`;
    slow = running && fpsN < 45 ? slow + 1 : 0;
    if (slow >= 3 && quality < 2) { slow = 0; lowerQuality(); }
    fpsN = 0; fpsT = 0;
  }
}
document.addEventListener('visibilitychange', () => {
  cancelAnimationFrame(raf);
  if (document.hidden) { drag = null; rubs.clear(); knobTo(lever === 'down' ? 1 : 0, false); snd.suspend(); }
  else { last = 0; snd.resume(); raf = requestAnimationFrame(frame); }
});

resize();
raf = requestAnimationFrame(frame);

// 시험 도구용 (화면에는 영향 없음)
window.__train = {
  update, render, reset, setLever, setWx, buildTrip, openFork, chooseFork: pickFork, pickAgain, say, evHorn, treeHit, palAll, TOUR, wx, fx, glass, flock, pals, pal: pals[0],
  get segs() { return segs; }, get evs() { return evs; }, get hits() { return hits; }, get palSp() { return palSps[0]; },
  jump: (n, sp) => { n = clamp(Math.floor(n) || 0, 0, segs.length - DRAW - 3); arriving = false; closeFork(true); hideAsk(); ask.tok++; pals.forEach(p => { p.offAt = 0; }); if (locked) unlock(); evs.forEach(e => { e.wait = false; if (e.at < n) { e.on = false; e.over = true; } }); pos = n * SEG; v = sp || 0; stopIdx = stops.findIndex(s => s.seg * SEG >= pos - 1); if (stopIdx < 0) stopIdx = stops.length; lastSegIdx = n; },
  state: () => ({ pos, v, lever, arriving, locked, headOn, inTunnel, seg: Math.floor(pos / SEG), len: segs.length, trip, stops, stopIdx, forks, tunnels, forkOpen: fork.open, pick: fork.pick, ask: ask.open, cheer, voiceBusy: voice.busy }),
};
}

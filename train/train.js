/* 새 기차 2단계 시험판 — Canvas 2D 원근 선로
   1) 설정  2) 선로 만들기(여행·갈림길)  3) 그리기(하늘·선로·풍경·터널)  4) 운전(레버·속도·정차)
   5) 소리·목소리  6) 갈림길 화면·도착  7) 화면 연결 */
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
};
const DAY = { top: [110, 196, 250], hz: [214, 240, 255], fog: [214, 240, 255], light: 1,
  far: [150, 190, 222], near: [126, 196, 120] };
const NIGHT = { top: [10, 18, 56], hz: [46, 60, 112], fog: [38, 50, 98], light: 0.42,
  far: [42, 54, 96], near: [34, 62, 56] };
const TUN_FOG = [16, 14, 14];

// ---------- 2) 선로 만들기 ----------
// 한 번 여행 = 출발역 → 동네 두 곳(숲엔 터널) → 갈림길 1~2번 → 도착역.
// 갈림길에서 고르면 그 뒤만 다시 만든다(같은 여행의 같은 갈래는 늘 같은 모양).
const segs = [];
const lastY = () => segs.length ? segs[segs.length - 1].p2.y : 0;
let zoneNow = 'station';
function addSeg(curve, y) {
  const i = segs.length;
  segs.push({ i, curve, n: 0, fog: 0, clip: 0,
    p1: { y: lastY(), z: i * SEG, sx: 0, sy: 0, ss: 0, cz: 0 },
    p2: { y, z: (i + 1) * SEG, sx: 0, sy: 0, ss: 0, cz: 0 },
    spr: [], tun: false, ring: 0, plat: false, zone: zoneNow, g1: null, g2: null,
    stn: false, nospr: false, camTun: false, dark: false, br: null, br2: 0, water: 0, w2: 0 });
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
const FRIENDS = { sea: ['deer', 1, 'rabbit', 1], snow: ['deer', 1, 'rabbit', 1], dino: ['dino', 0.6, 'egg', 0.85], field: ['cow', 0.95, 'rabbit', 1], home: ['cow', 0.95, 'rabbit', 1] };

let tunnels = [], stops = [], forks = [], stopIdx = 0, trip = {};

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
  if (!s || s.tun || s.nospr) return;
  if (s.plat && x > 0 && x < 2700 && k !== 'station' && !(o && o.onPlat)) return;
  if (s.br !== null && Math.abs(x - s.br) < 1300 && !(o && o.onBr)) return;
  if (s.water && x < s.water + 300 && !(o && o.wet)) return;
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

// 역 하나(50구간): 30번째 구간에 서고, 46번째에 역 건물, 그 앞 플랫폼에 친구 둘
function stationBlock(kind) {
  zoneNow = kind === 'home' ? 'station' : kind;
  const b = segs.length;
  road(0, 50, 0, 0, 0);
  for (let i = b; i < b + 50; i++) segs[i].stn = true;
  for (let i = b + 4; i <= b + 48; i++) segs[i].plat = true;
  put(b + 46, 'station', 2750, { v: kind });
  const [big, bs, small, ss] = FRIENDS[kind];
  put(b + 40, big, 1100, { onPlat: true, hop: true, ph: 0, s: bs });
  put(b + 37, small, 1420, { onPlat: true, hop: true, ph: 1.3, s: ss });
  return b;
}
// 굽이굽이 오르내리는 길 n구간 (20~50구간마다 굽이·언덕이 바뀜)
function wander(n) {
  while (n > 0) {
    const len = Math.min(n, range(20, 50)), e = Math.floor(len / 4);
    const c = rnd() < 0.3 ? 0 : sideOf() * (1.8 + rnd() * 1.2);
    let dy = rnd() < 0.5 ? 0 : sideOf() * (400 + rnd() * 800);
    if (Math.abs(lastY() + dy) > 1600) dy = -dy;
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
  for (let i = a + 3; i < b; i += 3) segs[i].ring = 1;
  for (let i = a - 3; i <= a; i++) segs[i].nospr = true;
  segs[a - 1].camTun = true;                           // 입구 바로 앞부터 터널 안처럼 보임
  for (let i = a - 30; i <= b + 1; i++) segs[i].dark = true;   // 전조등 단추가 나오는 곳
  put(a - 8, 'rock', -1500); put(a - 14, 'rock', 1750, { s: 1.3 });
  tunnels.push({ a, b });
}
function gate() { road(0, 12, 0, 0, 0); put(segs.length - 6, 'gate', 0); }   // 선로 위 아치 문
// 동네 들머리의 큰 것들: 공룡나라는 표지판과 화산, 들판은 표지판
function landmarks(kind, at) {
  if (kind === 'dino') {
    put(at + 6, 'sign', 1100);
    [[25, -9000], [60, 11000], [95, -12000]].forEach(([d, x]) => put(at + d, 'volcano', x, { f: x > 0 }));
  } else if (kind === 'field') put(at + 6, 'sign', -1100, { v: 1 });
}

// 새 여행. from = 출발역('home'은 집 앞 역), nJ = 갈림길 수, first = 처음 여행(터널 있는 숲을 꼭 지나감)
function buildTrip(from, nJ, first) {
  segs.length = 0; tunnels = []; stops = []; forks = []; stopIdx = 0; nextBig = 0;
  trip = { from, nJ, seed: seedOf(Date.now() + Math.random() * 1e9) };
  seed = trip.seed;
  stationBlock(from);
  zoneNow = from === 'home' ? 'home' : from;
  road(0, 30, 0, 0, 0);
  const zones = first ? [pick(['farm', 'hill', 'village']), 'forest'] : shuffle(SCENIC).slice(0, 2);
  for (const z of zones) {
    zoneNow = z;
    wander(range(35, 60));
    if (z === 'forest' && (first || rnd() < 0.6)) tunnel();
    else if (rnd() < 0.5) gate();
    wander(range(35, 60));
  }
  road(0, 40, 0, 0, 0);                                // 갈림길 앞 곧은 길
  const J = segs.length, [a, b] = shuffle(KINDS.filter(k => k !== from));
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
  stops = stops.filter(s => s.seg < J); tunnels = tunnels.filter(t => t.a < J);
  seed = seedOf(trip.seed * 7 + fi * 101 + (choice === 'B' ? 13 : 0));
  nextBig = J;
  const marks = [];
  let B = choice === 'B';
  for (;;) {
    const f = forks[forks.length - 1], kind = B ? f.b : f.a;
    zoneNow = kind;
    if (B) { road(15, 30, 15, -2.6, 0); road(0, 10, 0, 0, 0); } else road(0, 70, 0, 0, 0);
    marks.push([f.J, B]);
    road(0, 30, 0, 0, 0);
    const leg = segs.length;
    wander(range(110, 130));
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
  const L = segs.length;
  for (let i = a; i < L; i++) {
    const s = segs[i];
    let r = 0, g = 0, b = 0, n = 0;
    for (let j = Math.max(0, i - 10); j <= Math.min(L - 1, i + 10); j++) { const c = ZT[segs[j].zone].g; r += c[0]; g += c[1]; b += c[2]; n++; }
    s.g1 = [Math.round(r / n), Math.round(g / n), Math.round(b / n)]; s.g2 = s.g1.map(v => v - 12);
    s.water = 0;
    if (s.zone === 'sea' && s.br === null && !s.tun) {
      let d = 1;
      for (; d < 24; d++) {
        const p = segs[i - d], q = segs[i + d];
        if (!p || p.zone !== 'sea' || p.br !== null || !q || q.zone !== 'sea' || q.br !== null) break;
      }
      s.water = -1500 - Math.max(0, 24 - d) * 1500;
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
      if (z === 'sea' && rnd() < 0.05) put(i, 'rock', -(2400 + rnd() * 5000), { wet: true, ...sz(0.7, 1.3) });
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
      if (rnd() < 0.04) put(i, 'rock', -(2400 + rnd() * 5000), { wet: true, ...sz(0.8, 1.6) });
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
buildTrip('home', 1, true);

// ---------- 3) 그리기 ----------
const app = document.getElementById('app');
const cv = document.getElementById('world');
const ctx = cv.getContext('2d', { alpha: false });
let W = 0, H = 0, VH = 0, U = 0, W2 = 0, HZ = 0, dpr = 1;
const mNear = DAY.near.slice();
let sky = DAY, skyGrad = null, F = 0, FC = DAY.fog, LT = 1;
let night = false, headOn = false, inTunnel = false, skyX = 0, clock = 0;
let cheer = false;                       // 역 친구들이 폴짝폴짝 반기는 중

function col(c, a) {
  const l = LT, f = F;
  const r = c[0] * l * (1 - f) + FC[0] * f, g = c[1] * l * (1 - f) + FC[1] * f, b = c[2] * l * (1 - f) + FC[2] * f;
  return a === undefined ? `rgb(${r | 0},${g | 0},${b | 0})` : `rgba(${r | 0},${g | 0},${b | 0},${a})`;
}
function setShade(n, tun, fog) {
  F = fog;
  if (tun) { FC = inTunnel ? TUN_FOG : sky.fog; LT = 0.3 + (headOn ? Math.max(0, 1 - n / 32) * 0.65 : 0.05); }
  else { FC = sky.fog; LT = sky.light + (night && headOn ? Math.max(0, 1 - n / 28) * 0.5 : 0); }
}
function rrPath(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function project(p, x, camY, camZ) {
  p.cz = p.z - camZ;
  const sc = DEPTH / Math.max(p.cz, NEAR);
  p.ss = sc; p.sx = W2 + sc * x * U; p.sy = HZ - sc * (p.y - camY) * U;
}
function poly(a, b, c, d, e, f, g, h, fill) {
  ctx.fillStyle = fill; ctx.beginPath();
  ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.lineTo(e, f); ctx.lineTo(g, h); ctx.closePath(); ctx.fill();
}
function band(p1, p2, a, b, fill, over = 0.5, o1 = 0, o2 = 0) {   // o1·o2 = 옆으로 비킨 만큼(갈래·물가)
  const k1 = p1.ss * U, k2 = p2.ss * U;
  poly(p1.sx + (o1 + a) * k1, p1.sy + over, p1.sx + (o1 + b) * k1, p1.sy + over, p2.sx + (o2 + b) * k2, p2.sy, p2.sx + (o2 + a) * k2, p2.sy, fill);
}
function rail(p1, p2, c, w, fill, o1 = 0, o2 = 0) {
  const k1 = p1.ss * U, k2 = p2.ss * U;
  const h1 = Math.max(w * k1, 0.9) / 2, h2 = Math.max(w * k2, 0.9) / 2;
  const x1 = p1.sx + (c + o1) * k1, x2 = p2.sx + (c + o2) * k2;
  poly(x1 - h1, p1.sy + 0.5, x1 + h1, p1.sy + 0.5, x2 + h2, p2.sy, x2 - h2, p2.sy, fill);
}

function drawSeg(s, maxy) {
  const p1 = s.p1, p2 = s.p2;
  const clip = p1.sy > maxy + 0.5;
  if (clip) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, maxy); ctx.clip(); }
  const alt = Math.floor(s.i / RUMBLE) % 2;
  // 터널 구간을 밖에서 볼 때: 양옆은 풀밭(언덕 뒤라 안 보임), 가운데만 어두운 바닥
  setShade(s.n, s.tun && inTunnel, s.fog);
  ctx.fillStyle = col(s.tun && inTunnel ? C.tunFloor : alt ? s.g1 : s.g2);
  ctx.fillRect(0, p2.sy, W, p1.sy - p2.sy + 1);
  if (s.water && !s.tun) {                             // 바다: 왼쪽은 물, 물가엔 하얀 거품
    band(p1, p2, -60000, 0, col(alt ? C.water1 : C.water2), 0.5, s.water, s.w2);
    band(p1, p2, -40, 110, col(C.foam), 0.5, s.water, s.w2);
  }
  const br = s.br !== null && !s.tun;                  // 안 고른 갈래
  if (br) band(p1, p2, -BALLAST, BALLAST, col(alt ? C.ballast1 : C.ballast2), 0.5, s.br, s.br2);
  if (s.tun && !inTunnel) { setShade(s.n, true, s.fog); band(p1, p2, -TUN_W * 3, TUN_W * 3, col(C.tunFloor), 1.2); }
  band(p1, p2, -BALLAST, BALLAST, col(s.tun ? C.tunBallast : alt ? C.ballast1 : C.ballast2));
  if (s.plat) {
    band(p1, p2, 760, 1800, col(C.plat));
    band(p1, p2, 760, 800, col(C.platSide));
    band(p1, p2, 800, 880, col(C.platEdge));
  }
  if (s.n < 50) {
    const t = SLEEPER_T, q = { sx: p1.sx + (p2.sx - p1.sx) * t, sy: p1.sy + (p2.sy - p1.sy) * t, ss: p1.ss + (p2.ss - p1.ss) * t };
    if (br) band(p1, q, -SLEEPER, SLEEPER, col(C.sleeper), 0.5, s.br, s.br + (s.br2 - s.br) * t);
    band(p1, q, -SLEEPER, SLEEPER, col(C.sleeper));
  }
  const rc = col(C.rail);
  if (br) {
    for (const x of [-RAIL, RAIL]) {
      rail(p1, p2, x, RAIL_W, rc, s.br, s.br2);
      if (s.n < 40) rail(p1, p2, x, RAIL_W * 0.3, col(C.railHi), s.br, s.br2);
    }
  }
  rail(p1, p2, -RAIL, RAIL_W, rc); rail(p1, p2, RAIL, RAIL_W, rc);
  if (s.n < 40) { const rh = col(C.railHi); rail(p1, p2, -RAIL, RAIL_W * 0.3, rh); rail(p1, p2, RAIL, RAIL_W * 0.3, rh); }
  if (clip) ctx.restore();
}

// 터널: 언덕 모양 판에 아치 구멍. 입구는 풀 언덕, 안쪽은 3구간마다 벽 고리.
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
function drawRing(s) {
  const p = s.p1, k = p.ss * U, cx = p.sx, gy = p.sy + 2;
  const clip = s.clip + 3 < gy;   // 앞 언덕에 가릴 때만 자름
  if (clip) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, s.clip + 3); ctx.clip(); }
  if (s.ring === 2) {
    setShade(s.n, false, s.fog);
    ctx.beginPath(); dome(cx, gy, TUN_W * 3.4 * k, TUN_H * 2.1 * k); arch(cx, gy, TUN_W * k, TUN_H * k);
    ctx.fillStyle = col(C.mound); ctx.fill('evenodd');
    ctx.beginPath(); dome(cx - TUN_W * 1.2 * k, gy - TUN_H * 1.35 * k, TUN_W * 0.9 * k, TUN_H * 0.32 * k);
    ctx.fillStyle = `rgba(255,255,255,${0.16 * (1 - F)})`; ctx.fill();
    ctx.beginPath(); arch(cx, gy, TUN_W * 1.24 * k, TUN_H * 1.17 * k); arch(cx, gy, TUN_W * k, TUN_H * k);
    ctx.fillStyle = col(C.stone); ctx.fill('evenodd');
  } else {
    setShade(s.n, true, s.fog);
    ctx.beginPath(); dome(cx, gy, TUN_W * 3.1 * k, TUN_H * 1.95 * k); arch(cx, gy, TUN_W * k, TUN_H * k);
    ctx.fillStyle = col(((s.i / 3) | 0) % 2 ? C.tunWall1 : C.tunWall2); ctx.fill('evenodd');
  }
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
function loadImg(name) {
  if (IMG[name]) return IMG[name];
  const o = IMG[name] = { ok: false, ar: 1 };
  const [file, tint] = name.split(':');
  const im0 = new Image();
  im0.onload = () => {
    const im = tint ? (RECOL[tint] ? recolored(im0, RECOL[tint]) : tinted(im0, TINT[tint])) : im0;
    const w = im0.naturalWidth, h = im0.naturalHeight, sw = 160, sh = sw * h / w;
    o.ar = h / w; o.big = im; o.bigSil = bake(im, w / 2, h / 2, true);
    o.mid = bake(im, sw * 2, sh * 2); o.small = bake(im, sw, sh); o.smallSil = bake(im, sw, sh, true);
    o.ok = true;
  };
  im0.src = 'img/' + file + '.webp';
  return o;
}
// 화면 크기에 맞는 사본으로 그림. 안개는 투명도로, 어둠은 검은 판을 덮어서.
function drawImg(o, x, y, w, h, pxW) {
  const src = pxW < 150 ? o.small : pxW < 300 ? o.mid : o.big;
  const sil = pxW < 150 ? o.smallSil : o.bigSil;
  ctx.globalAlpha = 1 - F; ctx.drawImage(src, x, y, w, h);
  const d = (1 - Math.min(1, LT)) * (1 - F);
  if (d > 0.02) { ctx.globalAlpha = d; ctx.drawImage(sil, x, y, w, h); }
  ctx.globalAlpha = 1;
}

// 도형 도우미 (그림이 아직 안 왔을 때). 단위는 세계 단위, 원점은 땅 위 가운데.
function circ(x, y, r, c) { ctx.fillStyle = col(c); ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill(); }
function ell(x, y, rx, ry, c) { ctx.fillStyle = col(c); ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 6.2832); ctx.fill(); }
function box(x, y, w, h, r, c) { ctx.fillStyle = col(c); ctx.beginPath(); rrPath(x, y, w, h, r); ctx.fill(); }
function shadow(rx) { ctx.fillStyle = `rgba(0,0,0,${0.16 * (1 - F)})`; ctx.beginPath(); ctx.ellipse(0, 0, rx, rx * 0.2, 0, 0, 6.2832); ctx.fill(); }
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
};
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

function drawSprite(s, sp) {
  const def = SPR[sp.k], p = s.p1;
  const k = p.ss * U * sp.s;
  const io = def.img && IMG[typeof def.img === 'function' ? def.img(sp) : def.img];
  if (io && io.ok) return drawImgSprite(s, sp, def, io, k);
  if (!def.draw) return;
  const wpx = def.w * k;
  if (wpx < 1.4) return;
  const sx = p.sx + sp.x * p.ss * U, sy = p.sy;
  if (sx + wpx < 0 || sx - wpx > W) return;
  if (sy - def.h * k > s.clip) return;
  setShade(s.n, false, s.fog);
  const clip = s.clip < sy;
  if (clip) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, s.clip); ctx.clip(); }
  ctx.save(); ctx.translate(sx, sy); ctx.scale((def.flip && sp.x > 0) !== !!sp.f ? -k : k, k);
  def.draw(sp);
  ctx.restore();
  if (clip) ctx.restore();
}

function drawImgSprite(s, sp, def, o, k) {
  const p = s.p1, w = def.iw, h = w * o.ar, wpx = w * k;
  if (wpx < 1.4) return;
  const sx = p.sx + sp.x * p.ss * U, sy = p.sy;
  if (sx + wpx < 0 || sx - wpx > W) return;
  if (sy - h * k > s.clip) return;
  setShade(s.n, false, s.fog);
  const clip = s.clip < sy;
  if (clip) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, s.clip); ctx.clip(); }
  ctx.save(); ctx.translate(sx, sy); ctx.scale((def.flip && sp.x > 0) !== !!sp.f ? -k : k, k);
  if (def.sh) shadow(w * def.sh);
  if (sp.hop && cheer) ctx.translate(0, -Math.abs(Math.sin(clock * 7 + sp.ph)) * h * 0.14);
  drawImg(o, -w / 2, -h * 0.97, w, h, wpx);
  ctx.restore();
  if (clip) ctx.restore();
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
function layer(offPx, by, h, per, c) {
  ctx.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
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
  if (night) {
    ctx.fillStyle = 'rgba(255,255,240,.85)';
    for (const [x, y, r] of stars) ctx.fillRect(frac(x - skyX * 0.05) * W, y * HZ, r, r);
    ctx.fillStyle = '#fff4c2'; ctx.beginPath(); ctx.arc(W * 0.22, HZ * 0.3, m * 0.05, 0, 6.2832); ctx.fill();
    ctx.fillStyle = `rgb(${sky.top})`; ctx.beginPath(); ctx.arc(W * 0.22 + m * 0.022, HZ * 0.3 - m * 0.012, m * 0.044, 0, 6.2832); ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(255,240,170,.35)'; ctx.beginPath(); ctx.arc(W * 0.8, HZ * 0.32, m * 0.09, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#ffe98a'; ctx.beginPath(); ctx.arc(W * 0.8, HZ * 0.32, m * 0.06, 0, 6.2832); ctx.fill();
    // 먼 것부터 그림
    const items = clouds.map(c => [c.z, 0, c]);
    if (IMG.tn_balloon && IMG.tn_balloon.ok) items.push([balloon.z, 1, balloon]);
    if (bird.z > 0) items.push([bird.z, 2, bird]);
    items.sort((p, q) => q[0] - p[0]);
    for (const [z, kind, o] of items) {
      const [x, y] = skyPt(o);
      ctx.globalAlpha = farFade(z);
      if (kind === 0) {
        const r = m * 0.05 * o.s * 3 / z;
        ctx.fillStyle = 'rgba(255,255,255,.92)';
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
  // 산 색: 앞으로 갈 동네 색으로 천천히 물듦 (공룡 나라는 갈색 산)
  const want = ZT[segs[Math.min(segs.length - 1, Math.floor(pos / SEG) + 25)].zone].m;
  for (let n = 0; n < 3; n++) mNear[n] += (want[n] - mNear[n]) * 0.02;
  const nc = night ? mNear.map((v, n) => v * NIGHT.near[n] / DAY.near[n]) : mNear;
  const fc = sky.far.map((v, n) => v + (nc[n] - sky.near[n]) * 0.25);
  layer(skyX * W * 0.25, HZ + 4, VH * 0.17, W * 0.62, fc.map(Math.round));
  layer(skyX * W * 0.5, HZ + 4, VH * 0.085, W * 0.34, nc.map(Math.round));
}

function render() {
  const L = segs.length;
  const base = segs[Math.min(Math.floor(pos / SEG), L - 1)];
  const pct = Math.min(1, (pos - base.i * SEG) / SEG);
  const camY = CAM_H + base.p1.y + (base.p2.y - base.p1.y) * pct;
  inTunnel = base.tun || base.camTun;
  drawSky();
  let x = 0, dx = -base.curve * pct, maxy = VH;
  for (let n = 0; n < DRAW; n++) {
    const s = segs[base.i + n]; if (!s) break;
    project(s.p1, x, camY, pos);
    project(s.p2, x + dx, camY, pos);
    x += dx; dx += s.curve;
    s.n = n; s.fog = 1 - Math.exp(-((n / DRAW) ** 2) * FOG_D); s.clip = maxy;
    if (s.p2.cz <= NEAR || s.p2.sy >= s.p1.sy || s.p2.sy >= maxy) continue;
    drawSeg(s, maxy);
    maxy = s.p2.sy;
  }
  for (let n = DRAW - 1; n > 0; n--) {
    const s = segs[base.i + n];
    if (!s || s.p1.cz < NEAR * 3) continue;
    if (s.ring) drawRing(s);
    for (const sp of s.spr) drawSprite(s, sp);
  }
  if (headOn && (night || inTunnel)) {
    const cy = HZ + (VH - HZ) * 0.55, g = ctx.createRadialGradient(W2, cy, 0, W2, cy, W * 0.45);
    g.addColorStop(0, 'rgba(255,240,170,0.26)'); g.addColorStop(1, 'rgba(255,240,170,0)');
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(0, HZ, W, VH - HZ);
    ctx.globalCompositeOperation = 'source-over';
  }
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
  clock += dt;
  while (stopIdx < stops.length && stops[stopIdx].seg * SEG < pos - 1) stopIdx++;
  const st = stops[stopIdx], d = st ? st.seg * SEG - pos : Infinity;   // 다음 정차 자리(갈림길·역)까지 남은 거리
  if (st && !arriving && !locked && v > 0 && d < v * v / (2 * A_ST) + SEG * 6) startArrive(st);
  if (arriving) {
    const vt = Math.min(Math.sqrt(2 * A_ST * Math.max(d - 2, 0)), MAX_V * 0.6);
    v = v > vt ? Math.max(vt, v - A_ST * 2 * dt) : Math.min(vt, v + ACC * dt);
  } else if (lever === 'down') v = Math.min(MAX_V, v + ACC * dt);
  else v = Math.max(0, v - BRAKE * dt);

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

  // 터널 앞·나온 뒤 안내
  for (const t of tunnels) {
    if (lastSegIdx < t.a - 26 && segIdx >= t.a - 26) { cue('tunnel'); say(600, 'tunnel_in', headOn ? null : 'light'); }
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
  if (locked && !arriving && clock >= unlockAt) { locked = false; leverEl.classList.remove('locked'); }
  // 멈춘 채 가만히 있으면 레버 힌트 (갈림길에서 아직 안 골랐으면 조각 고르기 안내가 먼저)
  const waiting = v === 0 && lever === 'up' && !locked && !(fork.open && !fork.pick && fork.nag < 3);
  if (waiting) idle += dt; else { idle = 0; nextHint = 12; }
  leverEl.classList.toggle('hint', idle > HINT_IDLE);
  if (idle > nextHint && nextHint < 60 && !voice.busy) {
    say(pos > STOP_SEG * SEG + 1 ? 'lever_again' : 'lever');
    nextHint = idle + 16;
  }
  if (cheer && pos > cheerOff * SEG) cheer = false;
  forkTick(dt); askTick(dt);
}
function startArrive(st) {
  arriving = true; locked = true; unlockAt = Infinity;
  drag = null;                                         // 레버를 쥔 채 도착해도 손을 놓은 걸로 침 (저절로 다시 출발하지 않게)
  setLever('up', true); leverEl.classList.add('locked');
  if (st.kind === 'station') { cue('arrive'); say(700, 'next_' + st.st); } else say('stop');
}
function arrive(st) {
  stopIdx++; arriving = false; v = 0;
  snd.hiss();
  if (st.kind === 'fork') { unlockAt = clock + 3; openFork(st.fi); }   // 화면이 열리자마자 레버가 당겨지지 않게 3초 잠금
  else { unlockAt = Infinity; arriveStation(st.st); }                  // 역에선 다음 여행을 고를 때까지 잠금
}
// 출발역 정차 자리로 되돌리기
function restart() {
  pos = STOP_SEG * SEG; v = 0; arriving = false; locked = false; unlockAt = 0; headOn = false;
  idle = 0; nextHint = 12; lastSegIdx = STOP_SEG; cheer = false; cheerOff = Infinity;
  drag = null; leverEl.classList.remove('locked'); setLever('up', true);
}
function reset() {
  closeFork(true); hideAsk(); ask.tok++; fadeEl.classList.remove('on'); say();
  buildTrip('home', 1, true); restart();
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
  return {
    init,
    get on() { return !!ac && !muted; },
    get muted() { return muted; },
    mute(m) { muted = m; if (out) out.gain.value = m ? 0 : 0.9; },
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
  const BASES = location.pathname.includes('/train/') ? ['../voice/g5/', 'voice/g5/'] : ['voice/g5/', '../voice/g5/'];
  let lines = null, base = null, gen = 0, busy = false, cur = null, curFin = null, vg = null;
  const bytes = {}, loading = {}, buf = new Map();
  const fnv = s => {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, '0');
  };
  const ready = fetch('voice_lines.json').then(r => r.json()).then(j => { lines = j; }).catch(() => { lines = {}; });
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  function getBytes(key) {
    if (bytes[key]) return Promise.resolve(bytes[key]);
    if (loading[key]) return loading[key];
    const p = (async () => {
      await ready;
      const text = lines[key]; if (!text) throw new Error('no line: ' + key);
      const name = fnv(text) + '.mp3';
      for (const b of base ? [base, ...BASES.filter(x => x !== base)] : BASES) {
        try {
          const r = await fetch(b + name);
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
    const b = await decode(await getBytes(key));
    if (b) { buf.set(key, b); if (buf.size > 16) buf.delete(buf.keys().next().value); }
    return b;
  }
  function stop() {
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
  async function say(...keys) {   // 새 말이 오면 하던 말은 멈춤
    const my = ++gen; stop();
    keys = keys.flat().filter(Boolean);
    if (!keys.length || snd.muted) { busy = false; return; }
    busy = true;
    const items = keys.map(k => typeof k === 'number' ? k : Promise.race([getBuf(k).catch(() => null), sleep(8000)]));   // 8초 안에 못 받으면 건너뜀
    try {
      for (let i = 0; i < items.length; i++) {
        const b = await items[i]; if (my !== gen) return;
        if (typeof b === 'number') { await sleep(b); if (my !== gen) return; continue; }
        if (!b) continue;
        await play(b); if (my !== gen) return;
        if (i < items.length - 1) { await sleep(150); if (my !== gen) return; }
      }
    } finally { if (my === gen) busy = false; }
  }
  async function pre() {   // 대사 파일을 미리 받아 둠 (한 번에 4개씩)
    await ready;
    const keys = Object.keys(lines); let i = 0;
    const worker = async () => { while (i < keys.length) { const k = keys[i++]; try { await getBytes(k); } catch (e) { /* 없는 파일 */ } } };
    await Promise.all([worker(), worker(), worker(), worker()]);
  }
  return { say, pre, stop, get busy() { return busy; } };
})();
const say = (...k) => { voice.say(...k).catch(() => {}); };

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
  if (locked && !arriving) { locked = false; unlockAt = 0; leverEl.classList.remove('locked'); }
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
  if (!fork.pick) { fork.pick = 'A'; say(550, 'straight', 'to_' + forks[fork.fi].a); } else say(550, 'go');
  closeFork();
}

// 도착: 친구들이 반겨 준 뒤 「다른 길로」「처음부터」를 아이가 고름 (저절로 넘어가지 않음)
const askEl = document.getElementById('ask'), fadeEl = document.getElementById('fade');
const ask = { open: false, wait: false, kind: 'sea', t: 0, nag: 0, tok: 0 };
function arriveStation(k) {
  ask.kind = k; ask.wait = true; ask.t = 0; ask.nag = 0; cheer = true; cheerOff = Infinity;
  say('arrive_' + k, 'look_' + k, 'greet', 'good');
}
function askTick(dt) {
  if (ask.wait) {
    ask.t += dt;
    if ((ask.t > 3 && !voice.busy) || ask.t > 14) { ask.wait = false; ask.t = 0; ask.open = true; askEl.hidden = false; say('again_ask'); }
  } else if (ask.open) {
    ask.t += dt;
    if (ask.t > 18 && !voice.busy && ask.nag < 2) { ask.nag++; ask.t = 0; say('again_ask'); }
  }
}
function hideAsk() { ask.open = false; ask.wait = false; askEl.hidden = true; }
function pickAgain(other) {
  if (!ask.open) return;
  hideAsk(); snd.click(); buzz(15);
  say(other ? 'again_other' : 'again_start', 'lever_again');
  fadeEl.classList.add('on');
  const tok = ++ask.tok;
  setTimeout(() => {
    if (tok !== ask.tok) return;
    if (other) buildTrip(ask.kind, Math.random() < 0.5 ? 1 : 2, false); else buildTrip('home', 1, true);
    restart(); cheer = true; cheerOff = 70; idle = HINT_IDLE; nextHint = HINT_IDLE + 14;
    fadeEl.classList.remove('on');
  }, 380);
}
document.getElementById('ask-other').addEventListener('click', () => pickAgain(true));
document.getElementById('ask-home').addEventListener('click', () => pickAgain(false));

// ---------- 7) 화면 연결 ----------
const leverEl = document.getElementById('lever');
const knob = leverEl.querySelector('.knob');
const hornBtn = document.getElementById('horn');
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
  if (s === 'down' && !auto) { if (fork.open) leaveFork(); else if (wasStopped) { cue('depart'); say(550, 'go'); } }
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
  snd.horn(); buzz(10);
  hornBtn.classList.add('on'); setTimeout(() => hornBtn.classList.remove('on'), 260);
});
lightBtn.addEventListener('pointerdown', e => {
  e.preventDefault();
  if (!running || !lightBtn.classList.contains('show')) return;
  headOn = !headOn; snd.click(); buzz(10);
  if (headOn && !arriving && !ask.wait && !ask.open) say('light_on');   // 도착 인사는 끊지 않음
});
document.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('gesturestart', e => e.preventDefault());

// 시험용 패널
const testBtn = document.getElementById('testbtn'), testPanel = document.getElementById('test'), fpsEl = document.getElementById('fps');
testBtn.addEventListener('click', () => { testPanel.hidden = !testPanel.hidden; });
function setNight(b) {
  night = b; sky = b ? NIGHT : DAY; skyGrad = null; app.classList.toggle('night', b);
  testPanel.querySelector('[data-t=night]').textContent = b ? '밤 끄기' : '밤 켜기';
}
testPanel.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.t === 'night') setNight(!night);
  else if (t.dataset.t === 'reset') reset();
  else if (t.dataset.t === 'mute') { snd.mute(!snd.muted); if (snd.muted) say(); t.textContent = snd.muted ? '소리 켜기' : '소리 끄기'; }
});

document.getElementById('go').addEventListener('click', () => {
  snd.init();
  try { const fs = app.requestFullscreen && app.requestFullscreen(); if (fs && fs.catch) fs.catch(() => {}); } catch (e) { /* 안 되면 그대로 */ }
  document.getElementById('start').hidden = true;
  say('hello', 'lever'); voice.pre().catch(() => {});
  running = true; idle = 0; cheer = true; cheerOff = 70;
});

function resize() {
  const r = app.getBoundingClientRect();
  W = Math.max(1, r.width); H = Math.max(1, r.height);
  const land = W > H;
  const d = clamp(land ? H * 0.36 : H * 0.3, land ? 120 : 170, land ? 190 : 260);
  document.documentElement.style.setProperty('--d', d + 'px');
  VH = Math.ceil(H - d + 26);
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
  const real = last ? (ts - last) / 1000 : 0.016, dt = Math.min(0.05, real); last = ts;
  if (running) update(dt);
  if (!fork.open) render();                // 갈림길 화면이 덮고 있을 땐 바깥은 안 그림
  if (fork.open || fork.closing) drawFork();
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
  raf = requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', () => {
  cancelAnimationFrame(raf);
  if (document.hidden) { drag = null; knobTo(lever === 'down' ? 1 : 0, false); snd.suspend(); }
  else { last = 0; snd.resume(); raf = requestAnimationFrame(frame); }
});

resize();
raf = requestAnimationFrame(frame);

// 시험 도구용 (화면에는 영향 없음)
window.__train = {
  update, render, reset, setLever, setNight, buildTrip, openFork, chooseFork: pickFork, pickAgain, say,
  jump: (n, sp) => { pos = n * SEG; v = sp || 0; stopIdx = stops.findIndex(s => s.seg * SEG >= pos - 1); if (stopIdx < 0) stopIdx = stops.length; lastSegIdx = n; },
  state: () => ({ pos, v, lever, arriving, locked, headOn, inTunnel, seg: Math.floor(pos / SEG), len: segs.length, trip, stops, stopIdx, forks, tunnels, forkOpen: fork.open, pick: fork.pick, ask: ask.open, cheer, voiceBusy: voice.busy }),
};
}

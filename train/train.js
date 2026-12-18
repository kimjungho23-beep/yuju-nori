/* 새 기차 1단계 시험판 — Canvas 2D 원근 선로 (임시 도형)
   1) 설정  2) 선로 만들기  3) 그리기(하늘·선로·풍경·터널)  4) 운전(레버·속도·정차)
   5) 소리  6) 화면 연결
   그림이 나오면 3)의 임시 도형(SPR)만 점토 그림으로 바꾸면 된다. */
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
};
const DAY = { top: [110, 196, 250], hz: [214, 240, 255], fog: [214, 240, 255], light: 1,
  far: [150, 190, 222], near: [126, 196, 120] };
const NIGHT = { top: [10, 18, 56], hz: [46, 60, 112], fog: [38, 50, 98], light: 0.42,
  far: [42, 54, 96], near: [34, 62, 56] };
const TUN_FOG = [16, 14, 14];

// ---------- 2) 선로 만들기 ----------
const segs = [];
const lastY = () => segs.length ? segs[segs.length - 1].p2.y : 0;
function addSeg(curve, y) {
  const i = segs.length;
  segs.push({ i, curve, n: 0, fog: 0, clip: 0,
    p1: { y: lastY(), z: i * SEG, sx: 0, sy: 0, ss: 0, cz: 0 },
    p2: { y, z: (i + 1) * SEG, sx: 0, sy: 0, ss: 0, cz: 0 },
    spr: [], tun: false, ring: 0, plat: false });
}
const easeIn = (a, b, p) => a + (b - a) * p * p;
const easeInOut = (a, b, p) => a + (b - a) * (-Math.cos(p * Math.PI) / 2 + 0.5);
function road(enter, hold, leave, curve, dy) {
  const y0 = lastY(), y1 = y0 + dy, tot = enter + hold + leave;
  for (let n = 0; n < enter; n++) addSeg(easeIn(0, curve, n / enter), easeInOut(y0, y1, (n + 1) / tot));
  for (let n = 0; n < hold; n++) addSeg(curve, easeInOut(y0, y1, (enter + n + 1) / tot));
  for (let n = 0; n < leave; n++) addSeg(easeInOut(curve, 0, n / leave), easeInOut(y0, y1, (enter + hold + n + 1) / tot));
}
road(0, 50, 0, 0, 0);          // 역
road(20, 40, 20, 0, 0);        // 들판 (소)
road(30, 40, 30, 2.2, 1200);   // 오른쪽으로 돌며 오르막
road(25, 50, 25, -3, -400);    // 마을, 왼쪽
road(20, 30, 20, 0, -800);     // 내리막
road(15, 20, 15, 2.4, 0);      // 숲 S자
road(15, 20, 15, -2.4, 0);
road(0, 30, 0, 0, 0);          // 터널 앞
const T0 = segs.length;
road(0, 70, 0, 0, 0);          // 터널
const T1 = segs.length;
road(0, 25, 0, 0, 0);
road(40, 60, 40, 2.6, 900);    // 긴 오른쪽 오르막
road(30, 40, 30, -1.8, -900);  // 왼쪽 내리막
road(0, 40, 0, 0, 0);          // 역 앞 직선
const LEN = segs.length * SEG;

for (let i = T0; i < T1; i++) segs[i].tun = true;
segs[T0].ring = 2;                                   // 입구
for (let i = T0 + 3; i < T1; i += 3) segs[i].ring = 1;
for (let i = 4; i <= 46; i++) segs[i].plat = true;

let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const sideOf = () => (rnd() < 0.5 ? -1 : 1);
function put(i, k, x, o) {
  const s = segs[((i % segs.length) + segs.length) % segs.length];
  if (s.tun || (i >= T0 - 3 && i <= T0)) return;
  if (s.plat && x > 0 && x < 2700 && k !== 'station') return;
  s.spr.push(Object.assign({ k, x, s: 1, v: 0 }, o));
}
// 동네: 구간마다 땅색·산색·나무·동물이 다름 (2단계 갈림길에서 동네 하나씩 고르게 바꾸기 쉽게)
const ZONES = [
  { to: 50, name: 'station', g: [156, 214, 112], m: [126, 196, 120] },
  { to: 130, name: 'farm', g: [160, 216, 108], m: [132, 200, 118] },
  { to: 230, name: 'hill', g: [182, 218, 104], m: [150, 204, 112] },
  { to: 330, name: 'village', g: [150, 212, 116], m: [128, 194, 126] },
  { to: 400, name: 'autumn', g: [184, 200, 102], m: [178, 168, 104] },
  { to: T1, name: 'forest', g: [112, 178, 92], m: [84, 150, 96] },
  { to: 765, name: 'dino', g: [196, 204, 112], m: [170, 150, 110] },
  { to: segs.length, name: 'home', g: [158, 216, 110], m: [126, 196, 120] },
];
const zoneAt = i => ZONES.findIndex(z => i < z.to);
const mixc = (a, b, t) => [0, 1, 2].map(n => Math.round(a[n] + (b[n] - a[n]) * t));
for (const s of segs) {             // 경계 20구간 동안 땅색이 천천히 바뀜
  const zi = zoneAt(s.i), z = ZONES[zi], nz = ZONES[(zi + 1) % ZONES.length];
  const t = Math.max(0, (s.i - (z.to - 20)) / 20) * 0.5;
  const pz = ZONES[(zi + ZONES.length - 1) % ZONES.length], from = zi ? pz.to : 0;
  const t0 = Math.max(0, 1 - (s.i - from) / 20) * 0.5;
  let g = mixc(z.g, nz.g, t); if (t0 > 0) g = mixc(g, pz.g, t0);
  s.g1 = g; s.g2 = g.map(v => v - 12); s.zone = zi;
}
const pick = a => a[(rnd() * a.length) | 0];
const sz = (a, b) => ({ s: a + rnd() * (b - a) });
// 나무 한 그루: 색·크기·좌우뒤집기가 다 다르게
const tree = (i, x, tints, a = 0.75, b = 1.35) => put(i, 'tree', x, { t: pick(tints), f: rnd() < 0.5, ...sz(a, b) });
// 무리: 한 자리에 몇 개를 모아 둠 (똑같은 간격으로 하나씩 나오지 않게)
function clump(i, side, x0, n, fn) {
  for (let k = 0; k < n; k++) fn(i + ((rnd() * 6) | 0), side * (x0 + rnd() * 900));
}
const animal = (i, k, x) => put(i, k, x, { f: rnd() < 0.5, ...sz(0.85, 1.15) });
let nextBig = 0;
for (const s of segs) {
  const i = s.i, z = ZONES[s.zone].name, side = sideOf();
  if (z === 'station') {
    if (rnd() < 0.12) tree(i, -(1500 + rnd() * 3000), ['', 'lime']);
    if (rnd() < 0.12) put(i, 'flower', -(720 + rnd() * 400), { v: (rnd() * 3) | 0 });
  } else if (z === 'farm') {
    if (i % 9 === 0) put(i, 'pole', -860);
    if (rnd() < 0.08) tree(i, side * (2200 + rnd() * 3500), ['', '', 'lime']);
    if (rnd() < 0.1) put(i, 'flower', side * (720 + rnd() * 380), { v: (rnd() * 3) | 0 });
    if (rnd() < 0.05) put(i, 'hay', side * (1300 + rnd() * 1600), { f: rnd() < 0.5, ...sz(0.8, 1.2) });
    if (i === 64 || i === 88 || i === 112) {       // 소 떼: 서 있는 소·누운 소가 섞여 2~3마리, 왼쪽·오른쪽 번갈아
      const sd = i === 88 ? 1 : -1, n = i === 88 ? 3 : 2;
      for (let k = 0; k < n; k++) animal(i + k * 3, (k + i) % 3 === 1 ? 'cowz' : 'cow', sd * (1500 + k * 700 + rnd() * 300));
    }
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
  }
}
// 동네마다 하나씩 있는 큰 것들
put(T0 - 8, 'rock', -1500); put(T0 - 14, 'rock', 1750, { s: 1.3 });
put(T1 + 6, 'sign', 1100);                                   // 터널 나오면 공룡 나라 표지판
[[T1 + 30, -9000], [T1 + 70, 11000], [T1 + 120, -12000]].forEach(([i, x]) => put(i, 'volcano', x, { f: x > 0 }));
put(770, 'sign', -1100, { v: 1 });                           // 들판으로 돌아오는 표지판
put(42, 'station', 2950);
[60, 226, 392, 600].forEach(i => { if (i < segs.length - 50) put(i, 'gate', 0); });

// ---------- 3) 그리기 ----------
const app = document.getElementById('app');
const cv = document.getElementById('world');
const ctx = cv.getContext('2d', { alpha: false });
let W = 0, H = 0, VH = 0, U = 0, W2 = 0, HZ = 0, dpr = 1;
const mNear = DAY.near.slice();
let sky = DAY, skyGrad = null, F = 0, FC = DAY.fog, LT = 1;
let night = false, headOn = false, inTunnel = false, skyX = 0, clock = 0;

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
function band(p1, p2, a, b, fill, over = 0.5) {
  const k1 = p1.ss * U, k2 = p2.ss * U;
  poly(p1.sx + a * k1, p1.sy + over, p1.sx + b * k1, p1.sy + over, p2.sx + b * k2, p2.sy, p2.sx + a * k2, p2.sy, fill);
}
function rail(p1, p2, c, w, fill) {
  const k1 = p1.ss * U, k2 = p2.ss * U;
  const h1 = Math.max(w * k1, 0.9) / 2, h2 = Math.max(w * k2, 0.9) / 2;
  const x1 = p1.sx + c * k1, x2 = p2.sx + c * k2;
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
  if (s.tun && !inTunnel) { setShade(s.n, true, s.fog); band(p1, p2, -TUN_W * 3, TUN_W * 3, col(C.tunFloor), 1.2); }
  band(p1, p2, -BALLAST, BALLAST, col(s.tun ? C.tunBallast : alt ? C.ballast1 : C.ballast2));
  if (s.plat) {
    band(p1, p2, 760, 1800, col(C.plat));
    band(p1, p2, 760, 800, col(C.platSide));
    band(p1, p2, 800, 880, col(C.platEdge));
  }
  if (s.n < 50) {
    const t = SLEEPER_T, q = { sx: p1.sx + (p2.sx - p1.sx) * t, sy: p1.sy + (p2.sy - p1.sy) * t, ss: p1.ss + (p2.ss - p1.ss) * t };
    band(p1, q, -SLEEPER, SLEEPER, col(C.sleeper));
  }
  const rc = col(C.rail);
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
function loadImg(name) {
  if (IMG[name]) return IMG[name];
  const o = IMG[name] = { ok: false, ar: 1 };
  const [file, tint] = name.split(':');
  const im0 = new Image();
  im0.onload = () => {
    const im = tint ? tinted(im0, TINT[tint]) : im0;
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
  station: { img: 'tn_st_sea', iw: 2600, sh: 0.46, w: 1800, h: 1650, draw() {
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
  dino: { img: 'tn_dino', iw: 1150, sh: 0.32, flip: true },
  egg: { img: 'tn_dino_egg', iw: 640, sh: 0.38 },
  volcano: { img: 'tn_volcano', iw: 5200, sh: 0 },
  sign: { img: o => (o.v ? 'tn_sign_field' : 'tn_sign_dino'), iw: 560, sh: 0.15 },
};
for (const k in SPR) {
  const d = SPR[k];
  if (!d.img) continue;
  const names = typeof d.img === 'function' ? [d.img({ v: 0 }), d.img({ v: 1 })] : [d.img];
  names.forEach(loadImg);
}
Object.keys(TINT).forEach(t => loadImg('tree:' + t));
loadImg('tn_balloon'); ['tn_bird1', 'tn_bird2', 'tn_bird3'].forEach(loadImg);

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
  const want = ZONES[segs[(Math.floor(pos / SEG) + 25) % segs.length].zone].m;
  for (let n = 0; n < 3; n++) mNear[n] += (want[n] - mNear[n]) * 0.02;
  const nc = night ? mNear.map((v, n) => v * NIGHT.near[n] / DAY.near[n]) : mNear;
  const fc = sky.far.map((v, n) => v + (nc[n] - sky.near[n]) * 0.25);
  layer(skyX * W * 0.25, HZ + 4, VH * 0.17, W * 0.62, fc.map(Math.round));
  layer(skyX * W * 0.5, HZ + 4, VH * 0.085, W * 0.34, nc.map(Math.round));
}

function render() {
  const L = segs.length;
  const base = segs[Math.floor(pos / SEG) % L];
  const pct = (pos % SEG) / SEG;
  const camY = CAM_H + base.p1.y + (base.p2.y - base.p1.y) * pct;
  inTunnel = base.tun || (base.i >= T0 - 1 && base.i < T0);
  drawSky();
  let x = 0, dx = -base.curve * pct, maxy = VH;
  for (let n = 0; n < DRAW; n++) {
    const s = segs[(base.i + n) % L];
    const camZ = pos - (s.i < base.i ? LEN : 0);
    project(s.p1, x, camY, camZ);
    project(s.p2, x + dx, camY, camZ);
    x += dx; dx += s.curve;
    s.n = n; s.fog = 1 - Math.exp(-((n / DRAW) ** 2) * FOG_D); s.clip = maxy;
    if (s.p2.cz <= NEAR || s.p2.sy >= s.p1.sy || s.p2.sy >= maxy) continue;
    drawSeg(s, maxy);
    maxy = s.p2.sy;
  }
  for (let n = DRAW - 1; n > 0; n--) {
    const s = segs[(base.i + n) % L];
    if (s.p1.cz < NEAR * 3) continue;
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
let pos = STOP_SEG * SEG, v = 0, lever = 'up', locked = false, arriving = false, armed = false;
let traveled = 0, idle = 0, running = false, lastSegIdx = STOP_SEG;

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
  let d = STOP_SEG * SEG - pos; if (d < 0) d += LEN;   // 역 정차 자리까지 남은 거리
  if (!armed && traveled > SEG * 80) armed = true;
  if (armed && !arriving && lever === 'down' && v > 0 && d < v * v / (2 * A_ST) + SEG * 6) startArrive();
  if (arriving) {
    const vt = Math.min(Math.sqrt(2 * A_ST * Math.max(d - 2, 0)), MAX_V * 0.6);
    v = v > vt ? Math.max(vt, v - A_ST * 2 * dt) : Math.min(vt, v + ACC * dt);
  } else if (lever === 'down') v = Math.min(MAX_V, v + ACC * dt);
  else v = Math.max(0, v - BRAKE * dt);

  const step = v * dt;
  if (arriving && (step >= d || d < 3)) { pos = STOP_SEG * SEG; arrive(); }
  else pos = (pos + step) % LEN;
  traveled += step;
  const segIdx = Math.floor(pos / SEG);
  const dSky = segs[segIdx].curve * (step / SEG) * 0.0016;
  skyX += dSky;
  moveSky(dt, step, dSky);

  // 터널 앞 안내
  const cueAt = T0 - 26;
  if (lastSegIdx < cueAt && segIdx >= cueAt) cue('tunnel');
  lastSegIdx = segIdx;

  // 전조등: 밤이거나 터널 앞·안일 때만
  const need = night || (segIdx >= T0 - 30 && segIdx < T1 + 2);
  if (!need && headOn) { headOn = false; }
  lightBtn.classList.toggle('show', need);
  lightBtn.classList.toggle('blink', need && !headOn);
  lightBtn.classList.toggle('on', headOn);

  // 멈춘 채 가만히 있으면 레버 힌트
  if (v === 0 && lever === 'up' && !locked) idle += dt; else idle = 0;
  leverEl.classList.toggle('hint', idle > HINT_IDLE);
}
function startArrive() {
  arriving = true; locked = true;
  setLever('up', true); leverEl.classList.add('locked');
  cue('arrive');
}
function arrive() {
  arriving = false; locked = false; armed = false; traveled = 0; v = 0;
  leverEl.classList.remove('locked');
  snd.hiss();
}
function reset() {
  pos = STOP_SEG * SEG; v = 0; arriving = false; locked = false; armed = false; traveled = 0; headOn = false; idle = 0;
  lastSegIdx = STOP_SEG; leverEl.classList.remove('locked');
  setLever('up', true);
}

// ---------- 5) 소리 (임시 소리: Web Audio로 만든 칙칙폭폭·경적·딩동) ----------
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
    rumble(level) { if (rumbleG) rumbleG.gain.setTargetAtTime(muted ? 0 : level, ac.currentTime, 0.15); },
    suspend() { ac && ac.suspend && ac.suspend(); },
    resume() { ac && ac.resume && ac.resume(); },
  };
})();
// 안내 소리 자리 (3단계에서 녹음 대사로 바꿈)
function cue(kind) {
  if (kind === 'depart') snd.chime([784, 988, 1175]);
  else if (kind === 'arrive') snd.chime([1175, 932]);
  else if (kind === 'tunnel') snd.chime([880, 1109, 880]);
}
let chuffPh = 0, chuffN = 0, clackIdx = -1;
function audioTick(dt) {
  if (!snd.on) return;
  const sp = v / MAX_V;
  snd.rumble(v > 1 ? (0.05 + 0.14 * sp) * (inTunnel ? 1.7 : 1) : 0);
  if (v > SEG * 0.3) {
    chuffPh += dt * (1.2 + sp * 6.5);
    if (chuffPh >= 1) { chuffPh %= 1; chuffN++; snd.chuff(0.1 + 0.22 * sp, chuffN % 4 === 0); }
  }
  const ci = Math.floor(pos / (SEG * 6));
  if (ci !== clackIdx) { if (v > SEG * 2 && clackIdx !== -1) snd.clack(); clackIdx = ci; }
}

// ---------- 6) 화면 연결 ----------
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
  if (s === 'down' && wasStopped && !auto) cue('depart');
  if (!drag) knobTo(s === 'down' ? 1 : 0, true);
  idle = 0;
}
leverEl.addEventListener('pointerdown', e => {
  if (drag || !running) return;
  e.preventDefault();
  try { leverEl.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
  drag = { id: e.pointerId, y0: e.clientY, p0: Number(knob.dataset.p || 0), moved: false };
  idle = 0;
});
leverEl.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const dy = e.clientY - drag.y0;
  if (Math.abs(dy) > 8) drag.moved = true;
  if (locked) return;
  const p = clamp(drag.p0 + dy / lvRange, 0, 1);
  knobTo(p, false);
  if (p > 0.6 && lever === 'up') setLever('down');
  else if (p < 0.4 && lever === 'down') setLever('up');
});
function leverEnd(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const tap = !drag.moved;
  drag = null;
  if (tap && !locked) setLever(lever === 'up' ? 'down' : 'up');
  knobTo(lever === 'down' ? 1 : 0, true);
}
leverEl.addEventListener('pointerup', leverEnd);
leverEl.addEventListener('pointercancel', leverEnd);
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
  else if (t.dataset.t === 'mute') { snd.mute(!snd.muted); t.textContent = snd.muted ? '소리 켜기' : '소리 끄기'; }
});

document.getElementById('go').addEventListener('click', () => {
  snd.init();
  try { const fs = app.requestFullscreen && app.requestFullscreen(); if (fs && fs.catch) fs.catch(() => {}); } catch (e) { /* 안 되면 그대로 */ }
  document.getElementById('start').hidden = true;
  running = true; idle = 0;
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
  skyGrad = null;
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
  const dt = Math.min(0.05, last ? (ts - last) / 1000 : 0.016); last = ts;
  if (running) update(dt);
  render();
  const target = -95 + 185 * (v / MAX_V);
  needleA += (target - needleA) * Math.min(1, dt * 8);
  needle.setAttribute('transform', `rotate(${needleA.toFixed(1)} 50 56)`);
  audioTick(dt);
  fpsN++; fpsT += dt;
  if (fpsT >= 1) {
    if (!testPanel.hidden) fpsEl.textContent = `초당 ${fpsN}장 · 화질 ${['높음', '보통', '낮음'][quality]}`;
    slow = running && fpsN < 45 ? slow + 1 : 0;
    if (slow >= 2 && quality < 2) { slow = 0; lowerQuality(); }
    fpsN = 0; fpsT = 0;
  }
  raf = requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { cancelAnimationFrame(raf); snd.suspend(); }
  else { last = 0; snd.resume(); raf = requestAnimationFrame(frame); }
});

resize();
raf = requestAnimationFrame(frame);

// 시험 도구용 (화면에는 영향 없음)
window.__train = { update, render, reset, setLever, setNight, jump: (n, sp) => { pos = n * SEG; v = sp || 0; }, state: () => ({ pos, v, lever, arriving, locked, armed, headOn, inTunnel, seg: Math.floor(pos / SEG), T0, T1, LEN }) };
}

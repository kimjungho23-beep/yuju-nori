// 알갱이: 물방울·거품·별·하트·가루·잎·연기... 그림은 켤 때 한 장(1024×1024, 128칸)에 직접 그려요.
import { col, H } from './gl.js';

const C = 128, COLS = 8;
export const K = { dot: 0, ball: 1, star: 2, heart: 3, drop: 4, bubble: 5, spark: 6, leaf: 7, petal: 8, note: 9, puff: 10, crumb: 11, snow: 12, ring: 13, paper: 14, zzz: 15, splat: 16, flame: 17, note2: 18, seed: 19, glow: 20, streak: 21, bang: 22, swirl: 23, tri: 24, plus: 25, popcorn: 26, feather: 27, foam: 28, coin: 29, q: 30, ray: 31 };

let R, tex;
export function initFx(r) { R = r; const c = document.createElement('canvas'); c.width = c.height = 1024; paint(c.getContext('2d')); tex = R.fromSource(c, { mip: true }); FX.tex = tex; }
const UV = k => { const x = k % COLS, y = k / COLS | 0, e = .5 / 1024; return [x / 8 + e, y / 8 + e, (x + 1) / 8 - e, (y + 1) / 8 - e]; };
const UVS = Array.from({ length: 64 }, (_, k) => UV(k));
export const uvOf = k => UVS[k];

function paint(g) {
  const cell = (k, f) => { g.save(); g.translate((k % COLS) * C + C / 2, (k / COLS | 0) * C + C / 2); g.beginPath(); g.rect(-C / 2 + 1, -C / 2 + 1, C - 2, C - 2); g.clip(); f(g); g.restore(); };
  const rad = (x0, y0, r0, x1, y1, r1, ...s) => { const q = g.createRadialGradient(x0, y0, r0, x1, y1, r1); s.forEach(([a, c]) => q.addColorStop(a, c)); return q; };
  const W = a => `rgba(255,255,255,${a})`, B = a => `rgba(0,0,0,${a})`;
  // 흰색으로 그려 두고 쓸 때 색을 곱해요. 가장자리는 조금 어둡게 해서 점토처럼 볼록하게.
  const puffy = (path, r = 50) => { g.beginPath(); path(); g.fillStyle = '#fff'; g.fill(); g.save(); g.clip(); g.fillStyle = rad(-r * .3, -r * .4, r * .1, 0, 0, r * 1.25, [0, B(0)], [.62, B(.05)], [1, B(.34)]); g.fillRect(-64, -64, 128, 128); g.fillStyle = rad(-r * .35, -r * .45, 0, -r * .35, -r * .45, r * .5, [0, W(.95)], [1, W(0)]); g.globalCompositeOperation = 'lighter'; g.fillRect(-64, -64, 128, 128); g.restore(); };
  cell(0, () => { g.fillStyle = rad(0, 0, 0, 0, 0, 62, [0, W(1)], [.25, W(.72)], [.6, W(.22)], [1, W(0)]); g.fillRect(-64, -64, 128, 128); });
  cell(1, () => puffy(() => g.arc(0, 0, 54, 0, 7), 54));
  cell(2, () => puffy(() => star(g, 5, 58, 30, 6)));
  cell(3, () => puffy(() => { g.moveTo(0, 50); g.bezierCurveTo(-78, -4, -50, -62, -20, -48); g.quadraticCurveTo(-4, -42, 0, -26); g.quadraticCurveTo(4, -42, 20, -48); g.bezierCurveTo(50, -62, 78, -4, 0, 50); }));
  cell(4, () => { g.beginPath(); g.moveTo(0, -58); g.bezierCurveTo(16, -26, 36, -2, 36, 20); g.arc(0, 20, 36, 0, Math.PI); g.bezierCurveTo(-36, -2, -16, -26, 0, -58); g.fillStyle = W(.78); g.fill(); g.save(); g.clip(); g.fillStyle = rad(8, 26, 4, 0, 14, 48, [0, W(.0)], [.75, W(.25)], [1, W(.95)]); g.fillRect(-64, -64, 128, 128); g.restore(); g.fillStyle = W(1); g.beginPath(); g.ellipse(-13, 12, 7, 13, .4, 0, 7); g.fill(); });
  cell(5, () => { g.fillStyle = rad(0, 0, 30, 0, 0, 57, [0, W(.02)], [.7, W(.10)], [.9, W(.42)], [.97, W(.85)], [1, W(0)]); g.beginPath(); g.arc(0, 0, 57, 0, 7); g.fill(); g.strokeStyle = W(.95); g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, 42, 3.5, 4.5); g.stroke(); g.fillStyle = W(.95); g.beginPath(); g.arc(-14, -44, 4, 0, 7); g.fill(); g.strokeStyle = W(.4); g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 44, .5, 1.3); g.stroke(); });
  cell(6, () => { g.fillStyle = rad(0, 0, 0, 0, 0, 40, [0, W(.9)], [.3, W(.3)], [1, W(0)]); g.fillRect(-64, -64, 128, 128); g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 9 : 60; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.fill(); });
  cell(7, () => { puffy(() => { g.moveTo(-52, 30); g.bezierCurveTo(-44, -40, 20, -58, 54, -40); g.bezierCurveTo(56, 10, 10, 52, -52, 30); }); g.strokeStyle = B(.22); g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(-50, 34); g.quadraticCurveTo(-6, 4, 42, -30); g.stroke(); });
  cell(8, () => puffy(() => { g.moveTo(0, 54); g.bezierCurveTo(-56, 20, -44, -52, 0, -54); g.bezierCurveTo(44, -52, 56, 20, 0, 54); }));
  const note = two => { puffy(() => { if (two) { g.ellipse(-28, 38, 21, 16, -.35, 0, 7); g.moveTo(46, 28); g.ellipse(30, 28, 21, 16, -.35, 0, 7); g.rect(-15, -38, 11, 76); g.rect(43, -48, 11, 76); g.moveTo(-15, -38); g.lineTo(54, -52); g.lineTo(54, -30); g.lineTo(-15, -16); } else { g.ellipse(-14, 38, 23, 18, -.35, 0, 7); g.rect(0, -52, 12, 90); g.moveTo(0, -52); g.bezierCurveTo(14, -30, 48, -26, 34, 8); g.bezierCurveTo(34, -10, 14, -16, 0, -20); } }); };
  cell(9, () => note(false)); cell(18, () => note(true));
  cell(10, () => { for (const [x, y, r] of [[-22, 10, 34], [22, 12, 32], [0, -16, 36], [-4, 22, 34], [28, -12, 22], [-30, -12, 22]]) { g.fillStyle = rad(x - r * .3, y - r * .4, 0, x, y, r, [0, W(.95)], [.6, W(.62)], [1, W(0)]); g.fillRect(-64, -64, 128, 128); } });
  cell(11, () => puffy(() => { g.moveTo(-40, -22); g.lineTo(-6, -46); g.lineTo(38, -28); g.lineTo(46, 16); g.lineTo(8, 44); g.lineTo(-38, 26); g.closePath(); }, 46));
  cell(12, () => { g.strokeStyle = '#fff'; g.lineWidth = 9; g.lineCap = 'round'; for (let i = 0; i < 6; i++) { g.save(); g.rotate(i * Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -50); g.moveTo(0, -30); g.lineTo(-14, -42); g.moveTo(0, -30); g.lineTo(14, -42); g.stroke(); g.restore(); } g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 11, 0, 7); g.fill(); });
  cell(13, () => { g.fillStyle = rad(0, 0, 36, 0, 0, 60, [0, W(0)], [.55, W(.35)], [.8, W(1)], [1, W(0)]); g.fillRect(-64, -64, 128, 128); });
  cell(14, () => puffy(() => rr(g, -26, -40, 52, 80, 10), 60));
  cell(15, () => { g.fillStyle = '#fff'; g.font = '900 104px "Jua","Arial Rounded MT Bold",Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('z', 0, -6); });
  cell(16, () => puffy(() => { const n = 11; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, r = 33 + (i % 2 ? 20 : 0) + (i * 7 % 5) * 1.5, x = Math.cos(a) * r, y = Math.sin(a) * r; if (!i) g.moveTo(x, y); else { const pa = (i - .5) / n * Math.PI * 2; g.quadraticCurveTo(Math.cos(pa) * 32, Math.sin(pa) * 32, x, y); } } }, 46));
  cell(17, () => { g.fillStyle = rad(0, 18, 0, 0, 10, 50, [0, W(1)], [.45, W(.9)], [1, W(0)]); g.beginPath(); g.moveTo(0, -60); g.bezierCurveTo(18, -24, 42, 0, 34, 28); g.bezierCurveTo(26, 58, -26, 58, -34, 28); g.bezierCurveTo(-42, 0, -12, -20, 0, -60); g.fill(); });
  cell(19, () => puffy(() => g.ellipse(0, 0, 24, 44, 0, 0, 7), 44));
  cell(20, () => { g.fillStyle = rad(0, 0, 0, 0, 0, 63, [0, W(.75)], [.12, W(.5)], [.4, W(.16)], [1, W(0)]); g.fillRect(-64, -64, 128, 128); });
  cell(21, () => { const q = g.createLinearGradient(0, -60, 0, 60); q.addColorStop(0, W(0)); q.addColorStop(.75, W(.9)); q.addColorStop(1, W(.2)); g.fillStyle = q; g.beginPath(); g.ellipse(0, 0, 9, 60, 0, 0, 7); g.fill(); });
  cell(22, () => puffy(() => star(g, 10, 60, 40, 3)));
  cell(23, () => { g.strokeStyle = '#fff'; g.lineWidth = 12; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i < 60; i++) { const a = i * .22, r = 5 + i * .8; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); });
  cell(24, () => puffy(() => { g.moveTo(0, -46); g.lineTo(46, 36); g.lineTo(-46, 36); g.closePath(); }));
  cell(25, () => puffy(() => { rr(g, -14, -48, 28, 96, 12); rr(g, -48, -14, 96, 28, 12); }));
  cell(26, () => { g.fillStyle = '#c47a26'; g.beginPath(); g.ellipse(-4, 41, 17, 9, .15, 0, 7); g.fill(); for (const [x, y, r] of [[-26, 16, 24], [22, 20, 25], [-2, 26, 20], [33, -8, 19], [-32, -14, 19], [8, -24, 30], [-14, -8, 25]]) { g.fillStyle = rad(x - r * .34, y - r * .46, r * .06, x, y, r, [0, '#ffffff'], [.5, '#fffdf4'], [.8, '#ffefc0'], [1, '#e9b650']); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } g.strokeStyle = 'rgba(214,150,52,.75)'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.arc(4, 4, 15, .3, 1.5); g.stroke(); g.beginPath(); g.arc(-20, 4, 12, 3.4, 4.5); g.stroke(); });   // 팝콘: 크기 제각각인 덩어리에 갈색 껍질 한 조각
  cell(27, () => puffy(() => { g.moveTo(-54, 20); g.bezierCurveTo(-30, -36, 34, -44, 56, -18); g.bezierCurveTo(40, 22, -20, 34, -54, 20); }));
  cell(28, () => { for (const [x, y, r] of [[-18, 12, 34], [20, 14, 30], [0, -14, 34], [-34, -6, 18], [34, -10, 17], [4, 32, 20]]) { g.fillStyle = rad(x - r * .32, y - r * .4, r * .1, x, y, r, [0, '#ffffff'], [.7, '#f3f9ff'], [.93, '#cfe4f7'], [1, 'rgba(190,218,244,.0)']); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } });
  cell(29, () => { puffy(() => g.arc(0, 0, 54, 0, 7), 54); g.strokeStyle = B(.18); g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 38, 0, 7); g.stroke(); });
  cell(30, () => { g.fillStyle = '#fff'; g.font = '900 112px "Jua","Arial Rounded MT Bold",Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 0, 6); });
  cell(31, () => { const q = g.createLinearGradient(0, -62, 0, 62); q.addColorStop(0, W(.85)); q.addColorStop(1, W(0)); g.fillStyle = q; g.beginPath(); g.moveTo(-10, -62); g.lineTo(10, -62); g.lineTo(44, 62); g.lineTo(-44, 62); g.fill(); });
}
function star(g, n, r0, r1, round) { for (let i = 0; i <= n * 2; i++) { const a = i * Math.PI / n - Math.PI / 2, r = i % 2 ? r1 : r0 - round; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r + 3); } g.closePath(); g.lineJoin = 'round'; }
function rr(g, x, y, w, h, r) { g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); }

const MAX = 1500, rnd = Math.random, TAU = Math.PI * 2;
const pick = a => a[rnd() * a.length | 0];
export const FX = {
  list: [], pool: [], tex: null, wind: 0,
  // 하나 내보내기. z: 0=친구들 뒤(back), 1=친구들 앞(기본)
  add(o) {
    if (this.list.length >= MAX) return null; const p = this.pool.pop() || {};
    p.k = o.k || 0; p.x = o.x; p.y = o.y; p.vx = o.vx || 0; p.vy = o.vy || 0; p.g = o.g || 0; p.dr = o.dr || 0; p.life = p.max = o.life || .8; p.s0 = o.s0 !== undefined ? o.s0 : (o.s || 20); p.s1 = o.s1 !== undefined ? o.s1 : p.s0; p.rot = o.rot !== undefined ? o.rot : 0; p.vr = o.vr || 0; p.c = o.c || [1, 1, 1]; p.a = o.a !== undefined ? o.a : 1; p.add = !!o.add; p.fin = o.fin || 0; p.fout = o.fout !== undefined ? o.fout : .35; p.floor = o.floor; p.bn = o.bn || 0; p.z = o.z === undefined ? 1 : o.z; p.wob = o.wob || 0; p.wt = rnd() * 9; p.st = o.st || 0; p.wind = o.wind || 0; p.end = o.end || null; p.stick = o.stick || 0; p.asp = o.asp || 1; p.aim = !!o.aim; p.fn = o.fn || null;
    this.list.push(p); return p;
  },
  // 여러 개 터뜨리기
  burst(k, x, y, n, o = {}) {
    if (this.lite) n = Math.ceil(n / 2); const sp = o.sp || 260, an = o.an !== undefined ? o.an : -Math.PI / 2, wd = o.wd !== undefined ? o.wd : TAU, s = o.s || 22, cs = o.cs;
    for (let i = 0; i < n; i++) { const a = an + (rnd() - .5) * wd, v = sp * (.35 + rnd() * .75); this.add({ ...o, k: Array.isArray(k) ? pick(k) : k, x: x + (rnd() - .5) * (o.rx || 0), y: y + (rnd() - .5) * (o.ry || 0), vx: Math.cos(a) * v + (o.vx || 0), vy: Math.sin(a) * v + (o.vy || 0), s0: s * (.6 + rnd() * .7), s1: o.s1 !== undefined ? o.s1 * (.7 + rnd() * .6) : s * .35, life: (o.life || .8) * (.6 + rnd() * .7), rot: o.rot !== undefined ? o.rot : rnd() * TAU, vr: o.vr !== undefined ? o.vr * (rnd() - .5) * 2 : (rnd() - .5) * 8, st: o.gap ? rnd() * o.gap : o.st, c: cs ? pick(cs) : o.c, g: o.g !== undefined ? o.g : 900 }); }
  },
  // ---- 자주 쓰는 것 ----
  // 물 튐: 같은 색 물방울이 한자리에 겹치면 납작한 얼룩으로 보여서, 밝은 물방울을 섞고(진한 색 물이면 조금만) 조금씩 어긋나게 튀어 나가요
  splash(x, y, p = 1, c = [.75, .92, 1], o = {}) { const n = Math.min(34, 5 + p * 15 | 0), k = Math.max(.12, Math.min(1, (Math.min(...c) - .15) * 2.2)), up = v => c.map(q => q + (1 - q) * v * k); this.burst(K.drop, x, y, n, { sp: 210 + p * 330, wd: 1.9, s: 14 + p * 7, s1: 5, g: 1500, life: .75, cs: [c, c, up(.45), up(1)], gap: .04 + p * .05, a: .92, aim: true, rx: 24 + p * 34, fout: .2, ...o }); this.add({ k: K.ring, x, y, s0: 20, s1: 90 + p * 90, life: .4, c, a: .6, asp: .3, z: 1 }); },
  hearts(x, y, n = 5) { this.burst(K.heart, x, y, n, { sp: 170, wd: 1.6, s: 30, s1: 20, g: -90, dr: 1.4, life: 1.25, cs: [[1, .42, .6], [1, .6, .72], [1, .32, .45]], vr: 1.2, rot: 0, fin: .12, wob: 26 }); },
  stars(x, y, n = 10, o) { this.burst(K.star, x, y, n, { sp: 340, s: 28, s1: 8, g: 520, dr: 1, life: .9, cs: [[1, .86, .25], [1, .95, .55], [1, .7, .3]], ...o }); },
  sparkle(x, y, n = 6, r = 60, o) { if (this.lite) n = Math.ceil(n / 2); for (let i = 0; i < n; i++) this.add({ k: K.spark, x: x + (rnd() - .5) * r * 2, y: y + (rnd() - .5) * r * 2, s0: 6, s1: 26 + rnd() * 22, life: .35 + rnd() * .45, c: [1, 1, .9], add: true, a: .95, fin: .3, fout: .6, vr: 2, rot: rnd(), ...o }); },
  poof(x, y, s = 1, c = [1, 1, 1], o) { for (let i = 0; i < 7 + s * 4; i++) { const a = rnd() * TAU; this.add({ k: K.puff, x, y, vx: Math.cos(a) * 150 * s, vy: Math.sin(a) * 100 * s - 30, dr: 4.5, s0: 28 * s, s1: 84 * s, life: .5 + rnd() * .25, c, a: .85, vr: (rnd() - .5) * 3, rot: a, fout: .7, ...o }); } },
  dust(x, y, s = 1, c = [.95, .9, .78]) { for (let i = 0; i < 4 + s * 4; i++) { const d = i % 2 ? 1 : -1; this.add({ k: K.puff, x: x + d * 20 * s, y: y - 4, vx: d * (60 + rnd() * 140) * s, vy: -20 - rnd() * 50, dr: 4, s0: 16 * s, s1: 44 * s, life: .35 + rnd() * .2, c, a: .55, rot: rnd() * 6, fout: .8 }); } },
  ring(x, y, s = 160, c = [1, 1, 1], life = .45, a = .8) { this.add({ k: K.ring, x, y, s0: s * .15, s1: s, life, c, a, fout: .8 }); },
  confetti(x, y, n = 40, o) { this.burst([K.paper, K.paper, K.star, K.ball], x, y, n, { sp: 760, wd: 2.2, s: 21, s1: 18, g: 760, dr: 1.7, life: 2.3, vr: 9, wob: 30, cs: [[1, .42, .55], [1, .8, .25], [.4, .8, 1], [.5, .87, .5], [.75, .6, 1], [1, .62, .3]], fout: .25, ...o }); },
  crumbs(x, y, n = 9, c = [.85, .6, .3], o) { this.burst(K.crumb, x, y, n, { sp: 230, wd: 3, s: 12, s1: 7, g: 1200, life: .7, c, ...o }); },
  steam(x, y, s = 1) { this.add({ k: K.puff, x: x + (rnd() - .5) * 20 * s, y, vx: (rnd() - .5) * 16, vy: -55 - rnd() * 45, dr: .4, s0: 14 * s, s1: 62 * s, life: 1.3 + rnd() * .6, c: [1, 1, 1], a: .34, fin: .25, fout: .7, vr: .8, rot: rnd() * 6, wob: 14, wind: .5 }); },
  bubbles(x, y, n = 5, o) { for (let i = 0; i < n; i++) this.add({ k: K.bubble, x: x + (rnd() - .5) * 50, y: y + (rnd() - .5) * 20, vx: (rnd() - .5) * 60, vy: -40 - rnd() * 80, g: -20, dr: .5, s0: 8, s1: 16 + rnd() * 26, life: 1.2 + rnd() * 1.4, a: .95, wob: 18, wind: 1, fout: .08, rot: 0, vr: 0, ...o }); },
  notes(x, y, n = 1, c) { for (let i = 0; i < n; i++) this.add({ k: rnd() < .5 ? K.note : K.note2, x: x + (rnd() - .5) * 40, y, vx: (rnd() - .5) * 70, vy: -120 - rnd() * 60, dr: .8, s0: 18, s1: 38, life: 1.1 + rnd() * .5, c: c || pick([[1, .5, .62], [1, .76, .25], [.45, .75, 1], [.55, .85, .5], [.72, .58, 1]]), rot: (rnd() - .5) * .5, wob: 22, fin: .15, fout: .35 }); },
  update(dt) {
    const L = this.list; let n = 0; for (let i = 0; i < L.length; i++) {
      const p = L[i]; p.life -= dt; if (p.life <= 0 || p.y > H + 160) { if (p.end && p.life <= 0) p.end(p); if (!p.fn && !p.end) this.pool.push(p); continue; }
      if (p.fn) p.fn(p, dt); if (p.st > 0) { p.st -= dt; p.life += dt; L[n++] = p; continue; }
      p.vy += p.g * dt; const d = Math.exp(-p.dr * dt); p.vx = p.vx * d + (p.wind ? this.wind * p.wind * dt : 0); p.vy *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.wt += dt;
      if (p.floor !== undefined && p.y > p.floor) { p.y = p.floor; if (p.bn && Math.abs(p.vy) > 60) { p.vy *= -p.bn; p.vx *= .7; p.vr *= .6; } else { p.vy = 0; p.vx *= .8; p.vr = 0; p.g = 0; } }
      L[n++] = p;
    } L.length = n;
  },
  draw(z) {
    for (const p of this.list) {
      if (p.z !== z || p.st > 0) continue; const t = 1 - p.life / p.max, s = p.s0 + (p.s1 - p.s0) * (p.k === K.ring || p.k === K.puff ? 1 - (1 - t) * (1 - t) : t); let a = p.a; if (p.fin && t < p.fin) a *= t / p.fin; if (p.fout && t > 1 - p.fout) a *= (1 - t) / p.fout; if (a <= .004) continue;
      const x = p.x + (p.wob ? Math.sin(p.wt * 3.1) * p.wob * Math.min(1, t * 4) : 0), rot = p.aim ? Math.atan2(p.vy, p.vx) + Math.PI / 2 + Math.PI : p.rot; R.spr(tex, x, p.y, s, s * p.asp, { uv: UVS[p.k], rot, c: col(p.c[0], p.c[1], p.c[2], a, p.add) });
    }
  },
  // 그림판의 한 칸을 바로 그리기
  icon(k, x, y, s, c = [1, 1, 1], a = 1, rot = 0, add = false, asp = 1) { R.spr(tex, x, y, s, s * asp, { uv: UVS[k], rot, c: col(c[0], c[1], c[2], a, add) }); },
};

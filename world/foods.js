// 음식과 먹이기.
//  집으면 친구들이 눈과 고개로 따라오고, 가까울수록 입을 크게 벌려요 → 입에 대면 한 입씩 베어 먹어서 이빨 자국이 남아요
//  → 꿀꺽, 덩어리가 배로 내려가고 두근두근 뜸을 들였다가 → 음식마다 다른 일이 펑. 어느 방에서든, 서 있든 욕조 속이든 먹일 수 있어요.
import { W, Thing, Item, clamp, lerp, rnd, pick, chance } from './core/world.js';
import { FX, K } from './core/fx.js';
import { S } from './core/sound.js';
import { V, J } from './core/voice.js';
import { col } from './core/gl.js';
import { applyEffect } from './effects.js';

// art 그림, ar 그림 비율(가로/세로), w 들었을 때 폭, c 색들(부스러기·국물·얼룩), in 속살, eff 효과, k 효과 세기, m 먹을 수 있는 칸(12×12, 한 줄에 16진수 세 글자)
// under 다 먹으면 보이는 접시 [u, v, 폭, 높이], keep 끝까지 남는 곳 [u0, v0, u1, v1], sip 마시는 것(병 속 모양), sp 떨어지는 것이 물방울인지
// q 씹는 결(1 바삭, 2 오도독, 3 쫀득, 없으면 말랑)
const hx = (...a) => a.map(h => { const n = parseInt(h, 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; });
export const FOODS = {
  pepper: { q: 1, art: 'fo_pepper', ar: .9705, w: 116, c: hx('ee2a1c', 'ff6a3a'), in: hx('ffc27a')[0], eff: 'fire', m: '00300200e01f03f03f07e07e0fc3f8ff07c0' },
  cone: { q: 1, art: 'fo_cone', ar: .5262, w: 82, c: hx('fff6e2', 'f2b45c'), in: hx('fffdf4')[0], eff: 'ice', sp: 1, m: '0700f83fc7feffffff7fe3fc1f81f80f0060' },
  goguma: { art: 'fo_goguma', ar: .9966, w: 116, c: hx('fbbd22', '7d3568'), in: hx('ffdc6a')[0], eff: 'gas', m: '01e07e1ff1ff3ff7ff7feffeffcff8ff0780' },
  cake: { art: 'fo_cake', ar: 1.0606, w: 138, c: hx('fff3df', 'e8302c', 'ffd68a'), in: hx('ffe6b0')[0], eff: 'big', m: '0601f83fe7fe7fe7fe7fe7fe7fe7fe000000', under: [.5, .775, 1, .41] },
  cookie: { q: 1, art: 'fo_cookie', ar: 1.0808, w: 114, c: hx('e8a050', '5b3320'), in: hx('cf8a3e')[0], eff: 'small', m: '0f03fc7fe7feffffffffffff7fe7fe3fc0f0' },
  cotton: { art: 'fo_cotton', ar: .7619, w: 118, c: hx('ffb9d8', 'a3dcf6'), in: hx('ffdcea')[0], eff: 'float', m: '0703fc7fe7ffffffff7ff7fe1fc000000000', keep: [.42, .75, .58, 1] },
  honey: { art: 'fo_honey', ar: 1.1141, w: 132, c: hx('f7a91b', 'ffcf56'), in: hx('ffd978')[0], eff: 'sticky', sp: 1, m: '3e07f07f07f0ff0ff8ff8ff17fe7f81f8030', sip: 'jar' },
  star: { q: 2, art: 'fo_star', ar: 1.0534, w: 116, c: hx('ffd52e', 'fff0a0'), in: hx('fff3a8')[0], eff: 'glow', m: '0600f00f07feffffff7fe3fc3fc3fc3fc38c' },
  lolly: { q: 2, art: 'fo_lolly', ar: .7214, w: 110, c: hx('ff5fa2', '4fc3f7', 'ffd23f', '6fd05a'), in: hx('ffe9f3')[0], eff: 'color', m: '1f83fe7fefffffffff7fe3fc000000000000', keep: [.43, .70, .57, 1] },
  jelly: { q: 3, art: 'fo_jelly', ar: 1.3395, w: 134, c: hx('e4202e', 'ff6b74'), in: hx('ff7d84')[0], eff: 'jelly', sp: 1, m: '0e01f83fc3fc3fe7fe7fe7fe7fe7fe000000', under: [.5, .69, 1, .46] },
  popcorn: { q: 1, art: 'fo_popcorn', ar: .9217, w: 116, c: hx('fff2c4', 'ffe08a'), in: hx('fffbe6')[0], eff: 'pop', m: '0703f83fe7fefff000000000000000000000', keep: [0, .42, 1, 1] },
  melon: { q: 1, art: 'fo_melon', ar: 1.1262, w: 126, c: hx('f8405a', 'ff8b97'), in: hx('ff929c')[0], eff: 'seeds', sp: 1, m: '0600f00f01f83fc3fc7fe7fe1f8000000000' },
  milk: { art: 'fo_milk', ar: .6, w: 86, c: hx('fffdf6'), in: hx('fffdf6')[0], eff: 'beard', sp: 1, m: '3fc3fc3fc7fefffffffffffffffffffff3fc', sip: 'bottle' },
  corn: { q: 1, art: 'fo_corn', ar: .8179, w: 108, c: hx('ffcc2e', 'ffe37a'), in: hx('fff0b0')[0], eff: 'pop', k: .5, m: '0600f81f83fc3fc3fc1f00f0060040000000' },
  rice: { art: 'fo_rice', ar: 1.1031, w: 118, c: hx('fffdf8', '3c5a36'), in: hx('ffffff')[0], eff: 'big', k: .6, m: '0600f01f83fc3fc7fe7fefffffffff7ff3fc' },
  tteok: { q: 3, art: 'fo_tteok', ar: 1.2588, w: 122, c: hx('fbeeee', 'c98a7a'), in: hx('a5584a')[0], eff: 'sticky', k: .6, m: '0f01fc3fe7fefffffffffffffff7fe7fc1e0' },
  cheese: { q: 3, art: 'fo_cheese', ar: 1.0473, w: 118, c: hx('ffcf30', 'ffe98a'), in: hx('fff0a6')[0], eff: 'jelly', k: .7, m: '03007c0fe1ff3ff7ffffffffffffffffef80' },
};
// 냄비에서 나온 '섞인 음식': 하얀 떡에 국물 색을 입히고, 넣은 재료가 콕콕 박혀요
const MIX = { ...FOODS.tteok, w: 134, eff: null, k: 1 };
export const NAMES = Object.keys(FOODS);
// 옛 이름으로 적힌 좋아하는 음식을 지금 부엌에 있는 것으로
const LOVE = { strawberry: 'cake', icecream: 'cone', carrot: 'melon', banana: 'corn', grape: 'jelly', mushroom: 'rice', meat: 'cheese' };
export const loves = (f, n) => (f.c.love || []).some(l => l === n || LOVE[l] === n);

// 다 먹으면 남는 것: [그림에서 남길 자리 u0, v0, u1, v1, 떨어지는 소리, 높이]. 장난감처럼 갖고 놀다가 쓰레기통에 주면 냠냠
const LEFT = { cake: [0, .55, 1, 1, 'cup', 1], jelly: [0, .38, 1, 1, 'cup', 1.1], cotton: [.42, .75, .58, 1, 'tok', 1.4], lolly: [.43, .70, .57, 1, 'tok', 1.4], popcorn: [0, .36, 1, 1, 'paper', 1], melon: [0, .58, 1, 1, 'tok', .8], corn: [0, .34, 1, 1, 'rustle', 1], honey: [0, 0, 1, 1, 'clink', .8], milk: [0, 0, 1, 1, 'clink', 1] }, SCR = [];
const P1 = {}, P2 = {}, P3 = {}, V3 = [0, 0, 0], DN = .38, GO = .94;   // 덩어리가 배까지 내려가는 때, 펑 하는 때
const CHEW = 8.4, SIDE = .022;   // 오물거리는 빠르기(왼쪽→오른쪽→왼쪽에 0.75초)와 입이 옆으로 가는 크기
const HARD = new Set(['shark', 'whale', 'dolphin', 'koala', 'puppy', 'giraffe']);   // 입이 큰 친구: 벌린 입 크기를 달리해요
const lipOf = f => f.m.mouth || f.lip || (f.lip = [f.m.an.m[0], f.m.an.m[1], .2, .16]);
const lookY = f => { if (f.lkY === undefined) { const M = lipOf(f), E = f.m.eyes || []; f.lkY = E.some(e => e[1] + e[3] * .5 > M[1] - M[3] * 1.2) ? .004 : .022; } return f.lkY; };
export const mouthOf = (f, o = {}) => { const m = lipOf(f); return f.s.at(m[0], m[1], o); };
// 몸 옆선을 불룩하게: 그림 속 높이 v 둘레의 그물점을 바깥으로 밀어요
export function bulge(f, v, r, a) { const s = f.s; for (let j = 1; j < 7; j++) { const g = Math.exp(-(((j / 6 - v) / r) ** 2)); if (g < .06) continue; for (let i = 0; i < 7; i++) { const d = i / 6 - s.ccx; s.dvx[j * 7 + i] += Math.sign(d) * Math.min(1, Math.abs(d) / .3) * a * g; } } }

// 씹는 소리: 음식마다 결이 달라요. 바삭한 것은 와그작(crunch), 얼음은 딱딱, 나머지는 오물오물(소리 한 조각만 잘라 써요). bite 면 크게 한 입, 아니면 작게
export function crunch(d, x, p = 1, v = 1, bite = true) {
  const q = d.q || 0; if (q === 1) { S.play(bite ? 'crunch' : 'crunchS', { x, v: (bite ? 1 : .62) * v, p, rnd: .09, gap: .05 }); return; }
  const dur = bite ? .24 : .18;
  if (q === 2) { S.play('icecrack', { x, v: (bite ? .9 : .7) * v, p: .78 * p, at: bite ? .07 : .26, gap: .05, dur }); S.play('clack', { x, v: (bite ? .4 : .25) * v, p: .72 * p, gap: .05 }); }
  else S.play('munch', { x, v: (bite ? 1 : .8) * v, p: (q === 3 ? .8 : 1) * p, at: bite ? 0 : chance(.5) ? .26 : .52, gap: .05, dur });
}
// 볼 빵빵: 그리기 바로 앞에 그물을 옮겨서 한쪽 볼씩 번갈아 부풀려요(그물은 장면마다 새로 계산돼서 되돌릴 것이 없어요)
function cheeks(f, e) { if (e.ck < .03) return; const s = f.s, v = lipOf(f)[1] + .01, A = f.w * .10 * e.ck, c = Math.cos(s.a), n = Math.sin(s.a); for (let j = 1; j < 7; j++) { const g = Math.exp(-(((j / 6 - v) / .15) ** 2)); if (g < .05) continue; for (let i = 0; i < 7; i++) { const d = i / 6 - s.ccx, q = Math.sign(d) * Math.min(1, Math.abs(d) / .22) * g * A * (d > 0 ? e.cr : e.cl), k = j * 7 + i; s.x[k] += q * c; s.y[k] += q * n; } } }

// ================= 먹는 친구 =================
// 음식을 보고, 오물거리고, 삼키는 동안만 걸려 있는 효과. 끝나면 눈·입·고개를 모두 되돌려요
const MEAL = {
  dur: .4,
  start(f, e) { Object.assign(e, { look: { x: 0, y: 0 }, lk2: { x: 0, y: 0 }, near: 0, nk: 0, sw: 0, mu: 0, done: null, maw: 0, seen: 0, far: 1e9, hot: 0, amt: 0, last: -9, chew: 0, ct: 0, ck: 0, open: 0, snap: 0, huh: 0, drool: 0, sn: 0, up: 0, cl: 1, cr: 1, sd: 1, q: [], th: null, name: null, mix: null }); if (!f.mealV || f.mealV.dead) f.mealV = W.add(new MealView(f)); f.mealV.e = e; e.p0 = f.pre && !f.pre.ml ? f.pre : null; e.pr = R => { if (e.p0) e.p0(R); cheeks(f, e); }; e.pr.ml = 1; f.pre = e.pr; },
  tick(f, dt, e) {
    if (f.pre !== e.pr) { e.p0 = f.pre; f.pre = e.pr; } const s = f.s, hand = f.mode === 'held', up = f.mode !== 'sleep'; let busy = false; e.seen -= dt; const on = e.seen > 0 && up && !f.glass; e.nk += ((on ? e.near : 0) - e.nk) * Math.min(1, dt * (on ? 13 : 8));
    if (on && !(e.huh > 0 && e.near < .5)) {
      busy = e.on = true; f.lookAt = e.look; f.tBlink = Math.max(f.tBlink, .25); const m = mouthOf(f, P1); if (e.chew <= 0 && e.snap <= 0) f.want1 = Math.max(f.want1 || 0, 1 + .36 * e.nk);
      // 눈은 뜬 채로 고개가 음식 쪽으로 휘고, 위에 있으면 목이 쭉 늘어나요. 가까우면 엉덩이가 들썩들썩
      if (!hand && !f.ptr && !(f.dizzy > 0) && !(f.down2 > W.t)) { const P = s.pose, k = Math.min(1, dt * 13), a = .4 + .6 * e.nk, dx = clamp((e.look.x - s.cx) / 360, -1, 1), dy = clamp((m.y - e.look.y) / 300, -.5, 1), d = Math.max(140, Math.hypot(e.look.x - m.x, e.look.y - m.y)), L = f.skin.look; P.bend += (dx * .44 * a - P.bend) * k; P.lean += (dx * .17 * a - P.lean) * k; e.up += (dy * a - e.up) * k; L[0] += ((e.look.x - m.x) / d * .031 - L[0]) * .5; L[1] += ((e.look.y - m.y) / d * lookY(f) - L[1]) * .5; }
      if (e.near > .5 && (e.drool -= dt) < 0) { e.drool = rnd(1, 2); FX.add({ k: K.drop, x: m.x + rnd(-10, 10), y: m.y + f.h * .06, vy: 20, g: 500, s0: 8, s1: 13, life: .6, c: [.86, .95, 1], a: .85, fin: .2 }); }
      if (e.near > .72 && e.th && e.th.tz) e.hot += dt;
    } else { e.up *= Math.exp(-9 * dt); if (e.on) { e.on = false; if (f.lookAt === e.look) f.lookAt = null; } }
    if (Math.abs(e.up) > .01) { const j = e.nk > .55 ? .016 * Math.sin(W.t * 15 + f.breath) : 0; s.pose.sy *= 1 + .15 * e.up + j; s.pose.sx *= 1 - .05 * e.up - j; }
    if (e.maw > .05) f.skin.f.mouth = Math.min(f.skin.f.mouth, .16); e.maw += ((on && e.chew <= 0 && e.snap <= 0 && e.open <= 0 && f.mode !== 'sleep' ? clamp((e.nk - .22) / .7, 0, 1) : 0) - e.maw) * Math.min(1, dt * 22);
    // 줄 듯 말 듯: 크게 벌렸다가 놓치면 허공에서 앙 → 어리둥절 → 웃음
    if (e.hot > .2 && (!on || e.near < .45)) { e.hot = 0; if (up && !hand && W.t - e.last > .9 && !(f.tzT > W.t)) { f.tzT = W.t + 2.4; e.snap = .5; e.lost = e.th.dead || e.th.uv || e.th.gone > 0; S.play('clack', { x: f.x, v: e.lost ? .15 : .8, p: f.low }); s.squash(-260); const m = mouthOf(f, P1); FX.add({ k: K.bang, x: m.x, y: m.y, s0: 10, s1: 46, life: .2, c: [1, .97, .7], a: .9 }); } }
    if (e.snap > 0) { busy = true; e.snap -= dt; f.chew = true; f.mouthTo = 0; if (e.snap <= 0) { f.chew = false; f.mouthTo = 1; e.huh = 1.25; f.shut = .16; } }
    else if (e.huh > 0) {
      busy = true; e.huh -= dt; const go = on && e.near >= .5; if (!hand && !go) { const l = e.huh > .62 ? -1 : 1; e.lk2.x = f.x + l * 340; e.lk2.y = f.y - f.h * .9; f.lookAt = e.lk2; s.pose.bend += (l * .20 - s.pose.bend) * Math.min(1, dt * 12); if (!e.bl) { e.bl = 1; const h = s.at(.5, 0, P2); FX.add({ k: K.q, x: h.x + 14, y: h.y - 14, vy: -26, s0: 20, s1: 52, life: 1, c: [1, .55, .2], fin: .12, rot: .15, end: null }); S.play('boop', { x: f.x, v: e.lost ? .1 : .4, p: 1.2 * f.low }); } if (e.huh < .62 && e.bl === 1) { e.bl = 2; f.shut = .14; } }
      if (e.huh <= 0 || go) { e.huh = 0; e.bl = 0; if (f.lookAt === e.lk2) f.lookAt = null; if (!go) f.laugh(true); }
    }
    // 오물오물: 입은 다문 채 좌우로 천천히 움직이고 볼이 번갈아 볼록해요(입을 여닫지 않아요). 마지막으로 베어 문 뒤 조금 더 씹고 꿀꺽
    if (e.open > 0) { busy = true; e.open -= dt; f.chew = false; f.mouthTo = 1; f.want1 = 2.2; }
    if (e.frz > 0) { busy = true; e.frz -= dt; f.chew = true; f.mouthTo = 0; }   // 들켜서 얼음
    else if (e.chew > 0) {
      busy = true; e.chew -= dt; e.ct += dt; if (e.open <= 0) { e.sw = Math.sin(e.ct * CHEW); const o = e.sw < 0 ? -1 : 1; f.chew = true; f.mouthTo = .12 * Math.abs(e.sw); if (o !== e.sd) { e.sd = o; s.squash(36); s.wobble(o * 30); const d = e.mix ? MIX : FOODS[e.name] || MIX; if (!d.sip) crunch(d, f.x, clamp(1.25 / Math.sqrt(f.c.wt * f.size + .25), .7, 1.4), .7 * (e.sv || 1), false); } }
      if (e.chew <= 0) { f.chew = false; f.mouthTo = 1; const a = e.amt; e.amt = 0; if (a > .22 || e.fin) feed(f, e.name, { mix: e.mix, k: clamp(a * 1.6 + .2, .5, 1) }); else if (a > .01) { S.play('gulp', { x: f.x, v: .5, p: 1.2 * f.low }); f.tum = Math.min(1, f.tum + a * .16); belly(f); } e.fin = false; const g = e.done; e.done = null; if (g) g(); }
    }
    e.ck += ((e.chew > 0 ? clamp(.55 + e.amt * .9, 0, 1) : 0) - e.ck) * Math.min(1, dt * 12); e.mu += ((e.chew > 0 && e.open <= 0 && !(e.frz > 0) ? 1 : 0) - e.mu) * Math.min(1, dt * 10); f.skin.f.side = e.sw * e.mu * SIDE; f.skin.f.shut = e.mu; e.cl = .75 - .5 * e.sw * e.mu; e.cr = .75 + .5 * e.sw * e.mu;
    for (let i = 0; i < e.q.length; i++) { busy = true; if (swallow(f, e.q[i], dt)) e.q.splice(i--, 1); }
    if (busy) e.t = Math.max(e.t, .3);
  },
  end(f, e) { f.chew = false; f.mouthTo = 1; f.skin.f.side = 0; if (f.lookAt === e.look || f.lookAt === e.lk2) f.lookAt = null; for (const q of e.q) if (q.pf) f.puffC = 0; if (f.mealV) { W.remove(f.mealV); f.mealV = null; } if (f.pre === e.pr) f.pre = e.p0; },
};
// 가장자리가 매끈한 동그라미(찌그러지고 돌아간 것도). sq 가 1보다 작으면 위쪽이 네모에 가까워져요(벌린 입)
const BA = new Float32Array(52), BB = new Float32Array(52);
export function blob(R, x, y, rx, ry, rot, c, a = 1, soft = 1.5, sq = 1) {
  const cs = Math.cos(rot), sn = Math.sin(rot), qx = 1 + soft / Math.max(rx, 1), qy = 1 + soft / Math.max(ry, 1), C = col(c[0], c[1], c[2], a); for (let i = 0; i < 26; i++) { const t = i / 25 * Math.PI * 2, C0 = Math.cos(t), S0 = Math.sin(t), up = S0 < 0 && sq < 1, u = (up ? Math.sign(C0) * Math.pow(Math.abs(C0), sq) : C0) * rx, v = (up ? -Math.pow(-S0, sq) : S0) * ry; BA[i * 2] = x + u * cs - v * sn; BA[i * 2 + 1] = y + u * sn + v * cs; BB[i * 2] = x + u * qx * cs - v * qy * sn; BB[i * 2 + 1] = y + u * qx * sn + v * qy * cs; }
  R.fan(R.white, BA, 25, 0, 0, 1, 1, C); R.strip(null, BA, BB, 26, C, 0);
}
// 아~ 하고 벌린 입. 눈은 뜨고 있어야 음식을 따라보는 게 보여서, 제 입 위에 새로 그려요. k 는 벌린 정도 0~1
const MAW = [[.35, .08, .05], [.38, .05, .07], [.57, .10, .13], [.93, .36, .44], [1, .52, .58]], DARK = [.28, .12, .10], WHITE = [1, 1, 1];
const BEAK = { chick: 1, penguin: 1 }, TT = new Float32Array(20), TB = new Float32Array(20), TS = new Float32Array(20);
function maw(R, f, k) {
  const s = f.s, M = lipOf(f), a = Math.min(1, k * 7), r = s.a + s.pose.bend * .9, w = f.w, h = f.h, j = 1 + .05 * Math.sin(W.t * 13 + f.breath) * k, rx = lerp(M[2] * .56, Math.max(M[2] * (HARD.has(f.id) ? .74 : .80), .150), k) * w * j, ry = lerp(M[3] * .52, Math.max(M[3] * 1.1, .118 * f.H0 / f.W0 > .13 ? .118 : .128), k) * h / j, c = Math.cos(r), n = Math.sin(r);
  const p = s.at(M[0], M[1] - M[3] * (BEAK[f.id] ? .05 : .46), P1), x = p.x - n * ry * .96, y = p.y + c * ry * .96, at = (u, v, X, Y, C, A, q, so = 1.4) => blob(R, x + u * rx * c - v * ry * n, y + u * rx * n + v * ry * c, X * rx, Y * ry, r, C, A * a, so, q); at(0, .03, 1, 1, MAW[0], .26, .74, 7); at(0, 0, 1, 1, MAW[1], 1, .74); at(0, .14, .86, .78, MAW[2], 1, .8);
  at(0, .56, .66, .40, MAW[3], 1); at(0, .50, .56, .28, MAW[4], 1); at(-.20, .40, .18, .07, WHITE, .5);
  if (BEAK[f.id]) return; const sh = f.id === 'shark', N = sh ? 6 : 0; for (let i = 0; i < 10; i++) { const t = Math.PI * (1.19 + .62 * i / 9), C0 = Math.cos(t), S0 = -Math.sin(t), u = Math.sign(C0) * Math.pow(Math.abs(C0), .74) * .94 * rx, v = -Math.pow(S0, .74) * .95 * ry, B = Math.max(v, -(.60 - .05 * Math.cos(i * 1.4)) * ry); TT[i * 2] = x + u * c - v * n; TT[i * 2 + 1] = y + u * n + v * c; TB[i * 2] = x + u * .96 * c - B * n; TB[i * 2 + 1] = y + u * .96 * n + B * c; TS[i * 2] = TB[i * 2] - 1.5 * n; TS[i * 2 + 1] = TB[i * 2 + 1] + 1.5 * c; }
  if (!sh) { R.strip(null, TT, TB, 10, col(1, 1, 1, a), col(.93, .92, .95, a)); R.strip(null, TB, TS, 10, col(.93, .92, .95, a), 0); for (let i = 0; i < 10; i++) { TS[i * 2] = TT[i * 2] + 1.5 * n; TS[i * 2 + 1] = TT[i * 2 + 1] - 1.5 * c; } R.strip(null, TS, TT, 10, 0, col(1, 1, 1, a)); } for (let i = 0; i < N; i++) { const u = (i / (N - 1) - .5) * 1.4 * rx, v = -Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u / rx), 2.7)), .37) * ry * .84; FX.icon(K.tri, x + u * c - v * n, y + u * n + v * c, rx * .36, WHITE, a, r + Math.PI); }
}
// 입가에 묻은 소스: 입술 아래쪽 둘레에 동글동글(눈 밑에 묻으면 눈물처럼 보여요), 가끔 코끝에 콕(눈과 입 속은 살갗 그림이 알아서 비켜요). 목욕하면 지워져요
let SPL = null; const splat = () => { if (SPL) return SPL; const R = W.R; SPL = R.target(24, 24); R.into(SPL, 1, 1, [0, 0, 0, 0]); for (const [x, y, r] of [[.42, .47, .19], [.66, .40, .10], [.58, .68, .11]]) blob(R, x, y, r, r, 0, WHITE, 1, .20); R.out(); return SPL; };
export function smear(f, c, r = rnd(.048, .070)) { const M = lipOf(f), o = f.m.an.o, a = rnd(.05, Math.PI - .05); if (chance(.10)) f.skin.put('paint', o[0] + rnd(-.01, .01), o[1] - .012, r * .85, 1, c); else f.skin.put('paint', M[0] + Math.cos(a) * (M[2] * .5 + rnd(.012, .05)), M[1] + Math.sin(a) * (M[3] * .5 + rnd(.012, .036)), r, 1, c, splat(), rnd(6.28)); }
// 벌린 입, 볼 빵빵, 목으로 내려가는 덩어리: 친구 바로 앞에 그려요
class MealView extends Thing {
  constructor(f) { super({ x: f.x, y: f.y, w: 1, h: 1, ghost: true }); this.f = f; this.z = f.z + .4; }
  update() { const f = this.f; if (f.dead) { W.remove(this); return; } this.x = f.x; this.y = f.y; this.z = f.z + .4; }
  hit() { return false; }
  draw(R) {
    const f = this.f, e = this.e, s = f.s, M = lipOf(f); if (f.hide || f.glass) return;
    const g = f.id === 'giraffe', k = Math.max(e.maw, g ? clamp((f.aah - 1) / .8, 0, 1) : 0); if (k > .02 && (f.skin.f.big < .3 || g)) maw(R, f, k);
    if (e.ck > .03) { const t = W.tex('fc_cheeks'); if (t.ready) for (let i = 0; i < 2; i++) { const d = i ? 1 : -1, b = 1 + .20 * d * e.sw * e.mu, a = s.at(M[0] + d * (M[2] * .5 + .085), M[1] + .015, P1), z = f.w * (.085 + .085 * e.ck) * b; R.spr(t, a.x, a.y, z, z * .93, { rot: s.a, uv: i ? [.545, 0, 1, 1] : [0, 0, .455, 1], c: col(1, 1, 1, Math.min(.6, e.ck * 1.5)) }); } }
    for (const q of e.q) if (q.t > .02 && q.t < DN + .02) { const b = f.m.an.b, k = q.t / DN, a = s.at(lerp(M[0], b[0], k), lerp(M[1] + .10, b[1], k * k * .4 + k * .6), P1), z = f.w * .34 * Math.sin(Math.min(1, k * 1.3 + .25) * Math.PI * .62); FX.icon(K.dot, a.x + 4, a.y + 9, z * 1.25, DARK, .34); FX.icon(K.dot, a.x - 3, a.y - 7, z * .95, WHITE, .62); }
  }
}
// 한 번 삼킬 때: 덩어리가 내려가고 → 배에 톡 → 두근두근 → 펑
function swallow(f, q, dt) {
  const s = f.s, d = FOODS[q.name] || MIX; if (!q.t) { S.play('gulp', { x: f.x, v: .9 * f.loud, p: clamp(1.15 * f.low, .7, 1.4) }); s.squash(-240); f.shut = Math.max(f.shut || 0, .32); } q.t += dt; const M = lipOf(f), b = f.m.an.b, c = q.c || d.c[0];
  if (q.t < DN) { bulge(f, lerp(M[1] + .12, b[1], q.t / DN), .11, f.w * 84 * dt); return false; }
  if (!q.in) {
    q.in = true; s.squash(300); S.play('plop', { x: f.x, v: .35, p: 1.2 * f.low }); f.tum = Math.min(1, f.tum + .17 * (q.k < .7 ? .6 : 1)); belly(f); (f.belly || (f.belly = [])).push(q.name); if (f.belly.length > 5) f.belly.shift(); f.joy = Math.min(1, f.joy + .2); W.emit('eat', f, q.name, q.mix);
    if (q.mix ? q.mix.some(n => loves(f, n)) : loves(f, q.name)) { FX.hearts(s.cx, s.cy - f.h * .3, 9); f.love(true); S.play('heart', { x: f.x, v: .8 * f.loud }); if (!f.say('음~ 좋아!', { again: 20 }) && !f.drawn) V.say(`${f.name}, 맛있어요!`, { pri: 0, again: 40 }); } else if (!f.drawn && chance(.45)) V.say([`${f.name}, 냠냠!`, '냠냠!'], { pri: 0, again: 40 });
  }
  const g = q.quick ? .62 : GO; if (q.t < g) { const k = (q.t - DN) / (g - DN), w = Math.pow(Math.abs(Math.sin(k * Math.PI * 2)), .7); if (!q.hb && k > .05) { q.hb = 1; S.play('heartbeat', { x: f.x, v: .5 * f.loud, p: 1.25 }); } q.pf = true; f.puffC = w * .07; f.tBlink = Math.max(f.tBlink, .3); f.skin.tint[0] = c[0]; f.skin.tint[1] = c[1]; f.skin.tint[2] = c[2]; f.skin.tint[3] = .12 + .30 * w * k; bulge(f, b[1], .16, f.w * 40 * dt * w); return false; }
  if (q.pf) f.puffC = 0; FX.ring(s.cx, s.cy, f.w * 1.5, c, .4, .9); FX.burst([K.star, K.ball], s.cx, s.cy, 9, { sp: 420, s: 20, s1: 6, g: 500, life: .55, cs: d.c }); S.play('pop', { x: f.x, v: .3, p: .8 }); s.squash(-420);
  if (q.mix) { const u = [...new Set(q.mix)]; u.forEach((n, i) => { const o = FOODS[n], m = q.mix.filter(x => x === n).length; if (o) W.after(.01 + i * .34, () => go(f, o.eff, (o.k || 1) * (m > 1 ? 1.35 : 1.1), n), f); }); } else go(f, d.eff, (d.k || 1) * q.k, q.name); return true;
}
function go(f, eff, k, n) { if (!eff || f.dead || f.mildT > W.t) return;   // mildT: 선물에서 나온 간식은 맛있게만 먹어요(부탁 놀이 중에 거인이 되거나 색이 변해 정신없지 않게)
  try { applyEffect(f, eff, k, n); } catch (e) { console.warn('효과가 안 됨', eff, e); } }
// 먹은 결과. o: {x, y, mix 섞인 재료 이름들, k 세기, c 색, quick 짧게}
export function feed(f, name, o = {}) { const e = f.effect('meal', MEAL), n = FOODS[name] ? name : 'mix'; e.q.push({ t: 0, name: n, mix: o.mix && o.mix.length ? o.mix : null, k: o.k || 1, c: o.c, quick: o.quick }); e.t = Math.max(e.t, .3); return e; }

// 다 먹은 것을 삼키기 전에 다른 음식이 들어오면, 먼저 먹은 것부터 꿀꺽(효과가 뒤의 음식 것으로 바뀌지 않게)
const turn = (f, e, name, mix) => { if (!e.fin || e.name === name && e.mix === mix) return; feed(f, e.name, { mix: e.mix, k: clamp(e.amt * 1.6 + .2, .5, 1) }); e.amt = 0; e.fin = false; };
// 입속에서 오물오물만: 삼키는 효과 없이 sec초 동안 씹고 done(없으면 방긋)
export function munch(f, sec = 1.5, done, v = .6) { const e = f.effect('meal', MEAL); if (!(e.chew > 0)) e.ct = 0; e.chew = Math.max(e.chew, sec); e.open = e.hot = 0; if (!(e.amt > 0)) { e.name = null; e.mix = null; e.sv = v; } e.done = done === undefined ? () => { S.play('gulp', { x: f.x, v: .3, p: 1.2 * f.low }); f.laugh(); } : done; f.chew = true; f.mouthTo = 0; return e; }
W.munch = munch;
// 입에 쏙: 받아먹기, 몰래 먹기. 조금씩 모이면 꿀꺽
export function snack(f, name, amt = .12, sec = 1.1, v = .7) {
  const e = f.effect('meal', MEAL), m = mouthOf(f, P1), d = FOODS[name] || MIX; turn(f, e, name, null); e.amt += amt; e.name = name; e.mix = null; e.last = f.bitT = W.t; e.sv = v / .7; if (!(e.chew > 0)) e.ct = 0; e.chew = Math.max(e.chew, sec); e.open = 0; e.hot = 0; f.chew = true; f.mouthTo = 0; f.s.squash(-170); FX.crumbs(m.x, m.y, 4, d.c[0], { cs: d.c }); crunch(d, m.x, clamp(1.2 * f.low, .8, 1.4), v); return e;
}

// ================= 배 =================
// 먹을수록 볼록. 문지르면 꾸르륵 하다가 꺼억이나 뿡. 아주 부르면 변기로 종종걸음
const belly = f => { if (!f.has('tum')) f.effect('tum', TUM); };
const TUM = {
  dur: 1e7, start(f, e) { e.a = e.up = e.dn = e.urge = 0; e.wg = e.ms = 0; },
  tick(f, dt, e) {
    if (f.tum < .012) { f.tum = 0; if (mess(f) < .3) { e.t = 0; return; } } f.tum = clamp(f.tum - dt / 320, 0, 1); if (f.glass || f.far) return; const b = f.m.an.b; if (f.mode !== 'held') { bulge(f, b[1], .20, f.tum * f.w * 84 * dt); f.s.pose.sx *= 1 + .08 * f.tum; }
    const q = f.ptr; if (q && q.rub && f.mode !== 'sleep') { const l = Math.hypot(q.dx, q.dy); if (l > .5) { const u = f.s.inv(q.x, q.y, P2), M = lipOf(f); if (Math.abs(u.u - M[0]) < .27 && Math.abs(u.v - M[1]) < M[3] * .5 + .09 && mess(f) > .3) wipeLips(f, e, q, l, u.u, u.v); else if (u.v > M[1] + .10 && u.v < 1.05) rubTum(f, e, q, l); } }
    if (f.tum > .82) { if (!e.urge) V.say('배불러요! 고마워요!', { pri: 0, again: 90 }); e.urge += dt; e.wg -= dt; if (e.wg < 0 && !f.ptr && !f.act) { e.wg = rnd(.8, 1.3); let n = 0; const w = () => { if (n++ < 6 && f.mode !== 'held') { f.s.wobble(n % 2 ? 230 : -230); W.after(.09, w, f); } }; w(); S.play('tummy', { x: f.x, v: .4, p: 1.15 }); const a = f.s.at(.8, .1, P1); FX.add({ k: K.drop, x: a.x, y: a.y, vx: 60, vy: -90, g: 500, s0: 14, s1: 11, life: .5, c: [.7, .9, 1] }); } if (e.urge > 6 && !f.ptr) { e.urge = potty(f) ? -25 : 0; if (!e.urge) { f.chg = 1; f.toot(); f.tum -= .35; } } } else e.urge = 0;
  },
};
// 입 닦아 주기: 먹고 나서 지저분한 입가를 문지르면 뽀득뽀득 닦이고, 다 닦이면 반짝
function mess(f) { const k = f.skin, g = k.cov.mud, M = lipOf(f), n = 16; if (!k.paint) return 0; let s = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (g[j * n + i] > .1 && Math.abs((i + .5) / n - M[0]) < .24 && Math.abs((j + .5) / n - M[1]) < M[3] * .5 + .10) s += g[j * n + i]; return s; }
function wipeLips(f, e, q, l, u, v) {
  const k = f.skin; q.dirt = 0; q.dirtOf = f.id; f.rubA = 0; e.ms = Math.max(e.ms, mess(f)); k.wipe('paint', u, v, .12, clamp(l / 32, .06, .5)); S.keep('lips' + f.id, 'wipe', clamp(l / 16, .2, .7), clamp(1.1 + l / 80, 1.1, 1.4), q.x); f.shut = Math.max(f.shut || 0, .14); f.s.poke(q.x, q.y, 30 + Math.min(70, l * 3), .16); f.s.swv += clamp(q.dx * .004, -.12, .12); if (chance(l * .012)) FX.add({ k: K.ball, x: q.x + rnd(-16, 16), y: q.y + rnd(-10, 10), vx: rnd(-90, 90), vy: -rnd(40, 160), g: 500, s0: 11, s1: 5, life: .45, c: k.lastC || WHITE });
  if (mess(f) > Math.max(.55, e.ms * .4)) return; const M = lipOf(f), m = mouthOf(f, P2), x = m.x, y = m.y; for (let i = 0; i < 6; i++) k.wipe('paint', M[0] + (i % 3 - 1) * .13, M[1], .23, 1); if (e.ms > .9) { FX.sparkle(x, y, 9, 70); S.play('sparkle', { x, v: .7 }); FX.hearts(x, y - f.h * .2, 3); f.laugh(true); V.say(['깨끗해졌어요! 반짝반짝!'], { pri: 0, again: 60 }); } e.ms = 0;
}
function rubTum(f, e, q, l) {
  e.a += l; e.up += Math.max(0, -q.dy); e.dn += Math.abs(q.dx) + Math.max(0, q.dy); S.keep('tum' + f.id, 'tummy', clamp(l / 14, .2, .8), clamp(.85 + e.a / 900, .85, 1.3), q.x); f.s.poke(q.x, q.y, 34 + Math.min(60, l * 3), .2); f.shut = Math.max(f.shut || 0, .12);
  if (f.tum > .05 && e.a > 430) { const k = clamp(e.up / 240, .45, 1.3), up = e.up > e.dn * .7; e.a = e.up = e.dn = 0; f.rubA = 0; if (up || chance(.5)) burp(f, up ? k : .6); else { f.chg = clamp(.5 + f.tum, .5, 1.4); f.toot(); f.tum = Math.max(0, f.tum - .2); } }
}
// 꺼억: 세게 할수록 낮고 크게, 앞에 있던 가벼운 것이 날려요
export function burp(f, k = .6) {
  if (f.bpT > W.t) return; f.bpT = W.t + .9; const m = mouthOf(f, {}), d = m.x > f.s.cx - 4 ? 1 : -1, L = f.belly && FOODS[f.belly[f.belly.length - 1]], c = L ? L.c[0].map(v => .55 + v * .45) : [.9, 1, .8]; f.gape(.35 + .5 * k, 2); f.shut = .5; f.s.squash(-320 * k); if (!(k > .55 && f.say('꺼억! 아이, 시원해!', { again: 9 }))) S.play('burp', { x: f.x, v: .5 + .45 * k, p: clamp(f.low * (1.25 - .4 * k), .6, 1.5) });
  for (let i = 0; i < 5 + k * 5; i++) FX.add({ k: K.puff, x: m.x, y: m.y, vx: d * rnd(120, 420) * k, vy: rnd(-90, 20), dr: 2.4, s0: 18, s1: 74 * k + 20, life: .7, c, a: .7, rot: rnd(6), fout: .7 }); f.tum = Math.max(0, f.tum - .16 * k); if (k > .7) W.emit('blow', m.x, m.y, d, k * .7, f); W.after(.55 + .4 * k, () => f.laugh(true), f);
}
// 욕실 변기로 종종걸음. 갈 수 없으면 false
function potty(f) {
  const P = W.P.bath, wc = P && P.wcSlot; if (!wc || wc.in || f.mode === 'held' || f.mode === 'sleep' || f.ins || f.inBub || !wc.accept(f)) return false; if (f.slot) { f.leave(); f.s.setV(-240, -560); } const x = wc.x + wc.w / 2;
  W.after(.7, () => { if (f.mode !== 'free' || wc.in) return; let n = 0; f.act = { t: 0, f: (f, dt, a) => { a.t = 0; if (wc.in) return true; const d = x - f.x; f.lane += clamp(744 - f.lane, -160 * dt, 160 * dt); if (Math.abs(d) < 60) { f.act = null; f.put(wc); return true; } if (!f.air && f.hopT <= 0) { a.w = (a.w || 0) - dt; if (a.w <= 0) { f.hop(Math.sign(d) * Math.min(Math.abs(d), 150), .42); a.w = .15; f.s.wobble(n % 2 ? 130 : -130); if (++n % 5 === 0) { S.play('fart', { x: f.x, v: .22, p: 1.5 }); FX.poof(f.x, f.s.cy + f.h * .3, .4, [1, 1, .85]); } } } return false; } }; }, f); return true;
}

// ================= 음식을 보여 주기 =================
// (x,y)에 있는 음식(폭 w, 높이 h)을 친구들이 따라 보고 입을 벌려요. 입에 닿은 친구 가운데 가장 오래 못 먹은 친구를 돌려줘요
let nearMouth = 1e9;   // 방금 본 음식에서 가장 가까운 입까지
export function tempt(x, y, w, h, th, min = 0) {
  let b = null, bt = 1e9; nearMouth = 1e9; for (const f of W.friends) {
    if (f.hide || f.glass || f.far) continue; const m = mouthOf(f, P1), dx = x - m.x, dy = y - m.y, d = Math.hypot(dx, dy); if (d > 880) continue; if (d < nearMouth) nearMouth = d; const e = f.effect('meal', MEAL); if (e.th !== th && e.seen > .06 && e.far < d) continue;
    e.th = th; e.far = d; e.seen = .12; e.look.x = x; e.look.y = y; let n = clamp(1 - (d - 100) / 390, min, 1); if (th && th.eater && th.eater !== f && W.t - th.eatT < .7 && d < 460) n = Math.max(n, .9); e.near = n;   // 옆 친구가 먹고 있으면 더 들이밀어요
    if (f.mode === 'sleep') { if (d < 190 && (e.sn += W.dt) > .9) { e.sn = 0; f.wake(); } continue; }
    if ((dx / (w * .5 + f.w * .2)) ** 2 + (dy / (h * .42 + f.h * .11)) ** 2 < 1 && (f.bitT || 0) < bt) { bt = f.bitT || 0; b = f; }
  } return b;
}
let hn = -1; const HF = [], inHand = (x, y) => { if (hn !== W.n) { hn = W.n; HF.length = 0; for (const f of W.friends) if (f.mode === 'held') HF.push(f); } let b = HF[0] || null, bd = 1e9; if (HF.length > 1) for (const f of HF) { const m = mouthOf(f, P1), d = Math.hypot(m.x - x, m.y - y); if (d < bd) { bd = d; b = f; } } return b; };   // 손에 들린 친구(두 손에 하나씩이면 입이 가까운 쪽)

// ================= 음식 =================
export class Food extends Item {
  constructor(name, x, y, o = {}) {
    const d = FOODS[name] || MIX, w = o.w || d.w; super({ art: d.art, x, y, w, h: w / d.ar, wt: .25, bounce: .3, snd: d.sip ? 'clink' : 'squish', sp: 1.2, raise: 30, slop: 4, ...o, lane: o.lane || y }); this.kind = 'food'; this.tz = true; this.name = FOODS[name] ? name : 'mix'; this.d = d; this.W0 = d.w; this.sized = true; this.left = 1; this.ox = this.oy = 0; this.bt = .1; this.eatT = -9; this.sn = 0; this.age = 0; this.lk = 0; this.T = null;
    this.g = new Uint8Array(144); let n = 0; for (let j = 0; j < 12; j++) { const r = parseInt(d.m.substr(j * 3, 3), 16); for (let i = 0; i < 12; i++) if (r >> (11 - i) & 1) { this.g[j * 12 + i] = 1; n++; } } this.n0 = this.n1 = n; this.mix = null; if (this.name === 'mix') { this.mix = (o.mix && o.mix.length ? o.mix : ['tteok']).slice(0, 6); this.mc = o.mc || blend(this.mix.map(m => (FOODS[m] || MIX).c[0])); }
  }
  free() { if (this.T) { W.R.free(this.T); this.T = null; } }
  hit(x, y) { if (this.hide || this.gone > 0) return false; const m = Math.max(this.cell ? 4 : 12, (84 - Math.min(this.w, this.h)) / 2), q = Math.hypot((x - this.x) / (this.w / 2 + m), (y - this.y + this.h / 2) / (this.h / 2 + m)); return q < 1 ? 1 - q : false; }
  // ---- 그림판 ---- 처음 베어 물 때 음식을 작은 판에 옮겨 그리고, 문 자리를 지워요
  cut() {
    if (this.T || !this.tx.ready) return !!this.T; const R = W.R, gl = R.gl, ar = this.d.ar, T = this.T = R.target(256, 256); if (!this.mix) { R.into(T, 1, 1, [0, 0, 0, 0]); R.spr(this.tx, .5, .5, 1, 1); R.out(); return true; }
    const c = this.mc, L = [...new Set(this.mix)]; for (const n of L) W.tex(FOODS[n].art); R.into(T, 1, 1, [0, 0, 0, 0]); R.spr(this.tx, .5, .5, 1, 1, { c: col(...c) }); R.flush(); gl.blendFunc(gl.DST_ALPHA, gl.ONE_MINUS_SRC_ALPHA); FX.icon(K.swirl, .52, .56, .86, FOODS[L[L.length - 1]].c[0], .5, .6, false, ar);
    for (let i = 0; i < 11; i++) { const q = FOODS[L[i % L.length]].c, a = i * 2.4, r = .13 + .29 * ((i * .618) % 1); FX.icon(K.ball, .5 + Math.cos(a) * r, .58 + Math.sin(a) * r * .8, .10 + .04 * (i % 3), q[i % q.length], 1, 0, false, ar); } R.out(); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); return true;
  }
  // 문 자리 지우기. (ux,uy) 입이 있는 쪽, r 크기(폭의 비율), jag 톱니
  chomp(ux, uy, r, jag) {
    const g = this.g, ar = this.d.ar; let bs = -1e9, bx = 0, by = 0; for (let j = 0; j < 12; j++) for (let i = 0; i < 12; i++) if (g[j * 12 + i]) { const x = (i + .5) / 12 - .5, y = ((j + .5) / 12 - .5) / ar, s = x * ux + y * uy - .7 * Math.abs(x * uy - y * ux); if (s > bs) { bs = s; bx = x; by = y; } }
    bx += ux * r * .22; by += uy * r * .22; const px = -uy, py = ux, C = this.cc || (this.cc = new Float32Array(9)); C[0] = bx; C[1] = by; C[2] = r; C[3] = bx + px * r * .86; C[4] = by + py * r * .86; C[5] = r * .66; C[6] = bx - px * r * .86; C[7] = by - py * r * .86; C[8] = r * .66;
    // 동그라미에서 입 쪽으로는 끝까지 지워요(실오라기 같은 얇은 조각이 안 남게)
    let n = 0; for (let j = 0; j < 12; j++) for (let i = 0; i < 12; i++) { const k = j * 12 + i; if (!g[k]) continue; const x = (i + .5) / 12 - .5, y = ((j + .5) / 12 - .5) / ar; for (let c = 0; c < 9; c += 3) { const X = x - C[c], Y = y - C[c + 1]; if ((X * ux + Y * uy > 0 ? Math.abs(X * px + Y * py) : Math.hypot(X, Y)) < C[c + 2] * 1.04) { g[k] = 0; n++; break; } } }
    // 문 자리 둘레에 가느다랗게 남은 조각도 함께 떼어 먹어요
    const Z = this.cz || (this.cz = []); Z.length = 0; for (let z = 0; z < 2; z++) for (let k = 0; k < 144; k++) { if (!g[k]) continue; const i = k % 12, j = k / 12 | 0; if ((i && g[k - 1]) + (i < 11 && g[k + 1]) + (j && g[k - 12]) + (j < 11 && g[k + 12]) > 1) continue; const x = (i + .5) / 12 - .5, y = ((j + .5) / 12 - .5) / ar; for (let c = 0; c < 9; c += 3) if (Math.hypot(x - C[c], y - C[c + 1]) < C[c + 2] + .17) { g[k] = 0; n++; Z.push(x, y); break; } }
    if (this.cut()) {
      const R = W.R, gl = R.gl, I = this.d.in, cut = (m, c) => { for (let k = 0; k < 9; k += 3) blob(R, C[k] + .5, C[k + 1] * ar + .5, C[k + 2] + m, (C[k + 2] + m) * ar, 0, c, 1, .012); };
      R.into(this.T, 1, 1); gl.blendFunc(gl.DST_ALPHA, gl.ONE_MINUS_SRC_ALPHA); cut(.060, I.map(v => v * .90)); cut(.042, I); R.flush(); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); cut(0, V3); for (let k = 0, q = this.cq || (this.cq = new Float32Array(8)); k < 9; k += 3) { const a = px * C[k + 2], b = py * C[k + 2], X = C[k], Y = C[k + 1]; q[0] = X + a + .5; q[1] = (Y + b) * ar + .5; q[2] = X + a + ux * 2 + .5; q[3] = (Y + b + uy * 2) * ar + .5; q[4] = X - a + ux * 2 + .5; q[5] = (Y - b + uy * 2) * ar + .5; q[6] = X - a + .5; q[7] = (Y - b) * ar + .5; R.fan(R.white, q, 4, 0, 0, 1, 1, col(0, 0, 0, 1)); } for (let k = 0; k < Z.length; k += 2) blob(R, Z[k] + .5, Z[k + 1] * ar + .5, .078, .078 * ar, 0, V3, 1, .012);
      if (jag) for (let i = -3; i <= 3; i++) { const a = Math.atan2(-uy, -ux) + i * .34; FX.icon(K.tri, bx + Math.cos(a) * r * 1.04 + .5, (by + Math.sin(a) * r * 1.04) * ar + .5, r * .62, V3, 1, a + Math.PI / 2, false, ar); }
      R.out(); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }
    this.n1 -= n; this.left = this.n1 / this.n0; return n / this.n0;
  }
  // 마시는 것: 병 속이 한 모금씩 줄어요
  sip() {
    const o = this.left; this.left = Math.max(0, o - .27); if (!this.cut()) return o - this.left; const R = W.R, gl = R.gl, l = this.left, q = this.pq || (this.pq = new Float32Array(48)); let n = 0; R.into(this.T, 1, 1, [0, 0, 0, 0]); R.spr(this.tx, .5, .5, 1, 1); R.flush(); gl.blendFunc(gl.DST_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    if (this.d.sip === 'bottle') { const y = lerp(.90, .34, l), P = [.13, .29, .87, .29, .925, .40]; for (const v of P) q[n++] = v; q[n++] = .93; q[n++] = Math.max(.41, y); q[n++] = .07; q[n++] = Math.max(.41, y); q[n++] = .075; q[n++] = .40; R.fan(R.white, q, n / 2, 0, 0, 1, 1, col(.80, .87, .97, .97)); FX.icon(K.streak, .24, .52, .55, [1, 1, 1], .55, .05, false, 1); FX.icon(K.ball, .5, y, 1, [1, 1, .98], 1, 0, false, .075); }
    else { const y = lerp(.84, .33, l); for (let i = 0; i <= 20; i++) { const a = Math.PI + Math.PI * i / 20, X = .372 + Math.cos(a) * .335, t = Math.asin(clamp((y - .565) / .29, -1, 1)), b = a + (a > Math.PI * 1.5 ? t : -t); q[n++] = .372 + Math.cos(b) * .335; q[n++] = Math.min(y, .565 + Math.sin(b) * .29); } R.fan(R.white, q, n / 2, 0, 0, 1, 1, col(.95, .93, .86, .96)); FX.icon(K.streak, .15, .48, .42, [1, 1, 1], .6, .12, false, 1.1); const hw = .335 * Math.sqrt(Math.max(0, 1 - ((y - .565) / .29) ** 2)); FX.icon(K.ball, .372, y, hw * 2.36, [1, .80, .30], 1, 0, false, .12); }
    R.out(); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); return o - l;
  }
  // ---- 한 입 ----
  bite(f) {
    const d = this.d, e = f.effect('meal', MEAL), m = mouthOf(f, P1), cx = this.x + this.ox, cy = this.y - this.h / 2 + this.oy, big = f.c.wt * f.size, ar = d.ar; let dx = m.x - cx, dy = m.y - cy, l = Math.hypot(dx, dy); if (l < this.w * .10) { dx = this.bx || 0; dy = this.by || -1; l = Math.hypot(dx, dy); } dx /= l; dy /= l; this.bx = dx; this.by = dy; const c = Math.cos(-this.rot), s = Math.sin(-this.rot);
    const got = d.sip ? this.sip() : this.chomp(dx * c - dy * s, dx * s + dy * c, clamp(1.3 * Math.sqrt(this.n0 / (144 * ar * 4.4 * clamp(2.4 * Math.pow(big, -.4), 1.4, 3.6))), .13, .66), f.id === 'shark');
    if (this.held || W.t - this.touT < 8) f.tchT = W.t; this.nb = (this.nb || 0) + (got > .2 ? 2 : 1); turn(f, e, this.name, this.mix || null); e.amt += got; e.name = this.name; e.mix = this.mix || null; e.last = this.eatT = f.bitT = W.t; if (!(e.chew > 0)) e.ct = 0; e.chew = 1.15; e.sv = (this.qv || 1) * f.loud; e.open = 0; e.hot = 0; f.chew = true; f.mouthTo = 0; this.eater = f; f.s.squash(-190); W.after(.09, () => f.s.squash(230), f); f.s.push((cx - f.s.cx) * .35, 0); this.kv -= 5; this.ox += (m.x - cx) * .20; this.oy += (m.y - cy) * .16; this.vr = 0;
    const P = clamp(1.25 / Math.sqrt(big + .25), .7, 1.4); if (d.sip) S.play('glug', { x: m.x, v: .85 * e.sv, p: P }); else crunch(d, m.x, P, e.sv);
    const C = this.mix ? this.mc : chance(.8) ? d.c[0] : pick(d.c); if (d.sp) FX.burst(K.drop, m.x, m.y + 6, 4, { sp: 230, wd: 2.6, s: 12, s1: 7, g: 1200, life: .55, c: C, aim: true }); else FX.crumbs(m.x, m.y + 6, 6, C, { cs: this.mix ? this.mix.map(n => FOODS[n].c[0]) : d.c }); if (chance(.6)) W.emit('spill', m.x, m.y + 12, C, rnd(9, 19));
    if (chance(.7)) smear(f, this.mix ? this.mc : this.name === 'lolly' ? pick(d.c) : d.c[0]);
    if (this.left < (d.sip ? .05 : .27)) { e.amt += this.left; e.fin = true; e.chew = 1; this.finish(f); }
  }
  // 다 먹으면 마지막 조각은 입으로 쏙, 막대·접시·껍질·빈 병은 그대로 남아요
  finish(f) {
    const o = this.mate; if (o && o !== f && !o.dead) W.after(.8, () => { FX.hearts((o.s.cx + f.s.cx) / 2, Math.min(o.headY, f.headY), 6); o.laugh(true); f.laugh(); o.lookAt = f; W.after(1.4, () => { if (o.lookAt === f) o.lookAt = null; }, o); }, f); this.left = 0; const L = LEFT[this.name]; if (!L || !this.T || !W.tex('plate').ready) { this.gone = .13; this.gf = f; this.g0 = this.w; return; } const d = this.d, R = W.R, gl = R.gl, w = this.w, h = this.h, c = Math.cos(this.rot), s = Math.sin(this.rot), u = ((L[0] + L[2]) / 2 - .5) * w, v = ((L[1] + L[3]) / 2 - .5) * h, sip = d.sip; if (sip) { this.left = .001; this.sip(); }
    else { R.into(this.T, 1, 1, [0, 0, 0, 0]); if (d.under) { const q = d.under, a = q[3] * d.ar; R.spr(W.tex('plate'), q[0], q[1], q[2], a); } else { R.spr(this.tx, .5, .5, 1, 1); R.flush(); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); if (this.name === 'melon') blob(R, .5, .15, .62, .665, 0, V3, 1, .012); else if (this.name === 'corn') { R.rect(-.1, -.1, 1.2, .46, col(0, 0, 0, 1)); blob(R, .5, .34, .30, .30, 0, V3, 1, .012); } else if (this.name === 'popcorn') { R.rect(-.1, -.1, 1.2, .45, col(0, 0, 0, 1)); } R.flush(); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); if (this.name === 'popcorn') { blob(R, .5, .40, .47, .055, 0, [.93, .90, .86], 1, .012); blob(R, .5, .405, .42, .040, 0, [.62, .50, .42], 1, .012); } else if (this.name === 'corn') { blob(R, .5, .60, .17, .10, 0, [.88, .74, .42], 1, .012); blob(R, .5, .595, .13, .07, 0, [1, .95, .74], 1, .012); } } R.out(); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
    this.uncell(); this.left = 0; this.kind = 'scrap'; this.tz = false; this.uv = L.slice(0, 4); const nw = w * (L[2] - L[0]), nh = h * (L[3] - L[1]), x = this.x + this.ox + u * c - v * s, y = this.y - h / 2 + this.oy + u * s + v * c; this.x = x; this.y = y + nh / 2; this.w = this.W0 = nw; this.h = nh; this.sar = nw / nh; this.ox = this.oy = 0; this.snd = L[4]; this.sp = L[5]; this.sndUp = L[4]; this.auto = null; this.fixed = false; this.age = 0; this.holdRot = 0; if (this.slot) this.leave(); this.sh = this.carry = undefined; this.sleep = 0; this.on = false; this.lane = W.laneFor(this.x, this.y + 40, this);
    if (!this.held) { this.vx = (this.x < f.s.cx ? -1 : 1) * rnd(120, 200); this.vy = -330; this.vr = rnd(-5, 5); } SCR.push(this); for (let i = SCR.length - 1; i >= 0; i--) if (SCR[i].dead) SCR.splice(i, 1); while (SCR.length > 5) { const i = SCR.findIndex(o => !o.held && !o.ptr); if (i < 0) break; SCR.splice(i, 1)[0].bye = .3; } W.emit('scrap', this, f);
  }
  // 남은 껍질·막대·접시: 한참 안 만지면 스르르 작아져서 사라져요
  scrap(dt) {
    if (this.held) { this.age = 0; const y = this.y - this.h / 2; if (!(this.hT > W.t)) for (const f of W.friends) { if (f.hide || f.glass || f.mode === 'sleep' || f.mode === 'held') continue; const m = mouthOf(f, P1); if (Math.hypot(m.x - this.x, m.y - y) < 80) { this.hT = W.t + 3; const e = f.effect('meal', MEAL); if (!(e.chew > 0)) { e.huh = 1.25; e.t = Math.max(e.t, 1.3); } } } }
    else if ((this.age += dt) > 45 && !this.bye) this.bye = .3; if (this.bye) { this.bye -= dt; this.fixed = true; this.w = this.W0 * Math.max(.05, this.bye / .3); if (this.bye <= 0) { FX.sparkle(this.x, this.y - 14, 3, 26); W.remove(this); return; } } else if (Math.abs(this.w - this.W0) > .3) this.w += (this.W0 - this.w) * Math.min(1, dt * 11); this.h = this.w / this.sar; this.r = Math.min(this.w, this.h) * .46;
  }
  pace(f) { return f.id === 'turtle' ? 1.1 : f.c.wt * f.size < .5 ? .7 : f.c.wt * f.size > 2.4 ? .95 : .85; }   // 한 입 베어 물고 오물오물한 다음에 또 한 입
  // 입에 대고 있는 동안 계속 베어 물기. 물기 직전에는 입을 활짝
  nip(f, dt) { if (!f || this.gone > 0) { this.bt = Math.max(this.bt, .09); if (this.d.sip) this.holdRot = 0; return; } if (this.d.sip) { const m = mouthOf(f, P1), a = clamp((m.x - this.x) / 50, -1, 1); this.holdRot = (Math.abs(a) < .2 ? (f.s.cx > this.x ? .5 : -.5) : a) * .9; } this.bt -= dt; const e = f.eff.get('meal'); if (e && this.bt < .2) e.open = .13; if (this.bt <= 0) { this.bt = this.pace(f); this.bite(f); } }
  use(p, dt) {
    if (this.uv) return;
    // 빠르게 흔들면 따라 보던 친구들이 어질어질
    const g = Math.sign(this.vx); if (Math.abs(this.vx) > 620 && g !== this.sg) { this.sg = g; this.sn++; this.snT = W.t; } if (W.t - (this.snT || 0) > .75) this.sn = 0; if (this.sn > 6) { this.sn = 0; for (const f of W.friends) { const e = f.eff.get('meal'); if (e && e.on && f.mode !== 'held' && !(f.dizzy > .3)) { f.dizzy = 1.5; f.laugh(true); } } S.play('dizzy', { x: this.x }); }
    const f = tempt(this.x, this.y - this.h / 2, this.w, this.h, this); this.carry = nearMouth > 230 && !(this.binT > W.t); this.nip(Math.hypot(this.vx, this.vy) < 640 ? f : null, dt);
  }
  // ---- 혼자 먹기 ---- 접시·바닥의 음식이 친구 입으로 폴짝
  start(f) { if (this.held || this.gone > 0 || this.dead) return; this.auto = f; this.z0 = this.z; this.bt = .16; this.fly = null; }
  autoEat(dt) {
    const f = this.auto; if (f.dead || f.hide || f.glass || f.mode === 'sleep' || Math.abs(f.s.cx - this.x) > 380 || (this.slot && this.slot.own && !(typeof this.slot.own === 'function' ? this.slot.own(f) : this.slot.own === f))) { this.auto = null; this.fixed = false; this.sleep = 0; this.rot = 0; return; }
    this.fixed = true; const fz = this.froz > W.t, m = mouthOf(f, P3), k = 1 - Math.exp(-15 * dt); if (fz) { const b = f.m.an.b, q = f.s.at(b[0], b[1] - .06, P3); q.y += this.h * .2; } const ty = m.y + this.h * (fz ? .3 : .80 - (this.d.sip ? 0 : .42 * (1 - this.left))); this.x += (m.x - this.x) * k; this.y += (ty - this.y) * k; this.z = Math.max(this.z0 || 0, f.z + .6); if (fz) return; tempt(this.x, this.y - this.h / 2, this.w, this.h, this); if (Math.hypot(m.x - this.x, ty - this.y) < 30) this.nip(f, dt); if (this.nb > 1 && this.auto === f && this.pass(f)) return; if (this.d.sip) this.rot += ((this.holdRot || 0) - this.rot) * k;
  }
  // 나눠 먹기: 두 입 먹고 나면, 곁에서 입 벌리고 보던 친구에게 휙. 또 두 입 먹고 나면 돌아와요
  pass(f) {
    if (this.slot || this.left < .34 || this.gone > 0 || f.held) return false; let g = null, b = 420; for (const o of W.friends) { const e = o.eff.get('meal'), d = Math.abs(o.s.cx - f.s.cx); if (o === f || d > b || !e || !e.on || o.mode !== 'free' && o.mode !== 'slot' || (o.ins || null) !== (f.ins || null) || o.chew) continue; b = d; g = o; }
    this.nb = 0; if (!g) return false; const m = mouthOf(g, P3), z = this.z0; f.s.push(Math.sign(g.s.cx - f.s.cx) * 120, 0); f.lookAt = g; W.after(1, () => { if (f.lookAt === g) f.lookAt = null; }, f); this.auto = null; this.mate = f; this.flyTo(m.x, m.y + this.h * .5, .36, 60, t => { if (g.dead || g.held || g.mode === 'sleep') return; t.start(g); t.z0 = z; }); return true;
  }
  // 포물선으로 날아가기
  flyTo(x, y, T, h, then) { this.fly = { x0: this.x, y0: this.y, x, y, t: 0, T, h, then }; this.fixed = true; this.on = false; this.rest = null; this.sleep = 0; }
  uncell() { const c = this.cell; if (c) { this.cell = null; this.fixed = false; c.out(this); } }
  dragStart(p) { this.auto = null; this.fly = null; this.fixed = false; super.dragStart(p); this.age = 0; }
  onLift() { this.uncell(); this.bt = .1; }
  // 입 가까이에서 놓으면 친구가 낚아채요
  onDrop(p) { this.holdRot = 0; if (this.gone > 0 || this.dead) return true; if (this.uv) return false; const y = this.y - this.h / 2; for (const b of W.bins) if (!b.shut && this.x > b.x0 && this.x < b.x1 && y > b.mouth - 190 && y < b.bottom && (!b.take || b.take(this))) return false; let b = null, bd = 150; for (const f of W.friends) { if (f.hide || f.glass || f.mode === 'sleep') continue; const m = mouthOf(f, P1), d = Math.hypot(this.x - m.x, y - m.y); if (y - m.y < 66 && d < bd) { bd = d; b = f; } } if (b && Math.hypot(this.vx, this.vy) < 900) { this.start(b); this.fixed = true; return true; } return false; }
  onTap() { if (this.uv) { this.vy = -460; this.vr = (chance(.5) ? 1 : -1) * rnd(9, 13); this.age = 0; return; } if (this.cell || this.slot) W.emit('foodtap', this); }
  // 날아오는 음식을 받아먹을 친구: 입 가까이로 지나가면 덥석
  catcher() { let b = null, bd = 165; const y = this.y - this.h / 2; for (const f of W.friends) { if (f.hide || f.glass || f.mode === 'sleep' || f.mode === 'held' || f.dizzy > .5) continue; const m = mouthOf(f, P1), dx = m.x - this.x, dy = m.y - y, d = Math.hypot(dx, dy); if (d < bd && (dx * this.vx + dy * this.vy > 0 || d < 70)) { bd = d; b = f; } } return b; }
  vanish() { if (this.dead) return; FX.poof(this.x, this.y - this.h / 2, .6); S.play('poof', { x: this.x, v: .15 }); W.remove(this); }
  tick(dt) {
    if (this.uv && !this.fly) { this.scrap(dt); return; } const d = this.d; this.ox *= Math.exp(-9 * dt); this.oy *= Math.exp(-9 * dt); const to = this.cell ? this.cw : this.held || this.auto || this.fly ? this.W0 : this.slot ? this.W0 * .86 : this.W0 * .94; if (Math.abs(this.w - to) > .3) this.w += (to - this.w) * Math.min(1, dt * 11); this.h = this.w / (this.uv ? this.sar : d.ar); this.r = Math.min(this.w, this.h) * .46;
    if (this.gone > 0) { this.gone -= dt; this.fixed = true; if (this.gf) { const m = mouthOf(this.gf, P1), k = Math.min(1, dt * 26); this.ox += (m.x - this.x - this.ox) * k; this.oy += (m.y - this.y + this.h / 2 - this.oy) * k; this.w = this.g0 * Math.max(.1, this.gone / .13); this.h = this.w / d.ar; } if (this.gone <= 0) { if (this.gf) W.remove(this); else this.vanish(); return; } }
    if (this.fly) { const g = this.fly; g.t += dt; const k = Math.min(1, g.t / g.T); this.x = lerp(g.x0, g.x, k); this.y = lerp(g.y0, g.y, k) - Math.sin(k * Math.PI) * g.h; this.rot = Math.sin(k * Math.PI) * (g.x > g.x0 ? .5 : -.5); this.z = 2400; if (!this.uv) tempt(this.x, this.y - this.h / 2, this.w, this.h, this); if (k >= 1) { this.fly = null; this.fixed = false; this.rot = 0; this.vx = this.vy = 0; this.sleep = 0; this.z = this.lane; if (g.then) g.then(this); } return; }
    if (this.held || this.gone > 0) return; if (this.auto) { this.autoEat(dt); return; }
    // 손에 든 친구를 음식에 갖다 대도 먹어요(냉장고 칸에서 바로도)
    const h = inHand(this.x, this.y - this.h / 2); if (h && !this.hide) { const m = mouthOf(h, P1), y = this.y - this.h / 2, dist = Math.hypot(this.x - m.x, y - m.y); if (dist < 260) { const f = tempt(this.x, y, this.w, this.h, this); if (f === h || dist < this.w * .5 + 34) { if (this.cell && this.bt < .02) this.eatCell = true; this.nip(h, dt); if (this.dead) return; } } }
    if (this.slot) { const s = this.slot; if (s.px !== undefined) { const k = Math.min(1, dt * 14); this.x += (s.px - this.x) * k; this.y += (s.py - this.y) * k; this.rot *= 1 - k; } return; } if (this.cell) return;
    // 던진 음식은 입 벌린 친구가 덥석 받아먹어요
    const up = this.rest && this.rest.own && this.rest.own.isFriend && this.rest.own.mode !== 'sleep' ? this.rest.own : null; if (!this.ins && (up || !this.on && Math.hypot(this.vx, this.vy) > 260)) { tempt(this.x, this.y - this.h / 2, this.w, this.h, this); const f = up ? (this.lk2 = (this.lk2 || 0) + dt) > .35 ? up : null : this.catcher(); if (f) { this.lk2 = 0; this.start(f); this.bt = .06; f.gape(.6, 2); f.laugh(); return; } }
    // 바닥에 떨어진 음식은 지나가던 친구가 주워 먹어요
    if (this.on) { this.age += dt; if (!this.rest && !this.ins && this.age > 2.6 && (this.lk -= dt) < 0) { this.lk = .8; const f = hungry(this); if (f) { this.lk = 6; f.lookAt = null; f.walk(this.x, g => { if (!this.dead && !this.held && !this.slot && !this.auto && Math.abs(g.x - this.x) < 110) this.start(g); }, this.lane); } } if (this.age > 70) this.vanish(); }
  }
  paint(R) {
    if (this.uv) { const k = this.k; R.spr(this.T, this.x, this.y - this.h / 2 * k, this.w * (2 - k), this.h * k, { rot: this.rot, uv: this.uv }); return; }
    const d = this.d, k = this.k, x = this.x + this.ox, y = this.y - this.h / 2 * k + this.oy, w = this.w * (2 - k), h = this.h * k, T = this.T || (this.mix ? (this.cut(), this.T) : null), o = { rot: this.rot, c: this.gone > 0 && this.gone < .2 ? col(1, 1, 1, this.gone * 5) : undefined }, part = (t, u0, v0, u1, v1, uv) => R.spr(t, x, y, w * (u1 - u0), h * (v1 - v0), { ...o, ax: (.5 - u0) / (u1 - u0), ay: (.5 - v0) / (v1 - v0), uv });
    if (T && this.left < 1 && d.under) { const q = d.under, t = W.tex('plate'), hh = q[3] * d.ar; if (t.ready) part(t, q[0] - q[2] / 2, q[1] - hh / 2, q[0] + q[2] / 2, q[1] + hh / 2); } if (T) R.spr(T, x, y, w, h, o); else R.spr(this.tx, x, y, w, h, o); if (T && this.left < 1 && d.keep) part(this.tx, ...d.keep, d.keep);
    if (this.mix) { const L = this.mix, n = Math.min(3, L.length), c = Math.cos(this.rot), s = Math.sin(this.rot); if (this.left > .55) for (let i = 0; i < n; i++) { const t = W.tex(FOODS[L[i]].art); if (!t.ready) continue; const u = (i - (n - 1) / 2) * w * .27, v = -h * (.36 + (n > 1 && i % 2 ? .10 : 0)), z = w * .30, a = t.w / t.h; R.spr(t, x + u * c - v * s, y + u * s + v * c, a > 1 ? z : z * a, a > 1 ? z / a : z, { rot: this.rot + (i - (n - 1) / 2) * .35, c: o.c }); } }
  }
}
// 배고픈 친구: 강아지와 돼지는 멀리서도 달려와요
function hungry(t) { let b = null, bd = 1e9; for (const f of W.friends) { if (f.mode !== 'free' || f.act || f.air || f.ptr || f.hide || f.ins || f.inW || f.slot || f.pausedMind || f.potty) continue; const d = Math.abs(f.x - t.x), g = f.id === 'pig' || f.id === 'puppy'; if (d > (g ? 900 : 480) || (!g && (f.calm > W.t + 60 || chance(.6)))) continue; if (d < bd) { bd = d; b = f; } } return b; }
export function makeFood(name, x, y, o = {}) { return W.add(new Food(name, x, y, o)); }
// 색 섞기: 고르게 섞되 탁해지지 않게 선명함을 조금 올려요
export function blend(L) {
  if (!L.length) return [1, .9, .7]; let r = 0, g = 0, b = 0; for (const c of L) { r += c[0]; g += c[1]; b += c[2]; } const n = L.length; r /= n; g /= n; b /= n; const M = Math.max(r, g, b), m = Math.min(r, g, b), a = (r + g + b) / 3, s = M > 0 ? (M - m) / M : 0, k = s > .04 ? clamp(.62 / s, 1, 1.7) : 1, v = Math.max(1, .93 / Math.max(.01, a + (M - a) * k)); return [r, g, b].map(q => clamp((a + (q - a) * k) * v, .05, 1));
}

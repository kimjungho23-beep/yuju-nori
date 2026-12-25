// 부엌: 냉장고에서 꺼내고 → 아무거나 냄비에 퐁당, 빙빙 → 식탁 친구들 입에 냠냠. 먹이는 손맛이 한가운데예요.
//  왼쪽 냉장고(친구도 들어가요) / 가스레인지와 아무거나 냄비 / 오른쪽 식탁(친구 셋, 접시 셋) / 끝에 살아 있는 쓰레기통
import { W, Thing, Prop, clamp, lerp, rnd, pick, chance } from '../core/world.js';
import { FX, K } from '../core/fx.js';
import { S } from '../core/sound.js';
import { V, J } from '../core/voice.js';
import { col } from '../core/gl.js';
import { roomInit, roomUpdate, roomBack, wallEdge, lampLight } from './room.js';
import { Tool, Bubble } from '../items.js';
import { FOODS, NAMES, makeFood, feed, snack, tempt, blend, mouthOf, blob, loves, smear, crunch } from '../foods.js';
import { applyEffect, freeze } from '../effects.js';
import { WIN } from '../yard_snow.js';

const BX = 226, BW = 336, BT = 116, BB = 706, BH = BB - BT, FULL = 1.68;                                       // 냉장고 자리, 문이 열리는 각
const ROW = [291, 393, 498, 614], ROOM = [104, 84, 84, 94], COL = [-84, 0, 84];                                // 냉장고 칸
const SX = 540, PW = 296, PH = 189.5, PB = 440, PT = PB - PH, MY = PT + PH * .2455, RX = 93, RY = 34;          // 가스레인지 위 냄비, 입구
const TX = 1000, TW = 668, TT = 557, TH = 80, PY = 604, SEAT = [786, 1000, 1214], MOUTH = 466;                  // 식탁(윗면 TT~TT+TH), 접시, 의자
const CX = 1292, CY = 782, LX = 566, LY = 168, SHELF = [[1098, 1338, 226], [LX - 118, LX + 118, LY + 8]], STAND = [394, 663, 160], OPENS = [663, 540];                                                                 // 쓰레기통, 뚜껑 선반
const VW = [0, 0, 0, 0], FLAMES = [[1, .42, .10], [1, .66, .16], [1, .86, .34]], TAU = Math.PI * 2, P1 = {}, P2 = {}, V3 = [0, 0, 0], WATER = [.62, .87, .98], SW = [0, 1, 2, 3].map(() => new Float32Array(40)), C1 = [0, 0, 0], WH = [1, 1, 1], CANIN = [.10, .26, .16], CANTG = [1, .52, .56];
// 매 장면 쓰는 색(장면마다 새 배열을 만들지 않게 미리)
const FRLIT = [1, 1, .94], FRSH = [.25, .42, .5], DRSH = [.15, .2, .3], EDGE1 = [.62, .93, .71], EDGE2 = [.50, .85, .60], FIRE1 = [.20, .52, 1], FIRE2 = [.72, .94, 1], PLSH = [.35, .18, .08], PEG = [.95, .42, .36], SHD = [.4, .25, .1], COLD = [.85, .95, 1], BLUE = [.3, .6, 1], FOAM = [1, 1, .99], JUNK = { q: 2 }, SOL = [1, 1.26, 1.5];
const fit1 = f => clamp(Math.min(306 / f.W0, 322 / f.H0), .7, 1.3);   // 제 크기일 때 의자에 맞는 배율
const fit = (f, w, h) => Math.min(w / (f.W0 * f.sizeTo), h / (f.H0 * f.sizeTo));                               // (w, h) 안에 들어가는 크기
const tint = (o, c, m, a = 0) => { o[0] = c[0] * m + a; o[1] = c[1] * m + a; o[2] = c[2] * m + a; return o; };                    // 새 배열 없이 색 바꾸기
const lipV = f => (f.m.mouth || f.m.an.m)[1];
// 날마다 다른 냉장고 속(같은 날에는 늘 같은 자리). 제일 웃긴 셋은 빠지지 않아요
function today() {
  let s = Math.floor((Date.now() / 6e4 - new Date().getTimezoneOffset()) / 1440) * 7919 % 2147483646 + 13; const r = () => (s = s * 16807 % 2147483647) / 2147483647, L = NAMES.slice(); for (let i = L.length - 1; i > 0; i--) { const j = r() * (i + 1) | 0, t = L[i]; L[i] = L[j]; L[j] = t; }
  const M = ['pepper', 'corn', 'goguma']; for (const n of M) { const i = L.indexOf(n); if (i > 14) { let j = r() * 12 | 0; while (M.includes(L[j])) j = (j + 1) % 12; L[i] = L[j]; L[j] = n; } } return L;
}

export default {
  id: 'kit', name: '부엌', w: 1400, band: [722, 772], music: 'kit', lamp: lampLight, avoid: [[215, 340], [445, 615], [710, 1400]],
  get stops() { return W.vw < 1240 ? [W.vw / 2 + 24, 1376 - W.vw / 2] : [700]; },   // 좁은 화면에서는 냉장고 쪽·식탁 쪽 두 자리
  bandAt(x) { return x - this.x > 650 ? [770, 786] : this.band; },
  init(p) { roomInit(p, { bg: 'bg_kitchen', lamp: { x: 1048, y: 58 }, win: { x: 880, y: 20, w: 204, h: 210 }, dark: [.44, .44, .64] }); for (const n of NAMES) W.tex(FOODS[n].art); p.day = today(); p.cells = []; this.fridge(p); this.stove(p); this.pot(p); this.table(p); this.trash(p); p.seatT = 0; p.pt = 0; p.fl = 0; },

  // ================= 냉장고 =================
  fridge(p) {
    const X = p.X, x = X(BX), d = p.fr = W.add(new Thing({ x, y: BB, w: BW, h: BH, z: 640, drag: false })), D = p.door = W.add(new Thing({ x, y: BB, w: BW, h: BH, z: 705, slop: 9, carry: false }));
    Object.assign(d, { o: 0, ov: 0, to: 0, open: false, jx: 0, jv: 0, T: W.tex('fridge_in'), mt: 0, cold: 0, inT: 0, shT: .5 }); D.T = W.tex('fridge'); D.top = new Float32Array(18); D.bot = new Float32Array(18); D.ex = x - BW / 2; D.hx = x + BW / 2 - 4;
    d.hit = (a, b) => d.o > .3 && Math.abs(a - x) < BW / 2 - 8 && b > BT && b < BB - 20; d.tap = q => { S.play('cup', { x, v: .5 }); this.mist(q.x, q.y, 3); }; d.draw = R => this.drawFridge(p, R);
    D.hit = (a, b) => b > BT - 8 && b < BB && (d.o < .3 ? Math.abs(a - x) < BW / 2 + 8 : a > D.hx - 26 && a < Math.max(D.ex, D.hx) + 14); D.tap = () => this.swing(p, d.to < .5); D.draw = R => this.drawDoor(p, R);
    // 옆으로 끌면 문이 손을 따라와요
    D.dragStart = () => { D.grab = true; D.o0 = d.o; D.want = d.o; }; D.dragging = q => { const dx = q.x - q.x0; W.rubbed(); D.want = clamp(D.o0 < .3 ? Math.abs(dx) / 200 : 1 + dx / 200, 0, 1.05); }; D.dragEnd = () => { D.grab = false; this.swing(p, D.o0 < .3 ? d.o > .18 : d.o > .84); };
    // 칸마다 음식. 꺼내면 잠시 뒤 뿅 다시 생기고, 베어 먹다 만 것은 문을 닫으면 새것으로 바뀌어요
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) this.cell(p, { x: x + COL[c], y: ROW[r], n: p.day[r * 3 + c], room: ROOM[r], w: 80, z: 642, fr: true });
    // 벽 선반: 문을 안 열어도 늘 보이는 음식 셋
    for (let i = 0; i < 3; i++) this.cell(p, { x: X(1140 + i * 78), y: 226, n: p.day[12 + i], room: 104, w: 76, z: 632 });
    p.frS = W.slot({
      key: 'fridge', x: x - 138, y: BT + 60, w: 276, h: 480, pad: 4, z: 646, noSh: true, accept: f => f.isFriend && (d.o > .5 || p.sneak === f),
      put: f => { const b = clamp(fit(f, 258, 430), .4, 1.12), y = BT + BH * .866; f.sitAt(d.x, y, { floor: y, big: b }); d.inT = 0; d.cold = 0; d.peek = 0; if (p.sneak === f) f.s.stand(d.x, y); else { S.play('ice', { x, v: .5 }); f.s.wobble(260); } },
      out: f => { d.inT = 0; f.hide = false; },
    });
    p.frI = W.slot({ key: 'frin', x: x - 138, y: BT + 70, w: 276, h: 440, pad: 8, z: 643, many: true, accept: t => d.o > .5 && this.cool(t), put: t => this.keepIn(p, t), out: t => this.keepOut(p, t) });
  },
  // ---- 무엇이든 냉장고에 ---- 가까운 칸에 쏙(있던 음식은 자리를 비켜 줘요). 조금 있으면 문이 닫혀 달달달, 다시 열리면 꽁꽁! 눈덩이는 넣어 두면 안 녹아요
  cool: t => !t.isFriend && !t.cell && !t.uv && !t.up && !t.face && !t.hook && t.w < 190 && !/^(lump|critter|parcel)$/.test(t.kind),
  keepIn(p, t) {
    const d = p.fr, y = t.y - t.h / 2; let c = null, bd = 1e9; for (const q of p.cells) if (q.fr && !q.my) { const l = Math.hypot(q.x - t.x, (q.y - 40 - y) * .8); if (l < bd) { bd = l; c = q; } } if (!c) { t.leave(); t.vx = 320; t.vy = -380; return; }
    if (c.th) W.remove(c.th); c.th = null; c.my = t; c.fx = t.fixed; t.fixed = true; t.sh = false; t.z = 643; t.hide = !d.open; t.boing(6); d.fresh = true; d.myT = 0; S.play('cup', { x: c.x, v: .5, p: 1.1 }); S.play('ice', { x: c.x, v: .25, p: 1.4 }); this.mist(c.x, c.y - 40, 4);
    if (t.kind === 'food') { t.slot = null; t.cell = c; t.cw = Math.min(c.w, c.room * t.d.ar); c.th = t; return; } c.w0 = t.w; c.h0 = t.h; c.W0 = t.w0; const s = t.kind === 'snow' ? 1 : Math.min(1, 100 / t.w, (c.room + 6) / t.h); t.w *= s; t.h *= s; if (t.w0) t.w0 *= s;
  },
  keepOut(p, t) { const c = p.cells.find(c => c.my === t); if (!c) return; c.my = null; c.t = 1.6; t.w = c.w0; t.h = c.h0; if (c.W0) t.w0 = c.W0; t.fixed = c.fx; t.sh = undefined; t.hide = false; this.mist(c.x, c.y - 40, 3); },
  // 넣어 둔 것들: 칸에 자리 잡기 → 문 닫고 달달달 → 활짝, 꽁꽁
  myTick(p, dt) {
    const d = p.fr, D = p.door, k = Math.min(1, dt * 14); let n = 0; for (const c of p.cells) { const t = c.my; if (!t) continue; if (t.dead) { c.my = null; c.t = 1.6; continue; } n++; t.x += (c.x - t.x) * k; t.y += (c.y - t.y) * k; t.rot *= 1 - k; if (t.kind === 'snow') t.melt = 0; }
    if (!n || !d.fresh || p.frS.in) { d.myT = 0; return; } if (d.open) { if (d.to && !p.hand && !D.ptr && (d.myT += dt) > 2.4) { d.myT = 0; this.swing(p, false); } return; }
    d.myT += dt; if ((d.shT -= dt) < 0) { d.shT = rnd(.3, .45); d.jv += (chance(.5) ? 1 : -1) * 90; S.play('clack', { x: d.x, v: .22 + d.myT * .05, p: 1.4 }); FX.add({ k: K.snow, x: d.x + (chance(.5) ? 1 : -1) * (BW / 2 - 6), y: rnd(200, 640), vx: rnd(-70, 70), vy: rnd(-60, 20), g: 60, s0: 10, s1: 22, life: .9, rot: rnd(6), vr: rnd(-3, 3) }); } if (d.myT > 3) this.swing(p, true);
  },
  cell(p, c) { c.th = c.my = null; c.t = 0; c.out = t => { if (c.my) c.my = null; c.th = null; c.t = 2.2; t.sh = undefined; }; p.cells.push(c); this.fill(p, c); },
  fill(p, c, pop) { const d = FOODS[c.n], w = Math.min(c.w, c.room * d.ar), t = c.th = makeFood(c.n, c.x, c.y, { w, lane: 744 }); t.cell = c; t.cw = w; t.fixed = true; t.sh = false; t.z = c.z; t.hide = !!c.fr && !p.fr.open; if (pop && !t.hide) { t.k = .1; FX.poof(c.x, c.y - 34, .4); S.play('clack', { x: c.x, v: .3, p: 1.5 }); } },
  mist(x, y, n) { for (let i = 0; i < n; i++) FX.add({ k: K.puff, x: x + rnd(-24, 24), y: y + rnd(-14, 14), vx: rnd(-60, 110), vy: rnd(10, 90), dr: 1.2, s0: 34, s1: rnd(100, 170), life: rnd(.8, 1.5), c: [.88, .96, 1], a: .5, fin: .2, fout: .7, rot: rnd(6) }); },
  swing(p, on) { const d = p.fr; if (d.to === (on ? 1 : 0) && Math.abs(d.o - d.to) < .1) return; d.to = on ? 1 : 0; if (on) d.ov = Math.max(d.ov, 2.6); else { d.ov = Math.min(d.ov, -1); S.play('creak', { x: d.x, v: .25, p: 1.2 }); } },
  atDoor: y => y > BT + 20 && y < BB - 90,
  // 친구가 스스로 여닫은 문은 조용히
  quiet: d => d.qu > W.t && W.idle > 1,
  opened(p) { const d = p.fr, f = p.frS.in; d.open = true; d.mt = 1.5; S.play('fridge1', { x: d.x, v: this.quiet(d) ? .2 : .8 }); for (const c of p.cells) if (c.fr) { const t = c.my || c.th; if (t) { t.hide = false; t.kv = rnd(-5, 5); } if (c.my && d.fresh && d.myT > 1.4 && t.kind !== 'snow') freeze(t, 1.7); } if (d.fresh && d.myT > 1.4 && !f) { this.mist(d.x, 420, 8); FX.sparkle(d.x, 380, 9, 120, { c: [.85, .96, 1] }); S.play('tada', { x: d.x, v: .3 }); } d.fresh = false; d.myT = 0; if (f) { f.hide = false; this.peek(p, f); } W.emit('fridge', true);
    // 앞을 가리고 선 친구는 눈이 동그래져서 옆으로 비켜요(안에 든 것이 다 보이게)
    for (const g of W.friends) if (g.mode === 'free' && !g.act && !g.ptr && !g.hide && Math.abs(g.x - d.x) < 200) { g.gape(.5, 1.6); W.after(.35, () => { if (g.mode === 'free' && !g.act && !g.ptr) g.walk(this.stand(p, g) || p.X(rnd(500, 600)), null, rnd(752, 768)); }, g); } },
  // 서 있을 자리: 냉장고와 레인지 사이, 레인지와 식탁 사이, 냉장고 왼쪽 앞(문이 열려 있으면 속이 보이게 오른쪽으로만). 가까운 빈 곳으로(덩치 큰 친구는 접시를 안 가리게 왼쪽부터), 다 찼으면 0
  stand(p, f) { let b = 0, bd = 1e9; for (const s of p.fr.to ? OPENS : STAND) { const x = p.X(s), d = Math.abs(x - f.x) + (s > 600 ? Math.max(0, f.w - 190) * 6 : 0); if (d < bd && !W.friends.some(o => o !== f && !o.slot && !o.hide && Math.abs((o.act && o.act.x || o.x) - x) < (o.w + f.w) * .36)) { bd = d; b = x; } } return b; },
  closed(p) { const d = p.fr; d.open = false; d.jv = 190; d.inT = 0; d.cold = 0; d.shT = .5; S.play('fridge2', { x: d.x, v: this.quiet(d) ? .2 : .9 }); W.shake(2); for (const c of p.cells) if (c.fr) { const t = c.my || c.th; if (t) t.hide = true; else c.t = 0; } d.myT = 0; if (p.frS.in) p.frS.in.hide = true; W.emit('fridge', false); },
  // 문이 열렸을 때 안에 친구가 있으면: 하얗게 얼어서 까꿍, 또는 몰래 먹다가 들켰어요
  peek(p, f) {
    const d = p.fr, x = d.x, S0 = p.sneak === f; p.sneak = null; d.peek = W.t; f.calm = Math.max(f.calm, W.t + 12);
    // 볼이 빵빵한 채 먹던 것을 들고 얼음 → 후다닥 마저 먹고 꿀꺽
    if (S0) {
      const t = makeFood(p.snN, x, f.s.cy, { lane: 744 }); t.start(f); t.bite(f); t.bite(f); t.froz = W.t + 1.3; const e = f.eff.get('meal'); e.frz = 1.3; e.chew = 1; e.ck = 1; f.shut = 0; f.s.squash(-520); f.lookAt = { x: W.cam.x + W.vw * .52, y: 700 }; const h = f.s.at(.5, 0, P1); FX.add({ k: K.bang, x: h.x + 40, y: h.y - 26, s0: 24, s1: 74, life: 1, c: [1, .85, .2], fin: .1, end: null }); S.play('boing', { x, v: .7, p: 1.2 * f.low });
      V.say(['들켰다!'], { pri: 1, again: 0 }); W.after(1.3, () => { f.lookAt = null; f.s.wobble(260); }, f); W.after(5, () => { if (f.slot === p.frS && !f.ptr) this.comeOut(p, f); }, f); return;
    }
    if (d.cold < .9) return; applyEffect(f, 'ice', 1); for (let i = 0; i < 9; i++) f.skin.put('snow', rnd(.15, .85), rnd(.04, .30), rnd(.06, .12), .8); f.s.squash(-560); f.s.wobble(320); f.gape(.6, 1.6); this.mist(x, 420, 8); FX.sparkle(x, f.s.cy - f.h * .2, 12, 110, { c: [.85, .96, 1] }); FX.burst(K.snow, f.s.cx, f.s.cy, 12, { sp: 360, s: 26, s1: 12, g: 420, life: 1 }); S.play('freeze', { x, v: .7 }); S.play('tada', { x, v: .4, d: .15 });
    if (!V.say(`까꿍! ${J(f.name, '을')} 찾았어요!`, { pri: 1, again: 20 })) V.say(['짠!'], { pri: 0 }); W.after(.9, () => f.say(['으악, 차가워!', '깜짝이야, 히히!'], { again: 6 }), f); W.after(4.4, () => { if (f.slot === p.frS && !f.ptr && d.open) this.comeOut(p, f); }, f);
  },
  comeOut(p, f) { f.launch(250, -640, 0); S.play('whee', { x: f.x, v: .2, p: f.low }); f.lane = 742; f.calm = W.t + 6; },
  // 유주가 부엌에 오기 전에 몰래 들어가 있기
  hideIn(p) { const d = p.fr; if (W.ask || d.open || p.frS.in || W.t < (p.snT || 0)) return; const f = this.spare(p, true); if (!f) return; p.snT = W.t + 150; p.sneak = f; p.snN = p.day[rnd(12) | 0]; f.put(p.frS); f.hide = true; d.shT = .6; },
  fridgeTick(p, dt) {
    const d = p.fr, D = p.door, f = p.frS.in; d.jv += (-d.jx * 900 - d.jv * 9) * dt; d.jx += d.jv * dt;
    // 친구나 물건을 들고 냉장고 앞에 잠깐 있으면 문이 먼저 열려요
    const h = p.hand, hf = h && h.isFriend; if (h && !d.to && (hf || this.cool(h)) && Math.abs((hf ? h.s.cx : h.x) - d.x) < 150 && this.atDoor(hf ? h.s.cy : h.y - h.h / 2)) { if ((d.wait = (d.wait || 0) + dt) > (hf ? .3 : .45)) { d.wait = 0; this.swing(p, true); } } else d.wait = 0; this.myTick(p, dt);
    if (D.grab) { d.ov = (D.want - d.o) * 14; d.o += d.ov * dt; } else { d.ov += ((d.to - d.o) * (d.to ? 70 : 90) - d.ov * (d.to ? 8 : 4)) * dt; d.o += d.ov * dt; if (d.o > 1.07) { d.o = 1.07; d.ov *= -.3; } } if (d.o <= 0) { d.o = 0; if (!D.grab) d.ov = 0; }
    const on = d.o > .05; if (on !== d.open) on ? this.opened(p) : this.closed(p); if (d.open && (d.mt > 0 || chance(dt * 1.2))) { d.mt -= dt; if (chance(dt * (d.mt > 0 ? 16 : 30))) this.mist(d.x + rnd(-110, 120), rnd(430, 640), 1); }
    for (const c of p.cells) { const t = c.th; if (t && !t.dead && t.left < 1 && W.t - t.eatT > (t.hide ? .4 : 20)) t.hide ? W.remove(t) : t.vanish(); if (t && t.dead) { c.th = null; c.t = t.hide ? 0 : 2.2; } if (!c.th && !c.my && (c.t -= dt) < 0) this.fill(p, c, true); }
    if (!f) return; const z = fit(f, 270, 452); if (z < .99) f.grow(f.sizeTo * z); d.inT += dt; if (d.open) { if (!d.peek && d.inT > 2.4 && !f.ptr && !D.grab && !D.ptr) this.swing(p, false); return; }
    // 닫힌 채: 덜덜덜 떨거나(친구를 넣었을 때) 냠냠 소리가 나요(몰래 먹는 친구)
    d.cold += dt; if ((d.shT -= dt) < 0) { const s = p.sneak === f; d.shT = s ? rnd(1.6, 2.8) : rnd(.42, .6); d.jv += (chance(.5) ? 1 : -1) * (s ? 60 : 130); if (s) crunch(FOODS[p.snN], d.x, clamp(f.low, .8, 1.3), .5); else S.play('shake', { x: d.x, v: .9 }); if (!s) { S.play('clack', { x: d.x, v: .3 + d.cold * .05, p: 1.3 }); for (let i = 0; i < 3; i++) FX.add({ k: K.snow, x: d.x + (chance(.5) ? 1 : -1) * (BW / 2 - 6), y: rnd(200, 640), vx: rnd(-70, 70), vy: rnd(-60, 20), g: 60, s0: 10, s1: 22, life: .9, rot: rnd(6), vr: rnd(-3, 3) }); } else if (W.seen(d.x, 0)) FX.burst(K.crumb, d.x + BW / 2 - 6, 560, 3, { sp: 120, wd: 1.6, an: -.4, s: 11, s1: 8, life: .6, cs: FOODS[p.snN].c }); }
    if (d.cold > (p.sneak === f ? 1e9 : 6)) this.swing(p, true);
  },
  drawFridge(p, R) {
    const d = p.fr, x = d.x + d.jx * .4; W.shadow(x, BB - 4, BW * 1.02, .32, 50); if (d.T.ready) R.spr(d.T, x, BB, BW, BH, { ay: 1, rot: d.jx * .0011 }); if (d.o < .01) return;
    FX.icon(K.dot, x, 380, 620, FRLIT, .30 * Math.min(1, d.o * 2), 0, true, 1.1); for (const c of p.cells) if (c.fr && c.th) FX.icon(K.dot, c.x, c.y - 1, c.th.w * 1.15, FRSH, .30, 0, false, .2);
  },
  // 문: 경첩은 오른쪽. 앞으로 나올수록 커 보이게 세로 줄 아홉 개로 휘어 그려요. 다 열리면 안쪽 면이 보여요
  drawDoor(p, R) {
    const d = p.fr, D = p.door, x = d.x + d.jx * .4, hx = D.hx = x + BW / 2 - 4, w = BW - 8, a = d.o * FULL, c = Math.cos(a), s = Math.sin(a), y1 = BT + BH * .952, T = D.top, B = D.bot; if (!D.T.ready) return; if (d.o < .004) { D.ex = x - BW / 2; R.spr(D.T, x, BT, BW, BH * .952, { ay: 0, uv: [0, 0, 1, .952], rot: d.jx * .0011 }); return; }
    for (let i = 0; i < 9; i++) { const t = i / 8 * w, k = 1 + t * s * .00044; T[i * 2] = B[i * 2] = d.x - 20 + (hx - t * c - d.x + 20) * k; T[i * 2 + 1] = 420 + (BT - 420) * k; B[i * 2 + 1] = 420 + (y1 - 420) * k; } const ex = D.ex = T[16], q = 24 * s, inn = ex - q > hx - 2, l = 1 - .16 * s;
    if (inn) { FX.icon(K.dot, ex + 30, 440, 640, DRSH, .20, 0, false, 1); R.strip(d.T, T, B, 9, col(l, l, l), col(l * .96, l * .96, l * .96), 0, 1, 0, .952); } else R.strip(D.T, T, B, 9, col(l, l, l), col(l, l, l), 1, 0, 0, .952);
    if (q > 1) { const t = T[17] + 26, b = B[17] - 28; R.gradX(ex - q, t, q, b - t, col(.86, 1, .90), col(.42, .82, .55)); FX.icon(K.ball, ex - q / 2, t, q * 2.38, EDGE1, 1); FX.icon(K.ball, ex - q / 2, b, q * 2.38, EDGE2, 1); R.gradX(ex - q, t, q, b - t, col(.80, .98, .86), col(.48, .86, .60)); }
  },

  // ================= 가스레인지 =================
  stove(p) { const s = p.stv = W.add(new Prop({ art: 'stove', x: p.X(SX), y: BB, w: 262, h: 301, z: 690, sh: true, jig: 2 })); s.hit = (a, b) => Math.abs(a - s.x) < 132 && b > PB - 2 && b < BB + 6; s.onTap = () => this.fire(p, !p.fireOn); p.heat = 0; p.fireOn = false; },
  fire(p, on) { if (p.fireOn === on) return; p.fireOn = on; p.fireN = (p.fireN || 0) + 1; const x = p.X(SX); S.play(on ? 'poof' : 'click', { x, v: .5, p: on ? .82 : 1 }); if (on) { p.heat = .3; FX.ring(x, PB - 8, 210, [.6, .85, 1], .35, .7); FX.burst(K.spark, x, PB - 6, 6, { sp: 240, wd: 3, s: 24, s1: 4, g: 300, life: .4, c: [.7, .9, 1] }); } W.emit('stove', on); },
  // 파란 불꽃. back 이면 냄비 뒤쪽 것
  flames(p, R, back) { const h = p.heat, x = p.X(SX); if (h < .02) return; for (let i = 0; i < (back ? 6 : 7); i++) { const u = back ? (i - 2.5) / 2.5 : (i - 3) / 3, f = .8 + .3 * Math.sin(W.t * 17 + i * 2.3) + .15 * Math.sin(W.t * 31 + i), z = (back ? 58 : 40) * h * f, y = back ? PB - 16 : PB + 5 - 9 * u * u, X = x + u * (back ? 104 : 80); FX.icon(K.flame, X, y - z * .34, z, FIRE1, .92, u * .3); FX.icon(K.flame, X, y - z * .20, z * .56, FIRE2, .95, u * .2); } },

  // ================= 아무거나 냄비 =================
  pot(p) {
    const X = p.X(SX), c = p.cook = { L: [], col: WATER.slice(), to: WATER.slice(), arm: [], fl: [], spin: 0, en: 0, a: 0, boil: 0, done: 0, st: 0, t: 0, push: 0, guard: 0, hand: 0, cold: 0, jx: 0, k: 1, kv: 0, soap: 0, rt: 0, fx: null, sz: 1, szv: 0, up: 0, upv: 0, tc: [1, 1, 1], ta: 0, foam: 0, sn: [], lv: 0, lvT: 0 }; p.potT = W.tex('cookpot');
    // 손가락으로 빙빙: 냄비 어디를 잡고 돌려도 국물이 돌아요
    const B = p.potB = W.add(new Thing({ x: X, y: PB, w: PW, h: PH, z: 697.3, slop: 4, carry: false })); B.hit = (a, b) => Math.abs(a - X) < 124 && b > (p.lid.on ? PT - 40 : PT - 8) && b < PB;
    B.down = q => { if (p.lid.on) { this.press(p, q); return; } if (q.y < MY + 50) { S.play('plop', { x: X, v: .3, p: 1.5 }); FX.add({ k: K.ring, x: q.x, y: clamp(q.y, MY - 14, MY + 28), s0: 8, s1: 70, life: .4, asp: .36, a: .7, fout: .8 }); } }; B.tap = q => { if (p.lid.on) return; c.kv += 5; c.en = Math.max(c.en, 1.5); S.play('pan', { x: X, v: .6, p: 1.1 }); };
    B.dragging = q => { W.rubbed(); if (p.lid.on) { this.press(p, q); return; } this.stir(p, q.x, q.y, q.dx, q.dy); };
    p.potIn = W.bin({ x0: X - 92, x1: X + 92, mouth: MY - 6, bottom: MY + 74, z: 695.5, take: t => !t.isFriend && t !== p.spoon && !p.lid.on, got: t => this.cookIn(p, t) });
    p.lid = W.add(new Lid(p, this)); p.spoon = W.add(new Ladle(p, this)); p.lidTop = W.top({ x0: X - 96, x1: X + 96, y: PT + 6, z: 698.4, tol: 70, off: true, hit: t => this.bounce(p, t) });
    (p.layers || (p.layers = [])).push({ z: 694, draw: R => this.flames(p, R, true) }, { z: 695, draw: R => this.drawPot(p, R) }, { z: 697, draw: R => { this.drawFront(p, R); this.flames(p, R, false); } });
  },
  // 넣으면 퐁당: 음식은 재료, 비누와 거품은 비눗방울, 장난감은 퉤
  cookIn(p, t) {
    const c = p.cook, X = p.X(SX), y = MY; c.kv += 6; c.en = Math.max(c.en, 2); if (t.kind === 'food') {
      const N = t.mix || [t.name], C = t.mc || t.d.c[0]; for (const n of N) { c.L.push(n); if (c.fl.length < 6) c.fl.push({ n, a: rnd(6.28), r: rnd(.25, .7), t: 0 }); } while (c.L.length > 8) c.L.shift(); c.arm.push({ c: C, k: 1 }); if (c.arm.length > 4) c.arm.shift(); this.tone(p); c.done = Math.max(0, c.done - .12); S.play('plop', { x: X, v: .9, p: rnd(.9, 1.1) }); FX.splash(X, y, .9, C); W.remove(t); W.after(.2, () => this.potFx(p, N[N.length - 1])); W.emit('potin', N, p); return;
    }
    S.play('plop', { x: X, v: .8, p: .85 }); FX.splash(X, y, .8, c.col); if (t.kind === 'lump' || t.constructor.name === 'Sponge' || t.constructor.name === 'Shampoo') { c.soap = Math.min(3, c.soap + 2); S.play('fizz', { x: X, v: .5 }); if (t.kind === 'lump') { W.remove(t); return; } }
    if (WIN && t.kind === 'snow' && !t.up && !t.face && (p.fireOn || p.heat > .35)) { const m = t.melt = clamp((1 - 54 / t.R) / .72, t.melt, .9); t.fixed = true; c.sn.push({ t, v: (1 - m) / 1.2 }); S.play('poof', { x: X, v: .5, p: 1.4 }); return; }   // 뜨거운 솥에 눈덩이: 치익 녹아 물이 불어요
    t.hide = true; t.fixed = true; W.after(.8, () => { t.hide = false; t.fixed = false; t.ins = null; t.inW = null; t.x = X; t.y = y - 6; t.vx = (chance(.5) ? 1 : -1) * rnd(170, 300); t.vy = -rnd(760, 900); t.vr = rnd(-8, 8); t.lane = 750; t.z = 2400; t.sleep = 0; c.kv += 8; S.play('spit1', { x: X, v: .9 }); FX.splash(X, y, .8, c.col); if (!/^(food|scrap|snow|ice|critter)$/.test(t.kind)) V.say('장난감은 안 먹어요!', { pri: 0, again: 20 }); }, t);
  },
  // 냄비도 먹은 것처럼: 매우면 불을 뿜고, 차가우면 꽁꽁, 고구마는 뿡, 케이크면 커지고, 솜사탕이면 둥실, 우유는 부글부글
  potFx(p, n) {
    const c = p.cook, X = p.X(SX), y = MY - 8, d = FOODS[n]; if (!d || c.st) return; const e = d.eff, D = { fire: 1, ice: 1.7, big: 1.3, small: 1.3, float: 2, glow: 1.8, color: 2, jelly: 1.6, beard: 1.6 }[e] || .5, s = (k, v, r, q) => S.play(k, { x: X, v, p: r, d: q || 0 }); c.fx = { n: e, d: D, t: 0, q: 0 }; if (!(p.popT > .9)) p.popT = Math.min(1, D);
    if (e === 'fire') { s('poof', .6, .85); s('whoosh', .7, .7); W.shake(3); p.lid.hv = 330; p.lid.vr = 3; for (const q of p.seats) if (q.in) { q.in.shut = .25; q.in.s.push(170, -60); } }
    else if (e === 'ice') { s('freeze', .6, 1); FX.burst(K.snow, X, y, 10, { sp: 330, wd: 2.6, s: 26, s1: 12, g: 380, life: 1 }); this.mist(X, MY + 60, 5); }
    else if (e === 'gas') { s('fart', .8, .72); c.kv -= 11; for (let i = 0; i < 8; i++) { const q = i % 2 ? 1 : -1; FX.add({ k: K.puff, x: X + q * 118, y: MY + 22, vx: q * rnd(120, 330), vy: rnd(-120, 10), dr: 2.2, s0: 20, s1: rnd(80, 130), life: rnd(.6, 1), c: [.86, .95, .45], a: .75, rot: rnd(6), fout: .7 }); } W.after(.3, () => { for (const q of p.seats) if (q.in) q.in.laugh(true); }); }
    else if (e === 'big') { s('stretch', .7, .8); } else if (e === 'small') s('squeak', .7, 1.3); else if (e === 'float') { s('magic', .6, 1); FX.poof(X, PB - 6, .9, d.c[0]); }
    else if (e === 'sticky') { s('plop', .8, .62); s('squish', .6, .6, .12); c.kv -= 8; c.spin *= .2; for (let i = 0; i < 6; i++) FX.add({ k: K.drop, x: X + (i - 2.5) * 34 + rnd(-8, 8), y: MY + 34 - Math.abs(i - 2.5) * 5, vy: rnd(20, 50), g: rnd(50, 110), s0: 30, s1: 20, life: rnd(1.1, 1.7), c: d.c[0], a: .95, fout: .2 }); }
    else if (e === 'glow') { s('sparkle', .8, 1); FX.stars(X, y - 20, 9); } else if (e === 'color') s('magic', .6, 1.3); else if (e === 'jelly') { s('boing', .8, .7); c.kv += 6; } else if (e === 'pop') this.popcorn(p, 5);
    else if (e === 'seeds') { s('spit1', .8, 1.1); for (let i = 0; i < 8; i++) { const q = rnd(-520, 640); FX.add({ k: K.drop, x: X, y, vx: q, vy: -rnd(420, 760), g: 1500, s0: 17, s1: 15, life: rnd(1, 1.5), c: [.16, .10, .12], floor: rnd(716, 770), bn: .3, aim: true, fout: .2 }); } } else if (e === 'beard') { s('glug', .7, .8); s('fizz', .5, 1, .2); }
  },
  fxTick(p, dt) {
    const c = p.cook, q = c.fx, n = q ? q.n : '', X = p.X(SX), C = c.tc; if (q) { q.t += dt; if (q.t > q.d || c.st) { c.fx = null; if (n === 'big' || n === 'small') { S.play('lid', { x: X, v: .7, p: n === 'big' ? .8 : 1.3 }); FX.poof(X, PB - 60, 1); } } }
    if (n === 'fire' && (q.q -= dt) < 0) { q.q = .03; const u = rnd(-1, 1); FX.add({ k: K.flame, x: X + u * 62, y: MY - 26 + 12 * u * u, vx: u * 60, vy: -rnd(180, 520), dr: 1, s0: rnd(120, 170), s1: 34, life: rnd(.32, .5), c: pick(FLAMES), a: .95, rot: u * .35, fout: .35 }); }
    c.szv += (((n === 'big' ? 1.25 : n === 'small' ? .62 : 1) - c.sz) * 240 - c.szv * 10) * dt; c.sz += c.szv * dt; const up = n === 'float' ? 62 + 9 * Math.sin(W.t * 5) : 0; c.upv += ((up - c.up) * (up ? 45 : 170) - c.upv * (up ? 7 : 3)) * dt; c.up += c.upv * dt; if (up) c.jx += Math.sin(W.t * 3.4) * 40 * dt; if (c.up < 0) { if (c.upv < -90) { S.play('pan', { x: X, v: .8 }); c.kv -= 9; W.shake(2); } c.up = c.upv = 0; }
    c.foam += ((n === 'beard' ? 1 : 0) - c.foam) * Math.min(1, dt * (n ? 5 : 2.4)); const a = n === 'ice' ? .66 : n === 'glow' ? .5 + .2 * Math.sin(W.t * 14) : n === 'color' ? .62 : 0; c.ta += (a - c.ta) * Math.min(1, dt * (a ? 9 : 3)); if (n === 'ice') { C[0] = .74; C[1] = .92; C[2] = 1; } else if (n === 'glow') { C[0] = 1; C[1] = .84; C[2] = .30; if (W.night > .05) W.light(X, PB - 90, 520, C, c.ta); if (chance(dt * 14)) FX.add({ k: K.star, x: X + rnd(-130, 130), y: rnd(PT, PB), vy: -rnd(20, 90), s0: 6, s1: 24, life: .5, c: [1, .92, .5], add: true, fin: .3 }); } else if (n === 'color') for (let i = 0; i < 3; i++) C[i] = .55 + .45 * Math.cos(W.t * 5 - i * 2.09);
  },
  // 냄비 바닥을 붙잡고 통째로 키우고 띄우기(화면 변환을 잠깐 바꿔 그려요)
  warp(p, R, on) { const c = p.cook, V = R.view; if (on) { p.wp = Math.abs(c.sz - 1) > .003 || c.up > .2; if (!p.wp) return; R.flush(); for (let i = 0; i < 4; i++) VW[i] = V[i]; const X = p.X(SX), s = Math.max(.3, c.sz); V[0] = X - (X - V[0]) / s; V[1] = PB - (PB - c.up - V[1]) / s; V[2] *= s; V[3] *= s; } else if (p.wp) { R.flush(); for (let i = 0; i < 4; i++) V[i] = VW[i]; p.wp = false; } },
  tone(p) { const c = p.cook; c.to = c.L.length ? blend(c.L.map(n => FOODS[n].c[0])) : WATER.slice(); },
  stir(p, x, y, dx, dy) {
    const c = p.cook, X = p.X(SX), l = Math.hypot(dx, dy); if (l < .3 || c.st) return; const ix = 1 / Math.max(W.dt, .004), rx = x - X, ry = (y - MY) * 1.3, w = (rx * dy * 1.3 - ry * dx) * ix / Math.max(1600, rx * rx + ry * ry); c.spin = clamp(c.spin + (w - c.spin) * .13, -13, 13); c.en = Math.max(c.en, Math.min(9, l * ix / 130)); c.hand = W.t + .15; c.jx = clamp(c.jx + dx * .05, -5, 5);
    S.keep('potstir', 'stir', clamp(l / 22, .1, .46), .78 + Math.min(.3, c.en * .04), X); if (chance(l * .008)) FX.burst(K.drop, clamp(x, X - 70, X + 70), MY + rnd(-12, 16), 1, { sp: 300, wd: 1.4, s: 13, s1: 7, g: 1200, life: .55, c: c.col.slice(), aim: true });
    if (c.L.length && !p.fireOn && (c.cold += W.dt) > .6) { c.cold = 0; this.fire(p, true); }
  },
  // 뚜껑을 꾹: 못 나오게 눌러 두면 부글부글 모였다가 더 크게 펑
  press(p, q) { const c = p.cook; if (c.st !== 1) { if (!p.lid.jig) { p.lid.jig = .2; p.lid.hv = 220; S.play('lid', { x: p.lid.x, v: .7 }); } return; } c.hold = W.t + .1; },
  potTick(p, dt) {
    if (p.potB.ptr && p.lid.on) this.press(p, p.potB.ptr); const c = p.cook, X = p.X(SX), n = c.L.length, L = p.lid, h = p.hand; this.fxTick(p, dt); c.en *= Math.exp(-1.5 * dt); c.a += c.spin * dt; c.spin *= Math.exp(-(c.hand > W.t ? .3 : 1.0) * dt); p.heat += ((p.fireOn ? 1 : 0) - p.heat) * Math.min(1, dt * 3.5); const E = Math.max(Math.min(10, Math.abs(c.spin)), c.en);
    const k = Math.min(1, dt * (.8 + E * .35)); for (let i = 0; i < 3; i++) c.col[i] += (c.to[i] - c.col[i]) * k; for (let i = c.arm.length - 1; i >= 0; i--) if ((c.arm[i].k -= dt * (.05 + E * .05)) < 0) c.arm.splice(i, 1); for (const f of c.fl) f.t += dt;
    c.boil += ((c.st === 1 ? 1.3 : p.heat * (n ? .28 + .8 * c.done : .2)) - c.boil) * Math.min(1, dt * 3); c.kv += ((1 - c.k) * 500 - c.kv * (c.fx && c.fx.n === 'jelly' ? 1.5 : 10)) * dt; c.k = clamp(c.k + c.kv * dt, .4, 1.6) || 1; c.jx += (-c.jx) * Math.min(1, dt * 9) + Math.sin(W.t * 47) * c.boil * dt * 26;
    if (p.heat > .12 && c.boil < .35) S.keep('stove_fire', 'fire', clamp(p.heat * .14, .03, .14), .95, X, { bus: 'amb' });
    if (c.boil > .1) S.keep('potboil', 'boil', clamp(c.boil * .55, 0, .8), .85 + c.boil * .35, X); if (chance(dt * c.boil * 22) && !L.on) { const a = rnd(6.28), r = Math.sqrt(rnd()) * .8; FX.add({ k: K.ball, x: X + Math.cos(a) * r * RX, y: MY + 9 + Math.sin(a) * r * RY * .8, vy: -14, s0: 5, s1: rnd(16, 34), life: rnd(.2, .4), c: c.col.map(v => Math.min(1, v * .8 + .3)), a: .85, fout: .2 }); } if (chance(dt * c.boil * 7) && !L.on) FX.steam(X + rnd(-50, 50), MY - 18, .9 + c.boil * .5);
    if (c.soap > 0) { c.soap -= dt * 1.1; if (chance(dt * 6)) { W.add(new Bubble(X + rnd(-50, 50), MY - 20, rnd(18, 44), rnd(-90, 120), -rnd(60, 150))); S.play('bubpop', { x: X, v: .2, p: .7 }); } }
    // 눈덩이가 치익: 동동 떠서 김을 뿜으며 작아지고, 다 녹으면 그만큼 물이 불고 묽어져요. 끓는 동안 조금씩 졸아들어요
    for (let i = c.sn.length - 1; i >= 0; i--) { const o = c.sn[i], t = o.t; if (t.dead || t.held || t.ins !== p.potIn) { c.sn.splice(i, 1); if (!t.dead) { t.fixed = false; continue; } c.lvT = Math.min(1, c.lvT + clamp(t.R / 66, .5, .8)); c.done = Math.max(0, c.done - .15); c.boil *= .3; c.kv += 5; for (let j = 0; j < 3; j++) { if (c.L.length) c.to[j] = lerp(c.to[j], .95, .16); FX.steam(X + (j - 1) * 50, MY - 20, 1.8); } S.play('plop', { x: X, v: .6, p: .8 }); continue; }
      const q = Math.min(1, dt * 14); t.melt = Math.min(1, t.melt + o.v * dt); t.x += (X + c.jx + Math.sin(W.t * 5 + i * 2.4) * 14 + (i ? (i % 2 ? 34 : -34) : 0) - t.x) * q; t.y += (MY + 9 - 9 * c.lv + t.e * .75 + Math.sin(W.t * 7 + i) * 3 - t.y) * q; t.z = 695.5; t.rot += c.spin * dt; c.kv += rnd(-1, 1) * dt * 30; S.keep('potsn', 'fizz', .7, .9 + t.melt * .4, X); if (chance(dt * 26)) FX.steam(t.x + rnd(-40, 40), MY - 12, 1.5); if (chance(dt * 20)) FX.add({ k: K.drop, x: t.x + rnd(-40, 40), y: MY, vx: rnd(-140, 140), vy: -rnd(160, 340), g: 1200, s0: 11, s1: 6, life: .45, c: [.8, .94, 1], aim: true }); }
    c.lvT = Math.max(0, c.lvT - dt * c.boil * .02); c.lv += (c.lvT - c.lv) * Math.min(1, dt * 3);
    // 저을수록, 뜨거울수록 빨리 익어요
    if (c.st === 0) { if (n) { c.done += dt * p.heat * (.03 + E * .045); if (c.done > .3 && !c.said) { c.said = true; V.say(E > 1.5 ? ['보글보글! 잘 젓고 있어요!'] : ['보글보글!'], { pri: 0, again: 30 }); } if (c.done >= 1) { c.st = 1; c.t = 0; c.push = 0; } } else c.done = 0; }
    else if (c.st === 1) this.rattle(p, dt); else if ((c.t += dt) > 1.6) { c.st = 0; c.said = false; }
    // 들고 온 친구가 다가오면 뚜껑이 먼저 덮여서 퐁 튕겨 내요
    c.guard = h && h.isFriend && Math.abs(h.s.cx - X) < 185 && h.s.cy + h.s.foot * .6 > PT - 210 && h.s.cy < PB ? .9 : c.guard - dt; if (!h && c.guard > 0) for (const f of W.friends) if (f.mode === 'free' && f.air && Math.abs(f.s.cx - X) < 130 && f.s.cy < PB) c.guard = Math.max(c.guard, .3); L.on = c.st === 1 || c.guard > 0; p.lidTop.off = !(L.on && L.sat);
    if (p.popT > 0) { p.popT -= dt; tempt(X, 120, 10, 10, p.potB, .86); }
  },
  rattle(p, dt) {
    const c = p.cook, L = p.lid, X = p.X(SX); if (!L.sat) return; const hold = c.hold > W.t; c.t += dt * (hold ? .45 : 1); if (hold) c.push = Math.min(1.4, c.push + dt * .5); const k = clamp(c.t / 2.2, 0, 1);
    if ((c.rt -= dt) < 0) {
      c.rt = lerp(.30, .13, k) * (hold ? .8 : 1); L.hv = Math.max(L.hv, (hold ? 60 : 130) + 260 * k); L.vr += rnd(-1, 1) * (1 + 3 * k); c.kv += rnd(-2, 2) * (1 + k); S.play('lid', { x: X, v: .3 + .28 * k, p: rnd(.85, 1.1) }); for (const d of [-1, 1]) if (chance(.6)) FX.add({ k: K.puff, x: X + d * 98, y: MY + 14, vx: d * rnd(130, 280) * (1 + c.push), vy: rnd(-110, -20), dr: 2.6, s0: 14, s1: 60 + 50 * k, life: .6, c: c.col.map(v => .6 + v * .4), a: .75, fout: .7, rot: rnd(6) });
    }
    if (k > .3) tempt(X, MY - 60, 10, 10, p.potB, .25 + .55 * k); if (c.t > 2.2) this.blast(p);
  },
  blast(p) {
    const c = p.cook, L = p.lid, X = p.X(SX), y = MY - 14, big = 1 + c.push * .6, N = c.L.slice(), C = N.map(n => FOODS[n].c[0]), corn = N.filter(n => n === 'corn' || n === 'popcorn').length, rest = N.filter(n => n !== 'corn' && n !== 'popcorn'); c.st = 2; c.t = 0; c.done = 0; c.L = []; c.fl = []; c.arm = []; c.lvT = 0; c.to = WATER.slice(); c.kv = -9; c.guard = 0; c.en = 6; c.fx = null; L.blow(big);
    S.play('poof', { x: X, v: 1, p: .6 }); S.play('firework', { x: X, v: .55 }); S.play('tada', { x: X, v: .6, d: .3 }); W.shake(6 * big); FX.ring(X, y, 460 * big, [1, 1, 1], .5, .9); FX.ring(X, y, 300 * big, C[0], .4, .8); FX.burst([K.star, K.ball, K.ball], X, y, 13, { sp: 820 * big, wd: 2.1, s: 32, s1: 12, g: 1000, life: .9, cs: C }); FX.poof(X, y - 30, 1.5 * big, [1, 1, 1]);
    for (const f of W.friends) if (!f.hide && Math.abs(f.s.cx - X) < 900 && f.mode !== 'held') W.after(rnd(.02, .16), () => { f.shut = .3; f.s.squash(-300); if (f.mode === 'free' && !f.air) f.hop(0, 1); }, f);
    if (corn) this.popcorn(p, clamp(11 + corn * 8, 19, 30), rest.length ? .3 : .7); W.after(corn ? .55 : .1, () => { const t = rest.length ? makeFood('mix', X, y + 20, { mix: N.slice(-6), lane: 776 }) : makeFood('popcorn', X, y + 20, { lane: 776 }); t.k = .2; t.flyTo(p.X(this.gap(p)), 611, 1.05, 330, () => { S.play('cup', { x: t.x, v: .9, p: .9 }); S.play('star', { x: t.x, v: .4, p: 1.25, d: .07 }); FX.stars(t.x, t.y - 40, 8); }); V.say(['짠!', '우와!'], { pri: 0 }); }); const fn = p.fireN; W.after(1.5, () => { if (p.fireN === fn) this.fire(p, false); }); W.emit('potpop', N, p);
  },
  // 식탁 위 빈자리(친구 얼굴을 안 가리는 사이사이)
  gap(p) { let b = 893, bd = -1; for (const x of [893, 1107, 716, 1000]) { let d = 1e9; for (const t of W.things) if ((t.kind === 'food' || t.kind === 'scrap') && !t.cell && !t.held) d = Math.min(d, Math.abs(t.x - p.X(x)) + Math.abs(t.y - 612)); if (d > 70) return x; if (d > bd) { bd = d; b = x; } } return b; },
  // 팝콘이 온 부엌에 쏟아지고, 친구들은 입으로 받아먹어요
  popcorn(p, n) {
    const X = p.X(SX), y = MY - 10, M = W.friends.filter(f => !f.hide && !f.glass && f.mode !== 'held' && f.mode !== 'sleep' && f.s.cx > p.x - 60 && f.s.cx < p.x + p.w + 60).slice(0, 6); p.popT = 1.9; S.play('popcorn', { x: X, v: .7 });
    for (let i = 0; i < n; i++) W.after(i * .03, () => {
      const f = M.length && i % 5 < 2 ? M[((i / 5 | 0) * 2 + i % 5) % M.length] : null, g = 1700, a = { k: K.popcorn, x: X + rnd(-40, 40), y, g, s0: 40, rot: rnd(6), vr: rnd(-9, 9) }; if (i % 2 === 0) S.play('popone', { x: X, v: .5, p: rnd(.9, 1.5) }); p.cook.kv += rnd(-3, 3);
      if (f && !f.dead && !f.hide) { const m = mouthOf(f, P1), T = rnd(.75, 1.05);
        FX.add({ ...a, s1: 92, vx: (m.x - a.x) / T, vy: (m.y - y) / T - g * T / 2, life: T, fout: .02 }); W.after(T, () => { if (!f.hide && f.mode !== 'held') snack(f, 'corn', .13, .5, .25); }, f); }
      else FX.add({ ...a, s1: rnd(84, 128), vx: rnd(-430, 620), vy: -rnd(700, 1250), life: rnd(2.2, 3.2), floor: chance(.4) ? rnd(590, 625) : rnd(716, 782), bn: .42, fout: .15 });
    });
  },
  bounce(p, t) { const c = p.cook, L = p.lid; L.boing(9); c.kv += 5; c.guard = .7; S.play('boing', { x: L.x, v: .8, p: t.isFriend ? t.low : 1.3 }); FX.ring(L.x, L.y - 40, 200, [1, 1, 1], .3, .8); const d = t.isFriend && t.s.cx < L.x ? -1 : 1; if (t.isFriend) { t.launch(d * 330, -680, d * 4); t.say(['깜짝이야, 히히!', '히히!'], { again: 3 }); } else { t.vx = d * 260; t.vy = -520; t.sleep = 0; } },
  drawPot(p, R) {
    const c = p.cook, T = p.potT; if (!T.ready) return; if (!p.potF) this.potFront(p, R); this.warp(p, R, true); const x = p.X(SX) + c.jx, w = PW * (2 - c.k), h = PH * c.k; R.spr(T, x, PB, w, h, { ay: 1 }); if (c.ta > .02) R.spr(p.potW, x, PB, w, h, { ay: 1, c: col(c.tc[0], c.tc[1], c.tc[2], c.ta) });
    // 국물: 넣은 재료 색이 소용돌이치며 섞여요
    const y = PB - h + h * .2455 + 9 - 9 * c.lv, rx = RX * (.955 + .03 * c.lv) * w / PW, ry = RY * .87 * c.k, C = c.col, b = .1 + Math.min(1, c.boil) * .06; blob(R, x, y, rx, ry, 0, tint(C1, C, .55)); blob(R, x, y + 4, rx * .955, ry * .89, 0, tint(C1, C, .80), 1, 8); blob(R, x, y + 7, rx * .87, ry * .74, 0, C, 1, 12); blob(R, x + 6, y + 9, rx * .5, ry * .36, 0, WH, b + .06, 16); FX.icon(K.ring, x, y + 1, rx * 2.42, tint(C1, C, .7, .2), .4, 0, false, ry / rx);
    for (let i = 0; i < c.arm.length; i++) this.whirl(R, x, y + 3, rx * .93, ry * .88, c.a + i * 2.1, c.spin, 30, c.arm[i].c, Math.min(1, c.arm[i].k * 1.6)); const E = Math.min(1, Math.abs(c.spin) / 5); if (E > .05) for (let i = 0; i < 3; i++) this.whirl(R, x, y + 3, rx * .93, ry * .88, c.a * 1.15 + i * 2.094 + 1, c.spin, 9, i === 1 ? tint(C1, C, .7) : WH, .55 * E);
    const u = Math.sin(W.t * 1.3) * 2; blob(R, x - rx * .56 + u, y + ry * .22, rx * .22, ry * .13, .42, WH, .6, 5); blob(R, x - rx * .24 + u, y + ry * .50, rx * .10, ry * .07, .16, WH, .5, 4); blob(R, x + rx * .60 - u, y - ry * .10, rx * .13, ry * .06, -.25, WH, .34, 5);   // 물 위의 광택
    const L = c.fl; for (let i = 0; i < L.length; i++) { const f = L[i], t = W.tex(FOODS[f.n].art), a = f.a + c.a * (1.2 - f.r * .5), z = (46 - 20 * c.done) * Math.min(1, f.t * 5), q = Math.sin(a), fy = y + 2 + q * f.r * ry + Math.sin(W.t * 4 + i) * 1.6; if (!t.ready) continue; const X = x + Math.cos(a) * f.r * rx, r = t.w / t.h, tw = r > 1 ? z : z * r, th = r > 1 ? z / r : z; blob(R, X, fy + 1, tw * .5, 5, 0, WH, .35, 3); R.spr(t, X, fy, tw, th * .66, { ay: 1, uv: [0, 0, 1, .66], rot: Math.sin(W.t * 3 + i * 2) * .14 }); }
    if (c.foam > .02) for (let j = 0; j < 2; j++) for (let i = 14; i >= 0; i--) { const a = i * 2.4, q = Math.sin(a), r = Math.sqrt(i / 14) * .80; if (q < 0 === !!j) continue; FX.icon(K.ball, x + Math.cos(a) * r * rx, y - c.foam * 52 * (1 - r * r) + q * r * ry, c.foam * (56 + 16 * ((i * .37) % 1) + 4 * Math.sin(W.t * 6 + i * 2)), FOAM, 1); }
    this.warp(p, R, false);
  },
  // 소용돌이 한 줄기: 두 끝은 뾰족하고 허리가 통통한 붓 자국
  whirl(R, x, y, rx, ry, a, spin, w, c, al) {
    const B = (clamp(spin, -9, 9) * .32 + (spin < 0 ? -.8 : .8)) * 2.2, C = col(c[0], c[1], c[2], al), e = 1.6 / rx; for (let i = 0; i < 20; i++) { const t = i / 19, r = .04 + .91 * t, b = a - B * (1 - r), z = w / rx * .5 * Math.pow(Math.sin(Math.PI * Math.pow(t, .8)), .7), q = r * B, l = Math.hypot(1, q), c0 = Math.cos(b), s0 = Math.sin(b); for (let k = 0; k < 4; k++) { const d = (k < 2 ? -z : z) + (k ? k === 3 ? e : 0 : -e), u = r - q / l * d, v = d / l; SW[k][i * 2] = x + (c0 * u - s0 * v) * rx; SW[k][i * 2 + 1] = y + (s0 * u + c0 * v) * ry; } }
    R.strip(null, SW[0], SW[1], 20, 0, C); R.strip(null, SW[1], SW[2], 20, C, C); R.strip(null, SW[2], SW[3], 20, C, 0);
  },
  // 냄비 앞쪽: 입구를 매끈하게 도려낸 그림을 한 번만 떠 둬요(국물·숟가락이 이 뒤로 들어가요)
  potFront(p, R) { const gl = R.gl, T = p.potF = R.target(640, 410); R.into(T, 1, 1, [0, 0, 0, 0]); R.spr(p.potT, .5, .5, 1, 1); R.flush(); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); R.rect(-.1, -.1, 1.2, .3455, col(1, 1, 1)); blob(R, .4995, .2455, .316, .181, 0, WH, 1, .012); R.out(); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    // 냄비 모양 그대로 하얀 판(색을 입힐 때): 전체와 앞쪽
    const wh = src => { const t = R.target(320, 205); R.into(t, 1, 1, [0, 0, 0, 0]); R.spr(src, .5, .5, 1, 1); R.flush(); gl.blendFunc(gl.DST_ALPHA, gl.ONE_MINUS_SRC_ALPHA); R.rect(-.1, -.1, 1.2, 1.2, col(1, 1, 1)); R.out(); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); return t; }; p.potW = wh(p.potT); p.potWF = wh(T); },
  drawFront(p, R) { const c = p.cook, x = p.X(SX) + c.jx, w = PW * (2 - c.k), h = PH * c.k; if (!p.potF) return; this.warp(p, R, true); R.spr(p.potF, x, PB, w, h, { ay: 1 }); if (c.ta > .02) R.spr(p.potWF, x, PB, w, h, { ay: 1, c: col(c.tc[0], c.tc[1], c.tc[2], c.ta) }); this.warp(p, R, false); },

  // ================= 식탁 =================
  table(p) {
    const X = p.X; p.tabT = W.tex('table'); p.platT = W.tex('plate'); p.stain = W.R.target(512, 64); p.mess = new Uint8Array(96); p.messN = 0; p.messM = 0;
    for (const s of SEAT) W.add(new Prop({ art: 'stool', x: X(s), y: 736, w: 128, h: 124, z: 693, noHit: true, sh: true }));
    p.tabTop = W.top({ x0: X(TX - TW / 2 + 14), x1: X(TX + TW / 2 - 14), y: 611, z: 713.6, tol: 64, no: t => !!t && t.isFriend });
    p.seats = SEAT.map((s, i) => W.slot({ key: 'seat' + i, easy: true, fit1, x: X(s) - 98, y: 236, w: 196, h: 340, pad: 26, z: 700, noSh: true, accept: f => f.isFriend, put: f => this.sit(p, f, i), out: f => { f.blk = 0; f.lookAt = null; f.lane = 754; } }));
    p.pl = SEAT.map((s, i) => { const x = X(s), q = W.slot({ key: 'pl' + i, x: x - 66, y: PY - 70, w: 132, h: 70, pad: 20, z: 714, t: 0, k: 1, kv: 0, hop: 0, hv: 0, px: x, py: PY + 9, accept: t => t.kind === 'food' && !t.auto && !t.cell, put: t => { t.z = 714; t.sh = false; q.t = 0; q.kv -= 4; t.boing(-5); S.play('cup', { x, v: .6 }); }, out: t => { t.sh = undefined; q.kv += 3; }, own: f => f.slot === p.seats[i] }); return q; });
    // 손으로 쓱쓱 닦기, 톡하면 식탁이 쿵
    const B = p.tabB = W.add(new Thing({ x: X(TX), y: TT + TH + 34, w: TW, h: TH + 34, z: 712.2, slop: 3, carry: false })); B.hit = (a, b) => Math.abs(a - B.x) < TW / 2 - 6 && b > TT + 2 && b < TT + TH + 36; B.down = q => this.wipe(p, q.x, q.y, 0); B.tap = q => this.thump(p, q);
    B.dragging = q => { W.rubbed(); const l = Math.hypot(q.dx, q.dy), n = Math.ceil(l / 26); for (let i = 1; i <= n; i++) this.wipe(p, q.x - q.dx * (1 - i / n), q.y - q.dy * (1 - i / n), l); }; B.inert = () => !p.messN;   // 닦을 것이 없으면 빠른 옆 밀기는 옆방 가기로
    p.layers.push({ z: 712, draw: R => this.drawTable(p, R) });
  },
  sit(p, f, i) { const x = p.X(SEAT[i]), b = clamp(fit(f, 306, 322), .7, 1.3), y = Math.max(TT + 36, MOUTH + (f.s.sh.low - lipV(f)) * f.H0 * f.sizeTo * b); f.sitAt(x, y, { floor: y, big: b }); f.lane = 640; f.blk = 0; p.seatT = 0; if (!p.vis) f.s.stand(x, y); else { S.play('hop', { x, v: this.jq === f ? .18 : .6, p: f.low }); f.s.squash(220); } },
  // 접시 셋은 도·미·솔. 두드리면 빙글 떨고, 앞에 앉은 친구가 밥 주는 줄 알고 입을 아~
  dish(p, s, v = 1) { const i = p.pl.indexOf(s); s.kv += 5 * v; s.wb = 1; s.hv = Math.max(s.hv, 150 * v); s.ask = 1.1; S.play('dish', { x: s.px, v: .62 * v, p: .78 * SOL[i], gap: .05, rnd: .01 }); S.play('cup', { x: s.px, v: .6 * v, p: 1.1 * SOL[i], gap: .05 }); FX.ring(s.px, PY + 6, 150, WH, .3, .6); if (s.in) s.in.boing(7); this.drum(p); },
  // 두드리는 박자에 맞춰 친구들이 들썩들썩, 이어서 치면 다 같이 신이 나요
  drum(p) {
    if (W.t - (p.dT || -9) > 1.7) p.dn = 0; if (W.t - (p.dT || -9) < .09) return; p.dT = W.t; const n = p.dn = (p.dn || 0) + 1, X = p.X(0); if (n < 3) return; for (const f of W.friends) { if (f.hide || f.mode === 'held' || f.mode === 'sleep' || f.s.cx < X || f.s.cx > X + p.w) continue; f.s.squash(n % 2 ? -230 : 200); f.s.wobble(n % 2 ? 150 : -150); if (n % 3 === 0) FX.add({ k: chance(.5) ? K.note : K.note2, x: f.s.cx + rnd(-40, 40), y: f.s.cy - f.h * .45, vx: rnd(-40, 40), vy: -rnd(60, 120), s0: 16, s1: 40, life: 1, c: pick(FLAMES), fout: .5 }); if (n % 9 === 0) f.laugh(true); }
  },
  thump(p, q) { const d = p.pl.find(s => Math.abs(q.x - s.px) < 74 && q.y > PY - 30 && q.y < PY + 36); if (d) { this.dish(p, d); return; } S.play('tok', { x: q.x, v: .7, p: .72 }); S.play('thud', { x: q.x, v: .3, p: 1.3 }); this.drum(p); W.shake(2); FX.ring(q.x, clamp(q.y, TT + 10, TT + TH), 130, [1, 1, 1], .3, .5); p.pl.forEach((s, i) => { s.hv = 370 - Math.min(170, Math.abs(q.x - s.px) * .3); if (s.in) s.in.boing(9); }); for (const s of p.seats) if (s.in) { const f = s.in; W.after(.05, () => { f.shut = .22; f.s.push(0, -330); f.s.squash(-240); }, f); } for (const t of W.things) if (t.kind && t.rest === p.tabTop) { t.vy = -260; t.sleep = 0; } },
  // 소스가 튀면 얼룩이 남고
  spill(p, x, y, c, r) {
    const u = x - p.X(TX - TW / 2) + rnd(-20, 20); if (u < 44 || u > TW - 44 || y > TT + TH || !p.vis) return; const v = rnd(16, TH - 16), T = Math.sqrt(2 * Math.max(10, TT + v - y) / 1500); FX.add({ k: K.drop, x, y, vx: (u + p.X(TX - TW / 2) - x) / T, g: 1500, life: T, s0: r, s1: r * 1.3, c, aim: true, fout: .01 });
    W.after(T, () => { this.blot(p, u, v, r * rnd(1.5, 2.1), c); const k = (v / 20 | 0) * 24 + (u / 28 | 0); if (!p.mess[k]) { p.mess[k] = 1; p.messN++; p.messM = Math.max(p.messM, p.messN); } S.play('splat', { x, v: .16, p: 1.7 }); });
  },
  // 소스 자국: 큰 방울 하나에 작은 방울들이 붙은 동글동글한 모양
  blot(p, u, v, z, c) {
    const R = W.R, a0 = rnd(6.28), n = 5; R.into(p.stain, TW, TH); for (let q = 0; q < 2; q++) { const C = q ? c : tint(C1, c, .80), d = q ? 0 : 2; blob(R, u, v + d, z, z * .52, 0, C, 1, 2); for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU, l = .82 + .34 * ((i * .618 + a0) % 1), s = .34 + .22 * ((i * .37 + a0) % 1); blob(R, u + Math.cos(a) * z * l, v + d + Math.sin(a) * z * l * .52, z * s, z * s * .56, 0, C, 1, 2); } blob(R, u + Math.cos(a0) * z * 1.9, v + d + Math.sin(a0) * z * .9, z * .22, z * .13, 0, C, 1, 2); }
    blob(R, u - z * .3, v - z * .18, z * .30, z * .10, -.2, WH, .55, 2); R.out();
  },
  // 문지르면 닦여요
  wipe(p, x, y, l) {
    const u = x - p.X(TX - TW / 2), v = y - TT, R = W.R, gl = R.gl; if (l > .5) S.keep('tabwipe', p.messN ? 'wipe' : 'squeakL', p.messN ? clamp(l / 18, .15, .6) : clamp(l / 50, .05, .2), p.messN ? clamp(.9 + l / 60, .9, 1.4) : clamp(.8 + l / 90, .8, 1.1), x); if (!p.messN) return; R.into(p.stain, TW, TH); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); FX.icon(K.ball, u, v, 112, V3, .85, 0, false, .7); R.out(); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    let n = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 24; i++) if (p.mess[j * 24 + i] && Math.hypot((i + .5) * 28 - u, ((j + .5) * 20 - v) * 1.3) < 48) { p.mess[j * 24 + i] = 0; p.messN--; n++; } if (n) { FX.sparkle(x, y, 2, 26); if (!p.messN) { R.into(p.stain, TW, TH, [0, 0, 0, 0]); R.out(); if (p.messM > 4) { for (let i = 0; i < 7; i++) W.after(i * .05, () => FX.sparkle(p.X(TX) + (i - 3) * 90, TT + 40, 3, 34)); S.play('sparkle', { x, v: .7 }); V.say(['깨끗해졌어요! 반짝반짝!'], { pri: 0, again: 40 }); } p.messM = 0; } }
  },
  drawTable(p, R) {
    const T = p.tabT, x = p.X(TX), t = p.platT; if (!T.ready) return; W.shadow(x, 762, TW * 1.02, .26, 46); R.spr(T, x, TT + TH - .6, TW, .735 * TW * T.h / T.w, { ay: 0, uv: [0, .265, 1, 1] }); R.spr(T, x, TT, TW, TH, { ay: 0, uv: [0, 0, 1, .265] }); if (p.messN) R.spr(p.stain, x, TT, TW, TH, { ay: 0 });
    if (t.ready) for (const s of p.pl) { const h = 1 + s.hot * .10; FX.icon(K.dot, s.px, PY + 8, 196, PLSH, .30, 0, false, .42); R.spr(t, s.px, PY + 31 - s.hop, 138 * h * (2 - s.k), 62 * h * s.k, { ay: 1, rot: s.wb > .02 ? Math.sin(W.t * 26) * .09 * s.wb : 0 }); }
  },
  tableTick(p, dt) {
    for (let i = 0; i < 3; i++) {
      const q = p.pl[i], f = p.seats[i].in, t = q.in; if (f && f.seat) f.seat.floor = f.seat.y += (Math.min(Math.max(TT + 36, MOUTH + (f.s.sh.low - lipV(f)) * Math.min(f.h, f.H0 * fit1(f))) - f.tum * 52, TT - 48 + (f.s.sh.low - lipV(f)) * f.h) - f.seat.y) * Math.min(1, dt * 3); q.kv += ((1 - q.k) * 420 - q.kv * 9) * dt; q.k += q.kv * dt; q.wb = (q.wb || 0) * Math.exp(-3.5 * dt); if (q.ask > 0) { q.ask -= dt; if (!t && f) tempt(q.px, PY - 70, 10, 10, q, .5); }
      if (q.hop > 0 || q.hv > 0) { q.hv -= 2100 * dt; q.hop += q.hv * dt; if (q.hop <= 0) { q.hop = 0; q.kv -= Math.min(5, -q.hv * .015); S.play('cup', { x: q.px, v: clamp(-q.hv / 700, .1, .4), p: 1.1 * SOL[i] }); q.hv = q.hv < -170 ? -q.hv * .35 : 0; } q.py = PY + 9 - q.hop; } if (!t || t.dead || t.auto || t.gone > 0) continue; tempt(t.x, t.y - t.h / 2, t.w, t.h, t);
      // 접시에 놓으면 앞의 친구가 스스로 먹어요
      if (f) { const e = f.eff.get('meal'); if (f.ptr || f.dizzy > 0 || e && (e.chew > 0 || e.q.length)) q.t = Math.min(q.t, .4); else if ((q.t += dt) > 1) { q.t = 0; t.start(f); } } else q.t = 0;
    }
    if ((p.pt -= dt) > 0) return; p.pt = .5; let n = 0; for (const t of W.things) if (t.kind === 'food' && !t.cell && !t.held && !t.auto && !t.fly && !(t.gone > 0)) {
      if (t.rest === p.tabTop) { t.tabT = (t.tabT || 0) + .5; if (t.tabT > 7) { let b = null, bd = 230; for (const s of p.seats) { const f = s.in; if (f && !f.ptr && Math.abs(f.s.cx - t.x) < bd) { bd = Math.abs(f.s.cx - t.x); b = f; } } if (b) { t.tabT = 4; t.start(b); } } } else t.tabT = 0;
      if (!t.slot && ++n > 11) t.vanish();
    } if (!W.ask) this.people(p);
  },
  // ---- 식탁에 앉는 친구들 ---- 둘은 스스로 와서 앉고, 한 자리는 유주가 앉힐 자리로 비워 둬요
  people(p, now) {
    let n = 0, m = 0, far = null; for (const s of p.seats) if (s.in) n++; const off = now || !p.vis;
    for (const f of W.friends) {
      // 낮에 식탁이나 레인지 앞에서 저절로 잠든 친구는 조금 자다가 깨서 비켜요(접시가 내내 가려지지 않게)
      if (f.mode === 'sleep' && !f.slot && !f.ptr && !f.hide && !f.ins && f.calm < W.t && W.night < .4 && f.x > p.X(460) && f.x < p.X(1396) && (f.napK = (f.napK || 0) + .5) > 9) { f.napK = 0; f.wake(); }
      if (f.mode !== 'free' || f.ptr || f.hide || f.glass || f.ins || f.inBub || W.placeAt(f.x) !== p) { f.blk = 0; continue; } m++; if (f.lane < 690 && !f.s.grabs.length) f.lane = rnd(738, 764); if (f.act || f.air) { f.blk = 0; continue; } if (f.calm < W.t && (!far || Math.abs(f.x - p.X(560)) > Math.abs(far.x - p.X(560)))) far = f;
      // 식탁 앞을 오래 가리고 선 친구는 빈자리에 앉거나 옆으로 비켜요. 냉장고와 레인지 앞에 몰려 선 친구들은 사이사이 빈자리로 고루 퍼져요(유주가 놓아 둔 친구는 그대로)
      const u = f.x - p.x, tb = u > 676 && u < 1396; if (!tb && (u > 1396 || f.calm > W.t || f.pausedMind || (p.fr.to ? OPENS : STAND).some(s => Math.abs(u - s) < 50))) { f.blk = 0; f.tNext = Math.min(f.tNext + .25, 6); continue; } f.blk = (f.blk || 0) + .5; if (f.blk > 2.4) { f.blk = 0; const s = tb && this.seatFor(p, f.x), x = this.stand(p, f); if (s) this.jump(f, s); else if (x || tb) f.walk(x || p.X(rnd(500, 600)), null, rnd(738, 765)); }
    }
    // 부엌이 붐비면 한 친구씩 옆방으로 놀러 가요
    if (m > (n > 2 && W.vw > 1200 ? 2 : 3) && far && !off && W.t > (p.outT || 0)) { p.outT = W.t + 5; const l = far.x < p.X(700) && p.x > 300; far.walk(l ? p.x - 240 : Math.min(W.len - 200, p.x + p.w + 240), null, rnd(735, 768)); far.calm = W.t + 14; }
    p.seatT += .5; if (n >= (p.seatT > (m ? 9 : 28) ? 3 : 2) || p.coming && !p.coming.dead && p.coming.act && W.t < p.comeT) return; const s = this.seatFor(p, p.X(pick(SEAT))), f = s && this.spare(p, off, now); if (!f) return; if (off) { f.put(s); return; } if (!W.seen(f.x, 200)) { const r = Math.min(W.len - f.w * .5 - 8, W.cam.x + W.vw + f.w * .6 + 20); f.lane = 694; f.s.stand(r, 694); f.syncXY(); } p.coming = f; p.comeT = W.t + 9; const go = g => g.walk(s.x + s.w / 2, g => { if (!s.in && g.mode === 'free') this.jump(g, s); }, 694);
    // 왼쪽에서 오는 친구는 냉장고와 가스레인지 앞을 지나서 식탁 뒤로 돌아가요
    if (f.x < p.X(620)) { p.comeT += 6; const ok = g => g.mode === 'free' && !g.act && !g.ptr; f.walk(p.X(604), g => W.after(.05, () => { if (!ok(g)) return; g.hop(50, 1); W.after(.16, () => { if (ok(g)) { g.lane = 700; go(g); } }, g); }, g), 746); } else go(f);
  },
  seatFor(p, x) { let b = null, bd = 1e9; for (const s of p.seats) { const d = Math.abs(s.x + s.w / 2 - x); if (!s.in && d < bd) { bd = d; b = s; } } return b; },
  jump(f, s) { f.s.setV(clamp((s.x + s.w / 2 - f.s.cx) * 2.4, -700, 700), -700); f.s.squash(-260); S.play('hop', { x: f.x, v: .18, p: f.low }); W.after(.28, () => { if (f.mode === 'free' && !s.in && !f.ptr) { this.jq = f; f.put(s); this.jq = null; } }, f); },
  // 데려올 친구: 부엌에서 놀고 있거나, 화면 밖에서 심심한 친구(방금 만진 친구는 그대로)
  spare(p, off, now) { let b = null, bd = 1e9; for (const f of W.friends) { if (f.mode !== 'free' || f.act || f.air || f.ptr || f.hide || f.glass || f.slot || f.ins || f.inW || f.inBub || f.calm > W.t || f.c.wt > 6) continue; const here = W.placeAt(f.x) === p; if (!now && !here && W.seen(f.x, 260)) continue; const d = Math.abs(f.x - p.X(800)) + (here ? 0 : 900); if (d < bd) { bd = d; b = f; } } return b; },

  // ================= 살아 있는 쓰레기통 =================
  trash(p) {
    const x = p.X(CX), w = 112, h = w * 411 / 337, b = p.can = W.add(new Thing({ x, y: CY, w, h, z: 715, drag: false })); Object.assign(b, { T: W.tex('trash'), E: W.tex('fc_eyes'), o: 0, ov: 0, to: 0, busy: 0, lx: 0, ly: 0, bl: 3 }); b.update = dt => b.spring(dt); b.draw = R => this.drawCan(p, R);
    // 톡 = 캉 하고 뚜껑이 들썩, 또 톡 = 눈이 빙글빙글, 세 번째는 꺼억
    b.fz = 1; b.ez = b.fat = 0; b.tap = () => { b.boing(7); if (b.busy > 0) return; const n = b.poke = (b.poke || 0) + 1; b.ov = 14; if (n % 3 === 2) { b.ez = 1; S.play('lid', { x, v: .85, p: 1.1 }); } else S.play('can', { x, v: .8, p: n % 3 ? .85 : 1.2 }); if (n % 3 === 0) W.after(.25, () => this.canBurp(p)); };
    p.canB = W.bin({ x0: x - 66, x1: x + 60, mouth: CY - h * .62, bottom: CY - 18, z: 714.6, take: t => !t.isFriend && b.busy <= 0, got: t => this.gobble(p, t) });
  },
  canBurp(p, k = 1) { const b = p.can; b.ov = 16; b.boing(-8); S.play('burp', { x: b.x, v: .8 * Math.min(1.2, k), p: .8 / Math.sqrt(k) }); for (let i = 0; i < 6 * k; i++) FX.add({ k: K.puff, x: b.x, y: b.y - b.h * .7, vx: -rnd(60, 260), vy: -rnd(40, 160), dr: 2, s0: 16, s1: 70, life: .7, c: [.80, 1, .74], a: .7, rot: rnd(6), fout: .7 }); },
  // 껍질·막대·빈 접시를 셋 먹으면 배가 빵빵해져서 꺼어억! 친구들이 좋아하는 새 음식 둘이 튀어나와요
  feast(p) {
    const b = p.can; b.busy = 2.2; let n = 0; const go = () => { b.boing(n % 2 ? 7 : -7); b.ez = 1; S.play('tummy', { x: b.x, v: .8, p: .8 + n * .12, gap: 0 }); if (++n < 4) { W.after(.2, go); return; }
      W.after(.25, () => { b.fat = 0; this.canBurp(p, 2.2); W.shake(4); W.emit('blow', b.x, b.y - b.h * .8, -1, .8, null); FX.burst([K.star, K.ball, K.star], b.x, b.y - b.h * .7, 14, { sp: 620, wd: 2, an: -1.9, s: 32, s1: 12, g: 700, life: .9, cs: [[1, .84, .24], [1, .5, .6], [.5, .85, 1]] }); S.play('tada', { x: b.x, v: .6, d: .25 }); V.say(['짠!', '우와!'], { pri: 0 }); const L = p.seats.map(s => s.in).filter(Boolean); for (let i = 0; i < 2; i++) W.after(.1 + i * .22, () => { const f = L.length && pick(L), o = makeFood(f && NAMES.find(n => loves(f, n) && chance(.7)) || pick(NAMES), b.x, b.y - b.h * .6, { lane: 776 }); o.k = .2; o.flyTo(p.X(this.gap(p)), 611, .95, 300, () => { o.boing(-5); }); S.play('spit1', { x: b.x, v: .7 }); }); }); }; go();
  },
  // 뭘 넣어도 냠냠 → 트림. 가끔 새 음식으로 바꿔서 퉤
  gobble(p, t) {
    const b = p.can, food = t.kind === 'food', left = t.kind === 'scrap', C = food ? t.mix ? [t.mc] : t.d.c : [[.8, .9, .8], [1, 1, 1]]; t.hide = true; t.fixed = true; b.busy = 9; S.play('can', { x: b.x, v: .6, p: .75 }); let n = 0; const chew = () => { b.o = .5; b.ov = -7; b.boing(-5); crunch(food ? t.d : JUNK, b.x, .8, .8, n % 2 === 0); FX.burst(K.crumb, b.x, b.y - b.h * .66, 4, { sp: 260, wd: 2.4, s: 13, s1: 8, life: .6, cs: C }); if (++n < (left ? 3 : 5)) W.after(.24, chew); else W.after(.35, () => { S.play('gulp', { x: b.x, v: .9, p: .8 }); b.boing(9); W.after(.55, end); }); }; W.after(.12, chew);
    const end = () => {
      if (left) { W.remove(t); if (++b.fat > 2) { this.feast(p); return; } b.busy = .3; this.canBurp(p, .6); FX.hearts(b.x, b.y - b.h, 3); return; }
      this.canBurp(p); b.busy = .6; const back = !food || chance(.4), fly = o => { o.k = .2; o.lane = 776; o.flyTo(p.X(this.gap(p)), 611, .85, 210, () => { o.boing(-5); }); S.play('spit1', { x: b.x, v: .8 }); }; if (food) W.remove(t);
      if (back) W.after(.16, () => { if (food) { fly(makeFood(pick(NAMES), b.x, b.y - b.h * .6, {})); return; } if (t.dead) return; t.hide = t.fixed = false; t.ins = null; t.x = b.x; t.y = b.y - b.h * .7; t.vx = -rnd(200, 380); t.vy = -rnd(700, 860); t.vr = rnd(-8, 8); t.lane = 778; t.z = 2400; t.sleep = 0; S.play('spit1', { x: b.x, v: .8 }); });
    };
  },
  binTick(p, dt) {
    const b = p.can, t = p.toy || p.hand; let to = 0, lx = 0, ly = 0; b.busy = Math.max(0, b.busy - dt); if (t && b.busy <= 0) { const f = t.isFriend, x = f ? t.s.cx : t.x, y = f ? t.s.cy : t.y - t.h / 2, dx = x - b.x, dy = y - (b.y - b.h * .7), d = Math.hypot(dx, dy); if (d < 700) { lx = clamp(dx / 260, -1, 1); ly = clamp(dy / 260, -1, 1); if (!f) to = clamp(1.3 - d / 210, 0, 1); } }
    b.lx += (lx - b.lx) * Math.min(1, dt * 9); b.ly += (ly - b.ly) * Math.min(1, dt * 9); if (to > .5 && b.to <= .5) S.play('can', { x: b.x, v: .5, p: 1.1 }); b.to = to; b.ov += ((to - b.o) * 260 - b.ov * 16) * dt; b.o = clamp(b.o + b.ov * dt, -.06, 1.15); b.fz += (1 + b.fat * .09 - b.fz) * Math.min(1, dt * 7); b.ez *= Math.exp(-1.6 * dt);
    // 통 앞에서 머뭇거려도 옆방으로 안 넘어가게
    const nr = t && !t.isFriend && Math.abs(t.x - b.x) < 150 && t.y > 500; if (b.cr && (!nr || b.cr !== t)) { b.cr.carry = undefined; b.cr = null; } if (nr) { t.binT = W.t + .15; if (t.carry !== false) { b.cr = t; t.carry = false; } } if ((b.bl -= dt) < -.12) b.bl = rnd(2, 5);
  },
  drawCan(p, R) {
    const b = p.can, T = b.T, k = b.k, w = b.w * (2 - k) * b.fz, h = b.h * k * (.5 + b.fz * .5), x = b.x, y = b.y, o = Math.max(0, b.o); if (!T.ready) return; W.shadow(x, y - 3, w * 1.05, .30); const ry = y - h * .5, a = -o * .5, L = o * h * .20; R.spr(T, x, y, w, h * .5, { ay: 1, uv: [0, .5, 1, 1] });
    if (o > .03) { blob(R, x, ry + 3, w * .43, h * .11, 0, CANIN); blob(R, x, ry + h * .05, w * .24, h * .055, 0, CANTG); R.spr(T, x, y - h * .36, w, h * .15, { ay: 1, uv: [0, .49, 1, .64] }); }
    const cx = x + Math.sin(a) * h * .25 + o * 6, cy = ry - L; R.spr(T, cx, cy, w, h * .52, { ay: 1, uv: [0, 0, 1, .52], rot: a * .7 }); if (b.E.ready) { const s = b.bl < 0 ? .12 : 1; const e = b.ez > .05 ? b.ez : 0; R.spr(b.E, cx + b.lx * 9 + Math.sin(a * .7) * h * .26 + Math.cos(W.t * 15) * 6 * e, cy - h * .28 + b.ly * 6 + Math.sin(W.t * 15) * 5 * e, w * .56, w * .56 * b.E.h / b.E.w * s, { rot: a * .7 }); }
  },

  // ================= 매 장면 =================
  back(p, R) {
    roomBack(p, R); const X = p.X; for (const [a, c, y] of SHELF) { const x0 = X(a), w = c - a; R.grad(x0 + 6, y + 14, w - 12, 24, col(.4, .28, .1, .22), col(.4, .28, .1, 0)); for (const q of [a + 24, c - 24]) FX.icon(K.ball, X(q), y + 15, 26, PEG); R.grad(x0, y - 2, w, 9, col(1, .98, .94), col(1, .95, .88)); R.grad(x0, y + 7, w, 11, col(.95, .83, .72), col(.88, .74, .60)); }
    for (const c of p.cells) if (!c.fr && c.th) FX.icon(K.dot, c.x, c.y, c.th.w * 1.1, SHD, .30, 0, false, .18);
  },
  front(p, R) { wallEdge(R, p.x); },
  glow(p, R) { const n = W.night, d = p.fr; if (n > .1 && d.o > .1) FX.icon(K.dot, d.x, 400, 900, COLD, .16 * n * d.o, 0, true); if (p.heat > .1) FX.icon(K.dot, p.X(SX), PB - 4, 300 + 14 * Math.sin(W.t * 13), BLUE, (.12 + .2 * n) * p.heat, 0, true, .5); },
  update(p, dt) {
    roomUpdate(p, dt); p.hand = p.toy = null; for (const q of W.ptr.values()) { const t = q.thing; if (t && q.mode === 'drag' && t.held) { if (!t.isFriend) p.toy = p.toy || t; if (!p.hand || t.isFriend && !p.hand.isFriend) p.hand = t; } }   // 두 손이면 친구를 든 손이 먼저(냄비·냉장고), 쓰레기통은 물건을 든 손
    if (!p.first && W.friends.length) { p.first = true; p.vis = false; for (let i = 0; i < 2; i++) if (!W.ask) this.people(p, true); p.vis = W.seen(p.x + p.w / 2, p.w / 2); }
    this.fridgeTick(p, dt); this.potTick(p, dt); this.tableTick(p, dt); this.binTick(p, dt); if (W.night > .05) { if (p.fr.o > .05) W.light(p.fr.x + 40, 430, 780, COLD, p.fr.o); if (p.heat > .1) W.light(p.X(SX), PB - 20, 380, BLUE, p.heat * (.85 + .1 * Math.sin(W.t * 13))); }
  },
  on: {
    go(p, n) { if (n.p !== p || p.vis) return; const s = p.def; for (let i = 0; i < 2; i++) s.people(p); if (chance(.45)) s.hideIn(p); },
    spill(p, x, y, c, r) { p.def.spill(p, x, y, c, r); },
    // 앉은 친구가 다 먹고 남긴 것은 접시 사이로 폴짝(쓰레기통이 침을 꿀꺽)
    scrap(p, t, f) { if (!p.seats.some(s => s.in === f)) return; if (!t.held) t.flyTo(p.X(p.def.gap(p)), 611, .55, 110); if (p.can.busy <= 0) W.after(.6, () => { const b = p.can; b.ov = 9; b.boing(5); S.play('can', { x: b.x, v: .18, p: 1.2 }); }); },
    // 불 뿜는 친구가 냄비에 후~ 하면 화르륵 끓고, 얼음 입김이면 불이 꺼지고 꽁꽁
    breath(p, kind, x, y, dx, dy, f, pw) { const s = p.def, c = p.cook, X = p.X(SX); if (Math.abs(x - X) > 165 || y < PT - 60 || y > BB) return; if (kind === 'fire') { s.fire(p, true); p.heat = 1.5; c.en = Math.max(c.en, 6); c.kv += rnd(-1, 1); if (c.L.length && !c.st) c.done += .022 * pw; } else if (!(p.icT > W.t)) { p.icT = W.t + 2.4; s.fire(p, false); c.done = Math.max(0, c.done - .4); s.potFx(p, 'cone'); } },
    // 칸에 있는 음식을 톡하면 식탁의 빈 접시로 폴짝, 접시 음식을 톡하면 바로 먹어요
    foodtap(p, t) {
      if (t.cell && p.cells.includes(t.cell)) { let b = null, bs = -1; for (let i = 0; i < 3; i++) { const v = (p.pl[i].in ? 0 : 2) + (p.seats[i].in ? 1 : 0) + rnd(.5); if (v > bs) { bs = v; b = p.pl[i]; } } t.uncell(); t.hide = false; S.play('whoosh', { x: t.x, v: .4, p: 1.4 }); if (b.in) t.flyTo(p.X(p.def.gap(p)), 611, .8, 170); else t.flyTo(b.px, b.py, .8, 170, o => { if (!b.in) o.put(b); }); return; }
      const i = p.pl.indexOf(t.slot); if (i >= 0 && p.seats[i].in && !t.auto) t.start(p.seats[i].in);
    },
    // 냉장고 앞에서 문이 열리기를 기다리던 것을 도로 집으면 기다림은 없던 일로(놓은 자리에 붙박이지 않게)
    lift(p, t) { if (t.frW) t.frW = t.fixed = false; },
    // 찬 자리에 다른 친구를 놓으면 앉아 있던 친구가 폴짝 비켜 줘요
    drop(p, f) {
      const b = p.can; if (!f.isFriend) { if (f.kind === 'scrap' && f.y > 330 && f.y < TT + TH + 40 && p.pl.some(s => Math.abs(f.x - s.px) < 80)) { f.flyTo(p.X(p.def.gap(p)), 611, .5, 90); return; } if (b.busy <= 0 && Math.hypot(f.x - b.x, f.y - f.h / 2 - (b.y - b.h * .7)) < 150 && p.canB.take(f)) { f.x = b.x; f.y = b.y - b.h * .66 + f.h / 2; return; } const d = p.fr, s = p.def; if (d.o < .5 && s.cool(f) && !f.fixed && Math.abs(f.x - d.x) < 150 && s.atDoor(f.y - f.h / 2)) { s.swing(p, true); f.fixed = f.frW = true; f.boing(5); W.after(.34, () => { if (!f.frW) return; f.frW = f.fixed = false; if (f.slot || f.auto || f.cell) return; f.put(p.frI); }, f); } return; } const y = f.s.cy; if (y < 200 || y > 640) return; for (let i = 0; i < 3; i++) { const s = p.seats[i], o = s.in; if (!o || o === f || Math.abs(f.s.cx - p.X(SEAT[i])) > 104) continue; o.launch((p.X(540) - o.s.cx) / .85, -760, i ? -5 : -3); o.lane = 766; o.say(['깜짝이야, 히히!'], { again: 5 }); } },
    // 셋이 함께 먹으면
    eat(p, f) { const i = p.seats.indexOf(f.slot); if (i < 0) return; f.ateT = W.t; if (p.seats.every(s => s.in && W.t - (s.in.ateT || -99) < 22) && !(p.allT > W.t)) { p.allT = W.t + 120; W.after(1.6, () => { V.say(['다 같이 냠냠! 같이 먹어서 맛있어요!'], { pri: 0, again: 90 }); for (const s of p.seats) if (s.in) { FX.hearts(s.in.s.cx, s.in.s.cy - s.in.h * .3, 4); s.in.laugh(true); } }); } },
  },
  // 심심한 친구가 스스로 하는 장난: 냉장고를 열고 하나 꺼내 먹거나, 냄비를 들여다보며 킁킁(유주가 놀고 있을 때는 안 해요)
  lure(p, f) { if (W.ask || !p.vis || W.idle < 6 || p.lureT > W.t || p.frS.in) return null; if (chance(.55)) { p.lureT = W.t + 45; return { x: p.X(BX + 30), lane: 752, done: f => this.raid(p, f) }; } p.lureT = W.t + 24; return { x: p.X(SX), lane: 742, done: f => this.sniff(p, f) }; },
  raid(p, f) {
    const d = p.fr; if (p.frS.in) return; f.s.squash(-260); f.lookAt = { x: d.x, y: 380 }; d.qu = W.t + 2; this.swing(p, true); f.calm = Math.max(f.calm, W.t + 7); const ok = () => f.mode === 'free' && !f.ptr && !f.air;
    W.after(.8, () => { f.lookAt = null; if (!ok() || !d.open) return; const L = p.cells.filter(c => c.fr && c.th && !c.th.held), c = L.find(c => loves(f, c.n)) || pick(L); if (!c) return; const t = c.th; t.qv = .3; t.uncell(); t.start(f); S.play('grab', { x: c.x, v: .2, p: 1.2 }); }, f);
    W.after(5.6, () => { if (d.open && !p.frS.in && W.idle > 5) { d.qu = W.t + 2; this.swing(p, false); } if (ok() && !f.act) f.walk(this.stand(p, f) || p.X(rnd(500, 600)), null, rnd(735, 762)); }, f);
  },
  sniff(p, f) { const c = p.cook, X = p.X(SX); f.lookAt = { x: X, y: 180 }; f.hop(0, 1.4); W.after(.3, () => { c.spin = chance(.5) ? 6 : -6; c.en = 4; c.kv += 4; S.play('stir', { x: X, v: .2 }); FX.steam(X, MY - 20, 1.1); if (c.L.length) this.fire(p, true); }); let i = 0; const go = () => { if (i++ > 40 || f.ptr || f.mode !== 'free') { f.lookAt = null; return; } tempt(X, MY - 40, 10, 10, p.potB, .55); W.after(.03, go); }; W.after(.4, go); W.after(1.8, () => { if (f.mode === 'free') f.laugh(true); }, f); },
  // 가만히 있을 때 슬쩍 알려 주기(말없이): 냉장고가 달그락, 선반 음식이 폴짝, 냄비가 뽀글
  hint(p, L) {
    const r = rnd(); if (r < .4 && !p.fr.open) { p.fr.jv += 150; S.play('clack', { x: p.fr.x, v: .18 }); this.mist(p.fr.x - BW / 2 + 10, 620, 3); tempt(p.fr.x, 400, 10, 10, p.fr, .15); return; }
    if (r < .75) { const c = p.cells[12 + (rnd(3) | 0)], t = c.th; if (t) { t.boing(8); S.play('tap', { x: c.x, v: .18, p: 1.3 }); FX.sparkle(c.x, c.y - 40, 3, 34); let i = 0; const go = () => { if (t.dead || !t.cell || i++ > 60) return; tempt(t.x, t.y - 40, 10, 10, t, .4); W.after(.03, go); }; go(); const s = pick(p.seats.filter(s => s.in)); if (s) S.play('tummy', { x: s.in.x, v: .2, p: s.in.low }); } return; }
    p.cook.spin = 5; p.cook.kv += 5; S.play('stir', { x: p.X(SX), v: .18 }); FX.steam(p.X(SX), MY - 20, 1); p.lid.hv = 160;
  },
  save(p) { const o = t => t && !t.dead && !(t.gone > 0) ? t.mix ? ['mix', ...t.mix] : [t.name] : 0; return { d: p.fr.to, f: p.fireOn ? 1 : 0, c: p.cook.L.slice(), pl: p.pl.map(s => o(s.in)) }; },
  load(p, d, night) {
    if (night) return; if (d.d) { p.fr.to = p.fr.o = 1; p.fr.open = true; for (const c of p.cells) if (c.fr && c.th) c.th.hide = false; } if (d.f) { p.fireOn = true; p.heat = 1; }
    if (Array.isArray(d.c)) for (const n of d.c) if (FOODS[n]) { p.cook.L.push(n); if (p.cook.fl.length < 6) p.cook.fl.push({ n, a: rnd(6.28), r: rnd(.25, .7), t: 1 }); } this.tone(p); p.cook.col = p.cook.to.slice(); if (Array.isArray(d.pl)) d.pl.forEach((L, i) => { if (!Array.isArray(L) || !p.pl[i]) return; const mix = L.slice(1).filter(n => FOODS[n]); if (L[0] === 'mix' ? !mix.length : !FOODS[L[0]]) return; const t = makeFood(L[0], p.pl[i].px, p.pl[i].py, { mix, lane: 776 }); t.put(p.pl[i]); });
  },
};

// ================= 뚜껑 ================= 평소에는 벽 선반에. 끓으면 날아와 덮고, 덜컹덜컹하다 펑 날아갔다가 제자리로
class Lid extends Thing {
  constructor(p, D) { super({ x: p.X(LX), y: LY, w: 214, h: 129, z: 633, drag: true, carry: false, slop: 6 }); this.p = p; this.D = D; this.tx = W.tex('lid'); this.on = false; this.sat = false; this.hop = 0; this.hv = 0; this.vr = 0; this.jig = 0; this.u = 0; }
  hit(x, y) { return !this.fly && !this.on && Math.abs(x - this.x) < 100 && y > this.y - 126 && y < this.y + 6; }
  tap() { this.hv = 260; this.vr = rnd(-3, 3); S.play('lid', { x: this.x, v: .8 }); }
  // 끌어다 냄비에 덮어도 돼요: 재료가 있으면 금세 부글부글
  dragging(q) { this.x += (q.x - this.x) * .5; this.y += (q.y + 50 - this.y) * .5; this.z = 5000; this.rot = clamp(q.vx * .0004, -.4, .4); this.sat = false; }
  dragEnd() { const p = this.p, c = p.cook; if (Math.abs(this.x - p.X(SX)) < 150 && this.y > LY + 42 && this.y < 480) { if (c.L.length) { this.D.fire(p, true); c.st = 1; c.t = 0; c.push = 0; } else c.guard = 2.5; } }
  blow(k) { this.fly = true; this.sat = false; this.on = false; this.vx = rnd(-50, 110); this.vy = -1350 * Math.sqrt(k); this.vr = rnd(8, 12); this.z = 2300; }
  update(dt) {
    const p = this.p, c = p.cook, X = p.X(LX); this.spring(dt); this.jig = Math.max(0, this.jig - dt); if (this.ptr && this.ptr.mode === 'drag') return; this.hv -= 1900 * dt; this.hop += this.hv * dt; if (this.hop <= 0) { this.hop = 0; if (this.hv < -120) S.play('lid', { x: this.x, v: .4, p: 1.15 }); this.hv = 0; }
    if (this.fly) { this.vy += 2300 * dt; this.x += this.vx * dt; this.y += this.vy * dt; this.rot += this.vr * dt; if (this.vy > 0) { this.x += (X - this.x) * Math.min(1, dt * 5); this.rot = lerp(this.rot, Math.round(this.rot / TAU) * TAU, Math.min(1, dt * 6)); if (this.y > LY) { this.fly = false; this.y = LY; this.rot = 0; this.z = 633; this.hv = 200; this.boing(-7); S.play('pan', { x: this.x, v: .8, p: 1.1 }); FX.ring(this.x, LY, 160); } } return; }
    const on = this.on, tx = on ? p.X(SX) + c.jx : X, ty = on ? PT + 95 : LY, d = Math.hypot(tx - this.x, ty - this.y), k = 1 - Math.exp(-(on ? 15 : 8) * dt); this.x += (tx - this.x) * k; this.y += (ty - this.y) * k; this.vr += -this.rot * 90 * dt; this.vr *= Math.exp(-7 * dt); this.rot += this.vr * dt; if (on) { if (d < 9 && !this.sat) { this.sat = true; this.boing(-8); this.hv = 150; c.kv -= 7; W.shake(2.5); S.play('pan', { x: this.x, v: 1, p: .8 }); S.play('lid', { x: this.x, v: .7, p: .85, d: .03 }); for (const q of [-1, 1]) FX.add({ k: K.puff, x: this.x + q * 96, y: MY + 12, vx: q * rnd(120, 200), vy: -20, dr: 3, s0: 14, s1: 60, life: .5, c: WH, a: .7, fout: .7 }); } this.z = this.sat ? 698 : 2300; } else { this.sat = false; this.z = d > 24 ? 2300 : 633; }
  }
  draw(R) { const t = this.tx, k = this.k, y = this.y - this.hop; if (!t.ready) return; if (!this.on && !this.fly && !this.ptr) FX.icon(K.dot, this.x, LY, 230, SHD, .30, 0, false, .14); R.spr(t, this.x, y - this.h / 2 * k, this.w * (2 - k), this.h * k, { rot: this.rot }); }
}

// ================= 숟가락 ================= 냄비에 꽂혀서 국물과 함께 돌고, 들어서 저으면 소용돌이, 떠서 친구 입에
class Ladle extends Tool {
  constructor(p, D) { super({ art: 'spoon', x: p.X(SX + 40), y: 340, w: 66, h: 179, wt: .1, raise: 30, slop: 5, sndUp: 'wood', hook: { x: 0, y: 0, rot: .2, z: 696 } }); this.p = p; this.D = D; this.tz = true; this.dk = 1; this.dip = true; this.soup = 0; this.sc = [1, 1, 1]; this.mix = null; this.sized = true; this.sh = false; this.fixed = true; this.bx = this.by = this.outT = this.piv = this.px = this.py = 0; }
  hit(x, y) { if (this.p.lid.on && this.dip && !this.held) return false; const c = Math.cos(-this.rot), s = Math.sin(-this.rot), dx = x - this.x, dy = y - this.y + this.h / 2, u = dx * c - dy * s, v = dx * s + dy * c; return Math.abs(u) < 34 && v > -this.h / 2 - 16 && v < (this.dip ? this.h * .16 : this.h / 2 + 10) ? 3 : false; }
  // 숟가락 끝이 무엇에 닿았는지: 접시 셋, 쓰레기통, 식탁, 뚜껑, 냄비, 가스레인지, 냉장고
  what() { const p = this.p, x = this.bx, y = this.by, s = p.pl.findIndex(s => Math.abs(x - s.px) < 72 && y > TT + 4 && y < PY + 42), b = p.can, L = p.lid, X = p.X(SX); return s >= 0 ? s + 1 : Math.abs(x - b.x) < 58 && y > b.y - b.h * .9 && y < b.y ? 4 : Math.abs(x - p.X(TX)) < TW / 2 && y > TT + 4 && y < TT + TH + 40 ? 5 : !L.fly && !L.on && Math.abs(x - L.x) < 100 && y > L.y - 104 && y < L.y ? 6 : Math.abs(x - X) < 122 && y > MY + 70 && y < PB ? 7 : Math.abs(x - X) < 128 && y > PB && y < BB ? 8 : Math.abs(x - p.fr.x) < BW / 2 && y > BT && y < BB && p.fr.o < .3 ? 9 : 0; }
  knock(n, v) { const p = this.p, D = this.D, x = this.bx, y = this.by, s = (k, a, q) => S.play(k, { x, v: a * v, p: q, gap: .05 }); FX.ring(x, y, 70 + 60 * v, WH, .25, .7); FX.add({ k: K.bang, x, y, s0: 14, s1: 44 + 30 * v, life: .16, c: WH, a: .85 }); if (n < 4) { D.dish(p, p.pl[n - 1], v); return; } if (n === 4) { s('can', 1, 1); p.can.boing(6); p.can.ov = 11; p.can.ez = 1; } else if (n === 5) s('tok', 1, .95); else if (n === 6) { s('lid', 1, 1.05); p.lid.hv = 190; p.lid.vr = rnd(-2, 2); } else if (n === 7) { s('pan', 1, 1); p.cook.kv += 5; } else if (n === 8) { s('pan', .8, .62); p.stv.boing(3); } else { s('thud', .9, 1.35); s('cup', .3, .6); p.fr.jv += 130; } D.drum(p); }
  // 국자(둥근 끝)를 (bx,by)에 두려면 몸이 있을 자리
  aim(bx, by, rot) { const d = this.h * .30; P2.x = bx + Math.sin(rot) * d; P2.y = by - Math.cos(rot) * d + this.h / 2; return P2; }
  onLift() { S.play('wood', { x: this.x, v: .4 }); }
  use(q, dt) {
    const p = this.p, c = p.cook, X = p.X(SX), dx = q.x - X, dy = q.y - MY, far = Math.max(Math.abs(dx) / 135, dy < 0 ? -dy / 105 : dy / 190); this.outT = far > 1 ? this.outT + dt : 0;
    // 냄비를 벗어나면 국물을 떠서 나오고, 다시 대면 퐁당
    if (this.dip && (far > 1.4 || this.outT > .14 || p.lid.on)) { this.dip = false; if (c.L.length) { this.soup = 1; this.sc = c.col.slice(); this.mix = c.L.slice(-5); } S.play('splash', { x: X, v: .3, p: 1.5 }); for (let i = 0; i < 4; i++) FX.add({ k: K.drop, x: this.bx + rnd(-10, 10), y: this.by, vy: rnd(0, 60), g: 1100, s0: 13, s1: 8, life: .5, c: c.col.slice(), aim: true }); }
    else if (!this.dip && !p.lid.on && Math.abs(dx) < 84 && dy > -50 && dy < 96) { this.dip = true; this.holdRot = 0; S.play('plop', { x: X, v: .5, p: 1.2 }); c.kv += 3; }
    if (this.dip) { const a = Math.atan2(dy * 1.3, dx), r = Math.min(1, Math.hypot(dx, dy * 1.3) / 84), bx = X + Math.cos(a) * r * RX * .66, by = MY + 26 + Math.sin(a) * r * RY * .55, rot = clamp((bx - X) / RX * .5, -.5, .5), t = this.aim(bx, by, rot), k = 1 - Math.exp(-26 * dt); this.x += (t.x - this.x) * k; this.y += (t.y - this.y) * k; this.rot += (rot - this.rot) * k; this.z = 696; this.D.stir(p, q.x, q.y, q.dx, q.dy); }
    const d = this.h * .30; this.piv = this.dip ? 0 : Math.min(1, this.piv + dt * 8); this.px = this.piv * Math.sin(this.rot) * d; this.py = this.piv * (1 - Math.cos(this.rot)) * d; this.bx = this.x + this.px - Math.sin(this.rot) * d; this.by = this.y - this.h / 2 + this.py + Math.cos(this.rot) * d; if (this.dip) { this.kn = 7; return; }
    const n = this.what(), sp = Math.hypot(this.vx, this.vy); if (n !== this.kn) { this.kn = n; if (n && sp > 130 && W.t - (this.knT || -9) > .11) { this.knT = W.t; this.knock(n, clamp(sp / 900, .45, 1)); } }
    // 입 가까이에서는 자루가 옆으로 누워서 얼굴이 가려지지 않아요
    let g = null, gd = 210; for (const f of W.friends) { if (f.hide || f.glass) continue; const m = mouthOf(f, P1), l = Math.hypot(m.x - this.bx, m.y - this.by); if (l < gd) { gd = l; g = f; } } if (g) { const m = mouthOf(g, P1); if (!this.side) this.side = this.bx < m.x + 10 ? -1 : 1; this.holdRot = this.side * .95 * clamp((210 - gd) / 90, 0, 1); } else { this.side = 0; this.holdRot = 0; }
    if (this.soup < .05) return; const f = tempt(this.bx, this.by, 74, 50, this); if (chance(dt * 1.5)) FX.add({ k: K.drop, x: this.bx, y: this.by + 14, g: 900, s0: 9, s1: 12, life: .6, c: this.sc, aim: true });
    if (f && Math.hypot(this.vx, this.vy) < 700) { this.soup = 0; const m = mouthOf(f, P1), e = feed(f, 'mix', { mix: this.mix, k: .7, c: this.sc, quick: true }); e.chew = .5; e.ct = 0; e.hot = 0; e.last = W.t; smear(f, this.sc, .05); S.play('slurp', { x: m.x, v: .7, p: f.low }); W.emit('spill', m.x, m.y, this.sc, 12); f.s.squash(-220); }
  }
  tick(dt) {
    const p = this.p, c = p.cook, h = this.hook; this.dk += ((this.dip ? 1 : 0) - this.dk) * Math.min(1, dt * (this.dip ? 16 : 45)); if (this.held) return; this.piv = 0; this.px *= .8; this.py *= .8; const a = c.a + .9, X = p.X(SX), rot = Math.cos(a) * .26, t = this.aim(X + Math.cos(a) * RX * .46, MY + 26 + Math.sin(a) * RY * .42, rot); h.x = X + (t.x - X) * c.sz; h.y = PB + (t.y - PB) * c.sz - c.up; h.rot = rot; const d = Math.hypot(h.x - this.x, h.y - this.y); h.z = this.dip || d < 40 ? 696 : 2300; if (!this.dip && d < 60 && !p.lid.on) { this.dip = true; this.soup = 0; S.play('plop', { x: X, v: .4, p: 1.3 }); } if (p.lid.on && p.lid.sat) { this.dip = true; this.soup = 0; } this.homing(dt);
  }
  paint(R) {
    const p = this.p, c = p.cook, cut = lerp(1, .64, this.dk), o = (cut / 2 - .5) * this.h, s = Math.sin(this.rot), q = Math.cos(this.rot), x0 = this.x + this.px, y = this.y - this.h / 2 + this.py; if (this.dip && !this.held && p.lid.on && p.lid.sat) return; if (this.dk > .4) { const d = this.h * .13; blob(R, x0 - s * d, y + q * d, 17, 5.5, 0, WH, .45 * this.dk, 3); } R.spr(this.tx, x0 - s * o, y + q * o, this.w, this.h * cut, { rot: this.rot, uv: [0, 0, 1, cut] }); if (this.dk > .8) { const d = (cut - .5) * this.h; blob(R, x0 - s * d, y + q * d + 2, 20, 5.5, this.rot * .5, c.col, .95, 3); }   // 잠긴 자리는 물이 살짝 덮어요
    if (this.soup > .05 && this.dk < .5) { const d = this.h * .30, x = x0 - s * d, z = y + q * d, C = this.sc; blob(R, x, z + 2, 21, 25, this.rot, tint(C1, C, .8)); blob(R, x, z, 19, 22, this.rot, C); blob(R, x - 6, z - 9, 6, 5, 0, WH, .6, 3); }
  }
}

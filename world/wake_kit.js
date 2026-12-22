// 깨어나는 물건의 성격: 부엌. 엔진과 쓰는 법은 wake.js 맨 위
//  이 방의 물건은 모두 먹보예요. 냉장고는 볼을 부풀렸다 음식을 퐁, 레인지는 띵 하고 과자를 굽고, 솥은 오로로로 가글, 뚜껑은 비행접시.
//  가구 그림은 그물로 나눠 그려서 말랑하게 휘고 부풀어요(Body). 얼굴도 같은 그물을 타서 함께 휘어요.
import { W, Thing, Prop, rnd, pick, chance, clamp, lerp } from './core/world.js';
import { FX, K } from './core/fx.js';
import { S } from './core/sound.js';
import { col } from './core/gl.js';
import { Sky } from './core/sky.js';
import { wakes, say, lip, grin as grin0, dizzy, blink, lipAt as lipAt0, eyeAt as eyeAt0 } from './wake.js';
import { FOODS, NAMES, makeFood, mouthOf, loves } from './foods.js';
import { freeze } from './effects.js';
import { drop, Bubble, bubbleCount } from './items.js';

// 장난 도중에 딴 방에 가거나 눈·입을 다 떼면 얼굴 자리(q.h)가 사라져요. 그 뒤에 남은 웃음·입 자리는 조용히 넘어가요
const alive = q => !!(q.h && !q.h.dead), off0 = q => ({ x: q.t.x, y: q.t.y - (q.t.h || 0) / 2 }), grin = (q, s) => { if (alive(q)) grin0(q, s); }, lipAt = q => alive(q) ? lipAt0(q) : off0(q), eyeAt = q => alive(q) ? eyeAt0(q) : off0(q);
const kit = () => W.P.kit, is = k => t => { const p = W.P.kit; return !!p && t === p[k]; }, TAU = Math.PI * 2, WH = [1, 1, 1], ICE = [.86, .95, 1], HOT = [1, .62, .2], P1 = {};
// 얼굴이 붙을 네모를 가운데 자리와 기울기로 적기
const B = { x: 0, y: 0, w: 0, h: 0, rot: 0 }, mid = (cx, cy, w, h, rot = 0) => { B.x = cx - Math.sin(rot) * h / 2; B.y = cy + Math.cos(rot) * h / 2; B.w = w; B.h = h; B.rot = rot; return B; };

// ================= 말랑한 몸 =================
// 깨어 있는 동안만 붙어 있는 조종 장치. 용수철 여섯(ben 휨, sq 납작, puf 볼, rock 뒤뚱, ox 옆걸음, len 늘어난 길이)과 떨림·훌라·폴짝·빙글(yaw), 그리고 장난 한 토막의 시간표
const M = { x: 0, y: 0 }, JT = new Float32Array(24), JB = new Float32Array(24), SPR = { ben: [170, 5.5], sq: [420, 10], puf: [260, 13], rock: [320, 11], ox: [150, 11], len: [150, 6] };
class Body extends Thing {
  constructor(q) {
    super({ ghost: true, w: 1, h: 1, z: 2400 }); this.q = q; this.t = q.t; this.b = q.b; this.cue = []; this.T = this.sec = this.lock = this.hul = this.jit = this.side = this.oy = this.oyV = this.yaw = this.st = this.stT = this.s0 = this.gx = 0; this.f = this.end = this.paint = this.warp = null; this.back = false;
    for (const k in SPR) this[k] = this[k + 'V'] = this[k + 'T'] = 0; this.at0(); if (this.b.on) this.b.on(this);
  }
  at0() { const g = this.b.box ? this.b.box(this.t) : this.t; this.x = g.x; this.y = g.y; this.W = Math.abs(g.w); this.H = Math.abs(g.h); return g; }
  // ---- 장난 한 토막 ---- sec초 동안 매 장면 f(0~1, 초, dt). 끝나거나 다음 장난에 밀리면 end가 꼭 불려요
  play(sec, f, end) { this.stop(); this.T = 0; this.sec = sec; this.f = f || null; this.end = end || null; return this; }
  when(s, fn) { this.cue.push({ s, fn }); this.cue.sort((a, b) => a.s - b.s); return this; }
  stop() { const e = this.end; this.sec = 0; this.f = this.end = this.paint = this.warp = null; this.cue.length = 0; this.benT = this.sqT = this.pufT = this.rockT = this.oxT = this.lenT = this.yaw = this.stT = 0; if (e) e(); }
  hop(v) { this.oyV = -v; }
  get calm() { return !this.sec && Math.abs(this.ben) + Math.abs(this.sq) + Math.abs(this.puf) + Math.abs(this.rock) < .004 && Math.abs(this.ox) + Math.abs(this.len) < .4 && this.oy === 0 && this.jit < .02 && this.hul < .003 && Math.abs(this.sqV) + Math.abs(this.benV) + Math.abs(this.rockV) < .05; }
  update(dt) {
    const q = this.q; this.at0(); for (const k in SPR) { const [a, c] = SPR[k], v = k + 'V'; this[v] += (this[k + 'T'] - this[k]) * a * dt; this[v] *= Math.exp(-c * dt); this[k] += this[v] * dt; } this.sq = clamp(this.sq, -.5, .6); this.ben = clamp(this.ben, -.5, .5); this.jit *= Math.exp(-7 * dt); this.hul *= Math.exp(-5 * dt);
    if (this.oyV < 0 || this.oy < 0) { this.oyV += 2300 * dt; this.oy += this.oyV * dt; if (this.oy >= 0) { const v = this.oyV; this.oy = this.oyV = 0; this.sqV += Math.min(5, v * .007); if (this.b.land) this.b.land(this, v); } }
    if (this.sec) { if (this.t.ptr && this.t.ptr.mode === 'drag' || this.t.held || !q.h) this.stop(); else { this.T += dt; while (this.cue.length && this.cue[0].s <= this.T) this.cue.shift().fn(this); if (this.f) this.f(Math.min(1, this.T / this.sec), this.T, dt); if (this.sec && this.T >= this.sec) this.stop(); } }
    if (this.st !== this.stT) this.st += clamp(this.stT - this.st, -dt * 2.9, dt * 2.9);
    // 빙글 돌아 뒤통수가 보이는 동안은 얼굴을 숨겨요
    const k = this.yaw && !this.b.both && Math.cos(this.yaw) < .15; if (k !== this.back) { this.back = k; if (q.on) for (const e of [q.e, q.m]) if (e) e.hide = k; }
    if (q.lip && q.m && (q.m.eat || q.m.slot1 && q.m.slot1.hot > .2)) { W.remove(q.lip); q.lip = null; }   // 음식이 다가오면 입 그림은 비켜요
    if (this.b.tick) this.b.tick(this, dt); if (!q.on && this.calm && !this.busy && !this.st) W.remove(this);
  }
  free() { this.stop(); if (this.b.off) this.b.off(this); if (this.q.bd === this) this.q.bd = null; }
  draw(R) { if (this.paint) this.paint(R); }
  // 그림 속 (u,v)가 얼마나 비켜 서는지 → M
  at(u, v) {
    const H = Math.max(0, 1 - v), a = u - .5, w = this.W, h = this.H, r = Math.sqrt(H), f = 1.5 * this.ben * r, b = Math.sin(Math.PI * clamp(v, 0, 1)), k = Math.sin(this.rock);
    M.x = h * this.ben * H * r + a * w * (Math.cos(f) - 1 + this.sq * .7 + this.puf * .34 * Math.pow(b, .6) * (1 + this.side * Math.sign(a))) + w * (this.hul * Math.sin(v * 5 - W.t * 11) * r + this.jit * .016 * Math.sin(W.t * 78)) + h * H * k; if (this.yaw) M.x = (a * w + M.x) * Math.cos(this.yaw) - a * w; M.x += this.ox;
    M.y = h * H * (this.sq + this.ben * this.ben * .6) + a * w * (Math.sin(f) + k) - Math.abs(k) * w * .42 + this.oy; if (this.warp) this.warp(u, v);
  }
}
const body = q => q.bd && !q.bd.dead ? q.bd : (q.bd = W.add(new Body(q), kit()));
// 얼굴 조각은 붙은 물건만 보고 숨을지를 매 장면 새로 정해요. 그러면 빙글(뒤통수)의 숨기기가 바로 풀려서, 여기서 지켜 줘요(까꿍과 바뀐 입은 엔진이 맡아요)
function veil(q) {
  const e = q.e, m = q.m; if (e) { const f = e.follow; let own = false; e.follow = k => { const by = q.e === e && e.hide && !own; f.call(e, k); own = e.hide; if (by) { e.hide = true; own = false; } }; }
  if (m) { const f = m.follow; m.follow = k => { f.call(m, k); if (q.m === m && q.e && q.e.hide) m.hide = true; }; }
}
// 깨어나면 몸을 붙이고, 얼굴이 받은 통통·기울기는 진짜 물건에 옮겨 줘요. 얼굴은 늘 물건 그대로 따라다니고, 물건이 안 보이면(쓰레기통 속, 덮은 솥 속) 함께 숨어요
W.on('woke', t => {
  const q = t.wk, b = q && q.b; if (!b || !b.kit) return; const d = body(q), h = q.h; if (b.box) h.update = function (dt) { const kv = this.kv, vr = this.vr; this.kv = this.vr = 0; this.k = 1; this.put(); this.rot = B.rot || 0; this.flip = !!t.flip; if ((this.hide = !b.ok(t)) && q.lip) { W.remove(q.lip); q.lip = null; } b.move ? b.move(d, kv, vr, dt) : 0; };
  if (b.soft) h.cling = (u, v, o) => { if (b.cling && b.cling(u, v, o)) return; d.at(u, v); o.x += M.x; o.y += M.y; }; if (b.tool) for (const e of [q.e, q.m]) if (e) e.hit = () => false; veil(q); if (b.up) b.up(d);
});
// 다 먹고 맛 반응까지 끝나면 그 물건다운 답례
W.on('fed', (t, n) => { const q = t.wk; if (q && q.b.fed && q.b.kit) W.after(2.3, () => { if (q.on && !q.slp) q.b.fed(body(q), FOODS[n] ? n : pick(kit().day)); }, q.h); });
// 이 방 물건 적기. acts는 [한창때 초, 장난(몸 d, q, 물건 t, 손가락 p)]. 한창일 때 또 누르면 까르르 웃고, 못 보여 준 장난은 주머니에 도로 넣어요
const mine = (who, o) => wakes(who, { kit: 1, same: 2, ...o, ok: t => !t.hide && (!o.ok || o.ok(t)), acts: o.acts.map(([sec, f]) => { const g = (t, q, p) => { const d = body(q); if (d.lock > W.t) { q.bag.unshift(g); d.sqV += 1.5; grin(q, .5); return; } if (f(d, q, t, p) === false) return false; d.lock = W.t + sec; }; return g; }) });

// 그림을 그물로 나눠 그리기. g 물건 네모, (v0~v1) 물건 속 높이, (b0~b1) 그림 속 높이
function net(A, i, g, d, u, v) { d.at(u, v); const k = g.k || 1, r = g.rot || 0, c = Math.cos(r), n = Math.sin(r), X = (u - .5) * g.w * (2 - k), Y = (v - 1) * g.h * k; A[i * 2] = g.x + X * c - Y * n + M.x; A[i * 2 + 1] = g.y + X * n + Y * c + M.y; }
function mesh(R, tx, g, d, v0 = 0, v1 = 1, b0 = v0, b1 = v1, m = 8) { if (!tx.ready) return; for (let j = 0; j < m; j++) { const a = j / m, b = (j + 1) / m; for (let i = 0; i < 9; i++) { net(JT, i, g, d, i / 8, lerp(v0, v1, a)); net(JB, i, g, d, i / 8, lerp(v0, v1, b)); } R.strip(tx, JT, JB, 9, 0xffffffff, 0xffffffff, 0, 1, lerp(b0, b1, a), lerp(b0, b1, b)); } }

// ================= 함께 쓰는 것 =================
const hush = x => W.night > .5 || W.friends.some(f => f.mode === 'sleep' && Math.abs(f.s.cx - x) < 900) ? .4 : 1;   // 밤이거나 자는 친구 곁이면 조용히
const snd = (d, n, v = .5, p = 1, x = d.x) => S.play(n, { x, v: Math.min(.6, v) * hush(x), p, gap: .04 }), voc = (d, n, v = .5, p = 1) => { if (d.q.h) say(d.q, n, Math.min(.6, v) * hush(d.x), p); };
// 가까운 친구들(가까운 차례로). 손에 들렸거나 자거나 숨은 친구는 빼고
const pals = (x, r = 600, n = 9) => W.friends.filter(f => !f.hide && !f.glass && !f.ptr && !f.inBub && (f.mode === 'free' || f.mode === 'slot') && Math.abs(f.s.cx - x) < r && W.seen(f.s.cx, -20)).sort((a, b) => Math.abs(a.s.cx - x) - Math.abs(b.s.cx - x)).slice(0, n);
const hum = (d, n, v, p) => S.keep('kit' + n, n, v * hush(d.x), p, d.x);   // 이어지는 소리(바람·칙칙폭폭): 매 장면 부르고, 안 부르면 저절로 잦아들어요
const jump = (f, v = 330) => { f.shut = .22; if (f.slot) { f.s.push(0, -v); f.s.squash(-240); } else f.hop(0, v / 300); };
const look = (f, o, sec) => { f.lookAt = o; W.after(sec, () => { if (f.lookAt === o) f.lookAt = null; }, f); };
// 돌아다니는 음식 수(칸에 든 것과 열매는 빼고). 많으면 더 안 내놔요
const loose = () => { let n = 0; for (const t of W.things) if (t.kind === 'food' && !t.cell && !(t.gone > 0)) n++; return n; };
// 음식을 식탁 빈자리로, 또는 친구 입으로 휙(날아가다 창가 화분에 심기지 않게 potT)
const toTable = (t, T = .95, h = 260) => { t.potT = W.t + T + 2; t.flyTo(kit().X(kit().def.gap(kit())), 611, T, h, o => { o.boing(-5); S.play('cup', { x: o.x, v: .3 * hush(o.x) }); }); };
const toMouth = (t, f, T = .8, h = 200) => { const m = mouthOf(f, P1); t.potT = W.t + T + 2; t.flyTo(m.x, m.y + t.h * .4, T, h, o => { if (!f.hide && f.mode !== 'held' && f.mode !== 'sleep') o.start(f); }); };
const puffs = (x, y, vx, vy, n = 6, s = 1, c = WH, a = .8) => { for (let i = 0; i < n; i++) FX.add({ k: K.puff, x: x + rnd(-10, 10), y: y + rnd(-8, 8), vx: vx * rnd(.4, 1.1), vy: vy * rnd(.4, 1.1) + rnd(-30, 30), dr: 2.2, s0: 18 * s, s1: rnd(60, 110) * s, life: rnd(.6, 1), c, a, fout: .7, rot: rnd(6) }); };

// ================= 냉장고 ================= 문이 얼굴. 닫혀 있을 때 톡하면 한바탕 하고 문이 열리고, 열려 있을 때 톡하면 닫히고 나서 한바탕
const FR = () => kit().fr, hold = () => { const r = FR(); if (!kit().door.grab) r.to = r.o = r.ov = 0; }, swing = on => kit().def.swing(kit(), on), shut = d => { W.after(0, hold, d); };
// 꺼내 줄 음식 한 칸: 앉은 친구가 좋아하는 것을 먼저
const cellOf = () => { const p = kit(), L = p.cells.filter(c => c.fr && c.th && !c.th.held && !c.th.ptr && c.th.left === 1), A = p.seats.map(s => s.in).filter(Boolean); return chance(.6) && L.find(c => A.some(f => loves(f, c.n))) || L[rnd(L.length) | 0]; };
const cold = (f, d) => { for (let i = 0; i < 7; i++) f.skin.put('snow', rnd(.2, .8), rnd(.03, .3), rnd(.06, .11), .75); f.s.wobble(d * 320); f.shut = .5; f.say(['으악, 차가워!', '깜짝이야, 히히!'], { again: 8 }); };
const spit = (d, n) => {
  // 볼이 빵빵 → 퐁! 입에서 진짜 음식이 튀어나와 식탁으로
  const q = d.q, c = n ? null : cellOf(); if (loose() > 4 || !n && !c) return false; shut(d); lip(q, 'mo_kiss', .62, .8); snd(d, 'stretch', .35, .9);
  d.play(n ? 1.5 : 1.25, (k, T) => { if (T < 1.05) hold(); d.pufT = T < .6 ? Math.min(1, T * 2.4) : 0; if (T < .6) d.jit = .35 + T; }).when(.6, () => { const m = lipAt(q); lip(q, 'mo_o', .45, 1); d.pufV = -9; d.sqV = -3; snd(d, 'spit', .6, .9); FX.ring(m.x, m.y, 220, WH, .35, .8); puffs(m.x, m.y, 330, -60, 5, .8, ICE); const go = (o, y) => { o.k = .2; o.x = m.x; o.y = m.y + 40; toTable(o, .95, y); }; if (n) { for (let i = 0; i < 2; i++) W.after(i * .24, () => go(makeFood(n, m.x, m.y, { lane: 776 }), 150 + i * 60)); return; } const o = c.th; o.uncell(); o.hide = false; go(o, 170); });
  if (!n) d.when(1.05, () => swing(true)); d.when(.95, () => { voc(d, 'giggle', .4); grin(q, .6); });
};
const FRIDGE = [
  [1, d => FR().o < .1 ? spit(d) : chew(d)],
  // 부르르르… 에취! 문이 벌컥 열리며 얼음이 우수수, 얼음에 갇힌 음식이 바닥으로 미끄러져요 / 닫히면 옆 친구에게 쪽
  [.8, d => {
    const q = d.q; if (FR().o > .1) return peck(d); shut(d); voc(d, 'ah', .4); lip(q, 'mo_o', .55, .6); snd(d, 'shake', .4, 1.2);
    d.play(1.6, (k, T) => { if (T < .62) { hold(); d.jit = 1.1; d.benT = -.10; } else d.benT = T < .8 ? .16 : 0; }).when(.62, () => {
      const r = FR(), m = lipAt(q); voc(d, 'sneeze', .55); snd(d, 'icecrack', .4, 1.2); r.to = 1; r.ov = 11; r.jv = 220; FX.burst(K.snow, m.x, m.y, 18, { sp: 780, an: -.25, wd: 1.1, s: 34, s1: 16, g: 520, life: 1.3 }); FX.burst(K.tri, m.x, m.y, 10, { sp: 620, an: -.2, wd: 1.2, s: 20, s1: 12, g: 1100, life: .9, cs: [ICE, WH, [.66, .86, 1]] }); puffs(m.x, m.y, 620, 20, 9, 1.4, ICE);
      const c = loose() < 5 && cellOf(); if (c) { const o = c.th; o.uncell(); o.hide = false; o.x = m.x + 30; o.y = m.y + 40; o.vx = rnd(420, 620); o.vy = -260; o.lane = 752; o.on = false; o.sleep = 0; freeze(o); } for (const f of pals(d.x, 620, 2)) W.after(.12, () => cold(f, 1), f);
    });
  }],
  // 문을 입처럼 달싹달싹 냠냠냠, 부스러기를 흘리고 활짝 / 열려 있으면 안의 음식들이 도레미 폴짝폴짝
  [.9, d => {
    if (FR().o > .1) return choir(d); d.play(1.5, (k, T) => { const r = FR(); if (T > 1.05) return; r.to = 1; r.ov = 0; r.o = .02 + .46 * Math.abs(Math.sin(T * Math.PI / .35)); }); lip(d.q, 'mo_teeth', 1.25, 1.05); const x = d.x - 150;
    for (let i = 1; i < 4; i++) d.when(i * .35, () => { const r = FR(); blink(d.q, .15); snd(d, 'munch', .55, .8 + i * .08); snd(d, 'clack', .4, .8); r.jv = (i % 2 ? 1 : -1) * 150; FX.crumbs(x, 420, 9, FOODS[pick(kit().day)].c[0], { sp: 380, an: -2.4, wd: 1.6, s: 16, s1: 10 }); if (i === 3) { r.ov = 7; voc(d, 'burp', .5, .9); kit().def.mist(d.x, 460, 6); } });
  }],
  // 엉덩이를 살랑살랑 훌라춤 / 딸꾹딸꾹 튀어오르기
  [1, d => {
    if (FR().o > .1) return hiccups(d); shut(d); d.play(1.5, (k, T) => { if (T < 1.15) { hold(); d.hul = .11 * Math.min(1, T * 5); d.oxT = Math.sin(T * 11) * 14; } else d.oxT = 0; }); for (let i = 0; i < 6; i++) d.when(i * .2, () => { snd(d, i % 2 ? 'clack' : 'tok', .4, i % 2 ? 1.3 : .8); FX.notes(d.x + (i % 2 ? 150 : -150), 210, 1); for (const f of pals(d.x, 1100, 3)) f.s.wobble(i % 2 ? 190 : -190); });
    d.when(.1, () => voc(d, 'hum', .4)).when(1.15, () => { swing(true); voc(d, 'giggle', .4); });
  }],
];
// 닫힌 문 안에서 양쪽 볼을 번갈아 불룩불룩 → 꿀꺽 → 꺼억 하고 찬 김
function chew(d) { const q = d.q; d.play(2.1, (k, T) => { d.pufT = T > .5 && T < 1.3 ? .75 : 0; d.side = Math.sin((T - .5) * TAU / .4); }, () => { d.side = 0; }); for (let i = 0; i < 4; i++) d.when(.5 + i * .2, () => { snd(d, 'munch', .5, .85 + (i % 2) * .15); d.sqV += 1; }); d.when(.5, () => { lip(q, 'mo_kiss', .8, .62); grin(q, .8); }).when(1.32, () => { snd(d, 'gulp', .6, .75); d.sqV = 4; }).when(1.7, () => { const m = lipAt(q); lip(q, 'mo_o', .4, .9); voc(d, 'burp', .6); d.sqV = -4; d.benV = 1; puffs(m.x, m.y, 420, -90, 9, 1.3, ICE); for (const f of pals(d.x, 560, 2)) { f.blown(1, 1, .05); f.laugh(); } }); }
// 옆 친구 쪽으로 몸을 숙여 쪽
function peck(d) { const q = d.q, f = pals(d.x, 900, 1)[0]; d.play(1.7, (k, T) => { d.benT = T > .45 && T < 1.15 ? .27 : 0; }); d.when(.55, () => { snd(d, 'stretch', .25, 1.2); if (f) look(f, eyeAt(q), 1.2); }).when(.8, () => lip(q, 'mo_kiss', .5, .9)).when(.95, () => { const m = lipAt(q); voc(d, 'kiss', .6); d.sqV = 2; for (let i = 0; i < 6; i++) FX.add({ k: K.heart, x: m.x, y: m.y, vx: f ? (f.s.cx - m.x) / 1.1 + rnd(-60, 60) : rnd(80, 240), vy: f ? (f.s.cy - f.h * .2 - m.y) / 1.1 - 60 : -120, s0: 26, s1: rnd(48, 84), life: 1.1, c: [1, rnd(.35, .6), .62], fout: .4, vr: rnd(-2, 2) }); if (f) W.after(.9, () => f.love(true), f); }); }
// 딸꾹! 할 때마다 통째로 튀어올라요
function hiccups(d) { const q = d.q; d.play(2.1); for (let i = 0; i < 3; i++) d.when(.5 + i * .48, () => { lip(q, 'mo_o', .2, .55); blink(q, .12); d.hop(330 + i * 60); d.sqV = -4; voc(d, 'ah', .4, 1.5 + i * .12); snd(d, 'clack', .4, 1.2); for (const c of kit().cells) if (!c.fr && c.th) c.th.boing(5); }); }
// 문이 열린 채로 안의 음식들이 한 칸씩 도레미 폴짝, 다 뛰면 문이 닫혀요
const UP = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19], note = (d, n, v = .15, x = d.x) => { S.tone(262 * Math.pow(2, n / 12), { v: v * hush(x), len: .45, bus: 'band', rev: .2, parts: [[1, 1, 'triangle'], [2, .16, 'sine']] }); };
function choir(d) {
  const p = kit(), L = p.cells.filter(c => c.fr && c.th && !c.th.held); W.after(0, () => { const r = FR(); r.to = 1; r.ov = 0; }, d); d.play(1.5, (k, T) => { if (T < 1.1 && !p.door.grab) FR().to = 1; for (let i = 0; i < L.length; i++) { const t = L[i].th; if (t && t.cell && !t.held) { const u = clamp((T - i * .085) / .3, 0, 1); t.y = L[i].y - Math.sin(u * Math.PI) * 34; t.rot = Math.sin(u * TAU) * .25; } } }, () => { for (const c of L) if (c.th && c.th.cell) { c.th.y = c.y; c.th.rot = 0; } });
  L.forEach((c, i) => d.when(i * .085, () => { note(d, UP[i], .14, c.x); if (c.th) c.th.kv += 4; if (i % 2 === 0) FX.notes(c.x, c.y - 60, 1); })); d.when(1.12, () => swing(false));
}
mine(is('door'), {
  box: () => { const r = FR(); B.x = r.x + r.jx * .4; B.y = r.y; B.w = r.w; B.h = r.h; B.rot = r.jx * .0011; return B; }, ok: () => FR().o < .8, at: [.58, .27], w: .42, my: .5, mw: .62, same: 0, soft: 1, acts: FRIDGE, taste: { ice: t => FRIDGE[1][1](body(t.wk)) },
  move: (d, kv, vr) => { d.sqV -= kv * .22; d.benV += vr * 2; },
  // 열리는 문을 따라 얼굴도 그대로 돌아가요(앞으로 나온 만큼 커지면서)
  cling: (u, v, o) => { const r = FR(); if (r.o < .004) return false; const a = r.o * 1.68, x = r.x + r.jx * .4, h = x + r.w / 2 - 4, t = (1 - u) * (r.w - 8), k = 1 + t * Math.sin(a) * .00044; o.x = r.x - 20 + (h - t * Math.cos(a) - r.x + 20) * k; o.y = 420 + (r.y - (1 - v) * r.h - 420) * k; return true; },
  on: d => { const p = kit(), r = p.fr, D = p.door, a = r.draw, b = D.draw, soft = () => r.o < .004 && !d.calm; d.un = () => { r.draw = a; D.draw = b; }; r.draw = R => { if (!soft()) { a(R); return; } W.shadow(r.x + d.ox, r.y - 4, r.w * 1.02, .32, 50); mesh(R, r.T, d.at0(), d); }; D.draw = R => soft() ? mesh(R, D.T, d.at0(), d, 0, .952) : b(R); },
  off: d => d.un(), up: d => shut(d), land: (d, v) => { snd(d, 'thud', .45, .9); W.shake(3); FX.dust(d.x - 120, 704, 1); FX.dust(d.x + 120, 704, 1); },
  fed: (d, n) => { if (FR().o < .1) spit(d, n); },   // 하나 주면 둘이 되어 나와요
});

// ================= 가스레인지 ================= 오븐 창 안에 얼굴이 살아요. 톡하면 원래대로 불도 켜지고 꺼져요
const BAKE = { corn: 'popcorn', popcorn: 'corn', rice: 'tteok', tteok: 'rice', milk: 'cheese', cheese: 'cake', honey: 'cookie', cotton: 'lolly', cone: 'cake', melon: 'jelly' }, win = d => { d.at(.5, .667); return { x: d.x + M.x, y: d.y - d.H * .333 + M.y }; };
// 똑딱똑딱… 띵! 갓 구운 과자가 입에서 퐁
const oven = (d, n) => {
  if (loose() > 4) return false; const q = d.q; d.play(1.9, (k, T) => { d.glow = T < .95 ? T : Math.max(0, d.glow - .06); if (T < .92) { d.jit = .2 + T * .5; d.sqT = Math.sin(T * 20) * .025; } }, () => { d.glow = 0; }); d.paint = R => { const m = win(d); FX.icon(K.glow, m.x, m.y, 230 + d.glow * 170, HOT, .75 * d.glow, 0, true); };
  for (let i = 0; i < 6; i++) d.when(.02 + i * .15, () => snd(d, 'clack', .34, i % 2 ? 1.25 : 1.5)); d.when(.05, () => lip(q, 'mo_kiss', .85, .6)).when(.95, () => {
    const m = win(d), o = makeFood(n || (chance(.55) ? 'cookie' : pick(['cake', 'goguma', 'corn', 'tteok'])), m.x, m.y + 30, { lane: 776 }), f = pals(d.x, 760, 3).find(f => f.slot && !f.eff.get('meal')); snd(d, 'ding', .6); lip(q, 'mo_o', .5, 1); d.sqV = -5; o.k = .2; if (f && chance(.5)) toMouth(o, f, .85, 190); else toTable(o, .95, 210); FX.ring(m.x, m.y, 260, [1, .85, .5], .4, .9); FX.stars(m.x, m.y, 7); puffs(m.x, m.y, 60, -210, 6, 1, WH, .6);
  }).when(1.25, () => { grin(q, .7); voc(d, 'giggle', .4); });
};
// 머리에서 불꽃 머리카락이 삐죽! 후~ 불어서 꺼요
const hair = d => {
  const q = d.q, C = [HOT, [1, .82, .3], [1, .95, .7]]; let g = 0, w = 0; d.play(2, (k, T) => { g = T < 1.15 ? Math.min(1, T * 4) : Math.max(0, 1 - (T - 1.15) * 6); w = T > 1.05 ? 1 : 0; d.benT = T < 1.1 ? Math.sin(T * 9) * .05 : 0; if (T < 1.1) kit().heat = 1.7; });
  d.paint = R => { for (const s of [-1, 1]) for (let j = 0; j < 3; j++) { d.at(.5 + s * .40, .05); const u = j - 1, z = (j === 1 ? 176 : 124) * g * (1 + .16 * Math.sin(W.t * 19 + j * 2 + s)), x = d.x + s * d.W * .45 + M.x + u * 30, y = d.y - d.H * .97 + M.y; for (let i = 0; i < 3; i++) FX.icon(K.flame, x + w * 26 * s, y - z * (.40 - i * .09), z * (1 - i * .27), C[i], .95, s * .28 + u * .3 + w * s * .5); } };
  snd(d, 'poof', .5, .9); snd(d, 'fire', .3, 1.3); d.when(.1, () => { lip(q, 'mo_o', .5, .6); for (const f of pals(d.x, 700, 2)) { look(f, { x: d.x, y: 400 }, 1.6); f.gape(.6, 1.7); } }).when(1.05, () => { lip(q, 'mo_kiss', .5, .7); snd(d, 'blow', .5, 1.1); }).when(1.2, () => { snd(d, 'poof', .35, 1.3); for (const s of [-1, 1]) puffs(d.x + s * 104, d.y - d.H, s * 90, -190, 5, .8, [.86, .86, .9], .7); }).when(1.5, () => { grin(q, .6); voc(d, 'giggle', .4); });
};
// 칙칙폭폭: 양옆으로 김을 뿜으며 기차처럼 들썩들썩, 끝에 뿌우
const train = d => { d.play(2.3, (k, T) => { d.oxT = T < 1.9 ? Math.sin(T * 5) * 22 : 0; if (T < 1.75) hum(d, 'chug', .5, 1.25); }); for (let i = 0; i < 7; i++) d.when(i * .26, () => { const s = i % 2 ? 1 : -1; d.sqV = i % 2 ? -3.4 : 3.4; d.rockV = s * .7; snd(d, 'poof', .22, 1.5 + i * .05); puffs(d.x + s * 118, d.y - d.H * .86, s * 330, -90, 4, 1); for (const f of pals(d.x, 1000, 3)) f.s.squash(i % 2 ? 190 : -190); }); d.when(1.86, () => { lip(d.q, 'mo_o', .5, .9); d.sqV = -6; snd(d, 'toot', .4, 1.15); puffs(d.x - 60, d.y - d.H, -80, -380, 5, 1.3); puffs(d.x + 60, d.y - d.H, 80, -380, 5, 1.3); }); };
// 쿵쿵 발을 구르다가 폴짝! 부엌이 들썩하고 모두 튀어올라요
const stomp = d => { d.play(1.9); for (let i = 0; i < 5; i++) d.when(i * .19, () => { const s = i % 2 ? 1 : -1; d.rockT = s * .085; snd(d, 'pan', .38, .72 + (i % 2) * .1); FX.dust(d.x - s * 96, 704, .7); kit().cook.kv += 3; }); d.when(.95, () => { d.rockT = 0; d.sqV = 6; }).when(1.12, () => { d.hop(520); d.sqV = -5; voc(d, 'ah', .4, 1.3); }); };
// 솥과, 솥에 꽂힌 국자와 덮인 뚜껑은 한 덩어리로 움직여요. 국자는 천천히 따라오는 성질이라 여기서 바로 맞춰 줘요
const ride = (d, dt) => {
  const p = kit(), c = p.cook, s = p.spoon, L = p.lid, X = p.X(540), sq = (1 - c.k) * 150 * c.sz; if (L.on && L.sat) { L.y = 345.5 - c.up + sq; L.x += (X + c.jx - L.x) * .45; }
  d.sp = s.dip && !s.held && !s.hide && !L.on ? Math.min(1, (d.sp || 0) + dt * 7) : 0; if (!d.sp) return;
  const a = c.a + .9, m = s.aim(X + Math.cos(a) * 42.8, 323 + Math.sin(a) * 14.3, Math.cos(a) * .26); s.x += (m.x - s.x) * d.sp; s.y += (m.y - s.y) * d.sp; s.px = ((m.x - X) * (c.sz - 1) + c.jx) * d.sp; s.py = ((m.y - 440) * (c.sz - 1) - c.up + sq) * d.sp;
};
mine(is('stv'), {
  at: [.5, .635], w: .39, mouth: 'mouth', my: .43, mw: .5, same: 1, no: ['toot', 'dizzy', 'peek'], soft: 1, acts: [[1.1, d => oven(d)], [1, hair], [1, train], [1.2, stomp]], taste: { fire: t => hair(body(t.wk)) },
  on: d => { const t = d.t; d.glow = 0; t.cling = (u, v, o) => { d.at(u, v); o.x += M.x; o.y += M.y; }; t.draw = R => { if (d.calm) { Prop.prototype.draw.call(t, R); return; } W.shadow(t.x + d.ox, t.y - 2, t.w * .95, .26); mesh(R, t.tx, t, d); };
    // 가스 불꽃도 레인지 윗면에 붙어 다녀요(화면 네모를 그만큼 옮겨 놓고 그리기)
    const D = kit().def, f = d.fl0 = D.flames; d.fdx = d.fdy = 0; D.flames = function (p, R, back) { const x = d.fdx, y = d.fdy, V = R.view; if (p.heat < .02 || Math.abs(x) + Math.abs(y) < .5) { f.call(this, p, R, back); return; } R.flush(); V[0] -= x; V[1] -= y; f.call(this, p, R, back); R.flush(); V[0] += x; V[1] += y; };
  }, off: d => { delete d.t.draw; delete d.t.cling; kit().def.flames = d.fl0; },
  // 위에 얹힌 솥도 같이 들썩. 납작해지면 솥도 내려앉아요(kit.js는 떠오를 때만 솥을 옮겨서, 크기를 아주 조금 건드려 옮기게 해요)
  tick: (d, dt) => { const t = d.t, c = kit().cook, z = 1 - (t.k || 1); d.fdx = d.fdy = 0; if (d.calm && Math.abs(z) < .002) return; d.at(.5, .04); const y = d.fdy = M.y + z * t.h * .96; d.fdx = M.x; if (!c.fx) { c.up = -y; c.upv = 0; if (y > .3 && Math.abs(c.sz - 1) < .0032) c.sz = 1.0032; } if (Math.abs(M.x) > .5) c.jx = M.x; ride(d, dt); },
  land: (d, v) => { snd(d, 'thud', .55, .8); snd(d, 'pan', .5, .8); W.shake(5); FX.dust(d.x - 90, 704, 1.4); FX.dust(d.x + 90, 704, 1.4); const p = kit(); p.cook.kv -= 8; if (!p.lid.on && !p.lid.fly) p.lid.hv = 300; for (const f of pals(d.x, 1200)) W.after(Math.abs(f.s.cx - d.x) / 2600, () => jump(f, 420), f); for (const t of W.things) if (t.kind === 'food' && t.on && !t.held && !t.slot && !t.cell) { t.vy = -330; t.on = false; t.sleep = 0; } for (const s of p.pl) s.hv = 330; },
  fed: (d, n) => oven(d, BAKE[n] || pick(['cookie', 'cake'])),   // 넣어 주면 다른 음식으로 구워 줘요
});

// 도구를 잠깐 내 마음대로: 그 물건의 key('update'나 'tick')를 f(물건, 초, dt)로 바꿔 두었다가, 끝나거나 유주가 잡으면 지워요(그러면 스스로 제자리로 돌아가요)
const drive = (d, key, sec, f, end) => { const t = d.t; d.play(sec, null, () => { delete t[key]; if (end) end(); }); t[key] = dt => f(t, d.T, dt); return d; };
const to = (t, x, y, k, dt) => { const e = 1 - Math.exp(-k * dt); t.x += (x - t.x) * e; t.y += (y - t.y) * e; }, turn = (t, r, k, dt) => { t.rot += (r - t.rot) * Math.min(1, k * dt); t.vr = 0; };
const HUE = [[1, .36, .42], [1, .72, .2], [.42, .88, .42], [.36, .72, 1], [.78, .5, 1]], nod = (r = 1000, x = kit().X(700), v = 200) => { for (const f of pals(x, r, 4)) f.s.squash(v); };

// ================= 천장 등 ================= 줄이 고무줄처럼 늘어나요
const LP = () => kit().room.lamp, LN = [0, -10, 0, 0, 0, 0], LT = Array(18).fill(0), BULB = [1, 1, 1], BRASS = [.98, .80, .38];
const bulb = (d, R) => {
  const p = kit(), L = LP(), x = p.X(L.x), r = d.t.rot || 0, X = x + Math.sin(r) * L.y, y = L.y, a = 1 + d.sq * .7 + d.puf * .3, b = 1 - d.sq + d.puf * .3, c = lerp(.86, 1, p.lampK), C = d.tint, m = C ? d.tk : 0; LN[0] = x; LN[2] = (x + X) / 2 + Math.sin(r) * 12; LN[3] = y / 2; LN[4] = X; LN[5] = y; R.line(LN, 3, 5, col(.98, .97, .95));
  BULB[0] = c; BULB[1] = lerp(.88, .96, p.lampK); BULB[2] = lerp(.80, .74, p.lampK); if (m > .02) { for (let i = 0; i < 3; i++) BULB[i] = lerp(BULB[i], C[i], m); FX.icon(K.glow, X, y + 34, 330, C, .6 * m, 0, true); W.light(X, y + 60, 560, C, .5 * m); } FX.icon(K.ball, X, y + 34, 96 * a, BULB, 1, 0, false, b / a); FX.icon(K.ball, X, y - 6, 58, BRASS, 1, 0, false, .5);
};
const LAMP = [
  // 번지점프! 친구 머리 위로 쭈우욱 내려와서 쪽
  [1.1, d => {
    const L = LP(), t = d.t, x = kit().X(L.x), f = pals(x, 340, 1)[0], q = d.q; let hx = x, hy = 560, hit = false; d.play(1.9, (k, T, dt) => {
      if (T < .2) { d.lenT = -30; return; } if (T > 1) { d.lenT = 0; return; } if (f && !f.ptr) { const h = f.s.at(.5, .05, P1); hx = clamp(h.x, x - 240, x + 240); hy = h.y; } const n = hy - 80 - d.y0; d.lenT = n; turn(t, Math.asin(clamp((hx - x) / Math.max(90, L.y), -.9, .9)), 10, dt);
      if (d.len > n - 6) { d.len = Math.min(d.len, n); d.lenV = Math.min(0, d.lenV); if (!hit) { hit = true; d.sqV = 6; voc(d, 'kiss', .6); lip(q, 'mo_kiss', .5, .9); FX.hearts(d.x, L.y + 70, 5); if (f) { f.s.squash(300); f.love(true); } } }
    }); snd(d, 'stretch', .35, 1.1); if (f) look(f, eyeAt(q), 1.4); d.when(.2, () => { snd(d, 'whee', .3, 1.1); lip(q, 'mo_o', .5, .8); }).when(1, () => { snd(d, 'boing', .5, 1.1); d.sqV = -6; }).when(1.4, () => { grin(q, .6); voc(d, 'giggle', .4); });
  }],
  // 디스코 불빛! 방이 어둑해지고 색색 빛이 빙글빙글, 친구들이 들썩들썩
  [2, d => {
    const p = kit(), t = d.t; d.play(2.7, (k, T, dt) => { const a = clamp(Math.min(T * 5, (2.7 - T) * 3), 0, 1); d.dk = a; p.amb[0] *= 1 - .52 * a; p.amb[1] *= 1 - .66 * a; p.amb[2] *= 1 - .30 * a; turn(t, Math.sin(T * 7.2) * .42 * a, 12, dt); d.tint = HUE[(T * 4 | 0) % 5]; d.tkT = a; }, () => { d.dk = d.tkT = 0; }); grin(d.q, 2.4);
    d.paint = R => { for (let i = 0; i < 5; i++) { const a = W.t * 2.4 + i * 1.257, x = p.X(790) + Math.cos(a) * 440, y = 400 + Math.sin(a * 1.3 + i) * 210; W.light(x, y, 270, HUE[i], d.dk); FX.icon(K.glow, x, y, 330, HUE[i], .3 * d.dk, 0, true); } };
    const B = [0, 4, 7, 9, 7, 4, 0, 4, 7, 12]; for (let i = 0; i < 10; i++) d.when(i * .25, () => { note(d, B[i], .16); snd(d, i % 2 ? 'clack' : 'tok', .4, i % 2 ? 1.4 : .7); d.sqV = i % 2 ? 2.5 : -2.5; for (const f of pals(d.x, 1100, 4)) { f.s.squash(i % 2 ? -210 : 210); f.s.wobble(i % 4 < 2 ? 190 : -190); } if (i % 3 === 0) FX.notes(d.x, d.y, 1); });
  }],
  // 그네를 타요: 휘익, 휘익, 선반의 간식을 툭!
  [1.6, d => {
    const p = kit(), t = d.t, L = LP(), q = d.q; let s0 = 0, hit = false; d.play(2.3, (k, T, dt) => {
      d.lenT = T < 1.85 ? 132 : 0; if (T > 1.85) return; const r = Math.sin(T * 5.4) * .9 * Math.min(1, T * 2.2); turn(t, r, 30, dt); const s = Math.sign(Math.cos(T * 5.4)); if (s !== s0) { s0 = s; snd(d, 'whoosh', .4, 1 + s * .1); voc(d, 'ah', .3, 1.4); }
      if (!hit && d.x + 40 > p.X(1150)) { hit = true; const L3 = p.cells.filter(c => !c.fr && c.th && !c.th.held && !c.th.ptr); snd(d, 'tok', .6, .9); d.sqV = 5; FX.stars(d.x + 46, L.y + 30, 6); if (L3.length && loose() < 5) { const o = L3[0].th; o.uncell(); o.vx = rnd(-60, 60); o.vy = -330; o.vr = 3; o.on = false; o.sleep = 0; o.lane = 776; } for (const c of L3) if (c.th) c.th.boing(7); for (const f of pals(d.x, 500, 3)) { f.shut = .3; look(f, { x: d.x, y: 260 }, 1); } }
    }); grin(q, 1.6); d.when(1.9, () => { snd(d, 'boing', .4, 1.3); voc(d, 'giggle', .4); });
  }],
  // 딸꾹! 할 때마다 줄이 튀고 불빛 색이 바뀌어요
  [1.5, d => { d.play(2.2, null, () => { if (!d.until) d.tkT = 0; }); for (let i = 0; i < 4; i++) d.when(.02 + i * .46, () => { d.tint = HUE[(i + d.hn) % 5]; d.tkT = 1; d.tk = 1; d.lenV = -520; d.sqV = -6; d.t.vr += i % 2 ? 2 : -2; voc(d, 'ah', .45, 1.45 + i * .1); snd(d, 'clink', .4, .9 + i * .1); note(d, UP[i * 2], .13); lip(d.q, 'mo_o', .24, .6); blink(d.q, .12); FX.ring(d.x, d.y - 40, 330, d.tint, .4, .8); for (const f of pals(d.x, 420, 2)) { f.shut = .16; f.s.squash(-160); } }); d.when(2, () => { d.tkT = 0; grin(d.q, .5); }); d.hn = (d.hn + 2) % 5; }],
];
mine(is('lamp'), {
  box: t => { const L = LP(), r = t.rot || 0, d = t.wk && t.wk.bd, a = d ? d.sq : 0, b = d ? d.puf * .3 : 0; return mid(kit().X(L.x) + Math.sin(r) * L.y, L.y + 34, 96 * (1 + a * .7 + b), 96 * (1 - a + b), r * .5); }, at: [.5, .43], w: .66, my: .46, mw: .6, acts: LAMP, taste: { glow: t => LAMP[1][1](body(t.wk)) },
  on: d => { const t = d.t, a = t.draw, L = LP(); d.y0 = L.y; d.tint = null; d.tk = d.tkT = d.dk = d.hn = 0; d.until = 0; t.draw = R => bulb(d, R); d.un = () => { t.draw = a; L.y = d.y0; }; }, off: d => d.un(),
  tick: (d, dt) => { LP().y = Math.max(20, d.y0 + d.len); if (d.until && W.t > d.until) { d.until = 0; d.tkT = 0; } d.tk += (d.tkT - d.tk) * Math.min(1, dt * 7); }, move: (d, kv, vr) => { d.sqV -= kv * .3; d.t.vr += vr; },
  fed: (d, n) => { d.tint = FOODS[n].c[0]; d.tkT = 1; d.until = W.t + 9; kit().lampOn = true; snd(d, 'magic', .4, 1.1); d.sqV = -5; FX.ring(d.x, d.y - 40, 420, d.tint, .6, .9); for (const f of pals(d.x, 700, 3)) { look(f, { x: d.x, y: 90 }, 1.5); f.gape(.5, 1.5); } },   // 먹은 음식 색으로 한참 빛나요
});

// ================= 창문 ================= 창틀이 말랑말랑, 창밖 날씨를 입으로 불어 넣어요
const WN = () => kit().room.win, SNOWY = () => Sky.winter, FOG = [.93, .97, 1], PINK = [1, .45, .62];
const WIND = [
  // 볼을 부풀렸다가 휘이이잉! 바람이 온 부엌을 휩쓸어요
  [1.5, d => {
    const p = kit(), q = d.q, x = d.x, pots = W.things.filter(t => t.place === p && t.fr && t.sow), C = SNOWY(); lip(q, 'mo_kiss', 1.75, .85); snd(d, 'stretch', .3, .8); const L = pals(x, 900, 4); d.play(2.2, (k, T, dt) => {
      d.pufT = T < .5 ? 1 : 0; d.sqT = T > .5 && T < 1.6 ? .12 : 0; if (T < .5 || T > 1.6) return; hum(d, 'wind', .55, 1.1); d.jit = .8; for (let i = 0; i < 3; i++) { const s = chance(.72) ? 1 : -1; FX.add({ k: C ? K.snow : pick([K.leaf, K.petal]), x: x + rnd(-60, 60), y: rnd(70, 200), vx: s * rnd(420, 1150), vy: rnd(-30, 420), dr: .5, s0: rnd(26, 54), s1: 24, life: rnd(1, 1.6), c: C ? WH : pick(HUE), vr: rnd(-6, 6), wob: 20, fout: .3 }); } if (chance(dt * 30)) { const s = chance(.72) ? 1 : -1; FX.add({ k: K.streak, x: x + s * 90, y: rnd(90, 500), vx: s * rnd(1000, 1500), s0: 120, s1: 320, rot: TAU / 4, life: .5, c: WH, a: .8, fout: .6 }); }
      for (const f of L) if (!f.ptr) f.blown(Math.sign(f.s.cx - x) || 1, 1.25, dt); for (const t of pots) t.bv += dt * 26; p.lamp.vr += dt * 7; p.lid.vr += Math.sin(W.t * 30) * dt * 40; for (const c of p.cells) if (!c.fr && c.th) c.th.rot = Math.sin(W.t * 24 + c.x) * .12;
    }, () => { for (const c of p.cells) if (!c.fr && c.th) c.th.rot = 0; }); d.when(.5, () => { d.pufV = -10; snd(d, 'whoosh', .45, .8); snd(d, 'blow', .5, .8); p.lid.hv = 330; }).when(1.75, () => { voc(d, 'giggle', .4); grin(q, .7); for (const f of L) if (chance(.6)) f.shakeOff(); });
  }],
  // 낮에는 뭉게구름이, 밤에는 별이 들어와서 진짜 간식이 돼요
  [1.2, d => {
    if (loose() > 4) return false; const q = d.q, n = W.night > .5 ? 'star' : 'cotton', T0 = W.tex(FOODS[n].art); let a = 0; snd(d, 'magic', .4, 1.2); d.play(1.7, (k, T) => { a = T < .62 ? T / .62 : 0; d.pufT = T > .4 && T < .62 ? .5 : 0; }); d.glass = R => { if (a <= 0 || !T0.ready) return; const z = 16 + 74 * a * a; R.spr(T0, d.x + 70 * (1 - a) * Math.cos(a * 5), 64 + 60 * a, z, z * T0.h / T0.w, { rot: Math.sin(a * 9) * .3 }); };
    d.when(.3, () => lip(q, 'mo_o', .5, 1)).when(.62, () => { d.glass = null; const m = lipAt(q), o = makeFood(n, m.x, m.y + 40, { lane: 776 }), f = pals(d.x, 640, 3).find(f => f.slot && !f.eff.get('meal')); o.k = .3; d.sqV = -5; snd(d, 'spit', .5, 1.1); FX.ring(m.x, m.y, 240, WH, .4, .9); FX.stars(m.x, m.y, 7); if (f && chance(.5)) toMouth(o, f, 1, 130); else toTable(o, 1.1, 130); }).when(1.1, () => { grin(q, .6); voc(d, 'giggle', .4); });
  }],
  // 하아— 김이 뽀얗게 서리고, 하트가 그려져요. 하트는 톡 튀어나와 친구에게
  [1.6, d => {
    const q = d.q; let g = 0, h = 0; lip(q, 'mo_o', .8, .9); voc(d, 'yawn', .4, 1.2); d.play(2.4, (k, T, dt) => { g += ((T < 1.75 ? 1 : 0) - g) * Math.min(1, dt * (T < 1.75 ? 4 : 9)); h = clamp((T - .7) / .45, 0, 1); d.sqT = T < .6 ? -.07 : 0; if (T < .6 && chance(.5)) FX.add({ k: K.puff, x: d.x + rnd(-50, 50), y: 150, vx: rnd(-60, 60), vy: rnd(10, 60), dr: 2, s0: 24, s1: 90, life: .7, c: FOG, a: .6, fout: .7 }); }, () => { d.glass = null; });
    d.glass = R => { FX.icon(K.ball, d.x, 104, 184, FOG, .78 * g, 0, false, 1); FX.icon(K.ball, d.x, 150, 178, FOG, .6 * g, 0, false, .7); }; d.paint = R => { if (h <= 0 || g < .1) return; const z = 112 * h * (1 + .12 * Math.sin(W.t * 9)); FX.icon(K.heart, d.x + 4, 128, z + 16, WH, g, 0); FX.icon(K.heart, d.x + 4, 128, z, PINK, g, 0); };
    d.when(.7, () => { snd(d, 'squeak', .35, 1.3); }).when(1.0, () => { snd(d, 'squeak', .35, 1.6); }).when(1.75, () => { snd(d, 'heart', .5); d.sqV = -5; const f = pals(d.x, 700, 1)[0]; for (let i = 0; i < 7; i++) FX.add({ k: K.heart, x: d.x + rnd(-30, 30), y: 130, vx: f ? (f.s.cx - d.x) / .9 + rnd(-90, 90) : rnd(-200, 200), vy: f ? (f.s.cy - f.h * .2 - 130) / .9 - 90 : -100, g: 180, s0: 26, s1: rnd(34, 58), life: 1, c: PINK, fout: .4, vr: rnd(-3, 3) }); if (f) W.after(.85, () => f.love(true), f); grin(q, .7); });
  }],
  // 밖에서 날아온 눈덩이가 얼굴에 철퍽! 메롱 핥아 먹고 까르르
  [1.2, d => {
    const q = d.q, C = SNOWY() ? WH : [.55, .82, 1]; let a = 0, s = 0; d.play(2.1, (k, T) => { a = clamp(T / .32, 0, 1); s = T > .32 ? clamp(1 - (T - 1.05) / .5, 0, 1) : 0; }); d.glass = R => { if (a > 0 && a < 1) FX.icon(K.ball, d.x + 90 * (1 - a), 130 - Math.sin(a * 3.1) * 70, 14 + 74 * a, C, 1); };
    d.paint = R => { if (s <= 0) return; const y = 96 + (1 - s) * 34; FX.icon(K.splat, d.x, y, 176, C, .96 * s, .4, false, .8); FX.icon(K.foam, d.x - 34, y + 8, 92 * s, C, 1, 0, false, .7); FX.icon(K.foam, d.x + 40, y - 4, 80 * s, C, 1, 1, false, .7); for (let i = 0; i < 3; i++) FX.icon(K.ball, d.x - 46 + i * 44, y + 34 + (1.6 - s) * (18 + i * 9), 24 * s, C, 1, 0, false, 1.7); };
    d.when(.32, () => { snd(d, 'snowhit', .6); snd(d, 'splat', .3, 1.3); d.sqV = 7; d.jit = 1.2; blink(q, .8); FX.burst(SNOWY() ? K.snow : K.drop, d.x, 110, 14, { sp: 520, wd: 6.2, s: 26, s1: 10, g: 900, life: .9, c: C }); for (const f of pals(d.x, 620, 3)) { f.shut = .35; jump(f, 240); } }).when(.95, () => { lip(q, 'mo_lick', .9, 1); snd(d, 'slurp', .4, 1.1); d.benV = 1.2; }).when(1.6, () => { voc(d, 'giggle', .45); grin(q, .6); for (const f of pals(d.x, 620, 2)) f.laugh(); });
  }],
];
mine(is('wind'), {
  box: () => { const o = WN(); return mid(kit().X(o.x), o.y + o.h / 2, o.w, o.h); }, at: [.5, .29], w: .58, my: .37, mw: .42, acts: WIND,
  on: d => { const o = WN(), a = o.after; d.x0 = o.x; d.y0 = o.y; d.w0 = o.w; d.h0 = o.h; d.glass = d.cloud = null; d.ct = 0; o.after = R => { if (a) a(R); if (d.cloud && d.cloud.ready) { const u = d.ct / 9, z = 104 * Math.min(1, d.ct * 3, (9 - d.ct) * 2); R.spr(d.cloud, d.x + 46 * Math.sin(u * 9), 116 + 8 * Math.sin(W.t * 2), z, z * d.cloud.h / d.cloud.w, { c: col(1, 1, 1, .9) }); } if (d.glass) d.glass(R); }; d.un = () => { o.x = d.x0; o.y = d.y0; o.w = d.w0; o.h = d.h0; o.after = a; }; }, off: d => d.un(),
  tick: (d, dt) => { const o = WN(); o.w = d.w0 * (1 + d.sq * .7 + d.puf * .16) + d.jit * 5 * Math.sin(W.t * 70); o.h = d.h0 * (1 - d.sq + d.puf * .12); o.x = d.x0 + d.ox + d.ben * 60; o.y = d.y0 + d.h0 - o.h; if (d.cloud && (d.ct += dt) > 9) d.cloud = null; if (!d.sec && d.glass) d.glass = null; }, move: (d, kv, vr) => { d.sqV -= kv * .3; d.benV += vr * 2; },
  fed: (d, n) => { d.cloud = W.tex(FOODS[n].art); d.ct = 0; snd(d, 'magic', .4, 1.3); d.sqV = -4; for (const f of pals(d.x, 700, 3)) { look(f, { x: d.x, y: 90 }, 1.8); f.gape(.6, 1.5); } },   // 먹은 음식 모양 구름이 하늘에 둥실
});

// ================= 큰 솥 ================= 뚱뚱한 배에 얼굴. 넣어 준 음식은 그대로 재료가 돼요
const CK = () => kit().cook, PX = () => kit().X(540), MOY = 290, busyPot = () => CK().st || kit().lid.on;
const POT = [
  // 오로로로로… 가글가글, 꿀꺽!
  [1.3, d => {
    if (busyPot()) return false; const c = CK(), q = d.q; lip(q, 'mo_o', 1.15, .95); c.szv += 2; d.play(2, (k, T, dt) => {
      if (T > 1.15) return; c.kv += Math.sin(T * 44) * 2.6; c.jx = Math.sin(T * 37) * 7; c.spin = 9; if (c.sz < 1.09) c.szv += 26 * dt; if (chance(.8)) FX.add({ k: chance(.5) ? K.bubble : K.ball, x: d.x + rnd(-80, 80), y: MOY + rnd(-6, 12), vx: rnd(-60, 60), vy: -rnd(60, 330), g: 300, s0: 12, s1: rnd(26, 58), life: rnd(.4, .8), c: c.col, a: .9, fout: .2 }); if (chance(.35)) FX.add({ k: K.drop, x: d.x + rnd(-80, 80), y: MOY, vx: rnd(-260, 260), vy: -rnd(260, 520), g: 1400, s0: 18, s1: 10, life: .7, c: c.col, aim: true });
    }); for (let i = 0; i < 5; i++) d.when(i * .24, () => { snd(d, 'glug', .5, i % 2 ? 1.1 : .85); if (i % 2 === 0) voc(d, 'ah', .35, 1.1 + (i % 4 ? .2 : 0)); }); d.when(1.18, () => { snd(d, 'gulp', .6, .75); c.szv = -5.5; c.kv -= 6; blink(q, .25); }).when(1.5, () => { c.szv = 4.5; grin(q, .7); voc(d, 'giggle', .4); for (const f of pals(d.x, 800, 3)) f.laugh(); });
  }],
  // 뚜껑을 모자처럼 쓰고, 들었다 놨다 꾸벅꾸벅 인사. 친구들도 꾸벅
  [1.9, d => {
    const p = kit(), c = CK(), L = p.lid, q = d.q; if (c.st || L.on || L.fly || L.ptr || p.spoon.held) return false; c.guard = 2.5; d.play(2.8, () => { if (c.st) d.stop(); }); snd(d, 'whoosh', .3, 1.2);
    for (let i = 0; i < 2; i++) d.when(.78 + i * .72, () => { c.kv -= 11; L.hv = 640; L.vr = i ? -6 : 6; snd(d, 'lid', .5, 1.1 + i * .1); voc(d, 'hum', .45, 1.1 + i * .15); blink(q, .28); for (const f of pals(d.x, 900, 4)) W.after(.32, () => { f.s.squash(330); f.shut = .3; }, f); }); d.when(2.4, () => { grin(q, .6); voc(d, 'giggle', .35); });
  }],
  // 꺼어억! 도넛 모양 김이 동동 날아가 친구 머리에 쏙
  [1.1, d => {
    if (busyPot()) return false; const c = CK(), q = d.q, L = pals(d.x, 900, 2); snd(d, 'tummy', .4, .9); d.play(2.1, (k, T) => { if (T < .42) c.jx = Math.sin(T * 60) * 5; }); c.kv -= 5; c.szv += 2.5; const go = i => { const f = L[i % Math.max(1, L.length)], m = lipAt(q), s = 1.15, vx = f ? (f.s.cx - d.x) / s : 190 + i * 130, vy = f ? (f.s.cy - f.h * .52 - m.y) / s : -210; c.kv += 9; for (let j = 0; j < 18; j++) { const a = j / 18 * TAU; FX.add({ k: K.puff, x: d.x + Math.cos(a) * 22, y: m.y + Math.sin(a) * 10, vx: vx + Math.cos(a) * 62, vy: vy + Math.sin(a) * 26, s0: 30, s1: 62, life: s + .45, c: j % 6 === 0 ? PINK : WH, a: .96, rot: a, fout: .3, z: 2 }); } if (f) { look(f, { x: d.x, y: 300 }, 1); W.after(s, () => { f.s.squash(220); f.love(); snd(d, 'poof', .35, 1.4, f.s.cx); }, f); } };
    d.when(.42, () => { lip(q, 'mo_o', .95, 1); voc(d, 'burp', .6); go(0); }).when(.95, () => { voc(d, 'burp', .5, 1.3); go(1); }).when(1.5, () => grin(q, .6));
  }],
  // 고래처럼 푸우우! 국물이 분수로 솟아 친구들이 젖어요
  [1.4, d => {
    if (busyPot()) return false; const c = CK(), q = d.q, C = c.L.length ? c.col : undefined, C2 = C || [.55, .84, 1]; let n = 0, g = 0; d.play(2, (k, T, dt) => { g += ((T > .3 && T < 1.2 ? 1 : 0) - g) * Math.min(1, dt * 9); if (T < .3) { c.kv -= 150 * dt; return; } if (T > 1.25) return; c.kv += Math.sin(T * 60) * 2; if (c.k < 1.08) c.kv += 30 * dt; n += dt * 46; while (n > 1) { n--; drop(d.x + rnd(-16, 16), MOY - 16, chance(.5) ? rnd(-90, 90) : rnd(120, 560), -rnd(760, 1010), { c: C && C.slice(), s: 32 }); } });
    d.paint = R => { if (g < .03) return; const y0 = MOY + 8, y1 = y0 - 238 * g; for (let i = 0; i < 9; i++) { const u = i / 8; LT[i * 2] = d.x + Math.sin(W.t * 17 - u * 5) * 9 * u; LT[i * 2 + 1] = lerp(y0, y1, u); } R.line(LT, 9, 58, col(C2[0], C2[1], C2[2], .82), 84 * g); R.line(LT, 9, 20, col(1, 1, 1, .5), 34 * g); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + W.t * 5; FX.icon(K.ball, LT[16] + Math.cos(a) * 50 * g, y1 + Math.sin(a) * 15, 62 * g, i % 2 ? WH : C2, .92); } };
    snd(d, 'stretch', .3, .8); d.when(.3, () => { lip(q, 'mo_o', .95, .8); snd(d, 'spout', .55); const L = kit().lid; if (!L.on && !L.ptr) L.hv = 480; FX.splash(d.x, MOY, 1, C); for (const f of pals(d.x, 760, 3)) { look(f, { x: d.x, y: 90 }, 1.2); f.gape(.6, 1.4); } }).when(.8, () => { const L = kit().lid; if (!L.on && !L.ptr) L.hv = 430; }).when(1.35, () => { snd(d, 'splashB', .35); voc(d, 'giggle', .4); grin(q, .6); });
  }],
  // 재료가 있으면 하나를 퉤 돌려주고, 맹물이면 풍선껌처럼 비눗방울을 후우
  [1.4, d => {
    if (busyPot()) return false; const p = kit(), c = CK(), q = d.q; if (c.L.length && loose() < 5) {
      d.play(1.5, (k, T) => { if (T < .5) c.jx = Math.sin(T * 50) * 6; }); lip(q, 'mo_kiss', .5, .8); snd(d, 'munch', .45, .8); d.when(.5, () => { if (!c.L.length || c.st) return; const n = c.L.pop(), i = c.fl.findIndex(f => f.n === n), o = makeFood(n, d.x, MOY + 10, { lane: 776 }); if (i >= 0) c.fl.splice(i, 1); p.def.tone(p); o.k = .3; c.kv += 12; lip(q, 'mo_o', .4, .9); snd(d, 'spit', .6, .85); FX.splash(d.x, MOY, .8, c.col); toTable(o, 1, 230); }).when(1, () => { grin(q, .6); voc(d, 'giggle', .35); }); return;
    }
    if (bubbleCount() > 12) return false; let g = 0; lip(q, 'mo_kiss', 1.1, .6); d.play(1.9, (k, T) => { g = T < 1.05 ? T / 1.05 : 0; if (T < 1.05) c.kv -= .5; }); d.paint = R => { if (g > .05) { const m = lipAt(q), z = 185 * g * (1 + .05 * Math.sin(W.t * 22)); FX.icon(K.ball, m.x + z * .40, m.y + z * .30, z, [1, .55, .75], .85); FX.icon(K.bubble, m.x + z * .40, m.y + z * .30, z * 1.06, WH, 1); } }; snd(d, 'blowbub', .5, .85);
    d.when(1.05, () => { const m = lipAt(q); for (let i = 0; i < 3; i++) W.add(new Bubble(m.x + 70 + i * 22, m.y - i * 26, [58, 34, 24][i], rnd(60, 150), -rnd(40, 110))); snd(d, 'bubpop', .3, .7); c.kv += 7; c.jx = -8; }).when(1.3, () => { grin(q, .7); voc(d, 'giggle', .4); });
  }],
];
mine(is('potB'), {
  box: () => { const p = kit(), c = p.cook; return mid(p.X(540) + c.jx, 440 - c.up - 189.5 * c.k * c.sz / 2, 296 * (2 - c.k) * c.sz, 189.5 * c.k * c.sz); }, at: [.5, .62], w: .35, my: .43, mw: .62, acts: POT, taste: { gas: t => POT[2][1](body(t.wk)) },
  move: (d, kv, vr) => { const c = CK(); c.kv += kv * .4; c.jx += vr * 5; }, fed: (d, n) => { kit().def.cookIn(kit(), makeFood(n, d.x, MOY)); },
  tick: ride,
});

// ================= 뚜껑 ================= 선반에서 날아올라 심벌즈도 되고, 팽이도 되고, 비행접시도 돼요
const SHD = [.4, .25, .1], lidBusy = d => { const L = d.t; return L.on || L.fly || L.ptr || CK().st === 1; }, over = (f, o) => f.s.at(.5, .06, o);
const LID = [
  // 둘로 짝! 짝! 짝! 심벌즈
  [2.1, d => {
    if (lidBusy(d)) return false; const p = kit(), cx = p.X(566), cy = 226; let b = 1; drive(d, 'update', 2.5, (L, T, dt) => { L.spring(dt); L.z = 2300; b = T < .5 ? Math.min(1, T * 3) : T < 2.1 ? Math.abs(Math.cos((T - .5) * Math.PI / .4)) : 1; if (T < 2.1) { to(L, cx - 58 - 96 * b, cy, 30, dt); turn(L, -.95, 14, dt); } else { to(L, cx, 168, 10, dt); turn(L, 0, 10, dt); } });
    d.paint = R => { const L = d.t, T = d.T, a = clamp(Math.min(T * 5, (2.45 - T) * 5), 0, 1); if (L.tx.ready && a > 0) R.spr(L.tx, 2 * cx - L.x, L.y - 64, 214 * a, 129 * a, { rot: -L.rot }); };
    for (let i = 0; i < 4; i++) d.when(.7 + i * .4, () => { snd(d, 'lid', .6, 1.05 + i * .06); snd(d, 'pan', .45, 1.5); blink(d.q, .16); d.sqV = -3; W.shake(2); FX.ring(cx, cy - 60, 300 + i * 40, [1, .92, .6], .4, .9); FX.add({ k: K.bang, x: cx, y: cy - 62, s0: 40, s1: 150, life: .18, c: WH, a: .9 }); for (const f of pals(cx, 900, 4)) { f.shut = .2; jump(f, 200 + i * 40); } }); d.when(2.2, () => { grin(d.q, .7); voc(d, 'giggle', .4); });
  }],
  // 식탁 위에서 팽이처럼 핑그르르 돌다가 어질어질. 접시들이 도미솔
  [1.7, d => {
    if (lidBusy(d)) return false; const p = kit(), D = p.def; let yaw = 0, x0 = d.t.x; drive(d, 'update', 2.7, (L, T, dt) => { L.spring(dt); L.z = 2300; if (T < .42) { const u = T / .42; L.x = lerp(x0, p.X(900), u); L.y = lerp(168, 622, u * u) - Math.sin(u * Math.PI) * 60; turn(L, .3, 8, dt); return; } if (T > 2.3) { d.yaw = 0; return; } const w = Math.max(0, 1 - (T - .42) / 1.45); yaw += dt * (6 + 30 * w); d.yaw = w > .03 ? yaw : 0; L.x = p.X(900 + 105 * (1 - Math.cos((T - .42) * 2.4))); L.y = 622; L.rot = Math.sin(T * 21) * (.10 + .16 * (1 - w)) * (T > 1.95 ? .3 : 1); });
    d.when(.42, () => { snd(d, 'lid', .55, .9); d.sqV = 5; FX.dust(d.x, 612, 1); }); for (let i = 0; i < 5; i++) d.when(.55 + i * .27, () => { snd(d, 'clack', .35, 1.5 - i * .14); snd(d, 'whoosh', .22, 1.4 - i * .1); const s = p.pl[i % 3]; if (i < 4 && !s.in) D.dish(p, s, .6 * hush(s.px)); FX.sparkle(d.x, 570, 3, 90); }); d.when(1.95, () => { snd(d, 'lid', .5, .8); dizzy(d.q, 1.3); snd(d, 'dizzy', .4); });
  }],
  // 비행접시가 되어 간식을 빛줄기로 쏘옥 들어 올려 친구에게 배달
  [2.2, d => {
    if (lidBusy(d)) return false; const p = kit(), f = pals(p.X(900), 700, 3).find(f => !f.eff.get('meal')) || pals(p.X(900), 700, 1)[0]; let o = W.things.find(t => t.kind === 'food' && !t.cell && !t.held && !t.ptr && !t.auto && !t.fly && !t.hide && !(t.gone > 0) && !t.slot && Math.abs(t.x - p.X(950)) < 420) || null; if (!o) { const L3 = p.cells.filter(c => !c.fr && c.th && !c.th.held && !c.th.ptr); if (L3.length) o = pick(L3).th; } if (!o || !f) return false;
    let a = 0, ox = o.x, oy = o.y, got = false, off = false; const lost = () => off || (off = !!(o.dead || o.held || o.ptr || o.auto));   // 유주가 한 번 집어 가면 다시 빼앗지 않아요
    drive(d, 'update', 2.8, (L, T, dt) => { L.spring(dt); L.z = 2300; turn(L, Math.sin(T * 8) * .10, 10, dt); if (T < .7) { to(L, ox, Math.max(150, oy - o.h - 130) + Math.sin(T * 9) * 8, 9, dt); return; } a = T < 1.35 ? Math.min(1, (T - .7) * 7) : 0; if (T < 1.35 && !lost()) { if (!got) { got = true; if (o.slot) o.leave(); else if (o.cell) o.uncell(); o.fixed = true; } const e = 1 - Math.exp(-6 * dt); o.z = 2290; o.y += (L.y + o.h * .7 - o.y) * e; o.rot = Math.sin(T * 14) * .3; return; } if (T < 2.05 && !f.hide) { over(f, P1); to(L, P1.x, Math.max(130, P1.y - 60), 8, dt); if (got && !lost()) { o.x = L.x; o.y = L.y + o.h * .72; o.rot *= .9; } } }, () => { if (got && !o.dead && !o.fly && !o.auto && !o.held) { o.fixed = false; o.sleep = 0; o.on = false; } });
    d.paint = R => { if (a <= .01) return; const L = d.t, y1 = oy + 10; JT[0] = L.x - 40; JT[1] = L.y - 30; JT[2] = L.x + 40; JT[3] = L.y - 30; JB[0] = ox - 92; JB[1] = y1; JB[2] = ox + 92; JB[3] = y1; R.strip(null, JT, JB, 2, col(1, .95, .55, .62 * a), col(1, .98, .75, .22 * a)); FX.icon(K.glow, ox, y1, 250, [1, .95, .6], .7 * a, 0, true, .35); };
    snd(d, 'magic', .35, .8); for (let i = 0; i < 8; i++) d.when(.1 + i * .24, () => note(d, i % 2 ? 7 : 12, .08)); d.when(.7, () => { snd(d, 'xray', .35); grin(d.q, .6); look(f, d.t, 1.6); }).when(2.05, () => { if (!got || lost()) return; o.fixed = false; toMouth(o, f, .42, 20); snd(d, 'ding', .5, 1.2); d.sqV = -5; f.gape(.6, 1.7); }).when(2.35, () => { voc(d, 'giggle', .4); grin(d.q, .6); });
  }],
  // 친구 머리에 사뿐 앉아 모자가 돼요
  [1.8, d => {
    if (lidBusy(d)) return false; const f = pals(kit().X(800), 700, 3)[0]; if (!f) return false; const x0 = d.t.x, y0 = d.t.y; let on = false; drive(d, 'update', 2.6, (L, T, dt) => { L.spring(dt); L.z = Math.max(2300, f.z + 1); over(f, P1); const ty = P1.y + 34; if (T < .5) { const u = T / .5; L.x = lerp(x0, P1.x, u); L.y = lerp(y0, ty, u * u) - Math.sin(u * Math.PI) * 90; L.rot = u * TAU; return; } if (!on) { on = true; L.rot = 0; d.sqV = 6; snd(d, 'bonk', .4, 1.3); f.s.squash(330); f.shut = .4; } L.x = P1.x; L.y = ty; turn(L, (f.s.pose.bend || 0) * .6 + Math.sin(T * 9) * .08, 14, dt); });
    snd(d, 'whee', .28, 1.3); d.when(.75, () => { f.laugh(true); look(f, { x: d.x, y: 100 }, 1.2); grin(d.q, 1); }); for (let i = 0; i < 4; i++) d.when(.9 + i * .3, () => { f.s.wobble(i % 2 ? 260 : -260); d.t.boing(3); snd(d, 'clack', .3, 1.2 + (i % 2) * .3); }); d.when(2.2, () => { voc(d, 'kiss', .45); lip(d.q, 'mo_kiss', .4, .8); FX.hearts(d.x, d.y - 60, 3); });
  }],
];
mine(is('lid'), {
  box: t => mid(t.x, t.y - t.hop - t.h / 2 * t.k, t.w * (2 - t.k), t.h * t.k, t.rot), at: [.5, .60], w: .40, my: .43, mw: .6, tool: 1, soft: 1, same: 1, no: ['toot', 'peek'], acts: LID, ok: t => !(t.on && CK().st === 1),
  on: d => { const t = d.t; t.draw = R => { if (d.calm && !d.yaw) { Object.getPrototypeOf(t).draw.call(t, R); return; } if (Math.abs(t.y - 168) < 30 && Math.abs(t.x - kit().X(566)) < 40) FX.icon(K.dot, t.x, 168, 230, SHD, .3, 0, false, .14); mesh(R, t.tx, d.at0(), d); }; }, off: d => { delete d.t.draw; delete d.t.update; }, move: (d, kv, vr) => { d.t.kv += kv; d.t.vr += vr * 2; },
  fed: (d, n) => { const f = pals(d.x, 900, 1)[0]; if (loose() > 4) return; const o = makeFood(n, d.x, d.y - 40, { lane: 776 }); o.k = .3; d.t.hv = 420; d.sqV = -5; snd(d, 'lidopen', .5); if (f) toMouth(o, f, .9, 120); else toTable(o); },
});

// ================= 국자 ================= 자루 꼭대기에 얼굴. 솥에서 폴짝 뛰어나와 놀아요
const NABI = [4, 2, 2, null, 3, 1, 1, null, 0, 1, 2, 3, 4, 4, 4], out = (t, dt) => { t.dip = false; t.kn = 0; t.dk += (0 - t.dk) * Math.min(1, dt * 30); t.z = 2300; t.fixed = true; };
const spoonBusy = d => { const t = d.t; return t.held || t.ptr && t.ptr.mode === 'drag' || kit().lid.on || CK().st; };
// 국자 끝을 (x,y)에, 기울기 r로
const poke = (t, x, y, r, k, dt) => { turn(t, r, k, dt); const m = t.aim(x, y, t.rot); to(t, m.x, m.y, k, dt); t.bx = x; t.by = y; };
const SPOON = [
  // 노래 한 곡: 나비야 나비야
  [2.4, d => {
    if (spoonBusy(d)) return false; const p = kit(), q = d.q; drive(d, 'tick', 3.1, (t, T, dt) => { out(t, dt); d.pufT = T < 2.9 ? 1 : 0; poke(t, p.X(672), 446 - Math.abs(Math.sin(T * Math.PI / .36)) * 60, Math.sin(T * Math.PI / .36) * .26, 12, dt); }); NABI.forEach((n, i) => { if (n !== null) d.when(.3 + i * .18, () => { note(d, UP[n] + 12, .17); lip(q, 'mo_o', .3, .95); d.sqV = 2; const m = eyeAt(q); if (i % 2 === 0) FX.add({ k: i % 4 ? K.note : K.note2, x: m.x + rnd(-30, 30), y: m.y - 20, vx: rnd(-90, 90), vy: -rnd(110, 190), s0: 24, s1: 54, life: 1.1, c: HUE[i % 5], wob: 24, fout: .4 }); for (const f of pals(d.x, 800, 4)) f.s.wobble(i % 4 < 2 ? 130 : -130); }); });
    snd(d, 'wood', .4, 1.2); d.when(2.95, () => { grin(q, .8); FX.stars(d.x, eyeAt(q).y, 6); for (const f of pals(d.x, 800, 3)) f.laugh(); });
  }],
  // 난타! 접시, 접시, 접시, 뚜껑, 솥을 신나게 두드려요
  [2.2, d => {
    if (spoonBusy(d)) return false; const p = kit(), P = p.pl, G = p.stv, A = [[P[0].px, 606, 1], [P[1].px, 606, 2], [P[2].px, 606, 3], [P[1].px, 606, 2], [P[0].px, 606, 1], [G.x + 70, 480, 8], [p.lid.x + 40, p.lid.y - 50, 6], [d.t.x - 40, 330, 7]], S0 = .24; let i = -1; if (p.lid.fly) return false;
    drive(d, 'tick', .3 + A.length * S0 + .15, (t, T, dt) => { out(t, dt); d.pufT = .6; const u = Math.max(0, T - .06) / S0, j = Math.min(A.length - 1, u | 0), a = A[j], f = Math.min(1, u - j); poke(t, a[0], a[1] - Math.sin((1 - f) * Math.PI) * 60 * (1 - f) - 46 * (1 - f), -.55 + 1.0 * f, 26, dt); if (f > .8 && i < j) { i = j; t.knock(a[2], .85 * hush(a[0])); d.sqV = 3; FX.stars(a[0], a[1] - 10, 3); } }); grin(d.q, 2); d.when(2.2, () => { snd(d, 'tada', .4); for (const f of pals(d.x, 900, 4)) f.laugh(true); });
  }],
  // 휘익 한 방: 얼굴은 제자리, 둥근 끝을 뒤로 젖혔다가 휙! 국물 한 숟갈이 친구 입으로
  [1.3, d => {
    if (spoonBusy(d)) return false; const p = kit(), c = CK(), t0 = d.t, f = pals(p.X(900), 700, 3).find(f => !f.eff.get('meal')) || pals(p.X(900), 700, 1)[0], n = c.L.length; if (!f) return false; if (n) { t0.sc = c.col.slice(); t0.mix = c.L.slice(-5); } snd(d, 'stretch', .35, 1.2);
    drive(d, 'tick', 1.7, (t, T, dt) => { out(t, dt); d.pufT = T < 1.4 ? .9 : 0; t.soup = n && T < .72 ? 1 : 0; turn(t, T < .66 ? 1.15 * Math.min(1, T * 3) + Math.sin(T * 70) * .04 : T < 1.15 ? -1.9 : -.2, T < .66 ? 10 : 26, dt); to(t, p.X(655) - Math.sin(t.rot) * t.h * .4, 262 + Math.cos(t.rot) * t.h * .4 + t.h / 2, 20, dt); }, () => { t0.soup = 0; });
    d.when(.76, () => { const t = d.t, x = t.x - Math.sin(t.rot) * t.h * .3, y = t.y - t.h / 2 + Math.cos(t.rot) * t.h * .3; snd(d, 'whoosh', .5, 1.3); snd(d, 'spit', .45, 1.2); d.sqV = -5; if (n && loose() < 5) { const o = makeFood('mix', x, y, { mix: c.L.slice(-5), lane: 776 }); o.k = .4; toMouth(o, f, .7, 120); } else { const m = mouthOf(f, P1), s = .62; for (let i = 0; i < 12; i++) drop(x + rnd(-14, 14), y + rnd(-10, 10), (m.x - x) / s + rnd(-70, 70), (m.y - y) / s - 750 * s + rnd(-60, 60), { s: 26 }); f.gape(.8, 1.6); W.after(s, () => { f.shut = .5; f.laugh(); }, f); } }).when(1.15, () => { grin(d.q, .6); voc(d, 'giggle', .4, 1.2); });
  }],
  // 솥 안에서 회오리 타기: 핑글핑글 돌다가 어질어질
  [1.7, d => {
    const c = CK(), t = d.t; if (spoonBusy(d) || !t.dip) return false; d.play(2.4, (k, T, dt) => { if (T < 1.6) { hum(d, 'stir', .5, 1.3); c.spin = Math.min(13, c.spin + 34 * dt); c.en = 6; if (chance(.6)) { const s = chance(.5) ? 1 : -1; FX.add({ k: K.drop, x: d.x + s * 40, y: MOY, vx: s * rnd(160, 420), vy: -rnd(260, 520), g: 1400, s0: 20, s1: 12, life: .8, c: c.col, aim: true, floor: 740 }); } } }); voc(d, 'ah', .4, 1.5); lip(d.q, 'mo_o', 1.5, .8); d.when(.5, () => snd(d, 'whee', .3, 1.2)).when(.9, () => snd(d, 'splash', .4, 1.2)).when(1.6, () => { dizzy(d.q, 1.5); snd(d, 'dizzy', .4, 1.2); const w = CK(); w.kv += 5; });
  }],
];
mine(is('spoon'), { box: t => mid(t.x + t.px, t.y - t.h / 2 + t.py, t.w, t.h, t.rot), at: [.5, .10], w: .9, my: .46, mw: .6, tool: 1, same: 1, no: ['toot', 'hop', 'peek'], acts: SPOON, ok: t => !(kit().lid.on && t.dip && !t.held), off: d => { const t = d.t; delete t.tick; t.w = 66; t.h = 179; }, tick: d => { const g = 1 + d.puf * .5; d.t.w = 66 * (1 + d.sq * .8) * g; d.t.h = 179 * (1 - d.sq) * g; }, fed: (d, n) => { const c = CK(); if (!c.st && !kit().lid.on) kit().def.cookIn(kit(), makeFood(n, PX(), MOY)); } });

// ================= 스툴 셋 ================= 식탁 밑에 숨어 있다가, 깨어나면 쪼그려 기어 나와 앞에 폴짝 서요. 졸리면 도로 쏙
const ease = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
W.after(0, () => { const p = W.P.kit; if (p) for (const t of W.things) if (t.place === p && t.z === 693 && t.noHit) { t.noHit = false; t.snd = 'wood'; t.inX = t.x; t.outX = t.x < p.X(900) ? p.X(846) : t.x > p.X(1100) ? p.X(1214) : p.X(1098); t.hit = (x, y) => { const o = t.wk && t.wk.bd && t.z > 700; return Math.abs(x - t.x - (o ? t.wk.bd.ox : 0)) < 70 && y < t.y + 10 && y > (o ? t.y - t.h - 8 : 690); }; } });
// 왼쪽 다리(la)와 오른쪽 다리(lb)를 번갈아 들기. 가운데 다리는 그대로
const legs = d => { d.la = d.lb = 0; d.warp = (u, v) => { const g = clamp((v - .36) / .64, 0, 1), s = Math.sign(u - .5) * clamp((Math.abs(u - .5) - .125) * 8, 0, 1), e = s < 0 ? -s * d.la : s * d.lb; M.y -= g * e * 40; M.x += g * e * Math.sign(s) * 12; }; };
const STOOL = [
  // 탭댄스: 따닥 따닥 따다닥 딱!
  [1.6, d => {
    d.play(2.4, (k, T, dt) => { d.la *= Math.exp(-13 * dt); d.lb *= Math.exp(-13 * dt); if (T < 1.75) d.oxT = Math.sin(T * 3.6) * 34; else d.oxT = 0; }); legs(d); const B = [0, .15, .36, .51, .72, .82, .92, 1.08, 1.23, 1.38, 1.48, 1.58, 1.68]; B.forEach((s, i) => d.when(s + .02, () => { const l = i % 2; if (l) d.la = 1; else d.lb = 1; d.rockV = l ? 1.5 : -1.5; d.sqV += 1.6; snd(d, l ? 'clack' : 'tok', .5, l ? 1.5 : 1.1); FX.dust(d.x + d.ox + (l ? -40 : 40), d.y, .35); if (i % 3 === 0) nod(900, d.x, i % 2 ? 180 : -180); }));
    grin(d.q, 1.6); d.when(1.85, () => { d.hop(430); d.sqV = -5; voc(d, 'ah', .4, 1.4); });
  }],
  // 공중제비 한 바퀴, 쿵! 앉은 친구들이 통통 튀어요
  [1.4, d => {
    let a = 0; d.play(1.9, (k, T) => { a = T < .28 ? 0 : ease((T - .28) / .56) * TAU; d.sqT = T < .28 ? .32 : 0; }); d.warp = (u, v) => { if (!a || a >= TAU) return; const x = (u - .5) * d.W, y = (v - .5) * d.H, c = Math.cos(a), s = Math.sin(a); M.x += x * c - y * s - x; M.y += x * s + y * c - y; }; snd(d, 'stretch', .25, 1.4);
    d.when(.28, () => { d.hop(700); d.sqT = 0; d.sqV = -6; snd(d, 'whee', .28, 1.3); lip(d.q, 'mo_o', .5, .8); for (const f of pals(d.x, 700, 3)) look(f, d.t, .9); }).when(1.25, () => { grin(d.q, .7); voc(d, 'giggle', .4); });
  }],
  // 핑그르르 돌다가 발라당, 다리를 버둥버둥, 영차 일어나기
  [1.9, d => {
    let a = 0; d.play(2.6, (k, T, dt) => { if (T < .95) d.yaw = T * T * 26; else if (d.yaw) { d.yaw = 0; } a = T < .95 ? 0 : T < 2 ? ease((T - .95) / .18) * 1.45 : (1 - ease((T - 2) / .2)) * 1.45; if (T > 1.15 && T < 2) { d.la = .5 + .5 * Math.sin(T * 26); d.lb = .5 - .5 * Math.sin(T * 26); } else { d.la = d.lb = 0; } }); legs(d); const w = d.warp; d.warp = (u, v) => { w(u, v); if (a < .01) return; const x = (u - .5) * d.W + M.x, y = (v - 1) * d.H + M.y, c = Math.cos(a), s = Math.sin(a); M.x += x * c - y * s - x - d.H * .45 * s; M.y += x * s + y * c - y - d.W * .46 * s; };
    snd(d, 'whoosh', .4, 1.2); d.when(.4, () => snd(d, 'whoosh', .4, 1.5)).when(.95, () => { dizzy(d.q, 1.2); snd(d, 'dizzy', .4, 1.2); }).when(1.12, () => { snd(d, 'flop', .5, 1.1); d.jit = .6; FX.dust(d.x + 40, d.y, 1); for (const f of pals(d.x, 600, 3)) f.laugh(); }).when(2, () => { snd(d, 'wood', .45, 1.3); d.hop(330); d.sqV = -4; }).when(2.3, () => grin(d.q, .5));
  }],
  // 꽃게처럼 옆으로 다다다다, 갔다가 다다다다
  [1.7, d => {
    const p = kit(), s = d.x > p.X(1000) ? -1 : 1, w = 210 * s; let x = 0; d.play(2.2, (k, T) => { const u = T < .8 ? ease(T / .8) : T < 1.05 ? 1 : 1 - ease((T - 1.05) / .85); x = u * w; d.oxT = x; d.ox += (x - d.ox) * .5; d.oxV = 0; const m = T < .8 || T > 1.05 && T < 1.9; d.la = m ? .5 + .5 * Math.sin(T * 44) : 0; d.lb = m ? .5 - .5 * Math.sin(T * 44) : 0; d.rockT = m ? (T < .8 ? .09 : -.09) * s : 0; }); legs(d); for (let i = 0; i < 12; i++) d.when(i < 6 ? i * .13 : 1.06 + (i - 6) * .14, () => { snd(d, 'tok', .4, 1.3 + (i % 2) * .2); if (i % 2) FX.dust(d.x + d.ox - 40 * s, d.y, .35); }); d.when(.86, () => { snd(d, 'clack', .5, 1.2); lip(d.q, 'mo_tongue', .6, 1); d.sqV = 4; const f = pals(d.x + d.ox, 300, 1)[0]; if (f) { f.tickle(); look(f, d.t, 1); } });
  }],
];
const sit = [.5, .76];   // 잠든 동안 실눈은 식탁 밑 어두운 다리 사이에서 빼꼼
mine(t => t.inX !== undefined, {
  at: sit, w: .52, my: .42, mw: .58, soft: 1, same: 1, no: ['toot', 'dizzy', 'peek'], acts: STOOL,
  on: d => { const t = d.t; d.go = 0; d.la = d.lb = 0; t.cling = (u, v, o) => { d.at(u, v); o.x += M.x; o.y += M.y; }; t.draw = R => { W.shadow(t.x + d.ox, t.y - 2, t.w * .95, .26); mesh(R, t.tx, t, d); }; }, off: d => { const t = d.t; delete t.draw; delete t.cling; t.x = t.inX; t.y = 736; t.z = 693; },
  up: d => { const q = d.q; if (q.e) q.e.to.v = .20; if (q.m) q.m.to.v = .20 + .52 * .42 * d.W / d.H; snd(d, 'wood', .45, .9); d.jit = .5; },
  tick: (d, dt) => {
    const t = d.t, g = d.q.on && !d.q.slp ? 1 : 0, a = d.go; d.go += clamp(g - a, -dt * 2.6, dt * 2.6); const u = d.go, e = ease((u - .3) / .5); d.busy = u > .001; t.x = lerp(t.inX, t.outX, e); t.y = lerp(736, 786, e); t.z = t.y > 758 ? t.y : 693; if (u > .001 && u < .97) { d.sqT = .52; if (chance(dt * 14)) snd(d, 'tok', .25, 1.5); } else if (!d.sec) d.sqT = 0;
    if (a < .97 && u >= .97 && g) { d.sqT = 0; d.hop(460); d.sqV = -8; snd(d, 'hop', .5, 1.2); FX.dust(t.x, t.y, 1); for (const f of pals(t.x, 500, 2)) { look(f, t, 1.2); f.gape(.4, 1.5); } }
  },
  land: (d, v) => { snd(d, 'wood', .5, .8); if (v < 520) return; snd(d, 'thud', .5, 1.1); W.shake(3); FX.dust(d.x - 50, d.y, 1); FX.dust(d.x + 50, d.y, 1); for (const f of pals(d.x, 700, 4)) jump(f, 380); for (const s of kit().pl) s.hv = 360; },
  fed: (d, n) => { const f = pals(d.x, 900, 1)[0]; if (loose() > 4) return; const o = makeFood(n, d.x, d.y - 110, { lane: 776 }); o.k = .3; d.sqV = 7; snd(d, 'boing', .4, 1.2); if (f) toMouth(o, f, .85, 170); else toTable(o); },
});

// ================= 식탁 ================= 등이 간지러우면 물결처럼 꿀렁. 접시와 음식과 친구가 차례로 통통
const TB = { x: 0, y: 763, w: 668, h: 206, k: 1, rot: 0 }, DOT = [.35, .18, .08], TON = [.98, .47, .52], TON2 = [.9, .33, .42], tabU = x => (x - TB.x) / 668 + .5;
const tableSoft = (d, R) => {
  const p = kit(), T = p.tabT, t = p.platT; if (!T.ready) return; W.shadow(TB.x + d.ox, 762, 668 * 1.02, .26, 46); mesh(R, T, TB, d, .388, 1, .265, 1, 4); mesh(R, T, TB, d, 0, .388, 0, .265, 4); if (p.messN) mesh(R, p.stain, TB, d, 0, .388, 0, 1, 4);
  if (t.ready) for (const s of p.pl) { d.at(tabU(s.px) - .04, .3); const a = M.y; d.at(tabU(s.px) + .04, .3); const r = Math.atan2(M.y - a, 53); d.at(tabU(s.px), .3); FX.icon(K.dot, s.px + M.x, 612 + M.y, 196, DOT, .3, r, false, .42); R.spr(t, s.px + M.x, 635 - s.hop + M.y, 138 * (2 - s.k), 62 * s.k, { ay: 1, rot: r + (s.wb > .02 ? Math.sin(W.t * 26) * .09 * s.wb : 0) }); }
};
// 식탁 위 x 자리에 놓인 것들을 톡 튕기기
const flick = (x, r, v) => { const p = kit(); for (const s of p.pl) if (Math.abs(s.px - x) < r) s.hv = Math.max(s.hv, v); for (const t of W.things) if (t.kind === 'food' && t.rest === p.tabTop && Math.abs(t.x - x) < r) { t.vy = -v; t.on = false; t.sleep = 0; } for (const s of p.seats) if (s.in && Math.abs(s.in.s.cx - x) < r) jump(s.in, v * .9); };
const TABLE = [
  // 간질간질… 꿀렁꿀렁! 물결이 끝에서 끝으로
  [1.3, d => {
    let a = 0; d.play(1.9, (k, T) => { a = T < 1.5 ? Math.min(1, T * 6) : Math.max(0, 1 - (T - 1.5) * 4); d.jit = .2; }); d.warp = (u, v) => { M.y -= a * (1 - v * .75) * 40 * Math.max(-.35, Math.sin(d.T * 11 - u * 7)); }; grin(d.q, 1.5); voc(d, 'giggle', .5, .9); snd(d, 'stretch', .3, .8);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 6; i++) d.when(.12 + j * .571 + i * .09, () => { flick(TB.x - 270 + i * 108, 60, 330); note(d, UP[i + j], .1, TB.x - 270 + i * 108); if (i % 2) snd(d, 'cup', .3, 1 + i * .06); });
  }],
  // 접시들이 도미노처럼 차례로 통 통 통, 도미솔도
  [1.7, d => {
    const p = kit(), D = p.def, S0 = [0, 1, 2, 1, 0, 1, 2]; d.play(2.2, (k, T) => { d.benT = 0; }); S0.forEach((n, i) => d.when(.03 + i * .2, () => { const s = p.pl[n]; D.dish(p, s, .85 * hush(s.px)); s.hv = 440; d.rockV = (n - 1) * .22; d.sqV += .5; FX.stars(s.px, 590, 3, { sp: 260, s: 18 }); const f = p.seats[n].in; if (f) jump(f, 360); }));
    d.when(1.5, () => { d.sqV = -1.6; W.shake(3); snd(d, 'tada', .4, 1.1); for (const s of p.pl) { s.hv = 520; s.wb = 1; FX.ring(s.px, 610, 190, WH, .35, .8); } flick(TB.x, 400, 420); grin(d.q, .8); });
  }],
  // 다그닥 다그닥 말타기
  [1.7, d => {
    d.play(2.3, (k, T) => { if (T > 1.8) { d.rockT = 0; return; } d.rockT = Math.sin(T * 13.5) * .06; d.oxT = Math.sin(T * 6.7) * 16; }); for (let i = 0; i < 8; i++) d.when(i * .232, () => { snd(d, 'tok', .55, i % 2 ? .75 : 1); W.after(.08, () => snd(d, 'clack', .4, i % 2 ? .9 : 1.2), d); d.sqV = 1.2; const s = i % 2 ? 1 : -1; flick(TB.x + s * 214, 150, 280); FX.dust(TB.x + s * 280, 762, .7); }); d.when(.1, () => voc(d, 'ah', .4, 1.3)).when(1.86, () => { d.hop(430); d.sqV = -2; }).when(2.2, () => { grin(d.q, .6); voc(d, 'giggle', .4); for (const s of kit().seats) if (s.in) s.in.laugh(true); });
  }],
  // 혀를 쭉 내밀어 접시와 얼룩을 스으윽 핥아요. 깨끗!
  [1.5, d => {
    const p = kit(), D = p.def, q = d.q; let a = 0, x = 0, sp = 0; d.play(2, (k, T) => { a = ease(T / .22) * (1 - ease((T - 1.45) / .25)); const u = clamp((T - .25) / 1.1, 0, 1); x = TB.x + Math.sin(u * TAU) * 292; if (T > .25 && T < 1.36) { d.oxT = Math.sin(u * TAU) * 14; if (p.messN) for (let j = 0; j < 3; j++) D.wipe(p, x, 577 + j * 22, 0); for (const s of p.pl) if (Math.abs(s.px - x) < 26 && s.hv <= 0 && s.hop <= 0) { s.hv = 230; s.wb = .6; FX.sparkle(s.px, 604, 4, 46); snd(d, 'sparkle', .3, 1.2, s.px); } } else d.oxT = 0; });
    d.paint = R => { if (a < .02) return; const m = lipAt(q), tx = lerp(m.x, x, a), ty = lerp(m.y, 606, a); for (let i = 0; i < 9; i++) { const u = i / 8, w = 1 - u, bx = lerp(m.x, tx, .55), by = m.y + 34 * a; LT[i * 2] = w * w * m.x + 2 * w * u * bx + u * u * tx; LT[i * 2 + 1] = w * w * m.y + 2 * w * u * by + u * u * ty; } R.line(LT, 9, 30, col(TON2[0], TON2[1], TON2[2]), 62); R.line(LT, 9, 22, col(TON[0], TON[1], TON[2]), 52); FX.icon(K.ball, tx, ty, 66, TON, 1, 0, false, .8); FX.icon(K.ball, tx - 8, ty - 8, 20, WH, .5); };
    lip(q, 'mo_o', 1.6, 1); for (let i = 0; i < 4; i++) d.when(.25 + i * .29, () => snd(d, 'slurp', .45, .9 + (i % 2) * .2)); d.when(1.5, () => { snd(d, 'gulp', .4, .9); for (const s of p.seats) if (s.in && chance(.6)) s.in.laugh(); }).when(1.7, () => { grin(q, .7); voc(d, 'hum', .4); });
  }],
  // 시소: 이쪽으로 기우뚱, 저쪽으로 기우뚱. 음식이 주르륵 미끄러져 친구 입으로 쏙
  [2, d => {
    const p = kit(); d.play(2.5, (k, T) => { d.rockT = T < .85 ? -.105 : T < 1.75 ? .105 : 0; }); const slide = s => { snd(d, 'creak', .4, s > 0 ? 1.1 : .9); snd(d, 'slide', .3, 1.1); for (const q of p.seats) if (q.in) { q.in.s.push(s * 210, 0); q.in.s.wobble(s * 260); q.in.shut = .2; } const f = p.seats[s > 0 ? 2 : 0].in || p.seats[1].in; let n = 0; for (const t of W.things) if (n < 1 && f && t.kind === 'food' && t.rest === p.tabTop && !t.held && !t.auto && !t.fly && !f.eff.get('meal')) { n++; toMouth(t, f, .7, 40); } for (const c of p.pl) c.wb = .8; }; d.when(.12, () => slide(-1)).when(.98, () => slide(1)).when(1.8, () => { d.hop(300); voc(d, 'giggle', .45); grin(d.q, .6); }); voc(d, 'ah', .4, .9);
  }],
];
mine(is('tabB'), {
  box: () => { TB.x = kit().X(1000); return mid(TB.x, 660, 668, 206); }, at: [.5, .45], w: .138, my: .34, mw: .56, soft: 1, acts: TABLE, same: 1, no: ['toot', 'hop', 'peek'],
  on: d => { const l = kit().layers.find(o => o.z === 712), a = l.draw; l.draw = R => d.calm ? a(R) : tableSoft(d, R); d.un = () => { l.draw = a; }; }, off: d => d.un(), move: (d, kv, vr) => { d.sqV -= kv * .06; d.rockV += vr * .12; },
  land: (d, v) => { if (v < 200) return; snd(d, 'thud', .5, .9); snd(d, 'cup', .4); W.shake(3); FX.dust(TB.x - 280, 762, 1); FX.dust(TB.x + 280, 762, 1); flick(TB.x, 400, 330); },
  // 하나를 먹으면 친구들 접시마다 하나씩 뿅뿅뿅
  fed: (d, n) => { const p = kit(); p.pl.forEach((s, i) => W.after(i * .22, () => { if (s.in || !p.seats[i].in || loose() > 5) return; const o = makeFood(n, s.px, 600, { lane: 714 }); o.k = .2; o.put(s); s.hv = 330; snd(d, 'ding', .4, 1 + i * .2); FX.poof(s.px, 590, .7); }, d)); d.sqV = -1; grin(d.q, 1); },
});

// ================= 화분 ================= 자란 식물은 머리카락. 창가에서 식탁 빈자리로 폴짝 내려와 커다랗게 놀고, 끝나면 도로 올라가요. 먹여 주면 그 음식이 심겨서 자라요
const LEAFY = [[.45, .8, .35], [.62, .88, .4], [.3, .66, .32]], isPot = t => { const p = W.P.kit; return !!p && t.place === p && !!t.fr && !!t.sow; }, isCan = t => t.place === W.P.kit && !!t.tx && !!t.tx.url && t.tx.url.endsWith('wcan.webp'), VW = [0, 0, 0, 0];
// 놀 자리: 친구도 음식도 없는 식탁 위 x
const free = () => { const p = kit(), ok = (x, r) => !W.things.some(t => t.kind === 'food' && !t.cell && Math.abs(t.x - x) < r && t.y > 420) && !W.things.some(b => b.st > 0 && Math.abs(b.gx - x) < r); for (const i of [1, 0, 2]) if (!p.seats[i].in && ok(p.pl[i].px, 110)) return p.pl[i].px; for (const x of [893, 1107]) if (ok(p.X(x), 100)) return p.X(x); return p.X(1000); };
const down = (d, sec, f, end) => { d.play(sec, f, end); d.stT = 1; d.gx = free(); snd(d, 'whoosh', .25, 1.4); d.when(sec - .3, () => { d.stT = 0; }); return d; }, headY = d => d.t.y - (d.t.y - d.t.top) * d.gk;
const POTTY = [
  // 머리카락이 쑤우욱! 찰칵찰칵 이발하고 말끔
  [2.1, d => {
    const t = d.t, q = d.q; if (!t.id) { t.sow(pick(NAMES)); d.sqV = 5; snd(d, 'rustle', .4, 1.3); return; } let H = 1; down(d, 2.8, (k, T, dt) => { const n = T < .4 ? 1 : T < 1.1 ? 1 + 1.3 * ease((T - .4) / .4) + .08 * Math.sin(T * 30) : T < 1.4 ? 1.8 : T < 1.7 ? 1.4 : 1; H += (n - H) * Math.min(1, dt * 24); t.H = 96 * H; t.a = Math.max(t.a, .6); if (T > .6 && T < 1.7) t.bv += Math.sin(T * 34) * dt * 34; }, () => { t.H = 96; });
    for (const f of pals(d.gx, 620, 3)) look(f, { x: d.gx, y: 260 }, 2); d.when(.4, () => { snd(d, 'grow', .33, 1.3); lip(q, 'mo_o', .7, .7); d.sqV = -4; for (const f of pals(d.gx, 620, 3)) f.gape(.7, 1.5); }); for (let i = 0; i < 3; i++) d.when(1.1 + i * .3, () => { const y = headY(d) - 140 * [2.0, 1.6, 1.2][i]; snd(d, 'clack', .5, 1.7); W.after(.07, () => snd(d, 'click', .5, 1.4), d); blink(q, .16); d.sqV = 3; FX.burst(K.leaf, d.x, y, 11, { sp: 380, wd: 6.2, s: 40, s1: 32, g: 520, dr: 1.6, life: 1.4, vr: 6, wob: 30, cs: LEAFY }); }); d.when(2.05, () => { t.bv += 3; FX.sparkle(d.x, headY(d) - 90, 9, 90); snd(d, 'sparkle', .4, 1.2); grin(q, .7); voc(d, 'hum', .4, 1.2); });
  }],
  // 열매가 있으면 친구에게 휙!(먹을 것은 입으로, 오리·입욕제·장난감 열매는 친구 앞으로 퐁) 없으면 꽃가루가 간질간질… 에취!
  [1.5, d => {
    const t = d.t, q = d.q, f = pals(d.x, 700, 3).find(f => !f.eff.get('meal')); if (t.ripe && loose() < 5 && f) { const i = t.fr.findIndex(f => f.on && f.k > .8); d.play(1.4, (k, T, dt) => { if (T < .4) t.b += (-.75 - t.b) * Math.min(1, dt * 12); }); snd(d, 'stretch', .35, 1.4); look(f, { x: d.x, y: 100 }, 1.2); d.when(.42, () => { if (!t.fr[i].on) return; const o = t.pull(i); o.potT = W.t + 3; t.b = .2; t.bv = 11; snd(d, 'whoosh', .45, 1.4); d.sqV = -4; if (o.flyTo) toMouth(o, f, .7, 110); else { const s = clamp(f.s.cx - o.x, -420, 420); o.vx = s * 1.1; o.vy = -300; o.vr = s * .012; o.on = false; o.sleep = 0; } }).when(.9, () => { grin(q, .7); voc(d, 'giggle', .4); }); return; }
    down(d, 2.4, (k, T, dt) => { if (T < 1.15) { t.bv += Math.sin(T * 50) * dt * 60; if (chance(.4)) FX.add({ k: K.ball, x: d.x + rnd(-90, 90), y: headY(d) - rnd(60, 170), vy: 50, s0: 14, s1: 14, life: .7, c: [1, .86, .25], wob: 20, fout: .4 }); } d.sqT = T > .4 && T < 1.15 ? -.14 : 0; }); d.when(.35, () => { voc(d, 'ah', .4, 1.2); lip(q, 'mo_o', .8, .6); }).when(1.15, () => { d.sqT = 0; d.sqV = 7; t.bv = 12; voc(d, 'sneeze', .55, 1.2); blink(q, .5); lip(q, 'mo_teeth', .4, .8); FX.burst([K.ball, K.dot, K.petal], d.x, headY(d) - 60, 40, { sp: 900, wd: 5, s: 28, s1: 16, g: 300, dr: 1.4, life: 1.5, cs: [[1, .86, .25], [1, .94, .55], [1, .74, .3]] }); FX.poof(d.x, headY(d) - 70, 1.8, [1, .95, .6]); for (const f of pals(d.x, 620, 2)) W.after(.3 + rnd(.3), () => f.sneeze(), f); });
  }],
  // 엉덩이춤: 머리카락을 찰랑찰랑
  [1.8, d => { const t = d.t; down(d, 2.6, (k, T, dt) => { if (T > .35 && T < 2.2) { t.b = Math.sin(T * 9.2) * .9; t.bv = 0; d.oxT = Math.sin(T * 9.2) * -34; } else d.oxT = 0; }); d.when(.35, () => grin(d.q, 1.8)); for (let i = 0; i < 11; i++) d.when(.35 + i * .17, () => { note(d, [0, 7, 4, 7][i % 4] + (i > 5 ? 2 : 0), .13); if (i % 2 === 0) { snd(d, 'rustle', .4, 1.1 + (i % 4) * .1); d.hop(230); d.sqV = -2; FX.notes(d.x + (i % 4 ? 90 : -90), headY(d) - 90, 1); } for (const f of pals(d.x, 700, 4)) f.s.wobble(i % 2 ? 190 : -190); }); }],
  // 옆의 물뿌리개를 불러서 꿀꺽꿀꺽 마시고 쑥쑥
  [2.4, d => {
    const p = kit(), t = d.t, c = W.things.find(isCan); if (!c || c.held || c.ptr || c.slot || c.fixed || Math.abs(c.x - c.home.x) > 60) return false; let n = 0; const back = () => { delete c.tick; c.fixed = false; c.z = c.lane; c.w = 116; c.h = 88; c.x = c.home.x; c.y = c.home.y; c.rot = 0; c.vx = c.vy = 0; c.sleep = 0; };
    down(d, 3, null, back); c.tick = dt => { const T = d.T, g = d.gk; if (c.held || c.ptr) { d.end = null; delete c.tick; c.fixed = false; c.w = 116; c.h = 88; d.stop(); return; } c.fixed = true; c.z = 2301; c.w = 116 * g; c.h = 88 * g; if (T < 2.3) { to(c, t.x + 92 * g, t.y - 168 * g, 12, dt); turn(c, T > .65 ? -.72 : 0, 10, dt); } else { to(c, c.home.x, c.home.y, 13, dt); turn(c, 0, 12, dt); } if (T < .8 || T > 2.1) return; n += dt * 40; while (n > 1) { n--; drop(c.x - 50 * g + rnd(-14, 14), c.y - 26 * g + rnd(-8, 8), -70 + rnd(-40, 40), 120, { s: 28 }); } if (t.g < 1) t.g = Math.min(1, t.g + dt * .28); };
    d.when(.4, () => snd(d, 'clink', .4, 1.1)).when(.7, () => { lip(d.q, 'mo_o', 1.35, .9); snd(d, 'pour', .4, 1.3); }); for (let i = 0; i < 4; i++) d.when(1 + i * .27, () => { snd(d, 'gulp', .45, 1.2 + i * .1); d.sqV = i % 2 ? 4 : -4; t.wet = 1; t.bv += i % 2 ? 1.6 : -1.6; }); d.when(2.25, () => { t.av += 1.6; FX.sparkle(d.x, headY(d) - 90, 10, 90); voc(d, 'ah', .4, 1.3); grin(d.q, .7); });
  }],
];
mine(isPot, {
  box: t => { const d = t.wk && t.wk.bd, a = d ? d.sq : 0, g = d ? d.gk : 1; return mid(t.x, t.y - t.h * t.k * g / 2, t.w * (2 - t.k) * g, t.h * t.k * g); }, at: [.5, .52], w: .58, my: .44, mw: .62, acts: POTTY, same: 1, no: ['toot', 'peek'],
  on: d => { const t = d.t, P = Object.getPrototypeOf(t); d.bx = t.x; d.by = t.y; d.gk = 1; t.draw = R => { const V = R.view, s = d.gk; if (s < 1.01) { P.draw.call(t, R); return; } R.flush(); for (let i = 0; i < 4; i++) VW[i] = V[i]; V[0] = t.x - (t.x - V[0]) / s; V[1] = t.y - (t.y - V[1]) / s; V[2] *= s; V[3] *= s; P.draw.call(t, R); R.flush(); for (let i = 0; i < 4; i++) V[i] = VW[i]; }; },
  off: d => { const t = d.t; delete t.draw; t.x = d.bx; t.y = d.by; t.z = 566; t.H = 96; }, move: (d, kv, vr) => { d.t.kv += kv; d.t.bv += vr * 5; },
  tick: (d, dt) => { const t = d.t, e = ease(d.st); d.gk = lerp(1, 1.6, e); t.x = lerp(d.bx, d.gx, e) + d.ox; t.y = lerp(d.by, 634, e) - Math.sin(e * Math.PI) * 90 + d.oy; t.z = d.st > .05 ? 2300 : 566; if (d.sqV) { t.kv -= d.sqV * .9; d.sqV = 0; } d.sq = 0; if (d.st === 1 && d.s0 < 1) { t.kv -= 6; snd(d, 'cup', .4, .8); FX.dust(t.x, 634, .8); } d.s0 = d.st; },
  fed: (d, n) => { const t = d.t; down(d, 2.6); d.when(.4, () => { t.sow(n); t.kv += 8; snd(d, 'magic', .4, 1.2); }).when(1.45, () => { if (t.id === n) { t.g = Math.max(t.g, .75); FX.sparkle(t.x, headY(d) - 80, 9, 90); } }); for (const f of pals(d.gx, 620, 2)) look(f, t, 2); },
});

// ================= 물뿌리개 ================= 주둥이가 코예요. 이것도 식탁으로 내려와 커다랗게 놀아요. 도구라서 언제든 집어서 물을 줄 수 있어요
// 코끝 자리 → NZ
const NZ = { x: 0, y: 0 }, snoot = d => { d.at0(); d.at(.06, .34); const r = d.t.rot, c = Math.cos(r), n = Math.sin(r), X = -.44 * d.W + M.x, Y = -.66 * d.H + M.y; NZ.x = d.x + X * c - Y * n; NZ.y = d.y + X * n + Y * c; return NZ; };
const wcBusy = d => { const t = d.t; return t.held || t.ptr && t.ptr.mode === 'drag' || t.slot || t.ins || t.fixed || Math.abs(t.x - t.home.x) > 90 || Math.abs(t.y - t.home.y) > 90; };
const stage = (d, sec, f) => { const t = d.t, H = t.home; t.fixed = true; t.on = false; drive(d, 'tick', sec, (t, T, dt) => { t.z = 2300; if (T > sec - .42) { d.gT = 1; to(t, H.x, H.y, 13, dt); turn(t, 0, 13, dt); d.yaw = 0; } else { d.gT = 1.6; f(t, T, dt); } }, () => { d.gT = 1; d.yaw = 0; t.fixed = false; if (!t.held && !t.ptr) { t.x = H.x; t.y = H.y; t.rot = t.vr = 0; } t.z = t.lane; t.vx = t.vy = 0; t.on = false; t.sleep = 0; }); d.gx = free(); snd(d, 'whoosh', .25, 1.3); return d; };
const jet = (d, n, vx, vy, w, c, s = 31) => { const z = snoot(d); for (let i = 0; i < n; i++) drop(z.x + rnd(-9, 9), z.y + rnd(-9, 9), vx + rnd(-w, w), vy + rnd(-w, w), { s, c: c && c.slice() }); };
const WATER = [
  // 코를 들고 친구 얼굴에 푸우우— 그러고는 코를 훌쩍
  [1.7, d => {
    if (wcBusy(d)) return false; const f = pals(kit().X(960), 620, 2)[0]; if (!f) return false; const C = d.juice; let n = 0; stage(d, 2.8, (t, T, dt) => {
      const right = f.s.cx > d.gx; d.yaw = right ? Math.PI * ease(T / .3) : 0; to(t, d.gx + (right ? -26 : 26), 634, 11, dt); turn(t, (right ? -1 : 1) * (T < .62 ? .42 : .14), 12, dt); if (T < .62 || T > 1.6) return; n += dt * 58; const k = n | 0; n -= k; if (k) { const m = mouthOf(f, P1), z = snoot(d), s = .42; jet(d, k, (m.x - z.x) / s, (m.y - 24 - z.y) / s - 750 * s, 60, C); } });
    look(f, d.t, 2); d.when(.2, () => { d.pufT = .7; snd(d, 'stretch', .3, 1.3); }).when(.62, () => { d.pufT = 0; d.pufV = -8; snd(d, 'spray', .45, 1.1); snd(d, 'spout', .3, 1.4); }).when(1.05, () => { f.shut = .7; f.gape(.5, 1.4); }).when(1.6, () => { f.shakeOff(); f.laugh(); }).when(1.75, () => { snd(d, 'snort', .5, 1.2); d.sqV = -6; blink(d.q, .2); }).when(2.05, () => { snd(d, 'snort', .5, 1.45); d.sqV = -6; }).when(2.3, () => { grin(d.q, .6); voc(d, 'giggle', .4); });
  }],
  // 콧물 방울이 부우웅 커졌다가 진짜 비눗방울로 둥실
  [1.9, d => {
    if (wcBusy(d) || bubbleCount() > 12) return false; let g = 0; stage(d, 2.7, (t, T, dt) => { g = T > .35 && T < 1.65 ? (.4 + .6 * ease((T - .35) / 1.3)) * Math.min(1, (T - .35) * 4) * (1 + .2 * Math.sin(T * 9)) : 0; to(t, d.gx + 40, 634, 11, dt); turn(t, Math.sin(T * 9) * .06, 10, dt); d.pufT = .3 * Math.sin(T * 9); });
    d.paint = R => { if (g <= .05) return; const z = snoot(d), s = 170 * g; FX.icon(K.ball, z.x - s * .42, z.y + s * .1, s, [.75, .95, 1], .6); FX.icon(K.bubble, z.x - s * .42, z.y + s * .1, s * 1.08, WH, 1); }; d.when(.35, () => { voc(d, 'snore', .3, 1.4); blink(d.q, 1.3); }).when(.95, () => voc(d, 'yawn', .3, 1.5)).when(1.65, () => { const z = snoot(d); for (let i = 0; i < 3; i++) W.add(new Bubble(z.x - 60 - i * 44, z.y + 10 - i * 44, [60, 36, 26][i], -rnd(40, 120) * (i % 2 ? -1 : 1), -rnd(50, 110))); snd(d, 'bubpop', .45, .8); lip(d.q, 'mo_o', .4, .8); d.sqV = 8; blink(d.q, .1); FX.ring(z.x - 60, z.y + 10, 260, WH, .3, .8); for (const f of pals(d.x, 620, 3)) { f.gape(.4, 1.4); f.shut = .2; } }).when(2.1, () => { grin(d.q, .5); voc(d, 'giggle', .35); });
  }],
  // 코를 하늘로! 분수처럼 쏴아, 저도 친구도 흠뻑 젖어 부르르
  [1.9, d => {
    if (wcBusy(d)) return false; let n = 0; stage(d, 2.8, (t, T, dt) => { to(t, d.gx + 30, 634, 11, dt); if (T < 1.75) turn(t, T < .3 ? 0 : 1.15 + Math.sin(T * 11) * .07, 13, dt); else turn(t, Math.sin(T * 48) * .16, 24, dt); if (T < .55 || T > 1.65) return; n += dt * 60; const k = n | 0; n -= k; if (k) jet(d, k, Math.sin(T * 8) * 250, -rnd(760, 980), 60, d.juice); });
    d.when(.35, () => snd(d, 'clink', .4, .9)).when(.55, () => { snd(d, 'spout', .5, 1.2); lip(d.q, 'mo_o', 1, .8); for (const f of pals(d.x, 620, 3)) { look(f, { x: d.x, y: 120 }, 1.2); f.gape(.6, 1.4); } }).when(1.1, () => snd(d, 'splash', .4)).when(1.75, () => { snd(d, 'shake', .4, 1.4); blink(d.q, .5); for (let i = 0; i < 16; i++) drop(d.x + rnd(-60, 60), d.y - 80, rnd(-460, 460), -rnd(100, 420), { s: 24, c: d.juice && d.juice.slice() }); for (const f of pals(d.x, 620, 2)) f.laugh(); }).when(2.25, () => { grin(d.q, .5); voc(d, 'giggle', .4); });
  }],
  // 빙글빙글 스프링클러! 부엌 가운데로 날아올라 비를 뿌려요
  [2.1, d => {
    if (wcBusy(d)) return false; const p = kit(); let n = 0, a = 0; stage(d, 2.9, (t, T, dt) => { const g = ease(T / .45); to(t, lerp(t.home.x, p.X(960), g), lerp(t.home.y, 330, g) + Math.sin(T * 8) * 10, 14, dt); a += dt * (T < .4 ? 0 : 12); t.rot = a % TAU; t.vr = 0; if (T < .5 || T > 2.3) return; n += dt * 64; const k = n | 0; n -= k; if (k) { const z = snoot(d); jet(d, k, (z.x - t.x) * 6.5, (z.y - t.y + t.h / 2) * 4.5 - 160, 50, d.juice); } });
    d.when(.45, () => { snd(d, 'spray', .45, .9); lip(d.q, 'mo_o', 1.7, .8); for (const f of pals(d.x, 800, 4)) { look(f, d.t, 1.6); f.gape(.6, 1.5); } }).when(1.1, () => snd(d, 'spray', .4, 1.1)).when(1.75, () => { snd(d, 'spray', .4, .95); for (const f of pals(d.x, 800, 4)) f.laugh(); }).when(2.45, () => { d.t.rot = 0; dizzy(d.q, 1.3); snd(d, 'dizzy', .4, 1.2); });
  }],
];
mine(isCan, {
  box: t => mid(t.x, t.y - t.h * t.k / 2, t.w * (2 - t.k), t.h * t.k, t.rot), at: [.59, .50], w: .44, my: .46, mw: .62, tool: 1, soft: 1, both: 1, same: 1, no: ['toot', 'hop', 'peek'], acts: WATER,
  on: d => { const t = d.t; d.juice = null; d.jt = 0; d.gk = d.gT = 1; t.paint = R => mesh(R, t.tx, d.at0(), d); }, off: d => { const t = d.t; delete t.paint; t.w = 116; t.h = 88; }, tick: (d, dt) => { const t = d.t; d.gk += (d.gT - d.gk) * Math.min(1, dt * 9); if (d.gk !== 1) { if (Math.abs(d.gk - 1) < .004 && d.gT === 1) d.gk = 1; t.w = 116 * d.gk; t.h = 88 * d.gk; } if (d.juice && W.t > d.jt) d.juice = null; }, move: (d, kv, vr) => { d.t.kv += kv; if (!d.t.fixed) d.t.vr += vr; },
  fed: (d, n) => { d.juice = FOODS[n].c[0].slice(); d.jt = W.t + 14; if (WATER[0][1](d) === false) WATER[2][1](d); },   // 먹은 음식 색 주스가 나와요
});

// ================= 쓰레기통 ================= 이미 눈이 있고 잘 먹으니 얼굴은 붙이지 않고 장난만
const CAN = [
  // 뚜껑 캐스터네츠: 짝짝 짝짝짝, 친구들도 박자에 맞춰
  [1.6, d => { const b = d.t; d.play(2); [0, .2, .4, .52, .64, .86, 1.06, 1.26, 1.38, 1.5].forEach((s, i) => d.when(s, () => { b.o = .95; b.ov = -13; b.kv += i % 2 ? 4 : -4; b.lx = i % 2 ? 1 : -1; snd(d, 'clack', .5, i % 2 ? 1.3 : 1); if (i % 3 === 0) { snd(d, 'can', .35, 1.3); FX.notes(b.x, b.y - 150, 1); } nod(1300, d.x, i % 2 ? 210 : -210); })); d.when(1.7, () => { b.ov = 15; snd(d, 'tada', .35, 1.2); }); }],
  // 잠망경: 목을 쭈우욱 빼고 이쪽저쪽 두리번, 친구랑 눈이 마주치면 쏙
  [1.8, d => { const b = d.t; let k = 1; d.play(2.3, (u, T, dt) => { const n = T < 1.7 ? 1.62 : 1; k += (n - k) * Math.min(1, dt * (T < 1.7 ? 9 : 22)); if (T < 1.95) { b.k = 1 + (k - 1) * .68; b.kv = 0; b.fz = 1 + (k - 1) * .55; } b.lx = T < .4 ? 0 : T < .85 ? -1.6 : T < 1.4 ? 1.6 : -1.2; b.ly = -.2; }); snd(d, 'stretch', .4, .8); d.when(.45, () => { snd(d, 'squeak', .35, 1.1); voc(d, 'hum', .4); }).when(.9, () => snd(d, 'squeak', .35, 1.3)).when(1.7, () => { snd(d, 'lid', .5, 1.1); b.kv = -8; const f = pals(b.x, 900, 1)[0]; if (f) { look(f, { x: b.x, y: b.y - 120 }, 1.4); f.laugh(); } }).when(2, () => { b.boing(-7); b.ov = 12; voc(d, 'giggle', .4); }); }],
  // 켁, 켁… 콜록! 색종이가 펑
  [1.5, d => { const b = d.t; d.play(2, (k, T) => { if (T < .9) { b.fz = 1 + T * .22; b.lx = Math.sin(T * 40) * .4; } }); for (let i = 0; i < 3; i++) d.when(i * .28, () => { b.ov = 9; b.kv = -6; b.ez = .5; voc(d, 'ah', .35, .9 + i * .15); snd(d, 'can', .3, .8 + i * .1); FX.burst(K.paper, b.x, b.y - 120, 2, { sp: 240, wd: 1, s: 18, g: 700, life: .9, vr: 8, cs: HUE }); }); d.when(.9, () => { b.ov = 20; b.kv = 10; voc(d, 'sneeze', .55); snd(d, 'poof', .5, 1.1); snd(d, 'paper', .4, 1.2); FX.confetti(b.x - 10, b.y - 120, 46, { an: -1.9, wd: 1.5 }); for (const f of pals(b.x, 1000, 4)) { jump(f, 300); W.after(.3, () => f.laugh(), f); } }).when(1.6, () => { b.ez = 1; voc(d, 'giggle', .4); }); }],
  // 로켓처럼 부르르르… 슈웅 폴짝, 쿵
  [1.4, d => { const b = d.t; d.play(1.9, (k, T) => { if (T < .5) { d.jit = 1; b.k = 1 - .3 * T * 1.6; b.kv = 0; } if (T < .5 && chance(.6)) FX.dust(b.x, b.y, .5); if (T > .5 && d.oy < -20 && d.oyV < 200) FX.add({ k: K.puff, x: b.x + rnd(-20, 20), y: b.y + 4, vx: rnd(-50, 50), vy: rnd(120, 260), dr: 2, s0: 34, s1: 90, life: .6, c: WH, a: .85, fout: .6 }); b.ly = d.oy < 0 ? 1.4 : 0; }); snd(d, 'shake', .4, 1.2); d.when(.5, () => { d.hop(860); b.kv = 12; b.ov = 10; snd(d, 'whoosh', .5, 1.1); snd(d, 'whee', .25, 1.2); for (const f of pals(b.x, 1000, 3)) look(f, b, 1); }); }],
];
mine(is('can'), {
  bare: true, at: [.5, .3], acts: CAN, same: 1, no: ['sneeze', 'hop'], on: d => { d.by = d.t.y; }, off: d => { d.t.y = d.by; }, tick: d => { d.t.y = d.by + d.oy; },
  land: (d, v) => { const b = d.t; b.boing(-9); b.ov = 16; snd(d, 'thud', .5, 1); snd(d, 'can', .5, .8); if (v > 600) { W.shake(4); FX.dust(b.x - 50, d.by, 1); FX.dust(b.x + 50, d.by, 1); for (const f of pals(b.x, 900, 4)) jump(f, 360); for (const s of kit().pl) s.hv = 300; } },
});

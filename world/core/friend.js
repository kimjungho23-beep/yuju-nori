// 친구: 말랑한 몸(Soft) + 피부(Skin) + 마음 + 성격
// 손짓: 톡 / 몸 위에서 왔다 갔다 = 문지르기(쓰다듬기) / 몸 밖으로 끌면 = 집기 / 배를 꾹 = 참았다 퐁
import { W, Thing, clamp, lerp, rnd, pick, chance, G } from './world.js';
import { Soft } from './soft.js';
import { Skin, loadSheet } from './skin.js';
import { FX, K } from './fx.js';
import { S } from './sound.js';
import { V, J } from './voice.js';
import { col } from './gl.js';

// h 키, wt 몸무게(1=보통), hop 뛰는 높이, sp 걷는 빠르기, sea 바다 친구, love 좋아하는 음식, joy 좋아하는 일, kk 단단함(작을수록 말랑)
export const SIZE = 1.38;
// 곁(900 안)에서 자는 친구가 있으면 울음과 재주 소리를 줄이는 곱
export const quiet = x => W.friends.some(q => q.mode === 'sleep' && Math.abs(q.s.cx - x) < 900) ? .45 : 1;
export const CAST = {
  yuju: { h: 232, wt: 1, hop: 1, sp: 1, love: ['cake', 'cotton'], joy: ['music', 'water'], kk: .1 },
  rabbit: { h: 200, wt: .7, hop: 1.75, sp: 1.25, love: ['melon', 'cookie'], joy: ['ball'], kk: .085 },
  puppy: { h: 190, wt: .9, hop: 1.15, sp: 1.35, love: ['goguma', 'cheese'], joy: ['ball', 'mud'], kk: .085 },
  cat: { h: 196, wt: .8, hop: 1.35, sp: 1.1, love: ['milk', 'cheese'], joy: ['nap', 'box'], hate: 'water', kk: .08 },
  bear: { h: 216, wt: 1.9, hop: .7, sp: .75, love: ['honey', 'goguma'], joy: ['nap', 'music'], kk: .09 },
  panda: { h: 206, wt: 1.6, hop: .7, sp: .7, love: ['goguma', 'tteok'], joy: ['nap'], kk: .09 },
  elephant: { h: 240, wt: 3.4, hop: .5, sp: .65, love: ['melon', 'popcorn'], joy: ['water', 'mud'], kk: .1 },
  pig: { h: 196, wt: 1.3, hop: .8, sp: .9, love: ['corn', 'goguma'], joy: ['mud'], kk: .075 },
  chick: { h: 146, wt: .3, hop: 1.1, sp: 1.2, love: ['corn', 'popcorn'], joy: ['music'], kk: .08 },
  sheep: { h: 194, wt: 1.1, hop: .9, sp: .85, love: ['cotton', 'milk'], joy: ['nap'], kk: .07 },
  lion: { h: 214, wt: 1.7, hop: .95, sp: .95, love: ['cake', 'cheese'], joy: ['music', 'nap'], kk: .09 },
  tiger: { h: 208, wt: 1.6, hop: 1.1, sp: 1.1, love: ['tteok', 'pepper'], joy: ['water', 'ball'], kk: .09 },
  monkey: { h: 198, wt: .8, hop: 1.5, sp: 1.3, love: ['lolly', 'star'], joy: ['music', 'ball'], kk: .08 },
  fox: { h: 196, wt: .8, hop: 1.25, sp: 1.2, love: ['jelly', 'melon'], joy: ['ball'], kk: .085 },
  squirrel: { h: 176, wt: .45, hop: 1.4, sp: 1.45, love: ['cookie', 'corn'], joy: ['ball'], kk: .08 },
  raccoon: { h: 192, wt: .95, hop: 1, sp: 1, love: ['cotton', 'cookie'], joy: ['water'], kk: .085 },
  deer: { h: 206, wt: 1, hop: 1.3, sp: 1.15, love: ['melon', 'rice'], joy: ['music'], kk: .095 },
  giraffe: { h: 250, wt: 2.1, hop: .7, sp: .8, love: ['melon', 'popcorn'], joy: ['music'], kk: .095 },
  koala: { h: 188, wt: .9, hop: .7, sp: .55, love: ['cookie', 'honey'], joy: ['nap'], kk: .08 },
  penguin: { h: 196, wt: 1, hop: .65, sp: .8, sea: true, love: ['cone', 'rice'], joy: ['water', 'music'], kk: .085 },
  shark: { h: 200, wt: 1.6, hop: .8, sp: .85, sea: true, love: ['jelly', 'cone'], joy: ['water'], kk: .08 },
  whale: { h: 214, wt: 3, hop: .5, sp: .6, sea: true, love: ['cone', 'popcorn'], joy: ['water', 'music'], kk: .085 },
  octo: { h: 194, wt: .8, hop: .7, sp: .7, sea: true, love: ['lolly', 'tteok'], joy: ['water', 'music'], kk: .06 },
  turtle: { h: 162, wt: 1.2, hop: .45, sp: .45, sea: true, love: ['rice', 'star'], joy: ['nap', 'water'], kk: .09 },
  crab: { h: 164, wt: .7, hop: .5, sp: 1.2, sea: true, love: ['corn', 'rice'], joy: ['water', 'music'], kk: .1 },
  fish: { h: 172, wt: .5, hop: .9, sp: .8, sea: true, love: ['popcorn', 'jelly'], joy: ['water'], kk: .075 },
  dolphin: { h: 202, wt: 1.5, hop: 1.2, sp: 1, sea: true, love: ['cone', 'star'], joy: ['water', 'ball'], kk: .08 },
};
export const IDS = Object.keys(CAST);
let META = null; export const meta = id => META[id];
export async function loadMeta() { META = META || await (await fetch('world/fr.json')).json(); return META; }
// 친구마다 하나뿐인 재주(powers.js가 채워요). 이름표: tap hold rub idle land thrown shaken water wet update draw
export const POW = {};
const P1 = {}, P2 = {}, P3 = {}, LIGHT = { x: -.5, y: -.75, r: 1, g: 1, b: 1, rim: .26, spec: .08 };
// 얼굴(눈·코·입)이 들어가는 타원
function faceBox(m) { const p = (m.eyes || []).map(q => [q[0] - q[2] / 2, q[1] - q[3] / 2, q[0] + q[2] / 2, q[1] + q[3] / 2]); if (m.mouth) p.push([m.mouth[0] - m.mouth[2] / 2, m.mouth[1] - m.mouth[3] / 2, m.mouth[0] + m.mouth[2] / 2, m.mouth[1] + m.mouth[3] / 2]); const a = m.an, l = Math.min(a.f[0], ...p.map(q => q[0])), r = Math.max(a.f[0], ...p.map(q => q[2])), t = Math.min(a.o[1], ...p.map(q => q[1])), b = Math.max(a.m[1], ...p.map(q => q[3])); return [(l + r) / 2, (t + b) / 2, Math.max(.16, (r - l) / 2), Math.max(.12, (b - t) / 2)]; }

export class Friend extends Thing {
  // 그림을 먼저 받아야 몸을 만들 수 있어서 make로 만들어요
  static async make(id, x, lane, o = {}) { await loadMeta(); const sh = o.sheet || loadSheet('world/fr/' + id + '.webp'); if (sh.load) await sh.load; if (!sh.sh) throw new Error('친구 그림 없음 ' + id); return new Friend(id, x, lane, sh, o); }
  constructor(id, x, lane, sheet, o) {
    super({ x, y: lane, lane, z: lane });
    // 놀다가 나중에 생기는 칸들을 미리 만들어 둬요: 친구마다 칸의 수와 차례가 다르면 엔진이 셈을 자꾸 새로 익히느라 멈칫해요. 꼭 여기서(this.칸 = 값) 만들어야 해요: 클래스 칸(이름;)으로 적으면 엔진이 자리를 미리 안 잡아서, 놀다가 칸이 백팔십 개를 넘는 순간 친구가 통째로 느린 꼴로 바뀌어요
    this.touT = this.place = this.burK = this.stX = this.far = this.want = this.wet = this.curlS = this.mudT = this.mudWas = this.sup = this.onTop = this.flew = this.thrown = this.bhT = this.trF = this.lT = this.aahT = this.aahK = this.tchT =
      this.chg = this.stD = this.hidN = this.tugE = this.down2 = this.ins = this.glass = this.say0 = this.lookAt = this.shakeA = this.dropT = this.bedOk = this.givT = this.dzT = this.runMud = this.seat = this.blk = this.slip = this.upN =
      this.pausedMind = this.front = this.base = this.stayT = this.comeT = this.trT = this.tkT = this.zAdd = this.ice1 = this.icT = this.lvT = this.bT = this.mudF = this.skT = this.kisT = this.tubT = this.liftK = this.dyN = this.inW = this.sub =
      this.erC = this.erK = this.moY = this.mudQ = this.bdK = this.wtT = this.sudA = this.scA = this.scrT = this.mealV = this.pre = this.chew = this.pw = this.landV = this.lidT = this.slp = this.bedT = this.tugQ = this.under = this.hidT =
      this.toeK = this.toeW = this.gUp = this.bum = this.pkT = this.tnT = this.rtT = this.yw = this.lazy = this.lidK = this.ftW = this.layT = this.cold = this.glowT = this.lkY = this.wash = this.shT = this.pwT = this.bw = this.blT = this.got =
      this.twT = this.twL = this.wasWet = this.dryA = this.cryT = this.mudX = this.mudIn = this.mudW = this.mudN = this.mudSt = this.bitT = this.belly = this.puffC = this.smT = this.tzT = this.stA = this.grime = this.pickT = this.trOff =
      this.shk = this.eyUV = this.hoU = this.coat = this.ateT = this.slipT = this.dyT = this.snT = this.flT = this.nod = this.zT = this.curlT = this.din = this.dinT = this.teeth = this.wide = this.wideK = this.post = this.mnT = this.brT =
      this.wcN = this.bel = this.fogT = this.wig = this.tkN = undefined;
    this.fall = this.shut = this.ln0 = this.fcT = this.farN = 0;
    this.isFriend = true; this.id = id; const c = this.c = o.cast || CAST[id], m = this.m = o.meta || META[id]; this.name = o.name || m.name; this.slop = 9; this.pow = POW[id] || {};
    this.h = this.H0 = this.H1 = c.h * SIZE; this.w = this.W0 = this.h * m.ar; const s = this.s = new Soft(sheet.sh, x, lane, this.w, this.h); this.flo = () => s.flatY; s.guard(...faceBox(m)); s.k = c.kk / .085; s.lag = clamp(.62 / Math.sqrt(c.wt), .28, .85); s.stand(x, lane); this.skin = new Skin(sheet); this.skin.ar = this.skin.ar0 = m.ar; this.skin.setFace(m);
    this.top = W.top({ own: this, x0: 0, x1: 0, fy: () => this.headY, z: lane, tol: 30, no: t => t && t.isFriend && this.onTopOf(t), hit: (t, v) => this.bonk(t, v), live: true });
    Object.assign(this, { mode: 'free', act: null, tNext: rnd(.6, 3.5), tBlink: rnd(1, 4), mouth: 1, mouthTo: 1, aah: 1, joy: .5, eff: new Map(), look: null, size: 1, sizeTo: 1, breath: rnd(6), stick: [], suds: [], curled: false, dizzy: 0, combo: 0, comboT: -9, hopT: 0, wetT: 0, cryK: 0, sadT: 0, air: 0, talkT: 0, headY: lane - this.h, rubA: 0, calm: 0, tum: 0, seenT: 0, held0: 0 }); Object.assign(this, o.set || {}); this.syncXY();
  }
  onTopOf(t) { let f = this, n = 0; while (f && n++ < 9) { if (f.onTop === t) return true; f = f.onTop; } return false; }
  syncXY() { const s = this.s; this.x = s.cx; this.y = s.cy + s.foot; this.vx = s.vcx; this.vy = s.vcy; }
  free() { this.skin.free(); W.untop(this.top); }
  // 그림 속 자리(f 이마, o 코, m 입, c 가슴, b 배)가 지금 어디인지
  get an() { return this.curled ? this.m.nap.an : this.m.an; }
  // 앉은 그림의 자리(u,v)가 웅크린 모습에서는 어디인지: 가장 가까운 얼굴·배 자리를 따라가요
  uv(u, v) { if (!this.curled) { P3.u = u; P3.v = v; return P3; } const A = this.m.an, B = this.m.nap.an; let k = 'o', d = 9; for (const i in A) { const e = Math.hypot((A[i][0] - u) * this.m.ar, A[i][1] - v); if (e < d) { d = e; k = i; } } const q = this.H1 / this.H0; P3.u = clamp(B[k][0] + (u - A[k][0]) * q * this.m.ar / this.m.nap.ar, 0, 1); P3.v = Math.max(-.4, B[k][1] + (v - A[k][1]) * q); return P3; }
  // 웅크리고 자는 모습 ↔ 앉은 모습. 납작 눌린 순간에 바꿔서 이음새가 안 보여요
  curl(on) {
    const sk = this.skin, sh = sk.s, n = this.m.nap; if (!sh.nsh || !n || this.curled === on) return; this.curled = on; sk.f.nap = on ? 1 : 0; const m = on ? n : this.m, s = this.s; this.H0 = this.H1 * (on ? n.k : 1); this.W0 = this.H0 * m.ar; this.h = this.H0 * this.size; this.w = this.W0 * this.size; sk.ar = m.ar; sk.pk[0] = on ? n.k * n.ar / this.m.ar : 1; sk.pk[1] = on ? n.k : 1; s.reshape(on ? sh.nsh : sh.sh, this.w, this.h, faceBox(m)); s.e1 = on ? .2 : .26; s.u1 = 0; s.sw = s.swv = 0;
    if (this.seat) this.sitAt(this.seat.x, this.seat.y, this.seat);
  }
  pt(k, out = {}) { const a = this.an[k]; return this.s.at(a[0], a[1], out); }
  hit(x, y) { const u = this.s.inv(x, y, P1), pad = Math.max(.03, (110 - this.w) / 2 / this.w); if (u.u < -pad || u.u > 1 + pad || u.v < -pad || u.v > 1 + pad) return false; const I = this.skin.inside, i = clamp(u.u * 16 | 0, 0, 15), j = clamp(u.v * 16 | 0, 0, 15); if (I[j * 16 + i] > .15) return true; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = i + a, r = j + b; if (q >= 0 && r >= 0 && q < 16 && r < 16 && I[r * 16 + q] > .15) return -.95; } return false; }   // 몸 둘레의 넉넉한 자리는 바로 옆 물건에게 양보해요
  zone(x, y) { const u = this.s.inv(x, y, P1), ar = this.skin.ar, d = k => { const a = this.an[k]; return Math.hypot((u.u - a[0]) * ar, u.v - a[1]); }; if (d('o') < .075) return 'nose'; if (d('m') < .085) return 'mouth'; if (u.v > .86) return 'foot'; if (d('b') < .18 || d('c') < .13) return 'belly'; if (u.v < .36) return 'head'; return 'body'; }
  get held() { return this.mode === 'held'; }
  // 유주가 방금 만진 친구의 소리는 또렷하게, 혼자 돌아다니는 친구의 발소리는 아주 작게
  get loud() { return this.ptr || W.t - (this.tchT || -99) < 4 ? 1 : .22; }
  get busy() { return this.mode !== 'free' || !!this.slot; }
  get mud() { return this.skin.much('mud'); }
  get foam() { return this.skin.much('foam'); }
  get tone() { const z = this.slot && !this.has('big') && !this.has('small') ? 1 : this.size; return z > 1.2 ? .8 : z < .8 ? 1.32 : this.beard ? .84 : 1; }   // 커지면 굵게, 작아지면 가늘게(자리에 앉느라 작아진 것은 그대로)
  get low() { return clamp(1.25 - this.c.wt * .16, .7, 1.35); }
  say(t, o = {}) { if (this.id === 'yuju') { const L = [].concat(t).filter(x => !/유주야/.test(x)); t = L.length ? L : '히히!'; } return !(this.cryT > W.t && !o.must) && V.fr(this, t, { p: this.tone, ...o }); }   // 진짜 울음이 나는 동안에는 말을 겹치지 않아요. 화면 속 유주는 제 이름을 부르지 않아요

  // ---------- 손가락 ----------
  down(p) {
    W.lead = this; this.tchT = W.t; this.calm = W.t + 80; this.tNext = 2.5; this.look = p; this.act = null; const s = this.s, g = s.grab(p.id, p.x, p.y, .3); g.k = this.mode === 'held' ? .3 : .05; g.slack = this.mode === 'held' ? 1 : .8; s.poke(p.x, p.y, 210); p.zone = this.zone(p.x, p.y); S.play('squish', { x: this.x, v: .3, p: 1.15 / Math.sqrt(this.c.wt + .3) });
  }
  dragStart(p) { p.wp = 0; if (p.again || this.mode === 'held') { p.rub = false; this.pickUp(p); } else { p.rub = true; const o = this.s.inv(p.x0, p.y0, P2); p.a0 = o.u * 2 - 1; p.b0 = o.v * 2 - 1; } }
  dragging(p, dt) {
    const s = this.s, g = s.grabs.find(o => o.id === p.id); if (!g) return; const l = Math.hypot(p.dx, p.dy);
    if (p.rub) {
      // 몸 위에서는 어디서든 문지르기. 손가락이 몸을 벗어나면 그때 집혀요
      const q = s.inv(p.x, p.y, P1), ox = Math.max(0, Math.abs(q.u - .5) - .5) * this.w, up = Math.max(0, -q.v) * this.h, rise = p.y0 - p.y, sit = this.slot || this.mode === 'sleep'; p.wp += l; const straight = Math.hypot(p.x - p.x0, p.y - p.y0) / Math.max(1, p.wp); let go;
      if (sit) { p.outT = up > this.h * (this.suds.length > 5 ? .46 : .16) || ox > this.w * .4 || (rise > this.h * .66 && straight > .6) || (this.slot && this.slot.easy && straight > .75 && Math.hypot(p.x - p.x0, p.y - p.y0) > this.w * .5) ? (p.outT || 0) + dt : 0; p.tugT = this.tug(p) && this.tugOut(p, Math.abs(q.u - .5), up) ? (p.tugT || 0) + dt : 0; go = p.outT > .2 || p.tugT > .08; } else go = up > 12 || ox > 30 || (rise > this.h * .33 && straight > .82);
      if (go) { p.rub = false; s.press = 0; this.pickUp(p); return; }
      const dn = p.y - p.y0; s.press = !sit && dn > 26 && Math.abs(p.x - p.x0) < this.w * .4 ? clamp((dn - 26) / (this.h * .42), 0, 1) : 0; g.tx = lerp(p.x0, p.x, .3); g.ty = lerp(p.y0, p.y, .22); if (l > .4) { W.rubbed(); this.rub(p.x, p.y, l, p); } return;
    }
    if (s.grabs.length > 1 && s.pull > this.w * 1.15 && W.t - (this.popT || -9) > .6) { this.popT = W.t; s.drop(p.id); p.thing = null; this.ptr = null; for (const q of W.ptr.values()) if (q.thing === this) this.ptr = this.look = q; S.play('pop', { x: this.x, v: .9, p: .8 }); this.laugh(true); return; }   // 두 손으로 너무 당기면 한쪽이 뽁
    p.lift = Math.min(1, (p.lift || 0) + dt * 5); g.tx = p.x + clamp(p.vx * .018, -36, 36); g.ty = p.y - 40 * p.lift + clamp(p.vy * .012, -26, 26); const q = W.slotFor(this, s.cx, s.cy); if (q) q.want = true; this.lane = W.laneFor(s.cx, s.cy + s.foot, this); this.z = 5000;
    const v = Math.hypot(p.vx, p.vy); if (v > 1300) { this.shakeA = (this.shakeA || 0) + dt; this.dizzy = Math.min(1.8, this.dizzy + dt * 1.1); if (chance(dt * 2)) this.laugh(); if (this.shakeA > .9) { this.shakeA = -.6; if (this.pow.shaken) this.pow.shaken(this); W.emit('shaken', this); } } else this.shakeA = Math.max(0, (this.shakeA || 0) - dt);
  }
  // 앉은 자리 q에서 되돌아오지 않고 곧게 쭉 끌었는지(왔다 갔다 문지르기는 아니에요). 여럿이 앉는 욕조는 옆으로 끈 것만
  tug(p, q = this.slot) { if (!q || !q.tug) return false; const dx = Math.abs(p.x - p.x0), d = Math.hypot(dx, p.y - p.y0); p.far = Math.max(p.far || 0, d); return d > clamp(this.w * .7, 170, 200) && d > p.path * .85 && d > p.far - 12 && (dx > d * .5 || !q.many); }
  // 몸 밖으로 나갔거나 가운데에서 바깥쪽 옆으로 끄는 중인지. 한쪽 끝에서 반대쪽으로 쓸어 주는 것은 빼되, 앉은 몸을 훌쩍 지나가면 끈 것으로 봐요(자는 친구는 빼고)
  tugOut(p, e, up) { const dx = p.x - p.x0, dy = p.y - p.y0, d = Math.hypot(dx, dy); return e > .75 || up > this.h * .1 || Math.abs(dx) > d * .5 && (d > 235 && this.mode !== 'sleep' && Math.abs(dx) / this.w + Math.sign(dx) * p.a0 / 2 > .72 || e > (this.slot.many ? .37 : .22) && p.a0 * dx + p.b0 * dy > -.3 * d); }
  justOut(q) { return this.tugQ === q && this.tugE > W.t; }   // 방금 쭉 끌어 꺼낸 자리로는 도로 빠지지 않게
  pickUp(p) {
    this.tugE = 0; if (this.inBub) this.inBub.pop(); if (this.slot) { p.src = this.slot; this.leave(); S.play('pop', { x: this.x, v: .75, p: .8 }); this.s.squash(-240); } else S.play('pick', { x: this.x, v: .5, p: this.low }); if (this.mode === 'sleep') this.wake(true); this.down2 = 0; this.mode = 'held'; this.act = null; this.ins = null; this.onTop = null; this.glass = null; const s = this.s; s.wallL = -1e9; s.wallR = 1e9; for (const g of s.grabs) if (g.id !== 'seat') { g.k = .34; g.slack = 1; } p.lift = 0; s.want = 0; s.right = 1;
    if (!this.say0 || W.t - this.say0 > 9) { this.say0 = W.t; if (chance(.35)) this.say(['유주야! 또 만났네!', '유주야, 왔구나!', '유주야! 나랑 놀자!'], { again: 40 }) || this.cry(.7); else this.cry(.7); } this.joy = Math.min(1, this.joy + .05); if (this.pow.picked) this.pow.picked(this, p); W.emit('pick', this);
  }
  up(p, cancel) { const s = this.s; s.drop(p.id); if (this.look === p) this.look = this.ptr; if (this.chg > .25) { if (!cancel) this.toot(); } else if (s.press > .3 && !cancel) this.spring(s.press); s.press = 0; this.chg = 0; if (this.mode === 'held' && !s.byHand) this.release(p, cancel); }
  dragEnd(p, cancel) {
    if (p.rub && p.tugT > 0 && !cancel) { p.rub = false; this.pickUp(p); } this.s.drop(p.id); if (p.rub) {
      // 휙 치기: 아주 빨리 밀고 지나가면 그쪽으로 슝 날아가요
      if (cancel || p.t > .45 || !(this.mode === 'free' || this.mode === 'slot')) return; const q = this.s.inv(p.x, p.y, P1), dx = p.x - p.x0, dy = p.y - p.y0, t = Math.max(.08, p.t); if (!(q.v < -.05 || !this.slot && (q.u < -.12 || q.u > 1.12))) return;
      this.launch(clamp(dx / t * .5, -1050, 1050), clamp(dy / t * .5, -1150, -300), clamp(dx / 40, -6, 6)); S.play('whee', { x: this.x, v: .35, p: this.low }); this.laugh(true); W.emit('pick', this); if (this.pow.thrown) this.pow.thrown(this, p); return;
    } if (this.mode === 'held' && !this.s.byHand) this.release(p, cancel); }
  release(p, cancel) {
    const s = this.s, mx = 1700, fs = Math.hypot(p.vx, p.vy); if (cancel) s.setV(0, 0); else if (fs < 260) s.setV(s.vcx * .35, s.vcy * .35); else if ((s.vcx * p.vx + s.vcy * p.vy) / fs < fs * .8) s.setV(p.vx, p.vy); let sp = s.speed; if (sp > mx) s.setV(s.vcx * mx / sp, s.vcy * mx / sp); this.tchT = W.t; this.mode = 'free'; this.thrown = sp > 560; this.lane = W.laneFor(s.cx, s.cy + s.foot, this); this.z = this.lane; this.calm = W.t + 80; this.tNext = rnd(1.5, 3); W.emit('drop', this); const out = this.tug(p, p.src), at = (x, y) => { const q = W.slotFor(this, x, y); return q && !this.justOut(q) ? q : null; }; if (out) { this.tugQ = p.src; this.tugE = W.t + 1.4; } this.givT = W.t + (fs < 1000 ? 1.2 : .3); if (W.t - this.wtT < 9) this.wtT = W.t + 7; const q = fs < 1000 ? at(s.cx, s.cy) || at(p.x, p.y) : null; if (q) { this.put(q); return; } if (out && fs < 1000) s.setV(clamp((p.x - s.cx) * 2.4, -700, 700), Math.min(s.vcy, -300));   // 손가락 쪽으로 폴짝
    const b = W.binAt(s.cx, s.cy + s.foot * .4, this); if (b && b.slot) { this.put(b.slot); return; } if (b) this.into(b);
    if (this.thrown) { S.play('whee', { x: this.x, v: .35, p: this.low }); this.laugh(true); if (this.pow.thrown && this.pow.thrown(this, p)) return; if (!cancel && s.vcy < -1380 && !(this.glT > W.t)) { this.glT = W.t + 9; this.toGlass(); } }
  }
  put(q) { this.givT = 0; if (this.inBub) this.inBub.pop(); this.glass = null; if (this.slot && this.slot !== q) this.leave(); this.slot = q; if (!q.many) q.in = this; this.mode = 'slot'; this.act = null; this.onTop = null; this.ins = null; const s = this.s; for (const g of s.grabs.slice()) if (g.id !== 'seat') s.drop(g.id); if (q.put) q.put(this); W.emit('sit', this, q); }
  into(b) { this.ins = b; if (b.got) b.got(this); }
  leave() { const q = this.slot; this.slot = null; this.seat = null; this.s.drop('seat'); this.s.want = 0; if (q) { if (q.in === this) q.in = null; if (q.out) q.out(this); } if (this.mode === 'slot') this.mode = 'free'; if (this.front) { this.front = 0; this.grow(this.base || 1); } }
  // 자리에 붙잡아 두기(의자·욕조·침대). (x,y)는 엉덩이 자리. o: lean 눕는 각도, k 힘, floor 바닥 높이, u·v 붙잡는 몸 자리, big 이 자리에서 커지는 크기(앞으로 나온 것처럼)
  sitAt(x, y, o = {}) { const s = this.s; if (o.big && !this.front) { this.front = o.big; this.base = this.sizeTo; this.grow(this.sizeTo * o.big); } let g = s.grabs.find(q => q.id === 'seat'); const u = o.u === undefined || this.curled ? .5 : o.u, v = o.v === undefined ? .9 : o.v; if (!g) { const c = s.at(u, v, P1); g = s.grab('seat', c.x, c.y, .34); g.slack = 0; g.lag = .13; }   // lag: 순간이동 대신 0.1초쯤 스르륵 끌려가 앉게
    g.gx = (u - s.ccx) * this.w; g.gy = (v - s.ccy) * this.h; g.tx = x; g.k = o.k || .12; this.seat = { x, y, ...o }; g.ty = this.seatY(); if (o.lean !== undefined) s.want = this.curled ? 0 : o.lean; }
  seatY() { const o = this.seat, v = o.v === undefined ? .9 : o.v; return o.floor !== undefined ? o.y - (this.s.sh.low - v) * this.h - this.s.foot * this.s.pose.puff : o.y - this.h * (.9 - v) - this.h * .1 * (o.v === undefined ? 1 : 0); }
  tap(p) {
    const z = p.zone || this.zone(p.x, p.y), n = this.combo = (W.t - this.comboT < 5 ? this.combo : 0) + 1; this.comboT = W.t; this.s.poke(p.x, p.y, 520 + Math.min(6, n) * 60); FX.ring(p.x, p.y, 70 + n * 6, [1, 1, 1], .3, .5); this.joy = Math.min(1, this.joy + .06);
    if (this.mode === 'sleep') { if (n >= 4) this.wake(); else { S.play('snort', { x: this.x, v: .2, p: this.low * 1.1 }); this.s.wobble(160); if (n === 2) this.say('어라? 누가 만졌지?', { again: 20 }); } return; }
    if (this.slot && this.slot.tap && this.slot.tap(this, z, p)) return; if (this.pow.tap && this.pow.tap(this, z, p, n)) return;
    // 같은 친구를 되풀이해 누르면 점점 커져요
    if (n === 3) { this.tickle(); return; } if (n === 6) { this.hiccup(); return; } if (n === 10) { this.flopOver(); return; } if (n >= 13) { this.combo = 0; this.toGlass(true); return; }
    if (z === 'nose') { if (n > 1 && chance(.7)) this.sneeze(); else { this.cry(); S.play('boop', { x: this.x, v: .3, p: this.low * 1.1 }); this.shut = .3; } return; } if (z === 'mouth') { this.nibble(); return; } if (z === 'foot') { this.hop(rnd(-60, 60), 1.2); this.cry(.8); return; } if (z === 'belly') { this.laugh(true); return; } if (z === 'head') { this.love(); return; }
    this.cry(); if (!this.slot && !this.air) this.hop(0, .8);
  }
  // 꾹 누르기: 배는 참았다 퐁, 머리는 쓰다듬기, 가슴은 콩닥콩닥
  hold(p) { if (this.mode === 'held' || this.mode === 'sleep') return; const z = p.zone; if (this.pow.hold && this.pow.hold(this, z, p)) return; if (z === 'belly' || z === 'body') this.chg = .01; else this.love(true); }
  charge(dt) { const k = this.chg = Math.min(1.5, this.chg + dt); this.s.press = Math.min(.55, k * .5); S.keep('chg' + this.id, 'stretchL', .35, .7 + k * .75, this.x); this.shut = .1; this.skin.tint[0] = 1; this.skin.tint[1] = .45; this.skin.tint[2] = .4; this.skin.tint[3] = Math.min(.5, k * .34); if (k > .3) this.s.wobble(Math.sin(W.t * 60) * 40 * k); }
  toot() { const k = this.chg / 1.5, f = this.has('fart') ? 2 : 1; this.chg = 0; this.s.press = 0; S.play('fart', { x: this.x, v: .5 + .4 * k, p: clamp(this.low * (1.25 - k * .4), .6, 1.5) }); const d = chance(.5) ? 1 : -1, x = this.s.cx + d * this.w * .36, y = this.s.cy + this.h * .30; FX.poof(x, y, .8 + k, f > 1 ? [.75, 1, .5] : [1, 1, .85], { z: this }); this.fogT = W.t + .8; W.emit('toot', this, k * f); W.emit('blow', x, y, d, k * .8, this); if (this.slot) { this.s.squash(-500 * k); this.s.push(0, -300 * k); } else this.launch(rnd(-90, 90), -(420 + 900 * k * f) * Math.sqrt(clamp(1.2 / this.c.wt, .5, 1.5)), rnd(-4, 4) * k); W.after(.15, () => this.laugh(true), this); }
  spring(k) { S.play('boing', { x: this.x, v: .6, p: this.low }); this.launch(rnd(-40, 40), -(360 + 720 * k) * Math.sqrt(this.c.hop), 0); this.mouthTo = 1; }
  // 문지르기(맨손). 자리(욕조 등)가 받아 주면 그쪽이 먼저. 손에 진흙이 묻으면 다른 친구에게도 묻어요
  rub(x, y, l, p, tool) {
    const u = this.s.inv(x, y, P2), U = u.u, Vv = u.v; this.rubA += l; if (this.rubA > 60) this.s.swv += clamp(p.vx * .0012, -1.2, 1.2) * .3; const q = this.slot; if (q && q.rub && q.rub(this, U, Vv, l, p, tool)) return true; if (this.pow.rub && this.pow.rub(this, U, Vv, l, p, tool)) return true; if (tool) return false;
    const k = this.skin, m = Math.min(1, l / 40); if (k.paint) { const a = k.wipe('paint', U, Vv, .075, .10 * m), sn = k.wipe('snow', U, Vv, .10, .5 * m); if (a > 0) { if (!(p.dirt > .06)) p.dirtOf = this.id; p.dirt = Math.max(p.dirt || 0, Math.min(.5, (p.dirt || 0) + a * 6)); p.dc = k.lastC; } if (sn > .001) { S.keep('rubsnow', 'snowrub', .4, 1, x); if (chance(.2)) FX.burst(K.dot, x, y, 2, { sp: 160, s: 10, c: [.95, .98, 1], g: 600, life: .5 }); } k.wipe('foam', U, Vv, .07, .12 * m); } if (p.dirt > .02 && this.id !== p.dirtOf) { k.put('paint', U, Vv, .06, Math.min(.5, p.dirt), p.dc || undefined); p.dirt -= .012; }
    if (this.mode === 'sleep') { if (this.rubA > 300) { this.rubA = 0; FX.hearts(x, y, 1); S.play('hum', { x: this.x, v: .4, p: this.low * .9 }); } return false; }
    if (Vv < .34) { this.shut = Math.max(this.shut || 0, .25); if (this.rubA > 330) { this.rubA = 0; this.love(true); } } else if (this.rubA > 380) { this.rubA = 0; this.tickle(); } return false;
  }

  // ---------- 몸짓 ----------
  // 진짜 울음: 한 번에 하나만. 유주가 만진 친구의 울음은 또렷하게, 저절로 우는 친구는 그 울음을 끊지 않아요
  cry(v = 1) {
    if (this.talkT > 0) return; this.talkT = .7; this.gape(.4, 1.35); this.s.squash(-120); if (this.talking) return; if (this.drawn) { S.play('boop', { x: this.x, v: .7 * v, p: this.pitch || 1 }); return; } if (!S.list['cry_' + this.id]) { this.say('히히!', { again: 1 }); return; }
    const me = this.loud === 1, c = S.cr; if (!me && c && c.me && !c.dead && S.now() - c.t0 < 1.2) return; if (S.cry(this.id, { x: this.x, v: v * (me ? 1.4 : .9) * quiet(this.x) })) { this.cryT = W.t + .8; if (S.cr) S.cr.me = me; }
  }
  gape(t = .4, k = 1.4) { this.aahT = t; this.aahK = k; }       // 잠깐 입을 크게
  laugh(big) { if (this.lT > W.t) return; if (this.mode === 'sleep') { this.lT = W.t + 1.2; this.s.wobble(120); S.play('snort', { x: this.x, v: .12, p: this.low * 1.2, gap: .3 }); return; } this.lT = W.t + (big ? 1.1 : .8); if (this.cryT > W.t); else if (V.lolT > V.t || !this.say(big ? ['히히!', '히히히, 간지러워!', '히히, 장난이야!'] : ['히히!'], { again: 9 })) S.play('giggle', { x: this.x, v: V.now ? .08 : .26, p: this.low * this.tone, gap: 1.1 }); else V.lolT = V.t + 5; this.shut = .8; this.gape(big ? .85 : .7, big ? 1.6 : 1.3); let n = 0; const f = () => { if (n++ < 5) { this.s.squash(n % 2 ? 140 : -120); W.after(.12, f, this); } }; f(); if (big) FX.hearts(this.s.cx, this.s.cy - this.h * .4, 2); }
  love(long) { if (this.lvT > W.t) return; this.lvT = W.t + .8; this.shut = long ? 1.6 : 1; this.joy = Math.min(1, this.joy + .15); const t = this.s.at(.5, .05, P1); FX.hearts(t.x, t.y, long ? 5 : 3); if (!(long && this.say('음~ 좋아!', { again: 16 })) && !(this.cryT > W.t)) S.play('hum', { x: this.x, v: .4, p: this.low }); this.s.pose.lean = (chance(.5) ? 1 : -1) * .1; }
  tickle() { if (this.tkT > W.t) return; if (this.mode === 'sleep') { this.laugh(); return; } this.tkT = W.t + .9; if (this.cryT > W.t); else if (V.lolT > V.t + 1.5 || !this.say(['히히히, 간지러워!', '으아 간지러워! 빙글빙글', '히히!'], { again: 9 })) S.play('giggle', { x: this.x, v: V.now ? .08 : .28, p: this.low * this.tone, gap: 1.1 }); else V.lolT = V.t + 5; this.lT = W.t + 1; this.shut = .9; this.gape(.9, 1.6); let n = 0; const f = () => { if (n++ < 7) { this.s.wobble(n % 2 ? 210 : -210); this.s.squash(n % 2 ? 70 : -60); W.after(.1, f, this); } }; f(); }
  nibble() { if (this.nbT > W.t) return; this.nbT = W.t + .8; let n = 0; const f = () => { if (n++ < 4) { this.gape(.12, n % 2 ? 1.6 : 1); if (n % 2) S.play('chomp', { x: this.x, v: .4, p: this.low * 1.1 }); W.after(.14, f, this); } else this.laugh(); }; f(); }
  sneeze() { if (this.snT > W.t) return; this.snT = W.t + 1.8; this.shut = 1.1; const s = this.s; s.squash(-280); this.gape(.5, 1.6); S.play('ah', { x: this.x, v: .5, p: this.low }); W.after(.5, () => { const n = this.pt('o', {}), d = this.m.an.o[0] > .5 ? 1 : -1, k = clamp(this.c.wt, .5, 3); S.play('sneeze', { x: this.x, p: this.low, v: .8 }); s.squash(560); s.wobble(-d * 420); FX.burst(K.drop, n.x, n.y, 14, { sp: 520 + 80 * k, an: d > 0 ? .1 : Math.PI - .1, wd: .8, s: 10, c: [.8, .95, 1], g: 700, life: .5 }); FX.poof(n.x + d * 40, n.y, .7 + k * .2); W.emit('blow', n.x, n.y, d, k, this); if (!this.slot && !this.air) s.push(-d * 260, -160); }, this); }
  hiccup() { let n = 0; const f = () => { if (n++ < 5 && this.mode !== 'held') { S.play('boop', { x: this.x, v: .35, p: this.low * (1 + n * .05) }); this.gape(.12, 1.3); this.s.squash(-300); if (!this.slot && !this.air) this.s.push(0, -260); FX.add({ k: K.bubble, x: this.pt('m', P1).x, y: P1.y, vy: -60, s0: 12, s1: 30, life: .9, c: [.8, .95, 1] }); W.after(.55, f, this); } }; f(); }
  flopOver() { if (this.slot) { this.tickle(); return; } S.play('flop', { x: this.x, v: .6, p: this.low }); const d = chance(.5) ? 1 : -1; this.s.want = d * 1.5; this.s.right = .6; this.down2 = W.t + 2.6; let n = 0; const f = () => { if (n++ < 12 && this.down2 > W.t && this.mode === 'free') { this.s.wobble(n % 2 ? 260 : -260); W.after(.16, f, this); } }; W.after(.4, f, this); this.laugh(true); W.after(2.6, () => { if (!this.seat) this.s.want = 0; this.s.right = 1; if (this.mode === 'free') this.hop(0, 1.2); }, this); }
  hop(dx = 0, k = 1) { if (this.hopT > 0 || this.mode === 'held' || this.slot) return false; const s = this.s, c = this.c; this.hopT = .16; s.squash(280); const t = .34 * Math.sqrt(k * c.hop) + .1; W.after(.09, () => { if (this.mode !== 'free' || s.air && this.air > .2) return; const vy = -G * t * .5 * (1 + .3 * k); s.push(dx / t * .95, vy * .72); s.squash(-220); S.play('hop', { x: this.x, v: (.14 + .1 * c.wt) * this.loud, p: 1.3 / Math.sqrt(c.wt + .3), rnd: .08, gap: this.loud < 1 ? .3 : .035 }); }, this); return true; }
  // 친구만의 재주. 없으면 빙글 재주넘기
  trick() { if (this.pow.idle) this.pow.idle(this); else { this.laugh(); if (this.slot) this.s.squash(-420); else this.launch(0, -900, chance(.5) ? 9 : -9); S.play('boing', { x: this.x, p: this.low }); } W.emit('trick', this); }
  // 화면 유리에 철퍽: 멀리 작아졌다가 크게 날아와 붙고, 뽀드득 미끄러져 내려와요. knock이면 안쪽에서 톡톡 두드리기만
  toGlass(knock) { if (this.slot || this.glass) { this.laugh(true); return; } if (this.inBub) this.inBub.pop(); if (this.mode === 'sleep') this.wake(true); this.mode = 'glass'; this.top.off = true; this.act = this.ins = null; const s = this.s, v = W.calcView(); this.glass = { t: 0, x: clamp(s.cx, v.x + 260, v.x + v.w - 260), x0: s.cx, y0: s.cy, knock, sz: this.sizeTo, ph: 0 }; s.want = 0; this.sup = this.onTop = null; }
  glassTick(dt) {
    const g = this.glass, s = this.s, v = W.view; g.t += dt; const big = clamp(600 / this.H0, 1.3, 2.6); this.z = 9000; let k, x = g.x, y; if (g.x < v.x + 230) g.x = v.x + 230; if (g.x > v.x + v.w - 230) g.x = v.x + v.w - 230;
    if (g.t < .42) { k = lerp(g.sz, .42, Math.min(1, g.t / .4)); y = lerp(g.y0, 210, Math.sin(Math.min(1, g.t / .42) * Math.PI / 2)); x = lerp(g.x0, g.x, g.t / .42); }
    else if (g.t < .60) { const q = (g.t - .42) / .18; k = lerp(.42, big, q * q); y = lerp(210, 380, q); }
    else { k = big; if (!g.hit) { g.hit = true; g.v = this.loud < 1 ? .3 : 1; S.play(g.knock ? 'tok' : 'splat', { v: .8 * g.v, p: this.low }); S.play('squish', { v: .7 * g.v, p: this.low }); W.shake(7); s.e1 = -.1; s.u1 = 0; this.shut = .5; W.emit('glass', this, g.x, 380, this.mud); s.squash(300); } if (g.knock && g.t < 2.2) { y = 380; if ((g.t * 3 | 0) !== g.ph) { g.ph = g.t * 3 | 0; S.play('tok', { v: .6 * g.v, p: 1.2 }); s.squash(160); if (g.ph === 4) this.laugh(true); } } else { const t0 = g.knock ? 2.2 : 1.05, q = g.t - t0; if (q < 0) y = 380; else if (q < .62) { y = 380 + q * q * 260 + Math.sin(q * 26) * 2; S.keep('gl' + this.id, 'squeakL', .3 * g.v, .9 + q * .3); } else {
        // 유리에서 떨어져 나와 작아지면서 제 바닥으로 톡 내려서요
        const r = Math.min(1, (q - .62) / .34), e = r * r * (3 - 2 * r); if (!g.lane) { g.lane = W.laneFor(x, 760, this); S.play('pop', { x, v: .5, p: .9 }); } k = lerp(big, g.sz, e); y = lerp(480, g.lane - s.foot / this.size * g.sz, e) - Math.sin(r * Math.PI) * 46; if (r >= 1) { this.applySize(g.sz); s.set(x, g.lane - s.foot, 0); s.setV(0, 160); this.syncXY(); this.glass = null; this.mode = 'free'; this.sizeTo = g.sz; s.right = 1; this.lane = this.z = g.lane; this.say(['히히, 장난이야!', '히히!'], { again: 8 }) || this.laugh(true); return; } } } }
    this.applySize(k); s.set(x, y, Math.sin(g.t * 3) * .04); this.syncXY();
  }
  sad(t = 1.5) { this.sadT = t; }                                 // 울상은 잠깐만
  sleep(now) { if (this.mode === 'sleep') return; this.mode = 'sleep'; this.act = null; this.zT = 1.4; this.curlT = now ? 0 : .95; if (now) { W.emit('sleep', this); return; } this.gape(.7, 1.6); S.play('yawn', { x: this.x, v: .6, p: this.low }); W.emit('sleep', this); }
  wake(quick) { if (this.mode !== 'sleep') return; this.mode = this.slot ? 'slot' : 'free'; this.combo = 0; this.curl(false); this.s.squash(-420); if (!quick) { S.play('yawn', { x: this.x, v: .5, p: 1.2 }); FX.stars(this.s.cx, this.s.cy - this.h * .5, 5); this.say(['깜짝이야, 히히!', '유주야! 또 만났네!'], { again: 12 }); } W.emit('wake', this); this.tNext = 1.5; }
  // 자는 곁이 시끄러우면: 1 꿈틀 → 2 부스스 일어나 졸린 눈으로 소리 난 쪽을 보다가 도로 쿨쿨 → 3 번쩍. 할 만했으면 참
  stir(k, at) {
    if (this.mode !== 'sleep' || this.stT > W.t) return false; const s = this.s; if (k > 2) { this.lookAt = at; W.after(2, () => { if (this.lookAt === at) this.lookAt = null; }, this); this.wake(); return true; }
    this.zT = k > 1 ? 2.8 : 1.7; S.play('snort', { x: this.x, v: .12, p: this.low * 1.2 }); if (k < 2) { this.stT = W.t + 1; s.wobble(chance(.5) ? 250 : -250); s.squash(-160); return true; }
    this.stT = W.t + 2.6; this.drowse = W.t + 1.6; this.lookAt = at; this.curl(false); this.curlT = 1.7; this.curlS = false; s.squash(-280); this.gape(.5, 1.25); for (const d of [0, .75, 1.2]) W.after(d, () => { this.shut = .2; }, this); W.after(1.6, () => { if (this.lookAt === at) this.lookAt = null; }, this); return true;
  }
  grow(k) { if (k > 0) this.sizeTo = clamp(k, .4, 2.6); }
  applySize(k) { if (!(k > 0)) { this.sizeTo = this.size; return; } const s = this.s, f = s.foot, r = this.H0 * k / this.h; if (Math.abs(r - 1) < 1e-4) return; this.size = k; this.w = this.W0 * k; this.h = this.H0 * k; s.resize(this.w, this.h); if (!this.glass) s.cy -= s.foot - f; s.fresh = true; if (this.seat) { const g = s.grabs.find(q => q.id === 'seat'); if (g) g.ty = this.seatY(); } }
  bonk(t, v) { this.s.squash(Math.min(700, v * .5 * (t.isFriend ? t.c.wt / this.c.wt : (t.wt || .3) / this.c.wt))); if (v > 220) { S.play('squish', { x: this.x, v: .6 * this.loud }); this.shut = .5; if (this.mode !== 'sleep' && chance(.6)) this.laugh(); } }
  launch(vx, vy, spin = 0) { if (this.slot) this.leave(); if (this.mode === 'held') return; if (this.inBub) this.inBub.pop(); if (this.mode === 'sleep') this.wake(true); this.mode = 'free'; this.act = null; this.s.setV(vx, vy); if (spin) this.s.spin(spin); this.thrown = true; this.flew = true; this.calm = Math.max(this.calm, W.t + 20); }

  // ---------- 씻기 ----------
  // 몸에 얹힌 거품 덩이: 문지른 곳에 붙고, 머리 위에는 층층이 쌓여서 거품 모자가 돼요
  addSuds(u, v, l) {
    this.sudA = (this.sudA || 0) + l; if (this.sudA < 46) return; this.sudA = 0; const L = this.suds, S = rnd(.13, .23), p = this.skin.sudSpot(u, v, S, L); if (!p) return;   // 놓을 자리는 skin.js가 골라요(윗선에 붙이고 얼굴은 비켜서)
    if (L.length > 42) { const q = L[Math.random() * L.length | 0]; q.S = Math.min(.30, q.S * 1.12); return; } L.push({ u: p.u, v: p.v, s: .02, S, r: rnd(6.28), o: rnd(6.28), x: 0, y: 0, vx: 0 });
  }
  // 거품 한 덩이를 (u,v)에 턱 얹기: 모자·수염
  lump(u, v, S = .3) { this.suds.push({ u, v, s: .05, S, r: rnd(6.28), o: rnd(6.28), x: 0, y: 0, vx: 0 }); this.bearded(); }
  bearded() { const m = this.m.an.m; this.beard = this.suds.some(q => Math.abs(q.u - m[0]) < .16 && q.v > m[1] + .02 && q.v < m[1] + .22 && q.S > .2); }
  washSuds(u, v, r, k = 1) { const L = this.suds; let n = 0; for (let i = L.length - 1; i >= 0; i--) { const q = L[i]; if (Math.hypot(q.u - u, q.v - v) < r + q.S * .5) { q.S -= .05 * k; if (q.S < .06) { const a = this.sudAt(q); FX.add({ k: K.foam, x: a.x, y: a.y, vx: rnd(-60, 60), vy: rnd(-20, 60), g: 700, s0: q.s * this.w, s1: 8, life: .5 }); L.splice(i, 1); n++; } } } if (n) { S.play('foampop', { x: this.x, v: .16, gap: .5 }); } return n; }
  sudAt(q) { const s = this.s, m = this.uv(q.u, q.v), mu = m.u, mv = m.v, a = s.at(mu, clamp(mv, 0, 1), P1); if (mv >= 0) return a; const t = s.at(.5, 0, P2), tx = t.x, ty = t.y, b = s.at(.5, 1, P2); a.x += (tx - b.x) * -mv; a.y += (ty - b.y) * -mv; return a; }
  drawSuds() { for (const q of this.suds) { q.s += (q.S - q.s) * .12; const a = this.sudAt(q), k = q.s * this.w * (1 + Math.sin(W.t * 2.6 + q.o) * .035); q.vx += ((a.x - q.x) * .25 - q.vx) * .5; q.x += q.vx; if (Math.abs(a.x - q.x) > 60) { q.x = a.x; q.vx = 0; } FX.icon(K.foam, q.x, a.y, k, [1, 1, 1], .98, q.r); } }
  // 물줄기가 (u,v)에 닿음. c가 있으면 색 물
  showered(u, v, p = 1, c) {
    const k = this.skin; this.wash = (this.wash || 0) + 1; const dn = Math.pow(Math.random(), 1.3) * (1 - v), U = clamp(u + rnd(-.10, .10) * (1 + dn), .02, .98), D = Math.min(1, v + dn); if (this.wash % 2 === 0) k.wipe('foam', U, D, .17, .62 * p); else k.wipe('paint', U, D, .13, .15 * p); if (this.wash % 3 === 0) k.put('wet', U, D, .17, .34); if (c && this.wash % 2) k.put('paint', u, v, .07, .5, c); this.washSuds(U, D, .13, 1.6 * p); if (chance(.22)) { const a = this.s.at(U, D, P2); FX.add({ k: K.drop, x: a.x, y: a.y, vx: this.s.vcx * .3, vy: 150, g: 700, s0: 13, s1: 8, life: .34, c: c || [.75, .92, 1], a: .75, aim: true }); } if (v < .45) this.shut = Math.max(this.shut || 0, .35); const q = this.s.at(clamp(u, 0, 1), clamp(v, 0, 1), P2); this.s.poke(q.x, q.y, 26, .14); if (this.pow.wet) this.pow.wet(this, u, v);
    if (this.mode === 'sleep') { this.napRub = (this.napRub || 0) + 1; if (this.napRub > 14) { this.napRub = 0; this.wake(); this.say(['으악, 차가워!', '깜짝이야, 히히!']); } return; } if (this.c.hate === 'water' && !(this.htT > W.t)) { this.htT = W.t + 5; this.say('으악, 차가워!'); this.s.wobble(300); } else if (!(this.shT > W.t)) { this.shT = W.t + rnd(3, 6); this.joy = 1; if (chance(.6)) this.tickle(); } W.emit('shower', this);
  }
  scrubbed(l) { this.scA = (this.scA || 0) + l; if (this.scA > 520) { this.scA = 0; if (chance(.6)) this.tickle(); else this.love(true); } }
  // 수건: 젖은 친구를 2초쯤 문지르면 좁게 문질러도, 욕조 안에서도 남은 물기가 스르르 마르고 뽀송. 휙 스친 것은 조금만 쳐요
  dried(l, dt) { if (!(W.t - this.twT < 4)) { this.twL = 0; if (!(W.t - this.twT < 20)) this.wasWet = false; } this.twT = W.t; this.twL += Math.min(l, 320 * dt); this.dryA = (this.dryA || 0) + l; if (this.dryA > 90) { this.dryA = 0; const n = 540 * clamp(this.w / 200, .6, 1); if (this.skin.much('wet') > .05) this.wasWet = true; if (this.wasWet && this.twL > n / 2) this.skin.fade('wet', .08); if (this.wasWet && this.twL > n && this.foam < .05) this.fluff(); else if (chance(.25)) this.love(true); } }
  // 다 마르면 복슬복슬 부풀었다가 천천히 돌아와요
  fluff() { this.wasWet = false; this.twL = -900; this.skin.fade('wet', 1); FX.sparkle(this.s.cx, this.s.cy, 10, this.w * .7); FX.poof(this.s.cx, this.s.cy, 1.3, [1, 1, 1]); S.play('poof', { x: this.x, v: .7 }); S.play('sparkle', { x: this.x, v: .6, d: .1 }); this.s.squash(-380); this.effect('fluff', { dur: 9, tick: (f, dt, e) => { f.fluffK = e.t > .6 ? .15 : 0; }, end: f => { f.fluffK = 0; } }); this.say(['음~ 좋아!', '히히!']); W.emit('fluff', this); }
  blown(dir, k, dt) { const s = this.s; s.push(dir * 520 * k * dt, 0); s.pose.bend += (dir * .16 * k - s.pose.bend) * Math.min(1, dt * 8); this.shut = Math.max(this.shut || 0, .12); this.bw = (this.bw || 0) + dt; if (this.bw > .05) { this.bw = 0; const p = s.at(rnd(.2, .8), rnd(.2, .6), P1); s.poke(p.x - dir * 12, p.y, 90 * k, .16); this.skin.fade('wet', .03 * k); this.skin.fade('snow', .05 * k); if (this.skin.much('wet') > .05) this.wasWet = true; else if (this.wasWet && this.foam < .05) this.fluff(); if (this.suds.length && chance(.35)) { const q = this.suds.splice(Math.random() * this.suds.length | 0, 1)[0], a = this.sudAt(q); FX.add({ k: K.foam, x: a.x, y: a.y, vx: dir * rnd(200, 420), vy: rnd(-160, -20), g: 120, s0: q.s * this.w, s1: 14, life: 1.1, vr: 3 }); } } if (!(this.blT > W.t)) { this.blT = W.t + 3.5; this.laugh(); } }
  // 푸르르르 몸 털기: 물방울이 사방으로 튀어 옆 친구도 젖고 화면 유리에도 묻어요
  shakeOff() { if (this.shk > W.t) return; this.shk = W.t + 6; S.play('shake', { x: this.x, p: this.low }); this.shut = .9; let n = 0; const f = () => { if (n++ > 11 || this.mode === 'held') return; this.s.wobble(n % 2 ? 620 : -620); this.skin.fade('wet', .13); const w = this.skin.much('foam') > .1 ? K.foam : K.drop; for (let i = 0; i < 4; i++) { const q = this.s.at(rnd(.1, .9), rnd(.1, .8), P1), d = q.x > this.s.cx ? 1 : -1; FX.add({ k: w, x: q.x, y: q.y, vx: d * rnd(160, 520), vy: rnd(-380, -40), g: 1300, s0: w === K.foam ? 22 : 14, s1: 7, life: .7, c: [.8, .93, 1], a: .9, aim: w === K.drop }); } W.after(.055, f, this); }; f(); W.emit('shakeoff', this); for (const o of W.friends) if (o !== this && Math.abs(o.x - this.x) < 320 && Math.abs(o.lane - this.lane) < 90 && !o.hide) W.after(.2, () => { o.skin.put('wet', o.x > this.x ? .2 : .8, .4, .3, .6); o.s.squash(-200); o.shut = .5; if (chance(.5)) o.say(['으악, 차가워!', '깜짝이야, 히히!']); }, o); }
  cleaned() { this.mudWas = 0; FX.sparkle(this.s.cx, this.s.cy, 14, this.w * .75); FX.stars(this.s.cx, this.s.cy - this.h * .3, 8); S.play('tada', { x: this.x, v: .6 }); this.joy = 1; this.laugh(true); if (!this.slot) this.hop(0, 1.4); V.say([`반짝반짝! ${J(this.name, '이')} 깨끗해졌어요!`, '깨끗해졌어요! 반짝반짝!'], { again: 25, gap: 1 }); W.emit('clean', this); }

  // ---------- 물리(1/120초) ----------
  phys(h) {
    const s = this.s; if (this.glass) return; if (this.far && !s.held) { const go = s.air || s.vcx * s.vcx + s.vcy * s.vcy > 1600; if ((this.farN = (this.farN | 0) + 1) % (go ? 2 : 4)) return; if (go) h *= 2; } /* 멀리서 가만히 선 친구는 드문드문, 날거나 뛰는 친구는 두 걸음을 한 번에(안 보여도 제 빠르기로 날아가 내려앉아요) */ const L = this.ins, foot = s.cy + s.foot - Math.max(0, s.vcy) * h;
    const wx = L ? (L.wet && !L.off ? L : null) : W.waterAt(s.cx, s.cy + s.foot * .6); if (wx && !(this.slot && this.slot.dry)) this.swim(wx, h); else if (this.inW) { this.inW = null; s.right = 1; }
    if (L) { const e = L.ear ? L.ear(this) : 0; s.wallL = L.x0 - e; s.wallR = L.x1 + e; const b = L.floorFor ? L.floorFor(this) : L.bottom; s.floor = s.flatF = this.flo; s.flatY = b; s.floorVX = 0; this.sup = this.onTop = null; }
    else { const st = this.slot && this.seat; s.wallL = st ? -1e9 : 6; s.wallR = st ? 1e9 : W.len - 6; if (st && this.seat.floor !== undefined) { const y = this.seat.floor; s.floor = s.flatF = this.flo; s.flatY = y; s.floorVX = 0; this.sup = this.onTop = null; } else { const u = this.mode === 'held' ? { y: this.lane, top: null } : W.under(s.cx, foot, this.lane, this, this.sup, s.vcy < -60), t = u.top; this.sup = t; this.onTop = t && t.own && t.own.isFriend ? t.own : null; if (t) { if (t.fy) s.floor = t.fy; else { s.floor = s.flatF = this.flo; s.flatY = t.y; } s.floorVX = t.vx || 0; } else { const p = W.placeAt(s.cx), gr = p.def.ground, l0 = this.ln0, ln = this.ln0 = l0 - this.lane > 2 && !s.air && this.mode === 'free' && Math.abs(foot - l0) < 30 ? Math.max(this.lane, l0 - 280 * h) : this.lane;   // 뒷줄로 옮길 때 바닥이 발을 밀어 솟구치지 않게 천천히
        if (gr) s.floor = X => gr(p, X, ln); else { s.floor = s.flatF = this.flo; s.flatY = ln; } s.floorVX = 0; } } }
    s.fric = this.slip ? .06 : 1; s.step(h);
    // 위에서 떨어지다 욕조·상자 입구를 지나면 쏙
    if (!L && this.mode === 'free' && !this.hid && s.vcy > 0 && W.bins.length) { const fy = s.cy + s.foot * .5, b = W.binFall(this, s.cx, fy - s.vcy * h, fy); if (b) { if (b.slot) this.put(b.slot); else this.into(b); } }
    if (s.air) { this.air += h; this.fall = this.mode === 'held' ? 0 : Math.max(this.fall || 0, s.vcy); } else { if (this.air > .12 && this.mode !== 'held') this.landed(this.fall || 0); else if (this.air > .05) this.flew = false; this.air = 0; this.fall = 0; }
  }
  swim(w, h) { const s = this.s; if (!this.inW) { this.inW = w; if (w.enter) w.enter(this, s.vcy, s.cx); } s.right = this.curled ? 6 : 1.6; this.sub = s.buoy(w.top, h, (this.curled ? 3.1 : this.c.sea ? 1.65 : 1.55) * (w.lift || 1), w.flow ? w.flow(s.cx) : 0); if (this.pow.water) this.pow.water(this, w, h); }
  landed(v) {
    const c = this.c, x = this.x, flew = this.flew; this.flew = false; if (this.neat) { this.neat = false; this.s.vcx *= .12; this.s.w0 *= .2; } if (this.pow.land && this.pow.land(this, v)) { if (this.sup && this.sup.hit) this.sup.hit(this, v); W.emit('land', this, v); this.thrown = false; return; }
    if (v > 300) { const k = clamp(v / 1700, .1, 1); this.shut = Math.max(this.shut || 0, .12 + k * .4); S.play(c.wt > 1.8 ? 'thud' : 'flop', { x, v: (.25 + k * .6) * this.loud, p: 1.25 / Math.sqrt(c.wt + .35), gap: this.loud < 1 ? .3 : .035 }); if (!this.ins && !this.onTop) FX.dust(x, this.y - 3, .4 + k * .8 * Math.sqrt(c.wt)); if (c.wt > 2.4 && v > 520) { W.shake(4 + k * 7); for (const t of W.things) if (t !== this && !t.held && Math.abs(t.x - x) < 560) { if (t.isFriend) { if (!t.busy && !t.air) { t.s.push(0, -260 - 160 * k); t.shut = .4; } } else if (t.on) { t.vy = -200 - 240 * k; t.on = false; t.sleep = 0; } } } }
    if (v > 1050 && this.mode === 'free') this.dizzy = Math.max(this.dizzy, 1); if (flew && v > 300) this.laugh(true); if (this.sup && this.sup.hit) this.sup.hit(this, v); W.emit('land', this, v); this.thrown = false;
  }

  // ---------- 매 장면 ----------
  update(dt) {
    const s = this.s, P = s.pose, sk = this.skin, f = sk.f; if (this.glass) { s.quiet = this.far = false; this.glassTick(dt); this.face(dt); return; } this.syncXY(); this.far = !W.seen(this.x, 520); s.quiet = !W.seen(this.x, 420); this.hopT -= dt; this.talkT -= dt; this.breath += dt * (this.mode === 'sleep' ? 1.5 : 2.5); if (W.t - this.comboT > 20) this.combo = 0;
    if (Math.abs(this.sizeTo - this.size) > .002) this.applySize(Math.abs(this.sizeTo - this.size) < .004 ? this.sizeTo : lerp(this.size, this.sizeTo, Math.min(1, dt * 6)));
    const hd = s.at(.5, .06, P1); this.headY = hd.y; this.top.x0 = hd.x - this.w * .3; this.top.x1 = hd.x + this.w * .3; this.top.z = this.z; this.top.off = this.mode === 'held' || this.hide || !!this.ins || this.air > .1 && !this.holds; this.top.vx = s.vcx;
    if (this.mode === 'free' && !this.act && !this.hid && !this.ins && !this.sup && !this.pausedMind && !(this.air > .1)) { const B = W.bandOf(this.x); if (this.lane < B[0]) this.lane = Math.min(B[0], this.lane + 90 * dt); else if (this.lane > B[1]) this.lane = Math.max(B[1], this.lane - 90 * dt); }   // 욕조 뒤로 파고들지 않게
    // 겹친 순서
    if (this.mode === 'held') this.z = 5000; else if (this.slot && this.slot.z !== undefined) this.z = this.slot.z + (this.zAdd || 0); else if (this.ins && this.ins.z !== undefined) this.z = this.ins.z; else if (this.sup) this.z = (this.sup.z !== undefined ? this.sup.z : this.lane) + 1; else this.z = this.lane;
    if (this.chg > 0 && this.ptr && this.ptr.mode === 'press') this.charge(dt); else if (this.chg > 0) this.chg = 0; if (!(this.chg > 0) && !this.has('fire') && !this.has('ice') && sk.tint[3] > 0) sk.tint[3] = Math.max(0, sk.tint[3] - dt * 1.5);
    const br = Math.sin(this.breath), sl = this.mode === 'sleep'; P.sy = 1 + br * (sl ? .032 : .013); P.sx = (1 - br * (sl ? .014 : .008)) * (1 + this.tum * .10);
    if (!s.quiet) this.face(dt); else if ((this.fcT = (this.fcT || 0) + dt) > .06) { this.face(this.fcT); this.fcT = 0; } sk.tick(dt); P.puff += ((this.puffC || 0) + (this.fluffK || 0) - P.puff) * Math.min(1, dt * 8); if (this.seat) { const g = s.grabs.find(q => q.id === 'seat'); if (g) g.ty = this.seatY(); }
    const inW = this.inW && this.c.sea && this.mode !== 'held'; P.wave += ((inW ? .05 : 0) - P.wave) * Math.min(1, dt * 3); P.wt += dt * 7;
    if (this.dizzy > 0) { this.dizzy -= dt * .55; if (!s.held) { s.want = Math.sin(W.t * 7) * .16 * Math.min(1, this.dizzy); this.shut = Math.max(this.shut || 0, .05); if (!(this.dzT > W.t)) { this.dzT = W.t + .5; const q = s.at(.5, -.02, P1); FX.add({ k: K.star, x: q.x + Math.cos(W.t * 6) * 40, y: q.y, s0: 16, s1: 20, life: .5, c: [1, .9, .4], a: .9 }); } } if (this.dizzy <= 0) { if (!this.seat) s.want = 0; this.dizzy = 0; } }
    // 물기는 마르고, 거품은 물 밖에서 천천히 꺼져요. 진흙·물감은 문질러야만 지워져요
    this.wetT -= dt; if (this.wetT < 0) { this.wetT = .5; if (!this.inW) { sk.fade('wet', .012); if (!this.slot) sk.fade('foam', .008); if (W.placeAt(this.x).def.warm !== false) sk.fade('snow', .006); } this.wet = sk.much('wet'); if (this.wet > .12 && !this.inW && chance(.5)) { const q = s.at(rnd(.2, .8), .95, P1); FX.add({ k: K.drop, x: q.x, y: q.y, s0: 9, s1: 7, g: 900, life: .4, c: [.75, .9, 1], a: .8, fout: .1 }); } }
    for (const [k, e] of this.eff) { e.t -= dt; if (e.d.tick) e.d.tick(this, dt, e); if (e.t <= 0) { this.eff.delete(k); if (e.d.end) e.d.end(this, e); } }
    if (sl) { this.zT -= dt; if (this.zT < 0) { this.zT = rnd(1.1, 1.9); const q = s.at(.62, .12, P1); FX.add({ k: K.zzz, x: q.x, y: q.y, vx: 18, vy: -46, s0: 14, s1: 44, life: 1.9, c: [.72, .82, 1], a: .95, wob: 14, fin: .2, fout: .4, z: 2 }); if (chance(.4)) S.play('snore', { x: this.x, v: .14, p: this.low }); } }
    if (sl) { this.curlT -= dt; if (!this.curled && this.curlT < .12 && !this.curlS) { this.curlS = true; s.squash(520); } if (!this.curled && this.curlT <= 0 && !s.byHand && !this.air) { this.curl(true); if (!s.held) s.want = 0; } } else { this.curlS = false; if (this.curled) this.curl(false); }
    if (this.pow.update) this.pow.update(this, dt); this.mind(dt); this.sticks(dt);
  }
  // 표정: 눈 깜빡임, 눈동자, 입
  face(dt) {
    const s = this.s, sk = this.skin, f = sk.f, P = s.pose, sl = this.mode === 'sleep' && !(this.drowse > W.t); if (this.sadT > 0) this.sadT -= dt; this.cryK += ((this.sadT > 0 && !sl ? 1 : 0) - this.cryK) * Math.min(1, dt * 7);
    this.tBlink -= dt; if (this.shut > 0) this.shut -= dt; if (this.tBlink < -.12) this.tBlink = chance(.18) ? .12 : rnd(1.6, 5); const lid = this.shut > 0 || this.tBlink < 0 || sl || this.cryK > .5 ? 1 : this.drowse > W.t ? .38 : 0; f.blink += (lid - f.blink) * Math.min(1, dt * 36); if (Math.abs(lid - f.blink) < .05) f.blink = lid;
    if (this.talking) { const o = Math.sin(W.t * 19) > -.2; this.mouthTo = o ? 1 : .1; this.aahT = .06; this.aahK = o ? 1.22 : 1; } else if (!this.chew) this.mouthTo = 1;
    // 입: 0 다문 입 ~ 1 웃는 입 ~ 1.38 넘게 벌리면 활짝 웃는 그림으로
    this.mouth += (this.mouthTo - this.mouth) * Math.min(1, dt * 18); if (this.aahT > 0) this.aahT -= dt; const A = Math.max(this.aahT > 0 ? this.aahK : 1, this.want1 || 1); this.want1 = 0; this.aah += (A - this.aah) * Math.min(1, dt * 16); const bg = this.aah > 1.38 ? 1 : 0; f.big += (bg - f.big) * Math.min(1, dt * 28); if (Math.abs(bg - f.big) < .05) f.big = bg; f.mouth = lerp(.16, 1, clamp(this.mouth, 0, 1)) * (1 + (clamp(this.aah, 1, 1.5) - 1) * .95) * (1 - .6 * this.cryK);
    // 바라보기: 정해 준 것 → 잡은 손가락 → 화면을 만지는 손가락 → 마지막에 만진 친구
    if (this.look && W.ptr.get(this.look.id) !== this.look) this.look = null; let L = this.lookAt || this.act && this.act.gaze || null; if (!L && W.gaze && W.t - W.gaze.t < 2.4) L = W.gaze; if (!L && this.look) L = this.look; if (!L && W.lead && W.lead !== this && Math.abs(W.lead.x - this.x) < 620) L = W.lead; let ex = 0, ey = 0, lk = 0, bd = 0; if (L && !sl) { const Lx = L.isFriend ? L.s.cx : L.x, Ly = L.isFriend ? L.s.cy - L.h * .15 : L.y, dx = Lx - s.cx, dy = Ly - (s.cy - this.h * .15), k = 1 / Math.max(160, Math.hypot(dx, dy)); ex = dx * k; ey = dy * k; if (this !== W.lead || this.lookAt) { lk = clamp(dx / 420, -1, 1) * .07; bd = clamp(dx / 500, -1, 1) * .05; } } else if (!sl) { ex = Math.sin(W.t * .5 + this.breath * .1) * .4; }
    const c = Math.cos(-s.a), n = Math.sin(-s.a), q = Math.min(1, dt * 9); sk.look[0] += ((ex * c - ey * n) * .021 - sk.look[0]) * q; sk.look[1] += ((ex * n + ey * c) * .015 - sk.look[1]) * q; if (!(Math.abs(sk.look[0]) + Math.abs(sk.look[1]) < 9)) sk.look[0] = sk.look[1] = 0; if (!(this.has('lean'))) { P.lean += (lk - P.lean) * Math.min(1, dt * 5); P.bend += (bd - P.bend) * Math.min(1, dt * 5); }
  }

  // ---------- 마음 ----------
  mind(dt) {
    if (!(this.mudT > W.t)) { this.mudT = W.t + .5; if (this.beard) this.bearded(); const m = this.mud, fo = this.foam; this.mudWas = Math.max(this.mudWas || 0, m); if (m > 0 && m < .06 && this.mudWas > .1) this.skin.vanish(); if (this.mudWas > .12 && m < .02 && fo < .12 && this.suds.length < 8 && !this.skin.melting) this.cleaned(); if (this.mode === 'free' && !this.air && !this.inW && !(this.wtT > W.t || W.towT > W.t) && this.skin.much('wet') > .24 && chance(this.id === 'puppy' ? .8 : .25)) this.shakeOff(); if (this.suds.length && !this.slot && chance(.2)) { const q = this.suds[Math.random() * this.suds.length | 0]; q.S -= .05; if (q.S < .05) this.suds.splice(this.suds.indexOf(q), 1); } }
    if (this.pausedMind || this.mode !== 'free' || this.air || this.down2 > W.t) return; this.tNext -= dt; if (this.act) { this.act.t += dt; if (this.act.f(this, dt, this.act) === true || this.act.t > 9) { this.act = null; this.tNext = rnd(1, 3.2); } } else if (this.tNext <= 0 && !this.look) this.choose();
  }
  choose() {
    const s = this.s, p = W.placeAt(this.x), night = W.night > .55, calm = this.calm > W.t; if (this.sup && this.sup.own && this.sup.own.isFriend) { if (chance(.3)) this.hop(chance(.5) ? 170 : -170, 1); else s.squash(-160); this.tNext = rnd(1.5, 4); return; }
    if (this.sup && !this.sup.walk) { this.tNext = rnd(2, 5); this.upN = (this.upN || 0) + 1; if (this.upN > 2 && !calm && chance(.5)) { this.upN = 0; this.hop(chance(.5) ? 230 : -230, 1.1); } else if (chance(.4)) s.squash(-180); return; } this.upN = 0;   // 선반·상자 위에 올라가 있으면 조금 있다가 폴짝 내려와요
    // 욕조·침대 앞처럼 가리면 안 되는 자리에 있으면 옆으로 비켜요
    const av = p.def.avoid, inA = x => av && av.find(q => x > p.x + q[0] && x < p.x + q[1] && full(p, q, this)), blk = inA(this.x), see = W.seen(this.x, -50); if (blk && !calm) { const l = p.x + blk[0] - this.w * .5, r = p.x + blk[1] + this.w * .5, L = l > p.x + 80, R = r < p.x + p.w - 80, sl = W.seen(l, -50), sr = W.seen(r, -50); this.walk(!L ? r : !R ? l : sl !== sr ? (sl ? l : r) : Math.abs(this.x - l) < Math.abs(this.x - r) ? l : r); return; }
    if (!calm && p.def.lure && chance(.4)) { const q = p.def.lure(p, this); if (q) { this.walk(q.x, q.done, q.lane); return; } }
    const r = Math.random(), o = W.friends.find(o => o !== this && o.mode === 'free' && !o.hid && Math.abs(o.x - this.x) < 460 && Math.abs(o.x - this.x) > 60);
    if (night && r < .3) { this.shut = 1; this.gape(.9, 1.6); S.play('yawn', { x: this.x, v: .25, p: this.low }); this.tNext = rnd(3, 6); return; }
    if (!calm && r < .26) { const a = p.x + 110, b = p.x + p.w - 110; let to = this.x + rnd(-300, 300); if (see && !W.seen(to, -50)) to = this.x - (to - this.x) * .5; to = clamp(to, a, b); if (inA(to)) to = this.x; this.walk(to, null, clamp(this.lane + rnd(-50, 50), p.band[0], p.band[1])); return; }
    if (r < .38) { this.act = { t: 0, n: 2 + (Math.random() * 2 | 0), f: (f, dt, a) => { if (!f.air && f.hopT <= 0 && a.t > (a.k || 0) * .55) { a.k = (a.k || 0) + 1; f.hop(0, .8); } return a.k > a.n; } }; return; }
    if (r < .5 && this.pow.idle && !(this.pwT > W.t) && W.seen(this.x, -80)) { this.pwT = W.t + rnd(18, 40); this.pow.idle(this); this.tNext = rnd(3, 6); return; }
    if (r < .66 && o) { const say = () => { this.lookAt = null; if (Math.abs(o.x - this.x) < 480 && o.mode === 'free') { this.cry(.2); W.after(.5, () => { o.lookAt = this; o.s.squash(-220); o.cry(.2); W.after(.9, () => { o.lookAt = null; }, o); }, o); } }; if (calm) { this.lookAt = o; W.after(.5, say, this); this.tNext = rnd(3, 6); } else { const to = clamp(o.x + (o.x > this.x ? -1 : 1) * (o.w * .5 + this.w * .5), p.x + 80, p.x + p.w - 80), b = W.bandOf(to); this.walk(to, say, clamp(o.lane, b[0], b[1])); this.act.gaze = o; } return; }
    s.squash(-160); if (chance(.3)) this.shut = .5; this.tNext = rnd(1.6, 4.4);
  }
  // 지나는 길에서는 늘 욕조·침대·식탁 앞줄로. 일부러 가구 뒤나 위로 가는 걸음(갈 줄이 그 자리 바닥 밖)만 곧장
  walk(x, done, lane) { const to = lane === undefined ? this.lane : lane, b = W.bandOf(x), on = lane === undefined || lane >= b[0] && lane <= b[1]; this.act = { t: 0, x, f: (f, dt, a) => { const d = a.x - f.x, B = on && !f.ins && !f.sup ? W.bandOf(f.x) : null; f.lane += clamp((B ? clamp(to, B[0], B[1]) : to) - f.lane, -190 * dt, 190 * dt); if (Math.abs(d) < 34) { if (done) done(f); return true; } if (!(a.q > a.t)) { if (Math.abs(f.x - a.px) < 24) return true; a.q = a.t + 2.2; a.px = f.x; } if (!f.air && f.hopT <= 0) { a.w = (a.w || 0) - dt; if (a.w <= 0) { f.hop(clamp(d, -1, 1) * Math.min(Math.abs(d) * 1.05, 130 * f.c.sp * (f.id === 'crab' ? 1.3 : 1)), .55); a.w = .34 / f.c.sp; f.s.wobble(clamp(d, -1, 1) * -90); } } return false; } }; }
  // 효과 걸기(음식·놀이). d: {dur, start, tick, end, again}
  effect(name, d, dur) { const o = this.eff.get(name); if (o) { o.t = Math.max(o.t, dur || d.dur); o.n = (o.n || 1) + 1; if (d.again) d.again(this, o); return o; } const e = { d, t: dur || d.dur, n: 1 }; this.eff.set(name, e); if (d.start) d.start(this, e); return e; }
  uneffect(name) { const e = this.eff.get(name); if (e) { this.eff.delete(name); if (e.d.end) e.d.end(this, e); } }
  has(n) { return this.eff.has(n); }
  sticks(dt) { for (let i = this.stick.length - 1; i >= 0; i--) { const k = this.stick[i]; if (k.t !== undefined && (k.t -= dt) <= 0) this.stick.splice(i, 1); } }

  // ---------- 그리기 ----------
  // 발밑 바닥. 한 장면 안에서 눈밭(yard_snow.js)과 그림자가 같은 것을 물어서, 자리가 그대로면 적어 둔 답을 써요
  below() { const s = this.s, y = s.cy + s.foot * (this.mode === 'held' ? .6 : .5), q = this.bel || (this.bel = { n: -1 }); if (q.n !== W.n || q.x !== s.cx || q.y !== y || q.l !== this.lane) { q.n = W.n; q.x = s.cx; q.y = y; q.l = this.lane; q.g = W.under(s.cx, y, this.lane, this); } return q.g; }
  draw(R) {
    if (this.hide) return; const s = this.s; if (!this.ins && !this.glass && !(this.slot && this.slot.noSh)) { const g = this.mode !== 'held' && this.sup ? null : this.below(), T = g ? g.top : this.sup, gy = g ? g.y : T.fy ? T.fy(s.cx) : T.y, up = Math.max(0, gy - (s.cy + s.foot)); if (!this.inW) W.shadow(s.cx, gy - 3, this.w * (.92 + up / 1100), .33 * Math.max(.12, 1 - up / 560), this.h * .17, T); }
    const sky = W.sun, p = W.placeAt(s.cx), Lt = p.def.lamp ? p.def.lamp(p, this) : null, L = Lt || LIGHT; if (!Lt) { L.x = sky.x; L.y = sky.y; L.r = 1; L.g = .96; L.b = .84; L.rim = .26; L.spec = .08; } if (this.fogT > W.t) FX.draw(this); if (this.pow.under) this.pow.under(this, R); if (this.pre) this.pre(R); this.skin.draw(s, L); if (this.suds.length) this.drawSuds(); if (this.stick.length) this.drawSticks(R); if (this.pow.draw) this.pow.draw(this, R); if (this.post) this.post(R);
  }
  // 몸에 붙인 것(반창고·모자·눈알). k: {tx 그림, u, v 자리, w 폭(몸 폭의 비율), rot, ay, t 남은 시간}
  drawSticks(R) { for (const k of this.stick) { const t = k.tx; if (!t || !t.ready) continue; const m = this.uv(k.u, k.v), mu = m.u, mv = m.v, a = this.s.at(mu - .05, mv, P1), b = this.s.at(mu + .05, mv, P2), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, w = k.w * (this.curled ? this.H1 * this.m.ar * this.size : this.w), h = w * t.h / t.w; R.spr(t, x, y, w, h, { rot: Math.atan2(b.y - a.y, b.x - a.x) + (k.rot || 0), ay: k.ay === undefined ? .5 : k.ay, c: k.t !== undefined && k.t < .4 ? col(1, 1, 1, k.t / .4) : undefined }); } }
}

// 살이 맞닿으면 묻은 것이 옮아요: 더 지저분한 쪽에서 깨끗한 쪽의 맞닿은 자리로. 처음 묻은 친구는 깜짝 놀라 묻은 데를 보다가 웃어요
export function smudge(a, b, k = 1) {
  if (b.mud > a.mud) { const t = a; a = b; b = t; } const m = a.mud; if (m < .08 || m < b.mud + .04) return false; const s = b.s, d = Math.sign(s.cx - a.s.cx) || 1, x = (a.s.cx + s.cx) / 2, c = a.skin.lastC || undefined, h = Math.min(a.h, b.h), I = b.skin.inside;
  for (let i = 0, n = 0; i < 24 && n < 6; i++) { const y = lerp(a.s.cy, s.cy, .5) + rnd(-.30, .40) * h, q = s.inv(x + d * rnd(0, .34) * b.w, y, P1); if (!(I[clamp(q.v * 16 | 0, 0, 15) * 16 + clamp(q.u * 16 | 0, 0, 15)] > .4)) continue; n++; b.skin.put('paint', clamp(q.u, .08, .92), clamp(q.v, .16, .96), rnd(.07, .11), .85 * k, c); const u = a.s.inv(x - d * rnd(.02, .12) * a.w, y, P1); a.skin.wipe('paint', u.u, u.v, .10, .16 * k); }
  if (b.smT > W.t) return true; b.smT = W.t + 6; S.play('mud', { x, v: .5 * Math.max(a.loud, b.loud), p: 1.2 }); FX.burst(K.ball, x, s.cy, 5, { sp: 190, s: 12, s1: 5, g: 800, life: .45, c }); if (b.mode === 'sleep') return true; const at = { x, y: s.cy + b.h * .1 }; W.after(.3, () => { b.lookAt = at; b.gape(.5, 1.5); b.s.squash(-220); }, b); W.after(1.3, () => { if (b.lookAt === at) b.lookAt = null; b.laugh(true); if (a.mode !== 'sleep') a.laugh(); }, b); W.emit('smudge', a, b); return true;
}
// 친구끼리 부딪히면 말랑하게 밀려요. 얼굴을 맞대면 뽀뽀
// 비켜 줘야 하는 자리 q=[왼쪽,오른쪽,몇 명까지 괜찮은지]에 이미 그만큼 서 있는지
const full = (p, q, me) => { if (q[3] && me.h > q[3]) return true; let n = 0; for (const o of W.friends) if (o !== me && o.mode === 'free' && !o.slot && !o.hide && o.x > p.x + q[0] && o.x < p.x + q[1]) n++; return n >= (q[2] || 0); };
export function bump(dt) {
  const F = W.friends; for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) {
    const a = F[i], b = F[j], dx = b.s.cx - a.s.cx; if (dx > 420 || dx < -420 || a.hide || b.hide || a.glass || b.glass || a.far && b.far) continue; if ((a.ins || null) !== (b.ins || null)) continue; if (a.onTop === b || b.onTop === a || a.stk === b || b.stk === a) continue; if (!a.ins && a.mode !== 'held' && b.mode !== 'held' && Math.abs(a.lane - b.lane) > 46) continue; if ((a.slot && a.slot.solo) || (b.slot && b.slot.solo)) continue;
    const dy = b.s.cy - a.s.cy, rx = (a.w + b.w) * .36, ry = (a.h + b.h) * .4, q = (dx / rx) ** 2 + (dy / ry) ** 2; if (q >= 1) continue; const o = 1 - Math.sqrt(q), d = Math.abs(dx) < 2 ? (i % 2 ? 1 : -1) : Math.sign(dx), f = o * 5200 * dt, wa = a.slot ? (a.ins ? .6 : .12) : 1, wb = b.slot ? (b.ins ? .6 : .12) : 1, m = a.c.wt + b.c.wt; a.s.push(-d * f * b.c.wt / m * 2 * wa, 0); b.s.push(d * f * a.c.wt / m * 2 * wb, 0);
    const v = Math.abs(a.s.vcx - b.s.vcx); if (v > 460 && !(a.bT > W.t)) { a.bT = W.t + .5; const x = (a.s.cx + b.s.cx) / 2, y = (a.s.cy + b.s.cy) / 2; S.play('squish', { x, v: .5 * Math.max(a.loud, b.loud), gap: .15 }); FX.add({ k: K.bang, x, y, s0: 20, s1: 74, life: .22, c: [1, .95, .6], a: .9 }); a.s.poke(x, y, 420); b.s.poke(x, y, 420); if (chance(.6)) (a.mode === 'held' ? b : a).laugh(); }
    if (a.mode === 'held' !== (b.mode === 'held') && o > .12 && !(a.skT > W.t)) { a.skT = W.t + .3; smudge(a, b, .7); }
    if (a.mode === 'held' !== (b.mode === 'held') && v < 160 && o > .16 && !(a.kisT > W.t) && !(b.kisT > W.t)) { a.kisT = b.kisT = W.t + 7; a.shut = b.shut = 1.1; const x = (a.s.cx + b.s.cx) / 2, y = Math.min(a.pt('m', {}).y, b.pt('m', {}).y); W.after(.35, () => { S.play('kiss', { x, v: .8 }); FX.hearts(x, y - 20, 6); for (const f of [a, b]) { f.skin.tint = [1, .55, .6, .4]; f.s.wobble(200); f.joy = 1; } W.emit('kiss', a, b); }, a); }
  }
}

// 부탁 놀이의 이야기들: 날마다 방 순서와 하는 놀이가 달라요. ask.js가 이야기를 이끌고, 여기에는 이야기 열 가지와 새 놀이들이 있어요
//  - 새 놀이를 더할 때는 아래 KINDS에 넣고 TALES에서 불러요. 말은 녹음이 있는 문장만 써요
import { W, Prop, clamp, lerp, rnd, pick, chance, ease } from './core/world.js';
import { FX, K } from './core/fx.js';
import { S } from './core/sound.js';
import { J } from './core/voice.js';
import { col } from './core/gl.js';
import { Dir } from './director.js';

const P1 = { x: 0, y: 0 }, TREE = (m => m < 3 || m > 9)(new Date().getMonth()) ? 'snow' : 'grow', YARD = ['pop', 'hide', 'jump', TREE];
// o 방 순서(0 마당, 1 욕실, 2 부엌, 3 침실), k 방마다 할 수 있는 놀이. 진흙(mud) 다음은 꼭 씻는 놀이, 잠(sleep)은 맨 끝, 깨우기(wake)는 맨 처음
export const TALES = [
  { o: [0, 1, 2, 3], k: [['mud'], ['full'], ['snack', 'share'], ['sleep']] },          // 진흙 놀이 하는 날
  { o: [3, 1, 2, 0], k: [YARD, ['teeth'], ['soup', 'snack'], ['wake']] },               // 아침부터 시작하는 날
  { o: [0, 1, 3, 2], k: [['mud'], ['wash'], ['cake'], ['hide']] },                      // 씻고 생일 파티 가는 날
  { o: [2, 0, 1, 3], k: [['mud'], ['full'], ['soup'], ['sleep']] },                     // 수프를 끓이는 날
  { o: [3, 0, 2, 1], k: [['jump', TREE], ['pop'], ['share'], ['hide']] },               // 숨바꼭질 하는 날
  { o: [2, 1, 0, 3], k: [[TREE, 'hide'], ['teeth'], ['snack'], ['show']] },             // 노래하는 날
  { o: [0, 3, 2, 1], k: [['hide', 'pop'], ['teeth', 'pop'], ['cake'], ['show']] },      // 생일 공연 하는 날
  { o: [1, 0, 2, 3], k: [['jump', 'pop', TREE], ['teeth'], ['share', 'soup'], ['sleep']] },
  { o: [3, 2, 0, 1], k: [['mud'], ['wash'], ['snack', 'share'], ['wake']] },
  { o: [1, 3, 0, 2], k: [['hide', 'jump'], ['pop'], ['cake', 'soup'], ['show', 'hide']] },
];
// 다 한 방에 다시 가면 이 가운데 다른 놀이
export const AGAIN = [YARD, ['teeth', 'pop'], ['snack', 'share', 'soup', 'cake'], ['hide', 'show']];

// 냠: 한 입 먹고 오물오물 웃어요
export const munch = (f, x, y) => { S.play('chomp', { x, v: .7, p: f.low }); S.play('munch', { x, v: .5, d: .16 }); FX.burst(K.crumb, x, y, 9, { sp: 230, s: 12, s1: 5, g: 900, life: .6, c: [.95, .78, .5] }); FX.hearts(x, y - 60, 3); f.s.squash(-220); f.lookAt = null; W.munch(f, 1.5, () => f.laugh(true), .5); };

// ---------- 부탁에 쓰는 작은 물건 ---------- 통 나타나고(s 0→1), 둥실거리고(bob), 휙 날아가고(fly), 쏙 사라져요(out)
class Bit extends Prop {
  constructor(o) { super({ s: 0, so: 1, bob: 0, rs: 0, ...o }); this.x0 = this.x; this.y0 = this.y; this.ph = rnd(6.28); this.fl = null; this.used = false; }
  tick(dt) {
    this.s += (this.so - this.s) * Math.min(1, dt * 9); if (this.so === 0 && this.s < .05) { W.remove(this); return; }
    const q = this.fl; if (q) { q.t += dt / q.d; const k = Math.min(1, q.t), e = ease(k), m = typeof q.to === 'function' ? q.to() : q.to; this.x = lerp(q.x, m.x, e); this.y = lerp(q.y, m.y, e) - Math.sin(k * Math.PI) * q.up; this.rot = lerp(q.r, m.r || 0, e) + Math.sin(k * Math.PI) * q.spin; this.vr = 0; if (k >= 1) { this.fl = null; this.x0 = this.x; this.y0 = this.y; if (q.then) q.then(this); } return; }
    if (this.keep) { this.rot = this.keep(dt) || 0; this.vr = 0; return; }
    if (this.bob) { this.x = this.x0 + Math.sin(W.t * .7 + this.ph) * this.bob * 1.4; this.y = this.y0 + Math.sin(W.t * 1.3 + this.ph) * this.bob; }
  }
  // 날아가기. to는 자리나 자리를 주는 함수, then은 다 간 다음
  fly(to, d, then, up = 110, spin = .25) { this.fl = { t: 0, d, x: this.x, y: this.y, r: this.rot, to, up, spin, then }; S.play('whoosh', { x: this.x, v: .22, p: 1.5 }); }
  out() { this.so = 0; this.noHit = true; this.used = true; }
  draw(R) {
    this.size(); const s = this.s, k = this.k, w = this.w * s * (2 - k), h = this.h * s * k; if (this.ic !== undefined) { const g = this.glo; if (g) { FX.icon(K.ball, this.x, this.y - this.h * .5, this.w * s * k * 1.06, g, .5); } FX.icon(this.ic, this.x, this.y - this.h * .5, this.w * s * k, this.tint || [1, 1, 1], .95); return; } if (!this.tx || !this.tx.ready) return;
    if (this.sh && !this.fl) W.shadow(this.x, this.y - 2, this.w * s * .95, .26); const c = this.tint; R.spr(this.tx, this.x, this.y, w, h, { ax: .5, ay: 1, rot: this.rot, c: c ? col(c[0], c[1], c[2], 1) : undefined }); if (this.over) this.over(R, s);
  }
}
const mk = (a, r, o) => { const b = W.add(new Bit({ s: W.seen(o.x, 60) ? 0 : 1, ...o }), W.P[r]); a.props.push(b); return b; };
// 누른 것, 없으면 누른 곳에서 가장 가까운 것, 풍선을 눌렀거나 스스로 할 때는 맨 앞의 것
const left = L => L.filter(b => !b.used && !b.dead), dist = (b, x, y) => Math.hypot(x - b.x, y - b.y + b.h * .5);
const aim = (L, by, t, x, y) => { const Q = left(L); if (t instanceof Bit && Q.includes(t)) return t; if (by === 'tap' && x !== undefined) Q.sort((p, q) => dist(p, x, y) - dist(q, x, y)); return Q[0] || null; };
const byHand = (L, x, y, t, r = 170) => left(L).some(b => b === t || !(t && t.isFriend) && dist(b, x, y) < Math.max(r, b.w * .7)), lit = (b, r) => b ? { x: b.x, y: b.y - b.h * .5, r: r || Math.max(74, b.w * .7), t: b } : null;
const done0 = (a, s) => Math.min(a.kn[a.i], s.need(a) - 1), nm = f => f.name;
// 한 소절: 톡할 때마다 노래가 조금씩 이어져요
const tune = (x, L) => L.forEach((n, i) => { S.play('ding', { x, v: .42, p: .72 * Math.pow(2, n / 12), d: i * .19, rnd: 0, gap: 0 }); });
const sway = (a, k) => a.crew().forEach((f, i) => { if (f.held || f.mode === 'sleep') return; W.after(i * .09, () => { f.s.wobble((k + i) % 2 ? 260 : -260); if (f.slot) f.s.squash(-240); else if (!f.air) f.hop(0, .9); f.gape(.35, 1.5); FX.notes(f.s.cx + rnd(-30, 30), f.s.cy - f.h * .5, 2); }, f); });

export const kinds = ({ STEPS, still, topOf, set, inBed, rinse }) => {
  // ---- 풍선·비눗방울 터뜨리기 ----
  const popper = o => ({
    need: () => 5, gap: .2, wait: 2, imgs: o.imgs, spots: o.spots, pic: () => o.pic, lines: () => o.lines, more: a => a.n > 1 ? o.more : o.lines,
    early(a) { const p = W.P[o.r]; if (o.early) o.early(a); a.set = o.at.slice(done0(a, this)).map((q, i) => mk(a, o.r, { x: p.X(q[0]), y: q[1], z: 790 + i, bob: 13, pad: 14, ...o.look(i) })); },
    start: o.start, tick: o.tick, stay: o.stay, end: o.end,
    at: (a, x, y, t) => byHand(a.set, x, y, t), glow: a => lit(left(a.set)[0]),
    act(a, by, t, x, y) { const b = aim(a.set, by, t, x, y); if (!b) return false; b.used = true; W.remove(b); const X = b.x, Y = b.y - b.h * .6; o.pop(X, Y, a); FX.ring(X, Y, 190, [1, 1, 1], .4, .8); if (!a.star.held) a.star.hop(0, .9); if (a.n % 2) a.star.laugh(true); a.n++; if (a.n === 1 && o.first) a.tell(o.first, 2); return true; },
  });
  const balloons = popper({
    r: 'yard', imgs: ['chars/acc_balloon.webp'], pic: 'chars/acc_balloon.webp', spots: () => ({ star: [930, 772], yuju: [665, 718], pal: [462, 772] }), at: [[930, 430], [560, 470], [1290, 480], [740, 360], [1120, 350]], lines: ['와, 풍선이에요!'], more: ['풍선이 날아가요! 톡 잡아요!', '한 번 더!'], first: ['펑! 터졌다!'], end: () => ['최고예요!', '와, 멋져요!'],
    look: i => ({ art: 'chars/acc_balloon.webp', w: 112, h: 234, tint: [[1, 1, 1], [1, .9, .45], [.72, .8, 1], [1, .72, .8], [.9, .62, 1]][i] }), pop: (x, y) => { S.play('pop', { x, v: .8, p: rnd(.8, 1.1) }); FX.confetti(x, y, 18, { sp: 480 }); FX.stars(x, y, 6); },
  });
  const suds = popper({
    r: 'bath', imgs: [], pic: 'soap', spots: () => ({ star: [880, 772], yuju: [1070, 720] }), at: [[640, 420], [250, 400], [860, 330], [690, 245], [1010, 255]], lines: ['비눗방울 놀이해요'], more: ['큰 방울을 톡톡 눌러요!', '방울이 많아졌어요! 이제 톡톡 터뜨려요!'], end: a => { const f = a.star, p = W.P.bath; a.later(1.1, () => { if (f.slot === p.tub) { f.launch(clamp((p.X(845) - f.s.cx) / .93, 250, 620), -1080, 0); f.neat = true; f.thrown = false; rinse(f); } }); return ['다섯! 다 터뜨렸어요!']; },
    look: i => ({ ic: K.bubble, w: [150, 130, 120, 140, 126][i], h: [150, 130, 120, 140, 126][i], bob: 20, glo: [[1, .55, .75], [.45, .75, 1], [.75, .6, 1], [1, .8, .35], [.4, .85, .75]][i] }), pop: (x, y) => { S.play('bubpop', { x, v: .8, p: rnd(.8, 1.2) }); S.play('popone', { x, v: .4 }); FX.bubbles(x, y, 9); FX.splash(x, y, .4); },
    early(a) { a.sub = -1; a.hold = 0; if (!W.seen(W.P.bath.X(420), 420)) { Dir.t.fill(118, 5); if (W.P.bath.faucet.on) W.P.bath.faucet.turn(false); } },
    // 주인공은 욕조에 퐁당 들어가서 놀아요
    start(a) { const f = a.star, p = W.P.bath; a.later(.5, () => { if (f.slot !== p.tub && a.ready(f, p.tub, p.X(420), p.water.y - 30, 1.5)) { f.launch(clamp((p.X(420) - f.s.cx) / .8, -1300, 1300), -760); f.thrown = false; S.play('whee', { x: f.x, v: .4, p: f.low }); a.later(.85, () => { if (a.clear(f, p.tub)) { f.s.set(p.X(420), p.water.y - 30, 0); f.syncXY(); f.put(p.tub); } }); } }); },
    tick(a) { if (a.star.id === 'cat' && a.star.pw) a.star.pw.brave = W.t + 6; }, stay: (a, f) => f.slot === W.P.bath.tub || a.jump > W.t,
  });

  // ---- 숨바꼭질 ---- 유주와 구경 친구가 숨고, 주인공이 찾아요. 빈 곳에서는 오리가 나와요
  const OUT = [50, 30, 10], hider = o => ({
    need: () => 3, gap: .45, wait: 2.2, imgs: [o.art, 'chars/duck.webp'], pic: () => o.art,
    pre(a) { if (!a.hid || a.hid.r !== o.r || a.hid.n !== a.round || !a.kn[a.i]) a.hid = { r: o.r, n: a.round, at: [0, 1, 2].sort(() => Math.random() - .5), f: [] }; },
    spots(a) { const h = a.hid && a.hid.r === o.r ? a.hid : { at: [0, 1, 2], f: [] }, q = k => [o.xs[h.at[k]] + (h.f.includes(k) ? OUT[h.at[k]] : 0), h.f.includes(k) ? 768 : 722]; return { star: o.star, yuju: q(0), pal: q(1) }; },
    lines: () => ['우리 숨을게! 잘 봐!'], more: () => ['어디 숨었을까요?', '친구들이 어디 숨었을까요?'],
    early(a) { const p = W.P[o.r], h = a.hid; h.f.length = Math.min(h.f.length, done0(a, this)); a.set = [0, 1, 2].filter(k => !h.f.includes(k)).map(k => mk(a, o.r, { art: o.art, x: p.X(o.xs[h.at[k]]), y: 764, z: 756, w: o.w, h: o.w, sh: true, k9: k, pad: 8 })); a.rs = W.t + 3; },
    who: (a, b) => b.k9 === 0 ? a.yuju : b.k9 === 1 ? a.pal : null,
    at(a, x, y, t) { return byHand(a.set, x, y, t, 150) || !!t && left(a.set).some(b => this.who(a, b) === t); },
    act(a, by, t, x, y) {
      const Q = left(a.set), b = t && t.isFriend && t !== a.star && Q.find(b => this.who(a, b) === t) || aim(a.set, by, t, x, y); if (!b) return false; const f = this.who(a, b), Y = b.y - b.h * .5; if (f && a.tA < 8 && Math.abs(f.s.cx - b.x) > 130) { b.boing(6); o.rustle(b); return false; }   // 아직 숨으러 가는 중이면 부스럭만
      a.hid.f.push(b.k9); b.out(); o.rustle(b, 1); FX.poof(b.x, Y, 1.1); S.play('tada', { x: b.x, v: .25, p: 1.2 }); a.n++;
      if (f && !f.dead) { f.laugh(true); FX.hearts(f.s.cx, topOf(f), 6); if (!f.held && !f.glass) a.move(f, W.P[o.r].X(o.xs[a.hid.at[b.k9]] + OUT[a.hid.at[b.k9]]), 768); a.tell([`까꿍! ${J(nm(f), '을')} 찾았어요!`, '찾았다!'], 2); } else { const d = mk(a, o.r, { art: 'chars/duck.webp', x: b.x, y: 764, z: 758, w: 130, h: 130, s: 0, sh: true, snd: 'squeak' }); d.used = true; d.fly({ x: b.x, y: 766 }, .6, d => { d.boing(8); S.play('squeak', { x: d.x, v: .5 }); }, 190, 0); a.tell(['폴짝! 나왔다!'], 2); }
      if (!a.star.held) a.star.hop(0, 1); return true;
    },
    // 가끔 부스럭부스럭해서 어디 있는지 알려 줘요
    tick(a) { if (a.rs > W.t) return; a.rs = W.t + rnd(2, 3.2); const Q = left(a.set).filter(b => this.who(a, b)); if (Q.length) { const b = pick(Q); b.boing(3.5); o.rustle(b); } },
    glow: a => lit(left(a.set)[0], o.w * .6), end: () => ['와! 다 찾았어요!'],
  });
  const leaf = (b, big) => { S.play('cloth', { x: b.x, v: big ? .5 : .2, p: 1.3 }); FX.burst(K.leaf, b.x, b.y - b.h * .6, big ? 14 : 4, { sp: big ? 380 : 190, s: 24, s1: 14, g: 420, dr: 1.2, life: 1, vr: 5, cs: [[.45, .8, .35], [.6, .88, .4], [.35, .7, .35]] }); }, paper = (b, big) => { S.play('wood', { x: b.x, v: big ? .5 : .2, p: 1.3 }); if (big) FX.confetti(b.x, b.y - b.h * .7, 16, { sp: 420 }); else FX.sparkle(b.x, b.y - b.h * .8, 3, 50); };

  // ---- 눈사람 ---- 다음 조각이 하나씩 나오고, 톡하면 제자리로 휙
  const SNOW = [{ art: 'sn_ball', w: 225, h: 228, x: 0, y: 764 }, { art: 'sn_ball', w: 165, h: 167, x: 0, y: 566 }, { art: 'sn_scarf', w: 128, h: 142, x: 6, y: 645 }, { art: 'sn_nose', w: 66, h: 38, x: 16, y: 508 }, { art: 'sn_hat', w: 142, h: 124, x: 0, y: 445 }], SX = 900;
  const snow = {
    need: () => 5, gap: .3, wait: 2.4, imgs: [...new Set(SNOW.map(q => q.art))], spots: () => ({ star: [520, 772], yuju: [400, 716], pal: [1090, 716] }), pic: () => 'chars/xm_snowman.webp', lines: () => ['하얀 눈이다!'], more: () => ['한 번 더!', '하얀 눈이다!'],
    part(a, i, on) { const q = SNOW[i], p = W.P.yard; const b = mk(a, 'yard', { art: q.art, w: q.w, h: q.h, x: p.X(on ? SX + q.x : 715), y: on ? q.y : 772, z: 745 + i * .1, sh: !i || !on, i9: i }); if (on) b.used = true; else { b.z = 776; a.next1 = b; } return b; },
    early(a) { const n = done0(a, this); a.set = []; for (let i = 0; i < n; i++) a.set.push(this.part(a, i, true)); a.set.push(this.part(a, n)); },
    at: (a, x, y, t) => byHand(a.set, x, y, t) || !(t && t.isFriend) && Math.abs(x - W.P.yard.X(SX)) < 130 && y > 330 && y < 780,
    act(a) {
      const b = a.next1; if (!b || b.fl || b.used || b.dead) return false; const i = b.i9, q = SNOW[i], k = a.key; b.used = true; b.z = 745 + i * .1; b.fly({ x: W.P.yard.X(SX + q.x), y: q.y }, .6, () => { b.boing(7); b.sh = !i; S.play(i < 2 ? 'flop' : 'pop', { x: b.x, v: .5, p: 1 + i * .1 }); FX.burst(K.snow, b.x, b.y - 20, 10, { sp: 260, s: 20, s1: 8, g: 500, life: .8 }); if (a.key !== k) return; a.n = i + 1; a.prog(); if (i === 1) a.tell(['눈사람이다!'], 2); if (i < 4) a.set.push(this.part(a, i + 1)); }, i ? 190 : 20, i ? .3 : 3); return true;
    },
    glow: a => a.next1 && !a.next1.used ? lit(a.next1) : null, end: () => ['눈사람이다!', '와, 멋져요!'],
  };

  // ---- 나무 키우기 ---- 물을 세 번 주면 쑥쑥, 열매 셋을 친구들과 나눠 먹어요
  const TX = 860, SZ = [.26, .5, .76, 1], APP = [[-78, 545], [12, 478], [92, 560]], ONE = ['하나! 사과 한 개!', '둘! 사과 두 개!', '셋! 사과 세 개!'];
  const grow = {
    need: () => 6, gap: .35, wait: 2, imgs: ['chars/tree.webp', 'wcan', 'chars/fr_apple.webp'], spots: () => ({ star: [560, 772], yuju: [420, 716], pal: [1090, 716] }), pic: a => a.n < 3 ? 'wcan' : 'chars/fr_apple.webp', lines: a => a.n < 3 ? ['물통을 톡톡 눌러요!'] : ['사과를 따 주세요!'], more: a => a.n < 3 ? ['물통을 톡톡 눌러요!'] : ['사과를 따 주세요!', '한 번 더!'],
    early(a) { const n = done0(a, this), p = W.P.yard; a.tree = mk(a, 'yard', { art: 'chars/tree.webp', x: p.X(TX), y: 758, z: 742, w: 330, h: 403, sh: true }); a.tree.used = true; a.tree.so = SZ[Math.min(3, n)]; if (a.tree.s) a.tree.s = a.tree.so; a.set = []; a.can = null; if (n < 3) a.can = mk(a, 'yard', { art: 'wcan', x: p.X(715), y: 776, z: 778, w: 165, h: 125, sh: true, pad: 10 }); else this.fruit(a, n - 3); },
    fruit(a, k) { const p = W.P.yard; a.set = APP.slice(k).map((q, i) => mk(a, 'yard', { art: 'chars/fr_apple.webp', x: p.X(TX + q[0]), y: q[1], z: 743 + i * .1, w: 74, h: 74, pad: 12, s: 0 })); },
    at(a, x, y, t) { return a.n < 3 ? !!a.can && (t === a.can || !(t && t.isFriend) && (dist(a.can, x, y) < 150 || Math.abs(x - a.tree.x) < 120 && y > 420 && y < 780)) : byHand(a.set, x, y, t, 150); },
    act(a, by, t, x, y) {
      const k = a.key, p = W.P.yard; if (a.n < 3) {
        const c = a.can, n = a.n; if (!c || c.fl || c.keep || c.dead) return false; c.fly({ x: p.X(TX - 118), y: 480 - (2 - n) * -30, r: .5 }, .45, () => { let q = 0; S.play('shower', { x: c.x, v: .35 }); c.keep = dt => { q += dt; if (chance(dt * 40)) FX.add({ k: K.drop, x: c.x + 78 + rnd(-10, 10), y: c.y - 34, vx: rnd(20, 70), vy: 60, g: 1100, s0: 20, s1: 12, life: .55, c: [.6, .88, 1], a: .95 }); if (q > .75) { c.keep = null; c.fly({ x: p.X(715), y: 776 }, .45, null, 40, 0); if (a.key === k) this.up(a, n + 1); } return .5; }; }, 60, 0); return true;
      }
      const b = aim(a.set, by, t, x, y); if (!b) return false; const i = 3 - left(a.set).length, f = [a.star, a.yuju, a.pal].filter(f => f && !f.dead)[i] || a.star; b.used = true; b.z = 2700; f.gape(.9, 1.7); b.fly(() => { const m = f.pt('m', P1); return { x: m.x, y: m.y + b.h * .5 }; }, .6, () => { W.remove(b); munch(f, b.x, b.y - b.h * .5); if (a.key === k) { a.n++; a.prog(); a.tell([ONE[a.n - 4]], 2); } }); return true;
    },
    up(a, n) { a.n = n; a.prog(); a.tree.so = SZ[n]; a.tree.boing(6); S.play('grow', { x: a.tree.x, v: .5 }); FX.burst(K.leaf, a.tree.x, a.tree.y - 380 * SZ[n], 10, { sp: 260, s: 24, s1: 14, g: 320, life: 1, vr: 4, cs: [[.5, .85, .4], [.65, .9, .45]] }); if (n < 3) a.tell([n < 2 ? '싹이 났어요!' : '쑥쑥 자라요!'], 2); else { a.can.out(); a.tell(['열매가 열렸어요!'], 1); W.after(.35, () => S.play('pop', { x: a.tree.x, v: .5, p: 1.2 })); this.fruit(a, 0); a.later(2.6, () => a.tell(['사과를 따 주세요!'], 1)); } },
    glow: a => a.n < 3 ? a.can && !a.can.fl && !a.can.keep ? lit(a.can) : null : lit(left(a.set)[0], 70), end: () => ['냠냠! 정말 맛있어요! 고마워요!', '다 같이 냠냠! 같이 먹어서 맛있어요!'],
  };

  // ---- 트램펄린 ---- 톡할 때마다 높이 통통
  const tr = () => W.P.yard.T.tramp, jump = {
    need: () => 6, gap: .4, wait: 1.8, imgs: ['trampoline'], hush: a => a.star.slot === tr().sl || a.star.air > .2, spots: () => ({ star: [560, 772], yuju: [420, 716], pal: [1090, 716] }), pic: () => 'trampoline', lines: () => ['같이 놀자!'], more: () => ['한 번 더!'],
    at: (a, x, y, t) => { const T = tr(); return t === T || !(t && t.isFriend) && Math.abs(x - T.cx) < 190 && y > 330 && y < 745; },
    act(a, by, t) {
      const f = a.star, T = tr(), s = T.sl; if (f.slot === s) { const r = T.L.find(r => r.f === f); if (r) r.tp = Math.min(r.tp, 1); if (!(by === 'tap' && t === f)) T.boost(f, { x: f.s.cx, y: f.s.cy }); FX.stars(f.s.cx, f.s.cy, 5); a.n++; return true; }
      f.trOff = 0; if (!a.ready(f, s, T.cx, T.y0 - 130, 1.3)) return false; if (f.slot === s) return true; f.s.squash(260); f.launch(clamp((T.cx - f.s.cx) / .62, -900, 900), -1050); f.neat = true; f.thrown = false; S.play('whee', { x: f.x, v: .5, p: f.low }); a.later(.6, () => { if (a.clear(f, s)) { f.trOff = 0; f.put(s); } }); return true;
    },
    tick(a) { const T = tr(), f = a.star, r = T.L.find(r => r.f === f); if (!r) return; r.tp = Math.min(r.tp, 1); a.n = Math.max(a.n, 1); a.tryN = 0; }, stay: (a, f) => f.slot === tr().sl || a.jump > W.t,
    glow: a => { const T = tr(), f = a.star; return f.slot === T.sl ? { x: T.cx, y: T.y0 - 60, r: 190, q: .4, f, tx: T.cx, ty: T.y0 } : { x: T.cx, y: T.y0 + 10, r: 210, q: .5, tx: T.cx, ty: T.y0 }; },
    end: a => { const f = a.star; a.later(.9, () => { if (f.slot === tr().sl) { f.trOff = W.t + 6; f.launch(-380, -900, 0); f.neat = true; f.thrown = false; } }); return ['와, 멋져요!', '최고예요!']; },
  };

  // ---- 욕실: 치카치카부터 / 씻고 말리기만 ----
  const bath = STEPS[1], teeth = { ...bath, from: 9, pic: a => a.sub > 1 ? bath.pic(a) : 'tbrush', early(a) { a.sub = -1; a.hold = 0; } }, wash = { ...bath, need: () => 9, wait: 2, sub: n => n < 6 ? 0 : 1, end() { W.P.bath.askF = null; return ['와, 멋져요!', '참 잘했어요!']; } };

  // ---- 부엌: 과일 나눠 먹기 ---- 셋이 나란히 앉고, 친구나 과일을 톡하면 그 친구 입으로
  const SEAT = { star: [1000, 746, 1], yuju: [786, 746, 0], pal: [1214, 746, 2] }, FR = ['apple', 'banana', 'grape', 'orange', 'peach', 'strawberry'];
  const share = {
    need: () => 3, gap: .3, wait: 2.6, imgs: FR.map(n => 'chars/fr_' + n + '.webp'), spots: () => SEAT, pic: a => { const b = left(a.set || [])[0]; return b ? b.art : 'chars/fr_apple.webp'; }, lines: () => ['친구들이 왔어요! 과일을 나눠 줘요! 친구를 톡 눌러요'], more: a => a.n ? ['냠냠!', '한 번 더!'] : ['친구들이 왔어요! 과일을 나눠 줘요! 친구를 톡 눌러요'],
    team: a => [a.star, a.yuju, a.pal].filter(f => f && !f.dead),
    early(a) { const p = W.P.kit, n = done0(a, this); a.fed = n && a.fed ? a.fed.slice(0, n) : []; if (!n) a.fr = FR.slice().sort(() => Math.random() - .5).slice(0, 3); a.set = a.fr.slice(n).map((q, i) => mk(a, 'kit', { art: 'chars/fr_' + q + '.webp', x: p.X(858 + (i + n) * 142), y: 646, z: 716.5, w: 96, h: 96, pad: 12 })); },
    at(a, x, y, t) { return byHand(a.set, x, y, t, 120) || !!t && this.team(a).includes(t) && !a.fed.includes(t.id); },
    act(a, by, t, x, y) { const T = this.team(a), f = T.includes(t) && !a.fed.includes(t.id) ? t : T.find(f => !a.fed.includes(f.id)) || a.star, b = aim(a.set, by, t, t === f ? f.s.cx : x, t === f ? f.s.cy : y), k = a.key; if (!b || f.held) return false; a.fed.push(f.id); b.used = true; b.z = 2700; f.gape(.9, 1.7); b.fly(() => { const m = f.pt('m', P1); return { x: m.x, y: m.y + b.h * .5 }; }, .5, () => { W.remove(b); munch(f, b.x, b.y - b.h * .5); if (a.key === k) { a.n++; a.prog(); a.tell([a.n < 3 ? `${nm(f)}, 냠냠!` : `${nm(f)}도 냠냠! 다 나눠 줬어요!`], 2); } }); return true; },
    glow: a => lit(left(a.set)[0]), end: () => ['다 같이 냠냠! 같이 먹어서 맛있어요!'],
  };

  // ---- 부엌: 수프 끓이기 ---- 재료 셋 퐁당 → 휘휘 세 번 → 그릇에 담아 냠
  const POT = 540, PY = 297, ING = [{ art: 'sn_nose', w: 104, h: 60, c: [1, .62, .25] }, { art: 'fo_corn', w: 92, h: 92, c: [1, .8, .3] }, { art: 'fo_cheese', w: 92, h: 92, c: [1, .72, .32] }];
  const soup = {
    need: () => 7, gap: .35, wait: 2.6, imgs: [...ING.map(q => q.art), 'bowl'], spots: () => ({ star: [1000, 746, 1], yuju: [1214, 746, 2], pal: [330, 772] }), pic: a => a.n < 3 ? (left(a.set || [])[0] || ING[0]).art : a.n < 6 ? 'sn_nose' : 'bowl',
    lines: a => a.n < 3 ? ['재료를 냄비에 퐁당 넣어요!'] : a.n < 6 ? ['국자로 휘휘 저어요!'] : ['그릇에 담아요! 냄비를 톡 눌러요!'], more: a => a.n < 3 ? ['재료를 냄비에 퐁당 넣어요!'] : a.n < 6 ? ['국자로 휘휘 저어요!', '냄비를 톡 눌러요!'] : ['그릇에 담아요! 냄비를 톡 눌러요!'],
    early(a) { const p = W.P.kit, n = done0(a, this), c = p.cook; a.pot0 = a.pot0 || c.to.slice(); if (n) this.tone(c, Math.min(3, n)); if (n > 2) p.def.fire(p, true); a.set = ING.slice(n).map((q, i) => mk(a, 'kit', { art: q.art, w: q.w, h: q.h, x: p.X(858 + (i + n) * 142), y: 646, z: 716.5, pad: 12, c9: q.c, i9: i + n })); a.bz = 0; },
    tone: (c, n) => { c.to = ING[n - 1].c.slice(); },
    at(a, x, y, t) { const p = W.P.kit; return a.n < 3 ? byHand(a.set, x, y, t, 120) || this.pot(x, y) : this.pot(x, y) || byHand(a.set, x, y, t, 100); },
    pot: (x, y) => Math.abs(x - W.P.kit.X(POT)) < 190 && y > 150 && y < 480, rubAt(a, x, y) { return a.n > 2 && this.pot(x, y); },
    act(a, by, t, x, y) {
      const p = W.P.kit, c = p.cook, X = p.X(POT), k = a.key; if (a.n < 3) { const b = aim(a.set, by, t, x, y); if (!b) return false; b.used = true; b.z = 2700; b.fly({ x: X, y: PY + 20 }, .65, () => { W.remove(b); c.kv += 6; c.en = Math.max(c.en, 3); S.play('plop', { x: X, v: .9, p: rnd(.9, 1.1) }); FX.splash(X, PY, .9, b.c9); if (a.key !== k) return; a.n++; this.tone(c, a.n); a.prog(); if (b.i9 === 0) a.tell(['당근 퐁당!'], 2); if (a.n === 3) { p.def.fire(p, true); a.later(.9, () => a.tell(['다 넣었어요! 국자로 휘휘 저어요!'], 1)); } }, 150); return true; }
      if (a.n < 6) { let q = 0; const g = () => { if (q++ > 24) return; const r = q * .42; p.def.stir(p, X + Math.cos(r) * 75, PY + Math.sin(r) * 22, -Math.sin(r) * 30, Math.cos(r) * 12); c.en = Math.max(c.en, 5); W.after(.03, g); }; g(); c.kv += 3; S.play('stir', { x: X, v: .4 }); for (let i = 0; i < 5; i++) FX.add({ k: K.puff, x: X + rnd(-70, 70), y: PY - 10, vx: rnd(-20, 20), vy: -rnd(60, 130), dr: .6, s0: 24, s1: 74, life: 1.1, c: [1, 1, 1], a: .5, fout: .7 }); a.n++; if (a.n === 5) a.tell(['보글보글! 잘 젓고 있어요!'], 2); if (a.n === 6) { p.def.fire(p, false); a.tell(['그릇에 담아요! 냄비를 톡 눌러요!'], 1); } return true; }
      if (a.bz > W.t) return false; a.bz = W.t + 2.5; const f = a.star, b = mk(a, 'kit', { art: 'bowl', w: 132, h: 89, x: X, y: PY + 60, z: 2700, s: .3, pad: 0 }); b.used = true; b.fill = 1; b.over = (R, s) => { if (b.fill > .05) FX.icon(K.dot, b.x, b.y - b.h * .82 * s, b.w * .74 * s * b.fill, ING[2].c, 1, 0, false, .26); }; S.play('pour', { x: X, v: .5 }); FX.splash(X, PY, .6, ING[2].c);
      b.fly({ x: p.X(1000), y: 650 }, .75, () => { b.z = 716.6; b.boing(6); S.play('dish', { x: b.x, v: .5 }); W.after(.35, () => { const m = f.pt('m', P1); munch(f, m.x, m.y); b.fill = 0; if (a.key === k) { a.n = 7; a.prog(); } }); }, 120, 0); return true;
    },
    bye(a) { const p = W.P.kit, c = p.cook; if (a.pot0) { c.to = a.pot0; a.pot0 = null; } if (p.fireOn) p.def.fire(p, false); },
    glow: a => a.n < 3 ? lit(left(a.set)[0]) : a.bz > W.t ? null : { x: W.P.kit.X(POT), y: PY + 40, r: 190, q: .5, rub: a.n < 6, tx: W.P.kit.X(POT), ty: PY + 30 }, end: () => ['보글보글! 맛있는 당근 수프 다 됐어요!'],
  };

  // ---- 부엌: 생일 케이크 ---- 초 셋을 꽂고, 톡톡 박수 치며 노래
  const CX = 893, CY = 664, CAN = [-36, 0, 36], CU = 106, HB = [[0, 0, 2, 0, 5, 4], [0, 0, 2, 0, 7, 5], [0, 0, 12, 9, 5, 4, 2]];
  const cake = {
    need: () => 6, gap: .5, wait: 3.4, imgs: ['chars/cake.webp', 'chars/candle.webp'], spots: () => SEAT, pic: () => 'chars/cake.webp', lines: a => a.n < 3 ? [`와! ${nm(a.star)}, 생일 축하해요!`] : ['다 같이 생일 축하 노래 불러요! 톡톡 박수 쳐요!'], more: a => a.n < 3 ? ['한 번 더!'] : ['다 같이 생일 축하 노래 불러요! 톡톡 박수 쳐요!', '다 같이 짝짝짝!'],
    stick(a, i, on) { const p = W.P.kit, b = mk(a, 'kit', { art: 'chars/candle.webp', w: 18, h: 79, x: p.X(on ? CX + CAN[i] : 1060 + i * 62), y: on ? CY - CU : 648, z: 716.6 + i * .01, pad: 26, i9: i }); b.fire = on ? 1 : 0; b.used = !!on; b.over = (R, s) => { if (b.fire > .05) { const y = b.y - b.h * s - 12; FX.icon(K.glow, b.x, y, 110 * b.fire, [1, .75, .35], .5, 0, true); FX.icon(K.flame, b.x, y, (38 + Math.sin(W.t * 17 + i) * 4) * b.fire, [1, .82, .3], 1); } }; return b; },
    early(a) { const n = Math.min(3, done0(a, this)); a.cake = mk(a, 'kit', { art: 'chars/cake.webp', w: 160, h: 151, x: W.P.kit.X(CX), y: CY, z: 716.5, sh: true }); a.cake.used = true; a.set = CAN.map((_, i) => this.stick(a, i, i < n)); },
    at(a, x, y, t) { return a.n < 3 ? byHand(a.set, x, y, t, 90) || t === a.cake : !!t && (t.isFriend && a.crew().includes(t) || t === a.cake || a.set.includes(t)) || x > W.P.kit.X(690) && x < W.P.kit.X(1330) && y > 420 && y < 720; },
    act(a, by, t, x, y) {
      const p = W.P.kit, k = a.key; if (a.n < 3) { const b = aim(a.set, by, t, x, y); if (!b) return false; const i = b.i9; b.used = true; b.fly({ x: p.X(CX + CAN[i]), y: CY - CU }, .55, () => { b.fire = 1; b.boing(5); a.cake.boing(3); S.play('ding', { x: b.x, v: .45, p: 1 + i * .15 }); FX.sparkle(b.x, b.y - b.h, 7, 40); if (a.key !== k) return; a.n++; a.prog(); if (a.n === 3) a.tell(['다 같이 생일 축하 노래 불러요! 톡톡 박수 쳐요!'], 1); }, 130, .2); return true; }
      if (a.bz > W.t) return false; a.bz = W.t + 1; tune(a.star.x, HB[a.n - 3]); for (let i = 0; i < 3; i++) S.play('tok', { x: a.star.x, v: .4, p: 1.15, d: i * .2, gap: 0 }); sway(a, a.n); a.cake.boing(4); a.n++; return true;
    },
    // 촛불이 스르르 꺼지고 다 같이 냠냠
    end(a) { a.later(1, () => { for (const b of a.set) { b.fire = 0; FX.add({ k: K.puff, x: b.x, y: b.y - b.h, vy: -60, s0: 12, s1: 44, life: .9, c: [1, 1, 1], a: .6, fout: .7 }); } S.play('poof', { x: a.cake.x, v: .3, p: 1.4 }); }); a.later(1.7, () => a.crew().forEach((f, i) => W.after(i * .2, () => { if (f.held) return; const m = f.pt('m', P1); munch(f, m.x, m.y); }, f))); return ['즐거운 생일 파티였어요! 다음 생일 파티에 또 가요!']; },
    glow: a => a.n < 3 ? lit(left(a.set)[0], 70) : a.bz > W.t ? null : { x: a.cake.x, y: a.cake.y - 78, r: 130, t: a.cake },
  };

  // ---- 침실: 자는 친구 깨우기 ----
  const wake = {
    need: () => 3, gap: .5, wait: 2.4, hour: 8.8, imgs: [], spots: () => ({ star: [335, 772], yuju: [890, 720], pal: [1160, 772] }), pic: () => 'sky_sun', lines: () => ['자고 있는 친구를 톡 깨워요!'], more: () => ['톡 눌러서 깨워 줘요!', '자고 있는 친구를 톡 깨워요!'],
    lay(a) { const f = a.star, s = W.P.bed.seats[1]; a.stop(f); if (f.held || f.glass || f.ptr) return; a.loose(f); if (s.in && s.in !== f) s.in.leave(); if (f.mode === 'sleep') f.wake(true); f.mode = 'free'; f.act = null; f.s.set(s.cx, 480, 0); f.s.setV(0, 0); f.syncXY(); f.bedOk = W.t + 9; f.put(s); f.sleep(true); f.plc = true; a.laid = a.key; },
    early(a) { STEPS[3].early(a); a.laid = 0; if (!W.seen(a.star.s.cx, a.star.w * .6) || !W.cam.to) this.lay(a); else a.star.plc = true; },
    go(a) { if (a.laid !== a.key && !W.seen(a.star.s.cx, a.star.w * .6)) this.lay(a); }, start(a) { if (a.laid !== a.key) this.lay(a); },
    at: (a, x, y, t) => STEPS[3].at(a, x, y, t),
    act(a) { const f = a.star; a.n++; f.s.squash(a.n % 2 ? 260 : -260); f.lidT = .5; S.play(a.n > 1 ? 'yawn' : 'hum', { x: f.x, v: .45, p: f.low }); FX.stars(f.s.cx, topOf(f), 5); return true; },
    tick(a) { if (a.star.mode !== 'sleep' && a.t > .4 && !a.star.held) a.n = 3; else a.star.bedOk = W.t + 3; }, stay: a => inBed(a) || a.star.mode === 'sleep',
    end(a) { const f = a.star; if (f.mode === 'sleep') f.wake(true); S.play('birds', { v: .4 }); S.play('ah', { x: f.x, v: .3, p: f.low }); a.later(.3, () => { f.laugh(true); f.s.squash(-420); }); a.later(1.2, () => { if (f.slot) { f.launch(300, -820, 0); f.neat = true; f.thrown = false; } }); return [`좋은 아침, ${nm(f)}!`]; },
    glow: a => ({ x: a.star.s.cx, y: a.star.s.cy, r: clamp(a.star.w * .5, 60, 150) * 1.2, f: a.star }),
  };

  // ---- 침실: 노래 공연 ---- 톡할 때마다 반짝반짝 작은 별이 한 소절씩
  const TW = [[0, 0, 7, 7], [9, 9, 7], [5, 5, 4, 4], [2, 2, 0], [0, 4, 7, 12]];
  const show = {
    need: () => 5, gap: .8, wait: 2.4, imgs: ['mic', 'drum', 'maracas'], spots: () => ({ star: [600, 760], yuju: [320, 746], pal: [880, 746] }), pic: () => 'mic', lines: () => ['동물 친구 목소리로 노래해요!'], more: a => a.n ? ['신나는 노래다!', '한 번 더!'] : ['동물 친구 목소리로 노래해요!'],
    early(a) { const p = W.P.bed; if (!p.lampOn) p.def.click(p, true); a.set = [['mic', 600, 62, 128], ['drum', 320, 150, 137], ['maracas', 880, 126, 116]].filter(q => q[0] !== 'maracas' || a.pal).map(q => mk(a, 'bed', { art: q[0], x: p.X(q[1]), y: 796, z: 792, w: q[2], h: q[3], sh: true, pad: 12 })); },
    at: (a, x, y, t) => byHand(a.set, x, y, t, 130) || !!t && a.crew().includes(t),
    act(a, by, t, x, y) { const k = a.n, c = a.star; tune(c.x, TW[k % 5]); S.play('thud', { x: c.x, v: .25, p: 1.2 }); S.play('thud', { x: c.x, v: .2, p: 1.35, d: .38 }); for (const b of a.set) b.boing(b === t ? 8 : 4); sway(a, k); FX.notes(c.s.cx, topOf(c), 3); a.n++; return true; },
    glow: a => lit(a.set.find(b => !b.dead), 90), end: () => { S.play('crowd', { v: .35 }); return ['짝짝짝! 멋진 공연이었어요!']; },
  };

  const L = [
    { mud: STEPS[0], pop: balloons, hide: hider({ r: 'yard', art: 'chars/l_bush.webp', w: 262, xs: [630, 860, 1085], star: [420, 772], rustle: leaf }), snow, grow, jump },
    { full: bath, teeth, wash, pop: suds },
    { snack: STEPS[2], share, soup, cake },
    { sleep: STEPS[3], wake, hide: hider({ r: 'bed', art: 'chars/pk_box.webp', w: 232, xs: [300, 580, 860], star: [1110, 772], rustle: paper }), show },
  ];
  for (const o of L) for (const s of Object.values(o)) if (!s.tick) s.tick = () => { }; return L;
};

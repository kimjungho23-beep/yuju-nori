// 깨어나는 물건: 시계도 냄비도 옷장도 톡톡톡 하면 눈을 뜨고 살아나요.
//  1번 톡 = 원래 반응, 2번째 = 졸린 눈이 빼꼼, 3번째 = 번쩍! 그 뒤로는 톡마다 다른 장난. 가만두면 하품하고 다시 자요.
//  눈과 입은 장난감 상자의 얼굴 조각(toys.js)과 똑같아서 손가락을 바라보고, 입에 음식을 대면 먹고, 떼어서 다른 데 붙일 수도 있어요.
//  셋 넘게 깨어 있으면 다 같이 노래해요. 장소마다 어떤 물건이 어떤 성격인지는 wake_*.js에 wakes(...)로 적어요.
import { W, Thing, Prop, Item, rnd, pick, chance, clamp, lerp } from './core/world.js';
import { S } from './core/sound.js';
import { V } from './core/voice.js';
import { FX, K } from './core/fx.js';
import { makeToy, toysOut } from './toys.js';
import { FOODS, snack, mouthOf } from './foods.js';

const BOOK = [], up = [], loose = [], TAU = Math.PI * 2, MAX = 6, NAP = 15;
//  who   그림 이름('clock')이나 물건 이름, 또는 판정 함수(t => 참/거짓). 여러 개는 배열로. 뒤에 적은 것이 이겨요
//  at    [가로, 세로] 두 눈 가운데 자리(그림 속 0~1)      w 두 눈의 폭(물건 폭의 몇 배. 2보다 크면 px)
//  mouth 'smile' | 'mouth' | null      my 입 자리(눈에서 눈 폭의 몇 배 아래)      mw 입 폭(눈 폭의 몇 배)
//  low   목소리 높이(안 적으면 크기로: 큰 물건은 낮게)      z 얼굴을 그릴 깊이(안 적으면 물건 바로 앞)
//  box   (t) => ({ x, y, w, h, rot }) 그림 한 장짜리 물건(Prop·Item)이 아니면 얼굴이 붙을 자리(x 가운데, y 아래 끝)
//  ok    (t) => 거짓이면 얼굴을 잠깐 숨겨요(문이 열린 동안 등)      feel (t, h) 얼굴 자리(h)의 흔들림을 진짜 물건에 옮기기
//  bare  참이면 얼굴 없이 장난만(이미 얼굴이 그려진 오리·구름 같은 것). 이때 q.e·q.m은 없고 q.h는 물건 자신
//  acts  [(t, q, p) => ...] 이 물건만의 장난. 거짓을 돌려주면 다음 장난으로 넘어가요
//  taste { fire: (t, q) => ... } 음식 맛 반응을 이 물건만의 것으로(안 적으면 모두 같은 TASTE)
//  hand  참이면 얼굴을 잡고 끌 때 물건이 들려요(안 적으면 들고 다니는 물건만 저절로)
//  same  공통 장난(ACT)을 몇 가지 섞을지(기본 3)      no ['toot', ...] 섞지 않을 공통 장난
export const wakes = (who, o = {}) => { for (const w of [].concat(who)) BOOK.push({ who: w, at: [.5, .42], w: .46, mouth: 'smile', same: 3, ...o }); };

const artOf = t => { const u = t.tx && t.tx.url || ''; return u.slice(u.lastIndexOf('/') + 1).replace('.webp', ''); };
function bookOf(t) { if (t.wkB !== undefined && t.wkN === BOOK.length) return t.wkB; let b = null; const a = artOf(t); for (const q of BOOK) if (typeof q.who === 'function' ? q.who(t) : q.who === a || q.who === t.name || q.who === t.key) b = q; t.wkN = BOOK.length; return t.wkB = b; }
const need = t => t.wk && t.wk.t === t ? t.wk : (t.wk = { t, b: bookOf(t), n: 0, at: -9, on: false, h: null, e: null, m: null, bag: [], last: -99, slp: 0, lip: null, pk: null });

// 그림 없이 얼굴만 붙는 자리(그림이 여러 장인 물건을 대신해요)
class Host extends Prop {
  constructor(t, b) { super({ ...b.box(t), ghost: true, z: 700 }); this.of = t; this.b = b; this.sized = true; this.br = this.rot || 0; this.put(); }
  put() { const t = this.of, q = this.b.box(t); if (q) { this.x = q.x; this.y = q.y; this.w = q.w; this.h = q.h; const r = q.rot || 0; this.rot += r - this.br; this.br = r; } this.hide = !!t.hide || !!(this.b.ok && !this.b.ok(t)); this.z = this.b.z || t.z + .2; }
  update(dt) { const r = this.br; this.rot -= r; super.update(dt); this.rot += r; }   // 기울어 있는 물건은 그 기울기를 가운데로 흔들려요
  tick(dt) { this.put(); if (this.b.feel) this.b.feel(this.of, this, dt); }
  draw() { } tap(p) { this.of.tap(p); }
}
// 물건 h의 그림 속 자리(u,v)가 지금 세상 어디인지
export function spotOn(h, u, v) { const k = h.k || 1, mid = h.ay === undefined, c = Math.cos(h.rot || 0), n = Math.sin(h.rot || 0), X = (u - (mid || h.ax === undefined ? .5 : h.ax)) * h.w * (h.flip ? -1 : 1) * (2 - k), Y = (v - (mid ? .5 : h.ay)) * h.h * k; return { x: h.x + X * c - Y * n, y: (mid ? h.y - h.h / 2 * k : h.y) + X * n + Y * c }; }
// 들고 다니는 물건은 얼굴을 잡고 끌어도 물건이 들려요. 눈만 쏙 떨어지면 들고 놀 수가 없으니까(붙박이 가구의 눈은 그대로 떼어 붙일 수 있어요). hand로 정할 수도 있어요
const carries = t => !t.isFriend && t.drag !== false && (t.carry !== false || t instanceof Item);
W.on('woke', t => { const q = t.wk; if (!q || !(q.b.hand === undefined ? carries(t) : q.b.hand)) return; for (const e of [q.e, q.m]) if (e) e.dragStart = function (p) { if (this.to && this.to.t === q.h && !t.held) W.give(p, t); else { delete this.dragStart; this.dragStart(p); } }; });
const eyeW = (q, h) => q.b.w > 2 ? q.b.w : q.b.w * h.w, lowOf = q => q.b.low || clamp(1.45 - (Math.abs(q.h.w) + Math.abs(q.h.h)) / 760, .66, 1.24);
export const say = (q, name, v = .5, p = 1) => q.h && S.play(name, { x: q.h.x, v, p: lowOf(q) * p, gap: .08 });

// 잠깐 보이는 작은 그림(실눈·바뀐 입). life초 동안 뽁 커졌다가 쏙 사라져요
class Bit extends Thing {
  constructor(o) { super({ ghost: true, w: 10, h: 10, ...o }); this.T = 0; this.tx = W.tex(o.pic); }
  update(dt) { this.T += dt; if (this.T > this.life || this.follow && !this.follow(this)) W.remove(this); }
  draw(R) { const t = this.tx; if (!t.ready || this.off) return; const a = clamp(this.T / .13, 0, 1), b = clamp((this.life - this.T) / .16, 0, 1), k = Math.min(a * (1 + Math.sin(a * Math.PI) * .22), b), w = this.pw * (1 + (this.sq || 0)), h = this.pw * t.h / t.w * (1 - (this.sq || 0)); if (k > 0) R.spr(t, this.x, this.y, w * lerp(.6, 1, k), h * k, { rot: this.rot }); }
}
const bit = (h, o) => W.add(new Bit({ z: h.z + 1.6, x: h.x, y: h.y, life: 1, ...o }), h.place || W.placeAt(h.x));
// 입 모양을 잠깐 바꾸기: 'mo_kiss' 'mo_o' 'mo_tongue' 'mo_lick' 'mo_teeth'
export function lip(q, pic, sec = .8, k = .8) { if (!q.m || q.m.to === null || q.m.eat) return null; if (q.lip) W.remove(q.lip); const m = q.m; return q.lip = bit(q.h, { pic, life: sec, pw: m.w * k, z: m.z + .3, follow: b => { if (!q.on || q.m !== m || !m.to) return false; b.x = m.x; b.y = m.y - m.h / 2; b.rot = q.h.rot || 0; return true; } }); }
// 웃는 눈 / 어지러운 눈 / 꼭 감기
export const grin = (q, sec = .8) => { const s = q.h && q.h.soul; if (s) s.ha = Math.max(s.ha, sec); }, dizzy = (q, sec = 1.4) => { if (q.e) q.e.diz = sec; }, blink = (q, sec = .3) => { if (q.e) q.e.wk = Math.max(q.e.wk || 0, sec); };
// 통통·흔들(큰 가구는 조금만)
export const bump = (q, v = 6) => { if (q.h) q.h.kv = (q.h.kv || 0) + v; }, sway = (q, v = 1) => { const h = q.h; if (h && h.vr !== undefined) h.vr += v * clamp(90 / h.h, .12, 1) * 2.4; };
const eyeAt = q => { const e = q.e || q.m, a = e && e.to ? { x: e.x, y: e.y - e.h / 2 } : q.h ? spotOn(q.h, ...q.b.at) : q.was || { x: -999, y: 0 }; return q.was = a; }, lipAt = q => { const m = q.m; return m && m.to ? { x: m.x, y: m.y - m.h / 2 } : eyeAt(q); };
export { eyeAt, lipAt };

// 얼굴을 잠깐 k배로(눈과 입 함께). 겹쳐 불러도 끝나면 제 크기로 돌아와요
export function face(q, k, sec = 1) { for (const e of [q.e, q.m]) if (e && e.to) { const o = e.to; if (o.s1 === undefined) o.s1 = o.s; o.s = o.s1 * k; e.kv = (e.kv || 0) + (k - 1) * 9; const n = o.sn = (o.sn || 0) + 1; W.after(sec, () => { if (o.sn === n && e.to === o) { o.s = o.s1; e.kv = (e.kv || 0) + 7; } }, e); } }
// 부르르 떨기 / 둘레의 친구를 깜짝 놀래기(살짝 폴짝)
export const shiver = (q, sec = 1, k = .5) => { for (let i = 0, n = sec / .07 | 0; i < n; i++) W.after(i * .07, () => { if (q.on && q.h) { sway(q, i % 2 ? k : -k); q.h.kv = (q.h.kv || 0) + (i % 2 ? 1.6 : -1.6); } }, q.h); };
export const startle = (x, y, r = 340, v = 110) => { for (const f of W.friends) { const k = f.s.cx - x; if (f.mode === 'free' && !f.busy && Math.abs(k) < r && Math.abs(f.s.cy - y) < 420) { f.s.wobble(Math.sign(k || 1) * 200); f.shut = .3; if (!f.slot && !f.air) f.hop(Math.sign(k || 1) * v, .85); } } };

// ---- 누구나 하는 장난 ----
export const ACT = {
  laugh(t, q, p) { const s = q.h.soul; if (!s) return false; s.nT = -9; s.laugh(p.x, p.y); },
  // 흐읍… 에취! 가까운 친구와 가벼운 물건이 바람에 휘청
  sneeze(t, q) {
    const a = lipAt(q), d = chance(.5) ? 1 : -1; say(q, 'hum', .3, 1.25); bump(q, -5); W.after(.5, () => { if (!q.on) return; const l = lip(q, 'mo_o', .5, .7); blink(q, .4); say(q, 'sneeze', .58, .94); bump(q, 10); sway(q, d); for (let i = 0; i < 7; i++) FX.add({ k: K.puff, x: a.x, y: a.y, vx: rnd(-300, 300), vy: rnd(40, 200), dr: 2.6, s0: 12, s1: rnd(40, 80), life: .6, c: [1, 1, 1], a: .7, fout: .7 });
      for (const f of W.friends) { const k = f.s.cx - a.x; if (f.mode === 'free' && !f.busy && Math.abs(k) < 330 && Math.abs(f.s.cy - a.y) < 420) { f.s.wobble(Math.sign(k || 1) * 260); f.shut = .35; if (!f.slot && !f.air) f.hop(Math.sign(k || 1) * 60, .8); } } for (const o of W.things) if (o.kind && !o.isFriend && o.on && !o.held && !o.slot && !o.fixed && Math.abs(o.x - a.x) < 260 && Math.abs(o.y - a.y) < 420) { o.vx = (o.vx || 0) + Math.sign(o.x - a.x || 1) * 220; o.vy = -160; o.on = false; o.sleep = 0; } }, q.h);
  },
  // 쪽! 하트가 손가락으로 날아와요
  kiss(t, q, p) { if (!lip(q, 'mo_kiss', .75, .78)) return false; grin(q, .3); const a = lipAt(q); W.after(.28, () => { say(q, 'kiss', .7); bump(q, 4); for (let i = 0; i < 5; i++) { const s = rnd(.5, .9); FX.add({ k: K.heart, x: a.x, y: a.y, vx: (p.x - a.x) / s + rnd(-90, 90), vy: (p.y - a.y) / s + rnd(-160, -40), g: 180, s0: 12, s1: rnd(26, 44), life: s + .3, c: [1, rnd(.35, .6), .62], a: .95, fout: .7, vr: rnd(-2, 2) }); } }, q.h); },
  // 메롱 뿌우
  tongue(t, q) { const l = lip(q, 'mo_lick', 1.2, .95); if (!l) return false; W.after(.18, () => { say(q, 'fart', .3, 1.5); }, q.h); sway(q, 1.2); W.after(.35, () => sway(q, -2.2), q.h); W.after(.7, () => { sway(q, 1.4); grin(q, .7); say(q, 'giggle', .35); }, q.h); },
  // 깜짝이야: 눈이 커지고 폴짝
  hop(t, q) { const e = q.e; lip(q, 'mo_o', .6, .55); say(q, 'boop', .5, 1.3); bump(q, 12); if (e) face(q, 1.25, .5); FX.stars(eyeAt(q).x, eyeAt(q).y - 30, 6, { sp: 280, s: 22 }); const h = q.h; if (h.fly !== undefined || h.on === undefined) return; h.vy = -480; h.on = false; h.sleep = 0; },
  // 빙글빙글 어지러워
  dizzy(t, q) { if (!q.e) return false; dizzy(q, 1.5); say(q, 'dizzy', .5); const a = eyeAt(q); for (let i = 0; i < 4; i++) W.after(i * .22, () => { FX.add({ k: K.star, x: a.x + Math.cos(i * 1.6) * 50, y: a.y - 46 + Math.sin(i * 1.6) * 12, vx: 30, s0: 10, s1: 26, life: .9, c: [1, .88, .35], a: 1, vr: 4, fout: .5 }); sway(q, i % 2 ? 1 : -1); }, q.h); },
  // 눈이 쏙 숨었다가 까꿍
  peek(t, q) { const e = q.e, m = q.m; if (!e) return false; e.hide = true; if (m) m.hide = true; q.pkU = W.t + .74; say(q, 'pop', .35, .8); W.after(.75, () => { if (!q.on || q.b.ok && !q.b.ok(t)) return; e.hide = false; e.k = .2; e.kv = 12; if (m) { m.hide = false; m.k = .3; m.kv = 10; } grin(q, .9); say(q, 'giggle', .45); bump(q, 7); FX.ring(e.x, e.y - e.h / 2, e.w * 1.7, [1, 1, 1], .3, .7); }, q.h); },
  // 하아암 하품이 친구에게 옮아요
  yawn(t, q) { lip(q, 'mo_o', 1.1, .8); blink(q, .9); say(q, 'yawn', .45); q.h.kv -= 3; W.after(1.2, () => { const a = eyeAt(q), f = W.near(a.x, a.y, 520); if (f && f.mode === 'free' && !f.busy) { f.lookAt = { x: a.x, y: a.y }; f.gape(.9, 1.5); f.shut = .8; W.after(1.2, () => { f.lookAt = null; }, f); } }, q.h); },
  // 뿡! 하고 슝
  toot(t, q) { const h = q.h; say(q, 'fart', .55); grin(q, 1); bump(q, 9); for (let i = 0; i < 6; i++) FX.add({ k: K.puff, x: h.x + rnd(-h.w, h.w) * .3, y: h.y - 8, vx: rnd(-160, 160), vy: rnd(-30, 10), dr: 2.4, s0: 14, s1: rnd(46, 84), life: .8, c: [.84, .95, .62], a: .75, fout: .7 }); W.after(.5, () => say(q, 'giggle', .35), h); },
};
const COMMON = ['laugh', 'sneeze', 'kiss', 'tongue', 'hop', 'dizzy', 'peek', 'yawn', 'toot'];

// ---- 맛 ---- 깨어난 물건이 음식을 먹으면 음식 성질대로 반응해요(친구들의 음식 힘을 물건답게 작게)
const late = (q, s, f) => W.after(s, () => { if (q.on && q.h && !q.h.dead) f(lipAt(q)); }, q.h), each = (q, n, gap, f, d = 0) => { for (let i = 0; i < n; i++) late(q, d + i * gap, a => f(a, i)); };
const aside = q => { const m = W.cam.x + W.vw / 2, L = W.friends.filter(f => f.mode === 'free' && !f.hide && Math.abs(f.s.cx - q.h.x) < 560); return L.length ? Math.sign(pick(L).s.cx - q.h.x) || 1 : q.h.x < m ? 1 : -1; }, pals = (q, n = 3) => W.friends.filter(f => f.mode === 'free' && !f.busy && !f.hide && Math.abs(f.s.cx - q.h.x) < 640 && W.seen(f.s.cx, -20)).sort((a, b) => Math.abs(a.s.cx - q.h.x) - Math.abs(b.s.cx - q.h.x)).slice(0, n);
const EMBER = [[1, .86, .3], [1, .62, .16], [1, .45, .12]], HUE = [[1, .32, .42], [1, .6, .2], [1, .86, .25], [.42, .85, .4], [.35, .72, 1], [.52, .46, .96], [.96, .5, .86]];
// 입에서 친구 입까지 날아가는 알갱이(sec초 뒤 닿으면 hit)
const toss = (a, f, o, hit, sec = .62) => { const m = mouthOf(f), g = 1300; FX.add({ x: a.x, y: a.y, vx: (m.x - a.x) / sec, vy: (m.y - a.y) / sec - g * sec / 2, g, life: sec, a: 1, vr: rnd(-6, 6), ...o }); f.lookAt = { x: a.x, y: a.y }; W.after(sec, () => { f.lookAt = null; if (f.mode === 'free') hit(f); }, f); };
export const TASTE = {
  // 매워! 부들부들 떨다 입에서 불이 화르르, 끝에 연기 퐁
  fire(t, q) { const d = aside(q); say(q, 'whee', .26, 1.2); shiver(q, 2, .7); face(q, 1.2, 2.1); late(q, .45, a => { lip(q, 'mo_o', 1.6, .8); S.play('whoosh', { x: a.x, v: .42, p: .95 }); S.play('fire', { x: a.x, v: .5, p: 1.3 }); S.play('fire', { x: a.x, v: .4, p: 1.5, d: .5, gap: 0 }); S.play('sizzle', { x: a.x, v: .3, d: .2 }); startle(a.x, a.y, 300); }); each(q, 28, .055, (a, i) => { if (i % 5 === 0) FX.add({ k: K.glow, x: a.x + d * 60, y: a.y - 20, s0: 120, s1: 300, life: .5, c: [1, .6, .2], a: .5, fout: .8, z: 2 }); for (let i = 0; i < 3; i++) FX.add({ k: chance(.8) ? K.flame : K.spark, x: a.x + d * rnd(6, 26), y: a.y + rnd(-6, 6), vx: d * rnd(300, 760), vy: -rnd(10, 330), dr: 1.7, s0: rnd(30, 46), s1: rnd(78, 124), life: rnd(.4, .72), c: pick(EMBER), a: .95, fout: .6, rot: d * rnd(.9, 1.7), z: 2 }); }, .5); late(q, 2.2, a => { say(q, 'poof', .5); blink(q, .5); for (let i = 0; i < 4; i++) FX.add({ k: K.puff, x: a.x + rnd(-14, 14), y: a.y - 6, vx: rnd(-40, 40), vy: -rnd(70, 150), dr: .8, s0: 26, s1: rnd(80, 130), life: 1.1, c: [.5, .47, .48], a: .75, fout: .7, z: 2 }); }); },
  // 앗 차가워! 이를 딱딱, 입김 호, 그러다 에취
  ice(t, q) { const d = aside(q); S.play('freeze', { x: q.h.x, v: .35 }); shiver(q, 1.8, .5); lip(q, 'mo_teeth', 1.7, .85); each(q, 14, .12, a => FX.add({ k: K.snow, x: a.x + rnd(-70, 70), y: a.y + rnd(-90, 10), vx: rnd(-30, 30), vy: rnd(20, 90), s0: rnd(30, 52), s1: 16, life: 1.1, c: [.86, .96, 1], a: 1, vr: 3, fout: .5, z: 2 })); each(q, 3, .5, a => { for (let i = 0; i < 3; i++) FX.add({ k: K.puff, x: a.x, y: a.y, vx: d * rnd(90, 260), vy: rnd(-50, 10), dr: 1.2, s0: 18, s1: rnd(70, 120), life: .9, c: [.88, .96, 1], a: .85, fout: .8, z: 2 }); }, .3); late(q, 2.1, () => ACT.sneeze(t, q)); },
  // 뿡, 뿌웅, 뿌우우웅
  gas(t, q) { each(q, 3, .6, (a, i) => { const h = q.h; say(q, 'fart', .36 + i * .1, [1.75, 1.3, .92][i]); bump(q, 6 + i * 3); for (let j = 0; j < 3 + i; j++) FX.add({ k: K.puff, x: h.x + rnd(-h.w, h.w) * .3, y: h.y - 8, vx: rnd(-190, 190), vy: rnd(-60, 0), dr: 2.2, s0: 24, s1: rnd(76, 124), life: .95, c: [.78, .92, .5], a: .85, fout: .7, z: 2 }); }); late(q, 2.1, a => { ACT.toot(t, q); startle(a.x, a.y, 380, 150); }); },
  // 쑤욱 커진 얼굴 / 콩알만 해진 얼굴
  big(t, q) { S.play('grow', { x: q.h.x, v: .4 }); face(q, 1.6, 2.4); bump(q, 9); late(q, .5, () => say(q, 'giggle', .5, .7)); late(q, 2.4, () => S.play('shrink', { x: q.h.x, v: .35 })); },
  small(t, q) { S.play('shrink', { x: q.h.x, v: .4 }); face(q, .48, 3); each(q, 3, .5, () => { S.play('giggle', { x: q.h.x, v: .35, p: 1.75 }); bump(q, 3); }, .5); late(q, 3, () => { S.play('grow', { x: q.h.x, v: .35 }); }); },
  // 얼굴만 둥실 떠올랐다가 뽁! 제자리로
  float(t, q) { if (q.fx) { q.fx(99); q.fx = null; } const V = [q.e, q.m].filter(e => e && e.to).map(e => [e, e.to, e.to.u, e.to.v]); if (!V.length) return; let T = 0; const h = q.h, H = Math.abs(h.h) || 1, room = spotOn(h, V[0][2], V[0][3]).y - 80, u0 = clamp(170 / H, .35, 1.4), up = u0 * H < room ? u0 : room > 90 ? room / H : -clamp(150 / H, .3, 1.2), wd = clamp(26 / Math.abs(h.w), .03, .3); S.play('whee', { x: h.x, v: .3, p: 1.1 }); grin(q, 1); if (q.fx) q.fx(99); q.fx = dt => { T += dt; const k = Math.sin(Math.min(1, T / 2.8) * Math.PI); let on = false; for (const [e, to, u, v] of V) if (e.to === to) { on = true; to.z = 4000; to.v = v - k * up; to.u = u + Math.sin(T * 4.4) * wd * k; } if (on && T < 2.8) return true; for (const [e, to, u, v] of V) if (e.to === to) { to.u = u; to.v = v; to.z = undefined; e.kv = (e.kv || 0) + 10; } if (on) { say(q, 'pop', .5, 1.2); bump(q, 6); } return false; }; },
  // 쩍… 쩌억… 뽁!
  sticky(t, q) { each(q, 4, .42, (a, i) => { if (q.m && q.m.to) { const o = q.m.to; if (o.s1 === undefined) o.s1 = o.s; o.s = o.s1 * (i % 2 ? 1.3 : .62); q.m.kv = (q.m.kv || 0) + 9; const n = o.sn = (o.sn || 0) + 1; W.after(.4, () => { if (o.sn === n) o.s = o.s1; }, q.m); } blink(q, .2); bump(q, i % 2 ? 5 : -4); S.play(i % 2 ? 'stretch' : 'honey', { x: a.x, v: .32 }); FX.add({ k: K.drop, x: a.x + rnd(-16, 16), y: a.y + 14, vx: 0, vy: 30, g: 300, s0: 34, s1: 24, life: 1, c: [1, .72, .16], a: 1, fout: .3, z: 2 }); }, .15); late(q, 1.95, a => { say(q, 'pop', .6, 1.1); grin(q, 1); bump(q, 9); FX.ring(a.x, a.y, 90, [1, .86, .4], .3, .7); }); late(q, 2.2, () => say(q, 'giggle', .4)); },
  // 도레미파솔라시도, 눈에서 별이 퐁퐁
  glow(t, q) { grin(q, 1.9); each(q, 8, .17, (a, i) => { const e = eyeAt(q); S.tone(523 * Math.pow(2, MAJ[i % 7] / 12) * (i > 6 ? 2 : 1), { v: .13, len: .5, bus: 'band', rev: .3, parts: [[1, 1, 'triangle'], [2, .16, 'sine']] }); bump(q, 3); FX.add({ k: K.glow, x: e.x, y: e.y, s0: 120, s1: 460, life: .8, c: [1, .9, .45], a: .6, fout: .8, z: 2 }); for (let j = 0; j < 3; j++) FX.add({ k: K.star, x: e.x, y: e.y, vx: rnd(-300, 300), vy: -rnd(220, 560), g: 460, s0: rnd(38, 64), s1: 18, life: 1.2, c: [1, .88, .35], a: 1, vr: rnd(-5, 5), fout: .4, z: 2 }); }); },
  // 입에서 무지개가 주르륵
  color(t, q) { const d = aside(q); lip(q, 'mo_o', 1.7, .8); S.play('sparkle', { x: q.h.x, v: .5 }); each(q, 30, .05, (a, i) => { for (let j = 0; j < 3; j++) FX.add({ k: K.ball, x: a.x, y: a.y, vx: d * (300 + j * 16 + rnd(-12, 12)), vy: -(330 + (i + j) % 7 * 22), g: 640, s0: 36, s1: 24, life: 1.15, c: HUE[(i + j) % 7], a: 1, fout: .25, z: 2 }); }, .12); each(q, 6, .25, () => bump(q, 3), .1); late(q, 1.8, () => { grin(q, 1); say(q, 'giggle', .4, 1.1); }); },
  // 출렁… 출렁… 출렁
  jelly(t, q) { each(q, 10, .17, (a, i) => { const h = q.h; h.kv = (h.kv || 0) + (i % 2 ? -1 : 1) * (15 - i * 1.3); sway(q, (i % 2 ? 1 : -1) * (1 - i * .08)); for (const e of [q.e, q.m]) if (e) e.kv = (e.kv || 0) + (i % 2 ? 1 : -1) * (12 - i); if (i % 2 === 0) S.play('boing', { x: a.x, v: .34 - i * .03, p: 1.1 + i * .04 }); }); },
  // 뱃속에서 팝콘이 팡팡! 친구들이 받아먹어요
  pop(t, q) { const L = pals(q); shiver(q, .5, .3); S.play('shake', { x: q.h.x, v: .3 }); each(q, 12, .15, (a, i) => { if (i % 2 === 0) lip(q, 'mo_o', .24, .62); S.play('popone', { x: a.x, v: .5, p: rnd(.9, 1.4), gap: 0 }); S.play('tok', { x: a.x, v: .34, p: rnd(1.5, 2.3), gap: 0 }); bump(q, 4.5); for (let j = 0; j < 2; j++) FX.add({ k: K.popcorn, x: a.x, y: a.y, vx: rnd(-300, 300), vy: -rnd(420, 800), g: 1300, s0: 44, s1: 48, life: 1.15, c: [1, 1, 1], a: 1, vr: rnd(-7, 7), fout: .2, z: 2 }); const f = i % 3 === 1 && L[i / 3 | 0]; if (f) toss(a, f, { k: K.popcorn, s0: 46, s1: 46, c: [1, 1, 1], z: 2 }, f => snack(f, 'popcorn')); }, .55); },
  // 수박씨 퉤퉤퉤. 친구 볼에 콕!
  seeds(t, q) { const L = pals(q, 2), d = aside(q); each(q, 6, .26, (a, i) => { lip(q, 'mo_kiss', .2, .7); say(q, 'spit', .45, 1.15); bump(q, -4); const f = L.length && i % 2 ? L[(i / 2 | 0) % L.length] : null, o = { k: K.seed, s0: 34, s1: 34, c: [.2, .12, .09], z: 2 }; if (f) toss(a, f, o, f => { f.s.poke(f.s.cx + rnd(-30, 30), f.s.cy - f.h * .2, 300); f.shut = .3; S.play('boop', { x: f.s.cx, v: .3, p: 1.5 }); }, .5); else FX.add({ ...o, x: a.x, y: a.y, vx: d * rnd(260, 520), vy: -rnd(160, 420), g: 1100, life: .9, a: 1, vr: 8, fout: .2 }); }, .2); late(q, 1.9, () => { grin(q, .9); say(q, 'giggle', .4); if (L[0] && L[0].mode === 'free') L[0].laugh(); }); },
  // 하얀 우유 콧수염
  beard(t, q) { each(q, 2, .24, a => { S.play('glug', { x: a.x, v: .26, p: 1.35 }); bump(q, 3); }); late(q, .8, a => S.play('magic', { x: a.x, v: .4 })); late(q, .8, () => { const m = q.m; if (!m || !m.to) return; bit(q.h, { pic: 'milkbeard', life: 4, pw: m.w * 1.25, z: m.z + .5, follow: b => { if (!q.on || q.m !== m || !m.to) return false; b.x = m.x; b.y = m.y - m.h * .82; b.rot = q.h.rot || 0; b.sq = Math.sin(b.T * 7) * .05; return true; } }); say(q, 'pop', .4); grin(q, 1.4); say(q, 'giggle', .4); }); },
};
function taste(q, it) {
  const L = it.name === 'mix' ? [...new Set((it.mix || []).map(n => (FOODS[n] || {}).eff).filter(Boolean))].slice(0, 3) : [it.d && it.d.eff]; q.last = W.t; q.fed = (q.fed || 0) + 1;
  L.forEach((n, i) => { const f = q.b.taste && q.b.taste[n] || TASTE[n]; if (f) late(q, .3 + i * 1.9, () => { q.last = W.t; try { f(q.t, q); } catch (e) { console.warn('맛 오류', n, e && e.message); } }); });
  if (q.fed % 3 === 0) late(q, 2.9 + (L.length - 1) * 1.9, a => { S.play('tada', { x: a.x, v: .45 }); grin(q, 1.6); bump(q, 10); FX.stars(a.x, a.y - 60, 9, { sp: 420, s: 28 }); FX.hearts(a.x, a.y - 50, 6); for (const f of pals(q)) f.laugh(); });
  W.emit('fed', q.t, it.name);
}
// 유주가 장난감 상자의 입을 직접 붙인 물건도 맛을 알아요(깨운 물건은 Keeper가 챙김)
const own = [];
W.on('yum', (m, it) => { const t = m.to && m.to.t; if (!t || t.isFriend || m.temp) return; let q = own.find(o => o.m === m); if (!q) own.push(q = { b: { at: [.5, .42] }, m, fed: 0, lip: null }); veil(m, q); q.t = q.h = t; q.on = true; q.last = W.t; q.e = t.soul && t.soul.f.find(e => e !== m && !e.dead && e.to && (e.toy === 'eyes' || e.toy === 'sleepy' || e.toy === 'happy')) || null; taste(q, it); });
function ownTick(dt) { for (let i = own.length - 1; i >= 0; i--) { const q = own[i], m = q.m; if (m.dead || !m.to || m.to.t !== q.t || q.t.dead || W.t - q.last > 14) { if (q.fx) { q.fx(99); q.fx = null; } if (q.lip) W.remove(q.lip); q.on = false; if (!m.dead && m.to) m.hide = false; own.splice(i, 1); continue; } if (q.fx && q.fx(dt) !== true) q.fx = null; if (q.lip && q.lip.dead) q.lip = null; m.hide = !!q.lip; } }
// 음식을 물건 앞에 가만히 대고 있으면 킁킁… 하고 실눈을 떴다가, 번쩍 깨어나 입을 벌려요(옆에 친구가 있으면 친구 몫)
const nose = { x: 0, y: 0, T: 0, t: null };
function sniff(dt) {
  let it = null; for (const p of W.ptr.values()) if (p.thing && p.thing.kind === 'food' && p.thing.held) it = p.thing; if (!it) { nose.T = 0; nose.t = null; return; } const x = it.x, y = it.y - it.h / 2;
  if (Math.hypot(x - nose.x, y - nose.y) > 44) { nose.x = x; nose.y = y; nose.T = 0; nose.t = null; return; } const T0 = nose.T, T = nose.T += dt; if (T < .5) return;
  if (T0 < .5) { nose.t = null; if (W.friends.some(f => !f.hide && Math.hypot(f.s.cx - x, f.s.cy - y) < 200) || (W.slots || []).some(s => !s.off && s.hot > .1)) return; let b = null; for (const t of W.things) if (!t.dead && !t.hide && !t.isFriend && t !== it && !t.soul && t.hit && (!b || t.z >= b.z) && bookOf(t) && !bookOf(t).bare && bookOf(t).mouth && (!bookOf(t).ok || bookOf(t).ok(t)) && t.hit(x, y)) b = t; if (b && !(b.wk && b.wk.on)) { nose.t = b; peekEye(need(b), .9); S.play('snort', { x, v: .4, p: 1.2 }); } return; }
  if (T >= 1.1 && nose.t && !nose.t.dead && !nose.t.hide && nose.t.hit(x, y)) { wake(nose.t, { x, y }); nose.t = null; }
}

// ---- 깨우기 ----
function peekEye(q, sec = 1.5) { if (q.b.bare) { q.t.kv = (q.t.kv || 0) + 5; return; } const t = q.t, b = q.b, h = b.box ? b.box(t) && { ...b.box(t), ax: .5, ay: 1, k: 1, z: b.z || t.z + .2 } : t; if (!h || b.ok && !b.ok(t) || q.pk && !q.pk.dead) return; const s = spotOn(h, ...b.at), w = b.w > 2 ? b.w : b.w * h.w; q.pk = bit(h, { pic: 'fc_sleepy', life: sec, pw: w, x: s.x, y: s.y, follow: g => { if (q.on || t.dead || b.ok && !b.ok(t)) return false; const z = b.box ? { ...b.box(t), ax: .5, ay: 1, k: 1 } : t, a = spotOn(z, ...b.at); g.x = a.x; g.y = a.y; g.rot = z.rot || 0; g.sq = Math.sin(g.T * 9) * .03; return true; } }); }
// 얼굴 조각은 제자리를 따라갈 때마다(toys.js의 follow) 숨김이 풀려요. 그래서 까꿍 동안과 문이 열린 동안에는 그 뒤에 다시 숨기고, 바뀐 입(lip)이 떠 있는 동안에는 원래 입을 그리지 않아요
function veil(e, q) {
  e.wq = q; if (e.wv) return; e.wv = true; const F = e.follow, D = e.draw, mine = e => { const q = e.wq; return q.on && (q.e === e || q.m === e) ? q : null; };
  e.follow = function (k) { F.call(this, k); const q = mine(this); if (q && (q.sh === false || q.pkU > W.t)) this.hide = true; };
  e.draw = function (R) { const q = mine(this), l = q && q.m === this && !this.eat && q.lip; if (!l || l.dead || !l.tx.ready || l.T < .05 || l.life - l.T < .07) D.call(this, R); };
}
function put(q, name, x, y, w) { const e = makeToy(name, x, y, {}); if (!e) return null; e.temp = q; veil(e, q); e.used = true; e.stickTo(q.h, x, y, { quiet: true, w, r: 0 }); e.k = .2; e.kv = 11; return e; }
export function wake(t, p) {
  const q = need(t), b = q.b; if (!b || q.on || t.dead) return false; if (b.ok && !b.ok(t)) { q.n = 2; return false; } if (t.soul) { q.h = t; return false; }
  const A = up.filter(o => o.on && !o.slp && !o.b.bare); if (A.length >= MAX) rest(A.sort((a, c) => a.last - c.last)[0]);
  const h = q.h = b.box ? W.add(new Host(t, b), t.place || W.placeAt(t.x)) : t; q.on = true; q.slp = 0; q.n = q.fed = 0; q.last = W.t; q.bag = []; if (up.indexOf(q) < 0) up.push(q); if (q.pk) W.remove(q.pk);
  if (b.bare) { q.bareT = W.t; ACT.hop(t, q, p || t); return true; }
  const s = spotOn(h, ...b.at), w = eyeW(q, h); q.e = put(q, 'eyes', s.x, s.y, w); if (b.mouth) { const y = s.y + w * (b.my || .46); q.m = put(q, b.mouth, s.x, y, w * (b.mw || .74)); }
  say(q, 'pop', .6, 1.1); FX.ring(s.x, s.y, w * 1.8, [1, 1, 1], .34, .8); if (h.soul) h.soul.wakeUp(s.x, s.y); W.after(.6, () => { if (q.on) { say(q, pick(['whee', 'hum', 'giggle', 'yay']), .32, rnd(.95, 1.2)); bump(q, 7); } }, h); W.emit('woke', t); return true;
}
// 하품하고 다시 잠들기
export function rest(q) { if (!q.on || q.slp) return; q.slp = W.t; if (W.seen(q.h.x, 40)) { lip(q, 'mo_o', 1, .75); say(q, 'yawn', .3); } }
function gone(q) { if (q.fx) { q.fx(99); q.fx = null; } q.meal = null; q.on = false; q.slp = 0; const i = up.indexOf(q); if (i >= 0) up.splice(i, 1); for (const e of [q.e, q.m]) if (e && !e.dead && e.temp === q) W.remove(e); q.e = q.m = null; if (q.lip) { W.remove(q.lip); q.lip = null; } if (q.h && q.h.of && !q.h.dead) { W.remove(q.h); q.h = null; } }

// 톡마다 다음 장난. 한 바퀴를 다 돌기 전에는 같은 것이 안 나와요
function prank(q, p) {
  const t = q.t, b = q.b; if (!q.bag.length) { const own = (b.acts || []).slice(), C = (b.bare ? ['hop', 'sneeze', 'toot'] : COMMON).filter(n => !(b.no || []).includes(n)).sort(() => Math.random() - .5).slice(0, own.length ? b.same : 6).map(n => ACT[n]); q.bag = own.concat(C).sort(() => Math.random() - .5); if (q.bag.length > 1 && q.bag[q.bag.length - 1] === q.was) q.bag.unshift(q.bag.pop()); }
  for (let i = q.bag.length; i > 0; i--) { const f = q.bag.pop(); if (!f) break; q.was = f; try { if (f(t, q, p) !== false) return; } catch (e) { console.warn('장난 오류', artOf(t), e && e.message); } }
}
const targetOf = t => { if (!t || t.isFriend) return null; if (t.toy && t.to && t.to.t && typeof t.to.t === 'object') t = t.to.t; if (t.of) t = t.of; return t.isFriend || t.wall ? null : t; };
// 누를 때: 깨어 있는 것은 이번 톡이 장난 차례라서, 늘 하던 까르르는 쉬게 해요
W.on('down', (p, t0) => { keeper(); const t = targetOf(t0), q = t && t.wk; if (q && q.on && q.h.soul) q.h.soul.nT = W.t + .45; });
W.on('tap', (t0, p) => {
  const t = targetOf(t0); if (!t || !bookOf(t)) return; const q = need(t); q.last = W.t; if (song && song.L.includes(q)) { song.solo = q; return; }
  if (q.on) { if (q.m && q.m.eat) { bump(q, 3); return; } if (!q.slp) { prank(q, p); S.soft = .34; } else { q.slp = 0; if (q.h.soul) q.h.soul.nz = 0; ACT.hop(t, q, p); } return; }
  q.n = W.t - q.at < 4.5 ? q.n + 1 : 1; q.at = W.t; if (t.soul) return; if (q.n === 2) { peekEye(q); S.play('hum', { x: t.x, v: .3, p: 1.1 }); } else if (q.n >= 3) wake(t, p);
});

// ---- 다 같이 노래 ---- 셋 넘게 깨어 있으면 반짝반짝 작은 별을 한 음씩 나눠 불러요
const TUNE = [0, 0, 4, 4, 5, 5, 4, null, 3, 3, 2, 2, 1, 1, 0, null], MAJ = [0, 2, 4, 5, 7, 9, 11], HUM = 275; let song = null, songT = -40, kp = null, shy = 40;
function sing(L) { song = { L, i: -1, t: -1.1, k: 0, solo: null }; songT = W.t; for (const q of L) { grin(q, .6); say(q, 'hum', .3); } S.lull(.22); }
function singTick(dt) {
  const s = song; s.L = s.L.filter(q => q.on && !q.slp && W.seen(q.h.x, 0)); if (s.L.length < 2 || V.now && !V.now.f) { S.lull(0); song = null; return; } s.t += dt; for (const q of s.L) q.last = W.t; const i = Math.floor(s.t / .36); if (i === s.i || i < 0) return; s.i = i;
  if (i >= TUNE.length) { S.lull(0); song = null; songT = W.t; for (const q of s.L) { grin(q, 1.4); bump(q, 9); const a = eyeAt(q); FX.stars(a.x, a.y - 40, 5, { sp: 300, s: 22 }); } s.L.slice(0, 3).forEach((q, k) => { S.play('hum', { x: q.h.x, v: .3, p: 262 * [1, 1.26, 1.5][k] / HUM, rnd: 0, gap: 0, bus: 'band', rev: .3 }); S.tone(262 * [1, 1.26, 1.5][k], { v: .12, len: 1.1, bus: 'band', rev: .35, parts: [[1, 1, 'triangle'], [2, .16, 'sine']] }); lip(q, 'mo_o', .5, .7); }); const tx = s.L[0].h.x; W.after(.55, () => S.play('tada', { x: tx, v: .34 })); for (const f of W.friends.filter(f => f.mode === 'free' && !f.busy && W.seen(f.s.cx, 0)).slice(0, 3)) f.laugh(); return; }
  const n = TUNE[i]; if (n === null) return; const q = s.solo && s.L.includes(s.solo) ? s.solo : s.L[s.k++ % s.L.length]; s.solo = null; const a = lipAt(q), o = q.h.soul; bump(q, 7); sway(q, i % 2 ? .8 : -.8); lip(q, 'mo_o', .3, .62); if (o) o.look = { x: W.cam.x + W.vw / 2, y: 600 };
  const hz = 262 * Math.pow(2, MAJ[n] / 12), big = lowOf(q) < 1; S.play('hum', { x: q.h.x, v: big ? .42 : .3, p: hz / HUM * (big ? .5 : 1), rnd: 0, gap: 0, bus: 'band', rev: .22 }); S.tone(hz, { v: .15, len: .62, bus: 'band', rev: .3, parts: [[1, 1, 'triangle'], [2, .16, 'sine'], [4, .05, 'sine']] }); FX.add({ k: i % 2 ? K.note : K.note2, x: a.x + rnd(-20, 20), y: a.y - 20, vx: rnd(-50, 50), vy: -130, s0: 16, s1: 38, life: 1.1, c: [[1, .45, .6], [.4, .7, 1], [1, .75, .2], [.5, .85, .4]][i % 4], a: 1, wob: 18, fout: .4 });
}

// ---- 매 장면 ---- 떼어 간 눈 챙기기, 졸리면 재우기, 노래, 가끔 저절로 실눈
class Keeper extends Thing {
  constructor() { super({ ghost: true, w: 1, h: 1, x: 0, y: 0 }); this.c = 0; }
  update(dt) {
    S.soft = 1; if (song) singTick(dt); sniff(dt); if (own.length) ownTick(dt); for (let i = up.length - 1; i >= 0; i--) {
      const q = up[i], t = q.t, h = q.h; if (t.dead || !h || h.dead) { gone(q); continue; } for (const k of ['e', 'm']) { const e = q[k]; if (e && (e.dead || !e.to || e.to.t !== h)) { if (!e.dead) { Object.defineProperty(e, 'temp', { configurable: true, get: () => !e.to }); loose.push({ e, t: W.t }); } q[k] = null; q.last = W.t; } }
      if (q.b.bare) { if (h.ptr) q.last = W.t; if (W.t - q.last > NAP) gone(q); continue; } if (!q.e && !q.m) { gone(q); continue; } const c = !q.b.ok || q.b.ok(t); if (c !== q.sh) { q.sh = c; for (const e of [q.e, q.m]) if (e) { e.hide = !c; if (c) { e.k = .4; e.kv = 9; } } }
      if (q.fx && q.fx(dt) !== true) q.fx = null; if (q.m && q.m.eat) q.meal = q.m.eat.it; else if (q.meal) { const it = q.meal; q.meal = null; if (it.dead && it.kind === 'food' && q.m) taste(q, it); }
      if (q.m && q.lip && q.lip.dead) q.lip = null; if (q.m && c && !(q.e && q.e.hide)) q.m.hide = !!q.lip; const see = W.seen(h.x, 200); const hand = h.ptr || t.ptr || q.e && q.e.ptr || q.m && q.m.ptr; if (hand && q.slp) { q.slp = 0; if (h.soul) h.soul.nz = 0; } if (hand || q.m && q.m.eat) q.last = W.t; if (!q.slp && (W.t - q.last > NAP || !see && W.t - q.last > 3)) rest(q);
      if (q.slp) { const k = W.t - q.slp; if (h.soul) h.soul.nz = 1; if (k > 1.5) for (const e of [q.e, q.m]) if (e) { e.k = Math.max(.1, 1 - (k - 1.5) * 4); e.kv = 0; } if (k > 1.75 || !see) gone(q); }
    }
    // 떼어 낸 눈·입은 유주 장난감. 바닥에 1분 가까이 가만히 있으면 뿅 하고 사라져요(장난감이 끝없이 늘지 않게)
    for (let i = loose.length - 1; i >= 0; i--) { const l = loose[i], e = l.e; if (e.dead) { loose.splice(i, 1); continue; } if (e.to || e.held || e.ptr || e.slot || e.by) l.t = W.t; else if (W.t - l.t > 50) { FX.poof(e.x, e.y - e.h / 2, .6); if (W.seen(e.x, 0)) S.play('pop', { x: e.x, v: .3 }); W.remove(e); loose.splice(i, 1); } }
    if ((this.c -= dt) > 0) return; this.c = .5; trim(); const awake = up.filter(q => q.on && !q.slp && !q.b.bare && W.seen(q.h.x, -30));
    if (awake.length && !song && W.idle > 3 && W.idle < 12 && awake.some(q => q.m && !q.fed && W.t - q.last > 3) && W.things.some(t => t.kind === 'food' && !t.hide && W.seen(t.x, -40))) V.say('배고픈가 봐! 뭘 줄까?', { pri: 0, again: 420 });
    if (!song && awake.length >= 3 && W.t - songT > 45 && W.idle > 1.2 && W.idle < 14 && !V.now) sing(awake);
    // 유주가 가만히 있으면 물건 하나가 실눈을 떴다가 모른 척 감아요(톡톡톡 해 보고 싶게)
    if (W.idle > 5 && W.idle < 60 && !up.length && (shy -= .5) < 0) { shy = rnd(45, 80); const L = W.things.filter(t => !t.dead && !t.hide && bookOf(t) && W.seen(t.x, -80)); if (L.length) { const q = need(pick(L)); peekEye(q, 1.8); V.say('어? 누가 눈을 떴지?', { pri: 0, again: 600 }); } }
  }
}
// 여기저기 붙여 둔 눈·입은 종류마다 여덟 개까지(벽이 눈으로 뒤덮이거나 저장이 불어나지 않게). 오래된 것부터, 되도록 안 보이는 데서
function trim() { for (const n of ['eyes', 'smile', 'mouth']) { const L = toysOut(n).filter(e => !e.temp && !e.held && !e.ptr && !e.by && !e.eat); if (L.length < 9) continue; const e = L.find(e => !W.seen(e.x, 100)) || L.length > 11 && L[0]; if (!e) continue; if (W.seen(e.x, 0)) { FX.poof(e.x, e.y - e.h / 2, .6); S.play('pop', { x: e.x, v: .3 }); } W.remove(e); } }
function keeper() { if (!kp || kp.dead) { kp = W.add(new Keeper(), W.places[0]); } }
W.on('arrive', keeper);
export const awakeNow = () => up.filter(q => q.on).map(q => q.t);

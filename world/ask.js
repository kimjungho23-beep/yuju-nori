// 부탁 놀이: 오늘의 주인공 친구 하나가 한 번에 한 가지를 부탁해요. 방 네 곳을 다 돌면 다음 친구 차례. 방 순서와 하는 놀이는 날마다 달라요(이야기 열 가지는 ask_more.js)
//  - 머리 위 큰 풍선에 그림 하나. 지금 만질 것 하나만 은은히 빛나고 통통. 톡 한 번이면 다 되고(풍선을 눌러도), 끌거나 문질러도 돼요
//  - 4초 쉬면 손가락이 해 보여 주고, 25초가 지나면 친구가 스스로 해서 이야기는 멈추지 않아요
//  - 부탁이 놀이를 이끄는 동안(W.ask.on)에는 저절로 생기는 일과 부탁 밖의 말이 모두 쉬어요
import { W, G, Thing, Item, clamp, lerp, rnd, pick, chance, smooth, ease } from './core/world.js';
import { FX, K } from './core/fx.js';
import { S, Music } from './core/sound.js';
import { V } from './core/voice.js';
import { col } from './core/gl.js';
import { Friend, CAST, IDS } from './core/friend.js';
import { freeSheet } from './core/skin.js';
import { Dir } from './director.js';
import { Store } from './store.js';
import { Xmas } from './xmas.js';
import { Cam } from './cam.js';
import { TALES, AGAIN, kinds } from './ask_more.js';

const ROOMS = ['yard', 'bath', 'kit', 'bed'], HOURS = [10, 12.5, 15, 17.3], WIN = [10, 11, 0, 1, 2].includes(new Date().getMonth()), PICS = [WIN ? 'chars/xm_snowman.webp' : 'chars/tree.webp', 'chars/ba_tub.webp', 'world/art/fo_cake.webp', 'chars/ba_bed.webp'];
const P1 = { x: 0, y: 0 }, GLOW = [1, .88, .42], FOC = [1, .50, .02], MUDX = 1330, FOODS = ['cake', 'cookie', 'goguma', 'corn', 'rice', 'tteok', 'cheese', 'melon', 'star', 'cone'];
const PRAISE = ['잘했어요!', '최고예요!', '와, 멋져요!', '참 잘했어요!'], still = f => f.mode === 'free' && !f.slot && !f.held && !f.ptr && !f.air && !f.glass;
const wide = f => clamp(f.w * .5, 60, 150), topOf = f => { const t = f.s.at(.5, .02, P1); return t.y; };
// 친구를 그 자리에 바로 세우기(안 보일 때만 써요)
const set = (f, x, lane) => { if (f.slot) f.leave(); if (f.mode === 'sleep') f.wake(true); if (f.mode === 'held' || f.glass) return false; f.act = null; f.pausedMind = false; f.lane = f.z = lane; f.s.stand(x, lane); f.syncXY(); f.s.setV(0, 0); return true; };

// ================= 방마다 하는 부탁 =================
// spots 서는 자리, at 만질 곳인지, act 한 번 하기(by: tap 만질 것이나 주인공, bub 풍선, rub 문지르기, auto 스스로), tick 매 장면, glow 빛날 곳
const STEPS = [
  { // ---- 마당: 선물 열기(12월 23~26일)나 진흙 웅덩이 첨벙 ----
    need: a => a.mode === 'gift' ? 3 : 5, gap: .32,
    spots: a => a.mode === 'gift' ? { star: [352, 772], yuju: [128, 720], pal: [1010, 704] } : { star: [930, 772], yuju: [665, 718], pal: [462, 772] },
    pic: a => a.mode === 'gift' ? 'xm_gift' + (a.gift ? a.gift.kindN : 1) : 'chars/ba_puddle.webp',
    lines: a => a.mode === 'gift' ? ['산타 할아버지가 선물을 주고 갔어요! 톡 눌러 열어 봐요!'] : ['웅덩이를 톡톡 눌러 봐요!'], more: a => a.mode === 'gift' ? ['선물을 톡 눌러요!', '선물이에요!'] : ['웅덩이를 톡톡 눌러 봐요!', '첨벙!', '한 번 더!'],
    start(a) { if (a.mode === 'gift') { const x = W.P.yard.X(740); a.gift = Xmas.gifts.find(g => !g.dead) || Xmas.give(x, 758); const g = a.gift; if (g && !g.held && !W.seen(g.x, -160)) { if (g.slot) g.leave(); if (g.ins) g.outof(); g.inW = g.rest = null; g.x = g.x0 = x; if (!g.para) { g.y = g.lane = 758; g.vx = g.vy = 0; } g.sleep = 0; g.boing(5); } } },
    at(a, x, y, t) { return a.mode === 'gift' ? t === a.gift || !!a.gift && !(t && t.isFriend) && Math.hypot(x - a.gift.x, y - a.gift.y + a.gift.h * .5) < 135 : Math.hypot((x - W.P.yard.X(MUDX)) / 260, (y - 738) / 78) < 1; },
    act(a, by) {
      if (a.mode === 'gift') { const g = a.gift; if (!g || g.dead) return false; if (by !== 'own') g.tap({ x: g.x, y: g.y - g.h / 2 }); a.n = g.dead ? 3 : g.n; return true; }
      const f = a.star, p = W.P.yard; if (f.slot !== p.mudS) { if (!a.ready(f, p.mudS, p.X(MUDX), 700, 1.3)) return false; if (f.slot !== p.mudS) this.dive(a, f, p); a.n = Math.min(a.n + 1, 4); return true; }   // 꺼냈다 다시 넣어도 한 걸음(마지막 한 번은 꼭 안에서)
      p.def.roll(p, f); p.def.spat(p, f.s.cx, 742, 16, 520); S.play('splat', { x: f.x, v: .7 }); W.shake(4); FX.add({ k: K.ring, x: f.s.cx, y: 750, s0: 40, s1: 330, life: .5, c: [.55, .28, .14], a: .8, asp: .28 }); f.s.push(0, -240); for (const o of [a.yuju, a.pal]) if (o && chance(.5)) o.laugh(true); a.n++; return true;
    },
    dive(a, f, p) { const x = p.X(MUDX) + 10, d = x > f.s.cx ? 1 : -1; f.launch(clamp((x - f.s.cx) / .62, -900, 900), -780, d * 1.2); f.neat = true; f.thrown = false; S.play('whee', { x: f.x, v: .5, p: f.low }); f.gape(.7, 1.6); a.later(.60, () => { if (a.clear(f, p.mudS)) { f.s.set(clamp(f.s.cx, x - 60, x + 60), Math.min(f.s.cy, 700), f.s.rot || 0); f.put(p.mudS); f.mudSt = 90; } }); },
    tick(a) { if (a.mode === 'gift') { if (!a.gift || a.gift.dead) a.n = 3; else a.n = Math.max(a.n, a.gift.n); } else if (a.star.slot === W.P.yard.mudS) { a.star.mudSt = 90; a.n = Math.max(a.n, 1); a.tryN = 0; } },
    glow: a => a.mode === 'gift' ? a.gift && !a.gift.dead && !a.gift.para ? { x: a.gift.x, y: a.gift.y - a.gift.h * .5, r: a.gift.w * .72, t: a.gift } : null : { x: W.P.yard.X(MUDX), y: 742, r: 235, q: .34, f: a.star.slot ? a.star : null, tx: W.P.yard.X(MUDX) - (a.star.slot ? 0 : 50), ty: a.star.slot ? a.star.s.cy : 716 },
  },
  { // ---- 욕실: 욕조에 퐁당 쓱쓱(~6) → 드라이어로 보송보송(~9) → 치카치카(~12) → 컵에 물 받아 가글가글 퉤(~15) ----
    // 드라이어·칫솔·컵은 톡하면 스스로 날아가서 해 주고, 들고 직접 해도 돼요. a.sub 지금 하는 것(0 씻기, 1 말리기, 2 이 닦기, 3 가글), a.hold 다음 것을 기다리는 때
    need: () => 15, gap: .30, spots: a => ({ star: [880, 772], yuju: a.n >= 9 ? [655, 772] : [1070, 720] }),   // 이를 닦을 때부터 유주는 세면대 왼쪽(오른쪽은 선반의 칫솔과 컵을 가려요)
      // 구경 친구는 부엌에서 먼저 기다려요(좁은 데 셋이 뭉치지 않게)
    sub: n => n < 6 ? 0 : n < 9 ? 1 : n < 12 ? 2 : 3, tool: a => { const p = W.P.bath; return [null, p.dryer, p.brush, p.cup][a.sub] || null; },
    pic: a => a.sub > 0 ? ['', 'chars/ba_dryer.webp', 'tbrush', 'cup'][a.sub] : a.star.slot === W.P.bath.tub ? 'soap' : 'chars/ba_tub.webp',
    lines(a) { return [['어머나, 진흙투성이가 됐어요! 목욕하러 가요!', '쓱쓱 문질러서 닦아 줘요!'], ['바람이 쌩쌩 불어요!'], ['칫솔을 톡 눌러요! 치카치카', '이에 뭐가 묻었어요! 쓱쓱 문질러서 닦아 줘요'], ['이제 물로 가글가글! 컵을 톡 눌러요']][this.sub(a.n)]; },
    more: a => a.sub === 1 ? a.wind ? ['바람이 쌩쌩 불어요!'] : [] : a.sub === 2 ? Cam.live ? ['치카치카! 거울 속 나도 같이 치카치카!', '치카치카 쓱쓱!'] : ['치카치카 쓱쓱!', '치카치카! 깨끗해지고 있어요!', '칫솔을 톡 눌러요! 치카치카'] : a.sub === 3 ? a.n > 12 ? ['한 번 더 가글가글!', '컵을 톡 눌러요! 가글가글'] : ['컵을 톡 눌러요! 가글가글', '이제 물로 가글가글! 컵을 톡 눌러요'] : a.star.slot === W.P.bath.tub ? ['쓱쓱 문질러요!', '조금만 더 쓱쓱!', '보글보글!', '쓱싹쓱싹!'] : ['어머나, 진흙투성이가 됐어요! 목욕하러 가요!', '쓱쓱 문질러서 닦아 줘요!'],
    early(a) { a.sub = -1; a.hold = 0; if (a.kn[1] >= 6) return; if (!W.seen(W.P.bath.X(420), 420)) { Dir.t.fill(118, 5); if (W.P.bath.faucet.on) W.P.bath.faucet.turn(false); } if (a.star.mud < .16) Dir.t.grime(a.star, 40); },
    at(a, x, y, t) {
      const p = W.P.bath, w = p.water; if (t === a.star) return true; if (a.sub < 1) return x > w.x0 - 40 && x < w.x1 + 40 && y > w.mouth - 60 && y < 725 && !(t && t.isFriend);
      const T = this.tool(a); if (t === T || !T.held && Math.hypot(x - T.x, y - T.y + T.h * .5) < 105) return true; if (t && t.isFriend) return false; return a.sub > 1 && Math.abs(x - p.X(938)) < 125 && y > 330 && y < 710;
    },
    act(a, by) {
      const f = a.star, p = W.P.bath, w = p.water; if (a.hold > W.t) return false; if (a.sub === 1) return this.dry(a, by); if (a.sub > 1) return f.slot !== p.sinkSlot ? this.sit(a) : a.sub === 2 ? this.brush(a, by) : this.sip(a);
      if (f.slot !== p.tub) { if (!a.ready(f, p.tub, p.X(420), w.y - 30, 1.5)) return false; if (a.n) a.n = Math.min(a.n + 1, 5); if (f.slot === p.tub) return true; f.lane = 752; if (f.air > .1 || !(f.s.setV(0, 0), Dir.leap(f, p.X(420), undefined, 170))) f.launch(clamp((p.X(420) - f.s.cx) / .8, -1300, 1300), -520); f.thrown = false; a.later(1.25, () => { if (a.sub < 1 && a.clear(f, p.tub)) { f.s.set(p.X(420), w.y - 30, 0); f.syncXY(); f.put(p.tub); } }); return true; }
      a.soap = W.t; const k = f.skin; for (let i = 0; i < 6; i++) { const u = rnd(.12, .88), v = rnd(.12, .85); k.put('foam', u, v, .13, .8); f.sudA = 60; f.addSuds(u, v, 60); } for (let i = 0; i < 14; i++) k.wipe('paint', rnd(.05, .95), rnd(.1, 1), .16, .8); f.s.wobble(a.n % 2 ? 300 : -300); S.play('scrub', { x: f.x, v: .7, p: rnd(.95, 1.12) }); S.play('bubpop', { x: f.x, v: .3, d: .12 }); FX.bubbles(f.s.cx, f.s.cy, 7); w.addFoam && w.addFoam(f.s.cx + rnd(-90, 90), 1, 40); if (a.n % 2) f.laugh(true); a.n++; return true;
    },
    // 다음 것으로 넘어갈 때 한 번. re면 하다가 만 것을 이어서 하는 참
    turn(a, s, re) {
      const f = a.star, p = W.P.bath, was = a.pn; a.sub = s; a.miss = a.tryN = 0; a.wind = a.blowT = a.sipT = a.pour = 0; if (s > 1) p.askF = f; if (s === 3 && re) p.cup.wa = a.n > 12 ? 1 : 0; if (s < 1) return;
      if (!re) { a.pn = 0; a.auto = false; a.tp = 0; a.tA = was ? 5 : 17; S.play('ding', { x: f.x, v: .45, p: .9 + s * .12 }); FX.stars(f.s.cx, topOf(f), 7); FX.hearts(f.s.cx, topOf(f), 4); }
      if (s === 1) { a.hold = a.jump = W.t + (re ? .6 : 2.7); if (!re) this.out(a); else this.soak(f); a.later(re ? .5 : 2.9, () => { if (a.sub === 1) f.sneeze(); }); }
      else if (s === 2) { a.hold = W.t + (re ? .5 : 1.2); const y = a.yuju; if (y && !y.held && !y.glass && !re) a.move(y, p.X(655), 772); a.later(re ? .5 : 1.2, () => { if (a.sub === 2 && f.slot !== p.sinkSlot) this.sit(a); }); if (!re) a.later(2.2, () => { if (a.sub === 2) a.tell(this.lines(a), 1); }); }
      else { a.hold = W.t + (re ? .5 : .4); if (!re) { f.laugh(true); a.tell(this.lines(a), 1); } }
    },
    soak(f) { for (let i = 0; i < 16; i++) f.skin.put('wet', rnd(.08, .92), rnd(.05, .95), .2, .7); },
    // 물을 촤르르: 거품과 진흙이 다 씻기고 욕조에서 폴짝 나와요. 온몸이 흠뻑
    out(a) {
      const f = a.star, p = W.P.bath, k = f.skin; S.play('shower', { x: f.x, v: .6 }); FX.splash(f.s.cx, f.s.cy - f.h * .4, 1.2); let n = 0; const g = () => { if (n++ > 9) { k.thin(1); for (const L of ['foam', 'snow']) k.fade(L, 1); f.suds.length = 0; f.mudF = 0; this.soak(f); FX.sparkle(f.s.cx, f.s.cy, 14, f.w * .6); for (const o of [a.yuju, a.pal]) if (o && !o.dead) rinse(o); return; } k.thin(.45); k.fade('foam', .4); f.washSuds(.5, n / 10, .3, 3); for (let i = 0; i < 5; i++) FX.add({ k: K.drop, x: f.s.cx + rnd(-.5, .5) * f.w, y: topOf(f) - 40, vy: rnd(300, 560), g: 900, s0: rnd(14, 24), s1: 10, life: .5, c: [.75, .92, 1], a: .95 }); W.after(.07, g, f); }; g();
      a.tell(['깨끗해졌어요! 반짝반짝!', '뽀득! 깨끗해졌다!'], 2); a.later(1.5, () => { if (f.slot === p.tub) { f.launch(clamp((p.X(845) - f.s.cx) / .93, 250, 620), -1080, 0); f.neat = true; f.thrown = false; S.play('whee', { x: f.x, v: .4, p: f.low }); } });
    },
    // 말리기: 한 번에 젖은 몸이 3분의 1씩 보송보송
    dry(a, by) {
      const f = a.star, d = W.P.bath.dryer; if (f.slot) { if (a.jump > W.t) return false; a.jump = W.t + 1; a.move(f, W.P.bath.X(880), 772); return true; } if (W.P.bath.towel.held && by === 'rub') { this.fluff(a); return true; } if (d.held) return false;
      if (d.hp && !d.hp.ask) d.hp = null; this.gale(a); return d.dry(f, { ask: 1, ok: () => a.on && a.sub === 1 && a.star === f && !f.dead && f.mode !== 'held', dur: () => .85, each: () => this.fluff(a), max: Math.max(1, 9 - a.n), pw: .3 });
    },
    gale(a) { if (!a.wind) { a.wind = 1; a.tell(['바람이 쌩쌩 불어요!'], 2); } },
    fluff(a) { const f = a.star; if (a.sub !== 1 || a.n > 8) return; a.n++; f.skin.fade('wet', .34); f.s.squash(a.n % 2 ? 160 : -160); FX.sparkle(f.s.cx, f.s.cy, 7, f.w * .6); S.play('pop', { x: f.x, v: .3, p: 1 + (a.n - 6) * .14 }); if (a.n > 8) { f.fluff(); f.laugh(true); } else if (a.n === 8) f.laugh(true); },
    // 세면대로 폴짝
    sit(a) { const f = a.star, p = W.P.bath, s = p.sinkSlot, x = p.X(938); if (!a.ready(f, s, x, 430, 1.3)) return false; if (f.slot === s) return true; f.s.squash(260); f.launch(clamp((x - f.s.cx) / .55, -900, 900), -1030); f.neat = true; f.thrown = false; S.play('whee', { x: f.x, v: .4, p: f.low }); a.later(.55, () => { if (a.sub > 1 && a.clear(f, s)) f.put(s); }); return true; },
    // 치카치카: 솔이 이 위를 오가고, 때가 하나씩 퐁
    wash(a) { const f = a.star, T = f.teeth, d = T && T.d.find(d => d.a > 0); if (!d) return; d.a = 0; const q = f.s.at(d.u, d.v, P1); FX.sparkle(q.x, q.y, 3, 24); S.play('foampop', { x: q.x, v: .4, p: 1.1 + .06 * T.d.filter(d => d.a <= 0).length }); },
    brush(a, by) {
      const f = a.star, b = W.P.bath.brush, T = f.teeth; if (!T) return false; if (b.held) { if (by !== 'rub') return false; for (let i = 0; i < 3; i++) this.wash(a); T.foam = Math.min(1, T.foam + .3); return true; }
      let k = 0; if (b.hp && !b.hp.ask) b.hp = null; return b.help({ ask: 1, ok: () => a.on && a.sub === 2 && a.star === f && !!f.teeth, dur: () => .9, max: 3, at: u => { const m = f.s.at(f.teeth.box[0], f.teeth.box[1], P1); return { x: m.x + 58 + Math.sin(u * 17) * f.teeth.box[2] * f.w * .34, y: m.y + b.h * .5 + 8 + Math.sin(u * 7) * 9, rot: Math.sin(u * 17) * .08 }; },
        work: dt => { const m = f.s.at(f.teeth.box[0], f.teeth.box[1], P1); f.wide = 1.2; f.teeth.foam = Math.min(1, f.teeth.foam + dt * .5); S.keep('teeth', 'scrub', .5, 1.45, m.x); if (chance(dt * 14)) FX.burst(K.foam, m.x + rnd(-30, 30), m.y, 1, { sp: 150, s: 18, s1: 8, g: 600, life: .5 }); if ((k += dt / .9 * 3) >= 1) { k--; this.wash(a); } }, each: () => { this.wash(a); f.s.wobble(a.n % 2 ? 160 : -160); k = 0; } });
    },
    // 컵: 물 받기 → 가글가글 → 한 번 더 하고 퉤
    sip(a) {
      const f = a.star, p = W.P.bath, C = p.cup, x = p.X(938); if (C.held || a.pour > W.t) return false; if (C.hp && !C.hp.ask) C.hp = null; let g = 0;
      return C.help({ ask: 1, ok: () => a.on && a.sub === 3 && a.star === f && f.slot === p.sinkSlot && !(a.pour > W.t), dur: () => a.n < 13 ? .9 : .8, max: 3, at: u => a.n < 13 ? { x, y: 588, rot: 0 } : this.lip(f, C, u),
        work: (dt, u) => { if (a.n < 13) { p.def.tapOn(p, .3); C.wa = Math.min(1, Math.max(C.wa, u / .8)); } else { if (!g) { g = 1; if (C.wa < .3) C.wa = 1; S.play('glug', { x, v: .7 }); } this.drink(a, dt); } }, each: () => { g = 0; this.sipped(a); } });
    },
    lip(f, C, u) { const m = f.pt('m', P1), r = -.12 - .85 * Math.min(1, u * 3); return { x: m.x + 16 - Math.sin(r) * C.h * .5, y: m.y + C.h * .5 + Math.cos(r) * C.h * .42, rot: r }; },
    drink(a, dt) { const f = a.star, C = W.P.bath.cup; C.wa = Math.max(0, C.wa - dt * .62); f.wide = 0; f.puffC = .07 + .05 * Math.sin(W.t * 24); if (chance(dt * 12)) { const m = f.pt('m', P1); FX.add({ k: K.drop, x: m.x + rnd(-24, 24), y: m.y + 6, vx: rnd(-90, 90), vy: rnd(-160, -40), g: 1200, s0: 14, s1: 6, life: .5, c: [.7, .9, 1], a: .9 }); } },
    sipped(a) {
      const f = a.star, p = W.P.bath, C = p.cup; if (a.sub !== 3) return; f.puffC = 0; if (a.n < 13) { a.n = 13; C.wa = 1; S.play('cup', { x: C.x, v: .5, p: 1.2 }); FX.sparkle(C.x, C.y - C.h, 5, 40); return; }
      if (a.n < 14) { a.n = 14; f.s.wobble(320); S.play('glug', { x: f.x, v: .6, p: 1.12 }); FX.bubbles(f.s.cx, f.s.cy - 20, 5); return; }
      C.hp = null; a.pour = W.t + 3; a.tell(['가글가글'], 2); p.rinse(f, () => { if (a.on && a.i === 1 && a.ph === 'ask' && a.sub === 3) { a.n = 15; C.wa = 0; } });   // 퉤 하고 반짝하면 끝. 그 사이에 세면대를 떠났으면 3초 뒤 다시
    },
    tick(a, dt) {
      const f = a.star, p = W.P.bath, s = this.sub(a.n); if (f.id === 'cat' && f.pw) f.pw.brave = W.t + 6;   // 물이 무서운 고양이도 부탁한 목욕은 용감하게(안 그러면 자꾸 뛰쳐나와요)
      if (s !== a.sub) this.turn(a, s, a.sub < 0); if (s < 1) { if (f.slot === p.tub) { a.n = Math.max(a.n, 1); a.tryN = 0; } return; }
      f.tugQ = p.tub; f.tugE = W.t + 1;   // 물을 좋아하는 친구도 씻고 나온 다음에는 욕조로 도로 안 들어가요
      if (s < 2) { const d = p.dryer; W.towT = W.t + .5; if (d.held && d.on1 === f && a.hold < W.t) { this.gale(a); a.tp = 0; if ((a.blowT += dt) > .85) { a.blowT = 0; this.fluff(a); a.prog(); } } return; }   // 흠뻑 젖은 채로 털지 않고 말려 줄 때까지 기다려요
      if (f.slot !== p.sinkSlot) { a.tee = null; if (still(f) && a.hold < W.t && W.idle > 1.6) this.sit(a); return; } a.tryN = 0; const T = f.teeth; if (!T) return;
      if (T !== a.tee) { a.tee = T; for (let i = 0; i < T.d.length && (s > 2 || i < (a.n - 9) * 3); i++) T.d[i].a = 0; if (s > 2) { T.done = 1; T.foam = .8; } }   // 세면대를 떠났다 와도 하던 데서부터
      if (s < 3) { f.wide = Math.max(f.wide || 0, .3); const n = T.d.filter(d => d.a > 0).length; if (!n) { T.done = 1; T.foam = Math.max(T.foam, .6); a.n = 12; } else a.n = Math.max(a.n, 9 + Math.min(2, (8 - n) / 3 | 0)); return; }
      const C = p.cup; if (!C.held || a.pour > W.t) return; const x = p.X(938), m = f.pt('m', P1);   // 컵을 들고 직접: 수도 밑에 대면 물이 차고, 입에 대면 꿀꺽
      if (Math.hypot(C.x - m.x, C.y - C.h * .7 - m.y) < 120) { if (a.n < 13) { this.sipped(a); return; } if (C.wa < .3 && !a.sipT) C.wa = 1; if (!a.sipT) S.play('glug', { x, v: .7 }); C.rot += (-.8 - C.rot) * Math.min(1, dt * 12); this.drink(a, dt); a.tp = 0; if ((a.sipT += dt) > .8) { a.sipT = 0; this.sipped(a); a.prog(); } } else { if (a.sipT) { a.sipT = 0; f.puffC = 0; } if (Math.abs(C.x - x) < 100 && C.y > 470 && C.y < 700) { p.def.tapOn(p, .3); C.wa = Math.min(1, C.wa + dt * 1.2); a.tp = 0; if (C.wa >= 1 && a.n < 13) { this.sipped(a); a.prog(); } } }
    },
    bye(a) { const p = W.P.bath; p.askF = null; p.cup.wa = 0; for (const t of [p.dryer, p.brush, p.cup]) t.hp = null; a.sub = -1; },   // 욕실을 떠날 때
    end(a) { const f = a.star, p = W.P.bath; p.askF = null; a.later(1.3, () => { if (f.slot === p.sinkSlot) { f.launch(-260, -760, 0); f.neat = true; f.thrown = false; S.play('whee', { x: f.x, v: .4, p: f.low }); } }); return ['이가 반짝반짝 깨끗해요!', '이가 반짝반짝!']; },
    glow(a) {
      const f = a.star, p = W.P.bath; if (a.sub < 1) return f.slot === p.tub ? { x: f.s.cx, y: f.s.cy, r: wide(f) * 1.25, f, rub: true } : { x: p.X(420), y: 560, r: 330, q: .62, tx: p.X(420), ty: 560 };
      const T = this.tool(a); if (a.hold > W.t || a.pour > W.t || T.hp) return null; if (a.sub > 1 && f.slot !== p.sinkSlot) return { x: p.X(938), y: 590, r: 130 }; if (T.held) { const m = a.sub > 1 ? f.pt('m', P1) : f.s; return { x: a.sub > 1 ? m.x : m.cx, y: a.sub > 1 ? m.y : m.cy, r: a.sub > 1 ? 80 : wide(f) * 1.2, f, rub: a.sub < 3 }; } return { x: T.x, y: T.y - T.h * .5, r: a.sub === 1 ? 88 : 74, t: T };
    },
  },
  { // ---- 부엌: 세 입 냠냠 ----
    need: () => 3, gap: .5, spots: () => ({ star: [1000, 746, 1], yuju: [786, 746, 0], pal: [330, 772] }),
    pic: a => { const b = a.food.find(b => !b.dead && !b.fl) || a.food[a.food.length - 1]; return 'fo_' + (b ? b.name : a.menu[0]); }, lines: () => ['배고픈가 봐! 뭘 줄까?', '어떤 간식을 줄까? 하나를 골라요!'], more: a => a.n ? ['하나! 하나 더 주세요!', '냠냠!', '한 번 더!'] : ['배고픈가 봐! 뭘 줄까?', '어떤 간식을 줄까? 하나를 골라요!'],
    early(a) { const p = W.P.kit; if (p.fr.open && !p.frS.in && !W.seen(p.fr.x, 200)) p.def.swing(p, false); a.menu = FOODS.slice().sort(() => Math.random() - .5).slice(0, 3 - Math.min(2, a.kn[2])); for (const b of a.food) if (!b.dead) W.remove(b); a.food = a.menu.map((n, i) => W.add(new Bite(a, n, p.X(1000 + (i - (a.menu.length - 1) / 2) * 142), i), p)); },
    at: (a, x, y, t) => t === a.star || t instanceof Bite || !(t && t.isFriend) && x > W.P.kit.X(690) && x < W.P.kit.X(1330) && y > 520 && y < 720, own: t => t instanceof Bite,
    act(a, by, t) { const f = a.star; if (f.held || a.food.some(b => !b.dead && b.fl)) return false; const b = t instanceof Bite && !t.fl ? t : a.food.find(b => !b.dead && !b.fl && !b.held); if (!b) { if (by !== 'auto' && a.food.some(b => !b.dead)) return false; a.n = 3; return true; } b.go(); return true; },   // 마지막 간식을 손에 들고 있으면 먹을 때까지 기다려요
    tick(a) { if (a.food.length && a.food.every(b => b.dead)) a.n = Math.max(a.n, 3); },
    end(a) { a.star.s.squash(-300); S.play('burp', { x: a.star.x, v: .35, d: .3, p: a.star.low }); return ['배불러요! 고마워요!', '냠냠! 정말 맛있어요! 고마워요!']; },
    glow: a => { const b = a.food.find(b => !b.dead && !b.fl && !b.held); return b ? { x: b.x, y: b.y - b.h * .5, r: 74, t: b } : null; },
  },
  { // ---- 침실: 눕히고 토닥토닥 ----
    need: () => 5, gap: .42, spots: () => ({ star: [335, 772], yuju: [890, 720], pal: [1160, 772] }),
    pic: a => inBed(a) ? 'sky_moon' : 'chars/ba_bed.webp', lines: a => a.star.slot ? ['토닥토닥 해 줘요!'] : ['뽀송뽀송! 이제 코 자러 가요'], more: a => inBed(a) ? ['토닥토닥 해 줘요!', '한 번 더 토닥토닥', '자장자장', '토닥토닥'] : ['뽀송뽀송! 이제 코 자러 가요'],
    early(a) { const p = W.P.bed; p.morn = 0; if (!p.lampOn) p.def.click(p, true); p.dl.go(0); p.dr.go(0); for (const s of p.seats) if (s.in && s.in !== a.star) { const o = s.in; if (!W.seen(o.s.cx, 200)) set(o, p.X(1120), 746); } },
    at(a, x, y, t) { const p = W.P.bed; return t === a.star || !(t && t.isFriend) && x > p.X(170) && x < p.X(800) && y > 360 && y < 730; },
    act(a, by, t, x, y) {
      const f = a.star, p = W.P.bed, s = p.seats[1]; if (!inBed(a)) { if (!a.ready(f, s, s.cx, 480, 1.4)) return false; if (a.n) a.n = Math.min(a.n + 1, 4); f.bedOk = W.t + 3; if (f.slot === s) return true; f.s.squash(320); a.later(.12, () => { if (f.mode !== 'free' || f.slot) return; f.bedOk = W.t + 3; f.launch(clamp((s.cx - f.s.cx) / .5, -1100, 1100), -900); f.neat = true; f.thrown = false; S.play('whee', { x: f.x, v: .4, p: f.low }); a.later(.42, () => { if (a.clear(f, s)) f.put(s); }); }); return true; }
      if (by !== 'own') p.def.pat(p, f, f.s.cx + rnd(-40, 40), f.s.cy + 60); f.under = false; f.slp = Math.min(.92, a.n * .2); f.lidT = .5; if (a.n === 3 && a.pal && still(a.pal)) a.pal.gape(.9, 1.6); a.n++; return true;
    },
    tick(a) { const f = a.star; if (inBed(a)) { a.n = Math.max(a.n, 1); a.tryN = 0; if (f.mode === 'sleep') a.n = 9; else f.slp = Math.min(f.slp || 0, .92); } },
    end(a) { const f = a.star, p = W.P.bed; if (f.mode !== 'sleep') { f.slp = 0; S.play('yawn', { x: f.x, v: .5, p: f.low }); f.sleep(); f.s.want = -.1; } return ['쉿, 잠들었네!']; },
    glow: a => inBed(a) ? { x: a.star.s.cx, y: a.star.s.cy, r: wide(a.star) * 1.2, f: a.star } : { x: W.P.bed.X(520), y: 590, r: 320, q: .55, tx: W.P.bed.X(600), ty: 590 },
  },
];
const inBed = a => !!(a.star.slot && a.star.slot.bed), rinse = f => { f.skin.thin(1); for (const L of ['foam', 'snow']) f.skin.fade(L, 1); f.suds.length = 0; f.mudF = 0; };
const KINDS = kinds({ STEPS, still, topOf, set, inBed, rinse });

// ---------- 한 입 음식: 톡하면 입으로 휙, 끌어다 입에 대도 냠 ----------
class Bite extends Item {
  constructor(a, n, x, i) { super({ art: 'fo_' + n, kind: 'ask', x, y: 640, lane: 640, w: 96, h: 96, wt: .2, slop: 12, floats: false, noCar: true, carry: false }); this.a9 = a; this.name = n; this.z = 716.5; this.x0 = x; this.y0 = 640; this.fixed = this.temp = true; this.plate = W.tex('plate'); this.fl = null; this.i = i; this.kv = 6; }
  phys() { } land() { }
  dragStart(p) { if (this.fl) return; super.dragStart(p); this.a9.touched('own'); }
  dragEnd(p, c) { this.held = false; this.vx = this.vy = 0; const f = this.a9.star, m = f.pt('m', P1); if (this.fl) return; if (Math.hypot(m.x - this.x, m.y - this.y + this.h * .5) < 190) this.go(); else this.bk = 1; }
  tap() { this.a9.act('tap', this); }
  go() { if (this.fl) return; this.fl = { t: 0, x: this.x, y: this.y }; this.z = 2700; S.play('whoosh', { x: this.x, v: .25, p: 1.5 }); this.a9.star.gape(.9, 1.7); }
  update(dt) {
    this.spring(dt); const f = this.a9.star; if (this.fl) { const q = this.fl; q.t += dt / .42; const k = Math.min(1, q.t), m = f.pt('m', P1); this.x = lerp(q.x, m.x, ease(k)); this.y = lerp(q.y, m.y + this.h * .5, ease(k)) - Math.sin(k * Math.PI) * 90; this.rot = Math.sin(k * 6) * .2; if (k >= 1) this.bite(f, m.x, m.y); return; }
    if (this.held) { f.lookAt = this; if (Math.hypot(f.s.cx - this.x, f.s.cy - this.y) < 260) f.gape(.15, 1.6); this.z = 2700; return; } if (this.bk) { const k = Math.min(1, dt * 12); this.x += (this.x0 - this.x) * k; this.y += (this.y0 - this.y) * k; this.rot *= 1 - k; this.z = 716.5; if (Math.abs(this.x - this.x0) + Math.abs(this.y - this.y0) < 3) this.bk = 0; }
  }
  bite(f, x, y) { W.remove(this); S.play('chomp', { x, v: .7, p: f.low }); S.play('munch', { x, v: .5, d: .16 }); FX.burst(K.crumb, x, y, 9, { sp: 230, s: 12, s1: 5, g: 900, life: .6, c: [.95, .78, .5] }); FX.hearts(x, y - 60, 3); f.s.squash(-220); f.lookAt = null; W.munch(f, 1.5, () => f.laugh(true), .5); this.a9.n++; this.a9.prog(); }
  draw(R) { this.size(); const t = this.plate; if (!this.held && !this.fl && t.ready) R.spr(t, this.x0, this.y0 + 14, 112, 112 * t.h / t.w, { ay: .5 }); if (!this.tx.ready) return; const k = this.k; R.spr(this.tx, this.x, this.y, this.w * (2 - k), this.h * k, { ax: .5, ay: 1, rot: this.rot }); }
}

// ================= 풍선·빛·손가락 ================= 모두 맨 앞(over)에 그려요
class Bub extends Thing {
  constructor(a) { super({ w: 134, h: 134, z: 9500, carry: false, drag: false }); this.a = a; this.s = 0; this.tx = bubTex(); this.hand = handTex(); this.pic = ''; this.fk = 0; this.ft = 0; this.gl = 0; this.pt = 0; }
  hit(x, y) { return this.s > .5 && Math.hypot(x - this.x, y - this.y + 67) < 76; }
  down() { this.kv -= 5; S.play('pop', { x: this.x, v: .3, p: 1.3 }); } tap() { this.a.act('bub'); }
  update(dt) {
    this.spring(dt); const a = this.a, on = a.on && a.ph === 'ask' && !(a.step.hush && a.step.hush(a)) || a.ph === 'wake', f = a.star, p = this.pt; this.s += ((on ? 1 : 0) - this.s) * Math.min(1, dt * (on ? 9 : 14)); if (!f) return; const tx = topOf(f), h = clamp(tx - 16, 200, 560), side = h - (tx - 16) > 46 ? f.s.cx + (f.s.cx > W.cam.x + W.vw / 2 ? -1 : 1) * (f.w * .42 + 84) : f.s.cx, X = clamp(side, W.cam.x + 196, W.cam.x + W.vw - 196), k = this.s < .06 ? 1 : 1 - Math.exp(-dt * 11); this.x += (X - this.x) * k; this.y += (h - this.y) * k; this.tip = clamp((f.s.cx - this.x) / 60, -1, 1);
    this.pt = p + dt; if (on && Math.floor(this.pt / 1.7) !== Math.floor(p / 1.7)) this.kv += 2.4;
    const g = on ? a.glow() : null; this.g = g; this.gl += ((g ? 1 : 0) - this.gl) * Math.min(1, dt * 6); if (g) { this.lx = g; if (Math.floor(this.pt / 1.1) !== Math.floor(p / 1.1)) { if (g.t && !g.t.held) g.t.boing(3.2); else if (g.f && g.f.mode !== 'held') g.f.s.squash(-110); } }
    const F = on && g && a.tp > (a.round || a.pn ? 4 : 2.4) && !g.t9 && !W.busy(.4); this.fk += ((F ? 1 : 0) - this.fk) * Math.min(1, dt * 7); this.ft = this.fk < .02 ? 0 : this.ft + dt;
  }
  draw() { }
  // 만질 곳을 감싸는 빛. 욕조·침대·웅덩이처럼 큰 것은 친구들 뒤에 그려서 얼굴을 물들이지 않아요
  halo(R) {
    const t = W.t, g = this.lx; if (this.gl > .02 && g) { const b = .5 + .5 * Math.sin(t * 4.2), q = g.q || 1, a = this.gl; const F = g.f ? .5 : 1, big = g.r > 200; FX.icon(K.glow, g.x, g.y, g.r * (3 + .25 * b), GLOW, (.55 + .30 * b) * a * (big ? .62 : 1) * F, 0, true, q); { const o = g.r * (2.12 + .14 * b); FX.icon(K.ring, g.x, g.y, o * 1.1, FOC, a, 0, false, q); FX.icon(K.ring, g.x, g.y, o, [1, 1, 1], a, 0, false, q); } for (let i = 0; i < (big ? 2 : 1); i++) { const c = (t * .9 + i * .5) % 1; FX.icon(K.ring, g.x, g.y, g.r * (1.9 + .8 * c), FOC, (big ? .9 : 1.1) * (1 - c) * a * (g.f ? .7 : 1), 0, false, q); } for (let i = 0; i < 3; i++) { const e = t * 1.1 + i * 2.1, z = Math.sin(t * 3 + i * 1.7) * .5 + .5; FX.icon(K.spark, g.x + Math.cos(e) * g.r * 1.05, g.y + Math.sin(e) * g.r * q, 30 * z, [1, .96, .7], z * a, 0, true); } }
  }
  over(R) {
    const t = W.t, g = this.lx; if (g && g.r <= 200) this.halo(R);
    const s = this.s; if (s > .03) { const k = this.k, w = 150 * s * (2 - k), h = 172 * s * k, y = this.y + Math.sin(t * 2.2) * 4; R.spr(this.tx, this.x, y + 14, w, h, { ax: .5, ay: 1, rot: this.tip * -.10 }); const n = this.a.pic(), T = W.tex(n); if (T.ready) { const r = T.h / T.w, m = (r < .55 ? 112 : r < .8 ? 100 : 90) * s; R.spr(T, this.x, y - 82 * s * k, r > 1 ? m / r : m, r > 1 ? m : m * r, { ax: .5, ay: .5, rot: Math.sin(t * 2.6) * .07 }); } }
    if (this.fk > .03 && g) { const u = this.ft % 1.25 / 1.25, X = g.tx || g.x, Y = g.ty || g.y; let x = X, y = Y, d = 0; if (g.rub) { x += Math.sin(this.ft * 5) * g.r * .5; y += g.r * .22; } else { d = u < .45 ? 1 - ease(u / .45) : u < .6 ? 0 : ease((u - .6) / .4); if (u > .42 && u < .8) { const c = (u - .42) / .38; FX.icon(K.ring, x, y, 40 + 120 * c, [1, 1, 1], .9 * (1 - c) * this.fk); } } const w = 118 * this.fk, up = Y > 690; R.spr(this.hand, x + (up ? -6 : 6) + d * 34, y + (up ? 4 - d * 52 : d * 52 - 4), w, w * 1.2, { ax: .30, ay: .04, rot: up ? 2.95 + d * .1 : -.18 + d * .1, c: col(1, 1, 1, this.fk) }); }
    // 비누가 몸 위를 쓱쓱
    const a = this.a, z = W.t - a.soap, f = a.star; if (z < .5 && f) { const T = W.tex('soap'), x = f.s.cx + Math.sin(z * 19) * f.w * .32, y = f.s.cy + Math.cos(z * 11) * f.h * .16; if (T.ready) R.spr(T, x, y, 104, 104 * T.h / T.w, { ax: .5, ay: .5, rot: Math.sin(z * 19) * .3, c: col(1, 1, 1, Math.min(1, (.5 - z) * 8)) }); }
  }
}
class Halo extends Thing {
  constructor(b) { super({ w: 10, h: 10, z: 716, carry: false, drag: false }); this.b = b; }
  hit() { return false; } update() { this.x = W.cam.x + W.vw / 2; this.y = 500; } draw(R) { const g = this.b.lx; if (g && g.r > 200) this.b.halo(R); }
}
function bubTex() {
  const c = document.createElement('canvas'); c.width = 300; c.height = 344; const g = c.getContext('2d'), path = () => { g.beginPath(); g.moveTo(112, 268); g.quadraticCurveTo(140, 300, 150, 326); g.quadraticCurveTo(160, 300, 188, 268); g.closePath(); }; g.shadowColor = 'rgba(70,50,90,.35)'; g.shadowBlur = 18; g.shadowOffsetY = 7; g.fillStyle = '#fff'; path(); g.fill(); g.beginPath(); g.arc(150, 150, 130, 0, 7); g.fill(); g.shadowColor = 'transparent'; g.lineWidth = 10; g.strokeStyle = '#ffb3cd'; path(); g.stroke(); g.beginPath(); g.arc(150, 150, 130, 0, 7); g.stroke(); g.fillStyle = '#fff'; path(); g.fill(); g.beginPath(); g.arc(150, 150, 125, 0, 7); g.fill(); const q = g.createRadialGradient(150, 120, 20, 150, 150, 125); q.addColorStop(0, '#ffffff'); q.addColorStop(1, '#fff1f7'); g.fillStyle = q; g.beginPath(); g.arc(150, 150, 124, 0, 7); g.fill(); return W.R.fromSource(c);
}
// 통통한 손가락(누르는 손)
function handTex() {
  const c = document.createElement('canvas'); c.width = 240; c.height = 288; const g = c.getContext('2d'); g.lineJoin = g.lineCap = 'round'; const body = () => { g.beginPath(); g.moveTo(48, 34); g.bezierCurveTo(48, 4, 98, 4, 98, 34); g.lineTo(98, 122); g.bezierCurveTo(104, 100, 142, 104, 142, 130); g.bezierCurveTo(150, 112, 184, 118, 184, 144); g.bezierCurveTo(194, 130, 222, 138, 222, 164); g.lineTo(220, 212); g.bezierCurveTo(216, 262, 180, 278, 138, 278); g.bezierCurveTo(92, 278, 72, 258, 54, 228); g.lineTo(18, 172); g.bezierCurveTo(4, 146, 34, 132, 48, 152); g.closePath(); };
  g.shadowColor = 'rgba(60,40,70,.4)'; g.shadowBlur = 12; g.shadowOffsetY = 6; g.lineWidth = 16; g.strokeStyle = '#7a4b3a'; body(); g.stroke(); g.shadowColor = 'transparent'; g.fillStyle = '#ffe0c8'; body(); g.fill(); g.lineWidth = 6; g.strokeStyle = 'rgba(200,130,100,.55)'; for (const x of [142, 184]) { g.beginPath(); g.moveTo(x, 146); g.lineTo(x, 178); g.stroke(); } g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(66, 32, 9, 13, .2, 0, 7); g.fill(); return W.R.fromSource(c);
}

// ================= 화면 단추와 별(그림 위의 단추) =================
const CSS = `.akB{position:fixed;top:50%;width:104px;height:104px;margin-top:-52px;z-index:30;border:0;padding:0;border-radius:50%;background:rgba(255,255,255,.94);box-shadow:0 6px 0 rgba(120,90,150,.22),0 10px 22px rgba(60,40,90,.25);display:grid;place-items:center;touch-action:none;-webkit-tap-highlight-color:transparent;transition:opacity .3s,transform .15s}
.akB img{width:66px;height:66px;object-fit:contain;pointer-events:none}.akB svg{position:absolute;top:50%;width:46px;height:60px;margin-top:-30px;pointer-events:none;filter:drop-shadow(0 2px 2px rgba(80,40,90,.3))}
.akL{left:max(26px,env(safe-area-inset-left))}.akR{right:max(26px,env(safe-area-inset-right))}.akL svg{left:-24px}.akR svg{right:-24px}.akB.dn{transform:scale(.88)}.akB.no{opacity:0;pointer-events:none;transform:scale(.6)}
.akB.hey{animation:akH .72s ease-in-out infinite}@keyframes akH{0%,100%{transform:scale(1)}40%{transform:scale(1.16)}70%{transform:scale(.97)}}
#akS{position:fixed;top:max(10px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:30;display:flex;gap:8px;padding:7px 16px;border-radius:40px;background:rgba(255,255,255,.86);box-shadow:0 3px 10px rgba(60,40,90,.18);pointer-events:none;transition:opacity .3s}
#akS i{width:46px;height:46px;background:url(chars/ic_star.webp) center/contain no-repeat;filter:grayscale(1) brightness(.98) opacity(.5);transition:filter .3s}#akS i.on{filter:none}#akS i.pop{animation:akP .6s}@keyframes akP{0%{transform:scale(.4)}45%{transform:scale(1.55) rotate(18deg)}100%{transform:none}}
#akS.all i{animation:akA .6s ease-in-out infinite}#akS.all i:nth-child(2){animation-delay:.1s}#akS.all i:nth-child(3){animation-delay:.2s}#akS.all i:nth-child(4){animation-delay:.3s}@keyframes akA{50%{transform:translateY(8px) scale(1.25) rotate(12deg)}}
@media (orientation:landscape) and (max-height:560px){
  .akB{--size:clamp(64px,18.5vmin,104px);width:var(--size);height:var(--size);margin-top:calc(var(--size)*-.5)}
  .akB img{width:66%;height:66%}.akB svg{width:44%;height:58%;margin-top:-29%}
  .akL svg{left:-23%}.akR svg{right:-23%}
  #akS{gap:1.4vmin;padding:1.2vmin 2.8vmin}#akS i{width:8.2vmin;height:8.2vmin}
}
.akF{position:fixed;left:0;top:0;width:96px;height:96px;margin:-48px;z-index:31;background:url(chars/ic_star.webp) center/contain no-repeat;pointer-events:none;filter:drop-shadow(0 0 14px rgba(255,220,90,.95))}
body.dark .akB,body.dark #akS,body.ride .akB,body.ride #akS{opacity:0;pointer-events:none}#akS.no{opacity:0}`;
const ARW = d => `<svg viewBox="0 0 34 44"><path d="${d > 0 ? 'M8 6 L27 22 L8 38 Z' : 'M26 6 L7 22 L26 38 Z'}" fill="#ff7fac" stroke="#fff" stroke-width="5" stroke-linejoin="round"/></svg>`;
const UI = {
  init(a) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st); this.b = [-1, 1].map(d => { const e = document.createElement('button'); e.type = 'button'; e.className = 'akB no ' + (d < 0 ? 'akL' : 'akR'); e.setAttribute('aria-label', d < 0 ? '왼쪽 방' : '오른쪽 방'); e.innerHTML = '<img alt="">' + ARW(d); e.im = e.firstChild; this.push(e, () => a.press(d)); e.addEventListener('contextmenu', q => q.preventDefault()); document.body.append(e); return e; });
    const s = this.s = document.createElement('div'); s.id = 'akS'; s.className = 'no'; for (let i = 0; i < 4; i++) s.append(document.createElement('i')); document.body.append(s);
  },
  // 톡 하고 떼거나 0.3초 지그시 누르면 넘어가요. 단추에서 시작해 쓱 미는 손(문지르기)에는 안 넘어가요. 닿으면 바로 눌린 모양과 소리가 나요
  push(e, go) {
    let q = null; const off = ok => { if (!q) return; clearTimeout(q.t); q = null; e.classList.remove('dn'); if (ok) go(); };
    e.addEventListener('pointerdown', p => { p.preventDefault(); p.stopPropagation(); off(false); e.classList.add('dn'); S.play('tok', { v: .3, p: 1.4 }); q = { id: p.pointerId, x: p.clientX, y: p.clientY, t: setTimeout(() => off(true), 300) }; try { e.setPointerCapture(p.pointerId); } catch { } });
    e.addEventListener('pointermove', p => { if (q && p.pointerId === q.id && Math.hypot(p.clientX - q.x, p.clientY - q.y) > 46) off(false); }); e.addEventListener('pointerup', p => { if (q && p.pointerId === q.id) off(true); }); e.addEventListener('pointercancel', () => off(false));
  },
  // 단추 그림과 채운 별을 지금에 맞게(바뀐 때만)
  show(a) { const on = a.free(), g = a.got, k = (on ? 1 : 0) + a.i * 2 + (a.hey + 1) * 8 + (g[0] + g[1] * 3 + g[2] * 9 + g[3] * 27) * 64 + (a.on ? 8192 : 0) + (a.ph === 'party' ? 16384 : 0) + (a.nx + 1) * 32768, c = g.filter(v => v).length; if (k === this.k) return; this.k = k; this.b.forEach((e, n) => { const d = n ? 1 : -1, j = a.door(d), no = !on || !STEPS[j]; e.classList.toggle('no', no); e.classList.toggle('hey', !no && a.hey === a.i + d); if (STEPS[j] && e.j !== j) { e.j = j; e.im.src = PICS[j]; } }); this.s.classList.toggle('no', !a.on); [...this.s.children].forEach((e, n) => e.classList.toggle('on', n < c)); this.s.classList.toggle('all', a.ph === 'party'); },
  bump(d) { const e = this.b[d > 0 ? 1 : 0]; S.play('pop', { v: .22, p: .9 }); if (!e.classList.contains('no') && e.animate) e.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.28)', offset: .3 }, { transform: 'scale(.94)', offset: .62 }, { transform: 'scale(1)' }], { duration: 480, easing: 'ease-out' }); },
  // 별이 친구에게서 날아가 빈자리에 쏙
  fly(x, y, n, then) { const e = document.createElement('i'), t = this.s.children[n].getBoundingClientRect(), v = W.view, r = W.R.canvas ? W.R.canvas.getBoundingClientRect() : { left: 0, top: 0, width: innerWidth, height: innerHeight }, X = r.left + (x - v.x) / v.w * r.width, Y = r.top + (y - v.y) / v.h * r.height, X1 = t.left + t.width / 2, Y1 = t.top + t.height / 2; e.className = 'akF'; document.body.append(e); const A = e.animate([{ transform: `translate(${X}px,${Y}px) scale(.2)` }, { transform: `translate(${X}px,${Y - 70}px) scale(1.25) rotate(40deg)`, offset: .35 }, { transform: `translate(${X}px,${Y - 70}px) scale(1.15) rotate(60deg)`, offset: .48 }, { transform: `translate(${X1}px,${Y1}px) scale(.5) rotate(360deg)` }], { duration: 1150, easing: 'ease-in-out' }); const end = () => { if (!e.isConnected) return; e.remove(); const s = this.s.children[n]; s.classList.remove('pop'); void s.offsetWidth; s.classList.add('pop'); then(); }; A.onfinish = end; setTimeout(end, 1500); },
};

// ================= 이야기 =================
export const Ask = {
  live: false, on: false, ph: '', i: 0, n: 0, t: 0, tA: 0, tp: 0, key: 0, hey: -1, got: [0, 0, 0, 0], star: null, yuju: null, pal: null, mode: 'mud', gift: null, food: [], menu: ['cake'], mv: [], jump: 0, miss: 0, soap: -9, sub: -1, hold: 0, pour: 0, wind: 0, blowT: 0, sipT: 0, tee: null, round: 0, last: [], sayQ: null, spoke: [], lastSay: -9, swT: -9, swD: 0, auto: false, coming: null, tryN: 0, offT: 0, kn: [0, 0, 0, 0], kt: [0, 0, 0, 0], frN: 0, frOn: false, mk: '', outs: [], nx: -1,
  // 오늘의 이야기: tale {n 몇 번째 이야기, o 방 순서, k 방마다 하는 놀이}, tl 요즘 한 이야기, hist 요즘 한 놀이, props 지금 놀이가 꺼내 놓은 물건, old 사라지는 중인 물건
  tale: null, tl: [], hist: [], cur: null, props: [], old: [], set: [], hid: null, fed: [], fr: [], rs: 0, bz: 0, laid: 0, pot0: null, tree: null, can: null, next1: null, cake: null,
  // 부탁 놀이를 할 때인지: 네 방이 다 있고, 시험용으로 친구나 장면을 정해 두지 않았을 때
  want(o) { return !!o.ask || ROOMS.every(r => W.P[r]) && !o.friends && !o.ev && o.ask !== false && !/[?&]ask=0/.test(location.search); },
  // 저장한 이야기를 읽고 나올 친구 넷을 골라요: 유주, 주인공, 구경하는 친구 둘
  plan(d, old, dir) {
    d = d && typeof d === 'object' ? d : {}; const ok = id => typeof id === 'string' && Object.hasOwn(CAST, id) && id !== 'yuju'; this.last = (Array.isArray(d.l) ? d.l : []).filter(ok).slice(-14); this.round = Store.num(d.r, 0, 0, 1e6) | 0; this.i = clamp(Store.num(d.i, 0) | 0, 0, 3); this.got = [0, 1, 2, 3].map(k => Array.isArray(d.g) && d.g[k] > 0 ? 1 : 0); if (!ok(d.s)) this.got = [0, 0, 0, 0]; const all = this.got.every(v => v); if (all) this.got = [0, 0, 0, 0];   // 축하하던 중에 껐으면 새 주인공부터
    this.recall(d, all, ok(d.s)); if (this.got[this.i]) this.i = this.after(this.i, this.got); this.id = ok(d.s) && !all ? d.s : this.choose(dir, old.map(q => q.id)); const L = ['yuju', this.id]; for (const q of [...(Array.isArray(d.p) ? d.p : []), ...old.map(q => q.id), ...IDS.slice().sort(() => Math.random() - .5)]) if (L.length < 4 && ok(q) && !L.includes(q)) L.push(q); return L;
  },
  // 저장한 이야기를 이어서. 저장이 옛것이거나 틀렸으면: 하던 중이면 첫 이야기, 아니면 새 이야기. 처음 온 날은 늘 첫 이야기(?tale=번호는 시험용)
  recall(d, all, was) {
    const t = d.t && typeof d.t === 'object' ? d.t : {}, n = Number.isInteger(t.n) && TALES[t.n] ? t.n : -1, T = TALES[n], q = /[?&]tale=(\d+)/.exec(location.search); this.hist = (Array.isArray(d.h) ? d.h : []).filter(s => typeof s === 'string' && s.length < 9).slice(-16); this.tl = (Array.isArray(d.tl) ? d.tl : []).filter(n => Number.isInteger(n) && TALES[n]).slice(-5);
    if (q && TALES[q[1]]) { this.got = [0, 0, 0, 0]; this.begin0(+q[1]); } else if (!was) this.begin0(0); else if (T && !all) this.tale = { n, o: T.o, k: T.k.map((L, r) => Array.isArray(t.k) && (L.includes(t.k[r]) || this.got[r] && typeof t.k[r] === 'string' && Object.hasOwn(KINDS[r], t.k[r])) ? t.k[r] : L[0]) }; else if (this.got.some(v => v)) this.begin0(0, true); else this.newTale();
  },
  // 이야기 n을 처음부터(keep이면 하던 방에서). 방마다 요즘 가장 안 한 놀이를 골라요
  begin0(n, keep) { const T = TALES[n], k = T.k.map((L, r) => this.rare(L, r)); this.tale = { n, o: T.o, k }; this.tl = this.tl.filter(q => q !== n).concat(n).slice(-5); if (!keep) this.i = T.o[0]; },
  ago(r, k) { return this.hist.lastIndexOf(r + k); },
  rare(L, r) { return L.map(k => [k, this.ago(r, k) + Math.random() * .9]).sort((a, b) => a[1] - b[1])[0][0]; },
  // 새 이야기: 요즘 안 한 이야기 가운데, 지금 있는 방(no)과 다른 방에서 시작하고 요즘 안 한 놀이가 많은 것
  newTale(no = -1) { const P = TALES.map((_, n) => n).filter(n => TALES[n].o[0] !== no), Q = P.filter(n => !this.tl.includes(n)), M = (Q.length ? Q : P).map(n => [n, TALES[n].k.reduce((s, L, r) => s + Math.min(...L.map(k => this.ago(r, k))), 0)]).sort((a, b) => a[1] - b[1]); this.begin0(pick(M.slice(0, 3))[0]); },
  // 이야기에서 방 i 다음에 갈 아직 안 한 방. 다 했으면 -1
  after(i, g) { const o = this.tale.o, p = o.indexOf(i); for (let k = 1; k < 5; k++) if (!g[o[(p + k) % 4]]) return o[(p + k) % 4]; return -1; },
  warm() { this.tale.k.forEach((k, r) => { for (const n of KINDS[r][k].imgs || []) W.tex(n); }); },
  // 다음 주인공: 오래 안 나온 친구와 유주가 많이 만진 친구를 번갈아
  choose(dir, near = []) {
    const no = new Set(this.last.slice(-8)), fond = dir.fond || {}, met = dir.met || {}, all = IDS.filter(id => id !== 'yuju' && !no.has(id)), L = all.length ? all : IDS.filter(id => id !== 'yuju' && id !== this.id); if (this.round % 2 === 0) { const F = L.filter(id => fond[id] > 1).sort((a, b) => fond[b] - fond[a]).slice(0, 4); if (F.length) return pick(F); } const M = L.map(id => [id, (met[id] || 0) + this.last.lastIndexOf(id) * 2 + rnd(2)]).sort((a, b) => a[1] - b[1]); return pick(M.slice(0, 4))[0];
  },
  save() { return { s: this.star ? this.star.id : this.id, i: this.i, g: this.got.slice(), r: this.round, l: this.last.slice(-14), p: [this.pal, this.pal2].filter(f => f && !f.dead).map(f => f.id), t: { n: this.tale.n, k: this.tale.k.slice() }, h: this.hist.slice(), tl: this.tl.slice() }; },
  // 저장을 되살린 뒤 한 번: 이어지는 단계의 방에서 바로 시작
  start(o) {
    if (!this.want(o)) return; const F = id => W.friends.find(f => f.id === id); this.star = F(this.id) || W.friends.find(f => f.id !== 'yuju'); this.yuju = F('yuju'); if (!this.star || !this.yuju) return; const R = W.friends.filter(f => f !== this.star && f !== this.yuju); this.pal = R[0] || null; this.pal2 = R[1] || null; this.live = true; W.ask = this; Xmas.update(0);
    // 부탁이 이끄는 동안에는 부탁 밖의 말은 쉬어요(소리와 몸짓은 그대로). 밤 화면·기차·부모 메뉴의 말은 그대로 나와요
    const s0 = V.say, f0 = V.fr, mute = () => this.on && !W.paused && !document.body.classList.contains('ride') && !document.body.classList.contains('dark'); this.say0 = (t, q) => s0.call(V, t, q); V.say = (t, q) => mute() ? false : s0.call(V, t, q); V.fr = (f, t, q) => mute() ? false : f0.call(V, f, t, q);
    UI.init(this); this.bub = W.add(new Bub(this), W.P.yard); W.add(new Halo(this.bub), W.P.yard); for (const n of PICS.concat('soap', 'plate', 'chars/ba_puddle.webp', 'chars/ba_dryer.webp', 'tbrush', 'cup', 'sky_moon', 'sky_sun')) W.tex(n); this.warm();
    W.on('tap', (t, p) => this.touch(t, p.x, p.y)); W.on('down', (p, t) => { this.lastD = W.t; if (!t) this.touch(null, p.x, p.y); }); W.on('go', s => { if (this.on && !this.mine) { const j = ROOMS.indexOf(s.p.id); if (j >= 0 && (j !== this.i || this.ph !== 'ask')) this.goto(j); } });
    W.tapSide = p => false;   // 화면 끝을 톡해도 저절로 안 넘어가요. 방은 단추로
    // 문지르다 스친 손에 방이 넘어가 부탁이 끊기지 않게: 한 번 밀면 그쪽 단추가 통통, 3초 안에 같은 쪽으로 또 밀면(들고 화면 끝에 1초 있어도) 넘어가요
    const g0 = W.step; W.step = function (d, who) { if (!Ask.on || Ask.ph === 'ask' && W.t - Ask.swT < 3 && Ask.swD === d) { Ask.swT = -9; return g0.call(this, d, who); } Ask.swT = W.t; Ask.swD = d; UI.bump(d); if (!this.cam.to) this.cam.to = { a: this.cam.x, b: this.cam.x, t: 0, d: .3, wig: d }; return false; };
    if (!(Dir.askD && Dir.askD.s)) for (const f of W.friends) rinse(f);   // 부탁 놀이가 처음이면(옛 저장) 모두 깨끗하게: 진흙이 묻는 것은 주인공 하나라서 누구를 씻길지 바로 보여요
    this.thin(); this.on = true; this.goto(this.i, true); this.fT = 0; this.far(-1); if (this.pal2) set(this.pal2, W.P[ROOMS[this.i === 3 ? 0 : 3]].X(this.i === 3 ? 260 : 1120), 748);
  },
  // 방마다 놓여 있던 것을 부탁에 쓰는 것과 세간만 남기고 치워요(유주가 쌓아 만든 눈사람과 트리 장식은 그대로)
  thin() {
    const [Y, B, C, D] = ROOMS.map(r => W.P[r]), out = t => { if (t && !t.dead) { if (t.slot) t.leave(); W.remove(t); } }, T = Y.T;
    for (const t of W.things.slice()) if (t.kind === 'snow' && !t.up && !t.dn) { for (const q of Y.parts) if (q.host === t) q.host = null; out(t); } for (const q of Y.parts) if (!q.host) q.hide = q.fixed = true; Y.hid = Y.hid.filter(h => h.th);   // 외톨이 눈덩이와 떨어진 당근·모자, 눈 밑에 숨은 물건(자는 동물 친구는 그대로)
    if (T) { T.cloth = T.cloth.filter(c => { if (c.host && c.host !== T.line && c.host.isFriend) return true; out(c); return false; }); const b = T.parcel; if (b) { out(b); b.hide = true; if (b.sl) b.sl.off = true; } }
    for (const t of W.things.slice()) if (/^(Bomb|Shampoo|Wand|Squirt)$/.test(t.constructor.name) || t.toy && !t.isFriend || t.kind === 'food' && !t.cell || t === D.pils[1]) out(t);
    const c = B.cup; if (c.slot) c.leave(); if (c.ins) c.outof(); c.inW = null; c.hook = { x: c.home.x, y: c.home.y, rot: 0, z: 641 };   // 양치 컵은 놓으면 스르르 선반으로
    C.cells = C.cells.filter((c, i) => { if (c.my || c.fr && i % 2 === 0) return true; out(c.th); return false; });   // 냉장고는 반만, 벽 선반은 비워 둬요
  },
  later(s, fn) { const k = this.key; W.after(s, () => { if (k === this.key) fn(); }); },
  get kind() { return this.i === 0 && this.mode === 'gift' ? 'gift' : this.tale.k[this.i]; },
  get step() { const k = this.kind; return k === 'gift' ? STEPS[0] : KINDS[this.i][k]; },
  pic() { return this.ph === 'wake' ? 'sky_sun' : this.step.pic(this); },
  glow() { const f = this.star; return this.ph === 'wake' ? { x: f.s.cx, y: f.s.cy, r: wide(f) * 1.2, f } : this.step.glow(this); },
  camX(i = this.i) { const p = W.P[ROOMS[i]]; if (!i) return this.mode === 'gift' ? clamp(p.x + 640 - W.vw / 2, 0, p.w - W.vw) : p.x + p.w - W.vw; const c = [0, 640, 860, 560][i]; let b = null, d = 1e9; for (const s of W.stops()) if (s.p === p) { const e = Math.abs(s.x + W.vw / 2 - p.x - c); if (e < d) { d = e; b = s.x; } } return b; },

  // ---- 방 옮기기 ---- 화면이 먼저 가면 친구들이 옆에서 폴짝폴짝 들어와요
  // 하던 놀이를 정리해요. 꺼내 놓은 물건은 안 보이면 바로, 보이면 조금 있다가 스르르(now면 바로 스르르)
  leave(now) { const a = this, s = a.cur; a.cur = null; if (s && s.bye && a.i !== 1) s.bye(a); for (const b of a.props) if (!b.dead) { b.used = b.noHit = true; if (!W.seen(b.x, b.w)) W.remove(b); else { b.goT = W.t + (now ? 0 : 1.6); if (now) b.out(); a.old.push(b); } } a.props = []; a.set = []; },
  goto(i, now) {
    const a = this; if (a.ph === 'ask') { a.kn[a.i] = a.n; a.kt[a.i] = a.tA; } if (a.i === 1) { if (a.star) STEPS[1].bye(a); if (i !== 1 && a.got[1]) for (const f of a.team()) rinse(f); } a.leave(i === a.i); a.key++; a.mv.length = 0; a.i = i; a.ph = 'go'; a.t = 0; a.hey = -1; a.auto = false; a.jump = 0; a.n = 0; for (const b of a.food) if (!b.dead && (b.fl || !W.seen(b.x, 0))) W.remove(b); for (const f of W.friends) { f.lookAt = null; if (f.softUp) f.softUp = 0; }
    if (i === 0) { const m = Xmas.on && Xmas.left > 0 ? 'gift' : 'mud'; if (m !== a.mode) a.kn[0] = a.kt[0] = 0; a.mode = m; }
    if (a.got[i] && a.kind !== 'gift') { a.tale.k[i] = a.rare(AGAIN[i].filter(k => k !== a.tale.k[i]), i); a.kn[i] = a.kt[i] = 0; a.warm(); }   // 다 한 방에 다시 오면 다른 놀이
    const st = a.cur = a.step; a.n = st.from || 0; if (st.pre) st.pre(a); W.hourTo = st.hour || HOURS[a.tale.o.indexOf(i)]; if (W.focus) W.zoom(0, 0, 1, false); const x = a.camX(), d = x - W.cam.x; a.dir = d < -20 ? -1 : 1; a.cam = x;
    for (const f of a.team()) f.plc = false; if (now) { W.cam.x = x; W.cam.to = null; W.view = W.calcView(); a.placeAll(true); if (a.step.early) a.step.early(a); Music.want(W.here().def.music || ROOMS[i]); return; }
    if (Math.abs(d) > 4) { W.camTo(x, 1050); S.play('whoosh', { v: .22, p: 1.1 }); a.mine = true; W.emit('go', { x, p: W.P[ROOMS[i]] }, a.dir); a.mine = false; } a.fT = 0; a.far(0); if (a.step.early) a.step.early(a); if (W.glass && W.glass.dirty) { W.glass.drips.length = 0; W.glass.dry(); }
  },
  team() { return [this.star, this.yuju, this.pal].filter(f => f && !f.dead); },
  crew() { const s = this.step.spots(this); return this.team().filter(f => f !== this.pal || s.pal); },   // 이 방에 자리가 있는 친구(욕실에서는 구경 친구가 빠져요)
  spot(f) { const s = this.step.spots(this); return f === this.star ? s.star : f === this.yuju ? s.yuju : s.pal; },
  seat(f, q) { return q[2] === undefined ? null : W.P.kit.seats[q[2]]; },
  sit(f, s) { if (s.in && s.in !== f) { const o = s.in; o.leave(); if (!W.seen(o.x, 200)) set(o, W.P.bed.X(700), 750); } f.put(s); },
  placeAll(now) {
    const T = this.crew(); if (!now && T.every(f => f.plc)) return;
    const p = W.P[ROOMS[this.i]], end = !W.cam.to; T.forEach(f => {
      if (f.plc || f.held || f.ptr) return; const q = this.spot(f), X = p.X(q[0]), s = this.seat(f, q), see = W.seen(f.s.cx, f.w * .6), hid = !W.seen(X, f.w * .5 + 30);
      if (now || !see && hid) { if (!set(f, X, q[1])) return; if (s) this.sit(f, s); f.plc = true; return; }
      if (!end) { if (!see && Math.abs(W.cam.x - this.cam) < 420) this.enter(f, q, s); return; }
      if (see || Math.abs(f.s.cx - X) < 700) { f.plc = true; if (s && f.slot === s) return; if (Math.abs(f.s.cx - X) > 60 || f.slot || f.mode === 'sleep') this.move(f, X, q[1], () => this.arrive(f, s)); } else this.enter(f, q, s);
    });
  },
  // 화면 가장자리에서 들어오기
  side(f, q) { return this.i === 2 ? q[0] < 500 : f === this.star ? this.dir > 0 : W.P[ROOMS[this.i]].X(q[0]) < this.cam + W.vw / 2; },   // 왼쪽 문이면 참. 식탁에는 모두 오른쪽에서 와요(서로 엇갈려 막히지 않게)
  enter(f, q, s) { const p = W.P[ROOMS[this.i]], L = this.side(f, q); let k = 0; for (const o of this.crew()) if (o !== f) { const e = this.spot(o); if (this.side(o, e) === L && (e[0] - q[0]) * (L ? 1 : -1) > 0) k++; } const x = L ? this.cam - f.w * .5 - 30 : this.cam + W.vw + f.w * .5 + 30; if (!set(f, clamp(x, 60, W.len - 60), q[1])) return; f.plc = true; this.move(f, p.X(q[0]), q[1], () => this.arrive(f, s), k * .32); },
  arrive(f, s) { if (s && f.mode === 'free' && !f.slot && !f.held) { if (s.in && s.in !== f) s.in.launch(300, -700); W.P.kit.def.jump(f, s); } else f.s.squash(-160); },
  // 폴짝폴짝 가기
  move(f, x, lane, then, wait = 0) { this.stop(f); if (f.slot) { f.launch(clamp(x - f.s.cx, -500, 500), -820); f.neat = true; f.thrown = false; } if (f.mode === 'sleep') f.wake(true); this.mv.push({ f, x, lane, then, w: wait, t: 0 }); },
  // 이제 s에 들어갈 수 있나. 뛰는 사이에 딴 친구나 트램펄린이 붙잡았으면 한 번은 다시 뛰어 보고, 또 그러면 떼어 내서 넣어요(코알라처럼 매달리기 좋아하는 친구가 제자리를 맴돌지 않게)
  clear(f, s) { if (f.slot === s || f.held || f.glass || f.mode === 'held') return false; if (f.slot) { if (++this.miss < 2) return false; f.leave(); } return f.mode === 'free'; },
  // 주인공을 붙들고 있는 것(비눗방울, 업힌 친구, 의자·옷장·기차, 하던 재주)에서 떼어 내요
  loose(f) { if (f.inBub) f.inBub.pop(); for (const k of ['ride', 'pw']) if (f.has(k)) f.uneffect(k); if (f.pw && f.pw.a) f.pw.a.t = 1e9; if (f.slot) f.leave(); f.thrown = false; },
  // s로 뛰어들 준비. 세 번 뛰어도 못 들어가면 (x, y)에 바로 넣어요(이야기가 멈추지 않게). 아직 뛸 수 없으면 거짓
  ready(f, s, x, y, gap) {
    if (this.jump > W.t || f.held || f.glass) return false; this.jump = W.t + gap; this.stop(f); this.loose(f); if (!s.many && s.in && s.in !== f) s.in.launch(500, -900);
    if (++this.tryN > 3) { this.tryN = 0; if (f.mode === 'sleep') f.wake(true); f.mode = 'free'; f.s.set(x, y, 0); f.s.setV(0, 0); f.syncXY(); f.put(s); FX.poof(x, y, 1.2); } return true;
  },
  stop(f) { const i = this.mv.findIndex(m => m.f === f); if (i >= 0) this.mv.splice(i, 1); },
  moves(dt) {
    for (let i = this.mv.length - 1; i >= 0; i--) {
      const m = this.mv[i], f = m.f; if (f.dead || f.held || f.ptr && f.mode === 'held') { this.mv.splice(i, 1); continue; } if (f.glass || (m.w -= dt) > 0) continue; m.t += dt; f.pass = W.t + .15;   // 제자리로 가는 동안은 다른 친구와 부딪혀 막히지 않고 지나가요
      f.act = null; f.lane += clamp(m.lane - f.lane, -340 * dt, 340 * dt); const d = m.x - f.s.cx;
      if (Math.abs(d) < 34 && !f.air || m.t > 7) { this.mv.splice(i, 1); f.lane = m.lane; if (m.t > 7 && Math.abs(d) > 80 && !W.seen(f.s.cx, f.w)) set(f, m.x, m.lane); if (m.then) m.then(); continue; }
      // 한 번에 250까지, 딱 그만큼만 뛰어요(지나쳤다가 되돌아오며 왔다 갔다 하지 않게)
      m.c = (m.c || 0) - dt; if (m.fly && !f.air && m.c < .06) { m.fly = 0; f.s.setV(0, 0); } if (f.mode === 'free' && !f.air && m.c <= 0 && !(f.down2 > W.t)) { const D = clamp(d, -250, 250), T = .30 + Math.abs(D) * .0004; f.s.squash(-200); f.s.setV(D / T, -G * T * .5); f.s.want = 0; m.c = T + .07; m.fly = 1; S.play('hop', { x: f.x, v: (.10 + .08 * f.c.wt) * (f === this.star ? 1 : .5), p: 1.3 / Math.sqrt(f.c.wt + .3), rnd: .08, gap: .05 }); }
    }
  },

  // ---- 손길 ----
  // 지금 부탁에 쓰는 도구인지(톡하면 도구의 원래 장난 대신 부탁을 해요)
  uses(t) { return this.on && this.i === 1 && this.ph === 'ask' && this.sub > 0 && t === STEPS[1].tool(this); },
  touch(t, x, y) {
    if (this.i === 1 && t && t.wk && [W.P.bath.dryer, W.P.bath.brush, W.P.bath.cup].includes(t)) t.wk.n = 0;   // 여러 번 톡해도 장난치러 깨어나지 않게
    if (!this.on || t === this.bub) return; if (this.ph === 'wake') { if (t === this.star) this.wake(); return; } if (this.ph !== 'ask' || this.step.own && t && this.step.own(t)) return; // 주인공 앞에 장난감이나 다른 친구가 겹쳐 있어도 주인공 자리를 누른 것이면 돼요
    if (t === this.star || this.step.at(this, x, y, t) || this.star.hit(x, y) !== false) this.act(t && (t === this.gift || this.kind === 'sleep' && t && inBed(this)) ? 'own' : 'tap', t, x, y);
  },
  touched() { this.tp = 0; },
  act(by, t, x, y) {
    if (!this.on) return; if (this.ph === 'wake') { this.wake(); return; } if (this.ph !== 'ask' || this.star.glass) return; if (by !== 'own' && W.t - (this.aT || -9) < this.step.gap) return; const n = this.n; if (by === 'own' && this.gift && t === this.gift) { this.prog(); return; }
    // 주인공을 든 채 다른 손으로 풍선을 톡하면 손에서 폴짝. 든 손이 3초 넘게 가만히 있으면 스스로 할 때도
    if (this.star.held && (by === 'bub' || by === 'auto') && !(this.i === 0 && this.mode === 'gift')) for (const p of [...W.ptr.values()]) if (p.thing === this.star && (by === 'bub' || p.rest > 3)) W.up(p.id, true);
    if (this.star.inBub) { this.star.inBub.pop(); this.star.thrown = false; this.aT = W.t; this.prog(by === 'auto'); return; }   // 비눗방울 속에 떠 있으면 먼저 퐁
    if (this.step.act(this, by, t, x, y)) { this.aT = W.t; if (by !== 'auto') { this.prog(); this.auto = false; } else if (this.n !== n) this.prog(true); }
  },
  prog(auto) { this.tp = 0; if (!auto) this.pn = (this.pn || 0) + 1; FX.sparkle(this.star.s.cx, topOf(this.star), 4, 50); },
  // 문지르기: 220 만큼 문지르면 한 번
  rubs() {
    const f = this.star; if (this.ph !== 'ask') return; for (const p of W.ptr.values()) { const t = p.thing; if (!(t && (t === f && p.rub || t.kind === 'tool' || this.i === 3 && !t.held || this.step.rubAt)) && !(p.mode === 'empty' || p.mode === 'surf' || p.mode === 'swipe')) continue; if (Math.abs(p.x - f.s.cx) > f.w * .75 || Math.abs(p.y - f.s.cy) > f.h * .7) { if (!(this.kind === 'mud' && p.mode === 'surf') && !(this.step.rubAt && this.step.rubAt(this, p.x, p.y))) continue; } p.ak = (p.ak || 0) + Math.hypot(p.dx, p.dy); if (p.ak > 220) { p.ak = 0; this.act(this.kind === 'sleep' && inBed(this) ? 'own' : 'rub', f, p.x, p.y); } }
  },

  // ---- 말 ---- 1분에 여덟 줄까지. 하던 말은 끊지 않고 이어서
  // k 1 부탁의 첫 말(꼭), 2 칭찬(여유가 있을 때), 없으면 되풀이하는 말
  tell(L, k) { if (k === 2 && this.count() > 4) return; if (k) this.sayQ = { L, t: W.t, k }; else if (!V.now && this.count() < 6) this.speak(L); },
  count() { while (this.spoke.length && W.t - this.spoke[0] > 60) this.spoke.shift(); return this.spoke.length; },
  speak(L) { if (this.say0(L, { pri: 2, again: 0, gap: 0 })) { this.spoke.push(W.t); this.lastSay = W.t; return true; } return false; },
  talk() { const q = this.sayQ; if (q) { if (V.now && !V.now.f) { if (W.t - q.t > 5) this.sayQ = null; return; } if (this.count() < 8 && !this.speak(q.L) && !S.awake && this.ph !== 'joy') return; this.sayQ = null; return; }
    // 욕조나 침대에 들어가면 이제 할 일을 바로 말해 줘요
    const in1 = this.ph === 'ask' && (this.i === 1 && this.sub === 0 && this.star.slot === W.P.bath.tub || this.kind === 'sleep') && !!this.star.slot; if (in1 && this.in2 !== this.key && !V.now && this.star.slot && this.n && W.t - this.lastSay > 2.2) { this.in2 = this.key; if (this.count() < 6) { this.speak(this.i === 1 ? ['쓱쓱 문질러요!'] : ['토닥토닥 해 줘요!']); return; } } if (this.ph === 'ask' && !V.now && W.t - Math.max(this.lastSay, V.lastEnd >= 0 ? this.lastSay : -9) > 9.5) this.tell(this.step.more(this)); else if (this.ph === 'wake' && W.t - this.lastSay > 9) this.tell(['톡 눌러서 깨워 줘요!']); },

  // ---- 매 장면 ----
  update(dt) {
    if (!this.live) return; const on = !Dir.nap && !W.paused; if (on !== this.on) { this.on = on; if (on) this.again(); else { this.key++; this.sayQ = null; } } UI.show(this); if (!on) return;
    if (!this.star || this.star.dead) { const f = this.pal && !this.pal.dead ? this.pal : W.friends.find(f => f !== this.yuju); if (!f) return; this.star = f; this.pal = W.friends.find(o => o !== f && o !== this.yuju && o !== this.pal2) || null; this.goto(this.i); }
    for (const f of W.friends) { f.tNext = 9; if (f.pausedMind && !f.burP) f.pausedMind = false; } this.t += dt; this.moves(dt); this.rubs(); this.talk(); this.far(dt); this.trim(dt);
    const f = this.star; if (this.ph === 'go') { this.placeAll(); if (this.step.go) this.step.go(this); if (!W.cam.to && this.t > .1) this.begin(); return; }
    if (this.ph === 'ask') {
      this.tA += dt; this.tp += dt; this.guard(dt); if (this.ph !== 'ask') return; this.placeAll(); const s = this.step; s.tick(this, dt); if (this.n >= s.need(this)) { this.done(); return; }
      // 25초가 지나고 손도 멈췄으면 친구가 스스로 해 보여요
      if (this.tA > 25 && this.tp > 4 || this.auto) { if (!this.auto) { this.auto = true; this.uT = 0; } if ((this.uT -= dt) < 0) { this.uT = 1.25; this.act('auto'); } }
    } else if (this.ph === 'wake') { this.tp += dt; if (this.t > 8) this.wake(); }
  },
  begin() { if (this.step !== STEPS[2]) { for (const b of this.food) if (!b.dead) W.remove(b); this.food.length = 0; } this.ph = 'ask'; this.t = this.tp = this.miss = this.tryN = this.offT = 0; this.pn = 0; const s = this.step; if (s.start) s.start(this); this.n = Math.max(s.from || 0, Math.min(this.kn[this.i], s.need(this) - 1)); this.tA = Math.min(this.kt[this.i], 20); this.tell(s.lines(this), 1); S.play('bubpop', { x: this.star.x, v: .4 }); },
  // 자리를 벗어난 주인공은 돌아오고(멀리 던져졌으면 화면 가장자리에서 바로 들어와요), 화면도 제자리로. 유주가 친구를 들고 옆방에 갔으면 그 방 부탁으로
  guard(dt) {
    const f = this.star, h = ROOMS.indexOf(W.here().id); if (!W.cam.to && !W.busy(1)) { if (h !== this.i) { this.goto(h); return; } if (Math.abs(W.cam.x - this.cam) > 3) W.camTo(this.cam, 500); } // 멀리 날아가 안 보이는 주인공(나뭇잎을 타고 둥실둥실, 옆방 트램펄린)은 1초 뒤 화면 가장자리에서 바로 들어와요
    if (!f.held && !f.ptr && !f.glass && !W.cam.to && this.jump < W.t && (!W.seen(f.s.cx, f.w * .6) || f.s.cy < -90) && !(f.air < 1 && this.mv.some(m => m.f === f))) { if ((this.offT += dt) > 1.2) { this.offT = 0; const q = this.spot(f); this.stop(f); this.loose(f); this.enter(f, q, this.seat(f, q)); } } else this.offT = 0;
    if ((this.gT = (this.gT || 0) - dt) > 0) return; this.gT = .5;
    for (const o of this.crew()) { if (o.held || o.ptr || o.glass || o.mode === 'held' || W.idle < 1 || this.mv.some(m => m.f === o) || !(o.plc) || this.jump > W.t || o.mvK === this.key && o.mvN > 2 || W.t - (o.tchT || -99) < (o === f ? 2.5 : 9) || o !== f && o.slot && o.slot !== W.P.kit.seats[1]) continue; const q = this.spot(o), X = W.P[ROOMS[this.i]].X(q[0]), s = this.seat(o, q); if (o === f && this.step.stay && this.step.stay(this, o) || o === f && this.kind === 'mud' && o.slot === W.P.yard.mudS || o === f && this.i === 1 && (this.hold > W.t || o.slot === (this.sub > 1 ? W.P.bath.sinkSlot : this.sub < 1 ? W.P.bath.tub : 0)) || o === f && this.kind === 'sleep' && inBed(this)) continue; if (s ? o.slot === s : !o.slot && Math.abs(o.s.cx - X) < 120) { if (o.mode === 'sleep') o.wake(); continue; } if (!s && !W.seen(o.s.cx, o.w * .6) && Math.abs(o.s.cx - X) > 700 && !o.slot) { o.plc = false; continue; } if (!(o.air && o.air > .1)) { if (o.mvK !== this.key) { o.mvK = this.key; o.mvN = 0; } o.mvN++; this.move(o, X, q[1], () => this.arrive(o, s)); } }
  },
  // 넷째 친구는 안 보이는 방에서 조용히 쉬어요
  far(dt) { if ((this.fT = (this.fT || 0) - dt) > 0) return; this.fT = 1; const j = this.i === 3 ? 0 : 3; for (const f of W.friends) if (f !== this.star && f !== this.yuju && f !== this.pal && !f.held && !f.ptr && !f.glass && !W.seen(f.s.cx, f.w * .6)) { const x = W.P[ROOMS[j]].X(j ? 1120 : 260); if (Math.abs(f.s.cx - x) > 300 && !W.seen(x, 200)) set(f, x, 748); }
    const o = this.pal; if (o && !o.dead && this.on && !this.crew().includes(o) && !o.held && !o.ptr && !o.glass) { const q = STEPS[2].spots(this).pal, x = W.P.kit.X(q[0]); if ((dt < 0 || !W.seen(o.s.cx, o.w * .6)) && Math.abs(o.s.cx - x) > 60 && !W.seen(x, 200)) set(o, x, q[1]); } },
  // 밤 화면·기차·부모 메뉴에서 돌아오면 하던 부탁부터. 막 끝낸 참이었으면 다음 부탁부터
  again() { const a = this; a.got = a.got.map(v => v ? 1 : 0); if (!a.star || a.star.dead) return; if (a.got.every(v => v)) { if (!a.frOn && !(a.coming && !a.coming.dead)) { a.round++; a.fresh(a.choose(Dir)); } a.ph = 'party'; a.t = 0; a.key++; a.later(.8, () => a.swap()); return; } a.goto(a.got[a.i] ? a.after(a.i, a.got) : a.i); },

  // ---- 끝! 크게 기뻐하기 ----
  done() {
    const a = this, f = a.star, s = a.step, i = a.i, first = !a.got[i]; a.kn[i] = a.kt[i] = 0; a.ph = 'joy'; a.t = 0; a.key++; const L = s.end && s.end(a) || PRAISE, quiet = a.kind === 'sleep', c = a.got.filter(v => v).length; a.hist = a.hist.concat(i + a.kind).slice(-16); a.tell(L, 2); a.cheer(quiet); const h = topOf(f); if (first) { a.got[i] = 2; UI.fly(f.s.cx, h, c, () => { if (a.got[i]) a.got[i] = 1; S.play('ding', { v: .5, p: 1 + c * .12 }); S.play('sparkle', { v: .5 }); UI.k = -1; }); } else S.play('sparkle', { v: .5 });
    a.last = a.last.filter(id => id !== f.id).concat(f.id); const g = [...a.got]; g[i] = 1; const j = a.after(i, g); a.nx = j; if (j >= 0) a.hey = i + Math.sign(j - i);
    if (quiet) { a.later(1.6, () => a.night()); return; } a.later(s.wait || (i === 1 ? 2.7 : i ? 2.1 : a.mode === 'gift' ? 2.4 : 1.6), () => { if ((a.kind === 'mud' || a.kind === 'gift') && j === 1 && ['full', 'wash'].includes(a.tale.k[1])) a.muddy(); else a.next(); });
  },
  cheer(q) { const f = this.star, y = topOf(f); S.play('tada', { x: f.x, v: q ? .16 : .42 }); FX.hearts(f.s.cx, y, q ? 5 : 9); FX.stars(f.s.cx, y, q ? 6 : 14); if (!q) { FX.confetti(f.s.cx, y, 26, { sp: 520 }); FX.ring(f.s.cx, f.s.cy, 300, [1, .93, .6], .5, .8); } for (const o of this.crew()) if (o.mode !== 'sleep' && !o.held) { let n = 0; const g = () => { if (n++ > 2 || o.mode === 'sleep' || o.mode === 'held') return; if (o.slot) o.s.squash(-300); else if (!o.air) o.hop(0, 1.25); W.after(.5, g, o); }; W.after(o === f ? .1 : rnd(.2, .5), () => { o.laugh(true); if (!(q && o !== f)) g(); }, o); } },
  next() { if (this.nx < 0) this.party(); else this.goto(this.nx); },
  // 선물을 열고 나면: 신이 나서 진흙 웅덩이로 폴짝! 그래서 목욕하러 가요
  muddy() {
    const a = this, f = a.star, p = W.P.yard; a.ph = 'joy'; const out = () => { if (f.slot === p.mudS) { f.launch(560, -860, 1); f.neat = true; f.thrown = false; } a.later(1.0, () => a.next()); }, dirty = () => { Dir.t.grime(f, 26); a.tell(['어머나, 진흙투성이가 됐어요! 목욕하러 가요!'], 1); };
    if (f.slot === p.mudS) { dirty(); a.later(1.4, out); return; } a.cam = p.x + p.w - W.vw; W.camTo(a.cam, 900); a.move(f, p.X(1050), 774, () => { STEPS[0].dive(a, f, p); a.later(1.5, () => { dirty(); for (const o of [a.yuju, a.pal]) if (o) o.laugh(true); a.later(1.5, out); }); }); a.later(8, () => { dirty(); a.next(); });
  },
  // 잠들면 밤이 되고, 별이 흐르다가, 아침이 와요
  night() { const a = this, p = W.P.bed; a.ph = 'night'; a.t = 0; W.hourTo = 21; Music.want('sleep'); a.later(.9, () => { if (p.lampOn) p.def.click(p, true); }); a.later(2.2, () => a.tell(['밤이 됐어요! 별이 반짝반짝'], 2)); a.later(6.4, () => { W.hourTo = 8.8; if (!p.lampOn) p.def.click(p, true); p.dl.go(0); p.dr.go(0); S.play('birds', { v: .5 }); Music.want('bed'); }); a.later(8, () => { a.ph = 'wake'; a.t = a.tp = 0; a.tell(['아침이 됐어요! 톡 눌러서 깨워 줘요!'], 1); }); },
  wake() { const a = this, f = a.star; if (a.ph !== 'wake') return; a.ph = 'joy'; a.key++; if (f.mode === 'sleep') f.wake(true); S.play('ah', { x: f.x, v: .3, p: f.low }); FX.stars(f.s.cx, topOf(f), 9); a.tell(['좋은 아침!'], 2); a.later(.5, () => { f.laugh(true); f.s.squash(-420); }); a.later(1.7, () => a.next()); },
  // 별 네 개! 불꽃과 색종이, 다 같이 폴짝. 그리고 새 주인공과 새 이야기가 시작돼요
  party() {
    const a = this, f = a.star; a.ph = 'party'; a.t = 0; a.hey = -1; a.tell(['다 같이 짝짝짝!'], 1); S.play('crowd', { v: .4 }); if (f.slot) { const p = W.P[ROOMS[a.i]]; f.launch((p.X(640) - f.s.cx) / .9, -980); f.neat = true; f.thrown = false; f.lane = 768; } a.later(.7, () => a.cheer());
    for (let i = 0; i < 6; i++) a.later(.3 + i * .45, () => { const x = W.cam.x + rnd(180, W.vw - 180), y = rnd(170, 380), c = pick([[1, .45, .6], [.4, .8, 1], [1, .85, .3], [.6, .95, .5]]); FX.burst(K.star, x, y, 20, { sp: 480, s: 28, s1: 6, g: 300, dr: 1.6, life: 1.1, c, z: 2 }); FX.ring(x, y, 280, c, .5, .8); FX.confetti(x, y, 14, { sp: 420 }); S.play('firework', { x, v: .3, p: rnd(.95, 1.2) }); });
    const id = a.choose(Dir); a.round++; a.fresh(id); a.later(4.2, () => a.swap());
  },
  // 새 주인공을 안 보이는 곳에 미리 데려다 놓아요. 마을에는 늘 넷까지라, 안 보이는 넷째 친구가 먼저 집에 가요
  async fresh(id) {
    const a = this, k = ++a.frN, f = W.friends.find(f => f.id === id); a.coming = f && f !== a.star ? f : null; if (f) return; const o = a.pal2; if (o && !o.dead) { if (o.held || o.ptr || W.seen(o.s.cx, o.w)) { a.coming = o; return; } a.bye(o); a.pal2 = null; }   // 눈앞에 있으면 그 친구가 다음 주인공
    a.frOn = true; a.mk = id; try { const g = await Friend.make(id, W.P.yard.X(470), 752), late = k !== a.frN; if (late && (a.pal2 || W.friends.length > 3 || W.friends.some(f => f.id === id))) { g.free(); return; } set(g, [W.P.yard.X(470), W.P.bed.X(600), W.P.bath.X(700)].find(x => !W.seen(x, 300)), 752); W.add(g); g.tNext = 9; Dir.met[id] = (Dir.met[id] || 0) + 1; if (late) a.pal2 = g; else a.coming = g; } catch (e) { console.warn('새 주인공이 못 옴', id, e); } finally { if (k === a.frN) a.frOn = false; }
  },
  // 친구가 집에 가요. 간 친구의 큰 그림은 넷까지만 남겨 둬요(오래 놀아도 그림 기억이 계속 늘지 않게)
  bye(f) { this.stop(f); W.remove(f); const L = this.outs = this.outs.filter(id => id !== f.id).concat(f.id); while (L.length > 4) { const id = L.shift(); if (!(this.frOn && this.mk === id) && !W.friends.some(o => o.id === id)) freeSheet('world/fr/' + id + '.webp'); } },
  // 새 주인공으로 바꾸기. 아직 오는 중이면 조금 기다려요(8초까지)
  swap() { const a = this; if (a.frOn && a.t < 8) { a.later(.3, () => a.swap()); return; } a.frN++; a.frOn = false; a.got = [0, 0, 0, 0]; a.kn = [0, 0, 0, 0]; a.kt = [0, 0, 0, 0]; const o = a.star, n = a.coming && !a.coming.dead ? a.coming : a.pal2 && !a.pal2.dead ? a.pal2 : a.pal && !a.pal.dead ? a.pal : o; if (n !== o) { a.star = n; const L = [o, a.pal, a.pal2].filter(f => f && f !== n && !f.dead); a.pal = L[0] || null; a.pal2 = L[1] || null; } a.coming = null; a.leave(); const w = a.i; a.newTale(w); a.warm(); const i = a.i; a.i = w; a.goto(i); },
  // 마을에는 넷까지: 이야기에 없는 친구는 안 보일 때 집에 가요. 눈앞에 있으면 가까운 화면 끝으로 폴짝폴짝
  trim(dt) {
    if (this.old.length) this.old = this.old.filter(b => { if (b.dead) return false; if (!W.seen(b.x, b.w)) { W.remove(b); return false; } if (b.so && W.t > b.goT) b.out(); return true; });
    if ((this.trT = (this.trT || 0) - dt) > 0) return; this.trT = .7; const on = [this.star, this.yuju, this.pal, this.pal2, this.coming];
    for (const f of W.friends.slice()) if (!on.includes(f) && !f.held && !f.ptr && !f.glass) { if (!W.seen(f.s.cx, f.w * .6)) this.bye(f); else if (!W.cam.to && !this.mv.some(m => m.f === f)) { const l = W.cam.x - f.w - 40, r = W.cam.x + W.vw + f.w + 40, L = l > 60 && (f.s.cx < W.cam.x + W.vw / 2 || r > W.len - 60); this.loose(f); this.move(f, L ? l : r, 752); } }
  },
  // 방 단추. 별 네 개를 다 모아 축하하러 가는 동안과 잠든 밤에는 쉬어요(끝이 끊기지 않게)
  free() { return this.on && this.ph !== 'party' && this.ph !== 'night' && !this.got.every(v => v); },
  // d쪽 단추로 갈 방. 통통 뛰며 다음 놀이를 알려 주는 쪽은 그 방으로 바로 가요
  door(d) { return this.hey >= 0 && this.hey === this.i + d && this.nx >= 0 ? this.nx : this.i + d; },
  press(d) { const a = this; W.idle = 0; if (!a.free()) return; const j = a.door(d); if (!STEPS[j]) return; S.play('pop', { v: .5, p: 1.1 }); for (const id of [...W.ptr.keys()]) W.up(id, true); if (a.star.mode === 'sleep') a.star.wake(true); a.goto(j); },
  home() { W.camTo(this.camX(), 700); if (this.on && this.ph === 'ask' && ROOMS.indexOf(W.here().id) !== this.i) this.goto(this.i); },
  // 기차에서 만난 친구는 다음 주인공으로 나와요(마을이 붐비지 않게 지금은 안 내려요)
  arrived(ids) { const L = (ids || []).filter(id => id !== 'yuju' && CAST[id] && !this.team().some(f => f.id === id)); this.last = this.last.filter(id => !L.includes(id)); for (const id of L) Dir.fond[id] = Math.max(2, (Dir.fond[id] || 0) + 2); },
  STEPS, ROOMS, UI,
};
Dir.A = Ask;   // 연출이 부탁 놀이를 알게(서로 불러오면 켜는 차례가 꼬여서 여기서 넣어 줘요)

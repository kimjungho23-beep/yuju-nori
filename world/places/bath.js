// 욕실: 유주가 가장 좋아하는 목욕. 순서도 정답도 없고, 만지는 것마다 물과 거품이 대답해요.
//  왼쪽(첫 화면에 보이는 곳): 욕조, 수도꼭지, 샤워기, 스펀지, 입욕제, 수건 / 오른쪽: 세면대(양치), 거울, 아기 변기
import { W, Thing, Prop, Item, clamp, lerp, rnd, pick, chance, smooth, G } from '../core/world.js';
import { FX, K } from '../core/fx.js';
import { S } from '../core/sound.js';
import { V, J } from '../core/voice.js';
import { Glass } from '../core/glass.js';
import { Water } from '../core/water.js';
import { col } from '../core/gl.js';
import { roomInit, roomUpdate, roomBack, wallEdge, lampLight, FLOOR } from './room.js';
import { Tool, Sponge, Shampoo, Shower, Dryer, Towel, Wand, Duck, Squirt, Bomb, Lump, Brush, Foamy, drop, bare, scrub, moveSuds, silt } from '../items.js';
import { snack, mouthOf } from '../foods.js';
import { warm, heat } from '../effects.js';
import { WIN } from '../yard_snow.js';
import { paintTex } from '../parcel.js';
import { Cam } from '../cam.js';

const TX = 420, TW = 720, TH = 271, TY = 716, T0 = TY - TH, LIP = T0 + 27, RIM = T0 + 55, IN = 655;   // 욕조 자리
const SX = 938, SY = 706, CX = 1164;                                                                  // 세면대, 변기 자리
// 물에 빠진 음식이 풀리는 모습: [한 조각이 녹는 초, 물색, 진하기]. 색이 null이면 음식 제 색(섞인 음식)이나 무지개
const SOAK = { pepper: [.9, [1, .18, .10], 1], cone: [.8, [1, .95, .84], 1], goguma: [1, [1, .76, .22], .7], cake: [.8, [1, .78, .86], .8], cookie: [1, [.66, .42, .24], .8], cotton: [.17, [1, .60, .82], 1], honey: [.9, [1, .66, .08], 1], star: [1.1, [1, .90, .38], .8], lolly: [1.4, null, 0], jelly: [1, [.95, .20, .32], .9], popcorn: [1.5, [1, .93, .66], .3], melon: [1.2, [1, .42, .50], .7], milk: [.8, [1, 1, .98], 1.4], corn: [1.5, [1, .85, .35], .3], rice: [1.1, [.98, .98, .94], .8], tteok: [1, [.99, .95, .95], .15], cheese: [.8, [1, .82, .26], .8], mix: [1, null, .8] }, MUD = [.78, .60, .38], KEEP = 'cake jelly cotton lolly popcorn melon corn honey milk'.split(' '), P1 = {}, GOLD = [1, .82, .45];
// 물에 가라앉는 것(컵은 물이 차면 꼬르륵), 물에 색이 조금 풀리는 장식
const SINK = /magnif|flashl|piano|trumpet|xm_bell|cup|clink|tbrush/, STAIN = [[/xm_cane/, [1, .42, .52]], [/xm_cook/, [.72, .46, .24]], [/sn_nose/, [1, .60, .20]]];
// 물든 색을 친구가 말해요(녹음된 말). 거의 하얀 물이면 말하지 않아요
const DYED = c => { const [r, g, b] = c, M = Math.max(r, g, b), m = Math.min(r, g, b), s = M ? (M - m) / M : 0; if (s < .2) return null; const h = ((M === r ? (g - b) / (M - m) : M === g ? 2 + (b - r) / (M - m) : 4 + (r - g) / (M - m)) * 60 + 360) % 360; return h < 45 && M < .78 ? '나도 갈색이 됐어!' : h < 14 || h > 345 ? s < .6 ? '나도 분홍색이 됐어!' : '나도 빨개졌어!' : h < 40 ? '나도 주황색이 됐어!' : h < 70 ? '나도 노래졌어!' : h < 170 ? '나도 초록색이 됐어!' : h < 252 ? '나도 파래졌어!' : h < 300 ? '나도 보라색이 됐어!' : '나도 분홍색이 됐어!'; };
const hue = h => [0, 8, 4].map(n => { const k = (n + h * 12) % 12; return .56 - .44 * Math.max(-1, Math.min(k - 3, 9 - k, 1)); });
const BASE = [.68, .90, 1], PM = {}, half = y => { if (y < RIM - 2) return 302; const u = clamp((y - RIM) / (IN - RIM), 0, 1); return 331 - 67 * u * u * (.4 + .6 * u); };

// 욕조 앞발: 그림 속 노란 공을 지우고, 몸통 밑에 반쯤 들어간 납작한 발로 다시 그려요(뒷발과 같은 꼴). 몸통에서 공에 가렸던 자리는 옆 살을 떠다 메워요
const feet = n => paintTex(`world/art/${n}.webp`, (g, w, h, im) => {
  const cv = f => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); return c; }, on = (q, c) => { q.fillStyle = '#000'; q.beginPath(); c(q); q.fill(); }, ball = (q, r = 86) => q.ellipse(254, 452, r, r - 1, 0, 0, 7), side = q => { q.moveTo(120, 300); q.lineTo(120, 358); q.quadraticCurveTo(146, 394, 178, 412); q.bezierCurveTo(222, 437, 276, 449, 342, 450); q.lineTo(400, 451); q.lineTo(400, 300); }, half = f => { f(g); g.save(); g.translate(w - 1, 0); g.scale(-1, 1); f(g); g.restore(); };
  // 메울 살: 가운데에서 떠 와서 둘레를 흐리게, 바닥 선을 따라 옅은 그늘
  const mask = cv(q => { const o = q.createRadialGradient(254, 440, 104, 254, 440, 168); o.addColorStop(0, '#000'); o.addColorStop(1, 'rgba(0,0,0,0)'); q.beginPath(); side(q); q.clip(); q.fillStyle = o; q.fillRect(0, 0, w, h); }), skin = cv(q => { q.drawImage(im, 470, 260, 300, 190, 110, 260, 300, 190); q.globalCompositeOperation = 'source-atop'; q.filter = 'blur(9px)'; q.strokeStyle = 'rgba(70,120,165,.55)'; q.lineWidth = 22; q.beginPath(); q.moveTo(120, 366); q.quadraticCurveTo(146, 402, 178, 420); q.bezierCurveTo(222, 445, 276, 456, 342, 456); q.lineTo(420, 456); q.stroke(); q.filter = 'none'; q.globalCompositeOperation = 'destination-in'; q.drawImage(mask, 0, 0); });
  const foot = cv(q => { q.save(); q.beginPath(); ball(q); q.clip(); q.drawImage(im, 0, 0); q.restore(); }), F = cv(q => { q.drawImage(foot, 168, 367, 172, 170, 254 - 76, 390, 152, 147); q.globalCompositeOperation = 'source-atop'; const o = q.createLinearGradient(0, 424, 0, 482); o.addColorStop(0, 'rgba(150,72,0,.62)'); o.addColorStop(1, 'rgba(150,72,0,0)'); q.fillStyle = o; q.fillRect(0, 0, w, h); q.globalCompositeOperation = 'destination-out'; on(q, side); });
  g.drawImage(im, 0, 0); g.globalCompositeOperation = 'destination-out'; half(q => { on(q, q => ball(q, 100)); q.drawImage(mask, 0, 0); }); g.globalCompositeOperation = 'lighter'; half(q => q.drawImage(skin, 0, 0)); g.globalCompositeOperation = 'source-over'; half(q => q.drawImage(F, 0, 0));
});

export default {
  id: 'bath', name: '욕실', w: 1300, band: [716, 772], music: 'bath', stops: [650], lamp: lampLight, avoid: [[-20, 178], [SX - 120, SX + 110], [TX - 390, TX + 400, 2, 325]],
  bandAt(x) { const u = x - this.x; return u > TX - TW / 2 - 40 && u < TX + TW / 2 + 40 ? [742, 776] : this.band; },
  // 더러운 친구는 욕조 옆에 줄을 서요
  lure(p, f) { if (f.mud > .10 && p.tub.list.length < 3) return { x: W.P.yard ? p.X(-70) - f.w * .5 : p.X(812) + f.w * .5, lane: 752, done: f => { f.lookAt = p.lookTub; f.hop(0, 1); W.after(1.6, () => { f.lookAt = null; }, f); } }; return null; },
  init(p) {
    roomInit(p, { bg: 'bg_bath', lamp: { x: 872, y: 66 }, win: { x: TX, y: 26, w: 244, h: 244 }, dark: [.40, .46, .70] }); this.tub(p); this.tools(p); this.sink(p); this.toilet(p); this.mirror(p); W.add(new Foamy()); p.rugT = W.tex('rug'); p.stoolT = W.tex('stool'); p.lookTub = { x: p.X(TX), y: 560 };
  },

  // ================= 욕조 =================
  tub(p) {
    const X = p.X, w = p.water = W.bin(new Water({ x0: X(TX - 302), x1: X(TX + 302), bottom: IN, max: IN - 492, level: 112, rate: 62, lift: 1.0, z: 702, mouth: LIP, back: .46, a: .15, damp: .9965, deep: [.24, .62, .95], side: (x, y) => X(TX) + (x - X(TX)) * half(y) / 302 }));
    // 넷이 되면 가장 오래 안 만진 친구가 첨벙 폴짝 나와서 욕조 앞에 서요(만지는 중이거나 자는 친구는 맨 나중에, 거품이 많은 친구는 조금 나중에)
    const swap = L => { if (L.length < 4) return; const k = o => Math.max(o.tchT || -99, o.scrT || -99) + (o.ptr ? 4e6 : o.mode === 'sleep' ? 2e6 : o.suds.length > 5 ? 90 : 0), o = L.reduce((a, b) => k(b) < k(a) ? b : a); o.launch((o.s.cx < X(TX) ? -1 : 1) * rnd(30, 90), -860); };
    p.tub = w.slot = W.slot({
      key: 'tub', x: X(TX - 330), y: 250, w: 660, h: IN - 250, pad: 10, many: true, tug: true, z: 702, list: [], accept: t => t.isFriend && !t.justOut(p.tub) && (p.tub.list.includes(t) || p.tub.list.length < 3 || t.givT > W.t),   // 셋까지. 유주가 손으로 넣은 친구는 언제나
      put(f) { f.ins = w; f.z = 702; if (!this.list.includes(f)) { this.list.push(f); W.after(.5, () => swap(this.list), f); } if (!f.front) { f.front = clamp(350 / (f.H0 * f.sizeTo), 1, 1.28); f.base = f.sizeTo; f.grow(f.sizeTo * f.front); } f.s.setV(f.s.vcx * .35, Math.max(420, f.s.vcy)); f.s.want = 0; if (w.off) S.play('flop', { x: f.x, v: .5 }); f.tubT = rnd(3, 6); f.dyN = f.liftK = 0; W.emit('tubin', f); },
      out: f => { this.doze(f, false); f.zAdd = 0; f.wtT = W.t + 7; f.ins = null; f.inW = null; f.s.right = 1; const L = p.tub.list, i = L.indexOf(f); if (i >= 0) L.splice(i, 1); f.s.squash(-260); if (w.level > 40) { FX.splash(f.s.cx, w.y, .5, w.tint(f.s.cx, w.y + 20)); S.play('splash', { x: f.x, v: .5, rev: .24 }); } if (f.suds.length > 9) f.say('거품이 아직 남았어!', { again: 60 }); },
      // 맨손으로 문지르기: 때가 있으면 쓱쓱, 깨끗하면 뽀득. 얹힌 거품은 손을 따라 밀려서 모양이 빚어져요
      rub(f, u, v, l, q, tool) { if (tool) return false; const a = scrub(f, u, v, .155, Math.min(.55, l * .030), l, q.x, q.y), n = f.suds.length ? moveSuds(f, u, v, q.dx / f.w, q.dy / f.h, .15) : 0; if (!w.off) { f.skin.put('foam', u, v, .11, Math.min(.16, l * .006)); if (chance(l * .004)) FX.bubbles(q.x, q.y, 1, { life: 1.2 }); f.addSuds(u, v, l * .3); } if (a) w.dirty(q.x, a); S.keep('hand', a || n > 1 ? 'scrub' : 'squeakL', clamp(l / 18, .12, .6) * (a ? 1 : n > 1 ? .5 : .8), clamp(.9 + l / 70, .9, 1.4), q.x); f.scrubbed(l); return f.rubA < 380; },
    });
    w.take = t => !t.isFriend || p.tub.accept(t); w.floorFor = f => Math.min(IN, LIP - 16 + f.h * (1 - f.an.m[1] - .13 * (f.bdK || 0)));   // 귀가 길거나 작은 친구도 얼굴이 욕조 위로 나오게, 거품 수염이 붙으면 턱까지 보이게 받쳐 줘요
    // 귀나 갈기가 넓은 친구는 테두리 위쪽만 밖으로 조금 나와도 돼요(아래쪽 몸은 욕조 안에)
    w.ear = f => { if (f.erC !== f.curled) { f.erC = f.curled; const I = f.skin.inside; let m = 0; for (let i = 9 * 16; i < 256; i++) if (I[i] > .4) m = Math.max(m, Math.abs(i % 16 - 7.5) + .5); f.erK = clamp(.5 - m / 16, 0, .13); } return f.erK * f.w; };
    w.dirty = (x, a) => { if (!w.off) w.dye(x, w.surf(x) + 30, 30, MUD, Math.min(.5, a * 16)); }; p.tubB = feet('tub_b'); p.tubF = feet('tub_f'); p.spill = 0;
    p.layers = [
      { z: 699, draw: R => { W.shadow(X(TX), TY - 6, 760, .34, 60); for (const s of [-1, 1]) W.shadow(X(TX + s * 232), TY - 1, 128, .34, 18); if (p.tubB.ready) R.spr(p.tubB, X(TX), TY, TW, TH, { ay: 1 }); w.drawBack(R); this.lifts(p, R); if (w.pull) this.whirl(p, R); this.stream(p, R); } },
      { z: 710, draw: R => { if (p.glit > 0) W.light(X(TX), 580, 360, [1, .86, .42], Math.min(.8, p.glit * .3)); w.drawFront(R); if (p.tubF.ready) R.spr(p.tubF, X(TX), TY, TW, TH, { ay: 1 }); if (p.spill > .02) this.puddle(p, R); } },
    ];
    // 물을 톡: 출렁. 물속을 휘저으면 색이 섞이고 물이 튀어요. 거품 위를 누르면 한 움큼 떠져요
    const body = p.tubBody = W.add(new Thing({ x: X(TX), y: TY, w: TW, h: TY - RIM, z: 698, slop: 5, carry: false })); body.hit = (x, y) => Math.abs(x - X(TX)) < TW / 2 - 20 && y > (w.off ? RIM : w.y - 16 - w.pileAt(x)) && y < TY && (!w.off && y < IN - 40 && w.foamAt(x, y) ? 6 : true);   // 친구 앞에 쌓인 거품은 보이는 대로 떠져요
   
    body.down = q => { q.sc = 0; if (!w.off && q.y > w.y - 40) { w.poke(q.x, 260, 34); FX.splash(q.x, w.surf(q.x), .22, w.tint(q.x, w.y + 20)); S.play(p.jel > 0 ? 'boing' : 'splash', { x: q.x, v: .4, p: 1.3, rev: .24 }); } };
    body.inert = () => w.off;   // 물이 없으면 빠른 옆 밀기는 옆방 가기로
    body.tap = q => { if (w.off) { S.play('tok', { x: q.x, v: .5 }); return; } w.popFoam(q.x, q.y, 40); w.poke(q.x, -320, 50); };
    body.dragStart = q => { const n = w.scoop(q.x, q.y, 62); if (n) W.give(q, W.add(new Lump({ x: q.x, y: q.y + 20, n: Math.min(5, n + 1) }))); };
    body.dragging = (q, dt) => { if (w.off) return; W.rubbed(); const l = Math.hypot(q.dx, q.dy); if (l < .5) return; w.sweep(q.x, q.y, q.dx); w.stir(q.x, Math.max(q.y, w.y + 10), q.vx, q.vy, 46); if (Math.abs(q.y - w.surf(q.x)) < 80) { w.poke(q.x, clamp(q.vy, -900, 900) * .16 + Math.abs(q.vx) * .05, 30); if (l > 9 && chance(.5)) drop(q.x, w.surf(q.x) - 8, q.vx * .35 + rnd(-60, 60), -rnd(200, 520), { s: 13, c: w.dyed ? w.tint(q.x, w.y + 20) : undefined }); } S.keep('stir', 'under', clamp(l / 40, .06, .34), 1.25, q.x, { rev: .22 }); p.mufT = .28; S.muffle(.26); };
    body.dragEnd = () => { p.mufT = 0; S.muffle(0); };
    // 수도꼭지: 톡하면 콸콸, 다시 톡하면 뚝
    const F = p.faucet = W.add(new Prop({ art: 'faucet', x: X(TX - 262), y: 296, w: 88, h: 113, ay: 0, z: 611, jig: 3, pad: 16 })); F.run = 0; F.fallY = F.y + 106; F.drag = true; F.carry = false; F.slop = 9; F.hit = (x, y) => Prop.prototype.hit.call(F, x, y) && (bare(x, y) ? 170 : true);
    F.turn = on => { F.open = on === undefined ? !F.open : on; F.vr = F.open ? 2.6 : -2.6; F.k = .86; S.play('click', { x: F.x, p: .8 }); if (F.open) { w.pull = 0; w.to = w.max; w.filling = true; V.say(['졸졸졸, 물이 나와요!', '첨벙!'], { pri: 0 }); } else { w.to = w.level; w.filling = false; } W.emit('faucet', F.open); }; F.onTap = () => F.turn(); F.dragStart = () => F.turn(); F.dragging = () => { };
    // 마개: 잡아당기면 버티다가 뽁! 물이 빙글빙글 빠져요
    const D = p.plug = W.add(new Thing({ x: X(TX + 176), y: 590, w: 56, h: 90, z: 714, slop: 6, carry: false })); D.pullY = 0; D.hit = (x, y) => Math.abs(x - D.x) < 40 && y > 470 && y < 604; D.draw = R => this.chain(p, R);
    D.pop1 = () => { if (w.off) { S.play('tok', { x: D.x }); return; } if (w.pull) { w.pull = 0; w.to = w.level; S.play('pop', { x: D.x, p: .8 }); return; } if (F.open) F.turn(false); w.pull = X(TX + 120); w.to = 0; S.play('pop', { x: D.x, v: 1, p: .7 }); FX.ring(D.x, 570, 110); w.poke(w.pull, 420, 40); const f = p.tub.list[0]; if (f) { f.gape(.6, 1.4); f.say(['깜짝이야!', '깜짝이야, 히히!'], { again: 10 }); } };
    D.tap = () => { D.kv = 9; D.pop1(); }; D.dragStart = () => { D.t0 = 0; }; D.dragging = (q, dt) => { const d = clamp(q.y0 - q.y, 0, 200); D.pullY = d < 90 ? d * .35 : 32 + (d - 90) * .05; if (D.done) { D.pullY = Math.min(130, d); return; } if (d > 26) { S.keep('plug', 'stretchL', .5, .7 + d / 140, D.x); D.t0 += dt * clamp(d / 90, 0, 1.6); } if (D.t0 > .55) { D.done = true; D.pop1(); } }; D.dragEnd = () => { D.done = false; }; D.update = dt => { if (!D.ptr) D.pullY += (0 - D.pullY) * Math.min(1, dt * 10); D.spring(dt); };
  },
  // 떨어지는 물줄기
  stream(p, R) { const F = p.faucet, w = p.water; if (F.run < .02) return; const x = F.x, y0 = F.fallY, y1 = Math.max(y0 + 10, w.off ? IN : w.surf(x)), n = 10, q = this.q || (this.q = new Float32Array(48)), wd = 30 * F.run; for (let i = 0; i < n; i++) { const t = i / (n - 1); q[i * 2] = x + Math.sin(t * 5 - W.t * 16) * 1.6 * t; q[i * 2 + 1] = lerp(y0, y1, t); } R.line(q, n, wd, col(.62, .88, 1, .82), wd * .78); R.line(q, n, wd * .34, col(1, 1, 1, .7), wd * .2); },
  chain(p, R) { const w = p.water, D = p.plug, x = D.x, y0 = RIM - 14, y1 = (w.pull ? 556 + Math.sin(W.t * 9) * 4 : 566) - D.pullY, sw = Math.sin(W.t * 1.4) * 1.5; for (let i = 0; i < 7; i++) FX.icon(K.ball, x + Math.sin(i * .5 + W.t * 1.4) * 1.5 + Math.sin(i / 6 * Math.PI) * D.pullY * .3, lerp(y0, y1, i / 6), 12, [.86, .88, .93]); const s = 50 * D.k; FX.icon(K.ball, x + sw, y1 + 20, s, [1, .45, .55], 1, 0, false, 2 - D.k); FX.icon(K.ring, x + sw, y1 + 20, s * .68, [1, 1, 1], .7); },
  whirl(p, R) { const w = p.water, x = w.pull, y = w.surf(x) + 14; for (let i = 0; i < 9; i++) { const a = W.t * 7 + i * .7, r = 12 + i * 8; FX.icon(K.ring, x + Math.cos(a) * r * .5, y + i * 1.5, 40 + i * 10, [1, 1, 1], .22, 0, false, .28); } },
  puddle(p, R) { const k = Math.sqrt(p.spill); FX.icon(K.ball, p.X(TX - 60), 756, 780 * k, [.62, .86, .98], .5, 0, false, .075); FX.icon(K.ball, p.X(TX + 190), 766, 440 * k, [.72, .91, 1], .45, 0, false, .085); FX.icon(K.ring, p.X(TX - 60), 756, 700 * k, [1, 1, 1], .35, 0, false, .06); },

  // 키가 작아서 받쳐 줘야 하는 친구는 욕조 속 걸상에 앉아요(허공에 떠 보이지 않게)
  lifts(p, R) { const w = p.water, t = p.stoolT; if (t.ready && heat(w) > -1) for (const f of p.tub.list) { const y = w.floorFor(f), g = IN - y, k = f.liftK || 0; if (g > 44 && k > .02) R.spr(t, f.s.cx, IN + 5, clamp(f.w * .86, 84, 240), (g + 13) * k, { ay: 1 }); } },

  // ================= 음식 목욕물 =================
  // 물에 빠진 음식이 조금씩 풀려요: 고추는 뜨끈뜨끈 온천, 아이스크림은 차갑게(두 개면 얼음판), 옥수수는 뜨거운 물에서 팝콘, 솜사탕은 사르르, 사탕은 무지개
  soak(p, t, dt) {
    const X = p.X, w = p.water, n = t.name, o = SOAK[n], x = t.x, y = t.y - t.h * .35, T = heat(w), L = p.tub.list, hot = T > .42; if (!o || t.uv || t.gone > 0 || T < -1 && n !== 'pepper') return; let s = t.sk; if (!s) { s = t.sk = { t: .3, n: 0 }; for (const f of L) { f.lookAt = t; W.after(1.5, () => { if (f.lookAt === t) f.lookAt = null; }, f); } }
    const f = L.length ? L.reduce((a, b) => Math.abs(b.s.cx - x) < Math.abs(a.s.cx - x) ? b : a) : null;
    if (n === 'lolly') { p.rbow = Math.min(26, Math.max(p.rbow || 0, 0) + dt * 4); w.stir(x, t.y, rnd(-700, 700), rnd(-260, 200), 60); t.vr += dt * 9; if (Math.abs(t.vx) < 60) t.vx += (chance(.5) ? 1 : -1) * 130; }
    if ((n === 'corn' || n === 'cheese') && !hot) { s.t = .5; return; }   // 옥수수와 치즈는 물이 뜨거워야 변해요
    if ((s.t -= dt * (hot ? 1.7 : 1)) > 0) return; s.t = o[0]; s.n++; const c = o[1] || t.mc; if (n === 'tteok') { if (s.n < 9) { t.W0 = Math.min(t.d.w * 1.6, t.W0 * 1.07); t.boing(4); w.dye(x, y, 50, c, o[2]); if (s.n === 8) { S.play('boing', { x, v: .4, p: .8 }); if (f) f.laugh(true); } } return; }
    if (c) w.dye(x + rnd(-26, 26), y + 24, 60 + Math.min(6, s.n) * 40, n === 'cotton' && s.n % 2 ? [.60, .84, 1] : c, o[2]); w.stir(x, t.y, (X(TX) - x) * 3 + rnd(-500, 500), rnd(60, 260), 90); FX.bubbles(x, w.surf(x), 2, { life: .8 }); t.boing(-4);
    if (n === 'pepper') { warm(w, .42); for (let i = 0; i < 3; i++) FX.steam(x + rnd(-70, 70), w.y - 6, 1.5); S.play('bubble', { x, v: .4, p: .8 }); if (s.n === 2) V.say(['보글보글!'], { pri: 0, again: 40 }); }
    else if (n === 'cone') { if (s.n < 4) warm(w, -.25); for (let i = 0; i < 6; i++) FX.add({ k: K.snow, x: rnd(w.x0 + 30, w.x1 - 30), y: w.y - 4, vy: -rnd(20, 70), s0: 8, s1: rnd(18, 28), life: rnd(.8, 1.4), vr: 2, fout: .5 }); S.play('drip', { x, v: .35, p: 1.2 }); for (const q of L) { q.s.wobble(280); q.shut = .4; } if (f && s.n === 1) f.say('으악, 차가워!', { again: 12 }); }
    else if (n === 'goguma') { t.vx += (chance(.5) ? 1 : -1) * rnd(420, 640); w.poke(x, -260, 40); S.play('fart', { x, v: .30, p: rnd(1.1, 1.5) }); for (let i = 0; i < 6; i++) FX.add({ k: K.bubble, x: x + rnd(-24, 24), y: w.surf(x) + rnd(0, 26), vy: -rnd(70, 150), s0: 10, s1: rnd(26, 46), life: rnd(.5, 1), c: [.88, 1, .55], wob: 12, fout: .08 }); if (f && chance(.5)) f.laugh(); }
    else if (n === 'cake') { w.addFoam(x, 4, 44); S.play('foampop', { x, v: .4, p: .8 }); if (f && s.n === 3) f.say('어? 딸기가 어디 갔지? 히히', { again: 60 }); }
    else if (n === 'cookie') { w.addBits(K.crumb, x, 3, 17, [.72, .46, .24]); w.addBits(K.ball, x, 1, 11, [.36, .20, .12]); S.play('munch', { x, v: .18, p: .8 }); if (f && s.n === 3) f.say('어? 쿠키가 어디 갔지? 히히', { again: 60 }); }
    else if (n === 'cotton') { FX.sparkle(x, y, 2, 40); if (s.n === 1) S.play('fizz', { x, v: .3, p: 1.5 }); if (f && s.n === 3) { f.gape(.8, 1.6); f.say('어? 사탕이 어디 갔지? 히히', { again: 45 }); } }
    else if (n === 'star') { p.glit = Math.max(p.glit || 0, 0) + 7; S.play('star', { x, v: .3, p: 1 + s.n * .1 }); FX.sparkle(x, y, 6, 70, { c: [1, .92, .5] }); }
    else if (n === 'honey') FX.sparkle(x, y, 4, 60, { c: [1, .85, .35] }); else if (n === 'jelly') { p.jel = Math.max(p.jel || 0, 0) + 5; w.poke(x, 420, 60); S.play('boing', { x, v: .3, p: 1.2 }); }
    else if (n === 'melon') w.addBits(K.seed, x, 3, 15, [.18, .12, .12]); else if (n === 'rice') w.addBits(K.ball, x, 5, 10, [1, 1, .97]); else if (n === 'popcorn' || n === 'corn') { if (hot) this.pops(p, x, 6); else w.addBits(K.popcorn, x, 3, 34, [1, 1, 1], 16); }
    if (t.d.sip) { t.sip(); if (n === 'milk' && s.n === 3) for (const q of L) q.love(true); } else t.chomp(rnd(-.35, .35), 1, n === 'corn' ? .16 : .23); if (t.left > (t.d.sip ? .05 : .28)) return;
    if (KEEP.includes(n)) t.finish(f || W.friends[0]); else { FX.bubbles(x, w.surf(x), 6, { life: 1 }); S.play('plop', { x, v: .4, p: 1.3 }); W.remove(t); }   // 막대·접시·빈 병은 물 위에 남아요
  },
  // 뜨거운 욕조에서 팝콘이 펑펑: 친구들이 받아먹고, 나머지는 물 위에 동동
  pops(p, x, n) { const w = p.water, L = p.tub.list, y = w.y - 10; S.play('popcorn', { x, v: .5 }); w.poke(x, -320, 40); for (let i = 0; i < n; i++) W.after(i * .07, () => { const f = L.length && i % 3 === 0 ? pick(L) : null; S.play('popone', { x, v: .4, p: rnd(.9, 1.5) }); if (f && !f.dead) { const m = mouthOf(f, P1), T = rnd(.6, .8), g = 1700; FX.add({ k: K.popcorn, x, y, g, vx: (m.x - x) / T, vy: (m.y - y) / T - g * T / 2, s0: 34, s1: 58, life: T, rot: rnd(6), vr: 6, fout: .02 }); f.gape(T, 1.7); W.after(T, () => { if (!f.hide && f.mode !== 'held') snack(f, 'corn', .1, .5); }, f); } else { FX.add({ k: K.popcorn, x, y, g: 1500, vx: rnd(-330, 330), vy: -rnd(520, 860), s0: 30, s1: 52, life: .95, rot: rnd(6), vr: rnd(-8, 8), fout: .06 }); w.addBits(K.popcorn, x + rnd(-150, 150), 1, 40, [1, 1, 1], 18); } }); },

  // ================= 도구 =================
  tools(p) {
    const X = p.X, it = o => W.add(o), on = (x, y) => ({ x: X(x), y, lane: 700, z: 631 }), shelf = (x0, x1, y) => { W.top({ x0: X(x0), x1: X(x1), y, z: 630, tol: 26 }); (p.shelves || (p.shelves = [])).push([x0, x1, y]); };
    shelf(66, 288, 208); shelf(552, 768, 208);
    p.bombs = [it(new Bomb({ ...on(592, 208), art: 'chars/ba_bomb1.webp', dyeC: [1, .42, .62] })), it(new Bomb({ ...on(660, 208), art: 'chars/ba_bomb2.webp', dyeC: [.25, .55, 1] })), it(new Bomb({ ...on(728, 208), art: 'chars/ba_bomb3.webp', dyeC: [.55, .90, .30] }))];
    it(new Shampoo({ ...on(104, 208), hook: null })); it(new Wand({ ...on(176, 208) })); it(new Squirt({ ...on(244, 208), w: 92, h: 60 }));
    // 걸상 위의 스펀지: 욕조 바로 앞, 가장 큰 도구
    const st = p.stool = W.add(new Prop({ art: 'stool', x: X(78), y: 784, w: 118, h: 114, z: 776, sh: true, snd: 'tok' })); W.top({ x0: X(30), x1: X(126), y: 682, z: 777, tol: 30 }); p.sponge = it(new Sponge({ x: X(78), y: 682, lane: 778, z: 778, w: 116, h: 101 }));
    // 샤워기: 욕조 뒤 벽걸이에 걸려 있어요(친구 둘이 앉아도 보이는 자리). 들면 바로 쏴아
    p.shower = it(new Shower({ x: X(716), y: 410, w: 122, h: 134, lane: 700, hook: { x: X(716), y: 410, rot: -.10, z: 640 }, hose: { x: X(758), y: 424 }, z: 640 })); p.shower.fixed = true;
    // 드라이어: 세면대와 거울 사이 벽 고리에 걸려 있어요
    p.dryer = it(new Dryer({ x: X(1000), y: 436, lane: 700, hook: { x: X(1000), y: 436, rot: 0, z: 640 }, z: 640 })); p.dryer.fixed = true; p.dryer.sh = false;
    // 수건: 욕조 테두리에 걸쳐 둔 것
    p.towel = it(new Towel({ x: X(712), y: 588, w: 150, h: 106, hook: { x: X(712), y: 588, z: 713 } })); p.towel.fixed = true;
    W.after(.1, () => { const w = p.water; it(new Duck({ x: X(TX + 70), y: 520, lane: 760, w: 88, h: 84 })).ins = w; });
  },

  // ================= 세면대: 양치 =================
  sink(p) {
    const X = p.X, x = X(SX), P = p.sinkP = W.add(new Prop({ art: 'sink', x, y: SY, w: 224, h: 246, z: 702, sh: true, jig: 3 })); P.hit = (a, b) => Math.abs(a - x) < 112 && b > SY - 168 && b < SY || Math.abs(a - x) < 44 && b > SY - 256 && b < SY - 160; P.onTap = () => { p.sinkRun = p.sinkRun > 0 ? 0 : 3.4; S.play('click', { x }); }; this.basin(p);
    const mk = f => { const M = f.m.mouth || [f.m.an.m[0], f.m.an.m[1], .2, .14], a = f.m.aah || [M[0], M[1] + .02, Math.max(.34, M[2] * 1.5), Math.max(.22, M[3] * 1.7)], C = [[.42, .62, .25], [.95, .78, .25], [.55, .33, .18], [1, .55, .65], [.60, .80, .35], [.98, .70, .20]], D = []; for (let i = 0; i < 8; i++) { const up = i < 4, k = (i % 4 + .5) / 4 - .5; D.push({ u: a[0] + k * a[2] * .74, v: a[1] + (up ? -.33 : .36) * a[3], a: 1, r: rnd(.17, .25) * a[2], c: C[i % 6], q: rnd(6) }); } return { box: a, d: D, foam: 0, done: 0, art: !f.m.aah }; };
    W.add(new Prop({ art: 'stool', x, y: SY - 2, w: 236, h: 126, hFix: true, z: 655, noHit: true, sh: true }));
    p.sinkSlot = W.slot({
      key: 'sink', tug: true, x: x - 104, y: 230, w: 208, h: 350, pad: 16, z: 660, noSh: true, accept: f => f.isFriend, put(f) { f.sitAt(x, 590, { floor: 590, big: 1.24 }); f.s.stand(x, 590); f.s.squash(200); S.play('hop', { x }); f.teeth = mk(f); f.shut = 0; W.after(.4, () => f.slot === p.sinkSlot && f.say(['유주야! 나랑 놀자!', '히히!'], { again: 40 }), f); if (!p.brushed) V.say(['치카치카 해 볼까요?', '치카치카 쓱쓱!'], { pri: 0 }); }, out(f) { f.seat = null; f.teeth = null; f.wide = f.wideK = f.puffC = 0; },
      tap(f, z, q) { if (z === 'mouth' && f.teeth) { f.wide = 1.6; S.play('ah', { x, v: .5, p: f.low }); return true; } return false; }, rub(f, u, v, l, q) { return p.scrubTeeth(f, u, v, l * .5, q); },
    });
    // 이 닦기: 솔이 지나간 자리의 때가 지워지고 거품이 보글보글
    p.scrubTeeth = (f, u, v, l, q) => { const T = f.teeth; if (!T) return false; const b = T.box; if (Math.abs(u - b[0]) > b[2] * .75 || Math.abs(v - b[1]) > b[3] * .95) return false; f.wide = 1.2; if (l < .5) return true; let n = 0, nd = 1e9; for (const d of T.d) if (d.a > 0) nd = Math.min(nd, Math.hypot((d.u - u) * f.m.ar, d.v - v)); for (const d of T.d) if (d.a > 0 && Math.hypot((d.u - u) * f.m.ar, d.v - v) < Math.max(.10, nd + .02)) { d.a -= l * .0030; n++; if (d.a <= 0) { d.a = 0; S.play('foampop', { x: q.x, v: .4, p: 1.1 + .06 * T.d.filter(d => d.a <= 0).length }); FX.sparkle(q.x, q.y, 3, 24); } } T.foam = Math.min(1, T.foam + l * .0012); S.keep('teeth', 'scrub', clamp(l / 12, .15, .7), clamp(1.25 + l / 50, 1.2, 1.7), q.x); if (chance(l * .02)) FX.burst(K.foam, q.x, q.y, 1, { sp: 150, s: 16, s1: 8, g: 600, life: .5 }); if (!T.done && T.foam > .35 && T.d.every(d => d.a <= 0)) { T.done = 1; p.brushed = 1; if (p.askF !== f) W.after(.35, () => { if (f.teeth === T) rinse(f); }, f); } return true; };
    // 가글가글 퉤. 부탁 놀이(p.askF)에서는 컵으로 헹굴 때 불러요. 반짝하는 순간 then()
    const rinse = p.rinse = (f, then) => { const T = f.teeth; if (!T) return; f.wide = 0; f.shut = 1.3; let n = 0; S.play('glug', { x, v: .7 }); const g = () => { if (f.teeth !== T) return; if (n++ < 6) { f.skin.f && (f.puffC = n % 2 ? .12 : .04); f.s.wobble(n % 2 ? 260 : -260); W.after(.16, g, f); } else { f.puffC = 0; f.s.squash(420); S.play('spit1', { x, v: .8 }); const m = f.pt('m', {}); for (let i = 0; i < 16; i++) FX.add({ k: i % 2 ? K.drop : K.foam, x: m.x, y: m.y, vx: rnd(-90, 90), vy: -rnd(60, 220), g: 1300, s0: 18, s1: 10, life: .55, c: [.85, .96, 1] }); S.play('splash', { x, v: .35, d: .25, p: 1.3 }); T.foam = 0; W.after(.5, () => { if (f.teeth !== T) return; f.wide = 1.8; const c = f.s.at(T.box[0], T.box[1], {}); FX.stars(c.x, c.y, 8); FX.sparkle(c.x, c.y, 12, 70); S.play('sparkle', { x }); f.say(['히히!', '음~ 좋아!'], { again: 0 }); V.say(['이가 반짝반짝!', '깨끗해졌어요! 반짝반짝!'], { pri: 0, again: 30 }); if (then) then(); W.after(2.4, () => { if (f.teeth === T) f.teeth = mk(f); }, f); }, f); } }; g(); };
    // 컵과 칫솔
    const cx = X(SX + 186), cy = 444; W.top({ x0: cx - 56, x1: cx + 56, y: cy, z: 640, tol: 26 }); (p.shelves || (p.shelves = [])).push([SX + 134, SX + 238, cy]); p.cup = W.add(new Item({ art: 'cup', x: cx, y: cy, lane: 700, z: 641, w: 72, h: 78, snd: 'clink' })); p.cup.place = p; p.cup.backT = 5; p.brush = W.add(new Brush({ x: cx, y: cy - 26, hook: { x: cx, y: cy - 26, rot: 1.35, z: 640 }, rubTeeth: p.scrubTeeth }));
    // 컵이 자리를 비우면 꽂혀 있던 칫솔은 선반에 누워요. wa 컵에 담긴 물(0~1)
    const C = p.brush.cup = p.cup, TP = Tool.prototype, H = p.brush.hook; C.wa = 0; C.help = TP.help; C.tick = dt => { if (!TP.helping.call(C, dt)) TP.homing.call(C, dt); const off = C.held || Math.abs(C.x - cx) > 30 || Math.abs(C.y - cy) > 30; H.rot = off ? 0 : 1.35; H.y = off ? cy : cy - 26; };
    C.hit = (x, y) => (Item.prototype.hit.call(C, x, y) || p.brush.under() && !!p.brush.box(x, y)) && !(W.ask && W.ask.uses(p.brush)) && (W.ask && W.ask.uses(C) && bare(x, y) ? 140 : true);   // 가글할 차례에는 꽂힌 칫솔 말고 컵이, 이를 닦을 차례에는 칫솔이 먼저
    C.draw = R => { Item.prototype.draw.call(C, R); if (C.wa > .03) { const c = Math.cos(C.rot), s = Math.sin(C.rot), h = C.h * C.k * (.29 + .05 * C.wa), w = C.w * (2 - C.k) * (.58 + .16 * C.wa), Y = C.y - C.h * C.k / 2; FX.icon(K.ball, C.x + s * h, Y - c * h, w, [.52, .82, 1], .95, C.rot, false, .24); FX.icon(K.ring, C.x + s * h, Y - c * h, w * .8, [1, 1, 1], .5, C.rot, false, .2); } };
  },
  // ---- 세면대에 무엇이든 ---- 넣으면 물이 졸졸 나와 찰랑찰랑 씻기고, 눈덩이는 스르르 녹고, 솜사탕은 사르르 사라지고, 음식과 입욕제는 물을 물들여요. 넷째를 넣으면 첫째가 퐁 튀어나와요
  basin(p) {
    const x = p.X(SX), P = p.sinkP, b = p.basin = W.bin(new Water({ x0: x - 84, x1: x + 84, bottom: 596, max: 40, level: 0, rate: 20, lift: .8, z: 702.3, mouth: 556, gx: 14, gy: 6, foamMax: 14 })), L = b.L = [], foam = b.addFoam; b.idle = b.cT = 0; b.col = [...BASE];
    b.take = t => !t.isFriend && !t.hook && t.w < 200; b.dz = t => (200 - t.h) * .0006;   // 작은 것이 앞에
    b.got = t => {
      t.wT = 0; L.push(t); if (L.length > 3) { const o = L[0]; o.outof(); o.x = x; o.y = 552; o.vx = (chance(.5) ? 1 : -1) * 320; o.vy = -620; o.vr = rnd(-6, 6); o.on = false; o.sleep = 0; S.play('hop', { x, v: .5 }); }
      S.play('cup', { x, v: .45, p: 1.25 }); P.boing(4); W.after(.35, () => { if (t.ins === b) this.tapOn(p, 2.8); }, t); const f = p.sinkSlot.in; if (f) { f.lookAt = t; f.gape(.5, 1.4); W.after(1.8, () => { if (f.lookAt === t) f.lookAt = null; }, f); }
    };
    b.lost = t => { const i = L.indexOf(t); if (i >= 0) L.splice(i, 1); if (!b.off) for (let i = 0; i < 6; i++) W.after(i * .1, () => { if (!t.dead && !t.hide) drop(t.x + rnd(-.3, .3) * t.w, t.y - 4, 0, 60, { s: 12 }); }, t); };
    b.addFoam = (X, n, s) => { if (b.off) { b.level = 8; b.off = false; } if (!(p.sinkRun > 0)) this.tapOn(p, 2.2); foam.call(b, X, n, Math.min(s, 26)); };
    // 앞 테두리: 담긴 것의 아랫도리를 가려서 정말 속에 들어간 것처럼
    p.lipT = paintTex('world/art/sink.webp', (g, w, h, im) => { g.drawImage(im, 0, 0); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w, h * .37); g.ellipse(w * .501, h * .37, w * .401, h * .082, 0, 0, Math.PI); g.lineTo(0, h * .37); g.closePath(); g.fill(); });
    p.layers.push({ z: 702.1, draw: R => { if (!b.off) { FX.icon(K.ball, x, b.y - 2, 172, b.col, .92, 0, false, .2); FX.icon(K.ring, x, b.y - 2, 148, [1, 1, 1], .4, 0, false, .17); } } }, { z: 702.5, draw: R => this.basinFront(p, R) });
  },
  basinFront(p, R) {
    const b = p.basin, P = p.sinkP, x = P.x; if (!b.off) { FX.icon(K.ball, x, b.y + 5, 166, b.col, .42, 0, false, .15); b.drawFoam(R); }
    if (p.sinkRun > 0) { const q = this.sq || (this.sq = new Float32Array(4)); q[0] = q[2] = x; q[1] = SY - 198; q[3] = b.sy; R.line(q, 2, 13, col(.62, .88, 1, .8)); R.line(q, 2, 5, col(1, 1, 1, .8)); }
    if (p.lipT.ready && (b.L.length || !b.off)) R.spr(p.lipT, x, P.y, P.w * (2 - P.k), P.h * P.k, { ax: .5, ay: 1, rot: P.rot });
  },
  tapOn(p, s) { if (!(p.sinkRun > 0)) S.play('click', { x: p.X(SX), v: .4 }); p.sinkRun = Math.max(p.sinkRun || 0, s); },
  basinTick(p, dt) {
    const b = p.basin, L = b.L, x = p.X(SX), on = p.sinkRun > 0; b.rest = !p.vis; if (!on && b.off && !L.length) return; for (let i = L.length - 1; i >= 0; i--) if (L[i].dead || L[i].ins !== b) L.splice(i, 1);
    for (let i = 1; i < L.length; i++) for (let j = 0; j < i; j++) { const a = L[i], c = L[j], d = a.x - c.x, m = (a.w + c.w) * .32 - Math.abs(d); if (m > 0 && !a.held && !c.held) { const q = (d < 0 ? -1 : 1) * m * Math.min(.5, dt * 4); a.x += q; c.x -= q; } }   // 나란히 비켜 앉아요(그릇 밖으로 발이 나가지 않게)
    for (const t of L) if (!t.held) { const m = Math.max(0, 86 - t.w / 2); t.x = clamp(t.x, x - m, x + m); }
    if (on) { b.to = b.max; b.idle = b.pull = 0; } else if (b.to > b.level) b.to = b.level; else if (!b.off && (b.idle += dt) > (L.length ? 12 : 7)) { b.to = 0; b.pull = x; S.keep('sinkd', 'drain', .10, 1.4, x); } b.update(dt); if (b.off) b.pull = 0;
    let y = b.off ? 568 : b.surf(x); for (const t of L) if (Math.abs(t.x - x) < t.w * .36) y = Math.min(y, t.y - t.h * .9); b.sy = Math.max(516, y); if (on) { if (!b.off) b.poke(x + rnd(-8, 8), rnd(10, 50), 16); if (chance(dt * 40)) FX.burst(K.drop, x, b.sy, 1, { sp: 190, wd: 1.6, s: 10, s1: 5, g: 1200, life: .38, c: [.82, .95, 1] }); }
    if ((b.cT -= dt) < 0) { b.cT = .2; const m = b.dyed ? b.mix() : null, a = m ? Math.min(.85, m.a * 1.2) : 0; for (let i = 0; i < 3; i++) b.col[i] = m ? lerp(BASE[i], m.c[i], a) : BASE[i]; if (m && on && !L.some(t => t.kind === 'food' || t.dyeC)) b.clean(.05); }
    if (!b.off) for (let i = L.length - 1; i >= 0; i--) this.rinse(p, L[i], dt, on);
  },
  rinse(p, t, dt, on) {
    const b = p.basin, x = t.x; t.wT += on ? dt : dt * .3; if (t.kind === 'snow') { if (on) t.melt = Math.min(1, t.melt + dt * .45); return; } if (t.kind === 'food' && t.wT < 2.4) b.dye(x + rnd(-30, 30), 584, 30, (SOAK[t.name] || P1)[1] || t.mc || BASE, dt * 1.6);
    if (t.name === 'cotton' && t.kind === 'food') { if ((t.mT = (t.mT || .5) - dt) < 0) { t.mT = .17; t.chomp(rnd(-.35, .35), 1, .23); FX.sparkle(x, t.y - t.h * .5, 2, 40); if (t.left < .28) { const f = p.sinkSlot.in || W.near(x, 560, 900) || W.friends[0]; if (f) { t.finish(f); if (t.ins) t.outof(); t.y = 552; t.vx = (chance(.5) ? 1 : -1) * 250; t.vy = -520; f.lookAt = t; f.gape(.8, 1.6); f.say('어? 사탕이 어디 갔지? 히히', { again: 45 }); W.after(1.6, () => { if (f.lookAt === t) f.lookAt = null; }, f); } } } return; }
    if (on && t instanceof Sponge && chance(dt * 7)) b.addFoam(x, 1, 24); if (t.wT > 1.5 && !(t.clT > W.t)) { t.clT = W.t + 15; t.boing(6); FX.sparkle(x, t.y - t.h * .6, 8, t.w * .5); S.play('sparkle', { x, v: .3, p: 1.25 }); }
  },

  // 이에 낀 것과 양치 거품. 친구 그림 바로 위에 그려요
  drawTeeth(f, R) {
    const T = f.teeth, b = T.box, A = f.s.at(b[0], b[1], {}), W2 = b[2] * f.w, k = f.wideK || 0; if (T.art && k > .05) { const t = W.tex(f.id === 'shark' ? 'mo_shark' : 'mo_teeth'); if (t.ready) R.spr(t, A.x, A.y, W2 * 1.12 * (.55 + .45 * k), W2 * 1.12 * t.h / t.w * (.2 + .8 * k), { rot: f.s.a, c: col(1, 1, 1, Math.min(1, k * 1.6)) }); }
    if (k > .5) for (const d of T.d) if (d.a > .02) { const q = f.s.at(d.u, d.v, {}); FX.icon(K.crumb, q.x, q.y, d.r * f.w * (.6 + .4 * d.a), d.c, Math.min(1, d.a * 1.6), d.q); } if (T.foam > .03) for (let i = 0; i < 9; i++) { const u = b[0] + (i / 8 - .5) * b[2] * .95, v = b[1] + (.34 + .08 * Math.sin(i * 2.1)) * b[3], q = f.s.at(u, v, {}); FX.icon(K.foam, q.x, q.y, f.w * (.05 + .10 * T.foam) * (1 + .15 * Math.sin(W.t * 5 + i)), [1, 1, 1], Math.min(1, T.foam * 2), i); }
  },

  // ================= 아기 변기 =================
  toilet(p) {
    const X = p.X, x = X(CX), y = 712, t = p.wc = W.add(new Prop({ art: 'toilet', x, y, w: 206, h: 227, z: 690, sh: true, jig: 3 })), sx = x - 36, sy = y - 118; t.hit = (a, b) => a > x - 96 && a < x + 100 && b > y - 227 && b < y;
    const sl = p.wcSlot = W.slot({ key: 'wc', tug: true, x: sx - 70, y: y - 330, w: 140, h: 240, pad: 20, z: 691, accept: f => f.isFriend, put(f) { f.sitAt(sx, sy + 7, { floor: sy + 7, big: 1.12 }); f.s.stand(sx, sy + 7); f.pre = R => { if (f.slot === sl) W.shadow(f.s.cx, sy + 7, Math.min(170, f.w * .8), .34, 26); else f.pre = null; }; S.play('squish', { x, v: .5 }); const n = f.wcN = (f.wcN || 0) + 1; W.after(.9, () => push(f, n), f); }, out(f) { f.wcN++; f.skin.tint[3] = 0; f.seat = null; f.puffC = 0; } });
    const push = (f, N) => { if (f.wcN !== N) return; let n = 0; const go = () => { if (f.wcN !== N) return; n++; f.shut = .5; f.s.squash(300); f.puffC = .05 * n; f.skin.tint = [1, .55, .5, .26 * n]; S.play('stretch', { x, v: .35, p: .8 + n * .12 }); if (n < 3) W.after(.62, go, f); else W.after(.7, () => { if (f.wcN !== N) return; f.puffC = 0; f.skin.tint[3] = 0; f.tum = 0; S.play('plop', { x }); if (chance(.6)) S.play('fart', { x, v: .7, d: .05 }); FX.splash(sx, sy + 6, .35); f.s.squash(-420); f.shut = 1.2; f.joy = 1; t.dirty = true; W.after(.5, () => { FX.hearts(f.s.cx, f.s.cy - 60, 5); f.say(['꺼억! 아이, 시원해!', '음~ 좋아!', '히히!'], { again: 3 }); }, f); }, f); }; go(); };
    // 물 내리기: 앉은 친구는 빙글 돌다가 퐁
    t.onTap = () => { if (t.fl > W.t) return; t.fl = W.t + 2.2; t.vr = .3; S.play('flush', { x, rev: .26 }); for (let i = 0; i < 16; i++) W.after(i * .07, () => { const a = i * 1.1, r = 34 - i * 1.6; FX.add({ k: K.drop, x: sx + Math.cos(a) * r, y: sy + 4 + Math.sin(a) * r * .3, vy: -40, g: 300, s0: 13, s1: 5, life: .4, c: [.7, .9, 1] }); }); t.dirty = false; if (sl.in) { const f = sl.in, N = f.wcN; f.s.wobble(500); W.after(.5, () => { if (f.wcN === N) { f.launch(-190, -840, -7); f.say(['깜짝이야, 히히!', '히히!'], { again: 4 }); } }, f); } W.emit('flush', t); };
    W.bin({ x0: sx - 46, x1: sx + 46, mouth: sy + 2, bottom: sy + 56, z: 689, take: o => !o.isFriend, got(o) { if (o.kind === 'lump') { const n = 5 + o.n * 3; W.remove(o); t.boing(6); S.play('foampop', { x, v: .5, p: .8 }); for (let i = 0; i < n; i++) W.after(.2 + i * .11, () => { FX.add({ k: K.foam, x: sx + rnd(-44, 44), y: sy + rnd(-2, 14) - Math.min(i, n - i) * 2, vy: -rnd(0, 6), s0: 18, s1: rnd(50, 70), life: rnd(1.4, 2), rot: rnd(6), vr: rnd(-.4, .4), fin: .08, fout: .35 }); FX.burst(K.foam, sx + rnd(-30, 30), sy - 10, 1, { sp: 210, s: 30, s1: 16, g: 420, life: .9 }); if (i % 3 === 0) { FX.bubbles(sx + rnd(-24, 24), sy - 6, 1, { life: 1.6 }); S.play('foampop', { x, v: .16, p: 1.1 + i * .03 }); } }, t); return; } o.hide = true; o.fixed = true; S.play('plop', { x, v: .8 }); W.after(.75, () => { o.hide = false; o.fixed = false; o.ins = null; o.x = sx; o.y = sy - 14; o.vx = -rnd(210, 330); o.vy = -rnd(720, 900); o.vr = rnd(-8, 8); o.lane = 750; o.z = 750; o.sleep = 0; t.boing(8); S.play('burp', { x, p: 1.1 }); FX.splash(sx, sy, .7); if (!/^(food|scrap|snow|ice|critter)$/.test(o.kind)) V.say('장난감은 안 먹어요!', { pri: 0 }); }, o); } });
  },

  // ================= 거울 =================
  // 김이 서리고, 손가락으로 문지르면 닦이면서 친구 얼굴이 보여요
  mirror(p) {
    const R = W.R, wd = 224, ht = wd * 402 / 418, m = p.mir = W.add(new Thing({ x: p.X(CX - 12), y: 92 + ht, w: wd, h: ht, z: 612, slop: 2, carry: false })), T = W.tex('mirror_f'), gx = m.x + (.4975 - .5) * wd, gy = 92 + ht * .4965, gw = wd * .77, gh = ht * .755; m.T = R.target(256, 256); m.F = R.target(128, 128); const uv = (x, y) => [(x - gx) / gw + .5, (y - gy) / gh + .5];
    // 네모난 유리의 윗모서리가 둥근 틀 밖으로 비어져 나오지 않게 오려내요
    const cut = z => { if (!m.K) { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 128; g.fillRect(0, 0, 128, 56); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.ellipse(64, 56, 71, 63, 0, 0, 7); g.fill(); m.K = R.fromSource(c); } const gl = R.gl; R.flush(); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); R.spr(m.K, z / 2, z / 2, z, z); R.out(); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); };
    m.hit = (x, y) => Math.abs(x - m.x) < wd / 2 + 6 && Math.abs(y - gy) < ht / 2 + 6; const rub = (x, y) => { const [u, v] = uv(x, y); if (Math.abs(u - .5) > .62 || Math.abs(v - .5) > .62) return; R.into(m.F, 1, 1); const gl = R.gl; gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); FX.icon(K.ball, u, v, .30); R.out(); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); m.fog = Math.max(0, m.fog - .015); }; m.fog = 1;
    m.down = q => { rub(q.x, q.y); }; m.dragging = q => { W.rubbed(); const l = Math.hypot(q.dx, q.dy), n = Math.ceil(l / 12); for (let i = 1; i <= n; i++) rub(q.x - q.dx * (1 - i / n), q.y - q.dy * (1 - i / n)); if (l > .5) S.keep('wipe', m.fog > .2 ? 'wipe' : 'squeakL', clamp(l / 16, .2, .7), clamp(.9 + l / 60, .9, 1.35), q.x); }; // 닦고 손을 떼면 비친 친구가 제 얼굴을 보고 좋아해요
    m.dragEnd = () => { const f = m.fr; if (m.fog > .55 || !f || f.dead || f.mode !== 'free' && f.mode !== 'slot' || m.seeT > W.t) return; m.seeT = W.t + 9; f.lookAt = { x: gx, y: gy }; f.joy = 1; f.s.squash(-220); if (f.beard || f.suds.length > 5) { f.laugh(true); W.after(.7, () => V.say(['와, 멋져요!', '와, 정말 멋져요!'], { pri: 0, again: 40 }), f); } else f.love(true); W.after(2.2, () => { f.lookAt = null; }, f); };
    m.tap = q => { S.keep('wipe', 'wipe', .4, 1.1, q.x); FX.sparkle(q.x, q.y, 3, 30); };
    m.update = dt => { m.fogT = (m.fogT || 0) - dt; const hot = (p.shower.held || p.faucet.open || heat(p.water) > .4) && !p.water.off; if (m.fogT < 0 && (hot || !m.first)) { m.fogT = .12; const n = m.first ? 1 : 60; m.first = 1; m.fog = Math.min(1, m.fog + .012); R.into(m.F, 1, 1); for (let i = 0; i < n; i++) FX.icon(K.puff, rnd(-.1, 1.1), rnd(-.1, 1.1), rnd(.5, .8), [.93, .97, 1], n > 1 ? .3 : .12, rnd(6)); cut(1); } };
    // 이를 닦는 친구가 있으면 그 친구가 먼저 비치고 김은 저절로 걷혀요. 부모님이 카메라를 켰으면 진짜 내 얼굴이 비쳐요
    m.prep = R => { const near = f => Math.abs(f.s.cx - m.x) - (f.teeth ? 999 : 0), f = W.friends.filter(f => !f.hide && Math.abs(f.s.cx - m.x) < 380).sort((a, b) => near(a) - near(b))[0]; m.fr = f; if (f && f.teeth) { if (m.fog > .03) for (let i = 0; i < 3; i++) rub(gx + rnd(-.5, .5) * gw, gy + rnd(-.5, .5) * gh); const T = Cam.face(R); if (T) { if (W.n % 2 === 0) { m.had = 1; R.into(m.T, 256, 256, [.80, .92, .95, 1]); R.spr(T, 128, 128, 256, 256); cut(256); } return; } } if (f ? W.n % 2 === 0 : m.had !== 0) { m.had = f ? 1 : 0; R.into(m.T, 256, 256, [.80, .92, .95, 1]); R.grad(0, 0, 256, 256, col(.88, .96, .97), col(.70, .86, .90)); if (f) { const c = f.s.at(.5, .32, {}), z = f.w * 1.12; R.setView(c.x - z / 2, c.y - z / 2, z, z, true); f.skin.draw(f.s, { x: .4, y: -.8, r: 1, g: 1, b: 1, rim: .2, spec: .06 }); if (f.suds.length) f.drawSuds(R); R.setView(0, 0, 256, 256, true); } cut(256); } };
    m.draw = R => { W.shadow(m.x + 5, gy + ht * .5, wd * .9, .10, 40); R.spr(m.T, gx, gy, gw + 6, gh + 6); R.spr(m.F, gx, gy, gw + 6, gh + 6); FX.icon(K.streak, gx - 40, gy - 30, 130, [1, 1, 1], .22, .7, true); FX.icon(K.streak, gx - 14, gy - 24, 100, [1, 1, 1], .16, .7, true); if (T.ready) R.spr(T, m.x, 92 + ht / 2, wd, ht); };
  },

  // ================= 매 장면 =================
  back(p, R) {
    roomBack(p, R); const X = p.X; if (p.rugT.ready) R.spr(p.rugT, X(1064), 742, 250, 250 * p.rugT.h / p.rugT.w * .62);
    // 선반: 그림자, 받침, 널빤지 차례로 한꺼번에(그리기 묶음을 줄여요)
    for (let n = 0; n < 3; n++) for (const [a, b, y] of p.shelves) { const x0 = X(a) - 10, w = b - a + 20; if (n === 0) R.grad(x0 + 6, y + 14, w - 12, 26, col(.2, .3, .35, .20), col(.2, .3, .35, 0)); else if (n === 1) { FX.icon(K.ball, X(a + 26), y + 14, 28, GOLD); FX.icon(K.ball, X(b - 26), y + 14, 28, GOLD); } else { R.grad(x0, y - 2, w, 9, col(1, .97, .92), col(.99, .93, .85)); R.grad(x0, y + 7, w, 11, col(.93, .84, .73), col(.86, .75, .62)); } }
  },
  front(p, R) { wallEdge(R, p.x); },
  update(p, dt) {
    roomUpdate(p, dt); if (p.mufT > 0 && (p.mufT -= dt) <= 0) S.muffle(0); const w = p.water, F = p.faucet, X = p.X; w.rate = w.pull ? 40 : 36; let vol = 0; for (const f of p.tub.list) vol += (f.sub || 0) * f.w * f.h * .34 / 604; w.dispTo = w.off ? 0 : Math.min(110, vol); w.rest = !p.vis; w.update(dt); if (w.off) { p.mixC = null; p.mixT = 0; p.murk = p.said = false; } if (w.pull && w.off) { w.pull = 0; S.play('burp', { x: p.plug.x, v: .7, p: .8, rev: .22 }); FX.bubbles(p.plug.x - 80, IN - 20, 8); } if (w.pull) S.keep('drain', 'drain', .5, 1 + (1 - w.level / w.max) * .3, w.pull, { rev: .24 });
    if (p.sinkRun > 0) { p.sinkRun -= dt; S.keep('sinkw', 'faucet', .25, 1.25, X(SX), { rev: .22 }); } this.basinTick(p, dt);
    F.run += ((F.open ? 1 : 0) - F.run) * Math.min(1, dt * 9); if (F.run > .1) { const y = w.off ? IN : w.surf(F.x); if (chance(dt * 60)) { w.poke(F.x + rnd(-6, 6), rnd(30, 90), 16); FX.burst(K.drop, F.x, y, 1, { sp: 210, wd: 1.6, s: 11, s1: 5, g: 1200, life: .4, c: [.8, .95, 1] }); } if (chance(dt * 14)) FX.add({ k: K.bubble, x: F.x + rnd(-30, 30), y: y + rnd(20, 70), vy: -70, s0: 6, s1: 13, life: .5, a: .7, wob: 6 }); S.keep('faucet', 'faucet', .27 * F.run, .95 + w.level / w.max * .3, F.x, { rev: .24 }); if (w.foam.length && !w.off && chance(dt * 2.5)) w.addFoam(F.x + 20, 1, 30); if (w.dyed) w.clean(dt * .05); w.stir(F.x, y + 40, rnd(-90, 90), 300, 30); for (const f of p.tub.list) if (Math.abs(f.s.cx - F.x) < f.w * .4 && chance(dt * 24)) f.showered(clamp((F.x - f.s.cx) / f.w + .5, .1, .9), .05); }
    if (heat(w) < 0 && (F.open || p.shower.held && Math.abs(p.shower.x - X(TX)) < 300)) warm(w, dt * .15);   // 따뜻한 물을 부으면 찬물도 얼음판도 스르르 녹아요
    // 따뜻한 물을 오래 틀면 화면 유리에도 김이 서려요
    const see = W.seen(X(TX), 0), hot = (F.open || p.shower.held) && see; p.hot = clamp((p.hot || 0) + (hot ? dt : -dt * .5), 0, 14); if (p.hot > 9 && hot && Glass.fogMuch() < .2 && (p.stT = (p.stT || 0) - dt) < 0) { p.stT = .35; p.fogOn = 1; Glass.steam(.07, W.vw * rnd(.1, .9), rnd(500, 800)); } if (!see && p.fogOn) { p.fogOn = 0; Glass.ft = Math.min(Glass.ft, .3); }   // 옅은 데서 멈추고, 방을 나가면 금방 걷혀요
    // 넘치면 바깥으로 주르륵
    const ov = w.over > 1 && !w.off; if (ov) { p.spill = Math.min(1, p.spill + dt * .16); if (chance(dt * 60)) { const x = X(TX + rnd(-300, 300)); FX.add({ k: K.drop, x, y: LIP + 14, vx: rnd(-20, 20), vy: 90, g: 1300, s0: 17, s1: 14, life: .6, aim: true, c: w.tint(x, w.y + 20), a: .85, z: 1 }); } S.keep('over', 'rain', .10, 1.15, X(TX)); if (!p.ovS && !(W.t < p.ovT) && W.seen(X(TX), 0)) { p.ovS = true; p.ovT = W.t + 45; V.say(['어? 물이 넘쳐요!', '물이 넘쳐요!', '첨벙!'], { pri: 0 }); } } else p.ovS = false; if (!ov) p.spill = Math.max(0, p.spill - dt * .03);
    if (p.spill > .3) for (const f of W.friends) if (f.mode === 'free' && !f.air && !f.ins && f.x > X(TX - 360 * p.spill) && f.x < X(TX + 380 * p.spill) && f.lane > 734 && !(f.slipT > W.t)) { f.slipT = W.t + 5; const d = chance(.5) ? 1 : -1; f.s.push(d * 760, -210); f.s.spin(d * 7); f.dizzy = .9; S.play('slide', { x: f.x, v: .5 }); f.say(['깜짝이야, 히히!', '히히!']); }
    const cu = p.tub.list.some(f => f.curled), up = p.cvT > W.t ? .96 : 0; for (const f of p.tub.list) { f.moY = f.pt('m', PM).y; this.bathing(p, f, dt); this.doze(f, f.mode === 'sleep' && p.tub.list.length > 2); f.zAdd = (cu ? (f.s.cx - X(TX)) * .001 - .5 : -.05 - Math.min(600, f.w) * .0014) + up; }   // 작은 친구가 앞에(웅크린 얼굴은 왼쪽이라 오른쪽 친구가 앞에) 와야 얼굴이 안 가려요. 뜬 장난감은 친구 앞에, 얼굴까지 솟으면 뒤로
    if (!w.off) for (const t of W.things) if (t.inW === w && !t.held && !t.isFriend) { this.wetting(p, t, dt); if (t.kind === 'food') this.soak(p, t, dt); t.avY = lerp(t.avY || t.y, t.y, Math.min(1, dt * 1.5)); for (const f of p.tub.list) { const d = t.x - f.s.cx, m = f.w * .36 + t.w * .4; if (Math.abs(d) < m) { t.vx += (d < 0 ? -1 : 1) * 420 * dt * (1 - Math.abs(d) / m + .3); if (t.avY - t.h < f.moY - 4) p.cvT = W.t + 1; } } const u = t.x - X(TX), e = 235 - t.w * .3; if (u > e - 30 || u < -e) t.vx -= (u > 0 ? u - e + 30 : u + e) * 26 * dt; }   // 떠 있는 것은 친구 앞을 비켜 옆으로, 수건 뒤로는 숨지 않게
    // 거품 더미도 친구 얼굴을 가리면 양옆으로 갈라져요
    for (const f of p.tub.list) { const y = f.moY + f.h * .04, r = f.w * .34; for (const q of w.foam) { const d = q.x - f.s.cx; if (Math.abs(d) < r && w.surf(q.x) - q.h - q.s * .5 < y) q.x = clamp(q.x + (d < 0 ? -1 : 1) * dt * 90, w.x0 + 14, w.x1 - 14); } }
    this.drip(p, dt); if (p.glit > 0) { p.glit = Math.min(24, p.glit - dt); if (p.vis && !w.off && chance(dt * 9)) FX.sparkle(X(TX + rnd(-270, 270)), w.y + rnd(4, 90), 1, 4, { c: [1, .93, .55] }); if (w.off) p.glit = 0; }
    if (p.rbow > 0) { p.rbow = w.off ? 0 : p.rbow - dt; if ((p.rbT = (p.rbT || 0) - dt) < 0) { p.rbT = .1; for (let i = 0; i < 4; i++) { const u = rnd(); w.dye(lerp(w.x0, w.x1, u), w.y + rnd(.1, 1) * w.level, 40, hue((u * .8 + 1 - W.t * .06 % 1) % 1), .34 * Math.min(1, p.rbow * .3)); } } }   // 무지개 물: 띠가 천천히 흘러가요
    if (p.jel > 0 || w.c < 500) { p.jel = w.off ? 0 : Math.min(18, p.jel - dt); const k = clamp(p.jel, 0, 1); w.c = lerp(520, 210, k); w.damp = lerp(.9965, .9996, k); w.lift = 1 + .22 * k; }   // 젤리 물: 느릿느릿 출렁출렁
    for (const f of W.friends) if (f.teeth) { const near = p.brush.held && Math.hypot(p.brush.x - f.s.cx, p.brush.y - f.s.cy) < f.h * .8; if (near) f.wide = Math.max(f.wide || 0, .3); f.wide = Math.max(0, (f.wide || 0) - dt); f.wideK = (f.wideK || 0) + ((f.wide > 0 ? 1 : 0) - (f.wideK || 0)) * Math.min(1, dt * 14); if (f.wide > 0) f.want1 = 2; if (!f.post) { f.post = R => f.teeth ? this.drawTeeth(f, R) : (f.post = null); } }
    if (w.dyed && p.murk) w.clean(dt * .07);   // 흙탕물은 가라앉아 저절로 맑아져요
    if (w.dyed && (p.mixT = (p.mixT || 0) - dt) < 0) { p.mixT = .8; const m = p.mixC = w.mix(); p.murk = Math.hypot(m.c[0] - MUD[0], m.c[1] - MUD[1], m.c[2] - MUD[2]) < .18; if (m.a > .55 && !p.said) { p.said = true; W.emit('dyed', w, m); } if (m.a < .2) p.said = false; }
  },
  // 물에 들어온 물건: 무거운 것은 꼬르륵 가라앉고, 눈덩이는 물을 차게 하고, 건져 올리면 물이 뚝뚝
  wetting(p, t, dt) {
    const w = p.water, L = p.wetL || (p.wetL = []); let s = L.find(q => q.t === t); if (!s) { const u = (t.tx && t.tx.url) || ''; L.push(s = { t, n: 0, f: t.floats, sink: t.floats && SINK.test(u) ? /cup/.test(u) ? 1.7 : .15 : 0, c: (STAIN.find(q => q[0].test(u)) || P1)[1] }); } s.n += dt; s.d = 1.7;
    if (s.sink && s.n > s.sink) { if (t.floats) { t.floats = false; S.play('glug', { x: t.x, v: .4, p: 1.15 }); FX.bubbles(t.x, t.y - 10, 5, { life: .9 }); for (const f of p.tub.list) { f.lookAt = t; W.after(1.6, () => { if (f.lookAt === t) f.lookAt = null; }, f); } } if (chance(dt * 1.6)) FX.add({ k: K.bubble, x: t.x + rnd(-.3, .3) * t.w, y: t.y - t.h * .6, vy: -70, s0: 5, s1: 13, life: .9, a: .8, wob: 8 }); }
    if (s.c && s.n < 5) w.dye(t.x, t.y - 10, 50, s.c, dt * .5); if (WIN && t.kind === 'snow' && !t.dn) warm(w, -dt * .055);
  },
  drip(p, dt) { const L = p.wetL, w = p.water; if (L) for (let i = L.length - 1; i >= 0; i--) { const s = L[i], t = s.t; if (t.dead) { L.splice(i, 1); continue; } if (t.inW === w && !t.held) continue; t.floats = s.f; if ((s.d -= dt) < 0 || t.hide) { L.splice(i, 1); continue; } if (chance(dt * 13 * s.d)) drop(t.x + rnd(-.35, .35) * t.w, t.y - 4, (t.vx || 0) * .3, 60, { s: 13, c: w.dyed ? w.tint(t.x, w.y + 20) : undefined }); } },
  // 셋이 함께 자면 웅크릴 자리가 없어 앉은 채 꾸벅꾸벅 자요(웅크리면 가운데 친구 얼굴이 가려요)
  doze(f, on) { if (on && f.curlT < .25) { f.curlT = .25; f.curlS = false; f.nod = f.chew = true; f.mouthTo = .35; f.s.want = Math.sin(W.t * .8 + f.H1) * .07; if (f.curled) { f.curl(false); f.s.squash(420); } } else if (!on && f.nod) { f.nod = f.chew = false; f.s.want = 0; } },
  // 욕조 속 친구: 진흙이 물에 풀리고, 때때로 첨벙거려요
  bathing(p, f, dt) {
    const w = p.water; if (w.off) return; f.tubT -= dt; f.mudQ = (f.mudQ || 0) - dt; if (f.mudQ < 0) { f.mudQ = .22; const e = f.dyN > 0 ? .02 : W.t - (f.scrT || -9) < .6 ? .20 : .10;   // 문지르는 동안에는 물속의 때도 더 잘 풀려요
      for (let i = 0; i < 4; i++) { const u = rnd(.12, .88), v = rnd(.3, 1), q = f.s.at(u, v, {}); if (q.y > w.surf(q.x) + 6) { const a = f.skin.wipe('paint', u, v, .17, e); f.skin.put('wet', u, v, .22, .3); if (a > .001) w.dye(q.x, q.y, 26, silt(f.dyN ? f.skin.lastC : null), Math.min(.5, a * 16)); f.skin.wipe('snow', u, v, .3, .9); } } const m = p.mixC; if (w.dyed && m && !p.murk && m.a > .45 && !(f.dyT > W.t) && !f.s.byHand && f.mud < .4) { f.dyT = W.t + .8; f.dyN = (f.dyN || 0) + 1; const u = rnd(.15, .85), v = rnd(.60, 1), q = f.s.at(u, v, {}), c = w.near(q.x, q.y) || m.c, M = Math.max(...c); if (M - Math.min(...c) > .22 * M) f.skin.put('paint', u, v, .13, .30, c); if (f.dyN === 7 && !(p.rbow > 0)) f.say(DYED(m.c), { again: 40 }); } }
    if (f.tubT < 0 && !f.s.byHand) { f.tubT = rnd(4, 9); const d = chance(.5) ? 1 : -1; if (chance(.5)) for (let i = 0; i < 5; i++) W.after(i * .16, () => { if (f.ins !== w || f.s.byHand || w.off) return; const x = f.s.cx + (i % 2 ? 1 : -1) * f.w * .4; w.poke(x, 190, 26); drop(x, w.surf(x) - 6, (i % 2 ? 1 : -1) * rnd(60, 260), -rnd(240, 420), { s: 12, no: f }); if (i % 3 === 0) S.play('splash', { x, v: .12, p: 1.35 }); f.s.wobble(i % 2 ? 90 : -90); }, f); else f.s.push(d * 200, -60); }
    // 문지르다 밀려난 친구는 수도꼭지와 샤워기를 가리지 않는 가운데로 스르르, 함께 앉으면 서로 얼굴이 보이게 조금씩 비켜 앉아요
    if (!f.s.byHand) { const L = p.tub.list, n = L.length, u = f.s.cx - p.X(TX), a = n > 2 ? 215 : n > 1 ? 165 : 105; let d = clamp(u, n > 1 ? 25 - a : -a - 30, a) - u; for (const o of L) if (o !== f && !o.s.byHand) { const x = f.s.cx - o.s.cx || L.indexOf(f) - L.indexOf(o), q = Math.min(f.w, o.w) * .5 + Math.max(f.w, o.w) * .17 - Math.abs(x); if (q > 0) d += Math.sign(x) * q; } f.s.push(-f.s.vcx * Math.min(1, dt * 2.2) + d * dt * 6, 0); } const on = !f.s.byHand || f.liftK > .5; f.bdK = lerp(f.bdK || 0, f.beard ? 1 : 0, Math.min(1, dt * 5)); f.liftK = clamp((f.liftK || 0) + (on && Math.abs(f.s.vcy) < 90 ? dt * 5 : -dt * 3), 0, 1); w.stir(f.s.cx, f.s.cy + f.h * .2, f.s.vcx, f.s.vcy, f.w * .4);
  },
  on: {
    // 큰 첨벙이면 화면 유리에도 물방울이 튀어요
    splash(p, w, x, k, th) { if (w === p.water && k > .75 && W.seen(x, 0) && !(p.glT > W.t)) { p.glT = W.t + 6; Glass.drops(6 + k * 7 | 0, w.tint(x, w.y + 20)); } if (w === p.water) for (const f of p.tub.list) if (f !== th && k > .4) { f.shut = .5; f.skin.put('wet', .5, .3, .4, .4); } },
    // 다 씻은 친구: 뽀득! 물든 물에 있어도 한동안은 다시 물들지 않아요
    clean(p, f) { f.dyT = W.t + 25; f.dyN = 0; if (p.tub.list.includes(f)) W.after(1.3, () => f.say('뽀득! 깨끗해졌다!', { again: 25 }), f); },
  },
  save(p) { const w = p.water, m = w.dyed && !w.off ? w.mix() : null; return { lv: Math.round(w.level), c: m && m.a > .15 ? [...m.c, m.a].map(v => +v.toFixed(2)) : undefined }; },
  load(p, d) { const v = +d.lv; if (v >= 0 && v <= p.water.max) p.water.level = p.water.to = v < 6 ? 0 : v; const c = d.c; if (v > 6 && Array.isArray(c) && c.length === 4 && c.every(q => q >= 0 && q < 2)) for (let i = 0; i < 12; i++) p.water.dye(p.X(TX - 275 + i * 50), 600, 70, c, c[3] * .8); },
};

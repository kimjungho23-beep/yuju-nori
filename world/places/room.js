// 방 공통: 벽·바닥 그림, 창문(시간과 날씨가 보임), 천장 등(톡하면 켜고 꺼짐), 방 사이 기둥
import { W, Prop, clamp, lerp, smooth, rnd } from '../core/world.js';
import { Sky } from '../core/sky.js';
import { FX, K } from '../core/fx.js';
import { S } from '../core/sound.js';
import { col } from '../core/gl.js';

export const FLOOR = 622;       // 벽과 바닥이 만나는 높이
// o: {bg:'그림', lamp:{x,y}, win:{x,y,w,h}, dark:[r,g,b] 불 껐을 때 밤 밝기, auto 밤에 저절로 켜짐}
// 등은 줄과 갓 둘레를 넉넉히 잡아 주되, 바로 옆 물건이나 옆방 가기에는 양보해요
export function roomInit(p, o) {
  p.edge = { z: 600, draw: R => edge(R, p.x) }; p.room = o; p.bgT = W.tex(o.bg); p.lampOn = false; p.lampK = 0; p.lampBy = 0;
  if (o.lamp) { p.lamp = W.add(new Prop({ x: p.X(o.lamp.x), y: o.lamp.y, w: 150, h: 120, ay: 0, z: 610, ghost: false })); p.lamp.hit = function (x, y) { const d = Math.abs(x - this.x), b = y - o.lamp.y - 24; return d < 80 && b < 106 && (d < 18 || Math.hypot(d, b) < 72 || -.96); }; p.lamp.draw = R => drawLamp(p, R, o.lamp); p.lamp.tap = () => { p.lampOn = !p.lampOn; p.lampBy = W.t; p.lamp.vr = .9; S.play('click', { x: p.lamp.x }); W.emit('lamp', p, p.lampOn); }; }
  if (o.win) { p.prep = R => pane(p, R); p.winT = W.tex('window'); p.wind = W.add(new Prop({ x: p.X(o.win.x), y: o.win.y + o.win.h, w: o.win.w, h: o.win.h, z: 560, bg: true })); p.wind.draw = () => { }; p.wind.tap = q => { S.play('tok', { x: q.x, v: .6 }); FX.ring(q.x, q.y, 80); W.emit('window', p, q); if (o.win.tap) o.win.tap(q); }; }
}
function drawLamp(p, R, L) {
  const x = p.X(L.x), k = p.lampK, r = p.lamp.rot || 0, X = x + Math.sin(r) * L.y, y = L.y; R.line([x, -10, (x + X) / 2 + Math.sin(r) * 12, y / 2, X, y], 3, 5, col(.98, .97, .95)); const c = lerp(.86, 1, k); FX.icon(K.ball, X, y + 34, 96, [c, lerp(.88, .96, k), lerp(.80, .74, k)]); FX.icon(K.ball, X, y - 6, 58, [.98, .80, .38], 1, 0, false, .5);
}
export function roomUpdate(p, dt) {
  const o = p.room, n = W.night, auto = o.auto === false ? false : n > .55; if (p.autoWas !== auto) { p.autoWas = auto; if (W.t - p.lampBy > 20 || !p.lampBy) p.lampOn = auto; } p.lampK += ((p.lampOn ? 1 : 0) - p.lampK) * Math.min(1, dt * 9);
  const d = o.dark || [.34, .38, .62], k = p.lampK, du = clamp(W.dusk, 0, 1) * (1 - n); p.amb[0] = lerp(lerp(1, d[0], n), 1, k); p.amb[1] = lerp(lerp(1 - du * .06, d[1], n), .975, k); p.amb[2] = lerp(lerp(1 - du * .14, d[2], n), lerp(1, .90, n), k);
}
// 방에 불이 켜져 있으면 방 안 빛의 방향과 색이 달라요
export const lampLight = (p, f) => { if (p.lampK < .2 || !p.room.lamp) return null; const dx = p.X(p.room.lamp.x) - f.s.cx, l = Math.hypot(dx, 400); return { x: dx / l, y: -400 / l, r: 1, g: .93, b: .74, rim: .30, spec: .10 }; };
// 창밖 풍경: 화면을 열기 전에 작은 판에 먼저 그려 둬요(world.js의 prep). 옆방 가장자리만 보일 때는 창이 화면 밖이라 안 그려요
function pane(p, R) { const o = p.room, w = o.win, PW = w.w * .86, PH = w.h * .85; if (!W.seen(p.X(w.x), w.w / 2 + 90)) return; if (!o.wT) o.wT = R.target(256, 256); R.into(o.wT, PW, PH, [.6, .85, 1, 1]); Sky.pane(R, 0, 0, PW, PH, p.amb); if (Sky.visit) Sky.visit(R, PW, PH); R.out(); }
export function roomBack(p, R) {
  const o = p.room, T = p.bgT; if (T.ready) { const m = Math.max(0, (1 - p.w / 1600) / 2); R.spr(T, p.x + p.w / 2, 400, p.w + 2, 800, p.crop || (p.crop = { uv: [m, 0, 1 - m, 1] })); } else R.rect(p.x, 0, p.w, 800, col(.9, .95, .97));
  if (o.win) { const w = o.win, x = p.X(w.x), X0 = x - w.w * .43, Y0 = w.y + w.h * .05, PW = w.w * .86, PH = w.h * .85; if (o.wT) arch(R, o.wT, X0, Y0, PW, PH); if (p.winT.ready) R.spr(p.winT, x, w.y + w.h / 2, w.w, w.h); if (Sky.white > .3 && Sky.winter) { FX.icon(K.foam, x - w.w * .30, w.y + w.h * .87, 60, [1, 1, 1], Sky.white, 0, false, .42); FX.icon(K.foam, x + w.w * .26, w.y + w.h * .87, 70, [1, 1, 1], Sky.white, .3, false, .4); } if (w.after) w.after(R); }
}
// 위가 둥근 창 모양으로 그림 넣기
const AP = new Float32Array(48); function arch(R, t, x, y, w, h) { const n = 15, r = w / 2; for (let i = 0; i < n; i++) { const a = Math.PI + Math.PI * i / (n - 1); AP[i * 2] = x + r + Math.cos(a) * r; AP[i * 2 + 1] = y + r + Math.sin(a) * r * .98; } AP[30] = x + w; AP[31] = y + h; AP[32] = x; AP[33] = y + h; R.fan(t, AP, 17, x, y, w, h); }
// 방 사이 기둥과 문턱: 서 있는 친구 뒤(얼굴을 가리지 않게). 문턱은 기둥 발에서 화면 앞까지 이어져 두 바닥이 만나는 금을 덮어요
export function wallEdge() { }
function edge(R, x, c = [.985, .97, .95]) {
  R.gradX(x - 24, -10, 14, FLOOR + 20, col(c[0] * .80, c[1] * .80, c[2] * .84), col(...c)); R.rect(x - 10, -10, 20, FLOOR + 20, col(...c)); R.gradX(x + 10, -10, 14, FLOOR + 20, col(...c), col(c[0] * .84, c[1] * .84, c[2] * .87)); R.gradX(x + 24, -10, 26, FLOOR + 10, col(.1, .1, .2, .16), col(.1, .1, .2, 0)); R.gradX(x - 50, -10, 26, FLOOR + 10, col(.1, .1, .2, 0), col(.1, .1, .2, .10));
  const y = FLOOR + 10, h = 808 - y; R.gradX(x + 24, y, 30, h, col(.2, .16, .14, .20), col(.2, .16, .14, 0)); R.gradX(x - 48, y, 24, h, col(.2, .16, .14, 0), col(.2, .16, .14, .14));
  R.gradX(x - 24, y, 14, h, col(.80, .60, .42), col(.96, .80, .60)); R.rect(x - 10, y, 20, h, col(.96, .80, .60)); R.gradX(x + 10, y, 14, h, col(.96, .80, .60), col(.78, .57, .39)); R.grad(x - 24, y, 48, 16, col(.3, .2, .12, .34), col(.3, .2, .12, 0));   // 문턱
  R.grad(x - 28, FLOOR - 12, 56, 22, col(c[0], c[1], c[2]), col(c[0] * .90, c[1] * .89, c[2] * .90)); R.rect(x - 28, FLOOR - 13, 56, 2, col(.62, .60, .66, .35));   // 기둥 받침
}

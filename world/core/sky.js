// 하늘: 시간(해·달·노을·별)과 날씨(맑음·비·눈·바람). 바깥과 창문이 같은 하늘을 봐요.
import { W, clamp, lerp, rnd, chance, smooth } from './world.js';
import { FX, K } from './fx.js';
import { S } from './sound.js';
import { col } from './gl.js';

const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const DAY = [[.30, .69, .97], [.76, .92, 1]], DUSK = [[.60, .46, .86], [1, .64, .60]], NIGHT = [[.075, .10, .32], [.24, .32, .66]];
export const Sky = {
  wet: 0, snow: 0, rainTo: 0, snowTo: 0, wind: 0, gust: 0, cover: 0, bow: 0, winter: false, stars: [], flash: 0,
  init() { for (let i = 0; i < 70; i++) this.stars.push({ u: Math.random(), v: Math.random() * .8, s: rnd(7, 17), p: rnd(6.28) }); const m = new Date().getMonth(); this.winter = m === 11 || m < 2; this.white = this.winter ? 1 : 0; },
  // 하늘 색(위, 아래). 나중에 빛 판(amb)이 곱해질 곳이면 div로 나눠서 미리 밝혀 둬요
  colors(div) { const n = W.night, d = clamp(W.dusk, 0, 1); let a = mix(DAY[0], NIGHT[0], n), b = mix(DAY[1], NIGHT[1], n); a = mix(a, DUSK[0], d * .75); b = mix(b, DUSK[1], d * .85); const c = this.cover * (1 - n * .5); a = mix(a, [.62, .70, .80], c * .6); b = mix(b, [.80, .85, .91], c * .6); if (div) { a = a.map((v, i) => Math.min(1, v / div[i])); b = b.map((v, i) => Math.min(1, v / div[i])); } return [a, b]; },
  rain(on, t = 14) { this.rainTo = on ? 1 : 0; this.rainT = t; if (on) this.snowTo = 0; else if (this.wet > .4) this.bow = 1; },
  snowfall(on, t = 30) { this.snowTo = on ? 1 : 0; this.snowT = t; if (on) this.rainTo = 0; },
  blow(v) { this.gust = clamp(this.gust + v, -900, 900); },
  update(dt) {
    this.rainN = (this.rainN || 0) + (this.rainTo - (this.rainN || 0)) * Math.min(1, dt * 1.4); this.snowN = (this.snowN || 0) + (this.snowTo - (this.snowN || 0)) * Math.min(1, dt * 1.2); if (this.rainTo && (this.rainT -= dt) < 0) this.rain(false); if (this.snowTo && (this.snowT -= dt) < 0) this.snowTo = 0;
    this.cover += (Math.max(this.rainN, this.snowN * .5) - this.cover) * Math.min(1, dt * 1.2); this.wet += ((this.rainN > .3 ? 1 : 0) - this.wet) * dt * (this.rainN > .3 ? .3 : .06); if (this.bow > 0 && this.rainN < .3) this.bow = Math.max(0, this.bow - dt / 26);
    this.gust *= Math.exp(-.8 * dt); this.wind = Math.sin(W.t * .31) * 26 + this.gust; FX.wind = this.wind;
    this.white += ((this.snowN > .4 || this.winter ? 1 : 0) - this.white) * dt * (this.snowN > .4 ? .16 : .05); this.white = clamp(this.white, 0, 1);
  },
  // 해와 달의 자리(0~1 화면 안 비율). 해는 6시~18시, 달은 18시~6시
  sun() { const t = (W.hour - 6) / 12; return { on: t > -.08 && t < 1.08, u: lerp(.08, .92, t), v: 1 - Math.sin(clamp(t, 0, 1) * Math.PI) * .86 }; },
  moon() { const h = W.hour < 12 ? W.hour + 24 : W.hour, t = (h - 18) / 12; return { on: t > -.08 && t < 1.08, u: lerp(.08, .92, t), v: 1 - Math.sin(clamp(t, 0, 1) * Math.PI) * .80 }; },
  drawStars(R, x, y, w, h, a = 1) { const n = W.night; if (n < .2) return; const k = smooth(.2, .9, n) * a * (1 - this.cover); for (const s of this.stars) { const t = .55 + .45 * Math.sin(W.t * 1.7 + s.p); FX.icon(K.spark, x + s.u * w, y + s.v * h, s.s * (.7 + .4 * t), [1, .97, .82], k * t, s.p, true); } },
  // 창문 속 하늘
  pane(R, x, y, w, h, div) {
    const [a, b] = this.colors(div); R.grad(x, y, w, h, col(...a), col(...b)); this.drawStars(R, x, y, w, h * .8); const s = this.sun(), m = this.moon(), r = Math.min(w, h) * .36; const T = W.tex('sky_sun'), M = W.tex('sky_moon'); if (s.on && T.ready && W.night < .9) R.spr(T, x + s.u * w, y + clamp(s.v, .12, 1.2) * h, r, r * T.h / T.w, { c: col(1, 1, 1, (1 - this.cover * .8) * (1 - W.night)) }); if (m.on && M.ready && W.night > .1) R.spr(M, x + m.u * w, y + clamp(m.v, .16, 1.2) * h, r * .8, r * .8 * M.h / M.w, { c: col(1, 1, 1, W.night) });
    const g = this.white > .5 ? [.93, .97, 1] : [.52, .80, .42], g2 = this.white > .5 ? [.78, .87, .97] : [.36, .67, .36], n = 14, tp = Sky.tp || (Sky.tp = new Float32Array(64)), bt = Sky.bt || (Sky.bt = new Float32Array(64)); for (let i = 0; i < n; i++) { const u = i / (n - 1); tp[i * 2] = bt[i * 2] = x + u * w; tp[i * 2 + 1] = y + h * (.80 - .10 * Math.sin(u * 5 + x * .01)); bt[i * 2 + 1] = y + h; } const k = div ? 1 : 1 - W.night * .6; R.strip(null, tp, bt, n, col(g[0] * k, g[1] * k, g[2] * k), col(g2[0] * k, g2[1] * k, g2[2] * k));
    // 창밖에 내리는 것
    if (this.snowN > .05) for (let i = 0; i < 16; i++) { const u = (i * .618 + Math.sin(W.t * .5 + i) * .03 + 1) % 1, v = (i * .377 + W.t * (.12 + i % 5 * .02)) % 1; FX.icon(K.ball, x + u * w, y + v * h, 6 + i % 4 * 2, [1, 1, 1], .9 * this.snowN); }
    if (this.rainN > .05) for (let i = 0; i < 14; i++) { const u = (i * .618) % 1, v = (i * .377 + W.t * 1.9) % 1; FX.icon(K.streak, x + u * w, y + v * h, 26, [.8, .92, 1], .5 * this.rainN); }
  },
};

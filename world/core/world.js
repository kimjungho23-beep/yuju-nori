// 세상: 장소가 한 줄로 이어지고, 물건과 친구가 그 안에서 살아요.
//  - 좌표: 높이 800, y는 아래로 커짐. 바닥은 앞뒤로 깊이가 있어서(band) 앞(아래)에 있을수록 나중에 그려요.
//  - Thing: 모든 것의 바탕. (x,y)는 '발' 자리(가운데 아래). lane은 서 있는 바닥 높이.
//  - 손가락: 톡(tap) / 끌기(drag) / 바닥 문지르기(surf: 눈밭·김) / 빈 곳. 화면은 방 안에서 움직이지 않고, 옮겨 갈 때 한 칸씩만 가요
import { GLR, H, col } from './gl.js';
import { FX, initFx, K } from './fx.js';
import { S } from './sound.js';
export { spare } from './sound.js';
import { initSkin, dot } from './skin.js';

export const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0], ease = t => t * t * (3 - 2 * t), smooth = (a, b, v) => ease(clamp((v - a) / (b - a), 0, 1)), chance = p => Math.random() < p;
export const G = 2500, STEP = 1 / 120;

// 오류를 기록과 껍데기에 알리기(던지지 않아서 그 장면의 나머지는 그대로 돌아가요)
export const tell = e => { if (self.reportError) self.reportError(e); else setTimeout(() => { throw e; }); };
export const W = {
  R: null, vw: 1280, len: 0, t: 0, dt: 0, n: 0, cam: { x: 0, v: 0, to: null, z: 1, cx: 0, cy: 400, shake: 0, sx: 0, sy: 0 },
  places: [], P: {}, things: [], friends: [], slots: [], tops: [], waters: [], bins: [], surfs: [], covers: [], ptr: new Map(), lights: [], timers: [],
  hour: 10, night: 0, dusk: 0, sun: { x: -.5, y: -.75 }, sky: { amb: [1, 1, 1] }, idle: 0, focus: null, paused: false, ui: null, hooks: {},

  init(canvas) { const R = this.R = new GLR(canvas); initFx(R); initSkin(R); this.shTex = R.fromPixels(dot(64, 1.5), 64, 64); this.lightT = R.target(320, 200); this.vw = R.vw; bindInput(canvas); addEventListener('resize', () => { R.resize(); this.vw = R.vw; this.cam.x = this.stopNear(this.cam.x); this.cam.to = null; }); return this; },
  tex(name) { return this.R.tex(name.includes('/') ? name : 'world/art/' + name + '.webp'); },

  // ---- 장소 ----
  addPlace(def) { const p = { ...def, x: this.len, w: def.w || 1280, def, things: [], amb: [1, 1, 1], ready: false, live: 0 }; p.X = v => p.x + v; p.band = def.band || [650, 760]; this.len += p.w; this.places.push(p); this.P[p.id] = p; return p; },
  placeAt(x) { for (const p of this.places) if (x < p.x + p.w) return p; return this.places[this.places.length - 1]; },
  here() { return this.placeAt(this.cam.x + this.vw / 2); },
  ambAt(x) { const L = this.places, i = L.indexOf(this.placeAt(x)), p = L[i], q = x - p.x < SEAM ? L[i - 1] : p.x + p.w - x < SEAM ? L[i + 1] : null; return q ? lerp((p.amb[0] + q.amb[0]) / 2, p.amb[0], clamp(Math.min(x - p.x, p.x + p.w - x) / SEAM, 0, 1)) : p.amb[0]; },   // 그 자리의 바탕 밝기(방 사이에서는 서서히)
  // 멈추는 자리(화면 가운데 x). 장소마다 def.stops(장소 안 x)를 적고, 없으면 가운데 하나
  go(id, ms = 750) { const p = typeof id === 'string' ? this.P[id] : id; if (!p) return; const L = this.stops().filter(s => s.p === p); if (L.length) this.camTo(L.reduce((a, b) => Math.abs(b.x - this.cam.x) < Math.abs(a.x - this.cam.x) ? b : a).x, ms); },
  camTo(x, ms = 750) { const c = this.cam; x = clamp(x, 0, Math.max(0, this.len - this.vw)); c.to = { a: c.x, b: x, t: 0, d: Math.max(.05, ms / 1000 * clamp(.55 + Math.abs(x - c.x) / 2600, .6, 1.4)) }; },
  stops() { if (this._st && this._sv === this.vw && this._sl === this.len) return this._st; const a = []; for (const p of this.places) for (const s of p.def.stops || [p.w / 2]) a.push({ x: clamp(p.x + s - this.vw / 2, 0, Math.max(0, this.len - this.vw)), p }); if (this.homeC !== undefined) a.push({ x: clamp(this.homeC - this.vw / 2, 0, Math.max(0, this.len - this.vw)), home: true, p: this.placeAt(this.homeC) }); a.sort((m, n) => m.x - n.x); const o = []; for (const s of a) { const q = o[o.length - 1]; if (!q || s.x - q.x > 60) o.push(s); else if (s.home) q.home = true; } this._sv = this.vw; this._sl = this.len; return this._st = o; },
  stopNear(x) { let b = 0, d = 1e9; for (const s of this.stops()) if (Math.abs(s.x - x) < d) { d = Math.abs(s.x - x); b = s.x; } return b; },
  // 옆으로 한 칸(dir -1/1). 갈 곳이 없으면 살짝 튕겨요
  step(dir, who) { const L = this.stops(), c = this.cam, at = c.to ? c.to.b : c.x; let i = L.findIndex(s => Math.abs(s.x - this.stopNear(at)) < 2); const n = L[i + dir]; if (!n) { if (!c.to) c.to = { a: c.x, b: c.x, t: 0, d: .3, wig: dir }; return false; } if (this.focus) this.zoom(0, 0, 1, false); this.camTo(n.x); this.stepT = this.t; S.play('whoosh', { v: .22, p: 1.1 }); this.emit('go', n, dir, who); return true; },
  goHome() { const h = this.stops().find(s => s.home) || this.stops()[0]; if (this.focus) this.zoom(0, 0, 1, false); this.camTo(h.x, 900); this.emit('go', h, Math.sign(h.x - this.cam.x)); },
  // 가까이 보기: (x,y)를 가운데로 z배
  zoom(x, y, z, on = true) { this.focus = on ? { x, y, z } : null; },
  sx(x) { return (x - this.cam.x); },
  seen(x, m = 200) { return x > this.cam.x - m && x < this.cam.x + this.vw + m; },
  shake(a) { this.cam.shake = Math.min(14, Math.max(this.cam.shake, a)); },

  // ---- 시간 약속 ---- after(초, 함수, 주인): 주인이 사라지면 안 불러요
  after(s, fn, own) { const o = { t: s, fn, own }; this.timers.push(o); return o; },
  cancel(o) { if (o) o.fn = null; },

  add(th, pl) { th.touT = this.t; th.place = pl || th.place || this.placeAt(th.x); this.things.push(th); if (th.isFriend) this.friends.push(th); th.dead = false; return th; },
  remove(th) { if (th.dead) return; th.dead = true; if (this.lead === th) this.lead = null; if (th.slot) th.leave(); if (th.ptr) { th.ptr.thing = null; th.ptr = null; } for (const p of this.ptr.values()) { if (p.thing === th) p.thing = null; if (p.wto === th) p.wto = null; } const f = a => { const i = a.indexOf(th); if (i >= 0) a.splice(i, 1); }; f(this.things); f(this.friends); if (th.free) th.free(); },
  slot(o) { const s = { pri: 0, hot: 0, in: null, pad: 24, ...o }; this.slots.push(s); return s; },
  top(o) { const t = { vx: 0, vy: 0, dz: 1e9, ...o }; this.tops.push(t); return t; },
  water(o) { this.waters.push(o); return o; },
  // 담기는 곳: {x0,x1,mouth(입구 y),bottom,wet,top(x),z,dz(th)→앞뒤 차례,take(th)→받을지,got(th),lost(th)}. 위에서 떨어지거나, 발끝이 입구 아래로 내려왔을 때 놓으면 안으로 들어가요
  bin(o) { this.bins.push(o); return o; },
  binAt(x, y, th) { const up = th && !th.isFriend ? Math.max(40, th.h / 2 + 2) : 40; for (const b of this.bins) if (!b.shut && x > b.x0 && x < b.x1 && y > b.mouth - up && y < b.bottom + 24 && (!b.take || b.take(th))) return b; return null; },
  binFall(th, x, y0, y1) { for (const b of this.bins) if (!b.shut && x > b.x0 && x < b.x1 && y0 <= b.mouth && y1 > b.mouth && (!b.take || b.take(th))) return b; return null; },
  unslot(s) { const i = this.slots.indexOf(s); if (i >= 0) this.slots.splice(i, 1); }, untop(t) { const i = this.tops.indexOf(t); if (i >= 0) { this.tops.splice(i, 1); t.off = true; } },

  // (x, 발높이 y)에서 아래로 떨어지면 무엇 위에 서는지. self는 자기 자신 빼기
  // cur: 지금 딛고 있는 윗면(눌려서 발이 파묻혀도 그대로 있어요), up: 올라가는 중(아래에서 위로는 윗면을 그냥 지나가요)
  under(x, y, lane, self, cur, up) {
    const p = this.placeAt(x); let gy = p.def.ground ? p.def.ground(p, x, lane) : lane, best = null;
    for (const t of this.tops) { if (x < t.x0 || x > t.x1 || t.off || t.own === self || (t.no && t.no(self))) continue; const ty = t.fy ? t.fy(x) : t.y; if (ty >= y - (t === cur ? (t.tol || 14) + 64 : up ? -2 : t.tol || 14) && ty < gy) { gy = ty; best = t; } }
    return best ? { y: gy, top: best } : { y: gy, top: null };
  },
  // 손을 놓은 발 자리에서 설 바닥 깊이(lane) 고르기
  bandOf(x) { const p = this.placeAt(x); return p.bandAt ? p.bandAt(x) : p.band; },   // 그 자리에서 설 수 있는 앞뒤 줄 [뒤, 앞](욕조·식탁 앞은 더 앞줄부터)
  laneFor(x, y, th) { const p = this.placeAt(x), b = p.bandAt ? p.bandAt(x) : p.band; return y >= b[0] ? clamp(y, b[0], b[1]) : clamp(th && th.lane || lerp(b[0], b[1], .45), b[0], b[1]); },
  // 놓을 자리 찾기
  slotFor(th, x, y) { let best = null, bs = 1e9; for (const s of this.slots) { if (s.off || !s.accept || (s.in && s.in !== th && !s.many)) continue; const m = s.pad, dx = Math.max(s.x - m - x, 0, x - s.x - s.w - m), dy = Math.max(s.y - m - y, 0, y - s.y - s.h - m); if (dx || dy) continue; if (!s.accept(th)) continue; const d = Math.hypot(x - s.x - s.w / 2, y - s.y - s.h / 2) - s.pri * 1000; if (d < bs) { bs = d; best = s; } } return best; },
  // 떨어지던 물방울이 닿은 물(욕조처럼 담긴 물도 수면에서 받아요. 친구가 헤엄칠 물은 waterAt)
  poolAt(x, y, vy) { const w = this.waterAt(x, y); if (w) return w; if (vy > 0) for (const b of this.bins) if (b.poke && b.level > 6 && x > b.x0 && x < b.x1) { const t = b.top(x); if (y > t && y < t + 44) return b; } return null; },
  waterAt(x, y) { for (const w of this.waters) if (!w.off && x > w.x0 && x < w.x1 && y > w.top(x) && y < w.bottom + 30) return w; return null; },
  friendAt(x, y, no) { let b = null, z = -1e9; for (const f of this.friends) if (f !== no && !f.hide && f.z >= z && f.hit(x, y)) { b = f; z = f.z; } return b; },
  near(x, y, r, f) { let b = null, bd = r; for (const t of f ? this.things : this.friends) { if (f && !f(t)) continue; const d = Math.hypot(t.x - x, (t.y - (t.h || 0) / 2) - y); if (d < bd) { bd = d; b = t; } } return b; },
  light(x, y, r, c, a = 1) { this.lights.push(x, y, r, c[0] * a, c[1] * a, c[2] * a); },
  // t: 받치는 윗면. 좁은 선반이나 친구 머리 위에서는 그 폭 밖으로 안 번져요
  shadow(x, y, w, a = .3, h, t) { h = h || Math.max(14, w * .2); if (t) { const l = Math.max(x - w / 2, t.x0), r = Math.min(x + w / 2, t.x1); if (!(r > l)) return; x = (l + r) / 2; w = r - l; } if (a > .01) this.R.spr(this.shTex, x, y, w, h, { c: col(.02, .05, .12, a) }); },
  // 듣는 쪽 하나가 틀려도 다른 듣는 쪽과 손 떼기 같은 다음 일은 이어져요
  emit(ev, ...a) { for (const p of this.places) if (p.def.on && p.def.on[ev]) try { p.def.on[ev](p, ...a); } catch (e) { console.error('알림 ' + ev, e); } const h = this.hooks[ev]; if (h) for (const f of h) try { f(...a); } catch (e) { console.error('알림 ' + ev, e); } },
  on(ev, f) { (this.hooks[ev] || (this.hooks[ev] = [])).push(f); },

  // ---- 한 장면 앞으로 ----
  // 물건 하나가 말썽이어도(오류) 마을은 멈추지 않아요: 그것만 건너뛰고, 1초쯤 내리 그러면 치워요. 치울 수 없는 가구나 방이면 오류를 그대로 알려서 껍데기가 앱을 다시 켜게 해요(shell.js의 watchErr)
  oops(t, e) { t.badN = this.t - (t.badT || -9) < .12 ? t.badN + 1 : 1; t.badT = this.t; if (t.badN === 1) tell(e); else if (t.badN > 60) { if (t.isFriend || t instanceof Item) { t.badN = 0; try { this.remove(t); } catch (x) { tell(x); } } else tell(e); } },
  tick(dt) {
    this.dt = dt; this.t += dt; this.n++; this.idle += dt; S.ear = this.cam.x + this.vw / 2; S.wide = this.vw; this.edge = 0;
    for (let i = this.timers.length - 1; i >= 0; i--) { const o = this.timers[i]; if (!o.fn || (o.own && o.own.dead)) { this.timers.splice(i, 1); continue; } o.t -= dt; if (o.t <= 0) { this.timers.splice(i, 1); const f = o.fn; o.fn = null; try { f(); } catch (e) { tell(e); } } }
    if (this.n === 40) { this.pickAt(-1e4, -1e4); this.pickNear(-1e4, -1e4, 1); }   // 누른 것 찾기를 미리 한 번 해 둬요(처음 하는 셈은 느려서 첫 손길에 멈칫해요)
    this.skyTick(dt); this.camTick(dt); inputTick(dt); this.follow();
    // 화면에 정말 걸친 방만 그려요(욕실에 서 있을 때 10점 옆의 마당과 부엌까지 통째로 그리던 일). 흔들리거나 가까이 보거나 옮겨 가는 동안만 조금 넉넉히. 기둥(edge)은 방 금에서 삐져나와 있어서 따로 넉넉히 봐요
    const x0 = this.cam.x, x1 = x0 + this.vw, mg = this.cam.to || this.cam.z > 1.002 || this.cam.shake > .1 ? 62 : 2; for (const p of this.places) { p.near = this.seen(p.x + p.w / 2, p.w / 2 + 500); p.vis = p.x < x1 + mg && p.x + p.w > x0 - mg; p.by = p.x < x1 + 62 && p.x + p.w > x0 - 62; if (p.def.update && (p.near || p.def.always)) try { p.def.update(p, dt); } catch (e) { this.oops(p, e); } }
    for (const s of this.slots) s.hot += ((s.want ? 1 : 0) - s.hot) * Math.min(1, dt * 12), s.want = false;
    for (let i = 0; i < this.things.length; i++) { const t = this.things[i]; try { t.update(dt); } catch (e) { this.oops(t, e); } if (this.things[i] !== t) i--; }   // 스스로 사라진 것이 있으면 뒤의 것이 당겨져 와요
    const n = Math.max(1, Math.ceil(Math.min(.05, dt) / STEP - .05)), h = Math.min(.05, dt) / n, A = this.pl || (this.pl = []); let m = 0; for (const t of this.things) { const f = t.phys; if (f && !(f === still.phys && still(t))) A[m++] = t; } A.length = m; for (let k = 0; k < n; k++) for (let i = 0; i < m; i++) { const t = A[i]; if (!t.dead) try { t.phys(h); } catch (e) { this.oops(t, e); } }   // 한 장면을 똑같은 걸음으로 나눠요(90번 화면에서도 움직임이 고르게). 붙박이와 가만히 잠든 물건은 처음에 한 번만 걸러요
    FX.update(dt); S.update(dt); if ((this.gapT = (this.gapT || 0) - dt) < 0) { this.gapT = 1.5; this.ungap(); }
  },
  // 방과 방 사이, 어느 화면에서도 안 보이는 좁은 틈에 멈춘 물건은 안 볼 때 가까운 화면 안쪽으로 옮겨요(다시는 못 만지게 되지 않게)
  ungap() { const L = this.stops(); for (const t of this.things) { if (!(t instanceof Item) || !t.on || t.held || t.slot || t.ins || t.fixed || t.hide || t.drag === false || this.seen(t.x, 60)) continue; let d = 1e9, to = t.x; for (const s of L) { const x = clamp(t.x, s.x + 40, s.x + this.vw - 40), e = Math.abs(x - t.x); if (e < d) { d = e; to = x; } } if (d > 24) { t.x = to; t.sleep = 0; } } },
  skyTick(dt) {
    if (this.hourTo !== undefined) { let d = this.hourTo - this.hour; d -= 24 * Math.round(d / 24); const s = Math.min(1, dt * 1.6); this.hour = (this.hour + d * s + 24) % 24; if (Math.abs(d) < .04) { this.hour = this.hourTo; this.hourTo = undefined; } }
    const h = this.hour; this.night = h > 12 ? smooth(17.6, 20, h) : 1 - smooth(4.4, 6.8, h); this.dusk = Math.max(0, 1 - Math.abs(h - 18.1) / 1.9) + Math.max(0, 1 - Math.abs(h - 5.9) / 1.5) * .8;
    const n = this.night, d = this.dusk; this.sky = this.sky || {}; this.sky.amb = [lerp(lerp(1, .36, n), 1, d * .0) * (1 - d * .02), lerp(1, .42, n) * (1 - d * .13), lerp(1, .70, n) * (1 - d * .24)];
    this.sun = { x: -.55 + .5 * Math.sin(this.t * .05), y: -.75 };
  },
  camTick(dt) {
    const c = this.cam;
    if (c.to) { const o = c.to; o.t += dt / o.d; const k = o.t >= 1 ? 1 : ease(o.t); c.x = lerp(o.a, o.b, k) + (o.wig ? Math.sin(o.t * Math.PI) * 34 * o.wig : 0); if (o.t >= 1) { c.x = o.b; c.to = null; this.emit('arrive'); } }
    c.shake *= Math.exp(-7 * dt); if (c.shake < .05) c.shake = 0; const a = c.shake; c.sx = Math.sin(this.t * 71) * a; c.sy = Math.cos(this.t * 83) * a * .8;
    const f = this.focus, z = f ? f.z : 1; c.z += (z - c.z) * Math.min(1, dt * 5); if (Math.abs(c.z - z) < .002) c.z = z; c.f = (c.f || 0) + ((f ? 1 : 0) - (c.f || 0)) * Math.min(1, dt * 5); if (f) { c.cx = f.x; c.cy = f.y; }
  },
  // 유주가 옆으로 휙 던진 것이 옆방으로 날아가면 화면도 따라가요. 어지럽지 않게 한 번 따라간 뒤 8초는 쉬어요
  follow() {
    const q = this.fly, c = this.cam; if (!q || c.to) return; const t = q.th, f = t.isFriend, x = f ? t.s.cx : t.x, e = x > c.x + this.vw - 40 ? 1 : x < c.x + 40 ? -1 : 0; if (this.t - q.t > 1.6 || t.dead || t.hide || t.ptr || t.slot || t.ins) { this.fly = null; return; }
    if (!e || !((f ? t.s.vcx : t.vx) * e > 120)) return; this.fly = null; if (this.t - (this.flyT || -99) > 8 && !this.focus && !this.busy(.5) && this.step(e, t)) this.flyT = this.t;
  },
  // 지금 보이는 네모(흔들림은 빼고)
  calcView() { const c = this.cam; let x = c.x, y = 0, w = this.vw, h = H; if (c.z > 1.002) { w = this.vw / c.z; h = H / c.z; const k = c.f; x = lerp(x + (this.vw - w) / 2, clamp(c.cx - w / 2, c.x - 60, c.x + this.vw - w + 60), k); y = lerp((H - h) / 2, clamp(c.cy - h / 2, 0, H - h), k); } return { x, y, w, h }; },

  draw() {
    const R = this.R, c = this.cam, v0 = this.view = this.calcView(), w = v0.w, h = v0.h, x = clamp(v0.x + c.sx, 0, Math.max(0, this.len - w)), y = Math.min(v0.y + c.sy, H - h); this.prep(R); this.bake(R, x, y, w, h); this.lights.length = 0; R.begin(0, 0, .55, .8, .95); R.setView(x, y, w, h);
    for (const p of this.places) if (p.vis && p.def.back) try { p.def.back(p, R); } catch (e) { this.oops(p, e); }
    const L = this.dl || (this.dl = []); L.length = 0; for (const t of this.things) if (!t.hide && t.x > c.x - 420 && t.x < c.x + this.vw + 420) L.push(t);
    for (const p of this.places) { if (p.vis && p.layers) for (const l of p.layers) L.push(l); if (p.by && p.edge) L.push(p.edge); } L.push(FXB, FXF); L.sort((a, b) => a.z - b.z);
    for (const t of L) try { t.draw(R); } catch (e) { this.oops(t, e); } for (const t of L) if (t.isFriend) { const k = 1 - this.ambAt(t.s.cx); if (k > .08) this.light(t.s.cx, t.s.cy - t.h * .12, t.w * .78, MOONL, k * (t.mode === 'sleep' ? .55 : 1)); }   // 밤에도 친구 얼굴은 은은히 밝게
    for (const p of this.places) if (p.vis && p.def.front) try { p.def.front(p, R); } catch (e) { this.oops(p, e); }
    if (this.dark) { const gl = R.gl; R.flush(); gl.blendFunc(gl.DST_COLOR, gl.ZERO); R.spr(this.lightT, x + w / 2, y + h / 2, w, h, { uv: [0, 0, 1, 1] }); R.flush(); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
    for (const p of this.places) if (p.vis && p.def.glow) try { p.def.glow(p, R); } catch (e) { this.oops(p, e); } FX.draw(2); for (const t of L) if (t.over) try { t.over(R); } catch (e) { this.oops(t, e); }
    if (this.glass && this.glass.dirty) { R.setView(0, 0, this.vw, H); this.glass.draw(R); } if (this.ui) { R.setView(0, 0, this.vw, H); this.ui.draw(R); } R.flush();
  },
  // 창밖·거울처럼 다른 판에 그려 두는 것은 화면을 열기 전에 몰아서 해요: 태블릿 그래픽 칩은 화면을 그리다 말고 다른 판에 갔다 오면 화면을 통째로 내보냈다 다시 읽어요. 장소는 p.prep(R), 물건은 prep(R)
  prep(R) { for (const p of this.places) if (p.vis && p.prep) try { p.prep(R); } catch (e) { this.oops(p, e); } for (const t of this.things) if (t.prep && !t.hide && this.seen(t.x, t.w / 2 + 90)) try { t.prep(R); } catch (e) { this.oops(t, e); } },
  // 빛 판: 장소마다 바탕 밝기를 깔고 등불을 더한 작은 판을 미리 구워 두었다가 화면에 곱해요(등불은 한 장면 전 것)
  bake(R, x, y, w, h) {
    if (w > this.vw - .01) for (const c of this.covers) try { c.bake(R, x, w); } catch (e) { this.oops(c, e); }   // 눈밭·진흙은 바뀐 자리만 미리 구워 둬요(cover.js)
    let dark = false; for (const p of this.places) if (p.vis && (p.amb[0] < .995 || p.amb[1] < .995 || p.amb[2] < .995 || p.lit && this.night >= .04 && this.lights.length)) dark = true; this.dark = dark;   // 바탕이 다 밝으면 등불을 더해도 1을 넘지 못해서(그대로) 화면 전체를 곱하는 일을 건너뛰어요
    if (!dark) return; const gl = R.gl, T = this.lightT;
    R.into(T, w, h, [1, 1, 1, 1]); R.setView(x, y, w, h, true); gl.blendFunc(gl.ONE, gl.ZERO); for (const p of this.places) if (p.vis) { R.rect(p.x - 1, y - 10, p.w + 2, h + 20, col(p.amb[0], p.amb[1], p.amb[2])); if (p.lit) { R.flush(); p.lit(p, R); } }
    // 두 방의 밝기가 다르면 기둥 좌우에서 서서히 섞어요(기둥과 지나가는 친구가 반씩 갈리지 않게)
    R.flush(); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); for (let i = 1; i < this.places.length; i++) { const a = this.places[i - 1].amb, b = this.places[i].amb, X = this.places[i].x; if (X < x - SEAM || X > x + w + SEAM || Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < .02) continue; const m = [0, 1, 2].map(k => (a[k] + b[k]) / 2), c0 = col(m[0], m[1], m[2], 0), c1 = col(m[0], m[1], m[2]); R.gradX(X - SEAM, y - 10, SEAM, h + 20, c0, c1); R.gradX(X, y - 10, SEAM, h + 20, c1, c0); }
    R.flush(); gl.blendFunc(gl.ONE, gl.ONE);
    const A = this.lights; for (let i = 0; i < A.length; i += 6) R.spr(FX.tex, A[i], A[i + 1], A[i + 2] * 2, A[i + 2] * 2, { uv: [4 / 8 + .001, 2 / 8 + .001, 5 / 8 - .001, 3 / 8 - .001], c: col(Math.min(1, A[i + 3]), Math.min(1, A[i + 4]), Math.min(1, A[i + 5])) }); R.out(); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  },
};
const MOONL = [.78, .62, .16], SEAM = 130;
const FXB = { z: 595, draw() { FX.draw(0); } }, FXF = { z: 3000, draw() { FX.draw(1); } };

// ================= 손가락 =================
export class Ptr { constructor(id, x, y) { this.id = id; this.x = this.x0 = this.lx = x; this.y = this.y0 = this.ly = y; this.t = 0; this.vx = this.vy = 0; this.dx = this.dy = 0; this.moved = false; this.mode = 'press'; this.thing = null; this.path = 0; this.rest = 0; } }
let cvs;
const toW = (e) => { const r = cvs.getBoundingClientRect(), v = W.view || { x: W.cam.x, y: 0, w: W.vw, h: H }, sx = (e.clientX - r.left) / r.width, sy = (e.clientY - r.top) / r.height; return [clamp(v.x, 0, Math.max(0, W.len - v.w)) + sx * v.w, v.y + sy * v.h, sx * W.vw, sy * H]; };   // 세상 끝에서 튕겨도 그려진 자리(draw)와 같게
function bindInput(c) {
  cvs = c; c.addEventListener('pointerdown', e => { e.preventDefault(); if (e.button > 0) return; try { c.setPointerCapture(e.pointerId); } catch { } const q = toW(e); W.down(e.pointerId, ...q); }, { passive: false });
  c.addEventListener('pointermove', e => { if (!W.ptr.has(e.pointerId)) return; const L = e.getCoalescedEvents ? e.getCoalescedEvents() : null; if (L && L.length > 1) for (const k of L) W.move(e.pointerId, ...toW(k)); else W.move(e.pointerId, ...toW(e)); });
  c.addEventListener('pointerup', e => W.up(e.pointerId, false)); c.addEventListener('pointercancel', e => W.up(e.pointerId, true)); c.addEventListener('lostpointercapture', e => { if (W.ptr.has(e.pointerId)) W.up(e.pointerId, true); });
  for (const n of ['contextmenu', 'selectstart', 'dragstart', 'gesturestart']) c.addEventListener(n, e => e.preventDefault());
}
// 누른 자리에서 가장 위에 있는 것. bg: 배경 같은 큰 물건(가까운 친구·장난감에 양보)
W.pickAt = function (x, y, all) { let b = null, bs = -1e9; for (const t of this.things) { if (t.dead || t.hide || t.ghost || !t.hit || (t.bg && !all)) continue; const s = t.hit(x, y); if (s === false || s === undefined) continue; const v = t.z + (s === true ? 0 : s); if (v >= bs) { bs = v; b = t; this.pickS = s; } } return b; };
// 살짝 빗나간 손가락: 가까운 친구나 장난감을 대신 잡아 줘요
W.pickNear = function (x, y, m) { let b = null, bd = m; for (const t of this.things) { if (t.dead || t.hide || t.ghost || t.bg || t.drag === false && !t.isFriend || !t.hit) continue; const cx = t.isFriend ? t.s.cx : t.x, cy = t.isFriend ? t.s.cy : t.y - t.h / 2, d = Math.hypot(Math.max(0, Math.abs(x - cx) - t.w * .4), Math.max(0, Math.abs(y - cy) - t.h * .42)); if (d < bd && d < (t.reach || 999)) { bd = d; b = t; } } return b; };   // reach: 이 물건만 더 가까이 눌러야 잡히게(하늘의 해·구름)
// 들고 다니는 물건은 한 손가락만 끌어요(친구는 여러 손가락, 붙박이는 원래대로). 이미 들려 있는 것에 닿은 손가락은 빼앗지 않고 곁에서 기다리다가(mode 'wait'),
// 먼저 든 손을 떼면 떨어뜨리지 않고 이어받아요(손 바꿔 들기)
const lifted = t => t.held && !t.isFriend && t.drag !== false && (t.carry !== false || t instanceof Item);
const holder = t => { if (lifted(t)) for (const p of W.ptr.values()) if (p.thing === t && p.mode === 'drag' && !p.rub) return p; return null; };
// 얹힌 손: s초 넘게 가만히 있고 아무것도 안 든 손가락. 방을 넘기거나 말할 때는 없는 셈 쳐요
const idle = (p, s) => p.rest > s && !(p.mode === 'drag' && !p.rub && p.thing && p.thing.held) && p.mode !== 'wait' && p.mode !== 'ui';
// 얹힌 손이 조금 떨리는 것은 문지르기로 세지 않아요
const calm = (p, f) => { const r = W.rubT; f(); if (p.rest > .15) W.rubT = r; };
W.busy = function (s) { for (const p of this.ptr.values()) if (!idle(p, s)) return true; return false; };
// 끌기 시작(끌리지 않는 것이면 swipe)
const lift = (p, t) => { if (t.drag !== false && (!t.canDrag || t.canDrag(p))) { if (holder(t)) { waitFor(p, t, true); return; } p.mode = 'drag'; p.nil = t.inert && t.inert(p) ? t : null; if (t.dragStart) t.dragStart(p); if (p.thing === t && lifted(t)) { t.ptr = p; for (const q of W.ptr.values()) if (q !== p && q.thing === t && q.mode === 'press' && (!t.canDrag || t.canDrag(q))) waitFor(q, t, true); } } else p.mode = 'swipe'; };
// 옆으로 곧게 휙 던졌는지(문지르다 놓친 것, 거품과 눈덩이는 빼고)
const flung = (p, t) => { const d = p.ux - p.ux0; return (t.isFriend || t instanceof Item && t.kind !== 'lump' && t.kind !== 'snow') && Math.abs(p.vx) > Math.max(600, Math.abs(p.vy)) && d * p.vx > 0 && p.path < Math.abs(d) * 2.5; };
// 잡은 것을 놓고 빈손으로
const letGo = p => { const t = p.thing, d = p.mode === 'drag'; p.thing = null; p.mode = 'empty'; p.gone = p.moved = true; if (!t) return; if (d && t.dragEnd) t.dragEnd(p, true); if (t.ptr === p) { t.ptr = null; for (const q of W.ptr.values()) if (q.thing === t) t.ptr = q; } if (typeof t.up === 'function') t.up(p, true); };
const waitFor = (p, t, quiet) => { p.mode = 'wait'; p.wto = t; p.thing = p.sf = null; if (quiet) return; t.touT = W.t; if (t.boing) t.boing(5); S.play(t.sndTap || t.snd || 'tap', { x: t.x, v: .35, gap: .05 }); FX.ring(p.x, p.y, 58, [1, 1, 1], .24, .42); };
const pass = (p, t) => { let q = holder(t), d = 260; if (q) { t.ptr = q; return true; } for (const o of W.ptr.values()) if (o.mode === 'wait' && o.wto === t) { const l = Math.hypot(o.x - t.x, o.y - t.y + t.h / 2); if (l < d) { d = l; q = o; } } if (!q) return false; q.wto = null; q.thing = t; t.ptr = q; q.again = q.moved = true; q.mode = 'drag'; if (t.down) t.down(q); if (t.dragStart) t.dragStart(q); return true; };
W.down = function (id, x, y, ux, uy) {
  if (!isFinite(x + y)) return; if (this.paused || this.locked) { if (this.locked) this.emit('locked', x, y); return; } const was = this.idle; this.idle = 0; this.hx = x; if (this.ptr.has(id)) this.up(id, true); const p = new Ptr(id, x, y); p.ux = p.ux0 = p.lux = p.rx = ux; p.uy = p.uy0 = p.luy = p.ry = uy; p.idle = was; this.ptr.set(id, p); this.touches = (this.touches || 0) + 1;
  if (this.ui && this.ui.down && this.ui.down(p)) { p.mode = 'ui'; return; }
  if (this.grabber && this.grabber.down(p)) { p.mode = 'own'; p.own = this.grabber; return; }
  // 끌다가 손이 잠깐 떨어진 것: 0.5초 안에 가까이 다시 닿으면 그대로 이어서 들어요
  const L = this.last; if (L && !L.th.dead && !L.th.hide && !L.th.ghost && !L.th.ptr && this.t - L.t < .5 && Math.min(Math.hypot(ux - L.ux, uy - L.uy), Math.hypot(x - (L.th.isFriend ? L.th.s.cx : L.th.x), y - (L.th.isFriend ? L.th.s.cy : L.th.y))) < 140 && (!L.th.slot)) { this.last = null; const t = L.th; p.thing = t; t.ptr = p; t.touT = this.t; p.again = true; if (t.down) t.down(p); p.moved = true; p.mode = 'drag'; if (t.dragStart) t.dragStart(p); return; }
  let t = this.pickAt(x, y), sf = null; const e = y < 640 && this.places.find(q => q.edge && Math.abs(x - q.x) < 34);
  p.near = !t || this.pickS === -.96 && Math.max(Math.abs(x - t.x) - t.w / 2, t.y - t.h - y, y - t.y) > 14;   // 정확히 누른 것이 아니라 가까워서 대신 잡힌 것
  if (e && (!t || t.z < e.edge.z)) { t = null; p.near = true; p.side = ux < this.vw / 2 ? -1 : 1; }   // 방 사이 기둥: 덜 보이는 쪽으로 가는 문
  if (!t) { for (const s of this.surfs) if (!s.off && s.hit(x, y)) sf = s; t = this.pickNear(x, y, sf ? 16 : 76); if (t) sf = null; } if (!t && !sf) { if (!p.side) t = this.pickAt(x, y, true); p.near = false; }
  if (t && holder(t)) { waitFor(p, t); return; }
  this.emit('down', p, t); if (!t || !t.isFriend) FX.ring(x, y, 58, [1, 1, 1], .24, .42); if (t) { p.thing = t; t.ptr = p; t.touT = this.t; if (t.down) t.down(p); return; }
  if (sf) { p.mode = 'surf'; p.sf = sf; if (sf.down) sf.down(p); return; }
  p.mode = 'empty'; S.play('tap', { x, v: .4, p: 1.1, gap: .05 });
};
// 지금 손가락을 다른 물건으로 넘겨줘요(거품 떠 올리기, 눈 뭉치기 등)
W.give = function (p, t) { const o = p.thing, h = holder(t); if (o && o !== t) { if (o.ptr === p) o.ptr = null; if (o.dragEnd && p.mode === 'drag') o.dragEnd(p, true); } if (h && h !== p) { waitFor(p, t); return t; } p.thing = t; p.sf = null; t.ptr = p; t.touT = W.t; p.moved = true; p.mode = 'drag'; if (t.down) t.down(p); if (t.dragStart) t.dragStart(p); return t; };
W.move = function (id, x, y, ux, uy) {
  const p = this.ptr.get(id); if (!p || !isFinite(x + y)) return; if (p.rest < 1.5) { this.idle = 0; this.hx = x; } p.path += Math.hypot(ux - p.ux, uy - p.uy); p.x = x; p.y = y; p.ux = ux; p.uy = uy; if (p.mode === 'ui') { this.ui.move && this.ui.move(p); return; } if (p.mode === 'own') { calm(p, () => p.own.move(p)); return; } if (p.mode === 'surf' || p.mode === 'empty') { if (p.path > 12) p.moved = true; return; }
  const t = p.thing; if (!t) return; if (!p.moved && Math.hypot(ux - p.ux0, uy - p.uy0) > (p.near ? Math.max(11, t.slop || 0) : t.slop || 11)) { p.moved = true; if (p.near && t.drag !== false && p.t < .2 && Math.abs(ux - p.ux0) > Math.abs(uy - p.uy0)) p.mode = 'slide'; else lift(p, t); }   // slide: 옆으로 미는 손일 수도 있으니 집기 전에 잠깐 지켜봐요
};
W.up = function (id, cancel) {
  const p = this.ptr.get(id); if (!p) return; this.ptr.delete(id); if (p.mode === 'ui') { this.ui.up && this.ui.up(p, cancel); return; } if (p.mode === 'own') { p.own.up(p, cancel); return; }
  if (p.mode === 'surf') { if (p.sf.up) p.sf.up(p, cancel); if (!p.moved && !cancel && p.sf.tap) p.sf.tap(p); return; }
  // 톡하다 손가락이 조금 미끄러진 것도 톡이에요(친구, 붙박이, 빈 곳). 겨눈 곳은 처음 닿은 자리
  if (!cancel && p.moved && p.t < .8 && p.path < 90 && Math.hypot(p.ux - p.ux0, p.uy - p.uy0) < 48 && (p.mode === 'swipe' || p.mode === 'slide' || p.mode === 'empty' && p.ux0 > 96 && p.ux0 < this.vw - 96 || p.mode === 'drag' && p.rub && p.t < .5 && p.thing && p.thing.isFriend && p.thing.hit(p.x, p.y))) { if (p.mode !== 'empty') p.mode = 'press'; p.moved = p.near = false; p.x = p.x0; p.y = p.y0; p.ux = p.ux0; p.uy = p.uy0; }
  if (p.mode === 'empty') { if (!p.moved && !cancel) this.tapEmpty(p); return; }
  let t = p.thing; if (!t) { const w = p.mode === 'wait' && !cancel && p.path < 12 && p.t < .5 && p.wto; if (w && w.tap && holder(w)) { this.emit('tap', w, p); w.tap(p); } return; } if (p.mode === 'slide') { if (cancel) p.mode = 'swipe'; else { lift(p, t); t = p.thing; if (!t) return; if (t.held && !t.isFriend) t.vx = p.vx; } } if (p.mode === 'drag' && !p.rub && lifted(t) && pass(p, t)) return; if (t.ptr === p) { t.ptr = null; for (const q of this.ptr.values()) if (q.thing === t) t.ptr = q; } this.mine = { th: t, t: this.t }; if (p.mode === 'drag') { if (t.dragEnd) t.dragEnd(p, cancel); if (!cancel && flung(p, t)) this.fly = { th: t, t: this.t }; if (!p.rub && !t.slot && (p.path > 40 || p.t > .3)) this.last = { th: t, t: this.t, ux: p.ux, uy: p.uy }; } else if (!cancel && p.mode === 'press' && t.tap && !(p.near && !this.focus && this.tapSide(p))) { this.emit('tap', t, p); t.tap(p); } if (t.up && typeof t.up === 'function') t.up(p, cancel);
};
// 화면 맨 끝(옆방이 보이는 곳)이나 방 사이 기둥을 짧게 톡하면 그쪽으로(얹었다 떼는 손은 아니에요)
W.tapSide = function (p) { const e = p.side || (p.ux < 96 ? -1 : p.ux > this.vw - 96 ? 1 : 0); return !!e && p.t < .5 && this.step(e); };
W.tapEmpty = function (p) { if (this.tapSide(p)) return; this.emit('tapEmpty', p.x, p.y, p); };
W.rubbed = function () { this.rubT = this.t; };
function inputTick(dt) {
  const v = W.view = W.calcView(), sx = v.w / W.vw, sy = v.h / H, ix = 1 / Math.max(dt, .004), k = Math.min(1, dt * 18);
  for (const p of W.ptr.values()) {
    // 손가락이 가만히 있어도 화면이 움직이면 세상 자리도 다시 재요(들고 있는 친구가 안 떨어져 나가게)
    p.t += dt; if (p.mode !== 'ui') { p.x = v.x + p.ux * sx; p.y = v.y + p.uy * sy; } p.dx = (p.ux - p.lux) * sx; p.dy = (p.uy - p.luy) * sy; p.lux = p.ux; p.luy = p.uy; p.vx = lerp(p.vx, p.dx * ix, k); p.vy = lerp(p.vy, p.dy * ix, k); p.still = Math.abs(p.dx) + Math.abs(p.dy) > .6 ? 0 : (p.still || 0) + dt; if (Math.hypot(p.ux - p.rx, p.uy - p.ry) > 12) { p.rx = p.ux; p.ry = p.uy; p.rest = 0; } else p.rest += dt;
    if (p.mode === 'surf') { if (p.sf.move && (p.dx || p.dy || p.t < .1)) calm(p, () => p.sf.move(p, dt)); continue; }
    const o = p.thing, I = p.mode === 'drag' && !!o && p.nil === o;   // inert(p): 끌 수는 있지만 끌기 시작할 때 할 일이 없는 가구(깨끗한 식탁, 물 빠진 욕조). 닦다가 깨끗해진 것은 아니에요
    if (p.mode === 'empty' || p.mode === 'slide' || I || p.mode === 'swipe' && o && o.drag === false) {
      const E = p.mode === 'empty', d = p.ux - p.ux0, dy = Math.abs(p.uy - p.uy0); if (E && p.moved) W.emit('stroke', p, dt); p.mx = Math.max(p.mx || 0, Math.abs(d)); if (p.mx - Math.abs(d) > 26) p.back = true;   // 되돌아오면 문지르기로 보고 안 넘겨요
      if (!p.gone && !p.back && Math.abs(d) > 190 && dy < Math.abs(d) * (E ? .55 : .5) && p.t < (E ? 1.3 : p.mode === 'slide' ? .5 : .6) && !W.focus) {
        const L = [...W.ptr.values()].filter(q => !idle(q, .5)); if ((I || L.length > 1 || W.t - (W.rubT || -9) > 1.3) && L.every(q => q === p || (q.mode === 'empty' || q.mode === 'slide' || q.mode === 'swipe' || q.mode === 'drag' && q.thing && !q.thing.held) && (q.ux - q.ux0) * Math.sign(d) > 90)) { for (const q of W.ptr.values()) if (L.includes(q) || q.thing && !q.thing.held) letGo(q); W.step(d > 0 ? -1 : 1); }   // 두 손가락이 함께 밀어도 한 칸(다른 손이 무얼 들고 있으면 말고). 얹힌 손이 짚은 것도 놓아서 옆방으로 끌려오지 않게
      } else if (p.mode === 'slide' && p.thing && (p.back || p.t > .5 || dy > Math.abs(d) * .5 + 14 || Math.abs(d) < (p.t - .1) * 475)) lift(p, p.thing);   // 빠르고 곧은 밀기가 아니면 이제 집어요
      if (p.mode !== 'drag') continue;
    }
    const t = p.thing; if (!t) continue; if (p.mode === 'drag' && !p.rub) { const h = holder(t); if (h && h !== p) { waitFor(p, t, true); t.ptr = h; continue; } } if (p.mode === 'press' && t.hold && p.t > .45 && !p.held) { p.held = true; t.hold(p); }
    // 들고 화면 끝에 잠깐 머물면 옆 칸으로 한 칸(처음부터 끝에 있던 것을 천천히 집어 드는 동안에는 안 넘어가요)
    if (p.mode === 'drag' && !p.rub && t.carry !== false && !W.focus) { const m = 104, e = p.ux > W.vw - m ? 1 : p.ux < m ? -1 : 0; if (!e) p.off0 = true; if (e && (p.off0 || (p.ux - p.ux0) * e > 40)) { p.et = (p.et || 0) + dt; W.edge = e; W.edgeK = Math.min(1, p.et / .35); if (p.et > .35 && W.t - (W.stepT || -9) > 1.05) { p.et = -.3; W.step(e, t); } } else p.et = 0; }
    if (p.mode === 'drag' && t.dragging) calm(p, () => t.dragging(p, dt));
  }
}

// ================= 물건 =================
let spD = -1, spE = 1;
export class Thing {
  constructor(o = {}) { this.x = 0; this.y = 700; this.w = 80; this.h = 80; this.vx = 0; this.vy = 0; this.rot = 0; this.vr = 0; this.z = 700; this.lane = 700; this.a = 1; this.ptr = null; this.slot = null; this.dead = false; this.hide = false; this.k = 1; this.kv = 0; Object.assign(this, o); }
  get cy() { return this.y - this.h / 2; }
  update(dt) { }
  draw(R) { }
  // 닿자마자 살짝 눌리고 작게 톡(물건마다 제 반응으로 바꿔도 돼요)
  down(p) { this.k = Math.min(this.k, .93); S.play('tap', { x: this.x, v: .5, gap: .05 }); }
  // 눌린 곳인지. 손가락이 굵으니 작은 것은 넉넉하게(넉넉한 둘레는 바로 겹친 다른 것에게 양보해요)
  hit(x, y) { const m = Math.max(10, (78 - Math.min(this.w, this.h)) / 2), dx = Math.abs(x - this.x) - this.w / 2, dy = Math.max(this.y - this.h - y, y - this.y); return dx < 0 && dy < 0 ? true : dx < m && dy < m ? -.96 : false; }
  leave() { const s = this.slot; this.slot = null; if (s) { if (s.in === this) s.in = null; if (s.out) s.out(this); } }
  // 통통 튀는 크기(톡 반응). s는 세기
  boing(s = 6) { this.kv += s; }
  spring(dt) { const d = 1 - this.k; if (d < 1e-4 && d > -1e-4 && this.kv < .002 && this.kv > -.002) { this.k = 1; this.kv = 0; return; } if (dt !== spD) { spD = dt; spE = Math.exp(-9 * dt); } this.kv = (this.kv + d * 420 * dt) * spE; this.k += this.kv * dt; }
}

// 제자리에 있는 그림(가구·나무·장식). 톡하면 통통
export class Prop extends Thing {
  constructor(o) { super({ drag: false, ax: .5, ay: 1, ...o }); this.tx = o.art ? W.tex(o.art) : null; if (o.z === undefined) this.z = o.lane !== undefined ? o.lane : this.y; }
  update(dt) { this.spring(dt); if (this.vr || this.rot) { this.vr += -this.rot * 160 * dt; this.vr *= Math.exp(-4 * dt); this.rot += this.vr * dt; if (Math.abs(this.rot) < .0004 && Math.abs(this.vr) < .004) this.rot = this.vr = 0; } if (this.tick) this.tick(dt); }
  size() { const t = this.tx; if (t && t.ready && !this.sized) { this.sized = true; if (this.w && !this.hFix) this.h = this.w * t.h / t.w; } }
  draw(R) { this.size(); if (!this.tx) return; const k = this.k; if (this.sh) W.shadow(this.x, this.y - 2, this.w * (this.sh === true ? .95 : this.sh), .26); R.spr(this.tx, this.x, this.y, this.w * (this.flip ? -1 : 1) * (2 - k), this.h * k, { ax: this.ax, ay: this.ay, rot: this.rot, c: this.a < 1 ? col(1, 1, 1, this.a) : undefined }); }
  hit(x, y) { if (this.noHit) return false; const x0 = this.x - this.w * this.ax, y0 = this.y - this.h * this.ay, m = this.pad || 0; return x > x0 - m && x < x0 + this.w + m && y > y0 - m && y < y0 + this.h + m; }
  tap(p) { this.boing(this.jig || 5); if (this.snd) S.play(this.snd, { x: this.x }); if (this.onTap) this.onTap(p, this); }
}

// 지금 움직일 일이 없는 물건인지. 받침이 꺼지거나, 담긴 통이 움직이거나 물이 차면 깨어나요
const still = t => { if (t.held || t.slot || t.fixed || t.hide) return true; if (!(t.sleep > 40 && t.on)) return false; const r = t.rest, i = t.ins; return !(r && (r.vx || r.vy || r.live || r.off)) && !(i && (i.vx || i.wet && !i.off || t.y !== i.bottom)); };
// 집어 옮기는 물건: 떨어지고, 튀고, 구르고, 물에 뜨고, 다른 물건 위에 올라가요
export class Item extends Thing {
  constructor(o) { super({ bounce: .32, wt: .3, floats: true, slop: 5, roll: false, drag: true, ...o }); this.kind = o.kind || 'toy'; this.tx = o.art ? W.tex(o.art) : null; this.r = o.r || Math.min(this.w, this.h || this.w) * .45; this.lane = this.z = o.lane || this.y; this.sleep = 0; this.rest = null; this.on = false; this.home = { x: this.x, y: this.y, lane: this.lane }; }
  size() { const t = this.tx; if (t && t.ready && !this.sized) { this.sized = true; this.h = this.w * t.h / t.w; if (!this.r0) this.r = Math.min(this.w, this.h) * .46; } }
  dragStart(p) { if (this.slot) this.leave(); this.held = true; this.rest = null; if (this.ins) this.outof(); this.inW = null; this.wasIn = false; this.sleep = 0; this.gx = this.x - p.x; this.gy = this.y - p.y; this.lift = 0; this.boing(3); S.play(this.sndUp || 'pick', { x: this.x, v: .5 }); if (this.onLift) this.onLift(p); W.emit('lift', this); }
  dragging(p, dt) {
    // 손가락에 가리지 않게 살짝 위로 띄워서, 스르륵 따라와요
    this.lift = Math.min(1, this.lift + dt * 6); const tx = p.x + this.gx * (1 - this.lift), ty = p.y + this.gy * (1 - this.lift) + this.h * .5 * this.lift - (this.raise !== undefined ? this.raise : 26) * this.lift, k = 1 - Math.exp(-32 * dt), ox = this.x, oy = this.y; this.x += (tx - this.x) * k; this.y += (ty - this.y) * k;
    const ix = 1 / Math.max(dt, .004); this.vx = lerp(this.vx, (this.x - ox) * ix, .35); this.vy = lerp(this.vy, (this.y - oy) * ix, .35); if (!this.stiff) this.rot += (clamp(this.vx * .00045, -.5, .5) + (this.holdRot || 0) - this.rot) * Math.min(1, dt * 10); else this.rot += ((this.holdRot || 0) - this.rot) * Math.min(1, dt * 10);
    this.z = 5000; const s = W.slotFor(this, this.x, this.y - this.h / 2); if (s) s.want = true; if (this.use) this.use(p, dt); if (this.onDrag) this.onDrag(p, dt);
  }
  dragEnd(p, cancel) {
    this.held = false; this.vx = clamp(this.vx, -1300, 1300); this.vy = clamp(this.vy, -1500, 1100); this.lane = W.laneFor(this.x, this.y, this); this.on = false; this.laid = true;
    const g = W.friendAt(this.x, this.y - this.h / 2); if (g && !g.slot && !g.ins && !g.held && !g.air) this.lane = Math.max(this.lane, g.lane + 3); this.z = this.lane; W.emit('drop', this);   // 서 있거나 자는 친구 몸에 대고 놓으면 뒤로 숨지 않고 그 앞에 놓여요
    if (this.onDrop && this.onDrop(p) === true) return;
    const s = W.slotFor(this, this.x, this.y - this.h / 2); if (s) { this.put(s); return; } const b = W.binAt(this.x, this.y - this.h / 2, this), f = b && W.friendAt(this.x, this.y - this.h / 2); if (b && !(f && !f.ins && f.z > (b.z || 0))) this.into(b); this.sleep = 0;   // 욕조 앞에 선 친구에게 준 것은 욕조로 안 들어가요
  }
  put(s) { this.slot = s; if (!s.many) s.in = this; this.vx = this.vy = 0; if (s.put) s.put(this); }
  into(b) { this.ins = b; this.sleep = 0; const m = this.w * .45; this.x = clamp(this.x, b.x0 + m, Math.max(b.x0 + m, b.x1 - m)); if (b.got) b.got(this); }
  outof() { const b = this.ins; this.ins = null; if (b && b.lost) b.lost(this); }
  phys(h) {
    if (still(this)) return;
    const w = this.ins || W.waterAt(this.x, this.y); let g = G;
    if (w && !(this.ins && !w.wet)) { const s = w.top(this.x), d = clamp((this.y - s) / this.h, 0, 1); if (d > 0) { if (!this.wasIn) { this.wasIn = true; if (w.enter) w.enter(this, this.vy, this.x); } const f = this.floats ? 1.95 : .55; this.vy -= G * f * d * h * (this.floats && this.sinkK ? this.sinkK : 1); const dr = Math.exp(-(2.6 * d + .4) * h); this.vx *= dr; this.vy *= Math.exp(-(3.6 * d) * h); if (w.flow) this.vx += w.flow(this.x) * h; this.vr += (-(this.rot) * 26 - this.vr * 3 + (w.tilt ? w.tilt(this.x) * 18 : 0)) * h; this.inW = w; } } else { if (this.wasIn) { this.wasIn = false; this.inW = null; } }
    this.vy += g * h; const oy = this.y; this.x += this.vx * h; this.y += this.vy * h; this.rot += this.vr * h; if (!this.ins && this.vy > 0 && W.bins.length) { const b = W.binFall(this, this.x, oy, this.y); if (b) this.into(b); }
    const L = this.ins; if (L) { const m = this.w * .42; if (this.x < L.x0 + m) { this.x = L.x0 + m; this.vx = Math.abs(this.vx) * .5; } if (this.x > L.x1 - m) { this.x = L.x1 - m; this.vx = -Math.abs(this.vx) * .5; } } else { const m = this.w / 2 + 4; if (this.x < m) { this.x = m; this.vx = Math.abs(this.vx) * .5; } if (this.x > W.len - m) { this.x = W.len - m; this.vx = -Math.abs(this.vx) * .5; } }
    const u = L ? { y: L.bottom, top: null } : W.under(this.x, oy, this.lane, this, this.rest, this.vy < -40); this.on = false;
    if (this.y >= u.y) {
      const soft = this.laid && this.vy <= 230, v = soft ? Math.max(200, this.vy) : this.vy, v0 = this.vy; this.laid = false; this.y = u.y; this.on = true; this.rest = u.top; if (u.top) { this.z = (u.top.z !== undefined ? u.top.z : this.lane) + .5; if (u.top.vx) this.x += u.top.vx * h; } else if (!L) this.z = this.lane;
      // laid: 손에서 막 놓은 것. 아주 살며시 내려놓아도 작게 톡 소리가 나고, 밑에 있던 것이 대답해요
      if (v0 > 150 || soft) { this.vy = v0 > 150 ? -v0 * this.bounce : 0; this.vx *= .86; this.boing(-Math.min(7, v * .008)); if (v > 230 || soft) { S.play(this.snd || 'tok', { x: this.x, v: clamp(v / 1300, .12, .8), p: this.sp || 1 }); if (this.land) this.land(v, u.top); if (u.top && u.top.hit) u.top.hit(this, v); W.emit('land', this, v); } if (this.vy > -70) this.vy = 0; } else this.vy = 0;
      const fr = this.roll ? .9 : 6.5; this.vx *= Math.exp(-fr * h); if (this.roll) this.vr = this.vx / this.r; else { this.vr = 0; let a = this.rot % (Math.PI * 2); if (a > Math.PI) a -= Math.PI * 2; if (a < -Math.PI) a += Math.PI * 2; this.rot = a * Math.exp(-9 * h); }
      if (Math.abs(this.vx) < 6 && this.vy === 0 && (this.roll || Math.abs(this.rot) < .01)) { this.vx = 0; this.sleep++; } else this.sleep = 0;
    } else { this.sleep = 0; if (this.roll || this.spinny) this.vr *= .999; else this.vr += clamp(this.vx * .002, -2, 2) * h; }
  }
  update(dt) { this.size(); this.spring(dt); if (this.ins && this.ins.z !== undefined && !this.held) this.z = this.ins.z + (this.ins.dz ? this.ins.dz(this) : 0); if (this.tick) this.tick(dt); }
  draw(R) {
    if (!this.tx || !this.tx.ready) { if (this.paint) this.paint(R); return; } const k = this.k; if (!this.slot && !this.ins && !this.inW && this.sh !== false) { if (this.held) { const u = W.under(this.x, this.y, this.lane = W.laneFor(this.x, this.y, this), this); W.shadow(this.x, u.y - 2, this.w * .8, .2 * Math.max(.2, 1 - (u.y - this.y) / 600), 0, u.top); } else { const u = this.on ? null : W.under(this.x, this.y, this.lane, this), gy = u ? u.y : this.y; W.shadow(this.x, gy - 2, this.w * .85, .24 * Math.max(.15, 1 - (gy - this.y) / 500), 0, u ? u.top : this.rest); } }
    if (this.paint) { this.paint(R); return; } R.spr(this.tx, this.x, this.y - this.h / 2 * k, this.w * (this.flip ? -1 : 1) * (2 - k), this.h * k, { rot: this.rot, c: this.a < 1 ? col(1, 1, 1, this.a) : undefined });
  }
  tap(p) { this.boing(5); this.vy = this.on || this.rest ? -330 : this.vy; this.sleep = 0; S.play(this.sndTap || this.snd || 'tok', { x: this.x, v: .7 }); if (this.onTap) this.onTap(p, this); }
  // 다른 물건·친구에게 밀리기
  shove(dx, v) { if (this.held || this.slot || this.fixed) return; this.vx += v; this.sleep = 0; if (this.on && Math.abs(v) > 120) this.vy = -Math.min(380, Math.abs(v) * .7); }
}
still.phys = Item.prototype.phys;

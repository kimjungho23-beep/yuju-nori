// 소리 엔진: 효과음(파일을 미리 풀어 두고 바로 재생), 배경음악, 통로별 크기, 말할 때 음악 줄이기
// 브라우저는 첫 터치 뒤에야 소리를 허락해요 → kick()을 pointerup·touchend·click에서 불러요.

import { VOL, SETS, CRY, CRYV } from '../sounds.js';
const store = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } };

// 소리 식구: 이름은 달라도 귀에는 비슷한 소리끼리. 한 식구가 몰리면 함께 작아지고, 저절로 나는 것은 아예 쉬어요
const FAM = {}; for (const [k, s] of [['drop', 'pop squish boop plop drip bubpop foampop bubble popone spit gulp splat mud hop tap snowstep stretch'], ['knock', 'tok clack wood bonk click dish clink cup lid can flop'], ['bell', 'ding sparkle magic star jingle heart scale']]) for (const n of s.split(' ')) FAM[n] = k;

// 이어서 되풀이하는 소리들: 이음매를 미리 다듬어 둬요(처음 문지르는 순간에 하면 멈칫해요)
const LOOP = 'stretchL wipe scrub squeakL fizz clothL wind sizzle towel stir shower rain crickets boil windupL tumble spray snowrub popcorn fire faucet drain whoosh under tummy stretch sparkle ice honey chug bubble pour flap slide fart1'.split(' ');
const PENTA5 = [1, 1.1225, 1.2599, 1.4983, 1.6818, 2];
// 급하지 않은 일은 장면과 장면 사이의 쉬는 틈에 하나씩(틈이 안 나도 0.3초 안에는 해요)
const JOBS = []; let asked = false; const nap = self.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 300 }) : f => setTimeout(f, 30);
const work = () => { asked = false; const f = JOBS.shift(); if (JOBS.length) { asked = true; nap(work); } if (f) f(); };
export const spare = (f, first) => { if (first) JOBS.unshift(f); else JOBS.push(f); if (!asked) { asked = true; nap(work); } };

export const S = {
  ctx: null, bus: {}, buf: new Map(), wait: new Map(), bad: new Map(), vq: [], list: {}, last: {}, ear: 0, wide: 1280, loops: new Set(), tr: {}, near: null, far: null, soft: 1, weep: 0, slim: false, lv: { sfx: .9, cry: .9, amb: .5, music: 1, band: .9 }, muted: false, base: 'world/sfx/',
  // 이름표 채우기: 낱개 이름, 같은 소리 여러 벌, 동물 울음
  names() { for (const k in VOL) this.list[k] = this.base + k + '.mp3'; for (const k in SETS) this.list[k] = SETS[k].map(n => this.base + n + '.mp3'); for (const c of CRY) this.list['cry_' + c] = 'sfx/cry_' + c + '.mp3'; },
  init() {
    if (this.ctx) return; if (!this.list.pop) this.names(); const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = this.ctx = new C({ latencyHint: 'interactive' }), out = c.createDynamicsCompressor(); out.threshold.value = -9; out.knee.value = 8; out.ratio.value = 8; out.attack.value = .003; out.release.value = .16;
    this.master = c.createGain(); this.master.connect(out); const end = this.end = c.createGain(); end.gain.value = .86; out.connect(end); end.connect(c.destination);   // 큰 소리가 겹쳐도 찢어지지 않게 끝에서 조금 낮춰요
    // 물속·벽 너머에서 먹먹하게 들리게 하는 문
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 20000; this.lp.connect(this.master);
    this.fx = c.createGain(); this.fx.gain.value = window.APP?.effects?.value ?? 1; this.fx.connect(this.lp);
    const sh = c.createBiquadFilter(); sh.type = 'highshelf'; sh.frequency.value = 3800; sh.gain.value = -6;   // 놀이 소리의 날카로운 높은 음만 눌러요(진짜 동물 울음은 손대지 않고 따로 'cry' 통로로)
    // 놀이 소리가 지나는 길 둘: 보통은 way[0], 유주가 누른 친구가 우는 동안은 way[1](큰 소리만 눌러서 울음이 위로 올라오고 작은 톡 소리는 그대로). 누르는 장치가 6ms 늦어서 way[0]도 똑같이 늦춰요
    const dl = c.createDelay(.02), cp = c.createDynamicsCompressor(); dl.delayTime.value = .006; cp.threshold.value = -32; cp.knee.value = 4; cp.ratio.value = 20; cp.attack.value = .001; cp.release.value = .1;
    this.way = [dl, cp].map((n, i) => { const g = c.createGain(); g.gain.value = 1 - i; sh.connect(n); n.connect(g); g.connect(this.fx); return g; });
    for (const [k, v] of [['sfx', .9], ['cry', .9], ['amb', .5], ['music', 1], ['band', .9], ['voice', 1]]) { const g = c.createGain(); g.gain.value = v; g.connect(k === 'voice' ? this.master : k === 'sfx' ? sh : k === 'music' ? this.lp : this.fx); this.bus[k] = g; }
    // 작은 울림(방 느낌)
    const n = c.sampleRate * 1.1 | 0, ir = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2) * (i < 400 ? i / 400 : 1); }
    this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = this.wet = c.createGain(); rg.gain.value = .32 * this.fx.gain.value; this.rev.connect(rg); rg.connect(this.master);
    if (this.muted) this.master.gain.value = 0;
  },
  // awake: 첫 손길이 있었는지. 소리 장치는 켤 때 미리 만들어 두고(만드는 데 0.1초쯤), 말과 음악은 손길 뒤에만 해요
  kick() { this.init(); this.awake = true; if (this.ctx && this.ctx.state !== 'running' && !document.hidden) this.ctx.resume().catch(() => { }); },
  get ok() { return !!this.ctx && !!this.awake && this.ctx.state === 'running'; },
  now() { return this.ctx ? this.ctx.currentTime : 0; },
  // 소리 파일 이름표 등록: {이름: 'world/sfx/pop.mp3'}  (같은 소리 여러 벌은 배열)
  reg(m) { Object.assign(this.list, m); },
  // say=true면 목소리: 앞뒤 빈 소리를 자르고, 최근 것 24개만 간직해요. 못 읽은 소리는 3초 뒤에 다시 해 봐요
  load(url, say) {
    const h = this.buf.get(url); if (h) { if (say) this.recent(url); return Promise.resolve(h); } if (this.wait.has(url)) return this.wait.get(url); if (this.bad.get(url) > performance.now()) return Promise.resolve(null);
    const p = fetch(url).then(r => { if (!r.ok) throw new Error(r.status + ' ' + url); return r.arrayBuffer(); }).then(a => { this.init(); return this.ctx.decodeAudioData(a); }).then(b => { if (say) { b = tight(this.ctx, b); b.nk = level(b); this.recent(url); } else if (this.loopy(url)) spare(() => seamless(this.ctx, b)); this.buf.set(url, b); this.wait.delete(url); this.bad.delete(url); return b; }).catch(e => { this.wait.delete(url); this.bad.set(url, performance.now() + 3000); console.warn('소리를 못 읽음', url, e && e.message); return null; });
    this.wait.set(url, p); return p;
  },
  recent(url) { const q = this.vq, i = q.indexOf(url); if (i >= 0) q.splice(i, 1); q.push(url); while (q.length > 24) this.buf.delete(q.shift()); },
  // 미리 풀어 두기: 백 개를 한꺼번에 받으면 켜자마자 멈칫해서 쉬는 틈마다 나눠서. 자주 쓰는 소리(names)는 첫 손길에 빠지지 않게 다른 일보다 먼저 여덟 개씩, 이어지는 소리는 뒤따라 세 개씩
  warm(names) {
    const seen = new Set(), of = L => L.flatMap(n => this.list[n] || []).filter(u => !this.buf.has(u) && !this.wait.has(u) && !seen.has(u) && seen.add(u)), cut = (L, n) => { const o = []; for (let i = 0; i < L.length; i += n) o.push(L.slice(i, i + n)); return o; }, job = L => () => { for (const u of L) this.load(u); };
    for (const L of cut(of(names || Object.keys(this.list)), 8).reverse()) spare(job(L), true); if (names) for (const L of cut(of(LOOP), 3)) spare(job(L));
  },
  loopy(url) { return (this.lu || (this.lu = new Set(LOOP.flatMap(n => this.list[n] || [])))).has(url); },
  // 재생. o: v 크기, p 빠르기(높이), x 세상 좌표(왼쪽·오른쪽), d 늦게(초), loop, bus, rev 울림(0~1), gap 같은 소리 최소 간격(초), rnd 높이 흔들림
  play(name, o = {}) {
    if (!this.ok || document.hidden) return null; if (o.x !== undefined && !isFinite(o.x) || o.v !== undefined && !isFinite(o.v) || o.p !== undefined && !isFinite(o.p)) { this.odd(name); o = { ...o, x: isFinite(o.x) ? o.x : undefined, v: isFinite(o.v) ? o.v : .5, p: isFinite(o.p) ? o.p : 1 }; } const L = this.list[name]; if (!L) { if (!this.last['?' + name]) { this.last['?' + name] = 1; console.warn('없는 소리', name); } return null; }
    if (!this.muted && this.heard && (o.v === undefined ? 1 : o.v) > .24) this.heard(name, o);
    const dim = o.x === undefined ? 1 : this.dim(o.x); if (!dim) return null;   // 너무 멀어 안 들리는 소리가 가까운 같은 소리를 막지 않게 먼저 봐요
    const t = this.ctx.currentTime, t0 = performance.now(), gap = o.gap !== undefined ? o.gap : .035, lk = o.key || name; if (this.last[lk] && t - this.last[lk] < gap) return null; this.last[lk] = t;
    let cp = 1; if (o.combo) { const C = this.cm || (this.cm = {}), q = C[o.combo] || (C[o.combo] = { n: 0, t: -9 }); q.n = t - q.t < (o.comboT || 1.4) ? Math.min(PENTA5.length - 1, q.n + 1) : 0; q.t = t; cp = PENTA5[q.n]; }
    const url = Array.isArray(L) ? L[Math.random() * L.length | 0] : L, b = this.buf.get(url), base = this.gain(name), h = { dead: false, stop: null, g: null, src: null, base, wantV: undefined, wantP: undefined };
    const go = b => {
      if (!b) h.stop(); if (h.dead) return; const c = this.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = o.loop ? seamless(c, b) : b; s.loop = !!o.loop;
      s.playbackRate.value = h.wantP !== undefined ? h.wantP : (o.p || 1) * cp * (1 + (Math.random() * 2 - 1) * (o.rnd !== undefined ? o.rnd : .04)); let v = h.wantV !== undefined ? h.wantV * base : (o.v !== undefined ? o.v : 1) * base * dim; if (!o.loop && name !== 'v' && (o.bus || 'sfx') === 'sfx') { if (!name.startsWith('cry_')) { v *= this.tired(name, o.x) * this.soft; v *= this.crowd(v); } if (v < .012) { h.dead = true; return; } } g.gain.value = v;
      let n = g, rv = null; if (o.x !== undefined && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-.8, Math.min(.8, (o.x - this.ear) / this.wide * 1.3)); g.connect(p); n = p; h.pan = p; } s.connect(g); n.connect(this.bus[o.bus || (name.startsWith('cry_') ? 'cry' : 'sfx')]); if (o.rev) { rv = c.createGain(); rv.gain.value = o.rev; n.connect(rv); rv.connect(this.rev); }
      // 물·젓기처럼 앞뒤가 바로 이어지는 파일을 한 번만 틀 때는 양끝의 턱을 없애요.
      const single = !o.loop && (this.loopy(url) || name === 'waves');
      const st = c.currentTime + (o.d || 0), fade = o.fade !== undefined ? o.fade : (o.loop ? .015 : single ? .005 : 0);
      if (fade > 0) { g.gain.setValueAtTime(0, st); g.gain.linearRampToValueAtTime(v, st + fade); }
      if (single && !o.dur && s.playbackRate.value > 0) {
        const len = (b.duration - (o.at || 0)) / s.playbackRate.value;
        if (len > fade + .01) { g.gain.setValueAtTime(v, st + len - .01); g.gain.linearRampToValueAtTime(0, st + len); }
      }
      s.start(st, o.at || 0); if (o.dur > 0) { g.gain.setTargetAtTime(0, st + o.dur, .02); try { s.stop(st + o.dur + .2); } catch { } } h.src = s; h.g = g; s.onended = () => { h.dead = true; this.loops.delete(h); try { g.disconnect(); } catch { } try { if (h.pan) h.pan.disconnect(); } catch { } try { if (rv) rv.disconnect(); } catch { } if (o.end) o.end(); }; if (o.loop) this.loops.add(h);
    };
    h.stop = (f = .05) => { h.dead = true; this.loops.delete(h); if (h.src) { const c = this.ctx, n = c.currentTime; h.g.gain.cancelScheduledValues(n); h.g.gain.setValueAtTime(h.g.gain.value, n); h.g.gain.setTargetAtTime(0, n, f / 3); try { h.src.stop(n + f + .05); } catch { } } };
    h.set = (v, p) => { if (v !== undefined && isFinite(v)) h.wantV = v; if (p !== undefined && isFinite(p)) h.wantP = p; if (!h.g) return; const n = this.ctx.currentTime; if (v !== undefined && isFinite(v)) { h.g.gain.cancelScheduledValues(n); h.g.gain.setValueAtTime(h.g.gain.value, n); h.g.gain.setTargetAtTime(v * base, n, .04); } if (p !== undefined && isFinite(p)) h.src.playbackRate.setTargetAtTime(p, n, .05); };
    if (b) go(b); else { if (o.loop) this.loops.add(h); this.load(url).then(b => { if (!this.ok || document.hidden || !o.loop && !o.late && performance.now() - t0 > 250) h.stop(); go(b); }); } return h;   // 받는 사이 화면이 꺼졌거나 늦은 소리는 내지 않아요
  },
  // 화면 밖에서 나는 소리: 화면 끝에서 멀어질수록 빨리 작아지고, 반 화면 더 가면 안 들려요
  dim(x) { const f = Math.max(0, Math.abs(x - this.ear) - this.wide * .52) / (this.wide * .5); return f >= 1 ? 0 : (1 - f) * (1 - f); },
  // 같은 소리가 되풀이되면 점점 작게(3초쯤 쉬면 되살아나요). 유주 손이 닿은 자리의 소리는 또렷하게, 저절로 나는 소리는 조금 작게, 노는 동안 딴 데서 나는 소리는 아주 작게
  tired(name, x) {
    const t = this.ctx.currentTime, hand = this.near && this.near(x), far = !hand && this.far && this.far(x), f = FAM[name], a = this.count(name, t, 2.4), b = f ? this.count('*' + f, t, 1.6) : 0;
    return hand ? 1 / (1 + Math.max(0, a - 6) * .06) / (1 + Math.max(0, b - 5) * .08) : b > (far ? 4 : 8) ? 0 : (far ? .46 : .78) / (1 + Math.max(0, a - 2) * .25) / (1 + Math.max(0, b - 3) * .3);
  },
  count(k, t, s) { const q = this.tr[k] || (this.tr[k] = { n: 0, t }); q.n = q.n * Math.exp(-(t - q.t) / s) + 1; q.t = t; return q.n; },
  // 소리가 한꺼번에 몰리면 나중에 난 소리를 조금씩 작게(와글와글 시끄럽지 않게). 진짜 울음은 빼요
  crowd(v) { const t = this.ctx.currentTime; this.cv = (this.cv || 0) * Math.exp(-(t - (this.ct || 0)) / .55); this.ct = t; const k = 1 / (1 + Math.max(0, this.cv - .45) * 1.6); this.cv += v * k; return k; },
  // 소리마다의 기본 크기(목소리·울음은 녹음 그대로)
  gain(name) { if (name.startsWith('cry_')) return .8 * (CRYV[name.slice(4)] || 1); let v = VOL[name]; if (v === undefined && SETS[name]) v = VOL[SETS[name][0]]; return v === undefined ? (name === 'v' ? 1 : .8) : v * 1.7; },
  // 동물 울음은 한 번에 하나만: 새로 울면 앞의 것은 스르르 멈춰요. 유주가 다른 친구와 노는 동안 먼 친구는 저절로 울지 않아요(누른 친구가 운다는 걸 알 수 있게)
  cry(id, o = {}) { const n = 'cry_' + id; if (!this.list[n] || !this.ok || this.far && this.far(o.x)) return false; const c = this.cr; if (c && !c.dead && c.id === id && this.now() - c.t0 < .55) return true; const h = this.play(n, { rnd: .01, gap: .3, ...o }); if (!h) return false; if (c && !c.dead) c.stop(.12); h.id = id; h.t0 = this.now(); this.cr = h; queueMicrotask(() => this.update(0)); return true; },   // me(유주가 누른 친구인지)는 부른 쪽(friend.js)이 바로 뒤에 적어요. 다 적힌 다음에 비켜요
  // 이어지는 소리(물, 샤워, 문지르기): 매번 부르면 살아 있고, 안 부르면 스르르 꺼져요
  // 같은 열쇠로 다른 소리를 0.15초 넘게 부르면(다 닦여서 쓱쓱이 뽀드득으로) 그 소리로 갈아타요
  keep(id, name, v = 1, p = 1, x, o) {
    if (!isFinite(v) || !isFinite(p) || x !== undefined && !isFinite(x)) { this.odd(name); return; } const M = this.keeps || (this.keeps = new Map()); let k = M.get(id); if (k && k.n === name) k.d = 0; else if (k && k.t < .12 && ++k.d > 8) { k.h.stop(.12); k = null; } if (!k || k.h.dead) { const h = this.play(name, { loop: true, v: 0, p, x, gap: 0, fade: 0, ...(o || {}) }); if (!h) return; k = { h, n: name, d: 0, t: 0, v: 0 }; M.set(id, k); }
    if (x !== undefined) v *= this.dim(x); k.t = .12; k.v = v; let n = 0; for (const q of M.values()) if (q.t > 0) n++; k.h.set(n > 1 ? v / Math.pow(n, .5) : v, p); if (k.h.pan && x !== undefined) k.h.pan.pan.value = Math.max(-.8, Math.min(.8, (x - this.ear) / this.wide * 1.3));
  },
  update(dt) {
    const c = this.cr, w = c && !c.dead && c.src && this.now() - c.t0 < 1.5 && c.g.gain.value > c.base * .4, s = !!(w && c.me && this.now() - c.t0 < 1.1), was = this.weep > 0; this.weep = w ? 1.2 : this.weep - dt; if (s !== this.slim || this.weep > 0 !== was) { this.slim = s; this.mix(); }   // 음악은 울음 뒤에도 1.2초 더 비켜 있어요(연달아 눌러도 출렁이지 않게). 들릴 듯 말 듯 작은 울음(먼 친구, 친구끼리 소곤)에는 안 비켜요
    if (this.keeps) for (const [id, k] of this.keeps) { k.t -= dt; if (k.t < -.0) k.h.set(0); if (k.t < -.5) { k.h.stop(.05); this.keeps.delete(id); } }
  },
  // 물속(1)·벽 너머에서 먹먹하게
  muffle(a) { if (!this.ctx) return; const f = 20000 * Math.pow(700 / 20000, Math.max(0, Math.min(1, a))); this.lp.frequency.setTargetAtTime(f, this.ctx.currentTime, .15); },
  effectsVolume(v) {
    if (!this.ctx) return;
    for (const [bus, level] of [[this.fx, v], [this.wet, .32 * v]]) {
      const g = bus.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t);
      if (this.ctx.state === 'running') g.setTargetAtTime(level, t, .015); else g.value = level;
    }
  },
  // 말할 때 음악·놀이 소리 줄이기
  duck(on) { if (!this.ctx) return; this.ducked = on; this.mix(); },
  // 친구들이 연주하는 동안 배경음악만 낮추기(말할 때 줄이기와 겹쳐도 안 꼬여요). 끝나면 lull(0)
  lull(v) { this.lulled = v; this.mix(); },
  // 통로 크기는 여기서만 바꿔요: 말·연주·울음 가운데 가장 작은 값으로(까닭마다 따로 되돌리면 출렁여요). 낮출 때는 얼른, 되돌릴 때는 천천히
  mix() {
    if (!this.ctx) return; const t = this.ctx.currentTime, d = this.ducked, s = this.slim, to = { music: Math.min(d ? .32 : 1, this.lulled || 1, this.weep > 0 ? .5 : 1), band: d || s ? .5 : .9, sfx: d ? .68 : .9, cry: d ? .7 : .9, amb: d ? .25 : .5 };
    for (const k in to) { const a = this.lv[k], b = to[k]; if (a !== b) { this.lv[k] = b; this.bus[k].gain.setTargetAtTime(b, t, b < a ? .07 : k === 'sfx' || k === 'cry' ? .3 : .6); } }
    if (s !== this.sl) { this.sl = s; this.way[0].gain.setTargetAtTime(s ? 0 : 1, t, s ? .015 : .15); this.way[1].gain.setTargetAtTime(s ? .132 : 0, t, s ? .015 : .15); }   // .132: 누르는 장치가 저절로 키운 만큼 되돌리기
  },
  hush() { for (const h of this.loops) h.stop(.1); if (this.keeps) this.keeps.clear(); },
  mute(on) { this.muted = on; if (!this.ctx) return; const g = this.master.gain, t = this.ctx.currentTime; if (this.ok) g.setTargetAtTime(on ? 0 : 1, t, .03); else { g.cancelScheduledValues(t); g.value = on ? 0 : 1; } },   // 아직 안 깨어난 장치는 바로 바꿔요(깨어날 때 잠깐 새어 나오지 않게)
  // 앱을 덮으면 소리 전체를 재우고, 돌아오면 깨워요
  sleep(on) { if (!this.ctx) return; if (on) { this.hush(); this.ctx.suspend().catch(() => { }); } else this.ctx.resume().catch(() => { }); },
  // 간단한 음(파일 없이): 종소리 같은 맑은 음. 높은 음과 쇳소리 나는 배음은 귀에 꽂히지 않게 작게 해요
  // 숫자가 깨진 소리 하나 때문에 놀이가 멈추지 않게: 기본값으로 내고 한 번만 적어 둬요
  odd(n) { if (!this.last['!' + n]) { this.last['!' + n] = 1; console.warn('소리 값이 깨짐', n); } },
  tone(f, o = {}) {
    if (!this.ok) return; if (!(f > 0 && isFinite(f))) { this.odd('음'); f = 784; }
    const dim = o.x === undefined || !isFinite(o.x) ? 1 : this.dim(o.x); if (!dim) return;
    const c = this.ctx, t = c.currentTime + (o.d || 0), v = Math.max(.001, (o.v !== undefined ? o.v : .2) * dim * (f > 600 ? Math.pow(600 / f, .45) : 1) * (o.bus && o.bus !== 'sfx' ? 1 : this.soft)), L = Math.max(.02, +o.len || .5), g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .009); g.gain.exponentialRampToValueAtTime(.0008, t + L);
    let rv = null, pan = null, first = null, out = g;
    for (const [m, a, ty] of o.parts || [[1, 1, 'sine'], [3.01, .22, 'sine'], [6.2, .07, 'sine']]) { const s = c.createOscillator(), q = c.createGain(); s.type = ty; s.frequency.setValueAtTime(f * m, t); if (o.f2 > 0 && isFinite(o.f2)) s.frequency.exponentialRampToValueAtTime(o.f2 * m, t + L * (o.fl || 1)); const A = f * m > 2600 ? a * Math.pow(2600 / (f * m), 1.4) : a; q.gain.setValueAtTime(Math.max(1e-5, A), t); if (m > 1.2) q.gain.exponentialRampToValueAtTime(Math.max(1e-5, A * .002), t + L / (1 + .55 * (m - 1))); s.connect(q); q.connect(g); if (!first) first = s; s.start(t); s.stop(t + L + .05); }
    if (o.x !== undefined && isFinite(o.x) && c.createStereoPanner) { pan = c.createStereoPanner(); pan.pan.value = Math.max(-.8, Math.min(.8, (o.x - this.ear) / this.wide * 1.3)); g.connect(pan); out = pan; }
    out.connect(this.bus[o.bus || 'sfx']); if (o.rev) { rv = c.createGain(); rv.gain.value = o.rev; out.connect(rv); rv.connect(this.rev); }
    if (first) first.onended = () => { try { g.disconnect(); } catch { } try { if (pan) pan.disconnect(); } catch { } try { if (rv) rv.disconnect(); } catch { } };
  },
};

// 목소리 크기 고르게: 말소리가 나는 곳의 평균 세기를 재서 모두 비슷하게(녹음마다 다섯 배까지 차이 났어요)
function level(b) {
  const x = b.getChannelData(0), n = 512, e = []; let m = 0; for (let i = 0; i + n <= x.length; i += n) { let s = 0; for (let j = 0; j < n; j += 2) s += x[i + j] * x[i + j]; s = Math.sqrt(s * 2 / n); e.push(s); if (s > m) m = s; }
  let a = 0, c = 0; for (const v of e) if (v > m * .12) { a += v * v; c++; } return c ? Math.max(.42, Math.min(1.8, .15 / Math.sqrt(a / c))) : 1;
}

// 이어지는 소리의 이음매 없애기: 앞뒤 빈 곳을 자르고 끝을 처음에 겹쳐 붙여요(한 번만 만들어 둠)
function seamless(ac, b) {
  if (b._loop) return b._loop; const x = b.getChannelData(0), sr = b.sampleRate, maxTrim = Math.min(x.length >> 3, Math.round(sr * .06)); let a = 0, e = x.length - 1; while (a < maxTrim && a < e && Math.abs(x[a]) < .003) a++; while (e > x.length - 1 - maxTrim && e > a && Math.abs(x[e]) < .003) e--; const n = e - a + 1; if (n < sr * .15) return b._loop = b;
  const f = Math.min(n >> 2, sr * .06 | 0), o = ac.createBuffer(1, n - f, sr), y = o.getChannelData(0); y.set(x.subarray(a, a + n - f)); for (let i = 0; i < f; i++) { const k = i / f * Math.PI / 2; y[i] = x[a + i] * Math.sin(k) + x[a + n - f + i] * Math.cos(k); } return b._loop = o;
}
// 말 앞의 빈 소리와 말 사이의 긴 틈을 잘라서 손짓에 바로 대답하게
export function tight(ac, buf, maxGap = .4) {
  const x = buf.getChannelData(0), sr = buf.sampleRate, h = Math.round(sr / 100), n = Math.floor(x.length / h), on = []; for (let i = 0; i < n; i++) { let s = 0; for (let j = i * h, e = j + h; j < e; j += 4) s += x[j] * x[j]; if (s * 4 / h > 1.2e-4) on.push(i); } if (!on.length) return buf;
  const cut = [], pad = 7; let a = Math.max(0, on[0] - pad), p = on[0]; for (const i of on) { if ((i - p) / 100 > maxGap) { cut.push([a, p + 12]); a = i - pad; } p = i; } cut.push([a, Math.min(n, p + 14)]);
  const g = Math.round(Math.max(0, maxGap - .16) * sr), len = cut.reduce((s, [b, e]) => s + (e - b) * h, 0) + g * (cut.length - 1), out = ac.createBuffer(1, len, sr), y = out.getChannelData(0); let o = 0; for (const [b, e] of cut) { const sl = x.subarray(b * h, e * h), fd = Math.min(Math.round(sr * .005), sl.length >> 2); y.set(sl, o); for (let i = 0; i < fd; i++) { const k = i / fd; y[o + i] *= k; y[o + sl.length - 1 - i] *= k; } o += sl.length + g; } return out;
}

// ---- 배경음악: 장소마다 곡이 다르고, 옮겨 가면 스르르 바뀌어요 ----
const readBgVol = () => { try { const v = parseFloat(localStorage.getItem('yj_bgmvol')); return isFinite(v) ? Math.max(0, Math.min(1, (v - .055) / .16)) : .7; } catch { return .7; } };
export const Music = {
  on: true, vol: readBgVol(), el: null, key: null, pos: {}, holds: new Set(), get hold() { return this.holds.size > 0; }, lists: {},
  init(lists) { this.lists = lists; this.on = store('yj_music', true); },
  want(key) { if (key === this.key) return; this.key = key; this.swap(); },
  kill(a) { if (!a) return; try { a.pause(); a.removeAttribute('src'); a.load(); } catch { } try { a._src && a._src.disconnect(); } catch { } try { a._g && a._g.disconnect(); } catch { } a._src = a._g = null; },
  swap() {
    clearTimeout(this.tm); const old = this.el, k = this.key; if (old) { this.pos[old._u] = old.currentTime; this.fade(old, 0, 900, () => this.kill(old)); this.el = null; }
    const L = k && this.lists[k]; if (!L || !L.length || !this.on || this.hold) return; this.tm = setTimeout(() => { if (this.key !== k || this.hold || document.hidden) return; this.i = this.i || {}; this.i[k] = this.i[k] === undefined ? Math.random() * L.length | 0 : this.i[k]; this.start(L[this.i[k] % L.length], k); }, old ? 500 : 60);
  },
  start(u, k) {
    if (!S.ctx || !S.awake) return; const a = new Audio(); a._u = u; a.crossOrigin = 'anonymous'; a.preload = 'auto'; a.src = u; const src = S.ctx.createMediaElementSource(a), g = S.ctx.createGain(); g.gain.value = 0; src.connect(g); g.connect(S.bus.music); a._src = src; a._g = g; this.el = a; const p = this.pos[u]; if (p > 3) a.addEventListener('loadedmetadata', () => { try { if (p < a.duration - 8) a.currentTime = p; } catch { } }, { once: true });
    a.onended = () => { if (this.el !== a) { this.kill(a); return; } this.el = null; this.kill(a); this.i[k] = (this.i[k] + 1) % this.lists[k].length; this.pos[u] = 0; if (this.key === k) this.start(this.lists[k][this.i[k]], k); }; a.onerror = () => { if (this.el === a) this.el = null; this.kill(a); }; a.play().then(() => { if (this.el === a) this.fade(a, this.gain(), 1600); }).catch(() => { if (this.el === a) this.el = null; this.kill(a); });
  },
  gain() { return .055 + .16 * this.vol; },
  fade(a, v, ms, done) { if (!a || !a._g) return done && done(); const t = S.ctx.currentTime, g = a._g.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(v, t + ms / 1000); if (done) setTimeout(done, ms + 60); },
  setVol(v) { this.vol = v; if (this.el) this.fade(this.el, this.gain(), 200); },
  toggle(on = !this.on) { this.on = on; try { localStorage.setItem('yj_music', on ? '1' : '0'); } catch { } if (on) { if (!this.el && !this.hold) this.swap(); } else this.swap(); return on; },
  // 무대 노래·자장가 동안 쉬기 (껍데기/기차 일시정지와 겹쳐도 태그별로 따로 기억해요)
  pause(on, tag = 'room') { on ? this.holds.add(tag) : this.holds.delete(tag); if (this.hold) { const a = this.el; if (a) { this.pos[a._u] = a.currentTime; this.el = null; this.fade(a, 0, 500, () => this.kill(a)); } } else if (!this.el && this.on) this.swap(); },
  kick() { if (this.on && !this.el && !this.hold && this.key && S.ok) this.swap(); else if (this.el && this.el.paused && !document.hidden) this.el.play().catch(() => { }); },
  hidden(h) { if (h) { if (this.el) this.el.pause(); } else if (this.el) this.el.play().catch(() => { }); else if (this.on && !this.hold) this.swap(); },
};

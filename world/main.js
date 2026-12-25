// 시작: 세상을 켜고, 장소를 잇고, 친구들을 데려와요. 껍데기(world/shell.js)와는 game 객체로만 이야기해요.
import { W, tell, clamp, lerp, rnd, pick, chance, smooth } from './core/world.js';
import { FX, K } from './core/fx.js';
import { S, Music } from './core/sound.js';
import { V, J } from './core/voice.js';
import { Sky } from './core/sky.js';
import { Friend, bump, loadMeta, meta, CAST, IDS, POW } from './core/friend.js';
import { Glass } from './core/glass.js';
import { Store } from './store.js';
import { Xmas } from './xmas.js';
import { Log } from './log.js';
import { Dir } from './director.js';
import { Ask } from './ask.js';
import { PLACES } from './places/index.js';
import { prepare } from './effects.js';
import './toys.js';
import './wake_yard.js';
import './wake_bath.js';
import './wake_kit.js';
import './wake_bed.js';
import './powers_a.js';   // 친구마다 다른 재주(powers_b도 여기서 따라와요). 친구를 만들기 전에 채워 둬야 해요

const M = (...a) => a.map(n => 'music/' + n + '.mp3'), D0 = new Date(), XMAS = D0.getMonth() === 11 && D0.getDate() < 27;
const SONGS = { yard: XMAS ? M('jingle', 'sunshine', 'hopscotch') : M('sunshine', 'hopscotch'), bath: M('bubbles', 'peekaboo'), kit: M('yummy', 'picnic', 'sunshine'), bed: M('twinkle', 'cuddle', 'lullaby'), sleep: M('lullaby', 'cuddle') };
// 켜기. o: {places 장소 목록(시험용), start 처음 장소, manual 저절로 안 돌림, songs 배경음악 목록, friends 처음 친구들}
export async function boot(canvas, o = {}) {
  W.init(canvas);
  // 그림 판을 잃으면 저장한 자리에서 새로 켜요(켜는 도중이어도). 1분에 세 번 넘게 잃으면 화질을 낮추고, 여섯 번이 넘으면 1분 쉬었다가 켜요
  W.R.onlost = () => { let ms = 900; try { Store.save(); const n = JSON.parse(sessionStorage.getItem('yj_lost') || '[]').filter(t => Date.now() - t < 60000); n.push(Date.now()); sessionStorage.setItem('yj_lost', JSON.stringify(n)); if (n.length > 3) localStorage.setItem('yj_q', '.7'); if (n.length > 6) ms = 60000; } catch { } setTimeout(() => location.reload(), ms); }; if (W.R.lost) W.R.onlost();
  Sky.init(); V.init(); S.names(); await loadMeta(); Glass.init(); const defs = o.places || PLACES; for (const d of defs) W.addPlace(d); for (const p of W.places) if (p.def.init) p.def.init(p);
  const story = Ask.want(o); if (!story && W.P.yard && W.P.bath) W.homeC = W.P.bath.x + 140; W.stops();   // 부탁 놀이에서는 방마다 한 자리씩만 멈춰요(마당과 욕실 사이의 '집' 자리는 시험용으로만)
  const at = o.start && W.P[o.start]; if (at) W.go(o.start, 0); else W.goHome(); W.cam.x = W.cam.to.b; W.cam.to = null; W.view = W.calcView();
  V.quiet = () => W.idle < .5 || W.busy(1.5);   // 가만히 얹힌 손은 세지 않아요
  // 유주가 하는 일의 소리인가: 손 둘레이거나, 방금 만지거나 던진 것의 둘레. far는 유주가 노는 동안 딴 데서 저절로 나는 소리
  S.near = x => x === undefined ? W.idle < 1 : W.idle < 1 && Math.abs(x - W.hx) < 330 || !!W.mine && W.t - W.mine.t < 2.5 && Math.abs(x - W.mine.th.x) < 260; S.far = x => x !== undefined && W.idle < 2 && Math.abs(x - W.hx) > 330 && !S.near(x); S.ear = W.cam.x + W.vw / 2; Music.init(o.songs || SONGS); Music.want(W.here().def.music || W.here().id);
  const L = {}, emit = (n, ...a) => { for (const f of L[n] || []) f(...a); }; let first = true;
  // 브라우저는 손이 닿아야 소리를 허락해요. 누를 때와 뗄 때 모두 깨워요
  const kick = () => { S.kick(); Music.kick(); emit('touch'); if (first) { first = false; S.warm(o.warm || WARM); } }; for (const n of ['pointerdown', 'pointerup', 'touchend', 'click']) addEventListener(n, kick, { capture: true, passive: true });
  W.on('go', s => Music.want(s.p.def.music || s.p.id)); W.on('arrive', () => Music.want(W.here().def.music || W.here().id));
  const game = {
    first: true, onTrain: null, on: (n, f) => { (L[n] || (L[n] = [])).push(f); }, W,
    pause(on) { if (on === W.paused) return; W.paused = !!on; if (on) { for (const id of [...W.ptr.keys()]) W.up(id, true); S.hush(); V.cut(); Store.save(); } last = performance.now(); },
    home() { if (Ask.live) Ask.home(); else W.goHome(); }, save() { return Store.save(); }, reset() { Store.clear(); }, lead: () => (W.lead && !W.lead.drawn ? W.lead.id : 'yuju'),
    sunset(done) { Dir.sunset(done); }, sunrise() { Dir.sunrise(); }, arrived(ids) { Dir.arrived(ids || []); },
    music(on) { return Music.toggle(on); }, musicHold(on, tag = 'shell') { Music.pause(on, tag); }, sound(on) { S.mute(!on); }, blow(k) { Dir.blow(k); },
  };
  await Dir.start(game, o); await Store.load(o); Ask.start(o); game.first = !Store.had; prepare(); S.init(); S.warm(o.warm || WARM);   // 음식 효과 그림판과 소리 장치는 여기서 미리(첫 손길에 멈칫하거나 소리가 빠지지 않게)
  // 화면을 덮거나 앱을 나가면: 손을 모두 떼고, 소리를 멈추고, 저장해요
  const away = () => { for (const id of [...W.ptr.keys()]) W.up(id, true); Music.hidden(true); S.sleep(true); Store.save(); Log.save(); }, back = () => { last = performance.now(); S.sleep(false); Music.hidden(false); };
  document.addEventListener('visibilitychange', () => document.hidden ? away() : back()); addEventListener('pagehide', away); addEventListener('blur', () => { for (const id of [...W.ptr.keys()]) W.up(id, true); });
  let q0 = 1; try { q0 = +localStorage.getItem('yj_q') || 1; } catch { } if (q0 !== 1) W.R.resize(q0);
  // ---- 한 장면씩 ---- 화면이 바뀌는 때에 딱 맞춰 고르게 그려요. 60·120번 바뀌는 화면은 60장, 90번은 90장(어긋나게 건너뛰면 움직임이 떨려 보여요). 20초 쉬면 30장만 그려서 태블릿이 덜 뜨거워요
  // 부르는 번 수를 세지 않고 지난 시간으로 정해요. 한 장면이 오래 걸리면 부르는 번 수가 빠져서, 세다가는 이미 늦었는데 한 번 더 건너뛰어요. 만질 때 120번, 가만두면 60번으로 바뀌는 화면에서도 그대로 맞아요
  let last = performance.now(), prev = 0, hz = 60, gi = 0, woke = true; const LAST = 1200, run = { n: 0, ms: new Float32Array(LAST), step: new Float32Array(LAST), draw: new Float32Array(LAST) }; game.log = n => Log.sum(n);
  // 최근 20초쯤 어떻게 그렸나(부모 메뉴에서 보여 줘요). fps 1초에 몇 장, slow 40ms 넘은 비율, step 셈·draw 그리기 평균 ms, 끝에 99가 붙은 것은 가장 느린 1%, hz 화면이 1초에 바뀌는 번 수
  game.stat = () => { const n = Math.min(run.n, LAST), avg = A => { let s = 0; for (let i = 0; i < n; i++) s += A[i]; return n ? s / n : 0; }, top = A => n ? A.slice(0, n).sort()[Math.floor(n * .99)] : 0, m = avg(run.ms); let slow = 0; for (let i = 0; i < n; i++) if (run.ms[i] > 40) slow++; return { fps: m ? 1000 / m : 0, slow: n ? slow / n : 0, q: W.R.q, hz: Math.round(hz), step: avg(run.step), draw: avg(run.draw), ms99: top(run.ms), step99: top(run.step), draw99: top(run.draw), lite: !!W.lite }; };
  // 60장을 오래 못 지키면(60장씩 두 번 내리 셋에 하나 넘게 늦음) 화질을 한 단계 낮춰요(1 → .85 → .7). 셈과 그리기 준비가 12ms를 넘으면 알갱이를 덜 뿌리는 가벼운 모드(W.lite)부터 켜 보고, 그래도 늦으면 화질도 낮춰요
  // 셈이 무거워도 늦는 까닭은 그래픽일 수 있어서(그래픽이 밀리면 그리기 명령에서도 기다려요) 낮춰 보고 정해요. 끝까지 낮춰도 간격(m0 → m)이 그대로고 그 대부분이 셈이면 셈 탓이라 처음 화질로 되돌리고, 그때(m1)보다 더 늦어지기 전에는 다시 안 낮춰요
  // 낮춘 화질은 저장하지 않아서 다음에 켤 때는 처음 화질부터예요. 2분 내리 고르면 한 단계 올려 보고, 그러다 다시 늦으면 이번에는 더 올리지 않아요. yj_q(그래픽을 자주 잃는 기기)보다 높이지는 않아요
  const P = { n: -60, late: 0, cpu: 0, sum: 0, hot: 0, good: 0, m0: 0, m1: 0, up: false, stay: false }, turn = q => { W.R.resize(q); W.vw = W.R.vw; P.n = -20; P.hot = P.good = 0; }, lite = () => { W.lite = FX.lite = true; };
  const pace = (ms, cpu) => {
    if (++P.n <= 0) return; if (ms > 21) P.late++; P.cpu += cpu; P.sum += ms; if (P.n < 60) return; const s = P.late / 60, c = P.cpu / 60, m = P.sum / 60, q = W.R.q, top = q > q0 - .01; P.n = P.late = P.cpu = P.sum = 0;
    if (s > .34) {
      P.good = 0; if (++P.hot < 2) return; P.hot = 0; if (c > 12 && !W.lite) { lite(); return; }
      if (q < .72) { lite(); if (!top && c > m * .6 && m > P.m0 * .93) { P.m1 = Math.max(P.m1, m); turn(q0); } return; }
      if (top) { if (m < P.m1 * 1.07) return; P.m0 = m; } if (P.up) P.stay = true; turn(Math.max(.7, q - .15)); return;
    }
    P.hot = 0; P.good = s < .05 ? P.good + 1 : 0; if (P.good >= 120 && q < q0 - .01 && !P.stay) { P.up = true; turn(Math.min(q0, q + .15)); }
  };
  const gaps = new Float32Array(15), frame = t => {
    if (W.stopped) return; requestAnimationFrame(frame); gaps[gi++] = t - prev; prev = t; if (gi === 15) { gi = 0; gaps.sort(); const m = 1000 / Math.max(3, gaps[3]); hz = [60, 72, 90, 120, 144].find(r => Math.abs(m - r) < r * .05) || m; }   // 화면이 1초에 몇 번 바뀌나(늦으면 간격이 길어지기만 해서 짧은 쪽을 봐요)
    if (W.R.lost || W.paused || document.hidden) { last = t; woke = true; return; }
    // 그릴 때보다 반 칸 앞까지는 그 차례로 봐요. 60번으로 잘못 알고 있어도 120번 화면의 8.3ms에는 안 그리게 12.5를 써요
    const rest = W.idle > 20, v = 1000 / hz, ms = t - last; if (ms < (rest ? 29 : hz > 62 ? (Math.max(1, Math.round(hz / 60 - .17)) - .5) * v : 12.5)) return;
    const k = Math.max(1, Math.round(ms / v)) * v, dt = Math.min(.05, (Math.abs(ms - k) < 1.8 ? k : ms) / 1000); last = t; game.frames = (game.frames || 0) + 1;   // 움직임은 화면이 바뀐 칸 수만큼 딱 떨어지게(떨리지 않게)
    const a = performance.now(); step(dt); const b = performance.now(); W.draw(); const c = performance.now(); Log.tick(dt);
    if (!rest && !woke && ms < 500) { const i = run.n++ % LAST; run.ms[i] = ms; run.step[i] = b - a; run.draw[i] = c - b; pace(ms, c - a); } woke = rest;   // 쉬다가 깨어난 첫 장면은 늦은 것이 아니에요
  }; if (!o.manual) requestAnimationFrame(frame);
  setInterval(() => { if (!W.paused && !document.hidden && W.idle < 60) Store.soon(); }, 5000);   // 노는 동안에는 쉬는 틈에 나눠서(덮거나 나갈 때는 save로 한꺼번에)
  window.__w = { W, FX, K, S, V, Sky, Music, Friend, Glass, Store, Dir, Ask, step, bring, CAST, IDS, POW, game }; return game;
}
// 자주 쓰는 소리는 미리 풀어 둬요
const WARM = ['squish', 'pop', 'pick', 'boop', 'hop', 'flop', 'thud', 'tok', 'giggle', 'hum', 'boing', 'whee', 'splash', 'splashB', 'scrub', 'towel', 'shower', 'faucet', 'foampop', 'bubpop', 'blowbub', 'sparkle', 'heart', 'tada', 'fart', 'burp', 'chomp', 'munch', 'crunch', 'crunchS', 'gulp', 'mud', 'splat', 'snowrub', 'snowhit', 'wipe', 'whoosh', 'sneeze', 'ah', 'kiss', 'stretchL', 'squeakL', 'plop', 'drain'];
const PARTS = [Sky, V, { update: dt => W.tick(dt) }, { update: bump }, Glass, Dir, Ask, Xmas];   // 하나가 막혀도 나머지는 돌아가게 따로따로
export function step(dt) { for (const o of PARTS) try { o.update(dt); } catch (e) { tell(e); } }
export async function bring(id, x, lane, o) { const f = await Friend.make(id, x, lane, o); W.add(f); return f; }

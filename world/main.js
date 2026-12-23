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
import { PLACES } from './places/index.js';
import { prepare } from './effects.js';
import './toys.js';
import './wake_yard.js';
import './wake_bath.js';
import './wake_kit.js';
import './wake_bed.js';
import './powers_a.js';   // 친구마다 다른 재주(powers_b도 여기서 따라와요). 친구를 만들기 전에 채워 둬야 해요

const M = (...a) => a.map(n => 'music/' + n + '.mp3'), D0 = new Date(), XMAS = D0.getMonth() === 11 && D0.getDate() < 27;
const SONGS = { yard: XMAS ? M('xmas', 'kids', 'playful') : M('kids', 'playful'), bath: M('toyhouse', 'comedy'), kit: M('dell', 'spider', 'playful'), bed: M('musicbox', 'lofi', 'fairy'), sleep: M('sleep', 'baby') };
// 켜기. o: {places 장소 목록(시험용), start 처음 장소, manual 저절로 안 돌림, songs 배경음악 목록, friends 처음 친구들}
export async function boot(canvas, o = {}) {
  W.init(canvas);
  // 그림 판을 잃으면 저장한 자리에서 새로 켜요(켜는 도중이어도). 1분에 세 번 넘게 잃으면 화질을 낮추고, 여섯 번이 넘으면 1분 쉬었다가 켜요
  W.R.onlost = () => { let ms = 900; try { Store.save(); const n = JSON.parse(sessionStorage.getItem('yj_lost') || '[]').filter(t => Date.now() - t < 60000); n.push(Date.now()); sessionStorage.setItem('yj_lost', JSON.stringify(n)); if (n.length > 3) localStorage.setItem('yj_q', '.7'); if (n.length > 6) ms = 60000; } catch { } setTimeout(() => location.reload(), ms); }; if (W.R.lost) W.R.onlost();
  Sky.init(); V.init(); S.names(); await loadMeta(); Glass.init(); const defs = o.places || PLACES; for (const d of defs) W.addPlace(d); for (const p of W.places) if (p.def.init) p.def.init(p);
  if (W.P.yard && W.P.bath) W.homeC = W.P.bath.x + 140; W.stops(); const at = o.start && W.P[o.start]; if (at) W.go(o.start, 0); else W.goHome(); W.cam.x = W.cam.to.b; W.cam.to = null; W.view = W.calcView();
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
    home() { W.goHome(); }, save() { return Store.save(); }, reset() { Store.clear(); }, lead: () => (W.lead && !W.lead.drawn ? W.lead.id : 'yuju'),
    sunset(done) { Dir.sunset(done); }, sunrise() { Dir.sunrise(); }, arrived(ids) { Dir.arrived(ids || []); },
    music(on) { return Music.toggle(on); }, sound(on) { S.mute(!on); }, blow(k) { Dir.blow(k); },
  };
  await Dir.start(game, o); await Store.load(o); game.first = !Store.had; prepare(); S.init(); S.warm(o.warm || WARM);   // 음식 효과 그림판과 소리 장치는 여기서 미리(첫 손길에 멈칫하거나 소리가 빠지지 않게)
  // 화면을 덮거나 앱을 나가면: 손을 모두 떼고, 소리를 멈추고, 저장해요
  const away = () => { for (const id of [...W.ptr.keys()]) W.up(id, true); Music.hidden(true); S.sleep(true); Store.save(); Log.save(); }, back = () => { last = performance.now(); S.sleep(false); Music.hidden(false); };
  document.addEventListener('visibilitychange', () => document.hidden ? away() : back()); addEventListener('pagehide', away); addEventListener('blur', () => { for (const id of [...W.ptr.keys()]) W.up(id, true); });
  let q0 = 1; try { q0 = +localStorage.getItem('yj_q') || 1; } catch { } if (q0 !== 1) W.R.resize(q0);
  // ---- 한 장면씩 ---- 화면이 바뀌는 때에 딱 맞춰 고르게 그려요. 60·120번 바뀌는 화면은 60번, 90번은 90번(어긋나게 건너뛰면 움직임이 떨려 보여요). 20초 쉬면 30번만 그려서 태블릿이 덜 뜨거워요
  let last = performance.now(), prev = 0, slow = 0, seen = 0, hz = 60, gi = 0, nth = 0; const run = { n: 0, ms: 0, slow: 0 }; game.log = n => Log.sum(n); game.stat = () => ({ fps: run.ms ? 1000 * run.n / run.ms : 0, slow: run.n ? run.slow / run.n : 0, q: W.R.q, hz });   // 최근 20초쯤 1초에 몇 장 그렸나(부모 메뉴에서 보여 줘요)
  const gaps = new Float32Array(15), frame = t => {
    if (W.stopped) return; requestAnimationFrame(frame); gaps[gi++] = t - prev; prev = t; if (gi === 15) { gi = 0; gaps.sort(); const m = 1000 / Math.max(3, gaps[7]); hz = [60, 72, 90, 120, 144].find(r => Math.abs(m - r) < r * .05) || m; }   // 화면이 1초에 몇 번 바뀌나(가운데 값)
    if (W.R.lost || W.paused || document.hidden) { last = t; return; } const rest = W.idle > 20, div = Math.max(1, Math.round(hz / (rest ? 30 : 60) - .17)); if (++nth < div) return; nth = 0;
    const ms = t - last; let dt = Math.min(.05, ms / 1000); last = t; if (Math.abs(dt - div / hz) < .0018) dt = div / hz; if (dt <= 0) return; game.frames = (game.frames || 0) + 1; if (!rest && ms < 500) { run.n++; run.ms += ms; if (ms > 40) run.slow++; if (run.n > 1200) { run.n /= 2; run.ms /= 2; run.slow /= 2; } } step(dt); W.draw(); Log.tick(dt);
    // 느리면 화질을 한 단계씩 낮춰요(1 → .85 → .7)
    if (!rest && ++seen > 90) { slow += ((dt > .021 ? 1 : 0) - slow) * .02; if (slow > .5 && W.R.q > .72) { slow = 0; seen = 0; W.R.resize(Math.max(.7, W.R.q - .15)); W.vw = W.R.vw; } }
  }; if (!o.manual) requestAnimationFrame(frame);
  setInterval(() => { if (!W.paused && !document.hidden && W.idle < 60) Store.save(); }, 5000);
  window.__w = { W, FX, K, S, V, Sky, Music, Friend, Glass, Store, Dir, step, bring, CAST, IDS, POW, game }; return game;
}
// 자주 쓰는 소리는 미리 풀어 둬요
const WARM = ['squish', 'pop', 'pick', 'boop', 'hop', 'flop', 'thud', 'tok', 'giggle', 'hum', 'boing', 'whee', 'splash', 'splashB', 'scrub', 'towel', 'shower', 'faucet', 'foampop', 'bubpop', 'blowbub', 'sparkle', 'heart', 'tada', 'fart', 'burp', 'chomp', 'munch', 'crunch', 'crunchS', 'gulp', 'mud', 'splat', 'snowrub', 'snowhit', 'wipe', 'whoosh', 'sneeze', 'ah', 'kiss', 'stretchL', 'squeakL', 'plop', 'drain'];
const PARTS = [Sky, V, { update: dt => W.tick(dt) }, { update: bump }, Glass, Dir, Xmas];   // 하나가 막혀도 나머지는 돌아가게 따로따로
export function step(dt) { for (const o of PARTS) try { o.update(dt); } catch (e) { tell(e); } }
export async function bring(id, x, lane, o) { const f = await Friend.make(id, x, lane, o); W.add(f); return f; }

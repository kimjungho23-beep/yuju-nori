// 저장: 유주가 바꿔 놓은 세상을 그대로 기억해요. 두 칸에 번갈아 적어서 한쪽이 망가져도 다른 쪽으로 되살려요.
import { W, clamp } from './core/world.js';
import { Dir } from './director.js';
import { CAST } from './core/friend.js';

const KEY = 'yj_world', obj = v => v && typeof v === 'object' ? v : {}, num = (v, d, a = -1e6, b = 1e6) => typeof v === 'number' && isFinite(v) ? clamp(v, a, b) : d;
const get = k => { try { const o = JSON.parse(localStorage.getItem(k)); return o && typeof o === 'object' && o.v === 1 && Number.isSafeInteger(o.n) && o.n > 0 ? o : null; } catch { return null; } };
export const Store = {
  had: false, n: 0, off: false, data: null,
  read() { const a = get(KEY + '0'), b = get(KEY + '1'); return !a ? b : !b ? a : a.n > b.n ? a : b; },
  // 하룻밤이 지났는지: 켠 날(dir.day)이나 저장한 날이 오늘이 아니면. 켜 둔 채 날이 바뀌면 저장 시각은 벌써 오늘이라 둘 다 봐요
  // 장소마다 def.save(p) → 저장할 것, def.load(p, 저장한 것, 하룻밤 지났는지)
  save() {
    if (this.off || !this.ready) return false; const o = { v: 1, n: ++this.n, at: Date.now(), hour: W.hour, friends: [], places: {} };
    for (const f of W.friends) { if (f.drawn || f.temp) continue; const c = f.skin.save(); o.friends.push({ id: f.id, x: Math.round(f.x), l: Math.round(f.lane), s: f.sizeTo !== 1 && !f.front ? +f.sizeTo.toFixed(2) : undefined, z: f.mode === 'sleep' ? 1 : undefined, k: f.slot && f.slot.key || undefined, c: Object.keys(c).length ? c : undefined, p: f.stick.filter(q => q.id).map(q => ({ id: q.id, u: +num(q.u, .5, -2, 2).toFixed(3), v: +num(q.v, .4, -2, 2).toFixed(3), w: q.w, r: q.rot ? +num(q.rot, 0).toFixed(2) : undefined })) }); }
    for (const p of W.places) if (p.def.save) { try { const d = p.def.save(p); if (d !== undefined) o.places[p.id] = d; } catch (e) { console.warn('저장 못 함', p.id, e); const q = this.read(), v = q && q.places && q.places[p.id]; if (v !== undefined && v !== null) o.places[p.id] = v; } } o.dir = Dir.save();
    try { localStorage.setItem(KEY + (this.n % 2), JSON.stringify(o)); return true; } catch (e) { return false; }
  },
  async load(opt = {}) {
    const o = opt.fresh ? null : this.read(); this.had = !!o; if (o) this.n = o.n; const now = new Date().toDateString(), was = o && obj(o.dir).day, night = !!o && (new Date(o.at).toDateString() !== now || typeof was === 'string' && was !== now); this.data = o;
    if (o && !night) W.hour = num(o.hour, 10, 0, 24); if (o && o.places) for (const p of W.places) if (p.def.load && o.places[p.id] !== undefined) { try { p.def.load(p, o.places[p.id], night); } catch (e) { console.warn('되살리지 못한 장소', p.id, e); } }
    await Dir.cast(o, night, opt); this.ready = true; return o;
  },
  clear() { this.off = true; try { localStorage.removeItem(KEY + '0'); localStorage.removeItem(KEY + '1'); } catch { } },
  ok: q => q && typeof q === 'object' && Object.hasOwn(CAST, q.id) && typeof q.x === 'number' && isFinite(q.x), num,
};

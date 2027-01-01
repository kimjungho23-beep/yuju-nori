// 목소리: 안내 목소리(voice/g5)와 친구 목소리(voice/f1). 파일 이름 = 문장 글자로 만든 번호(FNV-1a)
// 원칙: 시키지 않고, 아이가 한 일을 짧게 말해요. 자주 말하지 않고, 같은 말을 되풀이하지 않아요.
import { S } from './sound.js';

export const sayText = t => String(t).replace(/후~+/g, '후우').replace(/호~+/g, '호오').replace(/[~♪♫♬★☆♥♡…]+/g, ' ').replace(/\s+/g, ' ').trim();
export const vHash = t => { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); };
// 받침에 따라 조사 고르기: J('곰','이') → '곰이', J('사자','이') → '사자가'
const PAIR = { '이': ['이', '가'], '은': ['은', '는'], '을': ['을', '를'], '과': ['과', '와'], '아': ['아', '야'], '이에요': ['이에요', '예요'], '으로': ['으로', '로'] };
export const J = (w, j) => { const c = w.charCodeAt(w.length - 1) - 0xAC00, b = c >= 0 && c < 11172 && c % 28 > 0, P = PAIR[j]; return w + (P ? P[b && !(j === '으로' && c % 28 === 8) ? 0 : 1] : j); };

// 톤이 센 말은 작게, 드물게: [크기, 온 마을에서 다시 말하기까지 초]. 나머지는 10초
const JOKE = '히히, 장난이야!';
const CALM = { '으악, 차가워!': [.6, 45], '깜짝이야, 히히!': [.7, 25], '히히!': [.8, 12], '히히히, 간지러워!': [.62, 26], [JOKE]: [.66, 90] };
export const V = {
  on: true, rate: 1, quiet: null, set: null, fset: null, dir: 'voice/g5/', fdir: 'voice/f1/', now: null, next: null, t: 0, lolT: 0, lastEnd: -99, hist: new Map(), miss: new Set(), caption: null,
  init() { const P = window.VOICE_PACK, F = window.FRIEND_PACK; if (P && P.h) { this.set = new Set(P.h.split(' ')); this.dir = `voice/${P.id}/`; } if (F && F.h) { this.fset = new Set(F.h.split(' ')); this.fdir = `voice/${F.id}/`; } },
  has(t) { return !this.set || this.set.has(vHash(sayText(t))); },
  fhas(id, t) { if (!this.fset) return false; const s = sayText(t); return this.fset.has(vHash(id + '|' + s)) || this.fset.has(vHash(s)); },
  url(t) { const h = vHash(sayText(t)); if (this.set && !this.set.has(h)) { this.miss.add(sayText(t)); return null; } return this.dir + h + '.mp3'; },
  furl(id, t) { const s = sayText(t), a = vHash(id + '|' + s), b = vHash(s); if (!this.fset) return null; return this.fset.has(a) ? this.fdir + a + '.mp3' : this.fset.has(b) ? this.fdir + b + '.mp3' : null; },
  warm(list) { for (const t of list) { const u = this.url(t); if (u) S.load(u, true); } },
  // 안내 목소리. t는 문장이나 문장 여러 개(덜 쓴 것으로). pri 0=비었을 때만, 1=보통, 2=꼭
  say(t, o = {}) {
    if (!this.on || !S.ctx || !S.awake || document.hidden) return false; const pri = o.pri === undefined ? 1 : o.pri; let L = Array.isArray(t) ? t.slice() : [t]; L = L.filter(x => x && this.has(x) || (x && this.miss.add(sayText(x)) && false)); if (!L.length) return false; L.sort((a, b) => (this.hist.get(a) || -1e3) - (this.hist.get(b) || -1e3)); const s = L[0], ago = this.t - (this.hist.get(s) === undefined ? -1e3 : this.hist.get(s));
    if (pri < 2 && ago < (o.again === undefined ? 45 : o.again)) return false; if (this.now && !this.now.f) { if (pri === 2 && this.now.pri < 2) this.cut(); else if (pri >= 1) { this.next = { t: s, o, at: this.t }; return true; } else return false; }
    if (pri < 2 && this.t - this.lastEnd < (o.gap === undefined ? 4 : o.gap)) return false; if (this.now && this.now.f && pri < 2 || pri < 2 && this.quiet && this.quiet()) { if (!this.next || pri >= (this.next.o.pri === undefined ? 1 : this.next.o.pri)) this.next = { t: s, o, at: this.t }; return true; } if (this.now) this.cut(); this.hist.set(s, this.t); this.speak(this.url(s), s, pri, o); return true;
  },
  // 친구가 직접 하는 말. 하나의 문장이나 여럿 중 하나. 없는 문장은 조용히 넘어가요
  fr(f, t, o = {}) {
    if (!this.on || !S.ctx || !S.awake || document.hidden || !o.must && S.far && S.far(f.x)) return false; const L = (Array.isArray(t) ? t : [t]).filter(x => (x !== JOKE || window.APP?.pranks?.canSay !== false) && this.fhas(f.id, x) && (o.must || o.again === 0 || !(this.t - this.hist.get('*' + x) < (CALM[x] ? CALM[x][1] : 10)))); if (!L.length) return false;   // 다른 친구라도 같은 말은 10초 안에 되풀이하지 않아요
    L.sort((a, b) => (this.hist.get(f.id + a) || -1e3) - (this.hist.get(f.id + b) || -1e3)); const s = L[0], ago = this.t - (this.hist.get(f.id + s) === undefined ? -1e3 : this.hist.get(f.id + s)); if (ago < (o.again === undefined ? 14 : o.again) && !o.must) return false; if (this.now) { if (o.must && this.now.f) this.cut(); else return false; }
    if (s === JOKE) window.APP?.pranks?.said();
    this.hist.set(f.id + s, this.t); this.hist.set('*' + s, this.t); this.speak(this.furl(f.id, s), s, 0, { ...o, f }); return true;
  },
  speak(u, s, pri, o) {
    if (!u) return; const me = this.now = { pri, f: o.f || null, s, t: this.t, max: 9 }; if (!o.f) S.duck(true); if (this.caption) this.caption(s, o.f);
    S.load(u, true).then(b => { if (this.now !== me) return; if (!b) { this.end(me); return; } me.max = b.duration / (this.rate * (o.p || 1)) + .4; me.t = this.t; const id = 'v'; S.list[id] = u; me.h = S.play(id, { bus: 'voice', v: (o.v !== undefined ? o.v : (o.f ? .62 * (CALM[s] ? CALM[s][0] : 1) : .9)) * (b.nk || 1), fade: .025, p: this.rate * (o.p || 1), rnd: 0, gap: 0, x: o.f ? o.f.x : undefined, late: true, end: () => this.end(me) }); if (!me.h) { this.end(me); return; } if (o.f) { o.f.mouthTo = 1; o.f.talking = me; } if (o.start) o.start(); });
    me.done = o.end;
  },
  end(me) { if (this.now !== me) return; this.now = null; this.lastEnd = me.f ? this.lastEnd : this.t; if (me.f) { me.f.talking = null; me.f.mouthTo = 1; } else S.duck(false); if (this.caption) this.caption('', null); if (me.done) me.done(); },
  cut() { const m = this.now; if (!m) return; m.done = null; if (m.h) m.h.stop(.06); this.next = null; this.end(m); },
  // 기다리던 한마디는 손이 쉬고 있을 때만. 3초가 지나면 잊어요(뒷북 금지)
  update(dt) { this.t += dt; const m = this.now; if (m) { if (this.t - m.t > m.max) { if (m.h) m.h.stop(.06); this.end(m); } return; } const n = this.next; if (!n) return; if (this.t - n.at > 3) { this.next = null; return; } if (this.quiet && this.quiet() && (n.o.pri || 1) < 2) return; this.next = null; this.hist.set(n.t, this.t); this.speak(this.url(n.t), n.t, n.o.pri === undefined ? 1 : n.o.pri, n.o); },
};

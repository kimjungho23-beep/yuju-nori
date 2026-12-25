// 코드에 적힌 말 가운데 녹음이 없는 것 찾기: node nomiss.mjs  → nomiss.json, 요약
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..') + '/';
const say = t => String(t).replace(/후~+/g, '후우').replace(/호~+/g, '호오').replace(/[~♪♫♬★☆♥♡…]+/g, ' ').replace(/\s+/g, ' ').trim();
const vh = t => { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); };
const win = {}; new Function('window', fs.readFileSync(R + 'voice/list.js', 'utf8'))(win); new Function('window', fs.readFileSync(R + 'voice/friends.js', 'utf8'))(win);
const G = new Set(win.VOICE_PACK.h.split(' ')), F = new Set(win.FRIEND_PACK.h.split(' '));
const PAIR = { '이': ['이', '가'], '은': ['은', '는'], '을': ['을', '를'], '과': ['과', '와'], '아': ['아', '야'], '이에요': ['이에요', '예요'], '으로': ['으로', '로'] };
const J = (w, j) => { const c = w.charCodeAt(w.length - 1) - 0xAC00, b = c >= 0 && c < 11172 && c % 28 > 0, P = PAIR[j]; return w + (P ? P[b && !(j === '으로' && c % 28 === 8) ? 0 : 1] : j); };
const meta = JSON.parse(fs.readFileSync(R + 'world/fr.json', 'utf8')); const names = [...new Set(Object.values(meta).map(m => m && m.name).filter(Boolean))];
const files = []; for (const d of ['world', 'world/core', 'world/places']) for (const f of fs.readdirSync(R + d)) if (f.endsWith('.js') && !/^_|files\.js/.test(f)) files.push(d + '/' + f);
const strip = s => s.replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');
const miss = {}, fr = {}; let n = 0;
for (const f of files) { const s = strip(fs.readFileSync(R + f, 'utf8'));
  for (const m of s.matchAll(/(\w+(?:\.\w+)*|\])\.(say|fr)\(/g)) {   // 부르는 곳에서 괄호 짝 찾기
    let i = m.index + m[0].length, dep = 1, q = null, st = i; while (i < s.length && dep) { const c = s[i]; if (q) { if (c === '\\') i++; else if (c === q) q = null; } else if (c === "'" || c === '"' || c === '`') q = c; else if (c === '(') dep++; else if (c === ')') dep--; i++; }
    const arg = s.slice(st, i - 1), guide = m[1] === 'V' && m[2] === 'say';
    for (const lit of arg.matchAll(/'((?:[^'\\]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)) { const t = lit[1] !== undefined ? lit[1] : lit[2]; if (!/[가-힣]/.test(t) || !guide && !/[!?.~]$/.test(t.trim())) continue; n++;
      if (/\$\{/.test(t)) { const e = names.map(nm => t.replace(/\$\{\s*J\(([^,]+),\s*'([^']+)'\)\s*\}/g, (_, a, j) => J(nm, j)).replace(/\$\{[^}]*\}/g, nm)); const no = e.filter(x => guide ? !G.has(vh(say(x))) : ![...Object.keys(meta)].some(id => F.has(vh(id + '|' + say(x)))) && !F.has(vh(say(x)))); if (no.length) (guide ? miss : fr)[t + ' ×' + no.length] = f; }
      else { const h = vh(say(t)); if (guide) { if (!G.has(h)) miss[t] = f; } else if (!F.has(h) && !Object.keys(meta).some(id => F.has(vh(id + '|' + say(t))))) fr[t] = f; } } } }
fs.writeFileSync(path.join(R, 'nomiss.json'), JSON.stringify({ miss, fr }, null, 1)); console.log('말', n, '녹음 없는 안내', Object.keys(miss).length, '없는 친구 말', Object.keys(fr).length);
const by = {}; for (const [t, f] of Object.entries(miss)) (by[f] = by[f] || []).push(t); for (const f in by) console.log(f, by[f].join(' / ')); console.log('친구:', Object.entries(fr).map(([t, f]) => t + '(' + f.split('/').pop() + ')').join(' / '));

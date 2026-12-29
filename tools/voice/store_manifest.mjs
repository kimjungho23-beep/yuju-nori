// 출시판에서 다시 녹음할 목록 만들기 → docs/voice_store_manifest.json, docs/voice_store_list.md
//
//   node tools/voice/store_manifest.mjs
//
// 이름(유주)이 든 녹음을 모두 찾아, 같은 파일 이름으로 voice_store/ 아래에 만들 새 대사를 적어요. 원본 voice/는 읽기만 해요.
// 새 대사는 js/app_mode.js의 표(LINES, swap)를 그대로 써요. 표를 고쳤으면 다시 돌려요
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), at = p => path.join(ROOT, p), read = p => fs.readFileSync(at(p), 'utf8'), WORD = '유주';
// js/app_mode.js와 녹음 목록을 화면 없이 읽기
const fake = { window: {}, document: { querySelector: () => null, querySelectorAll: () => [], addEventListener() { }, readyState: 'complete' }, navigator: {} };
vm.createContext(fake); for (const f of ['js/app_mode.js', 'voice/list.js', 'voice/friends.js']) vm.runInContext(read(f), fake, { filename: f });
const { APP, VOICE_PACK: G, FRIEND_PACK: F } = fake.window;

// classic.html의 sayText·vHash와 똑같아야 해요(소리 파일 이름을 만드는 법)
const sayText = t => String(t).replace(/후~+/g, '후우').replace(/호~+/g, '호오').replace(/[~♪♫♬★☆♥♡…]+/g, ' ').replace(/\s+/g, ' ').trim();
const vHash = t => { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); };

const NAMES = Object.fromEntries([...read('tools/voice/friends.py').match(/NAME = dict\(([\s\S]*?)\)/)[1].matchAll(/(\w+)='([^']+)'/g)].map(m => [m[1], m[2]]));
const strs = x => typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(strs) : [];
const own = [...read('tools/voice/friends.py').matchAll(/'([^'\n]*유주[^'\n]*)'/g)].map(m => m[1]);
const LINES = [...new Set([...JSON.parse(read('tools/voice/lines.json')).map(x => x.t), ...strs(JSON.parse(read('train/voice_lines.json'))), ...own].map(sayText))].filter(t => t.includes(WORD));

const list = [], seen = new Set(), put = (pack, h, line, id, name) => {
  const src = `voice/${pack.id}/${h}.${pack.ext || 'mp3'}`; if (seen.has(src)) return; seen.add(src);
  if (!fs.existsSync(at(src))) { console.log('! 목록에는 있는데 파일이 없어요: ' + src); process.exitCode = 1; }
  list.push({ source: src, target: src.replace(/^voice\//, 'voice_store/'), pack: pack.id, speaker: id, speakerName: name, original: line, suggested: APP.swap(line) });
};
const gs = new Set(G.h.split(' ')), fs1 = new Set(F.h.split(' '));
for (const t of LINES) {
  if (gs.has(vHash(t))) put(G, vHash(t), t, 'guide', '안내 목소리');
  for (const [id, name] of Object.entries(NAMES)) if (fs1.has(vHash(id + '|' + t))) put(F, vHash(id + '|' + t), t, id, name);
  if (fs1.has(vHash(t))) t.startsWith('나는 유주') ? put(F, vHash(t), t, 'yuju', '유주(출시판에서는 꼬마)') : put(F, vHash(t), t, 'friend', '공통 친구');
}
const ko = (a, b) => a.localeCompare(b, 'ko'); list.sort((a, b) => (a.pack === b.pack ? 0 : a.pack === 'g5' ? -1 : 1) || ko(a.original, b.original) || ko(a.speakerName, b.speakerName));
for (const x of list) if (x.suggested.includes(WORD)) { console.log(`! 추천 대사에 이름이 남았어요: ${x.suggested}`); process.exitCode = 1; }

const n = k => list.filter(x => x.pack === k).length, uniq = [...new Set(list.map(x => x.original))], sum = { files: list.length, g5: n('g5'), f1: n('f1'), uniqueLines: uniq.length };
fs.writeFileSync(at('docs/voice_store_manifest.json'), JSON.stringify({ note: '저절로 만들어지는 파일: node tools/voice/store_manifest.mjs. target에 같은 이름으로 만들고, source(원본)는 고치거나 지우지 않아요', summary: sum, items: list }, null, 1) + '\n');
const row = a => '| ' + a.join(' | ') + ' |', f1 = list.filter(x => x.pack === 'f1'), md = [
  '# 출시판 대체 녹음 목록', '', '`node tools/voice/store_manifest.mjs`가 만들어요. 손으로 고치지 않아요. 기계가 읽을 것은 `docs/voice_store_manifest.json`이에요.', '',
  `- 모두 **${sum.files}개 파일**, 고유 문장 **${sum.uniqueLines}개**`, `- 안내 목소리 \`g5\` ${sum.g5}개, 친구 목소리 \`f1\` ${sum.f1}개`, '',
  '## 만드는 법', '',
  '1. 원본 `voice/g5`, `voice/f1`은 고치거나 지우지 않아요.', '2. 새 녹음은 `voice_store/g5`, `voice_store/f1`에 **원본과 똑같은 파일 이름**으로 넣어요. 파일 이름은 원래 대사로 만든 열쇠라서, 대사가 바뀌어도 이름은 그대로예요.',
  '3. 화자마다 원본과 같은 목소리, 같은 크기, mp3로 맞춰요.', '4. `node tools/build_store.mjs`가 패키징할 때 덮어쓰고, 아직 없는 녹음이 몇 개인지 알려 줘요.', '',
  `## 안내 목소리 g5 (${sum.g5}개)`, '', row(['파일', '기존 대사', '추천 대사']), row(['---', '---', '---']), ...list.filter(x => x.pack === 'g5').map(x => row(['`' + path.posix.basename(x.source) + '`', x.original, x.suggested])), '',
  `## 친구 목소리 f1 (${sum.f1}개)`, '',
  ...[...new Set(f1.map(x => x.original))].flatMap(t => { const L = f1.filter(x => x.original === t); return [`### ${t} → ${L[0].suggested} (${L.length}개)`, '', row(['파일', '화자 ID', '화자']), row(['---', '---', '---']), ...L.map(x => row(['`' + path.posix.basename(x.source) + '`', '`' + x.speaker + '`', x.speakerName])), '']; }),
];
fs.writeFileSync(at('docs/voice_store_list.md'), md.join('\n').trimEnd() + '\n');
console.log(`파일 ${sum.files}개 (g5 ${sum.g5} · f1 ${sum.f1}), 고유 문장 ${sum.uniqueLines}개 → docs/voice_store_manifest.json, docs/voice_store_list.md`);

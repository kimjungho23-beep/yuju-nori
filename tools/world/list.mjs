// 서비스워커가 태블릿에 저장할 파일 목록 만들기 → world/files.js (경로마다 내용 해시)
//
//   node tools/world/list.mjs          목록 새로 만들기. 파일을 하나라도 고쳤으면 올리기 전에 꼭 돌려요
//                                      (index.html 안의 코드 해시 <script id="mods">도 함께 고쳐요)
//   node tools/world/list.mjs v83      버전도 올리기: sw.js의 VERSION과 index.html, classic.html의 APP_VERSION을 함께 바꿔요
//   node tools/world/list.mjs --check  아무것도 안 쓰고, 목록이 지금 파일과 맞는지만 보기(다르면 1로 끝나요)
//
// 돌릴 때마다 반만 저장된 코드, 이름이 안 맞는 import, 깃허브 페이지에 안 올라가는 파일 이름도 찾아 「!」로 알려 줘요. 「!」가 있으면 올리지 마세요
//
// 넣는 것과 빼는 것은 아래 LISTS와 skip에서 정해요. 처음 듣는 안내는 설치할 때 받고 나머지 녹음은 켜진 뒤 천천히 받아요.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { execFileSync, spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), at = p => path.join(ROOT, p), OUT = 'world/files.js';
const LISTS = ['index.html', 'classic.html', 'manifest.json', 'icons', 'voice/list.js', 'voice/friends.js', 'sfx', 'music', 'chars', 'js', 'css', 'train', 'world'];
// 음성 내려받기가 채 끝나기 전에 인터넷을 꺼도 첫 안내와 친구 인사, 퍼즐·그림은 들려요.
// 이름표와 문장 번호는 classic.html의 vHash와 같아요. 예전에 무음이던 '옷'과 '목'도 내용 해시로 확인해요.
const coreTags = new Set(['lit', 'name', 'num', 'pz', 'intro', 'draw', 'mu']);
const coreSpeech = new Set(['31a4bdf6', 'ab520f04']);
function speechId(t) {
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}
for (const { t, tag } of JSON.parse(fs.readFileSync(at('tools/voice/lines.json'), 'utf8'))) {
  if (!coreTags.has(tag) && !/배고파요! 맛있는|숨을게, 잘 봐!|진흙 웅덩이를 찾았어요!|물감 놀이를 해요!/.test(t)) continue;
  coreSpeech.add(speechId(t));
}
// js/ego.js의 지도 인사. 첫 친구는 매번 달라져요. fUrl이 고르는 개별 녹음과 공통 녹음을 모두 챙겨요.
const friends = Object.keys(JSON.parse(fs.readFileSync(at('world/fr.json'), 'utf8')));
const friendClips = new Set(fs.readFileSync(at('voice/friends.js'), 'utf8').match(/\b[0-9a-f]{8}\b/g));
for (const line of ['유주야! 또 만났네!', '유주야, 왔구나!', '재밌었어? 또 놀자!', '유주야! 나랑 놀자!']) {
  coreSpeech.add(speechId(line));
  for (const t of [line, ...friends.map(who => who + '|' + line)]) {
    const id = speechId(t);
    if (!friendClips.has(id)) continue;
    const p = 'voice/f1/' + id + '.mp3';
    if (!fs.existsSync(at(p))) throw Error('설치할 녹음이 없어요 ' + p);
    LISTS.push(p);
  }
}
for (const id of coreSpeech) {
  const p = 'voice/g5/' + id + '.mp3';
  if (!fs.existsSync(at(p))) throw Error('설치할 녹음이 없어요 ' + p);
  LISTS.push(p);
}
const TEXT = /\.(html|js|mjs|css|json|svg|txt)$/;
const git = (...a) => { try { return execFileSync('git', ['-c', 'core.quotepath=off', ...a], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26 }).split('\n').filter(Boolean); } catch { return []; } };   // 읽기만 해요. 깃이 없으면 빈 목록
const ignored = new Set(git('ls-files', '--others', '--ignored', '--exclude-standard', '--', ...LISTS));   // .gitignore에 걸린 것(예: chars/원본)은 올라가지 않으니 목록에서도 빼요
// 밑줄이나 점으로 시작하는 이름은 깃허브 페이지가 올려 주지 않아서 목록에 넣으면 설치가 통째로 실패해요
const hid = p => p.split('/').some(n => /^[_.]/.test(n) || n.endsWith('~'));
const skip = p => hid(p) || ignored.has(p) || /\.md$/.test(p) || p === OUT || (p.startsWith('world/') && p.endsWith('.html')) || p === 'train/img/tn_cap.webp' || p === 'chars/bg_land_winter.png';   // tn_cap: 아무도 안 쓰는 그림. bg_land_winter.png: 원본 그림이라 깃에 없어요(놀이는 .webp를 써요)

const walk = p => { const s = fs.statSync(at(p), { throwIfNoEntry: false }); if (!s) return []; return s.isFile() ? [p] : fs.readdirSync(at(p)).flatMap(n => walk(p + '/' + n)); };
const bytes = p => { const b = fs.readFileSync(at(p)); return TEXT.test(p) ? Buffer.from(b.toString('latin1').replace(/\r\n/g, '\n'), 'latin1') : b; };   // 줄바꿈은 LF로 맞춰서(깃에 올라가는 모양). sw.js의 hash와 똑같아야 해요
const hash = b => crypto.createHash('sha256').update(b).digest('hex').slice(0, 12), mb = n => (n / 1048576).toFixed(2) + 'MB';
const find = (f, re) => { const m = re.exec(fs.readFileSync(at(f), 'utf8')); if (!m) throw Error(f + '에서 버전을 찾지 못했어요'); return m[1]; };
const inSW = () => find('sw.js', /const VERSION = '([^']+)'/), inPage = (f = 'index.html') => find(f, /APP_VERSION='([^']+)'/);

const arg = process.argv[2] || '', check = arg === '--check'; let bad = 0; const say = (...a) => console.log(...a), warn = t => { bad++; console.log('! ' + t); };
if (arg && !check) {
  if (!/^v\d+$/.test(arg)) { say('버전은 v83처럼 써 주세요'); process.exit(1); }
  for (const [f, re] of [['sw.js', /(const VERSION = ')[^']+/], ['index.html', /(APP_VERSION=')[^']+/], ['classic.html', /(APP_VERSION=')[^']+/]]) { const t = fs.readFileSync(at(f), 'utf8'); fs.writeFileSync(at(f), t.replace(re, (m, a) => a + arg)); }
}
// index.html에 모듈마다 내용 해시를 못 박기(import map). 화면과 코드가 섞이지 않게 하는 첫 번째 자물쇠예요(두 번째는 sw.js)
const PINS = [...walk('world').filter(p => !skip(p) && p.endsWith('.js')), 'world/shell.css', 'js/app_mode.js', 'voice/list.js', 'voice/friends.js'].sort(), MODS = /(<script type="importmap" id="mods">)[^<]*(<\/script>)/;
const page = fs.readFileSync(at('index.html'), 'utf8'), map = '{"imports":{\n' + PINS.map(p => `"./${p}":"./${p}?h=${hash(bytes(p))}"`).join(',\n') + '\n}}', want = page.replace(MODS, (m, a, b) => a + (page.includes('\r\n') ? map.replace(/\n/g, '\r\n') : map) + b);
if (!MODS.test(page)) warn('index.html에 <script type="importmap" id="mods">가 없어요'); if (want !== page) check ? warn('index.html 안의 코드 해시가 지금 코드와 달라요 → node tools/world/list.mjs') : fs.writeFileSync(at('index.html'), want);
for (const p of ['index.html', 'classic.html', 'manifest.json', 'voice/list.js', 'voice/friends.js', 'train/index.html', 'world/main.js', 'world/shell.js', 'world/shell.css']) if (!fs.existsSync(at(p))) warn('꼭 있어야 할 파일이 없어요: ' + p);
const v = inSW(); for (const f of ['index.html', 'classic.html']) if (inPage(f) !== v) warn(`버전이 서로 달라요: sw.js ${v}, ${f} ${inPage(f)} → node tools/world/list.mjs ${v}`);
// 화면에 보여 주는 출시 번호(1.0.1처럼)는 위의 안쪽 번호와 따로예요. 네 곳이 같아야 해요. 큰 업데이트 X.0.0 · 기능 추가 1.X.0 · 작은 수정 1.0.X
const shown = [['index.html', /APP_RELEASE='([^']+)'/], ['classic.html', /APP_RELEASE='([^']+)'/], ['package.json', /"version": "([^"]+)"/], ['android/app/build.gradle', /versionName = "([^"]+)"/]].map(([f, re]) => [f, find(f, re)]);
for (const [f, n] of shown) if (n !== shown[0][1] || !/^\d+\.\d+\.\d+$/.test(n)) warn(`출시 번호가 서로 달라요: index.html ${shown[0][1]}, ${f} ${n}`);

let was = { v: '', f: {} }; try { was = JSON.parse(fs.readFileSync(at(OUT), 'utf8').replace(/^[^{]*/, '').replace(/;\s*$/, '')); } catch { }
const all = LISTS.flatMap(walk), files = all.filter(p => !skip(p)).sort(), now = {}, size = {}; let sum = 0, code = '';
for (const p of files) { const b = bytes(p); now[p] = hash(b); size[p] = b.length; sum += b.length; if (/^world\/.*\.(js|json|css)$|^index\.html$/.test(p)) code += b.toString('utf8') + '\n'; }

// 처음 설치할 때만 쓰는 작은 파일 묶음. 크기와 순번은 이번 파일 목록(f)을 기준으로 해요.
// 이름별로 자리를 정해 파일 하나를 고쳐도 다른 묶음이 줄줄이 달라지지 않아요.
const bins = new Map(), batches = [];
files.forEach((p, i) => {
  const kind = /^voice\/(g5|f1)\//.test(p) ? 'voice' :
    size[p] <= 32768 && p.endsWith('.webp') ? 'art' :
    size[p] <= 32768 && /^(world\/)?sfx\/[^/]+\.mp3$/.test(p) ? 'fx' : '';
  if (!kind) return;
  const id = parseInt(hash(Buffer.from(p)).slice(0, 4), 16) % (kind === 'fx' ? 6 : 16);
  const name = 'offline/' + kind + '-' + String(id).padStart(2, '0') + '.bin';
  if (!bins.has(name)) bins.set(name, []);
  bins.get(name).push([i, size[p]]);
});
if (!check) fs.mkdirSync(at('offline'), { recursive: true });
let packed = 0;
for (const name of [...bins.keys()].sort()) {
  const parts = bins.get(name), data = Buffer.concat(parts.map(([i]) => bytes(files[i])));
  const path = at(name);
  if (!fs.existsSync(path) || !fs.readFileSync(path).equals(data)) {
    if (check) warn('설치 묶음이 달라요 ' + name + ' → node tools/world/list.mjs');
    else fs.writeFileSync(path, data);
  }
  packed += parts.length;
  batches.push([name, hash(data), parts]);
}
say('  첫 설치용 묶음 ' + batches.length + '개 · 작은 파일 ' + packed + '개 · 처음 받을 파일 ' + (files.length - packed + batches.length) + '개');

// 고쳐진 것 보여 주기
const add = files.filter(p => !(p in was.f)), mod = files.filter(p => p in was.f && was.f[p] !== now[p]), del = Object.keys(was.f).filter(p => !(p in now)), get = [...add, ...mod].reduce((n, p) => n + size[p], 0);
const same = !add.length && !mod.length && !del.length && was.v === v && JSON.stringify(was.b) === JSON.stringify(batches), few = L => L.slice(0, 8).join(', ') + (L.length > 8 ? ` … 모두 ${L.length}개` : '');
const by = {}; for (const p of files) { const k = p.includes('/') ? p.split('/')[0] : '맨 위'; (by[k] = by[k] || [0, 0])[0]++; by[k][1] += size[p]; }
say(`${v} · 파일 ${files.length}개 · ${mb(sum)}`); say('  ' + Object.entries(by).map(([k, [n, b]]) => `${k} ${n}개 ${mb(b)}`).join(' · '));
if (same) say('  지난 목록과 똑같아요'); else { if (was.v !== v) say(`  버전 ${was.v || '(없음)'} → ${v}`); if (add.length) say('  새로 생김: ' + few(add)); if (mod.length) say('  바뀜: ' + few(mod)); if (del.length) say('  없어짐: ' + few(del)); say(`  지난 버전에서 새로 받을 양: ${mb(get)}`); }

// 목록에서 빠지는데 코드가 부르는 것이 있으면 태블릿에서 안 나와요
for (const p of all.filter(p => p.startsWith('world/') && p !== OUT && skip(p) && !/\.(md|html)$/.test(p))) { const n = path.basename(p); if (code.includes(n) || code.includes(`'${n.replace(/\.\w+$/, '')}'`)) warn(`코드가 ${p}를 부르는데, 밑줄이나 점으로 시작하는 파일은 깃허브 페이지에 안 올라가요. 이름을 바꿔 주세요`); }
// 모듈이 서로 부르는 파일이 정말 있는지
for (const p of files.filter(p => /^world\/.*\.js$/.test(p))) for (const m of fs.readFileSync(at(p), 'utf8').matchAll(/(?:from|import)\s*\(?\s*'(\.{1,2}\/[^']+)'/g)) { const q = path.posix.join(path.posix.dirname(p), m[1]); if (!q.endsWith('/') && !(q in now)) warn(`${p}가 부르는 ${q}가 없어요`); }
// 반만 저장된 파일이나 이름이 안 맞는 import가 하나라도 있으면 새 앱이 아예 안 켜져요. 코드를 돌리지는 않고 읽어서 맞춰만 봐요
const TRY = `import vm from 'node:vm'; import fs from 'node:fs'; import path from 'node:path';
const M = {}, bad = (f, e) => console.log(f + ': ' + String(e.message).split('\\n')[0]), dep = {}, ok = f => !!M[f] && !dep[f].some(d => !M[d]);
for (const f of process.argv.slice(1)) try { const t = fs.readFileSync(f, 'utf8'); if (f.endsWith('.json')) JSON.parse(t); else M[f] = new vm.SourceTextModule(t, { identifier: f }); } catch (e) { bad(f, e); }
const to = (n, f) => path.posix.join(path.posix.dirname(f), n);
for (const f in M) dep[f] = [...fs.readFileSync(f, 'utf8').matchAll(/(?:from|import)\\s*'(\\.{1,2}\\/[^']+)'/g)].map(m => to(m[1], f));
for (let n = -1; n !== Object.keys(M).length;) { n = Object.keys(M).length; for (const f in M) if (!ok(f)) delete M[f]; }
for (const f in M) try { if (M[f].status === 'unlinked') await M[f].link((n, r) => M[to(n, r.identifier)]); } catch (e) { bad(f, e); }
console.log('끝');`;
{ const r = spawnSync(process.execPath, ['--experimental-vm-modules', '--no-warnings', '--input-type=module', '-e', TRY, ...files.filter(p => /^world\/.*\.(js|json)$/.test(p))], { cwd: ROOT, encoding: 'utf8' }), L = (r.stdout || '').split('\n').filter(Boolean); if (L.pop() !== '끝') warn('코드가 서로 맞는지 볼 수 없었어요. 노드 판을 확인해 주세요: ' + String(r.error || r.stderr || '').slice(0, 200)); else for (const t of L) warn('이대로 올리면 안 켜져요: ' + t); }

// 목록에는 있는데 커밋에 안 담기면, 태블릿이 그 파일을 못 받아 새 버전이 통째로 설치되지 않아요
const left = [...new Set(git('status', '--porcelain', '--no-renames', '--untracked-files=all', '--', ...LISTS, 'sw.js', 'offline').map(l => l.slice(3)).filter(p => p in now || p === OUT || p === 'sw.js' || bins.has(p)))];
if (left.length) say(`  아직 커밋에 없는 것 ${left.length}개: ${few(left)}\n    → 이 목록과 함께 커밋해야 태블릿이 새 버전을 받을 수 있어요`);

if (check) { if (!same) warn('목록이 지금 파일과 달라요 → node tools/world/list.mjs'); say(bad ? `고칠 것 ${bad}개` : '모두 맞아요'); process.exit(bad ? 1 : 0); }
fs.writeFileSync(at(OUT), `// 저절로 만들어지는 파일이에요. 손으로 고치지 말고 node tools/world/list.mjs 를 돌려요\nself.YJ_FILES={"v":"${v}","f":{\n${files.map(p => JSON.stringify(p) + ':"' + now[p] + '"').join(',\n')}\n},"b":[\n${batches.map(pack => JSON.stringify(pack)).join(',\n')}\n]};\n`);
say(`  ${OUT}를 만들었어요` + (bad ? ` (살펴볼 것 ${bad}개)` : ''));

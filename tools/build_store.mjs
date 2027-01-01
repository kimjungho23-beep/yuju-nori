// 출시판(구글플레이) 웹 자산 만들기 → dist_store/   (Capacitor의 webDir로 쓸 폴더. 깃에는 안 올려요)
//
//   node tools/build_store.mjs            만들기. 아직 없는 대체 녹음이 있어도 만들고 몇 개인지 알려요(시험용)
//   node tools/build_store.mjs --release  대체 녹음이 하나라도 없으면 실패해요(심사에 올릴 때)
//
// 원본은 읽기만 해요. 하는 일:
//   1. world/files.js 목록에 있는 파일과, 녹음 목록(voice/list.js, voice/friends.js)에 있는 목소리만 복사
//   2. voice_store/가 있으면 같은 이름의 목소리를 그 위에 덮어쓰기
//   3. index.html과 classic.html 머리에 window.__APP_MODE__='store' 넣기, 제목과 manifest 이름 바꾸기(js/app_mode.js의 NAME)
//   4. 출시판의 부모님 설정에만 공개 개인정보처리방침 주소 연결
// 넣지 않는 것: sw.js와 world/files.js(앱 안에 파일이 다 있어서 저장본이 필요 없음), tools docs reports shots research_notes, 문서
//
// 메모(Sprint 3, Capacitor를 붙일 때):
//   - 기차 진동(train/train.js의 navigator.vibrate)을 쓰려면 AndroidManifest.xml에 <uses-permission android:name="android.permission.VIBRATE"/>
//   - 마이크·카메라·저장소 권한은 넣지 않아요(js/app_mode.js가 막아 둠)
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = path.join(ROOT, 'dist_store'), at = p => path.join(ROOT, p), to = p => path.join(OUT, p), read = p => fs.readFileSync(at(p), 'utf8');
const release = process.argv.includes('--release'), die = t => { console.error('! ' + t); process.exit(1); }, mb = n => (n / 1048576).toFixed(1) + 'MB';
const once = (s, a, b, f) => { if (s.split(a).length !== 2) die(`${f}에서 바꿀 자리를 찾지 못했어요: ${a}`); return s.replace(a, () => b); };

const chk = spawnSync(process.execPath, [at('tools/world/list.mjs'), '--check'], { cwd: ROOT, encoding: 'utf8' });
if (chk.status) die('파일 목록이 지금 파일과 달라요. 먼저 node tools/world/list.mjs 를 돌려요\n' + chk.stdout);
const NAME = /const NAME = '([^']+)'/.exec(read('js/app_mode.js'))?.[1] || die('js/app_mode.js에서 NAME을 찾지 못했어요');
const box = { self: {}, window: {} }; vm.createContext(box); for (const f of ['world/files.js', 'voice/list.js', 'voice/friends.js']) vm.runInContext(read(f), box, { filename: f });
const voices = [box.window.VOICE_PACK, box.window.FRIEND_PACK].flatMap(P => P.h.split(' ').map(h => `voice/${P.id}/${h}.${P.ext || 'mp3'}`)), files = [...Object.keys(box.self.YJ_FILES.f), ...voices];
const none = files.filter(p => !fs.existsSync(at(p))); if (none.length) die(`없는 파일 ${none.length}개: ${none.slice(0, 5).join(', ')}`);

// 개인용 PWA의 원본과 저장 목록은 그대로 두고, 앱에 담는 사본과 그 사본의 해시만 바꿔요.
const POLICY_URL = 'https://kimjungho23-beep.github.io/yuju-nori/privacy.html';
const modeFile = 'js/app_mode.js';
const storeMode = once(read(modeFile), "const POLICY_URL = '';", `const POLICY_URL = '${POLICY_URL}';`, modeFile);
const modeHash = createHash('sha256').update(storeMode.replace(/\r\n/g, '\n')).digest('hex').slice(0, 12);

fs.rmSync(OUT, { recursive: true, force: true });
for (const p of files) { fs.mkdirSync(path.dirname(to(p)), { recursive: true }); fs.copyFileSync(at(p), to(p)); }
fs.writeFileSync(to(modeFile), storeMode);

// 머리에 모드 넣기. app_mode.js는 화면 코드보다 먼저 돌아야 해서 index.html에는 스크립트도 함께 넣어요(classic.html은 이미 불러요)
const MODE = `<script>window.__APP_MODE__='store'</script>`, META = '<meta charset="utf-8">', TITLE = '<title>유주 놀이터</title>', LINK = '<link rel="manifest" href="manifest.json">';
for (const [f, add] of [['index.html', '<script src="js/app_mode.js"></script>'], ['classic.html', '']]) {
  let s = read(f);
  if (f === 'index.html') s = once(s, `./${modeFile}?h=${box.self.YJ_FILES.f[modeFile]}`, `./${modeFile}?h=${modeHash}`, f);
  s = once(s, META, META + MODE + add, f); s = once(s, TITLE, `<title>${NAME}</title>`, f); if (!s.includes(LINK)) die(f + '에 manifest 줄이 없어요'); fs.writeFileSync(to(f), s);
}
const man = JSON.parse(read('manifest.json')); man.name = man.short_name = NAME; fs.writeFileSync(to('manifest.json'), JSON.stringify(man, null, 2) + '\n');

// 대체 녹음 덮어쓰기
const need = JSON.parse(read('docs/voice_store_manifest.json')).items, known = new Set(need.map(x => x.target)); let put = 0;
const walk = p => fs.existsSync(at(p)) ? fs.readdirSync(at(p), { withFileTypes: true }).flatMap(d => d.isDirectory() ? walk(p + '/' + d.name) : [p + '/' + d.name]) : [];
for (const p of walk('voice_store')) {
  const q = p.replace(/^voice_store\//, 'voice/'); if (!fs.existsSync(to(q))) { console.log('! 앱이 쓰지 않는 이름이라 넣지 않았어요: ' + p); continue; }
  if (!fs.statSync(at(p)).size) { console.log('! 빈 파일이라 넣지 않았어요: ' + p); continue; }
  if (!known.has(p)) console.log('! 목록에 없는 녹음이지만 덮어썼어요: ' + p); else put++; fs.copyFileSync(at(p), to(q));
}
const left = need.length - put;

const sum = {}; let all = 0, n = 0; const count = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) { count(f); continue; } const b = fs.statSync(f).size, k = path.relative(OUT, f).split(path.sep), g = k.length < 2 ? '맨 위' : k[0]; sum[g] = (sum[g] || 0) + b; all += b; n++; } }; count(OUT);
console.log(`dist_store/ · 「${NAME}」 · ${box.self.YJ_FILES.v} · 파일 ${n}개 · ${mb(all)} (${all.toLocaleString('en-US')}바이트)`);
console.log('  ' + Object.entries(sum).sort((a, b) => b[1] - a[1]).map(([k, b]) => `${k} ${mb(b)}`).join(' · '));
console.log(`  대체 녹음 ${put}/${need.length}개 넣음`);
if (left) { console.log(`! 이름이 든 원래 녹음이 ${left}개 남아 있어요. voice_store/가 다 채워지기 전에는 심사에 올리지 마세요`); if (release) process.exit(1); }

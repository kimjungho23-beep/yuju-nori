// Windows PowerShell에서는 npm.cmd run android:sync / android:debug / android:release
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const mode = process.argv[2];
const env = { ...process.env, CAPACITOR_TELEMETRY_DISABLED: 'true', PYTHONUTF8: '1' };
if (env.LOCALAPPDATA) {
  const jdk = path.join(env.LOCALAPPDATA, 'YJStudio', 'jdk-21');
  if (!env.JAVA_HOME && existsSync(path.join(jdk, 'bin/java.exe'))) env.JAVA_HOME = jdk;
  env.ANDROID_HOME ||= env.ANDROID_SDK_ROOT || path.join(env.LOCALAPPDATA, 'Android', 'Sdk');
}
function run(program, args, cwd = root) {
  const r = spawnSync(program, args, { cwd, env, stdio: 'inherit' });
  if (r.error) throw r.error;
  if (r.status !== 0) process.exit(r.status || 1);
}
const build = () => run(process.execPath, ['tools/build_store.mjs', '--release']);
if (mode === 'before-sync') {
  // npx cap sync android를 직접 실행하는 경우에도 과거의 파일이 들어가지 않게 해요.
  if (!env.YJ_SYNC_PREPARED) build();
  process.exit(0);
}
if (!['sync', 'debug', 'release', 'all', 'check'].includes(mode)) throw Error('Unknown build mode');
if (mode !== 'check') {
  // CLI는 before-sync 훅보다 먼저 webDir을 검사하므로 첫 빌드도 여기서 준비해요.
  build();
  env.YJ_SYNC_PREPARED = '1';
  run(process.execPath, ['node_modules/@capacitor/cli/bin/capacitor', 'sync', 'android']);
}
const check = kind => run(process.platform === 'win32' ? 'python' : 'python3', ['-B', 'tools/check_android.py', kind]);
check('assets');
if (mode === 'sync') process.exit(0);
const variants = mode === 'debug' || mode === 'release' ? [mode] : ['debug', 'release'];
if (mode !== 'check') {
  const tasks = variants.map(v => v === 'debug' ? ':app:assembleDebug' : ':app:bundleRelease');
  const java = env.JAVA_HOME ? path.join(env.JAVA_HOME, 'bin', process.platform === 'win32' ? 'java.exe' : 'java') : 'java';
  run(java, ['-Dfile.encoding=UTF-8', '-classpath', 'gradle/wrapper/gradle-wrapper.jar',
    'org.gradle.wrapper.GradleWrapperMain', '--console=plain', ...tasks], path.join(root, 'android'));
}
for (const v of variants) check(v);

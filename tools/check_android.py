"""출시판의 웹 파일, 최종 권한, 서명, APK/AAB 내용을 확인해요."""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
from zipfile import ZipFile

if not __debug__:
    raise SystemExit('Android verification requires Python assertions. Unset PYTHONOPTIMIZE.')

ROOT = Path(__file__).resolve().parents[1]
os.chdir(ROOT)
ASSETS = Path('android/app/src/main/assets')
DIST = Path('dist_store')
APP = 'com.yjstudio.yujutown'
POLICY = 'https://kimjungho23-beep.github.io/yuju-nori/privacy.html'
VIBRATE = 'android.permission.VIBRATE'
NS = '{http://schemas.android.com/apk/res/android}'
# 공개 인증서의 지문입니다. Play Console에서 업로드 키를 교체한 경우에만 변경합니다.
UPLOAD_SHA256 = '1C:05:C7:F7:26:07:03:D1:1A:1B:17:34:CF:61:D2:4D:CB:D7:12:84:13:AC:C3:32:26:81:32:D1:7C:A9:24:26'


def entries(folder):
    return {p.relative_to(folder).as_posix() for p in folder.rglob('*') if p.is_file()}


def assets():
    config = json.loads((ASSETS / 'capacitor.config.json').read_text('utf8'))
    assert config['appId'] == APP and config['appName'] == '유주네 마을'
    assert config['webDir'] == 'dist_store'
    assert config['server'] == {'hostname': 'localhost', 'androidScheme': 'https'}
    assert not json.loads((ASSETS / 'capacitor.plugins.json').read_text('utf8'))
    files = entries(DIST)
    public = ASSETS / 'public'
    assert files and files <= entries(public)
    assert not entries(public) - files - {'cordova.js', 'cordova_plugins.js'}
    banned = {'tools', 'docs', 'reports', 'shots', 'offline', 'voice_store', 'sw.js', 'world/files.js'}
    for name in files:
        assert name.split('/')[0] not in banned and name not in banned, name
        assert (DIST / name).read_bytes() == (public / name).read_bytes(), name
    for page in ('index.html', 'classic.html'):
        assert "window.__APP_MODE__='store'" in (DIST / page).read_text('utf8')
    mode = (DIST / 'js/app_mode.js').read_text('utf8')
    assert POLICY in mode and POLICY not in Path('js/app_mode.js').read_text('utf8')
    assert POLICY in Path('android/app/src/main/java/com/yjstudio/yujutown/MainActivity.java').read_text('utf8')
    pin = hashlib.sha256(mode.encode()).hexdigest()[:12]
    assert './js/app_mode.js?h=' + pin in (DIST / 'index.html').read_text('utf8')
    overlays = {i['target'] for i in json.loads(Path('docs/voice_store_manifest.json').read_text('utf8'))['items']}
    used = set()
    for pack, index in [('g5', 'list.js'), ('f1', 'friends.js')]:
        folder = Path('voice') / pack
        # 원본 폴더에는 현재 목록에서 빠진 과거 녹음도 있습니다.
        raw = (Path('voice') / index).read_text('utf8')
        info, _ = json.JSONDecoder().raw_decode(raw[raw.index('{'):])
        assert info['id'] == pack
        voices = {folder / (key + '.' + info['ext']) for key in info['h'].split()}
        assert voices and {p.name for p in voices} == entries(DIST / folder)
        for f in voices:
            replacement = 'voice_store/' + pack + '/' + f.name
            if replacement in overlays:
                used.add(replacement)
            source = Path(replacement) if replacement in overlays else f
            assert (DIST / f).read_bytes() == source.read_bytes(), f
        print(pack, len(voices), 'clips')
    assert used == overlays and used
    print('PASS store', len(files), 'files,', sum((DIST / n).stat().st_size for n in files),
          'bytes,', len(used), 'voice replacements')


def capture(*args):
    return subprocess.check_output(args, encoding='utf8', errors='replace')


def manifest(xml):
    root = ET.fromstring(xml)
    assert root.get('package') == APP
    assert root.get(NS + 'versionCode') == '10' and root.get(NS + 'versionName') == '1.0.0'
    assert int(root.find('uses-sdk').get(NS + 'targetSdkVersion')) >= 36
    application = root.find('application')
    main = next(a for a in application.findall('activity') if a.get(NS + 'name') == APP + '.MainActivity')
    # bundletool prints SCREEN_ORIENTATION_SENSOR_LANDSCAPE as its enum value.
    assert main.get(NS + 'screenOrientation') in ('sensorLandscape', '6')
    assert application.get(NS + 'allowBackup') == 'false'
    assert application.get(NS + 'usesCleartextTraffic') == 'false'
    permissions = [n.get(NS + 'name') for n in root if n.tag.startswith('uses-permission')]
    assert permissions == [VIBRATE], permissions
    print('PASS manifest', APP, 'target', root.find('uses-sdk').get(NS + 'targetSdkVersion'), permissions)


def package(kind):
    output = Path('android/app/build')
    variant = 'Debug' if kind == 'debug' else 'Release'
    merged = list((output / 'intermediates/merged_manifests' / kind).rglob('AndroidManifest.xml'))
    if not merged:
        merged = list((output / 'intermediates/merged_manifest' / kind).rglob('AndroidManifest.xml'))
    assert merged, 'Run the Android build first'
    for f in merged:
        manifest(f.read_bytes())
    java_bin = Path(os.environ['JAVA_HOME']) / 'bin' if os.getenv('JAVA_HOME') else Path('.')
    java = java_bin / 'java'
    if kind == 'release':
        archive = output / 'outputs/bundle/release/app-release.aab'
        tool = Path(os.environ.get('BUNDLETOOL_JAR') or Path(os.getenv('LOCALAPPDATA', str(Path.home()))) / 'YJStudio/bundletool.jar')
        capture(java, '-jar', tool, 'validate', '--bundle=' + str(archive))
        xml = capture(java, '-Dfile.encoding=UTF-8', '-jar', tool, 'dump', 'manifest', '--bundle=' + str(archive))
        manifest(xml)
        assert ET.fromstring(xml).find('application').get(NS + 'debuggable', 'false') == 'false'
        signed = capture(java_bin / 'jarsigner', '-J-Duser.language=en', '-verify', archive)
        assert 'jar verified.' in signed and 'unsigned entries' not in signed, signed
        cert = capture(java_bin / 'keytool', '-J-Duser.language=en', '-printcert', '-jarfile', archive)
        assert UPLOAD_SHA256 in cert and 'Android Debug' not in cert, 'Unexpected upload signer'
    else:
        archive = output / 'outputs/apk/debug/app-debug.apk'
        sdk = Path(os.environ.get('ANDROID_HOME') or os.environ['ANDROID_SDK_ROOT'])
        builds = [p for p in (sdk / 'build-tools').iterdir() if re.fullmatch(r'\d+\.\d+\.\d+', p.name)]
        tools = max(builds, key=lambda p: tuple(map(int, p.name.split('.'))))
        perms = capture(tools / 'aapt2', 'dump', 'permissions', archive)
        assert re.findall(r"uses-permission\S*:\s+name='([^']+)'", perms) == [VIBRATE], perms
        capture(java, '-jar', tools / 'lib/apksigner.jar', 'verify', archive)
        capture(tools / 'zipalign', '-c', '-P', '16', '4', archive)
    with ZipFile(archive) as z:
        names = z.namelist()
        libs = [n for n in names if n.endswith('.so')]
        assert not libs, 'Native libraries require a fresh 64-bit and 16 KB review: ' + str(libs)
        prefix = ('base/' if kind == 'release' else '') + 'assets/public/'
        web = [n[len(prefix):] for n in names if n.startswith(prefix) and not n.endswith('/')]
        assert len(web) == len(set(web)) and set(web) == entries(ASSETS / 'public')
        for name in web:
            assert z.read(prefix + name) == (ASSETS / 'public' / name).read_bytes(), name
    print('PASS', variant, archive, archive.stat().st_size, 'bytes, signed, no .so,', len(web), 'web files')


if __name__ == '__main__':
    option = sys.argv[1] if len(sys.argv) == 2 else 'assets'
    if option == 'assets':
        assets()
    elif option in ('debug', 'release'):
        package(option)
    else:
        raise SystemExit('Expected assets, debug or release')

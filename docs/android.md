# 유주네 마을 1.0 안드로이드 빌드

Yuju's Town · YJ Studio · `com.yjstudio.yujutown` · `versionName 1.0.0` · `versionCode 10`

빌드 10에는 v126의 놀이가 들어갑니다. 병원에서 진찰할 곳이 크게 보이며, 화면을 돌렸다 돌아와도 진찰 단계와 까꿍에서 찾은 친구, 과일과 장식이 그대로 남습니다. 기차는 역에 닿기 전에 ‘같이 놀기’ 그림을 미리 준비합니다.

빌드 9에서는 첫 화면의 기차가 아치교를 지나고, 기차에서 보인 건물들이 놀이 지도에 나타납니다. 휴대폰과 태블릿에 맞춰 지형을 따로 그렸습니다. 부두의 오리를 누르면 오리 가족이 두 건널목 중 하나를 지나 산책합니다. 풍차, 별 분수, 등대도 눌러 볼 수 있습니다.

빌드 8에서는 지도의 해님, 구름, 열기구, 새, 나무, 눈사람이나 버섯, 꽃밭, 터널, 신호등, 선착장, 돛단배를 눌러 볼 수 있습니다. 다른 놀이로 이동하면 효과가 끝납니다.

빌드 7에서는 지도 위 기차가 3.4초 동안 역에 들어옵니다. 구름이 지나가면 기차가 도착하기 전에도 건물이나 기차를 누를 수 있습니다.

빌드 6에서는 첫 터치 후 기차가 마을역으로 들어올 때 지도를 고정해 두고 그 위의 시작 화면만 이동합니다. 다른 놀이의 배경은 지도를 열 때 미리 띄우지 않습니다.

빌드 5에서는 첫 화면의 기차가 놀이 지도 가운데의 역에 도착합니다. 각 건물과 배를 누르면 놀이가 열립니다. 큰 화면에서 운영체제가 세로 창을 유지하면 가로 놀이판 위쪽에 회전 안내가 나타납니다.

빌드 4에서는 앱을 새로 열면 기차와 친구들이 먼저 보입니다. 준비 중이거나 준비가 끝난 뒤 화면 아무 곳이나 한 번 누르면 소리 설정에 맞춰 놀이 지도가 열립니다. 지도에서 마을을 선택할 수 있고, 마을에서 돌아오거나 앱을 잠시 가렸다 다시 열 때는 시작 화면을 건너뜁니다.

빌드 3에서는 마을과 옛 놀이에서 손을 떼면 32ms, 기차 레버를 눌러 출발하면 45ms의 진동을 요청합니다. 160ms 이내 반복 요청은 건너뜁니다. 기기에 진동 장치가 없거나 기기 설정으로 막히면 울리지 않을 수 있습니다. 보호자 확인에서는 숫자판 아래쪽까지 보이고 방침 열기를 한 번 누르면 답이 빈칸인지 확인합니다.

빌드 2부터 휴대전화에서는 마을, 기차, 옛 놀이와 부모님 설정 모두 가로 화면으로 열립니다. 앱은 기기의 회전 설정을 변경하지 않습니다. [sensorLandscape](https://developer.android.com/guide/topics/manifest/activity-element#screen)는 두 가로 방향을 지원합니다. [큰 화면에서 방향 제한을 무시하는 Android](https://developer.android.com/about/versions/17/behavior-changes-17)나 분할 화면에서 창이 세로 또는 정사각형으로 남으면 가운데에 16:10 가로 놀이판을 표시합니다.

1.0은 무료 버전입니다. 광고, 분석, 결제 SDK를 넣지 않습니다. [개인정보처리방침](https://kimjungho23-beep.github.io/yuju-nori/privacy.html)은 출시판 부모님 설정에서 보호자 확인을 거쳐 기기 브라우저로 엽니다.

## Windows PowerShell 5.1

저장소 루트에서 실행합니다. 새로 내려받은 폴더에서는 먼저 `npm.cmd ci`를 실행합니다. 이 PC의 JDK와 SDK는 빌드 스크립트가 자동으로 찾습니다.

| 할 일 | 명령 |
| --- | --- |
| 출시판 자산 생성과 Capacitor 동기화 | `npm.cmd run android:sync` |
| USB 테스트용 APK 만들기 | `npm.cmd run android:debug` |
| Play 업로드용 AAB 만들기 | `npm.cmd run android:release` |
| 두 파일을 함께 만들고 검사하기 | `npm.cmd run android:all` |
| 이미 만든 두 파일 다시 검사하기 | `npm.cmd run android:check` |

각 빌드가 `node tools/build_store.mjs --release`와 `cap sync android`를 실행합니다. `dist_store/`는 매번 다시 생성합니다. Android Studio를 처음 열기 전에는 동기화를 한 번 실행해 웹 파일과 Gradle 설정 두 개를 생성하세요. 기존 `dist_store/`가 있으면 `npx.cmd cap sync android`를 직접 실행해도 동기화 직전에 자산을 다시 만듭니다.

- APK는 `android/app/build/outputs/apk/debug/app-debug.apk`에 생성됩니다.
- AAB는 `android/app/build/outputs/bundle/release/app-release.aab`에 생성됩니다.
- 병합 매니페스트는 `android/app/build/intermediates/merged_manifests/release/processReleaseManifest/AndroidManifest.xml`입니다.
- 이 PC에서 확인한 도구는 Node 26.13.0, npm 11.20.0, Python 3.13, JDK 21.0.13.1, Capacitor 9.2.1, Gradle 9.8.2, Android Gradle Plugin 9.4.1, SDK Platform 37.0, Build Tools 36.0.0 및 37.0.0, bundletool 1.18.3입니다. 최소 API는 26이고 컴파일 및 대상 API는 37입니다.
- 다른 PC에서는 `JAVA_HOME`, `ANDROID_HOME`, `BUNDLETOOL_JAR`로 위치를 지정할 수 있습니다. Windows 기본 경로는 각각 `%LOCALAPPDATA%\YJStudio\jdk-21`, `%LOCALAPPDATA%\Android\Sdk`, `%LOCALAPPDATA%\YJStudio\bundletool.jar`입니다.

## 업로드 키 보관

최초 출시용 RSA 3072비트 업로드 키를 이미 생성했습니다. 이후 업데이트에는 같은 키를 사용합니다. 이 PC에서는 `%USERPROFILE%\.yjstudio\yujutown\`에 보관합니다.

1. `upload-keystore.jks`와 `keystore.properties` 두 파일을 암호화한 오프라인 저장 장치에 백업합니다. 백업 암호는 별도의 암호 관리 도구에 보관합니다. 설정 파일에 비밀번호가 있으므로 파일 내용과 키를 Git, 메신저, 배포 폴더에 올리지 마세요.
2. 복원할 때 두 파일을 같은 폴더에 두고 원래 경로를 사용하거나 `YJ_KEYSTORE_PROPERTIES`에 복원한 설정 파일의 절대 경로를 지정합니다. 키 별칭은 `yujutown-upload`입니다. `npm.cmd run android:release`가 공개 인증서 지문까지 확인합니다.
3. [Play 앱 서명](https://developer.android.com/studio/publish/app-signing)을 사용할 때는 서명된 AAB를 업로드합니다. 키를 분실했다면 Play Console에서 업로드 키 재설정 절차를 확인하세요. 키 교체가 승인되면 `tools/check_android.py`의 공개 인증서 지문도 갱신합니다.

## 1.0 검증 기록

### 빌드 10

- v126 출시판 자산 3,425개와 Capacitor가 추가한 파일 2개가 APK와 AAB에 동일하게 들어 있습니다. 교체 녹음 128개와 업로드 인증서, 대상 API 37, 최소 API 26, 진동 권한 한 개를 확인했습니다.
- Android 16의 16KB 에뮬레이터에서 빌드 9와 10의 AAB를 각각 범용 APK로 변환하고 같은 로컬 테스트 키로 서명했습니다. 비행기 모드에서 기존 설치를 유지한 채 업데이트해 가로 시작 화면, 지도, 병원 진찰과 까꿍을 확인했습니다.
- 출시판 웹 파일을 Chrome의 800×360 및 1024×768 터치 화면에서 실행했습니다. 기차 승하차, 과일 따기, 케이크와 트리 장식 중 회전 후 이어하기, 그림판과 악단, 비눗방울, 마을 진입을 확인했습니다.

### 최초 빌드

- `dist_store/` 3,364개 파일에 g5 2,032개와 f1 484개를 포함하고 출시판 교체 녹음 128개를 원본과 바이트 단위로 대조했습니다. 개발용 폴더, 서비스 워커, 별도 음성 복사본은 제외했습니다.
- 디버그와 릴리즈의 병합 매니페스트, APK와 AAB 모두 `android.permission.VIBRATE` 한 개만 요청합니다. 인터넷, 광고 ID, 카메라, 마이크, 위치, 연락처, 미디어 읽기 권한은 없습니다. 앱 백업과 기기 간 데이터 이전을 차단했습니다.
- APK 서명, AAB의 JAR 서명과 bundletool 검증을 통과했습니다. 두 패키지 모두 네이티브 라이브러리(`.so`) 0개입니다. 디버그 APK와 AAB에서 만든 범용 APK가 `zipalign -c -P 16 4`를 통과했습니다.
- Android 16 x86_64 에뮬레이터에서 4KB 및 16KB로 실행했습니다. 릴리즈 AAB에서 bundletool로 만든 범용 APK는 로컬 설치용 디버그 키로 서명했습니다. 16KB 환경에서 `getconf PAGE_SIZE`는 16384, `pageSizeCompat`는 0이었습니다. 비행기 모드에서 마을, 옛 놀이, 동물 색칠과 기차 레버를 확인했습니다.
- 디버그 WebView에서 `https://localhost`의 해시가 붙은 모듈, `isNativeApp() === true`, Jua 글꼴과 두 음성 묶음의 샘플 재생 완료를 확인했습니다. 마을부터 기차까지 HTTP(S) 요청 561건 중 외부 요청과 로딩 실패는 각각 0건이었습니다. 예열 대기 시간이 지난 뒤에도 서비스 워커 등록과 Cache Storage 항목은 0개였습니다.
- 홈으로 나가자 배경음, 안내 음성, Web Audio가 멈췄습니다. 돌아오자 배경음이 이어지고 지나간 안내는 반복되지 않았습니다. 화면 유지와 뒤로가기 한 번 차단, 2초 내 두 번 종료도 확인했습니다. 소리의 실제 음량과 기기 진동은 실기기 확인이 필요합니다.

## Galaxy S24 Ultra USB 확인표

USB 디버깅을 켜고 신뢰하는 PC에 연결합니다. 휴대폰에서 해당 PC의 디버깅 요청을 승인하고 `adb devices`의 기기 번호를 확인하세요. 다음은 저장소에서 디버그 빌드를 만든 경우입니다.

```powershell
$adb = Join-Path $env:LOCALAPPDATA 'Android\Sdk\platform-tools\adb.exe'
& $adb devices
$serial = Read-Host 'S24 Ultra 기기 번호'
& $adb -s $serial install -r '.\android\app\build\outputs\apk\debug\app-debug.apk'
& $adb -s $serial shell am start -W -n 'com.yjstudio.yujutown/.MainActivity'
```

이미 Play에서 설치한 같은 패키지와 서명이 다르면 설치가 거부될 수 있습니다. 앱을 삭제하면 기기의 놀이 기록도 삭제되므로 기존 기록을 먼저 확인하세요.

화면 점검은 휴대전화와 태블릿의 결과를 따로 기록합니다. 동물이나 목표물, 조작 단추가 잘리거나 터치가 어긋나서 놀이를 진행할 수 없으면 출시를 보류합니다. 직접 확인하지 않은 기기와 동작은 미확인으로 남깁니다.

- [ ] 비행기 모드에서 Wi-Fi도 끄고 앱을 완전히 종료한 뒤 다시 엽니다. 마을, 기차, 옛 놀이에서 글꼴과 두 종류의 목소리를 확인합니다.
- [ ] 세로 고정 상태에서 앱을 켜고 양쪽 가로 방향으로 돌려 마을과 기차가 가로로 유지되는지 봅니다. 카메라 구멍에 단추가 가리지 않는지, 앱을 나가면 원래 방향으로 돌아오는지 확인합니다. 화면 자동 꺼짐 시간을 넘겨도 놀이 화면이 유지되는지 봅니다.
- [ ] 세로 고정을 유지한 채 마을에서 양쪽 방을 오가고 동물의 부탁을 해결해 별이 켜지는지 확인합니다. 기차 레버를 움직여 출발한 뒤 홈으로 나갔다 돌아와 운전을 이어 갑니다. 그림판에서 양쪽 끝 도구를 선택한 뒤 획을 긋고 되돌립니다.
- [ ] 큰 화면에서 창을 세로로 좁혔을 때 가로 놀이판 양쪽의 단추가 보이고, 다시 가로로 넓히면 놀이판이 창을 채우는지 봅니다.
- [ ] 손가락과 S펜으로 동물 위에 길게 선을 긋고 빠르게 왕복합니다. 선이 끊기는지, 손을 뗀 뒤에도 그려지는지, 되돌리기가 한 획씩 되는지 봅니다.
- [ ] 기차 레버, 효과음과 진동을 확인합니다. 홈 이동, 화면 잠금, 전화 수신 후 복귀 때 음성이 겹치거나 배경음이 두 번 재생되지 않는지 듣습니다.
- [ ] 부모님 설정에서 ‘놀이 진동’을 끄고 마을과 기차에 들어가 진동이 멈췄는지 확인합니다. 소리를 끈 상태로 진동만 다시 켜고 그림판에서 한 획을 그린 뒤 손을 뗄 때 진동이 한 번 느껴지는지 확인합니다. 기기 로그와 직접 느낀 결과를 구분해 기록합니다.
- [ ] 뒤로가기 한 번에는 안내가 나오고 2초 안에 다시 눌러야 종료되는지 확인합니다.
- [ ] 권한 요청이나 광고가 없는지 확인합니다. 온라인에서 집 버튼을 3초 눌러 부모님 설정에 들어갑니다. 방침 열기에서 틀린 답은 차단되고 맞는 답은 공개 페이지를 기기 브라우저로 여는지 확인합니다.

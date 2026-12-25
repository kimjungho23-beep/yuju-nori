# 유주 놀이터 작업 규칙 (GEMINI.md)

## 대화 방식
- 항상 자연스러운 한국어로 답한다.
- AI 특유의 딱딱한 말투("완료하였습니다", "다음과 같은 개선이 이루어졌습니다" 등)를 빼고, 쉽고 담백한 일상 말투로 설명한다.

## 역할 분담 (소리 마무리 전담)
- 클로드(Claude)는 소리를 직접 듣지 못하므로 기능·화면·로직 작업에 집중하고 소리 작업은 비워 두거나 자리만 잡아 둔다.
- 안티그래비티(이 에이전트)는 **소리 마무리**를 맡는다.
  1. **직접 청취**: 새로 만든/수정한 효과음·목소리·배경음악 MP3는 `read_file`로 직접 들어 보고 어색한 틱, 끊김, 거슬리는 톤이 없는지 확인한다.
  2. **음향 수치 점검**: Chrome Web Audio(`decodeAudioData`)나 Python(`numpy`, `scipy`)으로 무음, 클리핑, 음량 편차(RMS), 시작/끝 클릭, 루프 이음매를 점검한다.
  3. **유아용 소리 기준**:
     - 귀에 찌르는 고주파·필터 없는 사각파/톱니파는 삼각파나 저역 필터로 부드럽게 다듬는다.
     - 태블릿 소형 스피커(150Hz 미만 감쇠)에서도 저음 효과음(심장 박동 등)이 들리게 배음을 보강한다.
     - 동시 재생 시 찢어지지 않게 마스터 컴프레서(`DynamicsCompressorNode`)를 유지한다.
     - 동물 울음(`sfx/cry_*.mp3`)은 원본 파일을 손실 재인코딩하지 않고 `CRYV`/`CRY_V` 테이블로 재생 크기만 맞춘다.
     - 화면 이동·숨김(`visibilitychange`/`pagehide`)·기차 전환(`classic`/`world` ↔ `train`) 시 소리가 겹치거나 뚝 끊기지 않게 페이드와 정리를 확인한다.
  4. **음성 연결 확인**: `tools/world/test/nomiss.mjs`, `voice/list.js`(`g5`), `voice/friends.js`(`f1`), `train/voice_lines.json`과 누락·해시 일치 여부를 확인한다.
- 여러 모듈·파일·음원을 동시에 점검하거나, 수정 후 단계별 검증·교차 확인이 필요할 때는 워크플로(`run_workflow`, flow)를 적극 활용한다.

## 건드리지 말아야 할 의도된 설계
- `world/places/bed.js`의 `S.play('squish', { x: f.x, v: 0 })`, `S.play('yawn', { x: f.x, v: 0 })`는 직후 기본 효과음을 `gap` 쿨타임으로 막는 의도된 트릭이므로 삭제하지 않는다.
- `classic.html` `show()`의 `SAY.u?.kind === 'intro'` 유지는 생일 파티 기차 진입 시 인트로를 이어 주기 위한 설계다.
- `world/core/voice.js`의 `V.fr()`는 친구 목소리(`f1`) 전용이며 `g5` 안내 목소리로 강제 폴백하지 않는다.
- `classic.html`의 꾸미기 카드(`#goDress`)는 v49부터 `display:none`으로 숨겨져 있다.

## 마무리·배포 규칙
- 앱 파일(`index.html`, `classic.html`, `js/`, `world/`, `train/`, `sfx/`, `music/`, `voice/` 등)을 고쳤으면 반드시 아래를 실행해 `world/files.js`와 `index.html` 해시를 함께 맞춘다.
  - 해시만 갱신: `node tools/world/list.mjs`
  - 태블릿 배포용 버전 업: `node tools/world/list.mjs v90` (직전 버전 + 1)
  - 검증: `node tools/world/list.mjs --check` → `모두 맞아요` 확인
- 수정 후 로컬 서버(`node tools/world/test/srv.mjs . 8791`)로 `first.mjs`, `real.mjs`, `robot.mjs` 등 헤드리스 크롬 검증을 돌려 오류 0을 확인하고, 임시 폴더(`shots/`, `nomiss.json`, `__pycache__/`)는 남기지 않는다.
- 기본 브랜치는 `main`이며, 배포 시 `origin/main` 푸시 및 바탕화면 원본 폴더(`C:\Users\kimju\Desktop\유주놀이`)의 `main`까지 fast-forward로 맞춘다.

## 이 PC 환경
- OS/셸: Windows PowerShell 5.1 (`&&` 대신 `;` 사용)
- 설치된 도구(PATH 등록 완료): `python`(3.13 + `numpy`, `scipy`, `playwright`, `imageio_ffmpeg`), `ffmpeg`, `node`, `npm`, `rg`, `jq`, `gh`, `winget`, Chrome
- 효과음 생성: `tools/world/sfx_*.py` + `tools/world/snd.py`
- 목소리 도구: `tools/voice/collect.py`, `run_gen.mjs`, `friends.py`, `build.py`

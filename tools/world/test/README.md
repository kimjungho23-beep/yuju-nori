# 시험 도구

앱에는 실리지 않는, 고친 뒤 확인하는 도구 모음입니다. 소리 끈 숨은 크롬으로 돌고, 의존성은 Node(22 이상)와 크롬뿐입니다.

## 준비

저장소 맨 위에서 서버를 켭니다. 아래 도구는 모두 이 서버에 붙습니다.

```powershell
node tools/world/test/srv.mjs . 8791
```

그다음 새 창에서 이 폴더로 옮겨 도구를 돌립니다. 결과 사진은 `shots/`에 생깁니다(커밋하지 않습니다).

```powershell
cd tools/world/test
```

## 도구

| 도구 | 하는 일 | 보기 |
|---|---|---|
| `first.mjs` | 진짜 앱(`index.html`)을 처음 켜서 3초 안에 마을이 나오는지 | `node first.mjs 8791` |
| `real.mjs` | 진짜 앱을 진짜 손가락 신호로 정해진 시간 동안 두드리기. 오류, 끊김, 못 받은 파일 | `node real.mjs 45 3 8791` |
| `robot.mjs` | 막 누르기·문지르기·던지기를 빨리 감기로. 굳은 친구, 사라진 친구, 화면 밖으로 나간 것 | `node robot.mjs "?p=bath&f=pig,cat" 8791 60` |
| `dead.mjs` | 화면을 40px 칸마다 톡해서 아무 반응이 없는 곳 찾기. **통과 기준은 0칸** | `node dead.mjs "?p=bath" 8791 40` |
| `novel.mjs` | 같은 물건을 14번 톡 했을 때 서로 다른 반응이 몇 가지인지. **기준은 15가지 안팎, 다섯 번째 뒤로도 새것 6가지 이상** | `node novel.mjs bath 14 8791` |
| `play.mjs` | 장면 파일을 빨리 감기로 돌리고 사진 찍기. 고친 것 하나를 콕 집어 볼 때 | `node play.mjs 내장면.mjs all 2` |
| `perf.mjs` | 장면마다 계산 시간과 무거운 함수 순위 | `node perf.mjs yard,bath 8` |
| `weak.mjs` | 약한 태블릿 흉내(그래픽 카드 없이)로 방마다 1초에 몇 장 | `node weak.mjs 8791` |
| `nomiss.mjs` | 코드에 적힌 말 가운데 녹음이 없는 것 | `node nomiss.mjs` |

`t.html`은 방·친구·날씨·날짜를 골라 켜는 시험 화면입니다. 주소 꼬리: `?p=yard,bath,kit,bed`(방) `&s=bath`(처음 설 곳) `&f=pig,cat`(친구) `&mud=1`(진흙투성이) `&h=20`(시각) `&xmas=5`(크리스마스) `&hz=90`(주사율 흉내) `&real=1`(앱과 똑같은 친구 구성) `&ev=이름`(아침 장면 하나 골라 보기).

## 올리기 전 순서

1. `real.mjs`, `robot.mjs`(네 곳), `dead.mjs`(네 곳), `first.mjs`가 모두 이상 없음
2. `node tools/world/list.mjs` 뒤 `node tools/world/list.mjs --check`가 「모두 맞아요」
3. 커밋. 목록(`world/files.js`)과 고친 파일은 **한 커밋**에 담기

한꺼번에 크롬을 많이 띄우면 컴퓨터가 멈춥니다. `cdp.mjs`가 온 컴퓨터에서 열두 개까지만 뜨게 막습니다.

# WingWing 기말 발표 (2026-12-14)

PPT 대신 브라우저에서 넘기는 발표 화면. 4주차 설계 수업의 발표 순서(서비스 소개 → 사용 과정 → 개발 → 기대효과 · 회고)를 따르고, 시연 장에서는 PC와 폰 녹화가 나란히 반복 재생된다. → 를 누를 때마다 다음 장면.

## 열기

```bash
# 저장소 루트에서. 아무 정적 서버나 된다 (file://로 열어도 대부분 돈다)
npx serve presentation        # 또는: cd presentation && python -m http.server 8080
```

`index.html`을 열고 **F**(전체 화면) → **→ / Space**로 넘긴다. **?**를 누르면 키 목록.

| 키 | 하는 일 |
|---|---|
| → · Space · PageDown / ← · PageUp | 다음 / 이전 (화면을 눌러도 다음) |
| Home · End, 숫자 + Enter | 처음 · 끝, 그 장으로 (`#7`처럼 주소로도) |
| N | 이 창 안에 대본 보기 |
| P | **발표자 창** — 대본 크게 · 다음 장 · 경과 시간. 노트북에 띄워 두고 프로젝터에는 발표 창. 어느 쪽에서 넘겨도 같이 넘어간다 |
| T · R | 타이머 시작/멈춤 · 0으로. 아래 막대의 흰 선이 "지금 시각이면 있어야 할 장" |
| H | 아래 막대 숨기기 |

## 파일

- `slides.js` — 장 · 시간 · 대본을 **여기서만** 고친다.
- `SCRIPT.md` — 읽는 대본. `node presentation/build-script.mjs`로 `slides.js`에서 다시 만든다.
- `SHOTLIST.md` — 영상 13장면의 이름 · 찍을 내용 · 녹화 기준 · 기능 대조.
- `LECTURES.md` — 수업 페이지별로 읽은 것과 대본에 반영한 장.
- `media/` — `<이름>-pc.mp4`, `<이름>-m.mp4` (없으면 같은 이름의 `.webm` → `.png`).
- `RECORDING_DAY.md` — 녹화 날 한 장: 순서 · 계정 · 시간.
- `record/record.mjs` — 영상 녹화 도우미.

## 영상 찍기

녹화 날 순서 · 계정 준비 · 걸리는 시간은 **`RECORDING_DAY.md`** 한 장에 있다.

```bash
node presentation/record/record.mjs --list                # 장면 · 계정 · 남은 것
node presentation/record/record.mjs --open user           # 녹화 없이 일반 계정 창: 처음 로그인 · 미리 풀기 · 목소리 받기
node presentation/record/record.mjs 04-pen-postit         # PC
node presentation/record/record.mjs 04-pen-postit m       # 폰
```

창이 뜨면 보여 줄 곳까지 옮겨 놓고 터미널에서 Enter, 조작이 끝나면 다시 Enter. 그 사이만 잘라 `media/`에 넣는다(ffmpeg가 있으면 mp4, 없으면 webm). 매 편 전에 Render 서버를 깨운다.
계정별 창(`record/.profile-user` · `.profile-admin`)은 저장소에 올라가지 않는다. 브라우저가 없다고 나오면 `npx playwright install chromium`을 한 번 실행한다.

## 배포

이 폴더는 앱 빌드(`vite`)에 들어가지 않는다. 발표 화면을 인터넷 주소로 열려면 Vercel에 이 폴더만 따로 올리거나(정적 사이트), 앱의 `public/`으로 옮기는 방법이 있다. 어느 쪽이든 main 병합 · 배포는 발표자가 정한 뒤에 한다.

---
name: ww-board
description: WingWing 실제 화면을 PC·폰으로 캡처해 기준 설계 지도 artifact(SXuvRuPoNHDceQS4Wcik3b)의 "장면 판"에 장면별 데이터 흐름과 함께 올린다. 새 화면·흐름을 기획할 때, 마일스톤을 마칠 때, 또는 "장면 판", "보드로 보여 줘", "지도 갱신"이라고 할 때 쓴다. 화면을 조금 고친 보통 작업 끝에는 쓰지 않는다(매 작업마다 갱신하지 않는다). 새 artifact를 만드는 일에도 쓰지 않는다.
compatibility: Node.js 24 · Chrome(헤드리스로 띄울 수 있어야 한다) · 개발 서버. 지도에 올리려면 artifact를 읽고 쓸 수 있는 Claude 앱이 필요하다(다른 도구는 캡처까지만).
---

# 장면 판 갱신

사용자는 사이트를 하나씩 눌러 보기보다 **여러 장면을 한 판에 펼치고 장면 사이 데이터 흐름(입력 → 처리 → 저장 → 화면)**을 보고 싶어 한다. 판은 **기준 지도 하나**다. 새 artifact를 만들지 않는다.

- 기준 지도: https://claude.ai/artifact/SXuvRuPoNHDceQS4Wcik3b ("WingWing 설계 지도", 장면 판 장)
- 매 작업마다 하지 않는다. 새 화면·흐름 기획 때, 마일스톤 끝에만.

## 1. 캡처
1. 개발 서버를 켠다: `.claude/launch.json`의 `wingwing-dev`(5173. 이미 쓰고 있으면 `wingwing-dev-2`=5174 등, 아래 주소도 맞춘다). Claude 앱에서는 `preview_start {name: "wingwing-dev"}`, 다른 도구에서는 `npm run dev`
2. 헤드리스 Chrome을 9334 포트로 백그라운드 실행(`<chrome>` = Chrome 실행 파일. Windows 기본 위치는 `C:/Program Files/Google/Chrome/Application/chrome.exe`):
   ```bash
   "<chrome>" --headless=new --remote-debugging-port=9334 --user-data-dir="<임시 폴더>/chrome-scene"
   ```
3. 캡처 (장면 id는 `tools/scene-capture.mjs`의 `scenes` 배열 — 설계 지도 흐름 이름 `h0-home` · `f0-read` · `f9-list` 같은 꼴, 생략하면 전부. 파일은 `<id>-pc.webp` · `<id>-phone.webp`):
   ```bash
   node tools/scene-capture.mjs http://localhost:5173 <임시 폴더>/scenes f0-read,f9-list
   ```
   열람자(학생) 화면은 장면에 `?viewer=1`이 이미 붙어 있다. 새 화면이면 `scenes`에 장면을 더한다(손놀림은 파일 위 `H` 도우미).
4. 찍힌 webp를 직접 열어 잘 찍혔는지 본다. 같은 폴더의 기록(가로 넘침 `overflowX` · 오류)도 본다.

## 2. 지도에 올리기
1. 지도 artifact를 먼저 읽는다(다른 대화에서 만든 것이므로 반드시 읽은 뒤에 고친다).
2. 바뀐 장면 webp를 `files`의 `scenes/<id>-pc.webp`, `scenes/<id>-phone.webp`로 같은 URL에 올린다(바꾼 장면만).
3. 장면마다 붙일 것: **입력 → 처리 → 저장 → 화면**(실제 함수·표 이름 말고 화면에 보이는 이름으로), 폰 문제가 있으면 빨간 A~F 표시.
4. 글 버전도 맞출지 확인: `PROJECT_SPEC.md`, `docs/ARCHITECTURE.md`, `HANDOFF.md`.

## 3. 뒷정리 · 보고
- 헤드리스 Chrome을 끄고, 내가 켠 개발 서버를 끈다(Claude 앱에서는 `preview_stop`).
- 사용자에게 **판 링크를 먼저** 주고, 바뀐 장면 이름만 한 줄로. 할 일을 글 목록으로 늘어놓지 않는다.

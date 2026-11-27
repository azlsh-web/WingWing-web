# L-docs-1128 재설계 뒤 문서 · 설계 지도 · 새 기능 소식 맞추기

## 한 일
- `docs/ARCHITECTURE.md`: 폴더 지도를 지금 코드대로(Rail · QuizPick · QuizPanel · NotesPick · Workbook · Listen · LightPen · cello/ · noteTap · scrollKeeper · ResumeFloat · resume.ts · 새 홈 SubjectCard · sound/), server ▶ 이어서 경로(`GET /api/subjects/:id/resume` · `PUT …/resume/:format` + limits.save), migration 32개 · 마지막 `quiz_resume`. 2장 화면 흐름을 홈 · 과목(버튼 줄 · 목차 · 🎧 · ▶ 이어서 · 문제 고르기 · 풀이 · 컨닝 + 빛 펜 · 나가기 · 📒 · 빈칸 · 포스트잇)으로 다시 씀. 옛 ⚔️ · 머리줄 · 2열/3열 · LeaveSolve · FormatPick 설명 없앰. 5장 표에 `quiz_resume`.
- `docs/SECURITY.md`: 2절 표에 `limits.save`(1분 60번, 자동 저장 ▶ 이어서), 구조 절에 "사용자 기록 표는 본인 행만(quiz_resume, user_id는 토큰에서)", 체크리스트 두 줄.
- `src/app/contracts.ts`: 아무도 안 쓰는 `HomeScreenProps.settings` 지움(App.tsx는 이미 안 넘기고 있었음).
- `src/components/WhatsNew.tsx`: 옛 화면 소식 7개(머리줄 펫쌤 · 폰 떠 있는 🎧 · 개념 ↔ 오답노트 탭 · 오른쪽 위 ⚙ · 홈 옆 목록 · ⚔️ · 유형별 오답노트 · 옛 포스트잇) 뺌, 11/28 새 소식 8개(한 줄 · ☰ · OX/3지/5지 · ▶ 이어서 · 🎧 · 📒 · 빈칸 셀로판지 · 빛 펜). 남긴 11/14 ⚙ 설정 · 11/13 ＋ 내 문제는 자리 · 문구를 지금 화면으로. 옛 판 기억(LEGACY) 계산은 인덱스 대신 날짜로.
- `tools/scene-capture.mjs`: 새 홈(`.hs-open` · `…고치기` ✎)과 재설계 화면으로 장면 26개(F0~F11 · H0~H3), 펫쌤 켜기(pre), 컨닝 중 빛 펜 한 획(CDP 마우스 · 터치).
- 설계 지도 https://claude.ai/artifact/SXuvRuPoNHDceQS4Wcik3b 같은 url로 갱신(Version 17): F0~F11 · H0~H3를 모두 실제 캡처(PC · 폰)로, 머리글 · 장 제목, 결정 기록(11-27 · 11-28 열한 줄 더하고 바뀐 네 줄 고침), "정할 것" 다섯 줄. F12 포스트잇은 그대로. publish 직전에 다시 read해 버전이 같은 것 확인.

## 완료 기준 — 통과
- `npm run build` 통과, `npm run lint` 통과(문서 커밋 전, 캡처 스크립트 고친 뒤 eslint 다시).
- 지도: 같은 url, Version 17(1795811835-1d0a). 장면마다 PC · 폰 캡처 52장. 화면을 contact sheet로 찍어 눈으로 확인.
- 확인 못 한 것: WhatsNew 투어를 실제로 띄워 보지 않았다(빌드 · lint만). 🎧 · ▶ 이어서 소식은 그 자리가 안 보이면 글 목록으로 뜬다.
- 보안 영향 없음(문서 · 계약 타입 · 소식 문구 · 캡처 도구만).

## 남은 일
- 캡처는 mock 샘플 과목 한 개라 H2 학기 넘김은 화면이 안 바뀐다(샘플에 다른 학기 과목이 없음).

## 제안:
1. `features/subject/index.tsx`의 `export { HomeSettings }`는 이제 쓰는 곳이 없다(C12) — 화면 코드라 이번엔 두었다.
2. `ww-board` 스킬 1-3의 예시 장면 id(`read,quiz`)와 PNG 말을 지금 스크립트(장면 id `f0-read` 등, webp)에 맞추자.
3. DECISIONS 한 줄 후보: `2026-11-28 · 설계 지도 장면 판 F0~F11 · H0~H3를 실제 캡처로 바꿈(Version 17), 남은 "정할 것"은 e2e · 테마 놀이 누름 · 컨닝 읽기 전용 시간 묶기 · 📒 풀이 방식 · vitest tsx`

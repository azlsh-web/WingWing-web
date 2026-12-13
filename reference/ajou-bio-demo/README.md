# 예전 사이트 참고 코드 (ajou-bio-demo · ajou-bio-study)

WingWing 이전의 생명과학 공부 사이트 코드를 기능 참고용으로만 옮긴 사본이다. **빌드·실행하지 않는다.** 앱 코드(`src/`)에서 import하지 않는다.
2026-12-13 사용자 허락으로 복사함.

## 어디서 가져왔나

| 폴더 | 원본 | 무엇 |
|---|---|---|
| `ajou-bio-demo/` | `C:\Dev\Web\ajou-bio-demo` (React+Vite, 마지막 커밋 8d7d648, 11/2) | 리뉴얼 시작본. 과목·목차·개념 보기만 있고 **아래 기능은 하나도 없다**. 계획(`PLAN.md`)과 데이터 정의(`docs/data-spec.md`, `src/data/types.ts`)만 가져옴 |
| `ajou-bio-study/` | `C:\Univ\2026\3-1_26-2\Class\생명과학\문제집-웹` (Firebase 사이트 ajou-bio-study.web.app, 마지막 커밋 a2e1786, 10/23) | **실제로 기능이 돌던 사이트.** 바닐라 JS 조각 파일(`src/app/NN-*.js`)을 `build.js`가 `shell.html`에 이어 붙여 한 페이지로 만든다. 조각끼리 전역 변수를 공유하므로 한 파일만 떼면 안 돌아간다 |

## 기능 → 파일

| 기능 | 파일 |
|---|---|
| 접속 중인 사람 · 누가 어디를 보는지 · 같이 보기 · 같이 풀기 | `ajou-bio-study/src/target/fb-presence.js` (presence/<uid> 1분마다 갱신, 2.5분 지나면 사라짐, `where`·`pg`·`bx`, 같이 풀기 초대·따라 풀기) · `src/app/23-side.js` (같이 풀기 결과: 모두의 답 나란히) · `src/target/fb-share.js` (공유 링크) |
| 댓글(메모창) | `src/app/52-memowin.js` (댓글창 · 하트 · 고정 · 수정) · `src/app/60-store.js` (저장 키 `mn-<id>` 등) |
| 한 문제씩 보기(도전) | `src/app/10-state.js` (run 상태) · `src/app/40-challenge.js` (흐름) · `src/app/41-praise.js` (칭찬·다음 문제 카운트다운) · `src/app/30-actions.js` (채점·★) · `src/app/39-ment.js` (결과 멘트) |
| 진행률 · 펫쌤 먹이 | `src/app/44-runprog.js` (진행도 점, 펫쌤 얼굴과 간식이 들어갈 자리 계산) · `src/app/49-snack.js` (펫쌤별 간식 SVG) · `src/app/49-pet.js` (펫쌤 8마리 SVG와 움직임) · `src/app/49-floor.js` (펫쌤 바닥) · `src/app/49-petwalk.js` (목차에서 따라다니는 펫쌤) |
| 개념 box 하나씩 넘기기(쇼츠식) | `src/app/22-pager.js` (box 끝에서 더 당기면 다음 box, "스크롤 저항") |
| 두 보기를 고르는 설정 | `src/app/70-events.js` 179줄 `BOXES = [["one","하나씩"],["all","모두"]]` (look 설정, 브라우저에 저장) · `src/shell.html` 2186줄 근처 설정 화면 |
| 애니메이션 CSS · 화면 틀 | `src/shell.html` (CSS 전부: `.pv-*` 펫쌤 숨쉬기·깜빡임, 진행도, 넘김 효과, 설정 화면 마크업) · `src/themes.js` (테마 색 토큰) · `src/app/20-render.js` (진행 막대·카드 그리기) |
| DB 규칙(스키마 역할) | `ajou-bio-study/firestore.rules` (presence · memos-<과목> · users/<uid>/rec 칸 제한) · `src/fb/boot.mjs` (Firestore 접근 방식) · `src/target/fb.js` · `firebase.json` |
| 리뉴얼 데이터 정의 | `ajou-bio-demo/docs/data-spec.md` · `ajou-bio-demo/src/data/types.ts` |

에셋: 펫쌤·간식·바닥은 모두 JS 안의 인라인 SVG라 그림 파일이 따로 없다. `fb-public/img/`(11MB)는 생명과학 교재 그림이라 가져오지 않았다.
Firestore는 스키마 없는 DB라 마이그레이션 파일이 없다. 칸 구조는 `firestore.rules`의 `hasOnly([...])`가 정한다.

## 뺀 것

- `src/fb/config.js`: Firebase 웹 설정·App Check 키 값을 `<...>` 자리표시로 바꿨다(원본 주석상 공개용 값이지만 이 저장소는 public).
- `firestore.rules` 128줄: 편집자 4명의 메일 주소를 `editor1/2@example.com`으로 바꿨다.
- `.env*` · `.firebaserc` · `node_modules` · `dist` · `fb-public`(배포 결과·교재 그림) · `packs`·`bank-*`·`why-*`·`hints-*`(과목 내용) · 사용자 기록(Firestore 데이터는 이 PC에 내보낸 것이 없다).
- 복사본에서 메일·`AIza…` 키·App Check 키·프로젝트 번호를 다시 검색해 남은 것이 없음을 확인했다.

## 찾아본 곳

- `C:\Dev\Web` — `ajou-bio-demo` 있음(위). `ajou-bio-study`·`ajou-bio` 이름 폴더는 없음.
- `C:\Univ\2026\3-1_26-2\Class\생명과학\문제집-웹` — Firebase 프로젝트 `ajou-bio-study`(`.firebaserc`)의 실제 사이트 저장소. 기능 코드는 여기서 가져왔다.

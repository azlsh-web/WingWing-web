# 운영 문서 (13주차 "운영 · 최종 점검")

배포된 WingWing를 어떻게 확인하고, 문제가 생기면 어디부터 보는지 적는다. 값은 이 저장소에서 확인한 것만 쓴다.

## 구성
| 부분 | 어디서 도는가 | 배포 | 확인 |
|---|---|---|---|
| 화면 | Vercel | `main`에 병합하면 자동 배포(PR마다 미리보기) | 사이트를 열어 학습 화면이 보이는지 |
| 서버 | Render 무료 한 대(`render.yaml`, 싱가포르) | `main` 병합 시 Render 설정에 따름 | `GET /health` → `{"status":"ok"}` |
| DB·로그인·파일 | Supabase | `supabase/migrations`를 `db push`로 적용 | Supabase 대시보드 |

## 배포 뒤 점검표 (5분)
1. 사이트를 새로고침해 홈 → 과목 열기 → 단원이 보이는가
2. 로그인(구글·네이버 등)이 되는가
3. ⚔️ 문제 한 개를 풀고 새로고침해도 기록이 남는가
4. 펜으로 칠한 표시가 새로고침 뒤에도 남는가
5. 서버 `/health`가 `ok`인가 (무료 서버는 한동안 안 쓰면 잠들어 첫 응답이 느리다)
6. GitHub Actions의 최신 `main` 실행이 초록인가

## 문제가 생기면
| 증상 | 먼저 볼 곳 |
|---|---|
| 화면이 안 열림 | Vercel 배포 상태(최근 배포가 실패했는지) |
| "저장하는 중…"이 계속 뜸 | 서버 `/health`, Render 로그. 서버가 잠들었으면 잠시 뒤 다시 |
| 429 "요청이 너무 많습니다" | 한 사용자가 1분에 600번을 넘김(`security.middleware.ts`). 잠시 뒤 다시, `Retry-After` 헤더 참고 |
| 로그인 실패 | `docs/AUTH.md`, Supabase Auth 설정(허용 주소) |
| 서버 오류 | Render 로그의 `[Supabase]`·`[Storage]` 줄(`console.error`로 남김), `error.middleware.ts`가 응답을 정리 |
| 방금 올린 과목 내용이 안 보임 | 해당 과목 반영(`npm run workflow -- apply …`)이 끝났는지, 브라우저 새로고침 |

## 로그
- 서버는 `console.error`로 Supabase·Storage 오류를 남긴다(Render 로그에서 본다). 요청 전체 기록은 따로 두지 않는다.
- 로그에 비밀 키·토큰을 쓰지 않는다. 요청 제한은 토큰 뒤 24글자와 IP만 키로 쓴다.

## 비밀값
- `SUPABASE_SECRET_KEY`는 Render 환경 변수와 `server/.env`에만 둔다(`.env*`는 git에서 제외). 코드·문서·대화에 붙이지 않는다.
- 키가 노출되면 Supabase → API Keys에서 바꾸고 Render 환경 변수와 `server/.env`를 새 값으로 바꾼다.

## 의존성 점검 (`npm audit --omit=dev`, 2026-11-23)
- 서버: 취약점 0개.
- 화면: 낮음(low) 4개 — 모두 `katex`와 그것을 쓰는 수식 도구(`rehype-katex`·`remark-math`)의 같은 건(KaTeX 프로토타입 오염으로 신뢰 제한 우회). 고치려면 `katex@0.19`(주요 버전 변경)이 필요해서 지금은 올리지 않았다.
  - 영향: 수식은 관리자가 올린 과목 글에만 쓰이고 사용자 입력으로 수식을 받지 않는다. HTML은 렌더링하지 않는다(`AGENTS.md`).
  - 다음 단계: 시험 뒤 `katex`를 올려 수식 화면과 테스트를 확인한다.

## 12/14 제출 전 확인
- 사이트 링크가 열린다 · GitHub 저장소 링크가 열린다 · 시연 영상(유튜브)이 공개 또는 일부 공개로 열린다
- `README.md`의 실행·배포 설명이 지금과 맞는다

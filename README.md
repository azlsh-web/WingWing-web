# WingWing

대학 수업 자료(교재·강의노트·수업 녹음)를 넣으면 **목차 → 쉬운 설명(펫쌤) → 개념 정리 → 문제**로 정리해 주고, 풀이 기록으로 복습할 곳을 알려 주는 학습 웹서비스입니다. (실전웹서비스개발 프로젝트)

- 배포: https://wingwing-web.vercel.app (화면, Vercel) · API는 Render
- 기준 문서: [`PROJECT_SPEC.md`](PROJECT_SPEC.md) · 구조 [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · 로그인·권한 [`docs/AUTH.md`](docs/AUTH.md) · 사용자 행동 명세와 완료 기준 [`docs/ACCEPTANCE.md`](docs/ACCEPTANCE.md)
- 한 장 소개 [`docs/ONE_PAGER.md`](docs/ONE_PAGER.md) · API 표 [`docs/API.md`](docs/API.md) · 표 관계 [`docs/ERD.md`](docs/ERD.md) · 운영 [`docs/OPERATIONS.md`](docs/OPERATIONS.md) · 수업 반영 점검표 [`docs/COURSE_CHECKLIST.md`](docs/COURSE_CHECKLIST.md)

## 구조

```
브라우저(React 19 + Vite, Vercel) ─ Bearer 토큰 ─▶ Express API(server/, Render) ─ secret 키 ─▶ Supabase(PostgreSQL · Auth · Storage)
```

- 브라우저는 Supabase에 **로그인만** 직접 합니다. 업무 데이터는 모두 Express API를 거칩니다(서버가 권한을 검사).
- 서버는 `routes → controllers → services`(MVCS)로 나뉩니다. DB 규칙은 `supabase/migrations`의 SQL이 지킵니다.
- 순수 계산(목차 트리, O△X 채점, 숙련도 등)은 `src/core`에 모아 테스트합니다.

## 실행

필요한 것: Node.js 24

```bash
npm install
npm run dev            # http://127.0.0.1:5173 — 기본은 mock 데이터(브라우저 저장소, 로그인 없음)
```

실제 서버·DB와 연결하려면 `.env.example`을 `.env.local`로 복사해 값을 채우고(`VITE_DATA_SOURCE=api`), 서버는 `server/.env.example`을 참고해 `server/.env`를 만든 뒤 실행합니다.

```bash
cd server && npm install && npm run dev    # http://localhost:3000
```

> 키(`SUPABASE_SECRET_KEY` 등)는 저장소에 올리지 않습니다. `.env*`는 git에서 제외되어 있고, secret 키는 서버에서만 씁니다.

## 검사

```bash
npm run lint && npm test && npm run build   # 화면
npm run e2e                                  # 브라우저로 실제 화면 조작 (Playwright, PC·폰)
cd server && npm run typecheck && npm test   # 서버: 요청 흐름 + 모든 마이그레이션을 PGlite에 올려 확인
```

변경을 올리면 GitHub Actions(`.github/workflows/ci.yml`)가 위 검사를 같은 환경에서 다시 돌립니다.

## 배포

| 대상 | 방법 |
|---|---|
| 화면 | `main`에 push하면 Vercel이 자동 배포. 환경변수 `VITE_DATA_SOURCE=api`, `VITE_API_BASE_URL`(Render 주소), `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` |
| API | Render(`render.yaml`, Root Directory `server`). 환경변수 `SUPABASE_URL`, `SUPABASE_SECRET_KEY`(직접 입력), `CLIENT_URL` |
| DB | `supabase/migrations`의 새 SQL을 `supabase db push`로 적용 |

로그인 복귀 주소는 Supabase Auth의 Redirect URLs에 `<화면 주소>/auth/callback`을 등록합니다.

## 보안

- API는 기본 보안 헤더(nosniff, frame 금지, CSP, 운영에서 HSTS)를 붙이고, 사용자당 분당 600회를 넘기면 429로 막습니다(`server/src/middleware/security.middleware.ts`).
- 브라우저의 DB 직접 접근은 막혀 있고(RLS·권한 회수), 서버가 토큰을 검증한 사용자 ID로만 자기 기록을 읽고 씁니다.
- 로그인은 구글(아주대 계정)만 받습니다. 아주대 계정이면 공개 과목을 보고 자기 과목을 만들 수 있고, 과목을 모두에게 공개하려면 주인이 신청하고 관리자가 승인합니다. 자세한 흐름은 [`docs/AUTH.md`](docs/AUTH.md), 주소 표는 [`docs/API.md`](docs/API.md).

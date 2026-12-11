# 보안 규칙 (2026-11-23, Lead · 11-28 ▶ 이어서 더함)

WingWing의 보안 원칙 5가지와 각 원칙을 지키는 장치다. `AGENTS.md`의 "보안" 체크리스트는 이 문서를 줄인 것이다.
**보안 코드는 기능마다 새로 짜지 않는다. 아래 "쓰는 곳"의 공용 부품을 붙인다.**

## 구조부터: 무엇이 어디를 지나가나

```
브라우저 ──(로그인: 구글 OAuth)──────────────▶ Supabase Auth   ← 비밀번호 없음
브라우저 ──(Bearer 토큰 + JSON)──▶ Express(server/) ──(secret 키)──▶ Supabase DB
브라우저 ──(서명 업로드 URL)────────────────▶ Supabase Storage(assets 버킷)
                                   Express가 행 저장 전에 올라간 파일을 다시 본다
```

- 브라우저는 DB를 직접 부르지 않는다. 표 쓰기와 읽기는 모두 Express를 거친다(`20261112060000_browser_lockdown.sql`).
- 사용자 기록 표는 **본인 행만** 읽고 쓴다. 서버가 토큰의 사람으로 `user_id`를 채우고 본문의 사람 값은 믿지 않는다. 표에는 RLS 정책을 두 번째 겹으로 둔다 — 예: `quiz_resume`(▶ 이어서, 사람 · 과목 · 유형마다 한 줄, `20261127010000_quiz_resume.sql`)는 `user_id = auth.uid()`이고 읽을 수 있는 과목에만 쓴다. `user_text_edit_versions`(🕘 내 버전)는 트리거만 쓴다. 권한은 서버(service_role)에만.
- **바깥으로 나가는 호출은 서버만 한다** (2026-12-11): AI(Gemini) · 결제 승인(토스페이먼츠)의 비밀 키는 서버 환경 변수에만 있다. 브라우저는 `문제 id + 질문`, `요금제 이름`만 보내고, AI에 무엇을 보낼지 · 얼마를 받을지는 서버가 DB에서 정한다. 바깥 서비스의 오류 원문은 화면에 보내지 않는다([`AI_FEATURE.md`](AI_FEATURE.md) · [`MONETIZATION.md`](MONETIZATION.md)).
- **로그인 없이 열린 주소는 셋뿐이다**: `/health`, `/api/auth/providers`, 결제 웹훅 `/api/billing/webhook`. 웹훅은 본문을 믿지 않고 결제사에 다시 조회한 결과로만 움직인다(지킴이: `ww-route-check`의 `PUBLIC` 목록).
- 파일은 크기 때문에 브라우저가 Storage에 직접 올린다. 그래서 업로드 검사는 **브라우저 · 서버(행 저장 때) · 버킷 설정** 세 겹이다.

## 1. SQL 인젝션 방지

| 규칙 | 쓰는 곳 |
|---|---|
| 사용자 입력은 **서버에서** 형식·길이를 검사한다. 브라우저 검사는 편의일 뿐이다 | `server/src/utils/input.ts` — `objectBody`·`textField`·`rawText`·`uuid`·`uuidList`·`intField`·`oneOf`·`stringList`·`columns` |
| 쿼리는 supabase-js 메서드(`.eq`·`.in`·`.insert`·`.rpc` 인자)로만 만든다. 값이 파라미터로 넘어간다 | 모든 `server/src/services` |
| `.or()`·`.filter()`처럼 필터를 글자로 받는 메서드에 **값을 이어 붙이지 않는다** | `server/src/utils/filters.ts`의 `orEq` |
| DB 함수 안의 동적 SQL은 `format('%I', …)`·`format('%L', …)`·`execute … using`만 쓰고, `\|\|`로 잇지 않는다. 부를 수 있는 함수는 화이트리스트로 정한다 | `run_as_user` (`20261112020000_server_run_as.sql`) |
| 콘텐츠 칸 묶음(`columns()`)은 열 이름 형식만 보고 값은 DB 제약이 검사한다. 주인·경로 칸은 서버가 채운다 | `SERVER_COLUMNS` |

## 2. 무차별 대입(Brute Force) 방어

| 규칙 | 쓰는 곳 |
|---|---|
| **이메일·비밀번호 로그인이 없다.** 아주대 구글 계정만 쓴다. 맞혀 볼 비밀번호가 없어서 비밀번호 대입이 성립하지 않는다 | `LoginPage.tsx`, Supabase 대시보드 Email 로그인 끔, `supabase/config.toml [auth.email] enabled = false` |
| 전체 API 요청 제한: 토큰마다 1분 600번, IP마다 1분 1500번 | `server/src/app.ts` + `security.middleware.ts` `rateLimit` |
| 민감한 경로는 더 좁게: 업로드 URL 발급 10분 120번, 열람 신청 10분 5번 | `security.middleware.ts`의 `limits.upload`·`limits.request` |
| 화면이 알아서 하는 작은 자동 저장(▶ 이어서 `PUT /api/subjects/:id/resume/:format`)은 1분 60번. 사람이 몇 번만 하는 일이 아니라서 `limits.request`(10분 5번)는 맞지 않는다. 화면이 1초씩 묶어 보낸다 | `limits.save` |
| 틀린 토큰 실패 잠금: IP마다 15분에 30번 실패하면 15분 동안 429 | `auth.middleware.ts`의 `badTokenLock` (`failureLock`) |
| 돈이 드는 호출은 따로 좁게: AI에게 물어보기 1분 10번 + 요금제의 하루 횟수(DB에서 한 문장으로 세고 실패하면 돌려준다) + 한 사람이 답을 받는 중이면 새 질문 거절. 결제 주문 10분 10번. 웹훅은 IP마다 1분 120번 | `limits.ask` · `limits.pay` · `limits.webhook`, DB 함수 `take_ai_use` |
| Render 프록시 뒤에서 진짜 IP를 쓴다 | `app.set("trust proxy", 1)` |
| 본문 크기: `/api/admin` 25MB, 나머지 5MB. 속도 제한을 통과한 요청만 본문을 읽는다 | `app.ts` |

- 계정별 "5회 실패 시 잠금"은 Supabase 유료 기능(비밀번호 확인 hook)이다. 지금은 비밀번호 로그인 자체를 없애서 필요하지 않다.
- 숫자를 정한 이유: 강의실 와이파이는 학생 여럿이 IP 하나를 같이 쓴다. IP 기준 숫자를 작게 잡으면 반 전체가 막힌다.

## 3. 비밀번호 해시 저장

| 규칙 | 쓰는 곳 |
|---|---|
| 우리 DB와 서버에는 **비밀번호 칸·비밀번호 처리 코드를 만들지 않는다.** 계정은 Supabase Auth가 관리한다(Auth가 bcrypt로 저장) | 지킴이 테스트가 migration의 password 칸을 막는다 |
| 직접 해싱 도구(bcrypt 래퍼)를 만들지 않는다. 만들면 두 번째 비밀번호 저장소가 생긴다 | — |
| 요청 본문·비밀번호·토큰을 로그에 찍지 않는다 | 지킴이 테스트 |
| 예상하지 못한 500 오류는 원문(DB 내부 정보)을 응답에 싣지 않고 서버 로그에만 남긴다 | `error.middleware.ts` |
| 비밀번호 로그인을 다시 켜야 하면 Lead가 결정하고 `DECISIONS.md`에 남긴다. 이메일 인증·8자 이상·문자+숫자를 함께 켠다 | `config.toml` |

## 4. 파일 업로드 검증

허용 표는 한 곳에서 정하고 브라우저와 서버가 같은 표를 쓴다(지킴이 테스트가 두 표를 비교한다).

| 종류 | 확장자 | MIME | 최대 |
|---|---|---|---|
| 자료(material) | .pdf .txt .md | application/pdf, text/plain, text/markdown | 45MB (큰 PDF는 조각으로 나눔) |
| 그림(image) | .png .jpg .jpeg .webp .gif | image/png, image/jpeg, image/webp, image/gif | 10MB |

SVG·HTML·실행 파일·압축 파일은 받지 않는다. SVG를 막는 이유는 안에 스크립트를 넣을 수 있어서다.

1. **브라우저:** `src/core/uploadPolicy.ts`의 `checkUpload`와 `acceptOf`. 올리기 전에 형식과 크기를 보고, Storage에 보낼 Content-Type을 정한다(`application/octet-stream`으로 뭉뚱그리지 않는다).
2. **서버:** `server/src/utils/uploadPolicy.ts`의 `verifyUploaded(paths, kind)`. 행을 저장하기 전에 Storage에 올라간 파일의 형식·크기와 **앞 16바이트(진짜 파일 종류)**를 확인하고, 틀리면 파일을 지운 뒤 400을 준다. 업로드 URL을 만드는 서비스는 반드시 이 함수를 부른다(지킴이 테스트가 확인한다).
3. **버킷:** `assets` 버킷은 위 MIME만, 45MB까지만 받는다(`20261123000000_upload_lockdown.sql`). 업로드 경로는 서버가 정하고, 요청 본문의 경로는 믿지 않는다.

## 5. 취약점 점검 · 의존성 관리

- `npm run security:check`를 돌린다. 웹과 서버 양쪽에서 `npm audit --audit-level=moderate`를 실행하고 보안 지킴이 테스트(`server/tests/security*.test.ts`·`upload-policy.test.ts`)를 돌린다.
- **CI:** `.github/workflows/security.yml`이 push·PR마다, 그리고 코드가 안 바뀌어도 **매주 월요일**에 돈다(새 취약점은 코드 밖에서 공개된다).
- 실패하면: `npm audit`로 무엇인지 본다 → `npm audit fix`로 고치거나 해당 패키지를 올린다 → 화면과 테스트를 확인한다. 메이저 업그레이드는 Lead가 결정한다.
- 하위 패키지가 옛 버전을 고집하면 `package.json`의 `overrides`로 맞춘다(예: `katex`).
- 새 패키지는 Lead 승인을 받아야 추가한다(`AGENTS.md`). 공개된 지 얼마 안 된 버전은 가능하면 2주쯤 지난 뒤에 쓴다(공급망 공격 대비).
- `tesseract.js` 7.0.0(2026-12-08, 글자 0자 PDF 인식): 엔진·작업자·모델을 외부 CDN에서 받지 않고 우리 사이트 `/ocr/`에서만 받는다(`public/ocr` 모델 · `vite.config.ts`가 node_modules의 엔진을 복사). 버전을 올리면 모델·엔진도 같이 맞추고 `security:check`.

## 새 기능 체크리스트

**새 API 경로**
- [ ] `isAuthenticated` 뒤에 권한(`requireApproved`·`requireAdmin`·`requireOwn`)을 붙였다
- [ ] 본문과 경로 값은 모두 `utils/input.ts`로 검사했다(UUID는 `uuid()`, 글자는 길이 상한)
- [ ] `.or()`·`.filter()`에 값을 이어 붙이지 않았다(`orEq`)
- [ ] 사람이 몇 번만 하는 일, 비용이 큰 일이면 `limits.request`·`limits.upload`, 화면의 자동 저장이면 `limits.save`를 붙였다
- [ ] 사용자 기록이면 `user_id`는 토큰에서 채우고, 본인 행만 읽고 쓴다
- [ ] 오류 응답에 DB 원문을 싣지 않았다(`throwDatabaseError` 사용)

**바깥 서비스를 부르는 기능 (AI · 결제 등)**
- [ ] 비밀 키는 서버 환경 변수에만 있다. 화면용 키(`VITE_…`)는 공개돼도 되는 것만. 예시 파일(`.env.example`)에는 이름만
- [ ] 키가 없으면 기능이 "준비 중"으로 꺼진다(서버가 죽거나 500을 내지 않는다)
- [ ] 키를 주소(`?key=`)에 넣지 않았다. 바깥 서비스의 오류 원문 · 키 · 사용자가 쓴 글을 로그와 응답에 싣지 않았다
- [ ] 바깥에 보내는 글에 사람을 알 수 있는 값(이메일 · 이름 · id)이 없다. 보내는 것은 그 사람이 읽을 수 있는 것뿐이다(`requireRead` 뒤)
- [ ] 시간 제한 · 입력 길이 · 출력 길이 · 사람마다 횟수 제한이 있다
- [ ] AI에 넣는 자료 속의 지시문을 따르지 않게 했고, AI의 답으로 DB를 바꾸거나 HTML · 링크를 그리지 않는다
- [ ] 돈과 관련된 값(금액 · 요금제)은 본문에서 받지 않고 서버가 정한다. 돌아온 값은 저장해 둔 값과 대조한다
- [ ] 바깥에서 불러 주는 주소(웹훅)는 본문을 믿지 않고 원래 서비스에 다시 조회한다
- [ ] 처리방침(`public/privacy.html`) · [`OPERATIONS.md`](OPERATIONS.md)의 바깥 서비스 표에 줄을 더했다

**새 폼(입력 화면)**
- [ ] 같은 검사를 서버에도 했다(브라우저 `maxLength`·`required`는 편의일 뿐)
- [ ] 비밀번호·토큰 입력칸을 새로 만들지 않았다

**새 업로드**
- [ ] 종류를 `UPLOAD_RULES`(브라우저·서버 둘 다)에 넣었다. 새 MIME이면 버킷 migration도 만들었다
- [ ] 브라우저에서 `checkUpload` → `upload(…, contentType)`
- [ ] 서버는 경로를 직접 정하고, 행 저장 전에 `verifyUploaded`를 불렀다
- [ ] 업로드 URL 발급 경로에 `limits.upload`를 붙였다

**새 패키지**
- [ ] Lead 승인 · `npm audit`이 깨끗하다 · 버전이 너무 새것이 아니다
- [ ] `npm run security:check` 통과

**새 DB 함수·migration**
- [ ] 동적 SQL이면 `format(%I/%L)` + `using`, 부를 수 있는 이름은 화이트리스트
- [ ] `security definer`면 `set search_path = ''`, `revoke … from public, anon`

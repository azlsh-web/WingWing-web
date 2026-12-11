---
name: ww-route-check
description: WingWing 서버의 주소(라우트)나 권한 미들웨어(server/src/routes · server/src/middleware · server/src/app.ts)를 더하거나 고쳤을 때, 새 주소에 로그인 · 역할 검사가 붙었는지, 401 · 403 자동 검사 목록과 docs/API.md 표에 들어갔는지 스크립트로 대조하고 서버 테스트를 돌린다. "라우트 점검", "API 권한 확인"이라고 할 때도 쓴다. 서비스 안의 계산만 고쳤거나, 화면 · 문서만 고쳤을 때는 쓰지 않는다.
compatibility: Node.js 24 · git. 저장소 루트(또는 worktree 루트)에서 실행. server/에 npm ci가 돼 있어야 테스트가 돈다. DB · 네트워크는 필요 없다(가짜 DB).
---

# 라우트 · 권한 점검

수업 10주차 리뷰의 "라우트 권한 점검 스킬"과 같은 모양이다: 역할 표는 `references/`, 반복 검사는 `scripts/`, 판단만 모델이 한다.

왜 필요한가: 서버는 secret 키로 DB에 가서 RLS를 건너뛴다. 그래서 **주소에 붙은 미들웨어와 서비스 검사가 주 방어선**이다. 주소 하나를 검사 없이 더하면 그대로 뚫린다.

## 1. 기계 대조

```bash
node .claude/skills/ww-route-check/scripts/check-routes.mjs          # 요약
node .claude/skills/ww-route-check/scripts/check-routes.mjs --list   # 주소마다 붙은 검사까지
```

스크립트는 `server/src/app.ts`와 `server/src/routes/*.routes.ts`를 읽어 주소를 뽑고 세 가지를 본다(읽기만 한다).

| 결과 | 뜻 | 할 일 |
|---|---|---|
| **오류** · 로그인 검사 없음 | `isAuthenticated`가 안 붙은 주소 | 미들웨어를 붙인다. 정말 열어 둘 주소면 스크립트의 `PUBLIC`에 넣고 이유를 `docs/API.md`에 적는다 |
| **오류** · `docs/API.md` 표에 없음 | 문서에 없는 주소 | 표에 메서드 · 경로 · 하는 일 · 권한 · 성공 코드 한 줄 |
| **오류** · 연결되지 않은 라우트 파일 | `app.ts`에 안 붙인 파일 | `app.use`로 붙이거나 지운다 |
| 알림 · 테스트 목록에 없음 | `server/tests/api.test.ts`의 `adminRoutes` · `ownerRoutes` · `viewerRoutes`에 없는 주소 | **새로 더한 주소면** 맞는 목록에 한 줄 넣는다(401 · 403 검사가 저절로 돈다). 예전 주소는 그대로 둬도 된다. `--strict`면 이것도 오류 |

## 2. 판단 — 역할이 맞는가

`references/roles.md`의 역할 표를 보고, 새 주소마다 답한다.

1. 이 일은 누가 해도 되는가 — 학생 / 과목 주인 / 관리자.
2. "내 것인가"를 **서비스에서** 다시 보는가 — 과목 내용이면 `requireOwn` · `requireOwnRow`, 읽기면 `requireRead`, 내 기록이면 `user_id = req.auth.id`.
3. 본문에 온 `user_id` · `owner_id` · `subject_id` · 파일 경로를 믿지 않고 서버가 채우는가.
4. 자주 불릴 수 있거나 민감한가 — `limits.upload` · `limits.request` · `limits.save`.
5. 입력은 `server/src/utils/input.ts`로 검사하는가.

## 3. 테스트

```bash
cd server && npm test                 # jest + SQL(PGlite). 주소 목록의 401 · 403, 서비스의 404 · 409
npm run security:check                # (저장소 루트에서) npm audit + 보안 지킴이 — 커밋 직전에 한 번
```

새 주소의 "남의 것이면 404" · "지금 상태와 안 맞으면 409"는 `server/tests/services.test.ts`에 테스트를 더한다(먼저 실패하는 테스트 → 구현).

## 4. 보고

더한 · 고친 주소마다: 메서드 · 경로 · 권한 · 넣은 테스트 이름. 스크립트 결과(오류 0)와 `npm test` 결과. 보안 영향 한 줄.

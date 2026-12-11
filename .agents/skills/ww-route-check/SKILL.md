---
name: ww-route-check
description: WingWing 서버의 주소(라우트)나 권한 미들웨어(server/src/routes · server/src/middleware · server/src/app.ts)를 더하거나 고쳤을 때, 새 주소에 로그인 · 역할 검사가 붙었는지, 401 · 403 자동 검사 목록과 docs/API.md 표에 들어갔는지 스크립트로 대조하고 서버 테스트를 돌린다. 서비스 안의 계산만 고쳤거나, 화면 · 문서만 고쳤을 때는 쓰지 않는다.
compatibility: Node.js 24 · git. 저장소 루트(또는 worktree 루트)에서 실행. server/에 npm ci가 돼 있어야 테스트가 돈다.
---

# 라우트 · 권한 점검 (공통 경로)

이 폴더는 Codex · Gemini처럼 `.agents/skills/`를 읽는 도구를 위한 **입구**다. 본문 · 스크립트 · 역할 표는 한 벌만 둔다(두 벌이면 어긋난다).

1. `.claude/skills/ww-route-check/SKILL.md`를 읽고 그대로 따른다.
2. 스크립트: `node .claude/skills/ww-route-check/scripts/check-routes.mjs`
3. 역할 표: `.claude/skills/ww-route-check/references/roles.md`

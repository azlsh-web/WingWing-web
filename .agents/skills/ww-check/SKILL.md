---
name: ww-check
description: WingWing 화면(.tsx · .css)을 고친 뒤 커밋 전에, 바뀐 줄이 화면 규칙(상태 글자 금지 · O△X는 색으로만 · 버튼 테두리 없음 · 클릭은 button · 색은 tokens.css 변수 · TreeCheck · 쉬운 한국어 문구 · 기다리는 자리는 스켈레톤)을 지켰는지 스크립트와 점검표로 보고 고친다. 서버 · DB · 문서만 고쳤을 때는 쓰지 않는다.
compatibility: Node.js 24 · git. 저장소 루트(또는 worktree 루트)에서 실행.
---

# 화면 규칙 점검 (공통 경로)

이 폴더는 Codex · Gemini처럼 `.agents/skills/`를 읽는 도구를 위한 **입구**다. 본문 · 스크립트 · 점검표는 한 벌만 둔다(두 벌이면 어긋난다).

1. `.claude/skills/ww-check/SKILL.md`를 읽고 그대로 따른다.
2. 스크립트: `node .claude/skills/ww-check/scripts/check-ui.mjs`
3. 점검표: `.claude/skills/ww-check/references/rules.md`

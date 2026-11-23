---
name: ww-ship
description: WingWing worktree 브랜치 작업을 끝내고 main에 병합·push(Vercel 자동 배포)하고, 배포 확인·DECISIONS 기록·개발 서버 끄기까지 마무리한다. "마무리", "병합해 줘", "main에 올려", "배포해 줘"라고 할 때 쓴다. Lead(L) 세션만 병합한다.
---

# 병합 · 배포 마무리

## 0. 먼저 확인
- **Lead(L) 세션인지.** Dev·Codex 세션이면 병합하지 않고 자기 브랜치 커밋 + `handoff/<세션ID>.md`까지만.
- **공용 폴더(`C:\Dev\Web\WingWing-web`)는 늘 main.** 여기서 `git checkout`/`switch` 하지 않는다. 병합은 공용 폴더에서 main에 대고 한다.
- 다른 세션이 공용 폴더 main에 손대는 중인지: `git -C C:/Dev/Web/WingWing-web status --short`. 남의 변경이 있으면 건드리지 말고 사용자에게 알린다.

## 1. 내 worktree 정리 · 커밋
```bash
git status --short          # 내 파일만인지 확인. git add -A 금지(다른 세션 파일이 섞인 적 있음)
git add <내 파일들>
# 바뀐 곳에 맞는 검사만: src/core·로직을 바꿨으면 npm test, 화면이면 화면 확인. 셋을 매번 다 돌리지 않는다
npm run build               # 타입 검사는 커밋 직전에 한 번
npm run security:check      # server/·업로드·package.json·migration을 바꿨으면 (npm audit + 보안 지킴이, docs/SECURITY.md)
git commit -m "[L] 한 줄 요약 (한국어, 사용자가 본 이름으로)"
```
화면을 바꿨으면 커밋 전에 `ww-check` 스킬을 먼저 돌린다.

## 2. 병합 순서 (DB가 걸리면 순서가 중요)
새 DB 칸·표를 쓰면: **migration → `ww-migrate` 스킬로 적용·확인 → 그다음 병합·배포.** 반대로 하면 운영 로그인이 500이 된다.

```bash
cd C:/Dev/Web/WingWing-web
git fetch origin
git merge --ff-only origin/main           # 공용 main을 최신으로 (안 되면 멈추고 알린다)
git merge refs/heads/<내 브랜치>          # 이름 겹침 방지로 refs/heads/ 붙임
npm test && npm run build                 # 병합 뒤 검사는 여기서 한 번만
git push origin main                      # push는 허락돼 있음 → Vercel 자동 배포
```
충돌이 나면 혼자 크게 고치지 말고 충돌 파일·양쪽 의도를 질문 도구로 묻는다.

## 3. 배포 확인 — 서버·DB·설정이 바뀔 때만
화면 코드만 바뀌었으면 건너뛴다(로컬 화면 확인으로 충분). `server/`, `supabase/migrations`, 환경변수·`vite.config`·`package.json` 같은 설정이 바뀌었을 때만:
- Vercel: https://wingwing-web.vercel.app 를 `preview_start {url}`로 열어 바꾼 화면을 확인(1~2분 걸림, 새로고침).
- 서버(`server/`)를 바꿨으면 Render `https://wingwing-api.onrender.com/health`가 200인지.

## 4. 기록
- 중요한 결정(수치·기능 추가/삭제·구조)이면 `DECISIONS.md`에 `- YYYY-MM-DD · 결정 · 이유` 한 줄, 같이 커밋.
- 설계·화면 흐름이 바뀌었으면 기준 지도 갱신이 필요한지 묻는다(`ww-board` 스킬). 매 작업마다는 하지 않는다.

## 5. 뒷정리
- 내가 켠 개발 서버 모두 `preview_stop` (폴더당 5개 한도).
- 다 쓴 worktree는 병합 확인 뒤 사용자에게 지울지 묻는다.

## 6. 보고
바꾼 것 · 확인한 것(테스트·빌드·배포 화면) · 확인 못 한 것 · 사용자가 직접 볼 곳(어디를 누르면 되는지) 한 줄 · 보안 영향 한 줄(5원칙 중 건드린 것, 없으면 "보안 영향 없음").

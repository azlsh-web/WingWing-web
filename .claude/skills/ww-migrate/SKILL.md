---
name: ww-migrate
description: WingWing Supabase migration을 새로 만들었을 때 에이전트가 직접 원격 DB에 적용(db push)하고 migration list로 확인한다. supabase/migrations에 새 .sql을 만들었거나 "db push", "마이그레이션 적용"이라고 할 때 쓴다. SQL을 쓰기만 하고 아직 적용하지 않을 때, 로컬 SQL 테스트(npm run test:sql)만 돌릴 때, Lead가 아닌 워커 세션일 때는 쓰지 않는다.
compatibility: Node.js 24 · Supabase CLI(npx supabase) · git. 원격 DB에 닿으므로 네트워크와 supabase 로그인이 필요하다. 사용자가 보는 터미널에서 명령을 돌릴 수 있어야 한다.
---

# DB 마이그레이션 적용

사용자에게 명령을 맡기지 않는다. 사용자가 엉뚱한 터미널(migration 파일이 없는 공용 폴더)에서 돌려 "up to date"만 나오고 두 번 적용이 안 된 적이 있다.

- 프로젝트 ref: `uusizoqdyauqsupmcjkx` (dev). service_role/secret 키는 쓰지 않는다.
- DB 비밀번호·`supabase login`이 필요하면 그것만 사용자에게 터미널에서 직접 입력하게 한다(채팅으로 받지 않는다).

## 1. 적용 전
- migration 파일 이름: `supabase/migrations/YYYYMMDDHHMMSS_이름.sql`, 마지막 파일보다 늦은 시각.
- **DROP·데이터 지우기가 있으면 멈추고 사용자에게 명시적으로 허락받는다.** 쓰지 않는 표·칸은 남기는 게 기본.
- SQL 테스트: `cd server && npm run test:sql` (pglite로 migration 전체를 돌려 본다).

## 2. 적용 — migration 파일이 있는 폴더(보통 내 worktree)에서
1. worktree에는 연결 정보가 없으니 공용 폴더(저장소 본 폴더 — `git worktree list`의 첫 줄) 것을 복사:
   ```bash
   cp -r <공용 폴더>/supabase/.temp <worktree>/supabase/.temp
   ```
2. **사용자가 보는 터미널에서** 돌린다(Claude 앱에서는 `run_in_terminal` — 내부 셸은 자동 권한 검사에 막힐 수 있다). 작업 폴더 = 그 worktree 절대 경로:
   ```bash
   npx supabase db push --remote --yes
   ```
3. 확인:
   ```bash
   npx supabase migration list --remote
   ```
   새 migration의 **Remote 칸이 찼는지** 본다. 비었으면 적용 안 된 것 — 터미널 출력을 읽고(Claude 앱에서는 `read_terminal`) 원인을 찾는다.

## 3. 그다음
- 순서: **migration 적용·확인 → 그 칸을 쓰는 코드 병합·배포**(`ww-ship`). 거꾸로 하면 운영 로그인이 500이 된다.
- `server/supabase/schema.sql`이나 `src/types/schema.ts`를 맞춰야 하는지 확인한다(공용 파일은 Lead만).
- 표 · 칸이 늘었으면 `docs/ERD.md`의 숫자와 그림을 맞춘다(Lead).
- 되돌려야 하면 적용한 파일을 고치지 않고 **되돌리는 SQL을 새 migration으로** 더한다(`docs/OPERATIONS.md` 배포 되돌리기).
- 보고: 적용한 migration 이름, list 결과(Remote 채워짐), 확인 못 한 것.

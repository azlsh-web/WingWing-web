# Orca 세팅과 세션 실행

- 소유: Claude Lead
- 확인한 환경 (2026-11-09): Orca CLI `C:\Users\azlsh\AppData\Local\Programs\orca\resources\bin\orca`, 에이전트 CLI `claude`·`codex`·`gemini` 설치됨, `gh` 로그인(azlsh-web), Docker 없음.
- **repoId: `5f2ea005-5831-4f41-bb07-5c4ba15f192b`** (WingWing-web, git으로 인식됨)

## 매핑

| 역할 | Orca `--agent` | 지침 파일 |
|---|---|---|
| Claude Lead / Dev | `claude` | `CLAUDE.md` → `AGENTS.md` |
| ChatGPT | `codex` | `AGENTS.md` (Codex가 자동으로 읽음) |
| Gemini | `gemini` | `GEMINI.md` → `AGENTS.md` |

## 상태

| 단계 | 상태 |
|---|---|
| Orca 등록 | 완료 |
| git 저장소 + L0 커밋 | 완료 |
| GitHub 원격 | **사용자가 실행** (아래 §GitHub) |
| Supabase 프로젝트 | **사용자가 준비** (아래 §Supabase). Wave 1은 없어도 시작 가능 |
| Wave 1 세션 | 사용자 "출발" 후 Lead가 띄움 |

## GitHub (사용자, 1회)

Orca에서 따로 띄울 필요 없다. 저장소 폴더에서 한 번만 실행하면 Orca도 원격을 자동으로 인식한다.

```bash
gh repo create azlsh-web/WingWing-web --private --source C:\Dev\Web\WingWing-web --remote origin --push
```

그 뒤 흐름: 세션은 자기 브랜치에 커밋만 한다 → Lead가 브랜치를 push하고 PR을 열어 리뷰 → 사용자가 GitHub에서 확인 후 병합(또는 Lead에게 병합 요청).
Lead가 push·PR을 하려면 Claude Code 권한에서 `git push`와 `gh pr create`를 허용해야 한다(처음 한 번 승인 창이 뜬다).

## Supabase (사용자, 1회)

**Orca에서 띄울 필요 없다.** 프로젝트 만들기와 로그인만 사용자가 하고, 테이블·보안 설정은 세션 D2가 코드(마이그레이션)로 한다. Docker가 없으므로 로컬 Supabase 대신 **개발용 원격 프로젝트**를 쓴다.

1. [supabase.com/dashboard](https://supabase.com/dashboard) → New project
   - 이름 `wingwing-dev`, 지역 **Northeast Asia (Seoul)**, 무료 플랜
   - DB 비밀번호는 비밀번호 관리자에 저장 (채팅이나 파일에 적지 않는다)
2. Authentication → Sign In / Providers → **Anonymous sign-ins 켜기** (가입 없이 바로 쓰기 위해)
3. Project Settings → API에서 **Project URL**과 **publishable(anon) key**를 복사해, `C:\Dev\Web\WingWing-web\.env.local` 파일을 직접 만들어 넣는다 (`.env.example` 참고, 저장소에 올라가지 않음). **service_role 키는 어디에도 넣지 않는다.**
4. 터미널에서 한 번 로그인 (브라우저가 열린다):
   ```bash
   npx supabase login
   ```
5. 끝나면 Lead에게 "Supabase 준비됨"과 **project ref**(URL의 `https://<ref>.supabase.co` 부분)만 알려 준다. D2 세션이 `supabase link`를 할 때 DB 비밀번호 입력 창이 뜨면 그 터미널에 직접 입력한다.

Supabase가 준비되기 전에도 MVP는 mock(브라우저 IndexedDB 저장)으로 바로 쓸 수 있다. 단, 그 브라우저에만 저장된다.

## 세션 띄우기 (Lead가 실행)

세션 하나 = 워크트리 하나. 이름은 `w1-<세션ID 소문자>-<짧은 이름>`.

```bash
orca worktree create --repo id:5f2ea005-5831-4f41-bb07-5c4ba15f192b --name w1-c2-ai-roundtrip --no-parent --agent codex --prompt "너는 WingWing 프로젝트의 세션 C2다. AGENTS.md를 먼저 읽고 docs/WORKPLAN.md §5의 [C2] 브리프만 수행하라. 끝나면 AGENTS.md의 '끝낼 때' 절차를 따른다." --json
```

| 세션 | `--name` | `--agent` | 띄운 뒤 할 일 |
|---|---|---|---|
| G1 | `w1-g1-skeleton-prompt` | `gemini` → **`codex`** | `samples/opensource-sw/`를 워크트리에 복사 |
| G2 | `w1-g2-quiz-prompt` | `gemini` → **`codex`** | 〃 |

> **Gemini CLI 주의 (2026-11-09):** Google 계정 로그인은 "개인용 Gemini Code Assist 지원 종료" 안내 후 `/auth`로 통과되지만, 계정 사용량이 바닥나면 "Usage limit reached"로 응답이 오지 않는다. 한도가 풀리거나 AI Studio API 키를 넣기 전까지 G 세션은 Codex가 맡는다. 다른 에이전트로 띄울 때는 `GEMINI.md` 규칙을 프롬프트에 함께 넣는다.
| C1 | `w1-c1-design-home` | `codex` | |
| C2 | `w1-c2-ai-roundtrip` | `codex` | |
| C3 | `w1-c3-learn-view` | `codex` | |
| C4 | `w1-c4-quiz` | `codex` | |
| D1 | `w1-d1-core` | `claude` | |
| D2 | `w1-d2-supabase` | `claude` | Supabase 준비 후에 띄운다. `.env.local`을 워크트리에 복사 |
| D3 | `w1-d3-pdf` | `claude` | `samples/opensource-sw/`를 워크트리에 복사 |

`samples/`와 `.env.local`은 `.gitignore`에 있어 워크트리로 따라가지 않으므로 Lead가 복사한다.

## 진행 확인

```bash
orca worktree list --repo id:5f2ea005-5831-4f41-bb07-5c4ba15f192b --json
```

- 카드 상태 `in-review` + 코멘트 = 끝남. `handoff/<세션ID>.md`가 브랜치에 있다.
- 사이드바에 읽지 않음 점 = 막혀서 사람을 부름. 권한 확인 창에서 멈춘 경우가 많으니 Orca 화면에서 직접 답한다.

## 리뷰와 병합 (Lead)

1. Lead가 브랜치의 diff와 `handoff/<ID>.md`를 읽고 경로 주인 규칙(WORKPLAN §4)과 완료 기준을 확인한다.
2. 통과하면 PR을 열고(GitHub 연결 후) 병합한다. 고칠 게 있으면 그 세션 에이전트에게 피드백을 보낸다.
3. `HANDOFF_LOG.md`에 정리한다. 병합한 워크트리는 사용자 확인 후 정리한다.

## 주의

- 한 번에 4~5개 세션까지 권장. 리뷰가 밀리면 병렬의 이점이 사라진다.
- 세션 에이전트가 의존성을 추가하거나 공용 파일을 고치면 병합하지 않고 돌려보낸다.

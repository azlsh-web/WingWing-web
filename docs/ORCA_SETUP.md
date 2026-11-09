# Orca 세팅과 세션 실행

- 소유: Claude Lead
- 확인한 환경 (2026-11-09): Orca CLI `C:\Users\azlsh\AppData\Local\Programs\orca\resources\bin\orca`, 에이전트 CLI `claude`·`codex`·`gemini` 설치됨. Orca 앱은 꺼져 있었음.

## 매핑

| 역할 | Orca `--agent` | 지침 파일 |
|---|---|---|
| Claude Lead / Dev | `claude` | `CLAUDE.md` → `AGENTS.md` |
| ChatGPT | `codex` | `AGENTS.md` (Codex가 자동으로 읽음) |
| Gemini | `gemini` | `GEMINI.md` → `AGENTS.md` |

## 1회 세팅 (L0-b — Lead가 실행)

1. Orca 앱을 켠다. CLI로 켜려면:
   ```bash
   orca open --json
   ```
2. 저장소 만들기 (Orca 워크트리는 git 저장소와 첫 커밋이 필요하다):
   ```bash
   git init -b main
   git add -A
   git commit -m "[L0] 협업 문서와 스키마 v1"
   ```
3. Orca에 등록하고 `repoId`를 적어 둔다:
   ```bash
   orca repo add --path C:\Dev\Web\WingWing-web --json
   ```
4. Lead가 L0-c(앱 뼈대·계약 코드)를 `main`에 커밋한다. **세션은 `main`에서 갈라지므로 L0-c가 커밋되기 전에 세션을 띄우지 않는다.**

## 세션 띄우기

세션 하나 = 워크트리 하나. 이름은 `w1-<세션ID 소문자>-<짧은 이름>`.

```bash
orca worktree create --repo id:<repoId> --name w1-c2-ai-roundtrip --no-parent --agent codex --prompt "너는 WingWing 프로젝트의 세션 C2다. AGENTS.md를 먼저 읽고 docs/WORKPLAN.md §5의 [C2] 브리프만 수행하라. 끝나면 AGENTS.md의 '끝낼 때' 절차를 따른다." --json
```

Wave 1 전체 (각각 한 줄씩 실행, `<repoId>`만 바꾼다):

| 세션 | `--name` | `--agent` |
|---|---|---|
| G1 | `w1-g1-skeleton-prompt` | `gemini` |
| G2 | `w1-g2-quiz-prompt` | `gemini` |
| C1 | `w1-c1-design-home` | `codex` |
| C2 | `w1-c2-ai-roundtrip` | `codex` |
| C3 | `w1-c3-learn-view` | `codex` |
| C4 | `w1-c4-quiz` | `codex` |
| D1 | `w1-d1-core` | `claude` |
| D2 | `w1-d2-supabase` | `claude` |
| D3 | `w1-d3-pdf` | `claude` |

프롬프트는 세션 ID만 바꿔 같은 문장을 쓴다. 브리프 내용은 저장소의 `WORKPLAN.md`에 있으므로 프롬프트에 길게 넣지 않는다(문서를 고치면 다음 세션에 자동 반영).

## 진행 확인

```bash
orca worktree list --repo id:<repoId> --json
```

- 카드 상태 `in-review` + 코멘트 = 끝남. `handoff/<세션ID>.md`가 브랜치에 있다.
- 사이드바에 읽지 않음 점(unread) = 막혀서 사람을 부름.
- 진행 중인 에이전트에게 말을 걸려면 Orca 화면에서 해당 워크트리를 열거나, `orca terminal send`를 쓴다.

## 리뷰와 병합 (Lead)

1. 사용자가 "C2 끝났어"라고 알려 주거나 Lead가 `worktree list`로 확인한다.
2. Lead가 그 브랜치의 diff와 `handoff/C2.md`를 읽고, 경로 주인 규칙(§4)을 어겼는지, 완료 기준을 통과하는지 확인한다.
3. 통과하면 `main`에 병합하고 `HANDOFF_LOG.md`에 정리한다. 고칠 게 있으면 그 워크트리의 에이전트에게 피드백을 보낸다.
4. 병합이 끝난 워크트리는 사용자 확인 후 정리한다.

## 주의

- **한 번에 4~5개 세션**까지 권장. 리뷰가 밀리면 병렬의 이점이 사라진다.
- 세션 에이전트가 권한 확인 창에서 멈춰 있을 수 있다. Orca 화면에서 직접 답한다.
- `samples/`(실제 강의 자료)는 `.gitignore`에 있어 워크트리로 복사되지 않는다. G 세션을 띄운 뒤 그 워크트리의 `samples/`에 자료를 넣어 주거나, 프롬프트에 원본 폴더의 절대 경로를 알려 준다.

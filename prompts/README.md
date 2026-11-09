# prompts/ — AI 프롬프트 템플릿

앱(`src/core/prompt.ts`의 `buildPrompt`)이 이 파일들을 읽어 `{{이름}}`을 채운 뒤 클립보드에 복사한다.
자리표시자 계약은 [`docs/WORKPLAN.md` §6](../docs/WORKPLAN.md)이 기준이다. 추가로 모든 템플릿에서 `{{STYLE_GUIDE}}`(= `_shared/style.md` 전문)를 쓸 수 있다.

| 파일 | 주인 | 상태 |
|---|---|---|
| `_shared/style.md` | G1 | L0 임시본 |
| `upsert-skeleton.md` | G1 | L0 임시본 |
| `append-quizzes.md` | G2 | L0 임시본 |
| `upgrade-from-lecture.md` | G3 (Wave 2) | L0 임시본 |

규칙
- 정의되지 않은 `{{이름}}`은 채워지지 않고 그대로 남는다. 새 자리표시자가 필요하면 `제안:`.
- 응답은 JSON 하나. 앱이 펜스와 잡담을 걸러 내지만, 프롬프트는 JSON만 요구한다.
- AI는 id를 만들지 않는다. 기존 노드는 `[id]`의 값을 그대로 쓰고, 새 노드는 `new_1`, `new_2`…

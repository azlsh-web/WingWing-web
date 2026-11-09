# fixtures/payloads — AI 답변 예시

`src/data/mock/seed.ts`의 고정 id(샘플 과목 "오픈소스SW입문")를 참조한다.
`requestId`는 모두 `"rq_fixture"`다. 테스트와 디버그 메뉴는 같은 requestId의 `PromptRequest`를 만들어 짝짓는다.

| 폴더 | 주인 | 파일 규칙 |
|---|---|---|
| `upsert-skeleton/` | G1 | `valid-*.json`은 통과해야 하고, `invalid-*.json`은 실패해야 한다 |
| `append-quizzes/` | G2 | 〃 |
| `upgrade-from-lecture/` | G3 | 〃 |

`invalid-*`는 JSON이 아닐 수도 있다(AI가 흔히 내는 잡담·펜스·잘린 응답). 확장자는 `.txt`도 허용한다.
`expect.json`(선택): `{ "<파일명>": { "errorPath": "addNodes[0]" } }`처럼 실패 위치를 적는다.

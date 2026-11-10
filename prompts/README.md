# prompts

- `text-format.md` — AI에게 주는 구분자 텍스트 형식 지시. `src/core/prompt.ts`의 `buildTextPrompt`가 {{자리표시자}}를 채운다.
- `_shared/style.md` — 브릿지·개념 Box·요약 글쓰기 규칙.

답은 `src/core/textFormat.ts`(parseText · planFromText)가 읽는다.

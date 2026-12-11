/**
 * AI에게 물어보기의 입력 제한 — 화면(src/features/subject/quiz/AskAi.tsx)과 mock(src/data/mock/billing.ts)이 같은 값을 쓴다.
 * 화면 쪽 테스트(src/data/mock/billing.test.ts)가 이 값과 견준다. 검사의 기준은 서버다.
 */
/** 질문 길이 상한 — 문제 하나에 대한 물음은 두세 문장이면 된다. 길면 그만큼 입력 토큰 요금이 든다 */
export const MAX_QUESTION = 300;

// src/core 공개 계약. UI는 여기서만 가져온다. 시그니처 변경은 Lead 승인 필요.
export { buildTree, findNode, unitsUnder, unitsInScope, ancestorsOf, comparePosition } from './tree';
export { positionBetween, positionsBetween } from './position';
export { contentHash, quizHash } from './hash';
export { computeMastery, latestResults, masteryPercent, quizUnits } from './mastery';
export { extractJson, parsePayload, relaxJson, summarizePayload } from './parse';
export { buildPrompt, treeOutline, newRequestId, splitPromptInput, PROMPT_CHUNK_CHARS } from './prompt';
export { planApply, ApplyError } from './apply';
export type { ApplyDeps } from './apply';
export { PAYLOAD_SCHEMAS, outputJsonSchema, formatPath } from './validate';
export type { ValidationError } from './validate';
export { liveSlot, progressUnitId, quizBuckets, unappliedLectures, unitsWithoutQuiz, currentExam, ringOf, activityByDay, activeQuizzes, localDate } from './insights';
export type { QuizBuckets, Ring, DayActivity } from './insights';
export { clockNow, setClock } from './clock';
export { parseText, planFromText, labelNumber } from './textFormat';
export type { TextIssue, TextPlanResult, TextSummary, TextMode, TextPlanOptions } from './textFormat';
export { buildTextPrompt, unitsForTextPrompt, MATERIAL_TEXT_LIMIT } from './prompt';
export type { TextPromptInput, QuizGenMode } from './prompt';

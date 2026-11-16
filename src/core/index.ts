// src/core 공개 계약. UI는 여기서만 가져온다. 시그니처 변경은 Lead 승인 필요.
export { buildTree, findNode, unitsUnder, unitsInScope, ancestorsOf, comparePosition, scopeChecks, compactScope, toggleScope } from './tree';
export { positionBetween, positionsBetween } from './position';
export { contentHash, quizHash } from './hash';
export { computeMastery, latestResults, masteryPercent, quizUnits } from './mastery';
export { resultOf, solvesOf, solveHistory, lastResult, tallySolves } from './solve';
export type { Solve } from './solve';
export { liveSlot, progressUnitId, quizBuckets, inQuizSet, unappliedLectures, unitsWithoutQuiz, currentExam, ringOf, activityByDay, activeQuizzes, localDate } from './insights';
export type { QuizBuckets, Ring, DayActivity } from './insights';
export { clockNow, setClock } from './clock';
export { parseText, planFromText, labelNumber } from './roundtrip/textFormat';
export type { TextIssue, TextPlanResult, TextSummary, TextMode, TextPlanOptions } from './roundtrip/textFormat';
export { buildTextPrompt, unitsForTextPrompt, promptFigures, MATERIAL_TEXT_LIMIT } from './roundtrip/prompt';
export type { TextPromptInput, QuizGenMode } from './roundtrip/prompt';
export * from './term';
export { unitBlocks, isItemized, quizBlockIds, itemCoverage, pageLabel } from './content';
export type { Piece, Item, UnitBlocks } from './content';
// 내가 만드는 문제: 뼈대 글·문제.md → 저장할 문제 (core/workflow/mine)
export { itemKey, myQuizzesFromText, skeletonText } from './workflow/mine';
// 🪄 v2 만들기: 결과 파일 검사 → 반영 계획 (서버 CLI npm run workflow와 같은 검사기)
export { readResult, noteOutline, buildPlan, allItems } from './workflow';
export type { WfConfig, WfReport, WfParsed, WfProblem, WfPlan } from './workflow';
export type { QuizSet } from './insights';

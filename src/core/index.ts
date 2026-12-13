// src/core 공개 계약. UI는 여기서만 가져온다. 시그니처 변경은 Lead 승인 필요.
export { buildTree, findNode, unitsUnder, unitsInScope, examScopeTree, isDroppedUnit, ancestorsOf, comparePosition, scopeChecks, compactScope, toggleScope } from './tree';
export { positionBetween, positionsBetween } from './position';
export { contentHash, quizHash } from './hash';
export { computeMastery, latestResults, quizUnits } from './mastery';
export { resultOf, solvesOf, solveHistory, lastResult, tallySolves } from './solve';
export type { Solve } from './solve';
// 왼쪽 줄 OX · 3지 · 5지 진행 점 (풀이 기록에서 계산, 저장 없음)
export { formatProgress, progressShare } from './progress';
export type { Progress } from './progress';
// 📒 오답노트 거르기: 안 푼 · X · △ · ★ · 모두 (풀이 기록에서 계산, 저장 없음)
export { noteFilters, NOTE_FILTERS, workbookQuizzes, WORKBOOK_QUIZ_FORMATS } from './workbook';
export type { NoteFilter } from './workbook';
export { quizBuckets, inQuizSet, unappliedLectures, currentExam, ringOf, activityByDay, activeQuizzes, localDate } from './insights';
export type { QuizBuckets, Ring, DayActivity } from './insights';
// 홈 요약: 과목의 푼 · 틀린 문제 수, 연속으로 공부한 날 (풀이 기록에서 계산, 저장 없음)
export { quizTally, studyStreak } from './homeStats';
export type { QuizTally } from './homeStats';
export { clockNow, setClock } from './clock';
// 오늘의 학습: 그날 할 복습 · 새 단원을 한 줄 길로 (풀이 기록에서 계산, 저장 없음)
export { dailyPlan, dailyGlance, reviewInterval, DAILY_REVIEW_CAP, DAILY_LESSON_CAP, DAILY_LESSON_QUIZ_CAP, DAILY_FREE_PACE, DAILY_INTERVALS } from './daily';
export type { DailyPlan, DailyStep, DailyStepKind, DailyUnit, DailyQuiz, DailyReview, DailyLesson, DailyInput, DailyGlance } from './daily';
export { parseText, planFromText, labelNumber } from './roundtrip/textFormat';
export type { TextIssue, TextPlanResult, TextSummary, TextMode, TextPlanOptions } from './roundtrip/textFormat';
export { buildTextPrompt, unitsForTextPrompt, promptFigures, MATERIAL_TEXT_LIMIT } from './roundtrip/prompt';
export type { TextPromptInput, QuizGenMode } from './roundtrip/prompt';
export * from './term';
export { unitBlocks, isItemized, quizBlockIds, pageLabel } from './content';
export type { Piece, Item, UnitBlocks } from './content';
export { learningFlags, hasExamExclusion, isWholeItemExcluded } from './learningFlags';
export { withExamQuizzes, examUnitIds, inExamScope } from './examQuizzes';
// 내가 만드는 문제: 뼈대 글·문제.md → 저장할 문제 (core/workflow/mine)
export { itemKey, myQuizzesFromText, skeletonText } from './workflow/mine';
// 🪄 v2 만들기: 결과 파일 검사 → 반영 계획 (서버 CLI npm run workflow와 같은 검사기)
export { readResult, noteOutline, buildPlan, allItems, buildMergePlan, buildLectureMerge, cutQuizzes, rootOf, chapterNodes, lectureIdsOf } from './workflow';
export type { WfConfig, WfReport, WfParsed, WfProblem, WfPlan, MergePart, MergePlan, LectureLine } from './workflow';
export type { QuizSet } from './insights';
// 업로드 규칙: 올리기 전 형식·크기 검사 (서버 server/src/utils/uploadPolicy.ts와 같은 표, docs/SECURITY.md)
export { UPLOAD_RULES, acceptOf, checkUpload } from './uploadPolicy';
export type { UploadKind } from './uploadPolicy';
// 브라우저 저장소에서 읽은 값 확인 (as 단언 대신 — 옛 값 · 깨진 값이면 기본값)
export { isRecord, storedJson, storedObject } from './stored';
// ✏️ 내 화면 글 덮기 (남의 과목 글을 나만 고쳐 본다)
export { editedIds, withTextEdits } from './textEdits';

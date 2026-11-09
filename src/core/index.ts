// src/core 공개 계약. UI는 여기서만 가져온다. 시그니처 변경은 Lead 승인 필요.
export { buildTree, findNode, unitsUnder, unitsInScope, ancestorsOf, comparePosition } from './tree';
export { positionBetween } from './position';
export { contentHash, quizHash } from './hash';
export { computeMastery, latestResults, masteryPercent, quizUnits } from './mastery';
export { extractJson, parsePayload } from './parse';
export { buildPrompt, treeOutline, newRequestId } from './prompt';
export { planApply, ApplyError } from './apply';
export type { ApplyDeps } from './apply';

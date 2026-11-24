/** 뼈대가 수업에서 뺀 단원에 붙이는 "(수업에서 뺌)" — 화면에서는 글자 대신 흐린 취소선으로 보여 준다 */
const DROPPED = /\s*\(수업에서 뺌\)\s*$/;

export function splitDropped(label: string): { text: string; dropped: boolean } {
  return DROPPED.test(label) ? { text: label.replace(DROPPED, ''), dropped: true } : { text: label, dropped: false };
}

import { splitDropped } from './droppedLabel';

/** 목차·제목 글자. 수업에서 뺀 단원은 흐린 취소선 */
export function NodeLabel({ label }: { label: string }) {
  const { text, dropped } = splitDropped(label);
  return dropped ? <s className="node-dropped" title="수업에서 뺀 단원">{text}</s> : <>{text}</>;
}

/**
 * 편집기에서 꺼낸 글을 원래 마크다운에 최대한 그대로 맞춘다.
 * 편집기는 저장할 때 기호 모양을 정리한다(`*`→`-`, `~`→`\~`, 빈 줄 추가 …). 화면 글자는 같아도
 * 마크다운이 바뀌면 버전 기록이 지저분해지고, 펜 문구를 다시 찾을 때도 위험하다.
 * 그래서 맨 위 블록(문단·목록·표 …)마다 "정규화한 모양"을 비교해 같으면 원래 글 조각을 그대로 쓴다.
 * → 안 고친 문단은 한 글자도 안 바뀌고, 고친 문단만 새로 쓴다. (실제 글 2,090개로 시험: 그대로 저장 2,090개 동일)
 */

/** 원래 글의 맨 위 블록 위치 (remark가 준 offset) */
export type TopSpan = { start: number; end: number };

export type KeepInput<N> = {
  original: string;
  /** 원래 글을 remark로 읽은 맨 위 블록 위치들 */
  spans: TopSpan[];
  /** 원래 글을 편집기로 읽은 맨 위 블록들 (spans와 같은 수일 때만 짝을 짓는다) */
  nodes: N[];
  /** 블록 하나를 마크다운으로 (끝 줄바꿈 없이) */
  one: (node: N) => string;
};

/** 원래 글 정보를 한 번 계산해 두고, 저장할 때마다 새 블록 목록을 마크다운으로 바꾸는 함수를 돌려준다 */
export function makeKeeper<N>({ original, spans, nodes, one }: KeepInput<N>): (next: N[], whole: () => string) => string {
  const paired = spans.length === nodes.length && spans.length > 0;
  const pieces = paired ? spans.map((s, i) => ({ ...s, src: original.slice(s.start, s.end), canon: one(nodes[i]!) })) : [];
  const tail = original.endsWith('\n') ? '\n' : '';
  return (next, whole) => {
    if (!paired) return original.trim() === '' && next.length === 0 ? original : whole();
    const out: string[] = [];
    let from = 0;
    let prev = -2;
    for (const node of next) {
      const canon = one(node);
      let hit = -1;
      for (let i = from; i < pieces.length; i++) if (pieces[i]!.canon === canon) { hit = i; break; }
      const sep = out.length === 0 ? '' : hit >= 0 && hit === prev + 1 ? original.slice(pieces[prev]!.end, pieces[hit]!.start) : '\n\n';
      if (hit >= 0) { out.push(sep + pieces[hit]!.src); prev = hit; from = hit + 1; }
      else { out.push(sep + canon); prev = -2; }
    }
    // 첫 블록 앞 글(앞 공백 등)은 첫 블록을 그대로 썼을 때만 남긴다
    const lead = pieces.length && out.length && next.length && one(next[0]!) === pieces[0]!.canon ? original.slice(0, pieces[0]!.start) : '';
    return out.length ? lead + out.join('') + tail : '';
  };
}

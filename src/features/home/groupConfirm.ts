/**
 * 👥 그룹 팝업의 묻는 창 글 (그룹 지우기 · 그룹에서 나가기).
 * 지우기를 취소해도 그룹 팝업은 그대로 남고, 나가기도 지우기처럼 한 번 묻는다.
 */
export type GroupAsk = 'delete' | 'leave';

export function groupConfirm(kind: GroupAsk, name: string): { title: string; body: string; action: string } {
  return kind === 'leave'
    ? { title: '그룹에서 나갈까요?', body: `${name}에서 나가요. 그룹에 든 과목을 더 볼 수 없고, 다시 들어가려면 담당이 넣어 줘야 해요.`, action: '나가기' }
    : { title: '그룹을 지울까요?', body: `${name} 그룹을 지워요. 든 과목은 그대로 남고, 그룹 사람들은 더 못 봐요.`, action: '지우기' };
}

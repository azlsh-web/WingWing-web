/**
 * 🪄 화면의 실패 · 취소 · 결과 모양 안내 글 (2026-12-13). 어떤 일이 안 됐을 때 아무 반응 없이 지나가지 않게 한 곳에 모은다.
 * 영어 오류(zip 라이브러리 · 브라우저)는 그대로 보이지 않고 한국어 한 줄로 바꾼다.
 */

/** 오류 → 화면에 보일 한국어 한 줄. 서버 오류(ApiError)는 서버가 쓴 한국어 문구를 쓴다 */
export function failText(e: unknown): string {
  const user = (e as { userMessage?: unknown } | null)?.userMessage;
  if (typeof user === 'string' && user.trim()) return user.trim();
  const message = e instanceof Error ? e.message.trim() : '';
  if (/[가-힣]/.test(message)) return message;
  return '알 수 없는 오류예요. 잠시 뒤 다시 시도해 주세요.';
}

/** run()이 실패했을 때 막대에 남기는 한 줄 */
export const didNotWork = (e: unknown) => `하지 못했어요: ${failText(e)}`;

/** [이번 요청 취소]를 누른 뒤 */
export const RESTART_DONE = '이번 요청을 취소했어요. 다시 하려면 ①에서 [다음]을 눌러요.';

/** 결과로 받을 수 있는 파일: zip, 또는 zip을 푼 글 · 그림 파일 */
const RESULT_FILE = /\.(zip|md|markdown|json|txt|png|jpe?g|webp)$/i;

/** 넣은 파일이 하나도 결과 모양이 아니면 그 까닭 한 줄, 아니면 null */
export function notResult(names: string[]): string | null {
  if (!names.length) return '넣은 파일이 없어요. AI가 돌려준 zip을 넣어 주세요.';
  if (names.some((n) => RESULT_FILE.test(n))) return null;
  const shown = names.slice(0, 2).join(', ') + (names.length > 2 ? ` 외 ${names.length - 2}개` : '');
  return `결과는 AI가 돌려준 zip으로 넣어요. ${shown}은(는) 결과 파일이 아니에요.`;
}

/** 단계마다 "돌려받는 zip은 이렇게 생겼어요" 짧은 글 (예시 그림이 없을 때 그림 자리에) */
export const RESULT_SHAPE: Record<'add' | 'read' | 'make' | 'done', string> = {
  add: '자료를 넣으면 사이트가 AI에게 보낼 zip을 만들어 줘요. zip에는 자료 쪽 그림과 할 일 안내가 들어 있어요.',
  read: '돌려받는 zip에는 쪽마다 읽은 글과 장 번호, 고른 그림 목록이 들어 있어요. 넣으면 받은 쪽 수를 먼저 보여 줘요.',
  make: '돌려받는 zip에는 장마다 개념, 선생님 셋의 설명, 문제가 들어 있어요. 넣으면 장마다 검사 결과를 보여 주고 [반영]으로 넣어요.',
  done: '반영한 장은 공부 화면에서 바로 볼 수 있어요. 고칠 장은 [다시 만들기]로 다시 맡겨요.',
};

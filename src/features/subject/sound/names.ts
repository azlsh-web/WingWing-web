/**
 * ⚙️ 소리 칸에 보이는 이름. 파일 이름(key)과 원래 제목(catalog.ts title, CREDITS.md 출처 표기)은 그대로 두고,
 * 화면에는 한국어 표시 이름만 보인다 (2026-12-13: 영어 제목 그대로 · 같은 이름 두 개 · 철자 틀린 제목이 보이던 것).
 */
import { SFX_SLOTS, type Sfx, type Slot } from './catalog';

/** 칸 이름: 그 소리가 나는 순간 */
export const SLOT_NAMES: Record<Slot, string> = {
  read: '개념 읽기', solve: '문제 풀기', result: '대결 결과',
  correct: '정답', wrong: '오답', snack: '간식', flip: '화면 넘김', done: '대결 승리',
};

/** 설정에 보이는 칸 = 실제로 소리가 나는 칸.
 *  읽기 곡: 개념 화면 · 풀기 곡: 문제집을 연 동안 · 결과 곡: 탐험 대결 결과 화면.
 *  정답 · 오답: 문제집 카드에서 답을 고를 때 · 넘김: 개념 ↔ 문제집을 오갈 때 · 승리: 탐험 대결에서 이겼을 때.
 *  간식은 펫쌤에게 간식을 주는 화면이 아직 없어 숨긴다 (생기면 여기에 다시 넣는다) */
export const SHOWN_SLOTS = ['read', 'solve', 'result', 'correct', 'wrong', 'flip', 'done'] as const satisfies readonly Slot[];

/** 미리 받아 둘 효과음 = 보이는(실제로 나는) 효과음 칸 */
export const LIVE_SFX: readonly Sfx[] = SFX_SLOTS.filter((s) => (SHOWN_SLOTS as readonly Slot[]).includes(s));

/** 후보마다 한국어 이름 (key → 이름). 칸 안에서는 서로 겹치지 않는다 (names.test.ts) */
export const SOUND_NAMES: Record<string, string> = {
  'base-read-1': '차분한 피아노', 'base-read-2': '느긋한 산책', 'base-read-3': '11월의 눈',
  'ttak-read-1': '잔잔한 비브라폰', 'ttak-read-2': '바다 이야기', 'ttak-read-3': '흰 양산 아래 코끼리 왕국',
  'dajeong-read-1': '편안한 기타', 'dajeong-read-2': '은은한 기타', 'dajeong-read-3': '고요한 배경음',
  'yaya-read-1': '8비트 스테이지 고르기', 'yaya-read-2': '8비트 내리막', 'yaya-read-3': '귀엽고 신나는 노래',

  'base-solve-1': '로파이 전자 피아노', 'base-solve-2': '느긋한 로파이 피아노', 'base-solve-3': '저택의 재즈 피아노',
  'ttak-solve-1': '깡충깡충 토끼', 'ttak-solve-2': '총총걸음', 'ttak-solve-3': '마림바 리듬',
  'dajeong-solve-1': '들판의 기타와 건반', 'dajeong-solve-2': '로파이 기타', 'dajeong-solve-3': '차분한 게임 음악',
  'yaya-solve-1': '8비트 반복 리듬', 'yaya-solve-2': '8비트 경쾌한 곡', 'yaya-solve-3': '레트로 게임 1단계',

  'base-result-1': '여름밤 피아노', 'base-result-2': '행복한 화음', 'base-result-3': '모험 게임 피아노',
  'ttak-result-1': '새와 물고기', 'ttak-result-2': '힘이 넘쳐', 'ttak-result-3': '장난스러운 곡',
  'dajeong-result-1': '우쿨렐레 한 곡', 'dajeong-result-2': '즐거운 현악', 'dajeong-result-3': '포크 기타',
  'yaya-result-1': '8비트 신나는 모험', 'yaya-result-2': '작고 행복한 곡', 'yaya-result-3': '레트로 게임 엔딩',

  'base-correct-1': '딩동 정답', 'base-correct-2': '성공 아르페지오', 'base-correct-3': '확인 딸깍',
  'ttak-correct-1': '마림바 정답', 'ttak-correct-2': '마림바 알림', 'ttak-correct-3': '실로폰 반짝',
  'dajeong-correct-1': '힘이 솟는 성공', 'dajeong-correct-2': '우쿨렐레 보너스', 'dajeong-correct-3': '기타 화음 한 번',
  'yaya-correct-1': '8비트 정답', 'yaya-correct-2': '뿅 정답', 'yaya-correct-3': '레벨 업',

  'base-wrong-1': '아쉬운 실패', 'base-wrong-2': '쓸쓸한 차임', 'base-wrong-3': '삐빅 오류',
  'ttak-wrong-1': '머쓱한 한 소절', 'ttak-wrong-2': '작은 실수', 'ttak-wrong-3': '뚝 오류',
  'dajeong-wrong-1': '앗 실수', 'dajeong-wrong-2': '재즈 화음', 'dajeong-wrong-3': '뒤로 가기',
  'yaya-wrong-1': '8비트 오답', 'yaya-wrong-2': '8비트 땡', 'yaya-wrong-3': '뿌우 오답',

  'base-snack-1': '사과 한 입', 'base-snack-2': '아삭 사과', 'base-snack-3': '톡 떨어짐',
  'ttak-snack-1': '뽁 완료', 'ttak-snack-2': '통 튕김', 'ttak-snack-3': '뿅 등장',
  'dajeong-snack-1': '냠', 'dajeong-snack-2': '당근 냠냠', 'dajeong-snack-3': '만화 한 입',
  'yaya-snack-1': '레트로 회복', 'yaya-snack-2': '8비트 동전', 'yaya-snack-3': '파워 업',

  'base-flip-1': '책장 넘기기', 'base-flip-2': '종이 팔락', 'base-flip-3': '두꺼운 책장',
  'ttak-flip-1': '카드 밀기', 'ttak-flip-2': '스위치 딸깍', 'ttak-flip-3': '얇은 책장',
  'dajeong-flip-1': '사락 책장', 'dajeong-flip-2': '공책 넘기기', 'dajeong-flip-3': '부드러운 책장',
  'yaya-flip-1': '8비트 메뉴', 'yaya-flip-2': '뾰롱 올라감', 'yaya-flip-3': '삑 신호',

  'base-done-1': '그랜드 피아노 승리', 'base-done-2': '피아노 징글', 'base-done-3': '라디오 징글',
  'ttak-done-1': '승리 징글', 'ttak-done-2': '마법 망치', 'ttak-done-3': '짜잔',
  'dajeong-done-1': '기타 승리', 'dajeong-done-2': '밴조 승리', 'dajeong-done-3': '부드러운 징글',
  'yaya-done-1': '다 했다', 'yaya-done-2': '8비트 승리', 'yaya-done-3': '레트로 징글',
};

/** 화면에 보일 이름 — 이름이 빠진 후보가 생겨도 영어 제목 대신 칸 이름 + 번호로 */
export function soundName(key: string): string {
  const name = SOUND_NAMES[key];
  if (name) return name;
  const [, slot, n] = key.split('-');
  return `${SLOT_NAMES[slot as Slot] ?? '소리'} ${n ?? ''}`.trim();
}

/**
 * 화면에서 숨긴 미완성 기능 (사용자 2026-12-13: "미완성 기능은 사이트에서 어줍잖게 있지 말고 다 뺐음 해. 그룹 같은 것도.")
 * 기말 발표판(P1 · MVP)은 개념 읽기 · 문제집 · 펜 · 포스트잇 · 듣기 · 셀로판지 · 공개 신청 → 관리자 승인 · 요금제까지.
 * 아래는 버튼 · 칸 · 안내 문구만 숨긴다. 코드 · 서버 길(API) · DB · 이미 있는 데이터는 그대로라 true로 바꾸면 그대로 돌아온다.
 * 역할도 화면에서는 관리자 · 과목 주인 · 학생 셋으로 보인다(이미 함께 만드는 사람으로 든 계정은 서버 권한 그대로 고칠 수 있다).
 */
export type FeatureName = 'groups' | 'coMakers' | 'myQuizChatGpt';

// boolean으로 넓혀 둔다: 값을 바꿔도 쓰는 곳의 타입 · 린트가 그대로
export const FEATURES: Readonly<Record<FeatureName, boolean>> = {
  /** 👥 자유 그룹: 홈 학기 줄의 [그룹] 버튼 · 과목 관리 판의 그룹 고르기 · 사용법 안내 문구 (P2) */
  groups: false,
  /** 과목의 함께 만드는 사람(이메일로 넣기 · 목록 · 나가기)과 그 안내 문구 (P2) */
  coMakers: false,
  /** ✏️ 내 문제 만들기의 💬 ChatGPT로 만들기 탭 — 꺼 두면 ✍️ 직접 쓰기만 (P2) */
  myQuizChatGpt: false,
};

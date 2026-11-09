/**
 * 보드에 펼칠 장면. 장면마다 진짜 앱을 iframe(샘플 데이터·메모리 저장)으로 띄우고, steps로 버튼을 눌러 그 상태를 만든다.
 * data는 그 장면에서 무엇이 들어오고(입력) 어떻게 처리되어(처리) 어디에 남는지(저장) — schema.ts 이름 그대로.
 */
export type Step = (d: Document) => void; // 요소가 아직 없으면 throw → 잠시 뒤 다시 시도
export type Scene = {
  id: string;
  title: string;
  note?: string;
  now?: string; // 앱 시계
  steps: Step[];
  data: { input?: string[]; process?: string[]; store?: string[]; show?: string[] };
};
export type Lane = { id: string; title: string; desc: string; scenes: Scene[]; arrows: string[] };

// ── 작은 도우미
const all = (d: Document, sel: string) => [...d.querySelectorAll<HTMLElement>(sel)];
function el(d: Document, sel: string, text?: string): HTMLElement {
  const found = all(d, sel).find((e) => !text || e.textContent?.includes(text));
  if (!found) throw new Error(`없음: ${sel} ${text ?? ''}`);
  return found;
}
const click = (sel: string, text?: string): Step => (d) => el(d, sel, text).click();
const fill = (sel: string, value: string): Step => (d) => {
  const input = el(d, sel) as HTMLInputElement | HTMLTextAreaElement;
  // iframe 안 요소라 그 창의 프로토타입으로 값을 넣어야 React가 변경을 알아챈다
  const win = d.defaultView as (Window & typeof globalThis) | null;
  if (!win) throw new Error('창 없음');
  const proto = input.tagName === 'TEXTAREA' ? win.HTMLTextAreaElement.prototype : win.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(input, value);
  input.dispatchEvent(new win.Event('input', { bubbles: true }));
};
const scroll = (sel: string, text?: string): Step => (d) => el(d, sel, text).scrollIntoView({ block: 'start' });
const nothing: Step[] = [];

const openSample: Step = click('.qc-name');
const toPrep: Step = click('.lens button', '자료 준비');
const toStudy: Step = click('.lens button', '학습 모드');
const pickToc = (label: string): Step => click('.toc-label', label);
const LIVE_NOW = '2026-11-10T10:40:00+09:00'; // 화요일 수업 중

/** 수업 기록 업그레이드를 붙여넣기 직후(✨ 생성하기)까지 */
const upgradeReady: Step[] = [
  openSample, toPrep, pickToc('2.2 브랜치'), click('.lec-head'),
  click('.lec-actions .airt.idle button'),
  click('.airt-dev summary'), click('.airt-dev button', 'valid'),
  (d) => { el(d, '.airt-go'); }, scroll('.lec'),
];

export const LANES: Lane[] = [
  {
    id: 'make',
    title: '① 자료 만들기',
    desc: '과목을 만들고, 강의노트 PDF로 뼈대(목차·설명·개념)를 세운다',
    arrows: ['과목 만들기', 'PDF 고르기(글자·그림 위치 자동 추출) → 🔗 AI 열기 → Ctrl+V → 답 붙여넣기 → ✨ (그림 자동)'],
    scenes: [
      {
        id: 'new-subject', title: '새 과목',
        steps: [click('.side-add'), fill('.hf input[maxlength]', '일반생물학'), click('.hf [aria-label="수업 추가"]'), click('.hf [aria-label="시험 추가"]'), click('.hf [aria-label="시험 추가"]'), click('.hf [aria-label="시험 추가"]'), fill('.hf-exam-name', '쪽지시험 1')],
        data: { input: ['과목명', '시간표 ClassSlot[](오전/오후·시·5분)', '시험 Exam(중간/기말/직접 입력·오픈북/클로즈북·일시)'], store: ['Subject', 'Exam'], show: ['홈 과목 목록', 'LIVE 배너 시간', '문제 패널 레이아웃(시험 방식)'] },
      },
      {
        id: 'empty-subject', title: '빈 과목 → 뼈대 만들기',
        note: 'PDF 고르기 창은 보드에서 재현하지 않음',
        steps: [click('.side-add'), fill('.hf input[maxlength]', '일반생물학'), click('.hf button[type=submit]')],
        data: { input: ['강의노트 PDF(브라우저 안에서만 읽음 → 쪽별 글자 + 그림 위치를 프롬프트에 넣음, AI에 다시 첨부 안 함)'], process: ['buildPrompt → PromptRequest 저장', '붙여넣기 → parsePayload(zod) → planApply', 'AI가 준 그림 위치(쪽+bbox)대로 PDF에서 자동으로 잘라 webp로 저장 — 사용자가 영역을 고르지 않음'], store: ['Material', 'TreeNodeRow(장·절·단원)', 'ContentBlock bridge/concept', 'BlockRevision(source=skeleton)', 'Asset(그림) → concept.mediaKeys', 'AIApplyJob(되돌리기용)'] },
      },
      {
        id: 'skeleton-done', title: '뼈대가 생긴 과목',
        steps: [openSample],
        data: { show: ['1열 목차 = TreeNodeRow를 buildTree', '2열 = 단원마다 브릿지 → 개념 Box(그림 먼저)'], process: ['숙련도 링 = computeMastery(문제·풀이 기록) — 저장 안 함'] },
      },
    ],
  },
  {
    id: 'lecture',
    title: '② 수업 → 업그레이드',
    desc: '수업 중 메모·녹음 전사본을 날짜별로 모으고, 그것으로 범위 단원의 설명·개념을 새 버전으로 올린다',
    arrows: ['📝 라이브 메모', '범위 고르기 → ⤴ 업그레이드 → 🔗 AI 열기 → 답 붙여넣기', '✨ 따다닥 생성하기', '학습 모드로'],
    scenes: [
      {
        id: 'live', title: '홈 · LIVE 배너', now: LIVE_NOW,
        steps: nothing,
        data: { input: ['Subject.schedule + 지금 시각'], process: ['liveSlot()', '진도 = progressUnitId(): 마지막으로 수업 반영된 단원'], show: ['🔴 LIVE 배너 → 누르면 진도 단원으로'] },
      },
      {
        id: 'lecture-record', title: '날짜별 수업 기록', now: LIVE_NOW,
        steps: [click('.live-memo')],
        data: { input: ['라이브 메모(막 적기)', '녹음 전사본(클로바노트 등 붙여넣기)'], store: ['LectureSession(date, liveScratchpad, transcriptText)'], show: ['미반영 칩 · 홈 단축키 "미반영 전사본 N개"'] },
      },
      {
        id: 'upgrade-ready', title: '붙여넣기 → ✨ 따다닥 생성하기',
        steps: upgradeReady,
        data: { input: ['범위(1열 선택)', 'AI 답 JSON'], process: ['PromptRequest와 requestId 대조', 'parsePayload → planApply(범위 밖 단원이면 거절)'], show: ['카드 맨 위 🔗 ChatGPT · Claude · Gemini 바로가기(새 탭)', '형식이 맞으면 입력창이 사라지고 파란 ✨ 버튼으로 바뀜'] },
      },
      {
        id: 'upgrade-done', title: '반영됨',
        steps: [...upgradeReady, click('.airt-go'), (d) => { el(d, '.airt.applied'); }],
        data: { store: ['BlockRevision(source=lecture, baseRevisionId)', 'ContentBlock.currentRevisionId 교체', 'LectureSession.appliedAt', 'AIApplyJob'], show: ['3열 "최근 AI 반영" → 되돌리기'] },
      },
      {
        id: 'upgrade-read', title: '바뀐 개념 읽기',
        steps: [...upgradeReady, click('.airt-go'), (d) => { el(d, '.airt.applied'); }, toStudy, pickToc('2.2.2')],
        data: { show: ['새 버전 개념 Box(==형광펜== 포함)', '포스트잇·내 수정은 그대로'] },
      },
    ],
  },
  {
    id: 'study',
    title: '③ 공부 · 문제',
    desc: '읽고, 포스트잇을 붙이고, 문제로 확인한다. 풀 때마다 기록이 쌓이고 통계는 그 기록에서 계산한다',
    arrows: ['카드 이름 / 단원', '🟨 포스트잇 붙이기', '❗ 오답 바로 풀기', '채점하기', '개념 옆에 펴기', '홈 → 전체 학습 통계'],
    scenes: [
      {
        id: 'queue', title: '홈 · 지금 할 일',
        steps: nothing,
        data: { process: ['quizBuckets(최근 풀이 결과)', 'unappliedLectures', 'unitsWithoutQuiz'], show: ['과목 카드마다 원클릭 단축키(먼저 할 일이 파란 버튼)'] },
      },
      {
        id: 'read', title: '📖 학습 모드',
        steps: [openSample, pickToc('1.1.1')],
        data: { store: ['✎ 고치면 BlockRevision(user-edit) 새 버전', '↺ 되돌리면 BlockRevision(restore)', '제목 → TreeNodeRow.label'], show: ['브릿지·개념·제목에 마우스를 올리면 ✎ 고치기 · 🕘 버전 기록', '브릿지(테두리 없음) ↔ 개념 Box(카드)', '▶ 브릿지 이어 듣기(TTS, 개념 Box는 건너뜀)', '1열 ● ◐ ○'] },
      },
      {
        id: 'postit', title: '포스트잇 스택',
        steps: [openSample, pickToc('1.1.1'), click('.pi-add'), fill('.pi-note textarea', '내 정리: 커널 + 도구 + 셸 = 운영체제'), click('.pi-note button', '붙이기'),
          click('.pi-add'), fill('.pi-note textarea', '시험: 배포판 예시 3개 외우기'), click('.pi-note button', '붙이기')],
        data: { input: ['내 메모(마크다운)'], store: ['ContentBlock(kind=postit, 같은 단원) + BlockRevision(user-edit)'], show: ['지금 보는 개념 Box와 1:1 · 1/n 넘기기 · ⊞ 모두 펼치기'] },
      },
      {
        id: 'quiz', title: '문제 도전 · 시험지',
        steps: [click('button', '미해결 오답')],
        data: { input: ['범위', '묶음(안 푼/틀린/별표/전부)'], process: ['Exam.examType: 클로즈북 → 2열 전체'], show: ['선지만, 해설·메모는 숨김', '문제마다 연습장'] },
      },
      {
        id: 'graded', title: '채점 직후',
        steps: [click('button', '미해결 오답'), (d) => all(d, '.qc-choices button')[1]!.click(), click('button', '채점하기')],
        data: { store: ['QuizAttempt 한 줄 추가(고치지 않음)', 'QuizUserState.feedbackMemo'], show: ['선지별 해설 + 내 오답 메모 동시 공개'] },
      },
      {
        id: 'open-book', title: '오픈북 레이아웃',
        steps: [click('button', '미해결 오답'), click('button', '개념 옆에 펴기')],
        data: { show: ['2열 개념은 그대로, 3열이 문제 패널'] },
      },
      {
        id: 'stats', title: '전체 학습 통계',
        steps: [click('button', '전체 학습 통계')],
        data: { process: ['QuizAttempt에서 계산(저장 안 함)'], show: ['과목별·장별 정답/오답/미풀이', '최근 14일 풀이'] },
      },
    ],
  },
];

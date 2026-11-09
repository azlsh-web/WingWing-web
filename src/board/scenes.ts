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
const nothing: Step[] = [];

const openSample: Step = click('.qc-name');
const pickToc = (label: string): Step => click('.toc-label', label);
const LIVE_NOW = '2026-11-10T10:40:00+09:00'; // 화요일 수업 중

/** iframe 안에서 그림 파일을 만들어 끌어다 놓는다 (캡처 Ctrl+V 대신) */
const dropImage = (sel: string): Step => (d) => {
  const target = el(d, sel);
  const win = d.defaultView as (Window & typeof globalThis) | null;
  if (!win) throw new Error('창 없음');
  const c = d.createElement('canvas');
  c.width = 480; c.height = 220;
  const g = c.getContext('2d')!;
  g.fillStyle = '#eef3ff'; g.fillRect(0, 0, 480, 220);
  g.fillStyle = '#2f5bea'; g.font = 'bold 28px sans-serif'; g.fillText('캡처한 그림 (예시)', 110, 120);
  const bin = atob(c.toDataURL('image/png').split(',')[1]!);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const dt = new win.DataTransfer();
  dt.items.add(new win.File([bytes], 'image.png', { type: 'image/png' }));
  target.dispatchEvent(new win.DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
};

const MATERIAL_TXT = `===NODE: 3 | Git 심화===
[SUMMARY] 되돌리기와 협업 전략
===NODE: 3.1 | 되돌리기===
===NODE: 3.1.1 | reset과 revert===
[SUMMARY] 커밋을 되돌리는 두 방법
[IMAGE_SLOT: fig_1 | reset과 revert 비교 그림 (강의노트 7p)]
[BRIDGE]
커밋을 잘못했을 때 되돌리는 방법은 두 가지예요. 혼자 쓰는 브랜치면 reset, 같이 쓰는 브랜치면 revert를 떠올리면 돼요.
[CONCEPT]
- **reset**: 커밋 기록 자체를 지움 (혼자 쓰는 브랜치)
- **revert**: 되돌리는 새 커밋을 만듦 (공유 브랜치에서 안전)
[QUIZ: 5지선다]
Q: 공유 브랜치에서 안전한 되돌리기는?
IMAGE_REF: fig_1
1) reset --hard | 기록을 지워 협업에 위험
2) revert | 새 커밋으로 되돌려 안전
3) rm -rf .git | 저장소를 지움
4) checkout | 되돌리기가 아님
5) stash | 임시 보관
ANSWER: 2
[QUIZ: OX]
Q: revert는 커밋 기록을 지운다.
ANSWER: X`;

const LECTURE_TXT = `===NODE: 2.2.2 | 병합과 충돌===
[IMAGE_SLOT: fig_1 | 충돌 표시가 보이는 화면 (수업 슬라이드)]
[CONCEPT]
- \`git merge feature\`
- 충돌 표시: \`<<<<<<<\`, \`=======\`, \`>>>>>>>\` — ==시험에 꼭 나옴 (11/5 강의)==
- 해결: 직접 수정 → \`git add\` → \`git commit\``;

const openAi = click('.toc-ai');
const materialReady: Step[] = [openSample, openAi, click('.ai-modes button', '강의노트'), click('.ai-copy button'), fill('.ai-answer', MATERIAL_TXT), (d) => { el(d, '.ai-go'); }];
const materialDone: Step[] = [...materialReady, click('.ai-go'), (d) => { el(d, '.ai-done'); }, click('.ai-done button', '닫기'), pickToc('3.1.1')];
const lectureReady: Step[] = [openSample, pickToc('2.2 브랜치'), openAi, click('.ai-modes button', '수업 기록'), fill('.ai-transcript', '(샘플) 오늘은 병합 충돌… 충돌 표시는 시험에 꼭 낸다'), click('.ai-copy button'), fill('.ai-answer', LECTURE_TXT), (d) => { el(d, '.ai-go'); }];

export const LANES: Lane[] = [
  {
    id: 'make',
    title: '① 만들기',
    desc: '1열 맨 아래 버튼 하나에서: 프롬프트 복사 → AI(강의노트 첨부) → 구분자 텍스트 붙여넣기 → 반영 → 그림 자리에 캡처 Ctrl+V',
    arrows: ['과목 만들기', '📋 AI 프롬프트 받기', '🔗 AI에 붙여넣고 답을 Ctrl+V', '✨ 따다닥 반영하기', '빈 그림 자리에 캡처 Ctrl+V'],
    scenes: [
      {
        id: 'new-subject', title: '새 과목',
        steps: [click('.side-add'), fill('.hf input[maxlength]', '일반생물학'), click('.hf [aria-label="수업 추가"]'), click('.hf [aria-label="시험 추가"]'), click('.hf [aria-label="시험 추가"]'), click('.hf [aria-label="시험 추가"]'), fill('.hf-exam-name', '쪽지시험 1')],
        data: { input: ['과목명', '시간표 ClassSlot[](오전/오후·시·5분)', '시험 Exam(중간/기말/직접 입력·오픈북/클로즈북·일시)'], store: ['Subject', 'Exam'], show: ['홈 과목 목록', 'LIVE 배너 시간', '문제 패널 레이아웃(시험 방식)'] },
      },
      {
        id: 'ai-open', title: '📋 AI 프롬프트 받기',
        steps: [openSample, openAi, click('.ai-modes button', '강의노트'), click('.ai-copy button')],
        data: { input: ['할 일: 강의노트로 새 단원 · 수업 기록으로 보강 · 문제 더 만들기', '문제 형식·개수'], process: ['buildTextPrompt: 지금 목차(번호)·형식 규칙을 담아 복사'], show: ['🔗 ChatGPT · Claude · Gemini 바로가기'] },
      },
      {
        id: 'ai-ready', title: '답 붙여넣기 → ✨ 반영 버튼',
        steps: materialReady,
        data: { input: ['AI 답(===NODE=== 구분자 텍스트) Ctrl+V 또는 .txt 끌어놓기'], process: ['parseText → planFromText: 번호로 기존 노드 찾기, 없으면 만들기', '틀린 곳은 "N번째 줄: …"로 알려 줌'], show: ['입력칸이 사라지고 [✨ N개 단원 및 문제 따다닥 반영하기]'] },
      },
      {
        id: 'ai-done', title: '반영 → 빈 그림 자리',
        steps: materialDone,
        data: { store: ['TreeNodeRow(장·절·단원)', 'ContentBlock + BlockRevision(skeleton)', 'Quiz', 'Asset(빈 자리, storagePath "")', 'AIApplyJob(APPLY_TEXT, 원문 보관)'], show: ['개념 Box 맨 위 점선 칸: "‘…7p’ 캡처를 Ctrl+V"'] },
      },
      {
        id: 'slot-filled', title: '캡처 붙임',
        steps: [...materialDone, dropImage('.read-box[data-unit] .img-slot'), (d) => { el(d, '.read-media img'); }],
        data: { input: ['캡처(Win+Shift+S) → 점선 칸 누르고 Ctrl+V, 또는 이미지 끌어놓기'], store: ['Storage 업로드 → Asset.storagePath 채움'], show: ['개념 Box와 IMAGE_REF 문제에 같은 그림'] },
      },
    ],
  },
  {
    id: 'lecture',
    title: '② 수업 → 보강',
    desc: '수업 기록(전사본·메모)을 같은 창에 붙여 고른 범위를 새 버전으로 보강. 예전 버전은 🕘 기록에 남는다',
    arrows: ['🎙 수업 기록 붙이기', '프롬프트 복사 → AI → 답 Ctrl+V', '✨ 반영 → 학습 화면'],
    scenes: [
      {
        id: 'live', title: '홈 · LIVE 배너', now: LIVE_NOW,
        steps: nothing,
        data: { input: ['Subject.schedule + 지금 시각'], process: ['liveSlot()', '진도 = progressUnitId()'], show: ['🔴 LIVE 배너 → 진도 단원', '🎙 수업 기록 붙이기 → AI 창(보강)'] },
      },
      {
        id: 'lecture-ai', title: '수업 기록으로 보강', now: LIVE_NOW,
        steps: [click('.live-memo'), fill('.ai-transcript', '(샘플) 오늘은 병합 충돌을 봤고, 충돌 표시는 시험에 꼭 낸다고 함')],
        data: { input: ['전사본·메모(프롬프트에 넣음)', '범위 = 1열에서 고른 노드'], process: ['범위 단원의 지금 내용과 기존 문제를 함께 보냄'] },
      },
      {
        id: 'lecture-ready', title: '답 붙여넣기',
        steps: lectureReady,
        data: { process: ['같은 번호(2.2.2) → 기존 단원을 찾아 새 리비전'], show: ['보강 단원 N개 · 그림 자리 N개'] },
      },
      {
        id: 'lecture-read', title: '보강된 개념',
        steps: [...lectureReady, click('.ai-go'), (d) => { el(d, '.ai-done'); }, click('.ai-done button', '닫기'), pickToc('2.2.2')],
        data: { store: ['BlockRevision(source=lecture, baseRevisionId)', 'ContentBlock.currentRevisionId 교체'], show: ['==형광펜== 강조', '🕘 버전 기록에서 되돌리기'] },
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

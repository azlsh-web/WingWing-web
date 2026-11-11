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

const openSample: Step = click('.mg-head [aria-label="학습 시작"]');
const pickToc = (label: string): Step => click('.toc-label', label);
/** 포스트잇은 칸을 벗어나면 저장된다 */
const blurActive: Step = (d) => {
  // 보드 iframe은 포커스가 없을 수 있어 blur 대신 focusout을 직접 보낸다
  const t = d.querySelector('.pi-input');
  const win = d.defaultView as (Window & typeof globalThis) | null;
  if (t && win) t.dispatchEvent(new win.FocusEvent('focusout', { bubbles: true }));
};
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

const QUIZ_TXT = `===NODE: 2.2.2 | 병합과 충돌===
[QUIZ: OX]
Q: 충돌이 나면 Git이 알아서 고친다.
ANSWER: X
EXPLANATION: 사람이 직접 고르고 수정한다.`;

const LECTURE_TXT = `===NODE: 2.2.2 | 병합과 충돌===
[IMAGE_SLOT: fig_1 | 충돌 표시가 보이는 화면 (수업 슬라이드)]
[CONCEPT]
- \`git merge feature\`
- 충돌 표시: \`<<<<<<<\`, \`=======\`, \`>>>>>>>\` — ==시험에 꼭 나옴 (11/5 강의)==
- 해결: 직접 수정 → \`git add\` → \`git commit\``;

/** iframe 안 보관함에 텍스트 강의노트를 올린다 (파일 고르기 대신) */
const uploadNote = (d: Document) => {
  const input = el(d, '.bin[data-kind=textbook] input[type=file]') as HTMLInputElement;
  const win = d.defaultView as (Window & typeof globalThis) | null;
  if (!win) throw new Error('창 없음');
  const dt = new win.DataTransfer();
  dt.items.add(new win.File(['3장 Git 심화\n3.1 되돌리기\nreset은 기록을 지우고 revert는 새 커밋으로 되돌린다. (7쪽 그림: reset과 revert 비교)'], '3장 강의노트.txt', { type: 'text/plain' }));
  input.files = dt.files;
  input.dispatchEvent(new win.Event('change', { bubbles: true }));
};
const openVault = click('.magic-btn[aria-label^="마술봉"]');
const openChallenge = click('.magic-btn[aria-label^="문제 도전"]');
const vaultWithNote: Step[] = [openSample, openVault, uploadNote, (d) => { el(d, '.vault-name', '3장 강의노트'); }];
const materialReady: Step[] = [...vaultWithNote, click('.magic-copy'), fill('.magic .ai-answer', MATERIAL_TXT), (d) => { el(d, '.magic .ai-go'); }];
const materialDone: Step[] = [...materialReady, click('.magic .ai-go'), (d) => { el(d, '.magic .ai-done'); }, pickToc('3.1.1')];
const lectureReady: Step[] = [openSample, openVault, click('.magic-copy'), fill('.magic .ai-answer', LECTURE_TXT), (d) => { el(d, '.magic .ai-go'); }];

export const LANES: Lane[] = [
  {
    id: 'make',
    title: '① 🪄 마술봉: 넣기 → 복사 → 붙여넣기',
    desc: '사용자는 세 가지만: ① 파일을 끌어다 놓으면 사이트가 강의노트·수업 기록으로 나눈다 ② [📋 프롬프트 복사]에 반영 안 된 것이 전부 들어간다 ③ 답을 붙여넣으면 검사 후 반영, 담긴 자료는 반영됨',
    arrows: ['과목 만들기', '① 파일 끌어다 놓기', '② 📋 복사 → 🔗 AI', '③ 답 Ctrl+V → ✨ 반영', '빈 그림 자리에 캡처 Ctrl+V'],
    scenes: [
      {
        id: 'new-subject', title: '새 과목',
        steps: [click('.side-add'), fill('.hf input[maxlength]', '일반생물학'), click('.hf [aria-label="수업 추가"]'), click('.hf [aria-label="시험 추가"]'), click('.hf [aria-label="시험 추가"]')],
        data: { input: ['과목명', '시간표 ClassSlot[](오전/오후·시·5분)', '시험 Exam(중간/기말/직접 입력·오픈북/클로즈북·일시)'], store: ['Subject', 'Exam'], show: ['홈 과목 목록', 'LIVE 배너 시간', '문제 패널 레이아웃(시험 방식)'] },
      },
      {
        id: 'vault', title: '🪄 마술봉 · 자료 보관함',
        steps: vaultWithNote,
        data: { input: ['강의노트 PDF·교재 .txt (끌어놓기)', '날짜별 녹음 전사본·라이브 메모'], process: ['pdf.js로 쪽마다 글자 추출', '글자가 적으면 스캔본 표시'], store: ['Material.pages(쪽별 글자) + 원본 파일(Storage)', 'LectureSession(date, transcript, memo, appliedAt)'] },
      },
      {
        id: 'ai-ready', title: '🦴 답 붙여넣기 → ✨',
        steps: materialReady,
        data: { process: ['buildTextPrompt: 원초 자료 글자 + 지금 목차 + 형식 지시', '스캔본이면 원본 PDF 자동 내려받기', 'parseText → planFromText(번호로 노드 찾기)'], show: ['🔗 ChatGPT·Claude·Gemini', '[✨ 구조에 맞춰 반영하기] + 요약'] },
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
    title: '② 수업 → 🪄 설명 보충',
    desc: '날짜별 기록이 들어오면 🪄 마술봉이 켜진다. 누르면 전체 목차·단원 요약/개념 + 그날 전사본·메모를 한 프롬프트로. 반영하면 바뀐 단원만 새 버전, 그날 기록은 "반영됨"',
    arrows: ['🎙 오늘 수업 기록', '같은 창 ② 📋 복사 → AI → ③ 답 Ctrl+V', '✨ 반영 → 학습 화면'],
    scenes: [
      {
        id: 'live', title: '홈 · 수업 중 · 🎙 녹음 알림', now: LIVE_NOW,
        steps: nothing,
        data: { input: ['Subject.schedule + ClassEvent(휴강·보강·변경) + 지금 시각', 'LectureSession.recording'], process: ['liveSession()', 'sessionTodo()', 'pendingTranscripts()'], show: ['1열 빨간 점(수업 중)·주황 점(전사본 대기)', '카드 🎙 녹음 시작했어요 → 녹음 중 → 전사본 넣기 N', '한 달 달력: 수업일·할 일·휴강·시험'] },
      },
      {
        id: 'lecture-vault', title: '달력 날짜 → 3열 그 날', now: LIVE_NOW,
        steps: [click('.mg-card .cal-day.todo'), (d) => { el(d, '.home-col3 .day'); }],
        data: { input: ['녹음 전사본(.txt)'], store: ['LectureSession(date, recording) — 🪄 반영 대기', 'ClassEvent(휴강·보강·시간 변경)'] },
      },
      {
        id: 'lecture-ready', title: '🪄 답 붙여넣기',
        steps: lectureReady,
        data: { process: ['같은 번호(2.2.2) → 기존 단원 새 리비전', '프롬프트: 전체 목차 + 단원 요약/개념 + 전사본·메모'], show: ['보강 단원 N개 · 그림 자리 N개'] },
      },
      {
        id: 'lecture-read', title: '보강된 개념',
        steps: [...lectureReady, click('.magic .ai-go'), (d) => { el(d, '.magic .ai-done'); }, pickToc('2.2.2')],
        data: { store: ['BlockRevision(source=lecture, baseRevisionId)', 'LectureSession.appliedAt = 반영 완료(되돌리면 다시 대기)'], show: ['==형광펜== 강조', '🕘 버전 기록에서 되돌리기', '🪄 배지 꺼짐'] },
      },
    ],
  },
  {
    id: 'quizgen',
    title: '③ ⚔️ 문제 도전 (그 자리에서 새 문제)',
    desc: '오른쪽 위 ⚔️를 누를 때마다 고른 범위(여러 개)의 새 문제를 만들어 바로 푼다. 지난 문제는 📒 오답노트 탭',
    arrows: ['답 Ctrl+V → ✨ 반영하고 바로 풀기'],
    scenes: [
      {
        id: 'quiz-scope', title: '⚔️ 문제 도전 — 범위 여러 개',
        steps: [openSample, pickToc('2.2 브랜치'), openChallenge, (d) => { el(d, '.ch'); }],
        data: { input: ['범위 체크(장·절·단원, 여러 개)', '형식·단원마다 개수'], process: ['프롬프트 = 단원 요약·개념 + 기출 경향 + 기존 문제 목록(겹치지 않게)'], show: ['"단원 N개에 새 문제를 M개씩" 미리 안내'] },
      },
      {
        id: 'quiz-gen', title: '새 문제 바로 풀기',
        steps: [openSample, pickToc('2.2.2'), openChallenge, click('.ch .ai-copy button'), fill('.ch .ai-answer', QUIZ_TXT), click('.ch .ai-go'), (d) => { el(d, '.qc-card'); }],
        data: { store: ['Quiz 추가 (지운 문제 없음)'], show: ['방금 만든 문제만 풀기', '지난 문제는 📒 오답노트에서'] },
      },
    ],
  },
  {
    id: 'study',
    title: '④ 공부 · 문제',
    desc: '읽고, 포스트잇을 붙이고, 문제로 확인한다. 풀 때마다 기록이 쌓이고 통계는 그 기록에서 계산한다',
    arrows: ['▶ 학습 시작 / 단원', '🟨 포스트잇 붙이기', '홈 ❗ 오답 → 📒 오답노트', '채점하기', '⚔️ 도전: 클로즈북 5지선다는 2열 흐리게', '홈 카드 간단 통계 → 3열 자세히'],
    scenes: [
      {
        id: 'queue', title: '홈 · 과목 카드',
        steps: nothing,
        data: { process: ['quizBuckets(최근 풀이 결과)', 'unappliedLectures', 'unitsWithoutQuiz'], show: ['1열은 과목 고르기만', '2열 과목 카드 전부, 고른 과목은 맨 위로 올라와 반짝임', '카드: 이름 [✏️] … [▶] [🪄] · 수업·시험 · 오른쪽 간단 통계', '❗ 오답 N개 풀기 → 📒 오답노트'] },
      },
      {
        id: 'read', title: '📖 학습 모드',
        steps: [openSample, pickToc('1.1.1')],
        data: { store: ['✎ 고치면 BlockRevision(user-edit) 새 버전', '↺ 되돌리면 BlockRevision(restore)', '제목 → TreeNodeRow.label'], show: ['브릿지·개념·제목에 마우스를 올리면 ✎ 고치기 · 🕘 버전 기록', '브릿지(테두리 없음) ↔ 개념 Box(카드)', '▶ 브릿지 이어 듣기(TTS, 개념 Box는 건너뜀)', '1열 ● ◐ ○'] },
      },
      {
        id: 'postit', title: '포스트잇 스택',
        steps: [openSample, pickToc('1.1.1'), click('.pi-new'), fill('.pi-note textarea', '내 정리: 커널 + 도구 + 셸 = 운영체제'), blurActive,
          click('.pi-new'), fill('.pi-note textarea', '시험: 배포판 예시 3개 외우기'), blurActive],
        data: { input: ['내 메모(마크다운)'], store: ['ContentBlock(kind=postit, 같은 단원) + BlockRevision(user-edit)'], show: ['지금 보는 개념 Box와 1:1 · 1/n 넘기기 · ⊞ 모두 펼치기'] },
      },
      {
        id: 'quiz', title: '📒 문제집',
        steps: [openSample, click('.lens button', '오답노트'), click('.wb-row')],
        data: { input: ['📒 오답노트 탭', '1열에서 범위'], show: ['목차 순서대로 번호 · 지문 한 줄 · 형식 · 내 기록 ✔✖', '누르면 3열에서 풀기'] },
      },
      {
        id: 'graded', title: '채점 직후',
        steps: [openSample, click('.lens button', '오답노트'), click('.wb-row'), (d) => all(d, '.qc-choices button')[1]!.click(), click('button', '채점하기')],
        data: { store: ['QuizAttempt 한 줄 추가(고치지 않음)', 'QuizUserState.feedbackMemo'], show: ['선지별 해설 + 내 오답 메모 동시 공개'] },
      },
      {
        id: 'open-book', title: '⚔️ 풀이 (클로즈북 5지선다)',
        steps: [openSample, pickToc('2.2.2'), openChallenge, click('.ch .ai-copy button'), fill('.ch .ai-answer', QUIZ_TXT), click('.ch .ai-go')],
        data: { show: ['2열 개념은 그대로, 3열이 문제 패널'] },
      },
      {
        id: 'stats', title: '🗂 자료 관리 상자 → 3열 🪄',
        steps: [click('.mg-mat'), (d) => { el(d, '.home-col3 .magic'); }],
        data: { input: ['Material(칸별)', 'LectureSession.transcriptText'], process: ['반영 대기 = appliedAt 없음'], show: ['칸별 파일 수 · 전사본 수 · 반영 대기 · 목차 단원 수', '누르면 3열 🪄 (학습 통계는 나중에)'] },
      },
    ],
  },
];

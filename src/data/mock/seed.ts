/**
 * mock 시드: "오픈소스SW입문 (샘플)" 1과목. id가 고정이라 fixtures/payloads가 이 id를 참조할 수 있다.
 * 내용은 화면 확인용 짧은 예시이며 실제 강의노트에서 옮긴 것이 아니다.
 */
import type {
  Asset,
  BlockRevision,
  ContentBlock,
  Exam,
  LectureSession,
  Material,
  Quiz,
  QuizAttempt,
  QuizChoice,
  QuizFormat,
  QuizMemo,
  QuizUserState,
  Subject,
  TreeNodeRow,
} from '../../types/schema';
import { quizHash } from '../../core/hash';

export const MOCK_USER_ID = '00000000-0000-4000-8000-000000000000';

/** 종류별 고정 UUID. type: 1과목 2노드 3블록 4리비전 5문제 6시도 7시험 8그림 9수업·자료 */
export const sid = (type: number, n: number) => `00000000-0000-4000-8000-${type}${String(n).padStart(11, '0')}`;

export const SEED_SUBJECT_ID = sid(1, 1);
const T0 = '2026-10-20T09:00:00+09:00';

const subject: Subject = {
  id: SEED_SUBJECT_ID,
  ownerId: MOCK_USER_ID,
  name: '오픈소스SW입문 (샘플)',
  schedule: [
    { dayOfWeek: 2, startTime: '10:30', endTime: '11:45' },
    { dayOfWeek: 4, startTime: '10:30', endTime: '11:45' },
  ],
  createdAt: T0,
};

type UnitSeed = { label: string; summary: string; bridge: string; concept: string; media?: string[] };

const CH1 = sid(2, 1);
const S11 = sid(2, 2);
const S12 = sid(2, 3);
const CH2 = sid(2, 4);
const S21 = sid(2, 5);
const S22 = sid(2, 6);

const containers: TreeNodeRow[] = [
  { id: CH1, subjectId: SEED_SUBJECT_ID, parentId: null, position: 'a0', kind: 'chapter', label: '1장 리눅스 기초', oneLineSummary: '리눅스와 셸, 파일 다루기' },
  { id: S11, subjectId: SEED_SUBJECT_ID, parentId: CH1, position: 'a0', kind: 'section', label: '1.1 리눅스와 셸', oneLineSummary: '리눅스가 무엇이고 셸로 어떻게 다루나' },
  { id: S12, subjectId: SEED_SUBJECT_ID, parentId: CH1, position: 'a1', kind: 'section', label: '1.2 파일 다루기', oneLineSummary: '기본 명령어와 권한' },
  { id: CH2, subjectId: SEED_SUBJECT_ID, parentId: null, position: 'a1', kind: 'chapter', label: '2장 Git 기초', oneLineSummary: '버전 관리와 협업' },
  { id: S21, subjectId: SEED_SUBJECT_ID, parentId: CH2, position: 'a0', kind: 'section', label: '2.1 버전 관리', oneLineSummary: '왜 버전 관리를 하고 커밋은 무엇인가' },
  { id: S22, subjectId: SEED_SUBJECT_ID, parentId: CH2, position: 'a1', kind: 'section', label: '2.2 브랜치와 협업', oneLineSummary: '브랜치, 병합, 원격 저장소' },
];

const unitSeeds: [string, UnitSeed][] = [
  [S11, {
    label: '1.1.1 리눅스와 오픈소스',
    summary: '리눅스는 소스가 공개된 운영체제 커널',
    bridge: '오늘은 리눅스가 뭔지부터 짚고 갈게요. 리눅스는 사실 운영체제 전체가 아니라 그 심장인 커널이고, 누구나 소스를 보고 고칠 수 있게 공개돼 있어요. 이 "공개"라는 성질 덕분에 ==수많은 배포판==이 생겨났다는 점, 시험에서 자주 물어봅니다.',
    concept: '- **리눅스** = ==커널==. 운영체제 전체는 커널 + 도구 + 셸\n- **오픈소스**: 소스 공개, 수정·재배포 가능 (라이선스 조건 준수)\n- **배포판**: Ubuntu, Fedora, Debian 등 — 같은 커널, 다른 패키지 구성',
  }],
  [S11, {
    label: '1.1.2 셸과 터미널',
    summary: '셸은 명령을 해석하는 프로그램',
    bridge: '커널을 사람이 직접 만질 수는 없으니까 중간에서 말을 전해 주는 게 필요하죠. 그게 셸이에요. 터미널은 셸과 대화하는 창이고, 셸은 그 창에 친 명령을 해석해서 실행합니다. 둘을 헷갈리는 사람이 많은데, 창과 통역사를 떠올리면 됩니다.',
    concept: '- **터미널**: 입출력 창 (프로그램)\n- **셸**: 명령 해석기 — `bash`, `zsh`\n- 프롬프트 `$` = 일반 사용자, `#` = root',
  }],
  [S11, {
    label: '1.1.3 디렉터리 구조와 경로',
    summary: '/ 에서 시작하는 하나의 트리, 절대·상대 경로',
    bridge: '셸로 뭔가를 하려면 먼저 내가 어디 있는지 알아야겠죠. 리눅스의 파일은 전부 슬래시 하나, 루트에서 시작하는 큰 나무에 매달려 있어요. 그래서 루트부터 쭉 적는 절대 경로와, 지금 위치에서 출발하는 상대 경로를 구분하는 게 중요합니다.',
    concept: '| 경로 | 뜻 |\n|---|---|\n| `/` | 루트 |\n| `~` | 홈 디렉터리 |\n| `.` / `..` | 현재 / 상위 |\n\n- 절대 경로: `/home/user/a.txt`\n- 상대 경로: `../a.txt`',
  }],
  [S12, {
    label: '1.2.1 기본 명령어: ls, cd, pwd',
    summary: '목록 보기, 이동, 현재 위치',
    bridge: '경로를 알았으니 이제 직접 돌아다녀 볼 차례예요. 지금 어디 있는지는 pwd, 안에 뭐가 있는지는 ls, 다른 곳으로 가는 건 cd입니다. 이 세 개만 손에 익으면 나머지 명령어도 금방 따라와요.',
    concept: '- `pwd` 현재 위치 출력\n- `ls -l` 자세히, `ls -a` 숨김 파일 포함\n- `cd 경로`, `cd ~`, `cd -`(직전 위치)',
  }],
  [S12, {
    label: '1.2.2 파일 권한과 chmod',
    summary: 'rwx 권한과 숫자 표기',
    bridge: '여러 사람이 같은 컴퓨터를 쓰는 리눅스에서는 누가 무엇을 할 수 있는지가 정말 중요하죠. 그래서 파일마다 주인, 그룹, 나머지에게 읽기·쓰기·실행 권한을 따로 줍니다. 시험에는 ==숫자 표기 755, 644를 rwx로 바꾸는 문제==가 꼭 나와요.',
    concept: '- 순서: 소유자 / 그룹 / 기타\n- r=4, w=2, x=1 → `755` = `rwxr-xr-x`\n- `chmod 644 a.txt`, `chmod u+x run.sh`',
  }],
  [S21, {
    label: '2.1.1 버전 관리 시스템',
    summary: '변경 이력을 기록하고 되돌리는 도구',
    bridge: '이제 2장, Git으로 넘어가 볼게요. 보고서를 쓰다가 "최종", "진짜최종" 파일을 만들어 본 적 있죠? 버전 관리 시스템은 그걸 대신해서 언제 누가 무엇을 바꿨는지 기록하고, 원하면 그 시점으로 되돌려 줍니다.',
    concept: '- **VCS**: 변경 이력 기록, 되돌리기, 협업\n- 중앙집중형(SVN) vs **분산형(Git)** — Git은 모든 사용자가 전체 이력을 가짐',
  }],
  [S21, {
    label: '2.1.2 저장소·스테이징·커밋',
    summary: '작업 디렉터리 → 스테이징 → 저장소',
    bridge: '그럼 Git은 이력을 어떻게 남길까요? 파일을 고치면 먼저 작업 디렉터리에서 바뀌고, git add로 "이번에 기록할 것"을 스테이징 영역에 올린 다음, git commit으로 저장소에 한 장의 스냅샷으로 남깁니다. 이 세 칸의 흐름이 Git의 전부라고 해도 과언이 아니에요.',
    concept: '![Git의 세 영역](fig:fig_git_areas)\n\n- 작업 디렉터리 → `git add` → 스테이징 → `git commit` → 저장소\n- `git status`로 현재 상태 확인',
    media: ['fig_git_areas'],
  }],
  [S22, {
    label: '2.2.1 브랜치',
    summary: '독립된 작업 줄기',
    bridge: '커밋이 쌓이면 하나의 줄이 되는데, 새 기능을 시험해 보고 싶을 때 원래 줄을 망가뜨리면 곤란하겠죠. 그래서 줄기를 하나 더 뻗는 게 브랜치예요. 브랜치는 사실 특정 커밋을 가리키는 가벼운 이름표일 뿐이라 마음껏 만들어도 됩니다.',
    concept: '- 브랜치 = 커밋을 가리키는 포인터\n- `git switch -c feature`, `git branch`\n- `HEAD` = 지금 내가 있는 브랜치',
  }],
  [S22, {
    label: '2.2.2 병합과 충돌',
    summary: '브랜치 합치기, 같은 줄을 고치면 충돌',
    bridge: '뻗어 나간 브랜치는 결국 다시 합쳐야겠죠. 그게 merge예요. 그런데 두 브랜치가 같은 파일의 같은 줄을 서로 다르게 고쳤다면 Git이 어느 쪽을 고를지 모르니까 사람에게 물어봅니다. 그게 충돌이고, 표시된 부분을 직접 고친 뒤 다시 커밋하면 해결돼요.',
    concept: '- `git merge feature`\n- 충돌 표시: `<<<<<<<`, `=======`, `>>>>>>>`\n- 해결: 직접 수정 → `git add` → `git commit`',
  }],
  [S22, {
    label: '2.2.3 원격 저장소: push와 pull',
    summary: 'GitHub 같은 원격과 주고받기',
    bridge: '마지막으로 혼자가 아니라 같이 일하는 법이에요. 내 컴퓨터의 저장소를 GitHub 같은 원격 저장소와 연결하고, 내 커밋을 올리는 게 push, 남의 커밋을 받아오는 게 pull입니다. pull은 사실 fetch와 merge를 한 번에 하는 거라는 점도 기억해 두세요.',
    concept: '- `git remote add origin <url>`\n- `git push origin main` / `git pull`\n- `pull` = `fetch` + `merge`',
  }],
];

const units: TreeNodeRow[] = [];
const blocks: ContentBlock[] = [];
const revisions: BlockRevision[] = [];
const positionInParent = new Map<string, number>();

unitSeeds.forEach(([parentId, u], i) => {
  const n = i + 1;
  const idx = positionInParent.get(parentId) ?? 0;
  positionInParent.set(parentId, idx + 1);
  const unitId = sid(2, 100 + n);
  units.push({ id: unitId, subjectId: SEED_SUBJECT_ID, parentId, position: `a${idx}`, kind: 'unit', label: u.label, oneLineSummary: u.summary });
  (['bridge', 'concept'] as const).forEach((kind, k) => {
    const blockId = sid(3, n * 10 + k);
    const revId = sid(4, n * 10 + k);
    blocks.push({ id: blockId, nodeId: unitId, kind, position: `a${k}`, currentRevisionId: revId });
    revisions.push({
      id: revId,
      blockId,
      markdown: kind === 'bridge' ? u.bridge : u.concept,
      mediaKeys: kind === 'concept' ? (u.media ?? []) : [],
      source: 'skeleton',
      createdAt: T0,
    });
  });
});

/** unit 번호(1~10) → id */
export const seedUnitId = (n: number) => sid(2, 100 + n);

// ── v2 샘플 (schema v2): 항목(▸) 하나 = concept 블록 하나, 항목 아래 펫쌤 설명(supplement), 출처 쪽.
// 장 번호는 1 · 2 다음 3장 — 예전엔 9장이라 샘플 본문이 2장에서 9장으로 건너뛰어 보였다(2026-12-13). 자료도 3주차 '03 …'이다.
// 1 · 2장(다리 + 개념 목록, v1)과 모양이 다른 것은 두 저장 방식을 다 보여 주려고 그대로 둔다(content.test가 v1 길을 본다)
const CH3 = sid(2, 7);
const S31 = sid(2, 8);
export const SEED_V2_UNIT_ID = sid(2, 201);
const LICENSE_NOTE = sid(9, 101);
const materials: Material[] = [
  { id: LICENSE_NOTE, subjectId: SEED_SUBJECT_ID, name: '03 오픈소스 라이선스.pdf', kind: 'slides', pageCount: 30, week: 3, createdAt: T0 },
];
containers.push(
  { id: CH3, subjectId: SEED_SUBJECT_ID, parentId: null, position: 'a2', kind: 'chapter', label: '3장 오픈소스 라이선스', oneLineSummary: '라이선스 종류와 의무',
    sources: [{ materialId: LICENSE_NOTE, from: 1, through: 30 }] },
  { id: S31, subjectId: SEED_SUBJECT_ID, parentId: CH3, position: 'a0', kind: 'section', label: '3.1 라이선스 종류' },
);
units.push({ id: SEED_V2_UNIT_ID, subjectId: SEED_SUBJECT_ID, parentId: S31, position: 'a0', kind: 'unit', label: '3.1.1 퍼미시브와 카피레프트' });
type V2Seed = { md: string; group?: string; from?: number; through?: number; supp?: { md: string; style: 'explain' | 'emphasis'; date: string } };
const v2Items: V2Seed[] = [
  { group: '라이선스는 의무의 강도에 따라 둘로 나뉜다', md: '▸ **퍼미시브 라이선스**: 저작권 고지만 남기면 수정·재배포·상업 이용 자유 (MIT, BSD, Apache 2.0)', from: 7, through: 8,
    supp: { md: '쉽게 말해 "이름만 남겨 주면 마음대로 써도 돼요"라는 약속이에요. 그래서 회사 제품에도 많이 들어가요.', style: 'explain', date: '2026-11-03' } },
  { md: '▸ **카피레프트 라이선스**: 고친 코드를 배포하면 같은 라이선스로 소스를 공개해야 함 (GPL)', from: 10,
    supp: { md: 'GPL 코드를 섞어 배포하면 내 코드도 공개해야 한다는 점, 시험에 꼭 낸다고 하셨어요.', style: 'emphasis', date: '2026-11-03' } },
  { group: '특허까지 다루는 라이선스도 있다', md: '▸ **Apache 2.0**: 퍼미시브 + 특허 사용 허락을 명시', from: 12 },
];
export const seedV2ItemId = (k: number) => sid(3, 2000 + k);
v2Items.forEach((it, k) => {
  const blockId = seedV2ItemId(k);
  const revId = sid(4, 2000 + k);
  blocks.push({ id: blockId, nodeId: SEED_V2_UNIT_ID, kind: 'concept', position: `a${k}`, currentRevisionId: revId, ...(it.group ? { note: { group: it.group } } : {}) });
  revisions.push({ id: revId, blockId, markdown: it.md, mediaKeys: [], source: 'skeleton', createdAt: T0,
    ...(it.from ? { sources: [{ materialId: LICENSE_NOTE, from: it.from, through: it.through }] } : {}) });
  if (it.supp) {
    const supId = sid(3, 2100 + k);
    const supRev = sid(4, 2100 + k);
    blocks.push({ id: supId, nodeId: SEED_V2_UNIT_ID, kind: 'supplement', position: `a${k}V`, currentRevisionId: supRev,
      anchorBlockId: blockId, note: { style: it.supp.style, lectureDate: it.supp.date } });
    revisions.push({ id: supRev, blockId: supId, markdown: it.supp.md, mediaKeys: [], source: 'lecture', createdAt: T0 });
  }
});

const GIT_AREAS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="160" viewBox="0 0 600 160" font-family="sans-serif" font-size="16">
<rect x="10" y="40" width="160" height="70" rx="8" fill="#e8f0fe" stroke="#4a6cf7"/><text x="90" y="80" text-anchor="middle">작업 디렉터리</text>
<rect x="220" y="40" width="160" height="70" rx="8" fill="#fff4e5" stroke="#f59e0b"/><text x="300" y="80" text-anchor="middle">스테이징</text>
<rect x="430" y="40" width="160" height="70" rx="8" fill="#e7f8ee" stroke="#16a34a"/><text x="510" y="80" text-anchor="middle">저장소</text>
<text x="195" y="30" text-anchor="middle">git add</text><path d="M172 75h44" stroke="#333" marker-end="url(#a)"/>
<text x="405" y="30" text-anchor="middle">git commit</text><path d="M382 75h44" stroke="#333" marker-end="url(#a)"/>
<defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0l10 5-10 5z"/></marker></defs></svg>`;

const assets: Asset[] = [
  {
    id: sid(8, 1),
    subjectId: SEED_SUBJECT_ID,
    key: 'fig_git_areas',
    storagePath: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(GIT_AREAS_SVG)}`,
    caption: 'Git의 세 영역',
  },
];

const OX: QuizChoice[] = [
  { text: 'O', explanation: '' },
  { text: 'X', explanation: '' },
];

type QuizSeed = {
  unit: number;
  format: QuizFormat;
  question: string;
  choices?: QuizChoice[];
  answerIndex: number | null;
  explanation?: string;
  covered?: number[];
  accepted?: string[];
  pastExam?: string;
};

const quizSeeds: QuizSeed[] = [
  { unit: 1, format: 'ox', question: '리눅스는 커널뿐 아니라 운영체제의 모든 도구를 가리키는 이름이다.', answerIndex: 1, explanation: '리눅스는 커널이다. 도구·셸과 합친 전체를 배포판으로 부른다.' },
  { unit: 1, format: 'mc3', question: '다음 중 리눅스 배포판이 **아닌** 것은?', choices: [{ text: 'Ubuntu', explanation: '대표적인 배포판' }, { text: 'Fedora', explanation: '레드햇 계열 배포판' }, { text: 'Bash', explanation: '배포판이 아니라 셸이다' }], answerIndex: 2 },
  { unit: 2, format: 'ox', question: '터미널과 셸은 같은 프로그램을 부르는 두 이름이다.', answerIndex: 1, explanation: '터미널은 입출력 창, 셸은 명령 해석기.' },
  { unit: 2, format: 'mc3', question: '프롬프트가 `#`로 끝날 때의 의미는?', choices: [{ text: '일반 사용자', explanation: '일반 사용자는 보통 `$`' }, { text: 'root 사용자', explanation: '관리자 권한' }, { text: '주석 모드', explanation: '프롬프트와 주석은 관계없다' }], answerIndex: 1 },
  { unit: 3, format: 'mc5', question: '경로에 대한 설명으로 옳은 것은?', choices: [{ text: '`~`는 루트 디렉터리다', explanation: '`~`는 홈, 루트는 `/`' }, { text: '`..`는 현재 디렉터리다', explanation: '`..`는 상위, 현재는 `.`' }, { text: '`/home/user`는 절대 경로다', explanation: '`/`로 시작하므로 절대 경로' }, { text: '상대 경로는 항상 `/`로 시작한다', explanation: '`/`로 시작하면 절대 경로' }, { text: '리눅스는 드라이브마다 트리가 따로 있다', explanation: '루트 하나의 트리' }], answerIndex: 2 },
  { unit: 4, format: 'ox', question: '`ls -a`는 숨김 파일까지 보여 준다.', answerIndex: 0 },
  { unit: 4, format: 'short', question: '현재 작업 디렉터리의 절대 경로를 출력하는 명령은?', answerIndex: null, accepted: ['pwd'], explanation: 'print working directory' },
  { unit: 5, format: 'mc5', question: '`chmod 754 a.sh` 후의 권한은?', choices: [{ text: 'rwxr-xr--', explanation: '7=rwx, 5=r-x, 4=r--' }, { text: 'rwxr-x---', explanation: '마지막 4는 r--' }, { text: 'rwxrw-r--', explanation: '5는 r-x' }, { text: 'rw-r-xr--', explanation: '7은 rwx' }, { text: 'rwxr-xr-x', explanation: '이것은 755' }], answerIndex: 0, pastExam: '2025 중간 3번' },
  { unit: 5, format: 'ox', question: '권한 표기에서 x=1, w=2, r=4이다.', answerIndex: 0 },
  { unit: 6, format: 'ox', question: 'Git은 중앙 서버에만 전체 이력이 있는 중앙집중형 VCS다.', answerIndex: 1, explanation: 'Git은 분산형. 모든 클론이 전체 이력을 가진다.' },
  { unit: 7, format: 'mc5', question: 'Git의 기록 흐름에 대한 설명으로 옳은 것은?', choices: [{ text: '`git commit`은 작업 디렉터리를 바로 저장소에 기록한다', explanation: '스테이징된 것만 기록' }, { text: '`git add`는 원격 저장소로 올린다', explanation: '원격은 push' }, { text: '스테이징 영역은 다음 커밋에 들어갈 변경을 모은다', explanation: '맞다' }, { text: 'VCS는 협업과 무관하다', explanation: '협업이 핵심 목적 중 하나' }, { text: '분산형 VCS는 오프라인에서 커밋할 수 없다', explanation: '로컬에 저장소가 있어 가능' }], answerIndex: 2, covered: [6] },
  { unit: 7, format: 'short', question: '스테이징 영역에 파일을 올리는 명령은? (명령어만)', answerIndex: null, accepted: ['git add'] },
  { unit: 8, format: 'mc3', question: '브랜치의 실체에 가장 가까운 것은?', choices: [{ text: '저장소 전체의 복사본', explanation: '복사하지 않는다' }, { text: '특정 커밋을 가리키는 포인터', explanation: '맞다. 그래서 가볍다' }, { text: '원격 저장소의 다른 이름', explanation: '원격은 remote' }], answerIndex: 1 },
  { unit: 9, format: 'ox', question: '병합 충돌은 Git이 자동으로 해결한 뒤 알려 준다.', answerIndex: 1, explanation: '사람이 직접 고치고 커밋해야 한다.' },
  { unit: 10, format: 'mc3', question: '`git pull`과 같은 동작은?', choices: [{ text: 'fetch + merge', explanation: '맞다' }, { text: 'push + merge', explanation: 'push는 올리기' }, { text: 'clone + add', explanation: '관계없다' }], answerIndex: 0 },
];

const quizzes: Quiz[] = quizSeeds.map((q, i) => {
  const choices = q.format === 'ox' ? OX.map((c, k) => ({ ...c, explanation: k === q.answerIndex ? (q.explanation ?? '') : '' })) : (q.choices ?? []);
  const nodeId = seedUnitId(q.unit);
  return {
    id: sid(5, i + 1),
    subjectId: SEED_SUBJECT_ID,
    nodeId,
    coveredNodeIds: [nodeId, ...(q.covered ?? []).map(seedUnitId)],
    format: q.format,
    source: q.pastExam ? 'past-exam' : 'ai',
    pastExamLabel: q.pastExam,
    question: q.question,
    choices,
    answerIndex: q.answerIndex,
    acceptedAnswers: q.accepted,
    explanation: q.explanation,
    contentHash: quizHash({ question: q.question, choices, answerIndex: q.answerIndex, acceptedAnswers: q.accepted }),
    retired: false,
    createdAt: T0,
  };
});

// v2 문제: 묻는 항목(blockIds)과 선지별 다시 볼 항목(reviewBlockId)
{
  const choices: QuizChoice[] = [
    { text: 'MIT', explanation: 'MIT는 퍼미시브라 공개 의무가 없다.', reviewBlockId: seedV2ItemId(0) },
    { text: 'GPL', explanation: '' },
    { text: 'Apache 2.0', explanation: 'Apache 2.0도 퍼미시브다.', reviewBlockId: seedV2ItemId(2) },
  ];
  const question = '고친 코드를 배포할 때 소스 공개 의무가 있는 라이선스는?';
  quizzes.push({
    id: sid(5, 101), subjectId: SEED_SUBJECT_ID, nodeId: SEED_V2_UNIT_ID, coveredNodeIds: [SEED_V2_UNIT_ID], blockIds: [seedV2ItemId(1)],
    format: 'mc3', source: 'ai', question, choices, answerIndex: 1,
    contentHash: quizHash({ question, choices, answerIndex: 1 }), retired: false, createdAt: T0,
  });
}

/**
 * 2주치 풀이: 문제 1~10번을 날짜를 바꿔 풀고, 일부는 틀렸다가 다시 맞힌다. 11~15번은 미풀이.
 * 선지를 고를 때마다 한 줄이라, 한 풀이 안에서 틀리고 다시 고른 것(retry)은 같은 solveId로 한 줄 더 쌓인다.
 */
const attempts: QuizAttempt[] = [];
type SolvePlan = [quiz: number, day: number, correct: boolean, opts?: { peeked?: boolean; retry?: boolean }];
const plan: SolvePlan[] = [
  [1, 0, true], [2, 0, false, { retry: true }], [3, 1, true], [4, 2, false], [5, 2, false],
  [2, 4, true], [6, 5, true], [7, 5, true], [8, 7, false, { retry: true }], [9, 8, true],
  [4, 9, true], [10, 11, false, { retry: true }], [5, 12, true], [8, 13, false],
  [3, 10, true, { peeked: true }], // 펫쌤을 보고 맞힘 → △
  [9, 12, false, { peeked: true, retry: true }], // 보고도 틀리고 고쳐 맞힘 → X
  [9, 13, true], // 문제 옆: O X O
];
let row = 0;
const pick = (quiz: Quiz, solveId: string, at: string, correct: boolean, peeked: boolean, contentHash = quiz.contentHash) => {
  const wrongChoice = quiz.answerIndex === null ? null : (quiz.answerIndex + 1) % Math.max(quiz.choices.length, 2);
  attempts.push({
    id: sid(6, ++row),
    userId: MOCK_USER_ID,
    quizId: quiz.id,
    solveId,
    peeked,
    selectedChoice: correct ? quiz.answerIndex : wrongChoice,
    isCorrect: correct,
    at,
    contentHash,
  });
};
const atOf = (day: number, sec = 0) => new Date(Date.parse('2026-10-26T20:00:00+09:00') + day * 86_400_000 + sec * 1000).toISOString();
plan.forEach(([qn, day, correct, opts], i) => {
  const quiz = quizzes[qn - 1]!;
  const solveId = sid(6, 100 + i + 1);
  pick(quiz, solveId, atOf(day), correct, opts?.peeked ?? false);
  // 틀린 뒤 같은 풀이에서 정답을 다시 고름 — 결과는 첫 고름이라 그대로 X
  if (opts?.retry) pick(quiz, solveId, atOf(day, 20), true, true);
});
// 문제가 고쳐지기 전 버전의 기록 — 지금 문제와 contentHash가 달라 감춰진다(12번은 여전히 안 푼)
pick(quizzes[11]!, sid(6, 199), atOf(3), true, false, 'old-version');

const quizStates: QuizUserState[] = [
  { userId: MOCK_USER_ID, quizId: quizzes[7]!.id, bookmarked: true, updatedAt: '2026-11-08T20:00:00+09:00' },
];
const quizMemos: QuizMemo[] = [
  { id: sid(8, 1), userId: MOCK_USER_ID, quizId: quizzes[7]!.id, text: '5(r-x)를 rw-로 착각함. 4+1=5!', createdAt: '2026-11-08T20:00:00+09:00', updatedAt: '2026-11-08T20:00:00+09:00' },
];

const exams: Exam[] = [
  // 1.2만 범위 밖 — 개념 · 문제집 · 목차가 시험 범위만 보여 주는지 e2e가 본다
  { id: sid(7, 1), subjectId: SEED_SUBJECT_ID, name: '기말', date: '2026-12-15T10:00:00+09:00', location: '팔달관 309', examType: 'closed-book', scopeNodeIds: [S11, CH2, CH3] },
];

const lectures: LectureSession[] = [
  {
    id: sid(9, 1),
    subjectId: SEED_SUBJECT_ID,
    date: '2026-11-05',
    liveScratchpad: '- merge 충돌 시험에 나온다고 함!!\n- rebase는 이번 범위 아님',
    transcriptText: '(샘플) 자 오늘은 브랜치를 합치는 법을 볼 건데요, 충돌이 났을 때 표시가 어떻게 생기는지 이건 시험에 꼭 냅니다...',
    createdAt: '2026-11-05T12:00:00+09:00',
  },
];

const DAY_MS = 86_400_000;
/**
 * 풀이 기록을 하루 단위로 통째 옮겨, 마지막 풀이가 `to`보다 한 시간 넘게 앞선 가장 늦은 같은 시각에 오게 한다(날 간격 그대로).
 * 로그인 전 둘러보기용: 고정 날짜(10~11월) 그대로면 홈 '최근 7일' 막대가 늘 비었다 (2026-12-13)
 */
function moveAttemptsNear(rows: QuizAttempt[], to: Date) {
  const last = Math.max(...rows.map((a) => Date.parse(a.at)));
  const days = Math.floor((to.getTime() - 3_600_000 - last) / DAY_MS);
  for (const a of rows) a.at = new Date(Date.parse(a.at) + days * DAY_MS).toISOString();
}

/** recentTo가 있으면 풀이 기록 날짜를 그때 가까이로 옮긴다(로그인 전 둘러보기). 테스트 · 개발용 목업은 고정 날짜 그대로 */
export function createSeed(opts: { recentTo?: Date } = {}) {
  const seed = structuredClone({
    subjects: [subject],
    exams,
    nodes: [...containers, ...units],
    blocks,
    revisions,
    assets,
    materials,
    quizzes,
    attempts,
    quizStates,
    quizMemos,
    lectures,
  });
  if (opts.recentTo && seed.attempts.length) moveAttemptsNear(seed.attempts, opts.recentTo);
  return seed;
}

/**
 * ① 원본 넣기 — 파일마다 판정한다. 사람은 칸에 넣기만 하고, 사이트가 할 일을 정한다(🪄 v2, DECISIONS 2026-11-15).
 *   ready   글자가 있어 바로 쓴다 (글자 PDF·md·txt)
 *   process ② 가공 zip으로 ChatGPT가 읽는다 (스캔 PDF·사진)
 *   lecture 수업 기록(그날 전사본)으로 넣는다 (수업전사본 칸의 txt)
 *   todo    사람이 다른 앱에서 바꿔 와야 한다 — 바로 갈 곳 링크와 함께 (PPT·노션·녹음·한글·워드)
 *   unzip   zip(노션 내보내기 등)은 풀어서 안의 파일을 하나씩 다시 판정한다
 */
import type { MaterialKind } from '../../../types/schema';

export type Bin = MaterialKind | 'lecture';

/** 넣는 칸 순서: 뼈대가 되는 교재·강의노트 → 수업 전사본 → 기출·기타 */
export const BINS: { bin: Bin; icon: string; label: string; hint: string }[] = [
  { bin: 'textbook', icon: '📘', label: '교재', hint: '스캔본도 돼요' },
  { bin: 'slides', icon: '📄', label: '강의노트', hint: '슬라이드 PDF·노션 필기' },
  { bin: 'lecture', icon: '🎙', label: '수업 전사본', hint: '녹음을 글로 바꾼 txt' },
  { bin: 'past-exam', icon: '📝', label: '기출', hint: '기출·장끝 문제·퀴즈 사진' },
  { bin: 'other', icon: '📎', label: '기타', hint: '보충 자료' },
];

export type TodoCard = { title: string; steps: string[]; links: { label: string; href: string }[] };
export type Verdict =
  | { kind: 'ready' | 'process' | 'unzip' }
  | { kind: 'lecture'; date: string | null }
  | { kind: 'todo'; card: TodoCard };

const ext = (name: string) => name.split('.').pop()?.toLowerCase() ?? '';
export const IMAGE = /^(png|jpe?g|webp|gif|heic)$/;
const AUDIO = /^(m4a|mp3|wav|aac|ogg|flac|wma|mp4|mov|webm|mkv|avi)$/;

/** 녹음 → 전사 안내 (클로바노트 무료: 개인 월 300분, 동의하면 600분. 무료 ChatGPT는 음성 파일을 못 올린다) */
export const RECORDING_CARD: TodoCard = {
  title: '녹음·녹화는 글(txt)로 바꿔서 넣어 주세요',
  steps: [
    '클로바노트에 로그인해 녹음 파일을 올려요 (개인 무료는 한 달 300분, 음성 기록 활용에 동의하면 600분).',
    '전사가 끝나면 노트 → 다운로드 → 텍스트(.txt)로 내려받아요.',
    '파일 이름에 수업 날짜를 넣어요. 예: 생명1029목.txt (1029 = 10월 29일).',
    '다른 앱(녹음 앱·위스퍼 등)이 만든 txt도 돼요. 무료 ChatGPT는 음성 파일을 올릴 수 없어요.',
    '받은 txt를 🎙 수업 전사본 칸에 넣어요.',
  ],
  links: [{ label: '클로바노트 열기', href: 'https://clovanote.naver.com/' }],
};

const PPT_CARD: TodoCard = {
  title: 'PPT는 PDF로 내보내서 넣어 주세요',
  steps: [
    'PowerPoint: 파일 → 내보내기 → PDF/XPS 문서 만들기 → 게시.',
    'PowerPoint가 없으면 Google 프레젠테이션에 올려 열고 파일 → 다운로드 → PDF 문서.',
    '받은 PDF를 같은 칸에 넣어요.',
  ],
  links: [{ label: 'Google 프레젠테이션 열기', href: 'https://docs.google.com/presentation/' }],
};

const NOTION_CARD: TodoCard = {
  title: '노션 페이지는 내보내서 넣어 주세요',
  steps: [
    '노션 페이지 오른쪽 위 ··· → 내보내기 → 형식 "Markdown & CSV" → 내보내기.',
    '내려받은 zip을 그대로 이 칸에 넣으면 사이트가 풀어서 md만 써요. (PDF로 내보내도 돼요)',
  ],
  links: [{ label: '노션 내보내기 도움말', href: 'https://www.notion.com/ko/help/export-your-content' }],
};

const DOC_CARD = (app: string): TodoCard => ({
  title: `${app} 문서는 PDF로 저장해서 넣어 주세요`,
  steps: [app === '한글' ? '한글: 파일 → PDF로 저장하기.' : 'Word: 파일 → 다른 이름으로 저장 → 파일 형식 PDF.', '받은 PDF를 같은 칸에 넣어요.'],
  links: [],
});

const UNKNOWN_CARD = (e: string): TodoCard => ({
  title: `.${e} 파일은 읽지 못해요`,
  steps: ['PDF·md·txt·사진(png·jpg)으로 바꿔서 넣어 주세요.'],
  links: [],
});

/**
 * 파일 하나 판정. sparse = PDF에서 글자를 거의 못 뽑았나(스캔본) — 글자를 뽑은 뒤에야 알아서 PDF만 받는다.
 * 수업전사본 칸의 txt는 수업 기록, 다른 칸의 txt·md는 자료.
 */
export function judge(name: string, bin: Bin, sparse?: boolean): Verdict {
  const e = ext(name);
  if (AUDIO.test(e)) return { kind: 'todo', card: RECORDING_CARD };
  if (bin === 'lecture') {
    if (e === 'txt' || e === 'md') return { kind: 'lecture', date: lectureDate(name) };
    return { kind: 'todo', card: { ...RECORDING_CARD, title: '수업 전사본 칸에는 녹음을 글로 바꾼 txt를 넣어요' } };
  }
  if (e === 'zip') return { kind: 'unzip' };
  if (e === 'pdf') return { kind: sparse ? 'process' : 'ready' };
  if (e === 'md' || e === 'txt' || e === 'markdown') return { kind: 'ready' };
  if (IMAGE.test(e)) return { kind: 'process' };
  if (e === 'ppt' || e === 'pptx' || e === 'key') return { kind: 'todo', card: PPT_CARD };
  if (e === 'html' || e === 'htm') return { kind: 'todo', card: NOTION_CARD };
  if (e === 'hwp' || e === 'hwpx') return { kind: 'todo', card: DOC_CARD('한글') };
  if (e === 'doc' || e === 'docx') return { kind: 'todo', card: DOC_CARD('Word') };
  return { kind: 'todo', card: UNKNOWN_CARD(e) };
}

/** 노션 내보내기처럼 zip 안의 파일 중 쓸 것 (그림은 노트 안 그림이라 뺀다 — 사진 자료는 칸에 직접 넣는다) */
export const usefulInZip = (name: string) => /\.(md|txt|pdf)$/i.test(name) && !name.includes('__MACOSX');

/**
 * 전사본 파일 이름의 수업 날짜: MMDD(요일) 규칙(생명1029목.txt) → 2026-10-29처럼, 연도는 학기 연도.
 * 날짜를 못 찾으면 null — 화면이 사람에게 날짜를 고르게 한다
 */
export function lectureDate(name: string, year = new Date().getFullYear()): string | null {
  const stem = name.replace(/\.[^.]+$/, '');
  const p2 = (n: string | number) => String(n).padStart(2, '0');
  let m = /(20\d{2})[-._년 ]?\s*(\d{1,2})[-._월 ]\s*(\d{1,2})/.exec(stem);
  if (m) return valid(`${m[1]}-${p2(m[2]!)}-${p2(m[3]!)}`);
  m = /(\d{1,2})월\s*(\d{1,2})일/.exec(stem);
  if (m) return valid(`${year}-${p2(m[1]!)}-${p2(m[2]!)}`);
  m = /(?:^|\D)(0[1-9]|1[0-2])([0-3]\d)(?:[월화수목금토일]|\D|$)/.exec(stem);
  if (m) return valid(`${year}-${m[1]}-${m[2]}`);
  return null;
}
const valid = (d: string) => (Number.isNaN(Date.parse(`${d}T00:00:00Z`)) || new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) !== d ? null : d);

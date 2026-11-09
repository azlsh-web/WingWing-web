/**
 * 붙여넣은 AI 응답 → 페이로드.
 * [L0 임시 구현] 모양만 대략 검사한다. D1이 zod(validate.ts) 기반으로 바꾼다. 시그니처는 유지.
 */
import { PROTOCOL } from '../types/schema';
import type { AIMappingPayload, ParseResult, PromptRequest } from '../types/schema';

/** ```json 펜스, 앞뒤 잡담을 걷어내고 첫 번째 완결된 { ... }를 꺼낸다. */
export function extractJson(text: string): string | null {
  const start = text.indexOf('{');
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

/** 끝 쉼표(`[1, 2,]`)처럼 AI가 자주 내는 사소한 오류를 고친다. */
function relax(json: string): string {
  return json.replace(/,\s*([}\]])/g, '$1');
}

type Err = { path: string; message: string };

function summarize(p: AIMappingPayload): string {
  switch (p.action) {
    case 'UPSERT_SKELETON':
      return `새 목차 ${p.addNodes.length}개, Box ${p.boxes.length}개, 그림 ${p.figures?.length ?? 0}개`;
    case 'UPGRADE_FROM_LECTURE':
      return `업그레이드할 Box ${p.boxes.length}개`;
    case 'APPEND_QUIZZES':
      return `새 문제 ${p.items.reduce((n, it) => n + it.quizzes.length, 0)}개`;
  }
}

export function parsePayload(text: string, pending: PromptRequest | null): ParseResult {
  const raw = extractJson(text);
  if (!raw) return { ok: false, errors: [{ path: '', message: 'JSON을 찾지 못했습니다. AI 답변 전체를 복사해 붙여넣어 주세요.' }] };

  let data: unknown;
  try {
    data = JSON.parse(relax(raw));
  } catch (e) {
    return { ok: false, errors: [{ path: '', message: `JSON 형식이 깨져 있습니다: ${(e as Error).message}` }] };
  }
  if (typeof data !== 'object' || data === null) {
    return { ok: false, errors: [{ path: '', message: '최상위가 객체({ ... })가 아닙니다.' }] };
  }
  const obj = data as Record<string, unknown>;
  const errors: Err[] = [];

  if (obj.protocol !== PROTOCOL) errors.push({ path: 'protocol', message: `"${PROTOCOL}"이어야 합니다.` });
  if (!pending) {
    errors.push({ path: 'requestId', message: '대기 중인 요청이 없습니다. 버튼을 눌러 프롬프트를 다시 복사해 주세요.' });
  } else {
    if (obj.requestId !== pending.requestId) {
      errors.push({ path: 'requestId', message: '다른 요청의 답변입니다. 이 화면에서 복사한 프롬프트의 답을 붙여넣어 주세요.' });
    }
    if (obj.action !== pending.action) {
      errors.push({ path: 'action', message: `이 버튼은 ${pending.action} 요청입니다. 받은 답은 ${String(obj.action)}입니다.` });
    }
  }

  const needArray = (key: string) => {
    if (!Array.isArray(obj[key])) errors.push({ path: key, message: '목록([ ... ])이어야 합니다.' });
  };
  switch (obj.action) {
    case 'UPSERT_SKELETON':
      needArray('addNodes');
      needArray('boxes');
      break;
    case 'UPGRADE_FROM_LECTURE':
      needArray('boxes');
      if (typeof obj.lectureSessionId !== 'string') errors.push({ path: 'lectureSessionId', message: '문자열이어야 합니다.' });
      break;
    case 'APPEND_QUIZZES':
      needArray('items');
      break;
    default:
      errors.push({ path: 'action', message: '알 수 없는 action입니다.' });
  }

  if (errors.length > 0) return { ok: false, errors };
  const payload = obj as unknown as AIMappingPayload;
  return { ok: true, payload, summary: summarize(payload) };
}

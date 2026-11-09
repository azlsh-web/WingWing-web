/**
 * 붙여넣은 AI 응답 → 페이로드.
 * 순서: JSON 꺼내기(펜스·잡담 걷기) → 사소한 문법 오류 고치기 → 봉투(protocol·requestId·action) 대조 → zod 검증.
 * 봉투가 틀리면 본문은 보지 않는다 — 다른 요청의 답을 고치라고 안내하면 사용자가 헛수고를 한다.
 */
import { PROTOCOL } from '../types/schema';
import type { AIMappingPayload, ParseResult, PromptRequest, QuizFormat } from '../types/schema';
import { QUIZ_FORMAT_LABEL } from '../types/schema';
import { PAYLOAD_SCHEMAS, toValidationErrors, type ValidationError } from './validate';

/** 문자열 밖에서 균형 잡힌 `{ ... }`의 끝 위치. 끝나지 않으면 -1. */
function balancedEnd(text: string, start: number): number {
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
      if (depth === 0) return i;
    }
  }
  return -1;
}

/** 균형 잡힌 객체 후보를 앞에서부터. 잡담 속 `{이름}` 같은 조각도 후보가 되므로 고르는 건 호출하는 쪽이다. */
function objectCandidates(text: string): string[] {
  const out: string[] = [];
  let from = 0;
  while (from < text.length) {
    const start = text.indexOf('{', from);
    if (start < 0) break;
    const end = balancedEnd(text, start);
    if (end < 0) break;
    out.push(text.slice(start, end + 1));
    from = end + 1;
  }
  return out;
}

/**
 * ```json 펜스, 앞뒤 잡담을 걷어내고 페이로드로 보이는 `{ ... }`를 꺼낸다.
 * 펜스 안을 먼저 보고, 후보가 여럿이면 "protocol"/"action"이 들어 있는 것을 고른다.
 */
export function extractJson(text: string): string | null {
  const cleaned = text.replace(/^\uFEFF/, '').replace(/[\u200B-\u200D\u2060]/g, '');
  const fenced = [...cleaned.matchAll(/```[a-zA-Z]*\s*\n([\s\S]*?)```/g)].map((m) => m[1] ?? '');
  for (const source of [...fenced, cleaned]) {
    const candidates = objectCandidates(source);
    const best = candidates.find((c) => /"(protocol|action)"\s*:/.test(c));
    if (best) return best;
    if (candidates.length > 0 && source !== cleaned) return candidates[0]!;
  }
  return objectCandidates(cleaned)[0] ?? null;
}

/**
 * AI가 자주 내는 사소한 문법 오류를 문자열 밖에서만 고친다:
 * 끝 쉼표(`[1, 2,]`), `//`·`/* *\/` 주석, 문자열 안의 날것 줄바꿈·탭.
 */
export function relaxJson(json: string): string {
  let out = '';
  let inString = false;
  let escaped = false;
  for (let i = 0; i < json.length; i++) {
    const ch = json[i]!;
    if (inString) {
      if (escaped) {
        escaped = false;
        out += ch;
      } else if (ch === '\\') {
        escaped = true;
        out += ch;
      } else if (ch === '"') {
        inString = false;
        out += ch;
      } else if (ch === '\n') out += '\\n';
      else if (ch === '\r') continue;
      else if (ch === '\t') out += '\\t';
      else out += ch;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
    } else if (ch === '/' && json[i + 1] === '/') {
      while (i < json.length && json[i] !== '\n') i++;
      out += '\n';
    } else if (ch === '/' && json[i + 1] === '*') {
      const end = json.indexOf('*/', i + 2);
      i = end < 0 ? json.length : end + 1;
    } else if (ch === ',') {
      let j = i + 1;
      while (j < json.length && /\s/.test(json[j]!)) j++;
      if (json[j] !== '}' && json[j] !== ']') out += ch;
    } else out += ch;
  }
  return out;
}

/**
 * JSON 문법이 처음 깨지는 위치(글자 offset). V8의 JSON.parse 오류는 위치를 줄 때도 있고 안 줄 때도 있어서 직접 찾는다.
 * 검증용 최소 스캐너라 값은 만들지 않는다.
 */
export function jsonErrorOffset(json: string): number | null {
  let i = 0;
  const ws = () => {
    while (i < json.length && /\s/.test(json[i]!)) i++;
  };
  const fail = (): never => {
    throw i;
  };
  const string = () => {
    if (json[i] !== '"') fail();
    i++;
    while (i < json.length && json[i] !== '"') {
      if (json[i] === '\\') i++;
      else if (json.charCodeAt(i) < 0x20) fail();
      i++;
    }
    if (i >= json.length) fail();
    i++;
  };
  const value = (): void => {
    ws();
    const ch = json[i];
    if (ch === '{') {
      i++;
      ws();
      if (json[i] === '}') return void i++;
      for (;;) {
        ws();
        string();
        ws();
        if (json[i] !== ':') fail();
        i++;
        value();
        ws();
        if (json[i] === ',') i++;
        else if (json[i] === '}') return void i++;
        else fail();
      }
    }
    if (ch === '[') {
      i++;
      ws();
      if (json[i] === ']') return void i++;
      for (;;) {
        value();
        ws();
        if (json[i] === ',') i++;
        else if (json[i] === ']') return void i++;
        else fail();
      }
    }
    if (ch === '"') return string();
    const literal = /-?\d+(\.\d+)?([eE][+-]?\d+)?|true|false|null/y;
    literal.lastIndex = i;
    const lit = literal.exec(json);
    if (!lit) return fail();
    i += lit[0].length;
  };
  try {
    value();
    ws();
    return i < json.length ? i : null;
  } catch (at) {
    return typeof at === 'number' ? at : null;
  }
}

function jsonErrorMessage(json: string): string {
  const at = jsonErrorOffset(json);
  let where = '';
  if (at !== null) {
    const before = json.slice(0, at);
    const line = before.split('\n').length;
    const col = at - before.lastIndexOf('\n');
    const near = json.slice(Math.max(0, at - 15), at + 15).replace(/\s+/g, ' ').trim();
    where = ` (${line}번째 줄 ${col}번째 글자 근처: \`${near}\`)`;
  }
  return `JSON 형식이 깨져 있습니다${where}. AI에게 "올바른 JSON 하나로 다시 출력해 줘"라고 요청해 주세요.`;
}

const ACTION_LABEL: Record<AIMappingPayload['action'], string> = {
  UPSERT_SKELETON: '뼈대 만들기',
  UPGRADE_FROM_LECTURE: '수업 반영',
  APPEND_QUIZZES: '문제 생성',
};

export function summarizePayload(p: AIMappingPayload): string {
  switch (p.action) {
    case 'UPSERT_SKELETON': {
      const units = p.addNodes.filter((n) => n.kind === 'unit').length;
      const parts = [`새 목차 ${p.addNodes.length}개(단원 ${units}개)`, `Box ${p.boxes.length}개`, `그림 ${p.figures?.length ?? 0}개`];
      if (p.updateSummaries?.length) parts.push(`요약 수정 ${p.updateSummaries.length}개`);
      return parts.join(', ');
    }
    case 'UPGRADE_FROM_LECTURE':
      return `업그레이드할 Box ${p.boxes.length}개`;
    case 'APPEND_QUIZZES': {
      const count = new Map<QuizFormat, number>();
      for (const it of p.items) for (const q of it.quizzes) count.set(q.format, (count.get(q.format) ?? 0) + 1);
      const total = [...count.values()].reduce((a, b) => a + b, 0);
      const detail = [...count].map(([f, n]) => `${QUIZ_FORMAT_LABEL[f]} ${n}`).join(', ');
      return detail ? `새 문제 ${total}개 (${detail})` : '새 문제 0개';
    }
  }
}

const fail = (errors: ValidationError[]): ParseResult => ({ ok: false, errors });

export function parsePayload(text: string, pending: PromptRequest | null): ParseResult {
  if (!text.trim()) return fail([{ path: '', message: '붙여넣은 내용이 없습니다.' }]);
  const raw = extractJson(text);
  if (!raw) {
    const truncated = text.includes('{');
    return fail([
      {
        path: '',
        message: truncated
          ? 'JSON이 중간에 끊겼습니다. AI 답변이 잘렸다면 "이어서 출력해 줘"로 나머지를 받은 뒤 전체를 붙여넣어 주세요.'
          : 'JSON을 찾지 못했습니다. AI 답변 전체를 복사해 붙여넣어 주세요.',
      },
    ]);
  }

  let data: unknown;
  const relaxed = relaxJson(raw);
  try {
    data = JSON.parse(relaxed);
  } catch {
    return fail([{ path: '', message: jsonErrorMessage(relaxed) }]);
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return fail([{ path: '', message: '최상위가 객체({ ... })가 아닙니다.' }]);
  }
  const obj = data as Record<string, unknown>;

  // 봉투 대조
  const envelope: ValidationError[] = [];
  if (obj.protocol !== PROTOCOL) envelope.push({ path: 'protocol', message: `"${PROTOCOL}"이어야 합니다 (받은 것: ${JSON.stringify(obj.protocol)}).` });
  if (!pending) {
    envelope.push({ path: 'requestId', message: '대기 중인 요청이 없습니다. 버튼을 눌러 프롬프트를 다시 복사해 주세요.' });
    return fail(envelope);
  }
  const requestId = typeof obj.requestId === 'string' ? obj.requestId.trim() : obj.requestId;
  if (requestId !== pending.requestId) {
    envelope.push({
      path: 'requestId',
      message:
        requestId === undefined
          ? 'requestId가 없습니다. 프롬프트에 적힌 requestId를 그대로 넣어 달라고 AI에 요청해 주세요.'
          : '다른 요청의 답변입니다. 이 화면에서 방금 복사한 프롬프트의 답을 붙여넣어 주세요.',
    });
  }
  if (obj.action !== pending.action) {
    const got = typeof obj.action === 'string' && obj.action in ACTION_LABEL ? ACTION_LABEL[obj.action as AIMappingPayload['action']] : String(obj.action);
    envelope.push({ path: 'action', message: `이 버튼은 '${ACTION_LABEL[pending.action]}' 요청인데, 받은 답은 '${got}'입니다.` });
  }
  if (envelope.length > 0) return fail(envelope);

  const result = PAYLOAD_SCHEMAS[pending.action].safeParse({ ...obj, requestId });
  if (!result.success) return fail(toValidationErrors(result.error));
  const payload = result.data as AIMappingPayload;

  if (payload.action === 'UPGRADE_FROM_LECTURE' && pending.lectureSessionId && payload.lectureSessionId !== pending.lectureSessionId) {
    return fail([{ path: 'lectureSessionId', message: '요청한 수업 기록과 다른 수업의 답변입니다.' }]);
  }
  return { ok: true, payload, summary: summarizePayload(payload) };
}

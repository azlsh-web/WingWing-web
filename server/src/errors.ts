import type { ErrorRequestHandler } from 'express';

/** 화면에 그대로 보여 줄 수 있는 오류. status = HTTP 상태 */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Supabase(PostgREST) 오류 → HttpError. RPC가 정한 errcode를 HTTP 상태로 옮긴다 */
export function fromDbError(error: { code?: string; message: string }, what: string): HttpError {
  switch (error.code) {
    case '42501':
      return new HttpError(403, 'forbidden', error.message || '권한이 없습니다.');
    case 'P0002':
    case 'PGRST116':
      return new HttpError(404, 'not_found', `${what}: 찾지 못했습니다.`);
    case '22023':
    case '23514':
    case '22P02':
      return new HttpError(400, 'bad_request', `${what}: ${error.message}`);
    case '23503':
      return new HttpError(400, 'bad_request', `${what}: 연결된 항목이 없습니다.`);
    default:
      return new HttpError(500, 'db_error', `${what}: ${error.message}`);
  }
}

export const errorHandler: ErrorRequestHandler = (err: unknown, _req, res, next) => {
  void next;
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message } });
    return;
  }
  // express.json()이 깨진 JSON을 받으면
  if (typeof err === 'object' && err !== null && 'type' in err && (err as { type: string }).type === 'entity.parse.failed') {
    res.status(400).json({ error: { code: 'bad_request', message: '요청 본문이 올바른 JSON이 아닙니다.' } });
    return;
  }
  console.error(err);
  res.status(500).json({ error: { code: 'server_error', message: '서버 오류가 났습니다. 잠시 뒤 다시 해 주세요.' } });
};

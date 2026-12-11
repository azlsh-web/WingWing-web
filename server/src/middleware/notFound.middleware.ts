import type { RequestHandler } from "express";
import HttpError from "../utils/httpError";

// 없는 경로도 공용 오류 처리기(error.middleware)를 거친다 — 오류 응답 틀을 하나로 (6주차 "에러 포맷 한 곳")
const notFound: RequestHandler = (_req, _res, next) => {
  next(new HttpError(404, "Resource not found"));
};

export default notFound;

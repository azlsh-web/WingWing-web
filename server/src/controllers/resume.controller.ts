import asyncHandler from "../utils/asyncHandler";
import * as resume from "../services/resume.service";

// ▶ 이어서 — 내 것만 (서비스가 req.auth.id로 거른다)
export const list = asyncHandler(async (req, res) => {
  res.json({ data: await resume.listResume(req.params.id, req.auth!) });
});
export const save = asyncHandler(async (req, res) => {
  res.json({ data: await resume.saveResume(req.params.id, req.params.format, req.body, req.auth!) });
});

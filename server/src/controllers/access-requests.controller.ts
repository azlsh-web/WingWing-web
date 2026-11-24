import { clearAuthCache } from "../middleware/auth-cache";
import asyncHandler from "../utils/asyncHandler";
import * as service from "../services/access-requests.service";
export const list = asyncHandler(async (req, res) => {
  res.json({ data: await service.listAccessRequests(req.query.status) });
});
export const mine = asyncHandler(async (req, res) => {
  res.json({ data: await service.listMyAccessRequests(req.auth!) });
});
export const get = asyncHandler(async (req, res) => {
  res.json({ data: await service.getAccessRequestById(req.params.id) });
});
export const create = asyncHandler(async (req, res) => {
  const data = await service.createAccessRequest(req.body, req.auth!);
  clearAuthCache(); // 자동 승인(AUTO_APPROVE_EMAILS)이면 만들기 권한이 방금 생겼다
  res.status(201).json({ data });
});
export const reject = asyncHandler(async (req, res) => {
  res.json({ data: await service.rejectAccessRequest(req.params.id, req.body, req.auth!) });
});
export const approve = asyncHandler(async (req, res) => {
  const data = await service.approveAccessRequest(req.params.id, req.auth!);
  clearAuthCache(); // 승인된 친구가 다시 로그인하지 않아도 바로 보이게
  res.json({ data });
});
export const remove = asyncHandler(async (req, res) => {
  await service.deleteAccessRequest(req.params.id);
  res.status(204).send();
});

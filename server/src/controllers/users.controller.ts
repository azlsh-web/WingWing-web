import { clearAuthCache } from "../middleware/auth-cache";
import asyncHandler from "../utils/asyncHandler";
import * as service from "../services/users.service";
import * as presence from "../services/presence.service";
export const profile = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { user: req.auth } });
});
export const updateProfile = asyncHandler(async (req, res) => {
  const user = await service.updateProfile(req.auth!.id, req.body);
  clearAuthCache(); // 기억해 둔 닉네임·보기 설정이 옛 값으로 남지 않게
  res.json({ success: true, data: { user } });
});
export const list = asyncHandler(async (_req, res) => {
  res.json({ success: true, data: { users: await service.getAllUsers() } });
});
export const changeType = asyncHandler(async (req, res) => {
  const user = await service.changeUserType(req.params.userId, req.body);
  clearAuthCache(); // 관리자 지정·해제는 바로 반영
  res.json({ success: true, data: { user } });
});
export const deactivate = asyncHandler(async (req, res) => {
  await service.deactivateAccount(req.auth!.id);
  clearAuthCache();
  res.json({ success: true, message: "계정을 비활성화했습니다." });
});
export const listInvites = asyncHandler(async (_req, res) => {
  res.json({ success: true, data: { invites: await service.listInvites() } });
});
export const addInvites = asyncHandler(async (req, res) => {
  const invites = await service.addInvites(req.body, req.auth!.id);
  clearAuthCache(); // 이미 가입한 사람은 방금 만들기 권한이 생겼다
  res.json({ success: true, data: { invites } });
});
export const removeInvite = asyncHandler(async (req, res) => {
  await service.removeInvite(req.params.email);
  res.json({ success: true, message: "명단에서 뺐습니다." });
});

// 접속 상태 (화면이 1분마다·보는 곳이 바뀔 때)
export const touch = asyncHandler(async (req, res) => {
  await presence.touch(req.body, req.auth!);
  res.status(204).send();
});
// 접속 현황: 지금 접속 중인 사람 (닉네임 · 과목 · 단원)
export const online = asyncHandler(async (req, res) => {
  res.json({ data: await presence.online(req.auth!) });
});

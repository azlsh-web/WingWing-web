import asyncHandler from "../utils/asyncHandler";
import * as service from "../services/users.service";
import * as presence from "../services/presence.service";
export const profile = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { user: req.auth } });
});
export const updateProfile = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    data: { user: await service.updateProfile(req.auth!.id, req.body) },
  });
});
export const list = asyncHandler(async (_req, res) => {
  res.json({ success: true, data: { users: await service.getAllUsers() } });
});
export const changeType = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    data: { user: await service.changeUserType(req.params.userId, req.body) },
  });
});
export const deactivate = asyncHandler(async (req, res) => {
  await service.deactivateAccount(req.auth!.id);
  res.json({ success: true, message: "계정을 비활성화했습니다." });
});
export const listInvites = asyncHandler(async (_req, res) => {
  res.json({ success: true, data: { invites: await service.listInvites() } });
});
export const addInvites = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { invites: await service.addInvites(req.body, req.auth!.id) } });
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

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
  res.status(201).json({ data: await service.createAccessRequest(req.body, req.auth!) });
});
export const reject = asyncHandler(async (req, res) => {
  res.json({ data: await service.rejectAccessRequest(req.params.id, req.body, req.auth!) });
});
export const approve = asyncHandler(async (req, res) => {
  res.json({ data: await service.approveAccessRequest(req.params.id, req.auth!) });
});
export const remove = asyncHandler(async (req, res) => {
  await service.deleteAccessRequest(req.params.id);
  res.status(204).send();
});

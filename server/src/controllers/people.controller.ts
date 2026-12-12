import asyncHandler from "../utils/asyncHandler";
import * as people from "../services/people.service";

// 과목 안: 함께 만드는 사람 (2026-12-12 역할 층)
export const listSubjectMembers = asyncHandler(async (req, res) => {
  res.json({ data: await people.listSubjectMembers(req.params.id, req.auth!) });
});
export const addSubjectMember = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await people.addSubjectMember(req.params.id, req.body, req.auth!) });
});
export const removeSubjectMember = asyncHandler(async (req, res) => {
  await people.removeSubjectMember(req.params.id, req.params.userId, req.auth!);
  res.status(204).send();
});
export const setSubjectGroup = asyncHandler(async (req, res) => {
  res.json({ data: await people.setSubjectGroup(req.params.id, req.body, req.auth!) });
});

// 과목 위: 자유 그룹
export const listGroups = asyncHandler(async (req, res) => {
  res.json({ data: await people.listGroups(req.auth!) });
});
export const createGroup = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await people.createGroup(req.body, req.auth!) });
});
export const deleteGroup = asyncHandler(async (req, res) => {
  await people.deleteGroup(req.params.id, req.auth!);
  res.status(204).send();
});
export const addGroupMember = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await people.addGroupMember(req.params.id, req.body, req.auth!) });
});
export const removeGroupMember = asyncHandler(async (req, res) => {
  await people.removeGroupMember(req.params.id, req.params.userId, req.auth!);
  res.status(204).send();
});
export const removeGroupSubject = asyncHandler(async (req, res) => {
  await people.removeGroupSubject(req.params.id, req.params.subjectId, req.auth!);
  res.status(204).send();
});

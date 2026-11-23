import { Router } from "express";
import { isAuthenticated, requireAdmin } from "../middleware/auth.middleware";
import * as controller from "../controllers/access-requests.controller";
import { limits } from "../middleware/security.middleware";
// 실습의 submissions.routes와 같은 구조: 로그인한 사람은 신청, 관리자는 목록·승인·거절·삭제
const router = Router();
router.use(isAuthenticated);
router.post("/", limits.request, controller.create);
router.get("/mine", controller.mine);
router.use(requireAdmin);
router.get("/", controller.list);
router.get("/:id", controller.get);
router.post("/:id/approve", controller.approve);
router.put("/:id", controller.reject);
router.delete("/:id", controller.remove);
export default router;

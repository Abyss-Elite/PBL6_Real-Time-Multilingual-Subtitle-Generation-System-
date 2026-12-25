import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { translationRoomController } from "./translation-room.provides";

const router = Router();

router.post("/", authenticate, translationRoomController.create);
router.post("/join", authenticate, translationRoomController.join);
router.get("/join/:roomCode", authenticate, translationRoomController.joinInfo);
router.get("/history", authenticate, translationRoomController.listHistory);
router.get("/:id", authenticate, translationRoomController.getById);
router.patch("/:id/language", authenticate, translationRoomController.selectLanguage);
router.patch("/:id/start", authenticate, translationRoomController.start);
router.patch("/:id/end", authenticate, translationRoomController.end);
router.post("/:id/leave", authenticate, translationRoomController.leave);
router.get("/:id/history", authenticate, translationRoomController.history);
router.get("/:id/events", authenticate, translationRoomController.events);

export default router;

import { Router } from "express";
import { subtitleSessionController } from "./subtitle-session.provides";
import { authenticate } from "../../middleware/auth.middleware";

const router = Router();

router.post("/", authenticate, subtitleSessionController.create);
router.get("/:id", authenticate, subtitleSessionController.getById);
router.patch("/:id/start", authenticate, subtitleSessionController.start);
router.patch("/:id/stop", authenticate, subtitleSessionController.stop);
router.get("/:id/segments", authenticate, subtitleSessionController.getSegments);
router.get("/:id/events", authenticate, subtitleSessionController.events);

export default router;
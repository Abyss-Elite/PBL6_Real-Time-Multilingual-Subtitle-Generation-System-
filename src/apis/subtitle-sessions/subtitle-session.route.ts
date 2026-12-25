import { Router } from "express";
import { subtitleSessionController } from "./subtitle-session.provides";
import { authenticateOptional } from "../../middleware/auth.middleware";

const router = Router();

router.post("/", authenticateOptional, subtitleSessionController.create);
router.get("/:id", authenticateOptional, subtitleSessionController.getById);
router.patch("/:id/start", authenticateOptional, subtitleSessionController.start);
router.patch("/:id/stop", authenticateOptional, subtitleSessionController.stop);
router.get("/:id/segments", authenticateOptional, subtitleSessionController.getSegments);
router.get("/:id/events", authenticateOptional, subtitleSessionController.events);

export default router;

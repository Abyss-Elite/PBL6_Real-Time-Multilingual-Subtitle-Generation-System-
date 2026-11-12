import { Router } from "express";
import { subtitleSessionController } from "./subtitle-session.provides";

const router = Router();

router.post("/", subtitleSessionController.create);
router.get("/:id", subtitleSessionController.getById);
router.patch("/:id/start", subtitleSessionController.start);
router.patch("/:id/stop", subtitleSessionController.stop);
router.get("/:id/segments", subtitleSessionController.getSegments);

export default router;
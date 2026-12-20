import { Router } from "express";
import { requireInternalApiKey } from "./internal-api-key.middleware";
import { internalSubtitlesController } from "./internal-subtitles.provides";

const router = Router();

router.use(requireInternalApiKey);
router.post("/sessions/:id/segments", internalSubtitlesController.receiveSegment);
router.post("/sessions/:id/complete", internalSubtitlesController.completeSession);

export default router;

import { Router } from "express";

import {
  getHistory,
  getHistoryDetail,
  removeHistory,
  updateHistory,
} from "../controller/transcript-history.controller";

import { authenticate } from "../middleware/auth.middleware";

const router = Router();

router.get("/", authenticate, getHistory);

router.get(
  "/:id",
  authenticate,
  getHistoryDetail,
);

router.delete(
  "/:id",
  authenticate,
  removeHistory,
);

router.patch("/:id", authenticate, updateHistory);

export default router;

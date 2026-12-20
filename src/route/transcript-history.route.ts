import { Router } from "express";

import {
  getHistory,
  getHistoryDetail,
  removeHistory,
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

export default router;
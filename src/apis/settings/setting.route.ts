import { Router } from "express";
import { settingController } from "./setting.provides";

const router = Router();

router.get("/me", settingController.getMe);

router.patch("/me", settingController.updateMe);

export default router;
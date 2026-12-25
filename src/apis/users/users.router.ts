import { Router } from "express";
import { AppDataSource } from "../../config/data-source";
import { User } from "../../entities/user.entity";
import { authenticate, requireAdmin } from "../../middleware/auth.middleware";

const router = Router();
router.use(authenticate, requireAdmin);

const publicFields = {
  id: true,
  email: true,
  displayName: true,
  role: true,
  emailVerifiedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

router.get("/", async (_req, res, next) => {
  try {
    const users = await AppDataSource.getRepository(User).find({
      select: publicFields,
      order: { createdAt: "DESC" },
    });
    res.json({ success: true, data: users });
  } catch (error) { next(error); }
});

router.get("/:id", async (req, res, next) => {
  try {
    const user = await AppDataSource.getRepository(User).findOne({
      where: { id: String(req.params.id) },
      select: publicFields,
    });
    if (!user) return res.status(404).json({ success: false, message: "User not found" });
    return res.json({ success: true, data: user });
  } catch (error) { next(error); }
});

export default router;

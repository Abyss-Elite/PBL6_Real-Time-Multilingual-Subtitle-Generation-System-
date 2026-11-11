import { Router, RequestHandler } from "express";
import { DataSource } from "typeorm";

import { provideLanguageModule } from "./language.provides";

export function createLanguageRouter(
  db: DataSource,
  requireAuth: RequestHandler,
): Router {
  const router = Router();

  const { controller } = provideLanguageModule(db);

  router.get(
    "/languages",
    controller.list,
  );

  router.get(
    "/languages/:code",
    controller.detail,
  );

  router.get(
    "/users/me/target-languages",
    requireAuth,
    controller.getDefaults,
  );

  router.put(
    "/users/me/target-languages",
    requireAuth,
    controller.putDefaults,
  );

  router.get(
    "/subtitle-sessions/:id/languages",
    requireAuth,
    controller.getSession,
  );

  router.put(
    "/subtitle-sessions/:id/languages",
    requireAuth,
    controller.putSession,
  );

  return router;
}
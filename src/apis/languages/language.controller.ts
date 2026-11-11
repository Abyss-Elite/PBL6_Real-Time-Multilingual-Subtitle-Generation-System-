import {
  Request,
  Response,
  NextFunction,
} from "express";

import { LanguageService } from "./language.service";

import {
  HttpError,
  parseCode,
  parseSessionId,
  parseTargets,
} from "./language.schema";

type Handler = (
  req: Request,
  res: Response,
  next: NextFunction,
) => Promise<void>;

const wrap = (fn: Handler) =>
  (
    req: Request,
    res: Response,
    next: NextFunction,
  ) => {
    Promise.resolve()
      .then(() => fn(req, res, next))
      .catch(next);
  };

const currentUserId = (res: Response): string => {
  const id: unknown = res.locals.user?.id;

  if (typeof id !== "string" || !id) {
    throw new HttpError(401, "Unauthorized");
  }

  return id;
};

export class LanguageController {
  constructor(
    private readonly service: LanguageService,
  ) {}

  list = wrap(async (_req, res) => {
    res.json({
      data: await this.service.list(),
    });
  });

  detail = wrap(async (req, res) => {
    res.json({
      data: await this.service.detail(
        parseCode(req.params.code),
      ),
    });
  });

  getDefaults = wrap(async (_req, res) => {
    res.json({
      data: await this.service.getUserTargets(
        currentUserId(res),
      ),
    });
  });

  putDefaults = wrap(async (req, res) => {
    res.json({
      data: await this.service.updateUserTargets(
        currentUserId(res),
        parseTargets(req.body),
      ),
    });
  });

  getSession = wrap(async (req, res) => {
    res.json({
      data: await this.service.getSessionLanguages(
        parseSessionId(req.params.id),
        currentUserId(res),
      ),
    });
  });

  putSession = wrap(async (req, res) => {
    res.json({
      data: await this.service.updateSessionLanguages(
        parseSessionId(req.params.id),
        currentUserId(res),
        parseTargets(req.body),
      ),
    });
  });
}
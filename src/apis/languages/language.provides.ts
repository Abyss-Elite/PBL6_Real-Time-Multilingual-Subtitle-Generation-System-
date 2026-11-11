import { DataSource } from "typeorm";

import { LanguageRepository } from "./language.repository";
import { LanguageService } from "./language.service";
import { LanguageController } from "./language.controller";

export function provideLanguageModule(dataSource: DataSource) {
  const repository = new LanguageRepository(dataSource);

  const service = new LanguageService(repository);

  const controller = new LanguageController(service);

  return {
    repository,
    service,
    controller,
  };
}
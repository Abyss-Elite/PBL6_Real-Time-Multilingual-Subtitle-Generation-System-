import { SettingRepository } from "./setting.repository";
import { SettingService } from "./setting.service";
import { SettingController } from "./setting.controller";

const settingRepository = new SettingRepository();

const settingService = new SettingService(settingRepository);

export const settingController = new SettingController(
  settingService
);
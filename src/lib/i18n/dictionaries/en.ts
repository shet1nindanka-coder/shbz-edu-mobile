import type { Dictionary } from "@/lib/i18n/dictionary";
import { apiCommonEn } from "@/lib/i18n/dictionaries/api-common";
import { apiContentEn } from "@/lib/i18n/dictionaries/api-content";
import { apiPlannerEn } from "@/lib/i18n/dictionaries/api-planner";
import { apiStudentEn } from "@/lib/i18n/dictionaries/api-student";
import { clientEn } from "@/lib/i18n/dictionaries/client-en";
import { auditEn, notificationsEn } from "@/lib/i18n/dictionaries/records";

// Английский словарь целиком — только для сервера.
// Тексты интерфейса — в client-en.ts: этот файл браузер получает отдельно (components/i18n-provider.tsx).
// Здесь к ним добавлены разделы, которые нужны только серверу.
export const en: Dictionary = {
  ...clientEn,
  apiCommon: apiCommonEn,
  apiStudent: apiStudentEn,
  apiContent: apiContentEn,
  apiPlanner: apiPlannerEn,
  audit: auditEn,
  notifications: notificationsEn
};

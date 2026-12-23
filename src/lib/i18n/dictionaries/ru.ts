import { apiCommonRu } from "@/lib/i18n/dictionaries/api-common";
import { apiContentRu } from "@/lib/i18n/dictionaries/api-content";
import { apiPlannerRu } from "@/lib/i18n/dictionaries/api-planner";
import { apiStudentRu } from "@/lib/i18n/dictionaries/api-student";
import { clientRu } from "@/lib/i18n/dictionaries/client-ru";
import { auditRu, notificationsRu } from "@/lib/i18n/dictionaries/records";

// Русский словарь целиком — только для сервера; его тип (Dictionary) — образец для английского.
// Тексты интерфейса — в client-ru.ts: этот файл браузер получает отдельно (components/i18n-provider.tsx).
// Здесь к ним добавлены разделы, которые нужны только серверу.
export const ru = {
  ...clientRu,
  apiCommon: apiCommonRu,
  apiStudent: apiStudentRu,
  apiContent: apiContentRu,
  apiPlanner: apiPlannerRu,
  audit: auditRu,
  notifications: notificationsRu
};

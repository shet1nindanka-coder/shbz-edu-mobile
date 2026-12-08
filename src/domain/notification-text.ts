// Ported 1:1 from the site (lib/notification-text.ts) — only the imports differ. [MOBILE] Dates inside a
// text are formatted with the dates.ts tables in a `DisplayZone` (the reader's device zone by default)
// instead of `Intl` with an IANA zone name.
import { DEFAULT_LOCALE, format, type Locale } from "@/lib/i18n";
import { formatInZone } from "@/domain/dates";
import { DEVICE_ZONE, type DisplayZone } from "@/domain/time-zone";
import { getDictionary } from "@/i18n/get-dictionary";

/*
 * Текст уведомления на языке интерфейса. В Notification.title/body лежит
 * русский снимок, в Notification.params — параметры; по типу и параметрам
 * колокольчик собирает текст заново для текущего языка. Записи без params
 * (старые или рассылка разработчика свободным текстом) показываются как есть,
 * у известных заголовков без параметров заголовок всё же переводится.
 */

export type NotificationParams = Record<string, string | number | boolean | null>;

export type NotificationText = {
  title: string;
  body: string | null;
};

export const NOTIFICATION_TYPES = {
  homeworkAssigned: "homework-assigned",
  homeworkChecked: "homework-checked",
  parentCall: "parent_call_due",
  lessonCancelled: "lesson-cancelled",
  devErrors: "dev_errors",
  devBudgetWarn: "dev_ai_budget_warn",
  devBudgetOut: "dev_ai_budget_out",
  devStaleChecks: "dev_stale_checks",
  devStorage: "dev_storage"
} as const;

function str(value: unknown, fallback = "") {
  return value === null || value === undefined ? fallback : String(value);
}

function num(value: unknown) {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatDeadline(value: unknown, locale: Locale, zone: DisplayZone) {
  const date = typeof value === "string" ? new Date(value) : null;

  if (!date || Number.isNaN(date.getTime())) {
    return str(value);
  }

  // [MOBILE] `day numeric, month long, hour, minute` = the dates.ts style "dayMonthTime".
  return formatInZone(date, "dayMonthTime", locale, zone) ?? str(value);
}

export function sanitizeNotificationParams(params: unknown): NotificationParams | null {
  if (!params || typeof params !== "object" || Array.isArray(params)) {
    return null;
  }

  const safe: NotificationParams = {};

  for (const [name, value] of Object.entries(params as Record<string, unknown>)) {
    if (value === null || typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      safe[name] = value;
    }
  }

  return safe;
}

/** Собирает title/body по типу и параметрам; null — тип без шаблона или параметры не разобрать. */
/**
 * timeZone — пояс читателя (lib/time-zone.ts): срок и время занятия в тексте показываются по
 * его часам. Русский снимок при создании уведомления пишется в поясе по умолчанию.
 */
export function renderNotificationText(
  type: string,
  rawParams: unknown,
  locale: Locale = DEFAULT_LOCALE,
  zone: DisplayZone = DEVICE_ZONE
): NotificationText | null {
  const params = sanitizeNotificationParams(rawParams);

  if (!params) {
    return null;
  }

  const t = getDictionary(locale).notifications;

  switch (type) {
    case NOTIFICATION_TYPES.lessonCancelled:
      return {
        title: format(t.lessonCancelled.title, { title: str(params.title) }),
        body: format(t.lessonCancelled.body, { date: formatDeadline(params.startsAt, locale, zone) })
      };
    case NOTIFICATION_TYPES.homeworkAssigned: {
      const topic = str(params.topic, t.homeworkAssigned.fallbackTopic);

      // Учитель изменил уже выданное ДЗ (правка ИИ по просьбе): что добавлено и что убрано.
      if (params.variant === "edited") {
        const editedTitle = num(params.topicCount) > 1 ? t.homeworkAssigned.titleEditedMany : t.homeworkAssigned.titleEdited;
        const counts = { added: num(params.added), removed: num(params.removed) };

        return {
          title: format(editedTitle, { topic }),
          body:
            typeof params.deadlineAt === "string"
              ? format(t.homeworkAssigned.bodyEdited, {
                  ...counts,
                  deadline: formatDeadline(params.deadlineAt, locale, zone)
                })
              : format(t.homeworkAssigned.bodyEditedNoDeadline, counts)
        };
      }

      const count = num(params.count);
      // В ДЗ бывает несколько тем: тогда «по темам: A, B» вместо «по теме «A»».
      const title =
        params.variant === "deadline"
          ? t.homeworkAssigned.titleDeadline
          : num(params.topicCount) > 1
            ? t.homeworkAssigned.titleAssignedMany
            : t.homeworkAssigned.titleAssigned;
      const bodyTemplate = count > 1 ? t.homeworkAssigned.bodyMany : t.homeworkAssigned.bodyOne;

      return {
        title: format(title, { topic }),
        body: format(bodyTemplate, { numbers: str(params.numbers), deadline: formatDeadline(params.deadlineAt, locale, zone) })
      };
    }
    case NOTIFICATION_TYPES.homeworkChecked: {
      const uncertain = num(params.uncertain);
      const applied = num(params.applied);

      return {
        title: t.homeworkChecked.title,
        body: format(t.homeworkChecked.body, {
          correct: num(params.correct),
          incorrect: num(params.incorrect),
          uncertain: uncertain > 0 ? format(t.homeworkChecked.uncertainSuffix, { uncertain }) : "",
          statuses: applied > 0 ? format(t.homeworkChecked.statusesUpdated, { count: applied }) : t.homeworkChecked.statusesUnchanged
        })
      };
    }
    case NOTIFICATION_TYPES.parentCall: {
      const name = str(params.name);

      return {
        title: params.state === "overdue" ? t.parentCall.titleOverdue : t.parentCall.titleDue,
        body: params.hasReachedCall
          ? format(t.parentCall.bodyReached, { name, days: num(params.days) })
          : format(t.parentCall.bodyNoCalls, { name })
      };
    }
    case NOTIFICATION_TYPES.devErrors:
      return { title: format(t.devErrors.title, { count: num(params.count) }), body: t.devErrors.body };
    case NOTIFICATION_TYPES.devBudgetOut:
      return {
        title: t.devBudgetOut.title,
        body: format(t.devBudgetOut.body, { used: num(params.used), limit: num(params.limit) })
      };
    case NOTIFICATION_TYPES.devBudgetWarn:
      return {
        title: t.devBudgetWarn.title,
        body: format(t.devBudgetWarn.body, { used: num(params.used), limit: num(params.limit) })
      };
    case NOTIFICATION_TYPES.devStaleChecks:
      return { title: format(t.devStaleChecks.title, { count: num(params.count) }), body: t.devStaleChecks.body };
    case NOTIFICATION_TYPES.devStorage:
      return { title: format(t.devStorage.title, { gb: str(params.gb) }), body: t.devStorage.body };
    default:
      return null;
  }
}

/** Заголовок старой записи без params: переводится, если совпал с шаблоном без подстановок. */
export function legacyNotificationTitle(title: string, locale: Locale = DEFAULT_LOCALE) {
  if (locale === DEFAULT_LOCALE) {
    return title;
  }

  const ru = getDictionary(DEFAULT_LOCALE).notifications;
  const target = getDictionary(locale).notifications;
  const trimmed = title.trim();

  for (const [group, entries] of Object.entries(ru)) {
    for (const [name, template] of Object.entries(entries)) {
      if (!template.includes("{") && template === trimmed) {
        const translated = (target as Record<string, Record<string, string>>)[group]?.[name];
        return translated ?? title;
      }
    }
  }

  return title;
}

/** Текст для показа: по params на языке интерфейса, иначе как записано (заголовок — через legacy-карту). */
export function notificationTextFor(
  row: { type: string; title: string; body: string | null; params: unknown },
  locale: Locale = DEFAULT_LOCALE,
  zone: DisplayZone = DEVICE_ZONE
): NotificationText {
  const rendered = renderNotificationText(row.type, row.params, locale, zone);

  if (rendered) {
    return rendered;
  }

  return { title: legacyNotificationTitle(row.title, locale), body: row.body };
}

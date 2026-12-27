// Ported 1:1 from the site (lib/notification-text.ts) — only the imports differ. [MOBILE] Dates inside a
// text are formatted with the dates.ts tables in a `DisplayZone` (the reader's device zone by default)
// instead of `Intl` with an IANA zone name.
import { DEFAULT_LOCALE, format, intlLocaleOf, plural, type Locale } from "@/lib/i18n";
import { homeworkLabelWithTopics, lessonDisplayTitle } from "@/domain/auto-title";
import { formatInZone } from "@/domain/dates";
import { compareHomeworkNumbers } from "@/domain/numbers";
import { guessNameGender } from "@/domain/person-name";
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
  homeworkReviewed: "homework-reviewed",
  homeworkSubmitted: "homework-submitted",
  parentCall: "parent_call_due",
  lessonCancelled: "lesson-cancelled",
  lessonJoinDecided: "lesson-join-decided",
  lessonScheduled: "lesson-scheduled",
  whiteboardPdf: "whiteboard-pdf",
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

/** Время занятия: день недели, дата и время — «среда, 10 декабря, 18:00». */
function formatLessonTime(value: unknown, locale: Locale, zone: DisplayZone) {
  const date = typeof value === "string" ? new Date(value) : null;

  if (!date || Number.isNaN(date.getTime())) {
    return str(value);
  }

  // [MOBILE] `weekday long, day numeric, month long, hour, minute` = the dates.ts style "weekdayDayMonthTime".
  return formatInZone(date, "weekdayDayMonthTime", locale, zone) ?? str(value);
}

/**
 * Название занятия в уведомлении: автоназвание (params.autoTitle) собирается на языке и в поясе
 * читателя по предмету и времени занятия, своё название учителя — как есть (решение владельца
 * 09.12.2026). Старые уведомления без autoTitle показывают сохранённое название.
 */
function lessonTitleParam(params: NotificationParams, locale: Locale, zone: DisplayZone) {
  return lessonDisplayTitle(
    {
      title: str(params.title),
      autoTitle: params.autoTitle === true,
      subject: typeof params.subject === "string" ? params.subject : null,
      startsAt: typeof params.startsAt === "string" ? params.startsAt : null
    },
    getDictionary(locale).lessonTitle,
    locale,
    zone
  );
}

/**
 * Коды номеров по их id одной строкой, по возрастанию, — для params уведомления о правке ДЗ
 * («204, 205»). Неизвестные id пропускаются; ни одного — null.
 */
export function homeworkNumbersLabel(
  ids: readonly string[],
  numbers: readonly { id: string; number: string }[]
): string | null {
  const byId = new Map(numbers.map((entry) => [entry.id, entry.number]));
  const found = ids.flatMap((id) => byId.get(id) ?? []).sort(compareHomeworkNumbers);

  return found.length > 0 ? found.join(", ") : null;
}

type HomeworkNotificationCopy = ReturnType<typeof getDictionary>["notifications"]["homeworkAssigned"];

/** Список кодов номеров из params («204, 205»); сколько их — по запятым. */
function numberList(value: unknown): { text: string; count: number } | null {
  const text = str(value).trim();

  if (!text) {
    return null;
  }

  return { text, count: text.split(",").filter((part) => part.trim()).length };
}

/**
 * Текст правки выданного ДЗ: какие номера добавлены и убраны и срок — «Добавлен № 204 · убран
 * № 112 · срок 12 декабря, 23:59». Пустые части не пишутся: «убрано: 0» ученику ничего не говорит
 * (решение владельца 09.12.2026). Старые уведомления без кодов номеров — числами.
 */
function homeworkEditedBody(
  params: NotificationParams,
  t: HomeworkNotificationCopy,
  locale: Locale,
  zone: DisplayZone
): string | null {
  const parts: string[] = [];
  const added = numberList(params.addedNumbers);
  const removed = numberList(params.removedNumbers);

  if (added) {
    parts.push(format(added.count > 1 ? t.editedAddedMany : t.editedAddedOne, { numbers: added.text }));
  } else if (num(params.added) > 0) {
    parts.push(format(t.editedAddedCount, { n: num(params.added) }));
  }

  if (removed) {
    parts.push(format(removed.count > 1 ? t.editedRemovedMany : t.editedRemovedOne, { numbers: removed.text }));
  } else if (num(params.removed) > 0) {
    parts.push(format(t.editedRemovedCount, { n: num(params.removed) }));
  }

  if (typeof params.deadlineAt === "string") {
    parts.push(format(t.editedDeadline, { deadline: formatDeadline(params.deadlineAt, locale, zone) }));
  }

  if (parts.length === 0) {
    return null;
  }

  const body = parts.join(" · ");

  return body.charAt(0).toLocaleUpperCase(intlLocaleOf(locale)) + body.slice(1);
}

/** «ДЗ 2 · Логарифмы» или своё название ДЗ — из params, которые собирает homeworkNameParams. */
function homeworkNameParam(params: NotificationParams, locale: Locale) {
  return homeworkLabelWithTopics(
    { title: str(params.title) || null, orderInTopic: num(params.order), topicTitle: str(params.topics) },
    getDictionary(locale).common
  );
}

/**
 * Учителю: какое ДЗ прислали и что с ним — «ДЗ 2 · Логарифмы · 3 фото ждут проверки», а после автопроверки её итог:
 * «ДЗ 2 · Логарифмы · автопроверка: верно — 5, вам на проверку — 1». Нулевые части не пишутся.
 * nothingFound — на фото последней проверки номеров этого ДЗ не нашлось; reviewed — учитель посмотрел всё сам.
 */
function homeworkSubmittedBody(params: NotificationParams, locale: Locale): string {
  const t = getDictionary(locale).notifications.homeworkSubmitted;
  const photos = num(params.photos);
  const verdicts = [
    [num(params.correct), t.correct],
    [num(params.incorrect), t.incorrect],
    [num(params.uncertain), t.uncertain]
  ] as const;
  const summary = verdicts.flatMap(([n, template]) => (n > 0 ? [format(template, { n })] : [])).join(", ");
  const state =
    photos > 0
      ? plural(locale, photos, t.waitingForms)
      : params.nothingFound === true
        ? t.nothingFound
        : summary
          ? format(t.checked, { summary })
          : params.reviewed === true && t.reviewed;

  return [homeworkNameParam(params, locale), state].filter(Boolean).join(" · ");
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
        title: format(t.lessonCancelled.title, { title: lessonTitleParam(params, locale, zone) }),
        body: format(params.variant === "assigned" ? t.lessonCancelled.bodyAssigned : t.lessonCancelled.body, {
          date: formatDeadline(params.startsAt, locale, zone)
        })
      };
    case NOTIFICATION_TYPES.whiteboardPdf:
      // Доска занятия закрылась, её PDF хранится 7 дней (решение владельца 18.12.2026).
      return {
        title: format(t.whiteboardPdf.title, { title: lessonTitleParam(params, locale, zone) }),
        body: format(t.whiteboardPdf.body, { date: formatDeadline(params.until, locale, zone) })
      };
    case NOTIFICATION_TYPES.lessonJoinDecided: {
      // Ведущий решил по просьбе пустить на идущее открытое занятие.
      const approved = params.decision === "approve";

      return {
        title: format(approved ? t.lessonJoinDecided.titleApproved : t.lessonJoinDecided.titleDeclined, {
          title: lessonTitleParam(params, locale, zone)
        }),
        body: approved ? t.lessonJoinDecided.bodyApproved : t.lessonJoinDecided.bodyDeclined
      };
    }
    case NOTIFICATION_TYPES.lessonScheduled: {
      // Учитель назначил ученику урок или перенёс его время (variant: "moved").
      const moved = params.variant === "moved";

      return {
        title: format(moved ? t.lessonScheduled.titleMoved : t.lessonScheduled.title, {
          title: lessonTitleParam(params, locale, zone)
        }),
        body: format(moved ? t.lessonScheduled.bodyMoved : t.lessonScheduled.body, {
          date: formatLessonTime(params.startsAt, locale, zone)
        })
      };
    }
    case NOTIFICATION_TYPES.homeworkAssigned: {
      const topic = str(params.topic, t.homeworkAssigned.fallbackTopic);

      // Учитель изменил уже выданное ДЗ (правка ИИ по просьбе): что добавлено и что убрано.
      if (params.variant === "edited") {
        const editedTitle = num(params.topicCount) > 1 ? t.homeworkAssigned.titleEditedMany : t.homeworkAssigned.titleEdited;

        return {
          title: format(editedTitle, { topic }),
          body: homeworkEditedBody(params, t.homeworkAssigned, locale, zone)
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
    case NOTIFICATION_TYPES.homeworkReviewed: {
      const parts = (["solved", "mistakes", "unsolved"] as const)
        .filter((key) => num(params[key]) > 0)
        .map((key) => format(t.homeworkReviewed[key], { n: num(params[key]) }));

      return {
        title: t.homeworkReviewed.title,
        body: format(t.homeworkReviewed.body, { homework: homeworkNameParam(params, locale), result: parts.join(", ") })
      };
    }
    case NOTIFICATION_TYPES.homeworkSubmitted: {
      const name = str(params.name);
      const gender = guessNameGender(name);
      const title =
        gender === "female"
          ? t.homeworkSubmitted.titleFemale
          : gender === "male"
            ? t.homeworkSubmitted.titleMale
            : t.homeworkSubmitted.titleUnknown;

      return { title: format(title, { name }), body: homeworkSubmittedBody(params, locale) };
    }
    case NOTIFICATION_TYPES.parentCall: {
      // Сводка на всех учеников (с 22.12.2026); записи с именем — старые, по одной на ученика.
      if (typeof params.count === "number") {
        const overdue = num(params.overdue);

        return {
          title: plural(locale, params.count, t.parentCall.summaryTitleForms),
          body: overdue > 0 ? format(t.parentCall.summaryOverdue, { n: overdue }) : t.parentCall.summaryDue
        };
      }

      const name = str(params.name);

      return {
        title: params.state === "overdue" ? t.parentCall.titleOverdue : t.parentCall.titleDue,
        body: params.hasReachedCall
          ? format(t.parentCall.bodyReached, {
              name,
              // Напоминание приходит не раньше чем через 30 дней — «вчера» здесь не бывает.
              ago: plural(locale, num(params.days), t.parentCall.daysAgoForms)
            })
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
    for (const [name, template] of Object.entries(entries as Record<string, unknown>)) {
      // Формы по числу (массивы) заголовками не бывают.
      if (typeof template === "string" && !template.includes("{") && template === trimmed) {
        const translated = (target as unknown as Record<string, Record<string, unknown>>)[group]?.[name];
        return typeof translated === "string" ? translated : title;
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

/**
 * Local reminders derived from data the app already has (pure planning; the device calls are in
 * `local-notifications.ts`). The mock backend cannot send remote push, and the site has no push at all
 * (docs/spec/01-shell-auth.md §7 item 7), so the app schedules on-device notifications:
 *
 * - STUDENT · homework deadlines: 24 h and 2 h before the deadline of every unfinished homework;
 * - STUDENT · lesson start: 10 minutes before EVERY lesson of his that is ahead and at its start («Занятие через 10 минут» with
 *   the moment the way in opens, «Занятие началось»; the title is the one the server sent — 94 R1: the mock already renders
 *   an auto-title in the reader's language and zone, so the app never assembles one). The nearest lesson alone left the one of
 *   Wednesday without a reminder until the app was opened after Tuesday's (test people, round 4);
 * - DEVELOPER · parent calls: 10:00 Moscow time, one reminder a day for all students whose call becomes due
 *   that day — like the one summary in the bell (site 22.12.2026; 95-sync-shell §2.7).
 *
 * // SPEC-GAP: the lead times above are a mobile decision — the site has no reminders to copy.
 *
 * Privacy: a reminder never contains a parent-call comment or AI diagnostics; it carries only what the
 * in-app bell already shows (homework label, topic, how many students).
 */
import type { GetLessonResponse, HomeworkDeadlinesResponse, ParentCallsOverviewResponse, ScheduleLessonDto } from "@/api/types";
import { lessonOpensAt } from "@/domain/lesson-status";
import { mskDayKey } from "@/domain/moscow-time";
import { format, plural } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/locale";

import type { ReminderCategory } from "../preferences";

/** Where a tap on the reminder leads: a screen id plus its params (validated by `parseAppLink` on arrival). */
export type ReminderLink = { screen: string } & Record<string, string | number | undefined>;

export type LocalReminder = {
  /** Stable id inside its category (entity id + which lead time). */
  id: string;
  category: ReminderCategory;
  /** Epoch ms. */
  fireAt: number;
  title: string;
  body: string;
  link: ReminderLink;
};

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** iOS keeps at most 64 pending local notifications per app; stay well below it. */
export const MAX_SCHEDULED_REMINDERS = 24;

export const HOMEWORK_LEAD_TIMES_MS = [DAY_MS, 2 * HOUR_MS] as const;
export const LESSON_LEAD_TIME_MS = 10 * MINUTE_MS;
/** Hour of the Moscow day (UTC+3, no DST) at which a parent-call reminder fires. */
export const PARENT_CALL_HOUR_MSK = 10;
/** Parent-call reminders are planned at most this many days ahead; later ones are picked up by a later sync. */
export const PARENT_CALL_HORIZON_DAYS = 14;

const MSK_OFFSET_MS = 3 * HOUR_MS;

/** Texts with `{placeholders}`, built by the caller from the dictionaries of the current language. */
export type ReminderTexts = {
  /** «Скоро срок» */
  homeworkTitle: string;
  /** «{homework} · {topic} — сдать до {deadline}» */
  homeworkBody: string;
  /** «Занятие через 10 минут» */
  lessonSoonTitle: string;
  /** «Занятие началось» */
  lessonStartTitle: string;
  /** «{title}. Вход откроется в {time}» — of the reminder before the lesson. */
  lessonSoonBody: string;
  /** «{title}» — the lesson title. */
  lessonBody: string;
  /** «Пора позвонить: {n} ученика» (`dict.notifications.parentCall.summaryTitleForms`), the forms of a count. */
  parentCallTitleForms: readonly string[];
  /** «С их родителями не говорили 30 дней и дольше.» (`…summaryDue`) */
  parentCallBody: string;
};

export type ReminderFormatters = {
  /** Label of a homework: its title or «ДЗ {n}» (the body adds the topics itself). */
  homeworkLabel: (homework: { title: string | null; orderInTopic: number }) => string;
  /** Day, month and time in the device zone (91-sync-shell §2.2), in the interface language. */
  dateTime: (iso: string) => string;
  /** The time alone, in the same zone. */
  time: (at: Date) => string;
};

function timeOf(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const time = new Date(iso).getTime();
  return Number.isFinite(time) ? time : null;
}

export function planHomeworkReminders(
  response: HomeworkDeadlinesResponse | undefined,
  now: number,
  texts: ReminderTexts,
  formatters: Pick<ReminderFormatters, "homeworkLabel" | "dateTime">,
): LocalReminder[] {
  if (!response) return [];
  const reminders: LocalReminder[] = [];
  for (const homework of response.items) {
    const deadline = timeOf(homework.deadlineAt);
    if (deadline === null || deadline <= now) continue;
    // A finished homework needs no nudge.
    if (homework.totalNumbers > 0 && homework.solvedCount >= homework.totalNumbers) continue;
    for (const lead of HOMEWORK_LEAD_TIMES_MS) {
      const fireAt = deadline - lead;
      if (fireAt <= now) continue;
      reminders.push({
        id: `${homework.id}:${lead / HOUR_MS}h`,
        category: "homeworkDeadlines",
        fireAt,
        title: texts.homeworkTitle,
        body: format(texts.homeworkBody, {
          homework: formatters.homeworkLabel(homework),
          topic: homework.topicTitle,
          deadline: formatters.dateTime(homework.deadlineAt ?? ""),
        }),
        link: { screen: "student.homework", assignmentId: homework.id },
      });
    }
  }
  return reminders;
}

/** The lessons a student is reminded of: his own ones of the schedule; until it is read — the next one of the live lesson. */
export type ReminderLessons = {
  schedule: { lessons: readonly Pick<ScheduleLessonDto, "id" | "title" | "startsAt" | "enrolled">[] } | undefined;
  live: Pick<GetLessonResponse, "upcoming"> | undefined;
};

export function planLessonReminders({ schedule, live }: ReminderLessons, now: number, texts: ReminderTexts, formatters: Pick<ReminderFormatters, "time">): LocalReminder[] {
  const next = live?.upcoming;
  const lessons = schedule
    ? schedule.lessons.filter((lesson) => lesson.enrolled)
    : next
      ? [{ id: next.lessonId, title: next.title, startsAt: next.startsAt }]
      : [];
  return lessons.flatMap(({ id, title, startsAt }): LocalReminder[] => {
    const start = timeOf(startsAt);
    if (start === null || start <= now) return [];
    // Of two lessons at one hour a press leads to the one it was about (102 · 4.14).
    const link: ReminderLink = { screen: "student.lesson", lesson: id };
    const soon: LocalReminder = {
      id: `${id}:soon`,
      category: "lessonStart",
      fireAt: start - LESSON_LEAD_TIME_MS,
      title: texts.lessonSoonTitle,
      body: format(texts.lessonSoonBody, { title, time: formatters.time(lessonOpensAt(startsAt)) }),
      link,
    };
    const begun: LocalReminder = { id: `${id}:start`, category: "lessonStart", fireAt: start, title: texts.lessonStartTitle, body: format(texts.lessonBody, { title }), link };
    return soon.fireAt > now ? [soon, begun] : [begun];
  });
}

/** Epoch ms of `hour`:00 Moscow time, `daysAhead` Moscow calendar days after the Moscow day of `now`. */
export function moscowHourAhead(now: number, daysAhead: number, hour: number): number {
  const mskDayStart = Math.floor((now + MSK_OFFSET_MS) / DAY_MS) * DAY_MS;
  return mskDayStart + daysAhead * DAY_MS + hour * HOUR_MS - MSK_OFFSET_MS;
}

/** At most one reminder per Moscow day: how many students' calls become due that day. */
export function planParentCallReminders(
  response: Pick<ParentCallsOverviewResponse, "students"> | undefined,
  now: number,
  texts: ReminderTexts,
  locale: Locale,
): LocalReminder[] {
  // Reminders reach the developer only (the caller gates by role); the overview covers every student.
  if (!response) return [];
  const dueByDay = new Map<number, number>();
  for (const student of response.students) {
    const { state, daysUntilDue } = student.reminder;
    // Calls that are already due are in the in-app bell; only the day a call BECOMES due is announced.
    if (state !== "ok" || daysUntilDue < 1 || daysUntilDue > PARENT_CALL_HORIZON_DAYS) continue;
    dueByDay.set(daysUntilDue, (dueByDay.get(daysUntilDue) ?? 0) + 1);
  }
  return [...dueByDay.entries()]
    .sort(([left], [right]) => left - right)
    .map(([daysAhead, students]) => {
      const fireAt = moscowHourAhead(now, daysAhead, PARENT_CALL_HOUR_MSK);
      return {
        id: `calls:${mskDayKey(fireAt)}:due`,
        category: "parentCalls",
        fireAt,
        title: plural(locale, students, texts.parentCallTitleForms),
        body: texts.parentCallBody,
        link: { screen: "calls.list", scope: "all" },
      };
    });
}

/** Keeps the enabled categories, soonest first, within the device budget. */
export function selectReminders(
  reminders: readonly LocalReminder[],
  enabled: Readonly<Record<ReminderCategory, boolean>>,
  limit: number = MAX_SCHEDULED_REMINDERS,
): LocalReminder[] {
  return reminders
    .filter((reminder) => enabled[reminder.category])
    .sort((a, b) => a.fireAt - b.fireAt || a.id.localeCompare(b.id))
    .slice(0, limit);
}

/** Identifier prefix of every notification this app schedules — what a sync is allowed to cancel. */
export const REMINDER_ID_PREFIX = "shbz-reminder";

/**
 * Device identifier of a reminder. It contains the fire time and the text, so a moved deadline or a
 * language switch produces a new identifier and the old notification is cancelled by the sync.
 */
export function reminderIdentifier(reminder: LocalReminder): string {
  return `${REMINDER_ID_PREFIX}:${reminder.category}:${reminder.id}:${reminder.fireAt}:${textHash(`${reminder.title}\n${reminder.body}`)}`;
}

function textHash(text: string): string {
  let hash = 5381;
  for (let index = 0; index < text.length; index += 1) hash = ((hash << 5) + hash + text.charCodeAt(index)) >>> 0;
  return hash.toString(36);
}

/** The category an identifier of this app was scheduled for, or null for a foreign identifier. */
export function reminderCategoryOf(identifier: string): string | null {
  const [prefix, category] = identifier.split(":");
  return prefix === REMINDER_ID_PREFIX && category ? category : null;
}

/**
 * What a sync has to do given what is scheduled on the device now.
 *
 * `keep` names the categories whose source data is not known yet (the query has not answered: a cold start
 * without a connection, a failed first load). "No data yet" is not "nothing wanted": what is already
 * scheduled for such a category stays untouched until its data arrives.
 */
export function diffReminders(
  scheduledIdentifiers: readonly string[],
  desired: readonly LocalReminder[],
  keep: readonly ReminderCategory[] = [],
): { cancel: string[]; schedule: LocalReminder[] } {
  const ours = scheduledIdentifiers.filter((identifier) => identifier.startsWith(`${REMINDER_ID_PREFIX}:`));
  const wanted = new Map(desired.map((reminder) => [reminderIdentifier(reminder), reminder] as const));
  const present = new Set(ours);
  const kept = new Set<string>(keep);
  return {
    cancel: ours.filter((identifier) => !wanted.has(identifier) && !kept.has(reminderCategoryOf(identifier) ?? "")),
    schedule: [...wanted.entries()].filter(([identifier]) => !present.has(identifier)).map(([, reminder]) => reminder),
  };
}

/**
 * Android: the wanted reminders that are scheduled but whose alarm was not set by this process in the
 * current exact-timing mode (`armed`), so they have to be set again. An alarm keeps the mode (exact or
 * inexact) it was set with, and the OS cancels the exact ones when the "alarms & reminders" access is
 * revoked (killing the app) while the notifications module's own store still lists them — so an alarm
 * from an earlier run, or from before the access changed, is of unknown state.
 */
export function remindersToRearm(
  scheduledIdentifiers: readonly string[],
  desired: readonly LocalReminder[],
  armed: ReadonlySet<string>,
): LocalReminder[] {
  const present = new Set(scheduledIdentifiers);
  const seen = new Set<string>();
  return desired.filter((reminder) => {
    const identifier = reminderIdentifier(reminder);
    if (!present.has(identifier) || armed.has(identifier) || seen.has(identifier)) return false;
    seen.add(identifier);
    return true;
  });
}

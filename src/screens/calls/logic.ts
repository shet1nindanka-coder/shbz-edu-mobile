/**
 * Pure decisions of the parent-calls screen (docs/spec/06-teacher-groups-calls-stats.md §1.4, §4.4, as changed
 * by 93-sync-teacher-students §2.12): the texts of a student row, the day of a recorded call, the paging of the
 * history sheet. No React, no React Native — unit-tested in `tests/calls-logic.test.ts`.
 *
 * Days of the reminder ("today", "3 days ago") are never computed here: they arrive from the server, counted in
 * Moscow calendar days (06 §7 Q11). Dates are shown in the user's zone (owner decision 01.12.2026): every
 * formatter takes the `DisplayZone` of `useI18n().zone`. The day of a call is chosen on the device's own
 * calendar, as the site's browser does (`parentCallMomentFor`).
 */
import type { AnyApiErrorCode } from "@/api/errors";
import type { Locale, ParentCallEntry, ParentCallReminder, ParentCallReminderState, ParentCallStudentOverview } from "@/api/types";
import { LIMITS } from "@/api/types";
import { formatInZone } from "@/domain/dates";
import { parentCallMomentFor, type ParentCallDayChoice } from "@/domain/parent-call-state";
import type { DateInput } from "@/domain/moscow-time";
import { DEVICE_ZONE, zonedYear, type DisplayZone } from "@/domain/time-zone";
import { format, plural, type Dictionary } from "@/lib/i18n";

type CallsDict = Dictionary["planner"]["calls"];

/**
 * Entries per request of the history sheet (the overview itself carries the newest 20).
 * SPEC-GAP: the contract only caps a page at 100; the sheet pages by the overview's own 20.
 */
export const HISTORY_PAGE_SIZE = LIMITS.parentCallHistoryShown;

// ───────────────────────────── a student row ─────────────────────────────

/** «сегодня» for 0, «вчера» for 1, «4 дня назад» otherwise (site `teacher-parent-calls-list.tsx` `metaFor`). */
export function agoLabel(days: number, t: CallsDict, locale: Locale): string {
  return days <= 0 ? t.today : days === 1 ? t.yesterday : plural(locale, days, t.daysAgoForms);
}

/**
 * The parts of the meta line under the name, in the site's order: the last successful call (or «звонков
 * ещё не было · ученик добавлен …»), then the unanswered attempt made after it.
 */
export function callMetaParts(student: ParentCallStudentOverview, t: CallsDict, locale: Locale, zone: DisplayZone = DEVICE_ZONE): string[] {
  const parts: string[] = [];

  if (student.lastReachedAt) {
    parts.push(
      format(t.lastCall, {
        date: formatInZone(student.lastReachedAt, "dayMonth", locale, zone) ?? "",
        ago: agoLabel(student.reminder.daysSinceAnchor, t, locale),
      }),
    );
  } else {
    parts.push(format(t.noCalls, { date: formatInZone(student.studentCreatedAt, "dayMonth", locale, zone) ?? "" }));
  }

  if (student.attemptAfterLastReached && student.attemptDaysAgo !== null) {
    parts.push(format(t.attempted, { ago: agoLabel(student.attemptDaysAgo, t, locale) }));
  }

  return parts;
}

/** The meta line as the site prints it. */
export function callMetaLine(student: ParentCallStudentOverview, t: CallsDict, locale: Locale, zone: DisplayZone = DEVICE_ZONE): string {
  return callMetaParts(student, t, locale, zone).join(" · ");
}

/**
 * The site's word for a row's state (its status chip): «Просрочено» / «Пора позвонить» / «Созвонились недавно»,
 * or «Звонка ещё не было» while it is too early to call a student whose parents were never reached
 * (93-sync-teacher-students §2.12 item 2). The app draws a chip only for the first two; the word is in the
 * row's spoken name.
 */
export function reminderStateLabel(reminder: Pick<ParentCallReminder, "state" | "hasReachedCall">, t: CallsDict): string {
  if (reminder.state === "overdue") return t.overdue;
  if (reminder.state === "due") return t.due;
  return reminder.hasReachedCall ? t.ok : t.okNoCalls;
}

/** The chip of a list row: `label` is its one word, `full` the site's label for a screen reader. */
export type AttentionChip = { tone: "red" | "yellow"; label: string; full: string };

/**
 * The chip of a list row: only a state that needs attention gets one — «пора» or a red «просрочено»;
 * «созвонились недавно» is no news. `short` are the one-word labels of the app.
 */
export function attentionChip(state: ParentCallReminderState, t: CallsDict, short: { due: string; overdue: string }): AttentionChip | null {
  if (state === "overdue") return { tone: "red", label: short.overdue, full: t.overdue };
  if (state === "due") return { tone: "yellow", label: short.due, full: t.due };
  return null;
}

/**
 * The one caption of a list row, and only when it says something the chip does not: how long ago the
 * parents were last reached («30 дней назад»; `never` — «не звонили» — before the first such call) on a
 * row whose call is due. Students are shared (27.11.2026), so a row names no teacher — who called is
 * in each history entry. Everything else — the dates, the unanswered attempt — is in the row's spoken name
 * and in the history behind the row. Call comments never go into it: a row can be read over a shoulder, a
 * comment only in the opened history.
 */
export function callRowCaption(student: ParentCallStudentOverview, t: CallsDict, never: string, locale: Locale): string | undefined {
  if (student.reminder.state === "ok") return undefined;
  return student.lastReachedAt ? agoLabel(student.reminder.daysSinceAnchor, t, locale) : never;
}

// ───────────────────────────── the day of a call ─────────────────────────────

/** The day choice of the record form, in the site's order: «Сегодня · Вчера · Другая дата». */
export const CALL_DAY_CHOICES: readonly ParentCallDayChoice[] = ["today", "yesterday", "custom"];

/**
 * What «Сохранить» sends as `calledAt` (owner 09.12.2026, 93-sync-teacher-students §3.7 rule 3). Taken when the
 * button is pressed — not when the day was chosen — so «Сегодня» after midnight is the new day. «Сегодня» sends
 * nothing (the server's now); «Вчера» — yesterday at the current time; another day — its noon (today's day —
 * now), as an ISO instant. `ok: false` — «Другая дата» without a day inside the last 60 days.
 */
export function callMomentToSend(
  choice: ParentCallDayChoice,
  customDay: string,
  now: Date = new Date(),
): { ok: true; calledAt: string | undefined } | { ok: false } {
  const moment = parentCallMomentFor(choice, customDay, now);
  if (moment === null) return { ok: false };
  return { ok: true, calledAt: choice === "today" ? undefined : moment.toISOString() };
}

const CALL_DATE_ERRORS: ReadonlySet<AnyApiErrorCode> = new Set<AnyApiErrorCode>(["callDateInvalid", "callDateFuture", "callDateTooOld"]);

/** A refusal of the chosen day (94 R12): its message goes under the day choice, not to the form's notice. */
export function isCallDateError(code: AnyApiErrorCode): boolean {
  return CALL_DATE_ERRORS.has(code);
}

// ───────────────────────────── history ─────────────────────────────

/**
 * Cursor of the first "earlier" request: the oldest entry the overview already carries. Null when the
 * overview holds the whole history (the button shows the total, the overview at most 20 — 06 §7 Q10).
 */
export function earlierHistoryCursor(student: Pick<ParentCallStudentOverview, "history" | "totalCalls">): string | null {
  const last = student.history[student.history.length - 1];
  return last && student.totalCalls > student.history.length ? last.id : null;
}

/** The overview's entries followed by the loaded earlier pages, newest first, each call once. */
export function mergeHistory(shown: readonly ParentCallEntry[], earlierPages: readonly (readonly ParentCallEntry[])[]): ParentCallEntry[] {
  const seen = new Set<string>();
  const merged: ParentCallEntry[] = [];
  for (const entry of [...shown, ...earlierPages.flat()]) {
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    merged.push(entry);
  }
  return merged;
}

/** A call of the journal with the student it was about. */
export type JournalEntry = { entry: ParentCallEntry; studentId: string; studentName: string };

/**
 * The journal of the read-only view: the calls of every student, newest first, assembled from the
 * histories the overview already carries. A student's history is cut at its newest 20, so the journal
 * stops at the newest cut — below it calls of that student would be missing between the others.
 */
export function buildCallJournal(students: readonly ParentCallStudentOverview[]): JournalEntry[] {
  let cutoff = "";
  const entries: JournalEntry[] = [];
  for (const student of students) {
    const oldest = student.history[student.history.length - 1];
    if (oldest && student.totalCalls > student.history.length && oldest.calledAt > cutoff) cutoff = oldest.calledAt;
    for (const entry of student.history) entries.push({ entry, studentId: student.studentId, studentName: student.studentName });
  }
  // ISO instants in UTC compare as strings.
  return entries.filter((row) => row.entry.calledAt >= cutoff).sort((left, right) => (left.entry.calledAt < right.entry.calledAt ? 1 : -1));
}

/** «5 ноября в 18:30» in the user's zone. The spoken form of a history entry. */
export function historyEntryTime(entry: Pick<ParentCallEntry, "calledAt">, locale: Locale, zone: DisplayZone = DEVICE_ZONE): string {
  return formatInZone(entry.calledAt, "dayMonthTime", locale, zone) ?? "";
}

/**
 * The day of a history entry as the eye reads it: «5 нояб.» within the user's current year, «5 ноября
 * 2025» for an older call. The time of day is in the spoken form only.
 */
export function historyEntryDay(entry: Pick<ParentCallEntry, "calledAt">, now: DateInput, locale: Locale, zone: DisplayZone = DEVICE_ZONE): string {
  const sameYear = zonedYear(entry.calledAt, zone) === zonedYear(now, zone);
  return formatInZone(entry.calledAt, sameYear ? "dayMonthShort" : "shortDate", locale, zone) ?? "";
}


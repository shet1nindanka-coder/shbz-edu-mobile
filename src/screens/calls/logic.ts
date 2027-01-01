/**
 * Pure decisions of the parent-calls screen (docs/spec/06-teacher-groups-calls-stats.md §1.4, §4.4, as changed
 * by 93-sync-teacher-students §2.12 and 95-sync-teacher-students §2.1): the texts of a student row, the full
 * namesakes, the day of a recorded call, the paging of the history sheet. No React, no React Native — unit-tested in `tests/calls-logic.test.ts`.
 *
 * Days of the reminder ("today", "3 days ago") are never computed here: they arrive from the server, counted in
 * Moscow calendar days (06 §7 Q11). Dates are shown in the user's zone (owner decision 01.12.2026): every
 * formatter takes the `DisplayZone` of `useI18n().zone`. The day of a call is chosen on the device's own
 * calendar, as the site's browser does (`parentCallMomentFor`).
 */
import type { AnyApiErrorCode } from "@/api/errors";
import type { Locale, ParentCallEntry, ParentCallReminder, ParentCallReminderState, ParentCallStudentOverview } from "@/api/types";
import { LIMITS } from "@/api/types";
import { formatDayMonth, formatInZone, shortDay } from "@/domain/dates";
import { parentCallMomentFor, type ParentCallDayChoice } from "@/domain/parent-call-state";
import type { DateInput } from "@/domain/moscow-time";
import { namesakeIds } from "@/domain/student-list";
import { DEVICE_ZONE, type DisplayZone } from "@/domain/time-zone";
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
export function callMetaParts(
  student: ParentCallStudentOverview,
  t: CallsDict,
  locale: Locale,
  zone: DisplayZone = DEVICE_ZONE,
  /** «Сейчас» of the year rule: a far date has its year. */
  now: DateInput = new Date(),
): string[] {
  const parts: string[] = [];

  if (student.lastReachedAt) {
    parts.push(
      format(t.lastCall, {
        date: formatDayMonth(student.lastReachedAt, locale, zone, now),
        ago: agoLabel(student.reminder.daysSinceAnchor, t, locale),
      }),
    );
  } else {
    parts.push(format(t.noCalls, { date: formatDayMonth(student.studentCreatedAt, locale, zone, now) }));
  }

  if (student.attemptAfterLastReached && student.attemptDaysAgo !== null) {
    parts.push(format(t.attempted, { ago: agoLabel(student.attemptDaysAgo, t, locale) }));
  }

  return parts;
}

/** The meta line as the site prints it. */
export function callMetaLine(student: ParentCallStudentOverview, t: CallsDict, locale: Locale, zone: DisplayZone = DEVICE_ZONE, now: DateInput = new Date()): string {
  return callMetaParts(student, t, locale, zone, now).join(" · ");
}

/** The site's word for a row's state: «Просрочено» / «Пора позвонить». The calm state has none (owner 23.12.2026, 98 O3). */
export function reminderStateLabel(reminder: Pick<ParentCallReminder, "state">, t: CallsDict): string | null {
  if (reminder.state === "overdue") return t.overdue;
  if (reminder.state === "due") return t.due;
  return null;
}

/**
 * The one line above the rows (98 §3.7): «Просрочено: 2 · Пора позвонить: 3». Only while the screen holds a part of the
 * selection — with everybody on it the labels of the rows say the same; zeros are not written, two of them are no line.
 */
export function callsSummaryLine(counts: { overdue: number; due: number; total: number }, shown: number, t: CallsDict): string | null {
  if (counts.total <= shown) return null;
  const parts = [
    counts.overdue > 0 ? format(t.summaryOverdue, { n: counts.overdue }) : null,
    counts.due > 0 ? format(t.summaryDue, { n: counts.due }) : null,
  ].filter((part): part is string => part !== null);
  return parts.length > 0 ? parts.join(" · ") : null;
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

/** The app's own words of a row (`m.calls.row`). */
type RowTexts = { never: string; noAnswer: string; unsaved: string };

/** A calm row whose call comes within so many days says it: tomorrow it is «пора», and it was not to come without a word. */
const SOON_DAYS = 3;

/**
 * The one caption of a list row, and only when it says something the chip does not. On a row whose call is due: how long ago the
 * parents were last reached («30 дней назад»; `never` — «родителям не звонили» — before the first such call), or an unanswered try of today or
 * yesterday: «не звонили» beside the call she had just logged said that it was not.
 *
 * A calm row says what is not as usual, one fact: what was done today («сегодня» is the answer to «Сохранить»), that nobody has
 * answered since the last talk, that they were never called, or that the call comes in `SOON_DAYS`. Whoever is fine stays empty: it is
 * not a column of dates. Empty, «never called» and «called lately» looked the same (Анна).
 *
 * Students are shared (27.11.2026), so a row names no teacher — who called is
 * in each history entry. Everything else — the dates, the unanswered attempt — is in the row's spoken name
 * and in the history behind the row. Call comments never go into it: a row can be read over a shoulder, a
 * comment only in the opened history.
 *
 * A full namesake of another student begins with the login, whatever the state: two «Егор Лебедев» cannot be told
 * apart otherwise, and the call would be written to the wrong one (95 §2.1 item 5; the one exception of design §1a); what every row says follows
 * it. `unsaved` — a call is typed about him and not in the journal.
 *
 * `consentNote` — «согласия ещё нет» of a student whose parent has not answered about the AI (100 §6.7): the call is the moment to ask, the
 * list is where it is chosen whom to call. It is the last part, alone where the row has nothing else to say, and never a chip.
 */
export function callRowCaption(
  student: ParentCallStudentOverview,
  t: CallsDict,
  texts: RowTexts,
  locale: Locale,
  { consentNote, namesake = false, unsaved = false }: { namesake?: boolean; unsaved?: boolean; consentNote?: string } = {},
): string | undefined {
  return [namesake ? student.studentLogin : undefined, callFact(student, t, texts, locale, unsaved), student.consentPending ? consentNote : undefined].filter(Boolean).join(" · ") || undefined;
}

function callFact(
  student: ParentCallStudentOverview,
  t: CallsDict,
  texts: RowTexts,
  locale: Locale,
  unsaved: boolean,
): string | undefined {
  if (unsaved) return texts.unsaved;
  const { state, daysSinceAnchor, daysUntilDue } = student.reminder;
  const calm = state === "ok";
  const reached = student.lastReachedAt ? agoLabel(daysSinceAnchor, t, locale) : null;
  const triedAgo = student.attemptAfterLastReached ? student.attemptDaysAgo : null;
  const tried = triedAgo === null ? null : format(texts.noAnswer, { ago: agoLabel(triedAgo, t, locale) });
  if (!calm) return tried !== null && (triedAgo ?? 0) <= 1 ? tried : (reached ?? texts.never);
  if (tried !== null) return tried;
  if (reached === null) return texts.never;
  return daysSinceAnchor <= 0 || daysUntilDue <= SOON_DAYS ? reached : undefined;
}

/** Ids of the rows whose name another student of the school bears too (`isNamesake`); of an answer without that field — another row on the screen. */
export function callNamesakes(rows: readonly ParentCallStudentOverview[]): ReadonlySet<string> {
  return new Set([...namesakeIds(rows.map((row) => ({ id: row.studentId, name: row.studentName }))), ...rows.filter((row) => row.isNamesake).map((row) => row.studentId)]);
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

/** «5 ноября в 18:30» in the user's zone. The spoken form of a history entry. */
export function historyEntryTime(entry: Pick<ParentCallEntry, "calledAt">, locale: Locale, zone: DisplayZone = DEVICE_ZONE): string {
  return formatInZone(entry.calledAt, "dayMonthTime", locale, zone) ?? "";
}

/**
 * The day of a history entry as the eye reads it: «5 нояб.», a far call «5 нояб. 2025» (one rule of the year for the whole
 * app, `yearMatters`). The time of day is in the spoken form only.
 */
export function historyEntryDay(entry: Pick<ParentCallEntry, "calledAt">, now: DateInput, locale: Locale, zone: DisplayZone = DEVICE_ZONE): string {
  return shortDay(entry.calledAt, locale, zone, now);
}


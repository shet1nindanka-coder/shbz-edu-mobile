// [MOBILE] The order of the homeworks that are done, one for the pupil and for the teacher (test people, round 9): his list went by the day they
// were given, hers by what needs attention, and after a year neither found last week's.

import { shortDay } from "./dates";
import type { DisplayZone } from "./time-zone";
import { format, type Locale } from "@/lib/i18n";

type DoneHomework = { id: string; createdAt: string; deadlineAt: string | null };

/** The day a done homework is known by: its deadline; one without a deadline — the day it was given. */
export function doneDay(homework: Pick<DoneHomework, "createdAt" | "deadlineAt">): string {
  return homework.deadlineAt ?? homework.createdAt;
}

/**
 * That day in a row, «14 дек.». Done before its deadline it says that it is one, «до 30 дек.»: a bare day reads as the day it was done on, and that one had
 * not come yet (Мария, Саша, round 9). `by` — `m.common.deadline.date`.
 */
export function doneDayText(homework: Pick<DoneHomework, "createdAt" | "deadlineAt">, { now, by, locale, zone }: { now: number; by: string; locale: Locale; zone: DisplayZone }): string {
  const day = shortDay(doneDay(homework), locale, zone, now);
  return homework.deadlineAt !== null && Date.parse(homework.deadlineAt) > now ? format(by, { date: day }) : day;
}

/** The newest `doneDay` first; of one instant — by id, so that two rows never change places. */
export function byNewestDone(left: DoneHomework, right: DoneHomework): number {
  return Date.parse(doneDay(right)) - Date.parse(doneDay(left)) || (left.id < right.id ? -1 : left.id > right.id ? 1 : 0);
}

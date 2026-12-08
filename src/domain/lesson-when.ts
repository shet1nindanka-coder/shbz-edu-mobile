/**
 * When a lesson is, in one short line for the overview cards: «Урок сегодня в 17:00», «Урок завтра в
 * 16:00», «Урок 24 ноября в 16:00» — or «Урок идёт сейчас». Calendar days and the time are the reader's (the device zone). Pure.
 */
import { formatInZone } from "@/domain/dates";
import type { DateInput } from "@/domain/moscow-time";
import { DEVICE_ZONE, calendarDaysBetweenZoned, type DisplayZone } from "@/domain/time-zone";
import { format, type Locale } from "@/lib/i18n";

export type LessonWhenCopy = { lessonNow: string; lessonToday: string; lessonTomorrow: string; lessonOn: string };

export function lessonWhen(startsAt: DateInput, running: boolean, now: number, locale: Locale, copy: LessonWhenCopy, zone: DisplayZone = DEVICE_ZONE): string {
  if (running) return copy.lessonNow;
  const time = formatInZone(startsAt, "time", locale, zone) ?? "";
  const days = calendarDaysBetweenZoned(now, startsAt, zone);
  if (days <= 0) return format(copy.lessonToday, { time });
  if (days === 1) return format(copy.lessonTomorrow, { time });
  return format(copy.lessonOn, { date: formatInZone(startsAt, "dayMonth", locale, zone) ?? "", time });
}

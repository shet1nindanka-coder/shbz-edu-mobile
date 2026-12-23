/**
 * The one caption of a homework row (docs/design/glass-over-paper.md §7, principles 2 – 3): its deadline in
 * the shortest wording that is still exact — «сегодня до 23:59», «до завтра, 23:59», «до пятницы», «до 20
 * ноября» (a far one with its year, 98 §3.6) — and, when it has passed, «просрочено 2 дня», which is the only caption that asks for attention.
 * Calendar days and the time are the reader's (the device zone, as on the site). Pure.
 */
import { formatDayMonth, formatInZone } from "@/domain/dates";
import { homeworkDaysLeft } from "@/domain/homework-deadline";
import { toEpochMs, type DateInput } from "@/domain/moscow-time";
import { DEVICE_ZONE, calendarDaysBetweenZoned, zonedParts, type DisplayZone } from "@/domain/time-zone";
import { format, plural, type Locale } from "@/lib/i18n";

/** `m.common.deadline`. */
export type DeadlineCaptionCopy = {
  none: string;
  done: string;
  today: string;
  tomorrow: string;
  /** «до {weekday}»; `weekdays` are in the case that wording needs, Monday first. */
  weekday: string;
  weekdays: readonly string[];
  date: string;
  overdueToday: string;
  overdue: string;
  dayForms: readonly string[];
};

export type DeadlineCaption = {
  text: string;
  /** The deadline has passed and the homework is not done: the caption is drawn in the status red. */
  attention: boolean;
  /**
   * A day or less is left (`homeworkDaysLeft(…).urgent`, the site's «осталось N дней» in the warning
   * colour): the student's caption is drawn in the status yellow (93-sync-student §2.4, 94 R25).
   */
  urgent: boolean;
};

export function deadlineCaption(
  deadlineAt: DateInput | null | undefined,
  done: boolean,
  now: number,
  locale: Locale,
  copy: DeadlineCaptionCopy,
  zone: DisplayZone = DEVICE_ZONE,
): DeadlineCaption {
  if (done) return { text: copy.done, attention: false, urgent: false };
  if (deadlineAt === null || deadlineAt === undefined || deadlineAt === "") return { text: copy.none, attention: false, urgent: false };
  const deadline = toEpochMs(deadlineAt);
  if (Number.isNaN(deadline)) return { text: copy.none, attention: false, urgent: false };
  const time = formatInZone(deadline, "time", locale, zone) ?? "";

  if (deadline < now) {
    const days = calendarDaysBetweenZoned(deadline, now, zone);
    return {
      text: days < 1 ? copy.overdueToday : format(copy.overdue, { days: plural(locale, days, copy.dayForms) }),
      attention: true,
      urgent: false,
    };
  }

  const urgent = homeworkDaysLeft(new Date(deadline), new Date(now), zone, false)?.urgent === true;
  const days = calendarDaysBetweenZoned(now, deadline, zone);
  if (days === 0) return { text: format(copy.today, { time }), attention: false, urgent };
  if (days === 1) return { text: format(copy.tomorrow, { time }), attention: false, urgent };
  if (days < 7) {
    return { text: format(copy.weekday, { weekday: copy.weekdays[zonedParts(deadline, zone).weekday] ?? "" }), attention: false, urgent };
  }
  return { text: format(copy.date, { date: formatDayMonth(deadline, locale, zone, now) }), attention: false, urgent };
}

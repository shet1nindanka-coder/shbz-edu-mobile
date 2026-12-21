// Pure rules of the «Огонёк и ритм» block (docs/spec/02-student-study.md S1, §4.3, §4.4): the texts of
// the hero and the two panels, the seven week cells. No React.
import type { StudentStreak } from "@/api/types";
import { getStudentStreakColorMeta } from "@/domain/student-streak-colors";
import { getDayOfWeekIndex } from "@/domain/week-buckets";
import { format, plural, type Locale } from "@/lib/i18n";

/** `dict.student.weekly` fields the block reads. */
export type WeeklyCopy = {
  dayForms: readonly string[];
  solvedForms: readonly string[];
  noSolvedToday: string;
  goalDays: string;
  maxColor: string;
  goalHint: string;
  streakHeadline: string;
  igniteFirst: string;
  weekSolved: string;
  weekEmpty: string;
  dayActiveAria: string;
  dayEmptyAria: string;
};

// Moved to `@/domain/student-streak` so the app bar's streak pill reads the same day as the home widget.
export { streakForDay } from "@/domain/student-streak";

export type StreakTexts = {
  /** «3 дня подряд» / «Зажги первый день». */
  headline: string;
  /** «2 номера» / «Без закрытых номеров». */
  solvedToday: string;
  /** «до 10 дней подряд» (the next colour threshold) / «Максимальный цвет». */
  goalTitle: string;
  /** «Тогда огонёк сменит цвет»; null at the top colour. */
  goalHint: string | null;
  /** «За последние 7 дней: решено 5.» / «За последние 7 дней отметок нет.» */
  weekSummary: string;
};

export function streakTexts(streak: StudentStreak, copy: WeeklyCopy, locale: Locale): StreakTexts {
  const meta = getStudentStreakColorMeta(streak.currentStreak);
  return {
    headline:
      streak.currentStreak > 0
        ? format(copy.streakHeadline, { days: plural(locale, streak.currentStreak, copy.dayForms) })
        : copy.igniteFirst,
    solvedToday: streak.solvedToday > 0 ? plural(locale, streak.solvedToday, copy.solvedForms) : copy.noSolvedToday,
    // The goal is the next colour threshold: «до 10 дней подряд» (site `student-weekly-activity.tsx`).
    goalTitle: meta.nextThreshold
      ? format(copy.goalDays, { days: plural(locale, meta.nextThreshold, copy.dayForms) })
      : copy.maxColor,
    goalHint: meta.nextThreshold ? copy.goalHint : null,
    // SYNC-TODO(student): «решено N, с ошибками M» (`weekSolvedWithMistakes`) once the streak carries
    // `mistakesThisWeek` (93-sync-student §2.7); until then every closed number counts as solved.
    weekSummary: streak.solvedThisWeek === 0 ? copy.weekEmpty : format(copy.weekSolved, { solved: streak.solvedThisWeek }),
  };
}

export type WeekCell = {
  /** Moscow day key. */
  date: string;
  /** Short weekday in the UI language, derived from the date (the response's `dayLabel` is ignored). */
  label: string;
  /** Problems closed that day. */
  count: number;
  active: boolean;
  /** The last entry of the rolling window. */
  isToday: boolean;
  accessibilityLabel: string;
};

/** The seven cells of the rolling week, oldest first; the last one is today. */
export function weekCells(streak: StudentStreak, weekdaysShort: readonly string[], copy: WeeklyCopy): WeekCell[] {
  const todayDate = streak.dailyActivity.at(-1)?.date;
  return streak.dailyActivity.map((day) => {
    const label = weekdaysShort[getDayOfWeekIndex(day.date)] ?? "";
    const active = day.count > 0;
    return {
      date: day.date,
      label,
      count: day.count,
      active,
      isToday: day.date === todayDate,
      accessibilityLabel: active
        ? format(copy.dayActiveAria, { day: label, count: day.count })
        : format(copy.dayEmptyAria, { day: label }),
    };
  });
}

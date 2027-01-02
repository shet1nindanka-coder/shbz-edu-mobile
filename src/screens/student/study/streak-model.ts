// Pure rules of the week card of the overview (docs/spec/02-student-study.md S1, §4.3, §4.4; 93-sync-student
// §2.7): the figures «решено N · с ошибками M», the texts of the streak and the goal, the seven week cells. No React.
import type { StudentStreak } from "@/api/types";
import { getStudentStreakColorMeta } from "@/domain/student-streak-colors";
import { getDayOfWeekIndex } from "@/domain/week-buckets";
import { format, plural, type Locale } from "@/lib/i18n";

/** `dict.student.weekly` fields the block reads. */
export type WeeklyCopy = {
  dayForms: readonly string[];
  solvedTodayForms: readonly string[];
  noSolvedToday: string;
  goalDays: string;
  maxColor: string;
  goalHint: string;
  keepAlive: string;
  igniteToday: string;
  teacherMarksCount: string;
  streakHeadline: string;
  igniteFirst: string;
  weekSolved: string;
  weekSolvedWithMistakes: string;
  weekEmpty: string;
  dayActiveAria: string;
  dayEmptyAria: string;
};

// Moved to `@/domain/student-streak` so the app bar's streak pill reads the same day as the home widget.
export { streakForDay } from "@/domain/student-streak";

/** What lights the flame (`igniteToday`) and what keeps it (`keepAlive`), for this student. */
export type FlameTexts = Pick<WeeklyCopy, "keepAlive" | "igniteToday">;

/**
 * With the AI — a NEW number (`ofNew`; [MOBILE], 102 · 5.6): the check of a homework writes nothing when the mark stays what it was, so a number that is
 * counted already, handed in once more, left the flame out under the site's «Сдай ДЗ на проверку … — огонёк загорится». While nothing is left to hand
 * in — a number at a lesson (`atLesson`): there a mark is written anew, also of an old one. Without the AI (site `byTeacher`) a solution alone neither
 * lights the flame nor keeps it: the mark of the teacher does, at a lesson as well.
 */
export function flameTexts(
  weekly: { keepAliveTeacher: string; igniteTeacher: string },
  { ofNew, atLesson }: { ofNew: FlameTexts; atLesson: FlameTexts },
  { hasHomework, byTeacher }: { hasHomework: boolean; byTeacher: boolean },
): FlameTexts {
  if (byTeacher) return { keepAlive: weekly.keepAliveTeacher, igniteToday: weekly.igniteTeacher };
  return hasHomework ? ofNew : atLesson;
}

export type StreakTexts = {
  /** «3 дня подряд» / «Зажги первый день». */
  headline: string;
  /** «Сегодня сделано 2 номера» / «Сегодня пока ни одного номера»: spoken with the goal, drawn by today's bar. */
  solvedToday: string;
  /** «Цель — 10 дней подряд» (the next colour threshold) / «Максимальный цвет». */
  goalTitle: string;
  /** «Тогда огонёк сменит цвет»; null at the top colour. */
  goalHint: string | null;
  /**
   * While nothing is closed today: what keeps the flame alive (`keepAlive`) or lights it (`igniteToday`) — the
   * owner's always-on line (09.12.2026); null once something is closed today (the goal shows instead).
   */
  todayAction: string | null;
  /**
   * The site's week sentence: «За 7 дней решено 5, с ошибками 2» / «За 7 дней решено 5» / «За 7 дней ни одного номера» —
   * the accessible name of the card's title; the last one is the title itself.
   */
  weekSummary: string;
};

/** The two figures of the week (93-sync-student §2.7): «решено» = green only, «с ошибками» = the yellow part. */
export type WeekFigures = { solved: number; mistakes: number };

/**
 * `solvedThisWeek` counts green and yellow together; the week shows them apart (owner 09.12.2026). A cached
 * streak from before the field (`mistakesThisWeek` missing) counts every closed number as solved, as the site does.
 */
export function weekFigures(streak: Pick<StudentStreak, "solvedThisWeek" | "mistakesThisWeek">): WeekFigures {
  const mistakes = Math.min(Math.max(0, streak.mistakesThisWeek ?? 0), streak.solvedThisWeek);
  return { solved: Math.max(0, streak.solvedThisWeek - mistakes), mistakes };
}

export function streakTexts(streak: StudentStreak, copy: WeeklyCopy, locale: Locale): StreakTexts {
  const meta = getStudentStreakColorMeta(streak.currentStreak);
  const week = weekFigures(streak);
  return {
    headline:
      streak.currentStreak > 0
        ? format(copy.streakHeadline, { days: plural(locale, streak.currentStreak, copy.dayForms) })
        : copy.igniteFirst,
    solvedToday: streak.solvedToday > 0 ? plural(locale, streak.solvedToday, copy.solvedTodayForms) : copy.noSolvedToday,
    // The goal is the next colour threshold: «Цель — 10 дней подряд» (site `student-weekly-activity.tsx`).
    goalTitle: meta.nextThreshold
      ? format(copy.goalDays, { days: plural(locale, meta.nextThreshold, copy.dayForms) })
      : copy.maxColor,
    goalHint: meta.nextThreshold ? copy.goalHint : null,
    todayAction: streak.solvedToday > 0 ? null : streak.currentStreak > 0 ? copy.keepAlive : copy.igniteToday,
    weekSummary:
      streak.solvedThisWeek === 0
        ? copy.weekEmpty
        : week.mistakes > 0
          ? format(copy.weekSolvedWithMistakes, { solved: week.solved, mistakes: week.mistakes })
          : format(copy.weekSolved, { solved: week.solved }),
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

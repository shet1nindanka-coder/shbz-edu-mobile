// Pure rules of the «Об ученике» segment (the site's `components/student-overview-view.tsx`): how the facts
// of `buildStudentOverview` read. "N days ago" is counted in the device zone (the site shows dates in the
// reader's zone). No React — unit-tested in tests/teacher-about-logic.test.ts.
import type { OverviewHomeworkState, StudentOverviewDto } from '@/api/types';
import { joinCounts } from '@/domain/join-counts';
import { calendarDaysBetweenZoned, type DisplayZone } from '@/domain/time-zone';
import { format, plural, type Dictionary, type Locale } from '@/lib/i18n';

type AboutDict = Dictionary['students']['about'];
type AiProfileDict = Dictionary['students']['aiProfile'];

/** «сегодня» / «вчера» / «3 дня назад» of an instant, in the device zone. */
export function daysAgoText(at: string, now: number, zone: DisplayZone, t: AboutDict, locale: Locale): string {
  const days = calendarDaysBetweenZoned(at, now, zone);
  if (days <= 0) return t.today;
  return days === 1 ? t.yesterday : format(plural(locale, days, t.daysAgoForms), { n: days });
}

/** Mistakes named plainly («путает или теряет знак — 3»); a kind without a label is skipped (the site's rule). */
export function overviewMistakes(mistakes: StudentOverviewDto['weak']['mistakes'], t: AboutDict): { label: string; n: number }[] {
  const labels: Record<string, string | undefined> = t.weak.kinds;
  return mistakes.flatMap((mistake) => {
    const label = labels[mistake.kind];
    return label ? [{ label, n: mistake.count }] : [];
  });
}

export type HomeworkChip = {
  label: string;
  tone: 'red' | 'green' | 'yellow' | 'muted';
};

/** The chip after a recent homework: overdue wins over its state. */
export function overviewHomeworkChip(homework: { state: OverviewHomeworkState; overdue: boolean }, t: AboutDict): HomeworkChip {
  if (homework.overdue) return { label: t.current.state.overdue, tone: 'red' };
  const tone = homework.state === 'done' ? 'green' : homework.state === 'partial' ? 'yellow' : 'muted';
  return { label: t.current.state[homework.state], tone };
}

/**
 * The result line of a recent lesson: the results once any is marked — with how many numbers still have no mark («…
 * · без отметки 5»: an unmarked one is not «не решено», 95 §2.6 item 3) — else «итоги ещё не отмечены». The student was there
 * but got no numbers (everything was solved on the board) — «без номеров» (99 §7.5).
 */
export function overviewLessonResult(lesson: StudentOverviewDto['current']['lessons'][number], t: AboutDict): string {
  if (lesson.total === 0) return t.current.lessonNoNumbers;
  if (lesson.total === lesson.unmarked) return format(t.current.lessonUnmarked, { total: lesson.total });
  const result = format(t.current.lessonResult, {
    counts: joinCounts([
      [lesson.solved, t.counts.solved],
      [lesson.partial, t.counts.yellow],
      [lesson.notSolved, t.counts.red],
      [lesson.skipped, t.counts.skipped],
    ]),
    total: lesson.total,
  });
  return lesson.unmarked > 0 ? `${result} · ${format(t.current.lessonPartlyMarked, { n: lesson.unmarked })}` : result;
}

/**
 * What else a lesson was about: the topics its name does not say already («Индивидуальное · Квадратные функции»: the
 * same words twice read as a mistake).
 */
export function lessonExtraTopics(lesson: Pick<StudentOverviewDto['current']['lessons'][number], 'nameNearTime' | 'topics'>): string[] {
  const name = lesson.nameNearTime ?? '';
  return lesson.topics.filter((topic) => !name.includes(topic));
}

/** Heights of the four week bars (3..max px), the current week last — the site's 40 px column. */
export function weekBarHeights(solvedByWeek: readonly number[], max: number): number[] {
  const top = Math.max(1, ...solvedByWeek);
  return solvedByWeek.map((count) => Math.max(3, Math.round((count / top) * max)));
}

/** Options of the speed select: «Не указана» ("") and 1..10. */
export function speedOptions(t: AiProfileDict): { value: string; label: string }[] {
  return [
    { value: '', label: t.speedNotSet },
    ...Array.from({ length: 10 }, (_, index) => ({
      value: String(index + 1),
      label: format(t.speedOf, { n: index + 1 }),
    })),
  ];
}

/** The note as the API takes it: trimmed, empty → null. */
export function aiNoteValue(note: string): string | null {
  const trimmed = note.trim();
  return trimmed ? trimmed : null;
}

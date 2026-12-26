// Pure rules of the «Об ученике» segment (the site's `components/student-overview-view.tsx`): how the facts
// of `buildStudentOverview` read. "N days ago" is counted in the device zone (the site shows dates in the
// reader's zone). No React — unit-tested in tests/teacher-about-logic.test.ts.
import type { OverviewHomeworkState, StudentOverviewDto, TeacherHomeworkAssignment } from '@/api/types';
import { homeworkAssignmentLabel } from '@/domain/homework-label';
import { joinCounts } from '@/domain/join-counts';
import { speedScale } from '@/domain/speed-scale';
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

/**
 * What stands under the bar of a topic and at a homework: «решено 1, с ошибками 3, не решено 2 · из 8» — the names of the bar's
 * colours, as at the lessons of the same card. The one sum «решено 4 из 8» stood under a bar that was mostly yellow. Nothing
 * marked yet — the site's «решено 0 из 8».
 */
export function markedCounts(marks: { green: number; yellow: number; red: number; total: number }, t: AboutDict, ofTotal: string): string {
  if (marks.green + marks.yellow + marks.red === 0) return format(t.current.homeworkResult, { solved: 0, total: marks.total });
  const counts = joinCounts([
    [marks.green, t.counts.solved],
    [marks.yellow, t.counts.yellow],
    [marks.red, t.counts.red],
  ]);
  return format(ofTotal, { counts, total: marks.total });
}

/** Heights of the four week bars (3..max px), the current week last — the site's 40 px column. */
export function weekBarHeights(solvedByWeek: readonly number[], max: number): number[] {
  const top = Math.max(1, ...solvedByWeek);
  return solvedByWeek.map((count) => Math.max(3, Math.round((count / top) * max)));
}

/** Options of the speed select: «Не указана» ("") and the scale 1..10, whose ends say which one is fast. */
export function speedOptions(t: AiProfileDict, ends: { slow: string; fast: string }): { value: string; label: string; shortLabel?: string }[] {
  return [{ value: '', label: t.speedNotSet }, ...speedScale({ of: t.speedOf, ...ends }).map((option) => ({ ...option, value: String(option.value) }))];
}

/** The note as the API takes it: trimmed, empty → null. */
export function aiNoteValue(note: string): string | null {
  const trimmed = note.trim();
  return trimmed ? trimmed : null;
}

/**
 * What the last homework of the overview are called on «ДЗ» — «ДЗ 2 · Производная и исследование функций» or the teacher's own
 * title — by the moment they were issued: the overview knows them by their topics alone, and two of one topic read the same.
 */
export function homeworkNames(assignments: readonly Pick<TeacherHomeworkAssignment, 'title' | 'orderInTopic' | 'mainTopicTitle' | 'createdAt'>[], locale: Locale): ReadonlyMap<number, string> {
  return new Map(assignments.map((assignment) => [Date.parse(assignment.createdAt), homeworkAssignmentLabel(assignment, locale)]));
}

/** The words of `m.common.noteState`. */
export type ProfileFieldState = 'saving' | 'saved' | 'queued' | 'retrying';

/**
 * What stands beside the name of a field of «Заметка и скорость», only once it has been touched. `waiting` — the very value waits on the
 * device; `settled` — the server has it. Between two letters it is neither, and nothing is said; a refusal is said under the field.
 */
export function profileFieldState({
  touched,
  refused,
  waiting,
  settled,
  sending,
  online,
}: {
  touched: boolean;
  refused: boolean;
  waiting: boolean;
  settled: boolean;
  sending: boolean;
  online: boolean;
}): ProfileFieldState | null {
  if (!touched || refused) return null;
  // Without a connection a try that has begun stands still: it is not «Сохраняем…».
  if (waiting) return !online ? 'queued' : sending ? 'saving' : 'retrying';
  return settled ? 'saved' : null;
}

/**
 * How far a page is scrolled for a card of it to stand whole above `bottom` — the edge of the dock in the window; `top` is where the
 * scroller begins there, `y` where the card lies in its content. A card higher than that room is shown from its top.
 */
export function offsetToShow(card: { y: number; height: number }, { top, bottom }: { top: number; bottom: number }, margin = 0): number {
  return Math.max(0, Math.min(card.y - margin, top + card.y + card.height + margin - bottom));
}

import type { LessonBoardModel } from '@/api/types';
import type { ClassOverview } from '@/domain/lesson-class-overview';
import { keepTogether } from '@/domain/keep-together';
import { describePlannedStart, formatMinutesSpan, lessonClockElapsed, lessonClockLeft, lessonLiveClock } from '@/domain/lesson-live-panel';
import { lessonClosesAt } from '@/domain/lesson-status';
import { format, plural, useI18n } from '@/i18n';

import { isEntryWindow, seatsLine } from './board-logic';

export type LessonClockView = {
  /** «Осталось 67 из 90 мин»; the value the eye looks for is in `strong`. */
  text: string;
  /** The part of `text` drawn in ink («67»); null — the line is one muted caption. */
  strong: string | null;
  /** Fill of the time bar, 0–100; null — no bar (the lesson does not run by schedule). */
  progress: number | null;
  /** «Время занятия, прошло 23 из 90 мин». */
  progressLabel: string;
  /** The one figure on the right: what waits for a mark, else how much counts as done; the places of an open lesson in the entry window. */
  figure: string | null;
  /** …and in words, with what is not drawn. */
  figureLabel: string | null;
};

/**
 * The line above the class (95-sync-lessons §2.4.1): one phrase about the time and one figure about the class, over the
 * time bar. The minutes come from the board's own clock, so a row's «12 мин без сдач» and «осталось» never disagree.
 * Null before the lesson: its day and time are in the header, and there is nothing to say about the class yet (98 §3.7).
 */
export function useLessonClock(lesson: LessonBoardModel, overview: ClassOverview, now: number): LessonClockView | null {
  const { dict, m, locale, zone } = useI18n();
  const t = dict.planner.lessonBoard;
  const live = t.live;
  if (lesson.status === 'PLANNED') return null;
  // The line stands on its own above the class, so it starts with a capital; the site's phrases stand after its chip.
  const sentence = (text: string) => text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);

  let text: string;
  let strong: string | null = null;
  let progress: number | null = null;
  let progressLabel = live.timeBar;

  const start = lesson.startsAt ? new Date(lesson.startsAt) : null;
  if (lesson.status === 'ACTIVE' && start && isEntryWindow(lesson, now)) {
    const { until } = describePlannedStart(start, new Date(now), locale, live, zone);
    strong = until ? keepTogether(until) : null;
    text = strong ? `${live.openEarlyLabel} · ${format(live.startsIn, { until: strong })}` : live.openEarlyLabel;
  } else if (lesson.status === 'ACTIVE' && start) {
    const clock = lessonLiveClock(start, lesson.durationMinutes, new Date(now));
    progress = clock.progress * 100;
    progressLabel = `${live.timeBar}, ${lessonClockElapsed(clock, live)}`;
    if (!clock.ended) {
      const left = lessonClockLeft(clock, live);
      text = format(left.template, { left: left.left, total: left.total });
      strong = left.left;
    } else {
      const closesAt = lessonClosesAt(lesson);
      const overtime = closesAt ? Math.max(0, Math.ceil((closesAt.getTime() - now) / 60_000)) : 0;
      strong = overtime > 0 ? formatMinutesSpan(overtime, live) : null;
      text = strong ? format(live.clockOvertime, { left: strong }) : live.clockTimeUp;
    }
  } else {
    // After the lesson, and a running one without a schedule: when it was is in the header.
    text = dict.planner.lessonStatus[lesson.status];
  }

  let figure: string | null = null;
  let figureLabel: string | null = null;
  const group = lesson.participants.length >= 2;
  if (!isEntryWindow(lesson, now) && group && overview.total > 0) {
    // [MOBILE] (102 · 3.2) As in the rows, and the same while the lesson runs and after it: what counts, not what is marked (`overview.marked` of the
    // site's port is not read).
    const counted = format(m.planner.lessonBoard.countedTotal, { count: format(t.overview.count, { done: overview.solved, total: overview.total }) });
    const awaiting = overview.awaiting > 0 ? plural(locale, overview.awaiting, m.planner.lessonBoard.awaitingForms) : null;
    figure = awaiting ?? counted;
    figureLabel = awaiting ? `${awaiting}, ${counted}` : counted;
  } else if (lesson.status !== 'FINISHED' && lesson.isOpen) {
    const taken = lesson.participants.length;
    figure = lesson.capacity !== null ? format(m.planner.schedule.seatsShort, { taken, capacity: lesson.capacity }) : null;
    figureLabel = seatsLine(lesson, dict.schedule.card);
  }

  return { text: sentence(text), strong, progress, progressLabel, figure, figureLabel };
}

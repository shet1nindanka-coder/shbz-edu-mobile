import type { LessonBoardModel } from '@/api/types';
import type { ClassOverview } from '@/domain/lesson-class-overview';
import { describePlannedStart, formatMinutesSpan, lessonClockElapsed, lessonClockLeft, lessonLiveClock } from '@/domain/lesson-live-panel';
import { lessonClosesAt } from '@/domain/lesson-status';
import { format, useI18n } from '@/i18n';

import { rowDateTime } from '../shared/row-date';
import { isEntryWindow, needsSchedule } from './board-logic';

export type LessonClockView = {
  /** «Осталось 67 из 90 мин»; the value the eye looks for is in `strong`. */
  text: string;
  /** The part of `text` drawn in ink («67»); null — the line is one muted caption. */
  strong: string | null;
  /** Fill of the time bar, 0–100; null — no bar (the lesson does not run by schedule). */
  progress: number | null;
  /** «Время занятия, прошло 23 из 90 мин». */
  progressLabel: string;
  /** The one figure on the right: what waits for a mark, else how much is marked / solved; the places of an open lesson before it. */
  figure: string | null;
  /** …and in words, with what is not drawn. */
  figureLabel: string | null;
};

/**
 * The line above the class (95-sync-lessons §2.4.1): one phrase about the time and one figure about the class, over the
 * time bar. The minutes come from the board's own clock, so a row's «12 мин без сдач» and «осталось» never disagree.
 * Null while the lesson waits for its time: the card with the date field right above says exactly that.
 */
export function useLessonClock(lesson: LessonBoardModel, overview: ClassOverview, now: number): LessonClockView | null {
  const { dict, m, locale, zone } = useI18n();
  const t = dict.planner.lessonBoard;
  const live = t.live;
  if (needsSchedule(lesson)) return null;
  // The line stands on its own above the class, so it starts with a capital; the site's phrases stand after its chip.
  const sentence = (text: string) => text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);

  let text: string;
  let strong: string | null = null;
  let progress: number | null = null;
  let progressLabel = live.timeBar;

  const start = lesson.startsAt ? new Date(lesson.startsAt) : null;
  if (lesson.status === 'ACTIVE' && start && isEntryWindow(lesson, now)) {
    const { until } = describePlannedStart(start, new Date(now), locale, live, zone);
    strong = until;
    text = until ? `${live.openEarlyLabel} · ${until}` : live.openEarlyLabel;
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
    // Before the lesson and after it: when it is, or «время не назначено» of a finished one, which has no date field to
    // show it (93-sync-lessons §2.7.1).
    text = lesson.startsAt ? rowDateTime(lesson.startsAt, now, locale, zone) : lesson.status === 'ACTIVE' ? dict.planner.lessonStatus.ACTIVE : dict.planner.common.noTimeShort;
  }

  let figure: string | null = null;
  let figureLabel: string | null = null;
  const group = lesson.participants.length >= 2;
  if (lesson.status !== 'PLANNED' && !isEntryWindow(lesson, now) && group && overview.total > 0) {
    const count = (done: number) => format(t.overview.count, { done, total: overview.total });
    const marked =
      lesson.status === 'ACTIVE' ? format(t.overview.marked, { count: count(overview.marked) }) : format(t.overview.solvedTotal, { count: count(overview.solved) });
    const awaiting = overview.awaiting > 0 ? format(t.overview.awaitingTotal, { n: overview.awaiting }) : null;
    figure = awaiting ?? marked;
    figureLabel = awaiting ? `${awaiting}, ${marked}` : marked;
  } else if (lesson.status !== 'FINISHED' && lesson.isOpen) {
    const taken = lesson.participants.length;
    figure = lesson.capacity !== null ? format(m.planner.schedule.seatsShort, { taken, capacity: lesson.capacity }) : null;
    figureLabel =
      lesson.capacity !== null ? format(dict.schedule.card.seats, { taken, capacity: lesson.capacity }) : format(dict.schedule.card.seatsUnlimited, { taken });
  }

  return { text: sentence(text), strong, progress, progressLabel, figure, figureLabel };
}

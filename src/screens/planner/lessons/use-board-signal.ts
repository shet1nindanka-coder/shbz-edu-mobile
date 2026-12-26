import { useResultNames, type LessonResultNames } from '@/components/lessons';
import { attendanceLabelFor } from '@/domain/attendance';
import { formatClockTime } from '@/domain/dates';
import { describeSegments, formatLessonTopics, type ClassOverviewRow, type ClassOverviewSegment } from '@/domain/lesson-class-overview';
import { formatMinutesSpan } from '@/domain/lesson-live-panel';
import type { DerivedLessonStatus } from '@/domain/lesson-status';
import { format, plural, useI18n } from '@/i18n';
import type { TextProps } from '@/ui';

import { isDrawnSignal, type BoardSignal, type PresenceLine } from './board-logic';

export type SignalView = {
  text: string;
  color: TextProps['color'];
  /** «Подойти сейчас»: bold, and «срочно» is spoken before it — a screen reader does not see the red. */
  urgent: boolean;
  /** Drawn as the last line of the row; the others are only spoken. */
  drawn: boolean;
  /** The signal says by itself that the student is not here. */
  tellsAbsence: boolean;
};

export type ClassRowView = {
  /**
   * «Логарифмы» and «и ещё 1» apart: the topic is cut, the rest never is. `note` — «входа не было» of one who never came to a lesson
   * that is over; with it nothing is cut, the topic goes to a line of its own.
   */
  topic: { note: string | null; topic: string; more: string | null } | null;
  /** The figure on the right: marked / solved of all, the number of problems before the lesson; null — no numbers. */
  figure: string | null;
  /** The figure counts solved numbers (a finished lesson): the check of «решено» stands before it. */
  solved: boolean;
  signal: SignalView | null;
  /** Everything the row shows and does not show, in words. */
  label: string[];
};

/**
 * Words of the class on the lesson board (95-sync-lessons §2.4.2; the site's `signalView`). One signal per student and
 * only when the teacher is needed: red — come up now, yellow — keep an eye on, ink — the move is the teacher's. The row,
 * the student's sheet and the tablet panel say the same words with the same minutes.
 */
export function useBoardSignals() {
  const { dict, m, locale, zone } = useI18n();
  const t = dict.planner.lessonBoard;
  const overview = t.overview;
  const namesOf = useResultNames();

  const segmentLabel = (segment: ClassOverviewSegment, names: LessonResultNames): string => {
    if (segment === 'awaiting') return overview.segmentAwaiting;
    if (segment === 'checking') return overview.segmentChecking;
    if (segment === 'empty') return overview.segmentEmpty;
    return names[segment];
  };

  const signalView = (signal: BoardSignal, row: Pick<ClassOverviewRow, 'present' | 'joinedAt' | 'studentName' | 'total'>): SignalView | null => {
    const drawn = isDrawnSignal(signal);
    const quiet = { color: 'textMuted', urgent: false, drawn, tellsAbsence: false } as const;
    switch (signal?.kind) {
      case 'planFailed':
        // Only of an empty set (`boardSignal`); the reason is the red notice of the student's sheet.
        return { text: m.planner.planState.pickFailed, color: 'redText', urgent: true, drawn, tellsAbsence: false };
      case 'planPending':
        // The row spins instead.
        return { ...quiet, text: t.aiSelecting };
      case 'idleAlert':
      case 'idleWarn': {
        const urgent = signal.kind === 'idleAlert';
        return {
          text: format(row.present ? overview.idle : overview.idleAbsent, { time: formatMinutesSpan(signal.minutes, t.live) }),
          color: urgent ? 'redText' : 'yellowText',
          urgent,
          drawn,
          tellsAbsence: !row.present,
        };
      }
      case 'awaiting':
        return {
          text: plural(locale, signal.count, overview.awaitingForms),
          color: signal.urgent ? 'redText' : 'textStrong',
          urgent: signal.urgent,
          drawn,
          tellsAbsence: false,
        };
      case 'noNumbers':
        return { ...quiet, text: overview.noNumbers, color: 'textStrong' };
      case 'checking':
        return { ...quiet, text: plural(locale, signal.count, overview.checkingForms) };
      case 'allMarked':
        return { ...quiet, text: overview.allMarked };
      case 'away':
        // The teacher said himself that the student is not here: the words of the attendance chip.
        return { ...quiet, text: attendanceLabelFor(dict.planner.attendance.labels[signal.attendance], row.studentName), tellsAbsence: row.joinedAt === null };
      default:
        // `solved` is the figure on the right; «пока без сдач» and «сданное отмечено» are the scale itself.
        return null;
    }
  };

  const presenceText = (line: PresenceLine): string | null => {
    if (!line) return null;
    if (line.kind === 'notOpened') return t.notOpened;
    return format(line.kind === 'inClass' ? t.inClassSince : overview.joinedFinished, { time: formatClockTime(line.at, locale, zone) });
  };

  const rowView = (row: ClassOverviewRow, signal: BoardSignal, status: DerivedLessonStatus): ClassRowView => {
    const live = status === 'ACTIVE';
    const finished = status === 'FINISHED';
    const view = signalView(signal, row);
    const topics = formatLessonTopics(row.topics, t.topicMore);
    // Who never came: «входа не было» stands before the topic.
    const absentNote = finished && !row.present ? overview.notOpenedFinished : null;
    const topic = topics || absentNote ? { note: absentNote, topic: topics?.topic ?? '', more: topics?.more ?? null } : null;

    const solved = [...row.main, ...row.extra].filter((segment) => segment === 'SOLVED' || segment === 'PARTIAL').length;
    const done = live ? row.marked : solved;
    const figure = row.total === 0 ? null : live || finished ? `${done}/${row.total}` : String(row.total);
    const count = format(overview.count, { done, total: row.total });
    // In words: the «3/7» the eye reads would be spoken as a fraction.
    const figureText =
      row.total === 0
        ? null
        : live || finished
          ? format(live ? overview.marked : overview.solved, { count })
          : plural(locale, row.total, dict.planner.homeworkPlans.list.numberForms);
    const presence = live
      ? row.joinedAt
        ? format(t.inClassSince, { time: formatClockTime(row.joinedAt, locale, zone) })
        : row.present || view?.tellsAbsence
          ? null
          : t.notOpened
      : finished && row.joinedAt
        ? format(overview.joinedFinished, { time: formatClockTime(row.joinedAt, locale, zone) })
        : null;

    return {
      topic,
      figure,
      solved: finished && figure !== null,
      signal: view,
      label: [
        row.studentName,
        view?.urgent && view.drawn ? overview.urgent : null,
        view?.text ?? null,
        presence,
        absentNote ? [absentNote, ...row.topics].join(', ') : row.topics.join(', ') || null,
        figureText,
        (live || finished) && row.total > 0 ? describeSegments(row, (segment) => segmentLabel(segment, namesOf(row.studentName))) : null,
      ].flatMap((part) => (part ? [part] : [])),
    };
  };

  return { signalView, presenceText, rowView };
}

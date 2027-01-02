import { useResultNames, type LessonResultNames } from '@/components/lessons';
import { attendanceLabelFor } from '@/domain/attendance';
import { formatClockTime } from '@/domain/dates';
import { describeSegments, formatLessonTopics, type ClassOverviewSegment } from '@/domain/lesson-class-overview';
import { formatMinutesSpan } from '@/domain/lesson-live-panel';
import type { DerivedLessonStatus } from '@/domain/lesson-status';
import { format, plural, useI18n } from '@/i18n';
import type { LostMark } from '@/services/lost-marks';
import type { TextProps } from '@/ui';

import { isDrawnSignal, type BoardSignal, type ClassRow, type PresenceLine } from './board-logic';

export type SignalView = {
  text: string;
  /** «2 сдачи ждут отметки» and «1 новое решение» of one line: it breaks between them, each stays whole (`SignalLine`). */
  facts?: string[];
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
   * «Логарифмы» and «и ещё 1» apart: the topic is cut, the rest never is. Null — no numbers, the lesson's name above has said it, or
   * it stands among the `facts`.
   */
  topic: { topic: string; more: string | null } | null;
  /**
   * The topic beside another fact, each in a line of its own where they do not fit one: «входа не было» of one who never came to a
   * lesson that is over, «7 номеров» before the lesson — on the right a bare «7» said nothing.
   */
  facts: string[];
  /**
   * «номеров пока нет», in place of the topic, of every lesson that is not over: who has signed up by himself was a bare name the day before
   * the lesson, among «7 номеров» of the others, and while it runs the signal of the row speaks of something else — «не в классе 10 мин».
   * Null — he has numbers, or the signal says it.
   */
  noNumbers: string | null;
  /**
   * Of a lesson that is over and had no numbers, in their place: «опоздала», «не был, по уважительной». `toMark` — «посещаемость не
   * отмечена», which is left for the teacher to do. Null — there were numbers: «4/9» says it.
   */
  attendance: { text: string; toMark: boolean } | null;
  /** The figure on the right: how many of all his numbers count as done; null — no numbers, or the lesson is still ahead. */
  figure: string | null;
  /** There is something that counts: the check stands before the figure. «✓ 0/2» read as done. */
  counted: boolean;
  signal: SignalView | null;
  /** Everything the row shows and does not show, in words. */
  label: string[];
};

/** The student has one topic, and the lesson is called by it: «Открытое занятие · Логарифмы», «Логарифмы». */
export function topicIsLessons(topics: readonly string[], lessonName: string): boolean {
  const [only] = topics;
  return topics.length === 1 && only !== undefined && only !== '' && lessonName.toLowerCase().includes(only.toLowerCase());
}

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

  const signalView = (signal: BoardSignal, row: Pick<ClassRow, 'present' | 'joinedAt' | 'studentName' | 'total' | 'redoOnly'>): SignalView | null => {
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
        const words = !row.present ? overview.idleAbsent : row.redoOnly ? m.planner.lessonBoard.idleRedo : overview.idle;
        return {
          text: format(words, { time: formatMinutesSpan(signal.minutes, t.live) }),
          color: urgent ? 'redText' : 'yellowText',
          urgent,
          drawn,
          tellsAbsence: !row.present,
        };
      }
      case 'awaiting': {
        const facts = [plural(locale, signal.count, overview.awaitingForms), ...(signal.unseen ? [plural(locale, signal.unseen, m.planner.lessonBoard.unseenForms)] : [])];
        return {
          text: facts.join(' · '),
          ...(facts.length > 1 ? { facts } : {}),
          color: signal.urgent ? 'redText' : 'textStrong',
          urgent: signal.urgent,
          drawn,
          tellsAbsence: false,
        };
      }
      case 'unseen':
        return { ...quiet, text: plural(locale, signal.count, m.planner.lessonBoard.unseenForms), color: 'textStrong' };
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

  // The words of a lesson without a result on the student's card (`attendanceOutcome`). «Не был» of who came in after it is out of date, and the
  // mark itself does not change by that: when he came is said.
  const attendanceText = (row: Pick<ClassRow, 'attendance' | 'studentName' | 'joinedAt'>): NonNullable<ClassRowView['attendance']> => {
    if (row.attendance === 'ABSENT' && row.joinedAt) return { text: format(overview.joinedFinished, { time: formatClockTime(row.joinedAt, locale, zone) }), toMark: false };
    const word = (status: ClassRow['attendance']) => attendanceLabelFor(dict.planner.attendance.labels[status], row.studentName);
    if (row.attendance === 'UNKNOWN') return { text: m.teacher.card.notMarked, toMark: true };
    return { text: row.attendance === 'EXCUSED' ? `${word('ABSENT')}, ${word('EXCUSED')}` : word(row.attendance), toMark: false };
  };

  const presenceText = (line: PresenceLine): string | null => {
    if (!line) return null;
    if (line.kind === 'notOpened') return t.notOpened;
    return format(line.kind === 'inClass' ? t.inClassSince : overview.joinedFinished, { time: formatClockTime(line.at, locale, zone) });
  };

  /** `lostMarks` — the marks of this student that did not reach the server: that comes before anything about him. */
  const rowView = (row: ClassRow, signal: BoardSignal, lesson: { status: DerivedLessonStatus; nameNearTime: string }, lostMarks: readonly Pick<LostMark, 'value'>[] = []): ClassRowView => {
    const live = lesson.status === 'ACTIVE';
    const finished = lesson.status === 'FINISHED';
    const view = signalView(signal, row);
    const forms = lostMarks.every(({ value }) => value === null) ? m.planner.lessonBoard.notRemovedForms : m.planner.lessonBoard.notSavedForms;
    const lost: SignalView | null =
      lostMarks.length === 0 ? null : { text: plural(locale, lostMarks.length, forms), color: 'redText', urgent: false, drawn: true, tellsAbsence: false };
    // «Открытое занятие · Логарифмические уравнения» in the header, and the same topic under every name of the class.
    const topics = topicIsLessons(row.topics, lesson.nameNearTime) ? null : formatLessonTopics(row.topics, t.topicMore);
    // Who is not there, before the topic: in the words of the mark the teacher, or the end of the lesson, has set — also while the lesson
    // runs: «не в классе 26 мин» went out with the mark, nothing came in its place, and the press looked lost; without one, once it is over,
    // «входа не было». «Не был» of who came in after it is out of date (`markedAway` of the class overview).
    const away = row.attendance === 'EXCUSED' || (row.attendance === 'ABSENT' && row.joinedAt === null) ? row.attendance : null;
    const awayNote = away && (live || finished) ? attendanceLabelFor(dict.planner.attendance.labels[away], row.studentName) : null;
    const absentNote = awayNote ?? (finished && !row.present ? overview.notOpenedFinished : null);
    const attendance = finished && row.total === 0 ? attendanceText(row) : null;
    const size = row.total > 0 ? plural(locale, row.total, dict.planner.homeworkPlans.list.numberForms) : null;
    const beside = attendance ? [] : live || finished ? [absentNote, topics] : [topics, size];
    const facts = beside.flatMap((fact) => (fact === null ? [] : [typeof fact === 'string' ? fact : [fact.topic, fact.more].filter(Boolean).join(' ')]));
    // The topic alone is a line that is cut; with something beside it nothing is.
    const alone = topics !== null && facts.length === 1;

    // Nothing to give to who the teacher has marked as absent, and while the AI selects the row spins.
    const saysNumbers = signal?.kind === 'noNumbers' || signal?.kind === 'planFailed' || signal?.kind === 'planPending' || signal?.kind === 'away';
    const noNumbers = !finished && row.total === 0 && !saysNumbers ? overview.noNumbers : null;

    // [MOBILE] (102 · 3.2) One figure before and after the end: green and yellow. The site counts the marked ones while the lesson runs (`row.marked` of
    // the ported overview, not read here): «7/9» of a student with three red ones was taken for solved, and fell to «4/9» when the lesson was over.
    // What is left to mark is said by the signal under the name and by the outlined parts of his scale.
    const done = [...row.main, ...row.extra].filter((segment) => segment === 'SOLVED' || segment === 'PARTIAL').length;
    const figure = row.total > 0 && (live || finished) ? `${done}/${row.total}` : null;
    // In words: the «3/7» the eye reads would be spoken as a fraction.
    const figureText = figure !== null ? format(m.planner.lessonBoard.countedTotal, { count: format(overview.count, { done, total: row.total }) }) : size;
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
      topic: alone ? topics : null,
      facts: alone ? [] : facts,
      noNumbers,
      attendance,
      figure,
      counted: figure !== null && done > 0,
      signal: lost ?? view,
      label: [
        row.studentName,
        lost?.text ?? null,
        view?.urgent && view.drawn ? overview.urgent : null,
        view?.text ?? null,
        presence === attendance?.text ? null : presence,
        // The signal of a running lesson may have said the same word already.
        attendance?.text ?? [absentNote === view?.text ? null : absentNote, ...row.topics].filter(Boolean).join(', '),
        noNumbers,
        figureText,
        (live || finished) && row.total > 0 ? describeSegments(row, (segment) => segmentLabel(segment, namesOf(row.studentName))) : null,
      ].flatMap((part) => (part ? [part] : [])),
    };
  };

  return { signalView, presenceText, rowView };
}

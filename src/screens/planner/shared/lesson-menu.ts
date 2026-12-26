// The ONE menu of a lesson (99 §6.3; owner 24.12.2026: «бар в расписании и бар в занятиях — разные вещи, так не должно быть»): the
// same rows in the same order in the tablet panel of «Занятия», in the sheet of a schedule row and in «⋯» of the lesson board. What a
// row may do is said by the server (`LessonManageAccess`); a row that cannot be used now stays, grey, with its reason in one line. A
// new action of a lesson goes here, not into one of the screens. Pure — unit-tested in tests/planner-lesson-menu.test.ts; the
// requests and the questions are in `use-lesson-menu.tsx`.
import type { DerivedLessonStatus, IsoDateTime, LessonBoardModel, LessonListItem, LessonManageAccess, ScheduleLessonDto } from '@/api/types';
import type { SheetAction } from '@/components/action-sheet';
import type { Dictionary, MobileDictionary } from '@/i18n';
import { format } from '@/lib/i18n/format';
import type { Locale } from '@/lib/i18n/locale';

import { namedStudents, toldLine } from './told';

/** A lesson as its menu needs it, whichever of the three answers it came with. */
export type LessonMenuLesson = {
  id: string;
  /** The full display title: the name of the printed file. */
  title: string;
  /** Its name beside the day and the time (98 R13): both questions say the three together. */
  nameNearTime: string;
  startsAt: IsoDateTime | null;
  /** The day on the printed sheet: when the lesson takes place, else when it was made. */
  date: IsoDateTime;
  status: DerivedLessonStatus;
  /** Whose numbers are in the file: with one student it is named after him. Fewer than `taken` where the answer knows only their number. */
  studentNames: readonly string[];
  /** How many students have signed up. */
  taken: number;
  /** Somebody besides the viewer leads it: given up, it is not left without a teacher. */
  otherLeaders: boolean;
  boardPdfUntil: IsoDateTime | null;
  manage: LessonManageAccess;
};

export function menuLessonOfListItem(lesson: LessonListItem, viewerId: string): LessonMenuLesson {
  return {
    id: lesson.id,
    title: lesson.title,
    nameNearTime: lesson.nameNearTime,
    startsAt: lesson.startsAt,
    date: lesson.startsAt ?? lesson.createdAt,
    status: lesson.status,
    studentNames: lesson.soloStudentName ? [lesson.soloStudentName] : [],
    taken: lesson.participantsCount,
    otherLeaders: lesson.leaders.some((leader) => leader.id !== viewerId),
    boardPdfUntil: lesson.boardPdfUntil,
    manage: lesson.manage,
  };
}

/**
 * Null for a lesson the viewer does not lead: it has no menu, its sheet is `schedule/schedule-lead-sheet`. `signedUp` — who has signed
 * up for an open one, once its own page has been read: the schedule knows only how many they are.
 */
export function menuLessonOfSchedule(lesson: ScheduleLessonDto, signedUp: readonly string[] | null = null): LessonMenuLesson | null {
  if (lesson.manage === null) return null;
  return {
    id: lesson.id,
    title: lesson.title,
    nameNearTime: lesson.nameNearTime,
    startsAt: lesson.startsAt,
    date: lesson.startsAt,
    status: lesson.status,
    studentNames: signedUp ?? lesson.studentNames,
    taken: signedUp?.length ?? lesson.taken,
    otherLeaders: lesson.otherTeacherNames.length > 0,
    boardPdfUntil: lesson.boardPdfUntil,
    manage: lesson.manage,
  };
}

export function menuLessonOfBoard(lesson: LessonBoardModel, viewerId: string): LessonMenuLesson {
  return {
    id: lesson.id,
    title: lesson.title,
    nameNearTime: lesson.nameNearTime,
    startsAt: lesson.startsAt,
    date: lesson.startsAt ?? lesson.createdAt,
    status: lesson.status,
    studentNames: lesson.participants.map((participant) => participant.studentName),
    taken: lesson.participants.length,
    otherLeaders: lesson.leaders.some((leader) => leader.id !== viewerId),
    boardPdfUntil: lesson.boardPdfUntil,
    // The board holds the sets themselves, and a number added on it is there before the board is read again.
    manage: { ...lesson.manage, hasNumbers: lesson.participants.some((participant) => participant.items.length > 0) },
  };
}

export type LessonMenuKey = 'handout' | 'answers' | 'board-pdf' | 'leave' | 'delete';

/** A row without what it does (`use-lesson-menu.tsx`). */
export type LessonMenuRow = Omit<SheetAction, 'key' | 'onPress'> & { key: LessonMenuKey };

/** «Повторить можно через 12 секунд.» of a row that is cooling down after a refusal; null — nothing to wait for. */
export type LessonMenuWaits = { handout: string | null; leave: string | null; remove: string | null };

export type LessonMenuTexts = Pick<Dictionary, 'planner' | 'schedule' | 'students' | 'whiteboard'>;
/** What the site has no words for. */
export type LessonMenuOwnTexts = Pick<MobileDictionary['planner'], 'lessonMenu' | 'lessonDelete' | 'told'>;

const NO_WAITS: LessonMenuWaits = { handout: null, leave: null, remove: null };

/**
 * Handout · answers · PDF of the whiteboard · «Отказаться вести» · delete. A cause that names its action stands in place of the label
 * (`disabledLabel`), one that does not — under it (`reason`; 99 R13). Only «Отказаться вести» may be missing: an individual lesson is
 * deleted, not given up, and a developer leads none.
 */
export function lessonMenuRows(
  lesson: Pick<LessonMenuLesson, 'status' | 'boardPdfUntil' | 'manage'>,
  texts: LessonMenuTexts,
  own: Pick<LessonMenuOwnTexts, 'lessonMenu'>,
  waits: LessonMenuWaits = NO_WAITS,
): LessonMenuRow[] {
  const board = texts.planner.lessonBoard;
  const card = texts.schedule.card;
  const { canDelete, leave, primaryName, hasNumbers } = lesson.manage;

  const printed = blockedBy(hasNumbers ? waits.handout : board.pdfNoNumbers);
  const rows: LessonMenuRow[] = [
    // The words of the homework menu: beside «Ответы (PDF)» and «PDF доски» the site's «Скачать PDF» did not say which one.
    { key: 'handout', label: texts.students.review.pdfTasks, icon: 'fileDown', ...printed },
    { key: 'answers', label: board.answersPdf, icon: 'fileDown', ...printed },
    {
      key: 'board-pdf',
      label: texts.whiteboard.pdf,
      icon: 'fileDown',
      ...(lesson.boardPdfUntil === null ? { disabled: true, disabledLabel: lesson.status === 'FINISHED' ? card.boardPdfNone : card.boardPdfLater } : {}),
    },
  ];
  if (leave !== null) {
    rows.push({
      key: 'leave',
      label: own.lessonMenu.stopLeading,
      icon: 'logout',
      ...(leave === 'late' ? { disabled: true, disabledLabel: own.lessonMenu.stopLeadingLate } : blockedBy(waits.leave)),
    });
  }
  rows.push({
    key: 'delete',
    label: texts.planner.lessonDelete.label,
    icon: 'trash',
    tone: 'danger',
    ...(canDelete
      ? blockedBy(waits.remove)
      : { disabled: true, disabledLabel: primaryName ? format(board.manage.deleteOnlyPrimary, { name: primaryName }) : board.manage.deleteOnlyPrimaryNoName }),
  });
  return rows;
}

function blockedBy(reason: string | null): Pick<LessonMenuRow, 'disabled' | 'reason'> {
  return reason === null ? {} : { disabled: true, reason };
}

/**
 * «⋯» of the lesson board: the same menu, and the board's own rows (the homework from the results, «Перенести», «Ведущие») between the
 * documents and what ends the lesson for the teacher. The handout is not repeated while it is the button of the page.
 */
export function withBoardRows<T extends { key: string }>(rows: readonly T[], own: readonly T[], handoutIsButton: boolean): T[] {
  const end = rows.findIndex((row) => row.key === 'leave' || row.key === 'delete');
  const at = end === -1 ? rows.length : end;
  return [...rows.slice(0, at).filter((row) => !(handoutIsButton && row.key === 'handout')), ...own, ...rows.slice(at)];
}

/**
 * The question of «Отказаться», one for the list, the schedule and the board (99 R10): which lesson, when, who has signed up and
 * whether it is left without a teacher.
 */
export function leaveQuestion(lesson: Pick<LessonMenuLesson, 'nameNearTime' | 'taken' | 'otherLeaders'>, when: string, card: Dictionary['schedule']['card']): string {
  return [
    format(card.releaseConfirmText, { title: lesson.nameNearTime, when }),
    lesson.taken > 0 ? format(card.releaseConfirmSignups, { n: lesson.taken }) : null,
    lesson.otherLeaders ? null : card.releaseConfirmAlone,
  ]
    .filter((part): part is string => part !== null)
    .join(' ');
}

/** It has begun by the timetable, or is over: nobody waits for it any more, and marks may have been made. */
function hasBegun(lesson: Pick<LessonMenuLesson, 'startsAt' | 'status'>, now: number): boolean {
  return lesson.status === 'FINISHED' || (lesson.startsAt !== null && now >= Date.parse(lesson.startsAt));
}

/**
 * The question «Удалить занятие?», one for the lists, the schedule and the board: which lesson and when, whom the school writes to about
 * it — or, once the lesson has begun, whose it was — and what goes with it. A sentence that is not true of this lesson is not there: one
 * fixed text spoke of sets and marks to a teacher whose lesson had none, and never said that three students would be told.
 */
export function deleteQuestion(
  lesson: Pick<LessonMenuLesson, 'nameNearTime' | 'startsAt' | 'status' | 'studentNames' | 'taken' | 'manage'>,
  when: string,
  now: number,
  { own, card, locale }: { own: Pick<LessonMenuOwnTexts, 'lessonDelete' | 'told'>; card: Pick<Dictionary['schedule']['card'], 'releaseConfirmSignups'>; locale: Locale },
): string {
  const t = own.lessonDelete;
  const begun = hasBegun(lesson, now);
  const names = namedStudents(lesson.studentNames, lesson.taken);
  let who: string | null = null;
  if (lesson.taken > 0) {
    // The server writes to those who wait for the lesson (`lessonCancelled`): without a time, or once it has begun, to nobody.
    if (lesson.startsAt !== null && !begun) who = `${toldLine({ names: lesson.studentNames, count: lesson.taken }, own.told, locale)}.`;
    else if (names === null) who = format(card.releaseConfirmSignups, { n: lesson.taken });
    else who = names.length === 1 ? format(t.one, { name: names[0]! }) : format(t.many, { names: names.join(', ') });
  }
  const sets = lesson.manage.hasNumbers ? (begun ? t.setsKeep : t.sets) : null;
  return [format(t.what, { title: lesson.nameNearTime, when }), who, sets, t.final].filter((part): part is string => part !== null).join(' ');
}

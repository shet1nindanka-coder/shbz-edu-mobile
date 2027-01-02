import type { AiMode, HomeworkSummaryDto } from '@/api/types';
import { isMarkOfOtherWork, type CheckRecord } from '@/domain/check-record';
import { homeworkWait, isPartWithTeacher, type HomeworkWait } from '@/domain/homework-wait';
import { isHomeworkOverdue } from '@/domain/statuses';
import { uncapitalized } from '@/domain/text';
import { plural, useI18n } from '@/i18n';
import { useKeptCheckRecords, useLessonRecords, useUnsentHomeworks } from '@/providers';
import type { HomeworkNews } from '@/screens/shell';

import { foundWrong, isNothingHis, leftToTeacher } from './check-model';
import { homeworkRowState, isCheckRunning, isHomeworkCompleted } from './logic';
import { shownMarks } from './sync-model';

type RowHomework = Pick<
  HomeworkSummaryDto,
  'id' | 'photosCount' | 'photosReviewed' | 'sentWithoutAi' | 'handedIn' | 'deadlineAt' | 'latestCheckStatus' | 'totalNumbers' | 'solvedCount' | 'numbers'
>;

/** What stands before the deadline of a homework. */
export type HomeworkRowWords = {
  /** In bold — it waits for the student; muted when it is `calm`. */
  text: string;
  /**
   * The words call to nobody: what is `settled`, and «1 фото у учителя» of a large homework (102 · 9.13) — there the deadline beside them keeps its own
   * colour, for the rest is still his.
   */
  calm: boolean;
  /** The word stands in place of the deadline: a check runs, or «сдано, ждёт проверки» of one whose deadline has nothing to say any more. */
  running: boolean;
  /** «сдано, ждёт проверки»: alone, or beside the deadline (100 §3.2). */
  waits: 'alone' | 'beside' | null;
  /** It waits, or nothing of it can be handed in: nothing of it is red, it counts as overdue nowhere and calls to nobody — sent late, too (round 9). */
  settled: boolean;
  /** A photo of it is not handed in — «фото не сдано», «не все фото сданы»: one press is left, and that is his. */
  unsent: boolean;
  /** In place of the deadline of one that was sent late: «после срока», muted. «просрочено 9 дней» beside «сдано» asked for what had been done. */
  deadline?: string;
};

/** `homeworkWait` with what the phone knows: photos that are on it alone, and what the AI has left to the teacher (`leftToTeacher`). */
function useHomeworkWaits(homeworks: readonly Pick<RowHomework, 'id'>[], aiMode: AiMode) {
  const onPhone = useUnsentHomeworks();
  const records = useKeptCheckRecords(homeworks.map((homework) => homework.id));
  const aiChecks = aiMode !== 'off';
  const askedOf = (homework: RowHomework, allLeftToTeacher: boolean) =>
    [
      { ...homework, completed: isHomeworkCompleted(homework) },
      { aiChecks, allLeftToTeacher, onPhone: onPhone.has(homework.id), running: isCheckRunning(homework.latestCheckStatus) },
    ] as const;
  return {
    aiChecks,
    onPhone,
    records,
    waitOf: (homework: RowHomework, allLeftToTeacher: boolean, now: number): HomeworkWait | null => homeworkWait(...askedOf(homework, allLeftToTeacher), now),
    isPartOf: (homework: RowHomework, allLeftToTeacher: boolean): boolean => isPartWithTeacher(...askedOf(homework, allLeftToTeacher)),
  };
}

/** The numbers whose statement has the mistake, by the newest check the phone remembers. */
function brokenOf(records: readonly CheckRecord[]): ReadonlySet<string> {
  return new Set(records[0]?.numbers.flatMap((number) => (number.broken ? [number.homeworkNumberId] : [])));
}

/**
 * Every unsolved number has a mistake in its statement, or is with the teacher, and one at least has the mistake: by the newest check the phone remembers,
 * for the list has no statements (`MarkedNumber.broken`). The page reads the statements themselves, so an old record is put right as it opens.
 */
function isLeftBroken(homework: Pick<RowHomework, 'numbers' | 'photosCount'>, records: readonly CheckRecord[], withTeacher: ReadonlySet<string>): boolean {
  const broken = brokenOf(records);
  const isBroken = homework.numbers.some(({ homeworkNumberId, status }) => status !== 'GREEN' && status !== 'YELLOW' && broken.has(homeworkNumberId));
  return isBroken && homework.photosCount === 0 && isNothingHis(homework.numbers, { broken, withTeacher });
}

/**
 * The homeworks that say «сдано, ждёт проверки», and those with nothing left but a broken statement: nothing else may call to him about them — a red
 * «Просрочено: 1» over the list led to one (the review of round 8).
 */
export function useWaitingHomeworks(homeworks: readonly RowHomework[], aiMode: AiMode, now: number): ReadonlySet<string> {
  const { onPhone, records, waitOf } = useHomeworkWaits(homeworks, aiMode);
  return new Set(
    homeworks
      .filter((homework) => {
        const known = records.get(homework.id) ?? [];
        const left = leftToTeacher(homework.numbers, known);
        return waitOf(homework, left.all, now) !== null || (!onPhone.has(homework.id) && !isCheckRunning(homework.latestCheckStatus) && isLeftBroken(homework, known, left.ids));
      })
      .map((homework) => homework.id),
  );
}

/**
 * The state of a homework in words, the same in «дз», on «Обзор» and in «Расписание»; null — the deadline alone. `homeworks` — the ones it is
 * asked about: what the phone remembers of their checks tells whether a red number is to be done again (`isMarkOfOtherWork`; of one that is older than
 * the homework the server says so itself, `markedBefore`) and what waits for the teacher (`leftToTeacher`), as the page of the homework says it. `aiMode` — of the answer the homeworks came with; `now` — the clock the
 * row stands by: an overdue one may say that it is still taken.
 */
export function useHomeworkRowWords(
  homeworks: readonly Pick<RowHomework, 'id'>[],
  aiMode: AiMode,
): (homework: RowHomework, news: HomeworkNews | undefined, now: number) => HomeworkRowWords | null {
  const { dict, m, locale } = useI18n();
  const { aiChecks, onPhone, records, waitOf, isPartOf } = useHomeworkWaits(homeworks, aiMode);
  const ofLesson = useLessonRecords();
  const t = m.studentWork.list;
  const words = {
    running: dict.student.check.running,
    unsent: t.unsent,
    unsentMore: t.unsentMore,
    changed: t.changed,
    waits: uncapitalized(dict.student.deadlineList.handedInBadge),
    broken: t.broken,
    redo: t.redo,
    checked: t.checked,
    new: t.isNew,
    stillOpen: t.stillOpen,
    stillOpenPart: t.stillOpenPart,
  };
  return (homework, news, now) => {
    const known = records.get(homework.id) ?? [];
    const left = leftToTeacher(homework.numbers, known);
    const broken = brokenOf(known);
    const state = homeworkRowState({ ...homework, numbers: shownMarks(homework.numbers, foundWrong(known)) }, news, {
      onPhone: onPhone.has(homework.id),
      aiChecks,
      isSent: waitOf(homework, false, now) !== null,
      isPart: isPartOf(homework, left.all),
      allLeftToTeacher: left.all,
      nothingHis: isLeftBroken(homework, known, left.ids),
      notRedo: (id) => left.ids.has(id) || (ofLesson(id) === null && isMarkOfOtherWork(known, id, 'RED')),
      isBroken: (id) => broken.has(id),
      isOverdue: isHomeworkOverdue(homework.deadlineAt, false, now),
    });
    if (state === null) return null;
    const wait = state === 'waits' ? waitOf(homework, left.all, now) : null;
    const waits = wait === null ? null : wait.deadline === 'none' ? 'alone' : 'beside';
    const late = wait?.deadline === 'late' ? { deadline: dict.student.photos.gallery.late } : null;
    const settled = wait !== null || state === 'broken';
    return {
      text: state === 'part' ? plural(locale, homework.photosCount, t.partSentForms) : words[state],
      calm: settled || state === 'part',
      running: state === 'running' || waits === 'alone',
      waits,
      settled,
      unsent: state === 'unsent' || state === 'unsentMore',
      ...late,
    };
  };
}

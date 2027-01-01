// What becomes of the homeworks when a student turns the AI off or on in his profile (round 9 of the test people). Pure: tests/shell-ai-setting.test.ts.
import type { HomeworkSummaryDto } from '@/api/types';
import { homeworkAssignmentLabel } from '@/domain/homework-label';
import { keepLead } from '@/domain/keep-together';
import { format, type Locale } from '@/lib/i18n';

type SentHomework = Pick<HomeworkSummaryDto, 'photosCount' | 'photosReviewed' | 'sentWithoutAi' | 'latestCheckStatus' | 'totalNumbers' | 'solvedCount'>;

/** Photos lie in it that nobody has dealt with: it is not done, the teacher has not looked, no check runs. */
function hasOpenPhotos({ photosCount, photosReviewed, latestCheckStatus, totalNumbers, solvedCount }: SentHomework): boolean {
  const done = totalNumbers > 0 && solvedCount === totalNumbers;
  return photosCount > 0 && !done && !photosReviewed && latestCheckStatus !== 'PENDING' && latestCheckStatus !== 'CHECKING';
}

/**
 * The homeworks whose attached photos become the teacher's work with the AI off, «сдано, ждёт проверки» (`homeworkWait`): the question before it is
 * turned off spoke of what is sent later alone (Полина).
 */
export function photosForTeacher<T extends SentHomework>(homeworks: readonly T[]): T[] {
  return homeworks.filter(hasOpenPhotos);
}

/** With the AI allowed again what was sent without it stays with the teacher, and the profile was silent about it (Кирилл). */
export function isWithTeacherStill(homeworks: readonly SentHomework[]): boolean {
  return homeworks.some((homework) => homework.sentWithoutAi && hasOpenPhotos(homework));
}

const NAMED = 3;

/** «ДЗ 1 · Квадратные функции, ДЗ 2 · Логарифмы и ещё 2»: the names of «дз», three at most; «ДЗ» does not stay at the end of a line. `more` — «{homeworks} и ещё {n}». */
export function homeworkNames(homeworks: readonly Pick<HomeworkSummaryDto, 'title' | 'orderInTopic' | 'mainTopicTitle'>[], more: string, locale: Locale): string {
  const names = homeworks.slice(0, NAMED).map((homework) => keepLead(homeworkAssignmentLabel(homework, locale))).join(', ');
  return homeworks.length > NAMED ? format(more, { homeworks: names, n: homeworks.length - NAMED }) : names;
}

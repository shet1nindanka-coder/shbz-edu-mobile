import { checkErrorText, type SolutionCheckErrorCode } from '@/domain/solution-check-error-text';
import type { Dictionary, MobileDictionary } from '@/i18n';

/**
 * Why the check of a lesson broke off, and what to do: the site's text, but where that says to start the check again — on a lesson there
 * is nothing to start, a photo is handed in once more (Полина, round 7). The same words on the card of the number, on its own page, on
 * the board and aloud.
 */
export function lessonCheckErrorText(code: SolutionCheckErrorCode | null, dict: Dictionary, m: MobileDictionary): string {
  const t = m.studentWork.lesson;
  switch (code) {
    case 'timeout':
    case 'queue':
    case 'interrupted':
      return t.checkBroke;
    case 'unavailable':
      return t.checkUnavailable;
    default:
      return checkErrorText(code, dict.student.checkErrors);
  }
}

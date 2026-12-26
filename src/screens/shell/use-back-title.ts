import { useI18n } from '@/i18n';
import { useOpenedFrom } from '@/navigation';

import { screenTitle } from './screen-titles';

/**
 * `backTitle` of a pushed screen that is opened from several places (a lesson, a student's card): the page «back» really leads
 * to — «‹ Обзор», «‹ Расписание», «‹ Занятия». Over another pushed screen, and where a link has opened it with nothing under
 * it, the link names nothing: «‹ Назад». Call it in the screen itself: it is asked once, when the screen opens.
 */
export function useBackTitle(): string {
  const { m } = useI18n();
  const from = useOpenedFrom();
  return from === null ? m.common.back : screenTitle(from, m.shell.tabs);
}

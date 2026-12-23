// Pure rules of the rows of the bell (97-sync-student-shell §2.12). No React: unit-tested in tests/shell-logic.test.ts.
import type { NotificationItem } from '@/api/types';
import { keepDashes, keepTimes } from '@/domain/keep-together';

/**
 * What makes a row news. A homework has ONE row, and every new photo raises it again: the same id with a new time is as new as
 * a row that was not there.
 */
export function newsKey(item: Pick<NotificationItem, 'id' | 'createdAt'>): string {
  return `${item.id} ${item.createdAt}`;
}

/**
 * The text of a row with its figures held: «ДЗ 2», «3 фото», «неверно — 2» go to the next line in one piece, and neither a dash
 * nor a dot starts one.
 */
export function heldText(text: string): string {
  return keepDashes(keepTimes(text))
    .replace(/([—–]) (?=\d)/g, '$1\u00a0')
    .replace(/(ДЗ|№|Homework|No\.) (?=\d)/g, '$1\u00a0')
    .replace(/(\d) (?=[A-Za-zА-Яа-яЁё])/g, '$1\u00a0');
}

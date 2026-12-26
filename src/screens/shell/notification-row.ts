// Pure rules of the rows of the bell (97-sync-student-shell §2.12). No React: unit-tested in tests/shell-logic.test.ts.
import type { NotificationItem } from '@/api/types';
import { keepDashes, keepTimes } from '@/domain/keep-together';
import { NOTIFICATION_TYPES } from '@/domain/notification-text';
import { zonedDayKey, type DisplayZone } from '@/domain/time-zone';
import { format } from '@/lib/i18n';
import type { AppLink } from '@/navigation/routes';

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

// ───────────────────────────── the rows of a student ─────────────────────────────

/** `m.shell.notifications`. */
export type StudentRowTexts = {
  newNumbered: string;
  newNamed: string;
  checked: string;
  checkedNothing: string;
  correct: string;
  redo: string;
  teacher: string;
};

/** A homework as the student knows it: «ДЗ 1 · Квадратные функции», or the teacher's own name of it. */
export type HomeworkName = { label: string; named: boolean };

type StudentRow = Pick<NotificationItem, 'type' | 'title' | 'body' | 'params' | 'target'>;

function homeworkIdOf(item: Pick<NotificationItem, 'target'>): string | null {
  return item.target?.screen === 'student.homework' ? item.target.assignmentId : null;
}

/** A homework has been set; its number set or its deadline changed later is another story (`variant`). */
function isSetHomework(item: Pick<NotificationItem, 'type' | 'params'>): boolean {
  const variant = item.params?.variant;
  return item.type === NOTIFICATION_TYPES.homeworkAssigned && variant !== 'edited' && variant !== 'deadline';
}

/**
 * What a student's row says. The server's «Результат автопроверки готов — верно — 1, перерешать — 0. Обновлено статусов: 1»
 * names neither the homework nor what to do; the app has its name (`homeworks`, the deadlines it has read) and drops the zeros.
 * Everything else, and a homework it does not know, stays as the server has written it.
 */
export function studentRowText(item: StudentRow, homeworks: ReadonlyMap<string, HomeworkName>, t: StudentRowTexts): { title: string; body: string | null } {
  const asWritten = { title: item.title, body: item.body };
  const id = homeworkIdOf(item);
  const homework = id === null ? undefined : homeworks.get(id);
  if (!homework) return asWritten;
  if (isSetHomework(item)) return { title: format(homework.named ? t.newNamed : t.newNumbered, { homework: homework.label }), body: item.body };
  if (item.type !== NOTIFICATION_TYPES.homeworkChecked || !item.params) return asWritten;
  const { params } = item;
  const parts = (
    [
      [params.correct, t.correct],
      [params.incorrect, t.redo],
      [params.uncertain, t.teacher],
    ] as const
  ).flatMap(([value, text]) => (Number(value) > 0 ? [format(text, { n: Number(value) })] : []));
  return { title: homework.label, body: parts.length > 0 ? format(t.checked, { summary: parts.join(', ') }) : t.checkedNothing };
}

/**
 * Where a student's row leads: the result of a check — to the homework with that result on top; a lesson set by the teacher —
 * to its day in the schedule, not to today.
 */
export function studentRowTarget(item: Pick<NotificationItem, 'type' | 'params' | 'target'>, zone: DisplayZone): AppLink | null {
  const { target } = item;
  if (item.type === NOTIFICATION_TYPES.homeworkChecked && target?.screen === 'student.homework') return { ...target, checked: true };
  if (item.type === NOTIFICATION_TYPES.lessonScheduled && target?.screen === 'student.deadlines') {
    const at = Date.parse(String(item.params?.startsAt ?? ''));
    return Number.isNaN(at) ? target : { ...target, day: zonedDayKey(at, zone) };
  }
  return target;
}

/**
 * Homeworks the student has not opened yet: «новое» in the lists, for as long as the bell says so. One that has a result of a
 * check in the bell has been handed in — on another phone, perhaps — and «новое · 1/4» argued with itself.
 */
export function newHomeworkIds(items: readonly Pick<NotificationItem, 'type' | 'params' | 'target' | 'readAt'>[]): ReadonlySet<string> {
  const handedIn = new Set(items.flatMap((item) => (item.type === NOTIFICATION_TYPES.homeworkChecked ? (homeworkIdOf(item) ?? []) : [])));
  const unopened = items.flatMap((item) => (item.readAt === null && isSetHomework(item) ? (homeworkIdOf(item) ?? []) : []));
  return new Set(unopened.filter((id) => !handedIn.has(id)));
}

/** The unread rows about one homework: read by themselves while it is open. */
export function unreadOfHomework<T extends Pick<NotificationItem, 'target' | 'readAt'>>(items: readonly T[], assignmentId: string): T[] {
  return items.filter((item) => item.readAt === null && homeworkIdOf(item) === assignmentId);
}

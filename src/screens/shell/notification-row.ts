// Pure rules of the rows of the bell (97-sync-student-shell §2.12). No React: unit-tested in tests/shell-logic.test.ts.
import type { NotificationItem, ScheduleLessonDto } from '@/api/types';
import { checkedHomeworkIds, recordOfRow, type CheckRecord } from '@/domain/check-record';
import { checkSummary, type CheckSummaryTexts } from '@/domain/check-summary';
import { breakQuotes, factsOf, keepDashes, keepDots, keepTimes } from '@/domain/keep-together';
import { DAY_MS } from '@/domain/moscow-time';
import { NOTIFICATION_TYPES, renderNotificationText } from '@/domain/notification-text';
import { zonedDayKey, type DisplayZone } from '@/domain/time-zone';
import { format, plural, type Locale } from '@/lib/i18n';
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

/**
 * The title of a row, a sentence: the dot of a name in it («Доска занятия «Открытое занятие · Производная» сохранена») ends no line, and
 * on a phone (`narrow`) the name breaks there, as in every list.
 */
export function heldTitle(title: string, narrow: boolean): string {
  const held = heldText(title);
  return keepDots(narrow ? breakQuotes(held) : held);
}

/** The facts of the line under it, «Верно: 113» and «На фото не нашли: 121», for `FactLine`; «ДЗ 2 · Логарифмы» of a teacher's row is one. */
export function bodyFacts(body: string): string[] {
  return factsOf(heldText(body).replace(/^((?:ДЗ|Homework)(?:\u00a0\d+)?)[ \u00a0]· /, '$1\u00a0·\u00a0'));
}

// ───────────────────────────── the rows of a student ─────────────────────────────

/** `m.shell.notifications`. */
export type StudentRowTexts = {
  newNumbered: string;
  newNamed: string;
  changedNumbered: string;
  changedNamed: string;
  checked: string;
  checkedNothing: string;
  numberForms: readonly string[];
  correct: string;
  redo: string;
  teacher: string;
  done: string;
};

/** A homework as the student knows it: «ДЗ 1 · Квадратные функции», or the teacher's own name of it. */
export type HomeworkName = { label: string; named: boolean };

/** The end of a check. `summary` — the line of the homework's page («Верно: 113 · …»), null when the check found nothing to name. */
export type BellCheck = { at: string; summary: string | null; completed: boolean };

/** What the app knows of a homework: its name and the ends of its checks. */
export type BellHomework = HomeworkName & { checks?: readonly BellCheck[] };

type StudentRow = Pick<NotificationItem, 'type' | 'title' | 'body' | 'params' | 'target' | 'createdAt'>;

/** The homework a student's row is about: its name, its news and its words are for these rows only. */
function studentHomeworkIdOf(item: Pick<NotificationItem, 'target'>): string | null {
  return item.target?.screen === 'student.homework' ? item.target.assignmentId : null;
}

/** … and the homework a row of any role is about: the teacher's «прислал решение» leads to its review. */
function homeworkIdOf(item: Pick<NotificationItem, 'target'>): string | null {
  if (item.target?.screen === 'teacher.student.review') return item.target.assignmentId ?? null;
  return studentHomeworkIdOf(item);
}

/** A homework has been set; its number set or its deadline changed later is another story (`variant`). */
function isSetHomework(item: Pick<NotificationItem, 'type' | 'params'>): boolean {
  const variant = item.params?.variant;
  return item.type === NOTIFICATION_TYPES.homeworkAssigned && variant !== 'edited' && variant !== 'deadline';
}

/** The teacher has changed a homework that was set before. */
function isChangedHomework(item: Pick<NotificationItem, 'type' | 'params'>): boolean {
  return item.type === NOTIFICATION_TYPES.homeworkAssigned && item.params?.variant === 'edited';
}

/** The newest row about a homework that `match` accepts; before `than`, when it is given. */
function newestRow<T extends Pick<NotificationItem, 'type' | 'params' | 'target' | 'createdAt'>>(rows: readonly T[], id: string, match: (row: T) => boolean, than = Infinity): T | null {
  let newest: T | null = null;
  for (const row of rows) {
    if (studentHomeworkIdOf(row) !== id || !match(row) || Date.parse(row.createdAt) >= than) continue;
    if (!newest || Date.parse(row.createdAt) > Date.parse(newest.createdAt)) newest = row;
  }
  return newest;
}

/** The end of a check in the words of the homework's page. */
export function toldCheck(record: CheckRecord, texts: CheckSummaryTexts): BellCheck {
  return { at: record.at, summary: checkSummary(record.results, record.numbers, texts, record.askedId)?.text ?? null, completed: record.completed };
}

/**
 * What the teacher has changed, «Добавлен № 121 · убран № 010205»; its deadline only when it is not the one that has been told
 * before (`rows`): the server writes it always, and «срок 30 декабря» in a row about one number read as a new deadline.
 */
function changeText(item: StudentRow, rows: readonly StudentRow[], id: string, locale: Locale, zone: DisplayZone): string | null {
  const before = newestRow(rows, id, (row) => typeof row.params?.deadlineAt === 'string', Date.parse(item.createdAt));
  const sameDeadline = before !== null && Date.parse(String(before.params?.deadlineAt)) === Date.parse(String(item.params?.deadlineAt));
  return renderNotificationText(item.type, sameDeadline ? { ...item.params, deadlineAt: null } : item.params, locale, zone)?.body ?? null;
}

export type StudentRowContext = {
  /** Every row of the bell: which of them a check belongs to, and what deadline was told before. */
  rows: readonly StudentRow[];
  homeworks: ReadonlyMap<string, BellHomework>;
  texts: StudentRowTexts;
  locale: Locale;
  zone: DisplayZone;
};

/**
 * What a student's row says. The server's «Результат автопроверки готов — верно — 1, перерешать — 0. Обновлено статусов: 1»
 * names neither the homework nor what to do; the app has its name (`homeworks`, the deadlines it has read) and drops the zeros.
 * A result names the numbers, as the homework's page does («Верно: 113 · …»), and goes on naming them after the next one: what has
 * been read does not become another text. Of a check this device knows nothing of the server's figures are said: «Проверено: 1
 * номер верно, 1 перерешать» — «верно 1» was read as «№ 1» and as «only one is right». A changed homework says what has been
 * added and taken away. Everything else, and a homework the app does not know, stays as the server
 * has written it.
 */
export function studentRowText(item: StudentRow, { rows, homeworks, texts: t, locale, zone }: StudentRowContext): { title: string; body: string | null } {
  const asWritten = { title: item.title, body: item.body };
  const id = studentHomeworkIdOf(item);
  const homework = id === null ? undefined : homeworks.get(id);
  if (id === null || !homework) return asWritten;
  if (isSetHomework(item)) return { title: format(homework.named ? t.newNamed : t.newNumbered, { homework: homework.label }), body: item.body };
  if (isChangedHomework(item)) {
    return { title: format(homework.named ? t.changedNamed : t.changedNumbered, { homework: homework.label }), body: changeText(item, rows, id, locale, zone) ?? item.body };
  }
  if (item.type !== NOTIFICATION_TYPES.homeworkChecked || !item.params) return asWritten;

  const check = recordOfRow(item, rows, id, homework.checks ?? []);
  if (check?.summary) return { title: homework.label, body: [check.summary, check.completed ? t.done : null].filter(Boolean).join(' · ') };

  const { params } = item;
  const parts = (
    [
      [params.correct, t.correct],
      [params.incorrect, t.redo],
      [params.uncertain, t.teacher],
    ] as const
  )
    .filter(([value]) => Number(value) > 0)
    // The first figure says what is counted, the others go on from it.
    .map(([value, text], index) => format(text, { n: index === 0 ? format(plural(locale, Number(value), t.numberForms), { n: Number(value) }) : Number(value) }));
  return { title: homework.label, body: parts.length > 0 ? format(t.checked, { summary: parts.join(', ') }) : t.checkedNothing };
}

/** When the lesson of a row begins; null — the row names none. */
function lessonStartOf(item: Pick<NotificationItem, 'params'>): number | null {
  const at = Date.parse(String(item.params?.startsAt ?? ''));
  return Number.isNaN(at) ? null : at;
}

/**
 * Where a student's row leads: the result of a check — to the homework with that result on top; a lesson set by the teacher —
 * to its day in the schedule, not to today, and to the window of that very lesson. The server does not name the lesson, so it is
 * the student's own one that begins at that moment in the schedule the app has read (`lessons`); of two at one hour, or without a
 * schedule, the day alone.
 */
export function studentRowTarget(
  item: Pick<NotificationItem, 'type' | 'params' | 'target'>,
  zone: DisplayZone,
  lessons: readonly Pick<ScheduleLessonDto, 'id' | 'startsAt' | 'enrolled'>[] = [],
): AppLink | null {
  const { target } = item;
  if (item.type === NOTIFICATION_TYPES.homeworkChecked && target?.screen === 'student.homework') return { ...target, checked: true };
  if (item.type === NOTIFICATION_TYPES.lessonScheduled && target?.screen === 'student.deadlines') {
    const at = lessonStartOf(item);
    if (at === null) return target;
    const [lesson, ...more] = lessons.filter((entry) => entry.enrolled && Date.parse(entry.startsAt) === at);
    return { ...target, day: zonedDayKey(at, zone), ...(lesson && more.length === 0 ? { lesson: lesson.id } : {}) };
  }
  return target;
}

/** What the bell says about a homework in the lists: it has not been opened yet, the teacher has changed it. */
export type HomeworkNews = { isNew: boolean; isChanged: boolean };

/**
 * The news of the homeworks, for as long as the bell has them unread: «новое», «изменено». One that has a result of a check in
 * the bell has been handed in — on another phone, perhaps — and «новое · 1/4» argued with itself.
 */
export function homeworkNews(items: readonly Pick<NotificationItem, 'type' | 'params' | 'target' | 'readAt'>[]): ReadonlyMap<string, HomeworkNews> {
  const handedIn = new Set(checkedHomeworkIds(items));
  const news = new Map<string, HomeworkNews>();
  for (const item of items) {
    const id = item.readAt === null ? studentHomeworkIdOf(item) : null;
    if (id === null) continue;
    const isNew = isSetHomework(item) && !handedIn.has(id);
    const isChanged = isChangedHomework(item);
    if (!isNew && !isChanged) continue;
    const before = news.get(id);
    news.set(id, { isNew: isNew || before?.isNew === true, isChanged: isChanged || before?.isChanged === true });
  }
  return news;
}

/** What has been changed in a homework, for its own page. */
export type HomeworkChange = {
  /** «добавлен № 121 · убран № 010205», inside a line; null — the deadline alone, which the page shows by itself. */
  text: string | null;
  at: string;
};

/** The page of a homework tells of its last change for a day, read or not: the row of the bell goes out as soon as it is opened. */
const CHANGE_TOLD_MS = DAY_MS;

export function homeworkChange(items: readonly StudentRow[], assignmentId: string, now: number, locale: Locale, zone: DisplayZone): HomeworkChange | null {
  const row = newestRow(items, assignmentId, isChangedHomework);
  if (!row || now - Date.parse(row.createdAt) > CHANGE_TOLD_MS) return null;
  const text = renderNotificationText(row.type, { ...row.params, deadlineAt: null }, locale, zone)?.body ?? null;
  return { text: text === null ? null : text.charAt(0).toLocaleLowerCase() + text.slice(1), at: row.createdAt };
}

/** The unread rows about one homework, of a student or of his teacher: read by themselves while it is open. */
export function unreadOfHomework<T extends Pick<NotificationItem, 'target' | 'readAt'>>(items: readonly T[], assignmentId: string): T[] {
  return items.filter((item) => item.readAt === null && homeworkIdOf(item) === assignmentId);
}

/**
 * The unread rows that call a student to the lesson he is at: «Тебя пустили на занятие …», «Назначено занятие …» of the one that
 * begins at `startsAt`. They are read by themselves while that lesson is open.
 */
export function unreadOfLesson<T extends Pick<NotificationItem, 'type' | 'params' | 'readAt'>>(items: readonly T[], startsAt: string): T[] {
  const start = Date.parse(startsAt);
  return items.filter((item) => {
    const calls = item.type === NOTIFICATION_TYPES.lessonScheduled || (item.type === NOTIFICATION_TYPES.lessonJoinDecided && item.params?.decision === 'approve');
    return item.readAt === null && calls && lessonStartOf(item) === start;
  });
}

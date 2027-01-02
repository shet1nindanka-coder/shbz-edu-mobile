// Pure rules of the rows of the bell (97-sync-student-shell §2.12). No React: unit-tested in tests/shell-logic.test.ts.
import type { HomeworkDeadlineSummary, NotificationItem, ScheduleLessonDto } from '@/api/types';
import { lessonNameNearTime } from '@/domain/auto-title';
import { checkedHomeworkIds, recordOfRow, type CheckRecord } from '@/domain/check-record';
import { checkSummary, missingNumbers, type CheckSummaryTexts } from '@/domain/check-summary';
import { formatInZone, formatNotificationTime } from '@/domain/dates';
import { homeworkAssignmentLabelWithTopics } from '@/domain/homework-label';
import { breakQuotes, factsOf, keepDashes, keepDots, keepTimes, keepTogether } from '@/domain/keep-together';
import { leftLessonOfNotice, lessonOfNotice, rowsOfLesson, startBefore, type LessonMove } from '@/domain/lesson-move';
import { pastMomentInWords, type NearDayTexts } from '@/domain/lesson-when';
import { DAY_MS, HOUR_MS } from '@/domain/moscow-time';
import { NOTIFICATION_TYPES, renderNotificationText } from '@/domain/notification-text';
import { studentLessonName, topicFact, type TopicFactTexts } from '@/domain/student-lesson-name';
import { capitalized, uncapitalized } from '@/domain/text';
import { zonedDayKey, type DisplayZone } from '@/domain/time-zone';
import { getDictionary } from '@/i18n/get-dictionary';
import { format, plural, type Dictionary, type Locale } from '@/lib/i18n';
import type { AppLink } from '@/navigation/routes';

/**
 * What makes a row news. A homework has ONE row, and every new photo raises it again: the same id with a new time is as new as
 * a row that was not there.
 */
export function newsKey(item: Pick<NotificationItem, 'id' | 'createdAt'>): string {
  return `${item.id} ${item.createdAt}`;
}

/**
 * The rows as the sheet draws them, in three groups, each newest first: what has come today (`todayFrom` — the start of the day on this device), read
 * or not; what has not been read of the days before — an unread row of the 24th lay under nine read ones while the bell said «1» (Игорь, round 9) —;
 * the rest. Read, the news of six minutes ago lay under unread rows of last week (Илья, Кирилл, round 10). That is made when the sheet opens
 * (`seen` null); from then on nothing jumps: `seen` — the
 * `newsKey` of its rows as they stand — keeps every row in its place, read or not, and what has arrived, a row raised again too, comes on top.
 */
export function bellOrder<T extends Pick<NotificationItem, 'id' | 'createdAt' | 'readAt'>>(items: readonly T[], seen: readonly string[] | null, todayFrom: number): T[] {
  const newest = [...items].sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt));
  if (seen === null) {
    const groupOf = (item: T) => (Date.parse(item.createdAt) >= todayFrom ? 0 : item.readAt === null ? 1 : 2);
    return newest.sort((left, right) => groupOf(left) - groupOf(right));
  }
  const place = new Map(seen.map((key, index) => [key, index]));
  const placeOf = (item: T) => place.get(newsKey(item)) ?? -1;
  // A stable sort: what has arrived keeps the newest first.
  return newest.sort((left, right) => placeOf(left) - placeOf(right));
}

/**
 * The text of a row with its figures held: «ДЗ 2», «3 фото», «неверно — 2» go to the next line in one piece, and neither a dash
 * nor a dot starts one.
 */
export function heldText(text: string): string {
  return keepDashes(keepTimes(text))
    .replace(/([—–]) (?=\d)/g, '$1\u00a0')
    .replace(/(ДЗ|№|Homework|No\.) (?=\d)/g, '$1\u00a0')
    .replace(/(\d) (?=[A-Za-zА-Яа-яЁё])/g, '$1\u00a0')
    // «сб, 2 января», “Sat 2 January”: the weekday does not stay behind its date at the end of a line.
    .replace(/(^|[\s\u00a0])((?:пн|вт|ср|чт|пт|сб|вс|Mon|Tue|Wed|Thu|Fri|Sat|Sun),?) (?=\d)/g, '$1$2\u00a0');
}

/**
 * When a row has come: «только что», «5 мин назад» within the hour, then as everywhere in the app — «сегодня, 14:30», «вчера, 19:00»,
 * «24 дек., 11:01» (the site writes yesterday as a date).
 */
export function rowTime(
  createdAt: string,
  now: number,
  texts: Pick<Dictionary['student']['notifications'], 'justNow' | 'minutesAgo' | 'today' | 'dateTime'>,
  days: NearDayTexts,
  locale: Locale,
  zone: DisplayZone,
): string {
  return now - Date.parse(createdAt) < HOUR_MS ? formatNotificationTime(createdAt, texts, locale, now, zone) : pastMomentInWords(createdAt, now, locale, days, zone);
}

/**
 * The title of a row, a sentence: the dot of a name in it («Доска занятия «Открытое занятие · Производная» сохранена») ends no line, and
 * on a phone (`narrow`) the name breaks there, as in every list. After a colon its first part stays whole: «Доска сохранена: Открытое» /
 * «занятие · Производная» read as torn.
 */
export function heldTitle(title: string, narrow: boolean): string {
  const held = heldText(title);
  return keepDots(narrow ? breakQuotes(held).replace(/: ([^:·]{1,22}?)(?=[ \u00a0]·)/, (_, kind: string) => `: ${keepTogether(kind)}`) : held);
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
  correctForms: readonly string[];
  redo: string;
  teacher: string;
  done: string;
  homeworkCancelled: string;
  numberOne: string;
  numbersMany: string;
  until: string;
  newDeadline: string;
  pdfUntil: string;
  boardSaved: string;
  boardPdfUntil: string;
  lessonNew: string;
  lessonMoved: string;
  lessonCancelled: string;
  was: string;
  becomes: string;
  newTime: string;
  movedTo: string;
  notInSchedule: string;
  notOnList: string;
  pickAnother: string;
  /** «Индивидуальное», `m.student.schedule.individual`. */
  individual: string;
  /** «Осталось {left} из {total}», `m.common.numbers.leftOf`. */
  leftOf: string;
} & TopicFactTexts;

/** A homework as the student knows it: «ДЗ 2 · Квадратные функции», or the teacher's own name of it. */
export type HomeworkName = { label: string; named: boolean };

/**
 * The end of a check. `summary` — the line of the homework's page («Верно: 113 · …»), null when the check found nothing to name. `unnamed` — not every
 * number that is left is named in it: of a large homework the line has those of this check alone.
 */
export type BellCheck = { at: string; summary: string | null; completed: boolean; unnamed?: boolean };

/** What the app knows of a homework: its name, the ends of its checks and how many of its numbers are not done yet. */
export type BellHomework = HomeworkName & { checks?: readonly BellCheck[]; left?: { left: number; total: number } };

/**
 * A homework in a row of the bell: «ДЗ 2 · Квадратные функции», or the teacher's own name with a topic after it — alone it did not say which
 * homework it was. One topic and how many more: the six of «Большое повторение: 40 номеров» took four lines (Артём, round 9). `topicMore` — «{topic}
 * и ещё {n}».
 */
export function bellHomeworkName(item: Pick<HomeworkDeadlineSummary, 'title' | 'orderInTopic' | 'mainTopicTitle' | 'topicTitle'>, topicMore: string, locale: Locale): HomeworkName {
  const named = Boolean(item.title?.trim());
  const main = item.mainTopicTitle.trim();
  const all = item.topicTitle.trim();
  // The main one stands first in the line of all of them.
  const more = named && main !== '' && all.startsWith(`${main}, `) ? all.slice(main.length + 2).split(', ').length : 0;
  const topicTitle = more > 0 ? format(topicMore, { topic: main, n: more }) : all;
  return { label: homeworkAssignmentLabelWithTopics({ ...item, topicTitle }, locale), named };
}

/**
 * The same of a row whose homework is named by its params, «Учитель проверил ДЗ», «Полина Морозова прислала решение»: two whole topics after the
 * teacher's own name stood in them next to «Совместная работа и ещё 1» of the row above, five lines of one homework (Софья, Анна, round 9). The params
 * hold the topics in one line, the main one first; a comma inside a title goes on with a small letter. Null — there is nothing to shorten.
 */
function withTopicsCounted(params: NotificationItem['params'], topicMore: string): NonNullable<NotificationItem['params']> | null {
  const { title, topics } = params ?? {};
  if (typeof title !== 'string' || title.trim() === '' || typeof topics !== 'string') return null;
  const [topic, ...rest] = topics.split(/, (?=[^\p{Ll}])/u);
  return rest.length > 0 ? { ...params, topics: format(topicMore, { topic, n: rest.length }) } : null;
}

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
  const summary = checkSummary(record.results, record.numbers, texts, record.askedId)?.text ?? null;
  return { at: record.at, summary, completed: record.completed, unnamed: !missingNumbers(record.results, record.numbers, record.askedId).allNamed };
}

/** «ср, 30 декабря, 20:00»: a moment in a row of the bell, the weekday first — a date alone sent people to the calendar. */
export function bellMoment(value: unknown, locale: Locale, zone: DisplayZone): string | null {
  const at = typeof value === 'string' && value !== '' ? new Date(value) : null;
  const day = at && formatInZone(at, 'weekdayDayMonth', locale, zone);
  return day ? `${day}, ${formatInZone(at, 'time', locale, zone) ?? ''}` : null;
}

/** So many numbers a row names; of more it says how many they are: forty of them were eight lines (Артём, Мария, round 9). */
const NUMBERS_NAMED = 6;

/** How many numbers a list of the server has, «204, 207»; 0 — none. */
function numbersIn(list: unknown): number {
  return typeof list === 'string' ? list.split(',').filter((number) => number.trim() !== '').length : 0;
}

/**
 * «Номера 204, 207 · до ср, 30 декабря, 20:00» of a homework that has been set, or has got its deadline, «40 номеров · до …» of a long one; null
 * — an old row without them.
 */
function setText(params: NotificationItem['params'], t: StudentRowTexts, locale: Locale, zone: DisplayZone): string | null {
  const count = numbersIn(params?.numbers);
  if (count === 0) return null;
  const numbers = String(params?.numbers).trim();
  const until = bellMoment(params?.deadlineAt, locale, zone);
  const what = count > NUMBERS_NAMED ? format(plural(locale, count, t.numberForms), { n: count }) : format(count > 1 ? t.numbersMany : t.numberOne, { numbers });
  return [what, until && format(t.until, { when: until })].filter(Boolean).join(' · ');
}

/** The params of a change with its long lists counted: without the numbers themselves the server's own words say how many («добавлено: 12»). */
function withLongCounted(params: NotificationItem['params']): NotificationItem['params'] {
  const added = numbersIn(params?.addedNumbers);
  const removed = numbersIn(params?.removedNumbers);
  return {
    ...params,
    ...(added > NUMBERS_NAMED ? { addedNumbers: null, added } : null),
    ...(removed > NUMBERS_NAMED ? { removedNumbers: null, removed } : null),
  };
}

/**
 * What the teacher has changed, «Добавлен № 121 · убран № 010205»; its deadline only when it is not the one that has been told
 * before (`rows`): the server writes it always, and «срок 30 декабря» in a row about one number read as a new deadline. A new one is
 * called so; of one with nothing before it the app cannot say.
 */
function changeText(item: StudentRow, { rows, texts: t, locale, zone }: StudentRowContext, id: string): string | null {
  const before = newestRow(rows, id, (row) => typeof row.params?.deadlineAt === 'string', Date.parse(item.createdAt));
  const sameDeadline = before !== null && Date.parse(String(before.params?.deadlineAt)) === Date.parse(String(item.params?.deadlineAt));
  const until = sameDeadline ? null : bellMoment(item.params?.deadlineAt, locale, zone);
  const numbers = renderNotificationText(item.type, { ...withLongCounted(item.params), deadlineAt: null }, locale, zone)?.body ?? null;
  const parts = [numbers, until && format(before === null ? t.until : t.newDeadline, { when: until })].filter(Boolean);
  return parts.length > 0 ? capitalized(parts.join(' · ')) : null;
}

type BellLesson = Pick<ScheduleLessonDto, 'id' | 'startsAt' | 'durationMinutes' | 'enrolled' | 'isOpen' | 'title' | 'autoTitle' | 'nameNearTime' | 'teacherNames' | 'topicTitles'>;

/** What the phone knows of the lessons the rows are about. */
export type BellLessons = {
  /** The schedule as the app has read it; undefined — not read. */
  lessons: readonly BellLesson[] | undefined;
  /** When the server gave it, epoch ms: of what a later row tells it knows nothing yet. Absent while it is not read. */
  asOf?: number;
  /** The moves this phone has seen (`useLessonMoves`). */
  moves: readonly LessonMove[];
  /** The server's now. */
  now: number;
};

export type StudentRowContext = BellLessons & {
  /** Every row of the bell: which of them a check belongs to, what deadline was told before, where a lesson stood. */
  rows: readonly StudentRow[];
  homeworks: ReadonlyMap<string, BellHomework>;
  /** When the server gave them, epoch ms, as `asOf` of the schedule; absent — not read. */
  homeworksAsOf?: number;
  texts: StudentRowTexts;
  locale: Locale;
  zone: DisplayZone;
};

/** The lesson of a row, if it is still the student's (`lessonOfNotice`): the server does not name it. */
function lessonOf<R extends Pick<NotificationItem, 'type' | 'params' | 'createdAt'>>(item: R, rows: readonly R[], { lessons, moves }: BellLessons): BellLesson | null {
  return lessonOfNotice(item, rows, lessons ?? [], moves);
}

/** The same, of an open lesson he has given his place up at. */
function leftLessonOf<R extends Pick<NotificationItem, 'type' | 'params' | 'createdAt'>>(item: R, rows: readonly R[], { lessons, moves }: BellLessons): BellLesson | null {
  return leftLessonOfNotice(item, rows, lessons ?? [], moves);
}

/**
 * The schedule was read after the row had been written: what is not in it is not there. The bell and the schedule are two reads, and of a
 * lesson set a moment ago the older one said «сейчас его в расписании нет».
 */
function isReadAfter(item: Pick<NotificationItem, 'createdAt'>, { lessons, asOf }: BellLessons): boolean {
  return lessons !== undefined && isWrittenBefore(item, asOf);
}

function isWrittenBefore(item: Pick<NotificationItem, 'createdAt'>, asOf: number | undefined): boolean {
  return asOf !== undefined && asOf >= Date.parse(item.createdAt);
}

/**
 * A homework the teacher has taken back: he has it no more, and the server sends no word of that. «Номер 226 · до ср, 30 декабря» went
 * on calling to it (Саша). Only of a row that names a deadline, and only when the homeworks were read after it had been written.
 */
function isCancelledHomework(item: StudentRow, { homeworks, homeworksAsOf }: StudentRowContext): boolean {
  const id = studentHomeworkIdOf(item);
  return (
    item.type === NOTIFICATION_TYPES.homeworkAssigned && id !== null && !homeworks.has(id) && typeof item.params?.deadlineAt === 'string' && isWrittenBefore(item, homeworksAsOf)
  );
}

/** The rows about the lesson of this one, itself included (`rowsOfLesson`); this one alone while the schedule does not know of them yet. */
function storyOf<R extends Pick<NotificationItem, 'type' | 'params' | 'createdAt'>>(item: R, rows: readonly R[], known: BellLessons): R[] {
  if (!isReadAfter(item, known)) return [item];
  return rowsOfLesson(item, rows.filter((row) => isReadAfter(row, known)), known.lessons ?? [], known.moves);
}

/** A row only a lesson for him alone has: the teacher has set it, or has taken it away. */
function isOfOneToOne(row: Pick<NotificationItem, 'type' | 'params'>): boolean {
  const variant = row.params?.variant;
  return row.type === NOTIFICATION_TYPES.lessonCancelled ? variant === 'assigned' : row.type === NOTIFICATION_TYPES.lessonScheduled && variant !== 'moved';
}

/** How the lesson of a row is called: as in the schedule; one that is not there any more by what its rows have kept of it. */
function lessonNameOf(item: StudentRow, lesson: BellLesson | null, context: StudentRowContext): string {
  const { texts: t, locale, zone } = context;
  if (lesson) return studentLessonName(lesson, t.individual);
  const { title, autoTitle, subject } = item.params ?? {};
  const nameNearTime = lessonNameNearTime(
    { title: String(title ?? ''), autoTitle: autoTitle === true, subject: typeof subject === 'string' ? subject : null, startsAt: null },
    getDictionary(locale).lessonTitle,
    locale,
    zone,
  );
  // «Перенесено» alone does not say whose the lesson was: another row about it does.
  const alone = storyOf(item, context.rows, context).some(isOfOneToOne);
  return studentLessonName({ enrolled: true, isOpen: !alone, nameNearTime }, t.individual);
}

/**
 * A row about a lesson: which one, when, who leads it and what about — «Перенесено: Математика», «Было: пт, 1 января, 18:00 · Стало: сб,
 * 2 января, 12:00–13:00 · Анна Петрова». The server's text said the new time twice, the old one and the teacher never. A row about a
 * time the lesson has left since says where it stands now; one that is not in the schedule any more says that, and of an open one he
 * has given his place up at — that he is not on its list. Null: the row has nothing to build it from.
 */
function lessonText(item: StudentRow, context: StudentRowContext): { title: string; body: string | null } | null {
  const { texts: t, locale, zone, lessons, moves, now } = context;
  const at = lessonStartOf(item);
  const when = bellMoment(item.params?.startsAt, locale, zone);
  if (at === null || when === null) return null;
  const lesson = lessonOf(item, context.rows, context);
  const name = lessonNameOf(item, lesson, context);
  const row = (title: string, facts: (string | null)[]) => ({ title: format(title, { name }), body: facts.filter(Boolean).join(' · ') });

  if (item.type === NOTIFICATION_TYPES.lessonCancelled) {
    return row(t.lessonCancelled, [format(t.was, { when }), item.params?.variant === 'assigned' ? null : t.pickAnother]);
  }
  const moved = item.params?.variant === 'moved';
  const title = moved ? t.lessonMoved : t.lessonNew;
  if (!lesson) {
    const gone = at <= now || !isReadAfter(item, context) ? null : leftLessonOf(item, context.rows, context) ? t.notOnList : t.notInSchedule;
    return row(title, [moved ? format(t.newTime, { when }) : capitalized(when), gone]);
  }
  const about = [lesson.teacherNames.join(', '), topicFact(lesson, t)];
  const stands = bellMoment(lesson.startsAt, locale, zone) ?? '';
  if (Date.parse(lesson.startsAt) !== at) return row(title, [format(t.movedTo, { when: stands }), ...about]);
  const end = new Date(at + Math.max(0, lesson.durationMinutes) * 60_000);
  const range = `${stands}–${formatInZone(end, 'time', locale, zone) ?? ''}`;
  if (!moved) return row(title, [capitalized(range), ...about]);
  const was = bellMoment(startBefore(item, context.rows, lessons ?? [], moves), locale, zone);
  return row(title, [...(was ? [format(t.was, { when: was }), format(t.becomes, { when: range })] : [format(t.newTime, { when: range })]), ...about]);
}

/**
 * What a student's row says. The server's «Результат автопроверки готов — верно — 1, перерешать — 0. Обновлено статусов: 1»
 * names neither the homework nor what to do; the app has its name (`homeworks`, the deadlines it has read) and drops the zeros.
 * A result names the numbers, as the homework's page does («Верно: 113 · …»), and goes on naming them after the next one: what has
 * been read does not become another text. Of a large homework, where that is not all that is left, the newest one says how much is: «… · осталось 8 из
 * 10» (`leftText`). Of a check this device knows nothing of the server's figures are said: «Проверено: 1
 * номер засчитан, 1 перерешать» — «верно 1» was read as «№ 1» and as «only one is right». What the teacher has found says what is left, while
 * something is: «с ошибками — 1 · осталось 1 из 2» (`leftText`). A changed homework says what has been
 * added and taken away, a deadline is written as in the lists. A lesson is told by `lessonText`. Everything else, and a homework the
 * app does not know, stays as the server has written it. `over` — a homework that has been cancelled since: the row is no news, and is
 * drawn like one that has been read.
 */
export function studentRowText(item: StudentRow, context: StudentRowContext): { title: string; body: string | null; over?: true } {
  const { rows, homeworks, texts: t, locale, zone } = context;
  const asWritten = { title: item.title, body: item.body };
  if (item.type === NOTIFICATION_TYPES.lessonScheduled || item.type === NOTIFICATION_TYPES.lessonCancelled) return lessonText(item, context) ?? asWritten;
  if (item.type === NOTIFICATION_TYPES.whiteboardPdf) {
    const until = bellMoment(item.params?.until, locale, zone);
    if (!until) return asWritten;
    // The name of the lesson everywhere else: the server's «Доска занятия «Математика, воскресенье 19:00» сохранена» stood under a row that
    // calls the same one «Индивидуальное · Математика» (Кирилл, Тимур, round 8).
    const { target } = item;
    const lesson = target?.screen === 'board.pdf' ? context.lessons?.find(({ id }) => id === target.lessonId) : undefined;
    const when = lesson && bellMoment(lesson.startsAt, locale, zone);
    if (lesson && when) return { title: format(t.boardSaved, { name: studentLessonName(lesson, t.individual) }), body: capitalized([when, format(t.boardPdfUntil, { when: until })].join(' · ')) };
    // Where to press for it is what the press shows.
    return { title: item.title, body: format(t.pdfUntil, { when: until }) };
  }
  if (isCancelledHomework(item, context)) return { title: item.title, body: t.homeworkCancelled, over: true };
  const id = studentHomeworkIdOf(item);
  const homework = id === null ? undefined : homeworks.get(id);
  if (item.type === NOTIFICATION_TYPES.homeworkAssigned && !isChangedHomework(item)) {
    const body = setText(item.params, t, locale, zone) ?? item.body;
    return homework && isSetHomework(item) ? { title: format(homework.named ? t.newNamed : t.newNumbered, { homework: homework.label }), body } : { title: item.title, body };
  }
  if (id === null || !homework) return asWritten;
  if (isChangedHomework(item)) {
    return { title: format(homework.named ? t.changedNamed : t.changedNumbered, { homework: homework.label }), body: changeText(item, context, id) ?? item.body };
  }
  if (item.type === NOTIFICATION_TYPES.homeworkReviewed) {
    const short = withTopicsCounted(item.params, t.topicMore);
    const body = short ? renderNotificationText(item.type, short, locale)?.body : item.body;
    return { title: item.title, body: [body, leftText(item, context, id, homework)].filter(Boolean).join(' · ') || null };
  }
  if (item.type !== NOTIFICATION_TYPES.homeworkChecked || !item.params) return asWritten;

  const check = recordOfRow(item, rows, id, homework.checks ?? []);
  if (check?.summary) {
    const end = check.completed ? t.done : check.unnamed ? leftText(item, context, id, homework) : null;
    return { title: homework.label, body: [check.summary, end].filter(Boolean).join(' · ') };
  }

  const { params } = item;
  const correct = Number(params.correct);
  const counted = correct > 0 ? format(plural(locale, correct, t.correctForms), { n: correct }) : null;
  const rest = ([[params.incorrect, t.redo], [params.uncertain, t.teacher]] as const)
    .filter(([value]) => Number(value) > 0)
    // The first figure says what is counted, the others go on from it.
    .map(([value, text], index) => format(text, { n: counted === null && index === 0 ? format(plural(locale, Number(value), t.numberForms), { n: Number(value) }) : Number(value) }));
  const parts = counted === null ? rest : [counted, ...rest];
  return { title: homework.label, body: parts.length > 0 ? format(t.checked, { summary: parts.join(', ') }) : t.checkedNothing };
}

/**
 * «осталось 1 из 2» of a homework the teacher has checked: «с ошибками — 1» is counted as done, and the row was silent about the number that is not
 * (Софья, round 9); and of a check whose line does not name all that is left (Полина, round 10: «Засчитано: 010208», and nothing of the other eight).
 * The figure is the one of now, so it stands in the newest row about a result of the homework alone, the teacher's or the check's: in an older one it
 * changed with every new result (Саша). By homeworks that were read after the row had been written; null — nothing is left, or it is not known.
 */
function leftText(item: StudentRow, { rows, homeworksAsOf, texts: t }: StudentRowContext, id: string, { left }: BellHomework): string | null {
  const isResult = (row: StudentRow) => row.type === NOTIFICATION_TYPES.homeworkReviewed || row.type === NOTIFICATION_TYPES.homeworkChecked;
  const isNewest = newestRow(rows, id, isResult)?.createdAt === item.createdAt;
  return left && left.left > 0 && isNewest && isWrittenBefore(item, homeworksAsOf) ? uncapitalized(format(t.leftOf, left)) : null;
}

/** When the lesson of a row begins; null — the row names none. */
function lessonStartOf(item: Pick<NotificationItem, 'params'>): number | null {
  const at = Date.parse(String(item.params?.startsAt ?? ''));
  return Number.isNaN(at) ? null : at;
}

/**
 * Where a student's row leads: the result of a check — to the homework with that result on top; «Назначен срок» of one number — to its page, where
 * its homework and the deadline it has now stand: it names no homework, and the bare list left him to look for it (Илья, round 10); a lesson set or moved by the teacher
 * — to the window of that very lesson on the day it stands on NOW (`lessonOfNotice`): by the hour of an old row alone Кирилл came to a
 * bare day with a stranger's «Математика» to sign up for; so does an open one he has given his place up at: it can be taken again there. «Тебя пустили на
 * занятие …» — to «Занятие» with that very lesson, when the phone knows which it is: his own may be on at the same hour (102 · 4.14).
 * It is not in the schedule any more — to the schedule, without a day; it is long over, or the schedule was read before the row had been
 * written — to its day. A cancelled open lesson and a declined request say «выбери другое
 * занятие», and lead to those one can sign up for; a cancelled lesson of the teacher's — to the day it was on.
 */
export function studentRowTarget<R extends Pick<NotificationItem, 'type' | 'params' | 'target' | 'createdAt'>>(item: R, rows: readonly R[], known: BellLessons, zone: DisplayZone): AppLink | null {
  const { target } = item;
  const only = item.type === NOTIFICATION_TYPES.homeworkAssigned && item.params?.variant === 'deadline' && numbersIn(item.params.numbers) === 1 ? String(item.params.numbers).trim() : null;
  if (only !== null) return { screen: 'student.number', number: only };
  if (item.type === NOTIFICATION_TYPES.homeworkChecked && target?.screen === 'student.homework') return { ...target, checked: true };
  if (target?.screen === 'student.lesson' && item.type === NOTIFICATION_TYPES.lessonJoinDecided) {
    const letInto = lessonOf(item, rows, known);
    return letInto ? { screen: 'student.lesson', lesson: letInto.id } : target;
  }
  if (target?.screen !== 'student.deadlines') return target;
  if (item.type === NOTIFICATION_TYPES.lessonJoinDecided) return item.params?.decision === 'decline' ? { screen: 'student.deadlines', signUp: true } : target;
  const cancelled = item.type === NOTIFICATION_TYPES.lessonCancelled;
  if (cancelled && item.params?.variant !== 'assigned') return { screen: 'student.deadlines', signUp: true };
  if (!cancelled && item.type !== NOTIFICATION_TYPES.lessonScheduled) return target;
  const at = lessonStartOf(item);
  if (at === null) return target;
  const lesson = lessonOf(item, rows, known) ?? leftLessonOf(item, rows, known);
  if (lesson) return { screen: 'student.deadlines', day: zonedDayKey(lesson.startsAt, zone), lesson: lesson.id };
  return !cancelled && isReadAfter(item, known) && at > known.now ? { screen: 'student.deadlines' } : { screen: 'student.deadlines', day: zonedDayKey(at, zone) };
}

/**
 * The other unread rows about the lesson of this one, «Назначено …» and «Перенесено …»: read with it, they would call to the same window, or
 * to none. «Отменено …» goes out by itself only: it is the news that has made the others old.
 */
export function unreadOfSameLesson<R extends Pick<NotificationItem, 'type' | 'params' | 'createdAt' | 'readAt'>>(item: R, rows: readonly R[], known: BellLessons): R[] {
  return storyOf(item, rows, known).filter((row) => row !== item && row.readAt === null && row.type !== NOTIFICATION_TYPES.lessonCancelled);
}

// ───────────────────────────── the rows of the staff ─────────────────────────────

/** `m.shell.notifications`: what a check has left in the homework of a teacher's row. */
export type StaffRowTexts = { staffChecked: string; staffCredited: string; staffNotSolved: string; staffToReview: string } & Pick<TopicFactTexts, 'topicMore'>;

/**
 * «ДЗ 3 · Логарифмы · автопроверка: засчитано — 3» of the row «Софья Орлова прислала решение». The server counts the verdicts, «верно —
 * 3», and the homework the row opens has 2 green and 1 yellow: a number that was red is «с ошибками» after a right answer (Анна, Игорь,
 * round 7). So the row says what the card there says, «засчитано» and «на проверку». Photos that wait, a check that has found nothing and
 * every other row stay as the server has written them, but for the topics after the teacher's own name of a homework (`withTopicsCounted`).
 * [MOBILE]: the bell of the site keeps «верно».
 */
export function staffRowText(item: Pick<NotificationItem, 'type' | 'title' | 'body' | 'params'>, texts: StaffRowTexts, locale: Locale): { title: string; body: string | null } {
  if (item.type !== NOTIFICATION_TYPES.homeworkSubmitted || !item.params) return { title: item.title, body: item.body };
  const short = withTopicsCounted(item.params, texts.topicMore);
  const params = short ?? item.params;
  const asWritten = { title: item.title, body: short ? (renderNotificationText(item.type, short, locale)?.body ?? item.body) : item.body };
  if (Number(params.photos) > 0 || params.nothingFound === true) return asWritten;
  const summary = (
    [
      [params.correct, texts.staffCredited],
      [params.incorrect, texts.staffNotSolved],
      [params.uncertain, texts.staffToReview],
    ] as const
  )
    .filter(([n]) => Number(n) > 0)
    .map(([n, text]) => format(text, { n: Number(n) }))
    .join(', ');
  if (summary === '') return asWritten;
  // The name of the homework alone: the server's own line without its state.
  const homework = renderNotificationText(item.type, { ...params, photos: 0, correct: 0, incorrect: 0, uncertain: 0, reviewed: false }, locale)?.body;
  return { title: item.title, body: [homework, format(texts.staffChecked, { summary })].filter(Boolean).join(' · ') };
}

/** What the bell says about a homework in the lists: it has not been opened yet, the teacher has changed it, its check is over. */
export type HomeworkNews = { isNew: boolean; isChanged: boolean; isChecked: boolean };

/**
 * The news of the homeworks, for as long as the bell has them unread: «новое», «изменено», the result of a check. One that has a result of a check in
 * the bell has been handed in — on another phone, perhaps — and «новое · 1/4» argued with itself.
 */
export function homeworkNews(items: readonly Pick<NotificationItem, 'type' | 'params' | 'target' | 'readAt'>[]): ReadonlyMap<string, HomeworkNews> {
  const reviewed = items.flatMap((item) => (item.type === NOTIFICATION_TYPES.homeworkReviewed ? (studentHomeworkIdOf(item) ?? []) : []));
  const handedIn = new Set([...checkedHomeworkIds(items), ...reviewed]);
  const news = new Map<string, HomeworkNews>();
  for (const item of items) {
    const id = item.readAt === null ? studentHomeworkIdOf(item) : null;
    if (id === null) continue;
    const isNew = isSetHomework(item) && !handedIn.has(id);
    const isChanged = isChangedHomework(item);
    // By the AI, or by the teacher: a result either way.
    const isChecked = item.type === NOTIFICATION_TYPES.homeworkChecked || item.type === NOTIFICATION_TYPES.homeworkReviewed;
    if (!isNew && !isChanged && !isChecked) continue;
    const before = news.get(id);
    news.set(id, { isNew: isNew || before?.isNew === true, isChanged: isChanged || before?.isChanged === true, isChecked: isChecked || before?.isChecked === true });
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
